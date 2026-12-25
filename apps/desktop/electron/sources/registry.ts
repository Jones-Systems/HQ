import type { CatalogEntry, CatalogSnapshot, SourceStatus } from '@hq/contracts/catalog';
import { previewTarget } from '../preview/policy.js';

export interface Source extends SourceStatus {
  readonly base?: string;
  readonly snapshot?: CatalogSnapshot;
  readonly active: boolean;
}
export interface State { readonly schema: 'hq.sources/v2'; readonly sources: readonly Source[] }

export const MAX_ACTIVE = 32;
const MAX_REMOVED = 32;
// Match the read ceiling of the shared JSON store, including UTF-8 expansion.
export const MAX_REGISTRY_BYTES = 16 * 1024 * 1024;

export function galleryBase(value: unknown): URL | null {
  const target = previewTarget(value);
  return target && target.href.length <= 2048 && target.pathname.endsWith('/') && !target.search && !target.hash ? target : null;
}

function allowedAddress(source: Source, value: unknown): boolean {
  const target = previewTarget(value);
  if (!target) return false;
  // URL canonicalizes alternate IPv4 spellings and compresses IPv6 literals.
  const host = target.hostname.replace(/\.+$/, '');
  const local = /(^|\.)localhost$/.test(host) || ['localhost.localdomain', 'ip6-localhost', 'ip6-loopback'].includes(host)
    || /^127\.\d+\.\d+\.\d+$/.test(host) || host === '0.0.0.0'
    || ['[::]', '[::1]', '[::ffff:0:0]'].includes(host) || /^\[::(?:ffff:)?7f[0-9a-f]{2}:[0-9a-f]{1,4}\]$/.test(host);
  // A local gallery (including an explicit forward) authorizes only its own origin.
  // A Jones project cannot grant access to any listener on the viewing device.
  return !local || source.kind === 'local'
    || (source.kind === 'gallery' && galleryBase(source.base)?.origin === target.origin);
}

function holdPreview(entry: CatalogEntry, reason: string): CatalogEntry {
  const metadata = { ...entry.metadata };
  delete metadata.launchUrl;
  return { ...entry, metadata: { ...metadata, launchStatus: 'unavailable', holdReason: reason } };
}

function safeEntry(source: Source, entry: CatalogEntry): CatalogEntry {
  if (entry.metadata.detailsUrl !== undefined && !allowedAddress(source, entry.metadata.detailsUrl)) {
    const metadata = { ...entry.metadata };
    delete metadata.detailsUrl;
    entry = { ...entry, metadata };
  }
  if ((entry.metadata.launchUrl !== undefined || entry.metadata.launchStatus === 'available')
    && !allowedAddress(source, entry.metadata.launchUrl)) {
    return holdPreview(entry, 'This preview needs an address reachable from this device.');
  }
  return entry;
}

function belongsTo(source: Source, entry: CatalogEntry) {
  // Local host IDs span folder changes. Remote enrollments each own one host/root pair.
  return entry.hostId === source.hostId && (entry.rootId === source.rootId || (entry.rootId === undefined && source.kind !== 'local'));
}

export function mergeSnapshot(source: Source, snapshot: CatalogSnapshot): CatalogSnapshot {
  if (snapshot.hostId !== source.hostId || !Number.isSafeInteger(snapshot.generation)
    || (source.kind === 'local' ? snapshot.generation <= source.generation : snapshot.generation !== source.generation)
    || typeof snapshot.complete !== 'boolean' || typeof snapshot.observedAt !== 'string'
    || !snapshot.entries.every(entry => belongsTo(source, entry))) {
    throw Error('Catalog scope or generation changed');
  }
  const entries = snapshot.entries.map(entry => safeEntry(source, entry));
  if (snapshot.complete || !source.snapshot) return { ...snapshot, entries };
  const merged = new Map(source.snapshot.entries.map(entry => [entry.sourceProjectId,
    entry.metadata.launchStatus === 'available' ? holdPreview(entry, 'Preview not confirmed by the latest refresh.') : entry]));
  for (const entry of entries) merged.set(entry.sourceProjectId, entry);
  return { ...snapshot, entries: [...merged.values()] };
}

export function withoutInventory(source: Source, detail?: string): Source {
  const { snapshot, publishedAt, ...identity } = source;
  return { ...identity, state: 'unavailable', lastSuccessAt: null, detail };
}

function restore(source: Source): Source {
  const { snapshot } = source;
  if (!snapshot) {
    return ['ready', 'partial', 'stale'].includes(source.state)
      ? withoutInventory(source, 'Saved catalog unavailable. Refresh to reconnect.') : source;
  }
  // Older writers could attach a previous local folder's rows to a replacement.
  const entries = snapshot.entries.filter(entry => belongsTo(source, entry));
  if (snapshot.hostId !== source.hostId || (snapshot.entries.length && !entries.length)
    || !Number.isSafeInteger(snapshot.generation) || snapshot.generation > source.generation) {
    return withoutInventory(source, 'Saved catalog does not match this source. Refresh to reconnect.');
  }
  const state = snapshot.generation < source.generation && source.state !== 'unavailable' ? 'stale' : source.state;
  return { ...source, state, snapshot: { ...snapshot, entries: entries.map(entry => safeEntry(source, entry)) } };
}

export function boundedRegistry(state: State): State {
  if (state.schema !== 'hq.sources/v2' || !Array.isArray(state.sources)) throw Error('Registry unavailable');
  const ids = new Set<string>(), bindings = new Set<string>();
  for (const source of state.sources) {
    const binding = source.kind === 'gallery' ? galleryBase(source.base)?.href : source.hostId;
    if (!['gallery', 'jones', 'local'].includes(source.kind) || typeof source.active !== 'boolean'
      || ![source.sourceId, source.hostId, source.rootId].every(id => typeof id === 'string' && id)
      || !Number.isSafeInteger(source.generation) || source.generation < 0
      || (source.kind === 'local') !== (source.sourceId === 'local-catalog')
      || (source.kind === 'local') !== (source.hostId === 'laptop-local')
      || !binding || ids.has(source.sourceId) || bindings.has(binding)) throw Error('Registry unavailable');
    ids.add(source.sourceId);
    bindings.add(binding);
  }
  const active = state.sources.filter(source => source.active);
  if (active.length > MAX_ACTIVE) throw Error('Too many active sources');
  // Replacements append in removal order. Keep recent identities and generation
  // counters for explicit re-enrollment, never their revoked inventories.
  const removed = state.sources.filter(source => !source.active).slice(-MAX_REMOVED).map(source => withoutInventory(source));
  return { ...state, sources: [...active, ...removed] };
}

export function restoreRegistry(saved: State): State {
  const bounded = boundedRegistry(saved);
  return { ...bounded, sources: bounded.sources.map(restore) };
}
