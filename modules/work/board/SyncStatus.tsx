import { createContext, useContext, useSyncExternalStore, type ReactNode } from 'react';
import { Button, InlineNotice, StateView, StatusChip, StatusIndicator, type StatusTone } from '@hq/ui';
import {
  awaitsSend, changedElsewhere, DURABLE_SCOPE_NOTE, formatMoment, STATUS_LABEL, UNCONFIRMED_SCOPE_NOTE,
  type Item, type PatchField, type QueuedWrite, type UnconfirmedWrite, type WorkState, type WorkStore, type WriteOp,
} from '../core';
import { fieldWords } from '../detail/edits';
import { failureMessage, reportWrite } from './actions';
import type { Feedback } from './feedback';
import { useRetry } from './useRetry';
import './feedback.css';

// Save and freshness state for the Work surfaces (RW-5, RW-9, RX-5). An
// unconfirmed write is never shown as saved and is never re-sent on its own.
// Check asks the Planner whether it was saved and applies nothing. Only when that
// proves it never landed may the user Apply it, which the Planner applies at most
// once. A look-alike item is a flag, never proof.
//
// Where each state shows (flow assessment, "Feedback and states"): the save and connection state is one
// StatusIndicator in the Work top bar; held and unconfirmed writes are InlineNotices on the page they affect.

export const OFFLINE_BANNER = 'Planner service unreachable · changes paused';
export const POSSIBLY_SAVED_NOTE = 'A similar item appeared since. It may be this change, but that is not proof either way.';
export const APPLY_LABEL = 'Apply: save it now';
export const QUEUE_CONFLICT = 'Changed in the Planner while offline';
export const KEPT_TITLE = 'Not confirmed before HQ closed';

const UNCONFIRMED_SCOPE: Record<WorkState['durable'], string> = {
  ok: DURABLE_SCOPE_NOTE,
  off: UNCONFIRMED_SCOPE_NOTE,
  failed: 'Changes may not be saved on this device. Copy your edits before closing HQ.',
};

const READ_BACK = 'Read the board back to see whether it was saved; nothing will be sent for it.';

/** Why an unconfirmed write's row reads as it does; Apply appears only after a Check proved it never landed. */
export function recoveryText(entry: UnconfirmedWrite): string {
  if (entry.state === 'held') return 'Held · the Planner reported this request ID was reused';
  if (entry.state === 'unconfirmed') return 'Unconfirmed · Check asks the Planner whether it was saved; nothing is re-sent';
  const recovery = entry.recovery;
  if (recovery?.kind === 'not_applied') return 'Checked · not saved. Apply saves it now; the Planner applies it at most once';
  switch (recovery?.reason) {
    case 'evicted': return `Cannot be checked · the Planner no longer keeps its record. ${READ_BACK}`;
    case 'unsupported': return `Cannot be checked · this Planner offers no replay check. ${READ_BACK}`;
    case 'no_baseline': return `Cannot be checked · no earlier Planner version was recorded for it. ${READ_BACK}`;
    case 'no_intent': return `Cannot be checked · HQ no longer holds the original request. ${READ_BACK}`;
    default: return `Cannot be checked. ${READ_BACK}`;
  }
}

function zoneOf(state: WorkState): string | undefined {
  return state.confirmed?.settings.default_tz;
}

/** `known`: the item as last seen, to name one the Planner no longer has. */
export function describeWrite(write: WriteOp, state: WorkState, known?: Pick<Item, 'title'>): string {
  const title = (id: string) => {
    const item = state.items.find((candidate) => candidate.id === id) ?? known;
    return item ? `“${item.title}”` : 'an item';
  };
  switch (write.op) {
    case 'create': return `New item “${write.fields.title}”`;
    case 'patch': return `Edit to ${title(write.id)}`;
    case 'move': return `Move of ${title(write.id)} to ${STATUS_LABEL[write.status]}`;
    case 'setArchived': return `${write.archived ? 'Archive' : 'Restore'} of ${title(write.id)}`;
    case 'markReviewed': return `Review mark on ${title(write.id)}`;
    case 'updateSettings': return 'Planner settings';
  }
}

