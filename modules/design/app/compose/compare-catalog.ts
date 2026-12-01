import type { CaptureImagePort, StaticCapture, VersionCatalogPort, VersionSummary } from '../../compare/src/contract.ts';
import { captureId, parseVersionId, parseViewId, projectId, versionId, viewId } from '../../compare/src/ids.ts';
import type { VersionRecord } from '../../projects/src/content.ts';
import type { ProjectId } from '../../projects/src/ids.ts';
import type { ProjectContentRepository } from '../../projects/src/repository.ts';

/**
 * The static capture a saved version stands for, or null when it has no honest one.
 *
 * Only a version captured through the preview host (`owner-created`) or generated as a labelled sample
 * (`synthetic-fixture`) carries enough provenance to be a browser capture: it has a route, a viewport and the
 * digest of the stored bytes, and it never claims native evidence. Imported and returned versions say nothing about
 * how their pixels were made, so they stay without one rather than being given a claim they did not make.
 */
export function staticCaptureOf(version: VersionRecord, project: string): StaticCapture | null {
  const digest = version.capture.captureDigest;
  if (digest === undefined || !/^sha256:[0-9a-f]{64}$/u.test(digest)) return null;
  if (version.origin !== 'owner-created' && version.origin !== 'synthetic-fixture') return null;
  const { viewport } = version.capture;
  return {
    kind: 'static-capture', captureId: captureId(`${project}-${version.id}`.slice(0, 120)), versionId: versionId(version.id),
    route: version.capture.route, state: '', viewport: { w: viewport.w, h: viewport.h, dpr: viewport.dpr },
    contentSize: { width: viewport.w, height: viewport.h }, captureDigest: digest, mediaType: 'image/png', capturedAt: version.createdAt,
    origin: 'browser', fixture: version.origin === 'synthetic-fixture',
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
  const summary = (version: VersionRecord): VersionSummary => {
    const capture = staticCaptureOf(version, boundProject);
    return {
      projectId: boundProject, viewId: viewId(version.viewId), versionId: versionId(version.id),
      label: version.label, createdAt: version.createdAt, route: version.capture.route,
      ...(version.capture.sourceRevision === undefined ? {} : { sourceRevision: version.capture.sourceRevision }),
      // Project content does not retain a separate state. Only versions with provenance get a capture (see above).
      state: '', captures: capture === null ? [] : [capture],
    };
  };
  return {
    async listViews(requestedProject, signal) {
      signal?.throwIfAborted();
      if (requestedProject !== boundProject) return [];
      const content = await load(signal);
      return content.views.map((view) => ({ projectId: boundProject, viewId: viewId(view.id), name: view.title }));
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

function base64(bytes: Uint8Array): string {
  let text = '';
  for (let offset = 0; offset < bytes.length; offset += 0x8000) text += String.fromCharCode(...bytes.subarray(offset, offset + 0x8000));
  return globalThis.btoa(text);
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
      const bytes = await getBlob(capture.captureDigest);
      signal.throwIfAborted();
      if (bytes === null) throw new Error('This capture is not stored on this device');
      const actual = new Uint8Array(await globalThis.crypto.subtle.digest('SHA-256', new Uint8Array(bytes)));
      const digest = `sha256:${Array.from(actual, (byte) => byte.toString(16).padStart(2, '0')).join('')}`;
      if (digest !== capture.captureDigest) throw new Error('The stored capture does not match its digest');
      return { src: `data:${capture.mediaType};base64,${base64(bytes)}` };
    },
  };
}
