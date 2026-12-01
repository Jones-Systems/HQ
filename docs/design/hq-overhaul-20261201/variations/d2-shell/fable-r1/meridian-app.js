/* Meridian mockup entry. ?screen=<name> shows one screen at 1440 × 900 (or the real narrow window at 760 × 560);
   ?screen=live is the working prototype; no screen shows the gallery. ?theme=light|dark and
   ?palette=graphite|slate|harbor|sage apply everywhere. Depends on meridian-data.js and meridian.js. */
'use strict';

const QUERY = new URLSearchParams(location.search);
const THEME = QUERY.get('theme') === 'dark' ? 'dark' : 'light';
const PALETTE = PALETTE_IDS.includes(QUERY.get('palette')) ? QUERY.get('palette') : 'graphite';
const SCREEN = QUERY.get('screen');

/* The scheme and the dark palette are attributes; tokens/palettes.css holds the values. */
function applyTheme(theme, paletteId, appearance) {
  const root = document.documentElement;
  root.dataset.theme = theme; root.dataset.palette = paletteId; root.dataset.appearance = appearance || theme;
}

const sec = (design) => Object.assign({}, DEFAULT_SECTION, { design });
const ALL_STEPS = SETUP_STEPS.map((step) => step.id);

/* ---------- Single-window screens ---------- */
const SCREENS = {
  'shell-design': { companion: true, history: true },
  'shell-design-compare': { sections: sec('compare'), history: true },
  'shell-social': { domain: 'social', history: true },
  'shell-work': { domain: 'work', os: 'win', rail: 'expanded', hoverRow: 'review', history: true },
  'settings-overview': { domain: 'wiki', settings: 'overview', history: true },
  'settings-appearance': { domain: 'design', settings: 'appearance', history: true },
  'settings-updates': { domain: 'work', settings: 'updates', history: true },
  'first-run': { sections: sec('projects'), project: false, setup: 'open', setupDone: ['look'] },
  'peek': { domain: 'social', panel: 'closed', peek: 'work', history: true },
  'palette-open': { companion: true, history: true, palette: { query: '', scope: 'all', active: 0 } },
  'narrow': { narrow: true, os: 'linux', history: true },
  'narrow-nav': { narrow: true, os: 'linux', drawer: true, history: true },
  'narrow-settings': { narrow: true, os: 'linux', domain: 'social', settings: 'overview', history: true },
};
const ALIAS = { 'design-canvas': 'shell-design', 'work-expanded': 'shell-work', 'social-peek': 'peek', 'narrow-design': 'narrow', 'shell-narrow-760': 'narrow', transitions: 'motion' };

const win = (state) => shell(baseState(state));
/* A crop is part of a real window at a chosen scale, so sheets and storyboards are drawn with the shipping markup.
   theme draws that frame in its own scheme; over lays a second window on top (used for a cross-fade's middle). */
function crop(state, { x = 0, y = 0, w, h, scale = 1, winW = 1440, winH = 900, theme = null, over = null }) {
  const one = (st, th, cls = '') => (th ? `<div class="x-themed ${cls}" data-hq-token-scope data-theme="${th}"${th === 'dark' ? ` data-palette="${PALETTE}"` : ''}>${win(Object.assign({ theme: th }, st))}</div>` : `<div class="x-themed ${cls}">${win(st)}</div>`);
  return `<div class="x-crop"${vars({ '--cw': `${Math.round(w * scale)}px`, '--ch': `${Math.round(h * scale)}px` })}><div class="x-crop-in"${vars({ '--ww': `${winW}px`, '--wh': `${winH}px`, '--cx': `${-x}px`, '--cy': `${-y}px`, '--cs': scale })}>${one(state, theme)}${over ? one(over.state, over.theme, 'x-over') : ''}</div></div>`;
}
const page = (title, lead, body, cls = '') => `<div class="x-page ${cls}"><div class="x-head"><h1>${title}</h1><p>${lead}</p></div>${body}</div>`;
const fig = (label, inner, cls = '') => `<figure class="x-fig ${cls}">${inner}<figcaption class="x-note">${label}</figcaption></figure>`;

/* ---------- Required composites ---------- */
function narrowSheet() {
  const w = (state) => crop(Object.assign({ narrow: true, os: 'linux', history: true }, state), { w: 760, h: 560, scale: 0.62, winW: 760, winH: 560 });
  return page('Narrow window, 760 × 560', 'HQ’s minimum window. Each frame is a real 760 × 560 window at 62 %; full-size renders are the files ending in -760.', `<div class="x-narrow">
    <div class="x-narrow-grid">
      ${fig('<b>1 · Rail compact, navigator closed.</b> The sheet takes all 696 px. Status words ride in the sheet head.', w({ domain: 'social' }))}
      ${fig('<b>2 · Navigator opened over the content.</b> A drawer from the rail’s edge, over a soft scrim. Nothing reflows underneath.', w({ domain: 'social', drawer: true }))}
      ${fig('<b>3 · Design.</b> The tab row keeps its height; views fold into one menu button and tools stay as icons.', w({ sections: sec('compare') }))}
      ${fig('<b>4 · Settings.</b> Categories become a strip under the head; Back replaces the return row.', w({ domain: 'social', settings: 'overview' }))}
    </div>
    <aside class="m-card x-notes"><h2 class="m-eyebrow">What changes under 1000 px</h2><ul>
      <li><b>Rail</b> stays at 64 px with its foot in view: four places and four foot controls need 413 px of the 560.</li>
      <li><b>Navigator</b> opens as a 232 px drawer with the strip button, ${kbd('Ctrl', '\\')} or the current rail item. Esc, the scrim or choosing a row closes it and returns focus to what opened it.</li>
      <li><b>Sheet</b> loses its 8 px gutter on the right and bottom and keeps one rounded corner toward the rail.</li>
      <li><b>The bar</b> moves inline and drops its key hint; opened, it spans the window minus 12 px margins.</li>
      <li><b>Status</b> (“Sample data”, “Can’t reach Work”) moves from the navigator foot into the sheet head, in words.</li>
      <li><b>Getting started</b> starts folded into its ring, as the panel does below 900 px today, and opens inside the drawer.</li>
      <li><b>Inspector</b> opens as a drawer from the right edge with the same grip and keys. It is not drawn here.</li>
      <li><b>Every shortcut</b> keeps working; ${kbd('F6')} still cycles rail, navigator and page.</li>
    </ul></aside>
  </div>`, 'x-page--tight');
}

