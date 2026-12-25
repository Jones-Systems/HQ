import type { WorkPersistence } from '../durability';
import { PlannerPortError } from '../port';
import type { WorkLocalPersistence } from '../../live/durable';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { DURABLE_SCHEMA, durableDrafts, registerWorkDurability, resetWorkDurability } from '../durability';
import { createFixturePlanner } from '../fixtures/adapter';
import type { Item } from '../types';
import { changedElsewhere, createWorkStore, DURABLE_SCOPE_NOTE, UNCONFIRMED_SCOPE_NOTE, type QueuedWrite, type WorkStoreOptions } from '../store';
import { clock, counter, gate, memoryPersistence, network, setup, settled, type Harness, type SetupOptions } from './queue-support';

afterEach(() => resetWorkDurability());

const AT = '2026-10-21T15:00:00.000Z';

function queued(write: QueuedWrite['write'], base: QueuedWrite['base'], over: Partial<QueuedWrite> = {}): QueuedWrite {
  return { queueId: crypto.randomUUID(), requestId: `restored-${Math.random().toString(16).slice(2, 10)}`, write, base, queuedAt: AT, state: 'queued', ...over };
}

function unconfirmed(requestId: string, write: QueuedWrite['write'], over: Record<string, unknown> = {}) {
  return { requestId, write, attemptedAt: AT, baseVersion: 3, state: 'unconfirmed', possiblySavedIds: [], intent: null, ...over };
}

const intent = (requestId: string) => ({ v: 1, requestId, sentAfterVersion: 3, call: { route: 'patch', params: { requestId } } });

const document = (parts: { queued?: unknown[]; unconfirmed?: unknown[]; drafts?: unknown[]; typed?: unknown[] } = {}) => ({
  schema: DURABLE_SCHEMA, savedAt: AT, queued: [], unconfirmed: [], drafts: [], ...parts,
});

/** A queued entry as this HQ holds it after finding it on the device: it waits for the person. */
const kept = (entry: QueuedWrite): QueuedWrite => ({ ...entry, state: 'kept' });

const noticeTexts = (h: Harness) => h.store.getState().notices.map((n) => n.text);
const durable = (h: Harness) => h.store.getState().durable;

/** A store over a persistence, not yet loaded. */
const open = (p: ReturnType<typeof memoryPersistence>, options: SetupOptions = {}) => setup({ load: false, recovery: true, ...options, store: { persistence: p.persistence, ...options.store } });

describe('what the store reports', () => {
  it('is off without a persistence and ok with one, and keeps the notes distinct', async () => {
    const plain = await setup();
    expect(durable(plain)).toBe('off');
    const p = memoryPersistence();
    const h = await open(p);
    expect(durable(h)).toBe('ok');
    expect(DURABLE_SCOPE_NOTE).toBe('Queued and unconfirmed changes are kept on this device until resolved.');
    expect(UNCONFIRMED_SCOPE_NOTE).toBe('Unconfirmed changes are kept for this session only.');
  });

  it('puts the queue on whenever a persistence is in effect', async () => {
    const p = memoryPersistence();
    const h = await open(p, { store: { offlineQueue: undefined } });
    await h.store.load();
    await h.goOffline();
    expect(await h.store.patch(h.byTitle('A').id, { notes: 'kept' })).toMatchObject({ queued: { queueId: expect.any(String) } });
  });

  it('uses the persistence registered for its port, and not after a reset', async () => {
    const p = memoryPersistence();
    const now = clock();
    const fixture = createFixturePlanner({ now });
    await fixture.port.create({ title: 'A' }, 'seed-00000001');
    const net = network(fixture.port);
    registerWorkDurability(net.port, p.persistence);
    const store = createWorkStore(net.port, { now });
    expect(store.getState().durable).toBe('ok');
    await store.load();
    net.down();
    await store.poll();
    await store.patch(store.getState().confirmed!.items[0]!.id, { notes: 'registered' });
    await vi.waitFor(() => expect(p.last()?.queued).toHaveLength(1));
    resetWorkDurability();
    expect(createWorkStore(net.port, { now }).getState().durable).toBe('off');
  });
});

