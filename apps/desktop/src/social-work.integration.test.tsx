import { SERVICE_DOMAINS } from './services/domains';
/// <reference path="./environment.d.ts" />
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi, type Mock } from 'vitest';
import SocialDefault, { SocialModule } from '@hq/social';
import WorkDefault, { WorkModule } from '@hq/work';
import { App } from './App';
import { MODULES, designDomain } from './modules';
import { designDomain as defaultDesignDomain } from '../../../modules/design/app/index.ts';
import { APPEARANCE_KEY, navigationKey } from './state';
import { CALL_CLASSES, FIXTURE_IDS, resetSocialSessions, type PortMethod, type SocialWorkspacePort } from '../../../modules/social/core';
import { NAV_ITEMS as SOCIAL_NAV, setSocialWorkspacePort } from '../../../modules/social/nav';
const { createWorkbenchFixture } = await vi.importActual<typeof import('../../../modules/social/workbench/fixtures/examples')>('../../../modules/social/workbench/fixtures/examples');
import { createFixturePlanner, EXAMPLE_SETTINGS, PLANNER_PORT_KEYS, type PlannerPort } from '../../../modules/work/core';
import { NAV_ITEMS as WORK_NAV, resetWorkSessions, setWorkSessionPort, workSession } from '../../../modules/work/nav';
import { resetViewMemory } from '../../../modules/work/views/env';
import { VIEW_NOW, VIEW_TODAY, viewItems } from '../../../modules/work/views/fixtures';

/**
 * test.domain-integration.001 (ac.sw-assembly.001, ac.integration.001): the accepted Social and Work domains mounted
 * through T0's registry in the real shell (`App` → `MODULES`), next to the mounted Design domain, on fictional example data.
 * Every method of both domain ports is a spy, including Social's execution-class `submitRun`, so each scenario counts
 * reads, planning or content writes and execution calls exactly.
 *
 * Accuracy boundary (accepted Work-domain findings WD-1/WD-2, P3): leaving a dirty card-detail field commits that one
 * pending explicit edit through the detail panel's accepted save-on-leave. Zero-write navigation is proved here for
 * clean paths with no pending edit; the dirty-field case is shown separately and is not "zero writes".
 */

type Spies<K extends string> = Record<K, Mock<(...args: unknown[]) => unknown>>;

/** Replaces every port method with a forwarding spy. */
function spyPort<T extends object, K extends keyof T & string>(inner: T, keys: readonly K[]): { port: T; spies: Spies<K> } {
  const spies = Object.fromEntries(keys.map((key) => [key, vi.fn((...args: unknown[]) =>
    (inner[key] as (...a: unknown[]) => unknown).apply(inner, args))])) as Spies<K>;
  return { port: spies as unknown as T, spies };
}

const SOCIAL_METHODS = Object.keys(CALL_CLASSES) as PortMethod[];
const PLANNER_READS = ['snapshot', 'version', 'history'] as const;
const PLANNER_WRITES = ['create', 'patch', 'move', 'setArchived', 'markReviewed', 'updateSettings'] as const;

let social: Spies<PortMethod>;
let planner: Spies<(typeof PLANNER_PORT_KEYS)[number]>;

const callsOf = <K extends string>(spies: Spies<K>, methods: readonly K[]) =>
  methods.reduce((total, method) => total + spies[method].mock.calls.length, 0);
const socialOf = (callClass: 'content' | 'read' | 'execution', includeSnapshot = true) =>
  callsOf(social, SOCIAL_METHODS.filter((method) => CALL_CLASSES[method] === callClass && (includeSnapshot || method !== 'snapshot')));
/** Social content writes: `saveDraft` and `addBrand` (the snapshot read is content-class but writes nothing). */
const socialWrites = () => socialOf('content', false);
const socialExecution = () => socialOf('execution');
const plannerWrites = () => callsOf(planner, PLANNER_WRITES);
const allCalls = () => callsOf(social, SOCIAL_METHODS) + callsOf(planner, PLANNER_PORT_KEYS);
/** Every Planner method that is neither a read nor a planning write; the port has none, so this stays zero. */
const plannerExecution = () => callsOf(planner, PLANNER_PORT_KEYS.filter((key) =>
  !(PLANNER_READS as readonly string[]).includes(key) && !(PLANNER_WRITES as readonly string[]).includes(key)));

function expectNoExecution() {
  expect(social.submitRun).not.toHaveBeenCalled();
  expect(socialExecution()).toBe(0);
  expect(plannerExecution()).toBe(0);
}

let user: ReturnType<typeof userEvent.setup>;

