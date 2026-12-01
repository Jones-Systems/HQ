/* Drafting Table: Review › Compare screens */
CAP['lk-payment-v3'] = () => SV(1280, 800, R(0, 0, 1280, 800, LK.cream) + lkNav() + TX(56, 106, 14, '#7C7466', '‹ Back to basket', { fam: SANS, w: 600 }) + TX(56, 160, 42, LK.ink, 'Payment')
  + field(56, 210, 520, 'Name on card', 'A. Example') + field(56, 300, 520, 'Card number', '•••• •••• •••• 4242') + field(56, 390, 250, 'Expiry', '09 / 28') + field(326, 390, 250, 'Security code', '•••')
  + R(56, 486, 18, 18, 'none', 4, `stroke="${LK.green}" stroke-width="2"`) + TX(86, 501, 15, '#5A5446', 'Make this my default card', { fam: SANS })
  + R(56, 600, 520, 56, LK.terra, 28) + TX(316, 636, 18, '#fff', 'Pay £38.50', { fam: SANS, w: 700, a: 'middle' }) + TX(56, 698, 14, LK.terra, 'Use a test card', { fam: SANS, w: 700 })
  + lkSummary(844, 180, '') + R(872, 462, 120, 26, '#E3E9DD', 13) + TX(932, 480, 12, LK.green, 'Free delivery', { fam: SANS, w: 700, a: 'middle' }) + R(1004, 470, 160, 10, LK.dim, 5));
