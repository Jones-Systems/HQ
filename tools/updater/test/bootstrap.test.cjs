'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const { run, getContext } = require('../bootstrap.cjs');
const { runHelper } = require('../helper.cjs');
const { fixture, identity, fakeApp, fastFs } = require('./fixtures.cjs');
const { atomicWrite, readJson, recordPath } = require('../contract.cjs');

function useAppProcess(f, pid = 401) {
  f.processes.clear();
  f.setSelf(identity(path.join(f.record.targetPath, 'Contents/MacOS', f.record.appName), pid));
}
function options(f, app, importMain, extra = {}) {
  return { app, importMain, bundlePath: f.record.targetPath, adapters: { ...f.adapters, argv: [], environment: {}, ...extra } };
}

test('pins and singleton exclusion precede main; readiness does not wait for a renderer that is not created', async t => {
  const f = await fixture(t);
  await f.writeRecord();
  useAppProcess(f);
  const app = fakeApp(f.record.appName);
  let imported = false;
  await run(options(f, app, async () => {
    imported = true;
    assert.deepEqual(app.calls.slice(0, 3), [['setPath', 'userData', f.record.userData], ['setPath', 'sessionData', f.record.sessionData], ['singleton']]);
    assert.equal(await getContext().markMainReady(), false);
    assert.equal(await getContext().markRendererReady(), true);
  }));
  assert.equal(imported, true);
  assert.equal(app.listenerCount('will-quit'), 1);
  await getContext().dispose();
  assert.equal(app.listenerCount('will-quit'), 0);
  assert.equal(await f.engine.state.session(f.record), null);
});

test('schedule/cancel persist exact consent, leave the app running and preserve profile contents', async t => {
  const f = await fixture(t);
  await f.writeRecord();
  useAppProcess(f);
  const app = fakeApp(f.record.appName);
  await run(options(f, app, async () => {}));
  const context = getContext();
  await context.schedule(f.candidate);
  assert.equal((await readJson(path.join(f.record.stateRoot, 'scheduled.json'))).candidate.candidateId, f.candidate.candidateId);
  assert.equal(app.calls.some(call => call[0] === 'exit'), false);
  assert.equal(f.calls.some(call => call[0] === 'spawnHelper'), false);
  assert.equal(await fs.readFile(path.join(f.record.userData, 'untouched.data'), 'utf8'), 'synthetic profile bytes');
  await assert.rejects(context.schedule({ ...f.candidate, candidateId: 'f'.repeat(64) }), { code: 'stale-candidate' });
  // Cancelling names the update that was shown, and another accepted one stays.
  await assert.rejects(context.cancelScheduled('f'.repeat(64)), { code: 'stale-candidate' });
  assert.equal((await readJson(path.join(f.record.stateRoot, 'scheduled.json'))).candidate.candidateId, f.candidate.candidateId);
  await context.cancelScheduled(f.candidate.candidateId);
  await assert.rejects(readJson(path.join(f.record.stateRoot, 'scheduled.json')), { code: 'ENOENT' });
  await context.dispose();
  await assert.rejects(context.schedule(f.candidate), { code: 'unavailable' });
});

test('a check that cannot run before an installation is accepted says nothing was scheduled, and another try works', async t => {
  const f = await fixture(t);
  await f.writeRecord();
  useAppProcess(f);
  await run(options(f, fakeApp(f.record.appName), async () => {}));
  const { verifyBundle } = f.native;
  f.native.verifyBundle = async () => { throw Object.assign(new Error('no free process'), { code: 'EAGAIN', syscall: 'spawn /usr/bin/codesign' }); };
  await assert.rejects(getContext().schedule(f.candidate), { code: 'EAGAIN', nothingScheduled: true });
  await assert.rejects(readJson(path.join(f.record.stateRoot, 'scheduled.json')), { code: 'ENOENT' });
  f.native.verifyBundle = verifyBundle;
  await getContext().schedule(f.candidate);
  assert.equal((await readJson(path.join(f.record.stateRoot, 'scheduled.json'))).candidate.candidateId, f.candidate.candidateId);
  await getContext().dispose();
});

