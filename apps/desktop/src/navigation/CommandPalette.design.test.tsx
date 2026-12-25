import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { DOMAIN_IDS, type ReferenceEnvelope } from '@hq/contracts';
import { projectId, versionId, viewId } from '../../../../modules/design/projects/src/ids.ts';
import type { DesignQuickOpen } from '../design-search';
import { CommandPalette } from './CommandPalette';
import { buildGroups, flattenRows, SEARCH_DEBOUNCE_MS } from './search';

const context = { id: 'hq-local', name: 'Local projects' };
const project = { projectId: projectId('private-project-id'), title: 'Storefront' };
const version = { projectId: project.projectId, projectName: project.title, viewId: viewId('private-view-id'),
  versionId: versionId('private-version-id'), ordinal: 3, title: 'Checkout — Winter release' };
const destinations = { design: 'review/canvas', social: 'library', work: 'board', wiki: 'home' };
const type = (value: string) => fireEvent.change(screen.getByRole('combobox'), { target: { value } });
const key = (value: string) => fireEvent.keyDown(screen.getByRole('combobox'), { key: value });

function mount(overrides: Partial<DesignQuickOpen> = {}, find = vi.fn(async (): Promise<readonly ReferenceEnvelope[]> => [])) {
  const source: DesignQuickOpen = {
    subscribe: () => () => {}, snapshot: () => 0, open: vi.fn(async () => {}),
    list: vi.fn(async () => ({ items: [project, version], partial: false })), links: vi.fn(async () => []),
    ...overrides,
  };
  const onNavigate = vi.fn();
  const openReference = vi.fn();
  const setItem = vi.fn();
  render(<CommandPalette domain="work" destinations={destinations} settingsOpen={false} projectId={context.id}
    appearance="system" mac={false} references={{ find, open: openReference }} designQuickOpen={{ source, context }}
    storage={{ getItem: () => null, setItem }} onNavigate={onNavigate} onOpenSettings={vi.fn()} onAppearance={vi.fn()} />);
  fireEvent.keyDown(document.body, { key: 'k', ctrlKey: true });
  return { source, find, onNavigate, openReference, setItem };
}

beforeEach(() => document.documentElement.setAttribute('data-hq-motion', 'reduce'));
afterEach(() => { cleanup(); vi.useRealTimers(); document.documentElement.removeAttribute('data-hq-motion'); });

it('debounces once, searches Design once, and opens the pinned screen through the existing Projects route', async () => {
  vi.useFakeTimers();
  const { source, find, onNavigate, openReference, setItem } = mount();
  type('s');
  await act(async () => { await vi.advanceTimersByTimeAsync(SEARCH_DEBOUNCE_MS); });
  expect(source.list).not.toHaveBeenCalled();
  type('store'); type('storefront checkout v3');
  await act(async () => { await vi.advanceTimersByTimeAsync(SEARCH_DEBOUNCE_MS); });
  expect(source.list).toHaveBeenCalledOnce();
  expect(source.links).toHaveBeenCalledOnce();
  // One read per other domain, so none of them waits for another.
  expect(find.mock.calls).toEqual(DOMAIN_IDS.filter(domain => domain !== 'design')
    .map(domain => ['storefront checkout v3', { projectId: context.id, domains: [domain], limit: 20 }]));
  const list = screen.getByRole('group', { name: 'In Design' });
  const result = within(list).getByRole('option', { name: 'Checkout — Winter release Storefront · v3' });
  expect(result.getAttribute('aria-selected')).toBe('true');
  expect(list.textContent).not.toContain('private-');
  expect(source.open).not.toHaveBeenCalled();
  await act(async () => { key('Enter'); });
  expect(source.open).toHaveBeenCalledWith(context, expect.objectContaining(version), expect.anything());
  expect(onNavigate).toHaveBeenCalledExactlyOnceWith('design', 'projects/projects');
  expect(openReference).not.toHaveBeenCalled();
  expect(setItem).not.toHaveBeenCalled();
  expect(screen.queryByRole('dialog')).toBeNull();
});

it('keeps local matches usable during slow searches and reports partial coverage even when they match', async () => {
  vi.useFakeTimers();
  const { onNavigate, source } = mount({
    list: async () => ({ items: [project], partial: true }),
    links: async () => { throw new Error('private failure'); },
  }, vi.fn(() => new Promise<readonly ReferenceEnvelope[]>(() => {})));
  type('storefront');
  await act(async () => { await vi.advanceTimersByTimeAsync(SEARCH_DEBOUNCE_MS); });
  const result = screen.getByRole('option', { name: 'Storefront Design project' });
  expect(screen.getByText(/Some Design projects or screen versions/u).textContent).toContain('Some Design requests');
  expect(screen.getByRole('dialog').textContent).not.toContain('private failure');
  await act(async () => { fireEvent.click(result); await vi.advanceTimersByTimeAsync(0); });
  expect(onNavigate).toHaveBeenCalledWith('design', 'projects/projects');
  expect(source.open).toHaveBeenCalledWith(context, project, expect.anything());
});

