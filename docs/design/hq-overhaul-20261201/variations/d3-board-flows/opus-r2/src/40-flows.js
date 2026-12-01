/* Drafting Table: Resources › Flows screens (board map, player, storyboard, outline) */
const FLOW_CRUMB = (v) => ['Design', 'Resources', 'Flows', v];
const FLOW = [
  { k: 'cart', t: 'Cart', r: '/checkout/cart', st: 'Default', cap: 'lk-cart', v: 'v3' },
  { k: 'pay', t: 'Payment', r: '/checkout/payment', st: 'Default', cap: 'lk-payment', v: 'v2' },
  { k: 'conf', t: 'Confirmation', r: '/checkout/done', st: 'Default', cap: 'lk-confirm', v: 'v1' },
  { k: 'dec', t: 'Payment · Declined', r: '/checkout/payment', st: 'card-declined', cap: 'lk-declined', v: 'v2' },
  { k: 'stat', t: 'Order status', r: '/orders/latest', st: 'Default', cap: 'lk-status', v: 'v1' },
  { k: 'gift', t: 'Gift note', r: '/checkout/gift', st: 'Default', cap: 'lk-gift', v: 'v1' },
];
const fl = (k) => FLOW.find((f) => f.k === k);
function flowHead(view) {
  const views = [['player', 'Player'], ['storyboard', 'Storyboard'], ['outline', 'Outline'], ['mapview', 'Board']];
  return `<span class="btn ghost sm" data-css="padding:0 8px;color:var(--hq-text)">${I('flow')}<b data-css="font-weight:600">Checkout flow</b>${I('chevd', 'sm')}</span>
    <span class="chip">Web</span><span class="chip bad">${I('alert')}1 issue</span><span class="grow"></span>
    <div class="seg">${views.map(([i, t]) => `<span class="${t === view ? 'on' : ''}">${I(i)}${t}</span>`).join('')}</div><span class="vsep"></span>
    <span class="btn sm">${I('grid')}Place on canvas</span><span class="ibtn">${I('more')}</span>`;
}
function flowsSide() {
  const f = (t, n, on, ex = '') => `<div class="snav-i ${on ? 'on' : ''}">${I('flow')}<span class="grow ellip">${t}</span>${ex}<span class="count">${n}</span></div>`;
  return resourcesNav('Flows') + `<div class="side-sec-head"><span class="eyebrow">Saved flows</span><span class="ibtn sm">${I('search', 'sm')}</span></div>
    <div class="snav" data-css="padding-top:0">${f('Checkout flow', 5, true)}${f('Signup flow', 3)}${f('Subscribe and save', 4)}
      <div class="eyebrow" data-css="padding:10px 8px 4px">Other projects</div>${f('Market day map', 3, false, `<span class="subtle" title="Switches project">${I('external', 'sm')}</span>`)}</div>
    <div data-css="padding:4px 16px 12px;margin-top:auto"><span class="btn sm block">${I('record')}Record a flow in live preview</span><div class="meta" data-css="margin-top:6px">Capture pages in the live preview, then add each screen to a flow.</div></div>`;
}
const fnode = (k, x, y, cls = '', extra = '') => {
  const f = fl(k);
  return `<div class="fnode ${cls}" data-css="${px({ left: x, top: y, width: 140, height: 124 })}"><div class="tw" data-css="height:88px">${wellBox(f.cap, 'position:absolute;inset:0')}${extra}</div>
    <div class="nl" data-css="padding:4px 8px"><b>${f.t}</b><span>${f.r}</span></div></div>`;
};
const sn = (n) => `<b data-css="display:inline-grid;place-items:center;width:14px;height:14px;border-radius:50%;background:var(--hq-flow-path);color:var(--hq-on-accent);font:700 9px/1 var(--hq-font-family-sans);margin-left:-4px">${n}</b>`;
function flowMapBoard({ sel = 'pay', cur = 'conf', compact = false } = {}) {
  const X = [20, 234, 448, 662], Y = [64, 248];
  const nodes = fnode('cart', X[0], Y[0], sel === 'cart' ? 'sel' : '') + fnode('pay', X[1], Y[0], sel === 'pay' ? 'sel' : '')
    + fnode('conf', X[2], Y[0], (cur === 'conf' ? 'cur ' : '') + (sel === 'conf' ? 'sel' : ''), `<span class="chip acc" data-css="position:absolute;left:6px;top:6px;height:18px;font-size:10px;background:var(--hq-surface-overlay)">${I('play')}Last played</span>`)
    + fnode('dec', X[2], Y[1]) + fnode('stat', X[3], Y[0]);
  const cols = ['Start', 'Step 1', 'Step 2', 'Step 3'].map((t, i) => `<span class="fcol-label" data-css="left:${X[i]}px;top:38px">${t}</span>`).join('');
  const links = linksSvg(
    conn([[160, 108], [234, 108]], { g: 'g-path' }) + conn([[374, 108], [448, 108]], { g: 'g-path' })
    + conn([[374, 150], [411, 150], [411, 292], [448, 292]]) + conn([[448, 336], [304, 336], [304, 188]])
    + conn([[588, 108], [662, 108]]) + conn([[518, 188], [518, 222], [534, 222]], { g: 'g-exit', head: 'none' })
    + conn([[732, 188], [732, 222], [744, 222]], { g: 'g-back', head: 'none' }) + conn([[90, 188], [90, 222], [104, 222]], { g: 'g-broken', head: 'none' }));
  const labels = label(197, 108, `${sn(1)}Continue`, 'path') + label(411, 108, `${sn(2)}Pay now`, 'path') + label(411, 221, 'Use test card') + label(372, 336, 'Try again')
    + label(625, 108, 'Track order')
    + `<span class="stub" data-css="left:534px;top:222px">${I('external')}Share receipt · exits</span><span class="stub" data-css="left:744px;top:222px">${I('back')}Back</span>`
    + `<span class="stub broken" data-css="left:104px;top:222px">${I('unlink')}Apply promo · no screen</span>`
    + `<span class="start-pill" data-css="left:20px;top:58px;transform:translateY(-100%)">${I('play')}Start</span>`;
  const tray = `<div data-css="position:absolute;left:20px;top:420px;right:250px;height:1px;background:var(--hq-border)"></div><div class="row" data-css="position:absolute;left:20px;top:430px;gap:12px"><span class="fcol-label" data-css="position:static">Not reachable from start · 1</span><span class="meta">No link points here. Link to it from a screen, or remove it from the flow.</span></div>`
    + fnode('gift', 20, 458, 'unreach');
  const legend = `<div class="float legend">${[['', 'Link'], ['g-back', 'Back'], ['g-exit', 'Exit'], ['g-broken', 'Broken'], ['g-path', 'Last played']].map(([g, t]) => `<span class="lg"><svg viewBox="0 0 26 10" class="links" data-css="position:static;width:26px;height:10px">${conn([[1, 5], [25, 5]], { g, head: g === 'g-exit' || g === 'g-back' || g === 'g-broken' ? 'none' : 'tri' })}</svg>${t}</span>`).join('')}</div>`;
  return `<div class="board"><div class="world">${cols}${nodes}${links}${labels}${tray}</div>${legend}
    ${minimap([[6, 10, 26, 24], [44, 10, 26, 24, 'sel'], [82, 10, 26, 24], [82, 44, 26, 24], [120, 10, 26, 24], [6, 84, 26, 24]], [2, 2, 166, 124])}${zoomCluster('64%')}</div>`;
}
function inspFlowNode() {
  return `<div class="ihead"><span class="kind">${I('screen')}</span><div class="grow"><h3>Payment</h3><div class="sub"><span class="mono">/checkout/payment</span><span>· Default state</span></div></div><span class="ibtn sm">${I('more')}</span></div>
  <div class="isec">${wellBox('lk-payment', 'width:100%;height:178px;border-radius:8px')}
    <div class="row" data-css="gap:6px"><span class="btn sm primary">${I('play')}Play from here</span><span class="btn sm">${I('grid')}Show on canvas</span><span class="ibtn">${I('live')}</span></div></div>
  <div class="isec"><h4>Pinned version</h4><dl class="kv"><dt>Version</dt><dd>v2 · Payment step</dd><dt>Captured</dt><dd>1 Dec 10:46 · static capture</dd><dt>Viewport</dt><dd>1280 × 800 @1x</dd></dl></div>
  <div class="isec"><h4>Links out<span class="act meta">2</span></h4>
    <div class="linkrow">${I('arrowr')}<span class="grow"><b>Pay now</b> → Confirmation</span><span class="meta">push · 240</span></div>
    <div class="linkrow">${I('arrowr')}<span class="grow"><b>Use test card</b> → Declined</span><span class="meta">push · 240</span></div>
    <span class="btn xs ghost" data-css="align-self:flex-start">${I('plus', 'sm')}Add hotspot link</span></div>
  <div class="isec"><h4>Links in<span class="act meta">2</span></h4>
    <div class="linkrow">${I('arrowl')}<span class="grow">From <b>Cart</b> · Continue</span></div>
    <div class="linkrow">${I('arrowl')}<span class="grow">From <b>Declined</b> · Try again</span></div></div>
  <div class="isec"><h4>Flow issues<span class="act meta">2</span></h4>
    <div class="notice bad">${I('unlink')}<div><b>Apply promo</b> on Cart points to a screen that is not in this flow.<div data-css="margin-top:4px"><span class="btn xs">Choose target</span></div></div></div>
    <div class="notice warn">${I('alert')}<div><b>Gift note</b> cannot be reached from Start.</div></div></div>`;
}
function scrFlowBoard(theme) {
  return shell({ theme, tab: 'Resources', crumb: FLOW_CRUMB('Board'), side: flowsSide(), head: flowHead('Board'), work: flowMapBoard(), insp: inspFlowNode() });
}
/* ---------- Player ---------- */
function scrFlowPlayer(theme) {
  const k = 600 / 1280;
  const hs = (x, y, w, h, t, cls = '') => `<span class="hotspot ${cls}" data-css="${px({ left: x * k, top: y * k, width: w * k, height: h * k })}"><b>${t}</b></span>`;
  const frame = `<div class="frame" data-css="width:600px;height:375px">${wellBox('lk-payment', 'position:absolute;inset:0')}
     ${hs(48, 84, 160, 30, '‹ Back to basket → Cart')}${hs(52, 596, 528, 64, 'Pay now → Confirmation')}${hs(52, 676, 170, 32, 'Use a test card → Declined', 'below')}</div>`;
  const thumbs = [['cart', 'seen'], ['pay', 'on'], ['conf', ''], ['dec', ''], ['stat', '']];
  const joins = [['arrowr', 'path'], ['arrowr', ''], ['', ''], ['', '']];
  const strip = thumbs.map(([key, c], i) => `<div class="thumb ${c}"><div class="tw">${wellBox(fl(key).cap, 'width:100%;height:100%')}</div><div class="tl"><b>${i + 1}</b>${fl(key).t}</div></div>`
    + (i < 4 ? `<div class="join ${joins[i][1]}" title="${joins[i][0] ? 'Linked' : 'List order only'}">${joins[i][0] ? I(joins[i][0]) : '<span data-css="width:4px;height:4px;border-radius:50%;background:currentColor;display:block"></span>'}</div>` : '')).join('');
  const work = `<div class="stage"><div class="evid">${I('info')}<span>Web approximation — prototype playback, not native evidence</span><span class="grow"></span><span class="chip line">${I('image')}Saved captures</span></div>
    <div class="stage-main"><span class="pos-pill"><span class="n">2 / 5</span><b>Payment</b><span class="subtle">Default</span></span>
      <span class="navbtn" data-css="left:24px">${I('prev', 'lg')}</span>${frame}<span class="navbtn" data-css="right:24px">${I('next', 'lg')}</span>
      <span class="meta" data-css="position:absolute;bottom:12px;left:50%;transform:translateX(-50%)">Saved captures are still images recorded from the live preview, not the live page.</span></div>
    <div class="transport"><span class="btn sm ghost">${I('start')}Start</span><span class="btn sm">${I('prev')}Previous</span><span class="btn sm">Next${I('next')}</span><span class="vsep"></span>
      <span class="btn sm ghost">${I('back')}Back along links</span><span class="vsep"></span><span class="btn sm ghost" data-css="background:var(--hq-surface-selected);color:var(--hq-text-selected)">${I('hotspot')}Hotspots <span class="kbd">H</span></span>
      <span class="grow"></span><span class="btn sm">${I('live')}Show this page in the live preview</span></div>
    <div data-css="padding:0 12px;background:var(--hq-surface)"><div class="progress"><i data-css="width:40%"></i></div></div>
    <div class="strip">${strip}</div></div>`;
  const insp = `<div class="ihead"><span class="kind">${I('player')}</span><div class="grow"><h3>Payment</h3><div class="sub">Screen 2 of 5 · arrived by <b data-css="font-weight:600">Continue</b> (push)</div></div></div>
    <div class="isec"><h4>This screen</h4><dl class="kv"><dt>Route</dt><dd class="mono">/checkout/payment</dd><dt>State</dt><dd>Default</dd><dt>Viewport</dt><dd>1280 × 800 @1x</dd><dt>Version</dt><dd>v2 · pinned</dd></dl></div>
    <div class="isec"><h4>Links on this screen<span class="act meta">3</span></h4>
      ${[['arrowr', 'Pay now', 'Confirmation'], ['arrowr', 'Use a test card', 'Declined'], ['back', '‹ Back to basket', 'Cart']].map(([i, a, b]) => `<div class="linkrow">${I(i)}<span class="grow"><b>${a}</b> → ${b}</span>${I('play', 'sm')}</div>`).join('')}</div>
    <div class="isec"><h4>Live preview</h4><span class="btn sm block">${I('live')}Show this page in the live preview</span><div class="meta">The live page is current and may differ from this capture.</div></div>
    <div class="isec"><h4>Playback history<span class="act meta">2 steps</span></h4>
      <ol data-css="margin:0;padding-left:18px;font-size:12px;line-height:20px;color:var(--hq-text-muted)"><li>Started at <b data-css="color:var(--hq-text)">Cart</b></li><li><b data-css="color:var(--hq-text)">Continue</b> → Payment <span class="subtle">(push)</span></li></ol>
      <div class="meta">Each step is labelled web approximation, never native evidence.</div></div>
    <div class="isec"><h4>Capture details<span class="act">${I('chevr', 'sm')}</span></h4></div>`;
  return shell({ theme, tab: 'Resources', crumb: FLOW_CRUMB('Player'), side: flowsSide(), head: flowHead('Player'), work, insp });
}
/* ---------- Storyboard ---------- */
function sbCard(key, n, x, y, cls = '') {
  const f = fl(key);
  return `<div class="fnode ${cls}" data-css="${px({ left: x, top: y, width: 150, height: 138 })}"><div class="tw" data-css="height:94px">${wellBox(f.cap, 'position:absolute;inset:0')}<span class="chip" data-css="position:absolute;left:6px;top:6px;height:18px;background:var(--hq-surface-overlay);color:var(--hq-text);font-weight:700">${n}</span></div>
    <div class="nl" data-css="padding:5px 8px"><b>${f.t}</b><span>${f.r}${f.st !== 'Default' ? ' · ' + f.st : ''}</span></div></div>`;
}
function scrFlowStoryboard(theme) {
  const X = [24, 222, 420, 618], Y0 = 54, Y1 = 290;
  const cards = sbCard('cart', 1, X[0], Y0) + sbCard('pay', 2, X[1], Y0, 'sel') + sbCard('conf', 3, X[2], Y0) + sbCard('stat', 5, X[3], Y0) + sbCard('dec', 4, X[2], Y1);
  const links = linksSvg(conn([[174, 101], [222, 101]]) + conn([[372, 101], [420, 101]]) + conn([[570, 101], [618, 101]])
    + conn([[297, 192], [297, 337], [420, 337]]) + conn([[495, 428], [495, 446], [250, 446], [250, 192]], { g: 'g-back' }));
  const lbl = (x, y, a, b) => `<span class="cn-label" data-css="left:${x}px;top:${y}px;flex-direction:column;height:auto;padding:3px 8px;line-height:13px;border-radius:8px"><b data-css="color:var(--hq-text);font-weight:600">${a}</b><span class="subtle">${b}</span></span>`;
  const labels = lbl(198, 140, 'Continue', 'push · 240') + lbl(396, 140, 'Pay now', 'push · 240') + lbl(594, 140, 'Track order', 'push · 240') + lbl(358, 337, 'Use test card', 'push · 240') + lbl(372, 446, 'Try again', 'back to 2');
  const rows = `<span class="fcol-label" data-css="left:24px;top:24px">Main path</span><span class="fcol-label" data-css="left:420px;top:262px">Branch from 2 · Payment</span><span class="fcol-label" data-css="left:24px;top:478px">Not reachable from start</span>
    <div data-css="position:absolute;left:24px;right:24px;top:466px;height:1px;background:var(--hq-border)"></div>`
    + sbCard('gift', '–', X[0], 500, 'unreach') + `<div class="stub" data-css="left:618px;top:258px">${I('external')}Share receipt · exits from 3</div><div class="stub broken" data-css="left:24px;top:222px">${I('unlink')}Apply promo · no screen</div>`;
  const work = `<div class="board nogrid" data-css="background:var(--hq-surface)"><div class="world">${rows}${cards}${links}${labels}</div></div>`;
  const insp = `<div class="ihead"><span class="kind">${I('flow')}</span><div class="grow"><h3>Checkout flow</h3><div class="sub">Web · 5 screens · 7 links · starts at Cart</div></div><span class="ibtn sm">${I('more')}</span></div>
    <div class="isec"><h4>Pinned versions</h4><div class="row" data-css="flex-wrap:wrap;gap:4px">${['Cart v3', 'Payment v2', 'Confirmation v1', 'Declined v2'].map((t) => `<span class="chip line">${I('pin')}${t}</span>`).join('')}<span class="chip">+2</span></div>
      <div class="meta">Each screen shows the exact version it was captured from. Nothing rebinds to “latest”.</div></div>
    <div class="isec"><h4>Transitions</h4><dl class="kv"><dt>Push</dt><dd>5 links · 240 ms</dd><dt>Pop</dt><dd>1 link</dd><dt>Exit</dt><dd>1 link (recorded, never opened)</dd></dl></div>
    <div class="isec"><h4>Issues<span class="act meta">2</span></h4>
      <div class="notice bad">${I('unlink')}<div><b>Apply promo</b> on Cart points to a screen that is not in this flow.</div></div>
      <div class="notice warn">${I('alert')}<div><b>Gift note</b> cannot be reached from Start.</div></div></div>
    <div class="isec"><h4>Share</h4><div class="row" data-css="gap:6px"><span class="btn sm">${I('star')}Rate in Taste</span><span class="btn sm">${I('grid')}Place on canvas</span></div></div>`;
  return shell({ theme, tab: 'Resources', crumb: FLOW_CRUMB('Storyboard'), side: flowsSide(), head: flowHead('Storyboard'), work, insp });
}
/* ---------- Outline ---------- */
function scrFlowOutline(theme) {
  const scr = (n, key, chips = '', cls = '') => `<div class="row ${cls}" data-css="height:40px;padding:0 10px;border-radius:8px;gap:10px">${I('chevd', 'sm')}<span class="chip sq" data-css="font-weight:700;color:var(--hq-text)">${n}</span>
    <span data-css="width:54px;height:34px;border-radius:4px;overflow:hidden;flex:none;outline:1px solid var(--hq-border)">${wellBox(fl(key).cap, 'width:100%;height:100%')}</span>
    <b data-css="font-weight:600">${fl(key).t}</b><span class="mono subtle">${fl(key).r}</span>${chips}</div>`;
  const ln = (icon, a, b, meta, cls = '', ex = '') => `<div class="row ${cls}" data-css="height:30px;padding:0 10px 0 52px;border-radius:7px;gap:8px;font-size:12.5px">${I(icon, 'sm')}<b data-css="font-weight:600">${a}</b><span class="subtle">→</span><span>${b}</span><span class="grow"></span>${ex}<span class="meta">${meta}</span></div>`;
  const list = `<div data-css="padding:16px 20px;max-width:760px;display:flex;flex-direction:column;gap:2px">
    <div class="row" data-css="padding:0 10px 10px"><span class="eyebrow grow">5 screens · 7 links</span><span class="meta"><span class="kbd">↑</span> <span class="kbd">↓</span> move · <span class="kbd">→</span> expand · <span class="kbd">Enter</span> play from here</span></div>
    ${scr(1, 'cart', '<span class="start-pill" data-css="position:static;transform:none">' + I('play') + 'Start</span>')}
    ${ln('arrowr', 'Continue', 'Payment', 'push · 240 ms')}${ln('unlink', 'Apply promo', 'no screen for route /promo', '', 'bad-row', '<span class="btn xs">Choose target</span>')}
    ${scr(2, 'pay')}
    <div class="row" data-css="height:30px;padding:0 10px 0 52px;border-radius:7px;gap:8px;font-size:12.5px;background:var(--hq-surface-selected);color:var(--hq-text-selected);outline:2px solid var(--hq-focus);outline-offset:1px">${I('arrowr', 'sm')}<b>Pay now</b><span>→</span><span>Confirmation</span><span class="grow"></span><span class="meta" data-css="color:inherit">push · 240 ms</span></div>
    ${ln('arrowr', 'Use test card', 'Payment · Declined', 'push · 240 ms')}${ln('back', '‹ Back to basket', 'Cart', 'pop')}
    ${scr(3, 'conf')}${ln('arrowr', 'Track order', 'Order status', 'push · 240 ms')}${ln('external', 'Share receipt', 'receipt.example (recorded, not opened)', 'exit')}
    ${scr(4, 'dec', '<span class="chip">card-declined</span>')}${ln('arrowr', 'Try again', 'Payment', 'push · 240 ms')}
    ${scr(5, 'stat')}${ln('back', 'Back', 'previous screen', 'pop')}
    <div class="eyebrow" data-css="padding:14px 10px 4px">Not reachable from start</div>${scr('–', 'gift', '<span class="chip warn">' + I('alert') + 'No link points here</span>')}</div>`;
  const work = `<div data-css="position:absolute;inset:0;overflow:hidden;background:var(--hq-surface)">${list}</div>`;
  const insp = `<div class="ihead"><span class="kind">${I('link')}</span><div class="grow"><h3>Pay now</h3><div class="sub">Hotspot on Payment → Confirmation</div></div></div>
    <div class="isec">${wellBox('lk-confirm', 'width:100%;height:178px;border-radius:8px')}<div class="meta">Destination: Confirmation · v1 · /checkout/done</div></div>
    <div class="isec"><h4>Transition</h4><div class="seg" data-css="width:100%">${['Instant', 'Push', 'Fade', 'Modal'].map((t) => `<span class="${t === 'Push' ? 'on' : ''}" data-css="flex:1;justify-content:center">${t}</span>`).join('')}</div>
      <div class="row"><span class="meta" data-css="width:60px">Duration</span><div class="slider"><span class="fill" data-css="width:40%"></span><span class="knob" data-css="left:40%"></span></div><span class="tnum" data-css="width:48px;text-align:right">240 ms</span></div></div>
    <div class="isec"><h4>Hotspot area</h4><div class="grid2"><div class="field tnum"><span class="lbl">X</span>52</div><div class="field tnum"><span class="lbl">Y</span>596</div><div class="field tnum"><span class="lbl">W</span>528</div><div class="field tnum"><span class="lbl">H</span>64</div></div><div class="meta">Source CSS pixels of the 1280 × 800 capture.</div></div>
    <div class="isec"><div class="row" data-css="gap:6px"><span class="btn sm">${I('play')}Play this link</span><span class="btn sm">${I('swap')}Retarget</span></div></div>`;
  return shell({ theme, tab: 'Resources', crumb: FLOW_CRUMB('Outline'), side: flowsSide(), head: flowHead('Outline'), work, insp });
}
