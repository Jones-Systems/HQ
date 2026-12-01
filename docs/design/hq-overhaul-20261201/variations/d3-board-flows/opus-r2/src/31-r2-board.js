/* ===== opus-r2: board with derived flow threads, beads, flow chips, connect-as-flow-write ===== */
/* Extra synthetic captures for r2 (identical in light and dark: they are captures). */
CAP['lk-review'] = () => SV(1280, 800, R(0, 0, 1280, 800, LK.cream) + lkNav() + TX(56, 150, 42, LK.ink, 'How was your order?')
  + LN(56, 190, 520, 2, LK.dim, 12, 26) + [0, 1, 2, 3, 4].map((i) => `<path transform="translate(${80 + i * 96} 300) scale(2.4)" d="M12 2l3 6.5 7 .8-5.2 4.7 1.5 7L12 17.3 5.7 21l1.5-7L2 9.3l7-.8z" fill="${i < 4 ? LK.terra : LK.dim}"/>`).join('')
  + R(56, 420, 620, 140, LK.paper, 14, `stroke="${LK.line}"`) + LN(80, 450, 520, 3, LK.dim, 10, 24) + R(56, 600, 220, 54, LK.green, 27) + TX(166, 634, 17, '#fff', 'Send review', { fam: SANS, w: 700, a: 'middle' })
  + R(760, 150, 464, 420, LK.sand, 24) + teapot(990, 360, .7));
CAP['lk-promo'] = () => SV(1280, 800, R(0, 0, 1280, 800, LK.cream) + lkNav() + R(0, 68, 1280, 64, '#DCE9DF') + TX(56, 108, 18, LK.green, '✓  AUTUMN10 applied · 10% off', { fam: SANS, w: 700 })
  + TX(56, 196, 42, LK.ink, 'Your basket') + [0, 1].map((i) => R(56, 236 + i * 116, 700, 96, LK.paper, 14, `stroke="${LK.line}"`) + R(72, 252 + i * 116, 64, 64, [LK.sand, '#E3E9DD'][i], 10) + LN(160, 262 + i * 116, 260, 2, LK.dim, 10, 24)).join('')
  + lkSummary(844, 236, 'Continue to payment'));

