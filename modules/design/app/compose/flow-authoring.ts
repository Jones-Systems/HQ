import { projectId, versionId, type FlowDocument, type Screen } from '../../flows/src/contract.ts';
import type { ScreenVersion } from '../../flows/src/authoring.ts';
import { canonicalize, jcsDigest } from '../../flows/src/jcs.ts';
import type { FlowRepository } from '../../flows/src/repository.ts';
import type { ProjectContent } from '../../projects/src/content.ts';
import { flowVersionLocation } from './capture-location.ts';
import { writeFlowRevision } from './flow-write.ts';

export interface ProjectScreen extends ScreenVersion {
  readonly label: string;
}

export function projectScreens(content: ProjectContent): readonly ProjectScreen[] {
  const views = new Map(content.views.map((view) => [view.id, view.title]));
  return content.versions.map((version) => {
    const title = views.get(version.viewId) ?? version.label;
    const { route, viewport, captureDigest } = version.capture;
    return {
      projectId: projectId(content.projectId), versionId: versionId(version.id), title,
      label: `${title} · v${version.ordinal} · ${version.label}`,
      route, viewport, ...(captureDigest ? { captureDigest } : {}),
    };
  });
}

export interface StoredFlow {
  readonly flow: FlowDocument;
  readonly revision: number;
}

export interface FlowUndo {
  readonly saved: StoredFlow;
  readonly restore: FlowDocument;
}

export interface FlowStore {
  readonly project: string;
  readonly repository: Pick<FlowRepository, 'load' | 'save'>;
  readonly readContent: () => Promise<ProjectContent>;
  readonly changed: () => void;
}

export type FlowSaveResult =
  | { readonly status: 'saved'; readonly undo: FlowUndo | null }
  | { readonly status: 'stale' | 'uncertain' | 'failed'; readonly reason: string };

/** A list entry may already be stale when Edit is pressed. Bind the exact revision before accepting changes. */
export async function openFlowEdit(store: FlowStore, displayed: FlowDocument): Promise<StoredFlow | null> {
  if (displayed.projectId !== store.project) return null;
  const loaded = await store.repository.load(displayed.id);
  return loaded.status === 'ok' && canonicalize(loaded.flow) === canonicalize(displayed) ? loaded : null;
}

function samePin(screen: Screen, version: ProjectScreen | undefined): boolean {
  return !!version && flowVersionLocation(screen) === version.route && screen.captureDigest === version.captureDigest
    && screen.viewport.w === version.viewport.w && screen.viewport.h === version.viewport.h && screen.viewport.dpr === version.viewport.dpr;
}

const stale = (undo: boolean): FlowSaveResult => ({
  status: 'stale',
  reason: undo ? 'This flow changed since you saved it. Nothing was undone.' : 'This flow changed elsewhere. Close the editor and review the saved flow before editing again.',
});
const uncertain: FlowSaveResult = {
  status: 'uncertain', reason: 'The save could not be confirmed. Reopen the flow to check what was saved before making more changes.',
};

/** Save, including Undo, always compares the original revision. The repository guards the race after the read. */
export async function saveFlowEdit(store: FlowStore, base: StoredFlow | null, next: FlowDocument, undo = false): Promise<FlowSaveResult> {
  if (next.projectId !== store.project || (base && (base.flow.id !== next.id || base.flow.projectId !== store.project))) {
    return { status: 'failed', reason: 'This flow belongs to a different project. Nothing was changed.' };
  }
  let attempted = false;
  try {
    if (base) {
      const current = await openFlowEdit(store, base.flow);
      if (current?.revision !== base.revision) {
        store.changed();
        return stale(undo);
      }
    }
    // Editing links on an older flow must leave even unavailable pins untouched. New steps need an exact project match.
    const original = new Map(base?.flow.screens.map((screen) => [screen.id, screen]));
    const added = next.screens.filter((screen) => {
      const before = original.get(screen.id);
      return !before || canonicalize(screen) !== canonicalize(before);
    });
    if (added.length) {
      const content = await store.readContent();
      const versions = new Map(projectScreens(content).map((version) => [version.versionId, version]));
      if (String(content.projectId) !== store.project || added.some((screen) => !samePin(screen, versions.get(screen.versionId)))) {
        store.changed();
        return { status: 'stale', reason: 'A selected version is no longer available as shown. Review the project versions before saving.' };
      }
    }
    const digest = await jcsDigest(next);
    attempted = true;
    const outcome = await writeFlowRevision(store.repository, next, base?.revision ?? null, digest);
    store.changed();
    switch (outcome.status) {
      case 'saved':
        return { status: 'saved', undo: base && !undo ? { saved: { flow: next, revision: base.revision + 1 }, restore: base.flow } : null };
      case 'conflict': return stale(undo);
      case 'uncertain': return uncertain;
      case 'failed': return { status: 'failed', reason: 'Storage refused this change. Check that this workspace is writable.' };
    }
  } catch {
    return attempted ? uncertain : { status: 'failed', reason: 'Couldn’t check the saved flow or its versions. No changes were sent.' };
  }
}
