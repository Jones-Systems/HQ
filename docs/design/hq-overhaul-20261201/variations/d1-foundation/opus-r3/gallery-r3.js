/* Round-3 screens: R-finding sheets, the D4 / D6 / D7 boards and the drop-spring test.
   gallery.js calls window.R3SCREENS(helpers) before mounting, then window.R3MEASURE(tools) after mounting.
   Markup uses classes only; computed numbers come from gen/r3-data.js (tools/measure_r3.py) or live computed styles. */
(function () {
  'use strict';
  const D = window.R3 || {};
  const f2 = (v) => (v == null ? '–' : Number(v).toFixed(2));
  const cap = (s) => s[0].toUpperCase() + s.slice(1);

  window.R3SCREENS = function (h) {
    const { btn, iconBtn, field, tf, check, radio, sw, swRow, seg, chip, status, menu, listbox, tooltip, save, ico, pane, mx, section, readout, titlebar, rail, card, workScreen, secnavWork, strip, F, bl, theme, palette, themeLabel, hues } = h;
    const tid = theme === 'light' ? 'light' : palette;
    const S = [];
    const table = (head, rows, cls = '') => `<table class="r3-table ${cls}"><thead><tr>${head.map((c) => `<th>${c}</th>`).join('')}</tr></thead><tbody>${rows.map((r) => `<tr>${r.map((c) => `<td>${c}</td>`).join('')}</tr>`).join('')}</tbody></table>`;

    /* ------------------------------------------------------------ R-finding fixes sheet */
    const r13 = (D.r13 || {})[tid] || {};
    const r5rows = Object.entries(D.r5 || {}).map(([k, v]) => [k, f2(v[0]), f2(v[1]), f2(v[3]), f2(v[4]), f2(v[5])]);
    const cand = theme === 'light' ? `<div class="r3-cands">${[['r2 thumb', ''], ['A · fill + 1px accent ring', 'hq-seg--candA'], ['B · #C2D3EF + 1px border-control', 'hq-seg--candB']].map(([n, c]) => `<div class="stack"><span class="note">${n}</span><div class="row">${seg(['Board', 'List', 'Calendar'], 0, { cls: c })}${seg(['Board', 'List', 'Calendar'], 0, { cls: c, hover: 1 })}</div><div class="row">${seg(['Board', 'List', 'Calendar'], 0, { cls: c, focus: 0 })}${seg(['Day', 'Week', 'Month'], 1, { cls: c, sm: true })}</div></div>`).join('')}</div>${table(['Light candidate', 'fill vs track', 'edge vs track', 'unselected hover (= track) vs thumb', 'thumb hover vs thumb', 'text-selected on fill'], r5rows)}` : `<p class="note">Light-thumb candidates are drawn on the light render. Here the DEV-1 track already separates the thumb (live readout above).</p>`;
    const r4rows = Object.entries(D.r4 || {}).map(([k, v]) => [{ light: 'Light', base: 'Base dark', slate: 'Slate', graphite: 'Warm Graphite', harbor: 'Harbor', sage: 'Sage' }[k], f2(v[0]), f2(v[1]), f2(v[2]), f2(v[3])]);
    S.push(section('r3-fixes', 'Round-3 fixes: R1, R2, R4, R5, R13', 'N1–N4 applied · numbers live from computed styles unless marked', `
      <div class="cols c3">
        ${pane('R1 · pressed toggle = selected fill + 600 + 1px border-control edge (N1); pressed chip shows its check glyph', `<div class="row">${btn('Wrap lines', { pressed: false })}${btn('Wrap lines', { pressed: true })}${btn('Wrap lines', { pressed: true, st: 'hover' })}${btn('Wrap lines', { pressed: true, st: 'focus' })}</div><div class="row gap-top-s">${chip('This week', { pressed: false })}${chip('This week', { pressed: true })}${chip('This week', { pressed: true, st: 'hover' })}${btn('Wrap lines', { pressed: true, disabled: true })}</div>${readout('r1')}`)}
        ${pane('R2 · key edge: exempt sub-3:1 edge in light only; dark and palettes use border-control (N2)', `<div class="row">${btn('Duplicate', { icon: 'i-copy' })}${btn('Cancel')}${btn('Choose folder…', { icon: 'i-folder' })}</div><div class="row gap-top-s">${btn('Duplicate', { icon: 'i-copy', st: 'hover' })}${chip('Market prep', { hue: 'teal' })}${chip('stall', { x: true })}${iconBtn('i-side-r', 'Toggle inspector', { edged: true })}</div>${readout('r2')}`)}
        ${pane('R13 · disabled: field keeps the field fill with a border-subtle edge; marks use --hq-mark-disabled', `<div class="cols c2">${tf('Enabled', { value: 'Local projects' })}${tf('Disabled', { value: 'Local projects', st: 'disabled' })}</div><div class="row gap-top-s">${check('Off', 'false', { disabled: true })}${check('On', 'true', { disabled: true })}${check('Mixed', 'mixed', { disabled: true })}${radio('On', true, { disabled: true })}</div><div class="row gap-top-s"><span class="note">Switch off / on, disabled</span>${sw(false, { disabled: true })}${sw(true, { disabled: true })}<span class="note">enabled</span>${sw(false)}${sw(true)}</div><p class="note">Mark on control-disabled: ${f2(r13.before)} with text-disabled → ${f2(r13.after)} with mark-disabled <code>${r13.mark || ''}</code> · text-disabled on field ${f2(r13.fieldText)} (generated)</p>`)}
      </div>
      <div class="cols c2 gap-top">
        ${pane('R5 · segment hover changes text only (N3); focus ring inset −2px (N4)', `<div class="row">${seg(['Board', 'List', 'Calendar'], 0)}${seg(['Board', 'List', 'Calendar'], 0, { hover: 1 })}${seg(['Board', 'List', 'Calendar'], 1, { focus: 1 })}</div>${readout('r5')}${cand}`)}
        ${pane('R4 · D5 board numbers, corrected: the alt thumb’s boundary is its key edge, not its fill (generated)', `${table(['Theme', 'default fill vs sunken track', 'alt key fill vs track', 'alt key-edge vs track, r2 65%', 'alt key-edge vs track, r3 (N2)'], r4rows)}<p class="note">Light 1.47 and Warm Graphite 2.84 are the r2 values the critique asked to print. Under N2 the dark alt edge becomes border-control, 4.60–5.00. The D5 default stays (a) for the single-selection rule, not for contrast.</p>`)}
      </div>`));

    /* ------------------------------------------------------------ R9 hue order on Work cards (light) */
    const L2 = [['Planning', 'blue'], ['Errands', 'amber'], ['Market prep', 'teal'], ['Larkspur', 'pink'], ['Garden', 'lime'], ['Stall build', 'coral'], ['Studio', 'violet'], ['Health', 'green'], ['Swim', 'cyan'], ['Someday', 'grey']];
    const titles = ['Plan the winter stall rota', 'Renew the library card', 'Book the stall permit', 'Order tea samples', 'Mulch the raised beds', 'Cut the awning poles', 'Sketch the new sign', 'Book a check-up', 'Swim at the lido', 'Learn to bind books'];
    const r9 = D.r9 || {};
    const r9Board = (cls) => `<div class="r9-board ${cls}">${[0, 1, 2, 3].map((c) => `<div class="col"><header>${['First five (1–3)', 'First five (4–5)', 'Next (6–8)', 'Next (9–10)'][c]}</header>${[[0, 1, 2], [3, 4], [5, 6, 7], [8, 9]][c].map((i) => card(titles[i], `${i + 1}. ${L2[i][0]}`, L2[i][1], '')).join('')}</div>`).join('')}</div>`;
    S.push(section('hue-order', 'R9 · L2 hue assignment order on Work cards', `blue, amber, teal, pink, lime, then coral, violet, green, cyan, grey · light`, `<div class="board2">
      <section>${bl('Dot', '8px', 'today’s --hq-size-dot')}${r9Board("d8")}<p class="note gap-top-s">Light OKLab ΔE: first five of the L2 order ${Number(r9.minDE5).toFixed(3)} (${(r9.pair5 || []).join(" / ")}); all ten ${Number(r9.minDE).toFixed(3)} (${(r9.pair || []).join(" / ")}). Assign the first five first.</p></section>
      <section>${bl('Dot', '10px', 'proposed for label dots on cards only')}${r9Board('d10')}</section></div>
      <p class="note gap-top-s">Light hues. OKLab ΔE: first five of the L2 order ${Number(r9.minDE5).toFixed(3)} (${(r9.pair5 || []).join(' / ')}); all ten ${Number(r9.minDE).toFixed(3)} (${(r9.pair || []).join(' / ')}). Categories past the fifth reuse hues that sit 0.048 apart at worst, so modules should assign the first five first.</p>`));

    /* ------------------------------------------------------------ D4 light canvas boards */
    const d4v = D.d4 || { default: [], alt: [] };
    const d4Bar = (which, sub, v) => `<div class="d4-bar">${bl('D4', which, sub)}<span class="d4-nums">canvas : surface <b>${Number(v[0]).toFixed(3)}</b> · text-subtle on canvas <b>${f2(v[2])}</b> · title-bar search edge on canvas <b>${f2(v[4])}</b> · border-control on field ${f2(v[5])} · nav : canvas ${Number(v[8]).toFixed(3)} · selected on canvas ${Number(v[7]).toFixed(3)}</span></div>`;
    const art = (k) => `<div class="art art-${k}" data-hq-content></div>`;
    const dCard = (t, meta, k, sel) => `<div class="hq-card dcard"${sel ? ' aria-selected="true"' : ''}>${art(k)}<b>${t}</b><span class="meta">${meta}</span></div>`;
    const secnav = (eb, items) => `<nav class="secnav"><span class="eb">${eb}</span>${items.map(([l, i, on, c]) => `<a class="${on ? 'on' : ''}">${ico(i, 'hq-ico hq-ico--sm')}${l}${c ? `<span class="c">${c}</span>` : ''}</a>`).join('')}</nav>`;
    const shell = (dom, crumbs, nav, main, cls = '') => `<div class="app d4-app ${cls}">${titlebar(crumbs)}${rail(dom)}${nav}<main class="main">${main}</main></div>`;
    const design = shell('design', ['Design', 'Larkspur Tea Co.'], secnav('Projects', [['Larkspur Tea Co.', 'i-folder', 1, 8], ['Atlas Weekend Market', 'i-folder', 0, 5], ['Home', 'i-folder', 0, 2]]),
      `<div class="ph"><h1>Larkspur Tea Co.</h1>${status('neutral', '8 canvases')}<span class="sp"></span>${btn('Export', { icon: 'i-upload' })}${btn('New canvas', { v: 'primary', icon: 'i-plus' })}</div><div class="toolbar">${seg([['Grid', 'i-grid'], ['List', 'i-list']], 0, { icons: true, sm: true })}<span class="sep"></span>${chip('Packaging', { hue: 'amber' })}${chip('Labels', { hue: 'teal' })}${chip('Signage', { hue: 'violet' })}<span class="sp"></span>${field({ sm: true, icon: 'i-search', ph: 'Filter canvases' })}</div><div class="dgrid">${[['Tin label, front', 'Packaging · 14:02', 1, 1], ['Tin label, back', 'Packaging · yesterday', 2], ['Tasting card', 'Labels · 2 Dec', 3], ['Price board', 'Signage · 30 Nov', 4], ['Stall banner', 'Signage · 28 Nov', 2], ['Gift tag', 'Labels · 27 Nov', 1], ['Loyalty stamp', 'Labels · 25 Nov', 4], ['Menu strip', 'Signage · 20 Nov', 3]].map(([t, m, k, s]) => dCard(t, m, k, s)).join('')}</div>`, 'd4-design');
    const days = ['Mon 7', 'Tue 8', 'Wed 9', 'Thu 10', 'Fri 11', 'Sat 12', 'Sun 13'];
    const posts = [[['Tasting table preview', 'pink', 'Photos', '09:00'], ['Stall map', 'teal', 'Forum', '18:30']], [['Winter blend notes', 'blue', 'Newsletter', '08:00']], [['Behind the stall', 'coral', 'Shorts', '12:00'], ['Opening hours', 'teal', 'Forum', '17:00']], [['Brewing guide, part 2', 'amber', 'Blog', '10:00']], [['Market weekend', 'pink', 'Photos', '09:00'], ['Packing the van', 'coral', 'Shorts', '19:00']], [['Live from the square', 'pink', 'Photos', '11:00']], []];
    const post = ([t, hue, plat, time]) => `<div class="hq-card post"><span class="lbl hue-${hue}"><span class="hq-dot"></span>${plat}</span><b>${t}</b><span class="meta hq-num">${time}</span></div>`;
    const social = shell('social', ['Social', 'Atlas Weekend Market', 'Planner'], secnav('Atlas Weekend Market', [['Planner', 'i-cal', 1], ['Drafts', 'i-draft', 0, 4], ['Published', 'i-check', 0, 31], ['Inbox', 'i-msg', 0, 6]]),
      `<div class="ph"><h1>Planner</h1><span class="sp"></span>${seg(['Week', 'Month'], 0, { sm: true })}${btn('New post', { v: 'primary', icon: 'i-plus' })}</div><div class="toolbar">${['Photos', 'Shorts', 'Newsletter', 'Forum', 'Blog'].map((p, i) => chip(p, { hue: ['pink', 'coral', 'blue', 'teal', 'amber'][i], pressed: i < 3 ? undefined : undefined })).join('')}<span class="sp"></span>${btn('Today')}${iconBtn('i-chev-left', 'Previous week', { edged: true })}${iconBtn('i-chev-right', 'Next week', { edged: true })}</div><div class="week">${days.map((d, i) => `<div class="wcol"><header>${d}</header>${posts[i].map(post).join('')}</div>`).join('')}</div>`, 'd4-social');
    const settings = shell('settings', ['Settings', 'Work'], secnav('Settings', [['General', 'i-gear'], ['Appearance', 'i-sun'], ['Design', 'i-design'], ['Social', 'i-social'], ['Work', 'i-work', 1], ['Wiki', 'i-wiki']]),
      `<div class="ph"><h1>Work</h1><span class="sp"></span>${save('saved')}</div><div class="set-body"><section class="set-panel"><h2>Projects</h2>${tf('Projects folder', { value: 'Local projects', help: 'Items are stored as files in this folder.' })}<div class="row">${btn('Choose folder…', { icon: 'i-folder' })}${btn('Reveal')}</div>${tf('Default project', { select: true, value: 'Atlas Weekend Market' })}</section><section class="set-panel"><h2>Calendar</h2>${tf('Week starts on', { select: true, value: 'Monday' })}${swRow('Show weekends on the calendar', true)}${swRow('Show completed items', false)}${check('Ask before deleting a label', 'true')}</section><section class="set-panel"><h2>Danger zone</h2><p class="note">Resetting keeps your items and files.</p><div class="row">${btn('Export settings', { icon: 'i-upload' })}${btn('Reset Work settings', { v: 'danger-ghost' })}</div></section></div>`, 'd4-settings');
    const d4screens = { design, work: workScreen(), social, settings };
    Object.entries(d4screens).forEach(([k, scr]) => {
      S.push(section('d4-' + k, '', '', `<div class="d4-wrap"><section class="d4-half d4-def">${d4Bar('default', '#ECEFF4 canvas · border-control #7A889E', d4v.default)}<div class="d4-win">${scr}</div></section><section class="d4-half d4-alt" data-hq-token-scope>${d4Bar('alt', 'today: #F3F5F9 canvas · border-control #8290A5', d4v.alt)}<div class="d4-win">${scr}</div></section></div>`, 'bleed'));
    });

    /* ------------------------------------------------------------ D6 hue graphic vs coloured label text */
    const d6 = (D.d6 || {})[tid];
    if (d6) {
      const names = { blue: 'Planning', amber: 'Errands', teal: 'Market prep', pink: 'Larkspur', lime: 'Garden', coral: 'Stall build', violet: 'Studio', green: 'Health', cyan: 'Swim', grey: 'Someday' };
      const plats = [['Photos', 'i-image', 'pink'], ['Shorts', 'i-play', 'coral'], ['Newsletter', 'i-msg', 'blue'], ['Forum', 'i-grid', 'teal'], ['Blog', 'i-draft', 'amber']];
      const srcs = [['Market calendar', 'teal', 'Stall setup', '07:00'], ['Home', 'cyan', 'Swim', '08:30'], ['Larkspur', 'pink', 'Supplier call', '10:00'], ['Studio', 'violet', 'Sign proofs', '13:00'], ['Errands', 'amber', 'Post office', '15:30'], ['Holidays', 'grey', 'Bank holiday', 'all day']];
      const lchip = (hue, alt) => `<span class="hq-chip hq-chip--hue hue-${hue}${alt ? ' d6-txt' : ''}">${alt ? '' : '<span class="hq-dot"></span>'}${names[hue]}</span>`;
      const pchip = ([n, i, hue], alt) => `<span class="hq-chip hue-${hue} d6-plat${alt ? ' d6-txt' : ''}">${ico(i, 'hq-ico hq-ico--sm')}${n}</span>`;
      const block = ([s, hue, t, time], alt) => `<div class="d6-block hue-${hue}${alt ? ' d6-txt' : ''}">${alt ? '' : '<span class="hq-dot"></span>'}<b>${t}</b><span class="when hq-num">${time}</span><span class="src">${s}</span></div>`;
      const half = (alt) => {
        const rows = d6.rows.map((r) => alt ? [`<span class="sw-dot hue-${r.hue}"></span>${r.hue}`, `<code>${r.textHex}</code>`, f2(r.textOnTint)] : [`<span class="sw-dot hue-${r.hue}"></span>${r.hue}`, `<code>${r.hex}</code>`, f2(r.dot), f2(r.dotTint), f2(r.label)]);
        const foot = alt ? `Coloured text: min ΔE <b>${Number(d6.tMinDE).toFixed(3)}</b> (${d6.tPair.join(' / ')}); first five of L2 ${Number(d6.tMinDE5).toFixed(3)} (${d6.tPair5.join(' / ')}). Lowest text-on-tint ${f2(d6.minText)}.` : `Graphic hues: min ΔE <b>${Number(d6.minDE).toFixed(3)}</b> (${d6.pair.join(' / ')}); first five of L2 ${Number(d6.minDE5).toFixed(3)} (${d6.pair5.join(' / ')}). Lowest dot on raised ${f2(d6.minDot)}; lowest label ${f2(d6.minLabel)}.`;
        return `<section class="${alt ? 'd6-alt' : 'd6-def'}">${bl('D6', alt ? 'alt' : 'default', alt ? 'label text in the hue, lifted to 4.5:1 on its tint; no dot' : 'hue on a dot or icon at ≥ 3:1; label in --hq-text')}
          <div class="d6-grid"><div class="stack">${pane('Work label chips', `<div class="row wrap">${Object.keys(names).map((hh) => lchip(hh, alt)).join('')}</div>`)}${pane('Social platform chips', `<div class="row wrap">${plats.map((p) => pchip(p, alt)).join('')}</div>`)}${pane('Calendar source blocks · Thu 10 Dec', `<div class="d6-cal">${srcs.map((s) => block(s, alt)).join('')}</div>`)}</div>
          ${pane(alt ? 'Generated text hues (tools/measure_r3.py)' : 'Generated graphic hues (spec §1.4)', table(alt ? ['Hue', 'text hex', 'text on tint'] : ['Hue', 'hex', 'dot on raised', 'dot on tint', 'label on tint'], rows, 'compact') + `<p class="note">${foot}</p>`)}</div></section>`;
      };
      S.push(section('d6', '', '', `<div class="board2 d6">${half(false)}${half(true)}</div>`, 'bleed'));
    }

    /* ------------------------------------------------------------ D7 dark float fill */
    const d7 = (D.d7 || {})[palette];
    if (d7 && theme === 'dark') {
      const miniMenu = `<div class="hq-menu d7-menu" role="menu"><div class="hq-menu-label">Card</div><div class="hq-menu-item" role="menuitem">${ico('i-pencil', 'hq-ico hq-ico--sm')}Rename<span class="kbd">F2</span></div><div class="hq-menu-item is-active" role="menuitem">${ico('i-copy', 'hq-ico hq-ico--sm')}Duplicate<span class="kbd">Ctrl D</span></div><div class="hq-menu-item" role="menuitem" aria-disabled="true">${ico('i-lock', 'hq-ico hq-ico--sm')}Archive (read-only)</div><div class="hq-menu-sep"></div><div class="hq-menu-item hq-menu-item--danger" role="menuitem">${ico('i-trash', 'hq-ico hq-ico--sm')}Delete card</div></div>`;
      const scenes = `<div class="d7-scenes">
        <div class="d7-scene s-menu"><span class="eb">Menu over a card</span><div class="hq-card wc d7-under"><b>Book the stall permit</b><div class="meta"><span class="lbl hue-teal"><span class="hq-dot"></span>Market prep</span><span class="due">${ico('i-cal', 'hq-ico hq-ico--sm')} <span class="hq-num">14 Dec</span></span></div><p class="note">Council form, two copies, fee paid on the day.</p></div>${miniMenu}</div>
        <div class="d7-scene s-pop"><span class="eb">Popover over a sheet</span><aside class="hq-sheet d7-sheet"><div class="hq-sheet-head"><h3>Draft the stall list</h3></div><div class="hq-sheet-body">${tf('Title', { value: 'Draft the stall list' })}${tf('Due', { value: '<span class="hq-num">12 Dec 2026</span>', icon: 'i-cal' })}</div></aside><div class="hq-popover d7-pop"><div class="stack">${tf('Due date', { value: '<span class="hq-num">18 Dec 2026</span>', icon: 'i-cal', help: 'Fri · in 17 days' })}<div class="row end">${btn('Clear', { v: 'ghost', sm: true })}${btn('Set date', { v: 'primary', sm: true })}</div></div></div></div>
        <div class="d7-scene s-tip"><span class="eb">Tooltip over a toolbar</span><div class="toolbar d7-tb">${btn('Filter', { icon: 'i-flag', sm: true })}${btn('Sort', { icon: 'i-down', sm: true })}${iconBtn('i-side-r', 'Toggle inspector', { edged: true, st: 'hover' })}<span class="sp"></span>${btn('New item', { v: 'primary', icon: 'i-plus', sm: true })}</div><div class="d7-tip">${tooltip('Toggle inspector', 'Ctrl \\')}</div></div>
        <div class="d7-scene s-list"><span class="eb">Listbox over a form</span><div class="d7-form pane">${tf('Status', { select: true, value: 'Next', st: 'focus' })}${tf('Project', { select: true, value: 'Atlas Weekend Market' })}${tf('Labels', { value: 'Market prep' })}</div><div class="d7-lb">${listbox()}</div></div></div>`;
      const mins = (n) => (/^(text|accent-text|danger|success|warning|info)/.test(n) && n !== 'text-disabled' ? 4.5 : /focus|border-control|hue|on-accent/.test(n) ? 3 : 0);
      const rowsA = d7.rows.map(([n, a]) => [n, mins(n) && a < mins(n) ? `<b class="fail">${f2(a)}</b>` : f2(a), mins(n) || '–']);
      const rowsB = d7.rows.map(([n, , b]) => [n, mins(n) && b < mins(n) ? `<b class="fail">${f2(b)}</b>` : f2(b), mins(n) || '–']);
      const failsB = d7.rows.filter(([n, , b]) => mins(n) && b < mins(n)).length;
      const k = d7.keyline || {};
      S.push(section('d7', '', '', `<div class="board2 d7">
        <section class="d7-def">${bl('D7', 'default (a′)', `floats keep raised ${d7.raised} · 18% ring + 1px shadow-ink keyline (DEV-4)`)}<p class="note">Keyline vs raised ${f2(k.keyRaised)} · ring vs keyline ${f2(k.ringKey)} · ring vs raised ${f2(k.ringRaised)}: a light-then-dark double edge, which a card (one border line) never has.</p>${scenes}<div class="d7-ref" data-hq-token-scope><span class="eb">Reference: r2 (a), same fill and ring, no keyline</span><div class="d7-scene s-menu"><div class="hq-card wc d7-under"><b>Book the stall permit</b><div class="meta"><span class="lbl hue-teal"><span class="hq-dot"></span>Market prep</span></div></div>${miniMenu}</div></div>${pane('Foregrounds on the float fill (a): every pair passes', table(['Foreground', 'on raised', 'min'], rowsA, 'compact'))}</section>
        <section class="d7-alt" data-hq-token-scope>${bl('D7', 'alt (b)', `lifted “Menus and popovers” fill ${d7.lifted} = raised + 8% text`)}<p class="note">Fill vs a raised card beneath ${f2((d7.rows.find((r) => r[0].startsWith('float fill vs raised')) || [])[2])} · vs surface ${f2((d7.rows.find((r) => r[0].startsWith('float fill vs surface')) || [])[2])}. ${failsB} foreground pairs drop below their minimum (bold).</p>${scenes}${pane('Foregrounds on the lifted fill (b)', table(['Foreground', 'on lifted', 'min'], rowsB, 'compact'))}</section></div>`, 'bleed'));
    }

    /* ------------------------------------------------------------ Drop-spring test + R6 save swap strips */
    const dsRow = (key, label, sub) => `<span class="rh">${label}<small>${sub}</small></span>${Array.from({ length: 10 }, (_, i) => `<div class="ds-frame" data-curve="${key}" data-i="${i}"><span class="ds-slot"></span><span class="ds-line"></span><div class="hq-card ds-card">Book the stall permit</div><span class="ds-y"></span></div>`).join('')}`;
    const saveR2 = `<div class="mini-save"><span class="wrap"><span class="anim m-word-out-r2">${h.spin}Saving…</span><span class="anim m-word-in">${ico('i-check', 'hq-ico hq-ico--sm')}Saved</span></span></div>`;
    const saveR3 = `<div class="mini-save"><span class="wrap"><span class="anim m-word-out">${h.spin}Saving…</span><span class="anim m-word-in">${ico('i-check', 'hq-ico hq-ico--sm')}Saved</span></span></div>`;
    S.push(section('drop-spring', 'Drop-spring test and save-word swap', 'drop: 10 frames over 160 ms, card released 24 px below its slot · accent line = slot top edge', `
      <div class="ds-strip"><span></span>${Array.from({ length: 10 }, (_, i) => `<span class="ch">${Math.round((i * 160) / 9)} ms</span>`).join('')}
        ${dsRow('gentle', 'ease-spring-gentle', 'token linear(), ζ 0.8')}${dsRow('snappy', 'ease-spring-snappy', 'token linear(), ζ 1.0')}${dsRow('eight', '8% comparison', 'ζ ' + ((D.spring || {}).eight || {}).zeta)}</div>
      <p class="note readout" data-readout="ds"></p>
      <div class="gap-top">${strip([['Saving… → Saved, r2', 'cross-fade: both words in one cell', saveR2], ['Saving… → Saved, r3', 'old word hidden at once; new fades in (N6)', saveR3]], F(10))}</div>`));
    return S;
  };

  window.R3MEASURE = function (t) {
    const { $$, R, edgeRatio, readouts, theme } = t;
    readouts.r1 = (s) => `toggle edge (border-control) on raised ${edgeRatio(s, '--hq-button-toggle-edge-on', '--hq-surface-raised')} · on surface ${edgeRatio(s, '--hq-button-toggle-edge-on', '--hq-surface')} · text-selected on selected ${R(s, '--hq-text-selected', '--hq-surface-selected')} · the pressed chip’s check glyph carries its state`;
    readouts.r2 = (s) => `key-edge on raised ${edgeRatio(s, '--hq-key-edge', '--hq-surface-raised')} · on surface ${edgeRatio(s, '--hq-key-edge', '--hq-surface')} · hover edge on raised ${edgeRatio(s, '--hq-key-edge-hover', '--hq-surface-raised')}${theme === 'light' ? ' (exempt: labelled text button; light only)' : ' (= border-control, ≥ 3)'} · label on key ${R(s, '--hq-text', '--hq-key')}`;
    readouts.r5 = (s) => `thumb vs track ${R(s, '--hq-segmented-thumb', '--hq-segmented-track')} · hovered segment shows the track, so hover vs thumb is ${R(s, '--hq-segmented-thumb', '--hq-segmented-track')} · hover label (text) on track ${R(s, '--hq-text', '--hq-segmented-track')} · rest label ${R(s, '--hq-text-muted', '--hq-segmented-track')}`;
    readouts.d5 = (s) => `thumb vs track ${R(s, s.closest('.d5-alt') ? '--hq-key' : '--hq-segmented-thumb', '--hq-segmented-track')}:1${s.closest('.d5-alt') ? ` · key-edge vs track ${edgeRatio(s, '--hq-key-edge', '--hq-segmented-track')}:1 (the alt’s real boundary)` : ''} · selected label ${s.closest('.d5-alt') ? R(s, '--hq-text', '--hq-key') : R(s, '--hq-text-selected', '--hq-segmented-thumb')}:1 · rest label ${R(s, '--hq-text-muted', '--hq-segmented-track')}:1`;
    /* drop-spring frames */
    const css = getComputedStyle(document.documentElement);
    const pts = (name) => ((css.getPropertyValue(name).trim().match(/linear\(([^)]*)\)/) || [, ''])[1]).split(',').map((x) => parseFloat(x)).filter((x) => !isNaN(x));
    const curves = { gentle: pts('--hq-ease-spring-gentle'), snappy: pts('--hq-ease-spring-snappy'), eight: ((window.R3 || {}).spring || {}).eight ? window.R3.spring.eight.pts : [] };
    const at = (p, u) => { if (!p.length) return u; const x = u * (p.length - 1); const i = Math.min(Math.floor(x), p.length - 2); return p[i] + (p[i + 1] - p[i]) * (x - i); };
    const DIST = 24;
    $$('.ds-frame').forEach((f) => {
      const p = curves[f.dataset.curve]; const u = +f.dataset.i / 9; const e = at(p, u);
      const y = DIST * (1 - e);
      const c = f.querySelector('.ds-card'); c.style.transform = `translateY(${y.toFixed(3)}px)`; /* CSSOM, not markup */
      f.querySelector('.ds-y').textContent = (y < -0.005 ? '' : '+') + y.toFixed(2) + ' px';
      if (y < -0.005) f.classList.add('over');
    });
    readouts.ds = () => Object.entries(curves).map(([k, p]) => { const o = Math.max(0, Math.max(...p) - 1); return `${k}: peak ${(o * 100).toFixed(2)}% → ${(o * DIST).toFixed(2)} px at 1×, ${(o * DIST * 2).toFixed(2)} device px at 2×`; }).join(' · ') + ' · reads as settled: gentle and snappy (gentle’s overshoot is below one device pixel even at 2×); the 8% curve visibly bounces past the slot.';
  };
})();
