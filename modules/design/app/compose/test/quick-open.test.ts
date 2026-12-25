import assert from 'node:assert/strict';
import { it } from 'node:test';
import { addVersion, addView, createProjectContent } from '../../../projects/src/content.ts';
import { projectId, versionId, viewId } from '../../../projects/src/ids.ts';
import { PROVISIONAL_REGISTRY_KEY, PROVISIONAL_REGISTRY_SCHEMA } from '../../../projects/src/registry.ts';
import { contentKey } from '../../../projects/src/repository.ts';
import { memoryFor } from '../../../projects/src/session.ts';
import { PROJECTS_KEY_ROOT, toJson } from '../../storage/index.ts';
import { createBridgeWorkspaceDocuments } from '../bridge-documents.ts';
import { createClosureWorkspace } from '../closure-workspace.ts';
import { createSampleDiscovery } from '../bridged-discovery.ts';
import type { DesignSessionMode } from '../design-session.tsx';
import { findDesignLinks } from '../quick-open-links.ts';
import { createDesignQuickOpen, type SavedScreen } from '../quick-open.ts';
import { createDesignReferenceReads } from '../reference-reads.ts';
import { createDesignWorkspace } from '../workspace.ts';
import { createMemoryTransport } from '../sample/memory-transport.ts';
import { createTransportDouble } from './bridge-double.ts';

const shell = { id: 'hq-local', name: 'Local projects' };
const now = '2026-01-01T00:00:00.000Z';
const registryKey = PROJECTS_KEY_ROOT + PROVISIONAL_REGISTRY_KEY;
const first = projectId('alpha');
const second = projectId('beta');
const home = viewId('home');
const signal = new AbortController().signal;
function content(project = first) {
  let value = addView(createProjectContent(project, now), { id: home, title: 'Checkout', kind: 'screen' }, now);
  for (const label of ['Original', 'Revised', 'Fictional']) {
    value = addVersion(value, { id: versionId(label), viewId: home, label,
      capture: { route: '/checkout', viewport: { w: 320, h: 600, dpr: 1 } },
      origin: label === 'Fictional' ? 'synthetic-fixture' : 'imported' }, now);
  }
  return value;
}

async function fixture(ids = [first, second]) {
  const host = createTransportDouble();
  const documents = createBridgeWorkspaceDocuments(host.transport);
  const registry = async (projects: typeof ids) => documents.putDocument(registryKey, toJson({
    schema: PROVISIONAL_REGISTRY_SCHEMA, projects: projects.map(id => ({ id, name: 'Storefront', createdAt: now })),
  }));
  await registry(ids);
  await documents.putDocument(PROJECTS_KEY_ROOT + contentKey(first), toJson(content()));
  await documents.putDocument(PROJECTS_KEY_ROOT + contentKey(second), toJson(content(second)));
  host.calls.length = 0;
  let discovery = 0;
  const workspace = createDesignWorkspace(documents, {}, { createDiscovery: () => { discovery++; return createSampleDiscovery(); } });
  let mode: DesignSessionMode = 'durable';
  const listeners = new Set<() => void>();
  const session = { mode: () => mode, subscribe(fn: () => void) { listeners.add(fn); return () => { listeners.delete(fn); }; } };
  const change = (next: DesignSessionMode) => { mode = next; for (const fn of listeners) fn(); };
  const source = createDesignQuickOpen(documents, workspace, session, createDesignReferenceReads);
  return { source, workspace, host, documents, change, registry, discovery: () => discovery };
}

it('reads only registry and version metadata, shares concurrent reads, and invalidates the affected project', async () => {
  const { source, host, workspace, discovery } = await fixture();
  assert.equal(host.calls.length, 0);
  const [results] = await Promise.all([source.list('Check', signal), source.list('Checkout', signal)]);
  assert.equal(results.partial, false);
  assert.equal(results.items.length, 6);
  assert.equal(results.items.some(item => item.title.includes('Fictional')), false);
  assert.deepEqual(new Set(results.items.flatMap(item => 'versionId' in item ? [item.projectName] : [])),
    new Set(['Storefront (1)', 'Storefront (2)']));
  assert.deepEqual(host.calls.map(call => call.route), ['doc.get', 'doc.get', 'doc.get']);
  host.calls.length = 0;
  workspace.contentEvents.notify(first);
  await source.list('Original', signal);
  assert.deepEqual(host.calls.map(call => call.params), [{ key: registryKey }, { key: PROJECTS_KEY_ROOT + contentKey(first) }]);
  assert.equal(discovery(), 0);
  assert.equal(workspace.activeProject.current(), null);
});

