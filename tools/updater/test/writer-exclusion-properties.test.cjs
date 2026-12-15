'use strict';

// Seeded property tests for unresolved-process classification and writer exclusion (W11). Every case is
// generated from a fixed seed, so a failure names the seed and round that replays it exactly.
const test = require('node:test');
const assert = require('node:assert/strict');
const fsSync = require('node:fs');
const fs = require('node:fs/promises');
const path = require('node:path');
const crypto = require('node:crypto');
const { evaluateUnresolvedProcesses } = require('../state.cjs');
const { UpdateError, inside, sameProcess, transactionPaths } = require('../contract.cjs');
const { fixture, identity } = require('./fixtures.cjs');
const { createRandom, createCoverage } = require('./seeded.cjs');

const SEEDS = [0x1d0c5e01, 0x5eed2b02, 0x0badc0de, 0x7e57ab1e, 0x00c0ffee, 0x13579bdf];
const POLICY_ROUNDS = 120;
const EXCLUSION_ROUNDS = 36;
const BOOT = 'synthetic-boot';
const SLOTS = ['effective', 'real', 'saved'];
const UID_CLASSES = ['root', 'caller', 'other'];
const CS_CLASSES = ['unavailable', 'unsigned', 'invalid', 'platform', 'adhoc', 'unattributed', 'certificate'];
// Synthetic signing claims only; none names a real program. The last three only look like HQ's namespace.
const FOREIGN_IDS = ['com.example.synthetic-daemon', 'com.example.provisioner', 'org.jones-systems.hqx', 'com.example.org.jones-systems.hq', 'org.jones-systems'];
const HQ_IDS = ['org.jones-systems.hq', 'org.jones-systems.hq.local', 'org.jones-systems.hq.local.process-inventory', 'org.jones-systems.hq.updater-test', 'org.jones-systems.hq.updater-test.sleeper'];
const EXTRA_BUNDLE = 'com.example.fixture-product';
const TEAMS = ['EXAMPLE123', 'EXAMPLE456'];

// ---- Reference model of the documented unresolved-process policy (state.cjs, evaluateUnresolvedProcesses) ----

function referenceClass(csops) {
  if (csops.ok !== true) return 'unavailable';
  if (csops.valid !== true) return csops.cdhash === null ? 'unsigned' : 'invalid';
  if (csops.platform) return 'platform';
  if (csops.adhoc) return 'adhoc';
  return csops.identifier !== null && csops.teamId !== null ? 'certificate' : 'unattributed';
}
function referenceHqIdentity(identifier, bundleIds) {
  if (typeof identifier !== 'string') return false;
  return ['org.jones-systems.hq', ...bundleIds].some(owner => identifier === owner || identifier.startsWith(`${owner}.`));
}
function uidShape(uidClass) {
  const roots = SLOTS.filter(slot => uidClass[slot] === 'root').length;
  return roots === 3 ? 'all-root' : roots === 0 ? 'no-root' : 'partial-root';
}
// Owned hashes are a Set, or null when the owned-code inventory is unavailable.
function referencePolicy({ rows, seeds, references, bundleIds, legacy, hashes }) {
  const parentOf = new Map(rows.map(row => [row.pid, row.ppid]));
  const ancestors = row => {
    const seen = new Set([row.pid]);
    const chain = [];
    for (let pid = row.ppid; pid > 0 && !seen.has(pid); pid = parentOf.get(pid) ?? 0) { chain.push(pid); seen.add(pid); }
    return chain;
  };
  const facts = new Map();
  for (const row of rows.filter(item => item.executable === null)) {
    const csClass = referenceClass(row.csops);
    const allRoot = uidShape(row.uidClass) === 'all-root';
    const privileged = ['adhoc', 'unsigned'].includes(csClass) && allRoot;
    const eligible = csClass === 'certificate' || privileged;
    const reference = references.find(item => ['pid', 'start', 'boot'].every(key => item.identity[key] === row[key]));
    facts.set(row.pid, {
      csClass, allRoot, privileged, eligible,
      reference: reference?.basis ?? null,
      hqIdentity: row.csops.ok === true && referenceHqIdentity(row.csops.identifier, bundleIds),
      owned: eligible && hashes instanceof Set && hashes.has(row.csops.cdhash),
    });
  }
  const writerRoot = pid => seeds.has(pid) || Boolean(facts.get(pid) && (facts.get(pid).reference || facts.get(pid).hqIdentity || facts.get(pid).owned));
  const expected = new Map();
  for (const row of rows.filter(item => item.executable === null)) {
    const fact = facts.get(row.pid);
    const lineage = ancestors(row).some(writerRoot);
    let decision;
    let bases;
    if (fact.reference) [decision, bases] = ['block', [fact.reference]];
    else if (fact.hqIdentity) [decision, bases] = ['block', ['signing-identity']];
    // Lineage to a block found in the same scan, or this row's own owned code, blocks; which is reported depends on scan order.
    else if (lineage || fact.owned) [decision, bases] = ['block', [...(lineage ? ['lineage'] : []), ...(fact.owned ? ['code-hash'] : [])]];
    else if (fact.csClass === 'platform') [decision, bases] = ['clear', ['platform']];
    else if (!fact.eligible) [decision, bases] = ['hold', ['attestation']];
    else if (!(hashes instanceof Set)) [decision, bases] = ['hold', ['code-hash-unavailable']];
    else if (legacy) [decision, bases] = ['hold', ['legacy']];
    else [decision, bases] = ['clear', [fact.privileged ? 'privileged-foreign' : 'third-party']];
    expected.set(row.pid, { ...fact, lineage, decision, bases, writer: Boolean(fact.reference || fact.hqIdentity || fact.owned || lineage) });
  }
  return expected;
}

