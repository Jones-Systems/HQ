'use strict';

const fsSync = require('node:fs');
const fs = require('node:fs/promises');
const path = require('node:path');
const crypto = require('node:crypto');
const { EventEmitter } = require('node:events');
const { candidateId, receiptOf, readBuildReceipt, canonical, ensure, recordPath, atomicWrite, sameProcess } = require('../contract.cjs');
const { createTransaction } = require('../transaction.cjs');

// In-process checkpoint tests never simulate power loss, so physical disk flushes (handle.sync) are unobservable
// while real OS syscalls (inodes, O_NOFOLLOW, O_DIRECTORY, permissions, symlinks, atomic renames) stay intact.
// Mutating operations yield an event-loop turn before performing their side effect so omitted awaits in
// production code cannot silently pass via synchronous completion.
// Real handle.sync() / syncDirectory() durability stays directly tested in contract.test.cjs and native.test.cjs.
const yieldTurn = () => new Promise(resolve => setImmediate(resolve));
const yieldMicro = () => Promise.resolve();

function parseOpenFlags(flags) {
  const { constants } = fsSync;
  if (typeof flags === 'number') {
    const accMask = constants.O_ACCMODE ?? (constants.O_RDONLY | constants.O_WRONLY | constants.O_RDWR);
    const acc = flags & accMask;
    const writable = acc === constants.O_WRONLY || acc === constants.O_RDWR;
    const readable = acc === constants.O_RDONLY || acc === constants.O_RDWR;
    return {
      readable,
      writable,
      create: Boolean(flags & constants.O_CREAT),
      excl: Boolean(flags & constants.O_EXCL),
      trunc: Boolean(flags & constants.O_TRUNC),
      append: Boolean(flags & constants.O_APPEND),
      noFollow: Boolean(flags & constants.O_NOFOLLOW),
      directory: Boolean(flags & constants.O_DIRECTORY),
    };
  }
  const str = String(flags);
  const plus = str.includes('+');
  const writeMode = str.startsWith('w') || str.startsWith('a');
  return {
    readable: str.startsWith('r') || plus,
    writable: writeMode || plus,
    create: writeMode,
    excl: str.includes('x'),
    trunc: str.startsWith('w'),
    append: str.startsWith('a'),
    noFollow: false,
    directory: false,
  };
}

const fastFs = {
  async open(file, flags = 'r', mode) {
    const parsed = parseOpenFlags(flags);
    if (parsed.create || parsed.trunc) await yieldMicro();
    const fd = fsSync.openSync(file, flags, mode);
    let closed = false;
    const assertOpen = () => {
      if (closed) throw Object.assign(new Error(`EBADF: bad file descriptor, ${file}`), { code: 'EBADF' });
    };
    return {
      fd,
      async stat(options) { assertOpen(); return fsSync.fstatSync(fd, options); },
      async readFile(options) { assertOpen(); return fsSync.readFileSync(fd, options); },
      async writeFile(data, options) { assertOpen(); await yieldTurn(); assertOpen(); fsSync.writeFileSync(fd, data, options); },
      async read(buffer, offset, length, position) {
        assertOpen();
        const bytesRead = fsSync.readSync(fd, buffer, offset, length, position);
        return { bytesRead, buffer };
      },
      async sync() { assertOpen(); },
      async close() {
        if (closed) return;
        closed = true;
        fsSync.closeSync(fd);
      },
    };
  },
  async stat(file, options) { return fsSync.statSync(file, options); },
  async lstat(file, options) { return fsSync.lstatSync(file, options); },
  async readdir(directory, options) { return fsSync.readdirSync(directory, options); },
  async mkdir(directory, options) { await yieldMicro(); return fsSync.mkdirSync(directory, options); },
  async rename(from, to) { await yieldTurn(); fsSync.renameSync(from, to); },
  async unlink(file) { await yieldMicro(); fsSync.unlinkSync(file); },
  async rmdir(directory, options) { await yieldMicro(); fsSync.rmdirSync(directory, options); },
  async rm(target, options) { await yieldMicro(); fsSync.rmSync(target, options); },
  async readFile(file, options) { return fsSync.readFileSync(file, options); },
  async writeFile(file, data, options) { await yieldTurn(); fsSync.writeFileSync(file, data, options); },
  async access(file, mode) { fsSync.accessSync(file, mode); },
  async statfs(file, options) { return fsSync.statfsSync(file, options); },
  async realpath(file, options) { return fsSync.realpathSync(file, options); },
  async symlink(target, location, type) { await yieldMicro(); fsSync.symlinkSync(target, location, type); },
  async readlink(file, options) { return fsSync.readlinkSync(file, options); },
  async chmod(file, mode) { await yieldMicro(); fsSync.chmodSync(file, mode); },
  async cp(source, destination, options) {
    if (typeof options?.filter === 'function') return fs.cp(source, destination, options);
    await yieldTurn();
    fsSync.cpSync(source, destination, options);
  },
};

