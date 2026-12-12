import { persist, type StoragePort } from '../state';

/** Versioned so a later palette can ignore, or migrate, what this one wrote. Ids only: never titles, queries or data. */
export const PALETTE_RECENTS_KEY = 'hq.palette.recents.v1';
export const PALETTE_RECENTS_LIMIT = 4;

/** Rows that are search results or a search fallback are about what the user typed, not a command to repeat. */
export const isRecentable = (id: string): boolean => !id.startsWith('result:') && !id.startsWith('search:') && !id.startsWith('recent:');

export function parseRecents(raw: string | null): string[] {
  if (raw === null) return [];
  try {
    const value: unknown = JSON.parse(raw);
    if (!Array.isArray(value)) return [];
    const seen = new Set<string>();
    for (const entry of value) if (typeof entry === 'string' && entry.length > 0 && entry.length <= 200 && isRecentable(entry)) seen.add(entry);
    return [...seen].slice(0, PALETTE_RECENTS_LIMIT);
  } catch { return []; }
}

export function readRecents(storage: StoragePort | undefined): string[] {
  if (!storage) return [];
  try { return parseRecents(storage.getItem(PALETTE_RECENTS_KEY)); } catch { return []; }
}

/** The list with `id` moved to the front; the same array when nothing needs to change. */
export function rememberCommand(recents: readonly string[], id: string): readonly string[] {
  if (!isRecentable(id) || recents[0] === id) return recents;
  return [id, ...recents.filter(entry => entry !== id)].slice(0, PALETTE_RECENTS_LIMIT);
}

/** False when storage refused the write; recents then last for the session only. */
export function writeRecents(storage: StoragePort | undefined, recents: readonly string[]): boolean {
  return storage ? persist(storage, PALETTE_RECENTS_KEY, JSON.stringify(recents)) : false;
}