// ---- Generators ----

function attestation(random, csClass, { identifier, cdhash }) {
  const none = { ok: true, valid: true, platform: false, adhoc: false, identifier, teamId: null, cdhash };
  switch (csClass) {
    case 'unavailable': return { ok: false, valid: false, platform: false, adhoc: false, identifier: null, teamId: null, cdhash: null };
    case 'unsigned': return { ...none, valid: false, identifier: random.chance(0.2) ? identifier : null, cdhash: null };
    case 'invalid': return { ...none, valid: false, identifier: random.chance(0.7) ? identifier : null, teamId: random.chance(0.3) ? random.pick(TEAMS) : null };
    case 'platform': return { ...none, platform: true, teamId: random.chance(0.1) ? random.pick(TEAMS) : null };
    case 'adhoc': return { ...none, adhoc: true };
    case 'unattributed': return none;
    case 'certificate': return { ...none, teamId: random.pick(TEAMS) };
    default: throw new Error(`Unknown class ${csClass}`);
  }
}
function uidClassOf(random) {
  const shape = random.weighted([[3, 'all-root'], [2, 'caller'], [3, 'mixed']]);
  if (shape === 'all-root') return { effective: 'root', real: 'root', saved: 'root' };
  if (shape === 'caller') return { effective: 'caller', real: 'caller', saved: 'caller' };
  return Object.fromEntries(SLOTS.map(slot => [slot, random.pick(UID_CLASSES)]));
}
// A quiet row is foreign, unowned and of a class the policy may clear, so clearance paths get steady coverage too.
function unresolvedRow(random, pid, ppid, { ownedHashes, bundleIds, coverage, quiet = false }) {
  const csClass = random.pick(quiet ? ['platform', 'certificate', 'adhoc', 'unsigned'] : CS_CLASSES);
  const idKind = quiet ? 'foreign' : random.weighted([[6, 'foreign'], [2, 'hq'], [bundleIds.length ? 1 : 0, 'bundle-extension']]);
  const identifier = idKind === 'hq' ? random.pick(HQ_IDS) : idKind === 'bundle-extension' ? `${EXTRA_BUNDLE}.helper` : random.pick(FOREIGN_IDS);
  const cdhash = !quiet && random.chance(0.2) ? random.pick(ownedHashes) : random.hex(40);
  const row = { pid, ppid, start: `start-${pid}`, boot: BOOT, executable: null, pathError: 'ENOENT', uidClass: uidClassOf(random), csops: attestation(random, csClass, { identifier, cdhash }) };
  if (['org.jones-systems.hqx', 'com.example.org.jones-systems.hq', 'org.jones-systems'].includes(row.csops.identifier)) coverage?.hit('policy:lookalike-identifier');
  if (idKind === 'bundle-extension' && row.csops.identifier) coverage?.hit('policy:bundle-extension-identifier');
  if (csClass === 'unsigned' && row.csops.identifier) coverage?.hit('policy:unsigned-with-identifier');
  return row;
}
function closeCycle(random, rows, coverage) {
  if (rows.length < 2 || !random.chance(0.15)) return;
  const [a, b] = [random.pick(rows), random.pick(rows)];
  a.ppid = b.pid;
  b.ppid = a.pid;
  coverage?.hit('policy:parent-cycle');
}
function policyScenario(random, coverage) {
  const rows = [];
  const seeds = new Set();
  const bundleIds = random.chance(0.5) ? [EXTRA_BUNDLE] : [];
  const ownedHashes = [random.hex(40), random.hex(40)];
  let pid = random.int(100, 400);
  for (let index = random.int(1, 16); index > 0; index--) {
    pid += random.int(1, 7);
    const ppid = rows.length && random.chance(0.5) ? random.pick(rows).pid : random.pick([0, 1, 1, 9999]);
    const kind = random.weighted([[2, 'hq-named'], [2, 'foreign-named'], [10, 'unresolved']]);
    if (kind === 'unresolved') rows.push(unresolvedRow(random, pid, ppid, { ownedHashes, bundleIds, coverage }));
    else {
      rows.push({ pid, ppid, start: `start-${pid}`, boot: BOOT, executable: kind === 'hq-named' ? '/Applications/HQ.app/Contents/MacOS/HQ' : random.pick(['/usr/sbin/synthetic-daemon', '/Applications/HQ.app.lookalike/Contents/MacOS/HQ']) });
      if (kind === 'hq-named') seeds.add(pid);
    }
  }
  closeCycle(random, rows, coverage);
  const references = [];
  for (const row of rows.filter(item => item.executable === null)) {
    if (random.chance(0.12)) references.push({ basis: random.pick(['session', 'journal']), identity: { pid: row.pid, start: row.start, boot: row.boot, executable: '/Applications/HQ.app/Contents/MacOS/HQ' } });
    // A reused PID with another birth is never the referenced process.
    else if (random.chance(0.08)) { references.push({ basis: 'session', identity: { pid: row.pid, start: `reused-${row.pid}`, boot: row.boot, executable: '/x' } }); coverage?.hit('policy:reused-pid-reference'); }
  }
  const hashMode = random.weighted([[6, 'set'], [1, 'throws'], [1, 'absent'], [1, 'non-set']]);
  coverage?.hit(`policy:hash-${hashMode}`);
  const codeHashes = { set: async () => new Set(ownedHashes), throws: async () => { throw new Error('unreadable owned tree'); }, absent: null, 'non-set': async () => [...ownedHashes] }[hashMode];
  return {
    rows, seeds, references, bundleIds, legacy: random.chance(0.3), hashes: hashMode === 'set' ? new Set(ownedHashes) : null,
    options() { return { seeds: new Set(seeds), references: references.map(item => ({ ...item })), bundleIds: [...bundleIds], legacy: this.legacy, codeHashes }; },
  };
}

