import { useEffect, useLayoutEffect, useRef, useState, type RefObject, type DragEvent, type KeyboardEvent, type MouseEvent, type PointerEvent, type ReactNode } from 'react';
import { animateElement } from '../motion/motion';
import { calendarAddDays, calendarClock, calendarDayNumber, calendarGridSnap, calendarOverlaps, calendarZonedParts, CALENDAR_HOUR_HEIGHT, CALENDAR_SNAP_MINUTES, layoutCalendarEvents, type CalendarGridEvent, type CalendarGridPosition } from './geometry';
import './calendar.css';
export type { CalendarGridEvent } from './geometry';

function useCssVars(ref: RefObject<HTMLElement | null>, vars: Readonly<Record<string, string>>) {
  const signature = JSON.stringify(vars);
  useLayoutEffect(() => { if (ref.current) for (const [key, value] of Object.entries(vars)) ref.current.style.setProperty(key, value); }, [ref, signature]);
}

/** What a pointer gesture changes: the whole event, one of its edges, or a new block on empty time. */
type Edge = 'move' | 'end' | 'start' | 'create';
type Preview = { eventId: string | null; day: string; start: number; end: number; edge: Edge; conflict: boolean };
type Gesture = {
  edge: Edge; pointerId: number; x: number; y: number; scroll: number; event: CalendarGridEvent | null; holder: HTMLElement | null;
  /** Minutes between the event's top and the pointer when a move began; for a new block, its anchor minute. */
  offset: number; anchorDay: string; moved: boolean; preview: Preview | null; lane: 'time' | 'all-day' | 'remove' | null; last: { x: number; y: number };
};
/** An event the user dropped, kept at its snapped landing until the parent's data catches up. */
type Held = { id: string; holder: HTMLElement; signature: string; transform: string; timer: number };

const AUTO_SCROLL_EDGE = 56;
const AUTO_SCROLL_MAX = 18;
const HOLD_MS = 900;
export const CALENDAR_DEFAULT_BLOCK_MINUTES = 30;
const signatureOf = (event: CalendarGridEvent | undefined) => event ? `${event.day}|${event.start}|${event.endDay}|${event.end}|${event.revision}` : '';
const dayFormats = {
  short: new Intl.DateTimeFormat('en-US', { timeZone: 'UTC', weekday: 'short', month: 'short', day: 'numeric' }),
  long: new Intl.DateTimeFormat('en-US', { timeZone: 'UTC', weekday: 'long', month: 'short', day: 'numeric' }),
};
const dayLabel = (day: string, style: 'short' | 'long') => dayFormats[style].format(new Date(`${day}T12:00:00Z`));

export interface TimeGridProps {
  days: readonly string[];
  events: readonly CalendarGridEvent[];
  zone: string;
  now: Date;
  /** One call per committed move or bottom-edge resize. For a resize, `minute` is the new end on `day`. */
  onChange: (event: CalendarGridEvent, day: string, minute: number, resize: boolean) => void;
  /** Top-edge resize. `minute` is the new start on `day`; the end stays where it was. Omit it to hide the top handle. */
  onResizeStart?: (event: CalendarGridEvent, day: string, minute: number) => void;
  /** Dragging on empty time (or a double-click, which asks for a 30-minute block) proposes a new block. Nothing is saved by the grid. */
  onCreate?: (day: string, start: number, durationMinutes: number) => void;
  onAllDay?: (event: CalendarGridEvent, day: string) => void;
  onRemove?: (event: CalendarGridEvent) => void;
  onOpen?: (event: CalendarGridEvent) => void;
  onOpenDay?: (day: string) => void;
  onAnnounce: (message: string) => void;
  renderAllDay?: (day: string) => ReactNode;
  onDrop?: (event: DragEvent, day: string, minute?: number) => void;
  acceptDrop?: (event: DragEvent) => void;
  /** Replaces "Times in {zone}" with a label that says whose zone it is, for example "Your computer's time zone: Europe/Berlin". */
  zoneLabel?: string;
  /** The minute shown at the top when the grid opens. Defaults to 7 a.m.; see `calendarInitialMinute`. */
  initialMinute?: number;
}

