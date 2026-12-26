import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { CatalogSnapshot, SourceParams, SourceValues } from '@hq/contracts/catalog';
import { interactiveTarget } from '../../../../modules/design/app/compose/runtime-ports.ts';
import { createSourceHost } from './host.js';
import type { State } from './registry.js';

const web = 'https://preview.example.test/';
const loopback = 'http://127.0.0.1:4567/';
const gallery = 'https://gallery.example.test/';

function inventory(context: unknown, urls: readonly string[], complete = true): CatalogSnapshot {
  const { hostId, rootId, generation, observedAt, hostFingerprint } = context as CatalogSnapshot & { rootId: string };
  return { hostId, generation, observedAt, hostFingerprint, complete,
    entries: urls.map((launchUrl, i) => ({
      sourceProjectId: `${hostId}-${rootId}-${i}`, hostId, rootId, relativePath: String(i), displayName: `Project ${i}`,
      repoIdentity: { localOnly: true }, previews: [],
      metadata: { experienceKind: 'website', launchStatus: 'available', launchUrl, detailsUrl: launchUrl },
    })) } as CatalogSnapshot;
}

function registry() {
  const disk: { value: State } = { value: { schema: 'hq.sources/v2', sources: [] } };
  const store = {
    read: async () => structuredClone(disk.value),
    write: vi.fn(async (next: State) => { disk.value = JSON.parse(JSON.stringify(next)); }),
  };
  const remote = { hostId: 'jones-one', urls: [web], complete: true };
  const jones = {
    environment: vi.fn(async (hostId = remote.hostId) => ({ hostId, fingerprint: 'fp-' + hostId })),
    projects: vi.fn(async () => ({ projects: [], nextCursor: null })),
  };
  const map = async (_: unknown, context: unknown) => inventory(context, remote.urls, remote.complete);
  const fetch = vi.fn(async () => new Response('{"files":{}}'));
  const local = { rootId: 'root-a', generation: 0, offline: false, complete: true };
  const catalog = { call: vi.fn(async (route: unknown) => {
    if (route === 'catalog.forget') local.rootId = '';
    if (route !== 'catalog.snapshot') return { ok: true as const, value: local.rootId ? [{ rootId: local.rootId }] : [] };
    if (local.offline) return { ok: false as const, kind: 'unavailable' as const };
    const context = { hostId: 'laptop-local', rootId: local.rootId, generation: ++local.generation, observedAt: new Date().toISOString() };
    return { ok: true as const, value: inventory(context, [loopback], local.complete) };
  }) };
  const restart = () => createSourceHost({ userData: 'unused', store, catalog, jones, fetch, mappers: async () => ({ gallery: map, jones: map }) });
  const host = restart();
  return { host, restart, disk, store, remote, jones, fetch, local, catalog };
}

type Host = ReturnType<typeof createSourceHost>;
async function read<R extends keyof SourceParams>(host: Host, route: R, params: SourceParams[R]): Promise<SourceValues[R]> {
  const result = await host.call(route, params);
  if (!result.ok) throw Error(`${route} refused: ${result.kind}`);
  return result.value as SourceValues[R];
}

it('restarts after a 33rd cumulative enrollment and enforces 32 active across all routes before choosing a folder', async () => {
  const f = registry();
  for (let i = 0; i < 32; i++) {
    f.remote.hostId = 'jones-' + i;
    await read(f.host, 'enrollJones', { label: 'Host ' + i });
  }
  const full = await read(f.host, 'status', {});
  const first = full[0]!;
  f.remote.hostId = 'overflow';
  const refused = { ok: false, kind: 'invalid' };
  expect(await f.host.call('enrollJones', { label: 'Overflow' })).toEqual(refused);
  expect(await f.host.call('enrollGallery', { label: 'Overflow', baseUrl: gallery })).toEqual(refused);
  expect(await f.host.call('chooseLocal', {})).toEqual(refused);
  expect(f.catalog.call).not.toHaveBeenCalled();
  expect(f.fetch).not.toHaveBeenCalled();
  expect(await read(f.host, 'status', {})).toEqual(full);
  await read(f.host, 'remove', { sourceId: first.sourceId });
  const changed = await read(f.host, 'enrollGallery', { label: 'New', baseUrl: gallery });
  expect(changed).toHaveLength(32);
  expect(changed.slice(0, 31)).toEqual(full.slice(1));
  const restarted = f.restart();
  expect(await read(restarted, 'status', {})).toEqual(changed);
  expect(await restarted.call('refresh', { sourceId: first.sourceId })).toEqual({ ok: false, kind: 'stale' });
  const renamed = await read(restarted, 'enrollGallery', { label: 'Updated', baseUrl: gallery });
  expect(renamed).toHaveLength(32);
  expect(renamed.at(-1)).toEqual({ ...changed.at(-1), label: 'Updated', generation: 2, lastSuccessAt: expect.any(String) });
  expect((await read(restarted, 'list', {})).some(item => item.entry.hostId === first.hostId)).toBe(false);
});

