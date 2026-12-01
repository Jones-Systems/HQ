/* ===== opus-r2: Player, Compare before/after with rail and step-along, Component specimen; each also at 760 x 560 ===== */
const flowSide = () => reviewNav('') + resourcesNav('Flows');
const shot2 = (cap, w, h, over = '') => `<div class="shot2" data-css="width:${w}px;height:${h}px"><div data-hq-content="captured" class="ovl" data-css="inset:0">${CAP[cap]()}</div>${over}</div>`;
// Payment hotspots in source CSS px (1280 x 800)
const PAY_HS = [['A', 56, 600, 520, 56, 'Pay now', 'Confirmation', 'push 240'], ['B', 56, 310, 522, 52, 'Card declined', 'Payment declined', 'modal 240'], ['C', 56, 92, 140, 20, '‹ Back to basket', 'Back', 'pop 240']];
function hsOver(k, hl = 'A') {
  return PAY_HS.map(([l, x, y, w, h]) => `<span class="hs ${l === hl ? 'hl' : ''}" data-css="left:${Math.round(x * k)}px;top:${Math.round(y * k)}px;width:${Math.round(w * k)}px;height:${Math.round(h * k)}px"><i class="${y * k < 18 ? 'in' : ''}">${l}</i></span>`).join('');
}
function flowHead2(view = 'Player', narrow = false) {
  return `<span class="btn ghost sm">${I('flow')}<b>Checkout</b>${I('chevd', 'sm')}</span>${narrow ? '' : '<span class="chip sq">Web</span>'}<span class="chip warn sq">${I('alert')}1</span><span class="vsep"></span>
    ${narrow ? `<span class="btn sm">${I('player')}Player${I('chevd', 'sm')}</span>` : `<div class="seg sm">${['Player', 'Storyboard', 'Outline', 'Board'].map((v) => `<span class="${v === view ? 'on' : ''}">${v}</span>`).join('')}</div>`}
    <span class="grow"></span>${narrow ? '' : `<span class="btn sm">${I('grid')}Show on board</span>`}<span class="ibtn">${I('more')}</span>`;
}
function playerTransport(narrow = false) {
  return `<div class="ptrans"><span class="ibtn" title="Start  Home">${I('start')}</span><span class="ibtn" title="Previous  ←">${I('prev')}</span><span class="btn sm primary">Next${I('chevr', 'sm')}</span><span class="btn sm" title="Back along links  Backspace">${I('back')}${narrow ? '' : 'Back along links'}</span>
    <span class="btn sm" title="Hotspots  H">${I('hotspot')}${narrow ? '' : 'Hotspots'}<span class="kbd">H</span></span>
    <span class="btn sm dis2" title="Needs an open live preview of storefront @ 4f2a91c">${I('live')}${narrow ? 'Live' : 'Show in live preview'}<span class="kbd">L</span></span>
    <span class="grow"></span>${narrow ? `<span class="btn sm">${I('strip')}Screens</span>` : '<span class="muted">2 of 5</span>'}</div>`;
}
function filmstrip() {
  const items = [['lk-cart', 'Cart'], ['lk-payment', 'Payment'], ['lk-confirm', 'Confirmation'], ['lk-declined', 'Payment declined'], ['lk-status', 'Order status']];
  const joins = ['→', '→', '·', '·'];
  return `<div class="prog"><i data-css="width:40%"></i></div><div class="film">${items.map(([c, t], i) => `${i ? `<span class="jn" title="${joins[i - 1] === '→' ? 'link' : 'order only'}">${joins[i - 1]}</span>` : ''}<div class="fi ${i === 1 ? 'on' : ''}"><div class="w2" data-hq-content="captured">${CAP[c]()}</div><b>${i + 1} · ${t}</b></div>`).join('')}
    <span class="grow"></span><span class="legend2"><span>→ link</span><span>${I('back')} back</span><span>· order only</span></span></div>`;
}
function playerInsp() {
  return `<div class="ihead"><span class="kind">${I('screen')}</span><div class="grow"><h3>Payment</h3><div class="sub"><span class="chip sq">v2 · pinned</span><span>Default</span></div></div></div>
    <div class="isec"><h4>Links on this screen <span class="act muted">H shows them</span></h4><div class="hsl">${PAY_HS.map(([l, , , , , lab, to, tr], i) => `<div class="hr ${i === 0 ? 'on' : ''}"><i>${l}</i>${lab} → ${to}<span>${tr}</span></div>`).join('')}</div>
      <div class="why">${I('info')}Letters sit on the capture; destinations live here, so nothing covers captured text. Hover a row to outline its area.</div></div>
    <div class="isec"><h4>Live preview</h4><span class="btn sm dis2">${I('live')}Show in live preview<span class="kbd">L</span></span><div class="why">${I('alert')}<span>Needs an open live preview of <span class="mono">storefront @ 4f2a91c</span>. None is open.</span></div><span class="btn sm">${I('external')}Open that preview</span></div>
    <div class="isec"><h4>This screen</h4>${kv2([['Route', '<span class="mono">/checkout/payment</span>'], ['State', 'Default'], ['Viewport', '1280 × 800'], ['Version', 'v2 · pinned in Checkout']])}<div class="row"><span class="btn sm">${I('grid')}Show on board</span><span class="btn sm">${I('compare')}Compare with v1</span></div></div>
    <div class="isec"><h4>Playback history</h4><div class="why">${I('clock')}1 · Cart → Continue → Payment · web approximation</div></div>`;
}
function scrPlayer2(theme) {
  const k = 0.56, w = Math.round(1280 * k), h = Math.round(800 * k);
  const work = `<div class="pstage"><div class="evbar">${I('info')}Web approximation — prototype playback, not native evidence<span class="scale">Static captures · 1280 × 800 · shown at 56%</span></div>
    <div class="pwrap"><span class="stepchip">2 / 5 · Payment <span>· Default</span></span>${shot2('lk-payment', w, h, hsOver(k))}</div>
    <div>${playerTransport()}${filmstrip()}</div></div>`;
  return shell2({ theme, tab: 'Resources', crumb: ['Design', 'Resources', 'Flows', 'Checkout'], side: flowSide(), head: flowHead2('Player'), work, insp: playerInsp(), sideOn: true });
}
function scrPlayerNarrow(theme) {
  const k = 0.44, w = Math.round(1280 * k), h = Math.round(800 * k);
  const work = `<div class="pstage"><div class="evbar">${I('info')}Web approximation · not native evidence<span class="scale">shown at 44%</span></div>
    <div class="pwrap"><span class="stepchip">2 / 5 · Payment</span>${shot2('lk-payment', w, h, hsOver(k))}</div>${playerTransport(true)}</div>`;
  const sheet = `<div class="sheet2" data-css="top:124px;width:300px"><div class="shh">Links on this screen<span class="grow"></span><span class="ibtn sm">${I('x')}</span></div><div class="isec"><div class="hsl">${PAY_HS.map(([l, , , , , lab, to], i) => `<div class="hr ${i === 0 ? 'on' : ''}"><i>${l}</i>${lab} → ${to}<span></span></div>`).join('')}</div></div>
    <div class="isec"><span class="btn sm dis2">${I('live')}Show in live preview</span><div class="why">${I('alert')}Needs an open live preview of storefront @ 4f2a91c.</div></div></div>`;
  return shell2({ theme, tab: 'Resources', crumb: ['Design', 'Flows', 'Checkout'], head: flowHead2('Player', true), work, overlay: '' }) + '' + sheetWrap(sheet);
}
const sheetWrap = (s) => s.replace('class="sheet2" data-css="top:124px;', 'class="sheet2" data-css="top:128px;right:0;');

