/* Strata gallery: component state sheets (buttons, fields, selection controls, surfaces, overlays, feedback)
   and the list of new and changed tokens. */
(() => {
  const { ic, btn, ibtn, busy, chip, tchip, status, kbd, badge, choice, seg, tabs, field, input, toast, save, sheet, spec, rules, matrix, navRows } = G;
  const EB = 'D1 Foundation · Strata';
  const dis = 'disabled';

  /* ---------- 7. Buttons ---------- */
  const brow = (name, label, v, o = {}) => [name,
    btn(label, v, o), btn(label, v, { ...o, cls: 'is-hover' }), btn(label, v, { ...o, cls: 'is-active' }), btn(label, v, { ...o, cls: 'is-focus' }),
    btn(label, v, { ...o, attrs: dis }), busy(o.busy || label, v)];
  const irow = (name, icon, v) => [name,
    ibtn(icon, name, v), ibtn(icon, name, v, { cls: 'is-hover' }), ibtn(icon, name, v, { cls: 'is-active' }), ibtn(icon, name, v, { cls: 'is-focus' }),
    ibtn(icon, name, v, { attrs: dis }), `<button type="button" class="hq-btn hq-btn--${v} hq-btn--icon" aria-busy="true" aria-label="Working"><span class="hq-spinner"></span></button>`];
  const onPlane = (bg, name) => `<div class="col" style="gap:5px"><div class="plane" style="background:${bg};height:52px;display:flex;justify-content:center;gap:8px">${btn('Add view', 'secondary', { size: 'sm' })}${ibtn('more', 'More', 'ghost', { size: 'sm' })}</div><span class="tok">${name}</span></div>`;
  const step = (n, title, body, cap) => `<div class="col" style="gap:6px"><span class="tok">${n} · ${title}</span><div style="min-height:30px;display:flex;align-items:center">${body}</div><span class="note">${cap}</span></div>`;
  G.boards.push({ id: 'buttons', title: 'Buttons', sub: 'Primary, secondary, ghost, danger and icon buttons in every state, with the busy lifecycle.', html: () => sheet(EB, 'Buttons',
    'Buttons become keys. A filled key has a sheen, a lit top edge and a short drop shadow; a secondary key is a raised cap with a hairline ring. Both travel 1px when pressed. The 3:1 outline that made every secondary button a wireframe returns only under “more contrast”.', 'minmax(0,1.5fr) minmax(0,1fr)', `
    <div class="col" style="gap:16px">
      ${spec('State matrix', 'md · 30px · label 500 12/16 (primary and danger 600)', matrix('112px', ['Rest', 'Hover', 'Pressed', 'Focus', 'Disabled', 'Busy'], [
        brow('Primary', 'Open canvas', 'primary', { busy: 'Opening' }),
        brow('Secondary', 'Add version', 'secondary', { busy: 'Adding' }),
        brow('Ghost', 'Compare', 'ghost', { busy: 'Loading' }),
        brow('Danger', 'Delete version', 'danger', { busy: 'Deleting' }),
        brow('Danger · quiet', 'Remove', 'danger-quiet', { busy: 'Removing' }),
        irow('Icon · ghost', 'more', 'ghost'),
        irow('Icon · key', 'filter', 'secondary'),
        ['Toggle', btn('Pin', 'ghost', { icon: 'flag', attrs: 'aria-pressed="false"' }), btn('Pin', 'ghost', { icon: 'flag', attrs: 'aria-pressed="false"', cls: 'is-hover' }),
          btn('Pinned', 'ghost', { icon: 'flag', attrs: 'aria-pressed="true"' }), btn('Pinned', 'ghost', { icon: 'flag', attrs: 'aria-pressed="true"', cls: 'is-focus' }),
          btn('Pin', 'ghost', { icon: 'flag', attrs: `aria-pressed="false" ${dis}` }), '<span class="note">not busy; toggles are instant</span>'],
      ]))}
      <div class="col" style="gap:16px">
        ${spec('Keys on every plane', 'the same tokens; no per-plane variants', `<div style="display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:10px">${onPlane('var(--hq-canvas)', 'canvas')}${onPlane('var(--hq-surface)', 'surface')}${onPlane('var(--hq-surface-raised)', 'raised')}${onPlane('var(--hq-surface-sunken)', 'sunken')}</div>`)}
        ${spec('Busy lifecycle', 'press the last one', `<div style="display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:10px 20px;align-items:start">
          ${step(1, 'rest', btn('Capture', 'primary', { icon: 'image' }), 'Verb and noun.')}
          ${step(2, 'busy', busy('Capturing', 'primary'), 'Same colours, sheen travels. Stays focusable.')}
          ${step(3, 'done', `<button type="button" class="hq-btn hq-btn--primary" data-state="done"><svg class="i" aria-hidden="true" viewBox="0 0 24 24"><path d="m5 12.5 4.5 4.5L19 7.5"/></svg>Captured</button>`, 'Check draws; held 1s.')}
          ${step(4, 'live', btn('Capture', 'primary', { icon: 'image', attrs: 'data-demo="busy" data-busy="Capturing" data-done="Captured"' }), 'Width is reserved for the longest label.')}
        </div>`)}
      </div>
    </div>
    <div class="col" style="gap:16px">
      ${spec('Sizes and shapes', 'sm 24 · md 30 · lg 36; icon buttons are square', `
        <div class="row" style="gap:8px">${btn('Small', 'secondary', { size: 'sm' })}${btn('Medium', 'secondary')}${btn('Large', 'secondary', { size: 'lg' })}<span style="width:8px"></span>${ibtn('plus', 'Add', 'secondary', { size: 'sm' })}${ibtn('plus', 'Add', 'secondary')}${ibtn('plus', 'Add', 'secondary', { size: 'lg' })}</div>
        <div class="row" style="gap:8px">${btn('New version', 'primary', { icon: 'plus' })}${btn('Save draft', 'primary', { end: '<span class="hq-btn-kbd">Ctrl S</span>' })}${btn('Undo', 'secondary', { icon: 'undo', end: '<span class="hq-btn-kbd">Ctrl Z</span>' })}${btn('Sort', 'ghost', { end: ic('chev-down', 'i--sm') })}</div>
        <div class="row" style="gap:12px"><span class="hq-btn-group">${btn('Schedule', 'secondary')}<button type="button" class="hq-btn hq-btn--secondary hq-btn--split" aria-label="More schedule options">${ic('chev-down', 'i--sm')}</button></span>
          <span class="hq-btn-group">${ibtn('chev-left', 'Previous', 'secondary')}${btn('Today', 'secondary')}${ibtn('chev-right', 'Next', 'secondary')}</span>${btn('Full width in sheets', 'secondary', { cls: 'hq-btn--block', attrs: 'style="flex:1"' })}</div>`)}
      ${spec('Anatomy of a key', '', `
        <div style="display:grid;grid-template-columns:auto minmax(0,1fr);gap:16px;align-items:center">
          <div class="col" style="gap:14px;justify-items:center;padding:6px 10px">
            <button type="button" class="hq-btn hq-btn--secondary hq-btn--lg" style="transform:scale(1.5);margin:8px 22px">Key</button>
            <button type="button" class="hq-btn hq-btn--primary hq-btn--lg" style="transform:scale(1.5);margin:8px 22px">Key</button>
          </div>
          <table class="t"><tbody>
            <tr><td>1 · Cap</td><td><code>--hq-key</code>, or the accent or danger fill with <code>--hq-sheen</code></td></tr>
            <tr><td>2 · Ring</td><td>1px inside: <code>--hq-key-edge</code> (17% ink) or <code>--hq-accent-edge</code></td></tr>
            <tr><td>3 · Lip</td><td>1px lit top edge: <code>--hq-lip</code> or <code>--hq-accent-lip</code></td></tr>
            <tr><td>4 · Drop</td><td>0 1px 2px in the palette’s shadow colour</td></tr>
            <tr><td>Pressed</td><td>travels <code>--hq-motion-press-depth</code>; drop becomes an inner shadow; sheen off</td></tr>
          </tbody></table>
        </div>`)}
      ${spec('Rules', '', rules([
        '<b>One primary per view.</b> Everything else is a key or a ghost. Ghost is for toolbars and row actions.',
        '<b>Filled danger appears only in the confirming dialog.</b> In lists and toolbars destructive actions use the quiet form.',
        '<b>Busy keeps the place.</b> The button stays the same width and colour, takes the “-ing” label, ignores further presses and remains focusable with <code>aria-busy</code>.',
        '<b>Disabled says why.</b> A disabled button keeps a tooltip or an adjacent hint; it uses <code>aria-disabled</code> when it must stay in the tab order.',
        '<b>Icon buttons</b> always have an accessible name and a tooltip; pressed, they scale to 0.96 instead of travelling.',
        'Labels are sentence case, verb first, never truncated. Targets are at least 24px with 4px between neighbours.',
      ]))}
    </div>`) });

  /* ---------- 8. Fields ---------- */
  const W = 'width:calc(100% - 14px)';
  const cell = (inner, o = {}) => input(inner, { ...o, style: `${W};${o.style || ''}` });
  const ph = (t) => `<span class="hq-placeholder">${t}</span>`;
  const caret = '<span class="hq-caret"></span>';
  const sel = (value, o = {}) => `<div class="hq-input hq-select${o.cls ? ` ${o.cls}` : ''}" role="combobox" ${o.attrs || ''} style="${o.style || W}"><span class="hq-select-value">${value}</span>${ic('chev-down', 'i--sm')}</div>`;
  const xbtn = `<button type="button" class="hq-btn hq-btn--ghost hq-btn--xs" aria-label="Clear">${ic('x', 'i--sm')}</button>`;
  const tok = (t) => `<span class="hq-chip">${t}<button type="button" class="hq-chip-x" aria-label="Remove ${t}">${ic('x')}</button></span>`;
  G.boards.push({ id: 'inputs', title: 'Fields', sub: 'Input, search, select, textarea and combobox in every state.', html: () => sheet(EB, 'Fields',
    'The kit has no field component today; each module styles its own input. Strata adds one field shell shared by input, textarea, select and combobox. Fields keep the 3:1 control edge, because the edge is the only thing that identifies them, and focus draws inside so dense forms never shift.', '1fr;align-content:start;gap:30px', `
    ${spec('State matrix', 'md · 30px · body 400 13/20 · edge --hq-border-control', matrix('92px', ['Rest', 'Hover', 'Focus', 'Filled', 'Invalid', 'Disabled', 'Read-only'], [
      ['Text', cell(ph('Label')), cell(ph('Label'), { cls: 'is-hover' }), cell(`<span>Hero</span>${caret}`, { cls: 'is-focus' }), cell('<span>Hero second pass</span>'),
        cell(ph('Label'), { attrs: 'aria-invalid="true"' }), cell('<span>Hero second pass</span>', { attrs: 'aria-disabled="true"' }), cell('<span>Hero second pass</span>', { attrs: 'aria-readonly="true"' })],
      ['Search', cell(`${ic('search', 'i--sm')}${ph('Search versions')}`), cell(`${ic('search', 'i--sm')}${ph('Search versions')}`, { cls: 'is-hover' }),
        cell(`${ic('search', 'i--sm')}<span>pric</span>${caret}<span class="hq-input-count">4 results</span>`, { cls: 'is-focus' }), cell(`${ic('search', 'i--sm')}<span style="flex:1">pricing</span>${xbtn}`),
        cell(`${ic('search', 'i--sm')}<span style="flex:1">zzqx</span><span class="hq-input-count">No results</span>`), cell(`${ic('search', 'i--sm')}${ph('Search versions')}`, { attrs: 'aria-disabled="true"' }), '<span class="note">Search is never read-only.</span>'],
      ['Select', sel(ph('Choose a channel')), sel(ph('Choose a channel'), { cls: 'is-hover' }), sel('Instagram', { cls: 'is-focus', attrs: 'aria-expanded="true"' }), sel('Instagram'),
        sel(ph('Choose a channel'), { attrs: 'aria-invalid="true"' }), sel('Instagram', { attrs: 'aria-disabled="true"' }), sel('Instagram', { attrs: 'aria-readonly="true"' })],
      ['Textarea', ...[[ph('Notes'), {}], [ph('Notes'), { cls: 'is-hover' }], [`<span>Warmer header, larger price.${caret}</span>`, { cls: 'is-focus' }], ['<span>Warmer header, larger price.</span>', {}],
        ['<span>Warmer header, larger price.</span>', { attrs: 'aria-invalid="true"' }], ['<span>Warmer header.</span>', { attrs: 'aria-disabled="true"' }], ['<span>Warmer header.</span>', { attrs: 'aria-readonly="true"' }]]
        .map(([inner, o]) => cell(inner, { ...o, cls: `hq-input--area ${o.cls || ''}`, style: 'min-height:54px' }))],
    ]))}
    <div style="display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr) minmax(0,1fr) minmax(0,1.15fr);gap:24px">
      ${spec('Field anatomy', 'label · control · hint or error', `
        ${field('Label', input('<span>Hero second pass</span>'), { req: true, hint: 'Shown on cards and in Compare.' })}
        ${field('Planned time', input(`${ic('clock', 'i--sm')}<span class="hq-num">25:10</span>`, { attrs: 'aria-invalid="true"' }), { error: 'Enter a time between 00:00 and 23:59.' })}
        ${field('Caption', input(`<span>Fresh batch of the autumn blend is in.${caret}</span><span class="hq-input-count" style="align-self:flex-end">38 / 280</span>`, { cls: 'hq-input--area is-focus', style: 'min-height:58px' }), { opt: 'Optional' })}
        <p class="note">8px from label to control, 6px to the hint. The error replaces the hint, takes its space and is linked with <code>aria-describedby</code>.</p>`)}
      ${spec('Combobox, open', 'tokens · typed text · listbox', `
        ${field('Tags', `<div class="hq-input hq-combo-tokens is-focus" role="combobox" aria-expanded="true">${tok('autumn')}${tok('tasting')}<span>mar</span>${caret}</div>`)}
        <ul class="hq-listbox" role="listbox" style="margin-top:-4px">
          <li class="hq-menu-label">Matching tags</li>
          <li class="hq-menu-item" data-active="true" role="option">${ic('flag', 'i--sm')}market<span class="hq-menu-end">12 uses</span></li>
          <li class="hq-menu-item" role="option" aria-selected="true">${ic('flag', 'i--sm')}autumn<span class="hq-menu-end">${ic('check', 'i--sm')}</span></li>
          <li class="hq-menu-item" role="option" aria-disabled="true">${ic('flag', 'i--sm')}margins<span class="hq-menu-end">archived</span></li>
          <li class="hq-menu-sep" role="separator"></li>
          <li class="hq-menu-item" role="option">${ic('plus', 'i--sm')}Create “mar”<span class="hq-menu-end">${kbd('Enter')}</span></li>
        </ul>
        <p class="note">${kbd('↑')} ${kbd('↓')} move the highlight, ${kbd('Enter')} picks, ${kbd('Backspace')} removes the last token, ${kbd('Esc')} closes and keeps the text.</p>`)}
      ${spec('Select, open', 'a button and a listbox, not a native control', `
        ${field('Channel', sel('Instagram', { cls: 'is-focus', attrs: 'aria-expanded="true"', style: 'width:100%' }))}
        <ul class="hq-listbox" role="listbox" style="margin-top:-4px">
          <li class="hq-menu-item" role="option">${chip('Article', { hue: 'amber' })}<span class="hq-menu-end">A</span></li>
          <li class="hq-menu-item" role="option" aria-selected="true" data-active="true">${chip('Instagram', { hue: 'pink' })}<span class="hq-menu-end">${ic('check', 'i--sm')}</span></li>
          <li class="hq-menu-item" role="option">${chip('LinkedIn', { hue: 'blue' })}<span class="hq-menu-end">L</span></li>
          <li class="hq-menu-item" role="option">${chip('Newsletter', { hue: 'teal' })}<span class="hq-menu-end">N</span></li>
        </ul>
        <p class="note">Opens on the selected option, 4px below the field and the same width. Typing a letter jumps to the first match. The chevron turns 180° in 160ms.</p>`)}
      ${spec('Sizes, adornments and behaviour', '', `
        <div class="row" style="gap:8px">${input(`${ic('search', 'i--sm')}${ph('Small · 24')}`, { cls: 'hq-input--sm', style: 'width:112px' })}${input(`${ph('Medium · 30')}`, { style: 'width:112px' })}${input(`<span class="hq-num" style="flex:1">48</span><span class="hq-input-count">px</span>`, { style: 'width:70px' })}${input(`${ic('calendar', 'i--sm')}<span class="hq-num">3 Dec 2026</span>`, { style: 'width:124px' })}</div>
        ${rules([
          '<b>Light fields are paper, dark fields are wells.</b> <code>--hq-input-bg</code> is the raised white in light and the sunken tone in dark, so a field always differs from the plane it sits on.',
          '<b>Focus does not move anything.</b> The edge thickens inward to 1.5px in the focus colour and gains a 3px halo.',
          '<b>Errors arrive on blur or submit</b>, never while typing, and clear on the first valid keystroke. Colour is never the only sign: an icon and a sentence say what to do.',
          '<b>Required</b> is an asterisk plus “required” in the accessible name; <b>optional</b> is spelled out.',
          '<b>Inline edits</b> commit on Enter or blur and revert on Esc; the SaveIndicator reports the result.',
          'Numbers, dates and times use tabular figures; counters turn danger at the limit and never block typing.',
        ])}`)}
    </div>`) });

  /* ---------- 9. Selection controls ---------- */
  const mark = (kind, o = {}) => {
    const cls = `hq-choice${o.hover ? ' is-hover' : ''}${o.focus ? ' is-focus' : ''}${o.active ? ' is-active' : ''}`;
    const on = o.on ? ' is-on' : '';
    const inner = kind === 'check' ? `<span class="hq-check${on}${o.mixed ? ' is-mixed' : ''}"><svg viewBox="0 0 16 16" aria-hidden="true"><path class="c" d="M3.5 8.5l3 3 6-6.5"/><path class="m" d="M4 8h8"/></svg></span>`
      : kind === 'radio' ? `<span class="hq-radio${on}"></span>`
      : `<span class="hq-switch${on}${o.pending ? ' is-pending' : ''}" style="position:relative">${o.pending ? `<span class="hq-spinner hq-switch-spin" style="${o.on ? '' : 'inset-inline-start:5px'}"></span>` : ''}</span>`;
    return `<span class="${cls}"${o.disabled ? ' aria-disabled="true"' : ''} style="padding:0;min-height:0">${inner}</span>`;
  };
  const crow = (name, kind, o = {}) => [name, mark(kind, o), mark(kind, { ...o, hover: true }), mark(kind, { ...o, focus: true }), mark(kind, { ...o, disabled: true })];
  const slider = (v, o = {}) => `<div class="hq-slider${o.cls ? ` ${o.cls}` : ''}" role="slider" aria-valuenow="${v}" ${o.disabled ? 'aria-disabled="true"' : ''} style="--v:${v}%;${o.style || ''}"><span class="hq-slider-track"></span><span class="hq-slider-fill"></span>${o.ticks ? `<span class="hq-slider-ticks">${'<i></i>'.repeat(5)}</span>` : ''}<span class="hq-slider-thumb"></span>${o.bubble ? `<span class="hq-tooltip hq-slider-bubble hq-num">${o.bubble}</span>` : ''}</div>`;
  const srow = (name, body, w = 104) => `<div style="display:grid;grid-template-columns:${w}px minmax(0,1fr);align-items:center;gap:10px;min-height:30px"><span class="tok">${name}</span><div>${body}</div></div>`;
  const stat = (items, cls = '') => `<div class="hq-seg ${cls}">${items.map(([label, extra]) => `<button type="button" class="hq-seg-item is-static ${extra && extra.cls ? extra.cls : ''}" aria-checked="${extra && extra.on ? 'true' : 'false'}" ${extra && extra.attrs ? extra.attrs : ''}>${label}</button>`).join('')}</div>`;
  const tstat = (items) => `<div class="hq-tablist">${items.map(([label, extra]) => `<button type="button" class="hq-tab is-static ${extra && extra.cls ? extra.cls : ''}" aria-selected="${extra && extra.on ? 'true' : 'false'}" ${extra && extra.attrs ? extra.attrs : ''}>${label}</button>`).join('')}</div>`;
  G.boards.push({ id: 'selection', title: 'Selection controls', sub: 'Segmented, tabs, navigation rows, checkbox, radio, switch and slider.', html: () => sheet(EB, 'Selection controls',
    'One idea runs through all of them: the selected state is a single plane that belongs to the group, not a style on each item. It glides to the next sibling on the snappy spring. In a segmented track the plane is a raised key; in tabs, rail and navigation it is HQ’s filled selection.', 'minmax(0,1.1fr) minmax(0,0.9fr) minmax(0,1fr)', `
    <div class="col" style="gap:16px">
      ${spec('Segmented', 'radiogroup · a sunken track with one raised key · click to see the glide', `
        <div class="row" style="gap:12px">${seg([['Week', true], ['Month'], ['List']], { label: 'View' })}${seg([[ic('grid', 'i--sm'), true, 'aria-label="Grid"'], [ic('list', 'i--sm'), false, 'aria-label="List"'], [ic('compare', 'i--sm'), false, 'aria-label="Compare"']], { cls: 'hq-seg--icon', label: 'Layout' })}${seg([['All', true], ['Mine'], ['Due']], { cls: 'hq-seg--sm', label: 'Filter' })}</div>
        <div class="col" style="gap:4px">
          ${srow('rest · hover', stat([['Week', { on: true }], ['Month', { cls: 'is-hover' }], ['List']]))}
          ${srow('focus', stat([['Week'], ['Month', { on: true, cls: 'is-focus' }], ['List']]))}
          ${srow('disabled item', stat([['Week', { on: true }], ['Month'], ['List', { attrs: 'disabled' }]]))}
        </div>
        <p class="note">${kbd('←')} ${kbd('→')} move and select at once; ${kbd('Tab')} enters and leaves the group as one stop. Two to five options; beyond that use a select.</p>`)}
      ${spec('Tabs', 'tablist · filled selection, no underline · badges inherit the plane', `
        ${tabs([['Versions', true, ''], [`Compare ${badge(2)}`], ['Canvas'], ['History']], { label: 'Project sections' })}
        <div class="col" style="gap:4px">
          ${srow('rest · hover', tstat([['Versions', { on: true }], ['Compare', { cls: 'is-hover' }], ['Canvas']]))}
          ${srow('pressed · focus', tstat([['Versions', { cls: 'is-active' }], ['Compare', { on: true, cls: 'is-focus' }], ['Canvas']]))}
          ${srow('disabled', tstat([['Versions', { on: true }], ['Compare'], ['Canvas', { attrs: 'disabled' }]]))}
        </div>
        <p class="note">Arrow keys move focus and select; ${kbd('Home')} and ${kbd('End')} jump. Tabs change what the deck shows; segmented controls change how it is shown.</p>`)}
      ${spec('Navigation rows', 'the same plane in the domain rail and side lists', `
        <div style="display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:12px;align-items:start">
          <div class="spec-box" style="padding:6px;background:var(--hq-nav)">${navRows([['layers', 'All projects', false, badge(4)], ['folder', 'Autumn launch', true, badge(5)], ['folder', 'Spring market stall', false, badge(2)], ['history', 'Recently captured', false]])}</div>
          ${rules(['Selected: filled plane, a faint accent ring and weight 600.', 'No side stripe, underline or accent text on its own.', 'Under forced colours the plane is replaced by a 2px Highlight outline.'])}
        </div>`)}
    </div>
    <div class="col" style="gap:16px">
      ${spec('Checkbox, radio and switch', '16px marks · 30×18 switch', matrix('104px', ['Rest', 'Hover', 'Focus', 'Disabled'], [
        crow('Checkbox', 'check'), crow('Checked', 'check', { on: true }), crow('Mixed', 'check', { mixed: true }),
        crow('Radio', 'radio'), crow('Selected', 'radio', { on: true }),
        crow('Switch off', 'switch'), crow('Switch on', 'switch', { on: true }), crow('Switch pending', 'switch', { on: true, pending: true }),
      ]))}
      ${rules([
        '<b>Checkbox</b>: choose any; applies when the form is saved. The check draws in 160ms.',
        '<b>Radio</b>: choose one of a few visible options. The dot arrives on the bouncy spring.',
        '<b>Switch</b>: takes effect now. If the effect is slow it shows <b>pending</b> and reverts with a toast on failure.',
        'Off marks keep a 3:1 edge; on marks are filled with the accent and carry a shape, so colour is never alone.',
      ])}
    </div>
    <div class="col" style="gap:16px">
      ${spec('Slider', '4px track · 16px thumb · value bubble while dragging', `
        <div class="col" style="gap:6px">
          ${srow('rest', slider(40), 66)}${srow('hover', slider(40, { cls: 'is-hover' }), 66)}
          <div style="height:14px"></div>
          ${srow('dragging', slider(64, { cls: 'is-active', bubble: '48 px' }), 66)}${srow('focus', slider(40, { cls: 'is-focus' }), 66)}${srow('stepped', slider(50, { ticks: true }), 66)}${srow('disabled', slider(40, { disabled: true }), 66)}
        </div>
        <p class="note">${kbd('←')} ${kbd('→')} step by one, ${kbd('Shift')} with an arrow by ten, ${kbd('Home')} and ${kbd('End')} to the ends. A slider always sits beside a number field or a printed value.</p>`)}
      ${spec('In context', 'a settings group built from the parts above · density is live', `
        <div class="hq-panel hq-panel--flush" data-density-host>
          <div class="hq-panel-header"><h4 class="hq-panel-title">Calendar</h4>${save('saved', 'Saved 10:46')}</div>
          <ul class="hq-panel-rows">
            <li class="hq-panel-row"><span style="flex:1">Density</span>${seg([['Compact', false, 'data-density="compact"'], ['Default', true, 'data-density="default"'], ['Roomy', false, 'data-density="roomy"']], { cls: 'hq-seg--sm', label: 'Density' })}</li>
            <li class="hq-panel-row"><span style="flex:1">Hour height</span>${slider(50, { style: 'width:120px;min-width:0' })}<span class="hq-num hq-muted" style="width:36px;text-align:end">48 px</span></li>
            <li class="hq-panel-row"><span style="flex:1">Show weekends</span>${choice('switch', '', { on: true })}</li>
            <li class="hq-panel-row"><span style="flex:1">Week starts on</span>${seg([['Mon', true], ['Sun']], { cls: 'hq-seg--sm', label: 'Week start' })}</li>
            <li class="hq-panel-row">${choice('check', 'Show week numbers', { on: true })}<span style="flex:1"></span>${choice('check', 'Dim past days')}</li>
          </ul>
        </div>`)}
    </div>`) });

  /* ---------- 10. Surfaces: cards, panels, chips, badges, status ---------- */
  const card = (label, o = {}) => `<div class="col" style="gap:6px"><article class="hq-card ${o.cls || ''}" ${o.attrs || ''} style="padding:9px 10px;${o.style || ''}"><h4 class="hq-card-title">${o.title || 'Stall signage'}</h4><div class="hq-card-row">${chip('Exploring', { hue: 'violet' })}<span class="hq-meta">12 Dec</span></div></article><span class="tok">${label}</span></div>`;
  const ST = [['success', 'Fresh', 'updated 10:52', 'filled disc', 'Done or healthy.'], ['warning', 'Stale', '9 days old', 'half disc', 'Needs a look.'], ['danger', 'Failed', 'storage full', 'square', 'Someone must act.'],
    ['info', 'Info', 'sample data', 'ring and dot', 'Worth noticing.'], ['running', 'Running', '2 of 5', 'arc · NEW', 'In progress now.'], ['queued', 'Queued', 'starts 11:00', 'dotted · NEW', 'Not started yet.'],
    ['unknown', 'Unknown', 'not checked', 'dashed ring', 'HQ cannot tell.'], ['unavailable', 'Unavailable', 'turned off', 'struck ring', 'Cannot be used.'], ['neutral', 'Draft', 'not planned', 'open ring', 'No judgement.']];
  G.boards.push({ id: 'surfaces', title: 'Cards, panels, chips and status', sub: 'Raised planes and the small parts that sit on them.', html: () => sheet(EB, 'Cards, panels, chips and status',
    'Cards and panels are the raised plane: white (or the palette’s raised tone), a hairline ring, a lit lip and elev-1. They lose their drawn border. A card that can be opened lifts 2px on hover; a card being dragged tilts and rises to elev-4 while its origin stays behind as a sunken placeholder.', 'minmax(0,1.05fr) minmax(0,1fr) minmax(0,1.1fr)', `
    <div class="col" style="gap:16px">
      ${spec('Card states', 'interactive card · radius 12 · padding 12', `
        <div style="display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:16px 12px;padding:4px 2px">
          ${card('rest · elev-1')}${card('hover · −2px · elev-2', { cls: 'is-hover' })}${card('pressed · elev-0', { cls: 'is-active' })}
          ${card('focus', { cls: 'is-focus' })}${card('selected', { attrs: 'aria-selected="true"' })}${card('dragging · elev-4', { cls: 'is-dragging', style: 'transform:rotate(1.6deg) scale(1.03)' })}
          ${card('origin · pending', { cls: 'is-pending' })}<div class="col" style="gap:6px"><div class="hq-dropslot" style="height:62px"></div><span class="tok">drop slot</span></div>
          <div class="col" style="gap:6px"><article class="hq-card" style="padding:9px 10px"><span class="hq-skeleton" style="width:80%"></span><div class="hq-card-row"><span class="hq-skeleton hq-skeleton--pill" style="width:64px"></span><span class="hq-skeleton hq-skeleton--pill" style="width:48px"></span></div></article><span class="tok">loading</span></div>
        </div>`)}
      ${spec('Stat tiles and the well', 'a well holds cards; it is never itself raised', `
        <div class="hq-well" style="padding:8px;display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px">
          <div class="hq-card hq-stat" style="padding:10px 12px"><span class="hq-eyebrow">Planned</span><b>7</b><span class="hq-stat-delta" style="color:var(--hq-success)">${ic('arrow-up', 'i--sm')}2 this week</span></div>
          <div class="hq-card hq-stat" style="padding:10px 12px"><span class="hq-eyebrow">Attention</span><b>2</b><span class="hq-meta">1 failed · 1 stale</span></div>
          <div class="hq-card hq-stat" style="padding:10px 12px"><span class="hq-eyebrow">Captures</span><b>1,284</b><span class="hq-meta">all projects</span></div>
        </div>`)}
      ${rules([
        'A card is one object: one title, at most one row of chips, one line of meta. If it needs a divider it is a panel.',
        'The whole card is the target; inner buttons are for secondary actions only and stop the lift.',
        'Selected cards take the accent tint and a 1.5px accent ring; they do not also lift.',
        'Never nest a raised plane in a raised plane. Inside a card, group with the sunken tone or a hairline.',
      ])}
    </div>
    <div class="col" style="gap:16px">
      ${spec('Panel', 'header · rows · actions · radius 12 · padding 16', `
        <div class="hq-panel hq-panel--flush">
          <div class="hq-panel-header"><div><h4 class="hq-panel-title">Recent runs</h4></div><div class="hq-panel-actions">${status('running', 'Running', '1')}${ibtn('refresh', 'Refresh', 'ghost', { size: 'sm' })}${ibtn('more', 'More', 'ghost', { size: 'sm' })}</div></div>
          <ul class="hq-panel-rows">
            <li class="hq-panel-row"><span class="hq-tile hq-tile--accent">${ic('send')}</span><span style="flex:1;min-width:0"><b style="font-weight:600">Prepare weekend digest</b><br><span class="hq-meta">started 10:44 · 2 of 5 steps</span></span>${status('running', 'Running')}</li>
            <li class="hq-panel-row is-hover"><span class="hq-tile">${ic('clock')}</span><span style="flex:1;min-width:0"><b style="font-weight:600">Check link previews</b><br><span class="hq-meta">starts 11:00</span></span>${status('queued', 'Queued')}</li>
            <li class="hq-panel-row"><span class="hq-tile hq-tile--danger">${ic('error')}</span><span style="flex:1;min-width:0"><b style="font-weight:600">Export captions</b><br><span class="hq-meta">09:12 · storage full</span></span>${btn('Retry', 'secondary', { size: 'sm' })}</li>
          </ul>
        </div>`)}
      ${spec('Notices', 'inline, in the flow of the page · tone tint, tone ring, icon and words', `
        <div class="hq-notice hq-notice--info">${ic('info')}<span class="hq-notice-text"><span class="hq-notice-title">Drafts are editorial only</span><span class="hq-notice-description">Nothing is posted from HQ.</span></span>${ibtn('x', 'Dismiss', 'ghost', { size: 'sm' })}</div>
        <div class="hq-notice hq-notice--warning">${ic('alert')}<span class="hq-notice-text"><span class="hq-notice-title">Source is 9 days old</span><span class="hq-notice-description">Figures may have changed since 22 Nov 2026.</span></span>${btn('Refresh', 'secondary', { size: 'sm' })}</div>
        <div class="hq-notice hq-notice--danger">${ic('error')}<span class="hq-notice-text"><span class="hq-notice-title">3 captures could not be read</span><span class="hq-notice-description">The files are missing from this device.</span></span>${btn('Show', 'secondary', { size: 'sm' })}</div>
        <div class="hq-notice">${ic('bulb')}<span class="hq-notice-text"><span class="hq-notice-title">Tip</span><span class="hq-notice-description">Press ${kbd('Ctrl')} ${kbd('K')} to jump anywhere.</span></span><span></span></div>`)}
    </div>
    <div class="col" style="gap:16px">
      ${spec('Chips', '22px · 600 11/16 · radius 6 · a chip states a fact; a toggle chip filters', `
        <div class="row" style="gap:6px">${chip('Neutral')}${chip('Outline', { cls: 'hq-chip--outline' })}${chip('12 Dec', { icon: 'calendar' })}${chip('Early 2027', { cls: 'hq-chip--coarse', hue: 'cyan', icon: 'target' })}${chip('Overdue', { tone: 'danger', icon: 'alert' })}${chip('Due soon', { tone: 'warning' })}${chip('Linked', { tone: 'accent', icon: 'link' })}<span class="hq-chip">autumn<button type="button" class="hq-chip-x" aria-label="Remove">${ic('x')}</button></span></div>
        <div class="row" style="gap:6px">${['coral', 'amber', 'lime', 'green', 'teal', 'cyan', 'blue', 'violet', 'pink', 'grey'].map((h) => chip(h, { hue: h })).join('')}</div>
        <div class="row" style="gap:6px"><span class="tok" style="width:56px">toggle</span>${tchip('Rest')}${tchip('Hover', { cls: 'is-hover' })}${tchip('Pressed', { cls: 'is-active' })}${tchip('On', { on: true })}${tchip('Focus', { on: true, cls: 'is-focus' })}${tchip('Disabled', { disabled: true })}</div>
        <p class="note">A dashed chip marks an imprecise value (“Early 2027”), replacing the Work module’s own coarse-date styling. Hue chips always carry a word; hue alone never encodes meaning.</p>`)}
      ${spec('Badges and keys', '', `
        <div class="row" style="gap:10px">${badge(4)}${badge(12, 'accent')}${badge(3, 'danger')}<span class="hq-badge hq-badge--dot" aria-label="New"></span><span style="width:6px"></span>${tabs([['Inbox', true], [`Attention ${badge(2, 'danger')}`]], { label: 'Example' })}<span style="width:6px"></span>${kbd('Ctrl')}${kbd('K')}${kbd('F6')}${kbd('Esc')}</div>
        <p class="note">Counts are tabular and cap at 99+. Accent means new since the last visit; danger means something failed. A dot is used only where a number will not fit.</p>`)}
      ${spec('StatusChip', 'shape, word and optional detail · nine tones · never colour alone', `
        <table class="t"><thead><tr><th>Inline</th><th>Pill</th><th>Shape</th><th>Means</th></tr></thead><tbody>
          ${ST.map(([tone, label, detail, shape, means]) => `<tr><td style="padding-block:4.5px">${status(tone, label, detail)}</td><td style="padding-block:3px">${status(tone, label, '', true)}</td><td style="padding-block:4.5px">${shape}</td><td style="padding-block:4.5px">${means}</td></tr>`).join('')}
        </tbody></table>`)}
    </div>`) });

  /* ---------- 11. Overlays: dialog, sheet, popover, menu, tooltip ---------- */
  const bgRows = () => `<div class="stage-bg"><div class="row" style="gap:8px"><span class="hq-skeleton" style="width:120px;animation:none"></span><span style="flex:1"></span><span class="hq-skeleton hq-skeleton--pill" style="width:64px;animation:none"></span></div>
    <div style="display:grid;grid-template-columns:repeat(3,1fr);gap:8px">${'<span class="hq-skeleton hq-skeleton--block" style="--h:70px;animation:none"></span>'.repeat(6)}</div></div>`;
  const frame = (t, scrim, mini) => `<div><em>${t}</em>${scrim !== null ? `<span class="sc" style="opacity:${scrim}"></span>` : ''}${mini}</div>`;
  const mini = (style) => `<span class="mini" style="position:relative;${style}"><i></i><i></i></span>`;
  G.boards.push({ id: 'overlays', title: 'Dialogs, sheets, menus and tooltips', sub: 'Floating and modal planes, with enter and exit shown frame by frame. The three stages are live.', html: () => sheet(EB, 'Dialogs, sheets, menus and tooltips',
    'Floats share one shell: the raised fill, a stronger edge ring, a lit lip and a palette-tinted shadow. They arrive from where they were asked for (a menu from its trigger corner, a sheet from the edge, a dialog from just below centre) and leave faster than they came.', 'minmax(0,1.12fr) minmax(0,1fr) minmax(0,0.88fr)', `
    <div class="col" style="gap:14px">
      ${spec('Dialog', 'modal · elev-5 over scrim · radius 16 · padding 20 · max 440', `
        <div class="stage" style="height:268px">${bgRows()}<div class="row" style="position:absolute;inset:auto 12px 12px auto">${btn('Delete version…', 'danger-quiet', { size: 'sm', attrs: 'data-open="#dlg"' })}</div>
          <div id="dlg" data-layer style="position:absolute;inset:0;display:grid;place-items:center;padding:16px">
            <div class="hq-dialog-scrim" data-enter="hq-scrim-enter" data-exit="hq-scrim-exit"></div>
            <div class="hq-dialog" role="alertdialog" aria-labelledby="dlg-t" data-enter="hq-dialog-enter" data-exit="hq-dialog-exit" style="width:400px">
              <div class="hq-dialog-head"><span class="hq-tile hq-tile--danger">${ic('trash')}</span><div><h4 class="hq-dialog-title" id="dlg-t">Delete “Hero second pass”?</h4><p class="hq-dialog-description">This removes the version and its 3 captures from this device. Work items that link to it will show the link as unavailable.</p></div></div>
              <div class="hq-dialog-actions">${btn('Cancel', 'secondary', { cls: 'is-focus', attrs: 'data-close' })}${btn('Delete version', 'danger', { attrs: 'data-close' })}</div>
            </div>
          </div>
        </div>
        <div class="film">
          ${frame('in · 0', 0, mini('opacity:0'))}${frame('80ms', 0.5, mini('opacity:0.55;transform:translateY(5px) scale(0.975)'))}${frame('200ms', 0.9, mini('opacity:1;transform:translateY(1px) scale(0.995)'))}${frame('380 · rest', 1, mini(''))}${frame('out · 80', 0.5, mini('opacity:0.5;transform:scale(0.99)'))}${frame('160 · gone', 0, mini('opacity:0'))}
        </div>`)}
      ${rules([
        'Focus lands on the <b>least destructive</b> action. ${k} cancels; ${e} never triggers a danger action.'.replace('${k}', kbd('Esc')).replace('${e}', kbd('Enter')),
        'The page behind is <code>inert</code>; focus is trapped and returns to the trigger on close.',
        'The title is the question and names the object. The confirm label repeats the verb. No “Are you sure?” and no “OK”.',
        'If the action can be undone, skip the dialog and offer <b>Undo</b> in a toast.',
      ])}
    </div>
    <div class="col" style="gap:14px">
      ${spec('Sheet', 'non-modal by default · elev-5 · inset 8 · radius 16 · 380 wide', `
        <div class="stage" style="height:268px">${bgRows()}<div class="row" style="position:absolute;inset:auto auto 12px 12px">${btn('Edit draft', 'secondary', { size: 'sm', icon: 'pencil', attrs: 'data-open="#sht"' })}</div>
          <div id="sht" data-layer style="position:absolute;inset:0;pointer-events:none">
            <aside class="hq-sheet" aria-label="Edit draft" data-enter="hq-sheet-enter" data-exit="hq-sheet-exit" style="width:270px;pointer-events:auto">
              <div class="hq-sheet-head"><h4 class="hq-sheet-title">Edit draft</h4>${save('unsaved', 'Unsaved changes')}${ibtn('x', 'Close', 'ghost', { size: 'sm', attrs: 'data-close' })}</div>
              <div class="hq-sheet-body" style="padding:12px 16px;gap:10px">${field('Title', input('<span>Autumn blend is back</span>'))}${field('Channel', sel('Instagram', { style: 'width:100%' }))}</div>
              <div class="hq-sheet-foot" style="padding:10px 16px">${btn('Discard', 'ghost', { size: 'sm', attrs: 'data-close' })}${btn('Save draft', 'primary', { size: 'sm', attrs: 'data-close' })}</div>
            </aside>
          </div>
        </div>
        <div class="film">
          ${frame('in · 0ms', null, mini('opacity:0;margin-inline-start:44%;width:50%;height:50px;align-self:end;margin-bottom:8px'))}${frame('120ms', null, mini('opacity:0.7;margin-inline-start:38%;width:50%;height:50px;align-self:end;margin-bottom:8px;transform:translateX(9px)'))}${frame('380ms · rest', null, mini('margin-inline-start:38%;width:50%;height:50px;align-self:end;margin-bottom:8px'))}${frame('out · 160ms', null, mini('opacity:0;margin-inline-start:44%;width:50%;height:50px;align-self:end;margin-bottom:8px'))}
        </div>`)}
      ${rules([
        'A sheet floats over the deck with the well showing around it; it is not a full-height drawer welded to the edge.',
        'The content beside it <b>reflows</b> (FLIP, 380ms) when the sheet is pinned, or stays put when it is transient.',
        'It carries its own SaveIndicator. Closing with unsaved changes asks once; ${k} closes only when nothing is dirty.'.replace('${k}', kbd('Esc')),
        'Below 960px wide the sheet becomes modal and gains the scrim.',
      ])}
      ${spec('Popover', 'anchored · elev-3 · radius 12 · no arrow', `
        <div class="row" style="align-items:flex-start;gap:12px;flex-wrap:nowrap">
          <div class="hq-popover" style="flex:none;min-width:0;width:236px;display:grid;gap:8px"><b style="font:var(--hq-type-body-strong)">Plan this draft</b>
            <div class="row" style="gap:6px;flex-wrap:nowrap">${input(`${ic('calendar', 'i--sm')}<span class="hq-num">3 Dec</span>`, { cls: 'hq-input--sm' })}${input(`${ic('clock', 'i--sm')}<span class="hq-num">09:30</span>`, { cls: 'hq-input--sm' })}</div>
            <div class="row" style="justify-content:flex-end;gap:6px">${btn('Clear', 'ghost', { size: 'sm' })}${btn('Plan', 'primary', { size: 'sm' })}</div></div>
          <p class="note">A popover holds a small task and takes focus. It opens 4px from its trigger, flips to stay in view, and closes on ${kbd('Esc')} or an outside press. Nothing inside it is required.</p>
        </div>`)}
    </div>
    <div class="col" style="gap:14px">
      ${spec('Menu', 'elev-3 · radius 10 · rows 28 · row radius 6', `
        <div class="stage" style="height:316px;background:var(--hq-surface-sunken)"><div style="position:absolute;left:12px;top:12px">${btn('Version', 'secondary', { size: 'sm', end: ic('chev-down', 'i--sm'), attrs: 'data-open="#mnu" aria-expanded="true"' })}</div>
          <div id="mnu" data-layer style="position:absolute;left:12px;top:42px">
            <ul class="hq-menu-list" role="menu" data-enter="hq-float-enter" data-exit="hq-float-exit" style="width:236px">
              <li class="hq-menu-label">Hero second pass</li>
              <li class="hq-menu-item" role="menuitem" data-active="true" data-close>${ic('pencil', 'i--sm')}Rename<span class="hq-menu-end">${kbd('F2')}</span></li>
              <li class="hq-menu-item" role="menuitem" data-close>${ic('copy', 'i--sm')}Duplicate<span class="hq-menu-end">${kbd('Ctrl')}${kbd('D')}</span></li>
              <li class="hq-menu-item" role="menuitem">${ic('folder', 'i--sm')}Move to<span class="hq-menu-end">${ic('chev-right', 'i--sm')}</span></li>
              <li class="hq-menu-sep" role="separator"></li>
              <li class="hq-menu-item" role="menuitemcheckbox" aria-checked="true" data-close>${ic('flag', 'i--sm')}Pinned<span class="hq-menu-end">${ic('check', 'i--sm')}</span></li>
              <li class="hq-menu-item" role="menuitem" data-close>${ic('compare', 'i--sm')}<span class="hq-menu-two">Compare with…<small>Pick a second version</small></span></li>
              <li class="hq-menu-item" role="menuitem" aria-disabled="true">${ic('external', 'i--sm')}Open source page<span class="hq-menu-end">offline</span></li>
              <li class="hq-menu-sep" role="separator"></li>
              <li class="hq-menu-item hq-menu-item--danger" role="menuitem" data-close>${ic('trash', 'i--sm')}Delete…<span class="hq-menu-end">${kbd('Del')}</span></li>
            </ul>
          </div>
        </div>
        <p class="note">Highlight is the filled selection, not a grey hover, and follows the pointer and the arrow keys as one thing. Typing a letter jumps; ${kbd('→')} opens a submenu; a trailing “…” means a dialog follows. Disabled rows say why.</p>`)}
      ${spec('Tooltip', 'inverse plane · 11/16 · appears after 500ms, at once when moving between neighbours', `
        <div class="row" style="gap:10px;align-items:flex-start"><span class="hq-tooltip">Compare versions</span><span class="hq-tooltip">Search ${kbd('Ctrl')}${kbd('K')}</span>
          <span class="hq-tooltip hq-tooltip--rich"><b>Stale</b><span>Last refreshed 22 Nov 2026. Refresh to update the figures.</span></span></div>
        <p class="note">Tooltips name icon-only controls and explain disabled ones. They never hold actions, and they show on keyboard focus as well as hover.</p>`)}
    </div>`) });

  /* ---------- 12. Feedback: toasts, save, progress, state views ---------- */
  const state = (kind, icon, title, desc, actions = '', extra = '', before = '') => `
    <div class="spec-box spec-box--raised" style="padding:0;display:grid;align-content:start;overflow:hidden">${before}
      <div class="hq-state hq-state--${kind}" style="padding:16px 16px 18px"><span class="hq-state-glyph">${ic(icon)}</span><h4 class="hq-state-title">${title}</h4><p class="hq-state-description">${desc}</p>${extra}${actions ? `<div class="hq-state-actions" style="margin-top:12px">${actions}</div>` : ''}</div>
    </div>`;
  const srow2 = (st, words, o, cap) => `<div style="display:grid;grid-template-columns:150px minmax(0,1fr);align-items:center;gap:10px;min-height:28px">${save(st, words, o)}<span class="note">${cap}</span></div>`;
  G.boards.push({ id: 'feedback', title: 'Toasts, saving and state views', sub: 'What HQ says back: confirmation with Undo, progress, save state, and the five ways a view can have nothing to show.', html: () => sheet(EB, 'Toasts, saving and state views',
    'Feedback is where HQ earns trust. Every reversible change answers with a toast that offers Undo and shows how long the offer lasts. Saving is always visible in words. A view with nothing to show says which of five reasons applies and what to do next.', '360px 316px minmax(0,1fr)', `
    <div class="col" style="gap:12px">
      ${spec('Toasts', 'elev-3 · radius 12 · 360 wide · bottom end of the deck', `
        ${toast({ icon: 'undo', title: 'Moved to Next', desc: 'Sing at the winter fair', action: 'Undo', actionKbd: 'Ctrl Z', timer: true })}
        ${toast({ tone: 'success', icon: 'check', title: 'Version captured', desc: 'v3 · Pricing page · 1280×800' })}
        ${toast({ tone: 'progress', spin: true, title: 'Capturing 3 of 5 screens', progress: '60%', action: 'Cancel', persist: true })}
        ${toast({ tone: 'warning', icon: 'alert', title: 'Source is 9 days old', desc: 'Figures may have changed.', action: 'Refresh' })}
        ${toast({ tone: 'danger', icon: 'error', title: 'Could not save the draft', desc: 'Storage is full. Your text is kept in this window.', action: 'Retry', persist: true })}`)}
      ${spec('Stack', 'older toasts tuck behind the newest; hover or focus fans them out', `
        <div style="padding-top:18px"><div class="hq-toast-stack">
          ${toast({ icon: 'info', title: 'Filter saved as a view' })}${toast({ tone: 'success', icon: 'check', title: 'Version captured' })}${toast({ icon: 'undo', title: 'Archived 4 items', action: 'Undo', actionKbd: 'Ctrl Z', timer: true })}
        </div></div>`)}
      ${rules([
        '<b>Undo for 8 seconds</b> on every reversible change; ${k} works while the toast is up. The bottom bar is the time left and pauses on hover, on focus and when the window is in the background.'.replace('${k}', `${kbd('Ctrl')} ${kbd('Z')}`),
        '<b>Failures stay</b> until dismissed and say what happened to the person’s work.',
        'At most three are visible. ${k} moves focus to the newest toast.'.replace('${k}', kbd('F6')),
      ])}
    </div>
    <div class="col" style="gap:14px">
      ${spec('SaveIndicator', 'words first · 11/16 tabular · one live region', `
        <div class="col" style="gap:2px">
          ${srow2('saved', 'Saved 10:46', {}, 'The check draws once. Time, not “just now”.')}
          ${srow2('saving', 'Saving…', {}, 'Shown only after 400ms.')}
          ${srow2('unsaved', 'Unsaved changes', {}, 'Dot pulses once; no nagging.')}
          ${srow2('failed', 'Not saved', { action: 'Retry' }, 'Stays until fixed.')}
          ${srow2('offline', 'Saved on this device', {}, 'Kept here; the source did not answer.')}
          ${srow2('unknown', 'Save state unknown', {}, 'HQ says so instead of guessing.')}
        </div>
        <div class="spec-box" style="padding:8px 10px;display:flex;align-items:center;gap:8px"><b style="font:var(--hq-type-label);font-weight:600;flex:1">Autumn tasting notes</b>${save('saved', 'Saved 10:46', { pill: true })}</div>
        <div class="spec-box" style="padding:8px 10px;display:flex;align-items:center;gap:8px"><b style="font:var(--hq-type-label);font-weight:600;flex:1">Stall map reel</b>${save('failed', 'Not saved', { pill: true, action: 'Retry' })}</div>
        <p class="note">The pill form sits in title bars and sheet headers. State changes roll in over 160ms and are announced once, politely; a failure is announced assertively.</p>`)}
      ${spec('Progress', 'known length: a bar with words · unknown: a spinner or a moving bar', `
        <div class="col" style="gap:10px">
          <div class="col" style="gap:4px"><div class="row" style="justify-content:space-between"><span style="font:var(--hq-type-label)">Importing captures</span><span class="hq-meta">36 of 60</span></div><span class="hq-progress" style="--v:60%"><i></i></span></div>
          <div class="col" style="gap:4px"><div class="row" style="justify-content:space-between"><span style="font:var(--hq-type-label)">Checking sources</span><span class="hq-meta">about a minute</span></div><span class="hq-progress hq-progress--indeterminate"><i></i></span></div>
          <div class="row" style="gap:14px"><span class="row" style="gap:6px"><span class="hq-spinner" style="color:var(--hq-accent-text)"></span><span class="hq-muted">Loading versions</span></span>${status('running', 'Running', '2 of 5', true)}${status('queued', 'Queued', '', true)}</div>
        </div>`)}
      ${rules([
        'Under one second: no indicator. One to ten: spinner or skeleton. Longer: a bar with a count and a way to cancel.',
        'Progress never moves backwards; if the total grows, the words change, not the bar.',
      ])}
    </div>
    ${spec('StateView', 'empty · loading · error · offline · unavailable · unknown: each says why, and what to do', `
      <div style="display:grid;grid-template-columns:repeat(3,minmax(0,1fr));grid-auto-rows:minmax(0,auto);gap:12px">
        ${state('empty', 'layers', 'No versions yet', 'Capture a page or add an image to start comparing.', btn('Add a version', 'primary', { size: 'sm', icon: 'plus' }) + btn('Import', 'ghost', { size: 'sm' }), '',
          '<div style="display:grid;grid-template-columns:repeat(3,1fr);gap:8px;padding:12px 12px 0"><span class="hq-ghost" style="height:44px"></span><span class="hq-ghost" style="height:44px"></span><span class="hq-ghost" style="height:44px"></span></div>')}
        <div class="spec-box spec-box--raised" style="padding:14px 16px;display:grid;align-content:start;gap:10px" aria-busy="true">
          <div class="row" style="gap:8px;flex-wrap:nowrap"><span class="hq-skeleton hq-skeleton--circle" style="--w:28px"></span><span class="col" style="gap:6px;flex:1"><span class="hq-skeleton" style="width:60%"></span><span class="hq-skeleton" style="width:36%;height:8px"></span></span></div>
          <span class="hq-skeleton hq-skeleton--block" style="--h:58px"></span>
          <div class="row" style="gap:6px"><span class="hq-skeleton hq-skeleton--pill" style="width:62px"></span><span class="hq-skeleton hq-skeleton--pill" style="width:44px"></span></div>
          <span class="hq-skeleton" style="width:88%"></span><span class="hq-skeleton" style="width:72%"></span>
          <span class="note" style="margin-top:2px"><b>Loading.</b> The skeleton has the shape of what is coming. One sheen crosses every block together. After 10 seconds it adds “Still loading” and a Cancel.</span>
        </div>
        ${state('error', 'error', 'Versions could not be loaded', 'The project file could not be read. Nothing was changed.', btn('Try again', 'secondary', { size: 'sm', icon: 'refresh' }) + btn('Copy details', 'ghost', { size: 'sm' }), '<div class="hq-state-detail">read failed · project.db · code 14</div>')}
        ${state('offline', 'offline', 'You are offline', 'Showing what was saved at 10:46. Changes are kept on this device.', btn('Retry now', 'secondary', { size: 'sm' }), `<div style="margin-top:10px">${status('warning', 'Stale', 'saved 10:46')}</div>`)}
        ${state('unavailable', 'ban', 'Compare needs two versions', 'This project has one. Add another to compare them side by side.', btn('Add a version', 'secondary', { size: 'sm', icon: 'plus' }))}
        ${state('unknown', 'question', 'Source freshness is unknown', 'HQ has not been able to check this source yet.', btn('Check now', 'secondary', { size: 'sm' }), `<div style="margin-top:10px">${status('unknown', 'Unknown', 'not checked')}</div>`)}
      </div>`)}
    `) });

  /* ---------- Token list (gallery footer) ---------- */
  const TOK = [
    ['Planes', 'CHANGED', '--hq-canvas, --hq-nav, --hq-surface, --hq-surface-sunken (light only)', 'The light canvas now sits about 5 L* below the deck (it was about 2), so the deck reads on the well. Dark palette values are untouched.'],
    ['Planes', 'CHANGED', '--hq-border, --hq-border-strong, --hq-border-control, --hq-border-control-hover, --hq-text-subtle, --hq-control* (light only)', 'Re-tuned to keep their contrast pairs against the darker light canvas.'],
    ['Planes', 'CHANGED', '--hq-border-strong (dark palettes)', 'Was equal to --hq-border in paletteTokens(); now border mixed 14% toward text.'],
    ['Keys', 'NEW', '--hq-key, --hq-key-hover, --hq-key-pressed, --hq-key-edge, --hq-control-track', 'The raised cap of secondary buttons, segmented keys and kbd; the sunken track they sit in.'],
    ['Elevation', 'NEW', '--hq-elev-0 … --hq-elev-5, --hq-shadow-rgb, --hq-shadow-k, --hq-edge-ring, --hq-edge-ring-float, --hq-lip, --hq-lip-inset, --hq-well-inset, --hq-sheen', 'One recipe for every theme: ring, key shadow, ambient shadow, lit lip. Shadow colour is derived from each palette’s canvas.'],
    ['Elevation', 'CHANGED', '--hq-shadow-raised, --hq-shadow-overlay, --hq-shadow-drag, --hq-scrim', 'Aliases of elev-1, elev-3 and elev-4; the scrim takes the palette shadow colour.'],
    ['Accent', 'NEW', '--hq-accent-tint, --hq-accent-border, --hq-accent-glow, --hq-accent-lip, --hq-selected-ring, --hq-surface-selected-hover', 'Drop targets and today; selected edges; focus halo; the lip of a primary key; the faint ring on the selection plane.'],
    ['Accent', 'CHANGED', '--hq-accent-edge', 'Now a dark hairline inside filled keys in light; unchanged (transparent) in dark.'],
    ['Status', 'NEW', '--hq-success-border, --hq-warning-border, --hq-danger-border, --hq-info-border', 'Replace per-file color-mix() edges on notices and quiet danger.'],
    ['Hues', 'NEW', '--hq-hue-{coral, amber, lime, green, teal, cyan, blue, violet, pink, grey} and -soft', 'Ten categorical hues per scheme and palette, each lifted until it passes 4.5:1 on surface, raised and its own tint. Absorb --work-why-*, --work-st-*, --work-dk-* and the Social channel hues.'],
    ['Tooltip', 'NEW', '--hq-tooltip-bg, --hq-tooltip-fg', 'The inverse plane.'],
    ['Type', 'CHANGED', '--hq-type-display, -title, -heading, -rail, -eyebrow (+ tracking)', 'Seven sizes on a 1.2 step: 11, 12, 13, 15, 18, 22, 28.'],
    ['Type', 'NEW', '--hq-type-title-lg, -body-strong, -chip, -stat, -mono, -kbd, --hq-numeric', 'Page titles, card titles, chips, stat figures, copyable ids, shortcut keys, tabular figures.'],
    ['Radius', 'CHANGED', '--hq-radius-xs 3→4, -sm 5→6, -md 7→8, -lg 10→12, -sheet 12→16', 'An even grid. --hq-radius-control stays 8.'],
    ['Radius', 'NEW', '--hq-radius-2xs, -xl, -chip, -item, -popover, -card, -panel, -dialog, -deck', 'Semantic aliases so components never pick a number; popover = item + 4.'],
    ['Space and size', 'NEW', '--hq-space-5xl, --hq-size-deck-gap, --hq-size-control-xs, --hq-size-focus-halo, --hq-border-width, --hq-border-width-strong', 'The gap around the deck, inline 20px buttons, the focus halo, named edge widths.'],
    ['Density', 'NEW', '--hq-density-row, --hq-density-cell-y, --hq-calendar-hour, [data-hq-density]', 'One attribute for compact, default and roomy rhythm.'],
    ['Motion', 'NEW', '--hq-spring-snappy, -smooth, -bouncy (+ -duration), --hq-duration-slowest, --hq-duration-fade, --hq-ease-inout, --hq-motion-press-depth, -lift, -scale-lift, -tilt-drag', 'Three springs as CSS linear() with matching stiffness and damping; a fade that survives reduced motion; named distances.'],
    ['Motion', 'CHANGED', '--hq-ease-spring, --hq-motion-scale-press, --hq-motion-stagger', 'Spring is the snappy spring; press scale 0.97→0.96 (icon buttons and chips only); stagger 28→24ms.'],
    ['Components', 'CHANGED', '--hq-input-bg, --hq-button-secondary-bg*, --hq-button-secondary-edge*', 'Light inputs are raised paper; secondary buttons are keys with a hairline ring.'],
    ['Components', 'NEW', '--hq-card-edge, --hq-focus-ring-halo, [data-hq-contrast="more"], [data-hq-token-scope]', 'Card ring, focus halo, the opt-in for 3:1 edges everywhere, and the scope that re-resolves derived tokens.'],
  ];
  G.tokenList = () => `<div class="g-cap" style="margin:0 0 12px;padding:0"><h2>New and changed tokens</h2><span>Everything else in hq-tokens.css is used as it is today. Values are in tokens-proposed.css and generated.css.</span></div>
    <div class="hq-panel"><table class="t"><thead><tr><th style="width:9%">Group</th><th style="width:7%">Status</th><th style="width:44%">Tokens</th><th>What they are for</th></tr></thead><tbody>
      ${TOK.map(([g, s, t, why]) => `<tr><td>${g}</td><td>${s === 'NEW' ? chip('New', { tone: 'accent' }) : chip('Changed')}</td><td><code>${t}</code></td><td>${why}</td></tr>`).join('')}
    </tbody></table></div>`;
})();
