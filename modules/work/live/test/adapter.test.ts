import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { boardColumns } from '../../board/moves';
import {
  createFixturePlanner, createWorkStore, HQ_REFERENCES_FEATURE, MAX_REMEMBERED_REQUESTS, PLANNER_PORT_KEYS, PLANNER_RECOVERY_KEYS, REPLAY_FEATURE,
  type Item,
} from '../../core';
import { clock, describePlannerPortConformance, ids, rid } from '../../core/test/port-conformance';
import { createLivePlanner, createPlannerLive, createPlannerLivePort, UNRESOLVED_LIMIT } from '../adapter';
import type { PlannerTransport, ServiceResponse, WorkMutationCall, WorkParams, WorkRoute } from '../transport';
import { encodeWrite, failure, fixtureTransport } from './support';

// The live adapter over a transport backed by the one fixture Planner, answering in the service's wire shapes. Every
// effect is in memory and synthetic.

async function live(options: { features?: string[]; replay?: boolean; items?: Item[] } = {}) {
  const features = [...(options.replay === false ? [] : [REPLAY_FEATURE]), ...(options.features ?? [])];
  const fixture = createFixturePlanner({ now: clock(), newId: ids(), features, ...(options.items ? { items: options.items } : {}) });
  const wire = fixtureTransport(fixture);
  const planner = createPlannerLive(wire.transport);
  await planner.port.snapshot();
  const a = (await planner.port.create({ title: 'A', status: 'next' }, rid())).item!;
  return { fixture, wire, planner, port: planner.port, recovery: planner.recovery, a, device: fixture.port };
}

describePlannerPortConformance('live adapter over the fixture transport (replay-aware)', async ({ features, now, newId }) => {
  const fixture = createFixturePlanner({ now, newId, features: [REPLAY_FEATURE, ...(features ?? [])] });
  const planner = createPlannerLive(fixtureTransport(fixture).transport);
  // As the store's first load does: observe the features and the replay baseline.
  await planner.port.snapshot();
  return { port: planner.port, control: fixture.control, semantics: 'replay-aware' };
});

/** A transport that answers every write with `response`, after serving reads from a small synthetic state. */
function answering(response: ServiceResponse | (() => Promise<ServiceResponse>)) {
  const calls: { route: WorkRoute; params: unknown }[] = [];
  const transport: PlannerTransport = {
    async call(route, params) {
      calls.push({ route, params });
      if (route === 'version') return { ok: true, status: 200, body: { state_version: 4, features: [REPLAY_FEATURE] }, replayed: false };
      return typeof response === 'function' ? response() : response;
    },
  };
  return { transport, calls };
}

/**
 * A transport answering each route from a queue (the last answer repeats), for statuses the fixture Planner never
 * produces. An unscripted route throws, which the adapter reads as a lost answer; tests assert the exact call list.
 */
function scripted(answers: Partial<Record<WorkRoute, ServiceResponse[]>>) {
  const queues = new Map(Object.entries(answers).map(([route, list]) => [route, [...list!]]));
  const calls: { route: WorkRoute; params: unknown }[] = [];
  const transport: PlannerTransport = {
    async call(route, params) {
      calls.push({ route, params: structuredClone(params) });
      const queue = queues.get(route);
      if (!queue?.length) throw new Error(`unscripted call ${route}`);
      return queue.length > 1 ? queue.shift()! : queue[0]!;
    },
  };
  return { transport, calls, routes: () => calls.map((c) => c.route) };
}

const CURRENT = {
  id: 'item00000001', revision: 3, title: 'Current', kind: 'idea', status: 'inbox', motivation: null, horizon: null, priority: null,
  area: null, notes: '', next_steps: [], references: [], dates: [], position: 1024, is_example: false,
  created_at: '2026-01-15T12:00:00Z', updated_at: '2026-01-15T12:00:00Z', archived_at: null, reviewed_at: null,
};
const http = (status: number, body: unknown): ServiceResponse => ({ ok: true, status, body, replayed: false });

describe('the live port surface', () => {
  it('reads a single matching item and rejects invalid ids before calling the bridge', async () => {
    const wire = scripted({ item: [http(200, { item: CURRENT })] });
    const planner = createPlannerLive(wire.transport);
    expect(await failure(planner.item('gone'))).toEqual({ kind: 'not_found' });
    expect(await planner.item(CURRENT.id)).toEqual(CURRENT);
    expect(await failure(planner.item('item00000002'))).toEqual({ kind: 'unavailable', reason: 'incompatible' });
    expect(wire.calls).toEqual([
      { route: 'item', params: { id: CURRENT.id } },
      { route: 'item', params: { id: 'item00000002' } },
    ]);
  });

  it('exposes exactly the Planner API keys, and a recovery of check, apply, release and the intent pair', () => {
    const planner = createPlannerLive(answering(http(500, null)).transport);
    expect(Object.keys(planner.port).sort()).toEqual([...PLANNER_PORT_KEYS].sort());
    // `exportIntent` and `adoptIntent` are the optional members that let a durable queue keep an unresolved intent.
    expect(Object.keys(planner.recovery).sort()).toEqual([...PLANNER_RECOVERY_KEYS, 'exportIntent', 'adoptIntent'].sort());
    expect(Object.keys(createPlannerLivePort(answering(http(500, null)).transport)).sort()).toEqual([...PLANNER_PORT_KEYS].sort());
    expect(createLivePlanner).toBe(createPlannerLive);
  });
});