// ---- Property checker: returns violations, so it can also prove it catches planted policy faults ----

const DECISION_KEYS = ['basis', 'csClass', 'decision', 'errno', 'uidClass'];
async function checkPolicy(evaluate, scenario, label) {
  const violations = [];
  const fail = message => violations.push(`${label}: ${message}`);
  let decisions;
  try { decisions = await evaluate(scenario.rows.map(row => structuredClone(row)), scenario.options()); } catch (error) {
    fail(`valid table was refused (${error?.name}:${error?.code})`);
    return { violations, decisions: new Map() };
  }
  const expected = referencePolicy(scenario);
  for (const row of scenario.rows) {
    const actual = decisions.get(row.pid);
    if (row.executable !== null) { if (actual) fail(`named row ${row.pid} received an unresolved decision`); continue; }
    const want = expected.get(row.pid);
    if (!actual) { fail(`unresolved row ${row.pid} has no decision`); continue; }
    if (!Object.isFrozen(actual) || JSON.stringify(Object.keys(actual).sort()) !== JSON.stringify(DECISION_KEYS)) fail(`row ${row.pid} decision is not a closed frozen record`);
    if (actual.errno !== 2 || actual.csClass !== want.csClass || JSON.stringify(actual.uidClass) !== JSON.stringify(row.uidClass)) fail(`row ${row.pid} reports ${actual.csClass}/${JSON.stringify(actual.uidClass)}, expected ${want.csClass}/${JSON.stringify(row.uidClass)}`);
    if (actual.decision !== want.decision || !want.bases.includes(actual.basis)) fail(`row ${row.pid} decided ${actual.decision}:${actual.basis}, expected ${want.decision}:${want.bases.join('|')}`);
    // Fail-closed invariants, stated directly so a violation names the broken guarantee.
    if (want.writer && actual.decision !== 'block') fail(`HQ writer ${row.pid} (${want.csClass}) was not blocked`);
    if (['unavailable', 'invalid', 'unattributed'].includes(want.csClass) && actual.decision === 'clear') fail(`unknown attestation ${row.pid} (${want.csClass}) was cleared`);
    if (['adhoc', 'unsigned'].includes(want.csClass) && !want.allRoot && actual.decision === 'clear') fail(`non-root ${want.csClass} row ${row.pid} was cleared`);
    if (want.csClass !== 'platform' && actual.decision === 'clear' && (scenario.legacy || !(scenario.hashes instanceof Set))) fail(`row ${row.pid} cleared without owned-code proof or with legacy bundles in play`);
    const text = JSON.stringify(actual);
    for (const secret of [row.csops.identifier, row.csops.teamId, row.csops.cdhash, row.start]) if (secret && text.includes(secret)) fail(`row ${row.pid} decision exposes raw process data`);
  }
  return { violations, decisions, expected };
}