// ------------------------------------------------------------ the one save and connection indicator

export interface SyncIndicatorModel {
  readonly tone: StatusTone;
  readonly label: string;
  readonly detail?: string;
  /** In progress: the indicator shows a spinner in place of its shape. */
  readonly busy?: boolean;
  /** The one text action: Check asks the Planner (and sends nothing); Try again reads the Planner once more. */
  readonly action?: { readonly kind: 'check' | 'retry'; readonly label: string };
}

/**
 * The top-bar indicator as a pure mapping from Work state: Saving…, Saved · 10:42, N unconfirmed · Check, or
 * Offline · last synced 10:42 · changes paused. `null` while idle, so a calm board shows nothing. Offline is
 * judged from the store's own save state, and with no snapshot yet the page's full-page state speaks instead.
 */
export function syncIndicator(state: WorkState, zone: string | undefined = zoneOf(state)): SyncIndicatorModel | null {
  const synced = state.lastSyncedAt ? formatMoment(state.lastSyncedAt, zone) : null;
  const { save } = state;
  if (save.kind === 'offline' || (state.load === 'unavailable' && state.confirmed !== null)) {
    // With no snapshot the page's own state carries the one Try again, so the bar only says what is true.
    const snapshot = state.confirmed !== null;
    // With a durable copy on this device edits are still taken and kept; say so rather than "paused".
    const kept = state.durable === 'ok';
    const tail = kept ? 'changes kept on this device' : 'changes paused';
    return {
      tone: 'danger', label: 'Offline',
      detail: snapshot ? `${synced ? `last synced ${synced}` : 'not synced yet'} · ${tail}` : tail,
      ...(snapshot ? { action: { kind: 'retry' as const, label: 'Try again' } } : {}),
    };
  }
  switch (save.kind) {
    case 'unconfirmed': return { tone: 'unknown', label: `${save.count} unconfirmed`,
      ...(state.held ? {} : { action: { kind: 'check' as const, label: 'Check' } }) };
    case 'queued': return { tone: 'warning', label: `${save.count} queued`,
      detail: state.durable === 'ok' ? 'kept on this device' : 'waiting for the Planner' };
    case 'saving': return { tone: 'neutral', label: 'Saving…', busy: true };
    case 'saved': return { tone: 'success', label: 'Saved', detail: formatMoment(save.at, zone) };
    default: return null;
  }
}

/**
 * Set by the Work top bar, which already carries the indicator and the offline state. Surfaces that would repeat
 * them (the board header's save state, the offline bar) stay quiet inside it and speak when mounted alone.
 */
export const TopBarStatusContext = createContext(false);

export function TopBarStatus({ children }: { children: ReactNode }) {
  return <TopBarStatusContext.Provider value={true}>{children}</TopBarStatusContext.Provider>;
}

/** The save and connection state as a StatusIndicator. */
export function SyncIndicator({ store, state, actionsInBanner = false }: { store: WorkStore; state: WorkState; actionsInBanner?: boolean }) {
  const model = syncIndicator(state);
  const { checking, retry } = useRetry(() => (model?.action?.kind === 'check' ? store.reconcile() : store.poll()));
  if (!model) return null;
  const action = actionsInBanner ? undefined : model.action;
  // While a Check or Try again is running the one action becomes a busy "Checking…" and cannot be pressed twice.
  if (checking && action) return <StatusIndicator tone="neutral" label="Checking…" busy />;
  return (
    <StatusIndicator
      tone={model.tone} label={model.label} detail={model.detail} busy={model.busy}
      action={action ? { label: action.label, onAction: retry } : undefined}
    />
  );
}

