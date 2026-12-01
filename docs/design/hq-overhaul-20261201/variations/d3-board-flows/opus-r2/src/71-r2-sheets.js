/* ===== opus-r2: forced-colours sheet, narrow board, states, motion spec ===== */
function fcell(title, inner, cls = '') { return `<div class="fcell ${cls}"><span class="ft">${title}</span>${inner}</div>`; }
function scrForced(theme) {
  const mini = (o) => c2({ w: 96, h: 60, ...o });
  const states = [
    mini({ x: 16, y: 44, cap: 'lk-cart', title: 'Rest', meta: 'v3' }),
    mini({ x: 124, y: 44, cap: 'lk-payment', title: 'Selected', meta: 'v2', sel: true }),
    mini({ x: 232, y: 44, cap: 'lk-confirm', title: 'Focus', meta: 'v1', focus: true }),
    mini({ x: 16, y: 172, cap: 'lk-gift', title: 'Locked', meta: 'v2', lock: true, cls: 'locked' }),
    mini({ x: 124, y: 172, title: 'Hidden', meta: 'v1', cls: 'hidden-i' }),
    mini({ x: 232, y: 172, title: 'Missing', meta: 'v4', cls: 'missing', missing: 'Version v4 is not in Project views' }),
  ].join('');
  const states2 = [
    mini({ x: 16, y: 44, cap: 'lk-status', title: 'Link target', meta: 'v1', cls: 'halo' }),
    mini({ x: 124, y: 44, title: 'Out of focus', meta: 'v1', cls: 'out' }),
    mini({ x: 232, y: 44, title: 'Loading', meta: 'fetching', cls: 'loading' }),
    mini({ x: 16, y: 172, cap: 'lk-declined', title: 'In multi', meta: 'v1', sel: 'thin' }),
    mini({ x: 124, y: 172, cap: 'lk-review', title: 'Version differs', meta: 'v3', beads: '<span class="bd diff">Checkout uses v2</span>' }),
    mini({ x: 232, y: 172, cap: 'lk-promo', title: 'Dragging', meta: 'v1', cls: 'dragging' }),
  ].join('');
  const thr = thrSvg(th([[20, 60], [150, 60]]) + th([[20, 100], [150, 100]], 'sel') + th([[20, 140], [150, 140]], 'foc') + th([[200, 60], [240, 60]], 'back', false) + th([[200, 110], [240, 110]], 'exit', false) + th([[200, 160], [240, 160]], 'broken', false)
    + th([[20, 196], [150, 196]]) + th([[20, 202], [150, 202]], 'dim'))
    + tl(85, 46, 'Link') + tl(85, 86, 'Selected', 'sel') + tl(85, 126, 'Focused flow', 'foc') + tl(246, 60, 'Back', 'right', 'back') + tl(246, 110, 'Leaves the flow', 'right') + tl(246, 160, 'No screen', 'right broken', 'alert') + tl(85, 222, 'Two lanes · other flow at 28%');
  const beadsCell = `<div data-css="position:absolute;left:16px;top:44px;display:flex;flex-direction:column;gap:12px">
    <div class="row">${bd(2)}${bd(3)} <span class="muted">neutral beads (D6 default)</span></div><div class="row">${bd(2, 'f')}${bd(3)} <span class="muted">focused flow</span></div>
    <div class="row">${bd('<i>6</i> Checkout', 't')}${bd('<i>5</i> Gift a tin', 't')}</div><div class="row">${bd(1)}${bd(2)}${bd(3)}${bd('+2', 'more')}</div>
    <div class="row"><span class="dotf"></span><span class="dotf"></span> <span class="muted">under 72 × 56: dots only</span></div><div class="row"><span class="start2" data-css="position:static">${I('play')}Start</span><span class="fchip on">${I('flow')}Checkout<span>5 of 5</span></span></div></div>`;
  const selCell = `<div class="marq" data-css="left:16px;top:44px;width:150px;height:90px"></div><span class="muted" data-css="position:absolute;left:16px;top:140px;font-size:11px">Marquee: line only, no fill</span>
    <div class="ubox" data-css="left:190px;top:56px;width:130px;height:120px"><span class="h nw"></span><span class="h ne"></span><span class="h se"></span><span class="h sw"></span></div>
    <div class="ctb" data-css="left:120px;top:190px"><span class="cnt">3</span><span class="tbtn">${I('alignt')}Align</span><span class="tbtn">${I('lock')}</span></div>`;
  const guideCell = `<div class="g2 y" data-css="left:16px;top:80px;width:300px"></div><div class="g2 x" data-css="left:160px;top:40px;height:150px"></div><div class="gap2" data-css="left:90px;top:120px">24</div><div class="gap2" data-css="left:230px;top:120px">24</div>
    <div class="readout" data-css="left:20px;top:170px">x 840 y 1010 · <b>top = Note</b> · <b>gap 24</b></div>`;
  const k = 0.25;
  const regs = REG.map(([x, y, rw, rh], i) => `<span class="dreg" data-css="left:${Math.round(x * k)}px;top:${Math.round(y * k)}px;width:${Math.round(rw * k)}px;height:${Math.round(rh * k)}px"><i>${i + 1}</i></span>`).join('');
  const diffCell = `<div data-css="position:absolute;left:16px;top:40px">${shot2('lk-payment', 320, 200, regs)}</div><div data-css="position:absolute;left:16px;top:246px;display:flex;gap:6px"><span class="role a">A · Baseline</span><span class="role b">B · Candidate</span></div>`;
  const connCell = `${c2({ x: 20, y: 60, w: 110, h: 69, cap: 'lk-confirm', title: 'Source', meta: 'v1', cls: 'hov' })}${c2({ x: 210, y: 60, w: 110, h: 69, cap: 'lk-review', title: 'Target', meta: 'v1', cls: 'halo' })}
    <span class="anc fill" data-css="left:130px;top:94px"></span><span class="anc" data-css="left:75px;top:60px"></span><span class="anc fill" data-css="left:210px;top:94px"></span>
    <span class="hs" data-css="left:44px;top:100px;width:40px;height:10px"><i>A</i></span><svg class="thr" xmlns="http://www.w3.org/2000/svg"><path class="rubber" d="M130 94 L210 94"/></svg>`;
  const chromeCell = `<div data-css="position:absolute;left:16px;top:44px;display:flex;flex-direction:column;gap:10px;align-items:flex-start">
    <div class="seg sm"><span>Player</span><span class="on">Outline</span><span>Board</span></div><div class="segc"><span>Instant</span><span class="on">Push</span><span>Fade</span></div>
    <span class="btn sm dis2">${I('live')}Show in live preview</span><div class="row"><span class="chip warn sq">${I('alert')}1</span><span class="samp">${I('info')}Sample · session only</span></div>
    <div class="spec" data-css="grid-template-columns:90px 90px"><div class="sc no" data-css="height:44px"><span>No busy state</span></div><div class="sc sel" data-css="height:44px"><span class="cmpb primary">Add</span></div></div></div>`;
  return `<div class="fsheet"><div class="fh"><h2>Forced colours</h2><p>Rendered with Chromium's forced-colours emulation (DevTools protocol: Emulation.setEmulatedMedia, forced-colors: active), not hand-picked colours. Captures and producer renders keep their pixels through forced-color-adjust: none.</p></div>
    ${fcell('Node states', states)}${fcell('More node states', states2)}${fcell('Threads and stubs', thr)}${fcell('Beads, start, flow chip', beadsCell)}
    ${fcell('Marquee, union box, count', selCell)}${fcell('Guides, gap badges, readout', guideCell)}${fcell('Difference regions over a capture', diffCell)}${fcell('Connect: anchors, hotspot, halo', connCell)}
    ${fcell('Selected segments, disabled reason, hatched cell', chromeCell, 'wide')}${fcell('Legend', `<div class="legend2" data-css="position:absolute;left:16px;top:44px;right:16px;flex-direction:column;align-items:flex-start;gap:8px"><span><i class="sw"></i>Link</span><span><i class="sw back"></i>Back · dotted</span><span><i class="sw exit"></i>Leaves the flow · dashed</span><span><i class="sw broken"></i>No screen · dashed, Mark</span><span>Selection, focus, halo: Highlight</span><span>Guides and gap badges: Mark / MarkText</span></div>`, 'wide')}</div>`;
}

