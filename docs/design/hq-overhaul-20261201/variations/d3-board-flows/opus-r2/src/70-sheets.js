/* Drafting Table: state sheets, component sheets and the motion sheet */
const tile = (title, meta, body, style = '', tbStyle = '') => `<div class="tile" data-css="${style}"><div class="tt">${title}${meta ? `<span class="meta">${meta}</span>` : ''}</div><div class="tb" data-css="${tbStyle}">${body}</div></div>`;
const sheet = (title, sub, grid, gridStyle) => `<div class="sheet"><h2>${title}<small>${sub}</small></h2><div class="sgrid" data-css="${gridStyle}">${grid}</div></div>`;
const stTag = (k) => `<span class="chip sq ${{ Empty: 'line', Loading: 'info', Error: 'bad', Partial: 'warn' }[k]}" data-css="height:18px">${k}</span>`;
const sk = (x, y, w, h, r = 6, ex = '') => `<div class="skel" data-css="position:absolute;${px({ left: x, top: y, width: w, height: h })};border-radius:${r}px;${ex}"></div>`;
const skCard = (x, y, w = 120) => `<div class="card" data-css="${px({ left: x, top: y, width: w, height: Math.round(w / 1.6) + 33 })}"><div class="skel" data-css="flex:1;border-radius:6px 6px 0 0"></div><div class="cc"><div class="skel" data-css="height:9px;width:62%;margin:3px 0 4px"></div><div class="skel" data-css="height:7px;width:40%"></div></div></div>`;
const missingCard = (x, y, w, title, why, btn = 'Relink') => `<div class="card missing" data-css="${px({ left: x, top: y, width: w, height: Math.round(w / 1.6) + 33 })}"><div class="cap"><div class="col" data-css="gap:3px;align-items:center">${I('image')}<span data-css="font-size:11px;line-height:13px">Capture unavailable</span><span class="btn xs" data-css="height:20px">${btn}</span></div></div><div class="cc"><b>${title}</b><span>${why}</span></div></div>`;
const stateBlock = (icon, h, p, acts = '', extra = '', art = '') => `<div class="state" data-css="position:absolute;inset:0">${art || `<div class="art">${I(icon)}</div>`}<h3>${h}</h3><p>${p}</p>${acts ? `<div class="acts">${acts}</div>` : ''}${extra}</div>`;
const miniFlowArt = () => `<svg viewBox="0 0 168 56" width="168" height="56" class="links" data-css="position:static;width:168px;height:56px;overflow:visible">
  <rect x="1" y="12" width="40" height="32" rx="5" fill="var(--hq-surface-raised)" stroke="var(--hq-border-strong)"/><rect x="64" y="12" width="40" height="32" rx="5" fill="var(--hq-surface-raised)" stroke="var(--hq-border-strong)"/><rect x="127" y="12" width="40" height="32" rx="5" fill="var(--hq-surface-raised)" stroke="var(--hq-border-strong)" stroke-dasharray="4 3"/>
  ${conn([[41, 28], [64, 28]])}${conn([[104, 28], [127, 28]], { g: 'g-back' })}</svg>`;

