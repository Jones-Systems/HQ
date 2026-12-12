/**
 * Dark chrome palettes. Every preset shares one control geometry and selection treatment (the Warm Graphite
 * styling in `components/hq-ui.css`); presets differ only in colour. A palette is a map of editable roles to
 * opaque `#RRGGBB` values. `paletteTokens` maps those roles, plus deterministic derived tints, onto the
 * `--hq-*` colour roles so they can be applied through CSSOM. Artwork invariants are never touched.
 */
import { composite, contrastRatio, parseColor, type Rgba } from './contrast';
import { HQ_HUES, type HqColorRole, type HqHue } from './tokens';

export const PALETTE_IDS = ['slate', 'graphite', 'harbor', 'sage'] as const;
export type PaletteId = (typeof PALETTE_IDS)[number];
export const DEFAULT_PALETTE_ID: PaletteId = 'graphite';

export const PALETTE_ROLES = [
  'canvas', 'nav', 'surface', 'raised',
  'accent', 'onAccent', 'control', 'controlBorder',
  'selected', 'selectedText',
  'text', 'muted', 'accentText',
  'sunken', 'border', 'controlHover', 'controlPressed', 'controlBorderHover', 'disabledFill', 'disabled', 'subtle',
  'accentHover', 'accentPressed', 'focus', 'success', 'warning', 'danger', 'dangerFill', 'info',
] as const;
export type PaletteRole = (typeof PALETTE_ROLES)[number];
export type PaletteColors = Readonly<Record<PaletteRole, string>>;

export interface PaletteRoleInfo {
  readonly label: string;
  readonly group: 'Backgrounds' | 'Buttons and accent' | 'Selection' | 'Text' | 'More colors';
}

/** Labels for the editor. The first four groups are always shown; `More colors` is expandable. */
export const PALETTE_ROLE_INFO: Readonly<Record<PaletteRole, PaletteRoleInfo>> = {
  canvas: { label: 'Window background', group: 'Backgrounds' },
  nav: { label: 'Navigation', group: 'Backgrounds' },
  surface: { label: 'Working surface', group: 'Backgrounds' },
  raised: { label: 'Panels and cards', group: 'Backgrounds' },
  accent: { label: 'Primary button', group: 'Buttons and accent' },
  onAccent: { label: 'Primary button text', group: 'Buttons and accent' },
  control: { label: 'Secondary button', group: 'Buttons and accent' },
  controlBorder: { label: 'Control border', group: 'Buttons and accent' },
  selected: { label: 'Selected fill', group: 'Selection' },
  selectedText: { label: 'Selected text', group: 'Selection' },
  text: { label: 'Text', group: 'Text' },
  muted: { label: 'Secondary text', group: 'Text' },
  accentText: { label: 'Accent text and links', group: 'Text' },
  sunken: { label: 'Inputs and wells', group: 'More colors' },
  border: { label: 'Dividers and outlines', group: 'More colors' },
  controlHover: { label: 'Secondary button hover', group: 'More colors' },
  controlPressed: { label: 'Secondary button pressed', group: 'More colors' },
  controlBorderHover: { label: 'Control border hover', group: 'More colors' },
  disabledFill: { label: 'Disabled fill', group: 'More colors' },
  disabled: { label: 'Disabled text', group: 'More colors' },
  subtle: { label: 'Placeholders and metadata', group: 'More colors' },
  accentHover: { label: 'Primary button hover', group: 'More colors' },
  accentPressed: { label: 'Primary button pressed', group: 'More colors' },
  focus: { label: 'Focus ring', group: 'More colors' },
  success: { label: 'Success', group: 'More colors' },
  warning: { label: 'Warning', group: 'More colors' },
  danger: { label: 'Danger text', group: 'More colors' },
  dangerFill: { label: 'Destructive button', group: 'More colors' },
  info: { label: 'Information', group: 'More colors' },
};

export interface PalettePreset {
  readonly id: PaletteId;
  readonly name: string;
  readonly description: string;
  readonly colors: PaletteColors;
}

