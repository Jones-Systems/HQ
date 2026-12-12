import type {
  LibraryState, ReferenceCollection, ReferenceId, ReferenceRecord, ReferenceTag, ReferenceUse, SavedLinkInput, ValidationIssue,
} from './contract.ts';
import { LINKS_SCHEMA } from './contract.ts';
import type { PreparedImport } from './library.ts';
import { MAX_NOTES, MAX_TAGS, normalizeTag, normalizeTags } from './library.ts';
import { check, collection, Invalid, map, nullable, object, use } from './persist.ts';
import { deriveReferenceId, isIsoTime, isOpaqueId, isReferenceId, isText, normalizeLinkUrl } from './provenance.ts';

interface SavedLink {
  readonly url: string;
  readonly savedAt: string;
  readonly title: string;
  readonly notes: string;
  readonly tags: readonly ReferenceTag[];
  readonly tombstonedAt: string | null;
}

export interface LinkDocument {
  readonly schema: typeof LINKS_SCHEMA;
  readonly links: Readonly<Record<string, SavedLink>>;
  /** Collections created with a bookmark and the private Starred collection can also contain captures. */
  readonly collections: Readonly<Record<string, ReferenceCollection>>;
  /** Only the additional bookmark IDs in collections owned by the capture library. */
  readonly memberships: Readonly<Record<string, readonly ReferenceId[]>>;
  readonly uses: Readonly<Record<string, ReferenceUse>>;
}

export function emptyLinks(): LinkDocument {
  return { schema: LINKS_SCHEMA, links: {}, collections: {}, memberships: {}, uses: {} };
}

/** The existing view labels this timestamp "Saved". No capture or rights claim is stored for a URL. */
function linkRecord(id: ReferenceId, link: SavedLink): ReferenceRecord {
  const { url, savedAt, title, notes, tags, tombstonedAt } = link;
  return {
    id, kind: 'link', source: { kind: 'url', url }, title, notes, tags, tombstonedAt,
    capturedAt: savedAt, capturedBy: 'owner-judged', asset: null, nativeEvidence: null,
    importedAt: savedAt, lastImportedAt: savedAt, importCount: 1,
    rights: { status: 'unknown', basis: null, attribution: null, setBy: 'owner-judged', setAt: savedAt },
  };
}

export function savedLink(record: ReferenceRecord): SavedLink {
  if (record.kind !== 'link' || record.source.kind !== 'url') throw new Error('Expected a bookmark');
  return {
    url: record.source.url, savedAt: record.capturedAt, title: record.title, notes: record.notes,
    tags: record.tags, tombstonedAt: record.tombstonedAt,
  };
}

export async function prepareLink(input: SavedLinkInput, savedAt: string): Promise<
  { ok: true; prepared: PreparedImport } | { ok: false; issues: readonly ValidationIssue[] }
> {
  const url = typeof input?.url === 'string' ? normalizeLinkUrl(input.url.trim()) : null;
  if (!url) return { ok: false, issues: [{ field: 'url', code: 'invalid-link' }] };
  const { host, pathname } = new URL(url);
  const title = input.title?.trim() || (host + (pathname === '/' ? '' : pathname)).slice(0, 300);
  const notes = input.notes ?? '';
  const issues: ValidationIssue[] = [];
  if (!isText(title, 300)) issues.push({ field: 'title', code: 'invalid' });
  if (typeof notes !== 'string' || notes.length > MAX_NOTES) issues.push({ field: 'notes', code: 'invalid' });
  if (!isIsoTime(savedAt)) issues.push({ field: 'savedAt', code: 'invalid-time' });
  const tags = normalizeTags(input.tags ?? [], issues);
  const collectionIds = input.collectionId == null ? [] : [input.collectionId];
  if (collectionIds.some((id) => !isOpaqueId(id, 'col'))) issues.push({ field: 'collectionId', code: 'invalid' });
  if (issues.length) return { ok: false, issues };
  const id = await deriveReferenceId({ kind: 'url', url }, 'link', null);
  const record = linkRecord(id, { url, savedAt, title, notes, tags, tombstonedAt: null });
  return { ok: true, prepared: { record, collectionIds, pendingBytes: null } };
}

