/* Meridian shell mockup renderer. One function builds the whole window from a state object, so the static
   screens, the storyboard frames and the live prototype are the same markup. Depends on meridian-data.js.
   The markup carries no style attributes and no handlers: HQ's renderer runs under style-src 'self'. */
'use strict';

const ico = (name, cls = '') => `<svg class="i ${cls}" viewBox="0 0 24 24" aria-hidden="true">${ICON[name] || ''}</svg>`;
/* Key glyphs are drawn, not typed: the system font stack does not guarantee ⌘ ⇧ ↵ on every platform. */
const KEY = {
  '⌘': ['Command', '<path d="M9 9h6v6H9zM9 9V7a2.5 2.5 0 1 0-2.5 2.5H9m6-.5V7a2.5 2.5 0 1 1 2.5 2.5H15m0 5.5h2.5A2.5 2.5 0 1 1 15 17.5V15m-6 0v2.5A2.5 2.5 0 1 1 6.5 15H9"/>'],
  '⇧': ['Shift', '<path d="M12 4 4.5 12H8.5v7.5h7V12h4z"/>'],
  '⌥': ['Option', '<path d="M3.5 6.5H9l6.5 11H20.5M14 6.5h6.5"/>'],
  '↵': ['Enter', '<path d="M19.5 5.5V12a2.5 2.5 0 0 1-2.5 2.5H5m4-4.5-4.5 4.5L9 19"/>'],
  '⌫': ['Backspace', '<path d="M9 5.5h10.5A1.5 1.5 0 0 1 21 7v10a1.5 1.5 0 0 1-1.5 1.5H9L3 12zM12 9.5l5 5m0-5-5 5"/>'],
  '⇥': ['Tab', '<path d="M3.5 12h13m-4.5-5 5 5-5 5M20.5 6v12"/>'],
  '↑': ['Up', '<path d="M12 20V4.5M5.5 11 12 4.5l6.5 6.5"/>'],
  '↓': ['Down', '<path d="M12 4v15.5M5.5 13l6.5 6.5 6.5-6.5"/>'],
  '→': ['Right', '<path d="M4 12h15.5M13 5.5l6.5 6.5-6.5 6.5"/>'],
  '←': ['Left', '<path d="M20 12H4.5M11 5.5 4.5 12l6.5 6.5"/>'],
};
const keycap = (k) => (KEY[k] ? `<svg class="k" viewBox="0 0 24 24" role="img" aria-label="${KEY[k][0]}">${KEY[k][1]}</svg>` : k);
const kbd = (...keys) => `<span class="m-keys">${keys.map((k) => `<kbd class="m-kbd">${keycap(k)}</kbd>`).join('')}</span>`;
const modKeys = (s, ...keys) => kbd(s.os === 'mac' ? '⌘' : 'Ctrl', ...keys);

/* Dynamic values (a dragged width, an artboard's frame, a position along the rail) are written as
   data-vars="--name:value;…" and applied by hydrate() with element.style.setProperty, never as a style attribute. */
const vars = (map) => { const out = Object.entries(map).filter(([, v]) => v != null && v !== '').map(([k, v]) => `${k}:${v}`).join(';'); return out ? ` data-vars="${out}"` : ''; };
function hydrate(root) {
  for (const el of root.querySelectorAll('[data-vars]')) {
    for (const pair of el.dataset.vars.split(';')) { const at = pair.indexOf(':'); if (at > 0) el.style.setProperty(pair.slice(0, at), pair.slice(at + 1)); }
    el.removeAttribute('data-vars');
  }
}

/* Status is a shape plus words. The shape is the same wherever the status appears. */
const PIP = {
  success: '<circle cx="5" cy="5" r="4" fill="var(--hq-success)"/>',
  warning: '<circle cx="5" cy="5" r="3.25" fill="none" stroke="var(--hq-warning)" stroke-width="1.5"/><path d="M5 1.75a3.25 3.25 0 0 0 0 6.5z" fill="var(--hq-warning)"/>',
  danger: '<rect x="1.25" y="1.25" width="7.5" height="7.5" rx="1.25" fill="var(--hq-danger)"/>',
  info: '<circle cx="5" cy="5" r="3.25" fill="none" stroke="var(--hq-info)" stroke-width="1.5"/><circle cx="5" cy="5" r="1.4" fill="var(--hq-info)"/>',
  neutral: '<circle cx="5" cy="5" r="3.25" fill="none" stroke="var(--hq-text-muted)" stroke-width="1.5"/>',
  busy: '<circle class="m-pip-dash" cx="5" cy="5" r="3.25" fill="none" stroke="var(--hq-text-muted)" stroke-width="1.5" stroke-dasharray="2.2 1.9"/>',
  off: '<circle cx="5" cy="5" r="3.25" fill="none" stroke="var(--hq-text-subtle)" stroke-width="1.5"/><path d="M2.7 7.3l4.6-4.6" stroke="var(--hq-text-subtle)" stroke-width="1.5"/>',
};
const pip = (tone, ring = false) => `<svg class="m-pip${tone === 'busy' ? ' spin' : ''}" viewBox="0 0 10 10" aria-hidden="true">${ring ? '<circle class="ring" cx="5" cy="5" r="6.5"/>' : ''}${PIP[tone] || PIP.neutral}</svg>`;
const status = (tone, label, rest = '') => `<span class="m-status m-status--${tone}">${pip(tone)}<b>${label}</b>${rest ? `<span>${rest}</span>` : ''}</span>`;
/* Progress is drawn as counted segments, so it reads as "2 of 5" and never as a spinner. */
function ring(done, total) {
  if (done >= total) return '<svg class="m-ring is-complete" viewBox="0 0 20 20" aria-hidden="true"><circle class="disc" cx="10" cy="10" r="8.5"/><path class="tick" d="m6.2 10.3 2.6 2.6 5-5.4"/></svg>';
  const c = 2 * Math.PI * 7.5, seg = c / total, gap = 2.2, on = (seg - gap).toFixed(2);
  const lit = done ? `${Array(done - 1).fill(`${on} ${gap}`).concat(`${on} ${(c - done * seg + gap).toFixed(2)}`).join(' ')}` : `0 ${c.toFixed(2)}`;
  return `<svg class="m-ring" viewBox="0 0 20 20" aria-hidden="true"><circle class="track" cx="10" cy="10" r="7.5" stroke-dasharray="${on} ${gap}" stroke-dashoffset="-1.1"/><circle class="arc" cx="10" cy="10" r="7.5" stroke-dasharray="${lit}" stroke-dashoffset="-1.1"/></svg>`;
}

function baseState(over = {}) {
  return Object.assign({
    os: 'mac', rail: 'compact', panel: 'open', panelW: null, compW: null, narrow: false, domain: 'design',
    sections: Object.assign({}, DEFAULT_SECTION), views: {}, settings: null, companion: false, palette: null, peek: null, drawer: false,
    setup: 'ring', setupDone: ['look', 'wiki'], justDone: null, toast: null, pop: null, tip: null, returnTo: null, project: true,
    offline: null, hoverPanel: false, hoverRow: null, trail: null, fx: null, live: false, history: false,
    theme: null, appearance: null, paletteId: null, motion: null,
  }, over);
}
/* Appearance comes from the document unless a frame states its own (the storyboard draws both themes on one page). */
function ui(s) {
  const root = document.documentElement.dataset;
  const theme = s.theme || root.theme || 'light';
  return { theme, palette: s.paletteId || root.palette || 'graphite', appearance: s.appearance || (s.theme ? s.theme : root.appearance) || theme, motion: s.motion || root.motionPref || 'system' };
}
function domainInfo(s, id) {
  const d = DOMAINS.find((item) => item.id === id);
  return s.offline === id ? Object.assign({}, d, { tone: OFFLINE.tone, status: OFFLINE.status, summary: OFFLINE.summary }) : d;
}

/* ---------- Location ---------- */
function findItem(navKey, id) {
  for (const group of NAV[navKey].groups) for (const item of group.items) if (item.id === id) return { group, item };
  return null;
}
function crumbs(s) {
  if (s.trail) return s.trail;
  if (s.settings) return ['Settings', findItem('settings', s.settings).item.label];
  const found = findItem(s.domain, s.sections[s.domain]);
  const out = [NAV[s.domain].title];
  if (found) { if (found.group.label && s.domain === 'design' && found.group.label !== found.item.label) out.push(found.group.label); out.push(found.item.label); }
  return out;
}
const viewsOf = (s) => (s.settings ? null : VIEWS[`${s.domain}:${s.sections[s.domain]}`] || null);
const viewOf = (s) => { const list = viewsOf(s); return list ? (s.views[s.sections[s.domain]] || list[0][0]) : null; };

