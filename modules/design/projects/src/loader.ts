/**
 * Bounded, coalescing, cancellable lazy loader used for gallery thumbnails and
 * project summaries.
 *
 * - One transport call per key while it is wanted (coalesced by key/digest).
 * - Visible requests run before prefetch requests; concurrency is bounded.
 * - Cancelling aborts transport only after every subscriber has cancelled.
 * - Ready values are kept in a small in-memory retention set; this is render
 *   memory, not the store's `cache` namespace.
 */
import type { CatalogEntryView, CatalogReadPort, PreviewBytes, PreviewRef, ThumbnailPort } from './contract.ts';

export type Priority = 'visible' | 'prefetch';
export type LoadState<V> =
  | { readonly status: 'pending' }
  | { readonly status: 'ready'; readonly value: V }
  | { readonly status: 'error'; readonly reason: string };

export interface LoaderStats {
  readonly started: number;
  readonly completed: number;
  readonly failed: number;
  readonly aborted: number;
  readonly running: number;
  readonly queued: number;
  readonly retained: number;
}

interface Subscriber<V> { readonly priority: Priority; readonly listener: (state: LoadState<V>) => void }
interface RetentionBudget<V> { readonly maxBytes: number; readonly sizeOf: (value: V) => number }

interface Entry<V> {
  readonly key: string;
  readonly load: (signal: AbortSignal) => Promise<V>;
  readonly subscribers: Map<number, Subscriber<V>>;
  state: LoadState<V>;
  phase: 'queued' | 'running' | 'settled';
  controller: AbortController | null;
}

export class LazyLoader<V> {
  readonly #concurrency: number;
  readonly #retain: number;
  readonly #budget: RetentionBudget<V> | undefined;
  readonly #entries = new Map<string, Entry<V>>();
  readonly #queued = new Set<Entry<V>>();
  #refillScheduled = false;
  /** Byte charges for ready entries without subscribers, oldest first. */
  readonly #retained = new Map<string, number>();
  #retainedBytes = 0;
  #nextId = 0;
  #running = 0;
  #started = 0;
  #completed = 0;
  #failed = 0;
  #aborted = 0;

  constructor(options: { readonly concurrency: number; readonly retain: number; readonly budget?: RetentionBudget<V> }) {
    if (!Number.isSafeInteger(options.concurrency) || options.concurrency < 1) throw new RangeError('concurrency must be >= 1');
    if (options.budget && (!Number.isSafeInteger(options.budget.maxBytes) || options.budget.maxBytes < 0)) throw new RangeError('invalid retention budget');
    this.#concurrency = options.concurrency;
    this.#retain = Number.isFinite(options.retain) ? Math.max(0, Math.floor(options.retain)) : 0;
    this.#budget = options.budget;
  }

  peek(key: string): LoadState<V> | undefined {
    return this.#entries.get(key)?.state;
  }

  stats(): LoaderStats {
    return {
      started: this.#started, completed: this.#completed, failed: this.#failed, aborted: this.#aborted,
      running: this.#running, queued: this.#queued.size, retained: this.#retained.size,
    };
  }

  /**
   * Subscribes to one key. `load` is used only if no live entry exists. A
   * failure known before transport can be supplied as `reject` (no call made).
   */
  subscribe(request: { readonly key: string; readonly priority: Priority; readonly load: (signal: AbortSignal) => Promise<V>; readonly reject?: string },
    listener: (state: LoadState<V>) => void): () => void {
    let entry = this.#entries.get(request.key);
    if (!entry) {
      entry = {
        key: request.key, load: request.load, subscribers: new Map(), controller: null,
        state: request.reject ? { status: 'error', reason: request.reject } : { status: 'pending' },
        phase: request.reject ? 'settled' : 'queued',
      };
      this.#entries.set(request.key, entry);
      if (entry.phase === 'queued') this.#queued.add(entry);
    }
    this.#removeFromRetention(request.key);
    const id = this.#nextId++;
    entry.subscribers.set(id, { priority: request.priority, listener });
    if (entry.state.status !== 'pending') listener(entry.state);
    this.#pump();
    let active = true;
    return () => {
      if (!active) return;
      active = false;
      this.#release(request.key, entry, id);
    };
  }

