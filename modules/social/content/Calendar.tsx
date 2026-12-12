import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type DragEvent as ReactDragEvent, type PointerEvent as ReactPointerEvent, type ReactNode } from 'react';
import {
  Button, Dialog, FieldError, InlineNotice, Menu, Splitter, StatusIndicator, TimeGrid, animateElement, calendarGridSnap, calendarInitialMinute, calendarOverlaps,
  fieldErrorProps, useToast, CALENDAR_HOUR_HEIGHT, type CalendarGridEvent,
} from '@hq/ui';
import { calendarPosition, slideIn } from './calendar-motion';
import { checkSlot, FEATURE_HQ_EDITORIAL_TIMEBOX, SLOT_MESSAGES, slotClock, slotStartMinute, zonedSlotParts, type Draft, type PlanningSlot, type SocialSession, type SocialWorkspacePort, type WorkspaceSnapshot } from '../core';
import { EmptyState, FrameNotice, SocialIcon, SyncPill, useSocialFrame } from '../ui';
import { errorText } from './actions';
import { CalendarChip, type CalendarChipHandlers } from './CalendarChip';
import { applyCalendarMove, calendarMove, calendarMoves, dismissRejection, inWorkspace, matchesMove, uncertainDrafts, type CalendarMove } from './calendar-moves';
import { calendarRange, clockLabel, draftGridEvent, durationLabel, gridPlanning, gridResizeStart, shiftCalendarDay, type CalendarPlanning } from './calendar-time';
import { calendarPlan, contentDestination, dateLabel, monthGrid, monthLabel, nearestPlanned, shiftMonth, shortDateLabel, type WeekStart } from './model';
import { PlanDraftDialog } from './PlanDraftDialog';
import './calendar.css';

export interface CalendarProps {
  readonly session: SocialSession;
  readonly port: SocialWorkspacePort;
  readonly snapshot: WorkspaceSnapshot;
  readonly month: string;
  readonly brand: string;
  readonly onBrandChange: (brand: string) => void;
  /** The domain owns the shared brand selection. Standalone Calendar has a local filter instead. */
  readonly tools?: {
    readonly brand: string;
    readonly picker: ReactNode;
    readonly manageBrands: () => void;
    readonly openSettings?: () => void;
  };
  readonly navigate: (destination: string) => void;
  readonly paused?: string;
  readonly now?: () => Date;
  /**
   * The first day of the week. Work follows the Planner's `week_start` setting (Sunday by default), so the shell can pass
   * that value here and the two calendars agree; with none given Social uses the same default.
   */
  readonly weekStart?: WeekStart;
}
interface Landed { readonly id: string; readonly drag: boolean }
const WEEKDAYS_SUNDAY_FIRST = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] as const;
/** The same four views, in the same order and wording, as Work's calendar. */
const VIEWS = [{ id: 'month', label: 'Month' }, { id: 'week', label: 'Week' }, { id: 'day', label: 'Day' }, { id: 'agenda', label: 'Agenda' }] as const;
type GridMode = 'month' | 'week' | 'day';
const nextGrid: Record<GridMode, GridMode> = { month: 'week', week: 'day', day: 'month' };
const gridLabel = { month: 'Month', week: 'Week', day: 'Day' };
const DRAG_THRESHOLD = 4;
const DRAG_TYPE = 'application/x-hq-social-draft';
/** The top-left padding of `.cal-ghost` in calendar.css: room for the lifted chip's shadow inside the drag image. */
const GHOST_PAD_X = 28;
const GHOST_PAD_Y = 16;
/** A success dismisses after eight seconds; its inverse stays available from the toolbar. */
const SUCCESS_MS = 8000;
const MOVE_TOAST = 'social-calendar-move';
const REJECTION_TOAST = 'social-calendar-rejection';
const PROBLEM_TOAST = 'social-calendar-problem';
const NOTICE_TOAST = 'social-calendar-notice';
export const CALENDAR_NOTE = 'Planned dates are editorial intent. Nothing posts from Calendar.';
const systemNow = () => new Date();

/** Where a drop would land: a month day, an all-day lane, a time column or the No date yet tray. */
function dropKeyOf(target: Element | null): string | null {
  const time = target?.closest<HTMLElement>('[data-time-day]');
  if (time) return `time:${time.dataset.timeDay}`;
  const allDay = target?.closest<HTMLElement>('[data-grid-all-day]');
  if (allDay) return `allday:${allDay.dataset.gridAllDay}`;
  const cell = target?.closest<HTMLElement>('[data-drop-date]');
  if (!cell) return null;
  return cell.dataset.dropDate === '' ? 'tray' : `date:${cell.dataset.dropDate}`;
}

function slotMessage(slot: PlanningSlot): string {
  return `${clockLabel(slotStartMinute(slot))} (${slot.timezone}), ${durationLabel(slot.duration_minutes)}`;
}

const LOCAL_TIME_ZONE = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';

function planLabel({ planned_date, planning_slot }: CalendarPlanning) {
  return planned_date ? dateLabel(planned_date) + (planning_slot ? ` at ${slotMessage(planning_slot)}` : '') : 'No date yet';
}

