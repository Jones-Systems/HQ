import { it } from 'vitest';
import { appendFileSync } from 'node:fs';
import { createFixturePlanner, createWorkStore, STATUS_IDS, type Item, type Status } from '..';
const STAMP = '2026-10-01T15:00:00.000Z';
const make = (n: number): Item[] => Array.from({ length: n }, (_, i) => ({ id: `it-${String(i).padStart(8, '0')}`, revision: 1, title: `Card ${i}`, kind: 'idea', status: STATUS_IDS[i % 7] as Status, motivation: null, horizon: null, priority: null, area: null, notes: '', next_steps: [], references: [], dates: [], position: 1024 * (i + 1), is_example: false, created_at: STAMP, updated_at: STAMP, archived_at: null, reviewed_at: null }));
it('bench', async () => {
  for (const n of [300, 1000, 3000]) {
    const { port } = createFixturePlanner({ items: make(n) });
    let inPort = 0; let from = 0;
    const timed = new Proxy(port, { get: (t, k) => async (...a: unknown[]) => { const s = performance.now(); try { return await (t as never as Record<string, (...x: unknown[]) => Promise<unknown>>)[k as string]!(...a); } finally { inPort += performance.now() - s; } } }) as typeof port;
    const store = createWorkStore(timed);
    await store.load();
    inPort = 0; from = performance.now(); await store.load(); const refresh = performance.now() - from - inPort;
    inPort = 0; from = performance.now(); await store.move('it-00000000', 'next', { place: 'top' }); const move = performance.now() - from - inPort;
    inPort = 0; from = performance.now(); await store.patch('it-00000001', { horizon: 'now' }); const patch = performance.now() - from - inPort;
    appendFileSync(process.env.OUT!, `${n} cards, store time outside the port: refresh ${refresh.toFixed(0)} ms, move ${move.toFixed(0)} ms, patch ${patch.toFixed(0)} ms\n`);
  }
}, 100_000);
