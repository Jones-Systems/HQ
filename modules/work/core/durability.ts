import type { PlannerPort, RecoveryIntent } from './port';
import type { QueuedWrite, UnconfirmedWrite } from './store';
import { shownText, TEXT_FIELDS, type TypedText } from './typed';
import { HQ_REFERENCES_FEATURE, STATUS_IDS, type Settings } from './types';
import { normalizeFields } from './validation';
import { canonicalText, type Values } from './values';

// Durable Work state (G1): the offline queue, the unconfirmed writes with the adapter's recorded intents, the text
// typed on cards that the Planner has not confirmed, and the HQ drafts, kept on this device through a persistence the
// production shell registers for the live Planner. One hub per persistence aggregates every store that uses it (several
// HQ projects share one Planner) into a single document. Nothing here talks to the Planner; the store decides what is
// queued, sent or restored.
//
// Nothing stored is thrown away. An entry that cannot be read is set aside in the document as it was, and what another
// window stored stays beside this window's own entries until they are restored.

/** A storage the shell provides. `load` resolves the last saved document (or null); `save` replaces it. */
export interface WorkPersistence { load(): Promise<unknown>; save(value: unknown): Promise<void> }

/** Every earlier HQ refuses a schema it does not know and then never saves, so it cannot drop what it cannot read. */
export const DURABLE_SCHEMA = 'hq.work-durable/v2';
/** Before typed text had its own entries: what people typed was inside the queued and unconfirmed writes. */
const SCHEMA_V1 = 'hq.work-durable/v1';

/** An unconfirmed write as stored: the write plus the adapter's recorded intent, taken when it became unconfirmed. */
export interface DurableUnconfirmed extends UnconfirmedWrite { intent: RecoveryIntent | null }

export interface DurableEntries { queued: QueuedWrite[]; unconfirmed: DurableUnconfirmed[]; typed: readonly TypedText[] }

/** What a store receives when it claims the stored entries; `damaged` counts the unreadable ones just set aside. */
export interface DurableRestore extends DurableEntries { damaged: number }

/** `ok`: the last save landed (or none was needed). `failed`: the last save failed, or the stored document was unreadable. */
export type DurableStatus = 'ok' | 'failed';

/** One store's connection to its hub. */
export interface DurableSlot {
  /** Waits for the load. The first store to claim receives the stored entries; later ones receive none. */
  claim(): Promise<DurableRestore>;
  /** Replaces this store's entries and requests a save. */
  update(entries: DurableEntries): void;
  /** Requests a save and resolves once one holding the latest entries has settled, whether it succeeded or not. */
  settle(): Promise<void>;
  status(): DurableStatus;
  onStatus(listener: () => void): () => void;
}

/** The slot the capture lane adopts for HQ drafts. The first claimant receives the stored drafts. */
export interface DurableDrafts {
  claim(): Promise<unknown[]>;
  save(drafts: unknown[]): void;
  settle(): Promise<void>;
  status(): DurableStatus;
  onStatus(listener: () => void): () => void;
}

interface Contents extends DurableEntries { drafts: unknown[]; /** Unreadable entries, as they were. */ damaged: unknown[] }
interface Stored extends Contents { /** How many of `damaged` were found by this read. */ found: number }
const PARTS = ['queued', 'unconfirmed', 'typed', 'drafts', 'damaged'] as const;
const nothing = (): Contents => ({ queued: [], unconfirmed: [], typed: [], drafts: [], damaged: [] });

interface Hub {
  slot(): DurableSlot;
  drafts(): DurableDrafts;
}

let registered = new WeakMap<PlannerPort, WorkPersistence>();
let hubs = new WeakMap<WorkPersistence, Hub>();

/** Production shell: call before the first Work session for `port`; a store created for that port then uses it. */
export function registerWorkDurability(port: PlannerPort, persistence: WorkPersistence): void {
  registered.set(port, persistence);
}

/** The persistence registered for `port`, if any. */
export function registeredPersistence(port: PlannerPort): WorkPersistence | undefined {
  return registered.get(port);
}

/** A slot the capture lane can adopt later for HQ drafts: the first claimant receives the stored drafts. */
export function durableDrafts(port: PlannerPort): DurableDrafts | null {
  const persistence = registered.get(port);
  return persistence ? hubFor(persistence).drafts() : null;
}

/** Test seam: forget every registration and hub. */
export function resetWorkDurability(): void {
  registered = new WeakMap();
  hubs = new WeakMap();
}

/** A store's slot on the hub for `persistence`; the first caller's clock stamps the saved document. */
export function attachDurability(persistence: WorkPersistence, now: () => Date): DurableSlot {
  return hubFor(persistence, now).slot();
}

