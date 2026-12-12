import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { ToastStoreProvider, createToastStore, type ToastStore } from '@hq/ui';
import type { WikiAdminTransport } from '@hq/contracts/wiki-admin';
import { createWikiDomain } from '@hq/wiki';
import { createSyntheticService, indexStatus, SOURCES } from '../../../../modules/wiki/ui/fixtures/synthetic.ts';
import { POLL_LIMIT_MS, WikiPanel } from './WikiPanel';
import { subscribeWikiChanges } from './wiki-changes';

type State = 'ready' | 'stale' | 'indexing' | 'index-unavailable' | 'source-unavailable' | 'not-configured';
const status = (bl: State, appdev: State = 'not-configured') => ({ revision: 'a'.repeat(64), sources: [{ namespace: 'bl', state: bl }, { namespace: 'appdev', state: appdev }] });
const ok = (value: unknown) => ({ ok: true, value });
const NO_BRIDGE = "Native Wiki management isn't available in this window.";

beforeEach(() => { vi.useFakeTimers(); });
afterEach(() => { cleanup(); vi.useRealTimers(); });

function mount(call: ReturnType<typeof vi.fn> | undefined) {
  const store: ToastStore = createToastStore();
  const admin = call ? { call } as unknown as WikiAdminTransport : undefined;
  const view = render(<ToastStoreProvider store={store}><WikiPanel headingId="wiki-heading" {...(admin ? { admin } : {})} selected={false} /></ToastStoreProvider>);
  return { store, view };
}
const settle = (ms = 0) => act(async () => { await vi.advanceTimersByTimeAsync(ms); });
const statusCalls = (call: ReturnType<typeof vi.fn>) => call.mock.calls.filter(([route]) => route === 'status').length;

it('reads the status every two seconds while a repository is indexing and stops once none is', async () => {
  const responses = [status('indexing'), status('indexing'), status('ready')];
  const call = vi.fn(async (route: string) => route === 'status' ? ok(responses.shift() ?? status('ready')) : ok(status('ready')));
  const { store } = mount(call);
  await settle();
  expect(statusCalls(call)).toBe(1);
  expect(screen.getAllByText('Indexing').length).toBeGreaterThan(0);
  await settle(1999); expect(statusCalls(call)).toBe(1);
  await settle(1); expect(statusCalls(call)).toBe(2);
  await settle(2000); expect(statusCalls(call)).toBe(3);
  expect(screen.getAllByText('Ready').length).toBeGreaterThan(0);
  expect(store.getSnapshot()).toEqual([expect.objectContaining({ tone: 'success', title: 'BusinessLessons reindexed' })]);
  expect(document.getElementById('wiki-bl')?.classList.contains('hq-flash')).toBe(true);
  await settle(20_000);
  expect(statusCalls(call)).toBe(3);
});

it('does not poll when nothing is indexing', async () => {
  const call = vi.fn(async () => ok(status('ready', 'stale')));
  mount(call);
  await settle();
  await settle(30_000);
  expect(call).toHaveBeenCalledOnce();
});

it('stops polling after two minutes and says the index is not updating, with a Check action', async () => {
  const call = vi.fn(async () => ok(status('indexing')));
  mount(call);
  await settle();
  await settle(POLL_LIMIT_MS - 1);
  expect(screen.queryByText('Still indexing')).toBeNull();
  await settle(1);
  const stalled = statusCalls(call);
  expect(stalled).toBeGreaterThan(30);
  const indicator = screen.getByText('Still indexing').closest('[role]') ?? screen.getByText('Still indexing').parentElement!;
  expect(indicator.textContent).toContain('not updating');
  expect(screen.getByRole('button', { name: 'Check' })).toBeTruthy();
  await settle(30_000);
  expect(statusCalls(call)).toBe(stalled);
});

it('stops polling when the page closes', async () => {
  const call = vi.fn(async () => ok(status('indexing')));
  const { view } = mount(call);
  await settle();
  await settle(2000);
  const before = statusCalls(call);
  view.unmount();
  await settle(20_000);
  expect(statusCalls(call)).toBe(before);
});