it('bounds removed identities, drops revoked inventory and restores a recent ID only after explicit enrollment', async () => {
  const f = registry();
  const [kept] = await read(f.host, 'enrollJones', { label: 'Keep' });
  for (let i = 0; i < 33; i++) {
    f.remote.hostId = 'temporary-' + i;
    const added = await read(f.host, 'enrollJones', { label: 'Temporary' });
    await read(f.host, 'remove', { sourceId: added.at(-1)!.sourceId });
  }
  expect(f.disk.value.sources).toHaveLength(33);
  expect(f.disk.value.sources.some(s => !s.active && s.snapshot)).toBe(false);
  const last = f.disk.value.sources.at(-1)!;
  // Legacy removals kept full snapshots. A failed re-enrollment must not republish them.
  const legacy = { ...last, snapshot: inventory({ ...last, observedAt: kept!.lastSuccessAt }, [web]),
    state: 'ready' as const, lastSuccessAt: kept!.lastSuccessAt };
  f.disk.value = { ...f.disk.value, sources: [...f.disk.value.sources.slice(0, -1), legacy] };
  const restarted = f.restart();
  expect(await read(restarted, 'status', {})).toEqual([kept]);
  expect(await read(restarted, 'list', {})).toHaveLength(1);
  f.jones.projects.mockRejectedValueOnce(Error('offline'));
  expect((await read(restarted, 'enrollJones', { label: 'Restored' })).at(-1)).toMatchObject({
    sourceId: last.sourceId, rootId: last.rootId, generation: 2, state: 'unavailable', lastSuccessAt: null,
  });
  expect(await read(restarted, 'list', {})).toHaveLength(1);
  await read(restarted, 'refresh', { sourceId: last.sourceId });
  expect(await read(f.restart(), 'list', {})).toHaveLength(2);
});

it('never silently truncates an over-capacity or ambiguous saved registry', async () => {
  const f = registry();
  await read(f.host, 'enrollJones', { label: 'First' });
  const first = f.disk.value.sources[0]!;
  f.store.write.mockClear();
  for (const sources of [
    Array.from({ length: 33 }, (_, i) => ({ ...first, sourceId: 'source-' + i, hostId: 'host-' + i })),
    [first, { ...first, active: false }],
    [{ ...first, active: 'false' as unknown as boolean }],
  ]) {
    f.disk.value = { schema: 'hq.sources/v2', sources };
    expect(await f.restart().call('status', {})).toEqual({ ok: false, kind: 'unavailable' });
  }
  expect(f.store.write).not.toHaveBeenCalled();
});

it('reconciles an uncertain registry write from storage without retrying it or serving a removed source', async () => {
  const f = registry();
  const [first] = await read(f.host, 'enrollJones', { label: 'First' });
  f.store.write.mockClear().mockImplementationOnce(async next => {
    f.disk.value = structuredClone(next);
    throw Error('uncertain after rename');
  });
  expect(await f.host.call('remove', { sourceId: first!.sourceId })).toEqual({ ok: false, kind: 'unavailable' });
  expect(await read(f.host, 'list', {})).toEqual([]);
  expect(f.store.write).toHaveBeenCalledTimes(1);
});

