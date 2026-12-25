import { createRoot } from 'react-dom/client';
import { parseProjectContext } from '@hq/contracts';
import { createFixturePlanner, STATUS_IDS, type Item, type Status } from '@work/core';
import { setWorkSessionPort } from '@work/nav/session';
import { WorkDomain, workSession } from '@work/nav';
import { rememberCalendarDay } from '@work/views/env';
import { addDays, plannerToday, DEFAULT_SETTINGS } from '@work/core';

const p = new URLSearchParams(location.search);
const N = Number(p.get('n') ?? 3000); const page = p.get('page') ?? 'board';
const STAMP = '2026-10-01T15:00:00.000Z';
const items: Item[] = Array.from({ length: N }, (_, i) => ({
  id: `it-${i}`, revision: 1, title: `Card number ${i}`, kind: 'idea', status: (page === 'review' ? 'inbox' : STATUS_IDS[i % 7]) as Status, motivation: null, horizon: null,
  priority: null, area: null, notes: '', next_steps: [], references: [], dates: [], position: 1024 * (i + 1), is_example: false,
  created_at: STAMP, updated_at: STAMP, archived_at: null, reviewed_at: null }));
const today = plannerToday(DEFAULT_SETTINGS);
if (p.has('dated')) items.forEach((it, i) => {
  const timed = i % 2 === 0; const h = 8 + (i % 9);
  it.status = (['considering', 'next', 'active', 'on_hold'] as Status[])[i % 4]!;
  it.dates = [{ id: `d-${i}`, kind: 'target', precision: 'day', value: addDays(today, (i * 37) % 361 - 180), time: timed ? `${String(h).padStart(2, '0')}:00` : null, end_time: timed ? `${String(h).padStart(2, '0')}:45` : null, tz: timed ? 'America/New_York' : null, note: '' }];
});
if (p.has('mode')) rememberCalendarDay(today, p.get('mode') as 'week');
setWorkSessionPort(createFixturePlanner({ items }).port);
const context = parseProjectContext({ id: 'bench', name: 'Bench' })!;
const frame = () => new Promise<void>((r) => { const c = new MessageChannel(); requestAnimationFrame(() => { c.port1.onmessage = () => r(); c.port2.postMessage(0); }); });
const med = (a: number[]) => [...a].sort((x, y) => x - y)[a.length >> 1]!;
(async () => {
  await workSession('bench').store.load();
  const t0 = performance.now();
  createRoot(document.getElementById('root')!).render(<WorkDomain context={context} destination={page} appearance="light" navigate={() => {}} desktop={{ platform: 'browser', versions: { electron: null } } as never} pollMs={3_600_000} />);
  while (!document.querySelector(p.get('sel') ?? (page === 'review' ? '[data-triage]' : '[data-card-id]'))) await frame();
  await frame(); const mount = performance.now() - t0;
  await new Promise((r) => setTimeout(r, 1500));
  const input = document.querySelector<HTMLInputElement>('.wd-capture input')!;
  input.focus();
  const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!;
  const script: number[] = []; const paint: number[] = [];
  for (let i = 0; i < 9; i++) {
    const t = performance.now();
    set.call(input, 'abcdefghi'.slice(0, i + 1)); input.dispatchEvent(new Event('input', { bubbles: true }));
    script.push(performance.now() - t); await frame(); paint.push(performance.now() - t);
    await new Promise((r) => setTimeout(r, 50));
  }
  const polls: number[] = [];
  for (let i = 0; i < 5; i++) { const t = performance.now(); await workSession('bench').store.poll(); await frame(); polls.push(performance.now() - t); await new Promise((r) => setTimeout(r, 50)); }
  const writes: number[] = [];
  if (page === 'board') for (let i = 0; i < 5; i++) { const t = performance.now(); await workSession('bench').store.patch('it-10', { title: 'Renamed ' + i }); await frame(); writes.push(performance.now() - t); await new Promise((r) => setTimeout(r, 50)); }
  const pre = document.createElement('pre'); pre.id = 'out';
  pre.textContent = JSON.stringify({ n: N, page, mode: p.get('mode') ?? undefined, cards: document.querySelectorAll('[data-card-id],[data-triage]').length, mount: Math.round(mount), keyScriptMs: Math.round(med(script)), keyToPaintMs: Math.round(med(paint)), pollMs: Math.round(med(polls)), writeMs: writes.length ? Math.round(med(writes)) : undefined });
  document.body.append(pre); await fetch('/result', { method: 'POST', body: pre.textContent });
})();
