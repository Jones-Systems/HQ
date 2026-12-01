'use strict';
/* Fine Grain r3 gallery (round 3: R1–R16 closed, Plan · Day, narrow sheets a/b). &sheets=a|b picks the narrow-sheet
   answer (default a, recommended); &state=pending shows an unconfirmed save and a conflict at once.
   Fine Grain r2 gallery. ?screen=<id>&theme=light|dark[&palette=slate|sage][&narrow=1]. Without ?screen: the gallery.
   All names and data are fictional. Geometry: 48px hour, 15 minutes = 12px (CALENDAR_HOUR_HEIGHT unchanged). */
const P = new URLSearchParams(location.search);
const THEME = P.get('theme') === 'dark' ? 'dark' : 'light';
const SCREEN = P.get('screen');
const NARROW = P.get('narrow') === '1';
const SHEETS = P.get('sheets') === 'b' ? 'b' : 'a';
const PENDING = P.get('state') === 'pending';
const html = document.documentElement;
html.dataset.theme = THEME;
if (NARROW) html.classList.add('narrow');
if (SCREEN) html.dataset.capture = '';
if (P.get('reduce') === '1') html.dataset.hqMotion = 'reduce';

/* Two of the four dark palettes (packages/hq-ui/src/palettes.ts), mapped as paletteTokens does. Default dark = tokens. */
const PALETTES = {
  slate: { canvas: '#2C3038', nav: '#30353E', surface: '#363C46', raised: '#414854', accent: '#86B6FF', onAccent: '#0D1D36', selected: '#3D4C64', selectedText: '#FFFFFF', text: '#F3F5F8', muted: '#C9D0DA', accentText: '#A6C9FF', sunken: '#282C33', border: '#4E5664', controlBorder: '#8D97A6', focus: '#A6C9FF', warning: '#F2C063', danger: '#FF9E92', dangerFill: '#C43C2C', success: '#7CD9A8' },
  sage: { canvas: '#363C35', nav: '#3B4139', surface: '#41483F', raised: '#4B5348', accent: '#BFDB86', onAccent: '#1F2A0B', selected: '#515E3B', selectedText: '#FAFFF0', text: '#F3F6EE', muted: '#D1D9C8', accentText: '#C8E295', sunken: '#30352F', border: '#5A6356', controlBorder: '#9AA593', focus: '#C8E295', warning: '#F2C46B', danger: '#FFB1A8', dangerFill: '#C43C2C', success: '#A8DDB0' },
};
const alpha = (hex, a) => `rgba(${parseInt(hex.slice(1, 3), 16)}, ${parseInt(hex.slice(3, 5), 16)}, ${parseInt(hex.slice(5, 7), 16)}, ${a})`;
const PAL = PALETTES[P.get('palette')];
if (THEME === 'dark' && PAL) {
  const c = PAL;
  const v = { '--hq-canvas': c.canvas, '--hq-nav': c.nav, '--hq-surface': c.surface, '--hq-surface-raised': c.raised, '--hq-surface-overlay': c.raised, '--hq-surface-sunken': c.sunken, '--hq-surface-selected': c.selected, '--hq-text-selected': c.selectedText, '--hq-border': c.border, '--hq-border-strong': c.border, '--hq-border-control': c.controlBorder, '--hq-text': c.text, '--hq-text-muted': c.muted, '--hq-text-subtle': c.muted, '--hq-accent': c.accent, '--hq-on-accent': c.onAccent, '--hq-accent-text': c.accentText, '--hq-accent-soft': alpha(c.accent, 0.14), '--hq-focus': c.focus, '--hq-warning': c.warning, '--hq-warning-soft': alpha(c.warning, 0.14), '--hq-danger': c.danger, '--hq-danger-soft': alpha(c.danger, 0.14), '--hq-danger-fill': c.dangerFill, '--hq-success': c.success, '--hq-surface-hover': alpha(c.text, 0.07) };
  for (const [k, val] of Object.entries(v)) html.style.setProperty(k, val);
}

/* ---------- Icons (24-unit stroke) ---------- */
const ICONS = {
  chevL: '<path d="M14.5 6l-6 6 6 6"/>', chevR: '<path d="M9.5 6l6 6-6 6"/>', chevD: '<path d="M6 9.5l6 6 6-6"/>',
  undo: '<path d="M9 14L4 9l5-5"/><path d="M4 9h10.5a5.5 5.5 0 010 11H11"/>',
  cal: '<rect x="4" y="5" width="16" height="15" rx="2.5"/><path d="M4 10h16M8.5 3v4M15.5 3v4"/>',
  search: '<circle cx="11" cy="11" r="6"/><path d="M20 20l-4.5-4.5"/>', plus: '<path d="M12 5v14M5 12h14"/>',
  repeat: '<path d="M17 3l3 3-3 3"/><path d="M4 11V9.5A3.5 3.5 0 017.5 6H20"/><path d="M7 21l-3-3 3-3"/><path d="M20 13v1.5a3.5 3.5 0 01-3.5 3.5H4"/>',
  warn: '<path d="M12 4.5l8.5 15h-17z"/><path d="M12 10v4M12 17v.3"/>', check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>', x: '<path d="M6.5 6.5l11 11M17.5 6.5l-11 11"/>',
  clock: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>',
  inbox: '<path d="M4 13l2.5-7h11L20 13v5a1.5 1.5 0 01-1.5 1.5h-13A1.5 1.5 0 014 18z"/><path d="M4 13h4.5l1 2h5l1-2H20"/>',
  sun: '<circle cx="12" cy="12" r="3.5"/><path d="M12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6L7 7M17 17l1.4 1.4M5.6 18.4L7 17M17 7l1.4-1.4"/>',
  moon: '<path d="M19 14.5A7.5 7.5 0 019.5 5a7.5 7.5 0 109.5 9.5z"/>', monitor: '<rect x="3.5" y="5" width="17" height="11" rx="2"/><path d="M9 20h6M12 16v4"/>',
  gear: '<circle cx="12" cy="12" r="3"/><path d="M12 3.5v2.2M12 18.3v2.2M3.5 12h2.2M18.3 12h2.2M6 6l1.6 1.6M16.4 16.4L18 18M6 18l1.6-1.6M16.4 7.6L18 6"/>',
  design: '<path d="M9 4v16M15 4v16M4 9h16M4 15h16"/>', social: '<circle cx="12" cy="12" r="1.8"/><path d="M8.6 8.6a4.8 4.8 0 000 6.8M15.4 8.6a4.8 4.8 0 010 6.8M5.8 5.8a8.8 8.8 0 000 12.4M18.2 5.8a8.8 8.8 0 010 12.4"/>',
  work: '<rect x="4.5" y="4.5" width="4" height="12" rx="1"/><rect x="10" y="4.5" width="4" height="8" rx="1"/><rect x="15.5" y="4.5" width="4" height="15" rx="1"/>',
  wiki: '<path d="M4 5.5h5.5A2.5 2.5 0 0112 8v11a2 2 0 00-2-2H4z"/><path d="M20 5.5h-5.5A2.5 2.5 0 0012 8v11a2 2 0 012-2h6z"/>',
  list: '<path d="M9 6.5h11M9 12h11M9 17.5h11M4.5 6.5h.01M4.5 12h.01M4.5 17.5h.01" />', timeline: '<path d="M4 6.5h9M8 12h12M4 17.5h7"/>',
  glance: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>', review: '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
  archive: '<rect x="4" y="5" width="16" height="4" rx="1"/><path d="M5.5 9v9.5A1.5 1.5 0 007 20h10a1.5 1.5 0 001.5-1.5V9M10 13h4"/>',
  flag: '<path d="M6 21V4"/><path d="M6 4.5h11l-2 4 2 4H6"/>', folder: '<path d="M3.5 7.5A2 2 0 015.5 5.5h4l2 2h7a2 2 0 012 2v7.5a2 2 0 01-2 2h-13a2 2 0 01-2-2z"/>',
  bulb: '<path d="M9.5 18h5M10.5 21h3"/><path d="M12 3.5a5.5 5.5 0 00-3.2 10c.6.5 1 1.1 1 1.9V16h4.4v-.6c0-.8.4-1.4 1-1.9A5.5 5.5 0 0012 3.5z"/>',
  chore: '<path d="M5 19l3.5-.8L18 8.7 15.3 6 5.8 15.5z"/><path d="M13.5 7.8l2.7 2.7"/>', target: '<circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="4"/>',
  more: '<path d="M6 12h.01M12 12h.01M18 12h.01" stroke-width="3"/>', info: '<circle cx="12" cy="12" r="8.5"/><path d="M12 11v5M12 8h.01"/>',
  sidebar: '<rect x="3.5" y="5" width="17" height="14" rx="2"/><path d="M15 5v14"/>', arrowR: '<path d="M5 12h14M13 6l6 6-6 6"/>',
  keyboard: '<rect x="3" y="6.5" width="18" height="11" rx="2"/><path d="M7 10.5h.01M10.5 10.5h.01M14 10.5h.01M17.5 10.5h.01M8 14h8"/>',
  pen: '<path d="M5 19l3.5-.8L18 8.7 15.3 6 5.8 15.5z"/>', home: '<path d="M4 11l8-6.5 8 6.5"/><path d="M6 10v9.5h12V10"/>',
  db: '<ellipse cx="12" cy="6.5" rx="7" ry="2.5"/><path d="M5 6.5v11c0 1.4 3.1 2.5 7 2.5s7-1.1 7-2.5v-11M5 12c0 1.4 3.1 2.5 7 2.5s7-1.1 7-2.5"/>',
  flask: '<path d="M9.5 4h5M10.5 4v5.5L5.5 18a1.5 1.5 0 001.3 2.2h10.4a1.5 1.5 0 001.3-2.2l-5-8.5V4"/>', doc: '<path d="M7 3.5h7l4 4v13H7z"/><path d="M14 3.5v4h4M9.5 12h6M9.5 15.5h6"/>',
  share: '<circle cx="6.5" cy="12" r="2.2"/><circle cx="17.5" cy="6.5" r="2.2"/><circle cx="17.5" cy="17.5" r="2.2"/><path d="M8.5 11l7-3.5M8.5 13l7 3.5"/>',
  sliders: '<path d="M4 8h10M18 8h2M4 16h3M11 16h9"/><circle cx="16" cy="8" r="2"/><circle cx="9" cy="16" r="2"/>', grid: '<rect x="4.5" y="4.5" width="6" height="6" rx="1"/><rect x="13.5" y="4.5" width="6" height="6" rx="1"/><rect x="4.5" y="13.5" width="6" height="6" rx="1"/><rect x="13.5" y="13.5" width="6" height="6" rx="1"/>',
  board: '<rect x="4" y="5" width="16" height="14" rx="2"/><path d="M9.5 5v14M14.5 5v14"/>', week: '<rect x="3.5" y="5" width="17" height="14" rx="2"/><path d="M3.5 9h17M9 9v10M15 9v10"/>',
  zone: '<circle cx="12" cy="12" r="8.5"/><path d="M3.5 12h17M12 3.5c2.5 2.6 2.5 14.4 0 17M12 3.5c-2.5 2.6-2.5 14.4 0 17"/>', grip: '<path d="M9 6h.01M15 6h.01M9 12h.01M15 12h.01M9 18h.01M15 18h.01" stroke-width="3"/>',
};
const I = (n, cls = '') => `<svg class="i ${cls}" viewBox="0 0 24 24" aria-hidden="true">${ICONS[n] || ''}</svg>`;

/* ---------- Time helpers (HQ voice: 12-hour with a.m./p.m.) ---------- */
const mer = (m) => (Math.floor((((m % 1440) + 1440) % 1440) / 60) < 12 ? 'a.m.' : 'p.m.');
function clk(m) { const v = ((m % 1440) + 1440) % 1440; const h = Math.floor(v / 60); return `${h % 12 || 12}:${String(v % 60).padStart(2, '0')}`; }
const clkA = (m) => `${clk(m)} ${mer(m)}`;
const rng = (s, e) => (mer(s) === mer(e) && e < 1440 ? `${clk(s)} – ${clk(e)} ${mer(e)}` : `${clkA(s)} – ${clkA(e)}`);
const hourLabel = (h) => (h === 12 ? 'Noon' : `${h % 12 || 12} ${h < 12 ? 'a.m.' : 'p.m.'}`);
const len = (d) => (d < 60 ? `${d} m` : d % 60 ? `${Math.floor(d / 60)} h ${d % 60} m` : `${d / 60} h`);
const H = (h, m = 0) => h * 60 + m;

/* ---------- Hues: Social channels (modules/social --sx-channel), Work date kinds (--work-dk-*) ---------- */
const SX = { X: 'light-dark(#1f2328, #d9dce1)', LinkedIn: 'light-dark(#2a64c5, #79a6f2)', TikTok: 'light-dark(#b8326f, #f07fb0)', Instagram: 'light-dark(#a8459b, #df8ad4)', Facebook: 'light-dark(#3a55c7, #8ea1f2)', Reddit: 'light-dark(#c4471c, #ff8c5e)', Article: 'light-dark(#8a6512, #dcb85d)', General: 'light-dark(#5d6672, #a3abb6)' };
const DK = { target: 'light-dark(#0E6F8A, #4FC3DC)', deadline: 'light-dark(#8D520F, #E3A84F)', start: 'light-dark(#4A760E, #9BD35A)', event: 'light-dark(#7135D6, #B99BFF)' };
const DKI = { target: 'target', deadline: 'flag', start: 'arrowR', event: 'cal' };
const ST = { Inbox: 'var(--hq-text-muted)', Considering: 'light-dark(#9a6a00,#e8c25a)', Next: 'var(--hq-accent)', Active: 'light-dark(#1f7a4a,#7cd9a8)', 'On hold': 'light-dark(#7135D6,#B99BFF)', Done: 'light-dark(#2f6f3e,#9ad6a0)', Dropped: 'var(--hq-text-subtle)' };