it('announces an indexing run that ends in failure and keeps the problem on the row', async () => {
  const responses = [status('indexing'), status('index-unavailable')];
  const call = vi.fn(async () => ok(responses.shift() ?? status('index-unavailable')));
  const { store } = mount(call);
  await settle(); await settle(2000);
  expect(store.getSnapshot()).toEqual([expect.objectContaining({ tone: 'danger', title: "Couldn't finish indexing BusinessLessons" })]);
  const row = document.getElementById('wiki-bl')!;
  expect(within(row).getByText("Couldn't finish indexing BusinessLessons")).toBeTruthy();
});

it('starts one reindex per activation, marks the row busy and explains why the other actions wait', async () => {
  let finish!: (value: unknown) => void;
  const call = vi.fn((route: string) => route === 'reindex' ? new Promise(resolve => { finish = resolve; }) : Promise.resolve(ok(status('ready', 'ready'))));
  const { store } = mount(call);
  await settle();
  const reindex = screen.getByRole('button', { name: 'Reindex BusinessLessons' });
  fireEvent.click(reindex); fireEvent.click(reindex);
  await settle();
  expect(call.mock.calls.filter(([route]) => route === 'reindex')).toHaveLength(1);
  expect(reindex.getAttribute('aria-busy')).toBe('true');
  expect(within(document.getElementById('wiki-bl')!).getAllByText('Reindexing').some(element => !element.closest('button'))).toBe(true);
  const other = screen.getByRole('button', { name: 'Reindex App Development' });
  expect(other.getAttribute('aria-disabled')).toBe('true');
  expect(document.getElementById(other.getAttribute('aria-describedby')!)?.textContent).toBe('Another action is in progress.');
  await act(async () => { finish(ok(status('ready', 'ready'))); await vi.advanceTimersByTimeAsync(0); });
  expect(store.getSnapshot()).toEqual([expect.objectContaining({ tone: 'success', title: 'BusinessLessons reindexed' })]);
  expect(reindex.getAttribute('aria-busy')).toBeNull();
});

it('keeps a refused reindex visible on its row, once: the notice stays and no toast repeats it', async () => {
  const call = vi.fn(async (route: string) => route === 'reindex' ? { ok: false, kind: 'source-unavailable' } : ok(status('ready')));
  const { store } = mount(call);
  await settle();
  fireEvent.click(screen.getByRole('button', { name: 'Reindex BusinessLessons' }));
  await settle();
  const row = document.getElementById('wiki-bl')!;
  expect(within(row).getByText("Couldn't reindex BusinessLessons")).toBeTruthy();
  expect(within(row).getByText(/Nothing was changed/)).toBeTruthy();
  expect(store.getSnapshot()).toEqual([]);
  await settle(60_000);
  expect(within(row).getByText("Couldn't reindex BusinessLessons")).toBeTruthy();
  expect(store.getSnapshot()).toEqual([]);
});

it('shows skeleton rows while the first status loads', async () => {
  const call = vi.fn(() => new Promise(() => {}));
  mount(call);
  const panel = document.getElementById('settings-wiki')!;
  expect(panel.getAttribute('aria-busy')).toBe('true');
  expect(within(panel).queryAllByRole('button')).toHaveLength(0);
  await settle(5000);
});

it('shows a full-panel error only for a failed first load, and Try again recovers', async () => {
  let answer: unknown = { ok: false, kind: 'unavailable' };
  const call = vi.fn(async () => answer);
  mount(call);
  await settle();
  expect(screen.getByText('Local Wiki settings are unavailable')).toBeTruthy();
  answer = ok(status('ready'));
  fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
  await settle();
  expect(screen.queryByText('Local Wiki settings are unavailable')).toBeNull();
  expect(screen.getByRole('button', { name: 'Reindex BusinessLessons' })).toBeTruthy();
});

it('keeps the rows and states why each action is unavailable when native management is missing', async () => {
  mount(undefined);
  await settle();
  expect(screen.getAllByText(NO_BRIDGE).length).toBeGreaterThan(0);
  for (const name of ['Reindex BusinessLessons', 'Change repository for BusinessLessons', 'Remove BusinessLessons…', 'Recheck Local Wiki sources', 'Import source profile…']) {
    const button = screen.getByRole('button', { name });
    expect(button.getAttribute('aria-disabled')).toBe('true');
    button.focus();
    expect(document.activeElement).toBe(button);
    expect(document.getElementById(button.getAttribute('aria-describedby')!)?.textContent).toBe(NO_BRIDGE);
  }
});

