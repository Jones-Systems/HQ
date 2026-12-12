import type { BuildScreen, ScreenCollection, ScreenLibrary, ScreenLibraryTransport } from '@hq/contracts/catalog';
import type { ProjectRecord } from '../../projects/src/contract.ts';
import { parseProjectId } from '../../projects/src/ids.ts';
import type { WorkspaceRecords } from '../storage/index.ts';
import { sameCanonical } from './canonical.ts';
import type { ProjectContentEvents } from './content-events.ts';
import { collectionProjectId, projectRegistry, readScreenBytes, registerProject, screenProjectName, syncScreens } from './screen-versions.ts';

const KEY = 'design/projects/screen-subscriptions';
type Subscription = {
  folderId: string; collectionId: string; projectId: string;
  creating?: { name: string; revision: number | null };
};
type Subscriptions = { revision: number | null; items: Subscription[] };
export interface LibraryView extends ScreenLibrary {
  readonly subscriptions: readonly Subscription[];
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
  let view: LibraryView = { folders: [], collections: [], subscriptions: [], ready: false, busy: false, problem: null, added: 0 };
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
    patch({ subscriptions: items });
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
    const added = await syncScreens(records, events, source, collection, project, async () => {
      // Another window may have stopped or redirected sync while the images were loading.
      const current = (await subscriptions(records)).items.find(item => matches(item, collection));
      if (current?.projectId !== projectId || current.creating) throw Error('The source changed.');
    });
    return { added, project };
  }

  async function apply(library: ScreenLibrary) {
    const state = await subscriptions(records);
    displayedRevision = state.revision;
    patch({ ...library, subscriptions: state.items });
    if (!state.items.length) return;
    const projects = await projectRegistry(records).list();
    let added = 0;
    const failed: string[] = [];
    for (const collection of library.collections) {
      const binding = state.items.find(item => matches(item, collection));
      if (!binding) continue;
      try {
        added += (await sync(state, collection, binding, projects)).added;
      } catch { failed.push(collection.title); }
    }
    patch({ added, problem: failed.length ? `Couldn’t update ${failed.join(', ')}. Saved versions are still available.` : null });
  }

  const refresh = () => run(async () => {
    const response = await source.call('studio.list', {});
    if (!response.ok) throw Error('Folder list unavailable.');
    await apply(response.value);
  }, 'Couldn’t refresh screen folders. Your saved screens are still available.');

  return {
    subscribe(listener: () => void) { listeners.add(listener); return () => { listeners.delete(listener); }; },
    snapshot: () => view,
    preview: (screen: BuildScreen) => readScreenBytes(source, screen),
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
      const { added, project } = await sync(state, collection, binding, projects);
      patch({ added });
      return project;
    }, 'Couldn’t finish syncing. Refresh to check your project and saved versions.'),
    disconnect: (collection: ScreenCollection) => run(async () => {
      if (!view.collections.includes(collection)) throw Error('The source changed.');
      const state = await subscriptions(records);
      const current = state.items.find(item => matches(item, collection));
      if (!current || state.revision !== displayedRevision) throw Error('The source changed.');
      await saveSubscriptions(state, state.items.filter(item => item !== current));
    }, 'Couldn’t stop syncing. Refresh to check the project connection.'),
  };
}
export type ScreenLibraryController = ReturnType<typeof createScreenLibrary>;
