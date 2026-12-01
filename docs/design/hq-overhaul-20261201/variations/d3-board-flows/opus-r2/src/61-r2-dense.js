/* ===== opus-r2: dense-board stress test with the real label placement pass (build spec 15) =====
   48 items, three flows, 31 links. The pass below is the proposed algorithm, run live in the mock:
   candidates in priority order -> fixed slots for captions/beads -> up to three slots per thread label ->
   collision against capture wells, placed labels and floating chrome through a 64px bucket grid -> place, move or hide. */
const DN = { cols: 8, rows: 6, sx: 380, sy: 300, w: 240, h: 150 };
const DCAPS = ['lk-cart', 'lk-payment', 'lk-confirm', 'lk-declined', 'lk-status', 'lk-gift', 'lk-home-v1', 'lk-home-v2', 'lk-review', 'lk-promo', 'fw-home', 'at-market'];
const DTITLES = ['Bag', 'Size', 'Delivery', 'Payment', 'Review', 'Confirm', 'Receipt', 'Status', 'Gift note', 'Wrap', 'Account', 'Sign in', 'Returns', 'Reason', 'Label', 'Drop-off', 'Refund', 'Done', 'Help', 'Chat', 'Search', 'Results', 'Product', 'Reviews'];
const DFLOWS = [
  { name: 'Checkout', links: [[0, 1, 'Continue'], [1, 2, 'Pick size'], [2, 3, 'Add to bag'], [3, 4, 'Deliver here'], [4, 5, 'Pay now'], [5, 6, 'Place order'], [6, 7, 'View receipt'], [3, 11, 'Use a gift card'], [11, 10, 'Apply'], [7, 14, 'Track order']] },
  { name: 'Returns', links: [[16, 17, 'Start a return'], [17, 18, 'Choose items'], [18, 19, 'Pick reason'], [19, 20, 'Print label'], [20, 21, 'Find drop-off'], [21, 22, 'Confirm drop'], [22, 23, 'See refund'], [19, 28, 'Damaged item'], [28, 27, 'Add photos'], [23, 31, 'Done']] },
  { name: 'Gift a tin', links: [[40, 41, 'Gift a tin'], [41, 33, 'Choose tin'], [33, 25, 'Add a note'], [25, 26, 'Preview note'], [26, 18, 'Send as gift'], [18, 10, 'Gift wrap'], [10, 2, 'Back to size'], [2, 3, 'Add to bag'], [26, 35, 'Schedule'], [35, 36, 'Pick a date'], [36, 44, 'Confirm gift']] },
];
const NONFLOW = new Set([12, 13, 14, 28, 29, 30, 36, 37, 38, 39, 44, 45, 46, 47]);
const textW = (t, px = 11) => Math.ceil(t.length * px * 0.56) + 14;
function denseModel(z, ox, oy, vw, vh, sel = 3, selLink = [3, 11]) {
  const cards = []; // screen space
  for (let r = 0; r < DN.rows; r++) for (let c = 0; c < DN.cols; c++) {
    const i = r * DN.cols + c; const x = (60 + c * DN.sx) * z - ox, y = (60 + r * DN.sy) * z - oy;
    cards.push({ i, x, y, w: DN.w * z, h: DN.h * z, cap: DCAPS[(i * 7) % DCAPS.length], title: `${DTITLES[i % DTITLES.length]}${i >= 24 ? ' ' + (Math.floor(i / 24) + 1) : ''}`, flows: [] });
  }
  DFLOWS.forEach((f, fi) => { const steps = []; f.links.forEach(([a, b]) => { [a, b].forEach((n) => { if (!steps.includes(n)) steps.push(n); }); }); steps.forEach((n, si) => cards[n].flows.push([fi, si + 1])); });
  const mode = (c) => (c.w >= 120 && c.h >= 56 ? 'full' : c.w >= 72 && c.h >= 56 ? 'mid' : 'tiny');
  const capH = (c) => (mode(c) === 'full' ? 34 : 0);
  // threads
  const pairCount = {}; DFLOWS.forEach((f) => f.links.forEach(([a, b]) => { const k = `${a}-${b}`; pairCount[k] = (pairCount[k] || 0) + 1; }));
  const pairSeen = {}; const links = [];
  DFLOWS.forEach((f, fi) => f.links.forEach(([a, b, label], li) => {
    const s = cards[a], t = cards[b]; const k = `${a}-${b}`; pairSeen[k] = (pairSeen[k] || 0) + 1;
    const lane = pairCount[k] > 1 ? (pairSeen[k] === 1 ? -2.5 : 2.5) : 0;
    const scx = s.x + s.w / 2, scy = s.y + s.h / 2, tcx = t.x + t.w / 2, tcy = t.y + t.h / 2; let pts;
    if (Math.abs(scy - tcy) < 2) pts = scx < tcx ? [[s.x + s.w, scy + lane], [t.x, tcy + lane]] : [[s.x, scy + lane], [t.x + t.w, tcy + lane]];
    else if (Math.abs(scx - tcx) < 2) pts = scy < tcy ? [[scx + lane, s.y + s.h + capH(s)], [tcx + lane, t.y]] : [[scx + lane, s.y], [tcx + lane, t.y + t.h + capH(t)]];
    else { const right = tcx > scx; const sx0 = right ? s.x + s.w : s.x; const ty0 = tcy > scy ? t.y : t.y + t.h + capH(t); pts = [[sx0, scy + lane], [tcx + lane, scy + lane], [tcx + lane, ty0]]; }
    links.push({ fi, a, b, label, pts, sel: a === selLink[0] && b === selLink[1] && fi === 0 });
  }));
  // obstacles: capture wells, fixed captions and beads, floating chrome
  const obstacles = []; const placed = []; const res = { placed: 0, moved: 0, hidden: 0 };
  cards.forEach((c) => { obstacles.push([c.x, c.y, c.w, c.h + capH(c)]); if (mode(c) !== 'tiny' && c.flows.length) obstacles.push([c.x, c.y - 22, Math.min(c.flows.length, 3) * 21 + 4, 20]); });
  const chrome = [[vw - 272, 12, 260, 232], [vw - 248, vh - 48, 236, 36], [12, vh - 40, 360, 30]];
  chrome.forEach((r) => obstacles.push(r));
  // 64px bucket grid
  const B = 64; const grid = new Map(); const keyOf = (bx, by) => `${bx},${by}`;
  const addRect = (r) => { for (let bx = Math.floor(r[0] / B); bx <= Math.floor((r[0] + r[2]) / B); bx++) for (let by = Math.floor(r[1] / B); by <= Math.floor((r[1] + r[3]) / B); by++) { const k = keyOf(bx, by); if (!grid.has(k)) grid.set(k, []); grid.get(k).push(r); } };
  obstacles.forEach(addRect);
  const hits = (r) => { for (let bx = Math.floor(r[0] / B); bx <= Math.floor((r[0] + r[2]) / B); bx++) for (let by = Math.floor(r[1] / B); by <= Math.floor((r[1] + r[3]) / B); by++) { const arr = grid.get(keyOf(bx, by)); if (arr && arr.some((o) => r[0] < o[0] + o[2] && r[0] + r[2] > o[0] && r[1] < o[1] + o[3] && r[1] + r[3] > o[1])) return true; } return false; };
  const t0 = performance.now();
  const order = [...links].sort((p, q) => (q.sel ? 1 : 0) - (p.sel ? 1 : 0));
  order.forEach((l) => {
    const xs = l.pts.map((p) => p[0]), ys = l.pts.map((p) => p[1]);
    if (Math.max(...xs) < 0 || Math.min(...xs) > vw || Math.max(...ys) < 0 || Math.min(...ys) > vh) { l.cull = true; res.culled = (res.culled || 0) + 1; return; }
    if (DN.w * z < 72 && !l.sel) { l.cull = true; res.supp = (res.supp || 0) + 1; return; }
    const segs = []; for (let i = 1; i < l.pts.length; i++) { const [x0, y0] = l.pts[i - 1], [x1, y1] = l.pts[i]; segs.push({ x0, y0, x1, y1, len: Math.hypot(x1 - x0, y1 - y0) }); }
    segs.sort((p, q) => q.len - p.len);
    const slots = [[segs[0], 0.5]]; if (segs[1]) slots.push([segs[1], 0.5]); slots.push([segs[0], 0.78]); slots.push([segs[0], 0.5, 24]);
    const w = textW(l.label), h = 18; let done = false;
    for (let si = 0; si < slots.length && !done; si++) {
      const [sg, f, off = 0] = slots[si]; const horiz = Math.abs(sg.y1 - sg.y0) < 1; const mx = sg.x0 + (sg.x1 - sg.x0) * f + (horiz ? 0 : off + (off ? w / 2 - 6 : 0)), my = sg.y0 + (sg.y1 - sg.y0) * f - (horiz ? off : 0);
      const r = [mx - w / 2, my - h / 2, w, h];
      if (r[0] < 0 || r[1] < 0 || r[0] + w > vw || r[1] + h > vh) continue;
      if (l.sel || !hits(r)) { addRect(r); l.place = { x: mx, y: my, slot: si }; done = true; }
    }
    if (!done) { const [sg] = slots[0]; l.hide = { x: (sg.x0 + sg.x1) / 2, y: (sg.y0 + sg.y1) / 2 }; res.hidden++; } else if (l.place.slot > 0) res.moved++; else res.placed++;
  });
  res.ms = (performance.now() - t0).toFixed(2);
  return { cards, links, res, mode, capH, sel };
}
function denseBoard(z, { ox = 0, oy = 0, vw = 1376, vh = 772 } = {}) {
  const m = denseModel(z, ox, oy, vw, vh);
  const cardsHtml = m.cards.filter((c) => c.x + c.w > -40 && c.y + c.h > -60 && c.x < vw + 40 && c.y < vh + 40).map((c) => {
    const md = m.mode(c); const isSel = c.i === m.sel;
    const fb = c.flows.slice(0, 3); const more = c.flows.length > 3 ? `<span class="bd more">+${c.flows.length - 3}</span>` : '';
    let lr = '';
    if (md === 'tiny') lr = fb.length ? `<div class="lr" data-css="gap:3px;margin-bottom:3px">${fb.map(() => '<span class="dotf"></span>').join('')}</div>` : '';
    else if (fb.length) lr = `<div class="lr">${fb.map(([, s]) => bd(s)).join('')}${more}</div>`;
    const ref = NONFLOW.has(c.i) && !c.flows.length;
    return `<div class="c2 ${md === 'full' ? '' : md}" data-css="left:${c.x.toFixed(1)}px;top:${c.y.toFixed(1)}px;width:${c.w.toFixed(1)}px" title="${c.title}">${lr}<div class="w2" data-hq-content="captured" data-css="height:${c.h.toFixed(1)}px">${CAP[c.cap]()}</div>
      ${md === 'full' ? `<div class="cb"><b>${c.title}</b><span>${ref ? 'Reference' : 'v2 · Static capture'}</span></div>` : ''}${isSel ? RING(false) : ''}</div>`;
  }).join('');
  const thr = m.links.map((l) => th(l.pts, `${l.sel ? 'sel' : ''}`)).join('');
  const labels = m.links.filter((l) => !l.cull).map((l) => {
    if (l.place) return tl(l.place.x.toFixed(1), l.place.y.toFixed(1), l.label, `${l.sel ? 'sel' : ''} ${l.place.slot > 0 ? 'moved' : ''}`);
    return `<span class="hidmark" data-css="left:${l.hide.x.toFixed(1)}px;top:${l.hide.y.toFixed(1)}px" title="hidden: ${l.label}"></span>`;
  }).join('');
  const r = m.res; const total = m.links.length;
  const legend = `<div class="dlegend"><b>Label pass at ${Math.round(z * 100)}% · after camera settle</b>
    <div class="row2"><span class="k"></span>Placed in first slot<span class="num">${r.placed}</span></div>
    <div class="row2"><span class="k mv"></span>Moved to slot 2, 3 or 4<span class="num">${r.moved}</span></div>
    <div class="row2"><span class="k hd"></span><span>Hidden (red tick); shows on thread hover or selection</span><span class="num">${r.hidden}</span></div>
    <div class="row2"><span class="k dt"></span>${z < 0.3 ? 'Cards under 72 × 56: no text, one dot per flow' : z < 0.5 ? 'Cards 72–119 px: beads only, no caption' : 'Cards ≥ 120 px: caption and beads'}</div>
    ${r.supp ? `<div class="row2"><span class="k dt"></span>Thread labels held back by the 72 × 56 rule (shown on hover or selection)<span class="num">${r.supp}</span></div>` : ''}
    <span class="tmr">${total - (r.culled || 0)} of ${total} thread labels in view (${r.culled || 0} culled) · ${r.ms} ms, budget 4 ms</span>
    <span class="tmr">Selected item and selected thread always place.</span></div>`;
  return `<div class="b2 ${z < 0.3 ? 'dense' : ''}"><div class="lay">${thrSvg(thr)}${cardsHtml}${labels}</div>${legend}${zoom2(`${Math.round(z * 100)}%`)}<div class="live"><span class="tag">pass</span>Runs 120 ms after the camera settles; during pan and zoom, thread labels hide.</div></div>`;
}
function denseHead() {
  const chip = (n, p, w) => `<span class="fchip">${I('flow')}${n}<span>${p}</span>${w ? `<span class="warnc">${I('alert')}${w}</span>` : ''}${I('chevd', 'sm')}</span>`;
  return `<span class="samp">${I('info')}Sample · session only</span><span class="vsep"></span><div class="tgroup">${['select', 'hand', 'artboard', 'link'].map((t) => `<span class="ibtn ${t === 'select' ? 'on' : ''}">${I(t)}</span>`).join('')}</div><span class="btn sm">${I('plus')}Add${I('chevd', 'sm')}</span><span class="vsep"></span>
    ${chip('Checkout', '11 of 11')}${chip('Returns', '11 of 11')}<span class="fchip">+1${I('chevd', 'sm')}</span><span class="grow"></span><span class="status ok"><span class="dot"></span>Saved</span><span class="vsep"></span><span class="ibtn">${I('undo')}</span><span class="ibtn dis">${I('redo')}</span><span class="btn sm">${I('play')}Play${I('chevd', 'sm')}</span><span class="ibtn">${I('keyboard')}</span>`;
}
const denseScreen = (theme, z, o) => shell2({ theme, crumb: ['Design', 'Review', 'Canvas'], head: denseHead(), work: denseBoard(z, o) });
function scrDense25(theme) { return denseScreen(theme, 0.25, { ox: -40, oy: -40 }); }
function scrDense42(theme) { return denseScreen(theme, 0.42, { ox: -10, oy: -14 }); }
function scrDense100(theme) { return denseScreen(theme, 1, { ox: 300, oy: 20 }); }
