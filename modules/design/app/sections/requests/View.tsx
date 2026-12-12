import { Button, Dialog, Portal, StatusChip, Tooltip, useAsyncAction } from '@hq/ui';
import { useContext, useId, useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react';
import type { DecisionPacket, NavigationPort, RequestDraft } from '../../../requests/src/contract.ts';
import type { RequestSession } from '../../../requests/src/session.ts';
import type { DestinationOffer } from '../../../requests/ui/DraftEditor.tsx';
import { RequestsView } from '../../../requests/ui/RequestsView.tsx';
import { SIMULATED_DESTINATION, SIMULATION_LABEL } from '../runs/pipeline.ts';
import { ReviewPlanContext, reviewPlanHold, reviewTarget, type ReviewPlanPort } from '../../compose/review-plan.ts';
import type { RequestsEnvironment } from './env.ts';
import { ThreadHandoff, type ReviewHost } from './ThreadHandoff.tsx';
import { ReturnChips } from './ReturnChips.tsx';
import './request-page.css';

export interface RequestsSectionProps {
  readonly handoff?: ReviewHost;
  readonly env: RequestsEnvironment;
  readonly session: RequestSession;
  readonly navigation?: NavigationPort;
  readonly returnPacket?: DecisionPacket | null;
  /** The unbridged example workspace: the labelled simulated destination is offered, and nothing else is. */
  readonly example?: boolean;
  /** A readable name for a source version, from the project's saved versions. */
  readonly sourceLabel?: (versionId: string) => string | null;
  /** Put the cursor in the title, for a request that was just created. */
  readonly focusTitle?: boolean;
  /** Takes the owner to the Returned tab. */
  readonly onOpenReturned?: () => void;
}

const SIMULATION_OFFER: DestinationOffer = {
  destination: SIMULATED_DESTINATION,
  buttonLabel: 'Choose simulated destination',
  note: 'Simulation only: nothing is sent or run. Runs can then simulate returned work for this request.',
};

function DraftConflict({ session, saved }: { session: RequestSession; saved: RequestDraft }) {
  const [reviewing, setReviewing] = useState<RequestDraft | null>(null);
  const choose = useAsyncAction(() => session.useSavedDraft(saved), { error: 'Couldn’t verify the saved version. Your edits are still here.' });
  const close = () => { if (!choose.pending) setReviewing(null); };
  return <div>
    <Button size="sm" onClick={() => setReviewing(saved)}>Review saved version</Button>
    {reviewing === saved && <Portal><Dialog open title="Use the saved version?" onClose={close}
      description="This replaces all your unsaved edits to this request. Nothing will be sent."
      actions={<>
        <Button disabled={choose.pending} onClick={close}>Keep my edits</Button>
        <Button variant="danger" busy={choose.pending} busyLabel="Checking" onClick={() => void choose.run()}>
          Discard my edits and use saved version
        </Button>
      </>}>
      <h3>{saved.title || 'Untitled request'}</h3>
      <p>{saved.intent || 'No description'}</p>
      <p>{saved.clarifications.length} clarifications · {saved.attachments.length} attachments</p>
    </Dialog></Portal>}
  </div>;
}

function PlanReview({ host, session }: { host: ReviewPlanPort; session: RequestSession }) {
  const note = useId();
  const pending = useRef(false);
  const [checking, setChecking] = useState(false);
  const [error, setError] = useState(false);
  const state = session.state;
  const hold = reviewPlanHold(state, host.projectId);
  useLayoutEffect(() => () => { pending.current = false; }, [session, host.projectId]);

  async function plan() {
    if (pending.current || hold || session.state !== state) return;
    pending.current = true;
    setChecking(true);
    setError(false);
    try {
      const target = await reviewTarget(state, host);
      if (!pending.current) return;
      if (target && session.state === state) host.openCapture(target);
      else setError(true);
    } catch {
      if (pending.current) setError(true);
    } finally {
      if (pending.current) setChecking(false);
      pending.current = false;
    }
  }

  const message = hold ?? (error ? 'Couldn’t verify the saved request. Reopen it and try again.'
    : 'Link a Work card without sharing the draft text.');
  return <div className="hqd-plan-review">
    <Tooltip content={message}>
      <Button size="sm" aria-haspopup="dialog" aria-describedby={note} aria-disabled={!!hold} busy={checking} busyLabel="Checking"
        onClick={() => void plan()}>Plan review</Button>
    </Tooltip>
    <span id={note} role="status" className={error && !hold ? 'hqd-action-hint' : 'hq-sr-only'}>{message}</span>
  </div>;
}

export function RequestsSection({ env, session, navigation, returnPacket, handoff, example = false, sourceLabel, focusTitle = false, onOpenReturned }: RequestsSectionProps) {
  const state = useSyncExternalStore((listener) => session.subscribe(listener), () => session.state, () => session.state);
  const plan = useContext(ReviewPlanContext);
  const section = useRef<HTMLElement>(null);
  const digest = returnPacket?.authoringDigest;
  useLayoutEffect(() => {
    if (!digest) return;
    // PacketHistory already exposes the full digest, including for superseded packets.
    const marker = section.current?.querySelector(`.hqr-packets code[title="${digest}"]`);
    marker?.closest('li')?.querySelector('button')?.focus();
  }, [digest]);
  const planning = plan && !example && state.draft
    ? <PlanReview key={JSON.stringify([plan.projectId, state.requestId])} session={session} host={plan} /> : null;
  const actions = handoff && state.draft && !example
    ? <div className="hqd-draft-actions" role="group" aria-label="Draft actions">
      {planning}
      <ThreadHandoff key={state.requestId} host={handoff} session={session} draft={state.draft}
        onPrepared={navigation ? packet => navigation.navigate({ type: 'open-packet', requestId: packet.lineage.requestId, packetId: packet.packetId }) : undefined} />
    </div> : null;
  return <section ref={section} className="hqd-request-section" aria-label="Requests">
    {state.conflictingDraft && <DraftConflict session={session} saved={state.conflictingDraft} />}
    {!actions && planning}
    {!actions && <div className="hqd-section-notice" role="note"><StatusChip tone="info" label={example ? 'Simulation' : 'Connection'} /><p>{example
      ? `${SIMULATION_LABEL}. Frozen packets can be simulated from Runs.`
      : 'Prepare a request here. Runs shows the connected destination and requires an explicit confirmation to send.'}</p></div>}
    {state.candidates.length > 0 && <ReturnChips candidates={state.candidates} />}
    <RequestsView session={session} reviewActions={actions} CompareSlot={env.compareSlot} newId={env.newId}
      dispatch={null} navigation={navigation} now={env.clock.now()}
      showReturns={onOpenReturned === undefined} showRuns={false} onOpenReturned={onOpenReturned}
      destinationOffer={example ? SIMULATION_OFFER : null} simulationLabel={SIMULATION_LABEL}
      sourceLabel={sourceLabel} focusTitle={focusTitle} />
  </section>;
}