beforeEach(() => {
  user = userEvent.setup({ delay: null });
  Object.defineProperty(window, 'hqServices', { configurable: true, value: {
    config: { status: async () => ({ configured: false, policy: 'ok', transport: null }) },
    social: { call: async () => ({ ok: false, kind: 'unavailable' }) },
    work: { call: async () => ({ ok: false, kind: 'unavailable' }) },
  } });
  // Only Date is faked, so the Work example planning and Social calendar land on the fixtures' fixed day.
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date(VIEW_NOW));
  window.localStorage.clear();

  resetSocialSessions();
  const socialPort = spyPort<SocialWorkspacePort, PortMethod>(createWorkbenchFixture().port, SOCIAL_METHODS);
  social = socialPort.spies;
  fixtureRecorder.port = socialPort.port;
  setSocialWorkspacePort(socialPort.port);

  resetWorkSessions();
  resetViewMemory();
  const fixture = createFixturePlanner({ items: viewItems(VIEW_TODAY), settings: { ...EXAMPLE_SETTINGS } });
  const plannerPort = spyPort<PlannerPort, (typeof PLANNER_PORT_KEYS)[number]>(fixture.port, PLANNER_PORT_KEYS);
  planner = plannerPort.spies;
  plannerRecorder.port = plannerPort.port;
  setWorkSessionPort(plannerPort.port);
});

afterEach(() => {
  Reflect.deleteProperty(window, 'hqServices');
  cleanup();
  resetSocialSessions();
  setSocialWorkspacePort(null);
  setWorkSessionPort(null);
  resetWorkSessions();
  resetViewMemory();
  vi.unstubAllGlobals();
  vi.useRealTimers();
  vi.restoreAllMocks();
  window.localStorage.clear();
  delete document.documentElement.dataset.theme;
});

const FAST = { interval: 5 };
const bySelector = (selector: string) => {
  const el = document.querySelector<HTMLElement>(selector);
  if (!el) throw new Error(`Missing element matching ${selector}`);
  return el;
};
const railEl = () => bySelector('nav[aria-label="Domains"]');
const rail = () => within(railEl());
const main = () => bySelector('main');
const socialSideEl = () => bySelector('aside[aria-label="Social workspace"]');
const socialSide = () => within(socialSideEl());
const socialNavEl = () => bySelector('nav[aria-label="Social sections"]');
const socialNav = () => within(socialNavEl());
const workNavEl = () => bySelector('nav[aria-label="Work sections"]');
const workNav = () => within(workNavEl());
const description = (button: HTMLElement) => document.getElementById(button.getAttribute('aria-describedby')!)?.textContent;
const workFilters = () => within(bySelector('[role="group"][aria-label="Filter planning"]'));
const workScroller = () => main().querySelector<HTMLElement>('.wd-scroll')!;
const capture = () => within(main()).getByLabelText('Capture to Inbox') as HTMLInputElement;
const workCard = (id: string) => main().querySelector<HTMLElement>(`[data-card-id="${id}"]`)!;
const workUndo = () => workSession('hq-local').store.getState().undo;
const escape = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/gu, '\\$&');

async function switchDomain(name: 'Design' | 'Social' | 'Work') {
  await user.click(rail().getByRole('button', { name }));
  expect(rail().getByRole('button', { name }).getAttribute('aria-current')).toBe('page');
}

async function openSocial() {
  await switchDomain('Social');
  await within(main()).findByRole('heading', { level: 1, name: 'Overview' }, FAST);
}

async function openWork() {
  await switchDomain('Work');
  await within(main()).findByRole('heading', { level: 2, name: 'Status board' }, FAST);
  // The board heading also labels the loading skeleton.
  await waitFor(() => expect(workCard('ex-shed-paint')).toBeTruthy(), FAST);
}

/** Let any stray asynchronous write or second undo reach a port before counting. */
async function settle() {
  await act(async () => { await new Promise((resolve) => setTimeout(resolve, 20)); });
}

/** Social: Larkspur brand, Library filtered to LinkedIn and "autumn", one draft selected with unsaved body text. */
async function arrangeSocial() {
  await openSocial();
  await user.selectOptions(socialSide().getByLabelText('Brand'), FIXTURE_IDS.larkspur);
  await user.click(socialNav().getByRole('button', { name: 'Library' }));
  const filters = within(await within(main()).findByRole('group', { name: 'Filter drafts' }, FAST));
  await user.selectOptions(filters.getByLabelText('Channel'), 'LinkedIn');
  const search = filters.getByLabelText('Search');
  await user.click(search);
  await user.paste('autumn');
  await user.click(within(main()).getByRole('button', { name: /^Autumn blend tasting notes/u }));
  const body = await within(main()).findByLabelText('Body', undefined, FAST) as HTMLTextAreaElement;
  await user.click(body);
  body.setSelectionRange(body.value.length, body.value.length);
  await user.paste(' A fourth cup for November.');
}