/** First-party preset values from the owner-selected theme study; contrast is checked by `test/palettes.test.ts`. */
export const PALETTE_PRESETS: Readonly<Record<PaletteId, PalettePreset>> = {
  slate: {
    id: 'slate', name: 'Slate', description: 'Neutral grey-blue with a cornflower action',
    colors: {
      canvas: '#2C3038', nav: '#30353E', surface: '#363C46', raised: '#414854',
      accent: '#86B6FF', onAccent: '#0D1D36', control: '#454D5A', controlBorder: '#8D97A6',
      selected: '#3D4C64', selectedText: '#FFFFFF',
      text: '#F3F5F8', muted: '#C9D0DA', accentText: '#A6C9FF',
      sunken: '#282C33', border: '#4E5664', controlHover: '#505968', controlPressed: '#5A6474', controlBorderHover: '#A3ACBA',
      disabledFill: '#3A404A', disabled: '#7F8794', subtle: '#B3BBC7',
      accentHover: '#A3C7FF', accentPressed: '#6FA3F2', focus: '#A6C9FF',
      success: '#7CD9A8', warning: '#F2C063', danger: '#FF9E92', dangerFill: '#C43C2C', info: '#8DBBFF',
    },
  },
  graphite: {
    id: 'graphite', name: 'Warm Graphite', description: 'Warm brown-grey with an apricot action',
    colors: {
      canvas: '#33302D', nav: '#383431', surface: '#3E3A36', raised: '#4A4540',
      accent: '#F2A27C', onAccent: '#2E1408', control: '#4E4843', controlBorder: '#9C9389',
      selected: '#614A3D', selectedText: '#FFF6EC',
      text: '#F7F2EC', muted: '#D6CCC1', accentText: '#F5B494',
      sunken: '#2E2B28', border: '#59524B', controlHover: '#5A534D', controlPressed: '#665E57', controlBorderHover: '#B3AA9F',
      disabledFill: '#433F3B', disabled: '#8A8075', subtle: '#C3B8AC',
      accentHover: '#F6B697', accentPressed: '#E48D65', focus: '#F5B494',
      success: '#9AD6A0', warning: '#EBCB6B', danger: '#FF9A8E', dangerFill: '#C43C2C', info: '#8DBBFF',
    },
  },
  harbor: {
    id: 'harbor', name: 'Harbor', description: 'Cool blue-grey with a teal action',
    colors: {
      canvas: '#273241', nav: '#2B3747', surface: '#313E4F', raised: '#3A495C',
      accent: '#5ED3C6', onAccent: '#062B27', control: '#3E4E63', controlBorder: '#8396AE',
      selected: '#2F5458', selectedText: '#F2FFFD',
      text: '#EEF4FB', muted: '#C4D2E2', accentText: '#73DDD1',
      sunken: '#232D3A', border: '#495A70', controlHover: '#485A71', controlPressed: '#53667F', controlBorderHover: '#9AACC2',
      disabledFill: '#344253', disabled: '#75859D', subtle: '#ABBBCE',
      accentHover: '#7FE0D5', accentPressed: '#47BFB2', focus: '#73DDD1',
      success: '#8FE0B0', warning: '#F0C46A', danger: '#FF9E92', dangerFill: '#C43C2C', info: '#8DBBFF',
    },
  },
  sage: {
    id: 'sage', name: 'Sage', description: 'Lighter olive-grey with a pale lime action',
    colors: {
      canvas: '#363C35', nav: '#3B4139', surface: '#41483F', raised: '#4B5348',
      accent: '#BFDB86', onAccent: '#1F2A0B', control: '#4F584C', controlBorder: '#9AA593',
      selected: '#515E3B', selectedText: '#FAFFF0',
      text: '#F3F6EE', muted: '#D1D9C8', accentText: '#C8E295',
      sunken: '#30352F', border: '#5A6356', controlHover: '#5A6456', controlPressed: '#667162', controlBorderHover: '#B0BAA8',
      disabledFill: '#454C43', disabled: '#858F7D', subtle: '#BEC8B3',
      accentHover: '#D0E8A0', accentPressed: '#AACB6D', focus: '#C8E295',
      success: '#A8DDB0', warning: '#F2C46B', danger: '#FFB1A8', dangerFill: '#C43C2C', info: '#A0C7FF',
    },
  },
};

const HEX6 = /^#[0-9A-F]{6}$/;
const HEX_INPUT = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i;

/** True only for a canonical stored value: `#RRGGBB`, upper case. */
export function isPaletteHex(value: unknown): value is string {
  return typeof value === 'string' && HEX6.test(value);
}

