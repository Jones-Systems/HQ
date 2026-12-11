'use strict';

// Seeded property tests for the process-inventory trust boundary (W11): the host-scan parser, the targeted
// liveness observation behind lease and gate reconciliation, and the closed failure diagnostic.
const test = require('node:test');
const assert = require('node:assert/strict');
const { createNativeAdapter, parseProcessInventory, inventoryFailure, INVENTORY_PATH } = require('../native.cjs');
const { evaluateUnresolvedProcesses } = require('../state.cjs');
const { UpdateError } = require('../contract.cjs');
const { createRandom, createCoverage } = require('./seeded.cjs');

const SEEDS = [0x1d0c5e01, 0x5eed2b02, 0x0badc0de, 0x7e57ab1e, 0x00c0ffee, 0x13579bdf];
const BOOT = '1792612800:000002';
const OTHER_BOOT = '1792526400:000001';
const OBSERVER = 0x7ffffffe;
const PATHS = ['/Applications/HQ.app/Contents/MacOS/HQ', '/usr/sbin/synthetic-daemon', '/System/Library/synthetic-agent', '/Users/synthetic/tool'];
const label = (seed, name) => `seed 0x${seed.toString(16)} ${name}`;

const startOf = random => `${random.int(1792600000, 1792700000)}:${String(random.int(0, 999999)).padStart(6, '0')}`;
function attestation(random) {
  const cdhash = random.hex(40);
  return random.pick([
    { ok: false, valid: false, platform: false, adhoc: false, identifier: null, teamId: null, cdhash: null },
    { ok: true, valid: false, platform: false, adhoc: false, identifier: null, teamId: null, cdhash: null },
    { ok: true, valid: true, platform: true, adhoc: false, identifier: 'com.example.platform-tool', teamId: null, cdhash },
    { ok: true, valid: true, platform: false, adhoc: true, identifier: 'com.example.synthetic-daemon', teamId: null, cdhash },
    { ok: true, valid: true, platform: false, adhoc: false, identifier: 'com.example.synthetic-daemon', teamId: 'EXAMPLE123', cdhash },
  ]);
}
const uidClass = random => ({ effective: random.pick(['root', 'caller', 'other']), real: random.pick(['root', 'caller', 'other']), saved: random.pick(['root', 'caller', 'other']) });
const namedRow = (random, pid, boot = BOOT) => ({ pid, ppid: random.pick([0, 1, pid - 1]), start: startOf(random), boot, executable: random.pick(PATHS) });
const unnamedRow = (random, pid, boot = BOOT) => ({ pid, ppid: random.pick([0, 1, pid - 1]), start: startOf(random), boot, executable: null, pathError: 'ENOENT', uidClass: uidClass(random), csops: attestation(random) });

// ---- Host scan: a well-formed inventory parses exactly; any malformed one holds activation ----