test('seeded unresolved-process policy matches the documented rules and never clears a writer, unknown or non-root row', async () => {
  const coverage = createCoverage([
    ...['block:session', 'block:journal', 'block:signing-identity', 'block:lineage', 'block:code-hash', 'clear:platform', 'clear:third-party', 'clear:privileged-foreign', 'hold:attestation', 'hold:code-hash-unavailable', 'hold:legacy'].map(key => `decision:${key}`),
    ...CS_CLASSES.flatMap(csClass => ['all-root', 'no-root', 'partial-root'].map(shape => `class:${csClass}:${shape}`)),
    'policy:parent-cycle', 'policy:lookalike-identifier', 'policy:bundle-extension-identifier', 'policy:unsigned-with-identifier', 'policy:reused-pid-reference',
    'policy:hash-set', 'policy:hash-throws', 'policy:hash-absent', 'policy:hash-non-set',
  ]);
  const violations = [];
  for (const seed of SEEDS) {
    const random = createRandom(seed);
    for (let round = 0; round < POLICY_ROUNDS; round++) {
      const scenario = policyScenario(random, coverage);
      const result = await checkPolicy(evaluateUnresolvedProcesses, scenario, `seed 0x${seed.toString(16)} round ${round}`);
      violations.push(...result.violations);
      for (const row of scenario.rows.filter(item => item.executable === null)) {
        const decision = result.decisions.get(row.pid);
        if (decision) coverage.hit(`decision:${decision.decision}:${decision.basis}`);
        coverage.hit(`class:${referenceClass(row.csops)}:${uidShape(row.uidClass)}`);
      }
    }
  }
  assert.deepEqual(violations.slice(0, 10), []);
  assert.deepEqual(coverage.missing(), [], 'fixed seeds must reach every policy branch and signing/credential class');
});

// ---- Planted policy faults: the checker must detect each one, so a passing run is not vacuous ----

const allRoot = { effective: 'root', real: 'root', saved: 'root' };
const PLANTED_POLICY_FAULTS = {
  // Reports the true credential classes, so only the changed decisions can reveal the fault.
  'credential slots ignored': async (rows, options) => {
    const reported = new Map(rows.map(row => [row.pid, row.uidClass]));
    const decisions = await evaluateUnresolvedProcesses(rows.map(row => row.executable === null ? { ...row, uidClass: allRoot } : row), options);
    return new Map([...decisions].map(([pid, item]) => [pid, Object.freeze({ ...item, uidClass: Object.freeze({ ...reported.get(pid) }) })]));
  },
  'legacy bundles ignored': (rows, options) => evaluateUnresolvedProcesses(rows, { ...options, legacy: false }),
  'lineage and leases ignored': (rows, options) => evaluateUnresolvedProcesses(rows.map(row => ({ ...row, ppid: 0 })), { ...options, seeds: new Set(), references: [] }),
  'unreadable owned code treated as unowned': (rows, options) => evaluateUnresolvedProcesses(rows, { ...options, codeHashes: async () => new Set() }),
  'HQ signing identity ignored': (rows, options) => evaluateUnresolvedProcesses(rows.map(row => row.executable === null && row.csops.ok && row.csops.identifier ? { ...row, csops: { ...row.csops, identifier: 'com.example.renamed' } } : row), options),
  'holds reported as clears': async (rows, options) => new Map([...await evaluateUnresolvedProcesses(rows, options)].map(([pid, item]) => [pid, item.decision === 'hold' ? Object.freeze({ ...item, decision: 'clear' }) : item])),
};
test('planted policy faults are each caught by the seeded checker', async () => {
  for (const [name, planted] of Object.entries(PLANTED_POLICY_FAULTS)) {
    let caught = 0;
    for (const seed of SEEDS.slice(0, 2)) {
      const random = createRandom(seed);
      for (let round = 0; round < POLICY_ROUNDS && caught === 0; round++) caught += (await checkPolicy(planted, policyScenario(random), name)).violations.length;
      if (caught > 0) break;
    }
    assert.ok(caught > 0, `planted fault "${name}" escaped the seeded property checker`);
  }
});

// ---- Malformed rows: a typed refusal, never a thrown TypeError and never a decision ----

