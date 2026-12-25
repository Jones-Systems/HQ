import { useSyncExternalStore } from 'react';
import type { ItemPatch, PatchField } from '../core';

// Open conflicts over a pick or a list live at module level, outside React, so a domain switch (which remounts the
// module) keeps them (RW-5, RV-6). Typed text is not here: the store keeps it, and works out its conflicts from the
// text as it is now.

export interface FieldConflict {
  fields: PatchField[];
  /** The user's change, sent by Keep mine. */
  mine: ItemPatch;
}

export interface DetailSnapshot {
  conflicts: Readonly<Record<string, FieldConflict>>;
}

export type DetailState = ReturnType<typeof createDetailState>;

export function createDetailState() {
  let snapshot: DetailSnapshot = { conflicts: {} };
  const listeners = new Set<() => void>();
  const update = (next: DetailSnapshot) => {
    snapshot = next;
    for (const listener of listeners) listener();
  };
  return {
    getState: (): DetailSnapshot => snapshot,
    subscribe(listener: () => void): () => void {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
    conflict: (itemId: string): FieldConflict | undefined => snapshot.conflicts[itemId],
    setConflict(itemId: string, conflict: FieldConflict): void {
      update({ conflicts: { ...snapshot.conflicts, [itemId]: conflict } });
    },
    clearConflict(itemId: string): void {
      const { [itemId]: _dropped, ...rest } = snapshot.conflicts;
      update({ conflicts: rest });
    },
  };
}

const shared = new Map<string, DetailState>();

/** One detail state per key for the session. */
export function sharedDetailState(key: string): DetailState {
  let state = shared.get(key);
  if (!state) shared.set(key, state = createDetailState());
  return state;
}

export function useDetailState(state: DetailState): DetailSnapshot {
  return useSyncExternalStore(state.subscribe, state.getState, state.getState);
}