async function expectSocialRestored() {
  const library = socialNav().getByRole('button', { name: 'Library' });
  expect(library.getAttribute('aria-current')).toBe('page');
  await waitFor(() => expect(description(library)).toBe('2 drafts · Unsaved changes'), FAST);
  expect((socialSide().getByLabelText('Brand') as HTMLSelectElement).value).toBe(FIXTURE_IDS.larkspur);
  const filters = within(await within(main()).findByRole('group', { name: 'Filter drafts' }, FAST));
  expect((filters.getByLabelText('Channel') as HTMLSelectElement).value).toBe('LinkedIn');
  expect((filters.getByLabelText('Search') as HTMLInputElement).value).toBe('autumn');
  expect((within(main()).getByLabelText('Title') as HTMLInputElement).value).toBe('Autumn blend tasting notes');
  expect((within(main()).getByLabelText('Body') as HTMLTextAreaElement).value)
    .toBe('Three cups, three steeping times. Which one tastes like October? A fourth cup for November.');
  expect(within(main()).getAllByText('Unsaved changes').length).toBeGreaterThan(0);
}

/** Work: List view filtered to chores matching "the", one card selected, unsaved capture text and a scroll offset. */
async function arrangeWork() {
  await openWork();
  await user.click(workNav().getByRole('button', { name: 'List' }));
  await user.click(workFilters().getByRole('button', { name: 'Filters', expanded: false }));
  await user.selectOptions(workFilters().getByLabelText('Kind'), 'chore');
  const search = workFilters().getByLabelText('Search');
  await user.click(search);
  await user.paste('the');
  await user.click(await within(main()).findByRole('button', { name: 'Repaint the garden shed' }, FAST));
  expect(await within(main()).findByRole('textbox', { name: 'Card title' }, FAST)).toBeTruthy();
  const cap = capture();
  await user.click(cap);
  await user.paste('Order twine for the bean poles');
  act(() => {
    workScroller().scrollTop = 180;
    workScroller().scrollLeft = 24;
    fireEvent.scroll(workScroller());
  });
}

async function expectWorkRestored() {
  expect(workNav().getByRole('button', { name: 'List' }).getAttribute('aria-current')).toBe('page');
  await waitFor(() => expect(main().querySelector('.wv')?.getAttribute('data-view')).toBe('list'), FAST);
  const filters = workFilters().getByRole('button', { name: /^Filters/ });
  expect(filters.querySelector('[aria-label="2 active"]')).toBeTruthy();
  if (filters.getAttribute('aria-expanded') !== 'true') await user.click(filters);
  expect((workFilters().getByLabelText('Kind') as HTMLSelectElement).value).toBe('chore');
  expect((workFilters().getByLabelText('Search') as HTMLInputElement).value).toBe('the');
  expect((await within(main()).findByRole('textbox', { name: 'Card title' }, FAST) as HTMLInputElement).value).toBe('Repaint the garden shed');
  expect(capture().value).toBe('Order twine for the bean poles');
  expect(workScroller().scrollTop).toBe(180);
  expect(workScroller().scrollLeft).toBe(24);
}

