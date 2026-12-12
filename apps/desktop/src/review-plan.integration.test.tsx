import { webcrypto } from 'node:crypto';
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { WorkModule } from '@hq/work';
import { createDesignComposition, createDesignReferenceProvider } from '../../../modules/design/app/index.ts';
import { createBridgeWorkspaceDocuments } from '../../../modules/design/app/compose/bridge-documents.ts';
import { createMemoryTransport } from '../../../modules/design/app/compose/sample/memory-transport.ts';
import { alpha, beta, withDesktopCatalog } from '../../../modules/design/app/compose/test/content-fixtures.ts';
import { createDesignWorkspace } from '../../../modules/design/app/compose/workspace.ts';
import { createProjectsStorage } from '../../../modules/design/app/storage/index.ts';
import { createProvisionalLocalRegistry } from '../../../modules/design/projects/src/registry.ts';
import { brandId } from '../../../modules/design/requests/src/validate.ts';
import { createFixturePlanner, HQ_REFERENCES_FEATURE } from '../../../modules/work/core';
import { resetWorkSessions, setWorkSessionPort } from '../../../modules/work/nav';
import { selectDesktopProject } from './interactive-runtime';
import { PresentationShell } from './PresentationShell';
import { SERVICE_DOMAINS } from './services/domains';
import { navigationKey } from './state';

const unused = () => null;
const rail = () => within(screen.getByRole('complementary', { name: 'HQ navigation' }));
const selected = () => document.querySelector('.hqr-request-row[aria-current="true"]')?.closest('li')?.getAttribute('data-hq-motion-key');

beforeEach(() => {
  localStorage.clear();
  vi.stubGlobal('crypto', webcrypto);
  vi.stubGlobal('matchMedia', () => ({ matches: false, addEventListener() {}, removeEventListener() {} }));
  vi.stubGlobal('ResizeObserver', undefined);
});
afterEach(() => {
  cleanup(); resetWorkSessions(); setWorkSessionPort(null);
  vi.restoreAllMocks(); vi.unstubAllGlobals(); localStorage.clear();
});

async function mount(example = false) {
  const memory = createMemoryTransport();
  vi.stubGlobal('hqServices', { design: withDesktopCatalog(memory.transport) });
  const documents = createBridgeWorkspaceDocuments(memory.transport);
  const env = createDesignWorkspace(documents).closure.requests;
  await createProvisionalLocalRegistry({ storage: createProjectsStorage(documents), clock: env.clock,
    ids: { next: () => alpha.id } }).create({ name: alpha.name });
  const draft = () => env.create({ title: 'Private annotation', sources: [{
    projectId: brandId(alpha.id), viewId: brandId('checkout'), versionId: brandId('v1'), sourceRevision: 'private-source',
  }] });
  const original = await draft();
  const design = createDesignComposition({ documents, sources: { list: async () => [] } }, { projectFirst: true });
  const provider = createDesignReferenceProvider(design.designReferenceReads, env.clock.now);
  const resolve = vi.spyOn(provider, 'resolve');
  const planner = createFixturePlanner({ items: [], features: [HQ_REFERENCES_FEATURE] });
  const read = vi.spyOn(planner.port, 'snapshot');
  const snapshot = vi.spyOn(SERVICE_DOMAINS.referenceReads.work, 'snapshot').mockImplementation(planner.port.snapshot);
  setWorkSessionPort(planner.port, { example });
  await act(async () => {
    render(<PresentationShell modules={{ design: design.designDomain.Component, work: WorkModule, social: unused, wiki: unused }}
      presentation={{ design: 'fill' }} referenceProviders={[provider]} />);
  });
  fireEvent.click(await screen.findByRole('button', { name: alpha.name }));
  await waitFor(() => expect(design.designNavigation.getSnapshot().activeProject?.id).toBe(alpha.id));
  fireEvent.click(rail().getByRole('button', { name: 'Expand Project tools' }));
  fireEvent.click(rail().getByRole('button', { name: 'Requests' }));
  const plan = await screen.findByRole('button', { name: 'Plan review' });
  expect(read).not.toHaveBeenCalled();
  expect(resolve).not.toHaveBeenCalled();
  return { original, draft, plan, planner, read, snapshot, resolve, memory };
}