it('keeps a same-root failure offline but never merges or exposes the replaced or forgotten folder', async () => {
  const f = registry();
  const [first] = await read(f.host, 'chooseLocal', {});
  expect(f.catalog.call).toHaveBeenCalledWith('catalog.snapshot', {}, 'inventory');
  const params = { sourceId: first!.sourceId };
  expect(interactiveTarget((await read(f.host, 'list', {}))[0]!)?.url).toBe(loopback);
  f.local.offline = true;
  expect(await read(f.host, 'refresh', params)).toMatchObject([{ state: 'stale', lastSuccessAt: first!.lastSuccessAt }]);
  const [cached] = await read(f.restart(), 'list', {});
  expect(cached).toMatchObject({ freshness: 'offline', entry: { rootId: 'root-a' } });
  expect(interactiveTarget(cached!)).toBeNull();
  f.local.rootId = 'root-b';
  expect(await read(f.host, 'status', {})).toMatchObject([{ state: 'unavailable', lastSuccessAt: null }]);
  expect(await read(f.host, 'list', {})).toEqual([]);
  expect(await read(f.host, 'chooseLocal', {})).toMatchObject([{ ...params, rootId: 'root-b', state: 'unavailable', lastSuccessAt: null }]);
  const restarted = f.restart();
  expect(await read(restarted, 'list', {})).toEqual([]);
  f.local.offline = false;
  f.local.complete = false;
  await read(restarted, 'refresh', params);
  expect(await read(restarted, 'list', {})).toMatchObject([{ entry: { rootId: 'root-b' } }]);
  f.local.rootId = '';
  expect(await read(restarted, 'refresh', params)).toMatchObject([{ state: 'unavailable' }]);
  expect(await read(restarted, 'list', {})).toEqual([]);
  f.local.rootId = 'root-c';
  expect(await read(restarted, 'remove', params)).toEqual([]);
  expect(f.local.rootId).toBe('root-c');
});

it('never exposes or retries an already forgotten root after the removal record fails to persist', async () => {
  const f = registry();
  const [first] = await read(f.host, 'chooseLocal', {});
  const sourceId = first!.sourceId;
  expect(await read(f.host, 'list', {})).toHaveLength(1);
  f.store.write.mockRejectedValueOnce(new Error('registry write refused'));
  expect(await f.host.call('remove', { sourceId })).toEqual({ ok: false, kind: 'unavailable' });
  expect(f.local.rootId).toBe('');
  expect(f.disk.value.sources[0]?.active).toBe(true);
  for (const host of [f.host, f.restart()]) {
    expect(await read(host, 'list', {})).toEqual([]);
    expect(await read(host, 'status', {})).toMatchObject([{ sourceId, state: 'unavailable' }]);
  }
  expect(f.catalog.call.mock.calls.filter(([route]) => route === 'catalog.forget')).toHaveLength(1);
});

it('fences a replacement during a scan and repairs old mixed-root inventory on restart', async () => {
  const f = registry();
  const [first] = await read(f.host, 'chooseLocal', {});
  const original = f.disk.value.sources[0]!;
  f.catalog.call.mockImplementationOnce(async () => ({ ok: true, value: [{ rootId: 'root-a' }] }))
    .mockImplementationOnce(async () => {
      f.local.rootId = 'root-b';
      return { ok: true, value: { ...original.snapshot!, generation: 2 } };
    });
  expect(await read(f.host, 'refresh', { sourceId: first!.sourceId })).toMatchObject([{ state: 'unavailable' }]);
  expect(await read(f.host, 'list', {})).toEqual([]);
  f.local.complete = false;
  await read(f.host, 'chooseLocal', {});
  const replacement = f.disk.value.sources[0]!;
  f.disk.value = { ...f.disk.value, sources: [{ ...replacement, snapshot: { ...replacement.snapshot!,
    entries: [...original.snapshot!.entries, ...replacement.snapshot!.entries] } }] };
  expect(await read(f.restart(), 'list', {})).toMatchObject([{ entry: { rootId: 'root-b' } }]);
});