/* ---------- Blocks ---------- */
const MPX = 0.8;
function blk(ev, ctx) {
  const dur = ev.e - ev.s; const top = (ev.s - ctx.start * 60) * MPX; const h = dur * MPX;
  const c0 = ev.cls || '';
  const dens = dur <= 15 ? 'tiny' : dur < 45 ? 'compact' : 'full';
  /* r3 · R4/D3: side-by-side at week width (block under 72px). Titles wrap at word boundaries only; the time line is
     already hidden under 72px, so the title takes the lines the block height allows (at least two). */
  const side = ev.w != null && ev.w < 1 && !ctx.wide;
  /* r3 · R5/D4: the state word replaces the start–end line from 45 minutes up. It wraps at word boundaries and never
     truncates; if it cannot fit with one title line, it leaves the block for the tooltip and the accessible name. */
  const wordLines = ev.word ? (ev.word.length > 12 ? 2 : 1) : 0;
  const showWord = !!ev.word && dur >= 45 && (h - 4 - wordLines * 14) >= 15;
  let lines = dur >= 120 ? 4 : dur >= 90 ? 3 : dur >= 60 ? 2 : 1;
  if (showWord) lines = Math.max(1, Math.min(lines, Math.floor((h - 8 - wordLines * 13) / 15)));
  if (side && dens === 'full') lines = Math.max(2, Math.floor((h - 4) / 13));
  /* While an overlapped outline is drawn, each text run sits on a plate of the block's own fill (pl), so the amber edge
     passes behind the words instead of striking through them. */
  const pl = (x) => (ev.ovl ? `<span class="pl">${x}</span>` : x);
  const time = pl(ev.time || rng(ev.s, ev.e));
  const rawTitle = ev.title;
  ev = ev.ovl ? { ...ev, title: pl(ev.title) } : ev;
  let inner;
  if (/peek/.test(c0)) inner = `<div class="t" style="--lines:2">${ev.title}</div><div class="m time">${rng(ev.s, ev.e)}</div>`; /* r3 · R6/D5 */
  else if (dens === 'tiny') inner = `<div class="t">${ev.title}</div>`;
  else if (dens === 'compact') inner = ctx.wide ? `<div class="row"><div class="t">${ev.title}</div><div class="m time">${ev.time ? time : clkA(ev.s)}</div></div>` : `<div class="t" ${side ? 'style="--lines:2"' : ''}>${ev.title}</div>`;
  else inner = `<div class="t" style="--lines:${ev.lines || lines}">${ev.title}</div>${showWord ? `<div class="m word">${ev.word}</div>` : `<div class="m time">${time}</div>${dur >= 90 && ev.sub ? `<div class="m">${ev.sub}</div>` : ''}`}`;
  /* Under 72px the overlap-warning glyph leaves the title row (kept in the name and tooltip); ? and ! stay at any width. */
  const keepG = ev.g && !(side && /warnsame/.test(c0));
  const g = keepG ? `<span class="g">${ev.g}</span>` : '';
  const hdl = /hover|focus/.test(c0) && !/moving/.test(c0) ? `${dur > 15 ? '<span class="hdl top"></span>' : ''}<span class="hdl bot"></span>` : '';
  const cls = ['blk', dens, c0, keepG ? 'glyph' : '', side ? 'side' : ''].join(' ');
  const pos = ev.l != null ? `--l:${ev.l};--w:${ev.w};` : '';
  /* r3 · R1/D1: each block the carried interval overlaps is outlined in amber on the carried block, above its fill and
     below its letters (the text keeps a halo), so the overlapped block stays visible and no edge crosses a glyph. */
  const ovl = (ev.ovl || []).map((o) => `<span class="ovl" style="--ot:${(Math.max(o.s, ev.s) - ev.s) * MPX - 1}px;--oh:${(Math.min(o.e, ev.e) - Math.max(o.s, ev.s)) * MPX + 2}px" aria-hidden="true"></span>`).join('');
  const body = /moving/.test(c0) ? `${ovl}<div class="clip">${inner}${g}</div>` : `${inner}${g}`;
  return `<div class="${cls}" style="--t:${top}px;--h:${h}px;--hue:${ev.hue || 'var(--hq-accent)'};${pos}" role="button" title="${ev.tip || ''}" aria-label="${ev.aria || `${rawTitle}, ${ev.dayName || ''} ${rng(ev.s, ev.e)}${ev.word ? `, ${ev.word}` : ''}`}">${body}${hdl}${ev.label || ''}</div>`;
}
const mlabel = (main, small = '', cls = '') => `<span class="mlabel ${cls}">${main}${small ? `<small>${small}</small>` : ''}</span>`;

/* ---------- Week grid ---------- */
function weekGrid(o0) {
  const off = o0.offset || 0;
  const sh = (m) => (m ? Object.fromEntries(Object.entries(m).map(([k, v]) => [Number(k) - off, v])) : m);
  const o = off ? { ...o0, days: o0.days.slice(off), events: (o0.events || []).map((e) => ({ ...e, day: e.day - off })), target: o0.target != null ? o0.target - off : o0.target, quarters: o0.quarters ? { ...o0.quarters, day: o0.quarters.day - off } : null, now: o0.now ? { ...o0.now, day: o0.now.day - off } : null, midnight: o0.midnight ? { day: o0.midnight.day - off, labelDay: (o0.midnight.labelDay ?? o0.midnight.day) - off } : null, extra: sh(o0.extra), allday: sh(o0.allday) } : o0;
  const n = o.days.length; const rowsH = (o.end - o.start) * 48 + (o.pad || 0);
  const cv = `--days:${n};${o.colmin ? `--colmin:${o.colmin}px;` : ''}`;
  const ctx = { start: o.start, wide: o.wide };
  const head = `<div class="cols dh" style="${cv}"><div title="${o.zoneFull || ''}">${o.zone || ''}</div>${o.days.map((d) => `<div class="${d.today ? 'today' : ''}">${d.wd} <span class="num">${d.n}</span></div>`).join('')}</div>`;
  const ad = `<div class="cols ad" style="${cv}"><div>All day</div>${o.days.map((d, i) => `<div>${(o.allday && o.allday[i]) || ''}</div>`).join('')}</div>`;
  const hide = new Set(o.hide || []);
  let gut = '';
  for (let h = o.start + 1; h < o.end; h += 1) if (!hide.has(h)) gut += `<span style="top:${(h - o.start) * 48}px">${hourLabel(h)}</span>`;
  for (const p of o.pins || []) gut += `<span class="pin ${p.cls || ''}" style="--t:${(p.m - o.start * 60) * MPX}px">${clk(p.m)}</span>`;
  if (o.pad) gut += `<span class="midlbl" style="top:${(o.end - o.start) * 48}px">Midnight</span>`;
  const cols = o.days.map((d, i) => {
    const evs = (o.events || []).filter((e) => e.day === i).map((e) => blk({ ...e, dayName: `${d.wd} ${d.n}` }, ctx)).join('');
    const q = o.quarters && o.quarters.day === i ? `<div class="quarters" style="--t:${(o.quarters.s - o.start * 60) * MPX}px;--h:${(o.quarters.e - o.quarters.s) * MPX}px"></div>` : '';
    const now = o.now && o.now.day === i ? `<div class="now" style="--t:${(o.now.m - o.start * 60) * MPX}px"></div>` : '';
    /* r3 · R14: the midnight hairline runs across the week; it is red in the target day and labelled beside it. */
    const mid = o.midnight ? `<div class="midnight ${o.midnight.day === i ? 'tgt' : ''}" style="--t:${(1440 - o.start * 60) * MPX}px">${(o.midnight.labelDay ?? o.midnight.day) === i ? '<span>A block has to end by here</span>' : ''}</div>` : '';
    const extra = (o.extra && o.extra[i]) || '';
    const beyond = o.pad ? `<div class="beyond" style="--t:${(o.end - o.start) * 48}px"></div>` : '';
    return `<div class="col ${o.target === i ? 'target' : ''} ${d.past ? 'past' : ''}">${q}${beyond}${evs}${now}${mid}${extra}</div>`;
  }).join('');
  return `<div class="frame ${o.cls || ''}" style="${cv}" role="grid" aria-label="${o.label || 'Week'}">${head}${ad}<div class="rows"><div class="cols" style="${cv}--rows-h:${rowsH}px"><div class="gut">${gut}</div>${cols}</div></div><div class="foot">${o.foot || ''}</div></div>`;
}
const footRest = (zone, extra = '') => `<span>Drag to move</span><span class="sep">·</span><span>drag an edge to resize</span><span class="sep">·</span><span>drag empty time to create</span><span class="sep">·</span><a>All shortcuts <kbd>?</kbd></a>${extra}<span class="zone">Times in ${zone}</span>`;
const footLive = (text, zone, cls = '') => `<span class="live ${cls}">${text}</span><span class="zone">Times in ${zone}</span>`;

/* ---------- Data: Social week (Monday start, fixed in modules/social) and Work week (Planner week_start, default Sunday) ---------- */
const SDAYS = [['Mon', 30, 1], ['Tue', 1, 0, 1], ['Wed', 2], ['Thu', 3], ['Fri', 4], ['Sat', 5], ['Sun', 6]].map(([wd, n, past, today]) => ({ wd, n, past: !!past, today: !!today }));
const WDAYS = [['Sun', 29, 1], ['Mon', 30, 1], ['Tue', 1, 0, 1], ['Wed', 2], ['Thu', 3], ['Fri', 4], ['Sat', 5]].map(([wd, n, past, today]) => ({ wd, n, past: !!past, today: !!today }));
const S_EVENTS = [
  { day: 0, s: H(9), e: H(10), title: 'Winter oolong first look', hue: SX.Instagram, cls: 'past', sub: 'Instagram · Larkspur' },
  { day: 0, s: H(12), e: H(12, 15), title: 'Market stall map', hue: SX.Facebook, cls: 'past' },
  { day: 1, s: H(9), e: H(9, 15), title: 'Opening hours reminder', hue: SX.Facebook },
  { day: 1, s: H(10, 30), e: H(11), title: 'Steeping times thread', hue: SX.X },
  { day: 1, s: H(13), e: H(14, 30), title: 'Advent tea calendar reveal', hue: SX.Instagram, sub: 'Instagram · Larkspur' },
  { day: 2, s: H(9, 30), e: H(10, 15), title: 'Gift guide: teas under €20', hue: SX.Article },
  { day: 2, s: H(15), e: H(15, 30), title: 'Behind the counter', hue: SX.LinkedIn },
  { day: 3, s: H(11), e: H(11, 15), title: 'Saturday market hours', hue: SX.Facebook },
  { day: 4, s: H(10), e: H(11), title: 'Atlas Weekend Market preview', hue: SX.Instagram, l: 0, w: 0.5, g: I('warn'), cls: 'warnsame', aria: 'Atlas Weekend Market preview, Fri 4 Dec 10:00 – 11:00 a.m., overlaps Vendor list 30 m, two Instagram drafts' },
  { day: 4, s: H(10, 30), e: H(11, 30), title: 'Vendor list', hue: SX.Instagram, l: 0.5, w: 0.5, g: I('warn'), cls: 'warnsame' },
  { day: 4, s: H(16), e: H(16, 15), title: 'Last call for orders', hue: SX.X },
  { day: 5, s: H(9), e: H(9, 30), title: 'Market day stories', hue: SX.Instagram },
  { day: 5, s: H(11), e: H(11, 45), title: 'Live from the stall', hue: SX.TikTok },
  { day: 6, s: H(17), e: H(17, 30), title: 'Week in review', hue: SX.General },
];
const W_EVENTS = [
  { day: 0, s: H(14), e: H(14, 15), title: 'Bake a test loaf', hue: DK.event, cls: 'past' },
  { day: 1, s: H(17), e: H(17, 15), title: 'Return the seed-swap tray', hue: DK.deadline, cls: 'past' },
  { day: 2, s: H(10, 30), e: H(11), title: 'Renew the library card', hue: DK.target },
  { day: 3, s: H(9), e: H(9, 30), title: 'Call about the allotment', hue: DK.start },
  { day: 3, s: H(14), e: H(15, 30), title: 'Quilt binding', hue: DK.target, sub: 'Target · 1 h 30 est.', cls: 'estimated' },
  { day: 4, s: H(18), e: H(19, 30), title: 'Sing at the winter fair', hue: DK.event, sub: 'Event · Village hall' },
  { day: 5, s: H(13), e: H(15), title: 'Repaint the garden shed', hue: DK.target, sub: 'Target · Garden' },
  { day: 6, s: H(9), e: H(12), title: 'Walk the coastal path', hue: DK.event, sub: 'Event · Coast' },
];
const SZONE = 'Europe/Berlin'; const WZONE = 'America/New_York';
const sAllday = { 6: `<span class="chip k" style="--c:${SX.General}">Newsletter week</span>` };
const wAllday = { 0: `<span class="chip k" style="--c:${DK.deadline}">${I('flag', 'sm')}<span>Seed-swap tray</span></span>`, 5: `<span class="chip k" style="--c:${DK.start}">${I('arrowR', 'sm')}<span>Market prep</span></span>` };

/* ---------- Shell (today's chrome: title bar, rail, domain status row, secondary nav) ---------- */
function shell(domain, nav, page, opts = {}) {
  const rail = ['design', 'social', 'work', 'wiki'].map((d) => `<a class="${d === domain ? 'on' : ''}">${I(d)}${d[0].toUpperCase()}${d.slice(1)}</a>`).join('');
  const scope = domain === 'social' ? 'Social is scoped by brand' : "Work isn't project-scoped";
  const crumb = opts.crumb || 'Calendar';
  const top = `<div class="top"><span class="logo">HQ</span><span class="proj">Project<b>Local projects</b></span>${I('chevD', 'sm')}${NARROW ? '' : `<span>${scope}</span>`}<span>${domain === 'social' ? 'Social' : 'Work'} ›</span><span class="crumb">${crumb}</span><span class="sp"></span><span class="pill"><span class="dot"></span>Sources ${I('chevD', 'sm')}</span><span class="pill sq">Search HQ${NARROW ? '' : ' <span style="color:var(--hq-text-muted)">Ctrl+K</span>'}</span>${NARROW ? `${I('gear')}` : `<span class="appear"><span>${I('sun', 'sm')}</span><span>${I('moon', 'sm')}</span><span class="on">${I('monitor', 'sm')}</span></span>`}</div>`;
  return `<div class="app">${top}<nav class="rail">${rail}<span class="gear">${I('gear')}</span></nav><div class="domain"><div class="status"><b>${domain === 'social' ? 'Social' : 'Work'}</b><span class="samp">${I('target', 'sm')} Sample data</span><span>not set up</span><u>Set up</u></div><div class="body" style="--nav-w:${NARROW ? 56 : domain === 'social' ? 216 : 184}px">${nav}<main class="page">${page}</main></div></div></div>`;
}
function socialNav(active = 'Calendar', tip = false) {
  const items = [['home', 'Overview'], ['db', 'Sources'], ['flask', 'Workbenches'], ['doc', 'Library', '4'], ['cal', 'Calendar'], ['clock', 'Run history', '5']];
  /* r3 · R9/D8: Brand stays reachable as the first item of the icon nav; its tooltip names the current brand. */
  if (NARROW) return `<nav class="nav icons"><a class="brandi ${tip ? 'hov' : ''}" aria-label="Brand: All brands" title="Brand: All brands">${I('grid')}</a>${tip ? '<span class="tipbub tip-brand">Brand: All brands</span>' : ''}<a title="Manage brands">${I('sliders')}</a><hr>${items.map(([i, l]) => `<a class="${l === active ? 'on' : ''}" title="${l}">${I(i)}</a>`).join('')}<hr><a>${I('share')}</a></nav>`;
  return `<nav class="nav"><h6 class="eb">Brand</h6><div class="brand">${I('grid')} All brands <span style="margin-left:auto">${I('chevD', 'sm')}</span></div><a>${I('sliders')}Manage brands</a><div style="height:8px"></div>${items.map(([i, l, n]) => `<a class="${l === active ? 'on' : ''}">${I(i)}${l}${n ? `<span class="n">${n}</span>` : ''}</a>`).join('')}<h6 class="eb">Later</h6><a>${I('share')}Channels &amp; accounts</a></nav>`;
}
function workNav(active = 'Calendar') {
  const views = [['glance', 'Glance', '', '1'], ['list', 'List', '', '3'], ['cal', 'Calendar', '', '4'], ['timeline', 'Timeline', '', '5'], ['review', 'Review', '10', '6'], ['archive', 'Archive', '', '7']];
  /* r3: Plan · Day sits beside Plan week under Boards (a sibling view in modules/work/views/), no new key. */
  const boards = [['board', 'Status board', '2', '2'], ['cal', 'By date'], ['week', 'Plan week'], ['sun', 'Plan · Day']];
  if (NARROW) return `<nav class="nav icons">${views.map(([i, l]) => `<a class="${l === active ? 'on' : ''}" title="${l}">${I(i)}</a>`).join('')}<hr>${boards.map(([i, l]) => `<a class="${l === active ? 'on' : ''}" title="${l}">${I(i)}</a>`).join('')}<hr><a>${I('sliders')}</a></nav>`;
  const a = ([i, l, n, k]) => `<a class="${l === active ? 'on' : ''}">${I(i)}${l}${n ? `<span class="n">${n}</span>` : ''}${k ? `<kbd>${k}</kbd>` : ''}</a>`;
  return `<nav class="nav"><h6>Views</h6>${views.map(a).join('')}<h6>Boards</h6>${boards.map(a).join('')}<h6>Planner</h6><a>${I('sliders')}Planner settings</a></nav>`;
}

