import { act, cleanup, fireEvent, screen, waitFor } from '@testing-library/react';
import { afterEach, expect, it } from 'vitest';
import { addDays, type Item } from '../../core';
import { suggestDate } from '../../capture/suggest';
import { planBoard } from '../plan-week-model';
import { DEFAULT_SETTINGS } from '../../core';
import { VIEW_TODAY, viewItems } from '../fixtures';
import { gridDatePatch } from '../time-grid';
import { setup } from './harness';

afterEach(cleanup);
const dated = (value: string, extra = {}): Item => ({ ...viewItems().find((i) => i.id === 'ex-library')!, id: 'it-thing', title: 'Thing', dates: [{ id: 'date-1', kind: 'target', precision: 'day', value, time: null, end_time: null, tz: null, note: '', ...extra }] });
const heading = () => document.getElementById('wv-cal-title')?.textContent ?? document.querySelector('h2')?.textContent;

it('a refused Alt+arrow leaves the shown month alone', async () => {
  const { container, rec, held } = await setup({ view: 'calendar', items: [dated('2026-10-31')] });
  const title = () => container.querySelector('.wk-page-title, h2')!.textContent;
  const before = title();
  held.hold();
  const chip = () => container.querySelector<HTMLElement>('[data-focus-key="chip:it-thing:date-1"] button')!;
  // The first change is still saving, so the next one is refused.
  await act(async () => { fireEvent.keyDown(chip(), { key: 'ArrowLeft', altKey: true }); });
  expect(rec.writes()).toHaveLength(1);
  expect(title()).toBe(before);
  await act(async () => { fireEvent.keyDown(chip(), { key: 'ArrowDown', altKey: true }); });
  expect(rec.writes()).toHaveLength(1);
  expect(title()).toBe(before);
  held.release();
});

it('"next week" typed on a Sunday offers a week after the one Weekly plan calls this week', () => {
  const sunday = '2026-10-25';
  const plan = planBoard([], { ...DEFAULT_SETTINGS, week_start: 'sun' }, sunday, 0);
  expect(suggestDate('Call Ann next week', sunday)!.date.value).not.toBe(plan.weekValue);
});

it('a one-hour block can be moved onto the hour the clocks repeat', () => {
  const item = dated('2026-10-30', { time: '10:00', end_time: '11:00', tz: 'America/New_York' });
  expect(gridDatePatch(item, item.dates[0]!, '2026-11-01', 90, 'America/New_York')).toMatchObject({ dates: [{ value: '2026-11-01', time: '01:30' }] });
});

it('settings: a quiet-after change keeps a week start changed on another device', async () => {
  const { device, store } = await setup({ view: 'review' });
  await act(async () => { await device.updateSettings({ ...DEFAULT_SETTINGS, week_start: 'mon' }, 'other-00000001'); });
  const input = screen.getByRole('spinbutton', { name: 'Days before an active item counts as quiet' });
  fireEvent.change(input, { target: { value: '30' } });
  await act(async () => { fireEvent.keyDown(input, { key: 'Enter' }); });
  await waitFor(() => expect(store.getState().confirmed!.settings.stale_days).toBe(30));
  expect((await device.snapshot()).settings).toEqual({ ...DEFAULT_SETTINGS, week_start: 'mon', stale_days: 30 });
});
void addDays; void VIEW_TODAY; void heading;
