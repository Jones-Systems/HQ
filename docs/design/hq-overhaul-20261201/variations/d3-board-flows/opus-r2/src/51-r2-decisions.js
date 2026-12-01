/* ===== opus-r2: owner decision boards (default on the left) ===== */
function decBoard(theme, { id, q, why, a, b }) {
  const col = (o, def) => `<div class="dec-c"><div class="tag2"><span class="pill ${def ? 'def' : 'alt'}">${def ? 'DEFAULT · (a)' : 'ALTERNATIVE · (b)'}</span>${o.title}</div>
    <div class="sub2">${o.sub}</div><div class="frame2">${o.frame}</div>
    <div class="pc"><div><h5>Gains</h5><ul>${o.pros.map((p) => `<li>${p}</li>`).join('')}</ul></div><div><h5>Costs</h5><ul>${o.cons.map((p) => `<li>${p}</li>`).join('')}</ul></div></div></div>`;
  return `<div class="dec"><div class="dec-h"><h2>${id} · ${q}</h2><p>${why}</p></div><div class="dec-g">${col(a, true)}${col(b, false)}</div></div>`;
}
/** A crop of the sample board: board coordinates, scaled. */
const crop2 = (inner, { x = 0, y = 0, k = 0.9, w = 1100, h = 800 } = {}) => `<div data-css="position:absolute;left:${-x * k}px;top:${-y * k}px;width:${w}px;height:${h}px;transform-origin:0 0;transform:scale(${k})">${inner}</div>`;

function scrDecisionD3(theme) {
  const ty = P.conf[1] + 47;
  const thread = `<g class="sel"><path class="case" d="M${P.conf[0] + CW} ${ty} L${P.rate[0] - 5} ${ty}"/><path class="ln" d="M${P.conf[0] + CW} ${ty} L${P.rate[0] - 5} ${ty}"/>${ah2([P.rate[0], ty], [P.conf[0] + CW, ty])}</g>`;
  const aOver = `<div class="pop2 arrow-t" data-css="left:${P.rate[0] - 150}px;top:${P.rate[1] + 146}px;width:300px"><div class="ph">${I('link')}<b>New link in Checkout</b></div>
      <div class="pb"><div class="r"><label>From</label><span>Confirmation · <b>Whole screen</b></span></div><div class="r"><label>To</label><span class="inp ro">Rate your order v1 · step 6</span></div><div class="r"><label>Transition</label><div class="segc"><span class="on">Push</span><span>Fade</span><span>Modal</span><span>…</span></div></div></div>
      <div class="pf"><span class="ok">${I('check')}Saved to Checkout.</span><span class="grow"></span><span class="btn xs">Undo</span><span class="btn xs primary">Done</span></div></div>`;
  const aBoard = sampleBoard({ st: { rateSel: true }, over: aOver, extraThreads: thread, rateBeads: beads([6]), extraLabels: tl((P.conf[0] + CW + P.rate[0]) / 2, ty - 16, 'To Rate…', 'sel') }).replace(/<div class="float zoomc">[\s\S]*?<\/div>(?=<\/div>$)/, '');
  const bOver = `<svg class="thr" xmlns="http://www.w3.org/2000/svg"><path class="rubber" d="M${P.conf[0] + CW} ${ty} L${P.rate[0]} ${ty}"/></svg>
    <div class="pop2 arrow-t" data-css="left:${P.rate[0] - 150}px;top:${P.rate[1] + 146}px;width:300px"><div class="ph">${I('flow')}<b>Link these screens in Flows?</b></div>
      <div class="pb"><div class="note2">The board does not change flows. Flows opens Checkout with this pair preselected:</div><div class="linkrow">${I('screen')}Confirmation <span class="muted">→</span> Rate your order</div><div class="note2">${I('info')}Rate your order is not in Checkout. Flows will offer to add it.</div></div>
      <div class="pf"><span class="grow"></span><span class="btn xs">Cancel</span><span class="btn xs primary">${I('flow')}Open in Flows</span></div></div>`;
  const bBoard = sampleBoard({ st: { rate: 'halo' }, over: bOver, noZoom: true });
  return decBoard(theme, {
    id: 'D3', q: 'Does dragging between screens on the board edit the flow?',
    why: 'Both answers derive threads from flows; nothing is stored on the board. The question is whether the drag itself writes a hotspot (one validated repository.save) or hands off to Flows.',
    a: { title: 'Yes: the drag writes a hotspot', sub: 'addScreen when the target is missing, then addHotspot. Popover and toast say “Saved to Checkout”. One Ctrl Z undoes both, guarded by the flow digest.', frame: crop2(aBoard, { x: 420, y: 30, k: 1.08 }),
      pros: ['What people expect from a design board', 'No context switch; the thread appears where they dragged', 'Exact version, validated before it is saved'],
      cons: ['A second store is written from the board', 'Needs the cross-store undo log (build spec 8)', 'Edge starts make a “Whole screen” area to fix later'] },
    b: { title: 'No: the drag opens Flows with the pair preselected', sub: 'The rubber band never becomes a thread on the board. Flows › Outline opens on Checkout with “New link from Confirmation to Rate your order” ready to confirm.', frame: crop2(bBoard, { x: 420, y: 30, k: 1.08 }),
      pros: ['The board writes only the arrangement', 'All flow edits happen in one place', 'No cross-store undo needed'],
      cons: ['Leaves the board for every link', 'Feels broken: drag, then nothing on the board', 'Camera and selection must round-trip back'] },
  });
}

