import type { CatalogRoot } from '@hq/contracts/catalog';
import { LOCAL_HOST_ID } from '../../discovery/src/adapters/local-directory.ts';
import { isoFromMs, type CacheStoragePort, type ClockPort, type PreviewRef, type SourceAdapter } from '../../discovery/src/contract.ts';
import { DEFAULT_REFRESH_POLICY, DiscoveryService, type DiscoveryOptions, type DiscoveryState, type RefreshReport } from '../../discovery/src/discovery.ts';
import { CATALOG_CACHE_KEY, serializeCatalogCache } from '../../discovery/src/cache.ts';
import { EMPTY_CATALOG } from '../../discovery/src/catalog.ts';
import { createProjectedCatalogReadPort } from './catalog-read-port.ts';
import { ENROLLED_LABELS, indexEnrolled, PENDING_CATALOG, type EnrolledCatalog } from './enrolled-catalog.ts';
import { CACHED_TAG } from './labels.ts';
import type { InteractiveCatalogPort } from './runtime-ports.ts';

interface LocalBridge {
  call(route: 'catalog.roots' | 'catalog.chooseRoot' | 'catalog.forget', params: Record<string, never>): Promise<readonly CatalogRoot[]>;
  readonly clock: ClockPort;
  createAdapter(preview: SourceAdapter['readPreview']): SourceAdapter;
  readonly readPreview: SourceAdapter['readPreview'];
  readonly cache: CacheStoragePort;
}

/** One file no longer matches the scan, but the folder is still authorized. */
export class PreviewFileConflict extends Error {}

type Registry = InteractiveCatalogPort;

/**
 * Only the local adapter participates in DiscoveryService's refresh, preview and persistence pipeline.
 * The registry already owns its snapshots. Overlay them at the read boundary so a folder write can
 * never copy them into the local cache or bring a removed project back.
 */
class CatalogService extends DiscoveryService {
  readonly #root: CatalogRoot | undefined;
  readonly #refresh: () => Promise<RefreshReport>;
  readonly #close: () => void;
  readonly #changes = new Set<() => void>();
  #state: DiscoveryState;
  #listed: EnrolledCatalog;
  #local?: DiscoveryState['catalog'];
  #opening?: Promise<DiscoveryState>;
  #context?: DiscoveryState['context'];
  #reader: AbortController | undefined;
  #scan = 0;