function paletteSheet() {
  const pal = (label, state) => `<div class="x-palcol"><span class="x-note">${label}</span>${palettePanel(baseState(Object.assign({ companion: true }, state)), 'is-inline')}</div>`;
  return page('The bar, opened: one command palette', 'HQ has one palette, opened from the bar in the title strip, Ctrl or Cmd K. Result groups are always in this order: Actions, Go to, then items “In Design”, “In Social”, “In Work”, “In Wiki”, then the full-text fallback. Panels are drawn at 70 %.', `<div class="x-pals x-pals--main">
      ${pal('<b>No query.</b> Continue (recent), On this page (the module’s commands), Go to, then appearance and help.', { palette: { query: '', scope: 'all', active: 0 } })}
      ${pal('<b>Query, mixed results.</b> “cal” finds a place and items in three domains. Tab narrows the scope; counts sit on the tabs.', { palette: { query: 'cal', scope: 'all', active: 0 } })}
      ${pal('<b>No results.</b> Says so in words and keeps the Wiki full-text search one Enter away.', { palette: { query: 'zzz', scope: 'all', active: 0 } })}
      ${pal('<b>Loading.</b> Commands and places answer at once; cross-domain results follow under a labelled placeholder.', { palette: { query: 'market', scope: 'all', status: 'searching', active: 0 } })}
      ${pal('<b>A module’s commands.</b> On Compare, Design registers its views and tools. They run in place and name where they run.', { sections: sec('compare'), palette: { query: 'view', scope: 'all', active: 0 } })}
      ${pal('<b>Nested page.</b> Rows ending in “…” open a page inside the bar. This one is the shortcut sheet, also on the ? key.', { palette: { query: '', page: 'shortcuts', active: 0 } })}
    </div>`, 'x-page--tight');
}

function gettingStartedSheet() {
  const col = (label, state) => fig(label, crop(state, { w: 527, h: 900, scale: 0.85 }));
  return page('Getting started lives on the desk', 'The card docks at the foot of the navigator, on the same plane as the rail. It never sits on a sheet, so it cannot cover a page or its primary action. Each frame is the left 527 px of a 1440 × 900 window.', `<div class="x-three">
    ${col('<b>First launch.</b> Open in the navigator. The next step carries its one action; the page behind keeps its own empty state and buttons.', { sections: sec('projects'), project: false, setup: 'open', setupDone: ['look'] })}
    ${col('<b>Collapsed.</b> Folds into a counted ring in the rail foot: 3 of 5, drawn as segments so it never reads as a spinner. Click to reopen.', { setup: 'ring', setupDone: ['look', 'wiki', 'work'], tip: 'setup' })}
    ${col('<b>Complete.</b> Says so once, then leaves when closed. “Get set up” in the bar and a row in Settings bring it back.', { domain: 'social', setup: 'open', setupDone: ALL_STEPS })}
  </div>`);
}

function gripCell(label, cls, opts = {}) {
  return `<div class="x-cell"><div class="x-gripdemo${opts.closed ? ' is-closed' : ''}"><div class="desk">${opts.closed ? '' : '<i></i><i class="on"></i><i></i>'}</div><span class="m-grip ${cls}"><i></i>${opts.readout ? `<span class="m-grip-readout">${opts.readout}</span>` : ''}</span><div class="paper"></div></div><span class="x-note">${label}</span></div>`;
}
function panelsSheet() {
  const small = (label, state) => fig(label, crop(Object.assign({ history: true }, state), { w: 1440, h: 900, scale: 0.315 }));
  const dragNav = { companion: true, panelW: 264, fx: { grip: 'is-dragging', readout: '264 px' } };
  const dragComp = { companion: false, fx: { gripComp: 'is-dragging', readoutComp: 'Release to collapse' } };
  return page('Panels and splitters', 'The navigator and the inspector each have a grip on the sheet edge they share. Both drag fully closed and restore the last width; a collapsed grip stays in the tab order.', `
    <div class="x-three x-three--tight">
      ${small('<b>Open.</b> Navigator 232 px, inspector 304 px. The inspector is a second sheet, so the first keeps its shape.', { companion: true })}
      ${small('<b>Collapsed.</b> The sheet takes the window. Both grips rest at the edges; status words move into the sheet head.', { domain: 'design', panel: 'closed' })}
      ${small('<b>Mid-drag.</b> The edge follows the pointer 1:1 with no easing. A read-out shows the width and marks the snaps.', dragNav)}
    </div>
    <div class="x-panels-low">
      <section class="m-card x-card"><h2 class="m-eyebrow">Splitter states</h2>
        <div class="x-cells x-cells--grip">
          ${gripCell('Rest', '')}${gripCell('Hover', 'is-hover')}${gripCell('Keyboard focus: the handle takes the ring', 'is-focus')}${gripCell('Dragging · snaps at 208, 232, 264', 'is-dragging', { readout: '232 px' })}
          ${gripCell('Under 120 px', 'is-dragging', { closed: true, readout: 'Release to collapse' })}${gripCell('Collapsed', '', { closed: true })}${gripCell('Collapsed, hover', 'is-hover', { closed: true })}${gripCell('Collapsed, focus', 'is-focus', { closed: true })}
        </div>
        <p class="x-body">Pointer: drag to resize, click to collapse or restore. Keyboard, as the Splitter does today: ${kbd('←')}${kbd('→')} 8 px, with ${kbd('⇧')} 32 px, ${kbd('Home')} collapses, ${kbd('End')} widest, ${kbd('↵')} toggles. ${kbd('Ctrl', '\\')} toggles the navigator and ${kbd('Ctrl', '⇧', '\\')} the inspector from anywhere.</p></section>
      ${fig('<b>Navigator, mid-drag</b> at actual size: handle thickened, width read-out beside it.', crop(dragNav, { x: 150, y: 372, w: 330, h: 236 }))}
      ${fig('<b>Inspector, under its threshold</b>: the sheet has let go; release collapses it.', crop(dragComp, { x: 1110, y: 372, w: 330, h: 236 }))}
    </div>`, 'x-page--tight');
}

function statesSheet() {
  return page('Shell states', 'Four states the shell owns. Status is always a shape plus words, and it sits where the thing it describes sits.', `<div class="x-quad">
    ${fig('<b>Sources menu.</b> From the rail foot: every data source, its state in words, and the one fix for each. Opening it starts no work. Drawn at 140 %.', crop({ domain: 'social', pop: 'sources', history: true }, { x: 0, y: 642, w: 490, h: 256, scale: 1.4 }))}
    ${fig('<b>Project switcher, open.</b> It lives in Design’s navigator and says what a project scopes. Work and Wiki have no switcher because nothing there is scoped.', crop({ pop: 'scope', history: true }, { x: 0, y: 0, w: 858, h: 448, scale: 0.8 }))}
    ${fig('<b>Return pill.</b> After following a reference from Social into Work, a pill beside Back names the way home. It is part of the strip, never over the page.', crop({ domain: 'work', returnTo: 'Social · Overview', history: true }, { x: 0, y: 0, w: 686, h: 358 }))}
    ${fig('<b>An offline domain.</b> Square pip on the rail, words in the navigator foot, one banner in the sheet with the time of the last load and a Retry.', crop({ domain: 'work', offline: 'work', history: true }, { x: 0, y: 0, w: 858, h: 448, scale: 0.8, winH: 448 }))}
  </div>`, 'x-page--tight');
}

