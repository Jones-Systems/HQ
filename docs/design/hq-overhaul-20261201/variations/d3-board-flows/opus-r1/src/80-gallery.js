/* Drafting Table: gallery-only content (concept, live motion lab, proposed tokens) */
const CONCEPT_HTML = `<div class="dt-hero"><div>
  <h2>Drafting Table</h2>
  <p>HQ’s board, flows, compare, components and references, refined rather than replaced. The board behaves like a calm drafting table: a quiet dot grid, real artboards, cards that look like the captures they hold, and one selection language (ring, handles, floating toolbar, inspector) shared by every surface.</p>
  <p>A saved flow is the same thing everywhere: a connected path on the board, a layered map, a storyboard, an outline and a step player, all reading one flow document. Compare gains swipe regions and an onion skin that is computed, outlined and labelled, so captured pixels are never faded or blended. Every board, flow and compare action names what it changes, and states say what did not change.</p>
  <ul>
    <li>Selection: ring + 8 handles, marquee, group box; toolbar flips below when the space above is busy.</li>
    <li>Smart guides in their own measure colour; equal spacing shown as numbers.</li>
    <li>Board links (new) and flow links (read-only projections) share one visual grammar.</li>
    <li>Step player with filmstrip, joins, hotspot labels and “Show in live preview”.</li>
    <li>Compare: swipe with numbered difference regions, derived onion skin, blink, version picker, matrix.</li>
    <li>Components with forced states and PropSpec inspector; references as library and real graph.</li>
  </ul></div>
  <div class="tile" style="align-self:start"><div class="tt">How to read this page<span class="meta">opus-r1 · refined evolution</span></div><div style="padding:12px 14px;font-size:12.5px;line-height:19px;color:var(--hq-text-muted)">
    <p style="margin:0 0 8px">Every screen is drawn at 1440 × 900 on the real <code>--hq-*</code> tokens, with proposed tokens layered on top. Switch theme and palette at the top; <b>Side by side</b> shows light and dark together.</p>
    <p style="margin:0 0 8px">All data is fictional: Larkspur Tea Co., Fernwood Coffee, Atlas Weekend Market and the Northpaw iOS app do not exist. Captures are drawn shapes inside <code>data-hq-content="captured"</code> wells; nothing on this page fades, filters or blends them.</p>
    <p style="margin:0"><span class="tag-have">Exists</span> marks behaviour the canvas controller already has; <span class="tag-new">New</span> marks a proposed addition. The motion lab below loops; <b>Reduce motion</b> stops it at the end state.</p></div></div></div>`;