/* ---------- primitives ---------- */
const CW = 150, CH = 94;
const bd = (t, cls = '') => `<span class="bd ${cls}">${t}</span>`;
const beads = (arr) => arr.map((b) => (Array.isArray(b) ? bd(b[0], b[1] || '') : bd(b))).join('');
const RING = (thin = false, handles = true) => `<span class="ring ${thin ? 'thin' : ''}">${handles && !thin ? ['nw', 'n', 'ne', 'e', 'se', 's', 'sw', 'w'].map((p) => `<span class="h ${p}"></span>`).join('') : ''}</span>`;
function c2(o) {
  const w = o.w || CW, h = o.h || Math.round(w / 1.6);
  const content = o.cls && /missing/.test(o.cls) ? `<div class="w2" data-css="height:${h}px">${o.missing || ''}</div>`
    : `<div class="w2" data-hq-content="captured" data-css="height:${h}px">${o.inner || (CAP[o.cap] ? CAP[o.cap]() : '')}</div>`;
  return `<div class="c2 ${o.cls || ''}" data-css="left:${o.x}px;top:${o.y}px;width:${w}px" aria-label="${esc(o.title || '')}">
    ${o.beads ? `<div class="lr">${o.beads}</div>` : ''}${content}
    <div class="cb"><b>${o.title || ''}</b><span>${o.meta || ''}</span>${o.notes ? `<span class="nchip">${I('comment')}${o.notes}</span>` : ''}</div>
    ${o.sel ? RING(o.sel === 'thin') : ''}${o.focus ? '<span class="focusr"></span>' : ''}${o.lock ? `<span class="lock">${I('lock')}</span>` : ''}</div>`;
}
function ah2(tip, from, s = 8) {
  const [x, y] = tip, a = Math.atan2(y - from[1], x - from[0]);
  const p = (d) => `${(x - s * Math.cos(a + d)).toFixed(1)} ${(y - s * Math.sin(a + d)).toFixed(1)}`;
  return `<path class="ah" d="M${x} ${y}L${p(0.45)}L${p(-0.45)}Z"/>`;
}
function th(pts, cls = '', head = true) {
  const tip = pts[pts.length - 1], prev = pts[pts.length - 2];
  const L = Math.hypot(tip[0] - prev[0], tip[1] - prev[1]) || 1;
  const cut = head ? 5 : 0; const end = [tip[0] - (tip[0] - prev[0]) / L * cut, tip[1] - (tip[1] - prev[1]) / L * cut];
  const d = orthoPath([...pts.slice(0, -1), end], 10);
  return `<g class="${cls}"><path class="case" d="${d}"/><path class="ln" d="${d}"/>${head ? ah2(tip, prev) : ''}</g>`;
}
const tl = (x, y, t, cls = '', icon = '') => `<span class="tl ${cls}" data-css="left:${x}px;top:${y}px">${icon ? I(icon) : ''}${t}</span>`;
const thrSvg = (inner) => `<svg class="thr" xmlns="http://www.w3.org/2000/svg">${inner}</svg>`;
const ab2 = (x, y, w, h, name, meta = '', cls = '') => `<div class="ab2 ${cls}" data-css="left:${x}px;top:${y}px;width:${w}px;height:${h}px"><div class="ab2-l">${I('artboard')}${name}${meta ? `<span>${meta}</span>` : ''}</div></div>`;
const kv2 = (rows) => `<dl class="kv">${rows.map(([k, v]) => `<dt>${k}</dt><dd>${v}</dd>`).join('')}</dl>`;
const CURSOR = {
  arrow: '<svg viewBox="0 0 18 18"><path d="M3 2l11 8-5 1-2.5 5z" fill="#111" stroke="#fff" stroke-width="1.2"/></svg>',
  cross: '<svg viewBox="0 0 18 18"><path d="M9 1v16M1 9h16" stroke="#111" stroke-width="3"/><path d="M9 1v16M1 9h16" stroke="#fff" stroke-width="1"/></svg>',
  target: '<svg viewBox="0 0 18 18"><circle cx="9" cy="9" r="6" fill="none" stroke="#fff" stroke-width="3"/><circle cx="9" cy="9" r="6" fill="none" stroke="#111" stroke-width="1.4"/><circle cx="9" cy="9" r="1.6" fill="#111"/></svg>',
  no: '<svg viewBox="0 0 18 18"><circle cx="9" cy="9" r="6.5" fill="#fff" stroke="#B42318" stroke-width="2"/><path d="M4.5 13.5l9-9" stroke="#B42318" stroke-width="2"/></svg>',
};
const cur2 = (x, y, k = 'arrow') => `<span class="cursor" data-css="left:${x}px;top:${y}px">${CURSOR[k]}</span>`;

/* ---------- shell variant: Design sidebar collapsed on the board (D5 default) ---------- */
function tabs2(active, sideOn = false) {
  return `<div class="tabs">${['Projects', 'Resources', 'Review', 'Requests', 'Runs'].map((t) => `<span class="tab ${t === active ? 'on' : ''}">${t}</span>`).join('')}
    <div class="right"><span class="btn ghost sm">Commands <span class="kbd">Ctrl K</span></span><span class="ibtn ${sideOn ? 'on' : ''}" title="Design sidebar  Ctrl \\">${I('sidel')}</span><span class="ibtn on" title="Inspector  Ctrl Shift \\">${I('sider')}</span></div></div>`;
}
function shell2({ theme, tab = 'Review', crumb, side = '', head = '', work = '', insp = '', overlay = '', sideOn = false }) {
  const bodyCls = side ? (insp ? '' : 'no-insp') : (insp ? 'no-side' : 'solo');
  return topbar(crumb, theme) + rail() + `<main class="page">${tabs2(tab, sideOn)}<div class="body ${bodyCls}">${side ? `<aside class="side">${side}</aside>` : ''}
    <section class="work ${head ? '' : 'flat'}">${head ? `<div class="whead">${head}</div>` : ''}<div class="wbody">${work}</div></section>${insp ? `<aside class="insp">${insp}</aside>` : ''}</div></main>${overlay}`;
}

