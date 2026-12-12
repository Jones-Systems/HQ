import type { ReferenceEnvelope } from '@hq/contracts';
import { REFERENCE_MAX_AGE_MS } from '@hq/ui';
import { HQ_REFERENCES_FEATURE, type Item, type NewItemFields, type WorkState, type WorkStore } from '../core';
import { reviewReference, type WorkReviewPort } from '../references/review';

export interface ReviewCapture {
  readonly host: WorkReviewPort;
  readonly target: ReferenceEnvelope;
  readonly example: boolean;
  openItem(id: string): void;
}

function linked(item: Pick<NewItemFields, 'references'>, target: ReferenceEnvelope) {
  return item.references?.some(ref => ref.kind === 'hq' && ref.target.domain === 'design' && ref.target.kind === 'request'
    && ref.target.projectId === target.projectId && ref.target.entityId === target.entityId);
}

export function reviewAvailability({ host, target, example }: ReviewCapture, state: WorkState): {
  reason?: string; matches?: Item[];
} {
  if (example) return { reason: 'Connect a Planner in Settings to plan a review. Example cards stay separate.' };
  if (!reviewReference(target) || host.project.id !== target.projectId) return { reason: 'Reopen the request in its Design project.' };
  if (state.load === 'idle' || state.load === 'loading') return { reason: 'Checking Work for linked cards…' };
  if (!state.confirmed || state.connection.status !== 'online') return { reason: 'Reconnect to Planner to check for a linked card.' };
  const matches = state.confirmed.items.filter(item => linked(item, target));
  if (matches.length) return { matches };
  if (!state.confirmed.features.includes(HQ_REFERENCES_FEATURE)) return { reason: 'This Planner cannot save HQ links.' };
  const attempts = [...state.pending, ...state.unconfirmed, ...state.queued];
  if (state.held || attempts.some(({ write }) => write.op === 'create' && linked(write.fields, target))) {
    return { reason: 'A save is pending or unconfirmed. Check the change in Work before planning again.' };
  }
  return {};
}

/** Recheck both owners after confirmation. Never use a title match or the projected list as proof of a save. */
export async function checkReview(review: ReviewCapture, store: WorkStore, now: () => Date = () => new Date()) {
  const { host, target } = review;
  const [read, snapshot] = await Promise.all([host.resolve(target), host.snapshot()]);
  const age = now().getTime() - Date.parse(read.observedAt);
  if (!(age >= 0 && age <= REFERENCE_MAX_AGE_MS)
    || (read.status !== 'available' && read.status !== 'changed') || read.targetProjectId !== target.projectId
    || read.latestRevision !== target.sourceRevision || read.destination !== target.returnDestination.destination) {
    return 'The saved request changed or is unavailable. Reopen it in Design.';
  }
  const available = reviewAvailability(review, store.getState());
  if (available.reason) return available.reason;
  if (available.matches || snapshot.items.some(item => linked(item, target))) return 'A card already links to this request. Check Work.';
  if (!snapshot.features.includes(HQ_REFERENCES_FEATURE)) return 'This Planner cannot save HQ links.';
  return null;
}

export function confirmsReview(item: Item | undefined, target: ReferenceEnvelope): item is Item {
  return !!item && item.references.some(ref => ref.kind === 'hq' && ref.target.entityId === target.entityId
    && ref.target.projectId === target.projectId && ref.target.sourceRevision === target.sourceRevision && reviewReference(ref.target));
}
