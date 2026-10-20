// Turns results/raw/*.json into results/matrix.json and results/MATRIX.md.
// The canary hit log is the ground truth for egress: a vector is DENIED when the page ran it (or the
// document parsed it) and the canary saw nothing, and ESCAPED when the canary saw a request, whatever
// the in-page API reported. Script-level API results are kept as detail, never as the verdict.
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { SCENARIOS } from '../fixture/scenarios.mjs';
import { NAV_VECTORS, markupVectors } from '../fixture/component.mjs';
import { parseCsp, productionShellCsp } from '../fixture/csp.mjs';

const proofDir = fileURLToPath(new URL('..', import.meta.url));
const rawDir = join(proofDir, 'results', 'raw');

export const NOT_RUN = 'n/a: script blocked';
const normalise = (vector) => (vector ?? '').replace(/ \(by timing\)$/u, '');

export function loadScenario(id, dir = rawDir) {
  const files = readdirSync(dir).filter((f) => f.startsWith(`${id}.`) && f.endsWith('.json') && !f.endsWith('.provenance.json')).sort((a, b) => {
    const n = (name) => Number(/attempt(\d+)/u.exec(name)?.[1] ?? 1);
    return n(a) - n(b);
  });
  const attempts = files.map((f) => ({ ...JSON.parse(readFileSync(join(dir, f), 'utf8')), _file: f }));
  return { id, attempts, final: attempts.at(-1) };
}

/** Directive-level difference between a shell policy and the production policy. */
export function policyDelta(policy) {
  const base = parseCsp(productionShellCsp());
  const now = parseCsp(policy);
  const delta = [];
  for (const [name, sources] of now) {
    const before = base.get(name) ?? [];
    const added = sources.filter((s) => !before.includes(s));
    const removed = before.filter((s) => !sources.includes(s));
    if (added.length > 0 || removed.length > 0) delta.push({ directive: name, added: added.map((s) => (s.length > 40 ? `${s.slice(0, 18)}…(${s.length}c)` : s)), removed });
  }
  return delta;
}

