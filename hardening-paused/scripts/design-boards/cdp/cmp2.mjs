import { open } from './lib-canvas.mjs';
const c = await open('review/compare', 'preview-cmp'); const { p } = c;
try {
  if (process.argv[2] === 'overlay') await p.send('Emulation.setScrollbarsHidden', { hidden: true });
  await p.sleep(1500);
  const m = () => p.evaluate(`JSON.stringify([...document.querySelectorAll('.cmp-scroller')].slice(0, 2).map(e => ({ top: e.scrollTop, max: e.scrollHeight - e.clientHeight, client: [e.clientWidth, e.clientHeight], box: [e.offsetWidth, e.offsetHeight], content: [e.scrollWidth, e.scrollHeight] })))`);
  console.log(await m());
  const at = await p.evaluate(`(() => { const r = document.querySelector('.cmp-scroller').getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + 100 }; })()`);
  await p.send('Input.dispatchMouseEvent', { type: 'mouseWheel', x: at.x, y: at.y, deltaX: 0, deltaY: 9000 }); await p.sleep(500);
  console.log('after scrolling to the end', await m());
  await p.shot('/tmp/claude-0/s/438329747010/scratchpad/design-boards/cdp/cmp2.png');
} finally { await c.close(); }