function hubFor(persistence: WorkPersistence, now: () => Date = () => new Date()): Hub {
  let hub = hubs.get(persistence);
  if (!hub) hubs.set(persistence, hub = createHub(persistence, now));
  return hub;
}

function createHub(persistence: WorkPersistence, now: () => Date): Hub {
  let status: DurableStatus = 'ok';
  /** False once a load could not be read: the hub then never saves, so it cannot overwrite what it could not read. */
  let writable = true;
  let loaded: Promise<void> | null = null;
  /** The stored document, until its entries and drafts are claimed. */
  let stored: Stored | null = null;
  let entriesClaimed = false;
  let draftsClaimed = false;
  const slots = new Set<DurableEntries>();
  const handles = new Set<{ drafts: unknown[] }>();
  const listeners = new Set<() => void>();
  /** Marks this window's saves, to tell one that was reported as failed but landed from another window's. */
  const writer = globalThis.crypto.randomUUID();
  /** This window's own part of the document, as it last read or saved it. */
  let known = keysOf(nothing());
  /** What another window has stored: kept in the document as it is, and restored by the next session. */
  let others = nothing();
  /** The last read held something that cannot be combined with this window's part, so the next save reads again first. */
  let apart = false;

  function setStatus(next: DurableStatus) {
    if (next === status) return;
    status = next;
    for (const listener of [...listeners]) listener();
  }

  function load(): Promise<void> {
    loaded ??= (async () => {
      let raw: unknown;
      try {
        raw = await persistence.load();
      } catch {
        writable = false;
        setStatus('failed');
        return;
      }
      const parsed = parseDocument(raw);
      if (!parsed) {
        writable = false;
        setStatus('failed');
        return;
      }
      stored = parsed;
      known = keysOf(parsed);
    })();
    return loaded;
  }

  /**
   * After a refused save: reads the document again and keeps what another window put there, so the next try holds both.
   * False when it cannot be read or combined; then nothing is written over it.
   */
  async function reread(): Promise<boolean> {
    let raw: unknown;
    try {
      raw = await persistence.load();
    } catch {
      return false;
    }
    const theirs = parseDocument(raw);
    if (!theirs) writable = false;
    if (!theirs || (raw as { writer?: unknown } | null)?.writer === writer) return writable;
    const mine = keysOf(own());
    const kept = Object.fromEntries(PARTS.map((part) => {
      // Two windows can hold the same text, so each of this window's entries accounts for one in the document.
      const accounted = [...known[part]];
      return [part, (theirs[part] as unknown[]).filter((entry) => {
        const key = keyOf(entry);
        const at = accounted.indexOf(key);
        if (at >= 0) accounted.splice(at, 1);
        return at < 0 && !(hasId(entry) && mine[part].includes(key));
      })];
    })) as unknown as Contents;
    // Earlier copies of HQ numbered their drafts, so one ID can stand for two. Those cannot be stored together.
    const numbers = new Set(own().drafts.map(draftId));
    if (kept.drafts.some((draft) => numbers.has(draftId(draft)))) return false;
    others = kept;
    return true;
  }

  async function combined(): Promise<boolean> {
    apart = !(await reread());
    return !apart;
  }

  /** This window's part: stored entries nobody has claimed yet, then every store's and every drafts handle's own. */
  function own(): Contents {
    return {
      queued: [...(stored && !entriesClaimed ? stored.queued : []), ...[...slots].flatMap((slot) => slot.queued)],
      unconfirmed: [...(stored && !entriesClaimed ? stored.unconfirmed : []), ...[...slots].flatMap((slot) => slot.unconfirmed)],
      typed: [...(stored && !entriesClaimed ? stored.typed : []), ...[...slots].flatMap((slot) => slot.typed)],
      drafts: [...(stored && !draftsClaimed ? stored.drafts : []), ...[...handles].flatMap((handle) => handle.drafts)],
      damaged: stored?.damaged ?? [],
    };
  }

  function aggregate() {
    const mine = own();
    const typed = [...mine.typed, ...others.typed];
    const damaged = [...mine.damaged, ...others.damaged];
    return structuredClone({
      schema: DURABLE_SCHEMA,
      savedAt: now().toISOString(),
      writer,
      queued: [...mine.queued, ...others.queued],
      unconfirmed: [...mine.unconfirmed, ...others.unconfirmed],
      drafts: [...mine.drafts, ...others.drafts],
      ...(typed.length ? { typed } : {}),
      ...(damaged.length ? { damaged } : {}),
    });
  }

  // One save in flight; changes that arrive meanwhile share one more save with the latest aggregate.
  let waiting: (() => void)[] = [];
  let saving = false;
  async function pump() {
    if (saving) return;
    saving = true;
    try {
      await load();
      while (waiting.length) {
        const batch = waiting;
        waiting = [];
        for (let tries = 3; ; tries -= 1) {
          if (!writable || (apart && !(await combined()))) {
            setStatus('failed');
            break;
          }
          const saved = keysOf(own());
          try {
            await persistence.save(aggregate());
            known = saved;
            setStatus('ok');
            break;
          } catch {
            if (tries > 1 && await combined()) continue;
            setStatus('failed');
            break;
          }
        }
        for (const done of batch) done();
      }
    } finally {
      saving = false;
    }
  }
  function save(): Promise<void> {
    return new Promise<void>((resolve) => {
      waiting.push(resolve);
      void pump();
    });
  }

  return {
    slot() {
      const mine: DurableEntries = { queued: [], unconfirmed: [], typed: [] };
      slots.add(mine);
      return {
        async claim() {
          await load();
          if (!stored || entriesClaimed) return { queued: [], unconfirmed: [], typed: [], damaged: 0 };
          entriesClaimed = true;
          // Held here at once, so a save in between still carries them until the store has restored them.
          const { queued, unconfirmed, typed } = stored;
          Object.assign(mine, { queued, unconfirmed, typed });
          return { queued, unconfirmed, typed, damaged: stored.found };
        },
        update(entries) {
          Object.assign(mine, entries);
          void save();
        },
        settle: save,
        status: () => status,
        onStatus(listener) {
          listeners.add(listener);
          return () => void listeners.delete(listener);
        },
      };
    },
    drafts() {
      const own = { drafts: [] as unknown[] };
      handles.add(own);
      return {
        async claim() {
          await load();
          if (!stored || draftsClaimed) return [];
          draftsClaimed = true;
          own.drafts = stored.drafts;
          return [...stored.drafts];
        },
        save(drafts) {
          own.drafts = drafts;
          void save();
        },
        settle: save,
        status: () => status,
        onStatus(listener) {
          listeners.add(listener);
          return () => void listeners.delete(listener);
        },
      };
    },
  };
}

