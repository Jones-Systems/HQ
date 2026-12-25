const root = '/home/user/hq-wt/design-boards/modules/design/canvas/src/';
const C = await import(root + 'controller.ts'); const A = await import(root + 'arrangement.ts'); const K = await import(root + 'codec.ts');
const Copies = await import(root + 'copies.ts'); const P = await import(root + 'placement.ts');
let seed = 1; const rnd = () => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff; const int = (n) => Math.floor(rnd() * n); const pick = (a) => a[int(a.length)];
const num = () => pick([0, 1, -1, 7.3, 0.4, 63.999, 1200, -5000, 8, 23, 24, 1e6, 100 * rnd()]);
const names = ['Home', '  ', '', 'x'.repeat(200), 'x'.repeat(201), 'tab\tname', '🧪 ok', ' pad ', 'line\nbreak'];
let n = 0; const ids = { next: (k) => `${k}-${++n}` };
const fails = new Map(); const fail = (k, d) => { const e = fails.get(k) ?? { count: 0, d }; e.count++; fails.set(k, e); };
const finite = (s) => [...s.items, ...s.artboards].every((x) => Object.values(x.frame).every(Number.isFinite));
for (let run = 0; run < 3000; run++) {
  seed = run * 7919 + 1; let st = C.createCanvasState(A.emptyArrangement('c', 'p')); const init = st.history.present; const trace = [];
  for (let step = 0; step < 60; step++) {
    const arr = C.committedArrangement(st); const all = [...arr.items, ...arr.artboards].map((x) => x.id); const sel = st.selection; const one = all.length ? pick(all) : 'none';
    const pt = { x: 1024 * rnd(), y: 768 * rnd() };
    let act;
    switch (int(26)) {
      case 0: act = { type: 'edit', edit: { kind: 'add-placement', id: ids.next('item'), ref: { providerId: 'v', entityId: 'e', revision: `r${int(5)}` }, frame: { x: num(), y: num(), width: Math.max(1, Math.abs(num())), height: Math.max(1, Math.abs(num())) } } }; break;
      case 1: act = { type: 'edit', edit: { kind: 'add-artboard', id: ids.next('board'), name: pick(names), frame: { x: num(), y: num(), width: 100 + Math.abs(num()), height: 100 + Math.abs(num()) } } }; break;
      case 2: { const copies = Copies.planCopies(arr, sel, ids); if (!copies) continue; act = { type: 'edit', edit: { kind: 'duplicate', copies } }; break; }
      case 3: act = { type: 'edit', edit: { kind: 'group', ids: sel, id: ids.next('board'), name: pick(names) } }; break;
      case 4: act = { type: 'edit', edit: { kind: 'ungroup', id: one } }; break;
      case 5: act = { type: 'edit', edit: { kind: 'rename', id: one, name: pick(names) } }; break;
      case 6: act = { type: 'edit', edit: { kind: 'connection', from: one, to: pick(all.length ? all : ['none']), label: pick([null, ...names]) } }; break;
      case 7: act = { type: 'edit', edit: { kind: 'remove', ids: sel } }; break;
      case 8: act = { type: 'edit', edit: { kind: 'set-frame', id: one, frame: pick([{ x: num() }, { width: num() }, { height: num() }, { y: num() }]) } }; break;
      case 9: act = { type: 'edit', edit: { kind: 'align', ids: sel, alignment: pick(['left', 'center', 'right', 'top', 'middle', 'bottom']) } }; break;
      case 10: act = { type: 'edit', edit: { kind: 'distribute', ids: sel, axis: pick(['horizontal', 'vertical']), ...(rnd() < 0.5 ? { spacing: Math.abs(num()) } : {}) } }; break;
      case 11: act = { type: 'edit', edit: { kind: 'reorder', ids: sel, order: pick(['front', 'back', 'forward', 'backward']) } }; break;
      case 12: act = { type: 'edit', edit: { kind: pick(['lock']), ids: sel, locked: rnd() < 0.5 } }; break;
      case 13: act = { type: 'edit', edit: { kind: 'hide', ids: sel, hidden: rnd() < 0.5 } }; break;
      case 14: act = { type: 'edit', edit: { kind: 'grid', grid: pick([{ snap: true }, { snap: false }, { size: num() }]) } }; break;
      case 15: act = { type: pick(['undo', 'redo']) }; break;
      case 16: act = { type: 'select', ids: all.filter(() => rnd() < 0.5) }; break;
      case 17: act = { type: 'pointer-down', point: pt, target: rnd() < 0.7 && all.length ? one : null, toggle: rnd() < 0.2, pan: rnd() < 0.1, interior: rnd() < 0.2 }; break;
      case 18: case 19: case 20: act = { type: 'pointer-move', point: pt, noSnap: rnd() < 0.3, proportional: rnd() < 0.3 }; break;
      case 21: act = { type: 'pointer-up', point: pt }; break;
      case 22: act = { type: 'pointer-cancel' }; break;
      case 23: act = sel.length === 1 ? { type: 'resize-start', point: pt, id: sel[0], handle: pick(['nw', 'n', 'ne', 'e', 'se', 's', 'sw', 'w']) } : { type: 'select', ids: all.slice(0, 1) }; break;
      case 24: act = { type: 'wheel', input: { deltaX: num(), deltaY: num(), deltaMode: int(3), ctrlKey: rnd() < 0.5, metaKey: false, shiftKey: rnd() < 0.2 }, anchor: pt }; break;
      default: act = { type: 'key', platform: 'mac', input: { key: pick(['ArrowLeft', 'ArrowUp', 'Delete', 'Escape', '+', '-', '0', '1', 'a', 'z', ']', '[', 'Tab', 'Enter']), code: '', shiftKey: rnd() < 0.3, altKey: rnd() < 0.2, ctrlKey: false, metaKey: rnd() < 0.5 } };
    }
    trace.push(act);
    const before = st; try { st = C.reduceCanvas(st, act); } catch (e) { fail('throw ' + act.type + ' ' + e.message, JSON.stringify(act)); break; }
    if (act.type === 'pointer-cancel' && st.history !== before.history) fail('cancel changed history', '');
    if (act.type === 'pointer-cancel' && st.preview) fail('cancel left preview', '');
    if (!st.gesture && st.preview) fail('preview without gesture', JSON.stringify(act));
    if (![st.camera.x, st.camera.y, st.camera.zoom].every(Number.isFinite)) fail('camera not finite ' + act.type, JSON.stringify(act));
    const now = C.committedArrangement(st);
    if (now !== C.committedArrangement(before)) {
      if (!finite(now)) fail('non-finite frame ' + (act.edit?.kind ?? act.type), JSON.stringify(act));
      const text = K.encodeArrangement(now); const back = K.decodeArrangement(text);
      if (!back.ok) { fail(`undecodable after ${act.edit?.kind ?? act.type}: ${back.message.replace(/\d+/g, 'N')}`, JSON.stringify(act)); break; }
      if (K.encodeArrangement(back.arrangement) !== text) fail('round trip differs', '');
      if (act.type !== 'undo' && act.type !== 'redo' && !(act.type === 'key' && act.input.key === 'z') && text === K.encodeArrangement(C.committedArrangement(before))) fail('no-op edit made an undo step: ' + (act.edit?.kind ?? act.type), JSON.stringify(act));
      const u = C.reduceCanvas({ ...st, gesture: null, preview: null }, { type: 'undo' });
      if (act.type === 'edit' && C.committedArrangement(u) !== C.committedArrangement(before)) fail('undo differs', '');
      if (act.type === 'edit' && C.committedArrangement(C.reduceCanvas(u, { type: 'redo' })) !== now) fail('redo differs', '');
    }
    const members = now.items.filter((i) => i.artboardId && !now.artboards.some((b) => b.id === i.artboardId)); if (members.length) fail('dangling artboard', '');
  }
  for (let i = 0; i < 300 && C.undoAvailable({ ...st, gesture: null }); i++) st = C.reduceCanvas({ ...st, gesture: null, preview: null }, { type: 'undo' });
  if (C.committedArrangement(st) !== init) fail('undo all does not return to start', '');
}
console.log(fails.size ? [...fails].map(([k, v]) => `${v.count}x ${k} :: ${v.d.slice(0, 220)}`).join('\n') : 'no failures');
