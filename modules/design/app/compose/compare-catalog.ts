import { splitCaptureLocation } from './capture-location.ts';
import { sha256Hex } from './canonical.ts';
import { imageDataUrl } from '../sections/references/images.ts';
import { checkPng } from '../../imports/src/media.ts';
import type { CaptureImagePort, StaticCapture, VersionCatalogPort, VersionSummary } from '../../compare/src/contract.ts';
import { captureId, parseVersionId, parseViewId, projectId, versionId, viewId } from '../../compare/src/ids.ts';
import { parseViewport } from '../../compare/src/presets.ts';
import type { VersionRecord, ViewRecord } from '../../projects/src/content.ts';
import type { ProjectId } from '../../projects/src/ids.ts';
import type { ProjectContentRepository } from '../../projects/src/repository.ts';

/** Catalog entries identify an exact blob. The image port independently verifies it before display. */
export function staticCaptureOf(version: VersionRecord, project: string): StaticCapture | null {
  const { captureDigest, viewport, route, contentSize, scroll, capturedAt } = version.capture;
  if (captureDigest === undefined || !/^sha256:[0-9a-f]{64}$/u.test(captureDigest)) return null;
  const origin = version.origin === 'owner-created' ? 'browser' : version.origin === 'synthetic-fixture' ? 'sample'
    : version.origin === 'imported' ? 'imported' : null;
  if (origin === null) return null;
  if (origin === 'imported' && (typeof route !== 'string' || !route.trim() || parseViewport(viewport, 'static-capture') === null)) return null;
  // Preserve existing pins. New import pins use the complete version ID within their project-bound catalog.
  const id = origin === 'imported' ? version.id : `${project}-${version.id}`.slice(0, 120);
  return {
    kind: 'static-capture', captureId: captureId(id), versionId: versionId(version.id),
    ...splitCaptureLocation(route), viewport, captureDigest, mediaType: 'image/png', origin, fixture: origin === 'sample',
    ...(contentSize ? { contentSize: { width: contentSize.w, height: contentSize.h } } : {}),
    ...(scroll ? { scroll } : {}),
    ...(capturedAt ? { capturedAt } : {}),
  };
}

/** Compare's view/version lookups carry no project argument, so each catalog is project-bound. */
export function createProjectCompareCatalog(repository: ProjectContentRepository, project: ProjectId): VersionCatalogPort {
  const boundProject = projectId(project);
  const load = async (signal?: AbortSignal) => {
    signal?.throwIfAborted();
    const loaded = await repository.load(project);
    signal?.throwIfAborted();
    if (loaded.status !== 'ok') throw new Error(`Project content unavailable: ${loaded.status}`);
    return loaded.content;
  };
  const viewSummary = (view: ViewRecord) => ({
    projectId: boundProject, viewId: viewId(view.id), name: view.title,
  });
  const summary = (version: VersionRecord): VersionSummary => {
    const capture = staticCaptureOf(version, boundProject);
    return {
      projectId: boundProject, viewId: viewId(version.viewId), versionId: versionId(version.id),
      label: version.label, ordinal: version.ordinal, createdAt: version.createdAt, ...splitCaptureLocation(version.capture.route),
      ...(version.capture.sourceRevision === undefined ? {} : { sourceRevision: version.capture.sourceRevision }),
      captures: capture === null ? [] : [capture],
    };
  };
  return {
    async listProject(requestedProject, signal) {
      signal?.throwIfAborted();
      if (requestedProject !== boundProject) return [];
      const content = await load(signal);
      const rows = content.views.map((view) => ({ view: viewSummary(view), versions: [] as VersionSummary[] }));
      const byView = new Map(rows.map((row) => [row.view.viewId, row.versions]));
      for (const version of content.versions) {
        const item = summary(version);
        byView.get(item.viewId)!.push(item);
      }
      return rows;
    },
    async listViews(requestedProject, signal) {
      signal?.throwIfAborted();
      if (requestedProject !== boundProject) return [];
      const content = await load(signal);
      return content.views.map(viewSummary);
    },
    async listVersions(requestedView, signal) {
      signal?.throwIfAborted();
      if (parseViewId(requestedView) === null) return [];
      const content = await load(signal);
      return content.versions.filter((version) => version.viewId === requestedView).map(summary);
    },
    async getVersion(requestedVersion, signal) {
      signal?.throwIfAborted();
      if (parseVersionId(requestedVersion) === null) return null;
      const content = await load(signal);
      const version = content.versions.find((item) => item.id === requestedVersion);
      return version === undefined ? null : summary(version);
    },
  };
}

/** Size the image separately from the document. A viewport clip must never stretch to its page's height. */
function imageSize(capture: StaticCapture, pixels: { w: number; h: number }) {
  const { viewport, contentSize, scroll } = capture;
  const matches = (width: number, height: number) =>
    Math.abs(width * viewport.dpr - pixels.w) < 1 && Math.abs(height * viewport.dpr - pixels.h) < 1;
  if (matches(viewport.w, viewport.h)) return { width: viewport.w, height: viewport.h };
  if (contentSize && scroll?.x === 0 && scroll.y === 0 && matches(contentSize.width, contentSize.height)) return contentSize;
  // A supplied PNG can have a different density or aspect ratio. Fit its width without inventing a document extent.
  return { width: viewport.w, height: viewport.w * pixels.h / pixels.w };
}

/**
 * Reads a capture's bytes from workspace blob storage. The bytes are checked against the capture's own digest before
 * they are shown, so a wrong or damaged blob is refused instead of drawn.
 */
export function createWorkspaceCaptureImages(getBlob: ((digest: string) => Promise<Uint8Array | null>) | null): CaptureImagePort {
  return {
    async readCapture(capture, signal) {
      signal.throwIfAborted();
      if (getBlob === null) throw new Error('Capture storage is unavailable');
      const stored = await getBlob(capture.captureDigest);
      signal.throwIfAborted();
      if (stored === null) throw new Error('This capture is not stored on this device');
      const bytes = new Uint8Array(stored);
      const digest = `sha256:${await sha256Hex(bytes)}`;
      signal.throwIfAborted();
      if (digest !== capture.captureDigest) throw new Error('The stored capture does not match its digest');
      const png = checkPng(bytes);
      if (capture.mediaType !== 'image/png' || !png.ok) throw new Error('The stored capture is not a supported PNG');
      return { src: imageDataUrl(bytes, 'image/png'), imageSize: imageSize(capture, png.value) };
    },
  };
}
