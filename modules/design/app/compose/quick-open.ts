import type { ProjectContext, ReferenceEnvelope } from '@hq/contracts';
import { systemClock, type ProjectRecord, type ProjectStoragePort } from '../../projects/src/contract.ts';
import type { ProjectId, VersionId, ViewId } from '../../projects/src/ids.ts';
import { createProvisionalLocalRegistry } from '../../projects/src/registry.ts';
import { ProjectContentRepository } from '../../projects/src/repository.ts';
import { memoryFor } from '../../projects/src/session.ts';
import { visibleViews } from '../../projects/src/view-model.ts';
import { createProjectsStorage, type WorkspaceRecords } from '../storage/index.ts';
import type { DesignSession } from './design-session.tsx';
import { findDesignLinks, type LinkReads } from './quick-open-links.ts';
import type { DesignWorkspace } from './workspace.ts';

export interface SavedProject {
  readonly projectId: ProjectId;
  readonly title: string;
  readonly duplicate?: number;
}

export interface SavedScreen {
  readonly projectId: ProjectId;
  readonly viewId: ViewId;
  readonly versionId: VersionId;
  readonly ordinal: number;
  readonly title: string;
  readonly projectName: string;
}

export type SavedTarget = SavedProject | SavedScreen;
export interface SavedResults {
  readonly items: readonly SavedTarget[];
  readonly partial: boolean;
}

export interface DesignQuickOpen {
  readonly subscribe: DesignSession['subscribe'];
  /** Each durable session has a different identity, including after a brief visit to the sample. */
  snapshot(): 'sample' | 'unavailable' | number;
  list(query: string, signal: AbortSignal): Promise<SavedResults>;
  links(projectId: string, query: string, limit: number, signal: AbortSignal): Promise<readonly ReferenceEnvelope[]>;
  open(shell: ProjectContext, target: SavedTarget, signal: AbortSignal): Promise<void>;
}

const PROJECT_LIMIT = 512;
const CONTENT_LIMIT = 12;
const VERSION_LIMIT = 128;
const CONTENT_DEADLINE_MS = 500;
const CACHE_MS = 15_000;

type Workspace = Pick<DesignWorkspace, 'bridged' | 'storageTag' | 'contentEvents' | 'activeProject' | 'projectsFor' | 'interactive'>;

function metadataStorage(documents: WorkspaceRecords): ProjectStoragePort {
  const storage = createProjectsStorage(documents);
  return {
    async readDocument(namespace, key) {
      const stored = await storage.readDocument(namespace, key);
      const data = stored?.value;
      // The canonical parsers check uniqueness across the entire document. Bound that work
      // before validation and never pass them a sliced, potentially inconsistent document.
      if (data && typeof data === 'object') {
        for (const field of ['projects', 'views', 'versions', 'links']) {
          const entries = (data as Record<string, unknown>)[field];
          if (Array.isArray(entries) && entries.length > 2_048) throw new Error('Project too large for Quick Open');
        }
      }
      return stored;
    },
    async writeDocument() { throw new Error('Search cannot write'); },
  };
}

