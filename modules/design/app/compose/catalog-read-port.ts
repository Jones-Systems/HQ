/**
 * Discovery (T15) -> Projects (T2) read port.
 *
 * Projects renders the source catalog through `CatalogReadPort` and never waits on a refresh.
 * The cache-only reader satisfies it from discovery's CACHED catalog document only:
 * - no network: it has no source adapter, no clock and no transport;
 * - no refresh on open: `load()` reads the cache document once, and `reload()` re-reads it on request;
 * - no writes: the cache dependency is typed as read-only, and a corrupt or future cache is reported,
 *   never rebuilt (discovery's own loader may rebuild; this port must not touch the store).
 * Cached `fresh` records are shown as `stale`, as discovery's own open() does, until a refresh succeeds
 * in a session that owns refresh. Identity (`SourceProjectId`, host, path) passes through unchanged.
 */
import type { CacheStoragePort, PreviewRef, SourceAdapter } from '../../discovery/src/contract.ts';
import { LOCAL_HOST_ID } from '../../discovery/src/adapters/local-directory.ts';
import { reduceCatalog, EMPTY_CATALOG, type CatalogRecord, type CatalogState } from '../../discovery/src/catalog.ts';
import { CATALOG_CACHE_KEY, parseCatalogCache } from '../../discovery/src/cache.ts';
import type { CatalogEntryView, CatalogReadPort, RepoIdentity } from '../../projects/src/contract.ts';
import { hostId, sourceProjectId } from '../../projects/src/ids.ts';
import { CACHED_TAG, labelledProviderTitle, type EvidenceTag } from './labels.ts';
import type { EnrolledCatalog } from './enrolled-catalog.ts';
import type { DiscoveryState } from '../../discovery/src/discovery.ts';

export type CacheReadStatus = 'not-loaded' | 'warm' | 'cold' | 'corrupt' | 'future-schema' | 'unreadable';

export interface CachedCatalogStatus {
  readonly cache: CacheReadStatus;
  readonly entries: number;
  readonly hosts: number;
  /** What the data is. Cached data is never presented as live. */
  readonly tag: EvidenceTag;
  /** Set when the cache was seeded from synthetic fixtures. */
  readonly provenance: string;
  readonly enrolled?: EnrolledCatalog['status'];
  readonly localUnavailable?: boolean;
}

export interface CatalogEntryWithSource extends CatalogEntryView {
  /** Unlike the legacy Projects field, this distinguishes an unreported generation from zero. */
  readonly snapshotGeneration?: number | null;
  readonly sourceKind?: 'gallery-index' | 'jones-project';
  /** Galleries only: when the content was published, or null when the gallery does not say. */
  readonly publishedAt?: string | null;
}

export interface CachedCatalogReadPort extends CatalogReadPort {
  readonly tag: EvidenceTag;
  current(): readonly CatalogEntryWithSource[];
  load(): Promise<CachedCatalogStatus>;
  reload(): Promise<CachedCatalogStatus>;
  status(): CachedCatalogStatus;
}

export interface CachedCatalogOptions {
  /** Read-only view of discovery's `cache` namespace. Writes are not representable. */
  readonly cache: Pick<CacheStoragePort, 'readDocument'>;
  /** Display labels per host id from enrollments; the cache holds none. Missing hosts show their opaque id. */
  readonly hostLabels?: Readonly<Record<string, string>>;
  /** Tag for the cache's origin: SYNTHETIC_TAG when seeded from fixtures. Defaults to the cached tag. */
  readonly dataTag?: EvidenceTag;
  readonly provenance?: string;
}

function project(record: CatalogRecord, labels: Readonly<Record<string, string>>): CatalogEntryView {
  const { entry, freshness } = record;
  const identity: RepoIdentity = {
    localOnly: entry.repoIdentity.localOnly,
    ...(entry.repoIdentity.normalizedRemote === undefined ? {} : { normalizedRemote: entry.repoIdentity.normalizedRemote }),
    ...(entry.repoIdentity.rootCommit === undefined ? {} : { rootCommit: entry.repoIdentity.rootCommit }),
  };
  return {
    sourceProjectId: sourceProjectId(entry.sourceProjectId),
    hostId: hostId(entry.hostId),
    hostLabel: labels[entry.hostId] ?? `Host ${entry.hostId}`,
    repoIdentity: identity,
    relativePath: entry.relativePath,
    displayName: entry.displayName,
    ...(entry.revision === undefined ? {} : { revision: entry.revision }),
    previews: entry.previews.map((preview) => ({
      digest: preview.digest, mediaType: preview.mediaType, bytes: preview.bytes,
      ...(preview.w === undefined ? {} : { w: preview.w }), ...(preview.h === undefined ? {} : { h: preview.h }),
    })),
    freshness: { status: freshness.status, lastSuccessAt: freshness.lastSuccessAt, generation: freshness.generation ?? 0 },
  };
}

/** Stable order: display name, then SourceProjectId. Records never merge by title or remote. */
function compareEntries(a: CatalogEntryView, b: CatalogEntryView): number {
  return a.displayName.localeCompare(b.displayName) || (a.sourceProjectId < b.sourceProjectId ? -1 : a.sourceProjectId > b.sourceProjectId ? 1 : 0);
}

