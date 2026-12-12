/**
 * Edits the board makes outside its own arrangement (a link written into a saved flow) share one Undo with the
 * arrangement's history. The arrangement keeps its own history; this log holds only the other store's entries, and each
 * entry remembers how many arrangement edits had been made when it happened (its marker). That is enough to know which is
 * newer, so a single Undo pops whichever came last across both, and a single Redo puts it back.
 *
 * Pure bookkeeping: the entries do their own work (`undo`, `redo`) and say whether it applied. An entry that can't apply,
 * because what it changed has moved on, reports why and stays where it is.
 */
export type ActionResult =
  | { readonly ok: true }
  | { readonly ok: false; readonly message: string; readonly open?: () => void };

export interface LoggedAction {
  /** For the toast and the live region, for example "linked Cart to Payment". */
  readonly summary: string;
  /** How many arrangement edits had been made when this happened. */
  readonly marker: number;
  readonly undo: () => Promise<ActionResult>;
  readonly redo: () => Promise<ActionResult>;
}

export type LogOutcome = { readonly kind: 'undid' | 'redid'; readonly action: LoggedAction } | { readonly kind: 'refused'; readonly action: LoggedAction; readonly message: string; readonly open?: () => void };

export interface ActionLog {
  push(action: LoggedAction): void;
  clearRedo(): void;
  /** Whether the newest thing that happened was a log entry rather than an arrangement edit. */
  canUndo(arrangementEdits: number): boolean;
  /** Whether the entry just undone is the next thing to redo, with no arrangement redo ahead of it. */
  canRedo(arrangementEdits: number): boolean;
  undo(arrangementEdits: number): Promise<LogOutcome | null>;
  redo(arrangementEdits: number): Promise<LogOutcome | null>;
  /** Undoes one particular entry (a toast's Undo), which may not be the newest. */
  undoEntry(action: LoggedAction): Promise<LogOutcome | null>;
  readonly size: () => number;
}

export const ACTION_LOG_LIMIT = 200;

export function createActionLog(): ActionLog {
  let done: LoggedAction[] = [];
  let undone: LoggedAction[] = [];

  const newest = (edits: number) => { const top = done.at(-1); return top !== undefined && top.marker >= edits ? top : null; };
  // At the same marker, the flow edit was made before the next undone arrangement edit.
  const nextBack = (edits: number) => { const top = undone.at(-1); return top !== undefined && top.marker === edits ? top : null; };

  async function run(action: LoggedAction, kind: 'undid' | 'redid'): Promise<LogOutcome> {
    const result = await (kind === 'undid' ? action.undo() : action.redo());
    if (!result.ok) return { kind: 'refused', action, message: result.message, ...(result.open ? { open: result.open } : {}) };
    return { kind, action };
  }

  return {
    clearRedo() { undone = []; },
    push(action) {
      done = [...done, action].slice(-ACTION_LOG_LIMIT);
      // A new edit ends the redo line, as it does in the arrangement's own history.
      undone = [];
    },
    canUndo: (edits) => newest(edits) !== null,
    canRedo: (edits) => nextBack(edits) !== null,
    async undo(edits) {
      const top = newest(edits);
      if (top === null) return null;
      const outcome = await run(top, 'undid');
      if (outcome.kind === 'undid') { done = done.filter((entry) => entry !== top); undone = [...undone, top]; }
      return outcome;
    },
    async redo(edits) {
      const top = nextBack(edits);
      if (top === null) return null;
      const outcome = await run(top, 'redid');
      if (outcome.kind === 'redid') { undone = undone.filter((entry) => entry !== top); done = [...done, top]; }
      return outcome;
    },
    async undoEntry(action) {
      if (!done.includes(action)) return null;
      const wasNewest = action === done.at(-1);
      const outcome = await run(action, 'undid');
      if (outcome.kind === 'undid') {
        done = done.filter((entry) => entry !== action);
        // Only the newest entry can be redone in order; an older one is simply gone from the line.
        if (wasNewest) undone = [...undone, action];
      }
      return outcome;
    },
    size: () => done.length,
  };
}
