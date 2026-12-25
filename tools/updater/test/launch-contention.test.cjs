'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const { run, getContext, transientHelperObservation, LAUNCH_EXCLUSION_ATTEMPTS } = require('../bootstrap.cjs');
const { GATE_ATTEMPTS, GATE_BACKOFF } = require('../state.cjs');
const { fixture, identity, fakeApp } = require('./fixtures.cjs');

const LAUNCH_BACKOFF = 25;
const inventoryOf = bundle => path.join(bundle, 'Contents/Resources/app/tools/updater/process-inventory');
function options(f, app, importMain, extra = {}) {
  return { app, importMain, bundlePath: f.record.targetPath, adapters: { ...f.adapters, argv: [], environment: {}, ...extra } };
}
// The launched app bootstraps while its retained helper is still alive and may still be observing.
async function launching(t) {
  const f = await fixture(t, { kind: 'adopt' });
  await f.writeRecord();
  await f.prepare();
  let journal = await f.activate();
  journal = await f.locked(() => f.engine.requestLaunch(f.record, journal, f.self));
  const helper = f.self;
  assert.deepEqual(journal.helper, helper);
  const row = f.processes.get(303);
  assert.equal(row.ppid, helper.pid);
  f.setSelf({ pid: row.pid, start: row.start, boot: row.boot, executable: row.executable });
  const argv = [`--hq-update-operation=${journal.operationId}`, `--hq-update-sequence=${journal.sequence}`];
  return { f, journal, helper, argv };
}
function countScans(f) {
  const scan = f.native.processTable;
  const counter = { scans: 0 };
  f.native.processTable = async () => { counter.scans++; return scan(); };
  return counter;
}
async function running(f, argv, sleep) {
  let imported = false;
  const result = await run(options(f, fakeApp(f.record.appName), async () => { imported = true; }, { argv, sleep }));
  assert.equal(result.state, 'running');
  assert.equal(imported, true);
  assert.equal((await f.engine.read(f.record)).profileOpened, true);
  await getContext().dispose();
}
const refuse = argv => [async () => assert.fail('main imported'), { argv }];

test('the transient-helper predicate admits only the exact retained helper\'s own inventory child', () => {
  const evidence = { status: 'available', executableClass: 'inventory', rootClass: 'transaction-bundle',
    parent: { match: 'unique', executableClass: 'other', rootClass: 'transaction-bundle', helper: { pidEqual: true, identityEqual: true } } };
  const error = refusal => Object.assign(new Error('busy'), { code: 'busy', refusal });
  assert.equal(transientHelperObservation(error({ guard: 'writer-process', writerEvidence: evidence })), true);
  for (const value of [
    Object.assign(new Error('held'), { code: 'recovery-required', refusal: { guard: 'writer-process', writerEvidence: evidence } }),
    error({ guard: 'writer-unresolved', writerEvidence: evidence }),
    error({ guard: 'writer-session', writerEvidence: evidence }),
    error({ guard: 'writer-process', writerEvidence: { status: 'unavailable', reason: 'classification-failed' } }),
    error({ guard: 'writer-process', writerEvidence: { ...evidence, executableClass: 'bundle-main' } }),
    error({ guard: 'writer-process', writerEvidence: { ...evidence, parent: { ...evidence.parent, match: 'unknown' } } }),
    error({ guard: 'writer-process', writerEvidence: { ...evidence, parent: { ...evidence.parent, helper: { pidEqual: true, identityEqual: false } } } }),
    error({ guard: 'writer-process', writerEvidence: { ...evidence, parent: { ...evidence.parent, helper: { pidEqual: null, identityEqual: null } } } }),
    error({ guard: 'writer-process' }),
    error(undefined),
    null,
  ]) assert.equal(transientHelperObservation(value), false);
  assert.equal(LAUNCH_EXCLUSION_ATTEMPTS, 15);
});

test('launch bootstrap waits out the retained helper\'s gate with the shared bounded backoff', async t => {
  const { f, helper, argv } = await launching(t);
  const gate = await f.engine.state.acquireGate(f.record, helper);
  const sleeps = [];
  await running(f, argv, async milliseconds => { sleeps.push(milliseconds); if (sleeps.length === 3) await gate.release(); });
  assert.deepEqual(sleeps, [GATE_BACKOFF, GATE_BACKOFF, GATE_BACKOFF]);
  await assert.rejects(fs.stat(path.join(f.record.stateRoot, 'gate')), { code: 'ENOENT' });
});

