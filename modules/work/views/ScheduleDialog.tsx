import { useState } from 'react';
import { Button, Dialog } from '@hq/ui';
import {
  DATE_KIND_IDS, DATE_KIND_LABEL, formatTime, isLive, isOpen, normalizeFields, stripDerived,
  type DateInput, type Item, type ItemPatch, type PlanningDate,
} from '../core';
import { DateKindIcon } from '../theme';
import { planningBlock, useEnv } from './env';
import { clockMinutes, DEFAULT_TIMEBOX_MINUTES, minuteClock, planningInterval } from './moves';
import { cx } from './parts';
import './schedule.css';

export interface ScheduleTarget {
  item: Item;
  entry?: PlanningDate;
  day: string;
  timed?: boolean;
}

/** Compare actual instants. A calendar can have entries owned by several different time zones. */
export function overlapsPlanning(items: readonly Item[], date: DateInput, except?: { itemId: string; dateId: string }): boolean {
  const proposed = planningInterval(date);
  if (!proposed) return false;
  return items.some((item) => isLive(item) && isOpen(item) && item.dates.some((entry) => {
    if (except && item.id === except.itemId && entry.id === except.dateId) return false;
    const other = planningInterval(entry);
    return other && proposed.start < other.end && other.start < proposed.end;
  }));
}

/** Change just the chosen date. Week-only dates become specific days only on explicit confirmation. */
export function ScheduleDialog({ target, onClose, onSave }: {
  target: ScheduleTarget;
  onClose: () => void;
  onSave: (patch: ItemPatch, day: string) => void;
}) {
  const env = useEnv();
  const { item, entry } = target;
  const [day, setDay] = useState(target.day);
  const [kind, setKind] = useState(entry?.kind ?? 'target');
  const [timed, setTimed] = useState(Boolean(target.timed || entry?.time));
  const [time, setTime] = useState(entry?.time ?? '09:00');
  const [duration, setDuration] = useState(entry?.time
    ? entry.end_time ? String(clockMinutes(entry.end_time) - clockMinutes(entry.time)) : ''
    : String(DEFAULT_TIMEBOX_MINUTES));
  const zone = entry?.tz ?? env.settings.default_tz;
  const end = clockMinutes(time) + Number(duration);
  const next: DateInput = {
    kind, precision: 'day', value: day, note: entry?.note ?? '',
    time: timed ? time : null, end_time: timed && duration ? minuteClock(end) : null, tz: timed ? zone : null,
  };
  const dates: DateInput[] = item.dates.map((d) => d.id === entry?.id ? { ...next, id: d.id } : stripDerived(d));
  if (!entry) dates.push(next);
  const patch = { dates };
  const check = normalizeFields(patch, { creating: false });
  const problem = planningBlock(env.state, item)
    ?? (!day ? 'Choose a day.' : timed && !time ? 'Choose a start time.'
      : timed && duration && (!Number.isInteger(Number(duration)) || Number(duration) < 1 || end >= 1440)
        ? 'Choose a duration that ends later on the same day, before midnight.'
        : !check.ok ? check.errors[0]?.message : null);
  const unchanged = entry && entry.kind === kind && entry.precision === 'day' && entry.value === day
    && entry.time === next.time && entry.end_time === next.end_time && entry.tz === next.tz;
  const conflict = timed && !problem && overlapsPlanning(env.state.items, next, entry ? { itemId: item.id, dateId: entry.id } : undefined);
  const submit = () => {
    if (problem || unchanged) return;
    onSave(patch, day);
    onClose();
  };

  return <Dialog open className="wk-overlay wv-schedule" onClose={onClose} title={`${entry ? 'Edit date for' : 'Schedule'} “${item.title}”`}
    description={entry?.precision === 'week' ? 'This pins the week to a specific day.' : undefined}
    actions={<><Button onClick={onClose}>Cancel</Button>
      <Button variant="primary" disabled={Boolean(problem || unchanged)} onClick={submit}>{entry ? 'Save date' : 'Schedule'}</Button></>}>
    <div className="wv-picker" onKeyDown={(event) => {
      if (event.key === 'Enter' && !event.repeat && !event.nativeEvent.isComposing
        && event.target instanceof HTMLInputElement && event.target.type !== 'checkbox') { event.preventDefault(); submit(); }
    }}>
      <label className="work-field"><span className="work-field-label">Day</span>
        <input type="date" className="work-input" value={day} onChange={(event) => setDay(event.target.value)} /></label>
      <div className="wv-picker-kinds" role="group" aria-label="Kind of date">
        {DATE_KIND_IDS.map((k) => <button key={k} type="button"
          className={cx('wk-chip', 'wv-kind-toggle', kind === k && `wk-chip--${k}`)}
          aria-pressed={kind === k} onClick={() => setKind(k)}><DateKindIcon kind={k} />{DATE_KIND_LABEL[k]}</button>)}
      </div>
      <label className="wv-check"><input type="checkbox" checked={timed} onChange={(event) => setTimed(event.target.checked)} />Set time</label>
      {timed && <>
        <div className="wv-schedule-fields">
          <label className="work-field"><span className="work-field-label">Start time</span>
            <input className="work-input" type="time" value={time} onChange={(event) => setTime(event.target.value)} /></label>
          <label className="work-field"><span className="work-field-label">Minutes</span>
            <input className="work-input" type="number" min="1" step="1" placeholder="No end time" value={duration}
              onChange={(event) => setDuration(event.target.value)} /></label>
        </div>
        <div className="wv-duration" role="group" aria-label="Duration">
          {['15', '30', '45', '60', ''].map((minutes) => (
            <Button key={minutes} size="sm" variant="ghost" aria-pressed={duration === minutes}
              onClick={() => setDuration(minutes)}>{minutes ? `${minutes} min` : 'No end time'}</Button>
          ))}
        </div>
        <span className="hq-meta" aria-live="polite">{time && !problem && <>{formatTime(time)}{next.end_time ? ` – ${formatTime(next.end_time)}` : ' · No end time'} · </>}{zone}</span>
      </>}
      {problem && <span role="alert">{problem}</span>}
      {!problem && unchanged && <span className="hq-meta">Change the date, kind or time to save.</span>}
      {conflict && <span className="wv-overlap" role="status">Overlaps another planned time. You can still schedule it.</span>}
    </div>
  </Dialog>;
}
