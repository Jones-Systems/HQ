/* Drafting Table: Resources › Components and References */
function componentsSide() {
  return resourcesNav('Components') + `<div class="side-sec-head"><span class="eyebrow">Libraries</span></div><div class="snav" data-css="padding-top:0">
    <div class="snav-i on">${I('component')}<span class="grow">Larkspur UI</span><span class="count">9</span></div>
    <div class="snav-i">${I('token')}<span class="grow">Sample tokens</span><span class="count">42</span></div></div>`;
}
function componentsHead(view, extra = '') {
  return `${extra}<div class="seg">${[['grid', 'Library'], ['token', 'Tokens'], ['motion', 'Motion']].map(([i, t]) => `<span class="${t === view ? 'on' : ''}">${I(i)}${t}</span>`).join('')}</div><span class="grow"></span>`;
}
function scrComponents(theme) {
  const card = (inner, name, meta, cls = '', badge = '', bg = 'checker') => `<div class="ccard ${cls}">${stage(inner, bg)}${badge}<div class="cl"><b>${name}</b><span>${meta}</span></div></div>`;
  const used = (n) => n ? `<span class="chip ok" data-css="height:18px">${I('checkc')}On ${n} ${n === 1 ? 'board' : 'boards'}</span>` : '<span class="chip" data-css="height:18px">Not used</span>';
  const errCard = `<div class="ccard"><div class="cw" data-css="background:var(--hq-surface-sunken)"><div class="col" data-css="align-items:center;gap:4px;color:var(--hq-danger);font-size:12px">${I('xc', 'lg')}<b>Could not render</b><span class="meta">Script error at line 12</span></div></div><div class="cl"><b>Bottom sheet</b><span>r1 · 2 variants · <span class="btn xs ghost" data-css="height:18px">View source</span></span></div></div>`;
  const work = `<div data-css="position:absolute;inset:0;overflow:hidden;background:var(--hq-board-bg)"><div class="row" data-css="padding:12px 16px 0;gap:8px"><div class="field" data-css="width:240px">${I('search', 'sm')}<span class="subtle">Search components</span></div>
      <div class="seg sm"><span class="on">All 9</span><span>In use 5</span><span>Not used 4</span></div><span class="grow"></span><span class="meta">Renders run in a sandbox with no network</span></div>
    <div class="cgrid hq-stagger">
      ${card(CMP.button('primary', 'Add to basket'), 'Synthetic Button', `4 variants · r3 ${used(3)}`, 'on')}
      ${card(CMP.card(), 'Synthetic Card', `2 variants · r2 ${used(1)}`, 'hov')}
      ${card(CMP.price(), 'Price tag', `3 variants · r1 ${used(0)}`)}
      ${card(CMP.tabs(), 'Segmented tabs', `2 variants · r4 ${used(2)}`)}
      ${card(CMP.input(), 'Text field', `5 variants · r2 ${used(1)}`)}
      ${card(CMP.toast(), 'Toast', `2 variants · r1 ${used(0)}`)}
      ${card(CMP.badge(), 'Badge', `3 variants · r1 ${used(1)}`)}
      ${card(CMP.avatars(), 'Avatar stack', `1 variant · r1 ${used(0)}`)}
      ${errCard}</div></div>`;
  const insp = `<div class="ihead"><span class="kind">${I('component')}</span><div class="grow"><h3>Synthetic Button</h3><div class="sub"><span class="mono">synthetic-button · r3 · 7a2e41c0</span></div></div><span class="ibtn sm">${I('more')}</span></div>
    <div class="isec"><h4>Variants<span class="act meta">4</span></h4><div class="grid2">${[['primary', 'Add to basket', 'md', 10, false, 'Primary'], ['neutral', 'Cancel', 'sm', 10, false, 'Neutral small'], ['danger', 'Delete', 'md', 24, false, 'Danger pill'], ['primary', 'Add to basket', 'md', 10, true, 'Disabled']].map(([t, l, s, r, d, n]) => `<div data-css="border-radius:8px;overflow:hidden;box-shadow:var(--hq-shadow-card);background:var(--hq-surface-raised)">${stage(CMP.button(t, l, 'sm', r, d), 'checker', 'height:46px;display:grid;place-items:center')}<div data-css="font-size:11px;padding:3px 7px">${n}</div></div>`).join('')}</div></div>
    <div class="isec"><h4>Props<span class="act meta">5</span></h4><dl class="kv"><dt>label</dt><dd>Text · “Add to basket”</dd><dt>tone</dt><dd>primary · neutral · danger</dd><dt>size</dt><dd>sm · md · lg</dd><dt>radius</dt><dd>Number 0–24</dd><dt>disabled</dt><dd>On or off</dd></dl></div>
    <div class="isec"><h4>Used on<span class="act meta">3</span></h4>
      <div class="linkrow">${I('grid')}<span class="grow"><b>Autumn launch</b> · Canvas</span><span class="meta">2 cards</span></div>
      <div class="linkrow">${I('grid')}<span class="grow"><b>Market day</b> · Canvas</span><span class="meta">1 card</span></div></div>
    <div class="isec"><div class="row" data-css="gap:6px"><span class="btn sm primary">Open</span><span class="btn sm">${I('grid')}Place on canvas</span></div></div>`;
  return shell({ theme, tab: 'Resources', crumb: ['Design', 'Resources', 'Components'], side: componentsSide(), head: componentsHead('Library', `<span class="btn ghost sm" data-css="padding:0 8px;color:var(--hq-text)">${I('component')}<b data-css="font-weight:600">Larkspur UI</b>${I('chevd', 'sm')}</span><span class="vsep"></span>`) + `<span class="btn sm">${I('upload')}Import source</span>`, work, insp });
}
function scrComponentDetail(theme) {
  const work = `<div data-css="position:absolute;inset:0;overflow:hidden;background:var(--hq-surface);display:flex;flex-direction:column">
    <div class="row" data-css="padding:10px 16px;gap:8px"><span class="mono subtle">synthetic-button · r3 · 7a2e41c0…</span><span class="grow"></span><span class="meta">Preview scheme</span><div class="seg sm"><span class="on">${I('sun')}Light</span><span>${I('moon')}Dark</span></div><span class="meta" data-css="margin-left:6px">Independent of HQ appearance</span></div>
    <div data-css="margin:0 16px;border-radius:12px;overflow:hidden;position:relative;height:270px" class="checker" data-hq-content="producer">
      <div data-css="position:absolute;inset:0;display:grid;place-items:center"><div data-css="transform:scale(1.6)">${CMP.button('primary', 'Add to basket', 'md', 10)}</div></div>
      <span class="float" data-css="right:10px;bottom:10px;padding:2px"><span class="ibtn sm">${I('zoomout', 'sm')}</span><span class="zval" data-css="width:44px;height:24px;font-size:11.5px;display:inline-grid;place-items:center">160%</span><span class="ibtn sm">${I('zoomin', 'sm')}</span></span>
      <span class="chip" data-css="position:absolute;left:10px;top:10px;background:var(--hq-surface-overlay);box-shadow:var(--hq-shadow-float)">${I('sparkle')}Edited · not saved as a variant</span></div>
    <div class="row" data-css="padding:14px 16px 8px"><b data-css="font-size:12.5px">Variants</b><span class="meta">4 · click to load its props</span></div>
    <div class="vstrip">${[['primary', 'Add to basket', 'md', 10, false, 'Primary', 1], ['neutral', 'Cancel', 'sm', 10, false, 'Neutral small'], ['danger', 'Delete', 'md', 24, false, 'Danger pill'], ['primary', 'Add to basket', 'md', 10, true, 'Disabled']].map(([t, l, s, r, d, n, on]) => `<div class="vcard ${on ? 'on' : ''}">${stage(CMP.button(t, l, 'sm', r, d))}<div class="cl"><span>${n}</span>${on ? I('check', 'sm') : ''}</div></div>`).join('')}<div class="vcard add" data-css="height:86px">${I('plus')}Save as variant</div></div>
    <div class="row" data-css="padding:6px 16px 8px"><b data-css="font-size:12.5px">States</b><span class="meta">Forced in the sandbox; the props stay as set</span><span class="tag-new">New</span></div>
    <div class="row" data-css="padding:0 16px;gap:10px;align-items:flex-start">${['Rest', 'Hover', 'Pressed', 'Focus', 'Disabled'].map((st, i) => `<div class="stbtn ${i === 0 ? 'on' : ''}">${stage(`<span data-css="display:inline-block;${i === 1 ? 'filter:brightness(1.1)' : ''}${i === 2 ? 'transform:scale(.96)' : ''}${i === 3 ? 'outline:2px solid #2F5D46;outline-offset:2px;border-radius:10px' : ''}">${CMP.button('primary', 'Add to basket', 'sm', 10, i === 4)}</span>`)}<span>${st}</span></div>`).join('')}</div>
    <div class="row" data-css="padding:22px 16px 8px"><b data-css="font-size:12.5px">Used on</b><span class="meta">3 cards on 2 boards · a card pinned to r2 keeps r2 until you re-pin it</span></div>
    <div class="row" data-css="padding:0 16px;gap:8px"><div class="linkrow" data-css="flex:1">${I('grid')}<span class="grow"><b>Autumn launch</b> · 2 cards · r3</span>${I('arrowr', 'sm')}</div><div class="linkrow" data-css="flex:1">${I('grid')}<span class="grow"><b>Market day</b> · 1 card · r2</span><span class="chip warn" data-css="height:18px">r3 is newer</span></div></div></div>`;
  const insp = `<div class="ihead"><span class="kind">${I('component')}</span><div class="grow"><h3>Props</h3><div class="sub">From the source’s PropSpec · live in the stage</div></div><span class="ibtn sm">${I('refresh')}</span></div>
    <div class="isec"><h4>label<span class="act meta">Text · max 40</span></h4><div class="field focus">Add to basket<span data-css="width:1px;height:13px;background:var(--hq-text)"></span></div></div>
    <div class="isec"><h4>tone<span class="act meta">Choice</span></h4><div class="seg" data-css="width:100%">${['primary', 'neutral', 'danger'].map((t, i) => `<span class="${i === 0 ? 'on' : ''}" data-css="flex:1;justify-content:center">${t}</span>`).join('')}</div></div>
    <div class="isec"><h4>size<span class="act meta">Choice</span></h4><div class="seg" data-css="width:100%">${['sm', 'md', 'lg'].map((t, i) => `<span class="${i === 1 ? 'on' : ''}" data-css="flex:1;justify-content:center">${t}</span>`).join('')}</div></div>
    <div class="isec"><h4>radius<span class="act meta">Number 0–24 · step 1</span></h4><div class="row"><div class="slider"><span class="fill" data-css="width:42%"></span><span class="knob" data-css="left:42%"></span></div><div class="field tnum" data-css="width:56px">10</div></div></div>
    <div class="isec"><div class="row"><b data-css="font-size:12px;font-weight:600" class="grow">disabled</b><span class="switch"></span></div></div>
    <div class="isec"><h4>Tokens used<span class="act meta">3</span></h4><div class="row" data-css="flex-wrap:wrap;gap:4px">${[['#2F5D46', 'color.action.primary'], ['#233127', 'color.neutral.700'], ['', 'font.weight.bold']].map(([c, t]) => `<span class="chip line">${c ? `<i data-css="width:10px;height:10px;border-radius:3px;background:${c};display:inline-block"></i>` : I('token')}<span class="mono" data-css="font-size:10.5px">${t}</span></span>`).join('')}</div></div>
    <div class="isec"><div class="row" data-css="gap:6px"><span class="btn sm primary">Save as new variant</span><span class="btn sm ghost">Reset to Primary</span></div></div>`;
  return shell({ theme, tab: 'Resources', crumb: ['Design', 'Resources', 'Components', 'Synthetic Button'], side: componentsSide(), head: componentsHead('Library', `<span class="btn ghost sm">${I('chevl')}Library</span><b data-css="font-weight:600">Synthetic Button</b><span class="chip">r3</span><span class="vsep"></span>`) + `<span class="btn sm">${I('code')}Source</span><span class="btn sm">${I('grid')}Place on canvas</span>`, work, insp });
}
/* ---------- References ---------- */
function refsSide() {
  const c = (t, n, on, icon = 'folder') => `<div class="snav-i ${on ? 'on' : ''}">${I(icon)}<span class="grow ellip">${t}</span><span class="count">${n}</span></div>`;
  return resourcesNav('References') + `<div class="side-sec-head"><span class="eyebrow">Collections</span><span class="ibtn sm">${I('plus', 'sm')}</span></div>
    <div class="snav" data-css="padding-top:0">${c('All references', 24, true, 'reference')}${c('Unsorted', 6, false, 'image')}${c('Subscriptions', 5)}${c('Checkout patterns', 8)}${c('Onboarding', 4)}${c('Market stalls', 3)}</div>`;
}
function refHead(view) {
  return `<div class="seg">${[['grid', 'Library'], ['mapview', 'Graph']].map(([i, t]) => `<span class="${t === view ? 'on' : ''}">${I(i)}${t}</span>`).join('')}</div>
    <div class="field" data-css="width:230px;margin-left:6px">${I('search', 'sm')}<span class="subtle">${view === 'Graph' ? 'Find a site, app or screen' : 'Search titles, tags, sources'}</span></div><span class="grow"></span>
    <span class="btn sm dis2" title="File selection is unavailable in this build">${I('upload')}Import screenshots</span>`;
}
function rcard(cap, ratio, title, src, kind, kindIcon, rights, tags = [], cls = '', extra = '') {
  const r = { ok: ['ok', 'checkc', 'Permitted'], warn: ['warn', 'alert', 'Unknown rights'], bad: ['bad', 'xc', 'Restricted'] }[rights];
  const body = ratio < 1 ? `<div data-css="position:absolute;inset:0;background:var(--hq-surface-sunken)">${wellBox(cap, 'position:absolute;top:12px;bottom:0;left:50%;width:46%;transform:translateX(-50%);border-radius:12px 12px 0 0;box-shadow:var(--hq-shadow-card)')}</div>` : wellBox(cap, 'position:absolute;inset:0');
  return `<div class="rcard ${cls}"><div class="cw" data-css="aspect-ratio:${ratio < 1 ? 1.25 : ratio}">${body}<span class="kindb">${I(kindIcon)}${kind}</span>${extra}</div>
    <div class="cl"><b>${title}</b><span class="src">${src}</span><div class="tags"><span class="chip ${r[0]}" data-css="height:18px">${I(r[1])}${r[2]}</span>${tags.map((t) => `<span class="chip" data-css="height:18px">${t}</span>`).join('')}</div></div></div>`;
}
function scrReferences(theme) {
  const work = `<div data-css="position:absolute;inset:0;overflow:hidden;background:var(--hq-board-bg)"><div class="row" data-css="padding:10px 16px 0;gap:8px">
      <div class="seg sm"><span class="on">All</span><span>${I('image')}Screenshots</span><span>${I('player')}Recordings</span><span>${I('code')}Web prototypes</span><span>${I('app')}Native</span></div>
      <span class="btn xs ghost">${I('shield', 'sm')}Rights: any${I('chevd', 'sm')}</span><span class="grow"></span><span class="btn xs ghost">${I('sort', 'sm')}Newest</span></div>
    <div class="rgrid">
      ${rcard('fw-home', 1.6, 'Fernwood · Home', `${I('globe', 'sm')}fernwood.example · page`, 'Screenshot', 'image', 'ok', ['hero', 'dark'], 'on', `<span class="pinb" data-css="position:absolute;right:8px;top:8px;width:20px;height:20px;border-radius:50%;background:var(--hq-accent);color:var(--hq-on-accent);display:grid;place-items:center">${I('pin', 'sm')}</span>`)}
      ${rcard('np-welcome', 0.62, 'Northpaw · Welcome', `${I('app', 'sm')}Northpaw · iOS · simulator`, 'Native', 'app', 'warn', ['onboarding'])}
      ${rcard('at-market', 1.6, 'Atlas · This Saturday', `${I('globe', 'sm')}atlas.example · page`, 'Screenshot', 'image', 'ok', ['grid'])}
      ${rcard('np-plan', 0.62, 'Northpaw · Pick a plan', `${I('app', 'sm')}Northpaw · iOS · device`, 'Native', 'app', 'warn', ['pricing'])}
      ${rcard('fw-pricing', 1.6, 'Fernwood · Pricing', `${I('globe', 'sm')}fernwood.example/pricing`, 'Screenshot', 'image', 'bad', ['pricing'])}
      ${rcard('lk-gift', 1.6, 'Larkspur · Gift note', `${I('code', 'sm')}Larkspur prototype · r4`, 'Web prototype', 'code', 'ok', ['own product'])}
      ${rcard('fw-m-home', 0.62, 'Fernwood · Home, mobile', `${I('globe', 'sm')}fernwood.example · 390 wide`, 'Screenshot', 'image', 'ok', ['hero'])}
      ${rcard('lk-status', 1.6, 'Larkspur · Order status', `${I('code', 'sm')}Larkspur prototype · 0:22`, 'Recording', 'player', 'ok', [])}
      ${rcard('np-notify', 0.62, 'Northpaw · Notifications', `${I('app', 'sm')}Northpaw · iOS · 0:14`, 'Recording', 'player', 'warn', [], '', `<span class="chip" data-css="position:absolute;right:8px;bottom:8px;background:var(--hq-surface-overlay)">${I('play')}0:14</span>`)}
    </div></div>`;
  const insp = `<div class="ihead"><span class="kind">${I('reference')}</span><div class="grow"><h3>Fernwood · Home</h3><div class="sub"><span class="chip sq">${I('image')}Screenshot</span><span class="chip ok">${I('checkc')}Permitted</span></div></div><span class="ibtn sm">${I('more')}</span></div>
    <div class="isec">${wellBox('fw-home', 'width:100%;height:172px;border-radius:8px')}<div class="row" data-css="gap:6px"><span class="btn sm">${I('fit')}Open large<span class="kbd">Space</span></span><span class="btn sm ghost">${I('external')}Source</span></div></div>
    <div class="isec"><h4>Provenance</h4><dl class="kv"><dt>Source</dt><dd>https://fernwood.example/</dd><dt>Captured</dt><dd>12 Nov 2026 · observed</dd><dt>Imported</dt><dd>12 Nov · 1 time</dd><dt>Size</dt><dd>2560 × 1600 · PNG · 1.2 MB</dd></dl></div>
    <div class="isec"><h4>Rights</h4><dl class="kv"><dt>Status</dt><dd>Permitted · owner-judged</dd><dt>Basis</dt><dd>Public page, internal study only</dd><dt>Attribution</dt><dd>Fernwood Coffee (fictional)</dd></dl></div>
    <div class="isec"><h4>Tags and collections</h4><div class="row" data-css="flex-wrap:wrap;gap:4px"><span class="chip">hero</span><span class="chip">dark</span><span class="chip line">${I('folder')}Subscriptions</span><span class="chip">${I('plus')}Add</span></div></div>
    <div class="isec"><h4>Used in<span class="act meta">1</span></h4><div class="linkrow">${I('pin')}<span class="grow"><b>Autumn launch</b> · Canvas card</span>${I('arrowr', 'sm')}</div>
      <div class="row" data-css="gap:6px"><span class="btn sm dis">${I('check')}Pinned here</span><span class="btn sm">${I('folder')}Add to collection</span></div></div>`;
  return shell({ theme, tab: 'Resources', crumb: ['Design', 'Resources', 'References'], side: refsSide(), head: refHead('Library'), work, insp });
}
function scrReferenceGraph(theme) {
  const hub = (x, y, kind, icon, t, m, cls = '', ex = '') => `<div class="gnode ${kind} ${cls}" data-css="left:${x}px;top:${y}px"><span class="gk">${I(icon)}</span><div class="gt"><b>${t}</b><span>${m}</span></div>${ex}</div>`;
  const pg = (x, y, cap, t, m, cls = '', pin = false) => `<div class="gnode pg ${cls}" data-css="left:${x}px;top:${y}px"><div class="tw">${wellBox(cap, 'width:100%;height:100%')}</div><div class="gt"><b>${t}</b><span>${m}</span></div>${pin ? `<span class="pinb">${I('pin')}</span>` : ''}</div>`;
  const scn = (x, y, cap, t, m, cls = '', pin = false) => `<div class="gnode scr ${cls}" data-css="left:${x}px;top:${y}px"><div class="tw">${wellBox(cap, 'width:100%;height:100%')}</div><div class="gt"><b>${t}</b><span>${m}</span></div>${pin ? `<span class="pinb">${I('pin')}</span>` : ''}</div>`;
  const nodes = hub(28, 134, 'site', 'globe', 'fernwood.example', 'Site · 2 pages') + pg(250, 46, 'fw-home', 'Home', '/ · 2 captures', '', true) + pg(250, 178, 'fw-pricing', 'Pricing', '/pricing · 1 capture')
    + hub(28, 326, 'site', 'globe', 'atlas.example', 'Site · 1 page', '', `<span class="chip" data-css="margin-left:6px">${I('chevr')}Expand</span>`)
    + hub(28, 449, 'app', 'app', 'Northpaw', 'iOS app · 4 screens') + hub(226, 449, 'flow', 'flow', 'Onboarding', 'Flow · 3 steps', 'sel-flow')
    + scn(430, 404, 'np-welcome', 'Welcome', '2 captures') + scn(560, 404, 'np-plan', 'Pick a plan', '3 captures', 'sel', true) + scn(690, 404, 'np-notify', 'Notifications', '1 recording')
    + hub(430, 590, 'leaf', 'screen', 'Walk history', 'Screen · not in a flow');
  const L = linksSvg(
    `<g class="g-muted">${conn([[184, 153], [250, 87]], { curve: true, head: 'none' })}${conn([[184, 153], [250, 219]], { curve: true, head: 'none' })}${conn([[172, 468], [226, 468]], { head: 'none' })}${conn([[172, 468], [430, 609]], { curve: true, head: 'none' })}</g>`
    + conn([[348, 468], [430, 468]], { g: 'g-path' }) + conn([[526, 468], [560, 468]], { g: 'g-path' }) + conn([[656, 468], [690, 468]], { g: 'g-path' })
    + [[386, 1], [541, 2], [671, 3]].map(([x, n]) => `<circle class="stepn" cx="${x}" cy="468" r="8"/><text class="stepn-t" x="${x}" y="468">${n}</text>`).join(''));
  const grp = (t, h, w) => `<div data-css="position:absolute;left:14px;top:${t}px;width:${w}px;height:${h}px;border-radius:14px;background:color-mix(in srgb,var(--hq-text) 3.5%,transparent);border:1px dashed var(--hq-border)"></div>`;
  const groups = grp(30, 276, 388) + grp(386, 270, 796);
  const work = `<div class="board"><div class="world">${groups}${L}${nodes}</div>
    <div class="float legend" data-css="gap:12px"><span class="lg"><span class="gk" data-css="width:14px;height:14px;border-radius:50%;background:var(--hq-surface-selected);display:inline-block"></span>Site or app</span><span class="lg">${I('flow', 'sm')}Flow</span><span class="lg"><svg viewBox="0 0 26 10" class="links" data-css="position:static;width:26px;height:10px">${conn([[1, 5], [25, 5]], { g: 'g-path' })}</svg>Flow step</span><span class="lg"><span data-css="width:14px;height:14px;border-radius:50%;background:var(--hq-accent);display:inline-block"></span>Pinned to this project</span></div>
    ${minimap([[4, 6, 70, 50, 'ab'], [4, 60, 26, 7], [4, 70, 146, 50, 'ab'], [80, 74, 18, 28], [104, 74, 18, 28, 'sel'], [128, 74, 18, 28]], [2, 2, 150, 126])}${zoomCluster('80%')}</div>`;
  const insp = `<div class="ihead"><span class="kind">${I('app')}</span><div class="grow"><h3>Pick a plan</h3><div class="sub">Screen · Northpaw · iOS · step 2 of Onboarding</div></div><span class="ibtn sm">${I('more')}</span></div>
    <div class="isec"><div class="row" data-css="gap:12px;align-items:flex-start">${wellBox('np-plan', 'width:96px;height:206px;border-radius:10px;flex:none')}<div class="col" data-css="gap:6px;min-width:0">
      <span class="stars">${I('star')}${I('star')}${I('star')}${I('star')}<span class="off">${I('star')}</span></span><span class="meta">Rated 4 of 5 · owner</span>
      <span class="chip warn">${I('alert')}Unknown rights</span><span class="chip ok">${I('checkc')}Image present</span><span class="chip acc">${I('pin')}Pinned here</span>
      <span class="btn xs" data-css="align-self:flex-start;margin-top:4px">Show in library</span></div></div></div>
    <div class="isec"><h4>Captures<span class="act meta">3</span></h4><div class="capline">
      <div class="capi latest"><span class="dotc"></span><div class="ct"><b>28 Nov · Native · simulator</b><span>observed · latest · selected</span></div></div>
      <div class="capi"><span class="dotc"></span><div class="ct"><b>14 Nov · Native · device</b><span>agent-reported · source unavailable now</span></div></div>
      <div class="capi"><span class="dotc"></span><div class="ct"><b>2 Nov · Screenshot</b><span>imported · superseded</span></div></div></div></div>
    <div class="isec"><h4>Anchors on this capture<span class="act meta">2</span></h4><div class="linkrow"><span class="chip sq" data-css="height:18px">Region</span><span class="grow">Plan card · Walks + sits</span></div><div class="linkrow"><span class="chip sq" data-css="height:18px">Element</span><span class="grow">Continue button</span></div></div>
    <div class="isec"><h4>Pinned to Autumn launch</h4><div class="meta">Purpose: plan layout idea for Pricing</div><div class="row" data-css="gap:6px"><span class="btn sm">${I('grid')}Place on canvas</span><span class="btn sm ghost">Unpin</span></div></div>`;
  return shell({ theme, tab: 'Resources', crumb: ['Design', 'Resources', 'References', 'Graph'], side: refsSide(), head: refHead('Graph'), work, insp });
}
