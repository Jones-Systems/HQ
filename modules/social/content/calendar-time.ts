import type { CalendarGridEvent } from '@hq/ui';
import { checkSlot, FEATURE_HQ_EDITORIAL_TIMEBOX, SLOT_MESSAGES, slotClock, slotInstant, slotStartMinute, slotWallEpoch, zonedSlotParts,
  type Checked, type Draft, type PlanningSlot } from '../core';

export interface CalendarPlanning { planned_date: string; planning_slot: PlanningSlot | null }
export function shiftCalendarDay(day: string, delta: number): string {
  return new Date(slotWallEpoch(day, 0) + delta * 86_400_000).toISOString().slice(0, 10);
}
export function calendarRange(day: string, view: 'week' | 'day', weekStart: 'sun' | 'mon' = 'mon'): string[] {
  const start = view === 'week' ? shiftCalendarDay(day, -((new Date(`${day}T12:00:00Z`).getUTCDay() + (weekStart === 'mon' ? 6 : 0)) % 7)) : day;
  return Array.from({ length: view === 'week' ? 7 : 1 }, (_, index) => shiftCalendarDay(start, index));
}
export function draftGridEvent(draft: Draft, zone: string, disabled = false): CalendarGridEvent | null {
  const slot = draft.planning_slot;
  if (!slot || draft.archived) return null;
  const instant = slotInstant(draft.planned_date, slotStartMinute(slot), slot.timezone);
  if (instant === null) return null;
  const first = zonedSlotParts(instant, zone);
  const end = zonedSlotParts(instant + slot.duration_minutes * 60_000, zone);
  // Clocks that go back during the slot can end it at or before its own start. Its real length keeps it on the grid.
  const endMinute = first.date === end.date && end.minute <= first.minute ? first.minute + slot.duration_minutes : end.minute;
  return { id: draft.id, title: draft.title, subtitle: draft.channel, day: first.date, start: first.minute,
    endDay: end.date, end: endMinute, revision: draft.version, disabled };
}

/** Grid coordinates are display-zone wall time; saves preserve an existing slot's owning zone. */
export function gridPlanning(draft: Draft, day: string, minute: number, resize: boolean, displayZone: string): Checked<CalendarPlanning> {
  if (!Number.isInteger(minute) || minute < 0 || minute > 1440 || (!resize && minute === 1440)) {
    return { ok: false, error: { kind: 'invalid', message: SLOT_MESSAGES.duration } };
  }
  const targetDay = minute === 1440 ? shiftCalendarDay(day, 1) : day;
  const instant = slotInstant(targetDay, minute === 1440 ? 0 : minute, displayZone);
  if (instant === null) return { ok: false, error: { kind: 'invalid', message: SLOT_MESSAGES.dst } };
  const zone = draft.planning_slot?.timezone ?? displayZone;
  const target = zonedSlotParts(instant, zone);
  const date = resize ? draft.planned_date : target.date;
  const start = resize && draft.planning_slot ? slotStartMinute(draft.planning_slot) : target.minute;
  const duration = resize ? (slotWallEpoch(target.date, target.minute) - slotWallEpoch(date, start)) / 60_000
    : draft.planning_slot?.duration_minutes ?? Math.min(30, 1440 - start);
  const slot = checkSlot({ start: slotClock(start), duration_minutes: duration, timezone: zone }, date, [FEATURE_HQ_EDITORIAL_TIMEBOX]);
  return slot.ok ? { ok: true, value: { planned_date: date, planning_slot: slot.value ?? null } } : slot;
}

/**
 * A top-edge resize: the new start `minute` on `day` (display-zone wall time) with the end kept where it was. The slot stays in
 * its owning zone and must still be a valid, same-day block of at least 15 minutes there.
 */
export function gridResizeStart(draft: Draft, day: string, minute: number, displayZone: string): Checked<CalendarPlanning> {
  const slot = draft.planning_slot;
  if (!slot) return { ok: false, error: { kind: 'invalid', message: SLOT_MESSAGES.duration } };
  const first = slotInstant(draft.planned_date, slotStartMinute(slot), slot.timezone);
  const start = Number.isInteger(minute) && minute >= 0 && minute < 1440 ? slotInstant(day, minute, displayZone) : null;
  if (first === null || start === null) return { ok: false, error: { kind: 'invalid', message: SLOT_MESSAGES.dst } };
  const end = first + slot.duration_minutes * 60_000;
  const target = zonedSlotParts(start, slot.timezone);
  const duration = (end - start) / 60_000;
  const checked = checkSlot({ start: slotClock(target.minute), duration_minutes: duration, timezone: slot.timezone }, target.date, [FEATURE_HQ_EDITORIAL_TIMEBOX]);
  return checked.ok ? { ok: true, value: { planned_date: target.date, planning_slot: checked.value ?? null } } : checked;
}

/** "9:00 a.m." from minutes after midnight, matching the shared time grid's labels. Storage stays HH:mm. */
export function clockLabel(minutes: number): string {
  const minute = ((minutes % 1440) + 1440) % 1440;
  const hour = Math.floor(minute / 60);
  return `${hour % 12 || 12}:${String(minute % 60).padStart(2, '0')} ${hour < 12 ? 'a.m.' : 'p.m.'}`;
}

/** "30 min", "1 h", "1 h 30 min". */
export function durationLabel(minutes: number): string {
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  if (hours === 0) return `${rest} min`;
  return rest === 0 ? `${hours} h` : `${hours} h ${rest} min`;
}