describe('the durable hub', () => {
  it('loads once and waits for the load before the store reads or saves', async () => {
    const p = memoryPersistence();
    const open_ = gate();
    p.control.loadGate = open_.opened;
    const h = await open(p);
    const loading = h.store.load();
    await settled();
    expect(p.control.loads).toBe(1);
    expect(h.net.calls).toEqual([]); // load waits for the restore before its first read
    expect(p.control.started).toBe(0);
    open_.open();
    await loading;
    expect(h.net.calls.map((call) => call.method)).toEqual(['snapshot']);
    await h.store.load();
    await h.store.poll();
    expect(p.control.loads).toBe(1);
  });

  it('saves the whole document after every change to queued or unconfirmed, and only then', async () => {
    const p = memoryPersistence();
    const h = await open(p);
    await h.store.load();
    await h.store.poll();
    await settled();
    expect(p.control.started).toBe(0); // nothing changed
    await h.goOffline();
    await h.store.patch(h.byTitle('A').id, { notes: 'kept' });
    await vi.waitFor(() => expect(p.control.started).toBe(1));
    expect(p.last()).toEqual({ schema: DURABLE_SCHEMA, savedAt: expect.stringMatching(/^2026-/u), writer: expect.any(String), queued: [expect.objectContaining({ state: 'queued', write: expect.objectContaining({ op: 'patch' }) })], unconfirmed: [], drafts: [] });
    await h.store.poll(); // no change to the entries
    await settled();
    expect(p.control.started).toBe(1);
    await h.reconnect();
    await vi.waitFor(() => expect(p.last()!.queued).toEqual([]));
    expect(durable(h)).toBe('ok');
  });

  it('coalesces saves: one in flight, then one more with the latest aggregate', async () => {
    const p = memoryPersistence();
    const h = await open(p);
    await h.store.load();
    const a = h.byTitle('A');
    await h.goOffline();
    const release = gate();
    p.control.saveGate = release.opened;
    await h.store.patch(a.id, { notes: '1' });
    await vi.waitFor(() => expect(p.control.started).toBe(1));
    await h.store.patch(a.id, { notes: '2' });
    await h.store.patch(a.id, { notes: '3' });
    await h.store.patch(a.id, { notes: '4' });
    await settled();
    expect(p.control.started).toBe(1);
    release.open();
    await vi.waitFor(() => expect(p.control.started).toBe(2));
    await settled();
    expect(p.control.maxInFlight).toBe(1);
    expect(p.saves).toHaveLength(2);
    expect(p.last()!.queued).toHaveLength(4);
  });

  it('reports a failed save as failed, keeps the entries in memory, and recovers on the next good save', async () => {
    const p = memoryPersistence();
    const h = await open(p);
    await h.store.load();
    const [a, b] = [h.byTitle('A'), h.byTitle('B')];
    await h.goOffline();
    p.control.failSave = true;
    await h.store.patch(a.id, { notes: 'x' });
    await vi.waitFor(() => expect(durable(h)).toBe('failed'));
    expect(h.store.getState().queued).toHaveLength(1);
    p.control.failSave = false;
    await h.store.patch(b.id, { notes: 'y' });
    await vi.waitFor(() => expect(durable(h)).toBe('ok'));
    expect(p.last()!.queued).toHaveLength(2);
  });

  it.each([
    ['a load that rejects', undefined, true],
    ['another schema', { schema: 'something-else/v1', queued: [], unconfirmed: [], drafts: [] }, false],
    ['a wrong shape', { schema: DURABLE_SCHEMA, queued: 'nope', unconfirmed: [], drafts: [] }, false],
    ['a missing list', { schema: DURABLE_SCHEMA, queued: [], unconfirmed: [] }, false],
    ['a non-object', ['queued'], false],
  ])('never saves in a session whose stored document could not be read: %s', async (_name, stored, rejects) => {
    const p = memoryPersistence(stored);
    p.control.failLoad = rejects;
    const h = await open(p);
    await h.store.load();
    expect(durable(h)).toBe('failed');
    await h.goOffline();
    await h.store.patch(h.byTitle('A').id, { notes: 'still kept in memory' });
    await h.store.patch(h.byTitle('B').id, { notes: 'and this' });
    h.faults.next('lose-response');
    await h.store.create({ title: 'Unconfirmed too' });
    await settled();
    expect(p.control.started).toBe(0);
    expect(p.document()).toEqual(stored);
    expect(h.store.getState().queued).toHaveLength(2);
    expect(durable(h)).toBe('failed');
  });

  it.each([[null], [undefined]])('starts empty and saves when the load returns %s', async (stored) => {
    const p = memoryPersistence(stored);
    const h = await open(p);
    await h.store.load();
    expect(durable(h)).toBe('ok');
    expect(noticeTexts(h).some((text) => text.startsWith('Restored'))).toBe(false);
    await h.goOffline();
    await h.store.patch(h.byTitle('A').id, { notes: 'x' });
    await vi.waitFor(() => expect(p.last()!.queued).toHaveLength(1));
  });

  it('waits for the save to settle before it sends a queued write, whether it succeeds or fails', async () => {
    const p = memoryPersistence();
    const h = await open(p);
    await h.store.load();
    await h.goOffline();
    await h.store.patch(h.byTitle('A').id, { notes: 'x' });
    await vi.waitFor(() => expect(p.control.started).toBe(1));
    const release = gate();
    p.control.saveGate = release.opened;
    h.net.up();
    const flush = h.store.poll();
    await vi.waitFor(() => expect(p.control.started).toBe(2));
    await settled();
    expect(h.net.writes()).toEqual([]); // the `sending` state is not on this device yet
    release.open();
    await flush;
    expect(h.net.writes()).toHaveLength(1);
    expect(p.saves.map((doc) => (doc.queued as QueuedWrite[]).map((q) => q.state))).toContainEqual(['sending']);

    p.control.failSave = true;
    await h.goOffline();
    await h.store.patch(h.byTitle('A').id, { notes: 'y' });
    await h.reconnect();
    expect(h.net.writes()).toHaveLength(2); // a failed save does not stop the send
    expect(durable(h)).toBe('failed');
  });

  it('keeps the adapter intent of an unconfirmed write, taken when it became unconfirmed, off the public state', async () => {
    const p = memoryPersistence();
    const h = await open(p);
    await h.store.load();
    h.faults.next('lose-response');
    const outcome = await h.store.patch(h.byTitle('A').id, { notes: 'lost' });
    if (outcome.status !== 'unconfirmed') throw new Error('expected unconfirmed');
    const recorded = h.stub.held.get(outcome.requestId);
    expect(recorded).toBeDefined();
    await vi.waitFor(() => expect(p.last()!.unconfirmed).toEqual([expect.objectContaining({ requestId: outcome.requestId, state: 'unconfirmed', intent: recorded })]));
    expect('intent' in h.store.getState().unconfirmed[0]!).toBe(false);
    h.stub.held.set(outcome.requestId, { ...recorded!, sentAfterVersion: 99 }); // later changes do not rewrite it
    await h.store.reconcile();
    await vi.waitFor(() => expect((p.last()!.unconfirmed as { state: string; intent: unknown }[])[0]).toMatchObject({ state: 'awaiting_decision', intent: recorded }));
  });

  it('stores an unconfirmed write without an intent when the recovery exports none', async () => {
    const p = memoryPersistence();
    const h = await setup({ load: false, store: { persistence: p.persistence } });
    await h.store.load();
    h.faults.next('drop');
    await h.store.create({ title: 'No recovery' });
    await vi.waitFor(() => expect(p.last()!.unconfirmed).toEqual([expect.objectContaining({ intent: null })]));
  });
});

