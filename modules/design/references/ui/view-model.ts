import type {
  BlobDigest, ClaimLevel, CollectionId, LibraryState, ReferenceId, ReferenceRecord, ReferenceTag, RightsStatus, ValidationIssue,
} from '../src/contract.ts';
import { MAX_TAGS, normalizeTags, STARRED_ID, usesForReference } from '../src/library.ts';
import { describeEvidence, isPublishPermitted, platformName } from '../src/provenance.ts';
import type { LibraryAccess } from '../src/service.ts';
import { parseSearchText, searchReferences, tagCounts } from '../src/search.ts';

export interface ProjectRef {
  readonly id: string;
  readonly name: string;
}

export interface CollectionItem {
  readonly id: CollectionId;
  readonly name: string;
  readonly count: number;
  readonly selected: boolean;
  readonly containsDetail: boolean;
}

export interface ReferenceCard {
  readonly id: ReferenceId;
  readonly title: string;
  readonly sourceLabel: string;
  readonly sourceName: string;
  readonly sourceKey: string;
  readonly origin: 'Link only' | 'Sample' | 'Imported';
  readonly starred: boolean;
  readonly evidenceLabel: string;
  readonly caveat: string | null;
  readonly isNativeExecution: boolean;
  readonly rights: { readonly status: RightsStatus; readonly label: string; readonly publishable: boolean };
  readonly tags: readonly ReferenceTag[];
  readonly capturedAt: string;
  readonly thumbnail: { readonly digest: BlobDigest; readonly w: number | null; readonly h: number | null; readonly presentation: ThumbnailPresentation } | null;
  readonly usedInCurrentProject: boolean;
  /** Already waiting in the Taste queue (the composed view supplies the ids). */
  readonly queuedForTaste: boolean;
  readonly selected: boolean;
}

/**
 * Layout hints for full, uncropped images on a neutral matte. A phone reserves a taller area.
 * Presentation only. Nothing implies the image is interactive.
 */
export type ThumbnailPresentation = 'banner' | 'contained' | 'phone';
const PHONE_PLATFORMS: ReadonlySet<string> = new Set(['ios', 'android', 'watchos']);

export function thumbnailPresentation(source: ReferenceRecord['source'], w: number | null, h: number | null): ThumbnailPresentation {
  const known = w !== null && h !== null && w > 0 && h > 0;
  const landscape = known && w >= h * 1.05;
  if (source.kind === 'app') return PHONE_PLATFORMS.has(source.platform) && !landscape ? 'phone' : 'contained';
  return !known || landscape ? 'banner' : 'contained';
}

export interface ReferenceDetail {
  readonly id: ReferenceId;
  readonly title: string;
  readonly notes: string;
  readonly card: ReferenceCard;
  readonly url: string | null;
  readonly provenance: readonly { readonly term: string; readonly value: string }[];
  readonly usedIn: readonly string[];
}

export interface LibraryViewModel {
  readonly totalLive: number;
  readonly query: string;
  readonly collections: readonly CollectionItem[];
  readonly allSelected: boolean;
  readonly filters: LibraryFilters;
  readonly filtered: boolean;
  readonly sources: readonly { key: string; name: string; count: number }[];
  readonly patterns: readonly { tag: ReferenceTag; count: number }[];
  readonly starCount: number;
  readonly cards: readonly ReferenceCard[];
  readonly detail: ReferenceDetail | null;
  readonly emptyMessage: string | null;
  readonly banner: string | null;
  readonly canEdit: boolean;
  readonly currentProject: ProjectRef | null;
}

/** What "Rate taste" hands to the composed view: the reference and the image the view already shows. */
export interface ReferenceTasteSubject {
  readonly id: ReferenceId;
  readonly title: string;
  /** The site or app, for example `example.com/pricing`. */
  readonly detail: string;
  /** The preview URL the view displays; null when there is no image to show. */
  readonly imageUrl: string | null;
}

/** Optional facts the composed view knows and the library does not. */
export interface LibraryViewOptions {
  /** Reference ids that are already waiting for a Taste rating. */
  readonly queuedForTaste?: Iterable<string>;
}

