const root = '/home/user/hq-wt/design-boards/modules/design/canvas/src/';
const l = await import(root + 'links.ts'); const lay = await import(root + 'view/label-layout.ts'); const arr = await import(root + 'arrangement.ts');
const codec = await import(root + 'codec.ts');
const med = (f, n = 9) => { const t = []; for (let i = 0; i < n; i++) { const a = performance.now(); f(); t.push(performance.now() - a); } return t.sort((a, b) => a - b)[n >> 1].toFixed(2); };
for (const n of [100, 300, 1000]) {
  let a = arr.emptyArrangement('c1', 'p1');
  const cols = Math.ceil(Math.sqrt(n));
  a = arr.addPlacements(a, Array.from({ length: n }, (_, i) => ({ id: `i${i}`, ref: { providerId: 'v', entityId: `e${i}`, revision: `r${i}` }, frame: { x: (i % cols) * 400, y: Math.floor(i / cols) * 300, width: 320, height: 200 } })));
  const links = Array.from({ length: n - 1 }, (_, i) => ({ id: `f:${i}`, from: { providerId: 'v', entityId: `e${i}`, revision: `r${i}` }, to: { providerId: 'v', entityId: `e${(i + 1) % n}`, revision: `r${(i + 1) % n}` }, label: `Continue ${i}`, kind: 'forward', group: 'G', flow: 'f' }));
  const res = l.resolveLinks(a, links);
  console.log(n, 'items/links', a.items.length, res.length, 'resolveLinks', med(() => l.resolveLinks(a, links)), 'layoutLabels z1', med(() => lay.layoutLabels(1, a.items, a.artboards, [], [], res)), 'z.25', med(() => lay.layoutLabels(0.25, a.items, a.artboards, [], [], res)),
    'move', med(() => arr.moveNodes(a, ['i3'], 5, 5)), 'encode', med(() => codec.encodeArrangement(a)), 'ms');
}