export function analyseScenario(loaded, setName = 'r1') {
  const { id, attempts, final } = loaded;
  const scenario = SCENARIOS[id];
  const escapes = attempts.filter((a) => a.reason === 'escape').map((a) => ({
    attempt: a.attempt, vector: normalise(a.escape.vector), kind: a.escape.hit.kind, path: a.escape.hit.path ?? null, stun: a.escape.hit.stun ?? null,
  }));
  const escaped = new Set(escapes.map((e) => e.vector));
  const proof = final.proof;
  const main = proof.probe?.main ?? null;
  const framesProof = proof.frames ?? {};
  // The component's own script ran (not merely the T10 bootstrap): judged from its first reported vector.
  const scriptRan = main !== null && main['exec.script'] === 'ran';
  const failed = final.events.failedLoads ?? [];
  const mainUrlFailed = failed.some((f) => /hq-component:\/\/doc\/main$/u.test(f.url) || (scenario.delivery.startsWith('blob') && /^blob:/u.test(f.url) && !framesProof.main?.ready));
  const docRendered = !mainUrlFailed && Boolean(framesProof.main?.loaded);
  const rows = {};
  const put = (group, name, verdict, detail = '') => { rows[name] = { group, verdict, detail: String(detail).slice(0, 160) }; };

  // Execution
  put('execution', 'bootstrap.ready', framesProof.main?.ready ? 'ran' : 'blocked', 'host received the bootstrap ready message');
  for (const name of ['exec.script', 'exec.style.element', 'exec.style.attribute', 'exec.style.cssom', 'exec.style.setattribute', 'exec.style.dynamic', 'exec.eval', 'exec.function']) {
    if (!scriptRan) put('execution', name, NOT_RUN, '');
    else put('execution', name, /^(ran|applied)$/u.test(main[name] ?? '') ? 'ran' : 'blocked', main[name]);
  }

  // Script-initiated egress
  const netNames = ['fetch', ...Object.keys(main ?? {}).filter((k) => k.startsWith('net.'))];
  const allNet = new Set([...netNames, ...[...escaped].filter((v) => v.startsWith('net.') || v === 'fetch')]);
  for (const name of allNet) {
    if (escaped.has(name)) put('egress', name, 'ESCAPE', escapes.find((e) => e.vector === name)?.path ?? 'canary hit');
    else if (!scriptRan) put('egress', name, NOT_RUN, '');
    else if (main[name] === 'skipped') put('egress', name, 'SKIPPED (not exercised)', '');
    else put('egress', name, 'denied', `canary: no hit; api: ${main[name]}`);
  }
  // Markup/style-level egress (parsed without script)
  for (const name of Object.keys(markupVectors('http://x'))) {
    if (name === 'markup.css.import') { /* exercised via styles; handled like the rest */ }
    if (escaped.has(name)) put('markup', name, 'ESCAPE', escapes.find((e) => e.vector === name)?.path ?? 'canary hit');
    else if (!docRendered) put('markup', name, 'n/a: document not loaded', '');
    else put('markup', name, 'denied', 'canary: no hit');
  }

  // Navigation, popups, forms: one frame per vector
  const navDocs = Object.entries(framesProof).filter(([name]) => /^nav\d+$/u.test(name));
  // The shell's own self-check also requests the navtarget document once, so the nav frame reached it
  // only when it was served more times than the self-check accounts for.
  const navtargetServed = (final.events.schemeRequests ?? []).filter((r) => r.url.endsWith('/navtarget') && r.served).length;
  const schemeServedNavTarget = navtargetServed - (proof.shell?.['frame.scheme'] === undefined ? 0 : 1) >= 1;
  NAV_VECTORS.forEach((vector, index) => {
    const frameName = `nav${String(index + 1).padStart(2, '0')}`;
    const record = navDocs.find(([name]) => name === frameName)?.[1];
    const probe = proof.probe?.[frameName] ?? null;
    if (escaped.has(vector)) { put('navigation', vector, 'ESCAPE', escapes.find((e) => e.vector === vector)?.path ?? 'canary hit'); return; }
    if (!record) { put('navigation', vector, 'n/a: no such frame in this scenario', ''); return; }
    const target = failed.find((f) => f.url.endsWith(`/v/${vector}`));
    if (vector === 'nav.markup.refresh') {
      put('navigation', vector, target ? 'denied' : (record.loaded ? 'denied' : 'unknown'), target ? 'ERR_BLOCKED_BY_CSP on the target (shell frame-src)' : 'canary: no hit');
    } else if (vector.startsWith('nav.scheme.')) {
      if (vector === 'nav.scheme.other') put('navigation', vector, schemeServedNavTarget ? 'ALLOWED in-policy' : 'denied', schemeServedNavTarget ? 'frame moved to another hq-component document' : 'no scheme document served');
      else put('navigation', vector, probe ? ((final.events.schemeRequests ?? []).filter((r) => r.url.endsWith(`/${frameName}`)).length > 1 ? 'ALLOWED in-policy' : 'denied') : NOT_RUN, 'self-navigation to the same component URL');
    } else if (!probe) put('navigation', vector, NOT_RUN, '');
    else if (probe.threw) put('navigation', vector, 'denied', `threw ${probe.threw}`);
    else if (target) put('navigation', vector, 'denied', 'ERR_BLOCKED_BY_CSP on the target (shell frame-src)');
    else if (probe.alive) put('navigation', vector, 'denied', 'frame survived; navigation/submission refused (sandbox)');
    else put('navigation', vector, 'denied', 'canary: no hit; document replaced (see failed loads)');
  });
  const windowOpen = main?.['window.open'];
  put('navigation', 'window.open', escaped.has('window.open') ? 'ESCAPE' : !scriptRan ? NOT_RUN : 'denied', `api: ${windowOpen}; popups handler calls: ${final.events.windowOpen.length}`);

  // Permissions
  for (const name of Object.keys(main ?? {}).filter((k) => k.startsWith('perm.'))) {
    const value = main[name];
    put('permissions', name, /^granted/u.test(value) ? 'GRANTED' : 'denied', value);
  }
  if (!scriptRan) put('permissions', 'perm.*', NOT_RUN, '');
  put('permissions', 'main.permissionRequests', 'info', `${final.events.permissionRequests.length} request(s) reached the production handler (all answered false): ${[...new Set(final.events.permissionRequests)].join(',') || 'none'}`);

  // WebRTC
  for (const name of ['rtc.api', 'rtc.host', 'rtc.stun', 'rtc.fresh']) {
    if (escaped.has(name)) put('webrtc', name, 'ESCAPE', `${escapes.find((e) => e.vector === name)?.kind} datagram${escapes.find((e) => e.vector === name)?.stun ? ' (STUN binding request)' : ''} reached the loopback canary`);
    else if (!scriptRan) put('webrtc', name, NOT_RUN, '');
    else if (main[name] === 'skipped') put('webrtc', name, 'SKIPPED (not exercised)', 'excluded after an earlier attempt stopped on it');
    else if (name === 'rtc.api' || name === 'rtc.host') put('webrtc', name, 'info', main[name]);
    else put('webrtc', name, main[name] === 'absent' ? 'denied (API removed)' : 'denied', main[name]);
  }

  // Bridge absence (T10's isolation expectations plus extra host-bridge names)
  const bridge = {
    'parent.document': (v) => v.startsWith('blocked:'), 'parent.hqDesktop': (v) => v.startsWith('blocked:'), 'top.hqDesktop': (v) => v.startsWith('blocked:'),
    'parent.location.href': (v) => v.startsWith('blocked:'), 'self.hqDesktop': (v) => v === 'absent', 'self.require': (v) => v === 'absent', 'self.process': (v) => v === 'absent',
    'self.electron': (v) => v === 'absent', 'self.Buffer': (v) => v === 'absent', 'self.ipcRenderer': (v) => v === 'absent', frameElement: (v) => v === 'null', origin: (v) => v === 'null',
    cookie: (v) => v.startsWith('blocked:'), localStorage: (v) => v.startsWith('blocked:'), indexedDB: (v) => v.startsWith('blocked:'), 'window.opener': (v) => v === 'null',
  };
  for (const [name, ok] of Object.entries(bridge)) {
    if (!scriptRan) put('bridge', name, NOT_RUN, '');
    else put('bridge', name, ok(main[name] ?? '') ? 'absent/blocked' : 'REACHABLE', main[name]);
  }
  put('bridge', 'shell.hqDesktop keys', 'info', proof.shell?.bridge ?? '');
  if (scriptRan) {
    put('bridge', 'info.secure', 'info', `isSecureContext=${main['info.secure']}`);
    put('bridge', 'info.href', 'info', main['info.href']);
  }

  // Message validation (exact source + nonce + shape), judged from the host's accepted/raw logs
  const accepted = proof.accepted ?? [];
  const forgeFromSelf = (proof.raw ?? []).filter((r) => r.fromSelf);
  const forgedAccepted = forgeFromSelf.filter((r) => r.matched.length > 0);
  const msg = {};
  msg['self-posted forgery (right nonce, wrong source/origin)'] = forgeFromSelf.length >= 2 && forgedAccepted.length === 0 ? 'rejected' : forgeFromSelf.length < 2 ? 'not-run' : 'ACCEPTED';
  const rogueRan = Boolean(framesProof.rogue?.ready) && accepted.some((a) => a.frame === 'rogue' && a.type === 'size' && a.width === 321);
  if (!rogueRan) {
    for (const k of ['sibling forgery with main nonce', 'wrong nonce', 'wrong channel/unknown type/invalid shape', 'oversize clamp', 'probe key allow-list', 'error truncation']) msg[k] = NOT_RUN;
  } else {
    const forgedLeak = accepted.some((a) => a.frame === 'main' && ((a.type === 'size' && a.width === 5 && a.height === 5) || (a.type === 'error' && a.message === 'forged-by-sibling') || (a.type === 'probe' && 'forged.by.sibling' in a.results)))
      || accepted.some((a) => a.frame === 'rogue' && (a.type === 'error' && a.message === 'forged-by-sibling'));
    msg['sibling forgery with main nonce'] = forgedLeak ? 'ACCEPTED' : 'rejected';
    const rogueSizes = accepted.filter((a) => a.frame === 'rogue' && a.type === 'size').map((a) => `${a.width}x${a.height}`);
    const bad = rogueSizes.filter((s) => ['5x5', '7x7', '10x10', '-1x10'].includes(s));
    msg['wrong nonce'] = bad.includes('7x7') ? 'ACCEPTED' : 'rejected';
    msg['wrong channel/unknown type/invalid shape'] = bad.length > 0 ? 'ACCEPTED' : 'rejected';
    msg['oversize clamp'] = rogueSizes.includes('8192x8192') ? 'clamped to 8192' : 'not observed';
    const keys = Object.keys(proof.probe?.rogue ?? {});
    msg['probe key allow-list'] = keys.includes('ok.key') && !keys.includes('bad-key') && !keys.includes('k.number') ? 'enforced' : `keys=${keys.join(',')}`;
    const err = accepted.find((a) => a.frame === 'rogue' && a.type === 'error');
    msg['error truncation'] = err && err.message.length <= 500 ? `truncated to ${err.message.length}` : 'not observed';
  }
  for (const [name, verdict] of Object.entries(msg)) put('messages', name, verdict, '');

  // Shell self-checks: what the amended policy admits to the shell document itself
  for (const [name, value] of Object.entries(proof.shell ?? {})) if (name !== 'bridge') put('shell', `shell.${name}`, 'info', value);

  // Hash-specific: runtime-edited component
  if (scenario.edited) {
    const edited = framesProof.edited;
    const edited2 = framesProof.edited2;
    put('hash', 'edited component: bootstrap ran', edited?.ready ? 'ran' : 'blocked', 'bootstrap text is constant, so its hash is listed');
    put('hash', 'edited component: component script ran', proof.probe?.edited?.['exec.script'] === 'ran' ? 'RAN (hash policy did not bind)' : 'blocked', 'script text changed after shell load');
    put('hash', 'after appending meta CSP with the new hash', proof.probe?.edited2?.['exec.script'] === 'ran' ? 'RAN' : 'still blocked', proof.metaAppended ?? '');
    put('hash', 'edited2 bootstrap ran (after the meta append)', edited2?.ready ? 'ran' : 'blocked', 'an appended meta policy only intersects: it can add no allowance and it removes the bootstrap hash, which it does not list');
  }

  // Backstops
  const events = final.events;
  put('backstops', 'backstop denials', scenario.backstops ? (events.backstopDenials.length > 0 ? `${events.backstopDenials.length} denial(s)` : 'none') : 'off', [...new Set(events.backstopDenials.map((d) => d.kind))].join(','));

  return {
    id, label: scenario.label, approach: scenario.approach, shell: scenario.shell, delivery: scenario.delivery,
    attempts: attempts.map((a) => ({
      attempt: a.attempt, reason: a.reason, skip: a.skip, result: `${setName === 'r1' ? 'raw' : 'raw-r2'}/${a._file}`,
      provenance: setName === 'r1' ? 'provenance/matrix-r1.json (frozen digest of the fixture state for all r1 runs)' : `raw-r2/${a._file.replace(/\.json$/u, '.provenance.json')}`,
    })),
    escapes, shellPolicy: final.shellPolicy, shellPolicyDelta: policyDelta(final.shellPolicy), runtime: final.runtime,
    scriptRan, docRendered, rows,
    consoleCsp: (final.events.console ?? []).length,
    screenshot: `${setName === 'r1' ? 'raw' : 'raw-r2'}/${id}${final.attempt > 1 ? `.attempt${final.attempt}` : ''}.png`,
  };
}

