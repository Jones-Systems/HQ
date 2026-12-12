import type { CaptureRecord } from '@hq/contracts/preview';
import { addVersion, addView, linkSource } from '../../projects/src/content.ts';
import type { ClockPort, ProjectRecord } from '../../projects/src/contract.ts';
import { projectId, sourceProjectId, versionId, viewId } from '../../projects/src/ids.ts';
import { ProjectContentRepository, ReadOnlyContentError } from '../../projects/src/repository.ts';
import { createProjectsStorage, type WorkspaceDocuments, type WorkspaceRecords } from '../storage/index.ts';
import { authoringDigest, sameCanonical } from './canonical.ts';
import { designFailure, DesignOperationError, toDesignOperationError, type DesignFailureContext } from './errors.ts';
import { catalogProject, type InteractiveCatalogItem } from './runtime-ports.ts';
import { liveCaptureThumbnail, projectRegistry, registerProject } from './screen-versions.ts';

/** Operation names are part of the backend contract (BACKEND-CONTRACT.md). */
export const CAPTURE_ACCEPT: DesignFailureContext = { section: 'captures', operation: 'captures.accept', action: 'save the capture', write: true };

/** Both Projects writers use compare-and-swap. Reconcile a lost reply at the write boundary,
 * where the exact key, prior revision and entire intended document are still known. */
function captureDocuments(records: WorkspaceRecords): WorkspaceDocuments {
  return {
    kind: records.kind, namespace: records.namespace,
    listDocuments: prefix => records.listDocuments(prefix),
    getDocument: key => records.getDocument(key),
    async putDocument(key, value, options) {
      const next = (options?.expectedRevision ?? 0) + 1;
      const matches = (stored: Awaited<ReturnType<WorkspaceDocuments['putDocument']>>) =>
        stored.key === key && stored.namespace === records.namespace && stored.revision === next && sameCanonical(stored.value, value);
      try {
        const receipt = await records.putDocument(key, value, options);
        if (matches(receipt)) return receipt;
      } catch (error) {
        const failure = toDesignOperationError(error, CAPTURE_ACCEPT);
        // Surface even a registry conflict to the caller instead of retrying creation with a new base.
        if (failure.outcome !== 'unknown-effect') throw failure;
      }
      const stored = await records.getDocument(key).catch(() => null);
      if (stored && matches(stored)) return stored;
      throw new DesignOperationError(designFailure('unknown', CAPTURE_ACCEPT, {
        description: 'Reopen Projects and check the saved project and its versions before capturing again.',
      }));
    },
  };
}

/** Only an explicit capture can create the source's own project. A paired project must already exist. */
export async function persistCapture(records: WorkspaceRecords, clock: ClockPort, selected: InteractiveCatalogItem, capture: CaptureRecord) {
  const documents = captureDocuments(records);
  const target = catalogProject(selected);
  const id = projectId(target.id);
  const project = selected.project
    ? (await projectRegistry(documents).list()).find(record => record.id === id)
    : await registerProject(documents, id, target.name);
  if (!project) throw new DesignOperationError(designFailure('stale', CAPTURE_ACCEPT, {
    reason: 'project-binding', description: 'The linked project is missing. Refresh sources and choose a saved project.',
  }));

  // The registry is durable before any immutable version. A later refusal can leave an empty, discoverable project.
  const repository = new ProjectContentRepository(createProjectsStorage(documents), clock);
  try {
    return await saveVersion(records, repository, project, selected.entry, capture);
  } catch (error) {
    const failure = toDesignOperationError(error, CAPTURE_ACCEPT);
    if (failure.outcome === 'unknown-effect' || failure.kind === 'conflict') throw failure;
    throw new DesignOperationError({ ...failure.toJSON(),
      description: 'The project is saved, but this capture was not added. Open Projects to check its versions.',
    }, error);
  }
}

async function saveVersion(records: WorkspaceRecords, repository: ProjectContentRepository, project: ProjectRecord,
  entry: InteractiveCatalogItem['entry'], capture: CaptureRecord) {
  const { id } = project;
  const source = sourceProjectId(entry.sourceProjectId);
  const view = viewId(`interactive-${source}`);
  const loaded = await repository.load(id);
  if (loaded.status !== 'ok') throw new ReadOnlyContentError(id, loaded.status);
  const binding = { sourceProjectId: source, sourceRevision: entry.revision ?? null,
    route: capture.route, state: capture.state, viewport: capture.viewport, scroll: capture.scroll, captureDigest: capture.captureDigest };
  // Annotation documents are keyed by version alone. Scope new paired frames to their destination,
  // retaining earlier IDs already stored here so a repeated capture keeps its original marks.
  const originalId = versionId(`capture-${(await authoringDigest(binding)).slice(7)}`);
  const saved = id !== String(source) && !loaded.content.versions.some(version => version.id === originalId)
    ? versionId(`capture-${(await authoringDigest({ ...binding, projectId: id })).slice(7)}`) : originalId;
  const existing = loaded.content.versions.find(version => version.id === saved);
  if (existing) {
    const prior = existing.capture;
    if (existing.viewId !== view || prior.captureDigest !== capture.captureDigest || prior.route !== capture.route + capture.state
      || prior.sourceRevision !== entry.revision || !sameCanonical(prior.viewport, capture.viewport)
      || (prior.scroll && !sameCanonical(prior.scroll, capture.scroll))) {
      throw new DesignOperationError(designFailure('conflict', CAPTURE_ACCEPT, { reason: 'capture-mismatch' }));
    }
    return saved;
  }
  const thumbnail = await liveCaptureThumbnail(records, capture.captureDigest);
  await repository.update(id, (content, now) => {
    let next = linkSource(content, source, entry.revision ?? null, now);
    if (!next.views.some(item => item.id === view)) next = addView(next, { id: view, title: project.name, kind: 'prototype' }, now);
    return addVersion(next, { id: saved, viewId: view, label: `Live capture ${capture.route}`.slice(0, 300),
      origin: 'owner-created', capture: { route: capture.route + capture.state, viewport: capture.viewport, captureDigest: capture.captureDigest,
        contentSize: capture.contentSize, scroll: capture.scroll, capturedAt: capture.capturedAt,
        ...(entry.revision ? { sourceRevision: entry.revision } : {}) },
      ...(thumbnail ? { thumbnail } : {}) }, now);
  }, { revision: loaded.revision });
  return saved;
}
