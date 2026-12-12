// Seeded driver for the CLI's write contract over a lossy transport. It runs
// against any backend that speaks the Planner API: the in-memory stand-in for
// the ordinary suite, the real service for the opt-in E2E.
//
// Each step runs one CLI command while one request of that command meets one
// transport fault: refused, lost before or after the service applied it, timed
// out, answered 5xx, answered with something that is not the documented reply.
// The oracle is the service itself: its state version, read on a clean
// connection before and after, steps once for every applied change.
//
// Properties, after every step:
// - the result is the documented envelope, and its exit code and effect agree;
// - effect is the truth: `none` and `replayed` changed nothing, `applied` and
//   `partial` changed exactly what they list, `unknown` is only ever said when
//   the request may have been sent;
// - a write is sent at most once, after a version read, with the caller's
//   intent file already holding the exact request;
// - an unknown outcome reconciles to exactly once: `planner replay` (or a
//   batch resume) applies what was lost and never repeats what was applied.
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { run } from '../src/cli.ts';
import { schemas } from '../src/commands.ts';
import { conforms, failure } from '../src/schema.ts';
import { Rng, context } from './property-support.mjs';

const json = (body, status = 200, headers = {}) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json', ...headers } });
const broken = code => Object.assign(new TypeError('fetch failed'), { cause: Object.assign(new Error(code), { code }) });
const never = () => new Promise(() => {});
// A real request never completes within the caller's turn of the event loop. Yielding here keeps that true
// for an in-memory backend too (the intent-file writer, for one, tidies its signal handlers between turns).
const turn = async () => { for (let i = 0; i < 2; i++) await new Promise(resolve => setImmediate(resolve)); };
// What happens to the one request a fault meets. `delivered`: the service received and acted on it.
// `sent`: whether the request may have left this machine; when it did not, the CLI may promise that nothing changed.
export const FAULTS = {
  refused: { delivered: false, sent: false, code: 'connection_refused', act: async () => { throw broken('ECONNREFUSED'); } },
  dns: { delivered: false, sent: false, code: 'dns_failure', act: async () => { throw broken('ENOTFOUND'); } },
  forbidden: { delivered: false, sent: false, code: 'access_refused', act: async () => json({ error: 'forbidden', message: 'Refused.' }, 403) },
  misdirected: { delivered: false, sent: false, code: 'access_refused', act: async () => json({ error: 'bad_host', message: 'Refused.' }, 421) },
  lost_request: { delivered: false, sent: true, code: 'network_error', act: async () => { throw broken('ECONNRESET'); } },
  lost_response: { delivered: true, sent: true, code: 'network_error', act: async deliver => { await deliver(); throw broken('ECONNRESET'); } },
  timeout_before: { delivered: false, sent: true, code: 'timeout', slow: true, act: never },
  timeout_after: { delivered: true, sent: true, code: 'timeout', slow: true, act: async deliver => { await deliver(); return never(); } },
  error_before: { delivered: false, sent: true, code: 'service_unavailable', act: async () => json({ error: 'server_error', message: 'Failed.' }, 500) },
  error_after: { delivered: true, sent: true, code: 'service_unavailable', act: async deliver => { await deliver(); return json({ error: 'server_error', message: 'Failed.' }, 502); } },
  garbled_after: { delivered: true, sent: true, code: 'bad_response', act: async deliver => { await deliver(); return new Response('{"item": ', { status: 200, headers: { 'content-type': 'application/json' } }); } },
  wrong_shape_after: { delivered: true, sent: true, code: 'bad_response', act: async deliver => { await deliver(); return json({ ok: true }); } },
  not_json_after: { delivered: true, sent: true, code: 'bad_response', act: async deliver => { await deliver(); return new Response('<html>ok</html>', { status: 200, headers: { 'content-type': 'text/html' } }); } },
  oversize_after: { delivered: true, sent: true, code: 'response_too_large', act: async deliver => { await deliver(); return json({ ok: true }, 200, { 'content-length': '9000000' }); } },
  // The true answer, labelled as something other than JSON: it is refused unread.
  mislabelled_after: { delivered: true, sent: true, code: 'bad_response', act: async deliver => { const real = await deliver(); return new Response(await real.text(), { status: real.status, headers: { 'content-type': 'text/plain' } }); } },
  redirect: { delivered: false, sent: true, code: 'redirect_refused', act: async () => new Response(null, { status: 302, headers: { location: 'http://127.0.0.1:9/' } }) },
};
const STATUSES = ['inbox', 'considering', 'next', 'active', 'on_hold', 'done', 'dropped'];
const WEIGHTS = { create: 14, create_refused: 3, update: 10, update_stale: 4, update_missing: 2, move: 8, move_wrong_anchor: 3, archive: 4, restore: 3, reviewed: 3, settings: 4,
  batch_atomic: 6, batch_sequential: 8, read_status: 3, read_list: 3, read_get: 2 };
