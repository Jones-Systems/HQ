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
import { createEnrolledDiscovery, type DiscoveryEnvironment } from './bridged-discovery.ts';
import { createBridgedWorkspace } from './bridged-workspace.ts';
import { autoRefreshedDiscovery } from './discovery-auto-refresh.ts';
import { createProjectContentEvents } from './content-events.ts';
import { createActiveProjectStore } from './active-project.ts';
import { createScreenLibrary } from './screen-library.ts';
import { createProjectPreviews } from './project-previews.ts';
import { createCaptureAwareCompareFor } from './compare-workspace.ts';
import { withCanvasReferences } from './reference-canvas.ts';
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
  readonly resume?: import('./project-resume.ts').ProjectResume;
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
  const buildClosure = () => createClosureWorkspace(documents, ports.runsConnection, options.storageTag?.text ?? DEVICE_STORAGE_LABEL);
  const closure = buildClosure();
  const handoff = documents && !options.storageTag ? ports.handoff ?? null : null;
  const projectPreviews = documents && ports.preview && !options.storageTag
    ? createProjectPreviews(documents, ports.sources) : null;
  const resume = documents && (!options.storageTag || options.storageTag.status === 'workspace') ? options.resume : undefined;
  const activeProject = createActiveProjectStore();
  const interactive = createInteractiveWorkspace(documents, closure.requests, {
    ...ports,
    ...(projectPreviews ? { sources: projectPreviews } : {}),
    ...(ports.onSelectProject ? { onSelectProject: (project) => {
      activeProject.set({ id: project.id, name: project.label });
      ports.onSelectProject?.(project);
    } } : {}),
  }, contentEvents, resume?.prepareCapture);
  const tasteQueue = createHandoffQueue();
  const screenLibrary = documents && ports.screenLibrary && !options.storageTag
    ? createScreenLibrary(ports.screenLibrary, documents, contentEvents) : null;
  if (documents === null) {
    const memory = fake.createFakeWorkspace(contentEvents);
    return { ...fake, ...memory, resume: undefined, handoff, closure, interactive, contentEvents, activeProject, tasteQueue, screenLibrary, projectPreviews, retry: (_projectId: string): void => {}, readContent: freshContent(memory.contentFor), bridged: false as const, storageTag: fakeStorageTag };
  }
  const sources = ports.sources;
  const bridged = createBridgedWorkspace(documents, {
    contentEvents,
    ...(sources && !options.storageTag ? { createDiscovery: () => createEnrolledDiscovery(sources) } : {}),
    ...options,
    resume,
  });
  const canvasFor = withCanvasReferences(bridged.canvasFor, async () => {
    // The section memoizes its first open, including a rejected read. A Canvas retry needs a fresh reader
    // only in that case. Keep every healthy library, its write fences and the other section sessions.
    const open = closure.references;
    try { return await open(); } catch (error) {
      if (closure.references === open) closure.references = buildClosure().references;
      throw error;
    }
  }, bridged.storageTag);
  // Enrolled folders are re-read in the background; the example workspace above is never scheduled.
  const discoveryEnv = autoRefreshedDiscovery(bridged.discoveryEnv);
  // The repository holds no state of its own (storage and a clock), so this reads what the bridged workspace reads.
  const repository = new ProjectContentRepository(createProjectsStorage(documents), { now: () => new Date().toISOString() });
  const repositoryFor = async (_project: ProjectContext) => repository;
  // Compare gets the stored capture bytes (the bridged controller has no image port), so versions with provenance can be shown.
  const compareFor = createCaptureAwareCompareFor({ documents, contentEvents, repositoryFor });
  return { ...bridged, resume, canvasFor, discoveryEnv, compareFor, handoff, closure, interactive, activeProject, tasteQueue, screenLibrary, projectPreviews, readContent: freshContent(bridged.contentFor) };
}
export type DesignWorkspace = ReturnType<typeof createDesignWorkspace>;
