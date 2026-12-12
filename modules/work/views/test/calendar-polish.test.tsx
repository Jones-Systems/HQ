import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { PlanningViews } from '../PlanningViews';
import { VIEW_NOW, viewItems } from '../fixtures';
import { calendarToolbar, currentCalendarView as currentView, showCalendarView as selectView, setup } from './harness';

afterEach(cleanup);

describe('Calendar view control', () => {
  const sharedUser = userEvent.setup();
  const calHeader = (container: HTMLElement) => within(container.querySelector<HTMLElement>('.wv-cal header')!);

  it('folds the sidebar as the Work pane narrows and keeps the week, hour labels and desktop split', async () => {
    const user = sharedUser;
    const { rec, container } = await setup({ view: 'calendar', items: viewItems().filter((item) => item.id === 'ex-library') });
    const calendar = container.querySelector<HTMLElement>('.wv-cal')!;
    const bounds = vi.spyOn(calendar, 'getBoundingClientRect');
    const size = (width: number) => {
      bounds.mockReturnValue(new DOMRect(0, 0, width, 452));
      fireEvent(window, new Event('resize'));
    };
    try {
      size(1184);
      const splitter = calendar.querySelector<HTMLElement>('[role="separator"][aria-label="Calendar sidebar width"]')!;
      fireEvent.keyDown(splitter, { key: 'ArrowLeft', shiftKey: true });
      await selectView(user, 'Week');
      const hours = calendar.querySelector<HTMLElement>('[aria-label="Calendar hours"]')!;
      hours.scrollTop = 480;
      size(672);
      expect(calendar.querySelector('aside[aria-label="Calendar sidebar"]:not([hidden])')).toBeNull();
      expect(screen.queryByRole('separator', { name: 'Calendar sidebar width' })).toBeNull();
      const tray = calHeader(container).getByRole('button', { name: /Unscheduled · 0/ });
      expect(tray.closest('[data-calendar-remove]')).toBeTruthy();
      expect(calendar.querySelector('.wv-cal-layout[data-compact]')).toBeTruthy();
      expect(calendar.querySelectorAll('button[aria-label^="Open day "]')).toHaveLength(7);
      expect(hours.querySelectorAll('[data-time-day]')).toHaveLength(7);
      const labels = [...hours.querySelectorAll('.hq-calendar-time-hours > div')].map((el) => el.textContent);
      expect([labels[0], labels[12], labels[23]]).toEqual(['12:00 a.m.', '12:00 p.m.', '11:00 p.m.']);
      tray.focus();
      await user.keyboard('{Enter}');
      expect(tray.getAttribute('aria-expanded')).toBe('true');
      expect(calendar.querySelector<HTMLElement>('aside[aria-label="Calendar sidebar"]')!.id).toBe(tray.getAttribute('aria-controls'));
      await user.keyboard(' ');
      expect(tray.getAttribute('aria-expanded')).toBe('false');
      size(1184);
      expect(calendar.querySelector<HTMLElement>('[role="separator"][aria-label="Calendar sidebar width"]')!.getAttribute('aria-valuenow')).toBe('312');
      expect(calendar.querySelector<HTMLElement>('[aria-label="Calendar hours"]')).toBe(hours);
      expect(hours.scrollTop).toBe(480);
      expect(rec.writes()).toEqual([]);
    } finally { bounds.mockRestore(); }
  });

  it('shows active date filters when closed and restores dates without a planning write', async () => {
    const { rec, container } = await setup({ view: 'calendar' });
    const options = calHeader(container).getByRole('button', { name: 'Date options' });
    const event = () => container.querySelector<HTMLButtonElement>('button[aria-label^="Renew the library card, Event"]');
    expect(event()).toBeTruthy();
    expect(container.querySelector('[role="group"][aria-label="Show date kinds"]')).toBeNull();
    expect(container.querySelector('[aria-label="Dates without a set day"]')).toBeNull();
    fireEvent.click(options);
    const openDialogs = () => [...document.querySelectorAll<HTMLElement>('dialog, [role="dialog"]')].filter((el) => !el.closest('[aria-hidden="true"], [inert]'));
    expect(openDialogs()).toHaveLength(1);
    const panel = within(openDialogs()[0]!.parentElement!).getByRole('dialog', { name: 'Calendar date options' });
    fireEvent.click(within(panel).getByRole('button', { name: 'Events' }));
    expect(event()).toBeNull();
    fireEvent.keyDown(panel, { key: 'Escape' });
    expect(options.getAttribute('aria-expanded')).toBe('false');
    expect(options.textContent).toContain('1 kind hidden');
    fireEvent.click(options);
    expect(openDialogs()).toHaveLength(1);
    const reopened = within(openDialogs()[0]!.parentElement!).getByRole('dialog', { name: 'Calendar date options' });
    fireEvent.click(within(reopened).getByRole('button', { name: 'Reset date options' }));
    expect(event()).toBeTruthy();
    expect(options.textContent).toBe('Date options');
    expect(rec.writes()).toEqual([]);
  });

  it('keeps Agenda left of one cycling button and supports the view and range shortcuts', async () => {
    const { rec, container } = await setup({ view: 'calendar' });
    const buttons = calendarToolbar().getAllByRole('button');
    expect(buttons.map((button) => button.textContent)).toEqual(['Agenda', 'Month']);
    const cycle = buttons[1]!;
    for (const expected of ['Week', 'Day', 'Month']) {
      fireEvent.click(cycle);
      expect(currentView()).toBe(expected);
    }
    for (const [key, expected] of [['w', 'Week'], ['a', 'Agenda'], ['v', 'Week'], ['d', 'Day']] as const) {
      fireEvent.keyDown(cycle, { key });
      expect(currentView()).toBe(expected);
    }
    fireEvent.keyDown(cycle, { key: 'PageDown' });
    expect(container.querySelector('[data-time-day="2026-10-22"]')).toBeTruthy();
    fireEvent.keyDown(cycle, { key: 't' });
    expect(container.querySelector('[data-time-day="2026-10-21"]')).toBeTruthy();
    fireEvent.keyDown(cycle, { key: 'm', ctrlKey: true });
    expect(currentView()).toBe('Day');
    fireEvent.keyDown(cycle, { key: 'm' });
    expect(currentView()).toBe('Month');
    expect(rec.writes()).toEqual([]);
  });

  it('drills the full month header into the clicked week, then its day, without writes', async () => {
    const { container, rec } = await setup({ view: 'calendar' });
    const head = container.querySelector('[data-day="2026-10-30"] .wv-day-head')!;
    fireEvent.doubleClick(head);
    expect(currentView()).toBe('Week');
    expect(container.querySelector('[data-time-day="2026-10-30"]')).toBeTruthy();
    fireEvent.doubleClick(container.querySelector<HTMLButtonElement>('button[aria-label="Open day 2026-10-30"]')!);
    expect(currentView()).toBe('Day');
    expect(container.querySelectorAll('[data-time-day]')).toHaveLength(1);
    expect(container.querySelector('[data-time-day="2026-10-30"]')).toBeTruthy();
    expect(rec.writes()).toEqual([]);
  });

  it('moves one keyboard stop through month headers and captures on the focused day', async () => {
    const capture = vi.fn();
    const user = sharedUser;
    const { rec, container } = await setup({ view: 'calendar', capture });
    const number = (day: string) => container.querySelector<HTMLButtonElement>(`[data-day="${day}"] .wv-day-num`)!;
    const stops = () => [...container.querySelectorAll<HTMLButtonElement>('.wv-day-num')].filter((b) => b.tabIndex === 0);
    expect(stops()).toEqual([number('2026-10-21')]);
    number('2026-10-21').focus();
    await user.keyboard('{ArrowRight}{ArrowDown}');
    expect(document.activeElement).toBe(number('2026-10-29'));
    expect(stops()).toEqual([number('2026-10-29')]);
    await user.keyboard('{Shift>}{Enter}{/Shift}');
    expect(capture).toHaveBeenCalledExactlyOnceWith({ date: { precision: 'day', kind: 'target', value: '2026-10-29' } });
    expect(currentView()).toBe('Month');
    expect(rec.writes()).toEqual([]);
  });

  it.each(['Enter', ' ', 'assistive click'])('opens the number with %s and focuses the new heading', async (key) => {
    const { container, rec } = await setup({ view: 'calendar' });
    const number = within(container.querySelector('[data-day="2026-10-22"] .wv-day-head') as HTMLElement).getByRole('button', { name: /^Open week/ });
    fireEvent.click(number, { detail: 1 });
    expect(currentView()).toBe('Month');
    number.focus();
    if (key === 'assistive click') fireEvent.click(number, { detail: 0 });
    else fireEvent.keyDown(number, { key });
    expect(currentView()).toBe('Week');
    expect(document.activeElement).toBe(container.querySelector('.wv-cal-title'));
    container.querySelector<HTMLButtonElement>('button[aria-label="Open day 2026-10-22"]')!.focus();
    await sharedUser.keyboard(key === ' ' ? ' ' : '{Enter}');
    expect(container.querySelector('[data-time-day="2026-10-22"]')).toBeTruthy();
    expect(container.querySelectorAll('[data-time-day]')).toHaveLength(1);
    expect(document.activeElement).toBe(container.querySelector('.wv-cal-title'));
    expect(rec.writes()).toEqual([]);
  });

  it('double-clicks the number to drill but leaves capture clicks on the month', async () => {
    const capture = vi.fn();
    const { container, rec } = await setup({ view: 'calendar', capture });
    const head = container.querySelector('[data-day="2026-10-22"] .wv-day-head') as HTMLElement;
    await sharedUser.dblClick(within(head).getByRole('button', { name: /^New item on/ }));
    expect(capture).toHaveBeenCalled();
    expect(capture.mock.calls.every(([value]) => value.date.value === '2026-10-22')).toBe(true);
    expect(currentView()).toBe('Month');
    await sharedUser.dblClick(within(head).getByRole('button', { name: /^Open week/ }));
    expect(currentView()).toBe('Week');
    expect(rec.writes()).toEqual([]);
  });

  it('switches layouts with the cycling button, keeps the shown day through Agenda, and never writes', async () => {
    const user = sharedUser;
    const { container, rec, store, unmount } = await setup({ view: 'calendar' });
    fireEvent.doubleClick(container.querySelector('[data-day="2026-10-30"] .wv-day-head')!);
    await selectView(user, 'Month');
    expect(document.querySelector('[role="menu"]')).toBeNull();
    expect(currentView()).toBe('Month');
    await selectView(user, 'Week');
    expect(currentView()).toBe('Week');
    await selectView(user, 'Day');
    expect(currentView()).toBe('Day');
    await selectView(user, 'Agenda');
    expect(currentView()).toBe('Agenda');
    await selectView(user, 'Day');
    expect(currentView()).toBe('Day');
    expect(container.querySelector('[data-time-day="2026-10-30"]')).toBeTruthy();
    await selectView(user, 'Agenda');
    expect(calHeader(container).getByRole('heading', { level: 2, name: /October/ })).toBeTruthy();
    await selectView(user, 'Day');
    unmount();
    const restored = render(<PlanningViews store={store} view="calendar" now={() => new Date(VIEW_NOW)} pollMs={3_600_000} />);
    expect(currentView()).toBe('Day');
    expect(restored.container.querySelector('[data-time-day="2026-10-30"]')).toBeTruthy();
    expect(rec.writes()).toEqual([]);
  });

  it('uses the first of another shown month and retains an adjacent-cell drill anchor', async () => {
    const user = sharedUser;
    const { container, rec } = await setup({ view: 'calendar' });
    fireEvent.click(calHeader(container).getByRole('button', { name: 'Next month' }));
    await selectView(user, 'Day');
    expect(container.querySelector('[data-time-day="2026-11-01"]')).toBeTruthy();
    await selectView(user, 'Month');
    fireEvent.click(calHeader(container).getByRole('button', { name: 'Previous month' }));
    await selectView(user, 'Day');
    expect(container.querySelector('[data-time-day="2026-10-21"]')).toBeTruthy();
    await selectView(user, 'Month');
    fireEvent.doubleClick(container.querySelector('[data-day="2026-09-30"] .wv-day-head')!);
    await selectView(user, 'Day');
    expect(container.querySelector('[data-time-day="2026-09-30"]')).toBeTruthy();
    await selectView(user, 'Month');
    expect(calHeader(container).getByRole('heading', { level: 2, name: /September/ })).toBeTruthy();
    expect(rec.writes()).toEqual([]);
  });
});
