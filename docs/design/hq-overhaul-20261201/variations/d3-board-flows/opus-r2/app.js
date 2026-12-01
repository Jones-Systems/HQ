/* Drafting Table: core helpers, icons, synthetic captures, shell. All data is fictional. */
'use strict';
const PARAMS = new URLSearchParams(location.search);

/* ---------- Icons (16px grid, 1.5 stroke, currentColor) ---------- */
const F = 'data-css="fill:currentColor;stroke:none"';
const ICONS = {
  select: '<path d="M3.5 2.5l9 4.2-3.9 1.2-1.3 3.9z"/>',
  hand: '<path d="M5 8.2V4.6a1 1 0 0 1 2 0V8M7 7.6V3.4a1 1 0 0 1 2 0v4.2M9 7.6V4.4a1 1 0 0 1 2 0v4.8c0 2.9-1.6 4.4-4 4.4-1.9 0-3-.9-3.9-2.8L2.3 8.6a1 1 0 0 1 1.6-1.1L5 8.9"/>',
  artboard: '<rect x="2.5" y="4.5" width="11" height="9" rx="1.2"/><path d="M2.5 2.2h5"/>',
  note: '<path d="M3 2.5h10v7l-4 4H3z"/><path d="M9 13.5v-4h4"/>',
  connector: '<circle cx="3.5" cy="12.5" r="1.5"/><path d="M5 12.5h3a2 2 0 0 0 2-2v-5a2 2 0 0 1 2-2h1.5"/><path d="M12 1.8l1.8 1.7L12 5.2"/>',
  plus: '<path d="M8 3v10M3 8h10"/>',
  undo: '<path d="M5.5 4L3 6.5 5.5 9"/><path d="M3 6.5h6.5a3.5 3.5 0 0 1 0 7H7"/>',
  redo: '<path d="M10.5 4L13 6.5 10.5 9"/><path d="M13 6.5H6.5a3.5 3.5 0 0 0 0 7H9"/>',
  zoomin: '<circle cx="7" cy="7" r="4.5"/><path d="M10.5 10.5L14 14M7 5v4M5 7h4"/>',
  zoomout: '<circle cx="7" cy="7" r="4.5"/><path d="M10.5 10.5L14 14M5 7h4"/>',
  fit: '<path d="M2.5 6V2.5H6M10 2.5h3.5V6M13.5 10v3.5H10M6 13.5H2.5V10"/>',
  fitsel: '<path d="M2.5 6V2.5H6M10 2.5h3.5V6M13.5 10v3.5H10M6 13.5H2.5V10"/><rect x="5.5" y="5.5" width="5" height="5" rx="1"/>',
  minimap: '<rect x="2" y="3" width="12" height="10" rx="1.5"/><rect x="7.5" y="7.5" width="4.5" height="3.5" rx=".6"/>',
  chevd: '<path d="M4.5 6.5L8 10l3.5-3.5"/>', chevr: '<path d="M6.5 4.5L10 8l-3.5 3.5"/>', chevl: '<path d="M9.5 4.5L6 8l3.5 3.5"/>', chevu: '<path d="M4.5 9.5L8 6l3.5 3.5"/>',
  play: `<path d="M5 3.3v9.4l7.3-4.7z" ${F}/>`,
  prev: '<path d="M10 3.5L5.5 8l4.5 4.5"/>', next: '<path d="M6 3.5l4.5 4.5L6 12.5"/>',
  start: `<path d="M4 3.5v9"/><path d="M12.5 3.8L6.5 8l6 4.2z" ${F}/>`,
  back: '<path d="M6 4.5L3 7.5l3 3"/><path d="M3 7.5h7a3 3 0 0 1 0 6H8"/>',
  compare: '<rect x="2" y="3" width="5" height="10" rx="1"/><rect x="9" y="3" width="5" height="10" rx="1"/>',
  external: '<path d="M9 2.5h4.5V7M13.5 2.5L8 8M11 9.5v3a1 1 0 0 1-1 1H3.5a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1h3"/>',
  duplicate: '<rect x="5.5" y="5.5" width="8" height="8" rx="1.5"/><path d="M3.5 10.5h-.2a1 1 0 0 1-1-1V3.3a1 1 0 0 1 1-1h6.2a1 1 0 0 1 1 1v.2"/>',
  lock: '<rect x="3.5" y="7" width="9" height="6.5" rx="1.5"/><path d="M5.5 7V5a2.5 2.5 0 0 1 5 0v2"/>',
  unlock: '<rect x="3.5" y="7" width="9" height="6.5" rx="1.5"/><path d="M5.5 7V5a2.5 2.5 0 0 1 4.8-1"/>',
  eye: '<path d="M1.5 8s2.4-4.5 6.5-4.5S14.5 8 14.5 8s-2.4 4.5-6.5 4.5S1.5 8 1.5 8z"/><circle cx="8" cy="8" r="2"/>',
  eyeoff: '<path d="M1.5 8s2.4-4.5 6.5-4.5S14.5 8 14.5 8s-2.4 4.5-6.5 4.5S1.5 8 1.5 8z"/><path d="M2.5 2.5l11 11"/>',
  more: `<circle cx="3.5" cy="8" r="1.2" ${F}/><circle cx="8" cy="8" r="1.2" ${F}/><circle cx="12.5" cy="8" r="1.2" ${F}/>`,
  alignl: '<path d="M2.5 2v12"/><rect x="5" y="4" width="8" height="3" rx=".8"/><rect x="5" y="9" width="5" height="3" rx=".8"/>',
  alignc: '<path d="M8 2v12"/><rect x="3" y="4" width="10" height="3" rx=".8"/><rect x="5" y="9" width="6" height="3" rx=".8"/>',
  alignr: '<path d="M13.5 2v12"/><rect x="3" y="4" width="8" height="3" rx=".8"/><rect x="6" y="9" width="5" height="3" rx=".8"/>',
  alignt: '<path d="M2 2.5h12"/><rect x="4" y="5" width="3" height="8" rx=".8"/><rect x="9" y="5" width="3" height="5" rx=".8"/>',
  alignm: '<path d="M2 8h12"/><rect x="4" y="3" width="3" height="10" rx=".8"/><rect x="9" y="5" width="3" height="6" rx=".8"/>',
  alignb: '<path d="M2 13.5h12"/><rect x="4" y="3" width="3" height="8" rx=".8"/><rect x="9" y="6" width="3" height="5" rx=".8"/>',
  disth: '<path d="M2.5 2v12M13.5 2v12"/><rect x="6" y="4.5" width="4" height="7" rx=".8"/>',
  distv: '<path d="M2 2.5h12M2 13.5h12"/><rect x="4.5" y="6" width="7" height="4" rx=".8"/>',
  tidy: '<rect x="2.5" y="2.5" width="4.5" height="4.5" rx="1"/><rect x="9" y="2.5" width="4.5" height="4.5" rx="1"/><rect x="2.5" y="9" width="4.5" height="4.5" rx="1"/><path d="M11.25 9.5v3.5M9.5 11.25H13"/>',
  group: '<rect x="2" y="2" width="12" height="12" rx="1.5" stroke-dasharray="2 2"/><rect x="4.5" y="4.5" width="3" height="3" rx=".5"/><rect x="8.5" y="8.5" width="3" height="3" rx=".5"/>',
  layers: '<path d="M8 2l6 3.5-6 3.5-6-3.5z"/><path d="M2 8.5L8 12l6-3.5"/>',
  search: '<circle cx="7" cy="7" r="4.5"/><path d="M10.5 10.5L14 14"/>',
  check: '<path d="M3 8.5l3 3 7-7"/>',
  checkc: '<circle cx="8" cy="8" r="6"/><path d="M5.5 8.2l1.8 1.8 3.4-3.6"/>',
  alert: '<path d="M8 2.5l6 10.5H2z"/><path d="M8 6.5v3M8 11.3v.1"/>',
  xc: '<circle cx="8" cy="8" r="6"/><path d="M6 6l4 4M10 6l-4 4"/>',
  x: '<path d="M4 4l8 8M12 4l-8 8"/>',
  info: '<circle cx="8" cy="8" r="6"/><path d="M8 7.2v4M8 5v.1"/>',
  flag: '<path d="M3.5 14V2.5M3.5 3h8l-1.5 3 1.5 3h-8"/>',
  link: '<path d="M6.5 9.5l3-3"/><path d="M7 4.5l1-1a2.8 2.8 0 0 1 4 4l-1 1M9 11.5l-1 1a2.8 2.8 0 0 1-4-4l1-1"/>',
  unlink: '<path d="M7 4.5l1-1a2.8 2.8 0 0 1 4 4l-1 1M9 11.5l-1 1a2.8 2.8 0 0 1-4-4l1-1M2.5 2.5l11 11"/>',
  comment: '<path d="M2.5 3.5h11v7.5H7l-3 2.5V11H2.5z"/>',
  keyboard: '<rect x="1.5" y="4" width="13" height="8.5" rx="1.5"/><path d="M4 7h.1M6.5 7h.1M9 7h.1M11.5 7h.1M5 10h6"/>',
  gear: '<circle cx="8" cy="8" r="2.3"/><path d="M8 1.8v2M8 12.2v2M1.8 8h2M12.2 8h2M3.6 3.6l1.4 1.4M11 11l1.4 1.4M3.6 12.4L5 11M11 5l1.4-1.4"/>',
  hash: '<path d="M6 2.5L5 13.5M11 2.5l-1 11M2.5 6h11M2 10h11"/>',
  social: '<circle cx="8" cy="8" r="1.5"/><path d="M5 5a4.2 4.2 0 0 0 0 6M11 5a4.2 4.2 0 0 1 0 6M3 3a7 7 0 0 0 0 10M13 3a7 7 0 0 1 0 10"/>',
  work: '<rect x="2" y="2.5" width="3.5" height="8" rx="1"/><rect x="6.25" y="2.5" width="3.5" height="11" rx="1"/><rect x="10.5" y="2.5" width="3.5" height="6" rx="1"/>',
  wiki: '<path d="M2 3.5c2-.8 4-.8 6 .5v9.5c-2-1.3-4-1.3-6-.5zM14 3.5c-2-.8-4-.8-6 .5v9.5c2-1.3 4-1.3 6-.5z"/>',
  sun: '<circle cx="8" cy="8" r="2.8"/><path d="M8 1.5v1.5M8 13v1.5M1.5 8H3M13 8h1.5M3.4 3.4l1 1M11.6 11.6l1 1M3.4 12.6l1-1M11.6 4.4l1-1"/>',
  moon: '<path d="M13 9.5A5.5 5.5 0 0 1 6.5 3a5.5 5.5 0 1 0 6.5 6.5z"/>',
  monitor: '<rect x="2" y="3" width="12" height="8.5" rx="1.2"/><path d="M6 14h4M8 11.5V14"/>',
  sidel: '<rect x="2" y="3" width="12" height="10" rx="1.5"/><path d="M6 3v10"/>',
  sider: '<rect x="2" y="3" width="12" height="10" rx="1.5"/><path d="M10 3v10"/>',
  screen: '<rect x="2" y="3" width="12" height="9.5" rx="1.2"/><path d="M2 5.7h12"/>',
  component: '<path d="M8 1.8l2.6 2.6L8 7 5.4 4.4zM8 9l2.6 2.6L8 14.2l-2.6-2.6zM4.4 5.4L7 8l-2.6 2.6L1.8 8zM11.6 5.4L14.2 8l-2.6 2.6L9 8z"/>',
  reference: '<path d="M4 2.5h8v11l-4-3-4 3z"/>',
  flow: '<circle cx="3.5" cy="4" r="1.5"/><circle cx="12.5" cy="12" r="1.5"/><path d="M5 4h4.5a2 2 0 0 1 0 4h-3a2 2 0 0 0 0 4H11"/>',
  arrowr: '<path d="M3 8h10M9.5 4.5L13 8l-3.5 3.5"/>', arrowl: '<path d="M13 8H3M6.5 4.5L3 8l3.5 3.5"/>',
  arrowd: '<path d="M8 3v10M4.5 9.5L8 13l3.5-3.5"/>',
  swap: '<path d="M3 5.5h10M10.5 3L13 5.5 10.5 8M13 10.5H3M5.5 8L3 10.5 5.5 13"/>',
  filter: '<path d="M2.5 3.5h11l-4.2 5v4.5l-2.6-1.3V8.5z"/>',
  sort: '<path d="M5 3v10M2.5 10.5L5 13l2.5-2.5M11 13V3M8.5 5.5L11 3l2.5 2.5"/>',
  upload: '<path d="M8 10.5V2.5M5 5.5l3-3 3 3M2.5 10v2.5a1 1 0 0 0 1 1h9a1 1 0 0 0 1-1V10"/>',
  star: `<path d="M8 1.8l1.9 3.9 4.3.6-3.1 3 .7 4.3L8 11.6l-3.8 2 .7-4.3-3.1-3 4.3-.6z" ${F}/>`,
  globe: '<circle cx="8" cy="8" r="6"/><path d="M2 8h12M8 2c2.2 2.2 2.2 9.8 0 12M8 2c-2.2 2.2-2.2 9.8 0 12"/>',
  app: '<rect x="4.5" y="1.8" width="7" height="12.4" rx="1.6"/><path d="M7 12h2"/>',
  page: '<path d="M4 2h5.5L12.5 5v9H4z"/><path d="M9.5 2v3h3"/>',
  pin: '<path d="M8 14.5s4.5-4.2 4.5-7.7a4.5 4.5 0 0 0-9 0c0 3.5 4.5 7.7 4.5 7.7z"/><circle cx="8" cy="6.8" r="1.6"/>',
  folder: '<path d="M2 4.5a1 1 0 0 1 1-1h3.2l1.5 1.5H13a1 1 0 0 1 1 1V12a1 1 0 0 1-1 1H3a1 1 0 0 1-1-1z"/>',
  grid: '<rect x="2.5" y="2.5" width="4.5" height="4.5" rx="1"/><rect x="9" y="2.5" width="4.5" height="4.5" rx="1"/><rect x="2.5" y="9" width="4.5" height="4.5" rx="1"/><rect x="9" y="9" width="4.5" height="4.5" rx="1"/>',
  outline: '<path d="M2.5 3.5h11M5 8h8.5M5 12.5h8.5M2.5 6v6.5"/>',
  storyboard: '<rect x="1.5" y="3.5" width="5" height="4" rx=".8"/><rect x="9.5" y="3.5" width="5" height="4" rx=".8"/><path d="M6.5 5.5h3"/><rect x="5.5" y="10" width="5" height="3.5" rx=".8"/>',
  player: '<rect x="2" y="3" width="12" height="10" rx="1.5"/><path d="M6.5 6v4l3.5-2z"/>',
  mapview: '<circle cx="4" cy="4.5" r="1.8"/><circle cx="12" cy="4.5" r="1.8"/><circle cx="8" cy="12" r="1.8"/><path d="M5.8 4.5h4.4M5 6.1l2 4.2M11 6.1l-2 4.2"/>',
  strip: '<rect x="1.5" y="3" width="3.6" height="10" rx=".8"/><rect x="6.2" y="3" width="3.6" height="10" rx=".8"/><rect x="10.9" y="3" width="3.6" height="10" rx=".8"/>',
  overlay: '<rect x="2" y="2" width="8.5" height="8.5" rx="1"/><rect x="5.5" y="5.5" width="8.5" height="8.5" rx="1"/>',
  swipe: '<rect x="2" y="3" width="12" height="10" rx="1.2"/><path d="M8 1.5v13"/>',
  matrix: '<rect x="2" y="2.5" width="3.5" height="4.5" rx=".6"/><rect x="6.25" y="2.5" width="3.5" height="4.5" rx=".6"/><rect x="10.5" y="2.5" width="3.5" height="4.5" rx=".6"/><rect x="2" y="9" width="3.5" height="4.5" rx=".6"/><rect x="6.25" y="9" width="3.5" height="4.5" rx=".6"/><rect x="10.5" y="9" width="3.5" height="4.5" rx=".6"/>',
  box: '<rect x="2.5" y="3.5" width="11" height="9" rx="1"/>',
  arrowtool: '<path d="M3 13L13 3M7 3h6v6"/>',
  pen: '<path d="M10.5 2.5l3 3-8 8H2.5v-3z"/>',
  eraser: '<path d="M6 13.5h7.5M2.8 9.6l6.3-6.3a1.2 1.2 0 0 1 1.7 0l2.4 2.4a1.2 1.2 0 0 1 0 1.7l-5.4 5.4H5.6z"/>',
  onion: '<circle cx="6" cy="8" r="4.2"/><circle cx="10" cy="8" r="4.2"/>',
  blink: '<path d="M1.5 8s2.4-4.5 6.5-4.5S14.5 8 14.5 8s-2.4 4.5-6.5 4.5S1.5 8 1.5 8z"/><path d="M8 6v4"/>',
  diff: '<rect x="2.5" y="2.5" width="11" height="11" rx="1.5"/><path d="M6 6.5h4M8 4.5v4M6 11h4"/>',
  clock: '<circle cx="8" cy="8" r="6"/><path d="M8 4.5V8l2.5 1.5"/>',
  refresh: '<path d="M13 8a5 5 0 1 1-1.5-3.6M13 2.5v3h-3"/>',
  hotspot: '<rect x="2.5" y="4" width="11" height="8" rx="2" stroke-dasharray="2 1.6"/><path d="M8 8h.1"/>',
  live: '<rect x="1.5" y="3" width="13" height="9" rx="1.5"/><path d="M5.5 14h5"/><path d="M7 5.8v3.4L9.8 7.5z"/>',
  token: '<circle cx="5.5" cy="5.5" r="3"/><rect x="8.5" y="8.5" width="5" height="5" rx="1"/>',
  motion: '<path d="M1.5 11c2.5 0 3-6 6.5-6s4 6 6.5 6"/>',
  code: '<path d="M5.5 4.5L2 8l3.5 3.5M10.5 4.5L14 8l-3.5 3.5"/>',
  tag: '<path d="M2.5 2.5h5l6 6-5 5-6-6z"/><circle cx="5.5" cy="5.5" r="1"/>',
  shield: '<path d="M8 1.8l5 2v4c0 3.2-2.2 5.3-5 6.4-2.8-1.1-5-3.2-5-6.4v-4z"/>',
  trash: '<path d="M3 4.5h10M6.5 4.5V3h3v1.5M4.5 4.5l.6 9h5.8l.6-9"/>',
  paste: '<rect x="3.5" y="3" width="9" height="11" rx="1.5"/><path d="M6 3V2h4v1"/>',
  cut: '<circle cx="4.5" cy="11.5" r="2"/><circle cx="11.5" cy="11.5" r="2"/><path d="M6 10l6-7.5M10 10L4 2.5"/>',
  front: '<rect x="2" y="2" width="8" height="8" rx="1"/><rect x="6" y="6" width="8" height="8" rx="1"/>',
  rename: '<path d="M6 3h4M6 13h4M8 3v10"/>',
  record: `<circle cx="8" cy="8" r="5.5"/><circle cx="8" cy="8" r="2.5" ${F}/>`,
  question: '<circle cx="8" cy="8" r="6"/><path d="M6.3 6.2a1.8 1.8 0 0 1 3.5.6c0 1.2-1.8 1.5-1.8 2.6M8 11.3v.1"/>',
  grip: `<circle cx="6" cy="4" r="1" ${F}/><circle cx="10" cy="4" r="1" ${F}/><circle cx="6" cy="8" r="1" ${F}/><circle cx="10" cy="8" r="1" ${F}/><circle cx="6" cy="12" r="1" ${F}/><circle cx="10" cy="12" r="1" ${F}/>`,
  gripv: `<circle cx="6.5" cy="5" r="1" ${F}/><circle cx="9.5" cy="5" r="1" ${F}/><circle cx="6.5" cy="8" r="1" ${F}/><circle cx="9.5" cy="8" r="1" ${F}/><circle cx="6.5" cy="11" r="1" ${F}/><circle cx="9.5" cy="11" r="1" ${F}/>`,
  sparkle: '<path d="M8 2v3M8 11v3M2 8h3M11 8h3M4 4l1.8 1.8M10.2 10.2L12 12M4 12l1.8-1.8M10.2 5.8L12 4"/>',
  image: '<rect x="2" y="3" width="12" height="10" rx="1.5"/><circle cx="6" cy="6.5" r="1.2"/><path d="M2.5 12l3.5-3.5 2.5 2.5 2-2 3 3"/>',
  sizew: '<path d="M2 8h12M4.5 5.5L2 8l2.5 2.5M11.5 5.5L14 8l-2.5 2.5"/>',
  ratio: '<path d="M5.5 10.5L10.5 5.5"/><path d="M6.5 4.5l1-1a2.8 2.8 0 0 1 4 4l-1 1M9.5 11.5l-1 1a2.8 2.8 0 0 1-4-4l1-1"/>',
};
const I = (name, cls = '') => `<svg class="ico ${cls}" viewBox="0 0 16 16" aria-hidden="true">${ICONS[name] || ''}</svg>`;
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const px = (o) => Object.entries(o).map(([k, v]) => `${k}:${typeof v === 'number' ? v + 'px' : v}`).join(';');

/* ---------- Synthetic captures (fictional brands; fixed colours: they never follow HQ chrome) ---------- */
const SV = (w, h, inner, par = 'xMidYMin slice') => `<svg viewBox="0 0 ${w} ${h}" preserveAspectRatio="${par}" xmlns="http://www.w3.org/2000/svg">${inner}</svg>`;
const R = (x, y, w, h, f, rx = 0, ex = '') => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${rx}" fill="${f}" ${ex}/>`;
const TX = (x, y, s, f, t, o = {}) => `<text x="${x}" y="${y}" font-family="${o.fam || 'Georgia, serif'}" font-size="${s}" font-weight="${o.w || 400}" fill="${f}" text-anchor="${o.a || 'start'}" ${o.ls ? `letter-spacing="${o.ls}"` : ''}>${t}</text>`;
const LN = (x, y, w, n, f, h = 10, gap = 20) => Array.from({ length: n }, (_, i) => R(x, y + i * gap, Math.round(w * [1, .94, .82, .9, .64, .76][i % 6]), h, f, h / 2)).join('');
const SANS = 'Helvetica, Arial, sans-serif';
const LK = { cream: '#F6F1E7', paper: '#FFFDF8', ink: '#233127', green: '#2F5D46', terra: '#C9693F', sand: '#E7DCC6', line: '#D9CFBC', mute: '#A39A88', dim: '#CFC6B4' };
const lkNav = (active = '') => R(0, 0, 1280, 68, LK.paper) + R(0, 67, 1280, 1, '#E3DACA') + TX(56, 44, 25, LK.ink, 'Larkspur') + TX(170, 44, 13, LK.mute, 'TEA CO.', { fam: SANS, ls: 2 })
  + ['Shop', 'Blends', 'Journal', 'Visit'].map((t, i) => TX(780 + i * 92, 40, 15, t === active ? LK.ink : '#7C7466', t, { fam: SANS })).join('') + `<circle cx="1214" cy="34" r="15" fill="${LK.green}"/>` + R(1206, 28, 16, 12, LK.paper, 3);
const teapot = (cx, cy, s, body = LK.green, lid = LK.terra) => `<g transform="translate(${cx} ${cy}) scale(${s})"><ellipse cx="0" cy="20" rx="120" ry="100" fill="${body}"/><rect x="-46" y="-96" width="92" height="22" rx="11" fill="${lid}"/><circle cx="0" cy="-104" r="14" fill="${lid}"/><path d="M110 0 q70 -10 80 -70" stroke="${body}" stroke-width="22" fill="none" stroke-linecap="round"/><path d="M-112 -10 q-80 10 -60 90" stroke="${body}" stroke-width="18" fill="none"/></g>`;
const lkSummary = (x, y, btn, btnFill = LK.green) => R(x, y, 380, 380, LK.paper, 18, `stroke="${LK.line}"`) + TX(x + 28, y + 50, 22, LK.ink, 'Order summary')
  + [0, 1, 2].map((i) => LN(x + 28, y + 84 + i * 44, 180, 1, LK.dim) + R(x + 300, y + 84 + i * 44, 52, 10, LK.mute, 5)).join('') + R(x + 28, y + 226, 324, 1, LK.line)
  + TX(x + 28, y + 264, 18, LK.ink, 'Total', { fam: SANS, w: 700 }) + TX(x + 352, y + 264, 18, LK.ink, '£38.50', { fam: SANS, w: 700, a: 'end' })
  + (btn ? R(x + 28, y + 296, 324, 54, btnFill, 27) + TX(x + 190, y + 330, 17, '#fff', btn, { fam: SANS, w: 700, a: 'middle' }) : '');
