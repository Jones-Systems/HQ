import type { BuildScreen, ScreenCollection, ScreenLibraryTransport } from '@hq/contracts/catalog';
import { addVersion, addView, type NewVersion } from '../../projects/src/content.ts';
import { DEFAULT_LIMITS } from '../../projects/src/controller.ts';
import { systemClock, type PreviewRef, type ProjectRecord } from '../../projects/src/contract.ts';
import { projectId, versionId, viewId } from '../../projects/src/ids.ts';
import { createProvisionalLocalRegistry } from '../../projects/src/registry.ts';
import { ProjectContentRepository } from '../../projects/src/repository.ts';
import { createProjectsStorage, type WorkspaceDocuments, type WorkspaceRecords } from '../storage/index.ts';
import { DesignBridgeError } from './bridge-documents.ts';
import { authoringDigest, sha256Hex } from './canonical.ts';
import { captureThumbnailRef } from './capture-thumbnail.ts';
import type { ProjectContentEvents } from './content-events.ts';
import { pngThumbnail } from './png-thumbnail.ts';

const MAX_BYTES = 16 * 1024 * 1024;
const short = (s: string) => s.replace(/[\u0000-\u001f\u007f]/gu, ' ').trim().slice(0, 300).trim();

export async function readScreenBytes(source: ScreenLibraryTransport, screen: BuildScreen) {
  const response = await source.call('studio.image', { id: screen.id, digest: screen.digest });
  if (!response.ok || !(response.value instanceof Uint8Array) || response.value.byteLength !== screen.bytes
    || screen.bytes > MAX_BYTES || 'sha256:' + await sha256Hex(response.value) !== screen.digest) {
    throw Error('This screen changed. Refresh the folder to see its latest version.');
  }
  return response.value;
}

/** A build supplies new bytes. The live host has already stored its original under the capture digest. */
async function savePng(records: WorkspaceRecords, pixels: Uint8Array, digest: string, build?: BuildScreen): Promise<PreviewRef | undefined> {
  const original = await captureThumbnailRef(async () => pixels, digest, MAX_BYTES);
  if (!original || (build && (original.w !== build.width || original.h !== build.height))) {
    if (build) throw Error('Screen dimensions changed.');
    return undefined;
  }
  const small = original.bytes <= DEFAULT_LIMITS.maxThumbnailBytes;
  const preview = small ? null : await pngThumbnail(pixels);
  if (!small && !preview) return undefined;
  if (build) {
    const blob = await records.putBlob(pixels);
    if (blob.digest !== digest || blob.bytes !== build.bytes) throw Error('The stored image could not be verified.');
  }
  if (!preview) return original;
  const expected = 'sha256:' + await sha256Hex(preview.bytes);
  try {
    const thumb = await records.putBlob(preview.bytes);
    if (thumb.digest !== expected || thumb.bytes !== preview.bytes.length) throw new DesignBridgeError('unknown');
  } catch (error) {
    if (!(error instanceof DesignBridgeError && error.kind === 'unknown')) throw error;
    const stored = await records.getBlob(expected).catch(() => null);
    if (stored?.length !== preview.bytes.length || !stored.every((byte, i) => byte === preview.bytes[i])) throw error;
  }
  return { digest: expected, bytes: preview.bytes.length, mediaType: 'image/png', w: preview.w, h: preview.h };
}

export async function liveCaptureThumbnail(records: WorkspaceRecords, digest: string) {
  const pixels = await records.getBlob(digest).catch(() => null);
  return pixels ? savePng(records, pixels, digest) : undefined;
}

async function saveImage(records: WorkspaceRecords, source: ScreenLibraryTransport, screen: BuildScreen): Promise<PreviewRef> {
  const thumbnail = await savePng(records, await readScreenBytes(source, screen), screen.digest, screen);
  if (!thumbnail) throw Error('This image cannot be previewed. Save it as a standard PNG and refresh.');
  return thumbnail;
}

/** Use the same registry and opaque ID for the gallery, captures and inspection. Never merge by name. */
export function projectRegistry(records: WorkspaceDocuments, fixedId?: string) {
  return createProvisionalLocalRegistry({
    storage: createProjectsStorage(records), clock: systemClock,
    ids: { next: () => fixedId ?? `project-${globalThis.crypto.randomUUID()}` },
  });
}

export const screenProjectName = (name: string) => short(name) || 'Untitled project';

export async function registerProject(records: WorkspaceDocuments, id: string, name: string): Promise<ProjectRecord> {
  const registry = projectRegistry(records, projectId(id));
  const existing = (await registry.list()).find(record => record.id === id);
  if (existing) return existing;
  return registry.create({ name: screenProjectName(name) });
}

/** The initial subscription keeps the original ID. Stopping sync advances the revision before another reservation. */
export async function collectionProjectId(collection: ScreenCollection, revision: number | null = null) {
  const key = [collection.folderId, collection.id];
  const hash = await authoringDigest(revision === null ? key : [...key, revision]);
  return projectId('project-' + hash.slice(7));
}

async function screenIds(project: string, collection: ScreenCollection, screen: BuildScreen) {
  const view = viewId('screen-' + (await authoringDigest([project, collection.folderId, collection.id, screen.key])).slice(7));
  const id = versionId('build-' + (await authoringDigest([
    view, screen.id, screen.route, screen.viewport ?? null, screen.revision ?? null, screen.digest,
  ])).slice(7));
  return { view, id };
}

/** One compare-and-swap per collection. A read failure cannot expose a partly written build. */
export async function syncScreens(records: WorkspaceRecords, events: ProjectContentEvents, source: ScreenLibraryTransport,
  collection: ScreenCollection, project: ProjectRecord, checkDestination?: () => Promise<void>) {
  const repository = new ProjectContentRepository(createProjectsStorage(records), systemClock);
  const loaded = await repository.load(project.id);
  if (loaded.status !== 'ok') throw Error('This project cannot be edited.');
  const seen = new Set(loaded.content.versions.map(version => version.id));
  const fresh: { title: string; version: NewVersion }[] = [];
  for (const screen of collection.screens) {
    const { view, id } = await screenIds(project.id, collection, screen);
    if (seen.has(id)) continue;
    seen.add(id);
    const thumbnail = await saveImage(records, source, screen);
    fresh.push({ title: short(screen.title) || 'Screen', version: {
      id, viewId: view, label: short(screen.build) || 'Saved screen', origin: 'imported', thumbnail,
      capture: {
        route: screen.route, viewport: screen.viewport ?? { w: screen.width, h: screen.height, dpr: 1 }, captureDigest: screen.digest,
        ...(screen.revision ? { sourceRevision: short(screen.revision) } : {}),
      },
    } });
  }
  if (!fresh.length) return 0;
  await checkDestination?.();
  try {
    await repository.update(project.id, (content, now) => {
      let next = content;
      const views = new Set(content.views.map(view => view.id));
      for (const { title, version } of fresh) {
        if (!views.has(version.viewId)) {
          next = addView(next, { id: version.viewId, title, kind: 'screen' }, now);
          views.add(version.viewId);
        }
        next = addVersion(next, version, now);
      }
      return next;
    }, { revision: loaded.revision });
    return fresh.length;
  } finally {
    events.notify(project.id);
  }
}