it('guides a first-time setup with an import step and no repository actions', async () => {
  const call = vi.fn(async () => ok(status('not-configured')));
  mount(call);
  await settle();
  const guide = screen.getByRole('group', { name: 'Set up Local Wiki' });
  expect(within(guide).getByText('Set up your first repository')).toBeTruthy();
  expect(within(guide).getAllByRole('listitem')).toHaveLength(3);
  expect(within(guide).getByRole('button', { name: 'Import source profile…' })).toBeTruthy();
  expect(screen.queryByRole('button', { name: /^Reindex/ })).toBeNull();
  expect(screen.getAllByRole('button', { name: /^Set up/ }).length).toBeGreaterThanOrEqual(2);
});

it('recovers a failed indexing read without showing a current status or starting a second index', async () => {
  const call = vi.fn()
    .mockResolvedValueOnce(ok(status('indexing')))
    .mockResolvedValueOnce({ ok: false, kind: 'unavailable' })
    .mockResolvedValue(ok(status('ready')));
  mount(call);
  await settle();
  await settle(2000);
  expect(screen.getByText('Wiki status is out of date')).toBeTruthy();
  const row = within(document.getElementById('wiki-bl')!);
  expect(row.getByText('Last known')).toBeTruthy();
  fireEvent.click(row.getByRole('button', { name: 'Reindex BusinessLessons' }));
  fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
  await settle();
  expect(row.getByText('Ready')).toBeTruthy();
  expect(screen.queryByText('Wiki status is out of date')).toBeNull();
  expect(call.mock.calls.map(([route]) => route)).toEqual(['status', 'status', 'status']);
});

it('offers recovery from a silent first read and ignores its late answer', async () => {
  let finish!: (value: unknown) => void;
  const call = vi.fn().mockImplementationOnce(() => new Promise(resolve => { finish = resolve; }))
    .mockResolvedValue(ok(status('ready')));
  mount(call);
  await settle(10_000);
  fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
  await settle();
  finish(ok(status('not-configured')));
  await settle();
  expect(screen.getByText('Ready')).toBeTruthy();
  expect(screen.queryByText('Set up your first repository')).toBeNull();
});

it('does not offer to save a different repository when a named setup imports the wrong profile', async () => {
  const call = vi.fn(async (route: string) => route === 'importProfile'
    ? ok({ namespace: 'appdev', token: 'selection', label: 'app.git' }) : ok(status('not-configured')));
  mount(call);
  await settle();
  fireEvent.click(screen.getByRole('button', { name: 'Set up BusinessLessons' }));
  await settle();
  expect(screen.getByText('This profile is for App Development')).toBeTruthy();
  expect(screen.queryByRole('button', { name: 'Save source' })).toBeNull();
  expect(call.mock.calls.map(([route]) => route)).toEqual(['status', 'importProfile']);
});

it('lets a profile use its current folder or a chosen replacement and saves only the final token', async () => {
  const call = vi.fn(async (route: string, _params: unknown) => {
    if (route === 'importProfile') return ok({ namespace: 'bl', token: 'original', label: 'first.git' });
    if (route === 'chooseRepository') return ok({ namespace: 'bl', token: 'replacement', label: 'next.git' });
    return ok(status(route === 'saveSource' ? 'indexing' : 'not-configured'));
  });
  mount(call);
  await settle();
  fireEvent.click(screen.getByRole('button', { name: 'Import source profile…' }));
  await settle();
  const save = screen.getByRole('button', { name: 'Save source' });
  expect(document.activeElement).toBe(save);
  fireEvent.click(screen.getByRole('button', { name: 'Choose repository…' }));
  await settle();
  expect(call).toHaveBeenCalledWith('chooseRepository', { namespace: 'bl', token: 'original' });
  expect(screen.getByText('Selected BusinessLessons: next.git')).toBeTruthy();
  expect(call.mock.calls.some(([route]) => route === 'saveSource')).toBe(false);
  fireEvent.click(save);
  await settle();
  expect(call).toHaveBeenCalledWith('saveSource', { expectedRevision: 'a'.repeat(64), token: 'replacement' });
  expect(screen.getByText('Indexing')).toBeTruthy();
});

