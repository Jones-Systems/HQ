'use strict';

const fs = require('node:fs/promises');
const path = require('node:path');
const crypto = require('node:crypto');
const { UpdateError, assertNoSymlink, MAX_FILE_COUNT, MAX_RETAINED_OPERATIONS } = require('./contract.cjs');

// XNU osfmk/kern/cs_blobs.h and EXTERNAL_HEADERS/mach-o/loader.h, fat.h.
const MH_MAGIC = 0xfeedface;
const MH_MAGIC_64 = 0xfeedfacf;
const FAT_MAGIC = 0xcafebabe;
const FAT_MAGIC_64 = 0xcafebabf;
const LC_CODE_SIGNATURE = 0x1d;
const CSMAGIC_EMBEDDED_SIGNATURE = 0xfade0cc0;
const CSMAGIC_CODEDIRECTORY = 0xfade0c02;
const CSSLOT_CODEDIRECTORY = 0;
const CSSLOT_ALTERNATE_CODEDIRECTORIES = 0x1000;
const CSSLOT_ALTERNATE_CODEDIRECTORY_LIMIT = 0x1005;
const DIGESTS = Object.freeze({ 1: 'sha1', 2: 'sha256', 3: 'sha256', 4: 'sha384' });
const CDHASH_HEX = 40;
const MAX_SLICES = 16;
const MAX_LOAD_COMMAND_BYTES = 16 * 1024 * 1024;
const MAX_SIGNATURE_BYTES = 64 * 1024 * 1024;
const MAX_BLOB_INDEX = 64;

function malformed() { return new UpdateError('recovery-required', 'Mach-O code signature is malformed; process exclusion is held.'); }
function changed() { return new UpdateError('recovery-required', 'Owned tree changed during code hash walk; process exclusion is held.'); }
function sameNode(left, right) { return left.dev === right.dev && left.ino === right.ino; }

async function readAt(handle, position, length) {
  const buffer = Buffer.alloc(length);
  let at = 0;
  while (at < length) {
    const { bytesRead } = await handle.read(buffer, at, length - at, position + at);
    if (!bytesRead) throw malformed();
    at += bytesRead;
  }
  return buffer;
}

// The kernel's cdhash is each CodeDirectory's own digest, truncated to 20 bytes.
function codeDirectoryHashes(signature) {
  const hashes = [];
  if (signature.length < 12 || signature.readUInt32BE(0) !== CSMAGIC_EMBEDDED_SIGNATURE) throw malformed();
  const length = signature.readUInt32BE(4);
  const count = signature.readUInt32BE(8);
  if (length < 12 || length > signature.length || count > MAX_BLOB_INDEX || 12 + count * 8 > length) throw malformed();
  for (let index = 0; index < count; index++) {
    const type = signature.readUInt32BE(12 + index * 8);
    const offset = signature.readUInt32BE(16 + index * 8);
    if (type !== CSSLOT_CODEDIRECTORY && !(type >= CSSLOT_ALTERNATE_CODEDIRECTORIES && type < CSSLOT_ALTERNATE_CODEDIRECTORY_LIMIT)) continue;
    if (offset < 12 || offset + 40 > length || signature.readUInt32BE(offset) !== CSMAGIC_CODEDIRECTORY) throw malformed();
    const size = signature.readUInt32BE(offset + 4);
    const algorithm = DIGESTS[signature[offset + 37]];
    if (size < 40 || offset + size > length || !algorithm) throw malformed();
    hashes.push(crypto.createHash(algorithm).update(signature.subarray(offset, offset + size)).digest('hex').slice(0, CDHASH_HEX));
  }
  return hashes;
}

async function sliceHashes(handle, offset, size) {
  if (size < 28) throw malformed();
  const header = await readAt(handle, offset, 28);
  const little = [MH_MAGIC, MH_MAGIC_64].includes(header.readUInt32LE(0));
  const magic = little ? header.readUInt32LE(0) : header.readUInt32BE(0);
  if (![MH_MAGIC, MH_MAGIC_64].includes(magic)) throw malformed();
  const word = (buffer, at) => little ? buffer.readUInt32LE(at) : buffer.readUInt32BE(at);
  const headerSize = magic === MH_MAGIC_64 ? 32 : 28;
  const count = word(header, 16);
  const commandBytes = word(header, 20);
  if (commandBytes > MAX_LOAD_COMMAND_BYTES || headerSize + commandBytes > size || count > commandBytes / 8) throw malformed();
  const commands = await readAt(handle, offset + headerSize, commandBytes);
  for (let index = 0, at = 0; index < count; index++) {
    if (at + 8 > commands.length) throw malformed();
    const command = word(commands, at);
    const commandSize = word(commands, at + 4);
    if (commandSize < 8 || at + commandSize > commands.length) throw malformed();
    if (command === LC_CODE_SIGNATURE) {
      if (commandSize < 16) throw malformed();
      const dataOffset = word(commands, at + 8);
      const dataSize = word(commands, at + 12);
      if (dataSize < 12 || dataSize > MAX_SIGNATURE_BYTES || dataOffset + dataSize > size) throw malformed();
      return codeDirectoryHashes(await readAt(handle, offset + dataOffset, dataSize));
    }
    at += commandSize;
  }
  return [];
}

