/**
 * Compare's per-project controller with capture bytes connected.
 *
 * The durable composition's catalog lists versions, and `compare-catalog.ts` derives an honest static capture for the
 * ones that have provenance. Showing that capture needs the stored bytes, so this builds the same controller as the
 * bridged workspace with one addition: an image port that reads each capture's blob by digest and refuses bytes that
 * do not match it. Failure contexts, the project check and the change subscription are the bridged ones.
 */
import type { ProjectContext } from '@hq/contracts';
import type { WorkspaceRecords } from '../storage/index.ts';
import { createCompareStorage } from '../storage/index.ts';
import { createCompareController, loadComparison } from '../../compare/src/controller.ts';
import { comparisonId, projectId as compareProjectId } from '../../compare/src/ids.ts';
import { createComparison } from '../../compare/src/model.ts';
import { projectId } from '../../projects/src/ids.ts';
import type { ProjectContentRepository } from '../../projects/src/repository.ts';
import { createProjectCompareCatalog, createWorkspaceCaptureImages } from './compare-catalog.ts';
import type { ProjectContentEvents } from './content-events.ts';
import { designFailure, designOperation, DesignOperationError, type DesignFailureContext } from './errors.ts';
import { perProjectRevision } from './revision-cache.ts';

const COMPARE_LOAD: DesignFailureContext = { section: 'compare', operation: 'compare.load', action: 'open the comparison', write: false };

export interface CompareWorkspaceDeps {
  readonly documents: WorkspaceRecords;
  readonly contentEvents: Pick<ProjectContentEvents, 'revision' | 'subscribe'>;
  /** The repository the project's versions are read from (the one Projects writes to). */
  readonly repositoryFor: (project: ProjectContext) => Promise<ProjectContentRepository>;
}

export function createCaptureAwareCompareFor({ documents, contentEvents, repositoryFor }: CompareWorkspaceDeps) {
  const getBlob = documents.getBlob?.bind(documents) ?? null;
  const captures = createWorkspaceCaptureImages(getBlob === null ? null : (digest) => getBlob(digest));
  // The controller owns unsaved layout state, so it stays and re-reads its version lists when the project changes.
  return perProjectRevision(contentEvents, (project) => designOperation(async () => {
    const storage = createCompareStorage(documents);
    const id = comparisonId(`${project.id}-compare`);
    const loaded = await loadComparison(storage, id);
    if (loaded.status === 'unsupported-version') throw new DesignOperationError(designFailure('read-only', COMPARE_LOAD, { reason: 'unsupported-stored-schema' }));
    if (loaded.status === 'invalid') throw new DesignOperationError(designFailure('corrupt', COMPARE_LOAD, { reason: 'invalid-comparison' }));
    if (loaded.status === 'ok' && loaded.state.projectId !== project.id) {
      throw new DesignOperationError(designFailure('corrupt', COMPARE_LOAD, { reason: 'wrong-project',
        message: "Couldn't open the comparison: it belongs to another project", description: 'The saved layout names a different project. HQ did not use or change it.' }));
    }
    const controller = createCompareController(loaded.status === 'ok' ? loaded.state : createComparison(id, compareProjectId(project.id), []), {
      storage,
      catalog: createProjectCompareCatalog(await repositoryFor(project), projectId(project.id)),
      captures,
    });
    contentEvents.subscribe(project.id, () => { void controller.refreshVersions().catch(() => undefined); });
    return controller;
  }, COMPARE_LOAD), { onChange: 'keep' });
}
