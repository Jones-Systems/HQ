/** Each workspace owns its section caches. Null preserves the labelled in-memory composition. */
import type { ProjectContext } from '@hq/contracts';
import { FAKE_TAG as fakeStorageTag, type EvidenceTag } from './labels.ts';
import type { WorkspaceRecords } from '../storage/index.ts';
import type { ProjectContent } from '../../projects/src/content.ts';
import { ProjectContentRepository } from '../../projects/src/repository.ts';
import { createClosureWorkspace } from './closure-workspace.ts';
import type { DesignRuntimePorts } from './runtime-ports.ts';
import { createInteractiveWorkspace } from './interactive-workspace.ts';
import * as fake from './fake-workspace.ts';
import { createBridgedWorkspace } from './bridged-workspace.ts';
import { autoRefreshedDiscovery } from './discovery-auto-refresh.ts';
import { createProjectContentEvents } from './content-events.ts';
import { createActiveProjectStore } from './active-project.ts';
import { createCaptureAwareCompareFor } from './compare-workspace.ts';
import { createTaggedCanvasFor } from './tagged-canvas.ts';
import { createProjectsStorage, DEVICE_STORAGE_LABEL } from '../storage/index.ts';
export * from './fake-workspace.ts';

type ContentFor = (project: ProjectContext) => Promise<{ readonly repository: ProjectContentRepository; readonly content: ProjectContent }>;

/**
 * Project content as stored now. `contentFor` keeps the content it first loaded for the section caches;
 * views that list versions read again on mount so versions added in Projects appear without a reload.
 */
function freshContent(contentFor: ContentFor) {
  return async (project: ProjectContext): Promise<ProjectContent> => {
    const env = await contentFor(project);
    const loaded = await env.repository.load(env.content.projectId);
    if (loaded.status !== 'ok') throw new Error(`Project content unavailable: ${loaded.status}`);
    return loaded.content;
  };
}

export interface DesignWorkspaceOptions {
  /**
   * Replaces the "saved on this device" tag of a bridged workspace. Only the session-only sample sets it, so that its
   * records are never labelled as the owner's saved ones.
   */
  readonly storageTag?: EvidenceTag;
}

export function createDesignWorkspace(documents: WorkspaceRecords | null, ports: DesignRuntimePorts = {}, options: DesignWorkspaceOptions = {}) {
  // One change feed per composition: every project-content writer notifies it, cached readers subscribe.
  const contentEvents = createProjectContentEvents();
  const closure = createClosureWorkspace(documents, ports.runsConnection, options.storageTag?.text ?? DEVICE_STORAGE_LABEL);
  const interactive = createInteractiveWorkspace(documents, closure.requests, ports, contentEvents);
  const activeProject = createActiveProjectStore();
  if (documents === null) {
    const memory = fake.createFakeWorkspace(contentEvents);
    return { ...fake, ...memory, closure, interactive, contentEvents, activeProject, retry: (_projectId: string): void => {}, readContent: freshContent(memory.contentFor), bridged: false as const, storageTag: fakeStorageTag };
  }
  const bridged = createBridgedWorkspace(documents, { contentEvents });
  // Enrolled folders are re-read in the background; the example workspace above is never scheduled.
  const discoveryEnv = autoRefreshedDiscovery(bridged.discoveryEnv);
  // The repository holds no state of its own (storage and a clock), so this reads what the bridged workspace reads.
  const repository = new ProjectContentRepository(createProjectsStorage(documents), { now: () => new Date().toISOString() });
  const repositoryFor = async (_project: ProjectContext) => repository;
  // Compare gets the stored capture bytes (the bridged controller has no image port), so versions with provenance can be shown.
  const compareFor = createCaptureAwareCompareFor({ documents, contentEvents, repositoryFor });
  const tag = options.storageTag;
  if (tag === undefined) return { ...bridged, discoveryEnv, compareFor, closure, interactive, activeProject, readContent: freshContent(bridged.contentFor) };
  const contentFor: typeof bridged.contentFor = async (project, read) => ({ ...(await bridged.contentFor(project, read)), tag });
  const canvasFor = createTaggedCanvasFor({ documents, contentEvents, tag, repositoryFor, componentsFor: bridged.componentsFor });
  return { ...bridged, storageTag: tag, contentFor, canvasFor, discoveryEnv, compareFor, closure, interactive, activeProject, readContent: freshContent(contentFor) };
}
export type DesignWorkspace = ReturnType<typeof createDesignWorkspace>;