function boardHeadNarrow() {
  return `<span class="ibtn" title="Undo  Ctrl Z">${I('undo')}</span><span class="ibtn dis" title="Redo">${I('redo')}</span><span class="vsep"></span>
    <span class="btn sm" title="Tools">${I('select')}${I('chevd', 'sm')}</span><span class="btn sm">${I('plus')}Add</span><span class="ibtn" title="Play  P">${I('play')}</span>
    <span class="ibtn" title="Sample · session only">${I('info')}</span><span class="btn sm">${I('flow')}Flows 2${I('chevd', 'sm')}</span><span class="grow"></span><span class="ibtn" title="Saved">${I('check')}</span><span class="ibtn" title="More: Shortcuts ?, Minimap Shift M">${I('more')}</span>`;
}
function scrBoardNarrow(theme) {
  const over = `<div class="ctb" data-css="left:${cx('conf') - 150}px;top:${P.conf[1] - 66}px"><span class="tbtn" title="Play from here">${I('play')}</span><span class="tbtn" title="Compare">${I('compare')}</span><span class="tbtn" title="Lock">${I('lock')}</span><span class="tbtn" title="Request review">${I('flag')}</span><span class="tbtn" title="More">${I('more')}</span></div>`;
  const b = sampleBoard({ st: { confSel: true }, over, noZoom: true });
  const zoomN = `<div class="float zoomc"><span class="ibtn">${I('zoomout')}</span><span class="zval">62%${I('chevd')}</span><span class="ibtn">${I('zoomin')}</span></div>`;
  return shell2({ theme, crumb: ['Design', 'Canvas'], head: boardHeadNarrow(), work: b.replace('<div class="lay">', '<div class="lay" data-css="transform:translate(-120px,-20px)">').replace(/<\/div>$/, `${zoomN}<div class="tst2" data-css="left:12px;bottom:12px">${I('sider')}Inspector<span class="kbd">Ctrl Shift \\</span></div></div>`) });
}

