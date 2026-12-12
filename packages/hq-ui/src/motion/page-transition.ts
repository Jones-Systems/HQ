import { flushSync } from 'react-dom';
import { animateElement, prefersReducedMotion } from './motion';

/** Put this class on the element that holds the current page or view. */
export const PAGE_TRANSITION_CLASS = 'hq-page';

export type NavigationDirection = 'forward' | 'back' | 'lateral';

// A domain can wrap a route that the shell also treats as a section change.
let committingPage = false;

/**
 * Commit before looking up the newly rendered page. A document view transition would place snapshots over the rail and
 * workspace, intercepting input or showing the old controls over new hit targets. Only the live page background
 * changes here. Controls, focus rings, captured pixels and native preview geometry stay in their final positions.
 */
export function navigateWithTransition(update: () => void, direction: NavigationDirection = 'lateral'): void {
  if (committingPage || typeof document === 'undefined' || prefersReducedMotion()) { update(); return; }
  committingPage = true;
  try {
    flushSync(update);
  } finally {
    committingPage = false;
  }
  const page = document.querySelector(`.${PAGE_TRANSITION_CLASS}:not([hidden])`);
  if (page) animateElement(page, [{ backgroundColor: 'var(--hq-accent-soft)' }, {}], {
    duration: direction === 'back' ? 'fast' : 'base', easing: 'enter',
  });
}
