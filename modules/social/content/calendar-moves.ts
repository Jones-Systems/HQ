import { checkSlot, FEATURE_HQ_EDITORIAL_TIMEBOX, type Draft, type SocialSession, type SocialWorkspacePort } from '../core';
import { changeDraft, errorText } from './actions';
import type { CalendarPlanning } from './calendar-time';

// The renderer reuses its port across remounts. Keep the port and its capabilities out of view state.
const workspaces = new WeakMap<SocialWorkspacePort, symbol>();

export interface CalendarMove {
  readonly workspace: symbol;
  readonly id: string;
  readonly brand: string;
  readonly version: number;
  readonly from: CalendarPlanning;
  readonly to: CalendarPlanning;
}

interface Rejection {
  readonly move: CalendarMove;
  readonly isUndo: boolean;
  readonly detail: string;
}

interface CalendarMoves {
  readonly pending?: CalendarMove;
  readonly undo?: CalendarMove;
  readonly rejected: readonly Rejection[];
}

export function calendarMoves(session: SocialSession): CalendarMoves {
  return (session.getState().view.calendarMoves as CalendarMoves | undefined) ?? { rejected: [] };
}

export function dismissRejection(session: SocialSession, rejection: Rejection) {
  const state = calendarMoves(session);
  session.setView('calendarMoves', { ...state, rejected: state.rejected.filter((item) => item !== rejection) });
}

export function uncertainDrafts(session: SocialSession): string[] {
  const value = session.getState().view.calendarUncertain;
  return Array.isArray(value) ? value.filter((item): item is string => typeof item === 'string') : [];
}

export function calendarMove(port: SocialWorkspacePort, draft: Draft, to: CalendarPlanning): CalendarMove {
  const workspace = workspaces.get(port) ?? Symbol();
  workspaces.set(port, workspace);
  return {
    workspace, id: draft.id, brand: draft.brand_id, version: draft.version,
    from: { planned_date: draft.planned_date, planning_slot: draft.planning_slot ?? null }, to,
  };
}

export function inWorkspace(move: CalendarMove, port: SocialWorkspacePort) {
  return move.workspace === workspaces.get(port);
}

function samePlan(draft: Draft, plan: CalendarPlanning) {
  const a = draft.planning_slot, b = plan.planning_slot;
  return draft.planned_date === plan.planned_date && a?.start === b?.start
    && a?.duration_minutes === b?.duration_minutes && a?.timezone === b?.timezone;
}

export function matchesMove(draft: Draft | undefined, move: CalendarMove): draft is Draft {
  return !!draft && !draft.archived && draft.id === move.id && draft.brand_id === move.brand
    && draft.version === move.version && samePlan(draft, move.from);
}

/** Claim the exact inverse before awaiting the save. A remount shares both the claim and its eventual result. */
export async function applyCalendarMove(session: SocialSession, port: SocialWorkspacePort, move: CalendarMove, isUndo: boolean) {
  const state = calendarMoves(session);
  const { workspace, editors } = session.getState();
  if (!inWorkspace(move, port) || state.pending || (isUndo && state.undo !== move) || workspace.status !== 'ready'
    || editors[`change:${move.id}`] || uncertainDrafts(session).includes(move.id)) return;

  const settle = (patch: Partial<CalendarMoves>) => session.setView('calendarMoves', { ...calendarMoves(session), pending: undefined, ...patch });
  const otherRejections = () => calendarMoves(session).rejected.filter(({ move: prior }) =>
    prior.workspace !== move.workspace || prior.id !== move.id || prior.brand !== move.brand);
  const reject = (detail: string) => {
    const rejection = { move, isUndo, detail };
    settle({ rejected: [rejection, ...otherRejections()], ...(isUndo ? { undo: undefined } : {}) });
    return { kind: 'rejected', rejection } as const;
  };

  const draft = workspace.snapshot.content.find((item) => item.id === move.id);
  if (!matchesMove(draft, move)) return reject('This draft changed. Review its current date before moving it.');
  if (samePlan(draft, move.to)) return;
  const { planned_date, planning_slot } = move.to;
  const checked = checkSlot(planning_slot, planned_date, workspace.snapshot.features);
  if (!checked.ok) return reject(errorText(checked.error));

  session.setView('calendarMoves', { ...state, pending: move, ...(isUndo ? { undo: undefined } : {}) });
  const result = await changeDraft(session, port, draft, { planned_date,
    ...(workspace.snapshot.features.includes(FEATURE_HQ_EDITORIAL_TIMEBOX) ? { planning_slot: checked.value ?? null } : {}) }, true);
  if (!result.ok && result.error.kind !== 'unknown') return reject(errorText(result.error));

  // Only the requested draft at the next revision can supply an inverse, including after a lost reply.
  const inverse = { ...move, version: move.version + 1, from: move.to, to: move.from };
  if (!result.ok || !matchesMove(result.draft, inverse)) {
    // changeDraft already checked a lost reply. A contradictory success needs a fresh snapshot for Review dates.
    if (result.ok) await session.load(port);
    const detail = result.ok ? 'The save reply did not match the requested draft, revision and date.' : errorText(result.error);
    const absent = !result.ok && result.reconciliation === 'not-applied';
    if (!absent) session.setView('calendarUncertain', [...new Set([...uncertainDrafts(session), move.id])]);
    settle({});
    return { kind: 'unknown', detail, absent } as const;
  }

  const undo = isUndo ? undefined : inverse;
  settle({ undo, rejected: otherRejections() });
  return { kind: 'saved', draft: result.draft, undo } as const;
}
