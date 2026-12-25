// Text typed on a card (its title, area and notes) until the Planner has it. There is one copy of it, here, kept on
// this device with the queue: the queue, a lost request and a conflict never hold the person's text for them, so none
// of them can lose it or send an earlier version.
//
// The rule: typed text goes away only in `settle`, when the Planner confirmed exactly that text or the person
// discarded it. Not on a Check, an Apply, Stop tracking, a refresh or a restart, nor because it equals a stored value.

export const TEXT_FIELDS = ['title', 'area', 'notes'] as const;
export type TextField = (typeof TEXT_FIELDS)[number];

export interface TypedText {
  itemId: string;
  field: TextField;
  /** The text as it is now. */
  text: string;
  /** What the field held when this was typed over it. Another value in the Planner means it changed elsewhere. */
  base: string;
  /** The text as the person last left the field, until it is sent. */
  asked?: string;
}

/** A text field as shown, where null is ''. */
export const shownText = (value: unknown) => (value ?? '') as string;
/** Shown text as the Planner holds it. */
export const textValue = (field: TextField, text: string) => (field === 'area' && !text.trim() ? null : text);

/** `changed` runs after every change, before the listeners. */
export function createTypedTexts(changed: () => void) {
  let all: readonly TypedText[] = [];
  const listeners = new Set<() => void>();
  const is = (itemId: string, field: TextField) => (entry: TypedText) => entry.itemId === itemId && entry.field === field;
  const update = (next: readonly TypedText[]) => {
    all = next;
    changed();
    for (const listener of listeners) listener();
  };
  const get = (itemId: string, field: TextField) => all.find(is(itemId, field));
  const put = (entry: TypedText) => update([...all.filter((other) => !is(entry.itemId, entry.field)(other)), entry]);
  return {
    list: () => all,
    get,
    put,
    /** The only way typed text goes away. Text typed since the confirmed one stays, now typed over that. */
    settle(itemId: string, field: TextField, by: { confirmed: string } | 'discarded'): void {
      const entry = get(itemId, field);
      if (!entry) return;
      if (by === 'discarded' || by.confirmed === entry.text) update(all.filter((other) => other !== entry));
      else put({ ...entry, base: by.confirmed });
    },
    subscribe(listener: () => void): () => void {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
  };
}