function parseLink(key: string, value: unknown, path: string): SavedLink {
  const raw = object(value, path, ['url', 'savedAt', 'title', 'notes', 'tags', 'tombstonedAt']);
  check(isReferenceId(key), path);
  check(typeof raw.url === 'string' && normalizeLinkUrl(raw.url) === raw.url, `${path}.url`);
  check(isIsoTime(raw.savedAt) && nullable(raw.tombstonedAt, isIsoTime), path);
  check(isText(raw.title, 300) && typeof raw.notes === 'string' && raw.notes.length <= MAX_NOTES, path);
  check(Array.isArray(raw.tags) && raw.tags.length <= MAX_TAGS && new Set(raw.tags).size === raw.tags.length
    && raw.tags.every((tag) => typeof tag === 'string' && normalizeTag(tag) === tag), `${path}.tags`);
  return raw as unknown as SavedLink;
}

type ParsedLinks =
  | { status: 'ok'; document: LinkDocument }
  | { status: 'future-schema'; schema: string }
  | { status: 'invalid'; path: string };

/** Validate both the closed shape and every join before the overlay can affect the library. */
export async function parseLinkDocument(value: unknown, library: LibraryState): Promise<ParsedLinks> {
  try {
    if (typeof value === 'object' && value !== null && 'schema' in value && typeof value.schema === 'string') {
      const match = /^hq\.design\.reference-links\/v([1-9]\d{0,5})$/u.exec(value.schema);
      if (match && Number(match[1]) > 1) return { status: 'future-schema', schema: value.schema };
    }
    const raw = object(value, '$', ['schema', 'links', 'collections', 'memberships', 'uses']);
    check(raw.schema === LINKS_SCHEMA, '$.schema');
    const links = map(raw.links, '$.links', parseLink);
    for (const [id, link] of Object.entries(links)) {
      check(!Object.hasOwn(library.references, id)
        && id === await deriveReferenceId({ kind: 'url', url: link.url }, 'link', null), `$.links.${id}`);
    }
    const references = { ...library.references, ...links };
    const collections = map(raw.collections, '$.collections', (key, item, path) => {
      check(!Object.hasOwn(library.collections, key), path);
      const parsed = collection(key, item, path, references);
      check(new Set(parsed.referenceIds).size === parsed.referenceIds.length, `${path}.referenceIds`);
      return parsed;
    });
    const memberships = map(raw.memberships, '$.memberships', (key, ids, path) => {
      check(Object.hasOwn(library.collections, key) && Array.isArray(ids) && ids.length > 0
        && new Set(ids).size === ids.length && ids.every((id) => typeof id === 'string' && Object.hasOwn(links, id)), path);
      return ids as ReferenceId[];
    });
    const uses = map(raw.uses, '$.uses', (key, item, path) => {
      check(!Object.hasOwn(library.uses, key), path);
      return use(key, item, path, links);
    });
    return { status: 'ok', document: { schema: LINKS_SCHEMA, links, collections, memberships, uses } };
  } catch (error) {
    if (error instanceof Invalid) return { status: 'invalid', path: error.path };
    throw error;
  }
}

export function withLinks(library: LibraryState, overlay: LinkDocument): LibraryState {
  if (!Object.keys(overlay.links).length && !Object.keys(overlay.collections).length) return library;
  const references = { ...library.references };
  for (const [id, link] of Object.entries(overlay.links)) references[id] = linkRecord(id as ReferenceId, link);
  const collections = { ...library.collections, ...overlay.collections };
  for (const [id, members] of Object.entries(overlay.memberships)) {
    const original = library.collections[id]!;
    collections[id] = { ...original, referenceIds: [...original.referenceIds, ...members] };
  }
  return { schema: library.schema, references, collections, uses: { ...library.uses, ...overlay.uses } };
}