function scrStates2(theme) {
  const tile = (t, body) => `<div class="tile" data-css="display:flex;flex-direction:column;min-height:0"><div class="tt">${t}</div><div data-css="position:relative;flex:1;padding:14px;display:flex;flex-direction:column;gap:8px;font-size:12.5px;line-height:18px">${body}</div></div>`;
  const emptyBoard = `<div data-css="position:relative;height:120px;border-radius:10px;background:var(--hqd-board)">${thrSvg(th([[86, 60], [146, 60]]) + th([[226, 60], [286, 60]]))}
    ${[1, 2, 3].map((n, i) => `<div data-css="position:absolute;left:${16 + i * 140}px;top:30px;width:70px;height:60px;border:1px dashed var(--hq-border-strong);border-radius:6px;display:grid;place-items:center">${bd(n)}</div>`).join('')}</div>
    <b>Nothing on this board yet.</b><span class="muted">Add versions, references or components. Screens that belong to a flow connect themselves.</span>
    <div class="row"><span class="btn sm primary">${I('plus')}Add…</span><span class="btn sm dis2">${I('upload')}Import</span></div><div class="why">${I('info')}Import is unavailable in this build: file selection needs the desktop shell.</div>`;
  const loading = `<div data-css="position:relative;height:150px;border-radius:10px;background:var(--hqd-board)">${[0, 1, 2].map((i) => `<div class="c2 loading" data-css="left:${16 + i * 140}px;top:24px;width:96px"><div class="w2" data-css="height:60px"></div><div class="cb"><b>Fetching…</b><span>v${i + 1}</span></div></div>`).join('')}</div>
    <span class="chip info sq">Arrangement ready · fetching 9 of 14 captures</span><span class="muted">Pan, select and move work now. Each capture appears when decoded, with no fade.</span>`;
  const err = `<div class="notice bad">${I('alert')}<div><b>The board could not be saved.</b> Your last 3 edits are kept in this window.</div></div><div class="row"><span class="btn sm">${I('refresh')}Retry</span></div><div class="why">${I('info')}Closing HQ discards them. A missing version keeps its frame, layer and flow step.</div>
    <div class="notice bad">${I('alert')}<div><b>Undo refused.</b> Checkout changed since this link was made. Nothing was undone.</div></div><div class="row"><span class="btn sm">${I('flow')}Open in Flows</span></div>`;
  const flows = `<div class="notice bad">${I('alert')}<div><b>This flow can't start.</b> Its start screen is missing.</div></div><div class="row"><span class="btn sm primary">Choose start</span></div><div class="why">${I('info')}Play needs a start screen. Nothing else was changed.</div>
    <div class="notice warn">${I('alert')}<div>Cart is no longer in this flow. 1 link points at it.</div></div><div class="row"><span class="btn sm">Choose target</span></div>`;
  const cmp = `<div class="row"><div data-css="flex:1;height:70px;border:1px dashed var(--hq-border-strong);border-radius:8px;display:grid;place-items:center"><span class="role a">A</span></div><div data-css="flex:1;height:70px;border:1px dashed var(--hq-border-strong);border-radius:8px;display:grid;place-items:center"><span class="role b">B</span></div></div>
    <b>Pick two versions to compare.</b><div class="row"><span class="btn sm primary">Choose versions</span><span class="btn sm">Last two versions of Payment</span></div>
    <div class="notice warn">${I('alert')}<div><b>A has no stored image.</b> Pick another. HQ never resizes or substitutes a capture.</div></div>`;
  const misc = `<div class="row"><span class="btn sm dis2">${I('record')}Capture in live preview</span></div><div class="why">${I('info')}No live preview is available in the sample workspace.</div>
    <div class="row"><span class="btn sm dis2">${I('upload')}Import references</span></div><div class="why">${I('info')}File selection is unavailable in this build.</div>
    <div class="notice">${I('info')}<div><b>Sample only.</b> Nothing was saved or sent.</div></div><div class="row"><span class="btn sm">Discard sample changes</span><span class="btn sm">Start with an empty board</span></div>`;
  return `<div data-css="position:absolute;inset:0;padding:18px 22px;display:grid;grid-template-columns:repeat(3,1fr);grid-template-rows:auto 1fr 1fr;gap:12px;background:var(--hq-canvas)">
    <div data-css="grid-column:1/-1;display:flex;gap:12px;align-items:baseline"><h2 data-css="margin:0;font:600 18px/24px var(--hq-font-family-sans)">States</h2><span class="muted">Each names the next step and what did or did not change. Unavailable actions stay visible, disabled, with the reason.</span></div>
    ${tile('Board · empty', emptyBoard)}${tile('Board · loading', loading)}${tile('Board · error and refused undo', err)}${tile('Flows · error', flows)}${tile('Compare · empty and error', cmp)}${tile('Unavailable in the sample workspace', misc)}</div>`;
}