const field = (x, y, w, label, val = '') => TX(x, y, 14, '#6F6858', label, { fam: SANS, w: 600 }) + R(x, y + 12, w, 50, '#fff', 10, `stroke="${LK.line}" stroke-width="1.5"`) + (val ? TX(x + 18, y + 44, 16, LK.ink, val, { fam: SANS }) : '');
const CAP = {
  'lk-home-v1': () => SV(1280, 800, R(0, 0, 1280, 800, LK.cream) + lkNav('Shop') + TX(56, 210, 70, LK.ink, 'Slow tea,') + TX(56, 290, 70, LK.ink, 'well kept.')
    + LN(56, 330, 460, 3, LK.dim, 12, 26) + R(56, 430, 290, 58, LK.terra, 29) + TX(201, 466, 18, '#fff', 'Shop the autumn blend', { fam: SANS, w: 700, a: 'middle' })
    + R(690, 112, 534, 440, LK.sand, 28) + teapot(950, 350, .95) + [0, 1, 2].map((i) => R(56 + i * 392, 610, 360, 130, LK.paper, 16, `stroke="${LK.line}"`) + `<circle cx="${100 + i * 392}" cy="652" r="18" fill="${[LK.green, LK.terra, '#B59B6A'][i]}"/>` + LN(132 + i * 392, 642, 200, 3, LK.dim, 9, 22)).join('')),
  'lk-home-v2': () => SV(1280, 800, R(0, 0, 1280, 800, LK.cream) + lkNav('Shop') + R(0, 68, 1280, 420, LK.green) + TX(56, 220, 64, LK.cream, 'The autumn blend') + LN(56, 260, 430, 3, '#8FB09B', 12, 26)
    + R(56, 360, 230, 56, LK.cream, 28) + TX(171, 395, 18, LK.green, 'Shop now', { fam: SANS, w: 700, a: 'middle' }) + R(306, 360, 200, 56, 'none', 28, `stroke="${LK.cream}" stroke-width="2"`) + TX(406, 395, 18, LK.cream, 'Our farms', { fam: SANS, w: 600, a: 'middle' })
    + `<circle cx="960" cy="290" r="170" fill="${LK.terra}"/>` + teapot(960, 300, .7, LK.cream, LK.green)
    + [0, 1, 2].map((i) => R(56 + i * 392, 530, 360, 230, LK.paper, 16, `stroke="${LK.line}"`) + R(72 + i * 392, 546, 328, 130, [LK.sand, '#E3E9DD', '#F0DCCF'][i], 10) + LN(72 + i * 392, 696, 220, 2, LK.dim, 10, 22) + R(330 + i * 392, 696, 70, 10, LK.terra, 5)).join('')),
  'lk-cart': () => SV(1280, 800, R(0, 0, 1280, 800, LK.cream) + lkNav() + TX(56, 140, 42, LK.ink, 'Your basket')
    + [0, 1, 2].map((i) => R(56, 180 + i * 116, 700, 96, LK.paper, 14, `stroke="${LK.line}"`) + R(72, 196 + i * 116, 64, 64, [LK.sand, '#E3E9DD', '#F0DCCF'][i], 10) + LN(160, 206 + i * 116, 260, 2, LK.dim, 10, 24) + R(640, 214 + i * 116, 92, 12, LK.mute, 6)).join('')
    + R(56, 560, 200, 18, LK.terra, 9, 'opacity=".25"') + TX(70, 574, 14, LK.terra, 'Apply promo code', { fam: SANS, w: 700 }) + lkSummary(844, 180, 'Continue to payment')),
  'lk-payment': () => SV(1280, 800, R(0, 0, 1280, 800, LK.cream) + lkNav() + TX(56, 106, 14, '#7C7466', '‹ Back to basket', { fam: SANS, w: 600 }) + TX(56, 160, 42, LK.ink, 'Payment')
    + field(56, 210, 520, 'Name on card', 'A. Example') + field(56, 300, 520, 'Card number', '•••• •••• •••• 4242') + field(56, 390, 250, 'Expiry', '09 / 28') + field(326, 390, 250, 'Security code', '•••')
    + R(56, 486, 18, 18, LK.green, 4) + TX(86, 501, 15, '#5A5446', 'Save card for next time', { fam: SANS }) + R(56, 600, 520, 56, LK.green, 28) + TX(316, 636, 18, '#fff', 'Pay now · £38.50', { fam: SANS, w: 700, a: 'middle' })
    + TX(56, 698, 14, LK.terra, 'Use a test card', { fam: SANS, w: 700 }) + lkSummary(844, 180, '')),
  'lk-declined': () => SV(1280, 800, R(0, 0, 1280, 800, LK.cream) + lkNav() + TX(56, 160, 42, LK.ink, 'Payment') + R(56, 186, 520, 60, '#FBE3DD', 12, 'stroke="#D9534F" stroke-width="1.5"')
    + `<circle cx="86" cy="216" r="11" fill="#C0392B"/>` + TX(108, 222, 16, '#8E2A1F', 'Card declined. Try another card.', { fam: SANS, w: 600 })
    + field(56, 280, 520, 'Card number', '•••• •••• •••• 0002') + field(56, 370, 250, 'Expiry', '09 / 28') + field(326, 370, 250, 'Security code', '•••')
    + R(56, 600, 520, 56, LK.green, 28) + TX(316, 636, 18, '#fff', 'Try again', { fam: SANS, w: 700, a: 'middle' }) + lkSummary(844, 180, '')),
  'lk-confirm': () => SV(1280, 800, R(0, 0, 1280, 800, LK.cream) + lkNav() + `<circle cx="640" cy="200" r="54" fill="${LK.green}"/><path d="M612 202l20 20 38-40" stroke="#fff" stroke-width="10" fill="none" stroke-linecap="round" stroke-linejoin="round"/>`
    + TX(640, 320, 46, LK.ink, 'Order confirmed', { a: 'middle' }) + R(450, 350, 380, 12, LK.dim, 6) + R(500, 376, 280, 12, LK.dim, 6)
    + R(500, 420, 280, 54, 'none', 27, `stroke="${LK.green}" stroke-width="2"`) + TX(640, 454, 17, LK.green, 'Track order', { fam: SANS, w: 700, a: 'middle' }) + TX(640, 512, 14, LK.terra, 'Share receipt', { fam: SANS, w: 700, a: 'middle' })
    + R(340, 560, 600, 180, LK.paper, 16, `stroke="${LK.line}"`) + LN(372, 596, 300, 4, LK.dim, 10, 28)),
  'lk-status': () => SV(1280, 800, R(0, 0, 1280, 800, LK.cream) + lkNav() + TX(56, 150, 42, LK.ink, 'Order status') + R(96, 239, 1000, 3, LK.line)
    + R(96, 239, 360, 3, LK.green) + [0, 1, 2, 3].map((i) => `<circle cx="${96 + i * 333}" cy="240" r="16" fill="${i < 2 ? LK.green : LK.paper}" stroke="${i < 2 ? LK.green : LK.line}" stroke-width="3"/>` + R(56 + i * 333, 276, 90, 10, LK.dim, 5)).join('')
    + R(56, 340, 700, 380, LK.sand, 18) + `<path d="M120 640 C 260 520 420 600 560 420 S 700 380 720 380" stroke="${LK.green}" stroke-width="6" fill="none" stroke-dasharray="14 10"/>` + lkSummary(844, 340, '')),
  'lk-gift': () => SV(1280, 800, R(0, 0, 1280, 800, LK.cream) + lkNav() + TX(56, 150, 42, LK.ink, 'Add a gift note') + R(56, 190, 700, 260, '#fff', 14, `stroke="${LK.line}" stroke-width="1.5"`) + LN(84, 222, 420, 3, LK.dim, 10, 26)
    + R(56, 480, 220, 54, LK.green, 27) + TX(166, 514, 17, '#fff', 'Save note', { fam: SANS, w: 700, a: 'middle' }) + lkSummary(844, 190, '')),
  'lk-m-home-v1': () => SV(390, 1100, R(0, 0, 390, 1100, LK.cream) + R(0, 0, 390, 64, LK.paper) + TX(20, 42, 22, LK.ink, 'Larkspur') + R(340, 26, 28, 3, LK.ink) + R(340, 34, 28, 3, LK.ink) + R(340, 42, 28, 3, LK.ink)
    + R(20, 84, 350, 260, LK.sand, 20) + teapot(195, 222, .62) + TX(20, 400, 40, LK.ink, 'Slow tea,') + TX(20, 446, 40, LK.ink, 'well kept.') + LN(20, 474, 330, 3, LK.dim, 10, 22)
    + R(20, 556, 350, 52, LK.terra, 26) + TX(195, 588, 16, '#fff', 'Shop the autumn blend', { fam: SANS, w: 700, a: 'middle' })
    + [0, 1, 2].map((i) => R(20, 640 + i * 120, 350, 100, LK.paper, 14, `stroke="${LK.line}"`) + `<circle cx="56" cy="${690 + i * 120}" r="16" fill="${[LK.green, LK.terra, '#B59B6A'][i]}"/>` + LN(88, 676 + i * 120, 220, 2, LK.dim, 9, 20)).join('')),
  'lk-m-home-v2': () => SV(390, 1100, R(0, 0, 390, 1100, LK.cream) + R(0, 0, 390, 64, LK.paper) + TX(20, 42, 22, LK.ink, 'Larkspur') + R(340, 26, 28, 3, LK.ink) + R(340, 34, 28, 3, LK.ink) + R(340, 42, 28, 3, LK.ink)
    + R(0, 64, 390, 470, LK.green) + `<circle cx="195" cy="210" r="110" fill="${LK.terra}"/>` + teapot(195, 222, .45, LK.cream, LK.green) + TX(20, 390, 38, LK.cream, 'The autumn blend') + LN(20, 414, 320, 2, '#8FB09B', 10, 22) + R(20, 468, 170, 48, LK.cream, 24) + TX(105, 498, 15, LK.green, 'Shop now', { fam: SANS, w: 700, a: 'middle' })
    + [0, 1].map((i) => R(20, 560 + i * 260, 350, 236, LK.paper, 16, `stroke="${LK.line}"`) + R(34, 574 + i * 260, 322, 140, [LK.sand, '#E3E9DD'][i], 10) + LN(34, 732 + i * 260, 220, 2, LK.dim, 10, 22) + R(286, 732 + i * 260, 70, 10, LK.terra, 5)).join('')),
  /* Fernwood Coffee: a fictional dark site (shows that captures keep their own colours in light chrome) */
  'fw-home': () => SV(1280, 800, R(0, 0, 1280, 800, '#1E1A17') + TX(56, 46, 24, '#F1E6D6', 'Fernwood') + ['Coffee', 'Subscribe', 'Cafés'].map((t, i) => TX(900 + i * 110, 42, 15, '#B9AA95', t, { fam: SANS })).join('')
    + TX(56, 230, 66, '#F1E6D6', 'Roasted on Fridays.') + LN(56, 270, 520, 3, '#5A4E44', 12, 26) + R(56, 370, 250, 56, '#D9A35F', 28) + TX(181, 405, 18, '#1E1A17', 'Start a subscription', { fam: SANS, w: 700, a: 'middle' })
    + `<circle cx="980" cy="300" r="180" fill="#3A2F27"/><ellipse cx="980" cy="300" rx="70" ry="110" fill="#7A5235" transform="rotate(24 980 300)"/><path d="M955 205 q40 95 0 190" stroke="#3A2F27" stroke-width="10" fill="none"/>`
    + [0, 1, 2].map((i) => R(56 + i * 392, 560, 360, 190, '#2A2420', 16) + LN(80 + i * 392, 596, 240, 3, '#5A4E44', 10, 24) + R(80 + i * 392, 700, 90, 12, '#D9A35F', 6)).join('')),
  'fw-pricing': () => SV(1280, 800, R(0, 0, 1280, 800, '#1E1A17') + TX(56, 46, 24, '#F1E6D6', 'Fernwood') + TX(640, 150, 48, '#F1E6D6', 'Pick your rhythm', { a: 'middle' })
    + [0, 1, 2].map((i) => R(110 + i * 360, 210, 330, 500, i === 1 ? '#3A2F27' : '#2A2420', 20, i === 1 ? 'stroke="#D9A35F" stroke-width="3"' : '') + TX(140 + i * 360, 270, 22, '#F1E6D6', ['Weekly', 'Fortnightly', 'Monthly'][i], { fam: SANS, w: 700 })
      + TX(140 + i * 360, 330, 40, '#D9A35F', ['£9', '£8', '£7'][i], { fam: SANS, w: 700 }) + LN(140 + i * 360, 370, 240, 5, '#5A4E44', 10, 28) + R(140 + i * 360, 620, 270, 52, i === 1 ? '#D9A35F' : '#4A3E35', 26)).join('')),
  'fw-m-home': () => SV(390, 1100, R(0, 0, 390, 1100, '#1E1A17') + TX(20, 44, 22, '#F1E6D6', 'Fernwood') + `<circle cx="195" cy="250" r="130" fill="#3A2F27"/><ellipse cx="195" cy="250" rx="50" ry="80" fill="#7A5235" transform="rotate(24 195 250)"/>`
    + TX(20, 450, 36, '#F1E6D6', 'Roasted on') + TX(20, 494, 36, '#F1E6D6', 'Fridays.') + LN(20, 522, 320, 3, '#5A4E44', 10, 22) + R(20, 600, 350, 52, '#D9A35F', 26) + TX(195, 632, 16, '#1E1A17', 'Start a subscription', { fam: SANS, w: 700, a: 'middle' })
    + [0, 1].map((i) => R(20, 690 + i * 190, 350, 170, '#2A2420', 16) + LN(40, 720 + i * 190, 240, 3, '#5A4E44', 10, 24)).join('')),
  /* Atlas Weekend Market: fictional reference site */
  'at-market': () => SV(1280, 800, R(0, 0, 1280, 800, '#FBF7EF') + R(0, 0, 1280, 72, '#1F2A44') + TX(56, 46, 24, '#FBF7EF', 'Atlas', { fam: SANS, w: 800 }) + TX(140, 46, 14, '#E3B23C', 'WEEKEND MARKET', { fam: SANS, w: 700, ls: 2 })
    + TX(56, 170, 46, '#1F2A44', 'This Saturday at the yard', { fam: SANS, w: 800 }) + LN(56, 200, 560, 2, '#D8D0C0', 12, 26)
    + Array.from({ length: 8 }, (_, i) => R(56 + (i % 4) * 296, 280 + Math.floor(i / 4) * 250, 272, 226, '#fff', 14, 'stroke="#E7DFCF"') + R(72 + (i % 4) * 296, 296 + Math.floor(i / 4) * 250, 240, 130, ['#E3B23C', '#C9D6C3', '#F2C7B5', '#B8C6E0'][i % 4], 10) + LN(72 + (i % 4) * 296, 444 + Math.floor(i / 4) * 250, 170, 2, '#D8D0C0', 10, 22)).join('')),
  /* Northpaw: fictional pet-care iOS app, phone captures */
  'np-welcome': () => SV(390, 844, R(0, 0, 390, 844, '#F4F7FB') + R(150, 14, 90, 24, '#0B0D10', 12) + `<circle cx="195" cy="300" r="120" fill="#DCEBEE"/><circle cx="160" cy="250" r="22" fill="#2D6A73"/><circle cx="230" cy="250" r="22" fill="#2D6A73"/><circle cx="135" cy="310" r="18" fill="#2D6A73"/><circle cx="255" cy="310" r="18" fill="#2D6A73"/><ellipse cx="195" cy="340" rx="48" ry="40" fill="#2D6A73"/>`
    + TX(195, 500, 30, '#14232A', 'Welcome to Northpaw', { fam: SANS, w: 800, a: 'middle' }) + R(55, 526, 280, 10, '#C5D2DA', 5) + R(85, 548, 220, 10, '#C5D2DA', 5) + R(24, 720, 342, 56, '#2D6A73', 16) + TX(195, 755, 18, '#fff', 'Get started', { fam: SANS, w: 700, a: 'middle' })),
  'np-plan': () => SV(390, 844, R(0, 0, 390, 844, '#F4F7FB') + R(150, 14, 90, 24, '#0B0D10', 12) + TX(24, 120, 30, '#14232A', 'Pick a plan', { fam: SANS, w: 800 }) + R(24, 140, 260, 10, '#C5D2DA', 5)
    + [0, 1, 2].map((i) => R(24, 180 + i * 150, 342, 130, '#fff', 18, i === 1 ? 'stroke="#2D6A73" stroke-width="3"' : 'stroke="#DDE5EA"') + TX(48, 222 + i * 150, 19, '#14232A', ['Walks', 'Walks + sits', 'Everything'][i], { fam: SANS, w: 700 })
      + R(48, 240 + i * 150, 180, 9, '#C5D2DA', 4) + TX(342, 222 + i * 150, 19, '#2D6A73', ['£12', '£20', '£28'][i], { fam: SANS, w: 800, a: 'end' }) + (i === 1 ? R(48, 266 + i * 150, 92, 22, '#F2B33D', 11) : '')).join('')
    + R(24, 720, 342, 56, '#2D6A73', 16) + TX(195, 755, 18, '#fff', 'Continue', { fam: SANS, w: 700, a: 'middle' })),
  'np-notify': () => SV(390, 844, R(0, 0, 390, 844, '#F4F7FB') + R(150, 14, 90, 24, '#0B0D10', 12) + `<circle cx="195" cy="290" r="90" fill="#FDF0D2"/><path d="M160 320h70l-10-14v-30a25 25 0 0 0-50 0v30z" fill="#F2B33D"/><circle cx="195" cy="330" r="9" fill="#F2B33D"/>`
    + TX(195, 460, 28, '#14232A', 'Stay in the loop', { fam: SANS, w: 800, a: 'middle' }) + R(55, 486, 280, 10, '#C5D2DA', 5) + R(85, 508, 220, 10, '#C5D2DA', 5)
    + R(24, 680, 342, 56, '#2D6A73', 16) + TX(195, 715, 18, '#fff', 'Allow notifications', { fam: SANS, w: 700, a: 'middle' }) + TX(195, 776, 16, '#2D6A73', 'Not now', { fam: SANS, w: 600, a: 'middle' })),
};
const well = (id, cls = '', ex = '') => `<div class="cap well ${cls}" data-hq-content="captured" ${ex}>${CAP[id] ? CAP[id]() : ''}</div>`;
const wellBox = (id, style, ex = '') => `<div class="well" data-hq-content="captured" data-css="${style}" ${ex}>${CAP[id] ? CAP[id]() : ''}</div>`;

/* Synthetic component renders (producer content inside a fixed checker or matte) */
const CMP = {
  button: (tone = 'primary', label = 'Add to basket', size = 'md', r = 10, dis = false) => {
    const bg = { primary: '#2F5D46', neutral: '#ECE7DC', danger: '#B33A2B' }[tone];
    const fg = tone === 'neutral' ? '#233127' : '#fff';
    const h = size === 'sm' ? 28 : size === 'lg' ? 44 : 36; const fs = size === 'sm' ? 12 : size === 'lg' ? 15 : 13.5;
    return `<span data-css="display:inline-flex;align-items:center;height:${h}px;padding:0 ${h / 2}px;border-radius:${r}px;background:${dis ? '#D9D4CA' : bg};color:${dis ? '#8C877C' : fg};font:700 ${fs}px/1 Helvetica,Arial,sans-serif;white-space:nowrap">${label}</span>`;
  },
  card: (quiet = false) => `<div data-css="width:170px;border-radius:12px;background:${quiet ? '#F1F3F5' : '#fff'};box-shadow:${quiet ? 'none' : '0 2px 8px rgba(0,0,0,.12)'};padding:12px;font-family:Helvetica,Arial,sans-serif"><div data-css="display:flex;justify-content:space-between;align-items:center"><b data-css="font-size:12px;color:#233127">Weekly summary</b>${quiet ? '' : '<span data-css="font-size:9px;font-weight:700;background:#F2B33D;color:#3A2A00;border-radius:6px;padding:2px 5px">NEW</span>'}</div><div data-css="height:6px;border-radius:3px;background:#E3DED3;margin-top:10px;width:90%"></div><div data-css="height:6px;border-radius:3px;background:#E3DED3;margin-top:6px;width:64%"></div></div>`,
  price: () => `<span data-css="display:inline-flex;align-items:center;gap:6px;height:26px;padding:0 10px;border-radius:13px;background:#F6F1E7;border:1px solid #D9CFBC;font:700 12px Helvetica,Arial;color:#233127">£12.50<span data-css="color:#C9693F;font-size:10px">−10%</span></span>`,
  tabs: () => `<div data-css="display:flex;gap:2px;padding:3px;background:#ECE7DC;border-radius:10px;font:600 11px Helvetica,Arial;color:#5A5446">${['Loose', 'Bags', 'Gifts'].map((t, i) => `<span data-css="padding:6px 10px;border-radius:8px;${i === 0 ? 'background:#fff;color:#233127;box-shadow:0 1px 2px rgba(0,0,0,.12)' : ''}">${t}</span>`).join('')}</div>`,
  input: () => `<div data-css="width:170px;font-family:Helvetica,Arial"><div data-css="font:600 10px Helvetica;color:#6F6858;margin-bottom:4px">Email</div><div data-css="height:30px;border-radius:8px;border:1.5px solid #2F5D46;background:#fff;display:flex;align-items:center;padding:0 8px;font-size:11px;color:#233127">tea@example.com</div></div>`,
  toast: () => `<div data-css="display:flex;align-items:center;gap:8px;padding:8px 12px;border-radius:10px;background:#233127;color:#F6F1E7;font:600 11.5px Helvetica,Arial;box-shadow:0 6px 16px rgba(0,0,0,.25)"><span data-css="width:14px;height:14px;border-radius:50%;background:#7FBF8E"></span>Added to basket</div>`,
  badge: () => `<div data-css="display:flex;gap:6px">${['#2F5D46', '#C9693F', '#B59B6A'].map((c, i) => `<span data-css="font:700 10px Helvetica;color:#fff;background:${c};border-radius:999px;padding:3px 8px">${['Organic', 'Limited', 'New'][i]}</span>`).join('')}</div>`,
  avatars: () => `<div data-css="display:flex">${['#2F5D46', '#C9693F', '#B59B6A', '#233127'].map((c, i) => `<span data-css="width:28px;height:28px;border-radius:50%;background:${c};border:2px solid #fff;margin-left:${i ? -8 : 0}px;font:700 10px/24px Helvetica;color:#fff;text-align:center">${['LT', 'AC', 'MW', '+4'][i]}</span>`).join('')}</div>`,
};
const stage = (inner, cls = 'checker', style = '') => `<div class="cw ${cls}" data-hq-content="producer" data-css="${style}">${inner}</div>`;

/* ---------- Connector geometry: orthogonal with rounded corners, curved, arrowheads ---------- */
function orthoPath(pts, r = 10) {
  let d = `M${pts[0][0]} ${pts[0][1]}`;
  for (let i = 1; i < pts.length - 1; i++) {
    const [x0, y0] = pts[i - 1], [x1, y1] = pts[i], [x2, y2] = pts[i + 1];
    const l1 = Math.hypot(x1 - x0, y1 - y0), l2 = Math.hypot(x2 - x1, y2 - y1); const rr = Math.min(r, l1 / 2, l2 / 2);
    const ax = x1 - (x1 - x0) / l1 * rr, ay = y1 - (y1 - y0) / l1 * rr, bx = x1 + (x2 - x1) / l2 * rr, by = y1 + (y2 - y1) / l2 * rr;
    d += ` L${ax} ${ay} Q${x1} ${y1} ${bx} ${by}`;
  }
  const last = pts[pts.length - 1]; return d + ` L${last[0]} ${last[1]}`;
}
function arrowHead(tip, from, size = 7, kind = 'tri') {
  const [x, y] = tip, a = Math.atan2(y - from[1], x - from[0]); const s = size;
  const p1 = [x - s * Math.cos(a - 0.45), y - s * Math.sin(a - 0.45)], p2 = [x - s * Math.cos(a + 0.45), y - s * Math.sin(a + 0.45)];
  if (kind === 'open') return `<path class="ah open" d="M${p1[0]} ${p1[1]} L${x} ${y} L${p2[0]} ${p2[1]}"/>`;
  if (kind === 'dot') return `<circle class="ah" cx="${x}" cy="${y}" r="3"/>`;
  if (kind === 'none') return '';
  return `<path class="ah" d="M${x} ${y} L${p1[0]} ${p1[1]} L${p2[0]} ${p2[1]}Z"/>`;
}
/** A connector group. pts: orthogonal waypoints (tip last). Shortens the line so it ends under the arrowhead. */
function conn(pts, { g = '', head = 'tri', tail = false, curve = false, ex = '' } = {}) {
  const tip = pts[pts.length - 1], prev = pts[pts.length - 2];
  const L = Math.hypot(tip[0] - prev[0], tip[1] - prev[1]); const cut = head === 'tri' ? 5 : 0;
  const end = [tip[0] - (tip[0] - prev[0]) / L * cut, tip[1] - (tip[1] - prev[1]) / L * cut];
  const line = [...pts.slice(0, -1), end];
  let d;
  if (curve && pts.length === 2) {
    const [a, b] = [pts[0], end]; const dx = Math.max(40, Math.abs(b[0] - a[0]) / 2);
    d = `M${a[0]} ${a[1]} C${a[0] + dx} ${a[1]} ${b[0] - dx} ${b[1]} ${b[0]} ${b[1]}`;
  } else d = orthoPath(line);
  const tailDot = tail ? `<circle class="ah" cx="${pts[0][0]}" cy="${pts[0][1]}" r="2.5"/>` : '';
  const from = curve ? [tip[0] - 10, tip[1]] : prev;
  return `<g class="${g}" ${ex}><path class="cn" d="${d}"/>${tailDot}${arrowHead(tip, from, 7, head)}</g>`;
}
const linksSvg = (inner, ex = '') => `<svg class="links" ${ex} xmlns="http://www.w3.org/2000/svg">${inner}</svg>`;
const label = (x, y, text, cls = '', icon = '') => `<span class="cn-label ${cls}" data-css="left:${x}px;top:${y}px">${icon ? I(icon) : ''}${text}</span>`;
const selbox = (x, y, w, h, { cls = '', handles = true } = {}) => `<div class="selbox ${cls}" data-css="${px({ left: x, top: y, width: w, height: h })}">${handles ? ['nw', 'n', 'ne', 'e', 'se', 's', 'sw', 'w'].map((p) => `<span class="h ${p}"></span>`).join('') : ''}</div>`;

/* ---------- Board items ---------- */
function screenCard(o) {
  const { x, y, w = 150, capH = Math.round((o.w || 150) / 1.6), cap, title, meta = '', prov = 'Static capture', cls = '', pins = [], lock = false, ex = '' } = o;
  const pinHtml = pins.map(([l, px_, py]) => `<span class="apin" data-css="left:${px_}px;top:${py}px">${l}</span>`).join('');
  return `<div class="card ${cls} ${lock ? 'locked' : ''}" data-css="${px({ left: x, top: y, width: w, height: capH + 33 })}" ${ex}>
    <div class="cap well" data-hq-content="captured">${CAP[cap] ? CAP[cap]() : ''}</div>${pinHtml}
    <div class="cc"><b>${title}</b><span>${meta}${prov ? ` · ${prov}` : ''}</span></div>${lock ? `<span class="lockb">${I('lock', 'sm')}</span>` : ''}</div>`;
}
function compCard(o) {
  const { x, y, w = 150, h = 60, inner, title, meta = '', cls = '' } = o;
  return `<div class="card ${cls}" data-css="${px({ left: x, top: y, width: w, height: h + 33 })}">${stage(inner, 'checker', `flex:1;display:grid;place-items:center;border-radius:6px 6px 0 0;overflow:hidden`)}
    <div class="cc"><b>${title}</b><span>${meta}</span></div></div>`;
}
const artboard = (x, y, w, h, name, { cls = '', chips = '', icon = 'artboard' } = {}) => `<div class="artboard ${cls}" data-css="${px({ left: x, top: y, width: w, height: h })}"><div class="ab-label">${I(icon)}<span>${name}</span>${chips}</div></div>`;
const note = (x, y, w, h, text, { tint = '', who = 'MW', when = '2h' } = {}) => `<div class="note ${tint}" data-css="${px({ left: x, top: y, width: w, height: h })}"><div>${text}</div><div class="foot"><span class="avatar" data-css="width:16px;height:16px;font-size:8px">${who}</span>${when} ago</div></div>`;