/** Accepts `#RGB`, `#RRGGBB`, with or without `#`, any case. Returns canonical `#RRGGBB` or null. */
export function normalizeHex(value: string): string | null {
  const match = HEX_INPUT.exec(value.trim());
  if (!match) return null;
  const digits = match[1]!.length === 3 ? [...match[1]!].map((c) => c + c).join('') : match[1]!;
  return `#${digits.toUpperCase()}`;
}

export function isPaletteId(value: unknown): value is PaletteId {
  return typeof value === 'string' && (PALETTE_IDS as readonly string[]).includes(value);
}

export function isPaletteRole(value: unknown): value is PaletteRole {
  return typeof value === 'string' && (PALETTE_ROLES as readonly string[]).includes(value);
}

export type PaletteOverrides = Readonly<Partial<Record<PaletteRole, string>>>;

/** Preset colours with validated overrides applied; invalid override values are ignored. */
export function resolvePalette(id: PaletteId, overrides: PaletteOverrides = {}): PaletteColors {
  const colors: Record<PaletteRole, string> = { ...PALETTE_PRESETS[id].colors };
  for (const role of PALETTE_ROLES) {
    const value = overrides[role];
    if (isPaletteHex(value)) colors[role] = value;
  }
  return colors;
}

function alpha(hex: string, a: number): string {
  const [r, g, b] = parseColor(hex);
  return `rgba(${r}, ${g}, ${b}, ${a})`;
}

/** sRGB interpolation from `from` toward `to` by `amount` (0–1), rounded to canonical `#RRGGBB`. */
function mix(from: string, to: string, amount: number): string {
  const a = parseColor(from);
  const b = parseColor(to);
  const channel = (i: 0 | 1 | 2) => Math.round(a[i] + (b[i] - a[i]) * amount).toString(16).padStart(2, '0');
  return `#${channel(0)}${channel(1)}${channel(2)}`.toUpperCase();
}

// ---- Category hues -------------------------------------------------------------------------------------------------
// A palette cannot hand-pick ten hues, so each is derived from its base-dark colour in OKLCH: chroma is raised to at
// least 0.12 (grey keeps its own), lightness is raised in steps of 0.005 until the hue holds 3:1 against the card, the
// working surface and its own 18% tint over the card. If the lighter range fails, the search tries darker values.
// Chroma is clamped into sRGB at every step.

/** Base dark values: the `dark` entries of the `hue-*` roles in the token JSON. */
const HUE_BASE_DARK: Readonly<Record<HqHue, string>> = {
  coral: '#C96340', amber: '#B8732D', lime: '#648E39', green: '#39945E', teal: '#089387',
  cyan: '#088EB2', blue: '#4B80EB', violet: '#8F69F1', pink: '#D54E87', grey: '#7B8491',
};
const HUE_MIN_CHROMA = 0.12;
const HUE_TINT = 0.18;
const HUE_LIGHTNESS_STEP = 0.005;
const HUE_GRAPHIC_CONTRAST = 3;

const srgbToLinear = (channel: number) => { const c = channel / 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; };
const linearToSrgb = (c: number) => (c <= 0.0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - 0.055);

function rgbToOklch(rgb: readonly number[]): [number, number, number] {
  const [r, g, b] = [srgbToLinear(rgb[0]!), srgbToLinear(rgb[1]!), srgbToLinear(rgb[2]!)];
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  const L = 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s;
  const a = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s;
  const bb = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s;
  return [L, Math.hypot(a, bb), Math.atan2(bb, a)];
}

function oklchToLinear(L: number, C: number, h: number): [number, number, number] {
  const a = C * Math.cos(h);
  const b = C * Math.sin(h);
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
  return [
    4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.7076147010 * s,
  ];
}

/** An OKLCH colour as 8-bit sRGB, with chroma reduced (bisection) until it is inside the gamut. */
function oklchToRgb(L: number, C: number, h: number): [number, number, number] {
  const inside = (v: readonly number[]) => v.every((x) => x >= -1e-6 && x <= 1 + 1e-6);
  let chroma = C;
  if (!inside(oklchToLinear(L, chroma, h))) {
    let lo = 0;
    let hi = chroma;
    for (let i = 0; i < 40; i += 1) {
      const mid = (lo + hi) / 2;
      if (inside(oklchToLinear(L, mid, h))) lo = mid; else hi = mid;
    }
    chroma = lo;
  }
  const channel = (x: number) => Math.round(Math.min(1, Math.max(0, linearToSrgb(Math.min(1, Math.max(0, x))))) * 255);
  const [r, g, b] = oklchToLinear(L, chroma, h);
  return [channel(r), channel(g), channel(b)];
}

