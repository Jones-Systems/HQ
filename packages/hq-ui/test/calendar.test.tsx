import { readFileSync } from 'node:fs';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { TimeGrid } from '../src/calendar/TimeGrid';
import { calendarClock, calendarOverlaps, layoutCalendarEvents, type CalendarGridEvent } from '../src/calendar/geometry';

afterEach(() => { cleanup(); vi.restoreAllMocks(); });

describe('shared calendar display and pointer coordinates', () => {
  it.each([[0, '12:00 a.m.'], [420, '7:00 a.m.'], [720, '12:00 p.m.'], [840, '2:00 p.m.'], [1425, '11:45 p.m.'], [1440, '12:00 a.m.']] as const)(
    'formats minute %i as %s', (minute, label) => expect(calendarClock(minute)).toBe(label),
  );

  it('shows 12-hour labels and moves vertically in a scrolled grid, saving only on pointer release', () => {
    const event: CalendarGridEvent = { id: 'example', title: 'Example task', day: '2026-10-20', start: 540,
      endDay: '2026-10-20', end: 570, revision: 1 };
    const onChange = vi.fn();
    const { container } = render(<TimeGrid days={['2026-10-20']} events={[event]} zone="UTC" now={new Date('2026-10-20T12:00:00Z')}
      onChange={onChange} onAnnounce={vi.fn()} />);
    expect(screen.getByText('7:00 a.m.')).toBeTruthy();
    expect(screen.getByText('2:00 p.m.')).toBeTruthy();
    expect(screen.queryByText('14:00')).toBeNull();
    const region = screen.getByRole('region', { name: 'Calendar hours' });
    expect(region.scrollTop).toBe(336);
    const columns = container.querySelector('.hq-calendar-time-columns')!;
    vi.spyOn(columns, 'getBoundingClientRect').mockReturnValue({ x: 88, y: -236, left: 88, top: -236,
      right: 888, bottom: 916, width: 800, height: 1152, toJSON: () => ({}) });
    const button = screen.getByRole('button', { name: /^Example task, 9:00 a\.m\./ });
    fireEvent.pointerDown(button, { pointerId: 1, button: 0, clientX: 300, clientY: 196 });
    fireEvent.pointerMove(window, { pointerId: 1, clientX: 300, clientY: 244 });
    expect(onChange).not.toHaveBeenCalled();
    expect(container.querySelector('.hq-calendar-time-preview')?.getAttribute('aria-label')).toBe('10:00 a.m.–10:30 a.m.');
    fireEvent.pointerUp(window, { pointerId: 1, clientX: 300, clientY: 244 });
    expect(onChange).toHaveBeenCalledExactlyOnceWith(event, '2026-10-20', 600, false);
    expect(container.querySelector('.hq-calendar-time-preview')).toBeNull();
  });
});


