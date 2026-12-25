// @vitest-environment happy-dom
import { webcrypto } from 'node:crypto';
import { Suspense } from 'react';
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { LOCAL_HOST_ID } from '../../../discovery/src/adapters/local-directory.ts';
import { hostId } from '../../../discovery/src/contract.ts';
import { fixtureEntry, fixtureSnapshot } from '../../../discovery/src/fakes.ts';
import type { DesignSectionProps } from '../../../ui/contract.ts';
import { surfaceProps } from '../../../ui/src/theme.ts';
import { createBridgeWorkspaceDocuments } from '../bridge-documents.ts';
import { createEnrolledDiscovery } from '../bridged-discovery.ts';
import type { InteractiveCatalogItem } from '../runtime-ports.ts';
import { registerProject } from '../screen-versions.ts';
import { DiscoveryView } from '../views/DiscoveryView.tsx';
import { ProjectsView } from '../views/ProjectsView.tsx';
import { createDesignWorkspace } from '../workspace.ts';
import { DesignWorkspaceContext } from '../workspace-context.tsx';
import { createTransportDouble } from './bridge-double.ts';

const props: DesignSectionProps = {
  context: { id: 'desktop', name: 'Workspace' }, appearance: 'light', sectionId: 'projects', surface: surfaceProps,
  state: { read: () => undefined, write: () => true }, sub: null, subExplicit: false, navigateSub() {},
  navigate() {}, proposeProjectSwitch() {}, onCommand: () => () => {},
};

