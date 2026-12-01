/* Quiet Frame — interactive shell prototype for HQ design overhaul round 1, area D2 (producer opus-r1).
   Synthetic, fictional data only. ?screen=<name>&theme=light|dark[&palette=slate|graphite|harbor|sage][&platform=mac|win|other] */
(function () {
  'use strict';
  const Q = new URLSearchParams(location.search);
  const SCREEN = Q.get('screen');
  const THEME = Q.get('theme') === 'dark' ? 'dark' : 'light';
  const PAL_ID = ['slate', 'graphite', 'harbor', 'sage'].includes(Q.get('palette')) ? Q.get('palette') : 'graphite';
  const html = document.documentElement;
  html.dataset.theme = THEME;
  if (Q.get('motion') === 'reduce') html.dataset.hqMotion = 'reduce';
  if (Q.has('still')) html.classList.add('qf-still'); // render captures: settle every entrance at its end state

  /* ------------------------------------------------------------------ palettes (copied from @hq/ui palettes.ts) */
  const PRESETS = {
    slate: { name: 'Slate', description: 'Neutral grey-blue, cornflower action', c: { canvas: '#2C3038', nav: '#30353E', surface: '#363C46', raised: '#414854', accent: '#86B6FF', onAccent: '#0D1D36', control: '#454D5A', controlBorder: '#8D97A6', selected: '#3D4C64', selectedText: '#FFFFFF', text: '#F3F5F8', muted: '#C9D0DA', accentText: '#A6C9FF', sunken: '#282C33', border: '#4E5664', controlHover: '#505968', controlPressed: '#5A6474', controlBorderHover: '#A3ACBA', disabledFill: '#3A404A', disabled: '#7F8794', subtle: '#B3BBC7', accentHover: '#A3C7FF', accentPressed: '#6FA3F2', focus: '#A6C9FF', success: '#7CD9A8', warning: '#F2C063', danger: '#FF9E92', dangerFill: '#C43C2C', info: '#8DBBFF' } },
    graphite: { name: 'Warm Graphite', description: 'Warm brown-grey, apricot action', c: { canvas: '#33302D', nav: '#383431', surface: '#3E3A36', raised: '#4A4540', accent: '#F2A27C', onAccent: '#2E1408', control: '#4E4843', controlBorder: '#9C9389', selected: '#614A3D', selectedText: '#FFF6EC', text: '#F7F2EC', muted: '#D6CCC1', accentText: '#F5B494', sunken: '#2E2B28', border: '#59524B', controlHover: '#5A534D', controlPressed: '#665E57', controlBorderHover: '#B3AA9F', disabledFill: '#433F3B', disabled: '#8A8075', subtle: '#C3B8AC', accentHover: '#F6B697', accentPressed: '#E48D65', focus: '#F5B494', success: '#9AD6A0', warning: '#EBCB6B', danger: '#FF9A8E', dangerFill: '#C43C2C', info: '#8DBBFF' } },
    harbor: { name: 'Harbor', description: 'Cool blue-grey, teal action', c: { canvas: '#273241', nav: '#2B3747', surface: '#313E4F', raised: '#3A495C', accent: '#5ED3C6', onAccent: '#062B27', control: '#3E4E63', controlBorder: '#8396AE', selected: '#2F5458', selectedText: '#F2FFFD', text: '#EEF4FB', muted: '#C4D2E2', accentText: '#73DDD1', sunken: '#232D3A', border: '#495A70', controlHover: '#485A71', controlPressed: '#53667F', controlBorderHover: '#9AACC2', disabledFill: '#344253', disabled: '#75859D', subtle: '#ABBBCE', accentHover: '#7FE0D5', accentPressed: '#47BFB2', focus: '#73DDD1', success: '#8FE0B0', warning: '#F0C46A', danger: '#FF9E92', dangerFill: '#C43C2C', info: '#8DBBFF' } },
    sage: { name: 'Sage', description: 'Lighter olive-grey, pale lime action', c: { canvas: '#363C35', nav: '#3B4139', surface: '#41483F', raised: '#4B5348', accent: '#BFDB86', onAccent: '#1F2A0B', control: '#4F584C', controlBorder: '#9AA593', selected: '#515E3B', selectedText: '#FAFFF0', text: '#F3F6EE', muted: '#D1D9C8', accentText: '#C8E295', sunken: '#30352F', border: '#5A6356', controlHover: '#5A6456', controlPressed: '#667162', controlBorderHover: '#B0BAA8', disabledFill: '#454C43', disabled: '#858F7D', subtle: '#BEC8B3', accentHover: '#D0E8A0', accentPressed: '#AACB6D', focus: '#C8E295', success: '#A8DDB0', warning: '#F2C46B', danger: '#FFB1A8', dangerFill: '#C43C2C', info: '#A0C7FF' } },
  };
  const LIGHT = { canvas: '#F3F5F9', nav: '#F6F8FB', surface: '#FAFBFD', raised: '#FFFFFF', accent: '#285BB5', selected: '#D7E2F5', text: '#202A3A', muted: '#526078', border: '#DFE4ED', sunken: '#F0F3F8' };
  const rgba = (hex, a) => `rgba(${parseInt(hex.slice(1, 3), 16)}, ${parseInt(hex.slice(3, 5), 16)}, ${parseInt(hex.slice(5, 7), 16)}, ${a})`;
  function paletteTokens(c) {
    return {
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
  }
  function applyPalette(el, id) { const t = paletteTokens(PRESETS[id].c); for (const k in t) el.style.setProperty(k, t[k]); }
  html.dataset.palette = PAL_ID; // tokens/palettes.css applies it whenever the theme is dark
  function lum(hex) { return [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255).map(v => (v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4))).reduce((s, v, i) => s + v * [0.2126, 0.7152, 0.0722][i], 0); }
  function ratio(a, b) { const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); }

  /* ------------------------------------------------------------------ icons (24px stroke glyphs, currentColor) */
  const P = {
    design: '<path d="M8.5 3.5v17M15.5 3.5v17M3.5 8.5h17M3.5 15.5h17"/>',
    social: '<circle cx="12" cy="12" r="2"/><path d="M8.6 8.6a4.8 4.8 0 0 0 0 6.8M15.4 8.6a4.8 4.8 0 0 1 0 6.8M5.8 5.8a8.8 8.8 0 0 0 0 12.4M18.2 5.8a8.8 8.8 0 0 1 0 12.4"/>',
    work: '<rect x="3.5" y="4" width="4.6" height="11" rx="1.3"/><rect x="9.7" y="4" width="4.6" height="16" rx="1.3"/><rect x="15.9" y="4" width="4.6" height="7.5" rx="1.3"/>',
    wiki: '<path d="M12 6c-2.6-1.7-5.4-2-8.5-1.2v14c3.1-.8 5.9-.5 8.5 1.2 2.6-1.7 5.4-2 8.5-1.2v-14C17.4 4 14.6 4.3 12 6Z"/><path d="M12 6v14"/>',
    settings: '<circle cx="12" cy="12" r="3"/><path d="M12 2.8v2.4M12 18.8v2.4M21.2 12h-2.4M5.2 12H2.8M18.5 5.5l-1.7 1.7M7.2 16.8l-1.7 1.7M18.5 18.5l-1.7-1.7M7.2 7.2 5.5 5.5"/>',
    chevD: '<path d="m7 10 5 5 5-5"/>', chevR: '<path d="m9.5 6 6 6-6 6"/>', chevL: '<path d="m14.5 6-6 6 6 6"/>', chevUD: '<path d="m8 9.5 4-4 4 4M8 14.5l4 4 4-4"/>',
    search: '<circle cx="11" cy="11" r="6.5"/><path d="m20 20-4.2-4.2"/>',
    sidebar: '<rect x="3.5" y="4.5" width="17" height="15" rx="2.5"/><path d="M9.5 4.5v15"/>',
    inspector: '<rect x="3.5" y="4.5" width="17" height="15" rx="2.5"/><path d="M14.5 4.5v15"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    light: '<circle cx="12" cy="12" r="4"/><path d="M12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.3 5.3l1.4 1.4M17.3 17.3l1.4 1.4M5.3 18.7l1.4-1.4M17.3 6.7l1.4-1.4"/>',
    dark: '<path d="M20 14.2A8.5 8.5 0 0 1 9.8 4a8.5 8.5 0 1 0 10.2 10.2Z"/>',
    system: '<rect x="3" y="4" width="18" height="12.5" rx="2"/><path d="M8.5 20.5h7M12 16.5v4"/>',
    home: '<path d="M4 10.5 12 4l8 6.5V19a1 1 0 0 1-1 1h-4.5v-5.5h-5V20H5a1 1 0 0 1-1-1z"/>',
    folder: '<path d="M3.5 7.5a2 2 0 0 1 2-2h4l2 2h7a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2h-13a2 2 0 0 1-2-2z"/>',
    compass: '<circle cx="12" cy="12" r="8.5"/><path d="m15.5 8.5-2 5-5 2 2-5z"/>',
    link: '<path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1"/><path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/>',
    blocks: '<rect x="4" y="4" width="7" height="7" rx="1.5"/><rect x="13" y="4" width="7" height="7" rx="1.5"/><rect x="4" y="13" width="7" height="7" rx="1.5"/><rect x="13" y="13" width="7" height="7" rx="1.5"/>',
    flow: '<rect x="3.5" y="5" width="6" height="5" rx="1.2"/><rect x="14.5" y="14" width="6" height="5" rx="1.2"/><path d="M9.5 7.5h3a2 2 0 0 1 2 2v4.5"/>',
    canvas: '<rect x="6" y="6" width="12" height="12" rx="1.5"/><path d="M3 9h3M3 15h3M18 9h3M18 15h3M9 3v3M15 3v3M9 18v3M15 18v3"/>',
    compare: '<rect x="3.5" y="5" width="7.5" height="14" rx="1.5"/><rect x="13" y="5" width="7.5" height="14" rx="1.5"/>',
    note: '<path d="M5 4.5h14a1.5 1.5 0 0 1 1.5 1.5v9a1.5 1.5 0 0 1-1.5 1.5h-7l-4.5 3.5v-3.5H5A1.5 1.5 0 0 1 3.5 15V6A1.5 1.5 0 0 1 5 4.5z"/>',
    heart: '<path d="M12 19.5s-7.5-4.3-7.5-9.6A4.1 4.1 0 0 1 12 7.6a4.1 4.1 0 0 1 7.5 2.3c0 5.3-7.5 9.6-7.5 9.6z"/>',
    inbox: '<path d="M3.5 13.5 6 5.5h12l2.5 8V18a1.5 1.5 0 0 1-1.5 1.5H5A1.5 1.5 0 0 1 3.5 18z"/><path d="M3.5 13.5H8l1.5 2.5h5l1.5-2.5h4.5"/>',
    import: '<path d="M12 4v11M7.5 10.5 12 15l4.5-4.5"/><path d="M4.5 16v2.5A1.5 1.5 0 0 0 6 20h12a1.5 1.5 0 0 0 1.5-1.5V16"/>',
    play: '<circle cx="12" cy="12" r="8.5"/><path d="m10 8.8 5 3.2-5 3.2z"/>',
    clock: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>',
    list: '<path d="M9 7h11M9 12h11M9 17h11M4.5 7h.01M4.5 12h.01M4.5 17h.01"/>',
    calendar: '<rect x="3.5" y="5" width="17" height="15" rx="2"/><path d="M3.5 10h17M8 3v4M16 3v4"/>',
    timeline: '<path d="M4 7h9M8 12h12M4 17h7"/>',
    check: '<path d="m5 12.5 4.5 4.5L19 7.5"/>',
    archive: '<rect x="3.5" y="4.5" width="17" height="4.5" rx="1"/><path d="M5 9v9.5A1.5 1.5 0 0 0 6.5 20h11a1.5 1.5 0 0 0 1.5-1.5V9M10 13h4"/>',
    bydate: '<rect x="3.5" y="5" width="17" height="15" rx="2"/><path d="M3.5 10h17M8 14h3M8 17h6"/>',
    week: '<rect x="3.5" y="5" width="17" height="15" rx="2"/><path d="M3.5 10h17M9 10v10M15 10v10"/>',
    sliders: '<path d="M4 7h10M18 7h2M4 17h4M12 17h8"/><circle cx="16" cy="7" r="2"/><circle cx="10" cy="17" r="2"/>',
    source: '<ellipse cx="12" cy="6" rx="7.5" ry="2.5"/><path d="M4.5 6v12c0 1.4 3.4 2.5 7.5 2.5s7.5-1.1 7.5-2.5V6M4.5 12c0 1.4 3.4 2.5 7.5 2.5s7.5-1.1 7.5-2.5"/>',
    flask: '<path d="M9.5 3.5h5M10.5 3.5V9L5 18.5a1.5 1.5 0 0 0 1.3 2h11.4a1.5 1.5 0 0 0 1.3-2L13.5 9V3.5"/><path d="M7.5 14.5h9"/>',
    library: '<path d="M5 4.5v15M9.5 4.5v15M14 5l4.5 14"/>',
    history: '<path d="M4.5 12a7.5 7.5 0 1 0 2.2-5.3L4.5 9"/><path d="M4.5 4.5V9H9M12 8v4.5l3 1.5"/>',
    channels: '<circle cx="12" cy="9" r="3.5"/><path d="M5 19.5a7 7 0 0 1 14 0"/>',
    server: '<rect x="4" y="4.5" width="16" height="6" rx="1.5"/><rect x="4" y="13.5" width="16" height="6" rx="1.5"/><path d="M7.5 7.5h.01M7.5 16.5h.01"/>',
    refresh: '<path d="M19.5 12a7.5 7.5 0 1 1-2.2-5.3L19.5 9"/><path d="M19.5 4.5V9H15"/>',
    palette: '<circle cx="12" cy="12" r="8.5"/><path d="M12 3.5a8.5 8.5 0 0 1 0 17z" fill="currentColor" stroke="none"/>',
    x: '<path d="M6.5 6.5l11 11M17.5 6.5l-11 11"/>',
    more: '<path d="M6 12h.01M12 12h.01M18 12h.01" stroke-width="2.6"/>',
    pin: '<path d="M9 4.5h6l-1 5 3.5 3.5h-11L10 9.5zM12 13v7"/>',
    arrowL: '<path d="M19 12H5M11 6l-6 6 6 6"/>', arrowR: '<path d="M5 12h14M13 6l6 6-6 6"/>',
    bolt: '<path d="M13 3.5 5.5 13.5H12l-1 7 7.5-10H12z"/>',
    page: '<path d="M6.5 3.5h8l3 3v14h-11z"/><path d="M14.5 3.5v3h3M9 11h6M9 14.5h6M9 18h4"/>',
    card: '<rect x="4" y="5.5" width="16" height="13" rx="2"/><path d="M8 10h8M8 14h5"/>',
    draft: '<path d="M14.5 5.5l4 4L9 19H5v-4z"/>',
    keyboard: '<rect x="3" y="6.5" width="18" height="11" rx="2"/><path d="M7 10.5h.01M10.5 10.5h.01M14 10.5h.01M17.5 10.5h.01M8 14h8"/>',
    info: '<circle cx="12" cy="12" r="8.5"/><path d="M12 11v5M12 8h.01"/>',
    tag: '<path d="M4 12.5V5a1 1 0 0 1 1-1h7.5L20 11.5 12.5 19z"/><path d="M8 8h.01"/>',
    flag: '<path d="M5.5 20.5v-16M5.5 4.5h11l-2 4 2 4h-11"/>',
    corner: '<path d="M9 14 4 9l5-5"/><path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11"/>',
    zoom: '<circle cx="11" cy="11" r="6.5"/><path d="m20 20-4.2-4.2M8.5 11h5"/>',
    fit: '<path d="M4 9V5.5A1.5 1.5 0 0 1 5.5 4H9M15 4h3.5A1.5 1.5 0 0 1 20 5.5V9M20 15v3.5a1.5 1.5 0 0 1-1.5 1.5H15M9 20H5.5A1.5 1.5 0 0 1 4 18.5V15"/>',
    swap: '<path d="M7 7h11l-3-3M17 17H6l3 3"/>',
  };
  const ic = (n, cls = '') => `<svg class="qf-ic ${cls}" viewBox="0 0 24 24" aria-hidden="true">${P[n] || ''}</svg>`;
  const SH = {
    ok: '<circle cx="5" cy="5" r="4" fill="currentColor"/>',
    ring: '<circle cx="5" cy="5" r="3.4" fill="none" stroke="currentColor" stroke-width="1.5"/>',
    arc: '<circle cx="5" cy="5" r="3.4" fill="none" stroke="currentColor" stroke-opacity=".28" stroke-width="1.5"/><path class="qf-spin" d="M5 1.6a3.4 3.4 0 0 1 3.4 3.4" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/>',
    half: '<circle cx="5" cy="5" r="3.4" fill="none" stroke="currentColor" stroke-width="1.5"/><path d="M5 1.6a3.4 3.4 0 0 0 0 6.8z" fill="currentColor"/>',
    warn: '<path d="M5 .9 9.4 8.8H.6z" fill="currentColor"/>',
    bad: '<rect x="1.4" y="1.4" width="7.2" height="7.2" rx="1.2" fill="currentColor"/>',
    none: '<circle cx="5" cy="5" r="3.4" fill="none" stroke="currentColor" stroke-width="1.4"/><path d="M2.6 7.4 7.4 2.6" stroke="currentColor" stroke-width="1.4"/>',
  };
  const shape = (s, cls = '') => `<svg class="${cls}" viewBox="0 0 10 10" aria-hidden="true">${SH[s]}</svg>`;
  const st = (s, tone, word, strong) => `<span class="qf-st qf-st--${tone}${strong ? ' qf-st--strong' : ''}">${shape(s)}<span>${word}</span></span>`;

  /* ------------------------------------------------------------------ synthetic model */
  const DOMAINS = [{ id: 'design', label: 'Design' }, { id: 'social', label: 'Social' }, { id: 'work', label: 'Work' }, { id: 'wiki', label: 'Wiki' }];
  const DL = { design: 'Design', social: 'Social', work: 'Work', wiki: 'Wiki', settings: 'Settings' };
  const SOURCES = {
    design: { shape: 'ok', tone: 'ok', word: 'On this device' },
    social: { shape: 'ring', tone: 'idle', word: 'Sample data' },
    work: { shape: 'ring', tone: 'idle', word: 'Sample data' },
    wiki: { shape: 'arc', tone: 'info', word: 'Indexing' },
  };
  const NAV = {
    design: { scope: { kind: 'Project', name: 'Larkspur Tea Co.', tile: 'LT' }, groups: [
      { id: 'projects', label: 'Projects', items: [{ id: 'projects/projects', label: 'Projects', icon: 'folder', count: 3 }, { id: 'projects/discovery', label: 'Discovery', icon: 'compass' }] },
      { id: 'resources', label: 'Resources', items: [{ id: 'resources/references', label: 'References', icon: 'link', count: 12 },
        { id: 'resources/components', label: 'Components', icon: 'blocks', children: [['tokens', 'Tokens'], ['motion', 'Motion']] },
        { id: 'resources/flows', label: 'Flows', icon: 'flow', children: [['player', 'Player'], ['storyboards', 'Storyboards'], ['outline', 'Outline'], ['board', 'Board']] }] },
      { id: 'review', label: 'Review', items: [{ id: 'review/canvas', label: 'Canvas', icon: 'canvas' },
        { id: 'review/compare', label: 'Compare', icon: 'compare', children: [['strip', 'Strip'], ['before-after', 'Before / after'], ['swipe', 'Swipe stage'], ['matrix', 'Matrix']] },
        { id: 'review/annotations', label: 'Annotations', icon: 'note', count: 3 }, { id: 'review/taste', label: 'Taste', icon: 'heart' }] },
      { id: 'requests', label: 'Requests', items: [{ id: 'requests/requests', label: 'Requests', icon: 'inbox', count: 2 }, { id: 'requests/imports', label: 'Imports', icon: 'import' }] },
      { id: 'runs', label: 'Runs', items: [{ id: 'runs/connector', label: 'Runs', icon: 'play', status: 'arc' }] },
    ] },
    social: { scope: { kind: 'Brand', name: 'All brands', icon: 'blocks' }, groups: [
      { id: 'main', label: null, items: [{ id: 'overview', label: 'Overview', icon: 'home' }, { id: 'sources', label: 'Sources', icon: 'source', count: 4 }, { id: 'workbenches', label: 'Workbenches', icon: 'flask', count: 2 },
        { id: 'library', label: 'Library', icon: 'library', count: 18 }, { id: 'calendar', label: 'Calendar', icon: 'calendar' }, { id: 'runs', label: 'Run history', icon: 'history' }] },
      { id: 'later', label: 'Not available yet', items: [{ id: 'channels', label: 'Channels & accounts', icon: 'channels', tag: 'Later', disabled: true }] },
    ] },
    work: { scope: null, title: 'Planning', groups: [
      { id: 'views', label: 'Views', items: [{ id: 'glance', label: 'Glance', icon: 'clock', key: '1' }, { id: 'list', label: 'List', icon: 'list', key: '2' }, { id: 'calendar', label: 'Calendar', icon: 'calendar', key: '3' },
        { id: 'timeline', label: 'Timeline', icon: 'timeline', key: '4' }, { id: 'review', label: 'Review', icon: 'check', count: 10, key: '5' }, { id: 'archive', label: 'Archive', icon: 'archive', key: '6' }] },
      { id: 'boards', label: 'Boards', items: [{ id: 'board', label: 'Status board', icon: 'work', count: 14, key: '7' }, { id: 'board/by-date', label: 'By date', icon: 'bydate' }, { id: 'board/week', label: 'Plan week', icon: 'week' }] },
      { id: 'planner', label: 'Planner', items: [{ id: 'settings', label: 'Planner settings', icon: 'sliders' }] },
    ] },
    wiki: { scope: { kind: 'Repositories', name: 'All repositories', icon: 'wiki' }, groups: [
      { id: 'main', label: null, items: [{ id: 'home', label: 'Home', icon: 'home' }, { id: 'recent', label: 'Recently read', icon: 'history', count: 6 }] },
      { id: 'repos', label: 'Repositories', items: [{ id: 'repo/business', label: 'BusinessLessons', dot: ['ok', 'ok'], count: 9 }, { id: 'repo/appdev', label: 'App Development', dot: ['arc', 'info'], count: 4 }] },
      { id: 'topics', label: 'Topics', items: [{ id: 't/pricing', label: 'pricing', icon: 'tag', count: 3 }, { id: 't/guides', label: 'guides', icon: 'tag', count: 2 }, { id: 't/setup', label: 'setup', icon: 'tag', count: 1 }, { id: 't/policies', label: 'policies', icon: 'tag', count: 1 }] },
    ] },
    settings: { scope: null, title: 'Settings', groups: [
      { id: 'sources', label: 'Data sources', items: [{ id: 'overview', label: 'Overview', icon: 'blocks' }, { id: 'services', label: 'Social & Work', icon: 'server', attn: ['ring', 'idle', 'Using sample data'] },
        { id: 'wiki', label: 'Local Wiki', icon: 'wiki', attn: ['arc', 'info', 'Indexing'] }, { id: 'projects', label: 'Projects & Jones', icon: 'folder', attn: ['ring', 'idle', 'Not set up'] }] },
      { id: 'app', label: 'App', items: [{ id: 'appearance', label: 'Appearance', icon: 'palette' }, { id: 'updates', label: 'Updates', icon: 'import', attn: ['ok', 'accent', 'Update ready to download'] }] },
    ] },
  };
  function findItem(key, id) { for (const g of NAV[key].groups) for (const it of g.items) if (it.id === id) return { group: g, item: it }; return null; }

  /* ------------------------------------------------------------------ state */
  const S = {
    platform: Q.get('platform') || 'other', domain: 'work',
    sec: { design: 'review/compare', social: 'overview', work: 'board', wiki: 'home' },
    view: { 'review/compare': 'before-after', 'resources/flows': 'player', 'resources/components': 'tokens' },
    settings: false, settingsCat: 'overview', railExpanded: false, sideCollapsed: false, peek: false,
    gs: { visible: true, open: false, done: ['look-around', 'add-wiki'] },
    palette: null, query: '', filter: 'all', active: 0, chords: false, flyout: false, ret: null, popover: null, inspector: true, toast: null,
    appearance: 'system', paletteId: PAL_ID, narrow: false, grip: false,
  };
  const SCREENS = {
    design: { domain: 'design' },
    work: { domain: 'work' },
    wiki: { domain: 'wiki', railExpanded: true, platform: 'mac' },
    palette: { domain: 'work', palette: 'open', ret: { label: 'Social · Overview' } },
    'palette-search': { domain: 'design', palette: 'open', query: 'comp' },
    settings: { domain: 'wiki', settings: true, settingsCat: 'overview' },
    appearance: { domain: 'design', settings: true, settingsCat: 'appearance' },
    updates: { domain: 'work', settings: true, settingsCat: 'updates' },
    onboarding: { domain: 'social', gsOpen: true },
    collapsed: { domain: 'design', designSec: 'review/canvas', sideCollapsed: true, peek: true },
    chords: { domain: 'work', chords: true },
    narrow: { domain: 'work' },
    'narrow-flyout': { domain: 'work', flyout: true },
    social: { domain: 'social' },
    'palette-none': { domain: 'work', palette: 'open', query: 'tidal ferns' },
    states: { domain: 'work', popover: 'sources', offline: 'work', ret: { label: 'Wiki · Pricing a market stall' } },
  };
  const ALIAS = { 'shell-design': 'design', 'shell-social': 'social', 'shell-work': 'work', 'shell-narrow': 'narrow', 'settings-overview': 'settings', 'settings-appearance': 'appearance', 'getting-started': 'onboarding', panels: 'collapsed' };
  const MAC = () => S.platform === 'mac';
  const MOD = () => (MAC() ? '⌘' : 'Ctrl');
  const SHIFT = () => (MAC() ? '⇧' : 'Shift');
  const KG = { '⌘': ['Command', '<path d="M9 9V6.5A2.5 2.5 0 1 0 6.5 9H9Zm0 0v6m0-6h6m-6 6H6.5A2.5 2.5 0 1 0 9 17.5V15Zm0 0h6m0 0v2.5a2.5 2.5 0 1 0 2.5-2.5H15Zm0 0V9m0 0h2.5A2.5 2.5 0 1 0 15 6.5V9Z"/>'],
    '⇧': ['Shift', '<path d="M12 4.5 4.5 12h4v7h7v-7h4Z"/>'], '⌥': ['Option', '<path d="M4 6.5h5l6 11h5M14 6.5h6"/>'], '↵': ['Return', '<path d="M19 5v6.5a3 3 0 0 1-3 3H6M9.5 11 6 14.5 9.5 18"/>'] };
  const cap = x => (KG[x] ? `<svg class="qf-kg" viewBox="0 0 24 24" role="img" aria-label="${KG[x][0]}">${KG[x][1]}</svg>` : x);
  const kbd = (...k) => `<span class="qf-keys">${k.map(x => `<kbd class="qf-kbd">${cap(x)}</kbd>`).join('')}</span>`;

  /* ------------------------------------------------------------------ title bar */
  let lastCrumbs = [];
  function crumbSegments() {
    if (S.settings) { const f = findItem('settings', S.settingsCat); return [{ label: 'Settings', icon: 'settings' }, { label: f.item.label }]; }
    const d = S.domain; const f = findItem(d, S.sec[d]); const segs = [{ label: DL[d], icon: d, crumb: 'domain' }];
    if (d === 'design' && f && f.group.label !== f.item.label) segs.push({ label: f.group.label, crumb: 'area' });
    if (f) segs.push({ label: f.item.label, crumb: 'section' });
    if (f && f.item.children) { const v = f.item.children.find(c => c[0] === S.view[f.item.id]); if (v) segs.push({ label: v[1] }); }
    return segs;
  }
  function titlebarHTML() {
    const segs = crumbSegments(); const shown = S.narrow ? segs.slice(0, 1) : segs;
    const labels = shown.map(s => s.label);
    const crumbs = shown.map((s, i) => {
      const last = i === shown.length - 1; const icon = i === 0 ? ic(s.icon || 'design') : '';
      const roll = lastCrumbs[i] !== labels[i] && lastCrumbs.length ? ' qf-roll' : '';
      return (i ? `<svg class="qf-crumb-sep" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">${P.chevR}</svg>` : '')
        + `<button type="button" class="qf-crumb" ${last ? 'aria-current="location"' : ''} data-crumb="${s.crumb || ''}">${icon}<span class="${roll.trim()}">${s.label}</span></button>`;
    }).join('');
    lastCrumbs = labels;
    const ret = S.settings ? { label: DL[S.domain] } : S.ret;
    const start = MAC() ? '<div class="qf-traffic" aria-hidden="true"><i></i><i></i><i></i></div>' : '<div class="qf-brand"><span class="qf-mark" aria-label="HQ">HQ</span></div>';
    const retHTML = ret ? `<button type="button" class="qf-return" data-act="back" aria-keyshortcuts="${MAC() ? 'Meta+[' : 'Alt+ArrowLeft'}">${ic('chevL', 'qf-ic--sm')}<span>Back to ${ret.label}</span></button>` : '';
    const caption = S.platform === 'win' ? `<div class="qf-caption" aria-hidden="true"><span><svg viewBox="0 0 10 10"><path d="M0 5h10"/></svg></span><span><svg viewBox="0 0 10 10"><rect x=".5" y=".5" width="9" height="9"/></svg></span><span><svg viewBox="0 0 10 10"><path d="M0 0l10 10M10 0 0 10"/></svg></span></div>` : '';
    return `<div class="qf-tb-start">${start}${retHTML}<nav class="qf-crumbs" aria-label="Location">${crumbs}</nav></div>
      <button type="button" class="qf-search" data-act="search" aria-haspopup="dialog" aria-keyshortcuts="${MAC() ? 'Meta+K' : 'Control+K'}">${ic('search', 'qf-ic--sm')}<span>Search or jump to…</span>${kbd(MOD(), 'K')}</button>
      <div class="qf-tb-end">${caption}</div>`;
  }

  /* ------------------------------------------------------------------ rail */
  const RING_C = 2 * Math.PI * 7.5;
  function ring(done, total, big) {
    const off = RING_C * (1 - done / total);
    return `<svg class="qf-ring" viewBox="0 0 20 20" aria-hidden="true" ${big ? 'style="width:28px;height:28px"' : ''}><circle class="t" cx="10" cy="10" r="7.5"/><circle class="p" cx="10" cy="10" r="7.5" stroke-dasharray="${RING_C.toFixed(2)}" stroke-dashoffset="${off.toFixed(2)}"/><text x="10" y="12.6" text-anchor="middle">${done}</text></svg>`;
  }
  function pips() { return `<span class="qf-pips" aria-hidden="true">${['social', 'work', 'wiki'].map(s => `<span class="qf-st qf-st--${SOURCES[s].tone}">${shape(SOURCES[s].shape)}</span>`).join('')}</span>`; }
  function railHTML() {
    const cur = S.settings ? 'settings' : S.domain;
    const items = DOMAINS.map((d, i) => {
      const src = SOURCES[d.id]; const loud = src.tone === 'info' || src.tone === 'warn' || src.tone === 'bad';
      const pip = loud ? `<span class="qf-pip"><span class="qf-st qf-st--${src.tone}">${shape(src.shape)}</span></span>` : '';
      const trail = loud ? `<span class="qf-st qf-st--${src.tone}">${shape(src.shape)}<span>${src.word}</span></span>` : (src.shape === 'ring' ? '<span>Sample</span>' : '');
      return `<button type="button" class="qf-ri" data-domain="${d.id}" ${cur === d.id ? 'aria-current="page"' : ''} tabindex="${cur === d.id || (cur === 'settings' && i === 0) ? 0 : -1}" aria-keyshortcuts="${MAC() ? 'Meta' : 'Control'}+${i + 1}" ${loud ? `aria-description="${src.word}"` : ''} data-tip="${d.label}" data-tipkeys="${MOD()} ${i + 1}">
        <span class="qf-ri-icon">${ic(d.id)}${pip}</span><span class="qf-ri-label">${d.label}</span><span class="qf-ri-trail">${S.railExpanded ? trail : ''}${kbd(MOD(), String(i + 1))}</span></button>`;
    }).join('');
    const doneN = S.gs.done.length;
    const gs = S.gs.visible ? `<button type="button" class="qf-rf" data-act="gs" aria-expanded="${S.gs.open}" aria-label="Getting started, ${doneN} of 5 done" data-tip="Getting started · ${doneN} of 5">${ring(doneN, 5)}<span class="qf-rf-label">Getting started</span><span class="qf-rf-trail">${doneN} of 5</span></button>` : '';
    const apIcon = S.appearance === 'system' ? 'system' : S.appearance;
    return `<span class="qf-rail-pill" aria-hidden="true"></span>
      <nav aria-label="Domains">${items}</nav>
      <div class="qf-rail-foot">
        ${gs}
        <button type="button" class="qf-rf" data-act="sources" aria-expanded="${S.popover === 'sources'}" aria-label="Data sources: Social sample data; Work sample data; Wiki indexing" data-tip="Sources · 2 sample · 1 indexing"><span class="qf-rf-compact">${pips()}</span>${ic('source', 'qf-rf-exp')}<span class="qf-rf-label">Sources</span><span class="qf-rf-trail">${pips()}</span></button>
        <button type="button" class="qf-rf" data-act="appearance" aria-expanded="${S.popover === 'appearance'}" aria-label="Appearance: ${S.appearance}" data-tip="Appearance · System">${ic(apIcon)}<span class="qf-rf-label">Appearance</span><span class="qf-rf-trail">${S.appearance === 'system' ? 'System' : DL[S.appearance] || S.appearance}</span></button>
        <button type="button" class="qf-rf" data-act="settings" ${S.settings ? 'aria-current="page"' : ''} aria-label="Settings" aria-keyshortcuts="${MAC() ? 'Meta' : 'Control'}+," data-tip="Settings" data-tipkeys="${MOD()} ,">${ic('settings')}<span class="qf-rf-label">Settings</span><span class="qf-rf-trail">${kbd(MOD(), ',')}</span></button>
      </div>`;
  }
  function placeRailPill(animate) {
    const rail = $('.qf-rail'); if (!rail) return;
    const cur = rail.querySelector('[aria-current="page"]'); const pill = rail.querySelector('.qf-rail-pill');
    if (!cur || !pill) return;
    if (!animate) rail.removeAttribute('data-ready');
    pill.getBoundingClientRect();
    const r = rail.getBoundingClientRect(), c = cur.getBoundingClientRect();
    rail.style.setProperty('--pill-x', `${c.left - r.left}px`); rail.style.setProperty('--pill-y', `${c.top - r.top}px`);
    rail.style.setProperty('--pill-w', `${c.width}px`); rail.style.setProperty('--pill-h', `${c.height}px`);
    if (!animate) requestAnimationFrame(() => requestAnimationFrame(() => rail.setAttribute('data-ready', '')));
  }

  /* ------------------------------------------------------------------ sidebar */
  function curSecFor(key) { return key === 'settings' ? S.settingsCat : S.sec[key]; }
  function sideHead(key) {
    const nav = NAV[key];
    const collapse = key === 'settings' ? '' : `<button type="button" class="qf-iconbtn" data-act="collapse" aria-label="Hide sidebar" aria-keyshortcuts="${MAC() ? 'Meta' : 'Control'}+\\" data-tip="Hide sidebar" data-tipkeys="${MOD()} \\">${ic('sidebar')}</button>`;
    if (!nav.scope) return `<div class="qf-side-head"><div class="qf-side-static">${nav.title}</div>${key === 'work' ? '<span class="qf-chip" title="Planner items aren’t project-scoped">All planning</span>' : ''}${collapse}</div>`;
    const tile = nav.scope.tile ? nav.scope.tile : ic(nav.scope.icon);
    return `<div class="qf-side-head"><button type="button" class="qf-scope" aria-haspopup="menu" aria-label="${nav.scope.kind}: ${nav.scope.name}"><span class="qf-scope-tile">${tile}</span><span class="qf-scope-text"><span class="qf-scope-kind">${nav.scope.kind}</span><span class="qf-scope-name">${nav.scope.name}</span></span>${ic('chevUD', 'chev')}</button>${collapse}</div>`;
  }
  function rowsHTML(key) {
    const cur = curSecFor(key);
    return NAV[key].groups.map(g => {
      const items = g.items.map(it => {
        const isCur = it.id === cur; const hasKids = it.children && isCur;
        const lead = it.dot ? shape(it.dot[0], `qf-dot qf-st--${it.dot[1]}`).replace('<svg class="', '<svg style="color:var(--hq-' + (it.dot[1] === 'ok' ? 'success' : 'info') + ')" class="') : ic(it.icon || 'page');
        const trail = (it.count != null ? `<span class="qf-count" aria-label="${it.count} items">${it.count}</span>` : '')
          + (it.tag ? `<span class="qf-tag">${it.tag}</span>` : '')
          + (it.status ? `<span class="qf-st qf-st--info" title="Running">${shape(it.status)}</span>` : '')
          + (it.attn ? `<span class="qf-st qf-st--${it.attn[1] === 'accent' ? 'info' : it.attn[1]}" title="${it.attn[2]}">${shape(it.attn[0], 'qf-attn')}<span class="sr">${it.attn[2]}</span></span>` : '');
        const current = isCur && !hasKids ? 'aria-current="page"' : '';
        let out = `<button type="button" class="qf-row${hasKids ? ' qf-row--contains' : ''}" data-sec="${it.id}" ${current} ${it.disabled ? 'aria-disabled="true"' : ''} ${it.key ? `data-key="${it.key}"` : ''}>${lead}<span class="qf-row-label">${it.label}</span>${trail}</button>`;
        if (hasKids) out += it.children.map(([v, label]) => `<button type="button" class="qf-row qf-row--child" data-view="${v}" data-of="${it.id}" ${S.view[it.id] === v ? 'aria-current="page"' : ''}><span class="qf-row-label">${label}</span></button>`).join('');
        return out;
      }).join('');
      const head = g.label ? `<button type="button" class="qf-group-head" aria-expanded="true" data-group="${g.id}">${g.label}${ic('chevD')}</button>` : '';
      return `<div class="qf-group" role="group" aria-label="${g.label || DL[key] || 'Sections'}">${head}<div class="qf-group-items">${items}</div></div>`;
    }).join('');
  }
  function sideInner(key) {
    return `<div class="qf-side-inner">${sideHead(key)}<div class="qf-side-body"><span class="qf-side-pill" aria-hidden="true"></span><div class="qf-side-groups">${rowsHTML(key)}</div></div></div>`;
  }
  function placeSidePill(animate, scope = document) {
    scope.querySelectorAll('.qf-side-body').forEach(body => {
      const cur = body.querySelector('.qf-row[aria-current="page"]'); const pill = body.querySelector('.qf-side-pill');
      if (!pill) return;
      if (!cur) { body.style.setProperty('--spill-o', '0'); return; }
      if (!animate) body.removeAttribute('data-ready');
      pill.getBoundingClientRect();
      body.style.setProperty('--spill-o', '1');
      body.style.setProperty('--spill-y', `${cur.offsetTop}px`); body.style.setProperty('--spill-h', `${cur.offsetHeight}px`);
      if (!animate) requestAnimationFrame(() => requestAnimationFrame(() => body.setAttribute('data-ready', '')));
    });
  }

  /* ------------------------------------------------------------------ page head */
  function seg(views, sel, of) {
    return `<div class="qf-seg" role="tablist" aria-label="View">${'<span class="qf-seg-thumb" aria-hidden="true"></span>'}${views.map(([v, l]) => `<button type="button" role="tab" data-view="${v}" data-of="${of}" aria-selected="${v === sel}">${l}</button>`).join('')}</div>`;
  }
  function placeSeg(animate) {
    document.querySelectorAll('.qf-seg').forEach(s => {
      const b = s.querySelector('[aria-selected="true"]'); if (!b) return;
      if (!animate) s.removeAttribute('data-ready');
      s.querySelector('.qf-seg-thumb').getBoundingClientRect();
      s.style.setProperty('--seg-x', `${b.offsetLeft - 2}px`); s.style.setProperty('--seg-w', `${b.offsetWidth}px`);
      s.querySelector('.qf-seg-thumb').style.left = '2px';
      if (!animate) requestAnimationFrame(() => requestAnimationFrame(() => s.setAttribute('data-ready', '')));
    });
  }
  function headLead() {
    const f = findItem(S.domain, S.sec[S.domain]);
    if (S.narrow) return `<button type="button" class="qf-trigger" data-act="flyout" aria-expanded="${S.flyout}" aria-haspopup="dialog" aria-label="${DL[S.domain]} navigation, ${f ? f.item.label : ''}">${ic('sidebar')}<span>${f ? f.item.label : DL[S.domain]}</span>${ic('chevD', 'chev')}</button><span class="qf-head-sep"></span>`;
    if (S.sideCollapsed) return `<button type="button" class="qf-iconbtn" data-act="collapse" aria-pressed="false" aria-label="Show sidebar" data-tip="Show sidebar" data-tipkeys="${MOD()} \\">${ic('sidebar')}</button><span class="qf-head-sep"></span>`;
    return '';
  }
  function pageHead() {
    if (S.settings) return '';
    const d = S.domain, sec = S.sec[d], f = findItem(d, sec); const lead = headLead();
    const inspector = `<button type="button" class="qf-iconbtn" data-act="inspector" aria-pressed="${S.inspector}" aria-label="Inspector" data-tip="${S.inspector ? 'Hide' : 'Show'} inspector" data-tipkeys="${MOD()} ${SHIFT()} \\">${ic('inspector')}</button>`;
    let mid = '';
    if (d === 'design') {
      if (f && f.item.children) mid = seg(f.item.children, S.view[sec], sec) + '<span class="qf-spacer"></span>' + (sec === 'review/compare' ? `<button type="button" class="qf-field">v3 <b>Nov 24</b>${ic('chevD')}</button>${ic('swap', 'qf-ic--sm')}<button type="button" class="qf-field">v4 <b>Nov 28</b>${ic('chevD')}</button><span class="qf-head-sep"></span>` : '') + inspector;
      else if (sec === 'review/canvas') mid = `<button type="button" class="qf-btn qf-btn--ghost">${ic('fit', 'qf-ic--sm')}Fit all</button><button type="button" class="qf-field"><b>64%</b>${ic('chevD')}</button><span class="qf-spacer"></span><button type="button" class="qf-btn">${ic('plus', 'qf-ic--sm')}Add item</button><span class="qf-head-sep"></span>${inspector}`;
      else mid = `<span class="qf-head-title">${f ? f.item.label : ''}</span><span class="qf-spacer"></span>${sec === 'projects/projects' ? `<button type="button" class="qf-btn qf-btn--primary">${ic('plus', 'qf-ic--sm')}New project</button><span class="qf-head-sep"></span>` : ''}${inspector}`;
    } else if (d === 'work') {
      const capture = S.narrow ? `<button type="button" class="qf-iconbtn" aria-label="Capture to Inbox" data-key="N">${ic('plus')}</button><button type="button" class="qf-iconbtn" aria-label="Filters">${ic('sliders')}</button>`
        : `<div class="qf-input" style="width:248px" data-key="N">${ic('plus', 'qf-ic--sm')}<span>Capture to Inbox…</span><kbd class="qf-kbd">N</kbd></div><button type="button" class="qf-field">Kind <b>Any</b>${ic('chevD')}</button><button type="button" class="qf-field">Horizon <b>Any</b>${ic('chevD')}</button><button type="button" class="qf-field">Area <b>Any</b>${ic('chevD')}</button>`;
      const wstat = SOURCES.work.tone === 'warn' ? `${st('warn', 'warn', 'Unreachable', true)}<span class="qf-head-note">Showing the copy from 9:12 AM · changes queue until it’s back</span><button type="button" class="qf-link">Retry</button>` : `<span class="qf-chip qf-chip--accent" title="Showing sample data">${shape('ring')}<span>Sample data</span></span>`;
      mid = `${capture}<span class="qf-spacer"></span>${wstat}<button type="button" class="qf-iconbtn" aria-label="Keyboard shortcuts" data-key="?">${ic('keyboard')}</button>`;
    } else if (d === 'social') {
      mid = `<span class="qf-st qf-st--idle">${shape('ring')}<span>Sample data · not set up</span></span><button type="button" class="qf-link" data-act="open-settings-services">Set up</button><span class="qf-spacer"></span><button type="button" class="qf-btn">${ic('calendar', 'qf-ic--sm')}Calendar</button><button type="button" class="qf-btn qf-btn--primary">${ic('plus', 'qf-ic--sm')}New draft</button>`;
    } else if (d === 'wiki') {
      mid = `<button type="button" class="qf-iconbtn" aria-label="Back">${ic('arrowL')}</button><button type="button" class="qf-iconbtn" aria-label="Forward" aria-disabled="true" style="opacity:.45">${ic('arrowR')}</button><div class="qf-input" style="width:min(340px, 40%)" data-key="/">${ic('search', 'qf-ic--sm')}<span>Search the Wiki</span><kbd class="qf-kbd">/</kbd></div><span class="qf-spacer"></span><button type="button" class="qf-iconbtn" aria-label="History">${ic('history')}</button>`;
    }
    return `<header class="qf-head">${lead}${mid}</header>`;
  }

  /* ------------------------------------------------------------------ page bodies (content is deliberately plain) */
  function artwork(variant) {
    const after = variant === 'after';
    return `<svg viewBox="0 0 640 400" role="img" aria-label="Larkspur Tea Co. homepage, ${after ? 'version 4' : 'version 3'}">
      <rect width="640" height="400" fill="#FBF8F2"/><rect width="640" height="44" fill="#FFFFFF"/><rect x="24" y="16" width="88" height="12" rx="3" fill="#2E2A24"/>
      <rect x="400" y="18" width="40" height="8" rx="2" fill="#8A8378"/><rect x="452" y="18" width="40" height="8" rx="2" fill="#8A8378"/><rect x="504" y="18" width="40" height="8" rx="2" fill="#8A8378"/><rect x="560" y="12" width="58" height="20" rx="10" fill="#2F5D50"/>
      ${after
        ? `<rect x="0" y="44" width="640" height="190" fill="#9DB59A"/><circle cx="520" cy="120" r="62" fill="#C9D8C2"/><circle cx="560" cy="170" r="34" fill="#7E9C7B"/><rect x="48" y="96" width="300" height="22" rx="4" fill="#1F2B24"/><rect x="48" y="126" width="230" height="22" rx="4" fill="#1F2B24"/><rect x="48" y="162" width="250" height="9" rx="3" fill="#33473B"/><rect x="48" y="190" width="132" height="30" rx="15" fill="#FBF8F2"/><rect x="62" y="201" width="104" height="8" rx="2" fill="#2F5D50"/>`
        : `<rect x="24" y="72" width="270" height="18" rx="4" fill="#2E2A24"/><rect x="24" y="98" width="210" height="18" rx="4" fill="#2E2A24"/><rect x="24" y="132" width="240" height="8" rx="3" fill="#8A8378"/><rect x="24" y="148" width="200" height="8" rx="3" fill="#8A8378"/><rect x="24" y="174" width="104" height="26" rx="5" fill="#2F5D50"/><rect x="330" y="62" width="286" height="160" rx="8" fill="#A9BFA5"/><circle cx="470" cy="142" r="44" fill="#D3DFCD"/>`}
      ${[0, 1, 2].map(i => `<rect x="${24 + i * 202}" y="254" width="188" height="122" rx="8" fill="#FFFFFF" stroke="#E7E1D6"/><rect x="${36 + i * 202}" y="266" width="164" height="64" rx="5" fill="${['#E9D9C3', '#D9E4D3', '#E6D2CF'][i]}"/><rect x="${36 + i * 202}" y="340" width="110" height="8" rx="2" fill="#2E2A24"/><rect x="${36 + i * 202}" y="356" width="64" height="7" rx="2" fill="#8A8378"/>`).join('')}
    </svg>`;
  }
  function inspectorHTML(extra = '') {
    if (!S.inspector || S.narrow) return '';
    return `<aside class="qf-inspector" aria-label="Inspector"><h2 class="qf-insp-h">Inspector</h2>
      <dl class="qf-facts"><dt>Location</dt><dd>${(() => { const f = findItem('design', S.sec.design); return f ? `${f.group.label} › ${f.item.label}` : ''; })()}</dd><dt>Versions</dt><dd>v3 · Nov 24 → v4 · Nov 28</dd><dt>Viewport</dt><dd>1280 × 800</dd><dt>Captures</dt><dd>Keep their own colours</dd><dt>Chrome state</dt><dd>Saved locally</dd></dl>
      ${extra}
      <h3 class="qf-insp-h">Annotations <span class="qf-count" style="margin-left:4px">3</span></h3>
      <div style="display:grid;gap:8px;margin-bottom:18px">${['Hero headline is two lines shorter', 'Primary button moved into the hero', 'Product cards unchanged'].map((t, i) => `<div style="display:flex;gap:8px;align-items:flex-start;font:var(--hq-type-small)"><span class="qf-chip" style="height:18px;padding:0 6px">${i + 1}</span><span style="color:var(--hq-text-muted)">${t}</span></div>`).join('')}</div>
      <h3 class="qf-insp-h">Selected · After panel</h3>
      <dl class="qf-facts"><dt>Version</dt><dd>v4 · Nov 28, 9:40 AM</dd><dt>Source</dt><dd>Homepage — desktop</dd><dt>Size</dt><dd>1280 × 800 · light page</dd><dt>Changes</dt><dd>2 of 3 regions</dd></dl>
    </aside>`;
  }
  function placeholder(title, sub) {
    return `<div class="qf-pagepad"><h1 class="qf-h1">${title}</h1><p class="qf-sub">${sub}</p><div class="qf-grid2" style="margin-top:20px">${[0, 1, 2, 3].map(() => `<div class="qf-card qf-panel"><div class="qf-skel" style="width:40%"></div><div class="qf-skel" style="margin-top:14px"></div><div class="qf-skel" style="margin-top:8px;width:82%"></div><div class="qf-skel" style="margin-top:8px;width:64%"></div></div>`).join('')}</div></div>`;
  }
  function bodyDesign() {
    const sec = S.sec.design;
    if (sec === 'review/compare') {
      const v = S.view[sec];
      return `<div class="qf-body-row"><div class="qf-main">
        <div class="qf-stage">${v === 'before-after' || v === 'strip' || v === 'matrix' || v === 'swipe'
          ? `<figure class="qf-shot" style="margin:0"><figcaption class="qf-shot-cap"><b>Before</b> v3 · Nov 24 · light page</figcaption><div class="qf-artwork" data-hq-content="captured" style="--hq-content-scheme:light">${artwork('before')}</div></figure>
             <figure class="qf-shot" style="margin:0"><figcaption class="qf-shot-cap"><b>After</b> v4 · Nov 28 · light page</figcaption><div class="qf-artwork" data-hq-content="captured" style="--hq-content-scheme:light">${artwork('after')}</div></figure>` : ''}</div>
        <section class="qf-cmp-more"><div class="qf-cmp-head"><h2>Versions</h2><span>4 captures · Homepage — desktop · pick two to compare</span></div>
          <div class="qf-film" role="listbox" aria-label="Versions" aria-multiselectable="true">${[['v1', 'Nov 10', 'before', ''], ['v2', 'Nov 17', 'before', ''], ['v3', 'Nov 24', 'before', 'Before'], ['v4', 'Nov 28', 'after', 'After']].map(([v, d, a, role]) => `<button type="button" class="qf-film-item" role="option" aria-selected="${role ? 'true' : 'false'}"><span class="qf-artwork" data-hq-content="captured">${artwork(a)}</span><span class="qf-film-cap"><b>${v}</b><span>${d}</span>${role ? `<span class="qf-chip${role === 'After' ? ' qf-chip--accent' : ''}">${role}</span>` : ''}</span></button>`).join('')}</div>
          <div class="qf-cmp-chips"><span class="qf-chip">3 annotations</span><span class="qf-chip">Captured 1280 × 800</span><span class="qf-chip">Light page</span></div></section>
      </div>${inspectorHTML()}</div>`;
    }
    if (sec === 'review/canvas') {
      return `<div class="qf-body-row" style="height:100%"><div class="qf-main"><div class="qf-canvas">
        <div class="qf-artboard" style="left:56px;top:48px;width:420px"><span>Homepage — desktop · v4</span><div class="qf-artwork" data-hq-content="captured">${artwork('after')}</div></div>
        <div class="qf-artboard" style="left:510px;top:48px;width:420px"><span>Homepage — desktop · v3</span><div class="qf-artwork" data-hq-content="captured">${artwork('before')}</div></div>
        <div class="qf-artboard" style="left:56px;top:350px;width:420px"><span>Product page · v2</span><div class="qf-artwork" data-hq-content="captured">${artwork('before')}</div></div>
      </div></div>${inspectorHTML()}</div>`;
    }
    const f = findItem('design', sec);
    return `<div class="qf-body-row"><div class="qf-main">${placeholder(f.item.label, `Larkspur Tea Co. · ${f.group.label}`)}</div>${inspectorHTML()}</div>`;
  }
  function bodyWork() {
    if (S.sec.work !== 'board') { const f = findItem('work', S.sec.work); return placeholder(f.item.label, 'Planner items aren’t project-scoped · showing all planning'); }
    const cols = [
      ['Inbox', 'ring', 'idle', [['Renew the library card', [['Today · 10:30 AM', 'a']]], ['Sort the seed packets', [['Garden', '']]]]],
      ['Considering', 'half', 'warn', [['Draft the spring market stall', [['Exploring', 'a'], ['Later', ''], ['Q2 2027', '']]], ['Sketch next year’s vegetable beds', [['Later', ''], ['Target passed · Nov 21', 'd']]], ['Compost bin build', [['Someday', '']]]]],
      ['Next', 'ok', 'info', [['Learn three bread recipes', [['Want', 's'], ['Soon', ''], ['Wk of Dec 14', 'a']]], ['Sing at the winter fair', [['Want', 's'], ['Now', ''], ['Dec 3 · 6 PM', 'a']]], ['Return the seed-swap tray', [['Need', 'w'], ['Overdue · Nov 29', 'd']]]]],
      ['Active', 'ok', 'ok', [['Repaint the garden shed', [['Need', 'w'], ['Now', ''], ['Dec 4', '']]], ['Finish the patchwork quilt', [['Want', 's'], ['Feb 2027', 'a']]]]],
    ];
    const pad = S.narrow ? '16px 16px 24px' : '22px 28px 32px';
    return `<div style="padding:${pad}"><h1 class="qf-h1">Status board</h1><p class="qf-sub"><b style="color:var(--hq-text)">14 cards</b> · Planner items aren’t project-scoped</p>
      <div class="qf-board" ${S.narrow ? 'style="grid-template-columns:repeat(4,232px)"' : ''}>${cols.map(([t, sh, tone, cards]) => `<section class="qf-col"><div class="qf-col-h"><span class="qf-st qf-st--${tone}">${shape(sh)}</span>${t}<span class="qf-count">${cards.length}</span></div>
        ${cards.map(([title, meta]) => `<article class="qf-wcard"><h4>${title}</h4><div class="qf-meta">${meta.map(([m, k]) => `<span class="qf-pill${k ? ' qf-pill--' + k : ''}">${m}</span>`).join('')}</div></article>`).join('')}</section>`).join('')}</div></div>`;
  }
  function bodySocial() {
    if (S.sec.social !== 'overview') { const f = findItem('social', S.sec.social); return placeholder(f.item.label, 'All brands · sample data'); }
    return `<div class="qf-pagepad"><h1 class="qf-h1">Overview</h1><p class="qf-sub">All brands · showing sample data kept in this window</p>
      <div class="qf-card" style="margin-top:18px;display:grid;grid-template-columns:repeat(4,1fr)">${[['Analysis', 'ok', 'ok', 'Available', 'on material you supply'], ['Drafts & calendar', 'ok', 'ok', 'Available', 'editorial dates only'], ['Live collection', 'none', 'idle', 'Not available', 'HQ collects nothing'], ['Accounts & posting', 'none', 'idle', 'Not available', 'nothing is posted']].map(([h, s, t, w, d], i) => `<div style="padding:12px 16px;${i ? 'border-left:1px solid var(--hq-border)' : ''}"><div style="font:var(--hq-type-label);color:var(--hq-text-muted)">${h}</div><div style="margin-top:4px">${st(s, t, w, true)} <span style="font:var(--hq-type-small);color:var(--hq-text-subtle)">${d}</span></div></div>`).join('')}</div>
      <div class="qf-grid2" style="margin-top:14px">
        <section class="qf-card qf-panel"><h3>Upcoming</h3>${[['Neighborhood tea open day', 'Mon 2 Dec · General'], ['Bean blend tasting notes', 'Sat 7 Dec · LinkedIn'], ['Winter menu teaser', 'Thu 12 Dec · Newsletter']].map(([a, b]) => `<div class="qf-listrow">${ic('calendar')}<div>${a}<small>${b}</small></div></div>`).join('')}</section>
        <section class="qf-card qf-panel"><h3>Needs attention <span class="qf-count" style="margin-left:6px">2</span></h3>${[['SEO workbench', 'Oct 17 · Packet 1 has no sources', 'bad', 'bad', 'Failed'], ['Reddit opportunities', 'Oct 16 · Service restarted before completion', 'half', 'warn', 'Interrupted']].map(([a, b, s, t, w]) => `<div class="qf-listrow">${ic('flask')}<div style="flex:1">${a}<small>${b}</small></div>${st(s, t, w, true)}</div>`).join('')}</section>
      </div></div>`;
  }
  function bodyWiki() {
    if (S.sec.wiki !== 'home') { const f = findItem('wiki', S.sec.wiki); return placeholder(f.item.label, 'Local Wiki'); }
    return `<div class="qf-pagepad" style="max-width:1080px"><h1 class="qf-h1">Wiki</h1><p class="qf-sub">Read and search BusinessLessons and App Development.</p>
      <div class="qf-grid2" style="margin-top:18px">${[['BusinessLessons', 'ok', 'ok', 'Ready', '9 pages', 'e99bfc7661f6'], ['App Development', 'arc', 'info', 'Indexing', '4 pages', 'ace8ea6957b9']].map(([n, s, t, w, p, h]) => `<section class="qf-card qf-panel"><div style="display:flex;align-items:center;justify-content:space-between"><h3 style="margin:0">${n}</h3>${st(s, t, w, true)}</div><p style="margin:8px 0 12px;color:var(--hq-text-muted);font:var(--hq-type-small)"><b style="color:var(--hq-text)">${p}</b> · Updated 11 months ago · <span class="qf-mono" style="font-size:11px">${h}</span></p><div style="display:flex;gap:8px"><button type="button" class="qf-btn qf-btn--primary">${ic('tag', 'qf-ic--sm')}Browse topics</button><button type="button" class="qf-btn">Details${ic('chevD', 'qf-ic--sm')}</button></div></section>`).join('')}</div>
      <section class="qf-card qf-panel" style="margin-top:14px"><h3>Recently read</h3>${[['Pricing a market stall', 'BusinessLessons · pricing'], ['Component checklist', 'BusinessLessons · guides'], ['Release checklist', 'App Development · setup']].map(([a, b]) => `<div class="qf-listrow">${ic('page')}<div>${a}<small>${b}</small></div></div>`).join('')}</section></div>`;
  }

  /* ------------------------------------------------------------------ settings */
  function setRow(icon, title, status, detail, meta, action) {
    return `<div class="qf-srow"><span class="qf-srow-icon">${ic(icon)}</span><div class="qf-srow-main"><div class="qf-srow-title">${title}${status}</div><div class="qf-srow-detail">${detail}</div></div>${meta ? `<span class="qf-srow-meta">${meta}</span>` : ''}${action}</div>`;
  }
  function settingsBody() {
    const cat = S.settingsCat;
    if (cat === 'overview' || cat === 'services' || cat === 'wiki' || cat === 'projects') {
      return `<div class="qf-set"><div class="qf-set-head"><div><h2>Data sources</h2><p>Where HQ gets its data. Each source shows its health and the setting that fixes it. These are data sources, not device or environment connections.</p></div><button type="button" class="qf-btn">${ic('refresh', 'qf-ic--sm')}Recheck all</button></div>
        <div style="display:flex;gap:16px;align-items:center;margin:-4px 0 12px;font:var(--hq-type-small);color:var(--hq-text-muted)">${st('ring', 'idle', '2 using sample data')}${st('arc', 'info', '1 indexing')}${st('ring', 'idle', '2 not set up')}<span style="margin-left:auto;color:var(--hq-text-subtle)">Checked 2 minutes ago</span></div>
        <div class="qf-group-panel">
          ${setRow('social', 'Social', st('ring', 'idle', 'Sample data · not set up'), 'Showing sample data kept in this window. Add an address to use the Social service.', '', '<button type="button" class="qf-btn qf-btn--sm">Set up</button>')}
          ${setRow('work', 'Work', st('ring', 'idle', 'Sample data · not set up'), 'Showing sample data kept in this window. Add an address to use the Work service.', '', '<button type="button" class="qf-btn qf-btn--sm">Set up</button>')}
          ${setRow('wiki', 'Local Wiki', st('arc', 'info', 'Indexing'), 'Building the search index for App Development. This updates when it finishes.', '2 of 3 steps', '<button type="button" class="qf-btn qf-btn--sm">Manage</button>')}
          ${setRow('folder', 'Project sources', st('ring', 'idle', 'Not set up'), 'Enroll a local projects folder, a gallery, or Jones projects.', '', '<button type="button" class="qf-btn qf-btn--sm">Set up</button>')}
          ${setRow('note', 'Jones requests', st('ring', 'idle', 'Not set up'), 'Save a Jones connection to prepare change requests.', '', '<button type="button" class="qf-btn qf-btn--sm">Set up</button>')}
        </div>
        <p style="margin:10px 2px 0;font:var(--hq-type-small);color:var(--hq-text-subtle)">Opening this page runs no checks. Recheck all reads each source once.</p>
        <section class="qf-set-sec"><h3>App</h3><div class="qf-group-panel">
          ${setRow('palette', 'Appearance', '', `System · ${THEME === 'dark' ? 'dark' : 'light'} right now · Warm Graphite when dark`, '', '<button type="button" class="qf-btn qf-btn--sm" data-sec="appearance">Change</button>')}
          ${setRow('import', 'Updates', '<span class="qf-chip qf-chip--accent">HQ 0.15.0 available</span>', 'HQ 0.14.2 installed · Stable channel · checked today, 9:41 AM EST', '', '<button type="button" class="qf-btn qf-btn--sm" data-sec="updates">Review</button>')}
        </div></section></div>`;
    }
    if (cat === 'appearance') {
      const pal = PRESETS[S.paletteId];
      const tileArt = (c, split) => {
        const part = col => `<i style="background:${col.canvas}"></i><i style="background:${col.nav};border-left:1px solid ${col.border}"><b style="background:${col.selected};margin:8px 4px 0;height:6px;border-radius:2px;display:block"></b><b style="background:${col.border};margin:5px 4px 0;height:4px;border-radius:2px;display:block"></b></i><i style="background:${col.surface};border-left:1px solid ${col.border};padding:10px 8px"><b style="display:block;height:5px;width:60%;background:${col.text};border-radius:2px;opacity:.85"></b><b style="display:block;height:4px;width:80%;margin-top:6px;background:${col.border};border-radius:2px"></b><b style="display:block;height:10px;width:34px;margin-top:9px;background:${col.accent};border-radius:3px"></b></i>`;
        if (!split) return `<span class="qf-tile-art">${part(c)}</span>`;
        return `<span class="qf-tile-art" style="position:relative">${part(LIGHT)}<span style="position:absolute;inset:0;clip-path:polygon(62% 0,100% 0,100% 100%,38% 100%);display:grid;grid-template-columns:22px 38px 1fr">${part(pal.c)}</span></span>`;
      };
      const D = pal.c;
      const role = (label, hex, against, againstLabel) => {
        const r = ratio(hex, against); const ok = r >= 4.5;
        return `<div class="qf-role"><span class="qf-role-sw" style="background:${hex}"></span><span>${label}</span><span class="qf-hex">${hex}</span><span class="qf-ratio" title="${againstLabel}"><span class="qf-st qf-st--${ok ? 'ok' : 'warn'}">${shape(ok ? 'ok' : 'warn')}</span>${r.toFixed(1)} : 1 ${r >= 7 ? 'AAA' : ok ? 'AA' : 'Low'}</span><button type="button" class="qf-btn qf-btn--ghost qf-btn--sm" style="visibility:${label === 'Primary button' ? 'visible' : 'hidden'}">Reset</button></div>`;
      };
      return `<div class="qf-set"><div class="qf-set-head"><div><h2>Appearance</h2><p>Choose how HQ looks. Captured artwork, previews and exports keep their own colours.</p></div></div>
        <section class="qf-set-sec"><h3>Theme</h3><div class="qf-tiles" role="radiogroup" aria-label="Color theme">
          <button type="button" class="qf-tile" role="radio" aria-checked="false">${tileArt(LIGHT)}Light</button>
          <button type="button" class="qf-tile" role="radio" aria-checked="false">${tileArt(D)}Dark</button>
          <button type="button" class="qf-tile" role="radio" aria-checked="true">${tileArt(D, true)}System<small>Following your device: ${THEME === 'dark' ? 'Dark' : 'Light'}</small></button></div></section>
        <section class="qf-set-sec"><h3>Dark palette</h3><p>Used whenever HQ is dark. Each palette keeps the same controls; only colour changes.</p>
          <div class="qf-palettes" role="radiogroup" aria-label="Dark palette">${Object.entries(PRESETS).map(([id, p]) => `<button type="button" class="qf-pcard" role="radio" aria-checked="${id === S.paletteId}" data-palette="${id}"><span class="qf-pmini" style="background:${p.c.canvas}"><i style="background:${p.c.canvas}"></i><i style="background:${p.c.canvas}"></i><i style="background:${p.c.nav};border-left:1px solid ${p.c.border}"><b style="background:${p.c.selected}"></b><b style="background:${p.c.border}"></b></i><i style="background:${p.c.surface};border-left:1px solid ${p.c.border}"><b style="background:${p.c.text};width:50%;opacity:.85"></b><b style="background:${p.c.accent};width:30%;height:8px"></b></i></span><span>${p.name}${id === 'graphite' ? ' <span class="qf-chip" style="height:16px;margin-left:4px">Default</span>' : ''}<small>${p.description}</small></span></button>`).join('')}</div></section>
        <section class="qf-set-sec"><h3>Motion</h3><p>Reduced makes every change instant; spinners hold still and their words carry the state.</p>
          <div class="qf-seg" role="tablist" aria-label="Motion"><span class="qf-seg-thumb"></span><button type="button" role="tab" aria-selected="true">Follow system</button><button type="button" role="tab" aria-selected="false">Full</button><button type="button" role="tab" aria-selected="false">Reduced</button></div></section>
        <section class="qf-set-sec"><div class="qf-group-panel"><button type="button" class="qf-disclosure" aria-expanded="true">${ic('chevR')}Customize ${pal.name}<span class="qf-chip" style="margin-left:auto">1 edited</span></button>
          <div class="qf-sub-h">Backgrounds</div><div class="qf-roles">${role('Window background', D.canvas, D.text, 'Text on window background')}${role('Navigation', D.nav, D.text, 'Text on navigation')}${role('Working surface', D.surface, D.text, 'Text on working surface')}${role('Panels and cards', D.raised, D.text, 'Text on panels')}</div>
          <div class="qf-sub-h">Buttons and accent</div><div class="qf-roles">${role('Primary button', D.accent, D.onAccent, 'Button text on primary')}${role('Secondary button', D.control, D.text, 'Text on secondary')}</div>
        </div></section></div>`;
    }
    if (cat === 'updates') {
      return `<div class="qf-set"><div class="qf-set-head"><div><h2>Updates</h2><p>Prepare an update without closing what you’re working on. Nothing installs until you accept it.</p></div><button type="button" class="qf-btn">${ic('refresh', 'qf-ic--sm')}Check for updates</button></div>
        <div class="qf-group-panel"><dl class="qf-idgrid"><dt>Installed</dt><dd><b>HQ 0.14.2</b></dd><dt>Source revision</dt><dd class="qf-mono">4c1e9a7b2d0f63e8a1b5c47d9e2f80a6b3c1d5e7</dd><dt>Channel</dt><dd>Stable</dd><dt>Last checked</dt><dd>Today, 9:41 AM EST</dd></dl></div>
        <section class="qf-set-sec"><h3>Available update</h3><div class="qf-group-panel" style="padding:14px 16px">
          <div style="display:flex;align-items:center;gap:10px"><span class="qf-srow-icon">${ic('import')}</span><div style="flex:1"><div class="qf-srow-title">HQ 0.15.0 <span class="qf-chip qf-chip--accent">${shape('arc')}Downloading</span></div><div class="qf-srow-detail">84.0 MB · published Nov 28, 2026 · signed by the HQ release key</div></div><button type="button" class="qf-btn">Cancel download</button></div>
          <div class="qf-progress" style="margin-top:14px;--p:62%" role="progressbar" aria-valuenow="62" aria-valuemin="0" aria-valuemax="100" aria-label="Download progress"><i></i></div>
          <div style="display:flex;justify-content:space-between;margin-top:6px;font:var(--hq-type-small);color:var(--hq-text-muted)"><span>52.1 MB of 84.0 MB</span><span>About 20 seconds left</span></div>
          <p style="margin:12px 0 0;font:var(--hq-type-small);color:var(--hq-text-subtle)">After it’s verified you can schedule it for the next launch. Your current session stays open.</p></div></section>
        <section class="qf-set-sec"><h3>Preferences</h3><div class="qf-group-panel"><div class="qf-srow" style="min-height:48px"><span class="qf-check"><span class="qf-box" data-on><svg viewBox="0 0 16 16"><path d="m4 8.5 2.5 2.5L12 5.5"/></svg></span>Check for updates automatically</span></div><div class="qf-srow" style="min-height:48px"><span class="qf-check"><span class="qf-box"></span>Download updates in the background</span></div></div></section></div>`;
    }
    return placeholder('Settings', '');
  }

  function pageBody() {
    if (S.settings) return settingsBody();
    return { design: bodyDesign, work: bodyWork, social: bodySocial, wiki: bodyWiki }[S.domain]();
  }

  /* ------------------------------------------------------------------ command palette */
  const PLACES = []; const ACTIONS = []; const RECORDS = [];
  function buildIndex() {
    PLACES.length = 0; ACTIONS.length = 0; RECORDS.length = 0;
    for (const d of ['design', 'social', 'work', 'wiki']) {
      PLACES.push({ kind: 'place', domain: d, title: DL[d], detail: 'Domain', icon: d, keys: [MOD(), String(DOMAINS.findIndex(x => x.id === d) + 1)], go: { domain: d } });
      for (const g of NAV[d].groups) for (const it of g.items) {
        if (it.disabled) continue;
        const path = [DL[d], d === 'design' ? g.label : null].filter(Boolean).join(' › ');
        PLACES.push({ kind: 'place', domain: d, title: it.label, detail: path, icon: it.icon || 'page', go: { domain: d, sec: it.id } });
        if (it.children) for (const [v, l] of it.children) PLACES.push({ kind: 'place', domain: d, title: `${it.label} · ${l}`, detail: `${path} › ${it.label}`, icon: it.icon, go: { domain: d, sec: it.id, view: v } });
      }
    }
    for (const g of NAV.settings.groups) for (const it of g.items) PLACES.push({ kind: 'place', domain: 'settings', title: it.label, detail: 'Settings', icon: it.icon, go: { settings: it.id } });
    ACTIONS.push(
      { kind: 'action', domain: 'design', title: 'New project…', detail: 'Design', icon: 'plus' },
      { kind: 'action', domain: 'design', title: 'Compare versions…', detail: 'Design · Review', icon: 'compare' },
      { kind: 'action', domain: 'design', title: 'Compose request from annotations', detail: 'Design · Requests', icon: 'inbox' },
      { kind: 'action', domain: 'design', title: 'Switch project…', detail: 'Design · Larkspur Tea Co.', icon: 'folder' },
      { kind: 'action', domain: 'design', title: 'Hide inspector', detail: 'Design · View', icon: 'inspector', keys: [MOD(), SHIFT(), '\\'] },
      { kind: 'action', domain: 'work', title: 'Capture to Inbox', detail: 'Work', icon: 'plus', keys: ['N'] },
      { kind: 'action', domain: 'work', title: 'New card…', detail: 'Work · Status board', icon: 'card' },
      { kind: 'action', domain: 'work', title: 'Plan this week', detail: 'Work · Boards', icon: 'week' },
      { kind: 'action', domain: 'social', title: 'New draft', detail: 'Social', icon: 'draft' },
      { kind: 'action', domain: 'social', title: 'Run a workbench…', detail: 'Social · Workbenches', icon: 'flask' },
      { kind: 'action', domain: 'wiki', title: 'Search the Wiki', detail: 'Wiki', icon: 'search', keys: ['/'] },
      { kind: 'action', domain: 'wiki', title: 'Reindex App Development', detail: 'Wiki · Repositories', icon: 'refresh' },
      { kind: 'action', domain: 'any', title: 'Toggle sidebar', detail: 'View', icon: 'sidebar', keys: [MOD(), '\\'] },
      { kind: 'action', domain: 'any', title: 'Dark appearance', detail: 'Appearance', icon: 'dark' },
      { kind: 'action', domain: 'any', title: 'Light appearance', detail: 'Appearance', icon: 'light' },
      { kind: 'action', domain: 'any', title: 'Follow system appearance', detail: 'Appearance · Current', icon: 'system' },
      { kind: 'action', domain: 'any', title: 'Recheck data sources', detail: 'Settings · Data sources', icon: 'refresh' },
      { kind: 'action', domain: 'any', title: 'Show getting started', detail: 'Help', icon: 'flag' },
    );
    RECORDS.push(
      { kind: 'record', domain: 'wiki', title: 'Component checklist', detail: 'BusinessLessons · guides', snip: 'Keep a component checklist for every stall layout so nothing is forgotten on market day.', icon: 'page' },
      { kind: 'record', domain: 'wiki', title: 'Competitor price notes', detail: 'BusinessLessons · pricing', snip: 'Three nearby stalls price loose-leaf by the 50 g scoop; one bundles a tin.', icon: 'page' },
      { kind: 'record', domain: 'wiki', title: 'Composing release notes', detail: 'App Development · setup', snip: 'Write the note for the person updating, not for the person who built it.', icon: 'page' },
      { kind: 'record', domain: 'wiki', title: 'Pricing a market stall', detail: 'BusinessLessons · pricing', snip: 'Start from the cost of one hour at the stall.', icon: 'page' },
      { kind: 'record', domain: 'work', title: 'Compost bin build', detail: 'Work › Considering · Someday', icon: 'card' },
      { kind: 'record', domain: 'work', title: 'Repaint the garden shed', detail: 'Work › Active · Dec 4', icon: 'card' },
      { kind: 'record', domain: 'social', title: 'Spring market stall — complete set', detail: 'Social › Library · 6 images', icon: 'library' },
      { kind: 'record', domain: 'social', title: 'Bean blend tasting notes', detail: 'Social › Library · draft', icon: 'draft' },
      { kind: 'record', domain: 'design', title: 'Checkout component sheet', detail: 'Design › References · Larkspur Tea Co.', icon: 'link' },
      { kind: 'record', domain: 'design', title: 'Atlas Weekend Market', detail: 'Design › Projects', icon: 'folder' },
    );
  }
  const RECENT = [
    { kind: 'record', domain: 'work', title: 'Repaint the garden shed', detail: 'Work › Active', icon: 'work', when: '4 min' },
    { kind: 'record', domain: 'wiki', title: 'Pricing a market stall', detail: 'Wiki › BusinessLessons', icon: 'wiki', when: '12 min' },
    { kind: 'place', domain: 'design', title: 'Compare · Before / after', detail: 'Design › Larkspur Tea Co.', icon: 'design', when: '1 hr', go: { domain: 'design', sec: 'review/compare', view: 'before-after' } },
    { kind: 'record', domain: 'social', title: 'Bean blend tasting notes', detail: 'Social › Library', icon: 'social', when: 'Yesterday' },
  ];
  function hl(text, q) {
    if (!q) return text; const i = text.toLowerCase().indexOf(q.toLowerCase()); if (i < 0) return text;
    return `${text.slice(0, i)}<mark>${text.slice(i, i + q.length)}</mark>${text.slice(i + q.length)}`;
  }
  function score(e, q) {
    const t = e.title.toLowerCase(); q = q.toLowerCase(); if (t.startsWith(q)) return 3; if (t.split(/[\s·—-]+/).some(w => w.startsWith(q))) return 2; if (t.includes(q) || (e.snip || '').toLowerCase().includes(q)) return 1; return 0;
  }
  const FILTERS = [['all', 'All'], ['actions', 'Actions'], ['places', 'Places'], ['wiki', 'Wiki'], ['work', 'Work'], ['social', 'Social'], ['design', 'Design']];
  function paletteGroups() {
    const q = S.query.trim();
    if (!q) {
      const groups = [];
      if (S.ret) groups.push({ label: 'Continue', rows: [{ kind: 'action', title: `Back to ${S.ret.label}`, detail: 'Where you were before following a link', icon: 'corner', keys: MAC() ? ['⌘', '['] : ['Alt', '←'], act: 'back' }] });
      groups.push({ label: 'Recent', rows: RECENT });
      groups.push({ label: `Suggested in ${DL[S.domain]}`, rows: ACTIONS.filter(a => a.domain === S.domain).slice(0, 3) });
      groups.push({ label: 'Go to', rows: [...PLACES.filter(p => p.detail === 'Domain').map(p => ({ ...p, detail: p.domain === S.domain && !S.settings ? 'Current' : '' })), { kind: 'place', title: 'Settings', detail: '', icon: 'settings', keys: [MOD(), ','], go: { settings: 'overview' } }] });
      return { groups, counts: null };
    }
    const area = (S.sec[S.domain] || '').split('/')[0]; const near = e => (e.go && e.go.sec && e.go.sec.split('/')[0] === area ? 0.2 : 0);
    const scored = list => list.map(e => ({ e, s: score(e, q) + (e.domain === S.domain ? 0.4 : 0) + near(e) - e.title.length / 1000 })).filter(x => x.s >= 1).sort((a, b) => b.s - a.s).map(x => x.e);
    const places = scored(PLACES.filter(p => p.detail !== 'Domain' || true)); const actions = scored(ACTIONS); const recs = scored(RECORDS);
    const best = places[0] && score(places[0], q) >= 3 ? places[0] : null;
    const counts = { all: places.length + actions.length + recs.length, actions: actions.length, places: places.length };
    for (const d of ['wiki', 'work', 'social', 'design']) counts[d] = recs.filter(r => r.domain === d).length + (d === 'design' ? places.filter(p => p.domain === 'design').length : 0);
    const groups = [];
    const f = S.filter;
    if (counts.all === 0) {
      const qq = `“${q}”`;
      groups.push({ label: `No matches for ${qq}`, none: true, rows: [
        { kind: 'action', icon: 'wiki', title: `Search Wiki pages for ${qq}`, detail: 'Full text · BusinessLessons, App Development' },
        { kind: 'action', icon: 'plus', title: `Capture ${qq} to Inbox`, detail: 'Work', keys: ['N'] },
        { kind: 'action', icon: 'social', title: `New draft titled ${qq}`, detail: 'Social · Library' },
      ] });
      return { groups, counts, none: true };
    }
    if (f === 'all') {
      if (best) groups.push({ label: 'Best match', rows: [best] });
      if (actions.length) groups.push({ label: 'Actions', rows: actions.slice(0, 3), more: actions.length > 3 ? actions.length - 3 : 0 });
      const rest = places.filter(p => p !== best);
      if (rest.length) groups.push({ label: 'Places', rows: rest.slice(0, 3), more: rest.length > 3 ? rest.length - 3 : 0, moreFilter: 'places' });
      for (const d of ['wiki', 'work', 'social', 'design']) { const r = recs.filter(x => x.domain === d); if (r.length) groups.push({ label: DL[d], rows: r.slice(0, 3), more: r.length > 3 ? r.length - 3 : 0 }); }
    } else if (f === 'actions') groups.push({ label: 'Actions', rows: actions });
    else if (f === 'places') groups.push({ label: 'Places', rows: places });
    else groups.push({ label: DL[f], rows: [...places.filter(p => p.domain === f), ...recs.filter(r => r.domain === f)] });
    return { groups, counts };
  }
  function paletteHTML() {
    const { groups, counts, none } = paletteGroups(); const q = S.query.trim(); let i = -1;
    const total = groups.reduce((n, g) => n + g.rows.length, 0); if (S.active >= total) S.active = 0;
    const rows = (none ? `<div class="qf-pal-none" role="status"><b>Nothing in HQ matches “${q}”.</b><span>Searched place names, commands, Work cards, Social drafts, Design references and Wiki page titles. ${st('arc', 'info', 'App Development is still indexing (2 of 3 steps)')}, so its pages may be missing.</span></div>` : '') + groups.map(g => `<div role="group" aria-label="${g.label}"><div class="qf-pal-glabel"><span>${none ? 'Instead' : g.label}</span>${g.more ? `<span>${g.more} more · <kbd class="qf-kbd" style="height:16px">Tab</kbd></span>` : ''}</div>${g.rows.map(r => {
      i++; const sel = i === S.active; const two = !!(r.snip && q);
      const verb = r.kind === 'action' ? 'Run' : r.go && r.go.settings ? 'Open' : r.kind === 'place' ? 'Go' : 'Open';
      const trail = (r.when ? `<span class="qf-when">${r.when}</span>` : '') + (r.keys ? kbd(...r.keys) : '') + `<span class="qf-verb">${verb} ${kbd('↵')}</span>`;
      const dom = r.domain && r.domain !== 'any' && r.domain !== 'settings' && r.kind === 'record' && !two ? '' : '';
      return `<div role="option" id="qf-opt-${i}" class="qf-opt${two ? ' qf-opt--two' : ''}" aria-selected="${sel}" data-opt="${i}"><span class="qf-opt-icon">${ic(r.icon)}</span><span class="qf-opt-main"><span class="qf-opt-title">${hl(r.title, q)}</span>${two ? `<span class="qf-opt-snip">${r.detail} · ${hl(r.snip, q)}</span>` : (r.detail ? `<span class="qf-opt-detail">${r.detail}</span>` : '')}${dom}</span><span class="qf-opt-trail">${trail}</span></div>`;
    }).join('')}</div>`).join('');
    const filters = FILTERS.map(([id, l]) => `<button type="button" class="qf-filter" role="tab" aria-selected="${S.filter === id}" data-filter="${id}">${l}${counts && counts[id] != null ? ` <span class="n">${counts[id]}</span>` : ''}</button>`).join('');
    const input = SCREEN && q ? `<span class="qf-pal-typed">${q}<span class="qf-caret"></span></span>` : `<input id="qf-pal-q" role="combobox" aria-expanded="true" aria-controls="qf-pal-list" aria-activedescendant="qf-opt-${S.active}" aria-label="Search HQ or run a command" placeholder="Search HQ, jump to a place, or run a command…" value="${q}" autocomplete="off" spellcheck="false">`;
    const status = none ? 'No results' : q ? `${counts.all} results` : 'Searches Wiki, Work, Social and Design';
    return `<div class="qf-pal-layer" data-act="pal-scrim"><div class="qf-pal" role="dialog" aria-modal="true" aria-label="Command palette">
      <div class="qf-pal-input">${ic('search')}${input}<kbd class="qf-kbd">Esc</kbd></div>
      <div class="qf-pal-filters" role="tablist" aria-label="Filter results">${filters}</div>
      <div class="qf-pal-list" id="qf-pal-list" role="listbox" aria-label="Commands and results">${rows || '<div style="padding:28px;text-align:center;color:var(--hq-text-muted)">No results. Try a page title, a card, or a command.</div>'}</div>
      <div class="qf-pal-foot"><span class="qf-hint">${kbd('↑', '↓')} Move</span><span class="qf-hint">${kbd('↵')} Open</span><span class="qf-hint">${kbd('Tab')} Filter</span><span class="qf-hint">${kbd('Esc')} Close</span><span class="qf-right">${status}</span></div>
    </div></div>`;
  }

  /* ------------------------------------------------------------------ overlays: getting started, popovers, toast */
  const CHECK = () => [
    ['look-around', 'Take a look around with sample data', 'Fictional examples, kept only for this session', 'Look around'],
    ['connect-work', 'Connect Work (Planner)', 'Work shows sample data until you do', 'Set up'],
    ['connect-social', 'Connect Social', 'Social shows sample data until you do', 'Set up'],
    ['add-wiki', 'Add a Wiki repository', 'App Development is indexing…', 'Manage'],
    ['palette', `Jump anywhere with ${MOD()} K`, 'Search and go to anything', 'Try it'],
  ];
  function gsHTML() {
    const n = S.gs.done.length;
    return `<section class="qf-gs" role="dialog" aria-label="Getting started" aria-modal="false">
      <div class="qf-gs-head"><h2>Welcome to HQ <button type="button" class="qf-iconbtn" data-act="gs" aria-label="Fold into the rail">${ic('x')}</button></h2><p>Design, Social, Work and Wiki in one place. Here’s how to get set up.</p>
        <div class="qf-segbar" aria-hidden="true">${[0, 1, 2, 3, 4].map(k => `<i ${k < n ? 'data-on' : ''}></i>`).join('')}</div><div class="qf-gs-prog"><span>${n} of 5 done</span><span>About 4 minutes left</span></div></div>
      <div class="qf-gs-domains">${DOMAINS.map(d => `<div class="qf-gs-dom">${ic(d.id)}<b>${d.label}</b>${st(SOURCES[d.id].shape, SOURCES[d.id].tone, SOURCES[d.id].word)}</div>`).join('')}</div>
      <div class="qf-gs-list">${CHECK().map(([id, label, hint, act]) => { const done = S.gs.done.includes(id); return `<div class="qf-gs-item" ${done ? 'data-done' : ''}><svg class="qf-tick" viewBox="0 0 18 18" ${done ? 'data-done' : ''} aria-hidden="true"><circle cx="9" cy="9" r="7.5"/><path d="m5.6 9.2 2.3 2.3 4.5-4.6"/></svg><div><b>${label}</b><small>${hint}</small></div>${done ? `<span class="qf-srow-meta">Done</span>` : (id === 'palette' ? `<button type="button" class="qf-btn qf-btn--sm qf-btn--ghost">Try ${kbd(MOD(), 'K')}</button>` : `<button type="button" class="qf-btn qf-btn--sm">${act}${ic('chevR', 'qf-ic--sm')}</button>`)}</div>`; }).join('')}</div>
      <div class="qf-gs-foot"><span>Lives in the rail · reopen from ${MOD()} K</span><button type="button" class="qf-btn qf-btn--ghost qf-btn--sm">Hide for good</button></div></section>`;
  }
  function popoverHTML() {
    if (S.popover === 'sources') {
      return `<div class="qf-pop" data-anchor="sources" role="dialog" aria-label="Data sources" style="width:300px"><div class="qf-pop-h">Data sources</div>
        ${['social', 'work', 'wiki'].map(s => `<button type="button" class="qf-pop-row">${ic(s)}<span style="flex:1">${DL[s]}<small>${st(SOURCES[s].shape, SOURCES[s].tone, SOURCES[s].word)}</small></span>${ic('chevR', 'qf-ic--sm')}</button>`).join('')}
        <div class="qf-pop-foot"><button type="button" class="qf-link">Recheck all</button><button type="button" class="qf-link" data-act="settings">Manage in Settings</button></div></div>`;
    }
    if (S.popover === 'appearance') {
      return `<div class="qf-pop" data-anchor="appearance" role="dialog" aria-label="Appearance" style="width:248px"><div class="qf-pop-h">Appearance</div>
        ${[['light', 'Light'], ['dark', 'Dark'], ['system', 'System']].map(([v, l]) => `<button type="button" class="qf-pop-row" role="menuitemradio" aria-checked="${S.appearance === v}">${ic(v)}<span style="flex:1">${l}${v === 'system' ? `<small>Following your device: ${THEME === 'dark' ? 'Dark' : 'Light'}</small>` : ''}</span></button>`).join('')}
        <div class="qf-pop-h" style="margin-top:4px">Dark palette</div><div class="qf-swatches" role="radiogroup" aria-label="Dark palette">${Object.entries(PRESETS).map(([id, p]) => `<button type="button" class="qf-swatch" role="radio" aria-checked="${id === S.paletteId}" aria-label="${p.name}" title="${p.name}" style="background:linear-gradient(135deg, ${p.c.surface} 0 55%, ${p.c.accent} 55% 100%)"></button>`).join('')}</div>
        <div class="qf-pop-foot"><button type="button" class="qf-link" data-act="appearance-settings">Appearance settings</button></div></div>`;
    }
    return '';
  }

  /* ------------------------------------------------------------------ frame assembly */
  const $ = (s, el = document) => el.querySelector(s);
  let frame;
  function syncFrame() {
    frame.classList.toggle('is-rail-expanded', S.railExpanded);
    frame.classList.toggle('is-side-collapsed', S.sideCollapsed);
    frame.classList.toggle('is-narrow', S.narrow);
    frame.dataset.platform = S.platform;
  }
  function renderTitlebar() { $('.qf-titlebar').innerHTML = titlebarHTML(); }
  function renderRail(animate) { $('.qf-rail').innerHTML = railHTML(); placeRailPill(animate); }
  function sheetHTML() {
    const key = S.settings ? 'settings' : S.domain;
    const showPeek = (S.peek && S.sideCollapsed && !S.narrow) || (S.narrow && S.flyout);
    const peek = showPeek ? `${S.narrow ? '<div class="qf-flyscrim" data-act="flyout"></div>' : ''}<aside class="qf-peek" aria-label="${DL[key]} navigation">${sideInner(key).replace('data-act="collapse" aria-label="Hide sidebar"', S.narrow ? 'data-act="flyout" aria-label="Close navigation"' : 'data-act="collapse" aria-label="Pin sidebar open"').replace(ic('sidebar'), S.narrow ? ic('x') : ic('pin'))}</aside>` : '';
    return `<aside class="qf-side" aria-label="${DL[key]} navigation" ${S.sideCollapsed || S.narrow ? 'inert' : ''}>${sideInner(key)}</aside>
      <div class="qf-split" role="separator" tabindex="0" aria-orientation="vertical" aria-label="Sidebar width" aria-valuemin="184" aria-valuemax="360" aria-valuenow="${S.sideCollapsed ? 0 : 232}" data-act="split"><span class="qf-grip${S.grip ? ' is-shown' : ''}">${ic('chevR')}</span></div>
      <section class="qf-page" aria-label="${DL[key]}">${pageHead()}<div class="qf-body" id="qf-content" tabindex="-1">${pageBody()}</div></section>${peek}`;
  }
  function renderSheet(tr = {}) {
    const sheet = $('.qf-sheet'); sheet.innerHTML = sheetHTML();
    const inner = sheet.querySelector('.qf-side .qf-side-inner');
    if (tr.side && inner) inner.classList.add(tr.side);
    if (tr.page) { const h = sheet.querySelector('.qf-head'); const b = sheet.querySelector('.qf-body'); [h, b].forEach(el => el && el.classList.add(tr.page)); }
    placeSidePill(false, sheet); placeSeg(false);
  }
  function renderOverlays() {
    const o = $('.qf-overlays');
    o.innerHTML = (S.gs.open ? gsHTML() : '') + popoverHTML() + (S.palette ? paletteHTML() : '') + (S.toast ? `<div class="qf-toast" role="status">${S.toast}</div>` : '');
    const pop = o.querySelector('.qf-pop');
    if (pop) { const a = $(`.qf-rail [data-act="${pop.dataset.anchor}"]`); const r = a.getBoundingClientRect(); pop.style.left = `${r.right + 8}px`; pop.style.bottom = `${innerHeight - r.bottom - 2}px`; }
    const gsEl = o.querySelector('.qf-gs'); const ringBtn = $('.qf-rail [data-act="gs"]');
    if (gsEl && ringBtn) gsEl.style.bottom = `${Math.max(10, innerHeight - ringBtn.getBoundingClientRect().bottom)}px`;
    if (S.chords) placeBadges();
    const input = $('#qf-pal-q'); if (input && document.activeElement !== input) { input.focus(); input.setSelectionRange(input.value.length, input.value.length); }
  }
  function placeBadges() {
    const o = $('.qf-overlays'); let i = 0;
    const add = (el, text, where = 'tr') => {
      if (!el) return; const r = el.getBoundingClientRect(); if (!r.width) return;
      const b = document.createElement('span'); b.className = 'qf-badge'; b.innerHTML = text.split(' ').map(cap).join(' '); b.style.setProperty('--i', i++);
      if (where === 'tr') { b.style.left = `${r.right - 4}px`; b.style.top = `${r.top + 2}px`; b.style.translate = '-100% 0'; }
      else if (where === 'icon') { b.style.left = `${r.left + r.width / 2}px`; b.style.top = `${r.top + 6}px`; b.style.translate = '-50% 0'; }
      else if (where === 'c') { b.style.left = `${r.left + r.width / 2}px`; b.style.top = `${r.top + r.height / 2}px`; b.style.translate = '-50% -50%'; }
      else if (where === 'r') { b.style.left = `${r.right - 8}px`; b.style.top = `${r.top + r.height / 2}px`; b.style.translate = '-100% -50%'; }
      o.appendChild(b);
    };
    document.querySelectorAll('.qf-ri').forEach((el, k) => add(el, `${MOD()} ${k + 1}`, S.railExpanded ? 'r' : 'icon'));
    add($('.qf-rf[data-act="settings"]'), `${MOD()} ,`, 'c');
    add($('.qf-search'), `${MOD()} K`, 'r');
    add($('.qf-side [data-act="collapse"]'), `${MOD()} \\`, 'c');
    add($('.qf-return'), MAC() ? '⌘ [' : 'Alt ←', 'r');
    document.querySelectorAll('.qf-side .qf-row[data-key]').forEach(el => add(el, el.dataset.key, 'r'));
    document.querySelectorAll('.qf-head [data-key]').forEach(el => add(el, el.dataset.key, el.classList.contains('qf-iconbtn') ? 'c' : 'r'));
  }

  function mountApp(app) {
    app.innerHTML = '<div class="qf" data-hq-chrome><header class="qf-titlebar" aria-label="HQ window"></header><aside class="qf-rail" aria-label="HQ navigation"></aside><div class="qf-rail-split" aria-hidden="true" data-act="rail-toggle"></div><div class="qf-sheet"></div><div class="qf-overlays"></div></div>';
    frame = $('.qf', app);
    syncFrame(); renderTitlebar(); renderRail(false); renderSheet(); renderOverlays();
  }
  function full(tr) { syncFrame(); renderTitlebar(); renderRail(true); renderSheet(tr); renderOverlays(); }

  /* ------------------------------------------------------------------ actions */
  function switchDomain(d) {
    if (d === S.domain && !S.settings) return;
    const from = S.settings; S.domain = d; S.settings = false; S.ret = null; S.flyout = false; S.popover = null; S.peek = false;
    full({ side: from ? 'qf-shallower-in' : 'qf-swap-in', page: from ? 'qf-fade-in' : 'qf-rise-in' });
  }
  function openSettings(cat) { if (S.settings && !cat) return; S.settings = true; S.settingsCat = cat || S.settingsCat; S.popover = null; S.palette = null; S.flyout = false; full({ side: 'qf-deeper-in', page: 'qf-rise-in' }); }
  function closeSettings() { S.settings = false; full({ side: 'qf-shallower-in', page: 'qf-fade-in' }); }
  function selectSection(id) {
    const key = S.settings ? 'settings' : S.domain; const f = findItem(key, id); if (!f || f.item.disabled) return;
    if (key === 'settings') S.settingsCat = id; else S.sec[S.domain] = id;
    S.flyout = false;
    const body = $('.qf-side .qf-side-body'); const groups = body && body.querySelector('.qf-side-groups');
    if (groups) { groups.innerHTML = rowsHTML(key); placeSidePill(true, $('.qf-side')); }
    const page = $('.qf-page'); page.innerHTML = pageHead() + `<div class="qf-body" id="qf-content" tabindex="-1">${pageBody()}</div>`;
    page.querySelectorAll('.qf-head, .qf-body').forEach(el => el.classList.add('qf-fade-in'));
    placeSeg(false); renderTitlebar(); const peek = $('.qf-peek'); if (peek) { const fly = $('.qf-flyscrim'); peek.remove(); if (fly) fly.remove(); }
    if (S.narrow) renderSheet();
  }
  function selectView(of, v) {
    S.view[of] = v;
    document.querySelectorAll(`.qf-seg [data-of="${of}"]`).forEach(b => b.setAttribute('aria-selected', String(b.dataset.view === v)));
    placeSeg(true);
    const groups = $('.qf-side .qf-side-groups'); if (groups) { groups.innerHTML = rowsHTML(S.domain); placeSidePill(true, $('.qf-side')); }
    const body = $('.qf-body'); body.innerHTML = pageBody(); body.classList.remove('qf-fade-in'); void body.offsetWidth; body.classList.add('qf-fade-in');
    renderTitlebar();
  }
  function closePalette() {
    const layer = $('.qf-pal-layer'); if (!layer) { S.palette = null; return; }
    layer.classList.add('is-leaving'); S.palette = null; S.query = ''; S.filter = 'all'; S.active = 0;
    setTimeout(() => { if (!S.palette) layer.remove(); }, 130);
  }
  function openPalette() { S.palette = 'open'; S.popover = null; S.active = 0; renderOverlays(); }
  function runActive() {
    const { groups } = paletteGroups(); const rows = groups.flatMap(g => g.rows); const r = rows[S.active]; closePalette(); if (!r) return;
    if (r.act === 'back') { S.ret = null; renderTitlebar(); return; }
    if (r.go) {
      if (r.go.settings) return openSettings(r.go.settings);
      if (r.go.domain && r.go.domain !== S.domain) { if (r.go.sec) S.sec[r.go.domain] = r.go.sec; if (r.go.view) S.view[r.go.sec] = r.go.view; return switchDomain(r.go.domain); }
      if (r.go.sec) { if (r.go.view) S.view[r.go.sec] = r.go.view; return selectSection(r.go.sec); }
    }
    toast(`<span class="qf-opt-icon">${ic(r.icon)}</span><div><b>${r.title}</b><small>Prototype: this would run the command.</small></div>`);
  }
  function toast(content) { S.toast = content; renderOverlays(); clearTimeout(toast.t); toast.t = setTimeout(() => { S.toast = null; renderOverlays(); }, 2600); }
  function toggleSide() { S.sideCollapsed = !S.sideCollapsed; S.peek = false; syncFrame(); const page = $('.qf-page'); const head = page.querySelector('.qf-head'); if (head) { const n = document.createElement('div'); n.innerHTML = pageHead(); head.replaceWith(n.firstElementChild); placeSeg(false); } $('.qf-side').toggleAttribute('inert', S.sideCollapsed); $('.qf-split').setAttribute('aria-valuenow', S.sideCollapsed ? '0' : '232'); const pk = $('.qf-peek'); if (pk) pk.remove(); setTimeout(() => placeSidePill(false), 260); }

  function wire() {
    document.addEventListener('click', e => {
      const t = e.target.closest('[data-domain],[data-sec],[data-view],[data-act],[data-filter],[data-opt],[data-group],[data-palette],[data-crumb]');
      if (!t) { if (S.popover && !e.target.closest('.qf-pop')) { S.popover = null; renderOverlays(); renderRail(false); } return; }
      if (t.dataset.domain) return switchDomain(t.dataset.domain);
      if (t.dataset.view) return selectView(t.dataset.of, t.dataset.view);
      if (t.dataset.sec) return selectSection(t.dataset.sec);
      if (t.dataset.filter) { S.filter = t.dataset.filter; S.active = 0; return renderOverlays(); }
      if (t.dataset.opt) { S.active = Number(t.dataset.opt); return runActive(); }
      if (t.dataset.palette) { S.paletteId = t.dataset.palette; html.dataset.palette = S.paletteId; const pg = $('.qf-body'); pg.innerHTML = pageBody(); return; }
      if (t.dataset.group) { const g = t.closest('.qf-group'); const c = g.toggleAttribute('data-collapsed'); t.setAttribute('aria-expanded', String(!c)); setTimeout(() => placeSidePill(true), 0); return; }
      if (t.dataset.crumb === 'domain' && !S.settings) { const first = NAV[S.domain].groups[0].items[0].id; return selectSection(first); }
      const a = t.dataset.act;
      if (a === 'pal-scrim') { if (e.target === t) closePalette(); return; }
      if (a === 'search') return openPalette();
      if (a === 'settings') return S.settings ? closeSettings() : openSettings('overview');
      if (a === 'appearance-settings') return openSettings('appearance');
      if (a === 'open-settings-services') return openSettings('services');
      if (a === 'back') { if (S.settings) return closeSettings(); S.ret = null; return renderTitlebar(); }
      if (a === 'collapse') return toggleSide();
      if (a === 'flyout') { S.flyout = !S.flyout; return renderSheet(); }
      if (a === 'inspector') { S.inspector = !S.inspector; const b = $('.qf-body'); b.innerHTML = pageBody(); t.setAttribute('aria-pressed', String(S.inspector)); return; }
      if (a === 'gs') { S.gs.open = !S.gs.open; S.popover = null; renderOverlays(); return renderRail(true); }
      if (a === 'sources' || a === 'appearance') { S.popover = S.popover === a ? null : a; renderRail(true); return renderOverlays(); }
      if (a === 'rail-toggle') { S.railExpanded = !S.railExpanded; syncFrame(); renderTitlebar(); renderRail(false); setTimeout(() => placeRailPill(false), 260); }
    });
    document.addEventListener('dblclick', e => { const t = e.target.closest('[data-act="split"],[data-act="rail-toggle"]'); if (!t) return; if (t.dataset.act === 'split') toggleSide(); });
    document.addEventListener('input', e => { if (e.target.id === 'qf-pal-q') { S.query = e.target.value; S.active = 0; const list = $('.qf-pal'); const tmp = document.createElement('div'); tmp.innerHTML = paletteHTML(); list.replaceWith(tmp.querySelector('.qf-pal')); const inp = $('#qf-pal-q'); inp.focus(); inp.setSelectionRange(inp.value.length, inp.value.length); $('.qf-pal').style.animation = 'none'; } });
    let chordTimer = null;
    document.addEventListener('keydown', e => {
      const mod = MAC() ? e.metaKey : e.ctrlKey;
      if ((e.key === 'Meta' || e.key === 'Control') && !e.repeat) { clearTimeout(chordTimer); chordTimer = setTimeout(() => { S.chords = true; renderOverlays(); }, 450); return; }
      clearTimeout(chordTimer); if (S.chords) { S.chords = false; renderOverlays(); }
      if (mod && e.key.toLowerCase() === 'k') { e.preventDefault(); return S.palette ? closePalette() : openPalette(); }
      if (S.palette) {
        const { groups } = paletteGroups(); const n = groups.reduce((s, g) => s + g.rows.length, 0);
        if (e.key === 'Escape') { e.preventDefault(); return closePalette(); }
        if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); S.active = (S.active + (e.key === 'ArrowDown' ? 1 : -1) + n) % Math.max(n, 1); document.querySelectorAll('.qf-opt').forEach(o => o.setAttribute('aria-selected', String(Number(o.dataset.opt) === S.active))); const el = $(`#qf-opt-${S.active}`); if (el) el.scrollIntoView({ block: 'nearest' }); $('#qf-pal-q') && $('#qf-pal-q').setAttribute('aria-activedescendant', `qf-opt-${S.active}`); return; }
        if (e.key === 'Tab') { e.preventDefault(); const k = FILTERS.findIndex(f => f[0] === S.filter); S.filter = FILTERS[(k + (e.shiftKey ? -1 : 1) + FILTERS.length) % FILTERS.length][0]; S.active = 0; const tmp = document.createElement('div'); tmp.innerHTML = paletteHTML(); $('.qf-pal').replaceWith(tmp.querySelector('.qf-pal')); $('.qf-pal').style.animation = 'none'; $('#qf-pal-q').focus(); return; }
        if (e.key === 'Enter') { e.preventDefault(); return runActive(); }
        return;
      }
      if (mod && e.key === '\\') { e.preventDefault(); return toggleSide(); }
      if (mod && e.key === ',') { e.preventDefault(); return openSettings('overview'); }
      if (mod && /^[1-4]$/.test(e.key)) { e.preventDefault(); return switchDomain(DOMAINS[Number(e.key) - 1].id); }
      if (e.key === 'Escape') { if (S.popover) { S.popover = null; renderRail(true); return renderOverlays(); } if (S.gs.open) { S.gs.open = false; renderRail(true); return renderOverlays(); } if (S.flyout) { S.flyout = false; return renderSheet(); } if (S.settings) return closeSettings(); }
    });
    document.addEventListener('keyup', e => { if (e.key === 'Meta' || e.key === 'Control') { clearTimeout(chordTimer); if (S.chords) { S.chords = false; renderOverlays(); } } });
    window.addEventListener('blur', () => { clearTimeout(chordTimer); if (S.chords) { S.chords = false; renderOverlays(); } });
    let peekTimer;
    document.addEventListener('pointerover', e => {
      if (!S.sideCollapsed || S.narrow) return;
      if (e.target.closest('.qf-split')) { clearTimeout(peekTimer); peekTimer = setTimeout(() => { if (!S.peek) { S.peek = true; const sheet = $('.qf-sheet'); const tmp = document.createElement('div'); const key = S.settings ? 'settings' : S.domain; tmp.innerHTML = `<aside class="qf-peek" aria-label="${DL[key]} navigation">${sideInner(key).replace('aria-label="Hide sidebar"', 'aria-label="Pin sidebar open"').replace(ic('sidebar'), ic('pin'))}</aside>`; sheet.appendChild(tmp.firstElementChild); placeSidePill(false, $('.qf-peek')); } }, 300); }
    });
    document.addEventListener('pointerout', e => { const pk = e.target.closest('.qf-peek'); if (pk && !pk.contains(e.relatedTarget)) { S.peek = false; pk.remove(); } if (e.target.closest('.qf-split')) clearTimeout(peekTimer); });
    let tipTimer;
    document.addEventListener('pointerover', e => {
      const t = e.target.closest('[data-tip]'); clearTimeout(tipTimer); const old = $('.qf-tip'); if (old) old.remove(); if (!t || S.railExpanded && t.closest('.qf-rail')) return;
      tipTimer = setTimeout(() => { const r = t.getBoundingClientRect(); const tip = document.createElement('span'); tip.className = 'qf-tip'; tip.innerHTML = `${t.dataset.tip}${t.dataset.tipkeys ? kbd(...t.dataset.tipkeys.split(' ')) : ''}`; const inRail = t.closest('.qf-rail'); tip.style.left = `${inRail ? r.right + 8 : r.left + r.width / 2}px`; tip.style.top = `${inRail ? r.top + r.height / 2 : r.bottom + 6}px`; tip.style.translate = inRail ? '0 -50%' : '-50% 0'; $('.qf-overlays').appendChild(tip); }, 500);
    });
    window.addEventListener('resize', () => { const n = innerWidth < 900; if (n !== S.narrow) { S.narrow = n; S.flyout = false; full({}); } else { placeRailPill(false); placeSidePill(false); placeSeg(false); renderOverlays(); } });
  }

  /* ------------------------------------------------------------------ screens */
  function applyScreen(name) {
    const c = SCREENS[ALIAS[name] || name] || {};
    if (c.domain) S.domain = c.domain;
    if (c.railExpanded) S.railExpanded = true;
    if (c.platform && !Q.get('platform')) S.platform = c.platform;
    if (c.palette) S.palette = c.palette;
    if (c.query) S.query = c.query;
    if (c.ret) S.ret = c.ret;
    if (c.settings) { S.settings = true; S.settingsCat = c.settingsCat; }
    if (c.gsOpen) { S.gs.open = true; }
    if (c.designSec) S.sec.design = c.designSec;
    if (c.sideCollapsed) S.sideCollapsed = true;
    if (c.peek) S.peek = true;
    if (c.flyout) S.flyout = true;
    if (c.chords) S.chords = true;
    if (c.popover) S.popover = c.popover;
    if (c.offline) SOURCES[c.offline] = { shape: 'warn', tone: 'warn', word: 'Unreachable' };
    S.narrow = innerWidth < 900;
  }

  window.QF = { cap, buildIndex, ic, shape, st, kbd, P, SH, PRESETS, LIGHT, DOMAINS, NAV, SOURCES, ring, paletteTokens, applyPalette, ratio };
  document.addEventListener('DOMContentLoaded', () => {
    const app = document.getElementById('app');
    if (!SCREEN) { if (window.QFGallery) window.QFGallery(); return; }
    document.getElementById('gallery') && document.getElementById('gallery').remove();
    if (SCREEN === 'sheets' && window.QFSheets) { window.QFSheets(app); return; }
    if (SCREEN === 'motion' && window.QFMotion) { window.QFMotion(app); return; }
    applyScreen(SCREEN); buildIndex();
    mountApp(app); wire();
    requestAnimationFrame(() => { placeRailPill(false); placeSidePill(false); placeSeg(false); renderOverlays(); });
    // Screens are still frames: let entrance animations finish before capture.
    document.body.dataset.ready = '1';
  });
})();