describe('error mapping (every HTTP answer is ok: true; branch on status)', () => {
  const cases: [string, ServiceResponse, unknown, 'free' | 'unresolved'][] = [
    ['400 with field errors', http(400, { error: 'invalid', message: 'Some fields are invalid.', errors: [{ field: 'title', message: 'Required.' }] }), { kind: 'invalid', errors: [{ field: 'title', message: 'Required.' }] }, 'free'],
    ['400 without field errors', http(400, { error: 'bad_request_id', message: 'Bad request id.' }), { kind: 'invalid', errors: [{ field: 'body', message: 'Bad request id.' }] }, 'free'],
    ['413 too large', http(413, { error: 'too_large', message: 'Too large.' }), { kind: 'invalid', errors: [{ field: 'body', message: 'Too large.' }] }, 'free'],
    ['415 media type', http(415, null), { kind: 'invalid', errors: [{ field: 'body', message: 'The Planner refused the request (415).' }] }, 'free'],
    ['403 forbidden', http(403, { error: 'forbidden' }), { kind: 'unavailable', reason: 'refused' }, 'free'],
    ['421 bad host', http(421, { error: 'bad_host' }), { kind: 'unavailable', reason: 'refused' }, 'free'],
    ['404', http(404, { error: 'not_found' }), { kind: 'not_found' }, 'free'],
    ['409 revision with current', http(409, { error: 'revision_conflict', current: CURRENT }), { kind: 'revision_conflict', current: CURRENT }, 'free'],
    ['409 revision with a malformed current', http(409, { error: 'revision_conflict', current: { id: 'x' } }), { kind: 'unknown', requestId: 'req-error-0001' }, 'unresolved'],
    ['409 order', http(409, { error: 'order_conflict' }), { kind: 'order_conflict' }, 'free'],
    ['409 unrecognised', http(409, { error: 'something_new' }), { kind: 'unknown', requestId: 'req-error-0001' }, 'unresolved'],
    ['422 request_id_reused', http(422, { error: 'request_id_reused' }), { kind: 'request_id_reused' }, 'free'],
    ['422 with field errors', http(422, { error: 'invalid', errors: [{ field: 'dates.value', message: 'Bad.' }] }), { kind: 'invalid', errors: [{ field: 'dates.value', message: 'Bad.' }] }, 'free'],
    ['422 unrecognised', http(422, { error: 'invalid_import' }), { kind: 'unknown', requestId: 'req-error-0001' }, 'unresolved'],
    ['500', http(500, { error: 'internal' }), { kind: 'unknown', requestId: 'req-error-0001' }, 'unresolved'],
    ['503 empty', http(503, null), { kind: 'unknown', requestId: 'req-error-0001' }, 'unresolved'],
    ['302 redirect', http(302, null), { kind: 'unknown', requestId: 'req-error-0001' }, 'unresolved'],
    ['200 malformed body', http(200, { item: { id: 'x' }, state_version: 5 }), { kind: 'unknown', requestId: 'req-error-0001' }, 'unresolved'],
    ['transport unknown', { ok: false, kind: 'unknown' }, { kind: 'unknown', requestId: 'req-error-0001' }, 'unresolved'],
    ['transport unavailable', { ok: false, kind: 'unavailable' }, { kind: 'unavailable', reason: 'unreachable' }, 'free'],
    ['a malformed envelope', { ok: true } as unknown as ServiceResponse, { kind: 'unknown', requestId: 'req-error-0001' }, 'unresolved'],
  ];

  it.each(cases)('a write answered %s', async (_, response, expected, ledger) => {
    const { transport } = answering(response);
    const planner = createPlannerLive(transport);
    expect(await failure(planner.port.markReviewed('item00000001', 3, 'req-error-0001'))).toEqual(expected);
    expect(planner.ledger.unresolved()).toEqual(ledger === 'unresolved' ? ['req-error-0001'] : []);
  });

  it('a thrown transport is unknown for a write and unavailable for a read', async () => {
    const planner = createPlannerLive({ call: async (route) => { if (route === 'version') return http(200, { state_version: 1 }); throw new Error('bridge gone'); } });
    expect(await failure(planner.port.markReviewed('item00000001', 3, 'req-thrown-01'))).toEqual({ kind: 'unknown', requestId: 'req-thrown-01' });
    expect(await failure(planner.port.snapshot())).toEqual({ kind: 'unavailable', reason: 'unreachable' });
    expect(await failure(planner.item(CURRENT.id))).toEqual({ kind: 'unavailable', reason: 'unreachable' });
  });

  it.each([
    ['transport loss', { ok: false, kind: 'unknown' } as ServiceResponse, { kind: 'unavailable', reason: 'unreachable' }],
    ['transport unavailable', { ok: false, kind: 'unavailable' } as ServiceResponse, { kind: 'unavailable', reason: 'unreachable' }],
    ['403', http(403, null), { kind: 'unavailable', reason: 'refused' }],
    ['421', http(421, { error: 'bad_host' }), { kind: 'unavailable', reason: 'refused' }],
    ['500', http(500, null), { kind: 'unavailable', reason: 'server_error' }],
    ['503', http(503, { error: 'busy' }), { kind: 'unavailable', reason: 'server_error' }],
    ['404', http(404, { error: 'not_found' }), { kind: 'not_found' }],
    ['404 with null body', http(404, null), { kind: 'unavailable', reason: 'incompatible' }],
    ['404 from a foreign service', http(404, { error: 'Route not found' }), { kind: 'unavailable', reason: 'incompatible' }],
    ['a redirect', http(302, null), { kind: 'unavailable', reason: 'incompatible' }],
    ['a malformed body', http(200, { history: [{ at: 1 }] }), { kind: 'unavailable', reason: 'incompatible' }],
  ])('item and history reads answered %s', async (_, response, expected) => {
    const planner = createPlannerLive(answering(response).transport);
    expect(await failure(planner.item(CURRENT.id))).toEqual(expected);
    expect(await failure(planner.port.history('item00000001'))).toEqual(expected);
  });

  const STATE_BODY = { items: [CURRENT], settings: { default_tz: 'America/New_York', week_start: 'sun', stale_days: 21 }, state_version: 2, server_time: '2026-01-15T12:00:00Z' };
  const BODIES = { state: STATE_BODY, version: { state_version: 2, features: [REPLAY_FEATURE] } };
  const read = (route: 'state' | 'version', planner: ReturnType<typeof createPlannerLive>) => route === 'state' ? planner.port.snapshot() : planner.port.version();
  it.each(['state', 'version'] as const)('a %s read is classified by why the Planner cannot be used', async (route) => {
    const cases: [ServiceResponse, unknown][] = [
      [{ ok: false, kind: 'unavailable' }, { kind: 'unavailable', reason: 'unreachable' }],
      [{ ok: false, kind: 'unknown' }, { kind: 'unavailable', reason: 'unreachable' }],
      [http(403, { error: 'forbidden' }), { kind: 'unavailable', reason: 'refused' }],
      [http(421, { error: 'bad_host' }), { kind: 'unavailable', reason: 'refused' }],
      [http(500, null), { kind: 'unavailable', reason: 'server_error' }],
      [http(502, 'bad gateway'), { kind: 'unavailable', reason: 'server_error' }],
      [http(599, null), { kind: 'unavailable', reason: 'server_error' }],
      // Something answered that is not a Planner this HQ can use. A 404 is not "item not found" for the board or version.
      [http(404, '<html>not here</html>'), { kind: 'unavailable', reason: 'incompatible' }],
      [http(400, { error: 'invalid' }), { kind: 'unavailable', reason: 'incompatible' }],
      [http(401, null), { kind: 'unavailable', reason: 'incompatible' }],
      [http(302, null), { kind: 'unavailable', reason: 'incompatible' }],
      [http(200, '<html>a web page</html>'), { kind: 'unavailable', reason: 'incompatible' }],
      [http(200, null), { kind: 'unavailable', reason: 'incompatible' }],
      [http(200, { ...BODIES[route], state_version: 'two' }), { kind: 'unavailable', reason: 'incompatible' }],
      [http(200, { ...BODIES[route], api: 0 }), { kind: 'unavailable', reason: 'incompatible' }],
    ];
    for (const [response, expected] of cases) {
      const planner = createPlannerLive({ call: async () => response });
      expect(await failure(read(route, planner))).toEqual(expected);
    }
  });

  it('every unavailable carries a reason: a refused or failing preflight read sends no write', async () => {
    for (const [response, reason] of [[http(421, null), 'refused'], [http(503, null), 'server_error'], [http(404, null), 'incompatible'], [{ ok: false, kind: 'unavailable' }, 'unreachable']] as const) {
      const calls: WorkRoute[] = [];
      const planner = createPlannerLive({ async call(route) { calls.push(route); return response as ServiceResponse; } });
      expect(await failure(planner.port.markReviewed('item00000001', 1, 'req-no-base-1'))).toEqual({ kind: 'unavailable', reason });
      expect(calls).toEqual(['version']);
      expect(planner.ledger.unresolved()).toEqual([]);
    }
  });

  it('fails a snapshot closed on any malformed member, and defaults missing features to []', async () => {
    const state = { items: [CURRENT], settings: { default_tz: 'America/New_York', week_start: 'sun', stale_days: 21 }, state_version: 2, server_time: '2026-01-15T12:00:00Z' };
    const ok = createPlannerLive({ call: async () => http(200, state) });
    expect(await ok.port.snapshot()).toMatchObject({ stateVersion: 2, observedAt: '2026-01-15T12:00:00Z', features: [] });
    for (const broken of [{ ...state, state_version: '2' }, { ...state, items: [{ ...CURRENT, status: 'later' }] }, { ...state, server_time: undefined }, { ...state, items: [{ ...CURRENT, dates: [{ id: 'd1', kind: 'target' }] }] }]) {
      expect(await failure(createPlannerLive({ call: async () => http(200, broken) }).port.snapshot())).toEqual({ kind: 'unavailable', reason: 'incompatible' });
    }
  });
});

