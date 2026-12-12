import type { ProjectContext } from '@hq/contracts';
import type { WorkspaceRecords } from '../storage/index.ts';
import { parseProjectId } from '../../projects/src/ids.ts';
import { isBoundedText } from '../../discovery/src/contract.ts';
import { sameCanonical } from './canonical.ts';
import { previewIdentity, previewKey } from './preview-navigation.ts';
import { catalogProject, interactiveTarget, type InteractiveCatalogItem, type InteractiveCatalogPort } from './runtime-ports.ts';
import { projectRegistry } from './screen-versions.ts';

const KEY = 'design/projects/source-bindings';
const LIMIT = 250;
const CHANGED = 'The source or capture destination changed. Refresh sources and check your selection.';
type Identity = { hostId: string; sourceProjectId: string; rootId: string };
type Binding = Identity & { projectId: string };
type Bindings = { revision: number | null; links: Binding[] };

function identity(value: unknown): Identity | null {
  if (!value || typeof value !== 'object' || !('hostId' in value) || !isBoundedText(value.hostId)
    || !('rootId' in value) || !isBoundedText(value.rootId)
    || !('sourceProjectId' in value) || typeof value.sourceProjectId !== 'string' || !/^[0-9a-f]{64}$/u.test(value.sourceProjectId)) return null;
  return { hostId: value.hostId, rootId: value.rootId, sourceProjectId: value.sourceProjectId };
}

const key = ({ hostId, rootId, sourceProjectId }: Identity) => JSON.stringify([hostId, rootId, sourceProjectId]);

async function readBindings(records: WorkspaceRecords, reservedHost: string): Promise<Bindings> {
  const stored = await records.getDocument(KEY);
  if (!stored) return { revision: null, links: [] };
  const value: unknown = stored.value;
  const invalid = Error('Capture destinations are unavailable.');
  if (!value || typeof value !== 'object' || Object.keys(value).length !== 2 || !('version' in value) || value.version !== 1
    || !('links' in value) || !Array.isArray(value.links) || value.links.length > LIMIT) throw invalid;
  const seen = new Set<string>();
  const links = value.links.map((row: unknown) => {
    const source = identity(row);
    if (!source || source.hostId === reservedHost || seen.has(key(source)) || !row || typeof row !== 'object'
      || Object.keys(row).length !== 4 || !('projectId' in row) || typeof row.projectId !== 'string'
      || !parseProjectId(row.projectId) || row.projectId === source.sourceProjectId) throw invalid;
    seen.add(key(source));
    return { ...source, projectId: row.projectId };
  });
  return { revision: stored.revision, links };
}

function hold(item: InteractiveCatalogItem, holdReason: string): InteractiveCatalogItem {
  return { ...item, entry: { ...item.entry, metadata: { ...item.entry.metadata, launchStatus: 'unavailable', holdReason } } };
}

export function samePreviewSource(a: InteractiveCatalogItem, b: InteractiveCatalogItem): boolean {
  return a.entry.hostId === b.entry.hostId && a.entry.sourceProjectId === b.entry.sourceProjectId
    && a.entry.rootId === b.entry.rootId && a.entry.relativePath === b.entry.relativePath
    && a.entry.revision === b.entry.revision && sameCanonical(interactiveTarget(a), interactiveTarget(b));
}

export function matchesPreview(expected: InteractiveCatalogItem, current: InteractiveCatalogItem | null): current is InteractiveCatalogItem {
  return !!current && !!interactiveTarget(current) && samePreviewSource(expected, current) && catalogProject(expected).id === catalogProject(current).id;
}

export interface CaptureDestination {
  readonly projects: readonly ProjectContext[];
  readonly projectId: string | null;
  readonly revision: number | null;
}

