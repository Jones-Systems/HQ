import { projectId, versionId, type FlowDocument, type Point, type Screen } from '../../flows/src/contract.ts';
import { versionProblem, type FlowDraft, type ScreenVersion } from '../../flows/src/authoring.ts';
import { canonicalize, jcsDigest } from '../../flows/src/jcs.ts';
import type { FlowRepository } from '../../flows/src/repository.ts';
import type { ProjectContent } from '../../projects/src/content.ts';
import { flowVersionLocation } from './capture-location.ts';
import { writeFlowRevision } from './flow-write.ts';

export interface ProjectScreen extends ScreenVersion {
  readonly label: string;
  readonly viewId?: string;
  readonly ordinal?: number;
  readonly versionLabel?: string;
  readonly scroll?: Point;
}

export function projectScreens(content: ProjectContent): readonly ProjectScreen[] {
  const views = new Map(content.views.map((view) => [view.id, view.title]));
  return content.versions.map((version) => {
    const title = views.get(version.viewId) ?? version.label;
    const { route, viewport, captureDigest, scroll } = version.capture;
    return {
      projectId: projectId(content.projectId), versionId: versionId(version.id), title,
      viewId: views.has(version.viewId) ? version.viewId : undefined, ordinal: version.ordinal, versionLabel: version.label,
      label: `${title} · v${version.ordinal} · ${version.label}`,
      route, viewport, ...(scroll ? { scroll } : {}), ...(captureDigest ? { captureDigest } : {}),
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

export function samePin(screen: Screen, version: ProjectScreen): boolean {
  return screen.versionId === version.versionId
    && flowVersionLocation(screen) === version.route && screen.captureDigest === version.captureDigest
    && screen.viewport.w === version.viewport.w && screen.viewport.h === version.viewport.h && screen.viewport.dpr === version.viewport.dpr;
}

type Replacement = { readonly ok: true; readonly screen: Screen } | { readonly ok: false; readonly reason: string };

/** A route and state can be a link destination. Only the version and its capture change. */
export function replacementFor(draft: FlowDraft, screen: Screen, current: ProjectScreen | undefined, version: ProjectScreen): Replacement {
  if (!current?.viewId || current.projectId !== draft.projectId || !current.captureDigest || !samePin(screen, current)) {
    return { ok: false, reason: 'This step no longer matches a saved capture in this project.' };
  }
  if (current.viewId !== version.viewId || current.route !== version.route) {
    return { ok: false, reason: 'Choose a version of the same view and route.' };
  }
  if (!version.captureDigest) return { ok: false, reason: 'This version has no saved capture.' };
  if ((current.scroll?.x ?? 0) !== (version.scroll?.x ?? 0) || (current.scroll?.y ?? 0) !== (version.scroll?.y ?? 0)) {
    return { ok: false, reason: 'Choose a version captured at the same scroll position.' };
  }
  const reason = versionProblem(draft, version, screen);
  if (reason) return { ok: false, reason };
  return { ok: true, screen: { ...screen, versionId: version.versionId, captureDigest: version.captureDigest } };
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
    // Unchanged pins may be unavailable. For replacements, recheck both ends against the fresh project.
    const original = new Map(base?.flow.screens.map((screen) => [screen.id, screen]));
    const changed = next.screens.filter((screen) => {
      const before = original.get(screen.id);
      return !before || canonicalize(screen) !== canonicalize(before);
    });
    if (changed.length) {
      const content = await store.readContent();
      const versions = new Map(projectScreens(content).map((version) => [version.versionId, version]));
      const valid = (screen: Screen) => {
        const version = versions.get(screen.versionId);
        if (!version || !samePin(screen, version)) return false;
        const before = original.get(screen.id);
        if (!before) return true;
        if (before.versionId === screen.versionId) return samePin(before, version);
        const replacement = replacementFor(next, before, versions.get(before.versionId), version);
        return replacement.ok && canonicalize(replacement.screen) === canonicalize(screen);
      };
      if (String(content.projectId) !== store.project || !changed.every(valid)) {
        store.changed();
        return { status: 'stale', reason: undo
          ? 'The saved versions no longer match this edit. Nothing was undone.'
          : 'A selected version is no longer available as shown. Review the project versions before saving.' };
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
