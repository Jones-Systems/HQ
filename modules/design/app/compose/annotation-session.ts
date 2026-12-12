import { splitCaptureLocation } from './capture-location.ts';
/**
 * The annotation session of the durable workspace (B3 backend contract; see BACKEND-CONTRACT.md).
 *
 * A session pins annotations to one saved project version and shows that version's stored capture image.
 * Which version is shown is a selection, never an inference about lineage:
 *   - explicit: the caller names a version id; an unknown id or a version without a capture is refused.
 *   - default: the newest version that has a stored capture image, else the newest that names a capture.
 *     This only chooses what the screen opens on. It says nothing about which version is current,
 *     which is based on which, or what a mark belongs to; marks always carry the exact version id.
 * Only a version that names its capture by digest can be annotated: an annotation anchor requires one.
 */
import type { CaptureBinding, ProjectContent, VersionRecord } from '../../projects/src/content.ts';
import { versionId as annotationVersionId, type SourceFrame, type VersionId as AnnotationVersionId } from '../../annotations/src/contract.ts';
import type { AnnotationController } from '../../annotations/src/controller.ts';
import { designFailure, DesignOperationError, type DesignFailureContext } from './errors.ts';
import { readCapture, type CaptureReader } from './flow-captures.ts';

export const ANNOTATIONS_OPEN: DesignFailureContext = { section: 'annotations', operation: 'annotations.open', action: 'open annotations', write: false };

/** Read at most this many of the newest captures when choosing the default; a long run of unstored ones stops here. */
const MAX_DEFAULT_PROBES = 20;
const MAX_CHOICES = 200;

export type SavedCaptureFrame = SourceFrame & Pick<CaptureBinding, 'contentSize' | 'capturedAt'>;

export interface AnnotationTarget {
  readonly version: AnnotationVersionId;
  readonly frame: SavedCaptureFrame;
  /** Verified thumbnail of the version, or null when it has none or none was read. A thumbnail, not the capture. */
  readonly thumbnailUrl: string | null;
  /** The stored capture image as a verified `data:` URL, or null when its bytes are not stored on this device. */
  readonly captureUrl: string | null;
}

export interface AnnotationChoice {
  readonly id: AnnotationVersionId;
  /** Repeated capture labels include their per-view version number. */
  readonly label: string;
  /** Title of the view that owns the version, or an empty string. */
  readonly view: string;
  readonly createdAt: string;
}

export interface AnnotationSession {
  readonly target: AnnotationTarget;
  readonly controller: AnnotationController;
  /** Taken from the selected record. A digest alone cannot identify a project, screen or source revision. */
  readonly source: {
    readonly projectId: string;
    readonly viewId: string;
    readonly view: string;
    readonly label: string;
    readonly ordinal: number;
    readonly sourceRevision: string | null;
  };
  /** Versions that can be annotated (they name a capture), newest first. */
  readonly choices: readonly AnnotationChoice[];
  /** `default` when the screen opened on the newest stored capture, `explicit` when the caller named the version. */
  readonly selection: 'default' | 'explicit';
}

export interface OpenAnnotationSession {
  readonly content: ProjectContent;
  /** Reads a stored capture by exact digest, or null when the workspace has no blob storage. */
  readonly read: CaptureReader | null;
  controllerFor(version: AnnotationVersionId): Promise<AnnotationController>;
  /** An explicit version id; omit it for the default selection. */
  readonly version?: string;
}

const digestOf = (version: VersionRecord): string | null => {
  const digest = version.capture.captureDigest;
  return typeof digest === 'string' && digest.length > 0 ? digest : null;
};

/** Live frames keep the path and search in `route` and the hash in `state`; a saved version stores them joined. */
export function frameFor(version: VersionRecord, digest: string): SavedCaptureFrame {
  const id = annotationVersionId(version.id);
  const { route, viewport, scroll, contentSize, capturedAt } = version.capture;
  return {
    versionId: id, ...splitCaptureLocation(route), viewport, captureDigest: digest,
    // SourceFrame requires an origin. Legacy images keep their local coordinate system.
    scroll: scroll ?? { x: 0, y: 0 },
    ...(contentSize ? { contentSize } : {}),
    ...(capturedAt ? { capturedAt } : {}),
  };
}

async function captureUrl(read: CaptureReader | null, digest: string): Promise<string | null> {
  if (read === null) return null;
  const state = await readCapture(read, digest);
  return state.status === 'ready' ? state.url : null;
}

/** Opens the session, or returns null when the project has no version that names a capture. */
export async function openAnnotationSession(input: OpenAnnotationSession): Promise<AnnotationSession | null> {
  const { content, read } = input;
  const annotatable = content.versions.filter((version) => digestOf(version) !== null).reverse();
  let chosen: VersionRecord | undefined;
  let url: string | null = null;
  if (input.version !== undefined) {
    chosen = content.versions.find((version) => version.id === input.version);
    if (chosen === undefined) throw new DesignOperationError(designFailure('not-found', ANNOTATIONS_OPEN, { reason: 'version' }));
    const digest = digestOf(chosen);
    if (digest === null) {
      throw new DesignOperationError(designFailure('invalid', ANNOTATIONS_OPEN, { reason: 'no-capture',
        description: 'This version has no saved capture to mark up. Choose another version.' }));
    }
    url = await captureUrl(read, digest);
  } else {
    for (const version of annotatable.slice(0, MAX_DEFAULT_PROBES)) {
      const found = await captureUrl(read, digestOf(version)!);
      if (found !== null) { chosen = version; url = found; break; }
    }
    chosen ??= annotatable[0];
  }
  if (chosen === undefined) return null;
  const frame = frameFor(chosen, digestOf(chosen)!);
  const controller = await input.controllerFor(frame.versionId);
  if (controller.snapshot.editor.document.versionId !== frame.versionId) {
    throw new DesignOperationError(designFailure('invalid', ANNOTATIONS_OPEN, { reason: 'wrong-version' }));
  }
  controller.setFrame(frame);
  const titles = new Map(content.views.map((view) => [view.id, view.title] as const));
  const choices = annotatable.slice(0, MAX_CHOICES);
  // Opening an older Flow or Canvas version must not leave the picker displaying a different version.
  if (!choices.includes(chosen)) choices[choices.length - 1] = chosen;
  const labelKey = (version: VersionRecord) => JSON.stringify([titles.get(version.viewId), version.label]);
  const counts = new Map<string, number>();
  for (const version of choices) counts.set(labelKey(version), (counts.get(labelKey(version)) ?? 0) + 1);
  return {
    target: { version: frame.versionId, frame, thumbnailUrl: null, captureUrl: url },
    source: {
      projectId: content.projectId, viewId: chosen.viewId, view: titles.get(chosen.viewId) ?? '', label: chosen.label,
      ordinal: chosen.ordinal, sourceRevision: chosen.capture.sourceRevision ?? null,
    },
    controller,
    choices: choices.map((version) => ({
      id: annotationVersionId(version.id),
      label: counts.get(labelKey(version)) === 1 ? version.label : `${version.label} · v${version.ordinal}`,
      view: titles.get(version.viewId) ?? '', createdAt: version.createdAt,
    })),
    selection: input.version === undefined ? 'default' : 'explicit',
  };
}
