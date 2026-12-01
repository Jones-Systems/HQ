/* Quiet Frame gallery: key screens (live iframes, light + dark), motion spec and proposed tokens. */
(function () {
  'use strict';
  const SCREENS = [
    ['design', 'Design · Review › Compare', 'Design runs in hosted mode inside the shell frame. Its tab row is gone: the shell sidebar carries Projects, Resources, Review, Requests and Runs as groups, the title bar carries the location, and the page head carries the view tabs and inspector toggle. Captured artwork is never filtered or animated.'],
    ['work', 'Work · Status board', 'The same sidebar anatomy as Design: scope switcher, groups, counts at rest, filled selection. The “Sample data” state moves out of a page banner into the rail pip, the sidebar scope and a single inline row in the page head.'],
    ['social', 'Social · Overview', 'Domain status sits in the page head as shape + word with its fix beside it (Set up), not in a banner row. The sidebar header is a real scope switcher (Brand · All brands) instead of a sentence about scope.'],
    ['wiki', 'Wiki · expanded rail · macOS', 'The rail expands to 208 px with labels, status words and keys on hover. On macOS the traffic lights sit in the title bar inset and the crumb aligns to the sheet edge.'],
    ['palette', 'Command palette · empty', 'One palette for the whole app. Empty, it offers Continue (the place you came from), Recent, actions suggested for the current domain and Go to places, each with a key hint.'],
    ['palette-search', 'Command palette · typing “comp”', 'Typed, it ranks a best match, then actions, places and records from Wiki, Work, Social and Design. Tab cycles filters with live counts; the selected row names its verb.'],
    ['palette-none', 'Command palette · no results', 'No results says what was searched, admits what is still indexing, and keeps three fallbacks on the keyboard: full-text Wiki search, capture to Inbox, new Social draft.'],
    ['settings', 'Settings · Data sources overview', 'Settings is a place with the same frame: the sidebar holds categories, the title bar shows a return pill to where you came from, and rows carry status as shape + word.'],
    ['appearance', 'Settings · Appearance', 'Theme tiles and the four dark palettes as previews. Customize opens a role editor with computed contrast for every role, so no palette can ship an unreadable pair.'],
    ['updates', 'Settings · Updates', 'Identity, progress and preferences in the same row anatomy. Downloading shows a determinate bar and a plain-language status.'],
    ['onboarding', 'Getting started · open from the rail ring', 'Setup progress lives in the rail as a ring. Its sheet is anchored to the ring, transient, and keyboard reachable. Nothing is parked over content when it is closed.'],
    ['collapsed', 'Sidebar collapsed · edge peek', 'Collapse keeps the page steady. A grip marks the edge; hovering it for 300 ms peeks the sidebar as an overlay, which leaves on pointer-out.'],
    ['chords', 'Hold Ctrl / Cmd · shortcuts revealed', 'Holding the modifier for 450 ms reveals every shortcut where it applies: domains, rail footer, sidebar sections and page-head tools. Counts stay quiet numbers, never key caps.'],
    ['states', 'States · offline source, sources menu, return pill', 'Work is unreachable: the rail pip turns to a warning shape, the page head says what you are seeing (the 9:12 AM copy) with Retry, and the Sources capsule opens a menu of every source. The return pill leads back to the Wiki page you followed a link from.'],
  ];
  const NARROW = [
    ['narrow', 'Narrow 760×560', 'The sidebar folds into a section trigger in the page head; the crumb keeps the domain; search keeps its field but drops its keys.'],
    ['narrow-flyout', 'Narrow · section flyout', 'The trigger opens the full sidebar as a flyout over a soft scrim, with the same rows and selection.'],
  ];
  const MOTION = [
    ['Domain switch (rail click, Mod+1…4)', 'Rail pill translate · icon scale', '240 ms (slow) · icon 240 ms', 'spring · spring', 'pill travels between items · icon 0.88→1', 'Pill jumps; no scale'],
    ['Domain switch: sidebar content', 'opacity, translateY', '160 ms (base)', 'enter', '4 px rise', 'Instant swap'],
    ['Domain switch: page', 'opacity, translateY (40 ms delay)', '240 ms (slow)', 'enter', '8 px rise', 'Instant swap'],
    ['Section switch (sidebar row, Alt+1…5)', 'Sidebar pill translate + height · page opacity', '240 ms · 160 ms', 'spring · standard', 'pill travels · page has no rise (sibling)', 'Pill jumps; instant swap'],
    ['View switch (page-head tabs)', 'Thumb translate + width · body opacity', '240 ms · 160 ms', 'spring · standard', 'thumb travels', 'Thumb jumps'],
    ['Crumb segment change', 'opacity, translateY on changed segments only', '160 ms', 'enter', '6 px rise', 'Instant'],
    ['Enter Settings (gear, Mod+,)', 'Sidebar opacity + translateX · page rise', '240 ms', 'enter', 'sidebar from 12 px right · page 8 px rise', 'Instant'],
    ['Return from Settings (pill, Esc, Mod+[)', 'Sidebar opacity + translateX · page opacity', '240 ms · 160 ms', 'enter · standard', 'sidebar from 12 px left · page no rise', 'Instant'],
    ['Palette open (Mod+K)', 'Scrim opacity · panel opacity + translateY + scale', '160 ms · 240 ms', 'standard · spring', '6 px drop, 0.98→1', 'Instant'],
    ['Palette close (Esc, run)', 'opacity, scale', '90 ms (fast)', 'exit', '1→0.98', 'Instant'],
    ['Palette selection', 'Row background', '0 ms (instant)', '—', '—', 'Same'],
    ['Sidebar collapse / restore (Mod+\\, drag past 152 px)', 'grid-template-columns, splitter left', '240 ms', 'standard', 'full sidebar width; content clips, never reflows', 'Instant'],
    ['Collapsed edge peek (hover 300 ms)', 'translateX', 'in 240 ms · out 160 ms', 'enter · exit', 'sidebar width', 'Appears / leaves instantly; intent delay kept'],
    ['Splitter intent (hover 300 ms)', 'Accent line width + colour', '160 ms', 'standard', '1→2 px', 'Same, no transition'],
    ['Group collapse', 'height (interpolate-size) · chevron rotate', '240 ms', 'standard', 'content height · −90°', 'Instant'],
    ['Hold Mod (450 ms) shortcut reveal', 'opacity, scale, stagger 12 ms', '160 ms · release 90 ms', 'spring · exit', '0.85→1', 'Badges appear at once, no stagger'],
    ['Rail footer popover (Sources, Appearance)', 'opacity, translateX, scale', '160 ms · close 90 ms', 'enter · exit', '4 px from the rail, 0.98→1', 'Instant'],
    ['Getting-started sheet', 'opacity, translateX, scale', '240 ms · close 90 ms', 'enter · exit', '10 px from the rail, 0.98→1', 'Instant'],
    ['Checklist tick / ring progress', 'stroke-dashoffset', '240 ms · ring 360 ms', 'enter · standard', 'stroke draws', 'Drawn state shown at once'],
    ['Theme change (Appearance menu or Settings)', 'Root view transition · opacity', '160 ms (base)', 'standard', '—', 'Instant; captured artwork never changes'],
    ['Toast', 'opacity, translateY, scale', '240 ms · close 90 ms', 'spring · exit', '12 px rise, 0.98→1', 'Instant; success still auto-dismisses after 4 s'],
    ['Tooltip (hover 500 ms)', 'opacity', '90 ms', 'standard', '—', 'Instant; delay kept'],
    ['Indexing pip', 'rotate (spinner arc)', '1.1 s loop', 'linear', '360°', 'Static arc; the word “Indexing” carries it'],
  ];
  const TOKENS = [
    ['--hq-size-rail-width-expanded', '208px', 'Expanded rail with labels, status words and keys'],
    ['--hq-size-pagehead-height', '44px', 'One page-head height for every domain'],
    ['--hq-size-nav-row / -child', '30px / 28px', 'Sidebar rows; children are 2 px shorter, indented 24 px'],
    ['--hq-size-sidebar-min / -max', '184px / 360px', 'Splitter bounds'],
    ['--hq-size-sidebar-snap', '152px', 'Drag below this and release to collapse'],
    ['--hq-size-palette-width', '680px', 'Palette panel width (clamped to the window minus 32 px)'],
    ['--hq-size-titlebar-caption-win', '138px', 'Windows caption-button reserve (titleBarOverlay)'],
    ['--hq-size-search-width', 'clamp(220px, 26vw, 360px)', 'Title-bar search field'],
    ['--hq-type-group', '500 11.5px/16px', 'Sentence-case sidebar group labels (replaces the uppercase eyebrow there)'],
    ['--hq-type-kbd', '500 10.5px/1', 'Key caps and shortcut badges'],
    ['--hq-delay-intent', '300ms', 'Splitter highlight, collapsed-sidebar edge peek'],
    ['--hq-delay-tooltip', '500ms', 'Rail and icon-button tooltips'],
    ['--hq-delay-chord-reveal', '450ms', 'Hold Mod to reveal shortcut badges'],
    ['--hq-scrim-soft', 'light-dark(rgba(24,35,54,.16), rgba(0,0,0,.42))', 'Palette and narrow-flyout scrim (lighter than --hq-scrim)'],
    ['--hq-kbd-bg / -edge / -fg', 'surface-raised / border-strong / text-muted', 'Key caps'],
    ['--hq-nav-row-bg-hover', 'surface-hover', 'Sidebar row hover'],
    ['--hq-pill-bg', 'surface-selected', 'Sliding selection pill (rail and sidebar)'],
    ['--hq-shadow-palette', 'two-layer + 1 px ring (dark variant)', 'Palette panel'],
    ['--hq-shadow-peek', 'directional right shadow', 'Edge peek and narrow flyout'],
    ['--hq-shadow-thumb', '1 px lift + ring', 'Raised values: segmented thumb, grip, key caps'],
  ];
  const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;');

  function scaleFrames() {
    document.querySelectorAll('.g-frame').forEach(f => {
      const w = Number(f.dataset.w), h = Number(f.dataset.h), k = f.clientWidth / w;
      f.style.height = `${Math.round(h * k)}px`;
      const ifr = f.querySelector('iframe'); if (ifr) ifr.style.transform = `scale(${k})`;
    });
  }
  function frame(src, w, h, cap) {
    return `<div class="g-frame" data-src="${src}" data-w="${w}" data-h="${h}">${cap ? `<span class="g-frame-cap">${cap}</span>` : ''}</div>`;
  }
  function mountFrames() {
    const io = 'IntersectionObserver' in window ? new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { load(e.target); io.unobserve(e.target); } }), { rootMargin: '600px' }) : null;
    function load(f) {
      if (f.querySelector('iframe')) return;
      const ifr = document.createElement('iframe');
      ifr.src = f.dataset.src; ifr.width = f.dataset.w; ifr.height = f.dataset.h; ifr.loading = 'lazy';
      ifr.title = f.dataset.src.replace(/^\?/, '').replace(/&amp;|&/g, ' · ');
      f.prepend(ifr); scaleFrames();
    }
    document.querySelectorAll('.g-frame').forEach(f => (io ? io.observe(f) : load(f)));
  }

  window.QFGallery = function () {
    const theme = document.documentElement.dataset.theme;
    document.querySelectorAll('[data-theme-link]').forEach(a => { if (a.dataset.themeLink === theme) a.setAttribute('aria-current', 'true'); });
    const out = document.getElementById('g-screens');
    out.innerHTML = SCREENS.map(([id, title, note]) => `<article class="g-screen" id="s-${id}"><h3>${esc(title)}<span>?screen=${id}</span></h3><p>${esc(note)}</p>
      <div class="g-pair">${frame(`?screen=${id}&theme=light`, 1440, 900, 'Light')}${frame(`?screen=${id}&theme=dark`, 1440, 900, 'Dark · Warm Graphite')}</div></article>`).join('')
      + `<article class="g-screen" id="s-narrow"><h3>Narrow window · 760×560<span>?screen=narrow · narrow-flyout</span></h3><p>${esc(NARROW[0][2])} ${esc(NARROW[1][2])}</p>
      <div class="g-pair g-pair--narrow">${NARROW.map(([id]) => frame(`?screen=${id}&theme=light`, 760, 560, 'Light') + frame(`?screen=${id}&theme=dark`, 760, 560, 'Dark')).join('')}</div></article>`;
    document.getElementById('g-motion-table').innerHTML = `<h3 style="margin:24px 0 10px;font:var(--hq-type-heading)">Motion spec</h3><table><thead><tr><th>Trigger</th><th>Property</th><th>Duration</th><th>Easing</th><th>Distance</th><th>Reduced motion</th></tr></thead><tbody>${MOTION.map(r => `<tr>${r.map(c => `<td>${esc(c)}</td>`).join('')}</tr>`).join('')}</tbody></table>
      <p class="g-note" style="margin-top:10px">All durations and easings are existing <code>--hq-duration-*</code> and <code>--hq-ease-*</code> tokens (fast 90, base 160, slow 240, slower 360 ms; spring is the existing <code>linear()</code> curve). Under <code>prefers-reduced-motion</code> or <code>html[data-hq-motion=reduce]</code> they collapse to 0, so every transition becomes an instant state change; intent delays stay because they prevent accidental opens, not because they animate.</p>`;
    document.getElementById('g-tokens').innerHTML = `<p class="g-note">Everything else uses existing <code>--hq-*</code> tokens unchanged. Defined in <code>tokens/proposed.css</code>, loaded after the token copies.</p><table><thead><tr><th>Token</th><th>Value</th><th>Purpose</th></tr></thead><tbody>${TOKENS.map(([n, v, p]) => `<tr><td><code>${esc(n)}</code></td><td><code>${esc(v)}</code></td><td>${esc(p)}</td></tr>`).join('')}</tbody></table>`;
    document.querySelectorAll('#prototype .g-frame, #states .g-frame, #motion .g-frame').forEach(f => { f.dataset.src = f.dataset.src.replace(/theme=(light|dark)/, (m, t) => (f.closest('#states') ? m : `theme=${theme}`)); });
    mountFrames(); scaleFrames();
    addEventListener('resize', scaleFrames);
  };
})();
