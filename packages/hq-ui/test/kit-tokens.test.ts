import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { COLOR_MODES, composite, contrastRatio, parseColor, type ColorMode, type ContrastTokenSource } from '../src/contrast';
import { CALENDAR_HOUR_HEIGHT } from '../src/calendar/geometry';
import { HQ_DELAYS, MOTION_DURATIONS, MOTION_EASINGS, MOTION_INVARIANTS } from '../src/motion/motion';
import { PALETTE_IDS, paletteTokens, resolvePalette } from '../src/palettes';
import { HQ_COMPONENT_TOKENS, HQ_DELAY_TOKENS, HQ_INVARIANT_MOTION_TOKENS, HQ_LAYOUT_TOKENS, HQ_MOTION_TOKENS, HQ_RADIUS_TOKENS, HQ_SPACE_TOKENS, HQ_TOKEN_NAMES, HQ_TYPE_TOKENS } from '../src/tokens';

interface Source extends ContrastTokenSource {
  invariant: Record<string, { value: string }>;
  font: Record<string, { value: string; use?: string }>;
  type: Record<string, { size: string; line: string }>;
  space: Record<string, string>;
  radius: Record<string, string>;
  size: Record<string, string>;
  layout: Record<string, { value: string }>;
  delay: Record<string, { value: string }>;
  motion: Record<string, string>;
  component: Record<string, string>;
  'motion-reduced': { values: Record<string, string> };
}

const tokens = JSON.parse(readFileSync(new URL('../src/tokens/hq-tokens.json', import.meta.url), 'utf8')) as Source;
const css = readFileSync(new URL('../src/tokens/hq-tokens.css', import.meta.url), 'utf8');