test('launch bootstrap stops waiting for a gate the helper never releases', async t => {
  const { f, helper, argv } = await launching(t);
  await f.engine.state.acquireGate(f.record, helper);
  const sleeps = [];
  const [importMain, extra] = refuse(argv);
  await assert.rejects(run(options(f, fakeApp(f.record.appName), importMain, { ...extra, sleep: async ms => { sleeps.push(ms); } })), { code: 'busy' });
  assert.deepEqual(sleeps, Array(GATE_ATTEMPTS - 1).fill(GATE_BACKOFF));
  assert.equal((await f.engine.read(f.record)).profileOpened, false);
});

test('launch bootstrap retries only while the retained helper\'s inventory child is still observed', async t => {
  const { f, journal, helper, argv } = await launching(t);
  const observer = identity(inventoryOf(journal.candidate.bundlePath), 404);
  f.processes.set(observer.pid, { ...observer, ppid: helper.pid });
  const counter = countScans(f);
  const sleeps = [];
  await running(f, argv, async milliseconds => { sleeps.push(milliseconds); if (sleeps.length === 2) f.processes.delete(observer.pid); });
  assert.deepEqual(sleeps, [LAUNCH_BACKOFF, LAUNCH_BACKOFF]);
  // Three exclusion scans, then this fixture adapter's host-scan registration fallback.
  assert.equal(counter.scans, 4);
});

test('launch bootstrap holds a persistent helper inventory child after its bounded attempts', async t => {
  const { f, journal, helper, argv } = await launching(t);
  const observer = identity(inventoryOf(journal.candidate.bundlePath), 404);
  f.processes.set(observer.pid, { ...observer, ppid: helper.pid });
  const counter = countScans(f);
  const sleeps = [];
  const [importMain, extra] = refuse(argv);
  await assert.rejects(run(options(f, fakeApp(f.record.appName), importMain, { ...extra, sleep: async ms => { sleeps.push(ms); } })),
    error => error.code === 'busy' && error.refusal.guard === 'writer-process' && error.refusal.writerEvidence.executableClass === 'inventory' && error.refusal.launchBinding === 'present');
  assert.equal(counter.scans, LAUNCH_EXCLUSION_ATTEMPTS);
  assert.deepEqual(sleeps, Array(LAUNCH_EXCLUSION_ATTEMPTS - 1).fill(LAUNCH_BACKOFF));
  assert.equal((await f.engine.read(f.record)).profileOpened, false);
  await assert.rejects(fs.stat(path.join(f.record.stateRoot, 'gate')), { code: 'ENOENT' });
});

test('launch bootstrap never retries real writers, foreign observers or unnamed executables', async t => {
  const blockers = [
    // Another copy of the installed app.
    (f, journal, helper) => ({ ...identity(path.join(f.record.targetPath, 'Contents/MacOS', f.record.appName), 405), ppid: 1 }),
    // An inventory child whose parent is not the retained helper.
    (f, journal) => ({ ...identity(inventoryOf(journal.candidate.bundlePath), 406), ppid: 1 }),
    (f, journal) => ({ ...identity(inventoryOf(journal.candidate.bundlePath), 407), ppid: f.self.pid }),
    // A helper child that is not its inventory observer.
    (f, journal, helper) => ({ ...identity(path.join(journal.candidate.bundlePath, 'Contents/MacOS', f.record.appName), 408), ppid: helper.pid }),
    // The helper's unnamed child is a writer by lineage.
    (f, journal, helper) => ({ pid: 409, ppid: helper.pid, start: 'start-409', boot: 'synthetic-boot', executable: null, pathError: 'ENOENT',
      uidClass: { effective: 'caller', real: 'caller', saved: 'caller' },
      csops: { ok: true, valid: true, platform: false, adhoc: true, identifier: 'com.example.synthetic-child', teamId: null, cdhash: 'b'.repeat(40) } }),
  ];
  for (const blocker of blockers) {
    const { f, journal, helper, argv } = await launching(t);
    const row = blocker(f, journal, helper);
    f.processes.set(row.pid, row);
    const counter = countScans(f);
    const sleeps = [];
    const [importMain, extra] = refuse(argv);
    await assert.rejects(run(options(f, fakeApp(f.record.appName), importMain, { ...extra, sleep: async ms => { sleeps.push(ms); } })), { code: 'busy' });
    assert.equal(counter.scans, 1, 'a real blocker is refused on its first complete scan');
    assert.deepEqual(sleeps, []);
    assert.equal((await f.engine.read(f.record)).profileOpened, false);
  }
});