export interface LibraryFilters {
  readonly type: 'all' | 'apps' | 'sites' | 'links';
  readonly source: string;
  readonly pattern: string;
  readonly starred: boolean;
  readonly inProject: boolean;
}

export const ALL_FILTERS: LibraryFilters = { type: 'all', source: '', pattern: '', starred: false, inProject: false };

/** Patterns are ordinary searchable reference tags. Keep the seed's sample marker out of the editor. */
export function parsePatterns(text: string, sample = false) {
  const issues: ValidationIssue[] = [];
  const tags = normalizeTags(text.split(',').map((part) => part.trim()).filter(Boolean), issues);
  if (issues.length || tags.length > MAX_TAGS - Number(sample)) {
    return { error: `Use up to ${MAX_TAGS - Number(sample)} comma-separated patterns of 1–48 characters. Start each with a letter or number.` };
  }
  if (tags.some((tag) => tag === 'sample')) return { error: '“Sample” is reserved for example references.' };
  return { tags: sample ? [...tags, 'sample'] : tags };
}

export function writeIssue(code: string | undefined): string {
  switch (code) {
    case 'invalid-link': return 'Use a complete http:// or https:// address without credentials or access tokens.';
    case 'unknown-write-effect':
    case 'fenced': return 'Save unconfirmed. Reload the library to check what was saved before editing again.';
    case 'read-only': return 'The library is read-only.';
    case 'details-changed': return 'These details changed in another window. Copy your draft, then cancel to review the saved version.';
    case 'collection-not-found':
    case 'collection-unavailable':
    case 'collection-tombstoned': return 'That collection is no longer available. Choose another one.';
    case 'conflict': return 'The library changed. Check the latest details before saving again.';
    default: return 'Could not save this change. Check the details and reload the library.';
  }
}

export interface ViewSelection {
  readonly query: string;
  readonly collectionId: CollectionId | null;
  readonly selectedId: ReferenceId | null;
  readonly filters?: LibraryFilters;
}

const RIGHTS_LABELS: Record<RightsStatus, string> = {
  permitted: 'Publishable', restricted: 'Restricted', unknown: 'Rights unknown',
};

const CLAIM_LABELS: Record<ClaimLevel, string> = {
  'agent-reported': 'Agent-reported', observed: 'Observed', 'owner-judged': 'Owner-judged',
};

export function sourceLabel(record: Pick<ReferenceRecord, 'source'>): string {
  const { source } = record;
  if (source.kind === 'url') {
    const url = new URL(source.url);
    return `${url.host}${url.pathname === '/' ? '' : url.pathname}`;
  }
  return `${source.appName} · ${platformName(source.platform)}${source.screen === null ? '' : ` · ${source.screen}`}`;
}

/** Group by canonical app or site identity, never by a potentially edited screen title. */
function sourceGroup({ source }: ReferenceRecord) {
  if (source.kind === 'url') {
    const url = new URL(source.url);
    return { key: url.origin, name: url.host };
  }
  return { key: `${source.platform}:${source.appId}`, name: `${source.appName} · ${platformName(source.platform)}` };
}

function bannerFor(access: LibraryAccess): string | null {
  switch (access.mode) {
    case 'writable': return null;
    case 'fenced': return 'A save may or may not have completed. Reload to read the saved library before editing again.';
    case 'read-only':
      if (access.reason === 'future-schema') return 'This library was saved by a newer HQ version. It is open read-only and will not be changed.';
      if (access.reason === 'storage-read-only') return 'Storage is read-only. Changes cannot be saved.';
      return 'The saved library could not be read. It is open read-only and has not been repaired or changed.';
  }
}

