import { open } from './lib-canvas.mjs';
const c = await open(); const { p, sel } = c;
try {
  await p.click(700, 700);
  for (const v of ['600', '8.4', '16']) {
    await c.replace('Grid size', v);
    await p.key('rawKeyDown', 'Enter', 'Enter', 13, '\r'); await p.key('keyUp', 'Enter', 'Enter', 13); await p.sleep(200);
    console.log('typed grid size', v, '-> field shows', await p.evaluate(`${sel.field('Grid size')}.value`), 'grid on canvas', await p.evaluate(`(() => { const s = getComputedStyle(document.querySelector('.hq-canvas') ?? document.querySelector('[data-hq-canvas]') ?? document.body); return document.querySelector('.hq-canvas-stage, .hq-canvas')?.getAttribute('style')?.slice(0,200) })()`));
  }
} finally { await c.close(); }
