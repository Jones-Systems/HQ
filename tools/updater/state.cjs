'use strict';

const fs = require('node:fs/promises');
const path = require('node:path');
const crypto = require('node:crypto');
const { UpdateError, ensure, object, validateProcess, validateUnresolvedProcess, sameProcess, sameBirth, digest, inside, readJson, optionalJson, atomicWrite, syncDirectory, assertNoSymlink, transactionPaths, MAX_RETAINED_OPERATIONS, PRODUCTION_ID, SYNTHETIC_ID } = require('./contract.cjs');
const { rootCodeHashes } = require('./code-hash.cjs');

function annotateRefusal(error, project) {
  // Diagnostic failure must leave the original safety refusal authoritative.
  try { error.refusal = Object.freeze(project()); } catch {}
  return error;
}
function ensureRefusal(condition, message, code, project) {
  try { ensure(condition, message, code); }
  catch (error) { throw annotateRefusal(error, project); }
}
function relation(subject, identity) { return identity ? (sameProcess(subject, identity) ? 'self' : 'other') : 'unknown'; }
function observed(value) { return ['live', 'dead', 'stale'].includes(value) ? value : 'unknown'; }

function writerEvidence(subject, table, roots, record, journal, allowed) {
  try {
    if (table.processes.length > 32768 || roots.length > 6 + 4 * MAX_RETAINED_OPERATIONS) throw new Error('Diagnostic bound');
    const reference = value => { try { return validateProcess(value); } catch { return null; } };
    // Every current production caller supplies self first, or an empty allowed list.
    const references = { self: reference(allowed[0]), helper: reference(journal?.helper), initiating: reference(journal?.initiating) };
    const compare = (row, identity) => ({
      pidEqual: row && identity ? row.pid === identity.pid : null,
      identityEqual: row && identity ? sameProcess(row, identity) : null,
    });
    const classify = row => {
      // An unresolved row has no executable path to classify.
      if (!row || row.executable === null) return { executableClass: 'unknown', rootClass: 'unknown' };
      const matches = [...new Set(roots.filter(root => inside(root, row.executable)))].sort((a, b) => b.length - a.length);
      const root = matches[0];
      if (!root) return { executableClass: 'other', rootClass: 'other' };
      const rootClass = root === record.targetPath ? 'target-bundle' : root === record.stateRoot ? 'state-root'
        : journal && [journal.stagePath, journal.priorPath, journal.failedPath, journal.candidate.bundlePath].includes(root) ? 'transaction-bundle' : 'retained-bundle';
      // Path classes describe this scan only; they never exempt a process from exclusion.
      const executableClass = rootClass === 'state-root' ? 'other'
        : row.executable === path.join(root, 'Contents/Resources/app/tools/updater/process-inventory') ? 'inventory'
          : row.executable === path.join(root, 'Contents/MacOS', record.appName) ? 'bundle-main'
            : inside(path.join(root, 'Contents/Frameworks'), row.executable) ? 'framework-child' : 'other';
      return { executableClass, rootClass };
    };
    const project = row => ({ ...classify(row), ...Object.fromEntries(Object.entries(references).map(([key, identity]) => [key, compare(row, identity)])) });
    const parents = Number.isSafeInteger(subject.ppid) && subject.ppid > 0 ? table.processes.filter(row => row.pid === subject.ppid) : [];
    // A unique same-scan row is neither durable parentage nor a new liveness observation.
    const parent = parents.length === 1 ? parents[0] : null;
    return { status: 'available', ...project(subject), parent: { match: parent ? 'unique' : 'unknown', ...project(parent) } };
  } catch { return { status: 'unavailable', reason: 'classification-failed' }; }
}