it('gates restored and refreshed previews by their own enrollment, even when another gallery explicitly trusts loopback', async () => {
  const f = registry();
  const urls = [web, loopback, 'http://localhost:4567/', 'http://[::1]/', 'https://sub.localhost./',
    'https://127.1/', 'https://[::ffff:127.0.0.1]/', 'http://127.0.0.1:4568/', 'https://127.0.0.1:4567/',
    'https://project.internal./', 'https://project.local/', 'https://10.0.0.1/', 'https://100.64.0.1/',
    'https://198.18.0.1/', 'https://[fd00::1]/', 'https://[fe80::1]/', 'https://[64:ff9b::7f00:1]/'];
  f.remote.urls = urls;
  await read(f.host, 'enrollJones', { label: 'Jones' });
  await read(f.host, 'enrollGallery', { label: 'Remote', baseUrl: gallery });
  await read(f.host, 'enrollGallery', { label: 'Local', baseUrl: loopback });
  const check = async (host: Host) => {
    const items = await read(host, 'list', {});
    expect(items).toHaveLength(urls.length * 3);
    expect(items.flatMap(item => {
      const target = interactiveTarget(item);
      if (target) return [[item.hostLabel, target.url]];
      expect(item.entry.metadata).toMatchObject({ launchStatus: 'unavailable', holdReason: expect.any(String) });
      expect(item.entry.metadata).not.toHaveProperty('launchUrl');
      expect(item.entry.metadata).not.toHaveProperty('detailsUrl');
      return [];
    })).toEqual([['Jones', web], ['Remote', web], ['Local', web], ['Local', loopback]]);
  };
  await check(f.host);
  // Simulate v2 rows written before the origin policy, including an unsafe
  // absolute URL already resolved by the old gallery mapper.
  f.disk.value = { ...f.disk.value, sources: f.disk.value.sources.map(source => ({
    ...source, snapshot: inventory({ ...source.snapshot, rootId: source.rootId }, urls),
  })) };
  const restarted = f.restart();
  const reads = f.fetch.mock.calls.length;
  await check(restarted);
  expect(f.fetch).toHaveBeenCalledTimes(reads);
  const returned = await read(restarted, 'list', {});
  Object.assign(returned[1]!.entry.metadata, { launchStatus: 'available', launchUrl: loopback });
  await check(restarted);
  for (const { sourceId } of await read(restarted, 'status', {})) await read(restarted, 'refresh', { sourceId });
  await check(f.restart());
});

it('scopes an enrolled private gallery to its own origin for both details and previews', async () => {
  const f = registry();
  const page = 'https://project.internal:8443/page';
  f.remote.urls = [page, 'https://project.internal/page', 'https://other.internal:8443/page'];
  await read(f.host, 'enrollGallery', { label: 'Local', baseUrl: 'https://project.internal:8443/' });
  const items = await read(f.host, 'list', {});
  expect(items.map(item => [interactiveTarget(item)?.url, item.entry.metadata.detailsUrl]))
    .toEqual([[page, page], [undefined, undefined], [undefined, undefined]]);
});

it('keeps missing partial entries inert, holds a changed Jones identity, and restores only confirmed projects', async () => {
  const f = registry();
  f.remote.urls = [web, 'https://other.example.test/'];
  const [first] = await read(f.host, 'enrollJones', { label: 'Jones' });
  const params = { sourceId: first!.sourceId };
  f.remote.complete = false;
  f.remote.urls = [web];
  await read(f.host, 'refresh', params);
  const partial = await read(f.restart(), 'list', {});
  expect(partial.map(interactiveTarget)).toEqual([{ kind: 'website', url: web }, null]);
  f.jones.environment.mockResolvedValueOnce({ hostId: first!.hostId, fingerprint: 'different' });
  expect(await read(f.host, 'refresh', params)).toMatchObject([{ state: 'unavailable' }]);
  const restarted = f.restart();
  expect(await read(restarted, 'list', {})).toEqual([]);
  f.remote.complete = true;
  await read(restarted, 'refresh', params);
  expect((await read(restarted, 'list', {})).map(interactiveTarget)).toEqual([{ kind: 'website', url: web }]);
});