test('only a later clean bootstrap hands off and exits before any replacement', async t => {
  const f = await fixture(t);
  await f.writeRecord();
  useAppProcess(f);
  await run(options(f, fakeApp(f.record.appName), async () => {}));
  await getContext().schedule(f.candidate);
  await getContext().dispose();
  useAppProcess(f, 402);
  const app = fakeApp(f.record.appName);
  let imported = false;
  const result = await run(options(f, app, async () => { imported = true; }));
  assert.equal(result.state, 'handoff');
  assert.equal(imported, false);
  assert.equal(f.calls.filter(call => call[0] === 'spawnHelper').length, 1);
  assert.equal(f.calls.some(call => call[0] === 'copyBundle'), false);
  assert.deepEqual(app.calls.slice(-2), [['releaseSingleton'], ['exit', 0]]);
  assert.equal((await f.engine.read(f.record)).initiating.pid, 402);
});

test('HQ-REV-001 resumed exact consent cannot block ordinary startup after healthy installation', async t => {
  let armed = false;
  const f = await fixture(t, { checkpoint: async name => { if (armed && name === 'prepared') { armed = false; throw new Error('interrupted consent handoff'); } } });
  await f.writeRecord();
  useAppProcess(f);
  await run(options(f, fakeApp(f.record.appName), async () => {}));
  await getContext().schedule(f.candidate);
  await getContext().dispose();
  useAppProcess(f, 402);
  armed = true;
  await assert.rejects(run(options(f, fakeApp(f.record.appName), async () => assert.fail('interrupted bootstrap imported main'))), /interrupted consent handoff/);
  assert.equal((await f.engine.read(f.record)).state, 'prepared');
  assert.equal((await readJson(path.join(f.record.stateRoot, 'scheduled.json'))).candidate.candidateId, f.candidate.candidateId);

  useAppProcess(f, 403);
  assert.equal((await run(options(f, fakeApp(f.record.appName), async () => assert.fail('resumed bootstrap imported main')))).state, 'handoff');
  f.processes.clear();
  f.setSelf(f.helperIdentity);
  let journal = await f.activate();
  journal = await f.locked(() => f.engine.requestLaunch(f.record, journal, f.self));
  const row = f.processes.get(303);
  f.setSelf({ pid: row.pid, start: row.start, boot: row.boot, executable: row.executable });
  await run(options(f, fakeApp(f.record.appName), async () => {
    assert.equal(await getContext().markMainReady(), false);
    assert.equal(await getContext().markRendererReady(), true);
  }, { argv: [`--hq-update-operation=${journal.operationId}`, `--hq-update-sequence=${journal.sequence}`] }));
  await getContext().dispose();

  useAppProcess(f, 404);
  let imported = false;
  assert.equal((await run(options(f, fakeApp(f.record.appName), async () => { imported = true; }))).state, 'running');
  assert.equal(imported, true);
  assert.equal(getContext().record.installed.buildSequence, f.candidate.manifest.buildSequence);
  await assert.rejects(fs.stat(path.join(f.record.stateRoot, 'scheduled.json')), { code: 'ENOENT' });
  assert.equal(await fs.readFile(path.join(f.record.userData, 'untouched.data'), 'utf8'), 'synthetic profile bytes');
  await getContext().dispose();
});

test('an ordinary start after a rollback runs the restored app, reports it, and has nothing scheduled left', async t => {
  const f = await fixture(t);
  await f.writeRecord();
  useAppProcess(f);
  await run(options(f, fakeApp(f.record.appName), async () => {}));
  await getContext().schedule(f.candidate);
  await getContext().dispose();
  useAppProcess(f, 402);
  assert.equal((await run(options(f, fakeApp(f.record.appName), async () => assert.fail('main imported')))).state, 'handoff');
  f.processes.clear();
  f.setSelf(f.helperIdentity);
  let journal = await f.activate();
  journal = await f.locked(() => f.engine.requestLaunch(f.record, journal, f.self));
  // The new HQ ends before it is healthy.
  f.processes.delete(303);
  journal = await f.engine.read(f.record);
  assert.equal((await f.locked(() => f.engine.recover(f.record, f.self, { operationId: journal.operationId, expectedSequence: journal.sequence }))).state, 'restored');
  for (const pid of [404, 405]) {
    useAppProcess(f, pid);
    assert.equal((await run(options(f, fakeApp(f.record.appName), async () => {}))).state, 'running');
    assert.equal(getContext().recovery.state, 'restored');
    assert.deepEqual(getContext().installed, f.prior);
    await assert.rejects(readJson(path.join(f.record.stateRoot, 'scheduled.json')), { code: 'ENOENT' });
    await getContext().dispose();
  }
});