describe('restore', () => {
  /** The stored document for the items of `h`: every state of queued entry and the unconfirmed variants. */
  function everything(h: Harness) {
    const [a, b, c] = ['A', 'B', 'C'].map((title) => h.fixture.control.stored().find((item) => item.title === title)! as Item);
    const settings = { default_tz: 'America/New_York', week_start: 'sun', stale_days: 21 } as const;
    const entries = {
      sending: queued({ op: 'patch', id: a.id, revision: 1, patch: { title: 'A, sending' } }, a, { state: 'sending', requestId: 'sent-before-restart' }),
      queued: queued({ op: 'patch', id: a.id, revision: 1, patch: { notes: 'queued' } }, a),
      conflict: queued({ op: 'patch', id: b.id, revision: 1, patch: { notes: 'mine' } }, b, { state: 'conflict', conflict: { fields: ['notes'], current: { ...b, notes: 'theirs', revision: 2 } } }),
      rejected: queued({ op: 'setArchived', id: c.id, revision: 1, archived: true }, c, { state: 'rejected', error: { kind: 'invalid', errors: [{ field: 'archived', message: 'No.' }] } }),
      settingsConflict: queued({ op: 'updateSettings', settings: { ...settings, stale_days: 30 } }, settings, { state: 'conflict', conflict: { fields: ['stale_days'], current: null, settings: { ...settings, stale_days: 9 } } }),
    };
    const records = {
      plain: unconfirmed('lost-plain', { op: 'patch', id: b.id, revision: 1, patch: { notes: 'lost' } }, { intent: intent('lost-plain') }),
      noIntent: unconfirmed('lost-no-intent', { op: 'create', fields: { title: 'Lost create' } }),
      notApplied: unconfirmed('lost-checked', { op: 'markReviewed', id: c.id, revision: 1 }, { state: 'awaiting_decision', recovery: { kind: 'not_applied', checkedAt: AT }, intent: intent('lost-checked') }),
      held: unconfirmed('lost-held', { op: 'setArchived', id: a.id, revision: 1, archived: true }, { state: 'held', intent: intent('lost-held') }),
      indeterminate: unconfirmed('lost-evicted', { op: 'move', id: c.id, revision: 1, status: 'done', anchor: { place: 'top' } }, { state: 'awaiting_decision', recovery: { kind: 'indeterminate', reason: 'evicted', checkedAt: AT }, intent: intent('lost-evicted') }),
    };
    return { entries, records, ids: { a, b, c } };
  }

  async function restored(options: { planner: 'up' | 'down' } = { planner: 'down' }) {
    const p = memoryPersistence();
    const h = await open(p);
    const stored = everything(h);
    p.set(document({ queued: Object.values(stored.entries), unconfirmed: Object.values(stored.records) }));
    if (options.planner === 'down') h.net.down();
    await h.store.load();
    return { p, h, ...stored };
  }

  it('keeps every entry, asks about a queued one, and turns a sending one into an unconfirmed write', async () => {
    const { h, entries } = await restored();
    const { queued: list, unconfirmed: lost } = h.store.getState();
    expect(list).toEqual([kept(entries.queued), entries.conflict, entries.rejected, entries.settingsConflict]);
    const sending = lost.find((u) => u.requestId === 'sent-before-restart');
    expect(sending).toMatchObject({ state: 'unconfirmed', write: entries.sending.write, possiblySavedIds: [] });
    expect(h.stub.held.has('sent-before-restart')).toBe(false);
  });

  it('calls adoptIntent for each unconfirmed write with an intent, and keeps the one without', async () => {
    const { h, records } = await restored();
    expect(h.stub.adopted).toEqual([records.plain.intent, records.notApplied.intent, records.held.intent, records.indeterminate.intent]);
    expect([...h.stub.held.keys()].sort()).toEqual(['lost-checked', 'lost-evicted', 'lost-held', 'lost-plain']);
    const ids = h.store.getState().unconfirmed.map((u) => u.requestId);
    expect(ids).toEqual(expect.arrayContaining(['lost-plain', 'lost-no-intent', 'lost-checked', 'lost-held', 'lost-evicted', 'sent-before-restart']));
  });

  it('keeps an entry whose intent is missing or not adopted, and a Check then reports no_intent', async () => {
    const p = memoryPersistence();
    const h = await open(p);
    const stored = everything(h);
    h.stub.recovery.adoptIntent = () => false; // not adopted
    p.set(document({ unconfirmed: [stored.records.plain, stored.records.noIntent] }));
    h.net.down();
    await h.store.load();
    expect(h.store.getState().unconfirmed.map((u) => u.requestId)).toEqual(['lost-plain', 'lost-no-intent']);
    h.net.up();
    await h.store.checkUnconfirmed('lost-plain');
    await h.store.checkUnconfirmed('lost-no-intent');
    expect(h.store.getState().unconfirmed.map((u) => u.recovery)).toEqual([
      { kind: 'indeterminate', reason: 'no_intent', checkedAt: expect.any(String) },
      { kind: 'indeterminate', reason: 'no_intent', checkedAt: expect.any(String) },
    ]);
    // The stored intent is kept in the next save even though the adapter did not adopt it.
    await h.store.dismissUnconfirmed('lost-no-intent');
    await vi.waitFor(() => expect(p.last()!.unconfirmed).toEqual([expect.objectContaining({ requestId: 'lost-plain', intent: stored.records.plain.intent })]));
  });

  it('does not offer an Apply that the adapter would refuse after a restart', async () => {
    const { h } = await restored();
    const states = Object.fromEntries(h.store.getState().unconfirmed.map((u) => [u.requestId, [u.state, u.recovery?.kind ?? null]]));
    expect(states['lost-checked']).toEqual(['unconfirmed', null]);
    expect(states['lost-held']).toEqual(['unconfirmed', null]);
    expect(states['lost-evicted']).toEqual(['awaiting_decision', 'indeterminate']);
    expect(h.store.canApply('lost-checked')).toBe(false);
    expect(h.store.getState().held).toBeNull();
  });

  it('shows one info notice with the number restored, and sends nothing for an unconfirmed write', async () => {
    const { h } = await restored({ planner: 'up' });
    expect(noticeTexts(h).filter((text) => text.startsWith('Restored'))).toEqual(['Restored 10 changes kept on this device.']);
    expect(h.store.getState().notices.find((n) => n.text.startsWith('Restored'))!.tone).toBe('info');
    const sent = h.net.writes().map((call) => String(call.args[call.args.length - 1]));
    for (const id of ['sent-before-restart', 'lost-plain', 'lost-no-intent', 'lost-checked', 'lost-held', 'lost-evicted']) expect(sent).not.toContain(id);
  });

  it('sends a restored queued entry only when the person says so, once the Planner answers', async () => {
    const p = memoryPersistence();
    const h = await open(p);
    const a = h.fixture.control.stored().find((item) => item.title === 'A')!;
    const entry = queued({ op: 'patch', id: a.id, revision: 1, patch: { notes: 'from before the restart' } }, a);
    p.set(document({ queued: [entry] }));
    h.net.down();
    await h.store.load();
    await h.reconnect();
    await h.store.flushQueued();
    expect(h.store.getState()).toMatchObject({ queued: [{ state: 'kept' }], save: { kind: 'queued', count: 1 } });
    expect(h.store.getState().items.find(({ id }) => id === a.id)!.notes).toBe('');
    expect(h.net.writes()).toEqual([]);
    await h.goOffline();
    await h.store.resolveQueued(entry.queueId, 'keep_mine');
    expect(h.store.getState().queued).toMatchObject([{ state: 'queued' }]);
    expect(h.net.writes()).toEqual([]);
    await h.reconnect();
    expect(h.store.getState().queued).toEqual([]);
    expect(h.fixture.control.stored().find((item) => item.title === 'A')!.notes).toBe('from before the restart');
    await vi.waitFor(() => expect(p.last()!.queued).toEqual([]));
  });

  it('sends everything restored at once when the person says so, and lets go of what the Planner already has', async () => {
    const p = memoryPersistence();
    const h = await open(p);
    const [a, b, c] = ['A', 'B', 'C'].map((title) => h.fixture.control.stored().find((item) => item.title === title)! as Item);
    p.set(document({
      queued: [
        queued({ op: 'patch', id: a!.id, revision: 1, patch: { priority: 'high' } }, a!), queued({ op: 'patch', id: a!.id, revision: 1, patch: { priority: 'low' } }, { ...a!, priority: 'high' }),
        queued({ op: 'patch', id: c!.id, revision: 1, patch: { kind: 'idea' } }, c!),
      ],
      typed: [{ itemId: b!.id, field: 'notes', text: 'typed', base: '' }, { itemId: c!.id, field: 'notes', text: 'there already', base: '' }],
    }));
    await h.device.patch(c!.id, 1, { kind: 'idea', notes: 'there already' }, h.otherRid());
    await h.store.load();
    expect(h.store.getState()).toMatchObject({ queued: [{ state: 'kept' }, { state: 'kept' }], save: { kind: 'queued', count: 3 } });
    expect(h.store.typed.list()).toMatchObject([{ itemId: b!.id, text: 'typed' }]);
    expect(h.net.writes()).toEqual([]);
    await h.store.sendKept();
    expect(h.net.writes()).toHaveLength(3);
    expect(h.stored('A').priority).toBe('low');
    expect(h.stored('B').notes).toBe('typed');
    expect(h.store.getState().queued).toEqual([]);
    expect(h.store.typed.list()).toEqual([]);
  });

  it('does not hold up what the person does now', async () => {
    const p = memoryPersistence();
    const h = await open(p);
    const a = h.fixture.control.stored().find((item) => item.title === 'A')!;
    const entry = queued({ op: 'patch', id: a.id, revision: 1, patch: { priority: 'high' } }, a);
    p.set(document({ queued: [entry] }));
    await h.store.load();
    expect(await h.store.patch(a.id, { priority: 'low' })).toMatchObject({ status: 'saved' });
    expect(await h.store.undo()).toEqual({ status: 'undone' });
    await h.store.patch(a.id, { priority: 'low' });
    // Send compares it with what it was made over: the priority is another one now, so the person chooses.
    expect(await h.store.resolveQueued(entry.queueId, 'keep_mine')).toBeNull();
    expect(h.store.getState().queued).toMatchObject([{ state: 'conflict', conflict: { fields: ['priority'] } }]);
    expect(h.stored('A').priority).toBe('low');
  });

  it('compares a restored entry like any other: a Planner that moved on is a conflict', async () => {
    const p = memoryPersistence();
    const h = await open(p);
    const a = h.fixture.control.stored().find((item) => item.title === 'A')!;
    const entry = queued({ op: 'patch', id: a.id, revision: 1, patch: { notes: 'mine' } }, a);
    p.set(document({ queued: [entry] }));
    await h.device.patch(a.id, a.revision, { notes: 'theirs' }, h.otherRid());
    await h.store.load();
    await h.store.resolveQueued(entry.queueId, 'keep_mine');
    expect(h.store.getState().queued[0]).toMatchObject({ state: 'conflict', conflict: { fields: ['notes'] } });
    expect(h.net.writes()).toEqual([]);
  });

  it('sets malformed entries aside as they were, for good, and counts them in one warning', async () => {
    const p = memoryPersistence();
    const h = await open(p);
    const a = h.fixture.control.stored().find((item) => item.title === 'A')!;
    const good = queued({ op: 'patch', id: a.id, revision: 1, patch: { notes: 'good' } }, a);
    p.set(document({
      queued: [
        good, {}, { ...good, queueId: '' }, { ...good, queueId: crypto.randomUUID(), state: 'bogus' },
        { ...good, queueId: crypto.randomUUID(), write: { op: 'create', fields: { title: 'never queued' } } },
        { ...good, queueId: crypto.randomUUID(), state: 'conflict' }, // a conflict without its conflict
        { ...good }, // the same queue id twice
      ],
      unconfirmed: [unconfirmed('lost-ok', { op: 'markReviewed', id: a.id, revision: 1 }), { requestId: 'lost-bad' }, 'junk'],
    }));
    h.net.down();
    await h.store.load();
    expect(h.store.getState().queued).toEqual([kept(good)]);
    expect(h.store.getState().unconfirmed.map((u) => u.requestId)).toEqual(['lost-ok']);
    const aside = 'HQ could not read 8 changes kept on this device. They were set aside, not deleted.';
    expect(noticeTexts(h).filter((text) => text.includes('set aside'))).toEqual([aside]);
    expect(noticeTexts(h)).toContain('Restored 2 changes kept on this device.');
    expect(h.store.getState().notices.find((n) => n.text === aside)!.tone).toBe('warning');
    h.store.dismissUnconfirmed('lost-ok');
    await vi.waitFor(() => expect(p.last()).toMatchObject({ unconfirmed: [], damaged: [{}, expect.anything(), expect.anything(), expect.anything(), expect.anything(), good, { requestId: 'lost-bad' }, 'junk'] }));
    // They stay, and are not counted again.
    resetWorkDurability();
    const again = await open(p);
    again.net.down();
    await again.store.load();
    expect(noticeTexts(again).some((text) => text.includes('set aside'))).toBe(false);
    again.store.discardQueued(good.queueId);
    await vi.waitFor(() => expect(p.last()!.queued).toEqual([]));
    expect(p.last()!.damaged).toHaveLength(8);
  });

  it('keeps an unusable intent from losing its write', async () => {
    const p = memoryPersistence();
    const h = await open(p);
    const a = h.fixture.control.stored().find((item) => item.title === 'A')!;
    p.set(document({ unconfirmed: [unconfirmed('lost-odd', { op: 'markReviewed', id: a.id, revision: 1 }, { intent: { v: 2, nonsense: true } })] }));
    h.net.down();
    await h.store.load();
    expect(h.store.getState().unconfirmed.map((u) => u.requestId)).toEqual(['lost-odd']);
    expect(h.stub.adopted).toEqual([]);
    expect(noticeTexts(h).some((text) => text.includes('set aside'))).toBe(false);
  });

  it('makes no notice when nothing is stored', async () => {
    const p = memoryPersistence(document());
    const h = await open(p);
    await h.store.load();
    expect(noticeTexts(h)).toEqual([]);
  });

  it('restores a sent write as unconfirmed even though the Planner applied it: it is never re-sent', async () => {
    const p = memoryPersistence();
    const h = await open(p);
    const a = h.fixture.control.stored().find((item) => item.title === 'A')!;
    p.set(document({ queued: [queued({ op: 'patch', id: a.id, revision: 1, patch: { notes: 'applied before the crash' } }, a, { state: 'sending', requestId: 'crashed-send' })] }));
    await h.device.patch(a.id, a.revision, { notes: 'applied before the crash' }, 'crashed-send');
    await h.store.load();
    await h.store.poll();
    await h.store.flushQueued();
    expect(h.net.writes()).toEqual([]);
    expect(h.store.getState().unconfirmed).toEqual([expect.objectContaining({ requestId: 'crashed-send', state: 'unconfirmed' })]);
    expect(h.store.getState().queued).toEqual([]);
    await vi.waitFor(() => expect(p.last()!.unconfirmed).toEqual([expect.objectContaining({ requestId: 'crashed-send', intent: null })]));
    expect(p.last()!.queued).toEqual([]);
  });
});

