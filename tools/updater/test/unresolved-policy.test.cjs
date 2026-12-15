'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const crypto = require('node:crypto');
const { evaluateUnresolvedProcesses, hqSigningIdentifier, signatureClass } = require('../state.cjs');
const { rootCodeHashes, fileHashes, codeDirectoryHashes } = require('../code-hash.cjs');
const { atomicWrite, transactionPaths, receiptOf } = require('../contract.cjs');
const { fixture, identity, fastFs } = require('./fixtures.cjs');

// Synthetic signing claims only; none of these names a real foreign program.
const FOREIGN = 'com.example.synthetic-daemon';
const TEAM = 'EXAMPLE123';
const HASH = 'e'.repeat(40);
const csops = {
  unavailable: { ok: false, valid: false, platform: false, adhoc: false, identifier: null, teamId: null, cdhash: null },
  unsigned: { ok: true, valid: false, platform: false, adhoc: false, identifier: null, teamId: null, cdhash: null },
  invalid: { ok: true, valid: false, platform: false, adhoc: false, identifier: FOREIGN, teamId: null, cdhash: HASH },
  platform: { ok: true, valid: true, platform: true, adhoc: false, identifier: 'com.example.platform-tool', teamId: null, cdhash: HASH },
  adhoc: { ok: true, valid: true, platform: false, adhoc: true, identifier: FOREIGN, teamId: null, cdhash: HASH },
  unattributed: { ok: true, valid: true, platform: false, adhoc: false, identifier: FOREIGN, teamId: null, cdhash: HASH },
  certificate: { ok: true, valid: true, platform: false, adhoc: false, identifier: FOREIGN, teamId: TEAM, cdhash: HASH },
};
// An HQ writer runs as the installing user; only a process that is root in every credential slot is privileged.
const classes = { caller: { effective: 'caller', real: 'caller', saved: 'caller' }, root: { effective: 'root', real: 'root', saved: 'root' } };
const uidClass = classes.caller;
const unresolved = (pid, attestation, { ppid = 1, start = `start-${pid}`, boot = 'synthetic-boot', uid = 'caller' } = {}) =>
  ({ pid, ppid, start, boot, executable: null, pathError: 'ENOENT', uidClass: { ...classes[uid] }, csops: { ...attestation } });
const named = (pid, executable, ppid = 1) => ({ ...identity(executable, pid), ppid });
const decisionOf = async (rows, options) => Object.fromEntries([...await evaluateUnresolvedProcesses(rows, options)].map(([pid, item]) => [pid, `${item.decision}:${item.basis}`]));

// A minimal thin Mach-O whose embedded signature holds one CodeDirectory.
function machO(seed, { hashType = 2 } = {}) {
  const directory = Buffer.alloc(48);
  directory.writeUInt32BE(0xfade0c02, 0);
  directory.writeUInt32BE(directory.length, 4);
  directory[37] = hashType;
  directory.writeUInt32BE(seed, 44);
  const blob = Buffer.alloc(20);
  blob.writeUInt32BE(0xfade0cc0, 0);
  blob.writeUInt32BE(20 + directory.length, 4);
  blob.writeUInt32BE(1, 8);
  blob.writeUInt32BE(0, 12);
  blob.writeUInt32BE(20, 16);
  const header = Buffer.alloc(48);
  header.writeUInt32LE(0xfeedfacf, 0);
  header.writeUInt32LE(1, 16);
  header.writeUInt32LE(16, 20);
  header.writeUInt32LE(0x1d, 32);
  header.writeUInt32LE(16, 36);
  header.writeUInt32LE(48, 40);
  header.writeUInt32LE(blob.length + directory.length, 44);
  const algorithm = { 1: 'sha1', 2: 'sha256', 4: 'sha384' }[hashType];
  return { bytes: Buffer.concat([header, blob, directory]), cdhash: crypto.createHash(algorithm).update(directory).digest('hex').slice(0, 40) };
}
function fat(...slices) {
  const head = Buffer.alloc(8 + 20 * slices.length);
  head.writeUInt32BE(0xcafebabe, 0);
  head.writeUInt32BE(slices.length, 4);
  let offset = head.length;
  slices.forEach((slice, index) => {
    head.writeUInt32BE(offset, 8 + index * 20 + 8);
    head.writeUInt32BE(slice.length, 8 + index * 20 + 12);
    offset += slice.length;
  });
  return Buffer.concat([head, ...slices]);
}

