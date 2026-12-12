import { useCallback, useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { sameScope } from '../events.ts';
import {
  type JournalStatus, type ProfileExport, type ProjectId, type TasteClientPort, type TasteCommand,
  type TasteFeatureFlags, type TasteProfile, type TasteScope, type TasteSnapshot, type TasteSubject,
} from '../contract.ts';
import { DEFAULT_TASTE_FLAGS } from '../flags.ts';
import {
  DEFAULT_ASPECTS, LIKING_LABELS, contributionCommand, counterevidenceCommand, describeResult, describeUnknown,
  formatMean, noteCommand, randomId, ratingCommand, ratingSlots, scopeFor,
  type AspectDefinition, type NewId, type RatingSlot, type SubmitOutcome,
} from './view-model.ts';
import { QuickRateDeck } from './QuickRateDeck.tsx';
import { snapshotHasCommand } from './deck-model.ts';
import { RatingRow } from './RatingRow.tsx';
import './taste.css';

export interface TastePanelProps {
  readonly client: TasteClientPort;
  /** The subject being rated, or `null` for a queue-only panel that shows just the waiting-to-rate deck. */
  readonly subject: TasteSubject | null;
  readonly projectId: ProjectId | null;
  readonly projectName?: string;
  readonly sessionOnly?: boolean;
  readonly flags?: TasteFeatureFlags;
  readonly aspects?: readonly AspectDefinition[];
  readonly newId?: NewId;
  /** The full workspace switches between queued and saved subjects. Standalone panels may show both. */
  readonly showQueue?: boolean;
  readonly notices?: ReactNode;
  readonly refresh?: number;
  readonly onPendingChange?: (pending: boolean) => void;
  readonly onConfirmed?: () => void;
  /** Test seam: a preloaded snapshot renders immediately. */
  readonly initialSnapshot?: TasteSnapshot;
}

/** HQ taste rating controls. Saving appends to the journal; it never changes model defaults. */
export function TastePanel(props: TastePanelProps) {
  const [binding, setBinding] = useState({ client: props.client, generation: 0 });
  if (binding.client !== props.client) {
    setBinding({ client: props.client, generation: binding.generation + 1 });
    return null;
  }
  // Unmount all drafts, exports and pending reads when the selection or adapter changes.
  return <TastePanelSession key={JSON.stringify([binding.generation, props.projectId, props.subject?.id ?? null])} {...props} />;
}

function TastePanelSession({
  client, subject, projectId, projectName, sessionOnly = false, flags = DEFAULT_TASTE_FLAGS, aspects = DEFAULT_ASPECTS,
  newId = randomId, initialSnapshot, showQueue = true, notices, refresh = 0, onPendingChange, onConfirmed,
}: TastePanelProps) {
  const [snapshot, setSnapshot] = useState<TasteSnapshot | null>(() => {
    const scope = initialSnapshot?.project?.scope;
    const matches = projectId === null ? initialSnapshot?.project === null
      : scope?.kind === 'project' && scope.projectId === projectId;
    return matches ? initialSnapshot ?? null : null;
  });
  const [loadError, setLoadError] = useState(false);
  const [scopeKind, setScopeKind] = useState<'general' | 'project'>(projectId ? 'project' : 'general');
  const [busy, setBusy] = useState(false);
  const [outcome, setOutcome] = useState<SubmitOutcome | null>(null);
  const titleId = useId();

  const writing = useRef(false);
  const unconfirmed = useRef<TasteCommand | null>(null);
  const read = useRef(0);
  const [deckPending, setDeckPending] = useState(false);
  // Keep drafts across a failed refresh. Only a confirmed write or an explicit change of scope clears them.
  const [note, setNote] = useState('');
  const [counter, setCounter] = useState('');
  const clearDraft = (command: TasteCommand) => {
    if (command.event.type === 'note.added') setNote('');
    if (command.event.type === 'counterevidence.added') setCounter('');
  };

  const reload = useCallback(async () => {
    const ticket = ++read.current;
    try {
      const value = await client.snapshot(projectId);
      if (ticket !== read.current) return;
      setSnapshot(value);
      setLoadError(false);
      const pending = unconfirmed.current;
      if (pending && snapshotHasCommand(value, pending)) {
        unconfirmed.current = null;
        clearDraft(pending);
        setOutcome({ kind: 'saved', message: 'Saved.' });
        onConfirmed?.();
      }
    } catch {
      if (ticket !== read.current) return;
      setSnapshot(null);
      setLoadError(true);
    }
  }, [client, projectId, onConfirmed]);

  useEffect(() => {
    void reload();
    return () => { read.current++; };
  }, [reload, refresh]);

  const submit = async (command: TasteCommand | null) => {
    if (!command || writing.current || deckPending || snapshot?.journal.state !== 'open') return;
    if (outcome?.kind === 'unknown' && command !== outcome.retry) return;
    writing.current = true;
    setBusy(true);
    onPendingChange?.(true);
    let next: SubmitOutcome;
    try {
      const result = await client.submit(command);
      const uncertainWrite = result.status === 'fail-closed'
        && ['write-failed', 'partial-write', 'sync-failed'].includes(result.reason);
      next = uncertainWrite ? describeUnknown(command) : describeResult(result);
    } catch {
      next = describeUnknown(command);
    }
    if (next.kind === 'saved' || next.kind === 'already-saved') clearDraft(command);
    unconfirmed.current = next.kind === 'unknown' ? command : null;
    setOutcome(next);
    await reload();
    writing.current = false;
    setBusy(false);
    onPendingChange?.(false);
  };

  if (!flags.ratingControls) return null;
  const scope = scopeFor(scopeKind, projectId);
  if (!scope) return null;
  const readOnly = snapshot?.journal.state !== 'open' || busy || outcome?.kind === 'unknown';
  const profile = scope.kind === 'project' ? snapshot?.project : snapshot?.general;
  const result = outcome && <span data-outcome={outcome.kind}>
    {sessionOnly && (outcome.kind === 'saved' || outcome.kind === 'already-saved') ? 'Updated for this session.' : outcome.message}
  </span>;
  const header = <header className="taste-header" data-journal={snapshot?.journal.state}>
    <h2 id={titleId} className={subject ? undefined : 'taste-sr'}>{subject ? subject.label : snapshot ? 'Queued items' : 'Opening queue'}</h2>
    {!subject && profile && snapshot?.journal.state === 'open' && <span className="taste-muted" data-limited={profile.sample.limited}
      title={profile.sample.label ?? undefined}>
      {profile.sample.count} {profile.sample.count === 1 ? 'design' : 'designs'} rated{profile.sample.limited && ' · Limited sample'}
    </span>}
    {snapshot && <JournalBadge status={snapshot.journal} sessionOnly={sessionOnly} />}
  </header>;
  const status = !snapshot && <>
    {loadError && outcome && <div className="taste-status" role="status">{result}<strong>Couldn't refresh taste</strong></div>}
    <p className="taste-muted" role="status">{loadError ? 'Taste is unavailable right now.' : 'Loading taste…'}</p>
  </>;

  const selectScope = (kind: 'project' | 'general') => {
    if (kind === scopeKind || busy || deckPending || outcome?.kind === 'unknown') return;
    setNote('');
    setCounter('');
    setOutcome(null);
    setScopeKind(kind);
  };
  const scopeLocked = busy || deckPending || outcome?.kind === 'unknown';
  const scopeControls = snapshot && <>
    <div className="taste-scope" role="radiogroup" aria-label="Rating scope" aria-describedby={`${titleId}-scope-note`}>
      <ScopeOption name={`${titleId}-scope`} value="project" checked={scopeKind === 'project'} onSelect={selectScope}
        label={projectName ? `Project · ${projectName}` : 'This project'} disabled={!projectId || scopeLocked} />
      <ScopeOption name={`${titleId}-scope`} value="general" checked={scopeKind === 'general'} onSelect={selectScope}
        label="General taste" disabled={scopeLocked} />
    </div>
    <p id={`${titleId}-scope-note`} className="taste-muted taste-scope-note">
      {scope.kind === 'general' ? 'For your general profile.'
        : snapshot.contributions[scope.projectId] ? `${projectName || 'This project'} and general taste`
          : `Only for ${projectName || 'this project'}`}
    </p>
  </>;

  const deck = showQueue && <QuickRateDeck client={client} scope={scope} snapshot={snapshot} projectId={projectId}
    newId={newId} sessionOnly={sessionOnly} disabled={readOnly} onSaved={() => { void reload(); }}
    onPendingChange={(pending) => { setDeckPending(pending); onPendingChange?.(pending); }}
    controls={subject === null ? <>{header}{notices}{status}{scopeControls}</> : null} />;

  if (subject === null) return <section className="taste taste-queue-panel" aria-label="Queued items">{deck}</section>;
  if (!snapshot) return <section className="taste" aria-labelledby={titleId}>{header}{notices}{status}</section>;

  const slots = ratingSlots(snapshot, scope, subject, aspects);
  const examples = snapshot.examples.filter((item) => item.subject.id === subject.id);
  const notes = snapshot.notes.filter((item) => item.subjectId === subject.id && sameScope(item.scope, scope));
  const disabled = readOnly || deckPending;
  const likingRow = (slot: RatingSlot) => <RatingRow key={slot.key} slot={slot} name={`${titleId}-${scopeKind}-${slot.key}`}
    disabled={disabled} sessionOnly={sessionOnly} labels={LIKING_LABELS} anchors={slot.target.kind === 'overall' ? [LIKING_LABELS[1], LIKING_LABELS[5]] : undefined}
    onRate={(value) => { void submit(ratingCommand(scope, subject, slot, value, newId)); }} />;

  return <section className="taste" aria-labelledby={titleId}>
    {header}
    {notices}
    {scopeControls}
    {deck}
    <div className="taste-body">
      <div className="taste-ratings">
        <section className="taste-overall" aria-labelledby={`${titleId}-liking`}>
          <h3 id={`${titleId}-liking`} className="taste-sr">Liking</h3>
          <p>How much do you like it?</p>
          {slots.liking.slice(0, 1).map(likingRow)}
          <p className="taste-muted">On the scale, arrows move. Enter or 1–5 {sessionOnly ? 'rates for this session.' : 'saves your rating.'}</p>
          <div className="taste-status" role="status" aria-live="polite">
            {busy ? (sessionOnly ? 'Updating…' : 'Saving…') : result}
            {outcome?.kind === 'unknown' && <button type="button" className="taste-button"
              disabled={busy || snapshot.journal.state !== 'open'} onClick={() => void submit(outcome.retry)}>Retry</button>}
          </div>
        </section>
        <details className="taste-more">
          <summary>Notes{notes.length > 0 ? ` (${notes.length})` : ''}</summary>
          {notes.length > 0 && <ul className="taste-note-list" aria-label="Saved notes">
            {notes.map((item) => <li key={item.id}>{item.kind === 'counterevidence' && <strong>Exception · </strong>}{item.text}</li>)}
          </ul>}
          <NotesEditor key={scopeKind} disabled={disabled} slots={[...slots.liking, ...slots.descriptive]}
            note={note} counter={counter} setNote={setNote} setCounter={setCounter}
            onNote={(text) => submit(noteCommand(scope, subject, text, newId))}
            onCounterevidence={(slot, text) => submit(counterevidenceCommand(scope, subject, slot, text, newId))} />
        </details>
        {slots.liking.length > 1 && <details className="taste-more">
          <summary>Rate individual qualities</summary>
          <p className="taste-muted">How much do you like each part?</p>
          {slots.liking.slice(1).map(likingRow)}
        </details>}
        <details className="taste-more">
          <summary>Describe the design</summary>
          <h3 className="taste-sr">Description</h3>
          <p className="taste-muted">How strongly does it show each quality? This records what it is, not whether you like it.</p>
          {slots.descriptive.map((slot) => {
            const aspect = aspects.find((item) => slot.target.kind === 'aspect' && item.id === slot.target.aspect);
            return <RatingRow key={slot.key} slot={slot} name={`${titleId}-${scopeKind}-${slot.key}`} disabled={disabled} sessionOnly={sessionOnly}
              anchors={aspect ? [aspect.low, aspect.high] : undefined}
              onRate={(value) => { void submit(ratingCommand(scope, subject, slot, value, newId)); }} />;
          })}
        </details>
      </div>

      <aside className="taste-profile" aria-label="Taste profile">
        {profile && <ProfileSummary profile={profile} aspects={aspects}
          title={scope.kind === 'general' ? 'General profile' : 'Project profile'} />}
        {projectId && <label className="taste-check">
          <input type="checkbox" checked={snapshot.contributions[projectId] === true} disabled={disabled}
            onChange={(event) => submit(contributionCommand(projectId, event.target.checked, newId))} />
          <span>Include this project&rsquo;s ratings in general taste</span>
        </label>}
        {examples.length > 0 && <section className="taste-examples" aria-label="Imported examples">
          <h4>Imported examples</h4>
          <p className="taste-muted">Shown for reference. They are not your judgments and are not counted.</p>
          <ul>{examples.map((example) => <li key={example.exampleId}>
            <span className="taste-tag">Imported · not your judgment</span>
            <span>{example.source.label}</span>
            {example.claimed.length > 0 && <span className="taste-muted">
              Source claims: {example.claimed.map((claim) => `${claim.judgment} ${claim.target.kind === 'overall' ? 'overall' : claim.target.aspect} ${claim.value}`).join(', ')}
            </span>}
          </li>)}</ul>
        </section>}
        <ExportControls key={scopeKind} client={client} scope={scope} disabled={disabled} />
      </aside>
    </div>
  </section>;
}

function JournalBadge({ status, sessionOnly }: { readonly status: JournalStatus; readonly sessionOnly: boolean }) {
  if (status.state === 'open') return <span className="taste-badge" data-state="open">
    {sessionOnly ? 'Session only' : `${status.head.seq} ${status.head.seq === 1 ? 'entry' : 'entries'} · verified`}
  </span>;
  if (status.state === 'closed') return <span className="taste-badge" data-state="closed">Closed</span>;
  return <span className="taste-badge" data-state="fail-closed" role="alert">
    Read-only: storage fault ({status.reason}) after {status.verifiedRecords} verified entries. Nothing was removed.
  </span>;
}

function ScopeOption({ name, value, checked, onSelect, label, disabled = false }: {
  readonly name: string; readonly value: 'general' | 'project'; readonly checked: boolean;
  readonly onSelect: (value: 'general' | 'project') => void; readonly label: string; readonly disabled?: boolean;
}) {
  return <label className="taste-segment" data-checked={checked || undefined}>
    <input type="radio" name={name} value={value} checked={checked} disabled={disabled}
      aria-label={label} onChange={() => onSelect(value)} />
    <span>{value === 'project' && label !== 'This project' ? 'Project' : label}</span>
  </label>;
}

function NotesEditor({ disabled, slots, note, counter, setNote, setCounter, onNote, onCounterevidence }: {
  readonly note: string; readonly counter: string; readonly setNote: (text: string) => void; readonly setCounter: (text: string) => void;
  readonly disabled: boolean; readonly slots: readonly RatingSlot[];
  readonly onNote: (text: string) => Promise<void>;
  readonly onCounterevidence: (slot: RatingSlot, text: string) => Promise<void>;
}) {
  const id = useId();
  const [slotKey, setSlotKey] = useState(slots[0]?.key ?? '');
  const slot = slots.find((item) => item.key === slotKey) ?? slots[0];
  return <section className="taste-notes" aria-labelledby={`${id}-notes`}>
    <h3 className="taste-sr" id={`${id}-notes`}>Notes</h3>
    <label htmlFor={`${id}-note`}>Note</label>
    <textarea id={`${id}-note`} value={note} disabled={disabled} rows={2} onChange={(event) => setNote(event.target.value)} />
    <button type="button" className="taste-button" disabled={disabled || !note.trim()}
      onClick={() => { void onNote(note); }}>Add note</button>

    <details className="taste-counter">
      <summary>Record an exception</summary>
      <div className="taste-notes">
        <label htmlFor={`${id}-counter-target`}>Counterevidence against</label>
        <select id={`${id}-counter-target`} value={slot?.key ?? ''} disabled={disabled} onChange={(event) => setSlotKey(event.target.value)}>
          {slots.map((item) => <option key={item.key} value={item.key}>
            {item.judgment === 'liking' ? 'Liking' : 'Description'} · {item.label}
          </option>)}
        </select>
        <textarea aria-label="Counterevidence" value={counter} disabled={disabled} rows={2}
          onChange={(event) => setCounter(event.target.value)} />
        <button type="button" className="taste-button" disabled={disabled || !counter.trim() || !slot}
          onClick={() => { if (slot) void onCounterevidence(slot, counter); }}>Add counterevidence</button>
      </div>
    </details>
  </section>;
}

function ProfileSummary({ profile, title, aspects }: {
  readonly profile: TasteProfile; readonly title: string; readonly aspects: readonly AspectDefinition[];
}) {
  const name = (summary: TasteProfile['summaries'][number]) => summary.target.kind === 'overall'
    ? 'Overall'
    : aspects.find((aspect) => summary.target.kind === 'aspect' && aspect.id === summary.target.aspect)?.label ?? summary.target.aspect;
  return <section className="taste-summary" aria-label={title}>
    <h3>{title}</h3>
    {profile.sample.label && <p className="taste-sample" data-limited="true">{profile.sample.label}</p>}
    {profile.scope.kind === 'general' && <p className="taste-muted">{profile.scope.includedProjects.length === 0
      ? 'No projects included.'
      : `Includes ${profile.scope.includedProjects.length} project${profile.scope.includedProjects.length === 1 ? '' : 's'} you chose.`}</p>}
    {profile.summaries.length === 0 ? <p className="taste-muted">No ratings yet. <span>Rate this version above and its summary appears here.</span></p> : <dl>
      {profile.summaries.map((summary) => <div key={`${summary.judgment}:${name(summary)}`} className="taste-summary-row">
        <dt>{summary.judgment === 'liking' ? 'Liking' : 'Description'} · {name(summary)}</dt>
        <dd>
          <strong>{formatMean(summary.mean)}</strong> <span className="taste-muted">({summary.count} rating{summary.count === 1 ? '' : 's'})</span>
          {summary.counterevidence > 0 && <span className="taste-tag">{summary.counterevidence} counterevidence</span>}
          {summary.sample.label && <span className="taste-sample-inline">{summary.sample.label}</span>}
        </dd>
      </div>)}
    </dl>}
    {profile.importedExamples.count > 0 && <p className="taste-muted">
      {profile.importedExamples.count} imported example{profile.importedExamples.count === 1 ? '' : 's'} not counted.
    </p>}
  </section>;
}

function ExportControls({ client, scope, disabled }: {
  readonly client: TasteClientPort; readonly scope: TasteScope; readonly disabled: boolean;
}) {
  const [includeNotes, setIncludeNotes] = useState(false);
  const [includeCounterevidence, setIncludeCounterevidence] = useState(false);
  const [result, setResult] = useState<ProfileExport | null>(null);
  const [failed, setFailed] = useState(false);
  return <section className="taste-export" aria-label="Export profile">
    <h4>Export profile</h4>
    <label className="taste-check"><input type="checkbox" checked={includeNotes} onChange={(event) => setIncludeNotes(event.target.checked)} />
      <span>Include notes</span></label>
    <label className="taste-check"><input type="checkbox" checked={includeCounterevidence}
      onChange={(event) => setIncludeCounterevidence(event.target.checked)} /><span>Include counterevidence</span></label>
    <button type="button" className="taste-button" disabled={disabled} onClick={async () => {
      try {
        setResult(await client.exportProfile({ scope, includeNotes, includeCounterevidence }));
        setFailed(false);
      } catch {
        setResult(null);
        setFailed(true);
      }
    }}>Export</button>
    {failed && <p className="taste-muted" role="alert">Export failed. Nothing was written.</p>}
    {result && <details className="taste-export-result">
      <summary>sha256 {result.digest.slice(0, 12)}… · omits {result.omitted.join(', ')}</summary>
      <pre>{result.json}</pre>
    </details>}
  </section>;
}