const MOTION_ROWS = [
  ['Hover item or control', 'edge colour, control fill', '--hq-duration-fast', 'standard', '—', 'instant'],
  ['Press a control', 'scale 0.97 (chrome only)', '--hq-duration-instant', 'standard', '—', 'none'],
  ['Select', 'ring scale 1.02 → 1', '--hq-duration-fast', '--hq-ease-spring', '—', 'appear'],
  ['Contextual toolbar in / out', 'opacity + translateY 4px + scale 0.96', 'base in / fast out', 'spring / exit', '4px', 'appear'],
  ['Drag lift', 'wrapper translateY(−2px); shadow layer cross-fade', '--hq-duration-fast', 'standard', '2px', 'shadow cut, no lift'],
  ['Drop settle / drag cancel', 'wrapper transform to snapped / origin', '--hq-duration-base', 'spring / standard', '≤ 6px', 'jump'],
  ['New item lands', 'wrapper translateY 8px → 0, no opacity; 28ms stagger, cap 8', '--hq-duration-slow', '--hq-ease-enter', '8px', 'cut; ring flash stays'],
  ['Fit, zoom-to, minimap jump', 'camera transform', '--hq-duration-slower', 'camera ease', 'to target', 'jump'],
  ['Thread draw-on (connect)', 'stroke-dashoffset', '--hq-duration-slow', 'standard', 'path length', 'drawn whole'],
  ['Focus a flow', 'other threads stroke-opacity → 0.28; cards cut to outlines', '--hq-duration-base', 'standard', '—', 'instant'],
  ['Player push / pop', 'stage wrapper translateX ±16px, no opacity', '--hq-duration-slow', 'enter', '16px', 'cut'],
  ['Player fade / instant', 'cut + “Fade · 240 ms” chip for 1.2 s', '—', '—', '—', 'cut'],
  ['Blink (hold Space, B)', 'swap which capture is shown', '0', 'steps', '—', 'same'],
  ['Difference outlines', 'outline layer opacity, 28ms stagger', '--hq-duration-base', 'standard', '—', 'instant'],
  ['Rail pin snap', 'transform to tick', '--hq-duration-base', 'spring', '≤ tick pitch', 'cut'],
  ['Flows / Compare view switch', 'segmented thumb slides; body cuts', '--hq-duration-base', 'standard', 'thumb', 'thumb jumps'],
];
function scrMotion2(theme) {
  return `<div data-css="position:absolute;inset:0;padding:18px 22px;overflow:hidden;background:var(--hq-canvas);display:flex;flex-direction:column;gap:12px">
    <div data-css="display:flex;gap:12px;align-items:baseline"><h2 data-css="margin:0;font:600 18px/24px var(--hq-font-family-sans)">Motion</h2><span class="muted">Existing --hq-duration-* and --hq-ease-* only. Nothing on a capture moves, fades or scales; wrappers translate. Reduced motion collapses every duration to 0.</span></div>
    <table class="mtab"><thead><tr><th>Trigger</th><th>Element and property</th><th>Duration</th><th>Easing</th><th>Distance</th><th>Reduced motion</th></tr></thead><tbody>${MOTION_ROWS.map((r) => `<tr>${r.map((c, i) => `<td class="${i === 2 || i === 3 ? 'mono' : ''}">${c}</td>`).join('')}</tr>`).join('')}</tbody></table>
    <div class="why">${I('alert')}Never: animated box-shadow, filter or backdrop-filter; View Transitions that cross-fade captures; any loop at rest. The player's old capture fade is replaced by translate-only steps (D4 default).</div></div>`;
}
/* References graph: round 1 graph plus the project node with dashed pin edges and the five-label availability legend. */
function scrReferenceGraph2(theme) {
  const extra = `<div class="pnode" data-css="position:absolute;left:440px;top:300px"><span class="kind">${I('folder')}</span><div><b>Autumn launch</b><span>This project · 2 pins</span></div></div>
    <svg class="thr" xmlns="http://www.w3.org/2000/svg" data-css="position:absolute;left:0;top:0;width:100%;height:100%;overflow:visible;z-index:1;pointer-events:none"><path class="pinedge" d="M500 300 C 500 160, 420 60, 386 52"/><path class="pinedge" d="M560 346 C 600 380, 640 380, 652 398"/></svg>
    <div class="avlegend"><b>Capture availability</b><span><i class="av ok">${I('check')}</i>Present</span><span><i class="av">${I('image')}</i>No image</span><span><i class="av warn">${I('alert')}</i>File missing</span><span><i class="av">${I('globe')}</i>Source unavailable</span><span><i class="av bad">${I('xc')}</i>Gone at source</span></div>`;
  return scrReferenceGraph(theme).replace(/(<div class="wbody">)/, `$1${extra}`);
}