/* ---------- Shell ---------- */
const THEME = () => document.documentElement.dataset.theme || 'light';
function topbar(crumb, theme) {
  return `<header class="topbar"><div class="logo"><i></i>HQ</div>
    <div class="tb-proj"><span class="eyebrow">Project</span><b>Local projects</b>${I('chevd', 'sm')}</div>
    <div class="crumb">${crumb.map((c, i) => (i ? I('chevr') : '') + (i === crumb.length - 1 ? `<b>${c}</b>` : `<span>${c}</span>`)).join('')}</div>
    <div class="grow"></div>
    <div class="tb-search">${I('search', 'sm')}<span class="grow">Search HQ</span><span class="kbd">Ctrl K</span></div>
    <div class="appear"><span class="${theme === 'light' ? 'on' : ''}">${I('sun', 'sm')}</span><span class="${theme === 'dark' ? 'on' : ''}">${I('moon', 'sm')}</span><span>${I('monitor', 'sm')}</span></div></header>`;
}
const rail = () => `<nav class="rail"><div class="rail-i on">${I('hash')}Design</div><div class="rail-i">${I('social')}Social</div><div class="rail-i">${I('work')}Work</div><div class="rail-i">${I('wiki')}Wiki</div><div class="rail-i gear">${I('gear')}</div></nav>`;
function tabs(active) {
  return `<div class="tabs">${['Projects', 'Resources', 'Review', 'Requests', 'Runs'].map((t) => `<span class="tab ${t === active ? 'on' : ''}">${t}</span>`).join('')}
    <div class="right"><span class="btn ghost sm" data-css="gap:8px">Commands <span class="kbd">Ctrl K</span></span><span class="ibtn on">${I('sidel')}</span><span class="ibtn on">${I('sider')}</span></div></div>`;
}
function shell({ theme, tab = 'Review', crumb, side = '', head = '', work = '', insp = '', bodyCls = '', overlay = '' }) {
  return topbar(crumb, theme) + rail() + `<main class="page">${tabs(tab)}<div class="body ${bodyCls}">${side ? `<aside class="side">${side}</aside>` : ''}
    <section class="work ${head ? '' : 'flat'}">${head ? `<div class="whead">${head}</div>` : ''}<div class="wbody">${work}</div></section>${insp ? `<aside class="insp">${insp}</aside>` : ''}</div></main>${overlay}`;
}
function snav(title, items, active) {
  return `<div class="snav"><div class="eyebrow">${title}</div>${items.map(([icon, t, count]) => `<div class="snav-i ${t === active ? 'on' : ''}">${I(icon)}<span>${t}</span>${count != null ? `<span class="count">${count}</span>` : ''}</div>`).join('')}</div>`;
}
const reviewNav = (active) => snav('Review', [['grid', 'Canvas'], ['compare', 'Compare'], ['comment', 'Annotations'], ['star', 'Taste']], active);
const resourcesNav = (active) => snav('Resources', [['flow', 'Flows', 3], ['component', 'Components', 8], ['reference', 'References', 24], ['upload', 'Imports']], active);
const projectChip = () => `<span class="btn ghost sm" data-css="padding:0 8px;color:var(--hq-text)">${I('folder')}<b data-css="font-weight:600">Autumn launch</b>${I('chevd', 'sm')}</span>`;
const zoomCluster = (z = '42%', mm = true) => `<div class="float zoomc"><span class="ibtn">${I('zoomout')}</span><span class="zval">${z}${I('chevd')}</span><span class="ibtn">${I('zoomin')}</span><span class="vsep"></span><span class="ibtn">${I('fit')}</span><span class="ibtn ${mm ? 'on' : ''}">${I('minimap')}</span></div>`;
function minimap(rects, vp) {
  return `<div class="float minimap"><div class="mm-in">${rects.map(([x, y, w, h, c = '']) => `<span class="mm-r ${c}" data-css="${px({ left: x, top: y, width: w, height: h })}"></span>`).join('')}
    <span class="mm-vp" data-css="${px({ left: vp[0], top: vp[1], width: vp[2], height: vp[3] })}"></span></div></div>`;
}
/* Drafting Table: Review › Canvas screens */
const CANVAS_CRUMB = ['Design', 'Review', 'Canvas'];
const POS = {
  cart: [60, 84], pay: [292, 84], conf: [524, 84], h1: [52, 330], h2: [222, 330], note: [392, 330, 136, 127],
  fw: [590, 300], comp: [52, 528], at: [226, 528],
};
function canvasHead({ tool = 'select' } = {}) {
  const tools = [['select', 'Select  V'], ['hand', 'Hand  H'], ['artboard', 'Artboard  F'], ['note', 'Note  N'], ['connector', 'Connector  C']];
  return `${projectChip()}<span class="vsep"></span>
    <div class="tgroup" role="toolbar" aria-label="Canvas tools">${tools.map(([t]) => `<span class="ibtn ${t === tool ? 'on' : ''}">${I(t)}</span>`).join('')}</div>
    <span class="btn sm">${I('plus')}Add${I('chevd', 'sm')}</span>
    <span class="grow"></span>
    <span class="status ok"><span class="dot"></span>Saved</span><span class="vsep"></span>
    <span class="ibtn">${I('undo')}</span><span class="ibtn dis">${I('redo')}</span><span class="vsep"></span>
    <span class="btn sm">${I('play')}Play flow</span><span class="ibtn">${I('keyboard')}</span>`;
}
function layersPanel(sel = ['pay']) {
  const on = (k) => (sel.includes(k) ? 'on' : '');
  const row = (k, depth, icon, name, extra = '', cls = '') => `<div class="lyr ${on(k)} ${cls}" data-css="padding-left:${6 + depth * 16}px">
      ${depth === 0 && cls.includes('ab') ? `<span class="tw">${I(cls.includes('closed') ? 'chevr' : 'chevd', 'sm')}</span>` : `<span class="tw"></span>`}
      <span class="k">${I(icon, 'sm')}</span><span class="name">${name}</span>${extra}<span class="acts">${I('eye')}${I('unlock')}</span></div>`;
  return `<div class="side-sec-head"><span class="eyebrow">Layers</span><span class="ibtn sm">${I('search', 'sm')}</span><span class="ibtn sm">${I('chevd', 'sm')}</span></div>
  <div class="layers">
    ${row('fl', 0, 'flow', 'Checkout flow', '<span class="chip acc sq" data-css="height:18px;font-size:10px">Flow</span>', 'ab')}
    ${row('cart', 1, 'screen', 'Cart · v3')}${row('pay', 1, 'screen', 'Payment · v2')}${row('conf', 1, 'screen', 'Confirmation · v1')}
    ${row('lk', 1, 'link', '3 links from flow', '', 'dim')}
    ${row('hb', 0, 'artboard', 'Home explorations', '', 'ab')}
    ${row('h1', 1, 'screen', 'Hero first pass · v1', '', sel.includes('hov-h1') ? 'hov' : '')}${row('h2', 1, 'screen', 'Hero second pass · v2', `<span class="badge row" data-css="gap:2px">${I('comment', 'sm')}2</span>`)}
    ${row('note', 1, 'note', 'Try a quieter hero')}
    ${row('fw', 0, 'reference', 'Fernwood · Home')}${row('at', 0, 'reference', 'Atlas · Market')}${row('comp', 0, 'component', 'Button · Primary')}
    ${row('cn', 0, 'connector', 'Inspired by', '', '')}
    ${row('pi', 0, 'artboard', 'Pricing ideas', '<span class="badge meta">2</span>', 'ab closed')}
    ${row('su', 0, 'screen', 'Signup · Welcome', `<span class="badge">${I('eyeoff', 'sm')}</span>`, 'dim')}
  </div>`;
}
/** The board composition shared by the canvas screens. */
function boardItems(o = {}) {
  const s = o.state || {};
  const cls = (k) => (s[k] || '');
  const cards = [
    artboard(28, 44, 684, 208, 'Checkout flow', { icon: 'flow', chips: '<span class="chip acc sq">Flow · 3 screens</span><span class="chip sq">' + I('play') + 'Play</span>', cls: cls('fl') }),
    artboard(28, 300, 520, 180, 'Home explorations', { cls: cls('hb') }),
    screenCard({ x: 60, y: 84, cap: 'lk-cart', title: 'Cart', meta: 'v3', cls: cls('cart') }),
    screenCard({ x: 292, y: 84, cap: 'lk-payment', title: 'Payment', meta: 'v2', cls: cls('pay') }),
    screenCard({ x: 524, y: 84, cap: 'lk-confirm', title: 'Confirmation', meta: 'v1', cls: cls('conf') }),
    screenCard({ x: 52, y: 330, cap: 'lk-home-v1', title: 'Hero first pass', meta: 'v1', cls: cls('h1') }),
    screenCard({ x: 222, y: 330, cap: 'lk-home-v2', title: 'Hero second pass', meta: 'v2', cls: cls('h2'), pins: [['A', 26, 14], ['B', 104, 50]] }),
    note(392, 330, 136, 127, 'Try a quieter hero: drop the second button, keep the teapot.', { tint: cls('noteTint') || '' }),
    o.fwAt ? '' : screenCard({ x: 590, y: 300, cap: 'fw-home', title: 'Fernwood · Home', meta: 'Reference', prov: 'fernwood.example', cls: cls('fw') }),
    compCard({ x: 52, y: 528, inner: CMP.button('primary', 'Add to basket', 'sm'), title: 'Button · Primary', meta: 'Component · r3 · 4 variants', cls: cls('comp') }),
    screenCard({ x: 226, y: 528, cap: 'at-market', title: 'Atlas · Market', meta: 'Reference', prov: 'atlas.example', cls: cls('at') }),
  ];
  const flowLinks = conn([[210, 131], [292, 131]], { g: o.path ? 'g-path' : '' }) + conn([[442, 131], [524, 131]], { g: o.path ? 'g-path' : '' })
    + conn([[367, 211], [367, 234], [135, 234], [135, 211]], { g: 'g-back' });
  const links = linksSvg(flowLinks + (o.extraLinks || ''));
  const labels = label(251, 131, 'Continue', o.path ? 'path' : '') + label(483, 131, 'Pay now', o.path ? 'path' : '') + label(251, 234, 'Back', '', 'back')
    + `<span class="start-pill" data-css="left:58px;top:72px">${I('play')}Start</span>` + (o.extraLabels || '');
  return `<div class="board"><div class="world">${cards.join('')}${links}${labels}${o.over || ''}</div>
    ${o.noMini ? '' : minimap([[5, 8, 120, 37, 'ab'], [11, 15, 26, 22], [52, 15, 26, 22, o.miniSel === 'pay' ? 'sel' : ''], [93, 15, 26, 22], [5, 53, 92, 32, 'ab'], [9, 58, 26, 22, o.miniSel === 'h' ? 'sel' : ''], [39, 58, 26, 22, o.miniSel === 'h' ? 'sel' : ''], [69, 58, 24, 22, o.miniSel === 'h' ? 'sel' : ''], [104, 53, 26, 22], [9, 93, 26, 16], [40, 93, 26, 22], [146, 8, 54, 37, 'ab'], [151, 15, 20, 20], [175, 15, 20, 20]], [2, 2, 144, 124])}
    ${zoomCluster('42%')}${o.hint || ''}</div>`;
}
const ftb = (x, y, inner, cls = '') => `<div class="float ftb ${cls}" data-css="left:${x}px;top:${y}px;transform:translateX(-50%)">${inner}</div>`;
function inspScreen() {
  return `<div class="ihead"><span class="kind">${I('screen')}</span><div class="grow"><h3>Payment</h3><div class="sub"><span class="chip sq">${I('image')}Static capture</span><span>Checkout flow · 2 of 3</span></div></div><span class="ibtn sm">${I('more')}</span></div>
  <div class="itabs"><div class="seg"><span class="on">Design</span><span>Links 3</span><span>Notes 2</span></div></div>
  <div class="isec"><h4>Position and size<span class="act"><span class="ibtn sm on">${I('ratio', 'sm')}</span></span></h4>
    <div class="grid2"><div class="field tnum"><span class="lbl">X</span>1104</div><div class="field tnum"><span class="lbl">Y</span>200</div><div class="field tnum"><span class="lbl">W</span>480</div><div class="field tnum"><span class="lbl">H</span>300</div></div>
    <div class="row"><span class="btn xs ghost">${I('refresh', 'sm')}Reset to 1280 × 800</span><span class="grow"></span><span class="meta">Grid 8</span></div></div>
  <div class="isec"><h4>Arrange<span class="act meta">to artboard</span></h4><div class="iconrow">${['alignl', 'alignc', 'alignr', 'alignt', 'alignm', 'alignb'].map((i) => `<span class="ibtn">${I(i)}</span>`).join('')}<span class="ibtn">${I('front')}</span></div></div>
  <div class="isec"><h4>Pinned version</h4>
    <div class="pinrow"><div class="th">${wellBox('lk-payment', 'width:52px;height:34px')}</div><div class="grow" data-css="min-width:0"><b data-css="font-size:12.5px">v2 · Payment step</b><div class="meta">1 Dec 10:46 · 1280 × 800 @1x</div></div>${I('chevd')}</div>
    <div class="notice">${I('info')}<div><b>v3 is newer.</b> This card stays on v2 until you re-pin it.<div data-css="margin-top:4px"><span class="btn xs">Re-pin to v3</span> <span class="btn xs ghost">Compare v2 and v3</span></div></div></div></div>
  <div class="isec"><h4>In flow: Checkout<span class="act"><span class="btn xs ghost">${I('play', 'sm')}Play from here</span></span></h4>
    <div class="linkrow">${I('arrowl')}<span class="grow">From <b>Cart</b> · Continue</span><span class="meta">push</span></div>
    <div class="linkrow">${I('arrowr')}<span class="grow"><b>Pay now</b> → Confirmation</span><span class="meta">push · 240 ms</span></div>
    <div class="linkrow">${I('back')}<span class="grow"><b>Back</b> → previous</span><span class="meta">pop</span></div>
    <div class="meta">Links come from the saved flow; editing one edits the flow.</div></div>
  <div class="isec"><h4>Source<span class="act">${I('chevd', 'sm')}</span></h4><dl class="kv"><dt>Route</dt><dd class="mono">/checkout/payment</dd><dt>Provider</dt><dd>Project views</dd><dt>Digest</dt><dd class="mono">sha256:9f1c…a07e</dd></dl></div>
  <div class="isec"><div class="row" data-css="gap:16px"><span class="row" data-css="gap:6px"><span class="check"></span>Locked</span><span class="row" data-css="gap:6px"><span class="check"></span>Hidden</span></div></div>`;
}
function scrCanvas(theme) {
  const tb = ftb(367, 39, `<span class="tbtn">${I('play')}Play from here</span><span class="tbtn">${I('compare')}Compare</span><span class="ibtn">${I('external')}</span><span class="vsep"></span><span class="ibtn">${I('duplicate')}</span><span class="ibtn">${I('lock')}</span><span class="ibtn">${I('comment')}</span><span class="ibtn">${I('more')}</span>`, 'enter-float');
  const over = selbox(292, 84, 150, 127, { cls: 'sel-appear' }) + tb;
  return shell({ theme, crumb: CANVAS_CRUMB, side: reviewNav('Canvas') + layersPanel(['pay']), head: canvasHead(), work: boardItems({ over, miniSel: 'pay' }), insp: inspScreen() });
}
function inspMulti() {
  return `<div class="ihead"><span class="kind">${I('layers')}</span><div class="grow"><h3>3 selected</h3><div class="sub">2 screens · 1 note · in Home explorations</div></div><span class="ibtn sm">${I('more')}</span></div>
  <div class="isec"><h4>Bounds</h4><div class="grid2"><div class="field tnum"><span class="lbl">X</span>96</div><div class="field tnum"><span class="lbl">Y</span>760</div><div class="field tnum"><span class="lbl">W</span>1136</div><div class="field tnum"><span class="lbl">H</span>Mixed</div></div></div>
  <div class="isec"><h4>Align</h4><div class="iconrow">${['alignl', 'alignc', 'alignr', 'alignt', 'alignm', 'alignb'].map((i, n) => `<span class="ibtn ${n === 3 ? 'on' : ''}">${I(i)}</span>`).join('')}</div>
    <h4 data-css="margin-top:4px">Distribute</h4><div class="row"><div class="iconrow"><span class="ibtn">${I('disth')}</span><span class="ibtn">${I('distv')}</span></div><div class="field tnum" data-css="width:92px"><span class="lbl" data-css="width:auto">Gap</span>40</div><span class="btn xs">${I('tidy', 'sm')}Tidy up</span></div></div>
  <div class="isec"><h4>Arrange</h4><div class="row" data-css="flex-wrap:wrap;gap:6px"><span class="btn xs">${I('group', 'sm')}Frame selection</span><span class="btn xs">${I('front', 'sm')}Bring to front</span><span class="btn xs">${I('lock', 'sm')}Lock all</span></div></div>
  <div class="isec"><h4>Do more with these</h4>
    <div class="linkrow">${I('compare')}<span class="grow"><b>Compare</b> Hero v1 with Hero v2</span>${I('arrowr', 'sm')}</div>
    <div class="linkrow">${I('flow')}<span class="grow"><b>Make a flow</b> from 2 screens</span>${I('arrowr', 'sm')}</div>
    <div class="meta">Notes are skipped where they do not apply.</div></div>
  <div class="isec"><h4>Selection</h4>
    ${[['screen', 'Hero first pass', 'v1'], ['screen', 'Hero second pass', 'v2'], ['note', 'Try a quieter hero', 'Note']].map(([i, t, m]) => `<div class="row" data-css="font-size:12px">${I(i, 'sm')}<span class="grow ellip">${t}</span><span class="meta">${m}</span><span class="ibtn sm">${I('x', 'sm')}</span></div>`).join('')}</div>`;
}
const cursor = (x, y) => `<svg data-css="position:absolute;left:${x}px;top:${y}px;width:18px;height:22px;z-index:40;overflow:visible" viewBox="0 0 18 22"><path d="M1 1l14 8-6 1.6L6.4 17z" fill="#111" stroke="#fff" stroke-width="1.4" stroke-linejoin="round"/></svg>`;
function contextMenu(x, y) {
  const it = (icon, t, sc = '', c = '') => `<div class="mi ${c}">${I(icon)}<span>${t}</span>${sc ? `<span class="sc">${sc}</span>` : ''}</div>`;
  return `<div class="menu" data-css="left:${x}px;top:${y}px;width:236px">${it('cut', 'Cut', 'Ctrl X')}${it('duplicate', 'Copy', 'Ctrl C')}${it('paste', 'Paste here', 'Ctrl V')}${it('duplicate', 'Duplicate', 'Ctrl D')}<div class="hsep"></div>
    ${it('alignl', 'Align', '›', 'hov')}${it('disth', 'Distribute', '›')}${it('tidy', 'Tidy up', 'Ctrl Alt T')}${it('group', 'Frame selection', 'Ctrl Alt G')}<div class="hsep"></div>
    ${it('front', 'Bring to front', 'Ctrl Shift ]')}${it('front', 'Send to back', 'Ctrl Shift [')}${it('lock', 'Lock', 'Ctrl Shift L')}${it('eyeoff', 'Hide', 'Ctrl Shift H')}<div class="hsep"></div>
    ${it('fitsel', 'Zoom to selection', 'Shift 2')}${it('compare', 'Compare 2 screens')}<div class="hsep"></div>${it('trash', 'Remove from board', 'Del', 'danger')}</div>
    <div class="menu" data-css="left:${x + 232}px;top:${y + 128}px;width:auto;min-width:0"><div class="mgrid" data-css="grid-template-columns:repeat(3,30px)">${['alignl', 'alignc', 'alignr', 'alignt', 'alignm', 'alignb'].map((i) => `<span class="ibtn">${I(i)}</span>`).join('')}</div></div>`;
}
function scrCanvasMulti(theme) {
  const tb = `<div class="float ftb below" data-css="left:290px;top:466px;transform:translateX(-50%)"><span class="count">3 selected</span><span class="vsep"></span>${['alignl', 'alignc', 'alignr', 'alignt', 'alignm', 'alignb'].map((i) => `<span class="ibtn">${I(i)}</span>`).join('')}<span class="vsep"></span><span class="ibtn">${I('disth')}</span><span class="ibtn">${I('tidy')}</span><span class="vsep"></span><span class="tbtn">${I('group')}Frame</span><span class="ibtn">${I('more')}</span></div>`;
  const over = selbox(52, 330, 150, 127, { cls: 'thin', handles: false }) + selbox(222, 330, 150, 127, { cls: 'thin', handles: false }) + selbox(392, 330, 136, 127, { cls: 'thin', handles: false })
    + selbox(52, 330, 476, 127) + tb + contextMenu(486, 232) + cursor(478, 372);
  return shell({ theme, crumb: CANVAS_CRUMB, side: reviewNav('Canvas') + layersPanel(['h1', 'h2', 'note']), head: canvasHead(), work: boardItems({ over, miniSel: 'h' }), insp: inspMulti() });
}
function inspRef(live) {
  return `<div class="ihead"><span class="kind">${I('reference')}</span><div class="grow"><h3>Fernwood · Home</h3><div class="sub"><span class="chip sq">${I('reference')}Reference</span><span class="chip ok">${I('checkc')}Permitted</span></div></div><span class="ibtn sm">${I('more')}</span></div>
  <div class="isec"><h4>Position and size</h4><div class="grid2"><div class="field tnum ${live ? 'focus' : ''}"><span class="lbl">X</span>${live ? '800' : '1180'}</div><div class="field tnum ${live ? 'focus' : ''}"><span class="lbl">Y</span>${live ? '1056' : '600'}</div><div class="field tnum"><span class="lbl">W</span>480</div><div class="field tnum"><span class="lbl">H</span>300</div></div>
    ${live ? '<div class="meta">Moving · values update live; nothing is saved until you drop.</div>' : ''}</div>
  <div class="isec"><h4>Reference</h4><dl class="kv"><dt>Source</dt><dd>fernwood.example / home</dd><dt>Captured</dt><dd>12 Nov · observed</dd><dt>Rights</dt><dd>Permitted · owner-judged</dd><dt>Collection</dt><dd>Subscriptions</dd></dl>
    <div class="row"><span class="btn xs">${I('external', 'sm')}Open in References</span><span class="btn xs ghost">${I('compare', 'sm')}Compare</span></div></div>
  <div class="isec"><h4>Board links</h4><div class="linkrow">${I('arrowl')}<span class="grow">From <b>Hero second pass</b> · Inspired by</span></div></div>`;
}
function scrCanvasDrag(theme) {
  const dragged = `<div data-css="position:absolute;left:400px;top:528px;width:150px;height:127px">${screenCard({ x: 0, y: 0, cap: 'fw-home', title: 'Fernwood · Home', meta: 'Reference', prov: 'fernwood.example', cls: 'dragging' })}</div>`;
  const ghost = `<div class="card ghost-origin" data-css="left:590px;top:300px;width:150px;height:127px"></div>`;
  const guides = `<div class="guide y" data-css="left:46px;top:528px;width:510px"></div>`
    + `<div class="guide y" data-css="left:202px;top:591px;width:24px"></div><div class="guide y" data-css="left:376px;top:591px;width:24px"></div>`
    + `<div class="guide x" data-css="left:202px;top:585px;height:12px"></div><div class="guide x" data-css="left:226px;top:585px;height:12px"></div><div class="guide x" data-css="left:376px;top:585px;height:12px"></div><div class="guide x" data-css="left:400px;top:585px;height:12px"></div>`
    + `<span class="dist" data-css="left:214px;top:604px">24</span><span class="dist" data-css="left:388px;top:604px">24</span>`
    + `<span class="size-badge" data-css="left:475px;top:663px">X 800 · Y 1056</span>`;
  const hint = `<div class="hintbar"><span class="float" data-css="position:static;padding:4px 10px;gap:10px;font-size:11.5px;color:var(--hq-text-muted)"><span><span class="kbd">Shift</span> constrain</span><span><span class="kbd">Alt</span> duplicate</span><span><span class="kbd">Ctrl</span> no snapping</span><span><span class="kbd">Esc</span> cancel</span></span></div>`;
  const over = ghost + guides + dragged + selbox(400, 528, 150, 127, { cls: 'thin', handles: false });
  return shell({ theme, crumb: CANVAS_CRUMB, side: reviewNav('Canvas') + layersPanel(['fw']), head: canvasHead(), work: boardItems({ over, fwAt: true, hint }), insp: inspRef(true) });
}
function inspConnector() {
  return `<div class="ihead"><span class="kind">${I('connector')}</span><div class="grow"><h3>Connector</h3><div class="sub">Hero second pass → Fernwood · Home</div></div><span class="ibtn sm">${I('more')}</span></div>
  <div class="isec"><h4>Label</h4><div class="field focus">Inspired by<span data-css="width:1px;height:13px;background:var(--hq-text)"></span></div></div>
  <div class="isec"><h4>Route</h4><div class="seg" data-css="width:100%"><span class="on" data-css="flex:1;justify-content:center">Elbow</span><span data-css="flex:1;justify-content:center">Curved</span><span data-css="flex:1;justify-content:center">Straight</span></div>
    <div class="row meta">${I('sparkle', 'sm')}Routes around cards; drag the midpoint to bend it.</div></div>
  <div class="isec"><h4>Line and ends</h4><div class="grid2"><div class="field select">Solid${I('chevd', 'sm')}</div><div class="field select">1.5 px${I('chevd', 'sm')}</div>
    <div class="field select"><span class="meta">Start</span> None${I('chevd', 'sm')}</div><div class="field select"><span class="meta">End</span> Arrow${I('chevd', 'sm')}</div></div>
    <div class="row" data-css="gap:6px"><span class="meta" data-css="width:44px">Colour</span>${['var(--hq-connector)', 'var(--hq-accent)', 'var(--hq-success)', 'var(--hq-warning)'].map((c, i) => `<span data-css="width:20px;height:20px;border-radius:6px;background:${c};${i === 0 ? 'box-shadow:0 0 0 2px var(--hq-surface),0 0 0 3.5px var(--hq-focus)' : ''}"></span>`).join('')}</div></div>
  <div class="isec"><h4>Ends</h4>
    <div class="linkrow">${I('screen')}<span class="grow"><b>Hero second pass</b></span><span class="meta">top</span></div>
    <div class="linkrow">${I('reference')}<span class="grow"><b>Fernwood · Home</b></span><span class="meta">top</span></div>
    <div class="row"><span class="btn xs">${I('swap', 'sm')}Swap direction</span><span class="grow"></span><span class="btn xs ghost danger">${I('trash', 'sm')}Delete</span></div></div>
  <div class="isec"><div class="notice">${I('info')}<div>Board links live on this canvas only. Links between flow screens come from the saved flow and are edited there.</div></div></div>`;
}
function scrCanvasConnect(theme) {
  const link = conn([[297, 330], [297, 276], [665, 276], [665, 300]], { g: 'g-active', tail: true });
  const handles = `<circle class="ep" cx="297" cy="330" r="4.5"/><circle class="ep" cx="665" cy="300" r="4.5"/><rect class="mid" x="477" y="272" width="8" height="8" rx="2" data-css="display:none"/>`;
  const over = label(481, 276, 'Inspired by', 'editing');
  return shell({ theme, crumb: CANVAS_CRUMB, side: reviewNav('Canvas') + layersPanel(['cn']), head: canvasHead(), work: boardItems({ extraLinks: link + handles, over }), insp: inspConnector() });
}
function scrShortcuts(theme) {
  const grp = (t, rows) => `<div><div class="eyebrow" data-css="margin:0 0 6px">${t}</div>${rows.map(([k, d, have]) => `<div class="row" data-css="height:26px;font-size:12.5px"><span class="grow">${d}</span>${have ? '' : '<span class="tag-new">New</span>'}${k.split(' ').map((x) => `<span class="kbd">${x}</span>`).join('')}</div>`).join('')}</div>`;
  const dlg = `<div class="scrim"></div><div class="dialog" data-css="left:250px;top:150px;width:940px;height:520px;padding:20px 24px;display:flex;flex-direction:column;gap:14px">
    <div class="row"><h3 data-css="margin:0;font:var(--hq-type-title)">Keyboard shortcuts</h3><span class="chip">Canvas</span><span class="grow"></span><div class="field" data-css="width:220px">${I('search', 'sm')}<span class="subtle">Search shortcuts</span></div><span class="ibtn">${I('x')}</span></div>
    <div data-css="display:grid;grid-template-columns:1fr 1fr 1fr;gap:20px 28px;overflow:hidden">
    ${grp('Tools', [['V', 'Select', 0], ['H', 'Hand (or hold Space)', 0], ['F', 'Artboard', 0], ['N', 'Note', 0], ['C', 'Connector', 0], ['A', 'Add from project', 0]])}
    ${grp('View', [['+', 'Zoom in', 1], ['−', 'Zoom out', 1], ['Shift 0', 'Zoom to 100%', 1], ['Shift 1', 'Fit everything', 1], ['Shift 2', 'Fit selection', 1], ['M', 'Show minimap', 0]])}
    ${grp('Select', [['Tab', 'Next item', 1], ['Shift Tab', 'Previous item', 1], ['Enter', 'Select focused item', 1], ['Ctrl A', 'Select all', 1], ['Esc', 'Clear selection', 1], ['Shift Click', 'Add to selection', 1]])}
    ${grp('Edit', [['Ctrl Z', 'Undo', 1], ['Ctrl Shift Z', 'Redo', 1], ['Del', 'Remove from board', 1], ['Ctrl D', 'Duplicate', 0], ['Ctrl C', 'Copy', 0], ['Ctrl V', 'Paste', 0]])}
    ${grp('Move and arrange', [['←↑→↓', 'Nudge 1 px', 1], ['Shift ←', 'Nudge 10 px', 1], ['Alt ←', 'Pan the board', 1], ['Ctrl ]', 'Bring forward', 1], ['Ctrl Shift ]', 'Bring to front', 1], ['Ctrl Alt T', 'Tidy up', 0]])}
    ${grp('Flows', [['P', 'Play flow from selection', 0], ['→', 'Next screen (player)', 0], ['←', 'Previous screen (player)', 0], ['Backspace', 'Back along links', 0], ['H', 'Show hotspots (player)', 0], ['L', 'Show in live preview', 0]])}
    </div><div class="row meta" data-css="margin-top:auto"><span class="tag-have">Exists</span> in today's canvas controller (input.ts) when unmarked. <span class="tag-new">New</span> is proposed here.<span class="grow"></span>Press <span class="kbd">?</span> anywhere in Design to open this.</div></div>`;
  return shell({ theme, crumb: CANVAS_CRUMB, side: reviewNav('Canvas') + layersPanel(['pay']), head: canvasHead(), work: boardItems({ over: selbox(292, 84, 150, 127) }), insp: inspScreen(), overlay: dlg });
}
/* ===== opus-r2: board with derived flow threads, beads, flow chips, connect-as-flow-write ===== */
/* Extra synthetic captures for r2 (identical in light and dark: they are captures). */
CAP['lk-review'] = () => SV(1280, 800, R(0, 0, 1280, 800, LK.cream) + lkNav() + TX(56, 150, 42, LK.ink, 'How was your order?')
  + LN(56, 190, 520, 2, LK.dim, 12, 26) + [0, 1, 2, 3, 4].map((i) => `<path transform="translate(${80 + i * 96} 300) scale(2.4)" d="M12 2l3 6.5 7 .8-5.2 4.7 1.5 7L12 17.3 5.7 21l1.5-7L2 9.3l7-.8z" fill="${i < 4 ? LK.terra : LK.dim}"/>`).join('')
  + R(56, 420, 620, 140, LK.paper, 14, `stroke="${LK.line}"`) + LN(80, 450, 520, 3, LK.dim, 10, 24) + R(56, 600, 220, 54, LK.green, 27) + TX(166, 634, 17, '#fff', 'Send review', { fam: SANS, w: 700, a: 'middle' })
  + R(760, 150, 464, 420, LK.sand, 24) + teapot(990, 360, .7));
CAP['lk-promo'] = () => SV(1280, 800, R(0, 0, 1280, 800, LK.cream) + lkNav() + R(0, 68, 1280, 64, '#DCE9DF') + TX(56, 108, 18, LK.green, '✓  AUTUMN10 applied · 10% off', { fam: SANS, w: 700 })
  + TX(56, 196, 42, LK.ink, 'Your basket') + [0, 1].map((i) => R(56, 236 + i * 116, 700, 96, LK.paper, 14, `stroke="${LK.line}"`) + R(72, 252 + i * 116, 64, 64, [LK.sand, '#E3E9DD'][i], 10) + LN(160, 262 + i * 116, 260, 2, LK.dim, 10, 24)).join('')
  + lkSummary(844, 236, 'Continue to payment'));

/* ---------- primitives ---------- */
const CW = 150, CH = 94;
const bd = (t, cls = '') => `<span class="bd ${cls}">${t}</span>`;
const beads = (arr) => arr.map((b) => (Array.isArray(b) ? bd(b[0], b[1] || '') : bd(b))).join('');
const RING = (thin = false, handles = true) => `<span class="ring ${thin ? 'thin' : ''}">${handles && !thin ? ['nw', 'n', 'ne', 'e', 'se', 's', 'sw', 'w'].map((p) => `<span class="h ${p}"></span>`).join('') : ''}</span>`;
function c2(o) {
  const w = o.w || CW, h = o.h || Math.round(w / 1.6);
  const content = o.cls && /missing/.test(o.cls) ? `<div class="w2" data-css="height:${h}px">${o.missing || ''}</div>`
    : `<div class="w2" data-hq-content="captured" data-css="height:${h}px">${o.inner || (CAP[o.cap] ? CAP[o.cap]() : '')}</div>`;
  return `<div class="c2 ${o.cls || ''}" data-css="left:${o.x}px;top:${o.y}px;width:${w}px" aria-label="${esc(o.title || '')}">
    ${o.beads ? `<div class="lr">${o.beads}</div>` : ''}${content}
    <div class="cb"><b>${o.title || ''}</b><span>${o.meta || ''}</span>${o.notes ? `<span class="nchip">${I('comment')}${o.notes}</span>` : ''}</div>
    ${o.sel ? RING(o.sel === 'thin') : ''}${o.focus ? '<span class="focusr"></span>' : ''}${o.lock ? `<span class="lock">${I('lock')}</span>` : ''}</div>`;
}
function ah2(tip, from, s = 8) {
  const [x, y] = tip, a = Math.atan2(y - from[1], x - from[0]);
  const p = (d) => `${(x - s * Math.cos(a + d)).toFixed(1)} ${(y - s * Math.sin(a + d)).toFixed(1)}`;
  return `<path class="ah" d="M${x} ${y}L${p(0.45)}L${p(-0.45)}Z"/>`;
}
function th(pts, cls = '', head = true) {
  const tip = pts[pts.length - 1], prev = pts[pts.length - 2];
  const L = Math.hypot(tip[0] - prev[0], tip[1] - prev[1]) || 1;
  const cut = head ? 5 : 0; const end = [tip[0] - (tip[0] - prev[0]) / L * cut, tip[1] - (tip[1] - prev[1]) / L * cut];
  const d = orthoPath([...pts.slice(0, -1), end], 10);
  return `<g class="${cls}"><path class="case" d="${d}"/><path class="ln" d="${d}"/>${head ? ah2(tip, prev) : ''}</g>`;
}
const tl = (x, y, t, cls = '', icon = '') => `<span class="tl ${cls}" data-css="left:${x}px;top:${y}px">${icon ? I(icon) : ''}${t}</span>`;
const thrSvg = (inner) => `<svg class="thr" xmlns="http://www.w3.org/2000/svg">${inner}</svg>`;
const ab2 = (x, y, w, h, name, meta = '', cls = '') => `<div class="ab2 ${cls}" data-css="left:${x}px;top:${y}px;width:${w}px;height:${h}px"><div class="ab2-l">${I('artboard')}${name}${meta ? `<span>${meta}</span>` : ''}</div></div>`;
const kv2 = (rows) => `<dl class="kv">${rows.map(([k, v]) => `<dt>${k}</dt><dd>${v}</dd>`).join('')}</dl>`;
const CURSOR = {
  arrow: '<svg viewBox="0 0 18 18"><path d="M3 2l11 8-5 1-2.5 5z" fill="#111" stroke="#fff" stroke-width="1.2"/></svg>',
  cross: '<svg viewBox="0 0 18 18"><path d="M9 1v16M1 9h16" stroke="#111" stroke-width="3"/><path d="M9 1v16M1 9h16" stroke="#fff" stroke-width="1"/></svg>',
  target: '<svg viewBox="0 0 18 18"><circle cx="9" cy="9" r="6" fill="none" stroke="#fff" stroke-width="3"/><circle cx="9" cy="9" r="6" fill="none" stroke="#111" stroke-width="1.4"/><circle cx="9" cy="9" r="1.6" fill="#111"/></svg>',
  no: '<svg viewBox="0 0 18 18"><circle cx="9" cy="9" r="6.5" fill="#fff" stroke="#B42318" stroke-width="2"/><path d="M4.5 13.5l9-9" stroke="#B42318" stroke-width="2"/></svg>',
};
const cur2 = (x, y, k = 'arrow') => `<span class="cursor" data-css="left:${x}px;top:${y}px">${CURSOR[k]}</span>`;

/* ---------- shell variant: Design sidebar collapsed on the board (D5 default) ---------- */
function tabs2(active, sideOn = false) {
  return `<div class="tabs">${['Projects', 'Resources', 'Review', 'Requests', 'Runs'].map((t) => `<span class="tab ${t === active ? 'on' : ''}">${t}</span>`).join('')}
    <div class="right"><span class="btn ghost sm">Commands <span class="kbd">Ctrl K</span></span><span class="ibtn ${sideOn ? 'on' : ''}" title="Design sidebar  Ctrl \\">${I('sidel')}</span><span class="ibtn on" title="Inspector  Ctrl Shift \\">${I('sider')}</span></div></div>`;
}
function shell2({ theme, tab = 'Review', crumb, side = '', head = '', work = '', insp = '', overlay = '', sideOn = false }) {
  const bodyCls = side ? (insp ? '' : 'no-insp') : (insp ? 'no-side' : 'solo');
  return topbar(crumb, theme) + rail() + `<main class="page">${tabs2(tab, sideOn)}<div class="body ${bodyCls}">${side ? `<aside class="side">${side}</aside>` : ''}
    <section class="work ${head ? '' : 'flat'}">${head ? `<div class="whead">${head}</div>` : ''}<div class="wbody">${work}</div></section>${insp ? `<aside class="insp">${insp}</aside>` : ''}</div></main>${overlay}`;
}

/* ---------- board toolbar row (build spec 2.2) ---------- */
function boardHead({ tool = 'select', focus = '', chips = true, undo = true } = {}) {
  const tools = [['select', 'Select  V'], ['hand', 'Hand  H'], ['artboard', 'Artboard  F'], ['link', 'Connect  C']];
  const chip = (name, placed, warn, on) => `<span class="fchip ${on ? 'on' : ''}">${I('flow')}${name}<span>${placed}</span>${warn ? `<span class="warnc">${I('alert')}${warn}</span>` : ''}${I('chevd', 'sm')}</span>`;
  return `<span class="samp" title="Edits stay in this window and are discarded when HQ closes.">${I('info')}Sample · session only</span><span class="vsep"></span>
    <div class="tgroup" role="toolbar" aria-label="Board tools">${tools.map(([t, l]) => `<span class="ibtn ${t === tool ? 'on' : ''}" title="${l}">${I(t)}</span>`).join('')}</div>
    <span class="btn sm">${I('plus')}Add${I('chevd', 'sm')}</span><span class="vsep"></span>
    ${chips ? (focus ? `${chip('Checkout', '5 of 5', 1, true)}<span class="banner2">Focused · <span class="kbd">Esc</span> leaves</span>`
      : `${chip('Checkout', '5 of 5', 1)}${chip('Gift a tin', '4 of 4')}`) : ''}
    <span class="grow"></span>
    <span class="status ok"><span class="dot"></span>Saved</span><span class="vsep"></span>
    <span class="ibtn ${undo ? '' : 'dis'}" title="Undo  Ctrl Z">${I('undo')}</span><span class="ibtn dis" title="Redo  Ctrl Shift Z">${I('redo')}</span><span class="vsep"></span>
    <span class="btn sm">${I('play')}Play${I('chevd', 'sm')}</span><span class="ibtn" title="Shortcuts  ?">${I('keyboard')}</span>`;
}
const zoom2 = (z = '62%', mini = false) => `<div class="float zoomc"><span class="ibtn" title="Zoom out  −">${I('zoomout')}</span><span class="zval">${z}${I('chevd')}</span><span class="ibtn" title="Zoom in  +">${I('zoomin')}</span><span class="vsep"></span><span class="ibtn" title="Fit all  Shift 1">${I('fit')}</span><span class="ibtn" title="Fit selection  Shift 2">${I('fitsel')}</span><span class="ibtn ${mini ? 'on' : ''}" title="Minimap  Shift M (hidden by default under 1,100px)">${I('minimap')}</span></div>`;

