import { open } from './lib-canvas.mjs';
const c = await open('review/compare'); const { p } = c;
try { await p.sleep(1500); console.log(await p.evaluate(`[...new Set([...document.querySelectorAll('[class*=cmp-]')].map(e => e.className))].join(' | ')`)); await p.shot('/tmp/claude-0/s/438329747010/scratchpad/design-boards/cdp/cmp.png'); } finally { await c.close(); }