test('a damaged scheduled update does not stop HQ from starting, and can be cancelled there', async t => {
  const f = await fixture(t);
  await f.writeRecord();
  useAppProcess(f);
  await run(options(f, fakeApp(f.record.appName), async () => {}));
  await getContext().schedule(f.candidate);
  await getContext().dispose();
  const consent = path.join(f.record.stateRoot, 'scheduled.json');
  await fs.unlink(path.join(f.candidate.bundlePath, 'Contents/Resources/app/build-receipt.json'));
  useAppProcess(f, 402);
  let imported = false;
  assert.equal((await run(options(f, fakeApp(f.record.appName), async () => { imported = true; }))).state, 'running');
  assert.equal(imported, true);
  // The installed version runs, nothing was begun, and the acceptance is the person's to cancel.
  assert.deepEqual(getContext().installed, f.prior);
  assert.equal(getContext().notInstalled.code, 'ENOENT');
  assert.deepEqual(getContext().notInstalled.candidate, f.candidate);
  assert.equal((await readJson(consent)).candidate.candidateId, f.candidate.candidateId);
  assert.equal(await f.engine.read(f.record), null);
  assert.equal(f.calls.some(call => call[0] === 'spawnHelper'), false);
  await getContext().cancelScheduled(f.candidate.candidateId);
  await assert.rejects(readJson(consent), { code: 'ENOENT' });
  await getContext().dispose();
  useAppProcess(f, 403);
  assert.equal((await run(options(f, fakeApp(f.record.appName), async () => {}))).state, 'running');
  assert.equal(getContext().notInstalled, null);
  await getContext().dispose();
});

test('a scheduled update whose check cannot run now is installed at a later start', async t => {
  const f = await fixture(t);
  await f.writeRecord();
  useAppProcess(f);
  await run(options(f, fakeApp(f.record.appName), async () => {}));
  await getContext().schedule(f.candidate);
  await getContext().dispose();
  const { verifyBundle } = f.native;
  f.native.verifyBundle = async (bundlePath, expected) => {
    if (bundlePath === f.candidate.bundlePath) throw Object.assign(new Error('no free process'), { code: 'EAGAIN', syscall: 'spawn /usr/bin/codesign' });
    return verifyBundle(bundlePath, expected);
  };
  useAppProcess(f, 402);
  assert.equal((await run(options(f, fakeApp(f.record.appName), async () => {}))).state, 'running');
  assert.equal(getContext().notInstalled.code, 'EAGAIN');
  await getContext().dispose();
  f.native.verifyBundle = verifyBundle;
  useAppProcess(f, 403);
  assert.equal((await run(options(f, fakeApp(f.record.appName), async () => assert.fail('main imported')))).state, 'handoff');
});

test('a sound update that may not be installed beside the ones already kept does not stop HQ from starting', async t => {
  const f = await fixture(t);
  await f.writeRecord();
  let pid = 400;
  const accept = async () => {
    useAppProcess(f, pid += 1);
    await run(options(f, fakeApp(f.record.appName), async () => {}));
    await getContext().schedule(f.candidate);
    await getContext().dispose();
    useAppProcess(f, pid += 1);
  };
  for (let update = 1; update <= 3; update += 1) {
    await accept();
    assert.equal((await run(options(f, fakeApp(f.record.appName), async () => assert.fail('main imported')))).state, 'handoff');
    f.processes.clear();
    f.setSelf(f.helperIdentity);
    await f.locked(async () => f.engine.requestLaunch(f.record, await f.engine.activate(f.record, f.self), f.self));
    f.processes.delete(303);
    const journal = await f.engine.read(f.record);
    await f.locked(() => f.engine.recover(f.record, f.self, { operationId: journal.operationId, expectedSequence: journal.sequence }));
  }
  await accept();
  assert.equal((await run(options(f, fakeApp(f.record.appName), async () => {}))).state, 'running');
  assert.equal(getContext().notInstalled.code, 'retained');
  await getContext().cancelScheduled(f.candidate.candidateId);
  await getContext().dispose();
});

