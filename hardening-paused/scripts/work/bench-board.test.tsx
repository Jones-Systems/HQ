import { act, cleanup, render } from '@testing-library/react';
import { Profiler } from 'react';
import { afterEach, it } from 'vitest';
import { STATUS_IDS, type Status } from '../../core';
import { boardColumns, moveMenuEntries } from '../moves';
import { Host } from './host';
import { item, setup } from './fixtures';
afterEach(cleanup);
const make = (n: number) => Array.from({ length: n }, (_, i) => item(`it-${i}`, `Card ${i}`, STATUS_IDS[i % 7] as Status, 1024 * (i + 1)));
it('bench', async () => {
  for (const n of [300, 1000, 3000]) {
    const columns = boardColumns(make(n));
    const t = performance.now();
    for (const s of STATUS_IDS) for (const it of columns[s]) moveMenuEntries(columns, it.id);
    console.log(`moveMenuEntries for all ${n} cards: ${(performance.now() - t).toFixed(0)} ms`);
  }
  for (const n of [300, 1000, 3000]) {
    const h = await setup({ items: make(n) });
    const spy: number[] = [];
    const ui = render(<Profiler id="b" onRender={(_i, _p, actual) => { spy.push(actual); }}><Host store={h.store} feedback={h.feedback} /></Profiler>);
    const first = spy.reduce((a, b) => a + b, 0); spy.length = 0;
    const t = performance.now();
    await act(async () => { await h.store.poll?.(); });
    const wall = performance.now() - t;
    console.log(`${n} cards: mount ${first.toFixed(0)} ms react; one idle poll ${spy.length} commits, ${spy.reduce((a, b) => a + b, 0).toFixed(0)} ms react, ${wall.toFixed(0)} ms wall`);
    spy.length = 0;
    const card = ui.container.querySelectorAll<HTMLElement>('[data-card-id]')[3]!;
    const f = performance.now();
    await act(async () => { card.focus(); });
    console.log(`${n} cards: focus one card ${spy.length} commits, ${spy.reduce((a, b) => a + b, 0).toFixed(0)} ms react, ${(performance.now() - f).toFixed(0)} ms wall`);
    ui.unmount();
  }
}, 280_000);