/* ---------- board toolbar row (build spec 2.2) ---------- */
function boardHead({ tool = 'select', focus = '', chips = true, undo = true } = {}) {
  const tools = [['select', 'Select  V'], ['hand', 'Hand  H'], ['artboard', 'Artboard  F'], ['link', 'Connect  C']];
  const chip = (name, placed, warn, on) => `<span class="fchip ${on ? 'on' : ''}">${I('flow')}${name}<span>${placed}</span>${warn ? `<span class="warnc">${I('alert')}${warn}</span>` : ''}${I('chevd', 'sm')}</span>`;
  return `<span class="samp" title="Edits stay in this window and are discarded when HQ closes.">${I('info')}Sample · session only</span><span class="vsep"></span>
    <div class="tgroup" role="toolbar" aria-label="Board tools">${tools.map(([t, l]) => `<span class="ibtn ${t === tool ? 'on' : ''}" title="${l}">${I(t)}</span>`).join('')}</div>
    <span class="btn sm">${I('plus')}Add${I('chevd', 'sm')}</span><span class="vsep"></span>
    ${chips ? (focus ? `${chip('Checkout', '5 of 5', 1, true)}<span class="banner2">Focused · <span class="kbd">Esc</span> leaves</span>`
      : `${chip('Checkout', '5 of 5', 1)}${chip('Gift a tin', '4 of 4')}`) : ''}
    <span class="grow"></span>
    <span class="status ok"><span class="dot"></span>Saved</span><span class="vsep"></span>
    <span class="ibtn ${undo ? '' : 'dis'}" title="Undo  Ctrl Z">${I('undo')}</span><span class="ibtn dis" title="Redo  Ctrl Shift Z">${I('redo')}</span><span class="vsep"></span>
    <span class="btn sm">${I('play')}Play${I('chevd', 'sm')}</span><span class="ibtn" title="Shortcuts  ?">${I('keyboard')}</span>`;
}
const zoom2 = (z = '62%', mini = false) => `<div class="float zoomc"><span class="ibtn" title="Zoom out  −">${I('zoomout')}</span><span class="zval">${z}${I('chevd')}</span><span class="ibtn" title="Zoom in  +">${I('zoomin')}</span><span class="vsep"></span><span class="ibtn" title="Fit all  Shift 1">${I('fit')}</span><span class="ibtn" title="Fit selection  Shift 2">${I('fitsel')}</span><span class="ibtn ${mini ? 'on' : ''}" title="Minimap  Shift M (hidden by default under 1,100px)">${I('minimap')}</span></div>`;

