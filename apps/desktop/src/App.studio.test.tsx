import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { webcrypto } from 'node:crypto';
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { createDesignComposition } from '../../../modules/design/app/index.ts';
import { createBridgeWorkspaceDocuments } from '../../../modules/design/app/compose/bridge-documents.ts';
import { createMemoryTransport } from '../../../modules/design/app/compose/sample/memory-transport.ts';
import { withDesktopCatalog } from '../../../modules/design/app/compose/test/content-fixtures.ts';
import { SAMPLE_PROJECT } from '../../../modules/design/app/compose/sample/index.ts';
import { PresentationShell } from './PresentationShell';
import { navigationKey } from './state';
import type { PreviewParams, PreviewSession, PreviewTransport, PreviewValues } from '@hq/contracts/preview';
import { createProjectPreviews } from '../../../modules/design/app/compose/project-previews.ts';
import { registerProject } from '../../../modules/design/app/compose/screen-versions.ts';
import { selectDesktopProject } from './interactive-runtime';

const FAST = { interval: 5 };
const other = () => <div>Other domain</div>;
const rail = () => within(document.querySelector<HTMLElement>('aside[aria-label="HQ navigation"]')!);
const main = () => within(document.querySelector<HTMLElement>('main')!);
const header = () => within(document.querySelector<HTMLElement>('header[aria-label="HQ workspace"]')!);
const stored = () => JSON.parse(window.localStorage.getItem(navigationKey('hq-local'))!).destinations.design;

async function mount() {
  const memory = createMemoryTransport();
  vi.stubGlobal('hqServices', { design: withDesktopCatalog(memory.transport) });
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
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); window.localStorage.clear(); });

it('opens a linked website in one gesture and keeps its saved project detail mounted', async () => {
  const memory = createMemoryTransport();
  const documents = createBridgeWorkspaceDocuments(memory.transport);
  const project = await registerProject(documents, 'saved-site', 'Tide Almanac');
  const url = 'https://example.org/tide';
  await createProjectPreviews(documents).save(project, url, 'rev-12', null);
  vi.stubGlobal('hqServices', { design: withDesktopCatalog(memory.transport) });
  const opened: string[] = [];
  let session: PreviewSession | null = null;
  const preview: PreviewTransport = {
    async call<R extends keyof PreviewParams>(route: R, params: PreviewParams[R]) {
      if (route === 'open') {
        const request = params as PreviewParams['open'];
        opened.push(request.url);
        session = { sessionId: 'tide-preview', versionId: request.versionId, viewport: request.viewport,
          generation: 1, route: '/tide', state: '', contentSize: { w: 1280, h: 900 }, status: 'open', pickQualified: false };
      }
      const value = route === 'open' || route === 'status' || route === 'place' ? session : route === 'events' ? { after: 0, events: [] } : null;
      return { ok: true, value: value as PreviewValues[R] };
    },
  };
  const { designDomain, designNavigation } = createDesignComposition({
    documents, preview, sources: { list: async () => [] }, onSelectProject: selectDesktopProject,
  }, { projectFirst: true });
  render(<PresentationShell modules={{ design: designDomain.Component, social: other, work: other, wiki: other }}
    presentation={{ design: 'fill', wiki: 'fill' }} referenceProviders={[]} />);
  fireEvent.click(await main().findByRole('button', { name: project.name }, FAST));
  const button = await main().findByRole<HTMLButtonElement>('button', { name: 'Open preview' }, FAST);
  await waitFor(() => expect(button.disabled).toBe(false), FAST);
  expect(opened).toEqual([]);
  fireEvent.click(button);
  const close = await main().findByRole<HTMLButtonElement>('button', { name: 'Close preview' }, FAST);
  expect(opened).toEqual([url]);
  expect(designNavigation.getSnapshot().activeProject?.id).toBe(project.id);
  await waitFor(() => expect(close.disabled).toBe(false), FAST);
  fireEvent.click(close);
  expect(await main().findByRole('button', { name: 'Open preview' }, FAST)).toBe(button);
  expect(opened).toEqual([url]);
});