const toHex = (rgb: readonly number[]) => `#${rgb.map((c) => c.toString(16).padStart(2, '0')).join('')}`.toUpperCase();

/** Derive the category hue against the card, working surface and its own tint. */
export function deriveHue(hue: HqHue, raised: string, surface: string): string {
  const [card, ground] = [parseColor(raised), parseColor(surface)];
  const [lightness, chroma0, angle] = rgbToOklch(parseColor(HUE_BASE_DARK[hue]));
  const chroma = hue === 'grey' ? chroma0 : Math.max(chroma0, HUE_MIN_CHROMA);
  let best = { rgb: oklchToRgb(lightness, chroma, angle), contrast: 0 };
  const measure = (L: number): string | null => {
    const rgb = oklchToRgb(L, chroma, angle);
    const colour: Rgba = [rgb[0], rgb[1], rgb[2], 1];
    const tint = composite([rgb[0], rgb[1], rgb[2], HUE_TINT], card);
    const weakest = Math.min(contrastRatio(colour, card), contrastRatio(colour, ground), contrastRatio(colour, tint));
    if (weakest > best.contrast) best = { rgb, contrast: weakest };
    return weakest + 1e-9 >= HUE_GRAPHIC_CONTRAST ? toHex(rgb) : null;
  };
  for (let L = lightness; ; L += HUE_LIGHTNESS_STEP) {
    const passing = measure(Math.min(L, 1));
    if (passing !== null) return passing;
    if (L >= 1) break;
  }
  for (let L = lightness - HUE_LIGHTNESS_STEP; ; L -= HUE_LIGHTNESS_STEP) {
    const passing = measure(Math.max(L, 0));
    if (passing !== null) return passing;
    if (L <= 0) return toHex(best.rgb);
  }
}

/** Share of white mixed into a status or accent colour to make the text that sits on its own tint (`*-on-soft`). */
const ON_SOFT_WHITE = 0.42;

/**
 * Every `--hq-*` colour role a palette sets in dark mode. Values are canonical hex or `rgba()` built here from
 * canonical hex, never user text. Derived roles: hover/pressed overlays and skeletons from text, soft tints, status
 * edges and text selection from their base colour, the text that sits on a soft tint (`*-on-soft`, the base colour
 * mixed 42% toward white), the secondary-button key roles from the control colours, a tooltip that lifts the card
 * colour 10% toward the text, the shadow ink (the canvas pulled 74% toward black) with its rim and float ring, the
 * scrim (shadow ink at 62%) and the fixed danger label. Menus and popovers keep the card fill (`surface-overlay`
 * equals `raised`): lifting it fails 4.5:1 in every preset, so a float separates by ring, rim and shadow.
 */
