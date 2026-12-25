import { open } from './lib-canvas.mjs';
import { center } from './cdp.mjs';
const c = await open('review/annotations'); const { p } = c;
try {
  await p.shot(process.argv[2] ?? '/tmp/claude-0/s/438329747010/scratchpad/design-boards/cdp/annot.png');
  console.log(await p.evaluate(`[...document.querySelectorAll('button')].map(b => (b.getAttribute('aria-label') ?? b.textContent).trim()).join(' | ')`));
  console.log(await p.evaluate(`(() => { const s = document.querySelector('[data-testid="annotation-overlay"]'); if (!s) return 'no overlay'; const r = s.getBoundingClientRect(); return JSON.stringify([r.x, r.y, r.width, r.height, s.style.pointerEvents]); })()`));
} finally { await c.close(); }
