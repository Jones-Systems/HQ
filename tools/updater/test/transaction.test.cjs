'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const { fixture, identity, writeBundle, fakeApp, manifest, fastFs } = require('./fixtures.cjs');
const { run, getContext } = require('../bootstrap.cjs');
const { createTransaction, isCandidateRetained, validateJournal } = require('../transaction.cjs');
const { createState } = require('../state.cjs');
const { atomicWrite, readJson, recordPath, receiptOf, transactionPaths } = require('../contract.cjs');

for (const boundary of ['prepared', 'before-stage-copy', 'after-stage-copy', 'staged', 'before-retain-prior', 'after-retain-prior', 'prior-retained', 'before-install-replacement', 'after-install-replacement', 'replacement-installed', 'awaiting-health']) {
  test(`interrupted ${boundary} reconciles exact bundle identities`, async t => {
    let enabled = true;
    const f = await fixture(t, { checkpoint: async name => { if (enabled && name === boundary) { enabled = false; throw new Error('injected interruption'); } } });
    if (boundary === 'prepared') await assert.rejects(f.prepare(), /injected interruption/);
    else { await f.prepare(); await assert.rejects(f.activate(), /injected interruption/); }
    const journal = await f.activate();
    assert.equal(journal.state, 'awaiting-health');
    assert.deepEqual(await f.native.verifyBundle(f.record.targetPath, receiptOf(f.candidate.manifest)), receiptOf(f.candidate.manifest));
    assert.deepEqual(await f.native.verifyBundle(journal.priorPath, f.prior), f.prior);
    assert.equal(await fs.readFile(path.join(f.record.userData, 'untouched.data'), 'utf8'), 'synthetic profile bytes');
  });
}

test('journal fsync and rename failures preserve a reconcilable complete record', async t => {
  for (const boundary of ['atomic-file-synced', 'atomic-renamed', 'atomic-directory-synced']) {
    let armed = false;
    const f = await fixture(t, { checkpoint: async (name, filename) => {
      if (armed && name === boundary && typeof filename === 'string' && filename.endsWith('/transaction.json')) { armed = false; throw new Error('journal durability fault'); }
    } });
    await f.prepare();
    armed = true;
    await assert.rejects(f.activate(), /journal durability fault/);
    assert.equal((await f.activate()).state, 'awaiting-health');
  }
});

test('concurrent gate owners cannot mutate and a live lease is not stolen', async t => {
  const f = await fixture(t);
  const gate = await f.engine.state.acquireGate(f.record, f.self);
  const other = identity(path.join(f.root, 'other-runtime'), 909);
  f.processes.set(other.pid, { ...other, ppid: 0 });
  await assert.rejects(f.engine.state.acquireGate(f.record, other), { code: 'busy' });
  await gate.release();
  const owned = await f.engine.state.acquireGate(f.record, other);
  await owned.release();
});

test('PID reuse and reboot prove stale leases; unavailable process evidence holds', async t => {
  const f = await fixture(t);
  const old = identity(path.join(f.record.targetPath, 'Contents/MacOS', f.record.appName), 800);
  f.processes.set(old.pid, { ...old, ppid: 0 });
  await f.locked(() => f.engine.state.claimSession(f.record, old));
  await assert.rejects(f.locked(() => f.engine.state.claimSession(f.record, f.self)), error => error.code === 'busy' && error.refusal.guard === 'session-claim' && error.refusal.ownerRelation === 'other' && error.refusal.liveness === 'live');
  f.setComplete(false);
  await assert.rejects(f.locked(() => f.engine.state.claimSession(f.record, f.self)), error => error.code === 'recovery-required' && error.refusal.guard === 'session-claim' && error.refusal.liveness === 'unknown');
  f.setComplete(true);
  f.processes.set(old.pid, { ...old, start: 'reused-pid-start', ppid: 0 });
  const lease = await f.locked(() => f.engine.state.claimSession(f.record, f.self));
  assert.equal(lease.process.pid, f.self.pid);
  assert.equal(await f.native.observe({ ...old, boot: 'prior-boot' }), 'stale');
});

test('dead gate owner is reconciled', async t => {
  const f = await fixture(t);
  const dead = identity(path.join(f.root, 'dead-runtime'), 999);
  await f.engine.state.acquireGate(f.record, dead);
  const gate = await f.engine.state.acquireGate(f.record, f.self);
  await gate.release();
  assert.equal((await fs.readdir(f.record.stateRoot)).filter(name => name.startsWith('abandoned-gate-')).length, 1);
});

/** The gate on a file system that does something before one of its calls. `left`: a dead process holds the gate at first. */
async function steppedGate(t, left, before) {
  const f = await fixture(t);
  const dead = identity(path.join(f.root, 'dead-runtime'), 999);
  if (left) await f.engine.state.acquireGate(f.record, dead);
  let calls = 0;
  const io = Object.fromEntries(Object.entries(fastFs).map(([name, call]) => [name, async (...args) => { await before(calls += 1, f); return call(...args); }]));
  return { f, dead, calls: () => calls, state: createState({ native: f.native, fs: io, sleep: async () => {} }) };
}
for (const left of [false, true]) test(`HQ gets the gate wherever another process stopped for good ${left ? 'taking over a dead one' : 'taking or releasing it'}`, async t => {
  for (let stop = 1, done = false; !done; stop += 1) {
    const { f, dead, calls, state } = await steppedGate(t, left, async call => { if (call >= stop) throw new Error('power lost'); });
    await state.acquireGate(f.record, dead).then(gate => gate.release()).then(() => { done = true; }, () => {});
    assert.ok(done || calls() >= stop);
    const gate = await f.engine.state.acquireGateRetrying(f.record, f.self);
    await gate.release();
    await assert.rejects(fs.lstat(path.join(f.record.stateRoot, 'gate')), { code: 'ENOENT' });
  }
});

for (const left of [false, true]) test(`two processes never hold the gate at once, whenever the second one comes${left ? ' to a dead one' : ''}`, async t => {
  for (let at = 1, done = false; !done; at += 1) {
    let second = null;
    const { f, calls, state } = await steppedGate(t, left, async (call, { engine, record, self }) => {
      if (call === at) second = await engine.state.acquireGate(record, self).catch(error => { assert.ok(['busy', 'recovery-required'].includes(error.code)); return null; });
    });
    const other = identity(path.join(f.root, 'other-runtime'), 909);
    f.processes.set(other.pid, { ...other, ppid: 1 });
    const first = await state.acquireGate(f.record, other).catch(error => { assert.equal(error.code, 'busy'); return null; });
    done = calls() < at;
    assert.equal(Number(first !== null) + Number(second !== null), 1, `the second one came at call ${at}`);
    await (first ?? second).release();
    await (await f.engine.state.acquireGate(f.record, f.self)).release();
  }
});

test('a full disk while the gate is taken does not stop the next start', async t => {
  for (const left of [false, true]) {
    const f = await fixture(t);
    if (left) await f.engine.state.acquireGate(f.record, identity(path.join(f.root, 'dead-runtime'), 999));
    const full = { ...fastFs, open: async (file, flags, ...rest) => { if (flags === 'wx') throw Object.assign(new Error('full'), { code: 'ENOSPC' }); return fastFs.open(file, flags, ...rest); } };
    await assert.rejects(createState({ native: f.native, fs: full }).acquireGate(f.record, f.self), { code: 'ENOSPC' });
    await (await f.engine.state.acquireGateRetrying(f.record, f.self)).release();
    assert.deepEqual((await fs.readdir(f.record.stateRoot)).filter(name => name.startsWith('gate')), []);
  }
});