/* ---------- the sample board (build spec 14) at 62% ---------- */
const P = { cart: [56, 104], pay: [300, 104], conf: [544, 104], gift: [56, 300], decl: [300, 300], stat: [544, 300], rate: [790, 104], promo: [790, 300], h1: [56, 530], h2: [276, 530], fw: [544, 560], comp: [760, 560] };
const cx = (k) => P[k][0] + CW / 2; const cy = (k) => P[k][1] + CH / 2;
const bot = (k) => P[k][1] + CH + 34;
function sampleBoard(o = {}) {
  const st = o.st || {}; const S = (k) => st[k] || '';
  const fo = o.focus; // 'checkout'
  const inCheckout = ['cart', 'pay', 'conf', 'decl', 'stat'];
  const outCls = (k) => (fo && !inCheckout.includes(k) ? 'out' : '');
  const B = (arr) => beads(arr.map((b) => (fo && b[1] === 'g' ? null : [b[0], fo && b[1] === 'c' ? 'f' : ''])).filter(Boolean));
  const cards = [
    ab2(24, 36, 702, 372, 'Checkout', '6 screens'),
    ab2(24, 470, 470, 262, 'Home explorations', '2 screens'),
    c2({ x: P.cart[0], y: P.cart[1], cap: 'lk-cart', title: 'Cart', meta: 'v3 · Static capture', beads: B([[1, 'c'], [2, 'g']]), cls: `${S('cart')} ${outCls('cart')}`, sel: st.cartSel }),
    c2({ x: P.pay[0], y: P.pay[1], cap: 'lk-payment', title: 'Payment', meta: 'v2 · Static capture', beads: B([[2, 'c'], [3, 'g']]), cls: S('pay'), sel: st.paySel, focus: st.payFocus }),
    c2({ x: P.conf[0], y: P.conf[1], cap: 'lk-confirm', title: 'Confirmation', meta: 'v1 · Static capture', beads: B([[3, 'c'], [4, 'g']]), cls: S('conf'), sel: st.confSel }),
    c2({ x: P.gift[0], y: P.gift[1], cap: 'lk-gift', title: 'Gift a tin', meta: 'v2 · Static capture', beads: B([[1, 'g']]), cls: `${S('gift')} ${outCls('gift')}` }),
    c2({ x: P.decl[0], y: P.decl[1], cap: 'lk-declined', title: 'Payment declined', meta: 'v1 · Static capture', beads: B([[4, 'c']]), cls: S('decl') }),
    c2({ x: P.stat[0], y: P.stat[1], cap: 'lk-status', title: 'Order status', meta: 'v1 · Static capture', beads: B([[5, 'c']]), cls: S('stat') }),
    o.noRate ? '' : c2({ x: P.rate[0], y: P.rate[1], cap: 'lk-review', title: 'Rate your order', meta: 'v1 · Static capture', beads: o.rateBeads || '', cls: `${S('rate')} ${outCls('rate')}`, sel: st.rateSel }),
    c2({ x: P.promo[0], y: P.promo[1], cap: 'lk-promo', title: 'Promo applied', meta: 'v1 · Static capture', beads: o.promoBeads || '', cls: `${S('promo')} ${outCls('promo')}` }),
    c2({ x: P.h1[0], y: P.h1[1], cap: 'lk-home-v1', title: 'Hero first pass', meta: 'v1 · Static capture', cls: `${S('h1')} ${outCls('h1')}`, sel: st.h1Sel }),
    c2({ x: P.h2[0], y: P.h2[1], cap: 'lk-home-v2', title: 'Hero second pass', meta: 'v2 · Static capture', notes: o.focus ? '' : '2 notes', cls: `${S('h2')} ${outCls('h2')}`, sel: st.h2Sel }),
    c2({ x: P.fw[0], y: P.fw[1], cap: 'fw-home', title: 'Fernwood · Home', meta: 'Reference · fernwood.example', cls: `${S('fw')} ${outCls('fw')}`, sel: st.fwSel }),
    c2({ x: P.comp[0], y: P.comp[1], w: 150, h: 70, inner: `<div class="cmp checker">${stage(CMP.button('primary', 'Add to basket', 'sm'), 'checker', 'position:absolute;inset:0;display:grid;place-items:center')}</div>`, title: 'Button · Primary', meta: 'Component · r3', cls: `${S('comp')} ${outCls('comp')}` }),
  ];
  const c = fo ? 'foc' : ''; const g = fo ? 'dim' : '';
  const y1 = cy('cart');
  let threads = '';
  if (o.payV3) threads += th([[P.cart[0] + CW, y1], [P.cart[0] + CW + 40, y1]], 'exit', false); else threads += th([[P.cart[0] + CW, y1 - 2], [P.pay[0], y1 - 2]], c) + th([[P.cart[0] + CW, y1 + 3], [P.pay[0], y1 + 3]], g);
  if (!o.payV3) threads += th([[P.pay[0] + CW, y1 - 2], [P.conf[0], y1 - 2]], c) + th([[P.pay[0] + CW, y1 + 3], [P.conf[0], y1 + 3]], g);
  if (!o.payV3) threads += th([[cx('pay'), bot('pay')], [cx('pay'), P.decl[1]]], c);
  threads += th([[cx('conf'), bot('conf')], [cx('conf'), P.stat[1]]], c);
  threads += th([[cx('gift'), P.gift[1]], [cx('gift'), bot('cart')]], g);
  threads += th([[P.cart[0] + 124, P.cart[1]], [P.cart[0] + 124, P.cart[1] - 34]], 'broken', false);
  threads += th([[P.decl[0], cy('decl')], [P.decl[0] - 40, cy('decl')]], `back ${c}`, false);
  threads += th([[cx('decl') + 40, bot('decl')], [cx('decl') + 40, bot('decl') + 34]], `exit ${c}`, false);
  threads += o.extraThreads || '';
  const labels = [
    o.payV3 ? tl(P.cart[0] + CW + 47, y1 + 22, 'Not on board') : tl((P.cart[0] + CW + P.pay[0]) / 2, y1 - 16, 'Continue', fo ? 'foc' : ''),
    o.payV3 ? '' : tl((P.pay[0] + CW + P.conf[0]) / 2, y1 - 16, 'Pay now', fo ? 'foc' : ''),
    o.payV3 ? '' : tl(cx('pay'), (bot('pay') + P.decl[1]) / 2 - 2, 'Card declined', fo ? 'foc' : ''),
    tl(cx('conf'), (bot('conf') + P.stat[1]) / 2 - 2, 'Track order', fo ? 'foc' : ''),
    fo ? '' : tl(cx('gift'), (bot('cart') + P.gift[1]) / 2 - 2, 'Add tin to basket'),
    o.noBrokenLabel ? '' : tl(P.cart[0] + 124, P.cart[1] - 44, 'No screen · Apply promo', 'broken', 'alert'),
    tl(P.decl[0] - 44, cy('decl'), 'Back', 'left', 'back'),
    tl(cx('decl') + 40, bot('decl') + 44, 'Leaves the flow · bank.example', ''),
    `<span class="start2" data-css="left:${P.cart[0] + 46}px;top:${P.cart[1] - 22}px">${I('play')}Start</span>`,
    o.extraLabels || '',
  ].join('');
  return `<div class="b2"><div class="lay">${cards.join('')}${thrSvg(threads)}${labels}${o.over || ''}</div>${o.noZoom ? '' : zoom2(o.zoom || '62%')}${o.hint || ''}</div>`;
}

/* ---------- inspectors ---------- */
function inspPayment() {
  return `<div class="ihead"><span class="kind">${I('screen')}</span><div class="grow"><h3>Payment</h3><div class="sub"><span class="chip sq">Static capture</span><span class="chip sq">v2</span><span>Project views</span></div></div><span class="ibtn sm">${I('more')}</span></div>
  <div class="isec"><h4>Position and size</h4><div class="grid2"><span class="inp"><span class="lbl">X</span>484</span><span class="inp"><span class="lbl">Y</span>168</span><span class="inp"><span class="lbl">W</span>240</span><span class="inp"><span class="lbl">H</span>150</span></div><span class="btn xs ghost">Reset to 1280 × 800</span></div>
  <div class="isec"><h4>Version</h4><div class="vrow"><div class="th">${CAP['lk-payment']()}</div><div class="tx"><b>v2 · pinned</b><span>Captured 28 Nov 14:02</span></div></div>
    <div class="notice">${I('info')}<div><b>v3 is newer.</b> This card stays on v2 until you re-pin it.</div></div>
    <div class="row"><span class="btn sm">${I('refresh')}Re-pin to v3</span><span class="btn sm">${I('compare')}Compare v2 and v3</span></div></div>
  <div class="isec"><h4>In flows</h4>
    <div class="linkrow">${I('flow')}<b>Checkout</b><span class="grow muted">step 2 of 5</span><span class="ibtn sm" title="Play from here">${I('play')}</span></div>
    <div class="hsl"><div class="hr"><i>A</i>Pay now → Confirmation<span>push 240</span></div><div class="hr"><i>B</i>Card declined → Payment declined<span>modal 240</span></div></div>
    <div class="linkrow">${I('flow')}<b>Gift a tin</b><span class="grow muted">step 3 of 4</span><span class="ibtn sm" title="Play from here">${I('play')}</span></div></div>
  <div class="isec"><h4>Review</h4><div class="row"><span class="btn sm">${I('flag')}Request review…</span><span class="btn sm">${I('comment')}Annotate…</span></div><div class="why">${I('info')}Opens the form with Payment v2 chosen. Nothing is sent until you press Create.</div></div>
  <div class="isec"><h4>Source</h4>${kv2([['Route', '<span class="mono">/checkout/payment</span>'], ['Viewport', '1280 × 800'], ['Digest', '<span class="mono">sha256:4f2a91c…</span>']])}</div>`;
}

