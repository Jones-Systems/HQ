/* Drafting Table: Review › Canvas screens */
const CANVAS_CRUMB = ['Design', 'Review', 'Canvas'];
const POS = {
  cart: [60, 84], pay: [292, 84], conf: [524, 84], h1: [52, 330], h2: [222, 330], note: [392, 330, 136, 127],
  fw: [590, 300], comp: [52, 528], at: [226, 528],
};
function canvasHead({ tool = 'select' } = {}) {
  const tools = [['select', 'Select  V'], ['hand', 'Hand  H'], ['artboard', 'Artboard  F'], ['note', 'Note  N'], ['connector', 'Connector  C']];
  return `${projectChip()}<span class="vsep"></span>
    <div class="tgroup" role="toolbar" aria-label="Canvas tools">${tools.map(([t]) => `<span class="ibtn ${t === tool ? 'on' : ''}">${I(t)}</span>`).join('')}</div>
    <span class="btn sm">${I('plus')}Add${I('chevd', 'sm')}</span>
    <span class="grow"></span>
    <span class="status ok"><span class="dot"></span>Saved</span><span class="vsep"></span>
    <span class="ibtn">${I('undo')}</span><span class="ibtn dis">${I('redo')}</span><span class="vsep"></span>
    <span class="btn sm">${I('play')}Play flow</span><span class="ibtn">${I('keyboard')}</span>`;
}
function layersPanel(sel = ['pay']) {
  const on = (k) => (sel.includes(k) ? 'on' : '');
  const row = (k, depth, icon, name, extra = '', cls = '') => `<div class="lyr ${on(k)} ${cls}" data-css="padding-left:${6 + depth * 16}px">
      ${depth === 0 && cls.includes('ab') ? `<span class="tw">${I(cls.includes('closed') ? 'chevr' : 'chevd', 'sm')}</span>` : `<span class="tw"></span>`}
      <span class="k">${I(icon, 'sm')}</span><span class="name">${name}</span>${extra}<span class="acts">${I('eye')}${I('unlock')}</span></div>`;
  return `<div class="side-sec-head"><span class="eyebrow">Layers</span><span class="ibtn sm">${I('search', 'sm')}</span><span class="ibtn sm">${I('chevd', 'sm')}</span></div>
  <div class="layers">
    ${row('fl', 0, 'flow', 'Checkout flow', '<span class="chip acc sq" data-css="height:18px;font-size:10px">Flow</span>', 'ab')}
    ${row('cart', 1, 'screen', 'Cart · v3')}${row('pay', 1, 'screen', 'Payment · v2')}${row('conf', 1, 'screen', 'Confirmation · v1')}
    ${row('lk', 1, 'link', '3 links from flow', '', 'dim')}
    ${row('hb', 0, 'artboard', 'Home explorations', '', 'ab')}
    ${row('h1', 1, 'screen', 'Hero first pass · v1', '', sel.includes('hov-h1') ? 'hov' : '')}${row('h2', 1, 'screen', 'Hero second pass · v2', `<span class="badge row" data-css="gap:2px">${I('comment', 'sm')}2</span>`)}
    ${row('note', 1, 'note', 'Try a quieter hero')}
    ${row('fw', 0, 'reference', 'Fernwood · Home')}${row('at', 0, 'reference', 'Atlas · Market')}${row('comp', 0, 'component', 'Button · Primary')}
    ${row('cn', 0, 'connector', 'Inspired by', '', '')}
    ${row('pi', 0, 'artboard', 'Pricing ideas', '<span class="badge meta">2</span>', 'ab closed')}
    ${row('su', 0, 'screen', 'Signup · Welcome', `<span class="badge">${I('eyeoff', 'sm')}</span>`, 'dim')}
  </div>`;
}
/** The board composition shared by the canvas screens. */
function boardItems(o = {}) {
  const s = o.state || {};
  const cls = (k) => (s[k] || '');
  const cards = [
    artboard(28, 44, 684, 208, 'Checkout flow', { icon: 'flow', chips: '<span class="chip acc sq">Flow · 3 screens</span><span class="chip sq">' + I('play') + 'Play</span>', cls: cls('fl') }),
    artboard(28, 300, 520, 180, 'Home explorations', { cls: cls('hb') }),
    screenCard({ x: 60, y: 84, cap: 'lk-cart', title: 'Cart', meta: 'v3', cls: cls('cart') }),
    screenCard({ x: 292, y: 84, cap: 'lk-payment', title: 'Payment', meta: 'v2', cls: cls('pay') }),
    screenCard({ x: 524, y: 84, cap: 'lk-confirm', title: 'Confirmation', meta: 'v1', cls: cls('conf') }),
    screenCard({ x: 52, y: 330, cap: 'lk-home-v1', title: 'Hero first pass', meta: 'v1', cls: cls('h1') }),
    screenCard({ x: 222, y: 330, cap: 'lk-home-v2', title: 'Hero second pass', meta: 'v2', cls: cls('h2'), pins: [['A', 26, 14], ['B', 104, 50]] }),
    note(392, 330, 136, 127, 'Try a quieter hero: drop the second button, keep the teapot.', { tint: cls('noteTint') || '' }),
    o.fwAt ? '' : screenCard({ x: 590, y: 300, cap: 'fw-home', title: 'Fernwood · Home', meta: 'Reference', prov: 'fernwood.example', cls: cls('fw') }),
    compCard({ x: 52, y: 528, inner: CMP.button('primary', 'Add to basket', 'sm'), title: 'Button · Primary', meta: 'Component · r3 · 4 variants', cls: cls('comp') }),
    screenCard({ x: 226, y: 528, cap: 'at-market', title: 'Atlas · Market', meta: 'Reference', prov: 'atlas.example', cls: cls('at') }),
  ];
  const flowLinks = conn([[210, 131], [292, 131]], { g: o.path ? 'g-path' : '' }) + conn([[442, 131], [524, 131]], { g: o.path ? 'g-path' : '' })
    + conn([[367, 211], [367, 234], [135, 234], [135, 211]], { g: 'g-back' });
  const links = linksSvg(flowLinks + (o.extraLinks || ''));
  const labels = label(251, 131, 'Continue', o.path ? 'path' : '') + label(483, 131, 'Pay now', o.path ? 'path' : '') + label(251, 234, 'Back', '', 'back')
    + `<span class="start-pill" data-css="left:58px;top:72px">${I('play')}Start</span>` + (o.extraLabels || '');
  return `<div class="board"><div class="world">${cards.join('')}${links}${labels}${o.over || ''}</div>
    ${o.noMini ? '' : minimap([[5, 8, 120, 37, 'ab'], [11, 15, 26, 22], [52, 15, 26, 22, o.miniSel === 'pay' ? 'sel' : ''], [93, 15, 26, 22], [5, 53, 92, 32, 'ab'], [9, 58, 26, 22, o.miniSel === 'h' ? 'sel' : ''], [39, 58, 26, 22, o.miniSel === 'h' ? 'sel' : ''], [69, 58, 24, 22, o.miniSel === 'h' ? 'sel' : ''], [104, 53, 26, 22], [9, 93, 26, 16], [40, 93, 26, 22], [146, 8, 54, 37, 'ab'], [151, 15, 20, 20], [175, 15, 20, 20]], [2, 2, 144, 124])}
    ${zoomCluster('42%')}${o.hint || ''}</div>`;
}
const ftb = (x, y, inner, cls = '') => `<div class="float ftb ${cls}" data-css="left:${x}px;top:${y}px;transform:translateX(-50%)">${inner}</div>`;
function inspScreen() {
  return `<div class="ihead"><span class="kind">${I('screen')}</span><div class="grow"><h3>Payment</h3><div class="sub"><span class="chip sq">${I('image')}Static capture</span><span>Checkout flow · 2 of 3</span></div></div><span class="ibtn sm">${I('more')}</span></div>
  <div class="itabs"><div class="seg"><span class="on">Design</span><span>Links 3</span><span>Notes 2</span></div></div>
  <div class="isec"><h4>Position and size<span class="act"><span class="ibtn sm on">${I('ratio', 'sm')}</span></span></h4>
    <div class="grid2"><div class="field tnum"><span class="lbl">X</span>1104</div><div class="field tnum"><span class="lbl">Y</span>200</div><div class="field tnum"><span class="lbl">W</span>480</div><div class="field tnum"><span class="lbl">H</span>300</div></div>
    <div class="row"><span class="btn xs ghost">${I('refresh', 'sm')}Reset to 1280 × 800</span><span class="grow"></span><span class="meta">Grid 8</span></div></div>
  <div class="isec"><h4>Arrange<span class="act meta">to artboard</span></h4><div class="iconrow">${['alignl', 'alignc', 'alignr', 'alignt', 'alignm', 'alignb'].map((i) => `<span class="ibtn">${I(i)}</span>`).join('')}<span class="ibtn">${I('front')}</span></div></div>
  <div class="isec"><h4>Pinned version</h4>
    <div class="pinrow"><div class="th">${wellBox('lk-payment', 'width:52px;height:34px')}</div><div class="grow" data-css="min-width:0"><b data-css="font-size:12.5px">v2 · Payment step</b><div class="meta">1 Dec 10:46 · 1280 × 800 @1x</div></div>${I('chevd')}</div>
    <div class="notice">${I('info')}<div><b>v3 is newer.</b> This card stays on v2 until you re-pin it.<div data-css="margin-top:4px"><span class="btn xs">Re-pin to v3</span> <span class="btn xs ghost">Compare v2 and v3</span></div></div></div></div>
  <div class="isec"><h4>In flow: Checkout<span class="act"><span class="btn xs ghost">${I('play', 'sm')}Play from here</span></span></h4>
    <div class="linkrow">${I('arrowl')}<span class="grow">From <b>Cart</b> · Continue</span><span class="meta">push</span></div>
    <div class="linkrow">${I('arrowr')}<span class="grow"><b>Pay now</b> → Confirmation</span><span class="meta">push · 240 ms</span></div>
    <div class="linkrow">${I('back')}<span class="grow"><b>Back</b> → previous</span><span class="meta">pop</span></div>
    <div class="meta">Links come from the saved flow; editing one edits the flow.</div></div>
  <div class="isec"><h4>Source<span class="act">${I('chevd', 'sm')}</span></h4><dl class="kv"><dt>Route</dt><dd class="mono">/checkout/payment</dd><dt>Provider</dt><dd>Project views</dd><dt>Digest</dt><dd class="mono">sha256:9f1c…a07e</dd></dl></div>
  <div class="isec"><div class="row" data-css="gap:16px"><span class="row" data-css="gap:6px"><span class="check"></span>Locked</span><span class="row" data-css="gap:6px"><span class="check"></span>Hidden</span></div></div>`;
}
function scrCanvas(theme) {
  const tb = ftb(367, 39, `<span class="tbtn">${I('play')}Play from here</span><span class="tbtn">${I('compare')}Compare</span><span class="ibtn">${I('external')}</span><span class="vsep"></span><span class="ibtn">${I('duplicate')}</span><span class="ibtn">${I('lock')}</span><span class="ibtn">${I('comment')}</span><span class="ibtn">${I('more')}</span>`, 'enter-float');
  const over = selbox(292, 84, 150, 127, { cls: 'sel-appear' }) + tb;
  return shell({ theme, crumb: CANVAS_CRUMB, side: reviewNav('Canvas') + layersPanel(['pay']), head: canvasHead(), work: boardItems({ over, miniSel: 'pay' }), insp: inspScreen() });
}
function inspMulti() {
  return `<div class="ihead"><span class="kind">${I('layers')}</span><div class="grow"><h3>3 selected</h3><div class="sub">2 screens · 1 note · in Home explorations</div></div><span class="ibtn sm">${I('more')}</span></div>
  <div class="isec"><h4>Bounds</h4><div class="grid2"><div class="field tnum"><span class="lbl">X</span>96</div><div class="field tnum"><span class="lbl">Y</span>760</div><div class="field tnum"><span class="lbl">W</span>1136</div><div class="field tnum"><span class="lbl">H</span>Mixed</div></div></div>
  <div class="isec"><h4>Align</h4><div class="iconrow">${['alignl', 'alignc', 'alignr', 'alignt', 'alignm', 'alignb'].map((i, n) => `<span class="ibtn ${n === 3 ? 'on' : ''}">${I(i)}</span>`).join('')}</div>
    <h4 data-css="margin-top:4px">Distribute</h4><div class="row"><div class="iconrow"><span class="ibtn">${I('disth')}</span><span class="ibtn">${I('distv')}</span></div><div class="field tnum" data-css="width:92px"><span class="lbl" data-css="width:auto">Gap</span>40</div><span class="btn xs">${I('tidy', 'sm')}Tidy up</span></div></div>
  <div class="isec"><h4>Arrange</h4><div class="row" data-css="flex-wrap:wrap;gap:6px"><span class="btn xs">${I('group', 'sm')}Frame selection</span><span class="btn xs">${I('front', 'sm')}Bring to front</span><span class="btn xs">${I('lock', 'sm')}Lock all</span></div></div>
  <div class="isec"><h4>Do more with these</h4>
    <div class="linkrow">${I('compare')}<span class="grow"><b>Compare</b> Hero v1 with Hero v2</span>${I('arrowr', 'sm')}</div>
    <div class="linkrow">${I('flow')}<span class="grow"><b>Make a flow</b> from 2 screens</span>${I('arrowr', 'sm')}</div>
    <div class="meta">Notes are skipped where they do not apply.</div></div>
  <div class="isec"><h4>Selection</h4>
    ${[['screen', 'Hero first pass', 'v1'], ['screen', 'Hero second pass', 'v2'], ['note', 'Try a quieter hero', 'Note']].map(([i, t, m]) => `<div class="row" data-css="font-size:12px">${I(i, 'sm')}<span class="grow ellip">${t}</span><span class="meta">${m}</span><span class="ibtn sm">${I('x', 'sm')}</span></div>`).join('')}</div>`;
}
const cursor = (x, y) => `<svg data-css="position:absolute;left:${x}px;top:${y}px;width:18px;height:22px;z-index:40;overflow:visible" viewBox="0 0 18 22"><path d="M1 1l14 8-6 1.6L6.4 17z" fill="#111" stroke="#fff" stroke-width="1.4" stroke-linejoin="round"/></svg>`;
function contextMenu(x, y) {
  const it = (icon, t, sc = '', c = '') => `<div class="mi ${c}">${I(icon)}<span>${t}</span>${sc ? `<span class="sc">${sc}</span>` : ''}</div>`;
  return `<div class="menu" data-css="left:${x}px;top:${y}px;width:236px">${it('cut', 'Cut', 'Ctrl X')}${it('duplicate', 'Copy', 'Ctrl C')}${it('paste', 'Paste here', 'Ctrl V')}${it('duplicate', 'Duplicate', 'Ctrl D')}<div class="hsep"></div>
    ${it('alignl', 'Align', '›', 'hov')}${it('disth', 'Distribute', '›')}${it('tidy', 'Tidy up', 'Ctrl Alt T')}${it('group', 'Frame selection', 'Ctrl Alt G')}<div class="hsep"></div>
    ${it('front', 'Bring to front', 'Ctrl Shift ]')}${it('front', 'Send to back', 'Ctrl Shift [')}${it('lock', 'Lock', 'Ctrl Shift L')}${it('eyeoff', 'Hide', 'Ctrl Shift H')}<div class="hsep"></div>
    ${it('fitsel', 'Zoom to selection', 'Shift 2')}${it('compare', 'Compare 2 screens')}<div class="hsep"></div>${it('trash', 'Remove from board', 'Del', 'danger')}</div>
    <div class="menu" data-css="left:${x + 232}px;top:${y + 128}px;width:auto;min-width:0"><div class="mgrid" data-css="grid-template-columns:repeat(3,30px)">${['alignl', 'alignc', 'alignr', 'alignt', 'alignm', 'alignb'].map((i) => `<span class="ibtn">${I(i)}</span>`).join('')}</div></div>`;
}
function scrCanvasMulti(theme) {
  const tb = `<div class="float ftb below" data-css="left:290px;top:466px;transform:translateX(-50%)"><span class="count">3 selected</span><span class="vsep"></span>${['alignl', 'alignc', 'alignr', 'alignt', 'alignm', 'alignb'].map((i) => `<span class="ibtn">${I(i)}</span>`).join('')}<span class="vsep"></span><span class="ibtn">${I('disth')}</span><span class="ibtn">${I('tidy')}</span><span class="vsep"></span><span class="tbtn">${I('group')}Frame</span><span class="ibtn">${I('more')}</span></div>`;
  const over = selbox(52, 330, 150, 127, { cls: 'thin', handles: false }) + selbox(222, 330, 150, 127, { cls: 'thin', handles: false }) + selbox(392, 330, 136, 127, { cls: 'thin', handles: false })
    + selbox(52, 330, 476, 127) + tb + contextMenu(486, 232) + cursor(478, 372);
  return shell({ theme, crumb: CANVAS_CRUMB, side: reviewNav('Canvas') + layersPanel(['h1', 'h2', 'note']), head: canvasHead(), work: boardItems({ over, miniSel: 'h' }), insp: inspMulti() });
}
function inspRef(live) {
  return `<div class="ihead"><span class="kind">${I('reference')}</span><div class="grow"><h3>Fernwood · Home</h3><div class="sub"><span class="chip sq">${I('reference')}Reference</span><span class="chip ok">${I('checkc')}Permitted</span></div></div><span class="ibtn sm">${I('more')}</span></div>
  <div class="isec"><h4>Position and size</h4><div class="grid2"><div class="field tnum ${live ? 'focus' : ''}"><span class="lbl">X</span>${live ? '800' : '1180'}</div><div class="field tnum ${live ? 'focus' : ''}"><span class="lbl">Y</span>${live ? '1056' : '600'}</div><div class="field tnum"><span class="lbl">W</span>480</div><div class="field tnum"><span class="lbl">H</span>300</div></div>
    ${live ? '<div class="meta">Moving · values update live; nothing is saved until you drop.</div>' : ''}</div>
  <div class="isec"><h4>Reference</h4><dl class="kv"><dt>Source</dt><dd>fernwood.example / home</dd><dt>Captured</dt><dd>12 Nov · observed</dd><dt>Rights</dt><dd>Permitted · owner-judged</dd><dt>Collection</dt><dd>Subscriptions</dd></dl>
    <div class="row"><span class="btn xs">${I('external', 'sm')}Open in References</span><span class="btn xs ghost">${I('compare', 'sm')}Compare</span></div></div>
  <div class="isec"><h4>Board links</h4><div class="linkrow">${I('arrowl')}<span class="grow">From <b>Hero second pass</b> · Inspired by</span></div></div>`;
}
function scrCanvasDrag(theme) {
  const dragged = `<div data-css="position:absolute;left:400px;top:528px;width:150px;height:127px">${screenCard({ x: 0, y: 0, cap: 'fw-home', title: 'Fernwood · Home', meta: 'Reference', prov: 'fernwood.example', cls: 'dragging' })}</div>`;
  const ghost = `<div class="card ghost-origin" data-css="left:590px;top:300px;width:150px;height:127px"></div>`;
  const guides = `<div class="guide y" data-css="left:46px;top:528px;width:510px"></div>`
    + `<div class="guide y" data-css="left:202px;top:591px;width:24px"></div><div class="guide y" data-css="left:376px;top:591px;width:24px"></div>`
    + `<div class="guide x" data-css="left:202px;top:585px;height:12px"></div><div class="guide x" data-css="left:226px;top:585px;height:12px"></div><div class="guide x" data-css="left:376px;top:585px;height:12px"></div><div class="guide x" data-css="left:400px;top:585px;height:12px"></div>`
    + `<span class="dist" data-css="left:214px;top:604px">24</span><span class="dist" data-css="left:388px;top:604px">24</span>`
    + `<span class="size-badge" data-css="left:475px;top:663px">X 800 · Y 1056</span>`;
  const hint = `<div class="hintbar"><span class="float" data-css="position:static;padding:4px 10px;gap:10px;font-size:11.5px;color:var(--hq-text-muted)"><span><span class="kbd">Shift</span> constrain</span><span><span class="kbd">Alt</span> duplicate</span><span><span class="kbd">Ctrl</span> no snapping</span><span><span class="kbd">Esc</span> cancel</span></span></div>`;
  const over = ghost + guides + dragged + selbox(400, 528, 150, 127, { cls: 'thin', handles: false });
  return shell({ theme, crumb: CANVAS_CRUMB, side: reviewNav('Canvas') + layersPanel(['fw']), head: canvasHead(), work: boardItems({ over, fwAt: true, hint }), insp: inspRef(true) });
}
function inspConnector() {
  return `<div class="ihead"><span class="kind">${I('connector')}</span><div class="grow"><h3>Connector</h3><div class="sub">Hero second pass → Fernwood · Home</div></div><span class="ibtn sm">${I('more')}</span></div>
  <div class="isec"><h4>Label</h4><div class="field focus">Inspired by<span data-css="width:1px;height:13px;background:var(--hq-text)"></span></div></div>
  <div class="isec"><h4>Route</h4><div class="seg" data-css="width:100%"><span class="on" data-css="flex:1;justify-content:center">Elbow</span><span data-css="flex:1;justify-content:center">Curved</span><span data-css="flex:1;justify-content:center">Straight</span></div>
    <div class="row meta">${I('sparkle', 'sm')}Routes around cards; drag the midpoint to bend it.</div></div>
  <div class="isec"><h4>Line and ends</h4><div class="grid2"><div class="field select">Solid${I('chevd', 'sm')}</div><div class="field select">1.5 px${I('chevd', 'sm')}</div>
    <div class="field select"><span class="meta">Start</span> None${I('chevd', 'sm')}</div><div class="field select"><span class="meta">End</span> Arrow${I('chevd', 'sm')}</div></div>
    <div class="row" data-css="gap:6px"><span class="meta" data-css="width:44px">Colour</span>${['var(--hq-connector)', 'var(--hq-accent)', 'var(--hq-success)', 'var(--hq-warning)'].map((c, i) => `<span data-css="width:20px;height:20px;border-radius:6px;background:${c};${i === 0 ? 'box-shadow:0 0 0 2px var(--hq-surface),0 0 0 3.5px var(--hq-focus)' : ''}"></span>`).join('')}</div></div>
  <div class="isec"><h4>Ends</h4>
    <div class="linkrow">${I('screen')}<span class="grow"><b>Hero second pass</b></span><span class="meta">top</span></div>
    <div class="linkrow">${I('reference')}<span class="grow"><b>Fernwood · Home</b></span><span class="meta">top</span></div>
    <div class="row"><span class="btn xs">${I('swap', 'sm')}Swap direction</span><span class="grow"></span><span class="btn xs ghost danger">${I('trash', 'sm')}Delete</span></div></div>
  <div class="isec"><div class="notice">${I('info')}<div>Board links live on this canvas only. Links between flow screens come from the saved flow and are edited there.</div></div></div>`;
}
function scrCanvasConnect(theme) {
  const link = conn([[297, 330], [297, 276], [665, 276], [665, 300]], { g: 'g-active', tail: true });
  const handles = `<circle class="ep" cx="297" cy="330" r="4.5"/><circle class="ep" cx="665" cy="300" r="4.5"/><rect class="mid" x="477" y="272" width="8" height="8" rx="2" data-css="display:none"/>`;
  const over = label(481, 276, 'Inspired by', 'editing');
  return shell({ theme, crumb: CANVAS_CRUMB, side: reviewNav('Canvas') + layersPanel(['cn']), head: canvasHead(), work: boardItems({ extraLinks: link + handles, over }), insp: inspConnector() });
}
function scrShortcuts(theme) {
  const grp = (t, rows) => `<div><div class="eyebrow" data-css="margin:0 0 6px">${t}</div>${rows.map(([k, d, have]) => `<div class="row" data-css="height:26px;font-size:12.5px"><span class="grow">${d}</span>${have ? '' : '<span class="tag-new">New</span>'}${k.split(' ').map((x) => `<span class="kbd">${x}</span>`).join('')}</div>`).join('')}</div>`;
  const dlg = `<div class="scrim"></div><div class="dialog" data-css="left:250px;top:150px;width:940px;height:520px;padding:20px 24px;display:flex;flex-direction:column;gap:14px">
    <div class="row"><h3 data-css="margin:0;font:var(--hq-type-title)">Keyboard shortcuts</h3><span class="chip">Canvas</span><span class="grow"></span><div class="field" data-css="width:220px">${I('search', 'sm')}<span class="subtle">Search shortcuts</span></div><span class="ibtn">${I('x')}</span></div>
    <div data-css="display:grid;grid-template-columns:1fr 1fr 1fr;gap:20px 28px;overflow:hidden">
    ${grp('Tools', [['V', 'Select', 0], ['H', 'Hand (or hold Space)', 0], ['F', 'Artboard', 0], ['N', 'Note', 0], ['C', 'Connector', 0], ['A', 'Add from project', 0]])}
    ${grp('View', [['+', 'Zoom in', 1], ['−', 'Zoom out', 1], ['Shift 0', 'Zoom to 100%', 1], ['Shift 1', 'Fit everything', 1], ['Shift 2', 'Fit selection', 1], ['M', 'Show minimap', 0]])}
    ${grp('Select', [['Tab', 'Next item', 1], ['Shift Tab', 'Previous item', 1], ['Enter', 'Select focused item', 1], ['Ctrl A', 'Select all', 1], ['Esc', 'Clear selection', 1], ['Shift Click', 'Add to selection', 1]])}
    ${grp('Edit', [['Ctrl Z', 'Undo', 1], ['Ctrl Shift Z', 'Redo', 1], ['Del', 'Remove from board', 1], ['Ctrl D', 'Duplicate', 0], ['Ctrl C', 'Copy', 0], ['Ctrl V', 'Paste', 0]])}
    ${grp('Move and arrange', [['←↑→↓', 'Nudge 1 px', 1], ['Shift ←', 'Nudge 10 px', 1], ['Alt ←', 'Pan the board', 1], ['Ctrl ]', 'Bring forward', 1], ['Ctrl Shift ]', 'Bring to front', 1], ['Ctrl Alt T', 'Tidy up', 0]])}
    ${grp('Flows', [['P', 'Play flow from selection', 0], ['→', 'Next screen (player)', 0], ['←', 'Previous screen (player)', 0], ['Backspace', 'Back along links', 0], ['H', 'Show hotspots (player)', 0], ['L', 'Show in live preview', 0]])}
    </div><div class="row meta" data-css="margin-top:auto"><span class="tag-have">Exists</span> in today's canvas controller (input.ts) when unmarked. <span class="tag-new">New</span> is proposed here.<span class="grow"></span>Press <span class="kbd">?</span> anywhere in Design to open this.</div></div>`;
  return shell({ theme, crumb: CANVAS_CRUMB, side: reviewNav('Canvas') + layersPanel(['pay']), head: canvasHead(), work: boardItems({ over: selbox(292, 84, 150, 127) }), insp: inspScreen(), overlay: dlg });
}
