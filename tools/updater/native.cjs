'use strict';

const fs = require('node:fs/promises');
const path = require('node:path');
const crypto = require('node:crypto');
const cp = require('node:child_process');
const { promisify } = require('node:util');
const { ensure, UpdateError, object, integer, text, inside, readJson, readBuildReceipt, canonical, validateProcess, validateUnresolvedProcess, assertNoSymlink, syncDirectory, MAX_EXPANDED_BYTES, MAX_FILE_COUNT, SYNTHETIC_ID } = require('./contract.cjs');

const { requirement, parseSignatureDetails, verifySignatureDetails, parseDesignatedRequirement, verifyDesignatedRequirement } = require('./signing.cjs');

const INVENTORY_PATH = path.join(__dirname, 'process-inventory');
const MAX_INVENTORY_BYTES = 4 * 1024 * 1024;
const MAX_INVENTORY_PROCESSES = 32768;
const MAX_TARGET_BYTES = 64 * 1024;
const INVENTORY_FAILURE_STAGES = new Set(['allocation', 'boot', 'enumeration', 'output', 'process-before', 'kernel', 'process-identity', 'zombie-before', 'path-before', 'process-middle', 'zombie-middle', 'path-after', 'process-after', 'zombie-after', 'observer', 'boot-after', 'attestation']);
const INVENTORY_FAILURE_RECHECKS = new Set(['not-run', 'same-live', 'reused', 'unavailable']);

function inventoryProcessClass(value) {
  const match = /^(pid1|other),(zero|nonzero),(yes|no),(yes|no),(idle|run|sleep|stop|zombie|other),(root|caller|other),(root|caller|other),(root|caller|other)$/.exec(value);
  if (!match || match[0] !== value) return null;
  const [, pid, parent, system, exiting, state, effectiveUid, realUid, savedUid] = match;
  return { pid, parent, system, exiting, state, effectiveUid, realUid, savedUid };
}

function inventoryFailure(cause) {
  // Native output may contain process data; only this closed diagnostic record is publishable.
  const match = typeof cause?.stderr === 'string' && /^HQ inventory failure: stage=([a-z-]+) errno=([0-9]{1,4})(?: recheck=([a-z-]+)(?: path-result=(zero|negative|invalid-positive) before=([a-z0-9,-]+) recheck-class=([a-z0-9,-]+))?)?\n?$/.exec(cause.stderr);
  const before = match?.[4] ? inventoryProcessClass(match[5]) : null;
  const recheckClass = match?.[4] ? inventoryProcessClass(match[6]) : null;
  const validClasses = !match?.[4] || (
    ['path-before', 'path-after'].includes(match[1]) && before && (
      match[3] === 'same-live' ? recheckClass && recheckClass.pid === before.pid && recheckClass.state !== 'zombie' :
        match[3] === 'not-run' ? match[6] === 'not-run' :
          ['unavailable', 'reused'].includes(match[3]) && match[6] === 'unknown'
    )
  );
  const valid = match && match[0] === cause.stderr && INVENTORY_FAILURE_STAGES.has(match[1]) && Number(match[2]) <= 4095 && (match[3] === undefined || INVENTORY_FAILURE_RECHECKS.has(match[3])) && validClasses;
  const launchErrno = Number.isInteger(cause?.errno) && Math.abs(cause.errno) <= 4095 ? Math.abs(cause.errno) : null;
  return {
    stage: valid ? match[1] : 'unavailable', errno: valid ? Number(match[2]) : launchErrno,
    exitCode: Number.isInteger(cause?.code) && cause.code >= 0 && cause.code <= 255 ? cause.code : null,
    signal: ['SIGABRT', 'SIGBUS', 'SIGILL', 'SIGINT', 'SIGKILL', 'SIGSEGV', 'SIGTERM', 'SIGTRAP'].includes(cause?.signal) ? cause.signal : null,
    // Legacy helpers supply no recheck evidence; diagnostic labels never authorize activation.
    recheck: valid && match[3] !== undefined ? match[3] : 'unavailable',
    ...(valid && match[4] ? { pathResult: match[4], before, recheckClass: recheckClass ?? match[6] } : {}),
  };
}