it('lists a Work card while Social is still not answering, and says a source was slow', async () => {
  vi.useFakeTimers();
  const card: ReferenceEnvelope = { version: 1, domain: 'work', projectId: context.id, kind: 'item', entityId: 'one',
    title: 'Storefront copy', returnDestination: { domain: 'work', destination: 'item/one' } };
  // Like the shell's port: one call asks its domains in turn, so it waits for the slowest.
  const find = vi.fn((_query: string, scope: { domains?: readonly string[] }): Promise<readonly ReferenceEnvelope[]> =>
    scope.domains?.includes('social') ? new Promise(() => {}) : Promise.resolve(scope.domains?.includes('work') ? [card] : []));
  mount({ list: async () => ({ items: [], partial: false }) }, find as never);
  type('storefront');
  await act(async () => { await vi.advanceTimersByTimeAsync(SEARCH_DEBOUNCE_MS); });
  expect(screen.getByRole('option', { name: 'Storefront copy Work card' })).toBeTruthy();
  await act(async () => { await vi.advanceTimersByTimeAsync(2_000); });
  expect(screen.getByRole('option', { name: 'Storefront copy Work card' })).toBeTruthy();
  expect(screen.getByText('Some sources took too long to respond.')).toBeTruthy();
});

it('does not claim an empty search was complete after a deadline or publish a late result', async () => {
  vi.useFakeTimers();
  let finish!: (result: Awaited<ReturnType<DesignQuickOpen['list']>>) => void;
  mount({ list: () => new Promise(done => { finish = done; }) });
  type('storefront');
  await act(async () => { await vi.advanceTimersByTimeAsync(2_000); });
  expect(screen.getByText('Some sources took too long to respond.')).toBeTruthy();
  expect(screen.queryByText(/Nothing in HQ matches/u)).toBeNull();
  await act(async () => finish({ items: [project], partial: false }));
  expect(screen.queryByRole('option', { name: 'Storefront Design project' })).toBeNull();
  expect(screen.getByRole('option', { name: /Search Wiki/u })).toBeTruthy();
});

it('does not open a stale selection or leave the palette on an error, and Escape cancels a pending open', async () => {
  vi.useFakeTimers();
  let resolve!: () => void;
  const open = vi.fn<DesignQuickOpen['open']>().mockRejectedValueOnce(new Error('Gone'))
    .mockImplementationOnce(() => new Promise<void>(done => { resolve = done; }));
  const { onNavigate } = mount({ open });
  type('checkout winter');
  await act(async () => { await vi.advanceTimersByTimeAsync(SEARCH_DEBOUNCE_MS); });
  expect(screen.getByRole('option', { name: /Checkout — Winter/u })).toBeTruthy();
  await act(async () => { key('Enter'); await vi.advanceTimersByTimeAsync(0); });
  expect(screen.getByText(/Could not open this selection/u)).toBeTruthy();
  expect(document.activeElement).toBe(screen.getByRole('combobox'));
  key('Enter'); key('Enter');
  expect(open).toHaveBeenCalledTimes(2);
  key('Escape');
  expect(open.mock.calls[1]![2].aborted).toBe(true);
  await act(async () => resolve());
  expect(onNavigate).not.toHaveBeenCalled();
});

it('removes durable results on sample entry and excludes the ordinary Design scan there too', async () => {
  vi.useFakeTimers();
  let sample = false;
  let notify = () => {};
  const { source, find } = mount({ subscribe: listener => { notify = listener; return () => {}; }, snapshot: () => sample ? 'sample' : 0 });
  type('checkout');
  await act(async () => { await vi.advanceTimersByTimeAsync(SEARCH_DEBOUNCE_MS); });
  expect(screen.getByRole('option', { name: /Checkout — Winter/u })).toBeTruthy();
  act(() => { sample = true; notify(); });
  expect(screen.queryByRole('option', { name: /Checkout — Winter/u })).toBeNull();
  type('checkout');
  await act(async () => { await vi.advanceTimersByTimeAsync(SEARCH_DEBOUNCE_MS); });
  expect(screen.getByText('Leave the sample workspace to search saved Design projects.')).toBeTruthy();
  expect(source.list).toHaveBeenCalledOnce();
  expect(source.links).toHaveBeenCalledOnce();
  const searched = DOMAIN_IDS.filter(d => d !== 'design');
  expect(find.mock.calls.slice(-searched.length)).toEqual(searched.map(domain => ['checkout', expect.objectContaining({ domains: [domain] })]));
  expect(find).not.toHaveBeenCalledWith(expect.anything(), expect.objectContaining({ domains: expect.arrayContaining(['design']) }));
  expect(screen.queryByText(/Nothing in HQ matches/u)).toBeNull();
});

it('keeps current-domain priority and distinct targets with identical version IDs under the shared limit', () => {
  const work: ReferenceEnvelope = { version: 1, domain: 'work', projectId: context.id, kind: 'item', entityId: 'one',
    title: 'Checkout copy', returnDestination: { domain: 'work', destination: 'board' } };
  const saved = Array.from({ length: 21 }, (_, i) => ({ ...version, projectId: projectId(`p-${i}`) }));
  const rows = flattenRows(buildGroups({ query: 'checkout', commands: [], currentDomain: 'work', results: [work], saved }));
  expect(rows[0]?.action).toEqual({ type: 'open-reference', envelope: work });
  expect(rows.at(-1)?.id).toBe('search:wiki');
  expect(new Set(rows.map(row => row.id)).size).toBe(21);
  expect(rows).toHaveLength(21);
});