/* ---------- Title strip: window controls, history, the return pill, the bar ---------- */
function strip(s) {
  const trail = crumbs(s);
  /* The traffic lights are drawn only so the mock shows the inset; the OS draws them in the app. */
  const lead = s.os === 'mac' ? '<i class="m-light m-light--close"></i><i class="m-light m-light--min"></i><i class="m-light m-light--zoom"></i>' : '<span class="m-mark">HQ</span>';
  const caption = s.os === 'win' ? '<span class="m-caption" aria-hidden="true"><span><svg viewBox="0 0 10 10"><path d="M1 5h8"/></svg></span><span><svg viewBox="0 0 10 10"><rect x="1.5" y="1.5" width="7" height="7"/></svg></span><span><svg viewBox="0 0 10 10"><path d="M1.5 1.5l7 7M8.5 1.5l-7 7"/></svg></span></span>' : '';
  const navOpen = s.narrow ? s.drawer : s.panel === 'open';
  const pill = s.returnTo ? `<button class="m-retpill${s.fx && s.fx.pill ? ` ${s.fx.pill}` : ''}" data-act="return" title="Return to ${s.returnTo} (Alt+Left)">${ico('back', 'sm')}<span>${s.returnTo}</span></button>` : '';
  return `<header class="m-strip" aria-label="HQ workspace">
    <span class="m-strip-lead" aria-hidden="true">${lead}</span>
    <button class="m-iconbtn" data-act="panel" aria-pressed="${navOpen}" title="${navOpen ? 'Hide' : 'Show'} navigator" aria-label="Navigator">${ico('panel')}</button>
    <button class="m-iconbtn" data-act="back" ${s.history ? '' : 'aria-disabled="true"'} title="Back (Alt+Left)" aria-label="Back">${ico('back')}</button>
    <button class="m-iconbtn" data-act="forward" aria-disabled="true" title="Forward" aria-label="Forward">${ico('forward')}</button>
    ${pill}
    <button class="m-omni" data-act="palette" aria-label="Search HQ or run a command. Current location: ${trail.join(', ')}" aria-haspopup="dialog">
      ${ico('search')}
      <span class="m-crumbs">${trail.map((t, i) => `${i ? '<span class="sep">/</span>' : ''}<span class="${i === trail.length - 1 ? 'leaf' : ''}">${t}</span>`).join('')}</span>
      ${s.narrow ? '' : modKeys(s, 'K')}
    </button>
    <span class="m-strip-end">
      ${s.settings || s.domain !== 'design' ? '' : `<button class="m-iconbtn" data-act="companion" aria-pressed="${!!s.companion}" title="${s.companion ? 'Hide' : 'Show'} inspector" aria-label="Inspector">${ico('inspector')}</button>`}
      ${caption}
    </span>
  </header>`;
}

/* ---------- Rail ---------- */
function rail(s) {
  const selected = s.settings ? 'settings' : s.domain;
  const index = DOMAINS.findIndex((d) => d.id === s.domain);
  const fx = s.fx || {};
  const done = s.setupDone.length, total = SETUP_STEPS.length;
  const theme = ui(s).appearance;
  const themeIcon = theme === 'dark' ? 'moon' : theme === 'system' ? 'monitor' : 'sun';
  const seg = ['light', 'dark', 'system'].map((v) => `<button data-act="theme" data-id="${v}" role="radio" aria-checked="${theme === v}" aria-label="${v}" title="${v[0].toUpperCase()}${v.slice(1)}">${ico(v === 'light' ? 'sun' : v === 'dark' ? 'moon' : 'monitor', 'sm')}</button>`).join('');
  const sources = DOMAINS.map((d) => domainInfo(s, d.id));
  const worst = sources.some((d) => d.tone === 'danger') ? 'danger' : 'info';
  return `<aside class="m-rail" aria-label="HQ navigation">
    <span class="m-rail-pill${fx.pillClass ? ` ${fx.pillClass}` : ''}" ${selected === 'settings' && fx.pillI == null ? 'data-at="settings"' : ''}${vars({ '--i': fx.pillI != null ? fx.pillI : index, '--pill-h': fx.pillStretch ? `${fx.pillStretch}px` : null })}></span>
    <nav class="m-rail-nav" aria-label="Domains">
      ${DOMAINS.map((item, i) => { const d = domainInfo(s, item.id); return `<button class="m-rail-item" data-act="domain" data-id="${d.id}" ${selected === d.id ? 'aria-current="page"' : ''} title="${d.label} · ${d.status}">
        <span class="m-rail-ico">${ico(d.icon, 'lg')}${pip(d.tone, true)}</span>
        <span class="m-rail-label">${d.label}</span><span class="m-rail-sum">${d.status}${s.offline === d.id ? '' : ` · ${d.summary}`}</span>
        <span class="m-sr">${d.status}. ${s.os === 'mac' ? 'Command' : 'Control'} ${i + 1}</span>
      </button>`; }).join('')}
    </nav>
    <div class="m-rail-foot">
      ${s.setup === 'hidden' ? '' : `<button class="m-rail-foot-btn m-rail-setup${fx.ringClass ? ` ${fx.ringClass}` : ''}" data-act="setup" title="Get set up · ${done} of ${total} done" aria-label="Get set up, ${done} of ${total} done" aria-expanded="${s.setup === 'open'}">${ring(done, total)}<span class="lbl">Get set up</span><span class="meta m-mono">${done}/${total}</span></button>`}
      <button class="m-rail-foot-btn" data-act="sources" title="Data sources" aria-label="Data sources: ${worst === 'danger' ? 'Work cannot be reached' : '2 on sample data, Wiki indexing'}" aria-haspopup="dialog" aria-expanded="${s.pop === 'sources'}"><span class="m-rail-ico">${ico('sources')}${pip(worst, true)}</span><span class="lbl">Sources</span><span class="meta">${worst === 'danger' ? '1 offline' : '2 sample'}</span></button>
      <div class="m-rail-foot-btn has-seg"><button class="cycle" data-act="theme" title="Appearance: ${theme}. Click for the next of Light, Dark, System" aria-label="Appearance: ${theme}"><span class="m-rail-ico when-compact">${ico(themeIcon)}</span><span class="m-rail-ico when-expanded">${ico('contrast')}</span></button><span class="lbl">Appearance</span><span class="m-seg m-seg--icons" role="radiogroup" aria-label="Appearance">${seg}</span></div>
      <span class="m-rail-sep"></span>
      <button class="m-rail-foot-btn" data-act="settings" ${selected === 'settings' ? 'aria-current="page"' : ''} title="Settings" aria-label="Settings"><span class="m-rail-ico">${ico('settings')}</span><span class="lbl">Settings</span><span class="meta">${modKeys(s, ',')}</span></button>
    </div>
    ${s.narrow ? '' : `<span class="m-railgrip${fx.railGrip ? ` ${fx.railGrip}` : ''}" data-act="railgrip" role="separator" aria-orientation="vertical" aria-label="Rail width" aria-valuenow="${s.rail === 'expanded' ? 208 : 64}" aria-valuemin="64" aria-valuemax="208" tabindex="0" title="Drag, or press Enter, to ${s.rail === 'expanded' ? 'compact' : 'expand'} the rail"></span>`}
  </aside>`;
}

