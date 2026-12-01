/* Strata gallery: foundation sheets (planes and elevation, type, colour, geometry, motion). */
(() => {
  const { ic, btn, ibtn, chip, tchip, status, kbd, badge, choice, seg, input, toast, sheet, spec, rules, matrix } = G;
  const EB = 'D1 Foundation · Strata';

  /* ---------- 1. Planes and elevation ---------- */
  const scene = (theme, pal, name) => `
    <div class="scene hq-root" data-theme="${theme}" data-palette="${pal}" data-hq-token-scope>
      <span class="scene-name">${name}</span><span class="scene-lab" style="right:12px;top:11px">well · canvas</span>
      <div class="scene-deck">
        <span class="scene-lab" style="left:12px;top:9px">deck · surface · elev-2</span>
        <div class="scene-well hq-well"><span class="scene-lab" style="left:10px;top:7px">sunken</span><div style="position:absolute;left:10px;right:10px;bottom:10px">${input('<span class="hq-placeholder">Input well</span>', { cls: 'hq-input--sm' })}</div></div>
        <div class="scene-card hq-card"><span class="scene-lab" style="position:static">raised · elev-1</span><div class="row" style="gap:6px;margin-top:8px;flex-wrap:nowrap">${btn('Primary', 'primary', { size: 'sm' })}${btn('Key', 'secondary', { size: 'sm' })}</div></div>
        <ul class="hq-menu-list scene-float" style="top:186px"><li class="hq-menu-label" style="text-transform:none;letter-spacing:0;font:var(--hq-type-kbd)">float · elev-3</li><li class="hq-menu-item is-hover">Selected row</li><li class="hq-menu-item">Menu row</li></ul>
        <div class="scene-modal"><div class="hq-dialog"><span class="scene-lab" style="position:static">modal · elev-5 over scrim</span><div class="row" style="justify-content:flex-end;gap:6px">${btn('Cancel', 'ghost', { size: 'sm' })}${btn('Confirm', 'primary', { size: 'sm' })}</div></div></div>
      </div>
    </div>`;
  const elev = (n, use) => `<div class="elev-tile" style="box-shadow:var(--hq-lip-inset), var(--hq-elev-${n})"><b>elev-${n}</b><span class="hq-muted">${use}</span></div>`;
  G.boards.push({ id: 'layers', title: 'Planes and elevation', sub: 'Light and the four dark palettes, each drawn with its own roles.', html: () => sheet(EB, 'Planes and elevation',
    'Five planes under one light from above. Every theme uses the same recipe: an edge ring, a tight key shadow, a wide ambient shadow and a lit top edge. Shadow colour is derived from each palette’s canvas, never neutral black.', '1fr;align-content:start;gap:22px', `
    <div style="display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:12px">
      ${scene('light', 'light', 'Light')}${scene('dark', 'slate', 'Slate')}${scene('dark', 'graphite', 'Warm Graphite')}${scene('dark', 'harbor', 'Harbor')}${scene('dark', 'sage', 'Sage')}
    </div>
    <div style="display:grid;grid-template-columns:minmax(0,1.2fr) minmax(0,1fr);gap:28px">
      ${spec('Elevation scale', 'current theme · --hq-elev-0…5 · existing --hq-shadow-raised / overlay / drag become aliases of 1 / 3 / 4', `
        <div style="display:grid;grid-template-columns:repeat(6,minmax(0,1fr));gap:18px;padding:6px 4px 10px">
          ${elev(0, 'Flat. Ring only.')}${elev(1, 'Cards, panels, keys')}${elev(2, 'Deck, hover lift')}${elev(3, 'Menus, toasts')}${elev(4, 'Dragging')}${elev(5, 'Dialogs, sheets')}
        </div>
        <p class="note"><b>Finding.</b> In all four dark presets, subtle text, control borders, danger and info sit at their contrast minimum on <code>raised</code>, so a lighter float fill would fail them. Floats therefore keep the raised fill and separate by a stronger edge ring (18% of text), a lit lip (9%) and shadows scaled ×2.6. Today <code>--hq-shadow-raised</code> is <code>none</code> in dark and module CSS carries its own <code>--wk-shadow-*</code>; both are absorbed here.</p>`)}
      ${spec('Plane rules', '', `
        <table class="t"><thead><tr><th>Plane</th><th>Fill</th><th>Separated by</th><th>Used for</th></tr></thead><tbody>
          <tr><td>Well</td><td><code>canvas</code></td><td>nothing; it is the floor</td><td>Title bar, domain rail, the gap around the deck</td></tr>
          <tr><td>Deck</td><td><code>surface</code></td><td>elev-2, 14px radius, 8px gap</td><td>The working sheet of every domain</td></tr>
          <tr><td>Sunken</td><td><code>surface-sunken</code></td><td>hairline plus inner shadow</td><td>Board columns, segmented tracks, code</td></tr>
          <tr><td>Raised</td><td><code>surface-raised</code>, <code>key</code></td><td>elev-1 plus lip</td><td>Cards, panels, secondary buttons, inputs (light)</td></tr>
          <tr><td>Float</td><td><code>surface-overlay</code></td><td>elev-3 or 4, float ring</td><td>Menus, popovers, toasts, dragged cards</td></tr>
          <tr><td>Modal</td><td><code>surface-overlay</code></td><td>elev-5 over <code>scrim</code></td><td>Dialogs, sheets</td></tr>
        </tbody></table>`)}
    </div>`) });

  /* ---------- 2. Type, numerals, density ---------- */
  const T = [
    ['t-display', 'Larkspur Tea Co.', 'display · 600 28/34 · −0.022em'],
    ['t-title-lg', 'Autumn launch', 'title-lg · 600 22/28 · NEW'],
    ['t-title', 'Needs attention', 'title · 600 18/24'],
    ['t-heading', 'Linked across HQ', 'heading · 600 15/20'],
    ['t-body-strong', 'Learn three bread recipes', 'body-strong · 600 13/20 · NEW'],
    ['t-body', 'Drafts are editorial only. Nothing is posted from HQ.', 'body · 400 13/20'],
    ['t-label', 'Open canvas · Add version', 'label · 500 12/16'],
    ['t-small', 'Shown on cards and in Compare.', 'small · 400 12/16'],
    ['t-meta hq-num', 'captured 1 Dec 2026, 10:46', 'meta · 400 11/16 · tabular'],
    ['t-chip', 'Exploring · Owner-created', 'chip · 600 11/16 · NEW'],
    ['hq-eyebrow', 'Saved views', 'eyebrow · 600 11/14 · 0.07em'],
    ['t-mono', 'version-f16231a1 · /pricing/payment', 'mono · 400 12/16 · NEW'],
  ];
  const densList = (d, label) => `
    <div class="col" style="gap:6px"><span class="tok">${label}</span>
      <div class="spec-box spec-box--raised" style="padding:6px" data-hq-density="${d}">
        <div class="hq-rows">
          <div class="hq-row">${ic('layers', 'i--sm')}<span style="flex:1">Autumn launch</span><span class="hq-meta">5</span></div>
          <div class="hq-row" aria-selected="true">${ic('layers', 'i--sm')}<span style="flex:1;font-weight:600">Spring market stall</span><span class="hq-meta" style="color:inherit">2</span></div>
          <div class="hq-row">${ic('layers', 'i--sm')}<span style="flex:1">Atlas Weekend Market</span><span class="hq-meta">8</span></div>
        </div>
      </div>
    </div>`;
  const hours = (d, label) => `
    <div class="col" style="gap:6px"><span class="tok">${label}</span>
      <div class="hour-grid" data-hq-density="${d}"><div>09:00</div><div><div class="ev">Tasting</div></div><div>10:00</div><div></div></div>
    </div>`;
  G.boards.push({ id: 'type', title: 'Type, numerals and density', sub: 'Seven sizes on a 1.2 step, three weights, tabular figures for data, one density attribute.', html: () => sheet(EB, 'Type, numerals and density',
    'Today the kit and module CSS use sixteen font sizes, several of them half-pixels (10.5, 11.5, 12.5, 13.5). Strata keeps HQ’s compact 13px body and rebuilds the ladder so each step is visibly different from its neighbour.', 'minmax(0,1.3fr) minmax(0,1fr) minmax(0,1fr)', `
    ${spec('Scale', '11 · 12 · 13 · 15 · 18 · 22 · 28', `
      <div>${T.map(([cls, text, tok]) => `<div class="type-row"><span class="${cls}">${text}</span><span class="tok">${tok}</span></div>`).join('')}</div>
      <table class="t" style="margin-top:4px"><thead><tr><th>Found today</th><th>Becomes</th><th>Why</th></tr></thead><tbody>
        <tr><td class="hq-num">10.5, 11, 11.5</td><td class="hq-num">11</td><td>Rail, eyebrow, meta and chips share one small size; weight and case tell them apart.</td></tr>
        <tr><td class="hq-num">12, 12.5</td><td class="hq-num">12</td><td>Labels and small text.</td></tr>
        <tr><td class="hq-num">13, 13.5</td><td class="hq-num">13</td><td>Body. Card titles use 600 instead of a half-pixel.</td></tr>
        <tr><td class="hq-num">14, 15</td><td class="hq-num">15</td><td>Headings were 1px above body; now they read as headings.</td></tr>
        <tr><td class="hq-num">16, 17, 18</td><td class="hq-num">18</td><td>Dialog and panel titles.</td></tr>
        <tr><td class="hq-num">20, 22, 24</td><td class="hq-num">22</td><td>Page titles (absorbs the Work module’s own 20px page type).</td></tr>
        <tr><td class="hq-num">28</td><td class="hq-num">28</td><td>Display and stat figures only.</td></tr>
      </tbody></table>`)}
    ${spec('Numerals and weights', '', `
      <div class="spec-box spec-box--raised col" style="gap:0;padding:6px 14px">
        ${[['Captured', '1 Dec 2026, 10:46'], ['Planned', '3 Dec 2026, 09:30'], ['Versions', '1,284'], ['Runs today', '87'], ['Fresh sources', '98.4%']].map(([k, v]) => `<div class="type-row" style="padding:6px 0"><span class="hq-muted">${k}</span><span class="hq-num" style="font:var(--hq-type-body);font-variant-numeric:var(--hq-numeric)">${v}</span></div>`).join('')}
      </div>
      <div style="display:grid;grid-template-columns:repeat(3,1fr);gap:10px">
        <div class="spec-box spec-box--raised hq-stat"><span class="hq-eyebrow">Planned</span><b>7</b><span class="hq-stat-delta" style="color:var(--hq-success)">${ic('arrow-up', 'i--sm')}2 this week</span></div>
        <div class="spec-box spec-box--raised hq-stat"><span class="hq-eyebrow">Captures</span><b>1,284</b><span class="hq-meta">all projects</span></div>
        <div class="spec-box spec-box--raised hq-stat"><span class="hq-eyebrow">Fresh</span><b>98.4%</b><span class="hq-meta">of 61 sources</span></div>
      </div>
      <div class="row" style="gap:8px"><span class="hq-mono">version-f16231a1</span><span class="hq-mono">#285BB5</span><span class="hq-mono">1280×800 @1x</span>${kbd('Ctrl')}${kbd('K')}${kbd('F6')}</div>
      ${rules([
        '<b>400</b> for reading, <b>500</b> for labels and controls, <b>600</b> for headings and for the selected item. No other weights.',
        '<b>Tabular, lining figures</b> (<code>--hq-numeric</code>) wherever numbers stack or tick: meta, counts, times, tables, badges, stat tiles.',
        '<b>Mono</b> only for things a person may copy exactly: revision ids, hex values, routes, viewports and shortcut keys.',
        'Dates read <b>1 Dec 2026, 10:46</b>; times are 24-hour with a colon; ranges use an en dash.',
        'Uppercase appears in one place: the 11px eyebrow, tracked 0.07em.',
      ])}`)}
    ${spec('Density', 'data-hq-density="compact | default | roomy" on any subtree', `
      <div style="display:grid;grid-template-columns:1fr;gap:10px">
        ${densList('compact', 'compact · row 28')}${densList('default', 'default · row 32')}${densList('roomy', 'roomy · row 36')}
      </div>
      <div style="display:grid;grid-template-columns:repeat(3,1fr);gap:10px;align-items:start">${hours('compact', 'hour 40')}${hours('default', 'hour 48')}${hours('roomy', 'hour 56')}</div>
      <div class="row" style="gap:8px">${btn('24', 'secondary', { size: 'sm' })}${btn('30 default', 'secondary')}${btn('36', 'secondary', { size: 'lg' })}<span class="note">Control heights do not change with density; rows, cells and the calendar hour do.</span></div>`)}
    `) });

  /* ---------- 3. Colour roles ---------- */
  const sw = (bg, name) => `<div class="sw"><i style="background:${bg}"></i><span>${name}</span></div>`;
  const HUES = ['coral', 'amber', 'lime', 'green', 'teal', 'cyan', 'blue', 'violet', 'pink', 'grey'];
  const plane = (bg, label, inner) => `<div class="col" style="gap:5px"><div class="plane" style="background:${bg}">${inner}</div><span class="tok">${label}</span></div>`;
  const layer = (bg, over, label, extra = '') => `<div class="layer-demo" style="background:linear-gradient(${over},${over}), ${bg};${extra}">${label}</div>`;
  G.boards.push({ id: 'colour', title: 'Colour roles', sub: 'Accent, semantic status, categorical hues, focus, selection and state layers.', html: () => sheet(EB, 'Colour roles',
    'The accent is unchanged and used less: action, focus, selection emphasis and “now”. Status keeps HQ’s shape-plus-word rule and gains Running and Queued. Module-local hues move into one palette-aware set.', 'repeat(3,minmax(0,1fr))', `
    ${spec('Accent', 'each theme keeps its accent; three new derived roles', `
      <div class="sw-grid" style="grid-template-columns:repeat(4,minmax(0,1fr))">${sw('var(--hq-accent)', 'accent')}${sw('var(--hq-accent-hover)', 'accent-hover')}${sw('var(--hq-accent-pressed)', 'accent-pressed')}${sw('var(--hq-surface-selected)', 'selected')}${sw('var(--hq-accent-soft)', 'accent-soft')}${sw('var(--hq-accent-tint)', 'tint · NEW')}${sw('var(--hq-accent-border)', 'border · NEW')}${sw('var(--hq-accent-glow)', 'glow · NEW')}</div>
      ${rules(['<b>One primary action</b> per view carries the accent fill.', 'Accent also marks <b>focus</b>, checked controls, links, progress and <b>today / now</b>.', 'Accent is <b>never a status</b> and never decoration; running work uses it only while it moves.'])}`)}
    ${spec('Semantic status', 'text · soft · border NEW · shape + word', `
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px">
        ${[['success', 'check', 'Saved to this device'], ['warning', 'alert', 'Source is 9 days old'], ['danger', 'error', 'Capture failed'], ['info', 'info', 'Showing sample data']].map(([t, i, text]) => `<div class="hq-notice hq-notice--${t}" style="padding:7px 10px">${ic(i)}<span class="hq-notice-title">${text}</span><span></span></div>`).join('')}
      </div>
      <div class="row" style="gap:8px 14px">${status('success', 'Fresh')}${status('warning', 'Stale')}${status('danger', 'Failed')}${status('info', 'Info')}${status('running', 'Running')}${status('queued', 'Queued')}${status('unknown', 'Unknown')}${status('unavailable', 'Unavailable')}${status('neutral', 'Draft')}</div>
      <p class="note"><b>Running</b> (a turning arc) and <b>Queued</b> (a dotted ring) are new tones: Social already shows Queued, Running and Interrupted with its own markup. <code>--hq-*-border</code> replaces the per-file <code>color-mix()</code> edges in feedback.css.</p>`)}
    ${spec('Categorical hues', '--hq-hue-* and --hq-hue-*-soft · NEW', `
      <div class="row" style="gap:6px">${HUES.map((h) => chip(h, { hue: h })).join('')}</div>
      <table class="t"><thead><tr><th>Module token today</th><th>Hue</th></tr></thead><tbody>
        <tr><td><code>--work-why-need</code> · Reddit</td><td>coral</td></tr>
        <tr><td><code>--work-dk-deadline</code> · <code>--work-st-considering</code> · Article</td><td>amber</td></tr>
        <tr><td><code>--work-why-want</code> · <code>--work-dk-target</code></td><td>teal · cyan</td></tr>
        <tr><td><code>--work-st-next</code> · LinkedIn · Facebook</td><td>blue</td></tr>
        <tr><td style="white-space:normal"><code>--work-why-exploring</code> · <code>--work-dk-event</code> · <code>--work-st-on_hold</code></td><td>violet</td></tr>
        <tr><td><code>--work-dk-start</code> · <code>--work-st-active</code></td><td style="white-space:nowrap">lime · green</td></tr>
        <tr><td>TikTok · Instagram</td><td>pink</td></tr>
      </tbody></table>
      <p class="note"><b>Finding.</b> The Work hues were tuned for the base dark theme. On the real presets they miss 4.5:1 (blue on Sage <code>raised</code> is 2.96). Each palette now lifts every hue toward its own text colour until it passes on surface, raised and its own tint.</p>`)}
    ${spec('Focus ring', '2px ring · 2px offset · 4px halo · lands from 5px', `
      <div style="display:grid;grid-template-columns:repeat(4,1fr);gap:8px">
        ${plane('var(--hq-canvas)', 'canvas', btn('Focus', 'secondary', { cls: 'is-focus', size: 'sm' }))}
        ${plane('var(--hq-surface)', 'surface', btn('Focus', 'primary', { cls: 'is-focus', size: 'sm' }))}
        ${plane('var(--hq-surface-raised)', 'raised', ibtn('more', 'More', 'ghost', { cls: 'is-focus', size: 'sm' }))}
        ${plane('var(--hq-surface-selected)', 'selected', btn('Focus', 'ghost', { cls: 'is-focus', size: 'sm' }))}
      </div>
      <div class="row" style="gap:14px;flex-wrap:nowrap">${input('<span>Text field</span><span class="hq-caret"></span>', { cls: 'is-focus', style: 'width:150px' })}${choice('check', 'Checkbox', { on: true, cls: 'is-focus' })}${choice('switch', 'Switch', { on: true, cls: 'is-focus' })}</div>
      <p class="note">The ring is a real <code>outline</code>, so it survives forced colours and never needs a gap colour. Fields move the ring inside (1.5px) with a 3px halo so dense forms do not jump.</p>`)}
    ${spec('Selection', 'filled plane · faint accent ring NEW · weight 600 · never a stripe', `
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px">
        <div class="spec-box spec-box--raised" style="padding:6px"><div class="hq-rows">
          <div class="hq-row">${ic('layers', 'i--sm')}Autumn launch</div>
          <div class="hq-row" aria-selected="true" style="font-weight:600">${ic('layers', 'i--sm')}Spring market stall</div>
          <div class="hq-row is-hover">${ic('layers', 'i--sm')}Atlas Weekend Market</div>
        </div></div>
        <div class="col" style="gap:8px">
          <article class="hq-card" aria-selected="true" style="padding:9px 10px"><h4 class="hq-card-title">Selected card</h4><span class="hq-meta">tint + 1.5px accent-border</span></article>
          <div class="row" style="gap:6px">${tchip('Need', { on: true })}${tchip('Want')}${ibtn('grid', 'Grid', 'ghost', { attrs: 'aria-pressed="true"', size: 'sm' })}</div>
        </div>
      </div>
      <p class="note" style="font:var(--hq-type-body);color:var(--hq-text)">Text selection uses <span style="background:var(--hq-selection)">the accent at 20 to 30 percent</span> in every theme.</p>
      <p class="note">Module CSS still draws 20 side stripes (<code>border-left</code> or <code>inset 0 0</code> shadows, 2 to 3px) for states such as current, pending and today. Each maps to the filled plane, a tint or a hue chip.</p>`)}
    ${spec('State layers', 'one overlay recipe on every plane', `
      <div style="display:grid;grid-template-columns:repeat(3,1fr);gap:8px">
        ${[['var(--hq-surface)', 'surface'], ['var(--hq-surface-raised)', 'raised'], ['var(--hq-surface-sunken)', 'sunken']].map(([bg, n]) => `<div class="col" style="gap:5px"><span class="tok">on ${n}</span>
          ${layer(bg, 'transparent', 'Rest')}${layer(bg, 'var(--hq-surface-hover)', 'Hover')}${layer(bg, 'var(--hq-surface-pressed)', 'Pressed')}
          <div class="layer-demo" style="background:var(--hq-surface-selected);color:var(--hq-text-selected);font-weight:600;box-shadow:inset 0 0 0 1px var(--hq-selected-ring)">Selected</div>
          <div class="layer-demo" style="background:var(--hq-surface-selected-hover);color:var(--hq-text-selected);font-weight:600;box-shadow:inset 0 0 0 1px var(--hq-selected-ring)">Selected hover</div>
          <div class="layer-demo" style="background:linear-gradient(var(--hq-accent-tint),var(--hq-accent-tint)), ${bg};box-shadow:none;outline:1.5px dashed var(--hq-accent-border);outline-offset:-1.5px">Drop target</div>
          <div class="layer-demo" style="background:var(--hq-control-disabled);color:var(--hq-text-disabled)">Disabled</div></div>`).join('')}
      </div>`)}
    `) });

  /* ---------- 4. Radius, spacing, edges ---------- */
  const rad = (r, name, px, use) => `<div class="rad"><i style="border-radius:${r}"></i><b>${name}</b><span class="hq-num">${px}</span><span>${use}</span></div>`;
  const sp = (name, px) => `<div class="sp-row"><code class="tok">${name}</code><span class="hq-num">${px}</span><i style="width:${px * 3}px"></i></div>`;
  G.boards.push({ id: 'geometry', title: 'Radius, spacing and edges', sub: 'Six radii with a concentric rule, the existing space scale with rhythm rules, four kinds of edge.', html: () => sheet(EB, 'Radius, spacing and edges',
    'Module CSS sets border-radius to sixteen literal values and the tokens offer seven. Strata puts both on one even grid and gives every component a named radius, so nobody chooses a number. The 8px control radius is untouched.', 'minmax(0,1.05fr) minmax(0,1fr) minmax(0,0.95fr)', `
    ${spec('Radius scale', 'primitives 2 · 4 · 6 · 8 · 12 · 16 and semantic aliases', `
      <div style="display:grid;grid-template-columns:repeat(4,1fr);gap:14px 10px">
        ${rad('2px', '2xs', '2px NEW', 'status squares, ticks')}${rad('4px', 'xs', '4px (was 3)', 'checkbox, kbd, inner')}${rad('6px', 'sm · chip · item', '6px (was 5)', 'chips, rows, sm buttons')}${rad('8px', 'md · control', '8px', 'buttons, inputs, tabs')}
        ${rad('10px', 'popover', '10px = item + 4', 'menus, listboxes')}${rad('12px', 'lg · card · panel', '12px (was 10)', 'cards, panels, toasts')}${rad('14px', 'deck', '14px NEW', 'the working sheet')}${rad('16px', 'xl · dialog · sheet', '16px NEW', 'dialogs, sheets, columns')}
      </div>
      <table class="t"><thead><tr><th>Literal in module CSS</th><th>Count</th><th>Becomes</th></tr></thead><tbody>
        <tr><td class="hq-num">1px, 2px</td><td class="hq-num">29</td><td><code>2xs</code></td></tr>
        <tr><td class="hq-num">3px, 4px</td><td class="hq-num">31</td><td><code>xs</code></td></tr>
        <tr><td class="hq-num">5px, 6px, 7px</td><td class="hq-num">37</td><td><code>sm</code> / <code>chip</code> / <code>item</code></td></tr>
        <tr><td class="hq-num">8px, 9px</td><td class="hq-num">14</td><td><code>control</code></td></tr>
        <tr><td class="hq-num">10px, 12px</td><td class="hq-num">18</td><td><code>card</code> / <code>panel</code></td></tr>
        <tr><td class="hq-num">14px, 18px</td><td class="hq-num">2</td><td><code>xl</code></td></tr>
        <tr><td class="hq-num">99px, 999px, 50%</td><td class="hq-num">46</td><td><code>pill</code> (50% stays for true circles)</td></tr>
      </tbody></table>`)}
    ${spec('Concentric rule', 'inner radius = outer radius − inset, floor 4px', `
      <div style="display:grid;grid-template-columns:1fr 1fr 1fr;gap:12px;align-items:end;padding:18px 4px 6px">
        <div class="col" style="gap:8px;justify-items:center"><div class="nest" style="width:118px;height:86px;border-radius:10px;padding:4px;display:grid;align-content:start;gap:2px"><span class="dim" style="top:-16px;left:0">10</span><span class="dim" style="top:8px;right:-18px">4</span>
          <div class="hq-menu-item is-hover" style="min-height:24px">Rename</div><div class="hq-menu-item" style="min-height:24px">Duplicate</div><div class="hq-menu-item" style="min-height:24px">Archive</div></div><span class="tok">menu 10 → row 6</span></div>
        <div class="col" style="gap:8px;justify-items:center"><div class="nest" style="width:118px;height:86px;border-radius:12px;padding:8px;display:grid;align-content:space-between"><span class="dim" style="top:-16px;left:0">12</span><span class="dim" style="top:12px;right:-18px">8</span>
          <span class="hq-skeleton" style="width:70%;animation:none"></span><div class="row" style="justify-content:flex-end;gap:4px">${btn('Undo', 'secondary', { size: 'sm' })}</div></div><span class="tok">toast 12 → sm key 6</span></div>
        <div class="col" style="gap:8px;justify-items:center"><div class="nest" style="width:118px;height:86px;border-radius:16px;padding:14px 12px;display:grid;align-content:space-between"><span class="dim" style="top:-16px;left:0">16</span><span class="dim" style="top:16px;right:-22px">12+</span>
          <span class="hq-skeleton" style="width:80%;animation:none"></span><div class="row" style="justify-content:flex-end;gap:4px">${btn('Confirm', 'primary', { size: 'sm' })}</div></div><span class="tok">dialog 16 → control 8</span></div>
      </div>
      <p class="note">When the inset is 8px or more the corners no longer read as nested, so the child keeps its own radius. That is why controls stay 8px inside every container.</p>
      <h3 style="margin-top:6px">Edges <small>four kinds; a plane never gets a heavy border and a heavy shadow together</small></h3>
      <div style="display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:10px 14px">
        <div class="col" style="gap:6px"><div class="spec-box spec-box--raised" style="padding:0"><div style="padding:8px 10px">Row</div><div style="padding:8px 10px;border-top:1px solid var(--hq-border)">Row</div></div><span class="tok">divider · border</span></div>
        <div class="col" style="gap:6px"><div class="hq-card" style="padding:8px 10px;height:66px">Card</div><span class="tok">plane · edge-ring in elev-*</span></div>
        <div class="col" style="gap:6px"><div class="row" style="gap:8px;min-height:34px;flex-wrap:nowrap">${input('<span class="hq-placeholder">Field</span>', { style: 'width:84px' })}${choice('check', '')}${choice('radio', '')}${choice('switch', '')}</div><span class="tok">control · border-control 3:1</span></div>
        <div class="col" style="gap:6px"><div class="row" style="gap:8px;min-height:34px">${btn('Key', 'secondary')}${btn('Primary', 'primary')}</div><span class="tok">key · hairline + lip + drop</span></div>
      </div>
      <h3 style="margin-top:6px">Spacing in a card <small>measured on the Work card</small></h3>
      <div style="display:grid;grid-template-columns:auto minmax(0,1fr);gap:38px;align-items:center">
        <div style="position:relative;width:210px">
          <article class="hq-card wk-card"><h4 class="hq-card-title">${ic('flag', 'i--sm')}<span>Learn three bread recipes</span></h4><div class="hq-card-row">${chip('Want', { hue: 'teal' })}${chip('Soon')}${chip('14 Dec', { icon: 'calendar' })}</div><div class="hq-card-row"><span class="wk-area">Kitchen</span></div></article>
          <span class="red" style="inset:0 0 auto 0;height:12px"></span><span class="red" style="inset:auto 0 0 0;height:12px"></span><span class="red" style="inset:12px auto 12px 0;width:12px"></span><span class="red" style="inset:12px 0 12px auto;width:12px"></span>
          <span class="red red--gap" style="left:12px;right:12px;top:32px;height:8px"></span><span class="red red--gap" style="left:12px;right:12px;top:62px;height:8px"></span>
          <span class="dim" style="top:-1px;right:-22px">12</span><span class="dim" style="top:29px;right:-16px">8</span><span class="dim" style="top:59px;right:-16px">8</span>
        </div>
        ${rules(['<b>12</b> inset on every side.', '<b>8</b> between title, chips and meta.', '<b>4 to 6</b> between chips; <b>8</b> from icon to title.', 'Radius 12, so inner chips keep their own 6.'])}
      </div>`)}
    ${spec('Space', 'unchanged scale; one new top step', `
      <div class="col" style="gap:5px">${[['3xs', 2], ['2xs', 4], ['xs', 6], ['sm', 8], ['md', 12], ['lg', 16], ['xl', 20], ['2xl', 24], ['3xl', 32], ['4xl', 48], ['5xl NEW', 64]].map(([n, px]) => sp(n, px)).join('')}</div>
      ${rules([
        '<b>4</b> between an icon and its label; <b>6 to 8</b> between controls that act together.',
        '<b>12</b> inside cards and between groups; <b>16</b> inside panels and sheets; <b>20</b> inside dialogs.',
        '<b>24</b> page gutter and between sections (16 below 960px); <b>8</b> around the deck.',
        'Hit targets are at least <b>24px</b>; adjacent small targets keep 4px between them.',
      ])}
      <h3 style="margin-top:4px">More contrast <small>prefers-contrast: more, or data-hq-contrast="more"</small></h3>
      <div class="spec-box g-contrast-more" data-hq-token-scope style="display:flex;gap:10px;align-items:center;background:var(--hq-surface)">
        ${btn('Key', 'secondary')}<div class="hq-card" style="padding:6px 12px">Card</div><ul class="hq-menu-list" style="min-width:0;padding:4px"><li class="hq-menu-item">Float</li></ul>
      </div>
      <p class="note">Every hairline ring becomes the 3:1 control border; nothing else changes.</p>
      <h3 style="margin-top:4px">Also absorbed <small>other literals in module CSS</small></h3>
      <table class="t"><thead><tr><th>Found</th><th>Count</th><th>Becomes</th></tr></thead><tbody>
        <tr><td><code>--wk-shadow-*</code> (four names)</td><td class="hq-num">21</td><td><code>elev-1</code> to <code>elev-4</code></td></tr>
        <tr><td>Shadows with literal rgba()</td><td class="hq-num">11</td><td><code>elev-*</code>, <code>edge-ring</code></td></tr>
        <tr><td>Side stripes, 2 to 3px</td><td class="hq-num">20</td><td>filled plane, tint or hue chip</td></tr>
        <tr><td>Hex colours, Work and Social themes</td><td class="hq-num">29</td><td><code>--hq-hue-*</code></td></tr>
      </tbody></table>`)}
    `) });

  /* ---------- 5. Motion tokens and live demos ---------- */
  const springPts = (zeta, n = 40) => {
    const w = -Math.log(0.002) / zeta; const pts = [];
    for (let i = 0; i <= n; i += 1) {
      const t = i / n; let x;
      if (zeta < 1) { const wd = w * Math.sqrt(1 - zeta * zeta); x = 1 - Math.exp(-zeta * w * t) * (Math.cos(wd * t) + (zeta * w / wd) * Math.sin(wd * t)); }
      else x = 1 - Math.exp(-w * t) * (1 + w * t);
      pts.push([t, x]);
    }
    return pts;
  };
  const P = 12; const S = 52;
  const frame = `<path class="ax" d="M${P},${P + S}H${P + S}M${P},${P}H${P + S}"/>`;
  const bez = (name, [x1, y1, x2, y2], use) => `<div class="curve"><svg viewBox="0 0 76 76">${frame}<path class="ln" d="M${P},${P + S} C${P + x1 * S},${P + S - y1 * S} ${P + x2 * S},${P + S - y2 * S} ${P + S},${P}"/></svg><b>${name}</b><span>${use}</span></div>`;
  const spr = (name, zeta, use) => `<div class="curve"><svg viewBox="0 0 76 76">${frame}<polyline class="ln" points="${springPts(zeta).map(([t, x]) => `${(P + t * S).toFixed(1)},${(P + S - x * S).toFixed(1)}`).join(' ')}"/></svg><b>${name}</b><span>${use}</span></div>`;
  const dur = (name, ms, use) => `<div class="dur"><b>${name}</b><span class="hq-num">${ms}ms</span><span class="row" style="gap:8px;flex-wrap:nowrap"><i style="width:${Math.round(ms / 3.4)}px;flex:none"></i><span>${use}</span></span></div>`;
  const demo = (stage, title, cap) => `<div class="demo"><div class="demo-stage">${stage}</div><div class="demo-cap"><b>${title}</b><span>${cap}</span></div></div>`;
  G.boards.push({ id: 'motion', title: 'Motion tokens and live demos', sub: 'Durations and easings stay; three springs and a reduced-motion fade are new. Every tile loops in the page.', html: () => sheet(EB, 'Motion',
    'Motion explains where something came from, confirms a touch, or shows that work is still happening. Nothing moves for decoration, nothing on captured artwork moves at all, and every movement has a stated fallback.', '392px minmax(0,1fr)', `
    <div class="col" style="gap:14px">
      ${spec('Durations', 'unchanged, plus slowest', `<div class="col" style="gap:6px">
        ${dur('instant', 60, 'press down')}${dur('fast', 90, 'hover, colour, focus')}${dur('base', 160, 'small enters, exits')}${dur('slow', 240, 'scrim, check draw')}${dur('slower', 360, 'page transition')}${dur('slowest', 520, 'NEW · long travel')}
      </div>`)}
      ${spec('Easings', 'unchanged', `<div style="display:grid;grid-template-columns:repeat(4,1fr);gap:8px">${bez('standard', [0.2, 0, 0, 1], 'state change')}${bez('enter', [0.05, 0.7, 0.1, 1], 'arrivals')}${bez('exit', [0.4, 0, 1, 1], 'departures')}${bez('inout', [0.45, 0, 0.2, 1], 'NEW · loops')}</div>`)}
      ${spec('Springs', 'NEW · CSS linear() with matching stiffness and damping for scripts', `<div style="display:grid;grid-template-columns:repeat(4,1fr);gap:8px">${spr('snappy', 0.78, '280ms · 2% over')}${spr('smooth', 1, '380ms · none')}${spr('bouncy', 0.62, '460ms · 8% over')}
        <div class="col" style="gap:4px"><span class="tok">k 810 · c 44</span><span class="tok">k 267 · c 33</span><span class="tok">k 475 · c 27</span><span class="note" style="font:var(--hq-type-meta)">mass 1</span></div></div>`)}
      ${rules([
        '<b>Snappy</b> for things the pointer drives: glide, menus, toasts, press release.',
        '<b>Smooth</b> for large planes: dialogs, sheets, layout. No overshoot at that size.',
        '<b>Bouncy</b> only under 20px: switch thumb, radio dot, drop settle.',
        'Reduced motion stops all travel; colour and opacity keep a 120ms fade.',
      ])}
    </div>
    <div style="display:grid;grid-template-columns:repeat(4,minmax(0,1fr));grid-template-rows:repeat(3,minmax(0,1fr));gap:12px">
      ${demo(`<button type="button" class="hq-btn hq-btn--primary lp lp--std" style="animation-name:lp-press">Open canvas</button>`, 'Press', 'key travels 1px · 60ms down, snappy up')}
      ${demo(`<article class="hq-card lp lp--std" style="animation-name:lp-lift;width:150px;padding:9px 10px"><h4 class="hq-card-title">Stall signage ideas</h4><div class="hq-card-row">${chip('Exploring', { hue: 'violet' })}</div></article>`, 'Hover lift', '−2px and elev-1 to 2 · 160ms standard')}
      ${demo(`<button type="button" class="hq-btn hq-btn--secondary lp lp--std" style="animation-name:lp-focus;outline-style:solid">Add view</button>`, 'Focus ring', 'lands from 5px to 2px · 90ms')}
      ${demo(`<div class="hq-seg" style="position:relative;display:grid;grid-template-columns:repeat(3,56px);gap:0"><span class="hq-glide hq-glide--key lp" style="animation-name:lp-glide;z-index:0;top:3px;left:3px;width:56px;height:24px"></span>${['Week', 'Month', 'List'].map((n) => `<span class="hq-seg-item" style="position:relative;z-index:1;color:var(--hq-text)">${n}</span>`).join('')}</div>`, 'Selection glide', 'one plane travels · 280ms snappy')}
      ${demo(`<div class="row" style="gap:16px"><span class="hq-switch lp-sw"></span><span class="hq-check lp lp--std" style="animation-name:lp-check-bg"><svg viewBox="0 0 16 16"><path class="c lp lp--std" style="animation-name:lp-check;transition:none" d="M3.5 8.5l3 3 6-6.5"/></svg></span></div>`, 'Switch and check', 'thumb 460ms bouncy · check 160ms')}
      ${demo(`<div style="position:relative;width:150px;height:96px">${btn('Version', 'secondary', { size: 'sm', end: ic('chev-down', 'i--sm') })}<ul class="hq-menu-list lp" style="animation-name:lp-float;transform-origin:top left;position:absolute;top:28px;left:0;min-width:130px"><li class="hq-menu-item is-hover">Rename</li><li class="hq-menu-item">Duplicate</li></ul></div>`, 'Menu', 'scale 0.96 from the trigger · 280ms snappy')}
      ${demo(`<div style="position:absolute;inset:0"><div class="lp lp--std" style="animation-name:lp-scrim;position:absolute;inset:0;background:var(--hq-scrim)"></div><div class="hq-dialog lp lp--smooth" style="animation-name:lp-dialog;position:absolute;left:14%;right:14%;top:18px;width:auto;padding:10px 12px;gap:6px;border-radius:12px"><b>Delete version?</b><div class="row" style="justify-content:flex-end;gap:4px">${btn('Delete', 'danger', { size: 'sm' })}</div></div></div>`, 'Dialog', 'rise 8px, scale 0.96 · 380ms smooth')}
      ${demo(`<div style="position:absolute;inset:0;overflow:hidden"><div class="hq-sheet lp lp--smooth" style="animation-name:lp-sheet;width:56%;inset-block:6px;inset-inline-end:6px;border-radius:10px"><div class="hq-sheet-head" style="padding:7px 10px"><b>Edit draft</b></div><div style="padding:10px;display:grid;gap:6px"><span class="hq-skeleton" style="animation:none"></span><span class="hq-skeleton" style="width:60%;animation:none"></span></div></div></div>`, 'Sheet', 'slides 24px from the end · 380ms smooth')}
      ${demo(`<div class="lp" style="animation-name:lp-toast;width:92%">${toast({ tone: 'success', icon: 'check', title: 'Archived', action: 'Undo', timer: true })}</div>`, 'Toast', 'rise 16px · timer bar pauses on hover')}
      ${demo(`<div style="position:absolute;inset:8px;display:grid;grid-template-columns:1fr 1fr;gap:8px"><div class="hq-well" style="border-radius:10px;padding:5px"><article class="hq-card lp" style="animation-name:lp-drag;padding:6px 8px;position:relative;z-index:2"><b style="font:var(--hq-type-label);font-weight:600">Winter fair</b></article></div><div class="hq-well" style="border-radius:10px;padding:5px;display:grid;align-content:start;gap:4px"><div class="hq-card" style="padding:6px 8px"><b style="font:var(--hq-type-label);font-weight:600">Bread</b></div><div class="hq-dropslot lp lp--std" style="animation-name:lp-slot;min-height:28px;border-radius:8px"></div></div></div>`, 'Drag and drop', 'lift 1.03, tilt 1.6° · settle 460ms bouncy')}
      ${demo(`<div class="col" style="gap:6px;width:150px"><div class="hq-card lp lp--smooth" style="animation-name:lp-flip-a, lp-flash;padding:6px 8px"><b style="font:var(--hq-type-label);font-weight:600">Repaint the shed</b></div><div class="hq-card lp lp--smooth" style="animation-name:lp-flip-b;padding:6px 8px"><b style="font:var(--hq-type-label);font-weight:600">Finish the quilt</b></div></div>`, 'Layout change', 'FLIP · 380ms smooth, then a flash')}
      ${demo(`<div style="position:relative;width:150px;height:56px"><div class="col lp lp--std" style="animation-name:lp-hide;gap:8px;position:absolute;inset:0"><span class="hq-skeleton" style="width:80%"></span><span class="hq-skeleton"></span><span class="hq-skeleton" style="width:55%"></span></div><div class="col lp" style="animation-name:lp-reveal;gap:2px;position:absolute;inset:0"><b>Signal inbox</b><span class="hq-meta">3 new items · updated 10:52</span></div></div>`, 'Skeleton to content', 'one shared sheen · content rises 8px')}
    </div>`) });

  /* ---------- 6. Motion spec table ---------- */
  const M = [
    ['Hover, any control', 'background-color, color, box-shadow', 'fast 90', 'standard', 'none', 'unchanged (colour only)'],
    ['Press: filled or raised key', 'translateY, drop shadow to inner shadow', 'instant 60 down, 90 up', 'standard', '1px', 'colour and shadow only'],
    ['Press: icon button, chip', 'scale', 'instant 60 down, 90 up', 'standard', '0.96', 'colour only'],
    ['Focus arrives (keyboard)', 'outline-offset, halo', 'fast 90', 'standard', '5px to 2px', 'ring appears in place'],
    ['Selection changes in rail, nav, tabs, segmented', 'transform and width of one shared plane', '280', 'spring-snappy', 'to the sibling', 'plane jumps; no travel'],
    ['Checkbox checked / radio selected', 'stroke-dashoffset / scale', 'base 160 / 460', 'enter / spring-bouncy', 'none', 'instant'],
    ['Switch toggled; thumb while held', 'translateX, track colour; thumb width', '460; fast 90', 'spring-bouncy; standard', '12px; 14 to 18px', 'colour only'],
    ['Slider hover and drag', 'thumb scale, halo', '280', 'spring-snappy', '1.12', 'halo only'],
    ['Card hover', 'translateY, elev-1 to elev-2', 'base 160', 'standard', '−2px', 'shadow only'],
    ['Drag starts', 'scale, rotate, elev-4; origin dims to pending', 'base 160', 'spring-snappy', '1.03, 1.6°', 'elevation only'],
    ['Drop', 'transform to slot (FLIP), then accent flash', '460, flash 1200', 'spring-bouncy; standard', 'measured', 'flash only'],
    ['List reorder, filter, density, panel resize', 'transform (FLIP)', '380', 'spring-smooth', 'measured', 'cut'],
    ['Menu, popover, listbox opens', 'opacity, scale, translateY from trigger corner', '280', 'spring-snappy', '0.96, −4px', 'fade 120'],
    ['Menu, popover, listbox closes', 'opacity, scale', 'fast 90', 'exit', '0.98', 'fade 90'],
    ['Tooltip', 'opacity, translateY', 'fast 90, after 500 (0 if one closed under 300 ago)', 'enter', '4px', 'fade 90'],
    ['Dialog opens', 'scrim opacity; panel opacity, scale, translateY', 'scrim 240; panel 380', 'standard; spring-smooth', '0.96, 8px', 'fade 120'],
    ['Dialog closes', 'opacity, scale', 'base 160', 'exit', '0.98', 'fade 120'],
    ['Sheet opens / closes; content reflows', 'translateX, opacity; FLIP on content', '380 / 160', 'spring-smooth / exit', '24px / 16px', 'fade 120; cut'],
    ['Toast arrives / leaves; stack closes up', 'translateY, scale, opacity / translateX; transform', '280 / 160; 380', 'spring-snappy / exit; smooth', '16px, 0.96 / 16px', 'fade 120; cut'],
    ['Toast time remaining', 'scaleX of the bottom bar; pauses on hover and focus', 'autoDismissMs', 'linear', 'full width', 'static bar; timer still runs'],
    ['Save state changes', 'words roll; check draws; unsaved dot pulses once', '160; 240; 900', 'enter; enter; standard', '4px', 'words swap in place'],
    ['Loading', 'one sheen across all skeletons; content rises in sequence', '1500 loop; 240, stagger 24', 'inout; enter', '8px', 'static tint; no stagger'],
    ['Busy button; running status', 'spinner; sheen across filled keys; turning arc', '800 loop; 1600 loop; 900 loop', 'linear; inout', 'none', 'spinner slows to 2400; sheen off'],
    ['Splitter hover and drag', 'grip scaleY; line colour', '280; fast 90', 'spring-snappy; standard', '0 to 28px', 'colour only'],
  ];
  G.boards.push({ id: 'motion-spec', title: 'Motion spec', sub: 'Trigger, property, duration, easing, distance and the reduced-motion fallback for every component.', html: () => sheet(EB, 'Motion spec',
    'Durations are milliseconds and name the token. Under reduced motion (the OS setting or data-hq-motion="reduce") every distance and scale collapses to rest; what remains is listed in the last column.', '1fr', `
    <table class="t" style="font:var(--hq-type-meta)"><thead><tr><th style="width:21%">Trigger</th><th style="width:23%">Property</th><th style="width:16%">Duration</th><th style="width:13%">Easing</th><th style="width:10%">Distance</th><th>Reduced motion</th></tr></thead>
      <tbody>${M.map((r) => `<tr>${r.map((c) => `<td style="padding-block:4.5px">${c}</td>`).join('')}</tr>`).join('')}</tbody></table>`) });
})();