export function buildLibraryView(
  state: LibraryState, access: LibraryAccess, selection: ViewSelection, currentProject: ProjectRef | null,
  options: LibraryViewOptions = {},
): LibraryViewModel {
  const queued = new Set<string>(options.queuedForTaste ?? []);
  const liveCollections = Object.values(state.collections).filter((collection) => collection.tombstonedAt === null && collection.id !== STARRED_ID)
    .sort((a, b) => a.name.localeCompare(b.name) || a.id.localeCompare(b.id));
  const collectionId = selection.collectionId !== null && liveCollections.some((item) => item.id === selection.collectionId)
    ? selection.collectionId : null;
  const live = (id: ReferenceId) => state.references[id]?.tombstonedAt === null;
  const records = Object.values(state.references).filter((record) => record.tombstonedAt === null);
  const favorites = state.collections[STARRED_ID];
  const stars = new Set(favorites?.tombstonedAt === null ? favorites.referenceIds.filter(live) : []);
  const inProject = new Set(Object.values(state.uses)
    .filter((use) => use.tombstonedAt === null && use.projectId === currentProject?.id).map((use) => use.referenceId));
  const groups = new Map<string, { key: string; name: string; count: number }>();
  for (const record of records) {
    const group = sourceGroup(record);
    const entry = groups.get(group.key);
    if (entry) entry.count += 1;
    else groups.set(group.key, { ...group, count: 1 });
  }
  const sources = [...groups.values()].sort((a, b) => a.name.localeCompare(b.name) || a.key.localeCompare(b.key));
  const filters = selection.filters ?? ALL_FILTERS;
  const query = parseSearchText(selection.query);
  const results = searchReferences(state, { ...query, collectionId }).filter((record) => {
    if (filters.type === 'apps' && record.source.kind !== 'app') return false;
    if (filters.type === 'sites' && (record.source.kind !== 'url' || record.kind === 'link')) return false;
    if (filters.type === 'links' && record.kind !== 'link') return false;
    if (filters.source && sourceGroup(record).key !== filters.source) return false;
    if (filters.pattern && !record.tags.some((tag) => tag === filters.pattern)) return false;
    if (filters.starred && !stars.has(record.id)) return false;
    return !filters.inProject || inProject.has(record.id);
  });
  const cardFor = (record: ReferenceRecord): ReferenceCard => {
    const evidence = describeEvidence(record);
    const group = sourceGroup(record);
    const image = record.asset !== null && record.asset.mediaType.startsWith('image/');
    return {
      id: record.id,
      title: record.title,
      sourceLabel: sourceLabel(record),
      sourceKey: group.key, sourceName: group.name,
      origin: record.kind === 'link' ? 'Link only' : record.tags.some((tag) => tag === 'sample') ? 'Sample' : 'Imported',
      starred: stars.has(record.id),
      evidenceLabel: evidence.label,
      caveat: evidence.caveat,
      isNativeExecution: evidence.isNativeExecution,
      rights: { status: record.rights.status, label: RIGHTS_LABELS[record.rights.status], publishable: isPublishPermitted(record) },
      tags: record.tags,
      capturedAt: record.capturedAt,
      thumbnail: image ? { digest: record.asset!.digest, w: record.asset!.w, h: record.asset!.h, presentation: thumbnailPresentation(record.source, record.asset!.w, record.asset!.h) } : null,
      usedInCurrentProject: inProject.has(record.id),
      queuedForTaste: queued.has(record.id),
      selected: record.id === selection.selectedId,
    };
  };
  const cards = results.map(cardFor);
  const selected = selection.selectedId === null ? undefined : state.references[selection.selectedId];
  const totalLive = records.length;
  return {
    totalLive,
    query: selection.query,
    filters, sources, patterns: tagCounts(state).filter(({ tag }) => tag !== 'sample'), starCount: stars.size,
    filtered: selection.query !== '' || collectionId !== null || filters.type !== 'all' || !!filters.source
      || !!filters.pattern || filters.starred || filters.inProject,
    collections: liveCollections.map((collection) => ({
      id: collection.id, name: collection.name, selected: collection.id === collectionId,
      count: collection.referenceIds.filter(live).length,
      containsDetail: selected !== undefined && collection.referenceIds.includes(selected.id),
    })),
    allSelected: collectionId === null,
    cards,
    // Removing a star or membership can hide the open card. Keep its exact image and actions until Back.
    detail: selected === undefined || selected.tombstonedAt !== null ? null : detailFor(state, selected, cardFor(selected)),
    emptyMessage: cards.length > 0 ? null
      : totalLive === 0 ? 'No references yet. Imported screenshots, recordings, prototypes and native captures appear here.'
        : 'No references match these filters.',
    banner: bannerFor(access),
    canEdit: access.mode === 'writable',
    currentProject,
  };
}