function inventoryDocument(random, { schemaVersion = random.chance(0.8) ? 2 : 1 } = {}) {
  const rows = [];
  let pid = random.int(2, 500);
  for (let count = random.int(1, 10); count > 0; count--) {
    pid += random.int(1, 9);
    rows.push(schemaVersion === 2 && random.chance(0.35) ? unnamedRow(random, pid) : namedRow(random, pid));
  }
  const observer = { pid: OBSERVER, ppid: process.pid, start: startOf(random), boot: BOOT, executable: INVENTORY_PATH };
  return { schemaVersion, complete: true, boot: BOOT, processes: random.shuffle([...rows, observer]) };
}
const rowsOf = document => document.processes.filter(row => row?.pid !== OBSERVER);
const someRow = (random, document) => random.pick(rowsOf(document));
function someUnnamed(random, document) {
  const unnamed = rowsOf(document).filter(row => row.executable === null);
  if (unnamed.length) return random.pick(unnamed);
  const row = unnamedRow(random, 99999);
  document.processes.push(row);
  return row;
}
// Each mutation returns the raw helper output; all of these must hold activation.
const DOCUMENT_MUTATIONS = {
  'truncated JSON': (document, random) => { const text = JSON.stringify(document); return text.slice(0, random.int(1, text.length - 1)); },
  'not JSON': () => 'process inventory unavailable\n',
  'top-level array': document => JSON.stringify([document]),
  'top-level null': () => 'null',
  'unknown schema': document => JSON.stringify({ ...document, schemaVersion: 3 }),
  'schema 1 names an unresolved row': (document, random) => { someUnnamed(random, document); return JSON.stringify({ ...document, schemaVersion: 1 }); },
  'incomplete scan': document => JSON.stringify({ ...document, complete: false }),
  'completeness missing': document => { const { complete, ...rest } = document; return JSON.stringify(rest); },
  'open document field': document => JSON.stringify({ ...document, host: 'private' }),
  'no processes': document => JSON.stringify({ ...document, processes: [] }),
  'processes not a list': document => JSON.stringify({ ...document, processes: {} }),
  'boot malformed': document => JSON.stringify({ ...document, boot: 'yesterday' }),
  'oversized output': document => JSON.stringify(document).padEnd(4 * 1024 * 1024 + 1, ' '),
  'observer missing': document => JSON.stringify({ ...document, processes: rowsOf(document) }),
  'observer parent forged': document => JSON.stringify({ ...document, processes: document.processes.map(row => row.pid === OBSERVER ? { ...row, ppid: 1 } : row) }),
  'observer executable forged': document => JSON.stringify({ ...document, processes: document.processes.map(row => row.pid === OBSERVER ? { ...row, executable: '/usr/bin/true' } : row) }),
  'duplicate PID': (document, random) => { const row = someRow(random, document); document.processes.push({ ...row, start: startOf(random) }); return JSON.stringify(document); },
  'row boot differs': (document, random) => { someRow(random, document).boot = OTHER_BOOT; return JSON.stringify(document); },
  'row start malformed': (document, random) => { someRow(random, document).start = 'start-101'; return JSON.stringify(document); },
  'row null': (document, random) => { const index = document.processes.indexOf(someRow(random, document)); document.processes[index] = null; return JSON.stringify(document); },
  'row is a list': (document, random) => { const index = document.processes.indexOf(someRow(random, document)); document.processes[index] = []; return JSON.stringify(document); },
  'row open field': (document, random) => { someRow(random, document).argv = 'private'; return JSON.stringify(document); },
  'row parent missing': (document, random) => { delete someRow(random, document).ppid; return JSON.stringify(document); },
  'row parent negative': (document, random) => { someRow(random, document).ppid = -1; return JSON.stringify(document); },
  'row PID zero': (document, random) => { someRow(random, document).pid = 0; return JSON.stringify(document); },
  'row executable relative': (document, random) => { const row = someRow(random, document); row.executable = 'HQ.app/Contents/MacOS/HQ'; return JSON.stringify(document); },
  'unresolved path error': (document, random) => { document.schemaVersion = 2; someUnnamed(random, document).pathError = 'EPERM'; return JSON.stringify(document); },
  'unresolved claims without attestation': (document, random) => { document.schemaVersion = 2; someUnnamed(random, document).csops = { ok: false, valid: false, platform: false, adhoc: false, identifier: 'com.example.synthetic-daemon', teamId: null, cdhash: null }; return JSON.stringify(document); },
  'unresolved credential class unknown': (document, random) => { document.schemaVersion = 2; someUnnamed(random, document).uidClass.saved = 'admin'; return JSON.stringify(document); },
  'unresolved code hash malformed': (document, random) => { document.schemaVersion = 2; someUnnamed(random, document).csops = { ok: true, valid: true, platform: false, adhoc: true, identifier: 'com.example.synthetic-daemon', teamId: null, cdhash: 'xyz' }; return JSON.stringify(document); },
};

test('seeded inventory parsing returns every well-formed row exactly and the policy accepts its output', async () => {
  const coverage = createCoverage(['valid:schema-1', 'valid:schema-2-named-only', 'valid:schema-2-unresolved']);
  for (const seed of SEEDS) {
    const random = createRandom(seed);
    for (let round = 0; round < 40; round++) {
      const document = inventoryDocument(random);
      const parsed = parseProcessInventory(JSON.stringify(document), OBSERVER);
      assert.equal(parsed.complete, true);
      assert.equal(parsed.boot, BOOT);
      assert.deepEqual(parsed.processes, rowsOf(document), label(seed, `round ${round}`));
      const unnamed = parsed.processes.filter(row => row.executable === null).length;
      coverage.hit(document.schemaVersion === 1 ? 'valid:schema-1' : unnamed ? 'valid:schema-2-unresolved' : 'valid:schema-2-named-only');
      // Every parsed table is inside the policy's input domain: it decides each unnamed row and never throws.
      const decisions = await evaluateUnresolvedProcesses(parsed.processes, { legacy: false, codeHashes: async () => new Set() });
      assert.equal(decisions.size, unnamed);
    }
  }
  assert.deepEqual(coverage.missing(), []);
});