function MOTION_LAB_HTML() {
  const card = (x, y, cap, t, cls = '', w = 120, h = 84) => `<div class="lab-card ${cls}" style="left:${x}px;top:${y}px;width:${w}px;height:${h}px">${wellBox(cap, 'flex:1;position:relative')}<div class="cl">${t}</div></div>`;
  const t = (name, meta, body) => `<div class="tile"><div class="tt">${name}<span class="meta">${meta}</span><span class="btn xs replay" data-replay>${I('refresh', 'sm')}Replay</span></div><div class="tb play">${body}</div></div>`;
  const tiles = [
    t('Select, then toolbar', 'fast · spring', `${card(150, 76, 'lk-payment', 'Payment')}<span class="selbox m-sel" style="left:150px;top:76px;width:120px;height:84px">${['nw', 'n', 'ne', 'e', 'se', 's', 'sw', 'w'].map((p) => `<span class="h ${p}"></span>`).join('')}</span>
      <div class="float ftb m-ftb" style="left:210px;top:30px"><span class="tbtn">${I('play')}Play from here</span><span class="ibtn">${I('duplicate')}</span><span class="ibtn">${I('more')}</span></div>`),
    t('Drag with smart guides', 'fast lift · instant guides', `<div class="lab-card m-ghost" style="left:24px;top:40px;background:transparent;box-shadow:none;border:1.5px dashed var(--hq-border-strong)"></div>${card(300, 68, 'at-market', 'Atlas')}
      <span class="guide y m-guide" style="left:24px;width:400px;top:68px"></span>${card(24, 40, 'fw-home', 'Fernwood', 'm-drag')}`),
    t('Drag to connect', 'anchor spring · draw 240ms', `${card(40, 66, 'lk-home-v2', 'Hero v2')}${card(300, 66, 'fw-home', 'Fernwood')}<span class="anchor m-anchor" style="left:160px;top:108px"></span>
      <svg class="links m-connect"><g class="g-active">${`<path class="cn" d="M160 108 H295"/>`}${arrowHead([300, 108], [290, 108])}</g></svg><span class="cn-label editing m-label" style="left:230px;top:108px">Inspired by</span>`),
    t('Flow play: trace the path', 'standard · 600ms per link', `<div style="position:absolute;left:40px;top:10px;right:0;bottom:0">
      <svg class="links"><g class="g-path"><path class="cn" d="${orthoPath([[30, 120], [120, 120], [120, 60], [240, 60], [240, 120], [330, 120]])}"/></g></svg>
      <div class="lab-card" style="left:-34px;top:94px;width:64px;height:52px">${wellBox('lk-cart', 'flex:1;position:relative')}</div>
      <div class="lab-card m-flash" style="left:153px;top:34px;width:64px;height:52px">${wellBox('lk-payment', 'flex:1;position:relative')}</div>
      <div class="lab-card" style="left:330px;top:94px;width:64px;height:52px">${wellBox('lk-confirm', 'flex:1;position:relative')}</div>
      <span class="m-dot" style="position:absolute;left:0;top:0;width:12px;height:12px;margin:-6px 0 0 -6px;border-radius:50%;background:var(--hq-flow-path);box-shadow:0 0 0 4px var(--hq-accent-soft);z-index:4"></span></div>`),
    t('Flow play: push transition', 'slow 240ms · enter', `<div style="position:absolute;left:50%;top:14px;width:250px;height:156px;margin-left:-125px;border-radius:10px;overflow:hidden;box-shadow:var(--hq-shadow-card)"><div class="m-push" style="display:flex;width:200%;height:100%">${wellBox('lk-payment', 'width:50%;height:100%;position:relative')}${wellBox('lk-confirm', 'width:50%;height:100%;position:relative')}</div></div>
      <div class="row" style="position:absolute;left:0;right:0;bottom:12px;justify-content:center;font-size:11.5px;color:var(--hq-text-muted)">Pay now · push · step 2 → 3</div>`),
    t('Compare scrub', 'follows pointer · keys 90ms', `<div style="position:absolute;left:50%;top:14px;width:300px;height:186px;margin-left:-150px;border-radius:8px;overflow:hidden;box-shadow:var(--hq-shadow-card)">${wellBox('lk-payment', 'position:absolute;inset:0')}<div class="m-scrub-clip" style="position:absolute;inset:0">${wellBox('lk-payment-v3', 'position:absolute;inset:0')}</div>
      <span class="m-scrub" style="position:absolute;top:0;bottom:0;width:2px;margin-left:-1px;background:var(--hq-canvas-select)"><span style="position:absolute;top:50%;left:50%;width:22px;height:22px;margin:-11px 0 0 -11px;border-radius:50%;background:var(--hq-surface-overlay);box-shadow:var(--hq-shadow-float),0 0 0 2px var(--hq-canvas-select)"></span></span></div>`),
    t('Zoom to selection', 'camera 360ms · spring-soft', `<div class="m-cam" style="position:absolute;inset:0">${card(30, 30, 'lk-cart', 'Cart', '', 100, 72)}${card(150, 30, 'lk-payment', 'Payment', 'is-sel', 100, 72)}${card(270, 30, 'lk-confirm', 'Confirmation', '', 100, 72)}${card(30, 118, 'lk-home-v1', 'Hero v1', '', 100, 72)}${card(150, 118, 'lk-home-v2', 'Hero v2', '', 100, 72)}</div>`),
    t('Panel open and toast', 'slow · spring-soft', `${card(40, 40, 'lk-gift', 'Gift note')}<div class="m-panel" style="position:absolute;right:0;top:0;bottom:0;width:150px;background:var(--hq-surface);border-left:1px solid var(--hq-border);padding:12px"><b style="font-size:12px">Inspector</b><div class="skel" style="height:8px;margin-top:10px"></div><div class="skel" style="height:8px;width:70%;margin-top:8px"></div></div>
      <div class="toast m-toast" style="left:38%;bottom:14px">${I('check', 'ok')}Moved 3 items<span class="btn xs ghost">Undo</span></div>`),
    t('Try it: hover, press, select', 'real transitions, not loops', `${card(40, 60, 'lk-cart', 'Cart')}${card(180, 60, 'lk-payment', 'Payment')}${card(320, 60, 'lk-confirm', 'Confirmation')}<div class="meta" style="position:absolute;left:40px;bottom:14px">Click a card to toggle its selection ring.</div>`),
  ];
  return `<section class="dt-sec" id="motion-lab"><h3>Motion lab</h3><p>Live CSS demos built on the motion tokens. They loop so the timing can be judged; the OS reduced-motion setting or <b>Reduce motion</b> above stops every loop at its end state. Captures move and clip, but are never faded, filtered or blended.</p>
    <div class="lab">${tiles.join('')}</div>
    <div class="tile" style="margin-top:14px"><div class="tt">Motion spec<span class="meta">Duration tokens: instant 60 · fast 90 · base 160 · slow 240 · slower 360 (camera) · all collapse to 0 under reduced motion</span></div><div>${specTable()}</div></div></section>`;
}