describe('additive scale tokens', () => {
  it('type sizes and line heights equal the values the type roles already use', () => {
    const sizes = new Set(Object.values(tokens.type).map((role) => role.size));
    const lines = new Set(Object.values(tokens.type).map((role) => role.line));
    const fontSizes = Object.entries(tokens.font).filter(([name]) => name.startsWith('size-')).map(([, token]) => token.value);
    const leadings = Object.entries(tokens.font).filter(([name]) => name.startsWith('leading-')).map(([, token]) => token.value);
    expect(fontSizes).toEqual(['11px', '12px', '13px', '14px', '17px', '20px', '24px']);
    expect(leadings).toEqual(['12px', '14px', '16px', '20px', '24px', '28px', '30px']);
    for (const size of fontSizes) expect(sizes.has(size), size).toBe(true);
    for (const line of leadings) expect(lines.has(line), line).toBe(true);
    expect(sizes.size).toBe(fontSizes.length);
    expect(lines.size).toBe(leadings.length);
  });

  it('space and radius additions are zero, hairline and aliases of the radius scale', () => {
    expect(tokens.space.none).toBe('0px');
    expect(tokens.space.hair).toBe('1px');
    expect(tokens.radius.none).toBe('0px');
    expect(tokens.radius.field).toBe(tokens.radius.control);
    expect(tokens.radius.md).toBe(tokens.radius.control);
    for (const name of ['item', 'chip', 'thumb', 'tooltip']) expect(tokens.radius[name], name).toBe('var(--hq-radius-sm)');
    for (const name of ['popover', 'card', 'panel']) expect(tokens.radius[name], name).toBe('var(--hq-radius-lg)');
    expect(['hairline', 'xs', 'sm', 'md', 'lg', 'sheet', 'dialog'].map((name) => tokens.radius[name])).toEqual(['2px', '4px', '6px', '8px', '10px', '12px', '14px']);
  });

  it('keeps the calendar hour row, the layout widths and the waiting thresholds in step with their sources', () => {
    expect(tokens.size['calendar-hour']).toBe(`${CALENDAR_HOUR_HEIGHT}px`);
    expect(Object.keys(tokens.layout)).toEqual(['pad-control-x', 'pad-card', 'pad-panel', 'gap-section', 'gutter-page', 'border-width', 'border-width-strong']);
    for (const [name, value] of Object.entries(HQ_DELAYS)) {
      const key = `delay-${name.replace(/[A-Z]/g, (letter) => `-${letter.toLowerCase()}`)}`;
      expect(tokens.delay[key]?.value, key).toBe(`${value}ms`);
    }
    expect(Object.keys(tokens.delay)).toHaveLength(Object.keys(HQ_DELAYS).length);
    expect(css).not.toMatch(/prefers-reduced-motion: reduce\)[^}]*--hq-delay-/);
  });

  it('keeps every token that existed before this layer', () => {
    for (const name of [
      '--hq-space-3xs', '--hq-space-xl', '--hq-space-4xl', '--hq-radius-xs', '--hq-radius-pill', '--hq-radius-control', '--hq-radius-sheet',
      '--hq-duration-base', '--hq-ease-spring', '--hq-motion-scale-enter', '--hq-motion-stagger', '--hq-type-body', '--hq-type-label',
      '--hq-font-family-sans', '--hq-font-weight-semibold', '--hq-z-popover', '--hq-surface-selected', '--hq-selected-bg', '--hq-nav-item-indicator',
    ]) expect(HQ_TOKEN_NAMES as readonly string[], name).toContain(name);
  });

  it('exports every new scale and component token in the token lists', () => {
    expect(HQ_SPACE_TOKENS).toEqual(expect.arrayContaining(['--hq-space-none', '--hq-space-hair']));
    expect(HQ_RADIUS_TOKENS).toEqual(expect.arrayContaining(['--hq-radius-none', '--hq-radius-field', '--hq-radius-tooltip', '--hq-radius-popover', '--hq-radius-card',
      '--hq-radius-hairline', '--hq-radius-dialog', '--hq-radius-item', '--hq-radius-chip', '--hq-radius-thumb', '--hq-radius-panel']));
    expect(HQ_LAYOUT_TOKENS).toHaveLength(Object.keys(tokens.layout).length);
    expect(HQ_DELAY_TOKENS).toHaveLength(Object.keys(tokens.delay).length);
    expect(HQ_TYPE_TOKENS).toEqual(expect.arrayContaining(['--hq-font-size-xs', '--hq-font-size-2xl', '--hq-font-leading-2xs', '--hq-font-leading-xl',
      '--hq-type-body-strong', '--hq-type-mono', '--hq-font-numeric', '--hq-type-title-lg', '--hq-font-size-3xl', '--hq-font-leading-2xl']));
    expect(HQ_MOTION_TOKENS).toEqual(expect.arrayContaining(['--hq-ease-spring-soft', '--hq-ease-spring-snappy', '--hq-motion-scale-lift']));
    expect(HQ_COMPONENT_TOKENS.length).toBeGreaterThanOrEqual(Object.keys(tokens.component).length);
    for (const name of Object.keys(tokens.component)) expect(HQ_COMPONENT_TOKENS as readonly string[], name).toContain(`--hq-${name}`);
  });
});

describe('motion tokens', () => {
  it('gives the TypeScript durations, easings and invariants the same values as the JSON source', () => {
    for (const [name, ms] of Object.entries(MOTION_DURATIONS)) expect(tokens.motion[`duration-${name}`]).toBe(`${ms}ms`);
    for (const [name, curve] of Object.entries(MOTION_EASINGS)) expect(tokens.motion[`ease-${name}`], name).toBe(curve);
    expect(`${MOTION_INVARIANTS.reducedFade}ms`).toBe(tokens.invariant['duration-reduced-fade']!.value);
    expect(`${MOTION_INVARIANTS.tooltipDelay}ms`).toBe(tokens.invariant['delay-tooltip']!.value);
  });

  it('collapses every movement under reduced motion but not the opacity-only fade or the hover delay', () => {
    const collapsed = Object.keys(tokens['motion-reduced'].values);
    for (const name of ['duration-base', 'duration-slower', 'motion-distance-md', 'motion-scale-enter', 'motion-scale-lift']) expect(collapsed).toContain(name);
    expect(tokens['motion-reduced'].values['motion-scale-lift']).toBe('1');
    for (const name of ['duration-reduced-fade', 'delay-tooltip']) expect(collapsed).not.toContain(name);
    const reduced = css.slice(css.indexOf('@media (prefers-reduced-motion: reduce)'));
    expect(reduced).toContain('--hq-motion-scale-lift: 1;');
    expect(reduced).not.toMatch(/--hq-duration-reduced-fade|--hq-delay-tooltip/);
  });

  it('declares the invariant motion tokens once, outside any colour scheme or reduced-motion block', () => {
    for (const name of HQ_INVARIANT_MOTION_TOKENS) {
      expect(css.split(`${name}:`)).toHaveLength(2);
      expect(css).toContain(`  ${name}: ${tokens.invariant[name.slice('--hq-'.length)]!.value};`);
    }
    expect(MOTION_INVARIANTS).toEqual({ reducedFade: 90, tooltipDelay: 400 });
  });
});

