/* Quiet Frame — component/state sheet (?screen=sheets) and motion lab (?screen=motion). Synthetic content only. */
(function () {
  'use strict';
  const mod = () => 'Ctrl';
  window.QFSheets = function (app) {
    const { ic, shape, st, kbd, ring, cap } = window.QF;
    document.body.classList.add('qs-body');
    const ri = (label, icon, state, extra = '') => `<div class="qs-cell"><div class="qs-railcell"><button type="button" class="qf-ri ${state === 'hover' ? 'is-hover' : ''} ${state === 'press' ? 'is-press' : ''} ${state === 'focus' ? 'is-focus' : ''}" ${state === 'selected' ? 'aria-current="page"' : ''}>${state === 'selected' ? '<span class="qs-pill"></span>' : ''}<span class="qf-ri-icon">${ic(icon)}${extra}</span><span class="qf-ri-label">${label}</span></button></div><small>${state}</small></div>`;
    const row = (label, icon, opts = {}) => `<button type="button" class="qf-row ${opts.cls || ''}" ${opts.current ? 'aria-current="page"' : ''} ${opts.disabled ? 'aria-disabled="true"' : ''}>${opts.lead || ic(icon)}<span class="qf-row-label">${label}</span>${opts.trail || ''}</button>`;
    const tb = (platform, crumbs, opts = {}) => `<div class="qs-tb qf" data-platform="${platform}" style="--qf-rail-w:64px"><header class="qf-titlebar" style="grid-column:1/-1">
      <div class="qf-tb-start">${platform === 'mac' ? '<div class="qf-traffic"><i></i><i></i><i></i></div>' : '<div class="qf-brand"><span class="qf-mark">HQ</span></div>'}${opts.ret ? `<button type="button" class="qf-return">${ic('chevL', 'qf-ic--sm')}<span>Back to ${opts.ret}</span></button>` : ''}<nav class="qf-crumbs">${crumbs.map((c, i) => (i ? `<svg class="qf-crumb-sep" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"><path d="m9.5 6 6 6-6 6"/></svg>` : '') + `<span class="qf-crumb" ${i === crumbs.length - 1 ? 'aria-current="location"' : ''}>${i === 0 ? ic(c[1]) : ''}<span>${c[0]}</span></span>`).join('')}</nav></div>
      <span class="qf-search" style="width:${opts.searchW || 240}px">${ic('search', 'qf-ic--sm')}<span>Search or jump to…</span>${opts.noKeys ? '' : kbd(platform === 'mac' ? '⌘' : 'Ctrl', 'K')}</span>
      <div class="qf-tb-end">${platform === 'win' ? '<div class="qf-caption"><span><svg viewBox="0 0 10 10"><path d="M0 5h10"/></svg></span><span><svg viewBox="0 0 10 10"><rect x=".5" y=".5" width="9" height="9"/></svg></span><span><svg viewBox="0 0 10 10"><path d="M0 0l10 10M10 0 0 10"/></svg></span></div>' : ''}</div></header></div>`;
    app.innerHTML = `<div class="qs" data-hq-chrome>
      <header class="qs-head"><h1>Quiet Frame · components and states</h1><span>Places are filled · values are raised · status is shape + word</span></header>
      <div class="qs-grid">
        <section class="qs-panel qs-a-rail"><h2>Domain rail</h2>
          <div class="qs-cells">${ri('Design', 'design', 'default')}${ri('Social', 'social', 'hover')}${ri('Work', 'work', 'press')}${ri('Work', 'work', 'selected')}${ri('Wiki', 'wiki', 'focus')}${ri('Wiki', 'wiki', 'indexing', `<span class="qf-pip"><span class="qf-st qf-st--info">${shape('arc')}</span></span>`)}${ri('Work', 'work', 'offline', `<span class="qf-pip"><span class="qf-st qf-st--warn">${shape('warn')}</span></span>`)}</div>
          <h3>Footer</h3>
          <div class="qs-cells">
            <div class="qs-cell"><div class="qs-railcell"><button type="button" class="qf-rf">${ring(2, 5)}</button></div><small>setup 2/5</small></div>
            <div class="qs-cell"><div class="qs-railcell"><button type="button" class="qf-rf" aria-expanded="true" style="background:var(--hq-rail-item-bg-hover)">${ring(4, 5)}</button></div><small>open</small></div>
            <div class="qs-cell"><div class="qs-railcell"><button type="button" class="qf-rf"><svg class="qf-ring" viewBox="0 0 20 20"><circle cx="10" cy="10" r="8" style="fill:var(--hq-success);stroke:none"/><path d="m6.5 10.2 2.4 2.4 4.6-4.8" fill="none" stroke="#fff" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg></button></div><small>done → leaves</small></div>
            <div class="qs-cell"><div class="qs-railcell"><button type="button" class="qf-rf"><span class="qf-pips">${['ring', 'ring', 'arc'].map((s, i) => `<span class="qf-st qf-st--${i === 2 ? 'info' : 'idle'}">${shape(s)}</span>`).join('')}</span></button></div><small>sources</small></div>
            <div class="qs-cell"><div class="qs-railcell"><button type="button" class="qf-rf"><span class="qf-pips">${['ok', 'warn', 'ok'].map((s, i) => `<span class="qf-st qf-st--${i === 1 ? 'warn' : 'ok'}">${shape(s)}</span>`).join('')}</span></button></div><small>one offline</small></div>
            <div class="qs-cell"><div class="qs-railcell"><button type="button" class="qf-rf" aria-current="page"><span class="qs-pill" style="height:36px"></span>${ic('settings')}</button></div><small>settings open</small></div>
          </div>
          <h3>Expanded (208 px, drag or double-click the edge)</h3>
          <div class="qs-exp qf is-rail-expanded"><div class="qf-rail" style="position:relative;padding:6px 8px"><nav>
            <button type="button" class="qf-ri"><span class="qf-ri-icon">${ic('design')}</span><span class="qf-ri-label">Design</span><span class="qf-ri-trail"></span></button>
            <button type="button" class="qf-ri is-hover"><span class="qf-ri-icon">${ic('social')}</span><span class="qf-ri-label">Social</span><span class="qf-ri-trail"><span>Sample</span>${kbd('Ctrl', '2')}</span></button>
            <button type="button" class="qf-ri" aria-current="page"><span class="qs-pill"></span><span class="qf-ri-icon">${ic('work')}</span><span class="qf-ri-label">Work</span><span class="qf-ri-trail"><span>Sample</span></span></button>
            <button type="button" class="qf-ri"><span class="qf-ri-icon">${ic('wiki')}</span><span class="qf-ri-label">Wiki</span><span class="qf-ri-trail"><span class="qf-st qf-st--info">${shape('arc')}<span>Indexing</span></span></span></button></nav>
            <div class="qf-rail-foot" style="margin-top:10px"><button type="button" class="qf-rf">${ring(2, 5)}<span class="qf-rf-label">Getting started</span><span class="qf-rf-trail">2 of 5</span></button>
            <button type="button" class="qf-rf">${ic('source')}<span class="qf-rf-label">Sources</span><span class="qf-rf-trail"><span class="qf-pips">${['ring', 'ring', 'arc'].map((s, i) => `<span class="qf-st qf-st--${i === 2 ? 'info' : 'idle'}">${shape(s)}</span>`).join('')}</span></span></button></div></div></div>
        </section>
        <section class="qs-panel qs-a-side"><h2>Secondary sidebar</h2>
          <div class="qs-side"><div class="qf-side-head" style="padding:0"><button type="button" class="qf-scope"><span class="qf-scope-tile">LT</span><span class="qf-scope-text"><span class="qf-scope-kind">Project</span><span class="qf-scope-name">Larkspur Tea Co.</span></span>${ic('chevUD', 'chev')}</button><button type="button" class="qf-iconbtn">${ic('sidebar')}</button></div>
            <div class="qs-rows">
              <div class="qs-lab">group, expanded (chevron on hover)</div><button type="button" class="qf-group-head" style="color:var(--hq-text-muted)">Review ${ic('chevD').replace('class="qf-ic ', 'style="opacity:1" class="qf-ic ')}</button>
              <div class="qs-lab">default · count</div>${row('Annotations', 'note', { trail: '<span class="qf-count">3</span>' })}
              <div class="qs-lab">hover</div>${row('Taste', 'heart', { cls: 'is-hover' })}
              <div class="qs-lab">contains current · child selected</div>${row('Compare', 'compare', { cls: 'qf-row--contains' })}<div style="position:relative">${row('Before / after', '', { cls: 'qf-row--child', current: true, lead: '<span class="qs-pill"></span>' })}</div>
              <div class="qs-lab">selected (filled, bold)</div><div style="position:relative">${row('Status board', 'work', { current: true, lead: `<span class="qs-pill"></span>${ic('work')}`, trail: '<span class="qf-count">14</span>' })}</div>
              <div class="qs-lab">focus-visible</div>${row('By date', 'bydate', { cls: 'is-focus' })}
              <div class="qs-lab">status lead · count</div>${row('App Development', '', { lead: `<svg class="qf-dot" viewBox="0 0 10 10" style="color:var(--hq-info)">${window.QF.SH.arc}</svg>`, trail: '<span class="qf-count">4</span>' })}
              <div class="qs-lab">attention marker (shape + hidden words)</div>${row('Local Wiki', 'wiki', { trail: `<span class="qf-st qf-st--info">${shape('arc', 'qf-attn')}</span>` })}
              <div class="qs-lab">not available yet</div>${row('Channels & accounts', 'channels', { disabled: true, trail: '<span class="qf-tag">Later</span>' })}
              <div class="qs-lab">group, collapsed</div><button type="button" class="qf-group-head">Requests ${ic('chevD').replace('class="qf-ic ', 'style="opacity:1;rotate:-90deg" class="qf-ic ')}</button>
            </div></div>
        </section>
        <section class="qs-panel qs-a-tb"><h2>Title bar (40 px · drag region · controls are no-drag)</h2>
          <div class="qs-lab">macOS · 78 px traffic-light inset · crumb aligns with the sheet</div>${tb('mac', [['Design', 'design'], ['Review'], ['Compare']], { searchW: 224 })}
          <div class="qs-lab">Windows · HQ mark over the rail · 138 px caption-button reserve (titleBarOverlay)</div>${tb('win', [['Work', 'work'], ['Status board']], { ret: 'Social', searchW: 224 })}
          <div class="qs-lab">Linux / browser · narrow (760 px): crumb keeps the domain, search drops its keys</div>${tb('other', [['Settings', 'settings']], { ret: 'Wiki', searchW: 176, noKeys: true })}
        </section>
        <section class="qs-panel qs-a-head"><h2>Page head (44 px)</h2>
          <div class="qs-head44"><div class="qf-seg" data-ready><span class="qf-seg-thumb" style="--seg-x:47px;--seg-w:94px;left:2px"></span><button type="button" role="tab">Strip</button><button type="button" role="tab" aria-selected="true">Before / after</button><button type="button" role="tab">Swipe stage</button></div><span class="qf-spacer"></span><button type="button" class="qf-iconbtn" aria-pressed="true">${ic('inspector')}</button></div>
          <div class="qs-head44"><button type="button" class="qf-iconbtn">${ic('sidebar')}</button><span class="qf-head-sep"></span><button type="button" class="qf-field">Kind <b>Any</b>${ic('chevD')}</button><span class="qf-spacer"></span><button type="button" class="qf-btn qf-btn--primary">${ic('plus', 'qf-ic--sm')}New draft</button></div>
          <div class="qs-head44"><button type="button" class="qf-trigger" aria-expanded="false">${ic('sidebar')}<span>Status board</span>${ic('chevD', 'chev')}</button><span class="qf-head-sep"></span><button type="button" class="qf-iconbtn">${ic('plus')}</button><span class="qf-spacer"></span><button type="button" class="qf-iconbtn">${ic('more')}</button></div>
          <div class="qs-lab" style="margin-top:6px">collapsed sidebar → toggle leads · narrow → section trigger opens the flyout</div>
        </section>
        <section class="qs-panel qs-a-status"><h2>Status: shape + word</h2>
          <div class="qs-status">${[['ok', 'ok', 'Ready', 'Connected; data is live'], ['ring', 'idle', 'Sample data', 'Not set up; showing samples'], ['arc', 'info', 'Indexing', 'Checking or indexing now'], ['half', 'warn', 'Stale', 'Interrupted or out of date'], ['warn', 'warn', 'Unreachable', 'Set up, but cannot connect'], ['bad', 'bad', 'Failed', 'Last attempt failed; act'], ['none', 'idle', 'Not available', 'Arrives in a later release']].map(([s, t, w, d]) => `<div>${st(s, t, w, true)}<small>${d}</small></div>`).join('')}</div>
        </section>
        <section class="qs-panel qs-a-split"><h2>Splitter and collapse</h2>
          <div class="qs-splits">
            <div><div class="qs-split"><i></i></div><small>idle · hairline</small></div>
            <div><div class="qs-split is-intent"><i></i></div><small>hover 300 ms · accent</small></div>
            <div><div class="qs-split is-drag"><i></i><span>216</span></div><small>dragging · live width</small></div>
            <div><div class="qs-split is-snap"><i></i><span>Hide</span></div><small>&lt; 152 px · snaps shut</small></div>
            <div><div class="qs-split is-grip"><b>${ic('chevR')}</b></div><small>collapsed · grip + peek</small></div>
          </div>
        </section>
        <section class="qs-panel qs-a-pal"><h2>Palette rows and keys</h2>
          <div class="qs-pal">
            <div class="qf-pal-filters" style="border:0;padding:0 0 8px"><button type="button" class="qf-filter" aria-selected="true">All <span class="n">16</span></button><button type="button" class="qf-filter">Actions <span class="n">2</span></button><button type="button" class="qf-filter">Wiki <span class="n">3</span></button></div>
            <div class="qf-opt" aria-selected="true"><span class="qf-opt-icon">${ic('compare')}</span><span class="qf-opt-main"><span class="qf-opt-title"><mark>Comp</mark>are</span><span class="qf-opt-detail">Design › Review</span></span><span class="qf-opt-trail"><span class="qf-verb">Go ${kbd('↵')}</span></span></div>
            <div class="qf-opt"><span class="qf-opt-icon">${ic('sidebar')}</span><span class="qf-opt-main"><span class="qf-opt-title">Toggle sidebar</span><span class="qf-opt-detail">View</span></span><span class="qf-opt-trail">${kbd('Ctrl', '\\')}</span></div>
            <div class="qf-opt qf-opt--two"><span class="qf-opt-icon">${ic('page')}</span><span class="qf-opt-main"><span class="qf-opt-title"><mark>Comp</mark>onent checklist</span><span class="qf-opt-snip">BusinessLessons · keep a <mark>comp</mark>onent checklist for every stall…</span></span><span class="qf-opt-trail"><span class="qf-when">12 min</span></span></div>
            <div class="qs-keys"><span>${kbd('Ctrl', 'K')}</span><span>${kbd('⌘', 'K')}</span><span>${kbd('↵')}</span><span class="qf-badge" style="position:static;animation:none">Ctrl 3</span><span class="qf-badge" style="position:static;animation:none">${cap('⌘')} ,</span></div>
          </div>
        </section>
      </div></div>`;
  };

  window.QFMotion = function (app) {
    const { ic, shape, kbd, ring, cap } = window.QF;
    document.body.classList.add('qs-body');
    const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches || document.documentElement.dataset.hqMotion === 'reduce';
    const still = new URLSearchParams(location.search).has('still');
    const tile = (id, title, spec, inner) => `<section class="qm-tile" data-demo="${id}"><div class="qm-stage">${inner}</div><h3>${title}</h3><p>${spec}</p></section>`;
    const sk = (w, h = 6) => `<i class="qm-sk" style="width:${w};height:${h}px"></i>`;
    const miniFrame = (extra = '') => `<div class="qm-frame ${extra}"><div class="qm-rail"><span class="qm-rpill"></span>${[0, 1, 2, 3].map(i => `<b data-i="${i}"></b>`).join('')}<b class="qm-gear" data-i="g"></b></div><div class="qm-sheet"><div class="qm-side"><div class="qm-side-in">${sk('70%', 7)}${sk('86%')}${sk('64%')}${sk('78%')}${sk('58%')}</div></div><div class="qm-page"><div class="qm-crumb"><span>Work</span></div><div class="qm-page-in">${sk('46%', 10)}${sk('90%')}${sk('80%')}<div class="qm-cards"><i></i><i></i><i></i></div></div></div></div></div>`;
    app.innerHTML = `<div class="qs qm"><header class="qs-head"><h1>Quiet Frame · motion lab</h1><span>${reduce ? 'Reduced motion is on: every tile holds its end state.' : still ? 'Still frame: each tile shows its end state. Open the gallery to watch them loop with the real tokens.' : 'Each tile loops one transition with the real duration and easing tokens.'}</span></header><div class="qm-grid">
      ${tile('rail', 'Domain switch · rail pill', 'translate 240 ms spring · icon settle 0.88→1 · label weight', `<div class="qm-railbig"><span class="qm-rpill2"></span>${['design', 'social', 'work', 'wiki'].map((d, i) => `<button type="button" class="qf-ri" data-i="${i}"><span class="qf-ri-icon">${ic(d)}</span><span class="qf-ri-label">${d[0].toUpperCase() + d.slice(1)}</span></button>`).join('')}</div>`)}
      ${tile('swap', 'Domain switch · content', 'sidebar swap 160 ms (4 px rise) · page rise 240 ms, 40 ms later · crumb roll', miniFrame())}
      ${tile('settings', 'Settings enter / return', 'deeper: in from the right 12 px, 240 ms enter · back: in from the left, page fades without rise', miniFrame('is-settings'))}
      ${tile('side', 'Section switch', 'filled pill 240 ms spring · page cross-fade 160 ms, no rise (a sibling, not a new place)', `<div class="qm-list"><span class="qm-spill"></span>${['Glance', 'List', 'Calendar', 'Review', 'Status board'].map((l, i) => `<button type="button" class="qf-row" data-i="${i}">${ic(['clock', 'list', 'calendar', 'check', 'work'][i])}<span class="qf-row-label">${l}</span></button>`).join('')}</div>`)}
      ${tile('palette', 'Command palette open / close', 'scrim fade 160 ms · panel 6 px drop + 0.98→1 scale, 240 ms spring · close 90 ms exit', `<div class="qm-palhost"><div class="qm-scrim"></div><div class="qm-pal"><div class="qm-pal-in">${ic('search')}<span>Search HQ, jump to a place…</span></div>${[0, 1, 2, 3].map(i => `<div class="qm-pal-row ${i === 0 ? 'is-on' : ''}">${sk(['48%', '62%', '40%', '55%'][i], 6)}</div>`).join('')}</div></div>`)}
      ${tile('collapse', 'Sidebar collapse / restore', 'grid column 240 ms standard · content clips, never reflows · grip slides in after 300 ms intent', `<div class="qm-col"><div class="qm-col-side">${sk('70%', 7)}${sk('86%')}${sk('64%')}${sk('78%')}</div><div class="qm-col-page"><span class="qm-grip">${ic('chevR')}</span>${sk('50%', 10)}${sk('86%')}${sk('70%')}</div></div>`)}
      ${tile('peek', 'Collapsed sidebar · edge peek', 'hover left edge 300 ms → overlay slides in 240 ms enter · leaves on pointer-out 160 ms', `<div class="qm-col is-collapsed"><div class="qm-col-page">${sk('50%', 10)}${sk('86%')}${sk('70%')}${sk('60%')}</div><div class="qm-peek">${sk('70%', 7)}${sk('86%')}${sk('64%')}${sk('78%')}</div></div>`)}
      ${tile('seg', 'View tabs', 'raised thumb · translate + width 240 ms spring · body cross-fade 160 ms', `<div class="qf-seg" data-ready style="margin:auto"><span class="qf-seg-thumb"></span>${['Strip', 'Before / after', 'Swipe', 'Matrix'].map((l, i) => `<button type="button" role="tab" data-i="${i}">${l}</button>`).join('')}</div>`)}
      ${tile('chords', `Hold Ctrl / ${cap('⌘')} · shortcut reveal`, 'after 450 ms hold · badges scale 0.85→1, 160 ms spring, 12 ms stagger · release fades 90 ms', `<div class="qm-chords"><div class="qm-crail">${['design', 'social', 'work', 'wiki'].map((d, i) => `<span>${ic(d)}<em class="qf-badge" style="position:absolute;--i:${i}">Ctrl ${i + 1}</em></span>`).join('')}</div><div class="qm-crows">${['Glance', 'List', 'Calendar'].map((l, i) => `<span>${l}<em class="qf-badge" style="position:absolute;right:6px;--i:${i + 4}">${i + 1}</em></span>`).join('')}</div></div>`)}
      ${tile('gs', 'Getting started in the rail', 'tick draws 240 ms · ring fills 360 ms · complete: ring becomes a check, then leaves the rail', `<div class="qm-gs"><div class="qm-gs-ring">${ring(2, 5, true)}</div><div class="qf-gs-item"><svg class="qf-tick" viewBox="0 0 18 18"><circle cx="9" cy="9" r="7.5"/><path d="m5.6 9.2 2.3 2.3 4.5-4.6"/></svg><div><b>Connect Work (Planner)</b><small>Work shows sample data until you do</small></div></div></div>`)}
      ${tile('pop', 'Rail footer popover', 'from the rail edge: 4 px slide + 0.98→1, 160 ms enter · Escape returns focus to the button', `<div class="qm-pophost"><div class="qm-prail"><button type="button" class="qf-rf">${ic('system')}</button></div><div class="qf-pop qm-pop" style="position:absolute;left:62px;bottom:14px;width:180px"><div class="qf-pop-h">Appearance</div><div class="qf-pop-row">${ic('light')}Light</div><div class="qf-pop-row">${ic('dark')}Dark</div><div class="qf-pop-row" aria-checked="true">${ic('system')}System</div></div></div>`)}
      ${tile('toast', 'Toast', 'rise 12 px + 0.98→1, 240 ms spring · success auto-dismisses after 4 s · failures stay', `<div class="qm-toasthost"><div class="qf-toast qm-toast" style="position:absolute"><span class="qf-st qf-st--ok">${shape('ok')}</span><div><b>Rechecked all data sources</b><small>2 of 3 still use sample data</small></div></div></div>`)}
    </div></div>`;
    if (reduce || still) { app.querySelector('.qm').classList.add('qm-still'); app.querySelectorAll('[data-demo]').forEach(t => t.classList.add('is-end')); placeStatic(); addEventListener('resize', placeStatic); requestAnimationFrame(placeStatic); setTimeout(placeStatic, 300); return; }
    placeStatic();
    const steps = {
      rail: (t, n) => { const k = n % 4; movePill(t.querySelector('.qm-railbig'), t.querySelector(`.qf-ri[data-i="${k}"]`), '.qm-rpill2'); t.querySelectorAll('.qf-ri').forEach(b => b.toggleAttribute('aria-current', Number(b.dataset.i) === k)); },
      side: (t, n) => { const k = [4, 0, 3, 1][n % 4]; const list = t.querySelector('.qm-list'); const b = t.querySelector(`.qf-row[data-i="${k}"]`); list.style.setProperty('--y', `${b.offsetTop}px`); t.querySelectorAll('.qf-row').forEach(r => r.toggleAttribute('aria-current', r === b)); },
      swap: (t, n) => { const f = t.querySelector('.qm-frame'); const k = n % 4; moveRail(f, k); replay(f.querySelector('.qm-side-in'), 'qf-swap-in'); replay(f.querySelector('.qm-page-in'), 'qf-rise-in'); const c = f.querySelector('.qm-crumb span'); c.textContent = ['Design', 'Social', 'Work', 'Wiki'][k]; replay(c, 'qf-roll'); },
      settings: (t, n) => { const f = t.querySelector('.qm-frame'); const deeper = n % 2 === 0; moveRail(f, deeper ? 'g' : 2); f.classList.toggle('in-settings', deeper); replay(f.querySelector('.qm-side-in'), deeper ? 'qf-deeper-in' : 'qf-shallower-in'); replay(f.querySelector('.qm-page-in'), deeper ? 'qf-rise-in' : 'qf-fade-in'); const c = f.querySelector('.qm-crumb span'); c.textContent = deeper ? 'Settings' : 'Work'; replay(c, 'qf-roll'); },
      palette: (t, n) => t.querySelector('.qm-palhost').classList.toggle('is-open', n % 2 === 0),
      collapse: (t, n) => t.querySelector('.qm-col').classList.toggle('is-collapsed', n % 2 === 0),
      peek: (t, n) => t.querySelector('.qm-col').classList.toggle('is-peek', n % 2 === 0),
      seg: (t, n) => { const k = [1, 3, 0, 2][n % 4]; const s = t.querySelector('.qf-seg'); const b = s.querySelector(`[data-i="${k}"]`); s.querySelectorAll('button').forEach(x => x.setAttribute('aria-selected', String(x === b))); s.style.setProperty('--seg-x', `${b.offsetLeft - 2}px`); s.style.setProperty('--seg-w', `${b.offsetWidth}px`); },
      chords: (t, n) => t.querySelector('.qm-chords').classList.toggle('is-on', n % 2 === 0),
      gs: (t, n) => { const on = n % 2 === 0; t.querySelector('.qf-tick').toggleAttribute('data-done', on); const p = t.querySelector('.qf-ring .p'); const C = 2 * Math.PI * 7.5; p.setAttribute('stroke-dashoffset', (C * (1 - (on ? 3 : 2) / 5)).toFixed(2)); t.querySelector('.qf-ring text').textContent = on ? '3' : '2'; },
      pop: (t, n) => t.querySelector('.qm-pophost').classList.toggle('is-open', n % 2 === 0),
      toast: (t, n) => t.querySelector('.qm-toasthost').classList.toggle('is-open', n % 2 === 0),
    };
    let n = 0;
    const tick = () => { app.querySelectorAll('[data-demo]').forEach(t => { const f = steps[t.dataset.demo]; if (f) f(t, n); }); n++; };
    tick(); setInterval(tick, 1500);

    function replay(el, cls) { el.classList.remove('qf-swap-in', 'qf-rise-in', 'qf-deeper-in', 'qf-shallower-in', 'qf-fade-in', 'qf-roll'); void el.offsetWidth; el.classList.add(cls); }
    function movePill(host, target, sel) { const p = host.querySelector(sel); const h = host.getBoundingClientRect(), r = target.getBoundingClientRect(); p.style.translate = `${r.left - h.left}px ${r.top - h.top}px`; p.style.width = `${r.width}px`; p.style.height = `${r.height}px`; }
    function moveRail(f, k) { const rail = f.querySelector('.qm-rail'); const b = rail.querySelector(`[data-i="${k}"]`); rail.style.setProperty('--y', `${b.offsetTop}px`); }
    function placeStatic() {
      app.querySelectorAll('.qm-railbig').forEach(h => { const b = h.querySelector('.qf-ri[data-i="2"]'); b.setAttribute('aria-current', 'page'); movePill(h, b, '.qm-rpill2'); });
      app.querySelectorAll('.qm-frame').forEach(f => moveRail(f, f.classList.contains('is-settings') ? 'g' : 2));
      app.querySelectorAll('.qm-list').forEach(l => { const b = l.querySelector('.qf-row[data-i="4"]'); b.setAttribute('aria-current', 'page'); l.style.setProperty('--y', `${b.offsetTop}px`); });
      app.querySelectorAll('.qm-tile .qf-seg').forEach(s => { const b = s.querySelector('[data-i="1"]'); b.setAttribute('aria-selected', 'true'); s.style.setProperty('--seg-x', `${b.offsetLeft - 2}px`); s.style.setProperty('--seg-w', `${b.offsetWidth}px`); s.querySelector('.qf-seg-thumb').style.left = '2px'; });
      app.querySelectorAll('.is-end .qm-palhost, .is-end .qm-pophost, .is-end .qm-toasthost, .is-end .qm-chords').forEach(h => h.classList.add('is-open', 'is-on'));
      app.querySelectorAll('[data-demo="collapse"].is-end .qm-col').forEach(c => c.classList.add('is-collapsed'));
      app.querySelectorAll('[data-demo="peek"].is-end .qm-col').forEach(c => c.classList.add('is-peek'));
      app.querySelectorAll('[data-demo="settings"].is-end .qm-frame').forEach(f => { f.classList.add('in-settings'); moveRail(f, 'g'); f.querySelector('.qm-crumb span').textContent = 'Settings'; });
      app.querySelectorAll('[data-demo="swap"].is-end .qm-frame').forEach(f => { moveRail(f, 1); f.querySelector('.qm-crumb span').textContent = 'Social'; });
      app.querySelectorAll('[data-demo="gs"].is-end').forEach(t => { t.querySelector('.qf-tick').setAttribute('data-done', ''); const p = t.querySelector('.qf-ring .p'); p.setAttribute('stroke-dashoffset', (2 * Math.PI * 7.5 * (1 - 3 / 5)).toFixed(2)); t.querySelector('.qf-ring text').textContent = '3'; });
    }
  };
})();