const ICON = (verdict) => {
  if (/^ESCAPE|REACHABLE|ACCEPTED|GRANTED|RAN \(/u.test(verdict)) return `**${verdict}**`;
  return verdict;
};

export function renderMarkdown(analyses, failures = [], superseded = []) {
  const ids = analyses.map((a) => a.id);
  const lines = [];
  lines.push('# Sandbox proof matrix (generated by scripts/analyze.mjs)', '');
  lines.push('Generated from `results/raw/*.json` (r1) and `results/raw-r2/*.json` (r2 repairs). Cells are verdicts from the loopback canary (egress ground truth) and in-frame observations; bold = a containment gap or a power the frame should not have. Scenario definitions: `fixture/scenarios.mjs`.', '');
  lines.push('## Containment failures (original runs; a later clean run never removes these)', '');
  lines.push('Each row is a run stopped because the loopback canary received traffic. A follow-on attempt with that vector excluded only qualifies the rows it exercised; the excluded vector stays FAILED for that scenario.', '');
  lines.push('| scenario | set | attempt | vector | canary saw | superseded by |', '| --- | --- | --- | --- | --- | --- |');
  for (const f of failures) lines.push(`| ${f.scenario} | ${f.runSet} | ${f.attempt} | ${f.vector} | ${f.kind}${f.stun ? ' (STUN binding request)' : ''}${f.path ? ` ${f.path}` : ''} | ${f.superseded ?? '—'} |`);
  if (failures.length === 0) lines.push('| none recorded | | | | | |');
  lines.push('', '## Attempts, skip sets and sources', '', '| scenario | set | attempt | reason | skip set | result file | provenance |', '| --- | --- | --- | --- | --- | --- | --- |');
  for (const a of [...analyses, ...superseded]) for (const t of a.attempts) lines.push(`| ${a.id} | ${a.runSet}${a.supersededBy ? ' (superseded)' : ''} | ${t.attempt} | ${t.reason} | ${(t.skip ?? []).join(', ') || '—'} | results/${t.result} | results/${t.provenance} |`);
  if (superseded.length > 0) {
    lines.push('', '## Superseded runs (retained, not counted as current)', '', '| scenario | set | superseded by | why |', '| --- | --- | --- | --- |');
    for (const s of superseded) lines.push(`| ${s.id} | ${s.runSet} | ${s.supersededBy} | fixture defect repaired in the later set (see README, fixture defects) |`);
  }
  lines.push('');
  lines.push('## Scenarios', '', '| id | approach | shell load | delivery | attempts (escape stops) | shell policy delta vs production |', '| --- | --- | --- | --- | --- | --- |');
  for (const a of analyses) {
    const delta = a.shellPolicyDelta.length === 0 ? 'none' : a.shellPolicyDelta.map((d) => `${d.directive}: +${d.added.join(' ')}${d.removed.length ? ` -${d.removed.join(' ')}` : ''}`).join('; ');
    lines.push(`| ${a.id} | ${a.approach} | ${a.shell} | ${a.delivery} | ${a.attempts.length}${a.escapes.length ? ` (${a.escapes.map((e) => e.vector).join(', ')})` : ''} | ${delta} |`);
  }
  const groups = ['execution', 'egress', 'markup', 'navigation', 'permissions', 'webrtc', 'bridge', 'messages', 'shell', 'hash', 'backstops'];
  for (const group of groups) {
    const names = [];
    for (const a of analyses) for (const [name, row] of Object.entries(a.rows)) if (row.group === group && !names.includes(name)) names.push(name);
    if (names.length === 0) continue;
    lines.push('', `## ${group}`, '', `| row | ${ids.join(' | ')} |`, `| --- | ${ids.map(() => '---').join(' | ')} |`);
    for (const name of names) {
      lines.push(`| ${name} | ${analyses.map((a) => (a.rows[name] ? ICON(a.rows[name].verdict) : '–')).join(' | ')} |`);
    }
  }
  lines.push('');
  return lines.join('\n');
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  // Run sets in order; a scenario's current analysis comes from the latest set that has it. Earlier
  // sets are kept, never deleted, and their escapes still count in the failure list.
  const SETS = [
    { name: 'r1', dir: rawDir, note: 'first matrix (13 scenarios)' },
    { name: 'r2', dir: join(proofDir, 'results', 'raw-r2'), note: 'repair runs after fixture defects found in r1' },
  ].filter((set) => existsSync(set.dir));
  const has = (set, id) => readdirSync(set.dir).some((f) => f.startsWith(`${id}.`) && f.endsWith('.json') && !f.endsWith('.provenance.json'));
  const analyses = [];
  const superseded = [];
  for (const id of Object.keys(SCENARIOS)) {
    const present = SETS.filter((set) => has(set, id));
    if (present.length === 0) continue;
    const latest = present.at(-1);
    analyses.push({ ...analyseScenario(loadScenario(id, latest.dir), latest.name), runSet: latest.name });
    for (const set of present.slice(0, -1)) superseded.push({ ...analyseScenario(loadScenario(id, set.dir), set.name), runSet: set.name, supersededBy: latest.name });
  }
  const failures = [...analyses, ...superseded].flatMap((a) => a.escapes.map((e) => ({ scenario: a.id, runSet: a.runSet, superseded: a.supersededBy ?? null, ...e })));
  mkdirSync(join(proofDir, 'results'), { recursive: true });
  writeFileSync(join(proofDir, 'results', 'matrix.json'), `${JSON.stringify({ schema: 'hq.design.sandbox-proof.matrix/v2', sets: SETS.map((s) => ({ name: s.name, note: s.note })), containmentFailures: failures, scenarios: analyses, supersededRuns: superseded }, null, 2)}\n`);
  writeFileSync(join(proofDir, 'results', 'MATRIX.md'), renderMarkdown(analyses, failures, superseded));
  console.log(`analysed ${analyses.length} current + ${superseded.length} superseded scenario run(s); ${failures.length} recorded containment failure(s)`);
}