/* ---------- Toolbars ---------- */
const VIEWS = ['Month', 'Week', 'Day', 'Agenda'];
function seg(on = 'Week', opts = {}) {
  const list = opts.views || VIEWS; const widths = { Month: 58, Week: 54, Day: 44, Agenda: 64 };
  let x = 0; let tx = 0; let tw = 0;
  for (const v of list) { const w = widths[v] + (opts.keys ? 22 : 0); if (v === on) { tx = x; tw = w; } x += w; }
  return `<div class="seg" role="radiogroup" aria-label="View" style="--tx:${tx}px;--tw:${tw}px"><span class="thumb"></span>${list.map((v) => `<button role="radio" aria-checked="${v === on}" class="${v === on ? 'on' : ''}" style="width:${widths[v] + (opts.keys ? 22 : 0)}px;justify-content:center">${v}${opts.keys ? ` <kbd>${v[0]}</kbd>` : ''}</button>`).join('')}</div>`;
}
const period = () => `<div class="grp"><button class="btn icon" aria-label="Previous week">${I('chevL')}</button><button class="btn">Today</button><button class="btn icon" aria-label="Next week">${I('chevR')}</button></div>`;
const undoBtn = (label, opts = {}) => (opts.split
  ? `<div class="undo split"><button class="btn ${opts.dis ? 'dis' : ''}" title="${label}">${I('undo')}<span class="lbl">${NARROW ? 'Undo' : `Undo <em>· ${label}</em>`}</span></button><button class="btn ${opts.open ? 'focus' : ''}" aria-label="Undo history" aria-expanded="${!!opts.open}">${I('chevD', 'sm')}</button></div>`
  : `<div class="undo"><button class="btn ${opts.dis ? 'dis' : ''}" title="${label}">${I('undo')}<span class="lbl">${NARROW ? 'Undo' : `Undo <em>· ${label}</em>`}</span></button></div>`);
const viewMenuBtn = (on = 'Week') => `<button class="btn" aria-haspopup="menu">${on} ${I('chevD', 'sm')}</button>`;
const trayToggle = (count, open = true) => (NARROW ? `<button class="btn" aria-pressed="${open}">${I('sidebar')} ${count}</button>` : `<button class="btn icon ${open ? '' : ''}" aria-pressed="${open}" aria-label="Show tray">${I('sidebar')}</button>`);
/* r3 · narrow sheets: with &state=pending the save slot carries an unconfirmed save and a conflict at once. */
const PEND_SAVE = 'Conflict · 1 · 1 unconfirmed';
function socialToolbar(o = {}) {
  const save = `<span class="save ${o.saveCls || (PENDING ? 'bad' : '')}">${o.save || (PENDING ? PEND_SAVE : 'Saved · 10:41')}</span>`;
  if (NARROW) {
    /* r3 · R9/D8: New draft keeps a home as a 32px icon button at the end of row 1, after the save slot. */
    return `<div class="toolbar">${period()}<span class="title">${o.title || '30 Nov – 6 Dec'}</span><span class="sp"></span>${save}<button class="btn icon p nd" aria-label="New draft (N)" title="New draft (N)">${I('plus')}</button>${o.ndTip ? '<span class="tipbub tip-nd">New draft <kbd>N</kbd></span>' : ''}</div>
      <div class="toolbar"><span class="promise">${I('info')}Nothing posts</span>${undoBtn(o.undo || 'Moved “Steeping times thread”', { dis: PENDING })}<span class="sp"></span>${viewMenuBtn(o.view || 'Week')}${trayToggle('No date yet · 3', false)}</div>`;
  }
  return `<div class="toolbar">${period()}<span class="title">${o.title || '30 Nov – 6 Dec 2026'}</span><span class="promise">${I('info')}Planning only · nothing posts</span>${save}${undoBtn(o.undo || 'Moved “Steeping times thread”')}<span class="sp"></span>${seg(o.view || 'Week')}${trayToggle(3)}</div>`;
}
function workToolbar(o = {}) {
  const sv = o.save || (PENDING ? PEND_SAVE : 'Saved · 10:41'); const sc = o.saveCls || (PENDING ? 'bad' : '');
  const save = `<span class="save ${sc}" ${sc ? 'role="button"' : ''}>${sv}</span>`;
  const undo = undoBtn(o.undo || 'Moved “Renew the library card”', { split: true, dis: o.undoDis || PENDING, open: o.undoOpen });
  if (NARROW) {
    return `<div class="toolbar">${period()}<span class="title">${o.title || '29 Nov – 5 Dec'}</span><span class="sp"></span>${save}</div>
      <div class="toolbar"><span class="promise">${I('info')}Nothing starts</span>${undo}<span class="sp"></span>${viewMenuBtn(o.view || 'Week')}${trayToggle('Unscheduled · 2', false)}</div>`;
  }
  return `<div class="toolbar">${period()}<span class="title">${o.title || '29 Nov – 5 Dec 2026'}</span><span class="promise">${I('info')}Planning only · nothing starts</span>${save}${undo}<span class="sp"></span>${seg(o.view || 'Week')}${trayToggle(2)}</div>`;
}
const capbar = () => (NARROW
  ? `<div class="capbar"><div class="field cap" style="flex:1">${I('plus')} Capture to Inbox… <kbd>N</kbd></div><button class="btn icon" aria-label="Search planning">${I('search')}</button><button class="btn">${I('sliders')} Filters</button></div>`
  : `<div class="capbar"><div class="field cap">${I('plus')} Capture to Inbox… <kbd>N</kbd></div><div class="field" style="width:170px">${I('search')} Search planning</div><span class="sel"><span class="lab">Kind</span>Any ${I('chevD', 'sm')}</span><span class="sel"><span class="lab">Horizon</span>Any ${I('chevD', 'sm')}</span><span class="sel"><span class="lab">Area label</span>Any ${I('chevD', 'sm')}</span><span style="flex:1"></span><button class="btn">Example data</button></div>`);
const kinds = () => (NARROW ? '' : `<div class="kinds">${['target:Targets', 'deadline:Deadlines', 'start:Starts', 'event:Events'].map((x) => { const [k, l] = x.split(':'); return `<span class="chip k on" style="--c:${DK[k]}">${I(DKI[k], 'sm')} ${l}</span>`; }).join('')}<span class="sp"></span><span class="cap2">Planner items aren’t project-scoped · showing all planning</span><label>Show done &amp; dropped</label></div>`);

/* ---------- Trays ---------- */
function socialTray(o = {}) {
  if (NARROW) return '';
  const items = [
    { t: 'Notes on a slower posting rhythm', hue: SX.Article, chips: ['ART · Article', 'Larkspur Tea Co.'], cls: o.first || 'hover' },
    { t: 'Steeping guide carousel', hue: SX.Instagram, chips: ['IG · Instagram', 'Larkspur Tea Co.'] },
    { t: 'Q&amp;A: your decaf questions', hue: SX.Reddit, chips: ['RD · Reddit', 'Atlas Weekend Market'] },
  ];
  return `<aside class="tray" aria-label="No date yet"><header><h3>No date yet</h3><span class="ct">3</span><span class="sp"></span><button class="btn icon q sm" aria-label="Collapse">${I('chevR')}</button></header><div class="filter">${I('search', 'sm')} Filter drafts <kbd>/</kbd></div><div class="eb"><span>Drafts</span><span>3</span></div>${items.map((it) => `<div class="ti ${it.cls || ''}" style="--hue:${it.hue}" ${it.cls && it.cls.includes('focus') ? 'id="tray-anchor"' : ''}><div class="t">${it.t}</div><div class="chips">${it.chips.map((c) => `<span class="chip">${c}</span>`).join('')}</div>${it.cls && it.cls.includes('hover') ? `<button class="btn sm sch">${I('cal', 'sm')} Schedule</button>` : ''}</div>`).join('')}<div class="dropzone ${o.dropActive ? 'active' : ''}">Drop here to clear its date</div></aside>`;
}
function workTray(o = {}) {
  if (NARROW) return '';
  return `<aside class="tray" aria-label="Unscheduled"><header><h3>Unscheduled</h3><span class="ct">2</span><span class="sp"></span><button class="btn icon q sm" aria-label="Collapse">${I('chevR')}</button></header><div class="filter">${I('search', 'sm')} Filter <kbd>/</kbd></div><div class="eb"><span>Next</span><span>1</span></div><div class="ti ${o.first || 'hover'}" style="--hue:${DK.target}"><div class="t">Tune up the old bicycle</div><div class="chips"><span class="chip">Next</span><span class="chip">Soon</span></div>${(o.first || 'hover').includes('hover') ? `<button class="btn sm sch">${I('cal', 'sm')} Schedule</button>` : ''}</div><div class="eb"><span>Inbox captures</span><span>1</span></div><div class="ti" style="--hue:var(--hq-text-muted)"><div class="t">Sort the old postcards</div><div class="chips"><span class="chip">Inbox</span></div></div><div class="dropzone">Drop here to clear its date</div></aside>`;
}

/* ---------- Screens ---------- */
const S = {};
const socialHeader = () => (NARROW ? '' : `<div class="ph"><h1>Calendar</h1><span class="sp"></span><span class="sel"><span class="lab">Brand</span>All brands ${I('chevD', 'sm')}</span><button class="btn p">${I('plus')} New draft</button></div>`);

/* 1. Social Week · in-grid move with the overlap cue (decision a default: the block itself moves) */
S['social-week'] = () => {
  const evs = S_EVENTS.map((e) => (e.title === 'Behind the counter' ? { ...e } : e));
  evs.push({ day: 3, s: H(16), e: H(17), title: 'Cold brew myth-busting', hue: SX.Reddit, cls: 'origin', aria: 'Origin of the move' });
  evs.push({ day: 2, s: H(14, 45), e: H(15, 45), title: 'Cold brew myth-busting', hue: SX.Reddit, cls: 'moving overlap', ovl: [{ s: H(15), e: H(15, 30) }], label: mlabel('Wed 2 · 2:45 – 3:45 p.m. · 1 h', 'Overlaps 30 m · allowed', 'warn') });
  const g = weekGrid({
    days: SDAYS, start: NARROW ? 12 : 8, end: NARROW ? 19 : 21, events: evs, target: 2, quarters: { day: 2, s: H(13, 45), e: H(16, 45) }, pins: [{ m: H(14, 45) }, { m: H(15, 45) }], hide: [15, 16],
    now: { day: 1, m: H(10, 41) }, zone: 'CET', zoneFull: SZONE, allday: sAllday, colmin: NARROW ? 104 : 0, cls: NARROW ? 'scrollx' : '',
    foot: footLive(NARROW ? 'Wed 2 Dec, 2:45 p.m. · overlaps “Behind the counter” by 30 m, allowed' : 'Moving “Cold brew myth-busting” · release to plan it Wed 2 Dec, 2:45 p.m. · overlaps “Behind the counter” by 30 m, allowed · Esc cancels', NARROW ? 'CET' : SZONE, 'warn'),
  });
  return shell('social', socialNav('Calendar', NARROW), `${socialHeader()}${socialToolbar()}<div class="cal">${g}${socialTray()}</div>`);
};

/* 2. Work Week · drag-to-create with the one-field composer (Target preselected) */
S['work-week'] = () => {
  const evs = [...W_EVENTS, { day: 3, s: H(10), e: H(10, 30), title: '10:00 – 10:30 a.m.', hue: 'var(--hq-accent)', cls: 'landing', aria: 'New block, not saved' }];
  const g = weekGrid({ days: WDAYS, start: NARROW ? 9 : 8, end: NARROW ? 16 : 21, events: evs, now: { day: 2, m: H(10, 41) }, zone: 'EST', zoneFull: WZONE, allday: wAllday, colmin: NARROW ? 104 : 0,
    foot: footLive('New block Wed 2 Dec, 10:00 – 10:30 a.m. · type a title · Enter saves · Esc removes it', WZONE) });
  const chips = ['target:Target', 'deadline:Deadline', 'start:Start', 'event:Event'].map((x) => { const [k, l] = x.split(':'); return `<span class="chip k ${k === 'target' ? 'on' : ''}" style="--c:${DK[k]}" role="radio" aria-checked="${k === 'target'}">${I(DKI[k], 'sm')} ${l}</span>`; }).join('');
  const comp = `<div class="head">${I('cal', 'sm')}<b>Wed 2 Dec · 10:00 – 10:30 a.m.</b><span style="margin-left:auto">30 m</span></div><div class="field focus ttl val">Order the seed catalogue<span class="caret"></span></div><div class="chips" role="radiogroup" aria-label="Date kind">${chips}</div><div class="cap2">Lands in Inbox · nothing starts</div><div class="acts"><span class="sp"></span><button class="btn q sm">Cancel <kbd>Esc</kbd></button><button class="btn p sm">Save · Enter</button></div>`;
  const pop = NARROW
    ? `<div class="pop as-sheet-b composer enter-rise" role="dialog" aria-label="New block"><span class="grab"></span>${comp}</div>`
    : `<div class="pop composer tail-l enter-scale" role="dialog" aria-label="New block" style="left:562px;top:268px;--ty:46px">${comp}</div>`;
  return shell('work', workNav(), `${capbar()}${workToolbar()}${kinds()}<div class="cal">${g}${workTray()}</div>${pop}`);
};

/* 3. Schedule popover · numbered free slots, overlap note, on-grid landing preview */
/* r3 · narrow sheets. (a) the sheet starts below the toolbar's two rows; (b) the sheet is full height and its head
   carries a one-line status strip bound to the same save state and Undo. */