/** The full-page state for a Planner that has never answered: one Try again, which reads once and says "Checking…". */
export function UnavailableState({ store, description }: { store: WorkStore; description: string }) {
  const { checking, retry } = useRetry(() => store.load());
  return (
    <StateView
      state="unavailable" title="Planner service unreachable" description={description}
      action={{ label: checking ? 'Checking…' : 'Try again', onAction: retry }}
    />
  );
}

/** The compact save state for a page header. Inside the Work top bar it stays quiet: the bar shows it once. */
export function SaveState({ store, state }: { store: WorkStore; state: WorkState }) {
  const inBar = useContext(TopBarStatusContext);
  return inBar ? null : <SyncIndicator store={store} state={state} actionsInBanner />;
}

// ------------------------------------------------------------ notices on the page

function UnconfirmedRow({ entry, store, state }: { entry: UnconfirmedWrite; store: WorkStore; state: WorkState }) {
  const flagged = entry.possiblySavedIds
    .map((id) => state.confirmed?.items.find((item) => item.id === id))
    .filter((item) => item !== undefined);
  return (
    <li className="work-unconfirmed-row" data-state={entry.state}>
      <div className="work-unconfirmed-text">
        <strong>{describeWrite(entry.write, state)}</strong>
        <span className="hq-meta">
          {recoveryText(entry)}
        </span>
        {flagged.length > 0 && (
          <span className="work-possibly-saved" role="note">
            <StatusChip tone="unknown" label="Possibly already saved" />
            <span>{POSSIBLY_SAVED_NOTE} Look-alike: {flagged.map((item) => `“${item.title}”`).join(', ')}.</span>
          </span>
        )}
      </div>
      <div className="work-unconfirmed-actions">
        {store.canApply(entry.requestId) && (
          <Button size="sm" onClick={() => void store.retryUnconfirmed(entry.requestId)}>{APPLY_LABEL}</Button>
        )}
        {state.held?.requestId !== entry.requestId &&
          <Button size="sm" variant="ghost" onClick={() => store.dismissUnconfirmed(entry.requestId)}>Stop tracking</Button>}
      </div>
    </li>
  );
}

/** Queued writes that wait for the user: the Planner changed what they touch, or refused them. */
export const stuckWrites = (state: WorkState): QueuedWrite[] => state.queued.filter((entry) => entry.state === 'conflict' || entry.state === 'rejected');

/** A field's queued value as text the user can read and copy, one list entry per line. */
function plainValue(value: unknown): string {
  if (!Array.isArray(value)) return String(value ?? 'Not set');
  return value.map((entry: Record<string, unknown>) => ['text', 'label', 'url', 'kind', 'value', 'time', 'end_time', 'note']
    .map((key) => entry[key]).filter(Boolean).join(' · ')).join('\n');
}

/** What the user entered for a field, to read and copy. */
function YourValue({ field, value }: { field: PatchField; value: unknown }) {
  return (
    <label className="work-field">
      <span className="work-field-label">Your {fieldWords([field])}</span>
      <textarea className="work-input" readOnly rows={3} value={plainValue(value)} />
    </label>
  );
}

/**
 * Typed text that needs a choice while its card cannot ask: the field changed elsewhere and the card is not open, or
 * the Planner no longer has the card.
 */
