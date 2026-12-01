import {
  Children, cloneElement, useCallback, useEffect, useId, useLayoutEffect, useRef, useState,
  type FocusEvent, type KeyboardEvent, type PointerEvent, type ReactElement, type ReactNode, type Ref,
} from 'react';
import { MOTION_INVARIANTS } from '../motion/motion';
import { usePresence } from '../motion/Presence';
import { useFloatingPosition, type Placement } from './floating';
import { composeHandlers, mergeRefs } from './internal';
import { Portal } from './Portal';

/** A tooltip that closed this recently lets the next one open at once, so a sweep along a toolbar reads as one. */
const WARM_WINDOW_MS = 500;
/** Time the pointer has to cross from the trigger to the tooltip without it closing (hoverable, WCAG 1.4.13). */
const CLOSE_GRACE_MS = 100;

let lastClosedAt = Number.NEGATIVE_INFINITY;
const closers = new Set<() => void>();

interface TriggerProps {
  ref?: Ref<HTMLElement>;
  'aria-describedby'?: string;
  onPointerEnter?: (event: PointerEvent<HTMLElement>) => void;
  onPointerLeave?: (event: PointerEvent<HTMLElement>) => void;
  onPointerDown?: (event: PointerEvent<HTMLElement>) => void;
  onFocus?: (event: FocusEvent<HTMLElement>) => void;
  onBlur?: (event: FocusEvent<HTMLElement>) => void;
  onKeyDown?: (event: KeyboardEvent<HTMLElement>) => void;
}

export interface TooltipProps {
  /** Short, non-interactive text. It supplements the trigger's own name; it never replaces a label. */
  readonly content: ReactNode;
  /** One element that can take focus (a button, a link, an input). It receives the handlers and `aria-describedby`. */
  readonly children: ReactElement;
  readonly placement?: Placement;
  /** Hover intent in ms before opening. Default 400. Keyboard focus opens at once. */
  readonly delay?: number;
  readonly disabled?: boolean;
}

function focusVisible(element: Element): boolean {
  try { return element.matches(':focus-visible'); } catch { return true; }
}

/**
 * Descriptive tooltip in the Portal layer. It opens after hover intent (at once when another tooltip closed a moment
 * ago) and on keyboard focus, stays open while the pointer is over the trigger or the tooltip, and a press dismisses it. Escape dismisses it
 * only while the trigger has focus (the key handler is on the trigger). It sets `aria-describedby` on the trigger while open, uses `role="tooltip"`, scales in from
 * the trigger and stays mounted until its exit ends. Only one tooltip is open at a time.
 */
export function Tooltip({ content, children, placement = 'top', delay = MOTION_INVARIANTS.tooltipDelay, disabled }: TooltipProps) {
  const id = useId();
  const [shown, setOpen] = useState(false);
  const open = !disabled && shown;
  const anchor = useRef<HTMLElement | null>(null);
  const tip = useRef<HTMLDivElement | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const wanted = useRef({ hover: false, focus: false, tip: false, dismissed: false });
  const openRef = useRef(false);
  const presence = usePresence<HTMLDivElement>(open, { motion: 'tooltip', exitWhenIdle: true });
  const presenceRef = presence.ref;
  const setTip = useCallback((node: HTMLDivElement | null) => { tip.current = node; presenceRef(node); }, [presenceRef]);
  useFloatingPosition(presence.mounted, anchor, tip, { placement, offset: 6 });

  const close = useCallback(() => {
    clearTimeout(timer.current);
    if (!openRef.current) return;
    openRef.current = false;
    lastClosedAt = Date.now();
    setOpen(false);
  }, []);
  const show = useCallback(() => {
    clearTimeout(timer.current);
    if (openRef.current) return;
    for (const other of closers) other();
    openRef.current = true;
    setOpen(true);
  }, []);
  useEffect(() => {
    if (!open) return;
    closers.add(close);
    return () => { closers.delete(close); };
  }, [open, close]);
  useEffect(() => () => clearTimeout(timer.current), []);
  useLayoutEffect(() => {
    if (!disabled) return;
    wanted.current = { hover: false, focus: false, tip: false, dismissed: false };
    close();
  }, [disabled, close]);

  const isWanted = () => { const w = wanted.current; return (w.hover || w.focus || w.tip) && !w.dismissed; };
  const scheduleOpen = (ms: number) => {
    clearTimeout(timer.current);
    if (disabled || !isWanted()) return;
    if (ms <= 0) { show(); return; }
    timer.current = setTimeout(() => { if (isWanted()) show(); }, ms);
  };
  const scheduleClose = () => {
    clearTimeout(timer.current);
    timer.current = setTimeout(() => { if (!isWanted()) close(); }, CLOSE_GRACE_MS);
  };
  const dismiss = () => { wanted.current.dismissed = true; close(); };

  const child = Children.only(children) as ReactElement<TriggerProps>;
  const theirs = child.props;
  const trigger = cloneElement(child, {
    ref: mergeRefs(theirs.ref, anchor),
    'aria-describedby': open ? [theirs['aria-describedby'], id].filter(Boolean).join(' ') : theirs['aria-describedby'],
    onPointerEnter: composeHandlers(theirs.onPointerEnter, (event) => {
      if (event.pointerType === 'touch') return;
      wanted.current.hover = true;
      wanted.current.dismissed = false;
      scheduleOpen(Date.now() - lastClosedAt < WARM_WINDOW_MS ? 0 : delay);
    }),
    onPointerLeave: composeHandlers(theirs.onPointerLeave, () => { wanted.current.hover = false; wanted.current.dismissed = false; scheduleClose(); }),
    onPointerDown: composeHandlers(theirs.onPointerDown, dismiss),
    onFocus: composeHandlers(theirs.onFocus, (event) => {
      if (!focusVisible(event.currentTarget)) return;
      wanted.current.focus = true;
      wanted.current.dismissed = false;
      scheduleOpen(0);
    }),
    onBlur: composeHandlers(theirs.onBlur, () => { wanted.current.focus = false; wanted.current.dismissed = false; scheduleClose(); }),
    onKeyDown: composeHandlers(theirs.onKeyDown, (event) => {
      if (event.key === 'Escape' && openRef.current) { event.preventDefault(); dismiss(); }
    }),
  });

  return (
    <>
      {trigger}
      {presence.mounted && (
        <Portal>
          <div ref={setTip} {...presence.props} id={id} role="tooltip" className="hq-tooltip hq-floating" data-hq-overlay="tooltip"
            aria-hidden={!open || undefined}
            onPointerEnter={() => { wanted.current.tip = true; clearTimeout(timer.current); }}
            onPointerLeave={() => { wanted.current.tip = false; scheduleClose(); }}>
            {content}
          </div>
        </Portal>
      )}
    </>
  );
}
