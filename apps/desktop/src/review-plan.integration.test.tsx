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

const FAST = { interval: 5 };
const unused = () => null;
const rail = () => within(document.querySelector<HTMLElement>('aside[aria-label="HQ navigation"]')!);
const main = () => within(document.querySelector<HTMLElement>('main')!);
const header = () => within(document.querySelector<HTMLElement>('header[aria-label="HQ workspace"]')!);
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
  fireEvent.click(await main().findByRole('button', { name: alpha.name }, FAST));
  await waitFor(() => expect(design.designNavigation.getSnapshot().activeProject?.id).toBe(alpha.id), FAST);
  fireEvent.click(rail().getByRole('button', { name: 'Expand Project tools' }));
  fireEvent.click(rail().getByRole('button', { name: 'Requests' }));
  const plan = await main().findByRole('button', { name: 'Plan review' }, { timeout: 5_000, interval: 5 });
  expect(read).not.toHaveBeenCalled();
  expect(resolve).not.toHaveBeenCalled();
  return { original, draft, plan, planner, read, snapshot, resolve, memory };
}

it('creates only on confirmation and restores the exact draft on both Back and the Work card link', async () => {
  const { original, draft, plan, planner, snapshot, memory } = await mount();
  const requestId = original.state.requestId;
  fireEvent.click(plan);
  const confirm = await screen.findByRole('button', { name: 'Create in Work' }, FAST);
  expect(snapshot).not.toHaveBeenCalled();
  expect(planner.control.stored()).toEqual([]);
  fireEvent.click(confirm);
  await main().findByRole('button', { name: 'Open Design request' }, FAST);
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
  fireEvent.click(header().getByRole('button', { name: 'Back to Design request' }));
  await waitFor(() => expect(selected()).toBe(requestId), FAST);
  const requests = within(main().getByRole('list', { name: 'Requests' }));
  const other = requests.getByRole('button', { name: /Private annotation/u, current: false });
  fireEvent.click(other);
  expect(selected()).toBe(newer.state.requestId);
  fireEvent.click(rail().getByRole('button', { name: 'Work' }));
  fireEvent.click(await main().findByRole('article', { name: 'Review design request' }, FAST));
  fireEvent.click(await main().findByRole('button', { name: 'Open Design request' }, FAST));
  await waitFor(() => expect(selected()).toBe(requestId), FAST);
  fireEvent.click(header().getByRole('button', { name: 'Back to Review design request' }));
  expect(await main().findByRole('textbox', { name: 'Card title' }, FAST)).toHaveProperty('value', card!.title);
  expect(document.querySelector('[role="dialog"][aria-label="Plan review"]')).toBeNull();
  expect(planner.control.stored()).toEqual([card]);
  expect(memory.writes()).toBe(writes);
});

it('keeps a saved Design request out of the example Planner and does not reopen capture on a domain switch', async () => {
  const { plan, planner, snapshot } = await mount(true);
  fireEvent.click(plan);
  const dialog = within(await screen.findByRole('dialog', { name: 'Plan review' }, FAST));
  expect(dialog.getByText(/Example cards stay separate/u)).toBeTruthy();
  expect(dialog.queryByRole('button', { name: 'Create in Work' })).toBeNull();
  fireEvent.click(dialog.getByRole('button', { name: 'Close' }));
  fireEvent.click(rail().getByRole('button', { name: 'Design' }));
  await main().findByRole('button', { name: 'Plan review' }, FAST);
  fireEvent.click(rail().getByRole('button', { name: 'Work' }));
  await main().findByLabelText('Capture to Inbox', undefined, FAST);
  expect(document.querySelector('[role="dialog"][aria-label="Plan review"]')).toBeNull();
  expect(snapshot).not.toHaveBeenCalled();
  expect(planner.control.stored()).toEqual([]);
});

it('reads the saved revision again before creating a card', async () => {
  const { original, plan, planner } = await mount();
  fireEvent.click(plan);
  const confirm = await screen.findByRole('button', { name: 'Create in Work' }, FAST);
  original.edit({ type: 'set-intent', intent: 'Changed in another window' });
  await original.flush();
  fireEvent.click(confirm);
  await screen.findByText(/saved request changed or is unavailable/u, undefined, FAST);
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
  await waitFor(() => expect(resolve).toHaveBeenCalledOnce(), FAST);
  act(() => selectDesktopProject({ id: beta.id, label: beta.name, navigation: 'preserve-design' }));
  await act(async () => { release(); await pending; });
  expect(read).not.toHaveBeenCalled();
  expect(document.querySelector('[role="dialog"][aria-label="Plan review"]')).toBeNull();
});