function validUnresolved(random, pid) {
  return unresolvedRow(random, pid, 1, { ownedHashes: [random.hex(40)], bundleIds: [] });
}
const ROW_MUTATIONS = {
  'row is null': () => null,
  'row is an array': () => [],
  'row is a string': () => 'process',
  'row is a number': () => 7,
  'field missing': row => { delete row.ppid; return row; },
  'open extra field': row => ({ ...row, argv: 'private' }),
  'pid zero': row => ({ ...row, pid: 0 }),
  'pid fractional': row => ({ ...row, pid: 1.5 }),
  'pid string': row => ({ ...row, pid: String(row.pid) }),
  'pid beyond range': row => ({ ...row, pid: 0x80000000 }),
  'parent negative': row => ({ ...row, ppid: -1 }),
  'parent null': row => ({ ...row, ppid: null }),
  'start empty': row => ({ ...row, start: '' }),
  'start with newline': row => ({ ...row, start: 'a\nb' }),
  'boot not text': row => ({ ...row, boot: 7 }),
  'path error not ENOENT': row => ({ ...row, pathError: 'EPERM' }),
  'credential slot unknown': row => ({ ...row, uidClass: { ...row.uidClass, saved: 'admin' } }),
  'credential slot missing': row => ({ ...row, uidClass: { effective: 'root', real: 'root' } }),
  'credential slot extra': row => ({ ...row, uidClass: { ...row.uidClass, audit: 'root' } }),
  'attestation null': row => ({ ...row, csops: null }),
  'attestation open field': row => ({ ...row, csops: { ...row.csops, entitlements: [] } }),
  'attestation flag not boolean': row => ({ ...row, csops: { ...row.csops, valid: 'true' } }),
  'unavailable attestation carries claims': row => ({ ...row, csops: { ok: false, valid: false, platform: false, adhoc: false, identifier: FOREIGN_IDS[0], teamId: null, cdhash: null } }),
  'invalid code claims a signing class': row => ({ ...row, csops: { ok: true, valid: false, platform: true, adhoc: false, identifier: FOREIGN_IDS[0], teamId: null, cdhash: 'a'.repeat(40) } }),
  'valid code without identity': row => ({ ...row, csops: { ok: true, valid: true, platform: false, adhoc: true, identifier: null, teamId: null, cdhash: 'a'.repeat(40) } }),
  'code hash uppercase': row => ({ ...row, csops: { ok: true, valid: true, platform: false, adhoc: true, identifier: FOREIGN_IDS[0], teamId: null, cdhash: 'A'.repeat(40) } }),
  'code hash truncated': row => ({ ...row, csops: { ok: true, valid: true, platform: false, adhoc: true, identifier: FOREIGN_IDS[0], teamId: null, cdhash: 'a'.repeat(39) } }),
  'identifier with control byte': row => ({ ...row, csops: { ok: true, valid: true, platform: false, adhoc: true, identifier: 'com.example\u0001', teamId: null, cdhash: 'a'.repeat(40) } }),
  'identifier beyond bound': row => ({ ...row, csops: { ok: true, valid: true, platform: false, adhoc: true, identifier: 'x'.repeat(256), teamId: null, cdhash: 'a'.repeat(40) } }),
  'team not text': row => ({ ...row, csops: { ok: true, valid: true, platform: false, adhoc: false, identifier: FOREIGN_IDS[0], teamId: 7, cdhash: 'a'.repeat(40) } }),
  // The same PID twice would let one row's decision stand for the other.
  'duplicate PID with weaker evidence': (row, rows) => { rows.push({ ...structuredClone(row), csops: { ok: true, valid: true, platform: true, adhoc: false, identifier: 'com.example.platform-tool', teamId: null, cdhash: 'b'.repeat(40) } }); return { ...row, csops: { ok: false, valid: false, platform: false, adhoc: false, identifier: null, teamId: null, cdhash: null } }; },
};
test('seeded malformed process rows are refused with a typed error and never fail open', async () => {
  const failures = [];
  for (const seed of SEEDS) {
    const random = createRandom(seed);
    for (const [name, mutate] of Object.entries(ROW_MUTATIONS)) {
      const rows = Array.from({ length: random.int(0, 4) }, (_, index) => validUnresolved(random, 200 + index));
      const extra = [];
      const malformed = mutate(validUnresolved(random, 300), extra);
      const table = random.shuffle([...rows, malformed, ...extra]);
      try {
        const decisions = await evaluateUnresolvedProcesses(table, { legacy: false, codeHashes: async () => new Set() });
        failures.push(`seed 0x${seed.toString(16)} ${name}: decided ${JSON.stringify([...decisions].map(([pid, item]) => [pid, item.decision]))}`);
      } catch (error) {
        if (!(error instanceof UpdateError) || error.code !== 'invalid') failures.push(`seed 0x${seed.toString(16)} ${name}: untyped ${error?.name}: ${error?.message}`);
      }
    }
  }
  assert.deepEqual(failures, []);
});

// ---- Writer exclusion through the real state module, its roots, leases, journal and owned code hashes ----

