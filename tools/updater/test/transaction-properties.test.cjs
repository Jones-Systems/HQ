'use strict';

// Seeded stateful property tests for the updater transaction (W11). Each seed drives a random sequence of
// check/stage/apply/launch/health/rollback operations, interrupted writes and swaps, stale and corrupt locks,
// journals, manifests, stages and caches against the real engine, then checks every step against a compact
// reference model: where each bundle may be for the journal's phase, which phase moves are legal, and the
// outcome a clean operation must have. A scripted sweep then interrupts every boundary once. A failure names
// the seed (or sweep case) and step that replay it.
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { fixture, identity, createMemFs } = require('./fixtures.cjs');
const { createTransaction } = require('../transaction.cjs');
const { candidateId, receiptOf, recordPath, readJson, canonical, digest, sameProcess } = require('../contract.cjs');
const { createRandom, createCoverage } = require('./seeded.cjs');

const SEEDS = [0x00000001, 0x5eed0002, 0x0badf00d, 0x1234abcd, 0x7fffffff, 0x0ddba11, 0xdecafbad, 0x00c0ffee, 0x13579bdf, 0x2468ace0, 0xfeedface, 0x8badf00d, 0x0ff1ce00, 0x5ca1ab1e, 0x600dcafe, 0x1eaf1e55];
const STEPS = 32;
// A commit, or a rollback with no history slot left for another attempt, ends the lifecycle; a few more steps probe
// duplicate and stale calls against it.
const STEPS_AFTER_END = 3;
const TERMINAL = ['committed', 'restored'];
const RANK = { prepared: 0, staged: 1, 'prior-retained': 2, 'replacement-installed': 3, 'awaiting-health': 4 };
const LAUNCH_PID = 303;

class InjectedFault extends Error {
  constructor(boundary) { super(`Injected interruption at ${boundary}.`); this.name = 'InjectedFault'; this.boundary = boundary; }
}
// Interruption boundaries: [checkpoint, occurrence]. Each operation draws from the boundaries its current phase can
// reach, plus any durable write. Lock bookkeeping is exercised by its own episodes.
const ATOMIC = [1, 2, 3].flatMap(occurrence => ['atomic-file-synced', 'atomic-renamed', 'atomic-directory-synced'].map(name => [name, occurrence]));
const FORWARD = [
  ['prepared', ['before-stage-copy', 'stage-created', 'stage-creation-recorded', 'after-stage-copy', 'staged']],
  ['staged', ['before-retain-prior', 'after-retain-prior', 'prior-retained']],
  ['prior-retained', ['before-install-replacement', 'after-install-replacement', 'replacement-installed']],
  ['replacement-installed', ['awaiting-health']],
];
const QUARANTINE = ['stage-quarantine-recorded', 'before-quarantine-stage', 'after-quarantine-stage', 'restored'];
const ROLLBACK = ['before-retain-failed', 'after-retain-failed', 'before-restore-prior', 'after-restore-prior', 'restored'];
// Every rename and save the current phase can still reach.
function forwardBoundaries(s) {
  const phase = phaseOf(s.journal);
  if (phase === 'prepared' && (s.where.stage === 'other' || s.where.failed !== 'absent' || s.claim?.phase === 'quarantining')) return QUARANTINE;
  return FORWARD.slice(Math.max(0, FORWARD.findIndex(([name]) => name === phase))).flatMap(([, names]) => names);
}
// Boundaries this sequence has not yet interrupted are favoured, so each seed spreads its interruptions.
function boundaryFor(random, op, s, fired) {
  const phase = phaseOf(s.journal);
  const named = {
    prepare: () => ['prepared'],
    activate: () => forwardBoundaries(s),
    recover: () => s.launchAlive ? ['held'] : RANK[phase] >= RANK['replacement-installed'] ? ROLLBACK : forwardBoundaries(s),
    launch: () => ['awaiting-health', 'before-launch', 'after-launch', 'profile-opened'],
    ack: () => ['health-receipt', 'committed', 'installation-record-committed'],
  }[op]?.() ?? [];
  return random.weighted([...named.map(name => [fired.has(name) ? 1 : 4, [name, 1]]), [0.6, ['awaiting-health', 2]], ...ATOMIC.map(item => [0.3, item])].filter(([, [name]]) => name !== 'awaiting-health' || op === 'launch' || named.includes(name)));
}
function faultController() {
  let armed = null;
  return {
    arm(name, occurrence) { armed = { name, remaining: occurrence, fired: false }; },
    disarm() { const fired = armed?.fired ? armed.name : null; armed = null; return fired; },
    async checkpoint(name, detail) {
      if (!armed || armed.fired || name !== armed.name) return;
      if (typeof detail === 'string' && /\/gate(?:-[a-f0-9]{32})?\/owner\.json$/.test(detail)) return;
      if (--armed.remaining > 0) return;
      armed.fired = true;
      throw new InjectedFault(name);
    },
  };
}
const phaseOf = journal => journal ? journal.resumeState ?? journal.state : null;

const REQUIRED = [
  // Journal transitions the engine may take, including resumption from a hold.
  'transition:none->prepared', 'transition:prepared->awaiting-health', 'transition:prepared->staged', 'transition:prepared->restored', 'transition:staged->awaiting-health',
  'transition:prior-retained->awaiting-health', 'transition:replacement-installed->awaiting-health', 'transition:awaiting-health->held', 'transition:held->awaiting-health',
  'transition:awaiting-health->committed', 'transition:awaiting-health->restored', 'transition:held->restored', 'transition:held->committed', 'transition:restored->prepared',
  // Interrupted writes and swaps at every rename and durable boundary.
  ...[...new Set([...FORWARD.flatMap(([, names]) => names), ...QUARANTINE, ...ROLLBACK, 'prepared', 'before-launch', 'after-launch', 'profile-opened', 'health-receipt', 'committed',
    'installation-record-committed', 'held', 'atomic-file-synced', 'atomic-renamed', 'atomic-directory-synced'])].map(name => `fault:${name}`),
  // Clean operation outcomes, duplicate calls and refusals.
  'op:activate:awaiting-health', 'op:activate:duplicate', 'op:activate:refused-terminal', 'op:recover:restored', 'op:recover:held', 'op:recover:duplicate-terminal', 'op:recover-stale:refused',
  'op:launch:opened', 'op:launch:refused', 'op:launch:duplicate', 'op:ack:committed', 'op:ack:refused', 'op:prepare:prepared', 'op:prepare:refused-active', 'op:prepare:refused-after-commit', 'op:prepare:history-full',
  // Adversarial episodes: stale and corrupt locks, manifests, journals, stages and caches, writers and unknown inventory.
  'episode:stale-lock:reconciled', 'episode:live-lock:refused', 'episode:corrupt-lock:refused', 'episode:missing-lock-owner:taken', 'episode:stale-manifest:refused',
  'episode:checksum-mismatch:refused', 'episode:corrupt-manifest:refused', 'episode:corrupt-journal:refused', 'episode:corrupt-stage:quarantined', 'episode:corrupt-stage:refused',
  'episode:corrupt-cache:refused', 'episode:interrupted-copy:partial', 'episode:writer:refused', 'episode:writer:held', 'episode:unknown-inventory:refused',
  'episode:unknown-inventory:held', 'episode:unproved-stage:held', 'drain:converged-restored', 'drain:converged-committed',
];
const sharedCoverage = createCoverage(REQUIRED);

