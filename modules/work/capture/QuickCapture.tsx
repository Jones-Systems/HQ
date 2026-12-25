import { useContext, useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type FormEvent, type KeyboardEvent } from 'react';
import { Button, Dialog, StatusChip } from '@hq/ui';
import {
  DATE_KIND_LABEL, DATE_KINDS, DEFAULT_SETTINGS, formatTime, LIMITS, plannerToday, STATUS_LABEL, STATUSES,
  type DateInput, type DateKind, type NewItemFields, type Status, type WorkState, type WorkStore, type WriteOutcome,
} from '../core';
import { reportWrite } from '../board/actions';
import type { Feedback } from '../board/feedback';
import { draftScopeNote, useDrafts, type DraftStore } from './drafts';
import { ChipPicker } from '../detail/ChipPicker';
import { landCapture } from './landing';
import { suggestDate } from './suggest';
import { keepAsHqDraft, reportUnsaved, UNREACHABLE } from './unsaved';
import { WorkReviewContext } from '../references/review';
import { checkReview, confirmsReview, reviewAvailability, type ReviewCapture } from './review';
import '../theme';
import '../board/feedback.css';
import './capture.css';

/** Shown in the capture footer: capturing writes one planning record and starts nothing. */
export const CAPTURE_FOOTER = 'Saves a planning record only. Nothing starts.';

export interface QuickCaptureProps {
  open: boolean;
  onClose(): void;
  store: WorkStore;
  state: WorkState;
  feedback: Feedback;
  drafts: DraftStore;
  /** Inbox from the toolbar and the N shortcut; a column's own status from its Add a card. */
  initialStatus?: Status;
  /** Expanding the toolbar into the full editor keeps its title and exact calendar date. */
  seed?: { readonly text: string; readonly date: DateInput | null };
  onConsumed?: () => void;
  now?: () => Date;
  /** Only the mounted Work domain can attest the session and open the resulting card. */
  reviewHost?: Pick<ReviewCapture, 'example' | 'openItem'>;
}

const REVIEW_SEED = { text: 'Review design request', date: null };

export function QuickCapture(props: QuickCaptureProps) {
  const host = useContext(WorkReviewContext);
  if (!host?.request || !props.reviewHost) return <CaptureEditor {...props} />;
  const target = host.request;
  return <CaptureEditor key={JSON.stringify([host.project.id, target.projectId, target.entityId, target.sourceRevision, props.reviewHost.example])}
    open onClose={host.close} store={props.store} state={props.state} drafts={props.drafts} feedback={props.feedback}
    seed={REVIEW_SEED} now={props.now} review={{ host, target, ...props.reviewHost }} />;
}

/**
 * Quick capture (RV-2): a title-only capture into Inbox by default. No date is invented: a date-like word only
 * offers a Target, and the title is saved exactly as typed. Ordinary capture supports Enter and Shift+Enter.
 * Linked reviews require explicit confirmation and never become sendable HQ drafts.
 * While the Planner is unreachable the user may explicitly keep the capture as an HQ draft instead (RW-10).
 */