test('signing identity and class are closed: HQ namespace by exact segment, never by lookalike text', () => {
  for (const id of ['org.jones-systems.hq', 'org.jones-systems.hq.local', 'org.jones-systems.hq.local.process-inventory', 'org.jones-systems.hq.updater-test.sleeper']) assert.equal(hqSigningIdentifier(id), true, id);
  for (const id of ['org.jones-systems.hqx', 'org.jones-systems', 'com.example.org.jones-systems.hq', '', null, undefined, 7]) assert.equal(hqSigningIdentifier(id), false, String(id));
  assert.equal(hqSigningIdentifier('fixture.product.helper', ['fixture.product']), true);
  assert.equal(hqSigningIdentifier('.fixture', ['']), false, 'an empty bundle ID names nothing');
  assert.deepEqual(Object.fromEntries(Object.entries(csops).map(([key, value]) => [key, signatureClass(value)])),
    { unavailable: 'unavailable', unsigned: 'unsigned', invalid: 'invalid', platform: 'platform', adhoc: 'adhoc', unattributed: 'unattributed', certificate: 'certificate' });
});

test('unresolved policy blocks lease, journal, lineage, HQ identity and owned code hash evidence', async () => {
  const session = identity('/Applications/HQ.app/Contents/MacOS/HQ', 201);
  const helper = identity('/Applications/HQ.app/Contents/MacOS/HQ', 202);
  const rows = [
    named(100, '/Applications/HQ.app/Contents/MacOS/HQ'),
    unresolved(201, csops.platform),
    unresolved(202, csops.certificate),
    unresolved(203, csops.platform, { ppid: 100 }),
    named(204, '/usr/bin/intermediate', 100),
    unresolved(205, csops.certificate, { ppid: 204 }),
    unresolved(206, { ...csops.adhoc, identifier: 'org.jones-systems.hq.updater-test.sleeper' }),
    unresolved(207, { ...csops.invalid, identifier: 'org.jones-systems.hq.local' }),
    unresolved(208, csops.unavailable, { ppid: 206 }),
    unresolved(209, { ...csops.certificate, cdhash: 'a'.repeat(40) }),
    unresolved(210, csops.platform, { ppid: 209 }),
    unresolved(211, csops.adhoc, { start: 'start-reused' }),
  ];
  const references = [{ basis: 'session', identity: session }, { basis: 'journal', identity: helper }, { basis: 'journal', identity: identity('/x', 211) }];
  assert.deepEqual(await decisionOf(rows, { seeds: new Set([100]), references, legacy: false, codeHashes: async () => new Set(['a'.repeat(40)]) }), {
    201: 'block:session', 202: 'block:journal', 203: 'block:lineage', 205: 'block:lineage', 206: 'block:signing-identity',
    207: 'block:signing-identity', 208: 'block:lineage', 209: 'block:code-hash', 210: 'block:lineage', 211: 'hold:attestation',
  });
});

