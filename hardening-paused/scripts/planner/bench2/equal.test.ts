import { writeFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import * as base from '/tmp/claude-0/s/438329747010/scratchpad/planner/bench2/gen/base';
import * as fast from '/tmp/claude-0/s/438329747010/scratchpad/planner/bench2/gen/fast';
import * as once from '/tmp/claude-0/s/438329747010/scratchpad/planner/bench2/gen/once';
import { EMPTY_FILTERS, STATUS_IDS, type Status } from '../../core';
import { item } from './fixtures';
const log: string[] = [];
let seed = 7; const rnd = (n: number) => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return (seed >> 8) % n; };
it('same entries for every card', () => {
  for (const [name, impl] of [['fast', fast], ['once', once]] as const) {
    const c = { cards: 0, boards: 0, empty: 0, filtered: 0, missing: 0, dupSame: 0, dupSameDiff: 0, dupCross: 0, dupCrossDiff: 0, diff: 0 };
    for (let r = 0; r < 1500; r++) {
      const n = rnd(14); const list = Array.from({ length: n }, (_, i) => item(`c-${i}`, `C ${i}`, STATUS_IDS[rnd(7)] as Status, 1024 * (rnd(6) + 1), { motivation: (['need', 'want', null] as const)[rnd(3)]!, archived_at: rnd(8) === 0 ? '2026-10-01T00:00:00.000Z' : null }));
      const filters = rnd(2) ? { ...EMPTY_FILTERS, motivation: 'want' as const } : EMPTY_FILTERS;
      const columns = base.boardColumns(list, filters); c.boards++; if (filters !== EMPTY_FILTERS) c.filtered++; if (STATUS_IDS.some((s) => !columns[s].length)) c.empty++;
      for (const it of list) { const a = base.moveMenuEntries(columns, it.id), b = impl.moveMenuEntries(columns, it.id); c.cards++; if (!STATUS_IDS.some((s) => columns[s].some((x) => x.id === it.id))) c.missing++; if (JSON.stringify(a) !== JSON.stringify(b)) c.diff++; }
      expect(impl.moveMenuEntries(columns, 'nowhere')).toEqual(base.moveMenuEntries(columns, 'nowhere'));
      if (n > 1) { // one card listed twice, in the same column and in two columns
        const s = list[0]!; for (const [k, twin] of [['dupSame', { ...s, position: 999_999 }], ['dupCross', { ...s, status: STATUS_IDS[(STATUS_IDS.indexOf(s.status) + 3) % 7]! }]] as const) {
          const cols = base.boardColumns([...list, twin]); if (!STATUS_IDS.some((x) => cols[x].some((y) => y.id === s.id))) continue; c[k]++;
          for (const it of list) if (JSON.stringify(base.moveMenuEntries(cols, it.id)) !== JSON.stringify(impl.moveMenuEntries(cols, it.id))) { c[`${k}Diff`]++; break; } } }
    }
    log.push(name + ' ' + JSON.stringify(c)); expect(c.diff).toBe(0);
  }
  for (const n of [300, 1000, 3000]) { const columns = base.boardColumns(Array.from({ length: n }, (_, i) => item(`it-${i}`, `Card ${i}`, STATUS_IDS[i % 7] as Status, 1024 * (i + 1))));
    log.push(`${n} cards, every menu: ` + (['base', 'fast', 'once'] as const).map((k) => { const m = { base, fast, once }[k].moveMenuEntries; const cols = { ...columns }; const t = performance.now(); for (const s of STATUS_IDS) for (const x of cols[s]) m(cols, x.id); return `${k} ${(performance.now() - t).toFixed(1)} ms`; }).join(', ')); }
  writeFileSync('/tmp/claude-0/s/438329747010/scratchpad/planner/bench2/equal.txt', log.join('\n') + '\n');
}, 60_000);
