/* Drafting Table r2: screen registry, CSSOM hydration, solo render mode and gallery */
const SCREENS = [];
const reg = (id, title, desc, fn, group, size = 'wide') => { if (typeof fn === 'function') SCREENS.push({ id, title, desc, fn, group, size }); };
/** CSP style-src 'self': markup carries data-css, never a style attribute. Geometry is applied through CSSOM here. */
function hydrate(root) {
  root.querySelectorAll('[data-css]').forEach((n) => { n.style.cssText = n.getAttribute('data-css'); n.removeAttribute('data-css'); });
  requestAnimationFrame(() => root.querySelectorAll('[data-scroll-left]').forEach((n) => { n.scrollLeft = +n.dataset.scrollLeft; }));
  return root;
}
function defineScreens() {
  const g = (n) => (typeof window[n] === 'function' ? window[n] : undefined);
  reg('board', 'Board: one screen selected', 'Board focus inside Design chrome (sidebar collapsed, one inspector). Two flows drawn as derived threads with neutral step beads; Cart → Payment and Payment → Confirmation carry two lanes because both flows use them. Back, exit and broken stubs differ by pattern, icon and word. Payment is selected: ring, handles, contextual toolbar above, and an inspector with re-pin, flows and the review hand-off.', g('scrBoard'), 'Board');
  reg('board-marquee', 'Board: unfilled marquee', 'The marquee is a 1px accent line with no fill, so it never tints a capture. Items are selected on touch; artboards only when fully inside.', g('scrBoardMarquee'), 'Board');
  reg('board-multi', 'Board: union box, count chip and grouped menu', 'Three items: thin member rings, one union box at the exact bounds, a toolbar that starts with the count, and a ten-entry context menu in five groups. Bounds show the union height, not "Mixed".', g('scrBoardMulti'), 'Board');
  reg('board-drag', 'Board: drag readout names its target', 'The dragged card lifts by a shadow and −2px; the dashed origin stays. The readout names the alignment target and the equal gap. Inspector values tint while they change, with no focus ring.', g('scrBoardDrag'), 'Board');
  reg('board-focus', 'Board: focus a flow', 'Checkout focused: its threads and beads take the accent, the other flow\'s threads drop to 28% stroke opacity, and every card outside Checkout becomes a dashed outline with its caption. Captures outside the flow are unmounted, not dimmed.', g('scrBoardFocus'), 'Board');
  reg('connect-drag', 'Connect 1: anchor, rubber band, target halo', 'Connect tool. Confirmation shows its four anchors, its two hotspots as lettered outlines with port dots, and a dashed rubber band to the pointer. Rate your order is a valid target: halo and the nearest anchor filled. The reference shows the not-allowed state.', g('scrConnectDrag'), 'Connect');
  reg('connect-ask', 'Connect 2: "Add this link to which flow?"', 'Confirmation is in two flows, so nothing is written until a flow is chosen. The rubber band waits, dashed.', g('scrConnectAsk'), 'Connect');
  reg('connect-saved', 'Connect 3: saved to the flow, popover and Undo', 'One validated save: addScreen (Rate your order joins Checkout as step 6), then addHotspot. Started from the card edge, so the area is "Whole screen", flagged with Draw area. Toast and live region confirm; one Ctrl Z undoes both writes.', g('scrConnectSaved'), 'Connect');
  reg('retarget', 'Retarget a broken link, with Pick on board', 'The broken stub\'s pill opens "Where should \'Apply promo\' go?": the flow\'s screens, Back, Leave the flow and Pick on board. Pick mode is on: valid screens show a halo; Promo applied is not in the flow yet, so picking it adds it first.', g('scrRetarget'), 'Connect');
  reg('retarget-pick', 'Retarget 2: Pick on board', 'Pick mode: every valid screen shows a halo; the pointer is a target. Promo applied is not in Checkout yet, so picking it adds it as step 6 and then retargets. The toast confirms with Undo.', g('scrRetargetPick'), 'Connect');
  reg('connect-keys', 'Keyboard connect', 'C with Payment selected starts connect mode. Tab and the arrows move a target ring through valid screens, nearest first; Enter confirms into the same question and popover.', g('scrConnectKeys'), 'Connect');
  reg('player', 'Flows › Player', 'Evidence label verbatim, "shown at 62%" chip, step chip outside the capture, hotspots as letters on the capture with destinations in the inspector list. Live preview is disabled with its reason and "Open that preview" until a matching preview is open.', g('scrPlayer2'), 'Flows');
  reg('outline', 'Flows › Outline', 'The keyboard twin of the map: a tree of screens and links, issues inline, the hotspot area in source pixels.', g('scrFlowOutline'), 'Flows');
  reg('compare', 'Compare › Before/after with version rail', 'One stage at full strength. Hold Space to peek at A, press B to toggle; no auto-blink. Version rail with A and B pins and a hollow "image not stored" tick. Step along the flow with the pairing rule written on screen. Numbered regions are outlines over unaltered captures.', g('scrCompare2'), 'Compare');
  reg('compare-swipe', 'Compare › Swipe', 'The divider is a slider (arrows 1%, Shift 10%) that clips a wrapper, never the capture.', g('scrCompareSwipe'), 'Compare');
  reg('compare-matrix', 'Compare › Matrix', 'Missing cells say exactly what is missing. Capture in live preview is disabled with its reason in the sample workspace.', g('scrCompareMatrix'), 'Compare');
  reg('specimen', 'Components › Specimen matrix', 'Variants down, states across, every cell a sandbox render. "No busy state" is hatched. Hover, focus and pressed carry the GATED note. Usage is scoped to boards.', g('scrSpecimen'), 'Components');
  reg('reference-graph', 'References › Graph', 'Hubs, pages and flows, captures; the project node with dashed pin edges, and the five availability labels in the legend.', g('scrReferenceGraph2'), 'References');
  reg('states', 'States: sample, empty, loading, error', 'Every unavailable action is visible, disabled, and says why. Error copy promises only what exists: no outbox, no flow history.', g('scrStates2'), 'States');
  reg('dense-25', 'Dense board at 25%', '44 items, three flows, 31 thread labels. Under 72 × 56 on screen: no text, one dot per flow. Labels are hidden; the pass reports what it did.', g('scrDense25'), 'Dense board');
  reg('dense-42', 'Dense board at 42%', 'Beads without text chips, captions where cards are at least 120 px wide. The collision pass places, moves and hides thread labels; moved labels are outlined, hidden ones listed.', g('scrDense42'), 'Dense board');
  reg('dense-100', 'Dense board at 100%', 'The same arrangement at 100%: captions, beads and labels. Labels that would cover a capture move to their next slot.', g('scrDense100'), 'Dense board');
  reg('forced', 'Forced colours sheet', 'Rendered with Chromium\'s forced-colours emulation (CDP Emulation.setEmulatedMedia forced-colors: active). Captures keep their pixels via forced-color-adjust: none.', g('scrForced'), 'Accessibility');
  reg('motion', 'Motion spec', 'Existing --hq-duration-* and --hq-ease-* tokens only.', g('scrMotion2'), 'Accessibility');
  reg('d3', 'Decision D3: does dragging edit the flow?', 'Default (a) left: the drag writes a hotspot through addHotspot, adding the target screen when needed. (b) right: the drag only opens Flows with the pair preselected.', g('scrDecisionD3'), 'Decisions');
  reg('d1', 'Decision D1: onion skin', 'Default (a) left: no onion skin; Swipe, hold-to-peek and regions do the job. (b) right: a fenced derived overlay on its own canvas, labelled "Derived overlay — not a capture".', g('scrDecisionD1'), 'Decisions');
  reg('d7', 'Decision D7: re-pin to a newer version', 'Default (a) left: re-pin as one undoable replace at the same frame. (b) right: only "Place v3 beside v2".', g('scrDecisionD7'), 'Decisions');
  reg('board-narrow', 'Board at 760 × 560', 'Toolbar priority: Undo/Redo, tool menu, Add, Play, sample icon, "Flows 2 ▾", save icon; the rest in More. Inspector collapsed; zoom cluster −, value, +.', g('scrBoardNarrow'), 'Narrow', 'narrow');
  reg('player-narrow', 'Player at 760 × 560', 'Filmstrip folds behind "Screens"; step chip and transport stay; hotspot list in a Sheet.', g('scrPlayerNarrow'), 'Narrow', 'narrow');
  reg('compare-narrow', 'Compare at 760 × 560', 'The rail becomes A ▾ and B ▾ pickers; step-along stays in the header.', g('scrCompareNarrow'), 'Narrow', 'narrow');
  reg('specimen-narrow', 'Specimen at 760 × 560', 'The matrix scrolls horizontally with a sticky variant column; props open as a Sheet.', g('scrSpecimenNarrow'), 'Narrow', 'narrow');
}