// ------------------------------------------------------------------ reading

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);
const isText = (value: unknown): value is string => typeof value === 'string' && value.length > 0;
const isCount = (value: unknown): value is number => typeof value === 'number' && Number.isInteger(value) && value >= 0;
const isStrings = (value: unknown): value is string[] => Array.isArray(value) && value.every((v) => typeof v === 'string');
const oneOf = <T extends string>(value: unknown, allowed: readonly T[]): value is T => typeof value === 'string' && (allowed as readonly string[]).includes(value);

/** What makes an entry the same one in two copies of the document: its ID, or all of it. */
const hasId = (entry: unknown) => isRecord(entry) && (isText(entry.queueId) || isText(entry.requestId));
const keyOf = (entry: unknown): string => String(hasId(entry) ? (entry as { queueId?: string }).queueId ?? (entry as { requestId: string }).requestId : canonicalText(entry));
const keysOf = (contents: Contents) => Object.fromEntries(PARTS.map((part) => [part, (contents[part] as unknown[]).map(keyOf)])) as Record<(typeof PARTS)[number], string[]>;
const draftId = (draft: unknown) => (isRecord(draft) ? draft.id : undefined);

function parseDocument(raw: unknown): Stored | null {
  if (raw === null || raw === undefined) return { ...nothing(), found: 0 };
  if (!isRecord(raw) || (raw.schema !== DURABLE_SCHEMA && raw.schema !== SCHEMA_V1)) return null;
  // Absent while there is none.
  const { typed = [], damaged: earlier = [] } = raw;
  if (![raw.queued, raw.unconfirmed, raw.drafts, typed, earlier].every(Array.isArray)) return null;
  const damaged = [...earlier as unknown[]];
  /** The readable entries; the others, a repeated ID included, are set aside. */
  const readable = <T>(entries: unknown, read: (value: unknown) => T | null, same: (a: T, b: T) => boolean): T[] => {
    const good: T[] = [];
    for (const entry of entries as unknown[]) {
      const value = read(entry);
      if (value && !good.some((other) => same(other, value))) good.push(value);
      else damaged.push(entry);
    }
    return good;
  };
  const queued = readable(raw.queued, readQueued, (a, b) => a.queueId === b.queueId);
  const unconfirmed = readable(raw.unconfirmed, readUnconfirmed, (a, b) => a.requestId === b.requestId);
  const texts = readable(typed, readTyped, () => false);
  const contents = raw.schema === SCHEMA_V1
    ? { queued: queued.flatMap(withoutText), unconfirmed, typed: textOf([...raw.unconfirmed as unknown[], ...raw.queued as unknown[]], texts) }
    : { queued, unconfirmed, typed: texts };
  return { ...contents, drafts: [...raw.drafts as unknown[]], damaged, found: damaged.length - (earlier as unknown[]).length };
}