describe('Social and Work mounted in the T0 shell', () => {
  it('registers the accepted domain descriptors and Design’s production entry', () => {
    expect(MODULES.social).toBe(SERVICE_DOMAINS.Social);
    expect(SocialDefault).toBe(SocialModule);
    expect(MODULES.work).toBe(SERVICE_DOMAINS.Work);
    expect(WorkDefault).toBe(WorkModule);
    expect(MODULES.design).toBe(designDomain.Component);
    expect(MODULES.design).not.toBe(defaultDesignDomain.Component);
  });

  it('opens on Design and mounts both domains with labelled fictional data and no execution', async () => {
    render(<App />);
    expect(rail().getByRole('button', { name: 'Design' }).getAttribute('aria-current')).toBe('page');
    expect(await screen.findByRole('navigation', { name: 'Design' })).toBeTruthy();

    await openSocial();
    expect(main().querySelector('.sd-nav, .sd-divider')).toBeNull();
    expect(socialNav().getAllByRole('button')).toHaveLength(SOCIAL_NAV.length);
    expect(description(socialNav().getByRole('button', { name: 'Library' }))).toBe('4 drafts');
    expect(description(socialNav().getByRole('button', { name: 'Run history' }))).toBe('5 runs · A run is in progress');
    expect(description(socialNav().getByRole('button', { name: 'Channels & accounts' }))).toBe('Later');
    expect(socialSide().getByRole('button', { name: 'Manage brands' })).toBeTruthy();
    expect(screen.getByText(/^Fictional example workspace/u)).toBeTruthy();
    expect(screen.getByRole('button', { name: /^Example workspace/u })).toBeTruthy();
    expect(within(screen.getByRole('region', { name: 'What Social can do here' })).getByText(/^No account connection, posting, live collection or scheduling\./u)).toBeTruthy();

    await openWork();
    expect(main().querySelector('.wd-side, .wd-nav-divider')).toBeNull();
    expect(workNav().getAllByRole('button')).toHaveLength(WORK_NAV.length);
    const board = workNav().getByRole('button', { name: 'Status board' });
    expect(board.getAttribute('aria-keyshortcuts')).toBe('2');
    expect(board.getAttribute('data-wk-capture-target')).toBe('nav');
    expect(description(board)).toBe('2 in Inbox');
    expect(description(workNav().getByRole('button', { name: 'Review' }))).toMatch(/^[1-9]\d* review prompts$/u);
    expect(screen.getByText(/^Fictional example planning, kept in memory for this session only\./u)).toBeTruthy();
    expect(screen.getByText('Example data')).toBeTruthy();
    // The shell's own project context is shown and unchanged by either domain.
    expect(screen.getByText('Local projects')).toBeTruthy();

    expect(social.snapshot).toHaveBeenCalledTimes(1);
    expect(planner.snapshot).toHaveBeenCalledTimes(1);
    expect(socialWrites()).toBe(0);
    expect(plannerWrites()).toBe(0);
    expectNoExecution();
  });

  it('keeps N, section memory and dirty text on the active tree without starting work', async () => {
    render(<App />);
    await arrangeSocial();
    const destination = () => JSON.parse(window.localStorage.getItem(navigationKey('hq-local'))!).destinations.social;
    fireEvent.click(socialNav().getByRole('button', { name: 'Calendar' }));
    const library = socialNav().getByRole('button', { name: 'Library' });
    expect(description(library)).toBe('2 drafts · Unsaved changes');
    fireEvent.click(library);
    expect(destination()).toBe(`library/${FIXTURE_IDS.autumnBlend}`);
    await expectSocialRestored();
    fireEvent.click(library);
    expect(destination()).toBe('library');
    library.focus();
    await user.keyboard('n');
    expect(destination()).toBe('library/new');
    expect(library.getAttribute('aria-current')).toBe('page');

    fireEvent.click(within(bySelector('aside[aria-label="HQ navigation"]')).getByRole('button', { name: 'Expand Work' }));
    const inactiveBoard = workNav().getByRole('button', { name: 'Status board' });
    inactiveBoard.focus();
    await user.keyboard('n1');
    expect(screen.queryByRole('dialog', { name: 'Capture' })).toBeNull();
    expect(planner.snapshot).not.toHaveBeenCalled();
    expect(destination()).toBe('library/new');
    await openWork();
    const board = workNav().getByRole('button', { name: 'Status board' });
    board.focus();
    await user.keyboard('1');
    expect(workNav().getByRole('button', { name: 'Glance' }).getAttribute('aria-current')).toBe('page');
    await user.keyboard('n');
    expect(await screen.findByRole('dialog', { name: 'Capture' }, FAST)).toBeTruthy();
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('dialog', { name: 'Capture' })).toBeNull();
    expect(socialWrites()).toBe(0);
    expect(plannerWrites()).toBe(0);
    expectNoExecution();
  });

  it('uses a known Planner week start on the Social calendar without connecting just to read it', async () => {
    const fixture = createFixturePlanner({ items: viewItems(VIEW_TODAY), settings: { ...EXAMPLE_SETTINGS, week_start: 'mon' } });
    const recorded = spyPort<PlannerPort, (typeof PLANNER_PORT_KEYS)[number]>(fixture.port, PLANNER_PORT_KEYS);
    planner = recorded.spies;
    plannerRecorder.port = recorded.port;
    setWorkSessionPort(recorded.port);
    render(<App />);
    await openSocial();
    fireEvent.click(socialNav().getByRole('button', { name: 'Calendar' }));
    const weekdays = () => [...main().querySelectorAll('.cal-month thead th')].map(cell => cell.textContent);
    await waitFor(() => expect(weekdays()).toEqual(['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']), FAST);
    expect(callsOf(planner, PLANNER_READS)).toBe(0);
    await openWork();
    await waitFor(() => expect(workSession('hq-local').store.getState().confirmed?.settings.week_start).toBe('mon'), FAST);
    const reads = callsOf(planner, PLANNER_READS);
    await switchDomain('Social');
    await waitFor(() => expect(weekdays()).toEqual(['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']), FAST);
    expect(callsOf(planner, PLANNER_READS)).toBe(reads);
    expect(planner.snapshot).toHaveBeenCalledTimes(1);
    expect(socialWrites()).toBe(0);
    expect(plannerWrites()).toBe(0);
    expectNoExecution();
  });
});