describe('several stores on one persistence', () => {
  /** A second store on the first harness's Planner connection and persistence. */
  function second(h: Harness, p: ReturnType<typeof memoryPersistence>, options: Partial<WorkStoreOptions> = {}) {
    return createWorkStore(h.net.port, { now: h.now, newRequestId: counter('two-', 8), persistence: p.persistence, ...options });
  }

  it('gives the stored entries to the first store that claims them, and later stores get none', async () => {
    const p = memoryPersistence();
    const h = await open(p);
    const a = h.fixture.control.stored().find((item) => item.title === 'A')!;
    const entry = queued({ op: 'patch', id: a.id, revision: 1, patch: { notes: 'stored' } }, a);
    p.set(document({ queued: [entry], unconfirmed: [unconfirmed('lost-one', { op: 'markReviewed', id: a.id, revision: 1 })] }));
    h.net.down();
    const other = second(h, p);
    await h.store.load();
    await other.load();
    expect(h.store.getState().queued).toEqual([kept(entry)]);
    expect(h.store.getState().unconfirmed.map((u) => u.requestId)).toEqual(['lost-one']);
    expect(other.getState().queued).toEqual([]);
    expect(other.getState().unconfirmed).toEqual([]);
    expect(other.getState().notices.some((n) => n.text.startsWith('Restored'))).toBe(false);
  });

  it('saves one document with every store entries, so one store never overwrites another', async () => {
    const p = memoryPersistence();
    const h = await open(p);
    await h.store.load();
    const other = second(h, p);
    await other.load();
    const [a, b] = [h.byTitle('A'), h.byTitle('B')];
    await h.goOffline();
    await other.poll();
    await h.store.patch(a.id, { notes: 'from one' });
    await other.patch(b.id, { notes: 'from two' });
    await vi.waitFor(() => expect(p.last()!.queued).toHaveLength(2));
    expect((p.last()!.queued as QueuedWrite[]).map((q) => q.write.op === 'patch' ? q.write.patch : null)).toEqual([{ notes: 'from one' }, { notes: 'from two' }]);
    await h.reconnect(); // the first store sends its entry; the second's stays
    await vi.waitFor(() => expect(p.last()!.queued).toHaveLength(1));
    expect((p.last()!.queued as QueuedWrite[])[0]!.write).toMatchObject({ patch: { notes: 'from two' } });
    h.faults.next('lose-response');
    await h.store.patch(a.id, { title: 'lost one' });
    await vi.waitFor(() => expect(p.last()!.unconfirmed).toHaveLength(1));
    expect(p.last()!.queued).toHaveLength(1);
  });

  it('claims retained entries before a first send and keeps unclaimed drafts', async () => {
    const p = memoryPersistence();
    const h = await open(p);
    const a = h.fixture.control.stored().find((item) => item.title === 'A')!;
    const entry = queued({ op: 'patch', id: a.id, revision: 1, patch: { notes: 'waiting for its store' } }, a);
    p.set(document({ queued: [entry], drafts: [{ text: 'a draft' }] }));
    h.faults.next('lose-response');
    await h.store.create({ title: 'Unconfirmed before any load' }); // first send claims before its durable marker
    await vi.waitFor(() => expect(p.last()!.unconfirmed).toHaveLength(1));
    expect(p.last()!.queued).toEqual([kept(entry)]);
    expect(p.last()!.drafts).toEqual([{ text: 'a draft' }]);
    h.net.down();
    await h.store.load(); // an explicit read preserves the already claimed entries
    expect(h.store.getState().queued).toEqual([kept(entry)]);
    expect(h.store.getState().unconfirmed).toHaveLength(1);
  });
});