function scrDecisionD1(theme) {
  const k = 0.5, w = 640, h = 400;
  const regs = REG.map(([x, y, rw, rh], i) => `<span class="dreg" data-css="left:${Math.round(x * k)}px;top:${Math.round(y * k)}px;width:${Math.round(rw * k)}px;height:${Math.round(rh * k)}px"><i>${i + 1}</i></span>`).join('');
  const aFrame = `<div class="pstage" data-css="grid-template-rows:40px 1fr 44px"><div class="evbar"><div class="seg sm"><span>Strip</span><span class="on">Before/after</span><span>Swipe</span><span>Matrix</span></div><span class="scale">Showing B · 50%</span></div>
    <div class="pwrap"><span class="stepchip">Showing <b>B</b> <span>· hold <span class="kbd">Space</span> for A · <span class="kbd">B</span> toggles</span></span>${shot2('lk-payment', w, h, regs)}</div>
    <div class="ptrans"><span class="role a">A · v1</span><span class="role b">B · v2</span><span class="grow"></span><span class="muted">Three modes find the change without blending captures.</span></div></div>`;
  // Derived composite: a separate element marked data-hq-derived (never data-hq-content). The mock draws the blend inside it.
  const derived = `<div data-hq-derived="onion" class="ovl" data-css="inset:0"><svg viewBox="0 0 1280 800" preserveAspectRatio="xMidYMin slice" xmlns="http://www.w3.org/2000/svg" data-css="position:absolute;inset:0;width:100%;height:100%">${CAP['lk-payment']().replace(/^<svg[^>]*>|<\/svg>$/g, '')}<g opacity="0.5" transform="translate(0 18)">${CAP['lk-payment']().replace(/^<svg[^>]*>|<\/svg>$/g, '')}</g></svg></div>`;
  const bFrame = `<div class="pstage" data-css="grid-template-rows:40px 1fr 44px"><div class="evbar"><div class="seg sm"><span>Strip</span><span class="on">Before/after</span><span>Swipe</span><span>Matrix</span></div><div class="seg sm"><span>B</span><span class="on">Overlay · derived</span></div><span class="scale">A at 50% over B</span></div>
    <div class="pwrap"><div class="shot2" data-css="width:${w}px;height:${h}px">${derived}<div class="derived2"><span class="dt">Derived overlay — not a capture</span></div></div></div>
    <div class="ptrans"><span class="muted">Opacity</span><span class="slider" data-css="width:120px"></span><span class="mono">50%</span><span class="grow"></span><span class="btn xs dis2">${I('comment')}Annotate · off in overlay</span><span class="btn xs dis2">${I('upload')}Export · off</span></div></div>`;
  return decBoard(theme, {
    id: 'D1', q: 'Onion skin in Compare?',
    why: 'Captures are invariant: no opacity or blend on data-hq-content. An onion skin can only exist as a separate, computed image. The question is whether that image is worth the risk of being mistaken for evidence.',
    a: { title: 'No onion skin in this build', sub: 'Before/after shows one capture at full strength. Hold Space to peek at A, press B to toggle, J and K walk the numbered regions. Swipe clips a wrapper.', frame: aFrame,
      pros: ['Nothing on screen is ever a blend', 'A screenshot of Compare is always a real capture', 'No new rendering path to test'],
      cons: ['Small shifts are harder to see than in a blend', 'People used to onion skin in other tools will ask for it'] },
    b: { title: 'A fenced, derived overlay', sub: 'A separate canvas marked data-hq-derived, never data-hq-content. Dashed warning fence, the label “Derived overlay — not a capture”, and Annotate and Export turned off while it shows.', frame: bFrame,
      pros: ['Shows 1–20 px shifts at a glance', 'Opt-in; the default stays Before/after'],
      cons: ['A blended image can still be screenshotted and shared as evidence', 'New canvas path, cached per pair, per size', 'Needs a size match like Difference does'] },
  });
}