describe('local refusals send nothing', () => {
  it('refuses a malformed request ID or item ID before any call', async () => {
    const { transport, calls } = answering(http(200, null));
    const port = createPlannerLivePort(transport);
    expect(await failure(port.create({ title: 'x' }, 'short'))).toEqual({ kind: 'invalid', errors: [{ field: 'requestId', message: 'Malformed X-Request-Id.' }] });
    expect(await failure(port.markReviewed('bad id!', 1, 'req-local-0001'))).toEqual({ kind: 'invalid', errors: [{ field: 'id', message: 'Malformed item id.' }] });
    expect(await failure(port.history('no'))).toEqual({ kind: 'not_found' });
    expect(calls).toEqual([]);
  });

  it('gates hq references on the advertised feature and the unchanged parseReference', async () => {
    const target = { version: 1 as const, domain: 'design' as const, projectId: 'project-example', kind: 'artifact', entityId: 'artifact-example', title: 'Example design', returnDestination: { domain: 'design' as const, destination: 'artifact/example' } };
    const off = await live();
    const before = off.wire.calls.length;
    expect(await failure(off.port.create({ title: 'L', references: [{ kind: 'hq', target }] }, rid()))).toEqual({ kind: 'invalid', errors: [{ field: 'references', message: 'Reference 1 has an unknown kind.' }] });
    const on = await live({ features: [HQ_REFERENCES_FEATURE] });
    const onBefore = on.wire.calls.length;
    expect(await failure(on.port.create({ title: 'L', references: [{ kind: 'hq', target: { ...target, version: 2 } as never }] }, rid()))).toEqual({ kind: 'invalid', errors: [{ field: 'references', message: 'Reference 1 has an invalid HQ target.' }] });
    expect(off.wire.calls.length).toBe(before);
    expect(on.wire.calls.length).toBe(onBefore);
    const created = await on.port.create({ title: 'L', references: [{ kind: 'hq', label: 'Example design', target }] }, rid());
    expect(created.item!.references[0]).toMatchObject({ kind: 'hq', target });
  });

  it('strips derived date fields and keeps kind, value, time, tz and note', async () => {
    const { port, wire } = await live();
    await port.create({ title: 'Timed', dates: [{ id: 'date0001', kind: 'event', precision: 'day', value: '2026-11-14', time: '10:00', end_time: '11:00', tz: 'America/New_York', note: 'Hall', instant: 'X', end_instant: 'Y', tz_abbr: 'Z' }] }, rid());
    const sent = wire.calls.at(-1)!.params as WorkParams['create'];
    expect(sent.fields.dates).toEqual([{ id: 'date0001', kind: 'event', precision: 'day', value: '2026-11-14', time: '10:00', end_time: '11:00', tz: 'America/New_York', note: 'Hall' }]);
  });
});