export function TimeGrid({ days, events, zone, now: clock, onChange, onResizeStart, onCreate, onAllDay, onRemove, onOpen, onOpenDay, onAnnounce, renderAllDay, onDrop, acceptDrop, zoneLabel, initialMinute = 420 }: TimeGridProps) {
  const root = useRef<HTMLDivElement>(null);
  const body = useRef<HTMLDivElement>(null);
  const hours = useRef<HTMLDivElement>(null);
  const gesture = useRef<Gesture | null>(null);
  const held = useRef<Held | null>(null);
  const suppressClick = useRef(false);
  const keyboardFocus = useRef<{ id: string; selector: string } | null>(null);
  const [preview, setPreview] = useState<Preview | null>(null);
  const [carrying, setCarrying] = useState<string | null>(null);
  const [cursor, setCursor] = useState<{ day: string; start: number } | null>(null);
  const defaultStart = Math.min(1440 - CALENDAR_DEFAULT_BLOCK_MINUTES, Math.max(0, calendarGridSnap(initialMinute + 120)));
  const range = days.join(',');
  useLayoutEffect(() => {
    // Position a newly opened range once. Polling or editing an event must not move the viewport.
    if (hours.current) hours.current.scrollTop = initialMinute * CALENDAR_HOUR_HEIGHT / 60;
    keyboardFocus.current = null;
    suppressClick.current = false;
    setCursor(null);
    const active = gesture.current;
    if (active) {
      active.holder?.removeAttribute('data-dragging');
      active.holder?.style.removeProperty('transform');
      gesture.current = null;
      setPreview(null); setCarrying(null);
    }
  }, [range, zone]);

  useCssVars(root, { '--hq-calendar-grid-days': String(days.length) });
  const now = calendarZonedParts(clock, zone);
  useLayoutEffect(() => {
    const pending = keyboardFocus.current;
    if (!pending) return;
    const holder = [...(root.current?.querySelectorAll<HTMLElement>('[data-event-id]') ?? [])]
      .find((element) => element.dataset.eventId === pending.id && element.querySelector(pending.selector));
    const button = holder?.querySelector<HTMLButtonElement>(pending.selector);
    if (!button?.disabled) {
      if (document.activeElement === document.body) button?.focus();
      keyboardFocus.current = null;
    }
  }, [events, days]);
  useLayoutEffect(() => {
    if (cursor) root.current?.querySelector<HTMLElement>('.hq-calendar-time-keyboard')?.scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
  }, [cursor]);

  // A dropped event stays at its snapped landing until the parent's events change (a projected or saved write), then its
  // transform clears with no jump; if they never change (a refused or failed write) it flies back to where it began.
  const release = (flyBack: boolean) => {
    const current = held.current;
    if (!current) return;
    held.current = null;
    window.clearTimeout(current.timer);
    if (flyBack) animateElement(current.holder, [{ transform: current.transform }, { transform: 'none' }], { duration: 'base', easing: 'standard' });
    current.holder.style.removeProperty('transform');
  };
  useLayoutEffect(() => {
    const current = held.current;
    if (current && signatureOf(events.find((event) => event.id === current.id)) !== current.signature) release(false);
  }, [events]);
  useEffect(() => () => release(false), []);

  useEffect(() => {
    let frame = 0;
    const stopScroll = () => { if (frame) cancelAnimationFrame(frame); frame = 0; };
    const finish = (flyBack: boolean) => {
      const active = gesture.current;
      gesture.current = null; stopScroll(); setPreview(null); setCarrying(null);
      if (active?.holder) {
        active.holder.removeAttribute('data-dragging');
        if (flyBack && active.moved) animateElement(active.holder, [{ transform: active.holder.style.transform || 'none' }, { transform: 'none' }], { duration: 'base', easing: 'standard' });
        active.holder.style.removeProperty('transform');
      }
    };
    const cancel = (event?: Event) => {
      if (!gesture.current || (event && 'pointerId' in event && event.pointerId !== gesture.current.pointerId)) return;
      finish(true);
    };
    /** Reads the pointer, moves the carried event under it and finds the snapped landing. Called on every move and scroll step. */
    const track = (active: Gesture, clientX: number, clientY: number) => {
      const rect = body.current?.getBoundingClientRect();
      if (!rect || rect.width <= 0) { active.lane = null; active.preview = null; setPreview(null); return; }
      active.last = { x: clientX, y: clientY };
      if (active.edge === 'move' && active.holder) {
        const dy = clientY - active.y + ((hours.current?.scrollTop ?? 0) - active.scroll);
        active.holder.style.setProperty('transform', `translate3d(${clientX - active.x}px, ${dy}px, 0)`);
      }
      const hit = document.elementFromPoint?.(clientX, clientY);
      const allDay = hit?.closest<HTMLElement>('[data-grid-all-day]');
      const tray = hit?.closest('[data-calendar-remove]');
      if (active.edge === 'move' && tray && onRemove) { active.lane = 'remove'; active.preview = null; setPreview(null); return; }
      if (active.edge === 'move' && allDay && onAllDay) {
        active.lane = 'all-day'; active.preview = { eventId: active.event!.id, day: allDay.dataset.gridAllDay!, start: 0, end: 0, edge: 'move', conflict: false };
        setPreview(null); return;
      }
      const viewport = hours.current?.getBoundingClientRect();
      if (clientX < rect.left || clientX >= rect.right || clientY < rect.top || clientY > rect.bottom
        || (viewport && viewport.height > 0 && (clientY < viewport.top || clientY > viewport.bottom))) {
        active.lane = null; active.preview = null; setPreview(null); return;
      }
      const day = active.edge === 'move'
        ? days[Math.min(days.length - 1, Math.floor((clientX - rect.left) / (rect.width / days.length)))]! : active.anchorDay;
      const raw = Math.max(0, Math.min(1440, (clientY - rect.top) * 60 / CALENDAR_HOUR_HEIGHT));
      const interval = active.event;
      let next: Omit<Preview, 'conflict'>;
      if (active.edge === 'create') {
        // The pressed 15-minute slot is always part of the block; the other edge follows the pointer to the nearest 15.
        const from = active.offset;
        const near = calendarGridSnap(raw);
        next = { eventId: null, day: active.anchorDay, start: Math.min(near, from), end: Math.min(1440, near > from ? Math.max(near, from + CALENDAR_SNAP_MINUTES) : from + CALENDAR_SNAP_MINUTES), edge: 'create' };
      } else {
        const minute = calendarGridSnap(raw - (active.edge === 'move' ? active.offset : 0));
        const span = (calendarDayNumber(interval!.endDay) - calendarDayNumber(interval!.day)) * 1440 + interval!.end - interval!.start;
        const endOffset = (calendarDayNumber(interval!.endDay) - calendarDayNumber(day)) * 1440 + interval!.end;
        const startOffset = (calendarDayNumber(interval!.day) - calendarDayNumber(day)) * 1440 + interval!.start;
        // Edges and whole moves stay on the day's 24-hour grid; a move keeps the event's own length.
        const start = Math.max(0, Math.min(minute, 1440 - Math.min(span, 1440 - CALENDAR_SNAP_MINUTES)));
        next = active.edge === 'end' ? { eventId: interval!.id, day, start: startOffset, end: Math.min(1440, Math.max(minute, startOffset + CALENDAR_SNAP_MINUTES)), edge: 'end' }
          : active.edge === 'start' ? { eventId: interval!.id, day, start: Math.max(0, Math.min(minute, endOffset - CALENDAR_SNAP_MINUTES)), end: endOffset, edge: 'start' }
            : { eventId: interval!.id, day, start, end: start + span, edge: 'move' };
      }
      const conflict = calendarOverlaps(events, next.day, Math.max(0, next.start), Math.min(1440, next.end), interval?.id);
      active.lane = 'time';
      active.preview = { ...next, conflict };
      setPreview(active.preview);
    };
    /** Within 56px of the scroll area's top or bottom the hours scroll, faster nearer the edge, so a drag can reach any time. */
    const autoScroll = () => {
      frame = 0;
      const active = gesture.current;
      const area = hours.current;
      if (!active?.moved || !area) return;
      const rect = area.getBoundingClientRect();
      if (rect.height <= 0) return;
      const above = AUTO_SCROLL_EDGE - (active.last.y - rect.top);
      const below = AUTO_SCROLL_EDGE - (rect.bottom - active.last.y);
      const speed = above > 0 ? -Math.min(1, above / AUTO_SCROLL_EDGE) * AUTO_SCROLL_MAX : below > 0 ? Math.min(1, below / AUTO_SCROLL_EDGE) * AUTO_SCROLL_MAX : 0;
      if (speed === 0) return;
      const before = area.scrollTop;
      area.scrollTop = before + speed;
      if (area.scrollTop !== before) track(active, active.last.x, active.last.y);
      frame = requestAnimationFrame(autoScroll);
    };
    const move = (event: globalThis.PointerEvent) => {
      const active = gesture.current;
      if (!active || active.pointerId !== event.pointerId) return;
      if (!active.moved && Math.hypot(event.clientX - active.x, event.clientY - active.y) < 5) return;
      if (!active.moved) {
        active.moved = true; suppressClick.current = true;
        if (active.edge === 'move' && active.holder) { active.holder.setAttribute('data-dragging', ''); setCarrying(active.event!.id); }
      }
      track(active, event.clientX, event.clientY);
      if (!frame) frame = requestAnimationFrame(autoScroll);
    };
    const up = (event: globalThis.PointerEvent) => {
      const active = gesture.current;
      if (!active || active.pointerId !== event.pointerId) return;
      // A fast release can be in another slot or outside the grid even without a final pointermove.
      const previous = active.preview;
      if (active.moved) track(active, event.clientX, event.clientY);
      const { holder, preview: landing, lane } = active;
      const carried = holder?.style.transform || 'none';
      finishDrop: {
        if (!active.moved) break finishDrop;
        if (active.edge === 'create') {
          if (lane === 'time' && landing) onCreate?.(landing.day, landing.start, landing.end - landing.start);
          break finishDrop;
        }
        const current = events.find((x) => x.id === active.event!.id);
        if (!current || current.revision !== active.event!.revision || current.disabled) {
          onAnnounce('This event changed while dragging. Try again with its current date.');
          if (holder) animateElement(holder, [{ transform: carried }, { transform: 'none' }], { duration: 'base', easing: 'standard' });
          break finishDrop;
        }
        if (lane === 'remove') onRemove?.(current);
        else if (lane === 'all-day' && landing) onAllDay?.(current, landing.day);
        else if (lane === 'time' && landing) {
          if (active.edge === 'end') onChange(current, landing.day, landing.end, true);
          else if (active.edge === 'start') onResizeStart?.(current, landing.day, landing.start);
          else {
            if (previous?.day === landing.day && previous.start === landing.start) hold(current, holder);
            onChange(current, landing.day, landing.start, false);
          }
        } else if (holder) animateElement(holder, [{ transform: carried }, { transform: 'none' }], { duration: 'base', easing: 'standard' });
      }
      // The carried event keeps its transform only when `hold` took it over; every other end clears it.
      gesture.current = null; stopScroll(); setPreview(null); setCarrying(null);
      if (holder) { holder.removeAttribute('data-dragging'); if (held.current?.holder !== holder) holder.style.removeProperty('transform'); }
    };
    /** Slides the dropped event from under the pointer to its snapped slot, then waits for the data to follow. */
    const hold = (current: CalendarGridEvent, holder: HTMLElement | null) => {
      release(false);
      const slot = root.current?.querySelector<HTMLElement>('.hq-calendar-time-preview');
      if (!holder || !slot) return;
      const from = holder.getBoundingClientRect();
      const to = slot.getBoundingClientRect();
      const carried = holder.style.transform || 'none';
      const shift = /translate3d\((-?[\d.]+)px, (-?[\d.]+)px/.exec(carried);
      const transform = `translate3d(${(shift ? Number(shift[1]) : 0) + to.left - from.left}px, ${(shift ? Number(shift[2]) : 0) + to.top - from.top}px, 0)`;
      // The preview sits inside the column's padding box; the event inside the same box plus its 2px right inset, so only top and left matter.
      animateElement(holder, [{ transform: carried }, { transform }], { duration: 'fast', easing: 'spring' });
      holder.style.setProperty('transform', transform);
      const timer = window.setTimeout(() => release(true), HOLD_MS);
      held.current = { id: current.id, holder, signature: signatureOf(current), transform, timer };
    };
    const key = (event: globalThis.KeyboardEvent) => {
      if (event.key === 'Escape' && gesture.current) { cancel(); onAnnounce('Calendar move cancelled. Nothing was changed.'); }
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', cancel);
    window.addEventListener('keydown', key);
    window.addEventListener('blur', cancel);
    return () => {
      stopScroll();
      window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up);
      window.removeEventListener('pointercancel', cancel); window.removeEventListener('keydown', key); window.removeEventListener('blur', cancel);
    };
  }, [days, events, onChange, onResizeStart, onCreate, onAllDay, onRemove, onAnnounce]);

  const begin = (event: PointerEvent, x: CalendarGridPosition, edge: 'move' | 'end' | 'start') => {
    if (gesture.current || event.button !== 0 || x.event.disabled) return;
    setCursor(null);
    event.stopPropagation();
    keyboardFocus.current = null;
    release(false);
    const rect = body.current!.getBoundingClientRect();
    suppressClick.current = false;
    gesture.current = { edge, x: event.clientX, y: event.clientY, scroll: hours.current?.scrollTop ?? 0, pointerId: event.pointerId, event: x.event, moved: false, preview: null, lane: null,
      holder: edge === 'move' ? event.currentTarget.closest<HTMLElement>('.hq-calendar-time-event') : null, anchorDay: event.currentTarget.closest<HTMLElement>('[data-time-day]')?.dataset.timeDay ?? x.event.day, last: { x: event.clientX, y: event.clientY },
      offset: (event.clientY - rect.top) * 60 / CALENDAR_HOUR_HEIGHT - x.start };
    // The window listeners carry the gesture; capture only keeps the cursor steady, and a pointer that has already ended refuses it.
    try { event.currentTarget.setPointerCapture?.(event.pointerId); } catch { /* nothing to capture */ }
  };
  const beginCreate = (event: PointerEvent, day: string) => {
    if (!onCreate || gesture.current || event.button !== 0 || event.target !== event.currentTarget || event.pointerType === 'touch') return;
    setCursor(null);
    release(false);
    const rect = body.current!.getBoundingClientRect();
    const minute = Math.min(1440 - CALENDAR_SNAP_MINUTES, Math.max(0, Math.floor(((event.clientY - rect.top) * 60 / CALENDAR_HOUR_HEIGHT) / CALENDAR_SNAP_MINUTES) * CALENDAR_SNAP_MINUTES));
    suppressClick.current = false;
    gesture.current = { edge: 'create', x: event.clientX, y: event.clientY, scroll: hours.current?.scrollTop ?? 0, pointerId: event.pointerId, event: null, moved: false, preview: null, lane: null,
      holder: null, anchorDay: day, offset: minute, last: { x: event.clientX, y: event.clientY } };
  };
  const createByDoubleClick = (event: MouseEvent<HTMLDivElement>, day: string) => {
    if (!onCreate || event.target !== event.currentTarget) return;
    const rect = event.currentTarget.getBoundingClientRect();
    const start = Math.min(1440 - CALENDAR_DEFAULT_BLOCK_MINUTES, Math.max(0, Math.floor(((event.clientY - rect.top) * 60 / CALENDAR_HOUR_HEIGHT) / CALENDAR_SNAP_MINUTES) * CALENDAR_SNAP_MINUTES));
    onCreate(day, start, CALENDAR_DEFAULT_BLOCK_MINUTES);
  };
  /** One stop per available day, with the same time proposal and conflict preview as pointer creation. */
  const selectSlot = (event: KeyboardEvent<HTMLDivElement>, day: string) => {
    if (!onCreate || gesture.current || event.target !== event.currentTarget || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
    const start = cursor?.day === day ? cursor.start : defaultStart;
    switch (event.key) {
      case 'Escape': setCursor(null); break;
      case 'ArrowUp': case 'ArrowDown':
        setCursor({ day, start: Math.max(0, Math.min(1440 - CALENDAR_DEFAULT_BLOCK_MINUTES,
          start + (event.key === 'ArrowUp' ? -CALENDAR_SNAP_MINUTES : CALENDAR_SNAP_MINUTES))) });
        break;
      case 'Enter': case ' ':
        if (!event.repeat) { setCursor(null); onCreate(day, start, CALENDAR_DEFAULT_BLOCK_MINUTES); }
        break;
      default: return;
    }
    event.preventDefault(); event.stopPropagation();
  };
  const cursorEnd = (cursor?.start ?? 0) + CALENDAR_DEFAULT_BLOCK_MINUTES;
  const cursorConflict = cursor && calendarOverlaps(events, cursor.day, cursor.start, cursorEnd);
  const cursorLabel = cursor ? `${dayLabel(cursor.day, 'long')}, ${calendarClock(cursor.start)}–${calendarClock(cursorEnd)}${cursorConflict ? ', overlaps another event' : ''}` : '';
  /** Alt+arrows move the event, Alt+Shift+↑/↓ resize its end; on a focused edge handle plain ↑/↓ nudge that edge by 15 minutes. */
  const keyboard = (event: KeyboardEvent, x: CalendarGridEvent, handle?: 'start' | 'end') => {
    if (!['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(event.key)) return;
    const vertical = event.key === 'ArrowUp' || event.key === 'ArrowDown';
    const nudge = handle !== undefined && !event.altKey && !event.ctrlKey && !event.metaKey && vertical;
    if (event.ctrlKey || event.metaKey || (!event.altKey && !nudge)) return;
    event.preventDefault(); event.stopPropagation();
    if (x.disabled) return;
    keyboardFocus.current = { id: x.id, selector: handle === 'start' ? '.hq-calendar-time-resize--start'
      : handle === 'end' ? '.hq-calendar-time-resize:not(.hq-calendar-time-resize--start)' : '.hq-calendar-time-event-body' };
    const step = event.key === 'ArrowUp' ? -CALENDAR_SNAP_MINUTES : CALENDAR_SNAP_MINUTES;
    if (handle === 'start' && vertical) onResizeStart?.(x, x.day, x.start + step);
    else if (nudge || (event.shiftKey && vertical)) {
      // An end at 00:00 belongs to the visible handle at the bottom of the previous day.
      const earlierDay = x.endDay > x.day && x.end + step < 0;
      onChange(x, earlierDay ? calendarAddDays(x.endDay, -1) : x.endDay, x.end + step + (earlierDay ? 1440 : 0), true);
    }
    else if (!event.shiftKey && (event.key === 'ArrowLeft' || event.key === 'ArrowRight')) onChange(x, calendarAddDays(x.day, event.key === 'ArrowLeft' ? -1 : 1), x.start, false);
    else if (!event.shiftKey) onChange(x, x.day, x.start + step, false);
  };

  const editable = events.some((event) => !event.disabled && days.some((day) => event.day <= day && day <= event.endDay));
  const help = [
    ...(editable ? ['Drag to move', `drag ${onResizeStart ? 'an edge' : 'the lower edge'} to resize`] : []),
    ...(onCreate ? ['Drag empty time or use ↑/↓ then Enter to create'] : []),
    ...(editable ? ['Alt + arrows to move', 'Alt + Shift + ↑/↓ to resize'] : []),
    ...(editable || onCreate ? ['Esc cancels'] : []),
  ];
  return <section className="hq-calendar-time-grid" ref={root} aria-label="Timed calendar">
    <p className="hq-calendar-time-help">{zoneLabel ?? `Times in ${zone}`}.{help.length > 0 && ` ${help.join(' · ')}.`}</p>
    {onCreate && <span className="hq-sr-only" role="status">{cursorLabel}</span>}
    <div className="hq-calendar-time-head"><span>All day</span>{days.map((day) => <div key={day} className={day === now.day ? 'is-today' : ''}>
      {onOpenDay ? <button type="button" className="hq-calendar-day-header" aria-label={`Open day ${day}`} title="Double-click or press Enter to open Day"
        onClick={(event) => { if (event.detail === 0) onOpenDay(day); }} onDoubleClick={() => onOpenDay(day)}>
        <strong>{dayLabel(day, 'short')}</strong>
      </button> : <strong>{dayLabel(day, 'short')}</strong>}
      <div className="hq-calendar-all-day" data-grid-all-day={day} aria-label={`All day ${day}`} onDragOver={acceptDrop} onDrop={(event) => onDrop?.(event, day)}>
        {renderAllDay?.(day)}
      </div>
    </div>)}</div>
    <div className="hq-calendar-time-rows" ref={hours} tabIndex={0} role="region" aria-label="Calendar hours">
      <div className="hq-calendar-time-hours" aria-hidden="true">{Array.from({ length: 24 }, (_, hour) => <div key={hour}>{calendarClock(hour * 60)}</div>)}</div>
      <div className="hq-calendar-time-columns" ref={body}>
        {days.map((day) => <div className="hq-calendar-time-day" data-time-day={day} key={day} aria-label={`Time slots ${day}`}
          role="group" tabIndex={onCreate ? 0 : undefined} onKeyDown={(event) => selectSlot(event, day)}
          onFocus={(event) => { if (onCreate && !gesture.current && event.target === event.currentTarget) setCursor({ day, start: defaultStart }); }}
          onBlur={(event) => { if (event.target === event.currentTarget) setCursor(null); }}
          data-creating={preview?.edge === 'create' && preview.day === day ? '' : undefined}
          onPointerDown={(event) => beginCreate(event, day)} onDoubleClick={(event) => createByDoubleClick(event, day)}
          onDragOver={acceptDrop} onDrop={(event) => {
            const rect = event.currentTarget.getBoundingClientRect();
            onDrop?.(event, day, calendarGridSnap((event.clientY - rect.top) * 60 / CALENDAR_HOUR_HEIGHT));
          }}>
          {layoutCalendarEvents(events, day).map((x) => <TimeEvent key={x.event.id} x={x} day={day} carrying={carrying === x.event.id}
            canResizeStart={Boolean(onResizeStart)}
            onPointerDown={(event, edge) => begin(event, x, edge)} onKeyDown={(event, handle) => keyboard(event, x.event, handle)}
            onClick={(event) => { if (!suppressClick.current || event.detail === 0) onOpen?.(x.event); suppressClick.current = false; }} />)}
          {onCreate && cursor?.day === day && !preview && <TimeMarker start={cursor.start} end={cursorEnd}
            className="hq-calendar-time-preview hq-calendar-time-keyboard" label={cursorLabel} conflict={Boolean(cursorConflict)} />}
          {preview?.day === day && <TimeMarker start={preview.start} end={preview.end} className={`hq-calendar-time-preview hq-calendar-time-preview--${preview.edge}`} conflict={preview.conflict}
            label={`${preview.edge === 'create' ? 'New block ' : ''}${calendarClock(preview.start)}–${calendarClock(preview.end)}${preview.conflict ? ', overlaps another event' : ''}`} />}
          {now.day === day && <TimeMarker start={now.minute} end={now.minute} className="hq-calendar-now-line" label="Current time" />}
        </div>)}
      </div>
    </div>
  </section>;
}

function TimeEvent({ x, day, carrying, canResizeStart, onPointerDown, onKeyDown, onClick }: {
  x: CalendarGridPosition; day: string; carrying: boolean; canResizeStart: boolean;
  onPointerDown(event: PointerEvent, edge: 'move' | 'end' | 'start'): void; onKeyDown(event: KeyboardEvent, handle?: 'start' | 'end'): void; onClick(event: MouseEvent): void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const vars = { '--hq-calendar-event-top': `${x.start * CALENDAR_HOUR_HEIGHT / 60}px`, '--hq-calendar-event-height': `${Math.max(12, (x.end - x.start) * CALENDAR_HOUR_HEIGHT / 60)}px`,
    '--hq-calendar-event-left': `${x.column / x.columns * 100}%`, '--hq-calendar-event-width': `${100 / x.columns}%` };
  useCssVars(ref, vars);
  const duration = x.end - x.start;
  const density = duration <= 15 ? 'tiny' : duration < 45 ? 'compact' : 'full';
  // Compact title and metadata need two 12px lines plus 4px of padding and borders.
  const hasMetadataRoom = duration * CALENDAR_HOUR_HEIGHT / 60 >= 28;
  const range = `${calendarClock(x.start)}–${calendarClock(x.end)}`;
  const label = [`${x.event.title}, ${range}, ${dayLabel(day, 'long')}`, x.event.subtitle, x.event.estimated ? '30 minute display estimate' : '', x.conflict ? 'overlaps another event' : ''].filter(Boolean).join(', ');
  const tooltip = `${x.event.title}, ${x.event.day} ${calendarClock(x.event.start)}–${x.event.endDay} ${calendarClock(x.event.end)}${x.event.subtitle ? `, ${x.event.subtitle}` : ''}`;
  return <>
    {carrying && <Ghost vars={vars} />}
    <div ref={ref} className={`hq-calendar-time-event hq-calendar-time-event--${density}`} data-event-id={x.event.id} data-conflict={x.conflict ? '' : undefined} data-columns={x.columns > 1 ? x.columns : undefined}>
      <button className="hq-calendar-time-event-body" type="button" disabled={x.event.disabled}
        aria-label={label} title={tooltip}
        onPointerDown={(event) => onPointerDown(event, 'move')} onKeyDown={(event) => onKeyDown(event)} onClick={onClick}>
        <strong>{x.conflict && <span className="hq-calendar-conflict-mark" aria-hidden="true">!</span>}{x.event.title}</strong>{hasMetadataRoom && <span>{range}{x.event.estimated && ' · 30m'}{x.event.subtitle && ` · ${x.event.subtitle}`}</span>}
      </button>
      {canResizeStart && x.firstSegment && <button type="button" className="hq-calendar-time-resize hq-calendar-time-resize--start" aria-label={`Resize start of ${x.event.title}`} disabled={x.event.disabled}
        onPointerDown={(event) => onPointerDown(event, 'start')} onKeyDown={(event) => onKeyDown(event, 'start')} onClick={(event) => event.stopPropagation()} />}
      {x.lastSegment && <button type="button" className="hq-calendar-time-resize" aria-label={`Resize ${x.event.title}`} disabled={x.event.disabled}
        onPointerDown={(event) => onPointerDown(event, 'end')} onKeyDown={(event) => onKeyDown(event, 'end')} onClick={(event) => event.stopPropagation()} />}
    </div>
  </>;
}

/** The quiet placeholder an event leaves at its origin while it is carried, so nothing reflows under the pointer. */
function Ghost({ vars }: { vars: Readonly<Record<string, string>> }) {
  const ref = useRef<HTMLDivElement>(null);
  useCssVars(ref, vars);
  return <div ref={ref} className="hq-calendar-time-ghost" aria-hidden="true" />;
}

function TimeMarker({ start, end, className, label, conflict }: { start: number; end: number; className: string; label: string; conflict?: boolean }) {
  const ref = useRef<HTMLDivElement>(null);
  useCssVars(ref, { '--hq-calendar-event-top': `${Math.max(0, start) * CALENDAR_HOUR_HEIGHT / 60}px`, '--hq-calendar-event-height': `${Math.max(0, Math.min(1440, end) - Math.max(0, start)) * CALENDAR_HOUR_HEIGHT / 60}px` });
  // What is drawn is the short range ("10:15–11:15 a.m."), which fits a narrow column; the spoken label keeps the whole sentence.
  const first = calendarClock(start);
  const last = calendarClock(end);
  const range = first.slice(-4) === last.slice(-4) ? `${first.slice(0, -5)}–${last}` : `${first}–${last}`;
  return <div ref={ref} className={className} aria-label={label} data-conflict={conflict ? '' : undefined}>{className.includes('hq-calendar-time-preview') ? `${conflict ? '! ' : ''}${range}` : null}</div>;
}
