/**
 * The Canvas environment for a workspace whose records are not "saved on this device" (the session-only sample).
 *
 * The durable composition tags every provider with the device-storage label. That label is true for the owner's
 * records and false for the sample, so the sample builds the same environment with its own tag. Everything else is the
 * bridged one: same providers, same storage, same failure rule and the same refresh when project content changes.
 */
import type { ProjectContext } from '@hq/contracts';
import type { WorkspaceRecords } from '../storage/index.ts';
import { createCanvasStorage, createFlowsStorage } from '../storage/index.ts';
import { canvasId } from '../../canvas/src/contract.ts';
import { createProviderRegistry } from '../../canvas/src/providers.ts';
import { createComponentsCanvasProvider } from '../../components/src/review/canvas-provider.ts';
import { brandId } from '../../components/src/model/ids.ts';
import { webCryptoDigest } from '../../components/src/model/jcs.ts';
import type { ComponentLibrary } from '../../components/src/workspace/library.ts';
import { createFlowCanvasProvider } from '../../flows/src/canvas.ts';
import { projectId as flowProjectId } from '../../flows/src/contract.ts';
import { createFlowRepository } from '../../flows/src/repository.ts';
import type { ProjectContentRepository } from '../../projects/src/repository.ts';
import { createCanvasProviderAdapter } from './canvas-adapter.ts';
import type { ProjectContentEvents } from './content-events.ts';
import { canvasProjectIdFor, shellProjectIdFor } from './fake-workspace.ts';
import type { EvidenceTag } from './labels.ts';
import { createProjectVersionsProvider } from './project-versions.ts';
import { perProjectRevision } from './revision-cache.ts';

export interface TaggedCanvasDeps {
  readonly documents: WorkspaceRecords;
  readonly contentEvents: ProjectContentEvents;
  readonly tag: EvidenceTag;
  readonly repositoryFor: (project: ProjectContext) => Promise<ProjectContentRepository>;
  readonly componentsFor: (project: ProjectContext) => Promise<ComponentLibrary>;
}

export function createTaggedCanvasFor({ documents, contentEvents, tag, repositoryFor, componentsFor }: TaggedCanvasDeps) {
  const flowRepository = createFlowRepository(createFlowsStorage(documents));
  return perProjectRevision(contentEvents, async (project) => {
    const cid = canvasProjectIdFor(project.id);
    if (cid === null) return null;
    const library = await componentsFor(project);
    const versions = createProjectVersionsProvider({ repository: await repositoryFor(project), storageTag: tag, toContentProject: shellProjectIdFor });
    const components = createCanvasProviderAdapter({ source: createComponentsCanvasProvider({ library, digest: webCryptoDigest, designSystemId: null }),
      label: 'Components', tag, toSourceProject: (id) => brandId('ProjectId', shellProjectIdFor(id)) });
    const flows = createCanvasProviderAdapter({ source: createFlowCanvasProvider(flowRepository), label: 'Flows', tag,
      toSourceProject: (id) => flowProjectId(shellProjectIdFor(id)) });
    const sourceErrors: string[] = [];
    const startedAt = contentEvents.revision(project.id);
    try { await versions.refresh(cid); } catch { sourceErrors.push('Project views unavailable'); }
    for (const adapter of [components, flows]) {
      const report = await adapter.refresh(cid);
      sourceErrors.push(...report.errors.map((error) => `${adapter.label}: ${error}`));
    }
    const registry = createProviderRegistry();
    for (const provider of [versions, components, flows]) registry.register(provider);
    const environment = { projectId: cid, canvasId: canvasId(`${cid}-canvas`), storage: createCanvasStorage(documents), registry,
      ids: { next: (kind: string) => `${kind}-${globalThis.crypto.randomUUID()}` }, adapters: [components, flows], sourceErrors };
    const refreshVersions = () => { void versions.refresh(cid).catch(() => undefined); };
    const changedDuringBuild = contentEvents.revision(project.id) !== startedAt;
    contentEvents.subscribe(project.id, refreshVersions);
    if (changedDuringBuild) refreshVersions();
    return environment;
  }, { onChange: 'keep' });
}