for (const [kind, name] of Object.entries({ empty: null, 'with a record cut off': `owner.json.${'a'.repeat(32)}.tmp` })) test(`HQ takes a gate an earlier HQ left without an owner (${kind})`, async t => {
  const f = await fixture(t);
  const gate = path.join(f.record.stateRoot, 'gate');
  await fs.mkdir(gate, { mode: 0o700 });
  if (name) await fs.writeFile(path.join(gate, name), '{"schemaV');
  await (await f.engine.state.acquireGateRetrying(f.record, f.self)).release();
  await assert.rejects(fs.lstat(gate), { code: 'ENOENT' });
});

test('exact cache helper exception does not exempt its children or another cache process', async t => {
  const f = await fixture(t);
  await f.prepare();
  const child = identity(path.join(f.root, 'external-child'), 402);
  f.processes.set(child.pid, { ...child, ppid: f.self.pid });
  await assert.rejects(f.activate(), { code: 'busy' });
  f.processes.delete(child.pid);
  const other = identity(path.join(f.candidate.bundlePath, 'Contents/MacOS', f.record.appName), 403);
  f.processes.set(other.pid, { ...other, ppid: 0 });
  await assert.rejects(f.activate(), { code: 'busy' });
});

test('initiating bootstrap must be proved exited before the first mutation', async t => {
  const f = await fixture(t);
  const initiating = identity(path.join(f.record.targetPath, 'Contents/MacOS', f.record.appName), 400);
  f.processes.set(initiating.pid, { ...initiating, ppid: 0 });
  await f.locked(() => f.engine.prepare(f.record, f.candidate, { initiating }));
  assert.equal((await f.activate()).state, 'held');
  assert.equal(f.calls.some(call => call[0] === 'copyBundle'), false);
  f.processes.delete(initiating.pid);
  assert.equal((await f.activate()).state, 'awaiting-health');
});

test('target substitution, stage symlinks and disk shortage fail before a rename', async t => {
  const f = await fixture(t);
  const journal = await f.prepare();
  await fs.symlink(f.candidate.bundlePath, journal.stagePath);
  await assert.rejects(f.activate(), { code: 'recovery-required' });
  await fs.unlink(journal.stagePath);
  await writeBundle(f.record.targetPath, { ...f.prior, sourceSha: 'e'.repeat(40) });
  await assert.rejects(f.activate(), { code: 'integrity' });
  await writeBundle(f.record.targetPath, f.prior);
  f.native.checkTarget = async () => { const error = new Error('space'); error.code = 'space'; throw error; };
  await assert.rejects(f.activate(), { code: 'space' });
  assert.equal(await fs.readFile(path.join(f.record.userData, 'untouched.data'), 'utf8'), 'synthetic profile bytes');
});

test('HQ-REV-004 partial staging recovery preserves the partial tree and lets the unchanged app boot', async t => {
  const f = await fixture(t);
  await f.writeRecord();
  f.native.copyBundle = async (_source, destination) => {
    assert.equal((await fs.lstat(destination)).isDirectory(), true);
    await fs.writeFile(path.join(destination, 'partial.data'), 'owned incomplete copy');
    throw new Error('interrupted stage copy');
  };
  await f.prepare();
  await assert.rejects(f.activate(), /interrupted stage copy/);
  const partial = await f.engine.read(f.record);
  assert.equal(partial.state, 'prepared');
  const recovered = await f.locked(() => f.engine.recover(f.record, f.self, { operationId: partial.operationId, expectedSequence: partial.sequence }));
  assert.equal(recovered.state, 'restored');
  assert.deepEqual(await f.native.verifyBundle(f.record.targetPath, f.prior), f.prior);
  assert.equal(await fs.readFile(path.join(recovered.failedPath, 'partial.data'), 'utf8'), 'owned incomplete copy');
  await assert.rejects(fs.stat(recovered.stagePath), { code: 'ENOENT' });
  assert.equal(await fs.readFile(path.join(f.record.userData, 'untouched.data'), 'utf8'), 'synthetic profile bytes');
  f.processes.clear();
  f.setSelf(identity(path.join(f.record.targetPath, 'Contents/MacOS', f.record.appName), 404));
  let imported = false;
  assert.equal((await run({ app: fakeApp(f.record.appName), bundlePath: f.record.targetPath, adapters: { ...f.adapters, argv: [], environment: {} }, importMain: async () => { imported = true; } })).state, 'running');
  assert.equal(imported, true);
  await getContext().dispose();
});

for (const evidence of ['live-stage', 'unknown-process']) test(`HQ-REV-004 ${evidence} holds partial staging without moving either tree`, async t => {
  const f = await fixture(t);
  f.native.copyBundle = async (_source, destination) => {
    assert.equal((await fs.lstat(destination)).isDirectory(), true);
    await fs.writeFile(path.join(destination, 'partial.data'), 'owned incomplete copy');
    throw new Error('interrupted stage copy');
  };
  await f.prepare();
  await assert.rejects(f.activate(), /interrupted stage copy/);
  const partial = await f.engine.read(f.record);
  if (evidence === 'live-stage') {
    const writer = identity(path.join(partial.stagePath, 'Contents/MacOS', f.record.appName), 707);
    f.processes.set(writer.pid, { ...writer, ppid: 0 });
  } else f.setComplete(false);
  const held = await f.locked(() => f.engine.recover(f.record, f.self, { operationId: partial.operationId, expectedSequence: partial.sequence }));
  assert.equal(held.state, 'held');
  assert.equal(await fs.readFile(path.join(partial.stagePath, 'partial.data'), 'utf8'), 'owned incomplete copy');
  await assert.rejects(fs.stat(partial.failedPath), { code: 'ENOENT' });
  assert.deepEqual(await f.native.verifyBundle(f.record.targetPath, f.prior), f.prior);
});

test('journal nonce, sequence and expected current identity are compare-and-set guards', async t => {
  const f = await fixture(t);
  const prepared = await f.prepare();
  const active = await f.activate();
  await assert.rejects(f.locked(() => f.engine.save(f.record, prepared, { state: 'staged' })), { code: 'stale-candidate' });
  await assert.rejects(f.locked(() => f.engine.recover(f.record, f.self, { operationId: '0'.repeat(32), expectedSequence: active.sequence })), { code: 'stale-candidate' });
  await assert.rejects(f.locked(() => f.engine.recover(f.record, f.self, { operationId: active.operationId, expectedSequence: active.sequence - 1 })), { code: 'stale-candidate' });
});

test('live timeout holds, then late exact health commits without a rename', async t => {
  const f = await fixture(t);
  const { journal, launched } = await f.start();
  const held = await f.locked(() => f.engine.recover(f.record, f.self, { operationId: journal.operationId, expectedSequence: journal.sequence, timeout: true }));
  assert.equal(held.state, 'held');
  assert.equal(held.reason, 'health-timeout');
  assert.equal(held.profileOpened, true);
  await assert.rejects(f.locked(() => f.engine.acknowledge(f.record, { ...launched, start: 'different-start' }, journal.operationId, journal.candidate.candidateId)), { code: 'stale-candidate' });
  await assert.rejects(f.locked(() => f.engine.acknowledge(f.record, launched, journal.operationId, 'f'.repeat(64))), { code: 'stale-candidate' });
  const result = await f.locked(() => f.engine.acknowledge(f.record, launched, journal.operationId, journal.candidate.candidateId));
  assert.equal(result.journal.state, 'committed');
  assert.equal((await readJson(recordPath(f.record.targetPath))).installed.buildSequence, 2);
  await assert.rejects(fs.stat(journal.failedPath), { code: 'ENOENT' });
});

