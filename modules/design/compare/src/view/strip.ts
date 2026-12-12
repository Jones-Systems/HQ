import { useListMotion, useReducedMotion } from '@hq/ui';
import { useLayoutEffect, useRef, useState } from 'react';
import { MAX_PANEL_WIDTH, MIN_PANEL_WIDTH } from '../geometry.ts';
import type { Panel } from '../model.ts';

export const PANEL_GAP = 12;

/** Keep a readable pair together before making room for additional panels. */
function fitPanelWidth(width: number, count: number): number | undefined {
  if (!width || !count) return undefined;
  const capacity = width < 2 * MIN_PANEL_WIDTH + PANEL_GAP ? 1
    : Math.max(2, Math.floor((width + PANEL_GAP) / (360 + PANEL_GAP)));
  const columns = Math.min(count, capacity);
  return Math.max(MIN_PANEL_WIDTH, Math.min(MAX_PANEL_WIDTH, Math.floor((width + PANEL_GAP) / columns) - PANEL_GAP));
}

/** Navigate by panel edges, even after a free scroll or an independent resize. */
export function stripNavigation(widths: readonly number[], width: number, left: number) {
  if (width <= 0 || widths.length < 2) return null;
  let x = 0;
  const edges = widths.map((size) => {
    const start = x;
    x += size + PANEL_GAP;
    return { start, end: start + size };
  });
  const limit = x - PANEL_GAP - width;
  if (limit <= 0) return null;
  const offset = Math.max(0, Math.min(left, limit));
  const first = edges.filter(({ start }) => start < offset - 0.5).length;
  const last = edges.filter(({ end }) => end <= offset + width + 0.5).length;
  const previous = edges[first - 1];
  const next = edges[last];
  return {
    // When free scrolling leaves no whole panel in view, count the intersecting panels.
    first: first < last ? first + 1 : edges.findIndex(({ end }) => end > offset) + 1,
    last: first < last ? last : edges.filter(({ start }) => start < offset + width).length,
    previous: previous ? previous.start : null,
    next: next ? next.end - width : null,
  };
}

export function usePanelStrip(panels: readonly Panel[], active: boolean, actualSize: boolean) {
  const strip = useListMotion<HTMLDivElement>(panels.map((p) => p.id), { animateEntering: false });
  const reduced = useReducedMotion();
  const [width, setWidth] = useState(0);
  // Fit is local. A resize opts only that panel into its stored width, leaving its neighbours alone.
  const [resized, setResized] = useState<ReadonlySet<string>>(new Set());
  const known = useRef(panels);
  const fitted = fitPanelWidth(width, panels.length);
  const widths = panels.map((p) => actualSize || resized.has(p.id) ? p.width : fitted ?? p.width);

  useLayoutEffect(() => {
    const element = strip.current;
    if (!active || !element) return;
    const measure = () => setWidth(element.clientWidth);
    measure();
    if (typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, [active, strip]);

  useLayoutEffect(() => {
    const before = known.current;
    known.current = panels;
    if (panels.length < before.length) {
      setResized((current) => new Set(panels.filter((p) => current.has(p.id)).map((p) => p.id)));
    }
    const element = strip.current;
    if (!element || before.length === 0 || panels.length <= before.length) return;
    // Add and Duplicate append. Only move the strip, keeping the toolbar in place.
    if (element.scrollWidth > element.clientWidth) {
      element.scrollTo?.({ left: element.scrollWidth - element.clientWidth, behavior: reduced ? 'auto' : 'smooth' });
    }
  }, [panels, reduced, strip]);

  return {
    strip, widths, width,
    move: (target: number | null) => {
      if (target !== null) strip.current?.scrollTo?.({ left: target, behavior: reduced ? 'auto' : 'smooth' });
    },
    resize: (id: string) => {
      if (!actualSize && !resized.has(id)) setResized(new Set(resized).add(id));
    },
    setCustom: (custom: boolean) => setResized(new Set(custom ? panels.map((p) => p.id) : [])),
    custom: panels.some((panel) => resized.has(panel.id)),
  };
}