function motionSheet() {
  const R = { w: 550, h: 400, scale: 0.3 }, R3 = { w: 743, h: 400, scale: 0.3 };
  const frame = (time, note, html) => `<div class="x-mframe">${html}<div class="x-framecap"><span class="m-kbd">${time}</span><span>${note}</span></div></div>`;
  const demo = (title, rule, frames) => `<section class="x-demo"><div class="x-storyhead"><h2>${title}</h2><p>${rule}</p></div><div class="x-mframes x-mframes--${frames.length}">${frames.join('')}</div></section>`;
  const f = (time, note, state, region = R, extra = {}) => frame(time, note, crop(Object.assign({ history: true }, state), Object.assign({}, region, extra)));
  const bar = { x: 445, y: 0, w: 550, h: 400, scale: 0.3 };
  const foot = { x: 0, y: 500, w: 743, h: 400, scale: 0.3 };
  const stripR = { x: 0, y: 0, w: 412, h: 300, scale: 0.4 };
  const three = ['look', 'wiki', 'work'];
  return page('Motion storyboard', 'Key frames of the eight shell transitions, drawn with the real window. Fast out, slow in; transform and opacity only. With reduced motion every one of these is an instant swap.', `<div class="x-motion">
    ${demo('Domain switch · Design to Work', 'out 90 ms exit · in 240 ms enter, 24 px · pill 240 ms spring', [
      f('0 ms', 'Press Work, or Ctrl/Cmd 2.', {}),
      f('90 ms', 'The Design sheet has faded out. The pill is on its way.', { domain: 'work', fx: { pillI: 0.5, sheetClass: 'fx-gone', panelClass: 'fx-gone' } }),
      f('170 ms', 'Work rises from below, because it is below Design on the rail.', { domain: 'work', fx: { pillI: 1.02, sheetClass: 'fx-rise', panelClass: 'fx-rise' } }),
      f('330 ms', 'Settled. Focus is on the Work sheet.', { domain: 'work' }) ])}
    ${demo('Sidebar collapse and restore', '360 ms spring-soft, no overshoot · list fades 90 ms', [
      f('0 ms', 'Ctrl/Cmd \\, the strip button, or a click on the grip.', { fx: { grip: 'is-hover' } }),
      f('120 ms', 'The list fades first; the sheet edge travels left.', { panelW: 120, fx: { panelClass: 'fx-gone' } }),
      f('360 ms', 'Closed. The grip rests at the rail and stays focusable.', { panel: 'closed' }),
      f('restore', 'The same control restores the last width.', {}) ])}
    ${demo('Rail compact and expand', '360 ms spring-soft · labels cross-fade 160 ms', [
      f('0 ms', 'Drag the rail’s edge, or press Enter on it.', { domain: 'work', fx: { railGrip: 'is-hover' } }, R3),
      f('140 ms', 'The rail widens; navigator and sheet move with it.', { domain: 'work', fx: { railW: 140 } }, R3),
      f('360 ms', '208 px: every place gains its status in words.', { domain: 'work', rail: 'expanded' }, R3) ])}
    ${demo('Palette open and result change', 'open 240 ms enter, one shared element · rows swap 90 ms', [
      f('0 ms', 'Click the bar, or Ctrl/Cmd K.', {}, bar),
      f('100 ms', 'The bar itself grows; rows fade in behind.', { palette: { query: '', scope: 'all', active: 0 }, fx: { palClass: 'is-mid' } }, bar),
      f('240 ms', 'Open on recents and this page’s commands.', { palette: { query: '', scope: 'all', active: 0 } }, bar),
      f('typing', 'Results replace rows in place, with no movement.', { palette: { query: 'cal', scope: 'all', active: 0 } }, bar) ])}
    ${demo('Settings category change', 'row pill 160 ms · head cross-fade · body rises 8 px, 240 ms enter', [
      f('0 ms', 'Choose Appearance: click, arrow keys or the bar.', { domain: 'work', settings: 'overview' }, R3),
      f('110 ms', 'Old page gone; the new body rises 8 px.', { domain: 'work', settings: 'appearance', fx: { bodyClass: 'fx-rise' } }, R3),
      f('240 ms', 'Settled. Focus stays in the category list.', { domain: 'work', settings: 'appearance' }, R3) ])}
    ${demo('Theme change', '160 ms whole-window cross-fade · standard ease', [
      f('0 ms', 'Rail button, Settings tile or the bar.', {}, R3, { theme: 'light' }),
      f('80 ms', 'Both themes at half strength. Nothing moves.', {}, R3, { theme: 'light', over: { state: { history: true }, theme: 'dark' } }),
      f('160 ms', 'Dark. Captured artwork is unchanged.', {}, R3, { theme: 'dark' }) ])}
    ${demo('Getting-started collapse', 'card 160 ms exit toward the rail foot · ring pop 240 ms spring-snappy', [
      f('0 ms', 'Press the card’s head.', { domain: 'social', setup: 'open', setupDone: three }, foot),
      f('80 ms', 'The card folds toward its ring.', { domain: 'social', setup: 'open', setupDone: three, fx: { setupClass: 'fx-fold' } }, foot),
      f('240 ms', 'The ring holds the count: 3 of 5.', { domain: 'social', setup: 'ring', setupDone: three, tip: 'setup' }, foot) ])}
    ${demo('Return-pill appearance', 'pill pops from 96 %, 160 ms spring, 160 ms after arrival · Back only fades', [
      f('0 ms', 'Open a linked Work card from Social.', { domain: 'social' }, stripR),
      f('250 ms', 'Work has arrived; the pill pops in.', { domain: 'work', returnTo: 'Social · Overview', fx: { pill: 'fx-pop' } }, stripR),
      f('410 ms', 'At rest it names where it leads.', { domain: 'work', returnTo: 'Social · Overview' }, stripR),
      f('return', 'Pressed: Social fades back. Nothing rises.', { domain: 'social', fx: { sheetClass: 'fx-half', panelClass: 'fx-half' } }, stripR) ])}
  </div>`, 'x-page--tight');
}

/* ---------- Component and state sheets (extras) ---------- */
function sidebarsSheet() {
  const col = (key, state, title) => `<div class="x-col"><div class="x-coltitle m-eyebrow">${title}</div><div class="x-panelbox"><aside class="m-panel${state.hoverPanel ? ' is-hover' : ''}">${panelInner(key, baseState(state))}</aside></div></div>`;
  return page('Navigator panel, per domain', 'One anatomy for all five places: head, scope control where the domain has one, flat grouped rows with counts, status foot. The shell renders it from each domain’s navigation source; no domain draws its own sidebar.', `
    <div class="x-row">
      ${col('design', { domain: 'design', sections: sec('compare'), hoverPanel: true }, 'Design · five areas as groups')}
      ${col('social', { domain: 'social' }, 'Social · brand scope')}
      ${col('work', { domain: 'work', hoverRow: 'review' }, 'Work · key replaces count on hover')}
      ${col('wiki', { domain: 'wiki' }, 'Wiki · search and recents')}
      ${col('settings', { domain: 'social', settings: 'services' }, 'Settings · return row')}
    </div>
    <div class="x-legend"><span>${kbd('Alt 1')} group shortcut, shown while the navigator is hovered or focused</span><span><span class="m-count">12</span> count from the domain’s navigation source</span><span>${pip('busy')} per-row status uses the shared shapes</span><span>${pip('info')} foot: this domain’s data source and freshness, with its one fix</span></div>`);
}

