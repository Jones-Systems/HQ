import type { BuildScreen, ScreenCollection, ScreenLibraryTransport, ScreenRelease } from '@hq/contracts/catalog';
import { addVersion, addView, type NewVersion, type VersionRecord } from '../../projects/src/content.ts';
import { DEFAULT_LIMITS } from '../../projects/src/controller.ts';
import { systemClock, type PreviewRef, type ProjectRecord } from '../../projects/src/contract.ts';
import { projectId, versionId, viewId, type VersionId, type ViewId } from '../../projects/src/ids.ts';
import { createProvisionalLocalRegistry } from '../../projects/src/registry.ts';
import { ProjectContentRepository } from '../../projects/src/repository.ts';
import { createProjectsStorage, type WorkspaceDocuments, type WorkspaceRecords } from '../storage/index.ts';
import { DesignBridgeError } from './bridge-documents.ts';
import { authoringDigest, sha256Hex } from './canonical.ts';
import { captureThumbnailRef } from './capture-thumbnail.ts';
import type { ProjectContentEvents } from './content-events.ts';
import { pngThumbnail } from './png-thumbnail.ts';
import { releaseOrders, StaleScreenRead } from './screen-order.ts';

const MAX_BYTES = 16 * 1024 * 1024;
const short = (s: string) => s.replace(/[\u0000-\u001f\u007f]/gu, ' ').trim().slice(0, 300).trim();

export async function readScreenBytes(source: ScreenLibraryTransport, screen: BuildScreen) {
  const response = await source.call('studio.image', { id: screen.id, digest: screen.digest });
  if (!response.ok && response.kind === 'stale') throw new StaleScreenRead('This screen changed. Refresh the folder to see its latest version.');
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

export function folderCover(collection: ScreenCollection) {
  const last = collection.screens.at(-1);
  return last?.buildId ? collection.screens.find(screen => screen.buildId === last.buildId) : last;
}

async function buildVersionId(view: string, screen: Pick<BuildScreen, 'id' | 'route' | 'viewport' | 'revision' | 'digest'>) {
  return versionId('build-' + (await authoringDigest([
    view, screen.id, screen.route, screen.viewport ?? null, screen.revision ?? null, screen.digest,
  ])).slice(7));
}

// A corrected image in the same build still occupies the saved slot. Reconstruct the
// original ID with its saved metadata and the host's stable, build-scoped handle.
async function sameSlot(head: VersionRecord, screen: Pick<BuildScreen, 'id'>) {
  const { route, viewport, sourceRevision, captureDigest } = head.capture;
  if (!captureDigest) return false;
  const original = { id: screen.id, route, revision: sourceRevision, digest: captureDigest };
  // An omitted viewport hashes as null, even though the capture stores the image dimensions.
  return head.id === await buildVersionId(head.viewId, { ...original, viewport })
    || head.id === await buildVersionId(head.viewId, original);
}

async function identifyScreens(project: string, collection: ScreenCollection, versions: readonly VersionRecord[]) {
  const heads = new Map<ViewId, VersionRecord>();
  for (const version of versions) {
    if (version.origin === 'imported' && version.id.startsWith('build-')) heads.set(version.viewId, version);
  }
  const views = new Map<string, ViewId>();
  const rows: { screen: BuildScreen; view: ViewId; id: VersionId; head?: VersionRecord }[] = [];
  const positions = new Map<ViewId, number>();
  for (const screen of collection.screens) {
    let view = views.get(screen.key);
    if (!view) {
      view = viewId('screen-' + (await authoringDigest([project, collection.folderId, collection.id, screen.key])).slice(7));
      views.set(screen.key, view);
    }
    const id = await buildVersionId(view, screen);
    const head = heads.get(view);
    if (head?.id === id) positions.set(view, rows.length);
    rows.push({ screen, view, id, head });
  }
  for (const [index, { head, view, screen }] of rows.entries()) {
    if (head && !positions.has(view) && await sameSlot(head, screen)) positions.set(view, index);
  }
  return { rows, positions, heads };
}

/** One content compare-and-swap per collection. A read failure cannot expose a partly written build. */
export async function syncScreens(records: WorkspaceRecords, events: ProjectContentEvents, source: ScreenLibraryTransport,
  collection: ScreenCollection, project: ProjectRecord, checkDestination?: () => Promise<void>) {
  const repository = new ProjectContentRepository(createProjectsStorage(records), systemClock);
  const loaded = await repository.load(project.id);
  if (loaded.status !== 'ok') throw Error('This project cannot be edited.');
  // Locate visible heads before deduplicating, including those saved before order records existed.
  const { rows, positions, heads } = await identifyScreens(project.id, collection, loaded.content.versions);
  const preferred = folderCover(collection);
  let cover = rows.find(row => row.screen === preferred)?.head?.thumbnail;
  const releases = rows.filter(row => row.screen.release).map(({ screen, head, view }) =>
    ({ id: screen.id, head: positions.has(view) ? undefined : head }));
  const history = releases.length
    ? await releaseOrders(records, source, project.id, collection, loaded.revision, heads, releases, sameSlot) : undefined;
  if (history === null) return { added: 0, cover, held: true };
  const anchors = new Map<VersionId, ScreenRelease>();
  const proposed = new Map<ViewId, { id: VersionId; screen: ScreenRelease }>();
  let held = false;
  const seen = new Set(loaded.content.versions.map(version => version.id));
  const fresh: { title: string; version: NewVersion }[] = [];
  for (const [index, { screen, view, id, head }] of rows.entries()) {
    const position = positions.get(view);
    const order = history?.orders.get(screen.id);
    if (order && head && position === index) anchors.set(head.id, order);
    if (seen.has(id)) continue;
    if (position !== undefined && index < position) continue;
    // Scan position alone cannot order an absent head. Only a verified later release may advance it.
    if (head && position === undefined) {
      if (order?.comparison == null) { held = true; continue; }
      if (order.comparison !== 1) continue;
    }
    seen.add(id);
    const thumbnail = await saveImage(records, source, screen);
    if (order) proposed.set(view, { id, screen: order });
    if (screen === preferred) cover = thumbnail;
    fresh.push({ title: short(screen.title) || 'Screen', version: {
      id, viewId: view, label: short(screen.build) || 'Saved screen', origin: 'imported', thumbnail,
      capture: {
        route: screen.route, viewport: screen.viewport ?? { w: screen.width, h: screen.height, dpr: 1 }, captureDigest: screen.digest,
        ...(screen.revision ? { sourceRevision: short(screen.revision) } : {}),
      },
    } });
  }
  const result = { added: fresh.length, cover, held };
  for (const { id, screen } of proposed.values()) anchors.set(id, screen);
  await history?.prepare(anchors, checkDestination);
  if (!fresh.length) return result;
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
    return result;
  } finally {
    events.notify(project.id);
  }
}
