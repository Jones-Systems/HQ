/* Strata gallery: shared markup helpers. Mock only; production components stay React in packages/hq-ui. */
window.G = (() => {
  const ic = (n, c = '') => `<svg class="i ${c}" aria-hidden="true"><use href="#i-${n}"/></svg>`;
  const btn = (label, v = 'secondary', o = {}) =>
    `<button type="button" class="hq-btn hq-btn--${v}${o.size ? ` hq-btn--${o.size}` : ''}${o.cls ? ` ${o.cls}` : ''}" ${o.attrs || ''}>${o.icon ? ic(o.icon) : ''}${label}${o.end || ''}</button>`;
  const ibtn = (icon, label, v = 'ghost', o = {}) =>
    `<button type="button" class="hq-btn hq-btn--${v} hq-btn--icon${o.size ? ` hq-btn--${o.size}` : ''}${o.cls ? ` ${o.cls}` : ''}" aria-label="${label}" title="${label}" ${o.attrs || ''}>${ic(icon, o.size === 'sm' ? 'i--sm' : '')}</button>`;
  const busy = (label, v, o = {}) =>
    `<button type="button" class="hq-btn hq-btn--${v}${o.size ? ` hq-btn--${o.size}` : ''}${o.cls ? ` ${o.cls}` : ''}" aria-busy="true"><span class="hq-spinner" aria-hidden="true"></span>${label}</button>`;
  const chip = (label, o = {}) =>
    `<span class="hq-chip${o.cls ? ` ${o.cls}` : ''}"${o.hue ? ` data-hue="${o.hue}"` : ''}${o.tone ? ` data-tone="${o.tone}"` : ''}>${o.icon ? ic(o.icon) : ''}${label}</span>`;
  const tchip = (label, o = {}) =>
    `<button type="button" class="hq-chip hq-chip--toggle${o.cls ? ` ${o.cls}` : ''}" aria-pressed="${o.on ? 'true' : 'false'}"${o.disabled ? ' disabled' : ''}>${o.on ? ic('check') : ''}${label}</button>`;
  const status = (tone, label, detail = '', pill = false) =>
    `<span class="hq-status hq-status--${tone}${pill ? ' hq-status--pill' : ''}"><span class="hq-status-shape" aria-hidden="true"></span><b class="hq-status-label">${label}</b>${detail ? `<span class="hq-num">${detail}</span>` : ''}</span>`;
  const kbd = (k) => `<span class="hq-kbd">${k}</span>`;
  const badge = (n, v = '') => `<span class="hq-badge${v ? ` hq-badge--${v}` : ''}">${n}</span>`;
  const CHECK = '<svg viewBox="0 0 16 16" aria-hidden="true"><path class="c" d="M3.5 8.5l3 3 6-6.5"/><path class="m" d="M4 8h8"/></svg>';
  const choice = (kind, label, o = {}) => {
    const mark = kind === 'check' ? `<span class="hq-check${o.mixed ? ' is-mixed' : ''}">${CHECK}</span>`
      : kind === 'radio' ? '<span class="hq-radio"></span>'
      : `<span class="hq-switch${o.pending ? ' is-pending' : ''}"></span>`;
    const type = kind === 'radio' ? 'radio' : 'checkbox';
    const text = label ? `<span class="hq-choice-text">${label}${o.small ? `<small>${o.small}</small>` : ''}</span>` : '';
    return `<label class="hq-choice${o.cls ? ` ${o.cls}` : ''}"${o.disabled ? ' aria-disabled="true"' : ''}${o.invalid ? ' aria-invalid="true"' : ''}><input type="${type}"${kind === 'switch' ? ' role="switch"' : ''}${o.name ? ` name="${o.name}"` : ''}${o.on ? ' checked' : ''}${o.disabled ? ' disabled' : ''}>${mark}${text}</label>`;
  };
  /** A selection group whose filled plane glides between items. items: [label, selected?, extra html]. */
  const glide = (cls, itemCls, items, o = {}) =>
    `<div class="${cls} hq-glide-host" role="${o.role || 'radiogroup'}"${o.label ? ` aria-label="${o.label}"` : ''} data-live${o.style ? ` style="${o.style}"` : ''}><span class="hq-glide${o.key ? ' hq-glide--key' : ''}"${o.glideStyle ? ` style="${o.glideStyle}"` : ''}></span>${items.map(([label, on, attrs]) =>
      `<button type="button" class="${itemCls}" ${o.attr || 'aria-checked'}="${on ? (o.attr === 'aria-current' ? 'page' : 'true') : 'false'}" ${attrs || ''}>${label}</button>`).join('')}</div>`;
  const seg = (items, o = {}) => glide(`hq-seg${o.cls ? ` ${o.cls}` : ''}`, 'hq-seg-item', items, { key: true, ...o });
  const tabs = (items, o = {}) => glide('hq-tablist', 'hq-tab', items, { role: 'tablist', attr: 'aria-selected', ...o });
  const field = (label, control, o = {}) =>
    `<div class="hq-field"${o.style ? ` style="${o.style}"` : ''}><span class="hq-field-label">${label}${o.req ? ' <span class="hq-req" aria-hidden="true">*</span>' : ''}${o.opt ? `<span class="hq-opt">${o.opt}</span>` : ''}</span>${control}${o.hint ? `<span class="hq-field-hint">${o.hint}</span>` : ''}${o.error ? `<p class="hq-field-error">${ic('error')}${o.error}</p>` : ''}</div>`;
  const input = (inner, o = {}) => `<div class="hq-input${o.cls ? ` ${o.cls}` : ''}" ${o.attrs || ''}${o.style ? ` style="${o.style}"` : ''}>${inner}</div>`;
  const toast = (o) =>
    `<div class="hq-toast${o.tone ? ` hq-toast--${o.tone}` : ''}${o.cls ? ` ${o.cls}` : ''}" role="status"><span class="hq-toast-glyph">${o.spin ? '<span class="hq-spinner"></span>' : ic(o.icon || 'info')}</span><div class="hq-toast-text"><span class="hq-toast-title">${o.title}</span>${o.desc ? `<span class="hq-toast-description hq-num">${o.desc}</span>` : ''}${o.progress ? `<span class="hq-progress" style="--v:${o.progress}"><i></i></span>` : ''}</div>${o.action ? btn(o.action, 'secondary', { size: 'sm', end: o.actionKbd ? `<span class="hq-btn-kbd">${o.actionKbd}</span>` : '' }) : '<span></span>'}${o.persist ? '<span></span>' : ibtn('x', 'Dismiss', 'ghost', { size: 'sm' })}${o.timer ? '<span class="hq-toast-timer"></span>' : ''}</div>`;
  const save = (state, words, o = {}) => {
    const glyph = { saved: ic('check'), saving: '<span class="hq-spinner"></span>', unsaved: '<span class="hq-save-dot"></span>', failed: ic('error'), offline: ic('offline'), unknown: '<span class="hq-save-dot"></span>' }[state];
    return `<span class="hq-save hq-save--${state}${o.pill ? ' hq-save--pill' : ''}">${glyph}<span role="status" class="hq-save-words">${words}</span>${o.action ? `<button type="button" class="hq-save-action">${o.action}</button>` : ''}</span>`;
  };
  const sheet = (eyebrow, title, sub, cols, body) =>
    `<div class="sheet hq-root"><header class="sheet-head"><div><div class="hq-eyebrow">${eyebrow}</div><h2>${title}</h2></div><p>${sub}</p></header><div class="sheet-body" style="grid-template-columns:${cols}">${body}</div></div>`;
  const spec = (title, small, body, style = '') => `<section class="spec"${style ? ` style="${style}"` : ''}><h3>${title}${small ? ` <small>${small}</small>` : ''}</h3>${body}</section>`;
  const rules = (items) => `<ul class="rules">${items.map((t) => `<li><span>${t}</span></li>`).join('')}</ul>`;
  /** Matrix: head = column names, rows = [name, ...cells]. */
  const matrix = (first, head, rows) =>
    `<div class="matrix" style="grid-template-columns:${first} repeat(${head.length}, minmax(0, 1fr))"><span class="mh"></span>${head.map((h) => `<span class="mh">${h}</span>`).join('')}${rows.map(([name, ...cells]) =>
      `<span class="mr">${name}</span>${cells.map((c) => `<span class="mc">${c}</span>`).join('')}`).join('')}</div>`;

  /* ---- composed-screen shell ---- */
  const titlebar = (crumbs) => `
    <div class="app-title">
      <span class="app-mark"><i></i>HQ</span>
      <button type="button" class="hq-btn hq-btn--ghost hq-btn--sm"><span class="hq-eyebrow">Project</span><b style="color:var(--hq-text);font-weight:600">Larkspur Tea Co.</b>${ic('chev-down', 'i--sm')}</button>
      <span class="app-crumbs">${crumbs.map((c, i) => (i === crumbs.length - 1 ? `<b>${c}</b>` : `<span>${c}</span>${ic('chev-right')}`)).join('')}</span>
      <span class="app-title-end">
        <button type="button" class="hq-btn hq-btn--ghost hq-btn--sm">${status('success', '3 sources', 'fresh')}${ic('chev-down', 'i--sm')}</button>
        ${input(`${ic('search', 'i--sm')}<span class="hq-placeholder">Search HQ</span><span class="hq-input-count">${kbd('Ctrl')} ${kbd('K')}</span>`, { cls: 'hq-input--sm app-search' })}
        ${seg([[ic('sun', 'i--sm'), true, 'aria-label="Light"'], [ic('moon', 'i--sm'), false, 'aria-label="Dark"'], [ic('monitor', 'i--sm'), false, 'aria-label="System"']], { cls: 'hq-seg--sm hq-seg--icon', label: 'Appearance' })}
      </span>
    </div>`;
  const rail = (cur) =>
    `<nav class="app-rail hq-glide-host" aria-label="Domains" data-live><span class="hq-glide" style="border-radius:var(--hq-radius-lg)"></span>${[['grid', 'Design'], ['broadcast', 'Social'], ['board', 'Work'], ['book', 'Wiki']].map(([i, n]) =>
      `<button type="button" class="hq-rail-item" aria-current="${n === cur ? 'page' : 'false'}">${ic(i)}<span>${n}</span></button>`).join('')}<button type="button" class="hq-rail-item" aria-label="Settings" data-noglide>${ic('gear')}</button></nav>`;
  const navRows = (items) =>
    `<div class="hq-glide-host col" style="gap:2px" data-live><span class="hq-glide"></span>${items.map(([icon, label, on, end]) =>
      `<button type="button" class="hq-nav-row" aria-current="${on ? 'page' : 'false'}">${ic(icon, 'i--sm')}<span>${label}</span>${end || ''}</button>`).join('')}</div>`;
  const app = (crumbs, cur, deck) => `<div class="app hq-root">${titlebar(crumbs)}${rail(cur)}<div class="app-deck">${deck}</div></div>`;

  return { ic, btn, ibtn, busy, chip, tchip, status, kbd, badge, choice, glide, seg, tabs, field, input, toast, save, sheet, spec, rules, matrix, titlebar, rail, navRows, app, boards: [] };
})();