export function TypedNotices({ store, state, feedback, openItemId }: { store: WorkStore; state: WorkState; feedback: Feedback; openItemId: string | null }) {
  const typed = useSyncExternalStore(store.typed.subscribe, store.typed.list, store.typed.list);
  const waiting = typed.flatMap((entry) => {
    const gone = state.confirmed !== null && !state.confirmed.items.some((item) => item.id === entry.itemId);
    return gone || (entry.itemId !== openItemId && changedElsewhere(state, entry)) ? [{ ...entry, gone }] : [];
  });
  if (!waiting.length) return null;
  return (
    <div className="work-sync">
      {waiting.map(({ itemId, field, text, gone }) => {
        const discard = () => store.discardText(itemId, field);
        const keep = async () => {
          const outcome = await store.keepText(itemId, field);
          if (outcome) reportWrite(feedback, outcome, `Kept your ${fieldWords([field])}`);
        };
        return (
          <InlineNotice
            key={`${itemId} ${field}`} tone="warning" live="polite"
            title={gone ? failureMessage({ kind: 'not_found' })! : 'Changed elsewhere'}
            actions={gone ? [{ label: 'Discard', onAction: discard }] : [{ label: 'Keep mine', onAction: () => void keep() }, { label: 'Use theirs', onAction: discard }]}
          >
            {describeWrite({ op: 'patch', id: itemId, revision: 0, patch: {} }, state)}
            <YourValue field={field} value={text} />
          </InlineNotice>
        );
      })}
    </div>
  );
}

/**
 * What HQ found on this device when it opened: nobody can tell whether it was sent, or whether another window is still
 * at it. Send compares it with the Planner and sends it; Discard drops it. `of`: the items this place speaks for.
 */
export function KeptNotices({ store, state, feedback, of }: { store: WorkStore; state: WorkState; feedback: Feedback; of(itemId: string | null): boolean }) {
  const typed = useSyncExternalStore(store.typed.subscribe, store.typed.list, store.typed.list);
  const texts = typed.filter((entry) => of(entry.itemId) && awaitsSend(state, entry));
  const writes = state.queued.filter(({ state: at, write }) => at === 'kept' && of('id' in write ? write.id : null));
  const count = texts.length + writes.length;
  if (!count) return null;
  return (
    <div className="work-sync">
      {count > 1 && (
        <InlineNotice
          tone="warning" variant="bar" live="polite" title={`${count} changes not confirmed before HQ closed`}
          actions={[{ label: 'Send all', onAction: () => void store.sendKept(of) }]}
        >
          HQ sends them only when you say so.
        </InlineNotice>
      )}
      {writes.map((entry) => <QueuedNotice key={entry.queueId} entry={entry} store={store} state={state} live="polite" />)}
      {texts.map(({ itemId, field, text }) => (
        <InlineNotice
          key={`${itemId} ${field}`} tone="warning" live="polite" title={KEPT_TITLE}
          actions={[
            { label: 'Send', onAction: () => void store.sendKeptText(itemId, field).then((outcome) => { if (outcome) reportWrite(feedback, outcome, `Saved ${fieldWords([field])}`); }) },
            { label: 'Discard', onAction: () => store.discardText(itemId, field) },
          ]}
        >
          {describeWrite({ op: 'patch', id: itemId, revision: 0, patch: {} }, state)}
          <YourValue field={field} value={text} />
        </InlineNotice>
      ))}
    </div>
  );
}

/**
 * One queued write that waits for the user, with what it holds. Keep mine or Send compares it with the Planner and sends
 * it; Discard drops it. It stays on this device until one of them is chosen.
 */
export function QueuedNotice({ entry, store, state, live }: { entry: QueuedWrite; store: WorkStore; state: WorkState; live: 'assertive' | 'polite' }) {
  const { write } = entry;
  const send = { conflict: 'Keep mine', kept: 'Send' }[entry.state as string];
  return (
    <InlineNotice
      tone="warning" live={live}
      title={entry.state === 'conflict' ? QUEUE_CONFLICT : entry.state === 'kept' ? KEPT_TITLE : (entry.error && failureMessage(entry.error)) ?? 'The Planner rejected this change.'}
      actions={[
        ...(send ? [{ label: send, onAction: () => void store.resolveQueued(entry.queueId, 'keep_mine') }] : []),
        { label: 'Discard', onAction: () => store.discardQueued(entry.queueId) },
      ]}
    >
      {describeWrite(write, state, 'title' in entry.base ? entry.base : undefined)}
      {write.op === 'patch' && (Object.keys(write.patch) as PatchField[]).map((field) => <YourValue key={field} field={field} value={write.patch[field]} />)}
    </InlineNotice>
  );
}

