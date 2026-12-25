import { describe, expect, it } from 'vitest';
import { clonePlain } from '../clone';
import { createFixturePlanner, ReplayIndeterminateError, type FixtureControl, type FixtureWriteCall } from '../fixtures/adapter';
import {
  PLANNER_PORT_KEYS, PlannerPortError, REPLAY_FEATURE,
  type Anchor, type PlannerPort, type PlannerRecovery, type RecoveryIntent, type Snapshot,
} from '../port';
import { createWorkStore, type QueuedWrite, type WorkStore, type WriteOutcome } from '../store';
import { STATUS_IDS, type Item, type ItemPatch, type Status } from '../types';
import { clock, counter } from './queue-support';
import { Coverage, rng, seedsUnderTest, tick, withContext } from './property-support';

// Stateful property suite for the Work store (the client): seeded random sequences of edits, status moves, archives,
// reviews, creates, undo, polls and reloads race against another device writing to the same Planner, while a courier
// delivers every response in a random order, loses some, defers some requests, and takes the Planner offline. After
// every step the store's confirmed view may only move forward (state version and every item's revision), may never
// claim a revision the Planner does not hold, and every structured conflict must carry a newer current item. A queued
// edit the store sends may only land on the version the user saw (no lost update). At the end, with every delivery
// made and every unconfirmed write resolved through the replay-aware recovery, the store must agree with the Planner
// exactly, each create intent must exist at most once, and every saved edit must still be there unless the item moved
// on since.

const WRITES = new Set<string>(['create', 'patch', 'move', 'setArchived', 'markReviewed', 'updateSettings']);
const GHOST = 'item-ghost-0000';
/** Titles a client edit may set on the seeded items; created items keep their unique titles. */
const CLIENT_TITLES = ['Edited one', 'Edited two'];
const DEVICE_TITLES = ['Device one', 'Device two'];
const NOTES = ['', 'client note', 'other note'];
const PRIORITIES = [null, 'high', 'normal', 'low'] as const;
const SEEDED = ['Seed A', 'Seed B', 'Seed C'];

const sameValue = (a: unknown, b: unknown) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);

/** The typed replay original of a port write, as the fixture's replay route takes it. */
function originalOf(method: string, args: readonly unknown[]): FixtureWriteCall {
  const requestId = String(args[args.length - 1]);
  const id = args[0] as string;
  switch (method) {
    case 'create': return { route: 'create', params: { requestId, fields: args[0] } };
    case 'patch': return { route: 'patch', params: { requestId, id, revision: args[1], patch: args[2] } };
    case 'move': return { route: 'move', params: { requestId, id, revision: args[1], status: args[2], anchor: args[3] } };
    case 'setArchived': return { route: args[2] ? 'archive' : 'restore', params: { requestId, id, revision: args[1] } };
    case 'markReviewed': return { route: 'reviewed', params: { requestId, id, revision: args[1] } };
    default: return { route: 'settings', params: { requestId, settings: args[0] } };
  }
}

type Fault = 'lose' | 'drop' | 'defer';
interface Delivery { method: string; deliver: () => void }

/**
 * The network between the store and the Planner. A request reaches the Planner when it is sent (so the Planner applies
 * writes in send order), but its answer waits until the test delivers it, in any order. A fault applies to the next
 * write: `lose` applies it and loses the answer, `drop` never delivers it, `defer` delivers it only later. `down`
 * refuses every call as unavailable. Every write sent leaves an intent for the recovery, as the live adapter records.
 */