test('durable health receipt can be committed after interruption; post-commit writes survive', async t => {
  let armed = false;
  const f = await fixture(t, { checkpoint: async name => { if (armed && name === 'health-receipt') { armed = false; throw new Error('health interruption'); } } });
  const { journal, launched } = await f.start();
  armed = true;
  await assert.rejects(f.locked(() => f.engine.acknowledge(f.record, launched, journal.operationId, journal.candidate.candidateId)), /health interruption/);
  const committed = await f.locked(() => f.engine.recover(f.record, f.self, { operationId: journal.operationId, expectedSequence: journal.sequence }));
  assert.equal(committed.state, 'committed');
  await fs.writeFile(path.join(f.record.userData, 'after-commit.data'), 'new synthetic writes');
  f.processes.delete(launched.pid);
  assert.equal((await f.locked(() => f.engine.recover(f.record, f.self, { operationId: committed.operationId, expectedSequence: committed.sequence }))).state, 'committed');
  assert.equal(await fs.readFile(path.join(f.record.userData, 'after-commit.data'), 'utf8'), 'new synthetic writes');
});

test('exact durable health commits after candidate exit without restoring its prior bundle', async t => {
  let armed = false;
  const f = await fixture(t, { kind: 'adopt', checkpoint: async name => { if (armed && name === 'health-receipt') { armed = false; throw new Error('receipt interruption'); } } });
  const { journal, launched } = await f.start();
  armed = true;
  await assert.rejects(f.locked(() => f.engine.acknowledge(f.record, launched, journal.operationId, journal.candidate.candidateId)), /receipt interruption/);
  f.processes.delete(launched.pid);
  const committed = await f.locked(() => f.engine.recover(f.record, f.self, { operationId: journal.operationId, expectedSequence: journal.sequence }));
  assert.equal(committed.state, 'committed');
  assert.equal((await readJson(recordPath(f.record.targetPath))).compatibilityEpoch, f.candidate.manifest.compatibilityEpoch);
  assert.equal((await f.native.verifyBundle(f.record.targetPath, receiptOf(f.candidate.manifest))).buildSequence, 2);
  assert.equal(await fs.readFile(path.join(f.record.userData, 'untouched.data'), 'utf8'), 'synthetic profile bytes');
  await assert.rejects(fs.stat(journal.failedPath), { code: 'ENOENT' });
});

test('unknown process evidence cannot produce a durable health receipt', async t => {
  const f = await fixture(t);
  const { journal, launched } = await f.start();
  f.setComplete(false);
  await assert.rejects(f.locked(() => f.engine.acknowledge(f.record, launched, journal.operationId, journal.candidate.candidateId)), { code: 'recovery-required' });
  await assert.rejects(fs.stat(f.engine.healthFile(f.record)), { code: 'ENOENT' });
  assert.equal((await f.engine.read(f.record)).state, 'awaiting-health');
  assert.equal(await fs.readFile(path.join(f.record.userData, 'untouched.data'), 'utf8'), 'synthetic profile bytes');
});

test('dead compatible candidate restores only the binary and preserves profile files', async t => {
  const f = await fixture(t);
  const { journal, launched } = await f.start();
  f.processes.delete(launched.pid);
  const restored = await f.locked(() => f.engine.recover(f.record, f.self, { operationId: journal.operationId, expectedSequence: journal.sequence }));
  assert.equal(restored.state, 'restored');
  assert.equal((await f.native.verifyBundle(f.record.targetPath, f.prior)).buildSequence, 1);
  assert.equal(await fs.readFile(path.join(f.record.userData, 'untouched.data'), 'utf8'), 'synthetic profile bytes');
});

for (const boundary of ['after-retain-failed', 'after-restore-prior']) test(`recovery reconciles ${boundary} without duplicate moves`, async t => {
  let armed = false;
  const f = await fixture(t, { checkpoint: async name => { if (armed && name === boundary) { armed = false; throw new Error('rollback interruption'); } } });
  const { journal, launched } = await f.start();
  f.processes.delete(launched.pid);
  armed = true;
  const recover = () => f.locked(() => f.engine.recover(f.record, f.self, { operationId: journal.operationId, expectedSequence: journal.sequence }));
  await assert.rejects(recover(), /rollback interruption/);
  assert.equal((await recover()).state, 'restored');
});

test('unknown legacy epoch restores before profile-opened and holds afterward', async t => {
  const before = await fixture(t, { kind: 'adopt' });
  await before.prepare();
  const unlaunched = await before.activate();
  assert.equal((await before.locked(() => before.engine.recover(before.record, before.self, { operationId: unlaunched.operationId, expectedSequence: unlaunched.sequence }))).state, 'restored');
  const after = await fixture(t, { kind: 'adopt' });
  const { journal, launched } = await after.start();
  after.processes.delete(launched.pid);
  const held = await after.locked(() => after.engine.recover(after.record, after.self, { operationId: journal.operationId, expectedSequence: journal.sequence }));
  assert.equal(held.reason, 'incompatible-recovery');
  assert.equal(await fs.readFile(path.join(after.record.userData, 'untouched.data'), 'utf8'), 'synthetic profile bytes');
});

test('unknown launch effect is not retried and complete process evidence is required', async t => {
  const f = await fixture(t);
  await f.prepare();
  let journal = await f.activate();
  f.native.launch = async () => { const error = new Error('unknown launch'); error.unknownEffect = true; throw error; };
  await assert.rejects(f.locked(() => f.engine.requestLaunch(f.record, journal, f.self)), /unknown launch/);
  journal = await f.engine.read(f.record);
  assert.equal(journal.launchAttempted, true);
  await assert.rejects(f.locked(() => f.engine.requestLaunch(f.record, journal, f.self)), { code: 'recovery-required' });
  f.setComplete(false);
  assert.equal((await f.locked(() => f.engine.recover(f.record, f.self, { operationId: journal.operationId, expectedSequence: journal.sequence }))).state, 'held');
});

test('retention guard protects active and historical candidates and rejects malformed metadata', async t => {
  const f = await fixture(t);
  const journal = await f.prepare();
  assert.equal(await isCandidateRetained(f.record.stateRoot, f.candidate.candidateId), true);
  assert.equal(await isCandidateRetained(f.record.stateRoot, 'f'.repeat(64)), false);
  await fs.mkdir(path.join(f.record.stateRoot, 'history'));
  await atomicWrite(path.join(f.record.stateRoot, 'history', `${journal.operationId}.json`), journal, { fs: fastFs });
  assert.equal(await isCandidateRetained(f.record.stateRoot, f.candidate.candidateId), true);
  await fs.writeFile(path.join(f.record.stateRoot, 'history', 'unexpected.json'), '{}');
  await assert.rejects(isCandidateRetained(f.record.stateRoot, 'f'.repeat(64)), { code: 'recovery-required' });
});

test('the download of an update that ended before the new app ever started is not kept, so it can be downloaded again', async t => {
  const f = await fixture(t);
  await f.writeRecord();
  await f.prepare();
  assert.equal(await isCandidateRetained(f.record.stateRoot, f.candidate.candidateId), true);
  const ended = await f.locked(() => f.engine.abandon(f.record));
  assert.equal(await isCandidateRetained(f.record.stateRoot, f.candidate.candidateId), false);
  await fs.mkdir(path.join(f.record.stateRoot, 'history'));
  await fs.rename(path.join(f.record.stateRoot, 'transaction.json'), path.join(f.record.stateRoot, 'history', `${ended.operationId}.json`));
  assert.equal(await isCandidateRetained(f.record.stateRoot, f.candidate.candidateId), false);
});