test('unresolved policy holds missing, invalid, ad-hoc and unattributed attestation and clears only platform or third-party code', async () => {
  const rows = Object.entries(csops).map(([, value], index) => unresolved(300 + index, value));
  let hashed = 0;
  const codeHashes = async () => { hashed++; return new Set(); };
  assert.deepEqual(await decisionOf(rows, { legacy: false, codeHashes }), {
    300: 'hold:attestation', 301: 'hold:attestation', 302: 'hold:attestation', 303: 'clear:platform',
    304: 'hold:attestation', 305: 'hold:attestation', 306: 'clear:third-party',
  });
  assert.equal(hashed, 1, 'owned code is hashed once, only when a certificate-signed row needs it');
  assert.deepEqual(await decisionOf(rows, { legacy: true, codeHashes }), {
    300: 'hold:attestation', 301: 'hold:attestation', 302: 'hold:attestation', 303: 'clear:platform',
    304: 'hold:attestation', 305: 'hold:attestation', 306: 'hold:legacy',
  });
  assert.deepEqual(await decisionOf([unresolved(400, csops.certificate)], { legacy: false, codeHashes: async () => { throw new Error('unreadable'); } }), { 400: 'hold:code-hash-unavailable' });
  assert.deepEqual(await decisionOf([unresolved(401, csops.certificate)], { legacy: false }), { 401: 'hold:code-hash-unavailable' });
  hashed = 0;
  assert.deepEqual(await decisionOf([unresolved(402, csops.adhoc), named(403, '/usr/bin/true')], { legacy: false, codeHashes }), { 402: 'hold:attestation' });
  assert.equal(hashed, 0);
  assert.equal((await evaluateUnresolvedProcesses([named(404, '/usr/bin/true')], { codeHashes: () => assert.fail('no unresolved row') })).size, 0);
});

test('unresolved policy assumes legacy bundles unless told otherwise and blocks rows listed before a late code-hash parent', async () => {
  assert.deepEqual(await decisionOf([unresolved(450, csops.certificate)], { codeHashes: async () => new Set() }), { 450: 'hold:legacy' });
  const OWNED = 'f'.repeat(40);
  const rows = [unresolved(451, csops.platform, { ppid: 452 }), unresolved(452, { ...csops.certificate, cdhash: OWNED })];
  assert.deepEqual(await decisionOf(rows, { legacy: false, codeHashes: async () => new Set([OWNED]) }), { 451: 'block:lineage', 452: 'block:code-hash' });
});

test('unresolved policy clears an all-root ad-hoc foreign binary only without HQ identity, owned hash, lineage or legacy evidence', async () => {
  const OWNED = 'c'.repeat(40);
  const privileged = (pid, attestation, options) => unresolved(pid, attestation, { ...options, uid: 'root' });
  const none = async () => new Set();
  // The shape of a hosted runner's provisioning daemon: root, ad-hoc, no executable path, foreign identity.
  assert.deepEqual(await decisionOf([privileged(1000, csops.adhoc)], { legacy: false, codeHashes: none }), { 1000: 'clear:privileged-foreign' });
  assert.deepEqual(await decisionOf([privileged(1001, csops.adhoc)], { legacy: true, codeHashes: none }), { 1001: 'hold:legacy' });
  assert.deepEqual(await decisionOf([privileged(1002, { ...csops.adhoc, cdhash: OWNED })], { legacy: false, codeHashes: async () => new Set([OWNED]) }), { 1002: 'block:code-hash' });
  assert.deepEqual(await decisionOf([privileged(1003, csops.adhoc)], { legacy: false }), { 1003: 'hold:code-hash-unavailable' });
  assert.deepEqual(await decisionOf([privileged(1004, csops.adhoc)], { legacy: false, codeHashes: async () => { throw new Error('unreadable'); } }), { 1004: 'hold:code-hash-unavailable' });
  assert.deepEqual(await decisionOf([privileged(1005, { ...csops.adhoc, identifier: 'org.jones-systems.hq.updater-test.sleeper' })], { legacy: false, codeHashes: none }), { 1005: 'block:signing-identity' });
  assert.deepEqual(await decisionOf([named(1006, '/Applications/HQ.app/Contents/MacOS/HQ'), privileged(1007, csops.adhoc, { ppid: 1006 })], { seeds: new Set([1006]), legacy: false, codeHashes: none }), { 1007: 'block:lineage' });
  // The Intel shape of the same daemon is unsigned: it clears under the same evidence, but has no code hash to own.
  assert.deepEqual(await decisionOf([privileged(1008, csops.unsigned)], { legacy: false, codeHashes: none }), { 1008: 'clear:privileged-foreign' });
  assert.deepEqual(await decisionOf([privileged(1009, csops.unsigned)], { legacy: true, codeHashes: none }), { 1009: 'hold:legacy' });
  assert.deepEqual(await decisionOf([named(1006, '/Applications/HQ.app/Contents/MacOS/HQ'), privileged(1011, csops.unsigned, { ppid: 1006 })], { seeds: new Set([1006]), legacy: false, codeHashes: none }), { 1011: 'block:lineage' });
  assert.deepEqual(await decisionOf([unresolved(1012, csops.unsigned)], { legacy: false, codeHashes: none }), { 1012: 'hold:attestation' });
  // Privilege never rescues a missing, invalid or unattributed attestation, and a mixed credential never counts as privileged.
  for (const kind of ['unavailable', 'invalid', 'unattributed']) {
    assert.deepEqual(await decisionOf([privileged(1010, csops[kind])], { legacy: false, codeHashes: none }), { 1010: 'hold:attestation' }, kind);
  }
  for (const mixed of [{ effective: 'root', real: 'caller', saved: 'root' }, { effective: 'root', real: 'root', saved: 'other' }, { effective: 'caller', real: 'caller', saved: 'caller' }]) {
    const row = { ...unresolved(1020, csops.adhoc), uidClass: mixed };
    assert.deepEqual(await decisionOf([row], { legacy: false, codeHashes: none }), { 1020: 'hold:attestation' });
  }
});