/* ---------- the sample board (build spec 14) at 62% ---------- */
const P = { cart: [56, 104], pay: [300, 104], conf: [544, 104], gift: [56, 300], decl: [300, 300], stat: [544, 300], rate: [790, 104], promo: [790, 300], h1: [56, 530], h2: [276, 530], fw: [544, 560], comp: [760, 560] };
const cx = (k) => P[k][0] + CW / 2; const cy = (k) => P[k][1] + CH / 2;
const bot = (k) => P[k][1] + CH + 34;
function sampleBoard(o = {}) {
  const st = o.st || {}; const S = (k) => st[k] || '';
  const fo = o.focus; // 'checkout'
  const inCheckout = ['cart', 'pay', 'conf', 'decl', 'stat'];
  const outCls = (k) => (fo && !inCheckout.includes(k) ? 'out' : '');
  const B = (arr) => beads(arr.map((b) => (fo && b[1] === 'g' ? null : [b[0], fo && b[1] === 'c' ? 'f' : ''])).filter(Boolean));
  const cards = [
    ab2(24, 36, 702, 372, 'Checkout', '6 screens'),
    ab2(24, 470, 470, 262, 'Home explorations', '2 screens'),
    c2({ x: P.cart[0], y: P.cart[1], cap: 'lk-cart', title: 'Cart', meta: 'v3 · Static capture', beads: B([[1, 'c'], [2, 'g']]), cls: `${S('cart')} ${outCls('cart')}`, sel: st.cartSel }),
    c2({ x: P.pay[0], y: P.pay[1], cap: 'lk-payment', title: 'Payment', meta: 'v2 · Static capture', beads: B([[2, 'c'], [3, 'g']]), cls: S('pay'), sel: st.paySel, focus: st.payFocus }),
    c2({ x: P.conf[0], y: P.conf[1], cap: 'lk-confirm', title: 'Confirmation', meta: 'v1 · Static capture', beads: B([[3, 'c'], [4, 'g']]), cls: S('conf'), sel: st.confSel }),
    c2({ x: P.gift[0], y: P.gift[1], cap: 'lk-gift', title: 'Gift a tin', meta: 'v2 · Static capture', beads: B([[1, 'g']]), cls: `${S('gift')} ${outCls('gift')}` }),
    c2({ x: P.decl[0], y: P.decl[1], cap: 'lk-declined', title: 'Payment declined', meta: 'v1 · Static capture', beads: B([[4, 'c']]), cls: S('decl') }),
    c2({ x: P.stat[0], y: P.stat[1], cap: 'lk-status', title: 'Order status', meta: 'v1 · Static capture', beads: B([[5, 'c']]), cls: S('stat') }),
    o.noRate ? '' : c2({ x: P.rate[0], y: P.rate[1], cap: 'lk-review', title: 'Rate your order', meta: 'v1 · Static capture', beads: o.rateBeads || '', cls: `${S('rate')} ${outCls('rate')}`, sel: st.rateSel }),
    c2({ x: P.promo[0], y: P.promo[1], cap: 'lk-promo', title: 'Promo applied', meta: 'v1 · Static capture', beads: o.promoBeads || '', cls: `${S('promo')} ${outCls('promo')}` }),
    c2({ x: P.h1[0], y: P.h1[1], cap: 'lk-home-v1', title: 'Hero first pass', meta: 'v1 · Static capture', cls: `${S('h1')} ${outCls('h1')}`, sel: st.h1Sel }),
    c2({ x: P.h2[0], y: P.h2[1], cap: 'lk-home-v2', title: 'Hero second pass', meta: 'v2 · Static capture', notes: o.focus ? '' : '2 notes', cls: `${S('h2')} ${outCls('h2')}`, sel: st.h2Sel }),
    c2({ x: P.fw[0], y: P.fw[1], cap: 'fw-home', title: 'Fernwood · Home', meta: 'Reference · fernwood.example', cls: `${S('fw')} ${outCls('fw')}`, sel: st.fwSel }),
    c2({ x: P.comp[0], y: P.comp[1], w: 150, h: 70, inner: `<div class="cmp checker">${stage(CMP.button('primary', 'Add to basket', 'sm'), 'checker', 'position:absolute;inset:0;display:grid;place-items:center')}</div>`, title: 'Button · Primary', meta: 'Component · r3', cls: `${S('comp')} ${outCls('comp')}` }),
  ];
  const c = fo ? 'foc' : ''; const g = fo ? 'dim' : '';
  const y1 = cy('cart');
  let threads = '';
  if (o.payV3) threads += th([[P.cart[0] + CW, y1], [P.cart[0] + CW + 40, y1]], 'exit', false); else threads += th([[P.cart[0] + CW, y1 - 2], [P.pay[0], y1 - 2]], c) + th([[P.cart[0] + CW, y1 + 3], [P.pay[0], y1 + 3]], g);
  if (!o.payV3) threads += th([[P.pay[0] + CW, y1 - 2], [P.conf[0], y1 - 2]], c) + th([[P.pay[0] + CW, y1 + 3], [P.conf[0], y1 + 3]], g);
  if (!o.payV3) threads += th([[cx('pay'), bot('pay')], [cx('pay'), P.decl[1]]], c);
  threads += th([[cx('conf'), bot('conf')], [cx('conf'), P.stat[1]]], c);
  threads += th([[cx('gift'), P.gift[1]], [cx('gift'), bot('cart')]], g);
  threads += th([[P.cart[0] + 124, P.cart[1]], [P.cart[0] + 124, P.cart[1] - 34]], 'broken', false);
  threads += th([[P.decl[0], cy('decl')], [P.decl[0] - 40, cy('decl')]], `back ${c}`, false);
  threads += th([[cx('decl') + 40, bot('decl')], [cx('decl') + 40, bot('decl') + 34]], `exit ${c}`, false);
  threads += o.extraThreads || '';
  const labels = [
    o.payV3 ? tl(P.cart[0] + CW + 47, y1 + 22, 'Not on board') : tl((P.cart[0] + CW + P.pay[0]) / 2, y1 - 16, 'Continue', fo ? 'foc' : ''),
    o.payV3 ? '' : tl((P.pay[0] + CW + P.conf[0]) / 2, y1 - 16, 'Pay now', fo ? 'foc' : ''),
    o.payV3 ? '' : tl(cx('pay'), (bot('pay') + P.decl[1]) / 2 - 2, 'Card declined', fo ? 'foc' : ''),
    tl(cx('conf'), (bot('conf') + P.stat[1]) / 2 - 2, 'Track order', fo ? 'foc' : ''),
    fo ? '' : tl(cx('gift'), (bot('cart') + P.gift[1]) / 2 - 2, 'Add tin to basket'),
    o.noBrokenLabel ? '' : tl(P.cart[0] + 124, P.cart[1] - 44, 'No screen · Apply promo', 'broken', 'alert'),
    tl(P.decl[0] - 44, cy('decl'), 'Back', 'left', 'back'),
    tl(cx('decl') + 40, bot('decl') + 44, 'Leaves the flow · bank.example', ''),
    `<span class="start2" data-css="left:${P.cart[0] + 46}px;top:${P.cart[1] - 22}px">${I('play')}Start</span>`,
    o.extraLabels || '',
  ].join('');
  return `<div class="b2"><div class="lay">${cards.join('')}${thrSvg(threads)}${labels}${o.over || ''}</div>${o.noZoom ? '' : zoom2(o.zoom || '62%')}${o.hint || ''}</div>`;
}

