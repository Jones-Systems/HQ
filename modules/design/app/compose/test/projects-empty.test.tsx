// @vitest-environment happy-dom
/** Projects with nothing in it: one honest card, no catalog label for a catalog that is not there, and a way into the sample. */
import { webcrypto } from 'node:crypto';
import { Suspense } from 'react';
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ScreenLibraryTransport, ScreenLibraryParams, ScreenLibraryValues, SourceResult } from '@hq/contracts/catalog';
import { createMemoryTransport } from '../sample/memory-transport.ts';
import { digestOf, png } from './content-fixtures.ts';
import { DesignSessionProvider } from '../design-session.tsx';
import type { DesignSectionProps } from '../../../ui/contract.ts';
import { createDesignSession, DesignSessionContext } from '../design-session.tsx';
import { createDesignWorkspace } from '../workspace.ts';
import { DesignWorkspaceContext } from '../workspace-context.tsx';
import { createBridgeWorkspaceDocuments } from '../bridge-documents.ts';
import { createProvisionalLocalRegistry } from '../../../projects/src/registry.ts';
import { createProjectsStorage } from '../../storage/index.ts';
import { ProjectsView } from '../views/ProjectsView.tsx';
import { createTransportDouble } from './bridge-double.ts';
import { alpha, durableFixture } from './content-fixtures.ts';

const props: Omit<DesignSectionProps, 'context'> = {
  appearance: 'light', sectionId: 'projects', state: { read: () => undefined, write: () => true },
  sub: null, subExplicit: false, navigateSub: () => undefined,
  navigate: () => undefined, proposeProjectSwitch: () => undefined, onCommand: () => () => undefined,
  surface: (kind) => ({ 'data-hqd-surface': kind, style: { colorScheme: 'normal', filter: 'none', mixBlendMode: 'normal',
    opacity: 1, isolation: 'isolate', forcedColorAdjust: 'none', backgroundColor: 'transparent' } }),
};

beforeEach(() => vi.stubGlobal('crypto', webcrypto));
afterEach(() => { cleanup(); delete (window as { hqServices?: unknown }).hqServices; vi.unstubAllGlobals(); vi.restoreAllMocks(); });

async function mountProjects(options: { readonly withProject?: boolean } = {}) {
  const fixture = options.withProject ? durableFixture() : null;
  const double = fixture?.double ?? createTransportDouble();
  const documents = fixture?.documents ?? createBridgeWorkspaceDocuments(double.transport);
  // The desktop catalog connection the folder controls need; the double answers it with an empty catalog.
  const catalogHost = { call: async (route: string, params: unknown) => (route === 'catalog.roots' ? { ok: true, value: [] } : (double.transport as { call: (r: string, p: unknown) => Promise<unknown> }).call(route, params)) };
  (window as { hqServices?: unknown }).hqServices = { design: catalogHost };
  if (options.withProject) {
    await createProvisionalLocalRegistry({ storage: createProjectsStorage(documents), clock: { now: () => new Date().toISOString() }, ids: { next: () => 'real-project' } }).create({ name: 'Real project' });
  }
  const workspace = createDesignWorkspace(documents);
  const entered: string[] = [];
  const session = { ...createDesignSession(), enterSample: () => { entered.push('sample'); } };
  await act(async () => {
    render(<DesignSessionContext.Provider value={session}>
      <DesignWorkspaceContext.Provider value={workspace}>
        <Suspense fallback={<p>Loading section…</p>}><ProjectsView {...props} context={alpha} /></Suspense>
      </DesignWorkspaceContext.Provider>
    </DesignSessionContext.Provider>);
  });
  return { entered };
}

describe('Projects with no projects', () => {
  it('says what to do and shows no Cached label, since no catalog has been read', async () => {
    await mountProjects();
    expect(await screen.findByText('No projects yet')).toBeTruthy();
    expect(screen.queryByText('Cached')).toBeNull();
  });

  it('keeps the folder controls in the same card, under a rule, not in a second box', async () => {
    await mountProjects();
    const heading = await screen.findByText('No projects yet');
    const card = heading.parentElement!;
    const folders = card.querySelector('.hqp-folders-empty');
    expect(folders, 'the folder controls are inside the empty card').not.toBeNull();
    expect(card.querySelectorAll('.hqp-folders, .hqp-folders-empty').length, 'and there is one such box, not a box in a box').toBe(1);
  });

  it('offers the sample workspace, explained, and entering it is the only effect', async () => {
    const { entered } = await mountProjects();
    const offer = await screen.findByRole('button', { name: 'Explore the sample workspace' });
    expect(document.querySelector('.hqp-sample-offer')?.textContent).toMatch(/fictional/i);
    expect(document.querySelector('.hqp-sample-offer')?.textContent).toMatch(/nothing is saved or sent/i);
    expect(entered).toEqual([]);
    fireEvent.click(offer);
    expect(entered).toEqual(['sample']);
  });

  it('never offers the sample alongside real projects', async () => {
    await mountProjects({ withProject: true });
    expect(await screen.findByText('Real project')).toBeTruthy();
    expect(within(document.body).queryByRole('button', { name: 'Explore the sample workspace' })).toBeNull();
    expect(screen.queryByText('No projects yet')).toBeNull();
  });
});

it('finds a real folder before the first save and opens its connected project with the actual pixels', async () => {
  const memory = createMemoryTransport();
  const documents = createBridgeWorkspaceDocuments(memory.transport);
  const catalog = { call: async () => ({ ok: true, value: [] }) };
  (window as { hqServices?: unknown }).hqServices = { design: catalog };
  const image = png(2);
  const screenLibrary: ScreenLibraryTransport = {
    async call<R extends keyof ScreenLibraryParams>(route: R): Promise<SourceResult<ScreenLibraryValues[R]>> {
      const value = route === 'studio.image' ? image : {
        folders: [{ id: 'f', state: 'ready', label: 'Folder 1' }],
        collections: [{ id: 'c', title: 'Order app', folderId: 'f', screens: [
          { id: 's', key: 'checkout', title: 'Checkout', route: '/checkout', bytes: image.length, digest: digestOf(image), width: 32, height: 20, build: 'Review' },
        ] }],
      };
      return { ok: true, value: value as ScreenLibraryValues[R] };
    },
  };
  const workspace = createDesignWorkspace(documents, { screenLibrary });
  const session = createDesignSession();
  await act(async () => {
    render(<DesignSessionProvider session={session} durable={workspace}>
      <Suspense fallback={null}><ProjectsView {...props} context={alpha} /></Suspense>
    </DesignSessionProvider>);
  });
  const connect = await screen.findByRole('button', { name: 'Add & sync' });
  expect(screen.getByRole('heading', { name: 'Screens ready to add' })).toBeTruthy();
  expect(screen.queryByText('No projects yet')).toBeNull();
  expect(screen.getAllByRole('button', { name: 'New project' })).toHaveLength(1);
  expect(session.mode()).toBe('durable');
  expect(memory.writes()).toBe(0);
  fireEvent.click(connect);
  await screen.findByRole('button', { name: 'Open canvas' });
  expect(workspace.activeProject.current()?.name).toBe('Order app');
  const content = await workspace.readContent(workspace.activeProject.current()!);
  expect(content.views[0]?.title).toBe('Checkout');
  expect(await documents.getBlob(content.versions[0]!.capture.captureDigest!)).toEqual(image);
});