/* ---------------------------------------------------------------- States A: canvas and flows */
function scrStatesA(theme) {
  const canvasEmpty = `<div class="board">${stateBlock('grid', 'Start this board', 'Drop screenshots anywhere, place saved screens or bring in a flow. Nothing is captured or changed until you choose.',
    `<span class="btn sm primary">${I('plus')}Add screens</span><span class="btn sm">${I('flow')}Place a flow</span><span class="btn sm ghost">${I('upload')}Import</span>`,
    `<div class="row meta" data-css="gap:12px;margin-top:2px"><span><span class="kbd">N</span> note</span><span><span class="kbd">F</span> artboard</span><span><span class="kbd">?</span> all shortcuts</span></div>`)}</div>`;
  const canvasLoading = `<div class="board"><div class="world">
      ${artboard(16, 40, 420, 140, 'Checkout flow', { icon: 'flow' })}
      ${screenCard({ x: 32, y: 60, w: 120, cap: 'lk-cart', title: 'Cart', meta: 'v3' })}${skCard(166, 60)}${skCard(300, 60)}
      ${artboard(16, 216, 292, 134, 'Home explorations')}
      ${screenCard({ x: 32, y: 234, w: 120, cap: 'lk-home-v1', title: 'Hero first pass', meta: 'v1' })}
      <div class="note" data-css="left:170px;top:234px;width:120px;height:100px"><div class="skel" data-css="height:8px;width:90%"></div><div class="skel" data-css="height:8px;width:70%"></div><div class="skel" data-css="height:8px;width:80%"></div></div>
      ${skCard(326, 216, 112)}</div>
    <div class="float" data-css="right:12px;top:10px;height:30px;padding:0 12px;gap:8px;font-size:12px;white-space:nowrap"><span class="spinner"></span>Captures 9 of 14</div></div>`;
  const canvasError = `<div class="board"><div class="world">
      ${screenCard({ x: 24, y: 104, w: 120, cap: 'lk-cart', title: 'Cart', meta: 'v3' })}${missingCard(160, 104, 120, 'Signup · Welcome', 'v2 · file moved or deleted')}
      ${screenCard({ x: 296, y: 104, w: 120, cap: 'lk-payment', title: 'Payment', meta: 'v2' })}${[24, 296].map((x) => `<span class="chip warn" data-css="position:absolute;left:${x}px;top:78px;height:18px">${I('clock', 'sm')}Not saved</span>`).join('')}</div>
    <div class="notice bad" data-css="position:absolute;left:12px;right:12px;top:12px;z-index:10;align-items:center">${I('alert')}<span class="grow"><b>2 moves not saved yet.</b> Kept on this device and retried every 30 s.</span><span class="btn xs">Retry now</span></div>
    <div class="hintbar" data-css="right:12px">${I('info', 'sm')}Nothing is lost if you close the tab: unsent moves are listed under Saved.</div></div>`;
  const flowEmpty = stateBlock('flow', 'No flows in Autumn launch', 'A flow strings saved screens together with hotspots, so a path can be played, shared and compared later.',
    `<span class="btn sm primary">${I('plus')}New flow</span><span class="btn sm">${I('artboard')}From a canvas artboard</span>`, '', `<div data-css="margin-bottom:4px">${miniFlowArt()}</div>`);
  const flowLoading = `<div class="board"><div class="world">
      ${linksSvg(`<g class="g-muted">${conn([[140, 104], [164, 104]])}${conn([[288, 104], [312, 104]])}${conn([[226, 168], [226, 214]])}</g>`)}
      ${[[16, 50], [164, 50], [312, 50]].map(([x, y]) => `<div class="fnode" data-css="left:${x}px;top:${y}px;width:124px;height:118px"><div class="skel" data-css="height:84px;border-radius:0"></div><div class="nl"><div class="skel" data-css="height:8px;width:60%;margin:3px 0"></div></div></div>`).join('')}
      <div class="fnode" data-css="left:164px;top:214px;width:124px;height:118px"><div class="skel" data-css="height:84px;border-radius:0"></div><div class="nl"><div class="skel" data-css="height:8px;width:50%;margin:3px 0"></div></div></div></div>
    <div class="float" data-css="left:12px;bottom:12px;height:30px;padding:0 12px;gap:8px;font-size:12px;white-space:nowrap"><span class="spinner"></span>Laying out 6 screens</div></div>`;
  const flowError = `<div class="board"><div class="world">
      <span class="start-pill" data-css="left:16px;top:84px;border-color:var(--hq-danger);color:var(--hq-danger)">${I('play')}Start</span>
      <div class="fnode unreach" data-css="left:16px;top:110px;width:140px;height:124px;display:grid;place-items:center;text-align:center"><div class="col" data-css="gap:3px;align-items:center;color:var(--hq-text-muted);font-size:11px;line-height:14px;padding:0 12px">${I('unlink')}<b data-css="color:var(--hq-text)">Cart</b>Removed from the flow on 28 Nov</div></div>
      ${linksSvg(conn([[156, 172], [200, 172]], { g: 'g-broken' }))}
      ${fnode('pay', 200, 110)}
      <span class="stub" data-css="left:350px;top:172px">${I('arrowr')}Confirmation</span></div>
    <div class="notice bad" data-css="position:absolute;left:12px;right:12px;top:12px;z-index:10;align-items:center">${I('alert')}<span class="grow"><b>This flow can’t start.</b> Its start screen is missing.</span><span class="btn xs">Choose start</span></div>
    <div class="row" data-css="position:absolute;left:24px;bottom:16px;gap:8px"><span class="btn sm dis">${I('play')}Play</span><span class="meta">Play needs a start screen. Nothing else was changed.</span></div></div>`;
  const grid = tile(`${stTag('Empty')}Canvas`, 'First run, or after removing everything', canvasEmpty)
    + tile(`${stTag('Loading')}Canvas`, 'Layout first, captures stream in; pan and select work now', canvasLoading)
    + tile(`${stTag('Error')}Canvas`, 'Save failed and a capture went missing', canvasError)
    + tile(`${stTag('Empty')}Flows`, 'Project with no flows', flowEmpty)
    + tile(`${stTag('Loading')}Flows`, 'Map skeleton keeps its shape', flowLoading)
    + tile(`${stTag('Error')}Flows`, 'Broken start, honest about scope', flowError);
  return sheet('States · Canvas and Flows', 'Every state names the next step and says what was, or was not, changed.', grid, 'grid-template-columns:repeat(3,minmax(0,1fr));grid-template-rows:1fr 1fr');
}