describe('unknown writes: no automatic retry, recovery only through the replay route', () => {
  it('leaves an unknown write alone: later reads never re-send it', async () => {
    const { port, wire, planner, a } = await live();
    wire.next('reviewed', 'lose-response');
    const requestId = rid();
    expect(await failure(port.markReviewed(a.id, a.revision, requestId))).toEqual({ kind: 'unknown', requestId });
    await port.snapshot();
    await port.version();
    expect(wire.writes().filter((c) => (c.params as { requestId?: string }).requestId === requestId)).toHaveLength(1);
    expect(planner.ledger.unresolved()).toEqual([requestId]);
  });

  it('confirms a retained write by lookup alone, with the original typed intent and baseline', async () => {
    const { port, recovery, wire, planner, fixture, a } = await live();
    const baseline = fixture.control.stateVersion();
    wire.next('reviewed', 'lose-response');
    const requestId = rid();
    await failure(port.markReviewed(a.id, a.revision, requestId));
    await port.snapshot(); // later observations never raise the recorded baseline
    const answer = await recovery.check(requestId);
    expect(answer).toMatchObject({ outcome: 'replayed', result: { item: { id: a.id, revision: a.revision + 1 }, replayed: true } });
    const replay = wire.calls.at(-1)!;
    expect(replay.route).toBe('replay');
    const params = replay.params as WorkParams['replay'];
    expect(params).toEqual({ mode: 'lookup', requestId, original: { route: 'reviewed', params: { id: a.id, requestId, revision: a.revision } }, sentAfterVersion: baseline });
    expect(planner.ledger.intent(requestId)).toMatchObject({ sentAfterVersion: baseline, state: 'settled' });
    expect(fixture.control.stateVersion()).toBe(baseline + 1);
  });

  it('proves a dropped write not applied, and applies it once only on an explicit apply', async () => {
    const { port, recovery, wire, fixture } = await live();
    wire.next('create', 'drop');
    const requestId = rid();
    await failure(port.create({ title: 'Seed order' }, requestId));
    expect(await recovery.check(requestId)).toEqual({ outcome: 'not_applied' });
    expect(fixture.control.stored().filter((i) => i.title === 'Seed order')).toHaveLength(0);
    const applied = await recovery.apply(requestId);
    expect(applied).toMatchObject({ outcome: 'applied_now', result: { item: { title: 'Seed order' }, replayed: false } });
    // Asked again once settled, it is answered by a read-only lookup, never a second resend.
    expect(await recovery.apply(requestId)).toMatchObject({ outcome: 'replayed' });
    expect(fixture.control.stored().filter((i) => i.title === 'Seed order')).toHaveLength(1);
    // No ordinary create was ever sent twice; the apply went through the replay route.
    expect(wire.calls.filter((c) => c.route === 'create' && (c.params as { requestId: string }).requestId === requestId)).toHaveLength(1);
    expect(wire.calls.filter((c) => c.route === 'replay').map((c) => (c.params as WorkParams['replay']).mode)).toEqual(['lookup', 'resend', 'lookup']);
  });

  it('is indeterminate and changes nothing once the record may be evicted (test eviction)', async () => {
    const { port, recovery, wire, fixture, device, a } = await live();
    wire.next('create', 'drop');
    const requestId = rid();
    await failure(port.create({ title: 'Book the hall' }, requestId));
    let item = fixture.control.stored().find((i) => i.id === a.id)!;
    for (let i = 0; i < MAX_REMEMBERED_REQUESTS + 1; i += 1) item = (await device.markReviewed(item.id, item.revision, rid())).item!;
    const version = fixture.control.stateVersion();
    expect(await failure(recovery.check(requestId))).toEqual({ kind: 'replay_indeterminate', requestId, reason: 'evicted' });
    // An indeterminate Check authorizes no Apply, and re-calling the port with the same intent sends nothing.
    expect(await failure(recovery.apply(requestId))).toEqual({ kind: 'unknown', requestId });
    expect(await failure(port.create({ title: 'Book the hall' }, requestId))).toEqual({ kind: 'unknown', requestId });
    expect(fixture.control.stored().filter((i) => i.title === 'Book the hall')).toHaveLength(0);
    expect(fixture.control.stateVersion()).toBe(version);
    expect(wire.calls.filter((c) => c.route === 'create' && (c.params as { requestId: string }).requestId === requestId)).toHaveLength(1);
    expect(wire.calls.filter((c) => c.route === 'replay').map((c) => (c.params as WorkParams['replay']).mode)).toEqual(['lookup']);
  });

  it('refuses a differing body under a recorded ID locally, and maps the service saying so', async () => {
    const { port, recovery, wire, device, a } = await live();
    const requestId = rid();
    wire.next('patch', 'drop');
    await failure(port.patch(a.id, a.revision, { notes: 'mine' }, requestId));
    const before = wire.calls.length;
    expect(await failure(port.patch(a.id, a.revision, { notes: 'different' }, requestId))).toEqual({ kind: 'request_id_reused' });
    expect(wire.calls.length).toBe(before);
    await device.markReviewed(a.id, a.revision, requestId); // another client used the ID for something else
    expect(await failure(recovery.check(requestId))).toEqual({ kind: 'request_id_reused' });
  });

  it('sends nothing without requests.replay or a recorded intent', async () => {
    const old = await live({ replay: false });
    old.wire.next('reviewed', 'lose-response');
    const requestId = rid();
    await failure(old.port.markReviewed(old.a.id, old.a.revision, requestId));
    const before = old.wire.calls.length;
    expect(await failure(old.recovery.check(requestId))).toEqual({ kind: 'replay_indeterminate', requestId, reason: 'unsupported' });
    expect(await failure(old.recovery.apply(requestId))).toEqual({ kind: 'replay_indeterminate', requestId, reason: 'unsupported' });
    expect(await failure(old.recovery.check('req-never-sent'))).toEqual({ kind: 'replay_indeterminate', requestId: 'req-never-sent', reason: 'no_intent' });
    expect(old.wire.calls.length).toBe(before);
  });

  it('maps lost recovery answers: a lookup is unavailable, a resend unknown', async () => {
    const { port, recovery, wire, a } = await live();
    wire.next('reviewed', 'drop');
    const requestId = rid();
    await failure(port.markReviewed(a.id, a.revision, requestId));
    wire.next('replay', 'drop');
    expect(await failure(recovery.check(requestId))).toEqual({ kind: 'unavailable', reason: 'unreachable' });
    expect(await recovery.check(requestId)).toEqual({ outcome: 'not_applied' });
    wire.next('replay', 'lose-response');
    expect(await failure(recovery.apply(requestId))).toEqual({ kind: 'unknown', requestId });
    wire.next('replay', { instead: http(503, null) });
    expect(await failure(recovery.check(requestId))).toEqual({ kind: 'unavailable', reason: 'server_error' });
  });

  it('maps the service refusing a resend as no effect, and frees the ID', async () => {
    const { port, recovery, wire, planner, device, a } = await live();
    wire.next('patch', 'drop');
    const requestId = rid();
    await failure(port.patch(a.id, a.revision, { notes: 'mine' }, requestId));
    await device.patch(a.id, a.revision, { notes: 'theirs' }, rid());
    expect(await recovery.check(requestId)).toEqual({ outcome: 'not_applied' });
    expect(await failure(recovery.apply(requestId))).toMatchObject({ kind: 'revision_conflict', current: { notes: 'theirs' } });
    expect(planner.ledger.unresolved()).toEqual([]);
  });

  it('keeps a confirmed write with a malformed answer unknown, then confirms it by lookup', async () => {
    const { port, recovery, wire, a } = await live();
    wire.next('reviewed', { after: http(200, { item: null }) });
    const requestId = rid();
    expect(await failure(port.markReviewed(a.id, a.revision, requestId))).toEqual({ kind: 'unknown', requestId });
    expect(await recovery.check(requestId)).toMatchObject({ outcome: 'replayed' });
  });
});

