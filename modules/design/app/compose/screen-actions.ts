import type { ProjectContext } from '@hq/contracts';
import { providerId, type CanvasItemRef } from '../../canvas/src/contract.ts';
import { appendVersion, finishDraft, newFlow } from '../../flows/src/authoring.ts';
import { flowId, projectId, screenId, type FlowDocument, type ScreenId } from '../../flows/src/contract.ts';
import { canonicalize } from '../../flows/src/jcs.ts';
import type { FlowRepository } from '../../flows/src/repository.ts';
import type { ProjectContent, VersionRecord } from '../../projects/src/content.ts';
import { projectScreens } from './flow-authoring.ts';
import { bindFlowToProject, parseProjectVersionEntity, PROJECT_VERSIONS_PROVIDER_ID, projectVersionEntity } from './project-versions.ts';

export interface ScreenTarget {
  readonly project: ProjectContext;
  readonly content: ProjectContent;
  readonly version: VersionRecord;
  readonly title: string;
  /** Session-only choice at the time of focus. A null focus means Play was invoked on the full board. */
  readonly canvas?: { readonly focusedFlow: FlowDocument | null };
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

/** An explicit chip must still have one exact entry. Never replace that choice with another flow or Quick play. */
export function walkthroughs({ project, content, version, canvas }: ScreenTarget, flows: readonly FlowDocument[], draftId: string): readonly Walkthrough[] {
  if (project.id !== content.projectId || !version.capture.captureDigest) return [];
  const focused = canvas?.focusedFlow;
  const matches: Walkthrough[] = [];
  for (const flow of flows) {
    if (!flow.screens.some((step) => String(step.versionId) === version.id)) continue;
    const binding = bindFlowToProject(flow, content);
    const exact = binding.screens.filter((item) => item.versionId === version.id && item.binding === 'exact');
    if (exact[0] && (!canvas || exact.length === 1)) matches.push({ flow, entry: screenId(exact[0].screenId), saved: true });
  }
  if (focused) {
    const chosen = matches.find(({ flow }) => flow.id === focused.id);
    if (!chosen || (chosen.flow !== focused && canonicalize(chosen.flow) !== canonicalize(focused))) return [];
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

/** The board and the flow list can share a cached read, even after another window edits the flow. */
export async function isCanvasEntryCurrent(target: ScreenTarget, item: Walkthrough, repository: Pick<FlowRepository, 'load'>,
  readContent: (project: ProjectContext) => Promise<ProjectContent>): Promise<boolean> {
  if (item.flow.projectId !== target.project.id) return false;
  const [loaded, content] = await Promise.all([repository.load(item.flow.id), readContent(target.project)]);
  if (loaded.status !== 'ok' || loaded.flow.projectId !== target.project.id || canonicalize(loaded.flow) !== canonicalize(item.flow)) return false;
  const current = screenTarget(target.project, content, target.version.id);
  if (!current || current.version.viewId !== target.version.viewId || current.version.capture.captureDigest !== target.version.capture.captureDigest) return false;
  return bindFlowToProject(loaded.flow, content).screens.some(
    (step) => step.screenId === item.entry && step.versionId === target.version.id && step.binding === 'exact');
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