test('retention guard protects the bundle an accepted installation names, until its consent is gone', async t => {
  const f = await fixture(t);
  const consent = path.join(f.record.stateRoot, 'scheduled.json');
  await atomicWrite(consent, { schemaVersion: 1, installationId: f.record.installationId, installedId: 'a'.repeat(64), consentId: 'b'.repeat(32), candidate: f.candidate }, { fs: fastFs });
  assert.equal(await isCandidateRetained(f.record.stateRoot, f.candidate.candidateId), true);
  assert.equal(await isCandidateRetained(f.record.stateRoot, 'f'.repeat(64)), false);
  await atomicWrite(consent, { schemaVersion: 1 }, { fs: fastFs });
  await assert.rejects(isCandidateRetained(f.record.stateRoot, f.candidate.candidateId), { code: 'recovery-required' });
  await fs.unlink(consent);
  assert.equal(await isCandidateRetained(f.record.stateRoot, f.candidate.candidateId), false);
});

test('a live historical retained executable and its child prevent replacement', async t => {
  const f = await fixture(t);
  const historical = await f.prepare();
  await fs.mkdir(path.join(f.record.stateRoot, 'history'));
  await atomicWrite(path.join(f.record.stateRoot, 'history', `${historical.operationId}.json`), historical, { fs: fastFs });
  const prior = identity(path.join(historical.priorPath, 'Contents/MacOS', f.record.appName), 606);
  f.processes.set(prior.pid, { ...prior, ppid: 0 });
  await assert.rejects(f.engine.state.excludeWriters(f.record, null, [f.self]), { code: 'busy' });
  const child = identity(path.join(f.root, 'detached-service'), 607);
  f.processes.set(child.pid, { ...child, ppid: prior.pid });
  await assert.rejects(f.engine.state.excludeWriters(f.record, null, [f.self, prior]), error => error.code === 'busy' && error.refusal.guard === 'writer-process' && error.refusal.writerRelation === 'descendant' && error.refusal.helperRelation === 'unknown');
  const corrupt = { ...historical, priorPath: path.join(f.root, 'unexpected.app') };
  await atomicWrite(path.join(f.record.stateRoot, 'history', `${historical.operationId}.json`), corrupt, { fs: fastFs });
  await assert.rejects(f.engine.state.excludeWriters(f.record, null, [f.self]), { code: 'recovery-required' });
});

test('production admission cannot downgrade to ad-hoc while the exact pre-migration rollback remains retained', async t => {
  const { DEVELOPER_ID } = require('../signing.cjs');
  const { createTransaction } = require('../transaction.cjs');
  const f = await fixture(t);
  const prior = { ...f.prior, appName: 'HQ', bundleId: 'org.jones-systems.hq.local', signingPolicy: { ...DEVELOPER_ID } };
  const record = { ...f.record, synthetic: false, appName: 'HQ', bundleId: prior.bundleId, installed: prior };
  const candidateManifest = { ...f.candidate.manifest, appName: 'HQ', bundleId: prior.bundleId };
  const { candidateId } = require('../contract.cjs');
  const candidate = { ...f.candidate, manifest: candidateManifest, candidateId: candidateId(candidateManifest) };
  const engine = createTransaction({ native: f.native });
  assert.throws(() => engine.admit(record, candidate), /ad-hoc downgrade/);
  const signed = { ...candidateManifest, signing: 'developer-id', sourceRef: 'refs/heads/main', releaseTag: `hq-desktop-signed-${candidateManifest.runId}`, signingPolicy: { ...DEVELOPER_ID } };
  assert.doesNotThrow(() => engine.admit(record, { ...candidate, manifest: signed, candidateId: candidateId(signed) }));
  const developmentPrior = { ...prior }; delete developmentPrior.signingPolicy;
  assert.doesNotThrow(() => engine.admit({ ...record, installed: developmentPrior }, { ...candidate, manifest: signed, candidateId: candidateId(signed) }));
});

test('compatible signed rollback preserves both signed receipts and the untouched profile', async t => {
  const { DEVELOPER_ID } = require('../signing.cjs');
  const { writeBundle } = require('./fixtures.cjs');
  const { candidateId, receiptOf } = require('../contract.cjs');
  const f = await fixture(t, { synthetic: false });
  Object.assign(f.prior, { signingPolicy: { ...DEVELOPER_ID } });
  f.record.installed = f.prior;
  Object.assign(f.candidate.manifest, { signing: 'developer-id', signingPolicy: { ...DEVELOPER_ID }, sourceRef: 'refs/heads/main', releaseTag: `hq-desktop-signed-${f.candidate.manifest.runId}` });
  f.candidate.candidateId = candidateId(f.candidate.manifest);
  await writeBundle(f.record.targetPath, f.prior);
  await writeBundle(f.candidate.bundlePath, receiptOf(f.candidate.manifest));
  const { journal, launched } = await f.start();
  f.processes.delete(launched.pid);
  const restored = await f.locked(() => f.engine.recover(f.record, f.self, { operationId: journal.operationId, expectedSequence: journal.sequence }));
  assert.equal(restored.state, 'restored');
  assert.deepEqual((await f.native.verifyBundle(f.record.targetPath, f.prior)).signingPolicy, DEVELOPER_ID);
  assert.deepEqual(restored.candidate.manifest.signingPolicy, DEVELOPER_ID);
  assert.equal(await fs.readFile(path.join(f.record.userData, 'untouched.data'), 'utf8'), 'synthetic profile bytes');
});

test('state root refuses symlinks and foreign or shared ownership before anything is created through it', async t => {
  const f = await fixture(t);
  const { state } = f.engine;
  const elsewhere = path.join(f.root, 'elsewhere');
  await fs.mkdir(elsewhere, { mode: 0o700 });
  await fs.symlink(elsewhere, path.join(f.root, 'linked-parent'));
  await assert.rejects(state.initialize({ ...f.record, stateRoot: path.join(f.root, 'linked-parent', 'updates') }), { code: 'recovery-required' });
  assert.deepEqual(await fs.readdir(elsewhere), [], 'nothing is created through a symlinked parent');
  await fs.symlink(elsewhere, path.join(f.root, 'linked-state'));
  await assert.rejects(state.initialize({ ...f.record, stateRoot: path.join(f.root, 'linked-state') }), { code: 'recovery-required' });
  for (const mode of [0o720, 0o702]) {
    await fs.chmod(f.record.stateRoot, mode);
    await assert.rejects(state.initialize(f.record), { code: 'permission' });
  }
  await fs.chmod(f.record.stateRoot, 0o700);
  await state.initialize(f.record);
  const foreignOwner = { ...fastFs, stat: async file => {
    const stat = await fastFs.stat(file);
    return file === f.record.stateRoot ? Object.assign(Object.create(Object.getPrototypeOf(stat)), stat, { uid: stat.uid + 1 }) : stat;
  } };
  await assert.rejects(createState({ native: f.native, fs: foreignOwner }).initialize(f.record), { code: 'permission' });
});

