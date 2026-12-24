import { stripDerived, type Item, type ItemPatch, type PatchField, type PlanningDate, type WorkStore, type WriteOutcome } from '../core';
import { reportWrite } from '../board/actions';
import type { Feedback } from '../board/feedback';
import { TEXT_FIELDS, type DetailState, type TextField } from './detail-state';

// Detail edits (RV-3). Every edit is a store.patch at the item's confirmed
// revision, with the values it started from. A conflict is resolved the
// Planner's way: if the Planner's value of each edited field is still what the
// edit started from, the edit is re-applied automatically; otherwise the user
// chooses Keep mine or Use theirs, and their text is never discarded silently.
//
// One card's saves run in order. While one is outstanding (sending, queued, or
// with a lost reply) the text typed since stays the user's own: an answer only
// moves the value that text started from, never the text.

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

const isText = (field: PatchField): field is TextField => (TEXT_FIELDS as readonly PatchField[]).includes(field);
/** A text field as shown, where null is ''. */
const display = (value: unknown) => (value ?? '') as string;
/** Shown text as the Planner holds it. */
const toValue = (field: TextField, text: string) => (field === 'area' && !text.trim() ? null : text);

const turns = new WeakMap<WorkStore, Map<string, Promise<unknown>>>();

/** Runs one card's saves in order, so each builds on what the one before it left, a conflict or a re-apply included. */
function inTurn<T>(store: WorkStore, itemId: string, save: () => Promise<T>): Promise<T> {
  const cards = turns.get(store) ?? new Map<string, Promise<unknown>>();
  turns.set(store, cards);
  const run = (cards.get(itemId) ?? Promise.resolve()).then(save);
  cards.set(itemId, run.catch(() => undefined));
  return run;
}

