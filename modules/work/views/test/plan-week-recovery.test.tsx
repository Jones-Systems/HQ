import { act, cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { DEFAULT_SETTINGS } from '../../core';
import { planBoard, planDrop } from '../plan-week-model';
import { VIEW_TODAY, viewItems } from '../fixtures';
import { currentCalendarView, setup } from './harness';

afterEach(cleanup);

describe('Plan week source recovery', () => {
  it('maps Sunday and Monday starts to the same ISO week without shifting week precision', () => {
    const sun = planBoard([], { ...DEFAULT_SETTINGS, week_start: 'sun' }, VIEW_TODAY, 0);
    const mon = planBoard([], { ...DEFAULT_SETTINGS, week_start: 'mon' }, VIEW_TODAY, 0);
    expect(sun.start).toBe('2026-10-18');
    expect(mon.start).toBe('2026-10-19');
    expect(sun.weekValue).toBe('2026-W43');
    expect(mon.weekValue).toBe(sun.weekValue);
  });

  it('week conversion clears all clocks, keeps other dates and removes only the chosen entry', () => {
    const original = viewItems().find((i) => i.id === 'ex-library')!;
    const extra = { ...original.dates[0]!, id: 'other', value: '2026-11-12' };
    const item = { ...original, dates: [...original.dates, extra] };
    const card = { item, entry: item.dates[0]! };
    const week = planDrop(card, 'week', '2026-W43')!;
    expect(Object.keys(week.patch)).toEqual(['dates']);
    expect(week.patch.dates![0]).toMatchObject({ precision: 'week', value: '2026-W43', time: null, end_time: null, tz: null, kind: 'event' });
    expect(week.patch.dates![1]).toMatchObject(extra);
    expect(planDrop(card, 'backlog', '2026-W43')!.patch.dates).toEqual([extra]);
    expect(planDrop(card, card.entry.value, '2026-W43')).toBeNull();
  });

  it('keeps a past deadline on its day so a drag moves that date instead of adding another', () => {
    const original = viewItems().find((item) => item.id === 'ex-seed-tray')!;
    const board = planBoard([original], DEFAULT_SETTINGS, VIEW_TODAY, 0);
    expect(board.overdueCount).toBe(1);
    expect(board.zones.backlog).toEqual([]);
    const card = board.zones['2026-10-19']![0]!;
    expect(planDrop(card, '2026-10-22', board.weekValue)!.patch.dates).toEqual([
      { ...original.dates[0]!, value: '2026-10-22' },
    ]);
  });

  it('compares the actual intervals of weekly cards in different zones, including estimated ends', () => {
    const original = viewItems().find((item) => item.id === 'ex-library')!;
    const eastern = original.dates[0]!;
    const central = { ...eastern, id: 'date-central', time: '09:45', end_time: '10:00', tz: 'America/Chicago' };
    const after = { ...central, id: 'date-after', time: '10:00', end_time: '10:30' };
    const board = planBoard([{ ...original, dates: [eastern, central, after] }], DEFAULT_SETTINGS, VIEW_TODAY, 0);
    expect(board.conflicts).toEqual(new Set([eastern, central]));
  });

  it('accepts title drags, cancels cleanly, then uses the final day under the pointer exactly once', async () => {
    const openItem = vi.fn();
    const item = viewItems().find((it) => it.id === 'ex-postcards')!;
    const { container, store, rec } = await setup({ view: 'week', items: [item], openItem });
    const title = screen.getByRole('button', { name: item.title });
    const first = container.querySelector('[data-plan-zone="2026-10-21"]')!;
    const last = container.querySelector('[data-plan-zone="2026-10-23"]')!;
    const hit = vi.spyOn(document, 'elementFromPoint').mockReturnValue(first);
    try {
      const drag = (pointerId: number) => {
        fireEvent.pointerDown(title, { pointerId, button: 0, clientX: 120, clientY: 100 });
        fireEvent.pointerMove(window, { pointerId, clientX: 440, clientY: 240 });
      };
      drag(1);
      expect(first.hasAttribute('data-over')).toBe(true);
      const preview = document.querySelector('.wv-plan-ghost')!;
      expect(preview.textContent).toContain(item.title);
      expect(preview.textContent).toContain('2026-10-21');
      expect(preview.querySelector('button, [id], [data-plan-item]')).toBeNull();
      fireEvent.keyDown(window, { key: 'Escape' });
      fireEvent.pointerUp(window, { pointerId: 1, clientX: 440, clientY: 240 });
      fireEvent.click(title, { detail: 1 });
      expect(openItem).not.toHaveBeenCalled();
      expect(first.hasAttribute('data-over')).toBe(false);
      expect(container.querySelector('.wv-week-board')!.hasAttribute('data-wk-dragging')).toBe(false);
      expect(document.querySelector('.wv-plan-ghost')).toBeNull();
      drag(2);
      hit.mockReturnValue(last);
      expect(rec.writes()).toEqual([]);
      fireEvent.pointerUp(window, { pointerId: 2, clientX: 460, clientY: 280 });
      await waitFor(() => expect(store.getState().undo).toHaveLength(1));
      expect(rec.writes()).toHaveLength(1);
      expect(rec.writes()[0]!.args[2]).toMatchObject({ dates: [{ kind: 'target', value: '2026-10-23' }] });
      expect(openItem).not.toHaveBeenCalled();
    } finally { hit.mockRestore(); }
  });

  it('navigates cards and previews duration choices from the keyboard without saving or opening detail', async () => {
    const openItem = vi.fn();
    const { container, rec } = await setup({ view: 'week', openItem });
    const shortcuts = within(container.querySelector<HTMLElement>('.wv-week header')!).getByRole('button', { name: 'Weekly planning shortcuts' });
    fireEvent.click(shortcuts);
    const helpDialogs = [...document.querySelectorAll<HTMLElement>('dialog, [role="dialog"]')].filter((el) => !el.closest('[aria-hidden="true"], [inert]'));
    expect(helpDialogs).toHaveLength(1);
    const help = within(helpDialogs[0]!.parentElement!).getByRole('dialog', { name: 'Weekly planning shortcuts' });
    expect(help.textContent).toContain(DEFAULT_SETTINGS.default_tz);
    fireEvent.keyDown(help, { key: 'Escape' });
    expect(document.activeElement).toBe(shortcuts);
    const [first, second] = container.querySelectorAll<HTMLElement>('[data-plan-item]');
    const title = first!.querySelector<HTMLButtonElement>('.wv-row .wv-link')!;
    title.focus();
    fireEvent.keyDown(title, { key: 'ArrowDown' });
    expect(document.activeElement).toBe(second);
    fireEvent.keyDown(second!, { key: 'ArrowUp' });
    expect(document.activeElement).toBe(first);
    fireEvent.keyDown(first!, { key: 'p' });
    const option = within(document.querySelector<HTMLElement>('[role="menu"]')!).getByRole('menuitem', { name: 'Choose date, time & kind…' });
    fireEvent.keyDown(option, { key: 'PageDown' });
    expect(container.querySelector('[data-plan-zone="2026-10-21"]')).toBeTruthy();
    fireEvent.keyDown(option, { key: 'Escape' });
    fireEvent.keyDown(title, { key: 's' });
    const dialog = within(await waitFor(() => {
      const dialogs = [...document.querySelectorAll<HTMLElement>('dialog, [role="dialog"]')].filter((el) => !el.closest('[aria-hidden="true"], [inert]'));
      if (dialogs.length !== 1) throw new Error(`Expected 1 open dialog, found ${dialogs.length}`);
      return within(dialogs[0]!.parentElement!).getByRole('dialog');
    }));
    fireEvent.click(dialog.getByRole('button', { name: '45 min' }));
    expect(dialog.getByLabelText('Minutes')).toHaveProperty('value', '45');
    expect(dialog.getByText(/9 AM – 9:45 AM/)).toBeTruthy();
    fireEvent.click(dialog.getByRole('button', { name: 'No end time' }));
    expect(dialog.getByLabelText('Minutes')).toHaveProperty('value', '');
    fireEvent.click(dialog.getByRole('button', { name: 'Cancel' }));
    expect(openItem).not.toHaveBeenCalled();
    expect(rec.writes()).toEqual([]);
  });

  it('keyboard planning makes one patch and Undo restores the undated item', async () => {
    const item = { ...viewItems().find((i) => i.id === 'ex-postcards')!, status: 'next' as const, dates: [] };
    const capture = vi.fn();
    const { container, rec, store } = await setup({ view: 'week', items: [item], capture });
    const row = container.querySelector<HTMLElement>('[data-plan-item]')!;
    const backlog = screen.getByRole('region', { name: 'Backlog' });
    fireEvent.keyDown(row, { key: 'ArrowRight', altKey: true });
    await waitFor(() => expect(rec.writes()).toHaveLength(1));
    expect(rec.writes()[0]!.method).toBe('patch');
    expect(store.getState().items[0]!.dates[0]).toMatchObject({ kind: 'target', precision: 'day', value: VIEW_TODAY });
    expect(backlog.closest('[data-backlog-empty]')).toBeTruthy();
    expect(backlog.dataset.planZone).toBe('backlog');
    fireEvent.click(within(backlog).getByRole('button', { name: 'Capture for Backlog' }));
    expect(capture).toHaveBeenCalledExactlyOnceWith({});
    fireEvent.click(screen.getAllByRole('button', { name: 'Undo' })[0]!);
    await waitFor(() => expect(store.getState().items[0]!.dates).toEqual([]));
    expect(backlog.closest('[data-backlog-empty]')).toBeNull();
    expect(backlog.querySelector('[data-plan-item]')?.getAttribute('data-plan-item')).toBe(item.id);
    expect(rec.writes()).toHaveLength(2);
  });

  it('plans an Inbox capture with a 30-minute default and one real dates patch, then undoes it', async () => {
    const item = viewItems().find((it) => it.id === 'ex-postcards')!;
    const { store, rec } = await setup({ view: 'week', items: [item] });
    fireEvent.click(screen.getByRole('button', { name: /Set time for “Sort the old postcards”/ }));
    const dialog = within(await screen.findByRole('dialog'));
    expect(dialog.getByLabelText('Minutes')).toHaveProperty('value', '30');
    fireEvent.change(dialog.getByLabelText('Start time'), { target: { value: '16:15' } });
    expect(dialog.getByText(/4:15 PM – 4:45 PM/)).toBeTruthy();
    expect(rec.writes()).toEqual([]);
    fireEvent.click(dialog.getByRole('button', { name: 'Schedule' }));
    await waitFor(() => expect(store.getState().undo).toHaveLength(1));
    expect(rec.writes()).toHaveLength(1);
    const write = rec.writes()[0]!;
    expect(write.method).toBe('patch');
    expect(write.args.slice(0, 2)).toEqual([item.id, item.revision]);
    expect(Object.keys(write.args[2] as object)).toEqual(['dates']);
    expect(store.getState().items[0]).toMatchObject({ status: 'inbox', dates: [{
      value: VIEW_TODAY, kind: 'target', precision: 'day', time: '16:15', end_time: '16:45', tz: DEFAULT_SETTINGS.default_tz,
    }] });
    fireEvent.click(screen.getByRole('button', { name: 'Undo last change' }));
    await waitFor(() => expect(store.getState().items[0]!.dates).toEqual([]));
    expect(rec.writes().map(({ method }) => method)).toEqual(['patch', 'patch']);
  });

  it('retimes just the selected date, preserving its note, other dates and the owning zone', async () => {
    const base = viewItems().find((it) => it.id === 'ex-library')!;
    const entry = { ...base.dates[0]!, end_time: '11:30', tz: 'America/Chicago', note: 'Bring the old card' };
    const other = { ...entry, id: 'later-date', value: '2026-11-02' };
    const item = { ...base, dates: [entry, other] };
    const { store, rec } = await setup({ view: 'week', items: [item] });
    fireEvent.click(screen.getByRole('button', { name: /Edit time for/ }));
    const dialog = within(await screen.findByRole('dialog'));
    expect(dialog.getByLabelText('Minutes')).toHaveProperty('value', '60');
    fireEvent.change(dialog.getByLabelText('Start time'), { target: { value: '23:45' } });
    expect(dialog.getByRole('button', { name: 'Save date' })).toHaveProperty('disabled', true);
    fireEvent.change(dialog.getByLabelText('Day'), { target: { value: '2026-10-22' } });
    fireEvent.change(dialog.getByLabelText('Start time'), { target: { value: '13:30' } });
    fireEvent.change(dialog.getByLabelText('Minutes'), { target: { value: '45' } });
    fireEvent.click(dialog.getByRole('button', { name: 'Save date' }));
    await waitFor(() => expect(store.getState().undo).toHaveLength(1));
    expect(rec.writes()).toHaveLength(1);
    expect(rec.writes()[0]!.args[2]).toMatchObject({ dates: [
      { id: entry.id, value: '2026-10-22', time: '13:30', end_time: '14:15', kind: 'event', note: entry.note, tz: entry.tz },
      { id: other.id, value: other.value, time: other.time, end_time: other.end_time, note: other.note },
    ] });
    expect(JSON.stringify(rec.writes()[0]!.args[2])).not.toMatch(/instant|tz_abbr/u);
  });

  it('links cards, week and empty-day capture to the exact displayed week without saving', async () => {
    const capture = vi.fn(); const openItem = vi.fn(); const navigate = vi.fn();
    const { rec, container, rerender } = await setup({ view: 'week', capture, openItem, navigate });
    fireEvent.click(within(container.querySelector<HTMLElement>('[data-plan-item="ex-postcards"]')!).getByRole('button', { name: 'Sort the old postcards' }));
    expect(openItem).toHaveBeenCalledExactlyOnceWith('ex-postcards');
    fireEvent.click(container.querySelector('[data-plan-item="ex-library"]')!);
    expect(openItem).toHaveBeenLastCalledWith('ex-library');
    fireEvent.click(within(container.querySelector<HTMLElement>('.wv-week header')!).getByRole('button', { name: 'Next week' }));
    const thursday = container.querySelector<HTMLElement>('[data-plan-zone="2026-10-29"]')!;
    fireEvent.click(within(thursday).getByRole('button', { name: /^Capture for/ }));
    expect(capture).toHaveBeenCalledExactlyOnceWith({ date: { kind: 'target', precision: 'day', value: '2026-10-29' } });
    const header = within(thursday).getByRole('button', { name: 'Thu, Oct 29' });
    fireEvent.keyDown(header, { key: 'Enter', shiftKey: true });
    expect(capture).toHaveBeenCalledTimes(2);
    expect(capture).toHaveBeenLastCalledWith({ date: { kind: 'target', precision: 'day', value: '2026-10-29' } });
    fireEvent.click(header, { detail: 1 });
    expect(navigate).not.toHaveBeenCalled();
    fireEvent.doubleClick(header);
    expect(navigate).toHaveBeenCalledExactlyOnceWith({ view: 'calendar' });
    rerender({ view: 'calendar' });
    expect(currentCalendarView()).toBe('Day');
    expect(container.querySelector('[data-time-day="2026-10-29"]')).toBeTruthy();
    expect(rec.writes()).toEqual([]);
  });

  it('blocks a stale date editor after the next snapshot and a second edit waiting behind a save', async () => {
    const item = viewItems().find((it) => it.id === 'ex-postcards')!;
    const { store, rec, device, held } = await setup({ view: 'week', items: [item] });
    fireEvent.click(screen.getByRole('button', { name: /Set time for/ }));
    await screen.findByRole('dialog');
    await device.patch(item.id, item.revision, { notes: 'Edited elsewhere' }, 'weekly-edit-0001');
    await act(async () => { await store.poll(); });
    expect(screen.getByText(/This item changed/)).toBeTruthy();
    expect(within(screen.getByRole('dialog')).getByRole('button', { name: 'Schedule' })).toHaveProperty('disabled', true);
    expect(rec.writes()).toEqual([]);
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    const revision = store.getState().items[0]!.revision;
    held.hold();
    await act(async () => {
      const first = store.patch(item.id, { notes: 'Keep this change' }, revision);
      const delayed = store.patch(item.id, { dates: [] }, revision);
      held.release();
      expect((await first).status).toBe('saved');
      expect(await delayed).toMatchObject({ status: 'failed', error: { kind: 'revision_conflict' } });
    });
    expect(rec.writes()).toHaveLength(1);
  });

  it('keeps the weekly plan visible offline and resumes editing only after a successful read', async () => {
    const item = viewItems().find((it) => it.id === 'ex-postcards')!;
    const { store, rec, faults, container } = await setup({ view: 'week', items: [item] });
    faults.readsUnavailable(true);
    await act(async () => { await store.poll(); });
    const setTime = () => screen.getByRole('button', { name: /Set time for/ });
    expect(setTime()).toHaveProperty('disabled', true);
    fireEvent.keyDown(container.querySelector('[data-plan-item]')!, { key: 's' });
    expect(screen.queryByRole('dialog')).toBeNull();
    fireEvent.keyDown(container.querySelector('[data-plan-item]')!, { key: 'ArrowRight', altKey: true });
    expect(screen.getByText(/Planning paused while the Planner is offline/)).toBeTruthy();
    faults.readsUnavailable(false);
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Try again' })); });
    await waitFor(() => expect(setTime()).toHaveProperty('disabled', false));
    expect(rec.writes()).toEqual([]);
  });

  it('triage digits stay inside Review and text inputs yield to typing', async () => {
    const { container, rec } = await setup({ view: 'review' });
    const inbox = screen.getByRole('region', { name: 'Sort the Inbox' });
    const row = inbox.querySelector<HTMLElement>('[data-triage]')!;
    let bubbled = 0;
    const listener = () => { bubbled++; };
    window.addEventListener('keydown', listener);
    try {
      fireEvent.keyDown(row, { key: '1' });
      await waitFor(() => expect(rec.writes()).toHaveLength(1));
      expect(bubbled).toBe(0);
      const input = within(container).getByRole('spinbutton', { name: 'Days before an active item counts as quiet' });
      fireEvent.keyDown(input, { key: '1' });
      expect(bubbled).toBe(1);
      expect(rec.writes()).toHaveLength(1);
    } finally { window.removeEventListener('keydown', listener); }
  });
});
