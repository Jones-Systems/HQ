import type { BuildScreen, ScreenCollection, ScreenLibrary, ScreenLibraryTransport } from '@hq/contracts/catalog';
import type { PreviewRef, ProjectRecord } from '../../projects/src/contract.ts';
import { DEFAULT_LIMITS } from '../../projects/src/controller.ts';
import { parseProjectId } from '../../projects/src/ids.ts';
import type { WorkspaceRecords } from '../storage/index.ts';
import { sameCanonical } from './canonical.ts';
import { captureThumbnailRef } from './capture-thumbnail.ts';
import type { ProjectContentEvents } from './content-events.ts';
import { StaleScreenRead } from './screen-order.ts';
import { collectionProjectId, projectRegistry, readScreenBytes, registerProject, screenProjectName, syncScreens } from './screen-versions.ts';

const KEY = 'design/projects/screen-subscriptions';
const HELD = 'Sync couldn’t verify the order of some builds. Restore the last saved build and refresh, or stop syncing and add the collection to a new project. Saved versions are still available.';
type Subscription = {
  folderId: string; collectionId: string; projectId: string;
  creating?: { name: string; revision: number | null };
};
type Subscriptions = { revision: number | null; items: Subscription[] };
export interface LibraryView extends ScreenLibrary {
  readonly subscriptions: readonly Subscription[];
  readonly covers: ReadonlyMap<string, PreviewRef>;
  readonly busy: boolean;
  readonly ready: boolean;
  readonly problem: string | null;
  readonly added: number;
}
const matches = (item: Subscription, collection: ScreenCollection) =>
  item.folderId === collection.folderId && item.collectionId === collection.id;

function reservation(value: unknown, currentRevision: number) {
  if (!value || typeof value !== 'object' || !('name' in value) || !('revision' in value)) throw Error('Invalid project reservation.');
  const { name, revision } = value;
  if (typeof name !== 'string' || name !== screenProjectName(name)
    || (revision !== null && (typeof revision !== 'number' || !Number.isSafeInteger(revision) || revision < 0 || revision >= currentRevision))) {
    throw Error('Invalid project reservation.');
  }
  return { name, revision };
}

async function subscriptions(records: WorkspaceRecords): Promise<Subscriptions> {
  const doc = await records.getDocument(KEY);
  if (doc === null) return { revision: null, items: [] };
  const data: unknown = doc.value;
  if (!data || typeof data !== 'object' || !('version' in data) || data.version !== 1
    || !('items' in data) || !Array.isArray(data.items)) throw Error('Unreadable screen subscriptions.');
  const seen = new Set<string>();
  const items = data.items.map((item: unknown) => {
    if (!item || typeof item !== 'object' || !('projectId' in item) || !('folderId' in item) || !('collectionId' in item)
      || typeof item.folderId !== 'string' || typeof item.collectionId !== 'string') throw Error('Invalid screen subscription.');
    const { collectionId, folderId } = item;
    const projectId = parseProjectId(item.projectId);
    const key = JSON.stringify([folderId, collectionId]);
    if (!projectId || seen.has(key)) throw Error('Ambiguous screen subscription.');
    seen.add(key);
    return { collectionId, folderId, projectId, ...('creating' in item ? { creating: reservation(item.creating, doc.revision) } : {}) };
  });
  return { revision: doc.revision, items };
}

async function newSubscription(state: Subscriptions, collection: ScreenCollection, projects: readonly ProjectRecord[],
  target: string | undefined, name: string): Promise<Subscription> {
  const identity = { folderId: collection.folderId, collectionId: collection.id };
  if (target) {
    if (!projects.some(record => record.id === target)) throw Error('The destination no longer exists.');
    return { ...identity, projectId: target };
  }
  let revision = state.revision;
  let projectId = await collectionProjectId(collection, revision);
  // An interrupted legacy write could have registered the original ID before saving any subscriptions.
  if (revision === null && projects.some(record => record.id === projectId)) {
    revision = 0;
    projectId = await collectionProjectId(collection, revision);
  }
  if (projects.some(record => record.id === projectId) || state.items.some(item => item.projectId === projectId)) {
    throw Error('Project ID already in use.');
  }
  return { ...identity, projectId, creating: { name: screenProjectName(name), revision } };
}

