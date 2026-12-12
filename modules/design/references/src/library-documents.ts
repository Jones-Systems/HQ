import type { LibraryState, ReferenceId } from './contract.ts';
import { LIBRARY_DOCUMENT_KEY, LINKS_DOCUMENT_KEY } from './contract.ts';
import type { Result } from './library.ts';
import { STARRED_ID } from './library.ts';
import type { LinkDocument } from './links.ts';
import { savedLink } from './links.ts';

export interface LibraryDocuments {
  readonly library: LibraryState;
  readonly overlay: LinkDocument;
}

export type LibraryKey = typeof LIBRARY_DOCUMENT_KEY | typeof LINKS_DOCUMENT_KEY;

function sameIds(a: readonly ReferenceId[], b: readonly ReferenceId[]): boolean {
  return a.length === b.length && a.every((id, index) => id === b[index]);
}

/**
 * Reducers replace rows and tombstone deletions. Route only the changed rows
 * to their durable owners. The port cannot atomically commit two documents.
 */
export function planLibraryWrite(
  current: LibraryDocuments, before: LibraryState, after: LibraryState,
): Result<{ key: LibraryKey; documents: LibraryDocuments } | null> {
  let { library, overlay } = current;
  const isLink = (id: ReferenceId) => after.references[id]?.kind === 'link';
  if (before.references !== after.references) {
    for (const row of Object.values(after.references)) {
      if (row === before.references[row.id]) continue;
      if (row.kind === 'link') overlay = { ...overlay, links: { ...overlay.links, [row.id]: savedLink(row) } };
      else library = { ...library, references: { ...library.references, [row.id]: row } };
    }
  }
  if (before.uses !== after.uses) {
    for (const row of Object.values(after.uses)) {
      if (row === before.uses[row.id]) continue;
      if (isLink(row.referenceId)) overlay = { ...overlay, uses: { ...overlay.uses, [row.id]: row } };
      else library = { ...library, uses: { ...library.uses, [row.id]: row } };
    }
  }
  if (before.collections !== after.collections) {
    for (const row of Object.values(after.collections)) {
      const { id, referenceIds } = row;
      if (row === before.collections[id]) continue;
      const base = library.collections[id];
      // Keep the original owner even after the first member leaves. Every
      // window must choose the same key for the first star, regardless of kind.
      if (overlay.collections[id] || (!base && (id === STARRED_ID || referenceIds.some(isLink)))) {
        overlay = { ...overlay, collections: { ...overlay.collections, [id]: row } };
        continue;
      }
      const captures = referenceIds.filter((member) => !isLink(member));
      const links = referenceIds.filter(isLink);
      if (!base || row.name !== base.name || row.description !== base.description || row.tombstonedAt !== base.tombstonedAt
        || row.createdAt !== base.createdAt || !sameIds(captures, base.referenceIds)) {
        library = { ...library, collections: { ...library.collections, [id]: { ...row, referenceIds: captures } } };
      }
      if (!sameIds(links, overlay.memberships[id] ?? [])) {
        const memberships = { ...overlay.memberships };
        if (links.length) memberships[id] = links;
        else delete memberships[id];
        overlay = { ...overlay, memberships };
      }
    }
  }
  if (library === current.library && overlay === current.overlay) return { ok: true, value: null };
  if (library !== current.library && overlay !== current.overlay) return { ok: false, code: 'split-write' };
  const key = library !== current.library ? LIBRARY_DOCUMENT_KEY : LINKS_DOCUMENT_KEY;
  return { ok: true, value: { key, documents: { library, overlay } } };
}
