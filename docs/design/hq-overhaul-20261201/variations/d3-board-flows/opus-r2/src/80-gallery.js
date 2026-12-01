/* Drafting Table r2: gallery-only content (concept, live motion lab, token notes) */
const CONCEPT_HTML = `<div class="dt-hero"><div>
  <h2>Drafting Table, round 2</h2>
  <p>The board stays a calm drafting table inside Design chrome: the sidebar folds away on Canvas, one inspector answers for whatever is selected, captions sit in screen space under each capture, and nothing ever tints, fades or blends a capture. Round 2 replaces round 1's board-only connector with <b>flows drawn as derived threads</b>: every line on the board is a link that already exists in a saved flow, and dragging from one screen to another <b>writes a hotspot into that flow</b> (addScreen when needed, then addHotspot), with a popover, a toast and one Undo across both stores. The same flow reads as threads on the board, Outline, Storyboard and a Player whose live preview stays disabled, with its reason, until a matching preview is open. Compare shows one capture at full strength with a version rail, hold-Space peek and numbered regions, and steps along a flow under a pairing rule written on screen. Every unavailable action stays visible, disabled, and says why.</p>
  <ul>
    <li>No board-only links: threads are derived by exact version; nothing new is stored on the board.</li>
    <li>Connect = a validated flow write, with the “which flow?” question, the Whole screen area and Draw area.</li>
    <li>Screen-space captions, the 72 × 56 no-text rule, and a real label placement pass (rendered live at 25%, 42%, 100%).</li>
    <li>CSP-clean: no style attributes, no inline style or script; geometry goes through CSSOM.</li>
    <li>Forced colours rendered with Chromium's emulation, not imagined.</li>
    <li>Three owner decisions drawn both ways: D3, D1, D7.</li>
  </ul></div>
  <div class="tile" data-css="align-self:start"><div class="tt">How to read this page<span class="meta">opus-r2</span></div><div data-css="padding:12px 14px;font-size:12.5px;line-height:19px;color:var(--hq-text-muted)">
    <p data-css="margin:0 0 8px">Wide screens are drawn at 1440 × 900 and narrow ones at 760 × 560, on HQ's real <code>--hq-*</code> tokens plus the D1 names and Design-local <code>--hqd-*</code> roles. <b>Side by side</b> shows light and dark together.</p>
    <p data-css="margin:0 0 8px">All data is fictional (Larkspur Tea Co., Fernwood, Atlas Weekend Market). Captures are drawn shapes inside <code>data-hq-content</code> wells.</p>
    <p data-css="margin:0">The motion lab loops with existing duration and easing tokens; <b>Reduce motion</b> shows end states.</p></div></div></div>`;
