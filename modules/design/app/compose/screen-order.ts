import type { ScreenCollection, ScreenLibraryTransport, ScreenRelease, ScreenReleaseQuery, ScreenReleaseResult } from '@hq/contracts/catalog';
import type { VersionRecord } from '../../projects/src/content.ts';
import type { VersionId, ViewId } from '../../projects/src/ids.ts';
import type { WorkspaceDocuments } from '../storage/index.ts';
import { authoringDigest, sameCanonical } from './canonical.ts';

export class StaleScreenRead extends Error {}

type Entry = { versionId: string; id: string; order: string };

// Match the reader's single visible segment rule at the workspace and IPC boundaries.
function validOrder(value: unknown): value is string {
  return typeof value === 'string' && value.length > 0 && value.length <= 255 && value.trim() === value
    && !value.startsWith('.') && !value.endsWith('.') && !value.includes('..') && !/[\\/:%?#\p{C}\uFFFD]/u.test(value);
}

function readEntries(value: unknown, scope: string, revision: number, heads: Set<string>) {
  const entries = new Map<string, Entry>();
  if (!value || typeof value !== 'object' || Object.keys(value).length !== 4 || !('version' in value) || value.version !== 1
    || !('scope' in value) || value.scope !== scope || !('base' in value) || typeof value.base !== 'number'
    || !Number.isSafeInteger(value.base) || value.base < 0 || value.base > revision
    || !('items' in value) || !Array.isArray(value.items)) return null;
  for (const item of value.items) {
    if (!item || typeof item !== 'object' || Object.keys(item).length !== 3
      || typeof item.versionId !== 'string' || !/^build-[a-f0-9]{64}$/u.test(item.versionId)
      || typeof item.id !== 'string' || !/^studio-screen-[a-f0-9]{64}$/u.test(item.id) || !validOrder(item.order)
      || entries.has(item.versionId)) return null;
    // Another window can still win the content CAS on this base. Retain its proposals until the base advances.
    const { versionId, id, order } = item;
    if (value.base === revision || heads.has(versionId)) entries.set(versionId, { versionId, id, order });
  }
  return entries;
}

export async function releaseOrders(records: WorkspaceDocuments, source: ScreenLibraryTransport, project: string,
  collection: ScreenCollection, revision: string | null, heads: ReadonlyMap<ViewId, VersionRecord>,
  releases: readonly { id: string; head?: VersionRecord }[],
  sameSlot: (head: VersionRecord, screen: ScreenRelease) => Promise<boolean>) {
  const scope = (await authoringDigest([project, collection.folderId, collection.id])).slice(7);
  const key = 'design/projects/screen-order/' + scope;
  const doc = await records.getDocument(key);
  const base = revision === null ? 0 : Number(revision);
  const headIds = new Set<string>(Array.from(heads.values(), head => head.id));
  const entries = doc ? readEntries(doc.value, scope, base, headIds) : new Map<string, Entry>();
  if (!entries) return null;
  const verified = new Map<VersionId, ScreenRelease | undefined>();
  const screens: ScreenReleaseQuery[] = [];
  for (const { id, head } of releases) {
    // Bind the saved handle to the actual immutable capture. Main independently verifies its build and filename.
    if (head && !verified.has(head.id)) {
      const entry = entries.get(head.id);
      verified.set(head.id, entry && await sameSlot(head, entry) ? { id: entry.id, order: entry.order } : undefined);
    }
    const saved = head && verified.get(head.id);
    screens.push(saved ? { id, saved } : { id });
  }
  const result = await source.call('studio.order', { screens });
  if (!result.ok && result.kind === 'stale') throw new StaleScreenRead('Release order changed.');
  if (!result.ok || !Array.isArray(result.value) || result.value.length !== screens.length) throw Error('Release order unavailable.');
  const orders = new Map<string, ScreenReleaseResult>();
  for (const [index, query] of screens.entries()) {
    const item = result.value[index];
    if (!item || item.id !== query.id || !/^studio-screen-[a-f0-9]{64}$/u.test(item.id)
      || !validOrder(item.order) || (item.comparison !== null && (!query.saved || ![-1, 0, 1].includes(item.comparison)))) {
      throw Error('Invalid release order.');
    }
    orders.set(item.id, item);
  }

  // Prepare before publishing content, including when a previous client saved the head without this record.
  // A lost reply or a losing writer leaves inert entries. Only a matching project head can activate one.
  const prepare = async (next: ReadonlyMap<VersionId, ScreenRelease>, check?: () => Promise<void>) => {
    let changed = false;
    for (const [versionId, screen] of next) {
      const entry = { versionId, id: screen.id, order: screen.order };
      if (entries.has(versionId) && sameCanonical(entries.get(versionId), entry)) continue;
      entries.set(versionId, entry);
      changed = true;
    }
    if (!changed) return;
    await check?.();
    const value = { version: 1, scope, base, items: [...entries.values()] };
    const written = await records.putDocument(key, value, { expectedRevision: doc?.revision ?? null });
    if (written.revision !== (doc?.revision ?? 0) + 1 || !sameCanonical(value, written.value)) throw Error('Unconfirmed screen order.');
  };
  return { orders, prepare };
}
