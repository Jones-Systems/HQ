import { createElement, useCallback, useEffect, useLayoutEffect, useRef, useState, type HTMLAttributes, type ReactNode, type RefCallback } from 'react';
import { MOTION_DURATIONS, prefersReducedMotion } from './motion';

/**
 * Enter/exit choreographies defined in `motion.css`. Exit always runs faster than enter. `dialog`, `popover`,
 * `tooltip`, `sheet-end` and `sheet-start` are the overlay choreographies used by the kit's own overlays (they animate
 * the children of the presence element); the others animate the presence element itself.
 */
export const PRESENCE_MOTIONS = [
  'fade', 'rise', 'drop', 'scale', 'slide-end', 'slide-start', 'collapse', 'toast',
  'dialog', 'popover', 'tooltip', 'sheet-end', 'sheet-start',
] as const;
export type PresenceMotion = (typeof PRESENCE_MOTIONS)[number];
export type PresencePhase = 'enter' | 'exit';

export interface PresenceOptions {
  readonly motion?: PresenceMotion;
  /** Animate content that is already shown on first render. Default true; set false for restored views. */
  readonly initial?: boolean;
  /** Called once the element has finished exiting and is about to unmount. */
  readonly onExited?: () => void;
  /**
   * Wait for the CSS animations running anywhere inside the element (not just `animationend` on the element itself)
   * and unmount at once when there are none, for example when the exit has no animation or its duration is 0. The
   * kit's overlays use this so an exit never leaves an inert ghost behind. Default false: wait for `animationend`
   * on the element, with a timer fallback.
   */
  readonly exitWhenIdle?: boolean;
  /**
   * Keep the exit phase under reduced motion instead of unmounting at once. The exit CSS then decides what is left: an
   * opacity fade timed `max(var(--hq-duration-X), var(--hq-duration-fade-floor))` (90 ms under reduced motion), with
   * transform keyframes already collapsed to nothing by the distance and scale tokens. Default false: unmount at once.
   */
  readonly reducedFade?: boolean;
}

export interface PresenceState<T extends HTMLElement> {
  /** Render the element while this is true; it stays true until the exit animation ends. */
  readonly mounted: boolean;
  readonly phase: PresencePhase;
  readonly ref: RefCallback<T>;
  /** Spread onto the animated element: `data-hq-presence` and `data-hq-motion`. */
  readonly props: { readonly 'data-hq-presence': PresencePhase | 'idle'; readonly 'data-hq-motion': PresenceMotion };
}

/** Exit fallback in case `animationend` never fires (element hidden, animation removed). */
const EXIT_FALLBACK_MS = MOTION_DURATIONS.slow + 80;

/**
 * Running finite CSS or Web Animations with a duration, anywhere inside `node`. Loops (spinners, sheens) never end, so
 * they do not hold an exit open. Null when the engine cannot say.
 */
function runningAnimations(node: HTMLElement): Animation[] | null {
  if (typeof node.getAnimations !== 'function') return null;
  try {
    return node.getAnimations({ subtree: true }).filter((animation) => {
      const timing = animation.effect?.getComputedTiming?.();
      if (!timing) return true;
      const end = Number(timing.endTime);
      return end > 0 && Number.isFinite(end);
    });
  } catch {
    return null;
  }
}

/**
 * Keeps an element mounted while it animates out. `show` drives the phase; the element unmounts after its exit
 * animation, immediately under reduced motion. Works with any element that spreads `props` and takes `ref`.
 */
export function usePresence<T extends HTMLElement = HTMLElement>(show: boolean, options: PresenceOptions = {}): PresenceState<T> {
  const { motion = 'fade', initial = true, onExited, exitWhenIdle = false, reducedFade = false } = options;
  const [mounted, setMounted] = useState(show);
  const [phase, setPhase] = useState<PresencePhase>('enter');
  const [animateEnter, setAnimateEnter] = useState(show ? initial : true);
  const element = useRef<T | null>(null);
  const exited = useRef(onExited);
  exited.current = onExited;
  /** Set by the exit effect; the layout effect below calls it once the exit phase is in the DOM and nothing animates. */
  const settle = useRef<{ finish: () => void; node: T; observing: boolean } | null>(null);

  useEffect(() => {
    if (show) {
      setMounted(true);
      setPhase('enter');
      return;
    }
    if (!mounted) return;
    if ((prefersReducedMotion() && !reducedFade) || !element.current) {
      setMounted(false);
      setAnimateEnter(true);
      exited.current?.();
      return;
    }
    setPhase('exit');
    const node = element.current;
    let done = false;
    const finish = () => {
      if (done) return;
      done = true;
      setMounted(false);
      setAnimateEnter(true);
      exited.current?.();
    };
    settle.current = exitWhenIdle ? { finish, node, observing: false } : null;
    // Replacing the entrance can emit animationcancel as the exit begins. A tracked exit settles through
    // its own finished promise, and the fallback only accepts completion events or its timeout.
    const onEnd = (event: AnimationEvent) => {
      if (event.target === node && !settle.current?.observing && !event.animationName?.endsWith('-in')) finish();
    };
    node.addEventListener('animationend', onEnd);
    const timer = setTimeout(finish, EXIT_FALLBACK_MS);
    return () => {
      settle.current = null;
      node.removeEventListener('animationend', onEnd);
      clearTimeout(timer);
    };
  }, [show, mounted, exitWhenIdle, reducedFade]);

  // Runs once the exit phase is rendered, so the exit animations exist and can be read.
  useLayoutEffect(() => {
    const pending = settle.current;
    if (!exitWhenIdle || phase !== 'exit' || show || !pending) return;
    const animations = runningAnimations(pending.node);
    if (animations === null) return; // cannot tell: keep the animationend and timer path
    if (animations.length === 0) { pending.finish(); return; }
    pending.observing = true;
    let cancelled = false;
    void Promise.allSettled(animations.map((animation) => animation.finished)).then(() => { if (!cancelled) pending.finish(); });
    return () => { cancelled = true; };
  }, [exitWhenIdle, phase, show, mounted]);

  const ref = useCallback<RefCallback<T>>((node) => { element.current = node; }, []);
  const current: PresencePhase | 'idle' = phase === 'exit' ? 'exit' : animateEnter ? 'enter' : 'idle';
  return { mounted: mounted || show, phase, ref, props: { 'data-hq-presence': current, 'data-hq-motion': motion } };
}

export interface PresenceProps extends Omit<HTMLAttributes<HTMLElement>, 'children' | 'style'> {
  readonly show: boolean;
  readonly motion?: PresenceMotion;
  readonly initial?: boolean;
  readonly onExited?: () => void;
  readonly exitWhenIdle?: boolean;
  readonly reducedFade?: boolean;
  /** Wrapper element. Default `div`. */
  readonly as?: 'div' | 'section' | 'li' | 'span' | 'aside';
  readonly children?: ReactNode;
}

/** Mounts children with an enter animation and keeps them until their exit animation ends. */
export function Presence({ show, motion, initial, onExited, exitWhenIdle, reducedFade, as = 'div', children, ...rest }: PresenceProps) {
  const presence = usePresence<HTMLElement>(show, { motion, initial, onExited, exitWhenIdle, reducedFade });
  if (!presence.mounted) return null;
  return createElement(as, { ...rest, ...presence.props, ref: presence.ref }, children);
}