/* ---------- Navigator panel ---------- */
function navList(key, current, s, { act = 'section' } = {}) {
  const tree = NAV[key];
  return tree.groups.map((group) => {
    const label = group.label ? `<div class="m-nav-glabel m-eyebrow"><span>${group.label}</span>${group.key ? `<kbd class="m-kbd">${group.key}</kbd>` : ''}</div>` : '';
    const rows = group.items.map((item) => {
      const here = current === item.id;
      const count = item.count != null && !(key === 'design' && s.project === false) ? `<span class="m-count${item.countTone ? ` m-count--${item.countTone}` : ''}">${item.count}</span>` : '';
      const trail = `${item.pip ? pip(item.pip) : ''}${item.tag ? `<span class="m-tag">${item.tag}</span>` : ''}${count}${item.key ? `<kbd class="m-kbd">${item.key}</kbd>` : ''}`;
      return `<button class="m-nav-row${item.key ? ' has-key' : ''}${s.hoverRow === item.id ? ' is-hover' : ''}" data-act="${act}" data-dom="${key}" data-id="${item.id}" ${here ? 'aria-current="page"' : ''}>${ico(item.icon)}<span class="lbl">${item.label}</span>${trail}</button>`;
    }).join('');
    return label + rows;
  }).join('');
}
function setupCard(s) {
  const done = s.setupDone, total = SETUP_STEPS.length, complete = done.length >= total;
  const next = SETUP_STEPS.find((step) => !done.includes(step.id));
  const fx = s.fx && s.fx.setupClass ? ` ${s.fx.setupClass}` : '';
  const steps = SETUP_STEPS.map((step) => {
    const isDone = done.includes(step.id), isNext = next && next.id === step.id;
    return `<div class="m-step${isDone ? ' is-done' : ''}${isNext ? ' is-next' : ''}${s.justDone === step.id ? ' just-done' : ''}">
      <span class="ck">${isDone ? ico('check') : ''}</span><span class="ttl">${step.title}</span>
      ${isNext ? `<span class="sub">${step.sub}</span>${step.act ? `<button class="m-btn m-btn--primary m-btn--sm act" data-act="setup-step" data-id="${step.id}">${step.act}</button>` : ''}` : complete ? '' : `<span class="sub">${isDone && step.id === 'wiki' ? 'Indexing…' : isDone ? 'Done' : step.sub}</span>`}
    </div>`;
  }).join('');
  if (complete) return `<section class="m-setup is-complete${fx}" aria-label="Get set up">
    <div class="m-setup-head">${ring(total, total)}<b>You’re set up</b><small>${total} of ${total}</small></div>
    <p class="m-setup-lead">Every step is done. This card leaves when you close it, and it will not come back on its own.</p>
    ${steps}
    <div class="m-setup-foot"><span>Reopen any time from the bar</span><button class="m-btn m-btn--primary m-btn--sm" data-act="setup-finish">Done</button></div>
  </section>`;
  return `<section class="m-setup${fx}" aria-label="Get set up">
    <button class="m-setup-head" data-act="setup" aria-expanded="true" title="Fold into the rail">${ring(done.length, total)}<b>Welcome to HQ</b><small>${done.length} of ${total}</small>${ico('chevD', 'sm')}</button>
    <p class="m-setup-lead">Design, Social, Work and Wiki in one place. Five steps to make it yours.</p>
    ${steps}
    <div class="m-setup-foot"><span>Reopen from the bar: “Get set up”</span><button class="m-link" data-act="setup-hide">Hide</button></div>
  </section>`;
}
function panelInner(key, s, { peek = false } = {}) {
  const tree = NAV[key];
  const isSettings = key === 'settings';
  const current = isSettings ? s.settings : s.domain === key ? s.sections[key] : null;
  const dom = isSettings ? null : domainInfo(s, key);
  const here = crumbs(Object.assign({}, s, { settings: null, trail: null }));
  const head = `<div class="m-panel-head"><span class="m-panel-title">${tree.title}</span>${isSettings
    ? `<button class="m-iconbtn" data-act="settings-close" title="Close Settings (Esc)" aria-label="Close Settings">${ico('x', 'sm')}</button>`
    : peek ? `<span class="m-keys">${modKeys(s, String(ORDER.indexOf(key) + 1))}</span>`
    : `<button class="m-iconbtn" data-act="panel" title="Collapse navigator" aria-label="Collapse navigator">${ico('chevLL', 'sm')}</button>`}</div>`;
  const ret = isSettings ? `<button class="m-return" data-act="settings-close">${ico('back', 'sm')}<span>Back to ${here[0]} · ${here[here.length - 1]}</span>${kbd('Esc')}</button>` : '';
  const peekSum = peek ? `<div class="m-peek-sum">${pip(dom.tone)}<span>${dom.status} · ${dom.summary}</span></div>` : '';
  const scope = tree.scope ? `<span class="m-scope-label m-eyebrow">${tree.scope.label}</span><button class="m-scope" data-act="scope" data-dom="${key}" aria-haspopup="dialog" aria-expanded="${s.pop === 'scope' && !peek}">${tree.scope.avatar ? `<span class="m-avatar">${s.project ? tree.scope.avatar : 'LP'}</span>` : `<span class="m-avatar">${ico('grid', 'sm')}</span>`}<span class="name">${key === 'design' && !s.project ? 'Local projects' : tree.scope.name}</span>${ico('select', 'sm')}</button>` : '';
  const field = tree.field ? `<div class="m-field">${ico('search', 'sm')}<span>${tree.field}</span>${kbd('/')}</div>` : '';
  const showSetup = !peek && !isSettings && s.setup === 'open';
  const list = `<nav class="m-nav${showSetup ? ' has-setup' : ''}" aria-label="${tree.title}">${navList(key, current, s, { act: isSettings ? 'settings-cat' : 'section' })}</nav>`;
  const footData = s.offline === key ? { tone: OFFLINE.tone, text: OFFLINE.foot, link: OFFLINE.link, act: 'retry' } : tree.foot;
  const foot = footData ? `<div class="m-panel-foot">${pip(footData.tone)}<span class="txt">${footData.text}</span>${footData.link ? `<button class="m-link" data-act="${footData.act || 'foot-link'}" data-dom="${key}">${footData.link}</button>` : ''}</div>` : '';
  return head + ret + peekSum + scope + field + list + (showSetup ? setupCard(s) : '') + foot;
}
function panel(s) {
  const key = s.settings ? 'settings' : s.domain;
  return `<aside class="m-panel${s.hoverPanel ? ' is-hover' : ''}${s.fx && s.fx.panelClass ? ` ${s.fx.panelClass}` : ''}" aria-label="${NAV[key].title} navigation">${panelInner(key, s)}</aside>`;
}

/* ---------- Page bodies (representative content; the pages themselves belong to the domain lanes) ---------- */
const cap = (cls = '') => `<div class="cap ${cls}"><div class="bar"><i></i><i></i><i></i></div><i class="hero"></i><i class="line"></i><i class="line s"></i><div class="row"><i></i><i></i><i></i></div></div>`;
const art = (name, tag, x, y, w, h, opts = {}) => `<div class="m-art${opts.selected ? ' is-selected' : ''}"${vars({ '--x': `${x}px`, '--y': `${y}px`, '--w': `${w}px`, '--h': `${h}px` })}><span class="m-art-name">${name}<span class="m-tag">${tag}</span></span><div data-hq-content="captured">${cap(opts.dark ? 'dark' : '')}</div></div>`;
const tool = (icon, title) => `<button class="m-iconbtn" title="${title}" aria-label="${title}">${ico(icon)}</button>`;
const li = (icon, title, sub, end = '') => `<div class="m-li"><span class="tile">${ico(icon)}</span><span class="who"><b>${title}</b><span>${sub}</span></span>${end}</div>`;
const wcard = (title, tags) => `<div class="m-wcard"><b>${title}</b><div class="tags">${tags.map((t) => `<span class="m-tag${t[1] ? ` m-tag--${t[1]}` : ''}">${t[0]}</span>`).join('')}</div></div>`;
const skel = (...widths) => widths.map((w) => `<span class="m-skel m-w-${w}"></span>`).join('');

