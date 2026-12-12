import assert from 'node:assert/strict';
import { it } from 'node:test';
import type { DesignServiceTransport } from '@hq/contracts/services';
import { LOCAL_HOST_ID } from '../../../discovery/src/adapters/local-directory.ts';
import { CATALOG_CACHE_KEY, parseCatalogCache } from '../../../discovery/src/cache.ts';
import { hostId } from '../../../discovery/src/contract.ts';
import { FakeSourceAdapter, fixtureEntry, fixturePreview, fixtureSnapshot } from '../../../discovery/src/fakes.ts';
import { buildCatalogView } from '../../../discovery/src/view-model.ts';
import { createProjectsSection, createProvisionalLocalRegistry } from '../../../projects/src/index.ts';
import { createFakeClock, createFakeThumbnailPort, createSpyStorage, sequentialIds } from '../../../projects/fakes/index.ts';
import { createBridgedDiscovery, createEnrolledDiscovery } from '../bridged-discovery.ts';
import { withDiscoveryAutoRefresh } from '../discovery-auto-refresh.ts';
import type { InteractiveCatalogItem } from '../runtime-ports.ts';

type Item = InteractiveCatalogItem & { generation?: number; lastSuccessAt?: string };

async function item(kind: 'gallery-index' | 'jones-project', root = 'root'): Promise<Item> {
  const entry = await fixtureEntry(hostId(kind === 'gallery-index' ? 'gallery:demo' : 'jones:demo'), {
    root, name: 'Shared title', path: kind === 'gallery-index' ? 'pages/app' : 'app',
    previews: [(await fixturePreview('not-available-in-the-registry')).ref],
  });
  return {
    entry: { ...entry, metadata: { sourceKind: kind, launchUrl: 'https://example.invalid/private', route: '/private' } },
    hostLabel: kind === 'gallery-index' ? 'Gallery' : 'Jones', freshness: 'ready',
  };
}

function desktop(preview?: Awaited<ReturnType<typeof fixturePreview>>) {
  const state = { root: '', offline: false, scans: 0, failScan: false, reads: 0, cache: null as { text: string } | null };
  const transport = { async call(route: string, input: { value?: { text: string } }) {
    if (state.offline) return { ok: false, kind: 'unavailable' };
    if (route === 'catalog.chooseRoot') state.root = 'chosen';
    if (route === 'catalog.forget') state.root = '';
    if (['catalog.roots', 'catalog.chooseRoot', 'catalog.forget'].includes(route)) {
      return { ok: true, value: state.root ? [{ rootId: state.root, label: 'Selected folder' }] : [] };
    }
    if (route === 'cache.get') return { ok: true, value: state.cache && { value: state.cache } };
    if (route === 'cache.put') { state.cache = input.value!; return { ok: true, value: {} }; }
    if (route === 'catalog.preview' && preview) {
      state.reads++;
      assert.deepEqual(input, { ref: preview.ref });
      return { ok: true, value: preview.bytes };
    }
    if (route === 'catalog.snapshot') {
      if (state.failScan) return { ok: false, kind: 'unavailable' };
      const snapshot = await fixtureSnapshot(LOCAL_HOST_ID, ++state.scans, [{ root: state.root, path: 'local', name: 'Shared title',
        previews: preview ? [preview.ref] : [] }]);
      return { ok: true, value: { ...snapshot, entries: snapshot.entries.map(entry => ({ ...entry, metadata: {} })) } };
    }
    throw new Error(`Unexpected catalog operation: ${route}`);
  } } as unknown as DesignServiceTransport;
  return { state, transport };
}

function sources(list: () => Promise<readonly Item[]>) {
  const listeners = new Set<() => void>();
  return {
    list, listeners,
    subscribe(listener: () => void) { listeners.add(listener); return () => { listeners.delete(listener); }; },
    change() { for (const listener of listeners) listener(); },
  };
}