describe('explicit Apply needs this adapter\'s own not_applied Check', () => {
  const modes = (wire: { calls: { route: WorkRoute; params: unknown }[] }) =>
    wire.calls.filter((c) => c.route === 'replay').map((c) => (c.params as WorkParams['replay']).mode);

  it('a dropped create repeated as the same ordinary call makes no transport call at all', async () => {
    const { port, wire, fixture } = await live();
    wire.next('create', 'drop');
    const requestId = rid();
    expect(await failure(port.create({ title: 'Paint the fence' }, requestId))).toEqual({ kind: 'unknown', requestId });
    const before = wire.calls.length;
    expect(await failure(port.create({ title: 'Paint the fence' }, requestId))).toEqual({ kind: 'unknown', requestId });
    expect(wire.calls.length).toBe(before);
    expect(fixture.control.stored().filter((i) => i.title === 'Paint the fence')).toHaveLength(0);
  });

  it('a direct Apply before any Check sends nothing', async () => {
    const { port, recovery, wire, fixture } = await live();
    wire.next('create', 'drop');
    const requestId = rid();
    await failure(port.create({ title: 'Fix the latch' }, requestId));
    const before = wire.calls.length;
    expect(await failure(recovery.apply(requestId))).toEqual({ kind: 'unknown', requestId });
    expect(wire.calls.length).toBe(before);
    expect(fixture.control.stored().filter((i) => i.title === 'Fix the latch')).toHaveLength(0);
  });

  it('Check not_applied then an explicit Apply saves it once; the authorization is used up', async () => {
    const { port, recovery, wire, fixture } = await live();
    wire.next('create', 'drop');
    const requestId = rid();
    await failure(port.create({ title: 'Mend the net' }, requestId));
    expect(await recovery.check(requestId)).toEqual({ outcome: 'not_applied' });
    expect(await recovery.apply(requestId)).toMatchObject({ outcome: 'applied_now', result: { item: { title: 'Mend the net' } } });
    // Repeated afterwards, by Apply or by the same ordinary call: read-only lookups, never another resend.
    expect(await recovery.apply(requestId)).toMatchObject({ outcome: 'replayed', result: { item: { title: 'Mend the net' }, replayed: true } });
    expect(await port.create({ title: 'Mend the net' }, requestId)).toMatchObject({ item: { title: 'Mend the net' }, replayed: true });
    expect(modes(wire)).toEqual(['lookup', 'resend', 'lookup', 'lookup']);
    expect(fixture.control.stored().filter((i) => i.title === 'Mend the net')).toHaveLength(1);
  });

  it('an uncertain Apply needs a new Check before any further Apply', async () => {
    const { port, recovery, wire, fixture } = await live();
    wire.next('create', 'drop');
    const requestId = rid();
    await failure(port.create({ title: 'Stack the logs' }, requestId));
    expect(await recovery.check(requestId)).toEqual({ outcome: 'not_applied' });
    wire.next('replay', 'lose-response');
    expect(await failure(recovery.apply(requestId))).toEqual({ kind: 'unknown', requestId });
    const before = wire.calls.length;
    expect(await failure(recovery.apply(requestId))).toEqual({ kind: 'unknown', requestId });
    expect(wire.calls.length).toBe(before);
    // The lost Apply had landed: the next Check confirms it, and nothing was applied twice.
    expect(await recovery.check(requestId)).toMatchObject({ outcome: 'replayed' });
    expect(modes(wire)).toEqual(['lookup', 'resend', 'lookup']);
    expect(fixture.control.stored().filter((i) => i.title === 'Stack the logs')).toHaveLength(1);
  });

  it('a failed or indeterminate Check after not_applied withdraws the authorization', async () => {
    const { port, recovery, wire, fixture, device, a } = await live();
    wire.next('create', 'drop');
    const requestId = rid();
    await failure(port.create({ title: 'Clear the gutter' }, requestId));
    expect(await recovery.check(requestId)).toEqual({ outcome: 'not_applied' });
    wire.next('replay', 'drop');
    expect(await failure(recovery.check(requestId))).toEqual({ kind: 'unavailable', reason: 'unreachable' });
    expect(await failure(recovery.apply(requestId))).toEqual({ kind: 'unknown', requestId });
    expect(await recovery.check(requestId)).toEqual({ outcome: 'not_applied' });
    let item = fixture.control.stored().find((i) => i.id === a.id)!;
    for (let i = 0; i < MAX_REMEMBERED_REQUESTS + 1; i += 1) item = (await device.markReviewed(item.id, item.revision, rid())).item!;
    expect(await failure(recovery.check(requestId))).toEqual({ kind: 'replay_indeterminate', requestId, reason: 'evicted' });
    expect(await failure(recovery.apply(requestId))).toEqual({ kind: 'unknown', requestId });
    expect(modes(wire)).toEqual(['lookup', 'lookup', 'lookup', 'lookup']);
    expect(fixture.control.stored().filter((i) => i.title === 'Clear the gutter')).toHaveLength(0);
  });
});

