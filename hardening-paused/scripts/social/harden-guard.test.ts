import { appendFileSync } from 'node:fs';
import { it } from 'vitest';
import { guardSnapshot } from '../guards';
import * as guards from '../guards';
it('guard cost', () => {
  const snap = (n: number, slot: boolean) => ({ brands: [{ id: 'default', name: 'My workspace' }], runs: [], tools: [], features: ['hq-editorial-timebox-v1', 'hq-references-v1'],
    content: Array.from({ length: n }, (_, i) => ({ id: i.toString(16).padStart(32, '0'), title: `Draft ${i}`, body: 'word '.repeat(400), brand_id: 'default', channel: 'X', planned_date: '2026-10-21', planning_slot: slot ? { start: '09:15', duration_minutes: 30, timezone: 'America/New_York' } : null, links: [], archived: 0, version: 1, updated_at: '2026-10-20T00:00:00+00:00' })) });
  const fn = (guardSnapshot ?? (guards as Record<string, unknown>).guardWorkspace) as (v: unknown) => unknown;
  for (const [n, slot] of [[1000, false], [1000, true]] as const) { const v = snap(n, slot); fn(v); const t = performance.now(); const r = fn(v); appendFileSync(process.env.OUT!, `guard ${n} slots=${slot} ${(performance.now() - t).toFixed(0)} ms ok=${!!r}\n`); }
});