it('opens by project and exact version even with duplicate names and IDs, revealing only the selected view', async () => {
  const { source, workspace, host } = await fixture();
  const { items } = await source.list('Original', signal);
  const project = items.find(item => item.projectId === second && !('versionId' in item))!;
  const screen = items.find((item): item is SavedScreen =>
    item.projectId === first && 'versionId' in item && item.versionId === 'Original')!;
  const controller = await workspace.projectsFor(shell);
  controller.openProject(first);
  controller.setDetailFilters({ query: 'different', kinds: ['flow'] });
  controller.toggleView(home);
  await source.open(shell, project, signal);
  assert.equal(controller.getSnapshot().active?.projectId, second);
  await source.open(shell, screen, signal);
  assert.deepEqual(workspace.activeProject.current(), { id: first, name: 'Storefront' });
  const { session } = controller.getSnapshot();
  assert.equal(session.activeProjectId, first);
  const memory = memoryFor(session, first);
  assert.deepEqual(memory.selection, { viewId: home, versionId: 'Original' });
  assert.deepEqual(memory.filters, { query: '', kinds: [] });
  assert.deepEqual(memory.collapsedViews, []);
  assert.ok(host.calls.every(call => call.route === 'doc.get'));
});

it('rejects stale selections, cancellation and sample transitions without changing the active project', async () => {
  const { source, workspace, host, change, registry } = await fixture();
  const result = await source.list('Checkout', signal);
  const screen = result.items.find((item): item is SavedScreen => 'versionId' in item && item.projectId === first)!;
  await assert.rejects(source.open(shell, { ...screen, viewId: viewId('other') }, signal));
  const abort = new AbortController();
  const opening = source.open(shell, screen, abort.signal);
  abort.abort();
  await assert.rejects(opening);
  const late = source.list('Checkout', signal);
  change('sample');
  change('durable');
  await assert.rejects(late);
  change('sample');
  host.calls.length = 0;
  await assert.rejects(source.list('Checkout', signal));
  await assert.rejects(source.links(shell.id, 'Checkout', 20, signal));
  await assert.rejects(source.open(shell, screen, signal));
  assert.equal(host.calls.length, 0);
  change('durable');
  await registry([second]);
  await assert.rejects(source.open(shell, screen, signal));
  assert.equal(workspace.activeProject.current(), null);
  assert.equal((await workspace.projectsFor(shell)).getSnapshot().active, null);
});

it('bounds cold reads, keeps the active project in the scan, and preserves matches when one document fails', async () => {
  const { source, workspace, host } = await fixture([first, second, ...Array.from({ length: 30 }, (_, i) => projectId(`extra-${i}`))]);
  workspace.activeProject.set({ id: first, name: 'Storefront' });
  host.failWith((route, params) => {
    if (route === 'doc.get' && 'key' in params && params.key.endsWith('/extra-29')) throw new Error('Unavailable');
  });
  const result = await source.list('Checkout', signal);
  assert.equal(result.partial, true);
  assert.ok(result.items.some(item => item.projectId === first && 'versionId' in item));
  assert.equal(host.calls.length, 13);
  assert.ok(host.calls.every(call => call.route === 'doc.get'));
});

it('restricts link searches to shell-scoped references and requests and stops a long history at the read budget', async () => {
  const { host, documents } = await fixture();
  const rows = await findDesignLinks(documents, (_, options) => ({
    async list(scope) {
      assert.deepEqual(options, { includeVersions: false });
      assert.equal(scope, shell.id);
      return [
        { kind: 'request', entityId: 'draft', projectId: scope, title: 'Review', archived: false, destination: 'requests/requests' },
        { kind: 'request', entityId: 'foreign', projectId: first, title: 'Review', archived: false, destination: 'requests/requests' },
        { kind: 'version', entityId: 'version', projectId: scope, title: 'Review', archived: false, destination: 'projects/projects' },
      ];
    },
    async read() { throw new Error('Unexpected resolution'); },
  }), shell.id, 'Review', 20, () => true);
  assert.deepEqual(rows.map(row => row.entityId), ['draft']);
  await assert.rejects(findDesignLinks(documents, records => ({
    async list() {
      for (let i = 0; i < 100; i++) await records.getDocument('design/requests/example/draft');
      return [];
    },
    async read() { throw new Error('Unexpected resolution'); },
  }), shell.id, 'Review', 20, () => true), /Incomplete Design search/u);
  assert.equal(host.calls.length, 40);
  assert.ok(host.calls.every(call => call.route === 'doc.get'));
});

it('finds a request when the device holds more than a few requests', async () => {
  const documents = createBridgeWorkspaceDocuments(createMemoryTransport().transport);
  const closure = createClosureWorkspace(documents);
  const search = async (query: string) => (await findDesignLinks(documents, createDesignReferenceReads, first, query, 20, () => true)).map(row => row.title);
  for (let n = 1; n <= 10; n++) {
    await closure.requests.create({ title: `Checkout request ${n}`,
      sources: [{ projectId: first, viewId: home, versionId: 'Original', sourceRevision: 'r1' }] as never });
    assert.deepEqual(await search(`request ${n}`), [`Checkout request ${n}`], `with ${n} requests`);
  }
});
