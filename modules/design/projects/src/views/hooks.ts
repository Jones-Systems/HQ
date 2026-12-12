import { useCallback, useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore, type RefObject } from 'react';
import type { PreviewRef } from '../contract.ts';
import type { ProjectsController, ProjectsSnapshot } from '../controller.ts';
import { thumbnailKey, type LoadState, type Priority, type ThumbnailLoader } from '../loader.ts';

export function useProjects(controller: ProjectsController): ProjectsSnapshot {
  return useSyncExternalStore(controller.subscribe, controller.getSnapshot, controller.getSnapshot);
}

const PENDING: LoadState<string> = { status: 'pending' };

/** A returning tile can render a retained image immediately. Only its loader owns cached URLs. */
export function useThumbnail(loader: ThumbnailLoader, ref: PreviewRef | undefined, priority: Priority): LoadState<string> {
  const key = ref && thumbnailKey(ref);
  const subscribe = useCallback((notify: () => void) => {
    if (!ref) return () => {};
    let active = true;
    const release = loader.subscribe(ref, priority, () => { if (active) notify(); });
    return () => {
      active = false;
      // React cleans up departing tiles before the new window acquires its prefetches.
      // Hand off both pending and ready reads even when inactive retention is disabled.
      if (loader.peek(ref)?.status === 'error') release();
      else queueMicrotask(release);
    };
  }, [loader, key, priority]);
  const read = () => {
    const state = ref && loader.peek(ref);
    return !state || state.status === 'pending' ? PENDING : state;
  };
  return useSyncExternalStore(subscribe, read, read);
}

/**
 * Replaces one prefetch subscription set with another; returns the new releases.
 * Subscribes the new set before releasing the old one so a digest present in
 * both windows is not aborted and re-queued.
 */
export function swapPrefetch(loader: ThumbnailLoader, refs: readonly PreviewRef[], previous: readonly (() => void)[]): (() => void)[] {
  const next = refs.map((ref) => loader.subscribe(ref, 'prefetch', () => {}));
  for (const release of previous) release();
  return next;
}

/** Keeps bounded prefetch subscriptions alive without rendering them. */
export function usePrefetch(loader: ThumbnailLoader, refs: readonly PreviewRef[]): void {
  const releases = useRef<readonly (() => void)[]>([]);
  const key = refs.map(thumbnailKey).join('|');
  useEffect(() => {
    releases.current = swapPrefetch(loader, refs, releases.current);
  }, [loader, key]);
  useEffect(() => () => {
    const departing = releases.current;
    releases.current = [];
    // Release alongside the departing tiles so a refill sees the whole window gone.
    queueMicrotask(() => { for (const release of departing) release(); });
  }, []);
}

/**
 * Keep the last geometry while a mounted section is hidden. A zero-sized observer
 * notification suspends reads until the element has a viewport again.
 */
export function useSize(element: RefObject<HTMLElement | null>, fallback: { readonly width: number; readonly height: number }): { width: number; height: number; measured: boolean } {
  const [size, setSize] = useState({ width: fallback.width, height: fallback.height, measured: false });
  useLayoutEffect(() => {
    const node = element.current;
    if (!node) return undefined;
    const measure = () => {
      const { clientWidth, clientHeight } = node;
      if (typeof ResizeObserver !== 'undefined' && (!clientWidth || !clientHeight)) {
        setSize((previous) => previous.measured ? { ...previous, measured: false } : previous);
        return;
      }
      const next = { width: clientWidth || fallback.width, height: clientHeight || fallback.height, measured: true };
      setSize((previous) => next.width === previous.width && next.height === previous.height && previous.measured ? previous : next);
    };
    measure();
    if (typeof ResizeObserver === 'undefined') return undefined;
    const observer = new ResizeObserver(measure);
    observer.observe(node);
    return () => observer.disconnect();
  }, [element, fallback.width, fallback.height]);
  return size;
}

/** Nearest ancestor that scrolls vertically; Design's content area scrolls the whole section. */
export function scrollParent(element: HTMLElement | null): HTMLElement | null {
  if (!element || typeof getComputedStyle !== 'function') return null;
  for (let node = element.parentElement; node; node = node.parentElement) {
    const { overflowY } = getComputedStyle(node);
    if (overflowY === 'auto' || overflowY === 'scroll') return node;
  }
  return null;
}