function mount(el, screen, theme, palette) {
  el.className = `screen ${screen.size === 'narrow' ? 'narrow' : ''}`;
  el.dataset.theme = theme; el.dataset.palette = palette; el.setAttribute('data-hq-token-scope', '');
  el.innerHTML = screen.fn(theme);
  hydrate(el);
}
function solo(id, theme, palette) {
  const s = SCREENS.find((x) => x.id === id) || SCREENS[0];
  document.documentElement.dataset.theme = theme; document.documentElement.dataset.palette = palette;
  document.body.style.margin = '0'; document.body.style.overflow = 'hidden';
  document.documentElement.classList.add('render');
  const el = document.createElement('div'); document.body.appendChild(el); mount(el, s, theme, palette);
  document.title = `${s.title} · ${theme}`;
}
function gallery(theme, palette) {
  document.documentElement.dataset.theme = theme === 'both' ? 'light' : theme; document.documentElement.dataset.palette = palette;
  const app = document.getElementById('app');
  const groups = [...new Set(SCREENS.map((s) => s.group))];
  app.innerHTML = `<div class="dt-top"><h1>Drafting Table r2</h1><span class="chip">D3 · board, flows, compare, components, references</span><span class="chip">opus-r2</span><span class="grow"></span>
    <div class="seg" id="dt-theme">${['light', 'dark', 'both'].map((t) => `<span data-t="${t}" class="${t === theme ? 'on' : ''}">${t === 'both' ? 'Side by side' : t[0].toUpperCase() + t.slice(1)}</span>`).join('')}</div>
    <div class="seg" id="dt-pal">${[['graphite', 'Warm Graphite'], ['slate', 'Slate'], ['harbor', 'Harbor'], ['sage', 'Sage']].map(([p, n]) => `<span data-p="${p}" class="${p === palette ? 'on' : ''}">${n}</span>`).join('')}</div>
    <span class="btn sm" id="dt-rm">${I('motion')}Reduce motion</span></div>
  <div class="dt-gallery">${CONCEPT_HTML}
    <div class="dt-index">${SCREENS.map((s) => `<a href="#${s.id}">${s.title.split(':')[0]}</a>`).join('')}</div>
    ${groups.map((gr) => `<section class="dt-sec"><h3>${gr}</h3>${SCREENS.filter((s) => s.group === gr).map((s) => `<div class="dt-shot" id="${s.id}"><div class="cap"><b>${s.title}</b><span>${s.desc}</span><a href="?screen=${s.id}&theme=${theme === 'both' ? 'light' : theme}&palette=${palette}">Open ${s.size === 'narrow' ? '760×560' : '1440×900'}</a></div>
      <div class="dt-pair ${theme === 'both' ? 'two' : ''}">${(theme === 'both' ? ['light', 'dark'] : [theme]).map((t) => `<div class="dt-scale" data-screen="${s.id}" data-t="${t}"><div></div></div>`).join('')}</div></div>`).join('')}</section>`).join('')}
    ${MOTION_LAB_HTML()}${TOKENS_HTML()}</div>`;
  hydrate(app);
  const fit = () => document.querySelectorAll('.dt-scale').forEach((box) => {
    const s = SCREENS.find((x) => x.id === box.dataset.screen); const W = s.size === 'narrow' ? 760 : 1440; const H = s.size === 'narrow' ? 560 : 900;
    const w = Math.min(box.clientWidth, s.size === 'narrow' ? 760 : 99999); const k = w / W; box.style.height = `${H * k}px`;
    const scr = box.firstElementChild; scr.style.transform = `scale(${k})`; scr.style.transformOrigin = '0 0';
  });
  const io = new IntersectionObserver((entries) => entries.forEach((e) => {
    if (!e.isIntersecting) return; const box = e.target; io.unobserve(box);
    const s = SCREENS.find((x) => x.id === box.dataset.screen); mount(box.firstElementChild, s, box.dataset.t, palette); fit();
  }), { rootMargin: '600px' });
  document.querySelectorAll('.dt-scale').forEach((b) => io.observe(b));
  fit(); addEventListener('resize', fit);
  const go = (t, p) => { const u = new URL(location.href); u.searchParams.set('theme', t); u.searchParams.set('palette', p); location.href = u.toString(); };
  document.querySelectorAll('#dt-theme span').forEach((n) => n.addEventListener('click', () => go(n.dataset.t, palette)));
  document.querySelectorAll('#dt-pal span').forEach((n) => n.addEventListener('click', () => go(theme === 'both' ? 'both' : (theme === 'light' ? 'dark' : theme), n.dataset.p)));
  const rm = document.getElementById('dt-rm');
  rm.addEventListener('click', () => { const r = document.documentElement; const on = r.dataset.hqMotion === 'reduce'; if (on) delete r.dataset.hqMotion; else r.dataset.hqMotion = 'reduce'; rm.classList.toggle('primary', !on); });
  if (typeof wireLab === 'function') wireLab();
}
(function boot() {
  defineScreens();
  const theme = PARAMS.get('theme') || 'light';
  const palette = PARAMS.get('palette') || 'graphite';
  if (PARAMS.get('screen')) solo(PARAMS.get('screen'), theme === 'both' ? 'light' : theme, palette);
  else gallery(theme, palette);
})();
