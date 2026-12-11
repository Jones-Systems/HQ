import { describe, expect, it } from 'vitest';
import { createPlannerLive } from '../../live';
import { fixtureTransport } from '../../live/test/support';
import { createFixturePlanner, type FixtureControl } from '../fixtures/adapter';
import { PlannerPortError, REPLAY_FEATURE, type Anchor, type PlannerError, type PlannerPort, type WriteResult } from '../port';
import { STATUS_IDS, type Item, type ItemPatch, type NewItemFields, type Status } from '../types';
import { clock, counter } from './queue-support';
import { Coverage, rng, seedsUnderTest, withContext, type Rng } from './property-support';

// Stateful property suite for the Work store's revision authority: the Planner's compare-and-swap, request-ID
// idempotency and ordering, as the fixture Planner holds them (it mirrors planning/store.py) and as the live adapter
// carries them over the fixture-backed transport. Seeded random sequences of creates, patches, status moves, archives
// (the Planner has no hard delete; archive and restore are its delete pair), reviews, stale and future revisions,
// retried and reused request IDs, and malformed inputs run against a compact reference model. After every step the
// stored records, their order, the state version and the request record must match the model exactly, and every
// outcome must be the one the model predicts.

type Op =
  | { op: 'create'; fields: unknown }
  | { op: 'patch'; id: string; revision: unknown; patch: unknown }
  | { op: 'move'; id: string; revision: unknown; status: string; anchor: unknown }
  | { op: 'setArchived'; id: string; revision: unknown; archived: boolean }
  | { op: 'markReviewed'; id: string; revision: unknown };

/** A generated call. `malformed` names a body the Planner must refuse as `invalid` before anything else. */
interface Call { call: Op; requestId: string; malformed?: string }

interface ModelItem { revision: number; status: Status; archived: boolean; reviewed: boolean; title: string; notes: string; priority: string | null }

type Prediction =
  | { kind: 'error'; error: PlannerError['kind']; path: string }
  | { kind: 'replay'; response: WriteResult }
  | { kind: 'apply'; changed: boolean; path: string; commit: (result: WriteResult) => void };

const GHOST = 'item-ghost-0000';
const TITLES = ['Alpha', 'Beta', 'Gamma', 'Delta'];
const NOTES = ['', 'first note', 'second note'];
const PRIORITIES = [null, 'high', 'normal', 'low'] as const;
const KINDS = ['project', 'idea', 'goal', 'chore'] as const;
const MALFORMED_CREATES: [string, unknown][] = [
  ['empty title', { title: '' }],
  ['title over the limit', { title: 'x'.repeat(201) }],
  ['unknown kind', { title: 'Bad kind', kind: 'epic' }],
  ['unknown status', { title: 'Bad status', status: 'blocked' }],
  ['unknown field', { title: 'Extra', owner: 'someone' }],
  ['not an object', 'just a string'],
  ['null body', null],
];
const MALFORMED_PATCHES: [string, unknown][] = [
  ['empty patch', {}],
  ['unknown field', { bogus: 1 }],
  ['unknown priority', { priority: 'urgent' }],
  ['empty title', { title: '' }],
  ['null patch', null],
];
const MALFORMED_MOVES: [string, string, unknown][] = [
  ['unknown status', 'blocked', { place: 'top' }],
  ['both anchors', 'next', { after_id: GHOST, before_id: GHOST }],
  ['unknown place', 'next', { place: 'middle' }],
];

const sameJson = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

class Model {
  readonly items = new Map<string, ModelItem>();
  readonly order = Object.fromEntries(STATUS_IDS.map((s) => [s, [] as string[]])) as Record<Status, string[]>;
  readonly records = new Map<string, { key: string; response: WriteResult }>();
  version = 0;