describe('calendar day headers and event density', () => {
  const day = '2026-10-20';
  const now = new Date('2026-10-20T12:00:00Z');

  it('drills only on header double-click or keyboard activation, without saving or intercepting all-day controls', async () => {
    const user = userEvent.setup();
    const onOpenDay = vi.fn();
    const onChange = vi.fn();
    const onAllDayOpen = vi.fn();
    const onDrop = vi.fn();
    render(<TimeGrid days={[day]} events={[]} zone="UTC" now={now} onOpenDay={onOpenDay} onChange={onChange} onAnnounce={vi.fn()}
      onDrop={onDrop} renderAllDay={() => <button onClick={onAllDayOpen}>All-day task</button>} />);
    const header = screen.getByRole('button', { name: `Open day ${day}` });
    await user.click(header);
    expect(onOpenDay).not.toHaveBeenCalled();
    await user.dblClick(header);
    expect(onOpenDay).toHaveBeenCalledExactlyOnceWith(day);
    await user.keyboard('{Enter}');
    await user.keyboard(' ');
    expect(onOpenDay).toHaveBeenCalledTimes(3);
    await user.dblClick(screen.getByRole('button', { name: 'All-day task' }));
    expect(onAllDayOpen).toHaveBeenCalledTimes(2);
    fireEvent.drop(screen.getByLabelText(`All day ${day}`));
    expect(onDrop).toHaveBeenCalledOnce();
    expect(onDrop.mock.calls[0]?.[1]).toBe(day);
    expect(onDrop.mock.calls[0]?.[2]).toBeUndefined();
    expect(onOpenDay).toHaveBeenCalledTimes(3);
    expect(onChange).not.toHaveBeenCalled();
  });

  it('keeps a plain date header when drilling is not supplied', () => {
    render(<TimeGrid days={[day]} events={[]} zone="UTC" now={now} onChange={vi.fn()} onAnnounce={vi.fn()} />);
    expect(screen.queryByRole('button', { name: /^Open day/ })).toBeNull();
    expect(screen.getByText('Tue, Oct 20')).toBeTruthy();
  });

  it.each([[15, 'tiny'], [30, 'compact'], [35, 'compact'], [44, 'compact'], [45, 'full'], [60, 'full']] as const)(
    'prioritizes a title for a %i-minute %s segment while retaining accessible time and a full tooltip', (duration, density) => {
      const event: CalendarGridEvent = { id: 'event', title: 'Long event title', subtitle: 'Project', day,
        start: 540, endDay: day, end: 540 + duration, revision: 1 };
      render(<TimeGrid days={[day]} events={[event]} zone="UTC" now={now} onChange={vi.fn()} onAnnounce={vi.fn()} />);
      const title = screen.getByText('Long event title');
      expect(title.closest('.hq-calendar-time-event')?.classList.contains(`hq-calendar-time-event--${density}`)).toBe(true);
      const button = title.closest('button')!;
      expect(button.getAttribute('aria-label')).toContain('9:00 a.m.');
      expect(button.getAttribute('title')).toContain('Long event title, 2026-10-20 9:00 a.m.');
      expect(button.getAttribute('title')).toContain(calendarClock(540 + duration));
      expect(button.querySelector('span') === null).toBe(duration < 35);
      expect(screen.getByRole('button', { name: 'Resize Long event title' })).toBeTruthy();
    },
  );

  it('keeps a tiny event resize preview live and saves only on release', () => {
    const event: CalendarGridEvent = { id: 'tiny', title: 'Short task', day, start: 540, endDay: day, end: 555, revision: 1 };
    const onChange = vi.fn();
    const { container } = render(<TimeGrid days={[day]} events={[event]} zone="UTC" now={now} onChange={onChange} onAnnounce={vi.fn()} />);
    vi.spyOn(container.querySelector('.hq-calendar-time-columns')!, 'getBoundingClientRect').mockReturnValue({
      x: 88, y: 0, left: 88, top: 0, right: 888, bottom: 1152, width: 800, height: 1152, toJSON: () => ({}),
    });
    fireEvent.pointerDown(screen.getByRole('button', { name: 'Resize Short task' }), { pointerId: 1, button: 0, clientX: 300, clientY: 444 });
    fireEvent.pointerMove(window, { pointerId: 1, clientX: 300, clientY: 456 });
    expect(onChange).not.toHaveBeenCalled();
    expect(container.querySelector('.hq-calendar-time-preview')?.getAttribute('aria-label')).toBe('9:00 a.m.–9:30 a.m.');
    fireEvent.pointerUp(window, { pointerId: 1, clientX: 300, clientY: 456 });
    expect(onChange).toHaveBeenCalledExactlyOnceWith(event, day, 570, true);
    expect(container.querySelector('.hq-calendar-time-preview')).toBeNull();
  });

  it('uses each clipped segment duration across midnight, while the tooltip retains the whole interval', () => {
    const event: CalendarGridEvent = { id: 'overnight', title: 'Across midnight', day, start: 1425, endDay: '2026-10-21', end: 60, revision: 1 };
    const { container } = render(<TimeGrid days={[day, '2026-10-21']} events={[event]} zone="UTC" now={now} onChange={vi.fn()} onAnnounce={vi.fn()} />);
    const segments = container.querySelectorAll('.hq-calendar-time-event');
    expect(segments[0]!.classList.contains('hq-calendar-time-event--tiny')).toBe(true);
    expect(segments[1]!.classList.contains('hq-calendar-time-event--full')).toBe(true);
    for (const segment of segments) expect(segment.querySelector('button')!.title).toBe('Across midnight, 2026-10-20 11:45 p.m.–2026-10-21 1:00 a.m.');
    expect(segments[0]!.querySelector('.hq-calendar-time-resize')).toBeNull();
    expect(segments[1]!.querySelector('.hq-calendar-time-resize')).not.toBeNull();
  });
});