/* ---------- Compare ---------- */
function cmpHead(narrow = false) {
  return `${narrow ? `<span class="btn sm">${I('overlay')}Before/after${I('chevd', 'sm')}</span>` : `<div class="seg sm">${['Strip', 'Before/after', 'Swipe', 'Matrix'].map((v) => `<span class="${v === 'Before/after' ? 'on' : ''}">${v}</span>`).join('')}</div>`}
    <span class="vsep"></span><span class="stepc" title="B = the version Checkout pins for this screen. A = the newest version of the same view captured before B.">${I('flow')}Checkout · <b>step 2 of 5</b><span class="ibtn" title="PageUp">‹</span><span class="ibtn" title="PageDown">${I('chevr', 'sm')}</span></span>
    <span class="grow"></span>${narrow ? '' : `<span class="btn sm ghost">${I('link')}Linked</span><span class="status ok"><span class="dot"></span>Saved</span><span class="btn sm">Save layout</span>`}`;
}
const REG = [[56, 300, 522, 64], [52, 478, 330, 34], [56, 600, 520, 56]];
function scrCompare2(theme) {
  const k = 0.6, w = 768, h = 480;
  const regs = REG.map(([x, y, rw, rh], i) => `<span class="dreg" data-css="left:${Math.round(x * k)}px;top:${Math.round(y * k)}px;width:${Math.round(rw * k)}px;height:${Math.round(rh * k)}px"><i>${i + 1}</i></span>`).join('');
  const work = `<div class="pstage" data-css="grid-template-rows:44px 1fr auto">
    <div class="evbar" data-css="gap:10px"><span class="role a">A · previous version</span><span class="btn xs ghost">Payment v1 ${I('chevd', 'sm')}</span><span class="vsep"></span><span class="role b">B · in Checkout</span><span class="btn xs ghost">Payment v2 ${I('chevd', 'sm')}</span><span class="muted">1280 × 800 · 28 Nov</span><span class="scale">Showing B · 60%</span></div>
    <div class="pwrap"><span class="stepchip">Showing <b>B</b> <span>· hold <span class="kbd">Space</span> to see A · <span class="kbd">B</span> toggles · <span class="kbd">J</span>/<span class="kbd">K</span> regions</span></span>${shot2('lk-payment', w, h, regs)}</div>
    <div class="rail2"><span class="muted" data-css="font-size:11.5px;white-space:nowrap">Versions</span><div class="track">
      <span class="tick hollow" data-css="left:9%"></span><span class="tl2 hollow" data-css="left:9%">v0 · image not stored</span>
      <span class="tick" data-css="left:36%"></span><span class="tl2" data-css="left:36%">v1 · 14 Nov</span><span class="pin a" data-css="left:36%">A</span>
      <span class="tick" data-css="left:68%"></span><span class="tl2" data-css="left:68%">v2 · 28 Nov · in Checkout</span><span class="pin" data-css="left:68%">B</span>
      <span class="tick" data-css="left:94%"></span><span class="tl2" data-css="left:94%">v3 · 30 Nov</span></div><span class="btn sm">${I('swap')}Swap</span></div></div>`;
  const insp = `<div class="ihead"><span class="kind">${I('compare')}</span><div class="grow"><h3>Payment v1 → v2</h3><div class="sub">Before/after · opened from Flows › Checkout</div></div></div>
    <div class="isec"><h4>Step along Checkout</h4><div class="notice">${I('info')}<div><b>B</b> is the version Checkout pins for this screen (v2). <b>A</b> is the newest version of Payment captured before B (v1). If there is none, A says “No earlier version of Payment”.</div></div><div class="row"><span class="btn sm">${I('chevr')}Next screen · Confirmation</span><span class="kbd">PageDown</span></div></div>
    <div class="isec"><h4>Differences <span class="act"><span class="switch on"></span></span></h4>${REG.map(([x, y, rw, rh], i) => `<div class="linkrow"><span class="role b" data-css="height:18px;min-width:18px;justify-content:center;background:var(--hqd-canvas-guide);color:var(--hqd-canvas-guide-fg)">${i + 1}</span><span class="grow">Region ${i + 1} · <span class="mono">${rw} × ${rh} at ${x}, ${y}</span></span><span class="muted">${(rw * rh / 10240).toFixed(1)}%</span></div>`).join('')}
      <div class="why">${I('info')}Computed from the two captures' pixels and drawn on top. The captures are shown unaltered. Regions are numbered by reading order; HQ does not guess what changed.</div></div>
    <div class="isec"><h4>Close the loop</h4><span class="btn sm dis2">${I('refresh')}Re-pin canvas card to v2</span><div class="why">${I('info')}Offered when Compare is opened from a board card. This one came from Flows.</div><span class="btn sm">${I('comment')}Annotate region 1…</span></div>`;
  return shell2({ theme, crumb: ['Design', 'Review', 'Compare'], side: reviewNav('Compare') + resourcesNav(''), head: cmpHead(), work, insp, sideOn: true });
}
function scrCompareNarrow(theme) {
  const k = 0.42, w = Math.round(1280 * k), h = Math.round(800 * k);
  const regs = REG.map(([x, y, rw, rh], i) => `<span class="dreg" data-css="left:${Math.round(x * k)}px;top:${Math.round(y * k)}px;width:${Math.round(rw * k)}px;height:${Math.round(rh * k)}px"><i>${i + 1}</i></span>`).join('');
  const work = `<div class="pstage" data-css="grid-template-rows:40px 1fr auto">
    <div class="evbar"><span class="role a">A</span><span class="btn xs">v1 ${I('chevd', 'sm')}</span><span class="role b">B</span><span class="btn xs">v2 · in Checkout ${I('chevd', 'sm')}</span><span class="btn xs ghost">${I('swap')}</span><span class="scale">B · 42%</span></div>
    <div class="pwrap"><span class="stepchip">Showing <b>B</b> <span>· hold Space for A</span></span>${shot2('lk-payment', w, h, regs)}</div>
    <div class="ptrans"><span class="btn sm">${I('diff')}Differences · 3</span><span class="kbd">J</span><span class="kbd">K</span><span class="grow"></span><span class="btn sm">${I('sider')}Details</span></div></div>`;
  return shell2({ theme, crumb: ['Design', 'Compare'], head: cmpHead(true), work });
}

