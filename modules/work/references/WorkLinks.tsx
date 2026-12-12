import { LinkList, type LinkListProps, type ReferenceEntry } from '@hq/ui';
import { useContext } from 'react';
import { reviewReference, WorkReviewContext } from './review';

/** A Work card can carry both workspace links and a link to the active Design project. */
export function WorkLinks({ entries, projectId, ...actions }: LinkListProps) {
  const project = useContext(WorkReviewContext)?.project;
  const local: ReferenceEntry[] = [];
  const readOnly: ReferenceEntry[] = [];
  const reviews: ReferenceEntry[] = [];
  for (const entry of entries) {
    const { envelope, resolution } = entry;
    const planned = reviewReference(envelope);
    if (planned || (project && envelope.domain === 'design' && envelope.kind === 'request')) {
      // Neither the readback nor “Update snapshot” may reveal a private draft title.
      const current = project?.id === envelope.projectId && resolution?.targetProjectId === envelope.projectId
        && resolution.destination === 'requests/requests'
        && (resolution.status === 'available' || resolution.status === 'changed');
      const safe = resolution && { ...resolution, latestTitle: undefined };
      // The provider also reports “changed” for a difference in title alone.
      if (planned && current && safe && safe.latestRevision === envelope.sourceRevision) safe.status = 'available';
      (current ? reviews : readOnly).push({ ...entry, resolution: safe });
    } else if (envelope.projectId !== projectId || (resolution?.targetProjectId && resolution.targetProjectId !== projectId)
      || resolution?.status === 'moved') readOnly.push(entry);
    else local.push(entry);
  }
  return <>
    {(local.length > 0 || entries.length === 0) && <LinkList entries={local} projectId={projectId} {...actions} />}
    {reviews.length > 0 && project && <LinkList entries={reviews} projectId={project.id}
      now={actions.now} maxAgeMs={actions.maxAgeMs} onOpen={actions.onOpen} onUnlink={actions.onUnlink} />}
    {readOnly.length > 0 && <LinkList entries={readOnly} projectId={projectId} now={actions.now} maxAgeMs={actions.maxAgeMs} />}
  </>;
}
