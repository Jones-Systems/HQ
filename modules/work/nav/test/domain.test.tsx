import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi, type Mock } from 'vitest';
import { isDestination, parseProjectContext, type ModulePort } from '@hq/contracts';
import { EXAMPLE_SETTINGS, PLANNER_PORT_KEYS, type Item, type PlannerPort } from '../../core';
import { VIEW_TODAY, viewItems } from '../../views/fixtures';
import { EXAMPLE_NOTE, examplePlanner, NAV_ITEMS, resetWorkSessions, setWorkSessionPort, WorkDomain, workSession } from '..';
import type { WorkNavigation } from '../WorkDomain';
import { fixedNow, installPlanner, uninstallPlanner, type RecordedPlanner } from './support';

/** ac.work-domain.001: one shared session, honest labels, Work destinations, scoped capture and zero writes on navigation. */

const CONTEXT = parseProjectContext({ id: 'domain-project', name: 'Domain fixture project' })!;
let recorded: RecordedPlanner;

beforeEach(() => {
  ({ recorded } = installPlanner());
});

afterEach(() => {
  cleanup();
  uninstallPlanner();
});

type Port = ModulePort & { navigate: Mock<(destination: string) => void> };

function port(destination: string): Port {
  return {
    context: CONTEXT, destination, appearance: 'light', desktop: { platform: 'browser', versions: { electron: null } },
    navigate: vi.fn<(destination: string) => void>(),
  };
}

const workNav = () => within(document.querySelector<HTMLElement>('nav[aria-label="Work"]')!);
const topbar = () => within(document.querySelector<HTMLElement>('.wd-topbar')!);
const detailHost = () => within(document.querySelector<HTMLElement>('.wd-detail-host')!);
const findBoardHeading = () => waitFor(() => {
  const h = document.querySelector<HTMLElement>('.work-board header h2');
  if (h?.textContent !== 'Status board') throw new Error('Status board not mounted');
  return h;
});
const findDetailTitle = () => waitFor(() => {
  const host = document.querySelector<HTMLElement>('.wd-detail-host');
  if (!host) throw new Error('Detail host not mounted');
  return within(host).getByRole('textbox', { name: 'Card title' });
});
const sharedUser = userEvent.setup();
const session = () => workSession(CONTEXT.id);
const submitInput = async (input: HTMLElement, value: string) => {
  input.focus();
  fireEvent.change(input, { target: { value } });
  await sharedUser.keyboard('{Enter}');
};