const BODIES = {
  'design:canvas': () => ({
    title: 'Canvas', sub: 'Autumn launch · 5 items',
    tools: `${tool('undo', 'Undo')}${tool('redo', 'Redo')}<span class="m-vsep"></span>${tool('plus', 'Add item')}${tool('design', 'Artboards')}<span class="m-vsep"></span>${tool('zoomOut', 'Zoom out')}<span class="m-count m-zoom">100%</span>${tool('zoomIn', 'Zoom in')}${tool('fit', 'Fit all')}`,
    body: `<div class="m-canvas">
      ${art('Home · v3', '1440', 56, 64, 300, 196, { selected: true })}${art('Home · v2', '1440', 396, 64, 300, 196)}
      ${art('Pricing · v1', '1440', 56, 320, 300, 196)}${art('Checkout', '390', 396, 320, 118, 236)}${art('Menu', '390', 546, 320, 118, 236, { dark: true })}
      <div class="m-canvas-chip">${pip('success')}<span>Saved</span><span class="m-count">5 items</span></div>
    </div>`,
  }),
  'design:compare': (s) => {
    const view = viewOf(s);
    const col = (name, when, cls, extra = '') => `<div class="m-cmp-col"><div class="m-cmp-head"><b>${name}</b><span class="m-count">${when}</span>${extra}</div><div class="m-cmp-shot" data-hq-content="captured">${cap(cls)}</div></div>`;
    return { title: 'Compare', sub: 'Home · 3 versions',
      tools: `${tool('link', 'Scroll together')}<span class="m-vsep"></span>${tool('zoomOut', 'Zoom out')}<span class="m-count m-zoom">50%</span>${tool('zoomIn', 'Zoom in')}`,
      body: `<div class="m-compare" data-view="${view}">
        ${col('Home · v1', 'Nov 12', 'v1')}${col('Home · v2', 'Nov 21', 'v2')}${col('Home · v3', 'Nov 28', '', '<span class="m-tag m-tag--info">Latest</span>')}
        <div class="m-cmp-foot">${pip('info')}<span>2 regions changed between v2 and v3. Captures keep their own colors in every theme.</span></div>
      </div>` };
  },
  'design:projects': (s) => s.project ? null : ({
    title: 'Projects', sub: 'On this device',
    tools: `<button class="m-btn m-btn--sm">${ico('folder', 'sm')}Choose projects folder</button>`,
    body: `<div class="m-empty"><span class="glyph">${ico('folder', 'lg')}</span><h2>No projects yet</h2>
      <p>Create a project to collect captures of your pages and screens, compare versions and ask for changes.</p>
      <div class="acts"><button class="m-btn m-btn--primary">${ico('plus', 'sm')}New project</button><button class="m-btn">Open the sample project</button></div></div>`,
  }),
  'social:overview': () => ({
    title: 'Overview', sub: 'All brands',
    tools: `<button class="m-btn m-btn--primary m-btn--sm">${ico('plus', 'sm')}New draft</button>`,
    body: `<div class="m-page"><div class="m-grid2">
      <div class="m-card"><div class="m-card-head">Upcoming<button class="m-link">Calendar</button></div>
        ${li('pen', 'Spring market open day', 'Atlas Weekend Market · planned Mon 7 Dec', '<span class="m-tag">General</span>')}
        ${li('pen', 'Autumn blend tasting notes', 'Larkspur Tea Co. · planned Thu 10 Dec', '<span class="m-tag">LinkedIn</span>')}
        ${li('pen', 'Steeping times thread', 'Larkspur Tea Co. · draft, no date')}</div>
      <div class="m-card"><div class="m-card-head">Needs attention<span class="m-count">2</span></div>
        ${li('alert', 'SEO workbench', 'Nov 17 · Packet 1 has no sources. Add one and run again.', status('danger', 'Failed'))}
        ${li('clock', 'Forum opportunities', 'Nov 16 · Service restarted before completion.', status('warning', 'Interrupted'))}</div>
      <div class="m-card"><div class="m-card-head">Latest runs<button class="m-link">All runs</button></div>
        ${li('flask', 'Hook studio', 'Larkspur Tea Co.', status('info', 'Queued'))}
        ${li('flask', 'Caption preview', 'Atlas Weekend Market', status('info', 'Running'))}
        ${li('flask', 'Signal inbox', 'Example data', status('success', 'Succeeded'))}</div>
      <div class="m-card"><div class="m-card-head">Linked across HQ<span class="m-count">2 links</span></div>
        ${li('link', 'Sing at the winter fair', 'Work card · from “Steeping times thread”', '<button class="m-btn m-btn--sm" data-act="follow">Open</button>')}
        ${li('link', 'Plan the cupping hour', 'Work card · from “Steeping times thread”', status('danger', 'Missing'))}</div>
    </div></div>`,
  }),
  'work:board': () => ({
    title: 'Status board', sub: '14 cards · showing all planning',
    tools: `<button class="m-btn m-btn--sm">${ico('plus', 'sm')}Capture to Inbox ${kbd('N')}</button>${tool('filter', 'Filter')}${tool('search', 'Search planning')}`,
    body: `<div class="m-board">
      <div class="m-col"><div class="m-col-head">${pip('neutral')}Inbox<span class="m-count">2</span></div>${wcard('Order tea tins for the stall', [['Captured']])}${wcard('Postcards for the winter fair', [['Captured']])}</div>
      <div class="m-col"><div class="m-col-head">${pip('warning')}Considering<span class="m-count">3</span></div>${wcard('Draft the spring market stall list', [['Exploring', 'info'], ['Later'], ['Q2 2027']])}${wcard('Sketch next year’s vegetable beds', [['Later'], ['Garden']])}${wcard('Plan a stargazing night', [['Exploring', 'info'], ['Someday']])}</div>
      <div class="m-col"><div class="m-col-head">${pip('info')}Next<span class="m-count">4</span></div>${wcard('Learn three bread recipes', [['Want', 'success'], ['Soon'], ['Kitchen']])}${wcard('Sing at the winter fair', [['Want', 'success'], ['Now'], ['Dec 3 · 6 PM']])}${wcard('Walk the coastal path end to end', [['Want', 'success'], ['Jun 2027']])}${wcard('Return the seed-swap tray', [['Need', 'warning'], ['Overdue · Nov 29', 'danger']])}</div>
      <div class="m-col"><div class="m-col-head">${pip('success')}Active<span class="m-count">2</span></div>${wcard('Repaint the garden shed', [['Need', 'warning'], ['Now'], ['Dec 4']])}${wcard('Finish the patchwork quilt', [['Want', 'success'], ['Now'], ['Home']])}</div>
    </div>`,
  }),
  'wiki:home': () => ({
    title: 'Home', sub: 'Field Notes and Shop Handbook',
    tools: tool('history', 'Recently viewed'),
    body: `<div class="m-page"><div class="m-grid2">
      <div class="m-card"><div class="m-card-head">Field Notes${status('success', 'Ready')}</div>${li('wiki', '9 pages', 'Updated 3 days ago', '<button class="m-btn m-btn--sm">Browse topics</button>')}</div>
      <div class="m-card"><div class="m-card-head">Shop Handbook${status('neutral', 'Indexing')}</div>${li('wiki', '4 pages', 'Building the search index', '<button class="m-btn m-btn--sm">Details</button>')}</div>
    </div></div>`,
  }),
};
function pageBody(s) {
  if (s.settings) return settingsBody(s);
  const id = s.sections[s.domain];
  const made = BODIES[`${s.domain}:${id}`] && BODIES[`${s.domain}:${id}`](s);
  if (made) return made;
  const found = findItem(s.domain, id);
  const title = found ? found.item.label : id;
  const view = viewsOf(s) ? viewsOf(s).find(([key]) => key === viewOf(s))[1] : '';
  /* Scope words, not the domain's name: next to view tabs a bare "Design" would read as one more tab. */
  const count = found && found.item.count ? ` · ${found.item.count} ${found.item.label.toLowerCase()}` : '';
  const sub = s.domain === 'design' ? `${s.project === false ? 'Local projects' : NAV.design.scope.name}${count}` : '';
  return { title, sub, tools: '', body: `<div class="m-ph"><h2>${title}${view ? ` · ${view}` : ''}</h2><p>Section content belongs to the ${NAV[s.domain].title} lanes. The shell gives it this sheet: one head row for the title, the section’s views and its tools, and the whole body below.</p>${skel(72, 58, 64)}</div>` };
}

