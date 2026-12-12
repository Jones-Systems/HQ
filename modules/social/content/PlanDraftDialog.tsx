import { useState } from 'react';
import { Button, Dialog } from '@hq/ui';
import { slotStartMinute, type Draft, type SocialSession, type WorkspaceSnapshot } from '../core';
import { clockLabel, durationLabel, type CalendarPlanning } from './calendar-time';
import { NEW_DRAFT_KEY, contentDestination, dateLabel, newDraftFields } from './model';

/** Choosing empty time is only a proposal. A stored draft requires an explicit
 * move, and a new one remains in the Library editor until the user saves it. */
export function PlanDraftDialog({ proposal, drafts, session, snapshot, brand, conflict, paused, disabled, onMove, navigate, onClose }: {
  proposal: CalendarPlanning;
  drafts: readonly Draft[];
  session: SocialSession;
  snapshot: WorkspaceSnapshot;
  brand: string;
  conflict: boolean;
  paused: boolean;
  disabled: (draft: Draft) => boolean;
  onMove: (draft: Draft) => void;
  navigate: (destination: string) => void;
  onClose: () => void;
}) {
  const [chosen, setChosen] = useState<Draft | null>(null);
  const { planned_date: day, planning_slot: slot } = proposal;
  const stale = chosen && !drafts.some((draft) => draft.id === chosen.id && draft.version === chosen.version);
  const hasNew = Boolean(session.getState().editors[NEW_DRAFT_KEY]);
  const openNew = () => {
    if (!session.getState().editors[NEW_DRAFT_KEY]) {
      session.openEditor(NEW_DRAFT_KEY, null, {
        ...newDraftFields(snapshot, brand), planned_date: day, ...(slot ? { planning_slot: slot } : {}),
      });
    }
    onClose();
    navigate(contentDestination({ page: 'library', draftId: NEW_DRAFT_KEY }));
  };
  return <Dialog open title={`Plan for ${dateLabel(day)}`} onClose={onClose}
    description={slot ? `${clockLabel(slotStartMinute(slot))} · ${durationLabel(slot.duration_minutes)} · ${slot.timezone}` : 'Date only'}
    actions={<>
      <Button variant="ghost" onClick={onClose}>Cancel</Button>
      <Button variant={drafts.length ? 'secondary' : 'primary'} onClick={openNew}>{hasNew ? 'Open unsaved draft' : 'Start new draft'}</Button>
      {drafts.length > 0 && <Button variant="primary" disabled={!chosen || stale || (chosen && disabled(chosen)) || paused}
        onClick={() => { if (chosen && !stale && !disabled(chosen) && !paused) { onMove(chosen); onClose(); } }}>Plan draft</Button>}
    </>}>
    {drafts.length > 0 && <label className="cal-field">Undated draft
      <select value={stale ? '' : chosen?.id ?? ''} onChange={(event) => setChosen(drafts.find((draft) => draft.id === event.target.value) ?? null)}>
        <option value="">Choose a draft…</option>
        {drafts.map((draft) => <option key={draft.id} value={draft.id} disabled={disabled(draft)}>{draft.title} · {draft.channel}</option>)}
      </select>
    </label>}
    {stale && <p role="alert">This draft changed. Choose its current version.</p>}
    {conflict && <p className="cal-overlap" role="status">Overlaps another planned draft. You can still choose this time.</p>}
    {hasNew && <p className="hq-meta">You have an unsaved draft. Opening it keeps its text and original date.</p>}
    <p className="hq-meta">New drafts open in Library. Nothing posts from Calendar.</p>
  </Dialog>;
}