test('unresolved decisions expose only closed classes and reject open process records', async () => {
  const decisions = await evaluateUnresolvedProcesses([unresolved(500, csops.certificate), unresolved(501, csops.adhoc)], { legacy: true, codeHashes: async () => new Set() });
  for (const item of decisions.values()) {
    assert.deepEqual(Object.keys(item).sort(), ['basis', 'csClass', 'decision', 'errno', 'uidClass']);
    assert.equal(item.errno, 2);
    const text = JSON.stringify(item);
    for (const secret of [FOREIGN, TEAM, HASH]) assert.equal(text.includes(secret), false);
  }
  for (const row of [{ ...unresolved(502, csops.adhoc), argv: 'private' }, { ...unresolved(502, csops.adhoc), pathError: 'EPERM' }, unresolved(502, { ...csops.unavailable, identifier: FOREIGN })]) {
    await assert.rejects(evaluateUnresolvedProcesses([row]), { code: 'invalid' });
  }
});

test('code hashes match the kernel CodeDirectory digest for thin, fat and alternate hash types and skip non-code', async t => {
  const f = await fixture(t);
  const root = path.join(f.root, 'code');
  await fs.mkdir(path.join(root, 'nested'), { recursive: true });
  const thin = machO(1);
  const sha1 = machO(2, { hashType: 1 });
  const sha384 = machO(3, { hashType: 4 });
  const universal = [machO(4), machO(5)];
  await fs.writeFile(path.join(root, 'thin'), thin.bytes);
  await fs.writeFile(path.join(root, 'nested', 'sha1'), sha1.bytes);
  await fs.writeFile(path.join(root, 'nested', 'sha384'), sha384.bytes);
  await fs.writeFile(path.join(root, 'universal'), fat(universal[0].bytes, universal[1].bytes));
  const java = Buffer.alloc(16); java.writeUInt32BE(0xcafebabe, 0); java.writeUInt32BE(61, 4);
  await fs.writeFile(path.join(root, 'Example.class'), java);
  await fs.writeFile(path.join(root, 'script.js'), 'module.exports = 1;\n');
  const outside = machO(6);
  await fs.writeFile(path.join(f.root, 'outside'), outside.bytes);
  await fs.symlink(path.join(f.root, 'outside'), path.join(root, 'link'));
  const hashes = await rootCodeHashes([root, path.join(f.root, 'missing')]);
  assert.deepEqual([...hashes].sort(), [thin, sha1, sha384, ...universal].map(item => item.cdhash).sort());
  assert.equal(hashes.has(outside.cdhash), false, 'symbolic links are never followed');
  await assert.rejects(rootCodeHashes([root], { maxEntries: 3 }), { code: 'recovery-required' });
  // Concurrency changes only scheduling: the serial walk finds the same set, and the bound holds in flight.
  assert.deepEqual([...await rootCodeHashes([root], { concurrency: 1 })].sort(), [...hashes].sort());
  let inFlight = 0, peak = 0;
  const counted = operation => async (...args) => { peak = Math.max(peak, ++inFlight); try { return await operation(...args); } finally { inFlight--; } };
  const countingFs = { ...fs, lstat: counted(fs.lstat), readdir: counted(fs.readdir), open: counted(fs.open) };
  assert.deepEqual([...await rootCodeHashes([root], { fs: countingFs, concurrency: 2 })].sort(), [...hashes].sort());
  assert.equal(peak > 1 && peak <= 2, true, `bounded walk peaked at ${peak}`);
  const truncated = Buffer.from(thin.bytes.subarray(0, 60));
  await fs.writeFile(path.join(root, 'truncated'), truncated);
  await assert.rejects(fileHashes(path.join(root, 'truncated'), fs), { code: 'recovery-required' });
  const badMagic = Buffer.from(thin.bytes); badMagic.writeUInt32BE(0xfade0c01, 48 + 20);
  assert.throws(() => codeDirectoryHashes(badMagic.subarray(48)), { code: 'recovery-required' });
  const badType = Buffer.from(thin.bytes); badType[48 + 20 + 37] = 9;
  assert.throws(() => codeDirectoryHashes(badType.subarray(48)), { code: 'recovery-required' });
});

