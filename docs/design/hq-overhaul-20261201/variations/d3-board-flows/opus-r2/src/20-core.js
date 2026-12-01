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
