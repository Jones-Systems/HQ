import { useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { Button, Menu, Popover, useListMotion } from '@hq/ui';
import {
  DATE_KIND_IDS, DATE_KIND_LABEL, dateState, formatDay, formatTime, matchesFilters, type ItemPatch,
} from '../core';
import { undoLatest } from '../board/actions';
import { DateKindIcon, DoneButton, PageHeader } from '../theme';
import { isPending, isTyping, planningBlock, planningPause, rememberCalendarDay, useEnv, useRemembered } from './env';
import { DateChip, DateRangeControls, ItemRow } from './parts';
import { weekTitle } from './time-grid';
import { adjacentDay, kindChange, overdue, planBoard, planDrop, type PlanCard } from './plan-week-model';
import { usePlanDrag } from './plan-week-drag';
import { settleInto, shake } from './calendar-motion';
import { ScheduleDialog, type ScheduleTarget } from './ScheduleDialog';
import './plan-week.css';

export const PLAN_WEEK_TITLE = 'Weekly plan';
const cardKey = (card: PlanCard) => `${card.item.id}:${card.entry?.id ?? 'backlog'}`;
const groups = ['Overdue deadlines', 'Now', 'Next', 'Active', 'Considering', 'Inbox captures'] as const;
function backlogGroup({ item }: PlanCard, today: string) {
  if (item.status === 'inbox') return 'Inbox captures';
  if (overdue(item, today)) return 'Overdue deadlines';
  if (item.horizon === 'now') return 'Now';
  return item.status === 'next' ? 'Next' : item.status === 'active' ? 'Active' : 'Considering';
}

// The week has its own scroll area. Reveal a saved date there without
// moving the surrounding workspace or taking focus from the next action.
function revealDate(row: HTMLElement) {
  const days = row.closest<HTMLElement>('.wv-week-days');
  if (!days) return;
  const board = days.closest('.wv-week-board');
  const canFollow = () => row.isConnected && days.contains(row) && !row.closest('[inert], [hidden], [data-wk-dragging]')
    && (!board?.contains(document.activeElement) || row.contains(document.activeElement));
  if (!canFollow()) return;
  const reveal = () => {
    const area = days.getBoundingClientRect();
    const card = row.getBoundingClientRect();
    let target = card;
    if (card.height > area.height) {
      const focus = document.activeElement;
      const part = focus && focus !== row && row.contains(focus) ? focus : row.querySelector('.wv-plan-actions');
      target = part?.getBoundingClientRect() ?? card;
    }
    if (target.top < area.top || target.height > area.height) days.scrollTop += target.top - area.top;
    else if (target.bottom > area.bottom) days.scrollTop += target.bottom - area.bottom;
    return { top: days.scrollTop, max: days.scrollHeight - days.clientHeight };
  };
  let position = reveal();
  if (typeof ResizeObserver === 'undefined') return;

  // Collapsing history can clamp the old offset before either event arrives.
  // Only allow rounding against a changed range. Even a one-pixel scroll
  // within the original range belongs to the reader.
  const atPosition = () => {
    const top = days.scrollTop;
    if (top === position.top) return true;
    const max = days.scrollHeight - days.clientHeight;
    return max !== position.max && Math.abs(top - Math.min(position.top, max)) < 1;
  };
  let active = true;
  const stop = () => {
    if (!active) return;
    active = false;
    observer.disconnect();
    days.removeEventListener('scroll', check);
    board?.removeEventListener('focusin', check);
    delete days.dataset.followingDate;
  };
  const check = () => {
    if (active && (!canFollow() || !atPosition())) stop();
    return active;
  };
  const observer = new ResizeObserver(() => { if (check()) position = reveal(); });
  days.dataset.followingDate = '';
  days.addEventListener('scroll', check);
  board?.addEventListener('focusin', check);
  observer.observe(days);
  observer.observe(row);
  return stop;
}

export function PlanWeekView() {
  const env = useEnv();
  const [offset, setOffset] = useRemembered('week.offset', 0);
  const [editor, setEditor] = useState<ScheduleTarget | null>(null);
  const board = useMemo(() => planBoard(env.state.items.filter((it) => matchesFilters(it, env.filters)), env.settings, env.today, offset),
    [env.state.items, env.filters, env.settings, env.today, offset]);
  const follow = useRef<(() => void) | undefined>(undefined);
  const latestSave = useRef(0);
  useLayoutEffect(() => () => {
    follow.current?.();
    follow.current = undefined;
  }, [board.start]);
  const zones = ['backlog', ...board.days, 'week'];
  const root = useListMotion<HTMLDivElement>(zones.flatMap((z) => board.zones[z]!.map((c) => `${z}/${cardKey(c)}`)));
  const label = (z: string) => z === 'backlog' ? 'Backlog' : z === 'week' ? 'This week, no day' : formatDay(z, { weekday: true });
  const target = board.days.includes(env.today) ? env.today : board.start;
  const node = (card: PlanCard, zone?: string) => [...(root.current?.querySelectorAll<HTMLElement>('[data-plan-item]') ?? [])]
    .find((el) => el.dataset.planItem === card.item.id && (!zone || el.closest<HTMLElement>('[data-plan-zone]')?.dataset.planZone === zone)
      && (!card.entry || zone === 'backlog' || el.dataset.planDate === card.entry.id));
  const openHours = (day: string, mode: 'week' | 'day') => {
    if (!env.navigate) return;
    rememberCalendarDay(day, mode);
    env.navigate({ view: 'calendar' });
  };
  const edit = (card: PlanCard) => setEditor({ ...card, day: card.entry?.precision === 'day' ? card.entry.value : target, timed: true });
  const save = async (card: PlanCard, zone: string, patch: ItemPatch, badge: string, point: { x: number; y: number } | null = null) => {
    const { item } = card;
    const reason = planningBlock(env.store.getState(), item);
    if (reason) { env.announce(reason); return; }
    const week = root.current;
    const days = week?.querySelector('.wv-week-days');
    const saveId = ++latestSave.current;
    follow.current?.();
    const scroll = days?.scrollTop;
    const restoreFocus = node(card)?.contains(document.activeElement);
    const ok = await env.run(env.store.patch(item.id, patch, item.revision), `${badge} · “${item.title}”.`);
    requestAnimationFrame(() => {
      if (week !== root.current || saveId !== latestSave.current || week?.closest('[inert], [hidden], [data-wk-dragging]')) return;
      // Respect manual scrolling during a slow write. A removed or undone
      // date can have another card in view, which must not become the target.
      const destination = ok ? node(card, zone) : node(card);
      if (!destination) return;
      const moved = days?.scrollTop !== scroll;
      if (ok && !point && !moved) follow.current = revealDate(destination);
      if (restoreFocus && document.activeElement === document.body) {
        destination.focus({ preventScroll: moved || !!point || (ok && days?.contains(destination)) });
      }
      if (ok) settleInto(destination, point);
      else if (!isPending(env.store.getState(), item.id)) shake(destination);
    });
  };
  const move = (card: PlanCard, zone: string, point: { x: number; y: number } | null = null) => {
    const result = planDrop(card, zone, board.weekValue);
    if (!result) { env.announce('No planning change'); shake(node(card)); return; }
    void save(card, zone, result.patch, result.badge, point);
  };
  const { beginPointer, suppressDragClick } = usePlanDrag(board.start, move, (card, zone) => planDrop(card, zone, board.weekValue)?.badge ?? 'No planning change');
  const key = (event: KeyboardEvent<HTMLDivElement>, card: PlanCard) => {
    const row = event.currentTarget;
    if (event.defaultPrevented || event.ctrlKey || event.metaKey || event.shiftKey || event.nativeEvent.isComposing
      || (event.target !== row && event.target !== row.querySelector('.wv-row .wv-link'))) return;
    if (!event.altKey && ['ArrowDown', 'ArrowUp'].includes(event.key)) {
      event.preventDefault();
      const cards = [...(root.current?.querySelectorAll<HTMLElement>('[data-plan-item]') ?? [])];
      cards[cards.indexOf(row) + (event.key === 'ArrowDown' ? 1 : -1)]?.focus();
      return;
    }
    if (event.repeat) {
      if (event.altKey && ['ArrowLeft', 'ArrowRight'].includes(event.key)) event.preventDefault();
      return;
    }
    if (event.key === 'Enter' && !event.altKey && env.openItem && event.target === row) {
      event.preventDefault(); env.openItem(card.item.id); return;
    }
    if (event.key.toLowerCase() === 'p' && !event.altKey) {
      event.preventDefault(); event.stopPropagation(); row.querySelector<HTMLButtonElement>('.wv-plan-menu button')?.click(); return;
    }
    if (event.key.toLowerCase() === 's' && !event.altKey) {
      event.preventDefault();
      const reason = planningBlock(env.store.getState(), card.item);
      if (reason) env.announce(reason);
      else edit(card);
      return;
    }
    if (!event.altKey || !['ArrowLeft', 'ArrowRight'].includes(event.key)) return;
    event.preventDefault(); event.stopPropagation();
    const day = card.entry?.precision === 'day' ? adjacentDay(card.entry.value, event.key === 'ArrowRight' ? 1 : -1, board.days)
      : event.key === 'ArrowRight' ? target : undefined;
    if (day) move(card, day);
    else env.announce('Edge of the shown week. Use Plan for to choose another day.');
  };
  const renderCard = (card: PlanCard) => {
    const { item, entry } = card;
    const reason = planningPause(env.state, item.id);
    const clock = entry?.time ? `${formatTime(entry.time)}${entry.end_time ? ` – ${formatTime(entry.end_time)}` : ''}` : 'Set time';
    const displayDate = entry ?? item.dates.find((date) => dateState(date, env.today, true) === 'overdue') ?? item.dates[0];
    const dateStatus = displayDate && dateState(displayDate, env.today, true);
    const late = dateStatus === 'overdue';
    return <div key={cardKey(card)} className="wv-plan-card" tabIndex={0} data-plan-item={item.id} data-plan-date={entry?.id}
      role="group" aria-label={item.title} aria-keyshortcuts="P S ArrowUp ArrowDown Alt+ArrowLeft Alt+ArrowRight"
      data-paused={reason ? '' : undefined} data-overdue={late ? '' : undefined}
      data-hq-motion-key={cardKey(card)} onPointerDown={(event) => { if (!reason) beginPointer(event, card); }}
      onClickCapture={suppressDragClick} onKeyDown={(event) => key(event, card)}
      onClick={(event) => {
        if (!(event.target as Element).closest('button, [role="menu"]')) env.openItem?.(item.id);
      }}>
      <div className="wv-plan-title">
        <DoneButton label={`Mark “${item.title}” done`} disabled={Boolean(reason)}
          onDone={() => { if (!planningBlock(env.store.getState(), item)) void env.run(env.store.move(item.id, 'done', { place: 'top' }), `Moved “${item.title}” to Done.`); }} />
        <ItemRow item={item} />
      </div>
      <div className="wv-plan-actions">
        {entry && <Menu size="sm" variant="ghost" className="wv-plan-kind"
          trigger={<span className={`wk-chip wk-chip--${entry.kind}`}><DateKindIcon kind={entry.kind} />{DATE_KIND_LABEL[entry.kind]}</span>}
          triggerLabel={`Date kind for “${item.title}”`}
          items={DATE_KIND_IDS.map((kind) => ({
            id: kind, label: DATE_KIND_LABEL[kind], checked: kind === entry.kind, disabled: Boolean(reason),
            onSelect: () => {
              const patch = kindChange(card, kind);
              if (patch) void save(card, entry.precision === 'week' ? 'week' : entry.value, patch, `Changed date kind to ${DATE_KIND_LABEL[kind]}`);
            },
          }))} />}
        {!entry && displayDate && dateStatus && <DateChip entry={displayDate} state={dateStatus} />}
        {entry && late && <span className="wv-plan-late">Overdue</span>}
        {entry && board.conflicts.has(entry) && <span className="wv-overlap">Time overlap</span>}
        <Button size="sm" variant="ghost" className="wv-plan-time" title={reason ?? `Choose a day, time and date kind (S) · ${entry?.tz || env.settings.default_tz}`}
          disabled={Boolean(reason)} aria-label={`${entry?.time ? 'Edit time' : 'Set time'} for “${item.title}”`}
          onClick={() => edit(card)}>
          <svg className="work-icon" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></svg>
          {clock}{entry?.tz && entry.tz !== env.settings.default_tz && ` · ${entry.tz_abbr ?? entry.tz}`}
        </Button>
        <Menu size="sm" align="end" variant="ghost" className="wv-plan-menu" trigger="Plan for…" triggerLabel={`Plan “${item.title}” for…`}
          items={reason ? [{ id: 'paused', label: reason, disabled: true, onSelect: () => {} }] : [
            { id: 'edit', label: 'Choose date, time & kind…', onSelect: () => edit(card) },
            ...zones.flatMap((zone) => {
              const drop = planDrop(card, zone, board.weekValue);
              if (!drop) return [];
              return [{ id: zone, label: zone === 'backlog' ? `Remove this ${DATE_KIND_LABEL[entry!.kind].toLowerCase()}`
                : zone === 'week' && entry?.time ? 'This week, clear day & time'
                : entry?.precision === 'week' ? `Pin to ${label(zone)}` : label(zone), onSelect: () => move(card, zone) }];
            }),
          ]} />
      </div>
    </div>;
  };
  const seed = (z: string) => env.capture?.(z === 'backlog' ? {} : {
    date: { kind: 'target', precision: z === 'week' ? 'week' : 'day', value: z === 'week' ? board.weekValue : z },
  });
  const capture = (z: string) => env.capture && <Button size="sm" variant="ghost" className="wv-plan-add"
    aria-label={`Capture for ${label(z)}`} title={`New item · ${label(z)}`} onClick={() => seed(z)}>+</Button>;
  const backlog = board.zones.backlog!;
  const planned = zones.slice(1).reduce((n, z) => n + board.zones[z]!.length, 0);
  return <section className="wv-week" aria-labelledby="wv-week-title" onKeyDown={(event) => {
    if (event.defaultPrevented || event.altKey || event.metaKey || event.ctrlKey || event.shiftKey || event.repeat || isTyping(event.target)
      || !event.currentTarget.contains(event.target as Node) || (event.target as Element).closest('[role="menu"]')) return;
    switch (event.key.toLowerCase()) {
      case 'pageup': setOffset(offset - 1); break;
      case 'pagedown': setOffset(offset + 1); break;
      case 't': setOffset(0); break;
      case 'w': if (!env.navigate) return; openHours(target, 'week'); break;
      default: return;
    }
    event.preventDefault();
  }}>
    <PageHeader title={<span className="wv-sr">{PLAN_WEEK_TITLE}</span>} titleId="wv-week-title"
      meta={<span className="wv-week-summary" aria-live="polite" aria-atomic="true">
        <strong><span className="wv-sr">Week of </span>{weekTitle(board.days)}</strong>
        <span>{planned} planned</span>
        {board.overdueCount > 0 && <span className="wv-plan-late">{board.overdueCount} overdue</span>}
      </span>}
      actions={<>
        {env.state.undo.length > 0 && <Button size="sm" variant="ghost" aria-label="Undo last change" aria-keyshortcuts="Control+Z Meta+Z"
          onClick={() => void undoLatest(env.store, env.feedback)}>Undo</Button>}
        <DateRangeControls label="Week range" previous="Previous week" next="Next week" home="This week"
          step={(delta) => setOffset(offset + delta)} reset={() => setOffset(0)} />
        {env.navigate && <Button size="sm" aria-keyshortcuts="W" title="Show these hours in Calendar (W)" onClick={() => openHours(target, 'week')}>View hours</Button>}
        <Popover label="Weekly planning shortcuts" placement="bottom-end" className="wv-week-help"
          trigger={<Button size="sm" variant="ghost" aria-label="Weekly planning shortcuts" title="Weekly planning shortcuts">?</Button>}>
          <strong>Plan the week</strong>
          <p>Drag a card to a day. Drop it in Backlog to remove that date, or in “This week, no day” to clear the day and time.</p>
          {env.openItem && <p>Open a card for details.{env.navigate && ' Double-click a day to see its hours.'}</p>}
          <p>Times use {env.settings.default_tz} unless marked.</p>
          <dl>
            <dt>↑ / ↓</dt><dd>Focus another card</dd>
            <dt>P</dt><dd>Plan for…</dd>
            <dt>S</dt><dd>Set or edit time</dd>
            <dt>Alt + ← / →</dt><dd>Move one day</dd>
            <dt>Esc</dt><dd>Cancel a drag</dd>
            <dt>Page Up / Down</dt><dd>Change weeks</dd>
            <dt>T</dt><dd>Return to this week</dd>
            {env.navigate && <><dt>Enter</dt><dd>Open a card or day</dd><dt>W</dt><dd>View hours</dd></>}
            {env.capture && env.navigate && <><dt>Shift + Enter</dt><dd>Capture on a focused day</dd></>}
          </dl>
        </Popover>
      </>} />
    <div key={board.start} ref={root} className="wv-week-board" data-plan-week={board.start} data-backlog-empty={backlog.length === 0 || undefined}>
      <section className="wv-week-zone wv-week-backlog" aria-label="Backlog" data-plan-zone="backlog">
        <h3>Backlog <span className="wv-count">{backlog.length}</span>{capture('backlog')}</h3>
        {!backlog.length && <p className="wv-muted">No other open items.</p>}
        {groups.map((group) => {
          const cards = backlog.filter((card) => backlogGroup(card, env.today) === group);
          return cards.length > 0 && <div key={group}><h4>{group}</h4>
            {group === 'Inbox captures' && env.navigate && <Button size="sm" variant="ghost" onClick={() => env.navigate!({ view: 'review' })}>Sort in Review</Button>}
            {cards.map(renderCard)}</div>;
        })}
      </section>
      <div className="wv-week-days">
        {[...board.days, 'week'].map((z) => <section key={z}
          className={`wv-week-zone ${z === env.today ? 'is-today' : ''} ${z < env.today ? 'is-past' : ''}`} aria-label={label(z)} data-plan-zone={z}>
          <h3>{env.navigate && z !== 'week' ? <button className="wv-link" type="button" aria-current={z === env.today ? 'date' : undefined}
            title={`Double-click or press Enter to open Day${env.capture ? ' · Shift+Enter to capture' : ''}`}
            onDoubleClick={() => openHours(z, 'day')} onClick={(event) => { if (event.detail === 0) openHours(z, 'day'); }} onKeyDown={(event) => {
              if (event.altKey || event.ctrlKey || event.metaKey) return;
              if (event.shiftKey && event.key === 'Enter' && env.capture) { event.preventDefault(); if (!event.repeat) seed(z); return; }
              if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); openHours(z, 'day'); }
            }}>{label(z)}</button> : label(z)}
            {z === env.today && <span className="wv-today-label">Today</span>}
            {board.zones[z]!.length > 1 && <span className="wv-count">{board.zones[z]!.length}</span>}{capture(z)}</h3>
          <div className="wv-week-items">{board.zones[z]!.length ? board.zones[z]!.map(renderCard)
            : <span className="wv-plan-drop-hint">{z === 'week' ? 'Drop here to keep the week only' : 'Drop a card here'}</span>}</div>
        </section>)}
      </div>
    </div>
    {editor && <ScheduleDialog target={editor} onClose={() => setEditor(null)}
      onSave={(patch, day) => void save(editor, day, patch, `Scheduled for ${formatDay(day)}`)} />}
  </section>;
}
