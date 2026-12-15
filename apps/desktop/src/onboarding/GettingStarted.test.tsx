import type { ReactElement } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { ToastViewport, toastStore } from '@hq/ui';
import type { ServiceConfigStatus } from '@hq/contracts/services';
import { observedStatus } from '../services/observed-status';
import { DataSourcesProvider, useDataSources } from '../settings/DataSources';
import type { StoragePort } from '../state';
import { GettingStarted, type GettingStartedProps } from './GettingStarted';
import { ONBOARDING_KEY, serializeOnboarding, type OnboardingState } from './onboarding-state';

const SAMPLE: ServiceConfigStatus = { configured: false, policy: 'ok', transport: null };
const HTTPS: ServiceConfigStatus = { configured: true, policy: 'ok', transport: 'https' };
const world = { social: SAMPLE, work: SAMPLE, wiki: [] as string[], socialReachable: true, workReachable: true };
const config = { status: vi.fn(async (domain: 'social' | 'work') => world[domain]), set: vi.fn() };

const memory = (initial?: Partial<OnboardingState>): StoragePort & { values: Record<string, string>; state: () => OnboardingState } => {
  const values: Record<string, string> = initial ? { [ONBOARDING_KEY]: serializeOnboarding({ state: 'open', visited: {}, used: {}, celebrated: false, ...initial }) } : {};
  return { values, getItem: key => values[key] ?? null, setItem: (key, value) => { values[key] = value; }, state: () => JSON.parse(values[ONBOARDING_KEY]!) };
};
const refusing: StoragePort = { getItem: () => { throw new Error('denied'); }, setItem: () => { throw new Error('denied'); } };

function Recheck() {
  const { check } = useDataSources();
  return <button onClick={() => void check('work')}>Recheck Work</button>;
}

interface Mounted { onNavigate: ReturnType<typeof vi.fn>; storage: ReturnType<typeof memory>; update: (next: Partial<GettingStartedProps>) => void; unmount: () => void }
function mount(options: Partial<GettingStartedProps> & { storage?: StoragePort; extra?: ReactElement } = {}): Mounted {
  const onNavigate = vi.fn();
  const storage = (options.storage ?? memory()) as ReturnType<typeof memory>;
  const view = (props: Partial<GettingStartedProps>) => <>
    <ToastViewport hotkey={null} />
    <DataSourcesProvider config={config}>
      <GettingStarted storage={storage} domain="design" settingsOpen={false} onNavigate={onNavigate} {...options} {...props} />
      {options.extra}
    </DataSourcesProvider>
  </>;
  const result = render(view({}));
  return { onNavigate, storage, update: next => result.rerender(view(next)), unmount: result.unmount };
}

const FAST = { interval: 5 };
const card = () => {
  const el = document.querySelector<HTMLElement>('section.gs-card');
  return el && !el.closest('[hidden]') && !el.hasAttribute('inert') ? el : null;
};
const findCard = () => screen.findByRole('region', { name: 'Welcome to HQ' }, FAST);
const pill = () => screen.queryByRole('button', { name: /^Getting started · \d\/5$/ });
const item = (name: string) => screen.getByRole('button', { name }).closest('li') as HTMLLIElement;
const live = () => document.querySelector('.gs-anchor > [role="status"]')!.textContent;
/** The sources have been read: the Wiki step now says what to do instead of "Checking…". */
const settled = () => screen.findByText('Point HQ at a local repository', undefined, FAST);
const event = (name: string, detail?: unknown) => act(() => { window.dispatchEvent(new CustomEvent(name, { detail })); });

beforeEach(() => {
  observedStatus.reset();
  Object.assign(world, { social: SAMPLE, work: SAMPLE, wiki: [], socialReachable: true, workReachable: true });
  document.documentElement.setAttribute('data-hq-motion', 'reduce');
  Object.defineProperty(window, 'hqServices', { configurable: true, value: {
    config,
    wikiAdmin: { call: vi.fn(async () => ({ ok: true, value: { sources: world.wiki.map(state => ({ state })) } })) },
    social: { call: vi.fn(async () => ({ ok: world.socialReachable, status: 200 })) },
    work: { call: vi.fn(async () => world.workReachable
      ? { ok: true, status: 200, body: { state_version: 7, api: 2, features: ['requests.replay', 'hq-references-v1', 'items.batch_create'] }, replayed: false }
      : { ok: false, kind: 'unavailable' }) },
  } });
});
afterEach(() => {
  observedStatus.reset();
  cleanup();
  vi.useRealTimers(); vi.restoreAllMocks(); vi.unstubAllGlobals();
  toastStore.dismiss();
  document.documentElement.removeAttribute('data-hq-motion');
  delete (window as { hqServices?: unknown }).hqServices;
});