/** One per production composition. Looking up names never initializes discovery, previews or gallery controllers. */
export function createDesignQuickOpen(documents: WorkspaceRecords | null, workspace: Workspace,
  session: Pick<DesignSession, 'mode' | 'subscribe'>, linkReads: LinkReads): DesignQuickOpen {
  const storage = documents && workspace.bridged && workspace.storageTag.status === 'workspace'
    ? metadataStorage(documents) : null;
  const registry = storage && createProvisionalLocalRegistry({ storage, clock: systemClock,
    ids: { next() { throw new Error('Search cannot allocate project IDs'); } } });
  const repository = storage && new ProjectContentRepository(storage, systemClock);
  let generation = 0;
  const snapshot = () => session.mode() === 'sample' ? 'sample' : storage ? generation : 'unavailable';
  const guard = (signal: AbortSignal) => {
    const started = snapshot();
    return () => typeof started === 'number' && started === snapshot() && !signal.aborted;
  };
  const cache = new Map<ProjectId, { name: string; revision: number; expires: number; pending: Promise<SavedResults> }>();
  let listing: Promise<readonly ProjectRecord[]> | undefined;
  session.subscribe(() => { generation++; cache.clear(); listing = undefined; });

  async function screens(project: ProjectRecord): Promise<SavedResults> {
    const loaded = await repository!.load(project.id);
    if (loaded.status !== 'ok') throw new Error('Screen versions unavailable');
    const { views, versions } = loaded.content;
    const names = new Map(views.map(view => [view.id, view.title]));
    const items: SavedScreen[] = [];
    for (const version of versions.slice(-VERSION_LIMIT).reverse()) {
      if (version.origin === 'synthetic-fixture') continue;
      items.push({ projectId: project.id, projectName: project.name, viewId: version.viewId, versionId: version.id,
        ordinal: version.ordinal, title: `${names.get(version.viewId)} — ${version.label}` });
    }
    return { items, partial: versions.length > VERSION_LIMIT };
  }

  function cachedScreens(project: ProjectRecord): Promise<SavedResults> {
    const id = project.id;
    const revision = workspace.contentEvents.revision(id);
    const entry = cache.get(id);
    if (entry && entry.name === project.name && entry.revision === revision && entry.expires > Date.now()) return entry.pending;
    const pending = screens(project).then(result => {
      if (workspace.contentEvents.revision(id) !== revision) throw new Error('Screen versions changed');
      return result;
    });
    cache.delete(id);
    cache.set(id, { name: project.name, revision, expires: Date.now() + CACHE_MS, pending });
    if (cache.size > 2 * CONTENT_LIMIT) cache.delete(cache.keys().next().value!);
    pending.catch(() => { if (cache.get(id)?.pending === pending) cache.delete(id); });
    return pending;
  }

  return {
    subscribe: session.subscribe, snapshot,
    async list(query, signal) {
      const current = guard(signal);
      if (!registry || !current()) throw new Error('Saved projects unavailable');
      // Creating a project without adding a view need not publish a content change. Always
      // check registry membership, sharing only a read that is still in flight.
      const read = listing ??= registry.list();
      let records: readonly ProjectRecord[];
      try { records = await read; } finally { if (listing === read) listing = undefined; }
      if (!current()) throw new Error('Search cancelled');
      const active = workspace.activeProject.current()?.id;
      // Registry order is stable even if the active project changes the search order.
      const counts = new Map<string, number>();
      const positions = new Map<ProjectId, number>();
      for (const project of records) {
        const position = (counts.get(project.name) ?? 0) + 1;
        positions.set(project.id, position);
        counts.set(project.name, position);
      }
      const duplicate = (name: string, id: ProjectId) => counts.get(name)! > 1 ? positions.get(id) : undefined;
      const projects = records.slice(-PROJECT_LIMIT).reverse();
      const opened = records.find(record => record.id === active);
      if (opened && !projects.includes(opened)) projects[projects.length - 1] = opened;
      const text = query.toLowerCase();
      const priority = (record: ProjectRecord) => {
        const name = record.name.toLowerCase();
        return record.id === active ? 0 : text.includes(name) || name.includes(text) ? 1 : 2;
      };
      projects.sort((a, b) => priority(a) - priority(b));
      const items: SavedTarget[] = projects.map(project => ({
        projectId: project.id, title: project.name, duplicate: duplicate(project.name, project.id),
      }));
      let partial = records.length > CONTENT_LIMIT;
      // Keep cold reads in small batches. A superseded query cannot queue the next batch.
      let timer: ReturnType<typeof setTimeout>;
      const deadline = new Promise<null>(resolve => { timer = setTimeout(() => resolve(null), CONTENT_DEADLINE_MS); });
      try {
        const candidates = projects.slice(0, CONTENT_LIMIT);
        for (let start = 0; start < candidates.length; start += 3) {
          if (!current()) throw new Error('Search cancelled');
          const batch = await Promise.allSettled(candidates.slice(start, start + 3).map(project => Promise.race([cachedScreens(project), deadline])));
          let expired = false;
          for (const result of batch) {
            if (result.status === 'rejected') { partial = true; continue; }
            if (!result.value) { expired = true; partial = true; continue; }
            for (const item of result.value.items) {
              if (!('versionId' in item)) continue;
              const index = duplicate(item.projectName, item.projectId);
              items.push(index ? { ...item, projectName: `${item.projectName} (${index})` } : item);
            }
            partial ||= result.value.partial;
          }
          if (expired) break;
        }
      } finally { clearTimeout(timer!); }
      if (!current()) throw new Error('Search cancelled');
      return { items, partial };
    },
    async links(projectId, query, limit, signal) {
      const current = guard(signal);
      if (!documents || !current()) throw new Error('Design links unavailable');
      const results = await findDesignLinks(documents, linkReads, projectId, query, limit, current);
      if (!current()) throw new Error('Search cancelled');
      return results;
    },
    async open(shell, target, signal) {
      const current = guard(signal);
      if (!repository || !current()) throw new Error('Saved projects unavailable');
      // ProjectsView uses the shell controller even when a different project is active in Review.
      const controller = await workspace.projectsFor(shell);
      if (!current()) throw new Error('Open cancelled');
      await controller.refreshRegistry();
      const { registry } = controller.getSnapshot();
      const project = registry.projects.find(record => record.id === target.projectId);
      if (!current() || registry.status !== 'ready' || !project) throw new Error('Project unavailable');
      const revision = workspace.contentEvents.revision(project.id);
      const loaded = await repository.load(project.id);
      if (loaded.status !== 'ok' || !current()) throw new Error('Project unavailable');
      const cached = controller.getSnapshot().summaries.get(project.id);
      if (cached && (cached.updatedAt !== loaded.content.updatedAt || cached.versionCount !== loaded.content.versions.length)) {
        await controller.refreshContent(project.id);
        const refreshed = controller.getSnapshot().summaries.get(project.id);
        if (refreshed?.updatedAt !== loaded.content.updatedAt || refreshed.versionCount !== loaded.content.versions.length) {
          throw new Error('Project refresh failed');
        }
      }
      if (!current() || workspace.contentEvents.revision(project.id) !== revision) throw new Error('Project changed');
      const preview = workspace.interactive.snapshot();
      if (preview.session || preview.busy || preview.held || controller.getSnapshot().edit.status === 'saving') {
        throw new Error('Project busy');
      }
      if ('versionId' in target) {
        const version = loaded.content.versions.find(item => item.id === target.versionId);
        if (!version || version.origin === 'synthetic-fixture' || version.viewId !== target.viewId || version.ordinal !== target.ordinal) {
          throw new Error('Screen version unavailable');
        }
        const memory = memoryFor(controller.getSnapshot().session, project.id);
        controller.openProject(project.id);
        if (!visibleViews(loaded.content, memory.filters).some(view => view.id === version.viewId)) {
          controller.setDetailFilters({ query: '', kinds: [] });
        }
        if (memory.collapsedViews.includes(version.viewId)) controller.toggleView(version.viewId);
        controller.select(version.viewId, version.id);
      } else controller.openProject(project.id);
      workspace.activeProject.set({ id: project.id, name: project.name });
    },
  };
}