export function paletteTokens(colors: PaletteColors): Readonly<Partial<Record<HqColorRole, string>>> {
  const shadowInk = mix(colors.canvas, '#000000', 0.74);
  const hues = Object.fromEntries(HQ_HUES.flatMap((hue) => {
    const colour = deriveHue(hue, colors.raised, colors.surface);
    return [[`--hq-hue-${hue}`, colour], [`--hq-hue-${hue}-soft`, alpha(colour, HUE_TINT)]];
  })) as Partial<Record<HqColorRole, string>>;
  return {
    ...hues,
    '--hq-canvas': colors.canvas, '--hq-nav': colors.nav, '--hq-surface': colors.surface,
    '--hq-surface-raised': colors.raised, '--hq-surface-overlay': colors.raised, '--hq-surface-sunken': colors.sunken,
    '--hq-surface-hover': alpha(colors.text, 0.07), '--hq-surface-pressed': alpha(colors.text, 0.12),
    '--hq-surface-selected': colors.selected, '--hq-selected-hover': mix(colors.selected, colors.text, 0.07),
    '--hq-field': colors.sunken,
    '--hq-border': colors.border, '--hq-border-subtle': mix(colors.border, colors.raised, 0.45),
    '--hq-border-strong': mix(colors.border, colors.text, 0.14), '--hq-border-control': colors.controlBorder,
    '--hq-border-control-hover': colors.controlBorderHover,
    '--hq-control': colors.control, '--hq-control-hover': colors.controlHover, '--hq-control-pressed': colors.controlPressed,
    '--hq-control-disabled': colors.disabledFill,
    '--hq-key': colors.control, '--hq-key-hover': colors.controlHover, '--hq-key-pressed': colors.controlPressed,
    '--hq-key-edge': alpha(colors.controlBorder, 0.65), '--hq-key-edge-hover': colors.controlBorder,
    '--hq-text': colors.text, '--hq-text-muted': colors.muted, '--hq-text-subtle': colors.subtle,
    '--hq-text-disabled': colors.disabled, '--hq-text-selected': colors.selectedText,
    '--hq-accent': colors.accent, '--hq-accent-hover': colors.accentHover, '--hq-accent-pressed': colors.accentPressed,
    '--hq-accent-edge': alpha(colors.accent, 0), '--hq-on-accent': colors.onAccent, '--hq-accent-text': colors.accentText,
    '--hq-accent-strong': colors.accent, '--hq-accent-soft': alpha(colors.accent, 0.14),
    '--hq-accent-soft-hover': alpha(colors.accent, 0.18),
    '--hq-accent-on-soft': mix(colors.accentText, '#FFFFFF', ON_SOFT_WHITE), '--hq-focus': colors.focus,
    '--hq-selection': alpha(colors.accent, 0.3),
    '--hq-success': colors.success, '--hq-success-soft': alpha(colors.success, 0.14),
    '--hq-success-on-soft': mix(colors.success, '#FFFFFF', ON_SOFT_WHITE), '--hq-success-edge': alpha(colors.success, 0.34),
    '--hq-warning': colors.warning, '--hq-warning-soft': alpha(colors.warning, 0.14),
    '--hq-warning-on-soft': mix(colors.warning, '#FFFFFF', ON_SOFT_WHITE), '--hq-warning-edge': alpha(colors.warning, 0.38),
    '--hq-danger': colors.danger, '--hq-danger-soft': alpha(colors.danger, 0.14),
    '--hq-danger-on-soft': mix(colors.danger, '#FFFFFF', ON_SOFT_WHITE), '--hq-danger-edge': alpha(colors.danger, 0.36),
    '--hq-danger-fill': colors.dangerFill, '--hq-on-danger': '#FFFFFF',
    '--hq-info': colors.info, '--hq-info-soft': alpha(colors.info, 0.14),
    '--hq-info-on-soft': mix(colors.info, '#FFFFFF', ON_SOFT_WHITE), '--hq-info-edge': alpha(colors.info, 0.34),
    '--hq-skeleton': alpha(colors.text, 0.07), '--hq-skeleton-sheen': alpha(colors.text, 0.12),
    '--hq-scrim': alpha(shadowInk, 0.62),
    '--hq-tooltip-bg': mix(colors.raised, colors.text, 0.1), '--hq-tooltip-fg': colors.text,
    '--hq-tooltip-muted': mix(colors.muted, colors.text, 0.5),
    '--hq-shadow-ink': shadowInk, '--hq-rim': alpha(colors.text, 0.07), '--hq-ring-float': alpha(colors.text, 0.18),
  };
}

export interface PaletteContrastPair {
  readonly fg: PaletteRole | 'white';
  readonly on: readonly PaletteRole[];
  readonly min: 4.5 | 3;
}

/** Pairs measured for each palette. Disabled colours and decorative dividers are intentionally exempt. */
export const PALETTE_CONTRAST_PAIRS: readonly PaletteContrastPair[] = [
  { fg: 'text', on: ['canvas', 'nav', 'surface', 'raised', 'sunken', 'control', 'controlHover', 'controlPressed'], min: 4.5 },
  { fg: 'muted', on: ['canvas', 'nav', 'surface', 'raised', 'sunken', 'control', 'selected'], min: 4.5 },
  { fg: 'subtle', on: ['surface', 'raised', 'sunken'], min: 4.5 },
  { fg: 'accentText', on: ['nav', 'surface', 'raised'], min: 4.5 },
  { fg: 'onAccent', on: ['accent', 'accentHover', 'accentPressed'], min: 4.5 },
  { fg: 'selectedText', on: ['selected'], min: 4.5 },
  { fg: 'success', on: ['surface', 'raised'], min: 4.5 },
  { fg: 'warning', on: ['surface', 'raised'], min: 4.5 },
  { fg: 'danger', on: ['surface', 'raised'], min: 4.5 },
  { fg: 'info', on: ['surface', 'raised'], min: 4.5 },
  { fg: 'white', on: ['dangerFill'], min: 4.5 },
  { fg: 'focus', on: ['canvas', 'nav', 'surface', 'raised'], min: 3 },
  { fg: 'controlBorder', on: ['nav', 'surface', 'raised'], min: 3 },
  { fg: 'controlBorderHover', on: ['surface', 'raised'], min: 3 },
];

