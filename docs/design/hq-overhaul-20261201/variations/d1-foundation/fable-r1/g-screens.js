/* Strata gallery: one composed screen per domain, built only from kit.css components. Synthetic data. */
(() => {
  const { ic, btn, ibtn, chip, tchip, status, kbd, badge, choice, seg, tabs, field, input, toast, save, navRows, app } = G;

  /* ---------- captured artwork (fixed colours; identical in every theme) ---------- */
  const b = (l, t, w, h, c, x = '') => `<i style="left:${l}px;top:${t}px;width:${w}px;height:${h}px;background:${c};${x}"></i>`;
  const r = (rt, t, w, h, c, x = '') => `<i style="right:${rt}px;top:${t}px;width:${w}px;height:${h}px;background:${c};${x}"></i>`;
  const ART = {
    a: `<div class="art art--a">${b(10, 9, 22, 5, '#2F4A3A')}${r(10, 9, 10, 4, '#B9B29F')}${r(24, 9, 10, 4, '#B9B29F')}${r(38, 9, 10, 4, '#B9B29F')}${b(10, 30, 84, 9, '#2F4A3A')}${b(10, 43, 60, 9, '#2F4A3A')}${b(10, 60, 72, 4, '#A39C89')}${b(10, 67, 54, 4, '#A39C89')}${b(10, 80, 36, 11, '#C9682E', 'border-radius:3px')}${r(10, 28, 62, 70, '#D8C7A3', 'border-radius:4px')}</div>`,
    b: `<div class="art art--b">${b(10, 9, 22, 5, '#EDE6D6')}${r(10, 9, 10, 4, '#5E6B63')}${r(24, 9, 10, 4, '#5E6B63')}${r(38, 9, 10, 4, '#5E6B63')}${b(10, 30, 90, 9, '#EDE6D6')}${b(10, 43, 52, 9, '#EDE6D6')}${b(10, 60, 72, 4, '#7F8C84')}${b(10, 67, 46, 4, '#7F8C84')}${b(10, 80, 36, 11, '#E0A458', 'border-radius:3px')}${b(52, 80, 30, 11, '#34443B', 'border-radius:3px')}${r(10, 28, 62, 70, '#34443B', 'border-radius:4px')}</div>`,
    c: `<div class="art art--c">${b(10, 9, 22, 5, '#2F4A3A')}${b(56, 22, 78, 7, '#2F4A3A')}${[10, 68, 126].map((x, i) => b(x, 40, 52, 78, i === 1 ? '#2F4A3A' : '#F1EFE8', 'border-radius:4px') + b(x + 8, 49, 24, 5, i === 1 ? '#EDE6D6' : '#2F4A3A') + b(x + 8, 60, 18, 9, '#C9682E') + b(x + 8, 76, 34, 3, '#B9B29F') + b(x + 8, 83, 28, 3, '#B9B29F') + b(x + 8, 96, 36, 9, i === 1 ? '#E0A458' : '#D8C7A3', 'border-radius:3px')).join('')}</div>`,
    d: `<div class="art art--d">${[20, 76, 132].map((x, i) => b(x, 12, 40, 106, '#FFFFFF', 'border-radius:6px 6px 0 0') + b(x + 6, 20, 14, 4, '#2F4A3A') + b(x + 6, 30, 28, 30, ['#D8C7A3', '#C9D8C3', '#E6C3A8'][i], 'border-radius:3px') + b(x + 6, 66, 28, 4, '#2F4A3A') + b(x + 6, 74, 20, 3, '#A39C89') + b(x + 6, 80, 24, 3, '#A39C89') + b(x + 6, 92, 28, 9, '#C9682E', 'border-radius:3px')).join('')}</div>`,
  };
  const vcard = (o) => `
    <article class="hq-card hq-card--interactive dz-card" tabindex="0"${o.sel ? ' aria-selected="true"' : ''}>
      <div class="dz-thumb" data-hq-content="captured">${ART[o.art]}</div>
      <div class="dz-meta">
        <div class="row" style="justify-content:space-between;gap:6px;flex-wrap:nowrap"><h4 class="hq-card-title">${o.title}</h4>${o.sel ? `<span style="color:var(--hq-accent-text);display:inline-flex">${ic('check', 'i--sm')}</span>` : ''}</div>
        <div class="row" style="gap:4px">${chip(o.size, { cls: 'hq-num' })}${chip(o.prov)}</div>
        ${o.status}
      </div>
    </article>`;

  /* ---------- Design: project views ---------- */
  G.boards.push({ id: 'design', title: 'Design · project views', sub: 'Deck, glide tabs, version cards with invariant artwork, inspector, toast with Undo.', html: () => app(['Design', 'Projects', 'Autumn launch'], 'Design', `
    <div class="app-bar">
      ${tabs([['Projects', true], ['Resources'], ['Review'], [`Requests ${badge(2, 'accent')}`], ['Runs']], { label: 'Design sections' })}
      <span class="app-bar-end">
        ${save('saved', 'Saved 10:46')}
        ${btn('Commands', 'secondary', { size: 'sm', end: `<span class="hq-btn-kbd">Ctrl K</span>` })}
        ${ibtn('sidebar', 'Toggle sidebar', 'ghost', { attrs: 'aria-pressed="true"' })}${ibtn('inspector', 'Toggle inspector', 'ghost', { attrs: 'aria-pressed="true"' })}
      </span>
    </div>
    <div class="app-body app-body--insp">
      <aside class="app-side">
        <div class="hq-eyebrow">Projects</div>
        ${navRows([['folder', 'All projects', false, badge(3)], ['layers', 'Autumn launch', true], ['layers', 'Spring market stall'], ['layers', 'Atlas Weekend Market']])}
        <div class="hq-eyebrow" style="margin-top:8px">Library</div>
        ${navRows([['search', 'Discovery'], ['eye', 'Taste'], ['link', 'References', false, badge(12)]])}
      </aside>
      <main class="app-main">
        <div class="app-head">
          <div><div class="hq-eyebrow">Project</div><h1>Autumn launch</h1><p class="hq-num">4 views · 5 versions · last capture 1 Dec 2026, 10:46</p></div>
          <div class="app-head-actions">${btn('All projects', 'ghost', { icon: 'chev-left' })}${btn('Compare', 'secondary', { icon: 'compare' })}${btn('Open canvas', 'primary', { icon: 'layers' })}</div>
        </div>
        <div class="row" style="flex-wrap:nowrap">
          ${seg([[`All ${badge(4)}`, true], [`Pages ${badge(1)}`], [`Screens ${badge(1)}`], [`Prototypes ${badge(1)}`], [`Flows ${badge(1)}`]], { label: 'Kind' })}
          ${input(`${ic('search')}<span class="hq-placeholder">Filter views</span><span class="hq-input-count">${kbd('/')}</span>`, { style: 'flex:1' })}
          ${btn('Add view', 'secondary', { icon: 'plus' })}
        </div>
        <div class="dz-group">${ibtn('chev-down', 'Collapse Home', 'ghost', { size: 'sm' })}<h3>Home</h3>${chip('Page', { cls: 'hq-chip--outline' })}<span class="hq-meta">2 versions · 1 capturing</span><span style="margin-inline-start:auto">${btn('Add version', 'ghost', { size: 'sm', icon: 'plus' })}</span></div>
        <div class="dz-grid">
          ${vcard({ art: 'a', title: 'v1 · Hero first pass', size: '1280×800', prov: 'Owner-created', status: status('warning', 'Stale', 'captured 24 Nov') })}
          ${vcard({ art: 'b', title: 'v2 · Hero second pass', size: '1280×800', prov: 'Owner-created', sel: true, status: status('success', 'Fresh', 'captured 10:46') })}
          <article class="hq-card dz-card" aria-busy="true">
            <span class="hq-skeleton hq-skeleton--block" style="--h:128px"></span>
            <div class="dz-meta"><span class="hq-skeleton" style="width:70%"></span><div class="row" style="gap:4px"><span class="hq-skeleton hq-skeleton--pill" style="width:64px"></span><span class="hq-skeleton hq-skeleton--pill" style="width:88px"></span></div>${status('running', 'Capturing', 'v3 · Hero with video')}</div>
          </article>
        </div>
        <div class="dz-group">${ibtn('chev-down', 'Collapse Pricing', 'ghost', { size: 'sm' })}<h3>Pricing</h3>${chip('Screen', { cls: 'hq-chip--outline' })}<span class="hq-meta">1 version</span><span style="margin-inline-start:auto">${btn('Add version', 'ghost', { size: 'sm', icon: 'plus' })}</span></div>
        <div class="dz-grid">
          ${vcard({ art: 'c', title: 'v1 · Payment step', size: '1280×800', prov: 'Imported', status: status('unknown', 'Unknown', 'provenance not stated') })}
          ${vcard({ art: 'd', title: 'v1 · Mobile onboarding', size: '390×844', prov: 'Prototype', status: status('success', 'Fresh', 'captured 09:12') })}
          <div class="hq-ghost dz-add" role="button" tabindex="0">${ic('plus', 'i--lg')}<span>Add a version</span><span class="hq-meta">or drop a capture here</span></div>
        </div>
        <div class="app-toasts" style="width:360px">${toast({ tone: 'success', icon: 'check', title: 'Version added to Home', desc: 'v2 · Hero second pass', action: 'Undo', actionKbd: 'Ctrl Z', timer: true })}</div>
      </main>
      <aside class="app-insp">
        <div class="row" style="justify-content:space-between;flex-wrap:nowrap"><div><div class="hq-eyebrow">Version</div><div style="font:var(--hq-type-heading)">v2 · Hero second pass</div></div>${ibtn('x', 'Close inspector', 'ghost', { size: 'sm' })}</div>
        ${seg([['Details', true], ['Provenance'], ['Links']], { style: 'display:grid;grid-template-columns:repeat(3,1fr)', label: 'Inspector section' })}
        <dl class="dl">
          <dt>Provider</dt><dd>Project views</dd>
          <dt>Viewport</dt><dd class="hq-mono">1280×800 @1x</dd>
          <dt>Revision</dt><dd class="row" style="gap:4px;flex-wrap:nowrap"><span class="hq-mono">version-f16231a1</span>${ibtn('copy', 'Copy revision', 'ghost', { size: 'sm' })}</dd>
          <dt>Freshness</dt><dd>${status('success', 'Fresh', 'observed 2 min ago')}</dd>
        </dl>
        ${field('Label', input('<span>Hero second pass</span><span class="hq-caret"></span>', { cls: 'is-focus' }), { hint: 'Shown on cards and in Compare.' })}
        ${field('Notes', input('<span>Warmer hero, CTA moved above the fold.</span>', { cls: 'hq-input--area', style: 'min-height:60px' }), { opt: '39 / 280' })}
        <div class="col" style="gap:2px">
          ${choice('switch', 'Pin this version', { on: true, small: 'Compare and canvas keep using v2' })}
          ${choice('check', 'Include in next review', { on: true })}
        </div>
        <div class="row" style="margin-top:2px">${btn('Open in canvas', 'secondary', { icon: 'external', cls: 'hq-btn--block', attrs: 'style="flex:1"' })}${ibtn('trash', 'Delete version', 'danger-quiet')}</div>
      </aside>
    </div>`) });

  /* ---------- Social: content calendar with the composer sheet ---------- */
  const post = (o) => `
    <article class="hq-card hq-card--interactive so-post" tabindex="0"${o.sel ? ' aria-selected="true"' : ''}>
      <div class="row" style="gap:4px;justify-content:space-between;flex-wrap:nowrap"><span class="hq-meta" style="color:var(--hq-text);font-weight:600">${o.at}</span>${status(o.tone, o.state)}</div>
      <h4 class="hq-card-title">${o.title}</h4>
      <div>${chip(o.ch, { hue: o.hue })}</div>
    </article>`;
  const day = (name, n, posts, o = {}) => `<div class="so-day${o.today ? ' is-today' : ''}"><div class="so-day-head"><b>${n}</b><span>${name}</span>${o.today ? `<span style="margin-inline-start:auto">${chip('Today', { tone: 'accent' })}</span>` : ''}</div>${posts}</div>`;
  const runRow = (tile, icon, title, sub, st) => `<li class="hq-panel-row" style="padding-inline:12px"><span class="hq-tile${tile ? ` hq-tile--${tile}` : ''}">${ic(icon)}</span><span class="so-row-text"><b style="font-weight:600">${title}</b><small>${sub}</small></span>${st}</li>`;
  G.boards.push({ id: 'social', title: 'Social · content calendar', sub: 'Hue chips per channel, today marker, status set with Running and Queued, composer sheet with every field type.', html: () => app(['Social', 'Calendar'], 'Social', `
    <div class="app-bar">
      <span class="app-bar-title">Social</span>${status('info', 'Sample data', 'not set up', true)}<a class="hq-link" style="font:var(--hq-type-label)">Set up</a>
      <span class="app-bar-end">${seg([['Week', true], ['Month'], ['List']], { label: 'Calendar range' })}${btn('New draft', 'primary', { icon: 'plus' })}</span>
    </div>
    <div class="app-body" style="position:relative">
      <aside class="app-side">
        <div class="hq-eyebrow">Brand</div>
        <div style="padding:0 0 8px">${input(`<span class="hq-tile hq-tile--accent" style="width:20px;height:20px;border-radius:5px;margin-inline-start:-4px">${ic('grid', 'i--sm')}</span><span class="hq-select-value" style="font-weight:600">Larkspur Tea Co.</span>${ic('chev-down', 'i--sm')}`, { cls: 'hq-select', attrs: 'role="combobox" aria-expanded="false"' })}</div>
        ${navRows([['home', 'Overview'], ['calendar', 'Calendar', true], ['image', 'Library', false, badge(24)], ['pencil', 'Composer'], ['db', 'Sources'], ['flask', 'Workbenches', false, badge(2, 'danger')], ['history', 'Run history']])}
      </aside>
      <main class="app-main" style="padding-inline-end:420px">
        <div class="app-head">
          <div><div class="hq-eyebrow">Content</div><h1>Calendar</h1><p class="hq-num">30 Nov – 6 Dec 2026 · 7 drafts planned · dates are editorial, nothing is posted from HQ</p></div>
        </div>
        <div class="row" style="justify-content:space-between">
          <div class="row" style="gap:6px">${ibtn('chev-left', 'Previous week', 'secondary')}${btn('Today', 'secondary')}${ibtn('chev-right', 'Next week', 'secondary')}</div>
          <div class="row" style="gap:6px">${tchip('LinkedIn', { on: true })}${tchip('Instagram', { on: true })}${tchip('Article', { on: true })}${tchip('General')}</div>
        </div>
        <div class="so-week" style="grid-template-columns:repeat(5,minmax(0,1fr)) 62px">
          ${day('Mon', 30, post({ ch: 'LinkedIn', hue: 'blue', at: '09:00', title: 'Sourdough starter open day', tone: 'success', state: 'Ready' }))}
          ${day('Tue', 1, post({ ch: 'Instagram', hue: 'pink', at: '09:30', title: 'Oolong blend tasting notes', tone: 'neutral', state: 'Draft', sel: true }) + post({ ch: 'Article', hue: 'amber', at: '14:00', title: 'Steeping times guide', tone: 'warning', state: 'In review' }), { today: true })}
          ${day('Wed', 2, post({ ch: 'General', hue: 'grey', at: '11:00', title: 'Winter gift tins teaser', tone: 'neutral', state: 'Draft' }))}
          ${day('Thu', 3, `<div class="hq-ghost dz-add" style="min-height:74px" role="button" tabindex="0">${ic('plus')}<span class="hq-meta">Plan a post</span></div>`)}
          ${day('Fri', 4, post({ ch: 'LinkedIn', hue: 'blue', at: '08:15', title: 'Atlas Weekend Market stall', tone: 'success', state: 'Ready' }) + post({ ch: 'Instagram', hue: 'pink', at: '16:40', title: 'Stall map reel', tone: 'neutral', state: 'Draft' }))}
          <div class="so-day hq-well" style="justify-items:center"><div class="so-day-head" style="display:grid;justify-items:center;gap:0"><b>5–6</b><span>Sat Sun</span></div>${badge(1)}<span class="hq-meta" style="writing-mode:vertical-rl;margin-top:6px">1 planned</span></div>
        </div>
        <div class="so-panels">
          <section class="hq-panel hq-panel--flush">
            <div class="hq-panel-header"><h3 class="hq-panel-title">Needs attention</h3>${badge(2, 'danger')}</div>
            <ul class="hq-panel-rows">
              ${runRow('danger', 'alert', 'SEO workbench', 'Packet 1 has no sources', status('danger', 'Failed'))}
              ${runRow('warning', 'clock', 'Reddit opportunities', 'Service restarted mid-run', status('warning', 'Interrupted'))}
            </ul>
          </section>
          <section class="hq-panel hq-panel--flush">
            <div class="hq-panel-header"><h3 class="hq-panel-title">Recent runs</h3>${btn('All runs', 'ghost', { size: 'sm', end: ic('arrow-right', 'i--sm') })}</div>
            <ul class="hq-panel-rows">
              ${runRow('accent', 'flask', 'Competitor scan', '<span class="hq-progress" style="--v:62%;margin-top:5px;display:block"><i></i></span>', status('running', 'Running'))}
              ${runRow('', 'inbox', 'Signal inbox', 'Waiting for a free worker', status('queued', 'Queued'))}
            </ul>
          </section>
        </div>
      </main>
      <aside class="hq-sheet" style="width:396px" aria-label="Edit draft">
        <div class="hq-sheet-head"><span class="hq-tile hq-tile--accent">${ic('pencil')}</span><h2 class="hq-sheet-title">Edit draft</h2>${save('saving', 'Saving…')}${ibtn('x', 'Close', 'ghost', { size: 'sm' })}</div>
        <div class="hq-sheet-body">
          ${field('Channel', seg([['LinkedIn'], ['Instagram', true], ['Article'], ['General']], { style: 'display:grid;grid-template-columns:repeat(4,1fr)', label: 'Channel' }))}
          ${field('Title', input('<span>Oolong blend tasting notes</span>'), { req: true })}
          ${field('Post text', input('<span>Three steeps, three moods. Our autumn oolong opens with roasted chestnut, turns to stone fruit on the second pour and finishes like warm honey. Tasting cards are in every tin this month.</span>', { cls: 'hq-input--area', style: 'min-height:104px' }), { opt: '<span class="hq-num">212 / 2,200</span>' })}
          <div class="row" style="flex-wrap:nowrap;align-items:start">
            ${field('Planned for', input(`${ic('calendar')}<span class="hq-num">Tue 1 Dec 2026</span>`), { style: 'flex:1.5' })}
            ${field('Time', input('<span class="hq-num">09:30</span>', { attrs: 'aria-invalid="true"' }), { style: 'flex:1', error: 'Already past today' })}
          </div>
          ${field('Tags', input(`<span class="hq-combo-tokens">${chip('#oolong <button type="button" class="hq-chip-x" aria-label="Remove oolong">' + ic('x') + '</button>')}${chip('#tasting <button type="button" class="hq-chip-x" aria-label="Remove tasting">' + ic('x') + '</button>')}<span class="hq-placeholder">Add a tag</span></span>${ic('chev-down', 'i--sm')}`, { cls: 'hq-select', style: 'height:auto' }))}
          <div class="col" style="gap:2px">
            ${choice('check', 'Attach image from Library', { on: true, small: 'oolong-flatlay-03.png · 1080×1350' })}
            ${choice('switch', 'Needs review before ready')}
          </div>
          <div class="hq-notice hq-notice--info">${ic('info')}<div class="hq-notice-text"><span class="hq-notice-title">Drafts are editorial only</span><span class="hq-notice-description">HQ never posts. Mark ready when the text is final.</span></div></div>
        </div>
        <div class="hq-sheet-foot">${btn('Discard', 'ghost', { cls: 'hq-start', attrs: 'style="margin-inline-end:auto"' })}${btn('Save draft', 'secondary')}${btn('Mark ready', 'primary', { icon: 'check' })}</div>
      </aside>
    </div>`) });

  /* ---------- Work: status board with a drag in progress ---------- */
  const wcard = (o) => `
    <article class="hq-card hq-card--interactive wk-card${o.cls ? ` ${o.cls}` : ''}" tabindex="0"${o.attrs ? ` ${o.attrs}` : ''}>
      <h4 class="hq-card-title">${ic(o.icon, 'i--sm')}<span>${o.title}</span></h4>
      <div class="hq-card-row">${o.chips}</div>
      ${o.foot ? `<div class="hq-card-row" style="gap:10px">${o.foot}</div>` : ''}
    </article>`;
  const why = { need: chip('Need', { hue: 'coral' }), want: chip('Want', { hue: 'teal' }), exploring: chip('Exploring', { hue: 'violet' }) };
  const col = (tone, name, n, cards, sub = '') => `
    <section class="wk-col hq-well" aria-label="${name}">
      <header class="wk-col-head"><span class="hq-status hq-status--${tone}"><span class="hq-status-shape"></span></span><span>${name}</span>${badge(n)}${ibtn('plus', `Add to ${name}`, 'ghost', { size: 'sm' })}${ibtn('more', `${name} options`, 'ghost', { size: 'sm' })}</header>
      ${sub}${cards}
    </section>`;
  const area = (a, extra = '') => `${extra}<span class="wk-area">${a}</span>`;
  const checks = (t) => `<span class="row hq-meta" style="gap:4px">${ic('checklist', 'i--sm')}${t}</span>`;
  G.boards.push({ id: 'work', title: 'Work · status board', sub: 'Sunken columns, raised cards, palette-aware hue chips, a drag lifted over its drop slot, capture toast.', html: () => app(['Work', 'Status board'], 'Work', `
    <div class="app-bar">
      <span class="app-bar-title">Work</span>
      ${tabs([[`${ic('clock', 'i--sm')}Glance`], [`${ic('board', 'i--sm')}Board`, true], [`${ic('list', 'i--sm')}List`], [`${ic('calendar', 'i--sm')}Calendar`], ['Timeline'], [`Review ${badge(10)}`]], { label: 'Work views' })}
      <span class="app-bar-end">${status('info', 'Sample data', 'not set up', true)}${btn('Keyboard', 'ghost', { size: 'sm', end: `<span class="hq-btn-kbd">?</span>` })}</span>
    </div>
    <div class="app-body">
      <aside class="app-side">
        <div class="hq-eyebrow">Saved views</div>
        ${navRows([['flag', 'This week', true, badge(9)], ['clock', 'Waiting on weather', false, badge(3)], ['bulb', 'Someday', false, badge(6)]])}
        <div class="hq-eyebrow" style="margin-top:8px">Why</div>
        <div class="row" style="gap:6px;padding:0 8px 4px">${tchip('Need', { on: true })}${tchip('Want', { on: true })}${tchip('Exploring')}</div>
        <div class="hq-eyebrow" style="margin-top:8px">Horizon</div>
        <div class="row" style="gap:6px;padding:0 8px 4px">${tchip('Now', { on: true })}${tchip('Soon', { on: true })}${tchip('Later')}${tchip('Someday')}</div>
        <div class="hq-eyebrow" style="margin-top:8px">Areas</div>
        <div class="col" style="gap:0;padding:0 8px">${choice('check', 'Garden', { on: true })}${choice('check', 'Kitchen', { on: true })}${choice('check', 'Market', { on: true })}${choice('check', 'Home')}</div>
      </aside>
      <main class="app-main">
        <div class="row" style="flex-wrap:nowrap">
          ${input(`${ic('plus')}<span class="hq-placeholder">Capture to Inbox…</span><span class="hq-input-count">${kbd('N')}</span>`, { style: 'flex:1;min-height:36px' })}
          ${input(`${ic('search')}<span class="hq-placeholder">Search planning</span>`, { style: 'width:220px;min-height:36px' })}
          ${input(`<span class="hq-muted">Kind</span><span class="hq-select-value">Any</span>${ic('chev-down', 'i--sm')}`, { cls: 'hq-select', style: 'width:128px;min-height:36px' })}
          ${btn(`Filters ${badge(5, 'accent')}`, 'secondary', { icon: 'filter', size: 'lg' })}
        </div>
        <div class="app-head">
          <div><h1>Status board</h1><p class="hq-num"><b style="color:var(--hq-text);font-weight:600">14 cards</b> · planner items aren't project-scoped · showing all planning</p></div>
          <div class="app-head-actions">${save('saved', 'Saved 10:52')}${seg([['Compact'], ['Default', true], ['Roomy']], { cls: 'hq-seg--sm', label: 'Density' })}</div>
        </div>
        <div class="wk-cols" style="grid-template-columns:repeat(4,252px) 48px">
          ${col('neutral', 'Inbox', 2,
            wcard({ icon: 'pencil', title: 'Order seed potatoes', chips: chip('Captured 10:51', { cls: 'hq-num', icon: 'clock' }), foot: area('Garden') }) +
            wcard({ icon: 'bulb', title: 'Stall signage ideas', chips: why.exploring + chip('Someday') }),
            '<p class="hq-meta" style="margin:0;padding:0 6px">Captured, not yet sorted</p>')}
          ${col('warning', 'Considering', 3,
            wcard({ icon: 'folder', title: 'Draft the spring market stall list', chips: why.exploring + chip('Later') + chip('Q2 2027', { hue: 'cyan', icon: 'target', cls: 'hq-chip--coarse hq-num' }), foot: `<span class="row hq-meta" style="gap:4px">${ic('link', 'i--sm')}1</span>` + area('Market') }) +
            wcard({ icon: 'flag', title: 'Sing at the winter fair', cls: 'is-pending', chips: chip('Want') + chip('Now') + chip('Dec 3 · 6 PM', { cls: 'hq-num' }), attrs: 'aria-grabbed="true"' }) +
            wcard({ icon: 'bulb', title: 'Plan a stargazing night', chips: why.exploring + chip('Someday') + chip('Dec 21', { hue: 'amber', icon: 'flag', cls: 'hq-num' }) }))}
          ${col('info', 'Next', 4,
            wcard({ icon: 'flag', title: 'Learn three bread recipes', chips: why.want + chip('Soon') + chip('Wk of Dec 14', { hue: 'cyan', icon: 'target', cls: 'hq-chip--coarse hq-num' }), foot: area('Kitchen') }) +
            '<div class="hq-dropslot" style="height:88px" aria-label="Drop here"></div>' +
            wcard({ icon: 'flag', title: 'Walk the coastal path end to end', chips: why.want + chip('Now') + chip('Jun 19 2027', { hue: 'cyan', icon: 'target', cls: 'hq-num' }) }) +
            wcard({ icon: 'pencil', title: 'Return the seed-swap tray', chips: why.need + chip('Soon') + chip('Overdue · Nov 29', { tone: 'danger', icon: 'flag', cls: 'hq-num' }), foot: area('Garden') }))}
          ${col('success', 'Active', 2,
            wcard({ icon: 'pencil', title: 'Repaint the garden shed', chips: why.need + chip('Now') + chip('Dec 4', { hue: 'amber', icon: 'flag', cls: 'hq-num' }) + chip('High', { tone: 'danger', icon: 'arrow-up' }), foot: checks('1/2') + area('Home') }) +
            wcard({ icon: 'folder', title: 'Finish the patchwork quilt', chips: why.want + chip('Now') + chip('Feb 2027', { hue: 'cyan', icon: 'target', cls: 'hq-chip--coarse hq-num' }), foot: checks('0/1') + area('Home') }))}
          <section class="wk-col hq-well" aria-label="On hold, collapsed, 1 card" style="justify-items:center;padding:12px 0 8px;gap:8px">
            <span class="hq-status hq-status--unavailable"><span class="hq-status-shape"></span></span>${badge(1)}
            <span style="writing-mode:vertical-rl;font:var(--hq-type-body-strong)">On hold</span>
            ${ibtn('chev-right', 'Expand On hold', 'ghost', { size: 'sm' })}
          </section>
        </div>
        <div class="wk-drag" style="left:520px;top:300px;width:236px">
          ${wcard({ icon: 'flag', title: 'Sing at the winter fair', cls: 'is-dragging', chips: why.want + chip('Now') + chip('Dec 3 · 6 PM', { hue: 'violet', icon: 'calendar', cls: 'hq-num' }) })}
        </div>
        <div class="app-toasts" style="width:372px">${toast({ icon: 'inbox', title: 'Captured to Inbox', desc: 'Order seed potatoes · Garden', action: 'Undo', actionKbd: 'Ctrl Z', timer: true })}</div>
      </main>
    </div>`) });
})();
