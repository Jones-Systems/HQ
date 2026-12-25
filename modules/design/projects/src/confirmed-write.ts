import { stableStringify } from './content.ts';
import { StorageConflictError, type ProjectStoragePort } from './contract.ts';

/** The save may have landed: its reply was lost and it could not be read back. */
export class UnconfirmedSaveError extends Error {
  constructor() {
    super('HQ could not confirm whether it was saved');
    this.name = 'UnconfirmedSaveError';
  }
}

/**
 * Storage for someone who is told whether their save worked. A failed reply does not say whether the write landed,
 * so the document is read back once: found, it is saved; unchanged, the original failure stands. No write is repeated.
 */
export function confirmSaves(storage: ProjectStoragePort): ProjectStoragePort {
  return {
    readDocument: (namespace, key) => storage.readDocument(namespace, key),
    async writeDocument(namespace, key, value, options) {
      try {
        return await storage.writeDocument(namespace, key, value, options);
      } catch (error) {
        // A conflict is a definite refusal: whatever is stored now is someone else's.
        if (error instanceof StorageConflictError) throw error;
        const stored = await storage.readDocument(namespace, key).catch(() => { throw new UnconfirmedSaveError(); });
        if ((stored?.revision ?? null) === options.expectedRevision) throw error;
        if (stored && stableStringify(stored.value) === stableStringify(value)) return { revision: stored.revision };
        throw new UnconfirmedSaveError();
      }
    },
  };
}