const PROPOSED_TOKENS = [
  ['--hq-board-bg', 'surface-sunken', 'c'], ['--hq-board-dot', 'text @ 13%', 'c'], ['--hq-board-dot-major', 'text @ 24%', 'c'],
  ['--hq-artboard-bg', 'surface-raised', 'c'], ['--hq-artboard-edge', 'border', 'c'], ['--hq-artboard-label', 'text-muted', 'c'],
  ['--hq-canvas-select', 'accent-strong', 'c'], ['--hq-canvas-hover', 'accent-strong @ 55%', 'c'], ['--hq-canvas-handle-bg', 'surface-raised', 'c'],
  ['--hq-canvas-marquee-bg', 'accent-soft', 'c'], ['--hq-canvas-guide', '#D3267F / #FF6FB5 (new hue)', 'c'], ['--hq-canvas-guide-fg', '#FFFFFF / #2A0716', 'c'], ['--hq-canvas-locked', 'text-subtle', 'c'],
  ['--hq-connector', 'text @ 46%', 'c'], ['--hq-connector-hover', 'text-muted', 'c'], ['--hq-connector-active', 'accent-strong', 'c'],
  ['--hq-connector-broken', 'danger', 'c'], ['--hq-connector-label-bg', 'surface-raised', 'c'], ['--hq-flow-path', 'accent-strong', 'c'],
  ['--hq-flow-start-bg', 'success-soft', 'c'], ['--hq-flow-start-fg', 'success', 'c'], ['--hq-note-sand', 'warning-soft', 'c'],
  ['--hq-note-sage', 'success-soft', 'c'], ['--hq-note-sky', 'info-soft', 'c'], ['--hq-note-plain', 'surface-raised', 'c'],
  ['--hq-derived-edge', 'warning', 'c'], ['--hq-diff-region', 'canvas-guide', 'c'], ['--hq-shadow-float', 'light / dark pair', 's'],
  ['--hq-shadow-card', 'light / dark pair', 's'], ['--hq-size-handle', '8px', 'n'], ['--hq-size-anchor', '10px', 'n'],
  ['--hq-size-minimap-width', '208px', 'n'], ['--hq-size-minimap-height', '132px', 'n'], ['--hq-connector-width', '1.5px', 'n'],
  ['--hq-connector-width-active', '2.5px', 'n'], ['--hq-connector-corner', '10px', 'n'], ['--hq-radius-float', '10px', 'n'],
  ['--hq-duration-camera', 'duration-slower (360ms)', 'n'], ['--hq-duration-connector-draw', 'duration-slow (240ms)', 'n'], ['--hq-ease-spring-soft', 'linear() · no overshoot', 'n'],
  ['--hq-ease-spring-snappy', 'linear() · 7% overshoot', 'n'],
];
function TOKENS_HTML() {
  return `<section class="dt-sec" id="tokens"><h3>Proposed tokens</h3><p>41 new <code>--hq-*</code> names. All colours except the guide hue derive from existing roles, so light and all four dark palettes follow without new values.</p>
    <div class="dt-tokens">${PROPOSED_TOKENS.map(([n, v, k]) => `<div>${k === 'c' ? `<i style="background:var(${n})"></i>` : k === 's' ? `<i style="background:var(--hq-surface-raised);box-shadow:var(${n})"></i>` : '<i style="background:transparent;border-style:dashed"></i>'}<code>${n}</code><span>${v}</span></div>`).join('')}</div></section>`;
}

function wireLab() {
  document.querySelectorAll('[data-replay]').forEach((b) => b.addEventListener('click', () => {
    const tb = b.closest('.tile').querySelector('.tb'); const clone = tb.cloneNode(true); tb.replaceWith(clone); wireSelect(clone);
  }));
  document.querySelectorAll('.lab .tb').forEach(wireSelect);
  function wireSelect(root) { root.querySelectorAll('.lab-card').forEach((c) => c.addEventListener('click', () => c.classList.toggle('is-sel'))); }
}