// A minimal thin Mach-O whose embedded signature holds one CodeDirectory, so owned code has a real cdhash.
function machO(seed) {
  const directory = Buffer.alloc(48);
  directory.writeUInt32BE(0xfade0c02, 0);
  directory.writeUInt32BE(directory.length, 4);
  directory[37] = 2;
  directory.writeUInt32BE(seed, 44);
  const blob = Buffer.alloc(20);
  blob.writeUInt32BE(0xfade0cc0, 0);
  blob.writeUInt32BE(20 + directory.length, 4);
  blob.writeUInt32BE(1, 8);
  blob.writeUInt32BE(20, 16);
  const header = Buffer.alloc(48);
  header.writeUInt32LE(0xfeedfacf, 0);
  header.writeUInt32LE(1, 16);
  header.writeUInt32LE(16, 20);
  header.writeUInt32LE(0x1d, 32);
  header.writeUInt32LE(16, 36);
  header.writeUInt32LE(48, 40);
  header.writeUInt32LE(blob.length + directory.length, 44);
  return { bytes: Buffer.concat([header, blob, directory]), cdhash: crypto.createHash('sha256').update(directory).digest('hex').slice(0, 40) };
}
async function exclusionFixture(t, kind) {
  const f = await fixture(t, { kind });
  const owned = machO(kind === 'adopt' ? 7 : 5);
  await fs.writeFile(path.join(f.record.targetPath, 'Contents/MacOS/owned-tool'), owned.bytes);
  return { f, ownedHash: owned.cdhash };
}
function exclusionScenario(random, { f, ownedHash }, coverage) {
  const { record } = f;
  const self = { ...f.helperIdentity, ppid: 0 };
  const operationId = random.hex(32);
  const journal = random.chance(0.3) ? { ...transactionPaths(record, operationId), candidate: f.candidate, helper: null, initiating: null, launch: null, prior: random.pick([null, { kind: 'legacy' }, f.prior]) } : null;
  const main = path.join(record.targetPath, 'Contents/MacOS', record.appName);
  const owners = [
    main, path.join(record.targetPath, `Contents/Frameworks/${record.appName} Helper.app/Contents/MacOS/${record.appName} Helper`),
    path.join(f.candidate.bundlePath, 'Contents/MacOS', record.appName), path.join(record.stateRoot, 'tool'),
    ...(journal ? [path.join(journal.stagePath, 'Contents/MacOS', record.appName), path.join(journal.priorPath, 'Contents/MacOS', record.appName), path.join(journal.failedPath, 'Contents/MacOS', record.appName)] : []),
  ];
  const foreign = ['/usr/sbin/synthetic-daemon', '/System/Library/synthetic-agent', `${record.targetPath}.backup/Contents/MacOS/${record.appName}`, `${record.stateRoot}-other/tool`, path.join(path.dirname(record.targetPath), 'Other.app/Contents/MacOS/Other')];
  const rows = [self];
  const quiet = random.chance(0.25);
  let pid = 400;
  for (let index = random.int(0, 9); index > 0; index--) {
    pid += random.int(1, 5);
    const ppid = !quiet && random.chance(0.45) ? random.pick(rows).pid : random.pick([0, 1, 1]);
    const kind = random.weighted([[quiet ? 0 : 2, 'owned'], [3, 'foreign'], [8, 'unresolved']]);
    if (kind === 'unresolved') {
      const row = unresolvedRow(random, pid, ppid, { ownedHashes: [ownedHash], bundleIds: [], coverage: null, quiet });
      row.start = `start-${pid}`;
      rows.push(row);
    } else rows.push({ ...identity(random.pick(kind === 'owned' ? owners : foreign), pid), ppid });
  }
  closeCycle(random, rows.slice(1), null);
  let lease = null;
  if (random.chance(0.35)) {
    const mode = random.pick(['present', 'unresolved', 'dead', 'stale']);
    const named = rows.filter(row => row !== self && row.executable !== null);
    const unnamed = rows.filter(row => row.executable === null);
    // A session lease may name a process outside every owned root; it is still the HQ session's writer.
    if (mode === 'present' && named.length) { const subject = random.pick(named); lease = identity(subject.executable, subject.pid); }
    else if (mode === 'unresolved' && unnamed.length) lease = identity(main, random.pick(unnamed).pid);
    else if (mode === 'dead') lease = identity(main, 990);
    else if (mode === 'stale' && rows.length > 1) { const subject = random.pick(rows.slice(1)); lease = { ...identity(main, subject.pid), start: `reused-${subject.pid}` }; }
    if (lease) coverage.hit(`lease:${mode}`);
  }
  if (journal && random.chance(0.5)) {
    const subject = random.pick(rows);
    if (subject !== self) journal[random.pick(['helper', 'initiating', 'launch'])] = { pid: subject.pid, start: subject.start, boot: subject.boot, executable: subject.executable ?? main };
  }
  return { rows: random.shuffle(rows), self, journal, lease, complete: !random.chance(0.05) };
}
function expectedExclusion({ f, ownedHash }, scenario) {
  const { record } = f;
  if (!scenario.complete) return { code: 'recovery-required', guard: 'writer-inventory' };
  const { rows, journal, lease, self } = scenario;
  const roots = [record.targetPath, record.stateRoot, ...(journal ? [journal.stagePath, journal.priorPath, journal.failedPath, journal.candidate.bundlePath] : [])];
  const seeds = new Set(rows.filter(row => row.executable !== null && (roots.some(root => inside(root, row.executable)) || (lease && sameProcess(lease, row)))).map(row => row.pid));
  const references = [['session', lease], ['journal', journal?.helper], ['journal', journal?.initiating], ['journal', journal?.launch]].filter(([, item]) => item).map(([basis, item]) => ({ basis, identity: item }));
  const legacy = record.installed.kind === 'legacy' || journal?.prior?.kind === 'legacy';
  const decisions = referencePolicy({ rows, seeds, references, bundleIds: [record.bundleId], legacy, hashes: new Set([ownedHash]) });
  const blocked = new Set([...seeds, ...[...decisions].filter(([, item]) => item.decision === 'block').map(([pid]) => pid)]);
  for (let grew = true; grew;) {
    grew = false;
    for (const row of rows) if (blocked.has(row.ppid) && !blocked.has(row.pid)) { blocked.add(row.pid); grew = true; }
  }
  for (const row of rows) {
    if (row.executable === null && decisions.get(row.pid).decision === 'block') return { code: 'busy', guard: 'writer-unresolved', row, decision: decisions.get(row.pid) };
    if (row.executable !== null && blocked.has(row.pid) && !sameProcess(row, self)) {
      const relation = roots.some(root => inside(root, row.executable)) ? 'owned-root' : lease && sameProcess(lease, row) ? 'session' : 'descendant';
      return { code: 'busy', guard: 'writer-process', relation, row };
    }
  }
  const held = rows.find(row => row.executable === null && decisions.get(row.pid).decision !== 'clear');
  if (held) return { code: 'recovery-required', guard: 'writer-unresolved', row: held, decision: decisions.get(held.pid) };
  return { code: 'ok', decisions };
}
// Refusals carry closed classes only: no paths, births, signing identities or hashes.
function closedRefusal(error, f, rows) {
  const text = `${error.message}\n${JSON.stringify(error.refusal ?? null)}`;
  const secrets = [f.root, BOOT, 'start-', ...rows.flatMap(row => row.executable === null ? [row.csops.identifier, row.csops.teamId, row.csops.cdhash] : [row.executable])];
  return secrets.filter(Boolean).every(secret => !text.includes(secret));
}
async function applyScenario({ f }, scenario) {
  f.processes.clear();
  for (const row of scenario.rows) f.processes.set(row.pid, row);
  f.setComplete(scenario.complete);
  const sessionFile = path.join(f.record.stateRoot, 'session.json');
  fsSync.rmSync(sessionFile, { force: true });
  if (scenario.lease) await f.engine.state.write(sessionFile, { schemaVersion: 1, installationId: f.record.installationId, nonce: 'a'.repeat(32), process: scenario.lease });
}

