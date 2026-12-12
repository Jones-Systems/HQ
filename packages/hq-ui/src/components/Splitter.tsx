import { useEffect, useLayoutEffect, useRef, type PointerEvent, type RefObject } from 'react';
import { animateElement } from '../motion/motion';

export interface SplitterProps {
  label: string;
  value: number;
  min: number;
  max: number;
  onResize: (value: number) => void;
  onToggle?: () => void;
  side?: 'start' | 'end';
  /**
   * The panel this separator sizes, when it is laid out by `width`. A jump of 64px or more that did not come from a
   * drag or an arrow step (toggle, Home, End, a programmatic restore) then glides: the layout changes once and the
   * panel's width is animated from the old value to the new one with the `slower` duration and the soft spring, then
   * returns to its real width. Drags and small steps follow the pointer or key at once. Nothing animates under
   * reduced motion. Leave it out for panels that must never animate their box, such as the one that contains the
   * Design live preview.
   */
  panelRef?: RefObject<HTMLElement | null>;
}

/** Smallest change, in CSS pixels, that counts as a collapse or restore rather than a resize step. */
const GLIDE_MIN_DELTA = 64;

/** Sizes are CSS pixels. A start-side panel grows rightward; an end-side panel grows leftward. */
export function Splitter({ label, value, min, max, onResize, onToggle, side = 'start', panelRef }: SplitterProps) {
  const drag = useRef<{ id: number; x: number; value: number; element: HTMLDivElement } | null>(null);
  const previous = useRef(value);
  const glide = useRef<Animation | null>(null);
  const cancelGlide = () => { glide.current?.cancel(); glide.current = null; };
  const direction = side === 'start' ? 1 : -1;
  const resize = (next: number) => onResize(Math.min(max, Math.max(min, next)));
  const release = () => {
    const active = drag.current;
    drag.current = null;
    if (active?.element.hasPointerCapture?.(active.id)) active.element.releasePointerCapture(active.id);
  };
  useEffect(() => release, []);
  useLayoutEffect(() => {
    const before = previous.current;
    previous.current = value;
    const panel = panelRef?.current;
    if (!panel || drag.current || Math.abs(value - before) < GLIDE_MIN_DELTA) return;
    glide.current = animateElement(
      panel,
      [{ width: `${before}px`, overflow: 'clip' }, { width: `${value}px`, overflow: 'clip' }],
      { duration: 'slower', easing: 'spring-soft' },
    );
    return cancelGlide;
  }, [value, panelRef]);
  const start = (event: PointerEvent<HTMLDivElement>) => {
    if (event.button !== 0 || drag.current) return;
    cancelGlide();
    event.preventDefault();
    event.currentTarget.focus();
    event.currentTarget.setPointerCapture(event.pointerId);
    drag.current = { id: event.pointerId, x: event.clientX, value, element: event.currentTarget };
  };
  return <div className="hq-splitter" role="separator" tabIndex={0} aria-label={label}
    aria-orientation="vertical" aria-valuemin={min} aria-valuemax={max} aria-valuenow={value}
    aria-valuetext={`${value} pixels`} title={`${label} · drag or use arrow keys${onToggle ? ' · double-click to toggle' : ''}`}
    data-collapsed={value <= min ? 'true' : undefined}
    onPointerDown={start} onPointerMove={event => {
      const active = drag.current;
      if (active?.id === event.pointerId) resize(active.value + (event.clientX - active.x) * direction);
    }} onPointerUp={event => { if (drag.current?.id === event.pointerId) release(); }}
    onPointerCancel={event => { if (drag.current?.id === event.pointerId) release(); }}
    onLostPointerCapture={() => { drag.current = null; }} onDoubleClick={onToggle}
    onKeyDown={event => {
      const step = event.shiftKey ? 32 : 8;
      if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
        cancelGlide();
        resize(value + (event.key === 'ArrowLeft' ? -step : step) * direction);
      }
      else if (event.key === 'Home') resize(min);
      else if (event.key === 'End') resize(max);
      else if (event.key === 'Enter' && onToggle) onToggle();
      else return;
      event.preventDefault();
    }} />;
}