test('gate refuses a malformed identity, a foreign or malformed owner lease and a symlinked gate', async t => {
  const f = await fixture(t);
  const gate = path.join(f.record.stateRoot, 'gate');
  const ownerFile = path.join(gate, 'owner.json');
  await assert.rejects(f.engine.state.acquireGate(f.record, { ...f.self, executable: 'relative/HQ' }), { code: 'invalid' });
  await assert.rejects(fs.lstat(gate), { code: 'ENOENT' });
  const dead = identity(path.join(f.root, 'dead-runtime'), 999);
  const lease = { schemaVersion: 1, installationId: f.record.installationId, nonce: 'a'.repeat(32), process: dead };
  await fs.mkdir(gate, { mode: 0o700 });
  // Each owner below names a dead process, so only lease validation keeps it from being reaped.
  for (const owner of [{ ...lease, schemaVersion: 2 }, { ...lease, installationId: 'other-installation' }, { ...lease, nonce: 'not-a-nonce' }, { ...lease, process: { ...dead, executable: 'relative' } }]) {
    await atomicWrite(ownerFile, owner, { fs: fastFs });
    await assert.rejects(f.engine.state.acquireGate(f.record, f.self), error => ['recovery-required', 'invalid'].includes(error.code));
    assert.deepEqual(await readJson(ownerFile), owner);
  }
  await fs.rm(gate, { recursive: true });
  const real = path.join(f.root, 'gate-elsewhere');
  await fs.mkdir(real, { mode: 0o700 });
  await atomicWrite(path.join(real, 'owner.json'), lease, { fs: fastFs });
  await fs.symlink(real, gate);
  await assert.rejects(f.engine.state.acquireGate(f.record, f.self), { code: 'recovery-required' });
  assert.equal((await fs.lstat(gate)).isSymbolicLink(), true);
});

test('a failure while the gate is taken is reported as it is, and a dead owner has one successor', async t => {
  const refusedAs = (code, guard) => error => error.code === code && error.refusal?.guard === guard;
  const gateNames = async f => (await fs.readdir(f.record.stateRoot)).filter(name => name.startsWith('gate'));

  // An I/O failure is not mistaken for a gate that is taken.
  const unreadable = await fixture(t);
  for (const method of ['mkdir', 'rename']) {
    const failing = { ...fastFs, [method]: async () => { throw Object.assign(new Error(`synthetic ${method} failure`), { code: 'EIO' }); } };
    await assert.rejects(createState({ native: unreadable.native, fs: failing }).acquireGate(unreadable.record, unreadable.self), { code: 'EIO' });
    assert.deepEqual(await gateNames(unreadable), []);
  }

  // Another process takes the dead owner's gate while this one still looks at that owner, or right after it was moved away.
  for (const when of ['looking', 'moved']) {
    const f = await fixture(t);
    await f.engine.state.acquireGate(f.record, identity(path.join(f.root, 'dead-runtime'), 999));
    const gate = path.join(f.record.stateRoot, 'gate');
    const other = identity(path.join(f.root, 'other-runtime'), 998);
    f.processes.set(other.pid, { ...other, ppid: 1 });
    let successor = null;
    const succeed = async () => { successor ??= await f.engine.state.acquireGate(f.record, other); };
    const native = { ...f.native, observe: async process => { const evidence = await f.native.observe(process); if (when === 'looking') await succeed(); return evidence; } };
    const io = { ...fastFs, rename: async (from, to) => { await fastFs.rename(from, to); if (when === 'moved' && from === gate) await succeed(); } };
    await assert.rejects(createState({ native, fs: io }).acquireGate(f.record, f.self), refusedAs('busy', 'gate-acquisition-race'));
    assert.deepEqual(await readJson(path.join(gate, 'owner.json')), successor.lease);
    assert.deepEqual(await gateNames(f), ['gate']);
    await successor.release();
  }
});

test('gate release is idempotent and refuses an owner file it did not write', async t => {
  const f = await fixture(t);
  const first = await f.engine.state.acquireGate(f.record, f.self);
  await first.release();
  await first.release();
  const second = await f.engine.state.acquireGate(f.record, f.self);
  const ownerFile = path.join(f.record.stateRoot, 'gate', 'owner.json');
  const replaced = { ...second.lease, nonce: 'c'.repeat(32) };
  await atomicWrite(ownerFile, replaced, { fs: fastFs });
  await assert.rejects(second.release(), { code: 'recovery-required' });
  assert.deepEqual(await readJson(ownerFile), replaced);
});

test('session release ignores an absent lease and refuses to remove another session', async t => {
  const f = await fixture(t);
  const mine = await f.engine.state.claimSession(f.record, f.self);
  await f.engine.state.releaseSession(f.record, mine);
  await f.engine.state.releaseSession(f.record, mine);
  const theirs = await f.engine.state.claimSession(f.record, identity(path.join(f.record.targetPath, 'Contents/MacOS', f.record.appName), 604));
  await assert.rejects(f.engine.state.releaseSession(f.record, mine), { code: 'recovery-required' });
  assert.deepEqual(await f.engine.state.session(f.record), theirs);
});

test('writer exclusion refuses excess, misnamed or mismatched retained records and malformed named rows', async t => {
  const f = await fixture(t);
  const exclude = () => f.engine.state.excludeWriters(f.record, null, [f.self]);
  const history = path.join(f.record.stateRoot, 'history');
  const retained = (operationId, overrides = {}) => ({
    schemaVersion: 1, installationId: f.record.installationId, targetPath: f.record.targetPath, operationId, ...transactionPaths(f.record, operationId), prior: null, ...overrides,
  });
  const retain = async (...entries) => {
    await fs.rm(history, { recursive: true, force: true });
    await fs.mkdir(history, { mode: 0o700 });
    for (const [name, value] of entries) await atomicWrite(path.join(history, name), value, { fs: fastFs });
  };
  const ids = ['1', '2', '3'].map(digit => digit.repeat(32));
  await retain([`${ids[0]}.json`, retained(ids[0])], [`${ids[1]}.json`, retained(ids[1])]);
  await exclude();
  await retain(...ids.map(id => [`${id}.json`, retained(id)]));
  await assert.rejects(exclude(), { code: 'recovery-required', message: /Retained process paths need inspection/ });
  await retain(['notes.json', retained('notes')]);
  await assert.rejects(exclude(), { code: 'recovery-required', message: /Retained process paths need inspection/ });
  for (const overrides of [{ schemaVersion: 2 }, { installationId: 'other-installation' }, { targetPath: path.join(f.root, 'Other.app') }, { operationId: ids[1] }]) {
    await retain([`${ids[0]}.json`, retained(ids[0], overrides)]);
    await assert.rejects(exclude(), { code: 'recovery-required', message: /Retained installation identity differs/ }, JSON.stringify(overrides));
  }
  await fs.rm(history, { recursive: true });
  f.native.processTable = async () => ({ complete: true, boot: 'synthetic-boot', processes: [{ ...f.self, ppid: 0 }, { ...identity('relative/tool', 650), ppid: 1 }] });
  await assert.rejects(exclude(), { code: 'invalid' });
});

test('writer exclusion reaches a descendant listed before its parent', async t => {
  const f = await fixture(t);
  const child = identity('/usr/bin/synthetic-child', 651);
  const grandchild = { ...identity('/usr/bin/synthetic-grandchild', 652), ppid: child.pid };
  f.native.processTable = async () => ({ complete: true, boot: 'synthetic-boot', processes: [{ ...f.self, ppid: 0 }, grandchild, { ...child, ppid: f.self.pid }] });
  await assert.rejects(f.engine.state.excludeWriters(f.record, null, [f.self, child]), error => error.code === 'busy' && error.refusal.guard === 'writer-process');
});