describe('first run', () => {
  it('opens a non-modal inline tray with Projects separate from the five setup steps', async () => {
    const view = mount();
    const panel = await findCard();
    await settled();
    expect(within(panel).getByRole('heading', { level: 2, name: 'Welcome to HQ' })).toBeTruthy();
    expect(panel.textContent).toContain('Choose a project in Design. No saved projects? Try the sample workspace.');
    expect(within(panel).getByRole('button', { name: 'Open Projects' }).closest('li')).toBeNull();
    expect(within(panel).getAllByRole('heading').map(heading => heading.textContent)).toEqual(['Welcome to HQ', 'Get set up']);

    const [checklist] = within(panel).getAllByRole('list');
    expect(within(checklist!).getAllByRole('listitem')).toHaveLength(5);
    expect(within(checklist!).getAllByRole('button').map(button => button.textContent)).toEqual([
      // The first unfinished step is the active one: it carries its one main button.
      'Try Social and Work examples', 'Open Social', 'Connect Work (Planner)', 'Connect Social', 'Add a Wiki repository', expect.stringMatching(/^Jump anywhere with (⌘K|Ctrl K)$/),
    ]);
    expect(within(panel).getByText('0 of 5')).toBeTruthy();
    // Progress is five still segments, not a ring or a bar: nothing here can be mistaken for a loading indicator.
    expect(within(panel).queryByRole('progressbar')).toBeNull();
    expect(panel.querySelector('.gs-ring, .gs-bar, .hq-spinner, [role="progressbar"]')).toBeNull();
    const steps = panel.querySelectorAll('.gs-steps .gs-step');
    expect(steps).toHaveLength(5);
    expect(panel.querySelector('.gs-steps')!.getAttribute('aria-hidden')).toBe('true');
    expect(panel.querySelectorAll('.gs-step[data-done]')).toHaveLength(0);

    // Non-modal: it takes no focus, traps none and claims no dialog semantics.
    expect(document.querySelector('[aria-modal]')).toBeNull();
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(document.activeElement).toBe(document.body);
    // A first launch is remembered, with Design counted as visited.
    expect(view.storage.state()).toMatchObject({ state: 'open', visited: { design: true } });
  });

  it('keeps dismissal in the header and puts Projects before the checklist in keyboard order', async () => {
    mount();
    const panel = await findCard();
    await settled();
    expect(within(panel).getAllByRole('button').map(button => button.getAttribute('aria-label') ?? button.textContent)).toEqual([
      'Collapse getting started', 'Hide', 'Open Projects', 'Try Social and Work examples', 'Open Social',
      'Connect Work (Planner)', 'Connect Social', 'Add a Wiki repository', expect.stringMatching(/^Jump anywhere/),
    ]);
    expect(panel.tagName).toBe('SECTION');
    expect(within(panel).getAllByRole('list').map(list => list.tagName)).toEqual(['OL']);
  });

  it('treats unreadable or malformed storage as a first launch', async () => {
    mount({ storage: refusing });
    await findCard();
    cleanup();
    const malformed = memory();
    malformed.values[ONBOARDING_KEY] = '{"state":';
    mount({ storage: malformed });
    expect(await findCard()).toBeTruthy();
  });
});

