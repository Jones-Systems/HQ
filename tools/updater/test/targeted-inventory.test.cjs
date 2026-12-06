'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { createNativeAdapter, parseProcessInventory, parseTargetedProcess, INVENTORY_PATH } = require('../native.cjs');
const { fixture } = require('./fixtures.cjs');

const boot = '1792612800:000002';
const observerPid = 0x7ffffffe;
const observer = () => ({ pid: observerPid, ppid: process.pid, executable: INVENTORY_PATH });
const resolved = (overrides = {}) => ({ pid: 101, ppid: 1, start: '1792663200:000001', boot, executable: '/Applications/HQ Updater Test.app/Contents/MacOS/HQ Updater Test', ...overrides });
function unresolved(overrides = {}, csops = {}) {
  return { pid: 404, ppid: 1, start: '1792663300:000001', boot, executable: null, pathError: 'ENOENT',
    uidClass: { effective: 'root', real: 'root', saved: 'root' },
    csops: { ok: true, valid: true, platform: false, adhoc: true, identifier: 'org.jones-systems.hq.updater-test.sleeper', teamId: null, cdhash: 'a'.repeat(40), ...csops },
    ...overrides };
}
const observation = (target, overrides = {}) => ({ schemaVersion: 2, mode: 'pid', boot, observer: observer(), target, ...overrides });
const parse = (value, pid) => parseTargetedProcess(JSON.stringify(value), observerPid, pid);

function adapter(respond) {
  const calls = [];
  const execFile = (file, args) => {
    calls.push([file, args]);
    const pending = (async () => {
      assert.equal(file, INVENTORY_PATH);
      const value = respond(args);
      if (value instanceof Error) throw value;
      return { stdout: typeof value === 'string' ? value : JSON.stringify(value) };
    })();
    pending.child = { pid: observerPid };
    return pending;
  };
  return { calls, native: createNativeAdapter({ platform: 'darwin', execFile }) };
}

test('targeted observation accepts only the closed absent, zombie, present and unresolved shapes for the exact PID', () => {
  assert.deepEqual(parse(observation({ status: 'absent', pid: 101 }), 101), { boot, target: { status: 'absent', pid: 101, boot } });
  assert.deepEqual(parse(observation({ status: 'zombie', pid: 101 }), 101), { boot, target: { status: 'zombie', pid: 101, boot } });
  assert.deepEqual(parse(observation({ status: 'present', ...resolved() }), 101).target, { status: 'present', ...resolved() });
  const row = unresolved();
  const parsed = parse(observation({ status: 'unresolved', ...row }), 404).target;
  assert.equal(parsed.status, 'unresolved');
  assert.equal(parsed.executable, null);
  assert.equal(parsed.pathError, 'ENOENT');
  assert.deepEqual(parsed.uidClass, row.uidClass);
  assert.deepEqual(parsed.csops, row.csops);
});

test('targeted observation rejects forged observers, other PIDs, scan-shaped output and open or inconsistent records', () => {
  const scan = { schemaVersion: 2, complete: true, boot, processes: [{ ...resolved() }, { ...observer(), start: '1792663201:000002', boot }] };
  const rejected = [
    [scan, 101],
    [{ ...scan, schemaVersion: 1 }, 101],
    [observation({ status: 'present', ...resolved() }, { schemaVersion: 1 }), 101],
    [observation({ status: 'present', ...resolved() }, { mode: 'scan' }), 101],
    [observation({ status: 'present', ...resolved() }, { complete: true }), 101],
    [observation({ status: 'present', ...resolved() }, { observer: { ...observer(), pid: observerPid - 1 } }), 101],
    [observation({ status: 'present', ...resolved() }, { observer: { ...observer(), ppid: 1 } }), 101],
    [observation({ status: 'present', ...resolved() }, { observer: { ...observer(), executable: '/usr/bin/other' } }), 101],
    [observation({ status: 'present', ...resolved() }, { observer: { ...observer(), start: '1792663201:000002' } }), 101],
    [observation({ status: 'present', ...resolved() }, { boot: '1792612801:000002' }), 101],
    [observation({ status: 'present', ...resolved() }), 102],
    [observation({ status: 'absent', pid: 101 }), 102],
    [observation({ status: 'absent', pid: 101, boot }), 101],
    [observation({ status: 'zombie', pid: 101, start: '1792663200:000001' }), 101],
    [observation({ status: 'dead', pid: 101 }), 101],
    [observation({ status: 'present', ...resolved(), argv: 'not collected' }), 101],
    [observation({ status: 'present', ...resolved(), executable: null }), 101],
    [observation({ status: 'present', ...unresolved() }), 404],
    [observation({ status: 'unresolved', ...resolved() }), 101],
    [observation({ status: 'unresolved', ...unresolved({ pathError: 'EPERM' }) }), 404],
    [observation({ status: 'unresolved', ...unresolved({ uidClass: { effective: '0', real: 'root', saved: 'root' } }) }), 404],
    [observation({ status: 'unresolved', ...unresolved({}, { cdhash: 'A'.repeat(40) }) }), 404],
    [observation({ status: 'unresolved', ...unresolved({}, { identifier: null }) }), 404],
    [observation({ status: 'unresolved', ...unresolved({}, { ok: false }) }), 404],
    [observation({ status: 'unresolved', ...unresolved({}, { valid: false }) }), 404],
    [observation({ status: 'unresolved', ...unresolved({}, { identifier: 'bad\nidentity' }) }), 404],
    [observation({ status: 'unresolved', ...unresolved({ boot: '1792612801:000002' }) }), 404],
    [observation({ status: 'unresolved', ...unresolved({ start: 'not a start' }) }), 404],
    [observation(null), 101],
    [observation([]), 101],
  ];
  for (const [value, pid] of rejected) assert.throws(() => parse(value, pid), { code: 'recovery-required' }, JSON.stringify(value));
  for (const pid of [0, -1, 0x80000000, 1.5, '101']) assert.throws(() => parse(observation({ status: 'absent', pid }), pid), { code: 'recovery-required' });
  assert.throws(() => parseTargetedProcess(' '.repeat(64 * 1024 + 1), observerPid, 101), { code: 'recovery-required' });
  assert.throws(() => parseTargetedProcess('{"schemaVersion":2', observerPid, 101), { code: 'recovery-required' });
  // An unavailable attestation is closed but carries no signing claims.
  const unavailable = { ok: false, valid: false, platform: false, adhoc: false, identifier: null, teamId: null, cdhash: null };
  assert.equal(parse(observation({ status: 'unresolved', ...unresolved({}, unavailable) }), 404).target.csops.ok, false);
});