/* ---------- Component specimen ---------- */
const VARIANTS = [['Primary', 'variant="primary"'], ['Secondary', 'variant="secondary"'], ['Ghost', 'variant="ghost"']];
const STATES = [['Default', ''], ['disabled', 'prop'], ['busy', 'prop'], ['Hover', 'forced'], ['Focus', 'forced'], ['Pressed', 'forced']];
function specCell(vi, si, dark = false, sel = false) {
  const v = VARIANTS[vi][0].toLowerCase(); const st = STATES[si][0];
  if (v === 'ghost' && st === 'busy') return `<div class="sc no"><span>No busy state</span></div>`;
  const cls = { disabled: 'dis', Hover: 'hov', Focus: 'foc', Pressed: 'prs' }[st] || '';
  const inner = st === 'busy' ? `<span class="cmpb ${v}"><span class="spin"></span>Adding</span>` : `<span class="cmpb ${v} ${cls}">Add to bag</span>`;
  return `<div class="sc ${sel ? 'sel' : ''}"><div class="cmpstage ${dark ? 'dk' : ''}" data-hq-content="producer">${inner}</div></div>`;
}
function specimen(cols = STATES.length, dark = false, colW = '1fr') {
  const head = `<div class="sh">Variant</div>${STATES.slice(0, cols).map(([s, k]) => `<div class="sh">${s === 'Default' ? 'Default' : s}${k === 'prop' ? '<span class="gnote">prop</span>' : k === 'forced' ? '<span class="gnote">forced · gated</span>' : ''}</div>`).join('')}`;
  const rows = VARIANTS.map(([n, p], vi) => `<div class="sv">${n}<span>${p.replace("=", "=<wbr>")}</span></div>${STATES.slice(0, cols).map((_, si) => specCell(vi, si, dark, vi === 0 && si === 3)).join('')}`).join('');
  return `<div class="spec" data-css="grid-template-columns:120px repeat(${cols}, ${colW})">${head}${rows}</div>`;
}
function compHead(narrow = false) {
  return `<span class="btn ghost sm">${I('component')}<b>Button</b></span><span class="chip sq">r3</span><span class="vsep"></span>
    ${narrow ? `<span class="btn sm">Specimen${I('chevd', 'sm')}</span>` : `<div class="seg sm">${['Specimen', 'Single', 'Tokens', 'Motion'].map((v) => `<span class="${v === 'Specimen' ? 'on' : ''}">${v}</span>`).join('')}</div>`}
    <span class="grow"></span>${narrow ? `<span class="btn sm">${I('sun')}Light${I('chevd', 'sm')}</span>` : `<span class="muted" data-css="font-size:11.5px;white-space:nowrap" title="Independent of HQ appearance">Preview scheme</span><div class="seg sm"><span class="on">Light</span><span>Dark</span></div><span class="btn sm">${I('plus')}Place on board</span>`}`;
}
function scrSpecimen(theme) {
  const work = `<div data-css="position:absolute;inset:0;padding:16px;overflow:hidden;display:flex;flex-direction:column;gap:12px;background:var(--hq-canvas)">
    ${specimen()}
    <div class="notice warn">${I('alert')}<div><b>Hover, focus and pressed are GATED.</b> They render only if the sandbox can run the forcing script under its own nonce. If not, those columns are replaced by one note: “Hover, focus and pressed can't be forced in this sandbox.”</div></div>
    <div class="why">${I('info')}Each cell is its own sandbox frame. At most 24 run at once; cells off screen show “Not rendered while off screen” and mount on scroll. Every frame keeps “Web sandbox preview · not native evidence”.</div></div>`;
  const insp = `<div class="ihead"><span class="kind">${I('component')}</span><div class="grow"><h3>Primary · Hover</h3><div class="sub">differs from Primary by <span class="mono">:hover</span></div></div></div>
    <div class="isec"><h4>Props <span class="act muted">from PropSpec</span></h4>${kv2([['label', '<span class="inp">Add to bag</span>'], ['variant', 'primary'], ['size', 'md'], ['disabled', '<span class="switch"></span>'], ['busy', '<span class="switch"></span>']])}</div>
    <div class="isec"><h4>Tokens used</h4><div class="why">${I('token')}<span class="mono">color.brand.700 · radius.pill · space.3</span></div></div>
    <div class="isec"><h4>Used on boards</h4><div class="linkrow">${I('grid')}<span class="grow">Autumn launch · Canvas</span><span class="muted">1 card</span></div><div class="linkrow">${I('grid')}<span class="grow">Pricing ideas</span><span class="chip warn sq">pins r2 · r3 is newer</span></div><div class="why">${I('info')}From board placements only. HQ has no record of which captures show this component.</div></div>`;
  return shell2({ theme, tab: 'Resources', crumb: ['Design', 'Resources', 'Components', 'Button'], side: reviewNav('') + resourcesNav('Components'), head: compHead(), work, insp, sideOn: true });
}
function scrSpecimenNarrow(theme) {
  const work = `<div data-css="position:absolute;inset:0;padding:10px;overflow:hidden;background:var(--hq-canvas)"><div class="hscroll" data-scroll-left="230"><div data-css="width:860px">${specimen(6, false, '120px').replace('class="spec"', 'class="spec sticky"')}</div></div>
    <div class="tst2" data-css="left:10px;bottom:10px;white-space:normal;max-width:420px">${I('info')}Scrolls sideways · the variant column stays put · Props open as a Sheet<span class="btn xs">Props</span></div></div>`;
  return shell2({ theme, tab: 'Resources', crumb: ['Design', 'Components', 'Button'], head: compHead(true), work });
}