describe('hide, collapse and reopen', () => {
  it('hides for good, confirms with an Undo toast and stays hidden after a restart', async () => {
    const view = mount();
    await findCard();
    fireEvent.click(screen.getByRole('button', { name: 'Hide' }));
    await waitFor(() => expect(card()).toBeNull());
    expect(pill()).toBeNull();
    expect(view.storage.state().state).toBe('hidden');
    // The toast, and the live region that announces it.
    expect((await screen.findAllByText(/^Getting started hidden — reopen it from (⌘K|Ctrl K) › Show getting started$/)).length).toBeGreaterThan(0);
    expect(within(document.querySelector<HTMLElement>('.hq-toast')!).getByRole('button', { name: 'Undo' })).toBeTruthy();

    view.unmount(); toastStore.dismiss();
    mount({ storage: view.storage });
    await act(async () => {});
    expect(card()).toBeNull();
    expect(pill()).toBeNull();
  });

  it('brings it back with Undo', async () => {
    const view = mount();
    await findCard();
    fireEvent.click(screen.getByRole('button', { name: 'Hide' }));
    await waitFor(() => expect(card()).toBeNull());
    fireEvent.click(await screen.findByRole('button', { name: 'Undo' }));
    expect(await findCard()).toBeTruthy();
    expect(document.activeElement).toBe(screen.getByRole('heading', { name: 'Welcome to HQ' }));
    expect(view.storage.state().state).toBe('open');
  });

  it('reopens on hq-show-welcome from hidden and from the pill', async () => {
    const view = mount({ storage: memory({ state: 'hidden' }) });
    await act(async () => {});
    expect(card()).toBeNull();
    event('hq-show-welcome');
    expect(await findCard()).toBeTruthy();
    expect(view.storage.state().state).toBe('open');
    expect(document.activeElement).toBe(screen.getByRole('heading', { name: 'Welcome to HQ' }));

    fireEvent.click(screen.getByRole('button', { name: 'Collapse getting started' }));
    await waitFor(() => expect(card()).toBeNull());
    event('hq-show-welcome');
    expect(await findCard()).toBeTruthy();
  });

  it('collapses to a pill that shows progress and expands again on click', async () => {
    const view = mount({ storage: memory({ state: 'collapsed', visited: { social: true, work: true } }) });
    await act(async () => {});
    expect(card()).toBeNull();
    const button = screen.getByRole('button', { name: 'Getting started · 1/5' });
    expect(button.getAttribute('aria-expanded')).toBe('false');
    fireEvent.click(button);
    const panel = await findCard();
    expect(within(panel).getByText('1 of 5')).toBeTruthy();
    expect(document.activeElement).toBe(within(panel).getByRole('heading', { name: 'Welcome to HQ' }));
    expect(view.storage.state().state).toBe('open');

    fireEvent.click(within(panel).getByRole('button', { name: 'Collapse getting started' }));
    await waitFor(() => expect(card()).toBeNull());
    expect(view.storage.state().state).toBe('collapsed');
  });

  it('collapses on Escape from inside the panel and moves focus to the pill', async () => {
    const view = mount();
    await findCard();
    // Escape elsewhere does nothing.
    fireEvent.keyDown(document.body, { key: 'Escape' });
    expect(card()).toBeTruthy();

    const connect = screen.getByRole('button', { name: 'Connect Social' });
    connect.focus();
    fireEvent.keyDown(connect, { key: 'Escape' });
    await waitFor(() => expect(card()).toBeNull());
    expect(view.storage.state().state).toBe('collapsed');
    await waitFor(() => expect(document.activeElement).toBe(pill()));
  });

  it('keeps its state while Settings is open and shows it again afterwards', async () => {
    const view = mount({ storage: memory({ state: 'collapsed' }) });
    await act(async () => {});
    expect(pill()).toBeTruthy();
    view.update({ settingsOpen: true });
    expect(document.querySelector<HTMLElement>('.gs-anchor')!.hidden).toBe(true);
    expect(pill()).toBeNull();
    view.update({ settingsOpen: false });
    expect(pill()).toBeTruthy();
    expect(view.storage.state().state).toBe('collapsed');
  });

  it('keeps working for the session when storage refuses to save', async () => {
    mount({ storage: refusing });
    await findCard();
    fireEvent.click(screen.getByRole('button', { name: 'Collapse getting started' }));
    await waitFor(() => expect(card()).toBeNull());
    fireEvent.click(await screen.findByRole('button', { name: /^Getting started/ }));
    expect(await findCard()).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Hide' }));
    await waitFor(() => expect(card()).toBeNull());
    expect(pill()).toBeNull();
  });

  it('rests as the pill in a narrow workspace without forgetting that it is open, and opens on request', async () => {
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue({ width: 600, height: 400, x: 0, y: 0, top: 0, left: 0, right: 600, bottom: 400, toJSON: () => ({}) });
    const view = mount({ storage: memory({ state: 'open' }) });
    await act(async () => {});
    expect(card()).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: /^Getting started · 0\/5$/ }));
    const panel = await findCard();
    expect(view.storage.state().state).toBe('open');
    fireEvent.keyDown(within(panel).getByRole('button', { name: 'Connect Social' }), { key: 'Escape' });
    await waitFor(() => expect(card()).toBeNull());
    expect(view.storage.state().state).toBe('collapsed');
  });

  it('rests as the pill in a domain that fills the workspace, even when it is wide, and opens on request for this session only', async () => {
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue({ width: 1400, height: 400, x: 0, y: 0, top: 0, left: 0, right: 1400, bottom: 400, toJSON: () => ({}) });
    const view = mount({ storage: memory({ state: 'open' }), fill: true });
    await act(async () => {});
    expect(card()).toBeNull();
    expect(view.storage.state().state).toBe('open');
    fireEvent.click(screen.getByRole('button', { name: /^Getting started · 0\/5$/ }));
    expect(await findCard()).toBeTruthy();
    // Moving to a domain that does not fill the workspace shows the stored state again; filling again forgets the request.
    view.update({ fill: false });
    expect(await findCard()).toBeTruthy();
    view.update({ fill: true });
    await waitFor(() => expect(card()).toBeNull());
    expect(view.storage.state().state).toBe('open');
  });

  it('forgets an earlier request to open the card when the workspace crosses the narrow threshold', async () => {
    let width = 1200; let remeasure = () => {};
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(() => ({ width, height: 400, x: 0, y: 0, top: 0, left: 0, right: width, bottom: 400, toJSON: () => ({}) }));
    vi.stubGlobal('ResizeObserver', class { constructor(callback: () => void) { remeasure = callback; } observe() {} disconnect() {} });
    const view = mount({ storage: memory({ state: 'collapsed' }) });
    await act(async () => {});
    fireEvent.click(screen.getByRole('button', { name: /^Getting started · 0\/5$/ }));
    expect(await findCard()).toBeTruthy();
    width = 600; act(() => remeasure());
    await waitFor(() => expect(card()).toBeNull());
    expect(screen.getByRole('button', { name: /^Getting started · 0\/5$/ })).toBeTruthy();
    expect(view.storage.state().state).toBe('open');
    width = 1200; act(() => remeasure());
    expect(await findCard()).toBeTruthy();
  });
});