function MOTION_LAB_HTML() {
  const w = (cap, x, y, cls = '', ww = 120, hh = 75) => `<div class="lab2-card ${cls}" data-css="left:${x}px;top:${y}px;width:${ww}px"><div class="w2" data-hq-content="captured" data-css="height:${hh}px">${CAP[cap]()}</div><div class="cl">${cap.replace('lk-', '')}</div></div>`;
  const t = (name, meta, body) => `<div class="tile"><div class="tt">${name}<span class="meta">${meta}</span><span class="btn xs replay" data-replay>${I('refresh', 'sm')}Replay</span></div><div class="tb">${body}</div></div>`;
  return `<section class="dt-sec" id="motion-lab"><h3>Motion lab</h3><p>Loops for review only; in the product nothing loops at rest. Wrappers translate; captures never fade, scale or blend.</p><div class="lab">
    ${t('Select, then toolbar', 'fast ring · base spring toolbar', `${w('lk-payment', 150, 70)}<span class="lab2-ring m2-sel" data-css="left:146px;top:66px;width:128px;height:107px"></span><div class="ctb m2-ctb" data-css="left:120px;top:22px"><span class="tbtn">${I('play')}Play from here</span><span class="tbtn">${I('more')}</span></div>`)}
    ${t('Drag: lift, readout, drop settle', 'fast lift · base spring', `${w('fw-home', 40, 60, 'm2-ghost')}${w('fw-home', 40, 60, 'm2-drag')}<div class="g2 y m2-guide" data-css="left:20px;top:60px;width:380px"></div><div class="readout m2-read" data-css="left:200px;top:150px">top = Atlas · gap 24</div>${w('at-market', 300, 60)}`)}
    ${t('Connect writes to the flow', 'band follows input · slow draw-on · base pop', `${w('lk-confirm', 30, 60)}${w('lk-review', 300, 60)}<svg class="thr" xmlns="http://www.w3.org/2000/svg"><g class="sel"><path class="ln m2-draw" d="M150 97 L295 97"/></g></svg><span class="tl sel m2-pop" data-css="left:222px;top:80px">To Rate your order</span><div class="tst2 m2-toast" data-css="left:70px;top:170px">${I('check', 'ok')}Saved to Checkout<span class="btn xs">Undo</span></div>`)}
    ${t('New items land (no fade)', 'slow · enter · 28ms stagger', `${[0, 1, 2].map((i) => w(['lk-cart', 'lk-payment', 'lk-confirm'][i], 30 + i * 130, 70, `m2-land m2-d${i}`)).join('')}`)}
    ${t('Player step: push (translate only)', 'slow · enter · 16px', `<div class="m2-stage">${w('lk-payment', 120, 40, 'm2-push', 200, 125)}</div><span class="chip sq" data-css="position:absolute;left:12px;top:12px">no opacity on the capture wrapper</span>`)}
    ${t('Hold Space to peek', 'instant swap · steps', `<div class="m2-peek"><div class="a"><div class="cw2" data-hq-content="captured">${CAP["lk-declined"]()}</div></div><div class="b"><div class="cw2" data-hq-content="captured">${CAP["lk-payment"]()}</div></div></div><span class="kbd m2-key" data-css="position:absolute;left:12px;top:12px">Space</span>`)}
  </div></section>`;
}
function TOKENS_HTML() {
  const rows = [['--hqd-thread', 'color-mix(text 62%)', 'Thread stroke; ≥ 3:1 on the board in every palette'], ['--hqd-thread-casing', '= board', '6px casing under threads at crossings'], ['--hqd-canvas-guide', 'light-dark(#D3267F, #FF6FB5)', 'The one fixed hue: measure guides and difference regions'], ['--hqd-canvas-guide-fg', 'light-dark(#FFF, #2A0716)', 'Text on gap badges and region numbers'], ['--hqd-ring', '= accent-strong', 'Selection ring, handles, halo'], ['--hqd-hatch', 'color-mix(text 9%)', 'Hatched missing states'], ['--hqd-thread-dim', '0.28', 'Stroke opacity of other flows during focus (chrome only)']];
  return `<section class="dt-sec" id="tokens"><h3>Tokens</h3><p>No new <code>--hq-*</code> tokens. D1 names (<code>--hq-elev-1…4</code>, <code>--hq-float-ring</code>, <code>--hq-border-subtle</code>, <code>--hq-selected-*</code>, <code>--hq-tooltip-*</code>, <code>--hq-*-on-soft</code>, <code>--hq-*-edge</code>, <code>--hq-size-focus-*</code>) are used as the D1 build spec defines them. Design-local roles:</p>
    <table class="mtab"><thead><tr><th>Token</th><th>Value</th><th>Use</th></tr></thead><tbody>${rows.map((r) => `<tr><td class="mono">${r[0]}</td><td class="mono">${r[1]}</td><td>${r[2]}</td></tr>`).join('')}</tbody></table></section>`;
}
function wireLab() {
  document.querySelectorAll('[data-replay]').forEach((b) => b.addEventListener('click', () => {
    const tb = b.closest('.tile').querySelector('.tb'); const clone = tb.cloneNode(true); tb.replaceWith(clone);
  }));
}
