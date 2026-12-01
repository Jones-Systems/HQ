import { animateElement, prefersReducedMotion } from '@hq/ui';

// Motion for the Social calendar's view switch and date navigation (overhaul layer D, motion). It is decoration only:
// transform and opacity, the shared `--hq-motion-distance-lg` travel and `slow`/`enter` tokens, and nothing at all
// under reduced motion (animateElement returns null and makes no animation call). It never delays a write or a focus move.

const DAY_MS = 86_400_000;

/** A place on the calendar's own axis: a month number in Month and Agenda, a day number in Week and Day. */
export function calendarPosition(monthly: boolean, month: string, anchor: string): number {
  if (monthly) return Number(month.slice(0, 4)) * 12 + Number(month.slice(5, 7));
  return Math.floor(Date.parse(`${anchor}T00:00:00Z`) / DAY_MS);
}

/**
 * Slides the calendar's content in from the direction of travel: positive when the new content is later or deeper
 * (it arrives from the end side), negative when it is earlier. Zero is a plain fade.
 */
export function slideIn(element: Element | null | undefined, direction: number): Animation | null {
  if (!element || prefersReducedMotion()) return null;
  const token = parseFloat(getComputedStyle(element).getPropertyValue('--hq-motion-distance-lg'));
  const travel = Number.isFinite(token) && token > 0 ? token : 16;
  return animateElement(element, [
    { transform: `translateX(${Math.sign(direction) * travel}px)`, opacity: 0 },
    { transform: 'translateX(0)', opacity: 1 },
  ], { duration: 'slow', easing: 'enter' });
}