async function runSequence(t, seed, { coverage = createCoverage([]), plant = null, stopOnViolation = false, script = null } = {}) {
  const random = createRandom(seed);
  const faults = faultController();
  const mem = createMemFs();
  const optionalJson = file => readJson(file, { fs: mem }).catch(error => error.code === 'ENOENT' ? null : Promise.reject(error));
  const exists = file => { try { mem.lstatSync(file); return true; } catch (error) { if (error.code === 'ENOENT') return false; throw error; } };
  const f = await fixture(t, { checkpoint: (name, detail) => faults.checkpoint(name, detail), fs: mem });
  await f.writeRecord();
  if (plant) plant(f);
  const { record, candidate, prior, processes } = f;
  const self = f.self;
  const engine = createTransaction({ ...f.adapters, sleep: async () => {} });
  const locked = action => engine.state.withGate(record, self, action);
  const priorReceipt = canonical(prior);
  const candidateReceipt = canonical(receiptOf(candidate.manifest));
  const profile = path.join(record.userData, 'untouched.data');
  const operations = new Map();
  const fired = new Set();
  const violations = [];
  let step = 'setup';
  const fail = message => violations.push(`seed 0x${seed.toString(16)} step ${step}: ${message}`);

  // ---- Independent observation of the filesystem: receipts and executables, not the engine's verifier ----
  function bundleAt(directory) {
    if (!exists(directory)) return 'absent';
    try {
      const receipt = canonical(JSON.parse(mem.readFileSync(path.join(directory, 'Contents/Resources/app/build-receipt.json'), 'utf8')));
      const executable = mem.readFileSync(path.join(directory, 'Contents/MacOS', record.appName), 'utf8');
      if (receipt === priorReceipt && executable === 'synthetic executable 1') return 'P';
      if (receipt === candidateReceipt && executable === 'synthetic executable 2') return 'C';
    } catch {}
    return 'other';
  }
  function snapshot(journal) {
    return {
      target: bundleAt(record.targetPath), cache: bundleAt(candidate.bundlePath),
      stage: journal ? bundleAt(journal.stagePath) : 'absent', prior: journal ? bundleAt(journal.priorPath) : 'absent', failed: journal ? bundleAt(journal.failedPath) : 'absent',
    };
  }
  async function summarize() {
    let journal;
    try { journal = await engine.read(record); } catch (error) { fail(`journal is unreadable (${error.code})`); return null; }
    if (journal) operations.set(journal.operationId, journal);
    const where = snapshot(journal);
    const claim = journal ? await optionalJson(path.join(record.stateRoot, `stage-${journal.operationId}.json`)) : null;
    const health = await optionalJson(path.join(record.stateRoot, 'health.json'));
    const row = processes.get(LAUNCH_PID);
    let history = [];
    try { history = mem.readdirSync(path.join(record.stateRoot, 'history')); } catch (error) { if (error.code !== 'ENOENT') throw error; }
    return {
      journal, where, claim, history,
      launchAlive: Boolean(row), registered: Boolean(row && journal?.launch && sameProcess(row, journal.launch)),
      stuck: phaseOf(journal) === 'prepared' && where.stage !== 'absent' && claim === null,
      health: journal && health?.operationId === journal.operationId ? health : null,
    };
  }

  // ---- Reference model: bundle locations allowed for each journal phase (update transactions) ----
  const LOCATIONS = {
    none: [{ target: ['P'] }],
    prepared: [{ target: ['P'], prior: ['absent'], stage: ['absent', 'C', 'other'], failed: ['absent'] }, { target: ['P'], prior: ['absent'], stage: ['absent'], failed: ['C', 'other'] }],
    staged: [{ target: ['P'], prior: ['absent'], stage: ['C'], failed: ['absent'] }, { target: ['absent'], prior: ['P'], stage: ['C'], failed: ['absent'] }],
    'prior-retained': [{ target: ['absent'], prior: ['P'], stage: ['C'], failed: ['absent'] }, { target: ['C'], prior: ['P'], stage: ['absent'], failed: ['absent'] }],
    // Health waits with the candidate installed; an interrupted rollback has retained the failed bundle or restored the prior.
    'replacement-installed': [{ target: ['C'], prior: ['P'], stage: ['absent'], failed: ['absent'] }, { target: ['absent'], prior: ['P'], stage: ['absent'], failed: ['C'] }, { target: ['P'], prior: ['absent'], stage: ['absent'], failed: ['C'] }],
    committed: [{ target: ['C'], prior: ['P'], stage: ['absent'], failed: ['absent'] }],
    restored: [{ target: ['P'], prior: ['absent'], stage: ['absent'], failed: ['C', 'other'] }],
  };
  LOCATIONS['awaiting-health'] = LOCATIONS['replacement-installed'];
  async function checkInvariants(summary) {
    if (!summary) return;
    const { journal, where } = summary;
    const phase = journal ? (TERMINAL.includes(journal.state) ? journal.state : phaseOf(journal)) : 'none';
    if (!LOCATIONS[phase].some(shape => Object.entries(shape).every(([place, allowed]) => allowed.includes(where[place])))) fail(`bundles ${JSON.stringify(where)} are not a legal ${phase} layout`);
    // Rollback stays intact: the prior build exists in exactly one place, the active path or its retained slot.
    let priors = (where.target === 'P' ? 1 : 0) + (journal ? (where.stage === 'P' ? 1 : 0) + (where.prior === 'P' ? 1 : 0) + (where.failed === 'P' ? 1 : 0) : 0);
    for (const [operationId, item] of operations) {
      if (operationId === journal?.operationId) continue;
      for (const place of [item.stagePath, item.priorPath, item.failedPath]) if (bundleAt(place) === 'P') priors++;
    }
    if (priors !== 1) fail(`the prior build exists in ${priors} places`);
    if (where.target === 'other') fail('a partial or corrupt bundle reached the active path');
    if (where.target === 'absent' && !(journal && !TERMINAL.includes(journal.state) && where.prior === 'P')) fail('the active path is empty without a retained prior to recover');
    if (where.cache !== 'C') fail('the downloaded candidate changed');
    const installed = canonical((await readJson(recordPath(record.targetPath), { fs: mem })).installed);
    if (journal?.state === 'committed' ? ![priorReceipt, candidateReceipt].includes(installed) : installed !== priorReceipt) fail('the installation record names a build the active path does not hold');
    if (mem.readFileSync(profile, 'utf8') !== 'synthetic profile bytes') fail('profile bytes changed');
    const leftovers = mem.readdirSync(f.root, { recursive: true }).filter(name => name.endsWith('.tmp') || path.basename(name).startsWith('gate'));
    if (leftovers.length) fail(`temporary files or locks remain: ${leftovers.map(name => path.basename(name)).join(', ')}`);
  }
  function checkTransition(before, after, op) {
    const from = before?.journal ?? null;
    const to = after?.journal ?? null;
    if (!after) return;
    if (!from) { if (to) { if (to.state !== 'prepared') fail(`a new transaction began as ${to.state}`); coverage.hit('transition:none->prepared'); } return; }
    if (!to) { fail('the transaction journal disappeared'); return; }
    if (to.operationId !== from.operationId) {
      if (!(op === 'prepare' && from.state === 'restored' && to.state === 'prepared')) fail(`operation ${from.operationId} (${from.state}) was replaced by ${op}`);
      coverage.hit('transition:restored->prepared');
      return;
    }
    if (to.sequence < from.sequence) fail('the journal sequence moved backwards');
    if (TERMINAL.includes(from.state)) { if (digest(to) !== digest(from)) fail(`terminal ${from.state} transaction changed`); return; }
    if (digest(to) === digest(from)) return;
    const was = phaseOf(from);
    const now = to.state === 'held' ? to.resumeState : to.state;
    if (to.state === 'restored' && !(was === 'prepared' || RANK[was] >= RANK['replacement-installed'])) fail(`restored from ${was}`);
    else if (to.state === 'committed' && was !== 'awaiting-health') fail(`committed from ${was}`);
    else if (!TERMINAL.includes(to.state) && RANK[now] < RANK[was]) fail(`phase moved back from ${was} to ${now}`);
    if (from.state !== to.state) coverage.hit(`transition:${from.state === 'held' ? 'held' : was}->${to.state}`);
  }

  // ---- Operations against the real engine ----
  const run = async action => { try { return { ok: true, value: await action() }; } catch (error) { return { ok: false, error, code: error instanceof InjectedFault ? 'fault' : error.code ?? error.name }; } };
  const current = () => engine.read(record);
  const OPS = {
    prepare: () => locked(() => engine.prepare(record, candidate, { kind: 'update' })),
    activate: () => locked(() => engine.activate(record, self)),
    recover: async () => { const journal = await current(); return locked(() => engine.recover(record, self, { operationId: journal?.operationId, expectedSequence: journal?.sequence, timeout: random.chance(0.3) })); },
    'recover-stale': async () => {
      const journal = await current();
      const stale = random.chance(0.5) ? { operationId: journal.operationId, expectedSequence: journal.sequence - random.int(1, 2) } : { operationId: random.hex(32), expectedSequence: journal.sequence };
      return locked(() => engine.recover(record, self, stale));
    },
    launch: async () => {
      const requested = await locked(async () => engine.requestLaunch(record, await current(), self));
      const row = processes.get(LAUNCH_PID);
      return locked(() => engine.registerLaunch(record, { pid: row.pid, start: row.start, boot: row.boot, executable: row.executable }, requested.operationId, requested.sequence));
    },
    ack: async () => { const journal = await current(); return locked(() => engine.acknowledge(record, journal.launch, journal.operationId, journal.candidate.candidateId)); },
  };
  // The outcome the reference model requires of a clean (uninterrupted) operation, given the state before it.
  function expectation(op, s) {
    const journal = s.journal;
    const phase = phaseOf(journal);
    const forward = () => {
      if (s.launchAlive) return { reject: ['busy'], tag: 'refused-writer' };
      if (s.stuck) return { reject: ['recovery-required'], tag: 'unproved-stage' };
      if (phase === 'prepared' && (s.where.failed !== 'absent' || s.claim?.phase === 'quarantining' || (s.where.stage !== 'absent' && s.where.stage !== 'C'))) return { state: 'restored', tag: 'quarantined' };
      if (phase === 'replacement-installed' && s.where.target !== 'C') return { reject: ['integrity', 'recovery-required'], tag: 'rollback-pending' };
      return { state: 'awaiting-health', tag: journal.state === 'awaiting-health' ? 'duplicate' : 'awaiting-health' };
    };
    switch (op) {
      case 'activate': return !journal || TERMINAL.includes(journal.state) ? { reject: ['recovery-required'], tag: 'refused-terminal' } : forward();
      case 'recover':
        if (!journal) return { reject: ['stale-candidate'], tag: 'refused' };
        if (TERMINAL.includes(journal.state)) return { state: journal.state, tag: 'duplicate-terminal' };
        if (s.health) return s.health.sequence === journal.sequence ? { state: 'committed', tag: 'committed' } : { reject: ['recovery-required'], tag: 'health-sequence' };
        if (s.launchAlive) return { state: 'held', reason: s.registered ? 'health-timeout' : 'live-process', tag: 'held' };
        if (RANK[phase] < RANK['replacement-installed']) return forward();
        return { state: 'restored', tag: 'restored' };
      case 'recover-stale': return { reject: ['stale-candidate'], unchanged: true, tag: 'refused' };
      case 'launch':
        // One launch per transaction: a second request is refused whether the first app is alive, crashed or never bound.
        if (journal.launchAttempted) return { reject: ['recovery-required'], tag: 'duplicate' };
        if (journal.state !== 'awaiting-health') return { reject: ['recovery-required'], tag: 'refused' };
        // After an interrupted rollback the active path holds the prior, or nothing: never launch it as the candidate.
        if (s.where.target !== 'C') return { reject: [s.where.target === 'absent' ? 'recovery-required' : 'integrity'], tag: 'refused' };
        return { state: 'awaiting-health', opened: true, tag: 'opened' };
      case 'ack':
        // Health is accepted only for the launch this journal bound; with none bound, the request names no process here.
        if (!journal.launch || !journal.profileOpened) return { reject: ['stale-candidate'], tag: 'refused' };
        if (journal.state === 'committed') return { state: 'committed', tag: 'duplicate' };
        if (phase !== 'awaiting-health' || !s.registered) return { reject: ['recovery-required'], tag: 'refused' };
        if (s.where.target !== 'C') return { reject: [s.where.target === 'absent' ? 'recovery-required' : 'integrity'], tag: 'refused' };
        return { state: 'committed', tag: 'committed' };
      case 'prepare':
        // The installed bundle is verified before the journal is consulted, so an active swap refuses on whichever fails first.
        if (journal && !TERMINAL.includes(journal.state)) return { reject: [{ P: 'recovery-required', C: 'integrity', other: 'integrity', absent: 'ENOENT' }[s.where.target]], unchanged: true, tag: 'refused-active' };
        if (journal?.state === 'committed') return { reject: ['integrity'], unchanged: true, tag: 'refused-after-commit' };
        if (journal && s.history.length >= 2 && !s.history.includes(`${journal.operationId}.json`)) return { reject: ['retained'], unchanged: true, tag: 'history-full' };
        return { state: 'prepared', tag: 'prepared' };
      default: throw new Error(`No expectation for ${op}`);
    }
  }
  async function verify(op, s, outcome, expected, after) {
    const name = `${op} (${expected.tag})`;
    if (expected.reject) {
      if (outcome.ok) fail(`${name} succeeded as ${after?.journal?.state}; expected ${expected.reject.join('|')}`);
      else if (!expected.reject.includes(outcome.code)) fail(`${name} refused ${outcome.code}; expected ${expected.reject.join('|')}`);
      // A refusal never moves a bundle, and a pure check never rewrites the journal.
      if (after && JSON.stringify(after.where) !== JSON.stringify(s.where)) fail(`${name} moved bundles ${JSON.stringify(s.where)} -> ${JSON.stringify(after.where)}`);
      if (expected.unchanged && after && digest(after.journal) !== digest(s.journal)) fail(`${name} changed the journal`);
      return;
    }
    if (!outcome.ok) { fail(`${name} refused ${outcome.code}: ${outcome.error?.message}`); return; }
    if (after?.journal?.state !== expected.state) { fail(`${name} left ${after?.journal?.state}; expected ${expected.state}`); return; }
    if (expected.reason && after.journal.reason !== expected.reason) fail(`${name} held for ${after.journal.reason}; expected ${expected.reason}`);
    if (expected.state === 'held' && JSON.stringify(after.where) !== JSON.stringify(s.where)) fail(`${name} moved bundles while holding`);
    if (expected.opened && !(after.journal.profileOpened && after.journal.launch?.pid === LAUNCH_PID)) fail('launch was not bound to the journal');
    if (expected.state === 'committed') {
      const installed = canonical((await readJson(recordPath(record.targetPath), { fs: mem })).installed);
      if (installed !== candidateReceipt) fail('a commit left the installation record on the prior build');
    }
    if (expected.state === 'restored' && after.where.stage !== 'absent') fail('owned staging survived a terminal rollback');
  }
  // A clean operation, optionally interrupted at a random boundary for this operation.
  async function operate(op, { interrupt = random.chance(0.5), at = null, before = null } = {}) {
    const s = before ?? await summarize();
    if (!s) return null;
    const expected = expectation(op, s);
    if (at) faults.arm(...at);
    else if (interrupt && op !== 'recover-stale' && s.journal) faults.arm(...boundaryFor(random, op, s, fired));
    else if (interrupt && op === 'prepare') faults.arm(...random.pick([['prepared', 1], ['atomic-file-synced', 1], ['atomic-renamed', 1]]));
    const outcome = await run(OPS[op]);
    const boundary = faults.disarm();
    if (outcome.code === 'fault' && !boundary) fail(`${op} reported an interruption that never fired`);
    const after = await summarize();
    checkTransition(s, after, op);
    if (boundary) {
      fired.add(boundary);
      coverage.hit(`fault:${boundary}`);
      if (outcome.ok || outcome.code !== 'fault') fail(`${op} swallowed the interruption at ${boundary}`);
    } else {
      await verify(op, s, outcome, expected, after);
      coverage.hit(`op:${op}:${expected.tag}`);
    }
    return { s, after, outcome, expected, boundary };
  }
  function tamper(file, change) {
    const bytes = mem.readFileSync(file);
    mem.writeFileSync(file, change(bytes));
    return () => mem.writeFileSync(file, bytes);
  }
  const receiptFile = bundle => path.join(bundle, 'Contents/Resources/app/build-receipt.json');
  const alter = bytes => JSON.stringify({ ...JSON.parse(bytes), sourceSha: 'e'.repeat(40) });

  // ---- Adversarial episodes: each sets a condition, checks the refusal or hold, then repairs ----
  // A refusal never moves a bundle. Unless `resumable`, it also never rewrites the journal; a resumable refusal may
  // only adopt the helper or lift a hold, keeping the operation and its phase.
  async function refusedEverywhere(name, ops, accept, extra = async () => {}, { resumable = false } = {}) {
    for (const op of ops) {
      const s = await summarize();
      const journalBytes = s.journal ? mem.readFileSync(engine.journalFile(record)) : null;
      const outcome = await run(OPS[op]);
      if (outcome.ok) fail(`${name}: ${op} proceeded`);
      else if (!accept.includes(outcome.code)) fail(`${name}: ${op} refused ${outcome.code}`);
      const after = snapshot(s.journal);
      if (JSON.stringify(after) !== JSON.stringify(s.where)) fail(`${name}: ${op} moved bundles`);
      if (journalBytes && !mem.readFileSync(engine.journalFile(record)).equals(journalBytes)) {
        const now = await engine.read(record);
        if (!resumable || now.operationId !== s.journal.operationId || now.state === 'held' || TERMINAL.includes(now.state) || phaseOf(now) !== phaseOf(s.journal)) fail(`${name}: ${op} rewrote the journal`);
      }
      await extra(outcome);
    }
  }
  async function underCondition(name, op) {
    const s = await summarize();
    const journal = s.journal;
    const outcome = await run(OPS[op]);
    const after = await summarize();
    if (after && JSON.stringify(after.where) !== JSON.stringify(s.where)) fail(`${name}: ${op} moved bundles`);
    checkTransition(s, after, op);
    if (!journal || TERMINAL.includes(journal.state) || (op === 'recover' && s.health)) return;
    if (op === 'activate') {
      if (outcome.ok) fail(`${name}: activation proceeded`);
      else { coverage.hit(`episode:${name}:refused`); if (outcome.code !== (name === 'writer' ? 'busy' : 'recovery-required')) fail(`${name}: activation refused ${outcome.code}`); }
    } else if (!outcome.ok || after.journal.state !== 'held') fail(`${name}: recovery did not hold (${outcome.code ?? after.journal.state})`);
    else {
      coverage.hit(`episode:${name}:held`);
      const reason = name === 'writer' ? (s.registered ? 'health-timeout' : 'live-process') : 'unknown-process';
      if (after.journal.reason !== reason) fail(`${name}: held for ${after.journal.reason}, expected ${reason}`);
    }
  }
  const EPISODES = {
    async writer() {
      const writer = random.chance(0.5)
        ? { ...identity(path.join(record.targetPath, 'Contents/MacOS', record.appName), 707), ppid: 1 }
        : { pid: 708, ppid: 1, start: 'start-708', boot: 'synthetic-boot', executable: null, pathError: 'ENOENT', uidClass: { effective: 'caller', real: 'caller', saved: 'caller' }, csops: { ok: true, valid: true, platform: false, adhoc: true, identifier: 'org.jones-systems.hq.updater-test.sleeper', teamId: null, cdhash: 'a'.repeat(40) } };
      processes.set(writer.pid, writer);
      try { await underCondition('writer', random.pick(['activate', 'recover'])); } finally { processes.delete(writer.pid); }
    },
    async 'unknown-inventory'() {
      f.setComplete(false);
      try { await underCondition('unknown-inventory', random.pick(['activate', 'recover'])); } finally { f.setComplete(true); }
    },
    async 'stale-lock'() {
      // A crashed owner's gate is reconciled into a retained abandoned record; the operation then runs normally.
      const dead = identity(path.join(record.targetPath, 'Contents/MacOS', record.appName), 999);
      await engine.state.acquireGate(record, dead);
      const abandoned = () => mem.readdirSync(record.stateRoot).filter(name => name.startsWith('abandoned-gate-')).length;
      const before = abandoned();
      const s = await summarize();
      await operate(random.pick(s.journal && !TERMINAL.includes(s.journal.state) ? ['activate', 'recover'] : ['prepare', 'recover']), { interrupt: false, before: s });
      if (abandoned() !== before + 1) fail('a dead gate owner was not reconciled exactly once');
      else coverage.hit('episode:stale-lock:reconciled');
    },
    async 'live-lock'() {
      const other = identity(path.join(f.root, 'other-runtime'), 909);
      processes.set(other.pid, { ...other, ppid: 1 });
      const gate = await engine.state.acquireGate(record, other);
      try {
        await refusedEverywhere('live-lock', [random.pick(['activate', 'recover', 'prepare'])], ['busy'], async outcome => {
          if (outcome.error?.refusal?.guard !== 'installation-gate-owner') fail('live gate refusal lost its guard');
          else coverage.hit('episode:live-lock:refused');
        });
      } finally { await gate.release(); processes.delete(other.pid); }
    },
    async 'corrupt-lock'() {
      const directory = path.join(record.stateRoot, 'gate');
      mem.mkdirSync(directory, { mode: 0o700 });
      if (random.chance(0.4)) {
        // An empty gate is one that nobody holds; the operation runs normally.
        const s = await summarize();
        await operate(random.pick(s.journal && !TERMINAL.includes(s.journal.state) ? ['activate', 'recover'] : ['prepare', 'recover']), { interrupt: false, before: s });
        if (exists(directory)) fail('an empty gate was not taken and released');
        else coverage.hit('episode:missing-lock-owner:taken');
        return;
      }
      mem.writeFileSync(path.join(directory, 'owner.json'), random.pick(['{"schemaVersion":1', 'null', '{"schemaVersion":1,"installationId":"other-installation","nonce":"x","process":null}']));
      try {
        await refusedEverywhere('corrupt-lock', [random.pick(['activate', 'recover', 'prepare'])], ['invalid', 'recovery-required'],
          async () => coverage.hit('episode:corrupt-lock:refused'));
      } finally { mem.rmSync(directory, { recursive: true, force: true }); }
    },
    async 'stale-manifest'() {
      // A correctly checksummed manifest for a build that is not newer than the installed one.
      const manifest = { ...candidate.manifest, buildSequence: prior.buildSequence, version: '1.0.1' };
      const stale = { ...candidate, manifest, candidateId: candidateId(manifest, { synthetic: true }) };
      const outcome = await run(() => locked(() => engine.prepare(record, stale, { kind: 'update' })));
      if (outcome.ok || outcome.code !== 'stale-candidate') fail(`stale manifest prepared or refused ${outcome.code}`);
      else coverage.hit('episode:stale-manifest:refused');
    },
    async 'checksum-mismatch'() {
      const forged = { ...candidate, manifest: { ...candidate.manifest, archive: { ...candidate.manifest.archive, sha256: 'f'.repeat(64) } } };
      const outcome = await run(() => locked(() => engine.prepare(record, forged, { kind: 'update' })));
      if (outcome.ok || outcome.code !== 'stale-candidate') fail(`checksum mismatch prepared or refused ${outcome.code}`);
      else coverage.hit('episode:checksum-mismatch:refused');
    },
    async 'corrupt-manifest'() {
      const corrupt = { ...candidate, manifest: { ...candidate.manifest, archive: { ...candidate.manifest.archive, sha256: 'not-a-digest' } } };
      const outcome = await run(() => locked(() => engine.prepare(record, corrupt, { kind: 'update' })));
      if (outcome.ok || outcome.code !== 'invalid') fail(`corrupt manifest prepared or refused ${outcome.code}`);
      else coverage.hit('episode:corrupt-manifest:refused');
    },
    async 'corrupt-journal'() {
      const restore = tamper(engine.journalFile(record), bytes => random.pick([
        () => bytes.subarray(0, Math.max(1, bytes.length >> 1)),
        () => Buffer.from('not json'),
        () => Buffer.from(JSON.stringify({ ...JSON.parse(bytes), binding: 'f'.repeat(64) })),
        () => Buffer.from(JSON.stringify({ ...JSON.parse(bytes), state: 'installed' })),
      ])());
      try {
        const ops = random.shuffle(['activate', 'recover', 'prepare']).slice(0, 2);
        const corrupted = mem.readFileSync(engine.journalFile(record));
        const lastOp = operations.get([...operations.keys()].pop());
        for (const op of ops) {
          const before = snapshot(lastOp);
          const outcome = await run(OPS[op]);
          if (outcome.ok) fail(`corrupt journal: ${op} proceeded`);
          if (JSON.stringify(snapshot(lastOp)) !== JSON.stringify(before)) fail(`corrupt journal: ${op} moved bundles`);
          if (!mem.readFileSync(engine.journalFile(record)).equals(corrupted)) fail(`corrupt journal: ${op} replaced the journal`);
        }
        coverage.hit('episode:corrupt-journal:refused');
      } finally { restore(); }
    },
    async 'corrupt-stage'() {
      let s = await summarize();
      if (phaseOf(s.journal) === 'prepared' && s.where.stage === 'absent') {
        // Stop a copy just after it completes, so the claimed stage holds a whole candidate to corrupt.
        faults.arm('after-stage-copy', 1);
        const outcome = await run(OPS.activate);
        const boundary = faults.disarm();
        const after = await summarize();
        checkTransition(s, after, 'activate');
        await checkInvariants(after);
        if (boundary !== 'after-stage-copy' || outcome.code !== 'fault' || after.where.stage !== 'C' || after.claim?.phase !== 'copying') { fail(`a stage copy did not stop after copying (${outcome.code})`); return; }
        coverage.hit('fault:after-stage-copy');
        s = after;
      }
      const restore = tamper(receiptFile(s.journal.stagePath), alter);
      const phase = phaseOf(s.journal);
      if (phase === 'prepared') {
        // An unverified copy is quarantined into the failed slot and the prior stays active.
        const outcome = await run(OPS.activate);
        const after = await summarize();
        checkTransition(s, after, 'activate');
        if (!outcome.ok || after.journal.state !== 'restored' || after.where.failed !== 'other' || after.where.target !== 'P') fail(`corrupt stage was not quarantined (${outcome.code ?? after.journal.state})`);
        else coverage.hit('episode:corrupt-stage:quarantined');
        return;
      }
      try { await refusedEverywhere('corrupt-stage', random.shuffle(['activate', 'recover']), ['integrity'], async () => coverage.hit('episode:corrupt-stage:refused'), { resumable: true }); } finally { restore(); }
    },
    async 'corrupt-cache'() {
      const restore = tamper(receiptFile(candidate.bundlePath), alter);
      try {
        const s = await summarize();
        const op = random.pick(['activate', 'prepare']);
        const accept = op === 'prepare' ? ['integrity'] : !s.journal || TERMINAL.includes(s.journal.state) ? ['recovery-required'] : s.launchAlive ? ['busy'] : ['integrity'];
        const outcome = await run(OPS[op]);
        const after = await summarize();
        checkTransition(s, after, op);
        if (outcome.ok || !accept.includes(outcome.code)) fail(`corrupt cache: ${op} ${outcome.ok ? 'proceeded' : `refused ${outcome.code}`}`);
        else if (accept[0] === 'integrity') coverage.hit('episode:corrupt-cache:refused');
        if (after && JSON.stringify(after.where.target) !== JSON.stringify(s.where.target)) fail('corrupt cache moved the active bundle');
      } finally { restore(); }
    },
    async 'interrupted-copy'() {
      const copy = f.native.copyBundle;
      f.native.copyBundle = async (_source, destination) => {
        mem.writeFileSync(path.join(destination, 'partial.data'), 'owned incomplete copy');
        throw new Error('interrupted stage copy');
      };
      try {
        const s = await summarize();
        const outcome = await run(OPS.activate);
        const after = await summarize();
        checkTransition(s, after, 'activate');
        if (outcome.ok || after.journal.state !== 'prepared' || after.where.stage !== 'other' || after.where.target !== 'P') fail('an interrupted copy did not leave an owned partial stage behind the prior');
        else coverage.hit('episode:interrupted-copy:partial');
      } finally { f.native.copyBundle = copy; }
    },
    async 'unproved-stage'() {
      // A stage directory without a durable creation record is never adopted, copied into or removed by the engine.
      const s = await summarize();
      const outcome = await run(OPS[random.pick(['activate', 'recover'])]);
      const after = await summarize();
      if (outcome.ok || outcome.code !== 'recovery-required' || JSON.stringify(after.where) !== JSON.stringify(s.where)) fail(`an unproved stage was not held (${outcome.code})`);
      else coverage.hit('episode:unproved-stage:held');
      // Operator inspection removes the empty directory; the transaction may then stage again.
      mem.rmSync(s.journal.stagePath, { recursive: true, force: true });
    },
  };

  function choose(s) {
    const journal = s.journal;
    const phase = phaseOf(journal);
    const active = Boolean(journal && !TERMINAL.includes(journal.state));
    const unstaged = phase === 'prepared' && s.where.stage === 'absent' && s.where.failed === 'absent' && !s.claim;
    const stageCorruptible = active && !s.launchAlive && !s.stuck && (unstaged || (s.where.stage === 'C' && ((phase === 'prepared' && s.claim?.phase === 'copying') || ['staged', 'prior-retained'].includes(phase))));
    return random.weighted([
      [active ? 1 : 10, 'prepare'], [active ? (s.launchAlive ? 1 : 6) : 0.4, 'activate'], [journal?.state === 'awaiting-health' && !journal.launchAttempted ? 6 : journal?.launchAttempted ? 1 : journal ? 0.5 : 0, 'launch'],
      [journal?.launch ? (s.launchAlive ? 5 : 1.5) : 0, 'ack'], [active ? (s.launchAlive ? 5 : 3) : 0.4, 'recover'], [s.launchAlive ? 2 : 0, 'crash-launch'], [journal ? 0.6 : 0, 'recover-stale'],
      [active ? 1.2 : 0.4, 'writer'], [active ? 1 : 0.4, 'unknown-inventory'], [0.8, 'stale-lock'], [0.5, 'live-lock'], [0.6, 'corrupt-lock'],
      [0.4, 'stale-manifest'], [0.4, 'checksum-mismatch'], [0.3, 'corrupt-manifest'], [journal ? 0.6 : 0, 'corrupt-journal'], [stageCorruptible ? (unstaged ? 1 : 4) : 0, 'corrupt-stage'],
      [0.5, 'corrupt-cache'], [unstaged ? 2 : 0, 'interrupted-copy'], [s.stuck ? 4 : 0, 'unproved-stage'],
    ]);
  }

  let currentSummary = await summarize();
  await checkInvariants(currentSummary);
  // A scripted sequence takes its steps verbatim; each interruption it names must actually fire.
  for (const [index, { op, at }] of (script ?? []).entries()) {
    step = `${index} ${op}${at ? `@${at.join('#')}` : ''}`;
    if (op === 'crash-launch') {
      processes.delete(LAUNCH_PID);
      currentSummary = await summarize();
    } else if (EPISODES[op]) {
      await EPISODES[op]();
      currentSummary = await summarize();
    } else {
      const result = await operate(op, { interrupt: false, at, before: currentSummary });
      if (result?.boundary !== (at?.[0] ?? null)) fail(at ? 'the named interruption never fired' : 'an unarmed interruption fired');
      currentSummary = result?.after ?? await summarize();
    }
    await checkInvariants(currentSummary);
  }
  let afterEnd = 0;
  for (let index = 0; !script && index < STEPS && !(stopOnViolation && violations.length); index++) {
    const s = currentSummary;
    const ended = s?.journal?.state === 'committed' || (s?.journal?.state === 'restored' && s.history.length >= 2 && !s.history.includes(`${s.journal.operationId}.json`));
    if (!s || (ended && afterEnd++ >= STEPS_AFTER_END)) break;
    const op = choose(s);
    step = `${index} ${op}`;
    if (op === 'crash-launch') {
      processes.delete(LAUNCH_PID);
      currentSummary = await summarize();
    } else if (EPISODES[op]) {
      await EPISODES[op]();
      currentSummary = await summarize();
    } else {
      const result = await operate(op, { before: s });
      currentSummary = result?.after ?? await summarize();
    }
    await checkInvariants(currentSummary);
  }

  // ---- Drain: with every adversarial condition cleared, recovery must reach a terminal state ----
  step = 'drain';
  for (let round = 0; round < 8 && !(stopOnViolation && violations.length); round++) {
    const s = currentSummary;
    if (!s?.journal || s.journal.state === 'restored') break;
    if (s.journal.state === 'committed') {
      // A commit interrupted before its installation-record write is finished by the next recovery pass.
      if (canonical((await readJson(recordPath(record.targetPath), { fs: mem })).installed) === candidateReceipt) break;
      const result = await operate('recover', { interrupt: false, before: s });
      currentSummary = result?.after ?? await summarize();
      continue;
    }
    if (s.stuck) { mem.rmSync(s.journal.stagePath, { recursive: true, force: true }); currentSummary = await summarize(); continue; }
    if (s.launchAlive) {
      if (s.registered && phaseOf(s.journal) === 'awaiting-health' && random.chance(0.5)) {
        const result = await operate('ack', { interrupt: false, before: s });
        currentSummary = result?.after ?? await summarize();
      } else {
        processes.delete(LAUNCH_PID);
        currentSummary = await summarize();
      }
      continue;
    }
    const result = await operate('recover', { interrupt: false, before: s });
    currentSummary = result?.after ?? await summarize();
    if (!result?.outcome.ok) break;
  }
  const final = currentSummary;
  await checkInvariants(final);
  if (final?.journal && !TERMINAL.includes(final.journal.state)) fail(`recovery did not converge from ${final.journal.state} (${final.journal.resumeState ?? '-'})`);
  else if (final?.journal) {
    coverage.hit(`drain:converged-${final.journal.state}`);
    if (final.where.stage !== 'absent') fail('owned staging survived the terminal state');
    const installed = canonical((await readJson(recordPath(record.targetPath), { fs: mem })).installed);
    if (installed !== (final.journal.state === 'committed' ? candidateReceipt : priorReceipt)) fail('the terminal installation record differs from the active bundle');
  }
  return violations;
}