/* ---------- Settings bodies ---------- */
const srow = (icon, name, tone, label, rest, detail, when, opts = {}) => `<div class="m-srow${opts.target ? ' is-target' : ''}"><span class="tile">${ico(icon)}</span><span class="who"><span class="l1">${name}${status(tone, label, rest)}</span><span class="l2">${detail}</span></span><span class="when">${when}</span><button class="m-btn m-btn--sm" data-act="settings-cat" data-id="${opts.to || 'services'}">${opts.act || 'Manage'}</button></div>`;
/* A theme tile is a real token scope: it carries data-theme (and a palette), so it previews the roles themselves. */
const tileLayer = (dark, paletteId, split) => `<span class="m-tile-layer${split ? ' split' : ''}" data-theme="${dark ? 'dark' : 'light'}"${dark ? ` data-palette="${paletteId}"` : ''}><span class="r"><i></i><i></i><i></i></span><span class="p"><i></i><i></i><i></i><i></i></span><span class="s"><b></b><u></u><u></u><em></em></span></span>`;
function settingsBody(s) {
  const { theme, palette: paletteId, appearance, motion } = ui(s);
  const colors = PRESETS[paletteId].colors;
  const isDark = theme === 'dark';
  if (s.settings === 'appearance') {
    /* Contrast is computed from the palette (WCAG 2.x relative luminance), never typed in. */
    const lum = (hex) => { const n = parseInt(hex.slice(1), 16); const f = (v) => { const c = v / 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f((n >> 16) & 255) + 0.7152 * f((n >> 8) & 255) + 0.0722 * f(n & 255); };
    const ratio = (a, b) => { const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x); return (hi + 0.05) / (lo + 0.05); };
    let lowPairs = 0;
    const role = (key, label, fg, bg, opts = {}) => {
      const r = ratio(fg, bg), low = r < 4.5; if (low) lowPairs += 1;
      const ctr = low ? `Low contrast ${r.toFixed(1)}:1 · needs 4.5:1` : `${r.toFixed(1)}:1`;
      return `<div class="m-role"><span class="sw${opts.value ? ' is-custom' : ''}" data-theme="dark" data-palette="${paletteId}" data-role="${key}"${vars({ '--sw': opts.value })}></span><span>${label}${opts.edited ? ' <span class="edited">· Edited</span>' : ''}</span><span class="hex">${opts.value || colors[key]}</span><span class="ctr${low ? ' low' : ''}" title="${opts.pair}">${ctr}</span>${opts.edited ? '<button class="m-link">Reset</button>' : '<span></span>'}</div>`;
    };
    const mutedEdit = '#A89F95';
    const roles = {
      bg: role('canvas', 'Window background', colors.text, colors.canvas, { pair: 'Text on the window background' }) + role('surface', 'Working surface', colors.text, colors.surface, { pair: 'Text on the working surface' }) + role('raised', 'Panels and cards', colors.text, colors.raised, { pair: 'Text on panels and cards' }),
      act: role('accent', 'Primary button', colors.onAccent, colors.accent, { edited: true, pair: 'Button label on the primary button' }) + role('control', 'Secondary button', colors.text, colors.control, { pair: 'Text on the secondary button' }),
      sel: role('selected', 'Selected fill', colors.selectedText, colors.selected, { pair: 'Selected text on the selected fill' }) + role('muted', 'Secondary text', mutedEdit, colors.raised, { edited: true, value: mutedEdit, pair: 'Secondary text on panels and cards' }),
    };
    const motions = [['system', 'Follow system'], ['full', 'Full'], ['reduced', 'Reduced']];
    return { title: 'Appearance', sub: 'Theme, motion and dark palette', tools: '', body: `<div class="m-set"><div class="m-set-in wide">
      <div class="m-set-pair">
      <div class="m-card m-set-sec"><h3>Color theme</h3><p>System follows your device. The change cross-fades in 160 ms; captures keep their own colors.</p>
        <div class="m-tiles" role="radiogroup" aria-label="Color theme">
          ${[['light', 'Light', ''], ['dark', 'Dark', PRESETS[paletteId].name], ['system', 'System', `Following your device: ${isDark ? 'Dark' : 'Light'}`]].map(([v, l, note]) => `<button class="m-tile" role="radio" data-act="theme" data-id="${v}" aria-checked="${appearance === v}"><span class="m-tile-art">${v === 'dark' ? tileLayer(true, paletteId) : v === 'light' ? tileLayer(false) : tileLayer(false) + tileLayer(true, paletteId, true)}</span><span class="m-tile-copy">${l}<small>${note || 'Standard light colors'}</small></span></button>`).join('')}
        </div></div>
      <div class="m-card m-set-sec"><h3>Motion</h3><p>Reduced keeps every change of state and removes the movement: sheets, panels and the bar swap in place.</p>
        <div class="m-seg m-seg--wide" role="radiogroup" aria-label="Motion">${motions.map(([v, l]) => `<button role="radio" data-act="motion" data-id="${v}" aria-checked="${motion === v}">${l}</button>`).join('')}</div>
        <p class="m-hint">${pip('neutral')}<span>Your device asks for full motion right now. Saved on this device at once.</span></p></div>
      </div>
      <div class="m-card m-set-sec"><h3>Dark palette</h3><p>Used whenever HQ is dark. Same buttons and selection everywhere; only the colors change.${isDark ? '' : ' HQ is light right now, so this is a preview.'}</p>
        <div class="m-pcards" role="radiogroup" aria-label="Dark palette">
          ${PALETTE_IDS.map((id) => `<button class="m-pcard" role="radio" data-act="palette-set" data-id="${id}" aria-checked="${id === paletteId}"><span class="m-swatches" data-theme="dark" data-palette="${id}"><i data-role="canvas"></i><i data-role="surface"></i><i data-role="selected"></i><i data-role="accent"></i><i data-role="text"></i></span><b>${PRESETS[id].name}</b><small>${id === paletteId ? 'Selected · 2 colors edited' : PRESETS[id].description}</small></button>`).join('')}
        </div>
        <div class="m-editor">
          <div class="m-roles">
            <h4 class="m-eyebrow">Backgrounds</h4>
            ${roles.bg}
            <h4 class="m-eyebrow">Buttons and accent</h4>
            ${roles.act}
            <h4 class="m-eyebrow">Selection and text</h4>
            ${roles.sel}
          </div>
          <div class="m-preview" data-hq-token-scope data-theme="dark" data-palette="${paletteId}" inert>
            <div class="m-preview-top"><span class="r"><i></i><i></i><i></i></span><span class="p"><span class="on">Canvas</span><span>Compare</span><span>Taste</span></span>
              <span class="s"><b>Review</b><small>Secondary text and metadata</small><span class="acts"><span class="m-btn m-btn--primary m-btn--sm">Primary</span><span class="m-btn m-btn--sm">Secondary</span></span><a>Accent text</a></span></div>
            <div class="m-preview-foot">${pip(lowPairs ? 'warning' : 'success')}<span>Live preview · ${lowPairs ? `${lowPairs} pair${lowPairs === 1 ? '' : 's'} below 4.5:1` : 'every pair passes 4.5:1'}</span></div>
          </div>
        </div></div>
    </div></div>` };
  }
  if (s.settings === 'updates') {
    return { title: 'Updates', sub: 'Installed version and the next one', tools: `<button class="m-btn m-btn--sm" data-act="recheck">${ico('refresh', 'sm')}Check for updates</button>`, body: `<div class="m-set"><div class="m-set-in">
      <div class="m-card m-set-sec"><h3>Installed</h3>
        <dl class="m-idgrid"><dt>Version</dt><dd><b>HQ 0.14.2</b></dd><dt>Channel</dt><dd>Stable</dd><dt>Source revision</dt><dd class="m-mono m-rev">4f9c2e7a1bd0835c6e94a17f02b6dd3c58e1a7f4</dd><dt>Last checked</dt><dd>Today, 10:42 AM EST</dd></dl></div>
      <div class="m-card m-set-sec"><h3>HQ 0.15.0 is available</h3><p>Published Nov 28, 2026 · 96.4 MB. You can keep working; nothing installs until you choose it.</p>
        <div class="m-pipe" role="list" aria-label="Update progress">
          <span class="m-pipe-step done" role="listitem"><span class="dot">${ico('check')}</span>Found</span>
          <span class="m-pipe-step now" role="listitem"><span class="dot">2</span>Downloading</span>
          <span class="m-pipe-step" role="listitem"><span class="dot">3</span>Verify</span>
          <span class="m-pipe-step" role="listitem"><span class="dot">4</span>Ready</span>
          <span class="m-pipe-step" role="listitem"><span class="dot">5</span>Next launch</span>
        </div>
        <div class="m-prog"><div class="m-prog-top">Downloading update<span class="m-mono">38.2 of 96.4 MB</span><button class="m-btn m-btn--sm">Cancel download</button></div><div class="m-prog-bar" role="progressbar" aria-valuenow="40" aria-valuemin="0" aria-valuemax="100"><i></i></div></div></div>
      <div class="m-card m-set-sec"><h3>Preferences</h3>
        <div class="m-check is-first"><span class="m-switch on" role="switch" aria-checked="true" tabindex="0"><i></i></span><span><b>Check for updates automatically</b><span>HQ looks once a day and tells you here. Saved at once.</span></span></div>
        <div class="m-check"><span class="m-switch" role="switch" aria-checked="false" tabindex="0"><i></i></span><span><b>Download updates in the background</b><span>A download never installs by itself.</span></span></div></div>
      <div class="m-note m-note--warning">${ico('alert')}<span>On macOS, an ad-hoc signed update may ask for Keychain access again after it installs.</span></div>
    </div></div>` };
  }
  if (s.settings !== 'overview') {
    const label = findItem('settings', s.settings).item.label;
    return { title: label, sub: 'Data sources', tools: '', body: `<div class="m-set"><div class="m-set-in"><div class="m-card m-set-sec"><h3>${label}</h3><p>Rows, inline forms and reasons stay as they are today (docs/ui-map/settings-data-sources.md); only the page frame changes.</p></div>
      <div class="m-card">${srow('social', 'Social', 'info', 'Sample data', 'not set up', 'Add an address to use the Social service.', '', { target: s.settings === 'services', act: 'Set up' })}${srow('work', 'Work', 'info', 'Sample data', 'not set up', 'Add an address to use the Work service.', '', { act: 'Set up' })}</div></div></div>` };
  }
  const done = s.setupDone.length, total = SETUP_STEPS.length;
  return { title: 'Overview', sub: 'Where HQ gets its data', tools: `<button class="m-btn m-btn--sm" data-act="recheck">${ico('refresh', 'sm')}Recheck all</button>`, body: `<div class="m-set"><div class="m-set-in">
    <div class="m-card m-meter"><span class="m-meter-bars" aria-hidden="true"><i class="info"></i><i class="info"></i><i class="busy"></i><i></i><i></i></span><span><b>0 of 5 connected</b> <span>· 2 on sample data · 1 indexing · 2 not set up</span></span></div>
    <div class="m-card">
      ${srow('social', 'Social', 'info', 'Sample data', 'not set up', 'Showing sample data kept in this window. Add an address to use the Social service.', 'not checked', { act: 'Set up' })}
      ${srow('work', 'Work', 'info', 'Sample data', 'not set up', 'Showing sample data kept in this window. Add an address to use the Work service.', 'not checked', { act: 'Set up' })}
      ${srow('wiki', 'Local Wiki', 'busy', 'Indexing', '9 of 13 pages', 'Building the search index. It updates here when finished.', '10:42 AM', { to: 'wiki' })}
      ${srow('folder', 'Project sources', 'neutral', 'Not set up', '', 'Enroll a local projects folder, a gallery or Jones projects.', '—', { to: 'projects', act: 'Set up' })}
      ${srow('message', 'Jones requests', 'neutral', 'Not set up', '', 'Save a Jones connection to prepare change requests.', '—', { to: 'projects', act: 'Set up' })}
    </div>
    <div class="m-card m-srow m-srow--solo"><span class="tile">${ring(done, total)}</span><span class="who"><span class="l1">Getting started</span><span class="l2">${done} of ${total} steps done. The card docks in the navigator and never covers a page.</span></span><button class="m-btn m-btn--sm" data-act="setup-open">Show</button></div>
    <div class="m-note">${ico('info')}<span>These are data sources, not device, SSH or environment connections. The pip on each rail icon shows the same status everywhere.</span></div>
  </div></div>` };
}

