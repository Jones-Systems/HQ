/* Drafting Table: screen registry, solo render mode and gallery */
const SCREENS = [];
const reg = (id, title, desc, fn, group) => SCREENS.push({ id, title, desc, fn, group });
function defineScreens() {
  reg('canvas', 'Canvas: one screen selected', 'The board with a saved flow drawn as connected screens (Start marker, labelled links, dashed Back), an artboard of explorations, a note, references and a component. Selecting Payment shows handles, the floating contextual toolbar and a selection-aware inspector. Layers live under the Review nav; the minimap and zoom cluster sit bottom-right.', scrCanvas, 'Board');
  reg('canvas-multi', 'Canvas: multi-select and context menu', 'Three items selected: one group box with handles, thin outlines per item, the toolbar flips below because the space above is busy, and the right-click menu with Align opened as a flyout. The inspector offers align, distribute with an exact gap, Tidy up, Frame selection and cross-surface actions.', scrCanvasMulti, 'Board');
  reg('canvas-drag', 'Canvas: drag with smart guides', 'A reference lifts (drag shadow), leaves a dashed origin, and snaps into a row: edge guide plus equal-spacing markers (24 / 24) in the dedicated guide colour. Position updates live in the inspector; nothing is written until drop. Modifier hints appear only while dragging.', scrCanvasDrag, 'Board');
  reg('canvas-connect', 'Canvas: board connector selected', 'A free board link from Hero v2 to the Fernwood reference, routed around the note as an elbow with a 10px corner. Label edited in place; endpoints show handles. The inspector exposes route, line, ends and colour, and states plainly that flow links are edited in the flow.', scrCanvasConnect, 'Board');
  reg('shortcuts', 'Keyboard shortcuts sheet (?)', 'One sheet for the canvas and the flow player. Unmarked rows already exist in canvas/src/input.ts; New marks proposed keys.', scrShortcuts, 'Board');
  if (typeof scrFlowBoard === 'function') {
    reg('flow-board', 'Flows › Board: overview map', 'The saved flow as a layered map: Start marker, link labels, a backward Try again link, a dashed Back stub, an exit stub and a broken Apply promo stub in danger red. The last played path is drawn in the accent with step numbers. Unreachable screens move to a tray with a plain fix hint.', scrFlowBoard, 'Flows');
    reg('flow-player', 'Flows › Player: step player', 'Start / Previous / Next / Back along links, a filmstrip with joins (→ link, ↺ back), progress, hotspots drawn with their destination, and Show this page in the live preview with its caveat. The web-approximation label stays verbatim.', scrFlowPlayer, 'Flows');
    reg('flow-storyboard', 'Flows › Storyboard', 'Screens in reading order with the link and transition between each pair; branches indent under the screen they leave from; unreachable screens are listed last.', scrFlowStoryboard, 'Flows');
    reg('flow-outline', 'Flows › Outline', 'A keyboard-first text outline of screens and links with issues inline: the accessible twin of the map.', scrFlowOutline, 'Flows');
  }
  if (typeof scrCompareSwipe === 'function') {
    reg('compare-swipe', 'Compare › Swipe with difference regions', 'Baseline and candidate share one stage; the divider is a slider (arrows 1%, Shift 10%). Changed regions are drawn as numbered outlines in chrome above the untouched captures and listed in the inspector.', scrCompareSwipe, 'Compare');
    reg('compare-overlay', 'Compare › Before/after: onion skin and version picker', 'Onion skin is a derived composite, labelled as such and outlined, never applied to the capture elements. The version picker lists views and versions with thumbnails, roles and dates.', scrCompareOverlay, 'Compare');
    reg('compare-strip', 'Compare › Strip', 'Three panels at a matched phone viewport with roles (Baseline, Candidate, Reference), linked scroll and zoom, resize grips and an Add panel slot.', scrCompareStrip, 'Compare');
    reg('compare-matrix', 'Compare › Matrix', 'Versions by viewport. Missing cells say exactly what is missing and offer the capture route instead of hiding the gap.', scrCompareMatrix, 'Compare');
  }
  if (typeof scrComponents === 'function') {
    reg('components', 'Components › Library', 'Catalog grid with live sandbox renders on the fixed checker, variant and usage counts, and filters.', scrComponents, 'Components');
    reg('component-detail', 'Components › Button', 'Stage with preview scheme independent of HQ appearance, variant strip, forced states row, props inspector generated from PropSpec, tokens used and usage.', scrComponentDetail, 'Components');
    reg('references', 'References › Library', 'Collections in the sidebar, a masonry of references with kind and rights shape-plus-word, and full provenance in the inspector.', scrReferences, 'References');
    reg('reference-graph', 'References › Graph', 'A real node-and-edge graph: sites and apps as hubs, pages and screens as thumbnails, flow steps as numbered sequence links, project pins as accent badges.', scrReferenceGraph, 'References');
  }
  if (typeof scrStatesA === 'function') {
    reg('states-a', 'States: canvas and flows', 'Empty, loading and error for the board and for flows, each with a next step and an honest account of what was or was not changed.', scrStatesA, 'States');
    reg('states-b', 'States: compare, components, references, graph', 'Empty, loading and error for the remaining surfaces.', scrStatesB, 'States');
    reg('sheet-canvas', 'Component sheet: board items and tools', 'Card states at rest, hover, selected, multi, locked, missing, dragging and tiny; toolbars; zoom menu; layer rows.', scrSheetCanvas, 'Sheets');
    reg('sheet-connectors', 'Component sheet: connectors', 'Anchors and drag-to-connect, routing styles, ends, label states and the five flow-link kinds.', scrSheetConnectors, 'Sheets');
    reg('motion', 'Motion: keyframes and spec', 'Static keyframe strips for pan/zoom, select, connect, flow play, compare scrub and panel open, with the motion spec table.', scrMotion, 'Sheets');
  }
}