const CMP_CRUMB = (v) => ['Design', 'Review', 'Compare', v];
function compareHead(view) {
  const v = [['strip', 'Strip'], ['overlay', 'Before/after'], ['swipe', 'Swipe'], ['matrix', 'Matrix']];
  return `<div class="seg">${v.map(([i, t]) => `<span class="${t === view ? 'on' : ''}">${I(i)}${t}</span>`).join('')}</div><span class="vsep"></span>
    <span class="btn sm ghost" data-css="background:var(--hq-surface-selected);color:var(--hq-text-selected)">${I('link')}Linked</span><span class="grow"></span>
    <div class="tgroup">${['select', 'box', 'arrowtool', 'pen', 'eraser'].map((t, i) => `<span class="ibtn ${i === 0 ? 'on' : ''}">${I(t)}</span>`).join('')}</div>
    <span class="status ok"><span class="dot"></span>Saved</span><span class="btn sm">Save layout</span>`;
}
const phead = (role, rc, view, ver, meta, ex = '') => `<div class="phead" ${ex}><span class="role ${rc}">${role}</span><div class="vp"><b>${view}<span class="subtle" data-css="font-weight:500">· ${ver}</span>${I('chevd', 'sm')}</b><span>${meta}</span></div><span class="ibtn sm">${I('more')}</span></div>`;
const crop = (id, W, H, x, y, w, h, bw, bh) => { const k = bw / w; return `<div class="well" data-hq-content="captured" data-css="width:${bw}px;height:${bh}px;border-radius:5px;flex:none"><div data-css="position:absolute;left:${-x * k}px;top:${-y * k}px;width:${W * k}px;height:${H * k}px">${CAP[id]()}</div></div>`; };
const REGIONS = [[52, 596, 528, 64], [52, 478, 330, 34], [860, 452, 330, 44]];
function scrCompareSwipe(theme) {
  const k = 720 / 1280, cut = 56;
  const boxes = REGIONS.map(([x, y, w, h], i) => `<span class="diffbox" data-css="${px({ left: x * k - 3, top: y * k - 3, width: w * k + 6, height: h * k + 6 })}"><i>${i + 1}</i></span>`).join('');
  const work = `<div class="cmp-wrap"><div class="row" data-css="padding:10px 12px 0;gap:8px">${phead('Baseline', 'base', 'Payment', 'v2 Payment step', '1280 × 800 · static capture · 1 Dec 10:46', 'data-css="flex:1"')}
      <span class="ibtn" title="Swap sides">${I('swap')}</span>${phead('Candidate', 'cand', 'Payment', 'v3 Express pay', '1280 × 800 · static capture · 1 Dec 14:02', 'data-css="flex:1"')}</div>
    <div data-css="flex:1;display:grid;place-items:center;position:relative">
      <div class="frame" data-css="width:720px;height:450px">
        ${wellBox('lk-payment-v3', 'position:absolute;inset:0')}
        <div data-css="position:absolute;inset:0;clip-path:inset(0 ${100 - cut}% 0 0)">${wellBox('lk-payment', 'position:absolute;inset:0')}</div>
        ${boxes}<span class="side-tag" data-css="left:10px">v2 · Baseline</span><span class="side-tag" data-css="right:10px">v3 · Candidate</span>
        <span class="swipe-div" data-css="left:${cut}%"><span class="swipe-knob">${I('gripv')}</span></span></div></div>
    <div class="transport"><span class="row" data-css="gap:8px"><span class="switch on"></span><b data-css="font-weight:600;font-size:12.5px">Show differences</b><span class="meta">3 regions · 4.1% of pixels</span></span><span class="grow"></span>
      <span class="meta">Divider</span><div class="slider" data-css="flex:none;width:160px"><span class="fill" data-css="width:${cut}%"></span><span class="knob" data-css="left:${cut}%"></span></div><span class="tnum" data-css="width:36px">${cut}%</span>
      <span class="meta"><span class="kbd">←</span> <span class="kbd">→</span> 1% · <span class="kbd">Shift</span> 10%</span></div></div>`;
  const insp = `<div class="ihead"><span class="kind">${I('swipe')}</span><div class="grow"><h3>Payment: v2 and v3</h3><div class="sub">Swipe · same viewport, 1280 × 800</div></div><span class="ibtn sm">${I('more')}</span></div>
    <div class="isec"><h4>Changed regions<span class="act meta">3</span></h4>
      ${REGIONS.map(([x, y, w, h], i) => `<div class="row" data-css="gap:10px;align-items:center">${crop('lk-payment-v3', 1280, 800, x - 10, y - 10, w + 20, h + 20, 92, Math.round(92 * (h + 20) / (w + 20)))}<div class="grow" data-css="min-width:0"><b data-css="font-size:12px;display:flex;gap:6px;align-items:center"><span class="diffbox" data-css="position:static;display:inline-block;width:16px;height:16px;border:0;background:var(--hq-diff-region);color:var(--hq-canvas-guide-fg);font:700 10px/16px var(--hq-font-family-sans);text-align:center">${i + 1}</span>Region ${i + 1}</b><div class="meta tnum">${w} × ${h} at ${x}, ${y} · ${[3.1, 0.6, 0.4][i]}%</div></div><span class="ibtn sm">${I('fitsel', 'sm')}</span></div>`).join('')}
      <div class="meta">Computed from the two captures’ pixels and drawn on top. The captures are shown unaltered.</div>
      <div class="row" data-css="gap:6px"><span class="btn xs">${I('comment', 'sm')}Annotate regions</span><span class="btn xs ghost">Sensitivity: normal${I('chevd', 'sm')}</span></div></div>
    <div class="isec"><h4>Baseline</h4><dl class="kv"><dt>Version</dt><dd>v2 · Payment step</dd><dt>Captured</dt><dd>1 Dec 10:46 · browser</dd><dt>Digest</dt><dd class="mono">sha256:9f1c…a07e</dd></dl></div>
    <div class="isec"><h4>Candidate</h4><dl class="kv"><dt>Version</dt><dd>v3 · Express pay</dd><dt>Captured</dt><dd>1 Dec 14:02 · browser</dd><dt>Digest</dt><dd class="mono">sha256:41be…19c2</dd></dl></div>
    <div class="isec"><div class="row" data-css="gap:6px"><span class="btn sm">${I('grid')}Re-pin canvas card to v3</span></div></div>`;
  return shell({ theme, crumb: CMP_CRUMB('Swipe'), side: reviewNav('Compare') + compareSide(), head: compareHead('Swipe'), work, insp });
}
function compareSide() {
  const c = (t, m, on) => `<div class="snav-i ${on ? 'on' : ''}" data-css="height:auto;padding:6px 8px;align-items:flex-start">${I('compare')}<span class="grow" data-css="display:flex;flex-direction:column"><span>${t}</span><span class="meta">${m}</span></span></div>`;
  return `<div class="side-sec-head"><span class="eyebrow">Saved comparisons</span><span class="ibtn sm">${I('plus', 'sm')}</span></div><div class="snav" data-css="padding-top:0">${c('Payment: v2 and v3', 'Swipe · 2 panels', true)}${c('Home hero on phones', 'Strip · 3 panels')}${c('Home across sizes', 'Matrix · 3 × 3')}</div>`;
}
function versionPicker(x, y) {
  const row = (cap, t, m, cls = '', tag = '') => `<div class="vrow ${cls}"><div class="th">${wellBox(cap, 'width:100%;height:100%')}</div><div class="tx"><b>${t}</b><span>${m}</span></div>${tag}</div>`;
  return `<div class="menu vpick" data-css="left:${x}px;top:${y}px"><div class="vp-search"><div class="field">${I('search', 'sm')}<span class="subtle grow">Find a view or version</span><span class="kbd">↑↓</span></div></div>
    <div class="vp-list"><div class="eyebrow mlabel">Payment · this view</div>
      ${row('lk-payment-v3', 'v3 · Express pay', '1 Dec 14:02 · 1280 × 800', 'on', `<span class="rtag" data-css="background:var(--hq-accent-soft);color:var(--hq-accent-text)">Candidate</span>`)}
      ${row('lk-payment', 'v2 · Payment step', '1 Dec 10:46 · 1280 × 800', 'hov', '<span class="rtag">Baseline</span>')}
      ${row('lk-declined', 'v2 · card-declined state', '1 Dec 10:48 · 1280 × 800')}
      <div class="eyebrow mlabel">Other views</div>${row('lk-cart', 'Cart · v3', '30 Nov · 1280 × 800')}${row('lk-confirm', 'Confirmation · v1', '29 Nov · 1280 × 800')}
      <div class="hsep"></div><div class="mi">${I('live')}<span>Live preview of v3</span><span class="sc">Fake preview</span></div></div></div>`;
}
function scrCompareOverlay(theme) {
  const work = `<div class="cmp-wrap"><div class="row" data-css="padding:10px 12px 0;gap:8px">${phead('Baseline', 'base', 'Payment', 'v2 Payment step', '1280 × 800 · static capture', 'data-css="flex:1"')}
      <span class="ibtn">${I('swap')}</span>${phead('Candidate', 'cand', 'Payment', 'v3 Express pay', '1280 × 800 · static capture', 'data-css="flex:1;box-shadow:0 0 0 2px var(--hq-focus)"')}</div>
    <div data-css="flex:1;display:grid;place-items:center;position:relative">
      <div class="frame derived" data-hq-derived="onion" data-css="width:720px;height:450px;overflow:visible">
        <div data-css="position:absolute;inset:0;overflow:hidden;border-radius:8px">${CAP['lk-payment']()}<div data-css="position:absolute;inset:0;opacity:.4">${CAP['lk-payment-v3']()}</div></div>
        <span class="derived-tag" data-css="left:10px;top:10px">${I('onion')}Derived overlay · not a capture</span></div>
      <div class="float" data-css="left:50%;bottom:14px;transform:translateX(-50%);gap:10px;padding:6px 12px">
        <div class="seg sm">${[['onion', 'Onion skin'], ['blink', 'Blink'], ['diff', 'Difference']].map(([i, t], n) => `<span class="${n === 0 ? 'on' : ''}">${I(i)}${t}</span>`).join('')}</div>
        <span class="meta">v2</span><div class="slider" data-css="flex:none;width:150px"><span class="fill" data-css="width:40%"></span><span class="knob" data-css="left:40%"></span></div><span class="meta" data-css="white-space:nowrap">v3 · 40%</span></div></div>
    ${versionPicker(452, 64)}</div>`;
  const insp = `<div class="ihead"><span class="kind">${I('overlay')}</span><div class="grow"><h3>Before/after</h3><div class="sub">Payment v2 under v3</div></div></div>
    <div class="isec"><h4>Overlay</h4><div class="seg" data-css="width:100%">${['Onion skin', 'Blink', 'Difference'].map((t, i) => `<span class="${i === 0 ? 'on' : ''}" data-css="flex:1;justify-content:center">${t}</span>`).join('')}</div>
      <div class="row"><span class="meta" data-css="width:62px">Candidate</span><div class="slider"><span class="fill" data-css="width:40%"></span><span class="knob" data-css="left:40%"></span></div><span class="tnum" data-css="width:34px;text-align:right">40%</span></div>
      <div class="notice warn">${I('onion')}<div>Onion skin and Difference are <b>computed images</b>, outlined and labelled. Captured pixels are never faded or blended in place.</div></div></div>
    <div class="isec"><h4>Blink</h4><div class="row"><span class="meta" data-css="width:62px">Interval</span><div class="field select" data-css="flex:1">600 ms${I('chevd', 'sm')}</div></div><div class="meta">Alternates both captures at full strength. Hold <span class="kbd">Space</span> to peek instead; with reduced motion Blink only switches on key press.</div></div>
    <div class="isec"><h4>Alignment</h4><div class="grid2"><div class="field tnum"><span class="lbl">X</span>0</div><div class="field tnum"><span class="lbl">Y</span>0</div></div><div class="meta">Nudge the candidate with Alt + arrows when captures are offset.</div></div>`;
  return shell({ theme, crumb: CMP_CRUMB('Before/after'), side: reviewNav('Compare') + compareSide(), head: compareHead('Before/after'), work, insp });
}
function scrCompareStrip(theme) {
  const panel = (role, rc, view, ver, cap, ex = '') => `<div data-css="flex:1;min-width:0;display:flex;flex-direction:column;gap:8px">${phead(role, rc, view, ver, 'Phone · 390 × 844 @3x')}
     <div class="frame" data-css="flex:1;border-radius:10px">${wellBox(cap, 'position:absolute;inset:0')}${ex}<span data-css="position:absolute;right:3px;top:8px;width:4px;height:120px;border-radius:2px;background:rgba(0,0,0,.28)"></span></div></div>`;
  const grip = `<div data-css="width:12px;flex:none;display:grid;place-items:center;color:var(--hq-text-subtle)">${I('gripv')}</div>`;
  const ann = `<span class="diffbox" data-css="left:14px;top:96px;width:226px;height:176px;border-color:var(--hq-accent-strong)"><i data-css="background:var(--hq-accent);color:var(--hq-on-accent)">A</i></span>`;
  const work = `<div class="cmp-wrap"><div class="row" data-css="padding:8px 12px 0;gap:8px"><span class="chip acc">${I('link')}Linked scroll and zoom · top</span><span class="chip">${I('app')}Viewports matched: Phone</span><span class="grow"></span><span class="btn sm">${I('plus')}Add panel</span></div>
    <div data-css="flex:1;display:flex;gap:0;padding:10px 12px 12px;min-height:0">${panel('Baseline', 'base', 'Home', 'v1 Hero first pass', 'lk-m-home-v1')}${grip}${panel('Candidate', 'cand', 'Home', 'v2 Hero second pass', 'lk-m-home-v2', ann)}${grip}${panel('Reference', '', 'Fernwood', 'Home (mobile)', 'fw-m-home')}</div></div>`;
  const insp = `<div class="ihead"><span class="kind">${I('strip')}</span><div class="grow"><h3>Home hero on phones</h3><div class="sub">Strip · 3 panels of 12</div></div></div>
    <div class="isec"><h4>Panels</h4>${[['Baseline', 'base', 'Home · v1'], ['Candidate', 'cand', 'Home · v2'], ['Reference', '', 'Fernwood · Home']].map(([r, c, t]) => `<div class="linkrow"><span class="subtle">${I('gripv', 'sm')}</span><span class="role ${c}" data-css="font:600 10.5px/18px var(--hq-font-family-sans);padding:0 6px;border-radius:5px;background:${c === 'base' ? 'var(--hq-surface-selected)' : c === 'cand' ? 'var(--hq-accent-soft)' : 'var(--hq-control)'}">${r}</span><span class="grow">${t}</span><span class="ibtn sm">${I('x', 'sm')}</span></div>`).join('')}</div>
    <div class="isec"><h4>Viewport</h4><div class="field select">Phone · 390 × 844 @3x${I('chevd', 'sm')}</div><div class="row"><span class="switch on"></span><span data-css="font-size:12.5px">Link scroll and zoom</span></div></div>
    <div class="isec"><h4>Annotations<span class="act meta">1</span></h4><div class="linkrow"><span class="apin" data-css="position:static;display:inline-block;width:18px;height:18px;border-radius:50% 50% 50% 2px;background:var(--hq-accent);color:var(--hq-on-accent);font:700 10px/18px var(--hq-font-family-sans);text-align:center">A</span><span class="grow">Hero art crowds the heading on small phones</span></div></div>`;
  return shell({ theme, crumb: CMP_CRUMB('Strip'), side: reviewNav('Compare') + compareSide(), head: compareHead('Strip'), work, insp });
}
function scrCompareMatrix(theme) {
  const cols = [['Phone', '390 × 844', 0.46], ['Tablet landscape', '1180 × 820', 1.44], ['Laptop', '1440 × 900', 1.6]];
  const rows = [['Home · v1', 'Hero first pass', ['lk-m-home-v1', null, 'lk-home-v1']], ['Home · v2', 'Hero second pass', ['lk-m-home-v2', 'lk-home-v2', 'lk-home-v2']], ['Fernwood', 'Reference', ['fw-m-home', null, 'fw-home']]];
  const cell = (cap, ratio, c) => cap ? `<div class="mx-cell"><div class="cw">${wellBox(cap, ratio < 1 ? `height:168px;width:${Math.round(168 * ratio)}px;border-radius:6px` : `width:92%;aspect-ratio:${ratio};border-radius:4px`)}</div><div class="cl"><span class="grow">${c[0]}</span><span class="tnum">${c[1]}</span></div></div>`
    : `<div class="mx-cell missing"><div class="cw"><div class="col" data-css="align-items:center;gap:6px">${I('image', 'lg')}<span>No capture at ${c[1]}</span><span class="btn xs">${I('live', 'sm')}Capture in live preview</span></div></div></div>`;
  const work = `<div data-css="position:absolute;inset:0;padding:12px 14px;background:var(--hq-board-bg);display:grid;grid-template-columns:92px repeat(3,minmax(0,1fr));grid-template-rows:28px repeat(3,minmax(0,1fr));gap:10px">
    <span></span>${cols.map(([n, s]) => `<div class="row" data-css="font-size:12px"><b data-css="font-weight:600">${n}</b><span class="meta">${s}</span></div>`).join('')}
    ${rows.map(([t, m, caps]) => `<div data-css="display:flex;flex-direction:column;justify-content:center"><b data-css="font-size:12.5px">${t}</b><span class="meta">${m}</span></div>${caps.map((c, i) => cell(c, cols[i][2], cols[i])).join('')}`).join('')}</div>`;
  const insp = `<div class="ihead"><span class="kind">${I('matrix')}</span><div class="grow"><h3>Home across sizes</h3><div class="sub">Matrix · 3 rows × 3 viewports</div></div></div>
    <div class="isec"><h4>Rows</h4><div class="row" data-css="flex-wrap:wrap;gap:4px">${['Home · v1', 'Home · v2', 'Fernwood'].map((t) => `<span class="chip line">${t}${I('x', 'sm')}</span>`).join('')}<span class="chip">${I('plus')}Add</span></div></div>
    <div class="isec"><h4>Viewports</h4>${['Phone compact · 375', 'Phone · 390', 'Phone large · 430', 'Tablet portrait · 820', 'Tablet landscape · 1180', 'Laptop · 1440', 'Desktop · 1920'].map((t, i) => `<div class="row" data-css="height:24px;font-size:12.5px"><span class="check ${[1, 4, 5].includes(i) ? 'on' : ''}">${[1, 4, 5].includes(i) ? I('check', 'sm') : ''}</span>${t}</div>`).join('')}</div>
    <div class="isec"><div class="notice warn">${I('image')}<div><b>2 cells have no capture.</b> Capture them in the live preview; Compare never fills a gap with a resized image.</div></div></div>`;
  return shell({ theme, crumb: CMP_CRUMB('Matrix'), side: reviewNav('Compare') + compareSide(), head: compareHead('Matrix'), work, insp });
}