describe('checklist', () => {
  it.each([
    ['Connect Work (Planner)', 'work'], ['Connect Social', 'social'], ['Add a Wiki repository', 'wiki'],
  ])('"%s" opens Settings › Data sources for %s', async (label, source) => {
    mount();
    await findCard();
    const opened = vi.fn();
    window.addEventListener('hq-open-settings', opened);
    fireEvent.click(screen.getByRole('button', { name: label }));
    window.removeEventListener('hq-open-settings', opened);
    expect(opened).toHaveBeenCalledTimes(1);
    expect(((opened.mock.calls[0]![0]) as CustomEvent).detail).toEqual({ source });
  });

  it('walks through Social, then Work, and ticks the step once both were visited', async () => {
    const view = mount({ domain: 'design' });
    const examples = 'Try Social and Work examples';
    fireEvent.click(await screen.findByRole('button', { name: examples }));
    expect(view.onNavigate).toHaveBeenLastCalledWith('social', 'overview');
    view.update({ domain: 'social' });
    expect(item(examples).dataset.done).toBeUndefined();
    fireEvent.click(screen.getByRole('button', { name: examples }));
    expect(view.onNavigate).toHaveBeenLastCalledWith('work', 'board');
    view.update({ domain: 'work' });
    expect(item(examples).dataset.done).toBe('true');
    expect(screen.getByText('1 of 5')).toBeTruthy();
    expect(view.storage.state().visited).toEqual({ design: true, social: true, work: true });
    expect(live()).toBe('Try Social and Work examples: done. 1 of 5 complete.');
    expect(item(examples).className).toContain('hq-flash');
  });

  it('does not count a domain opened while Settings covers it', async () => {
    const view = mount({ domain: 'design' });
    await findCard();
    view.update({ domain: 'social', settingsOpen: true });
    expect(view.storage.state().visited).toEqual({ design: true });
    view.update({ domain: 'social', settingsOpen: false });
    expect(view.storage.state().visited).toEqual({ design: true, social: true });
  });

  // Updated deliberately (was: a saved address ticks the step at once, silently): a step is done only when its outcome holds,
  // so a saved address nothing has answered is not done, and the tick arrives, announced, when the service answers.
  it('does not tick a saved address until the service has answered, and announces the tick when it does', async () => {
    world.work = HTTPS;
    mount();
    const panel = await findCard();
    await waitFor(() => expect(within(panel).getByText('Set up · not checked yet')).toBeTruthy());
    expect(item('Connect Work (Planner)').dataset.done).toBeUndefined();
    expect(within(panel).getByText('0 of 5')).toBeTruthy();
    act(() => { observedStatus.record('work', 'reachable'); });
    await waitFor(() => expect(item('Connect Work (Planner)').dataset.done).toBe('true'));
    expect(item('Connect Social').dataset.done).toBeUndefined();
    expect(within(panel).getByText('1 of 5')).toBeTruthy();
    expect(panel.querySelectorAll('.gs-step[data-done]')).toHaveLength(1);
    await waitFor(() => expect(live()).toBe('Connect Work (Planner): done. 1 of 5 complete.'));
  });

  it('announces and flashes a step the moment its source gets set up', async () => {
    mount();
    await findCard(); await settled();
    expect(item('Connect Work (Planner)').dataset.done).toBeUndefined();
    world.work = HTTPS; world.wiki = ['ready'];
    observedStatus.record('work', 'reachable');
    event('hq-connections-changed');
    await waitFor(() => expect(item('Connect Work (Planner)').dataset.done).toBe('true'));
    expect(item('Add a Wiki repository').dataset.done).toBe('true');
    await waitFor(() => expect(live()).toBe('Connect Work (Planner), Add a Wiki repository: done. 2 of 5 complete.'));
    expect(item('Connect Work (Planner)').className).toContain('hq-flash');
    expect(screen.getAllByText('Ready').length).toBeGreaterThan(0);
  });

  it('keeps a step ticked while its source is being rechecked', async () => {
    world.work = HTTPS;
    mount({ extra: <Recheck /> });
    await findCard();
    act(() => { observedStatus.record('work', 'reachable'); });
    await waitFor(() => expect(item('Connect Work (Planner)').dataset.done).toBe('true'));
    // The tick that came from the first answer is announced once; a recheck announces nothing more.
    await waitFor(() => expect(live()).toBe('Connect Work (Planner): done. 1 of 5 complete.'));
    let finish!: () => void;
    const pending = new Promise<void>(resolve => { finish = resolve; });
    const call = window.hqServices!.work.call;
    vi.spyOn(window.hqServices!.work, 'call').mockImplementationOnce(async () => {
      await pending;
      return call('version', {});
    });
    fireEvent.click(screen.getByRole('button', { name: 'Recheck Work' }));
    await waitFor(() => expect(item('Connect Work (Planner)').textContent).toContain('Checking…'));
    expect(item('Connect Work (Planner)').dataset.done).toBe('true');
    expect(live()).toBe('Connect Work (Planner): done. 1 of 5 complete.');
    await act(async () => { finish(); });
    await waitFor(() => expect(screen.getAllByText(/^Reachable · Planner API 2 · observed /).length).toBeGreaterThan(0));
    expect(item('Connect Work (Planner)').dataset.done).toBe('true');
    expect(live()).toBe('Connect Work (Planner): done. 1 of 5 complete.');
  });

  // Updated deliberately (was: the configured step stays ticked): a source that did not answer is not connected, so it is not
  // done, and the step says "Set up · unreachable" in words.
  it('says so, inline, when a set-up source does not answer, and does not tick its step', async () => {
    world.work = HTTPS; world.workReachable = false;
    mount({ extra: <Recheck /> });
    await findCard();
    await waitFor(() => expect(screen.getAllByText('Set up · not checked yet').length).toBeGreaterThan(0));
    fireEvent.click(screen.getByRole('button', { name: 'Recheck Work' }));
    const notice = await screen.findByText('Work is unreachable');
    expect(notice.closest('.hq-notice')).toBeTruthy();
    expect(item('Connect Work (Planner)').dataset.done).toBeUndefined();
    expect(within(item('Connect Work (Planner)')).getByText('Set up · unreachable')).toBeTruthy();

    const opened = vi.fn();
    window.addEventListener('hq-open-settings', opened);
    fireEvent.click(screen.getByRole('button', { name: 'Open Data sources' }));
    window.removeEventListener('hq-open-settings', opened);
    expect(((opened.mock.calls[0]![0]) as CustomEvent).detail).toEqual({ source: 'work' });
  });

  it('dispatches the palette event from its step and counts any use of the palette', async () => {
    const view = mount();
    await findCard();
    const opened = vi.fn();
    window.addEventListener('hq-open-command-palette', opened);
    fireEvent.click(screen.getByRole('button', { name: /^Jump anywhere/ }));
    window.removeEventListener('hq-open-command-palette', opened);
    expect(opened).toHaveBeenCalledTimes(1);
    expect(item('Jump anywhere with ' + (/⌘K/.test(screen.getByRole('button', { name: /^Jump anywhere/ }).textContent!) ? '⌘K' : 'Ctrl K')).dataset.done).toBe('true');
    expect(view.storage.state().used).toEqual({ palette: true });

    cleanup();
    const other = mount();
    await findCard();
    expect(screen.getByRole('button', { name: /^Jump anywhere/ }).closest('li')!.dataset.done).toBeUndefined();
    fireEvent.keyDown(window, { key: 'k', ctrlKey: true });
    expect(screen.getByRole('button', { name: /^Jump anywhere/ }).closest('li')!.dataset.done).toBe('true');
    expect(other.storage.state().used).toEqual({ palette: true });
  });
});