describe('replay failures are classified; a baseline newer than the store is store_changed (G7)', () => {
  const LOST: ServiceResponse = { ok: false, kind: 'unknown' };
  const versionAt = (stateVersion: number) => http(200, { state_version: stateVersion, api: 2, features: [REPLAY_FEATURE] });
  const NOT_APPLIED = http(200, { outcome: 'not_applied' });
  const BAD_BASELINE = http(400, { error: 'invalid', message: 'sent_after_version must name a nonnegative observed version.' });
  const ID = 'req-replay-0001';

  /** A reviewed mark whose answer was lost, with a baseline of 4, then the scripted replay and version answers. */
  async function lostWrite(replays: ServiceResponse[], versions: ServiceResponse[] = []) {
    const wire = scripted({ version: [versionAt(4), ...versions], reviewed: [LOST], replay: replays });
    const planner = createPlannerLive(wire.transport);
    expect(await failure(planner.port.markReviewed('item00000001', 3, ID))).toEqual({ kind: 'unknown', requestId: ID });
    return { wire, planner };
  }

  it.each([
    ['transport unavailable', { ok: false, kind: 'unavailable' } as ServiceResponse, { kind: 'unavailable', reason: 'unreachable' }],
    ['transport loss', LOST, { kind: 'unavailable', reason: 'unreachable' }],
    ['403', http(403, { error: 'forbidden' }), { kind: 'unavailable', reason: 'refused' }],
    ['421', http(421, { error: 'bad_host' }), { kind: 'unavailable', reason: 'refused' }],
    ['500', http(500, null), { kind: 'unavailable', reason: 'server_error' }],
    ['503', http(503, null), { kind: 'unavailable', reason: 'server_error' }],
    ['a malformed 200', http(200, { outcome: 'maybe' }), { kind: 'unavailable', reason: 'incompatible' }],
    // Any other refusal says nothing about the Planner's availability; the write's outcome simply stays unknown.
    ['404', http(404, null), { kind: 'unknown', requestId: ID }],
    ['302', http(302, null), { kind: 'unknown', requestId: ID }],
    ['413', http(413, { error: 'too_large' }), { kind: 'unknown', requestId: ID }],
    ['422 unrecognised', http(422, { error: 'invalid_import' }), { kind: 'unknown', requestId: ID }],
    ['409 unrecognised', http(409, { error: 'something_new' }), { kind: 'unknown', requestId: ID }],
    ['an applied_now answer to a lookup', http(200, { outcome: 'applied_now', status: 200, response: {} }), { kind: 'unknown', requestId: ID }],
  ])('a lookup answered %s', async (_, response, expected) => {
    const { wire, planner } = await lostWrite([response]);
    expect(await failure(planner.recovery.check(ID))).toEqual(expected);
    // One lookup and nothing else, and the intent is still held for another Check.
    expect(wire.routes()).toEqual(['version', 'reviewed', 'replay']);
    expect(planner.ledger.unresolved()).toEqual([ID]);
  });

  it.each([
    ['transport unavailable (nothing sent)', { ok: false, kind: 'unavailable' } as ServiceResponse, { kind: 'unavailable', reason: 'unreachable' }],
    ['transport loss', LOST, { kind: 'unknown', requestId: ID }],
    ['403', http(403, { error: 'forbidden' }), { kind: 'unavailable', reason: 'refused' }],
    ['421', http(421, { error: 'bad_host' }), { kind: 'unavailable', reason: 'refused' }],
    ['500: it may have landed', http(500, null), { kind: 'unknown', requestId: ID }],
    ['a malformed 200', http(200, { outcome: 'maybe' }), { kind: 'unknown', requestId: ID }],
  ])('a resend answered %s keeps its write classification', async (_, response, expected) => {
    const { wire, planner } = await lostWrite([NOT_APPLIED, response]);
    expect(await planner.recovery.check(ID)).toEqual({ outcome: 'not_applied' });
    expect(await failure(planner.recovery.apply(ID))).toEqual(expected);
    expect(wire.routes()).toEqual(['version', 'reviewed', 'replay', 'replay']);
    expect(planner.ledger.unresolved()).toEqual([ID]);
  });

  it('a lookup answered 400 for a baseline newer than the store is store_changed after exactly one version read', async () => {
    const { wire, planner } = await lostWrite([BAD_BASELINE], [versionAt(2)]);
    expect(await failure(planner.recovery.check(ID))).toEqual({ kind: 'replay_indeterminate', requestId: ID, reason: 'store_changed' });
    expect(wire.routes()).toEqual(['version', 'reviewed', 'replay', 'version']);
    expect(wire.calls[2]!.params).toMatchObject({ mode: 'lookup', requestId: ID, sentAfterVersion: 4 });
    expect(wire.calls[3]!.params).toEqual({});
    // The intent is held, not forgotten, so a later Check answers the same way.
    expect(planner.ledger.unresolved()).toEqual([ID]);
  });

  it('an apply answered 400 for a newer baseline is store_changed, sends nothing else, and authorizes no further apply', async () => {
    const { wire, planner } = await lostWrite([NOT_APPLIED, BAD_BASELINE], [versionAt(2)]);
    expect(await planner.recovery.check(ID)).toEqual({ outcome: 'not_applied' });
    expect(await failure(planner.recovery.apply(ID))).toEqual({ kind: 'replay_indeterminate', requestId: ID, reason: 'store_changed' });
    expect(wire.routes()).toEqual(['version', 'reviewed', 'replay', 'replay', 'version']);
    expect(wire.calls[3]!.params).toMatchObject({ mode: 'resend', sentAfterVersion: 4 });
    expect(planner.ledger.unresolved()).toEqual([ID]);
    // An apply needs a fresh not_applied Check: this one sends nothing.
    expect(await failure(planner.recovery.apply(ID))).toEqual({ kind: 'unknown', requestId: ID });
    expect(wire.routes()).toHaveLength(5);
  });

  it('a 400 that is not a newer baseline keeps its ordinary mapping', async () => {
    // The store is at or past the baseline (4), or the version cannot be read: not store_changed.
    for (const version of [versionAt(4), versionAt(9), { ok: false, kind: 'unavailable' } as ServiceResponse, http(500, null), http(200, { state_version: 'x' })]) {
      const { wire, planner } = await lostWrite([http(400, { error: 'invalid', message: 'Bad envelope.' })], [version]);
      expect(await failure(planner.recovery.check(ID))).toEqual({ kind: 'unknown', requestId: ID });
      expect(wire.routes()).toEqual(['version', 'reviewed', 'replay', 'version']);
      expect(planner.ledger.unresolved()).toEqual([ID]);
    }
    // A refused resend rolled back: the original never landed, so the ID is free again.
    const { wire, planner } = await lostWrite([NOT_APPLIED, http(400, { error: 'invalid', message: 'Bad envelope.' })], [versionAt(9)]);
    expect(await planner.recovery.check(ID)).toEqual({ outcome: 'not_applied' });
    expect(await failure(planner.recovery.apply(ID))).toEqual({ kind: 'invalid', errors: [{ field: 'body', message: 'Bad envelope.' }] });
    expect(wire.routes()).toEqual(['version', 'reviewed', 'replay', 'replay', 'version']);
    expect(planner.ledger.unresolved()).toEqual([]);
  });

  it('another status is never probed for a newer baseline', async () => {
    const { wire, planner } = await lostWrite([http(404, null)], [versionAt(2)]);
    await failure(planner.recovery.check(ID));
    expect(wire.routes()).toEqual(['version', 'reviewed', 'replay']);
  });
});