// The real exclusion path: the same policy, fed by the installation's roots, leases and journal.
const exclude = (f, journal = null) => f.engine.state.excludeWriters(f.record, journal, [f.self]);
const SECRETS = [FOREIGN, TEAM, HASH, 'org.jones-systems.hq.updater-test.sleeper'];
function assertClosed(error) {
  const text = `${error.message}\n${JSON.stringify(error.refusal)}`;
  for (const secret of SECRETS) assert.equal(text.includes(secret), false, 'raw signing identity leaked');
  assert.doesNotMatch(text, /\/Applications|start-|synthetic-boot/);
  return true;
}
const refused = (code, decision, basis, csClass, writerRelation = 'unknown', expectedClass = uidClass) => error => {
  assert.equal(error.code, code);
  assert.equal(error.refusal.guard, 'writer-unresolved');
  assert.equal(error.refusal.writerRelation, writerRelation);
  assert.equal(error.refusal.liveness, 'live');
  assert.deepEqual(error.refusal.unresolved, { decision, basis, csClass, uidClass: expectedClass, errno: 2 });
  return assertClosed(error);
};

test('writer exclusion blocks HQ-attributed unnamed executables as busy without exposing their identity', async t => {
  const f = await fixture(t);
  f.processes.set(601, unresolved(601, { ...csops.adhoc, identifier: 'org.jones-systems.hq.updater-test.sleeper' }));
  await assert.rejects(exclude(f), refused('busy', 'block', 'signing-identity', 'adhoc'));
  f.processes.delete(601);
  f.processes.set(602, unresolved(602, csops.adhoc, { ppid: f.self.pid }));
  await assert.rejects(exclude(f), refused('busy', 'block', 'lineage', 'adhoc', 'descendant'));
  f.processes.delete(602);
  const lease = identity(path.join(f.record.targetPath, 'Contents/MacOS', f.record.appName), 603);
  await f.engine.state.claimSession(f.record, lease);
  f.processes.set(603, unresolved(603, csops.platform));
  await assert.rejects(exclude(f), refused('busy', 'block', 'session', 'platform', 'session'));
});

test('writer exclusion blocks a journal-bound helper and owned code by hash, ahead of any held process', async t => {
  const f = await fixture(t);
  const helper = identity(path.join(f.candidate.bundlePath, 'Contents/MacOS', f.record.appName), 701);
  const journal = { ...transactionPaths(f.record, 'b'.repeat(32)), candidate: f.candidate, helper, initiating: null, launch: null, prior: null };
  f.processes.set(700, unresolved(700, csops.adhoc));
  f.processes.set(701, unresolved(701, csops.certificate));
  await assert.rejects(exclude(f, journal), error => {
    assert.equal(error.refusal.helperRelation, 'helper');
    return refused('busy', 'block', 'journal', 'certificate')(error);
  });
  f.processes.delete(701);
  const owned = machO(42);
  await fs.writeFile(path.join(f.record.targetPath, 'Contents/MacOS/owned-tool'), owned.bytes);
  f.processes.set(702, unresolved(702, { ...csops.certificate, cdhash: owned.cdhash }));
  await assert.rejects(exclude(f), refused('busy', 'block', 'code-hash', 'certificate'));
});