/* ---------------------------------------------------------------- States B: compare, components, references, graph */
function scrStatesB(theme) {
  const slot = (role, x, w) => `<div data-css="position:absolute;left:${x}px;top:14px;width:${w}px;bottom:58px;border:1.5px dashed var(--hq-border-control);border-radius:10px;display:grid;place-items:center;text-align:center;color:var(--hq-text-muted);font-size:11.5px"><div class="col" data-css="gap:4px;align-items:center">${I('plus')}<b data-css="color:var(--hq-text)">${role}</b>Drop or pick</div></div>`;
  const cmpEmpty = `${slot('Baseline', 14, 146)}${slot('Candidate', 172, 146)}<div class="row" data-css="position:absolute;left:14px;right:14px;bottom:14px;justify-content:center"><span class="btn sm primary">Pick from canvas</span><span class="btn sm">Versions</span></div>`;
  const panel = (x, w, inner, role, rc) => `<div data-css="position:absolute;left:${x}px;top:12px;width:${w}px;bottom:12px;border-radius:8px;overflow:hidden;background:var(--hq-surface-raised);box-shadow:var(--hq-shadow-card);display:flex;flex-direction:column"><div class="phead" data-css="height:26px;padding:0 6px"><span class="role ${rc}">${role}</span></div><div data-css="flex:1;position:relative">${inner}</div></div>`;
  const cmpLoading = panel(12, 150, wellBox('np-plan', 'position:absolute;inset:0'), 'Baseline', 'base')
    + panel(172, 150, `<div class="skel" data-css="position:absolute;inset:0;border-radius:0"></div><div class="col" data-css="position:absolute;inset:0;align-items:center;justify-content:center;gap:6px;font-size:11px;color:var(--hq-text-muted);text-align:center;padding:8px"><span class="spinner"></span>Capturing 390 × 844<br>from live preview</div>`, 'Candidate', 'cand');
  const cmpError = panel(12, 150, wellBox('np-plan', 'position:absolute;inset:0'), 'Baseline', 'base')
    + panel(172, 150, `<div class="col" data-css="position:absolute;inset:0;align-items:center;justify-content:center;gap:5px;font-size:11px;color:var(--hq-text-muted);text-align:center;padding:10px">${I('xc', 'lg')}<b data-css="color:var(--hq-text);font-size:12px">Live preview didn’t respond</b>Baseline unchanged<span class="btn xs" data-css="margin-top:4px">Retry</span><span class="btn xs ghost">Use 12 Nov capture</span></div>`, 'Candidate', 'cand');
  const compEmpty = stateBlock('component', 'No components yet', 'Import a source file: markup plus a PropSpec. Renders run sandboxed, with no network.', `<span class="btn sm primary">${I('upload')}Import source</span>`);
  const skc = (x, y) => `<div class="ccard" data-css="position:absolute;left:${x}px;top:${y}px;width:146px"><div class="skel" data-css="height:62px;border-radius:0"></div><div class="cl"><div class="skel" data-css="height:8px;width:66%"></div><div class="skel" data-css="height:7px;width:44%"></div></div></div>`;
  const compLoading = `<div class="ccard" data-css="position:absolute;left:14px;top:12px;width:146px">${stage(CMP.button('primary', 'Add to basket', 'sm'), 'checker', 'height:62px')}<div class="cl"><b>Synthetic Button</b><span>4 variants</span></div></div>${skc(174, 12)}${skc(14, 128)}${skc(174, 128)}`;
  const compError = `<div class="ccard" data-css="position:absolute;left:14px;top:12px;right:14px"><div class="cw" data-css="height:96px;background:var(--hq-surface-sunken)"><div class="col" data-css="align-items:center;gap:3px;color:var(--hq-danger);font-size:12px">${I('xc', 'lg')}<b>Could not render</b><span class="mono" data-css="font-size:10.5px;color:var(--hq-text-muted)">line 12 · sheetHeight is not defined</span></div></div><div class="cl"><b>Bottom sheet · r1</b><span><span class="btn xs">View source</span><span class="btn xs ghost">Render again</span></span></div></div><div class="meta" data-css="position:absolute;left:14px;bottom:12px">The other 8 components rendered normally.</div>`;
  const refEmpty = `<div data-css="position:absolute;inset:12px;border:2px dashed var(--hq-border-control);border-radius:12px">${stateBlock('upload', 'Drop screenshots or recordings', 'PNG, JPG, WebP or MP4, up to 25 MB each. You set rights before anything is used.', `<span class="btn sm primary">Choose files</span>`, '', '')}</div>`;
  const irow = (thumb, name, right, bar = null) => `<div class="row" data-css="height:38px;padding:0 4px;border-bottom:1px solid var(--hq-border)">${thumb}<div class="col grow" data-css="gap:3px"><span class="ellip" data-css="font-size:12px">${name}</span>${bar != null ? `<span data-css="height:4px;border-radius:2px;background:var(--hq-control-pressed);position:relative;overflow:hidden"><i data-css="position:absolute;inset:0 ${100 - bar}% 0 0;background:var(--hq-accent)"></i></span>` : ''}</div>${right}</div>`;
  const th = (cap) => cap ? wellBox(cap, 'width:40px;height:28px;border-radius:4px;flex:none') : '<span class="skel" data-css="width:40px;height:28px;border-radius:4px;flex:none"></span>';
  const refLoading = `<div data-css="position:absolute;inset:10px 12px"><div class="row" data-css="margin-bottom:6px"><span class="spinner"></span><b data-css="font-size:12px">Importing 6 of 12</b><span class="grow"></span><span class="meta">Checking for duplicates</span></div>
    ${irow(th('fw-home'), 'fernwood-home.png', `<span class="chip ok" data-css="height:18px">${I('check')}Done</span>`)}${irow(th('np-plan'), 'northpaw-plan.png', '<span class="meta tnum">62%</span>', 62)}${irow(th(''), 'atlas-market.webp', '<span class="meta">Queued</span>')}${irow(th(''), 'walk-reel.mp4', '<span class="meta">Queued</span>')}</div>`;
  const refError = `<div data-css="position:absolute;inset:10px 12px"><div class="row" data-css="margin-bottom:6px;color:var(--hq-danger)">${I('alert')}<b data-css="font-size:12px">3 files weren’t imported</b><span class="grow"></span><span class="meta">9 others were</span></div>
    ${irow(`<span class="ibtn sm" data-css="color:var(--hq-text-subtle)">${I('player')}</span>`, 'promo-reel.mp4 · 32 MB, limit is 25 MB', '')}
    ${irow(`<span class="ibtn sm" data-css="color:var(--hq-text-subtle)">${I('image')}</span>`, 'IMG_2041.heic · format not supported', '')}
    ${irow(th('fw-home'), 'home.png · same image as Fernwood · Home', '<span class="btn xs ghost">Open</span>')}
    <div class="row" data-css="margin-top:10px;gap:6px"><span class="btn xs">Convert and retry</span><span class="btn xs ghost">Done</span></div></div>`;
  const graphEmpty = stateBlock('mapview', 'No subjects yet', 'References you import are grouped here by site, app and flow, so you can see what you have.', `<span class="btn sm primary">${I('upload')}Import screenshots</span><span class="btn sm ghost">Library</span>`);
  const graphLoading = `<div class="board">${linksSvg(`<g class="g-muted">${conn([[64, 70], [150, 44]], { curve: true, head: 'none' })}${conn([[64, 70], [150, 106]], { curve: true, head: 'none' })}${conn([[64, 170], [150, 160]], { curve: true, head: 'none' })}</g>`)}
    ${sk(24, 50, 40, 40, 20)}${sk(150, 24, 80, 44, 8)}${sk(150, 86, 80, 44, 8)}${sk(24, 150, 40, 40, 20)}${sk(150, 140, 80, 44, 8)}
    <div class="float" data-css="right:12px;bottom:12px;height:30px;padding:0 12px;gap:8px;font-size:12px;white-space:nowrap"><span class="spinner"></span>Grouping 24 references</div></div>`;
  const graphErr = `<div class="board"><div class="world">${linksSvg(`<g class="g-muted">${conn([[122, 120], [168, 72]], { curve: true, head: 'none' })}${conn([[122, 120], [168, 154]], { curve: true, head: 'none' })}</g>`)}
      <div class="gnode site" data-css="left:12px;top:101px"><span class="gk">${I('globe')}</span><div class="gt"><b>fernwood</b><span>Site</span></div></div>
      <div class="gnode pg" data-css="left:168px;top:50px;width:110px"><div class="tw" data-css="height:36px">${wellBox('fw-home', 'width:100%;height:100%')}</div><div class="gt"><b>Home</b><span>2 captures</span></div></div>
      <div class="gnode pg unavail" data-css="left:168px;top:132px;width:110px"><div class="tw" data-css="height:36px;display:grid;place-items:center;color:var(--hq-text-muted)">${I('unlink')}</div><div class="gt"><b>Pricing</b><span>Source unavailable</span></div></div></div>
    <div class="notice warn" data-css="position:absolute;left:12px;right:12px;top:10px;z-index:10;align-items:center;padding:5px 8px">${I('alert')}<span class="grow">2 captures unreadable · rest current</span><span class="btn xs">Retry</span></div></div>`;
  const cols = [['Compare', [cmpEmpty, cmpLoading, cmpError]], ['Components', [compEmpty, compLoading, compError]], ['References', [refEmpty, refLoading, refError]], ['Reference graph', [graphEmpty, graphLoading, graphErr]]];
  const kinds = ['Empty', 'Loading', 'Error'];
  const metas = { Compare: ['Nothing chosen', 'One side still capturing', 'Candidate failed, baseline kept'], Components: ['Empty library', 'Sandbox rendering', 'One render failed, others fine'], References: ['Drop target is the page', 'Per-file progress', 'Per-file reasons'], 'Reference graph': ['No subjects', 'Shape first', 'Partial, never blank'] };
  let grid = '';
  kinds.forEach((k, r) => cols.forEach(([name, bodies]) => { grid += tile(`${stTag(r === 2 && name === 'Reference graph' ? 'Partial' : k)}${name}`, metas[name][r], bodies[r]); }));
  return sheet('States · Compare, Components, References, Graph', 'Failures stay local: one broken item never blanks a surface.', grid, 'grid-template-columns:repeat(4,minmax(0,1fr));grid-template-rows:repeat(3,1fr)');
}