describe('PlannerLive.health', () => {
  const all = [REPLAY_FEATURE, HQ_REFERENCES_FEATURE, 'items.batch_create'];

  it('is not a port member and probes through the adapter transport, reading only the version', async () => {
    const wire = scripted({ version: [http(200, { state_version: 4, api: 2, features: all, request_retention: { max: 2000, evicted_through_version: 1 } })] });
    const planner = createPlannerLive(wire.transport);
    expect(Object.keys(planner).sort()).toEqual(['health', 'item', 'ledger', 'port', 'recovery']);
    expect(Object.keys(planner.port).sort()).toEqual([...PLANNER_PORT_KEYS].sort());
    expect(await planner.health()).toMatchObject({
      status: 'ready', api: 2, stateVersion: 4, features: all, limits: [], retention: { max: 2000, evictedThroughVersion: 1 },
    });
    expect(wire.calls).toEqual([{ route: 'version', params: {} }]);
    expect(planner.ledger.unresolved()).toEqual([]);
  });

  it('reports why the Planner cannot be used, and never writes or replays while doing so', async () => {
    for (const [response, reason] of [[http(421, null), 'refused'], [http(502, null), 'server_error'], [http(404, null), 'incompatible'], [{ ok: false, kind: 'unavailable' }, 'unreachable']] as const) {
      const wire = scripted({ version: [response as ServiceResponse] });
      expect(await createPlannerLive(wire.transport).health()).toMatchObject({ status: 'unavailable', reason });
      expect(wire.routes()).toEqual(['version']);
    }
  });

  it('works over the fixture Planner without touching its state', async () => {
    const { planner, wire, fixture } = await live({ features: [HQ_REFERENCES_FEATURE] });
    const before = { calls: wire.calls.length, version: fixture.control.stateVersion() };
    // The fixture advertises replay and HQ references but not batch create: still ready, with the missing capability named.
    expect(await planner.health()).toMatchObject({ status: 'ready', api: 2, limits: ['no_batch'] });
    expect(wire.calls.slice(before.calls)).toEqual([{ route: 'version', params: {} }]);
    expect(fixture.control.stateVersion()).toBe(before.version);
  });
});

describe('the recorded intent and baseline', () => {
  it('freezes the typed intent as first sent; later changes to the caller value or observations do not reach it', async () => {
    const { port, recovery, wire, planner } = await live();
    const fields = { title: 'Frozen', next_steps: [{ id: 'step0001', text: 'One', done: false }] };
    wire.next('create', 'drop');
    const requestId = rid();
    await failure(port.create(fields, requestId));
    const intent = planner.ledger.intent(requestId)!;
    const sent = wire.calls.find((c) => c.route === 'create' && (c.params as { requestId: string }).requestId === requestId)!;
    fields.title = 'Changed';
    fields.next_steps[0]!.text = 'Changed';
    await port.snapshot();
    expect(Object.isFrozen(intent.call)).toBe(true);
    expect(Object.isFrozen(((intent.call.params as WorkParams['create']).fields.next_steps as object[])[0])).toBe(true);
    await recovery.check(requestId);
    const replay = wire.calls.at(-1)!.params as WorkParams['replay'];
    expect(replay.original).toEqual({ route: 'create', params: sent.params });
    expect(replay.sentAfterVersion).toBe(intent.sentAfterVersion);
    // Typed-intent identity: the main process encodes both to the same bytes.
    expect(encodeWrite(replay.original).body).toBe(encodeWrite({ route: 'create', params: sent.params } as WorkMutationCall).body);
    expect(replay.original.params.requestId).toBe(replay.requestId);
  });

  it('sends a move with the flat anchor fields, and replays exactly that recorded original', async () => {
    const { port, recovery, wire, planner, a } = await live();
    const b = (await port.create({ title: 'B', status: 'next' }, rid())).item!;
    const lastMove = () => wire.calls.filter((c) => c.route === 'move').at(-1)!.params;
    let item = a;
    for (const anchor of [{ after_id: b.id }, { before_id: b.id }, { place: 'bottom' as const }]) {
      const requestId = rid();
      const before = item;
      item = (await port.move(item.id, item.revision, 'next', anchor, requestId)).item!;
      expect(lastMove()).toEqual({ id: a.id, requestId, revision: before.revision, status: 'next', ...anchor });
    }
    wire.next('move', 'lose-response');
    const requestId = rid();
    await failure(port.move(item.id, item.revision, 'active', { place: 'top' }, requestId));
    const original = { route: 'move', params: { id: a.id, requestId, revision: item.revision, status: 'active', place: 'top' } };
    expect(lastMove()).toEqual(original.params);
    expect(planner.ledger.intent(requestId)!.call).toEqual(original);
    expect(Object.isFrozen(planner.ledger.intent(requestId)!.call.params)).toBe(true);
    expect(await recovery.check(requestId)).toMatchObject({ outcome: 'replayed', result: { item: { id: a.id, status: 'active' } } });
    const replay = wire.calls.at(-1)!.params as WorkParams['replay'];
    expect(replay.original).toEqual(original);
    expect(encodeWrite(replay.original).body).toBe(`{"revision":${item.revision},"status":"active","place":"top"}`);
  });

  it('reads the version first when nothing was observed, and sends nothing when it cannot', async () => {
    const calls: WorkRoute[] = [];
    const planner = createPlannerLive({ async call(route) { calls.push(route); return { ok: false, kind: 'unavailable' }; } });
    expect(await failure(planner.port.markReviewed('item00000001', 1, 'req-no-base-1'))).toEqual({ kind: 'unavailable', reason: 'unreachable' });
    expect(calls).toEqual(['version']);
  });

  it('bounds unresolved intents by refusing new writes, never by forgetting one', async () => {
    const { port, wire, planner, a } = await live();
    const lost: string[] = [];
    for (let i = 0; i < UNRESOLVED_LIMIT; i += 1) {
      wire.next('reviewed', 'drop');
      const requestId = rid();
      lost.push(requestId);
      await failure(port.markReviewed(a.id, a.revision, requestId));
    }
    const before = wire.calls.length;
    expect(await failure(port.markReviewed(a.id, a.revision, rid()))).toMatchObject({ kind: 'invalid', errors: [{ field: 'body' }] });
    expect(wire.calls.length).toBe(before);
    expect(planner.ledger.unresolved()).toEqual(lost);
    planner.recovery.release(lost[0]!);
    expect((await port.markReviewed(a.id, a.revision, rid())).item!.revision).toBe(a.revision + 1);
  });
});