test('framework helper exemption needs the running target app as the exact current parent', async t => {
  const f = await fixture(t);
  const { record } = f;
  const name = `${record.appName} Helper (GPU)`;
  const gpuPath = path.join(record.targetPath, 'Contents/Frameworks', `${name}.app/Contents/MacOS/${name}`);
  const main = identity(path.join(record.targetPath, 'Contents/MacOS', record.appName), 500);
  const exclude = (rows, self) => {
    f.native.processTable = async () => ({ complete: true, boot: 'synthetic-boot', processes: rows });
    return f.engine.state.excludeWriters(record, null, [self], { allowSelfFrameworkChildren: self });
  };
  const busyWriter = error => error.code === 'busy' && error.refusal.guard === 'writer-process';
  await exclude([{ ...main, ppid: 1 }, { ...identity(gpuPath, 501), ppid: main.pid }], main);
  // The cache helper is not the target app, so a framework-path child of it is a writer.
  await assert.rejects(exclude([{ ...f.helperIdentity, ppid: 0 }, { ...identity(gpuPath, 502), ppid: f.helperIdentity.pid }], f.helperIdentity), busyWriter);
  // The app's PID now belongs to another program, so the helper is no longer its child.
  const reused = { ...identity('/usr/bin/synthetic-reuser', main.pid, { start: 'reused-start' }), ppid: 1 };
  await assert.rejects(exclude([reused, { ...identity(gpuPath, 503), ppid: main.pid }], main), busyWriter);
});

test('a live or unknown session lease blocks exclusion unless that exact session is allowed', async t => {
  const f = await fixture(t);
  const sessionProcess = identity(path.join(f.record.targetPath, 'Contents/MacOS', f.record.appName), 605);
  await f.engine.state.claimSession(f.record, sessionProcess);
  // The session is absent from the inventory, so only the lease's own liveness check can refuse it.
  f.processes.clear();
  const exclude = allowed => f.engine.state.excludeWriters(f.record, null, allowed);
  for (const [evidence, code] of [['live', 'busy'], ['unknown', 'recovery-required']]) {
    f.native.observe = async () => evidence;
    for (const allowed of [[], [identity('/usr/bin/synthetic-other', 606)]]) {
      await assert.rejects(exclude(allowed), error => error.code === code && error.refusal.guard === 'writer-session' && error.refusal.liveness === evidence);
    }
    await exclude([sessionProcess]);
  }
  for (const evidence of ['dead', 'stale']) {
    f.native.observe = async () => evidence;
    await exclude([]);
  }
});

// A different, well-formed build written over a bundle that should hold another one.
const swapBuild = bundle => writeBundle(bundle, receiptOf(manifest({ version: '1.0.7', buildSequence: 7, sourceSha: '7'.repeat(40) })));

test('journal and health validation refuse each single-field tamper for its own reason', async t => {
  const { candidateId } = require('../contract.cjs');
  const update = await fixture(t);
  const { journal: started, launched } = await update.start();
  const { journal: committed } = await update.locked(() => update.engine.acknowledge(update.record, launched, started.operationId, started.candidate.candidateId));
  const fresh = await fixture(t, { kind: 'fresh' });
  const prepared = await fresh.prepare();
  const adopt = await fixture(t, { kind: 'adopt' });
  const adopted = await adopt.prepare();
  const copy = value => JSON.parse(JSON.stringify(value));
  const withManifest = (journal, changes) => {
    const changed = { ...journal.candidate.manifest, ...changes };
    return { ...journal, candidate: { ...journal.candidate, manifest: changed, candidateId: candidateId(changed, { synthetic: true }) } };
  };
  for (const [label, record, journal] of [['started', update.record, started], ['committed', update.record, committed], ['fresh', fresh.record, prepared], ['adopted', adopt.record, adopted]]) {
    assert.doesNotThrow(() => validateJournal(copy(journal), record), label);
  }
  const u = update.record;
  const cases = [
    ['sequence zero', u, { ...started, sequence: 0 }, /Invalid transaction sequence or state/],
    ['held in a held phase', u, { ...started, state: 'held', resumeState: 'held' }, /Invalid recovery phase/],
    ['resume phase while not held', u, { ...started, resumeState: 'staged' }, /Invalid held transaction/],
    ['unknown kind', u, { ...started, kind: 'other' }, /Invalid transaction kind/],
    ['consent on a fresh install', fresh.record, { ...prepared, consentId: 'a'.repeat(32) }, /Invalid transaction consent binding/],
    ['malformed consent', u, { ...started, consentId: 'not-a-consent' }, /Invalid transaction consent binding/],
    ['candidate identity', u, { ...started, candidate: { ...started.candidate, candidateId: 'f'.repeat(64) } }, /Candidate identity mismatch/],
    ['candidate outside storage', u, { ...started, candidate: { ...started.candidate, bundlePath: path.join(update.root, 'elsewhere', path.basename(started.candidate.bundlePath)) } }, /Candidate is outside installation-owned storage/],
    ['update without a prior', u, { ...started, prior: null }, /Invalid prior bundle identity/],
    ['non-text prior epoch', u, { ...started, priorEpoch: 5 }, /Invalid prior compatibility epoch/],
    ['legacy prior with a known epoch', adopt.record, { ...adopted, priorEpoch: started.priorEpoch }, /Legacy recovery compatibility is unknown/],
    ['receipt prior on an adoption', u, { ...started, kind: 'adopt' }, /Prior build compatibility differs/],
    ['prior epoch differs', u, { ...started, prior: { ...started.prior, compatibilityEpoch: 'other-epoch' } }, /Prior build compatibility differs/],
    ['candidate epoch differs', u, withManifest(started, { compatibilityEpoch: 'other-epoch' }), /Prior build compatibility differs/],
    ['candidate is not newer', u, withManifest(started, { buildSequence: started.prior.buildSequence }), /Prior build compatibility differs/],
    ['recorded build differs', { ...u, installed: receiptOf(started.candidate.manifest) }, started, /Recorded current build differs/],
    ['target path', u, { ...started, targetPath: path.join(update.root, 'Other.app') }, /Unexpected transaction paths/],
    ['stage path', u, { ...started, stagePath: `${started.stagePath}.other.app` }, /Unexpected transaction paths/],
    ['profileOpened type', u, { ...started, profileOpened: 'yes' }, /Invalid launch state/],
    ['launchAttempted type', u, { ...started, launchAttempted: 'yes' }, /Invalid launch state/],
    ['fractional deadline', u, { ...started, deadline: 1.5 }, /Invalid launch state/],
    ['negative deadline', u, { ...started, deadline: -1 }, /Invalid launch state/],
    ['unknown reason', u, { ...started, reason: 'bogus' }, /Invalid recovery reason/],
    ['launch without an attempt', u, { ...started, launchAttempted: false }, /Unbound candidate process/],
    ['launch without a helper', u, { ...started, helper: null }, /Unbound candidate process/],
    ['profile opened without a launch', u, { ...started, launch: null }, /Profile-opened lacks an exact launch process/],
    ['committed without health', u, { ...committed, health: null }, /Committed transaction lacks health/],
    ['restored without a prior', fresh.record, { ...prepared, state: 'restored' }, /Restored transaction lacks a prior bundle/],
    ...[['schemaVersion', 2], ['operationId', '0'.repeat(32)], ['candidateId', '0'.repeat(64)], ['sequence', 0], ['sequence', 1.5], ['main', false], ['renderer', false]]
      .map(([key, value]) => [`health ${key} ${value}`, u, { ...committed, health: { ...committed.health, [key]: value } }, /Health receipt binding differs/]),
    ['health process shape', u, { ...committed, health: { ...committed.health, process: { ...committed.health.process, extra: 1 } } }, /Invalid process identity fields/],
    ['health process identity', u, { ...committed, health: { ...committed.health, process: identity(launched.executable, 304) } }, /Health process identity differs/],
  ];
  for (const [label, record, journal, message] of cases) assert.throws(() => validateJournal(copy(journal), record), { message }, label);
});