/* ---------- screens ---------- */
function scrBoardPaymentSel(theme) {
  const over = `<div class="ctb" data-css="left:${cx('pay') - 196}px;top:${P.pay[1] - 66}px"><span class="tbtn">${I('play')}Play from here</span><span class="tbtn">${I('compare')}Compare${I('chevd', 'sm')}</span><span class="tbtn">${I('lock')}Lock</span><span class="tbtn">${I('flag')}Request review</span><span class="vsep"></span><span class="tbtn">${I('more')}</span></div>`;
  return shell2({ theme, crumb: ['Design', 'Review', 'Canvas'], head: boardHead(), work: sampleBoard({ st: { paySel: true }, over }), insp: inspPayment() });
}
function scrBoardMulti(theme) {
  // Hero v1, Hero v2 and Fernwood selected (union box), context menu grouped to 10 entries
  const ux = P.h1[0] - 4, uy = P.h1[1] - 4, ux2 = P.fw[0] + CW + 4, uy2 = P.fw[1] + CH + 38;
  const over = `<div class="ubox" data-css="left:${ux}px;top:${uy}px;width:${ux2 - ux}px;height:${uy2 - uy}px" title="Resize one item at a time"><span class="h nw"></span><span class="h ne"></span><span class="h se"></span><span class="h sw"></span></div>
    <div class="ctb" data-css="left:${ux + 40}px;top:${uy - 68}px"><span class="cnt">3</span><span class="tbtn">${I('alignt')}Align${I('chevd', 'sm')}</span><span class="tbtn">${I('disth')}Distribute${I('chevd', 'sm')}</span><span class="tbtn">${I('compare')}Compare v1 and v2</span><span class="tbtn">${I('lock')}Lock</span><span class="vsep"></span><span class="tbtn">${I('more')}</span></div>
    <div class="menu" data-css="left:${P.fw[0] + 70}px;top:${P.fw[1] - 210}px;width:236px">
      <div class="mi">${I('duplicate')}Duplicate<span class="sc">Ctrl D</span></div><div class="mi">${I('box')}Copy<span class="sc">Ctrl C</span></div><div class="mi dis">${I('paste')}Paste here<span class="sc">Ctrl V</span></div><div class="hsep"></div>
      <div class="mi hov">${I('alignl')}Align<span class="sc">${I('chevr', 'sm')}</span></div><div class="mi">${I('disth')}Distribute<span class="sc">${I('chevr', 'sm')}</span></div><div class="hsep"></div>
      <div class="mi">${I('front')}Bring to front<span class="sc">Ctrl Shift ]</span></div><div class="mi">${I('front')}Send to back<span class="sc">Ctrl Shift [</span></div><div class="mi">${I('lock')}Lock</div><div class="mi">${I('eyeoff')}Hide</div><div class="hsep"></div>
      <div class="mi">${I('fitsel')}Zoom to selection<span class="sc">Shift 2</span></div><div class="hsep"></div>
      <div class="mi danger">${I('trash')}Remove from board<span class="sc">Delete</span></div></div>
    ${cur2(P.fw[0] + 66, P.fw[1] - 214)}`;
  const insp = `<div class="ihead"><span class="kind">${I('box')}</span><div class="grow"><h3>3 items</h3><div class="sub">2 screens · 1 reference</div></div></div>
    <div class="isec"><h4>Bounds <span class="act muted">union of the selection</span></h4><div class="grid2"><span class="inp"><span class="lbl">X</span>0</span><span class="inp"><span class="lbl">Y</span>683</span><span class="inp ro"><span class="lbl">W</span>1032</span><span class="inp ro"><span class="lbl">H</span>319</span></div>
      <div class="why">${I('info')}X and Y move the whole selection. W and H are the union box and are read-only; resize one item at a time.</div></div>
    <div class="isec"><h4>Align</h4><div class="iconrow">${['alignl', 'alignc', 'alignr', 'alignt', 'alignm', 'alignb'].map((i) => `<span class="ibtn">${I(i)}</span>`).join('')}</div><h4>Distribute</h4><div class="iconrow"><span class="ibtn">${I('disth')}</span><span class="ibtn">${I('distv')}</span></div></div>
    <div class="isec"><h4>Do more with these</h4><span class="btn sm">${I('compare')}Compare Hero v1 with Hero v2</span><span class="btn sm">${I('flow')}Make a flow from 2 screens</span><div class="why">${I('info')}Both appear because exactly two versions of one view are selected and neither screen is in a flow.</div></div>
    <div class="isec"><h4>Selection</h4>${['Hero first pass · v1', 'Hero second pass · v2', 'Fernwood · Home'].map((n) => `<div class="linkrow">${I(n.startsWith('Fern') ? 'reference' : 'screen')}<span class="grow">${n}</span><span class="ibtn sm" title="Remove from selection">${I('x')}</span></div>`).join('')}</div>`;
  return shell2({ theme, crumb: ['Design', 'Review', 'Canvas'], head: boardHead(), work: sampleBoard({ st: { h1Sel: 'thin', h2Sel: 'thin', fwSel: 'thin' }, over }), insp });
}
function scrBoardMarquee(theme) {
  const over = `<div class="marq" data-css="left:30px;top:${P.h1[1] - 14}px;width:${P.fw[0] + 40 - 30}px;height:150px"></div>${cur2(P.fw[0] + 38, P.h1[1] + 134)}
    <div class="readout" data-css="left:${P.fw[0] + 56}px;top:${P.h1[1] + 142}px">3 touched · artboards only when fully inside</div>`;
  return shell2({ theme, crumb: ['Design', 'Review', 'Canvas'], head: boardHead(), work: sampleBoard({ st: { h1Sel: 'thin', h2Sel: 'thin', fwSel: 'thin' }, over }), insp: inspBoardNothing() });
}
function inspBoardNothing() {
  return `<div class="ihead"><span class="kind">${I('grid')}</span><div class="grow"><h3>Board</h3><div class="sub">13 items · 2 artboards · 2 flows</div></div></div>
    <div class="isec"><h4>Flows on this board</h4><div class="linkrow">${I('flow')}<b>Checkout</b><span class="grow muted">5 screens</span><span class="chip warn sq">${I('alert')}1</span><span class="btn xs">Focus</span></div><div class="linkrow">${I('flow')}<b>Gift a tin</b><span class="grow muted">4 screens</span><span class="btn xs">Focus</span></div></div>
    <div class="isec"><h4>Next steps <span class="act muted">sample</span></h4><span class="btn sm">${I('play')}Play Checkout</span><span class="btn sm">${I('compare')}Compare Payment v1 and v2</span><span class="btn sm">${I('alert')}Fix 1 broken link</span></div>
    <div class="isec"><h4>Grid</h4>${kv2([['Size', '8 px'], ['Snap', 'On']])}</div>`;
}
function scrBoardDrag(theme) {
  // Fernwood is dragged up-left: its top snaps to the Hero row and the gap matches Hero v1 to Hero v2 (70).
  const mx = 496, my = P.h1[1];
  const over = `<div class="g2 y" data-css="left:40px;top:${my}px;width:${mx + CW + 30 - 40}px"></div>
    <div class="gap2" data-css="left:${(P.h1[0] + CW + P.h2[0]) / 2}px;top:${my + 47}px">70</div><div class="gap2" data-css="left:${(P.h2[0] + CW + mx) / 2}px;top:${my + 47}px">70</div>
    <div class="readout" data-css="left:${mx}px;top:${my + CH + 42}px">x 800  y 856 · <b>top = Hero second pass</b> · <b>gap 70</b></div>
    <div class="hintbar float"><span class="kbd">Shift</span>constrain <span class="kbd">Alt</span>duplicate <span class="kbd">Ctrl</span>place freely <span class="kbd">Esc</span>cancel</div>`;
  const moved = c2({ x: mx, y: my, cap: 'fw-home', title: 'Fernwood · Home', meta: 'Reference · fernwood.example', cls: 'dragging', sel: true });
  const insp = `<div class="ihead"><span class="kind">${I('reference')}</span><div class="grow"><h3>Fernwood · Home</h3><div class="sub"><span class="chip sq">Reference</span><span>fernwood.example</span></div></div></div>
    <div class="isec"><h4>Position and size <span class="act muted">moving · nothing saved until you drop</span></h4><div class="grid2"><span class="inp live-chg"><span class="lbl">X</span>800</span><span class="inp live-chg"><span class="lbl">Y</span>856</span><span class="inp"><span class="lbl">W</span>240</span><span class="inp"><span class="lbl">H</span>150</span></div>
      <div class="why">${I('info')}Changing values are tinted, not focused: the pointer still owns the drag, so no field shows a focus ring.</div></div>
    <div class="isec"><h4>Reference</h4>${kv2([['Source', 'fernwood.example'], ['Captured', '12 Nov'], ['Rights', '△ Unknown rights'], ['Collection', 'Coffee shops']])}<div class="why">${I('info')}A reference can't be part of a flow.</div></div>
    <div class="isec"><h4>Live region</h4><div class="why">${I('keyboard')}On drop: “Moved Fernwood to 800, 856. Top aligned with Hero second pass, 70 pixel gap.” Esc: “Move cancelled. Nothing changed.”</div></div>`;
  return shell2({ theme, crumb: ['Design', 'Review', 'Canvas'], head: boardHead(), work: sampleBoard({ st: { fw: 'ghost' }, over: over + moved }), insp });
}
/* ===== opus-r2: main board selection, focus, connect-as-flow-write, retarget, keyboard connect ===== */
function inspConfirmation() {
  return `<div class="ihead"><span class="kind">${I('screen')}</span><div class="grow"><h3>Confirmation</h3><div class="sub"><span class="chip sq">Static capture</span><span class="chip sq">v1</span><span>Project views</span></div></div><span class="ibtn sm">${I('more')}</span></div>
  <div class="isec"><h4>Position and size</h4><div class="grid2"><span class="inp"><span class="lbl">X</span>880</span><span class="inp"><span class="lbl">Y</span>168</span><span class="inp"><span class="lbl">W</span>240</span><span class="inp"><span class="lbl">H</span>150</span></div><span class="btn xs ghost">Reset to 1280 × 800</span></div>
  <div class="isec"><h4>Version</h4><div class="vrow"><div class="th">${CAP['lk-confirm']()}</div><div class="tx"><b>v1 · pinned</b><span>Captured 26 Nov 09:40</span></div></div>
    <div class="notice">${I('info')}<div><b>v2 is newer.</b> This card stays on v1 until you re-pin it.</div></div>
    <div class="row"><span class="btn sm">${I('refresh')}Re-pin to v2</span><span class="btn sm">${I('compare')}Compare v1 and v2</span></div></div>
  <div class="isec"><h4>In flows</h4>
    <div class="linkrow">${I('flow')}<b>Checkout</b><span class="grow muted">step 3 of 5</span><span class="ibtn sm" title="Play from here">${I('play')}</span></div>
    <div class="hsl"><div class="hr"><i>A</i>Track order → Order status<span>push 240</span></div></div>
    <div class="linkrow">${I('flow')}<b>Gift a tin</b><span class="grow muted">step 4 of 4 · end</span><span class="ibtn sm" title="Play from here">${I('play')}</span></div></div>
  <div class="isec"><h4>Review</h4><div class="row"><span class="btn sm">${I('flag')}Request review…</span><span class="btn sm">${I('comment')}Annotate…</span></div><div class="why">${I('info')}Opens the form with Confirmation v1 chosen. Nothing is sent until you press Create.</div></div>
  <div class="isec"><h4>Source</h4>${kv2([['Route', '<span class="mono">/checkout/done</span>'], ['Viewport', '1280 × 800'], ['Digest', '<span class="mono">sha256:9be0c41…</span>']])}</div>`;
}
const CROWN = ['Design', 'Review', 'Canvas'];
function scrBoard(theme) {
  const over = `<div class="ctb" data-css="left:${cx('conf') - 214}px;top:${P.conf[1] - 66}px"><span class="tbtn">${I('play')}Play from here</span><span class="tbtn">${I('compare')}Compare${I('chevd', 'sm')}</span><span class="tbtn">${I('lock')}Lock</span><span class="tbtn">${I('flag')}Request review</span><span class="vsep"></span><span class="tbtn">${I('more')}</span></div>`;
  return shell2({ theme, crumb: CROWN, head: boardHead(), work: sampleBoard({ st: { confSel: true }, over }), insp: inspConfirmation() });
}
function scrBoardFocus(theme) {
  const insp = `<div class="ihead"><span class="kind">${I('flow')}</span><div class="grow"><h3>Focused on Checkout</h3><div class="sub">5 screens · 1 issue · session only, never saved</div></div></div>
    <div class="isec"><h4>What focus does</h4><div class="why">${I('info')}Checkout's threads and beads use the accent. Other flows' threads drop to 28% stroke opacity (chrome only).</div><div class="why">${I('info')}Cards outside Checkout become dashed outlines with their captions. Their captures are unmounted, not dimmed.</div><div class="why">${I('info')}The camera does not move. Esc or the chip leaves focus.</div></div>
    <div class="isec"><h4>Steps</h4>${['Cart', 'Payment', 'Confirmation', 'Payment declined', 'Order status'].map((n, i) => `<div class="linkrow"><span class="bd f">${i + 1}</span><span class="grow">${n}</span>${i === 0 ? `<span class="chip bad sq">${I('alert')}1</span>` : ''}</div>`).join('')}<div class="why">${I('info')}Reorder steps in Flows › Outline. This list is read-only here.</div></div>
    <div class="isec"><h4>Chip menu</h4><div class="row"><span class="btn sm">${I('play')}Play from start</span><span class="btn sm">${I('flow')}Open in Flows</span></div><span class="btn sm dis2">${I('plus')}Place missing screens · all 5 placed</span></div>`;
  return shell2({ theme, crumb: CROWN, head: boardHead({ focus: true }), work: sampleBoard({ focus: true }), insp });
}
function inspConnect() {
  return `<div class="ihead"><span class="kind">${I('link')}</span><div class="grow"><h3>Connect</h3><div class="sub">Tool C · or hold Alt in Select</div></div></div>
    <div class="isec"><h4>What a connection writes</h4><div class="why">${I('flow')}A link in the flow, not a board line: a hotspot on the source screen through <span class="mono">addHotspot</span>, saved with <span class="mono">repository.save</span>.</div><div class="why">${I('plus')}If the target screen is not in that flow yet, it is added first (<span class="mono">addScreen</span>, exact version).</div><div class="why">${I('undo')}One Ctrl Z undoes the link and the added screen.</div></div>
    <div class="isec"><h4>Who can connect</h4><div class="why">${I('check')}Screens from Project views with a capture.</div><div class="why">${I('xc')}References, components and read-only boards show no anchors.</div></div>
    <div class="isec"><h4>Keys</h4>${kv2([['Esc', 'Cancel · “Nothing was linked.”'], ['C', 'Connect from the selection'], ['Tab / arrows', 'Next target, nearest first'], ['Enter', 'Link to the ringed target']])}</div>`;
}
function confAnchors(fill = '') {
  const x0 = P.conf[0], y0 = P.conf[1], w = CW, h = CH + 42;
  return [['l', x0, y0 + 47], ['r', x0 + w, y0 + 47], ['t', x0 + w / 2, y0], ['b', x0 + w / 2, y0 + h]].map(([k, x, y]) => `<span class="anc ${k === fill ? 'fill' : ''}" data-css="left:${x}px;top:${y}px"></span>`).join('');
}
function rateAnchors(fill = 'l') {
  const x0 = P.rate[0], y0 = P.rate[1], w = CW, h = CH + 42;
  return [['l', x0, y0 + 47], ['r', x0 + w, y0 + 47], ['t', x0 + w / 2, y0], ['b', x0 + w / 2, y0 + h]].map(([k, x, y]) => `<span class="anc ${k === fill ? 'fill' : ''}" data-css="left:${x}px;top:${y}px"></span>`).join('');
}
const confHotspots = () => `<span class="hs" data-css="left:${P.conf[0] + 50}px;top:${P.conf[1] + 62}px;width:50px;height:9px"><i>A</i></span><span class="pdot" data-css="left:${P.conf[0] + 75}px;top:${P.conf[1] + CH + 34}px"></span>`;
function scrConnectDrag(theme) {
  const over = `${confAnchors('r')}${confHotspots()}${rateAnchors('l')}
    <svg class="thr" xmlns="http://www.w3.org/2000/svg"><path class="rubber" d="M${P.conf[0] + CW} ${P.conf[1] + 47} L${P.rate[0] + 22} ${P.rate[1] + 66}"/></svg>
    ${cur2(P.rate[0] + 20, P.rate[1] + 64, 'cross')}
    <div class="kmode">${I('link')}<span>Drag from an anchor or a hotspot port to another screen. <b>Esc</b> cancels.</span></div>
    <div class="tip" data-css="left:${P.fw[0] - 10}px;top:${P.fw[1] - 34}px">${I('xc')} References can't be part of a flow</div>${cur2(P.fw[0] + 60, P.fw[1] + 30, 'no')}`;
  return shell2({ theme, crumb: CROWN, head: boardHead({ tool: 'link' }), work: sampleBoard({ st: { rate: 'halo', conf: 'hov' }, over }), insp: inspConnect() });
}
function scrConnectAsk(theme) {
  const over = `${rateAnchors('l')}<svg class="thr" xmlns="http://www.w3.org/2000/svg"><path class="rubber" d="M${P.conf[0] + CW} ${P.conf[1] + 47} L${P.rate[0]} ${P.rate[1] + 47}"/></svg>
    <div class="pop2 arrow-t" data-css="left:${P.rate[0] - 40}px;top:${P.rate[1] + 146}px;width:290px">
      <div class="ph">${I('flow')}<b>Add this link to which flow?</b></div>
      <div class="pb"><div class="note2">Confirmation is in two flows. Each flow keeps its own links.</div>
        <div class="opt on">${I('flow')}Checkout<span class="meta">Confirmation is step 3 of 5</span></div>
        <div class="opt">${I('flow')}Gift a tin<span class="meta">step 4 of 4</span></div></div>
      <div class="pf">${I('info')}Nothing is written until you choose.<span class="grow"></span><span class="btn xs">Cancel</span></div></div>`;
  return shell2({ theme, crumb: CROWN, head: boardHead({ tool: 'link' }), work: sampleBoard({ st: { rate: 'halo' }, over }), insp: inspConnect() });
}
function inspThread(o = {}) {
  return `<div class="ihead"><span class="kind">${I('link')}</span><div class="grow"><h3>${o.title || 'To Rate your order'}</h3><div class="sub"><span class="chip sq">${I('flow')}Checkout</span><span>${o.sub || 'Link · push 240 ms'}</span></div></div></div>
    <div class="isec"><h4>Link</h4>${kv2(o.kv || [['From', 'Confirmation · Whole screen'], ['To', 'Rate your order · v1 (step 6)'], ['Transition', 'Push · 240 ms'], ['Area', '<span class="mono">0, 0 · 1280 × 800</span> source px']])}
      ${o.extra || `<div class="row"><span class="btn sm">${I('hotspot')}Draw area</span><span class="btn sm">${I('play')}Play this link</span></div><span class="btn sm">${I('flow')}Open in Flows</span>`}</div>
    <div class="isec"><h4>Undo</h4><div class="why">${I('undo')}${o.undo || 'Ctrl Z removes this link and takes Rate your order back out of Checkout, if Checkout has not changed since. Otherwise: “Checkout changed since this link was made. Nothing was undone.”'}</div></div>`;
}
function scrConnectSaved(theme) {
  const ty = P.conf[1] + 47;
  const thread = `<g class="sel"><path class="case" d="M${P.conf[0] + CW} ${ty} L${P.rate[0] - 5} ${ty}"/><path class="ln" d="M${P.conf[0] + CW} ${ty} L${P.rate[0] - 5} ${ty}"/>${ah2([P.rate[0], ty], [P.conf[0] + CW, ty])}</g>`;
  const over = `<div class="pop2 arrow-t" data-css="left:${P.rate[0] - 60}px;top:${P.rate[1] + 146}px;width:316px">
      <div class="ph">${I('link')}<b>New link in Checkout</b><span class="ibtn sm">${I('x')}</span></div>
      <div class="pb">
        <div class="r"><label>From</label><span>Confirmation · <b>Whole screen</b></span></div>
        <div class="flag">${I('alert')}<span>Started from the card edge, so this link covers the whole screen. <b>Draw area</b> to choose the button it belongs to.</span></div>
        <div class="r"><label>Area</label><span class="row"><span class="inp ro">0, 0 · 1280 × 800</span><span class="btn xs">${I('hotspot')}Draw area</span></span></div>
        <div class="r"><label>To</label><span class="inp ro">Rate your order · v1</span></div>
        <div class="note2">${I('plus')} Rate your order was not in Checkout, so it was added as step 6.</div>
        <div class="r"><label>Label</label><span class="inp foc">To Rate your order</span></div>
        <div class="r"><label>Transition</label><div class="segc"><span>Instant</span><span class="on">Push</span><span>Pop</span><span>Fade</span><span>Modal</span><span>Dismiss</span></div></div>
        <div class="r"><label>Duration</label><span class="inp">240 <span class="lbl">ms</span></span></div></div>
      <div class="pf"><span class="ok">${I('check')}Saved to the flow.</span><span class="grow"></span><span class="btn xs">Undo</span><span class="btn xs primary">Done</span></div></div>
    <div class="tst2" data-css="left:300px;bottom:60px">${I('check', 'ok')}Linked Confirmation → Rate your order in Checkout<span class="btn xs">Undo</span></div>
    <div class="live"><span class="tag">live</span>“Linked Confirmation to Rate your order in Checkout. Push, 240 milliseconds.”</div>`;
  return shell2({ theme, crumb: CROWN, head: boardHead({ tool: 'link' }), work: sampleBoard({ st: { rateSel: true }, over, extraThreads: thread, rateBeads: beads([6]), extraLabels: tl((P.conf[0] + CW + P.rate[0]) / 2, ty - 16, 'To Rate…', 'sel') }), insp: inspThread() });
}
function scrRetarget(theme) {
  const row = (cap, t, m, on = '') => `<div class="opt ${on}"><span class="thumb2">${CAP[cap]()}</span><span>${t}</span><span class="meta">${m}</span></div>`;
  const over = `<div class="pop2 arrow-l" data-css="left:${P.cart[0] + 220}px;top:${P.cart[1] - 64}px;width:300px">
      <div class="ph">${I('alert')}<b>Where should “Apply promo” go?</b></div>
      <div class="pb"><div class="note2"><span>From Cart · area <span class="mono">56, 560 · 200 × 18</span>. The area and the push, 240 ms transition stay as they are.</span></div>
        ${row('lk-payment', 'Payment', '/checkout/payment')}${row('lk-confirm', 'Confirmation', '/checkout/done')}${row('lk-declined', 'Payment declined', 'declined')}${row('lk-status', 'Order status', '/orders/1042')}
        <div class="sep2"></div>
        <div class="opt">${I('back')}Back<span class="meta">previous screen</span></div>
        <div class="opt">${I('external')}Leave the flow…<span class="meta">URL, recorded, never opened</span></div>
        <div class="opt on">${I('select')}Pick on board<span class="meta">click a screen</span></div></div>
      <div class="pf">${I('info')}Esc closes. Nothing changes until you choose.</div></div>`;
  return shell2({ theme, crumb: CROWN, head: boardHead(), work: sampleBoard({ over }), insp: inspThread({ title: 'Apply promo', sub: 'Broken link · no screen', kv: [['From', 'Cart · “Apply promo”'], ['To', '<span class="chip bad sq">' + I('alert') + 'No screen</span>'], ['Transition', 'Push · 240 ms'], ['Area', '<span class="mono">56, 560 · 200 × 18</span> source px']], extra: `<span class="btn sm primary">${I('link')}Retarget…</span><div class="why">${I('alert')}Apply promo points to a screen that is not in this flow. Play skips it and lists it at the end.</div>`, undo: 'Retarget is one undo step. Animation and duration are kept.' }) });
}
function scrRetargetPick(theme) {
  const over = `<div class="kmode">${I('select')}<span>Pick a screen for <b>“Apply promo”</b> · <b>Esc</b> to cancel</span></div>
    ${cur2(P.promo[0] + 70, P.promo[1] + 40, 'target')}
    <div class="tip" data-css="left:${P.promo[0] - 30}px;top:${P.promo[1] + 140}px">Not in Checkout yet · it will be added as step 6</div>
    <div class="tst2" data-css="left:280px;bottom:60px">${I('check', 'ok')}Apply promo now goes to Promo applied<span class="btn xs">Undo</span></div>`;
  return shell2({ theme, crumb: CROWN, head: boardHead(), work: sampleBoard({ st: { promo: 'halo', cart: 'halo', pay: 'halo', conf: 'halo', decl: 'halo', stat: 'halo', gift: 'halo', rate: 'halo' }, over }), insp: inspThread({ title: 'Apply promo', sub: 'Picking a target on the board', kv: [['From', 'Cart · “Apply promo”'], ['To', 'Pick a screen…'], ['Valid', 'Screens from Project views'], ['Invalid', 'References, components']], extra: `<div class="why">${I('info')}Every valid screen shows a halo. Picking a screen that is not in the flow runs addScreen first, then retargetHotspot.</div>`, undo: 'Retarget is one undo step. The toast shows the result after the pick.' }) });
}
function scrConnectKeys(theme) {
  const x1 = cx('pay'), y0 = P.pay[1], yTop = 66, x2 = cx('rate');
  const over = `<svg class="thr" xmlns="http://www.w3.org/2000/svg"><path class="rubber" d="${orthoPath([[x1, y0], [x1, yTop], [x2, yTop], [x2, P.rate[1]]], 10)}"/></svg>
    <div class="kmode">${I('keyboard')}<span>Connecting from <b>Payment</b>. <span class="kbd">Tab</span> or arrows: next target · <span class="kbd">Enter</span> link · <span class="kbd">Esc</span> cancel</span></div>
    <div class="live"><span class="tag">live</span>“Target 3 of 7: Rate your order, version 1. Not in Checkout or Gift a tin.”</div>`;
  return shell2({ theme, crumb: CROWN, head: boardHead({ tool: 'link' }), work: sampleBoard({ st: { paySel: true, rate: 'halo' }, over: over + `<span class="focusr" data-css="position:absolute;left:${P.rate[0] - 8}px;top:${P.rate[1] - 8}px;width:${CW + 16}px;height:${CH + 50}px;outline:2px solid var(--hq-focus);border-radius:12px;z-index:8"></span>` }), insp: inspConnect() });
}
/* Drafting Table: Resources › Flows screens (board map, player, storyboard, outline) */
const FLOW_CRUMB = (v) => ['Design', 'Resources', 'Flows', v];
const FLOW = [
  { k: 'cart', t: 'Cart', r: '/checkout/cart', st: 'Default', cap: 'lk-cart', v: 'v3' },
  { k: 'pay', t: 'Payment', r: '/checkout/payment', st: 'Default', cap: 'lk-payment', v: 'v2' },
  { k: 'conf', t: 'Confirmation', r: '/checkout/done', st: 'Default', cap: 'lk-confirm', v: 'v1' },
  { k: 'dec', t: 'Payment · Declined', r: '/checkout/payment', st: 'card-declined', cap: 'lk-declined', v: 'v2' },
  { k: 'stat', t: 'Order status', r: '/orders/latest', st: 'Default', cap: 'lk-status', v: 'v1' },
  { k: 'gift', t: 'Gift note', r: '/checkout/gift', st: 'Default', cap: 'lk-gift', v: 'v1' },
];
const fl = (k) => FLOW.find((f) => f.k === k);
function flowHead(view) {
  const views = [['player', 'Player'], ['storyboard', 'Storyboard'], ['outline', 'Outline'], ['mapview', 'Board']];
  return `<span class="btn ghost sm" data-css="padding:0 8px;color:var(--hq-text)">${I('flow')}<b data-css="font-weight:600">Checkout flow</b>${I('chevd', 'sm')}</span>
    <span class="chip">Web</span><span class="chip bad">${I('alert')}1 issue</span><span class="grow"></span>
    <div class="seg">${views.map(([i, t]) => `<span class="${t === view ? 'on' : ''}">${I(i)}${t}</span>`).join('')}</div><span class="vsep"></span>
    <span class="btn sm">${I('grid')}Place on canvas</span><span class="ibtn">${I('more')}</span>`;
}
function flowsSide() {
  const f = (t, n, on, ex = '') => `<div class="snav-i ${on ? 'on' : ''}">${I('flow')}<span class="grow ellip">${t}</span>${ex}<span class="count">${n}</span></div>`;
  return resourcesNav('Flows') + `<div class="side-sec-head"><span class="eyebrow">Saved flows</span><span class="ibtn sm">${I('search', 'sm')}</span></div>
    <div class="snav" data-css="padding-top:0">${f('Checkout flow', 5, true)}${f('Signup flow', 3)}${f('Subscribe and save', 4)}
      <div class="eyebrow" data-css="padding:10px 8px 4px">Other projects</div>${f('Market day map', 3, false, `<span class="subtle" title="Switches project">${I('external', 'sm')}</span>`)}</div>
    <div data-css="padding:4px 16px 12px;margin-top:auto"><span class="btn sm block">${I('record')}Record a flow in live preview</span><div class="meta" data-css="margin-top:6px">Capture pages in the live preview, then add each screen to a flow.</div></div>`;
}
const fnode = (k, x, y, cls = '', extra = '') => {
  const f = fl(k);
  return `<div class="fnode ${cls}" data-css="${px({ left: x, top: y, width: 140, height: 124 })}"><div class="tw" data-css="height:88px">${wellBox(f.cap, 'position:absolute;inset:0')}${extra}</div>
    <div class="nl" data-css="padding:4px 8px"><b>${f.t}</b><span>${f.r}</span></div></div>`;
};
const sn = (n) => `<b data-css="display:inline-grid;place-items:center;width:14px;height:14px;border-radius:50%;background:var(--hq-flow-path);color:var(--hq-on-accent);font:700 9px/1 var(--hq-font-family-sans);margin-left:-4px">${n}</b>`;
function flowMapBoard({ sel = 'pay', cur = 'conf', compact = false } = {}) {
  const X = [20, 234, 448, 662], Y = [64, 248];
  const nodes = fnode('cart', X[0], Y[0], sel === 'cart' ? 'sel' : '') + fnode('pay', X[1], Y[0], sel === 'pay' ? 'sel' : '')
    + fnode('conf', X[2], Y[0], (cur === 'conf' ? 'cur ' : '') + (sel === 'conf' ? 'sel' : ''), `<span class="chip acc" data-css="position:absolute;left:6px;top:6px;height:18px;font-size:10px;background:var(--hq-surface-overlay)">${I('play')}Last played</span>`)
    + fnode('dec', X[2], Y[1]) + fnode('stat', X[3], Y[0]);
  const cols = ['Start', 'Step 1', 'Step 2', 'Step 3'].map((t, i) => `<span class="fcol-label" data-css="left:${X[i]}px;top:38px">${t}</span>`).join('');
  const links = linksSvg(
    conn([[160, 108], [234, 108]], { g: 'g-path' }) + conn([[374, 108], [448, 108]], { g: 'g-path' })
    + conn([[374, 150], [411, 150], [411, 292], [448, 292]]) + conn([[448, 336], [304, 336], [304, 188]])
    + conn([[588, 108], [662, 108]]) + conn([[518, 188], [518, 222], [534, 222]], { g: 'g-exit', head: 'none' })
    + conn([[732, 188], [732, 222], [744, 222]], { g: 'g-back', head: 'none' }) + conn([[90, 188], [90, 222], [104, 222]], { g: 'g-broken', head: 'none' }));
  const labels = label(197, 108, `${sn(1)}Continue`, 'path') + label(411, 108, `${sn(2)}Pay now`, 'path') + label(411, 221, 'Use test card') + label(372, 336, 'Try again')
    + label(625, 108, 'Track order')
    + `<span class="stub" data-css="left:534px;top:222px">${I('external')}Share receipt · exits</span><span class="stub" data-css="left:744px;top:222px">${I('back')}Back</span>`
    + `<span class="stub broken" data-css="left:104px;top:222px">${I('unlink')}Apply promo · no screen</span>`
    + `<span class="start-pill" data-css="left:20px;top:58px;transform:translateY(-100%)">${I('play')}Start</span>`;
  const tray = `<div data-css="position:absolute;left:20px;top:420px;right:250px;height:1px;background:var(--hq-border)"></div><div class="row" data-css="position:absolute;left:20px;top:430px;gap:12px"><span class="fcol-label" data-css="position:static">Not reachable from start · 1</span><span class="meta">No link points here. Link to it from a screen, or remove it from the flow.</span></div>`
    + fnode('gift', 20, 458, 'unreach');
  const legend = `<div class="float legend">${[['', 'Link'], ['g-back', 'Back'], ['g-exit', 'Exit'], ['g-broken', 'Broken'], ['g-path', 'Last played']].map(([g, t]) => `<span class="lg"><svg viewBox="0 0 26 10" class="links" data-css="position:static;width:26px;height:10px">${conn([[1, 5], [25, 5]], { g, head: g === 'g-exit' || g === 'g-back' || g === 'g-broken' ? 'none' : 'tri' })}</svg>${t}</span>`).join('')}</div>`;
  return `<div class="board"><div class="world">${cols}${nodes}${links}${labels}${tray}</div>${legend}
    ${minimap([[6, 10, 26, 24], [44, 10, 26, 24, 'sel'], [82, 10, 26, 24], [82, 44, 26, 24], [120, 10, 26, 24], [6, 84, 26, 24]], [2, 2, 166, 124])}${zoomCluster('64%')}</div>`;
}
function inspFlowNode() {
  return `<div class="ihead"><span class="kind">${I('screen')}</span><div class="grow"><h3>Payment</h3><div class="sub"><span class="mono">/checkout/payment</span><span>· Default state</span></div></div><span class="ibtn sm">${I('more')}</span></div>
  <div class="isec">${wellBox('lk-payment', 'width:100%;height:178px;border-radius:8px')}
    <div class="row" data-css="gap:6px"><span class="btn sm primary">${I('play')}Play from here</span><span class="btn sm">${I('grid')}Show on canvas</span><span class="ibtn">${I('live')}</span></div></div>
  <div class="isec"><h4>Pinned version</h4><dl class="kv"><dt>Version</dt><dd>v2 · Payment step</dd><dt>Captured</dt><dd>1 Dec 10:46 · static capture</dd><dt>Viewport</dt><dd>1280 × 800 @1x</dd></dl></div>
  <div class="isec"><h4>Links out<span class="act meta">2</span></h4>
    <div class="linkrow">${I('arrowr')}<span class="grow"><b>Pay now</b> → Confirmation</span><span class="meta">push · 240</span></div>
    <div class="linkrow">${I('arrowr')}<span class="grow"><b>Use test card</b> → Declined</span><span class="meta">push · 240</span></div>
    <span class="btn xs ghost" data-css="align-self:flex-start">${I('plus', 'sm')}Add hotspot link</span></div>
  <div class="isec"><h4>Links in<span class="act meta">2</span></h4>
    <div class="linkrow">${I('arrowl')}<span class="grow">From <b>Cart</b> · Continue</span></div>
    <div class="linkrow">${I('arrowl')}<span class="grow">From <b>Declined</b> · Try again</span></div></div>
  <div class="isec"><h4>Flow issues<span class="act meta">2</span></h4>
    <div class="notice bad">${I('unlink')}<div><b>Apply promo</b> on Cart points to a screen that is not in this flow.<div data-css="margin-top:4px"><span class="btn xs">Choose target</span></div></div></div>
    <div class="notice warn">${I('alert')}<div><b>Gift note</b> cannot be reached from Start.</div></div></div>`;
}
function scrFlowBoard(theme) {
  return shell({ theme, tab: 'Resources', crumb: FLOW_CRUMB('Board'), side: flowsSide(), head: flowHead('Board'), work: flowMapBoard(), insp: inspFlowNode() });
}
/* ---------- Player ---------- */
function scrFlowPlayer(theme) {
  const k = 600 / 1280;
  const hs = (x, y, w, h, t, cls = '') => `<span class="hotspot ${cls}" data-css="${px({ left: x * k, top: y * k, width: w * k, height: h * k })}"><b>${t}</b></span>`;
  const frame = `<div class="frame" data-css="width:600px;height:375px">${wellBox('lk-payment', 'position:absolute;inset:0')}
     ${hs(48, 84, 160, 30, '‹ Back to basket → Cart')}${hs(52, 596, 528, 64, 'Pay now → Confirmation')}${hs(52, 676, 170, 32, 'Use a test card → Declined', 'below')}</div>`;
  const thumbs = [['cart', 'seen'], ['pay', 'on'], ['conf', ''], ['dec', ''], ['stat', '']];
  const joins = [['arrowr', 'path'], ['arrowr', ''], ['', ''], ['', '']];
  const strip = thumbs.map(([key, c], i) => `<div class="thumb ${c}"><div class="tw">${wellBox(fl(key).cap, 'width:100%;height:100%')}</div><div class="tl"><b>${i + 1}</b>${fl(key).t}</div></div>`
    + (i < 4 ? `<div class="join ${joins[i][1]}" title="${joins[i][0] ? 'Linked' : 'List order only'}">${joins[i][0] ? I(joins[i][0]) : '<span data-css="width:4px;height:4px;border-radius:50%;background:currentColor;display:block"></span>'}</div>` : '')).join('');
  const work = `<div class="stage"><div class="evid">${I('info')}<span>Web approximation — prototype playback, not native evidence</span><span class="grow"></span><span class="chip line">${I('image')}Saved captures</span></div>
    <div class="stage-main"><span class="pos-pill"><span class="n">2 / 5</span><b>Payment</b><span class="subtle">Default</span></span>
      <span class="navbtn" data-css="left:24px">${I('prev', 'lg')}</span>${frame}<span class="navbtn" data-css="right:24px">${I('next', 'lg')}</span>
      <span class="meta" data-css="position:absolute;bottom:12px;left:50%;transform:translateX(-50%)">Saved captures are still images recorded from the live preview, not the live page.</span></div>
    <div class="transport"><span class="btn sm ghost">${I('start')}Start</span><span class="btn sm">${I('prev')}Previous</span><span class="btn sm">Next${I('next')}</span><span class="vsep"></span>
      <span class="btn sm ghost">${I('back')}Back along links</span><span class="vsep"></span><span class="btn sm ghost" data-css="background:var(--hq-surface-selected);color:var(--hq-text-selected)">${I('hotspot')}Hotspots <span class="kbd">H</span></span>
      <span class="grow"></span><span class="btn sm">${I('live')}Show this page in the live preview</span></div>
    <div data-css="padding:0 12px;background:var(--hq-surface)"><div class="progress"><i data-css="width:40%"></i></div></div>
    <div class="strip">${strip}</div></div>`;
  const insp = `<div class="ihead"><span class="kind">${I('player')}</span><div class="grow"><h3>Payment</h3><div class="sub">Screen 2 of 5 · arrived by <b data-css="font-weight:600">Continue</b> (push)</div></div></div>
    <div class="isec"><h4>This screen</h4><dl class="kv"><dt>Route</dt><dd class="mono">/checkout/payment</dd><dt>State</dt><dd>Default</dd><dt>Viewport</dt><dd>1280 × 800 @1x</dd><dt>Version</dt><dd>v2 · pinned</dd></dl></div>
    <div class="isec"><h4>Links on this screen<span class="act meta">3</span></h4>
      ${[['arrowr', 'Pay now', 'Confirmation'], ['arrowr', 'Use a test card', 'Declined'], ['back', '‹ Back to basket', 'Cart']].map(([i, a, b]) => `<div class="linkrow">${I(i)}<span class="grow"><b>${a}</b> → ${b}</span>${I('play', 'sm')}</div>`).join('')}</div>
    <div class="isec"><h4>Live preview</h4><span class="btn sm block">${I('live')}Show this page in the live preview</span><div class="meta">The live page is current and may differ from this capture.</div></div>
    <div class="isec"><h4>Playback history<span class="act meta">2 steps</span></h4>
      <ol data-css="margin:0;padding-left:18px;font-size:12px;line-height:20px;color:var(--hq-text-muted)"><li>Started at <b data-css="color:var(--hq-text)">Cart</b></li><li><b data-css="color:var(--hq-text)">Continue</b> → Payment <span class="subtle">(push)</span></li></ol>
      <div class="meta">Each step is labelled web approximation, never native evidence.</div></div>
    <div class="isec"><h4>Capture details<span class="act">${I('chevr', 'sm')}</span></h4></div>`;
  return shell({ theme, tab: 'Resources', crumb: FLOW_CRUMB('Player'), side: flowsSide(), head: flowHead('Player'), work, insp });
}
/* ---------- Storyboard ---------- */
function sbCard(key, n, x, y, cls = '') {
  const f = fl(key);
  return `<div class="fnode ${cls}" data-css="${px({ left: x, top: y, width: 150, height: 138 })}"><div class="tw" data-css="height:94px">${wellBox(f.cap, 'position:absolute;inset:0')}<span class="chip" data-css="position:absolute;left:6px;top:6px;height:18px;background:var(--hq-surface-overlay);color:var(--hq-text);font-weight:700">${n}</span></div>
    <div class="nl" data-css="padding:5px 8px"><b>${f.t}</b><span>${f.r}${f.st !== 'Default' ? ' · ' + f.st : ''}</span></div></div>`;
}
function scrFlowStoryboard(theme) {
  const X = [24, 222, 420, 618], Y0 = 54, Y1 = 290;
  const cards = sbCard('cart', 1, X[0], Y0) + sbCard('pay', 2, X[1], Y0, 'sel') + sbCard('conf', 3, X[2], Y0) + sbCard('stat', 5, X[3], Y0) + sbCard('dec', 4, X[2], Y1);
  const links = linksSvg(conn([[174, 101], [222, 101]]) + conn([[372, 101], [420, 101]]) + conn([[570, 101], [618, 101]])
    + conn([[297, 192], [297, 337], [420, 337]]) + conn([[495, 428], [495, 446], [250, 446], [250, 192]], { g: 'g-back' }));
  const lbl = (x, y, a, b) => `<span class="cn-label" data-css="left:${x}px;top:${y}px;flex-direction:column;height:auto;padding:3px 8px;line-height:13px;border-radius:8px"><b data-css="color:var(--hq-text);font-weight:600">${a}</b><span class="subtle">${b}</span></span>`;
  const labels = lbl(198, 140, 'Continue', 'push · 240') + lbl(396, 140, 'Pay now', 'push · 240') + lbl(594, 140, 'Track order', 'push · 240') + lbl(358, 337, 'Use test card', 'push · 240') + lbl(372, 446, 'Try again', 'back to 2');
  const rows = `<span class="fcol-label" data-css="left:24px;top:24px">Main path</span><span class="fcol-label" data-css="left:420px;top:262px">Branch from 2 · Payment</span><span class="fcol-label" data-css="left:24px;top:478px">Not reachable from start</span>
    <div data-css="position:absolute;left:24px;right:24px;top:466px;height:1px;background:var(--hq-border)"></div>`
    + sbCard('gift', '–', X[0], 500, 'unreach') + `<div class="stub" data-css="left:618px;top:258px">${I('external')}Share receipt · exits from 3</div><div class="stub broken" data-css="left:24px;top:222px">${I('unlink')}Apply promo · no screen</div>`;
  const work = `<div class="board nogrid" data-css="background:var(--hq-surface)"><div class="world">${rows}${cards}${links}${labels}</div></div>`;
  const insp = `<div class="ihead"><span class="kind">${I('flow')}</span><div class="grow"><h3>Checkout flow</h3><div class="sub">Web · 5 screens · 7 links · starts at Cart</div></div><span class="ibtn sm">${I('more')}</span></div>
    <div class="isec"><h4>Pinned versions</h4><div class="row" data-css="flex-wrap:wrap;gap:4px">${['Cart v3', 'Payment v2', 'Confirmation v1', 'Declined v2'].map((t) => `<span class="chip line">${I('pin')}${t}</span>`).join('')}<span class="chip">+2</span></div>
      <div class="meta">Each screen shows the exact version it was captured from. Nothing rebinds to “latest”.</div></div>
    <div class="isec"><h4>Transitions</h4><dl class="kv"><dt>Push</dt><dd>5 links · 240 ms</dd><dt>Pop</dt><dd>1 link</dd><dt>Exit</dt><dd>1 link (recorded, never opened)</dd></dl></div>
    <div class="isec"><h4>Issues<span class="act meta">2</span></h4>
      <div class="notice bad">${I('unlink')}<div><b>Apply promo</b> on Cart points to a screen that is not in this flow.</div></div>
      <div class="notice warn">${I('alert')}<div><b>Gift note</b> cannot be reached from Start.</div></div></div>
    <div class="isec"><h4>Share</h4><div class="row" data-css="gap:6px"><span class="btn sm">${I('star')}Rate in Taste</span><span class="btn sm">${I('grid')}Place on canvas</span></div></div>`;
  return shell({ theme, tab: 'Resources', crumb: FLOW_CRUMB('Storyboard'), side: flowsSide(), head: flowHead('Storyboard'), work, insp });
}
/* ---------- Outline ---------- */
function scrFlowOutline(theme) {
  const scr = (n, key, chips = '', cls = '') => `<div class="row ${cls}" data-css="height:40px;padding:0 10px;border-radius:8px;gap:10px">${I('chevd', 'sm')}<span class="chip sq" data-css="font-weight:700;color:var(--hq-text)">${n}</span>
    <span data-css="width:54px;height:34px;border-radius:4px;overflow:hidden;flex:none;outline:1px solid var(--hq-border)">${wellBox(fl(key).cap, 'width:100%;height:100%')}</span>
    <b data-css="font-weight:600">${fl(key).t}</b><span class="mono subtle">${fl(key).r}</span>${chips}</div>`;
  const ln = (icon, a, b, meta, cls = '', ex = '') => `<div class="row ${cls}" data-css="height:30px;padding:0 10px 0 52px;border-radius:7px;gap:8px;font-size:12.5px">${I(icon, 'sm')}<b data-css="font-weight:600">${a}</b><span class="subtle">→</span><span>${b}</span><span class="grow"></span>${ex}<span class="meta">${meta}</span></div>`;
  const list = `<div data-css="padding:16px 20px;max-width:760px;display:flex;flex-direction:column;gap:2px">
    <div class="row" data-css="padding:0 10px 10px"><span class="eyebrow grow">5 screens · 7 links</span><span class="meta"><span class="kbd">↑</span> <span class="kbd">↓</span> move · <span class="kbd">→</span> expand · <span class="kbd">Enter</span> play from here</span></div>
    ${scr(1, 'cart', '<span class="start-pill" data-css="position:static;transform:none">' + I('play') + 'Start</span>')}
    ${ln('arrowr', 'Continue', 'Payment', 'push · 240 ms')}${ln('unlink', 'Apply promo', 'no screen for route /promo', '', 'bad-row', '<span class="btn xs">Choose target</span>')}
    ${scr(2, 'pay')}
    <div class="row" data-css="height:30px;padding:0 10px 0 52px;border-radius:7px;gap:8px;font-size:12.5px;background:var(--hq-surface-selected);color:var(--hq-text-selected);outline:2px solid var(--hq-focus);outline-offset:1px">${I('arrowr', 'sm')}<b>Pay now</b><span>→</span><span>Confirmation</span><span class="grow"></span><span class="meta" data-css="color:inherit">push · 240 ms</span></div>
    ${ln('arrowr', 'Use test card', 'Payment · Declined', 'push · 240 ms')}${ln('back', '‹ Back to basket', 'Cart', 'pop')}
    ${scr(3, 'conf')}${ln('arrowr', 'Track order', 'Order status', 'push · 240 ms')}${ln('external', 'Share receipt', 'receipt.example (recorded, not opened)', 'exit')}
    ${scr(4, 'dec', '<span class="chip">card-declined</span>')}${ln('arrowr', 'Try again', 'Payment', 'push · 240 ms')}
    ${scr(5, 'stat')}${ln('back', 'Back', 'previous screen', 'pop')}
    <div class="eyebrow" data-css="padding:14px 10px 4px">Not reachable from start</div>${scr('–', 'gift', '<span class="chip warn">' + I('alert') + 'No link points here</span>')}</div>`;
  const work = `<div data-css="position:absolute;inset:0;overflow:hidden;background:var(--hq-surface)">${list}</div>`;
  const insp = `<div class="ihead"><span class="kind">${I('link')}</span><div class="grow"><h3>Pay now</h3><div class="sub">Hotspot on Payment → Confirmation</div></div></div>
    <div class="isec">${wellBox('lk-confirm', 'width:100%;height:178px;border-radius:8px')}<div class="meta">Destination: Confirmation · v1 · /checkout/done</div></div>
    <div class="isec"><h4>Transition</h4><div class="seg" data-css="width:100%">${['Instant', 'Push', 'Fade', 'Modal'].map((t) => `<span class="${t === 'Push' ? 'on' : ''}" data-css="flex:1;justify-content:center">${t}</span>`).join('')}</div>
      <div class="row"><span class="meta" data-css="width:60px">Duration</span><div class="slider"><span class="fill" data-css="width:40%"></span><span class="knob" data-css="left:40%"></span></div><span class="tnum" data-css="width:48px;text-align:right">240 ms</span></div></div>
    <div class="isec"><h4>Hotspot area</h4><div class="grid2"><div class="field tnum"><span class="lbl">X</span>52</div><div class="field tnum"><span class="lbl">Y</span>596</div><div class="field tnum"><span class="lbl">W</span>528</div><div class="field tnum"><span class="lbl">H</span>64</div></div><div class="meta">Source CSS pixels of the 1280 × 800 capture.</div></div>
    <div class="isec"><div class="row" data-css="gap:6px"><span class="btn sm">${I('play')}Play this link</span><span class="btn sm">${I('swap')}Retarget</span></div></div>`;
  return shell({ theme, tab: 'Resources', crumb: FLOW_CRUMB('Outline'), side: flowsSide(), head: flowHead('Outline'), work, insp });
}
/* ===== opus-r2: Player, Compare before/after with rail and step-along, Component specimen; each also at 760 x 560 ===== */
const flowSide = () => reviewNav('') + resourcesNav('Flows');
const shot2 = (cap, w, h, over = '') => `<div class="shot2" data-css="width:${w}px;height:${h}px"><div data-hq-content="captured" class="ovl" data-css="inset:0">${CAP[cap]()}</div>${over}</div>`;
// Payment hotspots in source CSS px (1280 x 800)
const PAY_HS = [['A', 56, 600, 520, 56, 'Pay now', 'Confirmation', 'push 240'], ['B', 56, 310, 522, 52, 'Card declined', 'Payment declined', 'modal 240'], ['C', 56, 92, 140, 20, '‹ Back to basket', 'Back', 'pop 240']];
function hsOver(k, hl = 'A') {
  return PAY_HS.map(([l, x, y, w, h]) => `<span class="hs ${l === hl ? 'hl' : ''}" data-css="left:${Math.round(x * k)}px;top:${Math.round(y * k)}px;width:${Math.round(w * k)}px;height:${Math.round(h * k)}px"><i class="${y * k < 18 ? 'in' : ''}">${l}</i></span>`).join('');
}
function flowHead2(view = 'Player', narrow = false) {
  return `<span class="btn ghost sm">${I('flow')}<b>Checkout</b>${I('chevd', 'sm')}</span>${narrow ? '' : '<span class="chip sq">Web</span>'}<span class="chip warn sq">${I('alert')}1</span><span class="vsep"></span>
    ${narrow ? `<span class="btn sm">${I('player')}Player${I('chevd', 'sm')}</span>` : `<div class="seg sm">${['Player', 'Storyboard', 'Outline', 'Board'].map((v) => `<span class="${v === view ? 'on' : ''}">${v}</span>`).join('')}</div>`}
    <span class="grow"></span>${narrow ? '' : `<span class="btn sm">${I('grid')}Show on board</span>`}<span class="ibtn">${I('more')}</span>`;
}
function playerTransport(narrow = false) {
  return `<div class="ptrans"><span class="ibtn" title="Start  Home">${I('start')}</span><span class="ibtn" title="Previous  ←">${I('prev')}</span><span class="btn sm primary">Next${I('chevr', 'sm')}</span><span class="btn sm" title="Back along links  Backspace">${I('back')}${narrow ? '' : 'Back along links'}</span>
    <span class="btn sm" title="Hotspots  H">${I('hotspot')}${narrow ? '' : 'Hotspots'}<span class="kbd">H</span></span>
    <span class="btn sm dis2" title="Needs an open live preview of storefront @ 4f2a91c">${I('live')}${narrow ? 'Live' : 'Show in live preview'}<span class="kbd">L</span></span>
    <span class="grow"></span>${narrow ? `<span class="btn sm">${I('strip')}Screens</span>` : '<span class="muted">2 of 5</span>'}</div>`;
}
function filmstrip() {
  const items = [['lk-cart', 'Cart'], ['lk-payment', 'Payment'], ['lk-confirm', 'Confirmation'], ['lk-declined', 'Payment declined'], ['lk-status', 'Order status']];
  const joins = ['→', '→', '·', '·'];
  return `<div class="prog"><i data-css="width:40%"></i></div><div class="film">${items.map(([c, t], i) => `${i ? `<span class="jn" title="${joins[i - 1] === '→' ? 'link' : 'order only'}">${joins[i - 1]}</span>` : ''}<div class="fi ${i === 1 ? 'on' : ''}"><div class="w2" data-hq-content="captured">${CAP[c]()}</div><b>${i + 1} · ${t}</b></div>`).join('')}
    <span class="grow"></span><span class="legend2"><span>→ link</span><span>${I('back')} back</span><span>· order only</span></span></div>`;
}
function playerInsp() {
  return `<div class="ihead"><span class="kind">${I('screen')}</span><div class="grow"><h3>Payment</h3><div class="sub"><span class="chip sq">v2 · pinned</span><span>Default</span></div></div></div>
    <div class="isec"><h4>Links on this screen <span class="act muted">H shows them</span></h4><div class="hsl">${PAY_HS.map(([l, , , , , lab, to, tr], i) => `<div class="hr ${i === 0 ? 'on' : ''}"><i>${l}</i>${lab} → ${to}<span>${tr}</span></div>`).join('')}</div>
      <div class="why">${I('info')}Letters sit on the capture; destinations live here, so nothing covers captured text. Hover a row to outline its area.</div></div>
    <div class="isec"><h4>Live preview</h4><span class="btn sm dis2">${I('live')}Show in live preview<span class="kbd">L</span></span><div class="why">${I('alert')}<span>Needs an open live preview of <span class="mono">storefront @ 4f2a91c</span>. None is open.</span></div><span class="btn sm">${I('external')}Open that preview</span></div>
    <div class="isec"><h4>This screen</h4>${kv2([['Route', '<span class="mono">/checkout/payment</span>'], ['State', 'Default'], ['Viewport', '1280 × 800'], ['Version', 'v2 · pinned in Checkout']])}<div class="row"><span class="btn sm">${I('grid')}Show on board</span><span class="btn sm">${I('compare')}Compare with v1</span></div></div>
    <div class="isec"><h4>Playback history</h4><div class="why">${I('clock')}1 · Cart → Continue → Payment · web approximation</div></div>`;
}
function scrPlayer2(theme) {
  const k = 0.56, w = Math.round(1280 * k), h = Math.round(800 * k);
  const work = `<div class="pstage"><div class="evbar">${I('info')}Web approximation — prototype playback, not native evidence<span class="scale">Static captures · 1280 × 800 · shown at 56%</span></div>
    <div class="pwrap"><span class="stepchip">2 / 5 · Payment <span>· Default</span></span>${shot2('lk-payment', w, h, hsOver(k))}</div>
    <div>${playerTransport()}${filmstrip()}</div></div>`;
  return shell2({ theme, tab: 'Resources', crumb: ['Design', 'Resources', 'Flows', 'Checkout'], side: flowSide(), head: flowHead2('Player'), work, insp: playerInsp(), sideOn: true });
}
function scrPlayerNarrow(theme) {
  const k = 0.44, w = Math.round(1280 * k), h = Math.round(800 * k);
  const work = `<div class="pstage"><div class="evbar">${I('info')}Web approximation · not native evidence<span class="scale">shown at 44%</span></div>
    <div class="pwrap"><span class="stepchip">2 / 5 · Payment</span>${shot2('lk-payment', w, h, hsOver(k))}</div>${playerTransport(true)}</div>`;
  const sheet = `<div class="sheet2" data-css="top:124px;width:300px"><div class="shh">Links on this screen<span class="grow"></span><span class="ibtn sm">${I('x')}</span></div><div class="isec"><div class="hsl">${PAY_HS.map(([l, , , , , lab, to], i) => `<div class="hr ${i === 0 ? 'on' : ''}"><i>${l}</i>${lab} → ${to}<span></span></div>`).join('')}</div></div>
    <div class="isec"><span class="btn sm dis2">${I('live')}Show in live preview</span><div class="why">${I('alert')}Needs an open live preview of storefront @ 4f2a91c.</div></div></div>`;
  return shell2({ theme, tab: 'Resources', crumb: ['Design', 'Flows', 'Checkout'], head: flowHead2('Player', true), work, overlay: '' }) + '' + sheetWrap(sheet);
}
const sheetWrap = (s) => s.replace('class="sheet2" data-css="top:124px;', 'class="sheet2" data-css="top:128px;right:0;');

