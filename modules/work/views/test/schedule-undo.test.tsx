import { act, cleanup, fireEvent, screen, waitFor } from '@testing-library/react';
import { afterEach, expect, it } from 'vitest';
import { reportWrite, undoLatest, UNCONFIRMED_TOAST } from '../../board/actions';
import { createFeedback } from '../../board/feedback';
import { setup as setupStore } from '../../core/test/queue-support';
import { VIEW_TODAY } from '../fixtures';
import { setup } from './harness';

afterEach(cleanup);

it.each(['keyboard', 'toolbar', 'toast'])('returns the same capture to Backlog once through %s Undo', async (source) => {
  const { store, rec, held, fixture, container } = await setup({ view: 'week', items: [] });
  await act(async () => { await store.create({ title: 'Pack the samples' }); });
  const [item] = store.getState().items;
  const [create] = store.getState().undo;
  const backlog = screen.getByRole('region', { name: 'Backlog' });
  const row = () => backlog.querySelector<HTMLElement>('[data-plan-item]')!;
  const keyboard = () => fireEvent.keyDown(container.querySelector('.wv')!, { key: 'z', metaKey: true });
  const toolbar = () => fireEvent.click(screen.getByRole('button', { name: 'Undo last change' }));
  if (source !== 'toast') held.hold();
  fireEvent.keyDown(row(), { key: 'ArrowRight', altKey: true });
  await waitFor(() => expect(rec.writes()).toHaveLength(2));
  expect(store.getState().items[0].dates[0]).toMatchObject({ value: VIEW_TODAY });
  if (source === 'toast') {
    const undo = await screen.findByRole('button', { name: 'Undo' });
    held.hold();
    fireEvent.click(undo);
    await waitFor(() => expect(rec.writes()).toHaveLength(3));
  } else {
    expect(store.getState().pending).toHaveLength(1);
    if (source === 'keyboard') keyboard();
    else toolbar();
  }
  keyboard();
  await act(async () => { held.release(); });
  await waitFor(() => expect(store.getState().undo).toEqual([create]));
  expect(row()?.dataset.planItem).toBe(item.id);
  expect(fixture.control.stored()).toMatchObject([{ id: item.id, status: 'inbox', archived_at: null, dates: [] }]);
  expect(rec.writes().map(({ method }) => method)).toEqual(['create', 'patch', 'patch']);
  expect(rec.writes()[2].args.slice(0, 3)).toEqual([item.id, item.revision + 1, { dates: [] }]);
  expect(screen.queryByRole('button', { name: 'Undo' })).toBeNull();
  expect(screen.getAllByRole('group', { name: /^Undone:/u })).toHaveLength(1);
  expect(screen.queryByRole('group', { name: 'Undone: Created' })).toBeNull();
});

it('shows a lost schedule response once and keeps the original capture toast on a blocked shortcut', async () => {
  const { store, net, faults } = await setupStore({ titles: [] });
  const feedback = createFeedback();
  reportWrite(feedback, await store.create({ title: 'Pack the samples' }), 'Captured to Inbox');
  const [capture] = feedback.getState();
  const [item] = store.getState().items;
  const forward = net.hold('patch');
  faults.next('lose-response');
  const write = store.patch(item.id, { dates: [{ kind: 'target', precision: 'day', value: VIEW_TODAY }] }, item.revision);
  await forward.reached;
  const undo = undoLatest(store, feedback);
  forward.release();
  reportWrite(feedback, await write, 'Scheduled');
  expect((await undo).status).toBe('unconfirmed');
  expect((await undoLatest(store, feedback)).status).toBe('refused');
  expect(feedback.getState()).toContain(capture);
  expect(feedback.getState().filter((toast) => toast.message === UNCONFIRMED_TOAST)).toHaveLength(1);
  expect(net.writes().map(({ method }) => method)).toEqual(['create', 'patch']);
});
