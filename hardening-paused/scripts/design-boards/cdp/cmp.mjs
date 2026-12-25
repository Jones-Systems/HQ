import { open } from './lib-canvas.mjs';
const c = await open('review/compare', 'preview-cmp'); const { p } = c;
const tops = () => p.evaluate(`JSON.stringify([...document.querySelectorAll('.cmp-scroller')].map(e => [Math.round(e.scrollTop * 100) / 100, e.scrollHeight - e.clientHeight, Math.round(e.clientHeight)]))`);
const btns = () => p.evaluate(`[...document.querySelectorAll('.cmp-workspace button, main button')].map(b => (b.getAttribute('aria-label') ?? b.textContent).trim() + (b.getAttribute('aria-pressed') ? '=' + b.getAttribute('aria-pressed') : '')).slice(0, 40).join(' | ')`);
try {
  await p.sleep(1500); await p.evaluate(`[...document.querySelectorAll('button')].find(b => b.textContent.startsWith('Synced scroll')).click()`); await p.sleep(200); console.log(await btns()); console.log(await tops());
  await p.shot('/tmp/claude-0/s/438329747010/scratchpad/design-boards/cdp/cmp.png');
  await p.evaluate(`window.__scrolls = []; document.querySelectorAll('.cmp-scroller').forEach((e, i) => e.addEventListener('scroll', () => __scrolls.push([i, Math.round(e.scrollTop * 10) / 10])))`);
  const at = await p.evaluate(`(() => { const r = document.querySelector('.cmp-scroller').getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + Math.min(r.height, 300) / 2 }; })()`);
  const wheel = async (dy) => { await p.send('Input.dispatchMouseEvent', { type: 'mouseWheel', x: at.x, y: at.y, deltaX: 0, deltaY: dy }); await p.sleep(250); };
  for (const dy of [37, 37, 37, 400, 5000]) { await wheel(dy); console.log(dy, await tops()); }
  await p.sleep(600); const n = await p.evaluate('__scrolls.length'); await p.sleep(800); console.log('scroll events while idle:', (await p.evaluate('__scrolls.length')) - n);
  for (const dy of [-61, -61, -9000]) { await wheel(dy); console.log(dy, await tops()); }
  console.log(await btns());
} finally { await c.close(); }