test('host scan schema 2 names unlinked live executables explicitly while schema 1 and the observer stay strict', () => {
  const rows = [resolved(), unresolved(), { ...observer(), start: '1792663201:000002', boot }];
  const table = parseProcessInventory(JSON.stringify({ schemaVersion: 2, complete: true, boot, processes: rows }), observerPid);
  assert.deepEqual(table.processes.map(row => [row.pid, row.executable]), [[101, resolved().executable], [404, null]]);
  assert.deepEqual(table.processes[1].csops, unresolved().csops);
  assert.throws(() => parseProcessInventory(JSON.stringify({ schemaVersion: 1, complete: true, boot, processes: rows }), observerPid), { code: 'recovery-required' });
  const unnamedObserver = [resolved(), { ...unresolved({ pid: observerPid, ppid: process.pid }) }];
  assert.throws(() => parseProcessInventory(JSON.stringify({ schemaVersion: 2, complete: true, boot, processes: unnamedObserver }), observerPid), { code: 'recovery-required' });
  for (const bad of [unresolved({ pathError: 'ESRCH' }), unresolved({ executable: '' }), unresolved({ extra: true }), unresolved({ pid: 101 })]) {
    const value = { schemaVersion: 2, complete: true, boot, processes: [resolved(), bad, { ...observer(), start: '1792663201:000002', boot }] };
    assert.throws(() => parseProcessInventory(JSON.stringify(value), observerPid), { code: 'recovery-required' });
  }
  const v1 = { schemaVersion: 1, complete: true, boot, processes: [resolved(), { ...observer(), start: '1792663201:000002', boot }] };
  assert.equal(parseProcessInventory(JSON.stringify(v1), observerPid).processes.length, 1);
});

test('identity observes only its exact PID and requires a named live executable', async () => {
  const { native, calls } = adapter(() => observation({ status: 'present', ...resolved({ pid: process.pid }) }));
  const self = await native.identity();
  assert.deepEqual(self, { pid: process.pid, start: resolved().start, boot, executable: resolved().executable });
  assert.deepEqual(calls, [[INVENTORY_PATH, ['--pid', String(process.pid)]]]);
  for (const target of [{ status: 'absent', pid: 101 }, { status: 'zombie', pid: 101 }, { status: 'unresolved', ...unresolved({ pid: 101 }) }]) {
    const { native: other } = adapter(() => observation(target));
    await assert.rejects(other.identity(101), { code: 'recovery-required', message: /Process identity is unavailable/ });
  }
  const { native: failing } = adapter(() => Object.assign(new Error('private'), { code: 2, stderr: 'HQ inventory failure: stage=observer errno=0 recheck=not-run\n' }));
  await assert.rejects(failing.identity(101), error => error.code === 'recovery-required' && error.inventoryFailure?.stage === 'observer');
  await assert.rejects(adapter(() => observation({ status: 'absent', pid: 0 })).native.identity(0), { code: 'invalid' });
});