const interruptions = { untouched: null, 'copy begun': 'stage-created', 'partly copied': 'stage-creation-recorded', copied: 'staged', replaced: 'after-retain-prior' };
for (const [stage, stop] of Object.entries(interruptions)) test(`an update damaged after HQ handed it over does not stop HQ from starting while the installed app is in place (${stage})`, async t => {
  let armed = stop !== null;
  const f = await fixture(t, { checkpoint: async name => { if (armed && name === stop) { armed = false; throw new Error('power lost'); } } });
  await f.writeRecord();
  useAppProcess(f);
  await run(options(f, fakeApp(f.record.appName), async () => {}));
  await getContext().schedule(f.candidate);
  await getContext().dispose();
  useAppProcess(f, 402);
  assert.equal((await run(options(f, fakeApp(f.record.appName), async () => assert.fail('main imported')))).state, 'handoff');
  if (stop !== null) {
    f.processes.clear();
    f.setSelf(f.helperIdentity);
    await assert.rejects(f.activate(), /power lost/);
  }
  await fs.unlink(path.join(f.candidate.bundlePath, 'Contents/Resources/app/build-receipt.json'));
  useAppProcess(f, 403);
  const start = run(options(f, fakeApp(f.record.appName), async () => {}));
  if (stage === 'replaced') {
    const before = await f.engine.read(f.record);
    await assert.rejects(start, { code: 'recovery-required' });
    assert.deepEqual(await f.engine.read(f.record), before);
    return;
  }
  assert.equal((await start).state, 'running');
  assert.equal(getContext().recovery.state, 'restored');
  assert.deepEqual(await f.native.verifyBundle(f.record.targetPath, f.prior), f.prior);
  await getContext().dispose();
  useAppProcess(f, 404);
  assert.equal((await run(options(f, fakeApp(f.record.appName), async () => {}))).state, 'running');
  await getContext().dispose();
});

test('an unusable scheduled update never lets an installed app start that fails its own check', async t => {
  const f = await fixture(t);
  await f.writeRecord();
  useAppProcess(f);
  await run(options(f, fakeApp(f.record.appName), async () => {}));
  await getContext().schedule(f.candidate);
  await getContext().dispose();
  for (const bundle of [f.candidate.bundlePath, f.record.targetPath]) await fs.unlink(path.join(bundle, 'Contents/Resources/app/build-receipt.json'));
  useAppProcess(f, 402);
  await assert.rejects(run(options(f, fakeApp(f.record.appName), async () => assert.fail('main imported'))), { code: 'ENOENT' });
  assert.equal(await f.engine.state.session(f.record), null);
});

/** An HQ with an accepted update. `open` starts it as the person would and, when it hands over, runs the helper to its end. */
async function accepted(t, options_ = {}) {
  const f = await fixture(t, options_);
  await f.writeRecord();
  let pid = 400;
  const start = async (importMain = async () => {}) => { useAppProcess(f, pid += 1); return (await run(options(f, fakeApp(f.record.appName), importMain))).state; };
  const helper = async () => {
    f.processes.clear();
    f.setSelf(f.helperIdentity);
    return runHelper({ record: f.record, operationId: (await f.engine.read(f.record)).operationId, adapters: { ...f.adapters, sleep: async () => f.setNow(1000000) } }).then(journal => journal.state, error => error.code);
  };
  await start();
  await getContext().schedule(f.candidate);
  await getContext().dispose();
  return { f, start, helper, async open() { const state = await start(); if (state === 'handoff') return `handoff, ${await helper()}`; await getContext().dispose(); return state; } };
}
const installedStarts = async ({ f, open }) => {
  assert.equal(await open(), 'running');
  assert.deepEqual(await f.native.verifyBundle(f.record.targetPath, f.prior), f.prior);
};

for (const [problem, code] of [['the disk is too full for it', 'space'], ['HQ may not write to its folder', 'permission']]) test(`an update that cannot be put in place because ${problem} is not begun, and HQ opens`, async t => {
  const h = await accepted(t);
  const { checkTarget } = h.f.native;
  h.f.native.checkTarget = async () => { throw Object.assign(new Error('synthetic folder'), { code }); };
  for (let i = 0; i < 2; i += 1) {
    await installedStarts(h);
    assert.equal(getContext().notInstalled.code, code);
    assert.equal(await h.f.engine.read(h.f.record), null);
  }
  h.f.native.checkTarget = checkTarget;
  assert.match(await h.open(), /^handoff/);
});