/* ---------- Compare ---------- */
function cmpHead(narrow = false) {
  return `${narrow ? `<span class="btn sm">${I('overlay')}Before/after${I('chevd', 'sm')}</span>` : `<div class="seg sm">${['Strip', 'Before/after', 'Swipe', 'Matrix'].map((v) => `<span class="${v === 'Before/after' ? 'on' : ''}">${v}</span>`).join('')}</div>`}
    <span class="vsep"></span><span class="stepc" title="B = the version Checkout pins for this screen. A = the newest version of the same view captured before B.">${I('flow')}Checkout · <b>step 2 of 5</b><span class="ibtn" title="PageUp">‹</span><span class="ibtn" title="PageDown">${I('chevr', 'sm')}</span></span>
    <span class="grow"></span>${narrow ? '' : `<span class="btn sm ghost">${I('link')}Linked</span><span class="status ok"><span class="dot"></span>Saved</span><span class="btn sm">Save layout</span>`}`;
}
const REG = [[56, 300, 522, 64], [52, 478, 330, 34], [56, 600, 520, 56]];
function scrCompare2(theme) {
  const k = 0.6, w = 768, h = 480;
  const regs = REG.map(([x, y, rw, rh], i) => `<span class="dreg" data-css="left:${Math.round(x * k)}px;top:${Math.round(y * k)}px;width:${Math.round(rw * k)}px;height:${Math.round(rh * k)}px"><i>${i + 1}</i></span>`).join('');
  const work = `<div class="pstage" data-css="grid-template-rows:44px 1fr auto">
    <div class="evbar" data-css="gap:10px"><span class="role a">A · previous version</span><span class="btn xs ghost">Payment v1 ${I('chevd', 'sm')}</span><span class="vsep"></span><span class="role b">B · in Checkout</span><span class="btn xs ghost">Payment v2 ${I('chevd', 'sm')}</span><span class="muted">1280 × 800 · 28 Nov</span><span class="scale">Showing B · 60%</span></div>
    <div class="pwrap"><span class="stepchip">Showing <b>B</b> <span>· hold <span class="kbd">Space</span> to see A · <span class="kbd">B</span> toggles · <span class="kbd">J</span>/<span class="kbd">K</span> regions</span></span>${shot2('lk-payment', w, h, regs)}</div>
    <div class="rail2"><span class="muted" data-css="font-size:11.5px;white-space:nowrap">Versions</span><div class="track">
      <span class="tick hollow" data-css="left:9%"></span><span class="tl2 hollow" data-css="left:9%">v0 · image not stored</span>
      <span class="tick" data-css="left:36%"></span><span class="tl2" data-css="left:36%">v1 · 14 Nov</span><span class="pin a" data-css="left:36%">A</span>
      <span class="tick" data-css="left:68%"></span><span class="tl2" data-css="left:68%">v2 · 28 Nov · in Checkout</span><span class="pin" data-css="left:68%">B</span>
      <span class="tick" data-css="left:94%"></span><span class="tl2" data-css="left:94%">v3 · 30 Nov</span></div><span class="btn sm">${I('swap')}Swap</span></div></div>`;
  const insp = `<div class="ihead"><span class="kind">${I('compare')}</span><div class="grow"><h3>Payment v1 → v2</h3><div class="sub">Before/after · opened from Flows › Checkout</div></div></div>
    <div class="isec"><h4>Step along Checkout</h4><div class="notice">${I('info')}<div><b>B</b> is the version Checkout pins for this screen (v2). <b>A</b> is the newest version of Payment captured before B (v1). If there is none, A says “No earlier version of Payment”.</div></div><div class="row"><span class="btn sm">${I('chevr')}Next screen · Confirmation</span><span class="kbd">PageDown</span></div></div>
    <div class="isec"><h4>Differences <span class="act"><span class="switch on"></span></span></h4>${REG.map(([x, y, rw, rh], i) => `<div class="linkrow"><span class="role b" data-css="height:18px;min-width:18px;justify-content:center;background:var(--hqd-canvas-guide);color:var(--hqd-canvas-guide-fg)">${i + 1}</span><span class="grow">Region ${i + 1} · <span class="mono">${rw} × ${rh} at ${x}, ${y}</span></span><span class="muted">${(rw * rh / 10240).toFixed(1)}%</span></div>`).join('')}
      <div class="why">${I('info')}Computed from the two captures' pixels and drawn on top. The captures are shown unaltered. Regions are numbered by reading order; HQ does not guess what changed.</div></div>
    <div class="isec"><h4>Close the loop</h4><span class="btn sm dis2">${I('refresh')}Re-pin canvas card to v2</span><div class="why">${I('info')}Offered when Compare is opened from a board card. This one came from Flows.</div><span class="btn sm">${I('comment')}Annotate region 1…</span></div>`;
  return shell2({ theme, crumb: ['Design', 'Review', 'Compare'], side: reviewNav('Compare') + resourcesNav(''), head: cmpHead(), work, insp, sideOn: true });
}
function scrCompareNarrow(theme) {
  const k = 0.42, w = Math.round(1280 * k), h = Math.round(800 * k);
  const regs = REG.map(([x, y, rw, rh], i) => `<span class="dreg" data-css="left:${Math.round(x * k)}px;top:${Math.round(y * k)}px;width:${Math.round(rw * k)}px;height:${Math.round(rh * k)}px"><i>${i + 1}</i></span>`).join('');
  const work = `<div class="pstage" data-css="grid-template-rows:40px 1fr auto">
    <div class="evbar"><span class="role a">A</span><span class="btn xs">v1 ${I('chevd', 'sm')}</span><span class="role b">B</span><span class="btn xs">v2 · in Checkout ${I('chevd', 'sm')}</span><span class="btn xs ghost">${I('swap')}</span><span class="scale">B · 42%</span></div>
    <div class="pwrap"><span class="stepchip">Showing <b>B</b> <span>· hold Space for A</span></span>${shot2('lk-payment', w, h, regs)}</div>
    <div class="ptrans"><span class="btn sm">${I('diff')}Differences · 3</span><span class="kbd">J</span><span class="kbd">K</span><span class="grow"></span><span class="btn sm">${I('sider')}Details</span></div></div>`;
  return shell2({ theme, crumb: ['Design', 'Compare'], head: cmpHead(true), work });
}

/* ---------- Component specimen ---------- */
const VARIANTS = [['Primary', 'variant="primary"'], ['Secondary', 'variant="secondary"'], ['Ghost', 'variant="ghost"']];
const STATES = [['Default', ''], ['disabled', 'prop'], ['busy', 'prop'], ['Hover', 'forced'], ['Focus', 'forced'], ['Pressed', 'forced']];
function specCell(vi, si, dark = false, sel = false) {
  const v = VARIANTS[vi][0].toLowerCase(); const st = STATES[si][0];
  if (v === 'ghost' && st === 'busy') return `<div class="sc no"><span>No busy state</span></div>`;
  const cls = { disabled: 'dis', Hover: 'hov', Focus: 'foc', Pressed: 'prs' }[st] || '';
  const inner = st === 'busy' ? `<span class="cmpb ${v}"><span class="spin"></span>Adding</span>` : `<span class="cmpb ${v} ${cls}">Add to bag</span>`;
  return `<div class="sc ${sel ? 'sel' : ''}"><div class="cmpstage ${dark ? 'dk' : ''}" data-hq-content="producer">${inner}</div></div>`;
}
function specimen(cols = STATES.length, dark = false, colW = '1fr') {
  const head = `<div class="sh">Variant</div>${STATES.slice(0, cols).map(([s, k]) => `<div class="sh">${s === 'Default' ? 'Default' : s}${k === 'prop' ? '<span class="gnote">prop</span>' : k === 'forced' ? '<span class="gnote">forced · gated</span>' : ''}</div>`).join('')}`;
  const rows = VARIANTS.map(([n, p], vi) => `<div class="sv">${n}<span>${p.replace("=", "=<wbr>")}</span></div>${STATES.slice(0, cols).map((_, si) => specCell(vi, si, dark, vi === 0 && si === 3)).join('')}`).join('');
  return `<div class="spec" data-css="grid-template-columns:120px repeat(${cols}, ${colW})">${head}${rows}</div>`;
}
function compHead(narrow = false) {
  return `<span class="btn ghost sm">${I('component')}<b>Button</b></span><span class="chip sq">r3</span><span class="vsep"></span>
    ${narrow ? `<span class="btn sm">Specimen${I('chevd', 'sm')}</span>` : `<div class="seg sm">${['Specimen', 'Single', 'Tokens', 'Motion'].map((v) => `<span class="${v === 'Specimen' ? 'on' : ''}">${v}</span>`).join('')}</div>`}
    <span class="grow"></span>${narrow ? `<span class="btn sm">${I('sun')}Light${I('chevd', 'sm')}</span>` : `<span class="muted" data-css="font-size:11.5px;white-space:nowrap" title="Independent of HQ appearance">Preview scheme</span><div class="seg sm"><span class="on">Light</span><span>Dark</span></div><span class="btn sm">${I('plus')}Place on board</span>`}`;
}
function scrSpecimen(theme) {
  const work = `<div data-css="position:absolute;inset:0;padding:16px;overflow:hidden;display:flex;flex-direction:column;gap:12px;background:var(--hq-canvas)">
    ${specimen()}
    <div class="notice warn">${I('alert')}<div><b>Hover, focus and pressed are GATED.</b> They render only if the sandbox can run the forcing script under its own nonce. If not, those columns are replaced by one note: “Hover, focus and pressed can't be forced in this sandbox.”</div></div>
    <div class="why">${I('info')}Each cell is its own sandbox frame. At most 24 run at once; cells off screen show “Not rendered while off screen” and mount on scroll. Every frame keeps “Web sandbox preview · not native evidence”.</div></div>`;
  const insp = `<div class="ihead"><span class="kind">${I('component')}</span><div class="grow"><h3>Primary · Hover</h3><div class="sub">differs from Primary by <span class="mono">:hover</span></div></div></div>
    <div class="isec"><h4>Props <span class="act muted">from PropSpec</span></h4>${kv2([['label', '<span class="inp">Add to bag</span>'], ['variant', 'primary'], ['size', 'md'], ['disabled', '<span class="switch"></span>'], ['busy', '<span class="switch"></span>']])}</div>
    <div class="isec"><h4>Tokens used</h4><div class="why">${I('token')}<span class="mono">color.brand.700 · radius.pill · space.3</span></div></div>
    <div class="isec"><h4>Used on boards</h4><div class="linkrow">${I('grid')}<span class="grow">Autumn launch · Canvas</span><span class="muted">1 card</span></div><div class="linkrow">${I('grid')}<span class="grow">Pricing ideas</span><span class="chip warn sq">pins r2 · r3 is newer</span></div><div class="why">${I('info')}From board placements only. HQ has no record of which captures show this component.</div></div>`;
  return shell2({ theme, tab: 'Resources', crumb: ['Design', 'Resources', 'Components', 'Button'], side: reviewNav('') + resourcesNav('Components'), head: compHead(), work, insp, sideOn: true });
}
function scrSpecimenNarrow(theme) {
  const work = `<div data-css="position:absolute;inset:0;padding:10px;overflow:hidden;background:var(--hq-canvas)"><div class="hscroll" data-scroll-left="230"><div data-css="width:860px">${specimen(6, false, '120px').replace('class="spec"', 'class="spec sticky"')}</div></div>
    <div class="tst2" data-css="left:10px;bottom:10px;white-space:normal;max-width:420px">${I('info')}Scrolls sideways · the variant column stays put · Props open as a Sheet<span class="btn xs">Props</span></div></div>`;
  return shell2({ theme, tab: 'Resources', crumb: ['Design', 'Components', 'Button'], head: compHead(true), work });
}
/* Drafting Table: Review › Compare screens */
CAP['lk-payment-v3'] = () => SV(1280, 800, R(0, 0, 1280, 800, LK.cream) + lkNav() + TX(56, 106, 14, '#7C7466', '‹ Back to basket', { fam: SANS, w: 600 }) + TX(56, 160, 42, LK.ink, 'Payment')
  + field(56, 210, 520, 'Name on card', 'A. Example') + field(56, 300, 520, 'Card number', '•••• •••• •••• 4242') + field(56, 390, 250, 'Expiry', '09 / 28') + field(326, 390, 250, 'Security code', '•••')
  + R(56, 486, 18, 18, 'none', 4, `stroke="${LK.green}" stroke-width="2"`) + TX(86, 501, 15, '#5A5446', 'Make this my default card', { fam: SANS })
  + R(56, 600, 520, 56, LK.terra, 28) + TX(316, 636, 18, '#fff', 'Pay £38.50', { fam: SANS, w: 700, a: 'middle' }) + TX(56, 698, 14, LK.terra, 'Use a test card', { fam: SANS, w: 700 })
  + lkSummary(844, 180, '') + R(872, 462, 120, 26, '#E3E9DD', 13) + TX(932, 480, 12, LK.green, 'Free delivery', { fam: SANS, w: 700, a: 'middle' }) + R(1004, 470, 160, 10, LK.dim, 5));
const CMP_CRUMB = (v) => ['Design', 'Review', 'Compare', v];
function compareHead(view) {
  const v = [['strip', 'Strip'], ['overlay', 'Before/after'], ['swipe', 'Swipe'], ['matrix', 'Matrix']];
  return `<div class="seg">${v.map(([i, t]) => `<span class="${t === view ? 'on' : ''}">${I(i)}${t}</span>`).join('')}</div><span class="vsep"></span>
    <span class="btn sm ghost" data-css="background:var(--hq-surface-selected);color:var(--hq-text-selected)">${I('link')}Linked</span><span class="grow"></span>
    <div class="tgroup">${['select', 'box', 'arrowtool', 'pen', 'eraser'].map((t, i) => `<span class="ibtn ${i === 0 ? 'on' : ''}">${I(t)}</span>`).join('')}</div>
    <span class="status ok"><span class="dot"></span>Saved</span><span class="btn sm">Save layout</span>`;
}
const phead = (role, rc, view, ver, meta, ex = '') => `<div class="phead" ${ex}><span class="role ${rc}">${role}</span><div class="vp"><b>${view}<span class="subtle" data-css="font-weight:500">· ${ver}</span>${I('chevd', 'sm')}</b><span>${meta}</span></div><span class="ibtn sm">${I('more')}</span></div>`;
const crop = (id, W, H, x, y, w, h, bw, bh) => { const k = bw / w; return `<div class="well" data-hq-content="captured" data-css="width:${bw}px;height:${bh}px;border-radius:5px;flex:none"><div data-css="position:absolute;left:${-x * k}px;top:${-y * k}px;width:${W * k}px;height:${H * k}px">${CAP[id]()}</div></div>`; };
const REGIONS = [[52, 596, 528, 64], [52, 478, 330, 34], [860, 452, 330, 44]];
function scrCompareSwipe(theme) {
  const k = 720 / 1280, cut = 56;
  const boxes = REGIONS.map(([x, y, w, h], i) => `<span class="diffbox" data-css="${px({ left: x * k - 3, top: y * k - 3, width: w * k + 6, height: h * k + 6 })}"><i>${i + 1}</i></span>`).join('');
  const work = `<div class="cmp-wrap"><div class="row" data-css="padding:10px 12px 0;gap:8px">${phead('Baseline', 'base', 'Payment', 'v2 Payment step', '1280 × 800 · static capture · 1 Dec 10:46', 'data-css="flex:1"')}
      <span class="ibtn" title="Swap sides">${I('swap')}</span>${phead('Candidate', 'cand', 'Payment', 'v3 Express pay', '1280 × 800 · static capture · 1 Dec 14:02', 'data-css="flex:1"')}</div>
    <div data-css="flex:1;display:grid;place-items:center;position:relative">
      <div class="frame" data-css="width:720px;height:450px">
        ${wellBox('lk-payment-v3', 'position:absolute;inset:0')}
        <div data-css="position:absolute;inset:0;clip-path:inset(0 ${100 - cut}% 0 0)">${wellBox('lk-payment', 'position:absolute;inset:0')}</div>
        ${boxes}<span class="side-tag" data-css="left:10px">v2 · Baseline</span><span class="side-tag" data-css="right:10px">v3 · Candidate</span>
        <span class="swipe-div" data-css="left:${cut}%"><span class="swipe-knob">${I('gripv')}</span></span></div></div>
    <div class="transport"><span class="row" data-css="gap:8px"><span class="switch on"></span><b data-css="font-weight:600;font-size:12.5px">Show differences</b><span class="meta">3 regions · 4.1% of pixels</span></span><span class="grow"></span>
      <span class="meta">Divider</span><div class="slider" data-css="flex:none;width:160px"><span class="fill" data-css="width:${cut}%"></span><span class="knob" data-css="left:${cut}%"></span></div><span class="tnum" data-css="width:36px">${cut}%</span>
      <span class="meta"><span class="kbd">←</span> <span class="kbd">→</span> 1% · <span class="kbd">Shift</span> 10%</span></div></div>`;
  const insp = `<div class="ihead"><span class="kind">${I('swipe')}</span><div class="grow"><h3>Payment: v2 and v3</h3><div class="sub">Swipe · same viewport, 1280 × 800</div></div><span class="ibtn sm">${I('more')}</span></div>
    <div class="isec"><h4>Changed regions<span class="act meta">3</span></h4>
      ${REGIONS.map(([x, y, w, h], i) => `<div class="row" data-css="gap:10px;align-items:center">${crop('lk-payment-v3', 1280, 800, x - 10, y - 10, w + 20, h + 20, 92, Math.round(92 * (h + 20) / (w + 20)))}<div class="grow" data-css="min-width:0"><b data-css="font-size:12px;display:flex;gap:6px;align-items:center"><span class="diffbox" data-css="position:static;display:inline-block;width:16px;height:16px;border:0;background:var(--hq-diff-region);color:var(--hq-canvas-guide-fg);font:700 10px/16px var(--hq-font-family-sans);text-align:center">${i + 1}</span>Region ${i + 1}</b><div class="meta tnum">${w} × ${h} at ${x}, ${y} · ${[3.1, 0.6, 0.4][i]}%</div></div><span class="ibtn sm">${I('fitsel', 'sm')}</span></div>`).join('')}
      <div class="meta">Computed from the two captures’ pixels and drawn on top. The captures are shown unaltered.</div>
      <div class="row" data-css="gap:6px"><span class="btn xs">${I('comment', 'sm')}Annotate regions</span><span class="btn xs ghost">Sensitivity: normal${I('chevd', 'sm')}</span></div></div>
    <div class="isec"><h4>Baseline</h4><dl class="kv"><dt>Version</dt><dd>v2 · Payment step</dd><dt>Captured</dt><dd>1 Dec 10:46 · browser</dd><dt>Digest</dt><dd class="mono">sha256:9f1c…a07e</dd></dl></div>
    <div class="isec"><h4>Candidate</h4><dl class="kv"><dt>Version</dt><dd>v3 · Express pay</dd><dt>Captured</dt><dd>1 Dec 14:02 · browser</dd><dt>Digest</dt><dd class="mono">sha256:41be…19c2</dd></dl></div>
    <div class="isec"><div class="row" data-css="gap:6px"><span class="btn sm">${I('grid')}Re-pin canvas card to v3</span></div></div>`;
  return shell({ theme, crumb: CMP_CRUMB('Swipe'), side: reviewNav('Compare') + compareSide(), head: compareHead('Swipe'), work, insp });
}
function compareSide() {
  const c = (t, m, on) => `<div class="snav-i ${on ? 'on' : ''}" data-css="height:auto;padding:6px 8px;align-items:flex-start">${I('compare')}<span class="grow" data-css="display:flex;flex-direction:column"><span>${t}</span><span class="meta">${m}</span></span></div>`;
  return `<div class="side-sec-head"><span class="eyebrow">Saved comparisons</span><span class="ibtn sm">${I('plus', 'sm')}</span></div><div class="snav" data-css="padding-top:0">${c('Payment: v2 and v3', 'Swipe · 2 panels', true)}${c('Home hero on phones', 'Strip · 3 panels')}${c('Home across sizes', 'Matrix · 3 × 3')}</div>`;
}
function versionPicker(x, y) {
  const row = (cap, t, m, cls = '', tag = '') => `<div class="vrow ${cls}"><div class="th">${wellBox(cap, 'width:100%;height:100%')}</div><div class="tx"><b>${t}</b><span>${m}</span></div>${tag}</div>`;
  return `<div class="menu vpick" data-css="left:${x}px;top:${y}px"><div class="vp-search"><div class="field">${I('search', 'sm')}<span class="subtle grow">Find a view or version</span><span class="kbd">↑↓</span></div></div>
    <div class="vp-list"><div class="eyebrow mlabel">Payment · this view</div>
      ${row('lk-payment-v3', 'v3 · Express pay', '1 Dec 14:02 · 1280 × 800', 'on', `<span class="rtag" data-css="background:var(--hq-accent-soft);color:var(--hq-accent-text)">Candidate</span>`)}
      ${row('lk-payment', 'v2 · Payment step', '1 Dec 10:46 · 1280 × 800', 'hov', '<span class="rtag">Baseline</span>')}
      ${row('lk-declined', 'v2 · card-declined state', '1 Dec 10:48 · 1280 × 800')}
      <div class="eyebrow mlabel">Other views</div>${row('lk-cart', 'Cart · v3', '30 Nov · 1280 × 800')}${row('lk-confirm', 'Confirmation · v1', '29 Nov · 1280 × 800')}
      <div class="hsep"></div><div class="mi">${I('live')}<span>Live preview of v3</span><span class="sc">Fake preview</span></div></div></div>`;
}
function scrCompareOverlay(theme) {
  const work = `<div class="cmp-wrap"><div class="row" data-css="padding:10px 12px 0;gap:8px">${phead('Baseline', 'base', 'Payment', 'v2 Payment step', '1280 × 800 · static capture', 'data-css="flex:1"')}
      <span class="ibtn">${I('swap')}</span>${phead('Candidate', 'cand', 'Payment', 'v3 Express pay', '1280 × 800 · static capture', 'data-css="flex:1;box-shadow:0 0 0 2px var(--hq-focus)"')}</div>
    <div data-css="flex:1;display:grid;place-items:center;position:relative">
      <div class="frame derived" data-hq-derived="onion" data-css="width:720px;height:450px;overflow:visible">
        <div data-css="position:absolute;inset:0;overflow:hidden;border-radius:8px">${CAP['lk-payment']()}<div data-css="position:absolute;inset:0;opacity:.4">${CAP['lk-payment-v3']()}</div></div>
        <span class="derived-tag" data-css="left:10px;top:10px">${I('onion')}Derived overlay · not a capture</span></div>
      <div class="float" data-css="left:50%;bottom:14px;transform:translateX(-50%);gap:10px;padding:6px 12px">
        <div class="seg sm">${[['onion', 'Onion skin'], ['blink', 'Blink'], ['diff', 'Difference']].map(([i, t], n) => `<span class="${n === 0 ? 'on' : ''}">${I(i)}${t}</span>`).join('')}</div>
        <span class="meta">v2</span><div class="slider" data-css="flex:none;width:150px"><span class="fill" data-css="width:40%"></span><span class="knob" data-css="left:40%"></span></div><span class="meta" data-css="white-space:nowrap">v3 · 40%</span></div></div>
    ${versionPicker(452, 64)}</div>`;
  const insp = `<div class="ihead"><span class="kind">${I('overlay')}</span><div class="grow"><h3>Before/after</h3><div class="sub">Payment v2 under v3</div></div></div>
    <div class="isec"><h4>Overlay</h4><div class="seg" data-css="width:100%">${['Onion skin', 'Blink', 'Difference'].map((t, i) => `<span class="${i === 0 ? 'on' : ''}" data-css="flex:1;justify-content:center">${t}</span>`).join('')}</div>
      <div class="row"><span class="meta" data-css="width:62px">Candidate</span><div class="slider"><span class="fill" data-css="width:40%"></span><span class="knob" data-css="left:40%"></span></div><span class="tnum" data-css="width:34px;text-align:right">40%</span></div>
      <div class="notice warn">${I('onion')}<div>Onion skin and Difference are <b>computed images</b>, outlined and labelled. Captured pixels are never faded or blended in place.</div></div></div>
    <div class="isec"><h4>Blink</h4><div class="row"><span class="meta" data-css="width:62px">Interval</span><div class="field select" data-css="flex:1">600 ms${I('chevd', 'sm')}</div></div><div class="meta">Alternates both captures at full strength. Hold <span class="kbd">Space</span> to peek instead; with reduced motion Blink only switches on key press.</div></div>
    <div class="isec"><h4>Alignment</h4><div class="grid2"><div class="field tnum"><span class="lbl">X</span>0</div><div class="field tnum"><span class="lbl">Y</span>0</div></div><div class="meta">Nudge the candidate with Alt + arrows when captures are offset.</div></div>`;
  return shell({ theme, crumb: CMP_CRUMB('Before/after'), side: reviewNav('Compare') + compareSide(), head: compareHead('Before/after'), work, insp });
}
function scrCompareStrip(theme) {
  const panel = (role, rc, view, ver, cap, ex = '') => `<div data-css="flex:1;min-width:0;display:flex;flex-direction:column;gap:8px">${phead(role, rc, view, ver, 'Phone · 390 × 844 @3x')}
     <div class="frame" data-css="flex:1;border-radius:10px">${wellBox(cap, 'position:absolute;inset:0')}${ex}<span data-css="position:absolute;right:3px;top:8px;width:4px;height:120px;border-radius:2px;background:rgba(0,0,0,.28)"></span></div></div>`;
  const grip = `<div data-css="width:12px;flex:none;display:grid;place-items:center;color:var(--hq-text-subtle)">${I('gripv')}</div>`;
  const ann = `<span class="diffbox" data-css="left:14px;top:96px;width:226px;height:176px;border-color:var(--hq-accent-strong)"><i data-css="background:var(--hq-accent);color:var(--hq-on-accent)">A</i></span>`;
  const work = `<div class="cmp-wrap"><div class="row" data-css="padding:8px 12px 0;gap:8px"><span class="chip acc">${I('link')}Linked scroll and zoom · top</span><span class="chip">${I('app')}Viewports matched: Phone</span><span class="grow"></span><span class="btn sm">${I('plus')}Add panel</span></div>
    <div data-css="flex:1;display:flex;gap:0;padding:10px 12px 12px;min-height:0">${panel('Baseline', 'base', 'Home', 'v1 Hero first pass', 'lk-m-home-v1')}${grip}${panel('Candidate', 'cand', 'Home', 'v2 Hero second pass', 'lk-m-home-v2', ann)}${grip}${panel('Reference', '', 'Fernwood', 'Home (mobile)', 'fw-m-home')}</div></div>`;
  const insp = `<div class="ihead"><span class="kind">${I('strip')}</span><div class="grow"><h3>Home hero on phones</h3><div class="sub">Strip · 3 panels of 12</div></div></div>
    <div class="isec"><h4>Panels</h4>${[['Baseline', 'base', 'Home · v1'], ['Candidate', 'cand', 'Home · v2'], ['Reference', '', 'Fernwood · Home']].map(([r, c, t]) => `<div class="linkrow"><span class="subtle">${I('gripv', 'sm')}</span><span class="role ${c}" data-css="font:600 10.5px/18px var(--hq-font-family-sans);padding:0 6px;border-radius:5px;background:${c === 'base' ? 'var(--hq-surface-selected)' : c === 'cand' ? 'var(--hq-accent-soft)' : 'var(--hq-control)'}">${r}</span><span class="grow">${t}</span><span class="ibtn sm">${I('x', 'sm')}</span></div>`).join('')}</div>
    <div class="isec"><h4>Viewport</h4><div class="field select">Phone · 390 × 844 @3x${I('chevd', 'sm')}</div><div class="row"><span class="switch on"></span><span data-css="font-size:12.5px">Link scroll and zoom</span></div></div>
    <div class="isec"><h4>Annotations<span class="act meta">1</span></h4><div class="linkrow"><span class="apin" data-css="position:static;display:inline-block;width:18px;height:18px;border-radius:50% 50% 50% 2px;background:var(--hq-accent);color:var(--hq-on-accent);font:700 10px/18px var(--hq-font-family-sans);text-align:center">A</span><span class="grow">Hero art crowds the heading on small phones</span></div></div>`;
  return shell({ theme, crumb: CMP_CRUMB('Strip'), side: reviewNav('Compare') + compareSide(), head: compareHead('Strip'), work, insp });
}
function scrCompareMatrix(theme) {
  const cols = [['Phone', '390 × 844', 0.46], ['Tablet landscape', '1180 × 820', 1.44], ['Laptop', '1440 × 900', 1.6]];
  const rows = [['Home · v1', 'Hero first pass', ['lk-m-home-v1', null, 'lk-home-v1']], ['Home · v2', 'Hero second pass', ['lk-m-home-v2', 'lk-home-v2', 'lk-home-v2']], ['Fernwood', 'Reference', ['fw-m-home', null, 'fw-home']]];
  const cell = (cap, ratio, c) => cap ? `<div class="mx-cell"><div class="cw">${wellBox(cap, ratio < 1 ? `height:168px;width:${Math.round(168 * ratio)}px;border-radius:6px` : `width:92%;aspect-ratio:${ratio};border-radius:4px`)}</div><div class="cl"><span class="grow">${c[0]}</span><span class="tnum">${c[1]}</span></div></div>`
    : `<div class="mx-cell missing"><div class="cw"><div class="col" data-css="align-items:center;gap:6px">${I('image', 'lg')}<span>No capture at ${c[1]}</span><span class="btn xs">${I('live', 'sm')}Capture in live preview</span></div></div></div>`;
  const work = `<div data-css="position:absolute;inset:0;padding:12px 14px;background:var(--hq-board-bg);display:grid;grid-template-columns:92px repeat(3,minmax(0,1fr));grid-template-rows:28px repeat(3,minmax(0,1fr));gap:10px">
    <span></span>${cols.map(([n, s]) => `<div class="row" data-css="font-size:12px"><b data-css="font-weight:600">${n}</b><span class="meta">${s}</span></div>`).join('')}
    ${rows.map(([t, m, caps]) => `<div data-css="display:flex;flex-direction:column;justify-content:center"><b data-css="font-size:12.5px">${t}</b><span class="meta">${m}</span></div>${caps.map((c, i) => cell(c, cols[i][2], cols[i])).join('')}`).join('')}</div>`;
  const insp = `<div class="ihead"><span class="kind">${I('matrix')}</span><div class="grow"><h3>Home across sizes</h3><div class="sub">Matrix · 3 rows × 3 viewports</div></div></div>
    <div class="isec"><h4>Rows</h4><div class="row" data-css="flex-wrap:wrap;gap:4px">${['Home · v1', 'Home · v2', 'Fernwood'].map((t) => `<span class="chip line">${t}${I('x', 'sm')}</span>`).join('')}<span class="chip">${I('plus')}Add</span></div></div>
    <div class="isec"><h4>Viewports</h4>${['Phone compact · 375', 'Phone · 390', 'Phone large · 430', 'Tablet portrait · 820', 'Tablet landscape · 1180', 'Laptop · 1440', 'Desktop · 1920'].map((t, i) => `<div class="row" data-css="height:24px;font-size:12.5px"><span class="check ${[1, 4, 5].includes(i) ? 'on' : ''}">${[1, 4, 5].includes(i) ? I('check', 'sm') : ''}</span>${t}</div>`).join('')}</div>
    <div class="isec"><div class="notice warn">${I('image')}<div><b>2 cells have no capture.</b> Capture them in the live preview; Compare never fills a gap with a resized image.</div></div></div>`;
  return shell({ theme, crumb: CMP_CRUMB('Matrix'), side: reviewNav('Compare') + compareSide(), head: compareHead('Matrix'), work, insp });
}
/* ===== opus-r2: owner decision boards (default on the left) ===== */
function decBoard(theme, { id, q, why, a, b }) {
  const col = (o, def) => `<div class="dec-c"><div class="tag2"><span class="pill ${def ? 'def' : 'alt'}">${def ? 'DEFAULT · (a)' : 'ALTERNATIVE · (b)'}</span>${o.title}</div>
    <div class="sub2">${o.sub}</div><div class="frame2">${o.frame}</div>
    <div class="pc"><div><h5>Gains</h5><ul>${o.pros.map((p) => `<li>${p}</li>`).join('')}</ul></div><div><h5>Costs</h5><ul>${o.cons.map((p) => `<li>${p}</li>`).join('')}</ul></div></div></div>`;
  return `<div class="dec"><div class="dec-h"><h2>${id} · ${q}</h2><p>${why}</p></div><div class="dec-g">${col(a, true)}${col(b, false)}</div></div>`;
}
/** A crop of the sample board: board coordinates, scaled. */
const crop2 = (inner, { x = 0, y = 0, k = 0.9, w = 1100, h = 800 } = {}) => `<div data-css="position:absolute;left:${-x * k}px;top:${-y * k}px;width:${w}px;height:${h}px;transform-origin:0 0;transform:scale(${k})">${inner}</div>`;