/**
 * Problems with writes, in context: queued writes that need a choice, the held queue and the unconfirmed list, each a compact InlineNotice that keeps
 * the board readable below it. The offline notice shows here only when no Work top bar already says so.
 */
export function SyncBanners({ store, state }: { store: WorkStore; state: WorkState }) {
  const inBar = useContext(TopBarStatusContext);
  const poll = useRetry(() => store.poll());
  const check = useRetry(() => store.reconcile());
  // Before any snapshot the page's own unavailable view says this; the notice is for a stale, shown board.
  const offline = state.confirmed !== null && (state.save.kind === 'offline' || state.load === 'unavailable');
  const synced = state.lastSyncedAt ? formatMoment(state.lastSyncedAt, zoneOf(state)) : null;
  const stuck = stuckWrites(state);
  // Said for as long as it is true: a restart would lose these.
  const typed = useSyncExternalStore(store.typed.subscribe, store.typed.list, store.typed.list);
  const notKept = state.durable === 'failed' && state.queued.length + state.unconfirmed.length + typed.length > 0;
  if (!(offline && !inBar) && !notKept && !state.held && state.unconfirmed.length === 0 && stuck.length === 0) return null;
  return (
    <div className="work-sync">
      {offline && !inBar && (
        <InlineNotice
          tone="warning" variant="bar" live="polite"
          title={`Offline · ${synced ? `last synced ${synced}` : 'not synced yet'}`}
          actions={[{ label: poll.checking ? 'Checking…' : 'Try again', onAction: poll.retry }]}
        >
          {state.durable === 'ok' ? 'Changes are kept on this device until the Planner is available.'
            : `${OFFLINE_BANNER}. What you see may be out of date.`}
        </InlineNotice>
      )}
      {notKept && (
        <InlineNotice tone="danger" variant="bar" live="assertive" title="Not kept on this device">
          HQ could not save your latest changes on this device. Keep HQ open until the Planner has them, or copy them first.
        </InlineNotice>
      )}
      {state.held && (
        <InlineNotice
          tone="danger" variant="bar" title="Queue held"
          actions={[{ label: 'Stop tracking', onAction: () => store.dismissUnconfirmed(state.held!.requestId) }]}
        >
          {`${state.held.reason} Nothing more is checked or sent until you stop tracking it.`}
        </InlineNotice>
      )}
      {stuck.map((entry) => <QueuedNotice key={entry.queueId} entry={entry} store={store} state={state} live="polite" />)}
      {state.unconfirmed.length > 0 && (
        <section className="work-unconfirmed" aria-label="Unconfirmed changes">
          <InlineNotice
            tone="unknown" variant="bar" live="off" title={`${state.unconfirmed.length} unconfirmed`}
            actions={state.held || (inBar && syncIndicator(state)?.action?.kind === 'check')
              ? [] : [{ label: check.checking ? 'Checking…' : 'Check now', onAction: check.retry }]}
          >
            {UNCONFIRMED_SCOPE[state.durable]}
          </InlineNotice>
          <ul className="work-unconfirmed-list">
            {state.unconfirmed.map((entry) => <UnconfirmedRow key={entry.requestId} entry={entry} store={store} state={state} />)}
          </ul>
        </section>
      )}
    </div>
  );
}

/** Last-synced freshness, so a stale view never reads as current (RX-5). */
export function Freshness({ state }: { state: WorkState }) {
  if (state.load === 'unavailable' && !state.confirmed) return <StatusChip tone="unavailable" label="Not connected" />;
  if (!state.lastSyncedAt) return <StatusChip tone="unknown" label="Not synced yet" />;
  const offline = state.save.kind === 'offline';
  return <StatusChip tone={offline ? 'warning' : 'success'} label={offline ? 'Stale' : 'Synced'} detail={formatMoment(state.lastSyncedAt, zoneOf(state))} />;
}