describe('the drafts slot', () => {
  it('is absent without a registered persistence', () => {
    expect(durableDrafts(createFixturePlanner().port)).toBeNull();
  });

  it('gives the stored drafts to the first claimant only, and saves them with the queue intact', async () => {
    const p = memoryPersistence();
    const h = await open(p);
    const a = h.fixture.control.stored().find((item) => item.title === 'A')!;
    const entry = queued({ op: 'patch', id: a.id, revision: 1, patch: { notes: 'queued' } }, a);
    p.set(document({ queued: [entry], drafts: [{ id: 'd1', text: 'first' }, { id: 'd2', text: 'second' }] }));
    registerWorkDurability(h.net.port, p.persistence);
    const first = durableDrafts(h.net.port)!;
    const later = durableDrafts(h.net.port)!;
    expect(await first.claim()).toEqual([{ id: 'd1', text: 'first' }, { id: 'd2', text: 'second' }]);
    expect(await later.claim()).toEqual([]);
    first.save([{ id: 'd2', text: 'second, edited' }]);
    await vi.waitFor(() => expect(p.last()!.drafts).toEqual([{ id: 'd2', text: 'second, edited' }]));
    expect(p.last()!.queued).toEqual([entry]); // unclaimed entries are not lost
  });

  it('is not saved before its load settles, and not at all when the stored document is unreadable', async () => {
    const early = memoryPersistence(document({ drafts: [{ id: 'old' }] }));
    const opened = gate();
    early.control.loadGate = opened.opened;
    const port = network(createFixturePlanner().port).port;
    registerWorkDurability(port, early.persistence);
    const slot = durableDrafts(port)!;
    slot.save([{ id: 'new' }]);
    await settled();
    expect(early.control.started).toBe(0);
    opened.open();
    await vi.waitFor(() => expect(early.control.started).toBe(1));
    expect(early.last()!.drafts).toEqual([{ id: 'old' }, { id: 'new' }]);

    const broken = memoryPersistence({ schema: 'other' });
    const other = network(createFixturePlanner().port).port;
    registerWorkDurability(other, broken.persistence);
    const bad = durableDrafts(other)!;
    expect(await bad.claim()).toEqual([]);
    bad.save([{ id: 'x' }]);
    await settled();
    expect(broken.control.started).toBe(0);
    expect(broken.document()).toEqual({ schema: 'other' });
  });
});

describe('ordinary pending writes across a restart', () => {
  it('settles an unknown marker before dispatch and never repeats it after restore', async () => {
    const p = memoryPersistence();
    const h = await open(p);
    await h.store.load();
    const disk = gate();
    p.control.saveGate = disk.opened;
    const held = h.net.hold('create');
    const writing = h.store.create({ title: 'Pending capture' });
    await vi.waitFor(() => expect(p.control.started).toBeGreaterThan(0));
    expect(h.net.writes()).toEqual([]);
    disk.open();
    await held.reached;
    const checkpoint = structuredClone(p.document());
    expect(checkpoint).toMatchObject({ unconfirmed: [{ state: 'unconfirmed', intent: null, write: { op: 'create', fields: { title: 'Pending capture' } } }] });
    const restoredDisk = memoryPersistence(checkpoint);
    const restored = createWorkStore(h.net.port, { persistence: restoredDisk.persistence });
    const writes = h.net.writes().length;
    await restored.load();
    await restored.poll();
    expect(h.net.writes()).toHaveLength(writes);
    const entry = restored.getState().unconfirmed[0]!;
    expect(restored.canApply(entry.requestId)).toBe(false);
    expect(await restored.retryUnconfirmed(entry.requestId)).toBe('refused');
    held.release();
    expect(await writing).toMatchObject({ status: 'saved' });
    await vi.waitFor(() => expect(p.last()!.unconfirmed).toEqual([]));
  });
});

// Both persistence owners independently declare exactly these two methods.
type Equal<X, Y> = (<T>() => T extends X ? 1 : 2) extends (<T>() => T extends Y ? 1 : 2) ? true : false;
type Assert<T extends true> = T;
export type PersistenceBinding = Assert<Equal<WorkPersistence, WorkLocalPersistence>>;