function statusStrip(domain) {
  const save = PENDING ? `<span class="save bad">${PEND_SAVE}</span>` : '<span class="save">Saved · 10:41</span>';
  const undo = `<div class="undo ${domain === 'work' ? 'split' : ''}"><button class="btn sm ${PENDING ? 'dis' : ''}" title="${PENDING ? 'Check the unconfirmed move first' : 'Undo'}">${I('undo', 'sm')}<span class="lbl">Undo</span></button>${domain === 'work' ? `<button class="btn sm" aria-label="Undo history">${I('chevD', 'sm')}</button>` : ''}</div>`;
  return `<div class="sstrip" role="status" aria-label="Save state">${save}<span class="sp"></span>${undo}</div>`;
}
const sheetCls = () => (SHEETS === 'a' ? 'as-sheet-r below' : 'as-sheet-r full');
S.schedule = () => {
  /* r3 · R3/D2: the preview takes the side-by-side layout beside the block it overlaps. */
  const evs = S_EVENTS.map((e) => (e.title === 'Saturday market hours' ? { ...e, l: 0, w: 0.5 } : e));
  evs.push({ day: 3, s: H(11), e: H(11, 30), title: '11:00', hue: 'var(--hq-warning)', cls: 'landing warn', l: 0.5, w: 0.5, aria: 'Preview: Notes on a slower posting rhythm, Thu 3 Dec 11:00 – 11:30 a.m., overlaps Saturday market hours by 15 m' });
  const g = weekGrid({ offset: NARROW ? 2 : 0, days: SDAYS, start: NARROW ? 9 : 8, end: NARROW ? 16 : 21, events: evs, now: { day: 1, m: H(10, 41) }, zone: 'CET', zoneFull: SZONE, allday: sAllday, colmin: NARROW ? 104 : 0,
    foot: footLive(NARROW ? 'Preview Thu 3 Dec, 11:00 a.m. · Enter saves' : 'Scheduling “Notes on a slower posting rhythm” · preview on Thu 3 Dec · Enter saves · Esc closes', NARROW ? 'CET' : SZONE) });
  const note = `<div class="note">${I('warn')}<span>Overlaps “Saturday market hours” (11:00 – 11:15 a.m.) by 15 m. Overlaps are allowed; both stay planned.</span></div>`;
  const acts = `<div class="acts"><button class="btn q sm">Date only</button><span class="sp"></span><button class="btn sm">Cancel</button><button class="btn p sm">Save time · Enter</button></div>`;
  const free = (n) => `<div><div class="lbl">Next free · this calendar only</div><div class="free">${[['1', 'Thu 3 Dec · 9:00 a.m.'], ['2', 'Thu 3 Dec · 11:30 a.m.'], ['3', 'Fri 4 Dec · 8:00 a.m.']].slice(0, n).map(([k, l]) => `<button><kbd>${k}</kbd>${l}<em>free for 30 m</em></button>`).join('')}</div></div>`;
  const body = `<h4>Schedule “Notes on a slower posting rhythm”</h4><div class="sub">Article · Larkspur Tea Co.</div>
    <div class="r3"><div><div class="lbl">Date</div><div class="field val">${I('cal', 'sm')} Thu 3 Dec 2026</div></div><div><div class="lbl">Start</div><div class="field val focus">11:00 a.m.</div></div></div>
    <div><div class="lbl">Length</div><div class="chips">${['15 m', '30 m', '45 m', '1 h', '1 h 30', '2 h'].map((l) => `<span class="chip ${l === '30 m' ? 'on' : ''}">${l}</span>`).join('')}</div></div>
    ${note}${free(3)}
    <span class="promise">${I('info')}Planning only · nothing posts</span>${acts}`;
  /* Narrow (a): about 330 px of content. Date, Start and Length share one row; Length is a menu; two free slots; the
     promise is already in toolbar row 2, so the sheet does not repeat it. Narrow (b) keeps the same content under the strip. */
  const bodyN = `${SHEETS === 'b' ? statusStrip('social') : ''}<h4>Schedule “Notes on a slower posting rhythm”</h4><div class="sub">Article · Larkspur Tea Co.</div>
    <div class="r3n"><div><div class="lbl">Date</div><div class="field val">${I('cal', 'sm')} Thu 3 Dec</div></div><div><div class="lbl">Start</div><div class="field val focus">11:00 a.m.</div></div><div><div class="lbl">Length</div><div class="field val sel2" role="button" aria-haspopup="listbox">30 m ${I('chevD', 'sm')}</div></div></div>
    ${note}${free(2)}${SHEETS === 'b' ? `<span class="promise">${I('info')}Planning only · nothing posts</span>` : ''}${acts}`;
  const pop = NARROW
    ? `<div class="pop ${sheetCls()} enter-slide" role="dialog" aria-label="Schedule" style="gap:8px">${bodyN}</div>`
    : `<div class="pop tail-r enter-scale" role="dialog" aria-label="Schedule" style="right:292px;top:228px;--ty:30px">${body}</div>`;
  return shell('social', socialNav(), `${socialHeader()}${socialToolbar()}<div class="cal">${g}${socialTray({ first: 'selected focus' })}</div>${pop}`);
};

/* 4. Month · cross-surface drag: free lifted chip + landing slot that says what is kept */
S['month-landing'] = () => {
  const start = [30, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 24, 25, 26, 27, 28, 29, 30, 31, 1, 2, 3];
  const chips = {
    /* r3 · R11/L2: 12-hour locale chips carry a.m./p.m. and drop ":00". */
    0: [['9 a.m.', 'Winter oolong first look', SX.Instagram]], 1: [['9 a.m.', 'Opening hours reminder', SX.Facebook], ['10:30 a.m.', 'Steeping times thread', SX.X], ['1 p.m.', 'Advent tea calendar reveal', SX.Instagram]],
    2: [['9:30 a.m.', 'Gift guide: teas under €20', SX.Article], ['11 a.m.', 'Behind the counter', SX.LinkedIn, 'origin']], 3: [['11 a.m.', 'Saturday market hours', SX.Facebook], ['2 p.m.', 'Cold brew myth-busting', SX.Reddit]],
    4: [['10 a.m.', 'Atlas Weekend Market preview', SX.Instagram], ['10:30 a.m.', 'Vendor list', SX.Instagram]], 5: [['9 a.m.', 'Market day stories', SX.Instagram], ['11 a.m.', 'Live from the stall', SX.TikTok]], 6: [['5 p.m.', 'Week in review', SX.General]],
    8: [['9 a.m.', 'Winter tins restock', SX.Instagram], ['SLOT'], ['2 p.m.', 'Cold brew Q&amp;A', SX.Reddit]], 10: [['Noon', 'Gift wrap how-to', SX.TikTok]], 12: [['9 a.m.', 'Market day stories', SX.Instagram]],
    15: [['10 a.m.', 'Twelve teas of Christmas', SX.Article]], 17: [['4 p.m.', 'Holiday hours', SX.Facebook]], 19: [['9 a.m.', 'Market day stories', SX.Instagram]], 23: [['11 a.m.', 'Christmas Eve hours', SX.Facebook]],
  };
  const wk = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
  let cells = '';
  for (let r = 0; r < 5; r += 1) {
    cells += '<div class="wk">';
    for (let c = 0; c < 7; c += 1) {
      const i = r * 7 + c; const out = i === 0 || i > 31; const today = i === 1; const tgt = i === 8;
      const list = (chips[i] || []).map((ch) => (ch[0] === 'SLOT' ? '<div class="mc slot" aria-label="Landing slot: Tue 8 Dec, keeps 11:00 a.m.">keeps 11:00 a.m.</div>' : `<div class="mc ${ch[3] || ''}" style="--hue:${ch[2]}"><span class="tm">${ch[0]}</span><span class="tt">${ch[1]}</span></div>`)).join('');
      cells += `<div class="cell ${out ? 'out' : ''} ${today ? 'today' : ''} ${tgt ? 'target' : ''}"><span class="d"><span>${start[i]}</span></span>${list}${tgt ? `<div class="mc ghost" style="--hue:${SX.LinkedIn};left:58px;top:86px"><span class="tm">11 a.m.</span><span class="tt">Behind the counter</span></div>` : ''}</div>`;
    }
    cells += '</div>';
  }
  const month = `<div class="frame" style="grid-template-rows:1fr 28px"><div class="month" style="border:0;border-radius:0"><div class="wk h">${wk.map((d) => `<div>${d}</div>`).join('')}</div>${cells}</div><div class="foot">${footLive('Moving “Behind the counter” to Tue 8 Dec · keeps its time, 11:00 a.m. · Esc cancels', SZONE)}</div></div>`;
  return shell('social', socialNav(), `${socialHeader()}${socialToolbar({ view: 'Month', title: 'December 2026' })}<div class="cal">${month}${socialTray()}</div>`);
};

/* 5. Stale version · resolver anchored to the saved block, Keep saved focused, no bar above the grid */
function resolverBody() {
  return `<h4>“Quilt binding” changed while you were moving it</h4>
    <div class="vs"><div class="saved"><b>Saved now</b><span>Wed 2 Dec · 4:00 – 5:30 p.m.<br><span class="s">Time and notes were changed in the Planner</span></span></div><div class="yours"><b>Your move</b><span>Thu 3 Dec · 2:00 – 3:30 p.m.<br><span class="s">Not saved</span></span></div></div>
    <div class="acts"><button class="btn sm focus">Keep saved</button><button class="btn sm">Apply my move</button><span class="sp"></span><button class="btn q sm">Open</button></div>
    <div class="cap2">Apply sends one new save. It never overwrites silently.</div>`;
}
S.stale = () => {
  const evs = W_EVENTS.filter((e) => e.title !== 'Quilt binding');
  evs.push({ day: 3, s: H(16), e: H(17, 30), title: 'Quilt binding', hue: DK.target, cls: 'conflict', g: '!', word: 'Changed elsewhere', aria: 'Quilt binding, Wed 2 Dec 4:00 – 5:30 p.m., changed elsewhere' });
  evs.push({ day: 4, s: H(14), e: H(15, 30), title: 'Your move · 2:00 – 3:30 p.m.', hue: 'var(--hq-text-muted)', cls: 'attempt', time: 'Not saved', aria: 'Your move, not saved' });
  const extra = { 4: `<div class="connector" style="left:10px;top:${(H(15, 30) - H(NARROW ? 13 : 8)) * MPX}px;height:${75 * MPX}px"></div><div class="connector h" style="left:-3px;width:13px;top:${(H(16, 45) - H(NARROW ? 13 : 8)) * MPX}px"></div>` };
  const g = weekGrid({ offset: NARROW ? 3 : 0, days: WDAYS, start: NARROW ? 13 : 8, end: NARROW ? 20 : 21, events: evs, now: { day: 2, m: H(10, 41) }, zone: 'EST', zoneFull: WZONE, allday: wAllday, colmin: NARROW ? 104 : 0, cls: NARROW ? 'fixed104' : '', extra,
    foot: footLive('“Quilt binding” changed while you were moving it · <a>Review</a>', WZONE, 'bad') });
  /* r3 · R2/D7: under 900 px the resolver is a 320 px trailing sheet. In answer (a) its top edge is the bottom of the
     toolbar, so the save state and Undo stay in view; the rows region is scrolled so “Your move” ends 8 px or more
     left of the sheet. In answer (b) it is full height with the status strip at its head. */
  const pop = NARROW
    ? `<div class="pop ${sheetCls()} work enter-slide" role="dialog" aria-label="Resolve conflict" style="width:320px">${SHEETS === 'b' ? statusStrip('work') : ''}${resolverBody()}</div>`
    : `<div class="pop tail-r enter-scale" role="dialog" aria-label="Resolve conflict" style="width:350px;left:${23 + 56 + 3 * 118.4 - 364}px;top:${197 + (H(16) - H(8)) * MPX - 170}px;--ty:176px">${resolverBody()}</div>`;
  return shell('work', workNav(), `${capbar()}${workToolbar(PENDING ? {} : { save: 'Conflict · 1', saveCls: 'bad' })}${kinds()}<div class="cal">${g}${workTray()}</div>${pop}`);
};

/* 6. Unconfirmed + Undo · hatch plus the word, one toast, split Undo over the 40-entry history */
S.unconfirmed = () => {
  const evs = W_EVENTS.filter((e) => e.title !== 'Repaint the garden shed');
  /* r3 · R5/D4: the word alone, never “· locked”; the tooltip says “Unconfirmed · locked until checked”. */
  evs.push({ day: 5, s: H(13, 30), e: H(15, 30), title: 'Repaint the garden shed', hue: DK.target, cls: 'unconfirmed', g: '?', word: 'Unconfirmed', tip: 'Unconfirmed · locked until checked', aria: 'Repaint the garden shed, Fri 4 Dec 1:30 – 3:30 p.m., unconfirmed, locked until checked' });
  const g = weekGrid({ days: WDAYS, start: 8, end: 21, events: evs, now: { day: 2, m: H(10, 41) }, zone: 'EST', zoneFull: WZONE, allday: wAllday, foot: footRest(WZONE) });
  const hist = [
    ['Moved “Repaint the garden shed”', '10:44', 'dis', 'Check the unconfirmed move first'],
    ['Resized “Quilt binding”', '10:38'], ['Moved “Renew the library card”', '10:31'], ['Set a time on “Call about the allotment”', '10:20'], ['Moved “Walk the coastal path”', '10:12'],
  ];
  const menu = `<div class="menu enter-scale" role="menu" style="left:${22 + 112 + 8 + 150 + 8 + 178 + 8 + 132 + 8}px;top:166px;width:360px"><div class="mh">This session · newest first</div>${hist.map(([l, t, d, why]) => `<div class="mi ${d ? 'dis' : ''}" role="menuitem" aria-disabled="${!!d}" style="height:auto;min-height:34px;padding:5px 8px"><span style="flex:1;min-width:0"><span style="display:block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${l}</span>${why ? `<span class="cap2" style="color:var(--hq-warning)">${why}</span>` : ''}</span><span class="cap2">${t}</span>${d ? '' : '<button class="btn sm">Undo</button>'}</div>`).join('')}<hr><div class="cap2" style="padding:4px 8px 6px">Each Undo is one new save · up to 40 kept · planning only, no run started</div></div>`;
  /* r3 · R10/L4: the persistent toast sits over the tray side of the frame, never over the grid. */
  const toast = `<div class="toast tray-side" role="alert" style="right:28px;bottom:20px">${I('warn')}<div><b>Save not confirmed: “Repaint the garden shed”.</b><p>It may or may not have moved to 1:30 p.m. Nothing was resent.</p></div><button class="btn sm">Check</button></div>`;
  return shell('work', workNav(), `${capbar()}${workToolbar({ save: '1 unconfirmed', saveCls: 'warn', undo: 'Moved “Repaint the garden shed”', undoDis: true, undoOpen: true })}${kinds()}<div class="cal">${g}${workTray()}</div>${menu}${toast}`);
};