function statesNavSheet() {
  const cell = (label, cls, extra = '') => `<div class="x-cell"><div class="x-railcell">${extra}<button class="m-rail-item ${cls}" ${cls === 'is-current' ? 'aria-current="page"' : ''}><span class="m-rail-ico">${ico('work', 'lg')}${pip('info', true)}</span><span class="m-rail-label">Work</span></button></div><span class="x-note">${label}</span></div>`;
  const row = (label, cls, inner, attrs = '') => `<button class="m-nav-row ${cls}" ${attrs}>${inner}</button><span class="x-note x-note--row">${label}</span>`;
  const miniRail = (state, width) => `<div class="m-win x-mini x-mini--${width}" data-os="mac" data-rail="${state.rail || 'compact'}" data-panel="open">${rail(baseState(state))}</div>`;
  const stripOf = (os, label, state = {}) => `<div class="x-stripwrap"><span class="x-note">${label}</span><div class="m-win x-stripbox" data-os="${os}" data-rail="compact" data-panel="open">${strip(baseState(Object.assign({ os, history: true }, state)))}</div></div>`;
  const tab = (label, cls, attrs = '') => `<div class="x-cell"><span class="m-tabs"><button class="m-tab ${cls}" ${attrs}>Matrix</button></span><span class="x-note">${label}</span></div>`;
  return page('Rail, navigator rows, tab row and title strip: states', 'Every interactive state drawn at rest. Selection is always a filled shape with a lit top edge; status is always a shape plus words.', `
    <div class="x-grid x-grid--nav">
      <section class="m-card x-card"><h2 class="m-eyebrow">Rail · compact 64 and expanded 208</h2>
        <div class="x-rails">${miniRail({ domain: 'work', setup: 'ring' }, 64)}${miniRail({ domain: 'work', rail: 'expanded', setup: 'ring' }, 208)}</div></section>
      <section class="m-card x-card"><h2 class="m-eyebrow">Rail item</h2>
        <div class="x-cells">${cell('Rest', '')}${cell('Hover', 'is-hover')}${cell('Pressed', 'is-hover is-pressed')}${cell('Selected', 'is-current', `<span class="m-rail-pill"></span>`)}${cell('Focus', 'is-focus')}</div>
        <h2 class="m-eyebrow x-gap">Status pips · one per domain, worst state wins</h2>
        <div class="x-pips">${[['success', 'Ready', 'connected and current'], ['info', 'Sample data', 'fictional, this session'], ['warning', 'Needs attention', 'stale or partly failing'], ['danger', 'Can’t reach', 'the last check failed'], ['busy', 'Indexing', 'working, turns slowly'], ['neutral', 'Not set up', 'nothing configured'], ['off', 'Unavailable', 'not possible in this window']].map(([tone, label, note]) => `<span>${pip(tone)}<b>${label}</b><em>${note}</em></span>`).join('')}</div>
        <div class="x-tipline"><span class="m-tip is-inline">Social<span class="dim">Sample data · 2 runs need attention</span>${kbd('⌘', '2')}</span><span class="x-note">Tooltip after 400 ms: name, status in words, chord</span></div></section>
      <section class="m-card x-card"><h2 class="m-eyebrow">Navigator row</h2>
        <div class="x-rows">
          ${row('Rest', '', `${ico('list')}<span class="lbl">List</span>`)}
          ${row('Rest, with count', '', `${ico('review')}<span class="lbl">Review</span><span class="m-count">10</span>`)}
          ${row('Hover · key takes the count’s place', 'is-hover has-key', `${ico('review')}<span class="lbl">Review</span><span class="m-count">10</span><kbd class="m-kbd">6</kbd>`)}
          ${row('Pressed', 'is-hover is-pressed', `${ico('timeline')}<span class="lbl">Timeline</span>`)}
          ${row('Selected', '', `${ico('work')}<span class="lbl">Status board</span><span class="m-count">2</span>`, 'aria-current="page"')}
          ${row('Focus', 'is-focus', `${ico('calendar')}<span class="lbl">Calendar</span>`)}
          ${row('Tag', '', `${ico('link')}<span class="lbl">Channels & accounts</span><span class="m-tag">Later</span>`)}
          ${row('Row status', '', `${ico('wiki')}<span class="lbl">Shop Handbook</span>${pip('busy')}<span class="m-count">4</span>`)}
          <span class="m-nav-row"><span class="m-skel x-skel-ico"></span>${skel(58)}</span><span class="x-note x-note--row">Loading</span>
          <span class="m-nav-note x-navnote">Some entries are unavailable. Showing the last list.</span><span class="x-note x-note--row">Stale or limited</span>
        </div></section>
      <section class="m-card x-card"><h2 class="m-eyebrow">View tab · in Design’s tab row</h2>
        <div class="x-cells x-cells--tab">${tab('Rest', '')}${tab('Hover', 'is-hover')}${tab('Selected', '', 'aria-selected="true"')}${tab('Focus', 'is-focus')}${tab('Unavailable', '', 'aria-disabled="true"')}</div>
        <p class="x-body">Selected is a filled thumb, never a stripe, and the label keeps its weight so the row does not shift. Unavailable stays in place with its reason in the tooltip. The rows themselves are on the <b>states-tabrow</b> sheet.</p>
</section>
    </div>
    <section class="m-card x-card"><h2 class="m-eyebrow">Title strip · one row for window controls, history, location and the bar</h2>
      <div class="x-strips">
        ${stripOf('mac', 'macOS · hidden inset title bar, 78 px kept for the traffic lights')}
        ${stripOf('win', 'Windows · caption buttons overlay, 138 px kept on the right', { domain: 'work' })}
        ${stripOf('linux', 'Linux · native frame stays; the strip keeps the HQ mark. Shown with the return pill beside Back', { domain: 'work', returnTo: 'Social · Overview' })}
      </div></section>`, 'x-page--tight');
}

/* Design's tab row, full width: what it holds in each section, and what it never holds. */
function tabRowSheet() {
  const row = (label, state) => `<div class="x-stripwrap"><span class="x-note">${label}</span><div class="x-tabrowbox${state.narrow ? ' is-narrow' : ''}">${sheet(baseState(state)).replace(/<div class="m-sheet-body[\s\S]*$/, '</main>')}</div></div>`;
  const own = (title, items) => `<div class="x-own"><h3>${title}</h3><ul>${items.map((item) => `<li>${item}</li>`).join('')}</ul></div>`;
  return page('Design’s tab row: views and tools, never navigation', 'The row stays compact and fixed at 44 px as the head of the Design sheet. It holds the title, the current section’s views, a line of scope words and the section’s tools. Where you are in Design is the navigator’s job.', `<div class="x-tabsheet">
    <div class="x-strips">
      ${row('<b>Canvas.</b> No views, so the row holds the title, the scope words and the canvas tools.', { companion: true })}
      ${row('<b>Compare.</b> Four views. Today these are reachable only through Design’s own palette.', { sections: sec('compare'), views: { compare: 'swipe' } })}
      ${row('<b>Flows.</b> Three views.', { sections: sec('flows') })}
      ${row('<b>Components.</b> Two views.', { sections: sec('components') })}
      ${row('<b>References.</b> Two views.', { sections: sec('references'), views: { references: 'list' } })}
      ${row('<b>Navigator closed.</b> The domain’s status words join the row, so they are never out of view.', { sections: sec('flows'), panel: 'closed' })}
      ${row('<b>An offline domain, navigator closed.</b> The words “Can’t reach Work” ride in the row; the banner below it carries the time and Retry.', { domain: 'work', panel: 'closed', offline: 'work' })}
      ${row('<b>Social, for comparison.</b> Every other domain gets the same row from the shell: title, scope words and its one primary action.', { domain: 'social' })}
      ${row('<b>Narrow, 760 px.</b> Views fold into one menu button; tools stay as icons; the row keeps its height.', { narrow: true, sections: sec('compare') })}
    </div>
    <aside class="m-card x-notes x-owns"><h2 class="m-eyebrow">Who owns what</h2>
      ${own('The navigator owns', ['Every Design area and section: Projects, Discovery, References, Flows, Components, Canvas, Compare, Annotations, Taste, Requests, Imports, Runs', 'The project switcher', 'Counts and per-row status', 'Design’s data status and “About data”'])}
      ${own('The tab row owns', ['The section title', 'The views of that section, as tabs', 'Scope words: project, item count, zoom', 'Tools that act on this page: undo, add, grid, zoom, fit, copy link', 'The domain’s status words while the navigator is closed'])}
      ${own('The bar owns', ['Location as a path', 'Every command, including “View: …” rows the module registers', 'Search across all four domains'])}
      ${own('Never in the tab row', ['Area or section links', 'A second search field or a second palette', 'Status strips or getting started'])}
    </aside>
  </div>`, 'x-page--tight');
}