export function Calendar({ session, port, snapshot, month, brand, onBrandChange, tools, navigate, paused, now = systemNow, weekStart = 'sun' }: CalendarProps) {
  const weekdays = weekStart === 'mon' ? [...WEEKDAYS_SUNDAY_FIRST.slice(1), WEEKDAYS_SUNDAY_FIRST[0]] : WEEKDAYS_SUNDAY_FIRST;
  const id = useId();
  /** The month grid is one Tab stop; this is the day that holds it, once a day number has had focus. */
  const [dayStop, setDayStop] = useState<string | null>(null);
  const monthTable = useRef<HTMLTableElement>(null);
  const focusMonth = useRef(false);
  const toast = useToast();
  const framed = useSocialFrame() !== null;
  const zone = LOCAL_TIME_ZONE;
  const [clock, setClock] = useState(now);
  const today = zonedSlotParts(clock.getTime(), zone).date;
  const saved = session.getState().view;
  const [view, setView] = useState<GridMode>(() => saved.calendarGrid === 'week' || saved.calendarGrid === 'day' ? saved.calendarGrid : 'month');
  const [agenda, setAgenda] = useState(saved.calendarAgenda === true);
  const [anchor, setAnchor] = useState(() => typeof saved.calendarDay === 'string' && saved.calendarDay.startsWith(`${month}-`)
    ? saved.calendarDay : today.startsWith(month) ? today : `${month}-01`);
  const [proposal, setProposal] = useState<CalendarPlanning | null>(null);
  const [reviewing, setReviewing] = useState(false);
  const [shortcuts, setShortcuts] = useState(false);
  const [selected, setSelected] = useState<Draft | null>(null);
  const [pickedDate, setPickedDate] = useState('');
  const [withTime, setWithTime] = useState(false);
  const [pickedTime, setPickedTime] = useState('09:00');
  const [duration, setDuration] = useState(30);
  const [dialogError, setDialogError] = useState('');
  const title = useRef<HTMLHeadingElement>(null);
  const focusTitle = useRef(false);
  const pendingMonth = useRef<string | null>(null);
  const moves = calendarMoves(session);
  const moving = Boolean(moves.pending);
  const inScope = (move: CalendarMove) => inWorkspace(move, port) && (brand === 'all' || brand === move.brand);
  const rejection = moves.rejected.find(({ move }) => inScope(move));
  const undoOffer = moves.undo && inScope(moves.undo) ? moves.undo : undefined;
  const undoDraft = undoOffer && snapshot.content.find((draft) => matchesMove(draft, undoOffer));
  const scope = useRef(0);
  const toastOffer = useRef<CalendarMove | undefined>(undefined);
  const uncertain = uncertainDrafts(session);
  const nativeDrag = useRef<Draft | null>(null);
  const drag = useRef<{ draft: Draft; x: number; y: number; active: boolean; pointerId: number } | null>(null);
  const [dragging, setDragging] = useState<string | null>(null);
  const [overKey, setOverKey] = useState<string | null>(null);
  const dragEndedAt = useRef(-Infinity);
  const dragLanding = useRef(false);
  const [landed, setLanded] = useState<Landed | null>(null);
  const body = useRef<HTMLDivElement>(null);
  const rememberedTray = useRef(240);
  const [trayWidth, setTrayWidth] = useState(() => {
    const value = session.getState().view.calendarTrayWidth;
    return typeof value === 'number' && Number.isFinite(value) && value >= 0 && value <= 420 ? value : 240;
  });
  const supported = snapshot.features.includes(FEATURE_HQ_EDITORIAL_TIMEBOX);
  const ready = session.getState().workspace.status === 'ready';
  const dropTarget = (target: Element | null) => {
    const key = dropKeyOf(target);
    return !supported && key?.startsWith('time:') ? null : key;
  };
  const plan = calendarPlan(snapshot.content, brand);
  const { active, monthDates, timed } = useMemo(() => {
    const active = snapshot.content.filter((draft) => !draft.archived && (brand === 'all' || draft.brand_id === brand));
    const monthDates = new Map<string, Draft[]>();
    const timed = new Map<string, CalendarGridEvent>();
    for (const draft of active) {
      const event = draftGridEvent(draft, zone);
      if (event) timed.set(draft.id, event);
      const day = event?.day ?? draft.planned_date;
      if (day) monthDates.set(day, [...(monthDates.get(day) ?? []), draft]);
    }
    for (const list of monthDates.values()) list.sort((a, b) => (timed.get(a.id)?.start ?? -1) - (timed.get(b.id)?.start ?? -1));
    return { active, monthDates, timed };
  }, [snapshot.content, brand, zone]);
  const brandName = (brandId: string) => snapshot.brands.find((item) => item.id === brandId)?.name ?? 'Unknown brand';
  function describeMove(move: CalendarMove) {
    const draft = snapshot.content.find((item) => item.id === move.id && item.brand_id === move.brand);
    const name = draft ? `“${draft.title}” · ${draft.channel}` : `Draft ${move.id}`;
    return `${name} · ${brandName(move.brand)} · v${move.version} · ${planLabel(move.from)} → ${planLabel(move.to)}`;
  }
  const inverseLabel = undoOffer && undoDraft && describeMove(undoOffer);
  const disabled = (draft: Draft) => Boolean(paused) || moving || uncertain.includes(draft.id)
    || Boolean(session.getState().editors[`change:${draft.id}`]);
  useLayoutEffect(() => {
    // A selection or gesture from the old workspace must never supply a draft to the new one.
    setSelected(null); setProposal(null);
    nativeDrag.current = null; drag.current = null; setDragging(null); setOverKey(null);
    return () => {
      // The shell can retain actionable toasts after departure. Only the session offer survives.
      scope.current++;
      toast.dismiss(MOVE_TOAST);
      toast.dismiss(REJECTION_TOAST);
    };
  }, [session, port, brand, toast]);
  useLayoutEffect(() => {
    if (toastOffer.current && (!undoDraft || toastOffer.current !== undoOffer)) toast.dismiss(MOVE_TOAST);
  }, [undoDraft, undoOffer, toast]);
  useEffect(() => { session.setView('calendarGrid', view); }, [view, session]);
  useEffect(() => { session.setView('calendarAgenda', agenda); }, [agenda, session]);
  useEffect(() => { session.setView('calendarDay', anchor); }, [anchor, session]);
  /** A neutral one-line notice (a cancelled drag, a stale grid). Outcomes use the move and problem toasts below. */
  const announce = (message: string) => { toast.show({ id: NOTICE_TOAST, tone: 'info', title: message }); };
  useEffect(() => { const timer = window.setInterval(() => setClock(now()), 60_000); return () => window.clearInterval(timer); }, [now]);
  useEffect(() => {
    if (pendingMonth.current === month) { pendingMonth.current = null; return; }
    setAnchor((current) => current.startsWith(month) ? current : today.startsWith(month) ? today : `${month}-01`);
  }, [month]);
  useEffect(() => {
    if (focusTitle.current) { title.current?.focus(); focusTitle.current = false; }
  }, [view, anchor, agenda]);
  useLayoutEffect(() => {
    if (!focusMonth.current || !monthTable.current) return;
    focusMonth.current = false;
    monthTable.current.querySelector<HTMLButtonElement>('[data-day][tabindex="0"]')?.focus();
  }, [agenda, view]);
  useLayoutEffect(() => { body.current?.style.setProperty('--cal-tray-width', `${trayWidth}px`); }, [trayWidth]);
  const resizeTray = (width: number) => {
    const next = width < 72 ? 0 : width;
    if (next > 0) rememberedTray.current = next;
    setTrayWidth(next); session.setView('calendarTrayWidth', next);
  };

  // The grid highlights a time column or all-day lane under a drag through an attribute: those elements belong to the shared grid.
  useEffect(() => {
    const root = body.current;
    if (!root || !overKey) return undefined;
    const target = overKey.startsWith('time:') ? root.querySelector(`[data-time-day="${overKey.slice(5)}"]`)
      : overKey.startsWith('allday:') ? root.querySelector(`[data-grid-all-day="${overKey.slice(7)}"]`) : null;
    target?.setAttribute('data-drop-active', '');
    return () => target?.removeAttribute('data-drop-active');
  }, [overKey]);

  // The shared grid knows nothing of channels: each timed entry takes its channel's colour bar from the draft it shows.
  useLayoutEffect(() => {
    for (const holder of body.current?.querySelectorAll<HTMLElement>('[data-event-id]') ?? []) {
      const channel = active.find((draft) => draft.id === holder.dataset.eventId)?.channel;
      if (channel) holder.dataset.channel = channel;
    }
  });

  // A moved draft settles into its new place with a spring and a colour wash that says where it landed.
  useLayoutEffect(() => {
    const root = body.current;
    if (!landed || !root) return undefined;
    const targets = [...root.querySelectorAll<HTMLElement>(`[data-chip-id="${landed.id}"], [data-event-id="${landed.id}"] .hq-calendar-time-event-body`)];
    for (const element of targets) {
      if (landed.drag) animateElement(element, [{ transform: 'translateY(-6px) scale(1.04)', boxShadow: 'var(--hq-shadow-drag)' }, { transform: 'none', boxShadow: 'none' }], { duration: 'slow', easing: 'spring' });
      element.classList.add('hq-flash');
    }
    const timer = window.setTimeout(() => { for (const element of targets) element.classList.remove('hq-flash'); }, 1300);
    return () => { window.clearTimeout(timer); for (const element of targets) element.classList.remove('hq-flash'); };
  }, [landed]);

  function move(draft: Draft, plannedDate: string, slot: PlanningSlot | null = draft.planning_slot ?? null) {
    if (disabled(draft)) return;
    void submitMove(calendarMove(port, draft, { planned_date: plannedDate, planning_slot: plannedDate ? slot : null }), false);
  }

  async function submitMove(change: CalendarMove, isUndo: boolean) {
    const origin = scope.current;
    const fromDrag = dragLanding.current;
    dragLanding.current = false;
    if (paused || !inScope(change)) return;
    if (session.getState().workspace.status !== 'ready') { announce('Wait for the Social workspace to refresh before moving a draft.'); return; }
    const result = await applyCalendarMove(session, port, change, isUndo);
    if (!result) return;
    if (result.kind === 'unknown') {
      toast.unknown(result.detail, { id: PROBLEM_TOAST,
        description: result.absent ? 'A workspace check found no change. You can try again.' : 'Review the stored date before making another move.',
        meta: 'Nothing was resent' });
      return;
    }
    if (origin !== scope.current) return;
    if (result.kind === 'rejected') {
      toast.error(`${isUndo ? 'Could not undo' : 'Not moved'}: ${result.rejection.detail}`, { id: REJECTION_TOAST });
      return;
    }
    const { draft, undo } = result;
    const { planned_date: plannedDate, planning_slot: slot } = change.to;
    if (rejection?.move.id === change.id) toast.dismiss(REJECTION_TOAST);
    const message = isUndo ? `Undone. “${draft.title}” is ${plannedDate ? `planned for ${dateLabel(plannedDate)}` : 'back in No date yet'}.`
      : plannedDate ? `Moved “${draft.title}” to ${dateLabel(plannedDate)}${slot ? ` at ${slotMessage(slot)}` : ''}.`
        : `Cleared the planned date of “${draft.title}”.`;
    setLanded({ id: draft.id, drag: fromDrag });
    toastOffer.current = undo;
    toast.show({
      id: MOVE_TOAST, tone: 'success', title: message, duration: SUCCESS_MS, meta: 'Planning change only · nothing posted',
      onDismiss: () => { toastOffer.current = undefined; },
      ...(undo ? { action: { label: 'Undo', onAction: () => {
        if (toastOffer.current === undo && origin === scope.current) void submitMove(undo, true);
      } } } : {}),
    });
  }

  function openDialog(draft: Draft) {
    setSelected(draft); setPickedDate(draft.planned_date || anchor); setWithTime(Boolean(draft.planning_slot));
    setPickedTime(draft.planning_slot?.start ?? '09:00'); setDuration(draft.planning_slot?.duration_minutes ?? 30); setDialogError('');
  }
  function saveDialog() {
    if (!selected) return;
    const slot = withTime ? { start: pickedTime, duration_minutes: duration, timezone: selected.planning_slot?.timezone ?? zone } : null;
    const checked = checkSlot(slot, pickedDate, snapshot.features);
    if (!checked.ok) { setDialogError(checked.error.message); return; }
    const target = selected; setSelected(null); void move(target, pickedDate, checked.value ?? null);
  }
  function gridChange(draft: Draft, day: string, minute: number, resize = false) {
    if (!supported || disabled(draft)) return;
    const change = gridPlanning(draft, day, minute, resize, zone);
    if (!change.ok) toast.error(errorText(change.error), { id: PROBLEM_TOAST });
    else void move(draft, change.value.planned_date, change.value.planning_slot);
  }
  /** A top-edge drag or key: the start moves and the end stays, as one versioned save like every other move. */
  function gridChangeStart(draft: Draft, day: string, minute: number) {
    if (!supported || disabled(draft)) return;
    const change = gridResizeStart(draft, day, minute, zone);
    if (!change.ok) toast.error(errorText(change.error), { id: PROBLEM_TOAST });
    else void move(draft, change.value.planned_date, change.value.planning_slot);
  }
  function moveMonth(draft: Draft, day: string) {
    const event = day && draft.planning_slot ? draftGridEvent(draft, zone) : null;
    if (event) gridChange(draft, day, event.start);
    else void move(draft, day);
  }
  const gridEvents = active.flatMap((draft) => {
    const event = timed.get(draft.id);
    return event ? [{ ...event, disabled: disabled(draft) || !supported }] : [];
  });
  function propose(day: string, minute?: number, durationMinutes = 30) {
    if (paused || moving) return;
    const slot = minute === undefined ? null : { start: slotClock(minute), duration_minutes: durationMinutes, timezone: zone };
    const checked = checkSlot(slot, day, snapshot.features);
    if (!checked.ok) { toast.error(errorText(checked.error), { id: PROBLEM_TOAST }); return; }
    setProposal({ planned_date: day, planning_slot: checked.value ?? null });
  }
  const overlapsProposal = Boolean(proposal?.planning_slot && calendarOverlaps(gridEvents, proposal.planned_date,
    slotStartMinute(proposal.planning_slot), slotStartMinute(proposal.planning_slot) + proposal.planning_slot.duration_minutes));
  const dialogSlot = selected && withTime && checkSlot({ start: pickedTime, duration_minutes: duration, timezone: selected.planning_slot?.timezone ?? zone }, pickedDate, snapshot.features);
  const dialogEvent = selected && dialogSlot && dialogSlot.ok && dialogSlot.value
    ? draftGridEvent({ ...selected, planned_date: pickedDate, planning_slot: dialogSlot.value }, zone) : null;
  const overlapsDialog = dialogEvent && (calendarOverlaps(gridEvents, dialogEvent.day, dialogEvent.start,
    dialogEvent.day === dialogEvent.endDay ? dialogEvent.end : 1440, dialogEvent.id)
    || (dialogEvent.endDay !== dialogEvent.day && calendarOverlaps(gridEvents, dialogEvent.endDay, 0, dialogEvent.end, dialogEvent.id)));
  const eventDraft = (event: CalendarGridEvent): Draft | undefined => snapshot.content.find((draft) => draft.id === event.id && draft.version === event.revision);

  function onPointerDown(event: ReactPointerEvent<HTMLButtonElement>, draft: Draft) {
    if (event.button !== 0 || drag.current || disabled(draft)) return;
    drag.current = { draft, x: event.clientX, y: event.clientY, active: false, pointerId: event.pointerId };
    try { event.currentTarget.setPointerCapture?.(event.pointerId); } catch { /* The pointer already ended. */ }
  }
  function onPointerMove(event: ReactPointerEvent<HTMLButtonElement>) {
    const state = drag.current;
    if (!state || state.pointerId !== event.pointerId) return;
    if (!state.active) {
      if (Math.hypot(event.clientX - state.x, event.clientY - state.y) < DRAG_THRESHOLD) return;
      state.active = true; setDragging(state.draft.id);
    }
    setOverKey(dropTarget(document.elementFromPoint?.(event.clientX, event.clientY) ?? null));
  }
  function onPointerUp(event: ReactPointerEvent<HTMLButtonElement>) {
    const state = drag.current;
    if (!state || state.pointerId !== event.pointerId) return;
    drag.current = null; setDragging(null); setOverKey(null);
    if (!state.active) return;
    event.preventDefault(); dragEndedAt.current = performance.now();
    const hit = document.elementFromPoint?.(event.clientX, event.clientY);
    if (!hit || !body.current?.contains(hit)) return;
    // The move reads the landing flag synchronously, so it is cleared again as soon as the call returns.
    dragLanding.current = true;
    try {
      const timed = hit?.closest<HTMLElement>('[data-time-day]');
      if (timed) {
        const rect = timed.getBoundingClientRect();
        gridChange(state.draft, timed.dataset.timeDay!, calendarGridSnap((event.clientY - rect.top) * 60 / CALENDAR_HOUR_HEIGHT)); return;
      }
      const allDay = hit?.closest<HTMLElement>('[data-grid-all-day]');
      if (allDay) { void move(state.draft, allDay.dataset.gridAllDay!, null); return; }
      const target = hit?.closest<HTMLElement>('[data-drop-date]');
      if (target) moveMonth(state.draft, target.dataset.dropDate ?? '');
    } finally { dragLanding.current = false; }
  }
  /** Native drags show the chip lifted: a copy with its shadow becomes the drag image while the original dims in place. */
  function liftImage(event: ReactDragEvent<HTMLButtonElement>) {
    const source = event.currentTarget;
    const rect = source.getBoundingClientRect();
    const wrapper = document.createElement('div');
    wrapper.className = 'cal-ghost';
    wrapper.setAttribute('aria-hidden', 'true');
    const copy = source.cloneNode(true) as HTMLElement;
    copy.classList.add('cal-chip--lifted');
    copy.removeAttribute('data-dragging');
    // The copy sits in its own chip container at the original width, so it keeps the layout it had in its cell.
    const frame = document.createElement('div');
    frame.className = 'cal-chip-item';
    frame.style.setProperty('width', `${rect.width}px`);
    // A compact chip (narrow calendar region) is lifted as the same single line.
    if (getComputedStyle(source).getPropertyValue('--cal-compact').trim() === '1') frame.style.setProperty('--cal-compact', '1');
    frame.append(copy);
    wrapper.append(frame);
    document.body.append(wrapper);
    try {
      event.dataTransfer.setDragImage(wrapper, event.clientX - rect.left + GHOST_PAD_X, event.clientY - rect.top + GHOST_PAD_Y);
    } catch {
      // A host without drag images keeps the browser's own drag preview.
    }
    window.setTimeout(() => wrapper.remove(), 0);
  }
  useEffect(() => {
    const cancel = (event: Event) => {
      if (!drag.current && !nativeDrag.current) return;
      if ('key' in event && event.key !== 'Escape') return;
      if (drag.current?.active) dragEndedAt.current = performance.now();
      nativeDrag.current = null; drag.current = null; setDragging(null); setOverKey(null);
    };
    window.addEventListener('keydown', cancel);
    window.addEventListener('blur', cancel);
    return () => { window.removeEventListener('keydown', cancel); window.removeEventListener('blur', cancel); };
  }, []);
  const chipHandlers = (draft: Draft): CalendarChipHandlers => ({
    // A completed pointer drag is followed by a click; suppress only that synthetic activation.
    onClick: () => { if (performance.now() - dragEndedAt.current >= 400) openDialog(draft); },
    onPointerDown: (event) => onPointerDown(event, draft),
    onPointerMove,
    onPointerUp,
    onPointerCancel: (event) => {
      if (drag.current?.pointerId === event.pointerId) { drag.current = null; setDragging(null); setOverKey(null); }
    },
    onDragStart: (event) => {
      if (disabled(draft)) { event.preventDefault(); return; }
      drag.current = null;
      nativeDrag.current = draft;
      event.dataTransfer.setData(DRAG_TYPE, draft.id);
      event.dataTransfer.effectAllowed = 'move';
      liftImage(event);
      setDragging(draft.id);
    },
    onDragEnd: () => { nativeDrag.current = null; setDragging(null); setOverKey(null); },
  });
  const pausedNote = paused && framed ? 'Moves are paused while the Social service is unreachable.' : undefined;
  const chip = (draft: Draft) => <CalendarChip key={draft.id} draft={draft} brandName={brandName(draft.brand_id)} event={timed.get(draft.id)}
    disabled={disabled(draft)} dragging={dragging === draft.id} unknown={uncertain.includes(draft.id)} handlers={chipHandlers(draft)}
    {...(pausedNote ? { paused: { id: `${id}-paused`, text: pausedNote } } : {})} />;
  const acceptDrop = (event: ReactDragEvent) => {
    if (nativeDrag.current && event.dataTransfer?.types.includes(DRAG_TYPE) && dropTarget(event.currentTarget)) event.preventDefault();
  };
  const drop = (event: ReactDragEvent, day: string, minute?: number) => {
    event.preventDefault();
    setOverKey(null); setDragging(null);
    const draft = nativeDrag.current;
    nativeDrag.current = null;
    if (!draft || draft.id !== event.dataTransfer?.getData(DRAG_TYPE) || !active.some((item) => item.id === draft.id)) return;
    dragLanding.current = true;
    try {
      if (minute !== undefined) gridChange(draft, day, minute);
      else if (monthly) moveMonth(draft, day);
      else void move(draft, day, null);
    } finally { dragLanding.current = false; }
  };
  function goTo(day: string) {
    setAnchor(day);
    if (day.slice(0, 7) !== month) {
      pendingMonth.current = day.slice(0, 7);
      navigate(contentDestination({ page: 'calendar', month: day.slice(0, 7) }));
    }
  }
  function selectView(next: 'month' | 'week' | 'day') {
    if (view === 'month' && next !== 'month') goTo(anchor.startsWith(month) ? anchor : today.startsWith(month) ? today : `${month}-01`);
    else if (next === 'month') goTo(anchor);
    setView(next);
  }
  function openDay(day: string, next: 'week' | 'day') {
    focusTitle.current = true; goTo(day); setAgenda(false); setView(next);
  }
  /** Agenda remembers the last grid. A single press returns there before cycling resumes. */
  function selectMode(next: (typeof VIEWS)[number]['id']) {
    if (next === 'agenda') { setAgenda(true); return; }
    setAgenda(false);
    selectView(next);
  }
  function rangeNavigate(delta: number) {
    if (monthly) navigate(contentDestination({ page: 'calendar', month: shiftMonth(month, delta) }));
    else goTo(shiftCalendarDay(anchor, delta * (view === 'week' ? 7 : 1)));
  }
  const monthly = view === 'month' || agenda;
  const next = agenda ? view : nextGrid[view];
  // Switching view or stepping the date slides the content in from the direction of travel (transform and opacity only,
  // none under reduced motion). The order is the order of the view control; within a view the dates decide.
  const mainRef = useRef<HTMLDivElement>(null);
  const travelled = useRef<{ mode: string; at: number } | null>(null);
  const mode = agenda ? 'agenda' : view;
  const at = calendarPosition(monthly, month, anchor);
  useLayoutEffect(() => {
    const before = travelled.current;
    travelled.current = { mode, at };
    if (!before) return;
    const order = VIEWS.map((item) => item.id as string);
    const direction = before.mode === mode ? at - before.at : order.indexOf(mode) - order.indexOf(before.mode);
    if (direction !== 0) slideIn(mainRef.current, direction);
  }, [mode, at]);
  const days = calendarRange(anchor, view === 'day' ? 'day' : 'week', weekStart);
  const weeks = monthGrid(month, today, weekStart);
  const gridDays = weeks.flat().map((day) => day.date);
  const stop = dayStop && gridDays.includes(dayStop) ? dayStop : gridDays.includes(today) ? today : `${month}-01`;
  // Agenda lists the month in view, as Work's does, so its empty state can never contradict the tray beside it.
  const first = monthly ? `${month}-01` : days[0]!;
  const last = monthly ? `${month}-31` : days[days.length - 1]!;
  const inRange = (day: string) => first <= day && day <= last;
  const rangeDrafts = [...monthDates].filter(([day]) => inRange(day)).sort(([a], [b]) => a.localeCompare(b));
  const nearest = nearestPlanned(monthDates.keys(), first, last);
  const rangeWord = monthly ? 'this month' : view === 'week' ? 'this week' : 'on this day';
  const planned = rangeDrafts.reduce((count, [, drafts]) => count + drafts.length, 0);
  const nudge = nearest && (
    <Button className="cal-next" size="sm" variant="ghost" onClick={() => {
      focusTitle.current = true;
      goTo(nearest.date);
    }}>
      {nearest.direction === 'after'
        ? <>Next planned: {shortDateLabel(nearest.date, first)}<SocialIcon name="arrow-right" /></>
        : <><SocialIcon name="chevron-left" />Last planned: {shortDateLabel(nearest.date, first)}</>}
    </Button>
  );
  const newDraft = () => navigate(contentDestination({ page: 'library', draftId: 'new' }));
  return <section className="cal" data-view={mode} aria-labelledby={`${id}-heading`} onKeyDown={(event) => {
    const target = event.target;
    if (event.defaultPrevented || event.repeat || event.altKey || event.shiftKey || drag.current || nativeDrag.current
      || !(target instanceof HTMLElement) || !event.currentTarget.contains(target) || target.isContentEditable
      || target.closest('input, textarea, select, [role="dialog"], [role="menu"], .sx-sync-panel')) return;
    if (event.metaKey || event.ctrlKey) {
      if (event.key.toLowerCase() === 'z' && undoOffer && undoDraft && ready && !disabled(undoDraft)) {
        event.preventDefault(); void submitMove(undoOffer, true);
      }
      return;
    }
    switch (event.key.toLowerCase()) {
      case 'pageup': rangeNavigate(-1); break;
      case 'pagedown': rangeNavigate(1); break;
      case 't': goTo(today); break;
      case 'a': selectMode('agenda'); break;
      case 'm': selectMode('month'); break;
      case 'w': selectMode('week'); break;
      case 'd': selectMode('day'); break;
      case 'v': selectMode(next); break;
      default: return;
    }
    event.preventDefault();
  }}>
    <header className="cal-bar">
      <h2 ref={title} tabIndex={-1} id={`${id}-heading`} aria-live="polite">{monthly ? monthLabel(month) : view === 'day' ? dateLabel(anchor) : `${dateLabel(days[0]!)} – ${dateLabel(days[6]!)}`}</h2>
      <div className="cal-nav">
        <Button size="sm" variant="ghost" onClick={() => rangeNavigate(-1)} aria-keyshortcuts="PageUp" title="Previous (Page Up)" aria-label={`Previous ${monthly ? 'month' : view}`}><SocialIcon name="chevron-left" /></Button>
        <Button size="sm" variant="ghost" onClick={() => goTo(today)} aria-keyshortcuts="T" title="Go to today (T)">Today</Button>
        <Button size="sm" variant="ghost" onClick={() => rangeNavigate(1)} aria-keyshortcuts="PageDown" title="Next (Page Down)" aria-label={`Next ${monthly ? 'month' : view}`}><SocialIcon name="chevron-right" /></Button>
      </div>
      <div className="cal-bar-end">
        <div className="hq-calendar-views" role="group" aria-label="Calendar view">
          <Button size="sm" variant="ghost" aria-pressed={agenda} aria-keyshortcuts="A"
            title="Agenda (A)" onClick={() => selectMode('agenda')}>Agenda</Button>
          <Button size="sm" variant="ghost" aria-pressed={!agenda} aria-keyshortcuts="V M W D"
            title={`Show ${gridLabel[next]} (V) · Month (M), Week (W), Day (D)`}
            onClick={() => selectMode(next)}>{gridLabel[view]}<SocialIcon name="cycle" /></Button>
        </div>
        <Button variant="primary" onClick={newDraft}><SocialIcon name="plus" />New draft</Button>
        <Menu className="cal-options" align="end" variant="ghost" size="sm"
          trigger={<SocialIcon name="more" />} triggerLabel="Calendar options" items={[
            { id: 'library', label: 'Open Library', onSelect: () => navigate('library') },
            ...(tools ? [{ id: 'brands', label: 'Manage brands', onSelect: tools.manageBrands }] : []),
            { id: 'keys', label: 'Calendar shortcuts', onSelect: () => setShortcuts(true) },
          ]} />
      </div>
    </header>
    <div className="cal-status">
      {tools ? tools.picker : <label className="cal-brand"><span>Brand</span><select value={brand} onChange={(event) => onBrandChange(event.target.value)}>
        <option value="all">All brands</option>{snapshot.brands.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
      </select></label>}
      <div className="cal-summary">
        {planned > 0 ? <span>{planned} {planned === 1 ? 'draft' : 'drafts'} planned</span>
          : !agenda && <><span>Nothing planned {rangeWord}.</span>{nudge}</>}
        <p className="cal-note" role="note" title={CALENDAR_NOTE}>
          <span className="hq-sr-only">{CALENDAR_NOTE}</span><span aria-hidden="true">No posting</span>
        </p>
      </div>
      <span className="cal-undo-slot">
        {moving ? <StatusIndicator tone="info" busy label="Saving" live={false} />
          : undoOffer && undoDraft && <>
            <span id={`${id}-inverse`} className="cal-inverse" title={inverseLabel}>{inverseLabel}</span>
            <Button size="sm" variant="ghost" disabled={!ready || disabled(undoDraft)} onClick={() => void submitMove(undoOffer, true)}
              aria-label="Undo last calendar change" aria-describedby={`${id}-inverse`} aria-keyshortcuts="Control+Z Meta+Z"
              title={`Undo (Ctrl/⌘+Z) · ${inverseLabel}`}><SocialIcon name="undo" />Undo</Button>
          </>}
      </span>
      {tools && <SyncPill onSettings={tools.openSettings} />}
    </div>
    {tools && <FrameNotice />}
    {rejection && <InlineNotice tone="danger" variant="bar" live="off" title={rejection.isUndo ? 'Undo failed' : 'Move failed'}
      dismissLabel="Dismiss failed calendar change" onDismiss={() => { dismissRejection(session, rejection); toast.dismiss(REJECTION_TOAST); }}>
      {describeMove(rejection.move)}. {rejection.detail}
    </InlineNotice>}
    {shortcuts && <Dialog open title="Calendar shortcuts" onClose={() => setShortcuts(false)}
      description="Drag a draft to a date or choose it to edit the plan. Nothing posts from Calendar."
      actions={<Button onClick={() => setShortcuts(false)}>Close</Button>}>
      <dl className="cal-keys">
        <dt>Page Up / Down</dt><dd>Previous or next range</dd>
        <dt>T</dt><dd>Go to today</dd>
        <dt>A · M · W · D</dt><dd>Agenda, Month, Week or Day</dd>
        <dt>V</dt><dd>Return to the grid or cycle views</dd>
        <dt>Arrow keys</dt><dd>Choose a date in Month</dd>
        <dt>Enter</dt><dd>Open the week, day or draft</dd>
        <dt>Shift + Enter</dt><dd>Plan a draft on the focused date</dd>
        {supported && <><dt>Alt + arrows</dt><dd>Move a timed draft</dd>
          <dt>Alt + Shift + ↑ / ↓</dt><dd>Resize the end time</dd></>}
        <dt>⌘ / Ctrl + Z</dt><dd>Undo the last move</dd>
      </dl>
    </Dialog>}
    {!supported && !monthly && <InlineNotice tone="info" variant="bar" live="off" title="Time grid is read-only">{SLOT_MESSAGES.unsupported}. Date-only planning remains available.</InlineNotice>}
    {/* Inside the frame its own bar already says changes are paused; the chips say why in their description. */}
    {paused && !framed && <InlineNotice tone="warning" variant="bar" live="off" title="Moves are paused">{paused}</InlineNotice>}
    {pausedNote && <p id={`${id}-paused`} className="hq-sr-only">{pausedNote}</p>}
    <p id={`${id}-days`} className="hq-sr-only">Arrow keys move between days. Enter opens that day's week. Shift+Enter plans a draft.</p>
    {uncertain.length > 0 && <InlineNotice tone="unknown" variant="bar" title="Some moves are paused"
      actions={ready ? [{ label: 'Review dates', onAction: () => setReviewing(true) }] : []}>
      Moves for drafts with an unresolved save are paused. {ready ? 'Review the stored dates before moving them again.' : 'Refresh the workspace to review their dates.'}
    </InlineNotice>}
    {reviewing && <Dialog open title="Review stored dates" onClose={() => setReviewing(false)}
      description="The last save could not be confirmed. Resuming allows future edits and sends nothing."
      actions={<><Button onClick={() => setReviewing(false)}>Keep paused</Button>
        <Button variant="primary" disabled={!ready} onClick={() => {
          session.setView('calendarUncertain', []); setReviewing(false); toast.dismiss(PROBLEM_TOAST);
        }}>Resume moves</Button></>}>
      <ul>{uncertain.map((draftId) => {
        const draft = snapshot.content.find((d) => d.id === draftId);
        return <li key={draftId}>{draft ? <>{draft.title} · {draft.planned_date ? dateLabel(draft.planned_date) : 'No date yet'}
          {draft.planning_slot && ` · ${slotMessage(draft.planning_slot)}`} · v{draft.version}</> : 'Draft no longer in this workspace'}</li>;
      })}</ul>
    </Dialog>}
    {proposal && <PlanDraftDialog proposal={proposal} drafts={plan.undated} session={session} snapshot={snapshot} brand={brand}
      conflict={overlapsProposal} disabled={disabled} paused={Boolean(paused) || !ready}
      onClose={() => setProposal(null)} navigate={navigate}
      onMove={(draft) => void move(draft, proposal.planned_date, proposal.planning_slot)} />}
    <div className="cal-body" ref={body} data-tray-collapsed={trayWidth === 0 || undefined}
      onDragOver={(event) => { if (nativeDrag.current && event.dataTransfer?.types.includes(DRAG_TYPE)) setOverKey(dropTarget(event.target as Element)); }}
      onDragLeave={(event) => { if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setOverKey(null); }}>
      <div className="cal-main" ref={mainRef}>
        {agenda ? <section className="cal-agenda" aria-label="Planned drafts agenda">
          {rangeDrafts.map(([day, drafts]) => <section key={day} className="cal-agenda-day" data-drop-date={day}
            data-drop-active={overKey === `date:${day}` || undefined} onDragOver={acceptDrop} onDrop={(event) => drop(event, day)}>
            <h3><button className="cal-agenda-date" type="button" title="Double-click or press Enter to open Day"
              onDoubleClick={() => openDay(day, 'day')} onClick={(event) => { if (event.detail === 0) openDay(day, 'day'); }}>{dateLabel(day)}</button>{day === today && <span className="cal-today-tag">Today</span>}</h3><ul className="cal-chips">{drafts.map(chip)}</ul>
          </section>)}
          {rangeDrafts.length === 0 && <EmptyState icon="calendar" title={`Nothing planned in ${monthLabel(month)}.`}
            action={<>
              <Button onClick={() => { focusMonth.current = true; selectMode('month'); }}>Choose a date</Button>
              {nudge}
            </>}>
            {paused ? 'Moves are paused while the workspace is offline.'
              : plan.undated.length ? 'Pick a day in Month or select an undated draft to plan it.'
                : active.length ? 'Choose a day to start a draft.' : 'Start a draft or choose another brand.'}
          </EmptyState>}
        </section> : view === 'month' ? <table ref={monthTable} className="cal-month" aria-label={`Planned drafts, ${monthLabel(month)}`} aria-describedby={`${id}-days`}>
          <thead><tr>{weekdays.map((day) => <th key={day} scope="col">{day}</th>)}</tr></thead>
          <tbody data-weeks={weeks.length}>{weeks.map((week) => <tr key={week[0]!.date}>{week.map((day) => {
            const items = monthDates.get(day.date) ?? [];
            const onlyEvent = items.length === 1 ? timed.get(items[0]!.id) : undefined;
            return <td key={day.date} className="cal-cell" data-drop-date={day.date} data-outside={!day.inMonth || undefined} aria-current={day.isToday ? 'date' : undefined}
              data-drop-active={overKey === `date:${day.date}` || undefined} onDragOver={acceptDrop} onDrop={(event) => drop(event, day.date)}>
              <div className="cal-day-head" title="Double-click to open this week" onDoubleClick={() => openDay(day.date, 'week')}>
                <button type="button" className="cal-day-number" aria-label={`Open week of ${dateLabel(day.date)}`} data-day={day.date}
                  tabIndex={day.date === stop ? 0 : -1} onFocus={() => setDayStop(day.date)}
                  onClick={(event) => { if (event.detail === 0) openDay(day.date, 'week'); }}
                  onKeyDown={(event) => {
                    if (event.shiftKey && event.key === 'Enter') { event.preventDefault(); propose(day.date); return; }
                    if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); openDay(day.date, 'week'); return; }
                    const target = dayKeyTarget(event.key, day.date, week[0]!.date, week[week.length - 1]!.date);
                    if (!target) return;
                    event.preventDefault();
                    monthTable.current?.querySelector<HTMLButtonElement>(`button[data-day="${target}"]`)?.focus();
                  }}>{Number(day.date.slice(8))}{day.isToday && <span className="hq-sr-only"> (today)</span>}</button>
                {onlyEvent && <span className="cal-day-time" aria-hidden="true">{clockLabel(onlyEvent.start)}</span>}
                {!onlyEvent && !day.inMonth && (day.date === gridDays[0] || day.date.endsWith('-01')) &&
                  <span className="cal-boundary" aria-hidden="true">{monthLabel(day.date.slice(0, 7)).slice(0, 3)}</span>}
                {!paused && <button type="button" className="cal-day-add" tabIndex={-1} aria-label={`Plan a draft on ${dateLabel(day.date)}`}
                  title="Plan a draft (Shift+Enter)" aria-keyshortcuts="Shift+Enter" disabled={moving} onDoubleClick={(event) => event.stopPropagation()}
                  onClick={() => propose(day.date)}>+</button>}
              </div>
              {items.length > 0 && <ul className="cal-chips" aria-label={dateLabel(day.date)}>{items.map(chip)}</ul>}
            </td>;
          })}</tr>)}</tbody>
        </table> : <TimeGrid days={days} onOpenDay={view === 'week' ? (day) => openDay(day, 'day') : undefined} events={gridEvents} zone={zone} now={clock}
          zoneLabel={`Your computer's time zone: ${zone}`} initialMinute={calendarInitialMinute(gridEvents, days, clock, zone)}
          {...(supported && !paused && !moving ? { onCreate: propose } : {})}
          onChange={(event, day, minute, resize) => { const draft = eventDraft(event); if (draft) gridChange(draft, day, minute, resize); }}
          onResizeStart={(event, day, minute) => { const draft = eventDraft(event); if (draft) gridChangeStart(draft, day, minute); }}
          onAllDay={(event, day) => { const draft = eventDraft(event); if (draft) void move(draft, day, null); }}
          onRemove={(event) => { const draft = eventDraft(event); if (draft) void move(draft, '', null); }}
          onOpen={(event) => { const draft = eventDraft(event); if (draft) openDialog(draft); }} onAnnounce={announce}
          renderAllDay={(day) => <ul className="cal-chips">{(plan.byDate.get(day) ?? []).filter((draft) => !draft.planning_slot).map(chip)}</ul>}
          acceptDrop={acceptDrop} onDrop={drop} />}
      </div>
      <Splitter label="Undated drafts tray width" side="end" value={trayWidth} min={0} max={420} onResize={resizeTray} onToggle={() => resizeTray(trayWidth ? 0 : rememberedTray.current)} />
      <aside className="cal-tray" data-drop-date="" data-calendar-remove="" data-drop-active={overKey === 'tray' || undefined}
        aria-labelledby={`${id}-tray`} aria-describedby={trayWidth ? `${id}-hint` : undefined} onDragOver={acceptDrop} onDrop={(event) => drop(event, '')}>
        <div className="cal-tray-head">
          <h3 id={`${id}-tray`}>No date yet</h3>
          {plan.undated.length > 0 && <span className="cal-count" aria-hidden="true">{plan.undated.length}</span>}
          <Button size="sm" variant="ghost" className="cal-tray-toggle" aria-expanded={trayWidth > 0} aria-label={trayWidth ? 'Collapse undated drafts' : 'Show undated drafts'}
            title={trayWidth ? 'Collapse undated drafts' : 'Show undated drafts'} onClick={() => resizeTray(trayWidth ? 0 : rememberedTray.current)}>
            <SocialIcon name={trayWidth ? 'chevron-right' : 'chevron-left'} />
          </Button>
        </div>
        {trayWidth > 0 && <>
          <p className="cal-tray-hint" id={`${id}-hint`}>{paused ? 'Moves are paused while offline.'
            : 'Select or drag a draft to plan it. Drop here to clear a date.'}</p>
          {plan.undated.length
            ? <ul className="cal-chips">{plan.undated.map(chip)}</ul>
            : active.length ? <EmptyState icon="check" title="Everything is planned" />
              : <EmptyState icon="calendar" title="No active drafts">Choose another brand or start a draft.</EmptyState>}
        </>}
      </aside>
    </div>
    <Dialog open={selected !== null} onClose={() => setSelected(null)} title={selected ? `“${selected.title}”` : ''}
      description={selected ? `${brandName(selected.brand_id)} · ${selected.channel} · ${selected.planned_date ? `Planned ${dateLabel(selected.planned_date)}` : 'No date yet'}` : undefined}
      actions={selected && <>
        <Button variant="ghost" onClick={() => setSelected(null)}>Cancel</Button>
        <Button variant="ghost" onClick={() => { const target = selected; setSelected(null); navigate(contentDestination({ page: 'library', draftId: target.id })); }}>Open draft</Button>
        {selected.planned_date && <Button variant="secondary" disabled={disabled(selected)} onClick={() => { const target = selected; setSelected(null); void move(target, '', null); }}>Clear date</Button>}
        <Button variant="primary" disabled={disabled(selected) || !pickedDate || (pickedDate === selected.planned_date && withTime === Boolean(selected.planning_slot) && (!withTime || (pickedTime === selected.planning_slot?.start && duration === selected.planning_slot?.duration_minutes)))} onClick={saveDialog}>{withTime ? 'Save planning time' : 'Move to date'}</Button>
      </>}>
      <div className="cal-field"><label htmlFor={`${id}-date`}>Planned date</label><input id={`${id}-date`} type="date" value={pickedDate} onChange={(event) => setPickedDate(event.target.value)}
        aria-describedby={`${id}-date-hint${dialogError ? ` ${id}-slot-error` : ''}`} aria-invalid={dialogError ? true : undefined} />
        <small id={`${id}-date-hint`} className="hq-meta">{supported ? 'This changes the plan only. Nothing posts from Calendar.' : `${SLOT_MESSAGES.unsupported}. Choose a date without a time.`}</small></div>
      <label className="cal-check"><input type="checkbox" checked={withTime} disabled={!supported} onChange={(event) => setWithTime(event.target.checked)} />Set time</label>
      {withTime && <>
        <label className="cal-field">Start time<input type="time" step={900} value={pickedTime} onChange={(event) => { setPickedTime(event.target.value); if (!selected?.planning_slot) setDuration(event.target.value === '23:45' ? 15 : 30); }} {...fieldErrorProps(`${id}-slot-error`, dialogError)} /></label>
        <label className="cal-field">Duration (minutes)<input type="number" min={15} max={1440} step={15} value={duration} onChange={(event) => setDuration(Number(event.target.value))} {...fieldErrorProps(`${id}-slot-error`, dialogError)} /></label>
        <p className="hq-meta">{dialogSlot && dialogSlot.ok && dialogSlot.value
          ? slotMessage(dialogSlot.value) : selected?.planning_slot?.timezone ?? zone}</p>
        {overlapsDialog && <p className="cal-overlap" role="status">Overlaps another planned draft.</p>}
      </>}
      <FieldError id={`${id}-slot-error`} announce>{dialogError}</FieldError>
    </Dialog>
  </section>;
}

/** Where an arrow, Home or End key moves from `day` in the month grid; null for any other key. */
function dayKeyTarget(key: string, day: string, weekStart: string, weekEnd: string): string | null {
  switch (key) {
    case 'ArrowLeft': return shiftCalendarDay(day, -1);
    case 'ArrowRight': return shiftCalendarDay(day, 1);
    case 'ArrowUp': return shiftCalendarDay(day, -7);
    case 'ArrowDown': return shiftCalendarDay(day, 7);
    case 'Home': return weekStart;
    case 'End': return weekEnd;
    default: return null;
  }
}