it('shares verified, read-only Gallery and Jones identities across both views without scanning on render', async (t) => {
  const { state, transport } = desktop();
  const gallery = await item('gallery-index');
  const jones = await item('jones-project');
  const other = await item('gallery-index', 'different-root');
  const stale = '2025-01-01T00:00:00.000Z';
  let reads = 0;
  const enrolled = sources(async () => {
    reads++;
    return [{ ...gallery, generation: 7, lastSuccessAt: stale }, { ...jones, freshness: 'partial' }, { ...other, generation: 2 }];
  });
  const env = await createBridgedDiscovery(transport, { enrolled });
  t.after(() => env.service.dispose());
  const { readPort } = env;
  await readPort.load();
  const snapshot = env.service.getState();
  const entries = readPort.current();
  const view = buildCatalogView(snapshot, { now: Date.now(), adapterLabels: env.adapterLabels });
  assert.deepEqual(view.rows.map(row => row.key).sort(), entries.map(row => row.sourceProjectId).sort());
  assert.equal(view.rows.length, 3);
  assert.ok(view.rows.every(row => row.readOnly && !row.fake && !row.preview && row.sameTitleCount === 2));
  const first = entries.find(row => row.sourceProjectId === gallery.entry.sourceProjectId)!;
  assert.deepEqual([first.hostId, first.rootId, first.sourceKind, first.snapshotGeneration], [gallery.entry.hostId, 'root', 'gallery-index', 7]);
  assert.deepEqual(first.freshness, { status: 'stale', generation: 7, lastSuccessAt: stale });
  const second = entries.find(row => row.sourceProjectId === jones.entry.sourceProjectId)!;
  assert.equal(second.freshness.status, 'partial');
  assert.equal(second.snapshotGeneration, null);
  assert.equal(snapshot.catalog.records[second.sourceProjectId]!.freshness.generation, null);
  assert.equal(snapshot.catalog.sources[gallery.entry.hostId]!.generation, null, 'two roots do not share a generation');
  assert.doesNotMatch(JSON.stringify([entries, snapshot]), /example\.invalid|private|launchUrl|sha256:/u);
  assert.equal(await env.service.open(), snapshot);
  assert.equal(env.service.getState(), snapshot);
  assert.equal(readPort.current(), entries);
  assert.equal(await readPort.load(), readPort.status());
  assert.equal(reads, 1);
  assert.equal(state.scans, 0);
  assert.equal(state.cache, null);
});

it('keeps saved projects usable during a blocked list, ignores superseded responses and withdraws revoked rows', async (t) => {
  const { transport, state } = desktop();
  state.offline = true;
  const gallery = await item('gallery-index');
  let resolve!: (items: readonly Item[]) => void;
  const held = new Promise<readonly Item[]>(done => { resolve = done; });
  let list = () => held;
  const enrolled = sources(() => list());
  const env = withDiscoveryAutoRefresh(await createEnrolledDiscovery(enrolled, transport));
  t.after(() => { env.stopAutoRefresh(); env.service.dispose(); });
  const original = env.readPort.load();
  const options = { storage: createSpyStorage(), clock: createFakeClock(), ids: sequentialIds('saved') };
  const registry = createProvisionalLocalRegistry(options);
  const saved = await registry.create({ name: 'Shared title' });
  const { controller, ready } = createProjectsSection({ ...options, registry, thumbnails: createFakeThumbnailPort(), catalog: env.readPort });
  t.after(() => controller.dispose());
  await ready;
  assert.equal(controller.getSnapshot().registry.projects[0]!.id, saved.id);
  assert.equal(env.readPort.status().localUnavailable, true);
  list = async () => [{ ...gallery, generation: 5 }];
  enrolled.change();
  await env.readPort.load();
  assert.equal(controller.getSnapshot().gallery.flatMap(group => group.items).length, 2);
  list = async () => { throw new Error('https://example.invalid/private'); };
  enrolled.change();
  assert.deepEqual(controller.getSnapshot().catalog, []);
  assert.equal((await env.readPort.load()).enrolled, 'unavailable');
  assert.equal(controller.getSnapshot().registry.projects.length, 1);
  list = async () => [];
  enrolled.change();
  await env.readPort.load();
  resolve([gallery]);
  await original;
  assert.deepEqual(env.readPort.current(), []);
  assert.deepEqual(Object.keys(env.service.getState().catalog.records), []);
  state.offline = false;
  list = async () => [{ ...gallery, generation: 4 }];
  assert.equal((await env.readPort.reload()).enrolled, 'partial');
  assert.deepEqual(controller.getSnapshot().catalog, [], 'an earlier generation cannot restore a revoked row');
  list = async () => [{ ...gallery, generation: 6, freshness: 'offline' }];
  await env.service.refresh();
  assert.equal(controller.getSnapshot().catalog[0]!.freshness.status, 'offline');
  assert.equal(env.readPort.status().localUnavailable, false);
  env.stopAutoRefresh();
  assert.equal(enrolled.listeners.size, 0);
});