function statesCommandSheet() {
  const omni = (label, cls, state = {}) => `<div class="x-omni"><span class="x-note">${label}</span><div class="m-win x-stripbox x-stripbox--bare" data-os="mac" data-rail="compact" data-panel="open">${strip(baseState(Object.assign({ history: true }, state))).replace('class="m-omni"', `class="m-omni is-inline ${cls}"`)}</div></div>`;
  const pal = (label, state) => `<div class="x-palcol"><span class="x-note">${label}</span>${palettePanel(baseState(Object.assign({ companion: true }, state)), 'is-inline')}</div>`;
  const setupState = baseState({ setup: 'open', setupDone: ['look', 'wiki', 'work'], justDone: 'work' });
  return page('The bar, feedback and getting started: states', 'The bar is the only command surface in HQ. Design’s section commands, view switches and project switching arrive in it as rows.', `
    <div class="x-grid x-grid--command">
      <section class="m-card x-card"><h2 class="m-eyebrow">Bar at rest</h2>
        ${omni('Rest · location reads as a path, leaf in bold', '')}
        ${omni('Hover or focus · a raised layer fades in', 'is-hover')}
        ${omni('Settings · same bar, same place', '', { settings: 'appearance' })}
        ${omni('Deep location · middle segments truncate first', '', { trail: ['Wiki', 'Field Notes', 'Growing and seasons', 'Seasonal planting calendar'] })}</section>
      <section class="m-card x-card"><div class="x-split"><div><h2 class="m-eyebrow">Toasts · rise from the sheet’s foot, 4 s</h2>
        <div class="x-toasts">
          <div class="m-toast is-inline">${pip('success')}<span>Rechecked all data sources<small>3 of 5 still need setup</small></span><button class="m-btn m-btn--ghost m-btn--sm">Dismiss</button></div>
          <div class="m-toast is-inline no-drain">${pip('danger')}<span>Couldn’t reach Work<small>The saved address was kept.</small></span><button class="m-btn m-btn--sm">Retry</button></div>
          <div class="m-toast is-inline">${pip('neutral')}<span>Getting started hidden<small>Reopen it from the bar.</small></span><button class="m-btn m-btn--ghost m-btn--sm">Undo</button></div>
        </div>
        <p class="x-body">Results drain a hairline and leave. Errors stay until dismissed and always carry the next step.</p></div>
        <div><h2 class="m-eyebrow">Brand switcher · Social</h2>
        <div class="x-popbox">${scopePop(baseState({ domain: 'social' }), 'is-inline')}</div></div></div></section>
      <section class="m-card x-card"><h2 class="m-eyebrow">Getting started · step just completed</h2>
        <div class="x-setupbox">${setupCard(setupState)}</div></section>
    </div>
    <section class="m-card x-card"><h2 class="m-eyebrow">Bar opened: other states</h2>
      <div class="x-pals">
        ${pal('Nested page · arrow keys preview the palette live', { palette: { query: '', page: 'dark-palette', active: 1 } })}
        ${pal('Search unavailable · commands still work', { palette: { query: 'sett', status: 'failed', active: 0 } })}
        ${pal('Scope: Work · Tab cycles, the count stays visible', { palette: { query: 'cal', scope: 'work', active: 0 } })}
        ${pal('Actions only · typed as “>” first', { palette: { query: 'dark', scope: 'actions', active: 0 } })}
      </div></section>`);
}

