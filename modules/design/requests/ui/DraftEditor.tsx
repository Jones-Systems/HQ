import { FieldError, StatusIndicator, fieldErrorProps, useToast } from '@hq/ui';
import { createContext, useContext, useEffect, useId, useRef, useState, type ReactElement } from 'react';
import type { AttachmentId, ClarificationId, Destination, RequestDraft, SourceRef } from '../src/contract.ts';
import type { RequestSession, SessionState } from '../src/session.ts';
import { LIMITS, ValidationError } from '../src/validate.ts';
import { GuardedButton } from './GuardedButton.tsx';
import { formatBytes, holdReason, saveLabel, saveTone, type StepProgress } from './model.ts';
import { RequestStepper } from './RequestStepper.tsx';
import './DraftEditor.css';

/** Only the desktop composition can resolve a saved source. The editor never receives image bytes. */
export const DraftSourceContext = createContext<((draft: RequestDraft, source: SourceRef, label: string) => ReactElement) | null>(null);

/** A destination the owner may pick for this request, such as the labelled simulated one in the example. */
export interface DestinationOffer {
  readonly destination: Extract<Destination, { readonly kind: 'existing-thread' }>;
  /** The button text, for example "Choose simulated destination". */
  readonly buttonLabel: string;
  /** What choosing it means, shown beside the choice. */
  readonly note?: string;
}

export interface DraftEditorProps {
  readonly session: RequestSession;
  readonly state: SessionState;
  readonly draft: RequestDraft;
  readonly newId: (kind: 'clarification' | 'attachment') => string;
  readonly destinationOffer?: DestinationOffer | null;
  /** A readable name for a source version; absent or null falls back to the stored view and version. */
  readonly sourceLabel?: (versionId: string) => string | null;
  /** Shown after a freeze so the owner can move on. Opening Runs sends nothing. */
  readonly onOpenRuns?: () => void;
  /** Put the cursor in the title when the editor first appears, for a request that was just created. */
  readonly focusTitle?: boolean;
  /** In the hosted review path, place progress next to the local freeze action. */
  readonly freezeProgress?: StepProgress | null;
}

/** Makes one edit, or says why the draft refuses its text. A refused edit leaves the draft as it was. */
function refusal(edit: () => void, text: string, limit: number): string | undefined {
  try {
    edit();
    return undefined;
  } catch (error) {
    if (!(error instanceof ValidationError)) throw error;
    return text.length > limit ? `Not saved. Use up to ${limit} characters.`
      : 'Not saved. Remove the hidden character, such as a tab or a page break.';
  }
}

/**
 * A field that shows the text as typed while the draft holds its stored form: a title without outer spaces, or the last
 * accepted text when this one is refused. When the draft changes underneath, its own text is shown again.
 */
function useTypedText(draftId: string, stored: string, limit: number, save: (text: string) => void) {
  const [typed, setTyped] = useState<{ draftId: string; stored: string; text: string; refused: string | undefined } | null>(null);
  const current = typed?.draftId === draftId && typed.stored === stored ? typed : null;
  return {
    text: current?.text ?? stored,
    refused: current?.refused,
    change: (text: string, value = text) => {
      const refused = value === stored ? undefined : refusal(() => save(value), value, limit);
      setTyped({ draftId, stored: refused ? stored : value, text, refused });
    },
  };
}

