import { afterEach, describe, expect, it, vi } from 'vitest';
import { createPlannerLive } from '../../live';
import { fixtureTransport } from '../../live/test/support';
import { resetWorkDurability } from '../durability';
import { createFixturePlanner } from '../fixtures/adapter';
import { REPLAY_FEATURE } from '../port';
import { createWorkStore, type WorkStore } from '../store';
import type { ItemPatch } from '../types';
import { clock, counter, memoryPersistence } from './queue-support';

// Two changes to one card that were both lost. Applying the first gives the card a new revision, so the Planner
// refuses the second as it was sent, though only the person's own change altered the card.

afterEach(() => resetWorkDurability());

interface Change { route: 'patch' | 'move'; make(store: WorkStore, id: string): Promise<unknown> }
const pick = (patch: ItemPatch): Change => ({ route: 'patch', make: (store, id) => store.patch(id, patch) });
const status: Change = { route: 'move', make: (store, id) => store.move(id, 'active', { place: 'top' }) };
const text = (field: 'notes' | 'title', value: string): Change => ({
  route: 'patch', make: (store, id) => { store.typeText(id, field, value); return store.saveText(id, field); },
});

/** Both changes are sent and lost, and a Check proves that neither landed. `restart`: HQ is opened again before it. */
async function lostTwice(first: Change, second: Change, { restart = false, file = (value: unknown) => value } = {}) {
  const now = clock();
  const fixture = createFixturePlanner({ now, newId: counter('item'), features: [REPLAY_FEATURE] });
  const id = (await fixture.port.create({ title: 'A', status: 'next' }, 'seed-00000001')).item!.id;
  const wire = fixtureTransport(fixture);
  const device = memoryPersistence();
  const newRequestId = counter('req-', 8);
  const open = async () => {
    resetWorkDurability();
    const planner = createPlannerLive(wire.transport);
    const opened = createWorkStore(planner.port, { now, newRequestId, recovery: planner.recovery, persistence: device.persistence });
    await opened.load();
    return opened;
  };
  let store = await open();
  for (const { route, make } of [first, second]) {
    wire.next(route, 'drop');
    await make(store, id);
  }
  if (restart) {
    await vi.waitFor(() => expect(device.last()).toMatchObject({ unconfirmed: [{ state: 'unconfirmed' }, { state: 'unconfirmed' }] }));
    device.set(file(device.last()));
    store = await open();
  }
  await store.reconcile();
  const requests = store.getState().unconfirmed;
  expect(requests.map(({ recovery }) => recovery?.kind)).toEqual(['not_applied', 'not_applied']);
  const stored = () => fixture.control.stored().find((item) => item.id === id)!;
  return {
    store, stored,
    phone: (patch: ItemPatch) => fixture.port.patch(id, stored().revision, patch, 'phone-00000001'),
    /** Apply on each, in this order. */
    async apply(order = [0, 1]) {
      for (const at of order) await store.retryUnconfirmed(requests[at]!.requestId);
      await vi.waitFor(() => expect(store.getState()).toMatchObject({ unconfirmed: [], pending: [] }));
      await store.flushQueued();
    },
    said: () => store.getState().notices.map((notice) => notice.text).join('\n'),
  };
}

describe('two lost changes to one card, applied one after the other', () => {
  it.each([
    ['two picks', pick({ horizon: 'later' }), pick({ priority: 'high' }), { horizon: 'later', priority: 'high' }],
    ['notes and a title', text('notes', 'mine'), text('title', 'A, renamed'), { notes: 'mine', title: 'A, renamed' }],
    ['a pick and notes', pick({ horizon: 'later' }), text('notes', 'mine'), { horizon: 'later', notes: 'mine' }],
    ['a status and a pick', status, pick({ priority: 'high' }), { status: 'active', priority: 'high' }],
    ['a pick and a status', pick({ priority: 'high' }), status, { status: 'active', priority: 'high' }],
  ])('are both saved: %s', async (_name, first, second, expected) => {
    for (const restart of [false, true]) {
      for (const order of [[0, 1], [1, 0]]) {
        const h = await lostTwice(first, second, { restart });
        await h.apply(order);
        expect(h.stored()).toMatchObject(expected);
        expect(h.store.getState()).toMatchObject({ queued: [], conflicts: [], save: { kind: 'saved' } });
        expect(h.store.typed.list()).toEqual([]);
        expect(h.said()).not.toMatch(/not applied|not sent/u);
      }
    }
  });

  it('keeps the second for the person when someone else changed the same field', async () => {
    const h = await lostTwice(pick({ horizon: 'later' }), pick({ priority: 'high' }));
    await h.phone({ priority: 'low' });
    await h.apply();
    expect(h.stored()).toMatchObject({ horizon: 'later', priority: 'low' });
    const [entry] = h.store.getState().queued;
    expect(entry).toMatchObject({ state: 'conflict', write: { patch: { priority: 'high' } }, conflict: { fields: ['priority'] } });
    await h.store.resolveQueued(entry!.queueId, 'keep_mine');
    expect(h.stored()).toMatchObject({ horizon: 'later', priority: 'high' });
  });

  it('keeps a change from a file that does not say what it was made over, and asks', async () => {
    const withoutBase = (value: unknown) => {
      const stored = value as { unconfirmed: { base?: unknown }[] };
      return { ...stored, unconfirmed: stored.unconfirmed.map(({ base: _base, ...entry }) => entry) };
    };
    const h = await lostTwice(pick({ horizon: 'later' }), pick({ priority: 'high' }), { restart: true, file: withoutBase });
    await h.apply();
    expect(h.stored()).toMatchObject({ horizon: 'later', priority: null });
    expect(h.store.getState().queued).toMatchObject([{ state: 'conflict', write: { patch: { priority: 'high' } } }]);
  });
});