  /** What the Planner must do with `c`, in the service's order of checks. */
  predict(c: Call): Prediction {
    if (!/^[A-Za-z0-9-]{8,64}$/u.test(c.requestId)) return { kind: 'error', error: 'invalid', path: 'invalid_rid' };
    if (c.malformed) return { kind: 'error', error: 'invalid', path: 'invalid_body' };
    const key = JSON.stringify(c.call);
    const record = this.records.get(c.requestId);
    if (record) {
      return record.key === key ? { kind: 'replay', response: record.response } : { kind: 'error', error: 'request_id_reused', path: 'request_id_reused' };
    }
    const { call } = c;
    const commit = (changed: boolean, path: string, apply: (result: WriteResult) => void): Prediction => ({
      kind: 'apply', changed, path,
      commit: (result) => {
        this.version += 1;
        this.records.set(c.requestId, { key, response: structuredClone(result) });
        apply(result);
      },
    });
    if (call.op === 'create') {
      const fields = call.fields as NewItemFields;
      return commit(true, 'create', (result) => {
        const id = result.item!.id;
        const status = fields.status ?? 'inbox';
        this.items.set(id, { revision: 1, status, archived: false, reviewed: false, title: fields.title, notes: fields.notes ?? '', priority: fields.priority ?? null });
        this.order[status].unshift(id);
      });
    }
    if (typeof call.revision !== 'number' || !Number.isInteger(call.revision)) return { kind: 'error', error: 'invalid', path: 'invalid_revision' };
    const item = this.items.get(call.id);
    if (!item) return { kind: 'error', error: 'not_found', path: 'not_found' };
    if (call.revision !== item.revision) {
      return { kind: 'error', error: 'revision_conflict', path: call.revision < item.revision ? 'conflict_stale' : 'conflict_future' };
    }
    const bump = (changed: boolean, path: string, change: () => void) => commit(changed, path, () => {
      if (!changed) return;
      change();
      item.revision += 1;
    });
    switch (call.op) {
      case 'patch': {
        const patch = call.patch as Record<string, unknown>;
        const changed = Object.entries(patch).some(([k, v]) => (item as unknown as Record<string, unknown>)[k] !== v);
        return bump(changed, changed ? 'patch' : 'patch_noop', () => Object.assign(item, patch));
      }
      case 'move': {
        const anchor = call.anchor as { after_id?: string; before_id?: string; place?: 'top' | 'bottom' };
        const status = call.status as Status;
        const target = this.order[status].filter((other) => other !== call.id);
        const ref = anchor.after_id ?? anchor.before_id;
        let index: number;
        if (ref != null) {
          if (!target.includes(ref)) return { kind: 'error', error: 'order_conflict', path: 'order_conflict' };
          index = target.indexOf(ref) + (anchor.after_id != null ? 1 : 0);
        } else index = (anchor.place ?? 'bottom') === 'top' ? 0 : target.length;
        const next = [...target.slice(0, index), call.id, ...target.slice(index)];
        const changed = status !== item.status || !sameJson(next, this.order[status]);
        return bump(changed, changed ? 'move' : 'move_noop', () => {
          this.order[item.status] = this.order[item.status].filter((other) => other !== call.id);
          this.order[status] = next;
          item.status = status;
        });
      }
      case 'setArchived': {
        const changed = item.archived !== call.archived;
        return bump(changed, changed ? (call.archived ? 'archive' : 'restore') : 'archive_noop', () => { item.archived = call.archived; });
      }
      case 'markReviewed':
        return bump(true, 'reviewed', () => { item.reviewed = true; });
    }
  }
}

function invoke(port: PlannerPort, { call, requestId }: Call): Promise<WriteResult> {
  switch (call.op) {
    case 'create': return port.create(call.fields as NewItemFields, requestId);
    case 'patch': return port.patch(call.id, call.revision as number, call.patch as ItemPatch, requestId);
    case 'move': return port.move(call.id, call.revision as number, call.status as Status, call.anchor as Anchor, requestId);
    case 'setArchived': return port.setArchived(call.id, call.revision as number, call.archived, requestId);
    case 'markReviewed': return port.markReviewed(call.id, call.revision as number, requestId);
  }
}

const describeCall = ({ call, requestId, malformed }: Call) => `${call.op} ${requestId} ${JSON.stringify({ ...call, op: undefined })}${malformed ? ` [${malformed}]` : ''}`;