async function fileHashes(filename, io, expectedStat = null) {
  const constants = require('node:fs').constants;
  let handle;
  try { handle = await io.open(filename, constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK); } catch (error) {
    if (['ENOENT', 'ELOOP'].includes(error.code)) throw changed();
    throw error;
  }
  try {
    const stat = await handle.stat();
    if (expectedStat && (!stat.isFile() || !sameNode(stat, expectedStat))) throw changed();
    if (expectedStat) {
      try {
        await assertNoSymlink(filename, { fs: io });
        const current = await io.lstat(filename);
        if (!current.isFile() || !sameNode(current, stat)) throw changed();
      } catch (error) {
        if (error instanceof UpdateError) throw error;
        throw changed();
      }
    }
    if (!stat.isFile() || stat.size < 8) return [];
    const head = await readAt(handle, 0, 8);
    const big = head.readUInt32BE(0);
    if (big === FAT_MAGIC || big === FAT_MAGIC_64) {
      const slices = head.readUInt32BE(4);
      // Java class files share the fat magic; their version word exceeds any real slice count.
      if (slices === 0 || slices > MAX_SLICES) return [];
      const entry = big === FAT_MAGIC_64 ? 32 : 20;
      if (8 + slices * entry > stat.size) throw malformed();
      const table = await readAt(handle, 8, slices * entry);
      const hashes = [];
      for (let index = 0; index < slices; index++) {
        const at = index * entry;
        const offset = entry === 32 ? Number(table.readBigUInt64BE(at + 8)) : table.readUInt32BE(at + 8);
        const size = entry === 32 ? Number(table.readBigUInt64BE(at + 16)) : table.readUInt32BE(at + 12);
        if (!Number.isSafeInteger(offset) || !Number.isSafeInteger(size) || offset + size > stat.size) throw malformed();
        hashes.push(...await sliceHashes(handle, offset, size));
      }
      return hashes;
    }
    if (![MH_MAGIC, MH_MAGIC_64].includes(big) && ![MH_MAGIC, MH_MAGIC_64].includes(head.readUInt32LE(0))) return [];
    return await sliceHashes(handle, 0, stat.size);
  } finally { await handle.close(); }
}

// Every CodeDirectory hash of every Mach-O slice below the roots; symbolic links are never followed
// and any enumerated entry disappearing or changing identity invalidates the walk.
// Siblings are checked concurrently under one bound; each entry keeps every identity and ancestor check, and a
// directory's own after-walk identity check still waits for all of its children.
const WALK_CONCURRENCY = 16;
async function rootCodeHashes(roots, { fs: io = fs, maxEntries = (6 + 4 * MAX_RETAINED_OPERATIONS) * MAX_FILE_COUNT, concurrency = WALK_CONCURRENCY } = {}) {
  const hashes = new Set();
  let entries = 0;
  let active = 0;
  let failure = null;
  const waiting = [];
  // Slots are held only for single leaf operations, never while awaiting children, so nesting cannot deadlock.
  async function bounded(operation) {
    while (active >= concurrency) await new Promise(resolve => waiting.push(resolve));
    if (failure) throw failure;
    active++;
    try { return await operation(); } finally {
      active--;
      waiting.shift()?.();
    }
  }
  async function visit(filename, isRoot) {
    let stat;
    try { stat = await bounded(() => io.lstat(filename)); } catch (error) {
      if (error === failure) throw error;
      if (error.code === 'ENOENT') {
        if (isRoot) return;
        throw changed();
      }
      throw error;
    }
    if (++entries > maxEntries) throw new UpdateError('recovery-required', 'Code hash inventory exceeds its bound; process exclusion is held.');
    if (isRoot) {
      try { await assertNoSymlink(filename, { fs: io }); } catch (error) {
        if (error.code === 'ENOENT') return;
        throw error;
      }
    }
    if (stat.isSymbolicLink()) return;
    if (stat.isDirectory()) {
      let names;
      try { names = await bounded(() => io.readdir(filename)); } catch (error) {
        if (error === failure) throw error;
        if (error.code === 'ENOENT') throw changed();
        throw error;
      }
      let during;
      try { during = await bounded(() => io.lstat(filename)); } catch (error) { if (error === failure) throw error; throw changed(); }
      if (!during.isDirectory() || during.isSymbolicLink() || !sameNode(stat, during)) throw changed();
      await Promise.all(names.sort().map(name => visit(path.join(filename, name), false)));
      let after;
      try { after = await bounded(() => io.lstat(filename)); } catch (error) { if (error === failure) throw error; throw changed(); }
      if (!after.isDirectory() || after.isSymbolicLink() || !sameNode(stat, after)) throw changed();
    } else if (stat.isFile()) {
      for (const hash of await bounded(() => fileHashes(filename, io, stat))) hashes.add(hash);
    }
  }
  try {
    for (const root of [...new Set(roots)].sort()) await visit(root, true);
  } catch (error) {
    // Stop scheduling further work; in-flight leaf operations settle on their own and close their handles.
    failure ??= error;
    throw error;
  }
  return hashes;
}

module.exports = { rootCodeHashes, fileHashes, codeDirectoryHashes };
