export const CALENDAR_HOUR_HEIGHT = 48;
export const CALENDAR_SNAP_MINUTES = 15;
export const calendarGridSnap = (minute: number): number => Math.round(minute / CALENDAR_SNAP_MINUTES) * CALENDAR_SNAP_MINUTES;
export const calendarClock = (minutes: number): string => {
  const minute = ((minutes % 1440) + 1440) % 1440;
  const hour = Math.floor(minute / 60);
  return `${hour % 12 || 12}:${String(minute % 60).padStart(2, '0')} ${hour < 12 ? 'a.m.' : 'p.m.'}`;
};
export const calendarDayNumber = (day: string): number => Date.parse(`${day}T00:00:00Z`) / 86400000;
export const calendarAddDays = (day: string, delta: number): string => new Date((calendarDayNumber(day) + delta) * 86400000).toISOString().slice(0, 10);

/** Times are wall-clock minutes in the grid's single display zone; the domain owns conversion and saving. */
export interface CalendarGridEvent {
  id: string;
  title: string;
  subtitle?: string;
  day: string;
  start: number;
  endDay: string;
  end: number;
  revision: string | number;
  disabled?: boolean;
  estimated?: boolean;
}
export interface CalendarGridPosition {
  event: CalendarGridEvent;
  start: number;
  end: number;
  column: number;
  columns: number;
  /** False when the event began on an earlier day, so its top edge is not on this day's grid. */
  firstSegment: boolean;
  lastSegment: boolean;
  /** True when another event on this day shares any of this segment's minutes. */
  conflict: boolean;
}

/** Ignore off-day events before doing layout or pointer hit testing. Clip midnight crossings once. */
function segment(event: CalendarGridEvent, day: string) {
  if (day < event.day || day > event.endDay) return null;
  const start = day === event.day ? event.start : 0;
  const end = day === event.endDay ? event.end : 1440;
  if (end <= start || end <= 0 || start >= 1440) return null;
  return { start: Math.max(0, start), end: Math.min(1440, end) };
}

/** Connected overlap groups share their peak column count; a display-midnight crossing is clipped per day. */
export function layoutCalendarEvents(events: readonly CalendarGridEvent[], day: string): CalendarGridPosition[] {
  const sorted = events.flatMap((event) => {
    const part = segment(event, day);
    if (!part) return [];
    return [{ event, ...part, column: 0, columns: 1, firstSegment: event.day === day,
      lastSegment: event.endDay === day || (event.end === 0 && calendarAddDays(day, 1) === event.endDay), conflict: false }];
  }).sort((a, b) => a.start - b.start || b.end - a.end || a.event.id.localeCompare(b.event.id));
  let group: CalendarGridPosition[] = [];
  let ends: number[] = [];
  let groupEnd = -1;
  const finish = () => {
    for (const event of group) {
      event.columns = ends.length;
      event.conflict = group.length > 1;
    }
  };
  for (const event of sorted) {
    if (event.start >= groupEnd) { finish(); group = []; ends = []; groupEnd = -1; }
    let column = ends.findIndex((end) => end <= event.start);
    if (column < 0) column = ends.length;
    ends[column] = event.end;
    event.column = column;
    group.push(event);
    groupEnd = Math.max(groupEnd, event.end);
  }
  finish();
  return sorted;
}

/** True when `start`–`end` (minutes on `day`) shares time with an event on that day other than `ignoreId`. */
export function calendarOverlaps(events: readonly CalendarGridEvent[], day: string, start: number, end: number, ignoreId?: string): boolean {
  if (start >= end) return false;
  return events.some((event) => {
    if (event.id === ignoreId) return false;
    const part = segment(event, day);
    return part && part.start < end && start < part.end;
  });
}

/** The first visible minute for a freshly opened grid: 7 a.m., earlier to include the first event, or the day's now-line. */
export function calendarInitialMinute(events: readonly CalendarGridEvent[], days: readonly string[], now: Date, zone: string): number {
  let first = Infinity;
  for (const day of days) for (const event of events) {
    const part = segment(event, day);
    if (part && part.start < first) first = part.start;
  }
  const today = calendarZonedParts(now, zone);
  const anchor = days.includes(today.day) ? Math.max(420, today.minute - 150) : 420;
  // Whole hours only, so the first hour label is never cut by the top edge.
  return Math.floor(Math.max(0, Math.min(anchor, first - 30, 1440 - 360)) / 60) * 60;
}

const formatters = new Map<string, Intl.DateTimeFormat>();
export function calendarZonedParts(instant: number | Date, zone: string): { day: string; minute: number } {
  let formatter = formatters.get(zone);
  if (!formatter) {
    formatter = new Intl.DateTimeFormat('en-CA', { timeZone: zone, year: 'numeric', month: '2-digit', day: '2-digit',
      hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
    if (formatters.size >= 64) formatters.clear();
    formatters.set(zone, formatter);
  }
  const parts = formatter.formatToParts(instant);
  const get = (type: string) => parts.find((part) => part.type === type)!.value;
  return { day: `${get('year')}-${get('month')}-${get('day')}`, minute: Number(get('hour')) * 60 + Number(get('minute')) };
}