/** Draws one call against the model's current state. */
function generate(r: Rng, model: Model, sent: Call[], rid: () => string): Call {
  const ids = [...model.items.keys()];
  const revisionOf = (id: string) => {
    const current = model.items.get(id)?.revision ?? 1;
    const roll = r.next();
    if (roll < 0.62) return current;
    if (roll < 0.86) return r.int(current);
    return current + 1 + r.int(2);
  };
  const target = () => (ids.length && !r.chance(0.04) ? r.pick(ids) : GHOST);
  const anchorFor = (status: Status, id: string): Anchor => {
    const roll = r.next();
    const column = model.order[status];
    if (roll < 0.15) return { after_id: r.chance(0.5) ? GHOST : id };
    if (roll < 0.55 && column.length) return r.chance(0.5) ? { after_id: r.pick(column) } : { before_id: r.pick(column) };
    return { place: r.chance(0.5) ? 'top' : 'bottom' };
  };
  const patchFor = (id: string): Record<string, unknown> => {
    const item = model.items.get(id);
    if (item && r.chance(0.15)) return { title: item.title, notes: item.notes };
    const patch: Record<string, unknown> = {};
    if (r.chance(0.5)) patch.title = r.pick(TITLES);
    if (r.chance(0.5)) patch.notes = r.pick(NOTES);
    if (r.chance(0.4) || !Object.keys(patch).length) patch.priority = r.pick(PRIORITIES);
    return patch;
  };
  const kind = r.weighted({
    create: ids.length < 4 ? 30 : ids.length > 14 ? 2 : 12,
    createBad: 3, patch: 18, patchBad: 3, move: 16, moveBad: 3, archive: 10, review: 5,
    retry: 9, reuse: 4, badRid: 2, badRevision: 2,
  });
  switch (kind) {
    case 'create': {
      const fields: Record<string, unknown> = { title: r.pick(TITLES) };
      if (r.chance(0.7)) fields.status = r.pick(STATUS_IDS);
      if (r.chance(0.4)) fields.kind = r.pick(KINDS);
      if (r.chance(0.3)) fields.notes = r.pick(NOTES);
      if (r.chance(0.3)) fields.priority = r.pick(PRIORITIES);
      return { call: { op: 'create', fields }, requestId: rid() };
    }
    case 'createBad': {
      const [name, fields] = r.pick(MALFORMED_CREATES);
      return { call: { op: 'create', fields: structuredClone(fields) }, requestId: rid(), malformed: name };
    }
    case 'patch': {
      const id = target();
      return { call: { op: 'patch', id, revision: revisionOf(id), patch: patchFor(id) }, requestId: rid() };
    }
    case 'patchBad': {
      const [name, patch] = r.pick(MALFORMED_PATCHES);
      const id = target();
      return { call: { op: 'patch', id, revision: revisionOf(id), patch: structuredClone(patch) }, requestId: rid(), malformed: name };
    }
    case 'move': {
      const id = target();
      const held = model.items.get(id);
      if (held && r.chance(0.12)) {
        // Back to exactly where it is: a no-op move.
        const column = model.order[held.status];
        const at = column.indexOf(id);
        const anchor: Anchor = at > 0 ? { after_id: column[at - 1]! } : column.length > 1 ? { before_id: column[1]! } : { place: 'top' };
        return { call: { op: 'move', id, revision: held.revision, status: held.status, anchor }, requestId: rid() };
      }
      const status = r.pick(STATUS_IDS);
      return { call: { op: 'move', id, revision: revisionOf(id), status, anchor: anchorFor(status, id) }, requestId: rid() };
    }
    case 'moveBad': {
      const [name, status, anchor] = r.pick(MALFORMED_MOVES);
      const id = target();
      return { call: { op: 'move', id, revision: revisionOf(id), status, anchor: structuredClone(anchor) }, requestId: rid(), malformed: name };
    }
    case 'archive': {
      const id = target();
      return { call: { op: 'setArchived', id, revision: revisionOf(id), archived: r.chance(0.55) }, requestId: rid() };
    }
    case 'review': {
      const id = target();
      return { call: { op: 'markReviewed', id, revision: revisionOf(id) }, requestId: rid() };
    }
    case 'retry': {
      // The same request ID and the same body: a retried mutation, applied or not.
      if (!sent.length) return generate(r, model, sent, rid);
      const previous = r.pick(sent);
      return { ...structuredClone(previous) };
    }
    case 'reuse': {
      // A previously used request ID with a freshly drawn body.
      if (!sent.length) return generate(r, model, sent, rid);
      const previous = r.pick(sent);
      const fresh = generate(r, model, [], rid);
      return { ...fresh, requestId: previous.requestId };
    }
    case 'badRid':
      return { call: { op: 'create', fields: { title: r.pick(TITLES) } }, requestId: r.pick(['short', 'has space-in-it', 'bad/slash-0001', '']) };
    case 'badRevision': {
      const id = target();
      return { call: { op: 'markReviewed', id, revision: r.pick([1.5, '3', null, Number.NaN]) }, requestId: rid() };
    }
  }
}