function detailFor(state: LibraryState, record: ReferenceRecord, card: ReferenceCard): ReferenceDetail {
  const evidence = describeEvidence(record);
  const provenance = [
    { term: 'Source', value: record.source.kind === 'url' ? record.source.url : sourceLabel(record) },
    { term: 'Kind', value: record.kind === 'link' ? 'Saved link' : record.kind },
    { term: 'Evidence', value: evidence.caveat === null ? evidence.label : `${evidence.label} — ${evidence.caveat}` },
    { term: record.kind === 'link' ? 'Saved' : 'Captured', value: `${record.capturedAt} (${CLAIM_LABELS[record.capturedBy]})` },
    {
      term: 'Rights',
      value: `${RIGHTS_LABELS[record.rights.status]}${record.rights.basis === null ? '' : ` — ${record.rights.basis}`} (${CLAIM_LABELS[record.rights.setBy]})`,
    },
  ];
  if (record.rights.attribution !== null) provenance.push({ term: 'Attribution', value: record.rights.attribution });
  if (record.source.kind === 'app') provenance.push({ term: 'App ID', value: record.source.appId });
  if (record.asset !== null) {
    const { w, h, mediaType, bytes } = record.asset;
    provenance.push({ term: 'Asset', value: `${mediaType}${w && h ? ` · ${w} × ${h}` : ''} · ${bytes} bytes` });
    provenance.push({ term: 'Digest', value: record.asset.digest });
  }
  if (record.nativeEvidence !== null) {
    provenance.push({ term: 'Build', value: `${record.nativeEvidence.buildRef} (${CLAIM_LABELS[record.nativeEvidence.claim]})` });
  }
  return {
    id: record.id, title: record.title, notes: record.notes, card, provenance,
    url: record.source.kind === 'url' ? record.source.url : null,
    usedIn: usesForReference(state, record.id).map((use) => use.viewId === null ? use.projectId : `${use.projectId} / ${use.viewId}`),
  };
}

export interface LightboxPosition {
  /** 1-based position among the references currently shown. */
  readonly position: number;
  readonly total: number;
  readonly previous: ReferenceId | null;
  readonly next: ReferenceId | null;
}

/** Where a reference sits among the shown cards, for the lightbox's previous and next. Null when it is not shown. */
export function lightboxPosition(cards: readonly Pick<ReferenceCard, 'id'>[], id: ReferenceId | null): LightboxPosition | null {
  const index = id === null ? -1 : cards.findIndex((card) => card.id === id);
  if (index < 0) return null;
  return { position: index + 1, total: cards.length, previous: cards[index - 1]?.id ?? null, next: cards[index + 1]?.id ?? null };
}

/**
 * Roving focus for a wrapping grid: the index to focus after `key`, or null when the key is not a grid key.
 * Down from a column with no item below (a short last row) lands on the last item.
 */
export function gridFocusTarget(key: string, index: number, count: number, columns: number): number | null {
  if (count <= 0) return null;
  const last = count - 1;
  const width = Math.max(1, Math.floor(columns));
  switch (key) {
    case 'ArrowLeft': return Math.max(0, index - 1);
    case 'ArrowRight': return Math.min(last, index + 1);
    case 'ArrowUp': return index - width >= 0 ? index - width : index;
    case 'ArrowDown':
      if (index + width <= last) return index + width;
      return Math.floor(index / width) < Math.floor(last / width) ? last : index;
    case 'Home': return 0;
    case 'End': return last;
    default: return null;
  }
}