describe('finishing', () => {
  const nearlyDone = () => {
    world.social = HTTPS; world.work = HTTPS; world.wiki = ['ready'];
    // Connected means the last answer was reachable, so both services have answered.
    observedStatus.record('social', 'reachable'); observedStatus.record('work', 'reachable');
    return memory({ visited: { social: true, work: true } });
  };

  it('shows "You\'re all set", then folds into the pill and does not play again', async () => {
    const storage = nearlyDone();
    mount({ storage });
    const panel = await findCard();
    await waitFor(() => expect(within(panel).getByText('4 of 5')).toBeTruthy());
    expect(within(panel).queryByText("You're all set")).toBeNull();

    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    event('hq-open-command-palette');
    expect(within(panel).getByText("You're all set")).toBeTruthy();
    expect(live()).toBe("You're all set. 5 of 5 complete.");
    expect(within(panel).queryByRole('button', { name: 'Connect Social' })).toBeNull();
    expect(storage.state().celebrated).toBe(false);

    act(() => { vi.advanceTimersByTime(3300); });
    expect(card()).toBeNull();
    expect(screen.getByRole('button', { name: 'Getting started · 5/5' })).toBeTruthy();
    expect(storage.state()).toMatchObject({ state: 'collapsed', celebrated: true });
    vi.useRealTimers();

    // A later launch of a finished profile just shows the pill, with no new celebration.
    cleanup();
    mount({ storage });
    await act(async () => {});
    expect(screen.getByRole('button', { name: 'Getting started · 5/5' })).toBeTruthy();
    event('hq-show-welcome');
    const reopened = await findCard();
    expect(within(reopened).queryByText("You're all set")).toBeNull();
    expect(within(reopened).getByText('5 of 5')).toBeTruthy();
  });

  it('does not celebrate a profile that was already complete when it launched', async () => {
    world.social = HTTPS; world.work = HTTPS; world.wiki = ['ready'];
    observedStatus.record('social', 'reachable'); observedStatus.record('work', 'reachable');
    mount({ storage: memory({ visited: { social: true, work: true }, used: { palette: true } }) });
    const panel = await findCard();
    await waitFor(() => expect(within(panel).getByText('5 of 5')).toBeTruthy());
    expect(within(panel).queryByText("You're all set")).toBeNull();
  });

  it('only flashes the pill when the last step lands while the panel is collapsed', async () => {
    const storage = nearlyDone(); storage.values[ONBOARDING_KEY] = serializeOnboarding({ state: 'collapsed', visited: { social: true, work: true }, used: {}, celebrated: false });
    mount({ storage });
    await waitFor(() => expect(screen.getByRole('button', { name: 'Getting started · 4/5' })).toBeTruthy());
    event('hq-open-command-palette');
    const finished = screen.getByRole('button', { name: 'Getting started · 5/5' });
    expect(finished.className).toContain('hq-flash');
    expect(card()).toBeNull();
    expect(storage.state().celebrated).toBe(true);
  });
});