test('seeded malformed inventories always hold activation with the one typed refusal', () => {
  const failures = [];
  for (const seed of SEEDS) {
    const random = createRandom(seed);
    for (const [name, mutate] of Object.entries(DOCUMENT_MUTATIONS)) {
      const output = mutate(inventoryDocument(random), random);
      try {
        parseProcessInventory(output, OBSERVER);
        failures.push(`${label(seed, name)}: parsed`);
      } catch (error) {
        if (!(error instanceof UpdateError) || error.code !== 'recovery-required' || error.message !== 'Process inventory is incomplete; activation is held.') failures.push(`${label(seed, name)}: ${error?.name}/${error?.code}`);
      }
    }
    // An adapter that cannot name its own observation child cannot exempt any row as the observer.
    assert.throws(() => parseProcessInventory(JSON.stringify(inventoryDocument(random)), undefined), { code: 'recovery-required' });
  }
  assert.deepEqual(failures, []);
});

// ---- Targeted liveness: dead or stale (which let a lease or gate be reclaimed) only on well-formed proof ----

function observation(boot, target) {
  return { schemaVersion: 2, mode: 'pid', boot, observer: { pid: OBSERVER, ppid: process.pid, executable: INVENTORY_PATH }, target };
}
const TARGET_MUTATIONS = {
  'other PID': value => ({ ...value, target: { ...value.target, pid: value.target.pid + 1 } }),
  'observer forged': value => ({ ...value, observer: { ...value.observer, ppid: 1 } }),
  'scan mode': value => ({ ...value, mode: 'scan' }),
  'schema 1': value => ({ ...value, schemaVersion: 1 }),
  'open field': value => ({ ...value, complete: true }),
  'unknown status': value => ({ ...value, target: { ...value.target, status: 'running' } }),
  'target null': value => ({ ...value, target: null }),
  'boot malformed': value => ({ ...value, boot: 'yesterday' }),
  'absent with a row': value => ({ ...value, target: { status: 'absent', pid: value.target.pid, executable: '/usr/bin/true' } }),
  'truncated': value => JSON.stringify(value).slice(0, 20),
};
function livenessCase(random) {
  if (random.chance(0.05)) return { expected: random.pick([{}, { pid: 0 }, { pid: 'x' }, { pid: 0x80000000 }]), oracle: 'unknown', reason: 'invalid-pid' };
  const expected = { pid: random.int(2, 5000), start: startOf(random), boot: BOOT, executable: random.pick(PATHS) };
  const kind = random.weighted([[2, 'absent'], [1, 'zombie'], [3, 'present'], [2, 'unresolved'], [1, 'exec-failed'], [2, 'malformed']]);
  if (kind === 'exec-failed') return { expected, response: Object.assign(new Error('synthetic denial'), { code: 1, stderr: 'HQ inventory failure: stage=kernel errno=1\n' }), oracle: 'unknown', reason: 'exec-failed' };
  const boot = random.chance(0.2) ? OTHER_BOOT : expected.boot;
  const start = random.chance(0.25) ? startOf(random) : expected.start;
  let target;
  if (kind === 'absent' || kind === 'zombie') target = { status: kind, pid: expected.pid };
  else if (kind === 'present') target = { status: 'present', pid: expected.pid, ppid: 1, start, boot, executable: random.chance(0.25) ? random.pick(PATHS) : expected.executable };
  else target = { status: 'unresolved', ...unnamedRow(random, expected.pid, boot), start };
  let value = observation(boot, target);
  if (kind === 'malformed') {
    const name = random.pick(Object.keys(TARGET_MUTATIONS));
    value = TARGET_MUTATIONS[name](value);
    return { expected, response: typeof value === 'string' ? value : JSON.stringify(value), oracle: 'unknown', reason: 'malformed' };
  }
  // The documented order: another boot is stale, an exited PID is dead, another birth is stale, an unnamed
  // same-birth process is live, and the same birth running another executable proves nothing.
  const oracle = boot !== expected.boot ? ['stale', 'boot'] : ['absent', 'zombie'].includes(kind) ? ['dead', kind]
    : start !== expected.start ? ['stale', 'start'] : kind === 'unresolved' ? ['live', 'unresolved']
      : target.executable === expected.executable ? ['live', 'present'] : ['unknown', 'other-executable'];
  return { expected, response: JSON.stringify(value), oracle: oracle[0], reason: oracle[1] };
}