describe('reused queued request hold across restart', () => {
  it('stops before send if recovery holds the store while the sending marker is saving', async () => {
    const p = memoryPersistence();
    const h = await open(p);
    p.set(document({ unconfirmed: [unconfirmed('collision', { op: 'create', fields: { title: 'Unknown' } })] }));
    await h.store.load();
    await h.goOffline();
    await h.store.patch(h.byTitle('A').id, { notes: 'a' });
    await h.store.patch(h.byTitle('B').id, { notes: 'b' });
    const original = structuredClone(h.store.getState().queued);
    await vi.waitFor(() => expect(p.last()?.queued).toEqual(original));
    const saving = gate();
    p.control.saveGate = saving.opened;
    h.net.up();
    const flushing = h.store.flushQueued();
    await vi.waitFor(() => expect(h.store.getState().queued[0]?.state).toBe('sending'));
    h.stub.recovery.check = async () => { throw new PlannerPortError({ kind: 'request_id_reused' }); };
    expect(await h.store.checkUnconfirmed('collision')).toBe('stopped');
    saving.open();
    await flushing;
    expect(h.net.writes()).toEqual([]);
    expect(h.store.getState().queued).toEqual(original);
    expect(h.store.getState().held).toMatchObject({ requestId: 'collision' });
    await vi.waitFor(() => expect(p.last()?.queued).toEqual(original));
    await h.store.flushQueued();
    expect(h.net.writes()).toEqual([]);
    h.store.dismissUnconfirmed('collision');
    expect(h.store.getState().held).toBeNull();
    await h.store.flushQueued();
    expect(h.net.writes()).toHaveLength(2);
    expect(new Set(h.net.writes().map((call) => call.args.at(-1))).size).toBe(2);
    expect(h.stored('A').notes).toBe('a');
    expect(h.stored('B').notes).toBe('b');
  });

  it('restores rejected A as a hold on B, without sending or allocating identities until A is discarded', async () => {
    const p = memoryPersistence();
    const h = await open(p);
    await h.store.load();
    const [a, b] = [h.byTitle('A'), h.byTitle('B')];
    await h.goOffline();
    await h.store.patch(a.id, { notes: 'a' });
    await h.store.patch(b.id, { notes: 'b' });
    h.net.failNext('patch', { kind: 'request_id_reused' });
    await h.reconnect();
    const stored = structuredClone(h.store.getState().queued);
    const heldQueue = [stored[0]!, kept(stored[1]!)];
    const rejectedId = heldQueue[0]!.requestId;
    await vi.waitFor(() => expect(p.last()?.queued).toEqual(stored));

    // A fresh hub and store read the serialized v1 document, over the same Planner.
    resetWorkDurability();
    const newRequestId = vi.fn(counter('restart-', 8));
    const restarted = createWorkStore(h.net.port, { now: h.now, persistence: p.persistence, newRequestId });
    const before = h.net.writes().length;
    await restarted.load();
    await restarted.flushQueued();
    await restarted.flushQueued();
    h.net.down();
    await restarted.poll();
    h.net.up();
    await restarted.poll();
    await restarted.flushQueued();
    expect(restarted.getState().held).toMatchObject({ requestId: rejectedId });
    expect(restarted.getState().queued).toEqual(heldQueue);
    expect(h.net.writes()).toHaveLength(before);
    expect(newRequestId).not.toHaveBeenCalled();
    expect(h.stored('A').notes).not.toBe('a');
    expect(h.stored('B').notes).not.toBe('b');

    await restarted.resolveQueued(heldQueue[1]!.queueId, 'keep_mine');
    expect(h.net.writes()).toHaveLength(before);
    await restarted.resolveQueued(heldQueue[0]!.queueId, 'discard');
    await restarted.flushQueued();
    expect(restarted.getState().held).toBeNull();
    expect(restarted.getState().queued).toEqual([]);
    expect(h.net.writes()).toHaveLength(before + 1);
    const sent = h.net.writes().at(-1)!;
    expect(sent.args[0]).toBe(b.id);
    expect(sent.args.at(-1)).not.toBe(rejectedId);
    expect(newRequestId).toHaveBeenCalledTimes(1);
    expect(h.stored('B').notes).toBe('b');
  });
});

describe('typed text', () => {
  const typed = (title: string, text: string, over: Record<string, unknown> = {}) => (h: Harness) => ({ itemId: h.byTitle(title).id, field: 'notes', text, base: '', ...over });
  /** The IDs a fresh fixture gives A, B and C, so a stored document can name them. */
  const ids = async () => { const h = await setup(); return (entry: ReturnType<typeof typed>) => entry(h); };

  it('is stored as it is typed, and only while there is some', async () => {
    const p = memoryPersistence();
    const h = await open(p);
    await h.store.load();
    const { id } = h.byTitle('A');
    h.store.typeText(id, 'notes', 'half a tho');
    await vi.waitFor(() => expect(p.last()).toMatchObject({ typed: [{ itemId: id, field: 'notes', text: 'half a tho', base: '' }] }));
    expect(h.net.writes()).toEqual([]);
    expect(await h.store.saveText(id, 'notes')).toMatchObject({ status: 'saved' });
    await vi.waitFor(() => expect(p.last()).not.toHaveProperty('typed'));
  });

  it('that waited is sent after a restart when the person says so, without its card being opened', async () => {
    const at = await ids();
    const p = memoryPersistence(document({ typed: [at(typed('A', 'kept'))] } as never));
    const h = await open(p);
    await h.store.load();
    expect(noticeTexts(h)).toEqual(['Restored 1 change kept on this device.']);
    const { id } = h.byTitle('A');
    // Neither leaving the field nor Escape is an answer.
    expect(await h.store.saveText(id, 'notes')).toBeNull();
    h.store.typeText(id, 'notes', 'kept, and more');
    h.store.revertText(id, 'notes');
    expect(await h.store.saveText(id, 'notes')).toBeNull();
    expect(h.store.typed.list()).toMatchObject([{ text: 'kept' }]);
    expect(h.net.writes()).toEqual([]);
    expect(await h.store.sendKeptText(id, 'notes')).toMatchObject({ status: 'saved' });
    expect(h.stored('A').notes).toBe('kept');
    expect(h.store.typed.list()).toEqual([]);
  });

  it('is asked about once more when the field changed elsewhere meanwhile, and is ordinary text once it is changed', async () => {
    const at = await ids();
    const p = memoryPersistence(document({ typed: [at(typed('A', 'mine')), at(typed('B', 'mine'))] } as never));
    const h = await open(p);
    await h.store.load();
    const [a, b] = [h.byTitle('A'), h.byTitle('B')];
    await h.device.patch(a.id, 1, { notes: 'theirs' }, h.otherRid());
    expect(await h.store.sendKeptText(a.id, 'notes')).toMatchObject({ status: 'failed', error: { kind: 'revision_conflict' } });
    expect(h.stored('A').notes).toBe('theirs');
    expect(changedElsewhere(h.store.getState(), h.store.typed.get(a.id, 'notes')!)).toBe(true);
    h.store.typeText(b.id, 'notes', 'mine, finished');
    expect(await h.store.saveText(b.id, 'notes')).toMatchObject({ status: 'saved' });
    expect(h.stored('B').notes).toBe('mine, finished');
  });

  it('that no save had taken yet when HQ closed is shown on the board and waits after a restart', async () => {
    const p = memoryPersistence();
    const h = await open(p);
    await h.store.load();
    const { id } = h.byTitle('A');
    h.store.typeText(id, 'notes', 'the last words');
    h.store.typeText(id, 'title', '  Renamed ');
    await vi.waitFor(() => expect(p.last()).toMatchObject({ typed: [{ text: 'the last words' }, { text: '  Renamed ' }] }));
    resetWorkDurability();
    const next = await open(p);
    next.net.down();
    await next.store.load();
    expect(next.store.getState().save).toEqual({ kind: 'offline', queued: 2 });
    next.net.up();
    await next.store.poll();
    expect(next.net.writes()).toEqual([]);
    await next.store.sendKept();
    expect(next.stored('A')).toBeUndefined();
    expect(next.stored('Renamed').notes).toBe('the last words');
    expect(next.store.typed.list()).toEqual([]);
    expect(next.net.writes()).toHaveLength(2);
  });

  it('that a save may have taken is never sent again by itself, whatever was typed since', async () => {
    const p = memoryPersistence();
    const h = await open(p);
    await h.store.load();
    const { id } = h.byTitle('A');
    h.faults.next('drop');
    h.store.typeText(id, 'notes', 'sent once');
    const outcome = await h.store.saveText(id, 'notes');
    h.store.dismissUnconfirmed(outcome?.status === 'unconfirmed' ? outcome.requestId : '');
    h.store.typeText(id, 'notes', 'sent once, and');
    h.store.typeText(id, 'notes', 'sent once');
    await vi.waitFor(() => expect(p.last()).toMatchObject({ unconfirmed: [], typed: [{ text: 'sent once' }] }));
    for (let restarts = 0; restarts < 2; restarts += 1) {
      resetWorkDurability();
      const next = await open(p);
      await next.store.load();
      expect(next.store.typed.list()).toMatchObject([{ text: 'sent once' }]);
      expect(next.net.writes()).toEqual([]);
    }
  });

  it('that cannot be saved as it is stays in its field after a restart', async () => {
    const at = await ids();
    const p = memoryPersistence(document({ typed: [at(typed('A', '', { field: 'title', base: 'A' }))] } as never));
    const h = await open(p);
    await h.store.load();
    expect(h.store.typed.list()).toMatchObject([{ field: 'title', text: '' }]);
    expect(h.net.writes()).toEqual([]);
  });

  it('from two windows for the same field is all kept: the second follows once the first is settled, and is not sent unseen', async () => {
    const at = await ids();
    const stored = [at(typed('A', 'from one')), at(typed('A', 'from two')), at(typed('B', 'other'))];
    const p = memoryPersistence(document({ typed: stored } as never));
    const one = await open(p);
    await one.store.load();
    expect(one.store.typed.list().map(({ text }) => text)).toEqual(['from one', 'other']);
    one.store.discardText(one.byTitle('B').id, 'notes');
    await vi.waitFor(() => expect((p.last()!.typed as { text: string }[]).map(({ text }) => text).sort()).toEqual(['from one', 'from two']));
    one.store.discardText(one.byTitle('A').id, 'notes');
    expect(one.store.typed.list()).toEqual([at(typed('A', 'from two', { kept: 'from two' }))]);
    await one.store.flushQueued();
    expect(one.net.writes()).toEqual([]);
  });

  it('that cannot be read is set aside, and the rest is kept', async () => {
    const at = await ids();
    const p = memoryPersistence(document({ typed: [at(typed('A', 'kept')), { itemId: 'x', field: 'status', text: 'no', base: '' }, null] } as never));
    const h = await open(p);
    h.net.down();
    await h.store.load();
    expect(h.store.typed.list()).toMatchObject([{ text: 'kept' }]);
    expect(noticeTexts(h)).toContain('HQ could not read 2 changes kept on this device. They were set aside, not deleted.');
  });
});