function courier(inner: PlannerPort, control: FixtureControl, hooks: { beforeApply(method: string, args: unknown[]): void; delivered(method: string, value: unknown): void }) {
  const held: Delivery[] = [];
  const intents = new Map<string, RecoveryIntent>();
  let down = false;
  let fault: Fault | null = null;
  const unknown = (requestId: string) => new PlannerPortError({ kind: 'unknown', requestId });
  const hold = (method: string, answer: Promise<unknown>) => new Promise((resolve, reject) => {
    // The answer exists already; it reaches the store only when delivered.
    answer.catch(() => undefined);
    held.push({ method, deliver: () => void answer.then((value) => { hooks.delivered(method, value); resolve(value); }, reject) });
  });
  const port = Object.fromEntries(PLANNER_PORT_KEYS.map((key) => [key, (...args: unknown[]) => {
    if (down) return Promise.reject(new PlannerPortError({ kind: 'unavailable' }));
    const call = () => (inner[key] as (...a: unknown[]) => Promise<unknown>)(...args);
    if (!WRITES.has(key)) return hold(key, call());
    const requestId = String(args[args.length - 1]);
    intents.set(requestId, { v: 1, requestId, sentAfterVersion: control.stateVersion(), call: clonePlain(originalOf(key, args)) });
    const f = fault;
    fault = null;
    if (f === 'drop') return Promise.reject(unknown(requestId));
    if (f === 'defer') {
      held.push({ method: `${key} (deferred request)`, deliver: () => { hooks.beforeApply(key, args); void call().catch(() => undefined); } });
      return Promise.reject(unknown(requestId));
    }
    hooks.beforeApply(key, args);
    const answer = call();
    if (f === 'lose') return answer.then(() => Promise.reject(unknown(requestId)), () => Promise.reject(unknown(requestId)));
    return hold(key, answer);
  }])) as unknown as PlannerPort;

  async function replay(mode: 'lookup' | 'resend', requestId: string) {
    const intent = intents.get(requestId);
    if (!intent) throw new PlannerPortError({ kind: 'replay_indeterminate', requestId, reason: 'no_intent' });
    try {
      return await control.replay({ mode, requestId, original: intent.call as FixtureWriteCall, sentAfterVersion: intent.sentAfterVersion });
    } catch (reason) {
      if (reason instanceof ReplayIndeterminateError) throw new PlannerPortError({ kind: 'replay_indeterminate', requestId, reason: 'evicted' });
      throw reason;
    }
  }
  const recovery: PlannerRecovery = {
    async check(requestId) {
      const answer = await replay('lookup', requestId);
      return answer.outcome === 'replayed' ? { outcome: 'replayed', result: answer.response } : { outcome: 'not_applied' };
    },
    async apply(requestId) {
      const answer = await replay('resend', requestId);
      if (answer.outcome === 'not_applied') throw new PlannerPortError({ kind: 'unknown', requestId });
      return { outcome: answer.outcome, result: answer.response };
    },
    release: (requestId) => void intents.delete(requestId),
    exportIntent: (requestId) => intents.get(requestId) ?? null,
  };

  return {
    port,
    recovery,
    held,
    /** Delivers the held answer at `index`. */
    deliver(index: number) {
      const [delivery] = held.splice(index, 1);
      delivery!.deliver();
    },
    setDown(value: boolean) { down = value; },
    isDown: () => down,
    next(value: Fault | null) { fault = value; },
  };
}

interface SavedPatch { id: string; revision: number; patch: Record<string, unknown> }

const STEPS = 220;
const REQUIRED = [
  'saved', 'revision_conflict', 'unconfirmed', 'local_invalid', 'not_found', 'order_conflict',
  'out_of_order_delivery', 'stale_snapshot_ignored', 'device_write', 'undo',
  'queued', 'queue_sent', 'queue_conflict', 'check_replayed', 'check_not_applied', 'apply_now', 'deferred_request_landed',
] as const;