test('writer exclusion holds unproved unnamed executables for recovery with closed classes', async t => {
  for (const kind of ['unavailable', 'unsigned', 'invalid', 'adhoc', 'unattributed']) {
    const f = await fixture(t);
    f.processes.set(800, unresolved(800, csops[kind]));
    await assert.rejects(exclude(f), refused('recovery-required', 'hold', 'attestation', kind));
  }
});

test('writer exclusion clears a privileged ad-hoc foreign binary unless legacy bundles are in play or the code is owned', async t => {
  const f = await fixture(t);
  f.processes.set(850, unresolved(850, csops.adhoc, { uid: 'caller' }));
  await assert.rejects(exclude(f), refused('recovery-required', 'hold', 'attestation', 'adhoc'));
  f.processes.set(850, unresolved(850, csops.adhoc, { uid: 'root' }));
  const table = await exclude(f);
  assert.deepEqual(table.processes.filter(row => row.executable === null).map(row => row.pid), [850]);

  const owned = machO(43);
  await fs.writeFile(path.join(f.record.targetPath, 'Contents/MacOS/owned-root-tool'), owned.bytes);
  f.processes.set(851, unresolved(851, { ...csops.adhoc, cdhash: owned.cdhash }, { uid: 'root' }));
  await assert.rejects(exclude(f), refused('busy', 'block', 'code-hash', 'adhoc', 'unknown', classes.root));

  const adopted = await fixture(t, { kind: 'adopt' });
  adopted.processes.set(852, unresolved(852, csops.adhoc, { uid: 'root' }));
  await assert.rejects(exclude(adopted), refused('recovery-required', 'hold', 'legacy', 'adhoc', 'unknown', classes.root));
});

test('writer exclusion clears platform and third-party certificate code only without legacy bundles in play', async t => {
  const f = await fixture(t);
  f.processes.set(900, unresolved(900, csops.platform));
  f.processes.set(901, unresolved(901, csops.certificate));
  const table = await exclude(f);
  assert.deepEqual(table.processes.filter(row => row.executable === null).map(row => row.pid), [900, 901]);

  const adopted = await fixture(t, { kind: 'adopt' });
  adopted.processes.set(902, unresolved(902, csops.certificate));
  adopted.processes.set(903, unresolved(903, csops.platform));
  await assert.rejects(exclude(adopted), refused('recovery-required', 'hold', 'legacy', 'certificate'));

  const retained = await fixture(t);
  const operationId = 'c'.repeat(32);
  await fs.mkdir(path.join(retained.record.stateRoot, 'history'), { mode: 0o700 });
  await atomicWrite(path.join(retained.record.stateRoot, 'history', `${operationId}.json`), {
    schemaVersion: 1, installationId: retained.record.installationId, targetPath: retained.record.targetPath, operationId,
    ...transactionPaths(retained.record, operationId), prior: { kind: 'legacy' },
  }, { fs: fastFs });
  retained.processes.set(904, unresolved(904, csops.certificate));
  await assert.rejects(exclude(retained), refused('recovery-required', 'hold', 'legacy', 'certificate'));

  const priorLegacy = await fixture(t);
  priorLegacy.processes.set(905, unresolved(905, csops.certificate));
  const journal = { ...transactionPaths(priorLegacy.record, 'd'.repeat(32)), candidate: priorLegacy.candidate, helper: null, initiating: null, launch: null, prior: { kind: 'legacy' } };
  await assert.rejects(exclude(priorLegacy, journal), refused('recovery-required', 'hold', 'legacy', 'certificate'));
});