/* ---------- Sheets ---------- */
function sheet(s) {
  const page = pageBody(s);
  const fx = s.fx || {};
  const isDesign = !s.settings && s.domain === 'design';
  const dom = s.settings ? null : domainInfo(s, s.domain);
  const list = viewsOf(s), view = viewOf(s);
  const tabs = !list ? '' : s.narrow
    ? `<button class="m-btn m-btn--sm m-viewmenu" data-act="view-menu" aria-haspopup="menu">${list.find(([id]) => id === view)[1]}${ico('chevD', 'sm')}</button>`
    : `<div class="m-tabs" role="tablist" aria-label="${page.title} views">${list.map(([id, label]) => `<button class="m-tab" role="tab" data-act="view" data-id="${id}" aria-selected="${id === view}">${label}</button>`).join('')}</div>`;
  /* A domain's status lives in the navigator foot. When the navigator is out of view the words ride here instead. */
  const headStatus = dom && (s.panel === 'closed' || s.narrow) ? status(dom.tone, dom.status) : '';
  const cats = s.narrow && s.settings ? `<div class="m-catstrip">${NAV.settings.groups.flatMap((g) => g.items).map((item) => `<button class="m-nav-row" data-act="settings-cat" data-id="${item.id}" ${item.id === s.settings ? 'aria-current="page"' : ''}>${ico(item.icon)}<span class="lbl">${item.label}</span></button>`).join('')}</div>` : '';
  const banner = dom && s.offline === s.domain ? `<div class="m-banner" role="status">${pip('danger')}<span><b>Can’t reach the Work service.</b> Showing what loaded at 10:42 AM. New cards and edits are paused until it answers.</span><button class="m-btn m-btn--sm" data-act="retry">Retry</button><button class="m-btn m-btn--ghost m-btn--sm" data-act="foot-link" data-dom="work">Open Settings</button></div>` : '';
  const toast = s.toast ? `<div class="m-toast${fx.toastClass ? ` ${fx.toastClass}` : ''}" role="status">${pip(s.toast.tone || 'success')}<span>${s.toast.title}${s.toast.sub ? `<small>${s.toast.sub}</small>` : ''}</span><button class="m-btn m-btn--ghost m-btn--sm" data-act="toast-close">${s.toast.undo ? 'Undo' : 'Dismiss'}</button></div>` : '';
  return `<main class="m-sheet m-sheet-main${fx.sheetClass ? ` ${fx.sheetClass}` : ''}" id="hq-content" tabindex="-1">
    <div class="m-sheet-head${isDesign ? ' m-tabrow' : ''}"${isDesign ? ' role="toolbar" aria-label="Design views and tools"' : ''}>${s.narrow && s.settings ? `<button class="m-iconbtn" data-act="settings-close" title="Back" aria-label="Back">${ico('back')}</button>` : ''}<h1 class="m-sheet-title">${page.title}</h1>${tabs}<span class="m-sheet-sub">${page.sub || ''}</span>${headStatus}<span class="m-sheet-tools">${page.tools || ''}</span></div>
    ${cats}${banner}<div class="m-sheet-body${fx.bodyClass ? ` ${fx.bodyClass}` : ''}">${page.body}${toast}</div>
  </main>`;
}
function companion(s) {
  return `<aside class="m-sheet m-companion" aria-label="Inspector">
    <div class="m-sheet-head"><h2 class="m-sheet-title">Inspector</h2><span class="m-sheet-sub">Home · v3</span><span class="m-sheet-tools"><button class="m-iconbtn" data-act="companion" title="Close inspector" aria-label="Close inspector">${ico('x', 'sm')}</button></span></div>
    <div class="m-sheet-body m-comp-body">
      <dl class="m-facts"><dt>Source</dt><dd>larkspur-site / home</dd><dt>Captured</dt><dd>Nov 28, 2026 · 2:14 PM</dd><dt>Viewport</dt><dd class="m-mono">1440 × 900</dd><dt>Version</dt><dd>v3 of 3</dd><dt>Frame</dt><dd class="m-mono">x 56 · y 64 · 300 × 196</dd></dl>
      <div class="m-comp-sec"><h4 class="m-eyebrow">Annotations</h4>${li('note', 'Hero copy runs long', 'Pinned at 412, 96 · open')}${li('note', 'Check the footer contrast', 'Pinned at 88, 804 · open')}</div>
      <div class="m-comp-sec"><h4 class="m-eyebrow">Colors</h4><p class="m-comp-note">Light chrome; this capture keeps its own colors.</p></div>
    </div></aside>`;
}