export function DraftEditor({ session, state, draft, newId, destinationOffer = null, sourceLabel, onOpenRuns, focusTitle = false, freezeProgress }: DraftEditorProps) {
  const toast = useToast();
  const disabled = !session.editable;
  const hold = holdReason(state);
  const blockersId = useId();
  const titleId = useId();
  const intentId = useId();
  const titleErrorId = `${titleId}-error`;
  const intentErrorId = `${intentId}-error`;
  const titleRef = useRef<HTMLInputElement>(null);
  const renderSource = useContext(DraftSourceContext);
  const [previewId, setPreviewId] = useState<string>();
  const source = draft.sources.find(item => item.versionId === previewId) ?? draft.sources[0];
  const preview = source && renderSource?.(draft, source, sourceLabel?.(source.versionId) || `${source.viewId} · ${source.versionId}`);
  const sourceGroup = useId();
  const attachmentHint = useId();
  const [question, setQuestion] = useState('');
  const [questionError, setQuestionError] = useState<string>();
  const questionErrorId = useId();
  const title = useTypedText(draft.draftId, draft.title, LIMITS.title, (text) => session.edit({ type: 'set-title', title: text }));
  const intent = useTypedText(draft.draftId, draft.intent, LIMITS.intent, (text) => session.edit({ type: 'set-intent', intent: text }));
  const [touched, setTouched] = useState({ title: false, intent: false });
  useEffect(() => {
    if (!focusTitle) return;
    titleRef.current?.focus();
    titleRef.current?.select();
  }, [focusTitle]);

  const titleError = title.refused ?? (touched.title && draft.title.trim() === '' ? 'Add a title.' : undefined);
  const intentError = intent.refused ?? (touched.intent && draft.intent.trim() === '' ? 'Describe what should change.' : undefined);
  const holds = hold ? [hold] : title.refused || intent.refused ? ['Fix the text that is not saved.', ...state.blockers] : state.blockers;
  const freezeReason = holds.length > 0 ? holds.join(' ') : null;

  const freeze = async () => {
    if (freezeReason) return;
    const packet = await session.freeze();
    if (packet) {
      toast.success(`Request frozen as packet #${packet.lineage.sequence}`, {
        description: `“${packet.title}” is recorded on this device. Nothing was sent.`,
        ...(onOpenRuns ? { action: { label: 'Open Runs', onAction: onOpenRuns } } : {}),
      });
      return;
    }
    const after = session.state;
    if (after.unknown) {
      toast.unknown('Freeze result unknown', {
        description: `${after.error ?? 'The result was not confirmed.'} Nothing was sent. Reconcile to read what was saved.`,
        action: { label: 'Reconcile', onAction: () => { void session.reconcile(); } },
      });
    } else if (after.error) {
      toast.error("Couldn't freeze the request", { description: `${after.error} Your draft is kept on this device and nothing was sent.` });
    }
  };

  const destination = draft.destination;
  const offered = destinationOffer && destination.kind === 'existing-thread' && destination.destinationId === destinationOffer.destination.destinationId;

  return <section className="hqr-panel" aria-labelledby="hqr-draft-title">
    <header className="hqr-panel-header">
      <h2 id="hqr-draft-title">{draft.origin === 'initial' ? 'Draft request' : draft.origin === 'revision' ? 'Revision draft' : 'Continuation draft'}</h2>
      <p className="hqr-privacy" data-privacy={draft.privacy}>
        <span className="hqr-badge">Private draft</span> Not sent · stays on this device ·{' '}
        <StatusIndicator tone={saveTone(state)} busy={state.save === 'saving'} label={saveLabel(state)} />
      </p>
    </header>

    <div className="hqr-draft-compose">
      {preview}
      <div className="hqr-draft-fields">
        <div className="hqr-field">
          <label htmlFor={titleId}>Title</label>
          <input id={titleId} ref={titleRef} value={title.text} disabled={disabled}
            {...fieldErrorProps(titleErrorId, titleError)}
            onBlur={() => setTouched((previous) => ({ ...previous, title: true }))}
            onChange={(event) => title.change(event.target.value, event.target.value.trim())} />
          <FieldError id={titleErrorId} announce={title.refused !== undefined}>{titleError}</FieldError>
        </div>
        <div className="hqr-field">
          <label htmlFor={intentId}>What should change</label>
          <textarea id={intentId} value={intent.text} disabled={disabled} rows={5}
            {...fieldErrorProps(intentErrorId, intentError)}
            onBlur={() => setTouched((previous) => ({ ...previous, intent: true }))}
            onChange={(event) => intent.change(event.target.value)} />
          <FieldError id={intentErrorId} announce={intent.refused !== undefined}>{intentError}</FieldError>
        </div>
      </div>
    </div>

    {(!preview || draft.sources.length > 1) && <>
      <h3>Sources</h3>
      {draft.sources.length === 0 ? <p className="hqr-empty">No source versions yet. Add them from the canvas or compare view.</p>
      : <ul className="hqr-list" aria-label={preview ? 'Choose a source to preview' : undefined}>{draft.sources.map((item) => {
        const name = sourceLabel?.(item.versionId) ?? null;
        const description = <>{name ? <span>{name}</span> : <><span>{item.viewId}</span> <code>{item.versionId}</code></>}
          {' '}<span className="hqr-muted">revision {item.sourceRevision}</span></>;
        return <li key={item.versionId}>
          {preview ? <label className="hqr-check">
            <input type="radio" name={sourceGroup} checked={source?.versionId === item.versionId} onChange={() => setPreviewId(item.versionId)} />
            {description}
          </label> : description}
        </li>;
      })}</ul>}
    </>}

    <div className="hqr-draft-notes" data-preview={preview ? true : undefined}>
      {(!preview || draft.annotations.length > 0) && <>
        <h3 className={preview ? 'hq-sr-only' : undefined}>Annotations</h3>
        {draft.annotations.length === 0 ? <p className="hqr-empty">No annotations attached.</p>
          : <ul className="hqr-list">{draft.annotations.map((item) => <li key={item.id}>
            <span className="hqr-letter" aria-label={`Reference ${item.letter}`}>{item.letter}</span>
            {!preview && <span className="hqr-muted">{item.kind === 'cite' ? 'Cite' : item.kind === 'pick' ? 'Pick' : item.kind}</span>}
            {item.note}
          </li>)}</ul>}
      </>}
      {preview && draft.sources.length === 1 && <span className="hqr-muted">Revision {source?.sourceRevision}</span>}
    </div>

    <div className="hqr-draft-attachments">
      <h3>Attachments</h3>
      <p id={attachmentHint} className="hqr-hint">Only checked images are included.</p>
      <label className="hqr-file">Add image…
        <input type="file" aria-describedby={attachmentHint} accept="image/png,image/jpeg,image/webp" disabled={disabled} onChange={async (event) => {
          const input = event.target;
          const file = input.files?.[0];
          input.value = '';
          if (!file) return;
          const added = await session.addAttachment(new Uint8Array(await file.arrayBuffer()), { attachmentId: newId('attachment'), mediaType: file.type || 'image/png', label: file.name.slice(0, 300) || 'Image' });
          if (!added) toast.error("Couldn't add the image", { description: 'The image was not attached. Your draft is unchanged.' });
        }} />
      </label>
    </div>
    {draft.attachments.length > 0 && <ul className="hqr-list">{draft.attachments.map((item) => <li key={item.attachmentId}>
      <label className="hqr-check">
        <input type="checkbox" checked={item.selected} disabled={disabled}
          onChange={(event) => session.edit({ type: 'select-attachment', attachmentId: item.attachmentId as AttachmentId, selected: event.target.checked })} />
        {item.label} <span className="hqr-muted">{formatBytes(item.bytes)}</span>
        {!item.selected && <span className="hqr-badge hqr-badge-quiet">Not included</span>}
      </label>
    </li>)}</ul>}

    <h3>Clarify</h3>
    {draft.clarifications.length === 0 && <p className="hqr-empty">No questions. Ask one if anything is ambiguous before freezing.</p>}
    <ul className="hqr-list">{draft.clarifications.map((item) =>
      <Clarification key={item.clarificationId} session={session} disabled={disabled} hold={hold} id={item.clarificationId as ClarificationId}
        question={item.question} answer={item.answer} dismissed={item.dismissed === true} />)}</ul>
    <form className="hqr-inline" onSubmit={(event) => {
      event.preventDefault();
      const text = question.trim();
      if (text) setQuestionError(refusal(() => {
        if (session.edit({ type: 'ask', clarificationId: newId('clarification') as ClarificationId, question: text })) setQuestion('');
      }, text, LIMITS.text));
    }}>
      <input aria-label="New clarifying question" placeholder="Ask a clarifying question" value={question} disabled={disabled}
        {...fieldErrorProps(questionErrorId, questionError)}
        onChange={(event) => { setQuestion(event.target.value); setQuestionError(undefined); }} />
      <GuardedButton type="submit" unavailable={hold ?? (question.trim() === '' ? 'Write a question first.' : null)}>Ask</GuardedButton>
    </form>
    <FieldError id={questionErrorId} announce>{questionError}</FieldError>

    <h3>Destination</h3>
    <div className="hqr-destination">
      {destination.kind === 'existing-thread'
        ? <p>{destination.label}</p>
        : <p className="hqr-muted">No destination chosen yet. {freezeProgress
          ? 'Use Review handoff to check the recipient and text.' : 'Without one, Runs cannot send or simulate this request.'}</p>}
      {destination.kind === 'existing-thread' && !destinationOffer && !state.sends.length &&
        <GuardedButton variant="ghost" unavailable={hold}
          onClick={() => { session.edit({ type: 'set-destination', destination: { kind: 'unassigned' } }); }}>Clear destination</GuardedButton>}
      {destinationOffer && (offered
        ? <GuardedButton variant="ghost" unavailable={hold}
          onClick={() => { session.edit({ type: 'set-destination', destination: { kind: 'unassigned' } }); }}>Clear destination</GuardedButton>
        : <GuardedButton unavailable={hold}
          onClick={() => { session.edit({ type: 'set-destination', destination: destinationOffer.destination }); }}>{destinationOffer.buttonLabel}</GuardedButton>)}
      {destinationOffer?.note && <p className="hqr-hint">{destinationOffer.note}</p>}
    </div>

    <footer className="hqr-freeze">
      {freezeProgress && <RequestStepper progress={freezeProgress} />}
      <GuardedButton variant={freezeProgress ? 'secondary' : 'primary'} unavailable={freezeReason} reasonId={blockersId}
        busy={state.busy === 'freezing'} busyLabel="Freezing" onClick={() => { void freeze(); }}>Freeze request</GuardedButton>
      <div id={blockersId} className="hqr-freeze-notes">
        {freezeReason
          ? <ul className="hqr-blockers" aria-label="Why freezing is unavailable">{holds.map((reason) => <li key={reason}>{reason}</li>)}</ul>
          : <p className="hqr-hint">{freezeProgress ? 'Save a fixed copy on this device. Nothing is sent.'
            : 'Freezing records an immutable packet. It does not send anything.'}</p>}
      </div>
    </footer>
  </section>;
}