function CaptureEditor({ open, onClose, store, state, feedback, drafts, initialStatus = 'inbox', seed, onConsumed, now, review }:
  QuickCaptureProps & { review?: ReviewCapture }) {
  const id = useId();
  const draftState = useDrafts(drafts);
  const draftBlocked = draftState.durability === 'loading' || draftState.durability === 'blocked';
  const titleRef = useRef<HTMLInputElement>(null);
  const [title, setTitle] = useState('');
  const [status, setStatus] = useState<Status>(initialStatus);
  const [date, setDate] = useState<DateInput | null>(null);
  const [dateKind, setDateKind] = useState<DateKind>('target');
  const [dateValue, setDateValue] = useState('');
  const [addingDate, setAddingDate] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [unavailable, setUnavailable] = useState(false);
  const [busy, setBusy] = useState(false);
  const saving = useRef(false);
  const mounted = useRef(false);
  useLayoutEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);
  /** The dialog as it is when the answer to a save comes. */
  const latest = useRef({ open, title, date });
  useLayoutEffect(() => { latest.current = { open, title, date }; });
  const availability = useMemo(() => review && !busy ? reviewAvailability(review, state) : null, [review, state, busy]);
  const close = () => { if (!review || !saving.current) onClose(); };

  useEffect(() => {
    if (!open) return;
    setTitle(seed?.text ?? ''); setStatus(initialStatus); setDate(seed?.date ?? null); setAddingDate(false); setDateValue('');
    setError(null); setUnavailable(false);
  }, [open, initialStatus, seed]);

  const settings = state.confirmed?.settings ?? DEFAULT_SETTINGS;
  const today = plannerToday(settings, now?.());
  const offline = state.save.kind === 'offline' || (state.load === 'unavailable' && !state.confirmed);
  const suggestion = date ? null : suggestDate(title, today);
  useEffect(() => { if (!offline) setUnavailable(false); }, [offline]);

  const fields = (): NewItemFields => ({ title, status, ...(date ? { dates: [date] } : {}),
    ...(review ? { references: [{ kind: 'hq' as const, label: review.target.title, target: review.target }] } : {}),
  });

  const reset = (keepOpen: boolean) => {
    onConsumed?.();
    setTitle(''); setDate(null); setAddingDate(false); setDateValue(''); setError(null); setUnavailable(false);
    if (keepOpen) titleRef.current?.focus();
    else onClose();
  };

  const keepAsDraft = (keepOpen: boolean) => {
    if (review) return;
    if (!title.trim()) { setError('A title is required.'); return; }
    if (busy) return;
    if (draftBlocked) { setError(draftScopeNote(draftState)); return; }
    try { keepAsHqDraft(feedback, drafts, fields()); }
    catch (cause) { setError(cause instanceof Error ? cause.message : 'Could not keep this draft. Keep your text open.'); return; }
    reset(keepOpen);
  };

  const save = async (keepOpen: boolean) => {
    if (busy || saving.current || availability?.reason || availability?.matches) return;
    if (!title.trim()) { setError('A title is required.'); return; }
    if (!review && offline) { setUnavailable(true); return; }
    saving.current = true;
    setBusy(true);
    const sent = fields();
    const notSaved = (reason: string, show?: () => void) => {
      const now = latest.current;
      if (!review && (!now.open || now.title || now.date)) return reportUnsaved(feedback, drafts, sent, reason);
      if (!review) { setTitle(title); setStatus(status); setDate(date); }
      show?.();
    };
    let submitted = false;
    let outcome: WriteOutcome | undefined;
    try {
      if (review) {
        const reason = await checkReview(review, store, now);
        if (!mounted.current) return;
        if (reason) { setError(reason); return; }
      }
      const from = titleRef.current?.getBoundingClientRect();
      submitted = true;
      // From here on the field takes the next title.
      if (!review) { setTitle(''); setDate(null); setError(null); }
      outcome = await store.create(sent);
      if (review && outcome.status === 'saved' && !confirmsReview(outcome.result.item, review.target)) {
        feedback.push({ tone: 'warning', message: 'Check Work before trying again. The saved link could not be verified.' });
        if (mounted.current) onClose();
        return;
      }
      if (outcome.status === 'failed' && outcome.error.kind === 'unavailable') {
        if (review) setError('Planner is unreachable. Reconnect before saving this link.');
        else notSaved(UNREACHABLE, () => setUnavailable(true));
        return;
      }
      if (outcome.status === 'failed' && outcome.error.kind === 'invalid') {
        const reasons = outcome.error.errors.map((e) => e.message).join(' ');
        notSaved(reasons, () => setError(reasons));
        return;
      }
      reportWrite(feedback, outcome, `Captured “${title.trim()}” to ${STATUS_LABEL[status]}`);
      if (outcome.status === 'failed') { notSaved('The Planner refused it.'); return; }
      if (review) {
        if (!mounted.current) return;
        onClose();
        if (outcome.status === 'saved' && outcome.result.item) review.openItem(outcome.result.item.id);
        return;
      }
      if (outcome.status === 'saved' && status === 'inbox') landCapture(from, title.trim());
      // What was typed meanwhile is the next capture. It stays, with the dialog open.
      if (latest.current.open && (latest.current.title || latest.current.date)) onConsumed?.();
      else reset(keepOpen);
    } catch (cause) {
      if (!review) {
        if (!outcome) notSaved('HQ could not send it.');
        throw cause;
      }
      if (!submitted) setError('Couldn’t check the saved request and Planner. No card was created.');
      else {
        feedback.push({ tone: 'warning', message: 'Save result unknown. Check Work before planning again.' });
        if (mounted.current) onClose();
      }
    } finally {
      saving.current = false;
      setBusy(false);
    }
  };

  const onTitleKey = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key !== 'Enter') return;
    event.preventDefault();
    if (review) return;
    void (unavailable ? keepAsDraft(event.shiftKey) : save(event.shiftKey));
  };

  const onSubmit = (event: FormEvent) => {
    event.preventDefault();
    if (review) return;
    void (unavailable ? keepAsDraft(false) : save(false));
  };

  const applyDate = () => {
    if (!dateValue) return;
    setDate({ kind: dateKind, precision: 'day', value: dateValue });
    setAddingDate(false);
  };

  if (review && (availability?.reason || availability?.matches)) return (
    <Dialog open onClose={close} title="Plan review" className="work-ui work-capture"
      description={availability.reason ?? 'This request is already linked in Work.'}
      actions={<Button onClick={close}>Close</Button>}>
      {availability.matches?.map(item => <div key={item.id} className="work-review-match">
        <span>{item.title} · {item.archived_at ? 'Archived' : STATUS_LABEL[item.status]}</span>
        <Button size="sm" aria-label={`Open ${item.title}`} onClick={() => { close(); review.openItem(item.id); }}>Open card</Button>
      </div>)}
    </Dialog>
  );

  return (
    <Dialog
      open={open}
      onClose={close}
      title={review ? 'Plan review' : 'Capture'}
      description={review ? 'Link this card to a Design request. The text and attachments stay in Design.'
        : `Adds to the top of ${STATUS_LABEL[status]}. Only a title is needed.`}
      initialFocusRef={titleRef}
      className="work-ui work-capture hq-enter-scale"
    >
      <form className="work-capture-form" onSubmit={onSubmit} aria-describedby={`${id}-footer`}>
        {review && <details className="work-review-link">
          <summary><strong>{review.host.project.name}</strong><span>Link details</span></summary>
          <dl>
            <dt>Request ID</dt><dd>{review.target.entityId}</dd>
            <dt>Saved revision</dt><dd>{review.target.sourceRevision}</dd>
          </dl>
        </details>}
        <label className="work-field" htmlFor={`${id}-title`}>
          <span className="work-field-label">Title</span>
          <input
            ref={titleRef}
            id={`${id}-title`}
            className="work-input"
            value={title}
            readOnly={!!review && busy}
            maxLength={LIMITS.title}
            autoComplete="off"
            aria-invalid={error ? true : undefined}
            aria-describedby={error ? `${id}-error` : undefined}
            onChange={(event) => { setTitle(event.target.value.replace(/[\r\n]+/gu, ' ')); setError(null); }}
            onKeyDown={onTitleKey}
          />
        </label>
        {error && <p className="work-field-error" id={`${id}-error`} role="alert">{error}</p>}

        {suggestion && (
          <div className="work-suggestion" role="status">
            <span>‘{suggestion.word}’ looks like a date. Add {suggestion.label}? The title stays as typed.</span>
            <Button size="sm" disabled={!!review && busy} onClick={() => setDate(suggestion.date)}>Add date</Button>
          </div>
        )}

        <div className="work-capture-row" inert={!!review && busy}>
          <div className="work-field">
            <span className="work-field-label">Status</span>
            <ChipPicker label="Status" value={status} options={STATUSES.map((option) => ({ id: option.id, label: option.label }))}
              onChange={(next) => { if (next) setStatus(next); }} />
          </div>
          <div className="work-field">
            <span className="work-field-label">Date</span>
            {date ? (
              <span className="work-capture-date">
                <span>{DATE_KIND_LABEL[date.kind]} · {date.value}{date.time && ` · ${formatTime(date.time)}`}{date.end_time && ` – ${formatTime(date.end_time)}`}</span>
                <Button size="sm" variant="ghost" onClick={() => setDate(null)}>Remove date</Button>
              </span>
            ) : addingDate ? (
              <span className="work-capture-date">
                <ChipPicker label="Date kind" value={dateKind} options={DATE_KINDS.map((kind) => ({ id: kind, label: DATE_KIND_LABEL[kind] }))}
                  onChange={(next) => { if (next) setDateKind(next); }} />
                <input aria-label="Day" type="date" className="work-input" value={dateValue} onChange={(event) => setDateValue(event.target.value)} />
                <Button size="sm" onClick={() => { if (dateValue) applyDate(); }} aria-disabled={!dateValue} aria-describedby={!dateValue ? `${id}-date-reason` : undefined}>Add</Button>
                {!dateValue && <span className="hq-meta" id={`${id}-date-reason`}>Choose a day before adding this date.</span>}
              </span>
            ) : (
              <Button size="sm" variant="ghost" onClick={() => setAddingDate(true)}>Add a date (optional)</Button>
            )}
          </div>
        </div>

        {unavailable && (
          <div className="work-banner work-banner--offline" role="alert">
            <StatusChip tone="unavailable" label="Planner unreachable" detail="nothing was saved" />
            <span id={`${id}-draft-reason`}>You can keep this capture as an HQ draft. {draftScopeNote(draftState)}</span>
          </div>
        )}

        <footer className="work-capture-foot">
          <span className="hq-meta" id={`${id}-footer`}>{CAPTURE_FOOTER}{!review && !unavailable && <> <kbd className="wk-kbd">↵</kbd> Save · <kbd className="wk-kbd">⇧↵</kbd> Save &amp; add another.</>}</span>
          <span className="work-capture-actions">
            <Button variant="ghost" disabled={!!review && busy} onClick={close}>Cancel</Button>
            {review
              ? <Button variant="primary" busy={busy} busyLabel="Saving" onClick={() => void save(false)}>Create in Work</Button>
              : unavailable
              ? <Button variant="primary" type="submit" aria-disabled={draftBlocked || busy} aria-describedby={`${id}-draft-reason`}>Keep as HQ draft</Button>
              : <Button variant="primary" type="submit" busy={busy} busyLabel="Saving">Save</Button>}
          </span>
        </footer>
      </form>
    </Dialog>
  );
}
