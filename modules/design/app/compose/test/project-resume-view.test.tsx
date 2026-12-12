// @vitest-environment happy-dom
import { webcrypto } from 'node:crypto';
import { Suspense } from 'react';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import type { ModulePort } from '@hq/contracts';
import type { PreviewTransport } from '@hq/contracts/preview';
import { createDesignComposition } from '../../index.ts';
import { PROJECTS_KEY_ROOT } from '../../storage/index.ts';
import { contentKey } from '../../../projects/src/repository.ts';
import type { DesignSectionProps } from '../../../ui/contract.ts';
import { surfaceProps } from '../../../ui/src/theme.ts';
import { createBridgeWorkspaceDocuments } from '../bridge-documents.ts';
import { createProjectResume } from '../project-resume.ts';
import { createMemoryTransport } from '../sample/memory-transport.ts';
import { registerProject } from '../screen-versions.ts';
import { CanvasView } from '../views/CanvasView.tsx';
import { createDesignWorkspace } from '../workspace.ts';
import { DesignWorkspaceContext } from '../workspace-context.tsx';
import { alpha, beta, withDesktopCatalog } from './content-fixtures.ts';

beforeEach(() => {
  vi.stubGlobal('crypto', webcrypto);
  vi.stubGlobal('matchMedia', () => ({ matches: false, addEventListener() {}, removeEventListener() {} }));
});
afterEach(() => {
  cleanup();
  window.localStorage.removeItem('hq.design.continue.v1:' + beta.id);
  window.localStorage.removeItem('hq.design.ui-session.v1:' + beta.id);
  window.localStorage.removeItem('hq.design.ui-session.v1:empty');
  vi.unstubAllGlobals();
});

it('a remount during restoration consumes the shared read and keeps Continue explicit', async () => {
  const memory = createMemoryTransport();
  const records = createBridgeWorkspaceDocuments(memory.transport);
  const project = await registerProject(records, alpha.id, alpha.name);
  const key = PROJECTS_KEY_ROOT + contentKey(project.id);
  const pending = Promise.withResolvers<void>();
  const started = Promise.withResolvers<void>();
  let reads = 0;
  const documents = { ...records, async getDocument(id: string) {
    if (id === key) { reads++; started.resolve(); await pending.promise; }
    return records.getDocument(id);
  } };
  vi.stubGlobal('hqServices', { design: withDesktopCatalog(memory.transport) });
  window.localStorage.setItem('hq.design.continue.v1:' + beta.id, JSON.stringify({ project: alpha.id, view: 'removed', version: null }));
  const preview: PreviewTransport = { call: vi.fn(async () => { throw Error('Unexpected preview call'); }) };
  const { designDomain, designNavigation, designDeactivate } = createDesignComposition({
    documents, preview, sources: { list: async () => [] },
  }, { projectFirst: true });
  const port: ModulePort = { context: beta, destination: 'projects/projects', appearance: 'light',
    desktop: { platform: 'desktop', versions: { electron: null } }, navigate: vi.fn() };
  const first = render(<designDomain.Component {...port} />);
  await started.promise;
  first.unmount();
  designDeactivate();
  const next = render(<designDomain.Component {...port} />);
  expect(designNavigation.getSnapshot().activeProject).toBeNull();
  await act(async () => { pending.resolve(); });
  await waitFor(() => expect(designNavigation.getSnapshot().activeProject).toEqual(alpha));
  expect(await screen.findByRole('region', { name: 'Project gallery' })).toBeTruthy();
  const tile = await screen.findByRole('button', { name: alpha.name });
  expect(tile.getAttribute('aria-description')).toBe('Continue · 0 views · 0 versions');
  expect(reads).toBe(1);
  expect(preview.call).not.toHaveBeenCalled();
  expect(port.navigate).not.toHaveBeenCalled();
  await act(async () => { next.rerender(<designDomain.Component {...port} context={{ id: 'empty', name: 'Other' }} />); });
  await waitFor(() => expect(designNavigation.getSnapshot().activeProject).toBeNull());
  await act(async () => { next.rerender(<designDomain.Component {...port} />); });
  await waitFor(() => expect(designNavigation.getSnapshot().activeProject).toEqual(alpha));
  expect((await screen.findByRole('button', { name: alpha.name })).getAttribute('aria-description')).toBe('Continue · 0 views · 0 versions');
  expect(reads).toBe(1);
  expect(preview.call).not.toHaveBeenCalled();
  expect(port.navigate).not.toHaveBeenCalled();
});

it('pagehide and unmount flush the latest board position before the debounce expires', async () => {
  const records = createBridgeWorkspaceDocuments(createMemoryTransport().transport);
  const data = new Map<string, string>();
  const save = vi.fn((key: string, value: string) => { data.set(key, value); });
  const resume = createProjectResume({ getItem: key => data.get(key) ?? null, setItem: save });
  const workspace = createDesignWorkspace(records, {}, { resume });
  workspace.activeProject.set(alpha);
  resume.saveBoard(alpha.id, { camera: { x: 20, y: -90, zoom: 0.8 }, selection: [], focusId: null });
  const props: DesignSectionProps = {
    context: beta, appearance: 'light', sectionId: 'canvas', state: { read: () => undefined, write: () => true },
    sub: null, subExplicit: false, navigateSub: () => undefined, navigate: vi.fn(),
    proposeProjectSwitch: () => undefined, onCommand: () => () => undefined, surface: surfaceProps,
  };
  let mounted!: ReturnType<typeof render>;
  await act(async () => {
    mounted = render(<DesignWorkspaceContext.Provider value={workspace}>
      <Suspense fallback={null}><CanvasView {...props} /></Suspense>
    </DesignWorkspaceContext.Provider>);
  });
  await screen.findByRole('button', { name: 'Zoom 80%, reset to 100%' });
  save.mockClear();
  fireEvent.click(screen.getByRole('button', { name: 'Zoom in' }));
  expect(resume.board(alpha.id)?.camera.zoom).toBe(0.8);
  window.dispatchEvent(new Event('pagehide'));
  expect(resume.board(alpha.id)?.camera.zoom).toBe(1);
  window.dispatchEvent(new Event('pagehide'));
  expect(save).toHaveBeenCalledTimes(1);
  fireEvent.click(screen.getByRole('button', { name: 'Zoom out' }));
  mounted.unmount();
  expect(resume.board(alpha.id)?.camera.zoom).toBe(0.8);
  expect(resume.board(beta.id)).toBeUndefined();
  expect(save).toHaveBeenCalledTimes(2);
});