it('retries enrolled sources independently from a local folder, even when neither has any projects', async (t) => {
  const { state, transport } = desktop();
  let reads = 0;
  const env = await createEnrolledDiscovery(sources(async () => { reads++; return []; }), transport);
  t.after(() => env.service.dispose());
  await env.readPort.load();
  const first = reads;
  state.offline = true;
  const status = await env.readPort.reload();
  assert.equal(reads, first + 1);
  assert.equal(status.localUnavailable, false, 'a remote retry must not probe or forget local folders');
  state.offline = false;
  await env.refresh();
  assert.equal(reads, first + 1, 'a local retry must not replace the remote inventory');
});

it('keeps the local cache independent through selection, reopening, external replacement and forget', async (t) => {
  const { state, transport } = desktop();
  const gallery = await item('gallery-index');
  const enrolled = sources(async () => [gallery]);
  const env = withDiscoveryAutoRefresh(await createEnrolledDiscovery(enrolled, transport));
  t.after(() => { env.stopAutoRefresh(); env.service.dispose(); });
  await env.readPort.load();
  await env.chooseRoot();
  assert.equal(state.scans, 1);
  assert.equal(env.readPort.current().length, 2);
  const cache = await parseCatalogCache((await env.cache.readDocument(CATALOG_CACHE_KEY))!);
  assert.ok(cache.kind === 'ok');
  assert.deepEqual(Object.keys(cache.catalog.sources), [LOCAL_HOST_ID]);
  assert.deepEqual(Object.values(cache.catalog.records).map(row => row.entry.hostId), [LOCAL_HOST_ID]);
  const reopened = await createEnrolledDiscovery(sources(async () => { throw new Error('offline'); }), transport);
  t.after(() => reopened.service.dispose());
  await reopened.readPort.load();
  assert.deepEqual(reopened.readPort.current().map(row => [row.hostId, row.freshness.status]), [[LOCAL_HOST_ID, 'stale']]);
  state.root = 'replacement';
  enrolled.change();
  await env.readPort.load();
  assert.deepEqual(env.readPort.current().map(row => row.hostId), [gallery.entry.hostId]);
  assert.equal(state.scans, 1, 'an enrollment notification cannot start a local scan');
  await env.refresh();
  assert.equal(env.readPort.current().find(row => row.hostId === LOCAL_HOST_ID)!.rootId, 'replacement');
  await env.forget();
  assert.deepEqual(env.readPort.current().map(row => row.hostId), [gallery.entry.hostId]);
  assert.equal(enrolled.listeners.size, 1);
});