const GATE_ATTEMPTS = 50;
const GATE_BACKOFF = 20;
const HQ_SIGNING_NAMESPACE = 'org.jones-systems.hq';
const HQ_BUNDLE_IDS = Object.freeze([PRODUCTION_ID, SYNTHETIC_ID]);
function hqSigningIdentifier(identifier, bundleIds = []) {
  if (typeof identifier !== 'string' || identifier.length === 0) return false;
  return [HQ_SIGNING_NAMESPACE, ...HQ_BUNDLE_IDS, ...bundleIds].some(id => typeof id === 'string' && id.length > 0 && (identifier === id || identifier.startsWith(`${id}.`)));
}
// Closed signing classes; raw identifiers, team IDs and hashes never leave the policy.
function signatureClass(attestation) {
  if (!attestation?.ok) return 'unavailable';
  if (!attestation.valid) return attestation.cdhash === null ? 'unsigned' : 'invalid';
  if (attestation.platform) return 'platform';
  if (attestation.adhoc) return 'adhoc';
  if (!attestation.identifier || !attestation.teamId) return 'unattributed';
  return 'certificate';
}

/*
 * The one unresolved-process policy for writer exclusion and native smoke cleanup.
 * An executable without a current name is never exempted by path. Direct or
 * lineage evidence blocks; only an Apple platform binary, a validly
 * certificate-signed non-HQ binary or a privileged (all-root) ad-hoc or unsigned
 * non-HQ binary, with no legacy bundle in play and no owned code hash, clears.
 * Everything else holds for recovery with closed classes only.
 */
// Every row must be a record. Unresolved decisions and the lineage walk behind them are keyed by PID, so once a
// row is unresolved no PID may appear twice; otherwise one row's evidence could stand for another's. Resolved rows
// are checked one by one, where a repeated PID can only add refusals.
function usableProcessRows(processes) {
  return Array.isArray(processes) && processes.every(row => row !== null && typeof row === 'object' && !Array.isArray(row))
    && (processes.every(row => row.executable !== null) || new Set(processes.map(row => row.pid)).size === processes.length);
}
async function evaluateUnresolvedProcesses(processes, { seeds = new Set(), references = [], bundleIds = [], legacy = true, codeHashes = null } = {}) {
  ensure(usableProcessRows(processes), 'Process rows are malformed or ambiguous.');
  const decisions = new Map();
  const unresolved = processes.filter(row => row.executable === null);
  if (unresolved.length === 0) return decisions;
  const parents = new Map(processes.map(row => [row.pid, row.ppid]));
  const decide = (row, decision, basis) => decisions.set(row.pid, Object.freeze({ decision, basis, csClass: signatureClass(row.csops), uidClass: Object.freeze({ ...row.uidClass }), errno: 2 }));
  const blocked = () => new Set([...seeds, ...[...decisions].filter(([, item]) => item.decision === 'block').map(([pid]) => pid)]);
  const descends = (row, roots) => {
    const visited = new Set([row.pid]);
    for (let pid = row.ppid; pid > 0 && !visited.has(pid); pid = parents.get(pid) ?? 0) {
      if (roots.has(pid)) return true;
      visited.add(pid);
    }
    return false;
  };
  for (const row of unresolved) {
    validateUnresolvedProcess(row);
    const reference = references.find(item => sameBirth(row, item.identity));
    if (reference) decide(row, 'block', reference.basis);
    else if (row.csops.ok && hqSigningIdentifier(row.csops.identifier, bundleIds)) decide(row, 'block', 'signing-identity');
  }
  let hashes;
  const knownHashes = async () => {
    if (hashes === undefined) {
      try { hashes = typeof codeHashes === 'function' ? await codeHashes() : null; } catch { hashes = null; }
    }
    return hashes;
  };
  for (const row of unresolved) {
    if (decisions.has(row.pid)) continue;
    if (descends(row, blocked())) { decide(row, 'block', 'lineage'); continue; }
    const csClass = signatureClass(row.csops);
    if (csClass === 'platform') { decide(row, 'clear', 'platform'); continue; }
    // An ad-hoc signature is self-asserted and an unsigned binary asserts nothing, so either clears only for a process
    // that is root in every credential slot. HQ never runs privileged, and its signing identities, lineage and owned
    // code hashes were blocked above or are checked below; this is the shape of a hosted runner's provisioning daemon,
    // whose binary is unlinked after launch (ad-hoc on Apple Silicon, unsigned on Intel).
    const privileged = ['adhoc', 'unsigned'].includes(csClass) && Object.values(row.uidClass).every(item => item === 'root');
    if (csClass !== 'certificate' && !privileged) { decide(row, 'hold', 'attestation'); continue; }
    const known = await knownHashes();
    if (!(known instanceof Set)) decide(row, 'hold', 'code-hash-unavailable');
    else if (known.has(row.csops.cdhash)) decide(row, 'block', 'code-hash');
    else if (legacy) decide(row, 'hold', 'legacy');
    else decide(row, 'clear', privileged ? 'privileged-foreign' : 'third-party');
  }
  // A later block (code hash) still makes every unresolved descendant a writer.
  for (let changed = true; changed;) {
    changed = false;
    const roots = blocked();
    for (const row of unresolved) if (decisions.get(row.pid).decision !== 'block' && descends(row, roots)) { decide(row, 'block', 'lineage'); changed = true; }
  }
  return decisions;
}