describe('cross-domain round trips', () => {
  it('Design → Social → Work → Social → Work → Design restores both domains with no port call at all', async () => {
    render(<App />);
    await arrangeSocial();
    await arrangeWork();
    const callsBefore = allCalls();
    expect(socialWrites()).toBe(0);
    expect(plannerWrites()).toBe(0);

    await switchDomain('Design');
    expect(await screen.findByRole('navigation', { name: 'Design' })).toBeTruthy();
    let previous = main().firstElementChild;
    for (const domain of ['Social', 'Work', 'Social', 'Work'] as const) {
      await switchDomain(domain);
      // T0 keys <main> by domain, so every switch is a real remount restored from the domain's own session.
      expect(main().firstElementChild).not.toBe(previous);
      previous = main().firstElementChild;
      if (domain === 'Social') {
        expect(screen.queryByRole('navigation', { name: 'Work sections' })).toBeNull();
        expect(main().querySelector('.wd-domain')).toBeNull();
        await expectSocialRestored();
      } else {
        expect(screen.queryByRole('complementary', { name: 'Social workspace' })).toBeNull();
        expect(screen.queryByRole('navigation', { name: 'Social sections' })).toBeNull();
        await expectWorkRestored();
      }
    }
    await switchDomain('Design');
    expect(await screen.findByRole('navigation', { name: 'Design' })).toBeTruthy();
    await settle();

    // Remounts reuse each domain's session: no new read, no write, no execution in either port.
    expect(allCalls()).toBe(callsBefore);
    expect(social.snapshot).toHaveBeenCalledTimes(1);
    expect(planner.snapshot).toHaveBeenCalledTimes(1);
    expect(socialWrites()).toBe(0);
    expect(plannerWrites()).toBe(0);
    expectNoExecution();
  });

  it('every Social and Work page switch, and repeated domain switches, make zero writes and zero execution', async () => {
    render(<App />);
    await openSocial();
    for (const item of SOCIAL_NAV) {
      fireEvent.click(socialNav().getByRole('button', { name: new RegExp(`^${escape(item.label)}`, 'u') }));
      await waitFor(() => expect(socialNav().getByRole('button', { name: new RegExp(`^${escape(item.label)}`, 'u') })
        .getAttribute('aria-current')).toBe('page'), FAST);
    }
    await openWork();
    for (const item of WORK_NAV) {
      fireEvent.click(workNav().getByRole('button', { name: item.label }));
      expect(workNav().getByRole('button', { name: item.label }).getAttribute('aria-current')).toBe('page');
    }
    for (let round = 0; round < 3; round += 1) {
      for (const domain of ['Design', 'Social', 'Work'] as const) await switchDomain(domain);
    }
    await settle();

    expect(social.snapshot).toHaveBeenCalledTimes(1);
    expect(planner.snapshot).toHaveBeenCalledTimes(1);
    expect(socialWrites()).toBe(0);
    expect(plannerWrites()).toBe(0);
    expectNoExecution();
  });

  it('the execution spy is live: only the explicit Run executes, once, and navigation around it adds none', async () => {
    render(<App />);
    await openSocial();
    fireEvent.click(socialNav().getByRole('button', { name: 'Workbenches' }));
    fireEvent.click(await within(main()).findByRole('button', { name: 'Open Writing studio' }, FAST));
    await within(main()).findByRole('heading', { level: 1, name: 'Writing studio' }, FAST);
    fireEvent.click(within(main()).getByRole('button', { name: 'Load example' }));
    expect(social.submitRun).not.toHaveBeenCalled();

    await user.click(within(main()).getByRole('button', { name: 'Run Writing studio' }));
    await waitFor(() => expect(social.submitRun).toHaveBeenCalledTimes(1), FAST);
    expect(social.submitRun.mock.calls[0]![0]).toBe('x-studio');
    expect(social.submitRun.mock.calls[0]![2]).toBe(true);

    for (const domain of ['Work', 'Design', 'Social', 'Work', 'Social'] as const) await switchDomain(domain);
    fireEvent.click(socialNav().getByRole('button', { name: /^Run history/u }));
    await settle();
    expect(social.submitRun).toHaveBeenCalledTimes(1);
    expect(socialWrites()).toBe(0);
    expect(plannerWrites()).toBe(0);
    expect(plannerExecution()).toBe(0);
  });

  it('discloses WD-1/WD-2: leaving a dirty card-detail field commits only that one pending explicit edit', async () => {
    render(<App />);
    await openSocial();
    await openWork();
    await user.click(workCard('ex-shed-paint'));
    const title = await within(main()).findByRole('textbox', { name: 'Card title' }, FAST) as HTMLInputElement;
    await user.click(title);
    title.setSelectionRange(title.value.length, title.value.length);
    await user.paste(' today');
    expect(plannerWrites()).toBe(0);

    // The rail takes focus from the field; the accepted save-on-leave sends the user's own edit, once.
    await switchDomain('Social');
    await switchDomain('Work');
    expect((await within(main()).findByRole('textbox', { name: 'Card title' }, FAST) as HTMLInputElement).value).toBe('Repaint the garden shed today');
    await settle();
    expect(plannerWrites()).toBe(1);
    expect(planner.patch.mock.calls.map((call) => [call[0], call[2]])).toStrictEqual([['ex-shed-paint', { title: 'Repaint the garden shed today' }]]);
    expect(socialWrites()).toBe(0);
    expectNoExecution();
  });
});