test('admission refuses a malformed installation, foreign storage, identity, architecture or epoch', async t => {
  const f = await fixture(t);
  const { engine, record, candidate } = f;
  assert.doesNotThrow(() => engine.admit(record, candidate));
  assert.throws(() => engine.admit({ ...record, product: 'other' }, candidate), { code: 'invalid' });
  assert.throws(() => engine.admit(record, { ...candidate, bundlePath: path.join(f.root, 'elsewhere', path.basename(candidate.bundlePath)) }), { code: 'invalid', message: /installation-owned storage/ });
  const { candidateId } = require('../contract.cjs');
  for (const [changed, message] of [[{ channel: 'stable' }, /installation identity differs/], [{ architecture: 'x64' }, /architecture differs/], [{ compatibilityEpoch: 'other-epoch' }, /profile epoch differs/]]) {
    const changedManifest = { ...candidate.manifest, ...changed };
    const changedCandidate = { ...candidate, manifest: changedManifest, candidateId: candidateId(changedManifest, { synthetic: true }) };
    assert.throws(() => engine.admit(record, changedCandidate), { code: 'incompatible', message }, JSON.stringify(changed));
  }
});

test('retention guard refuses a malformed ID, a symlinked state root and misnamed or incomplete metadata', async t => {
  const f = await fixture(t);
  const journal = await f.prepare();
  await assert.rejects(isCandidateRetained(f.record.stateRoot, 'not-a-candidate'), { code: 'invalid' });
  const linked = path.join(f.root, 'linked-updates');
  await fs.symlink(f.record.stateRoot, linked);
  await assert.rejects(isCandidateRetained(linked, f.candidate.candidateId), { code: 'recovery-required' });
  const history = path.join(f.record.stateRoot, 'history');
  await fs.mkdir(history);
  await atomicWrite(path.join(history, 'notes.json'), journal, { fs: fastFs });
  await assert.rejects(isCandidateRetained(f.record.stateRoot, f.candidate.candidateId), { code: 'recovery-required' });
  await fs.rm(path.join(history, 'notes.json'));
  const { candidateId, ...anonymous } = journal.candidate;
  assert.equal(candidateId, f.candidate.candidateId);
  for (const incomplete of [{ ...journal, schemaVersion: 2 }, { ...journal, candidate: anonymous }]) {
    await atomicWrite(path.join(history, `${'e'.repeat(32)}.json`), incomplete, { fs: fastFs });
    await assert.rejects(isCandidateRetained(f.record.stateRoot, f.candidate.candidateId), { code: 'recovery-required' });
  }
});

test('activation holds while a different journal helper is live or unproved', async t => {
  const f = await fixture(t);
  await f.prepare();
  await f.activate();
  f.setSelf(identity(path.join(f.root, 'successor-runtime'), 112));
  const held = await f.activate();
  assert.deepEqual([held.state, held.reason], ['held', 'live-process']);
  f.setComplete(false);
  const unproved = await f.activate();
  assert.deepEqual([unproved.state, unproved.reason], ['held', 'unknown-process']);
});

test('resumed activation re-proves the target, the prior and the installed stage before moving on', async t => {
  const interruptedAt = async boundary => {
    let armed = true;
    const f = await fixture(t, { checkpoint: async name => { if (armed && name === boundary) { armed = false; throw new Error(`interrupted at ${boundary}`); } } });
    await f.prepare();
    await assert.rejects(f.activate(), /interrupted at/);
    return { f, journal: await f.engine.read(f.record) };
  };
  const stateOf = async f => (await f.engine.read(f.record)).state;

  const preflight = await interruptedAt('staged');
  preflight.f.native.checkTarget = async () => { throw Object.assign(new Error('synthetic target preflight failure'), { code: 'space' }); };
  await assert.rejects(preflight.f.activate(), { code: 'space' });
  assert.equal(await stateOf(preflight.f), 'staged');

  const copiedStage = await interruptedAt('after-stage-copy');
  assert.equal(copiedStage.journal.state, 'prepared');
  await swapBuild(copiedStage.f.record.targetPath);
  await assert.rejects(copiedStage.f.activate(), { code: 'integrity' });
  assert.equal(await stateOf(copiedStage.f), 'prepared');

  const swapped = await interruptedAt('staged');
  await swapBuild(swapped.f.record.targetPath);
  await assert.rejects(swapped.f.activate(), { code: 'integrity' });
  await assert.rejects(fs.lstat(swapped.journal.priorPath), { code: 'ENOENT' });

  const both = await interruptedAt('staged');
  await fs.cp(both.f.record.targetPath, both.journal.priorPath, { recursive: true });
  await assert.rejects(both.f.activate(), { code: 'recovery-required' });
  assert.equal(await stateOf(both.f), 'staged');

  const leftoverStage = await interruptedAt('after-install-replacement');
  assert.equal(leftoverStage.journal.state, 'prior-retained');
  await fs.cp(leftoverStage.f.record.targetPath, leftoverStage.journal.stagePath, { recursive: true });
  await assert.rejects(leftoverStage.f.activate(), { code: 'recovery-required' });
  assert.equal(await stateOf(leftoverStage.f), 'prior-retained');

  const replacedDirectory = await interruptedAt('after-install-replacement');
  const copy = path.join(replacedDirectory.f.root, 'copy.app');
  await fs.cp(replacedDirectory.f.record.targetPath, copy, { recursive: true });
  await fs.rm(replacedDirectory.f.record.targetPath, { recursive: true });
  await fs.rename(copy, replacedDirectory.f.record.targetPath);
  await assert.rejects(replacedDirectory.f.activate(), { code: 'recovery-required' });
  assert.equal(await stateOf(replacedDirectory.f), 'prior-retained');

  const changedBuild = await interruptedAt('after-install-replacement');
  await swapBuild(changedBuild.f.record.targetPath);
  await assert.rejects(changedBuild.f.activate(), { code: 'integrity' });
  assert.equal(await stateOf(changedBuild.f), 'prior-retained');

  const lateSwap = await interruptedAt('replacement-installed');
  await swapBuild(lateSwap.f.record.targetPath);
  await assert.rejects(lateSwap.f.activate(), { code: 'integrity' });
  assert.equal(await stateOf(lateSwap.f), 'replacement-installed');
});

test('launch needs a writer-free exact target and one registration of the exact launched process', async t => {
  const f = await fixture(t);
  await f.prepare();
  let journal = await f.activate();
  const launches = () => f.calls.filter(call => call[0] === 'launch').length;
  const request = () => f.locked(() => f.engine.requestLaunch(f.record, journal, f.self));
  const register = (identityValue, sequence = journal.sequence) => f.locked(() => f.engine.registerLaunch(f.record, identityValue, journal.operationId, sequence));
  const writer = identity(path.join(f.record.targetPath, 'Contents/MacOS', f.record.appName), 410);
  f.processes.set(writer.pid, { ...writer, ppid: 0 });
  await assert.rejects(request(), { code: 'busy' });
  f.processes.delete(writer.pid);
  const real = path.join(f.root, 'real-target.app');
  await fs.rename(f.record.targetPath, real);
  await fs.symlink(real, f.record.targetPath);
  await assert.rejects(request(), { code: 'recovery-required' });
  await fs.unlink(f.record.targetPath);
  await fs.rename(real, f.record.targetPath);
  assert.equal(launches(), 0);

  const expected = identity(path.join(f.record.targetPath, 'Contents/MacOS', f.record.appName), 303);
  await assert.rejects(register(expected), { code: 'stale-candidate' }, 'registration before the launch request');
  journal = await request();
  assert.equal(launches(), 1);
  const row = f.processes.get(303);
  const launched = { pid: row.pid, start: row.start, boot: row.boot, executable: row.executable };
  await assert.rejects(register(launched, journal.sequence - 1), { code: 'stale-candidate' });
  const impostor = identity(path.join(f.root, 'impostor'), 305);
  f.processes.set(impostor.pid, { ...impostor, ppid: f.self.pid });
  await assert.rejects(register(impostor), { code: 'recovery-required', message: /Launch executable differs/ });
  f.processes.delete(impostor.pid);
  await swapBuild(f.record.targetPath);
  await assert.rejects(register(launched), { code: 'integrity' });
  await writeBundle(f.record.targetPath, receiptOf(f.candidate.manifest));
  const registered = await register(launched);
  assert.deepEqual(registered.launch, launched);
  await assert.rejects(f.locked(() => f.engine.registerLaunch(f.record, launched, registered.operationId, registered.sequence)), { code: 'stale-candidate' });
});