const isReused = ({ state, error }: QueuedWrite) => state === 'rejected' && error?.kind === 'request_id_reused';
const isTextField = (field: string) => oneOf(field, TEXT_FIELDS);

/**
 * The text inside a v1 file's writes as typed entries, over what the earliest of them was typed over: the text of a
 * damaged entry too, as long as it can be read. `typed`: entries the file already has, which are newer.
 */
function textOf(writes: readonly unknown[], typed: readonly TypedText[]): TypedText[] {
  const found: TypedText[] = [];
  for (const entry of writes) {
    const write = isRecord(entry) ? readWrite(entry.write, false) : null;
    if (!isRecord(entry) || write?.op !== 'patch' || isReused(entry as never)) continue;
    const { id: itemId, patch } = write;
    for (const field of TEXT_FIELDS) {
      if (!(field in patch) || typed.some((other) => other.itemId === itemId && other.field === field)) continue;
      const at = found.findIndex((other) => other.itemId === itemId && other.field === field);
      const text = shownText(patch[field]);
      const base = at >= 0 ? found[at]!.base : validItem(entry.base) ? shownText((entry.base as Values)[field]) : null;
      found.splice(at >= 0 ? at : found.length, at >= 0 ? 1 : 0, { itemId, field, text, base, ...(entry.state === 'queued' ? { asked: text } : { taken: text }) });
    }
  }
  return [...typed, ...found];
}

/**
 * A v1 queued write without its text, or nothing when that was all of it. One that may have been sent stays whole, for
 * its Check; so does one that holds the queue, until it is discarded.
 */
function withoutText(entry: QueuedWrite): QueuedWrite[] {
  const { write, state, conflict } = entry;
  if (write.op !== 'patch' || state === 'sending' || isReused(entry)) return [entry];
  const patch = Object.fromEntries(Object.entries(write.patch).filter(([field]) => !isTextField(field)));
  if (!Object.keys(patch).length) return [];
  const rest: QueuedWrite = { ...entry, write: { ...write, patch } };
  if (!conflict) return [rest];
  const fields = conflict.fields.filter((field) => !isTextField(field));
  if (fields.length) return [{ ...rest, conflict: { ...conflict, fields } }];
  const { conflict: _settled, ...waiting } = rest;
  return [{ ...waiting, state: 'queued' }];
}

/** Text whose base is missing or damaged is still the person's text. */
function readTyped(value: unknown): TypedText | null {
  if (!isRecord(value) || !isText(value.itemId) || !oneOf(value.field, TEXT_FIELDS) || typeof value.text !== 'string') return null;
  const { itemId, field, text, base, asked, taken } = value;
  return {
    itemId, field, text, base: typeof base === 'string' ? base : null,
    ...(typeof asked === 'string' ? { asked } : {}), ...(typeof taken === 'string' ? { taken } : {}),
  };
}

function validAnchor(value: unknown): boolean {
  if (!isRecord(value)) return false;
  const keys = Object.keys(value);
  if (keys.length !== 1) return false;
  return (keys[0] === 'after_id' || keys[0] === 'before_id') ? isText(value[keys[0]]) : keys[0] === 'place' && oneOf(value.place, ['top', 'bottom'] as const);
}

/** Fields a card can show: a damaged list would throw where it is drawn. */
const validFields = (fields: unknown, creating: boolean) => normalizeFields(fields, { creating, features: [HQ_REFERENCES_FEATURE] }).ok;

/** A write in the store's `WriteOp` form, or null when it is not one. */
function readWrite(value: unknown, allowCreate: boolean): QueuedWrite['write'] | null {
  if (!isRecord(value)) return null;
  switch (value.op) {
    case 'create': return allowCreate && validFields(value.fields, true) ? { op: 'create', fields: value.fields as never } : null;
    case 'patch': return isText(value.id) && isCount(value.revision) && validFields(value.patch, false) ? { op: 'patch', id: value.id, revision: value.revision, patch: value.patch as never } : null;
    case 'move': return isText(value.id) && isCount(value.revision) && oneOf(value.status, STATUS_IDS) && validAnchor(value.anchor)
      ? { op: 'move', id: value.id, revision: value.revision, status: value.status, anchor: value.anchor as never } : null;
    case 'setArchived': return isText(value.id) && isCount(value.revision) && typeof value.archived === 'boolean' ? { op: 'setArchived', id: value.id, revision: value.revision, archived: value.archived } : null;
    case 'markReviewed': return isText(value.id) && isCount(value.revision) ? { op: 'markReviewed', id: value.id, revision: value.revision } : null;
    case 'updateSettings': return validSettings(value.settings) ? { op: 'updateSettings', settings: value.settings } : null;
    default: return null;
  }
}