/** A file system on which some renames fail. */
const refusing = refuse => ({ ...fastFs, rename: async (from, to) => { if (refuse(from, to)) throw Object.assign(new Error('refused'), { code: 'EPERM' }); return fastFs.rename(from, to); } });

test('HQ opens again after its folder refused an update', async t => {
  let target;
  const h = await accepted(t, { fs: refusing(from => from === target) });
  target = h.f.record.targetPath;
  assert.equal(await h.open(), 'handoff, EPERM');
  await installedStarts(h);
  assert.equal(getContext().recovery.state, 'restored');
});

for (const [failure, code] of Object.entries({ 'the new app was refused its place': 'EPERM', 'the disk was full': 'ENOSPC', 'the processes could not be listed': 'recovery-required' })) test(`the installed app is back in its place when ${failure} after it was set aside`, async t => {
  let armed = true, aside = () => false;
  const once = condition => { if (!armed || !condition) return false; armed = false; return true; };
  const io = refusing((from, to) => code === 'EPERM' && to === h?.f.record.targetPath && once(from.endsWith('.stage.app')));
  const { open } = io;
  io.open = async (...args) => { if (code === 'ENOSPC' && once(aside() && String(args[0]).includes('transaction.json') && args[1] !== 'r' && typeof args[1] === 'string')) throw Object.assign(new Error('full'), { code }); return open(...args); };
  let h = null;
  h = await accepted(t, { fs: io });
  const { targetPath } = h.f.record;
  aside = () => !require('node:fs').existsSync(targetPath);
  const { processTable } = h.f.native;
  h.f.native.processTable = async () => once(code === 'recovery-required' && aside()) ? { complete: false } : processTable();
  assert.equal(await h.open(), `handoff, ${code}`);
  assert.equal(armed, false);
  assert.deepEqual(await h.f.native.verifyBundle(targetPath, h.f.prior), h.f.prior);
  await installedStarts(h);
  assert.equal(getContext().recovery.state, 'restored');
});

for (const failing of ['its own check', 'the look at its place']) test(`the installed app is back in its place when ${failing} cannot run after it was set aside`, async t => {
  let target = null;
  let aside = false;
  const io = { ...fastFs, rename: async (from, to) => { await fastFs.rename(from, to); if (from === target) aside = true; } };
  const { lstat } = io;
  io.lstat = async (file, ...rest) => { if (aside && failing === 'the look at its place' && file === target) throw Object.assign(new Error('synthetic lstat'), { code: 'EIO' }); return lstat(file, ...rest); };
  const h = await accepted(t, { fs: io });
  target = h.f.record.targetPath;
  const { verifyBundle } = h.f.native;
  h.f.native.verifyBundle = async (...args) => { if (aside && failing === 'its own check') throw Object.assign(new Error('no free process'), { code: 'EAGAIN' }); return verifyBundle(...args); };
  assert.equal(await h.open(), `handoff, ${failing === 'its own check' ? 'EAGAIN' : 'EIO'}`);
  assert.equal(aside, true);
  assert.deepEqual(await verifyBundle(target, h.f.prior), h.f.prior);
  aside = false;
  h.f.native.verifyBundle = verifyBundle;
  await installedStarts(h);
  assert.equal(getContext().recovery.state, 'restored');
});

test('an update that no longer fits when its copy begins leaves nothing behind', async t => {
  const h = await accepted(t);
  assert.equal(await h.start(), 'handoff');
  const { checkTarget } = h.f.native;
  h.f.native.checkTarget = async (record, bytes) => { if (bytes) throw Object.assign(new Error('full'), { code: 'space' }); return checkTarget(record, bytes); };
  assert.equal(await h.helper(), 'space');
  await assert.rejects(fs.lstat((await h.f.engine.read(h.f.record)).stagePath), { code: 'ENOENT' });
  h.f.native.checkTarget = checkTarget;
  await installedStarts(h);
});