/* ---------- Live prototype ---------- */
function live(app) {
  app.className = 'm-live';
  const S = baseState({ live: true, setup: 'open', narrow: window.innerWidth < 1000, os: QUERY.get('os') || 'mac' });
  if (S.narrow) S.setup = 'ring';
  const H = []; /* history: places visited, so Back and the return pill have somewhere to go */
  let seq = 0, peekTimer = 0, peekClose = 0, toastTimer = 0, paletteBefore = null;
  const root = document.documentElement;
  const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches || root.dataset.hqMotion === 'reduce';
  const paint = () => {
    /* Re-rendering replaces the DOM, so focus is handed back to the same control by its action and id. */
    const was = document.activeElement && document.activeElement.dataset ? document.activeElement.dataset : {};
    const again = was.act ? `[data-act="${was.act}"]${was.id ? `[data-id="${was.id}"]` : ''}${was.dom ? `[data-dom="${was.dom}"]` : ''}${was.grip ? `[data-grip="${was.grip}"]` : ''}` : null;
    S.history = H.length > 0;
    app.innerHTML = shell(S); hydrate(app);
    if (S.palette) { const input = app.querySelector('.m-pal-input input'); if (input) { input.focus(); input.setSelectionRange(input.value.length, input.value.length); } }
    else if (again) { const el = app.querySelector(again); if (el) el.focus({ preventScroll: true }); }
  };
  function go(mutate, type, far) {
    const run = () => { mutate(); paint(); };
    if (!type || reduced() || !document.startViewTransition) { run(); return; }
    const mine = ++seq;
    root.dataset.vt = type;
    if (far) root.dataset.vtFar = ''; else delete root.dataset.vtFar;
    const transition = document.startViewTransition(run);
    transition.ready.catch(() => {}); /* a skipped transition still applies the change */
    transition.finished.catch(() => {}).finally(() => { if (mine === seq) { delete root.dataset.vt; delete root.dataset.vtFar; } });
  }
  const place = () => (S.settings ? 'settings' : S.domain);
  const here = () => { const t = crumbs(S); return `${t[0]} · ${t[t.length - 1]}`; };
  const snapshot = () => ({ domain: S.domain, settings: S.settings, sections: Object.assign({}, S.sections), label: here() });
  const deck = (to) => (ORDER.indexOf(to) > ORDER.indexOf(place()) ? 'deck-down' : 'deck-up');
  const clearFloat = () => { S.peek = null; S.pop = null; S.drawer = false; S.tip = null; };
  function toast(title, sub, tone, undo) {
    clearTimeout(toastTimer); S.toast = { title, sub, tone, undo }; paint();
    toastTimer = setTimeout(() => { S.toast = null; const el = app.querySelector('.m-toast'); if (!el) return; el.classList.add('is-leaving'); setTimeout(() => el.remove(), 100); }, 4000);
  }
  function toPlace(domain, section, opts = {}) {
    if (!S.settings && domain === S.domain) {
      if (section && section !== S.sections[domain]) { H.push(snapshot()); go(() => { S.sections[domain] = section; clearFloat(); S.palette = null; }, 'section'); }
      else if (S.narrow) go(() => { S.drawer = !S.drawer; S.peek = null; });
      else if (S.palette || S.peek || S.pop) go(() => { S.palette = null; S.peek = null; S.pop = null; });
      return;
    }
    const from = snapshot(), type = deck(domain), far = !!S.settings;
    H.push(from);
    go(() => { S.settings = null; S.domain = domain; if (section) S.sections[domain] = section; clearFloat(); S.palette = null; S.returnTo = opts.follow ? from.label : null; }, type, far);
  }
  function toSettings(id) {
    const type = S.settings ? 'section' : 'deck-down';
    H.push(snapshot());
    go(() => { S.settings = id || 'overview'; clearFloat(); S.palette = null; S.returnTo = null; }, type, !S.settings);
  }
  /* Back, the return pill, Esc in Settings and Alt+Left all step back, and stepping back only fades. */
  function back() {
    const to = H.pop(); if (!to) return;
    const far = !!S.settings !== !!to.settings;
    go(() => { S.domain = to.domain; S.settings = to.settings; S.sections = to.sections; clearFloat(); S.palette = null; S.returnTo = null; }, 'back', far);
  }
  const closeSettings = () => { if (!S.settings) return; if (H.length && !H[H.length - 1].settings) back(); else go(() => { S.settings = null; clearFloat(); }, 'back', true); };
  const openPalette = (pageId) => go(() => { S.palette = pageId ? { query: '', page: pageId, active: 0 } : { query: '', scope: 'all', active: 0 }; S.peek = null; S.pop = null; if (!S.setupDone.includes('palette')) S.setupDone.push('palette'); }, 'palette-open');
  const closePalette = () => { if (paletteBefore) { applyTheme(root.dataset.theme, paletteBefore, root.dataset.appearance); paletteBefore = null; } go(() => { S.palette = null; }, 'palette-close'); };
  function setTheme(value) {
    const resolved = value === 'system' ? (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light') : value;
    go(() => applyTheme(resolved, root.dataset.palette, value), 'theme');
  }
  const cycleTheme = () => { const now = root.dataset.appearance; setTheme(now === 'light' ? 'dark' : now === 'dark' ? 'system' : 'light'); };
  const flatRows = () => { const model = paletteModel(S); return (S.palette.status === 'searching' ? model.groups.filter((g) => g.id === 'actions' || g.id === 'goto') : model.groups).flatMap((g) => g.rows); };
  function refreshPalette(swapped) {
    const body = app.querySelector('.m-pal-body'); if (!body) return;
    body.innerHTML = paletteBody(S); hydrate(body);
    if (swapped) { const list = body.querySelector('.m-pal-list'); if (list) list.classList.add('is-swapped'); }
    const active = body.querySelector('[aria-selected="true"].m-pal-row'); if (active) active.scrollIntoView({ block: 'nearest' });
    if (S.palette.page === 'dark-palette') { const row = flatRows()[S.palette.active || 0]; if (row && root.dataset.theme === 'dark') applyTheme('dark', row.act.id, root.dataset.appearance); }
  }
  const popPage = () => { applyTheme(root.dataset.theme, paletteBefore || root.dataset.palette, root.dataset.appearance); paletteBefore = null; S.palette = { query: '', scope: 'all', active: 0 }; paint(); };
  function runRow(index) {
    const row = flatRows()[index]; if (!row) return;
    const act = row.act;
    if (act.t === 'go') return toPlace(act.domain, act.section, { follow: act.follow && act.domain !== place() });
    if (act.t === 'settings') return toSettings(act.id);
    if (act.t === 'theme') { S.palette = null; return setTheme(act.id); }
    if (act.t === 'page') { paletteBefore = act.page === 'dark-palette' ? root.dataset.palette : null; S.palette = { query: '', page: act.page, active: act.page === 'dark-palette' ? PALETTE_IDS.indexOf(root.dataset.palette) : 0 }; paint(); const list = app.querySelector('.m-pal-list'); if (list) list.classList.add('is-entering'); return; }
    if (act.t === 'palette-set') { paletteBefore = null; applyTheme(root.dataset.theme, act.id, root.dataset.appearance); return go(() => { S.palette = null; }, 'palette-close'); }
    if (act.t === 'companion') return go(() => { S.palette = null; S.companion = !S.companion; }, 'layout');
    if (act.t === 'panel') return go(() => { S.palette = null; S.panel = S.panel === 'open' ? 'closed' : 'open'; }, 'layout');
    if (act.t === 'view') return go(() => { S.palette = null; S.views[S.sections[S.domain]] = act.id; }, 'view');
    if (act.t === 'scope') return go(() => { S.palette = null; S.settings = null; S.domain = 'design'; S.panel = 'open'; S.pop = 'scope'; }, 'palette-close');
    if (act.t === 'setup-open') return go(() => { S.palette = null; S.setup = 'open'; S.panel = 'open'; }, 'layout');
    if (act.t === 'toast') { S.palette = null; return toast(act.title, act.sub, 'neutral'); }
  }
  function showPeek(id) { S.peek = id; S.tip = null; const old = app.querySelector('.m-peek'); if (old) old.remove(); const frame = app.querySelector('.m-win'); frame.insertAdjacentHTML('beforeend', peek(S)); hydrate(frame); }
  function hidePeek() { S.peek = null; const old = app.querySelector('.m-peek'); if (old) old.remove(); }
  function leavePeek() { const id = S.peek; hidePeek(); const item = app.querySelector(`.m-rail-item[data-id="${id}"]`); if (item) item.focus(); }
  function toggleGrip(which) { go(() => { if (which === 'comp') S.companion = !S.companion; else S.panel = S.panel === 'open' ? 'closed' : 'open'; S.peek = null; }, 'layout'); }

  app.addEventListener('click', (event) => {
    const el = event.target.closest('[data-act]'); if (!el) return;
    const act = el.dataset.act, id = el.dataset.id;
    if (act === 'pal-close') { if (event.target === el) closePalette(); return; }
    if (el.getAttribute('aria-disabled') === 'true') return;
    switch (act) {
      case 'domain': toPlace(id); break;
      case 'section': toPlace(el.dataset.dom, id); break;
      case 'view': go(() => { S.views[S.sections[S.domain]] = id; }, 'view'); break;
      case 'view-menu': toast('Views', 'The section’s views open as a menu at this width.', 'neutral'); break;
      case 'follow': toPlace('work', 'board', { follow: true }); break;
      case 'settings': toSettings(); break;
      case 'settings-cat': toSettings(id); break;
      case 'settings-close': closeSettings(); break;
      case 'back': case 'return': back(); break;
      case 'palette': openPalette(); break;
      case 'pal-run': runRow(Number(el.dataset.index)); break;
      case 'pal-scope': S.palette.scope = id; S.palette.active = 0; refreshPalette(true); break;
      case 'panel': go(() => { if (S.narrow) S.drawer = !S.drawer; else S.panel = S.panel === 'open' ? 'closed' : 'open'; S.peek = null; S.pop = null; }, S.narrow ? null : 'layout'); break;
      case 'railgrip': go(() => { S.rail = S.rail === 'expanded' ? 'compact' : 'expanded'; S.peek = null; S.pop = null; }, 'layout'); break;
      case 'companion': toggleGrip('comp'); break;
      case 'theme': if (id) setTheme(id); else cycleTheme(); break;
      case 'motion': root.dataset.motionPref = id; if (id === 'reduced') root.dataset.hqMotion = 'reduce'; else delete root.dataset.hqMotion; paint(); break;
      case 'palette-set': go(() => applyTheme(root.dataset.theme, id, root.dataset.appearance), 'theme'); break;
      case 'sources': S.pop = S.pop === 'sources' ? null : 'sources'; S.peek = null; paint(); break;
      case 'scope': S.pop = S.pop === 'scope' ? null : 'scope'; S.peek = null; paint(); break;
      case 'project': S.pop = null; toast('Project switched', 'Design only. Social, Work and Wiki did not change.', 'neutral'); break;
      case 'recheck': S.pop = null; toast('Rechecked all data sources', '3 of 5 still need setup'); break;
      case 'retry': S.offline = null; toast('Work answered', 'Showing live data again.'); break;
      case 'foot-link': toSettings(el.dataset.dom === 'wiki' ? 'wiki' : el.dataset.dom === 'design' ? 'projects' : 'services'); break;
      case 'setup': go(() => { const opening = S.setup !== 'open'; S.setup = opening ? 'open' : 'ring'; if (opening) { if (S.narrow) S.drawer = true; else S.panel = 'open'; } }, 'layout'); break;
      case 'setup-open': go(() => { S.setup = 'open'; S.settings = null; if (S.narrow) S.drawer = true; else S.panel = 'open'; }, 'back', true); break;
      case 'setup-hide': S.setup = 'hidden'; toast('Getting started hidden', 'Reopen it from the bar: “Get set up”.', 'neutral', true); break;
      case 'setup-finish': go(() => { S.setup = 'hidden'; }, 'layout'); break;
      case 'setup-step': if (id === 'palette') { openPalette(); break; } S.setupDone.push(id); S.justDone = id; toast(`${SETUP_STEPS.find((step) => step.id === id).title}: done`, `${S.setupDone.length} of ${SETUP_STEPS.length} steps`); setTimeout(() => { S.justDone = null; }, 1300); break;
      case 'toast-close': if (S.toast && S.toast.undo) S.setup = 'ring'; S.toast = null; paint(); break;
    }
  });
  app.addEventListener('input', (event) => {
    if (!S.palette || !event.target.matches('.m-pal-input input')) return;
    let value = event.target.value;
    if (value.startsWith('>')) { S.palette.scope = 'actions'; value = value.slice(1); }
    S.palette.query = value; S.palette.active = 0; refreshPalette(true);
  });
  document.addEventListener('keydown', (event) => {
    const mod = event.metaKey || event.ctrlKey;
    if (mod && event.key.toLowerCase() === 'k') { event.preventDefault(); if (S.palette) closePalette(); else openPalette(); return; }
    if (S.palette) {
      const count = flatRows().length;
      if (event.key === 'Escape') { event.preventDefault(); if (S.palette.page) popPage(); else closePalette(); }
      else if (event.key === 'ArrowDown' || event.key === 'ArrowUp') { event.preventDefault(); if (count) { S.palette.active = ((S.palette.active || 0) + (event.key === 'ArrowDown' ? 1 : count - 1)) % count; refreshPalette(); } }
      else if (event.key === 'Enter') { event.preventDefault(); runRow(S.palette.active || 0); }
      else if (event.key === 'Tab' && !S.palette.page) { event.preventDefault(); const ids = ['all', 'actions', 'goto', 'design', 'social', 'work', 'wiki']; S.palette.scope = ids[(ids.indexOf(S.palette.scope || 'all') + (event.shiftKey ? ids.length - 1 : 1)) % ids.length]; S.palette.active = 0; refreshPalette(true); }
      else if (event.key === 'Backspace' && S.palette.page && !event.target.value) { event.preventDefault(); popPage(); }
      return;
    }
    const at = document.activeElement;
    const gripEl = at && at.closest && at.closest('.m-grip');
    if (gripEl) {
      /* Splitter keys, as the kit's Splitter has them today. */
      const comp = gripEl.dataset.grip === 'comp', min = comp ? 240 : 180, max = comp ? 420 : 320;
      const open = comp ? S.companion : S.panel === 'open';
      const width = comp ? (S.compW || 304) : (S.panelW || 232);
      const set = (w) => { if (comp) { S.companion = true; S.compW = w; } else { S.panel = 'open'; S.panelW = w; } paint(); };
      if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); toggleGrip(gripEl.dataset.grip); return; }
      if (event.key === 'Home') { event.preventDefault(); if (open) toggleGrip(gripEl.dataset.grip); return; }
      if (event.key === 'End') { event.preventDefault(); set(max); return; }
      if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
        event.preventDefault();
        const step = (event.shiftKey ? 32 : 8) * (event.key === 'ArrowRight' ? 1 : -1) * (comp ? -1 : 1);
        set(Math.max(min, Math.min(max, (open ? width : min) + step))); return;
      }
    }
    if (at && at.classList && at.classList.contains('m-railgrip') && (event.key === 'Enter' || event.key === ' ')) { event.preventDefault(); at.click(); return; }
    if (mod && /^[1-4]$/.test(event.key)) { event.preventDefault(); toPlace(DOMAINS[Number(event.key) - 1].id); }
    else if (mod && event.key === ',') { event.preventDefault(); toSettings(); }
    else if (mod && event.shiftKey && (event.key === '\\' || event.key === '|')) { event.preventDefault(); if (!S.settings && S.domain === 'design') toggleGrip('comp'); }
    else if (mod && event.key === '\\') { event.preventDefault(); toggleGrip('panel'); }
    else if (event.altKey && event.key === 'ArrowLeft') { event.preventDefault(); back(); }
    else if (event.key === '?' && !(at && at.matches && at.matches('input, textarea'))) { event.preventDefault(); openPalette('shortcuts'); }
    else if (event.key === 'F6') {
      /* Region cycle: rail, navigator, page, inspector. */
      event.preventDefault();
      const regions = ['.m-rail-item[aria-current], .m-rail-foot-btn[aria-current], .m-rail-item', '.m-panel .m-nav-row[aria-current], .m-panel .m-nav-row', '#hq-content', '.m-win[data-companion] .m-companion .m-iconbtn'].map((sel) => app.querySelector(sel)).filter((el) => el && el.offsetParent !== null);
      const now = regions.findIndex((el) => el === at || el.contains(at));
      const next = regions[(now + (event.shiftKey ? regions.length - 1 : 1) + regions.length) % regions.length];
      if (next) next.focus();
    }
    else if (event.key === 'Escape') { if (S.peek) leavePeek(); else if (S.pop || S.drawer) { clearFloat(); paint(); } else closeSettings(); }
    else if (event.key.startsWith('Arrow')) {
      /* Arrow keys rove within the rail and within a section list; Right opens a peek, Left leaves it. */
      const inRail = at && at.closest('.m-rail-nav'), inPeek = at && at.closest('.m-peek'), list = at && at.closest('.m-nav, .m-rail-nav, .m-tabs');
      if (event.key === 'ArrowRight' && inRail) { event.preventDefault(); showPeek(at.dataset.id); const first = app.querySelector('.m-peek .m-nav-row'); if (first) first.focus(); }
      else if (event.key === 'ArrowLeft' && inPeek) { event.preventDefault(); leavePeek(); }
      else if (list) {
        const tabs = list.classList.contains('m-tabs');
        const fwd = tabs ? 'ArrowRight' : 'ArrowDown', rev = tabs ? 'ArrowLeft' : 'ArrowUp';
        if (event.key !== fwd && event.key !== rev) return;
        const items = [...list.querySelectorAll('button')], next = items[items.indexOf(at) + (event.key === fwd ? 1 : -1)];
        if (next) { event.preventDefault(); next.focus(); }
      }
    }
  });
  /* Peek: rest on another place (or on any place while the navigator is closed) to see its sections. The delay
     is the shared 400 ms hover delay; once one peek is open, moving to the next place swaps it at once. */
  app.addEventListener('mouseover', (event) => {
    const item = event.target.closest('.m-rail-item');
    if (item) {
      const id = item.dataset.id;
      const eligible = S.panel === 'closed' || S.narrow || id !== place();
      clearTimeout(peekClose); clearTimeout(peekTimer);
      if (eligible && S.peek !== id) peekTimer = setTimeout(() => showPeek(id), S.peek ? 70 : 400);
      else if (!eligible && S.peek) peekClose = setTimeout(hidePeek, 200);
    } else if (event.target.closest('.m-peek')) { clearTimeout(peekClose);
    } else { clearTimeout(peekTimer); if (S.peek) { clearTimeout(peekClose); peekClose = setTimeout(hidePeek, 240); } }
  });
  /* Grips: the edge follows the pointer with no easing, snaps to three widths, and lets go under its threshold. */
  app.addEventListener('pointerdown', (event) => {
    const grip = event.target.closest('.m-grip'); if (!grip || S.narrow || event.button !== 0) return;
    const comp = grip.dataset.grip === 'comp';
    event.preventDefault(); grip.setPointerCapture(event.pointerId); grip.classList.add('is-dragging');
    const frame = app.querySelector('.m-win'), startX = event.clientX;
    const startW = comp ? (S.companion ? (S.compW || 304) : 0) : (S.panel === 'open' ? (S.panelW || 232) : 0);
    const limit = comp ? 420 : 320, floor = comp ? 160 : 120, snaps = comp ? [304, 360] : [208, 232, 264];
    let moved = 0, width = startW;
    const readout = document.createElement('span'); readout.className = 'm-grip-readout';
    const move = (ev) => {
      moved = ev.clientX - startX; if (Math.abs(moved) < 3) return;
      width = Math.max(0, Math.min(limit, startW + (comp ? -moved : moved)));
      for (const snap of snaps) if (Math.abs(width - snap) < 7) width = snap;
      if (!readout.isConnected) grip.appendChild(readout);
      const letGo = width < floor;
      if (comp) { if (letGo) delete frame.dataset.companion; else { frame.dataset.companion = 'open'; frame.style.setProperty('--m-comp-open', `${width}px`); } }
      else if (letGo) frame.dataset.panel = 'closed'; else { frame.dataset.panel = 'open'; frame.style.setProperty('--m-panel-w', `${width}px`); }
      readout.textContent = letGo ? 'Release to collapse' : `${Math.round(width)} px`;
    };
    const up = () => {
      grip.removeEventListener('pointermove', move); grip.removeEventListener('pointerup', up); grip.removeEventListener('pointercancel', up);
      if (Math.abs(moved) < 3) { toggleGrip(grip.dataset.grip); return; }
      if (comp) { S.companion = width >= floor; if (S.companion) S.compW = Math.round(width); }
      else if (width < floor) S.panel = 'closed'; else { S.panel = 'open'; S.panelW = Math.round(width); }
      go(() => {}, 'layout');
    };
    grip.addEventListener('pointermove', move); grip.addEventListener('pointerup', up); grip.addEventListener('pointercancel', up);
  });
  window.addEventListener('resize', () => { const narrow = window.innerWidth < 1000; if (narrow !== S.narrow) { S.narrow = narrow; S.drawer = false; paint(); } });
  /* Mock-only switch so the offline state can be seen live: add ?offline=work to the address. */
  if (QUERY.get('offline') === 'work') S.offline = 'work';
  paint();
}