/* 7. Board · seven statuses at 1440, named gap, rails; narrow = one open column + spring-loaded rail */
const CARDS = {
  Inbox: [['chore', 'Renew the library card', [['Today · 10:30 AM', DK.target]]], ['chore', 'Sort the old postcards', []]],
  Considering: [['folder', 'Draft the spring market stall list', [['Exploring'], ['Later'], ['Q2 2027', DK.target]]], ['folder', 'Sketch next year’s vegetable beds', [['Later'], ['Target passed · Nov 21']]], ['bulb', 'Plan a stargazing night', [['Exploring'], ['Dec 21', DK.deadline]]]],
  Next: [['flag', 'Learn three bread recipes', [['Want'], ['Soon'], ['Wk of Dec 14', DK.target]]], ['flag', 'Sing at the winter fair', [['Want'], ['Now'], ['Dec 3', DK.event]]], ['flag', 'Walk the coastal path', [['Want'], ['Now'], ['Sat 5 Dec', DK.event]]], ['chore', 'Return the seed-swap tray', [['Need'], ['Overdue', DK.deadline]]]],
  Active: [['chore', 'Quilt binding', [['Now'], ['Wed 2 Dec', DK.target]]], ['chore', 'Repaint the garden shed', [['Soon'], ['Fri 4 Dec', DK.target]]]],
};
const COUNTS = { Inbox: 2, Considering: 3, Next: 4, Active: 2, 'On hold': 1, Done: 6, Dropped: 1 };
const card = ([ic, t, chips], cls = '', pos = '') => `<div class="card ${cls}" style="--hue:${chips.find((c) => c[1]) ? chips.find((c) => c[1])[1] : 'var(--hq-border-strong)'};${pos}"><div class="t">${I(ic)}<span>${t}</span></div>${chips.length ? `<div class="chips">${chips.map(([l, c]) => `<span class="chip ${c ? 'k' : ''}" ${c ? `style="--c:${c}"` : ''}>${l}</span>`).join('')}</div>` : ''}</div>`;
const sdot = (s) => `<span class="sdot ${s === 'Active' || s === 'Done' ? 'f' : s === 'Considering' ? 'half' : ''}" style="--sc:${ST[s]}"></span>`;
function boardCol(s, inner, cls = '') { return `<section class="bcol ${cls}" aria-label="${s}"><header>${sdot(s)}${s}<span class="ct">${COUNTS[s]}</span><span class="sp"></span>${I('chevL', 'sm')}</header>${inner}</section>`; }
const railCol = (s, cls = '', fill) => `<section class="rail-col ${cls}" aria-label="${s}, ${COUNTS[s]} cards, collapsed" style="${fill != null ? `--fill:${fill}` : ''}">${sdot(s)}<span class="ct">${COUNTS[s]}</span><span class="vn">${s}</span>${fill != null ? '<span class="spring"></span>' : ''}</section>`;
function boardBar() {
  /* r3 · R15/L5: the count matches the columns (19); under 900 px density is a menu button, never a cut label. */
  const dens = NARROW
    ? `<button class="btn" aria-haspopup="menu" aria-label="Density: Comfortable" title="Density: Comfortable">${I('sliders', 'sm')} Comfortable ${I('chevD', 'sm')}</button>`
    : `<div class="seg density" role="radiogroup" aria-label="Density" style="--tx:0px;--tw:104px"><span class="thumb"></span><button class="on" style="width:104px">Comfortable</button><button style="width:80px">Compact</button></div>`;
  return `<div class="boardbar"><h1>Status board</h1><span class="meta">19 cards</span><span class="sp"></span>${NARROW ? '' : `<span class="promise">${I('info')}Moving a card is a planning change only. It never starts work.</span>`}${dens}<button class="btn">${NARROW ? '' : 'Keyboard '}<kbd>?</kbd></button></div>`;
}
S.board = () => {
  if (NARROW) {
    const next = boardCol('Next', `<div class="addc">${I('plus', 'sm')} Add a card</div>${card(CARDS.Next[0])}${card(CARDS.Next[1])}${card(CARDS.Next[2], 'placeholder')}${card(CARDS.Next[3])}`);
    const b = `<div class="board">${railCol('Inbox')}${railCol('Considering')}${next}${railCol('Active', 'target', 0.6)}${railCol('On hold')}${railCol('Done')}${railCol('Dropped')}${card(CARDS.Next[2], 'lifted', 'left:352px;top:150px')}<span class="tipbub" style="left:312px;top:96px">Active · opens in 0.2 s · release now: top of Active</span></div>`;
    return shell('work', workNav('Status board'), `${capbar()}${boardBar()}<span class="promise">${I('info')}Planning only · moving a card never starts work</span>${b}`, { crumb: 'Board' });
  }
  const act = boardCol('Active', `<div class="addc">${I('plus', 'sm')} Add a card</div>${card(CARDS.Active[0])}<div class="gap" aria-label="Active, position 2 of 3"><span><b>Active</b> · position 2 of 3</span></div>${card(CARDS.Active[1])}`, 'target');
  const b = `<div class="board">${boardCol('Inbox', `<div class="cap2" style="padding:0 4px">Captured, not yet sorted</div>${card(CARDS.Inbox[0])}${card(CARDS.Inbox[1])}`)}${boardCol('Considering', `<div class="addc">${I('plus', 'sm')} Add a card</div>${CARDS.Considering.map((c) => card(c)).join('')}`)}${boardCol('Next', `<div class="addc">${I('plus', 'sm')} Add a card</div>${card(CARDS.Next[0])}${card(CARDS.Next[1])}${card(CARDS.Next[2], 'placeholder')}${card(CARDS.Next[3])}`)}${act}${railCol('On hold')}${railCol('Done')}${railCol('Dropped')}${card(CARDS.Next[2], 'lifted', `left:${3 * 250 + 96}px;top:236px`)}</div>`;
  return shell('work', workNav('Status board'), `${capbar()}${boardBar()}${b}`, { crumb: 'Board' });
};

/* 8. Detail sheet · never squeezes the board; inline date editor */
function detailBody(o = {}) {
  const pills = ['Inbox', 'Considering', 'Next', 'Active', 'On hold', 'Done', 'Dropped'].map((s) => `<span class="chip ${s === 'Next' ? 'on' : ''}">${sdot(s)} ${s}</span>`).join('');
  const strip = NARROW && SHEETS === 'b';
  return `${strip ? statusStrip('work') : ''}<div class="hd">${I('flag', 'sm')} Card · Next<span class="sp"></span>${strip ? '' : `<span class="save ${PENDING ? 'bad' : ''}" style="min-width:0">${PENDING ? PEND_SAVE : 'Saved · 10:41'}</span>`}<button class="btn icon q sm" aria-label="Close">${I('x')}</button></div>
  <div class="bd"><h2>Learn three bread recipes</h2><div class="chips" style="display:flex;gap:4px;flex-wrap:wrap">${pills}</div>
  <div class="props"><span>Why</span><span><span class="chip">Want</span></span><span>Horizon</span><span><span class="chip">Soon</span></span><span>Kind</span><span><span class="chip">${I('flag', 'sm')} Goal</span></span><span>Area</span><span>Kitchen</span></div>
  <div class="eb">Dates</div>
  <div class="drow"><span class="chip k" style="--c:${DK.target}">${I('target', 'sm')} Target</span><span>Week of Dec 14</span><span class="sp"></span><span class="cap2">in 13 days</span></div>
  <div class="drow open" role="group" aria-label="Event date, editing"><div style="display:flex;gap:8px;align-items:center"><span class="chip k on" style="--c:${DK.event}">${I('cal', 'sm')} Event</span><b style="font:var(--hq-type-label)">Sat 12 Dec · 10:00 – 11:30 a.m.</b><span class="sp" style="flex:1"></span><span class="hint">Esc restores</span></div>
    <div class="r"><span>Day</span><div class="field val">${I('cal', 'sm')} Sat 12 Dec 2026</div></div>
    <div class="r"><span>Time</span><div style="display:flex;gap:6px;align-items:center"><div class="field val focus" style="width:104px">10:00 a.m.</div>–<div class="field val" style="width:104px">11:30 a.m.</div></div></div>
    <div class="r"><span>Length</span><div style="display:flex;gap:4px;flex-wrap:wrap">${['30 m', '45 m', '1 h', '1 h 30', '2 h'].map((l) => `<span class="chip ${l === '1 h 30' ? 'on' : ''}">${l}</span>`).join('')}</div></div>
    <div class="r"><span>All day</span><span class="sw cap2">Clears the time; keeps the day</span></div>
    <div class="r"><span>Zone</span><span class="cap2">America/New_York · from Planner settings</span></div>
    <div class="r rep ${o.repFocus ? 'focusring' : ''}" role="group" aria-disabled="true" tabindex="0"><span>Repeat</span><span class="cap2">${I('repeat', 'sm')} <b>Off · not available.</b> Repeating needs a newer Planner. Plan each date on its own for now.</span></div>
    <div style="display:flex;gap:8px;align-items:center"><span class="hint">Saves once when you leave this row · 15-minute steps</span><span style="flex:1"></span><a class="cap2" style="color:var(--hq-accent-text)">Show in Calendar ${I('arrowR', 'sm')}</a></div></div>
  <button class="btn q sm" style="justify-self:start">${I('plus', 'sm')} Add a date</button>
  <div class="eb">Next steps</div><div class="cap2">No steps yet</div></div>`;
}
S.detail = () => {
  if (NARROW) {
    const b = `<div class="board">${railCol('Inbox')}${railCol('Considering')}${boardCol('Next', `${card(CARDS.Next[0], 'open')}${card(CARDS.Next[1])}`)}${railCol('Active')}</div>`;
    /* r3 narrow: (a) the sheet starts below the board bar and scrolls; (b) full height with the status strip. */
    return shell('work', workNav('Status board'), `${capbar()}${boardBar()}${b}<div class="sheet trail detail ${SHEETS === 'a' ? 'below-board' : 'fullh'} enter-slide" role="dialog" aria-label="Card detail">${detailBody()}<span class="scrollhint" aria-hidden="true"></span></div>`, { crumb: 'Item' });
  }
  const b = `<div class="board">${boardCol('Inbox', `<div class="cap2" style="padding:0 4px">Captured, not yet sorted</div>${card(CARDS.Inbox[0])}${card(CARDS.Inbox[1])}`)}${boardCol('Considering', `<div class="addc">${I('plus', 'sm')} Add a card</div>${CARDS.Considering.map((c) => card(c)).join('')}`)}${boardCol('Next', `<div class="addc">${I('plus', 'sm')} Add a card</div>${card(CARDS.Next[0], 'open')}${card(CARDS.Next[1])}${card(CARDS.Next[2])}${card(CARDS.Next[3])}`)}${boardCol('Active', `<div class="addc">${I('plus', 'sm')} Add a card</div>${CARDS.Active.map((c) => card(c)).join('')}`)}${railCol('On hold')}${railCol('Done')}${railCol('Dropped')}</div>`;
  return shell('work', workNav('Status board'), `${capbar()}${boardBar()}${b}<div class="sheet trail detail enter-slide" role="dialog" aria-label="Card detail" style="top:${NARROW ? 0 : 96}px">${detailBody()}</div>`, { crumb: 'Item' });
};

/* 9. Recurrence, unsupported · the state that ships first, as its own screen */
/* r3 · R8/D11: no capability IDs and no “when it becomes available” text in the product. The Repeat row appears only in
   the detail date row (decision 7), disabled and focusable with its one-line reason. The Schedule popover has no Repeat row. */
S['recurrence-unsupported'] = () => {
  const evs = W_EVENTS.map((e) => (e.title === 'Sing at the winter fair' ? { ...e, cls: 'selected' } : e));
  const g = weekGrid({ days: WDAYS, start: 8, end: 21, events: evs, now: { day: 2, m: H(10, 41) }, zone: 'EST', zoneFull: WZONE, allday: wAllday, target: -1, foot: footRest(WZONE) });
  const pills = ['Inbox', 'Considering', 'Next', 'Active', 'On hold', 'Done', 'Dropped'].map((s) => `<span class="chip ${s === 'Next' ? 'on' : ''}">${sdot(s)} ${s}</span>`).join('');
  const sheet = `<div class="hd">${I('flag', 'sm')} Item · Next<span class="sp"></span><span class="save" style="min-width:0">Saved · 10:41</span><button class="btn icon q sm" aria-label="Close">${I('x')}</button></div>
  <div class="bd"><h2>Sing at the winter fair</h2><div class="chips" style="display:flex;gap:4px;flex-wrap:wrap">${pills}</div>
  <div class="eb">Dates</div>
  <div class="drow open" role="group" aria-label="Event date, editing"><div style="display:flex;gap:8px;align-items:center"><span class="chip k on" style="--c:${DK.event}">${I('cal', 'sm')} Event</span><b style="font:var(--hq-type-label)">Thu 3 Dec · 6:00 – 7:30 p.m.</b><span class="sp" style="flex:1"></span><span class="hint">Esc restores</span></div>
    <div class="r"><span>Day</span><div class="field val">${I('cal', 'sm')} Thu 3 Dec 2026</div></div>
    <div class="r"><span>Time</span><div style="display:flex;gap:6px;align-items:center"><div class="field val" style="width:104px">6:00 p.m.</div>–<div class="field val" style="width:104px">7:30 p.m.</div></div></div>
    <div class="r"><span>Length</span><div style="display:flex;gap:4px;flex-wrap:wrap">${['30 m', '45 m', '1 h', '1 h 30', '2 h', '3 h'].map((l) => `<span class="chip ${l === '1 h 30' ? 'on' : ''}">${l}</span>`).join('')}</div></div>
    <div class="r"><span>All day</span><span class="sw cap2">Clears the time; keeps the day</span></div>
    <div class="r"><span>Zone</span><span class="cap2">America/New_York · from Planner settings</span></div>
    <div class="r rep focusring" role="group" aria-disabled="true" tabindex="0" aria-label="Repeat, off, not available. Repeating needs a newer Planner."><span>Repeat</span><span class="cap2">${I('repeat', 'sm')} <b>Off · not available.</b> Repeating needs a newer Planner. Plan each date on its own for now.</span></div>
    <div style="display:flex;gap:8px;align-items:center"><span class="hint">Saves once when you leave this row · 15-minute steps</span><span style="flex:1"></span><a class="cap2" style="color:var(--hq-accent-text)">Show in Calendar ${I('arrowR', 'sm')}</a></div></div>
  <button class="btn q sm" style="justify-self:start">${I('plus', 'sm')} Add a date</button>
  <div class="eb">Next steps</div><div class="cap2">Warm up · bring the song sheet</div></div>`;
  return shell('work', workNav(), `${capbar()}${workToolbar()}${kinds()}<div class="cal">${g}${workTray()}</div><div class="sheet trail detail enter-slide" role="dialog" aria-label="Item detail" style="top:96px">${sheet}</div>`, { crumb: 'Item' });
};

/* 10. r3 · R14: a tray draft dragged onto the week grid. Across surfaces the lifted copy follows the pointer and the grid
   draws a 30-minute landing block at the snapped time (decision 1, answer b across surfaces). */
S['tray-drag'] = () => {
  const evs = [...S_EVENTS, { day: 3, s: H(13, 30), e: H(14), title: '1:30 – 2:00 p.m.', time: ' ', cls: 'landing', aria: 'Landing: Notes on a slower posting rhythm, Thu 3 Dec 1:30 – 2:00 p.m.' }];
  const lift = `<div class="ti lifted" style="--hue:${SX.Article};left:470px;top:452px"><div class="t">Notes on a slower posting rhythm</div><div class="chips"><span class="chip">ART · Article</span></div></div>`;
  const g = weekGrid({ offset: NARROW ? 2 : 0, days: SDAYS, start: NARROW ? 10 : 8, end: NARROW ? 17 : 21, events: evs, target: 3, quarters: { day: 3, s: H(12, 30), e: H(15) }, pins: [{ m: H(13, 30) }, { m: H(14) }], hide: [14], now: { day: 1, m: H(10, 41) }, zone: 'CET', zoneFull: SZONE, allday: sAllday, colmin: NARROW ? 104 : 0,
    foot: footLive(NARROW ? 'Drop plans it Thu 3 Dec, 1:30 – 2:00 p.m.' : 'Dragging “Notes on a slower posting rhythm” · drop plans it Thu 3 Dec, 1:30 – 2:00 p.m. · 30 m · Esc cancels', NARROW ? 'CET' : SZONE) });
  const tray = NARROW ? '' : socialTray({ first: 'origin' }).replace('class="dropzone ', 'class="dropzone ');
  return shell('social', socialNav(), `${socialHeader()}${socialToolbar()}<div class="cal">${g}${tray}</div>${lift}`);
};

/* 11. r3 · R14: a refused drop near the end of the day. Within two hours of midnight the hairline appears; the reason
   arrives before release; the part that would fall after midnight hangs into a hatched strip below the day. */
S['refused-midnight'] = () => {
  const evs = W_EVENTS.map((e) => (e.title === 'Sing at the winter fair' ? { ...e, cls: 'origin' } : e));
  evs.push({ day: 5, s: H(23), e: H(24, 30), title: 'Sing at the winter fair', hue: DK.event, cls: 'moving refused', sub: 'Event · Village hall', label: mlabel('Fri 4 · 11:00 p.m. – 12:30 a.m.', 'Can’t end after midnight · this would end 12:30 a.m.', 'bad r') });
  const g = weekGrid({ days: WDAYS, start: NARROW ? 20 : 13, end: 24, pad: 36, events: evs, target: 5, midnight: { day: 5, labelDay: 6 }, quarters: { day: 5, s: H(22), e: H(24) }, pins: [{ m: H(23), cls: 'bad' }], hide: [23], now: { day: 2, m: H(10, 41) }, zone: 'EST', zoneFull: WZONE, allday: wAllday, colmin: NARROW ? 104 : 0, offset: NARROW ? 3 : 0,
    foot: footLive(NARROW ? 'Can’t end after midnight · release puts it back' : 'Can’t end after midnight · release puts “Sing at the winter fair” back on Thu 3 · the latest start for 1 h 30 m is 10:30 p.m.', NARROW ? 'EST' : WZONE, 'bad') });
  return shell('work', workNav(), `${capbar()}${workToolbar()}${kinds()}<div class="cal">${g}${workTray()}</div>`);
};