function scrDecisionD7(theme) {
  const flash = c2({ x: P.pay[0], y: P.pay[1], cap: 'lk-payment', title: 'Payment', meta: 'v3 · Static capture', beads: `<span class="bd diff">Checkout uses v2</span>`, sel: true });
  const aOver = `${flash}
    <div class="tst2" data-css="left:330px;top:745px">${I('check', 'ok')}Payment re-pinned to v3 · same place, size and layer<span class="btn xs">Undo</span></div>`;
  const aBoard = sampleBoard({ over: aOver, payV3: true, noZoom: true }).replace('class="c2 " data-css="left:300px;top:104px', 'class="c2 " data-css="display:none;left:300px;top:104px');
  const bCard = c2({ x: P.rate[0], y: P.rate[1], cap: 'lk-payment', title: 'Payment', meta: 'v3 · Static capture', beads: `<span class="bd diff">Checkout uses v2</span>`, sel: true });
  const bOver = `${bCard}<div class="tst2" data-css="left:420px;top:745px">${I('check', 'ok')}Added Payment v3 beside Checkout (no room inside)<span class="btn xs">Undo</span></div>`;
  const bBoard = sampleBoard({ over: bOver, noRate: true, noZoom: true });
  return decBoard(theme, {
    id: 'D7', q: 'Re-pin a card to a newer version?',
    why: 'The canvas never rebinds on its own. Both answers are user-initiated. Threads match placements by exact version, so a card on v3 no longer carries Checkout\'s threads while Checkout pins v2. Both boards show that honestly.',
    a: { title: 'Re-pin as one undoable replace', sub: 'Remove v2 and add v3 at the same frame and layer, as one history entry (replace-ref). The card keeps its place; Checkout still uses v2, so the chip says so and its threads now end at “Payment · not on board” stubs.', frame: crop2(aBoard, { x: 40, y: 30, k: 0.78 }),
      pros: ['Closes the compare loop in one step', 'Same place, size and layer; one Undo', 'The flow is untouched and says so'],
      cons: ['Threads detach until Checkout is re-pinned in Flows', 'Needs a new replace-ref edit and tests'] },
    b: { title: 'Only “Place v3 beside v2”', sub: 'v3 lands in the next free slot; Checkout is full, so it goes in the column right of the artboard. v2 keeps its threads. The board grows by one card per newer version.', frame: crop2(bBoard, { x: 120, y: 30, k: 0.78 }),
      pros: ['No controller change at all', 'Both versions stay visible for comparison'],
      cons: ['Boards fill with stale versions', 'People delete v2 by hand, losing its threads anyway', 'The compare loop ends in two steps'] },
  });
}