// Faithful in-memory POSIX filesystem for high-volume seeded state-machine property tests.
// Preserves unique inodes, dev/uid/mode permissions, O_NOFOLLOW, O_DIRECTORY, O_EXCL, O_RDONLY/O_WRONLY/O_RDWR,
// closed-handle EBADF, POSIX symlink-before-dotdot resolution, atomic rename type checks, and async event-loop
// turn boundaries on mutating operations.
function createMemFs() {
  const uid = typeof process.getuid === 'function' ? process.getuid() : 0;
  let nextIno = 1;
  const err = (code, message) => Object.assign(new Error(`${code}: ${message}`), { code });
  const dirNode = (mode = 0o755) => ({ type: 'dir', dev: 1, ino: nextIno++, uid, mode: mode & 0o777, entries: new Map() });
  const fileNode = (data = Buffer.alloc(0), mode = 0o600) => ({ type: 'file', dev: 1, ino: nextIno++, uid, mode: mode & 0o777, data });
  const linkNode = target => ({ type: 'symlink', dev: 1, ino: nextIno++, uid, mode: 0o777, target });
  const root = dirNode(0o755);
  const assertSearch = (node, rawPath) => { if (!(node.mode & 0o100)) throw err('EACCES', rawPath); };
  const assertRead = (node, rawPath) => { if (!(node.mode & 0o400)) throw err('EACCES', rawPath); };
  const assertWrite = (node, rawPath) => { if (!(node.mode & 0o200)) throw err('EACCES', rawPath); };
  const toBuffer = (data, options) => Buffer.isBuffer(data) ? Buffer.from(data) : Buffer.from(String(data), typeof options === 'string' ? options : options?.encoding ?? 'utf8');
  const fromBuffer = (data, options) => {
    const encoding = typeof options === 'string' ? options : options?.encoding;
    return encoding ? data.toString(encoding) : Buffer.from(data);
  };
  const makeStat = (node, options) => {
    const big = Boolean(options?.bigint);
    const size = node.type === 'file' ? node.data.length : node.type === 'symlink' ? Buffer.byteLength(node.target) : 0;
    return {
      dev: big ? BigInt(node.dev) : node.dev,
      ino: big ? BigInt(node.ino) : node.ino,
      uid: big ? BigInt(node.uid) : node.uid,
      mode: big ? BigInt(node.mode) : node.mode,
      size: big ? BigInt(size) : size,
      isDirectory: () => node.type === 'dir',
      isFile: () => node.type === 'file',
      isSymbolicLink: () => node.type === 'symlink',
    };
  };
  function rawSegments(rawPath) {
    const absolutePath = path.isAbsolute(rawPath) ? rawPath : `${process.cwd()}${path.sep}${rawPath}`;
    return absolutePath.split(path.sep).filter(Boolean);
  }
  function resolve(rawPath, { followLeaf = true } = {}) {
    const queue = rawSegments(rawPath);
    let stack = [root];
    let symlinks = 0;
    while (queue.length > 0) {
      const part = queue.shift();
      const current = stack[stack.length - 1];
      if (current.type !== 'dir') throw err('ENOTDIR', rawPath);
      assertSearch(current, rawPath);
      if (part === '.') continue;
      if (part === '..') {
        if (stack.length > 1) stack.pop();
        continue;
      }
      const next = current.entries.get(part);
      if (!next) throw err('ENOENT', rawPath);
      const isLast = queue.length === 0;
      if (next.type === 'symlink' && (!isLast || followLeaf)) {
        if (++symlinks > 40) throw err('ELOOP', rawPath);
        const targetParts = next.target.split(path.sep).filter(Boolean);
        if (path.isAbsolute(next.target)) stack = [root];
        queue.unshift(...targetParts);
        continue;
      }
      stack.push(next);
    }
    return stack[stack.length - 1];
  }
  function resolveParent(rawPath) {
    const segments = rawSegments(rawPath);
    if (segments.length === 0) throw err('EBUSY', rawPath);
    const name = segments.pop();
    if (name === '.' || name === '..') throw err('EINVAL', rawPath);
    const parentPath = segments.length === 0 ? path.sep : `${path.sep}${segments.join(path.sep)}`;
    const parent = resolve(parentPath, { followLeaf: true });
    if (parent.type !== 'dir') throw err('ENOTDIR', rawPath);
    assertSearch(parent, rawPath);
    return { parent, name };
  }
  function cloneTree(node) {
    if (node.type === 'file') return fileNode(Buffer.from(node.data), node.mode);
    if (node.type === 'symlink') return linkNode(node.target);
    const copy = dirNode(node.mode);
    for (const [k, v] of node.entries) copy.entries.set(k, cloneTree(v));
    return copy;
  }
  function collectRecursive(node, prefix, out) {
    assertRead(node, prefix || path.sep);
    assertSearch(node, prefix || path.sep);
    for (const [name, child] of node.entries) {
      const rel = prefix ? path.join(prefix, name) : name;
      out.push(rel);
      if (child.type === 'dir') collectRecursive(child, rel, out);
    }
  }
  const mem = {
    isMemory: true,
    statSync(file, options) { return makeStat(resolve(file, { followLeaf: true }), options); },
    lstatSync(file, options) { return makeStat(resolve(file, { followLeaf: false }), options); },
    readdirSync(directory, options) {
      const node = resolve(directory, { followLeaf: true });
      if (node.type !== 'dir') throw err('ENOTDIR', directory);
      assertRead(node, directory);
      if (!options?.recursive) return [...node.entries.keys()];
      const out = [];
      collectRecursive(node, '', out);
      return out;
    },
    mkdirSync(directory, options) {
      const mode = typeof options === 'number' ? options : options?.mode ?? 0o755;
      if (options?.recursive) {
        const queue = rawSegments(directory);
        let stack = [root];
        let symlinks = 0;
        while (queue.length > 0) {
          const part = queue.shift();
          const current = stack[stack.length - 1];
          if (current.type !== 'dir') throw err('ENOTDIR', directory);
          assertSearch(current, directory);
          if (part === '.') continue;
          if (part === '..') { if (stack.length > 1) stack.pop(); continue; }
          let next = current.entries.get(part);
          if (!next) {
            assertWrite(current, directory);
            next = dirNode(mode);
            current.entries.set(part, next);
            stack.push(next);
            continue;
          }
          if (next.type === 'symlink') {
            if (++symlinks > 40) throw err('ELOOP', directory);
            const targetParts = next.target.split(path.sep).filter(Boolean);
            if (path.isAbsolute(next.target)) stack = [root];
            queue.unshift(...targetParts);
            continue;
          }
          if (next.type !== 'dir') throw err('EEXIST', directory);
          stack.push(next);
        }
        return directory;
      }
      const { parent, name } = resolveParent(directory);
      if (parent.entries.has(name)) throw err('EEXIST', directory);
      assertWrite(parent, directory);
      parent.entries.set(name, dirNode(mode));
      return directory;
    },
    mkdtempSync(prefix) {
      const dir = `${prefix}${crypto.randomBytes(6).toString('hex')}`;
      mem.mkdirSync(dir, { mode: 0o700 });
      return dir;
    },
    readFileSync(file, options) {
      const node = resolve(file, { followLeaf: true });
      if (node.type === 'dir') throw err('EISDIR', file);
      assertRead(node, file);
      return fromBuffer(node.data, options);
    },
    writeFileSync(file, data, options) {
      const { parent, name } = resolveParent(file);
      const existing = parent.entries.get(name);
      const buf = toBuffer(data, options);
      if (existing) {
        const target = existing.type === 'symlink' ? resolve(file, { followLeaf: true }) : existing;
        if (target.type === 'dir') throw err('EISDIR', file);
        assertWrite(target, file);
        target.data = buf;
      } else {
        assertWrite(parent, file);
        parent.entries.set(name, fileNode(buf, options?.mode ?? 0o600));
      }
    },
    renameSync(from, to) {
      const src = resolveParent(from);
      assertWrite(src.parent, from);
      const node = src.parent.entries.get(src.name);
      if (!node) throw err('ENOENT', from);
      const dst = resolveParent(to);
      assertWrite(dst.parent, to);
      if (src.parent === dst.parent && src.name === dst.name) return;
      const existing = dst.parent.entries.get(dst.name);
      if (existing) {
        if (node.type !== 'dir' && existing.type === 'dir') throw err('EISDIR', to);
        if (node.type === 'dir' && existing.type !== 'dir') throw err('ENOTDIR', to);
        if (existing.type === 'dir' && existing.entries.size > 0) throw err('ENOTEMPTY', to);
      }
      src.parent.entries.delete(src.name);
      dst.parent.entries.set(dst.name, node);
    },
    unlinkSync(file) {
      const { parent, name } = resolveParent(file);
      assertWrite(parent, file);
      const node = parent.entries.get(name);
      if (!node) throw err('ENOENT', file);
      if (node.type === 'dir') throw err('EISDIR', file);
      parent.entries.delete(name);
    },
    rmdirSync(directory) {
      const { parent, name } = resolveParent(directory);
      assertWrite(parent, directory);
      const node = parent.entries.get(name);
      if (!node) throw err('ENOENT', directory);
      if (node.type !== 'dir') throw err('ENOTDIR', directory);
      if (node.entries.size > 0) throw err('ENOTEMPTY', directory);
      parent.entries.delete(name);
    },
    rmSync(target, options) {
      let resolved;
      try { resolved = resolveParent(target); } catch (error) { if (options?.force && error.code === 'ENOENT') return; throw error; }
      const node = resolved.parent.entries.get(resolved.name);
      if (!node) { if (options?.force) return; throw err('ENOENT', target); }
      assertWrite(resolved.parent, target);
      if (node.type === 'dir' && !options?.recursive) throw err('EISDIR', target);
      resolved.parent.entries.delete(resolved.name);
    },
    cpSync(source, destination, options) {
      const srcNode = resolve(source, { followLeaf: false });
      const { parent, name } = resolveParent(destination);
      if (parent.entries.has(name) && options?.errorOnExist) throw err('EEXIST', destination);
      assertWrite(parent, destination);
      parent.entries.set(name, cloneTree(srcNode));
    },
    symlinkSync(target, location) {
      const { parent, name } = resolveParent(location);
      if (parent.entries.has(name)) throw err('EEXIST', location);
      assertWrite(parent, location);
      parent.entries.set(name, linkNode(target));
    },
    chmodSync(file, mode) {
      const node = resolve(file, { followLeaf: true });
      node.mode = mode & 0o777;
    },
    async open(file, flags = 'r', mode = 0o600) {
      const f = parseOpenFlags(flags);
      if (f.create || f.trunc) await yieldMicro();
      let node;
      if (f.create) {
        const { parent, name } = resolveParent(file);
        const existing = parent.entries.get(name);
        if (existing) {
          if (f.excl) throw err('EEXIST', file);
          if (f.noFollow && existing.type === 'symlink') throw err('ELOOP', file);
          node = existing.type === 'symlink' ? resolve(file, { followLeaf: true }) : existing;
          if (node.type === 'dir' && (f.writable || f.trunc)) throw err('EISDIR', file);
          if (f.directory && node.type !== 'dir') throw err('ENOTDIR', file);
          if (f.readable) assertRead(node, file);
          if (f.writable) assertWrite(node, file);
          if (f.trunc) node.data = Buffer.alloc(0);
        } else {
          if (f.directory) throw err('ENOTDIR', file);
          assertWrite(parent, file);
          node = fileNode(Buffer.alloc(0), mode);
          parent.entries.set(name, node);
        }
      } else {
        const leaf = resolve(file, { followLeaf: false });
        if (f.noFollow && leaf.type === 'symlink') throw err('ELOOP', file);
        node = leaf.type === 'symlink' ? resolve(file, { followLeaf: true }) : leaf;
        if (node.type === 'dir' && (f.writable || f.trunc)) throw err('EISDIR', file);
        if (f.directory && node.type !== 'dir') throw err('ENOTDIR', file);
        if (f.readable) assertRead(node, file);
        if (f.writable) assertWrite(node, file);
        if (f.trunc) node.data = Buffer.alloc(0);
      }
      let closed = false;
      const assertOpen = () => { if (closed) throw err('EBADF', file); };
      return {
        async stat(options) { assertOpen(); return makeStat(node, options); },
        async readFile(options) {
          assertOpen();
          if (!f.readable) throw err('EBADF', file);
          if (node.type === 'dir') throw err('EISDIR', file);
          return fromBuffer(node.data, options);
        },
        async writeFile(data, options) {
          assertOpen();
          if (!f.writable) throw err('EBADF', file);
          if (node.type === 'dir') throw err('EISDIR', file);
          await yieldTurn();
          assertOpen();
          const buf = toBuffer(data, options);
          node.data = f.append ? Buffer.concat([node.data, buf]) : buf;
        },
        async read(buffer, offset, length, position) {
          assertOpen();
          if (!f.readable) throw err('EBADF', file);
          if (node.type === 'dir') throw err('EISDIR', file);
          const pos = position ?? 0;
          const bytesRead = node.data.copy(buffer, offset, pos, pos + length);
          return { bytesRead, buffer };
        },
        async sync() { assertOpen(); },
        async close() { closed = true; },
      };
    },
    async stat(file, options) { return mem.statSync(file, options); },
    async lstat(file, options) { return mem.lstatSync(file, options); },
    async readdir(directory, options) { return mem.readdirSync(directory, options); },
    async mkdir(directory, options) { await yieldMicro(); return mem.mkdirSync(directory, options); },
    async rename(from, to) { await yieldTurn(); mem.renameSync(from, to); },
    async unlink(file) { await yieldMicro(); mem.unlinkSync(file); },
    async rmdir(directory) { await yieldMicro(); mem.rmdirSync(directory); },
    async rm(target, options) { await yieldMicro(); mem.rmSync(target, options); },
    async readFile(file, options) { return mem.readFileSync(file, options); },
    async writeFile(file, data, options) { await yieldTurn(); mem.writeFileSync(file, data, options); },
    async cp(source, destination, options) { await yieldTurn(); mem.cpSync(source, destination, options); },
    async symlink(target, location) { await yieldMicro(); mem.symlinkSync(target, location); },
    async chmod(file, mode) { await yieldMicro(); mem.chmodSync(file, mode); },
  };
  return mem;
}