/* ---------- inspectors ---------- */
function inspPayment() {
  return `<div class="ihead"><span class="kind">${I('screen')}</span><div class="grow"><h3>Payment</h3><div class="sub"><span class="chip sq">Static capture</span><span class="chip sq">v2</span><span>Project views</span></div></div><span class="ibtn sm">${I('more')}</span></div>
  <div class="isec"><h4>Position and size</h4><div class="grid2"><span class="inp"><span class="lbl">X</span>484</span><span class="inp"><span class="lbl">Y</span>168</span><span class="inp"><span class="lbl">W</span>240</span><span class="inp"><span class="lbl">H</span>150</span></div><span class="btn xs ghost">Reset to 1280 × 800</span></div>
  <div class="isec"><h4>Version</h4><div class="vrow"><div class="th">${CAP['lk-payment']()}</div><div class="tx"><b>v2 · pinned</b><span>Captured 28 Nov 14:02</span></div></div>
    <div class="notice">${I('info')}<div><b>v3 is newer.</b> This card stays on v2 until you re-pin it.</div></div>
    <div class="row"><span class="btn sm">${I('refresh')}Re-pin to v3</span><span class="btn sm">${I('compare')}Compare v2 and v3</span></div></div>
  <div class="isec"><h4>In flows</h4>
    <div class="linkrow">${I('flow')}<b>Checkout</b><span class="grow muted">step 2 of 5</span><span class="ibtn sm" title="Play from here">${I('play')}</span></div>
    <div class="hsl"><div class="hr"><i>A</i>Pay now → Confirmation<span>push 240</span></div><div class="hr"><i>B</i>Card declined → Payment declined<span>modal 240</span></div></div>
    <div class="linkrow">${I('flow')}<b>Gift a tin</b><span class="grow muted">step 3 of 4</span><span class="ibtn sm" title="Play from here">${I('play')}</span></div></div>
  <div class="isec"><h4>Review</h4><div class="row"><span class="btn sm">${I('flag')}Request review…</span><span class="btn sm">${I('comment')}Annotate…</span></div><div class="why">${I('info')}Opens the form with Payment v2 chosen. Nothing is sent until you press Create.</div></div>
  <div class="isec"><h4>Source</h4>${kv2([['Route', '<span class="mono">/checkout/payment</span>'], ['Viewport', '1280 × 800'], ['Digest', '<span class="mono">sha256:4f2a91c…</span>']])}</div>`;
}

