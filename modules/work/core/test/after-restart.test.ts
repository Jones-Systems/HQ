import { afterEach, describe, expect, it, vi } from 'vitest';
import { createPlannerLive } from '../../live';
import { fixtureTransport } from '../../live/test/support';
import { resetWorkDurability } from '../durability';
import { createFixturePlanner } from '../fixtures/adapter';
import { REPLAY_FEATURE } from '../port';
import { createWorkStore } from '../store';
import { clock, counter, gate, memoryPersistence, settled, setup } from './queue-support';

// HQ sends a change by itself only in the session it was made in. What it finds on this device when it opens may be an
// earlier version of the change, may have been sent already, or may be on its way from another window: nobody can tell.
// So it is shown, and it is sent only when the person says so.

afterEach(() => resetWorkDurability());

async function planner() {
  const now = clock();
  const fixture = createFixturePlanner({ now, newId: counter('item'), features: [REPLAY_FEATURE] });
  const seed = counter('seed-', 8);
  const add = async (title: string) => (await fixture.port.create({ title, status: 'next' }, seed())).item!.id;
  const [b, a] = [await add('B'), await add('A')]; // A above B
  const wire = fixtureTransport(fixture);
  const device = memoryPersistence();
  const newRequestId = counter('req-', 8);
  /** Another HQ on the same Planner and the same file. */
  const open = async (restart = true) => {
    if (restart) resetWorkDurability();
    const { port, recovery } = createPlannerLive(wire.transport);
    const store = createWorkStore(port, { now, newRequestId, recovery, persistence: { ...device.persistence } });
    await store.load();
    await store.poll();
    await settled();
    return store;
  };
  const stored = (id: string) => fixture.control.stored().find((item) => item.id === id)!;
  const order = () => fixture.control.stored().filter(({ status }) => status === 'next').sort((x, y) => x.position - y.position).map(({ title }) => title);
  return { a, b, device, fixture, open, order, seed, stored, wire, writes: wire.writes };
}

describe('after HQ was closed', () => {
  it('does not send notes again that the Planner took while this device could not be written', async () => {
    const h = await planner();
    const store = await h.open();
    store.typeText(h.a, 'notes', 'once');
    await vi.waitFor(() => expect(h.device.last()).toMatchObject({ typed: [{ text: 'once' }] }));
    h.device.control.failSave = true;
    h.wire.next('patch', 'lose-response');
    expect(await store.saveText(h.a, 'notes')).toMatchObject({ status: 'unconfirmed' });
    expect(h.stored(h.a)).toMatchObject({ notes: 'once', revision: 2 });
    const sent = h.writes().length;
    // Someone clears them before HQ is opened again.
    await h.fixture.port.patch(h.a, 2, { notes: '' }, h.seed());
    h.device.control.failSave = false;
    await h.open();
    expect(h.writes()).toHaveLength(sent);
    expect(h.stored(h.a).notes).toBe('');
  });

  it('does not send the beginning of a text whose rest never reached this device', async () => {
    const h = await planner();
    const store = await h.open();
    store.typeText(h.a, 'notes', 'fir');
    await vi.waitFor(() => expect(h.device.last()).toMatchObject({ typed: [{ text: 'fir' }] }));
    h.device.control.saveGate = gate().opened;
    store.typeText(h.a, 'notes', 'first and last');
    await settled();
    h.device.control.saveGate = null;
    const next = await h.open();
    expect(h.writes()).toEqual([]);
    expect(next.typed.list()).toMatchObject([{ text: 'fir' }]);
  });

  it('does not send what another window is still typing', async () => {
    const h = await planner();
    const first = await h.open();
    first.typeText(h.a, 'notes', 'being ty');
    await vi.waitFor(() => expect(h.device.last()).toMatchObject({ typed: [{ text: 'being ty' }] }));
    const second = await h.open(false);
    await second.flushQueued();
    expect(h.writes()).toEqual([]);
    first.typeText(h.a, 'notes', 'being typed');
    await first.saveText(h.a, 'notes');
    await second.poll();
    await second.flushQueued();
    expect(h.writes()).toHaveLength(1);
    expect(h.stored(h.a).notes).toBe('being typed');
  });
});

describe('a move whose request was lost', () => {
  it('does not take the card from where someone else has put it since', async () => {
    const h = await planner();
    const c = (await h.fixture.port.create({ title: 'C', status: 'next' }, h.seed())).item!.id;
    const store = await h.open();
    expect(h.order()).toEqual(['C', 'A', 'B']);
    h.wire.next('move', 'drop');
    const lost = await store.move(h.a, 'next', { place: 'bottom' });
    expect(lost).toMatchObject({ status: 'unconfirmed' });
    const { requestId } = lost as { requestId: string };
    expect(await store.checkUnconfirmed(requestId)).toBe('not_applied');
    await h.fixture.port.move(h.a, h.stored(h.a).revision, 'next', { before_id: c }, h.seed());
    expect(h.order()).toEqual(['A', 'C', 'B']);
    await store.retryUnconfirmed(requestId);
    await vi.waitFor(() => expect(store.getState().unconfirmed).toEqual([]));
    await store.flushQueued();
    expect(h.order()).toEqual(['A', 'C', 'B']);
    const [entry] = store.getState().queued;
    expect(entry).toMatchObject({ state: 'conflict', write: { op: 'move' } });
    await store.resolveQueued(entry!.queueId, 'keep_mine');
    expect(h.order()).toEqual(['C', 'B', 'A']);
  });
});

describe('before HQ is closed', () => {
  it('counts a pick that waits for the answer to an earlier one as not stored yet', async () => {
    const h = await setup({ store: { persistence: memoryPersistence().persistence } });
    const { id } = h.byTitle('A');
    const first = h.net.hold('patch');
    void h.store.patch(id, { kind: 'chore' });
    await first.reached;
    await h.store.settled();
    // The one on its way is on this device. The next is nowhere but in this window.
    expect(h.store.atRisk()).toBeNull();
    const second = h.store.patch(id, { priority: 'high' });
    await h.store.settled();
    expect(h.store.atRisk()).toBe('saving');
    first.release();
    await second;
    await h.store.settled();
    expect(h.stored('A')).toMatchObject({ kind: 'chore', priority: 'high' });
    expect(h.store.atRisk()).toBeNull();
  });
});