// Contrast of the new component roles. They alias existing colour roles, so this measures what each control actually
// renders in light, dark and in every dark palette. The 112 pairs in the token source are pinned and stay untouched.
type Resolve = (role: string) => ReturnType<typeof parseColor>;

function resolver(mode: ColorMode, palette?: string): Resolve {
  const overrides = palette ? paletteTokens(resolvePalette(palette as (typeof PALETTE_IDS)[number])) : {};
  return (role) => {
    const override = (overrides as Record<string, string | undefined>)[`--hq-${role}`];
    if (override) return parseColor(override);
    const entry = tokens.color[role];
    if (!entry) throw new Error(`unknown colour role ${role}`);
    return parseColor(entry[mode]);
  };
}

/** The colour role a component token aliases (`{text-subtle}` → `text-subtle`). */
function alias(component: string): string {
  const value = tokens.component[component];
  const match = value && /^\{([a-z0-9-]+)\}$/.exec(value);
  if (!match) throw new Error(`component ${component} is not a plain alias: ${value}`);
  return match[1]!;
}

interface Pair { readonly fg: string; readonly on: string; readonly min: number; readonly why: string }
const PAIRS: readonly Pair[] = [
  { fg: 'input-fg', on: 'input-bg', min: 4.5, why: 'typed text on the field' },
  { fg: 'input-placeholder', on: 'input-bg', min: 4.5, why: 'placeholder on the field' },
  // A boundary is measured against the surface around the control and against its own fill (WCAG 1.4.11 asks for a
  // visible edge against its surroundings). The field fill is its own role, white in light, so the edge keeps 3:1 on it.
  { fg: 'input-edge', on: 'input-bg', min: 3, why: 'field boundary on its own fill' },
  { fg: 'input-edge-hover', on: 'input-bg', min: 3, why: 'hovered field boundary on its own fill' },
  { fg: 'check-edge', on: 'check-bg', min: 3, why: 'checkbox boundary on its own fill' },
  { fg: 'input-edge', on: 'surface', min: 3, why: 'field boundary on the page' },
  { fg: 'input-edge', on: 'surface-raised', min: 3, why: 'field boundary on a card' },
  { fg: 'input-edge-hover', on: 'surface', min: 3, why: 'hovered field boundary on the page' },
  { fg: 'input-edge-hover', on: 'surface-raised', min: 3, why: 'hovered field boundary on a card' },
  { fg: 'input-edge-focus', on: 'input-bg', min: 3, why: 'focused field boundary' },
  { fg: 'input-edge-invalid', on: 'input-bg', min: 3, why: 'invalid field boundary' },
  { fg: 'check-edge', on: 'surface', min: 3, why: 'checkbox and radio boundary on the page' },
  { fg: 'check-edge', on: 'surface-raised', min: 3, why: 'checkbox and radio boundary on a card' },
  { fg: 'check-edge-hover', on: 'surface', min: 3, why: 'hovered checkbox and radio boundary on the page' },
  { fg: 'check-edge-hover', on: 'surface-raised', min: 3, why: 'hovered checkbox and radio boundary on a card' },
  { fg: 'check-fg-on', on: 'check-bg-on', min: 4.5, why: 'tick on the checked fill' },
  { fg: 'switch-track-off', on: 'surface-raised', min: 3, why: 'off switch track on a card' },
  { fg: 'switch-track-on', on: 'surface-raised', min: 3, why: 'on switch track on a card' },
  { fg: 'switch-track-off', on: 'surface', min: 3, why: 'off switch track on the page' },
  { fg: 'switch-track-on', on: 'surface', min: 3, why: 'on switch track on the page' },
  { fg: 'switch-thumb', on: 'switch-track-off', min: 3, why: 'thumb on the off track' },
  { fg: 'switch-thumb-on', on: 'switch-track-on', min: 3, why: 'thumb on the on track' },
  { fg: 'segmented-fg', on: 'segmented-track', min: 4.5, why: 'unselected segment label' },
  { fg: 'segmented-fg-hover', on: 'segmented-track', min: 4.5, why: 'hovered segment label' },
  { fg: 'segmented-thumb-fg', on: 'segmented-thumb', min: 4.5, why: 'selected segment label' },
  { fg: 'segmented-thumb-fg', on: 'segmented-thumb-hover', min: 4.5, why: 'selected segment label while hovered' },
  { fg: 'segmented-fg-hover', on: 'segmented-bg-hover', min: 4.5, why: 'hovered unselected segment label' },
  { fg: 'chip-fg', on: 'chip-bg', min: 4.5, why: 'chip label' },
  { fg: 'chip-fg', on: 'chip-bg-hover', min: 4.5, why: 'hovered chip label' },
  { fg: 'tooltip-fg', on: 'tooltip-bg', min: 4.5, why: 'tooltip text' },
  { fg: 'kbd-fg', on: 'kbd-bg', min: 4.5, why: 'key cap label' },
  { fg: 'text', on: 'popover-bg', min: 4.5, why: 'popover text' },
];