const timestamp = (value, label) => text(value, /^[1-9][0-9]{0,15}:[0-9]{6}$/, label, 23);
function inventoryRow(row, boot, unresolvedAllowed) {
  if (unresolvedAllowed && row !== null && typeof row === 'object' && row.executable === null) {
    // Schema 2 names an unlinked live executable explicitly; policy, not parsing, decides its effect.
    const unresolved = validateUnresolvedProcess(row);
    timestamp(row.start, 'inventory process start');
    ensure(row.boot === boot, 'Inconsistent process inventory.');
    return { pid: unresolved.pid, start: unresolved.start, boot: unresolved.boot, executable: null, ppid: unresolved.ppid, pathError: unresolved.pathError, uidClass: unresolved.uidClass, csops: unresolved.csops };
  }
  object(row, ['pid', 'ppid', 'start', 'boot', 'executable'], 'inventory process');
  const identity = validateProcess({ pid: row.pid, start: row.start, boot: row.boot, executable: row.executable });
  integer(row.ppid, 0, 0x7fffffff, 'inventory parent PID');
  timestamp(row.start, 'inventory process start');
  ensure(row.boot === boot, 'Inconsistent process inventory.');
  return { ...identity, ppid: row.ppid };
}

function parseProcessInventory(output, observerPid) {
  try {
    ensure(typeof output === 'string' && Buffer.byteLength(output, 'utf8') <= MAX_INVENTORY_BYTES, 'Invalid process inventory output.');
    const value = object(JSON.parse(output), ['schemaVersion', 'complete', 'boot', 'processes'], 'process inventory');
    // Schema 1 helpers fail closed on every unnamed executable, so their rows remain a strict subset.
    ensure([1, 2].includes(value.schemaVersion) && value.complete === true && Array.isArray(value.processes) && value.processes.length > 0 && value.processes.length <= MAX_INVENTORY_PROCESSES, 'Incomplete process inventory.');
    timestamp(value.boot, 'inventory boot identity');
    integer(observerPid, 1, 0x7fffffff, 'inventory observer PID');
    const seen = new Set();
    const processes = [];
    let observed = false;
    for (const row of value.processes) {
      const parsed = inventoryRow(row, value.boot, value.schemaVersion === 2);
      ensure(!seen.has(parsed.pid), 'Inconsistent process inventory.');
      seen.add(parsed.pid);
      if (parsed.pid === observerPid) {
        // Only this completed observation child is exempt; names cannot exempt another live process.
        ensure(parsed.ppid === process.pid && parsed.executable === INVENTORY_PATH, 'Inventory observer identity differs.');
        observed = true;
      } else processes.push(parsed);
    }
    ensure(observed, 'Inventory observer identity is missing.');
    return { complete: true, boot: value.boot, processes };
  } catch (cause) {
    throw new UpdateError('recovery-required', 'Process inventory is incomplete; activation is held.', { cause });
  }
}

function parseTargetedProcess(output, observerPid, expectedPid) {
  try {
    ensure(typeof output === 'string' && Buffer.byteLength(output, 'utf8') <= MAX_TARGET_BYTES, 'Invalid targeted process output.');
    // A distinct closed shape: no caller can mistake one PID observation for a host scan.
    const value = object(JSON.parse(output), ['schemaVersion', 'mode', 'boot', 'observer', 'target'], 'targeted process observation');
    ensure(value.schemaVersion === 2 && value.mode === 'pid', 'Unsupported targeted process observation.');
    timestamp(value.boot, 'inventory boot identity');
    integer(observerPid, 1, 0x7fffffff, 'inventory observer PID');
    integer(expectedPid, 1, 0x7fffffff, 'targeted process ID');
    object(value.observer, ['pid', 'ppid', 'executable'], 'targeted observer');
    ensure(value.observer.pid === observerPid && value.observer.ppid === process.pid && value.observer.executable === INVENTORY_PATH, 'Inventory observer identity differs.');
    const target = value.target;
    ensure(target !== null && typeof target === 'object' && !Array.isArray(target), 'Invalid targeted process.');
    if (target.status === 'absent' || target.status === 'zombie') {
      object(target, ['status', 'pid'], 'targeted process');
      ensure(target.pid === expectedPid, 'Targeted process differs.');
      return { boot: value.boot, target: { status: target.status, pid: target.pid, boot: value.boot } };
    }
    ensure(target.status === 'present' || target.status === 'unresolved', 'Invalid targeted process status.');
    const { status, ...row } = target;
    const parsed = inventoryRow(row, value.boot, status === 'unresolved');
    ensure(parsed.pid === expectedPid && (status === 'unresolved') === (parsed.executable === null), 'Targeted process differs.');
    return { boot: value.boot, target: { status, ...parsed } };
  } catch (cause) {
    throw new UpdateError('recovery-required', 'Targeted process observation is incomplete; activation is held.', { cause });
  }
}

