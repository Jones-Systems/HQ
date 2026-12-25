import { randomUUID } from 'node:crypto';
import { join } from 'node:path';
import { open, readFile, mkdir } from 'node:fs/promises';
import { isDeepStrictEqual } from 'node:util';
import type { CatalogSnapshot, SourceStatus, SourceResult, SourceCatalogItem } from '@hq/contracts/catalog';
import type { DesignStorageResult } from '@hq/contracts/services';
import { jsonStore, type JsonStore } from '../jones-code/storage.js';
import { boundedResponse, type FetchPort } from '../jones-code/wire.js';
import { hash } from '../jones-code/receiver.js';
import { keys, record } from '../services.js';
import { boundedRegistry, galleryBase, MAX_ACTIVE, MAX_REGISTRY_BYTES, mergeSnapshot, restoreRegistry, withoutInventory, type Source, type State } from './registry.js';
export interface RegistryMappers {
  gallery(input: { manifestBytes: Uint8Array; files: Record<string, Uint8Array>; baseUrl: string; complete: boolean }, context: unknown): Promise<CatalogSnapshot>;
  jones(input: unknown, context: unknown, coverage: { complete: boolean }): Promise<CatalogSnapshot>;
}
export async function emittedMappers(): Promise<RegistryMappers> {
  const gallery = await import(new URL('../design-host/modules/design/discovery/src/adapters/gallery-index.js', import.meta.url).href);
  const jones = await import(new URL('../design-host/modules/design/discovery/src/adapters/jones-projects.js', import.meta.url).href);
  return { gallery: gallery.mapGalleryIndex, jones: jones.mapJonesProjects };
}
const PARTIAL = 'Partial inventory. Refresh to check for more projects.';
/** A server that offers no way to ask "has this changed?" is read again this often instead. */
const UNCONDITIONAL_MS = 15 * 60_000;
type Conditions = Readonly<Record<string, string>>;
interface Manifest {
  readonly bytes: Uint8Array;
  readonly digest: string;
  readonly publishedAt?: string;
  /** Request headers that let the server answer "not changed". Null when it offers neither an ETag nor a date. */
  readonly conditions: Conditions | null;
}
/** The manifest behind a gallery's current snapshot. Memory only, so the first check after a start reads in full. */
interface Revision { readonly generation: number; readonly digest: string; readonly conditions: Conditions | null }