describe('component role contrast', () => {
  const rows = [
    ...COLOR_MODES.map((mode) => ({ name: mode, resolve: resolver(mode) })),
    ...PALETTE_IDS.map((id) => ({ name: `dark ${id}`, resolve: resolver('dark', id) })),
  ];

  it('covers light, dark and the four palettes', () => {
    expect(rows.map((row) => row.name)).toEqual(['light', 'dark', 'dark slate', 'dark graphite', 'dark harbor', 'dark sage']);
  });

  it.each(rows)('every new component pair meets its minimum in $name', ({ resolve }) => {
    const colour = (name: string): ReturnType<typeof parseColor> => (name in tokens.component ? resolve(alias(name)) : resolve(name));
    const failing = PAIRS.flatMap(({ fg, on, min, why }) => {
      const bg = colour(on);
      const ratio = contrastRatio(composite(colour(fg), bg), bg);
      return ratio + 1e-9 >= min ? [] : [`${why}: ${fg} on ${on} is ${ratio.toFixed(2)}:1, needs ${min}:1`];
    });
    expect(failing).toEqual([]);
  });

  it('every pair names component tokens that exist', () => {
    for (const { fg, on } of PAIRS) for (const name of [fg, on]) {
      expect(name in tokens.component || name in tokens.color, name).toBe(true);
    }
  });
});

describe('spec token names for the segmented control', () => {
  // The kit's stylesheet and Phase 1 tests use the segmented-* names; the build spec names the track and thumb
  // segment-track and segment-thumb. The two spec names are aliases that must always point at the same roles.
  it('keeps segment-track and segment-thumb on the same roles as segmented-track and segmented-thumb', () => {
    expect(tokens.component['segment-track']).toBe(tokens.component['segmented-track']);
    expect(tokens.component['segment-thumb']).toBe(tokens.component['segmented-thumb']);
    expect(HQ_COMPONENT_TOKENS).toEqual(expect.arrayContaining(['--hq-segment-track', '--hq-segment-thumb']));
  });
});

describe('segmented track separation', () => {
  // DEV-1: the spec's track is `control`, where a filled thumb sits only 1.02 to 1.15:1 from it and its edge cannot be
  // seen. The track is surface-sunken instead; the thumb must stand clear of it in every theme and palette.
  const themes = [
    ...COLOR_MODES.map((mode) => ({ name: mode, resolve: resolver(mode) })),
    ...PALETTE_IDS.map((id) => ({ name: `dark ${id}`, resolve: resolver('dark', id) })),
  ];

  it('uses the sunken surface for the track', () => {
    expect(tokens.component['segmented-track']).toBe('{surface-sunken}');
    expect(tokens.component['segment-track']).toBe('{surface-sunken}');
  });

  it.each(themes)('keeps the selected thumb at least 1.15:1 from the track in $name', ({ resolve }) => {
    const thumb = resolve(alias('segmented-thumb'));
    const track = resolve(alias('segmented-track'));
    expect(contrastRatio(composite(thumb, track), track)).toBeGreaterThanOrEqual(1.15);
  });
});