const READS = ['read_status', 'read_list', 'read_get'];
const NEEDS_ITEM = ['update', 'update_stale', 'move', 'move_wrong_anchor', 'archive', 'restore', 'reviewed', 'read_get'];

/** One CLI invocation over a transport that lets every request through except the one the fault names. */
async function invoke(backend, argv, fault, intentFile, wait = false) {
  const calls = [];
  const seen = { write: 0, version: 0, read: 0 };
  let pending = Promise.resolve();
  const fetch = (url, init) => {
    const path = new URL(url).pathname, mutating = init.method !== 'GET';
    const call = { method: init.method, path, headers: init.headers, body: init.body, mutating, hit: false, dry: mutating && path === '/api/items/batch' && JSON.parse(init.body).dry_run === true,
      options: [init.redirect, init.credentials] };
    calls.push(call);
    // The caller's intent file must hold this request before it leaves.
    if (mutating && intentFile && !call.dry) { try { call.intent = JSON.parse(readFileSync(intentFile, 'utf8')); } catch { call.intent = null; } }
    const deliver = () => { const sent = backend.deliver(url, { method: init.method, headers: init.headers, body: init.body }); pending = pending.then(() => sent.then(() => {}, () => {})); return sent; };
    const role = mutating ? 'write' : path === '/api/version' ? 'version' : 'read';
    call.hit = fault !== undefined && role === fault.on && seen[role]++ === fault.at;
    // Under a timeout fault only the faulted request may take time: the others answer within the caller's
    // turn, so the short timeout can never fire on them and the outcome does not depend on the machine's speed.
    if (fault && FAULTS[fault.kind].slow && !wait) return call.hit ? FAULTS[fault.kind].act(deliver) : deliver();
    return turn().then(() => call.hit ? FAULTS[fault.kind].act(deliver) : deliver());
  };
  const outcome = await run(argv, { env: { HQ_PLANNER_URL: backend.origin }, clock: () => new Date('2026-11-01T03:30:00Z'), fetch });
  await pending; // a request that timed out on the CLI side may still be on its way to the service
  return { ...outcome, calls };
}

const OUTPUT_SCHEMAS = new Map(schemas().map(entry => [entry.id, entry.output]));
const USAGE_FAILURE_SCHEMA = failure('hq.usage');

/** The documented envelope: schema, exit code and effect agree with each other. */
function checkEnvelope(exitCode, result, why) {
  assert.equal(conforms(OUTPUT_SCHEMAS.get(result.command) ?? USAGE_FAILURE_SCHEMA, result), true, `${why}\nresult does not match the published schema: ${JSON.stringify(result).slice(0, 600)}`);
  assert.equal(result.ok, exitCode === 0, why);
  assert.ok(Number.isInteger(exitCode) && exitCode >= 0 && exitCode <= 8, why);
  const effects = exitCode === 0 ? ['none', 'applied', 'replayed'] : exitCode === 7 ? ['unknown'] : exitCode === 8 ? ['partial'] : ['none'];
  assert.ok(effects.includes(result.effect), `${why}\nexit ${exitCode} with effect ${result.effect}`);
  assert.equal(JSON.stringify(result).includes('\n'), false, why);
}

