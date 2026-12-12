import { useMemo, useState, type KeyboardEvent } from 'react';
import { Button, Menu, useListMotion } from '@hq/ui';
import {
  DATE_KIND_IDS, DATE_KIND_LABEL, dateState, formatDay, formatTime, matchesFilters, type ItemPatch,
} from '../core';
import { undoLatest } from '../board/actions';
import { DoneButton, PageHeader } from '../theme';
import { isPending, isTyping, planningBlock, planningPause, rememberCalendarDay, useEnv, useRemembered } from './env';
import { DateChip, ItemRow, ViewHint } from './parts';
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

export function PlanWeekView() {
  const env = useEnv();
  const [offset, setOffset] = useRemembered('week.offset', 0);
  const [editor, setEditor] = useState<ScheduleTarget | null>(null);
  const board = useMemo(() => planBoard(env.state.items.filter((it) => matchesFilters(it, env.filters)), env.settings, env.today, offset),
    [env.state.items, env.filters, env.settings, env.today, offset]);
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
    const restoreFocus = node(card)?.contains(document.activeElement);
    const ok = await env.run(env.store.patch(item.id, patch, item.revision), `${badge} · “${item.title}”.`);
    requestAnimationFrame(() => {
      const destination = node(card, zone) ?? node(card);
      if (restoreFocus && document.activeElement === document.body) destination?.focus();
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
    if (event.target !== event.currentTarget || event.ctrlKey || event.metaKey || event.repeat) return;
    if (event.key === 'Enter' && !event.altKey && env.openItem) {
      event.preventDefault(); env.openItem(card.item.id); return;
    }
    if (event.key.toLowerCase() === 'p' && !event.altKey) {
      event.preventDefault(); event.stopPropagation(); event.currentTarget.querySelector<HTMLButtonElement>('.wv-plan-menu button')?.click(); return;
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
    return <div key={cardKey(card)} className="wv-plan-card" tabIndex={0} data-plan-item={item.id} data-plan-date={entry?.id}
      data-hq-motion-key={cardKey(card)} onPointerDown={(event) => { if (!reason) beginPointer(event, card); }}
      onClickCapture={suppressDragClick} onKeyDown={(event) => key(event, card)}>
      <ItemRow item={item} />
      <div className="wv-plan-actions">
        <DoneButton label={`Mark “${item.title}” done`} disabled={Boolean(reason)}
          onDone={() => { if (!planningBlock(env.store.getState(), item)) void env.run(env.store.move(item.id, 'done', { place: 'top' }), `Moved “${item.title}” to Done.`); }} />
        {entry && <Menu size="sm" variant="ghost" trigger={DATE_KIND_LABEL[entry.kind]} triggerLabel={`Date kind for “${item.title}”`}
          items={DATE_KIND_IDS.map((kind) => ({
            id: kind, label: DATE_KIND_LABEL[kind], checked: kind === entry.kind, disabled: Boolean(reason),
            onSelect: () => {
              const patch = kindChange(card, kind);
              if (patch) void save(card, entry.precision === 'week' ? 'week' : entry.value, patch, `Changed date kind to ${DATE_KIND_LABEL[kind]}`);
            },
          }))} />}
        {!entry && item.dates.length > 0 && <DateChip entry={item.dates[0]!} state={dateState(item.dates[0]!, env.today, true)} />}
        {(entry ? dateState(entry, env.today, true) === 'overdue' : overdue(item, env.today)) && <span className="wv-overlap">Overdue deadline</span>}
        {entry && board.conflicts.has(entry) && <span className="wv-overlap">Time overlap</span>}
        <Button size="sm" variant="ghost" title={reason ?? (entry?.tz || 'Choose a day, time and date kind')}
          disabled={Boolean(reason)} aria-label={`${entry?.time ? 'Edit time' : 'Set time'} for “${item.title}”`}
          onClick={() => edit(card)}>{clock}{entry?.tz && entry.tz !== env.settings.default_tz && ` · ${entry.tz_abbr ?? entry.tz}`}</Button>
        <span className="wv-plan-menu"><Menu size="sm" trigger="Plan for…" triggerLabel={`Plan “${item.title}” for…`}
          items={reason ? [{ id: 'paused', label: reason, disabled: true, onSelect: () => {} }] : [
            { id: 'edit', label: 'Choose date, time & kind…', onSelect: () => edit(card) },
            ...zones.flatMap((zone) => {
              const drop = planDrop(card, zone, board.weekValue);
              if (!drop) return [];
              return [{ id: zone, label: zone === 'backlog' ? `Remove this ${DATE_KIND_LABEL[entry!.kind].toLowerCase()}`
                : zone === 'week' && entry?.time ? 'This week, clear day & time'
                : entry?.precision === 'week' ? `Pin to ${label(zone)}` : label(zone), onSelect: () => move(card, zone) }];
            }),
          ]} /></span>
      </div>
    </div>;
  };
  const capture = (z: string) => env.capture && <Button size="sm" variant="ghost" aria-label={`Capture for ${label(z)}`}
    title={`New item · ${label(z)}`} onClick={() => env.capture!(z === 'backlog' ? {} : {
      date: { kind: 'target', precision: z === 'week' ? 'week' : 'day', value: z === 'week' ? board.weekValue : z },
    })}>+</Button>;
  const backlog = board.zones.backlog!;
  return <section className="wv-week" aria-labelledby="wv-week-title" onKeyDown={(event) => {
    if (event.defaultPrevented || event.altKey || event.metaKey || event.ctrlKey || event.shiftKey || event.repeat || isTyping(event.target)
      || !event.currentTarget.contains(event.target as Node)) return;
    switch (event.key.toLowerCase()) {
      case 'pageup': setOffset(offset - 1); break;
      case 'pagedown': setOffset(offset + 1); break;
      case 't': setOffset(0); break;
      case 'w': if (!env.navigate) return; openHours(target, 'week'); break;
      default: return;
    }
    event.preventDefault();
  }}>
    <PageHeader title={PLAN_WEEK_TITLE} titleId="wv-week-title"
      meta={`Week of ${formatDay(board.start)} – ${formatDay(board.days[6]!)} · ${zones.slice(1).reduce((n, z) => n + board.zones[z]!.length, 0)} planned${board.overdueCount ? ` · Overdue deadlines ${board.overdueCount}` : ''}`}
      actions={<>
        {env.state.undo.length > 0 && <Button size="sm" variant="ghost" aria-label="Undo last change" aria-keyshortcuts="Control+Z Meta+Z"
          onClick={() => void undoLatest(env.store, env.feedback)}>Undo</Button>}
        <div className="wk-seg" role="group" aria-label="Week range">
          <button type="button" className="wk-seg-item" aria-keyshortcuts="PageUp" aria-label="Previous week" onClick={() => setOffset(offset - 1)}>‹</button>
          <button type="button" className="wk-seg-item" aria-keyshortcuts="T" onClick={() => setOffset(0)}>This week</button>
          <button type="button" className="wk-seg-item" aria-keyshortcuts="PageDown" aria-label="Next week" onClick={() => setOffset(offset + 1)}>›</button>
        </div>
        {env.navigate && <Button size="sm" aria-keyshortcuts="W" title="Show these hours in Calendar (W)" onClick={() => openHours(target, 'week')}>View hours</Button>}
      </>} />
    <ViewHint>Drag a card to a day or use Plan for… (P). Alt+←/→ moves a day. Times use {env.settings.default_tz} unless marked.</ViewHint>
    <div ref={root} className="wv-week-board">
      <section className="wv-week-zone wv-week-backlog" aria-label="Backlog" data-plan-zone="backlog">
        <h3>Backlog <span className="wv-count">{backlog.length}</span>{capture('backlog')}</h3>
        <p className="hq-meta">Drop here to remove a date.</p>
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
          <h3>{env.navigate && z !== 'week' ? <button className="wv-link" type="button" title="Double-click or press Enter to open Day"
            onDoubleClick={() => openHours(z, 'day')} onClick={(event) => { if (event.detail === 0) openHours(z, 'day'); }} onKeyDown={(event) => {
              if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); openHours(z, 'day'); }
            }}>{label(z)}</button> : label(z)}
            {z === env.today && ' · Today'} <span className="wv-count">{board.zones[z]!.length}</span>{capture(z)}</h3>
          <div className="wv-week-items">{board.zones[z]!.length ? board.zones[z]!.map(renderCard)
            : <span className="hq-meta">{z === 'week' ? 'Drop here to keep the week only' : 'Drop a card here'}</span>}</div>
        </section>)}
      </div>
    </div>
    {editor && <ScheduleDialog target={editor} onClose={() => setEditor(null)}
      onSave={(patch, day) => void save(editor, day, patch, `Scheduled for ${formatDay(day)}`)} />}
  </section>;
}
