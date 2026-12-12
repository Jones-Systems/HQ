import { InlineNotice, useToast } from '@hq/ui';
import { useId, useState, type ComponentType } from 'react';
import { CLAIM_LEVELS, type ClaimJudgment, type CompareSlotProps, type ReturnedCandidate, type ReviewDecision } from '../src/contract.ts';
import { CLAIM_LEVEL_LABELS, reviewCandidate } from '../src/review.ts';
import type { RequestSession, SessionState } from '../src/session.ts';
import { useSimulationLabel } from './context.ts';
import { GuardedButton } from './GuardedButton.tsx';
import { DECISION_LABELS, PROVENANCE_LABELS, holdReason, returnProvenance, reviewTime } from './model.ts';
import { ReturnPacket, ReturnTime, type SourceLabel } from './ReturnPacket.tsx';

export interface ReviewScreenProps {
  readonly session: RequestSession;
  readonly state: SessionState;
  readonly candidate: ReturnedCandidate;
  readonly CompareSlot: ComponentType<CompareSlotProps>;
  readonly sourceLabel?: SourceLabel;
  /** Offered after a Revise so the owner can go straight to the new linked draft. */
  readonly onOpenDraft?: () => void;
}

const DECISIONS: readonly { readonly decision: ReviewDecision; readonly label: string }[] = [
  { decision: 'accept', label: 'Accept' },
  { decision: 'revise', label: 'Revise' },
  { decision: 'defer', label: 'Defer' },
  { decision: 'reject', label: 'Reject' },
];

const OUTCOMES: Readonly<Record<ReviewDecision, string>> = {
  accept: 'Recorded in this request’s history. Nothing was sent or run.',
  revise: 'A linked revision draft was started and all evidence was kept. Nothing was sent or run.',
  defer: 'Recorded in this request’s history. You can decide later.',
  reject: 'Recorded that you declined the result. No draft and no work was started.',
};