it('creates only on confirmation and restores the exact draft on both Back and the Work card link', async () => {
  const { original, draft, plan, planner, snapshot, memory } = await mount();
  const requestId = original.state.requestId;
  fireEvent.click(plan);
  const confirm = await screen.findByRole('button', { name: 'Create in Work' });
  expect(snapshot).not.toHaveBeenCalled();
  expect(planner.control.stored()).toEqual([]);
  fireEvent.click(confirm);
  await screen.findByRole('button', { name: 'Open Design request' });
  expect(snapshot).toHaveBeenCalledTimes(1);
  const [card] = planner.control.stored();
  expect(card).toMatchObject({ title: 'Review design request', references: [{ kind: 'hq', target: {
    projectId: alpha.id, entityId: requestId, title: 'Design request', returnDestination: { domain: 'design', destination: 'requests/requests' },
  } }] });
  expect(JSON.stringify(card)).not.toMatch(/Private annotation|private-source/u);
  expect(document.body.textContent).not.toContain('Private annotation');
  expect(localStorage.getItem(navigationKey('hq-local'))).not.toContain(requestId);

  // The newest row is now a different request with the same title.
  const newer = await draft();
  const writes = memory.writes();
  fireEvent.click(screen.getByRole('button', { name: 'Back to Design request' }));
  await waitFor(() => expect(selected()).toBe(requestId));
  const requests = within(screen.getByRole('list', { name: 'Requests' }));
  const other = requests.getByRole('button', { name: /Private annotation/u, current: false });
  fireEvent.click(other);
  expect(selected()).toBe(newer.state.requestId);
  fireEvent.click(rail().getByRole('button', { name: 'Work' }));
  fireEvent.click(await screen.findByRole('article', { name: 'Review design request' }));
  fireEvent.click(await screen.findByRole('button', { name: 'Open Design request' }));
  await waitFor(() => expect(selected()).toBe(requestId));
  fireEvent.click(screen.getByRole('button', { name: 'Back to Review design request' }));
  expect(await screen.findByRole('textbox', { name: 'Card title' })).toHaveProperty('value', card!.title);
  expect(screen.queryByRole('dialog', { name: 'Plan review' })).toBeNull();
  expect(planner.control.stored()).toEqual([card]);
  expect(memory.writes()).toBe(writes);
});

it('keeps a saved Design request out of the example Planner and does not reopen capture on a domain switch', async () => {
  const { plan, planner, snapshot } = await mount(true);
  fireEvent.click(plan);
  const dialog = within(await screen.findByRole('dialog', { name: 'Plan review' }));
  expect(dialog.getByText(/Example cards stay separate/u)).toBeTruthy();
  expect(dialog.queryByRole('button', { name: 'Create in Work' })).toBeNull();
  fireEvent.click(dialog.getByRole('button', { name: 'Close' }));
  fireEvent.click(rail().getByRole('button', { name: 'Design' }));
  await screen.findByRole('button', { name: 'Plan review' });
  fireEvent.click(rail().getByRole('button', { name: 'Work' }));
  await screen.findByRole('textbox', { name: 'Capture to Inbox' });
  expect(screen.queryByRole('dialog', { name: 'Plan review' })).toBeNull();
  expect(snapshot).not.toHaveBeenCalled();
  expect(planner.control.stored()).toEqual([]);
});

it('reads the saved revision again before creating a card', async () => {
  const { original, plan, planner } = await mount();
  fireEvent.click(plan);
  const confirm = await screen.findByRole('button', { name: 'Create in Work' });
  original.edit({ type: 'set-intent', intent: 'Changed in another window' });
  await original.flush();
  fireEvent.click(confirm);
  await screen.findByText(/saved request changed or is unavailable/u);
  expect(planner.control.stored()).toEqual([]);
});

it('drops a late plan after a shell project change that preserves the Design view', async () => {
  const { plan, resolve, read } = await mount();
  let release!: () => void;
  const pending = new Promise<void>(done => { release = done; });
  resolve.mockImplementationOnce(async target => {
    await pending;
    return { status: 'available', targetProjectId: target.projectId, destination: 'requests/requests',
      latestRevision: target.sourceRevision, observedAt: new Date().toISOString() };
  });
  fireEvent.click(plan);
  await waitFor(() => expect(resolve).toHaveBeenCalledOnce());
  act(() => selectDesktopProject({ id: beta.id, label: beta.name, navigation: 'preserve-design' }));
  await act(async () => { release(); await pending; });
  expect(read).not.toHaveBeenCalled();
  expect(screen.queryByRole('dialog', { name: 'Plan review' })).toBeNull();
});