export async function preserveLegacyCatalog(userData: string) {
  let raw: Buffer;
  try { raw = await readFile(join(userData, 'design-catalog.json')); } catch (error) { if ((error as NodeJS.ErrnoException).code === 'ENOENT') return null; throw error; }
  if (raw.length > 16384) throw Error('Legacy catalog oversized');
  const value: unknown = JSON.parse(raw.toString('utf8'));
  if (!record(value) || !Number.isSafeInteger(value.generation) || Number(value.generation) < 0) throw Error('Legacy generation unavailable');
  await mkdir(join(userData, 'sources'), { recursive: true, mode: 0o700 });
  try { const file = await open(join(userData, 'sources', 'catalog-v1-preimage.json'), 'wx', 0o600); try { await file.writeFile(raw); await file.sync(); } finally { await file.close(); } }
  catch (error) { if ((error as NodeJS.ErrnoException).code !== 'EEXIST') throw error; }
  const directory = await open(join(userData, 'sources'), 'r'); try { await directory.sync(); } finally { await directory.close(); }
  return value;
}
export function createSourceHost(options: {
  userData: string;
  catalog: { call(route: unknown, params: unknown, purpose?: 'inventory'): Promise<DesignStorageResult<unknown>> };
  jones: { projects(hostId?: string): Promise<unknown>; environment(hostId?: string): Promise<{ hostId: string; fingerprint: string }> };
  store?: JsonStore<State>; mappers?: () => Promise<RegistryMappers>; fetch?: FetchPort;
}) {
  const store = options.store ?? jsonStore<State>(join(options.userData, 'sources'), 'registry.json');
  let state: State | undefined, serial = Promise.resolve();
  const revisions = new Map<string, Revision>();
  const exclusive = <T>(fn: () => Promise<T>): Promise<T> => { const next = serial.then(fn); serial = next.then(() => {}, () => {}); return next; };
  async function load(): Promise<State> {
    if (state) return state;
    const saved = await store.read();
    if (saved !== null) {
      state = restoreRegistry(saved);
      return state;
    }
    const legacy = await preserveLegacyCatalog(options.userData);
    const migrated: Source[] = legacy && record(legacy.root) && typeof legacy.root.rootId === 'string' ? [{ sourceId: 'local-catalog', kind: 'local', label: 'Local projects', hostId: 'laptop-local', rootId: legacy.root.rootId, state: 'not-configured', generation: Number(legacy.generation), lastSuccessAt: null, active: true }] : [];
    return persist({ schema: 'hq.sources/v2', sources: migrated });
  }
  async function persist(candidate: State) {
    const next = boundedRegistry(candidate);
    if (Buffer.byteLength(JSON.stringify(next)) > MAX_REGISTRY_BYTES) throw Error('Registry oversized');
    try { await store.write(next); }
    catch (error) { state = undefined; throw error; }
    state = next;
    return next;
  }
  async function replace(source: Source) { const current = await load(); await persist({ ...current, sources: [...current.sources.filter(s => s.sourceId !== source.sourceId), source] }); }
  /** Records a confirmation that changed nothing worth a disk write. The next write includes it. */
  async function remember(source: Source) {
    const current = await load();
    state = { ...current, sources: current.sources.map(s => s.sourceId === source.sourceId ? source : s) };
  }
  function selectedRoot(result: DesignStorageResult<unknown>): string | null {
    if (!result.ok || !Array.isArray(result.value) || result.value.length > 1) throw Error('Unknown local selection');
    if (!result.value.length) return null;
    const root: unknown = result.value[0];
    if (!record(root) || typeof root.rootId !== 'string' || !root.rootId) throw Error('Unknown local selection');
    return root.rootId;
  }
  const localRoot = async () => selectedRoot(await options.catalog.call('catalog.roots', {}));
  async function visibleSources() {
    const active = (await load()).sources.filter(s => s.active);
    const local = active.find(s => s.kind === 'local');
    // Design can independently replace or forget the shared native selection.
    if (local && (await localRoot().catch(() => null)) !== local.rootId) {
      return active.map(s => s === local ? withoutInventory(s, 'Check the selected local projects folder.') : s);
    }
    return active;
  }
  async function statuses(): Promise<SourceStatus[]> {
    return (await visibleSources()).map(({ sourceId, kind, label, hostId, rootId, state, generation, lastSuccessAt, publishedAt, detail }) =>
      ({ sourceId, kind, label, hostId, rootId, state, generation, lastSuccessAt, ...(publishedAt ? { publishedAt } : {}), ...(detail ? { detail } : {}) }));
  }
  const request = (url: URL, conditions: Conditions = {}) => (options.fetch ?? fetch)(url,
    { redirect: 'error', signal: AbortSignal.timeout(20000), headers: { accept: 'application/json', ...conditions } });
  async function body(response: Response) {
    if (!response.ok) { await response.body?.cancel(); throw Error('Gallery unavailable'); }
    return new TextEncoder().encode(await boundedResponse(response, 2 * 1024 * 1024));
  }
  /** Null means the server confirmed that the manifest behind these conditions is still current. */
  async function readManifest(source: Source, conditions: Conditions = {}): Promise<Manifest | null> {
    const response = await request(new URL('registry-export-manifest.json', source.base), conditions);
    if (response.status === 304 && Object.keys(conditions).length) { await response.body?.cancel(); return null; }
    const bytes = await body(response);
    const etag = response.headers.get('etag'), modified = response.headers.get('last-modified');
    const published = Date.parse(modified ?? '');
    return { bytes, digest: hash(new TextDecoder().decode(bytes)), ...(Number.isFinite(published) ? { publishedAt: new Date(published).toISOString() } : {}),
      conditions: etag ? { 'if-none-match': etag }
        : !modified || !Number.isFinite(published) ? null
        // These dates have one-second precision. Compare the content until a new one can no longer hide a second write.
        : Date.now() - published < 60_000 ? {} : { 'if-modified-since': modified } };
  }
  /** The source as it stands when it cannot be read: its saved catalog, marked, or nothing. */
  function held(source: Source): Source {
    const cached = source.snapshot && source.state !== 'unavailable';
    return { ...source, state: cached ? 'stale' : 'unavailable',
      detail: cached ? 'Refresh incomplete. Showing the last successful catalog.' : 'No catalog available.' };
  }
  const settled = (source: Source, snapshot: CatalogSnapshot, lastSuccessAt: string = snapshot.observedAt): Source => ({
    ...source, snapshot, generation: snapshot.generation, state: snapshot.complete ? 'ready' : 'partial',
    lastSuccessAt, detail: snapshot.complete ? undefined : PARTIAL });
  async function refresh(source: Source, supplied?: Manifest | null) {
    if (source.generation === Number.MAX_SAFE_INTEGER) throw Error('Generation exhausted');
    const next: Source = { ...held(source), generation: source.kind === 'local' ? source.generation : source.generation + 1 };
    await replace(next);
    let snapshot: CatalogSnapshot, manifest: Manifest | null | undefined;
    try {
      if (source.kind === 'local') {
        if (await localRoot() !== source.rootId) throw Error('Local selection changed');
        const value = await options.catalog.call('catalog.snapshot', {}, 'inventory'); if (!value.ok) throw Error('Local source unavailable'); snapshot = value.value as CatalogSnapshot;
        if (await localRoot() !== source.rootId) throw Error('Local selection changed');
      } else {
        const context = { hostId: source.hostId, rootId: source.rootId, generation: next.generation, observedAt: new Date().toISOString(), hostFingerprint: `sha256:${hash(source.hostId)}` };
        const mappers = await (options.mappers ?? emittedMappers)();
        if (source.kind === 'gallery') {
          const base = new URL(source.base!); manifest = supplied ?? await readManifest(source);
          const manifestBytes = manifest!.bytes, listed: unknown = JSON.parse(new TextDecoder().decode(manifestBytes));
          if (!record(listed) || !record(listed.files) || Object.keys(listed.files).length > 10000) throw Error('Invalid manifest');
          const selected = Object.keys(listed.files).filter(path => path === 'data/gallery-index.json' || /^projects\/[a-zA-Z0-9_-]+\/data\/collection\.json$/.test(path));
          if (selected.length > 999) throw Error('Registry metadata oversized');
          const files: Record<string, Uint8Array> = {}; let total = manifestBytes.length;
          for (const path of selected) { const part = await body(await request(new URL(path, base))); total += part.length; if (total > 16 * 1024 * 1024) throw Error('Registry oversized'); files[path] = part; }
          snapshot = await mappers.gallery({ manifestBytes, files, baseUrl: base.href, complete: selected.includes('data/gallery-index.json') && selected.every(path => files[path] !== undefined) }, context);
        } else {
          const identity = await options.jones.environment(source.hostId);
          if (identity.hostId !== source.hostId || (source.snapshot?.hostFingerprint && source.snapshot.hostFingerprint !== identity.fingerprint)) {
            return replace({ ...next, state: 'unavailable', detail: 'Jones identity changed. Reconnect the enrolled environment.' });
          }
          const value = await options.jones.projects(source.hostId);
          snapshot = await mappers.jones(value, { ...context, hostFingerprint: identity.fingerprint }, { complete: record(value) && value.nextCursor === null });
          if (snapshot.hostFingerprint !== undefined && snapshot.hostFingerprint !== identity.fingerprint) throw Error('Host identity changed');
          snapshot = { ...snapshot, hostFingerprint: identity.fingerprint };
        }
      }
      snapshot = mergeSnapshot(next, snapshot);
    } catch {
      // The reservation already records the failed attempt and any safe last-good inventory.
      return;
    }
    await replace({ ...settled(next, snapshot), ...(manifest ? { publishedAt: manifest.publishedAt } : {}) });
    if (manifest) revisions.set(source.sourceId, { generation: snapshot.generation, digest: manifest.digest, conditions: manifest.conditions });
  }
  const active = async (sourceId: unknown) => (await load()).sources.find(s => s.sourceId === sourceId && s.active);
  /**
   * Asks a gallery whether its manifest changed. The request runs outside the queue, so an unreachable
   * gallery never delays the saved catalog. An unchanged one costs no other request and no disk write.
   */
  async function check(sourceId: string): Promise<SourceResult<unknown>> {
    const seen = await exclusive(() => active(sourceId));
    if (!seen) return { ok: false, kind: 'stale' };
    if (seen.kind !== 'gallery') return { ok: false, kind: 'invalid' };
    const saved = revisions.get(sourceId), known = saved?.generation === seen.generation ? saved : undefined;
    const due = known?.conditions !== null || seen.state === 'stale'
      || !(Date.now() - Date.parse(seen.lastSuccessAt ?? '') < UNCONDITIONAL_MS);
    const found = due ? await readManifest(seen, known?.conditions ?? {}).catch(() => undefined) : undefined;
    return exclusive(async () => {
      const source = await active(sourceId);
      if (!source) return { ok: false, kind: 'stale' };
      // A refresh or a new enrollment that finished meanwhile has the later evidence.
      if (due && source.generation === seen.generation) {
        if (found === undefined) {
          const next = held(source);
          if (next.state !== source.state) await replace(next);
        } else if (known && source.snapshot && (!found || found.digest === known.digest)) {
          if (found) revisions.set(sourceId, { ...known, conditions: found.conditions });
          const next = settled(source, source.snapshot, new Date().toISOString());
          await (next.state === source.state ? remember(next) : replace(next));
        } else await refresh(source, found);
      }
      return { ok: true, value: await statuses() };
    });
  }
  /** Takes over a folder scan that Design just finished, unless the selected folder changed since. */
  async function adopt(snapshot: CatalogSnapshot) {
    const source = await active('local-catalog');
    if (!source || await localRoot() !== source.rootId) return;
    const next = settled(source, mergeSnapshot(source, snapshot));
    const same = next.state === source.state && isDeepStrictEqual(next.snapshot!.entries, source.snapshot?.entries);
    await (same ? remember(next) : replace(next));
  }
  return {
    /** Design's own folder calls. One finished scan serves both owners, so the registry need not repeat it. */
    async folder(route: string, params: unknown): Promise<DesignStorageResult<unknown>> {
      const result = await options.catalog.call(route, params);
      if (route === 'catalog.snapshot' && result.ok) void exclusive(() => adopt(result.value as CatalogSnapshot)).catch(() => {});
      return result;
    },
    async call(route: unknown, raw: unknown): Promise<SourceResult<unknown>> {
      if (!record(raw) || typeof route !== 'string') return { ok: false, kind: 'invalid' };
      const p = raw;
      const valid = ['status', 'list', 'chooseLocal'].includes(route) ? keys(p, [])
        : route === 'enrollGallery' ? keys(p, ['baseUrl', 'label'])
        : route === 'enrollJones' ? keys(p, ['label'])
        : ['refresh', 'check', 'remove'].includes(route) && keys(p, ['sourceId']) && typeof p.sourceId === 'string';
      if (!valid) return { ok: false, kind: 'invalid' };
      if (route === 'check') return check(String(p.sourceId)).catch(() => ({ ok: false, kind: 'unavailable' }));
      return exclusive(async () => {
        try {
          const { sources } = await load();
          if (route === 'list') {
            const entries: SourceCatalogItem[] = [];
            for (const source of await visibleSources()) {
              if (!source.snapshot || !['ready', 'partial', 'stale'].includes(source.state)) continue;
              // The interactive picker disables offline items. Preserve the verified
              // metadata for cached display without offering a stale launch.
              const freshness = source.state === 'stale' ? 'offline' : source.state;
              for (const entry of source.snapshot.entries) entries.push({
                entry, hostLabel: source.label, freshness, generation: source.snapshot.generation, lastSuccessAt: source.lastSuccessAt,
                ...(source.publishedAt ? { publishedAt: source.publishedAt } : {}),
              });
            }
            return { ok: true, value: structuredClone(entries) };
          }
          if (route === 'status') return { ok: true, value: await statuses() };
          const full = sources.filter(s => s.active).length >= MAX_ACTIVE;
          if (route === 'chooseLocal') {
            const previous = sources.find(s => s.kind === 'local');
            if (full && !previous?.active) return { ok: false, kind: 'invalid' };
            const rootId = selectedRoot(await options.catalog.call('catalog.chooseRoot', {}));
            if (rootId) {
              await refresh(previous?.active && previous.rootId === rootId ? previous : {
                sourceId: 'local-catalog', kind: 'local', label: 'Local projects', hostId: 'laptop-local', rootId,
                state: 'not-configured', generation: previous?.generation ?? 0, lastSuccessAt: null, active: true,
              });
            }
          } else if (route === 'enrollGallery' || route === 'enrollJones') {
            if (typeof p.label !== 'string' || !p.label.trim() || p.label.length > 160) return { ok: false, kind: 'invalid' };
            let base: string | undefined; let hostId: string;
            if (route === 'enrollGallery') {
              const target = galleryBase(p.baseUrl); if (!target) return { ok: false, kind: 'invalid' };
              base = target.href; hostId = `gallery:${randomUUID()}`;
            } else hostId = (await options.jones.environment()).hostId;
            const previous = sources.find(s => route === 'enrollGallery' ? s.kind === 'gallery' && s.base === base : s.kind === 'jones' && s.hostId === hostId);
            if (full && !previous?.active) return { ok: false, kind: 'invalid' };
            await refresh(previous ? { ...previous, label: p.label, active: true } : {
              sourceId: randomUUID(), kind: route === 'enrollGallery' ? 'gallery' : 'jones', label: p.label,
              hostId, rootId: randomUUID(), generation: 0, lastSuccessAt: null, state: 'not-configured', active: true, ...(base ? { base } : {}),
            });
          } else {
            const source = await active(p.sourceId); if (!source) return { ok: false, kind: 'stale' };
            if (route === 'refresh') await refresh(source);
            else {
              if (source.kind === 'local' && await localRoot() === source.rootId) {
                const forgotten = await options.catalog.call('catalog.forget', {});
                if (!forgotten.ok) return { ok: false, kind: 'unavailable' };
              }
              await replace({ ...source, active: false });
            }
          }
          return { ok: true, value: await statuses() };
        } catch { return { ok: false, kind: 'unavailable' }; }
      });
    },
  };
}