test('code hash walk fails closed when an enumerated file vanishes or a directory is swapped for a symlink', async t => {
  const f = await fixture(t);
  const root = path.join(f.root, 'walk-check');
  await fs.mkdir(path.join(root, 'sub'), { recursive: true });
  const bin = machO(77);
  const target = path.join(root, 'sub', 'helper');
  await fs.writeFile(target, bin.bytes);

  const vanishingFs = {
    ...fs,
    async open(file, ...rest) {
      if (file === target) {
        await fs.unlink(target);
        const error = new Error('ENOENT');
        error.code = 'ENOENT';
        throw error;
      }
      return fs.open(file, ...rest);
    },
  };
  await assert.rejects(rootCodeHashes([root], { fs: vanishingFs }), { code: 'recovery-required' });

  const outsideDir = path.join(f.root, 'outside-dir');
  await fs.mkdir(outsideDir, { recursive: true });
  await fs.writeFile(path.join(outsideDir, 'helper'), bin.bytes);
  await fs.writeFile(target, bin.bytes);
  const swappingFs = {
    ...fs,
    async readdir(dir, ...rest) {
      const names = await fs.readdir(dir, ...rest);
      if (dir === path.join(root, 'sub')) {
        await fs.rm(dir, { recursive: true, force: true });
        await fs.symlink(outsideDir, dir);
      }
      return names;
    },
  };
  await assert.rejects(rootCodeHashes([root], { fs: swappingFs }), { code: 'recovery-required' });
});

// W11 seeded-property finding. Before: unresolved decisions and lineage were keyed by PID without checking
// uniqueness. A platform row cleared an unattested unnamed row sharing its PID, so excludeWriters cleared the table
// and recover() rolled back (state restored) with that process live. A second row for an intermediate parent cut an
// unnamed grandchild's lineage to an HQ seed, so the policy cleared it as platform instead of blocking it. A null
// row threw an untyped TypeError and recover() recorded no hold. Tables without unnamed rows keep their per-row
// handling, where a repeated resolved PID can only add refusals.
test('regression W11-R1: duplicate PIDs and non-record rows are refused, never aliased into a clearance', async t => {
  const twin = [unresolved(300, csops.platform), unresolved(300, csops.unavailable)];
  await assert.rejects(evaluateUnresolvedProcesses(twin, { legacy: false, codeHashes: async () => new Set() }), { name: 'UpdateError', code: 'invalid' });
  const parent = { pid: 310, ppid: 200, start: 'start-310', boot: 'synthetic-boot', executable: '/usr/bin/synthetic-parent' };
  const lineage = [parent, unresolved(311, csops.platform, { ppid: 310 })];
  assert.equal((await evaluateUnresolvedProcesses(lineage, { seeds: new Set([200]), legacy: false })).get(311).basis, 'lineage');
  await assert.rejects(evaluateUnresolvedProcesses([...lineage, { ...parent, ppid: 1 }], { seeds: new Set([200]), legacy: false }), { name: 'UpdateError', code: 'invalid' });
  assert.equal((await evaluateUnresolvedProcesses([parent, { ...parent, ppid: 1 }], { seeds: new Set([200]), legacy: false })).size, 0);
  for (const row of [null, [], 'process', 7]) {
    await assert.rejects(evaluateUnresolvedProcesses([unresolved(301, csops.platform), row], { legacy: false }), { name: 'UpdateError', code: 'invalid' });
  }
  const f = await fixture(t);
  await f.prepare();
  const journal = await f.activate();
  for (const rows of [twin, [null]]) {
    f.native.processTable = async () => ({ complete: true, boot: 'synthetic-boot', processes: [{ ...f.self, ppid: 0 }, ...rows] });
    await assert.rejects(exclude(f), error => error.code === 'recovery-required' && error.refusal.guard === 'writer-inventory');
    const current = await f.engine.read(f.record);
    const held = await f.locked(() => f.engine.recover(f.record, f.self, { operationId: current.operationId, expectedSequence: current.sequence }));
    assert.equal(held.state, 'held');
    assert.equal(held.reason, 'unknown-process');
    // Nothing moved: the candidate stays installed and the prior bundle stays retained for rollback.
    assert.deepEqual(await f.native.verifyBundle(f.record.targetPath, receiptOf(f.candidate.manifest)), receiptOf(f.candidate.manifest));
    assert.deepEqual(await f.native.verifyBundle(journal.priorPath, f.prior), f.prior);
  }
});