/* 12. r3 · Plan · Day (Work only, build spec 12). To plan · one-day grid · Today, Free time, Due soon, Done today.
   Enter on a list item places a 30-minute block in the next free gap (one dates patch). No capacity, budget or hours. */
const PD_EVENTS = [
  { day: 0, s: H(9), e: H(9, 30), title: 'Call about the allotment', hue: DK.start, cls: 'past', sub: 'Start' },
  { day: 0, s: H(10, 30), e: H(11), title: 'Renew the library card', hue: DK.target },
  { day: 0, s: H(11, 45), e: H(12, 15), title: 'Collect the seed order', hue: DK.deadline },
  { day: 0, s: H(13), e: H(14), title: 'Lunch at the village café', hue: DK.event, sub: 'Event · Village café' },
  { day: 0, s: H(15), e: H(16, 30), title: 'Quilt binding', hue: DK.target, sub: 'Target · 1 h 30 est.', cls: 'estimated' },
  { day: 0, s: H(18), e: H(19, 30), title: 'Choir rehearsal', hue: DK.event, sub: 'Event · Village hall' },
];
function planList() {
  const row = (t, chips, o = {}) => `<div class="pli ${o.cls || ''}" style="--hue:${o.hue || 'var(--hq-text-muted)'}" ${o.aria ? `aria-label="${o.aria}"` : ''}><span class="grip">${I('grip', 'sm')}</span><div class="t">${t}</div><div class="chips">${chips.map(([l, c]) => `<span class="chip ${c ? 'k' : ''}" ${c ? `style="--c:${c}"` : ''}>${l}</span>`).join('')}</div>${o.note ? `<div class="pnote">${o.note}</div>` : ''}</div>`;
  const grp = (h, n, inner, cls = '') => `<div class="pgrp ${cls}"><div class="eb"><span>${h}</span><span>${n}</span></div>${inner}</div>`;
  return `<aside class="plist" aria-label="To plan"><header><h3>To plan</h3><span class="ct">7</span><span class="sp"></span><button class="btn icon q sm" aria-label="Collapse">${I('chevL')}</button></header><div class="filter">${I('search', 'sm')} Filter <kbd>/</kbd></div>
    ${grp('Overdue', 1, row('Return the seed-swap tray', [['Deadline passed · Mon 30 Nov', DK.deadline]], { hue: DK.deadline }), 'od')}
    ${grp('Next · no time today', 2, `${row('Tune up the old bicycle', [['Next'], ['Target · today', DK.target]], { hue: DK.target, cls: 'origin focus', note: `Placed 11:00 – 11:30 a.m. · <kbd>Ctrl</kbd> <kbd>Z</kbd> undoes`, aria: 'Tune up the old bicycle, placed 11:00 to 11:30 a.m.' })}${row('Bake a test loaf', [['Next'], ['Target · today', DK.target]], { hue: DK.target })}`)}
    ${grp('This week · no day', 2, `${row('Fix the garden gate latch', [['Soon'], ['Wk of 29 Nov', DK.target]], { hue: DK.target })}${NARROW ? '' : row('Draft the stall sign', [['Soon'], ['By Fri 4 Dec', DK.deadline]], { hue: DK.deadline })}`)}
    ${NARROW ? '' : grp('Inbox', 2, `${row('Sort the old postcards', [['Inbox']])}${row('Ask about a plot share', [['Inbox']])}`)}
    <div class="cap2 keys"><kbd>Enter</kbd> places 30 m in the next free gap · <kbd>S</kbd> schedules · drag to place</div></aside>`;
}
function planSide() {
  const gap = (r, d) => `<button class="gapbtn"><span>${r}</span><em>${d}</em></button>`;
  return `<aside class="pside" aria-label="Today">
    <section><div class="eb">Today</div><div class="fig"><b>5 h 30 m</b><span>planned across 6 blocks</span></div><div class="cap2">+ 30 m for “Tune up the old bicycle”, saving</div></section>
    <section><div class="eb">Free time</div><div class="cap2">Gaps between planned blocks, 30 m or more</div>${gap('12:15 – 1:00 p.m.', '45 m')}${gap('2:00 – 3:00 p.m.', '1 h')}${gap('4:30 – 6:00 p.m.', '1 h 30 m')}</section>
    <section><div class="eb">Due soon</div><div class="dli"><span class="mk diamond" style="--c:${DK.deadline}"></span><span>Collect the seed order</span><em>Today 11:45</em></div><div class="dli"><span class="mk diamond" style="--c:${DK.deadline}"></span><span>Draft the stall sign</span><em>Fri 4 Dec</em></div><div class="dli"><span class="mk square" style="--c:${DK.event}"></span><span>Sing at the winter fair</span><em>Thu 3 Dec</em></div></section>
    <section><div class="eb">Done today</div><div class="dli done">${I('check', 'sm')}<span>Water the seedlings</span><em>8:10 a.m.</em></div><div class="dli done">${I('check', 'sm')}<span>Post the library form</span><em>9:40 a.m.</em></div></section></aside>`;
}
S['plan-day'] = () => {
  const evs = [...PD_EVENTS, { day: 0, s: H(11), e: H(11, 30), title: 'Tune up the old bicycle', time: NARROW ? 'fits · 15 m before the next block' : '11:00 – 11:30 a.m. · fits · 15 m before the next block', cls: 'landing placed', aria: 'Tune up the old bicycle, 11:00 to 11:30 a.m., fits, 15 minutes before the next block, saving' }];
  const g = weekGrid({ days: [{ wd: 'Tuesday', n: 1, today: true }], start: NARROW ? 9 : 8, end: NARROW ? 15 : 21, events: evs, now: { day: 0, m: H(10, 41) }, zone: 'EST', zoneFull: WZONE, wide: true, label: 'Tuesday 1 December',
    allday: { 0: `<span class="chip k" style="--c:${DK.deadline};width:auto">${I('flag', 'sm')}<span>Seed-swap tray · overdue</span></span>` },
    foot: footLive(NARROW ? 'Placed 11:00 – 11:30 a.m. · fits' : 'Placed 11:00 – 11:30 a.m. · fits · 15 m before the next block · Ctrl Z undoes', 'EST') });
  const save = '<span class="save saving">Saving…</span>';
  const tb = NARROW
    ? `<div class="toolbar">${period()}<span class="title">Tue 1 Dec</span><span class="sp"></span>${save}</div><div class="toolbar"><span class="promise">${I('info')}Nothing starts</span>${undoBtn('Placed “Tune up the old bicycle”', { split: true })}<span class="sp"></span><button class="btn sumbtn" aria-haspopup="dialog" aria-label="Today: 5 hours 30 minutes planned, 3 free gaps, 3 due soon, 2 done">${I('sun', 'sm')} 5 h 30 m · Free 3 · Due 3 · Done 2 ${I('chevD', 'sm')}</button></div>`
    : `<div class="toolbar">${period()}<span class="title">Tuesday 1 December 2026</span><span class="promise">${I('info')}Planning only · nothing starts</span>${save}${undoBtn('Placed “Tune up the old bicycle”', { split: true })}<span class="sp"></span><a class="btn q">${I('week', 'sm')} Plan week</a></div>`;
  const body = NARROW ? `<div class="plan n">${planList()}${g}</div>` : `<div class="plan">${planList()}${g}${planSide()}</div>`;
  return shell('work', workNav('Plan · Day'), `${tb}${body}`, { crumb: 'Plan · Day' });
};

/* 13. r3 · decision board: the narrow Undo and save-state problem, both answers, each with an unconfirmed save and a
   conflict pending. Every frame is the real 760×560 screen, scaled. */
S['narrow-sheets'] = () => {
  const fr = (screen, sheets, scale, cap) => `<figure class="nf" style="--s:${scale};width:${Math.round(760 * scale)}px"><div class="nfw" style="height:${Math.round(560 * scale)}px"><iframe title="${screen} ${sheets}" src="index.html?screen=${screen}&theme=${THEME}&narrow=1&sheets=${sheets}&state=pending"></iframe></div><figcaption>${cap}</figcaption></figure>`;
  const col = (k) => `<div class="smalls">${fr('stale', k, 0.24, 'Resolver')}${fr('detail', k, 0.24, 'Card detail')}${fr('work-week', k, 0.24, 'Composer')}</div>`;
  return `<div class="sheetpage" style="gap:10px"><header><h1>Decision · narrow sheets and the save state</h1><p>At 760×560 every sheet either leaves the save state and Undo in view or shows the same facts itself. Both answers: an unconfirmed save and a conflict pending, Undo disabled until the move is checked. The composer is a bottom sheet in both.</p></header>
  <div class="versus"><div class="opt"><h2>A · Sheets start below the toolbar’s two rows <span class="tag">Recommended</span></h2>${fr('schedule', 'a', 0.76, 'Schedule · about 330 px of content: Date, Start and a Length menu on one row, two free slots')}${col('a')}
  <ul><li><b>One source of truth:</b> the toolbar’s save slot, Undo, view menu and tray toggle stay where they always are.</li><li>No duplicate Undo, so no question of which one to press; focus order is unchanged.</li><li><b>Cost:</b> sheets lose about 90 px (Social) or 125 px (Work) of height; the detail scrolls.</li></ul></div>
  <div class="opt"><h2>B · Full-height sheets with a status strip <span class="tag alt">Alternative</span></h2>${fr('schedule', 'b', 0.76, 'Schedule · full height; the strip repeats the save state and Undo')}${col('b')}
  <ul><li>Sheets keep the full 491 px; nothing in the content has to shrink.</li><li><b>Cost:</b> the save state and Undo exist twice while a sheet is open; both must stay bound to one store and one announcement.</li><li>The view menu and tray toggle are hidden while the sheet is open.</li></ul></div></div></div>`;
};

/* ---------- Decision boards ---------- */
function miniDays() { return SDAYS.slice(1, 6); }
function decisionGrid(kind) {
  const evs = [
    { day: 0, s: H(13), e: H(14, 30), title: 'Advent tea calendar reveal', hue: SX.Instagram },
    { day: 1, s: H(15), e: H(15, 30), title: 'Behind the counter', hue: SX.LinkedIn },
    { day: 2, s: H(16), e: H(17), title: 'Cold brew myth-busting', hue: SX.Reddit, cls: 'origin' },
    { day: 3, s: H(16), e: H(16, 15), title: 'Last call for orders', hue: SX.X },
  ];
  let extra = {};
  /* r3 · R13: day first on line 1, as everywhere else. R1: the overlapped block keeps an amber outline. */
  if (kind === 'a') evs.push({ day: 1, s: H(14, 45), e: H(15, 45), title: 'Cold brew myth-busting', hue: SX.Reddit, cls: 'moving overlap', ovl: [{ s: H(15), e: H(15, 30) }], label: mlabel('Wed 2 · 2:45 – 3:45 p.m. · 1 h', 'Overlaps 30 m · allowed', 'warn') });
  else {
    evs.push({ day: 1, s: H(14, 45), e: H(15, 45), title: '', time: ' ', hue: 'var(--hq-warning)', cls: 'landing warn haslabel', label: mlabel('Wed 2 · 2:45 – 3:45 p.m. · 1 h', 'Overlaps 30 m · allowed', 'warn') });
    extra = { 1: `<div class="blk full moving" style="--t:${(H(14, 45) - H(12)) * MPX + 19}px;--h:48px;--hue:${SX.Reddit};left:44px;width:106px;opacity:.94"><div class="clip"><div class="t" style="--lines:2">Cold brew myth-busting</div><div class="m">1 h</div></div></div>` };
  }
  return weekGrid({ days: miniDays(), start: 12, end: 18, events: evs, target: 1, quarters: kind === 'a' ? { day: 1, s: H(13, 45), e: H(16, 45) } : null, pins: kind === 'a' ? [{ m: H(14, 45) }, { m: H(15, 45) }] : [], hide: kind === 'a' ? [15, 16] : [], extra, zone: 'CET',
    foot: kind === 'a' ? footLive('Wed 2 Dec, 2:45 p.m. · overlaps “Behind the counter” by 30 m, allowed', 'CET', 'warn') : footLive('Release plans it in the dashed slot · Esc cancels', 'CET', 'warn') });
}
S['decision-drag'] = () => `<div class="sheetpage"><header><h1>Decision (a) · the in-grid drag</h1><p>Same moment in both: “Cold brew myth-busting” is carried from Thu 3 to Wed 2 at 2:45 p.m., where it overlaps “Behind the counter” by 30 minutes. Columns are drawn at the real 7-day width (113 px) with the tray open. Across surfaces (tray → grid, Month chips, board cards) both answers use a lifted copy and a landing slot, because the source surface cannot host the block.</p></header>
  <div class="versus"><div class="opt"><h2>A · The block itself moves and snaps <span class="tag">Default</span></h2><div class="stage" style="height:460px">${decisionGrid('a')}</div>
  <ul><li><b>One object, one label.</b> The thing you hold is the thing that lands; nothing to reconcile.</li><li>Read-outs: the inverted label (day first, then the range and length) and two gutter pins. Quarter-hour lines only one hour either side.</li><li>Cheapest step from the “visible moving event” already being built: the block is positioned by a transform through CSSOM.</li><li><b>Cost:</b> the block jumps in 12 px steps under a smooth pointer; the pointer can sit a few pixels off the block’s edge.</li><li><b>Its hidden cost, now closed (D1):</b> the snapped block would cover “Behind the counter” completely. The overlapped block keeps an amber outline on the carried block, under its letters, and the footer names it.</li></ul></div>
  <div class="opt"><h2>B · Free ghost with a snapped landing slot <span class="tag alt">Alternative</span></h2><div class="stage" style="height:460px">${decisionGrid('b')}</div>
  <ul><li><b>Smooth hand feel:</b> the ghost follows the pointer exactly; the slot shows the snapped result.</li><li>Reduced to <b>one time read-out</b>, on the slot. No gutter pins, no week-wide line, no pill.</li><li>Two objects in one column: the ghost covers part of its own slot and of the neighbour it overlaps (visible here over “Behind the counter”).</li><li><b>Cost:</b> a second drag layer inside the grid and a second focus model for pick-up mode, which must still show a snapped object.</li></ul></div></div></div>`;