/* ---------------------------------------------------------------- Component sheet: board items and tools */
function scrSheetCanvas(theme) {
  const W = 118, H = Math.round(W / 1.6) + 33, X = (i) => 20 + i * 136, Y = 22;
  const lab = (i, t, n) => `<div data-css="position:absolute;left:${X(i)}px;top:${Y + H + 12}px;width:${W}px;text-align:center"><div data-css="font:600 11.5px/15px var(--hq-font-family-sans)">${t}</div><div class="meta" data-css="font-size:10.5px;line-height:13px">${n}</div></div>`;
  const c = (i, o = {}) => screenCard({ x: X(i), y: Y, w: W, cap: o.cap || 'lk-cart', title: o.title || 'Cart', meta: o.meta || 'v3', prov: o.prov === undefined ? '' : o.prov, cls: o.cls || '', lock: o.lock, pins: o.pins || [] });
  const cards = `<div class="board"><div class="world">
    ${c(0)}${lab(0, 'Rest', 'Shadow 1, caption')}
    ${c(1, { cls: 'hov' })}${lab(1, 'Hover', '1.5px ring at 55%')}
    ${c(2)}${selbox(X(2), Y, W, H)}${lab(2, 'Selected', '8 handles, toolbar')}
    ${c(3)}${selbox(X(3), Y, W, H, { cls: 'thin', handles: false })}${lab(3, 'In a selection', 'Thin ring, group box')}
    ${c(4, { lock: true })}${selbox(X(4), Y, W, H, { cls: 'locked', handles: false })}${lab(4, 'Locked', 'Grey ring, no handles')}
    ${missingCard(X(5), Y, W, 'Signup · Welcome', 'v2 · file missing')}${lab(5, 'Missing capture', 'Dashed, relink')}
    ${c(6, { cls: 'dragging' })}${lab(6, 'Dragging', 'Lift 2px, shadow 3')}
    <div class="card ghost-origin" data-css="${px({ left: X(7), top: Y, width: W, height: H })}"></div>${lab(7, 'Drag origin', 'Where it came from')}
    <div class="card hidden-item" data-css="${px({ left: X(8), top: Y, width: W, height: H })}"><div class="cap" data-css="visibility:visible;display:grid;place-items:center;color:var(--hq-text-subtle)"><span data-css="display:grid">${I('eyeoff', 'lg')}</span></div><div class="cc"><b>Signup · Welcome</b><span>Hidden</span></div></div>${lab(8, 'Hidden', 'Outline only; no pixels')}
    <div class="card" data-css="${px({ left: X(9), top: Y, width: W, height: H })};display:grid;place-items:center;background:var(--hq-surface-raised)"><b data-css="font:650 17px/1.1 var(--hq-font-family-sans);text-align:center">Cart<br><span class="meta" data-css="font-size:12px">v3</span></b></div>${lab(9, 'Below 25% zoom', 'Title plate, no capture')}
  </div></div>`;
  const tbRow = (y, name, inner) => `<div class="meta" data-css="position:absolute;left:16px;top:${y + 9}px;width:90px">${name}</div><div class="float ftb no-tail" data-css="left:104px;top:${y}px">${inner}</div>`;
  const toolbars = tbRow(10, 'Screen', `<span class="tbtn">${I('play')}Play from here</span><span class="tbtn">${I('compare')}Compare</span><span class="ibtn">${I('external')}</span><span class="vsep"></span><span class="ibtn">${I('duplicate')}</span><span class="ibtn">${I('lock')}</span><span class="ibtn">${I('comment')}</span><span class="ibtn">${I('more')}</span>`)
    + tbRow(50, 'Multi', `<span class="count">3 selected</span><span class="vsep"></span>${['alignl', 'alignc', 'alignr', 'alignt', 'alignm', 'alignb'].map((i) => `<span class="ibtn">${I(i)}</span>`).join('')}<span class="vsep"></span><span class="ibtn">${I('disth')}</span><span class="ibtn">${I('tidy')}</span><span class="vsep"></span><span class="tbtn">${I('group')}Frame</span>`)
    + tbRow(90, 'Board link', `<span class="tbtn">Elbow${I('chevd', 'sm')}</span><span class="tbtn">Solid${I('chevd', 'sm')}</span><span class="tbtn">${I('arrowr')}End${I('chevd', 'sm')}</span><span class="tbtn">${I('tag')}Label</span><span class="vsep"></span><span class="ibtn">${I('swap')}</span><span class="ibtn">${I('trash')}</span>`)
    + tbRow(130, 'Note', `${['var(--hq-note-sand)', 'var(--hq-note-sage)', 'var(--hq-note-sky)', 'var(--hq-surface-raised)'].map((b, i) => `<span class="ibtn ${i === 0 ? 'on' : ''}"><i data-css="width:14px;height:14px;border-radius:50%;background:${b};box-shadow:inset 0 0 0 1px var(--hq-border-strong)"></i></span>`).join('')}<span class="vsep"></span><span class="tbtn">Aa${I('chevd', 'sm')}</span><span class="ibtn">${I('duplicate')}</span><span class="ibtn">${I('more')}</span>`)
    + tbRow(170, 'Artboard', `<span class="tbtn">${I('flow')}Checkout flow</span><span class="vsep"></span><span class="tbtn">${I('fitsel')}Fit to content</span><span class="ibtn">${I('tidy')}</span><span class="tbtn">${I('play')}Play</span><span class="ibtn">${I('lock')}</span><span class="ibtn">${I('more')}</span>`)
    + tbRow(210, 'Flow link', `<span class="chip acc sq" data-css="margin:0 4px">${I('flow')}From the flow</span><span class="count" data-css="font-weight:500">Pay now · push</span><span class="vsep"></span><span class="tbtn">${I('external')}Edit in Flows</span>`);
  const mi = (icon, t, sc = '', c = '') => `<div class="mi ${c}">${icon === 'chk' ? `<span class="chk">${I('check', 'sm')}</span>` : icon === 'nochk' ? '<span class="chk"></span>' : I(icon)}<span>${t}</span>${sc ? `<span class="sc">${sc}</span>` : ''}</div>`;
  const zoomMenu = `<div class="menu" data-css="left:16px;top:10px;right:16px;min-width:0">${mi('zoomin', 'Zoom in / out', '+  −')}${mi('fit', 'Zoom to fit', 'Shift 1')}${mi('fitsel', 'Zoom to selection', 'Shift 2', 'hov')}${mi('nochk', '100%', 'Shift 0')}<div class="hsep"></div>${mi('chk', 'Minimap', 'M')}${mi('chk', 'Snap to items and grid')}${mi('nochk', 'Show hidden items')}</div>`;
  const ctxMenu = `<div class="menu" data-css="left:16px;top:10px;right:16px;min-width:0">${mi('paste', 'Paste here', 'Ctrl V')}${mi('note', 'Add note here', 'N', 'hov')}${mi('artboard', 'Add artboard here', 'F')}${mi('plus', 'Add screens…')}<div class="hsep"></div>${mi('select', 'Select all', 'Ctrl A')}${mi('fit', 'Zoom to fit', 'Shift 1')}${mi('keyboard', 'Shortcuts', '?')}</div>`;
  const lrow = (depth, icon, name, cls = '', extra = '', acts = true) => `<div class="lyr ${cls}" data-css="padding-left:${6 + depth * 16}px"><span class="tw">${cls.includes('ab') ? I('chevd', 'sm') : ''}</span><span class="k">${I(icon, 'sm')}</span><span class="name">${name}</span>${extra}${acts ? `<span class="acts">${I('eye')}${I('unlock')}</span>` : ''}</div>`;
  const layers = `<div data-css="padding:8px 10px">${lrow(0, 'flow', 'Checkout flow', 'ab', '<span class="chip acc sq" data-css="height:18px;font-size:10px">Flow</span>')}${lrow(1, 'screen', 'Cart · v3')}${lrow(1, 'screen', 'Payment · v2', 'hov')}${lrow(1, 'screen', 'Confirmation · v1', 'on')}
    ${lrow(1, 'screen', 'Signup · Welcome', 'dim', `<span class="badge">${I('eyeoff', 'sm')}</span>`)}${lrow(1, 'note', 'Try a quieter hero', 'drop-line', `<span class="badge">${I('lock', 'sm')}</span>`)}
    <div class="lyr" data-css="padding-left:22px"><span class="tw"></span><span class="k">${I('reference', 'sm')}</span><div class="field focus" data-css="flex:1;height:22px">Fernwood · Home<span data-css="width:1px;height:12px;background:var(--hq-text)"></span></div></div></div>
    <div class="meta" data-css="position:absolute;left:16px;bottom:10px;font-size:10.5px">Rest · hover · selected · hidden · locked + drop line · renaming</div>`;
  const notes = `<div class="board"><div class="world">${note(14, 14, 146, 92, 'Sand is the default note.')}${note(172, 14, 146, 92, 'Sage for decisions.', { tint: 'sage', who: 'AC', when: '1d' })}${note(14, 120, 146, 92, 'Sky for questions.', { tint: 'sky', who: 'LT', when: '5m' })}
    <div class="note plain" data-css="left:172px;top:120px;width:146px;height:92px;box-shadow:0 0 0 2px var(--hq-focus),var(--hq-shadow-card)"><div>Editing in place<span data-css="display:inline-block;width:1px;height:13px;background:var(--hq-text);vertical-align:-2px;margin-left:1px"></span></div><div class="foot">Esc to finish · Markdown off</div></div></div></div>`;
  const abs = `<div class="board"><div class="world">${artboard(16, 34, 300, 64, 'Home explorations')}${artboard(16, 136, 300, 76, 'Checkout flow', { icon: 'flow', cls: 'sel', chips: '<span class="chip acc sq">Flow · 3 screens</span>' })}${selbox(16, 136, 300, 76)}
    <span class="size-badge" data-css="left:166px;top:220px">300 × 76</span><div class="meta" data-css="position:absolute;left:22px;top:52px">Label above the frame; drag the label to move</div></div></div>`;
  const mm = `<div class="board nogrid">${zoomCluster('42%', false).replace('class="float zoomc"', 'class="float zoomc" data-css="right:auto;bottom:auto;left:12px;top:12px"')}<div class="meta" data-css="position:absolute;left:14px;top:50px">Minimap off</div>
    ${minimap([[5, 8, 120, 37, 'ab'], [11, 15, 26, 22], [52, 15, 26, 22, 'sel'], [93, 15, 26, 22], [5, 53, 92, 32, 'ab'], [104, 53, 26, 22], [9, 93, 26, 16], [146, 8, 54, 37, 'ab']], [30, 4, 120, 90])}${zoomCluster('42%')}<div class="meta" data-css="position:absolute;right:230px;bottom:100px;text-align:right">Drag the frame<br>to pan; click<br>to jump</div></div>`;
  const grid = tile('Board cards', 'Same 118px card in every state; captures are never dimmed or filtered', cards, 'grid-column:1 / -1')
    + tile('Floating contextual toolbars', 'One per selection type; flips below when the space above is busy', toolbars, 'grid-column:span 2')
    + tile('Zoom menu', 'From the zoom value', zoomMenu) + tile('Board context menu', 'Right-click on empty board', ctxMenu)
    + tile('Layer rows', '', layers) + tile('Notes', 'Soft status fills, so every palette works', notes) + tile('Artboards', 'Selected frame shows size while resizing', abs) + tile('Minimap and zoom', '208 × 132', mm);
  return sheet('Component sheet · Board items and tools', 'Proposed board primitives on the existing HQ tokens.', grid, 'grid-template-columns:repeat(4,minmax(0,1fr));grid-template-rows:214px 1fr 1fr');
}

