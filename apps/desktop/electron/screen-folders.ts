import { randomUUID } from 'node:crypto';
import { realpath, stat } from 'node:fs/promises';
import { isAbsolute } from 'node:path';
import type { ScreenCollection, ScreenFolder, ScreenLibrary, ScreenReleaseQuery, ScreenReleaseResult, SourceResult } from '@hq/contracts/catalog';
import { jsonStore } from './jones-code/storage.js';
import { ReadersWriterGate } from './readers-writer-gate.js';
import { keys, record } from './services.js';
import { segment } from './studio-builds/files.js';
import { STUDIO_BUILD_LIMITS, StudioBuildLibrary } from './studio-builds/index.js';

export interface SelectedFolder { readonly id: string; readonly label: string; readonly path: string }
interface SavedFolder extends SelectedFolder { readonly identity: string }
export interface FolderIndex {
  readonly collections: readonly ScreenCollection[];
  readonly state: ScreenFolder['state'];
  read(id: string, digest: string): Promise<Uint8Array>;
  order?(screen: ScreenReleaseQuery): ScreenReleaseResult | null;
}
interface Reader { readonly folder: SavedFolder; readonly index: FolderIndex; readonly digest: string }
interface Candidate {
  folder: SavedFolder; index: FolderIndex; collection: ScreenCollection;
  report: { state: ScreenFolder['state'] }; rank: number; admitted: boolean;
}
const MAX_FOLDERS = 8;
const MAX_SCREENS = 1200;
const MAX_IMAGE = 16 * 1024 * 1024;
const unavailable = { ok: false, kind: 'unavailable' } as const;
const invalid = { ok: false, kind: 'invalid' } as const;
const stale = { ok: false, kind: 'stale' } as const;
const validId = (id: unknown): id is string => typeof id === 'string' && /^[0-9a-f-]{36}$/u.test(id);
const screenId = (id: unknown) => typeof id === 'string' && /^studio-screen-[a-f0-9]{64}$/u.test(id);

function orderQuery(value: unknown): value is ScreenReleaseQuery {
  if (!record(value) || !keys(value, ['id'], ['saved']) || !screenId(value.id)) return false;
  const { saved } = value;
  return !('saved' in value) || (record(saved) && keys(saved, ['id', 'order']) && screenId(saved.id)
    && typeof saved.order === 'string' && segment(saved.order));
}

async function identity(path: string) {
  if (await realpath(path) !== path) throw Error('Folder changed');
  const info = await stat(path, { bigint: true });
  if (!info.isDirectory()) throw Error('Folder unavailable');
  return `${info.dev}:${info.ino}:${info.birthtimeNs}`;
}

function parseFolders(raw: unknown): SavedFolder[] {
  if (raw === null) return [];
  if (!record(raw) || !keys(raw, ['version', 'folders']) || raw.version !== 1 || !Array.isArray(raw.folders)
    || raw.folders.length > MAX_FOLDERS) throw Error('Invalid folder list');
  const seen = new Set<string>();
  return raw.folders.map((folder: unknown) => {
    if (!record(folder) || !keys(folder, ['id', 'label', 'path', 'identity']) || !validId(folder.id) || seen.has(folder.id)
      || typeof folder.path !== 'string' || !isAbsolute(folder.path) || typeof folder.identity !== 'string'
      || typeof folder.label !== 'string' || !/^Folder [1-8]$/u.test(folder.label)) throw Error('Invalid folder');
    seen.add(folder.id);
    return { id: folder.id, label: folder.label, path: folder.path, identity: folder.identity };
  });
}

async function scanFolder(folder: SelectedFolder, preferred: readonly string[]): Promise<FolderIndex> {
  const library = new StudioBuildLibrary([folder]);
  const { roots, projects } = await library.list(preferred);
  const state = roots[0]?.state;
  return {
    state: state === 'ready' || state === 'empty' ? 'ready' : state === 'partial' ? 'partial' : 'unavailable',
    collections: projects.map(project => ({
      id: project.id, folderId: folder.id, title: project.title,
      screens: project.builds.flatMap(build => build.screens.map(screen => ({
        id: screen.id, key: screen.viewId, title: screen.title, route: screen.route, build: build.title, buildId: build.id,
        ...(build.kind === 'build' ? { release: true as const } : {}),
        width: screen.w, height: screen.h, viewport: screen.viewport, digest: screen.digest, bytes: screen.bytes,
        ...(build.sourceRevision ? { revision: build.sourceRevision } : {}),
      }))),
    })),
    read: (id, digest) => library.read(id, digest),
    order: ({ id, saved }) => library.order(id, saved),
  };
}

