import type { ProjectContext } from '@hq/contracts';
import type { HostId, RootId, SourceProjectId } from '@hq/contracts/catalog';
import type { WorkspaceRecords } from '../storage/index.ts';
import { parseProjectId } from '../../projects/src/ids.ts';
import { authoringDigest } from './canonical.ts';
import { projectRegistry } from './screen-versions.ts';
import { findPreview, previewIdentity } from './preview-navigation.ts';
import { createSourceBindings, matchesPreview } from './source-binding.ts';
import type { InteractiveCatalogItem, InteractiveCatalogPort } from './runtime-ports.ts';

const KEY = 'design/projects/preview-links';
const HOST = 'hq-project-web' as HostId;
const ROOT = 'saved-websites' as RootId;
const MAX_LINKS = 250;
const REVISION = /^[A-Za-z0-9][A-Za-z0-9_.-]{0,127}$/u;

export type PreviewLink = { id: string; projectId: string; url: string; revision: string | null };
export interface PreviewLinks { readonly links: PreviewLink[]; readonly revision: number | null }

export function isProjectWebsite(item: InteractiveCatalogItem) {
  return item.entry.hostId === HOST && item.entry.rootId === ROOT;
}

/** The initial address is saved. Navigate to query-specific states inside the isolated browser. */
export function previewAddress(raw: string): string | null {
  const text = raw.trim();
  if (!/^https?:\/\//iu.test(text) || /[\s\\\p{C}?]/u.test(text) || text.length > 2048) return null;
  try {
    const url = new URL(text);
    if (url.username || url.password || (url.hash && !/^#\/?[\w./-]+$/u.test(url.hash)) || url.href.length > 2048) return null;
    if (url.protocol === 'https:' || (url.protocol === 'http:' && ['127.0.0.1', '[::1]', 'localhost'].includes(url.hostname))) return url.href;
  } catch { return null; }
  return null;
}

export function validRevision(value: string) { return !value || REVISION.test(value); }

function parseLink(input: unknown): PreviewLink {
  if (input && typeof input === 'object' && 'id' in input && typeof input.id === 'string' && /^[a-f0-9-]{36}$/u.test(input.id)
    && 'projectId' in input && typeof input.projectId === 'string' && parseProjectId(input.projectId)
    && 'url' in input && typeof input.url === 'string' && previewAddress(input.url) === input.url
    && 'revision' in input && (input.revision === null || (typeof input.revision === 'string' && REVISION.test(input.revision)))) {
    return { id: input.id, projectId: input.projectId, url: input.url, revision: input.revision };
  }
  throw Error('Invalid preview link.');
}

async function itemFor(link: PreviewLink, project: ProjectContext): Promise<InteractiveCatalogItem> {
  const identity = { hostId: HOST, rootId: ROOT, relativePath: link.id };
  const sourceProjectId = (await authoringDigest(identity)).slice(7) as SourceProjectId;
  return {
    project, hostLabel: 'Saved websites', freshness: 'fresh',
    entry: {
      ...identity, sourceProjectId, displayName: project.name, repoIdentity: { localOnly: true }, previews: [],
      ...(link.revision ? { revision: link.revision } : {}),
      metadata: { experienceKind: 'website', launchStatus: 'available', launchUrl: link.url },
    },
  };
}

/** Saving a website only records a binding. Network access starts with a separate Open action. */
export function createProjectPreviews(records: WorkspaceRecords, catalog?: InteractiveCatalogPort) {
  const registry = projectRegistry(records);
  const bindings = createSourceBindings(records, catalog, HOST);
  async function read(): Promise<PreviewLinks> {
    const current = await records.getDocument(KEY);
    if (current === null) return { revision: null, links: [] };
    const value: unknown = current.value;
    if (!value || typeof value !== 'object' || !('version' in value) || value.version !== 1
      || !('links' in value) || !Array.isArray(value.links) || value.links.length > MAX_LINKS) throw Error('Preview links are unavailable.');
    const links = value.links.map(parseLink);
    if (new Set(links.map(link => link.id)).size !== links.length || new Set(links.map(link => link.projectId)).size !== links.length) {
      throw Error('Duplicate preview links.');
    }
    return { links, revision: current.revision };
  }
  async function save(project: ProjectContext, address: string | null, revision: string, expectedRevision: number | null) {
    const current = await read();
    if (current.revision !== expectedRevision) throw Error('Preview links have changed.');
    const links = current.links.filter(item => item.projectId !== project.id);
    if (address !== null) {
      const registered = (await registry.list()).find(item => item.id === project.id);
      const url = previewAddress(address);
      if (!registered || !url || !validRevision(revision) || links.length >= MAX_LINKS) throw Error('Unable to link this website.');
      const existing = current.links.find(item => item.projectId === project.id);
      const id = existing?.url === url ? existing.id : globalThis.crypto.randomUUID();
      links.push({ id, projectId: project.id, url, revision: revision || null });
    }
    const saved = await records.putDocument(KEY, { version: 1, links }, { expectedRevision });
    return { links, revision: saved.revision };
  }
  async function local() {
    const { links } = await read();
    if (!links.length) return [];
    const projects = await registry.list();
    const byId = new Map<string, ProjectContext>(projects.map(({ id, name }) => [id, { id, name }]));
    return Promise.all(links.flatMap(link => {
      const project = byId.get(link.projectId);
      return project ? [itemFor(link, project)] : [];
    }));
  }
  async function list() {
    const [enrolled, linked] = await Promise.allSettled([bindings.list(), local()]);
    const external = enrolled.status === 'fulfilled' ? enrolled.value : [];
    const own = linked.status === 'fulfilled' ? linked.value : [];
    if (!external.length && !own.length && (enrolled.status === 'rejected' || linked.status === 'rejected')) {
      throw Error('Couldn’t read preview sources. Refresh or check your connection.');
    }
    return [...own, ...external];
  }
  async function validate(item: InteractiveCatalogItem) {
    const items = await (isProjectWebsite(item) ? local() : bindings.list());
    if (!matchesPreview(item, findPreview(items, previewIdentity(item)))) {
      throw Error('The source or capture destination changed. Refresh sources and check your selection.');
    }
  }
  const subscribe = (listener: () => void) => catalog?.subscribe?.(listener) ?? (() => {});
  return { read, save, list, validate, subscribe, destination: bindings.destination, saveBinding: bindings.saveBinding };
}
export type ProjectPreviews = ReturnType<typeof createProjectPreviews>;
