import type { BuildScreen, ScreenCollection, ScreenLibrary, ScreenLibraryTransport } from '@hq/contracts/catalog';
import type { ProjectRecord } from '../../projects/src/contract.ts';
import { parseProjectId } from '../../projects/src/ids.ts';
import type { WorkspaceRecords } from '../storage/index.ts';
import type { ProjectContentEvents } from './content-events.ts';
import { collectionProjectId, projectRegistry, readScreenBytes, registerProject, syncScreens } from './screen-versions.ts';

const KEY = 'design/projects/screen-subscriptions';
type Subscription = { folderId: string; collectionId: string; projectId: string };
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
    return { collectionId, folderId, projectId };
  });
  return { revision: doc.revision, items };
}

export function createScreenLibrary(source: ScreenLibraryTransport, records: WorkspaceRecords, events: ProjectContentEvents) {
  let view: LibraryView = { folders: [], collections: [], subscriptions: [], ready: false, busy: false, problem: null, added: 0 };
  const listeners = new Set<() => void>();
  const patch = (next: Partial<LibraryView>) => {
    view = { ...view, ...next };
    for (const listener of [...listeners]) listener();
  };
  const saveSubscriptions = async (state: Subscriptions, items: Subscription[]) => {
    await records.putDocument(KEY, { version: 1, items }, { expectedRevision: state.revision });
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

  async function apply(library: ScreenLibrary) {
    const state = await subscriptions(records);
    patch({ ...library, subscriptions: state.items });
    if (!state.items.length) return;
    const projects = await projectRegistry(records).list();
    let added = 0;
    const failed: string[] = [];
    for (const collection of library.collections) {
      const binding = state.items.find(item => matches(item, collection));
      if (!binding) continue;
      const project = projects.find(record => record.id === binding.projectId);
      try {
        if (!project) throw Error('Project unavailable.');
        added += await syncScreens(records, events, source, collection, project);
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
      const previous = state.items.find(item => matches(item, collection));
      if (previous && target && previous.projectId !== target) throw Error('This source already has a destination.');
      const existing = previous?.projectId ?? target;
      const project = existing
        ? (await projectRegistry(records).list()).find(record => record.id === existing)
        : await registerProject(records, await collectionProjectId(collection), name);
      if (!project) throw Error('The destination no longer exists.');
      if (!previous) {
        await saveSubscriptions(state, [...state.items, {
          folderId: collection.folderId, collectionId: collection.id, projectId: project.id,
        }]);
      }
      const added = await syncScreens(records, events, source, collection, project);
      patch({ added });
      return project;
    }, 'Couldn’t finish syncing. Refresh to check your project and saved versions.'),
    disconnect: (collection: ScreenCollection) => run(async () => {
      const state = await subscriptions(records);
      const current = state.items.find(item => matches(item, collection));
      const shown = view.subscriptions.find(item => matches(item, collection));
      if (!current || current.projectId !== shown?.projectId) throw Error('The source changed.');
      await saveSubscriptions(state, state.items.filter(item => item !== current));
    }, 'Couldn’t stop syncing. Refresh to check the project connection.'),
  };
}
export type ScreenLibraryController = ReturnType<typeof createScreenLibrary>;