S['decision-view'] = () => {
  const tb = (control, extra = '') => `<div class="minitb">${period()}<span class="title" style="font:600 14px/20px var(--hq-font-family-sans)">30 Nov – 6 Dec 2026</span><span class="sp"></span>${control}${extra}</div>`;
  const menuA = `<div style="position:relative;height:178px"><div class="minitb" style="width:280px">${viewMenuBtn('Week')}<span class="cap2">under 1100 px of toolbar</span></div><div class="menu" role="menu" style="left:10px;top:52px;width:230px">${VIEWS.map((v) => `<div class="mi ${v === 'Week' ? 'on' : ''}" role="menuitemradio" aria-checked="${v === 'Week'}"><span class="ck">${v === 'Week' ? I('check', 'sm') : ''}</span>${v}<kbd>${v[0]}</kbd></div>`).join('')}</div></div>`;
  const menuB = `<div style="position:relative;height:214px"><div class="minitb" style="width:280px">${viewMenuBtn('Week · Agenda')}<span class="cap2">under 1100 px</span></div><div class="menu" role="menu" style="left:10px;top:52px;width:250px">${['Month', 'Week', 'Day'].map((v) => `<div class="mi ${v === 'Week' ? 'on' : ''}" role="menuitemradio"><span class="ck">${v === 'Week' ? I('check', 'sm') : ''}</span>${v}<kbd>${v[0]}</kbd></div>`).join('')}<hr><div class="mi" role="menuitemcheckbox" aria-checked="true"><span class="ck">${I('check', 'sm')}</span>Show as agenda list<kbd>A</kbd></div></div></div>`;
  return `<div class="sheetpage"><header><h1>Decision (b) · Social’s view control</h1><p>Both drawn in Social’s toolbar at full width (segments) and in the menu form used when the toolbar container is under 1100 px (narrow window, tray open on a small screen). Keys work the same in both forms and never fire while typing. Work already has the four-way control; option A makes Social match it.</p></header>
  <div class="versus"><div class="opt"><h2>A · One control: Month, Week, Day, Agenda <span class="tag">Default</span></h2><div class="stage flat">${tb(seg('Week'))}${tb(seg('Agenda'))}<div class="cap2">Agenda is a fourth view of the same period. Social and Work look and behave the same.</div>${menuA}</div>
  <ul><li><b>One question, one answer:</b> “which view am I in?” is always the checked segment.</li><li>Removes baseline issue 6 (cycling button plus a contradicting toggle). Moves a feature, adds none.</li><li><b>Needs a yes:</b> it reverses the written line “Social offers Month, Week and Day”.</li></ul></div>
  <div class="opt"><h2>B · Month, Week, Day + separate Agenda toggle <span class="tag alt">As written</span></h2><div class="stage flat">${tb(seg('Week', { views: ['Month', 'Week', 'Day'] }), `<button class="toggle" aria-pressed="false">${I('list', 'sm')} Agenda</button>`)}${tb(seg('Week', { views: ['Month', 'Week', 'Day'] }), `<button class="toggle on" aria-pressed="true">${I('list', 'sm')} Agenda</button>`)}<div class="cap2">The toggle turns the chosen period into a list: “Week” stays checked and means “this week, as a list”. Six combinations.</div>${menuB}</div>
  <ul><li>Keeps the spec’s wording and lets Agenda span Month (a month-long list).</li><li>Two controls answer one question; the segment says Week while the screen shows a list.</li><li>Social and Work differ: Work’s Agenda is a view, Social’s a mode.</li></ul></div></div></div>`;
};

function springAt(t) { // --hq-ease-spring, sampled
  const pts = [[0, 0], [0.04, 0.059], [0.08, 0.193], [0.12, 0.357], [0.16, 0.519], [0.2, 0.664], [0.25, 0.808], [0.3, 0.91], [0.35, 0.975], [0.4, 1.011], [0.47, 1.03], [0.55, 1.028], [0.65, 1.016], [0.8, 1.003], [1, 1]];
  return interp(pts, t);
}
function overAt(t) { const pts = [[0, 0], [0.08, 0.25], [0.18, 0.6], [0.3, 0.92], [0.42, 1.09], [0.52, 1.06], [0.66, 0.99], [0.8, 1.005], [1, 1]]; return interp(pts, t); }
function interp(pts, t) { if (t >= 1) return 1; for (let i = 1; i < pts.length; i += 1) if (t <= pts[i][0]) { const [x0, y0] = pts[i - 1]; const [x1, y1] = pts[i]; return y0 + ((t - x0) / (x1 - x0)) * (y1 - y0); } return 1; }
function curveSvg(fn, dur, other, otherDur) {
  const W = 560; const Hh = 150; const X = (ms) => 40 + (ms / 440) * (W - 60); const Y = (v) => Hh - 24 - v * 100;
  const path = (f, d) => { let s = ''; for (let ms = 0; ms <= 440; ms += 4) { s += `${ms ? 'L' : 'M'}${X(ms).toFixed(1)},${Y(f(Math.min(1, ms / d))).toFixed(1)}`; } return s; };
  return `<svg viewBox="0 0 ${W} ${Hh}" width="100%" height="${Hh}" role="img" aria-label="Progress against time"><g font-family="Arial" font-size="10" fill="currentColor" opacity=".75">${[0, 100, 200, 300, 400].map((ms) => `<text x="${X(ms)}" y="${Hh - 8}" text-anchor="middle">${ms} ms</text><line x1="${X(ms)}" x2="${X(ms)}" y1="${Y(0)}" y2="${Y(1.1)}" stroke="currentColor" opacity=".15"/>`).join('')}<text x="34" y="${Y(1) + 3}" text-anchor="end">1</text><text x="34" y="${Y(0) + 3}" text-anchor="end">0</text></g><line x1="40" x2="${W - 20}" y1="${Y(1)}" y2="${Y(1)}" stroke="currentColor" stroke-dasharray="3 3" opacity=".4"/><path d="${path(other, otherDur)}" fill="none" stroke="currentColor" stroke-width="1.2" opacity=".28"/><path d="${path(fn, dur)}" fill="none" stroke="var(--hq-accent)" stroke-width="2.2"/></svg>`;
}
const filmstrip = (fn, dur) => `<div class="strip">${[0, 30, 60, 90, 120, 160, 200, 280, 420].map((ms) => { const p = 1 - fn(Math.min(1, ms / dur)); return `<div class="f"><span>${ms} ms</span><i style="--p:${p.toFixed(3)}"></i></div>`; }).join('')}</div>`;
S['decision-settle'] = () => `<div class="sheetpage"><header><h1>Decision (c) · the drop settle</h1><p>Both loops run live in <code>index.html</code> (open without <code>?screen</code>, or this screen with <code>&amp;motion=1</code>). The block releases 14 px right and 16 px above its slot, as a fast hand drop does. The save is sent on release in both; neither animation delays the write, focus or the announcement. Under reduced motion both become an instant snap plus the flash.</p></header>
  <div class="versus"><div class="opt"><h2>A · 240 ms, existing spring <span class="tag">Default</span></h2><div class="loop a"><div class="slot"></div><div class="blk full" style="--t:60px;--h:36px"><div class="t">Cold brew myth-busting</div></div></div>${curveSvg(springAt, 240, overAt, 420)}${filmstrip(springAt, 240)}
  <ul><li><code>--hq-duration-slow</code> + <code>--hq-ease-spring</code>: no new token. Peak overshoot 3% (under 1 px here).</li><li>Settled by 240 ms: a planning session repeats this dozens of times.</li><li>Kept on one calendar-local property (<code>--hq-calendar-settle</code>) so it can change in one place.</li></ul></div>
  <div class="opt"><h2>B · 420 ms, about 9% overshoot <span class="tag alt">Round 1 Daybook</span></h2><div class="loop b"><div class="slot"></div><div class="blk full" style="--t:60px;--h:36px"><div class="t">Cold brew myth-busting</div></div></div>${curveSvg(overAt, 420, springAt, 240)}${filmstrip(overAt, 420)}
  <ul><li>More physical; the bounce reads as “landed” from across the screen.</li><li>Needs a new duration and a new curve in <code>hq-tokens.*</code> (layer B1).</li><li>The block is still moving at 280 ms, after a fast user has started the next drag.</li></ul></div></div></div>`;
if (P.get('motion') === '1') delete html.dataset.capture;

/* Keyboard · pick-up mode (Shift = length, one save) and the calendar shortcut sheet */
const KEYS = [
  ['Move and resize', [['Space', 'Pick up the focused block', 'new'], ['↑ ↓', 'Move 15 minutes (picked up)', 'new'], ['← →', 'Move a day (picked up)', 'new'], ['Shift ↑ ↓', 'Change the end, same pick-up', 'new'], ['Enter / Space', 'Drop · one save', 'new'], ['Esc', 'Put it back · nothing saved', 'kept'], ['Alt + arrows', 'Nudge now · one save per press', 'kept'], ['Alt Shift ↑ ↓', 'Resize the end now · one save per press', 'kept']]],
  /* r3 · R12/D10: the sheet lists every calendar binding, including arrows for focus, / and ?. */
  ['Focus and find', [['← → ↑ ↓', 'Focus between blocks, then days · 30-minute slot cursor when no block is focused', 'new'], ['/', 'Focus the tray filter', 'new'], ['?', 'This sheet', 'new']]],
  ['Go', [['T', 'Today', 'new'], ['PageUp PageDown', 'Previous / next period', 'kept'], ['M W D A', 'Month, Week, Day, Agenda', 'new'], ['1 – 7', 'Work views (Work only)', 'kept']]],
  ['Make and undo', [['Enter', 'Open a block · create at a focused slot', 'new'], ['S', 'Schedule the focused block or tray item', 'new'], ['N', 'Capture (Work) · with the slot’s time', 'kept'], ['Ctrl Z', 'Undo the latest change', 'Social new']]],
];
S.keyboard = () => {
  const evs = W_EVENTS.filter((e) => e.title !== 'Quilt binding');
  evs.push({ day: 3, s: H(14), e: H(15, 30), title: 'Quilt binding', hue: DK.target, cls: 'origin' });
  evs.push({ day: 3, s: H(14, 30), e: H(16, 15), title: 'Quilt binding', hue: DK.target, cls: 'moving focus', sub: 'Target', label: mlabel('2:30 – 4:15 p.m. · 1 h 45 m', 'Shift ↓ made it 15 m longer · one save on Enter') });
  const g = weekGrid({ days: WDAYS, start: 8, end: 21, events: evs, target: 3, quarters: { day: 3, s: H(13, 30), e: H(17, 15) }, pins: [{ m: H(14, 30) }, { m: H(16, 15) }], hide: [14, 15, 16], now: { day: 2, m: H(10, 41) }, zone: 'EST', allday: wAllday,
    foot: footLive('2:00 → 2:30 p.m. · 1 h 30 m → 1 h 45 m · not saved yet · Enter drops · Esc cancels', WZONE) });
  const sheet = `<div class="pop enter-scale" role="group" aria-label="Calendar keyboard shortcuts" style="right:24px;bottom:50px;width:430px;gap:8px"><h4>Calendar keys</h4><div class="sub">Single letters never fire while typing or with a modifier held. “Kept” = exists today.</div>${KEYS.map(([h, rows]) => `<div><div class="lbl">${h}</div>${rows.map(([k, d, tag]) => `<div style="display:grid;grid-template-columns:132px 1fr auto;gap:8px;align-items:center;min-height:24px;font:var(--hq-type-small)"><span>${k.split(' ').map((x) => `<kbd>${x}</kbd>`).join(' ')}</span><span>${d}</span><span class="cap2">${tag}</span></div>`).join('')}</div>`).join('')}</div>`;
  return shell('work', workNav(), `${capbar()}${workToolbar()}${kinds()}<div class="cal">${g}${workTray({ first: ' ' })}</div>${sheet}`);
};

