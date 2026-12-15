import { act, cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { PLANNER_PORT_KEYS, type Filters } from '../../core';
import { pendingWord } from '../env';
import { NO_RUN_NOTE, PLANNING_VIEW_IDS, PROJECT_NOTE, WORK_BOARDS, WORK_HOME_VIEW, WORK_VIEWS } from '../meta';
import { lastWrite, setup } from './harness';

// Every view renders the synthetic fixture with the not-project-scoped note,
// in light and dark chrome, through the full RS-3 state matrix. Happy-dom
// proves roles, words and keyboard paths, not pixels; the light and dark
// captures are in docs/evidence/hq-social-work/work-planner/.

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.useRealTimers();
});

const VIEW_PROOF: Record<string, string[]> = {
  glance: ['Good morning', 'Now', 'Next 21 days', 'Inbox', 'Worth a look', 'Recently changed'],
  list: ['Repaint the garden shed', 'Draft the spring market stall list', 'Tune up the old bicycle'],
  calendar: ['October', 'Date options', 'Unscheduled', 'Outside this month'],
  timeline: ['No horizon', 'Someday', 'Q4 2026'],
  review: ['Gentle prompts. Nothing changes until you choose an action.', 'Sort the Inbox', 'Overdue deadlines', 'Targets that have passed', 'Active but quiet', 'Horizon and date disagree', 'No “why” yet'],
  archive: ['Copy out the old recipe cards', 'Restore'],
  'by-date': ['Today', 'This week', 'Later', 'Undated'],
  week: ['Weekly plan', 'Week of', 'Oct 18 – 24, 2026', 'This week, no day', '1 overdue'],
};

describe.each(['light', 'dark'] as const)('views in %s chrome', (theme) => {
  beforeEach(() => { document.documentElement.dataset.theme = theme; });
  afterEach(() => { delete document.documentElement.dataset.theme; });

  it.each(PLANNING_VIEW_IDS)('%s renders the fixture with the not-project-scoped note', async (view) => {
    const { container } = await setup({ view });
    expect(screen.getByText(PROJECT_NOTE).getAttribute('role')).toBe('note');
    for (const text of VIEW_PROOF[view]!) expect(container.textContent).toContain(text);
  });

  it('loading: a busy skeleton until the first snapshot', async () => {
    await setup({ view: 'glance', loaded: false });
    const loading = screen.getByText('Loading planning…').closest('[data-state]')!;
    expect(loading.getAttribute('data-state')).toBe('loading');
    expect(loading.getAttribute('aria-busy')).toBe('true');
    await screen.findByText('Good morning');
  });

  it('unavailable: the Planner never answered, with Try again and no write', async () => {
    const { rec, faults } = await setup({ view: 'list', loaded: false, readsDown: true });
    const state = (await screen.findByText('Planner service unreachable')).closest('[data-state]')!;
    expect(state.getAttribute('data-state')).toBe('unavailable');
    faults.readsUnavailable(false);
    fireEvent.click(within(state as HTMLElement).getByRole('button', { name: 'Try again' }));
    await screen.findByText('Repaint the garden shed');
    expect(rec.writes()).toEqual([]);
  });

  it('error: a view that fails shows the error state, not a blank panel', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const broken = new Proxy({} as Filters, { get: () => { throw new Error('fictional render failure'); } });
    await setup({ view: 'list', filters: broken });
    const error = screen.getByText('This view could not be shown').closest('[role="alert"]')!;
    expect(error.getAttribute('data-state')).toBe('error');
    expect(error.textContent).toContain('This view could not be shown');
    expect(screen.getByText(PROJECT_NOTE)).toBeTruthy();
  });

  it('empty: each view says so plainly', async () => {
    for (const [view, title] of [['glance', 'Your planning hub is empty'], ['list', 'Nothing to list'], ['archive', 'Archive is empty'], ['review', 'All clear']] as const) {
      const ui = await setup({ view, items: [] });
      expect(screen.getByText(title).closest('[data-state]')!.getAttribute('data-state')).toBe('empty');
      ui.unmount();
    }
  });

  it('saving, then saved: the save indicator follows a write in flight', async () => {
    const { held } = await setup({ view: 'list' });
    held.hold();
    const picker = document.querySelector<HTMLSelectElement>('select[aria-label="Horizon of Tune up the old bicycle"]')!;
    fireEvent.change(picker, { target: { value: 'soon' } });
    expect((await screen.findByText('Saving…', { selector: '.hq-indicator .hq-status-label' })).closest('[role="status"]')?.getAttribute('aria-busy')).toBe('true');
    expect(picker).toHaveProperty('value', 'soon');
    await act(async () => { held.release(); });
    expect((await screen.findByText('Saved', { selector: '.hq-indicator .hq-status-label' })).closest('[role="status"]')).toBeTruthy();
  });

  it('unknown: a lost response is shown as unconfirmed with Check, never as saved or failed', async () => {
    const { faults, rec, store } = await setup({ view: 'list' });
    faults.next('lose-response');
    fireEvent.change(document.querySelector<HTMLSelectElement>('select[aria-label="Status of Tune up the old bicycle"]')!, { target: { value: 'next' } });
    await screen.findByText('1 unconfirmed', { selector: '.hq-indicator .hq-status-label' });
    expect(screen.queryByText('Saved')).toBeNull();
    expect(pendingWord(store.getState(), 'ex-bike')).toBe('Unconfirmed');
    const unconfirmed = screen.getByRole('region', { name: 'Unconfirmed changes' });
    expect(screen.getAllByRole('button', { name: /^Check( now)?$/u })).toHaveLength(1);
    expect(within(unconfirmed).getAllByRole('button', { name: /^Check( now)?$/u })).toHaveLength(1);
    expect(within(unconfirmed).getByText(/Check asks the Planner whether it was saved; nothing is re-sent/u)).toBeTruthy();
    fireEvent.click(within(unconfirmed).getByRole('button', { name: 'Check now' }));
    expect(rec.writes()).toHaveLength(1);
  });

  it('offline: the Planner is unreachable, changes are paused, nothing claims a device copy', async () => {
    const { faults, container } = await setup({ view: 'list' });
    faults.next('unavailable');
    fireEvent.change(document.querySelector<HTMLSelectElement>('select[aria-label="Horizon of Tune up the old bicycle"]')!, { target: { value: 'later' } });
    await waitFor(() => expect(container.textContent).toContain('Planner service unreachable · changes paused'));
    expect(screen.getAllByRole('button', { name: 'Try again' })).toHaveLength(1);
    expect(container.textContent).not.toContain('kept on this device');
  });

  it('conflict: a change made elsewhere is kept and shown, and ours is not applied', async () => {
    const { device } = await setup({ view: 'list' });
    await device.patch('ex-bike', 1, { notes: 'Changed on another device' }, 'device-request-0001');
    fireEvent.change(document.querySelector<HTMLSelectElement>('select[aria-label="Horizon of Tune up the old bicycle"]')!, { target: { value: 'now' } });
    await screen.findByText(/changed on another device, so your change was not applied/);
    expect(screen.getByText('Changed elsewhere')).toBeTruthy();
  });
});