test('HQ opens again when the new copy was damaged after it was complete', async t => {
  let armed = true;
  const h = await accepted(t, { checkpoint: async name => { if (armed && name === 'staged') { armed = false; throw new Error('power lost'); } } });
  assert.equal(await h.start(), 'handoff');
  h.f.processes.clear();
  h.f.setSelf(h.f.helperIdentity);
  await assert.rejects(h.f.activate(), /power lost/);
  await fs.unlink(path.join((await h.f.engine.read(h.f.record)).stagePath, 'Contents/Resources/app/build-receipt.json'));
  await installedStarts(h);
  assert.equal(getContext().recovery.state, 'restored');
});

test('HQ hands an update over once, and opens when it then replaced nothing', async t => {
  const h = await accepted(t);
  assert.equal(await h.start(), 'handoff');
  await installedStarts(h);
  assert.equal(h.f.calls.filter(call => call[0] === 'spawnHelper').length, 1);
  assert.equal(getContext().recovery.state, 'restored');
  // The person can accept it again.
  await h.start();
  await getContext().schedule(h.f.candidate);
  await getContext().dispose();
  assert.equal(await h.start(), 'handoff');
});

test('HQ opens when the helper of an update cannot be started, as often as that happens', async t => {
  const h = await accepted(t);
  const { spawnHelper } = h.f.native;
  h.f.native.spawnHelper = async () => { throw Object.assign(new Error('no free process'), { code: 'EAGAIN', syscall: 'spawn' }); };
  for (let i = 0; i < 4; i += 1) {
    await installedStarts(h);
    await h.start();
    await getContext().schedule(h.f.candidate);
    await getContext().dispose();
  }
  h.f.native.spawnHelper = spawnHelper;
  assert.equal(await h.start(), 'handoff');
});

const altered = {
  'cut off': text => text.slice(0, 40), empty: () => '', 'not an acceptance': () => '{"schemaVersion":1}',
  'without its update': text => JSON.stringify({ ...JSON.parse(text), candidate: { candidateId: 'f'.repeat(64) } }),
  'for another installation': text => JSON.stringify({ ...JSON.parse(text), installationId: '00000000-0000-4000-8000-000000000000' }),
  'for another installed build': text => JSON.stringify({ ...JSON.parse(text), installedId: 'f'.repeat(64) }),
};
for (const [kind, alter] of Object.entries(altered)) test(`HQ opens when the record of the accepted update is ${kind}, and the update can be accepted again`, async t => {
  const h = await accepted(t);
  const consent = path.join(h.f.record.stateRoot, 'scheduled.json');
  await fs.writeFile(consent, alter(await fs.readFile(consent, 'utf8')));
  await installedStarts(h);
  await h.start();
  // A readable one is still the person's to cancel.
  if (kind.startsWith('for')) {
    assert.equal(getContext().notInstalled.code, 'stale-candidate');
    await getContext().cancelScheduled(getContext().notInstalled.candidate.candidateId);
  } else assert.equal(getContext().notInstalled, null);
  await assert.rejects(fs.stat(consent), { code: 'ENOENT' });
  await getContext().schedule(h.f.candidate);
  await getContext().dispose();
  assert.equal(await h.start(), 'handoff');
});

test('an accepted update whose record cannot be read at one start is installed at the next', async t => {
  let failing = false;
  const h = await accepted(t, { fs: { ...fastFs, open: async (file, ...rest) => { if (failing && String(file).endsWith('scheduled.json')) throw Object.assign(new Error('synthetic read'), { code: 'EIO' }); return fastFs.open(file, ...rest); } } });
  const consent = path.join(h.f.record.stateRoot, 'scheduled.json');
  const before = await readJson(consent);
  failing = true;
  await installedStarts(h);
  failing = false;
  assert.deepEqual(await readJson(consent), before);
  assert.equal(await h.start(), 'handoff');
});

