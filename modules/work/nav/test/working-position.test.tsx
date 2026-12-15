import { useState } from 'react';
import { act, cleanup, fireEvent, render, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, expect, it, vi } from 'vitest';
import type { ReferencePort } from '@hq/contracts';
import { VIEW_NOW, viewItems } from '../../views/fixtures';
import { WorkDomain, workSession } from '..';
import { fixedNow, installPlanner, uninstallPlanner } from './support';

const context = { id: 'position-fixture', name: 'Planning' };
const link = {
  version: 1, domain: 'wiki', projectId: context.id, kind: 'page', entityId: 'bl/library.md', title: 'Library guide',
  returnDestination: { domain: 'wiki', destination: 'page/bl/library.md' },
} as const;

afterEach(() => { cleanup(); uninstallPlanner(); vi.restoreAllMocks(); });

async function mount(page: string) {
  const items = viewItems();
  const library = items.find(item => item.id === 'ex-library')!;
  library.dates.push({ ...library.dates[0]!, id: 'later', time: '16:00' });
  library.references.push({ id: 'guide', kind: 'hq', label: link.title, target: link });
  const { recorded } = installPlanner({ items });
  await workSession(context.id).store.load();

  // Model the shell's domain replacement and Back destination with a synthetic Wiki page.
  function Host() {
    const [destination, navigate] = useState(page);
    const [back, setBack] = useState<string | null>(null);
    const references: ReferencePort = {
      find: async () => [],
      resolve: async () => ({ status: 'available', observedAt: VIEW_NOW }),
      open: (_, origin) => setBack(origin.to.destination),
    };
    if (back) return <section aria-label="Wiki">
      <button onClick={() => { navigate(back); setBack(null); }}>Back from Wiki</button>
    </section>;
    return <>
      <button onClick={() => navigate('calendar/2026-11')}>Go to November</button>
      <WorkDomain context={context} destination={destination} navigate={navigate} references={references}
        now={fixedNow} appearance="light" desktop={{ platform: 'browser', versions: { electron: null } }} />
    </>;
  }
  const { container } = render(<Host />);
  const user = userEvent.setup();
  const node = (selector: string) => container.querySelector<HTMLElement>(selector)!;
  const detail = () => within(container.querySelector<HTMLElement>('.wd-detail-host') ?? document.querySelector<HTMLElement>('dialog, [role="dialog"]')!);
  const roundTrip = async (whileAway?: () => void) => {
    const open = detail().getByRole('button', { name: 'Open Library guide' });
    await waitFor(() => expect(open).toHaveProperty('disabled', false));
    await user.click(open);
    expect(container.querySelector('.wd-domain')).toBeNull();
    whileAway?.();
    await user.click(within(node('section[aria-label="Wiki"]')).getByRole('button', { name: 'Back from Wiki' }));
    expect(detail().getByRole('textbox', { name: 'Card title' })).toHaveProperty('value', library.title);
  };
  return { recorded, node, detail, user, roundTrip, container };
}

it('returns to both Weekly plan scrollers and the exact date, then starts a new week at the top', async () => {
  const { node, detail, user, recorded, roundTrip } = await mount('board/plan/weekly');
  const backlog = () => node('[aria-label="Backlog"]');
  const days = () => node('.wv-week-days');
  const card = () => node('[data-plan-date="later"]');
  backlog().scrollTop = 117;
  days().scrollTop = 265;
  fireEvent.scroll(days());
  card().focus();
  await user.keyboard('{Enter}');
  await roundTrip();
  expect([backlog().scrollTop, days().scrollTop]).toEqual([117, 265]);
  expect(document.activeElement).toBe(card());
  await user.click(detail().getByRole('button', { name: 'Close card' }));
  expect(document.activeElement).toBe(card());
  await user.click(within(node('.wv-week header')).getByRole('button', { name: 'Next week' }));
  expect([backlog().scrollTop, days().scrollTop]).toEqual([0, 0]);
  expect(recorded.writes()).toEqual([]);
  expect(recorded.execution()).toEqual([]);
});

