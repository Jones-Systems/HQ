import { act, cleanup, fireEvent, screen, waitFor } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { reportWrite, undoLatest, UNCONFIRMED_TOAST } from '../../board/actions';
import { createFeedback } from '../../board/feedback';
import { setup as setupStore } from '../../core/test/queue-support';
import { VIEW_TODAY, viewItems } from '../fixtures';
import { setup } from './harness';

afterEach(() => { cleanup(); vi.restoreAllMocks(); vi.unstubAllGlobals(); });

async function scheduleInPane({ manual = false, paneHeight = 200, cardTop = 175 } = {}) {
  const item = viewItems().find((it) => it.id === 'ex-postcards')!;
  const { store, held, rec, container } = await setup({ view: 'week', items: [item], navigate: vi.fn() });
  const days = container.querySelector<HTMLElement>('.wv-week-days')!;
  const layout = { paneHeight, contentHeight: 348, cardTop, cardHeight: 65 };
  Object.defineProperties(days, {
    clientHeight: { get: () => Math.round(layout.paneHeight) },
    scrollHeight: { get: () => Math.round(layout.contentHeight) },
  });
  let resize: (() => void) | undefined;
  const disconnected = vi.fn();
  vi.stubGlobal('ResizeObserver', class {
    readonly notify: () => void;
    constructor(notify: () => void) { this.notify = notify; }
    observe(target: Element) { if (target === days) resize = this.notify; }
    disconnect() { if (resize === this.notify) disconnected(); }
    unobserve() {}
  });
  const original = HTMLElement.prototype.getBoundingClientRect;
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (this: HTMLElement) {
    if (this === days) return new DOMRect(0, 100, 500, layout.paneHeight);
    if (this.dataset.planItem === item.id && days.contains(this)) {
      return new DOMRect(100, 100 + layout.cardTop - days.scrollTop, 300, layout.cardHeight);
    }
    return original.call(this);
  });
  held.hold();
  fireEvent.keyDown(container.querySelector('[data-plan-item]')!, { key: 'ArrowRight', altKey: true });
  await waitFor(() => expect(rec.writes()).toHaveLength(1));
  expect(days.scrollTop).toBe(0);
  if (manual) days.scrollTop = 12;
  await act(async () => { held.release(); });
  await waitFor(() => expect(store.getState().pending).toHaveLength(0));
  await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
  expect(days.querySelector('[data-plan-item]')?.closest('[data-plan-zone]')?.getAttribute('data-plan-zone')).toBe(VIEW_TODAY);
  return { days, layout, rec, resize, disconnected };
}

it.each([false, true])('reveals the exact saved day unless the reader already scrolled (manual scroll %s)', async (manual) => {
  const { days, layout, rec, resize, disconnected } = await scheduleInPane({ manual });
  expect(days.scrollTop).toBe(manual ? 12 : 40);
  if (manual) {
    expect(resize).toBeUndefined();
  } else {
    expect(resize).toBeDefined();
    layout.paneHeight = 160;
    resize!();
    expect(days.scrollTop).toBe(80);
    days.scrollTop = 20;
    layout.paneHeight = 120;
    resize!();
    expect(days.scrollTop).toBe(20);
    expect(disconnected).toHaveBeenCalledOnce();
  }
  expect(rec.writes()).toHaveLength(1);
});

it.each([
  { change: 'browser clamp', top: 40, manual: false },
  { change: 'fractional clamp', top: 39.75, manual: false },
  { change: 'one-pixel manual scroll before collapse', top: 40, manual: true },
])('handles history collapse then text enlargement after a $change', async ({ top, manual }) => {
  const { days, layout, rec, resize, disconnected } = await scheduleInPane({ paneHeight: 308, cardTop: 240 });
  const card = days.querySelector<HTMLElement>('[data-plan-item]')!;
  expect(days.scrollTop).toBe(0);
  layout.paneHeight = 264;
  resize!();
  expect(days.scrollTop).toBe(41);
  fireEvent.scroll(days);

  // Only the collapse reduces the available scroll range from 84 to 40.
  // A reader can also choose 40 while the full range is still available.
  if (!manual) layout.paneHeight = layout.contentHeight - top;
  days.scrollTop = top;
  fireEvent.scroll(days);
  if (manual) layout.paneHeight = 308;
  resize!();
  expect(days.scrollTop).toBe(top);
  expect(disconnected).toHaveBeenCalledTimes(manual ? 1 : 0);

  Object.assign(layout, { paneHeight: 94, contentHeight: 595, cardTop: 385.5, cardHeight: 88.5 });
  resize!();
  if (manual) {
    expect(days.scrollTop).toBe(top);
  } else {
    expect(card.getBoundingClientRect().top).toBeGreaterThanOrEqual(days.getBoundingClientRect().top);
    expect(card.getBoundingClientRect().bottom).toBe(days.getBoundingClientRect().bottom);
  }
  expect(rec.writes()).toHaveLength(1);
});

it('keeps actions reachable on a tall card and yields when focus moves to another day', async () => {
  const { days, layout, resize, disconnected } = await scheduleInPane();
  const card = days.querySelector<HTMLElement>('[data-plan-item]')!;
  const actions = card.querySelector<HTMLElement>('.wv-plan-actions')!;
  actions.getBoundingClientRect = () => new DOMRect(100, card.getBoundingClientRect().bottom - 48, 300, 42);
  layout.paneHeight = 90;
  layout.cardHeight = 150;
  resize!();
  expect(actions.getBoundingClientRect().bottom).toBe(days.getBoundingClientRect().bottom);
  expect(days.hasAttribute('data-following-date')).toBe(true);

  const heading = days.querySelector<HTMLButtonElement>('h3 button')!;
  heading.focus();
  const top = days.scrollTop;
  layout.paneHeight = 70;
  resize!();
  expect(days.scrollTop).toBe(top);
  expect(document.activeElement).toBe(heading);
  expect(days.hasAttribute('data-following-date')).toBe(false);
  expect(disconnected).toHaveBeenCalledOnce();
});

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
