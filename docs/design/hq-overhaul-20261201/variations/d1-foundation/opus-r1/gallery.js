/* Tempered gallery script: URL params (?theme, ?palette, ?screen, ?density, ?motion), shared shell chrome,
   generated state sheets, live token readouts and motion replay. Mockup scaffolding only. */
(function () {
  'use strict';
  const q = new URLSearchParams(location.search);
  const theme = q.get('theme') === 'dark' ? 'dark' : 'light';
  const palette = ['graphite', 'slate', 'harbor', 'sage'].includes(q.get('palette')) ? q.get('palette') : 'graphite';
  const density = q.get('density') === 'compact' ? 'compact' : 'comfortable';
  const motion = q.get('motion') === 'reduce' ? 'reduce' : 'full';
  const screen = q.get('screen');
  const root = document.documentElement;
  root.dataset.theme = theme;
  root.dataset.palette = theme === 'dark' ? palette : 'base';
  if (density === 'compact') root.dataset.hqDensity = 'compact';
  if (motion === 'reduce') root.dataset.hqMotion = 'reduce';
  if (q.get('still') === '1') root.dataset.still = '1'; /* renders: entrance animations land on their end frame */

  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => [...el.querySelectorAll(s)];
  const ico = (id, cls = 'hq-ico') => `<svg class="${cls}"><use href="#${id}"/></svg>`;
  const h = (html) => { const t = document.createElement('template'); t.innerHTML = html.trim(); return t.content; };

  /* ------------------------------------------------------------ Items, titles, TOC, single-screen mode */
  const items = $$('.gx-item');
  items.forEach((it, i) => {
    const n = String(i + 1).padStart(2, '0');
    it.dataset.title = it.dataset.title.replace(/^\d+ · /, ''); /* one numbering: gallery order */
    it.querySelector('h2').innerHTML = `${n} · ${it.dataset.title}<a href="?screen=${it.dataset.screen}&theme=${theme}${theme === 'dark' ? '&palette=' + palette : ''}">open 1440×900 ↗</a>`;
    it.id = 's-' + it.dataset.screen;
    $('#toc').append(h(`<li><a href="#s-${it.dataset.screen}">${it.dataset.title}</a></li>`));
  });
  if (screen) {
    document.body.classList.add('single');
    const on = items.find((it) => it.dataset.screen === screen) || items[0];
    on.classList.add('is-on');
  }

  /* ------------------------------------------------------------ Shell chrome (title bar + rail) */
  $$('.app[data-domain]').forEach((app) => {
    const d = app.dataset.domain;
    const crumbs = app.dataset.crumbs.split('|');
    const crumbHtml = crumbs.map((c, i) => (i ? ico('i-chev-right') : '') + `<span${i === crumbs.length - 1 ? ' aria-current="page"' : ''}>${c}</span>`).join('');
    const tb = `<header class="tb">
      <span class="tb-brand">HQ</span>
      <span class="tb-proj"><span class="hq-eyebrow">Project</span><strong>Local projects</strong>${ico('i-chev-down')}</span>
      ${app.dataset.scope ? `<span class="hq-meta">${app.dataset.scope}</span>` : ''}
      <nav class="tb-crumbs" aria-label="Location">${crumbHtml}</nav>
      <span class="tb-sp"></span>
      <button class="hq-chip" style="height:24px"><span class="hq-status hq-status--info"><span class="hq-status-shape"></span></span>Sources${ico('i-chev-down')}</button>
      <span class="tb-search">${ico('i-search', 'hq-ico hq-ico--sm')}Search HQ<span class="hq-kbd">Ctrl K</span></span>
      <span class="tb-theme" role="radiogroup" aria-label="Appearance"><span class="${theme === 'light' ? 'on' : ''}">${ico('i-sun')}</span><span class="${theme === 'dark' ? 'on' : ''}">${ico('i-moon')}</span><span>${ico('i-monitor')}</span></span>
    </header>`;
    const rail = `<nav class="rail" aria-label="Domains">
      ${[['design', 'Design', 'i-design'], ['social', 'Social', 'i-social'], ['work', 'Work', 'i-work'], ['wiki', 'Wiki', 'i-wiki']].map(([k, l, i]) => `<a class="rail-i${k === d ? ' on' : ''}"${k === d ? ' aria-current="page"' : ''}>${ico(i)}${l}</a>`).join('')}
      <span class="rail-sp"></span><a class="rail-i" aria-label="Settings">${ico('i-gear')}</a></nav>`;
    app.prepend(h(tb + rail));
  });

  /* ------------------------------------------------------------ Colour helpers (live readouts) */
  function parseColor(s) {
    s = s.trim();
    let m = s.match(/^rgba?\(([^)]+)\)/);
    if (m) { const p = m[1].split(/[\s,\/]+/).filter(Boolean).map(Number); return [p[0], p[1], p[2], p[3] ?? 1]; }
    m = s.match(/^color\(srgb ([^)]+)\)/);
    if (m) { const p = m[1].split(/[\s\/]+/).filter(Boolean).map(Number); return [p[0] * 255, p[1] * 255, p[2] * 255, p[3] ?? 1]; }
    return [0, 0, 0, 1];
  }
  function probe(scope, token) {
    const el = document.createElement('i');
    el.style.cssText = `position:absolute;width:1px;height:1px;background-color:var(${token})`;
    scope.append(el);
    const c = parseColor(getComputedStyle(el).backgroundColor);
    el.remove();
    return c;
  }
  const over = (fg, bg) => [0, 1, 2].map((i) => fg[i] * fg[3] + bg[i] * (1 - fg[3])).concat(1);
  const lum = (c) => { const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(c[0]) + 0.7152 * f(c[1]) + 0.0722 * f(c[2]); };
  const ratio = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
  const hex = (c) => '#' + c.slice(0, 3).map((v) => Math.round(v).toString(16).padStart(2, '0')).join('').toUpperCase() + (c[3] < 0.999 ? ` ${Math.round(c[3] * 100)}%` : '');

  /* ------------------------------------------------------------ 1 Surfaces: five palette columns */
  const PALS = [
    ['base', 'light', 'Light', 'cool neutral'],
    ['graphite', 'dark', 'Warm Graphite', 'default dark'],
    ['slate', 'dark', 'Slate', 'cornflower'],
    ['harbor', 'dark', 'Harbor', 'teal'],
    ['sage', 'dark', 'Sage', 'pale lime'],
  ];
  const ROLES = [['canvas', '--hq-canvas'], ['nav', '--hq-nav'], ['surface', '--hq-surface'], ['raised', '--hq-surface-raised'], ['overlay', '--hq-surface-overlay'], ['sunken', '--hq-surface-sunken'], ['border', '--hq-border'], ['strong', '--hq-border-strong'], ['selected', '--hq-surface-selected'], ['accent', '--hq-accent'], ['focus', '--hq-focus'], ['shadow ink', '--hq-shadow-ink']];
  const palcols = $('#palcols');
  if (palcols) {
    PALS.forEach(([p, t, name, note]) => {
      palcols.append(h(`<div class="pal" data-theme="${t}" data-palette="${p}" data-hq-token-scope>
        <div class="pal-h"><span class="sw"></span><b>${name}</b><span class="hq-meta">${note}</span></div>
        <div class="ladder">
          <div class="l-nav"><i></i><i></i><i></i></div>
          <span class="lbl" style="left:42px;top:3px">canvas · nav</span>
          <div class="l-sheet"><span class="lbl" style="right:10px;top:8px">surface (sheet)</span>
            <div class="l-card"><span class="lbl" style="left:8px;top:6px">raised · e1</span><div class="l-well"></div><span class="lbl" style="left:8px;top:68px">sunken well</span></div></div>
          <div class="l-pop"><span class="lbl">overlay · e2</span><i></i><i></i><i></i></div>
        </div>
        <div class="elev-row">${['e0', 'e1', 'e2', 'e3', 'e4'].map((e) => `<div><span class="${e}"></span><span class="cap" style="width:auto;aspect-ratio:auto;background:none;box-shadow:none">${e}</span></div>`).join('')}</div>
        <div class="roles">${ROLES.map(([l, tok]) => `<span class="role"><i style="background:var(${tok})"></i>${l}<code data-tok="${tok}"></code></span>`).join('')}</div>
        <div class="mini-list"><div>Rest<small>row</small></div><div class="s-hover">Hover<small>overlay</small></div><div class="s-press">Pressed</div><div class="s-sel">Selected<small>fill · 600</small></div><div class="s-selh">Selected + hover</div><div class="s-focus">Keyboard focus</div></div>
        <div class="txt-row"><span>Text</span><span>Muted</span><span>Subtle</span><span>Disabled</span><span>Link</span></div>
        <div class="row" style="gap:5px">${[['success', 'Fresh'], ['warning', 'Stale'], ['danger', 'Failed'], ['info', 'Queued'], ['unknown', 'Unknown']].map(([tn, w]) => `<span class="hq-status hq-status--boxed hq-status--${tn}"><span class="hq-status-shape"></span><b class="hq-status-label">${w}</b></span>`).join('')}</div>
      </div>`));
    });
    requestAnimationFrame(() => $$('.pal', palcols).forEach((col) => $$('code[data-tok]', col).forEach((c) => { c.textContent = hex(probe(col, c.dataset.tok)).replace(/ .*/, ''); })));
  }

  /* ------------------------------------------------------------ 2 Status table with live contrast */
  const st = $('#statustable');
  if (st) {
    const rows = [
      ['success', 'Success', 'Published', 'Fresh', 'observed 2 min ago', '--hq-success', '--hq-success-soft', '--hq-success-edge'],
      ['warning', 'Warning', 'Stale', 'Stale', 'captured 9 Nov', '--hq-warning', '--hq-warning-soft', '--hq-warning-edge'],
      ['danger', 'Danger', 'Failed', 'Failed', 'packet 1 has no sources', '--hq-danger', '--hq-danger-soft', '--hq-danger-edge'],
      ['info', 'Info', 'Queued', 'Queued', 'position 2', '--hq-info', '--hq-info-soft', '--hq-info-edge'],
      ['neutral', 'Neutral', 'Draft', 'Draft', 'not planned', '--hq-text-muted', '--hq-neutral-soft', '--hq-border-strong'],
      ['unknown', 'Unknown', 'Unknown', 'Unknown', 'not confirmed', '--hq-text-muted', '--hq-neutral-soft', '--hq-border-strong'],
      ['unavailable', 'Unavailable', 'Unavailable', 'Unavailable', 'HQ collects nothing', '--hq-text-muted', '--hq-neutral-soft', '--hq-border-strong'],
    ];
    rows.forEach(([tone, label, word, chip, detail, fg, soft, edge]) => {
      st.append(h(`<span class="t-label">${label}</span><span style="color:var(${fg});font:var(--hq-type-label);font-weight:600">${word}</span>
        <span><span class="hq-tag" style="--tag-fg:var(${fg.startsWith('--hq-text') ? fg : fg + '-on-soft'});--tag-bg:var(${soft});box-shadow:inset 0 0 0 1px var(${edge})">${word}</span></span>
        <span class="hq-status hq-status--${tone}"><span class="hq-status-shape"></span><b class="hq-status-label">${chip}</b><span class="hq-status-detail">${detail}</span></span>
        <span class="ratio" data-fg="${fg}"></span><span class="ratio" data-fg="${fg.startsWith('--hq-text') ? fg : fg + '-on-soft'}" data-soft="${soft}"></span>`));
    });
    requestAnimationFrame(() => {
      const scope = st.closest('.stage');
      const raised = probe(scope, '--hq-surface-raised');
      $$('.ratio', st).forEach((r) => {
        const fg = probe(scope, r.dataset.fg);
        const bg = r.dataset.soft ? over(probe(scope, r.dataset.soft), raised) : raised;
        const v = ratio(over(fg, bg), bg);
        r.textContent = v.toFixed(1) + ':1';
        if (v >= 4.5) r.classList.add('ok');
      });
    });
  }

  /* ------------------------------------------------------------ 3 Spacing */
  const sb = $('#spacebars');
  if (sb) [['3xs', 2], ['2xs', 4], ['xs', 6], ['sm', 8], ['md', 12], ['lg', 16], ['xl', 20], ['2xl', 24], ['3xl', 32], ['4xl', 48]].forEach(([n, v]) => sb.append(h(`<div><span class="tok">${n}</span><span class="hq-num">${v}</span><i style="width:${v * 4}px"></i></div>`)));

  /* ------------------------------------------------------------ 4 Motion: durations, curves, films */
  const db = $('#durbars');
  if (db) [['instant', 60], ['fast', 90], ['base', 160], ['slow', 240], ['slower', 360], ['spring-snappy', 220, 1], ['spring-gentle', 320, 1], ['spring-lift', 420, 1]].forEach(([n, v, isNew]) => db.append(h(`<div><span class="tok">${n}${isNew ? ' <span class="new">NEW</span>' : ''}</span><i style="width:${(v / 420) * 100}%"></i><em>${v}ms</em></div>`)));
  if (db) db.append(h(`<p class="cap" style="margin-top:4px">Reduced motion <span class="chg">CHANGED</span>: instant → 0, everything else → 90ms dissolve with zero distance and scale.</p>`));
  const springs = {
    'spring-snappy': [0, 0.072, 0.218, 0.375, 0.519, 0.638, 0.733, 0.806, 0.86, 0.9, 0.93, 0.95, 0.965, 0.976, 0.983, 0.989, 0.992, 0.995, 0.996, 0.997, 0.998, 0.999, 1],
    'spring-gentle': [0, 0.059, 0.193, 0.355, 0.516, 0.66, 0.779, 0.87, 0.936, 0.981, 1.008, 1.023, 1.029, 1.03, 1.027, 1.022, 1.017, 1.013, 1.009, 1.005, 1.003, 1.001, 1],
    'spring-lift': [0, 0.093, 0.297, 0.525, 0.73, 0.886, 0.991, 1.05, 1.073, 1.074, 1.062, 1.045, 1.028, 1.014, 1.004, 0.998, 0.995, 0.994, 0.995, 0.997, 0.999, 1],
  };
  const bez = (x1, y1, x2, y2) => { const pts = []; for (let i = 0; i <= 40; i++) { const t = i / 40, u = 1 - t; pts.push([3 * u * u * t * x1 + 3 * u * t * t * x2 + t ** 3, 3 * u * u * t * y1 + 3 * u * t * t * y2 + t ** 3]); } return pts; };
  const curves = [
    ['standard', bez(0.2, 0, 0, 1), 'hover, colour, small moves'],
    ['enter', bez(0.05, 0.7, 0.1, 1), 'dialogs, sheets arrive'],
    ['exit', bez(0.4, 0, 1, 1), 'anything leaving'],
    ['emphasized', bez(0.3, 0, 0, 1), 'layout, reorder · NEW'],
    ['linear', [[0, 0], [1, 1]], 'progress, drain · NEW'],
    ['spring-snappy', springs['spring-snappy'].map((y, i, a) => [i / (a.length - 1), y]), 'ζ 1.0 · toggles · NEW'],
    ['spring-gentle', springs['spring-gentle'].map((y, i, a) => [i / (a.length - 1), y]), 'ζ .74 · 3% · ≈ ease-spring'],
    ['spring-lift', springs['spring-lift'].map((y, i, a) => [i / (a.length - 1), y]), 'ζ .63 · 7% · drop · NEW'],
  ];
  const cv = $('#curves');
  if (cv) {
    cv.style.gridTemplateColumns = 'repeat(4, 1fr)';
    curves.forEach(([n, pts, use]) => {
      const W = 100, H = 60, y0 = 52, sy = 40;
      const d = pts.map(([x, y], i) => `${i ? 'L' : 'M'}${(x * W).toFixed(1)} ${(y0 - y * sy).toFixed(1)}`).join(' ');
      cv.append(h(`<div class="curve"><svg viewBox="-2 0 104 60" preserveAspectRatio="none"><path class="ax" d="M0 ${y0} H100"/><path class="one" d="M0 ${y0 - sy} H100"/><path class="cv" d="${d}"/></svg><b>${n}</b><span>${use}</span></div>`));
    });
  }
  const FILMS = [
    ['Menu, popover, listbox', 'spring-gentle · 320ms · 4px, 0.98', 320, '<span class="fx-trigger"></span><div class="fx-menu a"><i></i><i></i><i></i></div>'],
    ['Dialog enter', 'enter · 240ms · 8px, 0.96 · scrim', 240, '<div class="fx-scrim a"></div><div class="fx-dialog a"><i></i><i></i><i></i></div>'],
    ['Side sheet open', 'enter · 240ms · 24px from its edge', 240, '<div class="fx-sheet a"><i></i><i></i><i></i><i></i></div>'],
    ['Toast enter', 'spring-gentle · 320ms · 16px, 0.96', 320, '<div class="fx-toast a"><i></i><i></i></div>'],
    ['Toast exit', 'exit · 160ms · then stack closes', 160, '<div class="fx-toast out a"><i></i><i></i></div>'],
    ['Drag lift', 'standard · 160ms · 1.02 · e1→e4', 160, '<div class="fx-card lift a"><i></i><i></i></div>'],
    ['Drop settle', 'spring-lift · 420ms · 7% overshoot', 420, '<div class="fx-slot"></div><div class="fx-card drop a"><i></i><i></i></div>'],
    ['Switch thumb', 'spring-snappy · 220ms · no overshoot', 220, '<div class="fx-switch a"><b class="a"></b></div>'],
  ];
  const films = $('#films');
  if (films) {
    FILMS.forEach(([n, s, dur, html]) => {
      const frames = [0, 0.25, 0.5, 0.75, 1].map((f) => `<div class="frame" style="--f:${f}" data-t="${motion === 'reduce' ? (f ? 'dissolve' : '0') : Math.round(f * dur) + 'ms'}">${html}</div>`).join('');
      films.append(h(`<div class="film"><div class="film-l"><b>${n}</b><span>${s}</span></div>${frames}</div>`));
    });
  }

  /* ------------------------------------------------------------ 5 Motion spec table */
  const SPEC = [
    ['Trigger', 'Property', 'Duration', 'Easing / spring', 'Distance · scale', 'Reduced motion'],
    ['Hover (button, chip, row)', 'background, border, colour', '90ms', '<code>--hq-motion-hover</code>', '—', 'unchanged (colour only)'],
    ['Press', 'scale', '60ms in · 90ms out', 'standard', '0.97', 'no scale; colour still changes'],
    ['Busy (button)', 'label ↔ spinner + verb crossfade', '160ms after 300ms; holds ≥ 600ms', 'standard', '4px slide', '90ms crossfade, no slide'],
    ['Segmented thumb · tab indicator', 'translate, width', '220ms', '<code>--hq-spring-snappy</code>', 'to target', '90ms dissolve to new position'],
    ['Switch', 'thumb translate · track colour · press stretch', '220ms', 'spring-snappy', '12px · thumb 12→15px held', 'position snaps, 90ms colour'],
    ['Checkbox · radio', 'tick stroke draw · dot scale', '160ms (40ms delay)', 'standard · snappy', '—', '90ms fade'],
    ['Card hover', 'translate, shadow e1→e2, edge', '90ms', 'standard', '−1px', 'shadow and edge only'],
    ['Drag lift', 'scale, shadow e4', '160ms', 'standard', '1.02', 'shadow only'],
    ['Drop · reorder settle', 'transform to slot', '420ms', '<code>--hq-spring-lift</code>', 'distance to slot · 7%', '90ms dissolve in place'],
    ['Neighbours make room (FLIP)', 'transform', '240ms', '<code>--hq-ease-emphasized</code>', 'measured', 'jump'],
    ['Menu · popover · listbox open', 'opacity, scale, y (origin = trigger)', '320ms (90% by ~110ms)', '<code>--hq-spring-gentle</code>', '−4px · 0.98', '90ms fade'],
    ['Menu · popover close', 'opacity, scale', '90ms', 'exit', '0.98', '90ms fade'],
    ['Tooltip', 'opacity, y', '160ms after 500ms (0 in skip window)', 'enter', '2px', '90ms fade, same delays'],
    ['Dialog open · close', 'opacity, y, scale · scrim opacity', '240ms · 160ms', 'enter · exit', '8px, 0.96 · 0.98', '90ms fade'],
    ['Side sheet · inspector', 'x, opacity', '240ms · 160ms', 'enter · exit', '24px · 16px', '90ms fade'],
    ['Toast enter', 'y, scale, opacity', '320ms', 'spring-gentle', '16px · 0.96', '90ms fade'],
    ['Toast exit', 'x, opacity; then stack height', '160ms + 240ms', 'exit · emphasized', '16px', '90ms fade; stack jumps'],
    ['Toast drain', 'scaleX 1→0 (pauses on hover, focus, hidden)', 'toast lifetime', 'linear', '—', 'kept: it is progress, not motion'],
    ['Save indicator', 'spinner (after 300ms, --hq-delay-busy) → tick draw → settle', '240ms draw · 2.4s settle', 'standard', '—', 'words swap, no draw'],
    ['Skeleton', 'sheen sweep (after 200ms)', '1.6s loop, staggered 40–80ms', 'standard', '—', 'static fill'],
    ['Page · domain switch', 'old fade · new rise', '90ms · 240ms', 'exit · enter', '8px', '90ms crossfade'],
    ['Landed highlight (hq-flash)', 'background accent-soft → none', '1200ms', 'standard', '—', 'kept (colour only)'],
    ['Preserved content', 'never animated', '—', '—', 'artboards follow the pointer 1:1', 'n/a'],
  ];
  const ms = $('#motionspec');
  if (ms) ms.innerHTML = '<thead><tr>' + SPEC[0].map((c) => `<th>${c}</th>`).join('') + '</tr></thead><tbody>' + SPEC.slice(1).map((r) => '<tr>' + r.map((c, i) => `<td${i === 2 ? ' class="num"' : ''}>${c}</td>`).join('') + '</tr>').join('') + '</tbody>';

  /* ------------------------------------------------------------ 6 Button matrix */
  const mx = $('#btnmatrix');
  if (mx) {
    const cols = ['Rest', 'Hover', 'Pressed', 'Focus', 'Disabled', 'Busy'];
    mx.append(h('<span></span>' + cols.map((c) => `<span class="th">${c}</span>`).join('')));
    const V = [
      ['Primary', 'hq-btn--primary', 'Save draft', 'Saving…'],
      ['Secondary', 'hq-btn--secondary', 'Duplicate', 'Duplicating…'],
      ['Ghost', 'hq-btn--ghost', 'Cancel', null],
      ['Accent ghost', 'hq-btn--accent-ghost', 'Undo', null],
      ['Danger', 'hq-btn--danger', 'Delete view', 'Deleting…'],
      ['Danger ghost', 'hq-btn--danger-ghost', 'Remove', null],
      ['Icon · ghost', 'hq-btn--ghost hq-btn--icon', '#i-more', 'icon'],
      ['Icon · secondary', 'hq-btn--secondary hq-btn--icon', '#i-refresh', 'icon'],
      ['Toggle', 'hq-btn--ghost', 'Grid', 'toggle'],
    ];
    V.forEach(([name, cls, label, busy]) => {
      const content = label.startsWith('#') ? `<svg class="hq-ico"><use href="${label}"/></svg>` : (busy === 'toggle' ? `${ico('i-dots')}${label}` : label);
      const b = (extra, attrs = '', inner = content) => `<div><button class="hq-btn ${cls} ${extra}" ${attrs}>${inner}</button></div>`;
      let row = `<span class="rh">${name}</span>`;
      if (busy === 'toggle') {
        row += b('', 'aria-pressed="false"') + b('is-hover', 'aria-pressed="false"') + b('', 'aria-pressed="true"') + b('is-focus', 'aria-pressed="true"') + b('', 'disabled aria-pressed="false"') + '<div class="cap">on = filled</div>';
      } else {
        row += b('') + b('is-hover') + b('is-active') + b('is-focus') + b('', 'disabled');
        if (busy === 'icon') row += b('', 'aria-busy="true"', '<span class="hq-spinner"></span>');
        else if (busy) row += b('', 'aria-busy="true"', `<span class="hq-btn-stack"><span class="hq-btn-label">${label}</span><span class="hq-btn-busy"><i class="hq-spinner"></i>${busy}</span></span>`);
        else row += '<div class="cap">—</div>';
      }
      mx.append(h(row));
    });
  }

  /* ------------------------------------------------------------ 7 Checkboxes, switches, statuses */
  const tick = '<span class="hq-check-box"><svg viewBox="0 0 24 24"><path class="tick" pathLength="1" d="m5 12.5 4.5 4.5L19 7.5"/><path class="dash" pathLength="1" d="M7 12h10"/></svg></span>';
  const ck = $('#checks');
  if (ck) [
    ['', '', 'Unchecked'], ['is-hover', '', 'Hover'], ['', 'checked', 'Checked'], ['is-mixed', '', 'Mixed · 2 of 5'],
    ['is-focus', 'checked', 'Keyboard focus'], ['is-disabled', 'checked disabled', 'Disabled'],
  ].forEach(([c, a, l]) => ck.append(h(`<div class="ctl-cell"><label class="hq-check ${c}"><input type="checkbox" ${a}>${tick}<span>${l}</span></label></div>`)));
  if (ck) ck.append(h(`<div class="ctl-cell" style="grid-column:1 / -1"><label class="hq-check is-invalid"><input type="checkbox" aria-invalid="true">${tick}<span class="hq-control-text">I understand this publishes nothing<small>Required before saving the brand</small></span></label><p class="hq-field-error" style="margin-left:24px">${ico('i-alert-c')}Tick this to continue</p></div>`));
  const sw = $('#switches');
  const track = '<span class="hq-switch-track"><span class="hq-switch-thumb"></span></span>';
  if (sw) [
    ['', '', 'Off'], ['', 'checked', 'On'], ['is-hover', '', 'Hover'], ['is-active', 'checked', 'Pressed'],
    ['is-focus', 'checked', 'Keyboard focus'], ['is-disabled', 'disabled', 'Disabled'],
  ].forEach(([c, a, l]) => sw.append(h(`<div class="ctl-cell"><label class="hq-switch ${c}"><input type="checkbox" role="switch" ${a}>${track}<span>${l}</span></label></div>`)));
  if (sw) sw.append(h(`<div class="ctl-cell" style="grid-column:1 / -1"><label class="hq-switch"><input type="checkbox" role="switch" checked>${track}<span class="hq-control-text">Snap to grid<small>Items land on the 8 px grid while you drag</small></span></label></div>`));
  const ss = $('#statuses');
  if (ss) [['success', 'Fresh', 'observed 2 min ago'], ['warning', 'Stale', 'captured 9 Nov'], ['danger', 'Failed', 'no sources'], ['info', 'Queued', 'position 2'], ['running', 'Running', '1m 12s'], ['unknown', 'Unknown', 'not confirmed'], ['unavailable', 'Unavailable', 'HQ collects nothing'], ['neutral', 'Draft', 'not planned']]
    .forEach(([t, l, d]) => ss.append(h(`<span class="hq-status hq-status--${t}"><span class="hq-status-shape"></span><b class="hq-status-label">${l}</b><span class="hq-status-detail">${d}</span></span>`)));
  const sbx = $('#statusboxed');
  if (sbx) [['success', 'Succeeded'], ['warning', 'Interrupted'], ['danger', 'Failed'], ['running', 'Running'], ['unknown', 'Unknown']]
    .forEach(([t, l]) => sbx.append(h(`<span class="hq-status hq-status--boxed hq-status--${t}"><span class="hq-status-shape"></span><b class="hq-status-label">${l}</b></span>`)));

  /* ------------------------------------------------------------ 8 Card states and calendars */
  const cards = $('#cards');
  const cardBody = (t = 'Repaint the garden shed') => `<p class="hq-card-title">${t}</p><div class="hq-card-row"><span class="hq-tag why-need">Need</span><span class="hq-tag dk-deadline">${ico('i-flag')}Dec 4</span></div><div class="hq-card-foot"><b class="hq-num">1/2</b><span>Home</span></div>`;
  if (cards) [
    ['Rest · e1', 'hq-card--interactive', cardBody()], ['Hover · e2, −1px', 'hq-card--interactive is-hover', cardBody()],
    ['Selected · accent ring', 'is-selected', cardBody()], ['Keyboard focus', 'hq-card--interactive is-focus', cardBody()],
    ['Dragging · e4, 1.02', 'is-dragging', cardBody()], ['Drop slot', 'is-placeholder', cardBody()],
    ['Pending save', 'is-pending', `<p class="hq-card-title">Repaint the garden shed</p><div class="hq-card-row"><span class="hq-save hq-save--saving"><span class="hq-spinner"></span><span>Saving…</span></span></div><div class="hq-card-foot"><span>Home</span></div>`],
    ['Archived · disabled', 'is-disabled', `<p class="hq-card-title" style="color:inherit">Pick up the bulb order</p><div class="hq-card-row"><span class="hq-tag hq-tag--plain" style="color:inherit">Archived</span></div><div class="hq-card-foot" style="color:inherit"><span>Garden</span></div>`],
  ].forEach(([l, c, body]) => cards.append(h(`<div class="card-cell"><span class="cap">${l}</span><div class="hq-card ${c}" tabindex="0">${body}</div></div>`)));
  function calendar(el, sel, hov) {
    if (!el) return;
    let html = ['M', 'T', 'W', 'T', 'F', 'S', 'S'].map((d) => `<b>${d}</b>`).join('') + '<span class="mute">30</span>';
    for (let d = 1; d <= 31; d++) html += `<span class="${d === sel ? 'sel' : d === 1 ? 'today' : d === hov ? 'hov' : ''}">${d}</span>`;
    html += '<span class="mute">1</span><span class="mute">2</span><span class="mute">3</span>';
    el.innerHTML = html;
  }
  calendar($('#calmini'), 10, 17);
  calendar($('#calmini2'), 4, 9);

  /* ------------------------------------------------------------ Tabs: measured sliding indicator */
  function measureTabs(tabs) {
    const on = tabs.querySelector('.hq-tab[aria-selected="true"]');
    if (!on) return;
    tabs.style.setProperty('--x', on.offsetLeft + 'px');
    tabs.style.setProperty('--w', on.offsetWidth + 'px');
    tabs.classList.add('is-measured');
  }
  $$('.hq-tabs').forEach((tabs) => {
    measureTabs(tabs);
    tabs.addEventListener('click', (e) => {
      const t = e.target.closest('.hq-tab'); if (!t) return;
      $$('.hq-tab', tabs).forEach((x) => x.setAttribute('aria-selected', String(x === t)));
      measureTabs(tabs);
    });
  });

  /* ------------------------------------------------------------ Segmented controls (live) */
  $$('.hq-seg').forEach((seg) => {
    if (seg.closest('.gx-top')) return;
    seg.addEventListener('click', (e) => {
      const b = e.target.closest('.hq-seg-item'); if (!b || b.disabled) return;
      const all = $$('.hq-seg-item', seg);
      all.forEach((x) => x.setAttribute('aria-checked', String(x === b)));
      seg.style.setProperty('--i', all.indexOf(b));
    });
  });
  const ctl = { theme, palette, density, motion };
  Object.entries({ 'ctl-theme': 'theme', 'ctl-palette': 'palette', 'ctl-density': 'density', 'ctl-motion': 'motion' }).forEach(([id, key]) => {
    const seg = document.getElementById(id); if (!seg) return;
    const all = $$('.hq-seg-item', seg);
    const i = Math.max(0, all.findIndex((b) => b.dataset.v === ctl[key]));
    all.forEach((b, j) => b.setAttribute('aria-checked', String(j === i)));
    seg.style.setProperty('--i', i);
    seg.addEventListener('click', (e) => {
      const b = e.target.closest('.hq-seg-item'); if (!b) return;
      const p = new URLSearchParams(location.search); p.set(key, b.dataset.v);
      if (key === 'palette') p.set('theme', 'dark');
      location.search = p.toString();
    });
  });

  /* ------------------------------------------------------------ Replay motion, busy demo */
  function replay() {
    $$('[class*="hq-anim-"]').forEach((el) => { const c = [...el.classList].filter((x) => x.startsWith('hq-anim-')); el.classList.remove(...c); void el.offsetWidth; el.classList.add(...c); });
    $$('.films').forEach((f) => { f.classList.remove('is-live'); void f.offsetWidth; f.classList.add('is-live'); setTimeout(() => f.classList.remove('is-live'), 1600); });
    $$('.hq-toast-drain > i').forEach((el) => { el.style.animation = 'none'; void el.offsetWidth; el.style.animation = ''; });
  }
  const rb = $('#replay'); if (rb) rb.addEventListener('click', replay);
  const bd = $('#busydemo');
  if (bd) bd.addEventListener('click', () => {
    const target = bd.parentElement.querySelector('.hq-btn--primary');
    setTimeout(() => target.setAttribute('aria-busy', 'true'), 300);
    setTimeout(() => target.removeAttribute('aria-busy'), 1500);
  });

  /* ------------------------------------------------------------ Gallery zoom */
  function fit() {
    if (screen) return;
    const z = Math.min(1, (window.innerWidth - 48) / 1440);
    $$('.gx-frame').forEach((f) => { f.style.zoom = z; });
  }
  fit();
  window.addEventListener('resize', fit);
})();