/** Compares the stored records, their order, the state version and the request record with the model. */
function assertStoreMatches(control: FixtureControl, model: Model) {
  const stored = control.stored();
  expect(stored.map((i) => i.id).sort()).toEqual([...model.items.keys()].sort());
  for (const item of stored) {
    expect({
      revision: item.revision, status: item.status, archived: item.archived_at !== null, reviewed: item.reviewed_at !== null,
      title: item.title, notes: item.notes, priority: item.priority,
    }, item.id).toEqual(model.items.get(item.id));
  }
  for (const status of STATUS_IDS) {
    const column = stored.filter((i) => i.status === status);
    expect(column.map((i) => i.id), `order of ${status}`).toEqual(model.order[status]);
    // No two records share a position in one status: the order is total and survives a reload.
    expect(new Set(column.map((i) => i.position)).size, `positions of ${status}`).toBe(column.length);
  }
  expect(control.stateVersion()).toBe(model.version);
  expect(control.requestRecordCount()).toBe(model.records.size);
}

const errorOf = async (promise: Promise<WriteResult>): Promise<{ ok: true; value: WriteResult } | { ok: false; error: PlannerError }> => {
  try {
    return { ok: true, value: await promise };
  } catch (reason) {
    if (reason instanceof PlannerPortError && reason.error.kind !== 'replay_indeterminate') return { ok: false, error: reason.error };
    throw reason;
  }
};

interface Harness { port: PlannerPort; control: FixtureControl; exact: boolean }

const HARNESSES: [string, () => Promise<Harness>][] = [
  ['fixture Planner (service semantics)', async () => {
    const fixture = createFixturePlanner({ now: clock(), newId: counter('item'), features: [REPLAY_FEATURE] });
    return { port: fixture.port, control: fixture.control, exact: true };
  }],
  ['live adapter over the fixture transport (replay-aware)', async () => {
    const fixture = createFixturePlanner({ now: clock(), newId: counter('item'), features: [REPLAY_FEATURE] });
    const live = createPlannerLive(fixtureTransport(fixture).transport);
    await live.port.snapshot();
    return { port: live.port, control: fixture.control, exact: false };
  }],
];

const STEPS = 320;
const REQUIRED = [
  'create', 'invalid_body', 'invalid_rid', 'invalid_revision', 'not_found',
  'patch', 'patch_noop', 'move', 'move_noop', 'order_conflict', 'archive', 'restore', 'archive_noop', 'reviewed',
  'conflict_stale', 'conflict_future', 'replayed', 'request_id_reused', 'applied_after_failed_attempt',
] as const;

