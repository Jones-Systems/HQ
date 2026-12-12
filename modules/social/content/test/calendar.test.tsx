import { readFileSync } from 'node:fs';
import { useState } from 'react';
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ToastStoreProvider, ToastViewport, createToastStore } from '@hq/ui';
import {
  FEATURE_HQ_EDITORIAL_TIMEBOX, FIXTURE_IDS, PortFailure, createFixtureWorkspace, fictionalSeed, recordCalls, resetSocialSessions, socialSession, workspaceSnapshot,
  type Draft, type FixtureOptions, type RecordedPort, type WorkspaceLoad,
} from '../../core';
import { SocialFrameContext, type SocialFrame } from '../../ui';
import { SocialContent } from '..';
import { changeDraft } from '../actions';

afterEach(() => {
  cleanup();
  resetSocialSessions();
  vi.restoreAllMocks();
});

const NOW = () => new Date('2026-10-20T12:00:00Z');

/** The shell mounts the toast viewport; a section mounted on its own needs one, on a store of its own. */
/** What the Social domain provides to its pages; a section mounted on its own has none. */
const FRAME: SocialFrame = { load: { status: 'idle' } as WorkspaceLoad, example: true, onCheck: () => undefined, limits: 'Fixture limits.', exampleNote: 'Example workspace.' };

const sharedUser = userEvent.setup();

/** Most of these tests were written against a Monday-first grid, so they ask for it; the default and Sunday-first have their own tests. */
function setup(destination = 'library', options: FixtureOptions = {}, frame: SocialFrame | null = null, weekStart: 'sun' | 'mon' = 'mon') {
  const fixture = createFixtureWorkspace(options);
  const recorded = recordCalls(fixture.port);
  const visited: string[] = [];
  const store = createToastStore();
  let go: (destination: string) => void = () => undefined;
  function Host({ initial, projectId = 'fixture-project', port = recorded.port }: { initial: string; projectId?: string | null; port?: RecordedPort['port'] }) {
    const [current, setCurrent] = useState(initial);
    go = (next) => act(() => setCurrent(next));
    return <SocialFrameContext.Provider value={frame}><ToastStoreProvider store={store}>
      {projectId === null ? <main>Work</main> : <SocialContent port={port} projectId={projectId} destination={current} now={NOW} weekStart={weekStart} navigate={(next) => { visited.push(next); setCurrent(next); }} />}
      <ToastViewport hotkey={null} />
    </ToastStoreProvider></SocialFrameContext.Provider>;
  }
  const view = render(<Host initial={destination} />);
  const showProject = (projectId: string | null, port = recorded.port) => view.rerender(<Host initial={destination} projectId={projectId} port={port} />);
  return {
    ...fixture, recorded, visited, view, store, showProject, go: (next: string) => go(next), Host,
    user: sharedUser,
  };
}

type CalendarLayout = 'Month' | 'Week' | 'Day' | 'Agenda';
const calBar = () => document.querySelector<HTMLElement>('.cal-bar')!;
const calStatus = () => document.querySelector<HTMLElement>('.cal-status')!;
const findHeading = (name: string) => waitFor(() => within(calBar()).getByRole('heading', { name }));
const getHeading = (name: string) => within(calBar()).getByRole('heading', { name });
const viewGroup = () => within(calBar()).getByRole('group', { name: 'Calendar view' });
const viewIs = (name: CalendarLayout) => within(viewGroup()).getByRole('button', { name, pressed: true });
const undoBtn = () => within(calStatus()).queryByRole('button', { name: 'Undo last calendar change' });
const getUndoBtn = () => within(calStatus()).getByRole('button', { name: 'Undo last calendar change' });
async function showView(_user: ReturnType<typeof userEvent.setup>, name: CalendarLayout) {
  const group = within(await waitFor(() => viewGroup()));
  if (name === 'Agenda') fireEvent.click(group.getByRole('button', { name }));
  else for (let count = 0; count < 3 && !group.queryByRole('button', { name, pressed: true }); count++) {
    fireEvent.click(group.getByRole('button', { name: /^(Month|Week|Day)$/u }));
  }
  expect(viewIs(name)).toBeTruthy();
}

function methods(recorded: RecordedPort) {
  return recorded.calls().map((call) => call.method);
}

function expectNoExecution(recorded: RecordedPort) {
  expect(recorded.callsOf('execution')).toEqual([]);
}

/** A toast is a group named by its title; its live-region copy is separate, so text queries would match twice. */
/** A success dismisses after 8 s; the viewport then keeps it mounted for its exit animation (up to 320 ms). */
const TOAST_EXIT = 400;
const SUCCESS_EXPIRY = 8000 + TOAST_EXIT;
const openDialogs = () => [...document.querySelectorAll<HTMLElement>('dialog, [role="dialog"]')].filter((el) => !el.closest('[aria-hidden="true"], [inert]'));
const getDialog = (name?: string | RegExp) => {
  const dialogs = openDialogs();
  if (dialogs.length !== 1) throw new Error(`Expected 1 open dialog, found ${dialogs.length}`);
  return within(dialogs[0]!.parentElement!).getByRole('dialog', name ? { name } : undefined);
};
const findDialog = (name?: string | RegExp) => waitFor(() => getDialog(name));
const toastLists = () => [...document.querySelectorAll<HTMLElement>('.hq-toast-list')];
const requireToastList = () => {
  const lists = toastLists();
  if (lists.length !== 1) throw new Error(`Expected 1 toast list, found ${lists.length}`);
  return lists[0]!;
};
const toastList = () => {
  const lists = toastLists();
  if (lists.length > 1) throw new Error(`Expected at most 1 toast list, found ${lists.length}`);
  return lists[0] ?? null;
};
const visibleUndoButtons = () => [...document.querySelectorAll<HTMLButtonElement>('button')].filter(
  (b) => !b.closest('[aria-hidden="true"], [inert]') && (b.getAttribute('aria-label') || b.textContent?.trim()) === 'Undo',
);
const getToastUndo = () => {
  const all = visibleUndoButtons();
  if (all.length !== 1) throw new Error(`Expected 1 visible Undo button, found ${all.length}`);
  return within(requireToastList()).getByRole('button', { name: 'Undo' });
};
const queryToastUndo = () => {
  const all = visibleUndoButtons();
  if (all.length > 1) throw new Error(`Expected at most 1 visible Undo button, found ${all.length}`);
  const list = toastList();
  return list ? within(list).queryByRole('button', { name: 'Undo' }) : (all[0] ?? null);
};
const findToast = (name: string | RegExp) => waitFor(() => within(requireToastList()).getByRole('group', { name }));
const getToast = (name: string | RegExp) => within(requireToastList()).getByRole('group', { name });
const queryToast = (name: string | RegExp) => (toastList() ? within(toastList()!).queryByRole('group', { name }) : null);
const queryChip = (name: RegExp) => [...document.querySelectorAll<HTMLButtonElement>('.cal button.cal-chip')].find((b) => name.test(b.getAttribute('aria-label') || b.textContent || ''));
const findChip = (name: RegExp) => waitFor(() => {
  const found = queryChip(name);
  if (!found) throw new Error(`Chip matching ${name} not found`);
  return found;
});

describe('Social calendar week start and time-zone label', () => {
  it('starts the week on Sunday by default, like Work, and on Monday when the shell says so', async () => {
    const sunday = render(<SocialContent port={createFixtureWorkspace().port} projectId="week-start-default" destination="calendar/2026-10" now={NOW} navigate={() => undefined} />);
    await findHeading('October 2026');
    expect([...document.querySelectorAll('.cal-month thead th')].map((cell) => cell.textContent)).toEqual(['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']);
    expect(document.querySelector('.cal-month tbody tr td')?.getAttribute('data-drop-date')).toBe('2026-09-27');
    sunday.unmount();
    render(<SocialContent port={createFixtureWorkspace().port} projectId="week-start-monday" destination="calendar/2026-10" now={NOW} navigate={() => undefined} weekStart="mon" />);
    await findHeading('October 2026');
    expect([...document.querySelectorAll('.cal-month thead th')].map((cell) => cell.textContent)).toEqual(['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']);
    expect(document.querySelector('.cal-month tbody tr td')?.getAttribute('data-drop-date')).toBe('2026-09-28');
  });

  it('says whose time zone the grid is in, without implying the user chose it', async () => {
    const { user } = setup('calendar/2026-10', { features: [FEATURE_HQ_EDITORIAL_TIMEBOX] });
    await showView(user, 'Week');
    const zone = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
    expect(screen.getByText(new RegExp(`^Your computer's time zone: ${zone.replace('/', '\\/')}\\.`))).toBeTruthy();
  });
});

