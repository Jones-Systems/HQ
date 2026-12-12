/**
 * Lazy caches behind the canvas item renderers for project thumbnails, linked images and flow summaries.
 * Framework-free, so the loading rules are tested without a renderer.
 */
import type { FlowDocument } from '../../flows/src/contract.ts';
import { parseFlowItemKey } from '../../flows/src/canvas.ts';
import type { ProjectContent } from '../../projects/src/content.ts';
import type { ThumbnailPort } from '../../projects/src/contract.ts';
import { verifiedDataUrl } from '../../projects/src/loader.ts';
import { parseProjectVersionEntity } from './project-versions.ts';
import type { ReferenceCanvasProvider } from './reference-canvas-contract.ts';

export type Loaded<T> =
  | { readonly status: 'loading' }
  | { readonly status: 'ready'; readonly value: T }
  | { readonly status: 'failed' };

const LOADING: Loaded<never> = { status: 'loading' };
const FAILED: Loaded<never> = { status: 'failed' };

export interface LoadCache<T> {
  /** What is known for `key`. The same object until the state changes, so it suits `useSyncExternalStore`. */
  peek(key: string): Loaded<T>;
  /** Start loading `key` unless it is loading, loaded or failed already. */
  want(key: string): void;
  subscribe(listener: () => void): () => void;
  /** Individual frames can subscribe to their own pin without rechecking every other thumbnail. */
  subscribeKey?(key: string, listener: () => void): () => void;
  /** Load again whatever failed, for example after the sources refreshed. */
  retryFailed(): void;
  /**
   * Stop what is loading and forget what was loaded. The cache stays usable and loads again on the next `want`, which
   * is what React's development remount (unmount, then mount again, on the same object) relies on.
   */
  dispose(): void;
}

/** A keyed cache over an asynchronous loader. A loaded value is kept; a failure is kept until `retryFailed`. */
export const MAX_ACTIVE_LOADS = 6;

export function createLoadCache<T>(load: (key: string, signal: AbortSignal) => Promise<T>): LoadCache<T> {
  const states = new Map<string, Loaded<T>>();
  const listeners = new Set<() => void>();
  const watchers = new Map<string, Set<() => void>>();
  const waiting = new Set<string>();
  let active = 0;
  let controller = new AbortController();
  // Answers that arrive after a `dispose` belong to an earlier life of the cache and are dropped.
  let epoch = 0;
  const emit = (key: string) => {
    for (const listener of watchers.get(key) ?? []) listener();
    for (const listener of [...listeners]) listener();
  };
  const start = (key: string) => {
    const mine = epoch;
    states.set(key, LOADING);
    if (active >= MAX_ACTIVE_LOADS) { waiting.add(key); return; }
    active += 1;
    const finish = (result: Loaded<T>) => {
      if (mine !== epoch) return;
      active -= 1;
      states.set(key, result);
      const next = waiting.values().next();
      if (!next.done) { waiting.delete(next.value); start(next.value); }
      emit(key);
    };
    load(key, controller.signal).then((value) => finish({ status: 'ready', value }), () => finish(FAILED));
  };
  return {
    peek: (key) => states.get(key) ?? LOADING,
    want(key) { if (!states.has(key)) start(key); },
    subscribe(listener) {
      listeners.add(listener);
      return () => { listeners.delete(listener); };
    },
    subscribeKey(key, listener) {
      const entries = watchers.get(key) ?? new Set<() => void>();
      entries.add(listener);
      watchers.set(key, entries);
      return () => {
        entries.delete(listener);
        if (!entries.size) watchers.delete(key);
      };
    },
    retryFailed() {
      const failed = [...states].filter(([, state]) => state.status === 'failed').map(([key]) => key);
      for (const key of failed) { start(key); emit(key); }
    },
    dispose() { epoch += 1; controller.abort(); controller = new AbortController(); states.clear(); waiting.clear(); active = 0; },
  };
}

export const THUMBNAIL_LIMIT = 2 * 1024 * 1024;

/** A verified local image as a `data:` URL, or `null` when the version has no thumbnail. */
export type CaptureValue = { readonly url: string } | null;

export const captureKey = (entityId: string, revision: string): string => `${revision}|${entityId}`;

export function createReferenceImageCache(provider: ReferenceCanvasProvider): LoadCache<CaptureValue> {
  return createLoadCache(async (key, signal) => {
    const split = key.indexOf('|');
    if (split < 1) throw new Error('Invalid reference');
    const url = await provider.preview({ providerId: provider.id, revision: key.slice(0, split), entityId: key.slice(split + 1) }, signal);
    if (!url) throw new Error('Reference image unavailable');
    return { url };
  });
}

/**
 * Thumbnails of project versions. Each is read through the project content, so versions added in Projects after
 * the canvas opened are found, and verified against the digest in their reference before they are shown.
 */
export function createCaptureCache(options: { readonly readContent: () => Promise<ProjectContent>; readonly thumbnails: ThumbnailPort }): LoadCache<CaptureValue> {
  const index = async () => {
    const content = await options.readContent();
    return { project: content.projectId, versions: new Map(content.versions.map((version) => [String(version.id), version])) };
  };
  let content: ReturnType<typeof index> | null = null;
  const cache = createLoadCache<CaptureValue>(async (key, signal) => {
    const split = key.indexOf('|');
    const revision = key.slice(0, split);
    const entity = parseProjectVersionEntity(key.slice(split + 1));
    if (split < 1 || !entity) throw new Error('Not a project version');
    if (!content) {
      const pending = index();
      content = pending;
      void pending.catch(() => { if (content === pending) content = null; });
    }
    const source = await content;
    const version = source.versions.get(revision);
    if (signal.aborted || entity.project !== source.project || !version || version.viewId !== entity.view) throw new Error('Version not found');
    const ref = version.thumbnail;
    if (!ref) return null;
    return { url: await verifiedDataUrl(ref, await options.thumbnails.readThumbnail(ref, signal), THUMBNAIL_LIMIT) };
  });
  // A retry reads the project content again, since a version missing from it may have been added since.
  return { ...cache, retryFailed() { content = null; cache.retryFailed(); }, dispose() { content = null; cache.dispose(); } };
}

export interface FlowSummary {
  readonly title: string;
  readonly steps: number;
}

/** The title and step count of a flow, for the canvas frame. */
export const summarizeFlow = (flow: Pick<FlowDocument, 'title' | 'screens'>): FlowSummary => ({ title: flow.title, steps: flow.screens.length });

/** Flow summaries by canvas item key, read once per flow. */
export function createFlowCache(read: (flowId: string) => Promise<FlowSummary>): LoadCache<FlowSummary> {
  return createLoadCache<FlowSummary>(async (key) => {
    const parsed = parseFlowItemKey(key);
    if (!parsed) throw new Error('Not a flow item');
    return read(parsed.flowId);
  });
}