function mount(el, screen, theme, palette) {
  el.className = 'screen';
  el.dataset.theme = theme; el.dataset.palette = palette; el.setAttribute('data-hq-token-scope', '');
  el.innerHTML = screen.fn(theme);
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
  app.innerHTML = `<div class="dt-top"><h1>Drafting Table</h1><span class="chip">D3 · Design board and flows</span><span class="chip">opus-r1 · refined evolution</span><span class="sp"></span>
    <div class="seg" id="dt-theme">${['light', 'dark', 'both'].map((t) => `<span data-t="${t}" class="${t === theme ? 'on' : ''}" style="cursor:pointer">${t === 'both' ? 'Side by side' : t[0].toUpperCase() + t.slice(1)}</span>`).join('')}</div>
    <div class="seg" id="dt-pal">${[['graphite', 'Warm Graphite'], ['slate', 'Slate'], ['harbor', 'Harbor'], ['sage', 'Sage']].map(([p, n]) => `<span data-p="${p}" class="${p === palette ? 'on' : ''}" style="cursor:pointer">${n}</span>`).join('')}</div>
    <span class="btn sm" id="dt-rm">${I('motion')}Reduce motion</span></div>
  <div class="dt-gallery">${CONCEPT_HTML}
    <div class="dt-index">${SCREENS.map((s) => `<a href="#${s.id}">${s.title.split(':')[0]}${s.title.includes(':') ? ':' + s.title.split(':')[1].split(' ').slice(0, 3).join(' ') : ''}</a>`).join('')}</div>
    ${groups.map((g) => `<section class="dt-sec"><h3>${g}</h3>${SCREENS.filter((s) => s.group === g).map((s) => `<div class="dt-shot" id="${s.id}"><div class="cap"><b>${s.title}</b><span>${s.desc}</span><a href="?screen=${s.id}&theme=${theme === 'both' ? 'light' : theme}&palette=${palette}">Open 1440×900</a></div>
      <div class="dt-pair ${theme === 'both' ? 'two' : ''}">${(theme === 'both' ? ['light', 'dark'] : [theme]).map((t) => `<div class="dt-scale" data-screen="${s.id}" data-t="${t}"><div></div></div>`).join('')}</div></div>`).join('')}</section>`).join('')}
    ${MOTION_LAB_HTML()}${TOKENS_HTML()}</div>`;
  const fit = () => document.querySelectorAll('.dt-scale').forEach((box) => {
    const w = box.clientWidth; const k = w / 1440; box.style.height = `${900 * k}px`;
    const scr = box.firstElementChild; scr.style.transform = `scale(${k})`;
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
  wireLab();
}
(function boot() {
  defineScreens();
  const theme = PARAMS.get('theme') || 'light';
  const palette = PARAMS.get('palette') || 'graphite';
  if (PARAMS.get('screen')) solo(PARAMS.get('screen'), theme === 'both' ? 'light' : theme, palette);
  else if (PARAMS.get('view') === 'lab') { document.documentElement.dataset.theme = theme === 'both' ? 'light' : theme; document.documentElement.dataset.palette = palette; document.getElementById('app').innerHTML = `<div class="dt-gallery">${MOTION_LAB_HTML()}${TOKENS_HTML()}</div>`; wireLab(); }
  else gallery(theme, palette);
})();