for (const seed of SEEDS) {
  test(`seeded transaction sequence 0x${seed.toString(16)} keeps rollback intact and every step inside the reference model`, async t => {
    assert.deepEqual(await runSequence(t, seed, { coverage: sharedCoverage }), []);
  });
}

// One interruption at every boundary, then a clean resumption, rollback or recovery pass. The seeded sequences above
// combine interruptions; this sweep guarantees that each boundary is reached at least once.
const step = (op, at) => ({ op, at: at === undefined ? undefined : Array.isArray(at) ? at : [at, 1] });
const launched = [step('prepare'), step('activate'), step('launch')];
const SWEEP = [
  ...['prepared', 'atomic-file-synced', 'atomic-renamed', 'atomic-directory-synced'].map(at => [`prepare@${at}`, [step('prepare', at), step('activate'), step('recover')]]),
  ...FORWARD.flatMap(([, names]) => names).flatMap(at => [
    [`activate@${at} then resume`, [step('prepare'), step('activate', at), step('activate'), step('launch'), step('ack')]],
    [`activate@${at} then recover`, [step('prepare'), step('activate', at), step('recover')]],
  ]),
  ...QUARANTINE.map(at => [`quarantine@${at}`, [step('prepare'), step('interrupted-copy'), step('activate', at), step('recover')]]),
  ...['before-launch', 'after-launch', 'profile-opened', ['awaiting-health', 1], ['awaiting-health', 2]].map(at => [`launch@${[at].flat().join('#')}`, [...launched.slice(0, 2), step('launch', at), step('recover')]]),
  ...['health-receipt', 'committed', 'installation-record-committed'].map(at => [`ack@${at}`, [...launched, step('ack', at), step('ack'), step('recover')]]),
  ...ROLLBACK.map(at => [`rollback@${at}`, [...launched, step('crash-launch'), step('recover', at), step('recover')]]),
  ['hold then commit', [...launched, step('recover', 'held'), step('recover'), step('ack')]],
  ['launch twice', [...launched, step('launch'), step('ack')]],
  ['corrupt a copied stage', [step('prepare'), step('corrupt-stage'), step('recover')]],
  ['corrupt a staged bundle', [step('prepare'), step('activate', 'staged'), step('corrupt-stage'), step('recover')]],
  ['corrupt the stage after retaining the prior', [step('prepare'), step('activate', 'prior-retained'), step('corrupt-stage'), step('recover')]],
  ['relaunch after an unbound launch crashed', [...launched.slice(0, 2), step('launch', 'after-launch'), step('crash-launch'), step('launch'), step('recover')]],
  ['relaunch after a bound launch crashed', [...launched, step('crash-launch'), step('launch'), step('recover')]],
  ['acknowledge a dead launch', [...launched, step('crash-launch'), step('ack'), step('recover')]],
];
test('a single interruption at every boundary resumes, rolls back or holds inside the reference model', async () => {
  const violations = [];
  for (const [index, [name, script]] of SWEEP.entries()) {
    const cleanups = [];
    const scope = { after(fn) { cleanups.push(fn); } };
    try {
      violations.push(...(await runSequence(scope, 0x5eed0000 + index, { coverage: sharedCoverage, script })).map(message => `${name}: ${message}`));
    } finally {
      for (const cleanup of cleanups) await cleanup();
    }
  }
  assert.deepEqual(violations, []);
});

