import type { BuildScreen, ScreenCollection, ScreenLibraryTransport } from '@hq/contracts/catalog';
import { addVersion, addView, type NewVersion } from '../../projects/src/content.ts';
import { DEFAULT_LIMITS } from '../../projects/src/controller.ts';
import { systemClock, type PreviewRef, type ProjectRecord } from '../../projects/src/contract.ts';
import { projectId, versionId, viewId } from '../../projects/src/ids.ts';
import { createProvisionalLocalRegistry } from '../../projects/src/registry.ts';
import { ProjectContentRepository } from '../../projects/src/repository.ts';
import { createProjectsStorage, type WorkspaceRecords } from '../storage/index.ts';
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

/** Publish the original and a bounded preview before a project version can point at either one. */
async function saveImage(records: WorkspaceRecords, source: ScreenLibraryTransport, screen: BuildScreen): Promise<PreviewRef> {
  const pixels = await readScreenBytes(source, screen);
  const original = await captureThumbnailRef(async () => pixels, screen.digest, MAX_BYTES);
  if (!original || original.w !== screen.width || original.h !== screen.height) throw Error('Screen dimensions changed.');
  const small = original.bytes <= DEFAULT_LIMITS.maxThumbnailBytes;
  const preview = small ? null : await pngThumbnail(pixels);
  if (!small && !preview) throw Error('This image cannot be previewed. Save it as a standard PNG and refresh.');
  const blob = await records.putBlob(pixels);
  if (blob.digest !== screen.digest || blob.bytes !== screen.bytes) throw Error('The stored image could not be verified.');
  if (!preview) return original;
  const thumb = await records.putBlob(preview.bytes);
  return { digest: thumb.digest, bytes: thumb.bytes, mediaType: 'image/png', w: preview.w, h: preview.h };
}

/** Use the same registry and opaque ID for the gallery, captures and inspection. Never merge by name. */
export function projectRegistry(records: WorkspaceRecords, fixedId?: string) {
  return createProvisionalLocalRegistry({
    storage: createProjectsStorage(records), clock: systemClock,
    ids: { next: () => fixedId ?? `project-${globalThis.crypto.randomUUID()}` },
  });
}

export async function registerProject(records: WorkspaceRecords, id: string, name: string): Promise<ProjectRecord> {
  const registry = projectRegistry(records, projectId(id));
  const existing = (await registry.list()).find(record => record.id === id);
  if (existing) return existing;
  return registry.create({ name: short(name) || 'Untitled project' });
}

export async function collectionProjectId(collection: ScreenCollection) {
  const hash = await authoringDigest([collection.folderId, collection.id]);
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
  collection: ScreenCollection, project: ProjectRecord) {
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
