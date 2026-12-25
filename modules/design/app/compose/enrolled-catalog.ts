import { LOCAL_HOST_ID } from '../../discovery/src/adapters/local-directory.ts';
import { EMPTY_CATALOG, initialSource, LIMITS, type CatalogRecord, type CatalogState, type SourceState } from '../../discovery/src/catalog.ts';
import { isBoundedText, isoFromMs, isoTime, type HostId, type SourceEnrollment } from '../../discovery/src/contract.ts';
import { deriveSourceProjectId } from '../../discovery/src/identity.ts';
import type { SourceCatalogItem as ListedItem } from '@hq/contracts/catalog';

export interface EnrolledCatalog {
  readonly status: 'loading' | 'ready' | 'partial' | 'unavailable';
  readonly catalog: CatalogState;
  readonly enrollments: readonly SourceEnrollment[];
}

export const PENDING_CATALOG: EnrolledCatalog = { status: 'loading', catalog: EMPTY_CATALOG, enrollments: [] };

export const ENROLLED_LABELS = {
  'gallery-index': { label: 'Gallery', fake: false },
  'jones-project': { label: 'Jones', fake: false },
};

function visibleText(value: unknown, limit: number): value is string {
  return isBoundedText(value, limit) && !/(?:\/\/|\\|(?:https?|file|data|javascript):|www\.)/iu.test(value);
}

type ListedStatus = Exclude<SourceState['status'], 'never'>;
interface VerifiedRow {
  readonly record: CatalogRecord;
  readonly enrollment: SourceEnrollment;
  readonly freshness: ListedStatus;
  readonly scope: string;
}

function status(value: string): ListedStatus | null {
  switch (value) {
    case 'ready': case 'fresh': return 'fresh';
    case 'stale': case 'partial': case 'timeout': case 'error': case 'offline': return value;
    case 'unavailable': return 'offline';
    default: return null;
  }
}

async function project(item: ListedItem, now: number): Promise<VerifiedRow | { withdrawn: string } | null> {
  const { entry, generation = null, lastSuccessAt = null } = item;
  const { hostId, rootId, relativePath, sourceProjectId, displayName, revision } = entry;
  const kind = entry.metadata.sourceKind;
  if (entry.metadata.kind === 'synthetic' || (kind !== 'gallery-index' && kind !== 'jones-project')
    || !visibleText(hostId, 160) || !visibleText(rootId, 160) || !visibleText(displayName, 160)
    || !/^[a-zA-Z0-9_-]+(?:\/[a-zA-Z0-9_-]+)?$/u.test(relativePath)
    || (generation !== null && (!Number.isSafeInteger(generation) || generation < 0))) return null;
  const reported = status(item.freshness);
  if (await deriveSourceProjectId(hostId, rootId, relativePath) !== sourceProjectId) return null;
  if (!reported) return { withdrawn: sourceProjectId };
  const observed = lastSuccessAt === null ? null : isoTime(lastSuccessAt);
  // 'ready' describes the last completed read. Without its date a saved snapshot may already be old.
  const freshness = reported === 'fresh' && (!observed || now - Date.parse(observed) > 15 * 60_000) ? 'stale' : reported;
  // Only a gallery is published separately from the read. Its age is the age of what it published.
  const published = kind === 'gallery-index' ? { publishedAt: item.publishedAt ? isoTime(item.publishedAt) : null } : {};
  // Launch addresses, routes, remotes and thumbnail references stay outside the browsing projection.
  const record: CatalogRecord = {
    entry: {
      hostId, rootId, relativePath, sourceProjectId, displayName, repoIdentity: { localOnly: entry.repoIdentity.localOnly === true },
      metadata: { sourceKind: kind }, previews: [],
      ...(visibleText(revision, 300) ? { revision } : {}),
    },
    freshness: { generation, lastSuccessAt: observed, status: freshness, ...published },
  };
  const enrollment: SourceEnrollment = {
    hostId, adapterKey: kind, enrolledAt: isoFromMs(now),
    label: visibleText(item.hostLabel, 160) ? item.hostLabel : ENROLLED_LABELS[kind].label,
  };
  return { enrollment, record, freshness, scope: JSON.stringify([hostId, rootId]) };
}

/** A successful list replaces the inventory. The registry already retains rows on partial scans. */
export async function indexEnrolled(items: readonly ListedItem[], now: number, previous: ReadonlyMap<string, number>, signal: AbortSignal) {
  if (!Array.isArray(items) || items.length > LIMITS.entriesPerSnapshot * 32) throw new Error('Invalid source inventory.');
  const generations = new Map(previous);
  const hosts = new Map<HostId, SourceEnrollment>();
  const sources = new Map<HostId, SourceState>();
  const records = new Map<string, CatalogRecord>();
  const verified = new Map<string, VerifiedRow | null>();
  let partial = false;
  // Bound concurrent identity checks even for a large registry. A bad row must not hide other sources.
  for (let offset = 0; offset < items.length; offset += 64) {
    signal.throwIfAborted();
    const batch = items.slice(offset, offset + 64);
    const rows = await Promise.all(batch.map(async (item) => {
      if (item?.entry?.hostId === LOCAL_HOST_ID || item?.project) return;
      return project(item, now).catch(() => null);
    }));
    for (const row of rows) {
      if (row === undefined) continue;
      if (!row) { partial = true; continue; }
      if ('withdrawn' in row) { verified.set(row.withdrawn, null); continue; }
      const id = row.record.entry.sourceProjectId;
      verified.set(id, verified.has(id) ? null : row);
      const generation = row.record.freshness.generation;
      if (generation !== null) generations.set(row.scope, Math.max(generations.get(row.scope) ?? 0, generation));
    }
  }
  // Apply the same high-water mark to every row, irrespective of the order returned by the host.
  for (const row of verified.values()) {
    if (!row) { partial = true; continue; }
    const { enrollment, record, freshness, scope } = row;
    const { hostId, sourceProjectId } = record.entry;
    const { generation, lastSuccessAt, publishedAt } = record.freshness;
    if (generation !== (generations.get(scope) ?? null)) { partial = true; continue; }
    const known = hosts.get(hostId);
    if (known && (known.adapterKey !== enrollment.adapterKey || known.label !== enrollment.label)) { partial = true; continue; }
    hosts.set(hostId, enrollment);
    const prior = sources.get(hostId);
    sources.set(hostId, {
      ...initialSource(hostId), status: prior && prior.status !== freshness ? 'partial' : freshness,
      generation: prior && prior.generation !== generation ? null : generation,
      lastSuccessAt: prior && prior.lastSuccessAt !== lastSuccessAt ? null : lastSuccessAt,
      ...(publishedAt === undefined ? {} : { publishedAt }),
    });
    records.set(sourceProjectId, record);
  }
  const snapshot: EnrolledCatalog = {
    status: partial ? 'partial' : 'ready', enrollments: [...hosts.values()],
    catalog: { sources: Object.fromEntries(sources), records: Object.fromEntries(records) },
  };
  return { snapshot, generations };
}