/* ---------- screens ---------- */
function scrBoardPaymentSel(theme) {
  const over = `<div class="ctb" data-css="left:${cx('pay') - 196}px;top:${P.pay[1] - 66}px"><span class="tbtn">${I('play')}Play from here</span><span class="tbtn">${I('compare')}Compare${I('chevd', 'sm')}</span><span class="tbtn">${I('lock')}Lock</span><span class="tbtn">${I('flag')}Request review</span><span class="vsep"></span><span class="tbtn">${I('more')}</span></div>`;
  return shell2({ theme, crumb: ['Design', 'Review', 'Canvas'], head: boardHead(), work: sampleBoard({ st: { paySel: true }, over }), insp: inspPayment() });
}
function scrBoardMulti(theme) {
  // Hero v1, Hero v2 and Fernwood selected (union box), context menu grouped to 10 entries
  const ux = P.h1[0] - 4, uy = P.h1[1] - 4, ux2 = P.fw[0] + CW + 4, uy2 = P.fw[1] + CH + 38;
  const over = `<div class="ubox" data-css="left:${ux}px;top:${uy}px;width:${ux2 - ux}px;height:${uy2 - uy}px" title="Resize one item at a time"><span class="h nw"></span><span class="h ne"></span><span class="h se"></span><span class="h sw"></span></div>
    <div class="ctb" data-css="left:${ux + 40}px;top:${uy - 68}px"><span class="cnt">3</span><span class="tbtn">${I('alignt')}Align${I('chevd', 'sm')}</span><span class="tbtn">${I('disth')}Distribute${I('chevd', 'sm')}</span><span class="tbtn">${I('compare')}Compare v1 and v2</span><span class="tbtn">${I('lock')}Lock</span><span class="vsep"></span><span class="tbtn">${I('more')}</span></div>
    <div class="menu" data-css="left:${P.fw[0] + 70}px;top:${P.fw[1] - 210}px;width:236px">
      <div class="mi">${I('duplicate')}Duplicate<span class="sc">Ctrl D</span></div><div class="mi">${I('box')}Copy<span class="sc">Ctrl C</span></div><div class="mi dis">${I('paste')}Paste here<span class="sc">Ctrl V</span></div><div class="hsep"></div>
      <div class="mi hov">${I('alignl')}Align<span class="sc">${I('chevr', 'sm')}</span></div><div class="mi">${I('disth')}Distribute<span class="sc">${I('chevr', 'sm')}</span></div><div class="hsep"></div>
      <div class="mi">${I('front')}Bring to front<span class="sc">Ctrl Shift ]</span></div><div class="mi">${I('front')}Send to back<span class="sc">Ctrl Shift [</span></div><div class="mi">${I('lock')}Lock</div><div class="mi">${I('eyeoff')}Hide</div><div class="hsep"></div>
      <div class="mi">${I('fitsel')}Zoom to selection<span class="sc">Shift 2</span></div><div class="hsep"></div>
      <div class="mi danger">${I('trash')}Remove from board<span class="sc">Delete</span></div></div>
    ${cur2(P.fw[0] + 66, P.fw[1] - 214)}`;
  const insp = `<div class="ihead"><span class="kind">${I('box')}</span><div class="grow"><h3>3 items</h3><div class="sub">2 screens · 1 reference</div></div></div>
    <div class="isec"><h4>Bounds <span class="act muted">union of the selection</span></h4><div class="grid2"><span class="inp"><span class="lbl">X</span>0</span><span class="inp"><span class="lbl">Y</span>683</span><span class="inp ro"><span class="lbl">W</span>1032</span><span class="inp ro"><span class="lbl">H</span>319</span></div>
      <div class="why">${I('info')}X and Y move the whole selection. W and H are the union box and are read-only; resize one item at a time.</div></div>
    <div class="isec"><h4>Align</h4><div class="iconrow">${['alignl', 'alignc', 'alignr', 'alignt', 'alignm', 'alignb'].map((i) => `<span class="ibtn">${I(i)}</span>`).join('')}</div><h4>Distribute</h4><div class="iconrow"><span class="ibtn">${I('disth')}</span><span class="ibtn">${I('distv')}</span></div></div>
    <div class="isec"><h4>Do more with these</h4><span class="btn sm">${I('compare')}Compare Hero v1 with Hero v2</span><span class="btn sm">${I('flow')}Make a flow from 2 screens</span><div class="why">${I('info')}Both appear because exactly two versions of one view are selected and neither screen is in a flow.</div></div>
    <div class="isec"><h4>Selection</h4>${['Hero first pass · v1', 'Hero second pass · v2', 'Fernwood · Home'].map((n) => `<div class="linkrow">${I(n.startsWith('Fern') ? 'reference' : 'screen')}<span class="grow">${n}</span><span class="ibtn sm" title="Remove from selection">${I('x')}</span></div>`).join('')}</div>`;
  return shell2({ theme, crumb: ['Design', 'Review', 'Canvas'], head: boardHead(), work: sampleBoard({ st: { h1Sel: 'thin', h2Sel: 'thin', fwSel: 'thin' }, over }), insp });
}
function scrBoardMarquee(theme) {
  const over = `<div class="marq" data-css="left:30px;top:${P.h1[1] - 14}px;width:${P.fw[0] + 40 - 30}px;height:150px"></div>${cur2(P.fw[0] + 38, P.h1[1] + 134)}
    <div class="readout" data-css="left:${P.fw[0] + 56}px;top:${P.h1[1] + 142}px">3 touched · artboards only when fully inside</div>`;
  return shell2({ theme, crumb: ['Design', 'Review', 'Canvas'], head: boardHead(), work: sampleBoard({ st: { h1Sel: 'thin', h2Sel: 'thin', fwSel: 'thin' }, over }), insp: inspBoardNothing() });
}
function inspBoardNothing() {
  return `<div class="ihead"><span class="kind">${I('grid')}</span><div class="grow"><h3>Board</h3><div class="sub">13 items · 2 artboards · 2 flows</div></div></div>
    <div class="isec"><h4>Flows on this board</h4><div class="linkrow">${I('flow')}<b>Checkout</b><span class="grow muted">5 screens</span><span class="chip warn sq">${I('alert')}1</span><span class="btn xs">Focus</span></div><div class="linkrow">${I('flow')}<b>Gift a tin</b><span class="grow muted">4 screens</span><span class="btn xs">Focus</span></div></div>
    <div class="isec"><h4>Next steps <span class="act muted">sample</span></h4><span class="btn sm">${I('play')}Play Checkout</span><span class="btn sm">${I('compare')}Compare Payment v1 and v2</span><span class="btn sm">${I('alert')}Fix 1 broken link</span></div>
    <div class="isec"><h4>Grid</h4>${kv2([['Size', '8 px'], ['Snap', 'On']])}</div>`;
}
function scrBoardDrag(theme) {
  // Fernwood is dragged up-left: its top snaps to the Hero row and the gap matches Hero v1 to Hero v2 (70).
  const mx = 496, my = P.h1[1];
  const over = `<div class="g2 y" data-css="left:40px;top:${my}px;width:${mx + CW + 30 - 40}px"></div>
    <div class="gap2" data-css="left:${(P.h1[0] + CW + P.h2[0]) / 2}px;top:${my + 47}px">70</div><div class="gap2" data-css="left:${(P.h2[0] + CW + mx) / 2}px;top:${my + 47}px">70</div>
    <div class="readout" data-css="left:${mx}px;top:${my + CH + 42}px">x 800  y 856 · <b>top = Hero second pass</b> · <b>gap 70</b></div>
    <div class="hintbar float"><span class="kbd">Shift</span>constrain <span class="kbd">Alt</span>duplicate <span class="kbd">Ctrl</span>place freely <span class="kbd">Esc</span>cancel</div>`;
  const moved = c2({ x: mx, y: my, cap: 'fw-home', title: 'Fernwood · Home', meta: 'Reference · fernwood.example', cls: 'dragging', sel: true });
  const insp = `<div class="ihead"><span class="kind">${I('reference')}</span><div class="grow"><h3>Fernwood · Home</h3><div class="sub"><span class="chip sq">Reference</span><span>fernwood.example</span></div></div></div>
    <div class="isec"><h4>Position and size <span class="act muted">moving · nothing saved until you drop</span></h4><div class="grid2"><span class="inp live-chg"><span class="lbl">X</span>800</span><span class="inp live-chg"><span class="lbl">Y</span>856</span><span class="inp"><span class="lbl">W</span>240</span><span class="inp"><span class="lbl">H</span>150</span></div>
      <div class="why">${I('info')}Changing values are tinted, not focused: the pointer still owns the drag, so no field shows a focus ring.</div></div>
    <div class="isec"><h4>Reference</h4>${kv2([['Source', 'fernwood.example'], ['Captured', '12 Nov'], ['Rights', '△ Unknown rights'], ['Collection', 'Coffee shops']])}<div class="why">${I('info')}A reference can't be part of a flow.</div></div>
    <div class="isec"><h4>Live region</h4><div class="why">${I('keyboard')}On drop: “Moved Fernwood to 800, 856. Top aligned with Hero second pass, 70 pixel gap.” Esc: “Move cancelled. Nothing changed.”</div></div>`;
  return shell2({ theme, crumb: ['Design', 'Review', 'Canvas'], head: boardHead(), work: sampleBoard({ st: { fw: 'ghost' }, over: over + moved }), insp });
}
