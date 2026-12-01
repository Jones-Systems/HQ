/* Round-2 D1 gallery. URL: ?screen=<id>&theme=light|dark&palette=graphite|slate|harbor|sage[&motion=reduce][&contrast=more].
   Markup uses classes only (no style attributes). Live contrast readouts are measured from computed styles. */
(function () {
  'use strict';
  const q = new URLSearchParams(location.search);
  const theme = q.get('theme') === 'dark' ? 'dark' : 'light';
  const PALS = { graphite: 'Warm Graphite', slate: 'Slate', harbor: 'Harbor', sage: 'Sage' };
  const palette = q.get('palette') === 'base' ? 'base' : (PALS[q.get('palette')] ? q.get('palette') : 'graphite');
  const screen = q.get('screen');
  const root = document.documentElement;
  root.dataset.theme = theme;
  if (theme === 'dark' && palette !== 'base') root.classList.add('hq-pal-' + palette);
  root.setAttribute('data-hq-token-scope', '');
  if (q.get('motion') === 'reduce') root.dataset.hqMotion = 'reduce';
  if (q.get('contrast') === 'more') root.dataset.hqContrast = 'more';
  if (q.get('density') === 'compact') root.dataset.hqDensity = 'compact';
  const themeLabel = theme === 'light' ? 'Light' : palette === 'base' ? 'Base dark' : PALS[palette] + ' (dark)';

  const ico = (id, cls = 'hq-ico') => `<svg class="${cls}" aria-hidden="true"><use href="#${id}"/></svg>`;
  const spin = '<span class="hq-spinner" aria-hidden="true"></span>';
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => [...el.querySelectorAll(s)];

  /* ---------------------------------------------------------------- builders */
  function btn(label, o = {}) {
    const cls = ['hq-btn'];
    if (o.v) cls.push('hq-btn--' + o.v);
    if (o.sm) cls.push('hq-btn--sm');
    if (o.st) cls.push('is-' + o.st);
    if (o.done) cls.push('is-done');
    const attrs = [];
    if (o.pressed !== undefined) attrs.push(`aria-pressed="${o.pressed}"`);
    if (o.disabled) attrs.push('disabled');
    if (o.busy) attrs.push('aria-busy="true" aria-disabled="true"');
    const lead = o.icon ? ico(o.icon, 'hq-ico hq-ico--sm') : '';
    let inner;
    if (o.busyLabel || o.doneLabel) {
      inner = `<span class="hq-btn-stack"><span class="hq-btn-idle">${lead}${label}</span><span class="hq-btn-busy">${spin}${o.busyLabel || label}</span>${o.doneLabel ? `<span class="hq-btn-done">${ico('i-check', 'hq-ico hq-ico--sm')}${o.doneLabel}</span>` : ''}</span>`;
    } else inner = lead + label;
    return `<button class="${cls.join(' ')}" ${attrs.join(' ')}>${inner}</button>`;
  }
  const iconBtn = (id, label, o = {}) => `<button class="hq-btn hq-icon-btn${o.sm ? ' hq-btn--sm' : ''}${o.edged ? ' hq-icon-btn--edged' : ''}${o.st ? ' is-' + o.st : ''}" aria-label="${label}">${ico(id)}</button>`;
  function field(o = {}) {
    const cls = ['hq-field'];
    if (o.sm) cls.push('hq-field--sm');
    if (o.st) cls.push('is-' + o.st);
    if (o.select) cls.push('hq-select-trigger');
    const inv = o.invalid ? ' aria-invalid="true"' : '';
    const lead = o.icon ? ico(o.icon) : '';
    const val = o.value ? `<span class="grow">${o.value}</span>` : `<span class="grow hq-ph">${o.ph || ''}</span>`;
    const tail = (o.unit ? `<span class="unit">${o.unit}</span>` : '') + (o.clear ? iconBtn('i-x', 'Clear', { sm: true }) : '') + (o.kbd ? `<span class="hq-kbd">${o.kbd}</span>` : '') + (o.select ? ico('i-chev-down', 'hq-ico chev') : '');
    return `<div class="${cls.join(' ')}"${inv}>${lead}${val}${tail}</div>`;
  }
  function tf(label, o = {}) {
    const help = o.error ? `<p class="hq-tf-error">${ico('i-alert-c', 'hq-ico hq-ico--sm')}${o.error}</p>` : o.help ? `<p class="hq-tf-help">${o.help}</p>` : '';
    return `<div class="hq-tf"><span class="hq-tf-label">${label}</span>${field(o)}${help}</div>`;
  }
  const check = (label, state = 'false', o = {}) => `<span class="hq-check-row${o.st ? ' is-' + o.st : ''}" role="checkbox" aria-checked="${state}"${o.disabled ? ' aria-disabled="true"' : ''}><span class="hq-check-box"><svg class="tick" viewBox="0 0 12 12"><path d="m2.5 6.2 2.3 2.3 4.7-4.9"/></svg><svg class="bar" viewBox="0 0 12 12"><path d="M3 6h6"/></svg></span>${label}</span>`;
  const radio = (label, on, o = {}) => `<span class="hq-radio-row${o.st ? ' is-' + o.st : ''}" role="radio" aria-checked="${on}"${o.disabled ? ' aria-disabled="true"' : ''}><span class="hq-check-box"><span class="dot"></span></span>${label}</span>`;
  const sw = (on, o = {}) => `<button class="hq-switch${o.st ? ' is-' + o.st : ''}" role="switch" aria-checked="${on}"${o.disabled ? ' aria-disabled="true"' : ''} aria-label="${o.label || 'Setting'}"></button>`;
  const swRow = (label, on, o = {}) => `<span class="hq-switch-row"${o.busy ? ' aria-busy="true"' : ''}><span class="lbl">${label}</span>${sw(on, o)}</span>`;
  function seg(items, sel, o = {}) {
    const cls = ['hq-seg', 'n' + items.length, 'i' + sel];
    if (o.key) cls.push('hq-seg--key');
    if (o.spec) cls.push('hq-seg--spec');
    if (o.sm) cls.push('hq-seg--sm');
    if (o.icons) cls.push('hq-seg--icons');
    if (o.cls) cls.push(o.cls);
    const segs = items.map((it, i) => {
      const [label, icon] = Array.isArray(it) ? it : [it];
      const st = (o.hover === i ? ' is-hover' : '') + (o.focus === i ? ' is-focus' : '');
      const dis = o.disabled === i ? ' aria-disabled="true"' : '';
      const content = o.icons ? ico(icon) : (icon ? ico(icon, 'hq-ico hq-ico--sm') : '') + label;
      return `<button class="hq-segment${st}" role="radio" aria-checked="${i === sel}"${dis}${o.icons ? ` aria-label="${label}"` : ''}>${content}</button>`;
    }).join('');
    return `<span class="${cls.join(' ')}" role="radiogroup"><span class="hq-seg-thumb"></span>${segs}</span>`;
  }
  const chip = (label, o = {}) => `<button class="hq-chip${o.st ? ' is-' + o.st : ''}${o.hue ? ' hue-' + o.hue : ''}${o.hue && o.soft ? ' hq-chip--hue' : ''}"${o.pressed !== undefined ? ` aria-pressed="${o.pressed}"` : ''}${o.disabled ? ' aria-disabled="true"' : ''}>${o.pressed ? ico('i-check', 'hq-ico hq-ico--sm') : ''}${o.hue ? '<span class="hq-dot"></span>' : ''}${o.icon ? ico(o.icon, 'hq-ico hq-ico--sm') : ''}${label}${o.x ? `<span class="x">${ico('i-x')}</span>` : ''}</button>`;
  const status = (tone, word, detail) => `<span class="hq-status hq-status--${tone}"><span class="hq-status-shape"></span>${word}${detail ? ` <span class="detail">${detail}</span>` : ''}</span>`;
  function menu(o = {}) {
    return `<div class="hq-menu${o.cls ? ' ' + o.cls : ''}" role="menu">
      <div class="hq-menu-label">Card</div>
      <div class="hq-menu-item" role="menuitem">${ico('i-pencil', 'hq-ico hq-ico--sm')}Rename<span class="kbd">F2</span></div>
      <div class="hq-menu-item is-active${o.focus ? ' is-focus' : ''}" role="menuitem">${ico('i-copy', 'hq-ico hq-ico--sm')}Duplicate<span class="kbd">Ctrl D</span></div>
      <div class="hq-menu-item" role="menuitem">${ico('i-arrow', 'hq-ico hq-ico--sm')}Move to…</div>
      <div class="hq-menu-sep"></div>
      <div class="hq-menu-label">Horizon</div>
      <div class="hq-menu-item" role="menuitemradio" aria-checked="true">${ico('i-check', 'hq-ico chk')}This week</div>
      <div class="hq-menu-item" role="menuitemradio" aria-checked="false">${ico('i-check', 'hq-ico chk')}Later</div>
      <div class="hq-menu-item" role="menuitem" aria-disabled="true">${ico('i-lock', 'hq-ico hq-ico--sm')}Archive (read-only board)</div>
      <div class="hq-menu-sep"></div>
      <div class="hq-menu-item hq-menu-item--danger" role="menuitem">${ico('i-trash', 'hq-ico hq-ico--sm')}Delete card<span class="kbd">Del</span></div>
    </div>`;
  }
  function listbox() {
    return `<div class="hq-listbox" role="listbox">
      <div class="hq-option" role="option">${ico('i-check', 'hq-ico chk')}Inbox</div>
      <div class="hq-option is-active" role="option" aria-selected="true">${ico('i-check', 'hq-ico chk')}Next</div>
      <div class="hq-option is-hover" role="option">${ico('i-check', 'hq-ico chk')}Waiting</div>
      <div class="hq-option" role="option">${ico('i-check', 'hq-ico chk')}Done</div></div>`;
  }
  const tooltip = (text, hint) => `<span class="hq-tooltip" role="tooltip">${text}${hint ? `<span class="hint">${hint}</span>` : ''}</span>`;
  function save(state) {
    return `<span class="hq-save" role="status" data-state="${state}">
      <span class="s-saving">${spin}Saving…</span>
      <span class="s-fresh">${ico('i-check', 'hq-ico hq-ico--sm')}Saved</span>
      <span class="s-saved">${ico('i-check', 'hq-ico hq-ico--sm')}Saved <span class="hq-num">14:02</span></span>
      <span class="s-unsaved"><span class="hq-status-shape"></span>Unsaved changes</span>
      <span class="s-failed">${ico('i-alert', 'hq-ico hq-ico--sm')}Not saved ${btn('Retry', { v: 'ghost', sm: true })}</span>
      <span class="s-offline">${ico('i-offline', 'hq-ico hq-ico--sm')}Offline: kept on this device</span>
      <span class="s-unknown"><span class="hq-status-shape"></span>Save state unknown ${btn('Check', { v: 'ghost', sm: true })}</span></span>`;
  }
  function toast(kind, msg, o = {}) {
    const glyph = { success: '<span class="hq-status hq-status--success"><span class="hq-status-shape"></span></span>', danger: '<span class="hq-status hq-status--danger"><span class="hq-status-shape"></span></span>', loading: spin, info: '<span class="hq-status hq-status--info"><span class="hq-status-shape"></span></span>' }[kind] || '';
    const g = kind === 'loading' ? spin : glyph.replace('hq-status ', 'hq-status tglyph ');
    return `<div class="hq-toast${o.cls ? ' ' + o.cls : ''}" role="${kind === 'danger' ? 'alert' : 'status'}">${g}<div class="msg">${msg}${o.small ? `<small>${o.small}</small>` : ''}</div>${o.count ? `<span class="count">×${o.count}</span>` : ''}${o.action ? btn(o.action, { v: 'ghost', sm: true }) : ''}${o.x ? iconBtn('i-x', 'Dismiss', { sm: true }) : ''}${o.drain ? `<span class="hq-toast-drain d${o.drain}"></span>` : ''}</div>`;
  }
  function stateView(kind) {
    const m = {
      empty: ['i-inbox', 'No items in Next', 'Items you move here show up in order.', btn('New item', { v: 'primary', icon: 'i-plus' })],
      loading: null,
      error: ['i-alert', 'Could not load the board', 'The board file could not be read. Nothing was changed.', btn('Retry', { icon: 'i-refresh' })],
      offline: ['i-offline', 'Offline', 'Atlas Weekend Market has not been opened on this device yet.', btn('Retry', { icon: 'i-refresh' })],
      unavailable: ['i-slash', 'Calendar unavailable', 'Calendar sources are turned off in Settings.', btn('Open Settings')],
      unknown: ['i-question', 'Result not confirmed', 'The export may or may not have finished.', btn('Check')],
    }[kind];
    if (!m) return `<div class="hq-state hq-state--loading" aria-busy="true"><span class="hq-skel hq-skel--line w-a"></span><span class="hq-skel hq-skel--line sm w-b"></span><span class="hq-skel hq-skel--line sm w-c"></span><span class="note">After 10 s: “Still loading” · ${btn('Cancel', { v: 'ghost', sm: true })}</span></div>`;
    return `<div class="hq-state hq-state--${kind}"><span class="hq-state-glyph">${ico(m[0])}</span><strong class="hq-state-title">${m[1]}</strong><p class="hq-state-desc">${m[2]}</p>${m[3]}</div>`;
  }
  const sheetHead = (title, tag) => `<div class="sh"><h2>${title}</h2><span class="tag">${tag}</span><span class="theme">${themeLabel}</span></div>`;
  const section = (id, title, tag, body, cls = '') => `<section class="gx-item ${cls}" data-screen="${id}" data-title="${title}">${title ? sheetHead(title, tag) : ''}${body}</section>`;
  const pane = (eb, body, cls = '') => `<div class="pane ${cls}"><span class="eb">${eb}</span>${body}</div>`;
  const mx = (cols, rows, cls = '') => `<div class="mx c${cols.length} ${cls}"><span></span>${cols.map((c) => `<span class="ch">${c}</span>`).join('')}${rows.map(([h, cells]) => `<span class="rh">${h}</span>${cells.map((c) => `<span class="cell">${c}</span>`).join('')}`).join('')}</div>`;
  const readout = (id) => `<p class="note readout" data-readout="${id}"></p>`;

  /* ---------------------------------------------------------------- shell pieces */
  const rail = (on) => `<nav class="rail">${[['design', 'Design', 'i-design'], ['social', 'Social', 'i-social'], ['work', 'Work', 'i-work'], ['wiki', 'Wiki', 'i-wiki']].map(([k, l, i]) => `<a class="${k === on ? 'on' : ''}">${ico(i)}${l}</a>`).join('')}<span class="sp"></span><a class="${on === 'settings' ? 'on' : ''}">${ico('i-gear')}</a></nav>`;
  const appearance = (key, cls = '') => seg([['Light', 'i-sun'], ['Dark', 'i-moon'], ['System', 'i-monitor']], theme === 'light' ? 0 : 1, { icons: true, sm: true, key, cls });
  const titlebar = (crumbs, o = {}) => `<header class="tb"><span class="brand">HQ</span><nav class="crumbs">${crumbs.map((c, i) => (i ? ico('i-chev-right', 'hq-ico hq-ico--sm') : '') + (i === crumbs.length - 1 ? `<strong>${c}</strong>` : c)).join('')}</nav><span class="sp"></span>${o.narrow ? iconBtn('i-search', 'Search', { sm: true }) : field({ sm: true, icon: 'i-search', ph: 'Search HQ', kbd: 'Ctrl K' }).replace('hq-field ', 'hq-field search ')}${appearance(o.key)}</header>`;
  const secnavWork = `<nav class="secnav"><span class="eb">Atlas Weekend Market</span><a class="on">${ico('i-work', 'hq-ico hq-ico--sm')}Board<span class="c">10</span></a><a>${ico('i-list', 'hq-ico hq-ico--sm')}List<span class="c">10</span></a><a>${ico('i-cal', 'hq-ico hq-ico--sm')}Calendar</a><a>${ico('i-timeline', 'hq-ico hq-ico--sm')}Timeline</a><span class="eb">Projects</span><a>${ico('i-folder', 'hq-ico hq-ico--sm')}Larkspur Tea Co.<span class="c">6</span></a><a>${ico('i-folder', 'hq-ico hq-ico--sm')}Home</a></nav>`;
  const card = (title, lbl, hue, due, o = {}) => `<div class="hq-card wc"${o.sel ? ' aria-selected="true"' : ''}><b>${title}</b><div class="meta"><span class="lbl hue-${hue}"><span class="hq-dot"></span>${lbl}</span>${due ? `<span class="due">${ico('i-cal', 'hq-ico hq-ico--sm')} <span class="hq-num">${due}</span></span>` : ''}${o.status || ''}</div></div>`;
  function workToolbar(o = {}) {
    return `<div class="toolbar">${seg([['Board', 'i-work'], ['List', 'i-list'], ['Calendar', 'i-cal'], ['Timeline', 'i-timeline']], 0, { key: o.key, cls: 'view-switch' })}<span class="sep"></span>${chip('This week', { pressed: true })}${o.more ? '' : chip('Market prep', { hue: 'teal' }) + chip('Errands', { hue: 'amber' })}<span class="sep"></span>${btn('Filter', { icon: 'i-flag' })}${o.more ? iconBtn('i-more', 'More actions') : btn('Group', { icon: 'i-columns' }) + btn('Sort', { icon: 'i-down' })}<span class="sp"></span>${o.more ? '' : btn('Duplicate board', { icon: 'i-copy' })}${btn('New item', { v: 'primary', icon: 'i-plus' })}</div>`;
  }

  /* ---------------------------------------------------------------- screens */
  const S = [];

  /* 1. Colour tokens */
  const roles = {
    'Surfaces (D4 canvas)': [['canvas', 'chg'], ['nav'], ['surface'], ['surface-raised'], ['surface-overlay'], ['surface-sunken'], ['field', 'new'], ['scrim', 'chg']],
    'Lines and selection': [['border'], ['border-strong'], ['border-subtle', 'new'], ['border-control', 'chg'], ['surface-selected'], ['selected-hover', 'new'], ['focus'], ['ring-float', 'new']],
    'Key and tooltip (D1)': [['key', 'new'], ['key-hover', 'new'], ['key-pressed', 'new'], ['key-edge', 'new'], ['key-edge-hover', 'new'], ['tooltip-bg', 'new'], ['tooltip-fg', 'new'], ['tooltip-muted', 'new']],
    'Text and accent': [['text'], ['text-muted'], ['text-subtle'], ['text-disabled'], ['accent'], ['accent-text'], ['accent-soft'], ['accent-soft-hover', 'new'], ['accent-on-soft', 'new'], ['on-accent'], ['shadow-ink', 'new'], ['rim', 'new']],
    'Status: base, soft, on-soft, edge': ['success', 'warning', 'danger', 'info'].flatMap((s) => [[s], [s + '-soft'], [s + '-on-soft', 'new'], [s + '-edge', 'new']]),
  };
  const hues = ['coral', 'amber', 'lime', 'green', 'teal', 'cyan', 'blue', 'violet', 'pink', 'grey'];
  S.push(section('tokens-color', 'Colour roles', 'build spec §1 · values measured live', `
    <div class="stack-lg">${Object.entries(roles).map(([g, list]) => pane(g, `<div class="sw-grid">${list.map(([r, f]) => `<div class="sw ${f || ''}"><i class="tk-${r}"></i><b>--hq-${r}</b><span data-val="--hq-${r}"></span></div>`).join('')}</div>`)).join('')}
    ${pane('Domain hues (D6): the hue colours an 8px dot; the label stays in --hq-text on the 18% (light 12%) tint', `<div class="hue-row">${hues.map((h) => `<div class="hue-cell hue-${h}"><span class="lab"><span class="hq-dot"></span>${h}</span><code data-val="--hq-hue-${h}"></code><code data-hue="${h}"></code></div>`).join('')}</div>`)}</div>`));

  /* 2. Scale tokens */
  const typeRows = [['title-lg', 'Draft the spring market stall list', 'new [D3]'], ['display', 'Display 24/30'], ['title', 'Dialog and panel title 17/24'], ['heading', 'Heading 14/20'], ['body-strong', 'Card title in a dense list', 'new'], ['body', 'Body text for descriptions and fields'], ['label', 'Button and field label'], ['small', 'Help text and toasts'], ['meta', 'Meta 11/16 · 14:02'], ['mono', '#ECEFF4 · item-0142', 'new'], ['rail', 'Rail label 11/12', 'changed'], ['eyebrow', 'Eyebrow 11/14', 'changed']];
  S.push(section('tokens-scale', 'Type, shape, space, motion and delay tokens', 'build spec §3, §5', `<div class="cols c-wide">
    ${pane('Type ladder (font stack unchanged, D8 out of scope)', `<div class="scale">${typeRows.map(([t, s, f]) => `<div><code>type-${t}${f ? ' · ' + f : ''}</code><span class="t-${t}">${s}</span><span class="v" data-font="--hq-type-${t}"></span></div>`).join('')}</div>`)}
    <div class="stack-lg">
      ${pane('Radius ladder · concentric rule inner = max(xs, outer − inset)', `<div class="rad-grid">${[['hair', 'hairline 2'], ['xs', 'xs 4'], ['sm', 'sm 6 · item/chip/thumb'], ['md', 'md 8'], ['ctl', 'control 8'], ['lg', 'lg 10 · popover/card/panel'], ['sheet', 'sheet 12'], ['dialog', 'dialog 14'], ['pill', 'pill']].map(([c, l]) => `<div class="stack"><span class="rad r-${c}"></span><span class="t-mono">${l}</span></div>`).join('')}</div>`)}
      ${pane('Layout and sizes (new)', `<div class="scale">${[['pad-control-x', 12], ['pad-card', 12], ['pad-panel', 16], ['gap-section', 24], ['gutter-page', 32]].map(([n, v]) => `<div><code>--hq-${n}</code><span class="bar w${v}"></span><span class="v">${v}px · compact ${({ 'pad-card': 10, 'pad-panel': 12, 'gap-section': 16 })[n] || v}px</span></div>`).join('')}
        <div><code>size-row / row-menu</code><span class="t-small">32 / 28 (compact 28 / 24)</span><span class="v">control md 30 → 26</span></div>
        <div><code>check · switch · dot · chip</code><span class="t-small">16 · 30×18 (thumb 12) · 8 · 24</span><span class="v">hit-min 24</span></div>
        <div><code>sheet · dialog · toast</code><span class="t-small">380 · 440 (wide 560) · 360</span><span class="v">tooltip-max 240</span></div></div>`)}
      ${pane('Motion and delay', `<div class="scale">
        <div><code>spring-snappy 220ms</code><svg class="curve" viewBox="0 0 120 44" data-curve="--hq-ease-spring-snappy"></svg><span class="v">ζ 1.0 · 0% overshoot</span></div>
        <div><code>spring-gentle 320ms</code><svg class="curve" viewBox="0 0 120 44" data-curve="--hq-ease-spring-gentle"></svg><span class="v">ζ 0.8 · 1.5% peak</span></div>
        <div><code>ease-emphasized</code><span class="t-mono">cubic-bezier(0.3, 0, 0, 1)</span><span class="v">layout moves</span></div>
        <div><code>durations</code><span class="t-mono">60 · 90 · 160 · 240 · 360 (unchanged)</span><span class="v">fade-floor 0 → 90 reduced</span></div>
        <div><code>delays (never reduced)</code><span class="t-mono">tooltip 500 · skip 300 · skeleton 200 · busy 300 · hold 600 · settle 2400 · long-load 10000</span><span class="v"></span></div></div>`)}
    </div></div>`));

  /* 3. Elevation ladder */
  const elevRow = (bg, label) => `<div class="lane on-${bg}"><div class="lh on-${bg}">${label}<code>--hq-${bg === 'raised' ? 'surface-raised' : bg}</code></div>${[0, 1, 2, 3, 4].map((n) => `<div class="slot on-${bg}"><div class="e${n}"><b>e${n}</b><span>${['canvas, rows, chips', 'cards, key buttons', 'menus, popovers, tooltips', 'dialogs, sheets, toasts', 'dragged item'][n]}</span></div></div>`).join('')}</div>`;
  S.push(section('elevation', 'Elevation ladder e0–e4', 'build spec §2 · floats keep the raised fill in dark (D7); separation is ring 18%, rim and ink shadow', `<div class="elev">${elevRow('canvas', 'On canvas')}${elevRow('surface', 'On surface')}${elevRow('raised', 'On raised')}</div>${readout('elev')}`));

  /* 4. Buttons */
  const cols7 = ['Rest', 'Hover', 'Pressed', 'Focus', 'Disabled', 'Busy (after 300 ms)', 'Done'];
  const bRow = (name, label, v, icon, busyLabel, doneLabel) => [name, [btn(label, { v, icon }), btn(label, { v, icon, st: 'hover' }), btn(label, { v, icon, st: 'press' }), btn(label, { v, icon, st: 'focus' }), btn(label, { v, icon, disabled: true }), `<span class="stack"><span class="row">${btn(label, { v, icon, busyLabel, doneLabel })}</span><span class="row">${btn(label, { v, icon, busyLabel, doneLabel, busy: true })}</span></span>`, doneLabel ? btn(label, { v, icon, busyLabel, doneLabel, done: true }) : '<span class="note">never for destructive</span>']];
  S.push(section('buttons', 'Button', 'variants × states · busy keeps width (grid stack) · secondary is the D1 key', `
    ${mx(cols7, [bRow('Primary', 'Create item', 'primary', 'i-plus', 'Creating…', 'Created'), bRow('Secondary (key)', 'Duplicate', '', 'i-copy', 'Duplicating…', 'Duplicated'), bRow('Ghost', 'Export', 'ghost', 'i-upload', 'Exporting…', 'Exported'), bRow('Danger', 'Delete project', 'danger', '', 'Deleting…'), bRow('Danger-ghost', 'Remove label', 'danger-ghost', 'i-trash', 'Removing…')], 'wide-rh')}
    <div class="cols c3 gap-top">
      ${pane('Small (24px) and toggle (aria-pressed: filled selection, weight 600)', `<div class="row">${btn('Filter', { sm: true })}${btn('Filter', { sm: true, st: 'hover' })}${btn('Filter', { sm: true, v: 'primary' })}</div><div class="row gap-top-s">${btn('Bold', { pressed: false })}${btn('Wrap lines', { pressed: true })}${btn('Wrap lines', { pressed: true, st: 'hover' })}${btn('Wrap lines', { pressed: true, st: 'focus' })}</div>`)}
      ${pane('IconButton (ghost; edged uses border-control 3:1, never key-edge)', `<div class="row">${iconBtn('i-more', 'More')}${iconBtn('i-more', 'More', { st: 'hover' })}${iconBtn('i-more', 'More', { st: 'focus' })}${iconBtn('i-side-r', 'Toggle inspector', { edged: true })}${iconBtn('i-x', 'Close', { sm: true })}${iconBtn('i-x', 'Close', { sm: true, edged: true })}</div>`)}
      ${pane('Measured (this theme)', readout('buttons'))}
    </div>`));

  /* 5. TextField and Select */
  S.push(section('fields', 'TextField and Select', 'field fill, 3:1 edge kept, focus ring at offset 1 outside the edge', `
    <div class="cols c4">
      ${tf('Project name', { value: 'Atlas Weekend Market', help: 'Rest' })}
      ${tf('Project name', { ph: 'Name this project', help: 'Placeholder in text-subtle' })}
      ${tf('Project name', { value: 'Atlas Weekend Market', st: 'hover', help: 'Hover: border-control-hover' })}
      ${tf('Project name', { value: 'Atlas Weekend Market', st: 'focus', help: 'Focus: ring at offset 1, edge stays' })}
      ${tf('Stall width', { value: '0', unit: 'm', invalid: true, error: 'Enter a width above 0 m' })}
      ${tf('Project folder', { value: 'Local projects', st: 'disabled', help: 'Disabled: explained beside, never in a tooltip' })}
      ${tf('Item ID', { value: '<span class="t-mono">item-0142</span>', st: 'readonly', help: 'Read-only: sunken fill, no edge, not dashed' })}
      ${tf('Search', { icon: 'i-search', value: 'stall', clear: true, help: 'Leading icon, trailing clear (sm IconButton)' })}
    </div>
    <div class="cols c4 gap-top">
      ${tf('Status', { select: true, value: 'Next', help: 'Select trigger · rest' })}
      ${tf('Status', { select: true, ph: 'Choose a status', st: 'hover', help: 'Placeholder · hover' })}
      <div class="stack">${tf('Status', { select: true, value: 'Next', st: 'focus' })}${listbox()}<span class="note">Open: listbox on float-bg, e2, radius 10, inset 4; active row filled, chosen row checked in accent-text</span></div>
      <div class="stack">${tf('Status', { select: true, value: 'Done', st: 'disabled', help: 'Disabled' })}${tf('Width', { sm: true, value: '240', unit: 'px', help: 'Small field (24px), units in font-numeric' })}${pane('Measured (this theme)', readout('fields'))}</div>
    </div>`));

  /* 6. Checkbox, Radio, Switch, SegmentedControl */
  S.push(section('choices', 'Checkbox, RadioGroup, Switch and SegmentedControl', 'boundaries 3:1 · label is part of the hit area · selected = filled plane (D5 default)', `
    <div class="cols c3">
      ${pane('Checkbox', mx(['Rest', 'Hover', 'Focus', 'Disabled'], [['Off', [check('Weekends'), check('Weekends', 'false', { st: 'hover' }), check('Weekends', 'false', { st: 'focus' }), check('Weekends', 'false', { disabled: true })]], ['On', [check('Weekends', 'true'), check('Weekends', 'true', { st: 'hover' }), check('Weekends', 'true', { st: 'focus' }), check('Weekends', 'true', { disabled: true })]], ['Mixed', [check('Labels', 'mixed'), check('Labels', 'mixed', { st: 'hover' }), check('Labels', 'mixed', { st: 'focus' }), check('Labels', 'mixed', { disabled: true })]]], 'cmx'))}
      ${pane('RadioGroup (roving tabindex; arrows move selection)', `<div class="cols c2"><div class="hq-radio-group" role="radiogroup"><span class="label">Week starts on</span>${radio('Monday', true)}${radio('Sunday', false, { st: 'hover' })}${radio('Saturday', false)}</div><div class="hq-radio-group" role="radiogroup"><span class="label">Focus and disabled</span>${radio('Monday', true, { st: 'focus' })}${radio('Sunday', false, { st: 'focus' })}${radio('Locked by sync', false, { disabled: true })}${radio('Locked on', true, { disabled: true })}</div></div>`)}
      ${pane('Switch (thumb on spring-snappy; acts at once)', `<div class="stack">${mx(['Off', 'On'], [['Rest', [sw(false), sw(true)]], ['Hover', [sw(false, { st: 'hover' }), sw(true, { st: 'hover' })]], ['Pressed', [sw(false, { st: 'press' }), sw(true, { st: 'press' })]], ['Focus', [sw(false, { st: 'focus' }), sw(true, { st: 'focus' })]], ['Disabled', [sw(false, { disabled: true }), sw(true, { disabled: true })]]], 'smx')}${swRow('Turning on…', true, { busy: true })}<span class="note">Async: the label carries the pending state, never a spinner in the thumb</span></div>`)}
    </div>
    ${pane('SegmentedControl (radio group) · thumb glides on spring-snappy · DEV-1 track = surface-sunken', `<div class="cols c4">
      <div class="stack"><span class="note">Rest</span>${seg(['Board', 'List', 'Calendar'], 0)}</div>
      <div class="stack"><span class="note">Hover on unselected: text only (N3)</span>${seg(['Board', 'List', 'Calendar'], 0, { hover: 1 })}</div>
      <div class="stack"><span class="note">Focus (ring inset −2px, N4)</span>${seg(['Board', 'List', 'Calendar'], 1, { focus: 1 })}</div>
      <div class="stack"><span class="note">Disabled segment</span>${seg(['Board', 'List', 'Calendar'], 2, { disabled: 1 })}</div>
      <div class="stack"><span class="note">Icons only (aria-label + tooltip)</span>${seg([['Board', 'i-work'], ['List', 'i-list'], ['Calendar', 'i-cal'], ['Timeline', 'i-timeline']], 1, { icons: true })}</div>
      <div class="stack"><span class="note">Small (24px)</span>${seg(['Day', 'Week', 'Month'], 1, { sm: true })}</div>
      <div class="stack"><span class="note">Spec track {control} (rejected, DEV-1)</span>${seg(['Board', 'List', 'Calendar'], 0, { spec: true })}</div>
      <div class="stack"><span class="note">Quiet pill tabs (in-panel; no track, no underline)</span><span class="hq-tabs" role="tablist"><button class="hq-tab" role="tab" aria-selected="true">Details</button><button class="hq-tab" role="tab" aria-selected="false">Notes</button><button class="hq-tab" role="tab" aria-selected="false">History</button></span></div>
    </div>${readout('choices')}`, 'gap-top')}`));

  /* 7. Chip and StatusChip */
  S.push(section('chips', 'Chip and StatusChip', 'chips use the key; hue = dot, label in text (D6); every status tone has its own shape', `
    <div class="cols c2">
      ${pane('Chip', mx(['Rest', 'Hover', 'Focus', 'Disabled'], [['Filter', [chip('This week', { pressed: false }), chip('This week', { pressed: false, st: 'hover' }), chip('This week', { pressed: false, st: 'focus' }), chip('This week', { pressed: false, disabled: true })]], ['Filter on', [chip('This week', { pressed: true }), chip('This week', { pressed: true, st: 'hover' }), chip('This week', { pressed: true, st: 'focus' }), chip('This week', { pressed: true, disabled: true })]], ['Input', [chip('stall', { x: true }), chip('stall', { x: true, st: 'hover' }), chip('stall', { x: true, st: 'focus' }), chip('stall', { x: true, disabled: true })]], ['Coarse date', [chip('Q2 2027', { icon: 'i-target' }), chip('Week of 14 Dec', { icon: 'i-target' }), '', '']]]))}
      ${pane('Hue chips (D6) · plain key and soft tint', `<div class="stack"><div class="row">${hues.slice(0, 5).map((h) => chip(h[0].toUpperCase() + h.slice(1), { hue: h })).join('')}</div><div class="row">${hues.slice(5).map((h) => chip(h[0].toUpperCase() + h.slice(1), { hue: h })).join('')}</div><div class="row">${hues.slice(0, 5).map((h) => chip(h[0].toUpperCase() + h.slice(1), { hue: h, soft: true })).join('')}</div><div class="row">${hues.slice(5).map((h) => chip(h[0].toUpperCase() + h.slice(1), { hue: h, soft: true })).join('')}</div><div class="row"><span class="note">Keycap</span><span class="hq-kbd">Ctrl K</span><span class="hq-kbd">Shift ?</span></div></div>`)}
    </div>
    ${pane('StatusChip · nine tones (seven today plus running and queued) · on-soft text, edge roles', `<div class="row">${status('success', 'Published')}${status('warning', 'Needs review')}${status('danger', 'Failed', '2 errors')}${status('info', 'Scheduled', 'Fri 09:00')}${status('neutral', 'Draft')}${status('unknown', 'Not confirmed')}${status('unavailable', 'Unavailable')}${status('running', 'Running', '3 of 8')}${status('queued', 'Queued', '2nd')}</div>${readout('chips')}`, 'gap-top')}`));

  /* 8. Overlays */
  S.push(section('overlays', 'Tooltip, Popover, Menu, Dialog and Sheet', 'floats on float-bg (= raised in palettes, D7) with e2/e3 · undoable actions skip the dialog', `
    <div class="cols ovl">
      <div class="stack-lg">
        ${pane('Tooltip (500 ms; inverse in light, lifted in dark; hint in mono, no keycap box)', `<div class="row">${tooltip('Search HQ', 'Ctrl K')}${tooltip('Toggle inspector', 'Ctrl \\')}${tooltip('Due in 3 days')}</div>`)}
        ${pane('Popover (non-modal; focus moves in when it holds controls)', `<div class="hq-popover"><div class="stack">${tf('Due date', { value: '<span class="hq-num">18 Dec 2026</span>', icon: 'i-cal' })}<div class="row end">${btn('Clear', { v: 'ghost' })}${btn('Set date', { v: 'primary' })}</div></div></div>`)}
        ${pane('Menu (portalled; rows 28px, radius 6; active row filled, focus ring inset)', menu({ focus: true }))}
      </div>
      <div class="frame-app ovl-frame">${rail('work')}<div class="fill hq-scrim"></div><div class="fill center"><div class="hq-dialog" role="alertdialog" aria-labelledby="dlg-t"><h3 id="dlg-t">Delete “Atlas Weekend Market”?</h3><p>This removes the project, its 10 items and their history from this device. This cannot be undone.</p><div class="hq-dialog-actions">${btn('Cancel', { st: 'focus' })}${btn('Delete project', { v: 'danger' })}</div></div></div><span class="abs cap-l note">Dialog: alertdialog, e3, radius 14, 440 wide · initial focus on Cancel (least destructive)</span></div>
      <div class="frame-app ovl-frame">${rail('work')}<div class="side-sheet"><aside class="hq-sheet full" aria-label="Item"><div class="hq-sheet-head"><h3>Draft the spring market stall list</h3>${save('saved')}${iconBtn('i-x', 'Close')}</div><div class="hq-sheet-body">${tf('Title', { value: 'Draft the spring market stall list' })}${tf('Status', { select: true, value: 'Next' })}<div class="stack"><span class="hq-tf-label">Labels</span><div class="row">${chip('Market prep', { hue: 'teal', x: true })}${chip('Errands', { hue: 'amber', x: true })}</div></div>${btn('Remove from board', { v: 'danger-ghost', icon: 'i-trash' })}</div></aside></div><span class="abs cap-l note">Sheet ≥ 960px: non-modal, no scrim, e3, leading radius 12 · drawn <span data-w=".ovl-frame .hq-sheet"></span> px wide in this frame (380 in the app)</span></div>
    </div>${readout('overlays')}`));

  /* 9. Feedback */
  S.push(section('feedback', 'Toast, StateView, Skeleton and SaveIndicator', 'toasts bottom-end; a column shows at most 3 + “+N earlier” · non-expiring ones have ×', `
    <div class="cols fb">
      ${pane('Two separate moments: column A is 3 toasts + “+2 earlier”; column B is 2 toasts · 360 wide, e3', `<div class="hq-toasts">${toast('success', 'Card moved to Done', { action: 'Undo', drain: 6 })}${toast('info', 'Board synced', { count: 2, drain: 3 })}${toast('danger', 'Could not save the draft', { small: 'The file is read-only. Your text is kept here.', action: 'Retry', x: true })}<span class="hq-toast-earlier">+2 earlier</span></div><div class="hq-toasts gap-top">${toast('loading', 'Exporting 3 boards…', { x: true })}${toast('success', 'Deleted “Errands” label', { action: 'Undo delete', drain: 8, small: 'Skipped dialog: the delete can be undone' })}</div>`)}
      <div class="stack-lg">
        <div class="cols c3 sv">${['empty', 'error', 'offline', 'unavailable', 'unknown', 'loading'].map((k) => `<div class="pane sv-pane"><span class="eb">${k}</span>${stateView(k)}</div>`).join('')}</div>
        <div class="cols c2">
          ${pane('Offline with content loaded before: keep it, notice above', `<div class="hq-notice">${ico('i-offline', 'hq-ico hq-ico--sm')}<span class="grow">Offline. Showing what was saved at <span class="hq-num">14:02</span></span>${btn('Retry', { v: 'ghost', sm: true })}</div><div class="cols c2 gap-top-s">${card('Book the stall permit', 'Market prep', 'teal', '12 Dec')}${card('Order tea samples', 'Larkspur', 'green', '')}</div>`)}
          ${pane('Skeleton (after 200 ms; sheen off under reduced motion) · empty ghosts are solid', `<div class="stack"><span class="hq-skel hq-skel--line w-a"></span><span class="hq-skel hq-skel--line sm w-b"></span><div class="cols c3"><span class="hq-skel hq-skel--block h-56"></span><span class="hq-skel hq-skel--block h-56"></span><span class="hq-skel hq-skel--ctl"></span></div></div>`)}
        </div>
        ${pane('SaveIndicator · seven states in one fixed slot (every word in one grid cell)', `<div class="save-grid">${[['saving', 'Saving (after 300 ms, held 600 ms)'], ['saved-fresh', 'Saved (text colour)'], ['saved', 'Saved, after 2400 ms (subtle)'], ['unsaved', 'Unsaved'], ['failed', 'Failed'], ['offline', 'Offline'], ['unknown', 'Unknown']].map(([s, l]) => `<div class="stack"><span class="note">${l}</span><span class="slot-box">${save(s)}</span></div>`).join('')}</div>`)}
      </div>
    </div>`));

  /* 10. Work screen (composed) */
  const workScreen = (o = {}) => `<div class="app${o.narrow ? ' narrow' : ''}">${titlebar(['Work', 'Atlas Weekend Market', 'Board'], { narrow: o.narrow })}${rail('work')}${secnavWork}<main class="main"><div class="ph"><h1>Board</h1>${status('info', '10 items')}<span class="sp"></span></div>${workToolbar({ more: true })}<div class="board">
      <div class="col"><header>Inbox <span class="n">3</span></header>${card('Order tea samples for the tasting table', 'Larkspur', 'green', '')}${card('Ask about a corner stall', 'Market prep', 'teal', '9 Dec')}${card('Renew the library card', 'Errands', 'amber', '10 Dec')}</div>
      <div class="col"><header>Next <span class="n">3</span></header>${card('Draft the spring market stall list', 'Market prep', 'teal', '12 Dec', { sel: true })}${card('Book the stall permit', 'Market prep', 'teal', '14 Dec', { status: status('running', 'Syncing') })}${card('Swim at the lido', 'Home', 'cyan', '')}</div>
      <div class="col"><header>Waiting <span class="n">2</span></header>${card('Hear back about the awning', 'Market prep', 'teal', '', { status: status('queued', 'Queued') })}${card('Price list from the printer', 'Larkspur', 'green', '16 Dec')}</div>
      <div class="col"><header>Done <span class="n">2</span></header>${card('Sketch which stalls fit the square', 'Market prep', 'teal', '')}${card('Pick up the folding tables', 'Errands', 'amber', '')}</div>
    </div>
    <div class="side-sheet"><aside class="hq-sheet full" aria-label="Item"><div class="hq-sheet-head"><h3>Draft the spring market stall list</h3>${save('saving')}${iconBtn('i-x', 'Close')}</div><div class="hq-sheet-body">${tf('Title', { value: 'Draft the spring market stall list' })}<div class="cols c2">${tf('Status', { select: true, value: 'Next' })}${tf('Due', { value: '<span class="hq-num">12 Dec 2026</span>', icon: 'i-cal' })}</div><div class="stack"><span class="hq-tf-label">Labels</span><div class="row">${chip('Market prep', { hue: 'teal', x: true })}${chip('Add label', { icon: 'i-plus' })}</div></div>${swRow('Show on calendar', true)}<div class="stack"><span class="hq-tf-label">Checklist</span>${check('Count stall slots', 'true')}${check('Ask Atlas about power', 'false')}</div><div class="row">${btn('Remove from board', { v: 'danger-ghost', icon: 'i-trash' })}</div></div></aside></div>
    <div class="toast-dock work-toast">${toast('success', 'Moved “Renew the library card” to Inbox', { action: 'Undo', drain: 7 })}</div></main></div>`;
  S.push(section('work', '', '', workScreen(), 'bleed'));

  /* 11. Motion */
  const strip = (rows, frames, cls = '') => `<div class="strip fr${frames.length} ${cls}"><span></span>${frames.map((f) => `<span class="ch">${f * 16}ms</span>`).join('')}${rows.map(([h, sub, body]) => `<span class="rh">${h}<small>${sub}</small></span>${frames.map((f) => `<div class="frame f${f}">${body}</div>`).join('')}`).join('')}</div>`;
  const F = (n, step = 1) => Array.from({ length: n }, (_, i) => i * step);
  const menuFrame = `<span class="anchor">${btn('Card', { sm: true })}</span><div class="anim hq-menu m-menu-open"><div class="hq-menu-item">Rename</div><div class="hq-menu-item is-active">Duplicate</div><div class="hq-menu-item">Move to…</div></div>`;
  const dialogCloseFrame = `<div class="anim mini-scrim m-scrim-out"></div><div class="anim mini-dialog m-dialog-close"><b>Discard draft?</b><div class="row">${btn('Cancel')}${btn('Discard', { v: 'danger' })}</div></div>`;
  const toastFrame = `<div class="anim mini-toast m-toast-in">Card moved to Done</div>`;
  const saveFrame = `<div class="mini-save"><span class="wrap"><span class="anim m-word-out">${spin}Saving…</span><span class="anim m-word-in">${ico('i-check', 'hq-ico hq-ico--sm')}Saved</span></span></div>`;
  const dropFrame = (c) => `<div class="drop-target"></div><div class="anim hq-card mini ${c}">Book the stall permit</div>`;
  const motionSpec = [['Hover, press colour', 'background-color, color', 'fast 90', 'standard', '–', '0 ms'], ['Press', 'transform scale 0.97', 'down instant 60, up fast 90', 'standard', '3%', 'scale 1'], ['Switch thumb, check mark', 'transform', 'spring-snappy 220', 'spring-snappy (ζ 1.0)', '12px', 'jump'], ['Indicator glide (rail, tabs, segmented)', 'transform, width', 'spring-snappy 220', 'spring-snappy', 'segment width', 'jump'], ['Menu, popover, listbox open', 'scale 0.98→1, y 2px; opacity', 'spring-gentle 320; opacity max(fast, fade-floor)', 'spring-gentle (ζ 0.8, 1.5%); standard', '2px', '90 ms fade only'], ['Menu close', 'opacity', 'max(fast, fade-floor)', 'exit', '–', '90 ms fade'], ['Tooltip', 'opacity', 'in max(fast, floor), out max(instant, floor)', 'standard', '–', '90 ms fade'], ['Dialog open', 'scale 0.96→1, y 8px; opacity', 'slow 240', 'enter', '8px', '90 ms fade'], ['Dialog close', 'scale →0.98; opacity', 'base 160', 'exit', '–', '90 ms fade'], ['Sheet open / close', 'x 16px; opacity', 'spring-gentle 320 / base 160', 'spring-gentle / exit', '16px', '90 ms fade'], ['Toast in / out', 'y 4px; opacity / slot height', 'spring-gentle 320 / base 160', 'spring-gentle / exit', '4px', 'fade; height 0 ms'], ['Skeleton → content; save word swap (old word hidden at once, new word fades in)', 'opacity (incoming only)', 'max(fast, fade-floor)', 'standard', '–', '90 ms fade'], ['Drag pickup', 'scale 1.02; e4 applied discretely', 'spring-snappy 220', 'spring-snappy', '2%', 'scale 1'], ['Drop settle', 'transform', 'base 160', 'spring-gentle', 'to slot', 'jump'], ['Layout moves (resize, FLIP)', 'transform', 'slow 240', 'emphasized', '–', 'jump']];
  S.push(section('motion', 'Motion: frame strips and spec', 'one frame per 32 ms, default (not reduced) motion · live replay below the strips', `
    ${strip([['Menu open', 'scale 0.98 + 2px on gentle; fade 90', menuFrame], ['Toast in', '4px on gentle; fade 90', toastFrame], ['Save word swap', 'hide old at once, fade new 90 (N6)', saveFrame], ['Drop settle, gentle', '160 ms, ζ 0.8 (1.5%)', dropFrame('m-drop-gentle')], ['Drop settle, snappy', '160 ms, ζ 1.0', dropFrame('m-drop-snappy')]], F(12, 2))}
    <div class="cols c-wide gap-top">
      ${pane('Motion spec (build spec §5.3)', `<table class="spec-table"><thead><tr><th>Trigger</th><th>Property</th><th>Duration (ms)</th><th>Easing / spring</th><th>Distance</th><th>Reduced motion</th></tr></thead><tbody>${motionSpec.map((r) => `<tr>${r.map((c) => `<td>${c}</td>`).join('')}</tr>`).join('')}</tbody></table>`)}
      ${pane('Live replay (click; honours prefers-reduced-motion and data-hq-motion)', `<div class="row">${btn('Replay all', { v: 'primary', icon: 'i-refresh' }).replace('<button', '<button data-replay')}${btn('Toggle switch').replace('<button', '<button data-toggle-sw')}${btn('Move thumb').replace('<button', '<button data-move-seg')}</div><div class="demo-stage gap-top-s"><span class="anchor-l">${btn('Card', { sm: true })}</span><div class="hq-menu demo-menu m-menu-open">${'<div class="hq-menu-item">Rename</div><div class="hq-menu-item is-active">Duplicate</div><div class="hq-menu-item">Move to…</div>'}</div><div class="demo-toast">${toast('success', 'Card moved to Done', { action: 'Undo' }).replace('hq-toast', 'hq-toast m-toast-in')}</div><span class="demo-sw">${sw(false)}</span><span class="demo-seg">${seg(['Board', 'List', 'Calendar'], 0)}</span></div>`)}
    </div>`));

  /* 12. Forced colours: all 18 components */
  const tile = (name, body) => `<div class="pane fc-tile"><span class="eb">${name}</span>${body}</div>`;
  S.push(section('forced', 'Forced colours: all 18 components', 'Chromium forced-colours emulation (see rationale) · system colours only', `<div class="fc-grid">
    ${tile('1 Button', `<div class="row">${btn('Create', { v: 'primary' })}${btn('Duplicate')}${btn('Export', { v: 'ghost' })}${btn('Delete', { v: 'danger' })}${btn('Remove', { v: 'danger-ghost' })}</div><div class="row">${btn('Wrap', { pressed: true })}${btn('Off', { disabled: true })}${btn('Duplicate', { st: 'focus' })}${btn('Duplicate', { busyLabel: 'Duplicating…', busy: true })}</div>`)}
    ${tile('2 TextField', `<div class="stack">${field({ value: 'Atlas Weekend Market' })}${field({ value: 'Focused', st: 'focus' })}${field({ value: '0', unit: 'm', invalid: true })}${field({ value: 'Disabled', st: 'disabled' })}</div>`)}
    ${tile('3 Select', `<div class="stack">${field({ select: true, value: 'Next' })}${listbox()}</div>`)}
    ${tile('4 Checkbox', `<div class="stack">${check('Off')}${check('On', 'true')}${check('Mixed', 'mixed')}${check('Focus', 'false', { st: 'focus' })}${check('Disabled', 'true', { disabled: true })}</div>`)}
    ${tile('5 RadioGroup', `<div class="hq-radio-group">${radio('Monday', true)}${radio('Sunday', false)}${radio('Focus', false, { st: 'focus' })}${radio('Disabled', false, { disabled: true })}</div>`)}
    ${tile('6 Switch', `<div class="stack">${swRow('Off', false)}${swRow('On', true)}${swRow('Focus', true, { st: 'focus' })}${swRow('Disabled', false, { disabled: true })}</div>`)}
    ${tile('7 SegmentedControl', `<div class="stack">${seg(['Board', 'List', 'Calendar'], 0)}${seg(['Board', 'List', 'Calendar'], 1, { focus: 1 })}</div>`)}
    ${tile('8 Tooltip', tooltip('Search HQ', 'Ctrl K'))}
    ${tile('9 Popover', `<div class="hq-popover fc-pop">${field({ value: '18 Dec 2026', icon: 'i-cal' })}</div>`)}
    ${tile('10 Menu', menu({ cls: 'fc-menu' }))}
    ${tile('11 Dialog', `<div class="hq-dialog fc-dlg"><h3>Delete project?</h3><p>This cannot be undone.</p><div class="hq-dialog-actions">${btn('Cancel', { st: 'focus' })}${btn('Delete', { v: 'danger' })}</div></div>`)}
    ${tile('12 Sheet', `<aside class="hq-sheet fc-sheet"><div class="hq-sheet-head"><h3>Item</h3>${iconBtn('i-x', 'Close')}</div><div class="hq-sheet-body">${field({ value: 'Book the stall permit' })}</div></aside>`)}
    ${tile('13 Toast', `<div class="hq-toasts fc-toasts">${toast('success', 'Card moved', { action: 'Undo', drain: 6 })}${toast('danger', 'Not saved', { x: true })}</div>`)}
    ${tile('14 Chip', `<div class="row">${chip('Filter', { pressed: false })}${chip('On', { pressed: true })}${chip('stall', { x: true })}${chip('Teal', { hue: 'teal' })}${chip('Off', { disabled: true })}</div>`)}
    ${tile('15 StatusChip', `<div class="row">${['success', 'warning', 'danger', 'info', 'neutral', 'unknown', 'unavailable', 'running', 'queued'].map((t) => status(t, t)).join('')}</div>`)}
    ${tile('16 StateView', stateView('error'))}
    ${tile('17 Skeleton', `<div class="stack"><span class="hq-skel hq-skel--line w-a"></span><span class="hq-skel hq-skel--line sm w-b"></span><span class="hq-skel hq-skel--ctl"></span></div>`)}
    ${tile('18 SaveIndicator', `<div class="stack">${save('saved')}${save('failed')}${save('offline')}${save('unknown')}</div>`)}
  </div>`));

  /* 13. Narrow sheets (760×560) */
  const narrowApp = (crumbs, mainBody, o = {}) => `<div class="app narrow">${titlebar(crumbs, { narrow: true })}${rail(o.rail || 'work')}<span></span><main class="main">${mainBody}</main>${o.over || ''}</div>`;
  const nWorkHead = (o = {}) => `<div class="ph"><h1>${o.title || 'Board'}</h1><span class="sp"></span>${o.save || ''}</div>`;
  const nBoard = `<div class="board nboard"><div class="col"><header>Inbox <span class="n">2</span></header>${card('Order tea samples', 'Larkspur', 'green', '')}${card('Renew the library card', 'Errands', 'amber', '10 Dec')}</div><div class="col"><header>Next <span class="n">2</span></header>${card('Draft the spring market stall list', 'Market prep', 'teal', '12 Dec')}${card('Book the stall permit', 'Market prep', 'teal', '14 Dec')}</div><div class="col"><header>Waiting <span class="n">1</span></header>${card('Hear back about the awning', 'Market prep', 'teal', '')}</div></div>`;
  S.push(section('narrow-button', '', '', narrowApp(['Work', 'Atlas Weekend Market'], `${nWorkHead()}<div class="toolbar">${seg([['Board', 'i-work'], ['List', 'i-list'], ['Calendar', 'i-cal'], ['Timeline', 'i-timeline']], 0, { icons: true })}<span class="sep"></span>${btn('Filter', { icon: 'i-flag' })}${btn('Sort', { icon: 'i-down' })}${iconBtn('i-more', 'More actions')}<span class="sp"></span>${btn('New item', { v: 'primary', icon: 'i-plus' })}</div><div class="nb-mx">${mx(['Rest', 'Hover', 'Focus', 'Busy (width kept)'], [['Primary', [btn('Create item', { v: 'primary' }), btn('Create item', { v: 'primary', st: 'hover' }), btn('Create item', { v: 'primary', st: 'focus' }), btn('Create item', { v: 'primary', busyLabel: 'Creating…', busy: true })]], ['Secondary', [btn('Duplicate'), btn('Duplicate', { st: 'hover' }), btn('Duplicate', { st: 'focus' }), btn('Duplicate', { busyLabel: 'Duplicating…', busy: true })]], ['Ghost', [btn('Export', { v: 'ghost' }), btn('Export', { v: 'ghost', st: 'hover' }), btn('Export', { v: 'ghost', st: 'focus' }), btn('Export', { v: 'ghost', busyLabel: 'Exporting…', busy: true })]], ['Danger-ghost', [btn('Remove', { v: 'danger-ghost' }), btn('Remove', { v: 'danger-ghost', st: 'hover' }), btn('Remove', { v: 'danger-ghost', st: 'focus' }), btn('Remove', { v: 'danger-ghost', busyLabel: 'Removing…', busy: true })]]])}<p class="note">760×560: the view switcher drops to icons (aria-label + tooltip), lower-priority actions move into More; every target ≥ 24px.</p></div>`), 'bleed'));
  S.push(section('narrow-field', '', '', `<div class="app narrow">${titlebar(['Settings', 'Work'], { narrow: true })}${rail('settings')}<span></span><main class="main"><div class="ph"><h1>Work settings</h1><span class="sp"></span>${save('saved')}</div><div class="nf-form">${tf('Default project', { select: true, value: 'Atlas Weekend Market' })}${tf('Projects folder', { value: 'Local projects', help: 'Items are stored as files in this folder.' })}${tf('Week starts on', { select: true, value: 'Monday' })}${tf('Day starts at', { value: '<span class="hq-num">07:00</span>', icon: 'i-clock' })}${tf('Reminder lead time', { value: '0', unit: 'min', invalid: true, error: 'Enter at least 5 minutes' })}<div class="stack">${swRow('Show weekends on the calendar', true)}${swRow('Show completed items', false)}${check('Ask before deleting a label', 'true')}</div></div><div class="nf-actions">${btn('Export settings', { icon: 'i-upload' })}${btn('Reset Work settings', { v: 'danger-ghost' })}</div></main></div>`, 'bleed'));
  S.push(section('narrow-segmented', '', '', narrowApp(['Work', 'Atlas Weekend Market'], `<div class="ph"><h1>Board</h1><span class="sp"></span>${seg(['Board', 'List', 'Calendar', 'Timeline'], 0)}</div><div class="ns-rows"><div class="stack"><span class="note">Default density · labels fit at 760: 4 segments</span>${seg(['Board', 'List', 'Calendar', 'Timeline'], 2, { hover: 0 })}</div><div class="stack"><span class="note">Focus on the selected segment</span>${seg(['Board', 'List', 'Calendar', 'Timeline'], 1, { focus: 1 })}</div><div class="stack compact-demo" data-hq-density="compact"><span class="note">Compact density · track 26; each segment hit area is the full 26 (DEV-3), thumb inset 2</span>${seg(['Board', 'List', 'Calendar', 'Timeline'], 1)}</div><div class="stack"><span class="note">Calendar range · small</span>${seg(['Day', 'Week', 'Month'], 1, { sm: true })}</div><div class="stack"><span class="note">Appearance (title bar)</span>${appearance()}</div></div>${nBoard}`), 'bleed'));
  S.push(section('narrow-menu', '', '', narrowApp(['Work', 'Atlas Weekend Market'], `${nWorkHead()}${nBoard}<div class="nm-anchor">${iconBtn('i-more', 'Card actions', { st: 'focus' })}</div>${menu({ cls: 'nm-menu' })}<p class="note nm-note">Opened from the bottom-right card button: no room below or to the right, so it flips up and to the left, end-aligned 4px from the anchor. Shift engages only within 8px of the window edge; here the menu’s right edge is <span data-gap=".nm-menu"></span> px from it, so no shift.</p>`), 'bleed'));
  S.push(section('narrow-dialog', '', '', narrowApp(['Work', 'Atlas Weekend Market'], `${nWorkHead()}${nBoard}`, { over: `<div class="fill hq-scrim"></div><div class="fill center"><div class="hq-dialog" role="alertdialog"><h3>Delete “Atlas Weekend Market”?</h3><p>This removes the project, its 10 items and their history from this device. This cannot be undone.</p><div class="hq-dialog-body">${check('Also delete the exported files', 'false')}</div><div class="hq-dialog-actions">${btn('Cancel', { st: 'focus' })}${btn('Delete project', { v: 'danger' })}</div></div></div>` }), 'bleed'));
  S.push(section('narrow-sheet', '', '', narrowApp(['Work', 'Atlas Weekend Market'], `${nWorkHead()}${nBoard}`, { over: `<div class="fill hq-scrim"></div><div class="modal-sheet"><aside class="hq-sheet full" role="dialog" aria-modal="true"><div class="hq-sheet-head"><h3>Draft the spring market stall list</h3>${save('saved')}${iconBtn('i-x', 'Close', { st: 'focus' })}</div><div class="hq-sheet-body">${tf('Title', { value: 'Draft the spring market stall list' })}<div class="cols c2">${tf('Status', { select: true, value: 'Next' })}${tf('Due', { value: '<span class="hq-num">12 Dec 2026</span>', icon: 'i-cal' })}</div><div class="stack"><span class="hq-tf-label">Labels</span><div class="row">${chip('Market prep', { hue: 'teal', x: true })}${chip('Add label', { icon: 'i-plus' })}</div></div>${swRow('Show on calendar', true)}</div></aside></div><span class="ctx-edge note">48px</span>` }), 'bleed'));
  S.push(section('narrow-toast', '', '', narrowApp(['Work', 'Atlas Weekend Market'], `${nWorkHead()}${nBoard}<div class="toast-dock"><div class="hq-toasts"><span class="hq-toast-earlier">+1 earlier</span>${toast('info', 'Board synced', { count: 2, drain: 3 })}${toast('danger', 'Could not save the draft', { small: 'The file is read-only.', action: 'Retry', x: true })}${toast('success', 'Card moved to Done', { action: 'Undo', drain: 6 })}</div></div>`), 'bleed'));

  /* 14. Decision boards */
  const bl = (n, which, sub) => `<div class="bl"><strong>${n} (${which})</strong><span>${sub}</span></div>`;
  const settingsForm = `<div class="d1-settings pane raised"><span class="eb">Settings · Work</span><div class="cols c2">${tf('Projects folder', { value: 'Local projects' })}<div class="d1-browse">${btn('Choose folder…', { icon: 'i-folder' })}${btn('Reveal')}</div>${tf('Default project', { select: true, value: 'Atlas Weekend Market' })}${tf('Week starts on', { select: true, value: 'Monday' })}</div><div class="row gap-top-s">${swRow('Show weekends', true)}${check('Ask before deleting a label', 'true')}</div><div class="row gap-top-s">${btn('Export settings', { icon: 'i-upload' })}${btn('Import…')}${btn('Reset Work settings', { v: 'danger-ghost' })}<span class="sp"></span>${btn('Cancel', { v: 'ghost' })}${btn('Save changes', { v: 'primary' })}</div></div>`;
  const d1Half = (which, sub, cls) => `<section class="${cls}">${bl('D1', which, sub)}${readout('d1')}<div class="stack-lg">${pane('Button matrix', mx(['Rest', 'Hover', 'Pressed', 'Focus', 'Disabled', 'Busy'], [['Secondary', [btn('Duplicate'), btn('Duplicate', { st: 'hover' }), btn('Duplicate', { st: 'press' }), btn('Duplicate', { st: 'focus' }), btn('Duplicate', { disabled: true }), btn('Duplicate', { busyLabel: 'Duplicating…', busy: true })]], ['With primary', [btn('Cancel'), btn('Save', { v: 'primary' }), btn('Export', { v: 'ghost' }), '', '', '']], ['Small', [btn('Filter', { sm: true }), btn('Filter', { sm: true, st: 'hover' }), btn('Filter', { sm: true, st: 'press' }), btn('Filter', { sm: true, st: 'focus' }), btn('Filter', { sm: true, disabled: true }), '']]]))}<div class="d1-work"><div class="toolbar">${chip('This week', { pressed: true })}${chip('Market prep', { hue: 'teal' })}${chip('Errands', { hue: 'amber' })}<span class="sep"></span>${btn('Filter', { icon: 'i-flag', sm: true })}${btn('Group', { icon: 'i-columns', sm: true })}${btn('Sort', { icon: 'i-down', sm: true })}<span class="sp"></span>${btn('Duplicate', { icon: 'i-copy', sm: true })}${btn('New item', { v: 'primary', icon: 'i-plus', sm: true })}</div><div class="board d1-board"><div class="col"><header>Next <span class="n">2</span></header>${card('Draft the spring market stall list', 'Market prep', 'teal', '12 Dec')}</div><div class="col"><header>Waiting <span class="n">2</span></header>${card('Hear back about the awning', 'Market prep', 'teal', '')}</div></div></div>${settingsForm}</div></section>`;
  S.push(section('d1', '', '', `<div class="board2">${d1Half('default', 'Key: white/control fill, sub-3:1 edge, e1 · fields keep 3:1', 'd1-def')}${d1Half('alt', 'Today: control fill with 3:1 border-control outline, no shadow', 'd1-alt')}</div>`, 'bleed'));
  S.push(section('d1-more', '', '', `<div class="board2">${d1Half('default', 'normal contrast', 'd1-def')}${d1Half('default', 'data-hq-contrast="more": key, chip, float ring and card edges restore border-control', 'd1-def more-scope" data-hq-contrast="more" data-hq-token-scope="')}</div>`, 'bleed'));

  const d2Rows = [['Menu opening', 'fade max(fast, floor)', menuFrame], ['Dialog closing', 'fade max(base, floor)', dialogCloseFrame], ['Toast arriving', 'fade max(fast, floor)', toastFrame], ['Saving… → Saved', 'old word hidden at once; new fades max(fast, floor) (N6)', saveFrame]];
  const loopRows = [['Social breathing dot', 'sx-breathe 6 × slow', '<span class="anim loopdot breathe"></span>'], ['Social live ring', 'sd-live 8 × slow', '<span class="anim loopdot live"></span>']];
  const d2Half = (which, sub, cls) => `<section class="${cls}">${bl('D2', which, sub)}<p class="note readout" data-readout="d2"></p>${strip(d2Rows, F(8))}<div class="gap-top">${strip(loopRows, F(8, 6), 'loops')}</div></section>`;
  S.push(section('d2', '', '', `<div class="board2">${d2Half('default', 'reduced motion: 0 ms movement + 90 ms opt-in fade floor', 'd2-def')}${d2Half('alt', 'reduced motion: everything 0 ms (today)', 'd2-alt')}</div>`, 'bleed'));

  const d3Pages = [['design', ['Design', 'Larkspur Tea Co.'], 'Larkspur Tea Co.', `${btn('Export', { icon: 'i-upload' })}${btn('New canvas', { v: 'primary', icon: 'i-plus' })}`], ['social', ['Social', 'Atlas Weekend Market'], 'Planner', `${seg(['Week', 'Month'], 0, { sm: true })}${btn('New post', { v: 'primary', icon: 'i-plus' })}`], ['work', ['Work', 'Atlas Weekend Market', 'Next'], 'Draft the spring market stall list', `${save('saved')}${btn('Duplicate', { icon: 'i-copy' })}${btn('Mark done', { v: 'primary', icon: 'i-check' })}`], ['wiki', ['Wiki', 'Market handbook'], 'Market handbook', `${btn('Edit page', { icon: 'i-pencil' })}`], ['settings', ['Settings'], 'Settings', `${field({ sm: true, icon: 'i-search', ph: 'Search settings' })}`]];
  const d3Band = ([dom, crumbs, title, actions], narrow) => `<div class="d3-band app${narrow ? ' narrow' : ''}">${titlebar(crumbs, { narrow })}${rail(dom)}${narrow ? '<span></span>' : `<nav class="secnav d3-sec"><span class="eb">${crumbs[crumbs.length > 1 ? 1 : 0]}</span><a class="on">${ico('i-folder', 'hq-ico hq-ico--sm')}Overview</a></nav>`}<main class="main"><div class="ph"><h1>${title}</h1><span class="sp"></span>${actions}</div><p class="note d3-sub">${dom === 'work' ? 'Longest real Work title (fixture “Draft the spring market stall list”, 34 characters)' : dom[0].toUpperCase() + dom.slice(1) + ' landing'} · body 13/20 below for scale</p></main></div>`;
  const d3Half = (which, sub, cls, narrow) => `<section class="${cls}">${bl('D3', which, sub)}<div class="d3-stack">${d3Pages.map((p) => d3Band(p, narrow)).join('')}</div></section>`;
  S.push(section('d3', '', '', `<div class="board2 d3">${d3Half('default', 'title-lg 600 20/28 · title 17/24 unchanged', 'd3-def', false)}${d3Half('alt', 'title-lg 600 22/28', 'd3-alt', false)}</div>`, 'bleed'));
  S.push(section('d3-narrow', '', '', `<div class="board2 d3">${d3Half('default', 'title-lg 20/28 at 760×560', 'd3-def', true)}${d3Half('alt', 'title-lg 22/28 at 760×560', 'd3-alt', true)}</div>`, 'bleed'));

  const d5Pals = theme === 'light' ? [['light', 'Light']] : [['graphite', 'Warm Graphite'], ['slate', 'Slate'], ['harbor', 'Harbor'], ['sage', 'Sage']];
  const d5Row = ([p, name], key) => `<div class="d5-row${p === 'light' ? '' : ' hq-pal-' + p}"${p === 'light' ? '' : ' data-theme="dark" data-hq-token-scope'}><span class="eb">${name}</span><div class="d5-tb"><span class="t-label">Appearance</span>${seg([['Light', 'i-sun'], ['Dark', 'i-moon'], ['System', 'i-monitor']], p === 'light' ? 0 : 1, { icons: true, sm: true, key })}</div><div class="d5-work">${seg([['Board', 'i-work'], ['List', 'i-list'], ['Calendar', 'i-cal'], ['Timeline', 'i-timeline']], 0, { key })}${seg(['Day', 'Week', 'Month'], 1, { sm: true, key })}</div><p class="note readout" data-readout="d5"></p></div>`;
  const d5Half = (which, sub, cls, key) => `<section class="${cls}">${bl('D5', which, sub)}<div class="d5-rows">${d5Pals.map((p) => d5Row(p, key)).join('')}</div>${true ? `<div class="d5-zoom"><span class="eb">2× crop (${themeLabel})</span><div class="zoom">${seg([['Board', 'i-work'], ['List', 'i-list'], ['Calendar', 'i-cal']], 0, { key })}</div><div class="zoom">${seg(['Day', 'Week', 'Month'], 1, { key, focus: 1 })}</div></div>` : ''}</section>`;
  S.push(section('d5', '', '', `<div class="board2">${d5Half('default', 'filled thumb: selected fill, selected-fg 600 · both halves on the DEV-1 surface-sunken track', 'd5-def', false)}${d5Half('alt', 'raised key thumb: key fill, key-edge, e1 · on the spec control track the key is 1.00:1 in every palette', 'd5-alt', true)}</div>`, 'bleed'));

  /* compose (stitched boards) */
  S.push(section('compose', '', '', `<div class="compose">${(q.get('parts') || '').split(',').filter(Boolean).map((p) => { const [cap, src] = p.split('|'); return `<div class="cap">${decodeURIComponent(cap)}</div><img src="${src}" alt="">`; }).join('')}</div>`, 'bleed'));

  if (window.R3SCREENS) S.push(...window.R3SCREENS({ btn, iconBtn, field, tf, check, radio, sw, swRow, seg, chip, status, menu, listbox, tooltip, save, toast, ico, pane, mx, section, readout, titlebar, rail, card, workScreen, secnavWork, strip, F, bl, theme, palette, themeLabel, hues, spin }));
  /* ---------------------------------------------------------------- mount */
  document.getElementById('root').innerHTML = S.join('');
  const items = $$('.gx-item');
  const toc = document.getElementById('toc');
  if (toc) toc.innerHTML = items.map((it) => `<a href="?screen=${it.dataset.screen}&theme=${theme}${theme === 'dark' ? '&palette=' + palette : ''}">${it.dataset.title || it.dataset.screen}</a>`).join('');
  if (screen) {
    document.body.classList.add('single');
    (items.find((it) => it.dataset.screen === screen) || items[0]).classList.add('is-on');
  }

  /* ---------------------------------------------------------------- measurement helpers */
  function parse(s) {
    const m = s.match(/rgba?\(([^)]+)\)/);
    if (m) { const p = m[1].split(/[\s,\/]+/).filter(Boolean).map(Number); return [p[0], p[1], p[2], p[3] ?? 1]; }
    const c = s.match(/color\(srgb ([^)]+)\)/);
    if (c) { const p = c[1].split(/[\s\/]+/).filter(Boolean).map(Number); return [p[0] * 255, p[1] * 255, p[2] * 255, p[3] ?? 1]; }
    return [0, 0, 0, 0];
  }
  const probeEl = document.createElement('i');
  probeEl.className = 'probe';
  function col(scope, token) {
    scope.append(probeEl);
    probeEl.style.backgroundColor = `var(${token})`; /* CSSOM, not a style attribute in markup */
    const v = parse(getComputedStyle(probeEl).backgroundColor);
    probeEl.remove();
    return v;
  }
  const over = (f, b) => [0, 1, 2].map((i) => f[i] * f[3] + b[i] * (1 - f[3])).concat(1);
  const lum = (c) => { const f = (v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(c[0]) + 0.7152 * f(c[1]) + 0.0722 * f(c[2]); };
  const ratio = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
  const hex = (c) => '#' + c.slice(0, 3).map((v) => Math.round(v).toString(16).padStart(2, '0')).join('').toUpperCase() + (c[3] < 0.999 ? ' ' + Math.round(c[3] * 100) + '%' : '');
  function cr(scope, fg, bg, base) {
    const b0 = base ? col(scope, base) : [255, 255, 255, 1];
    const B = over(col(scope, bg), b0);
    return ratio(over(col(scope, fg), B), B);
  }
  const R = (scope, fg, bg, base) => cr(scope, fg, bg, base).toFixed(2);

  $$('[data-val]').forEach((el) => { el.textContent = hex(col(el, el.dataset.val)); });
  $$('.sw i').forEach((el) => { el.style.backgroundColor = 'var(--hq-' + el.className.replace('tk-', '') + ')'; }); /* CSSOM */
  $$('[data-hue]').forEach((el) => { const h = el.dataset.hue; el.textContent = `${R(el, '--hq-hue-' + h, '--hq-surface-raised')}:1 dot · ${R(el, '--hq-text', '--hq-hue-' + h + '-soft', '--hq-surface-raised')}:1 label`; });
  $$('[data-font]').forEach((el) => { const v = getComputedStyle(el.previousElementSibling).font; const m = v.match(/(\d+)\s(\d+(?:\.\d+)?px)\s?\/\s?(\d+px)/) || v.match(/(\d{3})\s(\d+(?:\.\d+)?px)/); el.textContent = getComputedStyle(el.previousElementSibling).fontWeight + ' ' + getComputedStyle(el.previousElementSibling).fontSize + '/' + getComputedStyle(el.previousElementSibling).lineHeight; void m; });
  $$('svg[data-curve]').forEach((svg) => {
    const v = getComputedStyle(document.documentElement).getPropertyValue(svg.dataset.curve).trim();
    const pts = (v.match(/linear\(([^)]*)\)/) || [, ''])[1].split(',').map((s) => parseFloat(s));
    const d = pts.map((y, i) => `${i ? 'L' : 'M'}${(i / (pts.length - 1)) * 116 + 2} ${42 - y * 34}`).join(' ');
    svg.innerHTML = `<line x1="2" x2="118" y1="8" y2="8"/><path d="${d}"/>`;
  });

  const readouts = {
    fields: (s) => `text on field ${R(s, '--hq-text', '--hq-field')} · placeholder ${R(s, '--hq-text-subtle', '--hq-field')} · edge on field ${R(s, '--hq-border-control', '--hq-field')} · edge on surface ${R(s, '--hq-border-control', '--hq-surface')} · edge on canvas ${R(s, '--hq-border-control', '--hq-canvas')} · active option ${R(s, '--hq-text-selected', '--hq-surface-selected')}`,
    choices: (s) => `checkbox edge on surface ${R(s, '--hq-border-control', '--hq-surface')} · switch off track on surface ${R(s, '--hq-border-control', '--hq-surface')} · thumb on off track ${R(s, '--hq-on-accent', '--hq-border-control')} · on track ${R(s, '--hq-on-accent', '--hq-accent')} · segment thumb vs sunken track ${R(s, '--hq-surface-selected', '--hq-surface-sunken')} (spec control track ${R(s, '--hq-surface-selected', '--hq-control')}) · selected label ${R(s, '--hq-text-selected', '--hq-surface-selected')} · rest label on sunken ${R(s, '--hq-text-muted', '--hq-surface-sunken')}`,
    chips: (s) => ['success', 'warning', 'danger', 'info'].map((t) => `${t}-on-soft ${R(s, '--hq-' + t + '-on-soft', '--hq-' + t + '-soft', '--hq-surface')}`).join(' · ') + ` (on surface) · neutral ${R(s, '--hq-text-muted', '--hq-control')} · chip text on key ${R(s, '--hq-text', '--hq-key')}`,
    overlays: (s) => `tooltip ${R(s, '--hq-tooltip-fg', '--hq-tooltip-bg')} · hint ${R(s, '--hq-tooltip-muted', '--hq-tooltip-bg')} · menu text on float ${R(s, '--hq-text', '--hq-float-bg')} · subtle on float ${R(s, '--hq-text-subtle', '--hq-float-bg')} · danger on float ${R(s, '--hq-danger', '--hq-float-bg')} · float ring on canvas ${edgeRatio(s, '--hq-float-ring', '--hq-canvas')} (decorative)`,
    elev: (s) => `float fill = ${hex(col(s, '--hq-float-bg'))} (raised ${hex(col(s, '--hq-surface-raised'))}) · ring ${hex(col(s, '--hq-float-ring'))} · rim ${hex(col(s, '--hq-rim'))} · shadow ink ${hex(col(s, '--hq-shadow-ink'))} · subtle on float ${R(s, '--hq-text-subtle', '--hq-float-bg')} · control border on float ${R(s, '--hq-border-control', '--hq-float-bg')}`,
    d1: (s) => `secondary edge on raised ${edgeRatio(s, '--hq-button-secondary-edge', '--hq-surface-raised')}:1 · on surface ${edgeRatio(s, '--hq-button-secondary-edge', '--hq-surface')}:1 · label on fill ${R(s, '--hq-button-secondary-fg', '--hq-button-secondary-bg')}:1 · field edge on raised ${R(s, '--hq-border-control', '--hq-surface-raised')}:1`,
    d2: (s) => `trigger: OS query ${matchMedia('(prefers-reduced-motion: reduce)').matches ? 'ON' : 'off'} · data-hq-motion=${root.dataset.hqMotion || 'unset'} · --hq-duration-fast = ${getComputedStyle(s).getPropertyValue('--hq-duration-fast').trim()} · --hq-duration-spring-gentle = ${getComputedStyle(s).getPropertyValue('--hq-duration-spring-gentle').trim()} · --hq-duration-fade-floor = ${getComputedStyle(s).getPropertyValue('--hq-duration-fade-floor').trim()}`,
    d5: (s) => `thumb vs track ${R(s, s.closest('.d5-alt') ? '--hq-key' : '--hq-segmented-thumb', '--hq-segmented-track')}:1 · selected label ${s.closest('.d5-alt') ? R(s, '--hq-text', '--hq-key') : R(s, '--hq-text-selected', '--hq-segmented-thumb')}:1 · rest label ${R(s, '--hq-text-muted', '--hq-segmented-track')}:1`,
  };
  function edgeRatio(s, edge, bg) { const B = over(col(s, bg), [255, 255, 255, 1]); return ratio(over(col(s, edge), B), B).toFixed(2); }
  readouts.buttons = (s) => `text on key ${R(s, '--hq-text', '--hq-key')} · on key-pressed ${R(s, '--hq-text', '--hq-key-pressed')} · on-accent on accent ${R(s, '--hq-on-accent', '--hq-accent')} · danger-ghost on surface ${R(s, '--hq-danger', '--hq-surface')} · key-edge on raised ${edgeRatio(s, '--hq-key-edge', '--hq-surface-raised')} (exempt: labelled button) · IconButton edge (border-control) on raised ${R(s, '--hq-border-control', '--hq-surface-raised')} · focus on surface ${R(s, '--hq-focus', '--hq-surface')}`;
  if (window.R3MEASURE) window.R3MEASURE({ $, $$, R, edgeRatio, col, hex, readouts, theme, palette });
  $$('[data-readout]').forEach((el) => { const f = readouts[el.dataset.readout]; if (f) el.textContent = 'Measured: ' + f(el); });
  $$('[data-gap]').forEach((el) => { const m = $(el.dataset.gap); const app = m && m.closest('.app'); if (m && app) el.textContent = Math.round(app.getBoundingClientRect().right - m.getBoundingClientRect().right); });
  $$('[data-w]').forEach((el) => { const m = $(el.dataset.w); if (m) el.textContent = Math.round(m.getBoundingClientRect().width); });

  /* busy-width proof: write measured widths beside busy pairs */
  $$('.mx .cell .stack').forEach((st) => {
    const [a, b] = $$('.hq-btn', st);
    if (a && b) { const n = document.createElement('span'); n.className = 'note'; n.textContent = `${Math.round(a.getBoundingClientRect().width)} = ${Math.round(b.getBoundingClientRect().width)} px`; st.append(n); }
  });

  /* live replay */
  const replay = () => $$('.demo-stage .m-menu-open, .demo-stage .m-toast-in').forEach((el) => { el.style.animation = 'none'; void el.offsetWidth; el.style.animation = ''; });
  $$('[data-replay]').forEach((b) => b.addEventListener('click', replay));
  $$('[data-toggle-sw]').forEach((b) => b.addEventListener('click', () => { const s = $('.demo-sw .hq-switch'); s.setAttribute('aria-checked', s.getAttribute('aria-checked') === 'true' ? 'false' : 'true'); }));
  $$('[data-move-seg]').forEach((b) => b.addEventListener('click', () => { const g = $('.demo-seg .hq-seg'); const i = (+(g.className.match(/\bi(\d)/) || [0, 0])[1] + 1) % 3; g.className = g.className.replace(/\bi\d\b/, 'i' + i); $$('.hq-segment', g).forEach((s, k) => s.setAttribute('aria-checked', String(k === i))); }));
  $$('.hq-segment').forEach((s) => s.addEventListener('click', () => { const g = s.parentElement; const i = $$('.hq-segment', g).indexOf(s); g.className = g.className.replace(/\bi\d\b/, 'i' + i); $$('.hq-segment', g).forEach((x, k) => x.setAttribute('aria-checked', String(k === i))); }));
  $$('.hq-switch').forEach((s) => s.addEventListener('click', () => { if (s.getAttribute('aria-disabled')) return; s.setAttribute('aria-checked', s.getAttribute('aria-checked') === 'true' ? 'false' : 'true'); }));

  document.fonts.ready.then(() => { window.__ready = true; });
})();