it('updates the mounted setup gate on first save and on a removal confirmed after Settings closes', async () => {
  let state: State = 'not-configured';
  let finishRemoval!: () => void;
  const building = { ...SOURCES.bl, indexedAt: null, freshness: {
    ...SOURCES.bl.freshness, graph: { state: 'indexing', indexedCommit: null },
  } };
  const service = {
    ...createSyntheticService(),
    listSources: async () => ok(state === 'ready' ? [SOURCES.bl] : state === 'indexing' ? [building] : []),
    indexStatus: async () => ok({ namespaces: state === 'ready' ? indexStatus().namespaces.slice(0, 1)
      : state === 'indexing' ? [{ namespace: 'bl', state: 'building', source: building, pageCount: 0 }] : [] }),
  };
  const wiki = createWikiDomain({ getPort: () => service });
  const stop = subscribeWikiChanges(wiki.sourcesChanged);
  const call = vi.fn(async (route: string) => {
    if (route === 'importProfile') return ok({ namespace: 'bl', token: 'selection', label: 'example.git' });
    if (route === 'saveSource') state = 'indexing';
    if (route === 'recheck') state = 'ready';
    if (route === 'removeSource') {
      await new Promise<void>(resolve => { finishRemoval = resolve; });
      state = 'not-configured';
    }
    return ok(status(state));
  });
  try {
    const { view } = mount(call);
    const reader = render(<wiki.Component context={{ id: 'sample', name: 'Sample' }} appearance="light" destination="home"
      desktop={{ platform: 'browser', versions: { electron: null } }} navigate={vi.fn()} />);
    await settle();
    expect(within(reader.container).getByRole('region', { name: 'Set up the Wiki' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Import source profile…' }));
    await settle();
    fireEvent.click(screen.getByRole('button', { name: 'Save source' }));
    await settle();
    const home = within(reader.container).getByRole('region', { name: 'Home' });
    expect(home.querySelector('.wiki-card[data-namespace="bl"] [data-index-state="building"]')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Recheck Local Wiki sources' }));
    await settle();
    expect(within(reader.container).getByRole('region', { name: 'Home' })).toBe(home);
    expect(reader.container.querySelector('.wiki-card[data-namespace="bl"] [data-index-state="ready"]')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Remove BusinessLessons…' }));
    fireEvent.click(screen.getByRole('button', { name: 'Remove source' }));
    await settle();
    view.unmount();
    await act(async () => { finishRemoval(); await vi.advanceTimersByTimeAsync(0); });
    expect(within(reader.container).getByRole('region', { name: 'Set up the Wiki' })).toBeTruthy();
    expect(reader.container.querySelector('.wiki-card[data-namespace]')).toBeNull();
  } finally { stop(); }
});

it('signals an identical-status save and an adopted revision, ignoring unrelated connection events and refusals', async () => {
  let refused = true;
  const call = vi.fn(async (route: string) => {
    if (route === 'chooseRepository') return ok({ namespace: 'bl', token: 'selection', label: 'example.git' });
    if (route === 'saveSource' && refused) return { ok: false, kind: 'source-unavailable' };
    if (route === 'recheck') return ok({ ...status('ready'), revision: 'b'.repeat(64) });
    return ok(status('ready'));
  });
  const changes = vi.fn();
  const stop = subscribeWikiChanges(changes);
  try {
    mount(call);
    await settle();
    window.dispatchEvent(new Event('hq-connections-changed'));
    const save = async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Change repository for BusinessLessons' }));
      await settle();
      fireEvent.click(screen.getByRole('button', { name: 'Save source' }));
      await settle();
    };
    await save();
    expect(changes).not.toHaveBeenCalled();
    refused = false;
    await save();
    expect(changes.mock.calls).toEqual([[{ changed: ['bl'], configured: ['bl'] }]]);
    fireEvent.click(screen.getByRole('button', { name: 'Recheck Local Wiki sources' }));
    await settle();
    expect(changes).toHaveBeenLastCalledWith({ changed: ['bl', 'appdev'], configured: ['bl'] });
  } finally { stop(); }
});