  #removeFromRetention(key: string): void {
    const bytes = this.#retained.get(key);
    if (bytes === undefined) return;
    this.#retainedBytes -= bytes;
    this.#retained.delete(key);
  }

  /** Withdraw active and retained values together before a source can be reused. */
  invalidate(matches: (key: string) => boolean): void {
    for (const [key, entry] of [...this.#entries]) {
      if (this.#entries.get(key) !== entry || !matches(key)) continue;
      this.#removeFromRetention(key);
      this.#drop(entry);
      for (const { listener } of entry.subscribers.values()) listener({ status: 'pending' });
      entry.subscribers.clear();
    }
  }

  #drop(entry: Entry<V>): void {
    this.#entries.delete(entry.key);
    this.#queued.delete(entry);
    if (entry.phase === 'running') {
      this.#aborted += 1;
      this.#running -= 1;
      // Scrolling or leaving a tab releases a whole window together. Starting the next
      // queued read here can dispatch every obsolete read as its predecessor aborts.
      if (this.#queued.size && !this.#refillScheduled) {
        this.#refillScheduled = true;
        queueMicrotask(() => {
          this.#refillScheduled = false;
          this.#pump();
        });
      }
      entry.controller?.abort();
    }
  }

  #release(key: string, entry: Entry<V>, id: number): void {
    entry.subscribers.delete(id);
    if (entry.subscribers.size > 0 || this.#entries.get(key) !== entry) return;
    if (entry.state.status !== 'ready' || this.#retain === 0) {
      this.#drop(entry);
    } else {
      const bytes = this.#budget?.sizeOf(entry.state.value) ?? 0;
      const limit = this.#budget?.maxBytes ?? Infinity;
      if (!Number.isSafeInteger(bytes) || bytes < 0 || bytes > limit) {
        this.#entries.delete(key);
        return;
      }
      this.#retained.set(key, bytes);
      this.#retainedBytes += bytes;
      while (this.#retained.size > this.#retain || this.#retainedBytes > limit) {
        const oldest = this.#retained.keys().next().value as string;
        this.#removeFromRetention(oldest);
        this.#entries.delete(oldest);
      }
    }
  }

  #next(): Entry<V> | undefined {
    let firstPrefetch: Entry<V> | undefined;
    for (const entry of this.#queued) {
      for (const subscriber of entry.subscribers.values()) {
        if (subscriber.priority === 'visible') return entry;
      }
      firstPrefetch ??= entry;
    }
    return firstPrefetch;
  }

  #pump(): void {
    if (this.#refillScheduled) return;
    while (this.#running < this.#concurrency) {
      const entry = this.#next();
      if (!entry) return;
      this.#queued.delete(entry);
      entry.phase = 'running';
      entry.controller = new AbortController();
      this.#running += 1;
      this.#started += 1;
      const signal = entry.controller.signal;
      let promise: Promise<V>;
      try { promise = entry.load(signal); } catch (error) { promise = Promise.reject(error); }
      promise.then(
        (value) => this.#settle(entry, signal, { status: 'ready', value }),
        (error: unknown) => this.#settle(entry, signal, { status: 'error', reason: error instanceof Error ? error.message : String(error) }),
      );
    }
  }

  #settle(entry: Entry<V>, signal: AbortSignal, state: LoadState<V>): void {
    // An aborted or superseded entry was already released; its late result is discarded.
    if (signal.aborted || this.#entries.get(entry.key) !== entry) return;
    entry.phase = 'settled';
    entry.state = state;
    entry.controller = null;
    this.#running -= 1;
    if (state.status === 'ready') this.#completed += 1; else this.#failed += 1;
    for (const subscriber of [...entry.subscribers.values()]) subscriber.listener(state);
    this.#pump();
  }
}

// --------------------------------------------------------------- thumbnails

export const THUMBNAIL_MEDIA_TYPES: readonly string[] = ['image/png', 'image/jpeg', 'image/webp', 'image/gif', 'image/avif'];

async function sha256Hex(bytes: Uint8Array): Promise<string> {
  const digest = new Uint8Array(await globalThis.crypto.subtle.digest('SHA-256', bytes as Uint8Array<ArrayBuffer>));
  return Array.from(digest, (byte) => byte.toString(16).padStart(2, '0')).join('');
}

