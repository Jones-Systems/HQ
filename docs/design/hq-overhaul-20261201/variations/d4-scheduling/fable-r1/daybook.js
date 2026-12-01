/* Daybook mockup builders (fable-r1, D4). Static HTML strings only: no network, no storage, fictional data. */
(() => {
  'use strict';
  const Q = new URLSearchParams(location.search);
  const THEME = Q.get('theme') === 'dark' ? 'dark' : 'light';
  // Names used by the area brief resolve to this direction's screens.
  const ALIAS = { 'work-board': 'kanban', 'work-timeline': 'timeline', 'work-calendar': 'work-week', 'work-agenda': 'agenda', 'calendar-interactions': 'work-week' };
  const SCREEN = ALIAS[Q.get('screen')] || Q.get('screen');
  const root = document.documentElement;
  root.dataset.theme = THEME;
  if (Q.get('motion') === 'reduce') root.dataset.hqMotion = 'reduce';

  /* ---- Dark palettes: values copied from packages/hq-ui/src/palettes.ts and mapped like paletteTokens() ---- */
  const PALETTES = {
    slate: { canvas: '#2C3038', nav: '#30353E', surface: '#363C46', raised: '#414854', accent: '#86B6FF', onAccent: '#0D1D36', control: '#454D5A', controlBorder: '#8D97A6', selected: '#3D4C64', selectedText: '#FFFFFF', text: '#F3F5F8', muted: '#C9D0DA', accentText: '#A6C9FF', sunken: '#282C33', border: '#4E5664', controlHover: '#505968', controlPressed: '#5A6474', controlBorderHover: '#A3ACBA', disabledFill: '#3A404A', disabled: '#7F8794', subtle: '#B3BBC7', accentHover: '#A3C7FF', accentPressed: '#6FA3F2', focus: '#A6C9FF', success: '#7CD9A8', warning: '#F2C063', danger: '#FF9E92', dangerFill: '#C43C2C', info: '#8DBBFF' },
    graphite: { canvas: '#33302D', nav: '#383431', surface: '#3E3A36', raised: '#4A4540', accent: '#F2A27C', onAccent: '#2E1408', control: '#4E4843', controlBorder: '#9C9389', selected: '#614A3D', selectedText: '#FFF6EC', text: '#F7F2EC', muted: '#D6CCC1', accentText: '#F5B494', sunken: '#2E2B28', border: '#59524B', controlHover: '#5A534D', controlPressed: '#665E57', controlBorderHover: '#B3AA9F', disabledFill: '#433F3B', disabled: '#8A8075', subtle: '#C3B8AC', accentHover: '#F6B697', accentPressed: '#E48D65', focus: '#F5B494', success: '#9AD6A0', warning: '#EBCB6B', danger: '#FF9A8E', dangerFill: '#C43C2C', info: '#8DBBFF' },
    harbor: { canvas: '#273241', nav: '#2B3747', surface: '#313E4F', raised: '#3A495C', accent: '#5ED3C6', onAccent: '#062B27', control: '#3E4E63', controlBorder: '#8396AE', selected: '#2F5458', selectedText: '#F2FFFD', text: '#EEF4FB', muted: '#C4D2E2', accentText: '#73DDD1', sunken: '#232D3A', border: '#495A70', controlHover: '#485A71', controlPressed: '#53667F', controlBorderHover: '#9AACC2', disabledFill: '#344253', disabled: '#75859D', subtle: '#ABBBCE', accentHover: '#7FE0D5', accentPressed: '#47BFB2', focus: '#73DDD1', success: '#8FE0B0', warning: '#F0C46A', danger: '#FF9E92', dangerFill: '#C43C2C', info: '#8DBBFF' },
    sage: { canvas: '#363C35', nav: '#3B4139', surface: '#41483F', raised: '#4B5348', accent: '#BFDB86', onAccent: '#1F2A0B', control: '#4F584C', controlBorder: '#9AA593', selected: '#515E3B', selectedText: '#FAFFF0', text: '#F3F6EE', muted: '#D1D9C8', accentText: '#C8E295', sunken: '#30352F', border: '#5A6356', controlHover: '#5A6456', controlPressed: '#667162', controlBorderHover: '#B0BAA8', disabledFill: '#454C43', disabled: '#858F7D', subtle: '#BEC8B3', accentHover: '#D0E8A0', accentPressed: '#AACB6D', focus: '#C8E295', success: '#A8DDB0', warning: '#F2C46B', danger: '#FFB1A8', dangerFill: '#C43C2C', info: '#A0C7FF' },
  };
  const rgba = (hex, a) => `rgba(${parseInt(hex.slice(1, 3), 16)}, ${parseInt(hex.slice(3, 5), 16)}, ${parseInt(hex.slice(5, 7), 16)}, ${a})`;
  const PALETTE = Q.get('palette') || 'graphite';
  if (THEME === 'dark' && PALETTES[PALETTE]) {
    const c = PALETTES[PALETTE];
    const map = {
      '--hq-canvas': c.canvas, '--hq-nav': c.nav, '--hq-surface': c.surface, '--hq-surface-raised': c.raised, '--hq-surface-overlay': c.raised, '--hq-surface-sunken': c.sunken,
      '--hq-surface-hover': rgba(c.text, 0.07), '--hq-surface-pressed': rgba(c.text, 0.12), '--hq-surface-selected': c.selected,
      '--hq-border': c.border, '--hq-border-strong': c.border, '--hq-border-control': c.controlBorder, '--hq-border-control-hover': c.controlBorderHover,
      '--hq-control': c.control, '--hq-control-hover': c.controlHover, '--hq-control-pressed': c.controlPressed, '--hq-control-disabled': c.disabledFill,
      '--hq-text': c.text, '--hq-text-muted': c.muted, '--hq-text-subtle': c.subtle, '--hq-text-disabled': c.disabled, '--hq-text-selected': c.selectedText,
      '--hq-accent': c.accent, '--hq-accent-hover': c.accentHover, '--hq-accent-pressed': c.accentPressed, '--hq-accent-edge': rgba(c.accent, 0), '--hq-on-accent': c.onAccent,
      '--hq-accent-text': c.accentText, '--hq-accent-strong': c.accent, '--hq-accent-soft': rgba(c.accent, 0.14), '--hq-focus': c.focus, '--hq-selection': rgba(c.accent, 0.3),
      '--hq-success': c.success, '--hq-success-soft': rgba(c.success, 0.14), '--hq-warning': c.warning, '--hq-warning-soft': rgba(c.warning, 0.14),
      '--hq-danger': c.danger, '--hq-danger-soft': rgba(c.danger, 0.14), '--hq-danger-fill': c.dangerFill, '--hq-on-danger': '#FFFFFF', '--hq-info': c.info, '--hq-info-soft': rgba(c.info, 0.14),
      '--hq-skeleton': rgba(c.text, 0.07), '--hq-skeleton-sheen': rgba(c.text, 0.12), '--hq-scrim': 'rgba(0, 0, 0, 0.5)',
    };
    for (const [k, v] of Object.entries(map)) root.style.setProperty(k, v);
  }

  /* ---- Icons ---- */
  const P = {
    chevL: '<path d="m14.5 6-6 6 6 6"/>', chevR: '<path d="m9.5 6 6 6-6 6"/>', chevD: '<path d="m6 9.5 6 6 6-6"/>',
    undo: '<path d="M9 14 4 9l5-5"/><path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11"/>', plus: '<path d="M12 5v14M5 12h14"/>',
    clock: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>',
    repeat: '<path d="M17 2.5 20.5 6 17 9.5"/><path d="M3.5 11V9.5A3.5 3.5 0 0 1 7 6h13.5"/><path d="M7 21.5 3.5 18 7 14.5"/><path d="M20.5 13v1.5A3.5 3.5 0 0 1 17 18H3.5"/>',
    lock: '<rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>',
    alert: '<path d="M12 4 3 19.5h18L12 4Z"/><path d="M12 10v4.5M12 17.2v.1"/>', check: '<path d="m5 12.5 4.5 4.5L19 7.5"/>',
    target: '<circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="2.5"/>', deadline: '<path d="M6 21V4"/><path d="M6 5h11l-2.5 4 2.5 4H6"/>',
    start: '<path d="M8 5.5v13l10-6.5-10-6.5Z"/>', event: '<rect x="4" y="5.5" width="16" height="14" rx="2.5"/><path d="M4 10h16M8.5 3.5v4M15.5 3.5v4"/>',
    search: '<circle cx="11" cy="11" r="6.5"/><path d="m16 16 4 4"/>', more: '<circle cx="6" cy="12" r="1"/><circle cx="12" cy="12" r="1"/><circle cx="18" cy="12" r="1"/>',
    x: '<path d="m7 7 10 10M17 7 7 17"/>', link: '<path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1"/><path d="M14 10a4 4 0 0 0-5.7 0l-3 3A4 4 0 0 0 11 18.7l1-1"/>',
    note: '<path d="M5 7h14M5 12h14M5 17h9"/>', checklist: '<rect x="4.5" y="4.5" width="15" height="15" rx="3"/><path d="m8.5 12 2.5 2.5 4.5-5"/>',
    sun: '<circle cx="12" cy="12" r="3.5"/><path d="M12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6 7 7M17 17l1.4 1.4M5.6 18.4 7 17M17 7l1.4-1.4"/>',
    moon: '<path d="M19 14.5A7.5 7.5 0 0 1 9.5 5a7.5 7.5 0 1 0 9.5 9.5Z"/>', monitor: '<rect x="4" y="5" width="16" height="11" rx="2"/><path d="M9 20h6M12 16v4"/>',
    gear: '<circle cx="12" cy="12" r="3"/><path d="M12 3.5v2.2M12 18.3v2.2M3.5 12h2.2M18.3 12h2.2M6 6l1.6 1.6M16.4 16.4 18 18M6 18l1.6-1.6M16.4 7.6 18 6"/>',
    design: '<path d="M9 4v16M15 4v16M4 9h16M4 15h16"/>',
    social: '<circle cx="12" cy="12" r="2"/><path d="M7.8 7.8a6 6 0 0 0 0 8.4M16.2 7.8a6 6 0 0 1 0 8.4M5 5a10 10 0 0 0 0 14M19 5a10 10 0 0 1 0 14"/>',
    work: '<rect x="4" y="5" width="4.5" height="12" rx="1.2"/><rect x="9.75" y="5" width="4.5" height="8" rx="1.2"/><rect x="15.5" y="5" width="4.5" height="10" rx="1.2"/>',
    wiki: '<path d="M4 6.5c2.5-1 5.5-1 8 .5 2.5-1.5 5.5-1.5 8-.5v11c-2.5-1-5.5-1-8 .5-2.5-1.5-5.5-1.5-8-.5v-11Z"/><path d="M12 7v11"/>',
    project: '<path d="M4 7.5a2 2 0 0 1 2-2h3.5l2 2H18a2 2 0 0 1 2 2V17a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V7.5Z"/>',
    idea: '<path d="M9 17h6M10 20h4"/><path d="M12 4a5.5 5.5 0 0 0-3 10.1V15h6v-.9A5.5 5.5 0 0 0 12 4Z"/>',
    chore: '<path d="m5 19 1-4L16.5 4.5l3 3L9 18l-4 1Z"/>',
    info: '<circle cx="12" cy="12" r="8.5"/><path d="M12 11v5M12 8v.1"/>',
    shield: '<path d="M12 3.5 5 6v5.5c0 4.2 2.9 7.3 7 9 4.1-1.7 7-4.8 7-9V6l-7-2.5Z"/>',
    tray: '<path d="M4 13.5 6.5 6h11L20 13.5V18a1.5 1.5 0 0 1-1.5 1.5h-13A1.5 1.5 0 0 1 4 18v-4.5Z"/><path d="M4 13.5h4.5l1 2h5l1-2H20"/>',
    bolt: '<path d="M13 3 5 13.5h6L10 21l8-10.5h-6L13 3Z"/>', arrowR: '<path d="M5 12h14M13 6l6 6-6 6"/>',
    split: '<rect x="4" y="5" width="7" height="14" rx="1.5"/><rect x="13" y="5" width="7" height="14" rx="1.5"/>',
    keyboard: '<rect x="3" y="6.5" width="18" height="11" rx="2"/><path d="M7 10.5h.1M10.5 10.5h.1M14 10.5h.1M17 10.5h.1M8 14h8"/>',
    collapse: '<path d="M9 5v14M15 9l-3 3 3 3"/>', home: '<path d="M4.5 11 12 4.5 19.5 11V19a1 1 0 0 1-1 1H14v-5h-4v5H5.5a1 1 0 0 1-1-1v-8Z"/>',
    layers: '<path d="m12 4 8 4-8 4-8-4 8-4Z"/><path d="m4 12 8 4 8-4M4 16l8 4 8-4"/>', flask: '<path d="M9.5 4h5M10.5 4v5.5L5.5 18a1.5 1.5 0 0 0 1.3 2.2h10.4a1.5 1.5 0 0 0 1.3-2.2l-5-8.5V4"/>',
    list: '<path d="M9 7h11M9 12h11M9 17h11M4.5 7h.1M4.5 12h.1M4.5 17h.1"/>', archive: '<rect x="4" y="5" width="16" height="4" rx="1"/><path d="M5.5 9v9a1 1 0 0 0 1 1h11a1 1 0 0 0 1-1V9M10 13h4"/>',
    timeline: '<path d="M4 7h9M8 12h12M4 17h7"/>', history: '<path d="M4.5 12a7.5 7.5 0 1 0 2.2-5.3L4.5 9"/><path d="M4.5 5v4h4M12 8v4.5l3 1.5"/>',
    people: '<circle cx="9" cy="9" r="3"/><path d="M3.5 19a5.5 5.5 0 0 1 11 0M16 6.5a3 3 0 0 1 0 5.5M17.5 14.5a5 5 0 0 1 3 4.5"/>',
    day: '<rect x="4" y="5.5" width="16" height="14" rx="2.5"/><path d="M4 10h16M8.5 3.5v4M15.5 3.5v4M9 14.5h6"/>',
  };
  const ic = (n, c = '') => `<svg class="ic ${c}" viewBox="0 0 24 24" aria-hidden="true">${P[n] || ''}</svg>`;
  const CURSOR = (x, y) => `<svg class="cursor" style="left:${x}px;top:${y}px" viewBox="0 0 18 22" aria-hidden="true"><path d="M2 1.5v16l4.2-3.6 2.7 6 2.6-1.2-2.7-5.9 5.4-.5L2 1.5Z" fill="#fff" stroke="#111" stroke-width="1.3" stroke-linejoin="round"/></svg>`;
  const MARKS = { LinkedIn: 'in', X: 'X', TikTok: 'TT', Instagram: 'IG', Facebook: 'f', Reddit: 'r/', Article: 'Aa', General: 'G' };
  const mark = (ch) => `<span class="mark" data-channel="${ch}">${MARKS[ch]}</span>`;
  const kbd = (k) => `<span class="kbd">${k}</span>`;

  /* ---- Time helpers ---- */
  const HOUR = 56;
  const clock = (m, ap = true) => { const h = Math.floor(m / 60) % 24; const mm = String(m % 60).padStart(2, '0'); return `${h % 12 || 12}:${mm}${ap ? (h < 12 ? ' a.m.' : ' p.m.') : ''}`; };
  const hourLabel = (h) => `${h % 12 || 12} ${h % 24 < 12 ? 'a.m.' : 'p.m.'}`;
  const range = (s, e) => `${clock(s, Math.floor(s / 720) !== Math.floor((e - 1) / 720))} – ${clock(e)}`;
  const dur = (m) => (m < 60 ? `${m} m` : `${Math.floor(m / 60)} h${m % 60 ? ` ${m % 60} m` : ''}`);

  /* ---- Plan block ---- */
  function glyph(o) { return o.ch ? mark(o.ch) : ic(o.k || 'target', 'ic--sm'); }
  function attrs(o) { return o.ch ? `data-channel="${o.ch}"` : `data-kind="${o.k || 'target'}"`; }
  /** A timed block in a day column. o: {t, s, e, ch|k, cls, col, cols, x, tags, end, meta, start} */
  function pb(o, start = 8) {
    const top = (o.s - start * 60) * HOUR / 60 + 1;
    const h = (o.e - o.s) * HOUR / 60 - 2;
    const len = o.e - o.s;
    const cas = o.cas !== undefined;
    const narrow = o.cols >= 2 && !o.wide && !cas;
    const dens = (len <= 15 ? ' pb--tiny' : len < 45 ? ' pb--row' : len >= 90 && !cas ? ' pb--wrap' : '') + (narrow ? ' pb--narrow' : '') + (cas ? ' pb--cas' : '');
    const pos = cas ? `left:${3 + o.cas * 15}px;z-index:${2 + o.cas};` : o.cols ? `left:calc(${(o.col / o.cols) * 100}% + 3px);width:calc(${100 / o.cols}% - 6px);right:auto;` : '';
    const meta = o.meta ?? (narrow ? clock(o.s, false) : `${range(o.s, o.e)}${o.ch ? ` · ${o.ch}` : o.kl ? ` · ${o.kl}` : ''}`);
    const tags = (o.tags || []).join('');
    const end = o.end || tags ? `<span class="end">${tags}${o.end || ''}</span>` : '';
    const grips = o.grips ? '<i class="pb-grip top"></i><i class="pb-grip bot"></i>' : '';
    let inner;
    if (cas) inner = `<span class="pb-t">${glyph(o)}<b>${o.t}</b></span>`;
    else if (len <= 15) inner = `<span class="pb-t">${glyph(o)}<b>${o.t}</b>${end}</span>`;
    else if (len < 45) inner = `<span class="pb-t">${glyph(o)}<b>${o.t}</b></span><span class="pb-m">${o.short ?? clock(o.s, false)}</span>${end ? `<span class="pb-t">${end}</span>` : ''}`;
    else inner = `<span class="pb-t">${glyph(o)}<b>${o.t}</b>${end}</span><span class="pb-m">${meta}</span>${o.x && len >= 90 ? `<span class="pb-x">${o.x}</span>` : ''}`;
    return `<div class="pb${dens} ${o.cls || ''}" ${attrs(o)} style="top:${top}px;height:${h}px;${pos}${o.style || ''}">${inner}${grips}</div>`;
  }
  /** A one-line chip with the same anatomy (month cells, all-day lane, period band). */
  function chip(o) {
    const tags = (o.tags || []).join('');
    return `<div class="pb s chipline ${o.cls || ''}" ${attrs(o)} ${o.style ? `style="${o.style}"` : ''}><span class="pb-t">${glyph(o)}${o.tm ? `<span class="tm">${o.tm}</span>` : ''}<b>${o.t}</b>${tags || o.end ? `<span class="end">${tags}${o.end || ''}</span>` : ''}</span></div>`;
  }
  /** A shelf card (unscheduled item). */
  function card(o) {
    const meta = o.ch ? `${mark(o.ch)}<span>${o.ch}</span><span class="subtle">· ${o.brand || 'Larkspur Tea Co.'}</span>` : (o.chips || []).join('');
    return `<div class="card ${o.cls || ''}" ${o.ch ? `data-channel="${o.ch}"` : o.why ? `style="--pb-hue:var(--work-why-${o.why})${o.style ? ';' + o.style : ''}"` : ''} ${o.ch && o.style ? `style="${o.style}"` : ''}>
      <div class="card-t">${o.ch ? '' : ic(o.kind || 'project', 'ic--sm')}<b>${o.t}</b><span class="dur">${ic('clock', 'ic--xs')}${o.d || '30 m'}</span></div>
      <div class="card-m">${meta}</div></div>`;
  }

  /* ---- Shell ---- */
  const SOCIAL_NAV = [['Overview', 'home'], ['Sources', 'layers'], ['Workbenches', 'flask'], ['Library', 'note'], ['Calendar', 'event'], ['Run history', 'history'], null, ['Channels & accounts', 'people']];
  const WORK_NAV = [['label', 'Views'], ['Glance', 'clock', '1'], ['List', 'list', '3'], ['Calendar', 'event', '4'], ['Timeline', 'timeline', '5'], ['Review', 'check', '6', '10'], ['Archive', 'archive', '7'], null,
    ['label', 'Boards'], ['Status board', 'work', '2'], ['By date', 'day'], ['Plan week', 'split'], ['Plan day', 'bolt', null, null, 'New'], null, ['Planner settings', 'gear']];
  function nav(domain, active) {
    if (domain === 'social') {
      return `<div class="sec-label" style="font:var(--hq-type-eyebrow);letter-spacing:var(--hq-type-eyebrow-tracking);text-transform:uppercase">Brand</div><div class="sec-brand">${ic('design', 'ic--sm')}All brands${ic('chevD', 'ic--sm')}</div>`
        + SOCIAL_NAV.map((n) => (n ? `<div class="sec-item${n[0] === active ? ' on' : ''}">${ic(n[1])}${n[0]}</div>` : '<div class="sec-gap"></div><div class="sec-label">Later</div>')).join('');
    }
    return WORK_NAV.map((n) => {
      if (!n) return '<div class="sec-gap"></div>';
      if (n[0] === 'label') return `<div class="sec-label">${n[1]}</div>`;
      return `<div class="sec-item${n[0] === active ? ' on' : ''}">${ic(n[1])}${n[0]}${n[3] ? `<span class="cnt">${n[3]}</span>` : ''}${n[2] ? kbd(n[2]) : ''}${n[4] ? `<span class="tag">${n[4]}</span>` : ''}</div>`;
    }).join('');
  }
  function frame(domain, active, body, over = '') {
    const D = domain === 'social' ? 'Social' : 'Work';
    const rail = [['Design', 'design'], ['Social', 'social'], ['Work', 'work'], ['Wiki', 'wiki']].map(([n, i]) => `<div class="rail-item${n === D ? ' on' : ''}">${ic(i, 'ic--lg')}<span>${n}</span></div>`).join('');
    return `<div class="frame" data-domain="${domain}">
      <header class="tb"><span class="tb-mark"><i></i>HQ</span><span class="tb-eyebrow">Project</span><strong>Local projects</strong>${ic('chevD', 'ic--sm')}
        <span>${domain === 'social' ? 'Social is scoped by brand' : 'Work isn’t project-scoped'}</span><strong>${D}</strong>
        <span class="tb-end"><span class="tb-pill"><span class="dot" style="background:transparent;box-shadow:inset 0 0 0 1.5px currentColor"></span>Sources${ic('chevD', 'ic--xs')}</span>
        <span class="tb-search">Search HQ <kbd>Ctrl+K</kbd></span><span class="tb-seg"><span${THEME === 'light' ? ' class="on"' : ''}>${ic('sun', 'ic--sm')}</span><span${THEME === 'dark' ? ' class="on"' : ''}>${ic('moon', 'ic--sm')}</span><span>${ic('monitor', 'ic--sm')}</span></span></span></header>
      <nav class="rail">${rail}<span class="rail-foot">${ic('gear', 'ic--lg')}</span></nav>
      <div class="work"><div class="ctx"><strong>${D}</strong><span class="sample"><i></i>Sample data</span><span>not set up</span><u>Set up</u>
        <span class="ctx-end">${ic('shield', 'ic--sm')}<span>Planning only · nothing here posts or starts work</span></span></div>
        <aside class="sec">${nav(domain, active)}</aside><main class="main">${body}</main></div>${over}</div>`;
  }

  /* ---- PlanBar ---- */
  function seg(items, on) { return `<div class="seg" role="group">${items.map((i) => `<button aria-pressed="${i[0] === on}">${i[0]}${i[1] ? kbd(i[1]) : ''}</button>`).join('')}</div>`; }
  const VIEWS = [['Month', 'M'], ['Week', 'W'], ['Day', 'D'], ['Agenda', 'A']];
  function undoBtn(label, cls = '') { return label ? `<div class="undo ${cls}"><span>${ic('undo', 'ic--sm')}<b>Undo</b><em>${label}</em></span><i>${ic('chevD', 'ic--xs')}</i></div>` : `<div class="undo is-empty"><span>${ic('undo', 'ic--sm')}<b>Undo</b></span></div>`; }
  function save(kind = 'saved', text) {
    if (kind === 'busy') return `<span class="save save--busy"><i></i>${text || 'Saving…'}</span>`;
    if (kind === 'unk') return `<span class="save save--unk"><i></i>${text || '1 unconfirmed'}</span>`;
    return `<span class="save"><i></i>${text || 'Saved 10:38 a.m.'}</span>`;
  }
  function pbar(o) {
    return `<div class="pbar"><div class="step"><button aria-label="Previous">${ic('chevL', 'ic--sm')}</button><button>Today</button><button aria-label="Next">${ic('chevR', 'ic--sm')}</button></div>
      <h1>${o.title}</h1>${o.lead || ''}<div class="pbar-end">${o.save ?? save()}${o.undo ?? undoBtn(o.undoLabel)}${o.filter || ''}${o.view ? seg(VIEWS, o.view) : ''}${o.trail || ''}</div></div>
      <div class="pbar-sub">${o.sub || ''}</div>`;
  }
  const subSocial = (extra = '') => `<span>${ic('clock', 'ic--sm')}</span><span style="margin-left:-6px">Times in America/New_York</span><span class="sep"></span><span>Planned dates are editorial intent. Work’s dates stay in Work.</span>${extra}`;
  const kindToggles = `<span class="chip chip--kind" data-kind="target">${ic('target', 'ic--xs')}Targets</span><span class="chip chip--kind" data-kind="deadline">${ic('deadline', 'ic--xs')}Deadlines</span><span class="chip chip--kind" data-kind="start">${ic('start', 'ic--xs')}Starts</span><span class="chip chip--kind" data-kind="event">${ic('event', 'ic--xs')}Events</span>`;
  const subWork = (extra = '') => `${kindToggles}<span class="sep"></span><span>Times in America/New_York</span><span class="sep"></span><span>Coarse dates stay periods and are never pinned to a day.</span>${extra}`;

  /* ---- Time grid ---- */
  function tg(o) {
    const start = o.start ?? 8;
    const n = o.days.length;
    const head = o.days.map((d, i) => `<div class="tg-day${d.today ? ' is-today' : ''}${o.dropDay === i ? ' is-drop' : ''}"><span class="dow">${d.dow}</span><span class="dnum">${d.n}</span>${d.load ? `<span class="load${d.over ? ' is-over' : ''}" title="Planned time">${d.load}</span><i class="loadbar${d.over ? ' is-over' : ''}" style="--v:${d.v}%"></i>` : ''}</div>`).join('');
    const allDay = o.allDay ? `<div class="tg-all"><div class="gut">All day</div>${o.days.map((_, i) => `<div class="cell${o.dropAll === i ? ' is-drop' : ''}">${(o.allDay[i] || []).join('')}</div>`).join('')}</div>` : '';
    const band = o.band ? `<div class="tg-band"><div class="gut">${o.band.label}</div>${o.band.items.join('')}</div>` : '';
    let hours = '';
    for (let h = start + 1; h < start + 13; h += 1) {
      if (h > 24 || (o.live !== undefined && Math.abs(h * 60 - o.live) < 20)) continue;
      hours += `<span style="top:${(h - start) * HOUR}px">${hourLabel(h)}</span>`;
    }
    if (o.live !== undefined) hours += `<span class="is-live${o.liveBad ? ' is-bad' : ''}" style="top:${(o.live - start * 60) * HOUR / 60}px">${clock(o.live)}</span>`;
    const offs = (o.off || []).map(([a, b]) => `<div class="tg-off" style="top:${(a - start * 60) * HOUR / 60}px;height:${(b - a) * HOUR / 60}px"></div>`).join('');
    const cols = o.days.map((d, i) => `<div class="tg-col${d.today ? ' is-today' : ''}${o.dropDay === i ? ' is-drop' : ''}">${offs}${(o.blocks[i] || []).map((b) => (typeof b === 'string' ? b : pb(b, start))).join('')}${o.now && o.now.d === i ? `<div class="tg-now" style="top:${(o.now.m - start * 60) * HOUR / 60}px">${o.live === undefined ? `<span>${clock(o.now.m, false)}</span>` : ''}</div>` : ''}${(o.extras && o.extras[i]) || ''}</div>`).join('');
    const snap = o.live !== undefined ? `<div class="tg-snap${o.liveBad ? ' is-bad' : ''}" style="top:${(o.live - start * 60) * HOUR / 60}px"></div>` : '';
    return `<div class="tg" style="--cols:${n}"><div class="tg-head"><div class="gut">${o.zone || 'EST'}</div>${head}</div><div>${band}${allDay}</div>
      <div class="tg-body"><div class="tg-hours">${hours}</div>${cols}${snap}${o.bodyExtras || ''}</div></div>${o.foot ? `<div class="tg-foot">${o.foot}</div>` : ''}`;
  }
  const FOOT = `<span>${kbd('Space')} pick up</span><span>${kbd('T')} set time</span><span>${kbd('Alt')}${kbd('↑↓←→')} move</span><span>${kbd('Alt')}${kbd('Shift')}${kbd('↑↓')} resize</span><span>Drag empty space to create</span><span class="end">${kbd('?')} all shortcuts</span>`;

  /* ---- Shelf ---- */
  function shelf(o) {
    return `<aside class="shelf ${o.cls || ''}"><div class="shelf-head">${ic('tray')}<h2>Unscheduled</h2><span class="count">${o.count}</span><span class="btn btn--sm btn--ghost btn--icon" title="Collapse shelf">${ic('collapse', 'ic--sm')}</span></div>
      <div class="shelf-body">${o.body}</div><div class="shelf-drop">${ic('x', 'ic--sm')}<span>${o.drop || 'Drop a block here to clear its date'}</span></div>${o.over || ''}</aside>`;
  }
  const group = (t, hint, n) => `<div class="shelf-group">${t}<span class="hint">${hint}</span><span class="count">${n}</span></div>`;
  const SOCIAL_SHELF = (opts = {}) => shelf({ count: 5, ...opts, body: `${group('No date yet', 'Social drafts', 5)}
    ${card({ t: 'Market stall map for first-timers', ch: 'Facebook', brand: 'Atlas Weekend Market', cls: opts.sel === 0 ? 'is-selected' : '' })}
    ${card({ t: 'Neighborhood tea Q&amp;A', ch: 'Reddit' })}
    ${card({ t: 'Meet the roaster: 60 seconds', ch: 'TikTok', d: '45 m' })}
    ${card({ t: 'Loose-leaf storage tips', ch: 'LinkedIn' })}
    ${card({ t: 'Seed-swap thank-you', ch: 'General', brand: 'Atlas Weekend Market', d: '15 m' })}` });
  const wchip = (c, t) => `<span class="chip chip--${c}">${t}</span>`;
  const WORK_SHELF = (opts = {}) => shelf({ count: 7, drop: 'Drop a date here to remove it', ...opts, body: `${group('This week’s focus', 'Horizon Now', 2)}
    ${card({ t: 'Finish the patchwork quilt', kind: 'project', why: 'want', chips: [wchip('want', 'Want'), wchip('', 'Now')], d: '1 h' })}
    ${card({ t: 'Walk the coastal path end to end', kind: 'deadline', why: 'want', chips: [wchip('want', 'Want'), wchip('', 'Now')], d: '2 h' })}
    ${group('Next', 'Planned, no date yet', 2)}
    ${card({ t: 'Learn three bread recipes', kind: 'deadline', why: 'want', chips: [wchip('want', 'Want'), wchip('', 'Soon')] })}
    ${card({ t: 'Plan a stargazing night', kind: 'idea', why: 'exploring', chips: [wchip('exploring', 'Exploring'), wchip('', 'Someday')] })}
    ${group('Inbox captures', 'Not sorted yet', 3)}
    ${card({ t: 'Postcards for the winter fair', kind: 'idea', chips: [wchip('outline', 'Inbox')] })}` });

  /* ---- Data ---- */
  const SOCIAL_DAYS = [{ dow: 'Mon', n: 30, load: '1 h 30', v: 25 }, { dow: 'Tue', n: 1, today: true, load: '1 h 45', v: 29 }, { dow: 'Wed', n: 2, load: '1 h 15', v: 21 }, { dow: 'Thu', n: 3, load: '30 m', v: 8 }, { dow: 'Fri', n: 4, load: '1 h 30', v: 25 }, { dow: 'Sat', n: 5, load: '30 m', v: 8 }, { dow: 'Sun', n: 6 }];
  const WORK_DAYS = [{ dow: 'Sun', n: 29 }, { dow: 'Mon', n: 30, load: '1 h 30', v: 21 }, { dow: 'Tue', n: 1, today: true, load: '1 h', v: 14 }, { dow: 'Wed', n: 2, load: '2 h 45', v: 39 }, { dow: 'Thu', n: 3, load: '2 h', v: 29 }, { dow: 'Fri', n: 4 }, { dow: 'Sat', n: 5, load: '30 m', v: 7 }];
  const S = {
    recap: { t: 'Starter open day recap', ch: 'General', s: 540, e: 570 },
    weigh: { t: 'Why we weigh, not scoop', ch: 'Article', s: 840, e: 930, x: 'Long read · first draft from the SEO workbench' },
    steep: { t: 'Steeping times thread', ch: 'X', s: 570, e: 600 },
    notes: { t: 'Autumn blend tasting notes', ch: 'LinkedIn', s: 660, e: 705 },
    hours: { t: 'Holiday hours', ch: 'Facebook', s: 780, e: 810 },
    cup: { t: 'Cupping hour invite', ch: 'Instagram', s: 600, e: 645 },
    oolong: { t: 'Three-minute oolong', ch: 'TikTok', s: 615, e: 660 },
    map: { t: 'Market stall map', ch: 'Facebook', s: 540, e: 585 },
    teaser: { t: 'Weekend market teaser', ch: 'X', s: 720, e: 750 },
    roaster: { t: 'Meet the roaster', ch: 'TikTok', s: 960, e: 1020 },
    fair: { t: 'Winter fair lineup', ch: 'Instagram', s: 600, e: 630 },
  };
  const socialWeekBlocks = () => [[S.recap, S.weigh], [S.steep, S.notes, S.hours], [{ ...S.cup, col: 0, cols: 2 }, { ...S.oolong, col: 1, cols: 2 }], [S.map], [S.teaser, S.roaster], [S.fair], []];
  const SOCIAL_ALLDAY = [[], [chip({ t: 'Loose-leaf storage tips', ch: 'LinkedIn' })], [], [], [], [chip({ t: 'Seed-swap thank-you', ch: 'General' })], []];
  const OFF = [[0, 540], [1050, 1440]];

  /* =================================================================================================
     Screens
     ================================================================================================= */
  const SCREENS = {};
  const PARTS = {};
  const CAPTIONS = {};
  const def = (id, title, caption, fn) => { SCREENS[id] = fn; CAPTIONS[id] = { title, caption }; };

  // ---------- 1. Social · Month ----------
  def('social-month', 'Social · Month — a chip is lifted across days', 'One shared month for both domains: each day shows its number, a <b>load strip</b> (one bar per planned block, in its channel colour, taller for longer blocks) and plan-block chips sorted by time. A chip dragged from Thu 3 to Tue 8 leaves a dashed origin, opens a <b>landing slot at the position it will take</b> in the target day, and the lifted ghost carries a live label that says what is kept (“keeps 11:00 a.m.”). Nothing is saved until the drop.', () => {
    const W = [
      [{ n: 30, out: true, c: [chip({ t: 'Starter open day recap', tm: '9:00', ch: 'General' }), chip({ t: 'Why we weigh, not scoop', tm: '2:00', ch: 'Article' })], l: [['General', 5], ['Article', 11]], past: true },
        { n: 1, today: true, c: [chip({ t: 'Steeping times thread', tm: '9:30', ch: 'X' }), chip({ t: 'Holiday hours', tm: '1:00', ch: 'Facebook' }), chip({ t: 'Loose-leaf storage tips', ch: 'LinkedIn' })], l: [['X', 5], ['Facebook', 5], ['LinkedIn', 3]] },
        { n: 2, c: [chip({ t: 'Cupping hour invite', tm: '10:00', ch: 'Instagram' }), chip({ t: 'Three-minute oolong', tm: '10:15', ch: 'TikTok', tags: [`<span class="tag tag--warn">${ic('split', 'ic--xs')}2</span>`] })], l: [['Instagram', 7], ['TikTok', 7]] },
        { n: 3, c: [chip({ t: 'Market stall map', tm: '9:00', ch: 'Facebook' }), chip({ t: 'Autumn blend tasting notes', tm: '11:00', ch: 'LinkedIn', cls: 'is-origin' })], l: [['Facebook', 7], ['LinkedIn', 7]] },
        { n: 4, c: [chip({ t: 'Weekend market teaser', tm: '12:00', ch: 'X', end: ic('repeat', 'ic--xs') }), chip({ t: 'Meet the roaster', tm: '4:00', ch: 'TikTok' })], l: [['X', 5], ['TikTok', 9]] },
        { n: 5, c: [chip({ t: 'Winter fair lineup', tm: '10:00', ch: 'Instagram' }), chip({ t: 'Seed-swap thank-you', ch: 'General' })], l: [['Instagram', 5], ['General', 3]] }, { n: 6, c: [] }],
      [{ n: 7, c: [chip({ t: 'Oolong week kickoff', tm: '9:00', ch: 'LinkedIn' })], l: [['LinkedIn', 5]] },
        { n: 8, drop: true, c: [chip({ t: 'Steeping times thread #2', tm: '9:30', ch: 'X' }), '<div class="mo-land"></div>', chip({ t: 'Stallholder spotlight', tm: '3:00', ch: 'Instagram' })], l: [['X', 5], ['Instagram', 7]] },
        { n: 9, c: [chip({ t: 'Brew guide: gaiwan basics', tm: '11:00', ch: 'Article' })], l: [['Article', 11]] }, { n: 10, c: [] },
        { n: 11, c: [chip({ t: 'Weekend market teaser', tm: '12:00', ch: 'X', end: ic('repeat', 'ic--xs') })], l: [['X', 5]] }, { n: 12, c: [chip({ t: 'Market day stories', tm: '8:30', ch: 'Instagram' })], l: [['Instagram', 9]] }, { n: 13, c: [] }],
      [{ n: 14, c: [] }, { n: 15, c: [chip({ t: 'Gift tin restock note', tm: '10:00', ch: 'Facebook' })], l: [['Facebook', 5]] },
        { n: 16, c: [chip({ t: 'Winter fair: how to find us', tm: '9:00', ch: 'Instagram' }), chip({ t: 'Fair-day thread', tm: '9:15', ch: 'X' }), `<span class="mo-more">+2 more</span>`], l: [['Instagram', 7], ['X', 5], ['TikTok', 9], ['Facebook', 5]] },
        { n: 17, c: [] }, { n: 18, c: [chip({ t: 'Weekend market teaser', tm: '12:00', ch: 'X', end: ic('repeat', 'ic--xs') })], l: [['X', 5]] }, { n: 19, c: [chip({ t: 'Winter fair recap', tm: '5:00', ch: 'General' })], l: [['General', 7]] }, { n: 20, c: [] }],
      [{ n: 21, c: [chip({ t: 'Last order dates', tm: '9:00', ch: 'Facebook' })], l: [['Facebook', 5]] }, { n: 22, c: [] }, { n: 23, c: [chip({ t: 'Holiday hours reminder', tm: '10:00', ch: 'Instagram' })], l: [['Instagram', 5]] },
        { n: 24, c: [] }, { n: 25, c: [] }, { n: 26, c: [] }, { n: 27, c: [] }],
      [{ n: 28, c: [chip({ t: 'Year in tea: draft', ch: 'Article' })], l: [['Article', 3]] }, { n: 29, c: [] }, { n: 30, c: [chip({ t: 'New year blend teaser', tm: '11:00', ch: 'TikTok' })], l: [['TikTok', 7]] }, { n: 31, c: [] },
        { n: 1, out: true, c: [] }, { n: 2, out: true, c: [] }, { n: 3, out: true, c: [] }],
    ];
    const month = `<div class="panel"><div class="mo" style="--rows:5"><div class="mo-head">${['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((d) => `<div>${d}</div>`).join('')}</div><div class="mo-grid">${W.map((w) => `<div class="mo-week">${w.map((d) => `<div class="mo-cell${d.out ? ' is-out' : ''}${d.today ? ' is-today' : ''}${d.drop ? ' is-drop' : ''}${d.past ? ' is-past' : ''}"><div class="mo-top"><span class="mo-num">${d.n}</span>${d.l ? `<span class="mo-load">${d.l.map(([c, h]) => `<i data-channel="${c}" style="height:${h}px"></i>`).join('')}</span>` : ''}</div>${d.c.join('')}</div>`).join('')}</div>`).join('')}</div></div></div>`;
    const ghost = `<div class="pb s chipline is-ghost" data-channel="LinkedIn" style="position:absolute;left:198px;top:327px;width:172px"><span class="pb-t">${mark('LinkedIn')}<span class="tm">11:00</span><b>Autumn blend tasting notes</b></span></div>
      <span class="pill-time" style="left:210px;top:356px">Tue 8 Dec · keeps 11:00 a.m.</span>${CURSOR(316, 337)}`;
    return frame('social', 'Calendar', `${pbar({ title: 'December <span>2026</span>', view: 'Month', undoLabel: 'Resized “Why we weigh…”', filter: `<span class="select"><span class="sl">Brand</span>All brands${ic('chevD', 'ic--xs')}</span>`, sub: subSocial() })}
      <div class="split">${month}${SOCIAL_SHELF()}</div>${ghost}`);
  });

  // ---------- 2. Social · Week (drag to move) ----------
  def('social-week', 'Social · Week — drag to move across days', 'The lifted block rises to 102% with the drag shadow and stays upright, because a time block’s edges are its times; its origin stays as a dashed outline. The <b>landing slot</b> snaps in 15-minute steps while the ghost follows the pointer freely, a dashed <b>snap line</b> runs to the hour gutter where the live time replaces the hour label, and the pill names the day and range. Day headers carry a planned-time meter. Overlapping drafts (Wed) share the column side by side.', () => {
    const blocks = socialWeekBlocks();
    blocks[1][1] = { ...S.notes, cls: 'is-origin' };
    const extras = { 3: `<div class="tg-slot" style="top:${(855 - 480) * HOUR / 60 + 1}px;height:${45 * HOUR / 60 - 2}px"><span>2:15 – 3:00 p.m.</span></div>
      ${pb({ ...S.notes, s: 855, e: 900, cls: 'is-ghost', style: 'left:34px;right:-40px;margin-top:20px' })}<span class="pill-time" style="left:34px;top:${(855 - 480) * HOUR / 60 - 26}px">Thu 3 Dec · 2:15 – 3:00 p.m.</span>${CURSOR(112, (855 - 480) * HOUR / 60 + 44)}` };
    return frame('social', 'Calendar', `${pbar({ title: 'Nov 30 – Dec 6 <span>2026</span>', view: 'Week', undoLabel: 'Resized “Why we weigh…”', filter: `<span class="select"><span class="sl">Brand</span>All brands${ic('chevD', 'ic--xs')}</span>`, sub: subSocial() })}
      <div class="split"><div class="panel">${tg({ days: SOCIAL_DAYS, blocks, allDay: SOCIAL_ALLDAY, extras, now: { d: 1, m: 640 }, off: OFF, live: 855, dropDay: 3, foot: FOOT })}</div>${SOCIAL_SHELF()}</div>`);
  });

  // ---------- 3. Social · Day (assign a time from the shelf) ----------
  def('social-day', 'Social · Day — assigning a time from the Unscheduled shelf', 'Every shelf card has the same three routes to a time: drag it onto the grid, press <b>S</b> (or its Schedule button) for this popover, or type a phrase. The popover leads with <b>free slots computed from the visible plan</b>, then a one-line quick entry (“thu 3pm 45m”) with its interpretation shown before anything is saved, then explicit fields. The dotted preview on the grid shows where the selected suggestion would land. “Date only” keeps today’s date-only planning.', () => {
    const day = [{ dow: 'Tuesday', n: 1, today: true, load: '1 h 45 m planned', v: 29 }];
    const blocks = [[{ ...S.steep, x: '' }, { ...S.notes, x: '' }, { ...S.hours }, { t: 'Why we weigh, not scoop', ch: 'Article', s: 900, e: 990, x: 'Long read · first draft from the SEO workbench' }]];
    const extras = { 0: `<div class="tg-slot is-new" style="top:${(870 - 480) * HOUR / 60 + 1}px;height:${30 * HOUR / 60 - 2}px"><span>Market stall map for first-timers</span><span>2:30 – 3:00 p.m.</span></div>` };
    const pop = `<div class="pop" style="right:288px;top:150px;width:356px">
      <h3>${mark('Facebook')}Schedule “Market stall map for first-timers”</h3>
      <div class="field">Quick entry<div class="input is-focus">${ic('bolt', 'ic--sm')}today 2:30pm 30m<span class="ph" style="margin-left:auto">${kbd('Enter')}</span></div></div>
      <p>Reads as <b style="color:var(--hq-text)">Tue 1 Dec · 2:30 – 3:00 p.m.</b> · America/New_York</p><hr>
      <div style="font:var(--hq-type-label);color:var(--hq-text-muted)">Free slots</div>
      <div class="pop-row on"><b>Today</b> 2:30 – 3:00 p.m.<span class="end">next free ${kbd('1')}</span></div>
      <div class="pop-row"><b>Tomorrow</b> 9:00 – 9:30 a.m.<span class="end">morning ${kbd('2')}</span></div>
      <div class="pop-row"><b>Fri 4 Dec</b> 9:00 – 9:30 a.m.<span class="end">no Facebook that day ${kbd('3')}</span></div><hr>
      <div style="display:grid;grid-template-columns:1.25fr 1fr 0.9fr;gap:8px">
        <div class="field">Date<div class="input">${ic('event', 'ic--sm')}Tue 1 Dec</div></div><div class="field">Start<div class="input">2:30 p.m.</div></div><div class="field">Length<div class="input">30 m${ic('chevD', 'ic--xs')}</div></div></div>
      <div class="pop-actions"><span class="promise" style="margin-right:auto">${ic('shield', 'ic--sm')}Nothing is posted</span><span class="btn btn--sm btn--ghost">Date only</span><span class="btn btn--sm btn--primary">Save time</span></div></div>`;
    return frame('social', 'Calendar', `${pbar({ title: 'Tuesday, Dec 1 <span>2026</span>', view: 'Day', undoLabel: 'Moved “Holiday hours”', filter: `<span class="select"><span class="sl">Brand</span>All brands${ic('chevD', 'ic--xs')}</span>`, sub: subSocial() })}
      <div class="split"><div class="panel">${tg({ days: day, blocks, allDay: [[chip({ t: 'Loose-leaf storage tips', ch: 'LinkedIn' })]], extras, now: { d: 0, m: 640 }, off: OFF, foot: FOOT })}</div>${SOCIAL_SHELF({ sel: 0 })}</div>`, pop);
  });

  // ---------- 4. Work · Month ----------
  def('work-month', 'Work · Month — same chips, Work’s date kinds, and a day peek', 'Work uses the identical month: the spine and glyph now carry the <b>date kind</b> (target, deadline, start, event) instead of a channel. Coarse dates keep their rule: a month date sits in the period band, a week date in a dashed band over its week, never on a single day. “+3 more” opens a <b>day peek</b> in place (today it navigates away): the full list, quick add and “Open day”, without losing the month.', () => {
    const k = (t, kind, tm, extra = {}) => chip({ t, k: kind, tm, ...extra });
    const late = `<span class="tag tag--danger" title="Overdue">${ic('alert', 'ic--xs')}</span>`;
    const W = [
      { band: '', days: [{ n: 29, out: true, past: true, c: [k('Return the seed-swap tray', 'deadline', '', { tags: [late] })] }, { n: 30, out: true, past: true, c: [k('Sketch vegetable beds', 'start', '9:00')] },
        { n: 1, today: true, c: [k('Call the fair organiser', 'event', '11:00')] }, { n: 2, c: [k('Buy shed primer', 'target', '9:30'), k('Repaint the garden shed', 'target', '1:00')] },
        { n: 3, more: true, c: [k('Quilt binding', 'target', '10:00'), k('Sing at the winter fair', 'event', '6:00'), `<span class="mo-more is-open">+3 more</span>`] }, { n: 4, c: [k('Repaint the garden shed', 'deadline', '')] }, { n: 5, c: [k('Plan a stargazing night', 'target', '9:00')] }] },
      { band: `<span class="wkband" data-kind="target">${ic('target', 'ic--xs')}Learn three bread recipes · week of Dec 6</span>`, days: [{ n: 6, c: [] }, { n: 7, c: [k('Order seed catalogues', 'target', '')] }, { n: 8, c: [] }, { n: 9, c: [k('Bread: first loaf', 'start', '4:00')] }, { n: 10, c: [] }, { n: 11, c: [k('Quilt: backing fabric', 'target', '')] }, { n: 12, c: [k('Atlas Weekend Market stall', 'event', '8:00')] }] },
      { band: '', days: [{ n: 13, c: [] }, { n: 14, c: [k('Coastal path: book train', 'deadline', '')] }, { n: 15, c: [] }, { n: 16, c: [k('Postcards to printer', 'deadline', '12:00')] }, { n: 17, c: [] }, { n: 18, c: [] }, { n: 19, c: [k('Winter fair', 'event', '10:00')] }] },
      { band: '', days: [{ n: 20, c: [] }, { n: 21, c: [k('Plan a stargazing night', 'event', '8:00')] }, { n: 22, c: [] }, { n: 23, c: [] }, { n: 24, c: [] }, { n: 25, c: [] }, { n: 26, c: [] }] },
      { band: '', days: [{ n: 27, c: [] }, { n: 28, c: [k('Year review', 'start', '')] }, { n: 29, c: [] }, { n: 30, c: [] }, { n: 31, c: [k('Spring stall list drafted', 'target', '')] }, { n: 1, out: true, c: [] }, { n: 2, out: true, c: [] }] },
    ];
    const month = `<div class="panel"><div class="tg-band" style="flex:none"><div class="gut" style="width:auto;padding:0 4px 0 12px;text-align:left">December,<br>no set day</div>
        <span class="wkband" data-kind="target">${ic('target', 'ic--xs')}Draft the spring market stall list · Dec 2026</span><span class="wkband" data-kind="deadline">${ic('deadline', 'ic--xs')}Finish the patchwork quilt · Q4 2026</span></div>
      <div class="mo" style="--rows:5"><div class="mo-head">${['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((d) => `<div>${d}</div>`).join('')}</div><div class="mo-grid">${W.map((w) => `<div class="mo-week">${w.band ? `<div class="mo-band">${w.band}</div>` : ''}${w.days.map((d) => `<div class="mo-cell${d.out ? ' is-out' : ''}${d.today ? ' is-today' : ''}${d.past ? ' is-past' : ''}"${w.band ? ' style="padding-top:2px"' : ''}><div class="mo-top"><span class="mo-num">${d.n}</span>${d.today ? `<span class="mo-add" title="New item on this day">${ic('plus', 'ic--xs')}</span>` : ''}</div>${d.c.join('')}</div>`).join('')}</div>`).join('')}</div></div></div>`;
    const peek = `<div class="pop" style="left:772px;top:320px;width:304px">
      <h3>Thursday, Dec 3<span class="end">5 dates · 3 h 30 m</span></h3>
      <div style="display:grid;gap:4px">${chip({ t: 'Quilt binding', k: 'target', tm: '10:00' })}${chip({ t: 'Sing-through rehearsal', k: 'event', tm: '12:30' })}${chip({ t: 'Pick up fair programme', k: 'target', tm: '3:00' })}${chip({ t: 'Sing at the winter fair', k: 'event', tm: '6:00', cls: 'is-selected' })}${chip({ t: 'Seed-swap: label jars', k: 'deadline' })}</div>
      <div class="pop-actions"><span class="btn btn--sm btn--ghost" style="margin-right:auto">${ic('plus', 'ic--sm')}New on Dec 3</span><span class="btn btn--sm">Open day ${kbd('Enter')}</span></div></div>`;
    return frame('work', 'Calendar', `${pbar({ title: 'December <span>2026</span>', view: 'Month', undoLabel: 'Moved “Quilt binding”', sub: subWork() })}
      <div class="split">${month}${WORK_SHELF()}</div>`, peek);
  });

  // ---------- 5. Work · Week (drag to create + resize) ----------
  const workWeekBlocks = () => [[], [{ t: 'Sketch vegetable beds', k: 'start', kl: 'Start', s: 540, e: 630 }], [{ t: 'Call the fair organiser', k: 'event', kl: 'Event', s: 660, e: 720 }],
    [{ t: 'Buy shed primer', k: 'target', kl: 'Target', s: 570, e: 615 }, { t: 'Repaint the garden shed', k: 'target', kl: 'Target', s: 780, e: 900, x: 'Next: sand the door frame · 1 of 2 steps' }],
    [{ t: 'Quilt binding', k: 'target', kl: 'Target', s: 600, e: 660 }, { t: 'Sing at the winter fair', k: 'event', kl: 'Event', s: 1080, e: 1140 }], [], [{ t: 'Plan a stargazing night', k: 'target', s: 540, e: 570, cls: 'is-est', short: '9:00' }]];
  const WORK_BAND = { label: 'This week, no set day', items: [`<span class="wkband" data-kind="target">${ic('target', 'ic--xs')}Learn three bread recipes · week of Nov 29</span>`, `<span class="wkband" data-kind="target">${ic('target', 'ic--xs')}Draft the spring market stall list · Dec 2026</span>`] };
  const WORK_ALLDAY = [[chip({ t: 'Return the seed-swap tray', k: 'deadline', tags: [`<span class="tag tag--danger" title="Overdue">${ic('alert', 'ic--xs')}</span>`] })], [], [], [], [], [chip({ t: 'Repaint the garden shed', k: 'deadline' })], []];
  def('work-week', 'Work · Week — drag to create, and resize from either edge', 'Friday: dragging empty space draws a hatched <b>new block</b> (it starts at 30 minutes and snaps by 15) and opens a one-field composer on release; the item is created with that timed Target in one write. Wednesday: a block is being <b>resized from its lower grip</b>; the label shows the new range and length, and the start grip does the same for the top edge. Saturday shows a date with a start but no end as a 30-minute <b>estimate</b> (dotted lower edge; the word “est.” appears wherever the block has room, as in Agenda).', () => {
    const blocks = workWeekBlocks();
    blocks[3][1] = { ...blocks[3][1], e: 915, cls: 'is-resizing', grips: true, meta: '1:00 – 3:15 p.m. · 2 h 15 m' };
    const extras = {
      3: `<span class="pill-time" style="left:10px;top:${(915 - 480) * HOUR / 60 + 6}px">${ic('clock', 'ic--xs')}Ends 3:15 p.m. · 2 h 15 m</span>${CURSOR(60, (915 - 480) * HOUR / 60 - 8)}`,
      5: `<div class="tg-slot is-new" style="top:${(600 - 480) * HOUR / 60 + 1}px;height:${75 * HOUR / 60 - 2}px"><span>New · 10:00 – 11:15 a.m.</span></div>`,
    };
    const pop = `<div class="pop" style="left:1010px;top:${(600 - 480) * HOUR / 60 + 350}px;width:300px">
      <div class="field">New item · Fri 4 Dec · 10:00 – 11:15 a.m.<div class="input is-focus">Pick up fair programme<span style="width:1px;height:16px;background:var(--hq-text);margin-left:-4px"></span></div></div>
      <div class="g-row" style="gap:5px"><span class="chip chip--kind" data-kind="target" style="box-shadow:inset 0 0 0 1.5px currentColor">${ic('target', 'ic--xs')}Target</span><span class="chip">${ic('deadline', 'ic--xs')}Deadline</span><span class="chip">${ic('start', 'ic--xs')}Start</span><span class="chip">${ic('event', 'ic--xs')}Event</span></div>
      <div class="pop-actions"><span class="promise" style="margin-right:auto">Lands in Inbox · nothing starts</span><span class="btn btn--sm btn--ghost">${kbd('Esc')}</span><span class="btn btn--sm btn--primary">Save ${kbd('Enter')}</span></div></div>`;
    return frame('work', 'Calendar', `${pbar({ title: 'Nov 29 – Dec 5 <span>2026</span>', view: 'Week', undoLabel: 'Moved “Quilt binding”', sub: subWork() })}
      <div class="split"><div class="panel">${tg({ days: WORK_DAYS, blocks, allDay: WORK_ALLDAY, band: WORK_BAND, extras, now: { d: 2, m: 640 }, off: OFF, live: 915, foot: FOOT })}</div>${WORK_SHELF()}</div>`, pop);
  });

  // ---------- 6. Keyboard scheduling (Work · Day) ----------
  def('keyboard', 'Work · Day — keyboard pick-up mode and the shortcut sheet', 'Today every Alt+arrow press is its own save. Daybook adds a <b>pick-up mode</b> that obeys “commit on drop”: <b>Space</b> lifts the focused block, arrows move the landing slot (15 minutes, or a day), Shift+arrows resize, <b>Enter</b> drops with one save and <b>Esc</b> puts it back. The footer becomes a live status line (also announced politely), and the existing Alt+arrow nudges still work as single saves. The sheet lists the whole planning keymap, shared by Social and Work.', () => {
    const day = [{ dow: 'Tuesday', n: 1, today: true, load: '4 h 15 m planned', v: 60 }];
    const blocks = [[{ t: 'Sketch next year’s vegetable beds', k: 'start', kl: 'Start', s: 540, e: 630, x: 'Next: measure the south bed' }, { t: 'Call the fair organiser', k: 'event', kl: 'Event', s: 660, e: 720, cls: 'is-origin' },
      { t: 'Repaint the garden shed', k: 'target', kl: 'Target', s: 780, e: 900, x: 'Next: sand the door frame · 1 of 2 steps' }, { t: 'Quilt binding', k: 'target', kl: 'Target', s: 960, e: 1005 }]];
    const extras = { 0: `<div class="tg-slot" style="top:${(690 - 480) * HOUR / 60 + 1}px;height:${60 * HOUR / 60 - 2}px;right:40%"></div>
      ${pb({ t: 'Call the fair organiser', k: 'event', s: 690, e: 750, cls: 'is-ghost is-kbd', meta: '11:30 a.m. – 12:30 p.m. · Event', style: 'left:3px;right:40%' })}` };
    const row = (k, t) => `<div style="display:flex;justify-content:space-between;gap:10px;padding:3px 0"><span>${t}</span><span style="display:inline-flex;gap:3px">${k.map(kbd).join('')}</span></div>`;
    const sheet = `<div class="pop" style="right:292px;top:156px;width:340px"><h3>${ic('keyboard')}Planning shortcuts<span class="end">${kbd('?')}</span></h3>
      <div style="font:var(--hq-type-label);color:var(--hq-text-muted)">Move a block</div>
      ${row(['Space'], 'Pick up / drop (one save)')}${row(['↑', '↓'], 'Earlier / later by 15 min')}${row(['←', '→'], 'Previous / next day')}${row(['Shift', '↑↓'], 'Shorter / longer')}${row(['Esc'], 'Put it back, nothing saved')}${row(['Alt', '↑↓←→'], 'Nudge now (saves each press)')}
      <hr><div style="font:var(--hq-type-label);color:var(--hq-text-muted)">Plan</div>
      ${row(['N'], 'New block at the time cursor')}${row(['T'], 'Set time…')}${row(['S'], 'Schedule from shelf…')}${row(['Backspace'], 'Clear date (Undo offered)')}${row(['Ctrl', 'Z'], 'Undo last planning change')}
      <hr><div style="font:var(--hq-type-label);color:var(--hq-text-muted)">Look around</div>
      ${row(['M', 'W', 'D', 'A'], 'Month · Week · Day · Agenda')}${row(['J', 'K'], 'Next / previous period')}${row(['.'], 'Today')}</div>`;
    const foot = `<span style="color:var(--hq-text);font-weight:600">${ic('event', 'ic--sm')}</span><span style="color:var(--hq-text);font-weight:600;margin-left:-6px">Moving “Call the fair organiser”</span><span>11:00 → 11:30 a.m. · not saved yet</span><span class="end">${kbd('Enter')} drop · ${kbd('Esc')} cancel</span>`;
    return frame('work', 'Calendar', `${pbar({ title: 'Tuesday, Dec 1 <span>2026</span>', view: 'Day', undoLabel: 'Moved “Quilt binding”', sub: subWork() })}
      <div class="split"><div class="panel">${tg({ days: day, blocks, allDay: [[]], band: { label: 'This day, no set time', items: [chip({ t: 'Return the seed-swap tray', k: 'deadline', tags: ['<span class="tag tag--danger">Overdue · Nov 29</span>'], style: 'max-width:300px' })] }, extras, now: { d: 0, m: 640 }, off: OFF, live: 690, foot })}</div>${WORK_SHELF()}</div>`, sheet);
  });

  // ---------- 7. Agenda ----------
  def('agenda', 'Work · Agenda — the plan as a reading list', 'Agenda uses the same block as a row: time, kind glyph, title, state. Days are sticky headings with relative words; <b>gaps are named</b> (“2 h free”) so the list still reads as a day, and untimed dates sit under their day as all-day rows. Rows move with the same menu, keys and drag as the grid. Social’s Agenda is this component with channel marks (see the component sheet).', () => {
    const r = (kind, tm, sub, t, end = '') => `<div class="ag-row" data-kind="${kind}"><span class="tm">${tm}${sub ? `<small>${sub}</small>` : ''}</span><span class="tt">${ic(kind, 'ic--sm')}<b>${t}</b></span><span class="en">${end}${ic('more', 'ic--sm')}</span></div>`;
    const gap = (t) => `<div class="ag-gap">${t}</div>`;
    const body = `<div class="ag">
      <div class="ag-day"><div class="ag-date"><b>Tue, Dec 1</b><span>Today</span><span class="today">Now 10:40 a.m.</span></div><div class="ag-rows">
        ${r('deadline', 'All day', '', 'Return the seed-swap tray', '<span class="chip chip--danger">Overdue · Nov 29</span>')}${r('start', '9:00 a.m.', '1 h 30 m', 'Sketch next year’s vegetable beds', '<span class="chip">Garden</span>')}${r('event', '11:00 a.m.', '1 h', 'Call the fair organiser')}${gap('1 h free')}${r('target', '1:00 p.m.', '2 h', 'Repaint the garden shed', `<span class="chip">${ic('checklist', 'ic--xs')}1/2</span><span class="chip">Home</span>`)}${gap('1 h free')}${r('target', '4:00 p.m.', '45 m', 'Quilt binding')}</div></div>
      <div class="ag-day"><div class="ag-date"><b>Wed, Dec 2</b><span>Tomorrow</span></div><div class="ag-rows">
        ${r('target', '9:30 a.m.', '45 m', 'Buy shed primer')}${gap('2 h 45 m free')}${r('target', '1:00 p.m.', '2 h', 'Repaint the garden shed', '<span class="chip chip--warn">Second sitting</span>')}</div></div>
      <div class="ag-day"><div class="ag-date"><b>Thu, Dec 3</b><span>In 2 days</span></div><div class="ag-rows">
        ${r('target', '10:00 a.m.', '1 h', 'Quilt binding')}${r('event', '6:00 p.m.', '1 h', 'Sing at the winter fair', `<span class="chip">${ic('link', 'ic--xs')}1</span>`)}</div></div>
      <div class="ag-day"><div class="ag-date"><b>Fri, Dec 4</b><span>In 3 days</span></div><div class="ag-rows">
        ${r('deadline', 'All day', '', 'Repaint the garden shed', '<span class="chip chip--kind" data-kind="deadline">Deadline</span>')}</div></div>
      <div class="ag-day"><div class="ag-date"><b>Sat, Dec 5</b><span>In 4 days</span></div><div class="ag-rows">
        ${r('target', '9:00 a.m.', '30 m est.', 'Plan a stargazing night', '<span class="chip chip--outline">No end set</span>')}</div></div></div>`;
    return frame('work', 'Calendar', `${pbar({ title: 'Dec 1 – 7 <span>2026</span>', view: 'Agenda', undoLabel: 'Moved “Quilt binding”', sub: subWork() })}
      <div class="split"><div class="panel">${body}</div>${WORK_SHELF()}</div>`);
  });

  // ---------- 8. Day Desk (unified planning ritual) ----------
  def('day-desk', 'Day Desk — one day, both domains, a four-step ritual', 'The bold move: a single day plan that reads Social drafts and Work dates together. A four-step ritual (carry over, choose, time-block, close) runs along the top; the left column is <b>candidates</b> from both stores; the centre is one time grid where a draft and a chore are the same kind of block; the right shows <b>capacity against a personal day budget</b> and the resulting order. Each drop is one save to the block’s <b>own</b> store (Work’s Planner or the Social service), with its own guard and its own Undo entry. Nothing is copied between domains, and closing the plan starts nothing.', () => {
    const day = [{ dow: 'Tuesday', n: 1, today: true }];
    const blocks = [[{ ...S.steep, s: 510, e: 540 },
      { t: 'Sketch next year’s vegetable beds', k: 'start', kl: 'Work · Start', s: 540, e: 630, x: 'Next: measure the south bed' },
      { t: 'Call the fair organiser', k: 'event', kl: 'Work · Event', s: 660, e: 720 },
      { t: 'Return the seed-swap tray', k: 'deadline', s: 735, e: 750, tags: ['<span class="tag tag--danger">Overdue</span>'] },
      { ...S.hours, s: 780, e: 810 },
      { t: 'Repaint the garden shed', k: 'target', kl: 'Work · Target', s: 810, e: 930, x: 'Next: sand the door frame · 1 of 2 steps', end: `<span class="tag tag--mute">${ic('checklist', 'ic--xs')}1/2</span>` },
      { ...S.cup, s: 990, e: 1020 }, { t: 'Quilt binding', k: 'target', kl: 'Work · Target', s: 1035, e: 1080 }]];
    const extras = { 0: `<div class="tg-slot" style="top:${(945 - 480) * HOUR / 60 + 1}px;height:${30 * HOUR / 60 - 2}px"><span>3:45 – 4:15 p.m.</span><span>fits · 15 m before the next block</span></div>
      ${pb({ t: 'Autumn blend tasting notes', ch: 'LinkedIn', s: 945, e: 975, cls: 'is-ghost', style: 'left:-44px;right:44%;margin-top:24px', short: '3:45' })}${CURSOR(96, (945 - 480) * HOUR / 60 + 38)}` };
    const cand = shelf({ count: 9, drop: 'Drop a block here to take it off today', body: `
      ${group('Carried over', 'not done yesterday', 1)}
      ${card({ t: 'Buy shed primer', kind: 'chore', why: 'need', chips: [wchip('need', 'Need'), '<span class="chip chip--danger">Was Mon 30</span>'], d: '45 m' })}
      ${group('This week’s focus', 'Work · Horizon Now', 2)}
      ${card({ t: 'Finish the patchwork quilt', kind: 'project', why: 'want', chips: [wchip('want', 'Want'), wchip('', 'Now')], d: '1 h' })}
      ${card({ t: 'Walk the coastal path end to end', kind: 'deadline', why: 'want', chips: [wchip('want', 'Want')], d: '2 h' })}
      ${group('Drafts with no date', 'Social', 3)}
      ${card({ t: 'Autumn blend tasting notes', ch: 'LinkedIn', cls: 'is-origin' })}
      ${card({ t: 'Market stall map for first-timers', ch: 'Facebook', brand: 'Atlas Weekend Market' })}
      ${card({ t: 'Neighborhood tea Q&amp;A', ch: 'Reddit' })}
      ${group('Inbox captures', 'Work · 3 hidden', 3)}` });
    const sr = (tm, d, g, t) => `<div class="sum-row"><span class="tm">${tm}</span><b>${g}<span>${t}</span></b><span class="du">${d}</span></div>`;
    const side = `<div class="side">
      <div class="panel"><h2>Capacity<span class="end">budget 8 h ${ic('gear', 'ic--xs')}</span></h2><div class="big">7 h <small>planned · 1 h free</small></div>
        <div class="meter"><div class="meter-bar"><i class="w" style="width:68.75%"></i><i class="s" style="width:18.75%"></i><i class="a" style="width:6.25%;opacity:.45"></i></div><div class="meter-legend"><span><i style="background:var(--work-dk-target)"></i>Work 5 h 30 m</span><span><i style="background:var(--work-dk-event)"></i>Social 1 h 30 m</span><span><i style="background:var(--hq-accent);opacity:.45"></i>+30 m if dropped</span></div></div></div>
      <div class="panel" style="flex:1;min-height:0"><h2>Today’s plan<span class="end">8 blocks</span></h2>
        ${sr('8:30', '30 m', mark('X'), 'Steeping times thread')}${sr('9:00', '1 h 30', ic('start', 'ic--sm'), 'Sketch vegetable beds')}${sr('11:00', '1 h', ic('event', 'ic--sm'), 'Call the fair organiser')}${sr('12:15', '15 m', ic('deadline', 'ic--sm'), 'Return the seed-swap tray')}${sr('1:00', '30 m', mark('Facebook'), 'Holiday hours')}${sr('1:30', '2 h', ic('target', 'ic--sm'), 'Repaint the garden shed')}${sr('4:30', '30 m', mark('Instagram'), 'Cupping hour invite')}${sr('5:15', '45 m', ic('target', 'ic--sm'), 'Quilt binding')}
        <div class="notice notice--info" style="margin-top:auto">${ic('shield', 'ic--sm')}<span>Every block was saved when it was dropped. <b>Close plan</b> saves nothing new and starts nothing.</span></div></div></div>`;
    const ritual = `<div class="ritual"><span class="st done"><i>${ic('check', 'ic--xs')}</i>Carry over</span><span class="ln"></span><span class="st done"><i>${ic('check', 'ic--xs')}</i>Choose</span><span class="ln"></span><span class="st on"><i>3</i>Time-block</span><span class="ln"></span><span class="st"><i>4</i>Close plan</span></div>`;
    return frame('work', 'Plan day', `<div class="pbar"><div class="step"><button>${ic('chevL', 'ic--sm')}</button><button>Today</button><button>${ic('chevR', 'ic--sm')}</button></div><h1>Plan Tuesday <span>Dec 1</span></h1>${ritual}
        <div class="pbar-end">${save('saved', 'Saved')}${undoBtn('Placed “Cupping hour”')}<span class="btn btn--primary">Close plan</span></div></div>
      <div class="pbar-sub"><span class="chip chip--proposed">Proposed surface</span><span>Reads Work and Social together. Each block saves to its own service; nothing is copied between them.</span><span class="sep"></span><span>Working hours 9:00 a.m. – 5:30 p.m. (this device)</span></div>
      <div class="split split--3">${cand}<div class="panel">${tg({ days: day, blocks, extras, now: { d: 0, m: 640 }, off: OFF, live: 945, zone: 'EST', foot: `<span>${mark('X')} Social draft</span><span style="display:inline-flex;gap:4px;align-items:center">${ic('target', 'ic--sm')} Work date</span><span>Same block, same gestures</span><span class="end">${kbd('Space')} pick up · ${kbd('T')} set time</span>` })}</div>${side}</div>`);
  });

  // ---------- 9. Recurrence ----------
  def('recurrence', 'Recurrence · editing a series — the scope question on the grid', 'A repeating plan shows the <b>repeat glyph</b> on every occurrence; selecting one links the rest of the visible series with a soft ring (Mon to Thu at 5 p.m. here), and occurrences that are not drafts yet read lighter because they are projections. Changing one occurrence asks the standard question once, with the consequence spelled out per choice (how many drafts, which dates). <b>This needs a new advertised service capability</b> in Social (proposed <code>hq-editorial-recurrence-v1</code>) and a Planner equivalent; the screen is marked proposed for that reason.', () => {
    const blocks = socialWeekBlocks();
    const rep = (o) => ({ ...o, end: ic('repeat', 'ic--xs') });
    const daily = { t: 'Tea of the day', ch: 'X', s: 1020, e: 1050, short: '' };
    blocks[0].push(rep({ ...daily, cls: 'is-series' }));
    blocks[1].push(rep({ ...daily, cls: 'is-series' }));
    blocks[2].push(rep({ ...daily, cls: 'is-future is-series' }));
    blocks[3].push(rep({ ...daily, cls: 'is-future is-series' }));
    blocks[4] = [rep({ ...S.teaser, short: '' }), rep({ ...daily, s: 855, e: 885, short: '2:15', cls: 'is-selected' }), S.roaster, rep({ ...daily, cls: 'is-origin' })];
    const dlg = `<div class="scrim"></div><div class="dialog" style="width:500px;left:538px"><h2>Change a repeating plan</h2>
      <p>${mark('X')} <b style="color:var(--hq-text)">Tea of the day</b> repeats every weekday at 5:00 p.m. You moved Fri 4 Dec to <b style="color:var(--hq-text)">2:15 – 2:45 p.m.</b></p>
      <div class="radio on"><i></i><b>This one</b><span>Only Fri 4 Dec moves. It becomes an exception; the series keeps 5:00 p.m.</span></div>
      <div class="radio"><i></i><b>This and following</b><span>Fri 4 Dec and the 14 later weekdays move. Earlier ones stay. The series splits here.</span></div>
      <div class="radio"><i></i><b>All</b><span>All 19 planned weekdays move, including 4 earlier ones that are still drafts.</span></div>
      <div class="notice notice--info">${ic('shield', 'ic--sm')}<span>One save for the whole choice, with one Undo. Nothing is posted.</span></div>
      <div class="pop-actions"><span class="chip chip--proposed" style="margin-right:auto">Needs capability hq-editorial-recurrence-v1</span><span class="btn btn--ghost">Cancel</span><span class="btn btn--primary">Move this one</span></div></div>`;
    return frame('social', 'Calendar', `${pbar({ title: 'Nov 30 – Dec 6 <span>2026</span>', view: 'Week', undoLabel: 'Moved “Holiday hours”', filter: `<span class="select"><span class="sl">Brand</span>All brands${ic('chevD', 'ic--xs')}</span>`, sub: subSocial() })}
      <div class="split"><div class="panel">${tg({ days: SOCIAL_DAYS, blocks, allDay: SOCIAL_ALLDAY, now: { d: 1, m: 640 }, off: OFF, foot: FOOT })}</div>${SOCIAL_SHELF()}</div>`, dlg);
  });

  def('recurrence-degraded', 'Recurrence · unsupported — when the service cannot repeat', 'Without the capability the entry point stays where it is and says why, in words. The control is not hidden (people would hunt for it) and it never fakes a series locally. The honest fallback is <b>Copy to dates</b>: independent drafts, each a normal save with its own Undo, listed before anything is written, with a receipt that says how many were saved. This is how the UI ships before the service does.', () => {
    const blocks = socialWeekBlocks();
    blocks[4][0] = { ...S.teaser, cls: 'is-selected' };
    const ck = (t, on, note = '') => `<div class="check${on ? ' done' : ''}" style="padding:4px 0"><i>${on ? ic('check', 'ic--xs') : ''}</i><span style="text-decoration:none;color:var(--hq-text)">${t}</span><span class="subtle" style="margin-left:auto">${note}</span></div>`;
    const pop = `<div class="pop" style="left:928px;top:300px;width:372px">
      <h3>${mark('X')}Weekend market teaser<span class="end">Fri 4 Dec · 12:00 – 12:30 p.m.</span></h3>
      <div style="display:grid;grid-template-columns:1.2fr 1fr 0.9fr;gap:8px"><div class="field">Date<div class="input">${ic('event', 'ic--sm')}Fri 4 Dec</div></div><div class="field">Start<div class="input">12:00 p.m.</div></div><div class="field">Length<div class="input">30 m</div></div></div>
      <div class="radio is-off" style="grid-template-columns:18px 1fr"><i></i><b>${ic('repeat', 'ic--sm')} Repeat weekly</b><span>Repeating needs a newer Social service. This workspace can only plan one date per draft.</span></div>
      <hr><div style="display:flex;align-items:center;gap:8px"><b style="font:var(--hq-type-heading)">Copy to dates</b><span class="chip chip--ok">Works today</span></div>
      <p>Makes separate drafts with the same text and time. They are not linked: changing one never changes the others.</p>
      <div>${ck('Fri 11 Dec · 12:00 p.m.', true)}${ck('Fri 18 Dec · 12:00 p.m.', true)}${ck('Fri 25 Dec · 12:00 p.m.', false, 'skipped')}${ck('Fri 1 Jan · 12:00 p.m.', true)}</div>
      <div class="pop-actions"><span class="promise" style="margin-right:auto">3 saves, one at a time · each undoable</span><span class="btn btn--sm btn--ghost">Cancel</span><span class="btn btn--sm btn--primary">Create 3 drafts</span></div></div>`;
    return frame('social', 'Calendar', `${pbar({ title: 'Nov 30 – Dec 6 <span>2026</span>', view: 'Week', undoLabel: 'Moved “Holiday hours”', filter: `<span class="select"><span class="sl">Brand</span>All brands${ic('chevD', 'ic--xs')}</span>`, sub: subSocial() })}
      <div class="split"><div class="panel">${tg({ days: SOCIAL_DAYS, blocks, allDay: SOCIAL_ALLDAY, now: { d: 1, m: 640 }, off: OFF, foot: FOOT })}</div>${SOCIAL_SHELF()}</div>`, pop);
  });

  // ---------- 10. Conflicts ----------
  def('conflicts', 'Conflicts — overlap, a refused drop, and a stale version', 'Three different things, three different treatments. <b>Overlap is allowed</b>: two blocks share the column side by side; three or more in a narrow Week column <b>cascade</b> by start time so every title stays readable, and an amber counter marks the group (Mon). A <b>refused drop</b> is shown before release (Sat): the landing slot, snap line, gutter time and pill turn red and say the rule (“ends after midnight”), and on release the block springs back with one shake; nothing is sent. A <b>stale-version conflict</b> (Thu) happens after a send: the block turns red and stays where the Planner has it, a dashed outline marks where your unsaved move would have put it, and the resolver shows the Planner’s value beside yours. Nothing is resent unless you press the explicit button.', () => {
    const start = 14;
    const days = WORK_DAYS.map((d) => ({ ...d, load: undefined }));
    const blocks = [[], [{ t: 'Sketch vegetable beds', k: 'start', s: 900, e: 1020, cas: 0, meta: '3:00 – 5:00 p.m.' }, { t: 'Seed order call', k: 'event', s: 930, e: 990, cas: 1, meta: '3:30 – 4:30' }, { t: 'Buy shed primer', k: 'target', s: 960, e: 1035, cas: 2, meta: '4:00 – 5:15' }],
      [{ t: 'Repaint the garden shed', k: 'target', kl: 'Target', s: 900, e: 1020, x: 'Next: sand the door frame' }],
      [{ t: 'Bread: first loaf', k: 'start', kl: 'Start', s: 930, e: 1020 }],
      [{ t: 'Pick up fair programme', k: 'target', s: 900, e: 930 }, { t: 'Sing at the winter fair', k: 'event', s: 1080, e: 1140, cls: 'is-conflict', meta: '6:00 – 7:00 p.m.', end: `<span class="tag tag--danger" title="Changed elsewhere">${ic('alert', 'ic--xs')}</span>` }],
      [{ t: 'Stargazing: check forecast', k: 'target', s: 1200, e: 1230 }],
      [{ t: 'Coastal path: pack bag', k: 'target', kl: 'Target', s: 1260, e: 1320, cls: 'is-origin' }]];
    const y = (m) => (m - start * 60) * HOUR / 60;
    const extras = {
      1: `<span class="ovl" style="right:5px;top:${y(900) - 15}px">${ic('split', 'ic--xs')}3 overlap</span>`,
      4: `<div class="tg-slot is-yours" style="top:${y(990) + 1}px;height:${60 * HOUR / 60 - 2}px"><span>Your move · 4:30<br>not saved</span></div>`,
      6: `<div class="tg-slot is-refused" style="top:${y(1410) + 1}px;height:${30 * HOUR / 60 - 2}px"></div>
        ${pb({ t: 'Coastal path: pack bag', k: 'target', s: 1410, e: 1470, cls: 'is-ghost is-refused', meta: '11:30 p.m. – 12:30 a.m.', style: 'left:-30px;right:12px;margin-top:5px' }, start)}
        <span class="pill-time is-refused" style="right:6px;top:${y(1410) - 27}px">${ic('x', 'ic--xs')}Ends after midnight · won’t save</span>${CURSOR(44, y(1410) + 34)}`,
    };
    const dayEnd = `<div class="tg-end" style="top:${y(1440)}px">Midnight · a block has to end by here</div>`;
    const pop = `<div class="pop" style="left:388px;top:${y(1080) + 228}px;width:400px">
      <h3>${ic('alert')}This date changed somewhere else</h3>
      <p>Your move was made on an older version, so it was <b style="color:var(--hq-text)">not saved</b>. Nothing was resent.</p>
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px">
        <div class="radio on" style="grid-template-columns:1fr"><b style="grid-column:1">Planner now · rev 14</b><span style="grid-column:1">Thu 3 Dec · 6:00 – 7:00 p.m.<br>Changed 10:31 a.m.</span></div>
        <div class="radio" style="grid-template-columns:1fr"><b style="grid-column:1">Your move · on rev 13</b><span style="grid-column:1">Thu 3 Dec · 4:30 – 5:30 p.m.<br>Tried 10:38 a.m.</span></div></div>
      <div class="pop-actions"><span class="btn btn--sm btn--ghost" style="margin-right:auto">Open item</span><span class="btn btn--sm">Keep Planner’s</span><span class="btn btn--sm btn--primary">Apply my move to rev 14</span></div></div>`;
    return frame('work', 'Calendar', `${pbar({ title: 'Nov 29 – Dec 5 <span>2026</span>', view: 'Week', undoLabel: 'Moved “Quilt binding”', save: `<span class="save" style="color:var(--hq-danger);font-weight:500"><i style="background:var(--hq-danger)"></i>1 conflict</span>`, sub: subWork() })}
      <div class="notice notice--danger">${ic('alert', 'ic--sm')}<span><b>“Sing at the winter fair” was not moved.</b> It changed in the Planner after you picked it up. Review the two versions on the block.</span><span class="end"><span class="btn btn--sm">Review</span></span></div>
      <div class="split"><div class="panel">${tg({ days, start, blocks, extras, off: [[1050, 1440]], live: 1410, liveBad: true, bodyExtras: dayEnd, foot: `<span>Overlap is allowed and marked. A refusal is shown before you let go.</span><span class="end">${kbd('Esc')} cancel the drag</span>` })}</div>${WORK_SHELF()}</div>`, pop);
  });

  // ---------- 11. Undo ----------
  def('undo', 'Undo — toast, the toolbar ledger, and after an uncertain save', 'Three layers. The <b>toast</b> offers Undo for eight seconds with a visible countdown (it pauses on hover and focus). The <b>toolbar Undo</b> never expires and always names what it will reverse; its caret opens the <b>ledger</b> of this session’s planning changes. An <b>unconfirmed save</b> is never undoable and never resent: the block is hatched and locked, the save pill counts it, and the only action is Check (one read; the notice stays until it is resolved). Each Undo is one new save bound to the revision it produced.', () => {
    const blocks = socialWeekBlocks();
    blocks[1][1] = null; blocks[1] = blocks[1].filter(Boolean);
    blocks[1][1] = { ...S.hours, s: 810, e: 840, cls: 'is-unknown', short: '', end: `<span class="tag tag--warn" title="Unconfirmed">${ic('alert', 'ic--xs')}</span>` };
    blocks[3].push({ ...S.notes, s: 855, e: 900, cls: 'is-flash' });
    const lr = (n, t, s, a, cls = '') => `<div class="ledger-row ${cls}"><span class="n">${n}</span><b>${t}</b><small>${s}</small><span class="a">${a}</span></div>`;
    const ledger = `<div class="pop" style="right:458px;top:122px;width:420px"><h3>${ic('undo')}Planning changes<span class="end">this session · ${kbd('Ctrl')}${kbd('Z')}</span></h3>
      ${lr(ic('lock', 'ic--sm'), 'Moved “Holiday hours” to 1:30 p.m.', 'Unconfirmed 10:39 a.m. · can’t be undone until checked', '<span class="btn btn--sm">Check</span>', 'is-locked')}
      ${lr('1', 'Moved “Autumn blend tasting notes” to Thu 3 Dec, 2:15 p.m.', 'Saved 10:38 a.m. · from Tue 1 Dec, 11:00 a.m.', '<span class="btn btn--sm btn--primary">Undo</span>', 'on')}
      ${lr('2', 'Resized “Why we weigh, not scoop” to 1 h 30 m', 'Saved 10:31 a.m. · was 1 h', '<span class="btn btn--sm btn--ghost">Undo to here</span>')}
      ${lr('3', 'Cleared the date of “Seed-swap thank-you”', 'Saved 10:24 a.m. · was Sat 5 Dec', '<span class="btn btn--sm btn--ghost">Undo to here</span>')}
      <hr><p>Undo makes one new save that restores the earlier date, guarded by the version that change produced. If the draft changed since, Undo is refused and says so.</p></div>`;
    const toasts = `<div class="toasts">
      <div class="toast toast--unk"><span class="ti">${ic('alert', 'ic--sm')}</span><b>Save not confirmed: “Holiday hours”</b><small>It may or may not have moved to 1:30 p.m. · Nothing was resent</small><span class="ta"><span class="btn btn--sm">Check</span></span></div>
      <div class="toast"><span class="ti">${ic('check', 'ic--sm')}</span><b>Moved “Autumn blend tasting notes” to Thu 3 Dec, 2:15 p.m.</b><small>Planning change only · nothing posted</small><span class="ta"><span class="btn btn--sm">Undo</span></span><span class="bar" style="--v:64%"></span></div></div>`;
    return frame('social', 'Calendar', `${pbar({ title: 'Nov 30 – Dec 6 <span>2026</span>', view: 'Week', save: save('unk'), undo: undoBtn('Moved “Autumn blend…”', 'is-open'), filter: `<span class="select"><span class="sl">Brand</span>All brands${ic('chevD', 'ic--xs')}</span>`, sub: subSocial() })}
      <div class="split"><div class="panel">${tg({ days: SOCIAL_DAYS, blocks, allDay: SOCIAL_ALLDAY, now: { d: 1, m: 640 }, off: OFF, foot: FOOT })}</div>${SOCIAL_SHELF()}</div>`, ledger + toasts);
  });

  // ---------- 12. Kanban ----------
  const KI = { project: 'project', idea: 'idea', goal: 'deadline', chore: 'chore' };
  function kcard(o) {
    const chips = (o.chips || []).join('');
    const foot = o.foot ? `<div class="foot">${o.foot}</div>` : '';
    return `<div class="kb-card ${o.cls || ''}" style="--why:${o.why ? `var(--work-why-${o.why})` : 'transparent'};${o.style || ''}"><h4>${ic(KI[o.kind] || 'project', 'ic--sm')}<b>${o.t}</b></h4>${chips ? `<div class="chips">${chips}</div>` : ''}${foot}</div>`;
  }
  const dchip = (kind, t, cls = '') => `<span class="chip chip--kind ${cls}" data-kind="${kind}">${ic(kind, 'ic--xs')}${t}</span>`;
  def('kanban', 'Work · Status board — drag physics, drop indicators, collapse, density', 'A card is lifted from Next into Active. The ghost tilts with the pointer’s velocity and keeps the card’s exact face; the origin stays as a dashed slot; in the target column a <b>gap the height of the card</b> opens with a spring between its neighbours and names the landing position. Collapsed columns are 44px rails that still take drops; holding a card over one for 600 ms <b>spring-loads it open</b> (the armed rail is in the component sheet). Density has three steps; each column shows its count against an optional soft limit.', () => {
    const col = (st, name, n, hint, cards, extra = '', cls = '', wip = '') => `<section class="kb-col ${cls}"><div class="kb-head"><span class="st${st === 'inbox' ? ' ring' : ''}" style="--st:var(--work-st-${st})"></span>${name}<span class="count">${n}</span>${wip}<span class="end">${ic('plus', 'ic--sm')}${ic('more', 'ic--sm')}</span></div>${hint ? `<div class="kb-hint">${hint}</div>` : ''}<div class="kb-list">${cards}</div>${extra}</section>`;
    const rail = (st, name, n, cls = '', arm = '') => `<section class="kb-rail ${cls}" style="--st:var(--work-st-${st})"><span class="st"></span><span class="count">${n}</span><span class="name">${name}</span>${arm}</section>`;
    const board = `<div class="kb">
      ${col('inbox', 'Inbox', 2, 'Captured, not yet sorted', kcard({ t: 'Postcards for the winter fair', kind: 'idea' }) + kcard({ t: 'Ask about seed-swap tables', kind: 'chore' }))}
      ${col('considering', 'Considering', 3, '', kcard({ t: 'Draft the spring market stall list', kind: 'project', why: 'exploring', chips: [wchip('exploring', 'Exploring'), wchip('', 'Later'), dchip('target', 'Q2 2027', 'chip--outline')], foot: `<span>${ic('note', 'ic--xs')}</span><span>${ic('link', 'ic--xs')}1</span><b>Market</b>` })
        + kcard({ t: 'Sketch next year’s vegetable beds', kind: 'project', chips: [wchip('', 'Later'), '<span class="chip">Target passed · Nov 21</span>'], foot: '<b>Garden</b>' })
        + kcard({ t: 'Plan a stargazing night', kind: 'idea', why: 'exploring', chips: [wchip('exploring', 'Exploring'), wchip('', 'Someday'), dchip('deadline', 'Dec 21')] }))}
      ${col('next', 'Next', 4, '', kcard({ t: 'Learn three bread recipes', kind: 'goal', why: 'want', chips: [wchip('want', 'Want'), wchip('', 'Soon'), dchip('target', 'Wk of Dec 6', 'chip--outline')], foot: '<b>Kitchen</b>' })
        + kcard({ t: 'Sing at the winter fair', kind: 'goal', why: 'want', chips: [wchip('want', 'Want'), wchip('', 'Now'), dchip('event', 'Dec 3 · 6 p.m.')] })
        + kcard({ t: 'Walk the coastal path end to end', kind: 'goal', why: 'want', cls: 'is-origin', chips: [wchip('want', 'Want'), wchip('', 'Now'), dchip('target', 'Jun 19 2027')] })
        + kcard({ t: 'Return the seed-swap tray', kind: 'chore', why: 'need', chips: [wchip('need', 'Need'), wchip('', 'Soon'), '<span class="chip chip--danger">Overdue · Nov 29</span>'], foot: '<b>Garden</b>' }), '', '', '<span class="wip over">4 / 3</span>')}
      ${col('active', 'Active', 2, '', kcard({ t: 'Repaint the garden shed', kind: 'chore', why: 'need', chips: [wchip('need', 'Need'), wchip('', 'Now'), dchip('deadline', 'Dec 4'), '<span class="chip chip--danger" style="background:transparent;box-shadow:inset 0 0 0 1px currentColor">↑ High</span>'], foot: `<span>${ic('checklist', 'ic--xs')}1/2</span><b>Home</b>` })
        + '<div class="kb-gap" style="height:74px">Active · position 2 of 3</div>'
        + kcard({ t: 'Finish the patchwork quilt', kind: 'project', why: 'want', chips: [wchip('want', 'Want'), wchip('', 'Now'), dchip('target', 'Feb 2027', 'chip--outline')], foot: `<span>${ic('checklist', 'ic--xs')}0/1</span><b>Home</b>` }), '', 'is-drop', '<span class="wip">2 / 3</span>')}
      ${rail('on_hold', 'On hold', 1)}${rail('done', 'Done', 6)}${rail('dropped', 'Dropped', 2)}</div>`;
    const ghost = kcard({ t: 'Walk the coastal path end to end', kind: 'goal', why: 'want', cls: 'is-ghost', style: 'left:822px;top:306px;width:236px', chips: [wchip('want', 'Want'), wchip('', 'Now'), dchip('target', 'Jun 19 2027')] }) + CURSOR(954, 340);
    const head = `<div class="pbar"><h1>Status board</h1><span class="muted" style="font:var(--hq-type-small)"><b style="color:var(--hq-text)">14 cards</b> · not project-scoped</span>
        <div class="pbar-end">${save()}${undoBtn('Moved “Sing at the winter fair” to Next')}${seg([['Comfortable'], ['Compact'], ['Titles']], 'Comfortable')}<span class="btn btn--ghost btn--sm">Keyboard ${kbd('?')}</span></div></div>
      <div class="pbar-sub" style="gap:8px"><span class="input" style="flex:1;max-width:400px;height:28px">${ic('plus', 'ic--sm')}<span class="ph">Capture to Inbox…</span><span style="margin-left:auto">${kbd('N')}</span></span><span class="input" style="width:200px;height:28px">${ic('search', 'ic--sm')}<span class="ph">Search planning</span></span>
        <span class="select" style="height:28px"><span class="sl">Kind</span>Any${ic('chevD', 'ic--xs')}</span><span class="select" style="height:28px"><span class="sl">Horizon</span>Any${ic('chevD', 'ic--xs')}</span><span class="select" style="height:28px"><span class="sl">Area</span>Any${ic('chevD', 'ic--xs')}</span>
        <span style="margin-left:auto">Moving a card is a planning change only. It never starts work.</span></div>`;
    PARTS.kbHead = head; PARTS.board = board;
    return frame('work', 'Status board', `${head}${board}${ghost}`);
  });

  // ---------- 13. Timeline + detail ----------
  def('timeline', 'Work · Timeline with the detail panel — and a schedule strip inside it', 'Timeline keeps its rules (horizon lanes, eight quarters, bars only when both ends were set, coarse dates drawn as the period they name) and gains the shared block colours and a Today line with a label. Opening a row slides the <b>detail panel</b> in beside it rather than over it. New in the panel: a <b>five-day schedule strip</b> where the item’s own block can be dragged or resized against the rest of the week in grey, so time-boxing doesn’t require leaving the item.', () => {
    const qs = ['Q4 <b>2026</b>', 'Q1 <b>2027</b>', 'Q2', 'Q3', 'Q4', 'Q1 <b>2028</b>', 'Q2', 'Q3'];
    const row = (kind, t, marks, cls = '') => `<div class="tl-row ${cls}"><div class="nm">${ic(KI[kind], 'ic--sm')}<b>${t}</b></div><div class="tr">${marks}</div></div>`;
    const m = (k, left) => `<span class="tl-mark" data-kind="${k}" style="left:${left}%">${ic(k, 'ic--xs')}</span>`;
    const bar = (k, l, w) => `<span class="tl-bar" data-kind="${k}" style="left:${l}%;width:${w}%"></span>`;
    const per = (k, l, w) => `<span class="tl-period" data-kind="${k}" style="left:${l}%;width:${w}%"></span>`;
    const lane = (name, hint, rows, cls = '') => `<div class="tl-lane ${cls}"><div class="lane-name">${name}<span>${hint}</span></div>${rows}</div>`;
    const tl = `<div class="panel" style="flex:1;min-width:0"><div class="tl" style="--q:8"><div class="tl-head"><div class="tl-lab">Horizon lanes</div><div class="tl-q">${qs.map((q, i) => `<div${i === 0 ? ' class="cur"' : ''}>${q}</div>`).join('')}</div></div>
      <div style="position:relative;flex:1;min-height:0"><div style="position:absolute;left:250px;right:0;top:0;bottom:0"><div class="tl-today" style="left:8.3%"><span>Today · Dec 1</span></div></div>
      ${lane('Now', 'this week’s focus · 4', row('chore', 'Repaint the garden shed', bar('target', 8.4, 0.6) + m('deadline', 8.7), 'is-selected') + row('goal', 'Sing at the winter fair', m('event', 8.6)) + row('project', 'Finish the patchwork quilt', bar('target', 3, 16) + m('target', 19)) + row('goal', 'Walk the coastal path end to end', m('target', 33.6)))}
      ${lane('Soon', 'next few weeks · 2', row('goal', 'Learn three bread recipes', per('target', 8.9, 1.2)) + row('chore', 'Return the seed-swap tray', m('deadline', 8.1)))}
      ${lane('Later', 'this year or next · 2', row('project', 'Draft the spring market stall list', per('target', 25, 12.5)) + row('project', 'Sketch next year’s vegetable beds', bar('start', 7.2, 9) + m('target', 16.2)))}
      ${lane('Someday', 'no pressure · 1', row('idea', 'Plan a stargazing night', m('deadline', 10.2)))}
      ${lane('No horizon', 'drag a row onto a lane to give it one · 1', row('idea', 'Postcards for the winter fair', ''))}</div></div>
      <div class="tg-foot"><span>${kbd('Alt')}${kbd('↑↓')} change lane</span><span>${kbd('M')} move menu</span><span>Bars need both a start and an end</span><span class="end">${kbd('Enter')} open detail</span></div></div>`;
    const mh = ['Tue 1', 'Wed 2', 'Thu 3', 'Fri 4', 'Sat 5'];
    const mini = `<div class="mini"><div class="mh" style="border-left:0"></div>${mh.map((d, i) => `<div class="mh${i === 0 ? ' t' : ''}">${d}</div>`).join('')}
      <div class="mg"><span style="top:28px">10</span><span style="top:56px">12</span><span style="top:84px">2</span></div>
      <div class="mc"><i class="mb busy" style="top:14px;height:21px"></i><i class="mb busy" style="top:42px;height:14px"></i></div>
      <div class="mc"><i class="mb busy" style="top:21px;height:11px"></i><i class="mb sel" data-kind="target" style="top:70px;height:28px"></i></div>
      <div class="mc"><i class="mb busy" style="top:28px;height:14px"></i></div><div class="mc"></div><div class="mc"><i class="mb busy" style="top:14px;height:7px"></i></div></div>`;
    const dt = `<aside class="dt"><div class="dt-head">${ic('chore')}<h2>Repaint the garden shed</h2><span class="btn btn--sm btn--ghost btn--icon">${ic('more', 'ic--sm')}</span><span class="btn btn--sm btn--ghost btn--icon">${ic('x', 'ic--sm')}</span></div>
      <div class="dt-body">
        <div class="dt-sec"><div class="pills">${[['inbox', 'Inbox'], ['considering', 'Considering'], ['next', 'Next'], ['active', 'Active'], ['on_hold', 'On hold'], ['done', 'Done']].map(([s, n]) => `<span class="pill${s === 'active' ? ' on' : ''}" style="--st:var(--work-st-${s})"><i></i>${n}</span>`).join('')}</div>
          <div class="g-row" style="gap:5px">${wchip('need', 'Need')}${wchip('', 'Now')}<span class="chip chip--danger" style="background:transparent;box-shadow:inset 0 0 0 1px currentColor">↑ High</span><span class="chip">Home</span></div></div>
        <div class="dt-sec"><h3>Dates<span class="end">${ic('plus', 'ic--xs')}Add</span></h3>
          <div class="dt-date" data-kind="target"><span class="chip chip--kind">${ic('target', 'ic--xs')}Target</span><span><b>Wed, Dec 2 · 1:00 – 3:00 p.m.</b><small>Tomorrow · 2 h · America/New_York</small></span>${ic('more', 'ic--sm')}</div>
          <div class="dt-date" data-kind="deadline"><span class="chip chip--kind">${ic('deadline', 'ic--xs')}Deadline</span><span><b>Fri, Dec 4</b><small>In 3 days · all day</small></span>${ic('more', 'ic--sm')}</div></div>
        <div class="dt-sec"><h3>Schedule<span class="chip chip--proposed" style="height:17px">New</span><span class="end">drag to time-box · saves on drop</span></h3>${mini}</div>
        <div class="dt-sec"><h3>Next steps<span class="end">1 of 2</span></h3><div class="check done"><i>${ic('check', 'ic--xs')}</i><span>Buy primer and two brushes</span></div><div class="check"><i></i><span>Sand the door frame</span></div></div>
        <div class="dt-sec"><h3>Notes</h3><div class="input" style="height:auto;padding:7px 9px;white-space:normal;font:var(--hq-type-small);color:var(--hq-text-muted)">Two coats if the forecast holds. Borrow the tall ladder from next door.</div></div>
      </div><div class="tg-foot"><span class="save"><i></i>Saved · rev 14</span><span class="end">${kbd('Esc')} close · ${kbd('Ctrl')}${kbd('Z')} undo</span></div></aside>`;
    PARTS.dt = dt;
    return frame('work', 'Timeline', `<div class="pbar"><div class="step"><button>${ic('chevL', 'ic--sm')}</button><button>Today</button><button>${ic('chevR', 'ic--sm')}</button></div><h1>Timeline <span>Q4 2026 – Q3 2028</span></h1>
        <div class="pbar-end">${save()}${undoBtn('Moved “Bread recipes” to Soon')}${seg([['Quarters'], ['Months']], 'Quarters')}</div></div>
      <div class="pbar-sub"><span>Horizon lanes across eight quarters. A row changes lane by drag, ${kbd('Alt')}${kbd('↑↓')} or its menu; each is one change with Undo.</span></div>
      <div style="flex:1;min-height:0;display:flex;gap:12px">${tl}${dt}</div>`);
  });

  // ---------- 15. Social · Agenda ----------
  def('social-agenda', 'Social · Agenda — the same rows with channel marks', 'Social’s Agenda is the Work Agenda component with channel marks instead of date kinds: day headings with relative words, named free gaps, date-only drafts as rows with a “Set time” action, and the overlap and repeat marks from the grid (the repeat mark belongs to the proposed recurrence capability). One component, two domains.', () => {
    const r = (ch, tm, sub, t, end = '') => `<div class="ag-row" data-channel="${ch}"><span class="tm">${tm}${sub ? `<small>${sub}</small>` : ''}</span><span class="tt">${mark(ch)}<b>${t}</b></span><span class="en">${end}${ic('more', 'ic--sm')}</span></div>`;
    const gap = (t) => `<div class="ag-gap">${t}</div>`;
    const set = '<span class="chip chip--outline">Set time</span>';
    const brand = (b) => `<span class="chip">${b}</span>`;
    const body = `<div class="ag">
      <div class="ag-day"><div class="ag-date"><b>Tue, Dec 1</b><span>Today</span><span class="today">Now 10:40 a.m.</span></div><div class="ag-rows">
        ${r('LinkedIn', 'Date only', '', 'Loose-leaf storage tips', set)}${r('X', '9:30 a.m.', '30 m', 'Steeping times thread', brand('Larkspur Tea Co.'))}${r('LinkedIn', '11:00 a.m.', '45 m', 'Autumn blend tasting notes', brand('Larkspur Tea Co.'))}${gap('1 h 15 m free')}${r('Facebook', '1:00 p.m.', '30 m', 'Holiday hours', brand('Larkspur Tea Co.'))}</div></div>
      <div class="ag-day"><div class="ag-date"><b>Wed, Dec 2</b><span>Tomorrow</span></div><div class="ag-rows">
        ${r('Instagram', '10:00 a.m.', '45 m', 'Cupping hour invite')}${r('TikTok', '10:15 a.m.', '45 m', 'Three-minute oolong', `<span class="chip chip--warn">${ic('split', 'ic--xs')}Overlaps 30 m</span>`)}</div></div>
      <div class="ag-day"><div class="ag-date"><b>Thu, Dec 3</b><span>In 2 days</span></div><div class="ag-rows">
        ${r('Facebook', '9:00 a.m.', '45 m', 'Market stall map', brand('Atlas Weekend Market'))}</div></div>
      <div class="ag-day"><div class="ag-date"><b>Fri, Dec 4</b><span>In 3 days</span></div><div class="ag-rows">
        ${r('X', '12:00 p.m.', '30 m', 'Weekend market teaser', `<span class="chip">${ic('repeat', 'ic--xs')}Weekly</span>`)}${gap('3 h 30 m free')}${r('TikTok', '4:00 p.m.', '1 h', 'Meet the roaster')}</div></div>
      <div class="ag-day"><div class="ag-date"><b>Sat, Dec 5</b><span>In 4 days</span></div><div class="ag-rows">
        ${r('General', 'Date only', '', 'Seed-swap thank-you', set)}${r('Instagram', '10:00 a.m.', '30 m', 'Winter fair lineup')}</div></div></div>`;
    return frame('social', 'Calendar', `${pbar({ title: 'Dec 1 – 7 <span>2026</span>', view: 'Agenda', undoLabel: 'Moved “Holiday hours”', filter: `<span class="select"><span class="sl">Brand</span>All brands${ic('chevD', 'ic--xs')}</span>`, sub: subSocial() })}
      <div class="split"><div class="panel">${body}</div>${SOCIAL_SHELF()}</div>`);
  });

  // ---------- 16. Work · detail sheet over the board ----------
  def('work-detail', 'Work · Status board with the detail sheet — the board keeps its shape', 'Opening a card from the board does not squeeze or re-flow the columns: the detail arrives as a <b>sheet over the board’s trailing edge</b>, and the board scrolls just far enough to keep the open card visible beside it, outlined, so the two are visibly the same thing. In views that re-flow without loss (Timeline, List, Agenda) the same panel docks beside the view instead; under 900px of window width it is a full-height sheet everywhere. Esc closes it and returns focus to the card.', () => {
    SCREENS.kanban(); SCREENS.timeline();
    const board = PARTS.board.replace(' is-origin', '').replace(/<div class="kb-gap"[^>]*>[^<]*<\/div>/, '').replace('kb-col is-drop', 'kb-col')
      .replace(/<div class="kb-card "( style="[^"]*"><h4>(?:(?!<\/h4>).)*<b>Repaint the garden shed<\/b>)/, '<div class="kb-card is-selected"$1');
    return frame('work', 'Status board', `${PARTS.kbHead}<div style="flex:1;min-height:0;display:flex;overflow:hidden;margin:0 -16px 0 0"><div style="flex:1;min-width:0;display:flex;transform:translateX(-252px)">${board}</div></div>`,
      PARTS.dt.replace('<aside class="dt">', '<aside class="dt dt--sheet">'));
  });

  // ---------- 17. Event states as one screen ----------
  def('event-states', 'Event states — every state of the plan block on one screen', 'The state sheet as a single 1440×900 frame: the block at rest in both domains, hover, selected, origin, lifted, saving, unconfirmed, conflict, estimate, repeating, context and paused; the four densities by duration; the two overlap layouts; and the same item as a month chip and an agenda row.', () =>
    `<div class="frame frame--sheet"><h1>Plan block · states</h1><p>One object in every view. Every state pairs its colour with a shape, a pattern or a word.</p>${sheets('states')}</div>`);

  // ---------- 18. Work card: anatomy, states, density, drop targets ----------
  def('work-card', 'Work card — anatomy, states, density and drop targets', 'The board card speaks the same language as the plan block: a spine for why it matters, a glyph for its kind, chips for horizon and the next date, and the same origin, lifted, unconfirmed and conflict states. Below: the chip vocabulary, the three board densities, the two drop indicators, the collapsed column rail at rest and armed, and the shelf card that carries a length before it is dropped.', () => {
    const b = { t: 'Repaint the garden shed', kind: 'chore', why: 'need', chips: [wchip('need', 'Need'), wchip('', 'Now'), dchip('deadline', 'Dec 4')], foot: `<span>${ic('checklist', 'ic--xs')}1/2</span><b>Home</b>` };
    const S = (label, html, cls = '') => `<div class="g-card ${cls}"><h4>${label}</h4><div class="g-stage g-stage--col">${html}</div></div>`;
    const L = (top, html) => `<span class="g-lbl" style="left:268px;top:${top}px;width:246px">${html}</span>`;
    const anatomy = `<div class="g-card g-card--w2"><h4>Anatomy</h4><div class="g-stage g-stage--col" style="height:154px"><div style="width:240px">${kcard(b)}</div>
      ${L(8, '<b>Spine</b> · why: Need, Want or Exploring. It never means selected or changed.')}
      ${L(43, '<b>Glyph</b> · kind: chore, project, goal or idea. The calendar block uses the same glyph.')}
      ${L(78, '<b>Chips</b> · why, horizon, then the next date with its kind glyph. A period with no set day is outlined.')}
      ${L(113, '<b>Foot</b> · steps done, links and area. Hidden in Compact and Titles.')}</div></div>`;
    const warn = `<span class="chip chip--warn">${ic('alert', 'ic--xs')}Unconfirmed</span>`;
    const leg = (name, items) => `<div class="g-leg"><span>${name}</span>${items}</div>`;
    const pills = [['inbox', 'Inbox'], ['considering', 'Considering'], ['next', 'Next'], ['active', 'Active'], ['on_hold', 'On hold'], ['done', 'Done'], ['dropped', 'Dropped']].map(([s, n]) => `<span class="pill" style="--st:var(--work-st-${s})"><i></i>${n}</span>`).join('');
    const legend = `<div class="g-card g-card--w3"><h4>Chip vocabulary · every hue has a word or a glyph</h4><div class="g-stage" style="display:grid;gap:9px">
      ${leg('Status', pills)}
      ${leg('Why', wchip('need', 'Need') + wchip('want', 'Want') + wchip('exploring', 'Exploring') + '<em>also the card spine</em>')}
      ${leg('Horizon', wchip('', 'Now') + wchip('', 'Soon') + wchip('', 'Later') + wchip('', 'Someday'))}
      ${leg('Date', dchip('target', 'Target') + dchip('deadline', 'Deadline') + dchip('start', 'Start') + dchip('event', 'Event') + dchip('target', 'Wk of Dec 6', 'chip--outline') + '<span class="chip chip--danger">Overdue · Nov 29</span><span class="chip chip--danger" style="background:transparent;box-shadow:inset 0 0 0 1px currentColor">↑ High</span>')}</div></div>`;
    return `<div class="frame frame--sheet"><h1>Board card · anatomy, states and density</h1><p>The same grammar as the plan block. Spine and glyph say what kind of thing it is; fill, ring, dashes and hatch say what is happening to it.</p><div class="g-sheet">
      ${anatomy}${S('Selected / focus', kcard({ ...b, cls: 'is-selected' }))}${S('Origin while dragging', kcard({ ...b, cls: 'is-origin' }))}${S('Lifted · tilts up to 3°', kcard({ ...b, cls: 'is-ghost', style: 'position:relative;margin:3px 6px 9px' }))}
      ${S('Unconfirmed', kcard({ ...b, cls: 'is-unknown', chips: [wchip('need', 'Need'), warn], foot: '<span>Move to Active not confirmed</span><b>Check</b>' }))}${S('Conflict', kcard({ ...b, cls: 'is-conflict', chips: [wchip('need', 'Need'), '<span class="chip chip--danger">Changed elsewhere</span>'], foot: '<span>Kept at the Planner’s value</span><b>Review</b>' }))}${legend}
      ${sheets('work')}</div></div>`;
  });

  // ---------- 19. Motion storyboard ----------
  def('motion', 'Motion storyboard — key frames for each gesture', 'A still page cannot move, so each gesture is laid out as four key frames at true grid scale (14px per 15 minutes). The live loops are in the Motion section below; timings and curves are in the spec table.', () => {
    const grips = '<i class="pb-grip top"></i><i class="pb-grip bot"></i>';
    const B = (x, y, w, h, cls = '', extra = '', t = 'Tasting notes', ch = 'LinkedIn') => `<div class="pb ${cls}" data-channel="${ch}" style="left:${x}px;top:${y}px;width:${w}px;height:${h}px"><span class="pb-t">${mark(ch)}<b>${t}</b></span>${extra}</div>`;
    const SL = (x, y, w, h, cls = '', t = '') => `<div class="tg-slot ${cls}" style="left:${x}px;top:${y}px;width:${w}px;height:${h}px"><span>${t}</span></div>`;
    const PL = (x, y, t, cls = '') => `<span class="pill-time ${cls}" style="left:${x}px;top:${y}px">${t}</span>`;
    const X = (x, y, w, h, cls = '', t = '') => `<div class="sb-box ${cls}" style="left:${x}px;top:${y}px;width:${w}px;height:${h}px">${t}</div>`;
    const AR = (x, y, w, cls = '') => `<i class="sb-arrow ${cls}" style="left:${x}px;top:${y}px;width:${w}px"></i>`;
    const f = (n, cap, html, plain = false) => `<div class="sb-cell"><div class="sb-stage${plain ? ' plain' : ''}">${html}</div><span><b>${n}</b> ${cap}</span></div>`;
    const row = (name, note, cells) => `<div class="sb-row"><div>${name}<small>${note}</small></div>${cells.join('')}</div>`;
    const col2 = X(156, 6, 120, 20, '', 'Repaint the shed') + X(156, 34, 120, 20, '', 'Patchwork quilt');
    const month = (hi) => [0, 1, 2, 3, 4].map((i) => X(14, 4 + 12 * i, 263, 9, i === 1 ? hi : '')).join('');
    const mini = (sel) => X(14, 6, 80, 20, '', 'Bread recipes') + X(14, 32, 80, 20, sel, 'Repaint shed') + X(102, 6, 80, 20, '', 'Quilt');
    const rows = [
      row('Move a block', 'pointer or Space + arrows', [
        f(1, 'Arm: 5px of travel or a 200ms hold', B(20, 10, 130, 26, 'is-hover') + CURSOR(118, 20)),
        f(2, 'Lift 60ms: scale 1.02, shadow, upright', B(20, 10, 130, 26, 'is-origin') + B(25, 6, 130, 26, 'is-ghost') + CURSOR(122, 16)),
        f(3, 'Carry: slot and label snap by 15 min', B(20, 10, 130, 26, 'is-origin') + SL(152, 24, 128, 26) + B(134, 31, 128, 26, 'is-ghost') + PL(152, 3, 'Thu · 2:15 p.m.') + CURSOR(226, 42)),
        f(4, 'Drop: settle 420ms, then a 1.2s wash', B(152, 24, 128, 26, 'wash')),
      ]),
      row('Resize', 'either edge', [
        f(1, 'Hover: both grips appear', B(20, 15, 150, 26, 'is-hover', grips)),
        f(2, 'Grab the lower grip', B(20, 15, 150, 26, 'is-resizing', grips) + CURSOR(88, 33)),
        f(3, 'Edge steps by 15 min; label follows', B(20, 15, 150, 40, 'is-resizing', grips) + PL(178, 36, 'Ends 3:15 · 45 m') + CURSOR(88, 47)),
        f(4, 'Release: one save, wash', B(20, 15, 150, 40, 'wash')),
      ]),
      row('Create by dragging', 'empty time', [
        f(1, 'Press on empty time', CURSOR(60, 12)),
        f(2, 'Hatched slot starts at 30 minutes', SL(20, 15, 150, 26, 'is-new', 'New · 10:00') + CURSOR(120, 33)),
        f(3, 'Grows in 15-minute steps', SL(20, 15, 150, 40, 'is-new', 'New · 10:00 – 10:45') + CURSOR(120, 47)),
        f(4, 'Release: one-field composer, Enter saves', SL(20, 15, 150, 40, 'is-new') + X(100, 23, 184, 24, 'sheet', 'Pick up fair programme <kbd>Enter</kbd>')),
      ]),
      row('Refused drop', 'rule checked before release', [
        f(1, 'Slot, line and pill turn red', B(14, 10, 118, 26, 'is-origin') + SL(152, 38, 128, 26, 'is-refused') + B(140, 34, 128, 26, 'is-ghost is-refused') + PL(144, 5, 'Ends after midnight', 'is-refused')),
        f(2, 'Release: one shake ±5, 4, 3, 2px', X(144, 34, 128, 26, 'origin') + X(160, 34, 128, 26, 'origin') + B(152, 34, 128, 26, 'is-ghost is-refused')),
        f(3, 'Flies home in 240ms', B(14, 5, 118, 26, 'is-origin') + B(96, 35, 118, 26, 'is-ghost') + AR(222, 48, 56, 'back')),
        f(4, 'Back where it was; nothing sent', B(14, 10, 118, 26) + X(152, 13, 128, 20, 'dim', 'Nothing was sent')),
      ]),
      row('Board card', 'tilt allowed: it is a card', [
        f(1, 'Card at rest', X(14, 6, 120, 20, '', 'Coastal path') + X(14, 34, 120, 20, '', 'Seed-swap tray') + col2, true),
        f(2, 'Lift: tilt follows velocity, up to 3°', X(14, 6, 120, 20, 'origin') + X(14, 34, 120, 20, '', 'Seed-swap tray') + X(28, 1, 120, 20, 'lift tilt', 'Coastal path') + col2, true),
        f(3, 'A card-sized gap opens (FLIP, 240ms)', X(14, 6, 120, 20, 'origin') + X(14, 34, 120, 20, '', 'Seed-swap tray') + X(156, 3, 120, 18, '', 'Repaint the shed') + X(156, 24, 120, 18, 'gap') + X(156, 45, 120, 18, '', 'Patchwork quilt') + X(126, 18, 120, 20, 'lift tilt', 'Coastal path'), true),
        f(4, 'Drop settles; Esc flies it back', X(14, 6, 120, 20, '', 'Seed-swap tray') + X(156, 3, 120, 18, '', 'Repaint the shed') + X(156, 24, 120, 18, 'wash', 'Coastal path') + X(156, 45, 120, 18, '', 'Patchwork quilt'), true),
      ]),
      row('Month to Week', 'toolbar stays still', [
        f(1, 'Month: the week you were in', month('sel'), true),
        f(2, 'That row grows; the others fade', X(14, 4, 263, 9, 'dim ghosted') + X(14, 16, 263, 32, 'sel') + X(14, 52, 263, 9, 'dim ghosted'), true),
        f(3, 'Day columns cross-fade in (160ms)', X(14, 4, 263, 58, 'sel') + [0, 1, 2, 3, 4, 5, 6].map((i) => X(18 + 37 * i, 8, 33, 50, 'dim ghosted')).join(''), true),
        f(4, 'Week; a selected block keeps its place', [0, 1, 2, 3, 4, 5, 6].map((i) => X(14 + 38 * i, 4, 34, 58, '')).join('') + X(130, 20, 30, 14, 'sel'), true),
      ]),
      row('Undo', 'toast, toolbar or Ctrl+Z', [
        f(1, 'After a move: toast and named Undo', B(152, 24, 128, 26) + X(14, 38, 124, 22, 'sheet', 'Moved · Undo 8 s')),
        f(2, 'Undo: the block lifts from its new slot', B(152, 24, 128, 26, 'is-origin') + B(112, 19, 128, 26, 'is-ghost') + AR(42, 32, 60, 'back')),
        f(3, 'Travels back by FLIP in 360ms', B(152, 24, 128, 26, 'is-origin') + B(46, 13, 128, 26, 'is-ghost')),
        f(4, 'Old slot, wash; it was one new save', B(20, 10, 130, 26, 'wash')),
      ]),
      row('Detail sheet', 'open and close', [
        f(1, 'Card pressed', mini('sel'), true),
        f(2, 'Sheet slides 16px and fades in, 240ms', mini('sel') + X(206, 4, 79, 58, 'sheet ghosted'), true),
        f(3, 'Open: the board is not squeezed', mini('sel') + X(190, 4, 95, 58, 'sheet', 'Repaint shed'), true),
        f(4, 'Esc: leaves toward the edge; focus returns', mini('sel') + X(214, 4, 71, 58, 'sheet ghosted'), true),
      ]),
    ];
    return `<div class="frame frame--sheet"><h1>Motion storyboard</h1><p>Key frames, left to right. Under reduced motion every gesture keeps frames 1 and 4 and drops the travel between them; a dragged object still follows the pointer.</p><div class="sb">${rows.join('')}</div></div>`;
  });

  /* =================================================================================================
     Component sheet and motion lab (gallery only)
     ================================================================================================= */
  function sheets(only) {
    const st = (label, html, note = '') => `<div class="g-card"><h4>${label}</h4><p>${note}</p><div class="g-stage" style="height:${note === 'x' ? 0 : 96}px">${html}</div></div>`;
    const blk = (o, h = 62) => `<div class="pb ${o.cls || ''}" ${attrs(o)} style="top:14px;height:${h}px;left:14px;right:14px">${`<span class="pb-t">${glyph(o)}<b>${o.t}</b>${o.end ? `<span class="end">${o.end}</span>` : ''}</span><span class="pb-m">${o.meta}</span>`}${o.grips ? '<i class="pb-grip top"></i><i class="pb-grip bot"></i>' : ''}</div>`;
    const b1 = { t: 'Autumn blend tasting notes', ch: 'LinkedIn', meta: '11:00 – 11:45 a.m. · LinkedIn' };
    const b2 = { t: 'Repaint the garden shed', k: 'target', meta: '1:00 – 3:00 p.m. · Target' };
    const states = [
      ['Rest', blk(b1), 'Spine and glyph carry the channel (Social) or date kind (Work).'],
      ['Rest · Work', blk(b2), 'Same anatomy; hue and glyph change, never the layout.'],
      ['Hover', blk({ ...b1, cls: 'is-hover', grips: true }), 'Lift shadow, stronger edge, both resize grips appear.'],
      ['Selected / focus', blk({ ...b2, cls: 'is-selected', grips: true }), 'Filled, 2px focus ring outside a surface gap.'],
      ['Origin while dragging', blk({ ...b1, cls: 'is-origin' }), 'Dashed outline, content at 35%: “it is still here until you drop”.'],
      ['Lifted ghost', blk({ ...b1, cls: 'is-ghost' }), 'Scale 1.02 and the drag shadow. Upright: its edges are times. Only cards tilt.'],
      ['Saving', blk({ ...b2, cls: 'is-saving' }), 'A sweep on the lower edge; the block is already in place.'],
      ['Unconfirmed', blk({ ...b1, cls: 'is-unknown', end: `<span class="tag tag--warn">${ic('alert', 'ic--xs')}Unconfirmed</span>` }), 'Hatched and dashed: locked until an explicit Check. Never resent.'],
      ['Conflict', blk({ ...b2, cls: 'is-conflict', end: '<span class="tag tag--danger">Changed elsewhere</span>' }), 'Stays at the service’s value; opens the resolver.'],
      ['Estimate', blk({ ...b2, t: 'Plan a stargazing night', cls: 'is-est', meta: '9:00 a.m. · 30 m est.' }, 42), 'A start with no end: 30-minute display estimate, dotted lower edge.'],
      ['Repeating', blk({ ...b1, end: ic('repeat', 'ic--xs') }), 'Repeat glyph; future occurrences read lighter (proposed capability).'],
      ['Context (other domain)', blk({ ...b2, cls: 'is-context', end: ic('lock', 'ic--xs') }), 'Outline only, dashed spine: shown for context, edited where it lives.'],
      ['Paused', blk({ ...b1, cls: 'is-paused', end: `<span class="tag tag--mute">Paused</span>` }), 'Service unreachable or item pending: no drag, reason in the tooltip.'],
    ].map(([a, b, c]) => st(a, b, c)).join('');
    const dens = `<div class="g-card" style="grid-column:span 2"><h4>Density by duration</h4><p>The block decides its own layout from its height, so 15-minute blocks stay readable at 56px per hour.</p><div class="g-stage" style="height:150px">
      <div class="pb pb--tiny" data-channel="X" style="top:12px;height:12px;left:14px;width:200px;right:auto"><span class="pb-t">${mark('X')}<b>15 m · title only</b></span></div>
      <div class="pb pb--row" data-channel="Facebook" style="top:34px;height:26px;left:14px;width:200px;right:auto"><span class="pb-t">${mark('Facebook')}<b>30 m · title + start</b></span><span class="pb-m">1:00</span></div>
      <div class="pb" data-kind="event" style="top:70px;height:40px;left:14px;width:200px;right:auto"><span class="pb-t">${ic('event', 'ic--sm')}<b>45 m · title + range</b></span><span class="pb-m">11:00 – 11:45 a.m. · Event</span></div>
      <div class="pb pb--wrap" data-kind="target" style="top:12px;height:110px;left:232px;width:230px;right:auto"><span class="pb-t">${ic('target', 'ic--sm')}<b>2 h · two-line title, range and the next step</b></span><span class="pb-m">1:00 – 3:00 p.m. · Target</span><span class="pb-x">Next: sand the door frame · 1 of 2 steps</span></div></div></div>`;
    const month = `<div class="g-card"><h4>Month chips</h4><p>One line: glyph, start, title, state tag.</p><div class="g-stage" style="display:grid;gap:4px">${chip({ t: 'Steeping times thread', tm: '9:30', ch: 'X' })}${chip({ t: 'Repaint the garden shed', tm: '1:00', k: 'target' })}${chip({ t: 'Return the seed-swap tray', k: 'deadline', tags: ['<span class="tag tag--danger">Overdue</span>'] })}${chip({ t: 'Weekend market teaser', tm: '12:00', ch: 'X', end: ic('repeat', 'ic--xs') })}<div class="mo-land">Landing slot while dragging</div></div></div>`;
    const agenda = `<div class="g-card g-card--w2"><h4>Agenda rows · Social</h4><p>The same row with channel marks.</p><div class="g-stage" style="display:grid;gap:4px">
      <div class="ag-row" data-channel="X" style="grid-template-columns:76px minmax(0,1fr) auto"><span class="tm">9:30 a.m.<small>30 m</small></span><span class="tt">${mark('X')}<b>Steeping times thread</b></span><span class="en">${ic('more', 'ic--sm')}</span></div>
      <div class="ag-row" data-channel="Facebook" style="grid-template-columns:76px minmax(0,1fr) auto"><span class="tm">1:00 p.m.<small>30 m</small></span><span class="tt">${mark('Facebook')}<b>Holiday hours</b></span><span class="en">${ic('more', 'ic--sm')}</span></div>
      <div class="ag-row" data-channel="LinkedIn" style="grid-template-columns:76px minmax(0,1fr) auto"><span class="tm">Date only</span><span class="tt">${mark('LinkedIn')}<b>Loose-leaf storage tips</b></span><span class="en"><span class="chip">Set time</span></span></div></div></div>`;
    const shelfc = `<div class="g-card g-card--w2"><h4>Shelf cards</h4><p>Length is chosen before the drop; it is a drop parameter, not stored until then.</p><div class="g-stage" style="display:grid;gap:6px;background:var(--hq-surface-sunken)">${card({ t: 'Neighborhood tea Q&amp;A', ch: 'Reddit' })}${card({ t: 'Finish the patchwork quilt', kind: 'project', why: 'want', chips: [wchip('want', 'Want'), wchip('', 'Now')], d: '1 h' })}${card({ t: 'Meet the roaster: 60 seconds', ch: 'TikTok', cls: 'is-selected', d: '45 m' })}</div></div>`;
    const kd = `<div class="g-card"><h4>Kanban card density</h4><p>Comfortable, Compact and Titles. One preference for the board.</p><div class="g-stage" style="display:grid;gap:7px;background:var(--hq-surface-sunken)">
      ${kcard({ t: 'Repaint the garden shed', kind: 'chore', why: 'need', chips: [wchip('need', 'Need'), wchip('', 'Now'), dchip('deadline', 'Dec 4')], foot: `<span>${ic('checklist', 'ic--xs')}1/2</span><b>Home</b>` })}
      ${kcard({ t: 'Repaint the garden shed', kind: 'chore', why: 'need', cls: 'compact', chips: [wchip('need', 'Need'), dchip('deadline', 'Dec 4'), `<span class="chip">${ic('checklist', 'ic--xs')}1/2</span>`] })}
      <div class="kb-card title" style="--why:var(--work-why-need)"><h4>${ic('chore', 'ic--sm')}<b>Repaint the garden shed</b></h4>${dchip('deadline', 'Dec 4')}</div></div></div>`;
    const drops = `<div class="g-card"><h4>Drop indicators</h4><p>A gap in lists you are reordering; a line where a gap would push content off screen (Titles density, narrow tabs).</p><div class="g-stage" style="display:grid;gap:8px;background:var(--hq-surface-sunken)">
      <div class="kb-card title"><h4>${ic('project', 'ic--sm')}<b>Finish the patchwork quilt</b></h4></div><div class="kb-gap" style="height:30px">position 2 of 3</div><div class="kb-card title"><h4>${ic('idea', 'ic--sm')}<b>Plan a stargazing night</b></h4></div><div class="kb-line"></div><div class="kb-card title"><h4>${ic('chore', 'ic--sm')}<b>Return the seed-swap tray</b></h4></div></div></div>`;
    const bar = `<div class="g-card" style="grid-column:span 2"><h4>PlanBar pieces</h4><p>One toolbar for both calendars: period step, title, save state, Undo with its ledger caret, one four-way view switch.</p><div class="g-stage"><div class="g-row" style="align-items:center">
      <div class="step"><button>${ic('chevL', 'ic--sm')}</button><button>Today</button><button>${ic('chevR', 'ic--sm')}</button></div>${seg(VIEWS, 'Week')}${undoBtn('Moved “Quilt binding”')}${undoBtn('')}${save()}${save('busy')}${save('unk')}</div></div></div>`;
    const toast = `<div class="g-card" style="grid-column:span 2"><h4>Toasts</h4><p>Success expires after 8 s with a countdown; unknown and error stay until dismissed.</p><div class="g-stage" style="display:grid;gap:8px;justify-items:start">
      <div class="toast"><span class="ti">${ic('check', 'ic--sm')}</span><b>Moved “Quilt binding” to Thu 3 Dec, 10:00 a.m.</b><small>Planning change only · no run started</small><span class="ta"><span class="btn btn--sm">Undo</span></span><span class="bar"></span></div>
      <div class="toast toast--unk"><span class="ti">${ic('alert', 'ic--sm')}</span><b>Save not confirmed</b><small>Nothing was resent</small><span class="ta"><span class="btn btn--sm">Check</span></span></div>
      <div class="toast toast--err"><span class="ti">${ic('x', 'ic--sm')}</span><b>Not moved: that time is skipped by a clock change</b><small>Choose another time</small><span class="ta"><span class="btn btn--sm btn--ghost">Dismiss</span></span></div></div></div>`;
    const rails = `<div class="g-card"><h4>Collapsed column rail</h4><p>At rest, and armed while a card is held over it: the bar fills for 600 ms, then the column springs open. Dropping on a rail without waiting also works.</p><div class="g-stage" style="display:flex;gap:10px;height:168px;background:var(--hq-surface-sunken)">
      <section class="kb-rail" style="--st:var(--work-st-done)"><span class="st"></span><span class="count">6</span><span class="name">Done</span></section>
      <section class="kb-rail is-armed" style="--st:var(--work-st-on_hold)"><span class="st"></span><span class="count">1</span><span class="name">On hold</span><span class="arm"></span></section></div></div>`;
    const notices = `<div class="g-card" style="grid-column:span 2"><h4>Persistent notices</h4><p>Above the grid while the state lasts. Unconfirmed is hatched like its block; a conflict is red; information is blue. None of them resend anything.</p><div class="g-stage" style="display:grid;gap:8px">
      <div class="notice notice--unk">${ic('alert', 'ic--sm')}<span><b>1 change is unconfirmed.</b> “Holiday hours” may or may not have moved. Its block is locked.</span><span class="end"><span class="btn btn--sm">Check now</span></span></div>
      <div class="notice notice--danger">${ic('alert', 'ic--sm')}<span><b>“Sing at the winter fair” was not moved.</b> It changed in the Planner first.</span><span class="end"><span class="btn btn--sm">Review</span></span></div>
      <div class="notice notice--info">${ic('shield', 'ic--sm')}<span>Planning changes only. Nothing here posts content or starts work.</span></div></div></div>`;
    const overlap = `<div class="g-card g-card--w2"><h4>Overlap layouts</h4><p>Two share the column. Three or more in a narrow column cascade by start time; the counter names the group. While a block is carried over occupied time the slot takes the free half, turns amber and says how much overlaps; overlap is never refused.</p><div class="g-stage" style="height:172px;position:relative">
      <div class="pb pb--narrow" data-channel="Instagram" style="top:16px;height:40px;left:12px;width:76px;right:auto"><span class="pb-t"><b>Cupping hour</b></span><span class="pb-m">10:00</span></div>
      <div class="pb pb--narrow" data-channel="TikTok" style="top:30px;height:40px;left:92px;width:76px;right:auto"><span class="pb-t"><b>Three-minute oolong</b></span><span class="pb-m">10:15</span></div>
      <div class="pb pb--cas" data-kind="start" style="top:16px;height:110px;left:184px;width:112px;right:auto"><span class="pb-t">${ic('start', 'ic--sm')}<b>Sketch beds</b></span></div>
      <div class="pb pb--cas" data-kind="event" style="top:44px;height:54px;left:199px;width:97px;right:auto;z-index:3"><span class="pb-t">${ic('event', 'ic--sm')}<b>Seed order call</b></span></div>
      <div class="pb pb--cas" data-kind="target" style="top:72px;height:66px;left:214px;width:82px;right:auto;z-index:4"><span class="pb-t">${ic('target', 'ic--sm')}<b>Buy primer</b></span></div>
      <span class="ovl" style="left:224px;top:0px">${ic('split', 'ic--xs')}3 overlap</span>
      <span class="g-lbl" style="left:12px;top:150px;width:156px">Two: side by side</span><span class="g-lbl" style="left:184px;top:150px;width:114px">3 or more: cascade</span>
      <div class="pb pb--narrow g-wide" data-channel="Instagram" style="top:16px;height:54px;left:330px;width:76px;right:auto"><span class="pb-t"><b>Cupping hour</b></span><span class="pb-m">10:00</span></div>
      <div class="tg-slot is-overlap g-wide" style="top:30px;height:40px;left:410px;width:76px;right:auto"><span>10:15</span></div>
      <span class="pill-time is-warn g-wide" style="left:330px;top:84px">${ic('split', 'ic--xs')}Overlaps 30 m · allowed</span>
      <span class="g-lbl g-wide" style="left:330px;top:150px;width:190px">While dragging: amber slot</span>
      </div></div>`;
    if (only === 'work') return `${kd}${drops}${rails}${shelfc}`;
    if (only === 'states') return `<div class="g-sheet">${states}${dens}${overlap}${month}${agenda}</div>`;
    return `<div class="g-sheet">${states}${dens}${overlap}${month}${agenda}${shelfc}${kd}${drops}${rails}${bar}${toast}${notices}</div>`;
  }

  function lab() {
    const L = (title, note, html) => `<div class="g-card"><h4>${title}</h4><p>${note}</p>${html}</div>`;
    const mover = `<div class="pb mover" data-channel="LinkedIn" style="top:54px;height:40px"><span class="pb-t">${mark('LinkedIn')}<b>Tasting notes</b></span><span class="pb-m">11:00 – 11:45</span></div>`;
    return `<div class="g-sheet">
      ${L('Lift → snap → settle', 'Ghost follows the pointer; the landing slot steps in 15-minute snaps; release settles with a short spring and a colour wash.', `<div class="lab lab-drag"><span class="hr" style="top:8px">11</span><span class="hr" style="top:48px">12</span><span class="hr" style="top:88px">1</span><span class="hr" style="top:128px">2</span><div class="gridlines"></div><div class="orig"></div><div class="slot"></div><div class="wash"></div>${mover}</div>`)}
      ${L('Refused drop', 'The block shakes once at the refused slot and flies home. Nothing is sent.', `<div class="lab lab-refuse"><span class="hr" style="top:8px">10</span><span class="hr" style="top:48px">11</span><span class="hr" style="top:88px">12</span><div class="gridlines"></div><div class="tg-slot is-refused" style="left:164px;right:auto;width:104px;top:94px;height:40px"><span>won’t save</span></div>${mover}</div>`)}
      ${L('View switch thumb', 'The filled thumb slides and resizes between views with the settle spring.', `<div class="lab" style="display:grid;place-items:center"><div class="lab-seg"><i></i><span style="width:64px">Month</span><span style="width:58px">Week</span><span style="width:50px">Day</span><span style="width:72px">Agenda</span></div></div>`)}
      ${L('Month → Week morph', 'The chosen week row grows into the week grid while the other rows fade. View Transitions API; a cross-fade when unsupported.', `<div class="lab lab-morph"><div class="rows"><i></i><i></i><i></i><i></i><i></i><i></i></div><div class="wk"></div><div class="cols"><i></i><i></i><i></i><i></i><i></i><i></i><i></i></div></div>`)}
      ${L('Date navigation', 'Content slides 28px in the direction of travel and the title rolls like an odometer.', `<div class="lab lab-nav"><div class="ttl"><span>Nov 30 – Dec 6</span><span>Dec 7 – 13</span></div><div class="a"><i></i><i></i><i></i><i></i><i></i><i></i><i></i></div><div class="b"><i></i><i></i><i></i><i></i><i></i><i></i><i></i></div></div>`)}
      ${L('Toast with countdown', 'Rises in, counts down eight seconds, leaves downward. The toolbar Undo outlives it.', `<div class="lab lab-toast"><div class="toast"><span class="ti">${ic('check', 'ic--sm')}</span><b>Moved to Thu 3 Dec</b><small>Planning change only</small><span class="ta"><span class="btn btn--sm">Undo</span></span><span class="bar"></span></div></div>`)}
      ${L('Kanban gap', 'The column opens a card-sized gap with the settle spring; the lifted card tilts and lands.', `<div class="lab lab-kb"><div class="c"><div class="k"></div><div class="g"></div><div class="k"></div></div><div class="c"><div class="k"></div><div class="k mv"></div><div class="k"></div></div></div>`)}
      ${L('Stagger on first appearance', 'Shelf and Agenda rows rise in 28ms apart the first time a list appears (first 8). Blocks already on a grid never stagger.', `<div class="lab lab-stag">${chip({ t: 'Steeping times thread', tm: '9:30', ch: 'X' })}${chip({ t: 'Call the fair organiser', tm: '11:00', k: 'event' })}${chip({ t: 'Holiday hours', tm: '1:00', ch: 'Facebook' })}${chip({ t: 'Repaint the garden shed', tm: '1:30', k: 'target' })}</div>`)}
    </div><p class="lab-note">All loops stop under <code>prefers-reduced-motion</code> and <code>data-hq-motion="reduce"</code>; state colours, the landing slot and the labels remain. Add <code>?motion=reduce</code> to this page to see it.</p>`;
  }

  /* ---- Mount ---- */
  if (SCREEN && SCREENS[SCREEN]) {
    document.body.classList.add('single');
    document.body.insertAdjacentHTML('afterbegin', SCREENS[SCREEN]());
    return;
  }
  // ?part=components|motion|missing|tokens shows one section of the gallery on its own.
  const PART = Q.get('part');
  if (PART) { let on = false; for (const el of [...document.querySelector('.g-page').children]) { if (el.matches('h2')) on = el.id === PART; el.style.display = on ? '' : 'none'; } }
  const host = document.querySelector('[data-screens]');
  const toc = document.querySelector('[data-toc]');
  if (host) {
    host.innerHTML = Object.keys(SCREENS).map((id) => `<section id="${id}"><h3 class="g-h3">${CAPTIONS[id].title}</h3><p class="g-cap">${CAPTIONS[id].caption}</p><div class="g-fit">${SCREENS[id]()}</div>
      <div class="g-links"><a href="?screen=${id}&theme=light">Open at 1440×900 · light</a><a href="?screen=${id}&theme=dark">dark</a><a href="renders/${id}-light.png">PNG light</a><a href="renders/${id}-dark.png">PNG dark</a></div></section>`).join('');
    if (toc) toc.innerHTML = Object.keys(SCREENS).map((id) => `<a href="#${id}">${CAPTIONS[id].title.split(' — ')[0]}</a>`).join('') + '<a href="#components">Components</a><a href="#motion">Motion</a><a href="#missing">Missing behaviours</a><a href="#tokens">Tokens</a>';
    const fit = () => { for (const el of document.querySelectorAll('.g-fit')) el.style.setProperty('--fit', String(el.clientWidth / 1440)); };
    fit(); window.addEventListener('resize', fit);
  }
  const sh = document.querySelector('[data-sheets]'); if (sh) sh.innerHTML = sheets();
  const lb = document.querySelector('[data-lab]'); if (lb) lb.innerHTML = lab();
  for (const a of document.querySelectorAll('[data-theme-link]')) { const u = new URL(location.href); u.searchParams.set('theme', a.dataset.themeLink); if (a.dataset.palette) u.searchParams.set('palette', a.dataset.palette); a.href = u.search; if (a.dataset.themeLink === THEME && (!a.dataset.palette || a.dataset.palette === PALETTE)) a.setAttribute('aria-current', 'true'); }
})();