export function createCachedCatalogReadPort(options: CachedCatalogOptions): CachedCatalogReadPort {
  const tag = options.dataTag ?? CACHED_TAG;
  const labels = options.hostLabels ?? {};
  const listeners = new Set<() => void>();
  let entries: readonly CatalogEntryView[] = [];
  let status: CachedCatalogStatus = { cache: 'not-loaded', entries: 0, hosts: 0, tag, provenance: options.provenance ?? 'discovery cache' };
  let inFlight: Promise<CachedCatalogStatus> | null = null;

  const publish = (cache: CacheReadStatus, catalog: CatalogState): void => {
    entries = Object.values(catalog.records).map((record) => project(record, labels)).sort(compareEntries);
    status = { ...status, cache, entries: entries.length, hosts: Object.keys(catalog.sources).length };
    for (const listener of [...listeners]) listener();
  };

  async function read(): Promise<CachedCatalogStatus> {
    let text: string | null;
    try { text = await options.cache.readDocument(CATALOG_CACHE_KEY); } catch { publish('unreadable', EMPTY_CATALOG); return status; }
    if (text === null) { publish('cold', EMPTY_CATALOG); return status; }
    const parsed = await parseCatalogCache(text);
    if (parsed.kind === 'ok') publish('warm', reduceCatalog(parsed.catalog, { type: 'loaded-from-cache' }).state);
    else publish(parsed.kind === 'future' ? 'future-schema' : 'corrupt', EMPTY_CATALOG);
    return status;
  }

  const reload = (): Promise<CachedCatalogStatus> => {
    inFlight ??= read().finally(() => { inFlight = null; });
    return inFlight;
  };

  return {
    tag,
    current: () => entries,
    subscribe(listener) { listeners.add(listener); return () => { listeners.delete(listener); }; },
    load: () => (status.cache === 'not-loaded' ? reload() : Promise.resolve(status)),
    reload,
    status: () => status,
  };
}

/** Projects and Discovery observe the same in-memory snapshot, including changes before a local cache write settles. */
export function createProjectedCatalogReadPort(reload: () => Promise<void>, loaded: () => Promise<void>,
  readFolderPreview: SourceAdapter['readPreview']) {
  // Only the current projection has access to the scan's canonical references.
  // A cache hit or another row with the same content digest cannot confer access.
  const previews = new Map<CatalogEntryView, PreviewRef>();
  let previewRoot: string | undefined;
  const listeners = new Set<() => void>();
  let entries: readonly CatalogEntryWithSource[] = [];
  let status: CachedCatalogStatus = {
    cache: 'not-loaded', entries: 0, hosts: 0, tag: CACHED_TAG, enrolled: 'loading',
    provenance: 'Selected local projects folder and enrolled Gallery and Jones snapshots',
  };
  const cacheStatuses: Record<DiscoveryState['cacheStatus'], CacheReadStatus> = {
    'not-loaded': 'not-loaded', warm: 'warm', cold: 'cold', 'corrupt-rebuilt': 'corrupt',
    'future-readonly': 'future-schema', 'unavailable-readonly': 'unreadable',
  };
  const readPort: CachedCatalogReadPort = {
    tag: CACHED_TAG, current: () => entries, status: () => status,
    async readPreview(entry, signal) {
      signal.throwIfAborted();
      const ref = previews.get(entry);
      if (!ref) throw new Error('No current folder preview');
      const bytes = await readFolderPreview(ref, signal);
      signal.throwIfAborted();
      if (previews.get(entry) !== ref) throw new Error('Folder preview expired');
      return { bytes, mediaType: ref.mediaType };
    },
    subscribe(listener) { listeners.add(listener); return () => { listeners.delete(listener); }; },
    async load() { await loaded(); return status; },
    async reload() { await reload(); return status; },
  };
  let previous: CatalogState | undefined;
  function publish(state: DiscoveryState, enrolled: EnrolledCatalog['status'], localUnavailable: boolean, readableRoot?: string) {
    const cache = cacheStatuses[state.cacheStatus];
    if (previous === state.catalog && status.enrolled === enrolled && status.localUnavailable === localUnavailable
      && status.cache === cache && previewRoot === readableRoot) return;
    previous = state.catalog;
    previewRoot = readableRoot;
    previews.clear();
    const labels = Object.fromEntries(state.enrollments.map((item) => [item.hostId, item.label]));
    entries = Object.values(state.catalog.records).map((record): CatalogEntryWithSource => {
      const { rootId, metadata: { sourceKind } } = record.entry;
      const row: CatalogEntryWithSource = {
        ...project(record, labels), ...(rootId ? { rootId } : {}), snapshotGeneration: record.freshness.generation,
        ...(sourceKind === 'gallery-index' || sourceKind === 'jones-project' ? { sourceKind } : {}),
        ...(record.freshness.publishedAt === undefined ? {} : { publishedAt: record.freshness.publishedAt }),
      };
      const ref = record.entry.previews[0];
      if (ref && rootId && rootId === readableRoot && record.entry.hostId === LOCAL_HOST_ID
        && record.freshness.status === 'fresh' && record.freshness.generation === state.catalog.sources[LOCAL_HOST_ID]?.generation) {
        previews.set(row, ref);
      }
      return row;
    }).sort(compareEntries);
    status = { ...status, cache, entries: entries.length, hosts: Object.keys(state.catalog.sources).length, enrolled, localUnavailable };
    for (const listener of [...listeners]) listener();
  }
  return { readPort, publish };
}

export const catalogSourceLabel = (status: CachedCatalogStatus): string => labelledProviderTitle('Source catalog', status.tag);