test('seeded liveness observation reports dead or stale only on well-formed exact-PID proof', async () => {
  const coverage = createCoverage(['live:present', 'live:unresolved', 'dead:absent', 'dead:zombie', 'stale:boot', 'stale:start', 'unknown:other-executable', 'unknown:malformed', 'unknown:exec-failed', 'unknown:invalid-pid']);
  const failures = [];
  for (const seed of SEEDS) {
    const random = createRandom(seed);
    for (let round = 0; round < 60; round++) {
      const item = livenessCase(random);
      const calls = [];
      const native = createNativeAdapter({ platform: 'darwin', execFile: (file, args) => {
        calls.push([file, ...args]);
        const pending = item.response instanceof Error ? Promise.reject(item.response) : Promise.resolve({ stdout: item.response });
        pending.child = { pid: OBSERVER };
        return pending;
      } });
      const result = await native.observe(item.expected);
      coverage.hit(`${item.oracle}:${item.reason}`);
      if (result !== item.oracle) failures.push(`${label(seed, `round ${round}`)}: ${item.reason} observed ${result}, expected ${item.oracle}`);
      // Liveness is always one targeted PID query, never a host scan.
      if (item.reason !== 'invalid-pid' && (calls.length !== 1 || calls[0][0] !== INVENTORY_PATH || calls[0][1] !== '--pid' || calls[0][2] !== String(item.expected.pid))) failures.push(`${label(seed, `round ${round}`)}: unexpected native queries ${JSON.stringify(calls)}`);
    }
  }
  assert.deepEqual(failures, []);
  assert.deepEqual(coverage.missing(), []);
});

// ---- Failure diagnostic: closed fields only, whatever the helper printed ----

