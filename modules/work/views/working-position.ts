type WeekScroll = { week: string; backlog: number; days: number };
type CalendarScroll = { range: string; hours: number; left: number };

type Opener =
  | { itemId: string; week: string; dateId?: string; titleButton: boolean }
  | { itemId: string; range: string; eventId: string; day: string };

/** One return location per Work session. Never retain elements or item contents. */
export interface WorkingPosition {
  scroll?: { page: string; itemId: string | null; offsets: WeekScroll | CalendarScroll };
  opener?: Opener;
}

function weekPanes(root: HTMLElement) {
  const board = root.querySelector<HTMLElement>('[data-plan-week]');
  const week = board?.dataset.planWeek;
  const backlog = board?.querySelector<HTMLElement>('.wv-week-backlog');
  const days = board?.querySelector<HTMLElement>('.wv-week-days');
  if (week && backlog && days) return { week, backlog, days };
}

function calendarPanes(root: HTMLElement) {
  const calendar = root.querySelector<HTMLElement>('[data-time-range]');
  const range = calendar?.dataset.timeRange;
  const grid = calendar?.querySelector<HTMLElement>('.hq-calendar-time-grid');
  const hours = grid?.querySelector<HTMLElement>('.hq-calendar-time-rows');
  if (range && hours && grid) return { range, hours, grid };
}

export function readOffsets(root: HTMLElement): WeekScroll | CalendarScroll | undefined {
  const plan = weekPanes(root);
  if (plan) return { week: plan.week, backlog: plan.backlog.scrollTop, days: plan.days.scrollTop };
  const time = calendarPanes(root);
  if (time) return { range: time.range, hours: time.hours.scrollTop, left: time.grid.scrollLeft };
}

export function restoreOffsets(root: HTMLElement, saved: WeekScroll | CalendarScroll): void {
  if ('week' in saved) {
    const plan = weekPanes(root);
    if (plan?.week !== saved.week) return;
    plan.backlog.scrollTop = saved.backlog;
    plan.days.scrollTop = saved.days;
  } else {
    const time = calendarPanes(root);
    if (time?.range !== saved.range) return;
    time.hours.scrollTop = saved.hours;
    time.grid.scrollLeft = saved.left;
  }
}

export function focusedOpener(root: HTMLElement | null, itemId: string): Opener | undefined {
  const active = root?.ownerDocument.activeElement;
  if (!active || !root?.contains(active)) return;
  const card = active.closest<HTMLElement>('[data-plan-item]');
  const week = card?.closest<HTMLElement>('[data-plan-week]')?.dataset.planWeek;
  if (week && card?.dataset.planItem === itemId && (active === card || active.matches('.wv-row .wv-link'))) {
    return { itemId, week, dateId: card.dataset.planDate, titleButton: active !== card };
  }
  if (!active.matches('.hq-calendar-time-event-body')) return;
  const eventId = active.closest<HTMLElement>('[data-event-id]')?.dataset.eventId;
  const day = active.closest<HTMLElement>('[data-time-day]')?.dataset.timeDay;
  const range = active.closest<HTMLElement>('[data-time-range]')?.dataset.timeRange;
  if (range && day && eventId?.startsWith(`${itemId}:`)) return { itemId, range, eventId, day };
}

export function focusOpener(root: HTMLElement, opener: Opener): void {
  const doc = root.ownerDocument;
  const active = doc.activeElement;
  if (active?.isConnected && active !== doc.body && !active.closest('[aria-hidden="true"], [inert]')) return;
  let target: HTMLElement | null | undefined;
  if ('week' in opener) {
    if (root.querySelector<HTMLElement>('[data-plan-week]')?.dataset.planWeek !== opener.week) return;
    const card = [...root.querySelectorAll<HTMLElement>('[data-plan-item]')].find(el =>
      el.dataset.planItem === opener.itemId && el.dataset.planDate === opener.dateId);
    target = opener.titleButton ? card?.querySelector<HTMLElement>('.wv-row .wv-link') : card;
  } else {
    if (root.querySelector<HTMLElement>('[data-time-range]')?.dataset.timeRange !== opener.range) return;
    const event = [...root.querySelectorAll<HTMLElement>('[data-event-id]')].find(el =>
      el.dataset.eventId === opener.eventId && el.closest<HTMLElement>('[data-time-day]')?.dataset.timeDay === opener.day);
    target = event?.querySelector<HTMLElement>('.hq-calendar-time-event-body');
  }
  if (target && !target.closest('[inert], [hidden], [aria-hidden="true"], [disabled]')) target.focus({ preventScroll: true });
}