async function runSequence(seed: number, coverage: Coverage) {
  const r = rng(seed);
  const now = clock();
  const fixture = createFixturePlanner({ now, newId: counter('item'), features: [REPLAY_FEATURE] });
  const { control } = fixture;
  const device = fixture.port;
  const deviceRid = counter(`dev${seed}-`, 8);
  for (const title of SEEDED) await device.create({ title, status: 'next' }, deviceRid());

  let store!: WorkStore;
  /** The cards that stand where another device put them, each with the revision that gave it. */
  const movedElsewhere = new Map<string, number>();
  /** The moves asked for whose outcome is still open, each with the card as the user saw it. */
  const asked: { id: string; status: Status; anchor: Anchor; seen: Item | undefined }[] = [];
  const failures: string[] = [];
  const net = courier(device, control, {
    beforeApply(method, args) {
      // No lost update: a queued edit the store sends only lands on the version the user saw, or on one that
      // already holds the edit. A send at an older revision is refused by the Planner, so only a matching one counts.
      const requestId = String(args[args.length - 1]);
      const entry = store?.getState().queued.find((q) => q.requestId === requestId && q.state === 'sending');
      const move = method === 'move' && !entry ? asked.find(({ id }) => id === args[0]) : undefined;
      const held = move && control.stored().find((i) => i.id === move.id);
      // Moved away and back again, the card stands where the user saw it.
      if (move?.seen && held && move.status === args[2] && sameValue(move.anchor, args[3]) && held.revision === args[1]
        && (movedElsewhere.get(move.id) ?? 0) > move.seen.revision && (held.status !== move.seen.status || held.position !== move.seen.position)) {
        failures.push(`move ${requestId} took a card from where another device had put it after the user made that move`);
      }
      if (method !== 'patch' && method !== 'move') return;
      if (entry) coverage.hit('queue_sent');
      const current = control.stored().find((i) => i.id === args[0]);
      if (!current || current.revision !== args[1]) return;
      const elsewhere = movedElsewhere.get(current.id) ?? 0;
      if (method === 'move') movedElsewhere.delete(current.id);
      if (!entry) return;
      const base = entry.base as Item;
      if (method === 'patch') {
        for (const [field, value] of Object.entries(args[2] as Record<string, unknown>)) {
          const before = (current as unknown as Record<string, unknown>)[field];
          if (!sameValue(before, (base as unknown as Record<string, unknown>)[field]) && !sameValue(before, value)) {
            failures.push(`queued patch ${requestId} overwrote ${field}: Planner had ${JSON.stringify(before)}, the user saw ${JSON.stringify((base as unknown as Record<string, unknown>)[field])}`);
          }
        }
      } else if ((current.status !== base.status || current.position !== base.position) && elsewhere > base.revision) {
        failures.push(`queued move ${requestId} took a card from ${current.status} ${current.position}, where another device had put it (the user saw ${base.status} ${base.position})`);
      }
    },
    delivered(method, value) {
      if (method === 'snapshot' && (value as Snapshot).stateVersion < (store?.getState().confirmed?.stateVersion ?? -1)) coverage.hit('stale_snapshot_ignored');
    },
  });
  store = createWorkStore(net.port, { now, newRequestId: counter(`req${seed}-`, 8), offlineQueue: true, recovery: net.recovery });

  const trace: string[] = [];
  const inflight = new Set<Promise<unknown>>();
  const savedPatches: SavedPatch[] = [];
  const createTitles: string[] = [];
  const confirmedCreates = new Set<string>();
  let createCount = 0;
  const seenRevision = new Map<string, number>();
  let seenVersion = -1;

  const track = <T>(label: string, promise: Promise<T>, onValue?: (value: T) => void) => {
    const settled = promise.then((value) => {
      try {
        onValue?.(value);
      } catch (error) {
        failures.push(`${label}: ${error instanceof Error ? error.message : String(error)}`);
      }
    }, (error) => {
      // Store operations report outcomes; they never throw, whatever the input or the network did.
      failures.push(`${label} threw: ${error instanceof Error ? error.stack : String(error)}`);
    });
    inflight.add(settled);
    void settled.finally(() => inflight.delete(settled));
  };

  const outcomeOf = (label: string, extra?: (o: WriteOutcome) => void) => (o: WriteOutcome) => {
    if (o.status === 'saved') coverage.hit('saved');
    else if (o.status === 'unconfirmed') coverage.hit('unconfirmed');
    else if (o.queued) coverage.hit('queued');
    else coverage.hit(o.error.kind === 'invalid' ? 'local_invalid' : o.error.kind);
    if (o.status === 'failed' && o.error.kind === 'revision_conflict') {
      const { current } = o.error;
      if (current.revision > (control.stored().find((i) => i.id === current.id)?.revision ?? 0)) {
        throw new Error(`${label}: a conflict claimed revision ${current.revision}, newer than the Planner holds`);
      }
    }
    extra?.(o);
  };

  /** Drives `promise` to completion, delivering held answers in order. */
  async function drive<T>(promise: Promise<T>): Promise<T> {
    let done = false;
    let value: T | undefined;
    let failure: unknown;
    promise.then((v) => { done = true; value = v; }, (e) => { done = true; failure = e; });
    for (let i = 0; i < 2_000 && !done; i += 1) {
      if (net.held.length) net.deliver(0);
      await tick();
    }
    if (!done) throw new Error('did not settle');
    if (failure) throw failure;
    return value as T;
  }

  /** The invariants that hold after every step. */
  function checkInvariants() {
    if (failures.length > 0) expect(failures.join('\n')).toBe('');
    const state = store.getState();
    const confirmed = state.confirmed;
    if (!confirmed) return;
    const storedList = control.stored();
    const stored = new Map<string, Item>();
    const titleCounts = new Map<string, number>();
    for (let i = 0; i < storedList.length; i += 1) {
      const item = storedList[i]!;
      if (stored.has(item.id)) expect(stored.size, 'stored ids are unique').toBe(storedList.length);
      stored.set(item.id, item);
      titleCounts.set(item.title, (titleCounts.get(item.title) ?? 0) + 1);
    }
    // The confirmed state version only moves forward, and never past the Planner's.
    const plannerVersion = control.stateVersion();
    const versionOk = Number.isInteger(confirmed.stateVersion) && Number.isInteger(plannerVersion);
    if (!versionOk || !(confirmed.stateVersion >= seenVersion)) {
      expect(Number.isInteger(confirmed.stateVersion), 'confirmed stateVersion is an integer').toBe(true);
      expect(confirmed.stateVersion).toBeGreaterThanOrEqual(seenVersion);
    }
    if (!versionOk || !(confirmed.stateVersion <= plannerVersion)) {
      expect(confirmed.stateVersion).toBeLessThanOrEqual(plannerVersion);
    }
    seenVersion = confirmed.stateVersion;
    const confirmedIds = new Set<string>();
    for (let i = 0; i < confirmed.items.length; i += 1) {
      const item = confirmed.items[i]!;
      confirmedIds.add(item.id);
      const held = stored.get(item.id);
      // No orphan: every confirmed item exists in the Planner, at a revision it actually holds or held.
      if (!held) expect(held, `${item.id} exists in the Planner`).toBeDefined();
      const revOk = Number.isInteger(item.revision) && Number.isInteger(held!.revision);
      if (!revOk || !(item.revision <= held!.revision)) {
        expect(Number.isInteger(item.revision), `${item.id} revision is an integer`).toBe(true);
        expect(item.revision, `${item.id} is not ahead of the Planner`).toBeLessThanOrEqual(held!.revision);
      }
      // Monotone: a stale answer never replaces a newer revision of an item.
      const prevRev = seenRevision.get(item.id) ?? 0;
      if (!revOk || !(item.revision >= prevRev)) {
        expect(item.revision, `${item.id} revision never goes back`).toBeGreaterThanOrEqual(prevRev);
      }
      seenRevision.set(item.id, item.revision);
    }
    if (confirmedIds.size !== confirmed.items.length) expect(confirmedIds.size, 'confirmed ids are unique').toBe(confirmed.items.length);
    const shownIds = new Set<string>();
    for (let i = 0; i < state.items.length; i += 1) shownIds.add(state.items[i]!.id);
    if (shownIds.size !== state.items.length) expect(shownIds.size, 'shown ids are unique').toBe(state.items.length);
    for (const conflict of state.conflicts) {
      const attempted = conflict.attempted as { revision?: number };
      const conflictRevOk = Number.isInteger(conflict.current.revision);
      if (attempted.revision !== undefined && (!conflictRevOk || !(conflict.current.revision > attempted.revision))) {
        expect(Number.isInteger(conflict.current.revision), 'conflict revision is an integer').toBe(true);
        expect(conflict.current.revision, 'a conflict carries a newer item').toBeGreaterThan(attempted.revision);
      }
      const held = stored.get(conflict.itemId);
      if (!held) expect(held, `${conflict.itemId} exists in the Planner`).toBeDefined();
      if (!conflictRevOk || !Number.isInteger(held!.revision) || !(conflict.current.revision <= held!.revision)) {
        expect(Number.isInteger(conflict.current.revision), 'conflict revision is an integer').toBe(true);
        expect(conflict.current.revision).toBeLessThanOrEqual(held!.revision);
      }
    }
    for (const q of state.queued) if (q.state === 'conflict') coverage.hit('queue_conflict');
    // At most once: a create intent never makes two items, whatever was retried, lost, deferred or replayed.
    for (let i = 0; i < createTitles.length; i += 1) {
      const title = createTitles[i]!;
      const count = titleCounts.get(title) ?? 0;
      if (!(count <= 1)) expect(count, title).toBeLessThanOrEqual(1);
    }
  }

  const known = () => store.getState().confirmed?.items ?? [];
  const pickId = (): string => (known().length && !r.chance(0.04) ? r.pick(known()).id : GHOST);
  const seededIds = () => control.stored().filter((i) => SEEDED.includes(i.title) || CLIENT_TITLES.includes(i.title) || DEVICE_TITLES.includes(i.title)).map((i) => i.id);
  const patchFor = (id: string, titles: readonly string[]): Record<string, unknown> => {
    const patch: Record<string, unknown> = {};
    if (seededIds().includes(id) && r.chance(0.4)) patch.title = r.pick(titles);
    if (r.chance(0.6)) patch.notes = r.pick(NOTES);
    if (r.chance(0.4) || !Object.keys(patch).length) patch.priority = r.pick(PRIORITIES);
    return patch;
  };
  const anchorIn = (items: readonly Item[], status: Status, id: string): Anchor => {
    const column = items.filter((i) => i.status === status && i.id !== id);
    const roll = r.next();
    if (roll < 0.08) return { after_id: GHOST };
    if (roll < 0.55 && column.length) return r.chance(0.5) ? { after_id: r.pick(column).id } : { before_id: r.pick(column).id };
    return { place: r.chance(0.5) ? 'top' : 'bottom' };
  };

  async function step() {
    const kind = r.weighted({
      patch: 14, badPatch: 3, move: 10, archive: 6, review: 3, create: 4, undo: 3,
      poll: 6, load: 2, device: 10, deliver: 34, deliverAll: 3, fault: 5, down: 2, up: 3,
      flush: 2, resolve: 3, check: 4, apply: 3,
    });
    switch (kind) {
      case 'patch': {
        const id = pickId();
        const patch = patchFor(id, CLIENT_TITLES);
        trace.push(`patch ${id} ${JSON.stringify(patch)}`);
        track('patch', store.patch(id, patch as ItemPatch), outcomeOf('patch', (o) => {
          if (o.status === 'saved' && o.result.item) savedPatches.push({ id, revision: o.result.item.revision, patch });
        }));
        break;
      }
      case 'badPatch': {
        const patch = r.pick<unknown>([{ status: 'done' }, { title: '' }, { bogus: 1 }, { priority: 'urgent' }, {}, null, 'text']);
        const id = pickId();
        trace.push(`malformed patch ${id} ${JSON.stringify(patch)}`);
        track('malformed patch', store.patch(id, patch as ItemPatch), outcomeOf('malformed patch', (o) => {
          // Partial or malformed input is refused locally, before anything is sent.
          expect(o.status).toBe('failed');
          if (o.status === 'failed') expect(['invalid', 'not_found']).toContain(o.error.kind);
        }));
        break;
      }
      case 'move': {
        const id = pickId();
        const status = r.pick(STATUS_IDS);
        const anchor = anchorIn(store.getState().items, status, id);
        trace.push(`move ${id} ${status} ${JSON.stringify(anchor)}`);
        const move = { id, status, anchor, seen: known().find((i) => i.id === id) };
        asked.push(move);
        track('move', store.move(id, status, anchor).finally(() => asked.splice(asked.indexOf(move), 1)), outcomeOf('move'));
        break;
      }
      case 'archive': {
        const id = pickId();
        const archived = r.chance(0.55);
        trace.push(`setArchived ${id} ${archived}`);
        track('setArchived', store.setArchived(id, archived), outcomeOf('setArchived'));
        break;
      }
      case 'review': {
        const id = pickId();
        trace.push(`markReviewed ${id}`);
        track('markReviewed', store.markReviewed(id), outcomeOf('markReviewed'));
        break;
      }
      case 'create': {
        const title = `Created ${seed}-${(createCount += 1)}`;
        createTitles.push(title);
        const status = r.pick(STATUS_IDS);
        trace.push(`create ${title} ${status}`);
        track('create', store.create({ title, status }), outcomeOf('create', (o) => {
          if (o.status === 'saved') confirmedCreates.add(title);
        }));
        break;
      }
      case 'undo':
        trace.push('undo');
        track('undo', store.undo(), (o) => { if (o.status === 'undone') coverage.hit('undo'); });
        break;
      case 'poll':
        trace.push('poll');
        track('poll', store.poll());
        break;
      case 'load':
        trace.push('load');
        track('load', store.load());
        break;
      case 'device': {
        // Another device writes to the same Planner at its current revision, so the store's view goes stale.
        const items = control.stored();
        const item = r.pick(items);
        const roll = r.next();
        trace.push(`device ${roll < 0.5 ? 'patch' : roll < 0.8 ? 'move' : 'archive'} ${item.id}`);
        if (roll < 0.5) await device.patch(item.id, item.revision, patchFor(item.id, DEVICE_TITLES) as ItemPatch, deviceRid());
        else if (roll < 0.8) {
          const status = r.pick(STATUS_IDS);
          const { item: moved } = await device.move(item.id, item.revision, status, { place: r.chance(0.5) ? 'top' : 'bottom' }, deviceRid());
          // Put where it already was, a card can get another position number, but no new revision: nobody moved it.
          if (moved!.revision !== item.revision && (moved!.status !== item.status || moved!.position !== item.position)) movedElsewhere.set(item.id, moved!.revision);
        } else await device.setArchived(item.id, item.revision, !item.archived_at, deviceRid());
        coverage.hit('device_write');
        break;
      }
      case 'deliver': {
        if (!net.held.length) break;
        const index = r.int(net.held.length);
        const { method } = net.held[index]!;
        trace.push(`deliver #${index} of ${net.held.length} (${method})`);
        if (index > 0) coverage.hit('out_of_order_delivery');
        if (method.endsWith('(deferred request)')) coverage.hit('deferred_request_landed');
        net.deliver(index);
        break;
      }
      case 'deliverAll':
        trace.push(`deliver all ${net.held.length}`);
        while (net.held.length) net.deliver(net.held.length - 1);
        break;
      case 'fault': {
        const fault = r.pick<Fault>(['lose', 'drop', 'defer']);
        trace.push(`next write: ${fault}`);
        net.next(fault);
        break;
      }
      case 'down':
        trace.push('Planner down');
        net.setDown(true);
        break;
      case 'up':
        trace.push('Planner up');
        net.setDown(false);
        break;
      case 'flush':
        trace.push('flush queued');
        track('flush', store.flushQueued());
        break;
      case 'resolve': {
        const entry = r.pick<QueuedWrite | undefined>([...store.getState().queued.filter((q) => q.state === 'conflict' || q.state === 'rejected'), undefined]);
        if (!entry) break;
        const choice = entry.state === 'conflict' && r.chance(0.5) ? 'keep_mine' : 'discard';
        trace.push(`resolve ${entry.queueId} ${choice}`);
        track('resolve', store.resolveQueued(entry.queueId, choice));
        break;
      }
      case 'check': {
        const entry = r.pick([...store.getState().unconfirmed, undefined]);
        if (!entry) break;
        trace.push(`check ${entry.requestId}`);
        track('check', store.checkUnconfirmed(entry.requestId), (o) => {
          if (o === 'confirmed') {
            coverage.hit('check_replayed');
            if (entry.write.op === 'create') confirmedCreates.add(entry.write.fields.title);
          } else if (o === 'not_applied') coverage.hit('check_not_applied');
        });
        break;
      }
      case 'apply': {
        const entry = r.pick([...store.getState().unconfirmed.filter((u) => store.canApply(u.requestId)), undefined]);
        if (!entry) break;
        trace.push(`apply ${entry.requestId}`);
        track('apply', store.retryUnconfirmed(entry.requestId), (o) => {
          if (o === 'confirmed') {
            coverage.hit('apply_now');
            if (entry.write.op === 'create') confirmedCreates.add(entry.write.fields.title);
          }
        });
        break;
      }
    }
  }

  await drive(store.load());
  for (let i = 0; i < STEPS; i += 1) {
    try {
      await step();
      await tick();
      checkInvariants();
    } catch (error) {
      throw withContext(seed, i, trace, error);
    }
  }

  try {
    // Quiesce: the Planner answers again, every held answer is delivered, and nothing is left in flight.
    net.setDown(false);
    net.next(null);
    for (let round = 0; round < 200 && (net.held.length || inflight.size); round += 1) {
      while (net.held.length) net.deliver(0);
      await tick();
    }
    expect(net.held.length + inflight.size, 'quiescent').toBe(0);
    // Resolve every unconfirmed write through the replay-aware recovery: Check, then Apply when it never landed.
    for (let entry = store.getState().unconfirmed[0]; entry; entry = store.getState().unconfirmed[0]) {
      const checked = await drive(store.checkUnconfirmed(entry.requestId));
      if (checked === 'confirmed' && entry.write.op === 'create') confirmedCreates.add(entry.write.fields.title);
      if (checked === 'not_applied') {
        const applied = await drive(store.retryUnconfirmed(entry.requestId));
        if (applied === 'confirmed') coverage.hit('apply_now');
        if (applied === 'confirmed' && entry.write.op === 'create') confirmedCreates.add(entry.write.fields.title);
        expect(['confirmed', 'resolved']).toContain(applied);
      } else expect(['confirmed', 'resolved']).toContain(checked);
    }
    await drive(store.flushQueued());
    for (const entry of [...store.getState().queued]) await drive(store.resolveQueued(entry.queueId, 'discard'));
    await drive(store.load());
    for (let round = 0; round < 50 && (net.held.length || inflight.size); round += 1) {
      while (net.held.length) net.deliver(0);
      await tick();
    }
    checkInvariants();

    const state = store.getState();
    expect(state.pending).toEqual([]);
    expect(state.unconfirmed.map((u) => `${u.requestId} ${u.state} ${JSON.stringify(u.recovery ?? null)}`)).toEqual([]);
    expect(state.queued).toEqual([]);
    expect(state.held).toBeNull();
    // Converged: the store's confirmed view is exactly the Planner's, and nothing else is projected on it.
    const planner = await device.snapshot();
    const byId = (items: readonly Item[]) => [...items].sort((a, b) => a.id.localeCompare(b.id));
    expect(state.confirmed!.stateVersion).toBe(planner.stateVersion);
    expect(byId(state.confirmed!.items)).toEqual(byId(planner.items));
    expect(byId(state.items)).toEqual(byId(planner.items));
    // No lost update: a saved edit is still in the Planner unless the item moved on since.
    for (const saved of savedPatches) {
      const item = planner.items.find((i) => i.id === saved.id)!;
      expect(item.revision).toBeGreaterThanOrEqual(saved.revision);
      if (item.revision === saved.revision) {
        for (const [field, value] of Object.entries(saved.patch)) expect((item as unknown as Record<string, unknown>)[field]).toEqual(value);
      }
    }
    // Exactly once for every create the store confirmed; at most once for the rest.
    for (const title of confirmedCreates) expect(planner.items.filter((i) => i.title === title), title).toHaveLength(1);
    for (const title of createTitles) expect(planner.items.filter((i) => i.title === title).length).toBeLessThanOrEqual(1);
  } catch (error) {
    throw withContext(seed, STEPS, [...trace, '(quiesce and converge)'], error);
  }
}

describe('Work store properties: out-of-order sync, stale revisions, retries and the offline queue', () => {
  const coverage = new Coverage();
  for (const seed of seedsUnderTest()) {
    it(`seed ${seed}: the confirmed view only moves forward and converges with the Planner`, async () => {
      await runSequence(seed, coverage);
    });
  }
  it('the fixed seeds reach every operation class, fault and conflict path', () => {
    expect(coverage.missing(REQUIRED)).toEqual([]);
  });
});
