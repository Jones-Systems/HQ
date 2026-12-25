import {
  changedElsewhere, stripDerived, TEXT_FIELDS,
  type Item, type ItemPatch, type PatchField, type PlanningDate, type TextField, type WorkStore, type WriteOutcome,
} from '../core';
import { reportWrite } from '../board/actions';
import type { Feedback } from '../board/feedback';
import type { DetailState } from './detail-state';

// Detail edits (RV-3). Every edit is saved at the item's confirmed revision, with the values it started from. A
// conflict is resolved the Planner's way: if the Planner's value of each edited field is still what the edit started
// from, the store re-applies the edit; otherwise the user chooses Keep mine or Use theirs. The store keeps typed text
// (core/typed.ts), so both act on the text as it is now.

/** The Planner's notes debounce: autosave this long after typing stops. */
export const NOTES_DEBOUNCE_MS = 1_200;

const FIELD_WORD: Record<PatchField, string> = {
  title: 'title', kind: 'kind', motivation: 'why', horizon: 'horizon', priority: 'priority', area: 'area',
  notes: 'notes', next_steps: 'checklist', references: 'links', dates: 'dates',
};

export function fieldWords(fields: readonly PatchField[]): string {
  const words = fields.map((field) => FIELD_WORD[field]);
  return words.length < 2 ? words.join('') : `${words.slice(0, -1).join(', ')} and ${words.at(-1)}`;
}

/** A field's write form, for comparison: dates lose their derived read-only members. */
export function writableValue(field: PatchField, value: unknown): unknown {
  return field === 'dates' && Array.isArray(value) ? (value as PlanningDate[]).map(stripDerived) : value;
}

function canonical(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(canonical);
  if (value && typeof value === 'object') {
    return Object.fromEntries(Object.keys(value).sort().map((key) => [key, canonical((value as Record<string, unknown>)[key])]));
  }
  return value;
}

export function sameValue(a: unknown, b: unknown): boolean {
  return JSON.stringify(canonical(a)) === JSON.stringify(canonical(b));
}

type Values = Partial<Record<PatchField, unknown>>;

export interface SaveOptions {
  /** Toast text on success, with Undo. Omitted for autosaved notes, whose undo stays on Ctrl/⌘+Z. */
  toast?: string;
  /** The values this edit started from; defaults to the ones the card shows now. */
  base?: Values;
}

export type Editor = ReturnType<typeof createEditor>;

export function createEditor(store: WorkStore, feedback: Feedback, detail: DetailState, itemId: string) {
  /** The values the card shows now: the Planner's, with every outstanding change to them. */
  const shownValues = (fields: readonly PatchField[]): Values => {
    const item: Item | undefined = store.getState().items.find((candidate) => candidate.id === itemId);
    return Object.fromEntries(fields.map((field) => [field, item && writableValue(field, item[field])]));
  };

  async function save(patch: ItemPatch, options: SaveOptions = {}): Promise<WriteOutcome> {
    const fields = Object.keys(patch) as PatchField[];
    const base = options.base ?? shownValues(fields);
    const outcome = await store.patch(itemId, patch, undefined, base);
    const open = detail.conflict(itemId);
    if (outcome.status === 'failed' && outcome.error.kind === 'revision_conflict') {
      const { current } = outcome.error;
      const changed = fields.filter((field) => !sameValue(writableValue(field, current[field]), writableValue(field, base[field])));
      if (changed.length) {
        // A choice still open for another field stays open beside this one.
        detail.setConflict(itemId, { fields: [...new Set([...(open?.fields ?? []), ...changed])], mine: { ...open?.mine, ...patch } });
        return outcome;
      }
    } else if (open && (outcome.status !== 'failed' || outcome.queued)) {
      // A newer edit was taken for these fields, so there is nothing left to choose for them.
      const left = open.fields.filter((field) => !fields.includes(field));
      if (!left.length) detail.clearConflict(itemId);
      else detail.setConflict(itemId, { fields: left, mine: Object.fromEntries(left.map((field) => [field, open.mine[field]])) as ItemPatch });
    }
    if (options.toast || outcome.status !== 'saved') reportWrite(feedback, outcome, options.toast ?? '');
    return outcome;
  }

  /** Reports a text save. A conflict shows on the card, and autosaved notes keep their undo on Ctrl/⌘+Z. */
  async function report(field: TextField, words: string, saving: Promise<WriteOutcome | null>): Promise<WriteOutcome | null> {
    const outcome = await saving;
    const shown = !outcome || (outcome.status === 'failed' && outcome.error.kind === 'revision_conflict') || (outcome.status === 'saved' && !words);
    if (!shown) reportWrite(feedback, outcome, `${words} ${FIELD_WORD[field]}`);
    return outcome;
  }

  /** The text fields that wait for the user's choice. */
  const textConflicts = (): TextField[] => TEXT_FIELDS.filter((field) => {
    const entry = store.typed.get(itemId, field);
    return entry && changedElsewhere(store.getState(), entry);
  });

  return {
    save,
    flushText: (field: TextField): Promise<WriteOutcome | null> => report(field, field === 'notes' ? '' : 'Saved', store.saveText(itemId, field)),
    /** Keep mine: save the user's change, text as it is now, over the values the card shows now. */
    async keepMine(): Promise<void> {
      const open = detail.conflict(itemId);
      detail.clearConflict(itemId);
      await Promise.all([
        ...textConflicts().map((field) => report(field, 'Kept your', store.keepText(itemId, field))),
        ...(open ? [save(open.mine, { toast: `Kept your ${fieldWords(open.fields)}` })] : []),
      ]);
    },
    /** Use theirs: discard the user's change for those fields and show the Planner's value. Nothing is sent. */
    useTheirs(): void {
      detail.clearConflict(itemId);
      for (const field of textConflicts()) store.discardText(itemId, field);
    },
  };
}