const PUBLISHED = 'Fri, 02 Oct 2026 09:30:00 GMT';
/** A gallery server that answers conditional requests the way static file servers do. */
function published(f: ReturnType<typeof registry>) {
  const site = { body: '{"files":{}}', modified: PUBLISHED as string | null, offline: false, gate: undefined as Promise<void> | undefined };
  const seen: { conditional: string | null; status: number }[] = [];
  f.fetch.mockImplementation((async (_url: URL, init: RequestInit) => {
    await site.gate;
    if (site.offline) throw Error('unreachable');
    const conditional = new Headers(init.headers).get('if-modified-since');
    const status = conditional !== null && conditional === site.modified ? 304 : 200;
    seen.push({ conditional, status });
    return new Response(status === 304 ? null : site.body, { status, headers: site.modified ? { 'last-modified': site.modified } : {} });
  }) as never);
  return { site, seen };
}
const enrollGallery = async (f: ReturnType<typeof registry>) => (await read(f.host, 'enrollGallery', { label: 'Gallery', baseUrl: gallery }))[0]!;

describe('checking a gallery for changes', () => {
  beforeEach(() => { vi.useFakeTimers({ toFake: ['Date'], now: Date.UTC(2026, 11, 1, 12) }); });
  afterEach(() => { vi.useRealTimers(); });
  const later = (minutes: number) => { vi.setSystemTime(Date.now() + minutes * 60_000); return new Date().toISOString(); };

  it('confirms an unchanged gallery with one empty reply, no write and an honest publish date', async () => {
    const f = registry(), { seen } = published(f);
    const first = await enrollGallery(f);
    expect(first).toMatchObject({ state: 'ready', generation: 1, publishedAt: '2026-10-02T09:30:00.000Z' });
    f.store.write.mockClear(); seen.length = 0;
    const now = later(30);
    expect(await read(f.host, 'check', { sourceId: first.sourceId })).toEqual([{ ...first, lastSuccessAt: now }]);
    expect(seen).toEqual([{ conditional: PUBLISHED, status: 304 }]);
    expect(f.store.write).not.toHaveBeenCalled();
    expect(await read(f.host, 'list', {})).toMatchObject([{ freshness: 'ready', generation: 1, lastSuccessAt: now, publishedAt: first.publishedAt }]);
  });

  it('reads the catalog again when the manifest changed, without asking for the manifest twice', async () => {
    const f = registry(), { site, seen } = published(f);
    const { sourceId } = await enrollGallery(f);
    seen.length = 0;
    Object.assign(site, { body: '{"files":{},"next":1}', modified: 'Tue, 01 Dec 2026 11:00:00 GMT' });
    f.remote.urls = [web, `${web}two`];
    expect(await read(f.host, 'check', { sourceId })).toMatchObject([{ state: 'ready', generation: 2, publishedAt: '2026-12-01T11:00:00.000Z' }]);
    expect(seen).toEqual([{ conditional: PUBLISHED, status: 200 }]);
    expect(await read(f.host, 'list', {})).toHaveLength(2);
  });

  it('treats a republished but identical manifest as unchanged', async () => {
    const f = registry(), { site } = published(f);
    const first = await enrollGallery(f);
    site.modified = 'Tue, 01 Dec 2026 11:00:00 GMT';
    expect(await read(f.host, 'check', { sourceId: first.sourceId })).toMatchObject([{ generation: 1, publishedAt: first.publishedAt }]);
  });

  it('marks an unreachable gallery once, keeps its catalog, never blocks the list and recovers without a full read', async () => {
    const f = registry(), { site, seen } = published(f);
    const first = await enrollGallery(f), params = { sourceId: first.sourceId };
    site.offline = true;
    let open!: () => void;
    site.gate = new Promise(resolve => { open = resolve; });
    f.store.write.mockClear();
    later(5);
    const pending = read(f.host, 'check', params);
    // The saved catalog stays readable while the request is still waiting on the network.
    expect(await read(f.host, 'list', {})).toMatchObject([{ freshness: 'ready' }]);
    open();
    expect(await pending).toMatchObject([{ state: 'stale', generation: 1, lastSuccessAt: first.lastSuccessAt, publishedAt: first.publishedAt }]);
    await read(f.host, 'check', params);
    expect(f.store.write).toHaveBeenCalledTimes(1);
    expect(await read(f.host, 'list', {})).toMatchObject([{ freshness: 'offline', publishedAt: first.publishedAt }]);
    expect(await read(f.restart(), 'status', {})).toMatchObject([{ state: 'stale', publishedAt: first.publishedAt }]);
    site.offline = false; seen.length = 0;
    const now = later(5);
    expect(await read(f.host, 'check', params)).toEqual([{ ...first, lastSuccessAt: now }]);
    expect(seen).toEqual([{ conditional: PUBLISHED, status: 304 }]);
  });

  it('reads in full on the first check after a start and after a failed refresh', async () => {
    const f = registry(), { site, seen } = published(f);
    const { sourceId } = await enrollGallery(f);
    const restarted = f.restart();
    seen.length = 0;
    expect(await read(restarted, 'check', { sourceId })).toMatchObject([{ state: 'ready', generation: 2 }]);
    site.offline = true;
    expect(await read(restarted, 'refresh', { sourceId })).toMatchObject([{ state: 'stale', generation: 3 }]);
    site.offline = false;
    expect(await read(restarted, 'check', { sourceId })).toMatchObject([{ state: 'ready', generation: 4 }]);
    expect(seen.map(entry => entry.conditional)).toEqual([null, null]);
  });

  it('compares content while a publish date is too new to trust, and spaces out servers that give none', async () => {
    const f = registry(), { site, seen } = published(f);
    site.modified = 'Tue, 01 Dec 2026 12:00:00 GMT';
    const { sourceId } = await enrollGallery(f);
    seen.length = 0;
    await read(f.host, 'check', { sourceId });
    later(2);
    await read(f.host, 'check', { sourceId });
    await read(f.host, 'check', { sourceId });
    expect(seen.map(entry => entry.status)).toEqual([200, 200, 304]);

    Object.assign(site, { modified: null, body: '{"files":{},"next":1}' });
    const [undated] = await read(f.host, 'check', { sourceId });
    expect(undated).toMatchObject({ generation: 2, state: 'ready' });
    expect(undated).not.toHaveProperty('publishedAt');
    seen.length = 0;
    later(14);
    await read(f.host, 'check', { sourceId });
    expect(seen).toEqual([]);
    later(1);
    await read(f.host, 'check', { sourceId });
    expect(seen).toEqual([{ conditional: null, status: 200 }]);
  });

  it('lets a refresh that finishes during a check win, and refuses other kinds and removed sources', async () => {
    const f = registry(), { site } = published(f);
    const { sourceId } = await enrollGallery(f);
    let open!: () => void;
    site.gate = new Promise(resolve => { open = resolve; });
    const checking = read(f.host, 'check', { sourceId });
    await vi.waitFor(() => expect(f.fetch).toHaveBeenCalledTimes(2));
    const refreshing = read(f.host, 'refresh', { sourceId });
    open();
    await refreshing;
    expect(await checking).toMatchObject([{ state: 'ready', generation: 2 }]);
    const jones = (await read(f.host, 'enrollJones', { label: 'Jones' })).find(item => item.kind === 'jones')!;
    expect(await f.host.call('check', { sourceId: jones.sourceId })).toEqual({ ok: false, kind: 'invalid' });
    await read(f.host, 'remove', { sourceId });
    expect(await f.host.call('check', { sourceId })).toEqual({ ok: false, kind: 'stale' });
  });
});

it("reuses Design's finished folder scan, writing only when the folder's projects changed", async () => {
  const f = registry();
  const [first] = await read(f.host, 'chooseLocal', {});
  f.store.write.mockClear();
  const scan = async () => { expect((await f.host.folder('catalog.snapshot', {})).ok).toBe(true); return (await read(f.host, 'status', {}))[0]!; };
  const second = await scan();
  expect(second).toMatchObject({ state: 'ready', generation: first!.generation + 1 });
  expect(Date.parse(second.lastSuccessAt!)).toBeGreaterThanOrEqual(Date.parse(first!.lastSuccessAt!));
  expect(f.store.write).not.toHaveBeenCalled();
  f.local.complete = false;
  expect(await scan()).toMatchObject({ state: 'partial' });
  expect(f.store.write).toHaveBeenCalledTimes(1);
  // A folder that Design replaced on its own still needs an explicit choice in Settings.
  f.local.rootId = 'root-b';
  expect(await scan()).toMatchObject({ state: 'unavailable', lastSuccessAt: null });
  expect(f.disk.value.sources[0]).toMatchObject({ rootId: 'root-a' });
});