describe('a file from an HQ that kept typed text inside its writes', () => {
  const V1 = 'hq.work-durable/v1';
  const LEFT = { notes: 'typed offline' };
  async function upgraded(parts: (item: Item) => Parameters<typeof document>[0], options: SetupOptions = {}) {
    const p = memoryPersistence();
    const h = await open(p, options);
    const a = h.fixture.control.stored().find((item) => item.title === 'A')! as Item;
    p.set({ ...document(parts(a)), schema: V1 });
    h.net.down();
    await h.store.load();
    return { p, h, a };
  }
  const patchOf = (a: Item, patch: Record<string, unknown>) => ({ op: 'patch' as const, id: a.id, revision: a.revision, patch });

  it('has that text moved to where only a confirmation or a discard removes it, and sends it when the person says so', async () => {
    const { p, h, a } = await upgraded((item) => ({ queued: [queued(patchOf(item, LEFT), item), queued(patchOf(item, { ...LEFT, notes: 'typed later', kind: 'idea' }), { ...item, ...LEFT })] }));
    expect(h.store.typed.list()).toEqual([{ itemId: a.id, field: 'notes', text: 'typed later', base: '', kept: 'typed later' }]);
    expect(h.store.getState().queued).toMatchObject([{ write: { patch: { kind: 'idea' } } }]);
    h.net.up();
    await h.store.sendKept();
    expect(h.stored('A')).toMatchObject({ notes: 'typed later', kind: 'idea' });
    await vi.waitFor(() => expect(p.last()).toMatchObject({ schema: DURABLE_SCHEMA, queued: [] }));
    expect(p.last()).not.toHaveProperty('typed');
  });

  it('keeps the text of an unconfirmed write after Stop tracking and a restart, and asks before saving it', async () => {
    const { p, h, a } = await upgraded((item) => ({ unconfirmed: [unconfirmed('lost-note', patchOf(item, LEFT), { intent: intent('lost-note') })] }));
    expect(h.stub.adopted).toEqual([intent('lost-note')]);
    h.store.dismissUnconfirmed('lost-note');
    await vi.waitFor(() => expect(p.last()).toMatchObject({ unconfirmed: [], typed: [{ itemId: a.id, text: 'typed offline', base: null }] }));
    resetWorkDurability();
    const next = await open(p);
    await next.store.load();
    expect(next.net.writes()).toEqual([]);
    expect(next.store.typed.list()).toMatchObject([{ text: 'typed offline' }]);
    expect(changedElsewhere(next.store.getState(), next.store.typed.list()[0]!)).toBe(true);
    await next.store.keepText(a.id, 'notes');
    expect(next.stored('A').notes).toBe('typed offline');
  });

  it('keeps readable text whose base is damaged, and leaves a refused reused ID as it was', async () => {
    const reused = (item: Item) => queued(patchOf(item, { title: 'Held' }), item, { state: 'rejected', error: { kind: 'request_id_reused', requestId: 'x' } as never });
    const { h, a } = await upgraded((item) => ({ queued: [{ ...queued(patchOf(item, LEFT), item), base: null }, reused(item)] }));
    expect(h.store.typed.list()).toEqual([{ itemId: a.id, field: 'notes', text: 'typed offline', base: null, kept: 'typed offline' }]);
    expect(h.store.getState()).toMatchObject({ held: { requestId: expect.any(String) }, queued: [{ write: { patch: { title: 'Held' } } }] });
  });

  it('is written in a version that earlier copies refuse to write over', () => {
    // Every HQ with this file so far saves only over a document whose schema is exactly v1.
    expect(DURABLE_SCHEMA).not.toBe(V1);
  });
});

