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
import { createHandoffQueue } from './sources/handoff.ts';
import type { DiscoveryEnvironment } from './bridged-discovery.ts';
import { createBridgedWorkspace } from './bridged-workspace.ts';
import { autoRefreshedDiscovery } from './discovery-auto-refresh.ts';
import { createProjectContentEvents } from './content-events.ts';
import { createActiveProjectStore } from './active-project.ts';
import { createScreenLibrary } from './screen-library.ts';
import { createProjectPreviews } from './project-previews.ts';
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
  readonly createDiscovery?: () => Promise<DiscoveryEnvironment>;
}

export function createDesignWorkspace(documents: WorkspaceRecords | null, ports: DesignRuntimePorts = {}, options: DesignWorkspaceOptions = {}) {
  // One change feed per composition: every project-content writer notifies it, cached readers subscribe.
  const contentEvents = createProjectContentEvents();
  const closure = createClosureWorkspace(documents, ports.runsConnection, options.storageTag?.text ?? DEVICE_STORAGE_LABEL);
  const projectPreviews = documents && ports.preview && !options.storageTag
    ? createProjectPreviews(documents, ports.sources) : null;
  const activeProject = createActiveProjectStore();
  const interactive = createInteractiveWorkspace(documents, closure.requests, {
    ...ports,
    ...(projectPreviews ? { sources: projectPreviews } : {}),
    ...(ports.onSelectProject ? { onSelectProject: (project) => {
      activeProject.set({ id: project.id, name: project.label });
      ports.onSelectProject?.(project);
    } } : {}),
  }, contentEvents);
  const tasteQueue = createHandoffQueue();
  const screenLibrary = documents && ports.screenLibrary && !options.storageTag
    ? createScreenLibrary(ports.screenLibrary, documents, contentEvents) : null;
  if (documents === null) {
    const memory = fake.createFakeWorkspace(contentEvents);
    return { ...fake, ...memory, closure, interactive, contentEvents, activeProject, tasteQueue, screenLibrary, projectPreviews, retry: (_projectId: string): void => {}, readContent: freshContent(memory.contentFor), bridged: false as const, storageTag: fakeStorageTag };
  }
  const bridged = createBridgedWorkspace(documents, { contentEvents, ...(options.createDiscovery ? { createDiscovery: options.createDiscovery } : {}) });
  // Enrolled folders are re-read in the background; the example workspace above is never scheduled.
  const discoveryEnv = autoRefreshedDiscovery(bridged.discoveryEnv);
  // The repository holds no state of its own (storage and a clock), so this reads what the bridged workspace reads.
  const repository = new ProjectContentRepository(createProjectsStorage(documents), { now: () => new Date().toISOString() });
  const repositoryFor = async (_project: ProjectContext) => repository;
  // Compare gets the stored capture bytes (the bridged controller has no image port), so versions with provenance can be shown.
  const compareFor = createCaptureAwareCompareFor({ documents, contentEvents, repositoryFor });
  const tag = options.storageTag;
  if (tag === undefined) return { ...bridged, discoveryEnv, compareFor, closure, interactive, activeProject, tasteQueue, screenLibrary, projectPreviews, readContent: freshContent(bridged.contentFor) };
  const taggedContent = new WeakMap<ReturnType<typeof bridged.contentFor>, ReturnType<typeof bridged.contentFor>>();
  const contentFor: typeof bridged.contentFor = (project, read) => {
    const source = bridged.contentFor(project, read);
    let tagged = taggedContent.get(source);
    if (tagged === undefined) {
      tagged = source.then((value) => ({ ...value, tag }));
      taggedContent.set(source, tagged);
    }
    return tagged;
  };
  const canvasFor = createTaggedCanvasFor({ documents, contentEvents, tag, repositoryFor, componentsFor: bridged.componentsFor });
  return { ...bridged, storageTag: tag, contentFor, canvasFor, discoveryEnv, compareFor, closure, interactive, activeProject, tasteQueue, screenLibrary, projectPreviews, readContent: freshContent(contentFor) };
}
export type DesignWorkspace = ReturnType<typeof createDesignWorkspace>;