export function ReviewScreen({ session, state, candidate, CompareSlot, sourceLabel, onOpenDraft }: ReviewScreenProps) {
  const toast = useToast();
  const simulationLabel = useSimulationLabel();
  const reasonId = useId();
  const [note, setNote] = useState('');
  const [judgments, setJudgments] = useState<Record<string, ClaimJudgment['judgment']>>({});
  const packet = state.packets.find((item) => item.packetId === candidate.packet.packetId);
  const review = reviewCandidate(candidate, state.reviews);
  const hold = holdReason(state);
  const disabled = hold !== null;
  const provenance = returnProvenance(candidate, simulationLabel);
  const manual = provenance === 'owner-reported';
  const claimLabels = manual ? {
    ...CLAIM_LEVEL_LABELS,
    'agent-reported': { title: 'Reported by you', meaning: 'Confirm or dispute each statement when you make a decision.' },
  } : CLAIM_LEVEL_LABELS;

  if (!packet || packet.lineage.requestId !== state.requestId || packet.authoringDigest !== candidate.packet.authoringDigest) {
    return <section className="hqr-panel" aria-labelledby="hqr-review-title"><h2 id="hqr-review-title">Returned candidate</h2>
      <InlineNotice tone="danger" title="This return can't be reviewed here">
        This return does not match a frozen packet of this request.
      </InlineNotice></section>;
  }

  const reviseHold = packet !== state.packets.at(-1) ? 'Only the latest packet can start a revision.'
    : state.save === 'error' ? 'Save your edits in Requests before revising.'
    : state.draft?.continuesFrom?.packetId !== packet.packetId ? 'No current draft continues this packet.' : null;
  const decide = async (decision: ReviewDecision) => {
    if (hold || session.state !== state || (decision === 'revise' && reviseHold)) return;
    const list = Object.entries(judgments).map(([claimId, judgment]) => ({ claimId, judgment }) as ClaimJudgment);
    const event = await session.review(candidate, decision, note, list);
    if (event) {
      setNote(''); setJudgments({});
      if (decision === 'revise' && session.state.unknown) {
        toast.unknown('Decision recorded. Check the revision draft.', {
          description: 'Open the request and reconcile the saved draft before editing. Nothing was sent.',
          ...(onOpenDraft ? { action: { label: 'Open draft', onAction: onOpenDraft } } : {}),
        });
        return;
      }
      toast.success(`${DECISION_LABELS[decision]} packet #${packet.lineage.sequence}`, {
        description: OUTCOMES[decision],
        ...(decision === 'revise' && onOpenDraft ? { action: { label: 'Open draft', onAction: onOpenDraft } } : {}),
      });
      return;
    }
    const after = session.state;
    if (after.unknown) {
      toast.unknown('Decision result unknown', {
        description: `${after.error ?? 'The result was not confirmed.'} Reconcile to read what was saved.`,
        action: { label: 'Reconcile', onAction: () => { void session.reconcile(); } },
      });
    } else if (after.error) {
      toast.error("Couldn't record the decision", { description: `${after.error} Your note and judgments are kept.` });
    }
  };

  return <section className="hqr-panel hqr-review" aria-labelledby="hqr-review-title">
    <header className="hqr-panel-header">
      <h2 id="hqr-review-title" tabIndex={-1}>Review returned candidate</h2>
      <ReturnPacket packet={packet} sourceLabel={sourceLabel} baseline={candidate.baselineVersionId} />
      <p className="hqr-muted">{manual ? 'Recorded' : <>Reported <strong>{candidate.observedStatus}</strong></>} · <ReturnTime at={candidate.observedAt} />
        {review.decision && <> · <strong>{DECISION_LABELS[review.decision]}</strong></>}</p>
    </header>

    {manual && <InlineNotice tone="info" title="Owner-reported" live="off">
      You recorded this return from outside HQ. It remains unverified and doesn’t count as an observation.</InlineNotice>}
    {provenance === 'simulated' && <InlineNotice tone="info" title="Simulation" live="off">
      This is a simulated return. Nothing was sent, run or verified.</InlineNotice>}
    <dl className="hqr-facts" aria-label="Provenance">
      <dt>Source</dt><dd>{manual ? 'Owner-reported' : 'Connector'}{provenance === 'simulated' && ` · ${PROVENANCE_LABELS.simulated}`}</dd>
      {(!manual || candidate.provenance?.host) && <><dt>Host</dt><dd>{candidate.provenance?.host ?? 'not reported'}</dd></>}
      {(!manual || candidate.provenance?.model) && <><dt>Model</dt><dd>{candidate.provenance?.model ?? 'not reported'}</dd></>}
    </dl>

    {candidate.candidateVersionId === null
      ? <div className="hqr-compare" data-versionless="true">
        <p>No comparable version was returned.</p>
        {candidate.evidence.length === 0 ? null
          : <ul className="hqr-list" aria-label="Returned artifacts">{candidate.evidence.map((item) => <li key={item.evidenceId}>
            <span className="hqr-badge hqr-badge-quiet">{item.kind}</span> {item.label}
          </li>)}</ul>}
      </div>
      : <div className="hqr-compare">
        <CompareSlot baselineVersionId={candidate.baselineVersionId} candidateVersionId={candidate.candidateVersionId}
          label={`Before and after for ${packet.title} · Packet #${packet.lineage.sequence}`} />
      </div>}

    {CLAIM_LEVELS.map((level) => <div key={level} className="hqr-claims" data-level={level}>
      <h3>{claimLabels[level].title} <span className="hqr-muted">{review.claims[level].length}</span></h3>
      {review.claims[level].length > 0 && <p className="hqr-hint">{claimLabels[level].meaning}</p>}
      {review.claims[level].length === 0 ? <p className="hqr-empty">None.</p> : <ul className="hqr-list">{review.claims[level].map((claim) => <li key={claim.claimId}>
        <p>{claim.text}</p>
        {claim.judgment && <p className="hqr-muted">You {claim.judgment} this · originally {claimLabels[claim.reportedLevel].title.toLowerCase()}</p>}
        <div className="hqr-inline" role="group" aria-label={`Judge claim: ${claim.text}`}>
          {(['confirmed', 'disputed'] as const).map((judgment) => <label key={judgment} className="hqr-check">
            <input type="checkbox" disabled={disabled} checked={judgments[claim.claimId] === judgment}
              onChange={(event) => setJudgments((previous) => {
                const next = { ...previous };
                if (event.target.checked) next[claim.claimId] = judgment; else delete next[claim.claimId];
                return next;
              })} />
            {judgment === 'confirmed' ? 'Confirm' : 'Dispute'}
          </label>)}
        </div>
      </li>)}</ul>}
    </div>)}

    <label className="hqr-field">Decision note
      <textarea rows={3} value={note} disabled={disabled} onChange={(event) => setNote(event.target.value)} />
    </label>
    <div className="hqr-inline">
      {DECISIONS.map((item) => <GuardedButton key={item.decision} reasonId={reasonId}
        unavailable={hold ?? (item.decision === 'revise' ? reviseHold : null)} variant={item.decision === 'accept' ? 'primary' : 'secondary'}
        onClick={() => { void decide(item.decision); }}>{item.label}</GuardedButton>)}
    </div>
    <p className="hqr-hint" id={reasonId}>{hold ?? <>Your decision stays in the request history. {reviseHold ?? 'Revise starts a linked draft and keeps the evidence.'} Reject records your decision without starting a draft or running work.</>}</p>

    {review.history.length > 0 && <>
      <h3>Decision history</h3>
      <ol className="hqr-list">{review.history.map((event) => <li key={event.eventId}>
        <strong>{DECISION_LABELS[event.decision]}</strong> <span className="hqr-muted">{reviewTime(event.at)}</span>{event.note && <> — {event.note}</>}
      </li>)}</ol>
    </>}
  </section>;
}