describe('a damaged entry', () => {
  it.each([
    ['a list with nothing in it to show', { next_steps: [null] }],
    ['a list that is not one', { next_steps: 'Wash' }],
    ['a value HQ does not know', { kind: { is: 'odd' } }],
  ])('is set aside before the card shows it: %s', async (_name, patch) => {
    const p = memoryPersistence();
    const h = await open(p);
    const a = h.fixture.control.stored().find((item) => item.title === 'A')! as Item;
    p.set(document({ queued: [queued({ op: 'patch', id: a.id, revision: 1, patch: patch as never }, a, { state: 'conflict', conflict: { fields: Object.keys(patch), current: a } })] }));
    h.net.down();
    await h.store.load();
    expect(h.store.getState().queued).toEqual([]);
    expect(noticeTexts(h)).toContain('HQ could not read 1 change kept on this device. It was set aside, not deleted.');
  });

  it('typed text whose base is damaged is still shown', async () => {
    const p = memoryPersistence();
    const h = await open(p);
    const { id } = h.fixture.control.stored().find((item) => item.title === 'A')!;
    p.set(document({ typed: [{ itemId: id, field: 'notes', text: 'readable', base: null }] } as never));
    h.net.down();
    await h.store.load();
    expect(h.store.typed.list()).toEqual([{ itemId: id, field: 'notes', text: 'readable', base: null, kept: 'readable' }]);
  });
});

it('keeps the recorded intent of a lost request through a second restart, beside its text', async () => {
  const p = memoryPersistence();
  const h = await open(p);
  const a = h.fixture.control.stored().find((item) => item.title === 'A')! as Item;
  p.set(document({
    unconfirmed: [unconfirmed('lost-note', { op: 'patch', id: a.id, revision: 1, patch: { notes: 'mine' } }, { intent: intent('lost-note') })],
    typed: [{ itemId: a.id, field: 'notes', text: 'mine', base: '' }],
  } as never));
  h.net.down();
  await h.store.load();
  h.store.typeText(a.id, 'title', 'something else');
  await vi.waitFor(() => expect(p.last()).toMatchObject({ typed: [{}, {}] }));
  expect(p.last()!.unconfirmed).toMatchObject([{ requestId: 'lost-note', intent: intent('lost-note') }]);
});

describe('two windows on one file', () => {
  /** A file with the revision check of the real one: a save over a document this window has not read is refused. */
  function shared() {
    let [stored, revision]: [unknown, number] = [null, 0];
    const window = () => {
      let seen = 0;
      const faults = { save: false };
      return { faults, persistence: {
        load: async () => { seen = revision; return structuredClone(stored); },
        save: async (value: unknown) => {
          if (faults.save || seen !== revision) throw new Error('conflict');
          stored = structuredClone(value);
          seen = revision += 1;
        },
      } };
    };
    return { window, document: () => stored as { typed?: { text: string }[]; queued: unknown[]; drafts: unknown[] } };
  }
  async function twoWindows() {
    const file = shared();
    const [first, second] = [file.window(), file.window()];
    const h = await setup({ load: false, recovery: true, store: { persistence: first.persistence } });
    const other = createWorkStore(h.net.port, { now: h.now, newRequestId: counter('two-', 8), persistence: second.persistence });
    await h.store.load();
    await other.load();
    await h.goOffline();
    await other.poll();
    return { file, h, other, second, id: h.byTitle('A').id };
  }
  const texts = (file: ReturnType<typeof shared>) => (file.document().typed ?? []).map(({ text }) => text).sort();

  it('keeps the text of both, for the same field too, and shows both after a restart', async () => {
    const { file, h, other, id } = await twoWindows();
    h.store.typeText(id, 'notes', 'from one');
    await settled();
    other.typeText(id, 'notes', 'from two');
    await vi.waitFor(() => expect(texts(file)).toEqual(['from one', 'from two']));
    expect(other.getState().durable).toBe('ok');
    h.store.typeText(id, 'notes', 'from one, longer');
    await vi.waitFor(() => expect(texts(file)).toEqual(['from one, longer', 'from two']));
    other.discardText(id, 'notes');
    await vi.waitFor(() => expect(texts(file)).toEqual(['from one, longer']));
    other.typeText(id, 'notes', 'from two again');
    await vi.waitFor(() => expect(texts(file)).toHaveLength(2));

    const next = createWorkStore(h.net.port, { now: h.now, persistence: file.window().persistence });
    await next.load();
    const [shown] = next.typed.list();
    next.discardText(id, 'notes');
    expect([shown!.text, next.typed.list()[0]!.text].sort()).toEqual(['from one, longer', 'from two again']);
  });

  it('keeps refusing while the drafts of two windows cannot be stored together, and never replaces the other one', async () => {
    const file = shared();
    const [first, second] = [file.window(), file.window()].map(({ persistence }) => {
      const port = createFixturePlanner().port;
      registerWorkDurability(port, persistence);
      return durableDrafts(port)!;
    });
    await Promise.all([first!.claim(), second!.claim()]);
    const draft = (title: string) => ({ id: 'hq-draft-1', fields: { title }, createdAt: '2026-11-12T14:00:00.000Z' });
    first!.save([draft('from one')]);
    await first!.settle();
    for (const title of ['from two', 'from two, longer', 'from two, again']) {
      second!.save([draft(title)]);
      await second!.settle();
      expect(second!.status()).toBe('failed');
      expect(file.document().drafts).toEqual([draft('from one')]);
    }
    // Once the other window's draft is gone, this window's is kept.
    first!.save([]);
    await first!.settle();
    await second!.settle();
    expect(second!.status()).toBe('ok');
    expect(file.document().drafts).toEqual([draft('from two, again')]);
  });

  it('says so, for as long as it is true, when a change could not be kept, and keeps trying', async () => {
    const { file, other, second, id } = await twoWindows();
    second.faults.save = true;
    other.typeText(id, 'notes', 'from two');
    await other.saveText(id, 'notes');
    await vi.waitFor(() => expect(other.getState().durable).toBe('failed'));
    await vi.waitFor(() => expect(other.getState().notices.map(({ text }) => text)).toContain('The Planner is unavailable, and HQ could not keep your changes on this device. Keep HQ open until they are sent.'));
    expect(other.getState().notices.some(({ text }) => text.includes('Changes are kept'))).toBe(false);
    second.faults.save = false;
    await other.poll();
    await vi.waitFor(() => expect(other.getState().durable).toBe('ok'));
    expect(texts(file)).toEqual(['from two']);
  });

  it('never writes over a file that a newer HQ has written meanwhile', async () => {
    const newer = { schema: 'hq.work-durable/v3', queued: [], unconfirmed: [], drafts: [] };
    let [stored, refuse]: [unknown, boolean] = [null, false];
    const h = await setup({ load: false, store: { persistence: { load: async () => stored, save: async (value) => { if (refuse) throw new Error('conflict'); stored = value; } } } });
    await h.store.load();
    [stored, refuse] = [newer, true];
    h.store.typeText(h.byTitle('A').id, 'notes', 'mine');
    await vi.waitFor(() => expect(durable(h)).toBe('failed'));
    refuse = false;
    h.store.typeText(h.byTitle('A').id, 'notes', 'mine, longer');
    await settled();
    expect(stored).toBe(newer);
  });
});