test('seeded writer exclusion refuses every HQ writer, holds unproved processes and clears only documented foreign ones', async t => {
  const fixtures = [await exclusionFixture(t, 'update'), await exclusionFixture(t, 'adopt')];
  const coverage = createCoverage([
    'outcome:ok', 'outcome:busy:writer-process:owned-root', 'outcome:busy:writer-process:descendant', 'outcome:busy:writer-process:session',
    'outcome:busy:writer-unresolved', 'outcome:recovery-required:writer-unresolved', 'outcome:recovery-required:writer-inventory',
    'outcome:ok:cleared-unresolved', 'outcome:ok:legacy-platform-only', 'lease:present', 'lease:unresolved', 'lease:dead', 'lease:stale', 'journal:legacy-prior',
  ]);
  const failures = [];
  for (const seed of SEEDS) {
    const random = createRandom(seed);
    for (let round = 0; round < EXCLUSION_ROUNDS; round++) {
      const target = random.chance(0.75) ? fixtures[0] : fixtures[1];
      const { f } = target;
      const scenario = exclusionScenario(random, target, coverage);
      await applyScenario(target, scenario);
      const expected = expectedExclusion(target, scenario);
      const label = `seed 0x${seed.toString(16)} round ${round}`;
      let outcome;
      try { outcome = await f.engine.state.excludeWriters(f.record, scenario.journal, [f.self]); } catch (error) { outcome = error; }
      const directWriter = scenario.rows.some(row => row !== scenario.self && (row.executable === null
        ? row.csops.ok && referenceHqIdentity(row.csops.identifier, [f.record.bundleId])
        : inside(f.record.targetPath, row.executable)));
      if (expected.code === 'ok') {
        if (outcome instanceof Error) failures.push(`${label}: refused ${outcome.code}/${outcome.refusal?.guard}, expected clearance`);
        else {
          coverage.hit('outcome:ok');
          if (scenario.rows.some(row => row.executable === null)) coverage.hit('outcome:ok:cleared-unresolved');
          if ((f.record.installed.kind === 'legacy' || scenario.journal?.prior?.kind === 'legacy') && scenario.rows.some(row => row.executable === null)) coverage.hit('outcome:ok:legacy-platform-only');
        }
      } else if (!(outcome instanceof Error)) failures.push(`${label}: cleared, expected ${expected.code}/${expected.guard}`);
      else {
        if (outcome.code !== expected.code || outcome.refusal?.guard !== expected.guard) failures.push(`${label}: refused ${outcome.code}/${outcome.refusal?.guard}, expected ${expected.code}/${expected.guard}`);
        else if (expected.guard === 'writer-process' && outcome.refusal.writerRelation !== expected.relation) failures.push(`${label}: writer relation ${outcome.refusal.writerRelation}, expected ${expected.relation}`);
        else if (expected.guard === 'writer-unresolved' && (outcome.refusal.unresolved.decision !== expected.decision.decision || !expected.decision.bases.includes(outcome.refusal.unresolved.basis))) failures.push(`${label}: unresolved refusal ${outcome.refusal.unresolved.decision}:${outcome.refusal.unresolved.basis}`);
        coverage.hit(`outcome:${expected.code}:${expected.guard}${expected.relation ? `:${expected.relation}` : ''}`);
        if (!closedRefusal(outcome, f, scenario.rows)) failures.push(`${label}: refusal exposes raw process data`);
      }
      // A process running from, or signed as, HQ is a writer whatever else the table holds.
      if (directWriter && scenario.complete && !(outcome instanceof Error && outcome.code === 'busy')) failures.push(`${label}: an HQ writer was not refused as busy`);
      if (scenario.journal?.prior?.kind === 'legacy') coverage.hit('journal:legacy-prior');
    }
  }
  assert.deepEqual(failures.slice(0, 10), []);
  assert.deepEqual(coverage.missing(), [], 'fixed seeds must reach every exclusion outcome class');
});