export function createSourceBindings(records: WorkspaceRecords, catalog: InteractiveCatalogPort | undefined, reservedHost: string) {
  const registry = projectRegistry(records);
  // Keep the write precondition with the exact item the user saw, even across overlapping reads.
  const choices = new WeakMap<InteractiveCatalogItem, { destination: CaptureDestination; source: InteractiveCatalogItem }>();
  const read = () => readBindings(records, reservedHost);
  async function enrolled() {
    const entries = await catalog?.list() ?? [];
    const unique = new Map<string, InteractiveCatalogItem>();
    for (const { entry, hostLabel, freshness } of entries) {
      if (entry.hostId === reservedHost) continue;
      const item = { entry: { ...entry, metadata: { ...entry.metadata } }, hostLabel, freshness };
      // Bookmarks and selection use host + source. Two roots at that address are ambiguous.
      const id = previewKey(previewIdentity(item));
      if (unique.has(id)) unique.set(id, hold(item, 'Duplicate source identity. Check the enrolled sources.'));
      else if (!interactiveTarget(item)) unique.set(id, item);
      else if (!identity(entry)) unique.set(id, hold(item, 'Incomplete source identity. Refresh sources.'));
      else if (freshness !== 'ready' && freshness !== 'fresh') unique.set(id, hold(item, 'Refresh this source to verify its destination.'));
      else unique.set(id, item);
    }
    return [...unique.values()];
  }
  async function list(): Promise<InteractiveCatalogItem[]> {
    const items = await enrolled();
    if (!items.some(interactiveTarget)) return items;
    try {
      const [saved, registered] = await Promise.all([read(), registry.list()]);
      const projects = registered.map(({ id, name }) => ({ id: String(id), name }));
      const byId = new Map(projects.map(project => [project.id, project]));
      const links = new Map(saved.links.map(link => [key(link), link.projectId]));
      return items.map(item => {
        if (!interactiveTarget(item)) return item;
        const projectId = links.get(key(identity(item.entry)!)) ?? null;
        const project = projectId && byId.get(projectId);
        const result = project ? { ...item, project } : projectId
          ? hold(item, 'The paired project is missing. Choose another destination or unlink it.') : item;
        choices.set(result, { source: item, destination: { projects, projectId, revision: saved.revision } });
        return result;
      });
    } catch {
      return items.map(item => interactiveTarget(item) ? hold(item, 'Couldn’t verify capture destinations. Refresh sources.') : item);
    }
  }
  async function saveBinding(item: InteractiveCatalogItem, projectId: string | null) {
    const choice = choices.get(item);
    const expected = choice?.destination;
    const source = identity(item.entry);
    if (!choice || !expected || !source || projectId === source.sourceProjectId || projectId === expected.projectId) throw Error(CHANGED);
    const [items, saved, projects] = await Promise.all([enrolled(), read(), registry.list()]);
    const current = items.find(candidate => candidate.entry.hostId === source.hostId && candidate.entry.sourceProjectId === source.sourceProjectId);
    if (!current || !interactiveTarget(current) || !samePreviewSource(choice.source, current)
      || saved.revision !== expected.revision || (saved.links.find(link => key(link) === key(source))?.projectId ?? null) !== expected.projectId) {
      throw Error(CHANGED);
    }
    const links = saved.links.filter(link => key(link) !== key(source));
    if (projectId !== null) {
      if (!expected.projects.some(project => project.id === projectId) || !projects.some(project => project.id === projectId)
        || links.length >= LIMIT) throw Error('That destination is unavailable. Refresh sources and choose a saved project.');
      links.push({ ...source, projectId });
    }
    const value = { version: 1, links };
    const written = await records.putDocument(KEY, value, { expectedRevision: expected.revision });
    const verified = await read();
    if (written.revision !== (expected.revision ?? 0) + 1 || verified.revision !== written.revision
      || !sameCanonical(written.value, value) || !sameCanonical(verified.links, links)) throw Error(CHANGED);
    return current;
  }
  return { list, destination: (item: InteractiveCatalogItem) => choices.get(item)?.destination, saveBinding };
}