describe('the Work session', () => {
  it('gives the host the page behind a card and releases the live actions on unmount', async () => {
    const host: { current?: WorkNavigation } = {};
    const presentNavigation = (value: WorkNavigation) => {
      host.current = value;
      return () => { delete host.current; };
    };
    const props = { ...port('board/plan/weekly'), now: fixedNow, presentNavigation };
    const view = render(<WorkDomain {...props} />);
    await waitFor(() => expect(host.current?.counts.board).toEqual({ count: 2, words: '2 in Inbox' }));
    expect(view.container.querySelector('.wd-side, .wd-nav-divider')).toBeNull();
    expect(host.current?.page).toBe('week');
    view.rerender(<WorkDomain {...props} destination="item/ex-library" />);
    await findDetailTitle();
    expect(host.current?.page).toBe('week');
    view.rerender(<WorkDomain {...props} destination="board/plan/custom" />);
    expect(host.current?.page).toBe('plan');
    expect(screen.getByText('Custom list unavailable')).toBeTruthy();
    view.unmount();
    expect(host.current).toBeUndefined();
    expect(recorded.writes()).toEqual([]);
    expect(recorded.execution()).toEqual([]);
  });

  it('is one module-level store shared by board, views, detail and capture, and a remount reuses it', async () => {
    const first = render(<WorkDomain {...port('home')} now={fixedNow} />);
    await findBoardHeading();
    const store = session().store;
    first.unmount();

    // A remount gets the same session: no second snapshot.
    const props = port('home');
    const view = render(<WorkDomain {...props} now={fixedNow} />);
    await findBoardHeading();
    expect(session().store).toBe(store);
    expect(recorded.calls.filter((call) => call.method === 'snapshot')).toHaveLength(1);

    // Captured from the toolbar, the item is on the board, in the List view and in the detail panel at once.
    await submitInput(topbar().getByLabelText('Capture to Inbox'), 'Label the seed jars');
    await waitFor(() => expect(recorded.writes()).toHaveLength(1));
    const created = store.getState().items.find((item) => item.title === 'Label the seed jars')!;
    expect(view.container.querySelector(`[data-card-id="${created.id}"]`)).not.toBeNull();
    view.rerender(<WorkDomain {...props} destination="list" now={fixedNow} />);
    expect(within(view.container.querySelector<HTMLElement>('.wv')!).getByText('Label the seed jars').closest('button')).toBeTruthy();
    view.rerender(<WorkDomain {...props} destination={`item/${created.id}`} now={fixedNow} />);
    expect((await findDetailTitle() as HTMLInputElement).value).toBe('Label the seed jars');
    expect(recorded.writes()).toHaveLength(1);
  });

  it('uses the fictional example Planner by default, with Planner settings and only example items', async () => {
    uninstallPlanner();
    const snapshot = await examplePlanner(fixedNow()).snapshot();
    expect(snapshot.settings).toStrictEqual(EXAMPLE_SETTINGS);
    expect(snapshot.items.length).toBeGreaterThan(0);
    expect(snapshot.items.every((item) => item.is_example)).toBe(true);
    expect(snapshot.features).toStrictEqual([]);
    const live = workSession('example-project');
    expect(live.example).toBe(true);
    expect(Object.keys(live.store).some((key) => /run|exec|dispatch|launch/iu.test(key))).toBe(false);
    resetWorkSessions();
  });

  it('keeps the Planner port surface free of execution members', () => {
    expect([...PLANNER_PORT_KEYS].sort()).toStrictEqual(['create', 'history', 'markReviewed', 'move', 'patch', 'setArchived', 'snapshot', 'updateSettings', 'version']);
  });
});

describe('labels', () => {
  it('labels example data, session-only state and the not-project-scoped note, and filters area only as a label', async () => {
    render(<WorkDomain {...port('home')} now={fixedNow} />);
    await findBoardHeading();
    expect(topbar().getByRole('note', { name: '' }).textContent).toContain(EXAMPLE_NOTE);
    expect(EXAMPLE_NOTE).toMatch(/fictional/iu);
    expect(EXAMPLE_NOTE).toMatch(/this session only/iu);
    const example = topbar().getByRole('button', { name: 'Example data' });
    fireEvent.click(example);
    expect(example.getAttribute('aria-expanded')).toBe('true');
    fireEvent.keyDown(example, { key: 'Escape' });
    expect(example.getAttribute('aria-expanded')).toBe('false');
    expect(topbar().getByRole('note', { name: '' }).textContent).toContain(EXAMPLE_NOTE);
    expect(screen.getByText('Planner items aren’t project-scoped · showing all planning')).toBeTruthy();
    const filters = within(topbar().getByRole('group', { name: 'Filter planning' }));
    expect(filters.getByLabelText('Area label').getAttribute('aria-describedby')).toBeTruthy();
    expect(screen.getByText('A Planner label, not a project.')).toBeTruthy();
    expect(screen.queryByText(/switch project/iu)).toBeNull();
  });

  it('shows the not-project-scoped note on a planning view and on Planner settings', async () => {
    const props = port('glance');
    const view = render(<WorkDomain {...props} now={fixedNow} />);
    expect(await screen.findByText('Planner items aren\'t project-scoped · showing all planning')).toBeTruthy();
    view.rerender(<WorkDomain {...props} destination="settings" now={fixedNow} />);
    expect(await screen.findByRole('heading', { level: 2, name: 'Planner settings' })).toBeTruthy();
    expect(screen.getByText('Planner items aren\'t project-scoped · showing all planning')).toBeTruthy();
  });
});

