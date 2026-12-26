// @vitest-environment happy-dom
import { createElement } from 'react';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import type { ModulePort, ReferenceEnvelope } from '@hq/contracts';
import type { ReferenceProvider } from '@hq/contracts/references';
import { createWorkReferenceProvider } from '@hq/work';
import { createReferencePort, RESOLUTION_MAX_AGE } from './references';
import { App } from './App';
import { selectDesktopProject } from './interactive-runtime';
const envelope: ReferenceEnvelope = { version: 1, domain: 'work', projectId: 'hq-local', kind: 'item', entityId: 'one', title: 'Card', returnDestination: { domain: 'design', destination: 'home' } };
vi.mock('./reference-providers', () => ({ REFERENCE_PROVIDERS: [{ domain: 'work', kinds: ['item'], find: async () => [], resolve: async () => ({ status: 'available', observedAt: new Date().toISOString(), destination: 'item/one' }) }] }));
vi.mock('./modules', () => {
  function Source(props: ModulePort) {
    return createElement('section', {}, createElement('p', {}, `Source ${props.destination}`), createElement('button', { onClick: () => props.navigate('draft/one') }, 'Select source draft'),
      createElement('button', { onClick: () => props.references?.open(envelope, { label: 'Design draft', to: { domain: 'design', destination: props.destination } }) }, 'Open card'),
      createElement('button', { onClick: () => props.references?.open({ ...envelope, projectId: 'elsewhere' }, { label: 'Design draft', to: { domain: 'design', destination: props.destination } }) }, 'Open other project'));
  }
  function Target(props: ModulePort) { return createElement('p', {}, `Target ${props.destination}; return ${props.returnContext?.label ?? 'none'}; project ${props.context.id}`); }
  return { DOMAIN_LABELS: { design: 'Design', social: 'Social', work: 'Work', wiki: 'Wiki' }, MODULES: { design: Source, social: Target, work: Target, wiki: Target }, MODULE_PRESENTATION: {} };
});
afterEach(() => { cleanup(); localStorage.clear(); vi.restoreAllMocks(); });
function provider(resolve = vi.fn(async () => ({ status: 'available' as const, observedAt: new Date(1000).toISOString(), destination: 'item/one' }))) {
  return { domain: 'work' as const, kinds: ['item'], find: vi.fn(async () => [envelope, envelope]), resolve } satisfies ReferenceProvider;
}
it('aggregates read-only providers, deduplicates, caches per identity, and refreshes stale observations', async () => {
  let now = 1000; const p = provider(), open = vi.fn(), notice = vi.fn(); const port = createReferencePort([p], { projectId: () => 'hq-local', open, notice }, () => now);
  expect(await port.find('Card', { projectId: 'hq-local', limit: 10 })).toEqual([envelope]);
  await port.resolve(envelope); await port.resolve(envelope); expect(p.resolve).toHaveBeenCalledTimes(1);
  now += RESOLUTION_MAX_AGE + 1; expect((await port.resolve(envelope)).status).toBe('unknown'); expect(p.resolve).toHaveBeenCalledTimes(2);
  expect(open).not.toHaveBeenCalled();
});
it('a failed or inconclusive resolution is not cached, so the next resolve asks the provider again', async () => {
  let failing = true;
  const p = provider(vi.fn(async () => { if (failing) throw new Error('transient'); return { status: 'available' as const, observedAt: new Date(1000).toISOString(), destination: 'item/one' }; }));
  const port = createReferencePort([p], { projectId: () => 'hq-local', open: vi.fn(), notice: vi.fn() }, () => 1000);
  expect((await port.resolve(envelope)).status).toBe('unavailable');
  failing = false;
  expect((await port.resolve(envelope)).status).toBe('available'); expect(p.resolve).toHaveBeenCalledTimes(2);
  await port.resolve(envelope); expect(p.resolve).toHaveBeenCalledTimes(2);
  const inconclusive = { domain: 'work' as const, kinds: ['item'], find: vi.fn(async () => []), resolve: vi.fn(async () => ({ status: 'unknown' as const, observedAt: new Date(1000).toISOString() })) } satisfies ReferenceProvider;
  const second = createReferencePort([inconclusive], { projectId: () => 'hq-local', open: vi.fn(), notice: vi.fn() }, () => 1000);
  await second.resolve(envelope); await second.resolve(envelope); expect(inconclusive.resolve).toHaveBeenCalledTimes(2);
});
it('unknown kinds and mismatched projects remain read-only and never call a provider', () => {
  const p = provider(), open = vi.fn(), notice = vi.fn(), port = createReferencePort([p], { projectId: () => 'hq-local', open, notice });
  const back = { label: 'Source', to: envelope.returnDestination };
  port.open({ ...envelope, projectId: 'other' }, back); port.open({ ...envelope, kind: 'missing-kind' }, back);
  expect(open).not.toHaveBeenCalled(); expect(p.resolve).not.toHaveBeenCalled(); expect(notice).toHaveBeenCalledTimes(2);
});
it('opens a Work card when the Planner runs on a computer whose clock is a little ahead', async () => {
  const now = Date.parse('2026-10-21T16:00:00.000Z');
  const item = { id: 'one', title: 'Card', revision: 1, archived_at: null };
  const work = createWorkReferenceProvider('hq-local',
    { snapshot: async () => ({ items: [item], observedAt: new Date(now + 250).toISOString() }) as never }, () => new Date(now));
  const open = vi.fn(), notice = vi.fn();
  const port = createReferencePort([work], { projectId: () => 'hq-local', open, notice }, () => now);
  port.open(envelope, { label: 'Source', to: envelope.returnDestination });
  await waitFor(() => expect(open.mock.calls.length + notice.mock.calls.length).toBe(1), { interval: 5 });
  expect(notice).not.toHaveBeenCalled();
  expect(open.mock.calls[0]![1]).toBe('item/one');
});
it('a pending reference cannot navigate after the user cancels it', async () => {
  let release!: (value: { status: 'available'; observedAt: string; destination: string }) => void;
  const p = provider(vi.fn(() => new Promise(r => { release = r; }))), open = vi.fn();
  const port = createReferencePort([p], { projectId: () => 'hq-local', open, notice: vi.fn() }, () => 1000);
  port.open(envelope, { label: 'Source', to: envelope.returnDestination }); port.cancelOpen();
  release({ status: 'available', observedAt: new Date(1000).toISOString(), destination: 'item/one' });
  await new Promise(r => setTimeout(r, 0)); expect(open).not.toHaveBeenCalled();
});
function mount() {
  Object.defineProperty(window, 'matchMedia', { configurable: true, value: () => ({ matches: false, addEventListener() {}, removeEventListener() {} }) });
  return render(createElement(App));
}
const FAST = { interval: 5 };
it('App reference open/Back restores the source domain and navigation state while preserving module remount semantics', async () => {
  mount(); fireEvent.click(screen.getByRole('button', { name: 'Select source draft' }));
  fireEvent.click(screen.getByRole('button', { name: 'Open card' }));
  await screen.findByText(/^Target item\/one; return Design draft;/, undefined, FAST);
  fireEvent.click(screen.getByRole('button', { name: 'Back to Design draft' }));
  expect(screen.getByText('Source draft/one')).toBeTruthy();
  expect(screen.getByRole('button', { name: /^Design$/ }).getAttribute('aria-current')).toBe('page');
});
it('App project mismatch displays a read-only notice without navigation', async () => {
  mount(); fireEvent.click(screen.getByRole('button', { name: 'Open other project' }));
  await waitFor(() => expect(screen.getByLabelText('Read-only reference').textContent).toContain('elsewhere'), FAST);
  expect(screen.queryByText(/^Target item\/one; return Design draft;/)).toBeNull();
});
/** OD-3: Social and Work stay workspace-scoped (`hq-local`); a Design project switch must not make them read-only. */
function scoped<D extends 'work' | 'design'>(domain: D, kind: string, projectOf: (scope: string) => string | null) {
  return {
    domain, kinds: [kind],
    find: vi.fn(async (_query: string, scope: { projectId: string }) => {
      const projectId = projectOf(scope.projectId);
      return projectId ? [{ ...envelope, domain, kind, projectId, entityId: `${domain}-one` }] : [];
    }),
    resolve: vi.fn(async (target: ReferenceEnvelope) => ({ status: 'available' as const, observedAt: new Date(1000).toISOString(), targetProjectId: target.projectId, destination: `${kind}/one` })),
  } satisfies ReferenceProvider;
}
it('workspace-scoped Work references stay current after a Design project switch; other projects stay read-only', async () => {
  let project = 'hq-local';
  // Like the real providers: Work answers only for the workspace scope, Design for the project it is asked about.
  const work = scoped('work', 'item', scope => scope === 'hq-local' ? 'hq-local' : null);
  const design = scoped('design', 'section', scope => scope);
  const open = vi.fn(), notice = vi.fn();
  const port = createReferencePort([design, work], { projectId: () => project, open, notice }, () => 1000);
  project = 'design-b';
  const found = await port.find('Card', { projectId: 'design-b', limit: 10 });
  expect(found.map(item => [item.domain, item.projectId])).toEqual([['design', 'design-b'], ['work', 'hq-local']]);
  const back = { label: 'Source', to: envelope.returnDestination };
  port.open(envelope, back);
  await waitFor(() => expect(open).toHaveBeenCalledOnce(), FAST);
  expect(open.mock.calls[0]![1]).toBe('item/one'); expect(notice).not.toHaveBeenCalled();
  port.open({ ...envelope, domain: 'design', kind: 'section', projectId: 'design-a' }, back);
  port.open({ ...envelope, domain: 'design', kind: 'section', projectId: 'hq-local' }, back);
  port.open({ ...envelope, projectId: 'other' }, back);
  expect(design.resolve).not.toHaveBeenCalled();
  expect(notice).toHaveBeenCalledTimes(3); expect(open).toHaveBeenCalledOnce();
});
const wikiPage: ReferenceEnvelope = {
  ...envelope, domain: 'wiki', kind: 'page', entityId: 'bl/index.md', title: 'Home',
  returnDestination: { domain: 'wiki', destination: 'page/bl/index.md' },
};
const fromCard = { label: 'Card', to: { domain: 'work', destination: 'item/one' } } as const;
it('keeps foreign Wiki envelopes out of the local provider even when their project is selected', async () => {
  const wiki = { domain: 'wiki' as const, kinds: ['page'], find: vi.fn(), resolve: vi.fn() };
  const open = vi.fn(), notice = vi.fn();
  const port = createReferencePort([wiki], { projectId: () => 'design-b', open, notice });
  for (const foreign of [{ ...wikiPage, projectId: 'design-b' }, { ...wikiPage, workspaceId: 'elsewhere' }]) {
    expect((await port.resolve(foreign)).status).toBe('unknown');
    port.open(foreign, fromCard);
  }
  await waitFor(() => expect(notice).toHaveBeenCalledTimes(2), FAST);
  expect(wiki.resolve).not.toHaveBeenCalled();
  expect(open).not.toHaveBeenCalled();
});
it.each([
  { destination: 'page/appdev/index.md' },
  { destination: 'page/bl/other.md' },
  { targetProjectId: 'design-b' },
  { observedAt: new Date(0).toISOString() },
])('rejects a mismatched or stale Wiki page resolution %o', async override => {
  const now = RESOLUTION_MAX_AGE + 1;
  const resolve = vi.fn(async () => ({ status: 'available' as const, observedAt: new Date(now).toISOString(), destination: 'page/bl/index.md', ...override }));
  const open = vi.fn(), notice = vi.fn();
  const port = createReferencePort([{ domain: 'wiki', kinds: ['page'], find: vi.fn(), resolve }], { projectId: () => 'design-b', open, notice }, () => now);
  port.open(wikiPage, fromCard);
  await waitFor(() => expect(notice).toHaveBeenCalledOnce(), FAST);
  expect(resolve).toHaveBeenCalledOnce();
  expect(open).not.toHaveBeenCalled();
});
it('App keeps Work references openable after a Design project switch and gives Work the workspace scope', async () => {
  mount();
  act(() => selectDesktopProject({ id: 'design-b', label: 'Design B', navigation: 'preserve-design' }));
  fireEvent.click(await screen.findByRole('button', { name: 'Open card' }, FAST));
  expect(await screen.findByText('Target item/one; return Design draft; project hq-local', undefined, FAST)).toBeTruthy();
  expect(screen.queryByLabelText('Read-only reference')).toBeNull();
});