const toastsIn = (container: HTMLElement) => {
  const lists = document.querySelectorAll<HTMLElement>('.hq-toast-list');
  expect(lists).toHaveLength(1);
  expect(container.contains(lists[0]!)).toBe(true);
  return within(lists[0]!);
};
const getToastGroup = (container: HTMLElement, name: string | RegExp) => {
  const group = screen.getByRole('group', { name });
  expect(toastsIn(container).getByRole('group', { name })).toBe(group);
  return group;
};
const queryToastGroup = (container: HTMLElement, name: string | RegExp) => {
  toastsIn(container);
  return screen.queryByRole('group', { name });
};

describe('view behaviour', () => {
  it.each(['ctrlKey', 'metaKey'] as const)('keeps %s Undo available after the success toast expires and applies its inverse once', async (modifier) => {
    const { rec, store, container } = await setup({ view: 'timeline' });
    vi.useFakeTimers();
    await act(async () => {
      fireEvent.keyDown(screen.getByLabelText(/^Tune up the old bicycle, horizon /), { key: 'ArrowUp', altKey: true });
    });
    const toasts = () => toastsIn(container);
    const undo = screen.getByRole('button', { name: 'Undo' });
    expect(toasts().getByRole('button', { name: 'Undo' })).toBe(undo);
    expect(undo.getAttribute('aria-keyshortcuts')).toBe('Control+Z Meta+Z');
    await act(async () => { await vi.advanceTimersByTimeAsync(7999); });
    expect(getToastGroup(container, '“Tune up the old bicycle” is now Later.')).toBeTruthy();
    await act(async () => { await vi.advanceTimersByTimeAsync(1); });
    const leaving = toasts().getByText('“Tune up the old bicycle” is now Later.').closest('li')!;
    expect(leaving.hasAttribute('inert')).toBe(true);
    fireEvent.animationEnd(leaving);
    expect(queryToastGroup(container, '“Tune up the old bicycle” is now Later.')).toBeNull();
    expect(store.getState().undo).toHaveLength(1);
    await act(async () => { fireEvent.keyDown(container.querySelector('.wv')!, { key: 'z', [modifier]: true }); });
    expect(rec.writes()).toHaveLength(2);
    expect(lastWrite(rec)!.args.slice(0, 3)).toEqual(['ex-bike', 2, { horizon: 'someday' }]);
    expect(getToastGroup(container, /^Undone:/u)).toBeTruthy();
    expect(store.getState().undo).toHaveLength(0);
    await act(async () => { await vi.advanceTimersByTimeAsync(8000); });
    const undoneExit = toasts().getByText(/^Undone:/u).closest('li')!;
    expect(undoneExit.hasAttribute('inert')).toBe(true);
    fireEvent.animationEnd(undoneExit);
    expect(queryToastGroup(container, /^Undone:/u)).toBeNull();
    await act(async () => { fireEvent.keyDown(container.querySelector('.wv')!, { key: 'z', [modifier]: true }); });
    expect(getToastGroup(container, 'Nothing to undo.')).toBeTruthy();
    expect(rec.writes()).toHaveLength(2);
    await act(async () => { await vi.advanceTimersByTimeAsync(8000); });
    const emptyExit = toasts().getByText('Nothing to undo.').closest('li')!;
    expect(emptyExit.hasAttribute('inert')).toBe(true);
    fireEvent.animationEnd(emptyExit);
    expect(queryToastGroup(container, 'Nothing to undo.')).toBeNull();
  });

  it('keeps a refused undo visible after eight seconds', async () => {
    const { store, device, container } = await setup({ view: 'timeline' });
    vi.useFakeTimers();
    await act(async () => {
      fireEvent.keyDown(screen.getByLabelText(/^Tune up the old bicycle, horizon /), { key: 'ArrowUp', altKey: true });
    });
    await device.patch('ex-bike', 2, { horizon: 'soon' }, 'toast-conflict-device');
    await act(async () => { await store.poll(); });
    await act(async () => { fireEvent.keyDown(container.querySelector('.wv')!, { key: 'z', ctrlKey: true }); });
    const refusal = getToastGroup(container, /^Not undone:/u);
    const text = refusal.textContent;
    expect(text).toContain('the newer value was kept');
    expect(text).not.toContain('Undone.');
    await act(async () => { await vi.advanceTimersByTimeAsync(16_000); });
    expect(getToastGroup(container, /^Not undone:/u).textContent).toBe(text);
  });

  it('List sorts by column and moves status through move (top of the new status), with Undo restoring the place', async () => {
    const { rec, container } = await setup({ view: 'list' });
    const header = within(container.querySelector('thead')!).getByRole('columnheader', { name: /Title/ });
    fireEvent.click(within(header).getByRole('button'));
    expect(header.getAttribute('aria-sort')).toBe('ascending');
    const first = container.querySelectorAll('tbody tr')[0]!;
    expect(first.textContent).toContain('Build a box kite');

    fireEvent.change(container.querySelector<HTMLSelectElement>('select[aria-label="Status of Learn three bread recipes"]')!, { target: { value: 'active' } });
    await waitFor(() => expect(rec.writes()).toHaveLength(1));
    expect(lastWrite(rec)!.method).toBe('move');
    expect(lastWrite(rec)!.args.slice(0, 4)).toEqual(['ex-bread', 1, 'active', { place: 'top' }]);
    const undo = await waitFor(() => {
      const button = screen.getByRole('button', { name: 'Undo' });
      expect(toastsIn(container).getByRole('button', { name: 'Undo' })).toBe(button);
      return button;
    });
    fireEvent.click(undo);
    await waitFor(() => expect(rec.writes()).toHaveLength(2));
    expect(lastWrite(rec)!.method).toBe('move');
    expect(lastWrite(rec)!.args.slice(0, 3)).toEqual(['ex-bread', 2, 'next']);

    fireEvent.change(container.querySelector<HTMLSelectElement>('select[aria-label="Horizon of Learn three bread recipes"]')!, { target: { value: '' } });
    await waitFor(() => expect(rec.writes()).toHaveLength(3));
    expect(lastWrite(rec)!.args.slice(1, 3)).toEqual([3, { horizon: null }]);
  });

  it('List shows every area as a label and filters nothing by area as a project', async () => {
    const { container } = await setup({ view: 'list' });
    for (const area of ['Home', 'Kitchen', 'Market', 'Garden']) expect(within(container.querySelector('tbody')!).getAllByText(area).length).toBeGreaterThan(0);
    expect(screen.queryByRole('combobox', { name: /project/i })).toBeNull();
    expect(screen.getAllByRole('row')).toHaveLength(1 + 14);
  });

  it('Glance links only navigate; panels follow the Planner selections', async () => {
    const navigate = vi.fn();
    const { rec } = await setup({ view: 'glance', navigate });
    const upcoming = screen.getByRole('region', { name: 'Next 21 days' });
    expect(within(upcoming).getByRole('heading', { name: 'Overdue · 1' })).toBeTruthy();
    expect(within(upcoming).getByText('Return the seed-swap tray')).toBeTruthy();
    expect(within(upcoming).getByText('Today')).toBeTruthy();
    const now = screen.getByRole('region', { name: 'Now' });
    expect(within(now).getByText('Next: Sand the door')).toBeTruthy();
    expect(within(now).queryByText('Plan a stargazing night')).toBeNull();
    const attention = screen.getByRole('region', { name: 'Worth a look' });
    expect(attention.textContent).toContain('1 target date has passed');
    expect(attention.textContent).toContain('1 active item untouched for 21+ days');
    expect(attention.textContent).toContain('2 horizon/date mismatches');

    fireEvent.click(screen.getByRole('button', { name: 'Next: 4. Open on the board' }));
    fireEvent.click(within(attention).getByRole('button', { name: /target date has passed/ }));
    fireEvent.click(screen.getByRole('button', { name: /Open calendar/ }));
    expect(navigate.mock.calls).toEqual([[{ view: 'board', column: 'next' }], [{ view: 'review' }], [{ view: 'calendar' }]]);
    expect(rec.writes()).toEqual([]);
  });

  it('Review actions are one-tap writes: why, mark done, still active and the quiet-after preference', async () => {
    const user = userEvent.setup();
    const { rec } = await setup({ view: 'review' });
    const inbox = screen.getByRole('region', { name: 'Sort the Inbox' });
    fireEvent.click(within(within(inbox).getByRole('group', { name: 'Why for Sort the old postcards' })).getByRole('button', { name: 'Need' }));
    await waitFor(() => expect(rec.writes()).toHaveLength(1));
    expect(lastWrite(rec)!.args.slice(0, 3)).toEqual(['ex-postcards', 1, { motivation: 'need' }]);

    fireEvent.click(within(screen.getByRole('region', { name: 'Overdue deadlines' })).getByRole('button', { name: 'Mark done' }));
    await waitFor(() => expect(rec.writes()).toHaveLength(2));
    expect(lastWrite(rec)!.args.slice(0, 4)).toEqual(['ex-seed-tray', 1, 'done', { place: 'top' }]);

    fireEvent.click(within(screen.getByRole('region', { name: 'Active but quiet' })).getByRole('button', { name: 'Still active' }));
    await waitFor(() => expect(rec.writes()).toHaveLength(3));
    expect(lastWrite(rec)!.method).toBe('markReviewed');

    const quiet = screen.getByRole('spinbutton', { name: 'Days before an active item counts as quiet' });
    await user.clear(quiet);
    await user.type(quiet, '30{Enter}');
    await waitFor(() => expect(rec.writes()).toHaveLength(4));
    expect(lastWrite(rec)!.method).toBe('updateSettings');
    expect(lastWrite(rec)!.args[0]).toEqual({ default_tz: 'America/New_York', week_start: 'sun', stale_days: 30 });
  });

  it('Archive restores with Undo, and nothing is deleted', async () => {
    const { rec, container } = await setup({ view: 'archive' });
    expect(screen.getByText(/Done · archived/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Restore' }));
    await waitFor(() => expect(rec.writes()).toHaveLength(1));
    expect(lastWrite(rec)!.args.slice(0, 3)).toEqual(['ex-old-recipes', 1, false]);
    await screen.findByText('Archive is empty');
    const undo = screen.getByRole('button', { name: 'Undo' });
    expect(toastsIn(container).getByRole('button', { name: 'Undo' })).toBe(undo);
    fireEvent.click(undo);
    await waitFor(() => expect(rec.writes()).toHaveLength(2));
    expect(lastWrite(rec)!.args.slice(0, 3)).toEqual(['ex-old-recipes', 2, true]);
    expect(rec.calls.map((c) => c.method)).not.toContain('delete');
  });

  it('a toast loses its Undo once that entry was undone elsewhere, so it can never replay', async () => {
    const { rec, store, container } = await setup({ view: 'timeline' });
    fireEvent.keyDown(screen.getByLabelText(/^Tune up the old bicycle, horizon /), { key: 'ArrowUp', altKey: true });
    await waitFor(() => expect(screen.getAllByRole('button', { name: 'Undo' })).toHaveLength(1));
    // For example the Work shell's own Ctrl/⌘+Z, which calls the shared store directly.
    await act(async () => { await store.undo(); });
    expect(getToastGroup(container, '“Tune up the old bicycle” is now Later.')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Undo' })).toBeNull();
    expect(rec.writes()).toHaveLength(2);
  });

  it('Ctrl+Z undoes the newest change once, and the stale toast loses its Undo', async () => {
    const { rec, container } = await setup({ view: 'timeline' });
    fireEvent.keyDown(screen.getByLabelText(/^Tune up the old bicycle, horizon /), { key: 'ArrowUp', altKey: true });
    await waitFor(() => expect(screen.getAllByRole('button', { name: 'Undo' })).toHaveLength(1));
    expect(screen.getByText(NO_RUN_NOTE)).toBeTruthy();
    fireEvent.keyDown(container.querySelector('.wv')!, { key: 'z', ctrlKey: true });
    await waitFor(() => expect(rec.writes()).toHaveLength(2));
    expect(lastWrite(rec)!.args.slice(0, 3)).toEqual(['ex-bike', 2, { horizon: 'someday' }]);
    await waitFor(() => getToastGroup(container, /^Undone:/u));
    expect(screen.queryByRole('button', { name: 'Undo' })).toBeNull();
    fireEvent.keyDown(container.querySelector('.wv')!, { key: 'z', ctrlKey: true });
    await waitFor(() => getToastGroup(container, 'Nothing to undo.'));
    expect(rec.writes()).toHaveLength(2);
  });
});

describe('zero execution', () => {
  it('navigation, view switches, layout toggles and links make no write and no execution call', async () => {
    const fetchSpy = vi.fn();
    const openSpy = vi.fn();
    vi.stubGlobal('fetch', fetchSpy);
    vi.spyOn(window, 'open').mockImplementation(openSpy);
    const openItem = vi.fn();
    const navigate = vi.fn();
    const { rec, rerender, container } = await setup({ view: 'glance', openItem, navigate });
    for (const view of PLANNING_VIEW_IDS) rerender({ view });
    rerender({ view: 'calendar' });
    const bar = within(container.querySelector<HTMLElement>('.wv-cal header')!);
    fireEvent.click(bar.getByRole('button', { name: 'Next month' }));
    fireEvent.click(bar.getByRole('button', { name: 'Agenda' }));
    fireEvent.click(bar.getByRole('button', { name: 'Month' }));
    fireEvent.click(bar.getByRole('button', { name: 'Date options' }));
    const openDialogs = [...document.querySelectorAll<HTMLElement>('dialog, [role="dialog"]')].filter((el) => !el.closest('[aria-hidden="true"], [inert]'));
    expect(openDialogs).toHaveLength(1);
    const optionsDialog = within(within(openDialogs[0]!.parentElement!).getByRole('dialog'));
    fireEvent.click(optionsDialog.getByRole('button', { name: 'Targets' }));
    fireEvent.click(optionsDialog.getByRole('checkbox', { name: 'Show done & dropped' }));
    rerender({ view: 'list' });
    fireEvent.click(within(container.querySelector('thead')!).getByRole('columnheader', { name: /Updated/ }).querySelector('button')!);
    fireEvent.click(within(container.querySelector('tbody')!).getByRole('button', { name: 'Repaint the garden shed' }));
    rerender({ view: 'glance' });
    fireEvent.click(screen.getByRole('button', { name: /Sort in Review/ }));
    vi.unstubAllGlobals();

    expect(rec.writes()).toEqual([]);
    expect(rec.calls.every((c) => (PLANNER_PORT_KEYS as readonly string[]).includes(c.method))).toBe(true);
    expect(new Set(rec.calls.map((c) => c.method))).toEqual(new Set(['snapshot']));
    expect(fetchSpy).not.toHaveBeenCalled();
    expect(openSpy).not.toHaveBeenCalled();
    expect(openItem).toHaveBeenCalledWith('ex-shed-paint');
    expect(navigate).toHaveBeenCalledWith({ view: 'review' });
  });

  it('records the Work navigation defaults: Board is home, By date keeps its Lists alias', () => {
    expect(WORK_HOME_VIEW).toBe('board');
    expect(WORK_VIEWS.map((v) => `${v.key}:${v.label}`)).toEqual(['1:Glance', '2:Board', '3:List', '4:Calendar', '5:Timeline', '6:Review', '7:Archive']);
    expect(WORK_BOARDS.find((b) => b.id === 'by-date')).toMatchObject({ label: 'By date', aliases: ['lists'] });
  });
});