it('loads only a current scanned tile through the folder reader and withdraws it without deleting cached names', async (t) => {
  const preview = await fixturePreview('local card');
  const { state, transport } = desktop(preview);
  const registry = sources(async () => []);
  const env = await createEnrolledDiscovery(registry, transport);
  t.after(() => env.service.dispose());
  await env.readPort.load();
  const options = { storage: createSpyStorage(), clock: createFakeClock(), ids: sequentialIds('tiles') };
  const blobs = createFakeThumbnailPort();
  const { controller, ready } = createProjectsSection({ ...options, registry: createProvisionalLocalRegistry(options),
    thumbnails: blobs, catalog: env.readPort });
  t.after(() => controller.dispose());
  await ready;
  await env.chooseRoot();
  const row = () => controller.getSnapshot().gallery.flatMap(group => group.items).find(tile => tile.kind === 'source')!;
  const read = async () => {
    const ref = row().thumbnail!;
    let release: (() => void) | undefined;
    try {
      return await new Promise<string>(resolve => {
        release = controller.thumbnails.subscribe(ref, 'visible', status => {
          if (status.status !== 'pending') resolve(status.status);
        });
      });
    } finally { release?.(); }
  };
  const old = row().thumbnail!;
  const entry = env.readPort.current()[0]!;
  const signal = new AbortController().signal;
  assert.equal(state.reads, 0);
  assert.equal(await read(), 'ready');
  assert.deepEqual(controller.thumbnails.peek(old), {
    status: 'ready', value: 'data:image/png;base64,' + Buffer.from(preview.bytes).toString('base64'),
  });
  await assert.rejects(env.readPort.readPreview!({ ...entry }, signal), /current folder preview/);
  const reopened = await createEnrolledDiscovery(sources(async () => []), transport);
  t.after(() => reopened.service.dispose());
  await reopened.readPort.load();
  await assert.rejects(reopened.readPort.readPreview!(reopened.readPort.current()[0]!, signal), /current folder preview/);
  state.failScan = true;
  await assert.rejects(env.refresh(), /Cached projects remain available/);
  assert.equal(row().title, 'Shared title');
  assert.equal(controller.thumbnails.peek(old), undefined);
  assert.equal(await read(), 'error');
  assert.equal(state.reads, 1);
  state.failScan = false;
  await env.refresh();
  assert.equal(await read(), 'ready');
  await assert.rejects(env.readPort.readPreview!(entry, signal), /current folder preview/);
  const latest = row().thumbnail!;
  const pending = env.readPort.readPreview!(env.readPort.current()[0]!, signal);
  const withdrawn = env.service.setContext({ id: 'other', hostIds: [] });
  await assert.rejects(pending, /expired/);
  await withdrawn;
  assert.equal(controller.thumbnails.peek(latest), undefined);
  assert.equal(await read(), 'error');
  await env.service.setContext({ id: 'all', hostIds: [LOCAL_HOST_ID] });
  assert.equal(await read(), 'ready');
  const restored = row().thumbnail!;
  state.root = 'replacement';
  registry.change();
  await env.readPort.load();
  assert.equal(controller.thumbnails.peek(restored), undefined);
  assert.equal(row(), undefined);
  await env.refresh();
  assert.equal(await read(), 'ready');
  const replacement = row().thumbnail!;
  await env.forget();
  assert.equal(controller.thumbnails.peek(replacement), undefined);
  assert.equal(row(), undefined);
  assert.deepEqual(blobs.requested, [], 'no read or fallback through saved evidence');
});

it('refuses fixture injection before reading either source and drops ambiguous, foreign and malformed registry rows', async (t) => {
  const { transport } = desktop();
  const good = await item('jones-project');
  const duplicate = await item('gallery-index');
  const withdrawn = await item('gallery-index', 'removed');
  let calls = 0;
  const enrolled = sources(async () => {
    calls++;
    return [good, duplicate, duplicate, withdrawn,
      { ...good, entry: { ...good.entry, hostId: LOCAL_HOST_ID } },
      { ...good, entry: { ...good.entry, relativePath: 'changed' } },
      { ...good, entry: { ...good.entry, metadata: { kind: 'synthetic' } } },
      { ...good, entry: { ...good.entry, displayName: 'https://example.invalid/private' } },
      { ...withdrawn, freshness: 'missing-at-source' }];
  });
  await assert.rejects(createBridgedDiscovery(transport, { enrolled, sources: [{
    adapterKey: 'fake', hostId: hostId('fake'), label: 'Fixture', adapter: new FakeSourceAdapter(),
  }] }), /synthetic/u);
  assert.equal(calls, 0);
  const env = await createEnrolledDiscovery(enrolled, transport);
  t.after(() => env.service.dispose());
  assert.equal((await env.readPort.load()).enrolled, 'partial');
  assert.deepEqual(env.readPort.current().map(row => row.sourceProjectId), [good.entry.sourceProjectId]);
});
