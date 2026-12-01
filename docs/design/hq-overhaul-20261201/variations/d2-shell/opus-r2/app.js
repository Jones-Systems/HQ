/* Quiet Frame r2 — screens, decision boards and gallery. Every element is class-based; the only per-element values
   (mini-frame scale, storyboard offsets) are custom properties written with CSSOM (el.style.setProperty), which CSP
   style-src 'self' allows. Fictional data only. */
(() => {
  const P = new URLSearchParams(location.search);
  const theme = P.get('theme') === 'dark' ? 'dark' : 'light';
  const darkPalette = P.get('palette') || 'graphite';
  const screenName = P.get('screen');
  const root = document.documentElement;

  // ---------------------------------------------------------------- icons
  const PATHS = {
    design: '<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/>',
    social: '<circle cx="12" cy="12" r="2"/><path d="M8.5 8.5a5 5 0 0 0 0 7M15.5 8.5a5 5 0 0 1 0 7M5.6 5.6a9 9 0 0 0 0 12.8M18.4 5.6a9 9 0 0 1 0 12.8"/>',
    work: '<rect x="3" y="4" width="5" height="16" rx="1.5"/><rect x="10" y="4" width="5" height="11" rx="1.5"/><rect x="17" y="4" width="4" height="7" rx="1.5"/>',
    wiki: '<path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H12v18H6.5A2.5 2.5 0 0 1 4 18.5z"/><path d="M20 5.5A2.5 2.5 0 0 0 17.5 3H12v18h5.5a2.5 2.5 0 0 0 2.5-2.5z"/>',
    settings: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>',
    search: '<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>',
    back: '<path d="M19 12H5M11 18l-6-6 6-6"/>',
    chev: '<path d="m6 9 6 6 6-6"/>', right: '<path d="m9 6 6 6-6 6"/>',
    fold: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M9 4v16M15 10l-2 2 2 2"/>',
    sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
    moon: '<path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z"/>',
    system: '<rect x="3" y="4" width="18" height="12" rx="2"/><path d="M8 20h8M12 16v4"/>',
    check: '<path d="m5 12.5 4.5 4.5L19 7.5"/>', info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v6M12 7.5v.5"/>',
    folder: '<path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>',
    link: '<path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/>',
    palette: '<path d="M12 3a9 9 0 1 0 0 18c1.1 0 1.6-.8 1.6-1.6 0-1.2-1-1.4-1-2.4 0-.9.7-1.5 1.6-1.5H16a5 5 0 0 0 5-5C21 6.4 17 3 12 3z"/><circle cx="7.5" cy="11.5" r="1"/><circle cx="10.5" cy="7.5" r="1"/><circle cx="15" cy="7.5" r="1"/>',
    keyboard: '<rect x="2.5" y="6" width="19" height="12" rx="2"/><path d="M6 10h.01M10 10h.01M14 10h.01M18 10h.01M7 14h10"/>',
    card: '<rect x="4" y="5" width="16" height="14" rx="2"/><path d="M8 10h8M8 14h5"/>',
    page: '<path d="M6 3h8l4 4v14H6z"/><path d="M14 3v4h4M9 12h6M9 16h6"/>',
    compare: '<rect x="3" y="5" width="8" height="14" rx="1.5"/><rect x="13" y="5" width="8" height="14" rx="1.5"/>',
    plus: '<path d="M12 5v14M5 12h14"/>', x: '<path d="M6 6l12 12M18 6 6 18"/>',
    request: '<path d="M4 5h16v11H8l-4 4z"/>', update: '<path d="M20 11a8 8 0 1 0-2.3 5.7M20 4v7h-7"/>',
    overview: '<rect x="3" y="3" width="8" height="8" rx="1.5"/><rect x="13" y="3" width="8" height="5" rx="1.5"/><rect x="13" y="10" width="8" height="11" rx="1.5"/><rect x="3" y="13" width="8" height="8" rx="1.5"/>',
    list: '<path d="M8 6h13M8 12h13M8 18h13M3.5 6h.01M3.5 12h.01M3.5 18h.01"/>', clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
    cal: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/>', archive: '<rect x="3" y="4" width="18" height="5" rx="1"/><path d="M5 9v10h14V9M10 13h4"/>',
    image: '<rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="9" cy="10" r="2"/><path d="m21 17-5-5-9 8"/>', layers: '<path d="m12 3 9 5-9 5-9-5z"/><path d="m3 13 9 5 9-5"/>',
    lock: '<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>', menu: '<path d="M4 7h16M4 12h16M4 17h16"/>',
    enter: '<path d="M19 5v6a3 3 0 0 1-3 3H6"/><path d="m10 10-4 4 4 4"/>', bksp: '<path d="M9 5h11v14H9l-6-7z"/><path d="m12 9 5 6M17 9l-5 6"/>',
  };
  const ic = (n, cls = '') => `<svg class="ic ${cls}" viewBox="0 0 24 24" aria-hidden="true">${PATHS[n] || ''}</svg>`;
  const SHAPES = {
    ready: '<circle cx="5" cy="5" r="4" fill="currentColor"/>',
    sample: '<circle cx="5" cy="5" r="3.4" fill="none" stroke="currentColor" stroke-width="1.4"/>',
    notset: '<circle cx="5" cy="5" r="3.4" fill="none" stroke="currentColor" stroke-width="1.4"/>',
    checking: '<circle cx="5" cy="5" r="3.4" fill="none" stroke="currentColor" stroke-width="1.4" stroke-dasharray="2.1 1.5"/>',
    stale: '<circle cx="5" cy="5" r="3.6" fill="none" stroke="currentColor" stroke-width="1.2"/><path d="M5 1.4a3.6 3.6 0 0 1 0 7.2z" fill="currentColor"/>',
    unreachable: '<path d="M5 1 9.2 8.6H.8z" fill="currentColor"/>',
    failed: '<rect x="1.4" y="1.4" width="7.2" height="7.2" rx="1" fill="currentColor"/>',
    locked: '<circle cx="5" cy="5" r="3.6" fill="none" stroke="currentColor" stroke-width="1.3"/><path d="M2.5 7.5l5-5" stroke="currentColor" stroke-width="1.3"/>',
  };
  const shape = (k, spin = false) => `<svg class="shape shape--${k}${spin ? ' spin' : ''}" viewBox="0 0 10 10" aria-hidden="true">${SHAPES[k]}</svg>`;
  const st = (k, word, cls = '') => `<span class="st tone--${k} ${cls}">${shape(k)}<span>${word}</span></span>`;
  const kbd = (...k) => `<span class="keys">${k.map(x => `<kbd class="kbd">${x}</kbd>`).join('')}</span>`;
  const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;');

  // ---------------------------------------------------------------- fixture (one derivation, describe())
  const SRC = {
    social: { name: 'Social', icon: 'social', k: 'sample', word: 'Sample data', detail: 'Showing sample data kept in this window', act: 'Set up' },
    work: { name: 'Work', icon: 'work', k: 'unreachable', word: 'Unreachable', detail: 'Showing what loaded at 10:42 · new cards and edits are paused', act: 'Check' },
    wiki: { name: 'Local Wiki', icon: 'wiki', k: 'checking', word: 'Indexing', detail: 'App Development · 2 of 3 steps', act: '' },
    projects: { name: 'Project sources', icon: 'folder', k: 'ready', word: 'Ready', detail: '2 folders · checked 10:40', act: '' },
    jones: { name: 'Jones requests', icon: 'request', k: 'notset', word: 'Not set up', detail: 'No receiver chosen yet', act: 'Set up' },
  };
  const CHIP = { k: 'unreachable', full: 'Work unreachable', short: '1', aria: 'Data sources: Work is unreachable. Showing what loaded at 10:42.' };
  const PIPS = { social: null, work: 'unreachable', wiki: 'checking', design: null };
  const DOMAINS = [['design', 'Design'], ['social', 'Social'], ['work', 'Work'], ['wiki', 'Wiki']];

  // ---------------------------------------------------------------- shell parts
  function crumbsHtml(items) {
    if (!items || !items.length) return '';
    const parts = [];
    items.forEach((it, i) => {
      const leaf = i === items.length - 1;
      const mid = !leaf && i > 0 && items.length > 2;
      if (i === 1 && items.length > 2) parts.push('<li class="ell" aria-hidden="true"><span class="crumb-sep">›</span><span class="crumb"><span>…</span></span></li>');
      const sep = i > 0 ? '<span class="crumb-sep" aria-hidden="true">›</span>' : '';
      const body = leaf ? `<span class="crumb-leaf${it.roll ? ' roll' : ''}" aria-current="location">${esc(it.label)}</span>`
        : `<button class="crumb${it.roll ? ' roll' : ''}" type="button">${it.icon ? ic(it.icon) : ''}<span>${esc(it.label)}</span></button>`;
      parts.push(`<li class="${mid ? 'is-mid' : ''}">${sep}${body}</li>`);
    });
    return `<nav class="crumbs" aria-label="Location"><ol>${parts.join('')}</ol></nav>`;
  }
  function titlebar(o) {
    const ret = o.ret ? `<button class="return" type="button" aria-label="${esc(o.ret)} (Alt+←)" title="${esc(o.ret)} · Alt+← · cleared when you switch domain from the rail">${ic('back')}<span class="return-full">${esc(o.ret)}</span><span class="return-short">Back</span></button>` : '';
    const chip = o.chip || CHIP;
    const mid = o.omni ? omniHtml(o.omni) : `<button class="search" type="button" aria-label="Search HQ and commands">${ic('search', 'ic--sm')}<span>Search or jump to…</span>${kbd('Ctrl', 'K')}</button>`;
    return `<header class="tb" aria-label="HQ workspace">
      <div class="tb-start"><div class="brand"><span class="mark">HQ</span></div>
        <button class="proj" type="button" aria-label="Project: Autumn launch"><span class="proj-tile">AL</span><span class="proj-name">Autumn launch</span>${ic('chev')}</button>
        ${ret ? '<span class="tb-div"></span>' + ret : ''}${o.omni ? '' : crumbsHtml(o.crumbs)}</div>
      <div class="tb-mid">${mid}</div>
      <div class="tb-end"><div class="chip-wrap"><button class="src-chip src-chip--${chip.k}" type="button" aria-label="${esc(chip.aria)}" aria-expanded="${o.popover ? 'true' : 'false'}">${shape(chip.k)}<span class="full"><span class="word">${esc(chip.full)}</span></span><span class="short"><span class="word">${esc(chip.short)}</span></span></button>${o.popover ? sourcesPopover() : ''}</div>
        <div class="seg" role="radiogroup" aria-label="Appearance"><button role="radio" aria-checked="${o.appearance === 'light' ? 'true' : 'false'}" aria-label="Light">${ic('sun')}</button><button role="radio" aria-checked="${o.appearance === 'dark' ? 'true' : 'false'}" aria-label="Dark">${ic('moon')}</button><button role="radio" aria-checked="${o.appearance === 'system' ? 'true' : 'false'}" aria-label="System">${ic('system')}</button></div>
        <button class="iconbtn cycle" type="button" aria-label="Appearance: System. Switch to Light">${ic('system')}</button></div>
    </header>`;
  }
  function rail(o) {
    const sel = o.settings ? 'settings' : DOMAINS.findIndex(d => d[0] === o.domain);
    const items = DOMAINS.map(([id, label], i) => {
      const pip = (o.pips || PIPS)[id];
      const desc = pip ? `<span class="sr" id="pip-${id}">${label}: ${SRC[id === 'wiki' ? 'wiki' : id]?.word || ''}</span>` : '';
      return `<button class="ri" type="button" data-rail-item="${id}" ${sel === i ? 'aria-current="page" tabindex="0"' : 'tabindex="-1"'} ${pip ? `aria-describedby="pip-${id}"` : ''}>
        <span class="ri-icon">${ic(id)}${pip ? `<span class="pip">${shape(pip)}</span>` : ''}</span><span>${label}</span>${desc}</button>`;
    }).join('');
    return `<aside class="rail" aria-label="HQ navigation" data-sel="${sel}"><nav class="rail-group" aria-label="Domains"><span class="rail-pill" aria-hidden="true"></span>${items}</nav>
      <div class="rail-foot"><button class="rf" type="button" aria-label="Settings" ${o.settings ? 'aria-current="page"' : ''}>${ic('settings', 'ic--lg')}</button>
      <button class="rf rf--fold" type="button" aria-label="Expand navigation" title="Expand navigation">${ic('fold')}</button></div></aside>`;
  }
  function statusLine(k) {
    const L = {
      sample: [st('sample', 'Sample data'), 'not set up', 'Set up'],
      checking: [st('checking', 'Indexing'), 'App Development · 2 of 3 steps · pages appear as they are read', ''],
      stale: [st('stale', 'Last reachable · 9:12'), 'not rechecked since', 'Check'],
      unreachable: [st('unreachable', 'Unreachable'), 'showing what loaded at 10:42 · new cards and edits are paused', 'Retry'],
      failed: [st('failed', 'Failed'), 'Social answered with an error at 10:47 · posts and drafts are not loading', 'Retry'],
    }[k];
    if (!L) return '';
    return `<div class="sline" role="status"><div class="sline-body">${L[0]}<span aria-hidden="true">·</span><span class="sline-detail">${L[1]}</span>${L[2] ? `<button class="link" type="button">${L[2]}</button>` : ''}</div></div>`;
  }
  function gettingStarted(mode, variant) {
    if (!mode) return '';
    const sets = {
      open: { n: 1, steps: [
        { l: 'Take a look around with sample data', h: 'Social and Work show sample data until you connect them', s: 'done' },
        { l: 'Connect Work (Planner)', h: 'Work shows sample data until you add the Planner address. Cards you make stay on this device until then.', s: 'active', a: 'Connect Work…' },
        { l: 'Connect Social', h: 'Social shows sample data until you connect a brand', s: 'todo', a: 'Set up' },
        { l: 'Add a Wiki repository', h: 'Wiki has no repository yet', s: 'todo', a: 'Set up' },
        { l: 'Jump anywhere with Ctrl K', h: 'Search and go to anything', s: 'todo', a: 'Try Ctrl K' }] },
      progress: { n: 2, steps: [
        { l: 'Take a look around with sample data', h: 'Looked around Social and Work', s: 'done' },
        { l: 'Connect Work (Planner)', h: 'Ready · checked 10:51', s: 'done' },
        { l: 'Connect Social', h: 'Social shows sample data until you connect a brand', s: 'active', a: 'Connect Social…' },
        { l: 'Add a Wiki repository', h: '<span class="gs-prog">In progress · Indexing 2 of 3</span> · App Development · done when it is Ready', s: 'progress' },
        { l: 'Jump anywhere with Ctrl K', h: 'Search and go to anything', s: 'todo', a: 'Try Ctrl K' }] },
    };
    const set = sets[mode === 'progress' ? 'progress' : 'open'];
    const segs = set.steps.map(s => `<i class="${s.s === 'done' ? 'is-done' : s.s === 'progress' ? 'is-progress' : ''}"></i>`).join('');
    const count = `${set.n} of 5`;
    if (mode === 'folded') return `<section class="gs gs--folded" aria-label="Getting started"><div class="gs-head" role="button" tabindex="0" aria-expanded="false"><span class="gs-title">Getting started</span><span class="gs-count">· 2 of 5</span><span class="gs-segs" aria-hidden="true"><i class="is-done"></i><i class="is-done"></i><i></i><i></i><i></i></span><span class="grow"></span><button class="btn btn--ghost btn--sm" type="button">Show steps</button></div></section>`;
    const steps = set.steps.map(s => `<div class="gs-step ${s.s === 'done' ? 'is-done' : ''} ${s.s === 'progress' ? 'is-progress' : ''} ${s.s === 'active' ? 'gs-step--active' : ''}">
      <span class="gs-mark">${s.s === 'done' ? ic('check') : s.s === 'progress' ? shape('checking') : ''}</span><span class="gs-label">${s.l}${s.s === 'done' ? '<span class="sr"> (done)</span>' : ''}</span>
      <span class="gs-hint">${s.h}</span>${s.a ? `<span class="gs-act"><button class="${s.s === 'active' ? 'btn btn--primary btn--sm' : 'link'}" type="button">${s.a}</button></span>` : ''}</div>`).join('');
    if (variant === 'dock') return `<section class="gs-dock" aria-label="Getting started"><div class="gs-head"><span class="gs-title">Getting started</span><span class="grow"></span><span class="gs-count">${count}</span></div>${steps}</section>`;
    return `<section class="gs" aria-label="Getting started"><div class="gs-head"><span class="gs-title">Getting started</span><span class="gs-segs" aria-hidden="true">${segs}</span><span class="gs-count">${count}</span><span class="grow"></span>
      <button class="btn btn--ghost btn--sm" type="button">Fold</button><button class="btn btn--ghost btn--sm" type="button">Hide</button></div><div class="gs-body">${steps}</div></section>`;
  }
  function sourcesPopover() {
    const rows = Object.values(SRC).map(s => `<div class="srow">${ic(s.icon, 'ic--sm')}<span class="srow-name">${s.name} ${st(s.k, s.word)}</span><span class="srow-detail">${s.detail}</span>
      <span class="srow-act">${s.act ? `<button class="btn btn--sm" type="button">${s.act}</button>` : ''}</span></div>`).join('');
    return `<div class="pop" role="dialog" aria-label="Data sources"><h4>Data sources</h4><p class="muted">Opening this runs no checks.</p>${rows}
      <div class="pop-foot"><button class="btn btn--ghost btn--sm" type="button">Recheck all</button><button class="link" type="button">Manage in Settings</button></div></div>`;
  }
  function shell(o) {
    const toast = o.toast ? `<div class="toasts${o.gs && o.gs !== 'folded' ? ' toasts--gs' : ''}" role="region" aria-label="Notifications">${o.toast}</div>` : '';
    return `<div class="shell" data-frame="${o.frame || 'flat'}" data-domain="${o.domain}">
      ${titlebar(o)}${rail(o)}
      <div class="ws">${o.settings ? '' : statusLine(o.sline)}<main class="main" id="hq-content">${o.main}${toast}</main>${o.settings ? '' : gettingStarted(o.gs)}</div>
      ${o.overlay || ''}</div>`;
  }

  // ---------------------------------------------------------------- module stand-ins (module-owned pixels)
  const art = (n, cap) => `<figure class="art art-${n}" data-hq-content="captured"><span class="art-cap">${cap}</span><div class="art-inner"></div></figure>`;
  function designModule(extraSide = '') {
    return `<div class="mod"><div class="mod-side${extraSide ? ' mod-side--dock' : ''}"><h3>Autumn launch</h3>
      <div class="mod-group">Board</div><div class="mod-row is-sel">${ic('layers')}Canvas<span class="n">4</span></div><div class="mod-row">${ic('image')}Captures<span class="n">12</span></div>
      <div class="mod-group">Review</div><div class="mod-row">${ic('compare')}Compare</div><div class="mod-row">${ic('list')}Notes<span class="n">3</span></div>
      <div class="mod-group">Library</div><div class="mod-row">${ic('folder')}Components</div>${extraSide}</div>
      <div class="mod-body"><div class="mod-head"><h2>Canvas</h2><span class="mod-tab is-sel">Board</span><span class="mod-tab">Strip</span><span class="mod-tab">Matrix</span>
      <button class="btn btn--ghost btn--sm mod-views-menu" type="button">Views ${ic('chev', 'ic--sm')}</button><span class="grow"></span><span class="mod-tools"><button class="iconbtn" aria-label="Add">${ic('plus')}</button></span></div>
      <div class="board">${art(1, 'Tin label · Larkspur Tea Co.')}${art(2, 'Tin label · alt colourway')}${art(3, 'Stall sign')}${art(4, 'Palette swatch')}</div></div></div>`;
  }
  const cards = {
    Inbox: [['Renew the library card', [['Today · 10:30 AM', 'i']]], ['Sort the seed packets', [['Garden', '']]]],
    Considering: [['Draft the spring market stall', [['Exploring', 'i'], ['Q2 2027', '']]], ['Sketch next year’s vegetable beds', [['Later', ''], ['Target passed · Nov 21', 'd']]], ['Compost bin build', [['Someday', '']]]],
    Next: [['Learn three bread recipes', [['Want', ''], ['Wk of Dec 14', 'i']]], ['Sing at the winter fair', [['Dec 3 · 6 PM', 'i']]], ['Return the seed-swap tray', [['Need', 'w'], ['Overdue · Nov 29', 'd']]]],
    Active: [['Repaint the garden shed', [['Need', 'w'], ['Dec 4', '']]], ['Finish the patchwork quilt', [['Feb 2027', 'i']]]],
  };
  function workModule(o = {}) {
    const cols = Object.entries(cards).map(([n, cs]) => `<div class="col"><h4>${n} <span class="n">${cs.length}</span></h4>${cs.map(([t, tags]) => `<div class="card">${t}<div class="tags">${tags.map(([x, c]) => `<span class="tag${c ? ' tag--' + c : ''}">${x}</span>`).join('')}</div></div>`).join('')}</div>`).join('');
    return `<div class="mod"><div class="mod-side${o.dock ? ' mod-side--dock' : ''}"><h3>Planning</h3>
      <div class="mod-group">Views</div><div class="mod-row">${ic('clock')}Glance</div><div class="mod-row">${ic('list')}List</div><div class="mod-row">${ic('cal')}Calendar</div><div class="mod-row">${ic('check')}Review<span class="n">10</span></div><div class="mod-row">${ic('archive')}Archive</div>
      <div class="mod-group">Boards</div><div class="mod-row is-sel">${ic('work')}Status board<span class="n">10</span></div><div class="mod-row">${ic('cal')}By date</div><div class="mod-row">${ic('cal')}Plan week</div>
      ${o.dock ? '<span class="dock-spacer"></span>' + gettingStarted('open', 'dock') : ''}</div>
      <div class="mod-body"><div class="wboard${o.paused ? ' is-paused' : ''}"><h2>Status board</h2><p class="sub"><b>10 cards</b> · Planner items aren’t project-scoped</p><div class="cols">${cols}</div></div></div></div>`;
  }
  function wikiModule() {
    return `<div class="mod"><div class="mod-side"><h3>Wiki</h3><div class="mod-group">App Development</div><div class="mod-row is-sel">${ic('page')}Home</div><div class="mod-row">${ic('page')}Guides</div><div class="mod-row">${ic('page')}Pricing a market stall</div></div>
      <div class="mod-body"><div class="wiki"><h2>App Development</h2><p>Pages appear here as the repository is read. Search covers the pages read so far.</p><div class="idx">${shape('checking')} Indexing · 2 of 3 steps · 41 pages read</div></div></div></div>`;
  }

  // ---------------------------------------------------------------- Settings
  const CATS = [['Data sources', [['overview', 'Overview', 'overview'], ['services', 'Social & Work', 'work', 'unreachable'], ['wiki', 'Local Wiki', 'wiki', 'checking'], ['projects', 'Projects & Jones', 'folder']]],
    ['App', [['appearance', 'Appearance', 'palette'], ['updates', 'Updates', 'update', 'locked']]]];
  function settingsPage(cat, body) {
    const nav = CATS.map(([g, items]) => `<div class="mod-group">${g}</div>${items.map(([id, l, icon, lead]) => `<div class="set-row" ${id === cat ? 'aria-current="page"' : ''}>${ic(icon)}${l}${lead ? `<span class="lead">${shape(lead)}<span class="sr"> ${lead}</span></span>` : ''}</div>`).join('')}`).join('');
    const strip = CATS.flatMap(([, items]) => items).map(([id, l, icon, lead]) => `<div class="set-row" ${id === cat ? 'aria-current="page"' : ''}>${lead ? shape(lead) : ''}${l}</div>`).join('');
    return `<div class="set"><nav class="set-nav" aria-label="Settings categories">${nav}</nav><nav class="set-strip" aria-label="Settings categories">${strip}</nav><div class="set-page">${body}</div></div>`;
  }
  const prow = (icon, title, detail, act, cls = '') => `<div class="prow ${cls}"><span class="prow-icon">${ic(icon, 'ic--sm')}</span><span class="prow-title">${title}</span><span class="prow-detail">${detail}</span><span class="prow-act">${act}</span></div>`;
  function overviewBody() {
    const rows = Object.values(SRC).map(s => prow(s.icon, `${s.name} ${st(s.k, s.word)}`, s.detail, s.act ? `<button class="btn btn--sm" type="button">${s.act}</button>` : '<button class="link" type="button">Open</button>')).join('');
    return `<h2>Overview</h2><p class="lede">Opening this page runs no checks. Recheck all reads each source once.</p>
      <div class="set-h"><h3>Data sources</h3><span class="grow"></span><button class="btn" type="button">Recheck all</button></div>
      <div class="summary">${st('unreachable', '1 unreachable')}${st('checking', '1 indexing')}${st('sample', '1 on sample data')}${st('notset', '1 not set up')}${st('ready', '1 ready')}<span class="grow"></span><span>Checked 10:51</span></div>
      <div class="panel">${rows}</div>
      <div class="set-h"><h3>App</h3></div><div class="panel">
      ${prow('palette', 'Appearance', 'System · light right now · Warm Graphite when dark', '<button class="btn btn--sm" type="button">Change</button>')}
      ${prow('update', `Updates ${st('locked', 'Not available in this build')}`, 'Installed 0.9.4 · preview channel', '<button class="link" type="button">Details</button>')}
      ${prow('check', 'Getting started', '2 of 5 steps done', '<button class="btn btn--sm" type="button">Show</button><button class="btn btn--ghost btn--sm" type="button">Hide</button>')}</div>`;
  }
  function servicesBody() {
    return `<h2>Social &amp; Work</h2><p class="lede">Where Social and Work read from. Checks run only when you press Check.</p>
      <div class="set-h"><h3>Work (Planner)</h3><span class="grow"></span>${st('unreachable', 'Unreachable')}</div>
      <div class="panel">${prow('link', 'Planner address', 'Last reachable · 10:42 · not rechecked since', '<span class="field">planner.example.test</span><button class="btn btn--sm" type="button">Check</button>')}
      <div class="prow locked"><span class="prow-icon">${ic('lock', 'ic--sm')}</span><span class="prow-title">Keep the last loaded copy while Work is unreachable</span>
        <span class="prow-detail">So you can still read the board. Edits stay paused until Work answers.</span><span class="prow-act"><span class="value-text" aria-describedby="r1">On · set by this build</span></span>
        <span class="reason" id="r1"><b>Always on in this build.</b> HQ needs the copy to show anything while Work is down.</span></div></div>
      <div class="set-h"><h3>Social</h3><span class="grow"></span>${st('sample', 'Sample data')}</div>
      <div class="panel">${prow('link', 'Social address', 'Not set up · showing sample data kept in this window', '<button class="btn btn--sm btn--primary" type="button">Connect Social…</button>')}
      <div class="prow locked"><span class="prow-icon">${ic('lock', 'ic--sm')}</span><span class="prow-title">Sync drafts between devices</span>
        <span class="prow-detail">Keeps Social drafts the same everywhere you sign in.</span><span class="prow-act"><span class="na">${shape('locked')}Not available</span></span>
        <span class="reason" id="r2"><b>Needs a connected Social brand.</b> Connecting one makes this available. <button class="link" type="button">Connect Social</button></span></div></div>`;
  }
  function updatesBody() {
    return `<h2>Updates</h2><p class="lede">What is installed, and whether this build can update itself.</p>
      <div class="notice" role="note">${ic('info')}<span><b>Updates aren’t available in this build.</b> This platform, channel or development build does not support updates. Release builds can check for updates.</span></div>
      <div class="set-h"><h3>Installed</h3></div><div class="panel"><dl class="facts"><div><dt>Version</dt><dd>HQ 0.9.4</dd></div><div><dt>Source revision</dt><dd>a1b2c3d</dd></div><div><dt>Channel</dt><dd>Preview</dd></div></dl></div>
      <div class="set-h"><h3>Update preferences</h3></div><div class="panel">
      <div class="prow locked"><span class="prow-icon">${ic('update', 'ic--sm')}</span><span class="prow-title">Check for updates automatically</span><span class="prow-detail">Looks for a newer compatible HQ once a day.</span><span class="prow-act"><span class="na" role="checkbox" aria-checked="false" aria-disabled="true" tabindex="0">${shape('locked')}Not available</span></span></div>
      <div class="prow locked"><span class="prow-icon">${ic('update', 'ic--sm')}</span><span class="prow-title">Download updates in the background</span><span class="prow-detail">Installation still needs your choice of an exact update.</span><span class="prow-act"><span class="na" role="checkbox" aria-checked="false" aria-disabled="true" tabindex="0">${shape('locked')}Not available</span></span></div></div>
      <p class="note">Today this page draws one of these boxes checked and greyed (baseline 107). Here no box is drawn checked: the notice carries the reason once.</p>`;
  }

  // ---------------------------------------------------------------- palette
  const po = (o) => `<div class="po${o.active ? ' is-active' : ''}${o.disabled ? ' is-disabled' : ''}" role="option" aria-selected="${o.active ? 'true' : 'false'}" ${o.disabled ? 'aria-disabled="true"' : ''}>
    <span class="po-tile">${o.swatch || ic(o.icon || 'right')}</span><span class="po-main"><span class="po-title">${o.title}</span>${o.detail ? `<span class="po-detail">${o.detail}</span>` : ''}</span>
    <span class="po-trail">${o.active ? `<span class="po-verb">${o.verb || 'Go'} ${ic('enter', 'ic--sm')}</span>` : o.trail || ''}</span></div>`;
  const pg = l => `<div class="pg">${l}</div>`;
  function palette(o) {
    const chips = (o.chips || []).map(([l, n, sel]) => `<span class="pchip" role="tab" aria-selected="${sel ? 'true' : 'false'}">${l}${n !== undefined ? ` <span class="n">${n}</span>` : ''}</span>`).join('');
    return `<div class="scrim"></div><div class="pal" role="dialog" aria-label="Command palette" aria-modal="true">
      <div class="pal-in">${ic('search')}${o.scope ? `<span class="pal-scope">${o.scope}</span>` : ''}<span class="pal-q${o.q ? '' : ' is-empty'}" role="combobox" aria-label="Search HQ or run a command" aria-expanded="true">${o.q ? esc(o.q) : (o.placeholder || 'Search HQ or run a command…')}<span class="caret"></span></span>${kbd('Esc')}</div>
      ${chips ? `<div class="pal-chips" role="tablist" aria-label="Scope">${chips}</div>` : ''}
      <div class="pal-list${o.page ? ' pal-list--page' : ''}" role="listbox" aria-label="Commands and results">${o.list}</div>
      <div class="pal-foot"><span>${kbd('↑', '↓')} <span class="t">Move</span></span><span>${kbd(ic('enter', 'ic--kbd'))} <span class="t">Open</span></span>${o.page ? `<span>${kbd(ic('bksp', 'ic--kbd'))} <span class="t">Back</span></span>` : `<span>${kbd('Tab')} <span class="t">Scope</span></span><span>${kbd('?')} <span class="t">Shortcuts</span></span>`}<span>${kbd('Esc')} <span class="t">Close</span></span><span class="grow"></span><span role="status">${o.count || ''}</span></div></div>`;
  }
  const typedPalette = () => palette({ q: 'comp', count: '8 results',
    chips: [['All', 8, true], ['Actions', 1], ['Places', 5], ['Wiki', 1], ['Work', 2], ['Social', 1], ['Design', 4], ['Settings', 0]],
    list: pg('Best match') + po({ active: true, icon: 'compare', title: '<u>Comp</u>are', detail: 'Design › Review · this project' })
      + pg('Actions') + po({ disabled: true, icon: 'compare', title: '<u>Comp</u>are the selected captures', detail: `${shape('locked')}Select two captures on the board first` })
      + pg('Places') + po({ icon: 'compare', title: 'Swipe <u>comp</u>are', detail: 'Design › Review › Swipe stage' }) + po({ icon: 'social', title: '<u>Comp</u>ose', detail: 'Social › Compose' }) + po({ icon: 'folder', title: '<u>Comp</u>onents', detail: 'Design › Library' }) + '<div class="po-more">1 more · Tab</div>'
      + pg('In Work') + po({ icon: 'card', title: '<u>Comp</u>ost bin build', detail: `Card · Considering · ${shape('unreachable')} from the copy loaded at 10:42` })
      + pg('In Wiki') + po({ icon: 'page', title: 'Pricing a market stall', detail: '…keep a <u>comp</u>ost corner behind the stall and price…' }) });
  const emptyQueryList = () => pg('Continue') + po({ active: true, icon: 'back', title: 'Back to Wiki · Pricing a market stall', verb: 'Go' }) + pg('Recent') + po({ icon: 'compare', title: 'Compare', detail: 'Design › Review' });

  // ---------------------------------------------------------------- screens
  const S = {};
  const designCrumbs = [{ label: 'Design', icon: 'design' }, { label: 'Canvas' }];
  const workCrumbs = [{ label: 'Work', icon: 'work' }, { label: 'Status board' }];
  S.design = () => shell({ domain: 'design', crumbs: designCrumbs, main: designModule(), gs: 'folded', appearance: 'system' });
  S.work = () => shell({ domain: 'work', crumbs: workCrumbs, ret: 'Back to Wiki · Pricing a market stall', sline: 'unreachable', main: workModule({ paused: true }), gs: 'folded', appearance: 'system' });
  S.settings = () => shell({ domain: 'work', settings: true, crumbs: [{ label: 'Settings', icon: 'settings' }, { label: 'Overview' }], ret: 'Back to Work', main: settingsPage('overview', overviewBody()), appearance: 'system' });
  S.palette = () => shell({ domain: 'design', crumbs: designCrumbs, main: designModule(), gs: 'folded', appearance: 'system', overlay: typedPalette() });
  S['palette-none'] = () => shell({ domain: 'design', crumbs: designCrumbs, main: designModule(), gs: 'folded', appearance: 'system', overlay: palette({ q: 'lantern festival', count: '0 results',
    chips: [['All', 0, true], ['Actions', 0], ['Places', 0], ['Wiki', 0], ['Work', 0], ['Social', 0], ['Design', 0], ['Settings', 0]],
    list: `<div class="pal-empty" role="status"><h4>Nothing in HQ matches “lantern festival”</h4><p>Searched places, commands, Settings and Wiki pages.</p>
      <p class="gap">${shape('checking')} Local Wiki is still indexing, so some pages may be missing.</p><p class="gap">${shape('unreachable')} Work is unreachable, so its cards were not searched.</p></div>`
      + pg('Instead') + po({ active: true, icon: 'search', title: 'Search Wiki full text for “lantern festival”', verb: 'Search' }) }) });
  const sw = cols => `<span class="swatches">${cols.map(c => `<i class="sw sw-${c}"></i>`).join('')}</span>`;
  S['palette-dark'] = () => {
    root.dataset.theme = 'dark'; root.dataset.palette = 'harbor';
    const note = theme === 'light' ? '<div class="pal-note">' + ic('info', 'ic--sm') + 'Applies when HQ is dark. Previewing in dark for now; Esc restores Light and Warm Graphite.</div>' : '';
    return shell({ domain: 'design', crumbs: designCrumbs, main: designModule(), gs: 'folded', appearance: theme === 'light' ? 'light' : 'dark', overlay: palette({ page: true, scope: 'Dark palette', placeholder: 'Filter palettes…', count: '4 palettes',
      list: note + pg('Arrow keys preview · Enter keeps · Esc restores') + po({ swatch: sw(['sl1', 'sl2', 'sl3', 'sl4', 'sl5']), title: 'Slate', detail: 'Neutral grey-blue, cornflower action' })
        + po({ swatch: sw(['wg1', 'wg2', 'wg3', 'wg4', 'wg5']), title: 'Warm Graphite', detail: 'Warm brown-grey, apricot action', trail: '<span class="po-tag">Default</span><span class="po-tag">Kept</span>' })
        + po({ active: true, verb: 'Keep', swatch: sw(['hb1', 'hb2', 'hb3', 'hb4', 'hb5']), title: 'Harbor', detail: 'Deep sea blue, aqua action · previewing now' })
        + po({ swatch: sw(['sg1', 'sg2', 'sg3', 'sg4', 'sg5']), title: 'Sage', detail: 'Green-grey, soft leaf action' }) }) });
  };
  S.shortcuts = () => shell({ domain: 'design', crumbs: designCrumbs, main: designModule(), gs: 'folded', appearance: 'system', overlay: palette({ page: true, scope: 'Keyboard shortcuts', placeholder: 'Filter shortcuts…', count: '13 shortcuts',
    list: pg('Everywhere in HQ') + `<div class="sc-grid">${[['Open or close search', kbd('Ctrl', 'K')], ['Design · Social · Work · Wiki', kbd('Ctrl', '1–4')], ['Settings', kbd('Ctrl', ',')], ['Back (while the pill shows)', kbd('Alt', '←')],
      ['Next or previous region', kbd('F6')], ['Into the newest notification', kbd('F8')], ['Close the innermost layer · leave Settings', kbd('Esc')], ['Shortcuts (search open, input empty)', kbd('?')], ['Scope in search', kbd('Tab')], ['Back to the search root', kbd(ic('bksp', 'ic--kbd'))]].map(([l, k]) => `<div class="sc"><span>${l}</span>${k}</div>`).join('')}</div>`
      + pg('On this page · Canvas (Design’s own keys)') + `<div class="sc-grid">${[['Sidebar', kbd('Ctrl', '\\')], ['Inspector', kbd('Ctrl', 'Shift', '\\')], ['Board · Strip · Matrix', kbd('Alt', '1–3')]].map(([l, k]) => `<div class="sc"><span>${l}</span>${k}</div>`).join('')}</div>` }) });
  S.sources = () => shell({ domain: 'work', crumbs: workCrumbs, sline: 'unreachable', main: workModule({ paused: true }), gs: 'folded', appearance: 'system', popover: true });
  S['gs-open'] = () => shell({ domain: 'work', crumbs: workCrumbs, sline: 'sample', main: workModule(), gs: 'open', appearance: 'system',
    chip: { k: 'sample', full: '2 on sample data', short: '2', aria: 'Data sources: Social and Work show sample data' }, pips: {} });
  S['gs-folded'] = () => shell({ domain: 'design', crumbs: designCrumbs, main: designModule(), gs: 'folded', appearance: 'system',
    chip: { k: 'sample', full: '2 on sample data', short: '2', aria: 'Data sources: Social and Work show sample data' }, pips: {} });
  S['gs-progress'] = () => shell({ domain: 'wiki', crumbs: [{ label: 'Wiki', icon: 'wiki' }, { label: 'App Development' }], sline: 'checking', main: wikiModule(), gs: 'progress', appearance: 'system',
    chip: { k: 'checking', full: 'Wiki indexing', short: '1', aria: 'Data sources: Local Wiki is indexing' }, pips: { wiki: 'checking' } });
  S['settings-locked'] = () => shell({ domain: 'work', settings: true, crumbs: [{ label: 'Settings', icon: 'settings' }, { label: 'Social & Work' }], ret: 'Back to Work', main: settingsPage('services', servicesBody()), appearance: 'system' });
  S['settings-updates'] = () => shell({ domain: 'work', settings: true, crumbs: [{ label: 'Settings', icon: 'settings' }, { label: 'Updates' }], ret: 'Back to Work', main: settingsPage('updates', updatesBody()), appearance: 'system' });
  S.recovery = () => shell({ domain: 'wiki', crumbs: [{ label: 'Wiki', icon: 'wiki' }, { label: 'App Development' }], sline: 'checking', main: wikiModule(), gs: 'folded', appearance: 'system', chip: { k: 'checking', full: 'Wiki indexing', short: '1', aria: 'Data sources: Local Wiki is indexing' }, pips: { wiki: 'checking' },
    toast: `<div class="toast" role="status">${shape('ready')}<span class="grow">Work is reachable again · checked 10:51<span class="toast-sub">Edits are back on. Nothing was queued while it was away.</span></span><button class="iconbtn" aria-label="Dismiss notification">${ic('x', 'ic--sm')}</button></div>` });

  // Status sheet: one wording on five surfaces
  S.status = () => {
    const STATES = [
      ['ready', 'Ready, fresh', null, '● Sources ready', '', 'Ready · checked 10:51', 'no line (zero height)'],
      ['sample', 'Sample data · not set up', null, '○ 2 on sample data', 'sample', 'Showing sample data kept in this window', ''],
      ['checking', 'Checking or indexing', 'checking', '◌ Wiki indexing', 'checking', 'App Development · 2 of 3 steps', ''],
      ['stale', 'Last reachable · HH:MM', 'stale', '◐ Work last reachable 9:12', 'stale', 'Last reachable · 9:12 · not rechecked since', ''],
      ['unreachable', 'Unreachable', 'unreachable', '▲ Work unreachable', 'unreachable', 'Showing what loaded at 10:42 · edits are paused', ''],
      ['failed', 'Failed', 'failed', '■ Social failed', 'failed', 'Answered with an error at 10:47', ''],
    ];
    const rows = STATES.map(([k, name, pip, chip, line, pop, note]) => `<div class="ss-row">
      <div class="ss-state">${st(k === 'sample' ? 'sample' : k, name)}</div>
      <div class="ss-pip"><span class="ri-icon">${ic('work', 'ic--lg')}${pip ? `<span class="pip">${shape(pip)}</span>` : ''}</span><span class="ss-cap">${pip ? 'pip' : 'no pip'}</span></div>
      <div class="ss-chip"><span class="src-chip src-chip--${k}">${shape(k)}<span class="full"><span class="word">${chip.slice(2)}</span></span></span></div>
      <div class="ss-line">${line ? statusLine(line) : `<span class="ss-none">${note}</span>`}</div>
      <div class="ss-pop">${pop}</div></div>`).join('');
    return `<div class="sheet"><header class="sheet-head"><h1>Domain status line · one wording on five surfaces</h1><p>Each row is one derived state from <code>describe()</code>. Rail pip, Sources chip, status line, popover row and Settings row print the same word. Sample data never gets a pip. No surface promises queued or offline writes.</p></header>
      <div class="ss"><div class="ss-row ss-row--head"><div>State</div><div>Rail</div><div>Sources chip</div><div>Status line (top of the workspace)</div><div>Popover and Settings detail</div></div>${rows}
      <div class="ss-row ss-row--rec"><div class="ss-state">${st('ready', 'Recovery')}</div><div class="ss-pip"><span class="ri-icon">${ic('work', 'ic--lg')}</span><span class="ss-cap">pip clears</span></div><div class="ss-chip"><span class="src-chip src-chip--ready">${shape('ready')}<span class="full">Sources ready</span></span></div>
      <div class="ss-line"><div class="toast toast--inline" role="status">${shape('ready')}<span class="grow">Work is reachable again · checked 10:51<span class="toast-sub">Only if Work’s own line is not on screen. Never “queued changes applied”.</span></span></div></div><div class="ss-pop">Line clears at once; no height animation</div></div></div></div>`;
  };

  // Contrast sheet: measured in the page from the resolved tokens (build spec §13 pairs used by the shell).
  S.contrast = () => '<div class="sheet" id="contrast"></div>';
  function measureContrast() {
    const host = document.getElementById('contrast'); if (!host) return;
    const parse = s => { const m = s.match(/[\d.]+/g).map(Number); return s.startsWith('color(') ? m.slice(0, 3).map(v => v * 255) : m.slice(0, 3); };
    const lum = c => { const [r, g, b] = c.map(v => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
    const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
    const probe = document.createElement('span'); document.body.appendChild(probe);
    const read = v => { probe.className = 'probe probe--' + v; return parse(getComputedStyle(probe).color); };
    const FG = [['success', 'Ready word'], ['warning', 'Unreachable word'], ['danger', 'Failed word'], ['info', 'Indexing word'], ['text-muted', 'Detail, reason line'], ['text-subtle', 'Not available, group label'], ['text-selected', 'Selected row / pill']];
    const BG = [['surface', 'workspace'], ['canvas', 'rail, title bar'], ['surface-sunken', 'summary strip'], ['surface-selected', 'pill, active row']];
    const configs = [['light', null, 'Light'], ['dark', 'graphite', 'Warm Graphite'], ['dark', 'slate', 'Slate'], ['dark', 'harbor', 'Harbor'], ['dark', 'sage', 'Sage']];
    const keep = [root.dataset.theme, root.dataset.palette];
    let rows = '';
    for (const [fg, use] of FG) {
      rows += `<tr><th>${fg}<small>${use}</small></th>`;
      for (const [t, p] of configs) {
        root.dataset.theme = t; if (p) root.dataset.palette = p; else delete root.dataset.palette;
        const f = read(fg);
        const cells = BG.filter(([b]) => fg === 'text-selected' ? b === 'surface-selected' : b !== 'surface-selected').map(([b]) => ratio(f, read(b)));
        const min = Math.min(...cells);
        rows += `<td class="${min >= 4.5 ? 'ok' : min >= 3 ? 'mid' : 'bad'}">${min.toFixed(2)}</td>`;
      }
      rows += '</tr>';
    }
    root.dataset.theme = keep[0]; if (keep[1]) root.dataset.palette = keep[1]; else delete root.dataset.palette;
    probe.remove();
    host.innerHTML = `<header class="sheet-head"><h1>Measured contrast · shell status words and secondary text</h1><p>Lowest ratio of each foreground across workspace, rail/title bar and summary strip backgrounds (selected text: on the pill). Computed in the page from the resolved tokens (WCAG 2 relative luminance). 4.5 is the target for text.</p></header>
      <table class="ct"><thead><tr><th>Foreground</th>${configs.map(c => `<th>${c[2]}</th>`).join('')}</tr></thead><tbody>${rows}</tbody></table>`;
  }

  // ---------------------------------------------------------------- decision boards
  const mini = (html, w, h, cap, crop) => `<figure class="cell${crop ? ' cell--auto' : ''}"><figcaption>${cap}</figcaption><div class="mini" data-w="${w}" data-h="${h}"${crop ? ` data-crop="${crop}"` : ''}><div class="mini-in">${html}</div></div></figure>`;
  function board(title, q, left, right, foot = '') {
    return `<div class="bd"><header class="bd-head"><h1>${title}</h1><p>${q}</p></header>
      <div class="bd-cols"><section class="bd-col bd-col--a"><h2><span class="bd-tag">Default · recommended</span>${left.t}</h2>${left.html}</section>
      <section class="bd-col bd-col--b"><h2><span class="bd-tag bd-tag--alt">Alternative</span>${right.t}</h2>${right.html}</section></div>${foot}</div>`;
  }
  const narrowBoard = () => window.innerWidth < 1000;
  S['d1-board'] = () => {
    const [w, h] = narrowBoard() ? [760, 560] : [1440, 900];
    const d = f => shell({ domain: 'design', frame: f, crumbs: designCrumbs, main: designModule(), gs: 'folded', appearance: 'system' });
    const k = f => shell({ domain: 'work', frame: f, crumbs: workCrumbs, sline: 'unreachable', main: workModule({ paused: true }), gs: 'folded', appearance: 'system' });
    const cost = narrowBoard() ? ['Workspace 696 × 520', 'Below 1000 px the desk docks to the window: identical to (a)'] : ['Workspace 1376 × 860 · one leading corner · no shadow', 'Workspace 1368 × 852 (−8 w, −8 h) · elev-2 on the largest surface · companion inspector costs 16 px more'];
    // 1:1 crop of the bottom-right corner, where the desk's gutter and shadow live.
    const corner = f => narrowBoard() ? '' : `<figure class="cell cell--auto"><figcaption>Bottom-right corner at 1:1</figcaption><div class="mini mini--corner" data-w="${w}" data-h="${h}" data-crop="560" data-crop-h="120" data-ox="${w - 560}" data-oy="${h - 120}"><div class="mini-in">${k(f)}</div></div></figure>`;
    return board('D1 · Frame', `Flat frame (build spec §1) or Meridian’s desk-and-sheets, on the Design board and Work, at ${w} × ${h}.`,
      { t: 'Flat frame', html: mini(d('flat'), w, h, 'Design board') + mini(k('flat'), w, h, 'Work · unreachable') + corner('flat') + `<p class="bd-cost">${cost[0]}</p>` },
      { t: 'Desk and sheets', html: mini(d('desk'), w, h, 'Design board') + mini(k('desk'), w, h, 'Work · unreachable') + corner('desk') + `<p class="bd-cost">${cost[1]}</p>` });
  };
  S['d7-board'] = () => {
    const [w, h] = narrowBoard() ? [760, 560] : [1440, 900];
    const a = shell({ domain: 'work', crumbs: workCrumbs, sline: 'sample', main: workModule(), gs: 'open', appearance: 'system', chip: { k: 'sample', full: '2 on sample data', short: '2', aria: '' }, pips: {} });
    const b = shell({ domain: 'work', crumbs: workCrumbs, sline: 'sample', main: workModule({ dock: true }).replace('<div class="mod">', `<div class="mod${narrowBoard() ? ' mod--drawer' : ''}">`), appearance: 'system', chip: { k: 'sample', full: '2 on sample data', short: '2', aria: '' }, pips: {} });
    const notes = narrowBoard() ? ['Folded bar by default at 760; opened here it takes 188 px and never covers the board', 'The navigator is a drawer at 760, so the dock only exists while the drawer is open over the board'] : ['Below the module, full width; the board keeps its columns and all navigation', 'Navigator loses ~320 px: Boards and Plan week drop below the fold at 900 px tall'];
    return board('D7 · Getting started home', `Workspace row (Phase 1, refined) or Meridian’s navigator dock, opened, at ${w} × ${h}.`,
      { t: 'Workspace row', html: mini(a, w, h, 'Work · Getting started open') + `<p class="bd-cost">${notes[0]}</p>` },
      { t: 'Navigator dock', html: mini(b, w, h, 'Work · Getting started docked') + `<p class="bd-cost">${notes[1]}</p>` });
  };
  // D6: crumbs + search vs omnibar
  function omniHtml(o) {
    const n = o.segs.length;
    const segs = o.segs.map((s, i) => `<span class="omni-item${i === n - 1 ? ' is-leaf' : ''}${i > 0 && i < n - 1 ? ' is-mid' : ''}">${i ? '<span class="omni-sep">/</span>' : ''}<button class="omni-seg" type="button">${s}</button></span>`);
    if (n > 2) segs.splice(1, 0, '<span class="omni-item omni-ell" aria-hidden="true"><span class="omni-sep">/</span><span class="omni-seg">…</span></span>');
    return `<div class="omni${o.open ? ' is-open' : ''}" role="${o.open ? 'combobox' : 'button'}" aria-label="Location and search">${ic('search', 'ic--sm')}<span class="omni-path">${segs.join('')}</span>${o.open ? '<span class="caret"></span>' : ''}${kbd('Ctrl', 'K')}</div>`;
  }
  S['d6-board'] = () => {
    const nb = narrowBoard();
    const deep = ['Wiki', 'App Development', 'Guides', 'Pricing a market stall'];
    const crumbsDeep = [{ label: 'Wiki', icon: 'wiki' }, { label: 'App Development' }, { label: 'Guides' }, { label: 'Pricing a market stall' }];
    const strip = (o, w, h, cap) => mini(shell(Object.assign({ domain: 'wiki', main: wikiModule(), appearance: 'system', sline: 'checking', chip: { k: 'checking', full: 'Wiki indexing', short: '1', aria: '' }, pips: { wiki: 'checking' } }, o)), w, h, cap, w === 1440 ? 940 : (nb ? 600 : w));
    const H = 150;
    const left = (nb ? '' : strip({ crumbs: crumbsDeep.slice(0, 2) }, 1440, H, '1440 · shallow (first 940 px shown)') + strip({ crumbs: crumbsDeep }, 1440, H, '1440 · deep path: every segment clickable'))
      + strip({ crumbs: crumbsDeep }, 760, H, '760 · deep path: middle collapses to …; domain and leaf stay (first 600 px)')
      + strip({ crumbs: crumbsDeep, ret: 'Back to Work · Status board' }, 760, H, '760 · deep path with Back');
    const right = (nb ? '' : strip({ omni: { segs: deep.slice(0, 2) } }, 1440, H, '1440 · shallow: path inside the bar (first 940 px)') + strip({ omni: { segs: deep } }, 1440, H, '1440 · deep path: segments clickable inside the bar'))
      + strip({ omni: { segs: deep } }, 760, H, '760 · deep path: domain kept (not “W.”), middle collapses')
      + strip({ omni: { segs: deep, open: true }, ret: 'Back to Work · Status board' }, 760, H, '760 · with Back: the bar shrinks to fit');
    return board('D6 · Location and search', 'Separate clickable crumbs + search field (Phase 1) or the location inside the search bar (Meridian’s omnibar).',
      { t: 'Crumbs + search', html: left + '<p class="bd-cost">Location reads left-to-right where the eye starts; search is always the same empty field. Two targets, two jobs.</p>' },
      { t: 'Omnibar', html: right + '<p class="bd-cost">One centred bar. Saves ~200 px at 1440, but the bar must be both a path and a field: clicking a segment navigates, clicking elsewhere opens search.</p>' });
  };
  // D2: storyboard of the domain switch
  const bez = (x1, y1, x2, y2) => t => { let a = 0, b = 1, m = 0; for (let i = 0; i < 30; i++) { m = (a + b) / 2; const x = 3 * (1 - m) ** 2 * m * x1 + 3 * (1 - m) * m * m * x2 + m ** 3; x < t ? a = m : b = m; } return 3 * (1 - m) ** 2 * m * y1 + 3 * (1 - m) * m * m * y2 + m ** 3; };
  const enter = bez(0.05, 0.7, 0.1, 1), exit = bez(0.4, 0, 1, 1);
  const TIMES = [0, 45, 90, 140, 190, 240];
  function sbFrame(t, dist, dir) {
    const oOld = Math.max(0, 1 - exit(Math.min(1, t / 90)));
    const p = enter(Math.min(1, t / 240));
    return `<div class="sb-frame" data-o-old="${oOld.toFixed(2)}" data-o-new="${p.toFixed(2)}" data-y="${(dir * dist * (1 - p)).toFixed(1)}"><span class="sb-tb"></span><span class="sb-rail"><i></i><i></i><i class="${t > 0 ? 'sb-sel' : ''}"></i><i class="${t === 0 ? 'sb-sel' : ''}"></i></span>
      <span class="sb-ws"><span class="sb-page sb-old"><b>Wiki</b><em></em><em></em></span><span class="sb-page sb-new"><b>Work</b><em></em><em></em><em></em></span></span><span class="sb-t">${t} ms</span><span class="sb-v">old ${(oOld * 100).toFixed(0)}% · new ${(p * 100).toFixed(0)}% · y ${(dir * dist * (1 - p)).toFixed(1)} px</span></div>`;
  }
  S['d2-board'] = () => {
    const strip = (dist, dir) => `<div class="sb-strip">${TIMES.map(t => sbFrame(t, dist, dir)).join('')}</div>`;
    return board('D2 · Domain switch motion', 'Wiki → Work by Ctrl+3 (moving up the rail). Frames sampled from the real curves: old page out at fast 90 ms (ease-exit), new page in at slow 240 ms (ease-enter).',
      { t: 'Synthesis page transition', html: strip(8, 1) + `<table class="sb-tab"><tr><th>Out</th><td>opacity → 0 · 90 ms · ease-exit</td></tr><tr><th>In</th><td>opacity + rise 8 px (distance-md) · 240 ms · ease-enter</td></tr><tr><th>Back</th><td>fade only, 160 ms, no rise</td></tr><tr><th>Settings</th><td>same as any switch</td></tr><tr><th>Reduced</th><td>instant swap</td></tr><tr><th>Per day</th><td>~60 switches × 8 px: the pill already says where you went</td></tr></table>` },
      { t: 'Directional deck ±24 px', html: strip(24, -1) + `<table class="sb-tab"><tr><th>Out</th><td>opacity → 0 · 90 ms</td></tr><tr><th>In</th><td>from 24 px above (up the rail) or below (down) · 240 ms</td></tr><tr><th>Back</th><td>fade only</td></tr><tr><th>Settings</th><td>slower 360 ms from below</td></tr><tr><th>Reduced</th><td>instant swap</td></tr><tr><th>Per day</th><td>~60 × 24 px: three times the synthesis distance</td></tr></table>` },
      '<div class="bd-play"><button class="btn" type="button" id="play">Play both</button><span>Live: both columns replay with the real tokens (instant under reduced motion).</span></div>');
  };

  // ---------------------------------------------------------------- gallery
  function gallery() {
    const shots = [['design', 'Design board · Work unreachable elsewhere'], ['work', 'Work · unreachable, with Back'], ['settings', 'Settings › Overview'], ['palette', 'Typed palette'], ['palette-none', 'No results · Wiki indexing'], ['palette-dark', 'Dark palette nested page'], ['shortcuts', '? shortcut page'], ['sources', 'Sources popover'], ['status', 'Status line, every state'], ['gs-open', 'Getting started open'], ['gs-folded', 'Getting started folded'], ['gs-progress', 'One step in progress'], ['settings-locked', 'Locked-on value + where to go'], ['settings-updates', 'Whole category locked'], ['recovery', 'Recovery toast']];
    const fig = (s, cap) => `<figure class="g-shot"><a href="?screen=${s}&theme=${theme}"><img src="renders/${s}-${theme}.png" alt="${cap}, ${theme}" loading="lazy"></a><figcaption>${cap} · <a href="renders/${s}-narrow-${theme}.png">760</a></figcaption></figure>`;
    const boards = [['d1', 'D1 frame'], ['d2', 'D2 motion'], ['d6', 'D6 crumbs vs omnibar'], ['d7', 'D7 Getting started home']];
    const fc = ['design', 'palette', 'sources', 'settings-locked', 'gs-open'];
    return `<div class="g"><header class="g-head"><h1>Quiet Frame · round 2</h1><nav><a href="?theme=light">Light</a> · <a href="?theme=dark">Dark</a></nav></header>
      <p class="g-lede"><b>Concept.</b> Round 2 renders the Phase 2 build spec as the default, on round 1’s fictional data, without redesigning it: one flat frame; a 40 px title bar with project, Back, clickable crumbs, one search field, a labelled Sources chip and appearance; a 64 px rail whose pips appear only when a source needs attention; a 28 px status line that exists only when the domain is not Ready; Getting started as a workspace row; Settings in the same frame with one Back. Each risky decision is drawn twice on the same screens: default on the left, alternative on the right. Everything is class-based under <code>style-src 'self'</code>.</p>
      <h2>Key screens (${theme}) · click for the live screen</h2><div class="g-grid">${shots.map(([s, c]) => fig(s, c)).join('')}</div>
      <h2>Decision boards</h2><div class="g-grid g-grid--2">${boards.map(([d, c]) => `<figure class="g-shot"><a href="?screen=${d}-board&theme=light"><img src="renders/${d}-board-light.png" alt="${c}" loading="lazy"></a><figcaption>${c} · <a href="renders/${d}-board-narrow-light.png">760</a></figcaption></figure>`).join('')}</div>
      <h2>Forced colours (Chromium emulation, real capture)</h2><div class="g-grid">${fc.map(s => `<figure class="g-shot"><img src="renders/fc-${s}-dark.png" alt="${s} forced colours dark" loading="lazy"><figcaption>${s} · <a href="renders/fc-${s}-light.png">light HC</a></figcaption></figure>`).join('')}</div>
      <h2>Measured contrast</h2><div class="g-grid g-grid--2"><figure class="g-shot"><a href="?screen=contrast&theme=light"><img src="renders/contrast-light.png" alt="Measured contrast table" loading="lazy"></a><figcaption>Status words and secondary text, light and all four dark palettes, computed live from the tokens</figcaption></figure></div>
      <h2>Motion lab</h2><div class="g-lab"><div class="g-lab-frame"><div class="mini" data-w="1440" data-h="900"><div class="mini-in" id="lab">${S.work()}</div></div></div>
      <div class="g-lab-ctl"><button class="btn" data-lab="switch">Switch domain</button><button class="btn" data-lab="palette">Open palette</button><button class="btn" data-lab="pop">Sources popover</button><button class="btn" data-lab="toast">Recovery toast</button><button class="btn" data-lab="gs">Fold / open Getting started</button><p>Respects prefers-reduced-motion: every move becomes instant or a 90 ms fade.</p></div></div></div>`;
  }

  // ---------------------------------------------------------------- mount
  root.dataset.theme = theme; if (theme === 'dark') root.dataset.palette = darkPalette;
  const host = document.getElementById('app');
  if (screenName && S[screenName]) {
    host.className = 'screen-host' + (/board$|^status$|^contrast$/.test(screenName) ? ' screen-host--sheet' : '');
    host.innerHTML = S[screenName]();
  } else {
    host.className = 'gallery-host';
    host.innerHTML = gallery();
  }
  document.title = `Quiet Frame r2${screenName ? ' · ' + screenName : ''}`;

  // CSSOM: mini-frame scale and storyboard values (allowed under style-src 'self').
  function fitMinis() {
    document.querySelectorAll('.mini').forEach(m => {
      const w = +m.dataset.w, h = +m.dataset.h, cell = m.parentElement;
      const cap = cell.querySelector('figcaption');
      const availW = cell.clientWidth, availH = cell.classList.contains('cell') && cell.dataset.fitH !== 'no' ? cell.clientHeight - (cap ? cap.offsetHeight + 6 : 0) : Infinity;
      const crop = +m.dataset.crop || 0;
      const fixed = m.classList.contains('mini--corner');
      const s = fixed ? Math.min(1, availW / crop) : crop ? availW / crop : Math.min(availW / w, availH > 0 ? availH / h : availW / w);
      m.style.setProperty('--s', s.toFixed(4)); m.style.setProperty('--mini-w', w); m.style.setProperty('--mini-h', h);
      if (crop) m.style.setProperty('--crop-w', crop);
      if (fixed) { m.style.setProperty('--crop-h', m.dataset.cropH); m.style.setProperty('--ox', m.dataset.ox); m.style.setProperty('--oy', m.dataset.oy); }
    });
  }
  // Crumb shrink step 1 (build spec §3.1): collapse middle segments to "…" when the path overflows its zone.
  // The builder does this with a ResizeObserver; here it is measured once after layout.
  function fitCrumbs() {
    document.querySelectorAll('.tb-start').forEach(z => {
      const c = z.querySelector('.crumbs'); if (!c) return;
      c.classList.remove('is-collapsed');
      c.classList.add('is-measuring');
      const over = z.scrollWidth > z.clientWidth + 1;
      c.classList.remove('is-measuring');
      if (over) c.classList.add('is-collapsed');
    });
  }
  fitCrumbs();
  measureContrast();
  fitMinis(); fitMinis(); // second pass: fixed-size crops settle first, then the flexible cells
  window.addEventListener('resize', fitMinis);
  document.querySelectorAll('.sb-frame').forEach(f => {
    f.style.setProperty('--o-old', f.dataset.oOld); f.style.setProperty('--o-new', f.dataset.oNew); f.style.setProperty('--y', f.dataset.y + 'px');
  });
  const play = document.getElementById('play');
  if (play) play.addEventListener('click', () => { document.querySelectorAll('.bd-col').forEach(c => { c.classList.remove('is-playing'); void c.offsetWidth; c.classList.add('is-playing'); }); });

  // Motion lab: real class toggles on a live shell
  const lab = document.getElementById('lab');
  if (lab) {
    let d = 2;
    document.querySelectorAll('[data-lab]').forEach(b => b.addEventListener('click', () => {
      const k = b.dataset.lab, sh = lab.querySelector('.shell');
      if (k === 'switch') { d = (d + 1) % 4; const r = sh.querySelector('.rail'); r.dataset.sel = d; r.querySelectorAll('.ri').forEach((x, i) => x.toggleAttribute('aria-current', i === d));
        const m = sh.querySelector('.main'); m.classList.remove('page-in'); void m.offsetWidth; m.classList.add('page-in');
        const leaf = sh.querySelector('.crumb-leaf'); if (leaf) { leaf.textContent = ['Canvas', 'Overview', 'Status board', 'Home'][d]; leaf.classList.remove('roll'); void leaf.offsetWidth; leaf.classList.add('roll'); } }
      if (k === 'palette') { const ex = sh.querySelector('.pal'); if (ex) { sh.querySelector('.scrim').remove(); ex.remove(); } else sh.insertAdjacentHTML('beforeend', typedPalette()); }
      if (k === 'pop') { const w = sh.querySelector('.chip-wrap'); const ex = w.querySelector('.pop'); ex ? ex.remove() : w.insertAdjacentHTML('beforeend', sourcesPopover()); }
      if (k === 'toast') { const ws = sh.querySelector('.ws'); ws.querySelector('.toasts')?.remove(); ws.insertAdjacentHTML('beforeend', `<div class="toasts"><div class="toast" role="status">${shape('ready')}<span class="grow">Work is reachable again · checked 10:51</span></div></div>`); }
      if (k === 'gs') { const g = sh.querySelector('.gs'); g.outerHTML = gettingStarted(g.classList.contains('gs--folded') ? 'open' : 'folded'); }
    }));
  }
})();
