import { Button, Presence, useAsyncAction, useToast } from '@hq/ui';
import { useId, useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { DecisionPacket } from '../src/contract.ts';
import type { RequestSession, SessionState } from '../src/session.ts';
import { LIMITS } from '../src/validate.ts';
import { GuardedButton } from './GuardedButton.tsx';
import { useSessionStates } from './hooks.ts';
import { holdReason } from './model.ts';
import { ReturnPacket, type SourceLabel } from './ReturnPacket.tsx';

export interface ManualReturnTarget {
  readonly id: string;
  readonly session: RequestSession;
}

export interface ManualReturnProps {
  /** Requests that can receive a manual return, which are the ones with a frozen packet. */
  readonly targets: readonly ManualReturnTarget[];
  /** List this request first without choosing a packet for the owner. */
  readonly preferredId?: string | null;
  readonly sourceLabel?: SourceLabel;
  /** Called once a manual return has been saved. */
  readonly onRecorded?: (target: ManualReturnTarget) => void;
}

interface Choice {
  readonly target: ManualReturnTarget;
  readonly packet: DecisionPacket;
}

interface AvailableChoice extends Choice {
  readonly state: SessionState;
}

interface Draft extends Choice {
  readonly claims: string;
  readonly artifact: string;
}

// Sessions can be replaced, even by another workspace with the same request and packet IDs.
function sameChoice(a: Choice, b: Choice): boolean {
  return a.target.session === b.target.session && a.target.id === b.target.id
    && a.packet.packetId === b.packet.packetId && a.packet.authoringDigest === b.packet.authoringDigest;
}

function feedbackHold({ packet, state }: AvailableChoice, lines: readonly string[], note: string): string | null {
  if (state.packets.find((item) => item.packetId === packet.packetId) !== packet) {
    return 'This packet can’t be identified. Reopen the request to check it.';
  }
  if (lines.length === 0) return 'Write what came back first.';
  if (lines.length > LIMITS.list) return `Use up to ${LIMITS.list} statements.`;
  if (lines.some((line) => line.length > LIMITS.text)) return `Use up to ${LIMITS.text} characters per statement.`;
  const duplicate = state.candidates.some((item) => item.provenance?.origin === 'owner-reported'
    && item.packet.packetId === packet.packetId && item.packet.authoringDigest === packet.authoringDigest
    && item.claims.length === lines.length && item.claims.every((claim, index) => claim.text === lines[index])
    && (note ? item.evidence.length === 1 && item.evidence[0]?.kind === 'note' && item.evidence[0].label === note
      : item.evidence.length === 0));
  return duplicate ? 'This return is already saved for this packet.' : null;
}

export function ManualReturn({ targets, preferredId = null, sourceLabel, onRecorded }: ManualReturnProps) {
  const toast = useToast();
  const [open, setOpen] = useState(false);
  const [selection, setSelection] = useState<(Choice & { automatic?: boolean }) | null>(null);
  const [drafts, setDrafts] = useState<readonly Draft[]>([]);
  const trigger = useRef<HTMLButtonElement>(null);
  const bodyId = useId();
  const reasonId = useId();
  const sessions = useMemo(() => targets.map(({ session }) => session), [targets]);
  const states = useSessionStates(sessions);
  const choices = useMemo(() => targets.flatMap((target, index): AvailableChoice[] => {
    const state = states[index];
    if (!state || state.requestId !== target.id) return [];
    return [...state.packets].reverse().filter((packet) => packet.lineage.requestId === target.id)
      .map((packet) => ({ target, packet, state }));
  }).sort((a, b) => Number(b.target.id === preferredId) - Number(a.target.id === preferredId)), [targets, states, preferredId]);

  const match = selection && choices.find((choice) => sameChoice(choice, selection));
  const selected = selection?.automatic && choices.length > 1 ? null : match;
  const active = useRef<Choice | null>(null);
  useLayoutEffect(() => {
    active.current = match ?? null;
    return () => { active.current = null; };
  }, [match]);
  const draftFor = (choice: Choice) => drafts.find((draft) => sameChoice(draft, choice));
  const draft = selected && draftFor(selected);
  const lines = (draft?.claims ?? '').split('\n').map((entry) => entry.trim()).filter(Boolean);
  const note = draft?.artifact.trim() ?? '';
  const hold = !selection ? 'Choose the frozen packet this return answers.'
    : !match ? 'That packet is no longer available. Choose a packet to continue.'
      : !selected ? 'Another packet is available. Choose the packet this return answers.'
        : holdReason(selected.state);
  const submitReason = hold ?? (selected && feedbackHold(selected, lines, note));

  const close = () => {
    setOpen(false);
    trigger.current?.focus();
  };

  const reconcile = useAsyncAction(async () => {
    if (selected?.target.session.state.unknown) await selected.target.session.reconcile();
  }, { error: "Couldn't check the saved returns" });

  const save = useAsyncAction(async () => {
    if (!open || !selected || submitReason) return;
    const { target, packet, state } = selected;
    if (target.session.state !== state) return;
    const done = await target.session.reportReturn({
      packetId: packet.packetId, claims: lines,
      ...(note ? { artifacts: [{ kind: 'note' as const, label: note }] } : {}),
    });
    if (!active.current || !sameChoice(selected, active.current)) return;
    if (done) {
      setDrafts((previous) => previous.filter((item) => item !== draft));
      setSelection(null);
      close();
      toast.success('Manual return recorded', {
        description: `Saved for “${packet.title}” · Packet #${packet.lineage.sequence}. Owner-reported and unverified.`,
      });
      onRecorded?.(target);
      return;
    }
    const after = target.session.state;
    if (after.unknown) {
      toast.unknown('Manual return result unknown', {
        description: 'Check the saved returns before trying again. Your text is still here.',
      });
    } else {
      toast.error("Couldn't record the manual return", { description: `${after.error ?? 'It was not saved.'} Your text is still here.` });
    }
  }, { error: "Couldn't confirm the manual return" });

  const edit = (change: Partial<Pick<Draft, 'claims' | 'artifact'>>) => {
    if (!selected || hold || save.pending) return;
    const { target, packet } = selected;
    setDrafts((previous) => {
      const current = previous.find((item) => sameChoice(item, selected));
      const next = { target, packet, claims: current?.claims ?? '', artifact: current?.artifact ?? '', ...change };
      const rest = previous.filter((item) => item !== current);
      return next.claims || next.artifact ? [...rest, next] : rest;
    });
  };

  return <div className="hqr-manual">
    <div className="hqr-manual-bar">
      {choices.length > 0 || open
        ? <Button ref={trigger} type="button" aria-expanded={open} aria-controls={bodyId} aria-disabled={save.pending || undefined}
          onClick={() => {
            if (save.pending) return;
            if (open) return close();
            const only = choices.length === 1 && choices[0];
            if (!selection && only && (!preferredId || preferredId === only.target.id)) {
              setSelection({ target: only.target, packet: only.packet, automatic: true });
            }
            setOpen(true);
          }}>Record a manual return</Button>
        : <GuardedButton unavailable="Freeze a request first. A manual return answers a frozen packet.">Record a manual return</GuardedButton>}
      <p className="hqr-hint">Record work received outside HQ. It’s owner-reported and never counts as observed or verified.</p>
    </div>
    <Presence show={open} motion="collapse" inert={!open}>
      <form id={bodyId} className="hqr-manual-form" aria-label="Manual return" aria-busy={save.pending}
        onSubmit={(event) => {
          event.preventDefault();
          if (open && selected && !submitReason) void save.run();
        }}>
        {choices.length > 0 && <fieldset className="hqr-manual-packets" disabled={save.pending}>
          <legend>Frozen packet</legend>
          <div className="hqr-versions">
            {choices.map((choice) => {
              const { target, packet } = choice;
              const checked = selected === choice;
              return <label key={JSON.stringify([target.id, packet.packetId, packet.authoringDigest])}
                className="hqr-version" data-checked={checked}>
                <input type="radio" name={bodyId} checked={checked} onChange={() => setSelection({ target, packet })} />
                <span className="hqr-version-text">
                  <ReturnPacket packet={packet} sourceLabel={sourceLabel} />
                  {draftFor(choice) && !checked && <span className="hqr-version-note">Unsaved text</span>}
                </span>
              </label>;
            })}
          </div>
        </fieldset>}
        <label className="hqr-field">What came back (one statement per line)
          <textarea rows={3} value={draft?.claims ?? ''} disabled={!!hold || save.pending} onChange={(event) => edit({ claims: event.target.value })} />
        </label>
        <label className="hqr-field">Artifact note (optional)
          <input value={draft?.artifact ?? ''} disabled={!!hold || save.pending} maxLength={LIMITS.label} onChange={(event) => edit({ artifact: event.target.value })} />
        </label>
        <p className="hqr-hint" id={reasonId} role="status">{save.pending ? 'Saving return…' : submitReason
          ?? `Saving for “${selected?.packet.title}” blocks future sends of this packet from HQ. Delivery status stays the same.`}</p>
        <div className="hqr-inline">
          {selected?.state.unknown && <Button type="button" busy={reconcile.pending} busyLabel="Checking"
            onClick={() => void reconcile.run()}>Reconcile</Button>}
          <GuardedButton type="submit" variant="primary" unavailable={submitReason} reasonId={reasonId}
            aria-describedby={submitReason ? undefined : reasonId} busy={save.pending} busyLabel="Saving">
            {selected ? `Save for packet #${selected.packet.lineage.sequence}` : 'Save return'}
          </GuardedButton>
          <Button type="button" variant="ghost" disabled={save.pending} onClick={close}>Close</Button>
        </div>
      </form>
    </Presence>
  </div>;
}