/* ---------------------------------------------------------------- Component sheet: connectors */
function scrSheetConnectors(theme) {
  const mc = (x, y, cap, title, cls = '') => screenCard({ x, y, w: 72, cap, title, meta: '', prov: '', cls });
  const anc = (pts, hot = -1) => pts.map(([x, y], i) => `<span class="anchor ${i === hot ? 'hot' : ''}" data-css="left:${x}px;top:${y}px"></span>`).join('');
  const Y0 = 22, M = Y0 + 39;
  const sA = [[46, Y0], [82, M], [46, Y0 + 78], [10, M]], tA = [[174, Y0], [210, M], [174, Y0 + 78], [138, M]];
  const fr = (title, inner) => `<div class="f"><div class="fb" data-css="height:128px"><div class="board" data-css="position:absolute;inset:0"><div class="world">${inner}</div></div></div><span>${title}</span></div>`;
  const drag = `<div class="kf" data-css="padding:12px 14px">
    ${fr('1 · Hover shows four anchors', mc(10, Y0, 'lk-home-v2', 'Hero v2', 'hov') + mc(138, Y0, 'fw-home', 'Fernwood') + anc(sA) + cursor(86, M - 15))}
    ${fr('2 · Drag from an anchor', mc(10, Y0, 'lk-home-v2', 'Hero v2') + mc(138, Y0, 'fw-home', 'Fernwood') + anc(sA, 1) + linksSvg(conn([[82, M], [118, M - 25]], { g: 'g-ghost' })) + cursor(118, M - 27))}
    ${fr('3 · Target lights up; snaps to nearest side', mc(10, Y0, 'lk-home-v2', 'Hero v2') + mc(138, Y0, 'fw-home', 'Fernwood', 'hov') + anc([sA[1]], 0) + anc(tA, 3) + linksSvg(conn([[82, M], [138, M]], { g: 'g-ghost' })) + cursor(146, M + 8))}
    ${fr('4 · Release: link drawn, label field open', mc(10, Y0, 'lk-home-v2', 'Hero v2') + mc(138, Y0, 'fw-home', 'Fernwood') + linksSvg(conn([[82, M], [138, M]], { g: 'g-active' })) + label(110, M, 'Label', 'editing'))}
  </div>`;
  const box = (x, y, w = 54, h = 34) => `<div class="card" data-css="${px({ left: x, top: y, width: w, height: h })};border-radius:6px"></div>`;
  const routing = `<div class="board nogrid"><div class="world">
    ${[['Straight', 10, 0], ['Elbow · default', 58, 18], ['Curved', 110, 18]].map(([n, y, dy]) => `<div class="meta" data-css="position:absolute;left:16px;top:${y + 6}px;width:100px">${n}</div>${box(120, y, 50, 28)}${box(340, y + dy, 50, 28)}`).join('')}
    ${linksSvg(conn([[170, 24], [340, 24]]) + conn([[170, 72], [255, 72], [255, 90], [340, 90]]) + conn([[170, 124], [340, 142]], { curve: true }))}</div></div>`;
  const selC = `<div class="board"><div class="world">${box(24, 92, 70, 46)}${box(250, 30, 70, 46)}
    ${linksSvg(`<path class="hit" d="${orthoPath([[94, 115], [172, 115], [172, 53], [250, 53]])}"/>` + conn([[94, 115], [172, 115], [172, 53], [250, 53]], { g: 'g-active' }) + `<circle class="ep" cx="94" cy="115" r="5"/><circle class="ep" cx="250" cy="53" r="5"/><circle class="mid" cx="172" cy="84" r="4"/>`)}
    ${label(172, 84, 'Inspired by', 'active')}
    <div class="float ftb" data-css="left:172px;top:150px;transform:translateX(-50%)"><span class="tbtn">Elbow${I('chevd', 'sm')}</span><span class="tbtn">${I('arrowr')}End${I('chevd', 'sm')}</span><span class="ibtn">${I('swap')}</span><span class="ibtn">${I('trash')}</span></div>
    <div class="meta" data-css="position:absolute;left:16px;bottom:10px">Ends drag to re-attach; the midpoint drags the elbow.</div></div></div>`;
  const ends = `<div class="board nogrid"><div class="world">${[['None', 'none'], ['Triangle · default', 'tri'], ['Open', 'open'], ['Dot', 'dot'], ['Both ends', 'tri', true]].map(([n, k, both], i) => {
    const y = 24 + i * 38;
    return `<div class="meta" data-css="position:absolute;left:16px;top:${y - 8}px">${n}</div>` + linksSvg(conn([[150, y], [320, y]], { head: k, tail: false }) + (both ? arrowHead([150, y], [160, y], 7) : ''));
  }).join('')}</div></div>`;
  const labels = `<div class="board nogrid"><div class="world">${linksSvg([24, 62, 100, 138, 176, 214].map((y, i) => `<g class="${['', 'g-hover', 'g-active', 'g-active', 'g-path', 'g-broken'][i]}"><path class="cn" d="M150 ${y} H320"/></g>`).join(''))}
    ${[['Rest', ''], ['Hover', ''], ['Selected', 'active'], ['Editing', 'editing'], ['Played path', 'path'], ['Broken', 'broken']].map(([n, c], i) => `<div class="meta" data-css="position:absolute;left:16px;top:${24 + i * 38 - 8}px">${n}</div>${label(235, 24 + i * 38, c === 'broken' ? 'Apply promo' : c === 'editing' ? 'Inspired' : 'Continue', c, c === 'broken' ? 'unlink' : '')}`).join('')}</div></div>`;
  const kinds = [
    ['Link', 'Hotspot to a screen; solid', conn([[20, 70], [150, 70]]), label(85, 70, 'Continue')],
    ['Back', 'Returns to history; dashed', conn([[20, 70], [150, 70]], { g: 'g-back' }), label(85, 70, 'Back', '', 'back')],
    ['Exit', 'Leaves the flow; dotted to a stub', conn([[20, 70], [96, 70]], { g: 'g-exit', head: 'none' }), `<span class="stub" data-css="left:96px;top:70px">${I('external')}Exits</span>`],
    ['Broken', 'Target screen missing; danger', conn([[20, 70], [90, 70]], { g: 'g-broken', head: 'none' }), `<span class="stub broken" data-css="left:90px;top:70px">${I('unlink')}No screen</span>`],
    ['Played path', 'Last play; accent, numbered', conn([[20, 70], [150, 70]], { g: 'g-path' }) + `<circle class="stepn" cx="40" cy="70" r="8"/><text class="stepn-t" x="40" y="70">2</text>`, label(100, 70, 'Pay now', 'path')],
  ];
  const flowKinds = `<div data-css="display:grid;grid-template-columns:repeat(5,1fr);height:100%">${kinds.map(([n, d, svg, lab], i) => `<div data-css="position:relative;border-left:${i ? '1px solid var(--hq-border)' : '0'}">${linksSvg(svg)}${lab}
      <div data-css="position:absolute;left:12px;right:12px;bottom:12px"><b data-css="font-size:12.5px">${n}</b><div class="meta">${d}</div></div></div>`).join('')}</div>`;
  const rules = `<div data-css="padding:10px 14px;font-size:11.5px;line-height:16px;display:flex;flex-direction:column;gap:7px">
    <div class="row" data-css="align-items:flex-start">${I('flow')}<span><b>Flow links are projections.</b> Drawn from the flow document, read-only on the board, edited in Flows.</span></div>
    <div class="row" data-css="align-items:flex-start">${I('connector')}<span><b>Board links are notes.</b> Stored with the board (arrangement v2); they never change playback.</span></div>
    <div class="row" data-css="align-items:flex-start">${I('tag')}<span><b>One visual grammar.</b> Same anchors, routing and labels; only board links take colour.</span></div>
    <div class="row" data-css="align-items:flex-start">${I('alert')}<span><b>Breakage is named.</b> Removing a card that flow links use asks first and lists the links that will break.</span></div></div>`;
  const grid = tile('Drag to connect', 'Connector tool C, or drag any anchor with Select; Esc cancels; drop on empty board offers Add note or Add screen there', drag, 'grid-column:span 2')
    + tile('Routing', '10px corners; steps around cards in the same artboard', routing) + tile('Selected board link', 'Endpoints, midpoint, toolbar', selC) + tile('Ends', '', ends) + tile('Label states', '', labels)
    + tile('Flow links: five kinds', 'Shape and word, never colour alone', flowKinds, 'grid-column:span 2') + tile('Board links vs flow links', '', rules);
  return sheet('Component sheet · Connectors', 'Anchors, routing, ends and labels, shared by board links and flow links.', grid, 'grid-template-columns:repeat(3,minmax(0,1fr));grid-template-rows:200px 1fr 214px');
}