describe('docked in the layout', () => {
  it('keeps a wide Work calendar clear on first run, on navigation and after a restart', async () => {
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue({ width: 1208, height: 0, x: 0, y: 0, top: 0, left: 0, right: 1208, bottom: 0, toJSON: () => ({}) });
    const dock = document.createElement('div');
    document.body.appendChild(dock);
    try {
      const view = mount({ dock, domain: 'work', destination: 'calendar' });
      const launcher = await within(dock).findByRole('button', { name: 'Getting started · 0/5' });
      expect(document.querySelector('.gs-card, .gs-anchor .gs-pill')).toBeNull();
      expect(document.querySelector('.gs-anchor')!.hasAttribute('data-docked')).toBe(true);
      expect(view.storage.state()).toMatchObject({ state: 'open', visited: { work: true } });
      expect(document.activeElement).toBe(document.body);

      fireEvent.click(launcher);
      const panel = await findCard();
      const title = within(panel).getByRole('heading', { name: 'Welcome to HQ' });
      expect(document.activeElement).toBe(title);
      within(panel).getByRole('button', { name: 'Open Projects' }).focus();
      event('hq-show-welcome');
      expect(document.activeElement).toBe(title);
      view.update({ destination: 'timeline' });
      expect(card()).toBeNull();
      expect(document.activeElement).toBe(pill());
      view.update({ destination: 'calendar' });
      expect(card()).toBeNull();

      event('hq-show-welcome');
      expect(await findCard()).toBeTruthy();
      view.update({ domain: 'social' });
      expect(card()).toBeNull();
      expect(within(dock).getByRole('button', { name: 'Getting started · 1/5' })).toBeTruthy();
      expect(view.storage.state()).toMatchObject({ state: 'open', visited: { work: true, social: true } });
      view.unmount();
      mount({ dock, domain: 'work', storage: view.storage });
      expect(await within(dock).findByRole('button', { name: 'Getting started · 1/5' })).toBeTruthy();
      expect(card()).toBeNull();
    } finally { dock.remove(); }
  });

  it('opens Projects only on request, returns to the dock and leaves setup progress alone', async () => {
    const dock = document.createElement('div');
    document.body.appendChild(dock);
    try {
      const view = mount({ dock, domain: 'design', fill: true });
      fireEvent.click(await within(dock).findByRole('button', { name: 'Getting started · 0/5' }));
      const projects = within(await findCard()).getByRole('button', { name: 'Open Projects' });
      expect(view.onNavigate).not.toHaveBeenCalled();
      projects.focus();
      fireEvent.click(projects);
      expect(view.onNavigate).toHaveBeenCalledExactlyOnceWith('design', 'projects/projects');
      expect(card()).toBeNull();
      expect(document.activeElement).toBe(within(dock).getByRole('button', { name: 'Getting started · 0/5' }));
      expect(view.storage.state()).toMatchObject({ state: 'open', visited: { design: true }, used: {} });
    } finally { dock.remove(); }
  });

  it('honors hidden state, defers Show until leaving Settings and keeps examples available in restricted preview', async () => {
    const dock = document.createElement('div');
    document.body.appendChild(dock);
    try {
      const view = mount({ dock, domain: 'work', projectsDestination: null, storage: memory({ state: 'hidden' }) });
      expect(card()).toBeNull();
      expect(pill()).toBeNull();
      view.update({ settingsOpen: true });
      event('hq-show-welcome');
      expect(card()).toBeNull();
      expect(pill()).toBeNull();
      view.update({ settingsOpen: false });
      const panel = await findCard();
      expect(document.activeElement).toBe(within(panel).getByRole('heading', { name: 'Welcome to HQ' }));
      expect(within(panel).queryByRole('button', { name: 'Open Projects' })).toBeNull();
      expect(within(panel).getByText(/Open HQ on desktop/)).toBeTruthy();
      fireEvent.click(await within(panel).findByRole('button', { name: 'Open Social' }));
      expect(view.onNavigate).toHaveBeenCalledExactlyOnceWith('social', 'overview');
      expect(card()).toBeNull();
      expect(dock.contains(pill())).toBe(true);
      view.update({ settingsOpen: true });
      expect(pill()).toBeNull();
      view.update({ settingsOpen: false });
      expect(dock.contains(pill())).toBe(true);
    } finally { dock.remove(); }
  });

  it('is a row of the workspace column after the page, never positioned over it, open or folded', async () => {
    const { container } = render(<>
      <ToastViewport hotkey={null} />
      <div className="workspace"><main>Page</main>
        <DataSourcesProvider config={config}><GettingStarted storage={memory()} domain="design" settingsOpen={false} onNavigate={vi.fn()} /></DataSourcesProvider>
      </div>
    </>);
    await findCard();
    const column = container.querySelector('.workspace')!;
    const dock = container.querySelector('.gs-anchor')!;
    expect(dock.parentElement).toBe(column);
    expect(Array.from(column.children).map(child => child.tagName === 'MAIN' ? 'main' : child.className)).toEqual(['main', 'gs-anchor']);
    fireEvent.click(screen.getByRole('button', { name: 'Collapse getting started' }));
    await screen.findByRole('button', { name: /^Getting started · \d\/5$/ });
    expect(container.querySelector('.gs-anchor')).toBe(dock);
    expect(dock.parentElement).toBe(column);
  });

  it('moves the compact launcher to the rail while the open checklist stays in the workspace', async () => {
    const dock = document.createElement('div');
    document.body.appendChild(dock);
    try {
      mount({ dock, fill: true });
      const trigger = await screen.findByRole('button', { name: /^Getting started · \d\/5$/ });
      expect(dock.contains(trigger)).toBe(true);
      expect(document.querySelector('.gs-anchor')?.hasAttribute('data-docked')).toBe(true);
      fireEvent.click(trigger);
      expect((await findCard()).closest('.gs-anchor')).toBeTruthy();
      const collapse = screen.getByRole('button', { name: 'Collapse getting started' });
      collapse.focus();
      fireEvent.click(collapse);
      await waitFor(() => expect(dock.contains(document.activeElement)).toBe(true));
    } finally { dock.remove(); }
  });

  it.each([[1376, 'open'], [696, 'collapsed']] as const)('in a %ipx workspace it rests %s and still takes its own room', async (width, rests) => {
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue({ width, height: 400, x: 0, y: 0, top: 0, left: 0, right: width, bottom: 400, toJSON: () => ({}) });
    mount({ storage: memory({ state: 'open' }) });
    await act(async () => {});
    if (rests === 'open') expect(card()).not.toBeNull(); else expect(card()).toBeNull();
    expect(document.querySelector('.gs-anchor')).not.toBeNull();
    expect(document.querySelector('.gs-anchor')!.hasAttribute('hidden')).toBe(false);
  });

  it('is reopenable from the palette command after it was hidden, and Hide leaves no room taken', async () => {
    const view = mount({ storage: memory({ state: 'open' }) });
    await findCard();
    fireEvent.click(screen.getByRole('button', { name: 'Hide' }));
    await waitFor(() => expect(card()).toBeNull());
    expect(pill()).toBeNull();
    expect(document.querySelector('.gs-card, .gs-pill')).toBeNull();
    event('hq-show-welcome');
    expect(await findCard()).toBeTruthy();
    expect(view.storage.state().state).toBe('open');
  });
});
