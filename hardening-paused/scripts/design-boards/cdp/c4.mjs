// Space held, drag from a focusable frame twice.
import { open } from './lib-canvas.mjs';
import { center } from './cdp.mjs';
const c = await open(); const { p, sel } = c;
const cam = () => p.evaluate(`(() => { const b = ${sel.node('item-c')}.getBoundingClientRect(); return [Math.round(b.x), Math.round(b.y)].join(','); })()`);
async function drag(from, dx, dy) {
  await p.mouse('mouseMoved', from.x, from.y, { button: 'none', buttons: 0 }); await p.mouse('mousePressed', from.x, from.y);
  for (let i = 1; i <= 5; i++) { await p.mouse('mouseMoved', from.x + dx * i / 5, from.y + dy * i / 5); await p.sleep(20); }
  await p.mouse('mouseReleased', from.x + dx, from.y + dy); await p.sleep(80);
}
try {
  await c.click(sel.node('item-b'));
  console.log('start c at', await cam(), 'b frame', await c.frame('item-b'), 'active', await p.evaluate(`document.activeElement.dataset.nodeId`));
  await p.key('rawKeyDown', ' ', 'Space', 32);
  let at = await p.evaluate(center(sel.node('item-a')));
  await drag(at, 0, 60);
  console.log('space-drag 1 (from item-a): c at', await cam(), 'a frame', await c.frame('item-a'));
  at = await p.evaluate(center(sel.node('item-c')));
  await p.key('rawKeyDown', ' ', 'Space', 32); // auto repeat has no effect on the held flag
  await drag(at, 0, 60);
  console.log('space-drag 2 (from item-c): c at', await cam(), 'c frame', await c.frame('item-c'));
  await p.key('keyUp', ' ', 'Space', 32);
} finally { await c.close(); }