describe('destinations and navigation', () => {
  it('maps every secondary-navigation item to a valid destination with no port call, write or execution', async () => {
    const props = port('home');
    const view = render(<WorkDomain {...props} now={fixedNow} />);
    await findBoardHeading();
    const calls = recorded.calls.length;
    for (const item of NAV_ITEMS) {
      expect(isDestination(item.destination)).toBe(true);
      fireEvent.click(workNav().getByRole('button', { name: item.label }));
      expect(props.navigate).toHaveBeenLastCalledWith(item.destination);
      view.rerender(<WorkDomain {...props} destination={item.destination} now={fixedNow} />);
      expect(workNav().getByRole('button', { name: item.label }).getAttribute('aria-current')).toBe('page');
    }
    expect(recorded.calls.length).toBe(calls);
    expect(recorded.execution()).toHaveLength(0);
  });

  it('never navigates on mount, even for an unknown destination', async () => {
    for (const destination of ['home', 'board', 'lists', 'item/ex-bread', 'calendar/2026-11', 'not/a/page']) {
      const props = port(destination);
      const view = render(<WorkDomain {...props} now={fixedNow} />);
      await act(async () => {});
      if (destination === 'calendar/2026-11') {
        expect(within(view.container.querySelector<HTMLElement>('.wv-cal header')!).getByRole('heading', { level: 2, name: /November 2026/ })).toBeTruthy();
        expect(view.container.querySelector('[data-day="2026-11-15"]')).toBeTruthy();
      }
      expect(props.navigate).not.toHaveBeenCalled();
      view.unmount();
    }
    expect(recorded.writes()).toHaveLength(0);
  });

  it.each(['constructor', 'calendar/0999-01'])('shows the unknown page for %s and keeps the last valid page', async (destination) => {
    const props = port('lists');
    const view = render(<WorkDomain {...props} now={fixedNow} />);
    await screen.findByRole('region', { name: /^Today, / });
    view.rerender(<WorkDomain {...props} destination={destination} now={fixedNow} />);
    expect(screen.getByText("This Work page doesn't exist")).toBeTruthy();
    expect(session().ui.getState().lastPage).toBe('board/by-date');
  });

  it('renders lists as By date, built-in Weekly plan with real items and custom lists as unavailable', async () => {
    const props = port('lists');
    const view = render(<WorkDomain {...props} now={fixedNow} />);
    expect(await screen.findByRole('region', { name: /^Today, / })).toBeTruthy();
    expect(workNav().getByRole('button', { name: 'By date' }).getAttribute('aria-current')).toBe('page');
    view.rerender(<WorkDomain {...props} destination="board/plan/weekly" now={fixedNow} />);
    expect(await screen.findByRole('heading', { name: 'Weekly plan', level: 2 })).toBeTruthy();
    expect(view.container.querySelector('[data-plan-item]')).toBeTruthy();
    expect(workNav().getByRole('button', { name: 'Weekly plan' }).getAttribute('aria-current')).toBe('page');
    view.rerender(<WorkDomain {...props} destination="board/plan/custom" now={fixedNow} />);
    expect(screen.getByText('Custom list unavailable')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Open Weekly plan' }));
    expect(props.navigate).toHaveBeenCalledWith('board/week');
    view.rerender(<WorkDomain {...props} destination="nowhere" now={fixedNow} />);
    expect(screen.getByText('This Work page doesn\'t exist')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Open the board' }));
    expect(props.navigate).toHaveBeenCalledWith('board');
    expect(recorded.writes()).toHaveLength(0);
  });

  it('shares a weekly time change with Calendar, card detail and Undo through the same Planner session', async () => {
    const props = port('board/plan/weekly');
    const view = render(<WorkDomain {...props} now={fixedNow} />);
    const edit = await screen.findByRole('button', { name: 'Set time for “Sort the old postcards”' });
    fireEvent.click(edit);
    const dialog = within(await screen.findByRole('dialog'));
    fireEvent.change(dialog.getByLabelText('Start time'), { target: { value: '13:15' } });
    expect(recorded.writes()).toEqual([]);
    fireEvent.click(dialog.getByRole('button', { name: 'Schedule' }));
    await waitFor(() => expect(session().store.getState().undo).toHaveLength(1));
    expect(recorded.writes()[0]!.args.slice(0, 3)).toMatchObject(['ex-postcards', 1, {
      dates: [{ precision: 'day', kind: 'target', value: VIEW_TODAY, time: '13:15', end_time: '13:45', tz: EXAMPLE_SETTINGS.default_tz }],
    }]);
    fireEvent.click(screen.getByRole('button', { name: 'View hours' }));
    expect(props.navigate).toHaveBeenCalledExactlyOnceWith('calendar');
    view.rerender(<WorkDomain {...props} destination="calendar" now={fixedNow} />);
    const event = await screen.findByRole('button', { name: /^Sort the old postcards, 1:15 p\.m\.–1:45 p\.m\./ });
    fireEvent.click(event);
    expect(props.navigate).toHaveBeenLastCalledWith('item/ex-postcards');
    expect(recorded.writes()).toHaveLength(1);
    fireEvent.click(screen.getByRole('button', { name: 'Undo last change' }));
    await waitFor(() => expect(recorded.writes()).toHaveLength(2));
    expect(recorded.writes().map((call) => call.method)).toEqual(['patch', 'patch']);
    expect(recorded.writes()[1]!.args.slice(0, 3)).toEqual(['ex-postcards', 2, { dates: [] }]);
    expect(recorded.execution()).toEqual([]);
  });

  it('opens item/<id> over the last page and closes back to it', async () => {
    const props = port('timeline');
    const view = render(<WorkDomain {...props} now={fixedNow} />);
    await screen.findByText('Planner items aren\'t project-scoped · showing all planning');
    view.rerender(<WorkDomain {...props} destination="item/ex-bread" now={fixedNow} />);
    expect((await findDetailTitle() as HTMLInputElement).value).toBe('Learn three bread recipes');
    expect(view.container.querySelector('.wv')?.getAttribute('data-view')).toBe('timeline');
    fireEvent.click(detailHost().getByRole('button', { name: 'Close card' }));
    expect(props.navigate).toHaveBeenLastCalledWith('timeline');
    expect(recorded.writes()).toHaveLength(0);
  });
});

describe('Planner settings week_start', () => {
  /** Today is Wednesday 2026-10-21; Sunday the 25th ends a Monday-start week but starts the next Sunday-start week. */
  function sundayItem(): Item {
    const base = viewItems(VIEW_TODAY).find((item) => item.id === 'ex-postcards')!;
    return { ...base, id: 'ex-sunday', title: 'Press the autumn leaves', dates: [{ id: 'date-sun', kind: 'target', precision: 'day', value: '2026-10-25', time: null, end_time: null, tz: null, note: '' }] };
  }

  async function groupOf(weekStart: 'sun' | 'mon') {
    cleanup();
    ({ recorded } = installPlanner({ items: [sundayItem()], settings: { ...EXAMPLE_SETTINGS, week_start: weekStart } }));
    render(<WorkDomain {...port('board/by-date')} now={fixedNow} />);
    const card = await screen.findByRole('article', { name: /^Press the autumn leaves/u });
    return card.closest('[data-group]')!.getAttribute('data-group');
  }

  it('groups weeks by the Planner week_start the session loaded', async () => {
    expect(await groupOf('sun')).toBe('later');
    expect(await groupOf('mon')).toBe('week');
  });

  it('shows the week start on the Planner settings page', async () => {
    cleanup();
    installPlanner({ settings: { ...EXAMPLE_SETTINGS, week_start: 'mon' } });
    render(<WorkDomain {...port('settings')} now={fixedNow} />);
    const list = await screen.findByRole('heading', { level: 2, name: 'Planner settings' });
    expect(list.parentElement!.textContent).toContain('Week starts onMonday');
  });
});

describe('quick capture', () => {
  it('opens the capture dialog with N only while focus is inside Work', async () => {
    const user = sharedUser;
    render(<><button type="button">Outside Work</button><WorkDomain {...port('home')} now={fixedNow} /></>);
    await findBoardHeading();
    document.querySelector<HTMLButtonElement>('button')!.focus();
    await user.keyboard('n');
    expect(document.querySelector('dialog, [role="dialog"]')).toBeNull();
    workNav().getByRole('button', { name: 'Glance' }).focus();
    await user.keyboard('n');
    expect(await waitFor(() => {
      const d = document.querySelector<HTMLElement>('dialog, [role="dialog"]');
      if (!d) throw new Error('no capture dialog');
      return within(d.parentElement!).getByRole('dialog', { name: 'Capture' });
    })).toBeTruthy();
  });

  it('captures the title exactly as typed into Inbox with no invented date, and offers a date only as a suggestion', async () => {
    render(<WorkDomain {...port('home')} now={fixedNow} />);
    await findBoardHeading();
    const input = topbar().getByLabelText('Capture to Inbox');
    fireEvent.change(input, { target: { value: 'Call the farrier friday' } });
    expect(topbar().getByText(/‘friday’ looks like a date/u)).toBeTruthy();
    fireEvent.click(topbar().getByRole('button', { name: 'Capture' }));
    await waitFor(() => expect(recorded.writes()).toHaveLength(1));
    expect(recorded.writes()[0]!.method).toBe('create');
    const fields = recorded.writes()[0]!.args[0] as { title: string; status: string; dates?: unknown[] };
    expect(fields.title).toBe('Call the farrier friday');
    expect(fields.status).toBe('inbox');
    expect(fields.dates ?? []).toStrictEqual([]);
    expect((input as HTMLInputElement).value).toBe('');
    expect(recorded.execution()).toHaveLength(0);
  });

  it('keeps an HQ draft only by explicit choice while the Planner is unreachable', async () => {
    cleanup();
    const installed = installPlanner();
    recorded = installed.recorded;
    render(<WorkDomain {...port('home')} now={fixedNow} />);
    await findBoardHeading();
    installed.faults.next('unavailable');
    await submitInput(topbar().getByLabelText('Capture to Inbox'), 'Mend the gate latch');
    expect(await topbar().findByText('Planner unreachable')).toBeTruthy();
    expect(session().drafts.getState().drafts).toHaveLength(0);
    fireEvent.click(topbar().getByRole('button', { name: 'Keep as HQ draft' }));
    expect(session().drafts.getState().drafts.map((draft) => draft.fields.title)).toStrictEqual(['Mend the gate latch']);
    expect(screen.getAllByText('HQ draft · not in the Planner').length).toBeGreaterThan(0);
  });

  it('once the Planner answers again, editing the capture offers Capture instead of an HQ draft', async () => {
    cleanup();
    const installed = installPlanner();
    recorded = installed.recorded;
    render(<WorkDomain {...port('home')} now={fixedNow} />);
    await findBoardHeading();
    installed.faults.next('unavailable');
    const input = topbar().getByLabelText('Capture to Inbox');
    await submitInput(input, 'Mend the gate latch');
    expect(await topbar().findByText('Planner unreachable')).toBeTruthy();
    // Still unreachable: editing keeps the HQ draft offer.
    fireEvent.change(input, { target: { value: 'Mend the gate latch again' } });
    expect(topbar().getByText('Planner unreachable')).toBeTruthy();

    await act(async () => { await session().store.poll(); });
    fireEvent.change(input, { target: { value: 'Mend the gate latch again!' } });
    expect(topbar().queryByText('Planner unreachable')).toBeNull();
    input.focus();
    await sharedUser.keyboard('{Enter}');
    await waitFor(() => expect(recorded.writes().filter((call) => call.method === 'create')).toHaveLength(2));
    expect((recorded.writes().at(-1)!.args[0] as { title: string }).title).toBe('Mend the gate latch again!');
    expect(session().drafts.getState().drafts).toHaveLength(0);
  });

  it('a capture still saving is not sent again after a domain switch and back', async () => {
    let release!: () => void;
    const gate = new Promise<void>((resolve) => { release = resolve; });
    const inner = recorded.port;
    setWorkSessionPort({
      ...inner,
      create: async (...args: Parameters<PlannerPort['create']>) => {
        const result = await inner.create(...args);
        await gate;
        return result;
      },
    });
    const first = render(<WorkDomain {...port('home')} now={fixedNow} />);
    await findBoardHeading();
    await submitInput(topbar().getByLabelText('Capture to Inbox'), 'Oil the hinges');
    await waitFor(() => expect(recorded.writes()).toHaveLength(1));
    first.unmount();

    render(<WorkDomain {...port('home')} now={fixedNow} />);
    await findBoardHeading();
    const input = topbar().getByLabelText('Capture to Inbox') as HTMLInputElement;
    // It left the field when it was sent, so the field never holds a title that is already on its way.
    expect(input.value).toBe('');
    input.focus();
    await sharedUser.keyboard('{Enter}');
    await act(async () => { await new Promise((resolve) => setTimeout(resolve, 0)); });
    expect(recorded.writes()).toHaveLength(1);

    await act(async () => { release(); await gate; });
    expect(input.value).toBe('');
    expect(recorded.writes()).toHaveLength(1);
    expect(session().store.getState().items.filter((item) => item.title === 'Oil the hinges')).toHaveLength(1);
  });
});


describe('collapsible Work panels', () => {
  it('collapses navigation to zero and restores the remembered width without planning writes', async () => {
    const { unmount } = render(<WorkDomain {...port('home')} now={fixedNow} />);
    await findBoardHeading();
    const navSep = () => document.querySelector<HTMLElement>('[role="separator"][aria-label="Work navigation width"]')!;
    fireEvent.keyDown(navSep(), { key: 'ArrowRight', shiftKey: true });
    expect(navSep().getAttribute('aria-valuenow')).toBe('216');
    fireEvent.keyDown(navSep(), { key: 'Home' });
    expect(screen.queryByRole('navigation', { name: 'Work' })).toBeNull();
    unmount();
    render(<WorkDomain {...port('home')} now={fixedNow} />);
    fireEvent.click(document.querySelector<HTMLButtonElement>('button[aria-label="Show Work navigation"]') ?? screen.getByRole('button', { name: 'Show Work navigation' }));
    expect(navSep().getAttribute('aria-valuenow')).toBe('216');
    expect(recorded.writes()).toHaveLength(0);
  });

  it('keeps the detail editor mounted while collapsed and restores the same notes buffer', async () => {
    render(<WorkDomain {...port('item/ex-library')} now={fixedNow} />);
    const notes = await waitFor(() => detailHost().getByRole('textbox', { name: 'Notes' }));
    fireEvent.change(notes, { target: { value: 'Keep this draft visible after restore' } });
    fireEvent.keyDown(document.querySelector<HTMLElement>('[role="separator"][aria-label="Work detail width"]')!, { key: 'Home' });
    expect(screen.queryByRole('textbox', { name: 'Notes' })).toBeNull();
    expect(notes.isConnected).toBe(true);
    fireEvent.click(screen.getByRole('button', { name: 'Show item details' }));
    expect(screen.getByRole('textbox', { name: 'Notes' })).toBe(notes);
    expect((notes as HTMLTextAreaElement).value).toBe('Keep this draft visible after restore');
  });

  it('keeps capture and active filters visible across a page change', async () => {
    const props = port('board');
    const view = render(<WorkDomain {...props} now={fixedNow} />);
    await screen.findByRole('heading', { level: 2, name: 'Status board' });
    fireEvent.click(screen.getByRole('button', { name: 'Filters', expanded: false }));
    fireEvent.change(screen.getByRole('combobox', { name: 'Kind' }), { target: { value: 'chore' } });
    view.rerender(<WorkDomain {...props} destination="list" now={fixedNow} />);
    expect(screen.getByRole('combobox', { name: 'Kind' })).toHaveProperty('value', 'chore');
    expect(screen.getByRole('textbox', { name: 'Capture to Inbox' })).toBeTruthy();
    expect(recorded.writes()).toHaveLength(0);
  });
});