/* ---------- The bar: palette model and markup ---------- */
function mark(title, q) {
  if (!q) return title;
  const at = title.toLowerCase().indexOf(q);
  return at < 0 ? title : `${title.slice(0, at)}<mark>${title.slice(at, at + q.length)}</mark>${title.slice(at + q.length)}`;
}
function paletteModel(s) {
  const p = s.palette, q = (p.query || '').trim().toLowerCase();
  const mod = s.os === 'mac' ? '⌘' : 'Ctrl';
  if (p.page === 'dark-palette') {
    const current = ui(s).palette;
    return { page: 'Dark palette', placeholder: 'Choose a palette…', scopes: null, groups: [{ label: 'Arrow keys preview live · Enter keeps it', rows: PALETTE_IDS.map((id) => ({ swatch: id, title: PRESETS[id].name, detail: PRESETS[id].description, tag: id === current ? 'Current' : '', act: { t: 'palette-set', id } })) }],
      hints: [['↑', '↓', 'preview'], ['↵', 'apply'], ['⌫', 'back']] };
  }
  if (p.page === 'shortcuts') {
    return { page: 'Keyboard shortcuts', placeholder: 'Filter shortcuts…', scopes: null, groups: [{ label: 'Everywhere in HQ', rows: SHORTCUTS.filter(([title]) => title.toLowerCase().includes(q)).map(([title, keys]) => ({ icon: 'keyboard', title, keys: keys.map((k) => (k === 'mod' ? mod : k)), act: { t: 'none' } })) }],
      hints: [['⌫', 'back'], ['esc', 'close']] };
  }
  const here = crumbs(Object.assign({}, s, { trail: null }));
  const leaf = here[here.length - 1];
  const recents = [
    { icon: 'design', title: 'Autumn launch · Canvas', detail: 'Design · 2 min ago', scope: 'design', act: { t: 'go', domain: 'design', section: 'canvas' } },
    { icon: 'card', title: 'Sing at the winter fair', detail: 'Work card · Next', scope: 'work', act: { t: 'go', domain: 'work', section: 'board', follow: true } },
    { icon: 'pen', title: 'Steeping times thread', detail: 'Social draft · Larkspur Tea Co.', scope: 'social', act: { t: 'go', domain: 'social', section: 'library', follow: true } },
    { icon: 'page', title: 'Market stall checklist', detail: 'Wiki page · Field Notes', scope: 'wiki', act: { t: 'go', domain: 'wiki', section: 'p1', follow: true } },
  ];
  /* A module's commands arrive as rows registered for the current section, named for where they run. */
  const inspector = { icon: 'inspector', title: `${s.companion ? 'Hide' : 'Show'} inspector`, detail: 'Design', keys: [mod, '⇧', '\\'], scope: 'actions', act: { t: 'companion' } };
  const views = (viewsOf(s) || []).map(([id, label]) => ({ icon: 'compare', title: `View: ${label}`, detail: leaf, tag: id === viewOf(s) ? 'Current' : '', scope: 'actions', act: { t: 'view', id } }));
  const context = s.settings ? [] : s.domain === 'design' && s.sections.design === 'canvas'
    ? [{ icon: 'plus', title: 'Add item to canvas…', detail: 'Canvas', scope: 'actions', act: { t: 'toast', title: 'Canvas: Add item', sub: 'Section commands run in place.' } },
       { icon: 'fit', title: 'Fit all', detail: 'Canvas', scope: 'actions', act: { t: 'toast', title: 'Canvas: Fit all' } }, inspector]
    : views.concat([{ icon: 'plus', title: s.domain === 'work' ? 'Capture to Inbox…' : s.domain === 'social' ? 'New draft…' : s.domain === 'design' ? 'New request…' : 'Search the Wiki…', detail: leaf, scope: 'actions', act: { t: 'toast', title: 'Section command', sub: 'Runs in the current section.' } }])
      .concat(s.domain === 'design' ? [inspector] : []);
  const actions = context.concat([
    { icon: 'folder', title: 'Switch project…', detail: 'Design only', scope: 'actions', more: true, act: { t: 'scope' } },
    { icon: 'panel', title: `${s.panel === 'open' ? 'Hide' : 'Show'} navigator`, detail: 'View', keys: [mod, '\\'], scope: 'actions', act: { t: 'panel' } },
    { icon: 'contrast', title: 'Dark palette…', detail: 'Appearance', scope: 'actions', more: true, act: { t: 'page', page: 'dark-palette' } },
    { icon: 'sun', title: 'Light', detail: 'Appearance', scope: 'actions', act: { t: 'theme', id: 'light' } },
    { icon: 'moon', title: 'Dark', detail: 'Appearance', scope: 'actions', act: { t: 'theme', id: 'dark' } },
    { icon: 'monitor', title: 'Follow system', detail: 'Appearance', scope: 'actions', act: { t: 'theme', id: 'system' } },
    { icon: 'flag', title: 'Get set up', detail: 'Help', scope: 'actions', act: { t: 'setup-open' } },
    { icon: 'keyboard', title: 'Keyboard shortcuts…', detail: 'Help', keys: ['?'], scope: 'actions', more: true, act: { t: 'page', page: 'shortcuts' } },
  ]);
  const goto = DOMAINS.map((item, i) => { const d = domainInfo(s, item.id); return { icon: d.icon, title: d.label, detail: d.status, keys: [mod, String(i + 1)], tag: !s.settings && d.id === s.domain ? 'Current' : '', scope: 'goto', domain: d.id, act: { t: 'go', domain: d.id } }; })
    .concat([{ icon: 'settings', title: 'Settings', detail: 'Data sources, appearance, updates', keys: [mod, ','], tag: s.settings ? 'Current' : '', scope: 'goto', act: { t: 'settings', id: 'overview' } }]);
  const sections = [];
  for (const dom of [s.domain].concat(DOMAINS.map((d) => d.id).filter((id) => id !== s.domain))) {
    for (const group of NAV[dom].groups) for (const item of group.items) {
      if (dom === 'wiki' && item.id.startsWith('p')) continue;
      sections.push({ icon: item.icon, title: item.label, detail: `${NAV[dom].title}${group.label && dom === 'design' ? ` · ${group.label}` : ''}`, keys: item.key && dom === s.domain ? [item.key] : null, scope: 'goto', domain: dom, act: { t: 'go', domain: dom, section: item.id } });
    }
  }
  for (const group of NAV.settings.groups) for (const item of group.items) sections.push({ icon: item.icon, title: `${item.label} settings`, detail: 'Settings', scope: 'goto', act: { t: 'settings', id: item.id } });
  let groups;
  const counts = {};
  if (!q) {
    groups = [
      { id: 'recent', label: 'Continue', rows: recents },
      { id: 'here', label: `On this page · ${leaf}`, rows: context },
      { id: 'goto', label: 'Go to', rows: goto },
      { id: 'more', label: 'Appearance and help', rows: actions.filter((a) => !context.includes(a)) },
    ];
  } else {
    const hit = (row) => row.title.toLowerCase().includes(q) || (row.detail || '').toLowerCase().includes(q) && q.length > 2;
    const rank = (rows) => rows.filter(hit).sort((a, b) => a.title.toLowerCase().indexOf(q) - b.title.toLowerCase().indexOf(q));
    const order = [s.domain].concat(DOMAINS.map((d) => d.id).filter((id) => id !== s.domain));
    groups = [
      { id: 'actions', label: 'Actions', rows: rank(actions) },
      { id: 'goto', label: 'Go to', rows: rank(goto.concat(sections)).slice(0, 6) },
    ].concat(q.length >= 2 ? order.map((dom) => ({ id: dom, label: `In ${NAV[dom].title}`, rows: ENTITIES.filter((e) => e.domain === dom && e.title.toLowerCase().includes(q)).map((e) => ({ icon: e.icon, title: e.title, detail: e.detail, scope: dom, domain: dom, act: { t: 'go', domain: dom, follow: true } })) })) : [])
      .concat(q.length >= 2 ? [{ id: 'search', label: 'Search', rows: [{ icon: 'search', title: `Search Wiki for “${p.query.trim()}”`, detail: '', scope: 'wiki', raw: true, act: { t: 'go', domain: 'wiki', section: 'home' } }] }] : []);
  }
  const scope = p.scope || 'all';
  for (const group of groups) for (const row of group.rows) { const k = row.scope === 'goto' && row.domain ? [row.scope, row.domain] : [row.scope]; for (const key of k) counts[key] = (counts[key] || 0) + 1; }
  if (scope !== 'all') groups = groups.map((g) => Object.assign({}, g, { rows: g.rows.filter((r) => r.scope === scope || (scope !== 'actions' && scope !== 'goto' && r.domain === scope)) }));
  groups = groups.filter((g) => g.rows.length);
  const total = groups.reduce((n, g) => n + g.rows.length, 0);
  return { page: null, placeholder: 'Search HQ or run a command…', groups, total, counts, q,
    scopes: [['all', 'All'], ['actions', 'Actions'], ['goto', 'Go to'], ['design', 'Design'], ['social', 'Social'], ['work', 'Work'], ['wiki', 'Wiki']],
    hints: [['↑', '↓', 'move'], ['↵', 'open'], ['⇥', 'scope'], ['esc', 'close']] };
}
const onlyFallback = (model) => model.groups.length === 1 && model.groups[0].label === 'Search';
function paletteRows(s, model) {
  const p = s.palette;
  /* Loading: commands and navigation answer at once; only the cross-domain results wait. */
  const waiting = p.status === 'searching' ? `<div class="m-pal-glabel m-eyebrow" role="status"><span>Searching Design, Social, Work and Wiki…</span></div>${[62, 48, 70].map((w) => `<div class="m-pal-row is-waiting"><span class="ico"></span>${skel(w)}</div>`).join('')}` : '';
  let index = -1;
  const shown = p.status === 'searching' ? model.groups.filter((g) => g.id === 'actions' || g.id === 'goto') : model.groups;
  const rows = shown.map((group) => `<div class="m-pal-glabel m-eyebrow" role="presentation"><span>${group.label}</span></div>` + group.rows.map((row) => {
    index++;
    const active = index === (p.active || 0);
    const lead = row.swatch ? `<span class="ico sw-pal" data-theme="dark" data-palette="${row.swatch}"><i></i></span>` : `<span class="ico">${ico(row.icon)}</span>`;
    return `<div class="m-pal-row" role="option" data-act="pal-run" data-index="${index}" aria-selected="${active}">${lead}<span class="ttl">${row.raw ? row.title : mark(row.title, model.q)}</span><span class="dtl">${row.detail || ''}</span>${row.tag ? `<span class="m-tag">${row.tag}</span>` : ''}${row.more ? ico('chevR', 'sm') : ''}${row.keys ? kbd(...row.keys) : ''}${row.act.t === 'none' ? '' : `<span class="go">${kbd('↵')}</span>`}</div>`;
  }).join('')).join('');
  const failed = p.status === 'failed' ? `<div class="m-pal-note" role="status">${ico('alert')}<span><b>Search is unavailable.</b> Commands and navigation still work. Try again in a moment.</span></div>` : '';
  const empty = `<div class="m-pal-empty"><b>Nothing in HQ matches “${p.query}”</b>Try a section name or a card title, or change scope with Tab.</div>`;
  if (p.status === 'searching') return rows + waiting;
  if (!rows) return failed + empty;
  return failed + (onlyFallback(model) ? empty : '') + rows;
}
function paletteBody(s) {
  const model = paletteModel(s), p = s.palette;
  const scopes = model.scopes ? `<div class="m-pal-scopes" role="tablist" aria-label="Scope">${model.scopes.map(([id, label]) => `<button class="m-pal-scope" role="tab" data-act="pal-scope" data-id="${id}" aria-selected="${(p.scope || 'all') === id}">${label}${model.q && id !== 'all' && model.counts[id] ? `<span class="m-count">${model.counts[id]}</span>` : ''}</button>`).join('')}<span class="m-spacer"></span><span class="m-count" role="status">${p.status === 'searching' ? 'Searching…' : model.q ? (onlyFallback(model) ? '0 results' : `${model.total} result${model.total === 1 ? '' : 's'}`) : ''}</span></div>` : '';
  return `${scopes}<div class="m-pal-list${s.fx && s.fx.listClass ? ` ${s.fx.listClass}` : ''}" role="listbox" aria-label="Commands and results">${paletteRows(s, model)}</div>
    <div class="m-pal-foot" aria-hidden="true">${model.hints.map((h) => `<span>${kbd(...h.slice(0, -1))}${h[h.length - 1]}</span>`).join('')}<span class="m-spacer"></span><span>${model.page ? '' : `${kbd('&gt;')}actions`}</span></div>`;
}
function palettePanel(s, cls = '') {
  const p = s.palette, model = paletteModel(s);
  const input = s.live
    ? `<input type="text" role="combobox" aria-expanded="true" aria-autocomplete="list" aria-label="Search HQ or run a command" placeholder="${model.placeholder}" value="${p.query || ''}" spellcheck="false" autocomplete="off">`
    : `<span class="m-pal-fake${p.query ? '' : ' is-placeholder'}">${p.query || ''}${p.query ? '<i class="caret"></i>' : `<i class="caret lead"></i>${model.placeholder}`}</span>`;
  return `<div class="m-pal ${cls}${s.fx && s.fx.palClass ? ` ${s.fx.palClass}` : ''}" role="dialog" aria-modal="true" aria-label="Command palette">
      <div class="m-pal-input">${ico('search')}${model.page ? `<span class="m-pal-page">${model.page}</span>` : ''}${input}${kbd('esc')}</div>
      <div class="m-pal-body">${paletteBody(s)}</div>
    </div>`;
}
const palette = (s) => `<div class="m-pal-layer${s.fx && s.fx.palClass ? ` ${s.fx.palClass}` : ''}" data-act="pal-close">${palettePanel(s)}</div>`;