export function createScreenLibrary(source: ScreenLibraryTransport, records: WorkspaceRecords, events: ProjectContentEvents) {
  let view: LibraryView = { folders: [], collections: [], subscriptions: [], covers: new Map(), ready: false, busy: false, problem: null, added: 0 };
  let displayedRevision: number | null = null;
  const listeners = new Set<() => void>();
  const patch = (next: Partial<LibraryView>) => {
    view = { ...view, ...next };
    for (const listener of [...listeners]) listener();
  };
  const saveSubscriptions = async (state: Subscriptions, items: Subscription[]) => {
    const value = { version: 1, items };
    const written = await records.putDocument(KEY, value, { expectedRevision: state.revision });
    if (written.revision !== (state.revision ?? 0) + 1 || !sameCanonical(written.value, value)) throw Error('Unconfirmed subscription.');
    displayedRevision = written.revision;
    state.revision = written.revision;
    state.items = items;
    const destinations = new Map(items.map(item => [item.collectionId, item.projectId]));
    const covers = new Map(view.covers);
    for (const old of view.subscriptions) {
      if (destinations.get(old.collectionId) !== old.projectId) covers.delete(old.collectionId);
    }
    patch({ subscriptions: items, covers });
  };

  // A native selection and the following scan are one operation. A focus change from the picker must not start a second scan.
  async function run<T>(task: () => Promise<T>, message: string) {
    if (view.busy) return;
    patch({ busy: true, problem: null, added: 0 });
    try { return await task(); }
    catch { patch({ problem: message }); }
    finally { patch({ busy: false, ready: true }); }
  }

  async function sync(state: Subscriptions, collection: ScreenCollection, binding: Subscription, projects: readonly ProjectRecord[]) {
    const { folderId, collectionId, projectId, creating } = binding;
    let project = projects.find(record => record.id === projectId);
    if (creating) {
      if (await collectionProjectId(collection, creating.revision) !== projectId) throw Error('Invalid project reservation.');
      if (!project) {
        await registerProject(records, projectId, creating.name);
        project = (await projectRegistry(records).list()).find(record => record.id === projectId);
      }
      if (project?.name !== creating.name) throw Error('The reserved project changed.');
      await saveSubscriptions(state, state.items.map(item => item === binding ? { folderId, collectionId, projectId } : item));
    }
    if (!project) throw Error('Project unavailable.');
    const result = await syncScreens(records, events, source, collection, project, async () => {
      // Another window may have stopped or redirected sync while the images were loading.
      const current = (await subscriptions(records)).items.find(item => matches(item, collection));
      if (current?.projectId !== projectId || current.creating) throw Error('The source changed.');
    });
    return { ...result, project };
  }

  let previousFirst: string | undefined;
  async function scan(items: readonly Subscription[], retry?: readonly ScreenCollection[]) {
    const active = [...new Set(items.map(item => item.collectionId)
      .filter(id => /^studio-project-[a-f0-9]{64}$/u.test(id)))];
    let turns: string[];
    if (retry) {
      // Recover invalidated reads first without consuming the next ordinary refresh's turn.
      const stale = new Set(retry.map(collection => collection.id));
      turns = [...active.filter(id => stale.has(id)), ...active.filter(id => !stale.has(id))];
    } else {
      // The host creates a new reader per scan. Take turns within folders and across the shared screen budget.
      const start = active.findIndex(id => id === previousFirst) + 1;
      turns = [...active.slice(start), ...active.slice(0, start)];
      previousFirst = turns[0];
    }
    const preferred = turns.slice(0, 1200);
    const response = await source.call('studio.list', preferred.length ? { preferred } : {});
    if (!response.ok) throw Error('Folder list unavailable.');
    return response.value;
  }

  async function apply(library: ScreenLibrary) {
    const state = await subscriptions(records);
    const previous = displayedRevision === state.revision ? view.covers : new Map<string, PreviewRef>();
    displayedRevision = state.revision;
    patch({ ...library, subscriptions: state.items, covers: previous });
    if (!state.items.length) return;
    const projects = await projectRegistry(records).list();
    let added = 0;
    let held = false;
    const covers = new Map<string, PreviewRef>();
    const failed: string[] = [];
    const stale: ScreenCollection[] = [];
    async function update(collection: ScreenCollection, canRescan: boolean) {
      const binding = state.items.find(item => matches(item, collection));
      if (!binding) return;
      try {
        const result = await sync(state, collection, binding, projects);
        added += result.added;
        held ||= result.held;
        if (result.cover) covers.set(collection.id, result.cover);
      } catch (error) {
        if (canRescan && error instanceof StaleScreenRead) stale.push(collection);
        else failed.push(collection.title);
      }
    }
    for (const collection of library.collections) await update(collection, true);
    if (stale.length) {
      // A release can rotate out between discovery and its first image read.
      // Retry only invalidated reads, never a storage failure or an uncertain save.
      const refreshed = await scan(state.items, stale).catch(() => null);
      const next = refreshed && (await subscriptions(records)).revision === state.revision ? refreshed : null;
      if (next) patch(next);
      for (const old of stale) {
        const current = next?.collections.find(row => row.folderId === old.folderId && row.id === old.id);
        if (current) await update(current, false);
        else failed.push(old.title);
      }
    }
    const problem = failed.length ? `Couldn’t update ${failed.join(', ')}. Saved versions are still available.` : null;
    patch({ added, covers, problem: held ? [problem, HELD].filter(Boolean).join(' ') : problem });
  }

  const refresh = () => run(async () => {
    await apply(await scan((await subscriptions(records)).items));
  }, 'Couldn’t refresh screen folders. Your saved screens are still available.');

  return {
    subscribe(listener: () => void) { listeners.add(listener); return () => { listeners.delete(listener); }; },
    snapshot: () => view,
    preview: async (screen: BuildScreen | PreviewRef) => {
      if ('id' in screen) return readScreenBytes(source, screen);
      if (screen.mediaType !== 'image/png' || screen.bytes > DEFAULT_LIMITS.maxThumbnailBytes) throw Error('Invalid thumbnail.');
      const bytes = await records.getBlob(screen.digest);
      const ref = await captureThumbnailRef(async () => bytes, screen.digest);
      if (!bytes || !sameCanonical(ref, screen)) throw Error('Saved thumbnail unavailable.');
      return bytes;
    },
    refresh,
    choose: () => run(async () => {
      const response = await source.call('studio.choose', {});
      if (!response.ok) throw Error('Folder unavailable.');
      if (response.value) await apply(response.value);
    }, 'Couldn’t add this folder. Check its location and your access, then refresh.'),
    forget: (folderId: string) => run(async () => {
      const response = await source.call('studio.forget', { folderId });
      if (!response.ok) throw Error('Refresh folders before trying again.');
      patch(response.value);
      const state = await subscriptions(records);
      const retained = state.items.filter(item => item.folderId !== folderId);
      if (retained.length !== state.items.length) await saveSubscriptions(state, retained);
    }, 'Couldn’t confirm folder removal. Refresh to check your folders.'),
    connect: (collection: ScreenCollection, target?: string, name = collection.title) => run(async (): Promise<ProjectRecord> => {
      if (!view.collections.includes(collection)) throw Error('The source changed.');
      const state = await subscriptions(records);
      if (state.revision !== displayedRevision) throw Error('The source changed.');
      let binding = state.items.find(item => matches(item, collection));
      if (binding && target && binding.projectId !== target) throw Error('This source already has a destination.');
      const projects = await projectRegistry(records).list();
      if (!binding) {
        // Reserve before registration. Only the winning writer or a refresh of its exact intent can create the project.
        binding = await newSubscription(state, collection, projects, target, name);
        await saveSubscriptions(state, [...state.items, binding]);
      }
      const { added, project, cover, held } = await sync(state, collection, binding, projects);
      const covers = new Map(view.covers);
      if (cover) covers.set(collection.id, cover);
      else covers.delete(collection.id);
      patch({ added, covers, problem: held ? HELD : null });
      return project;
    }, 'Couldn’t finish syncing. Refresh to check your project and saved versions.'),
    disconnect: (target: ScreenCollection | Subscription) => run(async () => {
      const active = 'collectionId' in target ? view.subscriptions.includes(target) : view.collections.includes(target);
      if (!active) throw Error('The source changed.');
      const state = await subscriptions(records);
      const current = state.items.find(item => 'collectionId' in target
        ? item.folderId === target.folderId && item.collectionId === target.collectionId && item.projectId === target.projectId
        : matches(item, target));
      if (!current || state.revision !== displayedRevision) throw Error('The source changed.');
      await saveSubscriptions(state, state.items.filter(item => item !== current));
    }, 'Couldn’t stop syncing. Refresh to check the project connection.'),
  };
}
export type ScreenLibraryController = ReturnType<typeof createScreenLibrary>;