it('restores the scrolled Calendar week over a month link once and respects the next range and month link', async () => {
  const { node, detail, user, recorded, roundTrip, container } = await mount('calendar/2026-10');
  fireEvent.keyDown(node('.wv-cal'), { key: 'w' });
  const hours = () => node('[aria-label="Calendar hours"]');
  const event = () => node('[data-event-id="ex-library:later"] .hq-calendar-time-event-body');
  hours().scrollTop = 615;
  node('.hq-calendar-time-grid').scrollLeft = 37;
  event().focus();
  await user.keyboard('{Enter}');
  await roundTrip();
  expect(hours().scrollTop).toBe(615);
  expect(node('.hq-calendar-time-grid').scrollLeft).toBe(37);
  expect(document.activeElement).toBe(event());
  await user.click(detail().getByRole('button', { name: 'Close card' }));
  expect(document.activeElement).toBe(event());
  expect(hours().scrollTop).toBe(615);
  const nextWeek = within(node('.wv-cal header')).getByRole('button', { name: 'Next week' });
  await user.click(nextWeek);
  expect(hours().scrollTop).not.toBe(615);
  expect(document.activeElement).toBe(nextWeek);
  await user.click(container.querySelector<HTMLButtonElement>('button')!);
  expect(within(node('.wv-cal header')).getByRole('heading', { level: 2, name: /November 2026/ })).toBeTruthy();
  expect(container.querySelector('[aria-label="Calendar hours"]')).toBeNull();
  expect(recorded.writes()).toEqual([]);
  expect(recorded.execution()).toEqual([]);
});

it('does not focus a different event or reclaim focus later when the opener is filtered out', async () => {
  const { node, detail, user, recorded, roundTrip } = await mount('calendar');
  fireEvent.keyDown(node('.wv-cal'), { key: 'w' });
  node('[data-event-id="ex-library:later"] .hq-calendar-time-event-body').focus();
  await user.keyboard('{Enter}');
  const { ui } = workSession(context.id);
  const { filters } = ui.getState();
  await roundTrip(() => ui.update({ filters: { ...filters, q: 'winter fair' } }));
  expect(node('[data-event-id="ex-choir:date-choir"]')).toBeTruthy();
  expect(node('[data-event-id="ex-library:later"]')).toBeNull();
  expect(document.activeElement?.closest('[data-event-id]')).toBeNull();
  await user.click(detail().getByRole('button', { name: 'Close card' }));
  act(() => ui.update({ filters }));
  expect(node('[data-event-id="ex-library:later"]')).toBeTruthy();
  expect(document.activeElement?.closest('[data-event-id]')).toBeNull();
  expect(recorded.writes()).toEqual([]);
});

it('keeps focus inside the narrow detail sheet until dismissal and restores a zero hour offset', async () => {
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 0, 600, 500));
  const { node, user, recorded, roundTrip } = await mount('calendar');
  fireEvent.keyDown(node('.wv-cal'), { key: 'd' });
  const event = () => node('[data-event-id="ex-library:date-library"] .hq-calendar-time-event-body');
  const hours = node('[aria-label="Calendar hours"]');
  expect(hours.scrollTop).toBeGreaterThan(0);
  hours.scrollTop = 0;
  event().focus();
  await user.keyboard('{Enter}');
  await roundTrip();
  const openDialogs = [...document.querySelectorAll<HTMLElement>('dialog, [role="dialog"]')].filter((el) => !el.closest('[aria-hidden="true"], [inert]'));
  expect(openDialogs).toHaveLength(1);
  const sheet = openDialogs[0]!;
  expect(within(sheet.parentElement!).getByRole('dialog', { name: 'Card details' })).toBe(sheet);
  expect(sheet.contains(document.activeElement)).toBe(true);
  expect(node('.hq-calendar-time-rows').scrollTop).toBe(0);
  fireEvent.keyDown(sheet, { key: 'Escape' });
  expect(document.activeElement).toBe(event());
  expect(recorded.writes()).toEqual([]);
});