function Clarification({ session, disabled, hold, id, question, answer, dismissed }: {
  readonly session: RequestSession; readonly disabled: boolean; readonly hold: string | null; readonly id: ClarificationId;
  readonly question: string; readonly answer: string | undefined; readonly dismissed: boolean;
}) {
  const [text, setText] = useState(answer ?? '');
  const [error, setError] = useState<string>();
  const errorId = useId();
  const resolved = answer !== undefined || dismissed;
  const saveReason = hold ?? (text.trim() === '' ? 'Write an answer first.' : text === answer ? 'The answer has not changed.' : null);
  return <li className="hqr-clarification" data-resolved={resolved}>
    <p className="hqr-question">{question}</p>
    {dismissed && answer === undefined ? <p className="hqr-muted">Dismissed</p> : <>
      <textarea aria-label={`Answer: ${question}`} rows={2} value={text} disabled={disabled}
        {...fieldErrorProps(errorId, error)}
        onChange={(event) => { setText(event.target.value); setError(undefined); }} />
      <FieldError id={errorId} announce>{error}</FieldError>
      <div className="hqr-inline">
        <GuardedButton unavailable={saveReason}
          onClick={() => setError(refusal(() => session.edit({ type: 'answer', clarificationId: id, answer: text }), text, LIMITS.text))}>{answer === undefined ? 'Save answer' : 'Update answer'}</GuardedButton>
        {!resolved && <GuardedButton unavailable={hold} onClick={() => session.edit({ type: 'dismiss', clarificationId: id })}>Dismiss</GuardedButton>}
      </div>
    </>}
  </li>;
}