const roots = new Set();
for (const [signal, code] of [['SIGINT', 130], ['SIGTERM', 143]]) process.once(signal, () => {
  for (const root of roots) {
    try { fsSync.rmSync(root, { recursive: true, force: true }); } catch (_error) { void _error; }
  }
  process.exit(code);
});
function manifest(overrides = {}, synthetic = true) {
  return {
    schemaVersion: 1, product: 'hq', version: '1.0.2', buildSequence: 2,
    sourceSha: 'a'.repeat(40), sourceTree: 'b'.repeat(40), channel: 'preview', compatibilityEpoch: 'hq-profile-1',
    electronVersion: '44.9.0', appName: synthetic ? 'HQ Updater Test' : 'HQ',
    bundleId: synthetic ? 'org.jones-systems.hq.updater-test' : 'org.jones-systems.hq.local', architecture: 'arm64',
    repository: { name: 'Jones-Systems/HQ', id: 1001, ownerId: 1002 }, platform: 'darwin', releaseTag: 'hq-preview-2',
    workflow: '.github/workflows/hq-desktop-package.yml', runId: '1003', runAttempt: 1, event: 'push', publishedAt: '2026-10-22T10:00:00Z', signing: 'adhoc',
    archive: { name: 'hq-arm64.zip', size: 100, sha256: 'c'.repeat(64), expandedSize: 1000, fileCount: 10 }, attestation: 'hq-arm64.intoto.json', ...overrides,
  };
}
function identity(executable, pid = 101, extra = {}) { return { pid, start: `start-${pid}`, boot: 'synthetic-boot', executable, ...extra }; }
async function writeBundle(directory, receipt, backend = fsSync) {
  const app = path.join(directory, 'Contents/Resources/app');
  backend.mkdirSync(path.join(app, 'apps/desktop/dist-electron'), { recursive: true });
  backend.mkdirSync(path.join(directory, 'Contents/MacOS'), { recursive: true });
  backend.writeFileSync(path.join(app, 'build-receipt.json'), `${canonical(receipt)}\n`, { mode: 0o600 });
  backend.writeFileSync(path.join(app, 'package.json'), `${canonical({ name: receipt.bundleId.endsWith('updater-test') ? 'hq-updater-test' : 'hq', productName: receipt.appName })}\n`, { mode: 0o600 });
  backend.writeFileSync(path.join(app, 'local-bootstrap.cjs'), 'synthetic bootstrap');
  backend.writeFileSync(path.join(app, 'apps/desktop/dist-electron/main.js'), 'synthetic main');
  backend.writeFileSync(path.join(directory, 'Contents/MacOS', receipt.appName), `synthetic executable ${receipt.buildSequence}`);
}
async function legacyIdentity(directory, backend = fsSync) {
  const root = path.join(directory, 'Contents/Resources/app');
  const result = { kind: 'legacy' };
  for (const [key, filename] of Object.entries({ bootstrapSha256: 'local-bootstrap.cjs', packageSha256: 'package.json', mainSha256: 'apps/desktop/dist-electron/main.js' })) result[key] = crypto.createHash('sha256').update(backend.readFileSync(path.join(root, filename))).digest('hex');
  return result;
}
async function fixture(t, { kind = 'update', checkpoint, synthetic = true, fs: injectedFs } = {}) {
  const io = injectedFs ?? fastFs;
  const backend = io.isMemory ? io : fsSync;
  const parent = path.resolve(__dirname, '../.test-scratch');
  backend.mkdirSync(parent, { recursive: true });
  const root = backend.mkdtempSync(path.join(parent, 'case-'));
  if (!io.isMemory) {
    roots.add(root);
    t.after(() => { fsSync.rmSync(root, { recursive: true, force: true }); roots.delete(root); });
  }
  const targetPath = path.join(root, 'Applications', synthetic ? 'HQ Updater Test.app' : 'HQ.app');
  const stateRoot = path.join(root, 'updates');
  backend.mkdirSync(path.dirname(targetPath), { recursive: true });
  backend.mkdirSync(stateRoot, { mode: 0o700 });
  const release = manifest({}, synthetic);
  const candidate = { schemaVersion: 1, candidateId: candidateId(release, { synthetic }), manifest: release, bundlePath: path.join(stateRoot, 'download-cache', 'candidate', path.basename(targetPath)) };
  const prior = receiptOf(manifest({ version: '1.0.1', buildSequence: 1, sourceSha: 'd'.repeat(40) }, synthetic));
  await writeBundle(candidate.bundlePath, receiptOf(release), backend);
  if (kind !== 'fresh') await writeBundle(targetPath, prior, backend);
  const record = {
    schemaVersion: 1, product: 'hq', installationId: 'synthetic-installation', targetPath, stateRoot,
    userData: path.join(root, 'profile/userData'), sessionData: path.join(root, 'profile/sessionData'), appName: release.appName, bundleId: release.bundleId,
    channel: 'preview', compatibilityEpoch: kind === 'adopt' ? 'unknown' : release.compatibilityEpoch,
    profileCreation: kind === 'fresh' ? 'allowed-until-first-health' : 'forbidden', synthetic,
    installed: kind === 'adopt' ? await legacyIdentity(targetPath, backend) : kind === 'fresh' ? receiptOf(release) : prior,
  };
  if (kind !== 'fresh') {
    backend.mkdirSync(record.userData, { recursive: true });
    backend.mkdirSync(record.sessionData, { recursive: true });
    backend.writeFileSync(path.join(record.userData, 'untouched.data'), 'synthetic profile bytes');
  }
  const calls = [];
  const processes = new Map();
  const helperIdentity = identity(path.join(candidate.bundlePath, 'Contents/MacOS', record.appName));
  let self = helperIdentity;
  processes.set(self.pid, { ...self, ppid: 0 });
  let complete = true;
  let now = 100000;
  const native = {
    platform: 'darwin', architecture: 'arm64', supported() {},
    identity: async () => self,
    observe: async expected => {
      if (!complete) return 'unknown';
      if (expected.boot !== 'synthetic-boot') return 'stale';
      const found = processes.get(expected.pid);
      return !found ? 'dead' : sameProcess(found, expected) ? 'live' : 'stale';
    },
    processTable: async () => ({ complete, boot: 'synthetic-boot', processes: [...processes.values()] }),
    runtimePath: (bundlePath, receipt) => path.join(bundlePath, 'Contents/MacOS', receipt.appName),
    verifyBundle: async (bundlePath, expected) => {
      calls.push(['verifyBundle', bundlePath]);
      ensure(canonical(await readBuildReceipt(bundlePath, { synthetic, fs: io })) === canonical(expected), 'Synthetic bundle mismatch.', 'integrity');
      return expected;
    },
    legacyIdentity: directory => legacyIdentity(directory, backend),
    verifyLegacy: async (bundlePath, expected) => { ensure(canonical(await legacyIdentity(bundlePath, backend)) === canonical(expected), 'Legacy mismatch.', 'integrity'); return expected; },
    checkTarget: async (value, bytes) => { calls.push(['checkTarget', value.targetPath, bytes]); },
    copyBundle: async (source, destination) => {
      calls.push(['copyBundle', source, destination]);
      await yieldTurn();
      ensure(backend.lstatSync(destination).isDirectory(), 'Synthetic stage was not created.', 'recovery-required');
      for (const name of backend.readdirSync(source)) backend.cpSync(path.join(source, name), path.join(destination, name), { recursive: true, force: false, errorOnExist: true });
    },
    spawnHelper: async (...args) => { calls.push(['spawnHelper', ...args]); return { pid: 202 }; },
    launch: async (value, journal) => {
      calls.push(['launch', value.targetPath, journal.sequence]);
      const launched = identity(path.join(value.targetPath, 'Contents/MacOS', value.appName), 303);
      processes.set(launched.pid, { ...launched, ppid: self.pid });
      return { pid: launched.pid };
    },
  };
  const adapters = { native, clock: () => now, checkpoint, fs: io };
  const engine = createTransaction(adapters);
  const locked = operation => engine.state.withGate(record, self, operation);
  const prepare = () => locked(() => engine.prepare(record, candidate, { kind }));
  const activate = () => locked(() => engine.activate(record, self));
  const start = async () => {
    await prepare();
    let journal = await activate();
    journal = await locked(() => engine.requestLaunch(record, journal, self));
    const launched = processes.get(303);
    const processIdentity = { pid: launched.pid, start: launched.start, boot: launched.boot, executable: launched.executable };
    journal = await locked(() => engine.registerLaunch(record, processIdentity, journal.operationId, journal.sequence));
    return { journal, launched: processIdentity };
  };
  return { root, record, candidate, prior, native, engine, calls, processes, adapters, locked, prepare, activate, start, helperIdentity,
    get self() { return self; }, setSelf(value) { self = value; if (!processes.has(value.pid)) processes.set(value.pid, { ...value, ppid: 0 }); },
    setComplete(value) { complete = value; }, setNow(value) { now = value; },
    async writeRecord() { await atomicWrite(recordPath(targetPath), record, { fs: io }); },
  };
}
function fakeApp(name) {
  const app = new EventEmitter();
  const calls = [];
  Object.assign(app, { isPackaged: true, calls, getName: () => name,
    setPath: (key, value) => calls.push(['setPath', key, value]), requestSingleInstanceLock: () => { calls.push(['singleton']); return true; },
    releaseSingleInstanceLock: () => calls.push(['releaseSingleton']), exit: code => calls.push(['exit', code]),
    quit: () => { throw new Error('Updater must never quit an app'); }, setName: () => { throw new Error('Updater must not manufacture application identity'); },
  });
  return app;
}
module.exports = { manifest, fixture, identity, writeBundle, legacyIdentity, fakeApp, fastFs, createMemFs };