/* ---------- Gallery ---------- */
function gallery() {
  document.body.classList.add('is-gallery');
  const state = { theme: THEME, palette: PALETTE, motion: QUERY.get('motion') === 'reduce' };
  const frames = [...document.querySelectorAll('.g-frame')];
  const src = (frame) => `index.html?screen=${frame.dataset.screen}&theme=${state.theme}&palette=${state.palette}${state.motion ? '&motion=reduce' : ''}`;
  const fit = () => { for (const frame of frames) frame.style.setProperty('--s', String(frame.clientWidth / Number(frame.dataset.w || 1440))); };
  const load = () => {
    applyTheme(state.theme, state.palette);
    if (state.motion) document.documentElement.dataset.hqMotion = 'reduce'; else delete document.documentElement.dataset.hqMotion;
    for (const frame of frames) {
      let inner = frame.querySelector('iframe');
      if (!inner) { inner = document.createElement('iframe'); inner.loading = 'lazy'; inner.title = frame.dataset.title || frame.dataset.screen; inner.width = frame.dataset.w || 1440; inner.height = frame.dataset.h || 900; frame.appendChild(inner); }
      inner.src = src(frame);
      const link = frame.parentElement.querySelector('.g-open'); if (link) link.href = src(frame);
    }
    for (const button of document.querySelectorAll('[data-g-theme]')) button.setAttribute('aria-pressed', String(button.dataset.gTheme === state.theme));
    for (const button of document.querySelectorAll('[data-g-palette]')) button.setAttribute('aria-pressed', String(button.dataset.gPalette === state.palette));
    const motion = document.querySelector('[data-g-motion]'); if (motion) motion.setAttribute('aria-pressed', String(state.motion));
    fit();
  };
  document.addEventListener('click', (event) => {
    const el = event.target.closest('[data-g-theme],[data-g-palette],[data-g-motion]'); if (!el) return;
    if (el.dataset.gTheme) state.theme = el.dataset.gTheme;
    if (el.dataset.gPalette) { state.palette = el.dataset.gPalette; state.theme = 'dark'; }
    if (el.hasAttribute('data-g-motion')) state.motion = !state.motion;
    load();
  });
  window.addEventListener('resize', fit);
  load();
}

/* ---------- Boot ---------- */
(function boot() {
  applyTheme(THEME, PALETTE);
  if (QUERY.get('motion') === 'reduce') document.documentElement.dataset.hqMotion = 'reduce';
  const app = document.getElementById('app');
  if (!SCREEN) { gallery(); return; }
  const page = document.getElementById('gallery'); if (page) page.remove();
  const name = ALIAS[SCREEN] || SCREEN;
  document.title = `Meridian · ${name}`;
  if (name === 'live') { live(app); return; }
  app.className = 'm-static';
  const sheets = { 'shell-narrow': narrowSheet, palette: paletteSheet, 'getting-started': gettingStartedSheet, panels: panelsSheet, states: statesSheet, motion: motionSheet,
    sidebars: sidebarsSheet, 'states-nav': statesNavSheet, 'states-tabrow': tabRowSheet, 'states-command': statesCommandSheet };
  app.innerHTML = sheets[name] ? sheets[name]() : win(SCREENS[name] || {});
  hydrate(app);
})();
