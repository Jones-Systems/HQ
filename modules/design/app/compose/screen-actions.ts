import type { ProjectContext } from '@hq/contracts';
import { providerId, type CanvasItemRef } from '../../canvas/src/contract.ts';
import { appendVersion, finishDraft, newFlow } from '../../flows/src/authoring.ts';
import { flowId, projectId, screenId, type FlowDocument, type ScreenId } from '../../flows/src/contract.ts';
import type { ProjectContent, VersionRecord } from '../../projects/src/content.ts';
import { projectScreens } from './flow-authoring.ts';
import { bindFlowToProject, parseProjectVersionEntity, PROJECT_VERSIONS_PROVIDER_ID, projectVersionEntity } from './project-versions.ts';

export interface ScreenTarget {
  readonly project: ProjectContext;
  readonly content: ProjectContent;
  readonly version: VersionRecord;
  readonly title: string;
}

/** The caller pins a version, so an incoming refresh cannot silently move a review to newer pixels. */
export function screenTarget(project: ProjectContext, content: ProjectContent, id: string, ref?: CanvasItemRef): ScreenTarget | null {
  if (project.id !== content.projectId) return null;
  const version = content.versions.find((item) => item.id === id);
  if (!version) return null;
  if (ref) {
    const owner = parseProjectVersionEntity(ref.entityId);
    if (ref.providerId !== PROJECT_VERSIONS_PROVIDER_ID || ref.revision !== id
      || owner?.project !== project.id || owner.view !== version.viewId) return null;
  }
  const view = content.views.find((item) => item.id === version.viewId);
  return view ? { project, content, version, title: `${view.title} · v${version.ordinal}` } : null;
}

export interface Walkthrough {
  readonly flow: FlowDocument;
  readonly entry: ScreenId;
  readonly saved: boolean;
}

/** Prefer a saved route that actually contains this version. Otherwise use the visible project order. */
export function walkthroughs({ content, version }: ScreenTarget, flows: readonly FlowDocument[], draftId: string): readonly Walkthrough[] {
  if (!version.capture.captureDigest) return [];
  const matches: Walkthrough[] = [];
  for (const flow of flows) {
    if (!flow.screens.some((step) => String(step.versionId) === version.id)) continue;
    const binding = bindFlowToProject(flow, content);
    const exact = binding.screens.find((item) => item.versionId === version.id && item.binding === 'exact');
    if (exact) matches.push({ flow, entry: screenId(exact.screenId), saved: true });
  }
  if (matches.length) return matches;

  const versions = new Map(projectScreens(content).map((item) => [String(item.versionId), item]));
  const latest = new Map<string, VersionRecord>();
  for (const candidate of content.versions) {
    if (candidate.capture.captureDigest && (latest.get(candidate.viewId)?.ordinal ?? 0) < candidate.ordinal) latest.set(candidate.viewId, candidate);
  }
  latest.set(version.viewId, version);
  let draft = newFlow(projectId(content.projectId), flowId(draftId));
  let entry: ScreenId | null = null;
  for (const view of content.views) {
    const chosen = latest.get(view.id);
    const item = chosen && versions.get(chosen.id);
    if (!item) continue;
    const id = screenId(`step-${draft.screens.length + 1}`);
    const next = appendVersion(draft, item, id);
    if (next !== draft && item.versionId.toString() === version.id) entry = id;
    draft = next;
  }
  if (!entry) return [];
  const result = finishDraft({ ...draft, title: 'Project walkthrough' }, null);
  return result.ok ? [{ flow: result.flow, entry, saved: false }] : [];
}

export interface PlacementRequest {
  readonly ref: CanvasItemRef;
  claim(): boolean;
}

const placements = new WeakMap<object, { project: string; request: PlacementRequest }>();

/** Navigation state never contains a write command. A placement only lives until this transition finishes. */
export function requestPlacement(workspace: object, { project, version }: ScreenTarget) {
  const ref = { providerId: providerId(PROJECT_VERSIONS_PROVIDER_ID),
    entityId: projectVersionEntity(project.id, version.viewId), revision: version.id };
  const expires = performance.now() + 15_000;
  const request: PlacementRequest = { ref, claim() {
    if (placements.get(workspace)?.request !== request) return false;
    placements.delete(workspace);
    return performance.now() < expires;
  } };
  placements.set(workspace, { project: project.id, request });
}

export function pendingPlacement(workspace: object, project: string): PlacementRequest | undefined {
  const pending = placements.get(workspace);
  return pending?.project === project ? pending.request : undefined;
}

export function cancelPlacement(workspace: object) {
  placements.delete(workspace);
}