async function runSequence(seed: number, harness: Harness, coverage: Coverage) {
  const { port, control } = harness;
  const r = rng(seed);
  const model = new Model();
  const sent: Call[] = [];
  const failedIds = new Set<string>();
  const trace: string[] = [];
  const rid = counter(`s${seed}-`, 8);
  for (let step = 0; step < STEPS; step += 1) {
    const c = generate(r, model, sent, rid);
    trace.push(describeCall(c));
    try {
      const before = control.stored();
      const versionBefore = control.stateVersion();
      const prediction = model.predict(c);
      const outcome = await errorOf(invoke(port, c));
      if (prediction.kind === 'error') {
        coverage.hit(prediction.path);
        // Fail closed: the predicted structured refusal, and nothing changed or recorded.
        // The live adapter checks its own request ledger before the service validates a body, so a malformed body
        // under an already recorded request ID may be refused as reused instead: refused either way, nothing sent.
        const accepted: string[] = [prediction.error];
        if (!harness.exact && prediction.path === 'invalid_body' && model.records.has(c.requestId)) accepted.push('request_id_reused');
        expect(accepted).toContain(outcome.ok ? `applied: ${JSON.stringify(outcome.value)}` : outcome.error.kind);
        if (!outcome.ok && outcome.error.kind === 'revision_conflict') {
          const current = outcome.error.current;
          expect(current.revision).toBe(model.items.get(current.id)!.revision);
          expect(current.revision).not.toBe((c.call as { revision: number }).revision);
          expect(current).toMatchObject({ id: (c.call as { id: string }).id, status: before.find((i) => i.id === current.id)!.status });
        }
        expect(control.stored()).toEqual(before);
        expect(control.stateVersion()).toBe(versionBefore);
        failedIds.add(c.requestId);
      } else if (prediction.kind === 'replay') {
        coverage.hit('replayed');
        // A retried mutation returns its recorded answer and changes nothing: no duplicate, no skipped revision.
        if (!outcome.ok) throw new Error(`expected a replay, got ${JSON.stringify(outcome.error)}`);
        expect(outcome.value.replayed).toBe(true);
        expect(outcome.value.stateVersion).toBe(prediction.response.stateVersion);
        expect(outcome.value.item).toEqual(prediction.response.item);
        if (harness.exact) expect(outcome.value).toEqual({ ...prediction.response, replayed: true });
        expect(control.stored()).toEqual(before);
        expect(control.stateVersion()).toBe(versionBefore);
      } else {
        coverage.hit(prediction.path);
        if (failedIds.has(c.requestId)) coverage.hit('applied_after_failed_attempt');
        if (!outcome.ok) throw new Error(`expected ${prediction.path} to apply, got ${JSON.stringify(outcome.error)}`);
        const result = outcome.value;
        expect(result.replayed).toBe(false);
        // Exactly one state version per accepted write.
        expect(result.stateVersion).toBe(versionBefore + 1);
        if (c.call.op === 'create') expect(model.items.has(result.item!.id), 'a create never reuses an id').toBe(false);
        const revisionBefore = c.call.op === 'create' ? 0 : model.items.get(c.call.id)!.revision;
        prediction.commit(result);
        const id = result.item!.id;
        // The target's revision moves by exactly one when its record changed, and not at all otherwise.
        expect(result.item!.revision).toBe(model.items.get(id)!.revision);
        expect(result.item!.revision - revisionBefore).toBe(prediction.changed ? 1 : 0);
        // Every record a write reports as changed exists, and only the target's revision moved.
        for (const changed of result.changed) {
          expect(model.items.has(changed.id)).toBe(true);
          expect(changed.revision).toBe(model.items.get(changed.id)!.revision);
        }
        const others = (items: Item[]) => items.filter((i) => i.id !== id).map((i) => `${i.id}@${i.revision}`).sort();
        expect(others(control.stored())).toEqual(others(before));
      }
      sent.push(c);
      assertStoreMatches(control, model);
      const snapshot = await port.snapshot();
      expect(snapshot.stateVersion).toBe(model.version);
      expect(snapshot.items.map((i) => `${i.id}@${i.revision}`).sort()).toEqual(control.stored().map((i) => `${i.id}@${i.revision}`).sort());
    } catch (error) {
      throw withContext(seed, step, trace, error);
    }
  }
}

for (const [name, create] of HARNESSES) {
  describe(`revision and idempotency properties: ${name}`, () => {
    const coverage = new Coverage();
    for (const seed of seedsUnderTest()) {
      it(`seed ${seed}: every step matches the reference model and fails closed`, async () => {
        await runSequence(seed, await create(), coverage);
      });
    }
    it('the fixed seeds reach every operation class and conflict path', () => {
      expect(coverage.missing(REQUIRED)).toEqual([]);
    });
  });
}