test('an update held up by another HQ process waits for the next start, unless HQ had already handed it over', async t => {
  const h = await accepted(t);
  const { processTable } = h.f.native;
  h.f.native.processTable = async () => { const table = await processTable(); return { ...table, processes: [...table.processes, { ...identity(path.join(h.f.record.targetPath, 'Contents/MacOS', h.f.record.appName), 700), ppid: 1 }] }; };
  h.f.native.observe = async () => 'dead';
  const begun = h.start();
  await assert.rejects(begun, { code: 'busy' });
  h.f.native.processTable = processTable;
  assert.equal(await h.start(), 'handoff');
  h.f.native.processTable = async () => { const table = await processTable(); return { ...table, processes: [...table.processes, { ...identity(path.join(h.f.record.targetPath, 'Contents/MacOS', h.f.record.appName), 700), ppid: 1 }] }; };
  assert.equal(await h.helper(), 'busy');
  h.f.native.processTable = processTable;
  assert.equal(await h.start(), 'running');
  assert.equal(getContext().recovery.state, 'restored');
  await getContext().dispose();
});

for (const mismatch of ['prior', 'candidate']) test(`HQ-REV-001 resumed transaction preserves ${mismatch}-mismatched consent and holds`, async t => {
  let armed = false;
  const f = await fixture(t, { checkpoint: async name => { if (armed && name === 'prepared') { armed = false; throw new Error('interrupted consent handoff'); } } });
  await f.writeRecord();
  useAppProcess(f);
  await run(options(f, fakeApp(f.record.appName), async () => {}));
  await getContext().schedule(f.candidate);
  await getContext().dispose();
  useAppProcess(f, 402);
  armed = true;
  await assert.rejects(run(options(f, fakeApp(f.record.appName), async () => assert.fail('main imported'))), /interrupted consent handoff/);
  const filename = path.join(f.record.stateRoot, 'scheduled.json');
  const consent = await readJson(filename);
  if (mismatch === 'prior') consent.installedId = 'f'.repeat(64);
  else consent.candidate.bundlePath = path.join(f.record.stateRoot, 'other-candidate', path.basename(f.record.targetPath));
  await atomicWrite(filename, consent, { fs: fastFs });
  useAppProcess(f, 403);
  await assert.rejects(run(options(f, fakeApp(f.record.appName), async () => assert.fail('main imported'))), { code: 'stale-candidate' });
  assert.deepEqual(await readJson(filename), consent);
  assert.equal(f.calls.some(call => call[0] === 'spawnHelper'), false);
});

test('profile arguments, environment overrides and application identity mismatch stop before import', async t => {
  const f = await fixture(t);
  await f.writeRecord();
  useAppProcess(f);
  for (const extra of [{ argv: ['--user-data-dir=/unrelated'] }, { environment: { HQ_USER_DATA_DIR: '/unrelated' } }]) {
    let imported = false;
    await assert.rejects(run(options(f, fakeApp(f.record.appName), async () => { imported = true; }, extra)), { code: 'invalid' });
    assert.equal(imported, false);
  }
  await assert.rejects(run(options(f, fakeApp('different-name'), async () => assert.fail('main imported'))), { code: 'incompatible' });
});

test('another live lease or a failed singleton cannot import main', async t => {
  const f = await fixture(t);
  await f.writeRecord();
  useAppProcess(f);
  const existing = identity(path.join(f.record.targetPath, 'Contents/MacOS', f.record.appName), 500);
  f.processes.set(existing.pid, { ...existing, ppid: 0 });
  await f.locked(() => f.engine.state.claimSession(f.record, existing));
  await assert.rejects(run(options(f, fakeApp(f.record.appName), async () => assert.fail('main imported'))), { code: 'busy' });
  f.processes.delete(existing.pid);
  const app = fakeApp(f.record.appName);
  app.requestSingleInstanceLock = () => false;
  await assert.rejects(run(options(f, app, async () => assert.fail('main imported'))), error => error.code === 'busy' && error.refusal.guard === 'profile-singleton' && error.refusal.launchBinding === 'absent');
  const original = Object.freeze(Object.assign(new Error('private diagnostic sentinel'), { code: 'busy' }));
  app.requestSingleInstanceLock = () => { throw original; };
  await assert.rejects(run(options(f, app, async () => assert.fail('main imported'))), error => error === original);
  await assert.rejects(fs.stat(path.join(f.record.stateRoot, 'gate')), { code: 'ENOENT' });
});