describe('explicit planning moves', () => {
  it('a keyboard card move sends one move, its toast Undo sends one more, and nothing executes', async () => {
    render(<App />);
    await openWork();
    workCard('ex-shed-paint').focus();
    await act(async () => { fireEvent.keyDown(workCard('ex-shed-paint'), { key: 'ArrowLeft', altKey: true }); });
    await waitFor(() => expect(planner.move).toHaveBeenCalledTimes(1), FAST);
    expect(planner.move.mock.calls[0]![0]).toBe('ex-shed-paint');
    await settle();
    expect(plannerWrites()).toBe(1);

    fireEvent.click(await waitFor(() => within(bySelector('.hq-toast')).getByRole('button', { name: 'Undo' }), FAST));
    await waitFor(() => expect(planner.move).toHaveBeenCalledTimes(2), FAST);
    await settle();
    expect(plannerWrites()).toBe(2);
    expect(socialWrites()).toBe(0);
    expectNoExecution();
  });

  it('a Calendar date move patches only that date, and its Undo restores it', async () => {
    render(<App />);
    await openWork();
    fireEvent.click(workNav().getByRole('button', { name: 'Calendar' }));
    const chip = () => within(main()).getByRole('button', { name: /^Repaint the garden shed, /u });
    await act(async () => { fireEvent.keyDown(chip(), { key: 'ArrowRight', altKey: true }); });
    await waitFor(() => expect(planner.patch).toHaveBeenCalledTimes(1), FAST);
    const [id, , patch] = planner.patch.mock.calls[0]! as [string, number, { dates: { value: string }[] }];
    expect(id).toBe('ex-shed-paint');
    expect(Object.keys(patch)).toStrictEqual(['dates']);
    expect(patch.dates.map((date) => date.value)).toStrictEqual(['2026-10-25']);
    await settle();
    expect(plannerWrites()).toBe(1);

    fireEvent.click(await waitFor(() => within(bySelector('.hq-toast')).getByRole('button', { name: 'Undo' }), FAST));
    await waitFor(() => expect(planner.patch).toHaveBeenCalledTimes(2), FAST);
    expect((planner.patch.mock.calls[1]![2] as { dates: { value: string }[] }).dates.map((date) => date.value)).toStrictEqual(['2026-10-24']);
    await settle();
    expect(plannerWrites()).toBe(2);
    expect(socialWrites()).toBe(0);
    expectNoExecution();
  });

  it('a Timeline horizon move patches only the horizon, and its Undo restores it', async () => {
    render(<App />);
    await openWork();
    fireEvent.click(workNav().getByRole('button', { name: 'Timeline' }));
    const row = () => within(main()).getByLabelText(/^Repaint the garden shed, horizon /u);
    await act(async () => { fireEvent.keyDown(row(), { key: 'ArrowDown', altKey: true }); });
    await waitFor(() => expect(planner.patch).toHaveBeenCalledTimes(1), FAST);
    expect(planner.patch.mock.calls[0]!.slice(0, 3)).toStrictEqual(['ex-shed-paint', 1, { horizon: 'soon' }]);
    await settle();
    expect(plannerWrites()).toBe(1);

    fireEvent.click(await waitFor(() => within(bySelector('.hq-toast')).getByRole('button', { name: 'Undo' }), FAST));
    await waitFor(() => expect(planner.patch).toHaveBeenCalledTimes(2), FAST);
    expect(planner.patch.mock.calls[1]!.slice(0, 3)).toStrictEqual(['ex-shed-paint', 2, { horizon: 'now' }]);
    await settle();
    expect(plannerWrites()).toBe(2);
    expect(socialWrites()).toBe(0);
    expectNoExecution();
  });
});

