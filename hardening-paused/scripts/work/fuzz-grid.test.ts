import { appendFileSync } from 'node:fs';
import { it } from 'vitest';
import { addDays, type Item, type PlanningDate } from '../../core';
import { displayedInterval, gridDatePatch, gridStartPatch, layoutTimedEntries } from '../time-grid';
import { minuteClock } from '../moves';
import { viewItems } from '../fixtures';
const ZONES = ['America/New_York', 'Europe/London', 'Asia/Kolkata', 'Australia/Lord_Howe', 'Pacific/Auckland', 'America/St_Johns', 'UTC'];
let seed = 12345; const rnd = (n: number) => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed % n; };
const DAYS = ['2026-03-07', '2026-03-08', '2026-03-28', '2026-03-29', '2026-10-24', '2026-10-25', '2026-10-31', '2026-11-01', '2026-04-04', '2026-04-05', '2026-10-03', '2026-10-04', '2026-06-15'];
it('fuzz', () => {
  const out: Record<string, number> = {}; const ex: Record<string, string> = {};
  const hit = (k: string, e: unknown) => { out[k] = (out[k] ?? 0) + 1; ex[k] ??= JSON.stringify(e); };
  for (let i = 0; i < 40000; i++) {
    const zone = ZONES[rnd(ZONES.length)]!; const display = ZONES[rnd(ZONES.length)]!;
    const s = rnd(92) * 15; const d = 15 * (1 + rnd(8)); if (s + d >= 1440) continue;
    const timedEnd = rnd(4) > 0;
    const entry = { id: 'date-1', kind: 'event', precision: 'day', value: DAYS[rnd(DAYS.length)]!, time: minuteClock(s), end_time: timedEnd ? minuteClock(s + d) : null, tz: zone, note: '' } as PlanningDate;
    const item = { ...viewItems()[0]!, dates: [entry] } as Item;
    const shown = displayedInterval(entry, display); if (!shown) { hit('unshown', entry); continue; }
    const day = addDays(shown.day, rnd(3) - 1); const minute = rnd(96) * 15;
    const moved = gridDatePatch(item, entry, day, minute, display);
    if (moved) { const n = moved.dates![0] as PlanningDate; const v = displayedInterval(n, display);
      if (!v) hit('move-unshowable', { entry, day, minute, display, n });
      else { if (v.day !== day || v.start !== minute) hit('move-wrong-place', { entry, day, minute, display, n, v }); if (v.elapsed !== shown.elapsed) hit('move-changes-length', { entry, day, minute, display, n, was: shown.elapsed, now: v.elapsed }); }
      hit('move-ok', 0);
    } else hit('move-null', 0);
    const endDay = shown.endDay; const rs = gridDatePatch(item, entry, endDay, minute, display, true);
    if (rs) { const v = displayedInterval(rs.dates![0] as PlanningDate, display)!; if (v.end !== minute || v.endDay !== endDay || v.start !== shown.start) hit('resize-wrong', { entry, endDay, minute, display, v, shown }); hit('resize-ok', 0); }
    const st = gridStartPatch(item, entry, shown.day, minute, display);
    if (st) { const v = displayedInterval(st.dates![0] as PlanningDate, display)!; if (v.start !== minute || v.day !== shown.day || v.end !== shown.end) hit('start-wrong', { entry, day: shown.day, minute, display, v, shown }); hit('start-ok', 0); }
    const placed = layoutTimedEntries([{ item, entry }], shown.day, display);
    if (placed.length !== 1 || placed[0]!.start !== shown.start) hit('layout-lost', { entry, display, shown, placed: placed.map((p) => [p.start, p.end]) });
  }
  appendFileSync(process.env.OUT!, JSON.stringify(out, null, 1) + '\n' + Object.entries(ex).filter(([, v]) => v !== '0').map(([k, v]) => `${k}: ${v}`).join('\n') + '\n');
}, 100_000);