test('profile-opened is durable before main and joint readiness commits the installed record', async t => {
  const f = await fixture(t, { kind: 'adopt' });
  await f.writeRecord();
  await f.prepare();
  let journal = await f.activate();
  journal = await f.locked(() => f.engine.requestLaunch(f.record, journal, f.self));
  const row = f.processes.get(303);
  f.setSelf({ pid: row.pid, start: row.start, boot: row.boot, executable: row.executable });
  const app = fakeApp(f.record.appName);
  const argv = [`--hq-update-operation=${journal.operationId}`, `--hq-update-sequence=${journal.sequence}`];
  await run(options(f, app, async () => {
    assert.equal((await f.engine.read(f.record)).profileOpened, true);
    assert.equal(getContext().record.compatibilityEpoch, 'unknown');
    assert.equal(await getContext().markMainReady(), false);
    assert.equal((await f.engine.read(f.record)).state, 'awaiting-health');
    assert.equal(await getContext().markRendererReady(), true);
    assert.equal(getContext().record.compatibilityEpoch, f.candidate.manifest.compatibilityEpoch);
    assert.equal((await readJson(recordPath(f.record.targetPath))).installed.buildSequence, 2);
    assert.equal(getContext().recovery, null);
  }, { argv }));
  await getContext().dispose();
});

test('a failed imported main retains the durable profile-opened barrier', async t => {
  const f = await fixture(t, { kind: 'adopt' });
  await f.writeRecord();
  await f.prepare();
  let journal = await f.activate();
  journal = await f.locked(() => f.engine.requestLaunch(f.record, journal, f.self));
  const row = f.processes.get(303);
  f.setSelf({ pid: row.pid, start: row.start, boot: row.boot, executable: row.executable });
  await assert.rejects(run(options(f, fakeApp(f.record.appName), async () => { throw new Error('main failed'); }, { argv: [`--hq-update-operation=${journal.operationId}`, `--hq-update-sequence=${journal.sequence}`] })), /main failed/);
  assert.equal((await f.engine.read(f.record)).profileOpened, true);
  await getContext().dispose();
});

test('later bootstrap replays durable exact health before an existing singleton denies import', async t => {
  let armed = false;
  const f = await fixture(t, { kind: 'adopt', checkpoint: async name => { if (armed && name === 'health-receipt') { armed = false; throw new Error('receipt interruption'); } } });
  await f.writeRecord();
  const { journal, launched } = await f.start();
  armed = true;
  await assert.rejects(f.locked(() => f.engine.acknowledge(f.record, launched, journal.operationId, journal.candidate.candidateId)), /receipt interruption/);
  f.setSelf(identity(path.join(f.record.targetPath, 'Contents/MacOS', f.record.appName), 404));
  const app = fakeApp(f.record.appName);
  app.requestSingleInstanceLock = () => false;
  await assert.rejects(run(options(f, app, async () => assert.fail('duplicate main imported'))), { code: 'busy' });
  assert.equal((await f.engine.read(f.record)).state, 'committed');
  assert.equal((await readJson(recordPath(f.record.targetPath))).compatibilityEpoch, f.candidate.manifest.compatibilityEpoch);
});

test('concurrent will-quit and dispose both await full gate and session release', async t => {
  const f = await fixture(t);
  await f.writeRecord();
  useAppProcess(f);
  const app = fakeApp(f.record.appName);
  await run(options(f, app, async () => {}));
  app.emit('will-quit');
  await getContext().dispose();
  assert.equal(await f.engine.state.session(f.record), null);
  await assert.rejects(fs.stat(path.join(f.record.stateRoot, 'gate')), { code: 'ENOENT' });

  // With a real Electron will-quit event, preventDefault holds quit until gate and session release finish.
  const f2 = await fixture(t);
  await f2.writeRecord();
  useAppProcess(f2, 412);
  const app2 = fakeApp(f2.record.appName);
  let prevented = false;
  let quitDone;
  const quitRequested = new Promise(resolve => { quitDone = resolve; });
  app2.quit = () => { quitDone(); };
  await run(options(f2, app2, async () => {}));
  app2.emit('will-quit', { preventDefault() { prevented = true; } });
  assert.equal(prevented, true);
  await quitRequested;
  assert.equal(await f2.engine.state.session(f2.record), null);
  await assert.rejects(fs.stat(path.join(f2.record.stateRoot, 'gate')), { code: 'ENOENT' });
});
