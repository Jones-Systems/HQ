import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { webcrypto } from 'node:crypto';
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { createDesignComposition } from '../../../modules/design/app/index.ts';
import { createBridgeWorkspaceDocuments } from '../../../modules/design/app/compose/bridge-documents.ts';
import { createMemoryTransport } from '../../../modules/design/app/compose/sample/memory-transport.ts';
import { SAMPLE_PROJECT } from '../../../modules/design/app/compose/sample/index.ts';
import { PresentationShell } from './PresentationShell';
import { navigationKey } from './state';

const other = () => <div>Other domain</div>;
const rail = () => within(screen.getByRole('complementary', { name: 'HQ navigation' }));
const stored = () => JSON.parse(window.localStorage.getItem(navigationKey('hq-local'))!).destinations.design;

async function mount() {
  const memory = createMemoryTransport();
  const design = {
    call: async (route: string, params: unknown) => route === 'catalog.roots'
      ? { ok: true, value: [] }
      : (memory.transport as { call: (route: string, params: unknown) => Promise<unknown> }).call(route, params),
  };
  vi.stubGlobal('hqServices', { design });
  const { designDomain, designNavigation } = createDesignComposition({
    documents: createBridgeWorkspaceDocuments(memory.transport), sources: { list: async () => [] },
  }, { projectFirst: true });
  await act(async () => {
    render(<PresentationShell modules={{ design: designDomain.Component, social: other, work: other, wiki: other }}
      presentation={{ design: 'fill', wiki: 'fill' }} referenceProviders={[]} />);
  });
  return { memory, designNavigation };
}

beforeEach(() => {
  window.localStorage.clear();
  vi.stubGlobal('crypto', webcrypto);
  vi.stubGlobal('matchMedia', vi.fn(() => ({ matches: false, addEventListener() {}, removeEventListener() {} })));
  vi.stubGlobal('ResizeObserver', undefined);
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); window.localStorage.clear(); });

it('uses one project-first tree and one header, preserving the selected view across a real domain remount', async () => {
  await mount();
  const projects = await rail().findByRole('button', { name: 'Projects' });
  expect(projects.getAttribute('aria-current')).toBe('page');
  const header = within(screen.getByRole('banner', { name: 'HQ workspace' }));
  await header.findByRole('button', { name: 'Inspector' });
  expect(header.getByRole('navigation', { name: 'Breadcrumb' }).textContent).toBe('Projects');
  expect(document.querySelector('.hqd-subnav, .hqd-sidebar, .hqd-pagehead, .hqd-palette-button')).toBeNull();
  expect(document.querySelectorAll('[data-hqd-hosted]')).toHaveLength(1);
  expect(header.getByRole('button', { name: 'Inspector' }).getAttribute('aria-pressed')).toBe('false');
  fireEvent.click(rail().getByRole('button', { name: 'Expand Compare' }));
  expect(stored()).toBe('home');
  fireEvent.click(rail().getByRole('button', { name: 'Swipe stage' }));
  expect(stored()).toBe('review/compare/swipe');
  expect(header.getByRole('navigation', { name: 'Breadcrumb' }).textContent).toBe('CompareSwipe stage');
  fireEvent.click(rail().getByRole('button', { name: 'Work' }));
  expect(screen.getByText('Other domain')).toBeTruthy();
  await act(async () => { fireEvent.click(rail().getByRole('button', { name: 'Design' })); });
  expect(rail().getByRole('button', { name: 'Swipe stage' }).getAttribute('aria-current')).toBe('page');
  fireEvent.click(rail().getByRole('button', { name: /^Compare(?: |$)/u }));
  expect(stored()).toBe('review/compare');
  expect(rail().getByRole('button', { name: 'Swipe stage' }).getAttribute('aria-current')).toBe('page');
  expect((await header.findByRole('navigation', { name: 'Breadcrumb' })).textContent).toBe('CompareSwipe stage');
});

it('enters the fictional workspace explicitly and never replaces the durable route with a sample choice', async () => {
  const { memory, designNavigation } = await mount();
  const offer = await screen.findByRole('button', { name: 'Explore the sample workspace' });
  const owner = designNavigation.getSnapshot();
  const writes = memory.writes();
  expect(owner.sampleDestination).toBeNull();
  const durableRoute = stored();
  await act(async () => { fireEvent.click(offer); });
  await screen.findByRole('button', { name: 'Leave sample' });
  expect(document.querySelector('[data-hqd-sample-note]')?.textContent).toMatch(/session only/);
  expect(designNavigation.getSnapshot().source).not.toBe(owner.source);
  expect(within(screen.getByRole('banner', { name: 'HQ workspace' })).getByText(SAMPLE_PROJECT.name)).toBeTruthy();
  fireEvent.click(rail().getByRole('button', { name: 'Expand Compare' }));
  fireEvent.click(rail().getByRole('button', { name: 'Matrix' }));
  expect(designNavigation.getSnapshot().sampleDestination).toBe('review/compare/matrix');
  expect(rail().getByRole('button', { name: 'Matrix' }).getAttribute('aria-current')).toBe('page');
  expect(stored()).toBe(durableRoute);
  fireEvent.click(rail().getByRole('button', { name: 'Projects' }));
  expect(memory.writes()).toBe(writes);
  fireEvent.click(await screen.findByRole('button', { name: 'Leave sample' }));
  await waitFor(() => expect(rail().getByRole('button', { name: 'Projects' }).getAttribute('aria-current')).toBe('page'));
  expect(designNavigation.getSnapshot()).toEqual(owner);
  expect(stored()).toBe(durableRoute);
});