describe('scheduling gestures: create, carry, edges, conflicts and cancel', () => {
  const day = '2026-10-20';
  const next = '2026-10-21';
  const now = new Date('2026-10-20T12:00:00Z');
  const rect = { x: 88, y: 0, left: 88, top: 0, right: 888, bottom: 1152, width: 800, height: 1152, toJSON: () => ({}) };
  const meeting: CalendarGridEvent = { id: 'meeting', title: 'Planning meeting', subtitle: 'Work', day, start: 540, endDay: day, end: 600, revision: 1 };
  const grid = (props: Partial<Parameters<typeof TimeGrid>[0]> = {}, events: CalendarGridEvent[] = [meeting], days: string[] = [day]) => {
    const handlers = { onChange: vi.fn(), onResizeStart: vi.fn(), onCreate: vi.fn(), onAnnounce: vi.fn() };
    const view = render(<TimeGrid days={days} events={events} zone="UTC" now={now} {...handlers} {...props} />);
    vi.spyOn(view.container.querySelector('.hq-calendar-time-columns')!, 'getBoundingClientRect').mockReturnValue(rect);
    return { ...handlers, ...view };
  };
  const column = (container: HTMLElement, label = day) => container.querySelector<HTMLElement>(`[data-time-day="${label}"]`)!;
  // 48px is one hour, so 12px is 15 minutes: y = minute / 60 * 48.
  const y = (minute: number) => minute * 48 / 60;

  it('previews a keyboard block with conflicts and hands off exactly once on Enter', () => {
    const { container, onCreate, onChange } = grid();
    const slots = column(container);
    expect(slots.tabIndex).toBe(0);
    fireEvent.keyDown(slots, { key: 'ArrowDown' });
    const marker = container.querySelector('.hq-calendar-time-keyboard')!;
    expect(marker.getAttribute('aria-label')).toContain('9:15 a.m.–9:45 a.m., overlaps another event');
    expect(marker.hasAttribute('data-conflict')).toBe(true);
    fireEvent.keyDown(slots, { key: 'Escape' });
    expect(container.querySelector('.hq-calendar-time-keyboard')).toBeNull();
    expect(onCreate).not.toHaveBeenCalled();
    fireEvent.keyDown(slots, { key: 'ArrowUp' });
    fireEvent.keyDown(slots, { key: 'Enter' });
    fireEvent.keyDown(slots, { key: 'Enter', repeat: true });
    expect(onCreate).toHaveBeenCalledExactlyOnceWith(day, 525, 30);
    expect(onChange).not.toHaveBeenCalled();
  });

  it('uses release coordinates and cancels outside the grid or after losing the window', () => {
    const { container, onCreate } = grid();
    for (const pointerId of [1, 2, 3]) {
      fireEvent.pointerDown(column(container), { pointerId, button: 0, clientX: 300, clientY: y(603) });
      fireEvent.pointerMove(window, { pointerId, clientX: 300, clientY: y(630) });
      if (pointerId === 2) fireEvent.blur(window);
      fireEvent.pointerUp(window, { pointerId, clientX: pointerId === 1 ? 10 : 300, clientY: y(660) });
    }
    expect(onCreate).toHaveBeenCalledExactlyOnceWith(day, 600, 60);
  });

  it('keeps edge resizing on its original day when the pointer drifts into the next column', () => {
    const { onResizeStart } = grid({}, [meeting], [day, next]);
    const handle = screen.getByRole('button', { name: 'Resize start of Planning meeting' });
    fireEvent.pointerDown(handle, { pointerId: 1, button: 0, clientX: 460, clientY: y(540) });
    fireEvent.pointerMove(window, { pointerId: 1, clientX: 530, clientY: y(510) });
    fireEvent.pointerCancel(window, { pointerId: 2 });
    fireEvent.pointerUp(window, { pointerId: 1, clientX: 530, clientY: y(510) });
    expect(onResizeStart).toHaveBeenCalledExactlyOnceWith(meeting, day, 510);
  });

  it('nudges a midnight end back into the visible day', () => {
    const midnight = { ...meeting, start: 1410, endDay: next, end: 0 };
    const { onChange } = grid({}, [midnight]);
    fireEvent.keyDown(screen.getByRole('button', { name: 'Resize Planning meeting' }), { key: 'ArrowUp' });
    expect(onChange).toHaveBeenCalledExactlyOnceWith(midnight, day, 1425, true);
  });

  it('uses half-open intervals for overlap groups, including clipped events and exact midnight', () => {
    const events = [meeting, { ...meeting, id: 'second', start: 585, end: 630 },
      { ...meeting, id: 'third', start: 600, end: 645 }, { ...meeting, id: 'after', start: 645, end: 720 },
      { ...meeting, id: 'midnight', start: 1410, endDay: next, end: 0 }];
    expect(layoutCalendarEvents(events, day).map((event) => event.conflict)).toEqual([true, true, true, false, false]);
    expect(layoutCalendarEvents(events, day).at(-1)).toMatchObject({ lastSegment: true, end: 1440 });
    expect(calendarOverlaps(events, next, 0, 30)).toBe(false);
    expect(calendarOverlaps(events, day, 510, 540)).toBe(false);
    expect(calendarOverlaps(events, day, 540, 585, 'meeting')).toBe(false);
    expect(calendarOverlaps(events, day, 585, 600, 'meeting')).toBe(true);
    expect(calendarOverlaps([{ ...meeting, start: 1425, endDay: next, end: 15 }], next, 0, 30)).toBe(true);
  });

  it('creates a block by dragging on empty time: 15-minute snap, live label, one create on release and nothing saved by the grid', () => {
    const { container, onCreate, onChange } = grid();
    fireEvent.pointerDown(column(container), { pointerId: 1, button: 0, clientX: 300, clientY: y(603) });
    fireEvent.pointerMove(window, { pointerId: 1, clientX: 300, clientY: y(603) + 2 });
    expect(container.querySelector('.hq-calendar-time-preview')).toBeNull();
    fireEvent.pointerMove(window, { pointerId: 1, clientX: 300, clientY: y(675) });
    const preview = container.querySelector('.hq-calendar-time-preview--create')!;
    expect(preview.getAttribute('aria-label')).toContain('New block 10:00 a.m.–11:15 a.m.');
    // What is drawn is the short range so it fits a narrow column; the spoken label keeps the whole sentence.
    expect(preview.textContent).toBe('10:00–11:15 a.m.');
    expect(onCreate).not.toHaveBeenCalled();
    fireEvent.pointerUp(window, { pointerId: 1, clientX: 300, clientY: y(675) });
    expect(onCreate).toHaveBeenCalledExactlyOnceWith(day, 600, 75);
    expect(onChange).not.toHaveBeenCalled();
    expect(container.querySelector('.hq-calendar-time-preview')).toBeNull();
  });

  it('always includes the pressed slot, so a short drag proposes the 15-minute minimum and an upward drag starts earlier', () => {
    const { container, onCreate } = grid();
    fireEvent.pointerDown(column(container), { pointerId: 1, button: 0, clientX: 300, clientY: y(603) });
    fireEvent.pointerMove(window, { pointerId: 1, clientX: 300, clientY: y(603) + 7 });
    fireEvent.pointerUp(window, { pointerId: 1, clientX: 300, clientY: y(603) + 7 });
    expect(onCreate).toHaveBeenLastCalledWith(day, 600, 15);
    fireEvent.pointerDown(column(container), { pointerId: 2, button: 0, clientX: 300, clientY: y(603) });
    fireEvent.pointerMove(window, { pointerId: 2, clientX: 300, clientY: y(540) });
    fireEvent.pointerUp(window, { pointerId: 2, clientX: 300, clientY: y(540) });
    expect(onCreate).toHaveBeenLastCalledWith(day, 540, 75);
  });

  it('proposes a 30-minute default block on double-click, and a plain click or an event press creates nothing', () => {
    const { container, onCreate } = grid();
    fireEvent.pointerDown(column(container), { pointerId: 1, button: 0, clientX: 300, clientY: y(603) });
    fireEvent.pointerUp(window, { pointerId: 1 });
    fireEvent.click(column(container));
    expect(onCreate).not.toHaveBeenCalled();
    fireEvent.doubleClick(column(container), { clientX: 300, clientY: y(603) });
    expect(onCreate).toHaveBeenCalledExactlyOnceWith(day, 600, 30);
    fireEvent.pointerDown(screen.getByRole('button', { name: /^Planning meeting/ }), { pointerId: 3, button: 0, clientX: 300, clientY: y(560) });
    fireEvent.pointerMove(window, { pointerId: 3, clientX: 300, clientY: y(700) });
    fireEvent.pointerUp(window, { pointerId: 3 });
    expect(onCreate).toHaveBeenCalledTimes(1);
  });

  it('writes nothing when Escape cancels a create or a move, and says so', () => {
    const { container, onCreate, onChange, onAnnounce } = grid();
    fireEvent.pointerDown(column(container), { pointerId: 1, button: 0, clientX: 300, clientY: y(603) });
    fireEvent.pointerMove(window, { pointerId: 1, clientX: 300, clientY: y(700) });
    expect(container.querySelector('.hq-calendar-time-preview--create')).not.toBeNull();
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(container.querySelector('.hq-calendar-time-preview')).toBeNull();
    fireEvent.pointerUp(window, { pointerId: 1 });
    fireEvent.pointerDown(screen.getByRole('button', { name: /^Planning meeting/ }), { pointerId: 2, button: 0, clientX: 300, clientY: y(560) });
    fireEvent.pointerMove(window, { pointerId: 2, clientX: 300, clientY: y(700) });
    fireEvent.keyDown(window, { key: 'Escape' });
    fireEvent.pointerUp(window, { pointerId: 2 });
    expect(onCreate).not.toHaveBeenCalled();
    expect(onChange).not.toHaveBeenCalled();
    expect(onAnnounce).toHaveBeenCalledWith('Calendar move cancelled. Nothing was changed.');
    expect(container.querySelector('[data-dragging]')).toBeNull();
    expect(container.querySelector<HTMLElement>('.hq-calendar-time-event')!.style.transform).toBe('');
  });

  it('carries the event itself under the pointer, keeps its slot as a placeholder, and commits exactly once on drop', () => {
    const { container, onChange } = grid({}, [meeting], [day, next]);
    const holder = container.querySelector<HTMLElement>('.hq-calendar-time-event')!;
    fireEvent.pointerDown(screen.getByRole('button', { name: /^Planning meeting/ }), { pointerId: 1, button: 0, clientX: 200, clientY: y(560) });
    fireEvent.pointerMove(window, { pointerId: 1, clientX: 200, clientY: y(560) + 2 });
    expect(holder.hasAttribute('data-dragging')).toBe(false);
    fireEvent.pointerMove(window, { pointerId: 1, clientX: 700, clientY: y(560) + 96 });
    expect(holder.hasAttribute('data-dragging')).toBe(true);
    expect(holder.style.transform).toBe(`translate3d(500px, 96px, 0)`);
    expect(container.querySelector('.hq-calendar-time-ghost')).not.toBeNull();
    const preview = container.querySelector('.hq-calendar-time-preview--move')!;
    expect(preview.getAttribute('aria-label')).toBe('11:00 a.m.–12:00 p.m.');
    expect(preview.closest('[data-time-day]')).toBe(column(container, next));
    expect(onChange).not.toHaveBeenCalled();
    fireEvent.pointerUp(window, { pointerId: 1, clientX: 700, clientY: y(560) + 96 });
    expect(onChange).toHaveBeenCalledExactlyOnceWith(meeting, next, 660, false);
    fireEvent.pointerUp(window, { pointerId: 1 });
    expect(onChange).toHaveBeenCalledTimes(1);
    expect(holder.hasAttribute('data-dragging')).toBe(false);
  });

  it('resizes from the top edge: the end stays put, the start snaps to 15 minutes and the top handle is only offered when handled', () => {
    const { container, onResizeStart, onChange } = grid();
    const handle = screen.getByRole('button', { name: 'Resize start of Planning meeting' });
    fireEvent.pointerDown(handle, { pointerId: 1, button: 0, clientX: 300, clientY: y(540) });
    fireEvent.pointerMove(window, { pointerId: 1, clientX: 300, clientY: y(503) });
    expect(container.querySelector('.hq-calendar-time-preview--start')?.getAttribute('aria-label')).toBe('8:30 a.m.–10:00 a.m.');
    expect(onResizeStart).not.toHaveBeenCalled();
    fireEvent.pointerUp(window, { pointerId: 1, clientX: 300, clientY: y(503) });
    expect(onResizeStart).toHaveBeenCalledExactlyOnceWith(meeting, day, 510);
    expect(onChange).not.toHaveBeenCalled();
    cleanup();
    render(<TimeGrid days={[day]} events={[meeting]} zone="UTC" now={now} onChange={vi.fn()} onAnnounce={vi.fn()} />);
    expect(screen.queryByRole('button', { name: /Resize start of/ })).toBeNull();
  });

  it('never lets the top edge cross the end: a 15-minute block remains', () => {
    const { container, onResizeStart } = grid();
    fireEvent.pointerDown(screen.getByRole('button', { name: 'Resize start of Planning meeting' }), { pointerId: 1, button: 0, clientX: 300, clientY: y(540) });
    fireEvent.pointerMove(window, { pointerId: 1, clientX: 300, clientY: y(900) });
    expect(container.querySelector('.hq-calendar-time-preview--start')?.getAttribute('aria-label')).toBe('9:45 a.m.–10:00 a.m.');
    fireEvent.pointerUp(window, { pointerId: 1, clientX: 300, clientY: y(900) });
    expect(onResizeStart).toHaveBeenCalledExactlyOnceWith(meeting, day, 585);
  });

  it('flags overlapping events with a text-and-mark cue, and a drag onto another event shows the conflict before the drop', () => {
    const other: CalendarGridEvent = { id: 'other', title: 'Design review', day, start: 570, endDay: day, end: 630, revision: 1 };
    const alone: CalendarGridEvent = { id: 'alone', title: 'Quiet block', day, start: 900, endDay: day, end: 960, revision: 1 };
    const { container } = grid({}, [meeting, other, alone]);
    const overlapping = container.querySelectorAll('[data-conflict]');
    expect(overlapping).toHaveLength(2);
    expect(screen.getByRole('button', { name: /^Planning meeting.*overlaps another event/ })).toBeTruthy();
    expect(screen.getByRole('button', { name: /^Design review.*overlaps another event/ })).toBeTruthy();
    expect(screen.getByRole('button', { name: /^Quiet block/ }).getAttribute('aria-label')).not.toContain('overlaps');
    expect(container.querySelectorAll('.hq-calendar-conflict-mark')).toHaveLength(2);
    fireEvent.pointerDown(screen.getByRole('button', { name: /^Quiet block/ }), { pointerId: 1, button: 0, clientX: 300, clientY: y(910) });
    fireEvent.pointerMove(window, { pointerId: 1, clientX: 300, clientY: y(610) });
    const preview = container.querySelector('.hq-calendar-time-preview--move')!;
    expect(preview.hasAttribute('data-conflict')).toBe(true);
    expect(preview.getAttribute('aria-label')).toContain('overlaps another event');
    fireEvent.pointerMove(window, { pointerId: 1, clientX: 300, clientY: y(1100) });
    expect(container.querySelector('.hq-calendar-time-preview--move')?.hasAttribute('data-conflict')).toBe(false);
    fireEvent.pointerUp(window, { pointerId: 1, clientX: 300, clientY: y(1100) });
  });

  it('names each event with its day so a keyboard move across days is heard', () => {
    grid({}, [meeting], [day, next]);
    expect(screen.getByRole('button', { name: /^Planning meeting, 9:00 a\.m.–10:00 a\.m., Tuesday, Oct 20, Work$/ })).toBeTruthy();
  });

  it('offers keyboard equivalents: Alt+arrows move a day or 15 minutes, edge handles nudge by 15 minutes', async () => {
    const user = userEvent.setup();
    const { onChange, onResizeStart } = grid();
    const body = screen.getByRole('button', { name: /^Planning meeting/ });
    body.focus();
    await user.keyboard('{Alt>}{ArrowRight}{/Alt}');
    expect(onChange).toHaveBeenLastCalledWith(meeting, next, 540, false);
    await user.keyboard('{Alt>}{ArrowDown}{/Alt}');
    expect(onChange).toHaveBeenLastCalledWith(meeting, day, 555, false);
    await user.keyboard('{Alt>}{Shift>}{ArrowDown}{/Shift}{/Alt}');
    expect(onChange).toHaveBeenLastCalledWith(meeting, day, 615, true);
    screen.getByRole('button', { name: 'Resize start of Planning meeting' }).focus();
    await user.keyboard('{ArrowUp}');
    expect(onResizeStart).toHaveBeenLastCalledWith(meeting, day, 525);
    screen.getByRole('button', { name: 'Resize Planning meeting' }).focus();
    await user.keyboard('{ArrowUp}');
    expect(onChange).toHaveBeenLastCalledWith(meeting, day, 585, true);
    expect(onChange).toHaveBeenCalledTimes(4);
  });

  it('opens at the supplied minute, and calendarInitialMinute shows the now-line or the first event', async () => {
    const { calendarInitialMinute } = await import('../src/calendar/geometry');
    expect(calendarInitialMinute([], [next], now, 'UTC')).toBe(420);
    expect(calendarInitialMinute([], [day], now, 'UTC')).toBe(540);
    expect(calendarInitialMinute([{ ...meeting, start: 360, end: 400 }], [next, day], now, 'UTC')).toBe(300);
    render(<TimeGrid days={[day]} events={[]} zone="UTC" now={now} onChange={vi.fn()} onAnnounce={vi.fn()} initialMinute={600} />);
    expect(screen.getByRole('region', { name: 'Calendar hours' }).scrollTop).toBe(480);
  });

  it('says whose zone the times are in', () => {
    grid({ zoneLabel: "Your computer's time zone: UTC" });
    expect(screen.getByText(/^Your computer's time zone: UTC\./)).toBeTruthy();
  });
});

describe('time grid stylesheet', () => {
  const css = readFileSync('packages/hq-ui/src/calendar/calendar.css', 'utf8');
  it('measures its own width and shrinks the hour gutter and day columns so a week fits a 760px window', () => {
    expect(css).toMatch(/\.hq-calendar-time-grid \{[^}]*container: hq-time-grid \/ inline-size/u);
    expect(css).toMatch(/@container hq-time-grid \(max-width: 660px\) \{[^}]*\.hq-calendar-time-head \{ grid-template-columns: 72px repeat\(var\(--hq-calendar-grid-days\), minmax\(68px, 1fr\)\)/u);
    // The narrow rule has to come after the base rules it overrides.
    expect(css.indexOf('@container hq-time-grid')).toBeGreaterThan(css.indexOf('.hq-calendar-time-rows {'));
  });
  it('opens the event under the pointer or focus to its whole title, and keeps the resize grip off short blocks until then', () => {
    expect(css).toMatch(/\.hq-calendar-time-event:not\(\[data-dragging\]\):hover \.hq-calendar-time-event-body[^{]*\{[^}]*height: auto; min-height: 100%; overflow: visible/u);
    expect(css).toMatch(/\.hq-calendar-time-event--compact \.hq-calendar-time-resize::after \{ opacity: 0;/u);
    expect(css).toMatch(/\.hq-calendar-time-event--compact:hover \.hq-calendar-time-resize::after, \.hq-calendar-time-event--compact:focus-within \.hq-calendar-time-resize::after \{ opacity: 1; \}/u);
  });
  it('uses tokens, not raw colours, and no inline styles', () => {
    expect(css).not.toMatch(/#[0-9a-f]{3,8}\b|rgba?\(|hsla?\(/iu);
    expect(css).not.toMatch(/style=/u);
  });
});
