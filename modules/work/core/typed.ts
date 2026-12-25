// Text typed on a card (its title, area and notes) until the Planner has it. There is one copy of it, here, kept on
// this device with the queue: the queue, a lost request and a conflict never hold the person's text for them, so none
// of them can lose it or send an earlier version.
//
// The rule: typed text goes away only in `settle`, when the Planner confirmed exactly that text or the person
// discarded it. Not on a Check, an Apply, Stop tracking, a refresh or a restart, nor because it equals a stored value.
// It is sent when the person leaves the field or stops typing. Text this HQ found on the device when it opened may be an
// earlier version, sent already, or typed in another window right now, so it waits until the person sends or changes it.
// Only if the Planner turns out to hold it already is there nothing left to ask.

export const TEXT_FIELDS = ['title', 'area', 'notes'] as const;
export type TextField = (typeof TEXT_FIELDS)[number];

export interface TypedText {
  itemId: string;
  field: TextField;
  /** The text as it is now. */
  text: string;
  /**
   * What the field held when this was typed over it. Another value in the Planner means it changed elsewhere. Null when
   * that is not known (text from an older or damaged file): then the person chooses.
   */
  base: string | null;
  /** The text as the person last left the field, until a request carries it. It is sent only while it is still the text. */
  asked?: string;
  /** The text as this HQ found it on the device. While it still is the text, it is sent only when the person says so. */
  kept?: string;
}

/** What is stored of it. Nothing says what the person last asked for: after a restart they are asked. */
export const storedText = ({ itemId, field, text, base }: TypedText): TypedText => ({ itemId, field, text, base });
/** Found on this device, and the person has neither sent nor changed it since. */
export const isKept = ({ text, kept }: TypedText) => kept === text;

/** A text field as shown, where null is ''. */
export const shownText = (value: unknown) => (value ?? '') as string;
/** Shown text as the Planner holds it. */
export const textValue = (field: TextField, text: string) => (field === 'area' && !text.trim() ? null : text);

/** `changed` runs after every change, before the listeners. */
export function createTypedTexts(changed: () => void) {
  /** Two windows can leave text for the same field. The first is the field's text; the next follows once it is settled. */
  let all: readonly TypedText[] = [];
  let current: readonly TypedText[] = [];
  const listeners = new Set<() => void>();
  const is = (itemId: string, field: TextField) => (entry: TypedText) => entry.itemId === itemId && entry.field === field;
  const update = (next: readonly TypedText[]) => {
    all = next;
    current = next.filter((entry) => next.find(is(entry.itemId, entry.field)) === entry);
    changed();
    for (const listener of listeners) listener();
  };
  const get = (itemId: string, field: TextField) => all.find(is(itemId, field));
  const put = (entry: TypedText) => {
    const held = get(entry.itemId, entry.field);
    update(held ? all.map((other) => (other === held ? entry : other)) : [...all, entry]);
  };
  return {
    /** The text of each field that has some. */
    list: () => current,
    /** Everything to keep on this device. */
    stored: () => all,
    get,
    put,
    /** Text found on this device. */
    restore: (entries: readonly TypedText[]): void => update([...all, ...entries.map((entry) => ({ ...entry, kept: entry.text }))]),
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