test('gate acquisition waits for a gate that holds something else than its owner, and holds if that persists', async t => {
  const { f, argv } = await launching(t);
  const gateDir = path.join(f.record.stateRoot, 'gate');
  await fs.mkdir(path.join(gateDir, 'unknown'), { recursive: true, mode: 0o700 });
  const sleeps = [];
  await running(f, argv, async ms => {
    sleeps.push(ms);
    if (sleeps.length === 1) await fs.rm(gateDir, { recursive: true });
  });
  assert.deepEqual(sleeps, [GATE_BACKOFF]);
  await assert.rejects(fs.stat(gateDir), { code: 'ENOENT' });

  // One that stays holds for recovery after bounded retries. Nothing in it is removed.
  const stuck = await launching(t);
  const stuckGate = path.join(stuck.f.record.stateRoot, 'gate');
  await fs.mkdir(path.join(stuckGate, 'unknown'), { recursive: true, mode: 0o700 });
  const stuckSleeps = [];
  const [importMain, extra] = refuse(stuck.argv);
  await assert.rejects(
    run(options(stuck.f, fakeApp(stuck.f.record.appName), importMain, { ...extra, sleep: async ms => { stuckSleeps.push(ms); } })),
    { code: 'recovery-required' },
  );
  assert.deepEqual(stuckSleeps, Array(GATE_ATTEMPTS - 1).fill(GATE_BACKOFF));
  assert.deepEqual(await fs.readdir(stuckGate), ['unknown']);
});

test('bootstrap allows only its own direct stamped Electron framework helpers while blocking orphans, grandchildren and replacement scans', async t => {
  const { f, journal, helper, argv } = await launching(t);
  const frameworks = path.join(f.record.targetPath, 'Contents/Frameworks');
  const gpu = identity(path.join(frameworks, `${f.record.appName} Helper (GPU).app/Contents/MacOS/${f.record.appName} Helper (GPU)`), 501);
  const crashpad = identity(path.join(frameworks, 'Electron Framework.framework/Versions/A/Helpers/chrome_crashpad_handler'), 502);
  f.processes.set(gpu.pid, { ...gpu, ppid: f.self.pid });
  f.processes.set(crashpad.pid, { ...crashpad, ppid: f.self.pid });
  // Direct replacement exclusion (without opt-in) must still block target-bundle framework helpers.
  await assert.rejects(f.engine.state.excludeWriters(f.record, journal, [f.self, helper]), { code: 'busy' });
  await running(f, argv, async () => assert.fail('own Electron framework helpers must not trigger retry'));

  // Any non-stamped framework child, orphan, helper-parented helper, or grandchild must still block bootstrap.
  const badCases = [
    f2 => ({ ...identity(path.join(f2.record.targetPath, 'Contents/Frameworks/Custom.app/Contents/MacOS/child'), 511), ppid: f2.self.pid }),
    f2 => ({ ...identity(path.join(f2.record.targetPath, 'Contents/Frameworks', `${f2.record.appName} Helper.app/Contents/MacOS/${f2.record.appName} Helper`), 512), ppid: 1 }),
    (f2, h2) => ({ ...identity(path.join(f2.record.targetPath, 'Contents/Frameworks', `${f2.record.appName} Helper.app/Contents/MacOS/${f2.record.appName} Helper`), 513), ppid: h2.pid }),
  ];
  for (const makeBad of badCases) {
    const next = await launching(t);
    const bad = makeBad(next.f, next.helper);
    next.f.processes.set(bad.pid, bad);
    const [importMain, extra] = refuse(next.argv);
    await assert.rejects(run(options(next.f, fakeApp(next.f.record.appName), importMain, extra)), { code: 'busy' });
  }
  const grand = await launching(t);
  const ownHelper = identity(path.join(grand.f.record.targetPath, 'Contents/Frameworks', `${grand.f.record.appName} Helper (Renderer).app/Contents/MacOS/${grand.f.record.appName} Helper (Renderer)`), 520);
  const grandchild = identity(path.join(grand.f.root, 'spawned-by-renderer'), 521);
  grand.f.processes.set(ownHelper.pid, { ...ownHelper, ppid: grand.f.self.pid });
  grand.f.processes.set(grandchild.pid, { ...grandchild, ppid: ownHelper.pid });
  const [importMain, extra] = refuse(grand.argv);
  await assert.rejects(run(options(grand.f, fakeApp(grand.f.record.appName), importMain, extra)), { code: 'busy' });
});
