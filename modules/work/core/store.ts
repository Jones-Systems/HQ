import { formatClock, resolveZone } from './upstream/manual-planner/dates.js';
import { projectMove } from './upstream/manual-planner/ordering.js';
import { attachDurability, registeredPersistence, type DurableUnconfirmed, type WorkPersistence } from './durability';
import { restoreAnchor } from './planning';
import { createTypedTexts, isKept, shownText, storedText, TEXT_FIELDS, textValue, type TextField, type TypedText } from './typed';
import {
  newRequestId, plannerErrorOf, recoveryErrorOf, REPLAY_FEATURE,
  type Anchor, type IndeterminateReason, type PlannerError, type PlannerLimit, type PlannerPort, type PlannerRecovery,
  type PlannerRecoveryError, type RecoveryIntent, type Snapshot, type UnavailableReason, type WriteResult,
} from './port';
import { HQ_REFERENCES_FEATURE, type Item, type ItemPatch, type NewItemFields, type PatchField, type Settings, type Status } from './types';
import { normalizeFields } from './validation';
import { sameValue, writableValue, type Values } from './values';

// The Work state store (RW-5, RW-8, RW-9). It lives at module level, outside
// React, so it survives T0's remount of the module on every domain switch. All
// writes go through the PlannerPort; nothing here executes or dispatches work. A write whose outcome is unknown is
// never re-sent automatically or through its ordinary route: only the user's explicit Check (a replay lookup) and,
// once that proves it never landed, the explicit Apply (a replay resend) touch it, through the PlannerRecovery.
//
// With the offline queue on, an edit that finds the Planner unavailable (known not delivered) is kept as a queued
// write and projected on the board; when the Planner answers again each queued write is compared with what the Planner
// now holds before it is sent, so an edit never silently overwrites a change made elsewhere. A persistence registered
// for the port keeps queued and unconfirmed writes on this device across a restart (durability.ts). HQ sends a change by
// itself only in the session it was made in: what it finds on the device when it opens waits for the person.
//
// Text typed on a card is the exception: it never enters the queue. Its one copy waits in `typed` (typed.ts) until the
// Planner has confirmed it or the person discards it.

export const UNDO_LIMIT = 40;
/** The most queued writes a store keeps, in any state; a write past it fails as it would without the queue. */
export const QUEUE_LIMIT = 200;
/** Unconfirmed writes live in memory only, unless a persistence keeps them on this device (`DURABLE_SCOPE_NOTE`). */
export const UNCONFIRMED_SCOPE_NOTE = 'Unconfirmed changes are kept for this session only.';
/** What a store with a persistence keeps on this device. */
export const DURABLE_SCOPE_NOTE = 'Queued and unconfirmed changes are kept on this device until resolved.';

/** The Planner capability that `no_batch` reports missing. */
const BATCH_FEATURE = 'items.batch_create';

export type WriteOp =
  | { op: 'create'; fields: NewItemFields }
  | { op: 'patch'; id: string; revision: number; patch: ItemPatch }
  | { op: 'move'; id: string; revision: number; status: Status; anchor: Anchor }
  | { op: 'setArchived'; id: string; revision: number; archived: boolean }
  | { op: 'markReviewed'; id: string; revision: number }
  | { op: 'updateSettings'; settings: Settings };

/** The answer of the last explicit Check of an unconfirmed write. */
export type RecoveryState =
  /** Provably not applied when checked; the user may Apply it, which the service applies at most once. */
  | { kind: 'not_applied'; checkedAt: string }
  /** Whether it was applied cannot be determined; read the board back. Nothing is sent for it. */
  | { kind: 'indeterminate'; reason: IndeterminateReason; checkedAt: string };

export interface UnconfirmedWrite {
  requestId: string;
  /** The intent as first sent. It is never re-sent through its ordinary route. */
  write: WriteOp;
  attemptedAt: string;
  /** The last confirmed state version before the attempt. */
  baseVersion: number;
  /** What the change was made over, as `QueuedWrite.base`. Missing when that is not known (a file from an older HQ). */
  base?: Item | Settings;
  /**
   * `unconfirmed`: not yet checked, or the last check could not reach the Planner.
   * `awaiting_decision`: checked; `recovery` says whether Apply is possible or a read-back is needed.
   * `held`: the service reported request_id_reused, a defect; the queue stops.
   */
  state: 'unconfirmed' | 'awaiting_decision' | 'held';
  /** Set by an explicit Check; absent until then. */
  recovery?: RecoveryState;
  /** Heuristic flags (same title, created since the attempt). Never proof either way. */
  possiblySavedIds: string[];
}

type Place = Pick<Item, 'status' | 'position' | 'revision'>;

export type UndoAction =
  | { type: 'patch'; itemId: string; before: Partial<Record<PatchField, unknown>>; after: Partial<Record<PatchField, unknown>> }
  /** `placed`: where the move left the item. */
  | { type: 'move'; itemId: string; fromStatus: Status; placed: Place; restore: Anchor }
  | { type: 'archive'; itemId: string; archived: boolean }
  | { type: 'create'; itemId: string };

export interface UndoEntry {
  id: string;
  label: string;
  at: string;
  action: UndoAction | { type: 'scheduling'; itemId: string };
}

export interface Conflict { itemId: string; requestId: string; current: Item; attempted: WriteOp }
export interface Notice { id: string; tone: 'info' | 'warning' | 'danger'; text: string }

/** Whether the Planner is answering. `connecting` lasts until the first read answers. */
export type ConnectionState =
  | { status: 'connecting' }
  | { status: 'online'; checkedAt: string; limits: PlannerLimit[] }
  /** `since` is the first failure of this offline period; it stays put until the Planner answers again. */
  | { status: 'offline'; since: string; checkedAt: string; reason: UnavailableReason };

/** A write kept on this device because the Planner could not take it yet. Never a create. */
export interface QueuedWrite {
  /** Unique across restarts (a UUID), never a per-session counter. */
  queueId: string;
  /** The ID of its latest send, or one reserved when it was queued. Every send assigns a fresh one; a sent ID is never reused. */
  requestId: string;
  write: WriteOp;
  /**
   * What the user saw when making the edit: the projected item (taken before this write itself is projected), or the
   * settings. The compare-and-swap base.
   */
  base: Item | Settings;
  queuedAt: string;
  /**
   * `queued`: waiting for the Planner. `sending`: sent, answer not yet known. `conflict`: the Planner changed what
   * this edit touches, so nothing was sent. `rejected`: the Planner refused it. A conflict or rejection blocks the
   * writes queued behind it for the same target until the user resolves it. `kept`: found on this device when HQ
   * opened; it is sent only when the user says so, and blocks nothing.
   */
  state: 'queued' | 'sending' | 'conflict' | 'rejected' | 'kept';
  /** State `conflict`: the differing fields (patch field names, `status`, `position`, `archived`, or settings keys) and the Planner's current version. */
  conflict?: { fields: string[]; current: Item | null; settings?: Settings };
  /** State `rejected`. */
  error?: PlannerError;
}

export type SaveState =
  | { kind: 'idle' }
  | { kind: 'saving'; count: number }
  | { kind: 'saved'; at: string }
  | { kind: 'unconfirmed'; count: number }
  /** `queued` is the number of queued writes in any state; absent when there are none. */
  | { kind: 'offline'; queued?: number }
  | { kind: 'queued'; count: number };

export interface WorkState {
  load: 'idle' | 'loading' | 'ready' | 'unavailable';
  /** The last confirmed service view. */
  confirmed: Snapshot | null;
  /** Confirmed items with unconfirmed, queued (and sending) and pending writes projected on top, in that order. */
  items: Item[];
  pending: { requestId: string; write: WriteOp }[];
  unconfirmed: UnconfirmedWrite[];
  held: { requestId: string; reason: string } | null;
  conflicts: Conflict[];
  undo: UndoEntry[];
  notices: Notice[];
  save: SaveState;
  lastSyncedAt: string | null;
  /** A confirmed write left this view incomplete; the next poll refreshes even if the version is unchanged. */
  refreshDue?: boolean;
  connection: ConnectionState;
  /** Writes kept on this device, in the order they were made. Always empty with the offline queue off. */
  queued: QueuedWrite[];
  /** `off`: no durable storage (the example Planner, tests). `ok`: saved on this device. `failed`: the last save failed. */
  durable: 'off' | 'ok' | 'failed';
}

export interface SettingsResult { settings: Settings; stateVersion: number }

export type WriteOutcome<R = WriteResult> =
  | { status: 'saved'; result: R; undoId?: string }
  | { status: 'unconfirmed'; requestId: string }
  /** `queued` names the entry that kept the write, when the Planner was unavailable and the queue is on. */
  | { status: 'failed'; error: PlannerError; queued?: { queueId: string } };

export type UndoOutcome =
  | { status: 'undone' }
  | { status: 'in_progress' }
  | { status: 'refused'; message: string }
  | { status: 'empty' }
  | Exclude<WriteOutcome, { status: 'saved' }>;

export interface WorkStoreOptions {
  now?: () => Date;
  newRequestId?: () => string;
  /** Replay-aware recovery for unknown writes. Without it, Check sends nothing and asks for a read-back. */
  recovery?: PlannerRecovery;
  /** Keep edits made while the Planner is unavailable. Also on whenever a persistence is in effect. Off by default. */
  offlineQueue?: boolean;
  /** Keeps queued and unconfirmed writes on this device. Defaults to the persistence registered for the port. */
  persistence?: WorkPersistence;
}

/** What one explicit Check or Apply did. `refused` and `missing` sent nothing. */
export type RecoveryOutcome = 'confirmed' | 'not_applied' | 'indeterminate' | 'still_unknown' | 'stopped' | 'resolved' | 'refused' | 'missing';

const FIELD_LABEL: Record<PatchField, string> = {
  title: 'Title', kind: 'Kind', motivation: 'Why', horizon: 'Horizon', priority: 'Priority', area: 'Area',
  notes: 'Notes', next_steps: 'Checklist', references: 'Links', dates: 'Dates',
};

const clone = <T>(value: T): T => structuredClone(value);

function notChangedMessage(fields: string[]): string {
  const names = fields.length === 1 ? fields[0]! : `${fields.slice(0, -1).join(', ')} and ${fields[fields.length - 1]}`;
  return fields.length === 1
    ? `Not undone: ${names} was changed again since; the newer value was kept.`
    : `Not undone: ${names} were changed again since; the newer values were kept.`;
}