function createState({ fs: io = fs, native, checkpoint = async () => {}, sleep = milliseconds => new Promise(resolve => setTimeout(resolve, milliseconds)) }) {
  const json = filename => readJson(filename, { fs: io });
  const optional = filename => optionalJson(filename, { fs: io });
  const write = (filename, value) => atomicWrite(filename, value, { fs: io, checkpoint });
  async function initialize(record) {
    await assertNoSymlink(path.dirname(record.stateRoot), { fs: io });
    await io.mkdir(record.stateRoot, { mode: 0o700 }).catch(error => { if (error.code !== 'EEXIST') throw error; });
    await assertNoSymlink(record.stateRoot, { fs: io });
    const stat = await io.stat(record.stateRoot);
    ensure(stat.isDirectory() && (!process.getuid || stat.uid === process.getuid()) && (stat.mode & 0o022) === 0, 'Updater state ownership differs.', 'permission');
  }
  function validateLease(value, record) {
    object(value, ['schemaVersion', 'installationId', 'nonce', 'process'], 'lease');
    ensure(value.schemaVersion === 1 && value.installationId === record.installationId && /^[a-f0-9]{32}$/.test(value.nonce), 'Invalid installation lease.', 'recovery-required');
    validateProcess(value.process);
    return value;
  }
  async function acquireGate(record, identity) {
    validateProcess(identity);
    const directory = path.join(record.stateRoot, 'gate');
    const reaper = path.join(record.stateRoot, 'gate-reconciliation');
    const ownerFile = path.join(directory, 'owner.json');
    const lease = { schemaVersion: 1, installationId: record.installationId, nonce: crypto.randomBytes(16).toString('hex'), process: identity };
    let reaping = false;
    try {
      try { await io.lstat(reaper); throw annotateRefusal(new UpdateError('recovery-required', 'Gate reconciliation requires inspection.'), () => ({ guard: 'gate-reconciliation-present' })); } catch (error) { if (error.code !== 'ENOENT') throw error; }
      try { await io.mkdir(directory, { mode: 0o700 }); } catch (error) {
        if (error.code !== 'EEXIST') throw error;
        let previous;
        try {
          await assertNoSymlink(directory, { fs: io });
          previous = validateLease(await json(ownerFile), record);
        } catch (cause) {
          if (cause.code === 'ENOENT') {
            const missing = new UpdateError('recovery-required', 'Installation gate owner is missing; inspection is required.', { cause });
            missing.gateOwnerMissing = true;
            throw missing;
          }
          throw cause;
        }
        const evidence = await native.observe(previous.process);
        ensureRefusal(evidence === 'dead' || evidence === 'stale', 'Another process owns the installation gate.', evidence === 'live' ? 'busy' : 'recovery-required', () => ({ guard: 'installation-gate-owner', ownerRelation: relation(previous.process, identity), helperRelation: 'unknown', liveness: observed(evidence) }));
        try { await io.mkdir(reaper, { mode: 0o700 }); } catch (failure) { if (failure.code === 'EEXIST') throw annotateRefusal(new UpdateError('busy', 'Gate reconciliation is already running.'), () => ({ guard: 'gate-reconciliation-contended' })); throw failure; }
        reaping = true;
        await write(path.join(reaper, 'owner.json'), lease);
        ensureRefusal(digest(await json(ownerFile)) === digest(previous), 'Gate ownership changed.', 'busy', () => ({ guard: 'gate-owner-changed' }));
        const evidenceAgain = await native.observe(previous.process);
        ensureRefusal(evidenceAgain === 'dead' || evidenceAgain === 'stale', 'Gate ownership cannot be proved stale.', 'recovery-required', () => ({ guard: 'gate-owner-liveness', ownerRelation: relation(previous.process, identity), helperRelation: 'unknown', liveness: observed(evidenceAgain) }));
        const archive = path.join(record.stateRoot, `abandoned-gate-${previous.nonce}`);
        await io.rename(directory, archive);
        await syncDirectory(record.stateRoot, { fs: io });
        try { await io.mkdir(directory, { mode: 0o700 }); } catch (failure) { if (failure.code === 'EEXIST') throw annotateRefusal(new UpdateError('busy', 'Another bootstrap acquired the gate.'), () => ({ guard: 'gate-acquisition-race' })); throw failure; }
      }
      await write(ownerFile, lease);
      await syncDirectory(record.stateRoot, { fs: io });
    } finally {
      if (reaping) {
        await io.unlink(path.join(reaper, 'owner.json'));
        await io.rmdir(reaper);
        await syncDirectory(record.stateRoot, { fs: io });
      }
    }
    let released = false;
    return {
      lease,
      async release() {
        if (released) return;
        ensure(digest(await json(ownerFile)) === digest(lease), 'Gate ownership changed before release.', 'recovery-required');
        await io.unlink(ownerFile);
        await io.rmdir(directory);
        await syncDirectory(record.stateRoot, { fs: io });
        released = true;
      },
    };
  }
  // Bounded busy backoff only; every attempt is a complete acquisition with all refusals intact.
  // A missing owner file during release is retried within the same bound and still holds for recovery if it persists.
  async function acquireGateRetrying(record, identity) {
    for (let attempt = 1; ; attempt++) {
      try { return await acquireGate(record, identity); } catch (error) {
        if ((error.code !== 'busy' && !error.gateOwnerMissing) || attempt >= GATE_ATTEMPTS) throw error;
        await sleep(GATE_BACKOFF);
      }
    }
  }
  async function withGate(record, identity, action) {
    const gate = await acquireGateRetrying(record, identity);
    let failure;
    try { return await action(gate); } catch (error) { failure = error; throw error; } finally {
      try { await gate.release(); } catch (error) { if (failure) failure.releaseError = error; else throw error; }
    }
  }
  async function session(record) {
    const current = await optional(path.join(record.stateRoot, 'session.json'));
    return current === null ? null : validateLease(current, record);
  }
  async function claimSession(record, identity) {
    const previous = await session(record);
    if (previous !== null && !sameProcess(previous.process, identity)) {
      const evidence = await native.observe(previous.process);
      ensureRefusal(evidence === 'dead' || evidence === 'stale', 'The existing HQ session has not exited.', evidence === 'live' ? 'busy' : 'recovery-required', () => ({ guard: 'session-claim', ownerRelation: relation(previous.process, identity), helperRelation: 'unknown', liveness: observed(evidence), writerRelation: 'session' }));
    }
    const lease = { schemaVersion: 1, installationId: record.installationId, nonce: crypto.randomBytes(16).toString('hex'), process: identity };
    await write(path.join(record.stateRoot, 'session.json'), lease);
    return lease;
  }
  async function releaseSession(record, lease) {
    const current = await session(record);
    if (current === null) return;
    ensure(digest(current) === digest(lease), 'Session ownership changed.', 'recovery-required');
    await io.unlink(path.join(record.stateRoot, 'session.json'));
    await syncDirectory(record.stateRoot, { fs: io });
  }
function electronFrameworkHelperPaths(record) {
  const frameworks = path.join(record.targetPath, 'Contents/Frameworks');
  return new Set([
    ...['', ' (GPU)', ' (Plugin)', ' (Renderer)'].map(suffix => {
      const name = `${record.appName} Helper${suffix}`;
      return path.join(frameworks, `${name}.app`, 'Contents/MacOS', name);
    }),
    path.join(frameworks, 'Electron Framework.framework/Versions/A/Helpers/chrome_crashpad_handler'),
  ]);
}
function isOwnElectronFrameworkChild(process, self, record, table, helperPaths) {
  if (!self || process.executable === null) return false;
  if (self.executable !== path.join(record.targetPath, 'Contents/MacOS', record.appName)) return false;
  if (process.ppid !== self.pid || process.boot !== self.boot) return false;
  if (!helperPaths.has(process.executable)) return false;
  const parents = table.processes.filter(row => row.pid === self.pid);
  return parents.length === 1 && sameProcess(parents[0], self);
}

  async function excludeWriters(record, journal, allowed = [], { allowSelfFrameworkChildren = null } = {}) {
    let table;
    try { table = await native.processTable(); } catch (error) {
      throw annotateRefusal(error, () => ({ guard: 'writer-inventory', ownerRelation: allowed.length ? 'other' : 'unknown', helperRelation: 'unknown', liveness: 'unknown', writerRelation: 'unknown' }));
    }
    ensureRefusal(table?.complete === true && typeof table.boot === 'string' && usableProcessRows(table.processes), 'Process exclusion evidence is unavailable.', 'recovery-required', () => ({ guard: 'writer-inventory' }));
    const roots = [record.targetPath, record.stateRoot];
    const history = path.join(record.stateRoot, 'history');
    let names;
    try { await assertNoSymlink(history, { fs: io }); names = await io.readdir(history); } catch (error) { if (error.code !== 'ENOENT') throw error; names = []; }
    ensure(names.length <= MAX_RETAINED_OPERATIONS && names.every(name => /^[a-f0-9]{32}\.json$/.test(name)), 'Retained process paths need inspection.', 'recovery-required');
    let legacy = record.installed?.kind === 'legacy' || journal?.prior?.kind === 'legacy';
    for (const name of names) {
      const prior = await json(path.join(history, name));
      ensure(prior?.schemaVersion === 1 && prior.installationId === record.installationId && prior.targetPath === record.targetPath && prior.operationId === name.slice(0, -5), 'Retained installation identity differs.', 'recovery-required');
      const retained = transactionPaths(record, prior.operationId);
      ensure(Object.keys(retained).every(key => prior[key] === retained[key]), 'Retained bundle path differs.', 'recovery-required');
      roots.push(...Object.values(retained));
      if (prior.prior?.kind === 'legacy') legacy = true;
    }
    if (journal) roots.push(journal.stagePath, journal.priorPath, journal.failedPath, journal.candidate.bundlePath);
    const sessionLease = await session(record);
    const seeds = new Set();
    for (const process of table.processes) {
      if (process.executable === null) { validateUnresolvedProcess(process); continue; }
      validateProcess({ pid: process.pid, start: process.start, boot: process.boot, executable: process.executable });
      if (roots.some(root => inside(root, process.executable)) || (sessionLease && sameProcess(sessionLease.process, process))) seeds.add(process.pid);
    }
    const references = [['session', sessionLease?.process], ['journal', journal?.helper], ['journal', journal?.initiating], ['journal', journal?.launch]]
      .filter(([, identity]) => identity).map(([basis, identity]) => ({ basis, identity }));
    const unresolved = await evaluateUnresolvedProcesses(table.processes, { seeds, references, bundleIds: [record.bundleId], legacy, codeHashes: () => rootCodeHashes(roots, { fs: io }) });
    const descendants = new Set([...seeds, ...[...unresolved].filter(([, item]) => item.decision === 'block').map(([pid]) => pid)]);
    let changed = true;
    while (changed) {
      changed = false;
      for (const process of table.processes) if (descendants.has(process.ppid) && !descendants.has(process.pid)) { descendants.add(process.pid); changed = true; }
    }
    const helperRelation = process => journal?.helper ? (sameBirth(process, journal.helper) ? 'helper' : 'other') : 'unknown';
    const unresolvedRefusal = (process, decision) => ({
      guard: 'writer-unresolved', ownerRelation: allowed.length ? 'other' : 'unknown', helperRelation: helperRelation(process), liveness: 'live',
      writerRelation: decision.basis === 'session' ? 'session' : decision.basis === 'lineage' ? 'descendant' : 'unknown',
      unresolved: { decision: decision.decision, basis: decision.basis, csClass: decision.csClass, uidClass: { ...decision.uidClass }, errno: decision.errno },
    });
    const frameworkHelperPaths = allowSelfFrameworkChildren ? electronFrameworkHelperPaths(record) : null;
    for (const process of table.processes) {
      if (process.executable === null) {
        const decision = unresolved.get(process.pid);
        ensureRefusal(decision.decision !== 'block', 'A live HQ process without an executable name blocks replacement.', 'busy', () => unresolvedRefusal(process, decision));
      } else if (descendants.has(process.pid)) ensureRefusal(
        allowed.some(identity => sameProcess(identity, process))
          || (frameworkHelperPaths !== null && isOwnElectronFrameworkChild(process, allowSelfFrameworkChildren, record, table, frameworkHelperPaths)),
        'A live HQ app or helper blocks replacement.', 'busy', () => ({
        guard: 'writer-process', ownerRelation: allowed.length ? 'other' : 'unknown',
        helperRelation: journal?.helper ? (sameProcess(process, journal.helper) ? 'helper' : 'other') : 'unknown',
        liveness: 'live', writerRelation: roots.some(root => inside(root, process.executable)) ? 'owned-root' : sessionLease && sameProcess(sessionLease.process, process) ? 'session' : 'descendant',
        writerEvidence: writerEvidence(process, table, roots, record, journal, allowed),
      }));
    }
    for (const process of table.processes) {
      const decision = process.executable === null ? unresolved.get(process.pid) : null;
      if (decision) ensureRefusal(decision.decision === 'clear', 'A live process without an executable name cannot be excluded; activation is held.', 'recovery-required', () => unresolvedRefusal(process, decision));
    }
    if (sessionLease && !allowed.some(identity => sameProcess(identity, sessionLease.process))) {
      const evidence = await native.observe(sessionLease.process);
      ensureRefusal(evidence === 'dead' || evidence === 'stale', 'A session lease cannot be proved inactive.', evidence === 'live' ? 'busy' : 'recovery-required', () => ({ guard: 'writer-session', ownerRelation: allowed.length ? 'other' : 'unknown', helperRelation: journal?.helper ? (sameProcess(sessionLease.process, journal.helper) ? 'helper' : 'other') : 'unknown', liveness: observed(evidence), writerRelation: 'session' }));
    }
    return table;
  }
  return { fs: io, sleep, initialize, json, optional, write, acquireGate, acquireGateRetrying, withGate, session, claimSession, releaseSession, excludeWriters };
}
module.exports = { createState, annotateRefusal, ensureRefusal, evaluateUnresolvedProcesses, hqSigningIdentifier, signatureClass, GATE_ATTEMPTS, GATE_BACKOFF };
