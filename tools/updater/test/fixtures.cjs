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
// Wrapping node:fs sync primitives avoids libuv threadpool IPC overhead across tens of thousands of tiny fixture ops.
// Real handle.sync() / syncDirectory() durability stays directly tested in contract.test.cjs and native.test.cjs.
const fastFs = {
  async open(file, flags = 'r', mode) {
    const fd = fsSync.openSync(file, flags, mode);
    let closed = false;
    return {
      fd,
      async stat(options) { return fsSync.fstatSync(fd, options); },
      async readFile(options) { return fsSync.readFileSync(fd, options); },
      async writeFile(data, options) { fsSync.writeFileSync(fd, data, options); },
      async read(buffer, offset, length, position) {
        const bytesRead = fsSync.readSync(fd, buffer, offset, length, position);
        return { bytesRead, buffer };
      },
      async sync() {},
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
  async mkdir(directory, options) { return fsSync.mkdirSync(directory, options); },
  async rename(from, to) { fsSync.renameSync(from, to); },
  async unlink(file) { fsSync.unlinkSync(file); },
  async rmdir(directory, options) { fsSync.rmdirSync(directory, options); },
  async rm(target, options) { fsSync.rmSync(target, options); },
  async readFile(file, options) { return fsSync.readFileSync(file, options); },
  async writeFile(file, data, options) { fsSync.writeFileSync(file, data, options); },
  async access(file, mode) { fsSync.accessSync(file, mode); },
  async statfs(file, options) { return fsSync.statfsSync(file, options); },
  async realpath(file, options) { return fsSync.realpathSync(file, options); },
  async symlink(target, location, type) { fsSync.symlinkSync(target, location, type); },
  async readlink(file, options) { return fsSync.readlinkSync(file, options); },
  async chmod(file, mode) { fsSync.chmodSync(file, mode); },
  async cp(source, destination, options) {
    if (typeof options?.filter === 'function') return fs.cp(source, destination, options);
    fsSync.cpSync(source, destination, options);
  },
};

// Faithful in-memory POSIX filesystem for high-volume seeded state-machine property tests.
// Preserves unique inodes, dev/uid/mode metadata, O_NOFOLLOW, O_DIRECTORY, O_EXCL, symlinks and atomic rename
// without paying kernel disk-mutation syscalls across dozens of seeded sequences and interruption sweeps.
function createMemFs() {
  const { constants } = fsSync;
  const uid = typeof process.getuid === 'function' ? process.getuid() : 0;
  let nextIno = 1;
  const err = (code, message) => Object.assign(new Error(`${code}: ${message}`), { code });
  const dirNode = (mode = 0o755) => ({ type: 'dir', dev: 1, ino: nextIno++, uid, mode, entries: new Map() });
  const fileNode = (data = Buffer.alloc(0), mode = 0o600) => ({ type: 'file', dev: 1, ino: nextIno++, uid, mode, data });
  const linkNode = target => ({ type: 'symlink', dev: 1, ino: nextIno++, uid, mode: 0o777, target });
  const root = dirNode(0o755);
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
  function resolve(rawPath, { followLeaf = true, depth = 0 } = {}) {
    if (depth > 40) throw err('ELOOP', rawPath);
    const normalized = path.resolve(rawPath);
    const parts = normalized.split(path.sep).filter(Boolean);
    let node = root;
    let current = path.sep;
    for (let i = 0; i < parts.length; i++) {
      if (node.type !== 'dir') throw err('ENOTDIR', rawPath);
      const part = parts[i];
      const next = node.entries.get(part);
      if (!next) throw err('ENOENT', rawPath);
      current = current === path.sep ? path.sep + part : `${current}${path.sep}${part}`;
      const isLast = i === parts.length - 1;
      if (next.type === 'symlink' && (!isLast || followLeaf)) {
        const target = path.isAbsolute(next.target) ? next.target : path.resolve(path.dirname(current), next.target);
        const remainder = parts.slice(i + 1);
        return resolve(remainder.length ? path.join(target, ...remainder) : target, { followLeaf, depth: depth + 1 });
      }
      node = next;
    }
    return node;
  }
  function resolveParent(rawPath) {
    const normalized = path.resolve(rawPath);
    const parentPath = path.dirname(normalized);
    const name = path.basename(normalized);
    const parent = resolve(parentPath, { followLeaf: true });
    if (parent.type !== 'dir') throw err('ENOTDIR', rawPath);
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
    for (const [name, child] of node.entries) {
      const rel = prefix ? path.join(prefix, name) : name;
      out.push(rel);
      if (child.type === 'dir') collectRecursive(child, rel, out);
    }
  }
  function parseFlags(flags) {
    if (typeof flags === 'number') {
      return {
        create: Boolean(flags & constants.O_CREAT),
        excl: Boolean(flags & constants.O_EXCL),
        trunc: Boolean(flags & constants.O_TRUNC),
        noFollow: Boolean(flags & constants.O_NOFOLLOW),
        directory: Boolean(flags & constants.O_DIRECTORY),
      };
    }
    const str = String(flags);
    return {
      create: str.includes('w') || str.includes('a'),
      excl: str.includes('x'),
      trunc: str.includes('w'),
      noFollow: false,
      directory: false,
    };
  }
  const mem = {
    isMemory: true,
    statSync(file, options) { return makeStat(resolve(file, { followLeaf: true }), options); },
    lstatSync(file, options) { return makeStat(resolve(file, { followLeaf: false }), options); },
    readdirSync(directory, options) {
      const node = resolve(directory, { followLeaf: true });
      if (node.type !== 'dir') throw err('ENOTDIR', directory);
      if (!options?.recursive) return [...node.entries.keys()];
      const out = [];
      collectRecursive(node, '', out);
      return out;
    },
    mkdirSync(directory, options) {
      const mode = typeof options === 'number' ? options : options?.mode ?? 0o755;
      if (options?.recursive) {
        const parts = path.resolve(directory).split(path.sep).filter(Boolean);
        let node = root;
        for (let i = 0; i < parts.length; i++) {
          const part = parts[i];
          let next = node.entries.get(part);
          if (!next) { next = dirNode(mode); node.entries.set(part, next); }
          else if (next.type === 'symlink') next = resolve(path.join(path.sep, ...parts.slice(0, i + 1)));
          if (next.type !== 'dir') throw err('EEXIST', directory);
          node = next;
        }
        return directory;
      }
      const { parent, name } = resolveParent(directory);
      if (parent.entries.has(name)) throw err('EEXIST', directory);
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
      return fromBuffer(node.data, options);
    },
    writeFileSync(file, data, options) {
      const { parent, name } = resolveParent(file);
      const existing = parent.entries.get(name);
      const buf = toBuffer(data, options);
      if (existing) {
        const target = existing.type === 'symlink' ? resolve(file, { followLeaf: true }) : existing;
        if (target.type === 'dir') throw err('EISDIR', file);
        target.data = buf;
      } else {
        parent.entries.set(name, fileNode(buf, options?.mode ?? 0o600));
      }
    },
    renameSync(from, to) {
      const src = resolveParent(from);
      const node = src.parent.entries.get(src.name);
      if (!node) throw err('ENOENT', from);
      const dst = resolveParent(to);
      if (src.parent === dst.parent && src.name === dst.name) return;
      const existing = dst.parent.entries.get(dst.name);
      if (existing && existing.type === 'dir' && existing.entries.size > 0) throw err('ENOTEMPTY', to);
      src.parent.entries.delete(src.name);
      dst.parent.entries.set(dst.name, node);
    },
    unlinkSync(file) {
      const { parent, name } = resolveParent(file);
      const node = parent.entries.get(name);
      if (!node) throw err('ENOENT', file);
      if (node.type === 'dir') throw err('EISDIR', file);
      parent.entries.delete(name);
    },
    rmdirSync(directory) {
      const { parent, name } = resolveParent(directory);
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
      if (node.type === 'dir' && !options?.recursive) throw err('EISDIR', target);
      resolved.parent.entries.delete(resolved.name);
    },
    cpSync(source, destination, options) {
      const srcNode = resolve(source, { followLeaf: false });
      const { parent, name } = resolveParent(destination);
      if (parent.entries.has(name) && options?.errorOnExist) throw err('EEXIST', destination);
      parent.entries.set(name, cloneTree(srcNode));
    },
    symlinkSync(target, location) {
      const { parent, name } = resolveParent(location);
      if (parent.entries.has(name)) throw err('EEXIST', location);
      parent.entries.set(name, linkNode(target));
    },
    async open(file, flags = 'r', mode = 0o600) {
      const f = parseFlags(flags);
      let node;
      if (f.create) {
        const { parent, name } = resolveParent(file);
        const existing = parent.entries.get(name);
        if (existing) {
          if (f.excl) throw err('EEXIST', file);
          if (f.noFollow && existing.type === 'symlink') throw err('ELOOP', file);
          node = existing.type === 'symlink' ? resolve(file, { followLeaf: true }) : existing;
          if (node.type === 'dir') throw err('EISDIR', file);
          if (f.trunc) node.data = Buffer.alloc(0);
        } else {
          node = fileNode(Buffer.alloc(0), mode);
          parent.entries.set(name, node);
        }
      } else {
        const leaf = resolve(file, { followLeaf: false });
        if (f.noFollow && leaf.type === 'symlink') throw err('ELOOP', file);
        node = leaf.type === 'symlink' ? resolve(file, { followLeaf: true }) : leaf;
        if (f.directory && node.type !== 'dir') throw err('ENOTDIR', file);
      }
      return {
        async stat(options) { return makeStat(node, options); },
        async readFile(options) {
          if (node.type === 'dir') throw err('EISDIR', file);
          return fromBuffer(node.data, options);
        },
        async writeFile(data, options) {
          if (node.type === 'dir') throw err('EISDIR', file);
          node.data = toBuffer(data, options);
        },
        async read(buffer, offset, length, position) {
          const pos = position ?? 0;
          const bytesRead = node.data.copy(buffer, offset, pos, pos + length);
          return { bytesRead, buffer };
        },
        async sync() {},
        async close() {},
      };
    },
    async stat(file, options) { return mem.statSync(file, options); },
    async lstat(file, options) { return mem.lstatSync(file, options); },
    async readdir(directory, options) { return mem.readdirSync(directory, options); },
    async mkdir(directory, options) { return mem.mkdirSync(directory, options); },
    async rename(from, to) { mem.renameSync(from, to); },
    async unlink(file) { mem.unlinkSync(file); },
    async rmdir(directory) { mem.rmdirSync(directory); },
    async rm(target, options) { mem.rmSync(target, options); },
    async readFile(file, options) { return mem.readFileSync(file, options); },
    async writeFile(file, data, options) { mem.writeFileSync(file, data, options); },
    async cp(source, destination, options) { mem.cpSync(source, destination, options); },
    async symlink(target, location) { mem.symlinkSync(target, location); },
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