function createNativeAdapter({ fs: io = fs, execFile = promisify(cp.execFile), spawn = cp.spawn, platform = process.platform, architecture = process.arch } = {}) {
  function supported() { ensure(platform === 'darwin', 'Native activation is unavailable on this platform.', 'unavailable'); }
  async function execute(file, args) {
    supported();
    const pending = execFile(file, args, { encoding: 'utf8', timeout: 30000, maxBuffer: MAX_INVENTORY_BYTES, env: { PATH: '/usr/bin:/bin:/usr/sbin:/sbin', LC_ALL: 'C' } });
    const observerPid = pending.child?.pid;
    return { ...await pending, observerPid };
  }
  /** Runs a command that comes with Apple's developer tools. Without them its launcher still starts and exits with an error, which says nothing about the bundle. */
  async function executeDeveloperTool(tool, file, args) {
    try { return await execute(file, args); } catch (cause) {
      if (typeof cause.code === 'number') {
        try { await execute('/usr/bin/xcrun', ['--find', tool]); } catch { throw new UpdateError('unverified', `Apple's ${tool} tool is unavailable.`, { cause }); }
      }
      throw cause;
    }
  }
  async function observeNative(args) {
    try { return await execute(INVENTORY_PATH, args); } catch (cause) {
      const diagnostic = inventoryFailure(cause);
      const error = new UpdateError('recovery-required', `Process inventory is unavailable; activation is held. ${JSON.stringify(diagnostic)}`, { cause });
      error.inventoryFailure = diagnostic;
      throw error;
    }
  }
  async function processTable() {
    supported();
    const observation = await observeNative([]);
    return parseProcessInventory(observation.stdout, observation.observerPid);
  }
  // One exact PID, without a host scan: status is absent, zombie, present or unresolved.
  async function processInfo(pid) {
    supported();
    integer(pid, 1, 0x7fffffff, 'targeted process ID');
    const observation = await observeNative(['--pid', String(pid)]);
    return parseTargetedProcess(observation.stdout, observation.observerPid, pid).target;
  }
  async function identity(pid = process.pid) {
    const target = await processInfo(pid);
    ensure(target.status === 'present', 'Process identity is unavailable.', 'recovery-required');
    return validateProcess({ pid: target.pid, start: target.start, boot: target.boot, executable: target.executable });
  }
  async function observe(expected) {
    if (!Number.isSafeInteger(expected?.pid) || expected.pid < 1 || expected.pid > 0x7fffffff) return 'unknown';
    let target;
    try { target = await processInfo(expected.pid); } catch { return 'unknown'; }
    if (target.boot !== expected.boot) return 'stale';
    if (target.status === 'absent' || target.status === 'zombie') return 'dead';
    if (target.start !== expected.start) return 'stale';
    // The same birth is provably alive even when its executable has no current name.
    if (target.status === 'unresolved') return 'live';
    // The same birth running another executable cannot prove a lease stale or live.
    return target.executable === expected.executable ? 'live' : 'unknown';
  }
  function runtimePath(bundlePath, receipt) {
    return path.join(bundlePath, 'Contents/MacOS', receipt?.bundleId === SYNTHETIC_ID ? 'HQ Updater Test' : 'HQ');
  }
  async function verifyBundle(bundlePath, expected) {
    try { return await verifyBundleContents(bundlePath, expected); } catch (cause) {
      if (Number.isInteger(cause.code) && cause.code > 0 && !cause.killed && !cause.signal) throw new UpdateError('integrity', 'Native bundle verification rejected the bundle contents.', { cause });
      throw cause;
    }
  }
  async function verifyBundleContents(bundlePath, expected) {
    supported();
    await assertNoSymlink(bundlePath, { fs: io });
    const synthetic = expected.bundleId === SYNTHETIC_ID;
    const receipt = await readBuildReceipt(bundlePath, { fs: io, synthetic });
    ensure(canonical(receipt) === canonical(expected), 'Bundle receipt differs from the accepted build.', 'integrity');
    const pkg = await readJson(path.join(bundlePath, 'Contents/Resources/app/package.json'), { fs: io });
    ensure(pkg?.name === (synthetic ? 'hq-updater-test' : 'hq') && pkg.productName === receipt.appName, 'Package application identity differs.', 'integrity');
    const plist = async key => String((await execute('/usr/libexec/PlistBuddy', ['-c', `Print :${key}`, path.join(bundlePath, 'Contents/Info.plist')])).stdout).trim();
    ensure(await plist('CFBundleIdentifier') === receipt.bundleId && await plist('CFBundleExecutable') === receipt.appName && await plist('CFBundleName') === receipt.appName, 'Native application identity differs.', 'integrity');
    const arch = String((await executeDeveloperTool('lipo', '/usr/bin/lipo', ['-archs', runtimePath(bundlePath, receipt)])).stdout).trim();
    ensure(arch === (receipt.architecture === 'x64' ? 'x86_64' : 'arm64'), 'Bundle architecture differs.', 'integrity');
    await execute('/usr/bin/codesign', ['--verify', '--deep', '--strict', bundlePath]);
    const signature = await execute('/usr/bin/codesign', ['--display', '--verbose=4', bundlePath]);
    try {
      const details = parseSignatureDetails(`${signature.stdout ?? ''}\n${signature.stderr ?? ''}`);
      verifySignatureDetails(details, receipt.bundleId, Boolean(receipt.signingPolicy));
      if (receipt.signingPolicy) {
        await execute('/usr/bin/codesign', ['--verify', '--deep', '--strict', '-R', `=${requirement(receipt.bundleId)}`, bundlePath]);
        const designated = await execute('/usr/bin/codesign', ['--display', '-r-', bundlePath]);
        verifyDesignatedRequirement(parseDesignatedRequirement(`${designated.stdout ?? ''}\n${designated.stderr ?? ''}`), receipt.bundleId);
        await executeDeveloperTool('stapler', '/usr/bin/xcrun', ['stapler', 'validate', bundlePath]);
        await execute('/usr/sbin/spctl', ['--assess', '--type', 'execute', '--verbose=2', bundlePath]);
      }
    } catch (cause) {
      if (cause.killed || cause.signal || (cause.code && typeof cause.code !== 'number')) throw cause;
      throw new UpdateError('integrity', 'Code signing admission failed.', { cause });
    }
    return receipt;
  }
  async function legacyIdentity(bundlePath) {
    await assertNoSymlink(bundlePath, { fs: io });
    const files = { bootstrapSha256: 'local-bootstrap.cjs', packageSha256: 'package.json', mainSha256: 'apps/desktop/dist-electron/main.js' };
    const result = { kind: 'legacy' };
    for (const [key, file] of Object.entries(files)) {
      const filename = path.join(bundlePath, 'Contents/Resources/app', file);
      await assertNoSymlink(filename, { fs: io });
      const bytes = await io.readFile(filename);
      ensure(bytes.length <= 16 * 1024 * 1024, 'Legacy source metadata exceeds its bound.', 'invalid');
      result[key] = crypto.createHash('sha256').update(bytes).digest('hex');
    }
    return result;
  }
  async function verifyLegacy(bundlePath, expected, record) {
    ensure(canonical(await legacyIdentity(bundlePath)) === canonical(expected), 'Legacy source identity changed.', 'stale-candidate');
    const pkg = await readJson(path.join(bundlePath, 'Contents/Resources/app/package.json'), { fs: io });
    ensure(pkg?.name === (record.synthetic ? 'hq-updater-test' : 'hq') && pkg.productName === record.appName, 'Legacy application metadata differs.', 'incompatible');
    const id = String((await execute('/usr/libexec/PlistBuddy', ['-c', 'Print :CFBundleIdentifier', path.join(bundlePath, 'Contents/Info.plist')])).stdout).trim();
    ensure(id === record.bundleId, 'Legacy bundle identity differs.', 'incompatible');
    return expected;
  }
  async function checkTarget(record, requiredBytes) {
    supported();
    await assertNoSymlink(path.dirname(record.targetPath), { fs: io });
    await assertNoSymlink(record.targetPath, { fs: io, missingLeaf: true });
    const parent = await io.stat(path.dirname(record.targetPath));
    ensure(parent.uid === process.getuid(), 'Target directory is not owned by this user.', 'permission');
    await io.access(path.dirname(record.targetPath), require('node:fs').constants.W_OK);
    try {
      const target = await io.lstat(record.targetPath);
      ensure(target.isDirectory() && target.uid === process.getuid(), 'Target bundle ownership differs.', 'permission');
    } catch (error) { if (error.code !== 'ENOENT') throw error; }
    const space = await io.statfs(path.dirname(record.targetPath));
    ensure(Number(space.bavail) * Number(space.bsize) >= requiredBytes, 'Insufficient installation space.', 'space');
    ensure(architecture === record.installed.architecture || record.installed.kind === 'legacy', 'Native architecture differs.', 'incompatible');
  }
  async function inspectTree(bundlePath, { synchronize = false } = {}) {
    let bytes = 0;
    let entries = 0;
    async function visit(filename) {
      const stat = await io.lstat(filename);
      ensure(++entries <= MAX_FILE_COUNT, 'Bundle has too many entries.', 'integrity');
      if (stat.isSymbolicLink()) {
        const target = await io.realpath(filename);
        ensure(inside(bundlePath, target), 'Bundle symlink escapes the bundle.', 'integrity');
      } else if (stat.isDirectory()) {
        for (const name of await io.readdir(filename)) await visit(path.join(filename, name));
        if (synchronize) await syncDirectory(filename, { fs: io });
      } else {
        ensure(stat.isFile() && stat.nlink === 1, 'Bundle contains a special file or hard link.', 'integrity');
        bytes += stat.size;
        ensure(bytes <= MAX_EXPANDED_BYTES, 'Bundle exceeds expanded-size limit.', 'integrity');
        if (synchronize) {
          const handle = await io.open(filename, 'r');
          try { await handle.sync(); } finally { await handle.close(); }
        }
      }
    }
    await visit(bundlePath);
    return { bytes, entries };
  }
  async function copyBundle(source, destination, expected) {
    object(expected, ['dev', 'ino', 'uid'], 'created stage identity');
    ensure(Object.values(expected).every(part => typeof part === 'string' && /^[0-9]{1,24}$/.test(part)) && expected.uid === String(process.getuid()), 'Created stage identity is unavailable.', 'recovery-required');
    const constants = require('node:fs').constants;
    const handle = await io.open(destination, constants.O_RDONLY | constants.O_DIRECTORY | constants.O_NOFOLLOW);
    try {
      async function sameDestination() {
        await assertNoSymlink(destination, { fs: io });
        for (const stat of [await handle.stat({ bigint: true }), await io.lstat(destination, { bigint: true })]) {
          ensure(stat.isDirectory() && ['dev', 'ino', 'uid'].every(key => String(stat[key]) === expected[key]), 'Created stage directory changed during copy.', 'recovery-required');
        }
      }
      await sameDestination();
      ensure((await io.readdir(destination)).length === 0, 'Created stage directory is not empty.', 'recovery-required');
      await inspectTree(source);
      await sameDestination();
      ensure((await io.readdir(destination)).length === 0, 'Created stage directory changed before copying.', 'recovery-required');
      for (const name of await io.readdir(source)) {
        await sameDestination();
        await io.cp(path.join(source, name), path.join(destination, name), { recursive: true, errorOnExist: true, force: false, dereference: false, verbatimSymlinks: true, filter: async () => { await sameDestination(); return true; } });
      }
      await sameDestination();
      await inspectTree(destination, { synchronize: true });
      await sameDestination();
      await syncDirectory(path.dirname(destination), { fs: io });
    } finally { await handle.close(); }
  }
  async function spawnDetached(executable, args, environment) {
    return new Promise((resolve, reject) => {
      let child;
      try { child = spawn(executable, args, { detached: true, stdio: 'ignore', env: environment }); } catch (cause) { reject(new UpdateError('recovery-required', 'Process launch result is unknown.', { cause })); return; }
      child.once('error', cause => { const error = new UpdateError('recovery-required', 'Process launch failed; inspect before retry.', { cause }); error.unknownEffect = true; reject(error); });
      child.once('spawn', () => { child.unref(); resolve({ pid: child.pid }); });
    });
  }
  function environment() {
    const result = {};
    for (const key of ['HOME', 'USER', 'LOGNAME', 'TMPDIR', 'LANG']) if (process.env[key]) result[key] = process.env[key];
    return { ...result, PATH: '/usr/bin:/bin:/usr/sbin:/sbin' };
  }
  async function spawnHelper(record, candidate, operationId) {
    const executable = runtimePath(candidate.bundlePath, candidate.manifest);
    const helper = path.join(candidate.bundlePath, 'Contents/Resources/app/tools/updater/helper.cjs');
    return spawnDetached(executable, [helper, '--record', require('./contract.cjs').recordPath(record.targetPath), '--operation', operationId], { ...environment(), ELECTRON_RUN_AS_NODE: '1' });
  }
  async function launch(record, journal) {
    return spawnDetached(runtimePath(record.targetPath, journal.candidate.manifest), [`--hq-update-operation=${journal.operationId}`, `--hq-update-sequence=${journal.sequence}`], environment());
  }
  return { platform, architecture, supported, identity, observe, processInfo, processTable, runtimePath, verifyBundle, verifyLegacy, legacyIdentity, checkTarget, copyBundle, inspectTree, spawnHelper, launch };
}
module.exports = { createNativeAdapter, parseProcessInventory, parseTargetedProcess, inventoryFailure, INVENTORY_PATH };