const cleanups: (() => void)[] = [];
beforeEach(() => {
  vi.stubGlobal('crypto', webcrypto);
  vi.spyOn(HTMLElement.prototype, 'scrollIntoView').mockImplementation(() => {});
});
afterEach(async () => {
  await act(async () => { cleanup(); });
  for (const dispose of cleanups.splice(0)) dispose();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

async function source(root: string, kind = 'gallery-index'): Promise<InteractiveCatalogItem> {
  const entry = await fixtureEntry(hostId(kind), { root, path: 'shop', name: 'Shop', revision: 'v1' });
  return {
    hostLabel: kind === 'gallery-index' ? 'Studio' : 'Team', freshness: 'ready', generation: 3, lastSuccessAt: new Date().toISOString(),
    entry: { ...entry, metadata: { sourceKind: kind, launchStatus: 'available', experienceKind: 'website', launchUrl: 'https://example.invalid/shop' } },
  };
}

async function mount(items: InteractiveCatalogItem[], options: { discovery?: boolean; saved?: boolean; offline?: boolean } = {}) {
  const store = createTransportDouble();
  const documents = createBridgeWorkspaceDocuments(store.transport);
  if (options.saved) await registerProject(documents, 'saved', 'Shop');
  const state = { items, localDown: options.offline, listDown: options.offline, folder: false };
  const local = await fixtureSnapshot(LOCAL_HOST_ID, 1, [{ root: 'local', path: 'local', name: 'Local' }]);
  store.failWith(route => {
    if (route === 'catalog.roots') return state.localDown ? { ok: false, kind: 'unavailable' }
      : { ok: true, value: state.folder ? [{ rootId: 'local', label: 'Selected folder' }] : [] };
    if (route === 'catalog.snapshot') return { ok: true, value: { ...local, entries: local.entries.map(entry => ({ ...entry, metadata: {} })) } };
    if (route === 'cache.get') return { ok: true, value: null };
    if (route === 'cache.put') return { ok: true, value: {} };
    return undefined;
  });
  const listeners = new Set<() => void>();
  const sources = {
    list: vi.fn(async () => {
      if (state.listDown) throw Error('Unavailable');
      return state.items;
    }),
    subscribe(listener: () => void) { listeners.add(listener); return () => { listeners.delete(listener); }; },
  };
  const select = vi.fn();
  const call = vi.fn(async (_route: string, _params: unknown) => ({ ok: false as const, kind: 'unavailable' as const }));
  const workspace = createDesignWorkspace(documents, {
    sources, onSelectProject: select, preview: { call }, previewBookmark: { read: () => null, write() {} },
  }, { createDiscovery: () => createEnrolledDiscovery(sources, store.transport) });
  const env = await workspace.discoveryEnv();
  cleanups.push(() => {
    if ('stopAutoRefresh' in env) env.stopAutoRefresh();
    env.service.dispose();
  });
  const navigate = vi.fn();
  await act(async () => {
    render(<DesignWorkspaceContext.Provider value={workspace}>
      <Suspense fallback={null}>{options.discovery
        ? <DiscoveryView {...props} sectionId="discovery" navigate={navigate} />
        : <ProjectsView {...props} />}</Suspense>
    </DesignWorkspaceContext.Provider>);
    await env.readPort.load();
  });
  async function publish(next: InteractiveCatalogItem[]) {
    await act(async () => {
      state.items = next;
      for (const listener of listeners) listener();
      await env.readPort.load();
    });
  }
  return { state, call, select, sources, store, documents, navigate, publish };
}

const button = (name: string | RegExp) => screen.getByRole<HTMLButtonElement>('button', { name });
async function click(name: string | RegExp) {
  await waitFor(() => expect(button(name).disabled).toBe(false));
  await act(async () => { fireEvent.click(button(name)); });
}

it('keeps a new project name and focus when a connected source arrives during entry', async () => {
  const f = await mount([]);
  await screen.findByText('No projects yet');
  await click('New project');
  const name = await screen.findByRole<HTMLInputElement>('textbox', { name: /Project name/ });
  name.focus();
  fireEvent.change(name, { target: { value: 'Keep my draft' } });
  await f.publish([await source('one')]);
  await screen.findByRole('button', { name: /Shop on Studio/ });
  expect(screen.getByRole('textbox', { name: /Project name/ })).toBe(name);
  expect(name.value).toBe('Keep my draft');
  expect(document.activeElement).toBe(name);
  expect(f.select).not.toHaveBeenCalled();
  expect(f.call).not.toHaveBeenCalled();
});

it('keeps pairing explicit and reachable from a source and its saved project, even for identical titles', async () => {
  const site = await source('first');
  const f = await mount([site], { saved: true });
  await click(/Shop on Studio/);
  await screen.findByRole('button', { name: 'Open website' });
  expect(screen.queryByRole('button', { name: 'Open saved project' })).toBeNull();
  expect(f.select).not.toHaveBeenCalled();
  await click('Pair with project');
  const picker = await screen.findByRole<HTMLSelectElement>('combobox', { name: 'Save captures to' });
  expect(f.select).toHaveBeenCalledWith(expect.objectContaining({ id: site.entry.sourceProjectId }));
  expect(picker.value).toBe('');
  fireEvent.change(picker, { target: { value: 'saved' } });
  expect(await f.documents.getDocument('design/projects/source-bindings')).toBeNull();
  await click('Link project');
  await waitFor(() => expect(f.select).toHaveBeenLastCalledWith(expect.objectContaining({ id: 'saved' })));
  await click(/Shop on Studio/);
  expect(button('Manage pairing')).toBeTruthy();
  await click('Open saved project');
  await click('Live preview & pairing');
  expect(button('Unlink project')).toBeTruthy();
  expect(f.call).not.toHaveBeenCalled();
});

it('leaves an inactive site read-only and opens the exact active site only on an explicit request', async () => {
  const site = await source('one');
  const inactive = await source('two', 'jones-project');
  const f = await mount([site, {
    ...inactive, entry: { ...inactive.entry, metadata: { ...inactive.entry.metadata, launchStatus: 'unavailable' } },
  }], { saved: true });
  await click(/Shop on Team/);
  expect(screen.queryByRole('button', { name: 'Open website' })).toBeNull();
  expect(screen.queryByRole('button', { name: 'Pair with project' })).toBeNull();
  await click(/Shop on Studio/);
  expect(f.select).not.toHaveBeenCalled();
  expect(f.call).not.toHaveBeenCalled();
  await click('Open website');
  await waitFor(() => expect(f.call).toHaveBeenCalledWith('open', expect.objectContaining({ url: 'https://example.invalid/shop' })));
  expect(f.select).toHaveBeenCalledWith(expect.objectContaining({ id: site.entry.sourceProjectId }));
  expect(f.call).toHaveBeenCalledTimes(1);
});

it('keeps expired and offline snapshots readable but out of the picker, and clears a withdrawn selection', async () => {
  const site = await source('one');
  const expired = { ...await source('two'), lastSuccessAt: '2020-01-01T00:00:00.000Z' };
  const offline = { ...await source('three', 'jones-project'), freshness: 'offline' };
  const f = await mount([site, expired, offline]);
  await screen.findByRole('button', { name: 'Explore the sample workspace' });
  const picker = await screen.findByRole('combobox', { name: 'Interactive source project' });
  expect(within(picker).getAllByRole('option', { name: /Shop/ })).toHaveLength(1);
  const tile = button(/Shop on Team/);
  fireEvent.click(tile);
  expect(screen.getByText('Offline · saved snapshot')).toBeTruthy();
  expect(screen.queryByRole('button', { name: 'Open website' })).toBeNull();
  fireEvent.keyDown(button('Close source details'), { key: 'Escape' });
  expect(document.activeElement).toBe(tile);
  fireEvent.click(tile);
  await f.publish([site]);
  await f.publish([site, offline]);
  expect(screen.queryByRole('region', { name: 'Shop source details' })).toBeNull();
  expect(f.select).not.toHaveBeenCalled();
  expect(f.call).not.toHaveBeenCalled();
});

it.each([
  ['2026-01-02T03:04:05.000Z', `Published ${new Date('2026-01-02T03:04:05.000Z').toLocaleString()}`],
  [undefined, 'Publish date unknown'],
])('separates when a gallery was published from when HQ checked it (%s)', async (publishedAt, label) => {
  await mount([{ ...await source('one'), ...(publishedAt ? { publishedAt } : {}) }]);
  await click(/Shop on Studio/);
  expect(screen.getByRole('region', { name: 'Shop source details' }).textContent).toContain(`Fresh · ${label} · Checked `);
});

it('rechecks the root before selecting or launching a seemingly identical website', async () => {
  const site = await source('one');
  const f = await mount([site]);
  await click(/Shop on Studio/);
  const replacement = await source('two');
  f.state.items = [{ ...replacement, entry: { ...replacement.entry, sourceProjectId: site.entry.sourceProjectId } }];
  await click('Open website');
  expect(await screen.findByText(/source or capture destination changed/)).toBeTruthy();
  expect(f.select).not.toHaveBeenCalled();
  expect(f.call).not.toHaveBeenCalled();
});

it('retries a failed inventory without scanning and retries a missing local root without losing Gallery', async () => {
  const f = await mount([await source('one')], { offline: true });
  await screen.findByRole('button', { name: 'Retry local folder' });
  f.state.listDown = false;
  await click('Retry saved sources');
  await screen.findByRole('button', { name: /Shop on Studio/ });
  await screen.findByRole('button', { name: 'Live preview & pairing' });
  expect(f.store.calls.some(event => event.route === 'catalog.snapshot')).toBe(false);
  f.state.localDown = false;
  f.state.folder = true;
  f.sources.list.mockClear();
  await click('Retry local folder');
  await screen.findByRole('button', { name: /Local on This device/ });
  expect(button(/Shop on Studio/)).toBeTruthy();
  expect(f.sources.list).not.toHaveBeenCalled();
  expect(f.call).not.toHaveBeenCalled();
});

it('separates a failed Discovery read from an empty enrollment and returns to Projects without selecting', async () => {
  const f = await mount([await source('one')], { discovery: true, offline: true });
  expect(screen.queryByText(/No sources are enrolled/)).toBeNull();
  f.state.listDown = false;
  await click('Retry saved sources');
  await screen.findByRole('region', { name: 'Source project list' });
  expect(button('Retry local folder')).toBeTruthy();
  expect(screen.queryByRole('button', { name: 'Refresh' })).toBeNull();
  await click('View in Projects');
  expect(f.navigate).toHaveBeenCalledWith({ nav: 'projects', section: 'projects' });
  expect(f.select).not.toHaveBeenCalled();
  expect(f.call).not.toHaveBeenCalled();
});