function scrDecisionD3(theme) {
  const ty = P.conf[1] + 47;
  const thread = `<g class="sel"><path class="case" d="M${P.conf[0] + CW} ${ty} L${P.rate[0] - 5} ${ty}"/><path class="ln" d="M${P.conf[0] + CW} ${ty} L${P.rate[0] - 5} ${ty}"/>${ah2([P.rate[0], ty], [P.conf[0] + CW, ty])}</g>`;
  const aOver = `<div class="pop2 arrow-t" data-css="left:${P.rate[0] - 150}px;top:${P.rate[1] + 146}px;width:300px"><div class="ph">${I('link')}<b>New link in Checkout</b></div>
      <div class="pb"><div class="r"><label>From</label><span>Confirmation · <b>Whole screen</b></span></div><div class="r"><label>To</label><span class="inp ro">Rate your order v1 · step 6</span></div><div class="r"><label>Transition</label><div class="segc"><span class="on">Push</span><span>Fade</span><span>Modal</span><span>…</span></div></div></div>
      <div class="pf"><span class="ok">${I('check')}Saved to Checkout.</span><span class="grow"></span><span class="btn xs">Undo</span><span class="btn xs primary">Done</span></div></div>`;
  const aBoard = sampleBoard({ st: { rateSel: true }, over: aOver, extraThreads: thread, rateBeads: beads([6]), extraLabels: tl((P.conf[0] + CW + P.rate[0]) / 2, ty - 16, 'To Rate…', 'sel') }).replace(/<div class="float zoomc">[\s\S]*?<\/div>(?=<\/div>$)/, '');
  const bOver = `<svg class="thr" xmlns="http://www.w3.org/2000/svg"><path class="rubber" d="M${P.conf[0] + CW} ${ty} L${P.rate[0]} ${ty}"/></svg>
    <div class="pop2 arrow-t" data-css="left:${P.rate[0] - 150}px;top:${P.rate[1] + 146}px;width:300px"><div class="ph">${I('flow')}<b>Link these screens in Flows?</b></div>
      <div class="pb"><div class="note2">The board does not change flows. Flows opens Checkout with this pair preselected:</div><div class="linkrow">${I('screen')}Confirmation <span class="muted">→</span> Rate your order</div><div class="note2">${I('info')}Rate your order is not in Checkout. Flows will offer to add it.</div></div>
      <div class="pf"><span class="grow"></span><span class="btn xs">Cancel</span><span class="btn xs primary">${I('flow')}Open in Flows</span></div></div>`;
  const bBoard = sampleBoard({ st: { rate: 'halo' }, over: bOver, noZoom: true });
  return decBoard(theme, {
    id: 'D3', q: 'Does dragging between screens on the board edit the flow?',
    why: 'Both answers derive threads from flows; nothing is stored on the board. The question is whether the drag itself writes a hotspot (one validated repository.save) or hands off to Flows.',
    a: { title: 'Yes: the drag writes a hotspot', sub: 'addScreen when the target is missing, then addHotspot. Popover and toast say “Saved to Checkout”. One Ctrl Z undoes both, guarded by the flow digest.', frame: crop2(aBoard, { x: 420, y: 30, k: 1.08 }),
      pros: ['What people expect from a design board', 'No context switch; the thread appears where they dragged', 'Exact version, validated before it is saved'],
      cons: ['A second store is written from the board', 'Needs the cross-store undo log (build spec 8)', 'Edge starts make a “Whole screen” area to fix later'] },
    b: { title: 'No: the drag opens Flows with the pair preselected', sub: 'The rubber band never becomes a thread on the board. Flows › Outline opens on Checkout with “New link from Confirmation to Rate your order” ready to confirm.', frame: crop2(bBoard, { x: 420, y: 30, k: 1.08 }),
      pros: ['The board writes only the arrangement', 'All flow edits happen in one place', 'No cross-store undo needed'],
      cons: ['Leaves the board for every link', 'Feels broken: drag, then nothing on the board', 'Camera and selection must round-trip back'] },
  });
}

function scrDecisionD1(theme) {
  const k = 0.5, w = 640, h = 400;
  const regs = REG.map(([x, y, rw, rh], i) => `<span class="dreg" data-css="left:${Math.round(x * k)}px;top:${Math.round(y * k)}px;width:${Math.round(rw * k)}px;height:${Math.round(rh * k)}px"><i>${i + 1}</i></span>`).join('');
  const aFrame = `<div class="pstage" data-css="grid-template-rows:40px 1fr 44px"><div class="evbar"><div class="seg sm"><span>Strip</span><span class="on">Before/after</span><span>Swipe</span><span>Matrix</span></div><span class="scale">Showing B · 50%</span></div>
    <div class="pwrap"><span class="stepchip">Showing <b>B</b> <span>· hold <span class="kbd">Space</span> for A · <span class="kbd">B</span> toggles</span></span>${shot2('lk-payment', w, h, regs)}</div>
    <div class="ptrans"><span class="role a">A · v1</span><span class="role b">B · v2</span><span class="grow"></span><span class="muted">Three modes find the change without blending captures.</span></div></div>`;
  // Derived composite: a separate element marked data-hq-derived (never data-hq-content). The mock draws the blend inside it.
  const derived = `<div data-hq-derived="onion" class="ovl" data-css="inset:0"><svg viewBox="0 0 1280 800" preserveAspectRatio="xMidYMin slice" xmlns="http://www.w3.org/2000/svg" data-css="position:absolute;inset:0;width:100%;height:100%">${CAP['lk-payment']().replace(/^<svg[^>]*>|<\/svg>$/g, '')}<g opacity="0.5" transform="translate(0 18)">${CAP['lk-payment']().replace(/^<svg[^>]*>|<\/svg>$/g, '')}</g></svg></div>`;
  const bFrame = `<div class="pstage" data-css="grid-template-rows:40px 1fr 44px"><div class="evbar"><div class="seg sm"><span>Strip</span><span class="on">Before/after</span><span>Swipe</span><span>Matrix</span></div><div class="seg sm"><span>B</span><span class="on">Overlay · derived</span></div><span class="scale">A at 50% over B</span></div>
    <div class="pwrap"><div class="shot2" data-css="width:${w}px;height:${h}px">${derived}<div class="derived2"><span class="dt">Derived overlay — not a capture</span></div></div></div>
    <div class="ptrans"><span class="muted">Opacity</span><span class="slider" data-css="width:120px"></span><span class="mono">50%</span><span class="grow"></span><span class="btn xs dis2">${I('comment')}Annotate · off in overlay</span><span class="btn xs dis2">${I('upload')}Export · off</span></div></div>`;
  return decBoard(theme, {
    id: 'D1', q: 'Onion skin in Compare?',
    why: 'Captures are invariant: no opacity or blend on data-hq-content. An onion skin can only exist as a separate, computed image. The question is whether that image is worth the risk of being mistaken for evidence.',
    a: { title: 'No onion skin in this build', sub: 'Before/after shows one capture at full strength. Hold Space to peek at A, press B to toggle, J and K walk the numbered regions. Swipe clips a wrapper.', frame: aFrame,
      pros: ['Nothing on screen is ever a blend', 'A screenshot of Compare is always a real capture', 'No new rendering path to test'],
      cons: ['Small shifts are harder to see than in a blend', 'People used to onion skin in other tools will ask for it'] },
    b: { title: 'A fenced, derived overlay', sub: 'A separate canvas marked data-hq-derived, never data-hq-content. Dashed warning fence, the label “Derived overlay — not a capture”, and Annotate and Export turned off while it shows.', frame: bFrame,
      pros: ['Shows 1–20 px shifts at a glance', 'Opt-in; the default stays Before/after'],
      cons: ['A blended image can still be screenshotted and shared as evidence', 'New canvas path, cached per pair, per size', 'Needs a size match like Difference does'] },
  });
}

function scrDecisionD7(theme) {
  const flash = c2({ x: P.pay[0], y: P.pay[1], cap: 'lk-payment', title: 'Payment', meta: 'v3 · Static capture', beads: `<span class="bd diff">Checkout uses v2</span>`, sel: true });
  const aOver = `${flash}
    <div class="tst2" data-css="left:330px;top:745px">${I('check', 'ok')}Payment re-pinned to v3 · same place, size and layer<span class="btn xs">Undo</span></div>`;
  const aBoard = sampleBoard({ over: aOver, payV3: true, noZoom: true }).replace('class="c2 " data-css="left:300px;top:104px', 'class="c2 " data-css="display:none;left:300px;top:104px');
  const bCard = c2({ x: P.rate[0], y: P.rate[1], cap: 'lk-payment', title: 'Payment', meta: 'v3 · Static capture', beads: `<span class="bd diff">Checkout uses v2</span>`, sel: true });
  const bOver = `${bCard}<div class="tst2" data-css="left:420px;top:745px">${I('check', 'ok')}Added Payment v3 beside Checkout (no room inside)<span class="btn xs">Undo</span></div>`;
  const bBoard = sampleBoard({ over: bOver, noRate: true, noZoom: true });
  return decBoard(theme, {
    id: 'D7', q: 'Re-pin a card to a newer version?',
    why: 'The canvas never rebinds on its own. Both answers are user-initiated. Threads match placements by exact version, so a card on v3 no longer carries Checkout\'s threads while Checkout pins v2. Both boards show that honestly.',
    a: { title: 'Re-pin as one undoable replace', sub: 'Remove v2 and add v3 at the same frame and layer, as one history entry (replace-ref). The card keeps its place; Checkout still uses v2, so the chip says so and its threads now end at “Payment · not on board” stubs.', frame: crop2(aBoard, { x: 40, y: 30, k: 0.78 }),
      pros: ['Closes the compare loop in one step', 'Same place, size and layer; one Undo', 'The flow is untouched and says so'],
      cons: ['Threads detach until Checkout is re-pinned in Flows', 'Needs a new replace-ref edit and tests'] },
    b: { title: 'Only “Place v3 beside v2”', sub: 'v3 lands in the next free slot; Checkout is full, so it goes in the column right of the artboard. v2 keeps its threads. The board grows by one card per newer version.', frame: crop2(bBoard, { x: 120, y: 30, k: 0.78 }),
      pros: ['No controller change at all', 'Both versions stay visible for comparison'],
      cons: ['Boards fill with stale versions', 'People delete v2 by hand, losing its threads anyway', 'The compare loop ends in two steps'] },
  });
}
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
/* ===== opus-r2: dense-board stress test with the real label placement pass (build spec 15) =====
   48 items, three flows, 31 links. The pass below is the proposed algorithm, run live in the mock:
   candidates in priority order -> fixed slots for captions/beads -> up to three slots per thread label ->
   collision against capture wells, placed labels and floating chrome through a 64px bucket grid -> place, move or hide. */
const DN = { cols: 8, rows: 6, sx: 380, sy: 300, w: 240, h: 150 };
const DCAPS = ['lk-cart', 'lk-payment', 'lk-confirm', 'lk-declined', 'lk-status', 'lk-gift', 'lk-home-v1', 'lk-home-v2', 'lk-review', 'lk-promo', 'fw-home', 'at-market'];
const DTITLES = ['Bag', 'Size', 'Delivery', 'Payment', 'Review', 'Confirm', 'Receipt', 'Status', 'Gift note', 'Wrap', 'Account', 'Sign in', 'Returns', 'Reason', 'Label', 'Drop-off', 'Refund', 'Done', 'Help', 'Chat', 'Search', 'Results', 'Product', 'Reviews'];
const DFLOWS = [
  { name: 'Checkout', links: [[0, 1, 'Continue'], [1, 2, 'Pick size'], [2, 3, 'Add to bag'], [3, 4, 'Deliver here'], [4, 5, 'Pay now'], [5, 6, 'Place order'], [6, 7, 'View receipt'], [3, 11, 'Use a gift card'], [11, 10, 'Apply'], [7, 14, 'Track order']] },
  { name: 'Returns', links: [[16, 17, 'Start a return'], [17, 18, 'Choose items'], [18, 19, 'Pick reason'], [19, 20, 'Print label'], [20, 21, 'Find drop-off'], [21, 22, 'Confirm drop'], [22, 23, 'See refund'], [19, 28, 'Damaged item'], [28, 27, 'Add photos'], [23, 31, 'Done']] },
  { name: 'Gift a tin', links: [[40, 41, 'Gift a tin'], [41, 33, 'Choose tin'], [33, 25, 'Add a note'], [25, 26, 'Preview note'], [26, 18, 'Send as gift'], [18, 10, 'Gift wrap'], [10, 2, 'Back to size'], [2, 3, 'Add to bag'], [26, 35, 'Schedule'], [35, 36, 'Pick a date'], [36, 44, 'Confirm gift']] },
];
const NONFLOW = new Set([12, 13, 14, 28, 29, 30, 36, 37, 38, 39, 44, 45, 46, 47]);
const textW = (t, px = 11) => Math.ceil(t.length * px * 0.56) + 14;
function denseModel(z, ox, oy, vw, vh, sel = 3, selLink = [3, 11]) {
  const cards = []; // screen space
  for (let r = 0; r < DN.rows; r++) for (let c = 0; c < DN.cols; c++) {
    const i = r * DN.cols + c; const x = (60 + c * DN.sx) * z - ox, y = (60 + r * DN.sy) * z - oy;
    cards.push({ i, x, y, w: DN.w * z, h: DN.h * z, cap: DCAPS[(i * 7) % DCAPS.length], title: `${DTITLES[i % DTITLES.length]}${i >= 24 ? ' ' + (Math.floor(i / 24) + 1) : ''}`, flows: [] });
  }
  DFLOWS.forEach((f, fi) => { const steps = []; f.links.forEach(([a, b]) => { [a, b].forEach((n) => { if (!steps.includes(n)) steps.push(n); }); }); steps.forEach((n, si) => cards[n].flows.push([fi, si + 1])); });
  const mode = (c) => (c.w >= 120 && c.h >= 56 ? 'full' : c.w >= 72 && c.h >= 56 ? 'mid' : 'tiny');
  const capH = (c) => (mode(c) === 'full' ? 34 : 0);
  // threads
  const pairCount = {}; DFLOWS.forEach((f) => f.links.forEach(([a, b]) => { const k = `${a}-${b}`; pairCount[k] = (pairCount[k] || 0) + 1; }));
  const pairSeen = {}; const links = [];
  DFLOWS.forEach((f, fi) => f.links.forEach(([a, b, label], li) => {
    const s = cards[a], t = cards[b]; const k = `${a}-${b}`; pairSeen[k] = (pairSeen[k] || 0) + 1;
    const lane = pairCount[k] > 1 ? (pairSeen[k] === 1 ? -2.5 : 2.5) : 0;
    const scx = s.x + s.w / 2, scy = s.y + s.h / 2, tcx = t.x + t.w / 2, tcy = t.y + t.h / 2; let pts;
    if (Math.abs(scy - tcy) < 2) pts = scx < tcx ? [[s.x + s.w, scy + lane], [t.x, tcy + lane]] : [[s.x, scy + lane], [t.x + t.w, tcy + lane]];
    else if (Math.abs(scx - tcx) < 2) pts = scy < tcy ? [[scx + lane, s.y + s.h + capH(s)], [tcx + lane, t.y]] : [[scx + lane, s.y], [tcx + lane, t.y + t.h + capH(t)]];
    else { const right = tcx > scx; const sx0 = right ? s.x + s.w : s.x; const ty0 = tcy > scy ? t.y : t.y + t.h + capH(t); pts = [[sx0, scy + lane], [tcx + lane, scy + lane], [tcx + lane, ty0]]; }
    links.push({ fi, a, b, label, pts, sel: a === selLink[0] && b === selLink[1] && fi === 0 });
  }));
  // obstacles: capture wells, fixed captions and beads, floating chrome
  const obstacles = []; const placed = []; const res = { placed: 0, moved: 0, hidden: 0 };
  cards.forEach((c) => { obstacles.push([c.x, c.y, c.w, c.h + capH(c)]); if (mode(c) !== 'tiny' && c.flows.length) obstacles.push([c.x, c.y - 22, Math.min(c.flows.length, 3) * 21 + 4, 20]); });
  const chrome = [[vw - 272, 12, 260, 232], [vw - 248, vh - 48, 236, 36], [12, vh - 40, 360, 30]];
  chrome.forEach((r) => obstacles.push(r));
  // 64px bucket grid
  const B = 64; const grid = new Map(); const keyOf = (bx, by) => `${bx},${by}`;
  const addRect = (r) => { for (let bx = Math.floor(r[0] / B); bx <= Math.floor((r[0] + r[2]) / B); bx++) for (let by = Math.floor(r[1] / B); by <= Math.floor((r[1] + r[3]) / B); by++) { const k = keyOf(bx, by); if (!grid.has(k)) grid.set(k, []); grid.get(k).push(r); } };
  obstacles.forEach(addRect);
  const hits = (r) => { for (let bx = Math.floor(r[0] / B); bx <= Math.floor((r[0] + r[2]) / B); bx++) for (let by = Math.floor(r[1] / B); by <= Math.floor((r[1] + r[3]) / B); by++) { const arr = grid.get(keyOf(bx, by)); if (arr && arr.some((o) => r[0] < o[0] + o[2] && r[0] + r[2] > o[0] && r[1] < o[1] + o[3] && r[1] + r[3] > o[1])) return true; } return false; };
  const t0 = performance.now();
  const order = [...links].sort((p, q) => (q.sel ? 1 : 0) - (p.sel ? 1 : 0));
  order.forEach((l) => {
    const xs = l.pts.map((p) => p[0]), ys = l.pts.map((p) => p[1]);
    if (Math.max(...xs) < 0 || Math.min(...xs) > vw || Math.max(...ys) < 0 || Math.min(...ys) > vh) { l.cull = true; res.culled = (res.culled || 0) + 1; return; }
    if (DN.w * z < 72 && !l.sel) { l.cull = true; res.supp = (res.supp || 0) + 1; return; }
    const segs = []; for (let i = 1; i < l.pts.length; i++) { const [x0, y0] = l.pts[i - 1], [x1, y1] = l.pts[i]; segs.push({ x0, y0, x1, y1, len: Math.hypot(x1 - x0, y1 - y0) }); }
    segs.sort((p, q) => q.len - p.len);
    const slots = [[segs[0], 0.5]]; if (segs[1]) slots.push([segs[1], 0.5]); slots.push([segs[0], 0.78]); slots.push([segs[0], 0.5, 24]);
    const w = textW(l.label), h = 18; let done = false;
    for (let si = 0; si < slots.length && !done; si++) {
      const [sg, f, off = 0] = slots[si]; const horiz = Math.abs(sg.y1 - sg.y0) < 1; const mx = sg.x0 + (sg.x1 - sg.x0) * f + (horiz ? 0 : off + (off ? w / 2 - 6 : 0)), my = sg.y0 + (sg.y1 - sg.y0) * f - (horiz ? off : 0);
      const r = [mx - w / 2, my - h / 2, w, h];
      if (r[0] < 0 || r[1] < 0 || r[0] + w > vw || r[1] + h > vh) continue;
      if (l.sel || !hits(r)) { addRect(r); l.place = { x: mx, y: my, slot: si }; done = true; }
    }
    if (!done) { const [sg] = slots[0]; l.hide = { x: (sg.x0 + sg.x1) / 2, y: (sg.y0 + sg.y1) / 2 }; res.hidden++; } else if (l.place.slot > 0) res.moved++; else res.placed++;
  });
  res.ms = (performance.now() - t0).toFixed(2);
  return { cards, links, res, mode, capH, sel };
}
function denseBoard(z, { ox = 0, oy = 0, vw = 1376, vh = 772 } = {}) {
  const m = denseModel(z, ox, oy, vw, vh);
  const cardsHtml = m.cards.filter((c) => c.x + c.w > -40 && c.y + c.h > -60 && c.x < vw + 40 && c.y < vh + 40).map((c) => {
    const md = m.mode(c); const isSel = c.i === m.sel;
    const fb = c.flows.slice(0, 3); const more = c.flows.length > 3 ? `<span class="bd more">+${c.flows.length - 3}</span>` : '';
    let lr = '';
    if (md === 'tiny') lr = fb.length ? `<div class="lr" data-css="gap:3px;margin-bottom:3px">${fb.map(() => '<span class="dotf"></span>').join('')}</div>` : '';
    else if (fb.length) lr = `<div class="lr">${fb.map(([, s]) => bd(s)).join('')}${more}</div>`;
    const ref = NONFLOW.has(c.i) && !c.flows.length;
    return `<div class="c2 ${md === 'full' ? '' : md}" data-css="left:${c.x.toFixed(1)}px;top:${c.y.toFixed(1)}px;width:${c.w.toFixed(1)}px" title="${c.title}">${lr}<div class="w2" data-hq-content="captured" data-css="height:${c.h.toFixed(1)}px">${CAP[c.cap]()}</div>
      ${md === 'full' ? `<div class="cb"><b>${c.title}</b><span>${ref ? 'Reference' : 'v2 · Static capture'}</span></div>` : ''}${isSel ? RING(false) : ''}</div>`;
  }).join('');
  const thr = m.links.map((l) => th(l.pts, `${l.sel ? 'sel' : ''}`)).join('');
  const labels = m.links.filter((l) => !l.cull).map((l) => {
    if (l.place) return tl(l.place.x.toFixed(1), l.place.y.toFixed(1), l.label, `${l.sel ? 'sel' : ''} ${l.place.slot > 0 ? 'moved' : ''}`);
    return `<span class="hidmark" data-css="left:${l.hide.x.toFixed(1)}px;top:${l.hide.y.toFixed(1)}px" title="hidden: ${l.label}"></span>`;
  }).join('');
  const r = m.res; const total = m.links.length;
  const legend = `<div class="dlegend"><b>Label pass at ${Math.round(z * 100)}% · after camera settle</b>
    <div class="row2"><span class="k"></span>Placed in first slot<span class="num">${r.placed}</span></div>
    <div class="row2"><span class="k mv"></span>Moved to slot 2, 3 or 4<span class="num">${r.moved}</span></div>
    <div class="row2"><span class="k hd"></span><span>Hidden (red tick); shows on thread hover or selection</span><span class="num">${r.hidden}</span></div>
    <div class="row2"><span class="k dt"></span>${z < 0.3 ? 'Cards under 72 × 56: no text, one dot per flow' : z < 0.5 ? 'Cards 72–119 px: beads only, no caption' : 'Cards ≥ 120 px: caption and beads'}</div>
    ${r.supp ? `<div class="row2"><span class="k dt"></span>Thread labels held back by the 72 × 56 rule (shown on hover or selection)<span class="num">${r.supp}</span></div>` : ''}
    <span class="tmr">${total - (r.culled || 0)} of ${total} thread labels in view (${r.culled || 0} culled) · ${r.ms} ms, budget 4 ms</span>
    <span class="tmr">Selected item and selected thread always place.</span></div>`;
  return `<div class="b2 ${z < 0.3 ? 'dense' : ''}"><div class="lay">${thrSvg(thr)}${cardsHtml}${labels}</div>${legend}${zoom2(`${Math.round(z * 100)}%`)}<div class="live"><span class="tag">pass</span>Runs 120 ms after the camera settles; during pan and zoom, thread labels hide.</div></div>`;
}
function denseHead() {
  const chip = (n, p, w) => `<span class="fchip">${I('flow')}${n}<span>${p}</span>${w ? `<span class="warnc">${I('alert')}${w}</span>` : ''}${I('chevd', 'sm')}</span>`;
  return `<span class="samp">${I('info')}Sample · session only</span><span class="vsep"></span><div class="tgroup">${['select', 'hand', 'artboard', 'link'].map((t) => `<span class="ibtn ${t === 'select' ? 'on' : ''}">${I(t)}</span>`).join('')}</div><span class="btn sm">${I('plus')}Add${I('chevd', 'sm')}</span><span class="vsep"></span>
    ${chip('Checkout', '11 of 11')}${chip('Returns', '11 of 11')}<span class="fchip">+1${I('chevd', 'sm')}</span><span class="grow"></span><span class="status ok"><span class="dot"></span>Saved</span><span class="vsep"></span><span class="ibtn">${I('undo')}</span><span class="ibtn dis">${I('redo')}</span><span class="btn sm">${I('play')}Play${I('chevd', 'sm')}</span><span class="ibtn">${I('keyboard')}</span>`;
}
const denseScreen = (theme, z, o) => shell2({ theme, crumb: ['Design', 'Review', 'Canvas'], head: denseHead(), work: denseBoard(z, o) });
function scrDense25(theme) { return denseScreen(theme, 0.25, { ox: -40, oy: -40 }); }
function scrDense42(theme) { return denseScreen(theme, 0.42, { ox: -10, oy: -14 }); }
function scrDense100(theme) { return denseScreen(theme, 1, { ox: 300, oy: 20 }); }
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
/* ===== opus-r2: forced-colours sheet, narrow board, states, motion spec ===== */
function fcell(title, inner, cls = '') { return `<div class="fcell ${cls}"><span class="ft">${title}</span>${inner}</div>`; }
function scrForced(theme) {
  const mini = (o) => c2({ w: 96, h: 60, ...o });
  const states = [
    mini({ x: 16, y: 44, cap: 'lk-cart', title: 'Rest', meta: 'v3' }),
    mini({ x: 124, y: 44, cap: 'lk-payment', title: 'Selected', meta: 'v2', sel: true }),
    mini({ x: 232, y: 44, cap: 'lk-confirm', title: 'Focus', meta: 'v1', focus: true }),
    mini({ x: 16, y: 172, cap: 'lk-gift', title: 'Locked', meta: 'v2', lock: true, cls: 'locked' }),
    mini({ x: 124, y: 172, title: 'Hidden', meta: 'v1', cls: 'hidden-i' }),
    mini({ x: 232, y: 172, title: 'Missing', meta: 'v4', cls: 'missing', missing: 'Version v4 is not in Project views' }),
  ].join('');
  const states2 = [
    mini({ x: 16, y: 44, cap: 'lk-status', title: 'Link target', meta: 'v1', cls: 'halo' }),
    mini({ x: 124, y: 44, title: 'Out of focus', meta: 'v1', cls: 'out' }),
    mini({ x: 232, y: 44, title: 'Loading', meta: 'fetching', cls: 'loading' }),
    mini({ x: 16, y: 172, cap: 'lk-declined', title: 'In multi', meta: 'v1', sel: 'thin' }),
    mini({ x: 124, y: 172, cap: 'lk-review', title: 'Version differs', meta: 'v3', beads: '<span class="bd diff">Checkout uses v2</span>' }),
    mini({ x: 232, y: 172, cap: 'lk-promo', title: 'Dragging', meta: 'v1', cls: 'dragging' }),
  ].join('');
  const thr = thrSvg(th([[20, 60], [150, 60]]) + th([[20, 100], [150, 100]], 'sel') + th([[20, 140], [150, 140]], 'foc') + th([[200, 60], [240, 60]], 'back', false) + th([[200, 110], [240, 110]], 'exit', false) + th([[200, 160], [240, 160]], 'broken', false)
    + th([[20, 196], [150, 196]]) + th([[20, 202], [150, 202]], 'dim'))
    + tl(85, 46, 'Link') + tl(85, 86, 'Selected', 'sel') + tl(85, 126, 'Focused flow', 'foc') + tl(246, 60, 'Back', 'right', 'back') + tl(246, 110, 'Leaves the flow', 'right') + tl(246, 160, 'No screen', 'right broken', 'alert') + tl(85, 222, 'Two lanes · other flow at 28%');
  const beadsCell = `<div data-css="position:absolute;left:16px;top:44px;display:flex;flex-direction:column;gap:12px">
    <div class="row">${bd(2)}${bd(3)} <span class="muted">neutral beads (D6 default)</span></div><div class="row">${bd(2, 'f')}${bd(3)} <span class="muted">focused flow</span></div>
    <div class="row">${bd('<i>6</i> Checkout', 't')}${bd('<i>5</i> Gift a tin', 't')}</div><div class="row">${bd(1)}${bd(2)}${bd(3)}${bd('+2', 'more')}</div>
    <div class="row"><span class="dotf"></span><span class="dotf"></span> <span class="muted">under 72 × 56: dots only</span></div><div class="row"><span class="start2" data-css="position:static">${I('play')}Start</span><span class="fchip on">${I('flow')}Checkout<span>5 of 5</span></span></div></div>`;
  const selCell = `<div class="marq" data-css="left:16px;top:44px;width:150px;height:90px"></div><span class="muted" data-css="position:absolute;left:16px;top:140px;font-size:11px">Marquee: line only, no fill</span>
    <div class="ubox" data-css="left:190px;top:56px;width:130px;height:120px"><span class="h nw"></span><span class="h ne"></span><span class="h se"></span><span class="h sw"></span></div>
    <div class="ctb" data-css="left:120px;top:190px"><span class="cnt">3</span><span class="tbtn">${I('alignt')}Align</span><span class="tbtn">${I('lock')}</span></div>`;
  const guideCell = `<div class="g2 y" data-css="left:16px;top:80px;width:300px"></div><div class="g2 x" data-css="left:160px;top:40px;height:150px"></div><div class="gap2" data-css="left:90px;top:120px">24</div><div class="gap2" data-css="left:230px;top:120px">24</div>
    <div class="readout" data-css="left:20px;top:170px">x 840 y 1010 · <b>top = Note</b> · <b>gap 24</b></div>`;
  const k = 0.25;
  const regs = REG.map(([x, y, rw, rh], i) => `<span class="dreg" data-css="left:${Math.round(x * k)}px;top:${Math.round(y * k)}px;width:${Math.round(rw * k)}px;height:${Math.round(rh * k)}px"><i>${i + 1}</i></span>`).join('');
  const diffCell = `<div data-css="position:absolute;left:16px;top:40px">${shot2('lk-payment', 320, 200, regs)}</div><div data-css="position:absolute;left:16px;top:246px;display:flex;gap:6px"><span class="role a">A · Baseline</span><span class="role b">B · Candidate</span></div>`;
  const connCell = `${c2({ x: 20, y: 60, w: 110, h: 69, cap: 'lk-confirm', title: 'Source', meta: 'v1', cls: 'hov' })}${c2({ x: 210, y: 60, w: 110, h: 69, cap: 'lk-review', title: 'Target', meta: 'v1', cls: 'halo' })}
    <span class="anc fill" data-css="left:130px;top:94px"></span><span class="anc" data-css="left:75px;top:60px"></span><span class="anc fill" data-css="left:210px;top:94px"></span>
    <span class="hs" data-css="left:44px;top:100px;width:40px;height:10px"><i>A</i></span><svg class="thr" xmlns="http://www.w3.org/2000/svg"><path class="rubber" d="M130 94 L210 94"/></svg>`;
  const chromeCell = `<div data-css="position:absolute;left:16px;top:44px;display:flex;flex-direction:column;gap:10px;align-items:flex-start">
    <div class="seg sm"><span>Player</span><span class="on">Outline</span><span>Board</span></div><div class="segc"><span>Instant</span><span class="on">Push</span><span>Fade</span></div>
    <span class="btn sm dis2">${I('live')}Show in live preview</span><div class="row"><span class="chip warn sq">${I('alert')}1</span><span class="samp">${I('info')}Sample · session only</span></div>
    <div class="spec" data-css="grid-template-columns:90px 90px"><div class="sc no" data-css="height:44px"><span>No busy state</span></div><div class="sc sel" data-css="height:44px"><span class="cmpb primary">Add</span></div></div></div>`;
  return `<div class="fsheet"><div class="fh"><h2>Forced colours</h2><p>Rendered with Chromium's forced-colours emulation (DevTools protocol: Emulation.setEmulatedMedia, forced-colors: active), not hand-picked colours. Captures and producer renders keep their pixels through forced-color-adjust: none.</p></div>
    ${fcell('Node states', states)}${fcell('More node states', states2)}${fcell('Threads and stubs', thr)}${fcell('Beads, start, flow chip', beadsCell)}
    ${fcell('Marquee, union box, count', selCell)}${fcell('Guides, gap badges, readout', guideCell)}${fcell('Difference regions over a capture', diffCell)}${fcell('Connect: anchors, hotspot, halo', connCell)}
    ${fcell('Selected segments, disabled reason, hatched cell', chromeCell, 'wide')}${fcell('Legend', `<div class="legend2" data-css="position:absolute;left:16px;top:44px;right:16px;flex-direction:column;align-items:flex-start;gap:8px"><span><i class="sw"></i>Link</span><span><i class="sw back"></i>Back · dotted</span><span><i class="sw exit"></i>Leaves the flow · dashed</span><span><i class="sw broken"></i>No screen · dashed, Mark</span><span>Selection, focus, halo: Highlight</span><span>Guides and gap badges: Mark / MarkText</span></div>`, 'wide')}</div>`;
}

