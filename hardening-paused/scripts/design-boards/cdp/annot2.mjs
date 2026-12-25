// Draw two pins/boxes with the same Y, type a coordinate for one, then press the other on the picture.
import { open } from './lib-canvas.mjs';
import { center } from './cdp.mjs';
const c = await open('review/annotations'); const { p } = c;
const btn = (t) => `[...document.querySelectorAll('button')].find(b => (b.getAttribute('aria-label') ?? b.textContent).trim() === ${JSON.stringify(t)})`;
const drag = async (x1, y1, x2, y2) => { await p.mouse('mouseMoved', x1, y1, { button: 'none', buttons: 0 }); await p.mouse('mousePressed', x1, y1); for (let i = 1; i <= 4; i++) await p.mouse('mouseMoved', x1 + (x2 - x1) * i / 4, y1 + (y2 - y1) * i / 4); await p.mouse('mouseReleased', x2, y2); await p.sleep(200); };
const fields = () => p.evaluate(`JSON.stringify({ heading: document.querySelector('.hqa-inspector')?.getAttribute('aria-label'), values: [...document.querySelectorAll('.hqa-fields input')].map(i => i.getAttribute('aria-label') + '=' + i.value) })`);
const rects = () => p.evaluate(`JSON.stringify([...document.querySelectorAll('[data-testid="annotation-overlay"] [data-letter]')].map(g => { const r = g.querySelector('rect:not([data-handle])') ?? g.querySelector('rect,circle'); return g.getAttribute('data-letter') + ':' + ['x','y','width','height'].map(k => r?.getAttribute(k)).join(','); }))`);
try {
  await c.click(btn('Comment')); await p.sleep(100);
  await drag(560, 500, 660, 560); 
  console.log('after first', await fields());
  if (await p.evaluate(`${btn('Comment')}.getAttribute('aria-pressed') !== 'true'`)) await c.click(btn('Comment')); await p.sleep(100);
  await drag(800, 500, 900, 560);
  console.log('after second', await fields());
  await p.evaluate(`document.querySelectorAll('.hqa-position').forEach(d => d.open = true)`);
  console.log('open', await fields()); console.log(await rects());
  await p.shot('/tmp/claude-0/s/438329747010/scratchpad/design-boards/cdp/annot2.png');
  const letters = await p.evaluate(`[...new Set([...document.querySelectorAll('[data-testid="annotation-overlay"] [data-letter]')].map(g => g.getAttribute('data-letter')))]`);
  console.log(letters);
  const [a, b] = letters.slice(-2);
  const badge = (l) => `document.querySelector('[data-testid="annotation-overlay"] [data-letter="${l}"]')`;
  // edit for the currently selected mark (b), then press a
  const Y = `document.querySelector('.hqa-fields input[aria-label="Position Y"]')`;
  await c.click(Y); await p.evaluate(`${Y}.select()`); await p.type('300');
  console.log('typed', await fields(), 'active', await p.evaluate('document.activeElement.getAttribute("aria-label")'));
  await p.click(...(await p.evaluate(`(() => { const r = ${badge(a)}.getBoundingClientRect(); const box = ${badge(a)}.querySelector('rect').getBoundingClientRect(); return [box.x, box.y + box.height / 2]; })()`)));
  await p.sleep(200);
  console.log('pressed', a, await fields(), 'active', await p.evaluate('document.activeElement.getAttribute("aria-label")')); console.log(await rects());
  await p.evaluate(`document.querySelectorAll('.hqa-position').forEach(d => d.open = true)`);
  await c.click(Y).catch(() => {}); await p.evaluate(`document.activeElement.blur()`); await p.sleep(200);
  console.log('after focusing and leaving the Y field', await fields()); console.log(await rects());
} finally { await c.close(); }