export interface PaletteContrastResult {
  readonly fg: PaletteRole | 'white';
  readonly on: PaletteRole;
  readonly ratio: number;
  readonly min: number;
  readonly pass: boolean;
}

export function paletteContrast(colors: PaletteColors): PaletteContrastResult[] {
  const color = (role: PaletteRole | 'white') => parseColor(role === 'white' ? '#FFFFFF' : colors[role]);
  return PALETTE_CONTRAST_PAIRS.flatMap(({ fg, on, min }) => on.map((bg) => {
    const ratio = contrastRatio(color(fg), color(bg));
    return { fg, on: bg, ratio, min, pass: ratio + 1e-9 >= min };
  }));
}

/** The weakest measured pair involving `role`, or null when the role is exempt from contrast targets. */
export function weakestContrast(colors: PaletteColors, role: PaletteRole): PaletteContrastResult | null {
  const rows = paletteContrast(colors).filter((row) => row.fg === role || row.on === role);
  if (rows.length === 0) return null;
  return rows.reduce((worst, row) => (row.ratio / row.min < worst.ratio / worst.min ? row : worst));
}

/**
 * Pairs between roles that `paletteTokens` derives, named without the `--hq-` prefix. `role@base` composites a
 * translucent role over an opaque base, as in the token JSON's `contrast` list. They are measured on
 * `paletteTokens()` output, so a derived role cannot drift out of contrast without a test noticing.
 */
export interface PaletteDerivedContrastPair {
  readonly fg: string;
  readonly on: readonly string[];
  readonly min: 4.5 | 3;
}

export const PALETTE_DERIVED_CONTRAST_PAIRS: readonly PaletteDerivedContrastPair[] = [
  { fg: 'text', on: HQ_HUES.map((hue) => `hue-${hue}-soft@surface-raised`), min: 4.5 },
  ...HQ_HUES.map((hue): PaletteDerivedContrastPair => ({
    fg: `hue-${hue}`, on: ['surface-raised', 'surface', `hue-${hue}-soft@surface-raised`], min: 3,
  })),
  { fg: 'success-on-soft', on: ['success-soft@surface-raised'], min: 4.5 },
  { fg: 'warning-on-soft', on: ['warning-soft@surface-raised'], min: 4.5 },
  { fg: 'danger-on-soft', on: ['danger-soft@surface-raised'], min: 4.5 },
  { fg: 'info-on-soft', on: ['info-soft@surface-raised'], min: 4.5 },
  { fg: 'accent-on-soft', on: ['accent-soft@surface-raised', 'accent-soft-hover@surface-raised'], min: 4.5 },
  { fg: 'tooltip-fg', on: ['tooltip-bg'], min: 4.5 },
  { fg: 'tooltip-muted', on: ['tooltip-bg'], min: 4.5 },
  { fg: 'text-selected', on: ['selected-hover'], min: 4.5 },
  { fg: 'text-subtle', on: ['field'], min: 4.5 },
  { fg: 'border-control', on: ['field'], min: 3 },
];

export interface PaletteDerivedContrastResult {
  readonly fg: string;
  readonly on: string;
  readonly ratio: number;
  readonly min: number;
  readonly pass: boolean;
}

/** Contrast of every derived pair for one palette, measured on the colours `paletteTokens` emits. */
export function paletteDerivedContrast(colors: PaletteColors): PaletteDerivedContrastResult[] {
  const tokens = paletteTokens(colors) as Readonly<Record<string, string>>;
  const resolve = (expr: string): Rgba => {
    const [top, base] = expr.split('@') as [string, string | undefined];
    const value = tokens[`--hq-${top}`];
    if (value === undefined) throw new Error(`unknown palette colour role ${top}`);
    const colour = parseColor(value);
    return base === undefined ? colour : composite(colour, resolve(base));
  };
  return PALETTE_DERIVED_CONTRAST_PAIRS.flatMap(({ fg, on, min }) => on.map((bg) => {
    const background = resolve(bg);
    const ratio = contrastRatio(composite(resolve(fg), background), background);
    return { fg, on: bg, ratio, min, pass: ratio + 1e-9 >= min };
  }));
}
