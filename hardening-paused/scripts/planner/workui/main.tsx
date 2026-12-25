import { createRoot } from 'react-dom/client';
import { parseProjectContext } from '@hq/contracts';
import { createFixturePlanner, PLANNER_PORT_KEYS, PlannerPortError, type Item, type Status } from '@work/core';
import { setWorkSessionPort } from '@work/nav/session';
import { rememberCalendarDay } from '@work/views/env';
import { WorkDomain, workSession } from '@work/nav';
const p = new URLSearchParams(location.search);
const page = p.get('page') ?? 'review', lag = Number(p.get('lag') ?? 0), n = Number(p.get('n') ?? 8);
const STAMP = '2026-10-01T15:00:00.000Z';
const date = p.get('date');
const items: Item[] = Array.from({ length: n }, (_, i) => ({ id: `it-${i}`, revision: 1, title: `Capture ${i}`, kind: 'idea', status: (p.get('status') ?? 'inbox') as Status, motivation: null, horizon: null,
  priority: null, area: null, notes: '', next_steps: [], references: [], position: 1024 * (i + 1), is_example: false, created_at: STAMP, updated_at: STAMP, archived_at: null, reviewed_at: null,
  dates: date ? [{ id: `date-${i}`, kind: 'target', precision: 'day', value: date, time: p.get('time'), end_time: p.get('end'), tz: p.get('time') ? 'America/New_York' : null, note: '' }] : [] }));
const inner = createFixturePlanner({ items }).port as any;
const WRITES = new Set(['create', 'patch', 'move', 'setArchived', 'markReviewed', 'updateSettings']);
const w = window as any; w.writes = [];
w.down = false; w.fail = false;
const port: any = Object.fromEntries(PLANNER_PORT_KEYS.map((k) => [k, async (...a: any[]) => { if (w.down && !WRITES.has(k)) throw new PlannerPortError({ kind: 'unavailable', reason: 'unreachable' }); if (WRITES.has(k)) { w.writes.push([k, a[0], k === 'move' ? a[2] : a[2]?.motivation ?? a[2]?.dates?.[0]?.value ?? a[2]]); if (lag) await new Promise((r) => setTimeout(r, lag)); } return inner[k](...a); }]));
setWorkSessionPort(port);
if (p.has('mode')) rememberCalendarDay(date!, p.get('mode') as 'week');
w.snap = () => inner.snapshot(); w.store = workSession('t').store;
w.nav = [];
w.other = () => inner.patch('it-0', 1, { title: 'Renamed elsewhere' }, 'other-00000001').then(() => 'ok');
await w.store.load();
createRoot(document.getElementById('root')!).render(<WorkDomain context={parseProjectContext({ id: 't', name: 'T' })!} destination={page} appearance="light" navigate={(d: string) => { w.nav.push(d); }} desktop={{ platform: 'browser', versions: { electron: null } } as never} pollMs={3_600_000} />);