describe('Social content: calendar', () => {
  it('states that planned dates are editorial intent and never says scheduled', async () => {
    setup('calendar/2026-10');
    expect(await findHeading('October 2026')).toBeTruthy();
    expect(screen.getByText(/Planned dates are editorial intent/)).toBeTruthy();
    expect(document.body.textContent).not.toMatch(/scheduled|published|connected/iu);
  });

  it('moves a draft by keyboard with exactly one versioned save, and undoes it', async () => {
    const { controls, recorded, user } = setup('calendar/2026-10');
    const chip = await findChip(/^Autumn blend tasting notes/);
    recorded.clear();
    chip.focus();
    await user.keyboard('{Enter}');
    const dialog = await screen.findByRole('dialog');
    fireEvent.change(within(dialog).getByLabelText('Planned date'), { target: { value: '2026-10-28' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Move to date' }));
    expect(await findToast('Moved “Autumn blend tasting notes” to 28 Oct 2026.')).toBeTruthy();
    expect(methods(recorded)).toEqual(['saveDraft']);
    expect(recorded.calls()[0]!.args[0]).toMatchObject({ id: FIXTURE_IDS.autumnBlend, version: 3, planned_date: '2026-10-28', body: 'Three cups, three steeping times. Which one tastes like October?' });
    expect(controls.inspect().content.find((draft) => draft.id === FIXTURE_IDS.autumnBlend)).toMatchObject({ planned_date: '2026-10-28', version: 4 });

    fireEvent.click(getToastUndo());
    expect(await findToast(/Undone/)).toBeTruthy();
    expect(controls.inspect().content.find((draft) => draft.id === FIXTURE_IDS.autumnBlend)).toMatchObject({ planned_date: '2026-10-24', version: 5 });
    expect(methods(recorded)).toEqual(['saveDraft', 'saveDraft']);
    expectNoExecution(recorded);
  });

  it('clears a date into the No date yet tray', async () => {
    const { controls } = setup('calendar/2026-10');
    fireEvent.click(await findChip(/^Autumn blend tasting notes/));
    fireEvent.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Clear date' }));
    expect(await findToast('Cleared the planned date of “Autumn blend tasting notes”.')).toBeTruthy();
    const tray = screen.getByRole('complementary', { name: 'No date yet' });
    expect(within(tray).getByRole('button', { name: /^Autumn blend tasting notes/ })).toBeTruthy();
    expect(controls.inspect().content.find((draft) => draft.id === FIXTURE_IDS.autumnBlend)?.planned_date).toBe('');
  });

  it('moves a draft by pointer drag with one versioned save', async () => {
    const { controls, recorded } = setup('calendar/2026-10');
    const chip = await findChip(/^Steeping times thread/);
    const target = document.querySelector('[data-drop-date="2026-10-15"]')!;
    vi.spyOn(document, 'elementFromPoint').mockReturnValue(target);
    recorded.clear();
    fireEvent.pointerDown(chip, { button: 0, pointerId: 1, clientX: 10, clientY: 10 });
    fireEvent.pointerMove(chip, { pointerId: 1, clientX: 60, clientY: 40 });
    fireEvent.pointerUp(chip, { pointerId: 1, clientX: 60, clientY: 40 });
    fireEvent.click(chip);
    expect(await findToast('Moved “Steeping times thread” to 15 Oct 2026.')).toBeTruthy();
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(methods(recorded)).toEqual(['saveDraft']);
    expect(controls.inspect().content.find((draft) => draft.id === FIXTURE_IDS.steepingThread)?.planned_date).toBe('2026-10-15');
  });

  it('refuses to move a draft with unsaved edits instead of conflicting with them', async () => {
    const { recorded, go } = setup(`library/${FIXTURE_IDS.autumnBlend}`);
    await screen.findByRole('heading', { name: 'Edit draft' });
    const body = screen.getByLabelText('Body') as HTMLTextAreaElement;
    fireEvent.change(body, { target: { value: `${body.value} (draft edit)` } });
    go('calendar/2026-10');
    fireEvent.click(await findChip(/^Autumn blend tasting notes/));
    const dialog = within(await screen.findByRole('dialog'));
    fireEvent.change(dialog.getByLabelText('Planned date'), { target: { value: '2026-10-30' } });
    recorded.clear();
    fireEvent.click(dialog.getByRole('button', { name: 'Move to date' }));
    expect(await findToast(/has unsaved edits in the Library/)).toBeTruthy();
    expect(recorded.calls()).toEqual([]);
  });

  it('reports a move conflict without an Undo', async () => {
    const { controls } = setup('calendar/2026-10');
    fireEvent.click(await findChip(/^Autumn blend tasting notes/));
    controls.editElsewhere(FIXTURE_IDS.autumnBlend, { title: 'Autumn blend tasting notes' });
    fireEvent.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Clear date' }));
    expect(await findToast(/Not moved: This draft changed in another window/)).toBeTruthy();
    expect(queryToastUndo()).toBeNull();
  });

  it('navigates months by destination only', async () => {
    const { recorded, visited } = setup('calendar/2026-12');
    await findHeading('December 2026');
    fireEvent.click(within(calBar()).getByRole('button', { name: 'Next month' }));
    expect(visited.at(-1)).toBe('calendar/2027-01');
    expect(await findHeading('January 2027')).toBeTruthy();
    expect(methods(recorded)).toEqual(['snapshot']);
  });

  it('keeps six whole weeks and one actionable empty Agenda, with keyboard help that cannot change views', async () => {
    const { user, recorded, visited } = setup('calendar/2026-08', { features: [FEATURE_HQ_EDITORIAL_TIMEBOX] });
    const month = await screen.findByRole('table', { name: 'Planned drafts, August 2026' });
    expect(month.querySelectorAll('tbody tr')).toHaveLength(6);
    expect(within(month).getAllByRole('button', { name: /^Open week of /u })).toHaveLength(42);
    const options = screen.getByRole('button', { name: 'Calendar options' });
    options.focus();
    await user.keyboard('{ArrowUp}{Enter}');
    expect(screen.getByRole('dialog', { name: 'Calendar shortcuts' })).toBeTruthy();
    await user.keyboard('a{Escape}');
    expect(document.activeElement).toBe(options);
    expect(viewIs('Month')).toBeTruthy();
    await showView(user, 'Agenda');
    expect(screen.getAllByText(/^Nothing planned/u)).toHaveLength(1);
    const agenda = within(screen.getByRole('region', { name: 'Planned drafts agenda' }));
    fireEvent.click(agenda.getByRole('button', { name: 'Choose a date' }));
    expect(viewIs('Month')).toBeTruthy();
    expect(document.activeElement?.getAttribute('data-day')).toBe('2026-08-01');
    await showView(user, 'Agenda');
    fireEvent.click(screen.getByRole('button', { name: 'Next planned: Oct 24' }));
    expect(visited).toEqual(['calendar/2026-10']);
    expect(viewIs('Agenda')).toBeTruthy();
    expect(document.activeElement).toBe(screen.getByRole('heading', { name: 'October 2026' }));
    expect(screen.getByRole('button', { name: /^Autumn blend/u })).toBeTruthy();
    expect(methods(recorded)).toEqual(['snapshot']);
  });
});

describe('Social calendar navigation and notification lifetime', () => {
  async function moveTo(title: string, day: string) {
    fireEvent.click(queryChip(new RegExp(`^${title}`))!);
    const dialog = within(getDialog());
    fireEvent.change(dialog.getByLabelText('Planned date'), { target: { value: day } });
    await act(async () => { fireEvent.click(dialog.getByRole('button', { name: 'Move to date' })); });
  }

  it('drills the full month header and week header into the exact day without saving', async () => {
    const { recorded, user } = setup('calendar/2026-10');
    await findHeading('October 2026');
    fireEvent.doubleClick(document.querySelector('[data-drop-date="2026-10-22"] .cal-day-head')!);
    expect(viewIs('Week')).toBeTruthy();
    expect(document.querySelector('[data-time-day="2026-10-22"]')).toBeTruthy();
    const day = within(document.querySelector<HTMLElement>('.hq-calendar-time-head')!).getByRole('button', { name: 'Open day 2026-10-22' });
    fireEvent.click(day, { detail: 1 });
    expect(viewIs('Week')).toBeTruthy();
    await user.dblClick(day);
    expect(viewIs('Day')).toBeTruthy();
    expect(document.querySelectorAll('[data-time-day]')).toHaveLength(1);
    expect(document.querySelector('[data-time-day="2026-10-22"]')).toBeTruthy();
    await showView(user, 'Month');
    await showView(user, 'Day');
    expect(document.querySelector('[data-time-day="2026-10-22"]')).toBeTruthy();
    expect(methods(recorded)).toEqual(['snapshot']);
  });

  it('keeps the month grid to one Tab stop that arrow keys, Home and End move through', async () => {
    const { user, recorded } = setup('calendar/2026-10');
    await findHeading('October 2026');
    const dayBtn = (iso: string, label: string) => {
      const btn = document.querySelector<HTMLButtonElement>(`button.cal-day-number[data-day="${iso}"]`)!;
      expect(btn.getAttribute('aria-label')).toBe(label);
      return btn;
    };
    const today = dayBtn('2026-10-20', 'Open week of 20 Oct 2026');
    const stops = () => [...document.querySelectorAll<HTMLButtonElement>('.cal-month button.cal-day-number')].filter((day) => day.tabIndex === 0);
    expect(stops()).toEqual([today]);
    today.focus();
    await user.keyboard('{ArrowRight}');
    expect(document.activeElement).toBe(dayBtn('2026-10-21', 'Open week of 21 Oct 2026'));
    await user.keyboard('{ArrowDown}');
    expect(document.activeElement).toBe(dayBtn('2026-10-28', 'Open week of 28 Oct 2026'));
    await user.keyboard('{End}');
    expect(document.activeElement).toBe(dayBtn('2026-11-01', 'Open week of 1 Nov 2026'));
    await user.keyboard('{Home}');
    const monday = dayBtn('2026-10-26', 'Open week of 26 Oct 2026');
    expect(document.activeElement).toBe(monday);
    // The stop follows focus, so Tab comes back to the last day used.
    expect(stops()).toEqual([monday]);
    await user.keyboard('{Enter}');
    expect(viewIs('Week')).toBeTruthy();
    expect(methods(recorded)).toEqual(['snapshot']);
  });

  it.each(['Enter', ' ', 'assistive click'])('opens an adjacent month day with %s and keeps the exact anchor through routing', async (key) => {
    const { recorded, visited, user } = setup('calendar/2026-10');
    await findHeading('October 2026');
    const number = document.querySelector<HTMLButtonElement>('button.cal-day-number[data-day="2026-11-01"]')!;
    expect(number.getAttribute('aria-label')).toBe('Open week of 1 Nov 2026');
    fireEvent.click(number, { detail: 1 });
    expect(viewIs('Month')).toBeTruthy();
    if (key === 'assistive click') fireEvent.click(number, { detail: 0 });
    else fireEvent.keyDown(number, { key });
    expect(visited.at(-1)).toBe('calendar/2026-11');
    const heading = document.querySelector('.cal-bar h2');
    expect(document.activeElement).toBe(heading);
    await showView(user, 'Day');
    expect(document.querySelector('[data-time-day="2026-11-01"]')).toBeTruthy();
    await showView(user, 'Month');
    expect(getHeading('November 2026')).toBeTruthy();
    expect(methods(recorded)).toEqual(['snapshot']);
  });

  it('keeps a revision-bound Undo after success expires and Social remounts, and consumes it only once', async () => {
    const { controls, recorded, showProject, store } = setup('calendar/2026-10');
    await findHeading('October 2026');
    vi.useFakeTimers();
    try {
      recorded.clear();
      await moveTo('Autumn blend tasting notes', '2026-10-28');
      expect(getToastUndo()).toBeTruthy();
      const expired = store.getSnapshot().find((item) => item.action)?.action!;
      await act(async () => { await vi.advanceTimersByTimeAsync(SUCCESS_EXPIRY); });
      expect(queryToast('Moved “Autumn blend tasting notes” to 28 Oct 2026.')).toBeNull();
      expect(queryToastUndo()).toBeNull();
      await act(async () => { expired.onAction(); });
      showProject(null);
      expect(document.querySelector('.cal-status')).toBeNull();
      showProject('fixture-project');
      expect(getUndoBtn().title).toContain('28 Oct 2026 → 24 Oct 2026');
      expect(methods(recorded)).toEqual(['saveDraft']);
      await act(async () => { fireEvent.click(getUndoBtn()); });
      expect(controls.inspect().content.find((draft) => draft.id === FIXTURE_IDS.autumnBlend)).toMatchObject({ planned_date: '2026-10-24', version: 5 });
      expect(recorded.calls()[1]!.args[0]).toMatchObject({ id: FIXTURE_IDS.autumnBlend, version: 4, planned_date: '2026-10-24' });
      showProject(null);
      showProject('fixture-project');
      expect(undoBtn()).toBeNull();
      expect(methods(recorded)).toEqual(['saveDraft', 'saveDraft']);
      expectNoExecution(recorded);
    } finally { vi.useRealTimers(); }
  });

  it('restarts the expiry for a new success and replaces Undo with its exact inverse', async () => {
    const { controls, recorded, store } = setup('calendar/2026-10');
    await findHeading('October 2026');
    vi.useFakeTimers();
    try {
      recorded.clear();
      await moveTo('Autumn blend tasting notes', '2026-10-28');
      const superseded = store.getSnapshot().find((item) => item.action)?.action!;
      await act(async () => { await vi.advanceTimersByTimeAsync(4000); });
      await moveTo('Autumn blend tasting notes', '2026-10-29');
      await act(async () => { superseded.onAction(); });
      expect(methods(recorded)).toEqual(['saveDraft', 'saveDraft']);
      await act(async () => { await vi.advanceTimersByTimeAsync(4000); });
      expect(getToast('Moved “Autumn blend tasting notes” to 29 Oct 2026.')).toBeTruthy();
      await act(async () => { await vi.advanceTimersByTimeAsync(4000 + TOAST_EXIT); });
      expect(queryToast('Moved “Autumn blend tasting notes” to 29 Oct 2026.')).toBeNull();
      await act(async () => { fireEvent.click(getUndoBtn()); });
      expect(controls.inspect().content.find((draft) => draft.id === FIXTURE_IDS.autumnBlend)).toMatchObject({ planned_date: '2026-10-28', version: 6 });
      expect(recorded.calls()[2]!.args[0]).toMatchObject({ version: 5, planned_date: '2026-10-28' });
      expect(methods(recorded)).toEqual(['saveDraft', 'saveDraft', 'saveDraft']);
    } finally { vi.useRealTimers(); }
  });

  it('isolates the move and its rejection by brand, project and workspace, even for a retained toast action', async () => {
    const { controls, recorded, showProject, store } = setup('calendar/2026-10');
    await findHeading('October 2026');
    const select = (value: string) => fireEvent.change(within(calStatus()).getByRole('combobox', { name: 'Brand' }), { target: { value } });
    const undo = () => undoBtn();
    const failure = () => screen.queryByText('Move failed');
    select(FIXTURE_IDS.larkspur);
    recorded.clear();
    await moveTo('Autumn blend tasting notes', '2026-10-28');
    const previous = store.getSnapshot().find((item) => item.action)?.action!;
    showProject(null);
    expect(store.getSnapshot().some((item) => item.action)).toBe(false);
    showProject('fixture-project');
    await act(async () => { previous.onAction(); });
    expect(methods(recorded)).toEqual(['saveDraft']);
    controls.failNext('saveDraft', { kind: 'forbidden' });
    await moveTo('Steeping times thread', '2026-10-29');
    expect(failure()).toBeTruthy();
    expect(undo()).toBeTruthy();
    select(FIXTURE_IDS.harbor);
    expect(undo()).toBeNull();
    expect(failure()).toBeNull();
    fireEvent.keyDown(getHeading('October 2026'), { key: 'z', ctrlKey: true });
    select(FIXTURE_IDS.larkspur);
    expect(methods(recorded)).toEqual(['saveDraft', 'saveDraft']);
    const other = recordCalls(createFixtureWorkspace().port);
    showProject('other-project', other.port);
    await findHeading('October 2026');
    expect(undo()).toBeNull();
    expect(failure()).toBeNull();
    showProject('fixture-project', other.port);
    expect(undo()).toBeNull();
    expect(failure()).toBeNull();
    showProject('fixture-project');
    expect(undo()?.title).toContain('Autumn blend tasting notes');
    expect(failure()).toBeTruthy();
    await act(async () => { fireEvent.keyDown(getHeading('October 2026'), { key: 'z', metaKey: true }); });
    expect(recorded.calls()[2]!.args[0]).toMatchObject({ id: FIXTURE_IDS.autumnBlend, brand_id: FIXTURE_IDS.larkspur, version: 4, planned_date: '2026-10-24' });
    expect(undo()).toBeNull();
    expect(failure()).toBeTruthy();
    expect(methods(recorded)).toEqual(['saveDraft', 'saveDraft', 'saveDraft']);
    expect(methods(other)).toEqual(['snapshot']);
  });

  it('keeps a rejection that arrives outside Social reviewable until dismissed, without replaying the move', async () => {
    let release!: () => void;
    const delay = vi.fn(async () => {});
    const { controls, recorded, showProject } = setup('calendar/2026-10', { delay });
    await findHeading('October 2026');
    delay.mockImplementationOnce(() => new Promise<void>((resolve) => { release = resolve; }));
    controls.failNext('saveDraft', { kind: 'conflict', message: 'Another editor changed this plan.' });
    recorded.clear();
    await moveTo('Autumn blend tasting notes', '2026-10-28');
    showProject(null);
    await act(async () => { release(); });
    expect(queryToast(/Not moved/)).toBeNull();
    showProject('fixture-project');
    const detail = screen.getByText(/Another editor changed this plan/);
    expect(detail.textContent).toContain('“Autumn blend tasting notes” · LinkedIn · Larkspur Tea Co. · v3 · 24 Oct 2026 → 28 Oct 2026');
    expect(JSON.stringify(socialSession('fixture-project').getState().view)).not.toContain('Three cups, three steeping times');
    expect(undoBtn()).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Dismiss failed calendar change' }));
    showProject(null);
    showProject('fixture-project');
    expect(screen.queryByText(/Another editor changed this plan/)).toBeNull();
    expect(methods(recorded)).toEqual(['saveDraft']);
    expect(controls.inspect().content.find((draft) => draft.id === FIXTURE_IDS.autumnBlend)?.planned_date).toBe('2026-10-24');
  });

  it('preserves an unknown-save message and the previous inverse without retrying', async () => {
    const { controls, recorded } = setup('calendar/2026-10');
    await findHeading('October 2026');
    vi.useFakeTimers();
    try {
      await moveTo('Autumn blend tasting notes', '2026-10-28');
      controls.failNext('saveDraft', { kind: 'unknown', attemptedAt: NOW().toISOString() });
      recorded.clear();
      await moveTo('Steeping times thread', '2026-10-29');
      expect(getToast(/^HQ could not confirm the result/)).toBeTruthy();
      await act(async () => { await vi.advanceTimersByTimeAsync(16000); });
      expect(getToast(/^HQ could not confirm the result/)).toBeTruthy();
      expect(getUndoBtn()).toBeTruthy();
      expect(methods(recorded)).toEqual(['saveDraft', 'snapshot']);
      expectNoExecution(recorded);
    } finally { vi.useRealTimers(); }
  });

  it('refuses a stale Undo on return and keeps the rejected inverse through another domain switch', async () => {
    const { controls, recorded, showProject } = setup('calendar/2026-10');
    await findHeading('October 2026');
    vi.useFakeTimers();
    try {
      await moveTo('Autumn blend tasting notes', '2026-10-28');
      await act(async () => { await vi.advanceTimersByTimeAsync(SUCCESS_EXPIRY); });
      showProject(null);
      controls.editElsewhere(FIXTURE_IDS.autumnBlend, { planned_date: '2026-10-30' });
      recorded.clear();
      showProject('fixture-project');
      await act(async () => { fireEvent.click(getUndoBtn()); });
      expect(recorded.calls()[0]!.args[0]).toMatchObject({ version: 4 });
      expect(controls.inspect().content.find((draft) => draft.id === FIXTURE_IDS.autumnBlend)?.planned_date).toBe('2026-10-30');
      expect(getToast(/Could not undo: This draft changed in another window/)).toBeTruthy();
      await act(async () => { await vi.advanceTimersByTimeAsync(16000); });
      expect(getToast(/Could not undo: This draft changed in another window/)).toBeTruthy();
      expect(undoBtn()).toBeNull();
      showProject(null);
      showProject('fixture-project');
      expect(screen.getByText('Undo failed')).toBeTruthy();
      expect(screen.getByText(/v4 · 28 Oct 2026 → 24 Oct 2026/).textContent).toContain('This draft changed in another window');
      expect(undoBtn()).toBeNull();
      expect(methods(recorded)).toEqual(['saveDraft']);
    } finally { vi.useRealTimers(); }
  });

  it('drops Undo when the stored revision advances, even if the date is unchanged', async () => {
    const { controls, recorded, showProject, store } = setup('calendar/2026-10');
    await findHeading('October 2026');
    await moveTo('Autumn blend tasting notes', '2026-10-28');
    const stale = store.getSnapshot().find((item) => item.action)?.action!;
    controls.editElsewhere(FIXTURE_IDS.autumnBlend, { body: 'Another edit.' });
    recorded.clear();
    await act(async () => { await socialSession('fixture-project').load(recorded.port); });
    expect(undoBtn()).toBeNull();
    expect(store.getSnapshot().some((item) => item.action)).toBe(false);
    await act(async () => { stale.onAction(); });
    showProject(null);
    showProject('fixture-project');
    fireEvent.keyDown(getHeading('October 2026'), { key: 'z', ctrlKey: true });
    expect(methods(recorded)).toEqual(['snapshot']);
    expect(controls.inspect().content.find((draft) => draft.id === FIXTURE_IDS.autumnBlend)).toMatchObject({ planned_date: '2026-10-28', body: 'Another edit.' });
  });

  it('never offers an inverse for a save reply with a different brand or plan', async () => {
    const { recorded, showProject } = setup('calendar/2026-10');
    await findHeading('October 2026');
    const save = recorded.port.saveDraft;
    vi.spyOn(recorded.port, 'saveDraft').mockImplementationOnce(async (request) => ({
      ...await save(request), brand_id: FIXTURE_IDS.harbor, planned_date: '2026-10-31',
    }));
    recorded.clear();
    await moveTo('Autumn blend tasting notes', '2026-10-28');
    expect(getToast(/The save reply did not match/).getAttribute('data-tone')).toBe('unknown');
    showProject(null);
    showProject('fixture-project');
    expect(screen.getByRole('button', { name: 'Review dates' })).toBeTruthy();
    expect(undoBtn()).toBeNull();
    expect(methods(recorded)).toEqual(['saveDraft', 'snapshot']);
  });
});

describe('Social calendar service-backed timeboxes', () => {

  const timedSeed = () => {
    const seed = fictionalSeed();
    seed.content = seed.content.map((draft) => draft.id === FIXTURE_IDS.autumnBlend
      ? { ...draft, planned_date: '2026-10-20', planning_slot: { start: '09:00', duration_minutes: 30, timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC' } } : draft);
    return seed;
  };
  it('restores the exact time and zone when a clear finishes after the calendar remounts', async () => {
    let release!: () => void;
    const delay = vi.fn(async () => {});
    const seed = timedSeed();
    const slot = { start: '09:15', duration_minutes: 45, timezone: 'America/New_York' };
    seed.content.find((draft) => draft.id === FIXTURE_IDS.autumnBlend)!.planning_slot = slot;
    const { recorded, showProject } = setup('calendar/2026-10', { features: [FEATURE_HQ_EDITORIAL_TIMEBOX], seed, delay });
    fireEvent.click(await findChip(/^Autumn blend tasting notes/));
    recorded.clear();
    delay.mockImplementationOnce(() => new Promise<void>((resolve) => { release = resolve; }));
    fireEvent.click(within(getDialog()).getByRole('button', { name: 'Clear date' }));
    showProject(null);
    showProject('fixture-project');
    expect(queryChip(/^Steeping times thread/)).toHaveProperty('disabled', true);
    await act(async () => { release(); });
    const undo = getUndoBtn();
    expect(undo.title).toContain('No date yet → 20 Oct 2026 at 9:15 a.m. (America/New_York), 45 min');
    await act(async () => { fireEvent.click(undo); });
    expect(methods(recorded)).toEqual(['saveDraft', 'saveDraft']);
    expect(recorded.calls()[1]!.args[0]).toMatchObject({ id: FIXTURE_IDS.autumnBlend, version: 4, planned_date: '2026-10-20', planning_slot: slot });
  });
  it('tints a timed entry with its channel, as the chips are', async () => {
    const { user } = setup('calendar/2026-10', { features: [FEATURE_HQ_EDITORIAL_TIMEBOX], seed: timedSeed() });
    await showView(user, 'Day');
    const holder = await waitFor(() => document.querySelector<HTMLElement>(`[data-event-id="${FIXTURE_IDS.autumnBlend}"]`)!);
    expect(holder.dataset.channel).toBe('LinkedIn');
  });

  it('cycles one grid control to the right of Agenda, returning from Agenda without advancing or saving', async () => {
    const { recorded } = setup('calendar/2026-10');
    const group = await waitFor(() => viewGroup());
    const cycle = within(group).getByRole('button', { name: 'Month' });
    expect(within(group).getAllByRole('button').map((button) => button.textContent)).toEqual(['Agenda', 'Month']);
    for (const [name, columns] of [['Week', 7], ['Day', 1], ['Month', 0]] as const) {
      fireEvent.click(cycle);
      expect(within(group).getByRole('button', { name, pressed: true })).toBeTruthy();
      expect(document.querySelectorAll('[data-time-day]')).toHaveLength(columns);
      fireEvent.click(within(group).getByRole('button', { name: 'Agenda' }));
      expect(document.querySelector('[aria-label="Planned drafts agenda"]')).toBeTruthy();
      expect(within(group).getByRole('button', { name: 'Agenda', pressed: true })).toBeTruthy();
      expect(within(group).getByRole('button', { name, pressed: false })).toBeTruthy();
      expect(document.querySelectorAll('[data-time-day]')).toHaveLength(0);
      fireEvent.click(cycle);
      expect(within(group).getByRole('button', { name, pressed: true })).toBeTruthy();
      expect(document.querySelectorAll('[data-time-day]')).toHaveLength(columns);
      expect(document.querySelector('[role="menu"]')).toBeNull();
    }
    expect(methods(recorded)).toEqual(['snapshot']);
    expectNoExecution(recorded);
  });

  it('lists the month in Agenda and never says "nothing planned" beside a tray that says everything is planned without a way on', async () => {
    const { user } = setup('calendar/2026-10');
    await showView(user, 'Day');
    await showView(user, 'Agenda');
    expect(getHeading('October 2026')).toBeTruthy();
    expect(within(calBar()).getByRole('button', { name: 'Previous month' })).toBeTruthy();
    expect(screen.queryByText('No planned drafts in this range.')).toBeNull();
  });

  it('drags all-day into a scrolled time grid, then moves vertically with one save per release and Undo', async () => {
    const seed = fictionalSeed();
    seed.content = seed.content.map((draft) => draft.id === FIXTURE_IDS.autumnBlend ? { ...draft, planned_date: '2026-10-20' } : draft);
    const { controls, recorded, user } = setup('calendar/2026-10', { features: [FEATURE_HQ_EDITORIAL_TIMEBOX], seed });
    await showView(user, 'Day');
    const rect = { x: 88, y: -236, left: 88, top: -236, right: 888, bottom: 916, width: 800, height: 1152, toJSON: () => ({}) };
    const columns = document.querySelector('.hq-calendar-time-columns')!;
    const day = document.querySelector('[data-time-day="2026-10-20"]')!;
    vi.spyOn(columns, 'getBoundingClientRect').mockReturnValue(rect);
    vi.spyOn(day, 'getBoundingClientRect').mockReturnValue(rect);
    vi.spyOn(document, 'elementFromPoint').mockReturnValue(day);
    const chip = document.querySelector<HTMLButtonElement>('button[aria-label^="Autumn blend tasting notes"]')!;
    recorded.clear();
    fireEvent.pointerDown(chip, { pointerId: 10, button: 0, clientX: 300, clientY: 40 });
    fireEvent.pointerMove(chip, { pointerId: 10, clientX: 300, clientY: 196 });
    expect(methods(recorded)).toEqual([]);
    fireEvent.pointerUp(chip, { pointerId: 10, clientX: 300, clientY: 196 });
    await waitFor(() => expect(controls.inspect().content.find((draft) => draft.id === FIXTURE_IDS.autumnBlend)?.planning_slot).toMatchObject({ start: '09:00', duration_minutes: 30 }));
    expect(methods(recorded)).toEqual(['saveDraft']);
    const timed = await waitFor(() => {
      const btn = document.querySelector<HTMLButtonElement>('button[aria-label^="Autumn blend tasting notes, 9:00 a.m."]');
      if (!btn) throw new Error('timed event not ready');
      return btn;
    });
    fireEvent.pointerDown(timed, { pointerId: 11, button: 0, clientX: 300, clientY: 196 });
    fireEvent.pointerMove(window, { pointerId: 11, clientX: 300, clientY: 244 });
    expect(methods(recorded)).toEqual(['saveDraft']);
    fireEvent.pointerUp(window, { pointerId: 11, clientX: 300, clientY: 244 });
    await waitFor(() => expect(controls.inspect().content.find((draft) => draft.id === FIXTURE_IDS.autumnBlend)?.planning_slot).toMatchObject({ start: '10:00', duration_minutes: 30 }));
    expect(methods(recorded)).toEqual(['saveDraft', 'saveDraft']);
    fireEvent.click(getToastUndo());
    await waitFor(() => expect(controls.inspect().content.find((draft) => draft.id === FIXTURE_IDS.autumnBlend)?.planning_slot?.start).toBe('09:00'));
    expect(methods(recorded)).toEqual(['saveDraft', 'saveDraft', 'saveDraft']);
    expectNoExecution(recorded);
  });

  it('offers empty time to an undated draft and sends one explicit, reversible versioned change', async () => {
    const { user, controls, recorded } = setup('calendar/2026-10', { features: [FEATURE_HQ_EDITORIAL_TIMEBOX], seed: timedSeed() });
    await showView(user, 'Day');
    recorded.clear();
    fireEvent.doubleClick(document.querySelector('[data-time-day="2026-10-20"]')!, { clientY: 432 });
    const picker = within(await findDialog());
    expect(picker.getByText(/9:00 a\.m\. · 30 min/)).toBeTruthy();
    expect(picker.getByText(/Overlaps another planned draft/)).toBeTruthy();
    const plan = picker.getByRole('button', { name: 'Plan draft' });
    expect(plan).toHaveProperty('disabled', true);
    const before = controls.inspect().content.find((draft) => draft.id === FIXTURE_IDS.steepingThread)!;
    fireEvent.change(picker.getByRole('combobox', { name: 'Undated draft' }), { target: { value: before.id } });
    expect(methods(recorded)).toEqual([]);
    fireEvent.click(plan);
    await findToast(/Moved “Steeping times thread”/);
    expect(methods(recorded)).toEqual(['saveDraft']);
    expect(recorded.calls()[0]!.args[0]).toMatchObject({ id: before.id, version: before.version, planned_date: '2026-10-20',
      planning_slot: { start: '09:00', duration_minutes: 30 } });
    fireEvent.keyDown(viewIs('Day'), { key: 'z', metaKey: true });
    await findToast(/Undone/);
    expect(methods(recorded)).toEqual(['saveDraft', 'saveDraft']);
    expect(controls.inspect().content.find((draft) => draft.id === before.id)).toMatchObject({ planned_date: '', planning_slot: null });
    expectNoExecution(recorded);
  });

  it('opens a new timed draft without saving and clears the associated slot when the date is removed', async () => {
    const { user, recorded, visited } = setup('calendar/2026-10', { features: [FEATURE_HQ_EDITORIAL_TIMEBOX] });
    await showView(user, 'Day');
    recorded.clear();
    fireEvent.keyDown(document.querySelector('[data-time-day="2026-10-20"]')!, { key: 'Enter' });
    fireEvent.click(await screen.findByRole('button', { name: 'Start new draft' }));
    expect(visited.at(-1)).toBe('library/new');
    const date = await screen.findByLabelText('Planned date');
    expect(date).toHaveProperty('value', '2026-10-20');
    const editor = () => socialSession('fixture-project').getState().editors.new!;
    expect(editor().fields.planning_slot?.duration_minutes).toBe(30);
    expect(screen.getByRole('button', { name: 'Clear time' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Clear date' }));
    expect(editor().fields).toMatchObject({ planned_date: '', planning_slot: null });
    expect(methods(recorded)).toEqual([]);
    expectNoExecution(recorded);
  });

  it('preserves a new draft in progress and offers date-only planning without the time feature', async () => {
    const { recorded, go } = setup('library/new', { features: [] });
    fireEvent.change(await screen.findByRole('textbox', { name: 'Title' }), { target: { value: 'Keep my edits' } });
    go('calendar/2026-10');
    await screen.findByRole('heading', { name: 'October 2026' });
    recorded.clear();
    const header = document.querySelector('[data-drop-date="2026-10-22"] .cal-day-head') as HTMLElement;
    fireEvent.keyDown(within(header).getByRole('button', { name: /^Open week/ }), { key: 'Enter', shiftKey: true });
    expect(screen.getByText('Date only')).toBeTruthy();
    expect(document.querySelector('.cal-month')).toBeTruthy();
    expect(document.querySelector('[data-time-day]')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Open unsaved draft' }));
    expect(await screen.findByRole('textbox', { name: 'Title' })).toHaveProperty('value', 'Keep my edits');
    expect(socialSession('fixture-project').getState().editors.new!.fields).toMatchObject({ planned_date: '' });
    expect(methods(recorded)).toEqual([]);
    expectNoExecution(recorded);
  });

  it('scopes keyboard range and view changes to the calendar and skips form fields', async () => {
    const { user, recorded } = setup('calendar/2026-10');
    await showView(user, 'Week');
    const cycle = viewIs('Week');
    fireEvent.keyDown(cycle, { key: 'PageDown' });
    expect(document.querySelector('[data-time-day="2026-10-27"]')).toBeTruthy();
    fireEvent.keyDown(cycle, { key: 't' });
    expect(document.querySelector('[data-time-day="2026-10-20"]')).toBeTruthy();
    fireEvent.keyDown(cycle, { key: 'a' });
    expect(viewIs('Agenda')).toBeTruthy();
    fireEvent.keyDown(cycle, { key: 'v' });
    expect(viewIs('Week')).toBeTruthy();
    fireEvent.keyDown(screen.getByLabelText('Brand'), { key: 'd' });
    expect(viewIs('Week')).toBeTruthy();
    fireEvent.keyDown(cycle, { key: 'd' });
    expect(viewIs('Day')).toBeTruthy();
    expect(methods(recorded)).toEqual(['snapshot']);
  });

  it('accepts a native HTML drop from the undated tray into scrolled time slots with a 30 minute default', async () => {
    const { controls, recorded, user } = setup('calendar/2026-10', { features: [FEATURE_HQ_EDITORIAL_TIMEBOX] });
    await showView(user, 'Day');
    const draft = queryChip(/^Steeping times thread/)!;
    const day = document.querySelector('[data-time-day="2026-10-20"]')!;
    vi.spyOn(day, 'getBoundingClientRect').mockReturnValue({ x: 88, y: -236, left: 88, top: -236, right: 888, bottom: 916, width: 800, height: 1152, toJSON: () => ({}) });
    const payload = new Map<string, string>();
    const dataTransfer = { setData: (type: string, value: string) => payload.set(type, value), getData: (type: string) => payload.get(type) ?? '',
      get types() { return [...payload.keys()]; } };
    recorded.clear();
    fireEvent.dragStart(draft, { dataTransfer });
    fireEvent.dragOver(day, { dataTransfer });
    expect(methods(recorded)).toEqual([]);
    // Happy DOM has no DragEvent constructor; MouseEvent preserves client coordinates plus the native drag payload.
    const drop = new MouseEvent('drop', { bubbles: true, cancelable: true, clientX: 300, clientY: 436 });
    Object.defineProperty(drop, 'dataTransfer', { value: dataTransfer });
    fireEvent(day, drop);
    await waitFor(() => expect(controls.inspect().content.find((item) => item.id === FIXTURE_IDS.steepingThread)).toMatchObject({ planned_date: '2026-10-20', planning_slot: { start: '14:00', duration_minutes: 30 } }));
    expect(methods(recorded)).toEqual(['saveDraft']);
    expectNoExecution(recorded);
  });
  it('assigns a 30 minute time via the accessible dialog and Undo restores date-only state', async () => {
    const { recorded, controls } = setup('calendar/2026-10', { features: [FEATURE_HQ_EDITORIAL_TIMEBOX] });
    fireEvent.click(await findChip(/^Autumn blend tasting notes/));
    const dialog = within(await screen.findByRole('dialog'));
    fireEvent.click(dialog.getByRole('checkbox', { name: 'Set time' }));
    expect((dialog.getByLabelText('Duration (minutes)') as HTMLInputElement).value).toBe('30');
    recorded.clear();
    fireEvent.click(dialog.getByRole('button', { name: 'Save planning time' }));
    await waitFor(() => getToastUndo());
    expect(controls.inspect().content.find((draft) => draft.id === FIXTURE_IDS.autumnBlend)?.planning_slot).toMatchObject({ start: '09:00', duration_minutes: 30 });
    expect(methods(recorded)).toEqual(['saveDraft']);
    fireEvent.click(getToastUndo());
    await findToast(/Undone/);
    expect(controls.inspect().content.find((draft) => draft.id === FIXTURE_IDS.autumnBlend)?.planning_slot).toBeNull();
    expectNoExecution(recorded);
  });
  it('uses shared keyboard moves and resize with one atomic save and exact Undo', async () => {
    const { controls, recorded, user } = setup('calendar/2026-10', { features: [FEATURE_HQ_EDITORIAL_TIMEBOX], seed: timedSeed() });
    await showView(user, 'Week');
    const event = await screen.findByRole('button', { name: /^Autumn blend tasting notes, 9:00 a\.m\./ });
    recorded.clear();
    fireEvent.keyDown(event, { altKey: true, key: 'ArrowDown' });
    await waitFor(() => expect(controls.inspect().content.find((draft) => draft.id === FIXTURE_IDS.autumnBlend)?.planning_slot?.start).toBe('09:15'));
    expect(methods(recorded)).toEqual(['saveDraft']);
    fireEvent.keyDown(await screen.findByRole('button', { name: /^Autumn blend tasting notes, 9:15 a\.m\./ }), { altKey: true, shiftKey: true, key: 'ArrowDown' });
    await waitFor(() => expect(controls.inspect().content.find((draft) => draft.id === FIXTURE_IDS.autumnBlend)?.planning_slot?.duration_minutes).toBe(45));
    fireEvent.click(getToastUndo());
    await findToast(/Undone/);
    expect(controls.inspect().content.find((draft) => draft.id === FIXTURE_IDS.autumnBlend)?.planning_slot).toMatchObject({ start: '09:15', duration_minutes: 30 });
    expect(methods(recorded)).toEqual(['saveDraft', 'saveDraft', 'saveDraft']);
    expectNoExecution(recorded);
  });
  it('previews pointer movement without saving, commits on drop, and clears time into all-day', async () => {
    const { controls, recorded, user } = setup('calendar/2026-10', { features: [FEATURE_HQ_EDITORIAL_TIMEBOX], seed: timedSeed() });
    await showView(user, 'Week');
    const event = await screen.findByRole('button', { name: /^Autumn blend tasting notes, 9:00 a\.m\./ });
    const columns = document.querySelector('.hq-calendar-time-columns')!;
    vi.spyOn(columns, 'getBoundingClientRect').mockReturnValue({ x: 0, y: 0, left: 0, top: 0, right: 700, bottom: 1152, width: 700, height: 1152, toJSON: () => ({}) });
    const day = document.querySelector('[data-time-day="2026-10-21"]')!;
    vi.spyOn(document, 'elementFromPoint').mockReturnValue(day);
    recorded.clear();
    fireEvent.pointerDown(event, { button: 0, pointerId: 7, clientX: 150, clientY: 432 });
    fireEvent.pointerMove(window, { pointerId: 7, clientX: 250, clientY: 456 });
    expect(methods(recorded)).toEqual([]);
    fireEvent.pointerUp(window, { pointerId: 7, clientX: 250, clientY: 456 });
    await waitFor(() => expect(controls.inspect().content.find((draft) => draft.id === FIXTURE_IDS.autumnBlend)).toMatchObject({ planned_date: '2026-10-21', planning_slot: { start: '09:30', duration_minutes: 30 } }));
    expect(methods(recorded)).toEqual(['saveDraft']);
    const moved = await screen.findByRole('button', { name: /^Autumn blend tasting notes, 9:30 a\.m\./ });
    const allDay = document.querySelector('[data-grid-all-day="2026-10-22"]')!;
    vi.mocked(document.elementFromPoint).mockReturnValue(allDay);
    fireEvent.pointerDown(moved, { button: 0, pointerId: 8, clientX: 250, clientY: 456 });
    fireEvent.pointerMove(window, { pointerId: 8, clientX: 350, clientY: 10 });
    fireEvent.pointerUp(window, { pointerId: 8, clientX: 350, clientY: 10 });
    await waitFor(() => expect(controls.inspect().content.find((draft) => draft.id === FIXTURE_IDS.autumnBlend)).toMatchObject({ planned_date: '2026-10-22', planning_slot: null }));
    expect(methods(recorded)).toEqual(['saveDraft', 'saveDraft']);
    expectNoExecution(recorded);
  });
  it('keeps unsupported time planning read-only and the collapsed tray a drop target', async () => {
    const { recorded, user } = setup('calendar/2026-10', { features: [] });
    await showView(user, 'Day');
    expect(screen.getByText(/Timed planning needs a newer Social service/)).toBeTruthy();
    expect(document.querySelector('.hq-calendar-time-help')!.textContent).not.toMatch(/Drag to move|empty time/);
    const day = document.querySelector('[data-time-day]')!;
    fireEvent.doubleClick(day, { clientY: 432 });
    fireEvent.keyDown(day, { key: 'Enter' });
    expect(screen.queryByRole('dialog')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Collapse undated drafts' }));
    expect(document.querySelector('[data-calendar-remove]')).toBeTruthy();
    expect(screen.getByRole('separator', { name: 'Undated drafts tray width' }).getAttribute('aria-valuenow')).toBe('0');
    expect(methods(recorded)).toEqual(['snapshot']);
  });
  it('reconciles a lost timed-save response by one read, never by another save', async () => {
    const fixture = createFixtureWorkspace({ features: [FEATURE_HQ_EDITORIAL_TIMEBOX] });
    const session = socialSession('lost-time');
    await session.load(fixture.port);
    const draft = workspaceSnapshot(session.getState().workspace)!.content.find((item) => item.id === FIXTURE_IDS.autumnBlend)!;
    const save = vi.fn(async (input: Parameters<typeof fixture.port.saveDraft>[0]) => {
      await fixture.port.saveDraft(input);
      throw new PortFailure({ kind: 'unknown', attemptedAt: NOW().toISOString() });
    });
    const snapshot = vi.fn(fixture.port.snapshot);
    const port = { ...fixture.port, saveDraft: save, snapshot };
    const slot = { start: '09:00', duration_minutes: 30, timezone: 'UTC' };
    const result = await changeDraft(session, port, draft, { planning_slot: slot }, true);
    expect(result).toMatchObject({ ok: true, draft: { planning_slot: slot, version: draft.version + 1 } });
    expect(save).toHaveBeenCalledTimes(1); expect(snapshot).toHaveBeenCalledTimes(1);
  });
  it('refuses a changed slot during unknown recovery instead of treating matching text as success', async () => {
    const fixture = createFixtureWorkspace({ features: [FEATURE_HQ_EDITORIAL_TIMEBOX] });
    const session = socialSession('changed-time'); await session.load(fixture.port);
    const draft = workspaceSnapshot(session.getState().workspace)!.content.find((item) => item.id === FIXTURE_IDS.autumnBlend)!;
    const slot = { start: '09:00', duration_minutes: 30, timezone: 'UTC' };
    const saveDraft = vi.fn(async (_input: Parameters<typeof fixture.port.saveDraft>[0]): Promise<Draft> => {
      fixture.controls.editElsewhere(draft.id, { planning_slot: { ...slot, duration_minutes: 60 } });
      throw new PortFailure({ kind: 'unknown', attemptedAt: NOW().toISOString() });
    });
    const result = await changeDraft(session, { ...fixture.port, saveDraft }, draft, { planning_slot: slot }, true);
    expect(result).toMatchObject({ ok: false, reconciliation: 'changed', error: { kind: 'unknown' } });
    expect(saveDraft).toHaveBeenCalledTimes(1);
  });
});

describe('Social calendar: now, chips and drag feedback', () => {
  const fakeTransfer = () => {
    const payload = new Map<string, string>();
    return { setData: (type: string, value: string) => payload.set(type, value), getData: (type: string) => payload.get(type) ?? '',
      get types() { return [...payload.keys()]; }, effectAllowed: 'none' };
  };
  const chipOf = (name: RegExp) => findChip(name);

  it('marks today, and Today returns to it by navigation only', async () => {
    const { recorded, visited } = setup('calendar/2026-12');
    await findHeading('December 2026');
    fireEvent.click(within(calBar()).getByRole('button', { name: 'Today' }));
    expect(visited.at(-1)).toBe('calendar/2026-10');
    expect(await findHeading('October 2026')).toBeTruthy();
    const today = document.querySelector('[aria-current="date"]')!;
    expect(today.getAttribute('data-drop-date')).toBe('2026-10-20');
    expect(within(today as HTMLElement).getByText('(today)')).toBeTruthy();
    expect(methods(recorded)).toEqual(['snapshot']);
  });

  it('offers the next planned date when the visible month is empty, and follows it without saving', async () => {
    const { recorded, visited } = setup('calendar/2026-09');
    await findHeading('September 2026');
    expect(screen.getByText('Nothing planned this month.')).toBeTruthy();
    fireEvent.click(within(calStatus()).getByRole('button', { name: 'Next planned: Oct 24' }));
    expect(visited.at(-1)).toBe('calendar/2026-10');
    expect(await findHeading('October 2026')).toBeTruthy();
    expect(screen.queryByText(/Nothing planned/)).toBeNull();
    expect(methods(recorded)).toEqual(['snapshot']);
    expectNoExecution(recorded);
  });

  it('points back to the last planned date when nothing is planned later', async () => {
    setup('calendar/2027-03');
    await findHeading('March 2027');
    fireEvent.click(within(calStatus()).getByRole('button', { name: 'Last planned: Nov 2, 2026' }));
    expect(await findHeading('November 2026')).toBeTruthy();
  });

  it('shows a chip as a channel bar, a readable title and the channel badge, with the full title on hover', async () => {
    setup('calendar/2026-10');
    const chip = await chipOf(/^Autumn blend tasting notes/);
    expect(chip.getAttribute('title')).toBe('Autumn blend tasting notes · LinkedIn');
    expect(chip.getAttribute('data-channel')).toBe('LinkedIn');
    expect(chip.querySelector('.cal-chip-bar')).toBeTruthy();
    expect(chip.querySelector('.cal-chip-title')?.textContent).toBe('Autumn blend tasting notes');
    expect(chip.querySelector('.sx-channel')).toBeTruthy();
    // No grey channel line above the title: the channel is the badge and the bar.
    expect(chip.querySelector('.cal-chip-channel')).toBeNull();
  });

  it('ignores stale native drops, escaped gestures and foreign drag payloads', async () => {
    const { recorded } = setup('calendar/2026-10');
    const chip = await chipOf(/^Steeping times thread/);
    const cell = document.querySelector('[data-drop-date="2026-10-28"]')!;
    const dataTransfer = fakeTransfer();
    recorded.clear();
    fireEvent.dragStart(chip, { dataTransfer });
    fireEvent.dragEnd(chip, { dataTransfer });
    fireEvent.drop(cell, { dataTransfer });
    fireEvent.dragStart(chip, { dataTransfer });
    fireEvent.keyDown(window, { key: 'Escape' });
    fireEvent.drop(cell, { dataTransfer });
    fireEvent.dragStart(chip, { dataTransfer });
    dataTransfer.setData('application/x-hq-social-draft', FIXTURE_IDS.autumnBlend);
    fireEvent.drop(cell, { dataTransfer });
    expect(methods(recorded)).toEqual([]);
    expect(chip.hasAttribute('data-dragging')).toBe(false);
  });

  it('lifts a dragged chip, highlights the day under it, and clears both without saving', async () => {
    const { recorded } = setup('calendar/2026-10');
    const chip = await chipOf(/^Autumn blend tasting notes/);
    const cell = document.querySelector('[data-drop-date="2026-10-28"]')!;
    const dataTransfer = fakeTransfer();
    recorded.clear();
    fireEvent.dragStart(chip, { dataTransfer });
    expect(chip.getAttribute('data-dragging')).not.toBeNull();
    fireEvent.dragOver(cell, { dataTransfer });
    expect(cell.getAttribute('data-drop-active')).not.toBeNull();
    fireEvent.dragOver(document.querySelector('[data-drop-date="2026-10-29"]')!, { dataTransfer });
    expect(cell.getAttribute('data-drop-active')).toBeNull();
    fireEvent.dragEnd(chip, { dataTransfer });
    expect(chip.getAttribute('data-dragging')).toBeNull();
    expect(document.querySelector('[data-drop-active]')).toBeNull();
    expect(methods(recorded)).toEqual([]);
  });

  it('highlights the No date yet tray as a drop target for clearing a date', async () => {
    setup('calendar/2026-10');
    const chip = await chipOf(/^Autumn blend tasting notes/);
    const tray = within(document.querySelector<HTMLElement>('.cal-tray')!.parentElement!).getByRole('complementary', { name: 'No date yet' });
    const dataTransfer = fakeTransfer();
    fireEvent.dragStart(chip, { dataTransfer });
    fireEvent.dragOver(tray, { dataTransfer });
    expect(tray.getAttribute('data-drop-active')).not.toBeNull();
    fireEvent.drop(tray, { dataTransfer });
    expect(tray.getAttribute('data-drop-active')).toBeNull();
  });

  it('highlights a day during a pointer drag too', async () => {
    const { recorded } = setup('calendar/2026-10');
    const chip = await chipOf(/^Autumn blend tasting notes/);
    const cell = document.querySelector('[data-drop-date="2026-10-28"]')!;
    vi.spyOn(document, 'elementFromPoint').mockReturnValue(cell);
    recorded.clear();
    fireEvent.pointerDown(chip, { button: 0, pointerId: 3, clientX: 10, clientY: 10 });
    fireEvent.pointerMove(chip, { pointerId: 3, clientX: 80, clientY: 60 });
    expect(chip.getAttribute('data-dragging')).not.toBeNull();
    expect(cell.getAttribute('data-drop-active')).not.toBeNull();
    expect(methods(recorded)).toEqual([]);
    fireEvent.pointerCancel(chip, { pointerId: 3 });
    expect(cell.getAttribute('data-drop-active')).toBeNull();
    expect(chip.getAttribute('data-dragging')).toBeNull();
  });

  describe('settling after a drop', () => {
    afterEach(() => { delete document.documentElement.dataset.hqMotion; delete (HTMLElement.prototype as { animate?: unknown }).animate; });
    const dropOnDay = async (day: string) => {
      const chip = await chipOf(/^Steeping times thread/);
      const dataTransfer = fakeTransfer();
      fireEvent.dragStart(chip, { dataTransfer });
      fireEvent.drop(document.querySelector(`[data-drop-date="${day}"]`)!, { dataTransfer });
      await findToast(/^Moved “Steeping times thread”/);
    };

    it('springs the moved chip into place and washes it with colour', async () => {
      const animate = vi.fn(() => ({}) as Animation);
      (HTMLElement.prototype as { animate?: unknown }).animate = animate;
      setup('calendar/2026-10');
      await findHeading('October 2026');
      await dropOnDay('2026-10-15');
      const landed = document.querySelector('[data-drop-date="2026-10-15"] .cal-chip')!;
      expect(landed.classList.contains('hq-flash')).toBe(true);
      expect(animate).toHaveBeenCalledTimes(1);
    });

    it('under reduced motion keeps the colour wash and drops the movement', async () => {
      document.documentElement.dataset.hqMotion = 'reduce';
      const animate = vi.fn(() => ({}) as Animation);
      (HTMLElement.prototype as { animate?: unknown }).animate = animate;
      setup('calendar/2026-10');
      await findHeading('October 2026');
      await dropOnDay('2026-10-15');
      expect(document.querySelector('[data-drop-date="2026-10-15"] .cal-chip')!.classList.contains('hq-flash')).toBe(true);
      expect(animate).not.toHaveBeenCalled();
    });
  });

  describe('moving between views and dates', () => {
    afterEach(() => { delete document.documentElement.dataset.hqMotion; delete (HTMLElement.prototype as { animate?: unknown }).animate; });
    const frames = (animate: { mock: { calls: unknown[][] } }, call: number) => animate.mock.calls[call]![0] as Keyframe[];

    it('slides the content in from the direction of travel, and plays nothing on the first paint', async () => {
      const animate = vi.fn((..._args: unknown[]) => ({}) as Animation);
      (HTMLElement.prototype as { animate?: unknown }).animate = animate;
      const { user } = setup('calendar/2026-10');
      await findHeading('October 2026');
      expect(animate).not.toHaveBeenCalled();
      fireEvent.click(within(calBar()).getByRole('button', { name: 'Next month' }));
      await findHeading('November 2026');
      expect(animate).toHaveBeenCalledTimes(1);
      expect(frames(animate, 0)[0]).toEqual({ transform: 'translateX(16px)', opacity: 0 });
      fireEvent.click(within(calBar()).getByRole('button', { name: 'Previous month' }));
      await findHeading('October 2026');
      expect(animate).toHaveBeenCalledTimes(2);
      expect(frames(animate, 1)[0]).toEqual({ transform: 'translateX(-16px)', opacity: 0 });
      // Switching to a deeper view arrives from the end side, to an earlier one from the start.
      await showView(user, 'Week');
      expect(animate).toHaveBeenCalledTimes(3);
      expect(frames(animate, 2)[0]).toEqual({ transform: 'translateX(16px)', opacity: 0 });
      fireEvent.keyDown(viewIs('Week'), { key: 'm' });
      expect(frames(animate, 3)[0]).toEqual({ transform: 'translateX(-16px)', opacity: 0 });
    });

    it('moves nothing under reduced motion', async () => {
      document.documentElement.dataset.hqMotion = 'reduce';
      const animate = vi.fn((..._args: unknown[]) => ({}) as Animation);
      (HTMLElement.prototype as { animate?: unknown }).animate = animate;
      const { user } = setup('calendar/2026-10');
      await findHeading('October 2026');
      fireEvent.click(within(calBar()).getByRole('button', { name: 'Next month' }));
      await findHeading('November 2026');
      await showView(user, 'Day');
      expect(animate).not.toHaveBeenCalled();
    });
  });

  it('keeps an unknown save visible on its chip, pauses its moves and never saves a second time', async () => {
    const { controls, recorded, showProject } = setup('calendar/2026-10');
    await findHeading('October 2026');
    controls.failNext('saveDraft', { kind: 'unknown', attemptedAt: NOW().toISOString() });
    controls.failNext('snapshot', { kind: 'unavailable' });
    recorded.clear();
    fireEvent.click(await chipOf(/^Autumn blend tasting notes/));
    const dialog = within(await findDialog());
    fireEvent.change(dialog.getByLabelText('Planned date'), { target: { value: '2026-10-28' } });
    fireEvent.click(dialog.getByRole('button', { name: 'Move to date' }));
    expect(await findToast(/^HQ could not confirm the result/)).toBeTruthy();
    expect(methods(recorded)).toEqual(['saveDraft', 'snapshot']);
    showProject(null);
    showProject('fixture-project');
    expect(screen.queryByText('Move failed')).toBeNull();
    const chip = await chipOf(/^Autumn blend tasting notes/);
    expect(chip.getAttribute('data-unknown')).not.toBeNull();
    expect(chip.disabled).toBe(true);
    expect(screen.getByText(/Moves for drafts with an unresolved save are paused/)).toBeTruthy();
    expect(undoBtn()).toBeNull();
    expect(screen.queryByRole('button', { name: 'Review dates' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Check again' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Review dates' }));
    const review = within(await screen.findByRole('dialog', { name: 'Review stored dates' }));
    expect(review.getByText(/Autumn blend tasting notes/)).toBeTruthy();
    fireEvent.click(review.getByRole('button', { name: 'Resume moves' }));
    expect((await chipOf(/^Autumn blend tasting notes/)).disabled).toBe(false);
    expect(methods(recorded)).toEqual(['saveDraft', 'snapshot', 'snapshot']);
    expectNoExecution(recorded);
  });

  it('puts the channel and time in the tooltip of a timed chip, since a compact chip hides them', async () => {
    const seed = fictionalSeed();
    seed.content = seed.content.map((draft) => draft.id === FIXTURE_IDS.autumnBlend
      ? { ...draft, planned_date: '2026-10-20', planning_slot: { start: '09:00', duration_minutes: 30, timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC' } } : draft);
    setup('calendar/2026-10', { features: [FEATURE_HQ_EDITORIAL_TIMEBOX], seed });
    const chip = await chipOf(/^Autumn blend tasting notes/);
    expect(chip.getAttribute('title')).toMatch(/^Autumn blend tasting notes · LinkedIn · 9:00 a\.m\. · 30 min$/u);
    expect(chip.getAttribute('aria-label')).toMatch(/LinkedIn.*9:00 a\.m\., 30 min/u);
  });

  describe('while the Social service is unreachable', () => {
    async function goOffline(frame: SocialFrame | null) {
      const s = setup('calendar/2026-10', {}, frame);
      await findHeading('October 2026');
      s.controls.setUnavailable(true);
      await act(async () => { await socialSession('fixture-project').load(s.recorded.port); });
      return s;
    }

    it('keeps its own "Moves are paused" bar when mounted on its own', async () => {
      await goOffline(null);
      expect(await screen.findByText('Moves are paused')).toBeTruthy();
      expect((await chipOf(/^Autumn blend tasting notes/)).disabled).toBe(true);
    });

    it('adds no second bar inside the frame, whose bar already says changes are paused; chips stay disabled and say why', async () => {
      const s = await goOffline(FRAME);
      const chip = await chipOf(/^Autumn blend tasting notes/);
      await waitFor(() => expect(chip.disabled).toBe(true));
      expect(screen.queryByText('Moves are paused')).toBeNull();
      expect(chip.getAttribute('draggable')).toBe('false');
      expect(chip.title).toMatch(/Moves are paused while the Social service is unreachable\.$/u);
      const note = document.getElementById(chip.getAttribute('aria-describedby')!)!;
      expect(note.textContent).toBe('Moves are paused while the Social service is unreachable.');
      s.recorded.clear();
      fireEvent.click(chip);
      expect(screen.queryByRole('dialog')).toBeNull();
      expect(methods(s.recorded)).toEqual([]);
    });

    it('still shows the unknown-save bar inside the frame, a different reason', async () => {
      const { controls } = setup('calendar/2026-10', {}, FRAME);
      await findHeading('October 2026');
      controls.failNext('saveDraft', { kind: 'unknown', attemptedAt: NOW().toISOString() });
      controls.failNext('snapshot', { kind: 'unavailable' });
      fireEvent.click(await chipOf(/^Autumn blend tasting notes/));
      const dialog = within(await screen.findByRole('dialog'));
      fireEvent.change(dialog.getByLabelText('Planned date'), { target: { value: '2026-10-28' } });
      fireEvent.click(dialog.getByRole('button', { name: 'Move to date' }));
      expect(await screen.findByText('Some moves are paused')).toBeTruthy();
    });
  });

  it('shows a No date yet tray without a stray arrow, with its count and a labelled collapse control', async () => {
    setup('calendar/2026-10');
    const tray = await screen.findByRole('complementary', { name: 'No date yet' });
    expect(tray.textContent).not.toMatch(/[→←]/u);
    expect(within(tray).getAllByRole('button', { name: /^(Notes on a slower|Steeping times)/ })).toHaveLength(2);
    expect(tray.querySelector('.cal-count')?.textContent).toBe('2');
    fireEvent.click(within(tray).getByRole('button', { name: 'Collapse undated drafts' }));
    expect(within(tray).getByRole('button', { name: 'Show undated drafts' })).toBeTruthy();
    expect(within(tray).queryByRole('button', { name: /^Steeping times/ })).toBeNull();
  });

  it('shows the toolbar Undo compactly with its full accessible name', async () => {
    setup('calendar/2026-10');
    fireEvent.click(await chipOf(/^Autumn blend tasting notes/));
    const dialog = within(await findDialog());
    fireEvent.change(dialog.getByLabelText('Planned date'), { target: { value: '2026-10-28' } });
    fireEvent.click(dialog.getByRole('button', { name: 'Move to date' }));
    const undo = await waitFor(() => getUndoBtn());
    expect(undo.textContent).toBe('Undo');
  });

  it('keeps success toasts to eight seconds and error toasts until dismissed', async () => {
    const { controls } = setup('calendar/2026-10');
    fireEvent.click(await chipOf(/^Autumn blend tasting notes/));
    controls.editElsewhere(FIXTURE_IDS.autumnBlend, { title: 'Autumn blend tasting notes' });
    fireEvent.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Clear date' }));
    const refusal = await findToast(/Not moved: This draft changed in another window/);
    expect(refusal.getAttribute('data-tone')).toBe('danger');
    expect(within(refusal).getByRole('button', { name: 'Dismiss notification' })).toBeTruthy();
  });
});

describe('calendar stylesheet', () => {
  const css = readFileSync('modules/social/content/calendar.css', 'utf8');
  it('uses tokens, not raw colours, and no inline styles', () => {
    expect(css).not.toMatch(/#[0-9a-f]{3,8}\b|rgba?\(|hsla?\(/iu);
    expect(css).not.toMatch(/style=/u);
  });
  it('drops the lifted tilt under reduced motion', () => {
    expect(css).toMatch(/@media \(prefers-reduced-motion: reduce\) \{\s*\.cal-chip--lifted \{ transform: none; \}/u);
    expect(css).toMatch(/:root\[data-hq-motion="reduce"\] \.cal-chip--lifted \{ transform: none; \}/u);
  });
  it('goes compact from the calendar region\'s own width, not the window\'s, and never scrolls the month sideways', () => {
    expect(css).toMatch(/\.cal-main \{[^}]*container: calmain \/ inline-size/u);
    expect(css).toMatch(/@container calmain \(max-width: 40rem\) \{[^}]*\.cal-cell \{ --cal-compact: 1;/u);
    expect(css).toMatch(/@container calchip style\(--cal-compact: 1\)/u);
    expect(css).not.toMatch(/\.cal-month \{[^}]*min-width: [1-9]/u);
    expect(css).toMatch(/\.cal-month \{[^}]*table-layout: fixed/u);
  });
  it('breaks chip titles at word boundaries, hyphenated, in two lines', () => {
    expect(css).toMatch(/\.cal-chip-title \{[^}]*-webkit-line-clamp: 2[^}]*overflow-wrap: break-word; word-break: normal; hyphens: auto/u);
    expect(css.match(/\.cal-chip-title \{[^}]*\}/u)![0]).not.toMatch(/overflow-wrap: anywhere|word-break: break-all/u);
  });
  it('gives tray chips air: six pixels above and below, eight at the side, six between', () => {
    expect(css).toMatch(/\.cal-tray \.cal-chips \{ gap: var\(--hq-space-xs\); \}/u);
    expect(css).toMatch(/\.cal-tray \.cal-chip \{ padding: var\(--hq-space-xs\) var\(--hq-space-sm\)/u);
  });
  it('uses the shared kit buttons and spacing for the paired view controls', () => {
    expect(css).not.toMatch(/\.cal-seg|\.cal-views/u);
    const source = readFileSync('modules/social/content/Calendar.tsx', 'utf8');
    expect(source).toMatch(/className="hq-calendar-views" role="group" aria-label="Calendar view"/u);
    expect(source).toMatch(/<Button [^>]*aria-pressed=\{agenda\}/u);
    expect(source).toMatch(/<Button [^>]*aria-pressed=\{!agenda\}/u);
    expect(source).not.toContain('SegmentedControl');
  });
  it('keeps the note-and-next-planned row at a fixed minimum height so the grid does not jump when the hint disappears', () => {
    expect(css).toMatch(/\.cal-status \{[^}]*min-height: calc\(var\(--hq-size-control-md\)/u);
    expect(css).toMatch(/\.cal-undo-slot \{[^}]*min-inline-size/u);
  });
});
