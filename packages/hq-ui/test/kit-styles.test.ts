import { describe, expect, it } from 'vitest';
import { STATUS_TONES } from '../src/components/StatusChip';
import { HQ_HUES, HQ_TOKEN_NAMES } from '../src/tokens';
import { cssKeyframes, cssRules, readCss } from './support/css';

// Custom properties a component sets itself (through CSSOM) and reads in its own stylesheet; they are not design tokens.
const LOCAL_PROPERTIES = new Set(['--hq-seg-count', '--hq-seg-index', '--hq-tab-x', '--hq-tab-y', '--hq-tab-w', '--hq-tab-h']);
const known = new Set<string>(HQ_TOKEN_NAMES);

describe.each([['components/controls.css'], ['components/overlays.css']] as const)('%s', (file) => {
  const css = readCss(file);
  const rules = cssRules(css);

  it('is non-trivial and scopes every selector to an .hq-* class', () => {
    expect(rules.length).toBeGreaterThan(8);
    for (const { selectors } of rules) for (const selector of selectors) expect(selector).toMatch(/^\.hq-/);
  });

  it('never targets preserved content and never rests on opacity, filter or blend modes', () => {
    expect(css).not.toMatch(/data-hq-content/);
    for (const { body } of rules) expect(body).not.toMatch(/(^|[;\s])(filter|backdrop-filter|mix-blend-mode|opacity)\s*:/);
  });

  it('references only declared tokens (plus the properties a component sets itself) and no raw colours', () => {
    const used = [...css.matchAll(/var\((--hq-[a-z0-9-]+)/g)].map((m) => m[1]!);
    expect(used.length).toBeGreaterThan(10);
    expect(used.filter((name) => !known.has(name) && !LOCAL_PROPERTIES.has(name))).toEqual([]);
    expect(css).not.toMatch(/#[0-9a-fA-F]{3,8}\b|rgba?\(|hsla?\(/);
  });

  it('drives every transition and animation from duration tokens, which collapse under reduced motion', () => {
    for (const m of css.matchAll(/transition:([^;]+);/g)) expect(m[1]).toMatch(/var\(--hq-duration-/);
    for (const m of css.matchAll(/animation:([^;]+);/g)) expect(m[1]).toMatch(/var\(--hq-duration-/);
  });

  it('keeps shapes visible in forced-colours mode', () => {
    expect(css).toMatch(/@media \(forced-colors: active\)/);
    const forced = css.slice(css.indexOf('@media (forced-colors: active)'));
    expect(forced).toMatch(/CanvasText|Highlight|ButtonText/);
  });

  it('writes no inline-style hooks: nothing here needs a style attribute or an injected rule', () => {
    expect(css).not.toMatch(/!important/);
    expect(css).not.toMatch(/@import|url\(/);
  });
});

describe('form control styles', () => {
  const css = readCss('components/controls.css');
  const rules = cssRules(css);
  const has = (selector: string) => rules.some(({ selectors }) => selectors.includes(selector));
  const body = (selector: string) => rules.filter(({ selectors }) => selectors.includes(selector)).map((rule) => rule.body).join(';');

  it('styles the states each control documents', () => {
    for (const selector of [
      '.hq-field', '.hq-field-input', '.hq-field-input::placeholder', '.hq-field-control:focus-within',
      '.hq-field[data-disabled] .hq-field-control', '.hq-field[data-readonly] .hq-field-control',
      '.hq-field--invalid .hq-field-control', '.hq-field--busy .hq-field-control', '.hq-select-input',
      '.hq-check-input:checked', '.hq-check-input:indeterminate', '.hq-check-input:disabled', '.hq-radio-input:checked',
      '.hq-switch-input:checked', '.hq-switch-input:disabled', '.hq-segmented-item[aria-checked="true"]', '.hq-segmented-item:disabled',
      '.hq-chip--filter[aria-pressed="true"]', '.hq-chip--filter:disabled', '.hq-kbd',
    ]) expect(has(selector), selector).toBe(true);
  });

  it('draws the shared focus ring on every focusable control', () => {
    const focus = rules.filter(({ body: text }) => /outline: var\(--hq-size-focus-width\) solid var\(--hq-focus\)/.test(text)).flatMap((rule) => rule.selectors);
    // A field is a composite (input plus adornments), so its ring follows focus-within; the rest follow focus-visible.
    // Every ring is the shared 2px --hq-focus outline.
    const ringed: [string, string][] = [
      ['hq-field-control', ':focus-within'], ['hq-check-input', ':focus-visible'], ['hq-radio-input', ':focus-visible'],
      ['hq-switch-input', ':focus-visible'], ['hq-segmented-item', ':focus-visible'], ['hq-chip--filter', ':focus-visible'], ['hq-chip-remove', ':focus-visible'],
    ];
    for (const [control, state] of ringed) {
      expect(focus.some((selector) => selector.includes(control) && selector.endsWith(state)), control).toBe(true);
    }
  });

  it('moves the segmented thumb and the switch thumb on transform only', () => {
    expect(body('.hq-segmented-thumb')).toMatch(/transform: translateX\(/);
    expect(body('.hq-segmented-thumb')).toMatch(/transition: transform /);
    expect(body('.hq-switch-thumb')).toMatch(/transition: transform /);
    for (const selector of ['.hq-segmented-thumb', '.hq-switch-thumb']) expect(body(selector)).not.toMatch(/transition:[^;]*\b(left|right|width|margin|inset)\b/);
  });

  it('gives the segmented control one control radius and the shared filled selection with no stripe', () => {
    expect(body('.hq-segmented-thumb')).toMatch(/background: var\(--hq-segmented-thumb\)/);
    expect(css).not.toMatch(/inset\s+-?[1-9]\d*px\s+0/);
    expect(css).not.toMatch(/aria-checked="true"\]::after/);
  });

  it('seats a radius-thumb thumb inside the control radius, with the hover fills and the 600 selected weight the filled selection calls for', () => {
    expect(body('.hq-segmented')).toMatch(/border-radius: var\(--hq-radius-control\)/);
    expect(body('.hq-segmented-thumb')).toMatch(/border-radius: var\(--hq-radius-thumb\)/);
    expect(body('.hq-segmented-item[aria-checked="true"]')).toMatch(/font-weight: var\(--hq-font-weight-semibold\)/);
    expect(body('.hq-segmented-item:hover:not([aria-checked="true"]):not(:disabled)::before')).toMatch(/background: var\(--hq-segmented-bg-hover\)/);
    const hoverThumb = rules.find(({ selectors }) => selectors.some((selector) => selector.startsWith('.hq-segmented:has(')));
    expect(hoverThumb?.body).toMatch(/background: var\(--hq-segmented-thumb-hover\)/);
  });
});

describe('overlay styles', () => {
  const css = readCss('components/overlays.css');
  const rules = cssRules(css);
  const body = (selector: string) => rules.filter(({ selectors }) => selectors.includes(selector)).map((rule) => rule.body).join(';');

  it('positions tooltip and popover as fixed layers on the shared layer tokens, leaving transform free for animation', () => {
    expect(body('.hq-tooltip')).toMatch(/position: fixed/);
    expect(body('.hq-tooltip')).toMatch(/z-index: var\(--hq-z-tooltip\)/);
    expect(body('.hq-popover')).toMatch(/position: fixed/);
    expect(body('.hq-popover')).toMatch(/z-index: var\(--hq-z-popover\)/);
    expect(body('.hq-sheet-layer')).toMatch(/z-index: var\(--hq-z-drawer\)/);
    for (const selector of ['.hq-tooltip', '.hq-popover', '.hq-sheet']) expect(body(selector)).not.toMatch(/(^|[;\s])transform:/);
  });

  it('sets a transform origin for each of the twelve placements', () => {
    const origins = rules.flatMap(({ selectors }) => selectors).filter((selector) => /^\.hq-floating\[data-placement=/.test(selector));
    expect(origins).toHaveLength(12);
  });

  it('anchors a sheet to the inline edge so it mirrors in right-to-left layouts', () => {
    expect(body('.hq-sheet--end')).toMatch(/inset-inline-end: 0/);
    expect(body('.hq-sheet--start')).toMatch(/inset-inline-start: 0/);
  });
});

describe('overlay motion', () => {
  const css = readCss('motion/motion.css');
  const rules = cssRules(css);
  const keyframes = cssKeyframes(css);

  it('animates opacity and transform only', () => {
    for (const name of ['hq-popover-in', 'hq-dialog-in', 'hq-sheet-end-in', 'hq-sheet-end-out', 'hq-sheet-start-in', 'hq-sheet-start-out']) {
      const frames = keyframes.get(name);
      expect(frames, name).toBeDefined();
      const properties = [...frames!.matchAll(/([a-z-]+)\s*:/g)].map((m) => m[1]!);
      for (const property of properties) expect(['opacity', 'transform']).toContain(property);
    }
  });

  it('keys enter and exit on data-hq-presence for dialog, sheet, popover and tooltip', () => {
    const selectors = rules.flatMap((rule) => rule.selectors).join('\n');
    for (const motion of ['dialog', 'popover', 'tooltip', 'sheet-end', 'sheet-start']) {
      expect(selectors, `${motion} enter`).toMatch(new RegExp(`data-hq-presence="enter"\\]\\[data-hq-motion="${motion}"`));
      expect(selectors, `${motion} exit`).toMatch(new RegExp(`data-hq-presence="exit"\\]\\[data-hq-motion="${motion}"`));
    }
  });

  it('mirrors the sheet slide for right-to-left layouts', () => {
    expect(css).toMatch(/"enter"\]\[data-hq-motion="sheet-end"\] > \.hq-sheet:dir\(rtl\) \{ animation-name: hq-sheet-start-in; \}/);
    expect(css).toMatch(/"exit"\]\[data-hq-motion="sheet-end"\] > \.hq-sheet:dir\(rtl\) \{ animation-name: hq-sheet-start-out; \}/);
    expect(css).toMatch(/"enter"\]\[data-hq-motion="sheet-start"\] > \.hq-sheet:dir\(rtl\) \{ animation-name: hq-sheet-end-in; \}/);
    expect(css).toMatch(/"exit"\]\[data-hq-motion="sheet-start"\] > \.hq-sheet:dir\(rtl\) \{ animation-name: hq-sheet-end-out; \}/);
  });

  it('times scrims, panels and tooltips only with durations that collapse under both reduced-motion preferences', () => {
    for (const selector of [
      '[data-hq-motion="dialog"] > .hq-dialog-scrim', '[data-hq-motion^="sheet-"] > .hq-sheet-scrim',
      '[data-hq-motion="dialog"] > .hq-dialog', '[data-hq-motion="sheet-start"] > .hq-sheet',
      '[data-hq-motion="sheet-end"] > .hq-sheet', '[data-hq-motion="tooltip"]', '[data-hq-motion="popover"]',
    ]) {
      const matching = rules.filter(rule => rule.selectors.some(s => s.endsWith(selector)));
      expect(matching.flatMap(rule => rule.selectors)).toEqual(expect.arrayContaining([
        '[data-hq-presence="enter"]' + selector, '[data-hq-presence="exit"]' + selector,
      ]));
      for (const { body } of matching) {
        expect(body, selector).toMatch(/animation: hq-[\w-]+ var\(--hq-duration-(fast|base|slow)\)/);
        expect(body, selector).not.toMatch(/animation-duration:|--hq-duration-(reduced-fade|fade-floor)/);
      }
    }
  });

  it('turns the skeleton sheen off under reduced motion', () => {
    expect(readCss('components/hq-ui.css')).toMatch(/@media \(prefers-reduced-motion: reduce\) \{ \.hq-skeleton::after \{ animation: none; \} \}/);
  });
});

describe('toast reduced motion', () => {
  it('fades the toast in over the invariant duration instead of moving it', () => {
    const css = readCss('feedback/feedback.css');
    expect(css).toMatch(/hq-fade-in var\(--hq-duration-reduced-fade\) linear both/);
    expect(css).toMatch(/:root\[data-hq-motion="reduce"\]/);
  });
});

describe('float surfaces', () => {
  const rulesOf = (file: string) => cssRules(readCss(file));
  const bodyOf = (file: string, selector: string) => rulesOf(file).filter(({ selectors }) => selectors.includes(selector)).map((rule) => rule.body).join(';');
  const FLOATS: readonly [file: string, selector: string, elevation: 2 | 3][] = [
    ['components/overlays.css', '.hq-tooltip', 2], ['components/overlays.css', '.hq-popover', 2], ['components/hq-ui.css', '.hq-menu-list', 2],
    ['components/overlays.css', '.hq-sheet', 3], ['components/hq-ui.css', '.hq-dialog', 3], ['components/hq-ui.css', '.hq-toast', 3],
  ];

  it('gives each float its elevation: menus, popovers and tooltips e2, dialogs, sheets and toasts e3', () => {
    for (const [file, selector, level] of FLOATS) {
      const body = bodyOf(file, selector);
      expect(body, selector).toMatch(new RegExp(`box-shadow: var\\(--hq-elev-${level}\\)`));
      expect(body, selector).not.toMatch(/--hq-shadow-overlay/);
    }
  });

  it('fills menus, popovers, sheets and dialogs with the float fill, which palettes keep at the raised colour', () => {
    for (const [file, selector] of FLOATS.filter(([, selector]) => selector !== '.hq-tooltip' && selector !== '.hq-toast')) {
      expect(bodyOf(file, selector), selector).toMatch(/background: var\(--hq-float-bg\)/);
    }
  });

  it('takes the popover, dialog and item radii and the sheet, dialog and toast widths from tokens', () => {
    expect(bodyOf('components/hq-ui.css', '.hq-menu-list')).toMatch(/border-radius: var\(--hq-radius-popover\)/);
    expect(bodyOf('components/hq-ui.css', '.hq-menu-item')).toMatch(/border-radius: var\(--hq-radius-item\)/);
    expect(bodyOf('components/hq-ui.css', '.hq-menu-item')).toMatch(/min-height: var\(--hq-size-row-menu\)/);
    expect(bodyOf('components/hq-ui.css', '.hq-dialog')).toMatch(/border-radius: var\(--hq-radius-dialog\)/);
    expect(bodyOf('components/hq-ui.css', '.hq-dialog')).toMatch(/width: min\(var\(--hq-size-dialog\), 100%\)/);
    expect(bodyOf('components/overlays.css', '.hq-sheet')).toMatch(/width: min\(var\(--hq-size-sheet\)/);
    expect(bodyOf('components/overlays.css', '.hq-tooltip')).toMatch(/max-width: min\(var\(--hq-size-tooltip-max\)/);
    expect(bodyOf('components/hq-ui.css', '.hq-toast')).toMatch(/width: min\(var\(--hq-size-toast\)/);
  });

  it('never animates a float shadow: elevation changes are discrete', () => {
    for (const [file, selector] of FLOATS) expect(bodyOf(file, selector), selector).not.toMatch(/transition[^;]*box-shadow/);
  });
});

describe('focus offsets', () => {
  const offsetOf = (file: string, selector: string) => {
    // The last matching rule is the one that wins the cascade.
    const rule = cssRules(readCss(file)).filter(({ selectors, body }) => selectors.includes(selector) && /outline-offset:/.test(body)).at(-1);
    return /outline-offset: ([^;]+)/.exec(rule?.body ?? '')?.[1]?.trim();
  };

  it('rings a text field one pixel out, a segment, switch, checkbox and chip two pixels out, and rows and panes inside', () => {
    expect(offsetOf('components/controls.css', '.hq-field-control:focus-within')).toBe('var(--hq-size-focus-offset-field)');
    for (const selector of ['.hq-segmented-item:focus-visible', '.hq-chip--filter:focus-visible']) expect(offsetOf('components/controls.css', selector), selector).toBe('var(--hq-size-focus-offset)');
    expect(offsetOf('components/hq-ui.css', '.hq-menu-item:focus-visible')).toBe('var(--hq-size-focus-offset-inset)');
    expect(offsetOf('components/hq-ui.css', '.hq-splitter:focus-visible')).toBe('var(--hq-size-focus-offset-inset)');
    expect(offsetOf('components/overlays.css', '.hq-popover:focus-visible')).toBe('var(--hq-size-focus-offset-inset)');
  });

  it('never transitions the ring', () => {
    for (const file of ['components/controls.css', 'components/hq-ui.css', 'components/overlays.css']) {
      for (const { body } of cssRules(readCss(file))) if (/outline:/.test(body)) expect(body, file).not.toMatch(/transition[^;]*outline/);
    }
  });
});

describe('control geometry from tokens', () => {
  const rules = cssRules(readCss('components/controls.css'));
  const body = (selector: string) => rules.filter(({ selectors }) => selectors.includes(selector)).map((rule) => rule.body).join(';');

  it('sizes the checkbox, radio, switch and chip from the size tokens', () => {
    expect(body('.hq-check-control')).toMatch(/width: var\(--hq-size-check\); height: var\(--hq-size-check\)/);
    expect(body('.hq-switch-control')).toMatch(/width: var\(--hq-size-switch-width\); height: var\(--hq-size-switch-height\)/);
    expect(body('.hq-switch-thumb')).toMatch(/width: var\(--hq-size-switch-thumb\); height: var\(--hq-size-switch-thumb\)/);
    expect(body('.hq-switch-input:checked ~ .hq-switch-thumb')).toMatch(/translateX\(calc\(var\(--hq-size-switch-width\) - var\(--hq-size-switch-height\)\)\)/);
    expect(body('.hq-chip')).toMatch(/height: var\(--hq-size-chip\)/);
    expect(body('.hq-chip')).toMatch(/border-radius: var\(--hq-radius-chip\)/);
  });

  it('sets keycaps in the mono type role', () => {
    expect(body('.hq-kbd')).toMatch(/font: var\(--hq-type-mono\)/);
  });
});

describe('danger-ghost button', () => {
  const rules = cssRules(readCss('components/hq-ui.css'));
  const body = (selector: string) => rules.filter(({ selectors }) => selectors.includes(selector)).map((rule) => rule.body).join(';');

  it('is transparent with danger text, and fills danger-soft with danger-on-soft text on hover', () => {
    expect(body('.hq-btn--danger-ghost')).toMatch(/background: transparent; color: var\(--hq-danger-ghost-fg\)/);
    expect(body('.hq-btn--danger-ghost:hover')).toMatch(/background: var\(--hq-danger-ghost-bg-hover\); color: var\(--hq-danger-on-soft\)/);
    expect(body('.hq-btn--danger-ghost:disabled')).toMatch(/background: transparent/);
  });
});

describe('notice edges', () => {
  const css = readCss('feedback/feedback.css');
  const rules = cssRules(css);

  it('draws each tone\'s edge from its *-edge role, with no colour mixing in the stylesheet', () => {
    expect(css).not.toMatch(/color-mix\(/);
    for (const tone of ['info', 'success', 'warning', 'danger']) {
      const body = rules.filter(({ selectors }) => selectors.includes(`.hq-notice--${tone}`)).map((rule) => rule.body).join(';');
      expect(body, tone).toMatch(new RegExp(`border-color: var\\(--hq-${tone}-edge\\)`));
    }
  });
});

describe('status chip', () => {
  const rules = cssRules(readCss('components/hq-ui.css'));
  const body = (selector: string) => rules.filter(({ selectors }) => selectors.includes(selector)).map((rule) => rule.body).join(';');

  it('fills success, warning, danger and info with the soft fill, on-soft text and edge role', () => {
    for (const tone of ['success', 'warning', 'danger', 'info']) {
      const chip = body(`.hq-status--${tone}`);
      expect(chip, tone).toMatch(new RegExp(`background: var\\(--hq-${tone}-soft\\)`));
      expect(chip, tone).toMatch(new RegExp(`color: var\\(--hq-${tone}-on-soft\\)`));
      expect(chip, tone).toMatch(new RegExp(`inset 0 0 0 1px var\\(--hq-${tone}-edge\\)`));
    }
    expect(body('.hq-status')).toMatch(/background: var\(--hq-control\); color: var\(--hq-text-muted\)/);
    expect(body('.hq-status')).toMatch(/border-radius: var\(--hq-radius-chip\)/);
  });

  it('gives every tone, including running and queued, its own shape so colour never carries the state alone', () => {
    expect(STATUS_TONES).toEqual(expect.arrayContaining(['running', 'queued']));
    const shapes = STATUS_TONES.map((tone) => body(`.hq-status--${tone} .hq-status-shape`));
    for (const [index, shape] of shapes.entries()) expect(shape, STATUS_TONES[index]).not.toBe('');
    expect(new Set(shapes).size).toBe(STATUS_TONES.length);
  });

  it('holds the running arc still under reduced motion', () => {
    expect(readCss('components/hq-ui.css')).toMatch(/@media \(prefers-reduced-motion: reduce\) \{ \.hq-status--running \.hq-status-shape \{ animation: none; \} \}/);
  });
});

describe('hue chip', () => {
  const rules = cssRules(readCss('components/controls.css'));
  const rulesFor = (prefix: string) => rules.filter(({ selectors }) => selectors.some((selector) => selector.startsWith(prefix)));

  it('colours the dot with the hue and the tinted fill with the hue\'s soft tint, for each of the ten hues', () => {
    for (const hue of HQ_HUES) {
      const dot = rulesFor(`.hq-chip[data-hue="${hue}"] .hq-chip-dot`);
      expect(dot.map((rule) => rule.body).join(';'), hue).toMatch(new RegExp(`background: var\\(--hq-hue-${hue}\\)`));
      const tint = rulesFor(`.hq-chip[data-hue="${hue}"][data-hue-tint]`);
      expect(tint.map((rule) => rule.body).join(';'), hue).toMatch(new RegExp(`background: var\\(--hq-hue-${hue}-soft\\)`));
    }
  });

  it('sizes the dot from the dot token and never recolours the label', () => {
    expect(rules.filter(({ selectors }) => selectors.includes('.hq-chip-dot')).map((rule) => rule.body).join(';')).toMatch(/width: var\(--hq-size-dot\); height: var\(--hq-size-dot\)/);
    expect(rulesFor('.hq-chip[data-hue').map((rule) => rule.body).join(';')).not.toMatch(/(^|[;\s])color:/);
  });
});

describe('spring timing for indicators and marks', () => {
  const rules = cssRules(readCss('components/controls.css'));
  const body = (selector: string) => rules.filter(({ selectors }) => selectors.includes(selector)).map((rule) => rule.body).join(';');

  it('glides the segmented thumb and moves the switch thumb, check mark and radio dot on spring-snappy', () => {
    for (const selector of ['.hq-segmented-thumb', '.hq-switch-thumb', '.hq-check-mark', '.hq-radio-dot']) {
      expect(body(selector), selector).toMatch(/transition: transform var\(--hq-duration-spring-snappy\) var\(--hq-ease-spring-snappy\)/);
    }
    expect(body('.hq-segmented-thumb')).not.toMatch(/--hq-duration-base/);
  });
});

describe('segmented hit area', () => {
  const rules = cssRules(readCss('components/controls.css'));
  const body = (selector: string) => rules.filter(({ selectors }) => selectors.includes(selector)).map((rule) => rule.body).join(';');

  it('lets each segment fill the track, so it is as tall as the control and never below the 24px target', () => {
    expect(body('.hq-segmented')).toMatch(/padding: 0;/);
    expect(body('.hq-segmented-item')).toMatch(/height: var\(--hq-size-control-md\)/);
    expect(body('.hq-segmented--sm .hq-segmented-item')).toMatch(/height: var\(--hq-size-control-sm\)/);
    for (const rule of rules.filter(({ selectors }) => selectors.some((selector) => selector.includes('.hq-segmented-item')))) {
      expect(rule.body).not.toMatch(/height: calc\(/);
    }
  });

  it('insets the thumb and the hover fill by two pixels inside the segment, moving the thumb by whole segments', () => {
    expect(body('.hq-segmented-thumb')).toMatch(/inset-block: var\(--hq-space-3xs\); inset-inline-start: var\(--hq-space-3xs\)/);
    expect(body('.hq-segmented-thumb')).toMatch(/width: calc\(100% \/ var\(--hq-seg-count, 1\) - 2 \* var\(--hq-space-3xs\)\)/);
    expect(body('.hq-segmented-thumb')).toMatch(/translateX\(calc\(var\(--hq-seg-index, 0\) \* \(100% \+ 2 \* var\(--hq-space-3xs\)\)\)\)/);
    expect(body('.hq-segmented-item::before')).toMatch(/inset: var\(--hq-space-3xs\)/);
    expect(body('.hq-segmented')).toMatch(/isolation: isolate/);
  });
});
