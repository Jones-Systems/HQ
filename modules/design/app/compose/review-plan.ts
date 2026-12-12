import { parseReference, type ReferenceEnvelope, type ReferencePort } from '@hq/contracts';
import { REFERENCE_MAX_AGE_MS } from '@hq/ui';
import { createContext } from 'react';
import { digestOf } from '../../requests/src/jcs.ts';
import type { SessionState } from '../../requests/src/session.ts';

/** Supplied by the shell for the active, durable Design project. Opening capture is navigation only. */
export interface ReviewPlanPort {
  readonly projectId: string;
  readonly resolve: ReferencePort['resolve'];
  openCapture(target: ReferenceEnvelope): void;
  /** A resolved Work link or the original request on Back. Never persisted in the shell destination. */
  readonly incoming?: ReferenceEnvelope;
  acknowledge?(target: ReferenceEnvelope): void;
}

export const ReviewPlanContext = createContext<ReviewPlanPort | null>(null);

export function reviewPlanHold(state: SessionState, projectId: string): string | null {
  const draft = state.draft;
  if (!draft || state.unknown || state.readOnly !== null || state.recovered.length || state.busy !== null
    || state.save !== 'saved') return 'Save this request before planning a review.';
  if (!draft.title.trim()) return 'Name this request before planning a review.';
  if (draft.requestId !== state.requestId || !draft.sources.length || draft.sources.some(source => source.projectId !== projectId)) {
    return 'Open the project that owns this request to plan a review.';
  }
  return null;
}

/** A title can contain the text of a private annotation. Only the IDs and opaque saved revision cross into Work. */
export async function reviewTarget(state: SessionState, host: ReviewPlanPort): Promise<ReferenceEnvelope | null> {
  const draft = state.draft;
  if (!draft || reviewPlanHold(state, host.projectId)) return null;
  const target = parseReference({
    version: 1, domain: 'design', kind: 'request', entityId: state.requestId, projectId: host.projectId,
    title: 'Design request', returnDestination: { domain: 'design', destination: 'requests/requests' },
    sourceRevision: `request-draft:v1:${await digestOf([draft.draftId, draft.revision])}`,
  });
  if (!target) return null;
  const result = await host.resolve(target);
  const age = Date.now() - Date.parse(result.observedAt);
  // A neutral snapshot title can itself produce “changed”. Require an exact saved revision in either case.
  return age >= 0 && age <= REFERENCE_MAX_AGE_MS && (result.status === 'available' || result.status === 'changed')
    && result.targetProjectId === target.projectId
    && result.destination === target.returnDestination.destination && result.latestRevision === target.sourceRevision
    ? target : null;
}