it('uses one project-first tree and one header, preserving the selected view across a real domain remount', async () => {
  await mount();
  const projects = await rail().findByRole('button', { name: 'Projects' }, FAST);
  expect(projects.getAttribute('aria-current')).toBe('page');
  await header().findByRole('button', { name: 'Inspector' }, FAST);
  expect(header().getByRole('navigation', { name: 'Breadcrumb' }).textContent).toBe('Projects');
  expect(document.querySelector('.hqd-subnav, .hqd-sidebar, .hqd-pagehead, .hqd-palette-button')).toBeNull();
  expect(document.querySelectorAll('[data-hqd-hosted]')).toHaveLength(1);
  expect(header().getByRole('button', { name: 'Inspector' }).getAttribute('aria-pressed')).toBe('false');
  fireEvent.click(rail().getByRole('button', { name: 'Expand Compare' }));
  expect(stored()).toBe('home');
  fireEvent.click(rail().getByRole('button', { name: 'Swipe stage' }));
  expect(stored()).toBe('review/compare/swipe');
  expect(header().getByRole('navigation', { name: 'Breadcrumb' }).textContent).toBe('CompareSwipe stage');
  fireEvent.click(rail().getByRole('button', { name: 'Work' }));
  expect(main().getByText('Other domain')).toBeTruthy();
  await act(async () => { fireEvent.click(rail().getByRole('button', { name: 'Design' })); });
  expect(rail().getByRole('button', { name: 'Swipe stage' }).getAttribute('aria-current')).toBe('page');
  fireEvent.click(rail().getByRole('button', { name: /^Compare(?: |$)/u }));
  expect(stored()).toBe('review/compare');
  expect(rail().getByRole('button', { name: 'Swipe stage' }).getAttribute('aria-current')).toBe('page');
  expect((await header().findByRole('navigation', { name: 'Breadcrumb' }, FAST)).textContent).toBe('CompareSwipe stage');
});

it('enters the fictional workspace explicitly and never replaces the durable route with a sample choice', async () => {
  const { memory, designNavigation } = await mount();
  const offer = await main().findByRole('button', { name: 'Explore the sample workspace' }, FAST);
  const info = await header().findByRole('button', { name: 'About data' }, FAST);
  fireEvent.click(info);
  const details = await screen.findByRole('dialog', { name: 'About data' }, FAST);
  expect(details.querySelector('li')?.textContent).toBeTruthy();
  fireEvent.keyDown(details, { key: 'Escape' });
  await waitFor(() => expect(document.querySelector('[role="dialog"][aria-label="About data"]')).toBeNull(), FAST);
  const owner = designNavigation.getSnapshot();
  const writes = memory.writes();
  expect(owner.sampleDestination).toBeNull();
  const durableRoute = stored();
  await act(async () => { fireEvent.click(offer); });
  await main().findByRole('button', { name: 'Leave sample' }, FAST);
  expect(document.querySelector('[data-hqd-sample-note]')?.textContent).toMatch(/session only/);
  expect(designNavigation.getSnapshot().source).not.toBe(owner.source);
  expect(header().getByText(SAMPLE_PROJECT.name)).toBeTruthy();
  fireEvent.click(rail().getByRole('button', { name: 'Expand Compare' }));
  fireEvent.click(rail().getByRole('button', { name: 'Matrix' }));
  expect(designNavigation.getSnapshot().sampleDestination).toBe('review/compare/matrix');
  expect(rail().getByRole('button', { name: 'Matrix' }).getAttribute('aria-current')).toBe('page');
  expect(stored()).toBe(durableRoute);
  fireEvent.click(rail().getByRole('button', { name: 'Projects' }));
  expect(memory.writes()).toBe(writes);
  fireEvent.click(await main().findByRole('button', { name: 'Leave sample' }, FAST));
  await waitFor(() => expect(rail().getByRole('button', { name: 'Projects' }).getAttribute('aria-current')).toBe('page'), FAST);
  expect(designNavigation.getSnapshot()).toEqual(owner);
  expect(stored()).toBe(durableRoute);
});