  constructor(options: DiscoveryOptions, root: CatalogRoot | undefined, listed: EnrolledCatalog,
    refresh: () => Promise<RefreshReport>, close: () => void) {
    super(options);
    this.#root = root;
    this.#refresh = refresh;
    this.#close = close;
    this.#listed = listed;
    this.#state = super.getState();
    super.subscribe(() => this.update(this.#listed));
    this.update(listed);
  }

  update(listed: EnrolledCatalog) {
    const local = super.getState();
    if (this.#context !== local.context) {
      this.#context = local.context;
      this.#retireReader();
    } else if (this.#local === local.catalog && this.#listed === listed) {
      this.#state = { ...this.#state, refreshing: local.refreshing, cacheWriteFailed: local.cacheWriteFailed };
      for (const listener of this.#changes) listener();
      return;
    }
    this.#local = local.catalog;
    this.#listed = listed;
    const enrollments = [...local.enrollments, ...listed.enrollments];
    const records = { ...listed.catalog.records };
    const sources = { ...listed.catalog.sources };
    if (this.#root) {
      const source = local.catalog.sources[LOCAL_HOST_ID];
      if (source) sources[LOCAL_HOST_ID] = source;
      for (const record of Object.values(local.catalog.records)) {
        const { entry } = record;
        if (entry.hostId === LOCAL_HOST_ID && entry.rootId === this.#root.rootId && entry.metadata.kind !== 'synthetic') {
          records[entry.sourceProjectId] = record;
        }
      }
    }
    this.#state = {
      ...local, catalog: { records, sources }, enrollments,
      context: { ...local.context, hostIds: [...new Set([...local.context.hostIds, ...listed.enrollments.map(item => item.hostId)])] },
      cacheStatus: local.cacheStatus === 'cold' && listed.enrollments.length ? 'warm' : local.cacheStatus,
    };
    for (const listener of this.#changes) listener();
  }

  override getState() { return this.#state; }
  override subscribe(listener: () => void) {
    this.#changes.add(listener);
    return () => { this.#changes.delete(listener); };
  }
  override async open() {
    this.#opening ??= super.open();
    await this.#opening;
    return this.#state;
  }
  override refresh() { return this.#refresh(); }
  get readableRoot() { return this.#reader ? this.#root?.rootId : undefined; }
  override get previewScope() { return this.#reader?.signal ?? super.previewScope; }

  override loadPreview(...[host, ref, options]: Parameters<DiscoveryService['loadPreview']>) {
    if (host !== LOCAL_HOST_ID) return super.loadPreview(host, ref, options);
    const reader = this.#reader;
    const generation = this.#state.catalog.sources[host]?.generation;
    if (!reader || !this.#state.context.hostIds.includes(host) || generation == null ||
      !Object.values(this.#state.catalog.records).some(({ entry, freshness }) =>
        entry.hostId === host && entry.rootId === this.readableRoot && freshness.status === 'fresh' &&
        freshness.generation === generation && entry.previews.includes(ref))) {
      return Promise.reject(new Error('No current folder preview'));
    }
    const signal = options?.signal ? AbortSignal.any([options.signal, reader.signal]) : reader.signal;
    return super.loadPreview(host, ref, { ...options, signal });
  }

  // A scan replaces the main-process reader. Only an applied result for this
  // context may supply images, even if a rejected scan left the rows unchanged.
  async refreshFolder() {
    const context = this.#context;
    const scan = this.withdrawPreviews();
    const report = await super.refresh();
    if (this.#scan === scan && this.#context === context && !report.superseded
      && report.results.some(item => item.hostId === LOCAL_HOST_ID && item.outcome === 'applied')) {
      this.#reader = new AbortController();
      this.update(this.#listed);
    }
    return report;
  }

  async readScanPreview(read: SourceAdapter['readPreview'], ref: PreviewRef, signal: AbortSignal) {
    const reader = this.#reader;
    if (!reader) throw new Error('No current folder preview');
    signal.throwIfAborted();
    try { return await read(ref, signal); }
    catch (error) {
      // A lost reader invalidates its other visible and retained tiles too.
      // A late reply belongs to the instance and scan that dispatched it.
      if (reader === this.#reader && !(error instanceof PreviewFileConflict)) {
        this.withdrawPreviews();
      }
      throw error;
    }
  }

  #retireReader() {
    const previous = this.#reader;
    this.#reader = undefined;
    previous?.abort();
  }

  withdrawPreviews() {
    const scan = ++this.#scan;
    this.#retireReader();
    this.update(this.#listed);
    return scan;
  }
  override dispose() {
    this.#retireReader();
    this.#close();
    this.#changes.clear();
    super.dispose();
  }
}

export function composeEnrolledCatalog({ call, cache, clock, createAdapter, readPreview }: LocalBridge, registry: Registry) {
  let roots: readonly CatalogRoot[] = [];
  let localUnavailable = false;
  let listed = PENDING_CATALOG;
  let generations = new Map<string, number>();
  let listing: AbortController | undefined;
  let selection = 0;
  let stopped = false;
  const unsubscribe: (() => void)[] = [];
  let pending: Promise<void>;
  const { readPort, publish } = createProjectedCatalogReadPort(() => readRegistry(), () => pending,
    (ref, signal) => service.readScanPreview(readPreview, ref, signal));
  const emit = () => publish(service.getState(), listed.status, localUnavailable,
    stopped || localUnavailable ? undefined : service.readableRoot);
  const adapterLabels: Record<string, { label: string; fake: boolean }> = {
    local: { label: 'Local directory', fake: false }, ...ENROLLED_LABELS,
  };

  function stop() {
    if (stopped) return;
    stopped = true;
    listing?.abort();
    listing = undefined;
    selection++;
    for (const release of unsubscribe) release();
    emit();
  }

  function build(): CatalogService {
    const root = roots[0];
    // Both views report lost access through the same scan, below Discovery's
    // cancellation wrapper. A retired adapter never acts on a new service.
    const local = createAdapter((ref, signal) => next.readScanPreview(readPreview, ref, signal));
    const next: CatalogService = new CatalogService({
      cache: root ? cache : { ...cache, async readDocument() { return null; } },
      clock, adapters: { local }, refreshOnOpen: false,
      enrollments: root ? [{ hostId: LOCAL_HOST_ID, adapterKey: 'local', label: 'This device', enrolledAt: isoFromMs(clock.now()) }] : [],
    }, root, listed, refresh, () => { if (service === next) stop(); });
    next.subscribe(emit);
    return next;
  }
  let service = build();

  async function select(next: readonly CatalogRoot[], clear: boolean) {
    if (next[0]?.rootId === roots[0]?.rootId) { emit(); return; }
    roots = next;
    const previous = service;
    const current = build();
    service = current;
    previous.dispose();
    emit();
    await previous.flushCache();
    if (service !== current || stopped) return;
    if (clear) await cache.writeDocument(CATALOG_CACHE_KEY, serializeCatalogCache(EMPTY_CATALOG, isoFromMs(clock.now())));
    if (service === current) await current.open();
  }

  async function readRoots() {
    const request = ++selection;
    try {
      const next = await call('catalog.roots', {});
      if (request !== selection) return;
      localUnavailable = false;
      await select(next, false);
    } catch {
      if (request !== selection) return;
      localUnavailable = true;
      await select([], false);
    }
  }

  async function readRegistry(keepOnFailure = false) {
    listing?.abort();
    const request = new AbortController();
    listing = request;
    const timeout = clock.setTimeout(() => request.abort(), DEFAULT_REFRESH_POLICY.timeoutMs);
    try {
      const cancelled = new Promise<never>((_, reject) => {
        request.signal.addEventListener('abort', () => reject(request.signal.reason), { once: true });
      });
      const items = await Promise.race([registry.list(), cancelled]);
      const result = await indexEnrolled(items, clock.now(), generations, request.signal);
      request.signal.throwIfAborted();
      // The registry's local rows are not projected, but a later local generation
      // still supersedes the reader, including on a manual inventory reload.
      const root = service.readableRoot;
      const generation = service.getState().catalog.sources[LOCAL_HOST_ID]?.generation;
      if (root && (generation == null || items.some(item => item?.entry?.hostId === LOCAL_HOST_ID
        && (item.entry.rootId !== root || (item.generation ?? 0) > generation)))) {
        service.withdrawPreviews();
      }
      generations = result.generations;
      listed = result.snapshot;
    } catch {
      if (request !== listing || keepOnFailure) return;
      listed = { ...PENDING_CATALOG, status: 'unavailable' };
    } finally {
      clock.clearTimeout(timeout);
      if (request === listing) listing = undefined;
    }
    service.update(listed);
  }

  function reload() {
    pending = Promise.all([readRegistry(), readRoots()]).then(() => undefined);
    return pending;
  }

  async function refresh(): Promise<RefreshReport> {
    const inventory = readRegistry();
    await readRoots();
    await service.open();
    const report = await service.refreshFolder();
    await inventory;
    if (localUnavailable) return { ...report, results: [{ hostId: LOCAL_HOST_ID, outcome: 'offline' }] };
    return report;
  }

  async function refreshFolder() {
    const current = service;
    await current.open();
    const report = await current.refreshFolder();
    await current.flushCache();
    if (current.getState().cacheWriteFailed) {
      current.withdrawPreviews();
      throw new Error('The project catalog could not be saved on this device.');
    }
    if (report.results.some((result) => result.outcome !== 'applied')) throw new Error('Project refresh did not complete. Cached projects remain available.');
  }

  let busy = false;
  async function exclusive(run: () => Promise<void>) {
    if (busy) throw new Error('A project folder operation is already in progress');
    busy = true;
    try { await run(); } finally { busy = false; }
  }

  async function changeFolder(route: 'catalog.chooseRoot' | 'catalog.forget') {
    let next: readonly CatalogRoot[];
    try { next = await call(route, {}); }
    catch (error) {
      // A lost reply can follow a successful replacement or forget. Recheck
      // the current root instead of retrying the selection or keeping its image.
      service.withdrawPreviews();
      await readRoots();
      throw error;
    }
    selection++;
    localUnavailable = false;
    const changed = next[0]?.rootId !== roots[0]?.rootId;
    await select(next, true);
    if (changed && roots.length) await refreshFolder();
  }

  // A removed enrollment can be indistinguishable from a temporary read failure. Withdraw the old
  // inventory on invalidation, and never let an earlier list or hash operation restore it.
  function changed() {
    if (stopped) return;
    // Settings and scheduled scans may have replaced the shared reader even
    // when the selected root did not change. Also retire in-flight scan replies.
    service.withdrawPreviews();
    listed = PENDING_CATALOG;
    service.update(listed);
    void reload();
  }
  // Nothing changed, so keep every row and folder preview in place while the dates are read again.
  function confirmed() { if (!stopped && !listing) void readRegistry(true); }
  function watch(start: () => (() => void) | undefined) {
    try { const release = start(); if (release) unsubscribe.push(release); } catch { /* Manual refresh still works. */ }
  }
  watch(() => registry.subscribe?.(changed));
  watch(() => registry.subscribeConfirmed?.(confirmed));
  void service.open();
  void reload();
  return {
    tag: CACHED_TAG, cache, clock, get service(): DiscoveryService { return service; }, readPort, adapterLabels,
    roots: () => roots, stopEnrollment: stop, subscribeRoots: readPort.subscribe,
    chooseRoot: () => exclusive(() => changeFolder('catalog.chooseRoot')),
    forget: () => exclusive(() => changeFolder('catalog.forget')),
    refresh: () => exclusive(async () => {
      await readRoots();
      if (localUnavailable) throw new Error('Project folders are unavailable.');
      if (roots.length) await refreshFolder();
    }),
  };
}