export function createEditor(store: WorkStore, feedback: Feedback, detail: DetailState, itemId: string) {
  /** The item as the card shows it: the Planner's copy with every outstanding change to it. */
  const shown = (): Item | undefined => store.getState().items.find((item) => item.id === itemId);

  const shownValues = (fields: readonly PatchField[]): Values => {
    const item = shown();
    return Object.fromEntries(fields.map((field) => [field, item && writableValue(field, item[field])]));
  };

  /** Sends one change. The store compares `base` right before it goes; a different value there becomes the user's choice. */
  async function send(patch: ItemPatch, base: Values, toast?: string): Promise<WriteOutcome> {
    const fields = Object.keys(patch) as PatchField[];
    for (let attempt = 0; ; attempt += 1) {
      const outcome = await store.patch(itemId, patch, undefined, base);
      if (outcome.status === 'failed' && outcome.error.kind === 'revision_conflict') {
        const { current } = outcome.error;
        store.dismissConflict(itemId);
        const holds = (field: PatchField, value: unknown) => sameValue(writableValue(field, current[field]), writableValue(field, value));
        const changed = fields.filter((field) => !holds(field, base[field]) && !holds(field, patch[field]));
        if (changed.length) {
          // A choice still open for another field stays open beside this one.
          const open = detail.conflict(itemId);
          detail.setConflict(itemId, {
            fields: [...new Set([...(open?.fields ?? []), ...changed])],
            mine: { ...open?.mine, ...patch },
            theirs: { ...open?.theirs, ...Object.fromEntries(changed.map((field) => [field, current[field]])) },
          });
          return outcome;
        }
        // A different field changed elsewhere: re-apply this edit at the current revision, as the Planner does.
        if (attempt === 0) continue;
      }
      if (toast || outcome.status !== 'saved') reportWrite(feedback, outcome, toast ?? '');
      return outcome;
    }
  }

  function save(patch: ItemPatch, options: SaveOptions = {}): Promise<WriteOutcome> {
    const base = options.base ?? shownValues(Object.keys(patch) as PatchField[]);
    return inTurn(store, itemId, () => send(patch, base, options.toast));
  }

  /** The exact value of a text field that this outcome's request carried or saved; undefined when nothing took it. */
  function taken(field: TextField, text: string, outcome: WriteOutcome): string | undefined {
    if (outcome.status === 'saved') return outcome.result.item ? display(outcome.result.item[field]) : text;
    const { queued, unconfirmed } = store.getState();
    const entry = outcome.status === 'unconfirmed' ? unconfirmed.find(({ requestId }) => requestId === outcome.requestId)
      : queued.find(({ queueId }) => queueId === outcome.queued?.queueId);
    if (entry?.write.op === 'patch') return display(entry.write.patch[field]);
    return outcome.status === 'unconfirmed' || outcome.queued ? text : undefined;
  }

  /** After a send: text the store now holds is no longer the card's to hold. Text typed since stays, on top of it. */
  function settleText(field: TextField, text: string, outcome: WriteOutcome): void {
    const value = taken(field, text, outcome);
    const now = detail.buffer(itemId, field);
    if (value === undefined || !now) return;
    if (outcome.status === 'unconfirmed') detail.setBuffer(itemId, field, { ...now, sent: { requestId: outcome.requestId, text, value } });
    else if (now.text === text) detail.clearBuffer(itemId, field);
    else detail.setBuffer(itemId, field, { text: now.text, base: value });
  }

  /**
   * Sends a text buffer if it holds something new. If the field no longer holds what the edit started from, nothing is
   * sent and the conflict is shown instead, so another device's text is never overwritten silently.
   */
  async function flushTextNow(field: TextField): Promise<WriteOutcome | null> {
    const buffer = detail.buffer(itemId, field);
    const item = shown();
    if (!buffer || !item) return null;
    const { text, sent } = buffer;
    const unknown = !!sent && store.getState().unconfirmed.some(({ requestId }) => requestId === sent.requestId);
    // Sent already: only a Check may find out whether it was saved.
    if (unknown && text === sent.text) return null;
    const saved = !!sent && store.wasSaved(sent.requestId);
    const base = sent && (unknown || saved) ? sent.value : buffer.base;
    if (text === display(item[field]) || text === base || (saved && text === sent.text)) {
      detail.clearBuffer(itemId, field);
      return null;
    }
    if (sent && !unknown) detail.setBuffer(itemId, field, { text, base });
    const outcome = await send({ [field]: toValue(field, text) }, { [field]: toValue(field, base) }, field === 'notes' ? undefined : `Saved ${FIELD_WORD[field]}`);
    settleText(field, text, outcome);
    return outcome;
  }

  return {
    save,
    flushText: (field: TextField): Promise<WriteOutcome | null> => inTurn(store, itemId, () => flushTextNow(field)),
    /** Keep mine: send the user's change, with any text typed since, over the values the card shows now. */
    async keepMine(): Promise<WriteOutcome | null> {
      const conflict = detail.conflict(itemId);
      if (!conflict) return null;
      detail.clearConflict(itemId);
      const base = shownValues(Object.keys(conflict.mine) as PatchField[]);
      return inTurn(store, itemId, async () => {
        const typed = TEXT_FIELDS.flatMap((field) => {
          const buffer = field in conflict.mine ? detail.buffer(itemId, field) : undefined;
          return buffer ? [{ field, text: buffer.text }] : [];
        });
        const mine = { ...conflict.mine, ...Object.fromEntries(typed.map(({ field, text }) => [field, toValue(field, text)])) };
        const outcome = await send(mine, base, `Kept your ${fieldWords(conflict.fields)}`);
        for (const { field, text } of typed) settleText(field, text, outcome);
        return outcome;
      });
    },
    /** Use theirs: drop the user's unsent change for those fields and show the Planner's value. Nothing is sent. */
    useTheirs(): void {
      const conflict = detail.conflict(itemId);
      if (!conflict) return;
      detail.clearConflict(itemId);
      for (const field of conflict.fields) if (isText(field)) detail.clearBuffer(itemId, field);
    },
  };
}