/** A folder grants read access to declared screen output only. The selection never goes through the renderer. */
export function createScreenFolderHost(userData: string, choose: () => Promise<string | null>,
  scan: (folder: SelectedFolder, preferred: readonly string[]) => Promise<FolderIndex> = scanFolder) {
  const store = jsonStore<unknown>(userData, 'design-screen-folders.json');
  const gate = new ReadersWriterGate();
  let choosing = false;
  let readers = new Map<string, Reader>();

  async function list(folders: SavedFolder[], preferred: readonly string[] = []): Promise<ScreenLibrary> {
    const status: ScreenFolder[] = [];
    const priority = new Map(preferred.map((id, rank) => [id, rank]));
    const candidates: Candidate[] = [];
    readers.clear();
    for (const folder of folders) {
      const { id, label } = folder;
      try {
        if (await identity(folder.path) !== folder.identity) throw Error('Folder changed');
        const index = await scan(folder, preferred);
        if (await identity(folder.path) !== folder.identity) throw Error('Folder changed');
        const report = { id, label, state: index.state };
        const rows: Candidate[] = [];
        if (report.state !== 'unavailable') for (const collection of index.collections) {
          const ids = new Set(collection.screens.map(screen => screen.id));
          if (collection.folderId !== id || ids.size !== collection.screens.length || !ids.size
            || collection.screens.some(screen => screen.bytes < 1 || screen.bytes > MAX_IMAGE)) {
            report.state = 'partial';
            continue;
          }
          rows.push({ folder, index, report, collection, rank: priority.get(collection.id) ?? preferred.length, admitted: false });
        }
        candidates.push(...rows);
        status.push(report);
      } catch { status.push({ id, label, state: 'unavailable' }); }
    }

    // Spend the shared budget in subscription turn order, but present the original folder and collection order.
    const next = new Map<string, Reader>();
    const knownCollections = new Set<string>();
    for (const candidate of [...candidates].sort((a, b) => a.rank - b.rank)) {
      const { folder, index, report, collection } = candidate;
      if (knownCollections.has(collection.id) || next.size + collection.screens.length > MAX_SCREENS
        || collection.screens.some(screen => next.has(screen.id))) {
        report.state = 'partial';
        continue;
      }
      knownCollections.add(collection.id);
      candidate.admitted = true;
      for (const screen of collection.screens) next.set(screen.id, { folder, index, digest: screen.digest });
    }
    readers = next;
    const collections = candidates.filter(candidate => candidate.admitted).map(candidate => candidate.collection);
    return { folders: status, collections };
  }

  async function call(route: unknown, params: unknown): Promise<SourceResult<unknown>> {
    if (!record(params)) return invalid;
    try {
      if (route === 'studio.image') {
        if (!keys(params, ['id', 'digest']) || typeof params.id !== 'string' || params.id.length > 256
          || typeof params.digest !== 'string' || !/^sha256:[a-f0-9]{64}$/u.test(params.digest)) return invalid;
        const { id, digest } = params;
        return await gate.shared<SourceResult<Uint8Array>>(async () => {
          const item = readers.get(id);
          if (!item || item.digest !== digest || await identity(item.folder.path) !== item.folder.identity) return stale;
          const bytes = await item.index.read(id, digest).catch(() => null);
          if (!bytes || bytes.byteLength > MAX_IMAGE || await identity(item.folder.path) !== item.folder.identity) return stale;
          return { ok: true, value: bytes };
        });
      }
      if (route === 'studio.order') {
        const { screens } = params;
        if (!keys(params, ['screens']) || !Array.isArray(screens) || !screens.length
          || screens.length > STUDIO_BUILD_LIMITS.files) return invalid;
        const queries = Array.from(screens);
        if (!queries.every(orderQuery)) return invalid;
        return await gate.shared<SourceResult<ScreenReleaseResult[]>>(async () => {
          const value: ScreenReleaseResult[] = [];
          for (const screen of queries) {
            const result = readers.get(screen.id)?.index.order?.(screen);
            if (!result) return stale;
            value.push(result);
          }
          return { ok: true, value };
        });
      }
      if (route === 'studio.choose') {
        if (!keys(params, [])) return invalid;
        if (choosing) return unavailable;
        choosing = true;
        try {
          const selected = await choose();
          if (selected === null) return { ok: true, value: null };
          if (!isAbsolute(selected)) return unavailable;
          const path = await realpath(selected);
          const key = await identity(path);
          return await gate.exclusive<SourceResult<ScreenLibrary>>(async () => {
            const folders = parseFolders(await store.read());
            const existing = folders.find(folder => folder.path === path || folder.identity === key);
            if (existing && (existing.path !== path || existing.identity !== key)) return stale;
            if (!existing) {
              if (folders.length >= MAX_FOLDERS) return unavailable;
              const label = Array.from({ length: MAX_FOLDERS }, (_, i) => `Folder ${i + 1}`)
                .find(label => !folders.some(folder => folder.label === label))!;
              folders.push({ id: randomUUID(), label, path, identity: key });
              readers.clear();
              await store.write({ version: 1, folders });
            }
            return { ok: true, value: await list(folders) };
          });
        } finally { choosing = false; }
      }
      if (route === 'studio.list' && keys(params, [], ['preferred'])) {
        const { preferred = [] } = params;
        if (!Array.isArray(preferred) || preferred.length > MAX_SCREENS) return invalid;
        const ids = Array.from(preferred);
        if (!ids.every(id => typeof id === 'string' && /^studio-project-[a-f0-9]{64}$/u.test(id))
          || new Set(ids).size !== ids.length) return invalid;
        return await gate.exclusive(async () => ({ ok: true as const, value: await list(parseFolders(await store.read()), ids) }));
      }
      if (route === 'studio.forget' && keys(params, ['folderId']) && validId(params.folderId)) {
        return await gate.exclusive<SourceResult<ScreenLibrary>>(async () => {
          const previous = parseFolders(await store.read());
          const folders = previous.filter(folder => folder.id !== params.folderId);
          if (folders.length === previous.length) return stale;
          readers.clear();
          await store.write({ version: 1, folders });
          return { ok: true, value: await list(folders) };
        });
      }
      return invalid;
    } catch { return unavailable; }
  }
  return { call };
}
