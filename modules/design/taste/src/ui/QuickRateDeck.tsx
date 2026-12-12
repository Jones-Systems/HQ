import { useEffect, useId, useLayoutEffect, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import { Button, InlineNotice, Kbd, Presence, StatusIndicator, useListMotion, useToast } from '@hq/ui';
import {
  RATING_VALUES, type ProjectId, type RatingValue, type TasteClientPort, type TasteCommand, type TasteScope, type TasteSnapshot,
} from '../contract.ts';
import { DeckCard, type DeckCardHandle } from './DeckCard.tsx';
import {
  QUICK_RATINGS, STAMP_WORDS, choiceDirection, choiceForKey, choiceText, classifyAppend, deckImageUrl, deckItemKey,
  deckOrigin, deckSubject, prepareRating, pushRecent, scaleFocusTarget, snapshotHasCommand,
  type DeckChoice, type DeckOutcome, type RecentRating,
} from './deck-model.ts';
import { useTasteQueue, type TasteQueueItem, type TasteQueueValue } from './queue-context.ts';
import { ratingSlots, type NewId } from './view-model.ts';
import './deck.css';

export interface QuickRateDeckProps {
  readonly client: TasteClientPort;
  readonly scope: TasteScope;
  readonly snapshot: TasteSnapshot | null;
  /** In the full workspace the scope and journal status live beside the artwork. */
  readonly controls?: ReactNode;
  readonly sessionOnly?: boolean;
  readonly onPendingChange?: (pending: boolean) => void;
  /**
   * The project the panel's client reads through. `scope` only says where a rating applies: a general-scope rating
   * made from a project-bound panel is still recorded as general, but the journal is read through this project.
   */
  readonly projectId: ProjectId | null;
  readonly newId: NewId;
  /** The journal is read-only, or another save is in flight. */
  readonly disabled: boolean;
  /** Read the snapshot again. Called after a confirmed save, and after a refusal that a stale read could have caused. */
  readonly onSaved: () => void;
}

/** Toast ids: a rating confirmation updates in place, and one problem toast at a time is kept for the deck. */
const TOAST_RATED = 'taste-deck-rated';
const TOAST_PROBLEM = 'taste-deck-problem';
const SAVED_VISIBLE_MS = 6000;

type Phase =
  | { readonly kind: 'idle' }
  | { readonly kind: 'saving'; readonly item: TasteQueueItem; readonly choice: DeckChoice }
  | { readonly kind: 'unknown'; readonly item: TasteQueueItem }
  | { readonly kind: 'failed'; readonly item: TasteQueueItem; readonly message: string };

interface Unconfirmed { readonly item: TasteQueueItem; readonly value: RatingValue; readonly command: TasteCommand }

/**
 * "Waiting to rate": the items other views sent to Taste, one card at a time with the next peeking behind it.
 * Without a queue only the panel's own controls can render. A rating is an overall liking assessment recorded in the
 * current scope through the panel's own client; the card leaves only once the journal confirms it, and a failed or
 * unknown save keeps the card where it is.
 */
export function QuickRateDeck(props: QuickRateDeckProps) {
  const queue = useTasteQueue();
  return queue ? <Deck {...props} queue={queue} /> : props.controls ?? null;
}

function useFrontImage({ items, readImage }: TasteQueueValue) {
  const item = items[0];
  const [loaded, setLoaded] = useState<{ item: TasteQueueItem; url: string | null } | null>(null);
  useEffect(() => {
    if (!item || !readImage) { setLoaded(null); return; }
    let active = true;
    void readImage().catch(() => null).then((url) => { if (active) setLoaded({ item, url }); });
    return () => { active = false; };
  }, [item, readImage]);
  const supplied = item?.imageUrl ?? (loaded && loaded.item === item ? loaded.url : undefined);
  const url = deckImageUrl(supplied ?? undefined, typeof location === 'undefined' ? '' : location.origin);
  // Even a relative path would issue a new request in an HTTP workspace.
  return { loading: !!readImage && loaded?.item !== item, url: url && /^(data:image\/|blob:)/iu.test(url) ? url : null };
}

function Deck({ client, scope, snapshot, projectId, newId, disabled, onSaved, queue, controls, sessionOnly, onPendingChange }:
  QuickRateDeckProps & { readonly queue: TasteQueueValue }) {
  const toast = useToast();
  const titleId = useId();
  const exactId = useId();
  const items = queue.items;
  const top = items[0];
  const image = useFrontImage(queue);
  const next = items[1];

  const [phase, setPhaseState] = useState<Phase>({ kind: 'idle' });
  const [recent, setRecent] = useState<readonly RecentRating[]>([]);
  const [skipped, setSkipped] = useState(0);
  const [justSaved, setJustSaved] = useState<(RecentRating & { receipt: string }) | null>(null);
  const [exactOpen, setExactOpen] = useState(false);
  const [recovery, setRecovery] = useState<'check' | 'retry' | null>(null);
  const groupRef = useRef<HTMLDivElement>(null);
  const cardRef = useRef<DeckCardHandle>(null);
  const doneRef = useRef<HTMLParagraphElement>(null);
  const hadFocus = useRef(false);
  const busy = useRef(false);
  const active = useRef(false);
  const phaseRef = useRef<Phase>({ kind: 'idle' });
  const unconfirmed = useRef<Unconfirmed | null>(null);
  // The card last handed back to the owner. Its removal reaches `latest` only after the next commit, so a key that
  // lands in between must not act on it a second time.
  const released = useRef<TasteQueueItem | null>(null);
  const recentRef = useListMotion<HTMLUListElement>(recent.map((entry) => entry.key));

  function setPhase(value: Phase) {
    phaseRef.current = value;
    setPhaseState(value);
    onPendingChange?.(value.kind === 'saving' || value.kind === 'unknown');
  }

  // Async work below reads the newest props through this, not the render it was created in. The functions use
  // only refs and state setters otherwise, so a handler or toast action from an earlier render stays correct.
  const latest = useRef({ client, scope, snapshot, projectId, newId, disabled, onSaved, queue, top, toast });
  useLayoutEffect(() => { latest.current = { client, scope, snapshot, projectId, newId, disabled, onSaved, queue, top, toast }; });
  useLayoutEffect(() => {
    active.current = true;
    return () => {
      active.current = false;
      if (unconfirmed.current) latest.current.toast.dismiss(TOAST_PROBLEM);
    };
  }, []);
  // A source can withdraw a handoff while a read or save is outstanding. A newly sent item,
  // including one with the same public id, cannot inherit the old command.
  const previous = useRef(top);
  useLayoutEffect(() => {
    if (previous.current === top) return;
    previous.current = top;
    released.current = null;
    if (unconfirmed.current) latest.current.toast.dismiss(TOAST_PROBLEM);
    unconfirmed.current = null;
    if (!busy.current && phaseRef.current.kind !== 'idle') setPhase({ kind: 'idle' });
  }, [top]);

  function finish() {
    busy.current = false;
    const last = phaseRef.current;
    if (active.current && last.kind !== 'idle' && last.item !== latest.current.top) {
      // The old command may have landed. Refresh the replacement's score without releasing it.
      setPhase({ kind: 'idle' });
      latest.current.onSaved();
    }
  }

  // Keep transient receipts below the choices so a timeout never moves a rating target.
  useEffect(() => {
    if (!justSaved) return;
    const timer = setTimeout(() => setJustSaved(null), SAVED_VISIBLE_MS);
    return () => clearTimeout(timer);
  }, [justSaved]);

  // Rating the last card removes the focused surface; keep keyboard focus in the deck instead of dropping to the page.
  useEffect(() => {
    if (top || !hadFocus.current) return;
    hadFocus.current = false;
    doneRef.current?.focus({ preventScroll: true });
  }, [top]);

  async function send(command: TasteCommand): Promise<DeckOutcome> {
    try {
      return classifyAppend(await latest.current.client.submit(command));
    } catch {
      return { kind: 'unknown' };
    }
  }

  /** Turns an outcome into what the owner sees. Only a confirmed save moves the card off and out of the queue. */
  async function settle(item: TasteQueueItem, value: RatingValue, command: TasteCommand | null, outcome: DeckOutcome) {
    const ctx = latest.current;
    if (!active.current || ctx.top !== item) return;
    if (outcome.kind === 'saved') {
      unconfirmed.current = null;
      await cardRef.current?.flyOff(choiceDirection({ kind: 'rate', value }));
      if (!active.current || latest.current.top !== item) return;
      const entry: RecentRating = { key: deckItemKey(item), label: item.label, value };
      setRecent((list) => pushRecent(list, entry));
      const receipt = sessionOnly ? 'Rated for this session' : command ? 'Saved' : 'Already saved';
      setJustSaved({ ...entry, receipt });
      ctx.toast.dismiss(TOAST_PROBLEM);
      const waiting = Math.max(0, latest.current.queue.items.length - 1);
      const rating = `“${item.label}” as ${STAMP_WORDS[value]} · ${value}`;
      ctx.toast.success(sessionOnly ? `Rated ${rating} for this session` : `${receipt} ${rating}`, {
        id: TOAST_RATED, meta: `${ctx.scope.kind === 'general' ? 'General taste' : 'Project taste'} · ${waiting} waiting`,
      });
      released.current = item;
      ctx.queue.onRated(item);
      ctx.onSaved();
      setPhase({ kind: 'idle' });
    } else if (outcome.kind === 'failed') {
      unconfirmed.current = null;
      cardRef.current?.snapBack();
      setJustSaved(null);
      setPhase({ kind: 'failed', item, message: outcome.message });
      ctx.toast.error("Couldn't save the rating", { id: TOAST_PROBLEM, description: `${outcome.message} “${item.label}” is still waiting.` });
      // A refusal can come from a stale read (the rating changed elsewhere); read again so the next try is current.
      ctx.onSaved();
    } else {
      if (command) unconfirmed.current = { item, value, command };
      cardRef.current?.snapBack();
      setJustSaved(null);
      setPhase({ kind: 'unknown', item });
      ctx.toast.unknown('Rating not confirmed', {
        id: TOAST_PROBLEM, description: `“${item.label}” may or may not be saved, so it stays in the deck until you check.`,
        action: { label: 'Check', onAction: () => { void check(); }, dismiss: false },
      });
    }
  }

  async function act(choice: DeckChoice) {
    const ctx = latest.current;
    const item = ctx.top;
    if (!active.current || !ctx.snapshot || !item || item === released.current || busy.current || ctx.disabled || phaseRef.current.kind === 'unknown') return;
    busy.current = true;
    try {
      setJustSaved(null);
      setPhase({ kind: 'saving', item, choice });
      if (choice.kind === 'skip') {
        await cardRef.current?.flyOff('down');
        if (!active.current || latest.current.top !== item) return;
        setSkipped((n) => n + 1);
        setPhase({ kind: 'idle' });
        released.current = item;
        ctx.queue.onSkipped(item);
        return;
      }
      const prepared = prepareRating(ctx.snapshot, ctx.scope, deckSubject(item), choice.value, ctx.newId);
      if (prepared.kind === 'already-saved') {
        await settle(item, choice.value, null, { kind: 'saved' });
        return;
      }
      await settle(item, choice.value, prepared.command, await send(prepared.command));
    } finally {
      finish();
    }
  }

  /** Reads the journal back to see whether the unconfirmed entry is there. Writes nothing. */
  async function check() {
    const pending = unconfirmed.current;
    const ctx = latest.current;
    if (!active.current || !pending || pending.item !== ctx.top || busy.current) return;
    busy.current = true;
    setRecovery('check');
    try {
      const fresh = await ctx.client.snapshot(ctx.projectId);
      if (!active.current || pending.item !== latest.current.top) return;
      if (snapshotHasCommand(fresh, pending.command)) {
        await settle(pending.item, pending.value, pending.command, { kind: 'saved' });
      } else {
        ctx.toast.unknown('Not in the journal yet', {
          id: TOAST_PROBLEM, description: 'Retrying sends the same entry and cannot duplicate it.',
          action: { label: 'Retry', onAction: () => { void retry(); }, dismiss: false },
        });
      }
    } catch {
      if (!active.current || pending.item !== latest.current.top) return;
      ctx.toast.unknown("Couldn't read the journal", {
        id: TOAST_PROBLEM, description: 'The rating is still unconfirmed. Nothing was changed.',
        action: { label: 'Check', onAction: () => { void check(); }, dismiss: false },
      });
    } finally {
      finish();
      setRecovery(null);
    }
  }

  /** Sends the same entry again. Its client event id is unchanged, so the journal cannot record it twice. */
  async function retry() {
    const pending = unconfirmed.current;
    if (!active.current || !pending || pending.item !== latest.current.top || busy.current || latest.current.disabled) return;
    busy.current = true;
    setRecovery('retry');
    try {
      await settle(pending.item, pending.value, pending.command, await send(pending.command));
    } finally {
      finish();
      setRecovery(null);
    }
  }

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.nativeEvent.isComposing || event.shiftKey || event.defaultPrevented) return;
    if (event.key === 'Escape' && cardRef.current?.cancelDrag()) {
      event.preventDefault();
      event.stopPropagation();
      return;
    }
    if (event.target !== event.currentTarget && !(event.target as HTMLElement).closest('.taste-deck-action, .taste-deck-exact-row')) return;
    if (event.target === event.currentTarget && event.currentTarget.querySelector('[data-actual]')) return;
    if (event.repeat && (event.key === 'Enter' || event.key === ' ')) { event.preventDefault(); return; }
    const choice = choiceForKey(event);
    if (!choice) return;
    event.preventDefault();
    // Holding a key must not run through the deck: one press, one card.
    if (!event.repeat && !event.currentTarget.querySelector('[data-dragging]')) void act(choice);
  };

  // Arrows inside the exact-rating row move along it instead of rating.
  const onExactKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const buttons = [...event.currentTarget.querySelectorAll<HTMLButtonElement>('button')];
    const target = scaleFocusTarget(event.key, buttons.indexOf(document.activeElement as HTMLButtonElement), buttons.length);
    if (target === null || event.ctrlKey || event.metaKey || event.altKey || event.shiftKey || event.nativeEvent.isComposing) return;
    event.preventDefault();
    event.stopPropagation();
    buttons[target]?.focus();
  };

  const status: Phase = phase.kind !== 'idle' && phase.item === top ? phase : { kind: 'idle' };
  const locked = disabled || !snapshot || phase.kind === 'saving' || phase.kind === 'unknown';
  const committed = status.kind === 'saving' ? status.choice : null;
  const origin = (item: TasteQueueItem) => deckOrigin(item.from, queue.originLabel);

  const current = top && snapshot ? ratingSlots(snapshot, scope, deckSubject(top), []).liking[0]?.current : null;
  if (!top && recent.length === 0 && skipped === 0) {
    return <>{controls}<p className="taste-deck-hint">
      <svg viewBox="0 0 24 24" aria-hidden="true"><rect x="4" y="6" width="16" height="12" rx="2.2" /><path d="M4 9.5h16" /></svg>
      <span>Send references, components or flows here with <strong>Rate taste</strong>.</span>
    </p></>;
  }

  const heading = <header className="taste-deck-head">
    <h3 id={titleId} className={top ? 'taste-sr' : undefined}>{top ? 'Waiting to rate' : 'Queue complete'}</h3>
    {top && <strong>Your rating</strong>}
    {items.length > 0 && <span className="taste-deck-count">{items.length} waiting</span>}
  </header>;
  const history = recent.length > 0 && <div className="taste-deck-recent">
    {justSaved && <span className="taste-deck-saved hq-enter-fade" key={justSaved.key + justSaved.value}>
      <StatusIndicator tone="success" label={justSaved.receipt}
        detail={`${justSaved.label} · ${STAMP_WORDS[justSaved.value]} ${justSaved.value}`} live={false} />
    </span>}
    <span className="taste-deck-recent-title">Just rated</span>
    <ul ref={recentRef} aria-label="Just rated">
      {recent.map((entry) => <li key={entry.key} data-hq-motion-key={entry.key} className="taste-deck-chip" data-value={entry.value}
        title={`${entry.label} · ${choiceText({ kind: 'rate', value: entry.value })}`}>
        <span className="taste-deck-chip-label">{entry.label}</span>
        <b>{STAMP_WORDS[entry.value]} · {entry.value}</b>
      </li>)}
    </ul>
  </div>;

  if (!top) return <section className="taste-deck-complete" aria-labelledby={titleId}>
    {heading}
    <p ref={doneRef} className="taste-deck-done" role="status" tabIndex={-1}>
      {skipped ? `Queue clear. ${skipped} skipped without a rating.` : 'Everything waiting is rated.'} Send more with <strong>Rate taste</strong>.
    </p>
    {history}
    {controls}
  </section>;

  return <section className="taste-deck" aria-labelledby={titleId}>
    <div ref={groupRef} className="taste-deck-surface" role={snapshot ? 'group' : undefined} tabIndex={0} aria-busy={status.kind === 'saving' || undefined}
      aria-label={`Waiting to rate: ${top.label}, ${items.length} waiting. Arrow keys rate: left 2, right 4, up 5, down or S skips, 1 to 5 exact.`}
      onKeyDown={onKeyDown} onFocus={() => { hadFocus.current = true; }}
      onBlur={(event) => {
        cardRef.current?.cancelDrag();
        if (event.relatedTarget && !event.currentTarget.contains(event.relatedTarget as Node)) hadFocus.current = false;
      }}>
      <div className="taste-deck-stage" onPointerDownCapture={(event) => {
        if (!(event.target as HTMLElement).closest('button, [data-actual]')) groupRef.current?.focus({ preventScroll: true });
      }}>
        <DeckCard ref={cardRef} key={deckItemKey(top)} item={top} position="front" origin={origin(top)} imageUrl={image.url} loading={image.loading}
          committed={committed} state={status.kind === 'saving' ? 'saving' : status.kind === 'unknown' ? 'unknown' : 'idle'}
          dragEnabled={!locked} onRelease={(choice) => void act(choice)} />
        {next && <DeckCard key={deckItemKey(next)} item={next} position="peek" origin={origin(next)} imageUrl={null}
          committed={null} state="idle" dragEnabled={false} onRelease={() => undefined} />}
      </div>

      <div className="taste-deck-side">
        {heading}
        {controls}
        {snapshot && <>
          {status.kind === 'failed' && <InlineNotice tone="danger" variant="bar" className="taste-deck-notice hq-enter-rise"
            title="Not saved">{status.message} “{top.label}” is still waiting.</InlineNotice>}
          {status.kind === 'unknown' && <InlineNotice tone="unknown" className="taste-deck-notice hq-enter-rise" title="Rating not confirmed"
            actions={[{ label: 'Check', onAction: () => void check(), busy: recovery === 'check', busyLabel: 'Checking' },
              { label: 'Retry same entry', onAction: () => void retry(), busy: recovery === 'retry', busyLabel: 'Retrying' }]}>
            The save may or may not have reached the journal. Retrying sends the same entry and cannot duplicate it.
          </InlineNotice>}
          {disabled && status.kind === 'idle' && <p className="taste-muted">
            {snapshot.journal.state === 'open' ? 'Waiting for the current change.' : 'Ratings are paused while the journal is read-only.'}
          </p>}

          <div className="taste-deck-actions" role="group" aria-label="Quick rating">
            <div className="taste-deck-prompt" role="status">
              {current && <strong>{status.kind === 'unknown' ? 'Last confirmed' : 'Current rating'} · {STAMP_WORDS[current.value]} ({current.value})</strong>}
              {committed?.kind === 'rate'
                ? <span>{sessionOnly ? 'Rating' : 'Saving'} {choiceText(committed)}…</span>
                : !locked && <span>{sessionOnly ? 'Choose a rating to continue.' : 'Rate to save and advance.'}</span>}
            </div>
            <ul className="taste-deck-keys" aria-label="Keyboard shortcuts">
              {QUICK_RATINGS.map((quick) => <li key={quick.value}>
                <Button variant="secondary" className="taste-deck-action" data-tone={quick.value}
                  aria-label={`${quick.label}, rating ${quick.value}`} aria-keyshortcuts={`${arrowName(quick.arrow)} ${quick.value}`}
                  aria-disabled={locked || undefined} disabled={disabled}
                  busy={committed?.kind === 'rate' && committed.value === quick.value} busyLabel={sessionOnly ? 'Rating' : 'Saving'}
                  onClick={() => void act({ kind: 'rate', value: quick.value })}>
                  <RatingIcon value={quick.value} />
                  <span className="taste-deck-action-label">{quick.label}<span> · {quick.value}</span></span>
                </Button>
                <span className="taste-deck-action-key" aria-hidden="true"><Kbd>{quick.arrow}</Kbd></span>
              </li>)}
              <li>
                <Button variant="ghost" className="taste-deck-action taste-deck-skip" aria-label="Skip" aria-keyshortcuts="ArrowDown S"
                  aria-describedby={`${titleId}-skip`} aria-disabled={locked || undefined} disabled={disabled} onClick={() => void act({ kind: 'skip' })}>
                  <RatingIcon />
                  <span className="taste-deck-action-label">Skip<span id={`${titleId}-skip`}> · No rating</span></span>
                </Button>
                <span className="taste-deck-action-key" aria-hidden="true"><Kbd>↓</Kbd><Kbd>S</Kbd></span>
              </li>
              <li className="taste-deck-exact">
                <button type="button" className="taste-deck-exact-toggle" aria-expanded={exactOpen} aria-controls={exactId}
                  onClick={() => setExactOpen((open) => !open)}>
                  <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m9 6 6 6-6 6" /></svg>Exact rating
                </button>
                <span className="taste-deck-action-key" aria-hidden="true"><Kbd>1–5</Kbd></span>
                <Presence show={exactOpen} motion="collapse" id={exactId}>
                  <div className="taste-deck-exact-pad">
                    <div className="taste-deck-exact-row" role="group" aria-label="Exact rating, 1 to 5" onKeyDown={onExactKeyDown}>
                      {RATING_VALUES.map((value) => <Button key={value} variant="secondary" size="sm" className="taste-deck-exact-button"
                        title={STAMP_WORDS[value]} aria-label={`${value}, ${STAMP_WORDS[value]}`} aria-keyshortcuts={String(value)}
                        aria-disabled={locked || undefined} disabled={disabled} onClick={() => void act({ kind: 'rate', value })}>
                        <b>{value}</b>
                      </Button>)}
                    </div>
                    <div className="taste-deck-anchors" aria-hidden="true"><span>{STAMP_WORDS[1]}</span><span>{STAMP_WORDS[5]}</span></div>
                  </div>
                </Presence>
              </li>
            </ul>
          </div>
          <p className="taste-deck-keys-note">Focus the card for shortcuts. Drag left, right or up to rate.</p>
          {history}
        </>}
      </div>
    </div>
    <span className="taste-sr" role="status">{`${top.label}. ${origin(top)}. ${items.length} waiting.`}</span>
  </section>;
}

function arrowName(glyph: string): string {
  return glyph === '←' ? 'ArrowLeft' : glyph === '→' ? 'ArrowRight' : 'ArrowUp';
}

function RatingIcon({ value }: { value?: RatingValue }) {
  return <svg viewBox="0 0 24 24" aria-hidden="true">
    {value === 2 ? <><circle cx="12" cy="12" r="8.5" /><path d="M8 12h8" /></>
      : value === 4 ? <path d="M7 10h-4v10h4zm0 0 5-7c2 0 3 1.5 2.5 3.5L14 9h5a2 2 0 0 1 2 2.5l-1.8 7A2 2 0 0 1 17 20H7" />
      : value === 5 ? <path d="M12 20 4.3 12.3A5.3 5.3 0 0 1 12 5a5.3 5.3 0 0 1 7.7 7.3Z" />
      : <path d="m5 5 10 7-10 7zm14 0v14" />}
  </svg>;
}