/** The visible save label: Saving… / Saved · time / N unconfirmed / N queued / Offline · N queued / Offline · not saving. */
export function saveLabel(save: SaveState, settings: Pick<Settings, 'default_tz'> | null): string {
  switch (save.kind) {
    case 'saving': return 'Saving…';
    case 'saved': return `Saved · ${formatClock(save.at, resolveZone(settings?.default_tz))}`;
    case 'unconfirmed': return `${save.count} unconfirmed`;
    case 'queued': return `${save.count} queued`;
    case 'offline': return save.queued ? `Offline · ${save.queued} queued` : 'Offline · not saving';
    default: return '';
  }
}

const WAITING_CONFLICT = 'changed in the Planner while this change was waiting, so it was not sent. Keep yours or discard it.';
const plural = (count: number, noun: string) => `${count} ${noun}${count === 1 ? '' : 's'}`;
const newQueueId = () => globalThis.crypto.randomUUID();

/** Why a failed read could not use the Planner: no answer is `unreachable`; any other Planner error is `incompatible`. */
function readFailureReason(reason: unknown): UnavailableReason {
  const error = plannerErrorOf(reason);
  return error.kind === 'unavailable' ? error.reason ?? 'unreachable' : 'incompatible';
}

/** The capabilities HQ uses that the Planner does not advertise, in a fixed order. */
function limitsOf(features: readonly string[]): PlannerLimit[] {
  const limits: PlannerLimit[] = [];
  if (!features.includes(REPLAY_FEATURE)) limits.push('no_replay');
  if (!features.includes(HQ_REFERENCES_FEATURE)) limits.push('no_hq_references');
  if (!features.includes(BATCH_FEATURE)) limits.push('no_batch');
  return limits;
}

/** The queue key of a write: its item, or `settings`. Creates are never queued. */
const queueTarget = (write: WriteOp): string | null => (write.op === 'create' ? null : write.op === 'updateSettings' ? 'settings' : write.id);

/** What the writes to this text field that have no known result yet carry, oldest first. */
function textOnItsWay(state: WorkState, itemId: string, field: TextField): string[] {
  return [...state.unconfirmed, ...state.queued.filter((q) => q.state !== 'kept'), ...state.pending].flatMap(({ write }) =>
    write.op === 'patch' && write.id === itemId && field in write.patch ? [shownText(write.patch[field])] : []);
}

/** The Planner holds neither this typed text nor what it was typed over, and nothing on its way explains it: the person chooses. */
export function changedElsewhere(state: WorkState, { itemId, field, text, base }: TypedText): boolean {
  const item = state.confirmed?.items.find(({ id }) => id === itemId);
  if (!item || textOnItsWay(state, itemId, field).length) return false;
  const now = shownText(item[field]);
  return now !== base && now !== text;
}

/** Text found on this device that only waits for the person to send or discard it. */
export function awaitsSend(state: WorkState, entry: TypedText): boolean {
  return isKept(entry) && !textOnItsWay(state, entry.itemId, entry.field).length && !changedElsewhere(state, entry)
    && (!state.confirmed || state.confirmed.items.some(({ id }) => id === entry.itemId));
}

/** Someone else has moved this item since. Moving another item shifts this one's position too, but gives it no new revision. */
const movedSince = (seen: Place, current: Place) => current.status !== seen.status || (current.position !== seen.position && current.revision !== seen.revision);

/** What a queued write touches, named as a conflict names it. */
function touchedBy(write: WriteOp, base: Item | Settings): string[] {
  switch (write.op) {
    case 'patch': return Object.keys(write.patch);
    case 'move': return ['status'];
    case 'setArchived': return ['archived'];
    case 'markReviewed': return ['reviewed'];
    case 'updateSettings': return (Object.keys(write.settings) as (keyof Settings)[]).filter((key) => !sameValue(write.settings[key], (base as Settings)[key]));
    default: return [];
  }
}

/** What the compare and swap decided for one queued write. */
type Decision =
  | { kind: 'send'; write: WriteOp }
  /** The Planner already holds what this write would do. */
  | { kind: 'drop' }
  | { kind: 'missing' }
  | { kind: 'conflict'; fields: string[]; current: Item | null; settings?: Settings };

/** Where one flush step left a queued write. */
type FlushStep = 'sent' | 'dropped' | 'blocked' | 'unknown' | 'skipped' | 'stop';

type QueueOutcome = WriteOutcome | WriteOutcome<SettingsResult>;

export type WorkStore = ReturnType<typeof createWorkStore>;

