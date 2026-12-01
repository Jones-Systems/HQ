/* Threadline gallery runtime (mock-up only). It builds the shell frame around each screen, draws boards from one
   synthetic dataset, routes flow threads, and wires the small interactive demos. All geometry is written through
   CSSOM (element.style), never through style attributes in markup, matching the renderer's CSP rule. */
(() => {
'use strict';
const $ = (sel, r = document) => r.querySelector(sel);
const $$ = (sel, r = document) => [...r.querySelectorAll(sel)];
const h = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; };
const root = document.documentElement;
const qs = new URLSearchParams(location.search);
const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches || root.dataset.hqMotion === 'reduce' || root.dataset.static != null;

/* ---------------- Icons (16px grid, 1.5 stroke) ---------------- */
const ICONS = {
  select: 'M3.5 2.5l9 4.6-3.9 1.3-1.2 3.9z', hand: 'M5.5 8.5V3.8a1 1 0 012 0V7m0-3.7a1 1 0 012 0V7m0-2.7a1 1 0 012 0V10a4 4 0 01-4 4h-.6a3.5 3.5 0 01-2.9-1.5L2.6 9.6a1 1 0 011.6-1.2l1.3 1.4',
  frame: 'M4.5 1.5v13M11.5 1.5v13M1.5 4.5h13M1.5 11.5h13', connect: 'M2 3h3.5v3.5H2zM10.5 9.5H14V13h-3.5zM5.5 4.75H7A1.5 1.5 0 018.5 6.25v3.5a1.5 1.5 0 001.5 1.5h.5',
  note: 'M3 2.5h10v7l-3.5 4H3zM9.5 13.5v-4H13', comment: 'M2.5 3h11v8H8l-3 2.5V11H2.5z', plus: 'M8 3v10M3 8h10',
  panell: 'M2.5 3.5h11v9h-11zM6 3.5v9', panelr: 'M2.5 3.5h11v9h-11zM10 3.5v9',
  undo: 'M5.5 3.5l-3 3 3 3M2.5 6.5H10a3.5 3.5 0 010 7H7', redo: 'M10.5 3.5l3 3-3 3M13.5 6.5H6a3.5 3.5 0 000 7h3',
  play: 'M5 3l8 5-8 5z', pause: 'M5 3v10M11 3v10', prev: 'M10.5 3.5L6 8l4.5 4.5', next: 'M5.5 3.5L10 8l-4.5 4.5', start: 'M4 3v10M12.5 3.5L7 8l5.5 4.5z',
  zoomin: 'M7 2.5a4.5 4.5 0 100 9 4.5 4.5 0 000-9zM10.3 10.3l3.2 3.2M5 7h4M7 5v4', zoomout: 'M7 2.5a4.5 4.5 0 100 9 4.5 4.5 0 000-9zM10.3 10.3l3.2 3.2M5 7h4',
  fit: 'M2.5 6V2.5H6M10 2.5h3.5V6M13.5 10v3.5H10M6 13.5H2.5V10', fitsel: 'M2.5 5.5v-3h3M10.5 2.5h3v3M13.5 10.5v3h-3M5.5 13.5h-3v-3M6 6h4v4H6z',
  layers: 'M8 2l6 3-6 3-6-3zM2 8l6 3 6-3M2 11l6 3 6-3', eye: 'M1.5 8s2.4-4.5 6.5-4.5S14.5 8 14.5 8s-2.4 4.5-6.5 4.5S1.5 8 1.5 8zM8 6.2a1.8 1.8 0 100 3.6 1.8 1.8 0 000-3.6z',
  eyeoff: 'M1.5 8s2.4-4.5 6.5-4.5S14.5 8 14.5 8s-2.4 4.5-6.5 4.5S1.5 8 1.5 8zM2.5 2.5l11 11', lock: 'M4 7.5h8v6H4zM5.5 7.5V5a2.5 2.5 0 015 0v2.5', unlock: 'M4 7.5h8v6H4zM5.5 7.5V5a2.5 2.5 0 014.8-1',
  alignl: 'M2.5 2v12M5 4.5h8V7H5zM5 9h5v2.5H5z', alignc: 'M8 2v12M4 4.5h8V7H4zM5.5 9h5v2.5h-5z', alignr: 'M13.5 2v12M3 4.5h8V7H3zM6 9h5v2.5H6z',
  alignt: 'M2 2.5h12M4.5 5H7v8H4.5zM9 5h2.5v5H9z', alignm: 'M2 8h12M4.5 4H7v8H4.5zM9 5.5h2.5v5H9z', alignb: 'M2 13.5h12M4.5 3H7v8H4.5zM9 6h2.5v5H9z',
  disth: 'M2.5 2v12M13.5 2v12M6.5 5h3v6h-3z', distv: 'M2 2.5h12M2 13.5h12M5 6.5h6v3H5z', front: 'M8 13V4.5M4.5 8L8 4.5 11.5 8M3 2.5h10', back2: 'M8 3v8.5M4.5 8L8 11.5 11.5 8M3 13.5h10',
  dup: 'M5.5 5.5h8v8h-8zM2.5 10.5v-8h8', group: 'M5 5h4v4H5zM8 8h4v4H8zM2 4V2h2M12 2h2v2M14 12v2h-2M4 14H2v-2', trash: 'M3 4.5h10M6.5 4.5V3h3v1.5M4.5 4.5l.6 9h5.8l.6-9',
  more: 'M4 8h.01M8 8h.01M12 8h.01', chev: 'M4 6l4 4 4-4', caret: 'M6 4l4 4-4 4', chevup: 'M4 10l4-4 4 4', search: 'M7 2.5a4.5 4.5 0 100 9 4.5 4.5 0 000-9zM10.3 10.3l3.2 3.2',
  grid: 'M2.5 2.5h11v11h-11zM2.5 6.2h11M2.5 9.8h11M6.2 2.5v11M9.8 2.5v11', help: 'M8 1.5a6.5 6.5 0 100 13 6.5 6.5 0 000-13zM6.2 6.2a1.9 1.9 0 113 1.5c-.7.5-1.2.9-1.2 1.8M8 11.6h.01', close: 'M4 4l8 8M12 4l-8 8',
  link: 'M6.5 9.5l3-3M7 4.5l1-1a2.5 2.5 0 013.5 3.5l-1 1M9 11.5l-1 1A2.5 2.5 0 014.5 9l1-1', ext: 'M9 2.5h4.5V7M13.5 2.5L8 8M11.5 9.5v4h-9v-9h4', warn: 'M8 2l6.5 11.5h-13zM8 6.5v3.2M8 11.6h.01',
  check: 'M3 8.5l3.2 3L13 4.5', image: 'M2.5 3h11v10h-11zM2.5 10.5l3.2-3 2.8 2.5 2-1.8 3 2.6M10.5 5.8h.01', comp: 'M8 1.8L14.2 8 8 14.2 1.8 8z', flag: 'M3.5 14V2.5h8l-1.5 3 1.5 3h-8',
  phone: 'M5 1.5h6v13H5zM7.3 12.5h1.4', globe: 'M8 1.5a6.5 6.5 0 100 13 6.5 6.5 0 000-13zM1.5 8h13M8 1.5c2 2 2 11 0 13M8 1.5c-2 2-2 11 0 13',
  star: 'M8 2l1.8 3.9 4.2.5-3.1 2.9.8 4.2L8 11.4l-3.7 2.1.8-4.2L2 6.4l4.2-.5z', sliders: 'M2.5 4.5h11M2.5 11.5h11M5.5 3v3M10.5 10v3',
  swipe: 'M8 1.5v13M5.5 6L3 8l2.5 2M10.5 6L13 8l-2.5 2', side: 'M2 3h5v10H2zM9 3h5v10H9z', blink: 'M2 8h2.5M11.5 8H14M8 2v2.5M8 11.5V14M6 8a2 2 0 104 0 2 2 0 00-4 0z',
  overlay: 'M2.5 2.5h8v8h-8zM5.5 5.5h8v8h-8z', diff: 'M2.5 2.5h11v11h-11zM5 6h3M6.5 4.5v3M8.5 10.5h3', pin: 'M8 14V9.5M5 9.5h6l-1-6H6z', upload: 'M8 10.5V2.5M4.8 5.5L8 2.5l3.2 3M2.5 10.5v3h11v-3',
  live: 'M8 9.2a1.2 1.2 0 100-2.4 1.2 1.2 0 000 2.4zM5 11a4.2 4.2 0 010-6M11 5a4.2 4.2 0 010 6M3 13a7 7 0 010-10M13 3a7 7 0 010 10',
  sun: 'M8 5.2a2.8 2.8 0 100 5.6 2.8 2.8 0 000-5.6zM8 1.5V3M8 13v1.5M1.5 8H3M13 8h1.5M3.4 3.4l1 1M11.6 11.6l1 1M3.4 12.6l1-1M11.6 4.4l1-1', moon: 'M13 9.5A5.5 5.5 0 016.5 3 5.5 5.5 0 1013 9.5z', monitor: 'M2 3h12v8H2zM6 13.5h4M8 11v2.5',
  gear: 'M8 5.5a2.5 2.5 0 100 5 2.5 2.5 0 000-5zM8 1.5v2M8 12.5v2M1.5 8h2M12.5 8h2M3.4 3.4l1.4 1.4M11.2 11.2l1.4 1.4M3.4 12.6l1.4-1.4M11.2 4.8l1.4-1.4',
  design: 'M5.5 2v12M10.5 2v12M2 5.5h12M2 10.5h12', social: 'M8 9a1 1 0 100-2 1 1 0 000 2zM5.5 10.5a3.5 3.5 0 010-5M10.5 5.5a3.5 3.5 0 010 5M3.5 12.5a6.4 6.4 0 010-9M12.5 3.5a6.4 6.4 0 010 9',
  work: 'M2.5 3h3v8h-3zM6.5 3h3v10h-3zM10.5 3h3v5h-3z', wiki: 'M8 4c-1.5-1-3.5-1.2-5.5-1v9.5c2-.2 4 0 5.5 1 1.5-1 3.5-1.2 5.5-1V3c-2-.2-4 0-5.5 1zM8 4v9.5',
  tidy: 'M2.5 3h4v4h-4zM9.5 3h4v4h-4zM2.5 10h4v3.5h-4zM9.5 10h4v3.5h-4z', route: 'M3.5 5a1.5 1.5 0 100-3 1.5 1.5 0 000 3zM12.5 14a1.5 1.5 0 100-3 1.5 1.5 0 000 3zM3.5 5v2.5a2 2 0 002 2h5a2 2 0 012 1.5',
  map: 'M2 4l4-1.5L10 4l4-1.5V12l-4 1.5L6 12l-4 1.5zM6 2.5V12M10 4v9.5', back: 'M6 4L2.5 7.5 6 11M2.5 7.5h7a4 4 0 014 4v1', grip: 'M6 3.5h.01M10 3.5h.01M6 8h.01M10 8h.01M6 12.5h.01M10 12.5h.01',
  minimap: 'M2 3h12v10H2zM8.5 8h4v3.5h-4z', info: 'M8 1.5a6.5 6.5 0 100 13 6.5 6.5 0 000-13zM8 7.2v4M8 4.9h.01', pencil: 'M3 13l.6-2.8 7-7 2.2 2.2-7 7zM9.5 4.3l2.2 2.2', box: 'M2.5 4h11v8h-11z',
  arrow: 'M3 13L13 3M7 3h6v6', eraser: 'M2.5 10.5l6-6L13 9l-4 4H5.5zM7 13h6.5', filter: 'M2.5 3.5h11L9.5 8.5v4l-3 1.5V8.5z', sort: 'M4.5 3v10M2.5 11l2 2 2-2M9 4h4.5M9 8h3M9 12h1.5',
  stack: 'M3 5h8v8H3zM5 3h8v8', sync: 'M3 8a5 5 0 018.5-3.5L13 6M13 2.5V6H9.5M13 8a5 5 0 01-8.5 3.5L3 10M3 13.5V10h3.5', cmd: 'M5.5 5.5h5v5h-5zM5.5 5.5V4A1.5 1.5 0 104 5.5h1.5M10.5 5.5V4A1.5 1.5 0 1112 5.5h-1.5M5.5 10.5V12A1.5 1.5 0 114 10.5h1.5M10.5 10.5V12a1.5 1.5 0 101.5-1.5h-1.5',
  motion: 'M2 12c2.5 0 3-8 6-8s3.5 8 6 8', token: 'M8 2a6 6 0 100 12 2 2 0 001.5-3.3A1.5 1.5 0 0110.6 8H12a2 2 0 002-2c0-2.2-2.7-4-6-4zM5 8h.01M6.5 5h.01M10 4.8h.01',
};
const ic = (name, cls = '') => `<svg class="ic ${name === 'more' || name === 'grip' ? 'ic--dots ' : ''}${cls}" viewBox="0 0 16 16" aria-hidden="true"><path d="${ICONS[name] || ''}"/></svg>`;

/* ---------------- Theme and the four dark palettes (ported from packages/hq-ui/src/palettes.ts) ---------------- */
const PAL = {
  slate: { canvas: '#2C3038', nav: '#30353E', surface: '#363C46', raised: '#414854', accent: '#86B6FF', onAccent: '#0D1D36', control: '#454D5A', controlBorder: '#8D97A6', selected: '#3D4C64', selectedText: '#FFFFFF', text: '#F3F5F8', muted: '#C9D0DA', accentText: '#A6C9FF', sunken: '#282C33', border: '#4E5664', controlHover: '#505968', controlPressed: '#5A6474', controlBorderHover: '#A3ACBA', disabledFill: '#3A404A', disabled: '#7F8794', subtle: '#B3BBC7', accentHover: '#A3C7FF', accentPressed: '#6FA3F2', focus: '#A6C9FF', success: '#7CD9A8', warning: '#F2C063', danger: '#FF9E92', dangerFill: '#C43C2C', info: '#8DBBFF' },
  graphite: { canvas: '#33302D', nav: '#383431', surface: '#3E3A36', raised: '#4A4540', accent: '#F2A27C', onAccent: '#2E1408', control: '#4E4843', controlBorder: '#9C9389', selected: '#614A3D', selectedText: '#FFF6EC', text: '#F7F2EC', muted: '#D6CCC1', accentText: '#F5B494', sunken: '#2E2B28', border: '#59524B', controlHover: '#5A534D', controlPressed: '#665E57', controlBorderHover: '#B3AA9F', disabledFill: '#433F3B', disabled: '#8A8075', subtle: '#C3B8AC', accentHover: '#F6B697', accentPressed: '#E48D65', focus: '#F5B494', success: '#9AD6A0', warning: '#EBCB6B', danger: '#FF9A8E', dangerFill: '#C43C2C', info: '#8DBBFF' },
  harbor: { canvas: '#273241', nav: '#2B3747', surface: '#313E4F', raised: '#3A495C', accent: '#5ED3C6', onAccent: '#062B27', control: '#3E4E63', controlBorder: '#8396AE', selected: '#2F5458', selectedText: '#F2FFFD', text: '#EEF4FB', muted: '#C4D2E2', accentText: '#73DDD1', sunken: '#232D3A', border: '#495A70', controlHover: '#485A71', controlPressed: '#53667F', controlBorderHover: '#9AACC2', disabledFill: '#344253', disabled: '#75859D', subtle: '#ABBBCE', accentHover: '#7FE0D5', accentPressed: '#47BFB2', focus: '#73DDD1', success: '#8FE0B0', warning: '#F0C46A', danger: '#FF9E92', dangerFill: '#C43C2C', info: '#8DBBFF' },
  sage: { canvas: '#363C35', nav: '#3B4139', surface: '#41483F', raised: '#4B5348', accent: '#BFDB86', onAccent: '#1F2A0B', control: '#4F584C', controlBorder: '#9AA593', selected: '#515E3B', selectedText: '#FAFFF0', text: '#F3F6EE', muted: '#D1D9C8', accentText: '#C8E295', sunken: '#30352F', border: '#5A6356', controlHover: '#5A6456', controlPressed: '#667162', controlBorderHover: '#B0BAA8', disabledFill: '#454C43', disabled: '#858F7D', subtle: '#BEC8B3', accentHover: '#D0E8A0', accentPressed: '#AACB6D', focus: '#C8E295', success: '#A8DDB0', warning: '#F2C46B', danger: '#FFB1A8', dangerFill: '#C43C2C', info: '#A0C7FF' },
};
const rgba = (hex, a) => `rgba(${parseInt(hex.slice(1, 3), 16)}, ${parseInt(hex.slice(3, 5), 16)}, ${parseInt(hex.slice(5, 7), 16)}, ${a})`;
const paletteTokens = (c) => ({
  '--hq-canvas': c.canvas, '--hq-nav': c.nav, '--hq-surface': c.surface, '--hq-surface-raised': c.raised, '--hq-surface-overlay': c.raised, '--hq-surface-sunken': c.sunken,
  '--hq-surface-hover': rgba(c.text, 0.07), '--hq-surface-pressed': rgba(c.text, 0.12), '--hq-surface-selected': c.selected,
  '--hq-border': c.border, '--hq-border-strong': c.border, '--hq-border-control': c.controlBorder, '--hq-border-control-hover': c.controlBorderHover,
  '--hq-control': c.control, '--hq-control-hover': c.controlHover, '--hq-control-pressed': c.controlPressed, '--hq-control-disabled': c.disabledFill,
  '--hq-text': c.text, '--hq-text-muted': c.muted, '--hq-text-subtle': c.subtle, '--hq-text-disabled': c.disabled, '--hq-text-selected': c.selectedText,
  '--hq-accent': c.accent, '--hq-accent-hover': c.accentHover, '--hq-accent-pressed': c.accentPressed, '--hq-accent-edge': rgba(c.accent, 0), '--hq-on-accent': c.onAccent,
  '--hq-accent-text': c.accentText, '--hq-accent-strong': c.accent, '--hq-accent-soft': rgba(c.accent, 0.14), '--hq-focus': c.focus, '--hq-selection': rgba(c.accent, 0.3),
  '--hq-success': c.success, '--hq-success-soft': rgba(c.success, 0.14), '--hq-warning': c.warning, '--hq-warning-soft': rgba(c.warning, 0.14),
  '--hq-danger': c.danger, '--hq-danger-soft': rgba(c.danger, 0.14), '--hq-danger-fill': c.dangerFill, '--hq-on-danger': '#FFFFFF',
  '--hq-info': c.info, '--hq-info-soft': rgba(c.info, 0.14), '--hq-skeleton': rgba(c.text, 0.07), '--hq-skeleton-sheen': rgba(c.text, 0.12), '--hq-scrim': 'rgba(0, 0, 0, 0.5)',
});
let applied = [];
function applyTheme(theme, palette) {
  root.dataset.theme = theme;
  applied.forEach((k) => root.style.removeProperty(k)); applied = [];
  if (theme === 'dark' && PAL[palette]) { for (const [k, v] of Object.entries(paletteTokens(PAL[palette]))) { root.style.setProperty(k, v); applied.push(k); } }
  root.dataset.palette = theme === 'dark' ? palette : 'light';
  $$('[data-set-theme]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.setTheme === (theme === 'dark' ? palette : 'light'))));
}

/* ---------------- Synthetic board data (fictional: Larkspur Tea Co.) ---------------- */
const scr = (id, x, y, cap, title, meta, extra = {}) => ({ id, kind: 'screen', x, y, w: 440, h: 275, cap, title, meta, ...extra });
const pho = (id, x, y, cap, title, meta, extra = {}) => ({ id, kind: 'phone', x, y, w: 170, h: 368, cap, title, meta, ...extra });
const FLOWS = (lane, mapMode) => [
  { id: 1, name: 'Checkout', steps: ['home', 'collection', 'product', 'cart', 'payment', 'confirm'], edges: [
    { a: 'home', b: 'collection', sa: 'r', sb: 'l', label: 'Shop teas' },
    { a: 'collection', b: 'product', sa: 'r', sb: 'l', label: 'Breakfast blend' },
    mapMode ? { a: 'product', b: 'cart', sa: 'r', sb: 'l', label: 'Add to cart' } : { a: 'product', b: 'cart', sa: 'b', sb: 't', oa: 110, ob: 110, label: 'Add to cart' },
    mapMode ? { a: 'cart', b: 'payment', sa: 'r', sb: 'l', label: 'Checkout' } : { a: 'cart', b: 'payment', sa: 'l', sb: 'r', label: 'Checkout', oa: -lane, ob: -lane },
    mapMode ? { a: 'payment', b: 'confirm', sa: 'r', sb: 'l', oa: -lane, ob: -lane, label: 'Pay' } : { a: 'payment', b: 'confirm', sa: 'l', sb: 'r', label: 'Pay', oa: -lane, ob: -lane },
    { a: 'cart', stub: 'back', sa: 'b', oa: mapMode ? 0 : 60, label: 'Back' },
    { a: 'payment', stub: 'broken', sa: 'b', oa: mapMode ? 42 : -130, label: 'Missing screen' },
    { a: 'confirm', stub: 'exit', sa: 'b', label: mapMode ? 'Exit' : 'Exit · order tracking' },
  ] },
  { id: 2, name: 'Subscribe & save', steps: ['plan', 'freq', 'subdone'], edges: [
    { a: 'plan', b: 'freq', sa: 'r', sb: 'l', label: 'Choose' }, { a: 'freq', b: 'subdone', sa: 'r', sb: 'l', label: 'Confirm' },
  ] },
  { id: 3, name: 'Gift a tin', steps: ['gift', 'message', 'recipient', 'payment', 'confirm'], edges: [
    mapMode ? { a: 'gift', b: 'message', sa: 'r', sb: 'l', label: 'Start a gift' } : { a: 'gift', b: 'message', sa: 'b', sb: 't', oa: 110, ob: 110, label: 'Start a gift' },
    mapMode ? { a: 'message', b: 'recipient', sa: 'r', sb: 'l', label: 'Add recipient' } : { a: 'message', b: 'recipient', sa: 'b', sb: 't', oa: 110, ob: 110, label: 'Add recipient' },
    mapMode ? { a: 'recipient', b: 'payment', sa: 'r', sb: 'b', ob: -22, label: 'Continue to payment' }
      : { a: 'recipient', b: 'payment', sa: 'l', sb: 'b', ob: 40, pts: [[1780, 1107.5], [1780, 940], [900, 940]], label: 'Continue to payment' },
    mapMode ? { a: 'payment', b: 'confirm', sa: 'r', sb: 'l', oa: lane, ob: lane } : { a: 'payment', b: 'confirm', sa: 'l', sb: 'r', oa: lane, ob: lane },
  ] },
];
const WORLD = {
  frames: [
    { id: 'f-checkout', x: 0, y: 0, w: 1720, h: 900, title: 'Checkout', meta: 'Desktop 1440 · 6 screens', flow: 1 },
    { id: 'f-gift', x: 1840, y: 0, w: 620, h: 1340, title: 'Gift a tin', meta: 'Desktop 1440 · 3 screens', flow: 3 },
    { id: 'f-sub', x: 0, y: 980, w: 760, h: 560, title: 'Subscribe & save', meta: 'Phone 390 · 3 screens', flow: 2 },
  ],
  nodes: [
    scr('home', 60, 110, 'cap-home', 'Home', 'v2'), scr('collection', 640, 110, 'cap-collection', 'Collection', 'v3'), scr('product', 1220, 110, 'cap-product', 'Product', 'v4'),
    scr('cart', 1220, 540, 'cap-cart', 'Cart', 'v2'), scr('payment', 640, 540, 'cap-payment', 'Payment', 'v5'), scr('confirm', 60, 540, 'cap-confirm', 'Confirmation', 'v1'),
    scr('gift', 1930, 110, 'cap-gift', 'Gift landing', 'v1'), scr('message', 1930, 540, 'cap-message', 'Gift message', 'v2'), scr('recipient', 1930, 970, 'cap-recipient', 'Recipient', 'v1'),
    pho('plan', 60, 1100, 'ph-plan', 'Plan', 'v2'), pho('freq', 295, 1100, 'ph-freq', 'Frequency', 'v2'), pho('subdone', 530, 1100, 'ph-done', 'Subscribed', 'v1'),
    { id: 'ref1', kind: 'ref', x: 840, y: 1010, w: 400, h: 290, cap: 'ref-pricing', title: 'Fennel & Fig — pricing' },
    { id: 'note1', kind: 'note', x: 1320, y: 1010, w: 300, h: 190, text: 'Try a one-column payment form.' },
    { id: 'comp1', kind: 'comp', x: 1320, y: 1250, w: 340, h: 190, title: 'Button / Primary', meta: 'r3' },
  ],
  flows: FLOWS(14, false),
};
const tile = (id, x, y, cap, title, extra = {}) => ({ id, kind: 'screen', x, y, w: 128, h: 80, cap, title, ...extra });
const ptile = (id, x, y, cap, title) => ({ id, kind: 'phone', x, y, w: 46, h: 100, cap, title });
const MAPWORLD = {
  frames: [],
  nodes: [
    tile('home', 36, 130, 'cap-home', 'Home'), tile('collection', 202, 130, 'cap-collection', 'Collection'), tile('product', 368, 130, 'cap-product', 'Product'),
    tile('cart', 534, 130, 'cap-cart', 'Cart'), tile('payment', 700, 130, 'cap-payment', 'Payment'), tile('confirm', 866, 130, 'cap-confirm', 'Confirmation'),
    tile('gift', 202, 350, 'cap-gift', 'Gift landing'), tile('message', 368, 350, 'cap-message', 'Gift message'), tile('recipient', 534, 350, 'cap-recipient', 'Recipient'),
    tile('history', 866, 350, 'cap-cart', 'Order history', { state: 'warn', meta: 'not reachable' }),
    ptile('plan', 243, 548, 'ph-plan', 'Plan'), ptile('freq', 409, 548, 'ph-freq', 'Frequency'), ptile('subdone', 575, 548, 'ph-done', 'Subscribed'),
  ],
  flows: FLOWS(6, true),
};
const g = (id, kind, x, y, w, hh, title, meta, extra = {}) => ({ id, kind, x, y, w, h: hh, title, meta, ...extra });
const GRAPHWORLD = {
  frames: [],
  nodes: [
    g('site', 'gsite', 30, 150, 196, 34, 'fennelandfig.example', 'Site'),
    g('p-home', 'gpage', 300, 30, 128, 80, '/', '1 capture', { cap: 'ref-menu' }),
    g('p-pricing', 'gpage', 300, 150, 128, 80, '/pricing', '2 captures', { cap: 'ref-pricing', stack: 2, pin: true }),
    g('p-menu', 'gpage', 300, 270, 128, 80, '/menu', 'Source unavailable', { cap: 'ref-menu', state: 'missing', reason: 'Image not stored' }),
    g('app', 'gapp', 30, 470, 214, 34, 'Harbourline Ferries', 'iOS app'),
    g('gflow', 'gflow', 300, 418, 184, 30, 'Buy a ticket', '4 steps', { flow: 2 }),
    g('s1', 'gscreen', 520, 388, 52, 112, 'Search', '', { cap: 'rf-search' }), g('s2', 'gscreen', 612, 388, 52, 112, 'Fares', '', { cap: 'rf-fares' }),
    g('s3', 'gscreen', 704, 388, 52, 112, 'Pay', '', { cap: 'rf-pay' }), g('s4', 'gscreen', 796, 388, 52, 112, 'Ticket', '', { cap: 'rf-ticket', pin: true }),
    g('s5', 'gscreen', 520, 540, 52, 112, 'Timetable', '', { cap: 'rf-fares' }),
    g('app2', 'gapp', 30, 646, 248, 34, 'Atlas Weekend Market', 'Android app'),
    g('m1', 'gscreen', 320, 606, 52, 112, 'Vendor map', '', { cap: 'rm-map' }), g('m2', 'gscreen', 412, 606, 52, 112, 'Stall', '', { cap: 'rm-stall' }),
    g('proj', 'gproj', 806, 150, 214, 34, 'Autumn launch', 'This project'),
  ],
  flows: [
    { id: 0, hier: true, style: 'curve', edges: [
      { a: 'site', b: 'p-home', sa: 'r', sb: 'l' }, { a: 'site', b: 'p-pricing', sa: 'r', sb: 'l' }, { a: 'site', b: 'p-menu', sa: 'r', sb: 'l' },
      { a: 'app', b: 'gflow', sa: 'r', sb: 'l' }, { a: 'app', b: 's5', sa: 'r', sb: 'l' }, { a: 'gflow', b: 's1', sa: 'r', sb: 'l' },
      { a: 'app2', b: 'm1', sa: 'r', sb: 'l' }, { a: 'm1', b: 'm2', sa: 'r', sb: 'l' },
    ] },
    { id: 2, name: 'Buy a ticket', steps: [], edges: [{ a: 's1', b: 's2', sa: 'r', sb: 'l' }, { a: 's2', b: 's3', sa: 'r', sb: 'l' }, { a: 's3', b: 's4', sa: 'r', sb: 'l' }] },
    { id: 'pin', pinEdges: true, style: 'curve', edges: [{ a: 'p-pricing', b: 'proj', sa: 'r', sb: 'l' }, { a: 's4', b: 'proj', sa: 't', sb: 'b' }] },
  ],
};
/* Small worlds for the component sheets. */
const mini = (nodes, flows = [], frames = []) => ({ frames, nodes, flows });
const mn = (id, x, y, extra = {}) => ({ id, kind: 'screen', x, y, w: 96, h: 60, cap: 'cap-cart', title: '', ...extra });
const pair = (style, extra = {}, lbl = 'Add to cart') => mini([mn('a', 18, 16, { cap: 'cap-product' }), mn('b', 214, 62)], [{ id: 1, steps: [], edges: [{ a: 'a', b: 'b', sa: 'r', sb: 'l', label: lbl, style, ...extra }] }]);
const one = (kind, extra = {}) => mini([{ id: 'n', kind, x: 0, y: 0, w: kind === 'phone' ? 60 : 148, h: kind === 'phone' ? 130 : 92, cap: kind === 'phone' ? 'ph-plan' : kind === 'ref' ? 'ref-pricing' : 'cap-product', title: kind === 'ref' ? 'Fennel & Fig' : kind === 'comp' ? 'Button / Primary' : kind === 'phone' ? 'Plan' : 'Product', meta: kind === 'comp' ? 'r3' : kind === 'ref' ? '' : 'v4', text: 'Try a one-column payment form.', ...extra }], [{ id: 1, steps: kind === 'screen' || kind === 'phone' ? ['x', 'y', 'n'] : [], edges: [] }]);
const BOARDS = {
  board: { z: 0.42, ox: 20, oy: 96, select: ['product'], live: true, labels: 'fit' },
  'board-multi': { z: 0.42, ox: 276, oy: 96, select: ['confirm', 'payment', 'cart'], labels: 'fit' },
  'board-drag': { z: 0.8, ox: -330, oy: -690, select: ['ref1'], lift: ['ref1'], noHandles: true, labels: 'fit',
    ghosts: [{ x: 780, y: 1100, w: 400, h: 290 }], guides: [{ axis: 'y', at: 1010, from: 810, to: 1650 }],
    gaps: [{ x: 800, y: 1155, label: '80' }, { x: 1280, y: 1155, label: '80' }], gaplines: [{ x1: 760, y1: 1155, x2: 840, y2: 1155 }, { x1: 1240, y1: 1155, x2: 1320, y2: 1155 }],
    cursor: { x: 1096, y: 1196 }, readout: { x: 840, y: 1300, dx: 0, dy: 10, text: 'x 840  y 1010 · top = Note · gaps 80' } },
  'board-connect': { z: 0.62, ox: -187, oy: -135, labels: 'all', anchors: ['message'], anchorHot: 'message:l', edgeNew: '1:3', edgeSel: '1:3', cursor: { x: 1926, y: 680 },
    edgeFrom: { '1:3': [0.694, 0.667] }, hotspots: { cart: [{ r: [0.694, 0.622, 0.208, 0.089], label: 'A', flow: 1 }] } },
  'board-shortcuts': { z: 0.42, ox: 20, oy: 96, labels: 'fit' },
  'flow-board': { z: 0.42, ox: 20, oy: 96, isolate: 1, labels: 'fit', hotspots: { product: [{ r: [0.549, 0.589, 0.382, 0.1], label: 'A', flow: 1 }] } },
  'flow-map': { world: MAPWORLD, z: 1, ox: 40, oy: 44, style: 'map', labels: 'fit', radius: 14, stubLen: 12 },
  'ref-graph': { world: GRAPHWORLD, z: 1, ox: 16, oy: 24, labels: false, select: ['p-pricing'], noHandles: true, plain: false },
  'sh-zoom': { z: 0.09, ox: 14, oy: 34, labels: false },
  /* connector sheet */
  'cx-ortho': { world: pair('ortho'), labels: 'all' }, 'cx-curve': { world: pair('curve'), labels: 'all' },
  'cx-straight': { world: mini([mn('a', 18, 40, { cap: 'cap-product' }), mn('b', 214, 40)], [{ id: 1, steps: [], edges: [{ a: 'a', b: 'b', sa: 'r', sb: 'l', label: 'Add to cart' }] }]), labels: 'all' },
  'cx-kinds': { world: mini([mn('a', 118, 18, { cap: 'cap-payment' })], [{ id: 1, steps: [], edges: [{ a: 'a', stub: 'back', sa: 'l', label: 'Back' }, { a: 'a', stub: 'exit', sa: 'r', label: 'Exit' }, { a: 'a', stub: 'broken', sa: 'b', label: 'Missing screen' }] }]), stubLen: 16 },
  'cx-lanes': { world: mini([mn('a', 18, 40, { cap: 'cap-payment' }), mn('b', 214, 40, { cap: 'cap-confirm' })], [{ id: 1, steps: [], edges: [{ a: 'a', b: 'b', sa: 'r', sb: 'l', oa: -8, ob: -8 }] }, { id: 3, steps: [], edges: [{ a: 'a', b: 'b', sa: 'r', sb: 'l', oa: 8, ob: 8 }] }]), labels: false },
  'cx-selected': { world: pair('ortho'), labels: 'all', edgeSel: '1:0' },
  'cx-rubber': { world: mini([mn('a', 18, 16, { cap: 'cap-product' }), mn('b', 214, 62)], []), anchors: ['a', 'b'], anchorHot: 'b:l', target: 'b', rubber: { flow: 1, node: 'a', side: 'r', to: [206, 96] }, cursor: { x: 204, y: 94 } },
  'cx-hot': { world: pair('ortho', {}, ''), labels: false, edgeFrom: { '1:0': [0.74, 0.64] }, hotspots: { a: [{ r: [0.549, 0.56, 0.39, 0.16], label: 'A', flow: 1 }] } },
  'cx-invalid': { world: mini([mn('a', 18, 16, { cap: 'cap-product' }), mn('b', 214, 62, { state: 'locked' })], []), anchors: ['a'], rubber: { flow: 0, node: 'a', side: 'r', to: [206, 96] }, cursor: { x: 204, y: 94 } },
  'cx-cross': { world: mini([mn('a', 22, 34, { cap: 'cap-recipient' }), mn('b', 202, 34, { cap: 'cap-payment' })], [{ id: 3, steps: [], edges: [{ a: 'a', b: 'b', sa: 'r', sb: 'l', label: 'Continue' }] }], [{ id: 'f1', x: 8, y: 22, w: 124, h: 86, title: 'Gift', meta: '', flow: 3 }, { id: 'f2', x: 188, y: 22, w: 124, h: 86, title: 'Checkout', meta: '', flow: 1 }]), labels: false },
  'cx-anchors': { world: mini([mn('a', 118, 30, { cap: 'cap-product' })], []), anchors: ['a'], anchorHot: 'a:r', cursor: { x: 216, y: 62 } },
  'cx-dim': { world: mini([mn('a', 18, 40, { cap: 'cap-payment' }), mn('b', 214, 40, { cap: 'cap-confirm' })], [{ id: 1, steps: ['a', 'b'], edges: [{ a: 'a', b: 'b', sa: 'r', sb: 'l', oa: -8, ob: -8 }] }, { id: 3, steps: [], edges: [{ a: 'a', b: 'b', sa: 'r', sb: 'l', oa: 8, ob: 8 }] }]), labels: false, isolate: 1 },
  /* node sheet */
  'nd-screen': { world: one('screen'), ox: 40, oy: 34 }, 'nd-phone': { world: one('phone'), ox: 84, oy: 28 }, 'nd-ref': { world: one('ref'), ox: 40, oy: 34 },
  'nd-note': { world: one('note'), ox: 40, oy: 20 }, 'nd-comp': { world: one('comp'), ox: 40, oy: 34 },
  'nd-hover': { world: one('screen', { state: 'hover' }), ox: 40, oy: 34 }, 'nd-selected': { world: one('screen'), ox: 34, oy: 34, select: ['n'], sizepill: true },
  'nd-multi': { world: mini([mn('a', 0, 0, { title: 'Cart', w: 80, h: 50 }), mn('b', 96, 40, { title: 'Payment', cap: 'cap-payment', w: 80, h: 50 })], [{ id: 1, steps: ['x', 'y', 'z', 'a', 'b'], edges: [] }]), ox: 22, oy: 36, select: ['a', 'b'] },
  'nd-frame': { world: mini([mn('a', 16, 34, { title: 'Home', cap: 'cap-home' })], [{ id: 1, steps: ['a'], edges: [] }], [{ id: 'f', x: 0, y: 0, w: 168, h: 108, title: 'Checkout', meta: 'Desktop 1440', flow: 1 }]), ox: 28, oy: 36, select: ['f'] },
  'nd-locked': { world: one('screen', { state: 'locked', meta: 'v4' }), ox: 40, oy: 34 }, 'nd-missing': { world: one('screen', { state: 'missing', reason: 'Version v4 is not in Project views' }), ox: 40, oy: 34 },
  'nd-loading': { world: one('screen', { state: 'loading' }), ox: 40, oy: 34 }, 'nd-out': { world: one('screen'), ox: 40, oy: 34, isolate: 9 },
  'nd-drag': { world: one('screen'), ox: 62, oy: 44, lift: ['n'], select: ['n'], noHandles: true, ghosts: [{ x: -26, y: -14, w: 148, h: 92 }] },
  'nd-target': { world: one('screen'), ox: 40, oy: 34, target: 'n', anchors: ['n'], anchorHot: 'n:l' },
  'nd-marquee': { world: mini([mn('a', 0, 6, { title: 'Cart', w: 80, h: 50 }), mn('b', 98, 46, { title: 'Payment', cap: 'cap-payment', w: 80, h: 50 })], [{ id: 1, steps: [], edges: [] }]), ox: 24, oy: 34, select: ['a', 'b'], noHandles: true, noUnion: true, marquee: [-12, -18, 128, 84], cursor: { x: 116, y: 66 } },
  'nd-zoom-s': { world: one('screen'), z: 0.42, ox: 78, oy: 50 }, 'nd-zoom-xs': { world: one('screen'), z: 0.2, ox: 96, oy: 60 },
};

/* ---------------- Geometry ---------------- */
const DIR = { r: [1, 0], l: [-1, 0], t: [0, -1], b: [0, 1] };
const anchor = (n, side, off = 0) => side === 'r' ? [n.x + n.w, n.y + n.h / 2 + off] : side === 'l' ? [n.x, n.y + n.h / 2 + off] : side === 't' ? [n.x + n.w / 2 + off, n.y] : [n.x + n.w / 2 + off, n.y + n.h];
function ortho(A, sa, B, sb) {
  const hz = (s2) => s2 === 'r' || s2 === 'l';
  if (hz(sa) && hz(sb)) { const mx = (A[0] + B[0]) / 2; return Math.abs(A[1] - B[1]) < 0.5 ? [A, B] : [A, [mx, A[1]], [mx, B[1]], B]; }
  if (!hz(sa) && !hz(sb)) { const my = (A[1] + B[1]) / 2; return Math.abs(A[0] - B[0]) < 0.5 ? [A, B] : [A, [A[0], my], [B[0], my], B]; }
  return hz(sa) ? [A, [B[0], A[1]], B] : [A, [A[0], B[1]], B];
}
function rounded(pts, r) {
  let d = `M${pts[0][0].toFixed(1)},${pts[0][1].toFixed(1)}`;
  for (let i = 1; i < pts.length - 1; i++) {
    const [px, py] = pts[i - 1], [cx, cy] = pts[i], [nx, ny] = pts[i + 1];
    const d1 = Math.hypot(cx - px, cy - py) || 1, d2 = Math.hypot(nx - cx, ny - cy) || 1, rr = Math.min(r, d1 / 2, d2 / 2);
    d += ` L${(cx - (cx - px) / d1 * rr).toFixed(1)},${(cy - (cy - py) / d1 * rr).toFixed(1)} Q${cx.toFixed(1)},${cy.toFixed(1)} ${(cx + (nx - cx) / d2 * rr).toFixed(1)},${(cy + (ny - cy) / d2 * rr).toFixed(1)}`;
  }
  const l = pts[pts.length - 1];
  return `${d} L${l[0].toFixed(1)},${l[1].toFixed(1)}`;
}
const beadsFor = (W, id) => (W.flows || []).flatMap((f) => { const i = (f.steps || []).indexOf(id); return i >= 0 ? [`<span class="bead" data-flow="${f.id}">${i + 1}</span>`] : []; }).join('');
const capSvg = (cap, phone) => `<svg viewBox="${phone ? '0 0 90 195' : '0 0 288 180'}" preserveAspectRatio="xMidYMid slice"><use href="#${cap}"/></svg>`;
function nodeHTML(n, W) {
  const label = (icon = '') => (n.title || beadsFor(W, n.id)) ? `<header class="node__label"><span class="beads">${beadsFor(W, n.id)}</span>${icon}<span class="node__title">${n.title || ''}</span>${n.meta ? `<span class="node__meta">${n.meta}</span>` : ''}${n.state === 'locked' ? ic('lock', 'ic--lock') : ''}</header>` : '';
  const phone = n.kind === 'phone' || n.kind === 'gscreen';
  switch (n.kind) {
    case 'screen': case 'phone': case 'gpage': case 'gscreen': {
      const body = n.state === 'missing' ? `<div class="node__body"><span>${n.reason || 'Image not stored'}</span></div>` : n.state === 'loading' ? '<div class="node__body"></div>'
        : `<div class="node__body" data-hq-content="captured">${capSvg(n.cap, phone)}</div>`;
      return label() + body + (n.stack ? `<span class="capstack">${n.stack}</span>` : '') + (n.pin ? `<span class="pinmark">${ic('pin')}</span>` : '');
    }
    case 'ref': return label(ic('image')) + `<div class="node__body" data-hq-content="captured">${capSvg(n.cap)}</div>`;
    case 'note': return `<b>Note</b>${n.text}`;
    case 'comp': return label(ic('comp')) + '<div class="node__body node__stage" data-hq-content="producer"><span class="x-btn x-btn--sm">Add to cart</span></div>';
    case 'gsite': return `<div class="gnode">${ic('globe')}<b>${n.title}</b><small>${n.meta || ''}</small></div>`;
    case 'gapp': return `<div class="gnode gnode--app">${ic('phone')}<b>${n.title}</b><small>${n.meta || ''}</small></div>`;
    case 'gflow': return `<div class="gnode gnode--flow" data-flow="${n.flow}">${ic('route')}<b>${n.title}</b><small>${n.meta || ''}</small></div>`;
    case 'gproj': return `<div class="gnode gnode--app">${ic('design')}<b>${n.title}</b><small>${n.meta || ''}</small></div>`;
    default: return '';
  }
}
const HANDLES = ['nw', 'n', 'ne', 'w', 'e', 'sw', 's', 'se'].map((k) => `<i class="hdl hdl--${k}"></i>`).join('');

function buildBoard(el) {
  const cfg = BOARDS[el.dataset.board];
  if (!cfg) return;
  const W = cfg.world || WORLD;
  if (cfg.style === 'map') el.classList.add('board--map');
  const world = h('div', 'board__world'), labels = h('div', 'board__labels'), over = h('div', 'board__over');
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); svg.setAttribute('class', 'threads');
  el.prepend(world, svg, labels, over);
  const st = el._st = { cfg, W, z: cfg.z ?? 1, ox: cfg.ox ?? 0, oy: cfg.oy ?? 0, world, svg, labels, over, byId: {}, els: {}, frames: [], mid: {} };
  const sel = cfg.select || [];
  for (const f of W.frames || []) {
    const e = h('div', 'frame' + (sel.includes(f.id) ? ' is-selected' : ''), `<div class="frame__label">${f.flow ? `<i class="dot" data-flow="${f.flow}"></i>` : ''}<b>${f.title}</b><span>${f.meta || ''}</span></div>`);
    world.append(e); st.frames.push([f, e]);
  }
  const isoSteps = cfg.isolate != null ? ((W.flows.find((f) => f.id === cfg.isolate) || {}).steps || []) : null;
  for (const n of W.nodes) {
    st.byId[n.id] = n;
    const e = h('article', `node node--${n.kind}`, nodeHTML(n, W));
    e.dataset.id = n.id;
    if (sel.includes(n.id)) { e.classList.add('is-selected'); if (sel.length > 1) e.classList.add('is-multi'); else if (!cfg.noHandles) e.insertAdjacentHTML('beforeend', HANDLES + (cfg.sizepill ? `<span class="sizepill">${n.w} × ${n.h}</span>` : '')); }
    if (n.stack) e.classList.add('has-stack');
    if ((cfg.lift || []).includes(n.id)) e.classList.add('is-lift');
    if (isoSteps && !isoSteps.includes(n.id)) e.classList.add('is-out');
    if (cfg.target === n.id) e.classList.add('is-target');
    if (n.state) e.classList.add(`is-${n.state}`);
    for (const hs of (cfg.hotspots || {})[n.id] || []) {
      const hx = h('div', 'hotspot', hs.label ? `<span>${hs.label}</span>` : ''); if (hs.flow) hx.dataset.flow = hs.flow;
      hx.style.left = hs.r[0] * 100 + '%'; hx.style.top = hs.r[1] * 100 + '%'; hx.style.width = hs.r[2] * 100 + '%'; hx.style.height = hs.r[3] * 100 + '%';
      e.append(hx);
    }
    world.append(e); st.els[n.id] = e;
  }
  place(el);
}

function place(el) {
  const st = el._st; if (!st) return;
  const { z, ox, oy, cfg, W } = st;
  const X = (x) => ox + x * z, Y = (y) => oy + y * z;
  const grid = Math.max(14, 40 * z);
  el.classList.toggle('board--overview', z < 0.15);
  el.style.setProperty('--grid', grid + 'px'); el.style.setProperty('--gx', (ox % grid) + 'px'); el.style.setProperty('--gy', (oy % grid) + 'px');
  const box = (e, r) => { e.style.left = X(r.x) + 'px'; e.style.top = Y(r.y) + 'px'; e.style.width = r.w * z + 'px'; e.style.height = r.h * z + 'px'; };
  st.frames.forEach(([f, e]) => { box(e, f); e.classList.toggle('is-compact', f.w * z < 230); e.classList.toggle('is-tiny', f.w * z < 100); });
  for (const n of W.nodes) { const e = st.els[n.id]; box(e, n); const pw = n.w * z; e.classList.toggle('is-compact', pw < (n.kind === 'note' ? 100 : 64)); e.classList.toggle('is-tiny', pw < 30); e.classList.toggle('is-narrow', pw < 100); }

  let sv = ''; const lb = [];
  for (const f of W.flows || []) {
    const dim = cfg.isolate != null && cfg.isolate !== f.id && !f.hier;
    f.edges.forEach((e, i) => {
      const key = `${f.id}:${i}`, a = st.byId[e.a]; if (!a) return;
      const state = (dim ? ' is-dim' : '') + (cfg.edgeSel === key ? ' is-sel' : '');
      const fl = f.pinEdges ? 0 : f.id;
      if (e.stub) {
        const A = anchor(a, e.sa, e.oa || 0), p0 = [X(A[0]), Y(A[1])], d = DIR[e.sa], L = cfg.stubLen || 14, p1 = [p0[0] + d[0] * L, p0[1] + d[1] * L];
        sv += `<path class="thread thread--${e.stub}${state}" data-flow="${fl}" d="M${p0[0]},${p0[1]}L${p1[0]},${p1[1]}"/>`;
        if (cfg.labels !== false) lb.push({ cls: `stub stub--${e.stub}${dim ? ' is-dim' : ''}`, flow: fl, side: e.sa, x: p1[0], y: p1[1], html: ic(e.stub === 'back' ? 'back' : e.stub === 'exit' ? 'ext' : 'warn') + e.label });
        return;
      }
      const b = st.byId[e.b]; if (!b) return;
      const from = cfg.edgeFrom && cfg.edgeFrom[key];
      const A = from ? [e.sa === 'r' ? a.x + a.w : a.x, a.y + from[1] * a.h] : anchor(a, e.sa, e.oa || 0), B = anchor(b, e.sb, e.ob || 0);
      const style = e.style || f.style || 'ortho';
      const pw = e.pts ? [A, ...e.pts, B] : style === 'straight' ? [A, B] : ortho(A, e.sa, B, e.sb);
      const P = pw.map(([x, y]) => [X(x), Y(y)]), n = P.length, last = P[n - 1], prev = P[n - 2];
      let ux, uy;
      if (style === 'curve') { ux = -DIR[e.sb][0]; uy = -DIR[e.sb][1]; } else { const dx = last[0] - prev[0], dy = last[1] - prev[1], len = Math.hypot(dx, dy) || 1; ux = dx / len; uy = dy / len; }
      const noArrow = f.hier, cut = noArrow ? 0 : 7, end = [last[0] - ux * cut, last[1] - uy * cut];
      let d;
      if (style === 'curve') { const k = Math.max(28, Math.hypot(last[0] - P[0][0], last[1] - P[0][1]) * 0.42), da = DIR[e.sa], db = DIR[e.sb]; d = `M${P[0][0]},${P[0][1]} C${P[0][0] + da[0] * k},${P[0][1] + da[1] * k} ${end[0] + db[0] * k},${end[1] + db[1] * k} ${end[0]},${end[1]}`; }
      else d = rounded([...P.slice(0, -1), end], cfg.radius ?? 10);
      const kind = f.hier ? ' thread--hier' : f.pinEdges ? ' thread--hier thread--exit' : '';
      if (!f.hier && !f.pinEdges) sv += `<path class="thread-case" d="${d}"/>`;
      sv += `<path class="thread${kind}${state}${cfg.edgeNew === key ? ' is-new' : ''}" data-flow="${fl}" d="${d}"/>`;
      if (!noArrow) { const tip = [last[0] - ux, last[1] - uy], bx = tip[0] - ux * 9, by = tip[1] - uy * 9; sv += `<path class="thread-arrow${dim ? ' is-dim' : ''}" data-flow="${fl}" d="M${tip[0]},${tip[1]}L${bx - uy * 4.6},${by + ux * 4.6}L${bx + uy * 4.6},${by - ux * 4.6}Z"/>`; }
      if (!f.hier && !f.pinEdges) sv += `<circle class="thread-port${dim ? ' is-dim' : ''}" data-flow="${fl}" cx="${P[0][0]}" cy="${P[0][1]}" r="3.5"/>`;
      if (cfg.edgeSel === key) sv += `<circle class="thread-end" cx="${P[0][0]}" cy="${P[0][1]}" r="5"/><circle class="thread-end" cx="${last[0]}" cy="${last[1]}" r="5"/>`;
      let mid = [(P[0][0] + last[0]) / 2, (P[0][1] + last[1]) / 2], best = 0, horiz = true;
      if (style !== 'curve') for (let k = 0; k < n - 1; k++) { const len = Math.hypot(P[k + 1][0] - P[k][0], P[k + 1][1] - P[k][1]); if (len > best) { best = len; mid = [(P[k][0] + P[k + 1][0]) / 2, (P[k][1] + P[k + 1][1]) / 2]; horiz = Math.abs(P[k + 1][1] - P[k][1]) < 1; } }
      else best = 999;
      st.mid[key] = mid;
      const est = 16 + (e.label || '').length * 5.9;
      if (style !== 'curve' && horiz && best < est + 8) mid = [(P[0][0] + last[0]) / 2, (P[0][1] + last[1]) / 2];
      st.mid[key] = mid;
      const fits = horiz ? best >= est + 34 : best >= 46;
      if (e.label && !from && cfg.labels !== false && (cfg.labels === 'all' || fits || cfg.edgeSel === key)) lb.push({ cls: `tlabel${dim ? ' is-dim' : ''}${cfg.edgeSel === key ? ' is-sel' : ''}`, flow: fl, x: mid[0], y: mid[1], html: e.label });
    });
  }
  if (cfg.rubber) {
    const a = st.byId[cfg.rubber.node], A = anchor(a, cfg.rubber.side), p0 = [X(A[0]), Y(A[1])], p1 = [X(cfg.rubber.to[0]), Y(cfg.rubber.to[1])], k = Math.max(24, Math.hypot(p1[0] - p0[0], p1[1] - p0[1]) * 0.4), da = DIR[cfg.rubber.side];
    sv += `<path class="thread thread--rubber" data-flow="${cfg.rubber.flow}" d="M${p0[0]},${p0[1]} C${p0[0] + da[0] * k},${p0[1] + da[1] * k} ${p1[0] - da[0] * k},${p1[1] - da[1] * k} ${p1[0]},${p1[1]}"/><circle class="thread-port" data-flow="${cfg.rubber.flow}" cx="${p0[0]}" cy="${p0[1]}" r="3.5"/>`;
  }
  st.svg.innerHTML = sv;
  $$('.thread.is-new', st.svg).forEach((p) => p.style.setProperty('--len', Math.ceil(p.getTotalLength())));
  st.labels.textContent = '';
  for (const l of lb) { const e = h('span', l.cls, l.html); e.dataset.flow = l.flow; if (l.side) e.dataset.side = l.side; e.style.left = l.x + 'px'; e.style.top = l.y + 'px'; st.labels.append(e); }

  /* overlays */
  const ov = st.over; ov.textContent = '';
  const add = (cls, x, y, w, hh, html) => { const e = h('div', cls, html); e.style.left = X(x) + 'px'; e.style.top = Y(y) + 'px'; if (w != null) e.style.width = w * z + 'px'; if (hh != null) e.style.height = hh * z + 'px'; ov.append(e); return e; };
  const sel = (cfg.select || []).map((id) => st.byId[id]).filter(Boolean);
  if (sel.length > 1 && !cfg.noUnion) {
    const x0 = Math.min(...sel.map((n) => n.x)), y0 = Math.min(...sel.map((n) => n.y)), x1 = Math.max(...sel.map((n) => n.x + n.w)), y1 = Math.max(...sel.map((n) => n.y + n.h));
    const u = add('union', x0, y0, x1 - x0, y1 - y0, ['nw', 'ne', 'sw', 'se'].map((k) => `<i class="hdl hdl--${k}"></i>`).join('') + (cfg.sizepill ? `<span class="sizepill">${x1 - x0} × ${y1 - y0}</span>` : ''));
    void u;
    st.union = { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
  }
  for (const gh of cfg.ghosts || []) add('ghost', gh.x, gh.y, gh.w, gh.h);
  if (cfg.marquee) add('marquee', ...cfg.marquee);
  for (const gd of cfg.guides || []) { const e = gd.axis === 'x' ? add('guide guide--x', gd.at, gd.from, null, gd.to - gd.from) : add('guide guide--y', gd.from, gd.at, gd.to - gd.from, null); e.dataset.axis = gd.axis; }
  for (const gl of cfg.gaplines || []) add('gapline', gl.x1, gl.y1, gl.x2 - gl.x1, null);
  for (const gp of cfg.gaps || []) add('gap', gp.x, gp.y, null, null, gp.label);
  for (const id of cfg.anchors || []) { const n = st.byId[id]; for (const side of ['l', 'r', 't', 'b']) { const A = anchor(n, side); add('anchor' + (cfg.anchorHot === `${id}:${side}` ? ' is-hot' : ''), A[0], A[1]); } }
  if (cfg.readout) { const e = add('readout', cfg.readout.x, cfg.readout.y, null, null, cfg.readout.text); e.style.left = X(cfg.readout.x) + (cfg.readout.dx ?? 18) + 'px'; e.style.top = Y(cfg.readout.y) + (cfg.readout.dy ?? 20) + 'px'; }
  if (cfg.cursor) add('cursor', cfg.cursor.x, cfg.cursor.y, null, null, '<svg viewBox="0 0 18 18"><path d="M3 2l11 5.6-4.7 1.5-1.6 4.7z"/></svg>');

  /* pinned floats */
  for (const p of $$('[data-pin]', el)) {
    const [type, id, where] = p.dataset.pin.split('|'); let r = null;
    if (type === 'node') { const n = st.byId[id]; r = n && { l: X(n.x), t: Y(n.y), w: n.w * z, h: n.h * z }; }
    else if (type === 'sel' && st.union) { const u = st.union; r = { l: X(u.x), t: Y(u.y), w: u.w * z, h: u.h * z }; }
    else if (type === 'edge' && st.mid[id]) r = { l: st.mid[id][0], t: st.mid[id][1], w: 0, h: 0 };
    if (!r) continue;
    const dx = +(p.dataset.dx || 0), dy = +(p.dataset.dy || 0);
    const pos = where === 'top' ? [r.l + r.w / 2, r.t - 27] : where === 'below' ? [r.l + r.w / 2, r.t + r.h + 12] : where === 'right' ? [r.l + r.w + 14, r.t + r.h / 2] : where === 'left' ? [r.l - 14, r.t + r.h / 2] : [r.l + r.w + 14, r.t];
    p.classList.add(`pin--${where}`); p.style.left = pos[0] + dx + 'px'; p.style.top = pos[1] + dy + 'px';
  }
  $$('[data-minimap]', el).forEach((m) => minimap(m, el));
  $$('[data-bind="zoom"]', el).forEach((e) => { e.textContent = Math.round(z * 100) + '%'; });
}

function minimap(host, el) {
  const st = el._st, W = st.W, all = [...(W.frames || []), ...W.nodes];
  const x0 = Math.min(...all.map((r) => r.x)) - 120, y0 = Math.min(...all.map((r) => r.y)) - 120, x1 = Math.max(...all.map((r) => r.x + r.w)) + 120, y1 = Math.max(...all.map((r) => r.y + r.h)) + 120;
  const mw = 192, mh = 112, sc = Math.min(mw / (x1 - x0), mh / (y1 - y0)), tx = (mw - (x1 - x0) * sc) / 2 - x0 * sc, ty = (mh - (y1 - y0) * sc) / 2 - y0 * sc;
  const R = (r, cls) => `<rect class="${cls}" x="${(r.x * sc + tx).toFixed(1)}" y="${(r.y * sc + ty).toFixed(1)}" width="${(r.w * sc).toFixed(1)}" height="${(r.h * sc).toFixed(1)}" rx="1.5"/>`;
  const sel = st.cfg.select || [];
  let out = (W.frames || []).map((f) => R(f, 'mm-frame')).join('');
  for (const f of W.flows || []) { const pts = (f.steps || []).map((id) => st.byId[id]).filter(Boolean).map((n) => `${((n.x + n.w / 2) * sc + tx).toFixed(1)},${((n.y + n.h / 2) * sc + ty).toFixed(1)}`); if (pts.length > 1) out += `<polyline class="mm-thread" data-flow="${f.id}" points="${pts.join(' ')}"/>`; }
  out += W.nodes.map((n) => R(n, 'mm-node' + (sel.includes(n.id) ? ' is-sel' : ''))).join('');
  const sw = el.clientWidth || 1376, sh = el.clientHeight || 816;
  out += R({ x: -st.ox / st.z, y: -st.oy / st.z, w: sw / st.z, h: sh / st.z }, 'mm-view');
  host.innerHTML = `<svg viewBox="0 0 ${mw} ${mh}" preserveAspectRatio="xMidYMid meet">${out}</svg>`;
}

/* ---------------- Camera (demo of the eased moves; wheel and drag stay direct) ---------------- */
function animateCam(el, to, ms = 360) {
  const st = el._st, from = { z: st.z, ox: st.ox, oy: st.oy };
  cancelAnimationFrame(st.raf);
  if (reduced()) { Object.assign(st, to); place(el); return; }
  const t0 = performance.now(), ease = (t) => 1 - Math.pow(1 - t, 3.4);
  const tick = (now) => { const t = Math.min(1, (now - t0) / ms), k = ease(t); st.z = from.z + (to.z - from.z) * k; st.ox = from.ox + (to.ox - from.ox) * k; st.oy = from.oy + (to.oy - from.oy) * k; place(el); if (t < 1) st.raf = requestAnimationFrame(tick); };
  st.raf = requestAnimationFrame(tick);
}
function fitCam(el, ids) {
  const st = el._st, items = ids ? ids.map((id) => st.byId[id]) : [...st.W.frames, ...st.W.nodes];
  const x0 = Math.min(...items.map((r) => r.x)), y0 = Math.min(...items.map((r) => r.y)), x1 = Math.max(...items.map((r) => r.x + r.w)), y1 = Math.max(...items.map((r) => r.y + r.h));
  const w = el.clientWidth - 360, hh = el.clientHeight - 150, z = Math.min(2, Math.min(w / (x1 - x0), hh / (y1 - y0)));
  return { z, ox: 24 + (w - (x1 - x0) * z) / 2 - x0 * z, oy: 84 + (hh - (y1 - y0) * z) / 2 - y0 * z };
}
function liveBoard(el) {
  const st = el._st, zoomAt = (px, py, f) => { const z = Math.max(0.12, Math.min(2.5, st.z * f)); return { z, ox: px - (px - st.ox) * z / st.z, oy: py - (py - st.oy) * z / st.z }; };
  el.addEventListener('wheel', (ev) => {
    ev.preventDefault(); cancelAnimationFrame(st.raf);
    const r = el.getBoundingClientRect(), k = r.width / el.offsetWidth;
    if (ev.ctrlKey || ev.metaKey) Object.assign(st, zoomAt((ev.clientX - r.left) / k, (ev.clientY - r.top) / k, Math.exp(-Math.max(-50, Math.min(50, ev.deltaY)) * 0.01)));
    else { st.ox -= ev.shiftKey && !ev.deltaX ? ev.deltaY : ev.deltaX; st.oy -= ev.shiftKey && !ev.deltaX ? 0 : ev.deltaY; }
    place(el);
  }, { passive: false });
  el.addEventListener('click', (ev) => {
    const b = ev.target.closest('[data-cam]'); if (!b) return;
    const c = b.dataset.cam, cx = el.clientWidth / 2, cy = el.clientHeight / 2;
    animateCam(el, c === 'in' ? zoomAt(cx, cy, 1.25) : c === 'out' ? zoomAt(cx, cy, 0.8) : c === '100' ? zoomAt(cx, cy, 1 / st.z) : c === 'sel' ? fitCam(el, st.cfg.select) : fitCam(el));
  });
}

/* ---------------- Shell frame around each screen ---------------- */
const TABS = ['Projects', 'Resources', 'Review', 'Requests', 'Runs'];
const VIEWS = { review: ['Board', 'Compare', 'Annotations', 'Taste'], resources: ['Flows', 'Components', 'References', 'Imports'] };
function buildShell(sec) {
  const tab = sec.dataset.tab || 'review', view = sec.dataset.view || 'Board', Tab = tab[0].toUpperCase() + tab.slice(1), panels = sec.dataset.panels || '';
  const all = [...sec.childNodes], kids = all.filter((k) => !(k.dataset && k.dataset.window != null)), over = all.filter((k) => k.dataset && k.dataset.window != null);
  const win = h('div', 'hq-window', `
    <header class="topbar"><span class="hqmark"><i></i>HQ</span>
      <button class="tb-proj" type="button"><span class="eyebrow">Project</span><b>Larkspur Tea Co.</b>${ic('chev', 'ic--sm')}</button>
      <nav class="crumbs" aria-label="Location">Design ${ic('caret', 'ic--sm')} ${Tab} ${ic('caret', 'ic--sm')} <b>${view}</b></nav><span class="grow"></span>
      <span class="tb-chip"><span class="status status--idle">Sources</span>${ic('chev', 'ic--sm')}</span>
      <span class="tb-search">Search HQ <span class="kbd">Ctrl K</span></span>
      <span class="seg seg--sm" role="group" aria-label="Appearance"><button type="button">${ic('sun', 'ic--sm')}</button><button type="button">${ic('moon', 'ic--sm')}</button><button type="button" aria-pressed="true">${ic('monitor', 'ic--sm')}</button></span>
    </header>
    <nav class="rail" aria-label="Domains">
      <span class="rail__item" aria-current="page">${ic('design')}Design</span><span class="rail__item">${ic('social')}Social</span><span class="rail__item">${ic('work')}Work</span><span class="rail__item">${ic('wiki')}Wiki</span>
      <span class="grow"></span><span class="rail__item">${ic('gear')}</span>
    </nav>
    <div class="domain"><div class="designbar">
      ${TABS.map((t) => `<button class="dtab" type="button"${t.toLowerCase() === tab ? ' aria-current="page"' : ''}>${t}</button>`).join('')}<span class="vsep"></span>
      ${VIEWS[tab].map((v) => `<button class="dview" type="button"${v === view ? ' aria-current="page"' : ''}>${v}</button>`).join('')}
      <span class="grow"></span><span class="scope"><span class="eyebrow">Project</span>Autumn launch ${ic('chev', 'ic--sm')}</span>
      <span class="btn btn--ghost btn--sm">${ic('cmd', 'ic--sm')}Commands <span class="kbd">Ctrl K</span></span>
      <span class="seg seg--sm paneltoggles" role="group" aria-label="Panels"><button type="button" aria-label="Toggle side panel" aria-pressed="${panels.includes('l')}">${ic('panell', 'ic--sm')}</button><button type="button" aria-label="Toggle inspector" aria-pressed="${panels.includes('r')}">${ic('panelr', 'ic--sm')}</button></span>
    </div><main class="stage"></main></div>`);
  $('.stage', win).append(...kids);
  sec.append(win, ...over);
}

/* ---------------- Init ---------------- */
const only = qs.get('screen');
if (only) { root.dataset.only = ''; root.dataset.static = ''; }
if (qs.get('motion') === 'reduce') root.dataset.hqMotion = 'reduce';
$$('.screen[data-shell]').forEach(buildShell);
$$('[data-use]').forEach((host) => {
  const tpl = $(`#tpl-${host.dataset.use}`); if (!tpl) return;
  host.append(tpl.content.cloneNode(true));
  if (host.dataset.active) host.dataset.active.split(',').forEach((k) => { const b = $(`[data-key="${k}"]`, host); if (b) b.setAttribute(b.hasAttribute('data-current') ? 'aria-current' : 'aria-pressed', 'true'); });
  $$('[data-bind]', host).forEach((e) => { if (host.dataset[e.dataset.bind] != null) e.textContent = host.dataset[e.dataset.bind]; });
  $$('[data-hide]', host).forEach((e) => { if ((host.dataset.omit || '').split(',').includes(e.dataset.hide)) e.remove(); });
});
$$('[data-ic]').forEach((e) => { e.outerHTML = ic(e.dataset.ic, e.className); });
$$('[data-flowpos]').forEach((e) => { const [l, t, w, hh] = e.dataset.flowpos.split(',').map(Number); e.style.left = l + '%'; e.style.top = t + '%'; if (!Number.isNaN(w)) e.style.width = w + '%'; if (!Number.isNaN(hh)) e.style.height = hh + '%'; });
$$('[data-pos]').forEach((e) => { const [l, t, w, hh] = e.dataset.pos.split(','); if (l !== '') e.style.left = l + 'px'; if (t !== '') e.style.top = t + 'px'; if (w) e.style.width = w + 'px'; if (hh) e.style.height = hh + 'px'; });
$$('[data-rb]').forEach((e) => { const [r, b] = e.dataset.rb.split(','); if (r !== '') e.style.right = r + 'px'; if (b !== '' && b != null) e.style.bottom = b + 'px'; });
$$('[data-size]').forEach((e) => { const [w, hh] = e.dataset.size.split(','); if (w) e.style.width = w + 'px'; if (hh) e.style.height = hh + 'px'; });
$$('[data-fill]').forEach((e) => { e.style.background = e.dataset.fill; });
$$('[data-cols]').forEach((e) => { e.style.gridTemplateColumns = e.dataset.cols; });

if (only) { const s = document.getElementById(only); if (s) s.classList.add('is-only'); }
else {
  $$('.screen').forEach((s) => {
    const fig = h('figure', 'shot', `<figcaption><b>${s.dataset.title || s.id}</b><span>${s.dataset.note || ''}</span><a href="?screen=${s.id}&theme=${root.dataset.theme || 'light'}">open at 1440×900</a></figcaption><div class="shot__fit"></div>`);
    s.before(fig); $('.shot__fit', fig).append(s);
  });
  const fit = () => root.style.setProperty('--fit', Math.min(1, (root.clientWidth - 48) / 1440).toFixed(4));
  fit(); addEventListener('resize', fit);
}
applyTheme(qs.get('theme') === 'dark' ? 'dark' : qs.get('theme') === 'light' ? 'light' : (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'), qs.get('palette') || 'graphite');
$$('[data-set-theme]').forEach((b) => b.addEventListener('click', () => { const v = b.dataset.setTheme; applyTheme(v === 'light' ? 'light' : 'dark', v); }));
$$('[data-set-motion]').forEach((b) => b.addEventListener('click', () => { const on = root.dataset.hqMotion === 'reduce'; if (on) delete root.dataset.hqMotion; else root.dataset.hqMotion = 'reduce'; b.setAttribute('aria-pressed', String(!on)); }));

$$('.board[data-board]').forEach((el) => { if (only && !el.closest('.is-only')) return; buildBoard(el); if (el._st && el._st.cfg.live) liveBoard(el); });

/* Compare: swipe divider (pointer and keys), derived overlay slider, blink */
$$('.swipe').forEach((sw) => {
  const set = (p) => { p = Math.max(0, Math.min(100, p)); sw.style.setProperty('--split', p + '%'); const bar = $('.swipe__bar', sw); if (bar) bar.setAttribute('aria-valuenow', Math.round(p)); const out = $('[data-bind="split"]', sw); if (out) out.textContent = Math.round(p) + '%'; sw._p = p; };
  sw._p = 46;
  const move = (ev) => { const r = sw.getBoundingClientRect(); set((ev.clientX - r.left) / r.width * 100); };
  sw.addEventListener('pointerdown', (ev) => { sw.setPointerCapture(ev.pointerId); move(ev); sw.addEventListener('pointermove', move); });
  sw.addEventListener('pointerup', () => sw.removeEventListener('pointermove', move));
  sw.addEventListener('keydown', (ev) => { if (ev.key === 'ArrowLeft') set(sw._p - (ev.shiftKey ? 10 : 1)); if (ev.key === 'ArrowRight') set(sw._p + (ev.shiftKey ? 10 : 1)); });
});
$$('[data-mix]').forEach((rg) => {
  const stage = $(rg.dataset.mix); const move = (ev) => { const r = rg.getBoundingClientRect(), p = Math.max(0, Math.min(1, (ev.clientX - r.left) / r.width)); rg.style.setProperty('--at', p * 100 + '%'); stage.style.setProperty('--mix', p); const out = $('[data-bind="mix"]'); if (out) out.textContent = Math.round(p * 100) + '%'; };
  rg.addEventListener('pointerdown', (ev) => { rg.setPointerCapture(ev.pointerId); move(ev); rg.addEventListener('pointermove', move); });
  rg.addEventListener('pointerup', () => rg.removeEventListener('pointermove', move));
});
$$('[data-blink]').forEach((b) => { const stage = $(b.dataset.blink); const on = () => stage.classList.add('is-b'), off = () => stage.classList.remove('is-b'); b.addEventListener('pointerdown', on); b.addEventListener('pointerup', off); b.addEventListener('pointerleave', off); });

/* Flow player: step along the thread */
$$('.player').forEach((pl) => {
  const shots = $$('.pshot', pl), film = $$('.film .step', pl), beads = $$('.beadline .bead', pl);
  shots.forEach((sh) => { const lk = $('.plink', sh); if (!lk) return; const [x, y] = lk.dataset.from.split(',').map(Number); lk.style.left = x + 'px'; lk.style.top = y + 'px'; lk.style.width = 680 - x + 56 - 8 + 'px'; });
  let i = +(pl.dataset.step || 2);
  const go = (n) => {
    i = Math.max(0, Math.min(shots.length - 1, n)); pl.style.setProperty('--i', i);
    film.forEach((f, k) => k === i ? f.setAttribute('aria-current', 'step') : f.removeAttribute('aria-current'));
    beads.forEach((b, k) => { k === i ? b.setAttribute('aria-current', 'step') : b.removeAttribute('aria-current'); b.classList.toggle('is-done', k < i); });
    const cur = beads[i]; if (cur) cur.parentElement.style.setProperty('--done', Math.max(0, cur.offsetLeft - 14 + cur.offsetWidth / 2) + 'px');
  };
  pl.addEventListener('click', (ev) => { const b = ev.target.closest('[data-go]'); if (b) go(b.dataset.go === 'next' ? i + 1 : b.dataset.go === 'prev' ? i - 1 : 0); });
  pl.addEventListener('keydown', (ev) => { if (ev.key === 'ArrowRight') go(i + 1); if (ev.key === 'ArrowLeft') go(i - 1); if (ev.key === 'Home') go(0); });
  go(i);
});
})();