describe('one keypress, one undo', () => {
  it('Ctrl+Z and ⌘+Z each consume exactly one Work entry, and Ctrl+Z in Social touches neither domain', async () => {
    render(<App />);
    await openSocial();
    await openWork();
    fireEvent.click(workNav().getByRole('button', { name: 'List' }));
    await within(main()).findByRole('button', { name: 'Learn three bread recipes' }, FAST);
    await act(async () => {
      await workSession('hq-local').store.move('ex-bread', 'active', { place: 'top' });
      await workSession('hq-local').store.move('ex-bike', 'next', { place: 'top' });
    });
    expect(workUndo()).toHaveLength(2);
    const writes = plannerWrites();

    // In Social, Ctrl+Z belongs to nothing in Work: the Work module is unmounted and its undo stack is untouched.
    await switchDomain('Social');
    await within(main()).findByRole('heading', { level: 1, name: 'Overview' }, FAST);
    socialNav().getByRole('button', { name: 'Overview' }).focus();
    await user.keyboard('{Control>}z{/Control}');
    await settle();
    expect(workUndo()).toHaveLength(2);
    expect(plannerWrites()).toBe(writes);
    expect(socialWrites()).toBe(0);

    // Back in Work, one Ctrl+Z inside the nested planning views consumes exactly one entry.
    await switchDomain('Work');
    const link = await within(main()).findByRole('button', { name: 'Learn three bread recipes' }, FAST);
    link.focus();
    await user.keyboard('{Control>}z{/Control}');
    await waitFor(() => expect(workUndo()).toHaveLength(1), FAST);
    await settle();
    expect(workUndo()).toHaveLength(1);
    expect(planner.move.mock.calls.slice(2).map((call) => call[0])).toStrictEqual(['ex-bike']);

    // One ⌘+Z on the Work navigation consumes the other, through the Work-level handler.
    workNav().getByRole('button', { name: 'List' }).focus();
    await user.keyboard('{Meta>}z{/Meta}');
    await waitFor(() => expect(workUndo()).toHaveLength(0), FAST);
    await settle();
    expect(plannerWrites()).toBe(writes + 2);
    expect(socialWrites()).toBe(0);
    expectNoExecution();
  });
});

async function chooseAppearance(value: 'light' | 'dark' | 'system') {
  const label = `Appearance: ${value[0]!.toUpperCase() + value.slice(1)}`;
  const button = () => document.querySelector<HTMLButtonElement>('button.shell-appearance-cycle');
  for (let turn = 0; turn < 3 && button()?.getAttribute('aria-label') !== label; turn += 1) {
    await act(async () => { fireEvent.click(button()!); });
  }
  expect(button()?.getAttribute('aria-label')).toBe(label);
}

describe('appearance', () => {
  it('an explicit theme survives a reload of the shell', async () => {
    const first = render(<App />);
    await chooseAppearance('dark');
    expect(document.documentElement.dataset.theme).toBe('dark');
    expect(window.localStorage.getItem(APPEARANCE_KEY)).toBe('dark');
    first.unmount();
    delete document.documentElement.dataset.theme;

    render(<App />);
    expect(document.querySelector('button.shell-appearance-cycle[aria-label="Appearance: Dark"]')).toBeTruthy();
    expect(document.documentElement.dataset.theme).toBe('dark');
    await openWork();
    expect(document.documentElement.dataset.theme).toBe('dark');
    await chooseAppearance('light');
    cleanup();
    render(<App />);
    expect(document.querySelector('button.shell-appearance-cycle[aria-label="Appearance: Light"]')).toBeTruthy();
    expect(document.documentElement.dataset.theme).toBe('light');
    expectNoExecution();
  });

  it('System follows the OS colour scheme as it changes', async () => {
    let dark = false;
    const listeners = new Set<() => void>();
    vi.spyOn(window, 'matchMedia').mockImplementation((query: string) => ({
      get matches() { return query === '(prefers-color-scheme: dark)' && dark; },
      media: query, onchange: null,
      addEventListener: (_type: string, listener: () => void) => { listeners.add(listener); },
      removeEventListener: (_type: string, listener: () => void) => { listeners.delete(listener); },
      addListener: () => {}, removeListener: () => {}, dispatchEvent: () => true,
    }) as unknown as MediaQueryList);

    render(<App />);
    expect(document.querySelector('button.shell-appearance-cycle[aria-label="Appearance: System"]')).toBeTruthy();
    await openSocial();
    expect(document.documentElement.dataset.theme).toBe('light');
    act(() => { dark = true; for (const listener of listeners) listener(); });
    expect(document.documentElement.dataset.theme).toBe('dark');
    await openWork();
    expect(document.documentElement.dataset.theme).toBe('dark');
    act(() => { dark = false; for (const listener of listeners) listener(); });
    expect(document.documentElement.dataset.theme).toBe('light');
    // An explicit choice wins over the OS until System is chosen again.
    await chooseAppearance('dark');
    act(() => { for (const listener of listeners) listener(); });
    expect(document.documentElement.dataset.theme).toBe('dark');
    expectNoExecution();
  });

  it('a theme change leaves captured text and planning data intact, with no write', async () => {
    render(<App />);
    await arrangeSocial();
    await arrangeWork();
    const items = structuredClone(workSession('hq-local').store.getState().items);
    const callsBefore = allCalls();

    await chooseAppearance('dark');
    expect(document.documentElement.dataset.theme).toBe('dark');
    await expectWorkRestored();
    await switchDomain('Social');
    await chooseAppearance('light');
    expect(document.documentElement.dataset.theme).toBe('light');
    await expectSocialRestored();
    await switchDomain('Work');
    await expectWorkRestored();
    await settle();

    expect(workSession('hq-local').store.getState().items).toStrictEqual(items);
    expect(allCalls()).toBe(callsBefore);
    expect(socialWrites()).toBe(0);
    expect(plannerWrites()).toBe(0);
    expectNoExecution();
  });
});