/* ---------------------------------------------------------------- Motion */
const MOTION_SPEC = [
  ['Pan (drag, scroll, Space+drag)', 'Camera transform', 'Follows input', '—', 'Pointer delta', 'Same (direct manipulation)'],
  ['Zoom (pinch, Ctrl+wheel)', 'Camera scale about pointer', 'Follows input', '—', '0.02×–32×', 'Same'],
  ['Zoom to fit / selection / 100%', 'Camera transform', 'camera 360ms', 'spring-soft', 'Up to whole board', 'Cut to the end view'],
  ['Select item', 'Ring + handles: scale 1.02→1', 'fast 90ms', 'spring', '—', 'Appear at once'],
  ['Contextual toolbar in', 'opacity, y 4px, scale .96→1', 'slow 240ms', 'spring', 'distance-sm', 'Appear at once'],
  ['Toolbar flip (above ↔ below)', 'translateY to new side', 'base 160ms', 'standard', '≤ 40px', 'Cut'],
  ['Drag lift / drop', 'shadow 1→3, y −2px', 'fast 90ms', 'standard', '2px', 'Shadow only'],
  ['Snap guide', 'opacity', 'instant 60ms', 'linear', '—', 'Same (60ms → 0)'],
  ['Anchor hover', 'scale 1→1.35, fill', 'fast 90ms', 'spring', '—', 'Fill only'],
  ['Connector created', 'stroke-dashoffset (draw-on)', 'connector-draw 240ms', 'standard', 'Path length', 'Drawn whole'],
  ['Flow step: push / pop', 'translateX of incoming frame', 'slow 240ms', 'enter / exit', '100% of frame', 'Cut (no slide)'],
  ['Flow step: fade / modal / dismiss', 'opacity; modal adds y 16px', 'slow 240ms', 'enter', 'distance-lg', 'Cut'],
  ['Played-path trace', 'Dot along path (offset-distance)', '600ms per link', 'standard', 'Path length', 'Path highlights, no dot'],
  ['Filmstrip current', 'scroll-into-view + ring', 'base 160ms', 'standard', '—', 'Instant scroll'],
  ['Compare scrub (drag)', 'clip-path inset', 'Follows input', '—', 'Pointer', 'Same'],
  ['Compare scrub (arrow keys)', 'clip-path inset', 'fast 90ms', 'standard', '1% · Shift 10%', 'Instant'],
  ['Blink', 'Swap which capture shows', '500ms interval', 'step', '—', 'Manual only: press B'],
  ['Panel open (layers, inspector)', 'Panel translateX; board reflows', 'slow 240ms', 'spring-soft', 'Panel width', 'Cut'],
  ['Menu / popover', 'opacity, scale .96→1 from origin', 'base 160ms', 'spring', 'distance-sm', 'Appear at once'],
  ['Toast', 'rise 8px + opacity; exit 4px', 'slow in, base out', 'spring / exit', 'distance-md', 'Appear at once'],
  ['Catalog / library load', 'hq-stagger rise, 28ms apart', 'slow 240ms', 'enter', 'distance-md', 'All at once'],
];
function specTable(rows = MOTION_SPEC, cls = '') {
  return `<table class="spec ${cls}"><thead><tr><th>Trigger</th><th>Property</th><th>Duration</th><th>Easing</th><th>Distance</th><th>Reduced motion</th></tr></thead><tbody>${rows.map((r) => `<tr>${r.map((c, i) => `<td>${i === 2 || i === 3 ? `<code>${c}</code>` : c}</td>`).join('')}</tr>`).join('')}</tbody></table>`;
}
function scrMotion(theme) {
  const f = (cap, inner) => `<div class="f"><div class="fb" data-css="height:68px">${inner}</div><span>${cap}</span></div>`;
  const mini = (x, y, w, h, cls = '', cap = 'lk-cart') => `<div class="card ${cls}" data-css="${px({ left: x, top: y, width: w, height: h })}"><div class="cap well" data-hq-content="captured">${CAP[cap]()}</div></div>`;
  const cam = (s, tx, ty) => `<div data-css="position:absolute;inset:0;transform:translate(${tx}px,${ty}px) scale(${s});transform-origin:0 0">${mini(10, 14, 40, 30)}${mini(58, 14, 40, 30, '', 'lk-payment')}${mini(10, 54, 40, 30, '', 'lk-home-v2')}</div>`;
  const strips = [
    ['Zoom to selection', 'camera 360ms · spring-soft', [f('0 ms', cam(1, 0, 0)), f('120 ms', cam(1.35, -24, -8)), f('240 ms', cam(1.7, -52, -16)), f('360 ms', cam(1.8, -58, -18) + `<span class="selbox" data-css="left:46px;top:7px;width:72px;height:54px"></span>`)]],
    ['Select', 'fast 90ms · spring', [f('Rest', mini(26, 24, 60, 46)), f('Pointer down', mini(26, 24, 60, 46, 'hov')), f('45 ms', mini(26, 24, 60, 46) + `<span class="selbox" data-css="left:25px;top:23px;width:62px;height:48px;opacity:.6"></span>`), f('90 ms + toolbar', mini(26, 34, 60, 46) + selbox(26, 34, 60, 46) + `<div class="float" data-css="left:56px;top:4px;transform:translateX(-50%);height:22px;padding:2px 4px"><span data-css="width:44px;height:10px;border-radius:3px;background:var(--hq-control-pressed)"></span></div>`)]],
    ['Connect', 'draw-on 240ms · standard', [f('Anchor hot', mini(8, 30, 34, 30) + mini(78, 30, 34, 30) + `<span class="anchor hot" data-css="left:42px;top:45px"></span>`), f('Dragging', mini(8, 30, 34, 30) + mini(78, 30, 34, 30) + linksSvg(conn([[42, 45], [66, 34]], { g: 'g-ghost' }))), f('Snap', mini(8, 30, 34, 30) + mini(78, 30, 34, 30, 'hov') + linksSvg(conn([[42, 45], [78, 45]], { g: 'g-ghost' })) + `<span class="anchor hot" data-css="left:78px;top:45px"></span>`), f('Drawn + label', mini(8, 30, 34, 30) + mini(78, 30, 34, 30) + linksSvg(conn([[42, 45], [78, 45]], { g: 'g-active' })) + label(60, 26, 'Label', 'editing'))]],
    ['Flow play: push', 'slow 240ms · enter', [f('Tap hotspot', mini(16, 12, 90, 72, '', 'lk-payment') + `<span class="hotspot" data-css="position:absolute;left:30px;top:62px;width:62px;height:12px;border-radius:3px"></span>`), f('80 ms', `<div data-css="position:absolute;inset:12px 0 12px 16px;overflow:hidden">${mini(-30, 0, 90, 72, '', 'lk-payment')}${mini(60, 0, 90, 72, '', 'lk-confirm')}</div>`), f('160 ms', `<div data-css="position:absolute;inset:12px 0 12px 16px;overflow:hidden">${mini(-70, 0, 90, 72, '', 'lk-payment')}${mini(20, 0, 90, 72, '', 'lk-confirm')}</div>`), f('240 ms', mini(16, 12, 90, 72, '', 'lk-confirm') + `<span class="pos-pill" data-css="position:absolute;right:6px;top:6px;font-size:10px">3 / 3</span>`)]],
    ['Compare scrub', 'follows pointer · keys 90ms', [20, 45, 70, 55].map((p, i) => f(['Drag start', 'Scrubbing', 'Far side', 'Settle'][i], `<div data-css="position:absolute;inset:10px 12px">${wellBox('lk-payment', 'position:absolute;inset:0;border-radius:4px')}<div data-css="position:absolute;inset:0;clip-path:inset(0 0 0 ${p}%)">${wellBox(CAP['lk-payment-v3'] ? 'lk-payment-v3' : 'lk-confirm', 'position:absolute;inset:0;border-radius:4px')}</div><span data-css="position:absolute;top:-4px;bottom:-4px;left:${p}%;width:2px;margin-left:-1px;background:var(--hq-canvas-select)"></span></div>`))],
    ['Panel open', 'slow 240ms · spring-soft', [0, 40, 80, 100].map((p, i) => f(['Closed', '80 ms', '160 ms', '240 ms'][i], `<div data-css="position:absolute;inset:0;display:flex">${`<div data-css="flex:1;position:relative">${mini(14, 22, 54 - p * 0.14, 44)}</div>`}<div data-css="width:${p * 0.42}px;background:var(--hq-surface);border-left:${p ? '1px solid var(--hq-border)' : '0'};overflow:hidden"><div data-css="margin:10px 6px;height:6px;border-radius:3px;background:var(--hq-control-pressed)"></div><div data-css="margin:0 6px;height:6px;width:60%;border-radius:3px;background:var(--hq-control-pressed)"></div></div></div>`))],
  ];
  const left = strips.map(([n, m, frames]) => tile(n, m, `<div class="kf" data-css="padding:8px 12px">${frames.join('')}</div>`)).join('');
  const half = Math.ceil(MOTION_SPEC.length / 2);
  const grid = left + tile('Motion spec', 'Existing @hq/ui duration and easing tokens, plus two proposed: camera and connector-draw', `<div data-css="display:grid;grid-template-columns:1fr 1fr;gap:0 20px">${specTable(MOTION_SPEC.slice(0, half), 'compact')}${specTable(MOTION_SPEC.slice(half), 'compact')}</div>`, 'grid-column:1 / -1');
  return sheet('Motion · keyframes and spec', 'Direct manipulation follows the pointer; only system moves animate. Reduced motion cuts to the end state.', grid, 'grid-template-columns:repeat(3,minmax(0,1fr));grid-template-rows:auto auto 1fr');
}