export function createWorkStore(port: PlannerPort, options: WorkStoreOptions = {}) {
  const now = options.now ?? (() => new Date());
  const nextRequestId = options.newRequestId ?? newRequestId;
  const recovery = options.recovery ?? null;
  const persistence = options.persistence ?? registeredPersistence(port);
  const queueEnabled = options.offlineQueue === true || persistence !== undefined;
  const slot = persistence ? attachDurability(persistence, now) : null;
  const listeners = new Set<() => void>();
  const chains = new Map<string, Promise<unknown>>();
  const pendingSchedules = new Map<string, Promise<WriteOutcome>>();
  const undoing = new Set<string>();
  let undoHistory: UndoEntry[] = [];
  /** The connection is the single truth; the offline flag is read from it. */
  let connection: ConnectionState = { status: 'connecting' };
  let savedAt: string | null = null;
  let counter = 0;
  let state: WorkState = {
    load: 'idle', confirmed: null, items: [], pending: [], unconfirmed: [], held: null,
    conflicts: [], undo: [], notices: [], save: { kind: 'idle' }, lastSyncedAt: null,
    connection, queued: [], durable: slot ? slot.status() : 'off',
  };

  // Offline queue and durable state.
  /** The adapter's recorded intent for each unconfirmed write, taken when it became unconfirmed. Kept off the public state. */
  const intents = new Map<string, RecoveryIntent | null>();
  /** The offline period whose "changes are kept on this device" notice was shown. */
  let keptNoticeSince: string | null = null;
  let flushing: Promise<void> | null = null;
  /** A flush is owed: the Planner answered after an offline period. */
  let flushDue = false;
  let restoring: Promise<void> | null = null;
  /** Entries whose outcome a caller of `resolveQueued` is waiting for. */
  const outcomes = new Map<string, QueueOutcome | null>();
  const pendingDurable = new Map<string, DurableUnconfirmed>();
  /** Text typed on cards, and what of it was last stored. */
  const typed = createTypedTexts(() => persist());
  let persistedTyped = typed.stored();
  /** Above zero while several changes are made as one; nothing is shown or stored in between. */
  let batching = 0;
  let persistedPending = state.pending;
  let persistedQueued: QueuedWrite[] = state.queued;
  let persistedUnconfirmed: UnconfirmedWrite[] = state.unconfirmed;
  let persistedText = JSON.stringify({ queued: [], unconfirmed: [], typed: [] });

  /**
   * Rises each time the store learns item records from the Planner; `heardAt` keeps when each item was last learned.
   * A conflict's current item carries no state version, so answers are ordered against it by when they were requested.
   */
  let heard = 0;
  const heardAt = new Map<string, number>();
  /** Snapshots are numbered as they are asked for. An answer older than the one shown says nothing new, whatever its version: the Planner can go back. */
  let lastRead = 0;
  let shownRead = 0;

  const stamp = () => now().toISOString();
  const localId = (prefix: string) => `${prefix}-${(counter += 1)}`;
  const isOffline = () => connection.status === 'offline';
  /** What a queued write reports as its reason: the connection's, or `unreachable` when it is online. */
  const reasonNow = (): UnavailableReason => (connection.status === 'offline' ? connection.reason : 'unreachable');

  /** The Planner answered. True when that ends an offline period. Published by the caller's next `set`. */
  function goOnline(checkedAt: string, features: readonly string[] | undefined = state.confirmed?.features): boolean {
    const ended = connection.status === 'offline';
    connection = { status: 'online', checkedAt, limits: features ? limitsOf(features) : [] };
    return ended;
  }

  /** The Planner could not be used. `since` stays at the first failure until it answers again. */
  function goOffline(reason: UnavailableReason = 'unreachable') {
    const checkedAt = stamp();
    connection = { status: 'offline', since: connection.status === 'offline' ? connection.since : checkedAt, checkedAt, reason };
  }

  /** An answer from the Planner. One that ends an offline period wakes the queue. */
  function answered(checkedAt: string) {
    if (goOnline(checkedAt) && queueEnabled) queueMicrotask(() => { if (hasWaiting()) void runFlush(true); });
  }

  function project(confirmed: Snapshot | null, writes: readonly { write: WriteOp; at?: string }[]): Item[] {
    let items = confirmed ? confirmed.items : [];
    for (const { write, at } of writes) {
      switch (write.op) {
        case 'patch':
          items = items.map((item) => item.id === write.id ? { ...item, ...(clone(write.patch) as Partial<Item>) } : item);
          break;
        case 'move': {
          const placed = projectMove(items, write.id, write.status, write.anchor);
          if (placed) items = items.map((item) => placed.has(item.id) ? { ...item, ...placed.get(item.id)!, status: placed.get(item.id)!.status as Status } : item);
          break;
        }
        case 'setArchived':
          items = items.map((item) => item.id === write.id ? { ...item, archived_at: write.archived ? at ?? stamp() : null } : item);
          break;
        case 'markReviewed':
          items = items.map((item) => item.id === write.id ? { ...item, reviewed_at: at ?? stamp() } : item);
          break;
        default:
          break;
      }
    }
    return items;
  }

  /**
   * Edits not answered yet, oldest first. They show at once: a list is saved whole, so an edit made while an earlier one
   * is still on its way must start from a card that already shows it.
   */
  let edits: readonly WriteOp[] = [];

  /** The writes already sent or kept, whose result is not in the confirmed items. */
  const onTheirWay = (next: WorkState) => [
    ...next.unconfirmed.map((u) => ({ write: u.write })),
    // Conflicting and rejected queue entries are not projected: the board shows the Planner's version there.
    ...next.queued.filter((q) => q.state === 'queued' || q.state === 'sending').map((q) => ({ write: q.write, at: q.queuedAt })),
    ...next.pending.map((p) => ({ write: p.write })),
  ];

  function set(patch: Partial<WorkState>) {
    const next = { ...state, ...patch };
    const writes = [
      ...onTheirWay(next),
      ...edits.map((write) => ({ write })),
      ...asked().map(({ itemId, field, asked: text }) => ({ write: { op: 'patch', id: itemId, revision: 0, patch: { [field]: textValue(field, text!) } } as WriteOp })),
    ];
    const unconfirmedCount = next.unconfirmed.length;
    // Text whose card is busy saving goes next; other text that was asked for, or found on this device, waits as the queue does.
    const queuedCount = next.queued.length + typed.list().filter(isKept).length
      + asked().filter(({ itemId }) => !next.pending.some((p) => targetOf(p.write) === itemId)).length;
    const save: SaveState = connection.status === 'offline' ? (queuedCount ? { kind: 'offline', queued: queuedCount } : { kind: 'offline' })
      : unconfirmedCount ? { kind: 'unconfirmed', count: unconfirmedCount }
        : queuedCount ? { kind: 'queued', count: queuedCount }
          : next.pending.length ? { kind: 'saving', count: next.pending.length }
            : savedAt ? { kind: 'saved', at: savedAt } : { kind: 'idle' };
    state = { ...next, connection, items: project(next.confirmed, writes), save };
    publish();
  }

  function publish() {
    if (batching) return;
    persist();
    for (const listener of listeners) listener();
  }

  /** Makes several changes as one: no state in between is shown or stored. */
  function together(changes: () => void) {
    batching += 1;
    try { changes(); } finally { batching -= 1; }
    publish();
  }

  /** Pending sends are stored as unknown outcomes: a restart never repeats them automatically. */
  function persist() {
    if (!slot || batching || (state.pending === persistedPending && state.queued === persistedQueued && state.unconfirmed === persistedUnconfirmed && typed.stored() === persistedTyped)) return;
    persistedPending = state.pending;
    persistedTyped = typed.stored();
    for (const id of pendingDurable.keys()) if (!state.pending.some((p) => p.requestId === id)) pendingDurable.delete(id);
    persistedQueued = state.queued;
    persistedUnconfirmed = state.unconfirmed;
    for (const id of [...intents.keys()]) if (!state.unconfirmed.some((u) => u.requestId === id)) intents.delete(id);
    const unconfirmed: DurableUnconfirmed[] = [
      ...pendingDurable.values(),
      ...state.unconfirmed.map((u) => ({ ...u, intent: intents.get(u.requestId) ?? null })),
    ];
    const entries = { queued: state.queued, unconfirmed, typed: typed.stored().map(storedText) };
    const text = JSON.stringify(entries);
    if (text === persistedText) return;
    persistedText = text;
    slot.update(entries);
  }

  if (slot) slot.onStatus(() => set({ durable: slot.status() }));

  function notify(tone: Notice['tone'], text: string) {
    set({ notices: [...state.notices, { id: localId('notice'), tone, text }].slice(-10) });
  }

  function confirmedItem(id: string): Item | undefined {
    return state.confirmed?.items.find((item) => item.id === id);
  }

  /** Notes that these item records were just learned from the Planner. */
  function learned(items: readonly Item[]) {
    if (!items.length) return;
    heard += 1;
    for (const item of items) heardAt.set(item.id, heard);
  }

  /**
   * The copy of an item to hold when the answer to a request sent at `sentAt` brings `incoming`. The answer is the
   * Planner's newer word, unless the held copy was learned after the request was sent and has a higher revision: then
   * the answer may predate it, and revisions only rise.
   */
  function newest(incoming: Item, sentAt: number): Item {
    const held = confirmedItem(incoming.id);
    return held && held.revision > incoming.revision && (heardAt.get(incoming.id) ?? 0) > sentAt ? held : incoming;
  }

  /** Serializes writes per item so each is sent at the latest confirmed revision. */
  function serial<T>(key: string, task: () => Promise<T>): Promise<T> {
    const previous = chains.get(key) ?? Promise.resolve();
    const run = previous.then(task, task);
    chains.set(key, run.catch(() => undefined));
    return run;
  }

  /** What the user did that waits for the answer to an earlier change of the same item. It is stored when its turn comes. */
  let waitingTurn = 0;
  function inTurn<T>(key: string, task: () => Promise<T>): Promise<T> {
    waitingTurn += 1;
    return serial(key, () => {
      waitingTurn -= 1;
      return task();
    });
  }

  function absorb(result: WriteResult | SettingsResult) {
    const confirmed = state.confirmed;
    if (!confirmed) return;
    const known = confirmed.stateVersion;
    const replayed = 'replayed' in result && result.replayed;
    const stale = 'stale' in result && result.stale === true;
    // The answer skips changes made elsewhere, or may be out of date. The version alone would hide that once it is
    // raised, so a refresh stays due until one succeeds.
    const incomplete = replayed || stale || result.stateVersion !== known + 1;
    if (incomplete) set({ refreshDue: true });
    // Responses may arrive out of order, so an older response still contributes each item at a newer revision than the
    // one held, and the state version only moves forward. A move renumbers neighbours without a new revision, so a newer
    // response also keeps equal ones. A replay carries the originally recorded items, which may be stale: only one at a
    // newer revision than the one held is taken, and the rest waits for the refresh.
    const newer = !replayed && result.stateVersion > known;
    let items = confirmed.items;
    const updates = 'settings' in result ? [] : [...(result.item ? [result.item] : []), ...result.changed];
    for (const update of updates) {
      const held = items.find((item) => item.id === update.id);
      if (!held && !replayed) items = [...items, update];
      else if (held && (update.revision > held.revision || (newer && update.revision === held.revision))) items = items.map((item) => item.id === update.id ? update : item);
      else continue;
      learned([update]);
    }
    if (newer || items !== confirmed.items) {
      set({ confirmed: { ...confirmed, items, stateVersion: replayed ? known : Math.max(known, result.stateVersion), settings: newer && 'settings' in result ? result.settings : confirmed.settings } });
    }
    if (incomplete) void refresh();
  }

  /** The Planner holds `write`. Its answer, `settled` and the typed text this confirms show as one change. */
  function accept(write: WriteOp, result: WriteResult | SettingsResult, settled: Partial<WorkState>) {
    together(() => {
      set(settled);
      absorb(result);
      if (write.op !== 'patch') return;
      for (const field of TEXT_FIELDS) if (field in write.patch) typed.settle(write.id, field, { confirmed: shownText(write.patch[field]) });
    });
  }

  async function refresh(): Promise<boolean> {
    const read = lastRead += 1;
    const sentAt = heard;
    const known = state.confirmed?.stateVersion ?? 0;
    try {
      const snapshot = await port.snapshot();
      if (read < shownRead) return true;
      // Older than the view held: a late answer. But older than what was already known when it was asked for means the
      // Planner itself went back, as after its data file is put back from a copy, so that is what it holds now.
      if (state.confirmed && snapshot.stateVersion < state.confirmed.stateVersion && snapshot.stateVersion >= known) return true;
      if (goOnline(snapshot.observedAt, snapshot.features) && queueEnabled) flushDue = true;
      // A snapshot requested before a newer copy of an item was learned keeps that copy; the next poll reads again.
      const items = snapshot.items.map((item) => newest(item, sentAt));
      const kept = items.some((item, i) => item !== snapshot.items[i]);
      learned(snapshot.items.filter((item, i) => item === items[i]));
      set({ confirmed: kept ? { ...snapshot, items } : snapshot, load: 'ready', lastSyncedAt: snapshot.observedAt, refreshDue: kept });
      shownRead = read;
      dropArrived();
      flagPossiblySaved();
      return true;
    } catch (reason) {
      if (read < shownRead) return true;
      goOffline(readFailureReason(reason));
      set({ load: state.confirmed ? state.load : 'unavailable' });
      return false;
    }
  }

  /** What was found on this device and is in the Planner after all needs no answer from the person. */
  function dropArrived() {
    const queued = state.queued.filter((entry) => entry.state !== 'kept' || decide(entry).kind !== 'drop');
    const texts = typed.list().filter((entry) => awaitsSend(state, entry) && shownText(confirmedItem(entry.itemId)?.[entry.field]) === entry.text);
    if (queued.length === state.queued.length && !texts.length) return;
    together(() => {
      for (const { itemId, field, text } of texts) typed.settle(itemId, field, { confirmed: text });
      set({ queued });
    });
  }

  function flagPossiblySaved() {
    const items = state.confirmed?.items ?? [];
    set({
      unconfirmed: state.unconfirmed.map((entry) => {
        if (entry.write.op !== 'create') return entry;
        const { title } = entry.write.fields;
        return { ...entry, possiblySavedIds: items.filter((item) => item.title === title && item.created_at >= entry.attemptedAt).map((item) => item.id) };
      }),
    });
  }

  function send(write: WriteOp, requestId: string): Promise<WriteResult | SettingsResult> {
    switch (write.op) {
      case 'create': return port.create(write.fields, requestId);
      case 'patch': return port.patch(write.id, write.revision, write.patch, requestId);
      case 'move': return port.move(write.id, write.revision, write.status, write.anchor, requestId);
      case 'setArchived': return port.setArchived(write.id, write.revision, write.archived, requestId);
      case 'markReviewed': return port.markReviewed(write.id, write.revision, requestId);
      case 'updateSettings': return port.updateSettings(write.settings, requestId);
    }
  }

  const targetOf = (write: WriteOp) => ('id' in write ? write.id : null);

  /** Settles a failed send. Returns the outcome; `unknown` keeps the exact request as unconfirmed. */
  function settleFailure(sent: UnconfirmedWrite, error: PlannerError, sentAt: number): Exclude<WriteOutcome, { status: 'saved' }> {
    const { write, requestId } = sent;
    const pending = state.pending.filter((p) => p.requestId !== requestId);
    if (error.kind === 'unknown') {
      if (isOffline()) answered(stamp());
      return addUnconfirmed({ pending }, sent);
    }
    if (error.kind === 'unavailable') goOffline(error.reason);
    else answered(stamp());
    set({ pending });
    applyError(write, requestId, error, sentAt);
    return { status: 'failed', error };
  }

  /** The record of a write about to be sent, which is unconfirmed until its answer comes. */
  const unknownResult = (write: WriteOp, requestId: string, base: Item | Settings | undefined): UnconfirmedWrite => ({
    requestId, write, attemptedAt: stamp(), baseVersion: state.confirmed?.stateVersion ?? 0, state: 'unconfirmed', possiblySavedIds: [], ...(base ? { base } : {}),
  });

  /** Adds an unconfirmed write, keeping the adapter's recorded intent for the durable copy. */
  function addUnconfirmed(patch: Partial<WorkState>, entry: UnconfirmedWrite): { status: 'unconfirmed'; requestId: string } {
    intents.set(entry.requestId, recovery?.exportIntent?.(entry.requestId) ?? null);
    set({ ...patch, unconfirmed: [...state.unconfirmed, entry] });
    return { status: 'unconfirmed', requestId: entry.requestId };
  }

  /** A write was refused because its item has a newer version, which is the confirmed one from now on. */
  function movedOn(refusedWith: Item, sentAt: number): Item {
    const current = newest(refusedWith, sentAt);
    if (current === refusedWith) learned([current]);
    if (state.confirmed) set({ confirmed: { ...state.confirmed, items: state.confirmed.items.map((item) => item.id === current.id ? current : item) } });
    return current;
  }

  /** `sentAt`: `heard` when the refused request was sent. */
  function applyError(write: WriteOp, requestId: string, error: PlannerError, sentAt: number) {
    if (error.kind === 'revision_conflict' && state.confirmed) {
      const current = newest(error.current, sentAt);
      if (current === error.current) learned([current]);
      const items = state.confirmed.items.map((item) => item.id === current.id ? current : item);
      set({ confirmed: { ...state.confirmed, items }, conflicts: [...state.conflicts.filter((c) => c.itemId !== current.id), { itemId: current.id, requestId, current, attempted: write }] });
    } else if (error.kind === 'order_conflict') {
      notify('warning', 'The board changed since it was loaded, so nothing moved. It has been refreshed.');
      void refresh();
    } else if (error.kind === 'request_id_reused') {
      set({ held: { requestId, reason: 'The Planner reports this request ID was already used for a different change.' } });
    } else if (error.kind === 'unavailable') {
      notify('warning', 'The Planner is unavailable; nothing was saved.');
    }
  }

  /** The moves that wait for their turn, each with the place where the user saw the card when they made it. */
  const waitingMoves = new Set<{ id: string; seen: Place | undefined }>();

  /** The user made the later moves of this item over a write that has now landed: they saw it where that left it. */
  function placeAfter(write: WriteOp, before: Item | undefined, result: WriteResult | SettingsResult, queueId?: string) {
    if (!before || !('item' in result) || !result.item) return;
    const { id, status, position, revision } = result.item;
    const follows = (seen: Place) => write.op === 'move' || !movedSince(seen, before);
    for (const move of waitingMoves) if (move.id === id && move.seen && follows(move.seen)) move.seen = { status, position, revision };
    const at = state.queued.findIndex((q) => q.queueId === queueId);
    if (at >= 0) set({ queued: state.queued.map((q, i) => (i > at && q.write.op === 'move' && q.write.id === id && follows(q.base as Item)
      ? { ...q, base: { ...q.base as Item, status, position, revision } } : q)) });
  }

  /**
   * Sends one write through the ordinary first-send path. With `keep` (what the user saw), a send that fails
   * `unavailable` (known not delivered) is queued instead of failing; typed text waits where it is kept, and is not sent
   * at all once the person has changed it.
   */
  async function dispatchWrite<R extends WriteResult | SettingsResult = WriteResult>(write: WriteOp, onSaved?: (result: WriteResult) => UndoAction | null, label?: string, keep?: Item | Settings | 'typed'): Promise<WriteOutcome<R>> {
    const before = 'id' in write ? confirmedItem(write.id) : undefined;
    if (slot) await ensureRestored();
    const requestId = nextRequestId();
    const base = keep && keep !== 'typed' ? keep : 'id' in write ? confirmedItem(write.id) : undefined;
    const sent = unknownResult(write, requestId, base && clone(base));
    if (slot) pendingDurable.set(requestId, { ...clone(sent), intent: null });
    set({ pending: [...state.pending, { requestId, write }] });
    if (slot) await slot.settle();
    if (keep === 'typed' && !isCurrent(write)) {
      set({ pending: state.pending.filter((p) => p.requestId !== requestId) });
      return waits('typed text');
    }
    const sentAt = heard;
    try {
      const result = await send(write, requestId) as R;
      savedAt = stamp();
      answered(savedAt);
      accept(write, result, { pending: state.pending.filter((p) => p.requestId !== requestId), conflicts: state.conflicts.filter((c) => c.itemId !== targetOf(write)) });
      placeAfter(write, before, result);
      if (!('replayed' in result)) return { status: 'saved', result };
      const action = onSaved?.(result) ?? null;
      if (!action) return { status: 'saved', result };
      const entry: UndoEntry = { id: localId('undo'), label: label ?? 'Change', at: stamp(), action };
      setUndo([...undoHistory, entry]);
      return { status: 'saved', result, undoId: entry.id };
    } catch (reason) {
      const error = plannerErrorOf(reason, requestId);
      if (keep && queueEnabled && error.kind === 'unavailable') {
        goOffline(error.reason);
        if (keep !== 'typed') return enqueue<R>(write, keep, requestId);
        set({ pending: state.pending.filter((p) => p.requestId !== requestId) });
        return waits('typed text');
      }
      return settleFailure(sent, error, sentAt);
    }
  }

  // ----------------------------------------------------------- offline queue

  const hasQueued = (target: string) => state.queued.some((q) => q.state !== 'kept' && queueTarget(q.write) === target);
  const hasUnconfirmed = (id: string) => state.unconfirmed.some(({ write }) => targetOf(write) === id);
  /**
   * An earlier write to the same fields has an unknown result. Until a Check settles it nobody can tell what this one
   * would replace, so it waits on this device.
   */
  const awaitsCheck = (write: WriteOp) => write.op === 'patch' && state.unconfirmed.some((u) => u.write.op === 'patch'
    && u.write.id === write.id && Object.keys(u.write.patch).some((field) => field in write.patch));

  /**
   * Sends a write that may be queued. It is queued without sending while the Planner is offline or while its target
   * already has queued writes (so per-target order holds even online) or awaits a Check; otherwise it is sent, and
   * queued if that fails `unavailable`. With the queue off it is simply sent.
   */
  function submit<R extends WriteResult | SettingsResult = WriteResult>(target: string, write: WriteOp, seen: () => Item | Settings | undefined, onSaved?: (result: WriteResult) => UndoAction | null, label?: string): Promise<WriteOutcome<R>> {
    const base = queueEnabled ? seen() : undefined;
    if (base === undefined) return dispatchWrite<R>(write, onSaved, label);
    const kept = clone(base);
    if (isOffline() || hasQueued(target) || awaitsCheck(write)) return Promise.resolve(enqueue<R>(write, kept, null));
    return dispatchWrite<R>(write, onSaved, label, kept);
  }

  /** The item as the user sees it, projected writes included. */
  const projectedItem = (id: string): Item | undefined => state.items.find((item) => item.id === id);
  /** The item with the writes already sent or kept, without the edits that still wait for their turn. */
  const itemOnItsWay = (id: string): Item | undefined => project(state.confirmed, onTheirWay(state)).find((item) => item.id === id);

  /** Keeps `write` on this device. `sentRequestId` is the failed first send, which is no longer pending. */
  function enqueue<R extends WriteResult | SettingsResult = WriteResult>(write: WriteOp, base: Item | Settings, sentRequestId: string | null): Exclude<WriteOutcome<R>, { status: 'saved' }> {
    const pending = sentRequestId ? state.pending.filter((p) => p.requestId !== sentRequestId) : state.pending;
    if (state.queued.length >= QUEUE_LIMIT) {
      set({ pending });
      notify('danger', `${QUEUE_LIMIT} changes are already kept on this device, so this change was not kept.`);
      return { status: 'failed', error: { kind: 'unavailable', reason: reasonNow() } };
    }
    const entry: QueuedWrite = { queueId: newQueueId(), requestId: sentRequestId ?? nextRequestId(), write: clone(write), base, queuedAt: stamp(), state: 'queued' };
    set({ pending, queued: [...state.queued, entry] });
    return waits(entry.queueId);
  }

  /** What a write that waits on this device reports, said once for each offline period. */
  function waits(queueId: string): { status: 'failed'; error: PlannerError; queued: { queueId: string } } {
    if (connection.status === 'offline' && keptNoticeSince !== connection.since) {
      keptNoticeSince = connection.since;
      const say = () => (slot?.status() === 'failed'
        ? notify('danger', 'The Planner is unavailable, and HQ could not keep your changes on this device. Keep HQ open until they are sent.')
        : notify('info', 'The Planner is unavailable. Changes are kept on this device and sent when it is back.'));
      // Said once the device has answered, so it is never said of a change that was not kept.
      if (slot) void slot.settle().then(say);
      else say();
    }
    return { status: 'failed', error: { kind: 'unavailable', reason: reasonNow() }, queued: { queueId } };
  }

  const features = () => state.confirmed?.features ?? [];
  const localInvalid = (errors: { field: string; message: string }[]): WriteOutcome => ({ status: 'failed', error: { kind: 'invalid', errors } });

  /**
   * One edit, in its item's turn. `base`: the values it started from, compared right before it is sent or queued; if the
   * item no longer holds one of them, nothing is sent. Refused by the Planner, it is compared with the newer item once.
   */
  async function fromBase(id: string, base: Values | undefined, edit: () => Promise<WriteOutcome>): Promise<WriteOutcome> {
    let outcome = await edit();
    const refused = () => outcome.status === 'failed' && outcome.error.kind === 'revision_conflict' && state.conflicts.some((c) => c.itemId === id);
    if (!base) return outcome;
    if (refused()) outcome = await edit();
    // The card shows the choice.
    if (refused()) set({ conflicts: state.conflicts.filter((c) => c.itemId !== id) });
    return outcome;
  }

  /** See `fromBase` for `base`. */
  function patchItem(id: string, patch: ItemPatch, expectedRevision?: number, base?: Values): Promise<WriteOutcome> {
    // Reserve the gesture before its optimistic date can be seen, even when serial() has to wait.
    const schedule: UndoEntry | undefined = patch?.dates !== undefined
      ? { id: localId('undo'), label: 'Edited Dates', at: stamp(), action: { type: 'scheduling', itemId: id } }
      : undefined;
    const checked = normalizeFields(patch, { creating: false, features: features() });
    // Checked once, so that a new step or date keeps one ID while it is shown, sent and answered.
    const body = checked.ok ? checked.value as ItemPatch : patch;
    const edit: WriteOp = { op: 'patch', id, revision: 0, patch: body };
    const show = () => {
      if (!checked.ok) return;
      edits = [...edits, edit];
      set({});
    };
    const save = inTurn<WriteOutcome>(id, async () => {
      try {
        return await fromBase(id, base, () => patchOnce(id, body, { expectedRevision, base, schedule }));
      } finally {
        edits = edits.filter((other) => other !== edit);
        set({});
      }
    });
    if (!schedule) {
      show();
      return save;
    }
    pendingSchedules.set(schedule.id, save);
    setUndo([...undoHistory, schedule]);
    show();
    return save.finally(() => {
      pendingSchedules.delete(schedule.id);
      if (!undoing.has(schedule.id) && undoHistory.includes(schedule)) forgetUndo(schedule.id);
    });
  }

  /** `text`: the patch is typed text, which waits where it is kept and not in the queue. */
  async function patchOnce(id: string, patch: ItemPatch, { expectedRevision, base, schedule, text }: { expectedRevision?: number; base?: Values; schedule?: UndoEntry; text?: true }): Promise<WriteOutcome> {
    // A non-object patch falls through to the field validation, which refuses it; `in` would throw on it.
    if (typeof patch === 'object' && patch !== null && 'status' in patch) return localInvalid([{ field: 'status', message: 'Status changes use move.' }]);
    const normalized = normalizeFields(patch, { creating: false, features: features() });
    if (!normalized.ok) return localInvalid(normalized.errors);
    const item = confirmedItem(id);
    if (!item) return { status: 'failed', error: { kind: 'not_found' } };
    // A scheduling gesture carries a complete dates list. Never rebase it on a
    // newer revision (or a write still awaiting resolution) while waiting in serial().
    if (expectedRevision !== undefined) {
      if (item.revision !== expectedRevision) return { status: 'failed', error: { kind: 'revision_conflict', current: item } };
      if (hasQueued(id) || hasUnconfirmed(id)) {
        return localInvalid([{ field: 'dates', message: 'Resolve the previous change before editing this item.' }]);
      }
    }
    const body = normalized.value as ItemPatch;
    const fields = Object.keys(body) as PatchField[];
    const before = Object.fromEntries(fields.map((f) => [f, writableValue(f, item[f])]));
    const write: WriteOp = { op: 'patch', id, revision: item.revision, patch: body };
    const seen = () => (text ? item : itemOnItsWay(id) ?? item);
    if (base) {
      const current = seen();
      const holds = (field: PatchField, value: unknown) => sameValue(writableValue(field, current[field]), writableValue(field, value));
      if (fields.some((f) => !holds(f, base[f]) && !holds(f, body[f]))) return { status: 'failed', error: { kind: 'revision_conflict', current } };
      if (!queueEnabled && awaitsCheck(write)) return localInvalid([{ field: fields[0]!, message: 'Resolve the previous change before editing this item.' }]);
    }
    const label = `Edited ${fields.map((f) => FIELD_LABEL[f]).join(', ')}`;
    const inverse = (result: WriteResult): UndoAction | null => {
      if (!result.changed.length || result.item?.id !== id) return null;
      return { type: 'patch', itemId: id, before, after: Object.fromEntries(fields.map((f) => [f, writableValue(f, result.item![f])])) };
    };
    if (text) return dispatchWrite(write, inverse, label, 'typed');
    if (!schedule) return submit(id, write, seen, inverse, label);
    const outcome = await submit(id, write, seen);
    if (outcome.status !== 'saved') return outcome;
    const action = inverse(outcome.result);
    if (!action || !undoHistory.includes(schedule)) return outcome;
    setUndo(undoHistory.map((e) => e === schedule ? { ...schedule, label, action } : e));
    // A shortcut already claimed this edit. Don't offer a second Undo in its success toast.
    return undoing.has(schedule.id) ? outcome : { ...outcome, undoId: schedule.id };
  }

  // ---------------------------------------------------------- typed text

  /** The text to save that no request carries yet: as the person last left the field, and still what the field holds. */
  function asked(): TypedText[] {
    return typed.list().filter((entry) => entry.asked === entry.text);
  }

  /** The typed texts of the fields this write carries text for, each with the text it carries. */
  const textIn = (write: WriteOp) => (write.op === 'patch' ? TEXT_FIELDS.filter((field) => field in write.patch)
    .map((field) => [typed.get(write.id, field)?.text, shownText(write.patch[field])] as const) : []);
  /** The text a write carries is still what its field holds. */
  const isCurrent = (write: WriteOp) => textIn(write).every(([now, carried]) => now === carried);
  /** The person has since typed something else over the text of this unconfirmed write. (An Undo has no typed text.) */
  const superseded = (write: WriteOp) => textIn(write).some(([now, carried]) => now !== undefined && now !== carried);

  /** Keeps what is being typed into a field, over what the card showed when that began. Nothing is sent. */
  function typeText(id: string, field: TextField, text: string): void {
    typed.put({ itemId: id, field, base: shownText(projectedItem(id)?.[field]), ...typed.get(id, field), text });
    // A request that is being asked about or applied has its answer first: it may have landed.
    for (const entry of state.unconfirmed) {
      if (entry.recovery?.kind === 'not_applied' && superseded(entry.write) && !recovering.has(entry.requestId)) retire(entry);
    }
  }

  /**
   * The person left the field: its text is saved as it is now. It is sent at once, or when an earlier answer or the
   * Planner is back. Text found on this device that they have not changed stays as it is; see `sendKeptText`.
   */
  function saveText(id: string, field: TextField): Promise<WriteOutcome | null> {
    const entry = typed.get(id, field);
    return entry && !isKept(entry) ? askAndSend(entry) : Promise.resolve(null);
  }

  function askAndSend(entry: TypedText): Promise<WriteOutcome | null> {
    const invalid = ask(entry);
    return invalid ? Promise.resolve(invalid) : serial(entry.itemId, () => sendText(entry.itemId, entry.field));
  }

  /** Marks text to be saved, kept as the Planner will hold it (a title loses outer spaces), so that its answer can be matched exactly. */
  function ask(entry: TypedText): WriteOutcome | null {
    const checked = normalizeFields({ [entry.field]: textValue(entry.field, entry.text) }, { creating: false });
    if (!checked.ok) return localInvalid(checked.errors);
    const text = shownText((checked.value as ItemPatch)[entry.field]);
    const { kept: _answered, ...rest } = entry;
    typed.put({ ...rest, text, asked: text });
    return null;
  }

  /** Sends the text of a field, in its item's turn. While an earlier text has no known result, it waits. */
  async function sendText(id: string, field: TextField): Promise<WriteOutcome | null> {
    const entry = asked().find((other) => other.itemId === id && other.field === field);
    if (!entry) return null;
    const { asked: text, ...carried } = entry;
    const before = textOnItsWay(state, id, field);
    if (queueEnabled && before.at(-1) !== text && (before.length || isOffline())) return waits('typed text');
    // From here the request carries it, and unless it is known not to have been saved, nothing sends it again by itself.
    typed.put(carried);
    let outcome: WriteOutcome | null = null;
    if (before.length) {
      if (before.at(-1) !== text) outcome = localInvalid([{ field, message: 'Resolve the previous change before editing this item.' }]);
    } else {
      const base = { [field]: entry.base === null ? undefined : textValue(field, entry.base) };
      outcome = await fromBase(id, base, () => patchOnce(id, { [field]: textValue(field, text!) }, { base, text: true }));
    }
    const now = typed.get(id, field);
    if (now && now.asked === undefined && outcome?.status === 'failed' && outcome.queued) typed.put({ ...now, asked: text });
    set({});
    return outcome;
  }

  /** Keep mine: saves the text as it is now over what the Planner holds now. */
  function keepText(id: string, field: TextField): Promise<WriteOutcome | null> {
    const [entry, item] = [typed.get(id, field), confirmedItem(id)];
    return entry ? askAndSend(item ? { ...entry, base: shownText(item[field]) } : entry) : Promise.resolve(null);
  }

  /** Send, for text found on this device: saves it, unless the field changed in the Planner meanwhile. Then the person chooses. */
  function sendKeptText(id: string, field: TextField): Promise<WriteOutcome | null> {
    const entry = typed.get(id, field);
    return entry ? askAndSend(entry) : Promise.resolve(null);
  }

  function discardText(id: string, field: TextField): void {
    typed.settle(id, field, 'discarded');
    set({});
  }

  /**
   * Discards what was typed since the field was last left. Text already on its way is not taken back, and while the
   * field is shown as changed elsewhere, the text is kept until the person chooses.
   */
  function revertText(id: string, field: TextField): void {
    const entry = typed.get(id, field);
    if (!entry || changedElsewhere(state, entry)) return;
    const left = entry.asked ?? textOnItsWay(state, id, field).at(-1) ?? entry.kept;
    if (left === undefined) discardText(id, field);
    else typed.put({ ...entry, text: left });
  }

  function moveItem(id: string, status: Status, anchor: Anchor): Promise<WriteOutcome> {
    const made: { id: string; seen: Place | undefined } = { id, seen: confirmedItem(id) };
    waitingMoves.add(made);
    return inTurn(id, async () => {
      waitingMoves.delete(made);
      const item = confirmedItem(id);
      if (!item || !state.confirmed) return { status: 'failed', error: { kind: 'not_found' } };
      if (made.seen && movedSince(made.seen, item)) {
        // As when the Planner refuses it: someone else has moved the card since.
        const error: PlannerError = { kind: 'revision_conflict', current: item };
        applyError({ op: 'move', id, revision: made.seen.revision, status, anchor }, nextRequestId(), error, heard);
        return { status: 'failed', error };
      }
      const restore = restoreAnchor(state.confirmed.items, id)!;
      const fromStatus = item.status;
      return submit(id, { op: 'move', id, revision: item.revision, status, anchor }, () => itemOnItsWay(id) ?? item, (result) => (
        result.item && result.item.revision !== item.revision
          ? { type: 'move', itemId: id, fromStatus, placed: { status, position: result.item.position, revision: result.item.revision }, restore } : null
      ), 'Moved');
    });
  }

  function archiveItem(id: string, archived: boolean): Promise<WriteOutcome> {
    return inTurn(id, async () => {
      const item = confirmedItem(id);
      if (!item) return { status: 'failed', error: { kind: 'not_found' } };
      return submit(id, { op: 'setArchived', id, revision: item.revision, archived }, () => itemOnItsWay(id) ?? item, (result) => (
        result.changed.length ? { type: 'archive', itemId: id, archived } : null
      ), archived ? 'Archived' : 'Restored');
    });
  }

  // ---------------------------------------------------------------- undo

  function setUndo(entries: UndoEntry[]) {
    // A failed or immediately reversed schedule must not evict the oldest saved edit.
    const oldest = entries.filter((e) => e.action.type !== 'scheduling' && !undoing.has(e.id)).at(-UNDO_LIMIT);
    undoHistory = oldest ? entries.slice(entries.indexOf(oldest)) : entries;
    set({ undo: undoHistory.slice(-UNDO_LIMIT) });
  }

  function forgetUndo(id: string) {
    setUndo(undoHistory.filter((entry) => entry.id !== id));
  }

  function undoBlock(id: string): string | undefined {
    if (state.held) return 'Not undone: Planner writes are paused.';
    if (hasUnconfirmed(id)) return 'Check the unconfirmed change to this item before undoing.';
    if (hasQueued(id)) return 'Not undone: this item has changes queued on this device.';
  }

  async function runUndo(entryId?: string): Promise<UndoOutcome> {
    const entry = entryId === undefined ? state.undo.at(-1) : state.undo.find((e) => e.id === entryId);
    if (!entry) return { status: 'empty' };
    const { itemId } = entry.action;
    if (undoing.has(entry.id)) return { status: 'in_progress' };
    const blocked = undoBlock(itemId);
    if (blocked) return { status: 'refused', message: blocked };
    if (entryId !== undefined && state.undo.some((e) => e.action.itemId === itemId && e.id !== entry.id
      && (e.action.type === 'scheduling' || undoing.has(e.id)))) {
      return { status: 'refused', message: 'Wait for the current change to this item before undoing.' };
    }
    // Keep the claimed entry in place through both writes. A second shortcut must not reach an older Create.
    undoing.add(entry.id);
    let untouched = false;
    const schedule = pendingSchedules.get(entry.id);
    return inTurn<UndoOutcome>(itemId, async () => {
      const saved = schedule && await schedule;
      if (saved && saved.status !== 'saved') return saved;
      const action = undoHistory.find((e) => e.id === entry.id)?.action;
      if (!action || action.type === 'scheduling') return { status: 'refused', message: 'There was no saved change to undo.' };
      const reason = undoBlock(itemId);
      if (reason) return { status: 'refused', message: reason };
      for (let attempt = 0; attempt < 2; attempt += 1) {
        const current = confirmedItem(action.itemId);
        if (!current) return { status: 'refused', message: 'Not undone: the item is no longer available.' };
        if (saved && current.revision !== saved.result.item?.revision) {
          return { status: 'refused', message: 'Not undone: the item changed after scheduling.' };
        }
        let write: WriteOp;
        if (action.type === 'patch') {
          const changed = (Object.keys(action.after) as PatchField[]).filter((f) => !sameValue(writableValue(f, current[f]), action.after[f]));
          if (changed.length) return { status: 'refused', message: notChangedMessage(changed.map((f) => FIELD_LABEL[f])) };
          write = { op: 'patch', id: current.id, revision: current.revision, patch: clone(action.before) as ItemPatch };
        } else if (action.type === 'move') {
          if (movedSince(action.placed, current)) return { status: 'refused', message: notChangedMessage([current.status === action.placed.status ? 'Place' : 'Status']) };
          write = { op: 'move', id: current.id, revision: current.revision, status: action.fromStatus, anchor: action.restore };
        } else {
          const archived = action.type === 'archive' ? action.archived : false;
          if (Boolean(current.archived_at) !== archived) return { status: 'refused', message: notChangedMessage(['Archived']) };
          write = { op: 'setArchived', id: current.id, revision: current.revision, archived: !archived };
        }
        const outcome = await dispatchWrite(write);
        if (outcome.status === 'saved') return { status: 'undone' };
        untouched = outcome.status === 'failed' && outcome.error.kind === 'unavailable';
        // An early Undo is pinned to the save reply. Only an ordinary Undo may re-check a stale swap.
        if (!saved && outcome.status === 'failed' && outcome.error.kind === 'revision_conflict' && attempt === 0) {
          set({ conflicts: state.conflicts.filter((c) => c.itemId !== action.itemId) });
          continue;
        }
        if (outcome.status === 'failed' && outcome.error.kind === 'order_conflict') {
          return { status: 'refused', message: 'Not undone: its old neighbour moved, so nothing was changed.' };
        }
        return outcome;
      }
      return { status: 'refused', message: 'Not undone: the item keeps changing; nothing was changed.' };
    }).finally(() => {
      undoing.delete(entry.id);
      // An undo the Planner never received changed nothing, so it can still be used.
      if (!untouched) forgetUndo(entry.id);
    });
  }

  // -------------------------------------------------------- reconciliation

  function updateEntry(requestId: string, change: (entry: UnconfirmedWrite) => UnconfirmedWrite) {
    set({ unconfirmed: state.unconfirmed.map((u) => u.requestId === requestId ? change(u) : u) });
  }

  const tracked = (requestId: string) => state.unconfirmed.find((u) => u.requestId === requestId);
  /** The one Check or Apply running for each request. */
  const recovering = new Map<string, Promise<RecoveryOutcome>>();

  /**
   * Asks about one request, once at a time: a second Check shares the first one's answer. An answer settles only the
   * request it is for, and does nothing when that was settled or dismissed meanwhile.
   */
  function recover(requestId: string, ask: (entry: UnconfirmedWrite) => Promise<() => RecoveryOutcome>): Promise<RecoveryOutcome> {
    const running = recovering.get(requestId);
    if (running) return running;
    const entry = tracked(requestId);
    if (!entry || entry.state === 'held') return Promise.resolve('missing');
    const asking = ask(entry).then((settle) => (tracked(requestId) ? settle() : 'missing')).finally(() => recovering.delete(requestId));
    recovering.set(requestId, asking);
    return asking;
  }

  /**
   * Ends a request that is known not to have landed, and lets its change go the ordinary way: typed text as it is now,
   * anything else through the queue, which compares it with what the Planner holds now. A change that does not say what
   * it was made over waits for the person's choice; so does one they did not Apply (`as`: 'kept').
   */
  function startOver({ requestId, write, base }: UnconfirmedWrite, as: 'queued' | 'kept' = 'queued'): RecoveryOutcome {
    recovery?.release(requestId);
    const item = 'id' in write ? confirmedItem(write.id) : undefined;
    let rest: WriteOp | null = write;
    together(() => {
      if (write.op === 'patch') {
        const patch = { ...write.patch };
        for (const field of TEXT_FIELDS) {
          const entry = typed.get(write.id, field);
          if (!entry || !(field in patch)) continue;
          if (as === 'queued' && entry.text === shownText(patch[field])) ask(entry);
          delete patch[field];
        }
        rest = Object.keys(patch).length ? { ...write, patch } : null;
      }
      // It was made before anything that waits in the queue.
      const again: QueuedWrite[] = rest && item ? [{
        queueId: newQueueId(), requestId: nextRequestId(), write: rest, queuedAt: stamp(),
        ...(base ? { base, state: as } : { base: clone(item), state: 'conflict', conflict: { fields: touchedBy(rest, item), current: clone(item) } }),
      }] : [];
      set({ unconfirmed: state.unconfirmed.filter((u) => u.requestId !== requestId), queued: [...again, ...state.queued] });
    });
    void resume();
    return 'resolved';
  }

  /** Ends a request that never landed and whose text the person has changed since. */
  function retire(entry: UnconfirmedWrite): RecoveryOutcome {
    notify('info', 'An unconfirmed change never reached the Planner. What you typed since replaces it.');
    return startOver(entry, 'kept');
  }

  function confirm(entry: UnconfirmedWrite, result: WriteResult | SettingsResult, message: string): RecoveryOutcome {
    savedAt = stamp();
    answered(savedAt);
    accept(entry.write, result, { unconfirmed: state.unconfirmed.filter((u) => u.requestId !== entry.requestId) });
    if (entry.write.op === 'move') placeAfter(entry.write, confirmedItem(entry.write.id), result);
    void resume();
    notify('info', message);
    return 'confirmed';
  }

  function recoveryFailure(entry: UnconfirmedWrite, error: PlannerRecoveryError, sentAt = heard): RecoveryOutcome {
    switch (error.kind) {
      case 'replay_indeterminate':
        answered(stamp());
        updateEntry(entry.requestId, (u) => ({ ...u, state: 'awaiting_decision', recovery: { kind: 'indeterminate', reason: error.reason, checkedAt: stamp() } }));
        return 'indeterminate';
      case 'unavailable':
        // The failed Check or Apply consumed the adapter's Apply authorization, so a `not_applied` answer no longer
        // stands: Apply needs a fresh Check.
        goOffline(error.reason);
        if (entry.recovery?.kind === 'not_applied') updateEntry(entry.requestId, ({ recovery: _previous, ...u }) => ({ ...u, state: 'unconfirmed' }));
        else set({});
        return 'stopped';
      case 'unknown': {
        // An apply whose answer was lost may have landed just now: back to unconfirmed, and Apply needs a new Check.
        if (isOffline()) answered(stamp());
        updateEntry(entry.requestId, ({ recovery: _previous, ...u }) => ({ ...u, state: 'unconfirmed' }));
        return 'still_unknown';
      }
      case 'request_id_reused':
        set({
          unconfirmed: state.unconfirmed.map((u) => u.requestId === entry.requestId ? { ...u, state: 'held' } : u),
          held: { requestId: entry.requestId, reason: 'The Planner reports this request ID was already used for a different change. This is a defect; the queue is held.' },
        });
        return 'stopped';
      default:
        // An apply the service refused rolled back: it did not land, now or before.
        if (error.kind === 'revision_conflict' && queueEnabled) {
          // Perhaps only the person's own earlier change altered the item.
          answered(stamp());
          movedOn(error.current, sentAt);
          return startOver(entry);
        }
        set({ unconfirmed: state.unconfirmed.filter((u) => u.requestId !== entry.requestId) });
        applyError(entry.write, entry.requestId, error, sentAt);
        if (hasWaiting()) void resume();
        if (error.kind === 'revision_conflict') notify('warning', 'An unconfirmed change was not applied: the item changed since. Its current version is shown.');
        else if (error.kind !== 'order_conflict') notify('danger', 'An unconfirmed change was rejected by the Planner.');
        return 'resolved';
    }
  }

  /** The explicit Check: a replay lookup. It never applies or re-sends the write. */
  const check = (requestId: string): Promise<RecoveryOutcome> => recover(requestId, async (entry) => {
    if (!recovery) return () => recoveryFailure(entry, { kind: 'replay_indeterminate', requestId, reason: 'unsupported' });
    try {
      const answer = await recovery.check(requestId);
      if (answer.outcome === 'replayed') return () => confirm(entry, answer.result, 'An unconfirmed change was already saved; confirmed.');
      return () => {
        answered(stamp());
        if (superseded(entry.write)) return retire(entry);
        updateEntry(requestId, (u) => ({ ...u, state: 'awaiting_decision', recovery: { kind: 'not_applied', checkedAt: stamp() } }));
        return 'not_applied';
      };
    } catch (reason) {
      return () => recoveryFailure(entry, recoveryErrorOf(reason, requestId, 'check'));
    }
  });

  /** Apply may be offered and run: a Check proved the write never landed, and it still holds what the person wants. */
  const applicable = (entry: UnconfirmedWrite | undefined) => recovery !== null && entry?.state === 'awaiting_decision'
    && entry.recovery?.kind === 'not_applied' && !superseded(entry.write);

  /** The explicit Apply: a replay resend, offered only after a Check proved the write never landed. */
  const apply = (requestId: string): Promise<RecoveryOutcome> => recover(requestId, async (entry) => {
    if (!applicable(entry)) return () => 'refused';
    const sentAt = heard;
    try {
      const answer = await recovery!.apply(requestId);
      return () => confirm(entry, answer.result, answer.outcome === 'applied_now' ? 'An unconfirmed change is now saved.' : 'An unconfirmed change was already saved; confirmed.');
    } catch (reason) {
      return () => recoveryFailure(entry, recoveryErrorOf(reason, requestId, 'apply'), sentAt);
    }
  });

  /** A Check can still change the answer: unchecked, not applied, or the Planner lacked the replay route. */
  const checkable = (u: UnconfirmedWrite) => u.state === 'unconfirmed'
    || (u.state === 'awaiting_decision' && (u.recovery?.kind === 'not_applied' || (u.recovery?.kind === 'indeterminate' && u.recovery.reason === 'unsupported')));

  /** Check now: looks up every checkable unconfirmed write, one at a time. Sends no write. */
  async function reconcile(): Promise<void> {
    if (state.held) return;
    flagPossiblySaved();
    for (const { requestId } of [...state.unconfirmed]) {
      if (state.held) return;
      const entry = tracked(requestId);
      if (!entry || !checkable(entry)) continue;
      if (await check(requestId) === 'stopped') return;
    }
  }

  // ----------------------------------------------------------------- flushing

  const queuedEntry = (queueId: string) => state.queued.find((q) => q.queueId === queueId);

  function changeEntry(queueId: string, change: (entry: QueuedWrite) => QueuedWrite) {
    set({ queued: state.queued.map((q) => q.queueId === queueId ? change(q) : q) });
  }

  function removeEntry(queueId: string) {
    set({ queued: state.queued.filter((q) => q.queueId !== queueId) });
  }

  /** Records the outcome for a caller of `resolveQueued` that is waiting for it. */
  function finish(queueId: string, outcome: QueueOutcome) {
    if (outcomes.has(queueId)) outcomes.set(queueId, outcome);
  }

  const titleOf = (entry: QueuedWrite): string => {
    const { write } = entry;
    if (write.op === 'updateSettings' || write.op === 'create') return 'Planner settings';
    return `“${confirmedItem(write.id)?.title ?? (entry.base as Item).title}”`;
  };

  /**
   * The compare and swap: what to do with a queued write against what the Planner holds now, field by field, three
   * ways (the base the user saw, the write, the current Planner version).
   */
  function decide(entry: QueuedWrite): Decision {
    const { write } = entry;
    if (write.op === 'updateSettings') {
      const current = state.confirmed?.settings;
      if (!current) return { kind: 'missing' };
      const base = entry.base as Settings;
      const keys = (Object.keys(write.settings) as (keyof Settings)[]).filter((key) => !sameValue(write.settings[key], base[key]));
      if (!keys.length) return { kind: 'drop' };
      const clash = keys.filter((key) => !sameValue(current[key], base[key]) && !sameValue(current[key], write.settings[key]));
      if (clash.length) return { kind: 'conflict', fields: clash, current: null, settings: clone(current) };
      if (keys.every((key) => sameValue(current[key], write.settings[key]))) return { kind: 'drop' };
      return { kind: 'send', write: { op: 'updateSettings', settings: { ...current, ...Object.fromEntries(keys.map((key) => [key, clone(write.settings[key])])) } } };
    }
    if (write.op === 'create') return { kind: 'missing' };
    const current = confirmedItem(write.id);
    if (!current) return { kind: 'missing' };
    const base = entry.base as Item;
    const conflict = (fields: string[]): Decision => ({ kind: 'conflict', fields, current: clone(current) });
    switch (write.op) {
      case 'patch': {
        const fields = Object.keys(write.patch) as PatchField[];
        const mine = (f: PatchField) => writableValue(f, write.patch[f]);
        const clash = fields.filter((f) => !sameValue(writableValue(f, base[f]), writableValue(f, current[f])) && !sameValue(writableValue(f, current[f]), mine(f)));
        if (clash.length) return conflict(clash);
        if (fields.every((f) => sameValue(writableValue(f, current[f]), mine(f)))) return { kind: 'drop' };
        return { kind: 'send', write: { ...write, revision: current.revision } };
      }
      case 'move': {
        const clash: string[] = [];
        // Even one that already has the status this move asks for: its place is the one someone else gave it.
        if (movedSince(base, current)) clash.push(current.status === base.status ? 'position' : 'status');
        if (Boolean(current.archived_at) !== Boolean(base.archived_at)) clash.push('archived');
        return clash.length ? conflict(clash) : { kind: 'send', write: { ...write, revision: current.revision } };
      }
      case 'setArchived':
        return Boolean(current.archived_at) === write.archived ? { kind: 'drop' } : { kind: 'send', write: { ...write, revision: current.revision } };
      default:
        return { kind: 'send', write: { ...write, revision: current.revision } };
    }
  }

  function markConflict(entry: QueuedWrite, decision: Extract<Decision, { kind: 'conflict' }>) {
    changeEntry(entry.queueId, (q) => ({
      ...q, state: 'conflict',
      conflict: { fields: decision.fields, current: decision.current, ...(decision.settings ? { settings: decision.settings } : {}) },
    }));
    notify('warning', `${titleOf(entry)} ${WAITING_CONFLICT}`);
  }

  function markRejected(entry: QueuedWrite, error: PlannerError) {
    changeEntry(entry.queueId, (q) => ({ ...q, state: 'rejected', error }));
    notify('warning', error.kind === 'not_found'
      ? `${titleOf(entry)} is no longer in the Planner, so its queued change was not sent.`
      : `The Planner rejected the queued change to ${titleOf(entry)}.`);
    finish(entry.queueId, { status: 'failed', error });
  }


  /** Sends the head entry of its target through the ordinary path, once its compare and swap passes. */
  async function sendHead(queueId: string): Promise<FlushStep> {
    for (let attempt = 0; attempt < 2; attempt += 1) {
      if (state.held) return 'stop';
      const entry = queuedEntry(queueId);
      if (!entry || entry.state !== 'queued' || awaitsCheck(entry.write)) return 'skipped';
      const decision = decide(entry);
      if (decision.kind === 'drop') {
        removeEntry(queueId);
        return 'dropped';
      }
      if (decision.kind === 'missing') {
        markRejected(entry, { kind: 'not_found' });
        return 'blocked';
      }
      if (decision.kind === 'conflict') {
        markConflict(entry, decision);
        return 'blocked';
      }
      const { write } = decision;
      const before = 'id' in write ? confirmedItem(write.id) : undefined;
      const requestId = nextRequestId();
      const sent = unknownResult(write, requestId, entry.base);
      changeEntry(queueId, (q) => ({ ...q, state: 'sending', requestId, write }));
      // The `sending` state is on this device before the send, so a restart cannot lose track of it.
      if (slot) await slot.settle();
      // A recovery answer can hold the store while the durable marker is saving.
      // Nothing was sent: restore the original queued identity before stopping.
      if (state.held) {
        changeEntry(queueId, () => entry);
        if (slot) await slot.settle();
        return 'stop';
      }
      let result: WriteResult | SettingsResult;
      const sentAt = heard;
      try {
        result = await send(write, requestId);
      } catch (reason) {
        const error = plannerErrorOf(reason, requestId);
        if (error.kind === 'unknown') {
          removeEntry(queueId);
          addUnconfirmed({}, sent);
          finish(queueId, { status: 'unconfirmed', requestId });
          return 'unknown';
        }
        if (error.kind === 'unavailable') {
          goOffline(error.reason);
          changeEntry(queueId, (q) => ({ ...q, state: 'queued' }));
          finish(queueId, { status: 'failed', error: { kind: 'unavailable', reason: reasonNow() }, queued: { queueId } });
          return 'stop';
        }
        answered(stamp());
        if (error.kind === 'revision_conflict') {
          // The item moved on since: its current version is the new confirmed one, and the swap is run once more.
          const current = movedOn(error.current, sentAt);
          changeEntry(queueId, (q) => ({ ...q, state: 'queued' }));
          if (attempt === 0) continue;
          markConflict(entry, { kind: 'conflict', fields: touchedBy(write, entry.base), current: clone(current) });
          return 'blocked';
        }
        if (error.kind === 'request_id_reused') {
          set({ held: { requestId, reason: 'The Planner reports this request ID was already used for a different change.' } });
          markRejected(entry, error);
          return 'stop';
        }
        markRejected(entry, error);
        if (error.kind === 'order_conflict') await refresh();
        return 'blocked';
      }
      savedAt = stamp();
      answered(savedAt);
      try {
        accept(write, result, { conflicts: state.conflicts.filter((c) => c.itemId !== targetOf(write)) });
        placeAfter(write, before, result, queueId);
      } finally {
        // The write is confirmed whatever happens to the local view: it is never left `sending`.
        removeEntry(queueId);
      }
      finish(queueId, { status: 'saved', result } as QueueOutcome);
      return 'sent';
    }
    return 'skipped';
  }

  /** The first queued write of each target that is waiting to be sent; a conflict or rejection holds its target, a kept one does not. */
  function nextSendable(tried: ReadonlySet<string>): QueuedWrite | null {
    if (state.held) return null;
    const seen = new Set<string>();
    for (const entry of state.queued) {
      const target = queueTarget(entry.write)!;
      if (entry.state === 'kept' || seen.has(target)) continue;
      seen.add(target);
      if (entry.state === 'queued' && !tried.has(entry.queueId)) return entry;
    }
    return null;
  }

  async function flush(refreshFirst: boolean): Promise<void> {
    if (slot) await ensureRestored();
    if (state.held) return;
    if (refreshFirst && !(await refresh())) return;
    flushDue = false;
    if (isOffline() || state.held) return;
    const tried = new Set<string>();
    let sent = 0;
    for (;;) {
      const entry = nextSendable(tried);
      if (!entry) break;
      tried.add(entry.queueId);
      const step = await serial(queueTarget(entry.write)!, () => sendHead(entry.queueId));
      if (step === 'sent') sent += 1;
      else if (step === 'stop') break;
    }
    for (const { itemId, field } of asked()) {
      if (isOffline() || state.held) break;
      const outcome = await serial(itemId, () => sendText(itemId, field));
      const title = `“${confirmedItem(itemId)?.title ?? 'An item'}”`;
      if (outcome?.status === 'saved') sent += 1;
      else if (outcome?.status !== 'failed' || outcome.queued) continue;
      else if (outcome.error.kind === 'revision_conflict') notify('warning', `${title} ${WAITING_CONFLICT}`);
      else {
        const reasons = outcome.error.kind === 'invalid' ? outcome.error.errors.map(({ message }) => `${message} `).join('') : '';
        notify('warning', `The Planner did not take what you typed as the ${field} of ${title}. ${reasons}It is kept on the card.`);
      }
    }
    if (sent) notify('info', `Sent ${plural(sent, 'queued change')}.`);
  }

  /** One flush at a time; a caller during a flush waits for it. */
  function runFlush(refreshFirst: boolean): Promise<void> {
    if (!queueEnabled) return Promise.resolve();
    flushing ??= flush(refreshFirst).finally(() => { flushing = null; });
    return flushing;
  }

  const hasWaiting = () => state.queued.some((q) => q.state === 'queued') || asked().length > 0;

  /** An unknown result was settled: reads the Planner again, then sends what waited for it. */
  async function resume(): Promise<void> {
    await flushing;
    if (await refresh() && hasWaiting()) await runFlush(false);
  }

  /** Drops one queued, conflicting or rejected write; the writes behind it for the same target may then be sent. */
  async function discard(entry: QueuedWrite): Promise<void> {
    set({ queued: state.queued.filter((q) => q.queueId !== entry.queueId), held: state.held?.requestId === entry.requestId ? null : state.held });
    if (!isOffline() && hasWaiting()) await runFlush(true);
  }

  /** After a read that just answered: sends what is owed, if the Planner is still there. */
  async function flushIfDue(): Promise<void> {
    if (!flushDue || isOffline()) return;
    flushDue = false;
    if (hasWaiting()) await runFlush(false);
  }

  // ------------------------------------------------------------------ restore

  /** Takes the stored entries, if this store is the first to claim them. None is sent by itself; `sending` ones become unconfirmed. */
  function ensureRestored(): Promise<void> {
    restoring ??= (async () => {
      const stored = await slot!.claim();
      const queued: QueuedWrite[] = [];
      const unconfirmed: UnconfirmedWrite[] = [];
      for (const { intent, ...entry } of stored.unconfirmed) {
        if (intent) {
          try {
            recovery?.adoptIntent?.(intent);
          } catch {
            // Not adopted: the entry stays and a Check will report no_intent.
          }
        }
        intents.set(entry.requestId, intent);
        // The adapter's Apply authorization does not survive a restart, so a stored `not_applied` or `held` answer is stale.
        const stale = entry.state === 'held' || (entry.state === 'awaiting_decision' && entry.recovery?.kind === 'not_applied');
        unconfirmed.push(stale ? (({ recovery: _stale, ...rest }) => ({ ...rest, state: 'unconfirmed' as const }))(entry) : entry);
      }
      for (const entry of stored.queued) {
        // Whether a `sending` write reached the Planner is unknown; it is never re-queued or re-sent.
        if (entry.state === 'sending') {
          intents.set(entry.requestId, null);
          unconfirmed.push({ requestId: entry.requestId, write: entry.write, attemptedAt: entry.queuedAt, baseVersion: 0, base: entry.base, state: 'unconfirmed', possiblySavedIds: [] });
        } else queued.push(entry.state === 'queued' ? { ...entry, state: 'kept' } : entry);
      }
      // Rejected reused IDs already survive in the v1 document; they remain a
      // store-wide hold until explicitly discarded, including after restart.
      const rejected = queued.find((q) => q.state === 'rejected' && q.error?.kind === 'request_id_reused');
      together(() => {
        typed.restore(stored.typed);
        set({
          queued: [...queued, ...state.queued], unconfirmed: [...unconfirmed, ...state.unconfirmed], durable: slot!.status(),
          held: state.held ?? (rejected ? { requestId: rejected.requestId, reason: 'The Planner reports this request ID was already used for a different change.' } : null),
        });
      });
      const restored = queued.length + unconfirmed.length + stored.typed.filter(({ itemId, field }) => !textOnItsWay(state, itemId, field).length).length;
      if (restored) notify('info', `Restored ${plural(restored, 'change')} kept on this device.`);
      if (stored.damaged) notify('warning', `HQ could not read ${plural(stored.damaged, 'change')} kept on this device. ${stored.damaged === 1 ? 'It was' : 'They were'} set aside, not deleted.`);
    })();
    return restoring;
  }

  return {
    getState: (): WorkState => state,
    subscribe(listener: () => void): () => void {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },

    async load(): Promise<void> {
      if (!state.confirmed) set({ load: 'loading' });
      if (slot) await ensureRestored();
      if (await refresh()) await flushIfDue();
    },

    /** Cheap version check while visible; pulls the snapshot when it moved, then reconciles. */
    async poll(): Promise<void> {
      if (slot) await ensureRestored();
      // What could not be kept on this device is tried again.
      if (slot?.status() === 'failed') void slot.settle();
      let current: number;
      try {
        current = await port.version();
      } catch (reason) {
        goOffline(readFailureReason(reason));
        set({});
        return;
      }
      if (isOffline() || !state.confirmed || state.refreshDue || current !== state.confirmed.stateVersion) await refresh();
      else {
        const at = stamp();
        goOnline(at);
        set({ lastSyncedAt: at });
      }
      // Unconfirmed writes are only flagged here; checking them waits for the user.
      if (state.unconfirmed.length) flagPossiblySaved();
      await flushIfDue();
    },

    /** Sends the queued writes now, in order, after refreshing. Nothing is sent while the Planner cannot be read. */
    flushQueued: (): Promise<void> => runFlush(true),
    /**
     * Keep mine: a conflicting write is sent again against what the Planner holds now (it is compared once more). Send: a
     * kept one is compared with what the user saw when making it. Discard: drops a write that is not being sent. Returns
     * the outcome of the entry's send, or null if it was not sent.
     */
    async resolveQueued(queueId: string, choice: 'keep_mine' | 'discard'): Promise<QueueOutcome | null> {
      const entry = queuedEntry(queueId);
      if (!entry) return null;
      if (choice === 'discard') {
        if (entry.state !== 'sending') await discard(entry);
        return null;
      }
      const current = entry.conflict?.settings ?? entry.conflict?.current;
      if (entry.state !== 'kept' && (entry.state !== 'conflict' || !current)) return null;
      const { conflict: _conflict, ...rest } = entry;
      outcomes.set(queueId, null);
      try {
        changeEntry(queueId, () => ({ ...rest, base: current ? clone(current) : entry.base, state: 'queued' }));
        if (!isOffline()) {
          await runFlush(true);
          // A flush already running may have passed this entry before it was queued again.
          if (queuedEntry(queueId)?.state === 'queued' && !isOffline()) await runFlush(false);
        }
        return outcomes.get(queueId) ?? null;
      } finally {
        outcomes.delete(queueId);
      }
    },
    /** Send all: everything found on this device for these items (null: the settings), each compared like any queued change. */
    async sendKept(of: (itemId: string | null) => boolean = () => true): Promise<void> {
      together(() => {
        for (const entry of typed.list()) if (of(entry.itemId) && awaitsSend(state, entry)) ask(entry);
        set({ queued: state.queued.map((q) => (q.state === 'kept' && of(targetOf(q.write)) ? { ...q, state: 'queued' } : q)) });
      });
      // A flush already running may have passed them.
      await flushing;
      await runFlush(true);
    },
    /** Drops a queued, kept, conflicting or rejected write; a `sending` one cannot be dropped. */
    discardQueued(queueId: string): void {
      const entry = queuedEntry(queueId);
      if (entry && entry.state !== 'sending') void discard(entry);
    },

    /** Creates at the top of its status (default Inbox). */
    async create(fields: NewItemFields): Promise<WriteOutcome> {
      const normalized = normalizeFields(fields, { creating: true, features: features() });
      if (!normalized.ok) return localInvalid(normalized.errors);
      return dispatchWrite({ op: 'create', fields: normalized.value as NewItemFields }, (result) => (
        result.item ? { type: 'create', itemId: result.item.id } : null
      ), 'Created');
    },
    patch: patchItem,
    /** Text typed on cards that the Planner has not confirmed (`typed.ts` has the rule), and the only ways to change it. */
    typed: { list: typed.list, stored: typed.stored, get: typed.get, subscribe: typed.subscribe },
    typeText,
    saveText,
    keepText,
    sendKeptText,
    discardText,
    revertText,
    /** Every status change, including status pills and selects (RW-7). */
    move: moveItem,
    setArchived: archiveItem,
    markReviewed(id: string): Promise<WriteOutcome> {
      return inTurn(id, async () => {
        const item = confirmedItem(id);
        if (!item) return { status: 'failed', error: { kind: 'not_found' } };
        return submit(id, { op: 'markReviewed', id, revision: item.revision }, () => itemOnItsWay(id) ?? item);
      });
    },
    updateSettings(settings: Settings): Promise<WriteOutcome<SettingsResult>> {
      return inTurn('settings', () => submit<SettingsResult>('settings', { op: 'updateSettings', settings: clone(settings) }, () => state.confirmed?.settings));
    },
    history: (id: string) => port.history(id),

    /** What closing HQ now would lose: the latest changes are not stored on this device yet, or could not be. */
    atRisk(): 'saving' | 'failed' | null {
      if (slot && waitingTurn) return 'saving';
      if (!slot || !(state.queued.length + state.unconfirmed.length + state.pending.length + typed.stored().length)) return null;
      return slot.saving() ? 'saving' : slot.status() === 'failed' ? 'failed' : null;
    },
    /** Resolves once the latest changes are stored on this device, or could not be. */
    settled: (): Promise<void> => slot?.settle() ?? Promise.resolve(),

    /** Ctrl/⌘+Z: consumes the newest entry. */
    undo: (): Promise<UndoOutcome> => runUndo(),
    /** A toast's Undo: consumes that entry if Ctrl/⌘+Z has not already. */
    undoEntry: (entryId: string): Promise<UndoOutcome> => runUndo(entryId),

    reconcile,
    /** The explicit Check of one unconfirmed write: a lookup only. */
    checkUnconfirmed: check,
    /**
     * The user's explicit Apply of one unconfirmed write that a Check proved never landed. It goes through the replay
     * route with the original intent and baseline, so the service applies it at most once. Otherwise nothing is sent.
     */
    async retryUnconfirmed(requestId: string): Promise<RecoveryOutcome> {
      // A Check that is still running decides first.
      await recovering.get(requestId);
      return apply(requestId);
    },
    /** True when Apply may be offered for this write: a Check proved it never landed. */
    canApply: (requestId: string): boolean => applicable(tracked(requestId)),
    /** Stops tracking one unconfirmed request; its effect stays unknown. Releases a hold it caused. */
    dismissUnconfirmed(requestId: string): void {
      recovery?.release(requestId);
      set({
        unconfirmed: state.unconfirmed.filter((u) => u.requestId !== requestId),
        held: state.held?.requestId === requestId ? null : state.held,
      });
      if (hasWaiting()) void resume();
      notify('warning', 'Stopped tracking an unconfirmed change. It may or may not have been saved.');
    },
    dismissConflict(itemId: string): void {
      set({ conflicts: state.conflicts.filter((c) => c.itemId !== itemId) });
    },
    dismissNotice(id: string): void {
      set({ notices: state.notices.filter((n) => n.id !== id) });
    },
    /** True when HQ references may be written to this Planner. */
    canWriteHqReferences: () => features().includes(HQ_REFERENCES_FEATURE),
  };
}

const shared = new Map<string, WorkStore>();

/** One store per key for the session; module remounts get the same instance back. */
export function sharedWorkStore(key: string, create: () => WorkStore): WorkStore {
  let store = shared.get(key);
  if (!store) shared.set(key, store = create());
  return store;
}