describe('Design shell presentation and leave persistence', () => {
  it('fills only Design and flushes changed chrome synchronously when leaving', async () => {
    // Freeze the debounce: no timer is advanced during the leave/restore proof.
    vi.useFakeTimers();
    // happy-dom does no layout and its ResizeObserver reports width 0.
    vi.stubGlobal('ResizeObserver', undefined);
    await act(async () => { render(<App />); });
    expect(main().classList.contains('is-fill')).toBe(true);
    const inspector = () => within(screen.getByRole('banner', { name: 'HQ workspace' })).getByRole('button', { name: 'Inspector' });
    const wasPressed = inspector().getAttribute('aria-pressed') === 'true';
    await act(async () => { fireEvent.click(inspector()); });
    const changedPressed = inspector().getAttribute('aria-pressed') === 'true';
    expect(changedPressed).toBe(!wasPressed);
    const key = 'hq.design.ui-session.v1:hq-local';
    // The module-scoped session can predate this test; only this change matters.
    window.localStorage.removeItem(key);
    await act(async () => { fireEvent.click(rail().getByRole('button', { name: 'Social' })); });
    expect(main().classList.contains('is-fill')).toBe(false);
    const saved = window.localStorage.getItem(key);
    expect(saved).not.toBeNull();
    expect(JSON.parse(saved!)).toMatchObject({
      schema: 'hq.design.ui-session/v1', projectId: 'hq-local',
      panels: { inspector: { collapsed: !changedPressed } },
    });
    await act(async () => { fireEvent.click(rail().getByRole('button', { name: 'Work' })); });
    expect(main().classList.contains('is-fill')).toBe(false);
    await act(async () => { fireEvent.click(rail().getByRole('button', { name: 'Design' })); });
    expect(main().classList.contains('is-fill')).toBe(true);
    expect(inspector().getAttribute('aria-pressed')).toBe(String(changedPressed));
    expectNoExecution();
  });
});

// The shell caches its example port; delegate each call to this test's current recorder.
const fixtureRecorder = vi.hoisted(() => ({ port: null as import('../../../modules/social/core').SocialWorkspacePort | null }));
vi.mock('../../../modules/social/workbench/fixtures/examples', async (importActual) => {
  const actual = await importActual<typeof import('../../../modules/social/workbench/fixtures/examples')>();
  const port = new Proxy({} as import('../../../modules/social/core').SocialWorkspacePort, {
    get(_target, key) {
      return (...args: unknown[]) => {
        const current = fixtureRecorder.port;
        if (!current) throw new Error('Social test recorder is not installed');
        return Reflect.apply(current[key as keyof typeof current], current, args);
      };
    },
  });
  return { ...actual, createWorkbenchFixture: (...args: Parameters<typeof actual.createWorkbenchFixture>) => ({ ...actual.createWorkbenchFixture(...args), port }) };
});

// The first Work example must use the same recorder as subsequent test sessions.
const plannerRecorder = vi.hoisted(() => ({ port: null as PlannerPort | null }));
vi.mock('@hq/work', async (importActual) => {
  const actual = await importActual<typeof import('@hq/work')>();
  const port = new Proxy({} as PlannerPort, {
    get(_target, key) {
      return (...args: unknown[]) => {
        const current = plannerRecorder.port;
        if (!current) throw new Error('Work test recorder is not installed');
        return Reflect.apply(current[key as keyof typeof current], current, args);
      };
    },
  });
  return { ...actual, examplePlanner: () => port };
});