/* States sheet: every block state at real week width, density ladder, tray, cards, timeline markers */
function stateCell(name, desc, ev, lane = {}) {
  const ctx = { start: 9, wide: lane.wide };
  const s0 = (ev.s ?? 15) + 540; const e0 = (ev.e ?? 75) + 540;
  return `<div class="sc"><div class="lane" style="${lane.w ? `width:${lane.w}px;` : ''}${lane.h ? `height:${lane.h}px;` : ''}">${blk({ ...ev, s: s0, e: e0 }, ctx)}${ev.after || ''}</div><div class="nm">${name}</div><div class="ds">${desc}</div></div>`;
}
function statesBody(forced) {
  const Hx = SX.Instagram; const t = 'Winter oolong first look';
  const states = [
    ['Rest', '13% tint, 3 px bar, 1 px hue edge', { title: t, hue: Hx }], ['Hover', 'Edge 60%, both handles', { title: t, hue: Hx, cls: 'hover' }],
    ['Focus', '2 px focus ring', { title: t, hue: Hx, cls: 'focus' }], ['Selected', '20% tint, 1.5 px accent', { title: t, hue: Hx, cls: 'selected' }],
    ['Moving', 'Lifted, label above', { s: 45, e: 105, title: t, hue: Hx, cls: 'moving', label: mlabel('9:45 – 10:45 a.m. · 1 h') }], ['Origin', 'Dashed, 45% content', { title: t, hue: Hx, cls: 'origin' }],
    ['Landing', 'Create, tray or Month drop', { title: '9:15 – 10:15 a.m.', time: 'fits · 15 m before the next block', cls: 'landing' }], ['Overlap target', 'Amber; the other block outlined', { s: 45, e: 105, title: t, hue: Hx, cls: 'moving overlap', ovl: [{ s: 615, e: 645 }], label: mlabel('9:45 – 10:45 a.m.', 'Overlaps 30 m · allowed', 'warn'), after: blk({ s: 615, e: 645, title: 'Steeping times thread', hue: SX.X }, { start: 9 }) }],
    ['Saving', 'Spinner, no drag', { title: t, hue: Hx, cls: 'saving', g: ' ' }], ['Unconfirmed', 'Hatch + ? + word', { title: t, hue: Hx, cls: 'unconfirmed', g: '?', word: 'Unconfirmed' }],
    ['Changed elsewhere', 'Solid danger + !', { title: t, hue: Hx, cls: 'conflict', g: '!', word: 'Changed elsewhere' }], ['Your move', 'Dashed neutral, no fill', { title: 'Your move · 9:15 – 10:15', time: 'Not saved', cls: 'attempt' }],
    ['Refused target', 'Reason before release', { s: 45, e: 105, title: t, hue: Hx, cls: 'moving refused', label: mlabel('Can’t end after midnight', 'this would end 12:30 a.m.', 'bad') }], ['Estimated', 'Dotted lower edge', { title: t, hue: Hx, cls: 'estimated', time: '30 m est.' }],
    ['Past', '6% tint, muted title', { title: t, hue: Hx, cls: 'past' }], ['Paused', '65%, reason in tooltip', { title: t, hue: Hx, cls: 'paused' }],
  ];
  const dens = [
    ['15 m · tiny', '11/12 px title, one line', { s: 15, e: 30, title: 'Market stall map', hue: SX.Facebook }],
    ['15 m · hover peek', 'Title, then time, on top', { s: 15, e: 30, title: 'Market stall map', hue: SX.Facebook, cls: 'peek hover' }],
    ['30 m · compact', 'Title owns the row', { s: 15, e: 45, title: 'Steeping times thread', hue: SX.X }],
    ['45 m', 'Title, then start–end', { s: 15, e: 60, title: 'Gift guide: teas under €20', hue: SX.Article }],
    ['60 m', 'Two lines, then time', { s: 15, e: 75, title: 'Cold brew myth-busting session', hue: SX.Reddit }],
    ['90 m', 'Three lines, time, subtitle', { s: 0, e: 90, title: 'Advent tea calendar reveal', hue: SX.Instagram, sub: 'Instagram · Larkspur' }, { h: 96 }],
    ['30 m · Day view', '≥ 160 px: start time joins the row', { s: 15, e: 45, title: 'Steeping times thread', hue: SX.X }, { w: 220, wide: true }],
  ];
  const tray = `<div class="panelbox"><h3>Tray item</h3><div class="ti" style="--hue:${SX.Article}"><div class="t">Notes on a slower posting rhythm</div><div class="chips"><span class="chip">ART · Article</span></div></div><div class="ti hover" style="--hue:${SX.Article}"><div class="t">Notes on a slower posting rhythm</div><div class="chips"><span class="chip">ART · Article</span></div><button class="btn sm sch">${I('cal', 'sm')} Schedule</button></div><div class="ti origin" style="--hue:${SX.Article}"><div class="t">Origin while dragging</div></div><div class="dropzone active">Drop here to clear its date</div></div>`;
  const cards = `<div class="panelbox"><h3>Board</h3><div style="display:flex;gap:8px"><div style="flex:1;display:grid;gap:6px">${card(CARDS.Active[0])}<div class="gap" style="height:52px"><span><b>Active</b> · position 2 of 3</span></div>${card(CARDS.Next[2], 'placeholder')}</div>${railCol('On hold', 'target', 0.6)}</div><div class="cap2">Named gap · origin placeholder · rail spring-loading (bar fills over 600 ms)</div></div>`;
  const mk = (cls, c, label, title) => `<div class="tlrow"><span>${title}</span><span class="lane2"><span class="mk ${cls}" style="--c:${c}"></span><span class="ml">${label}</span></span></div>`;
  const tl = `<div class="panelbox"><h3>Timeline markers · today’s shapes kept, labels added</h3>${mk('diamond', DK.deadline, 'Deadline · Fri 4 Dec', 'Return the seed-swap tray')}${mk('square', DK.event, 'Event · Sat 12 Dec', 'Sing at the winter fair')}${mk('dot', DK.target, 'Target · Wk of 14 Dec', 'Learn three bread recipes')}${mk('bar', DK.start, 'Start → end · 1–18 Dec', 'Repaint the garden shed')}${mk('coarse', DK.target, 'Target · Q2 2027 (soft bar)', 'Draft the spring market stall list')}</div>`;
  return `<div class="statesgrid">${states.map(([n, d, ev]) => stateCell(n, d, { after: '', ...ev })).join('')}</div>
    <div class="statesgrid" style="grid-template-columns:repeat(6, 1fr) 1.8fr">${dens.map(([n, d, ev, lane]) => stateCell(n, d, ev, lane || {})).join('')}</div>
    <div style="display:grid;grid-template-columns:${forced ? '1fr 1.3fr 1.4fr' : '1fr 1.3fr 1.6fr'};gap:14px;min-height:0">${tray}${cards}${forced ? forcedMini() : tl}</div>`;
}
S.states = () => `<div class="sheetpage" style="gap:12px"><header><h1>Block, tray and card states</h1><p>Every block at the real seven-day column width (113 px) and 48 px hour. State is never colour alone: each has an outline style, a glyph and a word. Landing previews use the dashed accent outline; hatch is kept for “unconfirmed” only, so the two never look alike.</p></header>${statesBody(false)}</div>`;
function forcedMini() {
  const evs = [
    { day: 0, s: H(9), e: H(10), title: 'Winter oolong first look', hue: SX.Instagram, cls: 'origin' },
    { day: 1, s: H(9, 15), e: H(10, 30), title: 'Winter oolong first look', hue: SX.Instagram, cls: 'moving overlap', ovl: [{ s: H(10), e: H(10, 30) }], label: mlabel('9:15 – 10:30', 'Overlaps 30 m · allowed', 'warn') },
    { day: 1, s: H(10), e: H(10, 30), title: 'Steeping times thread', hue: SX.X },
    { day: 2, s: H(9, 30), e: H(10), title: '9:30 – 10:00', cls: 'landing' },
  ];
  return `<div class="panelbox" style="padding:10px"><h3>Moving label, pins, drop target</h3><div class="stage" style="height:244px;position:relative">${weekGrid({ days: SDAYS.slice(0, 3), start: 8, end: 11, events: evs, target: 1, pins: [{ m: H(9, 15) }, { m: H(10, 30) }], hide: [9, 10], zone: '', foot: '' }).replace('class="frame ', 'class="frame forcedmini ')}</div></div>`;
}
S.forced = () => (NARROW
  ? `<div class="sheetpage"><header><h1 style="font:var(--hq-type-title)">Forced colours · narrow</h1></header><div style="display:grid;grid-template-columns:1fr 1fr;gap:10px">${forcedMini()}<div class="panelbox"><h3>Tray and board</h3><div class="ti focus" style="--hue:${SX.Article}"><div class="t">Notes on a slower posting rhythm</div></div><div class="dropzone active">Drop here to clear its date</div><div class="gap" style="height:44px"><span><b>Active</b> · position 2 of 3</span></div></div></div><div class="statesgrid" style="grid-template-columns:repeat(4,1fr)">${[['Unconfirmed', 'dashed + ?', { title: 'Repaint the shed', cls: 'unconfirmed', g: '?', word: 'Unconfirmed' }], ['Changed elsewhere', 'double + !', { title: 'Quilt binding', cls: 'conflict', g: '!', word: 'Changed elsewhere' }], ['Your move', 'dashed', { title: 'Your move', cls: 'attempt', time: 'Not saved' }], ['Selected', 'Highlight ring', { title: 'Quilt binding', cls: 'selected' }]].map(([n, d, ev]) => stateCell(n, d, { hue: DK.target, ...ev })).join('')}</div></div>`
  : `<div class="sheetpage" style="gap:12px"><header><h1>Forced colours · rendered</h1><p>Rendered with Chromium’s forced-colours emulation (DevTools protocol <code>Emulation.setEmulatedMedia</code>, <code>forced-colors: active</code>), which applies the system palette in Blink. Tints, hatch and washes drop out; every state survives as a border style plus its glyph and word.</p></header>${statesBody(true)}</div>`);

/* ---------- Gallery ---------- */
const SCREENS = [
  ['social-week', 'Social Week: the block moves and snaps; amber “Overlaps 30 m · allowed”; quarter lines one hour either side', true],
  ['work-week', 'Work Week: drag-to-create, one-field composer, Target preselected', true],
  ['schedule', 'Schedule popover: numbered free slots, overlap note, landing preview on the grid', true],
  ['month-landing', 'Month: lifted chip and a landing slot that says “keeps 11:00 a.m.”; the footer names the day'],
  ['stale', 'Stale version: resolver anchored to the saved block, Keep saved focused, no bar above the grid', true],
  ['unconfirmed', 'Unconfirmed: hatch + word, “It may or may not have moved”, split Undo over history'],
  ['board', 'Board: seven statuses at 1440, named gap, rails (narrow: spring-loaded rail)', true],
  ['detail', 'Detail sheet over the trailing edge with the inline date editor', true],
  ['recurrence-unsupported', 'Recurrence unsupported: a disabled, focusable Repeat row in the detail date row only'],
  ['tray-drag', 'r3 · Tray draft dragged onto the week: lifted copy and a 30-minute landing block'],
  ['refused-midnight', 'r3 · Refused drop: midnight hairline, reason before release, the overhang hatched'],
  ['plan-day', 'r3 · Plan · Day (Work): To plan, one-day grid, Today · Free time · Due soon · Done today; Enter places 30 m', true],
  ['narrow-sheets', 'r3 · Decision: narrow sheets below the toolbar (A) vs full height with a status strip (B)'],
  ['decision-drag', 'Decision (a): snapped block vs free ghost + landing slot'],
  ['decision-view', 'Decision (b): four segments vs three + Agenda toggle, each with its menu form'],
  ['decision-settle', 'Decision (c): 240 ms spring vs 420 ms overshoot (live loops)'],
  ['keyboard', 'Pick-up mode: Shift changes the length in the same save; calendar key sheet'],
  ['states', 'Block, tray, card and timeline-marker states'],
  ['forced', 'Forced colours (open with forced-colours emulation on to see the real render)'],
];
const MOTION = [
  ['Lift (block, chip, card)', 'transform scale; shadow layer opacity', '--hq-duration-instant (60)', '--hq-ease-standard', '1 → 1.02', 'No scale; shadow at once'],
  ['Carry snap step (pointer)', 'transform', '--hq-duration-instant', '--hq-ease-standard', '12 px / one column', 'Instant'],
  ['Carry step from key repeat', '—', 'none', '—', '12 px', 'Same'],
  ['Resize / create rubber band', 'height on the one block', 'none', '—', '12 px', 'Same'],
  ['Handles reveal', 'opacity', '--hq-duration-fast (90)', '--hq-ease-standard', '—', 'Instant'],
  ['Landing block or slot appears', 'opacity', '--hq-duration-fast', '--hq-ease-enter', '—', 'Instant'],
  ['Drop settle (decision c default)', 'transform to 1; shadow layer opacity 0', '--hq-calendar-settle = --hq-duration-slow (240)', '--hq-ease-spring', 'under 24 px', 'No travel; flash'],
  ['Landed', '.hq-flash', '1200 ms (existing class)', 'existing', 'colour only', 'Plays'],
  ['Cancel / refused return', 'transform to origin', '--hq-duration-base (160)', '--hq-ease-standard', 'to origin', 'Instant; announced'],
  ['Composer, Schedule, resolver open', 'scale + opacity (.hq-enter-scale)', '--hq-duration-slow', '--hq-ease-spring', '0.96 → 1', 'Instant'],
  ['Popover close', 'opacity', '--hq-duration-fast', '--hq-ease-exit', '—', 'Instant'],
  ['Sheet (detail, narrow popovers)', 'transform + opacity', '--hq-duration-slow in / --hq-duration-base out', '--hq-ease-enter / --hq-ease-exit', '--hq-motion-distance-lg', 'Instant'],
  ['Board gap opens / closes', 'neighbours’ transform', '--hq-duration-base', '--hq-ease-standard', 'card height', 'Instant'],
  ['Rail spring-load wait', 'bar transform scaleX', '600 ms timer (constant in code, not an animation token)', 'linear', 'rail width', 'Bar steps 0 → 100%'],
  ['Column collapse / expand', 'grid track', '--hq-duration-slow', '--hq-ease-standard', '244 ↔ 44 px', 'Instant'],
  ['View switch', 'body opacity; segment thumb transform', '--hq-duration-base', '--hq-ease-standard', 'thumb width', 'Instant; focus title'],
  ['Previous / next period', 'body transform + opacity', '--hq-duration-fast out, --hq-duration-slow in', '--hq-ease-exit / --hq-ease-enter', '--hq-motion-distance-lg', 'Instant'],
  ['15 m hover peek (title, then time)', 'height on the one block', 'none', '—', '12 → 42 px', 'Same'],
  ['Overlapped-block outline (carry)', 'opacity', '--hq-duration-fast', '--hq-ease-standard', '—', 'Instant'],
  ['Plan · Day: Enter places a block', 'landing opacity, then .hq-flash on save', '--hq-duration-fast', '--hq-ease-enter', '—', 'Instant; flash plays'],
  ['Narrow sheet (A, below the toolbar)', 'transform + opacity', '--hq-duration-slow in / --hq-duration-base out', '--hq-ease-enter / --hq-ease-exit', '--hq-motion-distance-lg', 'Instant'],
];
function gallery() {
  const fr = (id, cap, narrow) => `<div class="gframe ${narrow ? 'n' : ''}"><div class="win"><iframe loading="lazy" title="${id}" src="index.html?screen=${id}&theme=${THEME}${narrow ? '&narrow=1' : ''}"></iframe></div><div class="cap"><b>${id}${narrow ? ' · 760×560' : ''}</b> — ${cap}</div></div>`;
  return `<div class="gallery"><h1>Fine Grain r3 · D4 scheduling</h1>
  <p class="lead"><b>Round 3.</b> The build delta’s NOW items are drawn as settled. A carried block no longer hides the block it overlaps: that block keeps an amber outline on the carried one, under its letters, and the footer names it. Side-by-side titles wrap only at word boundaries; the state word replaces the time from 45 minutes up and never truncates; the 15-minute peek shows its time. Forced colours keep refused dashed, the carried block opaque and borders off the text. Plan · Day is drawn for Work. Narrow sheets get two answers side by side, with A (start below the toolbar) recommended.</p>
  <p class="lead">Fine Grain keeps one idea: the thing you hold is the thing that lands, and the grid tells the truth about what each store can do. Round 2 brings it to the merged direction: Daybook’s nine kept ideas (the amber overlap cue, the Month slot that says what it keeps, the compact Schedule popover, the one-field Work composer, the named board gap and spring-loaded rails, the detail as a sheet, the visible Undo label, hatch plus the word for unconfirmed, and Shift-for-length pick-up) sit on Fine Grain’s grid, drawn on today’s shell with the domain status row and Work’s real navigation so the heights are true. Every duration is an existing token. The three riskiest decisions are drawn both ways, side by side.</p>
  <div class="tog"><a href="?theme=light">Light</a> · <a href="?theme=dark">Dark</a> · <a href="?theme=dark&palette=slate">Dark Slate</a> · <a href="?theme=dark&palette=sage">Dark Sage</a> · <a href="?reduce=1&theme=${THEME}">Reduced motion</a></div>
  <h2>Screens · 1440×900</h2><div class="gframes">${SCREENS.map(([id, cap]) => fr(id, cap)).join('')}</div>
  <h2>Narrow window · 760×560</h2><div class="gframes" style="grid-template-columns:repeat(auto-fill,minmax(420px,1fr))">${SCREENS.filter((s) => s[2]).map(([id, cap]) => fr(id, cap, true)).join('')}</div>
  <h2>Motion lab · decision (c), live</h2><div class="lab"><div><div class="cap2">A · 240 ms, --hq-ease-spring (default)</div><div class="loop a"><div class="slot"></div><div class="blk full" style="--t:60px;--h:36px"><div class="t">Cold brew myth-busting</div></div></div></div><div><div class="cap2">B · 420 ms, ~9% overshoot (demo only, not a token)</div><div class="loop b"><div class="slot"></div><div class="blk full" style="--t:60px;--h:36px"><div class="t">Cold brew myth-busting</div></div></div></div></div>
  <h2>Motion spec</h2><table class="spec"><tr><th>Trigger</th><th>Property</th><th>Duration</th><th>Easing</th><th>Distance</th><th>Reduced motion</th></tr>${MOTION.map((r) => `<tr>${r.map((c) => `<td>${c}</td>`).join('')}</tr>`).join('')}</table>
  <h2>Keys</h2><table class="spec"><tr><th>Group</th><th>Keys</th><th>Does</th><th>Status</th></tr>${KEYS.flatMap(([g, rows]) => rows.map(([k, d, t]) => `<tr><td>${g}</td><td>${k}</td><td>${d}</td><td>${t}</td></tr>`)).join('')}</table>
  <h2>New tokens</h2><p class="lead">None in <code>hq-tokens.*</code>. Calendar-local properties (in <code>packages/hq-ui/src/calendar/calendar.css</code>): <code>--hq-calendar-hour</code>, <code>--hq-calendar-gutter</code>, <code>--hq-calendar-half-line</code>, <code>--hq-calendar-quarter-line</code>, <code>--hq-calendar-target-wash</code>, <code>--hq-calendar-fill</code>, <code>--hq-calendar-meta</code>, <code>--hq-calendar-hatch</code>, <code>--hq-calendar-settle</code>.</p></div>`;
}

/* ---------- Mount ---------- */
const root = document.getElementById('root');
if (SCREEN && S[SCREEN]) {
  root.innerHTML = S[SCREEN]();
  document.body.style.overflow = 'hidden';
} else {
  root.innerHTML = gallery();
  const fit = () => document.querySelectorAll('.gframe').forEach((f) => { const ifr = f.querySelector('iframe'); const w = f.classList.contains('n') ? 760 : 1440; if (ifr) ifr.style.transform = `scale(${f.clientWidth / w})`; });
  addEventListener('resize', fit); fit();
}