test('seeded Electron framework children are exempt only as the exact direct helpers of the running target app', async t => {
  const f = await fixture(t);
  const { record } = f;
  const main = path.join(record.targetPath, 'Contents/MacOS', record.appName);
  const frameworks = path.join(record.targetPath, 'Contents/Frameworks');
  const helper = suffix => path.join(frameworks, `${record.appName} Helper${suffix}.app/Contents/MacOS/${record.appName} Helper${suffix}`);
  const exact = [...['', ' (GPU)', ' (Plugin)', ' (Renderer)'].map(helper), path.join(frameworks, 'Electron Framework.framework/Versions/A/Helpers/chrome_crashpad_handler')];
  const lookalikes = [helper(' (Evil)'), path.join(frameworks, 'Other Helper.app/Contents/MacOS/Other Helper'), path.join(f.candidate.bundlePath, `Contents/Frameworks/${record.appName} Helper.app/Contents/MacOS/${record.appName} Helper`), '/usr/bin/synthetic-child'];
  const coverage = createCoverage(['exempt:all-direct-helpers', 'refused:lookalike', 'refused:grandchild', 'refused:foreign-parent']);
  const failures = [];
  for (const seed of SEEDS) {
    const random = createRandom(seed);
    for (let round = 0; round < 12; round++) {
      const self = { ...identity(main, 500), ppid: 1 };
      const rows = [self];
      const reasons = new Set();
      let pid = 600;
      for (let index = random.int(1, 6); index > 0; index--) {
        const shape = random.weighted([[6, 'direct'], [2, 'lookalike'], [1, 'grandchild'], [1, 'foreign-parent']]);
        pid += 1;
        if (shape === 'direct') rows.push({ ...identity(random.pick(exact), pid), ppid: self.pid });
        else if (shape === 'lookalike') { rows.push({ ...identity(random.pick(lookalikes), pid), ppid: self.pid }); reasons.add('lookalike'); }
        else if (shape === 'grandchild' && rows.length > 1) { rows.push({ ...identity(random.pick(exact), pid), ppid: random.pick(rows.slice(1)).pid }); reasons.add('grandchild'); }
        else if (shape === 'foreign-parent') { rows.push({ ...identity(random.pick(exact), pid), ppid: 1 }); reasons.add('foreign-parent'); }
      }
      f.processes.clear();
      for (const row of random.shuffle(rows)) f.processes.set(row.pid, row);
      let outcome;
      try { outcome = await f.engine.state.excludeWriters(record, null, [self], { allowSelfFrameworkChildren: self }); } catch (error) { outcome = error; }
      const label = `seed 0x${seed.toString(16)} round ${round}`;
      if (reasons.size === 0) {
        if (outcome instanceof Error) failures.push(`${label}: exact direct helpers were refused (${outcome.code})`);
        else coverage.hit('exempt:all-direct-helpers');
      } else if (!(outcome instanceof Error) || outcome.code !== 'busy' || outcome.refusal?.guard !== 'writer-process') failures.push(`${label}: ${[...reasons].join('+')} was not refused as a busy writer`);
      else for (const reason of reasons) coverage.hit(`refused:${reason}`);
    }
  }
  assert.deepEqual(failures, []);
  assert.deepEqual(coverage.missing(), []);
});

test('seeded malformed writer-inventory rows refuse exclusion with a typed refusal instead of an exception', async t => {
  const f = await fixture(t);
  const failures = [];
  for (const seed of SEEDS) {
    const random = createRandom(seed);
    for (const [name, mutate] of Object.entries(ROW_MUTATIONS)) {
      const extra = [];
      const malformed = mutate(validUnresolved(random, 700), extra);
      f.processes.clear();
      f.processes.set(f.self.pid, { ...f.self, ppid: 0 });
      // The fixture inventory is keyed by PID; a malformed row is appended through the table adapter instead.
      const original = f.native.processTable;
      f.native.processTable = async () => ({ complete: true, boot: BOOT, processes: random.shuffle([{ ...f.self, ppid: 0 }, malformed, ...extra]) });
      try {
        await f.engine.state.excludeWriters(f.record, null, [f.self]);
        failures.push(`seed 0x${seed.toString(16)} ${name}: exclusion cleared a malformed inventory`);
      } catch (error) {
        if (!(error instanceof UpdateError) || !['invalid', 'recovery-required'].includes(error.code)) failures.push(`seed 0x${seed.toString(16)} ${name}: untyped ${error?.name}: ${error?.message}`);
      } finally { f.native.processTable = original; }
    }
  }
  assert.deepEqual(failures, []);
});