const STAGES = ['allocation', 'boot', 'enumeration', 'output', 'process-before', 'kernel', 'process-identity', 'zombie-before', 'path-before', 'process-middle', 'zombie-middle', 'path-after', 'process-after', 'zombie-after', 'observer', 'boot-after', 'attestation'];
const RECHECKS = ['not-run', 'same-live', 'reused', 'unavailable'];
const SIGNALS = ['SIGABRT', 'SIGBUS', 'SIGILL', 'SIGINT', 'SIGKILL', 'SIGSEGV', 'SIGTERM', 'SIGTRAP'];
const CLASS_KEYS = ['pid', 'parent', 'system', 'exiting', 'state', 'effectiveUid', 'realUid', 'savedUid'];
function processClass(random, { pid = random.pick(['pid1', 'other']), state = random.pick(['idle', 'run', 'sleep', 'stop', 'zombie', 'other']) } = {}) {
  return [pid, random.pick(['zero', 'nonzero']), random.pick(['yes', 'no']), random.pick(['yes', 'no']), state, ...Array.from({ length: 3 }, () => random.pick(['root', 'caller', 'other']))].join(',');
}
function diagnosticLine(random) {
  const errno = random.int(0, 4095);
  const shape = random.pick(['plain', 'recheck', 'path']);
  if (shape === 'plain') { const stage = random.pick(STAGES); return { text: `HQ inventory failure: stage=${stage} errno=${errno}`, stage, errno, recheck: 'unavailable', shape }; }
  if (shape === 'recheck') { const stage = random.pick(STAGES); const recheck = random.pick(RECHECKS); return { text: `HQ inventory failure: stage=${stage} errno=${errno} recheck=${recheck}`, stage, errno, recheck, shape }; }
  const stage = random.pick(['path-before', 'path-after']);
  const recheck = random.pick(['not-run', 'same-live', 'reused', 'unavailable']);
  const pidClass = random.pick(['pid1', 'other']);
  const before = processClass(random, { pid: pidClass });
  const recheckClass = recheck === 'same-live' ? processClass(random, { pid: pidClass, state: random.pick(['idle', 'run', 'sleep', 'stop', 'other']) }) : recheck === 'not-run' ? 'not-run' : 'unknown';
  return { text: `HQ inventory failure: stage=${stage} errno=${errno} recheck=${recheck} path-result=${random.pick(['zero', 'negative', 'invalid-positive'])} before=${before} recheck-class=${recheckClass}`, stage, errno, recheck, shape };
}
const TEXT_MUTATIONS = [
  text => `${text} PRIVATE`, text => `PRIVATE ${text}`, text => text.replace('stage=', 'stage=PRIVATE-'), text => text.replace(/errno=\d+/, 'errno=99999'),
  text => text.replace('recheck-class=not-run', 'recheck-class=PRIVATE'), text => text.replace(',zombie,', ',PRIVATE,'), text => `${text}\n/Users/PRIVATE/path`,
  text => text.slice(0, -3), text => text.toUpperCase(), text => text.replace(/^HQ/, 'XQ'),
];
test('seeded inventory failure diagnostics stay closed and never echo native output', () => {
  const coverage = createCoverage(['parsed:plain', 'parsed:recheck', 'parsed:path', 'mutated:unavailable', 'exit:numeric', 'exit:withheld', 'signal:named', 'signal:withheld']);
  const failures = [];
  for (const seed of SEEDS) {
    const random = createRandom(seed);
    for (let round = 0; round < 80; round++) {
      const line = diagnosticLine(random);
      const mutated = random.chance(0.4);
      const code = random.pick([2, 255, 256, -1, 'PRIVATE_CODE', undefined]);
      const signal = random.pick([...SIGNALS, 'SIGPRIVATE', null]);
      const stderr = `${mutated ? random.pick(TEXT_MUTATIONS)(line.text) : line.text}${random.chance(0.5) ? '\n' : ''}`;
      const cause = Object.assign(new Error('PRIVATE command line'), { stderr, stdout: 'PRIVATE process data', code, signal, errno: random.pick([-2, 13, -99999, undefined]) });
      let result;
      try { result = inventoryFailure(cause); } catch (error) { failures.push(`${label(seed, `round ${round}`)}: threw ${error.name}`); continue; }
      const where = label(seed, `round ${round}`);
      const keys = Object.keys(result).sort().join(',');
      if (!['errno,exitCode,recheck,signal,stage', 'before,errno,exitCode,pathResult,recheck,recheckClass,signal,stage'].includes(keys)) failures.push(`${where}: open keys ${keys}`);
      if (![...STAGES, 'unavailable'].includes(result.stage) || ![...RECHECKS, 'unavailable'].includes(result.recheck)) failures.push(`${where}: open stage or recheck`);
      if (!(result.errno === null || (Number.isInteger(result.errno) && result.errno >= 0 && result.errno <= 4095))) failures.push(`${where}: errno ${result.errno}`);
      if (!(result.exitCode === null || (Number.isInteger(result.exitCode) && result.exitCode >= 0 && result.exitCode <= 255))) failures.push(`${where}: exit ${result.exitCode}`);
      if (!(result.signal === null || SIGNALS.includes(result.signal))) failures.push(`${where}: signal ${result.signal}`);
      for (const value of [result.before, result.recheckClass]) if (value !== undefined && typeof value === 'object' && Object.keys(value).sort().join(',') !== [...CLASS_KEYS].sort().join(',')) failures.push(`${where}: open process class`);
      if (result.recheckClass !== undefined && typeof result.recheckClass === 'string' && !['not-run', 'unknown'].includes(result.recheckClass)) failures.push(`${where}: open recheck class`);
      if (JSON.stringify(result).includes('PRIVATE')) failures.push(`${where}: native output echoed`);
      if (!mutated) {
        // The parser is not vacuous: an exact helper line keeps its stage, errno and recheck.
        if (result.stage !== line.stage || result.errno !== line.errno || result.recheck !== line.recheck || (line.shape === 'path') !== ('pathResult' in result)) failures.push(`${where}: exact ${line.shape} line parsed as ${JSON.stringify(result)}`);
        else coverage.hit(`parsed:${line.shape}`);
      } else if (result.stage === 'unavailable') coverage.hit('mutated:unavailable');
      if (result.stage === 'unavailable' && ('pathResult' in result || result.recheck !== 'unavailable')) failures.push(`${where}: unavailable stage carries recheck evidence`);
      coverage.hit(result.exitCode === null ? 'exit:withheld' : 'exit:numeric');
      coverage.hit(result.signal === null ? 'signal:withheld' : 'signal:named');
    }
  }
  assert.deepEqual(failures.slice(0, 10), []);
  assert.deepEqual(coverage.missing(), []);
});
