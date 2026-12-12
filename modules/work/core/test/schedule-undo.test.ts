import { describe, expect, it } from 'vitest';
import { UNDO_LIMIT } from '../store';
import { setup } from './queue-support';

const schedule = { dates: [{ kind: 'target' as const, precision: 'day' as const, value: '2026-10-21' }] };

async function capture() {
  const h = await setup({ titles: [] });
  await h.store.create({ title: 'Book the room' });
  const item = h.byTitle('Book the room');
  const [create] = h.store.getState().undo;
  return { ...h, item, create };
}

describe('Undo while scheduling a capture', () => {
  it('claims one edit even before its first send and through the delayed inverse', async () => {
    const { store, net, item, create, stored } = await capture();
    const forward = net.hold('patch');
    const write = store.patch(item.id, schedule, item.revision);
    const undo = store.undo();
    await forward.reached;
    expect(store.getState().items[0].dates).toMatchObject(schedule.dates);
    expect(await store.undo()).toEqual({ status: 'in_progress' });
    expect(await store.undoEntry(create.id)).toMatchObject({ status: 'refused' });
    const inverse = net.hold('patch');
    forward.release();
    const saved = await write;
    expect(saved.status).toBe('saved');
    expect(saved).not.toHaveProperty('undoId');
    await inverse.reached;
    expect(await store.undo()).toEqual({ status: 'in_progress' });
    inverse.release();
    expect(await undo).toEqual({ status: 'undone' });
    expect(net.writes().map(({ method }) => method)).toEqual(['create', 'patch', 'patch']);
    const [, first, second] = net.writes();
    expect(first.args.slice(0, 2)).toEqual([item.id, item.revision]);
    expect(second.args.slice(0, 3)).toEqual([item.id, item.revision + 1, { dates: [] }]);
    expect(second.args[3]).not.toBe(first.args[3]);
    expect(stored(item.title)).toMatchObject({ id: item.id, status: 'inbox', archived_at: null, dates: [], revision: item.revision + 2 });
    expect(store.getState().undo).toEqual([create]);
  });

  it('does not fall back to Create when a delayed schedule is rejected', async () => {
    const { store, net, item, create, device, otherRid } = await capture();
    const forward = net.hold('patch');
    const write = store.patch(item.id, schedule, item.revision);
    await forward.reached;
    const undo = store.undo();
    await device.patch(item.id, item.revision, { notes: 'Their note' }, otherRid());
    forward.release();
    expect(await write).toMatchObject({ status: 'failed', error: { kind: 'revision_conflict' } });
    expect(await undo).toMatchObject({ status: 'failed', error: { kind: 'revision_conflict' } });
    expect(store.getState().items[0]).toMatchObject({ id: item.id, notes: 'Their note', dates: [], archived_at: null });
    expect(store.getState().undo).toEqual([create]);
    expect(net.writes().map(({ method }) => method)).toEqual(['create', 'patch']);
  });

  it('never rebases an early Undo over a later revision, even when only notes changed', async () => {
    const { store, net, item, create, device, otherRid, stored } = await capture();
    const forward = net.hold('patch');
    const write = store.patch(item.id, schedule, item.revision);
    await forward.reached;
    const undo = store.undo();
    net.before('patch', async () => {
      await device.patch(item.id, item.revision + 1, { notes: 'A new revision' }, otherRid());
    });
    forward.release();
    expect((await write).status).toBe('saved');
    expect(await undo).toMatchObject({ status: 'failed', error: { kind: 'revision_conflict' } });
    expect(net.writes().slice(1).map(({ method, args }) => [method, args[1]])).toEqual([
      ['patch', item.revision], ['patch', item.revision + 1],
    ]);
    expect(stored(item.title)).toMatchObject({ notes: 'A new revision', dates: schedule.dates, archived_at: null });
    expect(store.getState().undo).toEqual([create]);
  });

  it('drops a no-op reservation without evicting an older saved edit from a full stack', async () => {
    const { store, item, byTitle } = await capture();
    for (let i = 1; i < UNDO_LIMIT; i++) await store.patch(item.id, { notes: String(i) });
    const original = store.getState().undo;
    expect(original).toHaveLength(UNDO_LIMIT);
    const write = store.patch(item.id, { dates: [] }, byTitle(item.title).revision);
    const undo = store.undo();
    expect(store.getState().undo).toHaveLength(UNDO_LIMIT);
    expect((await write).status).toBe('saved');
    expect(await undo).toMatchObject({ status: 'refused' });
    expect(store.getState().undo).toEqual(original);
  });

  it('retains the prior Create when an unavailable schedule goes into the offline queue', async () => {
    const { store, item, create, net, faults } = await capture();
    faults.next('unavailable');
    const write = store.patch(item.id, schedule, item.revision);
    const undo = store.undo();
    expect(await write).toMatchObject({ status: 'failed', queued: { queueId: expect.any(String) } });
    expect(await undo).toMatchObject({ status: 'failed', error: { kind: 'unavailable' } });
    expect(await store.undo()).toMatchObject({ status: 'refused' });
    expect(store.getState().undo).toEqual([create]);
    expect(store.getState().queued).toMatchObject([{ write: { op: 'patch', id: item.id } }]);
    expect(net.writes().map(({ method }) => method)).toEqual(['create']);
  });

  it.each(['schedule', 'inverse'])('keeps a lost %s response unconfirmed without retrying or archiving', async (lost) => {
    const { store, net, item, create, faults } = await capture();
    const forward = net.hold('patch');
    if (lost === 'schedule') faults.next('lose-response');
    const write = store.patch(item.id, schedule, item.revision);
    await forward.reached;
    const undo = store.undo();
    if (lost === 'inverse') faults.next('lose-response');
    forward.release();
    expect((await write).status).toBe(lost === 'schedule' ? 'unconfirmed' : 'saved');
    const outcome = await undo;
    const requestId = net.writes().at(-1)!.args[3];
    expect(outcome).toEqual({ status: 'unconfirmed', requestId });
    await store.poll();
    expect(await store.undo()).toMatchObject({ status: 'refused' });
    expect(await store.undoEntry(create.id)).toMatchObject({ status: 'refused' });
    expect(store.getState().undo).toEqual([create]);
    expect(store.getState().unconfirmed).toMatchObject([{
      requestId,
      write: { op: 'patch', id: item.id, revision: item.revision + (lost === 'schedule' ? 0 : 1) },
    }]);
    expect(net.writes().map(({ method }) => method)).toEqual(lost === 'schedule' ? ['create', 'patch'] : ['create', 'patch', 'patch']);
  });

  it('keeps an explicit toast targeted and never follows a later save on another card', async () => {
    const { store, net, item, create, stored } = await capture();
    await store.create({ title: 'Other card' });
    const other = stored('Other card');
    const otherCreate = store.getState().undo.at(-1)!;
    await store.patch(other.id, { notes: 'A note' });
    const toast = store.getState().undo.at(-1)!;
    const forward = net.hold('patch');
    const write = store.patch(item.id, schedule, item.revision);
    await forward.reached;
    expect(await store.undoEntry(toast.id)).toEqual({ status: 'undone' });
    expect(stored('Other card').notes).toBe('');
    const undo = store.undo();
    await store.patch(other.id, { notes: 'Later' });
    const later = store.getState().undo.at(-1)!;
    forward.release();
    await write;
    expect(await undo).toEqual({ status: 'undone' });
    expect(stored('Other card').notes).toBe('Later');
    expect(stored(item.title)).toMatchObject({ dates: [], archived_at: null });
    expect(store.getState().undo).toEqual([create, otherCreate, later]);
  });
});
