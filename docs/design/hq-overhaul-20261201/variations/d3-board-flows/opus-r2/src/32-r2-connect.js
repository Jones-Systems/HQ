/* ===== opus-r2: main board selection, focus, connect-as-flow-write, retarget, keyboard connect ===== */
function inspConfirmation() {
  return `<div class="ihead"><span class="kind">${I('screen')}</span><div class="grow"><h3>Confirmation</h3><div class="sub"><span class="chip sq">Static capture</span><span class="chip sq">v1</span><span>Project views</span></div></div><span class="ibtn sm">${I('more')}</span></div>
  <div class="isec"><h4>Position and size</h4><div class="grid2"><span class="inp"><span class="lbl">X</span>880</span><span class="inp"><span class="lbl">Y</span>168</span><span class="inp"><span class="lbl">W</span>240</span><span class="inp"><span class="lbl">H</span>150</span></div><span class="btn xs ghost">Reset to 1280 × 800</span></div>
  <div class="isec"><h4>Version</h4><div class="vrow"><div class="th">${CAP['lk-confirm']()}</div><div class="tx"><b>v1 · pinned</b><span>Captured 26 Nov 09:40</span></div></div>
    <div class="notice">${I('info')}<div><b>v2 is newer.</b> This card stays on v1 until you re-pin it.</div></div>
    <div class="row"><span class="btn sm">${I('refresh')}Re-pin to v2</span><span class="btn sm">${I('compare')}Compare v1 and v2</span></div></div>
  <div class="isec"><h4>In flows</h4>
    <div class="linkrow">${I('flow')}<b>Checkout</b><span class="grow muted">step 3 of 5</span><span class="ibtn sm" title="Play from here">${I('play')}</span></div>
    <div class="hsl"><div class="hr"><i>A</i>Track order → Order status<span>push 240</span></div></div>
    <div class="linkrow">${I('flow')}<b>Gift a tin</b><span class="grow muted">step 4 of 4 · end</span><span class="ibtn sm" title="Play from here">${I('play')}</span></div></div>
  <div class="isec"><h4>Review</h4><div class="row"><span class="btn sm">${I('flag')}Request review…</span><span class="btn sm">${I('comment')}Annotate…</span></div><div class="why">${I('info')}Opens the form with Confirmation v1 chosen. Nothing is sent until you press Create.</div></div>
  <div class="isec"><h4>Source</h4>${kv2([['Route', '<span class="mono">/checkout/done</span>'], ['Viewport', '1280 × 800'], ['Digest', '<span class="mono">sha256:9be0c41…</span>']])}</div>`;
}
const CROWN = ['Design', 'Review', 'Canvas'];
function scrBoard(theme) {
  const over = `<div class="ctb" data-css="left:${cx('conf') - 214}px;top:${P.conf[1] - 66}px"><span class="tbtn">${I('play')}Play from here</span><span class="tbtn">${I('compare')}Compare${I('chevd', 'sm')}</span><span class="tbtn">${I('lock')}Lock</span><span class="tbtn">${I('flag')}Request review</span><span class="vsep"></span><span class="tbtn">${I('more')}</span></div>`;
  return shell2({ theme, crumb: CROWN, head: boardHead(), work: sampleBoard({ st: { confSel: true }, over }), insp: inspConfirmation() });
}
function scrBoardFocus(theme) {
  const insp = `<div class="ihead"><span class="kind">${I('flow')}</span><div class="grow"><h3>Focused on Checkout</h3><div class="sub">5 screens · 1 issue · session only, never saved</div></div></div>
    <div class="isec"><h4>What focus does</h4><div class="why">${I('info')}Checkout's threads and beads use the accent. Other flows' threads drop to 28% stroke opacity (chrome only).</div><div class="why">${I('info')}Cards outside Checkout become dashed outlines with their captions. Their captures are unmounted, not dimmed.</div><div class="why">${I('info')}The camera does not move. Esc or the chip leaves focus.</div></div>
    <div class="isec"><h4>Steps</h4>${['Cart', 'Payment', 'Confirmation', 'Payment declined', 'Order status'].map((n, i) => `<div class="linkrow"><span class="bd f">${i + 1}</span><span class="grow">${n}</span>${i === 0 ? `<span class="chip bad sq">${I('alert')}1</span>` : ''}</div>`).join('')}<div class="why">${I('info')}Reorder steps in Flows › Outline. This list is read-only here.</div></div>
    <div class="isec"><h4>Chip menu</h4><div class="row"><span class="btn sm">${I('play')}Play from start</span><span class="btn sm">${I('flow')}Open in Flows</span></div><span class="btn sm dis2">${I('plus')}Place missing screens · all 5 placed</span></div>`;
  return shell2({ theme, crumb: CROWN, head: boardHead({ focus: true }), work: sampleBoard({ focus: true }), insp });
}
function inspConnect() {
  return `<div class="ihead"><span class="kind">${I('link')}</span><div class="grow"><h3>Connect</h3><div class="sub">Tool C · or hold Alt in Select</div></div></div>
    <div class="isec"><h4>What a connection writes</h4><div class="why">${I('flow')}A link in the flow, not a board line: a hotspot on the source screen through <span class="mono">addHotspot</span>, saved with <span class="mono">repository.save</span>.</div><div class="why">${I('plus')}If the target screen is not in that flow yet, it is added first (<span class="mono">addScreen</span>, exact version).</div><div class="why">${I('undo')}One Ctrl Z undoes the link and the added screen.</div></div>
    <div class="isec"><h4>Who can connect</h4><div class="why">${I('check')}Screens from Project views with a capture.</div><div class="why">${I('xc')}References, components and read-only boards show no anchors.</div></div>
    <div class="isec"><h4>Keys</h4>${kv2([['Esc', 'Cancel · “Nothing was linked.”'], ['C', 'Connect from the selection'], ['Tab / arrows', 'Next target, nearest first'], ['Enter', 'Link to the ringed target']])}</div>`;
}
function confAnchors(fill = '') {
  const x0 = P.conf[0], y0 = P.conf[1], w = CW, h = CH + 42;
  return [['l', x0, y0 + 47], ['r', x0 + w, y0 + 47], ['t', x0 + w / 2, y0], ['b', x0 + w / 2, y0 + h]].map(([k, x, y]) => `<span class="anc ${k === fill ? 'fill' : ''}" data-css="left:${x}px;top:${y}px"></span>`).join('');
}
function rateAnchors(fill = 'l') {
  const x0 = P.rate[0], y0 = P.rate[1], w = CW, h = CH + 42;
  return [['l', x0, y0 + 47], ['r', x0 + w, y0 + 47], ['t', x0 + w / 2, y0], ['b', x0 + w / 2, y0 + h]].map(([k, x, y]) => `<span class="anc ${k === fill ? 'fill' : ''}" data-css="left:${x}px;top:${y}px"></span>`).join('');
}
const confHotspots = () => `<span class="hs" data-css="left:${P.conf[0] + 50}px;top:${P.conf[1] + 62}px;width:50px;height:9px"><i>A</i></span><span class="pdot" data-css="left:${P.conf[0] + 75}px;top:${P.conf[1] + CH + 34}px"></span>`;
function scrConnectDrag(theme) {
  const over = `${confAnchors('r')}${confHotspots()}${rateAnchors('l')}
    <svg class="thr" xmlns="http://www.w3.org/2000/svg"><path class="rubber" d="M${P.conf[0] + CW} ${P.conf[1] + 47} L${P.rate[0] + 22} ${P.rate[1] + 66}"/></svg>
    ${cur2(P.rate[0] + 20, P.rate[1] + 64, 'cross')}
    <div class="kmode">${I('link')}<span>Drag from an anchor or a hotspot port to another screen. <b>Esc</b> cancels.</span></div>
    <div class="tip" data-css="left:${P.fw[0] - 10}px;top:${P.fw[1] - 34}px">${I('xc')} References can't be part of a flow</div>${cur2(P.fw[0] + 60, P.fw[1] + 30, 'no')}`;
  return shell2({ theme, crumb: CROWN, head: boardHead({ tool: 'link' }), work: sampleBoard({ st: { rate: 'halo', conf: 'hov' }, over }), insp: inspConnect() });
}
function scrConnectAsk(theme) {
  const over = `${rateAnchors('l')}<svg class="thr" xmlns="http://www.w3.org/2000/svg"><path class="rubber" d="M${P.conf[0] + CW} ${P.conf[1] + 47} L${P.rate[0]} ${P.rate[1] + 47}"/></svg>
    <div class="pop2 arrow-t" data-css="left:${P.rate[0] - 40}px;top:${P.rate[1] + 146}px;width:290px">
      <div class="ph">${I('flow')}<b>Add this link to which flow?</b></div>
      <div class="pb"><div class="note2">Confirmation is in two flows. Each flow keeps its own links.</div>
        <div class="opt on">${I('flow')}Checkout<span class="meta">Confirmation is step 3 of 5</span></div>
        <div class="opt">${I('flow')}Gift a tin<span class="meta">step 4 of 4</span></div></div>
      <div class="pf">${I('info')}Nothing is written until you choose.<span class="grow"></span><span class="btn xs">Cancel</span></div></div>`;
  return shell2({ theme, crumb: CROWN, head: boardHead({ tool: 'link' }), work: sampleBoard({ st: { rate: 'halo' }, over }), insp: inspConnect() });
}
function inspThread(o = {}) {
  return `<div class="ihead"><span class="kind">${I('link')}</span><div class="grow"><h3>${o.title || 'To Rate your order'}</h3><div class="sub"><span class="chip sq">${I('flow')}Checkout</span><span>${o.sub || 'Link · push 240 ms'}</span></div></div></div>
    <div class="isec"><h4>Link</h4>${kv2(o.kv || [['From', 'Confirmation · Whole screen'], ['To', 'Rate your order · v1 (step 6)'], ['Transition', 'Push · 240 ms'], ['Area', '<span class="mono">0, 0 · 1280 × 800</span> source px']])}
      ${o.extra || `<div class="row"><span class="btn sm">${I('hotspot')}Draw area</span><span class="btn sm">${I('play')}Play this link</span></div><span class="btn sm">${I('flow')}Open in Flows</span>`}</div>
    <div class="isec"><h4>Undo</h4><div class="why">${I('undo')}${o.undo || 'Ctrl Z removes this link and takes Rate your order back out of Checkout, if Checkout has not changed since. Otherwise: “Checkout changed since this link was made. Nothing was undone.”'}</div></div>`;
}
function scrConnectSaved(theme) {
  const ty = P.conf[1] + 47;
  const thread = `<g class="sel"><path class="case" d="M${P.conf[0] + CW} ${ty} L${P.rate[0] - 5} ${ty}"/><path class="ln" d="M${P.conf[0] + CW} ${ty} L${P.rate[0] - 5} ${ty}"/>${ah2([P.rate[0], ty], [P.conf[0] + CW, ty])}</g>`;
  const over = `<div class="pop2 arrow-t" data-css="left:${P.rate[0] - 60}px;top:${P.rate[1] + 146}px;width:316px">
      <div class="ph">${I('link')}<b>New link in Checkout</b><span class="ibtn sm">${I('x')}</span></div>
      <div class="pb">
        <div class="r"><label>From</label><span>Confirmation · <b>Whole screen</b></span></div>
        <div class="flag">${I('alert')}<span>Started from the card edge, so this link covers the whole screen. <b>Draw area</b> to choose the button it belongs to.</span></div>
        <div class="r"><label>Area</label><span class="row"><span class="inp ro">0, 0 · 1280 × 800</span><span class="btn xs">${I('hotspot')}Draw area</span></span></div>
        <div class="r"><label>To</label><span class="inp ro">Rate your order · v1</span></div>
        <div class="note2">${I('plus')} Rate your order was not in Checkout, so it was added as step 6.</div>
        <div class="r"><label>Label</label><span class="inp foc">To Rate your order</span></div>
        <div class="r"><label>Transition</label><div class="segc"><span>Instant</span><span class="on">Push</span><span>Pop</span><span>Fade</span><span>Modal</span><span>Dismiss</span></div></div>
        <div class="r"><label>Duration</label><span class="inp">240 <span class="lbl">ms</span></span></div></div>
      <div class="pf"><span class="ok">${I('check')}Saved to the flow.</span><span class="grow"></span><span class="btn xs">Undo</span><span class="btn xs primary">Done</span></div></div>
    <div class="tst2" data-css="left:300px;bottom:60px">${I('check', 'ok')}Linked Confirmation → Rate your order in Checkout<span class="btn xs">Undo</span></div>
    <div class="live"><span class="tag">live</span>“Linked Confirmation to Rate your order in Checkout. Push, 240 milliseconds.”</div>`;
  return shell2({ theme, crumb: CROWN, head: boardHead({ tool: 'link' }), work: sampleBoard({ st: { rateSel: true }, over, extraThreads: thread, rateBeads: beads([6]), extraLabels: tl((P.conf[0] + CW + P.rate[0]) / 2, ty - 16, 'To Rate…', 'sel') }), insp: inspThread() });
}
function scrRetarget(theme) {
  const row = (cap, t, m, on = '') => `<div class="opt ${on}"><span class="thumb2">${CAP[cap]()}</span><span>${t}</span><span class="meta">${m}</span></div>`;
  const over = `<div class="pop2 arrow-l" data-css="left:${P.cart[0] + 220}px;top:${P.cart[1] - 64}px;width:300px">
      <div class="ph">${I('alert')}<b>Where should “Apply promo” go?</b></div>
      <div class="pb"><div class="note2"><span>From Cart · area <span class="mono">56, 560 · 200 × 18</span>. The area and the push, 240 ms transition stay as they are.</span></div>
        ${row('lk-payment', 'Payment', '/checkout/payment')}${row('lk-confirm', 'Confirmation', '/checkout/done')}${row('lk-declined', 'Payment declined', 'declined')}${row('lk-status', 'Order status', '/orders/1042')}
        <div class="sep2"></div>
        <div class="opt">${I('back')}Back<span class="meta">previous screen</span></div>
        <div class="opt">${I('external')}Leave the flow…<span class="meta">URL, recorded, never opened</span></div>
        <div class="opt on">${I('select')}Pick on board<span class="meta">click a screen</span></div></div>
      <div class="pf">${I('info')}Esc closes. Nothing changes until you choose.</div></div>`;
  return shell2({ theme, crumb: CROWN, head: boardHead(), work: sampleBoard({ over }), insp: inspThread({ title: 'Apply promo', sub: 'Broken link · no screen', kv: [['From', 'Cart · “Apply promo”'], ['To', '<span class="chip bad sq">' + I('alert') + 'No screen</span>'], ['Transition', 'Push · 240 ms'], ['Area', '<span class="mono">56, 560 · 200 × 18</span> source px']], extra: `<span class="btn sm primary">${I('link')}Retarget…</span><div class="why">${I('alert')}Apply promo points to a screen that is not in this flow. Play skips it and lists it at the end.</div>`, undo: 'Retarget is one undo step. Animation and duration are kept.' }) });
}
function scrRetargetPick(theme) {
  const over = `<div class="kmode">${I('select')}<span>Pick a screen for <b>“Apply promo”</b> · <b>Esc</b> to cancel</span></div>
    ${cur2(P.promo[0] + 70, P.promo[1] + 40, 'target')}
    <div class="tip" data-css="left:${P.promo[0] - 30}px;top:${P.promo[1] + 140}px">Not in Checkout yet · it will be added as step 6</div>
    <div class="tst2" data-css="left:280px;bottom:60px">${I('check', 'ok')}Apply promo now goes to Promo applied<span class="btn xs">Undo</span></div>`;
  return shell2({ theme, crumb: CROWN, head: boardHead(), work: sampleBoard({ st: { promo: 'halo', cart: 'halo', pay: 'halo', conf: 'halo', decl: 'halo', stat: 'halo', gift: 'halo', rate: 'halo' }, over }), insp: inspThread({ title: 'Apply promo', sub: 'Picking a target on the board', kv: [['From', 'Cart · “Apply promo”'], ['To', 'Pick a screen…'], ['Valid', 'Screens from Project views'], ['Invalid', 'References, components']], extra: `<div class="why">${I('info')}Every valid screen shows a halo. Picking a screen that is not in the flow runs addScreen first, then retargetHotspot.</div>`, undo: 'Retarget is one undo step. The toast shows the result after the pick.' }) });
}
function scrConnectKeys(theme) {
  const x1 = cx('pay'), y0 = P.pay[1], yTop = 66, x2 = cx('rate');
  const over = `<svg class="thr" xmlns="http://www.w3.org/2000/svg"><path class="rubber" d="${orthoPath([[x1, y0], [x1, yTop], [x2, yTop], [x2, P.rate[1]]], 10)}"/></svg>
    <div class="kmode">${I('keyboard')}<span>Connecting from <b>Payment</b>. <span class="kbd">Tab</span> or arrows: next target · <span class="kbd">Enter</span> link · <span class="kbd">Esc</span> cancel</span></div>
    <div class="live"><span class="tag">live</span>“Target 3 of 7: Rate your order, version 1. Not in Checkout or Gift a tin.”</div>`;
  return shell2({ theme, crumb: CROWN, head: boardHead({ tool: 'link' }), work: sampleBoard({ st: { paySel: true, rate: 'halo' }, over: over + `<span class="focusr" data-css="position:absolute;left:${P.rate[0] - 8}px;top:${P.rate[1] - 8}px;width:${CW + 16}px;height:${CH + 50}px;outline:2px solid var(--hq-focus);border-radius:12px;z-index:8"></span>` }), insp: inspConnect() });
}