function boardHeadNarrow() {
  return `<span class="ibtn" title="Undo  Ctrl Z">${I('undo')}</span><span class="ibtn dis" title="Redo">${I('redo')}</span><span class="vsep"></span>
    <span class="btn sm" title="Tools">${I('select')}${I('chevd', 'sm')}</span><span class="btn sm">${I('plus')}Add</span><span class="ibtn" title="Play  P">${I('play')}</span>
    <span class="ibtn" title="Sample · session only">${I('info')}</span><span class="btn sm">${I('flow')}Flows 2${I('chevd', 'sm')}</span><span class="grow"></span><span class="ibtn" title="Saved">${I('check')}</span><span class="ibtn" title="More: Shortcuts ?, Minimap Shift M">${I('more')}</span>`;
}
function scrBoardNarrow(theme) {
  const over = `<div class="ctb" data-css="left:${cx('conf') - 150}px;top:${P.conf[1] - 66}px"><span class="tbtn" title="Play from here">${I('play')}</span><span class="tbtn" title="Compare">${I('compare')}</span><span class="tbtn" title="Lock">${I('lock')}</span><span class="tbtn" title="Request review">${I('flag')}</span><span class="tbtn" title="More">${I('more')}</span></div>`;
  const b = sampleBoard({ st: { confSel: true }, over, noZoom: true });
  const zoomN = `<div class="float zoomc"><span class="ibtn">${I('zoomout')}</span><span class="zval">62%${I('chevd')}</span><span class="ibtn">${I('zoomin')}</span></div>`;
  return shell2({ theme, crumb: ['Design', 'Canvas'], head: boardHeadNarrow(), work: b.replace('<div class="lay">', '<div class="lay" data-css="transform:translate(-120px,-20px)">').replace(/<\/div>$/, `${zoomN}<div class="tst2" data-css="left:12px;bottom:12px">${I('sider')}Inspector<span class="kbd">Ctrl Shift \\</span></div></div>`) });
}

function scrStates2(theme) {
  const tile = (t, body) => `<div class="tile" data-css="display:flex;flex-direction:column;min-height:0"><div class="tt">${t}</div><div data-css="position:relative;flex:1;padding:14px;display:flex;flex-direction:column;gap:8px;font-size:12.5px;line-height:18px">${body}</div></div>`;
  const emptyBoard = `<div data-css="position:relative;height:120px;border-radius:10px;background:var(--hqd-board)">${thrSvg(th([[86, 60], [146, 60]]) + th([[226, 60], [286, 60]]))}
    ${[1, 2, 3].map((n, i) => `<div data-css="position:absolute;left:${16 + i * 140}px;top:30px;width:70px;height:60px;border:1px dashed var(--hq-border-strong);border-radius:6px;display:grid;place-items:center">${bd(n)}</div>`).join('')}</div>
    <b>Nothing on this board yet.</b><span class="muted">Add versions, references or components. Screens that belong to a flow connect themselves.</span>
    <div class="row"><span class="btn sm primary">${I('plus')}Add…</span><span class="btn sm dis2">${I('upload')}Import</span></div><div class="why">${I('info')}Import is unavailable in this build: file selection needs the desktop shell.</div>`;
  const loading = `<div data-css="position:relative;height:150px;border-radius:10px;background:var(--hqd-board)">${[0, 1, 2].map((i) => `<div class="c2 loading" data-css="left:${16 + i * 140}px;top:24px;width:96px"><div class="w2" data-css="height:60px"></div><div class="cb"><b>Fetching…</b><span>v${i + 1}</span></div></div>`).join('')}</div>
    <span class="chip info sq">Arrangement ready · fetching 9 of 14 captures</span><span class="muted">Pan, select and move work now. Each capture appears when decoded, with no fade.</span>`;
  const err = `<div class="notice bad">${I('alert')}<div><b>The board could not be saved.</b> Your last 3 edits are kept in this window.</div></div><div class="row"><span class="btn sm">${I('refresh')}Retry</span></div><div class="why">${I('info')}Closing HQ discards them. A missing version keeps its frame, layer and flow step.</div>
    <div class="notice bad">${I('alert')}<div><b>Undo refused.</b> Checkout changed since this link was made. Nothing was undone.</div></div><div class="row"><span class="btn sm">${I('flow')}Open in Flows</span></div>`;
  const flows = `<div class="notice bad">${I('alert')}<div><b>This flow can't start.</b> Its start screen is missing.</div></div><div class="row"><span class="btn sm primary">Choose start</span></div><div class="why">${I('info')}Play needs a start screen. Nothing else was changed.</div>
    <div class="notice warn">${I('alert')}<div>Cart is no longer in this flow. 1 link points at it.</div></div><div class="row"><span class="btn sm">Choose target</span></div>`;
  const cmp = `<div class="row"><div data-css="flex:1;height:70px;border:1px dashed var(--hq-border-strong);border-radius:8px;display:grid;place-items:center"><span class="role a">A</span></div><div data-css="flex:1;height:70px;border:1px dashed var(--hq-border-strong);border-radius:8px;display:grid;place-items:center"><span class="role b">B</span></div></div>
    <b>Pick two versions to compare.</b><div class="row"><span class="btn sm primary">Choose versions</span><span class="btn sm">Last two versions of Payment</span></div>
    <div class="notice warn">${I('alert')}<div><b>A has no stored image.</b> Pick another. HQ never resizes or substitutes a capture.</div></div>`;
  const misc = `<div class="row"><span class="btn sm dis2">${I('record')}Capture in live preview</span></div><div class="why">${I('info')}No live preview is available in the sample workspace.</div>
    <div class="row"><span class="btn sm dis2">${I('upload')}Import references</span></div><div class="why">${I('info')}File selection is unavailable in this build.</div>
    <div class="notice">${I('info')}<div><b>Sample only.</b> Nothing was saved or sent.</div></div><div class="row"><span class="btn sm">Discard sample changes</span><span class="btn sm">Start with an empty board</span></div>`;
  return `<div data-css="position:absolute;inset:0;padding:18px 22px;display:grid;grid-template-columns:repeat(3,1fr);grid-template-rows:auto 1fr 1fr;gap:12px;background:var(--hq-canvas)">
    <div data-css="grid-column:1/-1;display:flex;gap:12px;align-items:baseline"><h2 data-css="margin:0;font:600 18px/24px var(--hq-font-family-sans)">States</h2><span class="muted">Each names the next step and what did or did not change. Unavailable actions stay visible, disabled, with the reason.</span></div>
    ${tile('Board · empty', emptyBoard)}${tile('Board · loading', loading)}${tile('Board · error and refused undo', err)}${tile('Flows · error', flows)}${tile('Compare · empty and error', cmp)}${tile('Unavailable in the sample workspace', misc)}</div>`;
}

const MOTION_ROWS = [
  ['Hover item or control', 'edge colour, control fill', '--hq-duration-fast', 'standard', '—', 'instant'],
  ['Press a control', 'scale 0.97 (chrome only)', '--hq-duration-instant', 'standard', '—', 'none'],
  ['Select', 'ring scale 1.02 → 1', '--hq-duration-fast', '--hq-ease-spring', '—', 'appear'],
  ['Contextual toolbar in / out', 'opacity + translateY 4px + scale 0.96', 'base in / fast out', 'spring / exit', '4px', 'appear'],
  ['Drag lift', 'wrapper translateY(−2px); shadow layer cross-fade', '--hq-duration-fast', 'standard', '2px', 'shadow cut, no lift'],
  ['Drop settle / drag cancel', 'wrapper transform to snapped / origin', '--hq-duration-base', 'spring / standard', '≤ 6px', 'jump'],
  ['New item lands', 'wrapper translateY 8px → 0, no opacity; 28ms stagger, cap 8', '--hq-duration-slow', '--hq-ease-enter', '8px', 'cut; ring flash stays'],
  ['Fit, zoom-to, minimap jump', 'camera transform', '--hq-duration-slower', 'camera ease', 'to target', 'jump'],
  ['Thread draw-on (connect)', 'stroke-dashoffset', '--hq-duration-slow', 'standard', 'path length', 'drawn whole'],
  ['Focus a flow', 'other threads stroke-opacity → 0.28; cards cut to outlines', '--hq-duration-base', 'standard', '—', 'instant'],
  ['Player push / pop', 'stage wrapper translateX ±16px, no opacity', '--hq-duration-slow', 'enter', '16px', 'cut'],
  ['Player fade / instant', 'cut + “Fade · 240 ms” chip for 1.2 s', '—', '—', '—', 'cut'],
  ['Blink (hold Space, B)', 'swap which capture is shown', '0', 'steps', '—', 'same'],
  ['Difference outlines', 'outline layer opacity, 28ms stagger', '--hq-duration-base', 'standard', '—', 'instant'],
  ['Rail pin snap', 'transform to tick', '--hq-duration-base', 'spring', '≤ tick pitch', 'cut'],
  ['Flows / Compare view switch', 'segmented thumb slides; body cuts', '--hq-duration-base', 'standard', 'thumb', 'thumb jumps'],
];
function scrMotion2(theme) {
  return `<div data-css="position:absolute;inset:0;padding:18px 22px;overflow:hidden;background:var(--hq-canvas);display:flex;flex-direction:column;gap:12px">
    <div data-css="display:flex;gap:12px;align-items:baseline"><h2 data-css="margin:0;font:600 18px/24px var(--hq-font-family-sans)">Motion</h2><span class="muted">Existing --hq-duration-* and --hq-ease-* only. Nothing on a capture moves, fades or scales; wrappers translate. Reduced motion collapses every duration to 0.</span></div>
    <table class="mtab"><thead><tr><th>Trigger</th><th>Element and property</th><th>Duration</th><th>Easing</th><th>Distance</th><th>Reduced motion</th></tr></thead><tbody>${MOTION_ROWS.map((r) => `<tr>${r.map((c, i) => `<td class="${i === 2 || i === 3 ? 'mono' : ''}">${c}</td>`).join('')}</tr>`).join('')}</tbody></table>
    <div class="why">${I('alert')}Never: animated box-shadow, filter or backdrop-filter; View Transitions that cross-fade captures; any loop at rest. The player's old capture fade is replaced by translate-only steps (D4 default).</div></div>`;
}
/* References graph: round 1 graph plus the project node with dashed pin edges and the five-label availability legend. */
function scrReferenceGraph2(theme) {
  const extra = `<div class="pnode" data-css="position:absolute;left:440px;top:300px"><span class="kind">${I('folder')}</span><div><b>Autumn launch</b><span>This project · 2 pins</span></div></div>
    <svg class="thr" xmlns="http://www.w3.org/2000/svg" data-css="position:absolute;left:0;top:0;width:100%;height:100%;overflow:visible;z-index:1;pointer-events:none"><path class="pinedge" d="M500 300 C 500 160, 420 60, 386 52"/><path class="pinedge" d="M560 346 C 600 380, 640 380, 652 398"/></svg>
    <div class="avlegend"><b>Capture availability</b><span><i class="av ok">${I('check')}</i>Present</span><span><i class="av">${I('image')}</i>No image</span><span><i class="av warn">${I('alert')}</i>File missing</span><span><i class="av">${I('globe')}</i>Source unavailable</span><span><i class="av bad">${I('xc')}</i>Gone at source</span></div>`;
  return scrReferenceGraph(theme).replace(/(<div class="wbody">)/, `$1${extra}`);
}
/* Drafting Table r2: gallery-only content (concept, live motion lab, token notes) */
const CONCEPT_HTML = `<div class="dt-hero"><div>
  <h2>Drafting Table, round 2</h2>
  <p>The board stays a calm drafting table inside Design chrome: the sidebar folds away on Canvas, one inspector answers for whatever is selected, captions sit in screen space under each capture, and nothing ever tints, fades or blends a capture. Round 2 replaces round 1's board-only connector with <b>flows drawn as derived threads</b>: every line on the board is a link that already exists in a saved flow, and dragging from one screen to another <b>writes a hotspot into that flow</b> (addScreen when needed, then addHotspot), with a popover, a toast and one Undo across both stores. The same flow reads as threads on the board, Outline, Storyboard and a Player whose live preview stays disabled, with its reason, until a matching preview is open. Compare shows one capture at full strength with a version rail, hold-Space peek and numbered regions, and steps along a flow under a pairing rule written on screen. Every unavailable action stays visible, disabled, and says why.</p>
  <ul>
    <li>No board-only links: threads are derived by exact version; nothing new is stored on the board.</li>
    <li>Connect = a validated flow write, with the “which flow?” question, the Whole screen area and Draw area.</li>
    <li>Screen-space captions, the 72 × 56 no-text rule, and a real label placement pass (rendered live at 25%, 42%, 100%).</li>
    <li>CSP-clean: no style attributes, no inline style or script; geometry goes through CSSOM.</li>
    <li>Forced colours rendered with Chromium's emulation, not imagined.</li>
    <li>Three owner decisions drawn both ways: D3, D1, D7.</li>
  </ul></div>
  <div class="tile" data-css="align-self:start"><div class="tt">How to read this page<span class="meta">opus-r2</span></div><div data-css="padding:12px 14px;font-size:12.5px;line-height:19px;color:var(--hq-text-muted)">
    <p data-css="margin:0 0 8px">Wide screens are drawn at 1440 × 900 and narrow ones at 760 × 560, on HQ's real <code>--hq-*</code> tokens plus the D1 names and Design-local <code>--hqd-*</code> roles. <b>Side by side</b> shows light and dark together.</p>
    <p data-css="margin:0 0 8px">All data is fictional (Larkspur Tea Co., Fernwood, Atlas Weekend Market). Captures are drawn shapes inside <code>data-hq-content</code> wells.</p>
    <p data-css="margin:0">The motion lab loops with existing duration and easing tokens; <b>Reduce motion</b> shows end states.</p></div></div></div>`;
function MOTION_LAB_HTML() {
  const w = (cap, x, y, cls = '', ww = 120, hh = 75) => `<div class="lab2-card ${cls}" data-css="left:${x}px;top:${y}px;width:${ww}px"><div class="w2" data-hq-content="captured" data-css="height:${hh}px">${CAP[cap]()}</div><div class="cl">${cap.replace('lk-', '')}</div></div>`;
  const t = (name, meta, body) => `<div class="tile"><div class="tt">${name}<span class="meta">${meta}</span><span class="btn xs replay" data-replay>${I('refresh', 'sm')}Replay</span></div><div class="tb">${body}</div></div>`;
  return `<section class="dt-sec" id="motion-lab"><h3>Motion lab</h3><p>Loops for review only; in the product nothing loops at rest. Wrappers translate; captures never fade, scale or blend.</p><div class="lab">
    ${t('Select, then toolbar', 'fast ring · base spring toolbar', `${w('lk-payment', 150, 70)}<span class="lab2-ring m2-sel" data-css="left:146px;top:66px;width:128px;height:107px"></span><div class="ctb m2-ctb" data-css="left:120px;top:22px"><span class="tbtn">${I('play')}Play from here</span><span class="tbtn">${I('more')}</span></div>`)}
    ${t('Drag: lift, readout, drop settle', 'fast lift · base spring', `${w('fw-home', 40, 60, 'm2-ghost')}${w('fw-home', 40, 60, 'm2-drag')}<div class="g2 y m2-guide" data-css="left:20px;top:60px;width:380px"></div><div class="readout m2-read" data-css="left:200px;top:150px">top = Atlas · gap 24</div>${w('at-market', 300, 60)}`)}
    ${t('Connect writes to the flow', 'band follows input · slow draw-on · base pop', `${w('lk-confirm', 30, 60)}${w('lk-review', 300, 60)}<svg class="thr" xmlns="http://www.w3.org/2000/svg"><g class="sel"><path class="ln m2-draw" d="M150 97 L295 97"/></g></svg><span class="tl sel m2-pop" data-css="left:222px;top:80px">To Rate your order</span><div class="tst2 m2-toast" data-css="left:70px;top:170px">${I('check', 'ok')}Saved to Checkout<span class="btn xs">Undo</span></div>`)}
    ${t('New items land (no fade)', 'slow · enter · 28ms stagger', `${[0, 1, 2].map((i) => w(['lk-cart', 'lk-payment', 'lk-confirm'][i], 30 + i * 130, 70, `m2-land m2-d${i}`)).join('')}`)}
    ${t('Player step: push (translate only)', 'slow · enter · 16px', `<div class="m2-stage">${w('lk-payment', 120, 40, 'm2-push', 200, 125)}</div><span class="chip sq" data-css="position:absolute;left:12px;top:12px">no opacity on the capture wrapper</span>`)}
    ${t('Hold Space to peek', 'instant swap · steps', `<div class="m2-peek"><div class="a"><div class="cw2" data-hq-content="captured">${CAP["lk-declined"]()}</div></div><div class="b"><div class="cw2" data-hq-content="captured">${CAP["lk-payment"]()}</div></div></div><span class="kbd m2-key" data-css="position:absolute;left:12px;top:12px">Space</span>`)}
  </div></section>`;
}
function TOKENS_HTML() {
  const rows = [['--hqd-thread', 'color-mix(text 62%)', 'Thread stroke; ≥ 3:1 on the board in every palette'], ['--hqd-thread-casing', '= board', '6px casing under threads at crossings'], ['--hqd-canvas-guide', 'light-dark(#D3267F, #FF6FB5)', 'The one fixed hue: measure guides and difference regions'], ['--hqd-canvas-guide-fg', 'light-dark(#FFF, #2A0716)', 'Text on gap badges and region numbers'], ['--hqd-ring', '= accent-strong', 'Selection ring, handles, halo'], ['--hqd-hatch', 'color-mix(text 9%)', 'Hatched missing states'], ['--hqd-thread-dim', '0.28', 'Stroke opacity of other flows during focus (chrome only)']];
  return `<section class="dt-sec" id="tokens"><h3>Tokens</h3><p>No new <code>--hq-*</code> tokens. D1 names (<code>--hq-elev-1…4</code>, <code>--hq-float-ring</code>, <code>--hq-border-subtle</code>, <code>--hq-selected-*</code>, <code>--hq-tooltip-*</code>, <code>--hq-*-on-soft</code>, <code>--hq-*-edge</code>, <code>--hq-size-focus-*</code>) are used as the D1 build spec defines them. Design-local roles:</p>
    <table class="mtab"><thead><tr><th>Token</th><th>Value</th><th>Use</th></tr></thead><tbody>${rows.map((r) => `<tr><td class="mono">${r[0]}</td><td class="mono">${r[1]}</td><td>${r[2]}</td></tr>`).join('')}</tbody></table></section>`;
}
function wireLab() {
  document.querySelectorAll('[data-replay]').forEach((b) => b.addEventListener('click', () => {
    const tb = b.closest('.tile').querySelector('.tb'); const clone = tb.cloneNode(true); tb.replaceWith(clone);
  }));
}
/* Drafting Table r2: screen registry, CSSOM hydration, solo render mode and gallery */
const SCREENS = [];
const reg = (id, title, desc, fn, group, size = 'wide') => { if (typeof fn === 'function') SCREENS.push({ id, title, desc, fn, group, size }); };
/** CSP style-src 'self': markup carries data-css, never a style attribute. Geometry is applied through CSSOM here. */
function hydrate(root) {
  root.querySelectorAll('[data-css]').forEach((n) => { n.style.cssText = n.getAttribute('data-css'); n.removeAttribute('data-css'); });
  requestAnimationFrame(() => root.querySelectorAll('[data-scroll-left]').forEach((n) => { n.scrollLeft = +n.dataset.scrollLeft; }));
  return root;
}
function defineScreens() {
  const g = (n) => (typeof window[n] === 'function' ? window[n] : undefined);
  reg('board', 'Board: one screen selected', 'Board focus inside Design chrome (sidebar collapsed, one inspector). Two flows drawn as derived threads with neutral step beads; Cart → Payment and Payment → Confirmation carry two lanes because both flows use them. Back, exit and broken stubs differ by pattern, icon and word. Payment is selected: ring, handles, contextual toolbar above, and an inspector with re-pin, flows and the review hand-off.', g('scrBoard'), 'Board');
  reg('board-marquee', 'Board: unfilled marquee', 'The marquee is a 1px accent line with no fill, so it never tints a capture. Items are selected on touch; artboards only when fully inside.', g('scrBoardMarquee'), 'Board');
  reg('board-multi', 'Board: union box, count chip and grouped menu', 'Three items: thin member rings, one union box at the exact bounds, a toolbar that starts with the count, and a ten-entry context menu in five groups. Bounds show the union height, not "Mixed".', g('scrBoardMulti'), 'Board');
  reg('board-drag', 'Board: drag readout names its target', 'The dragged card lifts by a shadow and −2px; the dashed origin stays. The readout names the alignment target and the equal gap. Inspector values tint while they change, with no focus ring.', g('scrBoardDrag'), 'Board');
  reg('board-focus', 'Board: focus a flow', 'Checkout focused: its threads and beads take the accent, the other flow\'s threads drop to 28% stroke opacity, and every card outside Checkout becomes a dashed outline with its caption. Captures outside the flow are unmounted, not dimmed.', g('scrBoardFocus'), 'Board');
  reg('connect-drag', 'Connect 1: anchor, rubber band, target halo', 'Connect tool. Confirmation shows its four anchors, its two hotspots as lettered outlines with port dots, and a dashed rubber band to the pointer. Rate your order is a valid target: halo and the nearest anchor filled. The reference shows the not-allowed state.', g('scrConnectDrag'), 'Connect');
  reg('connect-ask', 'Connect 2: "Add this link to which flow?"', 'Confirmation is in two flows, so nothing is written until a flow is chosen. The rubber band waits, dashed.', g('scrConnectAsk'), 'Connect');
  reg('connect-saved', 'Connect 3: saved to the flow, popover and Undo', 'One validated save: addScreen (Rate your order joins Checkout as step 6), then addHotspot. Started from the card edge, so the area is "Whole screen", flagged with Draw area. Toast and live region confirm; one Ctrl Z undoes both writes.', g('scrConnectSaved'), 'Connect');
  reg('retarget', 'Retarget a broken link, with Pick on board', 'The broken stub\'s pill opens "Where should \'Apply promo\' go?": the flow\'s screens, Back, Leave the flow and Pick on board. Pick mode is on: valid screens show a halo; Promo applied is not in the flow yet, so picking it adds it first.', g('scrRetarget'), 'Connect');
  reg('retarget-pick', 'Retarget 2: Pick on board', 'Pick mode: every valid screen shows a halo; the pointer is a target. Promo applied is not in Checkout yet, so picking it adds it as step 6 and then retargets. The toast confirms with Undo.', g('scrRetargetPick'), 'Connect');
  reg('connect-keys', 'Keyboard connect', 'C with Payment selected starts connect mode. Tab and the arrows move a target ring through valid screens, nearest first; Enter confirms into the same question and popover.', g('scrConnectKeys'), 'Connect');
  reg('player', 'Flows › Player', 'Evidence label verbatim, "shown at 62%" chip, step chip outside the capture, hotspots as letters on the capture with destinations in the inspector list. Live preview is disabled with its reason and "Open that preview" until a matching preview is open.', g('scrPlayer2'), 'Flows');
  reg('outline', 'Flows › Outline', 'The keyboard twin of the map: a tree of screens and links, issues inline, the hotspot area in source pixels.', g('scrFlowOutline'), 'Flows');
  reg('compare', 'Compare › Before/after with version rail', 'One stage at full strength. Hold Space to peek at A, press B to toggle; no auto-blink. Version rail with A and B pins and a hollow "image not stored" tick. Step along the flow with the pairing rule written on screen. Numbered regions are outlines over unaltered captures.', g('scrCompare2'), 'Compare');
  reg('compare-swipe', 'Compare › Swipe', 'The divider is a slider (arrows 1%, Shift 10%) that clips a wrapper, never the capture.', g('scrCompareSwipe'), 'Compare');
  reg('compare-matrix', 'Compare › Matrix', 'Missing cells say exactly what is missing. Capture in live preview is disabled with its reason in the sample workspace.', g('scrCompareMatrix'), 'Compare');
  reg('specimen', 'Components › Specimen matrix', 'Variants down, states across, every cell a sandbox render. "No busy state" is hatched. Hover, focus and pressed carry the GATED note. Usage is scoped to boards.', g('scrSpecimen'), 'Components');
  reg('reference-graph', 'References › Graph', 'Hubs, pages and flows, captures; the project node with dashed pin edges, and the five availability labels in the legend.', g('scrReferenceGraph2'), 'References');
  reg('states', 'States: sample, empty, loading, error', 'Every unavailable action is visible, disabled, and says why. Error copy promises only what exists: no outbox, no flow history.', g('scrStates2'), 'States');
  reg('dense-25', 'Dense board at 25%', '44 items, three flows, 31 thread labels. Under 72 × 56 on screen: no text, one dot per flow. Labels are hidden; the pass reports what it did.', g('scrDense25'), 'Dense board');
  reg('dense-42', 'Dense board at 42%', 'Beads without text chips, captions where cards are at least 120 px wide. The collision pass places, moves and hides thread labels; moved labels are outlined, hidden ones listed.', g('scrDense42'), 'Dense board');
  reg('dense-100', 'Dense board at 100%', 'The same arrangement at 100%: captions, beads and labels. Labels that would cover a capture move to their next slot.', g('scrDense100'), 'Dense board');
  reg('forced', 'Forced colours sheet', 'Rendered with Chromium\'s forced-colours emulation (CDP Emulation.setEmulatedMedia forced-colors: active). Captures keep their pixels via forced-color-adjust: none.', g('scrForced'), 'Accessibility');
  reg('motion', 'Motion spec', 'Existing --hq-duration-* and --hq-ease-* tokens only.', g('scrMotion2'), 'Accessibility');
  reg('d3', 'Decision D3: does dragging edit the flow?', 'Default (a) left: the drag writes a hotspot through addHotspot, adding the target screen when needed. (b) right: the drag only opens Flows with the pair preselected.', g('scrDecisionD3'), 'Decisions');
  reg('d1', 'Decision D1: onion skin', 'Default (a) left: no onion skin; Swipe, hold-to-peek and regions do the job. (b) right: a fenced derived overlay on its own canvas, labelled "Derived overlay — not a capture".', g('scrDecisionD1'), 'Decisions');
  reg('d7', 'Decision D7: re-pin to a newer version', 'Default (a) left: re-pin as one undoable replace at the same frame. (b) right: only "Place v3 beside v2".', g('scrDecisionD7'), 'Decisions');
  reg('board-narrow', 'Board at 760 × 560', 'Toolbar priority: Undo/Redo, tool menu, Add, Play, sample icon, "Flows 2 ▾", save icon; the rest in More. Inspector collapsed; zoom cluster −, value, +.', g('scrBoardNarrow'), 'Narrow', 'narrow');
  reg('player-narrow', 'Player at 760 × 560', 'Filmstrip folds behind "Screens"; step chip and transport stay; hotspot list in a Sheet.', g('scrPlayerNarrow'), 'Narrow', 'narrow');
  reg('compare-narrow', 'Compare at 760 × 560', 'The rail becomes A ▾ and B ▾ pickers; step-along stays in the header.', g('scrCompareNarrow'), 'Narrow', 'narrow');
  reg('specimen-narrow', 'Specimen at 760 × 560', 'The matrix scrolls horizontally with a sticky variant column; props open as a Sheet.', g('scrSpecimenNarrow'), 'Narrow', 'narrow');
}

function mount(el, screen, theme, palette) {
  el.className = `screen ${screen.size === 'narrow' ? 'narrow' : ''}`;
  el.dataset.theme = theme; el.dataset.palette = palette; el.setAttribute('data-hq-token-scope', '');
  el.innerHTML = screen.fn(theme);
  hydrate(el);
}
function solo(id, theme, palette) {
  const s = SCREENS.find((x) => x.id === id) || SCREENS[0];
  document.documentElement.dataset.theme = theme; document.documentElement.dataset.palette = palette;
  document.body.style.margin = '0'; document.body.style.overflow = 'hidden';
  document.documentElement.classList.add('render');
  const el = document.createElement('div'); document.body.appendChild(el); mount(el, s, theme, palette);
  document.title = `${s.title} · ${theme}`;
}
function gallery(theme, palette) {
  document.documentElement.dataset.theme = theme === 'both' ? 'light' : theme; document.documentElement.dataset.palette = palette;
  const app = document.getElementById('app');
  const groups = [...new Set(SCREENS.map((s) => s.group))];
  app.innerHTML = `<div class="dt-top"><h1>Drafting Table r2</h1><span class="chip">D3 · board, flows, compare, components, references</span><span class="chip">opus-r2</span><span class="grow"></span>
    <div class="seg" id="dt-theme">${['light', 'dark', 'both'].map((t) => `<span data-t="${t}" class="${t === theme ? 'on' : ''}">${t === 'both' ? 'Side by side' : t[0].toUpperCase() + t.slice(1)}</span>`).join('')}</div>
    <div class="seg" id="dt-pal">${[['graphite', 'Warm Graphite'], ['slate', 'Slate'], ['harbor', 'Harbor'], ['sage', 'Sage']].map(([p, n]) => `<span data-p="${p}" class="${p === palette ? 'on' : ''}">${n}</span>`).join('')}</div>
    <span class="btn sm" id="dt-rm">${I('motion')}Reduce motion</span></div>
  <div class="dt-gallery">${CONCEPT_HTML}
    <div class="dt-index">${SCREENS.map((s) => `<a href="#${s.id}">${s.title.split(':')[0]}</a>`).join('')}</div>
    ${groups.map((gr) => `<section class="dt-sec"><h3>${gr}</h3>${SCREENS.filter((s) => s.group === gr).map((s) => `<div class="dt-shot" id="${s.id}"><div class="cap"><b>${s.title}</b><span>${s.desc}</span><a href="?screen=${s.id}&theme=${theme === 'both' ? 'light' : theme}&palette=${palette}">Open ${s.size === 'narrow' ? '760×560' : '1440×900'}</a></div>
      <div class="dt-pair ${theme === 'both' ? 'two' : ''}">${(theme === 'both' ? ['light', 'dark'] : [theme]).map((t) => `<div class="dt-scale" data-screen="${s.id}" data-t="${t}"><div></div></div>`).join('')}</div></div>`).join('')}</section>`).join('')}
    ${MOTION_LAB_HTML()}${TOKENS_HTML()}</div>`;
  hydrate(app);
  const fit = () => document.querySelectorAll('.dt-scale').forEach((box) => {
    const s = SCREENS.find((x) => x.id === box.dataset.screen); const W = s.size === 'narrow' ? 760 : 1440; const H = s.size === 'narrow' ? 560 : 900;
    const w = Math.min(box.clientWidth, s.size === 'narrow' ? 760 : 99999); const k = w / W; box.style.height = `${H * k}px`;
    const scr = box.firstElementChild; scr.style.transform = `scale(${k})`; scr.style.transformOrigin = '0 0';
  });
  const io = new IntersectionObserver((entries) => entries.forEach((e) => {
    if (!e.isIntersecting) return; const box = e.target; io.unobserve(box);
    const s = SCREENS.find((x) => x.id === box.dataset.screen); mount(box.firstElementChild, s, box.dataset.t, palette); fit();
  }), { rootMargin: '600px' });
  document.querySelectorAll('.dt-scale').forEach((b) => io.observe(b));
  fit(); addEventListener('resize', fit);
  const go = (t, p) => { const u = new URL(location.href); u.searchParams.set('theme', t); u.searchParams.set('palette', p); location.href = u.toString(); };
  document.querySelectorAll('#dt-theme span').forEach((n) => n.addEventListener('click', () => go(n.dataset.t, palette)));
  document.querySelectorAll('#dt-pal span').forEach((n) => n.addEventListener('click', () => go(theme === 'both' ? 'both' : (theme === 'light' ? 'dark' : theme), n.dataset.p)));
  const rm = document.getElementById('dt-rm');
  rm.addEventListener('click', () => { const r = document.documentElement; const on = r.dataset.hqMotion === 'reduce'; if (on) delete r.dataset.hqMotion; else r.dataset.hqMotion = 'reduce'; rm.classList.toggle('primary', !on); });
  if (typeof wireLab === 'function') wireLab();
}
(function boot() {
  defineScreens();
  const theme = PARAMS.get('theme') || 'light';
  const palette = PARAMS.get('palette') || 'graphite';
  if (PARAMS.get('screen')) solo(PARAMS.get('screen'), theme === 'both' ? 'light' : theme, palette);
  else gallery(theme, palette);
})();