function validSettings(value: unknown): value is Settings {
  return isRecord(value) && isText(value.default_tz) && oneOf(value.week_start, ['sun', 'mon'] as const) && typeof value.stale_days === 'number';
}

const validItem = (value: unknown): boolean => isRecord(value) && isText(value.id) && isCount(value.revision) && typeof value.title === 'string' && typeof value.status === 'string';

/** What a write was made over: its own item, or the settings. */
const validBase = (write: QueuedWrite['write'], base: unknown): boolean => (write.op === 'updateSettings' ? validSettings(base)
  : validItem(base) && 'id' in write && (base as { id: string }).id === write.id);

const ERROR_KINDS = ['invalid', 'revision_conflict', 'order_conflict', 'request_id_reused', 'not_found', 'unavailable', 'unknown'] as const;

function readQueued(value: unknown): QueuedWrite | null {
  if (!isRecord(value)) return null;
  const write = readWrite(value.write, false);
  if (!write || write.op === 'create') return null;
  if (!isText(value.queueId) || !isText(value.requestId) || !isText(value.queuedAt)) return null;
  if (!oneOf(value.state, ['queued', 'sending', 'conflict', 'rejected'] as const)) return null;
  if (!validBase(write, value.base)) return null;
  const entry: QueuedWrite = { queueId: value.queueId, requestId: value.requestId, write, base: value.base as QueuedWrite['base'], queuedAt: value.queuedAt, state: value.state };
  if (value.state === 'conflict') {
    const { conflict } = value;
    if (!isRecord(conflict) || !isStrings(conflict.fields)) return null;
    const current = conflict.current ?? null;
    if (current !== null && !validItem(current)) return null;
    if (conflict.settings !== undefined && !validSettings(conflict.settings)) return null;
    if (current === null && conflict.settings === undefined) return null;
    entry.conflict = { fields: conflict.fields, current: current as never, ...(conflict.settings !== undefined ? { settings: conflict.settings } : {}) };
  } else if (value.state === 'rejected') {
    if (!isRecord(value.error) || !oneOf(value.error.kind, ERROR_KINDS)) return null;
    entry.error = value.error as never;
  }
  return entry;
}

function readUnconfirmed(value: unknown): DurableUnconfirmed | null {
  if (!isRecord(value)) return null;
  const write = readWrite(value.write, true);
  if (!write || !isText(value.requestId) || !isText(value.attemptedAt) || !isCount(value.baseVersion)) return null;
  if (!oneOf(value.state, ['unconfirmed', 'awaiting_decision', 'held'] as const) || !isStrings(value.possiblySavedIds)) return null;
  // One that cannot be read is as good as none: the person is asked.
  const base = validBase(write, value.base) ? { base: value.base as QueuedWrite['base'] } : {};
  const entry: DurableUnconfirmed = {
    requestId: value.requestId, write, attemptedAt: value.attemptedAt, baseVersion: value.baseVersion, state: value.state,
    possiblySavedIds: value.possiblySavedIds, intent: readIntent(value.intent, value.requestId), ...base,
  };
  const { recovery } = value;
  if (recovery !== undefined) {
    if (!isRecord(recovery) || !isText(recovery.checkedAt)) return null;
    if (recovery.kind === 'not_applied') entry.recovery = { kind: 'not_applied', checkedAt: recovery.checkedAt };
    else if (recovery.kind === 'indeterminate' && oneOf(recovery.reason, ['evicted', 'no_baseline', 'unsupported', 'no_intent', 'store_changed'] as const)) {
      entry.recovery = { kind: 'indeterminate', reason: recovery.reason, checkedAt: recovery.checkedAt };
    } else return null;
  }
  return entry;
}

/** An unusable intent does not lose its write: the entry stays and a Check will report `no_intent`. */
function readIntent(value: unknown, requestId: string): RecoveryIntent | null {
  if (!isRecord(value) || value.v !== 1 || value.requestId !== requestId || !isCount(value.sentAfterVersion) || !('call' in value)) return null;
  return { v: 1, requestId, sentAfterVersion: value.sentAfterVersion, call: value.call };
}