export async function drive({ seed, steps, backend, scratch, coverage, timeoutMs = 5 }) {
  const rng = new Rng(seed);
  const trace = [];
  let serial = 0, applied = 0;
  const titles = new Map(); // title of every logical create -> whether the service should hold it
  const file = (name, value) => { const path = scratch.path(`${seed}-${++serial}-${name}`); if (value !== undefined) writeFileSync(path, JSON.stringify(value)); return path; };
  const begin = (await backend.state()).state_version;

  for (let step = 0; step < steps; step++) {
    const before = await backend.state();
    const live = before.items.filter(item => item.archived_at === null);
    let kind = rng.weighted(WEIGHTS);
    if (NEEDS_ITEM.includes(kind) && !before.items.length || kind === 'move_wrong_anchor' && live.length < 2 || kind === 'restore' && live.length === before.items.length) kind = 'create';
    const target = kind === 'restore' ? rng.pick(before.items.filter(item => item.archived_at !== null)) : before.items.length ? rng.pick(live.length ? live : before.items) : undefined;
    const title = `S${seed}-${step}-${kind}`;
    const requestId = rng.chance(0.8) ? `s${seed}-step-${step}-${String(rng.int(1e6)).padStart(6, '0')}` : undefined;
    const read = READS.includes(kind);
    // What the service does with the request when it arrives intact.
    let argv, answer = { exit: 0, changes: 1 }, batch;
    if (kind === 'create') argv = ['planner', 'items', 'create', '--title', title, ...(rng.chance(0.4) ? ['--area', rng.pick(['Home', 'Deep Work'])] : []), ...(rng.chance(0.4) ? [`--status=${rng.pick(STATUSES)}`] : []), ...(rng.chance(0.3) ? ['--notes', 'first line\nsecond line'] : [])];
    else if (kind === 'create_refused') { argv = ['planner', 'items', 'create', '--title', title, '--area', 'bell\u0007area']; answer = { exit: 3, code: 'validation_error', changes: 0 }; }
    else if (kind === 'update') argv = ['planner', 'items', 'update', target.id, '--revision', String(target.revision), '--title', title];
    else if (kind === 'update_stale') { argv = ['planner', 'items', 'update', target.id, '--revision', String(target.revision + rng.pick([1, 7])), '--title', title]; answer = { exit: 4, code: 'revision_conflict', changes: 0 }; }
    else if (kind === 'update_missing') { argv = ['planner', 'items', 'update', 'missing-item-01', '--revision', '1', '--title', title]; answer = { exit: 5, code: 'not_found', changes: 0 }; }
    else if (kind === 'move') {
      const status = rng.pick(STATUSES), anchors = live.filter(item => item.status === status && item.id !== target.id);
      argv = ['planner', 'items', 'move', target.id, '--revision', String(target.revision), '--status', status, ...(anchors.length && rng.chance(0.6) ? [rng.pick(['--after-id', '--before-id']), rng.pick(anchors).id] : rng.chance(0.5) ? ['--place', rng.pick(['top', 'bottom'])] : [])];
    } else if (kind === 'move_wrong_anchor') {
      const anchor = rng.pick(live.filter(item => item.id !== target.id));
      argv = ['planner', 'items', 'move', target.id, '--revision', String(target.revision), '--status', rng.pick(STATUSES.filter(status => status !== anchor.status)), '--after-id', anchor.id];
      answer = { exit: 4, code: 'order_conflict', changes: 0 };
    } else if (['archive', 'restore', 'reviewed'].includes(kind)) argv = ['planner', 'items', kind, target.id, '--revision', String(target.revision)];
    else if (kind === 'settings') argv = ['planner', 'settings', 'set', ...(rng.chance(0.5) ? ['--stale-days', String(rng.between(1, 365))] : ['--week-start', rng.pick(['sun', 'mon'])])];
    else if (kind.startsWith('batch')) {
      batch = Array.from({ length: rng.between(2, 4) }, (_, index) => ({ title: `${title}-${index}`, ...(rng.chance(0.5) ? { client_key: `key-${index}` } : {}) }));
      argv = ['planner', 'items', 'create-batch', '--spec-file', file('spec.json', { schema: 'hq.planner.batch-create/v1', board: 'planner:main', items: batch }), ...(kind === 'batch_sequential' ? ['--mode', 'sequential'] : [])];
      answer = { exit: 0, changes: kind === 'batch_sequential' ? batch.length : 1 };
    } else { argv = kind === 'read_status' ? ['planner', 'status'] : kind === 'read_list' ? ['planner', 'items', 'list', '--archive', 'all'] : ['planner', 'items', 'get', target.id]; answer = { exit: 0, changes: 0 }; }
    const intentFile = !read && rng.chance(0.5) ? file('intent.json') : undefined;
    if (requestId && !read) argv.push('--request-id', requestId);
    if (intentFile) argv.push('--intent-file', intentFile);

    // One fault for one request of this command, or none.
    let fault;
    if (rng.chance(0.55)) {
      const name = rng.pick(Object.keys(FAULTS));
      const sends = kind === 'batch_sequential' ? batch.length : kind === 'batch_atomic' ? 2 : 1;
      // A sequential batch reads the version before each item, and its last item decides whether a resume has anything left to apply.
      const sequential = kind === 'batch_sequential';
      fault = read ? { kind: name, on: 'read', at: 0 } : rng.chance(sequential ? 0.3 : 0.15) ? { kind: name, on: 'version', at: sequential ? rng.int(batch.length) : 0 }
        : { kind: name, on: 'write', at: sequential && rng.chance(0.4) ? sends - 1 : rng.int(sends) };
      if (kind === 'read_status') fault.on = 'version';
      if (FAULTS[name].slow) argv.push('--timeout-ms', String(timeoutMs));
    }
    trace.push(`${step}: ${JSON.stringify(argv)}${fault ? ` with ${fault.kind} on ${fault.on} ${fault.at}` : ''}`);
    const why = context(seed, step, trace);
    const { exitCode, result, calls } = await invoke(backend, argv, fault, intentFile, timeoutMs >= 100);
    const after = await backend.state();
    const delta = after.state_version - before.state_version;
    checkEnvelope(exitCode, result, why);
    coverage.hit(`op:${kind}`); coverage.hit(`exit:${exitCode}`); coverage.hit(`effect:${result.effect}`);
    if (fault) coverage.hit(`fault:${fault.kind}`);

    // No request follows a redirect or carries ambient credentials.
    for (const call of calls) assert.deepEqual(call.options, ['manual', 'omit'], `${why}\n${call.method} ${call.path} was sent with redirect ${call.options[0]}, credentials ${call.options[1]}`);
    // A write is never sent twice, never before a version read, never without its intent on disk.
    const sent = calls.filter(call => call.mutating);
    assert.ok(sent.length <= (kind === 'batch_sequential' ? batch.length : kind === 'batch_atomic' ? 2 : read ? 0 : 1), `${why}\n${sent.length} writes were sent`);
    assert.equal(new Set(sent.filter(call => !call.dry).map(call => call.headers['X-Request-Id'])).size, sent.filter(call => !call.dry).length, `${why}\na request ID was sent twice`);
    if (sent.length) assert.deepEqual([calls[0].method, calls[0].path], ['GET', '/api/version'], `${why}\na write was sent before the version read`);
    for (const call of sent.filter(c => c.intent !== undefined)) {
      assert.notEqual(call.intent, null, `${why}\nthe intent file was not on disk when the request left`);
      const replay = call.intent.schema === 'hq.planner.replay/v1' ? call.intent : call.intent.replay;
      assert.deepEqual([replay.request_id, replay.body_b64, replay.method, replay.path], [call.headers['X-Request-Id'], Buffer.from(call.body).toString('base64'), call.method, call.path], `${why}\nthe intent file did not hold the request that was sent`);
      coverage.hit('intent:on_disk_before_send');
    }
    if (intentFile && sent.some(call => !call.dry)) assert.deepEqual(JSON.parse(readFileSync(intentFile, 'utf8')), result, `${why}\nthe intent file does not hold the final result`);

    // What the CLI must report, from what happened to the request the fault met.
    const hit = calls.find(call => call.hit);
    const spec = hit ? FAULTS[fault.kind] : undefined;
    const done = !batch || kind === 'batch_atomic' ? 0 : sent.filter(call => !call.hit).length; // sequential items created before the faulted one
    let expected, changes;
    if (!hit) { expected = { exit: answer.exit, code: answer.code, effect: answer.exit === 0 ? (answer.changes ? 'applied' : 'none') : 'none' }; changes = answer.changes; }
    else if (!hit.mutating) {
      // A failed read changed nothing. Before a write it is reported as the version read that it was.
      const preread = !read;
      expected = { exit: preread && done ? 8 : 6, code: preread ? 'version_unavailable' : spec.code, effect: preread && done ? 'partial' : 'none' }; changes = done;
    } else if (hit.dry) { expected = { exit: 6, code: spec.code, effect: 'none' }; changes = 0; }
    else {
      const landed = spec.delivered && answer.exit === 0 ? 1 : 0;
      expected = spec.sent ? { exit: 7, code: spec.code, effect: 'unknown' } : { exit: done ? 8 : 6, code: spec.code, effect: done ? 'partial' : 'none' };
      changes = done + landed;
    }
    assert.deepEqual({ exit: exitCode, code: result.error?.code, effect: result.effect }, { exit: expected.exit, code: expected.code, effect: expected.effect }, `${why}\n${JSON.stringify(result).slice(0, 700)}`);
    assert.equal(delta, changes, `${why}\nthe service applied ${delta} change(s), the request accounts for ${changes}; the CLI reported effect ${result.effect}`);
    if (result.effect === 'none' || result.effect === 'replayed') assert.equal(delta, 0, `${why}\neffect ${result.effect} but the service changed`);
    if (exitCode === 7) {
      const failed = sent.find(call => call.hit);
      assert.deepEqual([result.replay?.request_id, result.replay?.body_b64], [failed.headers['X-Request-Id'], Buffer.from(failed.body).toString('base64')], `${why}\nthe replay document is not the request that was sent`);
      assert.ok(result.replay.sent_after_version <= before.state_version + done, why);
      if (!batch) assert.equal(typeof result.error.details.hint, 'string', why);
    }
    if (batch) {
      const statuses = (result.data ?? result.error.details.batch)?.results.map(entry => entry.status);
      if (statuses) {
        assert.match(statuses.join(' '), /^(created ?)*((failed|unknown) ?)?(not_attempted ?)*$|^((failed|unknown) ?)+$/, `${why}\nbatch progress is not a prefix: ${statuses}`);
        if (kind === 'batch_sequential') assert.equal(statuses.filter(status => status === 'created').length, done, why);
        // The item the fault met: unknown with the exact request to replay when it may have been sent, failed when
        // it was refused, untouched when its version read failed. In an atomic batch every item shares the outcome.
        const open = (result.data ?? result.error.details.batch).results[done];
        if (kind === 'batch_sequential' && exitCode === 7) assert.deepEqual([open.status, open.replay?.request_id, open.replay?.body_b64], ['unknown', result.replay.request_id, result.replay.body_b64], `${why}\nthe item in flight is not marked unknown with its replay document`);
        if (kind === 'batch_sequential' && [6, 8].includes(exitCode)) assert.equal(open.status, hit.mutating ? 'failed' : 'not_attempted', `${why}\n${JSON.stringify(open).slice(0, 300)}`);
        if (kind === 'batch_atomic' && exitCode !== 0) assert.deepEqual([...new Set(statuses)], [exitCode === 7 ? 'unknown' : 'failed'], why);
        if (exitCode !== 0) coverage.hit(`batch_item:${open.status}`);
      }
    }
    applied += delta;
    // Once reconciled below, a create the service accepts exists unless the CLI could promise it was never sent.
    for (const name of batch ? batch.map(item => item.title) : kind.startsWith('create') ? [title] : []) titles.set(name, answer.exit === 0 && [0, 7, 8].includes(exitCode));

    // Reconcile whatever was left unknown or partial, on a clean connection, and hold it to exactly once.
    if (kind === 'batch_sequential' && (exitCode === 7 || exitCode === 8)) {
      const resumed = await invoke(backend, ['planner', 'items', 'create-batch', '--resume-from', file('prior.json', result)], undefined, undefined);
      const settled = await backend.state();
      checkEnvelope(resumed.exitCode, resumed.result, why);
      assert.equal(resumed.exitCode, 0, `${why}\nresume failed: ${JSON.stringify(resumed.result).slice(0, 600)}`);
      assert.equal(settled.state_version - before.state_version, batch.length, `${why}\nafter resume the batch is not applied exactly once`);
      assert.deepEqual(resumed.result.data.results.map(entry => entry.status).filter(status => !['created', 'replayed'].includes(status)), [], why);
      assert.equal(resumed.result.effect, settled.state_version > after.state_version ? 'applied' : 'replayed', why);
      applied += settled.state_version - after.state_version;
      coverage.hit(`resume:${resumed.result.effect}`); coverage.hit(exitCode === 8 ? 'resume:after_partial' : 'resume:after_unknown');
    } else if (exitCode === 7) {
      const request = file('unknown.json', result);
      const landed = delta > 0;
      // The request is bound to the service it was sent to: no other endpoint is asked to apply it.
      if (rng.chance(0.2)) {
        const elsewhere = await invoke(backend, ['planner', 'replay', '--request-file', request, '--planner-url', rng.pick(['https://other.example', 'http://127.0.0.1:9'])], undefined, undefined);
        assert.deepEqual([elsewhere.exitCode, elsewhere.result.error?.code, elsewhere.result.effect, elsewhere.calls.length], [2, 'usage_error', 'none', 0], `${why}\na replay was accepted for another endpoint: ${JSON.stringify(elsewhere.result).slice(0, 400)}`);
        coverage.hit('replay:other_endpoint_refused');
      }
      if (rng.chance(0.5)) {
        const looked = await invoke(backend, ['planner', 'replay', '--request-file', rng.chance(0.5) && intentFile ? intentFile : request, '--check'], undefined, undefined);
        checkEnvelope(looked.exitCode, looked.result, why);
        assert.deepEqual([looked.exitCode, looked.result.data?.outcome, looked.result.effect], landed ? [0, 'replayed', 'replayed'] : [0, 'not_applied', 'none'], `${why}\ncheck: ${JSON.stringify(looked.result).slice(0, 500)}`);
        assert.equal((await backend.state()).state_version, after.state_version, `${why}\n--check changed the service`);
        coverage.hit(`check:${looked.result.data.outcome}`);
      }
      // The reconciling request can be lost too; it is then unknown again and replayed again.
      let again = rng.chance(0.25) ? { kind: rng.pick(['lost_request', 'lost_response', 'error_after']), on: 'write', at: 0 } : undefined;
      let replayed = await invoke(backend, ['planner', 'replay', '--request-file', request], again, undefined);
      if (again) {
        assert.deepEqual([replayed.exitCode, replayed.result.effect], [7, 'unknown'], `${why}\nlost replay: ${JSON.stringify(replayed.result).slice(0, 500)}`);
        coverage.hit('replay:lost_again');
        replayed = await invoke(backend, ['planner', 'replay', '--request-file', file('unknown-again.json', replayed.result)], undefined, undefined);
      }
      const settled = await backend.state();
      checkEnvelope(replayed.exitCode, replayed.result, why);
      const total = settled.state_version - before.state_version;
      if (answer.exit === 0) {
        assert.equal(replayed.exitCode, 0, `${why}\nreplay failed: ${JSON.stringify(replayed.result).slice(0, 600)}`);
        assert.equal(total, answer.changes, `${why}\nafter replay the request is not applied exactly once (${total} changes)`);
        const first = landed || again && FAULTS[again.kind].delivered ? 'replayed' : 'applied_now';
        assert.deepEqual([replayed.result.data.outcome, replayed.result.effect], [first, first === 'replayed' ? 'replayed' : 'applied'], why);
        coverage.hit(`replay:${first}`);
      } else {
        // The service refuses the request itself, so the outcome is now known: nothing was applied.
        assert.deepEqual([replayed.exitCode, replayed.result.error.code, replayed.result.effect, total], [answer.exit, answer.code, 'none', 0], `${why}\n${JSON.stringify(replayed.result).slice(0, 500)}`);
        coverage.hit('replay:refused');
      }
      applied += settled.state_version - after.state_version;
    }
  }

  // Every logical create is in the service exactly once, or not at all when it was refused.
  const end = await backend.state();
  assert.equal(end.state_version - begin, applied, `seed ${seed}: the state version does not match the changes accounted for`);
  const held = new Map();
  for (const item of end.items) held.set(item.title, (held.get(item.title) ?? 0) + 1);
  for (const [title, expected] of titles) {
    // An update may have renamed a created item; a title that is gone was not duplicated either.
    assert.ok((held.get(title) ?? 0) <= 1, `seed ${seed}: "${title}" was created ${held.get(title)} times`);
    if (!expected) assert.equal(held.get(title) ?? 0, 0, `seed ${seed}: "${title}" exists although its create was refused`);
  }
  return { trace, version: end.state_version };
}