describe('moves: renumbered neighbours and read-back', () => {
  it('reports every renumbered target neighbour as a full item, even for a no-op move', async () => {
    const fixtureItems = (['B', 'C'] as const).map((title, i) => ({
      ...CURRENT, id: `item0000000${i + 2}`, title, status: 'next', position: (i + 1) * 100, revision: 1,
    }) as Item);
    const { port, fixture, a } = await live({ items: fixtureItems });
    // A was created at the top of Next, so this changes nothing about A but renumbers the whole target status.
    const result = await port.move(a.id, a.revision, 'next', { place: 'top' }, rid());
    expect(result.item!.revision).toBe(a.revision);
    expect(result.changed.filter((i) => i.id !== a.id).every((i) => i.position !== fixtureItems.find((f) => f.id === i.id)!.position)).toBe(true);
    const stored = new Map(fixture.control.stored().map((i) => [i.id, i]));
    const nextIds = fixture.control.stored().filter((i) => i.status === 'next').map((i) => i.id).sort();
    expect(result.changed.map((i) => i.id).sort()).toEqual(nextIds);
    for (const changed of result.changed) expect(changed.position).toBe(stored.get(changed.id)!.position);
    expect(result.stale).toBeUndefined();
  });

  it('keeps a confirmed move confirmed when its read-back fails, marking it stale; nothing is re-sent', async () => {
    const { port, wire, planner, a } = await live();
    wire.next('state', 'unavailable');
    const requestId = rid();
    const result = await port.move(a.id, a.revision, 'active', { place: 'top' }, requestId);
    expect(result).toMatchObject({ item: { id: a.id, status: 'active' }, changed: [{ id: a.id }], stale: true, replayed: false });
    expect(planner.ledger.intent(requestId)!.state).toBe('settled');
    expect(planner.ledger.unresolved()).toEqual([]);
    expect(wire.calls.filter((c) => c.route === 'move')).toHaveLength(1);
  });
});

describe('captures that renumber a column', () => {
  const captured = { ...CURRENT, id: 'item00000002', title: 'Captured', revision: 1 };
  const neighbour = { ...CURRENT, position: 2048 };
  const otherColumn = { ...CURRENT, id: 'item00000003', status: 'next' };
  const before = {
    // At SQLite's lowest integer position, the Planner must renumber to insert at the top.
    items: [{ ...neighbour, position: -(2 ** 63) }, otherColumn],
    settings: { default_tz: 'America/New_York', week_start: 'sun', stale_days: 21 },
    state_version: 4,
    server_time: '2026-01-15T12:00:00Z',
  };
  const after = { ...before, items: [captured, neighbour, otherColumn], state_version: 5 };
  const write = { item: captured, state_version: after.state_version, positions_rebalanced: true };

  it('reads back renumbered neighbours and keeps the captured card first after polling', async () => {
    const wire = scripted({
      state: [http(200, before), http(200, after)],
      create: [http(201, write)],
      version: [http(200, { state_version: after.state_version })],
    });
    const store = createWorkStore(createPlannerLive(wire.transport).port, { now: clock(), newRequestId: rid });
    await store.load();
    const outcome = await store.create({ title: captured.title });
    await store.poll();

    expect(boardColumns(store.getState().items).inbox.map((item) => item.id)).toEqual([captured.id, neighbour.id]);
    expect(outcome).toMatchObject({
      status: 'saved',
      result: { item: captured, changed: [captured, neighbour], stateVersion: after.state_version, replayed: false },
    });
    expect(wire.routes()).toEqual(['state', 'create', 'state', 'version']);
  });

  it.each([
    ['fails', http(503, null)],
    ['returns an older snapshot', http(200, before)],
  ])('marks the confirmed capture stale when read-back %s', async (_, readBack) => {
    const wire = scripted({
      version: [http(200, { state_version: before.state_version })],
      create: [http(201, write)],
      state: [readBack],
    });
    const { port } = createPlannerLive(wire.transport);

    expect(await port.create({ title: captured.title }, rid())).toEqual({
      item: captured, changed: [captured], stateVersion: after.state_version, replayed: false, stale: true,
    });
    expect(wire.routes()).toEqual(['version', 'create', 'state']);
  });

  it('skips read-back for a replayed capture', async () => {
    const wire = scripted({
      version: [http(200, { state_version: before.state_version })],
      create: [{ ok: true, status: 201, body: write, replayed: true }],
    });
    const { port } = createPlannerLive(wire.transport);

    expect(await port.create({ title: captured.title }, rid())).toEqual({
      item: captured, changed: [captured], stateVersion: after.state_version, replayed: true,
    });
    expect(wire.routes()).toEqual(['version', 'create']);
  });
});

describe('no network capability in the renderer', () => {
  it('live production code has no fetch, XHR, socket, Node or CLI access', () => {
    for (const file of ['adapter.ts', 'health.ts', 'transport.ts', 'wire.ts', 'index.ts', 'intent.ts', 'durable.ts']) {
      const source = readFileSync(new URL(`../${file}`, import.meta.url), 'utf8');
      expect([file, /\bfetch\s*\(|XMLHttpRequest|WebSocket|EventSource|require\(|from 'node:|hq-cli|child_process/u.test(source)]).toEqual([file, false]);
    }
  });
});
