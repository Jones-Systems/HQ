import { expect, it } from 'vitest';
import { mkdtemp, readFile, realpath, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createSourceHost } from './host';
import type { CatalogSnapshot } from '@hq/contracts/catalog';
import { mapGalleryIndex } from '../../../../modules/design/discovery/src/adapters/gallery-index.ts';
import { sha256Hex, utf8 } from '../../../../modules/design/discovery/src/jcs.ts';
import { createGenerationConsumer, type GenerationBinding, type GenerationIdentity, type GenerationManifest } from './generations/index.js';
import { canonicalJson, sha256 } from './generations/canonical-json.js';
import { fileRoute, manifestRoute, rootRoute } from './generations/paths.js';
import type { FetchPort } from '../jones-code/wire.js';
const tmpBase = realpath(tmpdir());
async function makeFixture() {
  const userData = await mkdtemp(join(await tmpBase, 'hq-sources-'));
  const envCalls: unknown[] = [], projectCalls: string[] = [], catalogCalls: unknown[] = [];
  let failProjectsOnce: Error | null = null;
  const jones = {
    environment: async () => { envCalls.push([]); return { hostId: 'jones-one', fingerprint: 'fp' }; },
    projects: async (hostId: string) => {
      projectCalls.push(hostId);
      if (failProjectsOnce) { const err = failProjectsOnce; failProjectsOnce = null; throw err; }
      return { projects: [], nextCursor: null };
    },
    failProjectsOnce(err: Error) { failProjectsOnce = err; },
    envCalls, projectCalls,
  };
  const mapper = async (_input: unknown, context: unknown) => ({ ...(context as object), complete: true, entries: [] }) as CatalogSnapshot;
  const catalog = { call: async () => { catalogCalls.push([]); return { ok: true as const, value: [] }; }, calls: catalogCalls };
  const host = createSourceHost({ userData, catalog, jones, mappers: async () => ({ jones: mapper, gallery: mapper }) });
  return { userData, host, jones, mapper, catalog };
}
async function withFixture<T>(run: (f: Awaited<ReturnType<typeof makeFixture>>) => Promise<T>): Promise<T> {
  const f = await makeFixture();
  try { return await run(f); }
  finally { await rm(f.userData, { recursive: true, force: true }); }
}
it.concurrent('keeps credentials and URLs out of source status and retains last-good after offline refresh', () => withFixture(async f => {
  const enrolled = await f.host.call('enrollJones', { label: 'First environment' }); expect(enrolled.ok).toBe(true);
  const first = (enrolled as { ok: true; value: { sourceId: string; generation: number }[] }).value[0]!;
  expect(first.generation).toBe(1);
  f.jones.failProjectsOnce(Error('offline'));
  const refreshed = await f.host.call('refresh', { sourceId: first.sourceId });
  expect(refreshed).toMatchObject({ ok: true, value: [{ state: 'stale', generation: 2, lastSuccessAt: expect.any(String) }] });
  expect(JSON.stringify(refreshed)).not.toMatch(/accessToken|workspaceRoot|baseUrl/);
  expect(f.jones.projectCalls.at(-1)).toBe('jones-one');
}));
it.concurrent('persists generation across restart and keeps failed refresh generations consumed', () => withFixture(async f => {
  const enrolled = await f.host.call('enrollJones', { label: 'Environment' }) as { ok: true; value: { sourceId: string }[] };
  const host = createSourceHost({ userData: f.userData, catalog: f.catalog, jones: f.jones, mappers: async () => ({ jones: f.mapper, gallery: f.mapper }) });
  expect(await host.call('refresh', { sourceId: enrolled.value[0]!.sourceId })).toMatchObject({ ok: true, value: [{ generation: 2 }] });
}));
it.concurrent('preserves the v1 catalog preimage before registry initialization', () => withFixture(async f => {
  const preimage = JSON.stringify({ generation: 91, root: null });
  await writeFile(join(f.userData, 'design-catalog.json'), preimage);
  await f.host.call('status', {});
  expect(await readFile(join(f.userData, 'sources/catalog-v1-preimage.json'), 'utf8')).toBe(preimage);
  expect(await readFile(join(f.userData, 'design-catalog.json'), 'utf8')).toBe(preimage);
}));
it.concurrent('refuses untrusted URLs, route extras, and unknown source handles', () => withFixture(async f => {
  for (const baseUrl of ['http://private.example/', 'https://user:secret@example.com/', 'file:///tmp/']) expect(await f.host.call('enrollGallery', { baseUrl, label: 'Gallery' })).toEqual({ ok: false, kind: 'invalid' });
  expect(await f.host.call('status', { token: 'leak' })).toEqual({ ok: false, kind: 'invalid' });
  expect(await f.host.call('refresh', { sourceId: 'missing' })).toEqual({ ok: false, kind: 'stale' });
}));
it.concurrent('reads a gallery as ready when every metadata file is fetched, whatever asset files its manifest lists', () => withFixture(async f => {
  const index = { schema: 'gallery-index/v1', title: 'Synthetic', summary: '', projects: [{ id: 'sample', name: 'Example', sourceType: 'collection', runtimeRelease: 'r1',
    collectionHref: 'projects/sample/', entries: [{ id: 'direction-a', title: 'Example', presentationType: 'website', launchHref: 'projects/sample/sites/home.html' }] }] };
  const collection = { variations: [{ id: 'direction-a', presentation: { type: 'website', url: 'sites/home.html' } }] };
  const served: Record<string, Uint8Array> = { 'data/gallery-index.json': utf8(JSON.stringify(index)), 'projects/sample/data/collection.json': utf8(JSON.stringify(collection)) };
  const hashes: Record<string, string> = {};
  for (const [path, bytes] of Object.entries(served)) hashes[path] = await sha256Hex(bytes);
  for (const asset of ['projects/sample/sites/home.html', 'previews/direction-a.png', 'assets/app.js']) hashes[asset] = 'a'.repeat(64);
  served['registry-export-manifest.json'] = utf8(JSON.stringify({ schema: 'gallery-registry-export/v1', algorithm: 'sha256', files: hashes }));
  const fetched: string[] = [];
  const fetch = (async (url: URL | RequestInfo) => {
    const path = new URL(String(url)).pathname.slice(1); fetched.push(path);
    return served[path] ? new Response(served[path]) : new Response(null, { status: 404 });
  }) as unknown as typeof globalThis.fetch;
  const host = createSourceHost({ userData: f.userData, catalog: f.catalog, jones: f.jones, fetch,
    mappers: async () => ({ jones: f.mapper, gallery: mapGalleryIndex as never }) });
  const enrolled = await host.call('enrollGallery', { baseUrl: 'https://gallery.example.test/', label: 'Gallery' });
  expect(enrolled).toMatchObject({ ok: true, value: [{ kind: 'gallery', state: 'ready' }] });
  expect((enrolled as { ok: true; value: { detail?: string }[] }).value[0]!.detail).toBeUndefined();
  expect(fetched.sort()).toEqual(['data/gallery-index.json', 'projects/sample/data/collection.json', 'registry-export-manifest.json']);
}));

