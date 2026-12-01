import { useLayoutEffect, type RefObject } from 'react';

export type Side = 'top' | 'bottom' | 'left' | 'right';
export type Align = 'start' | 'center' | 'end';
export type Placement = Side | `${Side}-${Align}`;

export interface Box { readonly left: number; readonly top: number; readonly width: number; readonly height: number }

export interface FloatingPosition {
  readonly x: number;
  readonly y: number;
  /** The placement after any flip; `data-placement` carries it so CSS can pick a transform origin. */
  readonly placement: `${Side}-${Align}`;
}

const OPPOSITE: Record<Side, Side> = { top: 'bottom', bottom: 'top', left: 'right', right: 'left' };

function split(placement: Placement): [Side, Align] {
  const [side, align] = placement.split('-') as [Side, Align | undefined];
  return [side, align ?? 'center'];
}

/**
 * Pure placement: puts a floating box beside an anchor on the requested side, flips to the opposite side when the
 * requested one does not fit and the opposite fits better, then slides along the cross axis so the box stays
 * inside the viewport (`padding` from every edge). Coordinates are viewport pixels for `position: fixed`.
 */
export function computeFloatingPosition(
  anchor: Box, floating: Pick<Box, 'width' | 'height'>, viewport: Pick<Box, 'width' | 'height'>, placement: Placement,
  options: { readonly offset?: number; readonly padding?: number } = {},
): FloatingPosition {
  const { offset = 6, padding = 8 } = options;
  let [side, align] = split(placement);
  const vertical = (s: Side) => s === 'top' || s === 'bottom';
  const room = (s: Side) => {
    if (s === 'top') return anchor.top - padding;
    if (s === 'bottom') return viewport.height - (anchor.top + anchor.height) - padding;
    if (s === 'left') return anchor.left - padding;
    return viewport.width - (anchor.left + anchor.width) - padding;
  };
  const need = (s: Side) => (vertical(s) ? floating.height : floating.width) + offset;
  if (room(side) < need(side) && room(OPPOSITE[side]) > room(side)) side = OPPOSITE[side];

  let x: number;
  let y: number;
  if (vertical(side)) {
    y = side === 'top' ? anchor.top - floating.height - offset : anchor.top + anchor.height + offset;
    x = align === 'start' ? anchor.left : align === 'end' ? anchor.left + anchor.width - floating.width : anchor.left + (anchor.width - floating.width) / 2;
  } else {
    x = side === 'left' ? anchor.left - floating.width - offset : anchor.left + anchor.width + offset;
    y = align === 'start' ? anchor.top : align === 'end' ? anchor.top + anchor.height - floating.height : anchor.top + (anchor.height - floating.height) / 2;
  }
  const maxX = Math.max(padding, viewport.width - floating.width - padding);
  const maxY = Math.max(padding, viewport.height - floating.height - padding);
  x = Math.min(maxX, Math.max(padding, x));
  y = Math.min(maxY, Math.max(padding, y));
  return { x: Math.round(x), y: Math.round(y), placement: `${side}-${align}` };
}

export interface FloatingOptions {
  readonly placement: Placement;
  readonly offset?: number;
  readonly padding?: number;
}

/**
 * Keeps a `position: fixed` element beside its anchor while `active`: positions it before paint, then again on
 * window resize, scrolling anywhere (capture) and when its own size changes. The position is written through
 * CSSOM (`left`, `top`), which the app's `style-src 'self'` policy allows; transforms stay free for animation.
 */
export function useFloatingPosition(
  active: boolean, anchorRef: RefObject<HTMLElement | null>, floatingRef: RefObject<HTMLElement | null>, options: FloatingOptions,
): void {
  const { placement, offset, padding } = options;
  useLayoutEffect(() => {
    if (!active) return;
    const place = () => {
      const anchor = anchorRef.current;
      const floating = floatingRef.current;
      if (!anchor || !floating) return;
      const a = anchor.getBoundingClientRect();
      const f = floating.getBoundingClientRect();
      const next = computeFloatingPosition(
        { left: a.left, top: a.top, width: a.width, height: a.height }, { width: f.width, height: f.height },
        { width: window.innerWidth, height: window.innerHeight }, placement, { offset, padding },
      );
      floating.style.left = `${next.x}px`;
      floating.style.top = `${next.y}px`;
      floating.dataset.placement = next.placement;
    };
    place();
    let frame = 0;
    const schedule = () => {
      if (frame) return;
      frame = requestAnimationFrame(() => { frame = 0; place(); });
    };
    window.addEventListener('resize', schedule);
    window.addEventListener('scroll', schedule, true);
    const observer = typeof ResizeObserver === 'function' ? new ResizeObserver(schedule) : null;
    if (floatingRef.current) observer?.observe(floatingRef.current);
    return () => {
      window.removeEventListener('resize', schedule);
      window.removeEventListener('scroll', schedule, true);
      observer?.disconnect();
      if (frame) cancelAnimationFrame(frame);
    };
  }, [active, anchorRef, floatingRef, placement, offset, padding]);
}
