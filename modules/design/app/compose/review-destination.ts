import type { JonesReviewTarget } from '@hq/contracts/jones-code';
import type { Destination } from '../../requests/src/contract.ts';
import { brandId } from '../../requests/src/validate.ts';

export interface ReviewFlags { readonly external: boolean; readonly destructive: boolean }

const reviewId = /^review-v1:(destination:[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}):(dispatcher|thread):[0-9a-f]{64}:([01])([01])$/;

/** The renderer can look up the saved destination. Only main can verify the
 * sealed identity, including the current Dispatcher slot, before sending. */
export function reviewRoute(id: string) {
  const match = reviewId.exec(id);
  if (!match || match[0] !== id || (match[3] === '1' && match[2] !== 'dispatcher')) return null;
  return { locator: match[1]!, dispatcher: match[2] === 'dispatcher', external: match[3] === '1', destructive: match[4] === '1' };
}

export function reviewedDestination(target: JonesReviewTarget, flags: ReviewFlags): Extract<Destination, { kind: 'existing-thread' }> | null {
  if (!target.delivery || (target.kind === 'dispatcher' && target.slotStatus !== 'ready')) return null;
  const id = target.delivery.prefix + Number(flags.external) + Number(flags.destructive);
  const route = reviewRoute(id);
  if (!route || route.dispatcher !== (target.kind === 'dispatcher')) return null;
  const label = [route.dispatcher ? 'Dispatcher' : 'Thread', target.title, target.projectLabel, target.environmentLabel].join(' · ');
  // Never truncate a similar-looking destination into an ambiguous name.
  if (label.length > 160 || /[\p{Cc}\p{Cs}\p{Bidi_Control}\u2028\u2029]/u.test(label)) return null;
  return { kind: 'existing-thread', destinationId: brandId(id), label };
}