const binding: GenerationBinding = { origin: 'http://127.0.0.1:43210', publisherId: 'host-publisher', hostId: 'host-one',
  rootId: 'root-one', bindingRevision: 'revision-one', scopeDigest: 'a'.repeat(64), consistencyMode: 'observed-files-v1' };
function publication(sequence = '9007199254740993', text = 'last-good bytes', epoch = '9007199254740995') {
  const bytes = new TextEncoder().encode(text);
  const files = [{ path: 'page.txt', size: bytes.length, sha256: sha256(bytes), media_type: 'text/plain' }];
  const manifest: GenerationManifest = { schema: 'hq-sync.manifest/v1', publisher_id: binding.publisherId, host_id: binding.hostId,
    root_id: binding.rootId, binding_revision: binding.bindingRevision, scope_digest: binding.scopeDigest, epoch, sequence,
    predecessor: null, published_at: '2026-03-04T05:06:07Z',
    capture: { method: binding.consistencyMode, observation_id: 'host-observation', started_at: '2026-03-04T05:06:00Z',
      finished_at: '2026-03-04T05:06:07Z', source_generation: null, source_inventory_sha256: null, point_in_time: false,
      application_completion: 'not-asserted' },
    inventory: { enumeration: 'complete-within-declared-scope', file_count: 1, total_bytes: bytes.length, inventory_sha256: sha256(canonicalJson(files)) },
    files, presentations: [{ id: 'page', kind: 'file', entry_path: 'page.txt', preview_path: null,
      dependency_mode: 'independent-file', required_paths: ['page.txt'] }], retention_policy: 'no-automatic-deletion-v1' };
  const manifestBytes = canonicalJson(manifest);
  const identity: GenerationIdentity = { rootId: binding.rootId, epoch, sequence, manifestSha256: sha256(manifestBytes) };
  const published = { epoch, sequence, manifest_sha256: identity.manifestSha256 };
  const ref = { schema: 'hq-sync.ref/v1', publisher_id: binding.publisherId, host_id: binding.hostId, root_id: binding.rootId,
    binding_revision: binding.bindingRevision, scope_digest: binding.scopeDigest, ...published, manifest_path: manifestRoute(identity) };
  const health = { schema: 'hq-sync.health/v1', publisher_id: binding.publisherId, publisher_instance_id: 'host-process',
    root_id: binding.rootId, binding_revision: binding.bindingRevision, scope_digest: binding.scopeDigest, observation_sequence: sequence,
    last_attempt_at: null, last_success_at: null, last_success_age_ms: null, source_status: 'ok', reason: 'source_ok',
    observed_inventory_sha256: null, published, pending_change: false, storage_status: 'ok' };
  return { bytes, manifest, manifestBytes, identity, ref, health };
}
async function withGenerationFixture<T>(run: (f: Awaited<ReturnType<typeof makeGenerationFixture>>) => Promise<T>): Promise<T> {
  const f = await makeGenerationFixture();
  try { return await run(f); }
  finally { await rm(f.userData, { recursive: true, force: true }); }
}
async function makeGenerationFixture() {
  const f = await makeFixture();
  const remote = { value: publication(), offline: false };
  let fetchCalls = 0;
  const fetcher: FetchPort = async input => {
    fetchCalls++;
    if (remote.offline) throw Error('synthetic offline');
    const path = new URL(typeof input === 'string' ? input : input instanceof URL ? input.href : input.url).pathname;
    const v = remote.value;
    if (path === rootRoute(binding.rootId) + '/ref.json') return new Response(canonicalJson(v.ref));
    if (path === rootRoute(binding.rootId) + '/health.json') return new Response(canonicalJson(v.health));
    if (path === manifestRoute(v.identity)) return new Response(v.manifestBytes);
    if (path === fileRoute(v.identity, 'page.txt')) return new Response(v.bytes);
    return new Response(null, { status: 404 });
  };
  const storeRoot = join(f.userData, 'generation-store');
  const hostFor = (enrolledBinding = binding) => createSourceHost({ userData: f.userData, catalog: f.catalog, jones: f.jones,
    mappers: async () => ({ jones: f.mapper, gallery: f.mapper }),
    generations: createGenerationConsumer({ storeRoot, binding: enrolledBinding, fetch: fetcher }) });
  return { ...f, host: hostFor(), hostFor, remote, fetchCount: () => fetchCalls };
}
it.concurrent('leaves the generation capability absent and existing enrollment explicit without injection', () => withFixture(async f => {
  expect(f.host).not.toHaveProperty('generations');
  expect(await f.host.call('status', {})).toEqual({ ok: true, value: [] });
  expect(f.jones.envCalls).toHaveLength(0);
  expect(f.jones.projectCalls).toHaveLength(0);
  expect(f.catalog.calls).toHaveLength(0);
}));
it.concurrent('adapts typed activation and current results while preserving retained offline reads across restart', () => withGenerationFixture(async f => {
  const v = f.remote.value, generations = f.host.generations!;
  expect(f.fetchCount()).toBe(0);
  expect(await generations.current()).toBeNull();
  expect(await generations.manifest()).toBeNull();
  expect(await generations.readBlob('page.txt')).toEqual({ ok: false, reason: 'not_in_generation' });
  const result = await generations.refresh();
  expect(result).toMatchObject({ status: 'activated', generation: v.identity, previous: null, health: { matchesRef: true } });
  if (result.status !== 'activated') throw Error('Expected activation');
  const identity: GenerationIdentity = result.generation;
  expect(identity.epoch).toBe('9007199254740995');
  expect(identity.sequence).toBe('9007199254740993');
  expect(await generations.refresh()).toMatchObject({ status: 'current', generation: identity });
  expect(await generations.manifest()).toEqual(v.manifest);
  expect(await generations.readBlob('page.txt')).toEqual({ ok: true, bytes: v.bytes, mediaType: 'text/plain' });
  f.remote.offline = true;
  expect(await generations.refresh()).toEqual({ status: 'held', reason: 'transport_unavailable', lastGood: identity });
  const restarted = f.hostFor().generations!, calls = f.fetchCount();
  expect(await restarted.current()).toEqual(identity);
  expect(await restarted.manifest()).toEqual(v.manifest);
  expect(await restarted.readBlob('page.txt')).toEqual({ ok: true, bytes: v.bytes, mediaType: 'text/plain' });
  expect(await restarted.readBlob('../page.txt')).toEqual({ ok: false, reason: 'invalid_path' });
  expect(f.fetchCount()).toBe(calls);
  expect(f.catalog.calls).toHaveLength(0);
  expect(f.jones.envCalls).toHaveLength(0);
  expect(f.jones.projectCalls).toHaveLength(0);
}));
it.concurrent('preserves consumer scope and generation fences without enrolling or rebinding legacy sources', () => withGenerationFixture(async f => {
  const v = f.remote.value, generations = f.host.generations!;
  await generations.refresh();
  for (const [candidate, reason] of [
    [publication('9007199254740992'), 'sequence_regression'],
    [publication(v.identity.sequence, 'conflicting bytes'), 'equal_sequence_digest_mismatch'],
    [publication('1', 'unreconciled epoch', '9007199254740996'), 'epoch_reconciliation_required'],
  ] as const) {
    f.remote.value = candidate;
    expect(await generations.refresh()).toEqual({ status: 'held', reason, lastGood: v.identity });
    expect(await generations.current()).toEqual(v.identity);
    expect(await generations.readBlob('page.txt')).toEqual({ ok: true, bytes: v.bytes, mediaType: 'text/plain' });
  }
  for (const changed of [{ bindingRevision: 'revision-two' }, { scopeDigest: 'b'.repeat(64) }, { hostId: 'host-two' }]) {
    const rebound = f.hostFor({ ...binding, ...changed }).generations!, calls = f.fetchCount();
    expect(await rebound.refresh()).toMatchObject({ status: 'held', reason: 'binding_mismatch' });
    expect(await rebound.current()).toBeNull();
    expect(await rebound.manifest()).toBeNull();
    expect(await rebound.readBlob('page.txt')).toEqual({ ok: false, reason: 'unavailable' });
    expect(f.fetchCount()).toBe(calls);
  }
  expect(await f.host.call('status', {})).toEqual({ ok: true, value: [] });
  const enrolled = await f.host.call('enrollJones', { label: 'Explicit legacy enrollment' });
  expect(enrolled).toMatchObject({ ok: true, value: [{ generation: 1, hostId: 'jones-one', state: 'ready' }] });
  expect(await generations.current()).toEqual(v.identity);
  for (const route of ['current', 'manifest', 'readBlob']) expect(await f.host.call(route, {})).toEqual({ ok: false, kind: 'invalid' });
}));