test('health commits only an exact target, refuses a stale or restored transaction and stays idempotent once committed', async t => {
  const f = await fixture(t);
  const { journal, launched } = await f.start();
  const acknowledge = () => f.locked(() => f.engine.acknowledge(f.record, launched, journal.operationId, journal.candidate.candidateId));
  await swapBuild(f.record.targetPath);
  await assert.rejects(acknowledge(), { code: 'integrity' });
  assert.equal((await f.engine.read(f.record)).state, 'awaiting-health');
  await writeBundle(f.record.targetPath, receiptOf(f.candidate.manifest));
  const first = await acknowledge();
  assert.equal(first.journal.state, 'committed');
  f.processes.delete(launched.pid);
  assert.deepEqual((await acknowledge()).journal, first.journal);

  const stale = await fixture(t);
  const started = await stale.start();
  await atomicWrite(stale.engine.healthFile(stale.record), {
    schemaVersion: 1, operationId: started.journal.operationId, candidateId: started.journal.candidate.candidateId, sequence: started.journal.sequence - 1, process: started.launched, main: true, renderer: true,
  }, { fs: fastFs });
  await assert.rejects(stale.locked(() => stale.engine.recover(stale.record, stale.self, { operationId: started.journal.operationId, expectedSequence: started.journal.sequence })), { code: 'recovery-required', message: /Recorded health sequence changed/ });

  const restored = await fixture(t);
  const run = await restored.start();
  restored.processes.delete(run.launched.pid);
  const done = await restored.locked(() => restored.engine.recover(restored.record, restored.self, { operationId: run.journal.operationId, expectedSequence: run.journal.sequence }));
  assert.equal(done.state, 'restored');
  await assert.rejects(restored.locked(() => restored.engine.acknowledge(restored.record, run.launched, run.journal.operationId, run.journal.candidate.candidateId)), { code: 'recovery-required', message: /cannot accept health/ });
});

test('rollback re-proves the prior, the failed candidate and the target around each move', async t => {
  const deadLaunch = async (options = {}) => {
    const f = await fixture(t, options);
    const { journal, launched } = await f.start();
    f.processes.delete(launched.pid);
    return { f, journal, recover: () => f.locked(() => f.engine.recover(f.record, f.self, { operationId: journal.operationId, expectedSequence: journal.sequence })) };
  };
  const candidateReceipt = run => receiptOf(run.f.candidate.manifest);

  const priorSwap = await deadLaunch();
  await swapBuild(priorSwap.journal.priorPath);
  await assert.rejects(priorSwap.recover(), { code: 'integrity' });
  assert.deepEqual(await priorSwap.f.native.verifyBundle(priorSwap.f.record.targetPath, candidateReceipt(priorSwap)), candidateReceipt(priorSwap));
  await assert.rejects(fs.lstat(priorSwap.journal.failedPath), { code: 'ENOENT' });

  const targetSwap = await deadLaunch();
  await swapBuild(targetSwap.f.record.targetPath);
  await assert.rejects(targetSwap.recover(), { code: 'integrity' });
  assert.deepEqual(await targetSwap.f.native.verifyBundle(targetSwap.journal.priorPath, targetSwap.f.prior), targetSwap.f.prior);
  await assert.rejects(fs.lstat(targetSwap.journal.failedPath), { code: 'ENOENT' });

  const interruptedRestore = async () => {
    let armed = true;
    const run = await deadLaunch({ checkpoint: async name => { if (armed && name === 'after-restore-prior') { armed = false; throw new Error('interrupted restore'); } } });
    await assert.rejects(run.recover(), /interrupted restore/);
    return run;
  };
  for (const pick of [run => run.f.record.targetPath, run => run.journal.failedPath]) {
    const run = await interruptedRestore();
    await swapBuild(pick(run));
    await assert.rejects(run.recover(), { code: 'integrity' });
    assert.equal((await run.f.engine.read(run.f.record)).state, 'awaiting-health');
  }
});

test('a rollback that stops half way leaves the installed app in its place', async t => {
  let target = null, aside = false;
  const f = await fixture(t, { fs: { ...fastFs, rename: async (from, to) => { await fastFs.rename(from, to); if (from === target) aside = true; } } });
  const { journal, launched } = await f.start();
  f.processes.delete(launched.pid);
  target = f.record.targetPath;
  const { processTable } = f.native;
  f.native.processTable = async () => aside ? { complete: false } : processTable();
  const recover = () => f.locked(() => f.engine.recover(f.record, f.self, { operationId: journal.operationId, expectedSequence: journal.sequence }));
  await assert.rejects(recover(), { code: 'recovery-required' });
  assert.equal(aside, true);
  assert.deepEqual(await f.native.verifyBundle(target, f.prior), f.prior);
  f.native.processTable = processTable;
  assert.equal((await recover()).state, 'restored');
  assert.deepEqual(await f.native.verifyBundle(target, f.prior), f.prior);
});

test('a new transaction refuses a symlinked or conflicting history archive of the last one', async t => {
  const restoredRun = async () => {
    const f = await fixture(t);
    const { journal, launched } = await f.start();
    f.processes.delete(launched.pid);
    const done = await f.locked(() => f.engine.recover(f.record, f.self, { operationId: journal.operationId, expectedSequence: journal.sequence }));
    assert.equal(done.state, 'restored');
    return { f, done };
  };
  const linked = await restoredRun();
  const elsewhere = path.join(linked.f.root, 'history-elsewhere');
  await fs.mkdir(elsewhere, { mode: 0o700 });
  await fs.symlink(elsewhere, path.join(linked.f.record.stateRoot, 'history'));
  await assert.rejects(linked.f.prepare(), { code: 'recovery-required', message: /symbolic link/ });
  assert.deepEqual(await fs.readdir(elsewhere), []);

  const conflicting = await restoredRun();
  const history = path.join(conflicting.f.record.stateRoot, 'history');
  await fs.mkdir(history, { mode: 0o700 });
  await atomicWrite(path.join(history, `${conflicting.done.operationId}.json`), { ...conflicting.done, sequence: conflicting.done.sequence + 1 }, { fs: fastFs });
  await assert.rejects(conflicting.f.prepare(), { code: 'recovery-required', message: /Retained operation identity differs/ });
  assert.equal((await conflicting.f.engine.read(conflicting.f.record)).operationId, conflicting.done.operationId);

  const clean = await restoredRun();
  assert.equal((await clean.f.prepare()).state, 'prepared');
});