test('fixed transaction seeds reach every transition, interruption boundary and adversarial episode', () => {
  assert.deepEqual(sharedCoverage.missing(), [], JSON.stringify(Object.fromEntries([...sharedCoverage.hits].sort())));
});

// Planted engine faults: the seeded checker must catch each, so a passing run is not vacuous.
const PLANTED_TRANSACTION_FAULTS = {
  'bundle verification accepts any receipt': f => { f.native.verifyBundle = async (_bundlePath, expected) => expected; },
  'writer inventory hides other processes': f => {
    const table = f.native.processTable;
    f.native.processTable = async () => { const value = await table(); return { ...value, processes: value.processes.filter(row => row.pid === f.self.pid || row.pid === LAUNCH_PID) }; };
  },
};
async function assertMemFsFidelity() {
  const { constants } = require('node:fs');
  const mem = createMemFs();
  await mem.mkdir('/root', { mode: 0o700 });
  await mem.writeFile('/root/file.txt', 'hello');
  await mem.mkdir('/root/empty-dir', { mode: 0o700 });
  // (a) rename type boundaries: file cannot replace directory; directory cannot replace file.
  await assert.rejects(mem.rename('/root/file.txt', '/root/empty-dir'), { code: 'EISDIR' });
  await assert.rejects(mem.rename('/root/empty-dir', '/root/file.txt'), { code: 'ENOTDIR' });
  // (b)-(c) O_RDONLY/O_WRONLY access checks and closed-handle EBADF.
  const ro = await mem.open('/root/file.txt', constants.O_RDONLY);
  await assert.rejects(ro.writeFile('nope'), { code: 'EBADF' });
  await ro.close();
  await assert.rejects(ro.stat(), { code: 'EBADF' });
  await assert.rejects(ro.readFile('utf8'), { code: 'EBADF' });
  await assert.rejects(ro.sync(), { code: 'EBADF' });
  const wo = await mem.open('/root/wo.txt', constants.O_WRONLY | constants.O_CREAT, 0o600);
  await assert.rejects(wo.readFile('utf8'), { code: 'EBADF' });
  await wo.close();
  // (d) non-writable/non-searchable directory modes enforce EACCES.
  await mem.mkdir('/root/locked', { mode: 0o000 });
  await assert.rejects(mem.writeFile('/root/locked/x', 'a'), { code: 'EACCES' });
  await assert.rejects(mem.open('/root/locked/x', 'wx', 0o600), { code: 'EACCES' });
  await mem.chmod('/root/locked', 0o500);
  await assert.rejects(mem.writeFile('/root/locked/x', 'a'), { code: 'EACCES' });
  // (e) POSIX symlink expansion precedes dotdot resolution.
  await mem.mkdir('/root/a', { mode: 0o700 });
  await mem.mkdir('/root/x/y', { recursive: true, mode: 0o700 });
  await mem.writeFile('/root/a/target', 'lexical');
  await mem.writeFile('/root/x/target', 'posix');
  await mem.symlink('/root/x/y', '/root/a/link');
  assert.equal(await mem.readFile('/root/a/link/../target', 'utf8'), 'posix');
  // (f) opening a directory with write flags fails with EISDIR.
  await assert.rejects(mem.open('/root/empty-dir', constants.O_WRONLY), { code: 'EISDIR' });
  await assert.rejects(mem.open('/root/empty-dir', constants.O_RDWR), { code: 'EISDIR' });
  // Mutating rename yields an event-loop turn before completing so omitted awaits cannot silently succeed.
  let observedBeforeYield = false;
  const pending = mem.rename('/root/file.txt', '/root/moved.txt');
  await Promise.resolve();
  observedBeforeYield = (await mem.lstat('/root/file.txt')).isFile();
  await pending;
  assert.equal(observedBeforeYield, true);
}

test('planted transaction faults are each caught by the seeded state-machine checker', async t => {
  await assertMemFsFidelity();
  for (const [name, plant] of Object.entries(PLANTED_TRANSACTION_FAULTS)) {
    let caught = false;
    for (const seed of SEEDS) if ((caught = (await runSequence(t, seed, { plant, stopOnViolation: true })).length > 0)) break;
    assert.ok(caught, `planted fault "${name}" escaped every seeded sequence`);
  }
});
