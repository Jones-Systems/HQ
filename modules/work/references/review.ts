import { parseReference, type ProjectContext, type ReferenceEnvelope, type ReferencePort } from '@hq/contracts';
import { createContext } from 'react';
import type { PlannerPort } from '../core';

/** The Design project is independent of Work's workspace-wide store. Neither identity replaces the other. */
export interface WorkReviewPort {
  readonly project: ProjectContext;
  readonly request?: ReferenceEnvelope;
  readonly resolve: ReferencePort['resolve'];
  readonly snapshot: PlannerPort['snapshot'];
  close(): void;
}

export const WorkReviewContext = createContext<WorkReviewPort | null>(null);

export function reviewReference(value: ReferenceEnvelope): ReferenceEnvelope | null {
  const target = parseReference(value);
  return target?.domain === 'design' && target.kind === 'request' && target.title === 'Design request'
    && target.returnDestination.domain === 'design' && target.returnDestination.destination === 'requests/requests'
    && target.workspaceId === undefined && /^request-draft:v1:sha256:[0-9a-f]{64}$/u.test(target.sourceRevision ?? '')
    ? target : null;
}