test('targeted liveness maps dead, stale, live, live-unresolved and changed-executable observations', async () => {
  const expected = resolved();
  const cases = [
    [observation({ status: 'absent', pid: 101 }), 'dead'],
    [observation({ status: 'zombie', pid: 101 }), 'dead'],
    [observation({ status: 'absent', pid: 101 }, { boot: '1792612900:000002' }), 'stale'],
    [observation({ status: 'present', ...resolved({ boot: '1792612900:000002' }) }, { boot: '1792612900:000002' }), 'stale'],
    [observation({ status: 'present', ...resolved({ start: '1792663299:000001' }) }), 'stale'],
    [observation({ status: 'unresolved', ...unresolved({ pid: 101, start: '1792663299:000001' }) }), 'stale'],
    [observation({ status: 'present', ...resolved() }), 'live'],
    [observation({ status: 'unresolved', ...unresolved({ pid: 101, start: expected.start }) }), 'live'],
    [observation({ status: 'present', ...resolved({ executable: '/usr/bin/other' }) }), 'unknown'],
    ['incomplete output\n', 'unknown'],
    [Object.assign(new Error('private'), { code: 2, stderr: 'HQ inventory failure: stage=attestation errno=1 recheck=same-live\n' }), 'unknown'],
  ];
  for (const [response, result] of cases) {
    const { native, calls } = adapter(() => response);
    assert.equal(await native.observe(expected), result, JSON.stringify(response));
    assert.deepEqual(calls, [[INVENTORY_PATH, ['--pid', '101']]]);
  }
  for (const value of [null, {}, { pid: 0 }, { pid: -1 }, { pid: 0x80000000 }, { pid: '101' }, { pid: 1.5 }]) {
    const { native, calls } = adapter(() => assert.fail('an invalid identity is never observed'));
    assert.equal(await native.observe(value), 'unknown');
    assert.equal(calls.length, 0);
  }
});

// Activation still scans the host to exclude writers; only launch registration must stay targeted.
async function launching(f) {
  await f.prepare();
  let journal = await f.activate();
  journal = await f.locked(() => f.engine.requestLaunch(f.record, journal, f.self));
  const launched = f.processes.get(303);
  return { journal, identity: { pid: launched.pid, start: launched.start, boot: launched.boot, executable: launched.executable } };
}
const register = (f, { journal, identity }) => f.locked(() => f.engine.registerLaunch(f.record, identity, journal.operationId, journal.sequence));

test('registerLaunch binds the launched PID with one targeted observation and never a host scan', async t => {
  const f = await fixture(t);
  const pending = await launching(f);
  const queried = [];
  f.native.processInfo = async pid => {
    queried.push(pid);
    const row = f.processes.get(pid);
    return row ? { status: 'present', ...row } : { status: 'absent', pid, boot: 'synthetic-boot' };
  };
  f.native.processTable = async () => assert.fail('registerLaunch must not scan every process');
  const journal = await register(f, pending);
  assert.deepEqual(queried, [303]);
  assert.deepEqual(journal.launch, pending.identity);
  assert.equal(journal.profileOpened, true);
});

test('registerLaunch holds a launched PID that is absent, unresolved, reused or parented elsewhere', async t => {
  const variants = [
    row => ({ status: 'absent', pid: row.pid, boot: row.boot }),
    row => ({ status: 'zombie', pid: row.pid, boot: row.boot }),
    row => ({ status: 'unresolved', ...row, executable: null }),
    row => ({ status: 'present', ...row, start: 'reused start' }),
    row => ({ status: 'present', ...row, ppid: 1 }),
    () => { throw Object.assign(new Error('Targeted process observation is incomplete; activation is held.'), { code: 'recovery-required' }); },
  ];
  for (const variant of variants) {
    const f = await fixture(t);
    const pending = await launching(f);
    f.native.processInfo = async pid => variant(f.processes.get(pid));
    f.native.processTable = async () => assert.fail('registerLaunch must not scan every process');
    await assert.rejects(register(f, pending), { code: 'recovery-required' });
    const after = await f.engine.read(f.record);
    assert.equal(after.launch, null);
    assert.equal(after.profileOpened, false);
  }
});

test('registerLaunch keeps the complete host-scan fallback for adapters without targeted observation', async t => {
  const f = await fixture(t);
  assert.equal(f.native.processInfo, undefined);
  const { journal } = await f.start();
  assert.equal(journal.profileOpened, true);
  const g = await fixture(t);
  const pending = await launching(g);
  const scan = g.native.processTable;
  g.native.processTable = async () => ({ ...await scan(), complete: false });
  await assert.rejects(register(g, pending), { code: 'recovery-required' });
  assert.equal((await g.engine.read(g.record)).profileOpened, false);
});