/* ---------- Other overlays ---------- */
function peek(s) {
  const index = DOMAINS.findIndex((d) => d.id === s.peek);
  const top = 40 + 4 + index * (s.rail === 'expanded' ? 48 : 52) - 2;
  return `<div class="m-peek"${vars({ '--peek-top': `${Math.min(top, 220)}px` })} data-peek="${s.peek}" role="group" aria-label="${NAV[s.peek].title} sections">${panelInner(s.peek, s, { peek: true })}</div>`;
}
function drawer(s) {
  const key = s.settings ? 'settings' : s.domain;
  return `<div class="m-scrim" data-act="panel"></div><div class="m-drawer${s.fx && s.fx.drawerClass ? ` ${s.fx.drawerClass}` : ''}" role="dialog" aria-modal="true" aria-label="${NAV[key].title} navigation">${panelInner(key, s)}</div>`;
}
function sourcesPop(s, cls = 'm-pop--sources') {
  const row = (icon, name, tone, text, act) => `<div class="m-pop-row"><span class="m-rail-ico">${ico(icon)}</span><span class="who"><b>${name}</b><span>${text}</span></span>${pip(tone)}<button class="m-btn m-btn--ghost m-btn--sm">${act}</button></div>`;
  const work = s && s.offline === 'work' ? row('work', 'Work', 'danger', 'Can’t reach · loaded 10:42 AM', 'Retry') : row('work', 'Work', 'info', 'Sample data · not set up', 'Set up');
  return `<div class="m-pop ${cls}" role="dialog" aria-label="Data sources">
    <div class="m-pop-title m-eyebrow">Data sources</div>
    ${row('social', 'Social', 'info', 'Sample data · not set up', 'Set up')}${work}${row('wiki', 'Local Wiki', 'busy', 'Indexing 9 of 13 pages', 'Details')}
    <div class="m-pop-foot"><button class="m-link" data-act="settings">Manage in Settings</button><button class="m-btn m-btn--sm" data-act="recheck">Recheck all</button></div></div>`;
}
/* The project switcher says what a project scopes, in the place where it is switched. */
function scopePop(s, cls = 'm-pop--scope') {
  if (s.domain === 'social') return `<div class="m-pop ${cls}" role="dialog" aria-label="Switch brand">
    <div class="m-pop-title m-eyebrow">Brand</div>
    <button class="m-pop-item" aria-current="true"><span class="m-avatar">${ico('grid', 'sm')}</span><span class="who"><b>All brands</b><span>2 brands · sample data</span></span>${ico('check', 'sm')}</button>
    <button class="m-pop-item"><span class="m-avatar">LT</span><span class="who"><b>Larkspur Tea Co.</b><span>5 drafts</span></span></button>
    <button class="m-pop-item"><span class="m-avatar">AW</span><span class="who"><b>Atlas Weekend Market</b><span>3 drafts</span></span></button>
    <p class="m-pop-note">${ico('info', 'sm')}<span>A brand filters Social only. Design is scoped by project; Work and Wiki are not scoped.</span></p></div>`;
  return `<div class="m-pop ${cls}" role="dialog" aria-label="Switch project">
    <div class="m-field">${ico('search', 'sm')}<span>Find a project…</span></div>
    <div class="m-pop-title m-eyebrow">Recent projects</div>
    ${PROJECTS.map((p, i) => `<button class="m-pop-item" data-act="project" data-id="${p.id}" ${i === 0 ? 'aria-current="true"' : ''}><span class="m-avatar">${p.avatar}</span><span class="who"><b>${p.name}</b><span>${p.meta}</span></span>${i === 0 ? ico('check', 'sm') : ''}</button>`).join('')}
    <div class="m-pop-foot"><button class="m-link">${'New project…'}</button><button class="m-link" data-act="section" data-dom="design" data-id="projects">All projects</button></div>
    <p class="m-pop-note">${ico('info', 'sm')}<span>A project scopes Design only. Social is scoped by brand; Work and Wiki show everything and never change with this.</span></p></div>`;
}
function tip(s) {
  const done = s.setupDone.length, total = SETUP_STEPS.length;
  if (s.tip === 'setup') return `<span class="m-tip m-tip--setup" role="tooltip">Get set up<span class="dim">${done} of ${total} done</span></span>`;
  const i = DOMAINS.findIndex((d) => d.id === s.tip), d = domainInfo(s, s.tip);
  return `<span class="m-tip m-tip--rail"${vars({ '--tip-top': `${40 + 4 + i * 52 + 11}px` })} role="tooltip">${d.label}<span class="dim">${d.status} · ${d.summary}</span>${modKeys(s, String(i + 1))}</span>`;
}

/* ---------- The window ---------- */
function grip(s, which) {
  const fx = s.fx || {};
  const isComp = which === 'comp';
  const open = isComp ? !!s.companion : s.panel === 'open';
  const cls = isComp ? fx.gripComp : fx.grip, readout = isComp ? fx.readoutComp : fx.readout;
  const width = isComp ? (s.compW || 304) : (s.panelW || 232);
  return `<span class="m-grip${isComp ? ' m-grip--comp' : ''}${cls ? ` ${cls}` : ''}" data-act="grip" data-grip="${which}" role="separator" aria-orientation="vertical" tabindex="0" aria-label="${isComp ? 'Inspector' : 'Navigator'} width" aria-valuenow="${open ? width : 0}" aria-valuemin="0" aria-valuemax="${isComp ? 420 : 320}" title="Drag to resize · click or Enter to ${open ? 'collapse' : 'restore'}"><i></i>${readout ? `<span class="m-grip-readout">${readout}</span>` : ''}</span>`;
}
function shell(s) {
  const hasInspector = !s.settings && s.domain === 'design' && !s.narrow;
  const attrs = [`data-os="${s.os}"`, `data-rail="${s.rail}"`, `data-panel="${s.panel}"`, s.narrow ? 'data-narrow' : '', s.companion && hasInspector ? 'data-companion="open"' : '', s.palette ? 'data-palette-open' : ''];
  const sized = vars({ '--m-panel-w': s.panelW && s.panel === 'open' && !s.narrow ? `${s.panelW}px` : null, '--m-comp-open': s.compW ? `${s.compW}px` : null, '--m-rail-w': s.fx && s.fx.railW ? `${s.fx.railW}px` : null });
  return `<div class="m-win${s.fx && s.fx.winClass ? ` ${s.fx.winClass}` : ''}" ${attrs.filter(Boolean).join(' ')}${sized} data-hq-chrome>
    ${strip(s)}${rail(s)}${panel(s)}${grip(s, 'panel')}
    ${sheet(s)}${hasInspector ? grip(s, 'comp') : ''}${companion(s)}
    ${s.peek ? peek(s) : ''}${s.narrow && s.drawer ? drawer(s) : ''}${s.pop === 'sources' ? sourcesPop(s) : ''}${s.pop === 'scope' ? scopePop(s) : ''}${s.tip ? tip(s) : ''}${s.palette ? palette(s) : ''}
  </div>`;
}