function base64(bytes: Uint8Array): string {
  let binary = '';
  for (let index = 0; index < bytes.length; index += 0x8000) {
    binary += String.fromCharCode(...bytes.subarray(index, index + 0x8000));
  }
  return btoa(binary);
}

/** Validates fetched bytes against their PreviewRef before they reach an <img>. */
export async function verifiedDataUrl(ref: PreviewRef, fetched: PreviewBytes, maxBytes: number, signal?: AbortSignal): Promise<string> {
  signal?.throwIfAborted();
  if (fetched.mediaType !== ref.mediaType) throw new Error('Thumbnail media type differs from its reference');
  if (fetched.bytes.byteLength !== ref.bytes || fetched.bytes.byteLength > maxBytes) throw new Error('Thumbnail size differs from its reference or exceeds the bound');
  if (`sha256:${await sha256Hex(fetched.bytes)}` !== ref.digest) throw new Error('Thumbnail digest mismatch');
  signal?.throwIfAborted();
  return `data:${ref.mediaType};base64,${base64(fetched.bytes)}`;
}

// Only in-memory gallery requests carry this marker. Saved PreviewRefs and IPC stay unchanged.
const catalogSource = Symbol('catalog source');
type ThumbnailRef = PreviewRef & { readonly [catalogSource]?: { readonly entry: CatalogEntryView; readonly epoch: number } };

export interface ThumbnailLoader {
  peek(ref: PreviewRef): LoadState<string> | undefined;
  subscribe(ref: PreviewRef, priority: Priority, listener: (state: LoadState<string>) => void): () => void;
  stats(): LoaderStats;
}

// A cached success must still satisfy the requesting reference's size and media checks.
export function thumbnailKey(ref: ThumbnailRef): string {
  const source = ref[catalogSource];
  if (source) {
    const { entry, epoch } = source;
    return 'catalog:' + JSON.stringify([epoch, entry.hostId, entry.rootId, entry.sourceProjectId,
      entry.freshness.generation, ref.digest, ref.bytes, ref.mediaType, ref.w, ref.h]);
  }
  return `${ref.digest}:${ref.bytes}:${ref.mediaType}`;
}

/** Thumbnails resolve to verified `data:` URLs, which the renderer CSP already allows. */
export function createThumbnailLoader(port: ThumbnailPort, options: {
  readonly concurrency: number; readonly retain: number; readonly maxBytesPerItem: number;
  /** Inactive ASCII data URLs only. Active frames keep their subscriptions. */
  readonly maxRetainedBytes?: number;
  readonly catalog?: CatalogReadPort;
}): ThumbnailLoader & {
  sourceThumbnail(entry: CatalogEntryView): ThumbnailRef | undefined;
  invalidateCatalog(): void;
} {
  const readCatalog = options.catalog?.readPreview?.bind(options.catalog);
  let epoch = 0;
  const loader = new LazyLoader<string>({
    concurrency: options.concurrency, retain: options.retain,
    budget: { maxBytes: options.maxRetainedBytes ?? 64 * 1024 * 1024, sizeOf: (url) => url.length },
  });
  return {
    sourceThumbnail(entry) {
      const ref = entry.previews[0];
      return ref && readCatalog ? { ...ref, [catalogSource]: { entry, epoch } } : ref;
    },
    invalidateCatalog() {
      if (!readCatalog) return;
      epoch++;
      loader.invalidate(key => key.startsWith('catalog:'));
    },
    stats: () => loader.stats(),
    peek: (ref) => loader.peek(thumbnailKey(ref)),
    subscribe(ref: ThumbnailRef, priority, listener) {
      const source = ref[catalogSource];
      const reject = !THUMBNAIL_MEDIA_TYPES.includes(ref.mediaType) ? 'Unsupported thumbnail media type'
        : ref.bytes > options.maxBytesPerItem ? 'Thumbnail exceeds the per-item byte bound' : undefined;
      return loader.subscribe({
        key: thumbnailKey(ref), priority, ...(reject ? { reject } : {}),
        load: async (signal) => {
          if (source) {
            if (source.epoch !== epoch || !readCatalog) throw new Error('Catalog preview expired');
            return verifiedDataUrl(ref, await readCatalog(source.entry, signal), options.maxBytesPerItem, signal);
          }
          return verifiedDataUrl(ref, await port.readThumbnail(ref, signal), options.maxBytesPerItem, signal);
        },
      }, listener);
    },
  };
}
