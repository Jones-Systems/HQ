import { describe, expect, it } from 'vitest';
import { composite, contrastRatio, parseColor } from '../src/contrast';
import {
  DEFAULT_PALETTE_ID, PALETTE_IDS, PALETTE_PRESETS, PALETTE_ROLES, PALETTE_ROLE_INFO, isPaletteHex, normalizeHex,
  PALETTE_DERIVED_CONTRAST_PAIRS, deriveHue, paletteContrast, paletteDerivedContrast, paletteTokens, resolvePalette, weakestContrast,
} from '../src/palettes';
import { HQ_ARTWORK_TOKENS, HQ_COLOR_ROLES, HQ_HUES } from '../src/tokens';

describe('palette presets', () => {
  it('offers the four owner-selected palettes with Warm Graphite as the initial dark palette', () => {
    expect(PALETTE_IDS).toEqual(['slate', 'graphite', 'harbor', 'sage']);
    expect(PALETTE_IDS.map((id) => PALETTE_PRESETS[id].name)).toEqual(['Slate', 'Warm Graphite', 'Harbor', 'Sage']);
    expect(DEFAULT_PALETTE_ID).toBe('graphite');
  });

  it('varies colour only: every preset has the same keys and a canonical hex for every role', () => {
    for (const id of PALETTE_IDS) {
      const preset = PALETTE_PRESETS[id];
      expect(Object.keys(preset).sort()).toEqual(['colors', 'description', 'id', 'name']);
      expect(Object.keys(preset.colors).sort()).toEqual([...PALETTE_ROLES].sort());
      for (const role of PALETTE_ROLES) expect(isPaletteHex(preset.colors[role]), `${id}.${role}`).toBe(true);
    }
  });

  it('meets every declared text (4.5:1) and control/focus (3:1) pair in every preset', () => {
    for (const id of PALETTE_IDS) {
      const failures = paletteContrast(PALETTE_PRESETS[id].colors).filter((row) => !row.pass);
      expect(failures, id).toEqual([]);
    }
  });

  it('labels every editable role and keeps the always-open editor to the primary roles', () => {
    for (const role of PALETTE_ROLES) expect(PALETTE_ROLE_INFO[role].label.length).toBeGreaterThan(2);
    const primary = PALETTE_ROLES.filter((role) => PALETTE_ROLE_INFO[role].group !== 'More colors');
    expect(primary).toEqual(['canvas', 'nav', 'surface', 'raised', 'accent', 'onAccent', 'control', 'controlBorder',
      'selected', 'selectedText', 'text', 'muted', 'accentText']);
  });
});

describe('derived palette roles', () => {
  it('holds status and accent text to 4.5:1 on its own tint in every preset', () => {
    for (const id of PALETTE_IDS) {
      const rows = paletteDerivedContrast(PALETTE_PRESETS[id].colors);
      expect(rows.length, id).toBe(PALETTE_DERIVED_CONTRAST_PAIRS.reduce((total, pair) => total + pair.on.length, 0));
      expect(rows.filter((row) => !row.pass), id).toEqual([]);
    }
  });

  it('mixes each on-soft role 42% toward white from the colour it labels', () => {
    const tokens = paletteTokens(PALETTE_PRESETS.graphite.colors);
    expect(tokens['--hq-success-on-soft']).toBe('#C4E7C8');
    expect(tokens['--hq-accent-on-soft']).toBe('#F9D4C1');
    for (const role of ['success', 'warning', 'danger', 'info'] as const) {
      expect(tokens[`--hq-${role}-on-soft` as const]).toMatch(/^#[0-9A-F]{6}$/);
    }
  });

  it('derives the structural roles from the palette: key, tooltip, shadow ink, rim, float ring and scrim', () => {
    const colors = PALETTE_PRESETS.graphite.colors;
    const tokens = paletteTokens(colors);
    expect(tokens['--hq-shadow-ink']).toBe('#0D0C0C');
    expect(tokens['--hq-scrim']).toBe('rgba(13, 12, 12, 0.62)');
    expect(tokens['--hq-border-strong']).toBe('#6F6862');
    expect(tokens['--hq-ring-float']).toBe('rgba(247, 242, 236, 0.18)');
    expect(tokens['--hq-rim']).toBe('rgba(247, 242, 236, 0.07)');
    expect(tokens['--hq-key']).toBe(colors.control);
    expect(tokens['--hq-key-edge']).toBe('rgba(156, 147, 137, 0.65)');
    expect(tokens['--hq-key-edge-hover']).toBe(colors.controlBorder);
    expect(tokens['--hq-field']).toBe(colors.sunken);
    expect(tokens['--hq-tooltip-fg']).toBe(colors.text);
    // Menus and popovers keep the card fill in every palette: lifting it fails 4.5:1 (owner decision D7).
    for (const id of PALETTE_IDS) {
      const preset = paletteTokens(PALETTE_PRESETS[id].colors);
      expect(preset['--hq-surface-overlay'], id).toBe(preset['--hq-surface-raised']);
    }
  });

  it('measures the derived pairs on the colours paletteTokens emits, so a failing pair is reported', () => {
    const colors = resolvePalette('graphite', { success: '#1A2B1F' });
    const failing = paletteDerivedContrast(colors).filter((row) => !row.pass);
    expect(failing.map((row) => row.fg)).toEqual(['success-on-soft']);
    expect(paletteTokens(colors)['--hq-success-on-soft']).toBe('#7A847D');
  });
});

describe('category hues', () => {
  const channels = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));

  // The spec's Warm Graphite example. The derivation reproduces it to within two levels per channel; the remaining
  // difference is gamut mapping (the example clamps slightly differently).
  const EXAMPLE = {
    coral: '#F48A66', amber: '#E09855', lime: '#87B45F', green: '#61BA81', teal: '#1DB8A9',
    cyan: '#34B1D9', blue: '#7AA7FF', violet: '#B09AFE', pink: '#FE79AD', grey: '#9FA9B6',
  } as const;

  it('derives the ten hues for Warm Graphite to within two levels of the specified example', () => {
    const { raised, surface } = PALETTE_PRESETS.graphite.colors;
    for (const hue of HQ_HUES) {
      const derived = channels(deriveHue(hue, raised, surface));
      const expected = channels(EXAMPLE[hue]);
      derived.forEach((value, index) => expect(Math.abs(value - expected[index]!), `${hue} channel ${index}`).toBeLessThanOrEqual(2));
    }
  });

  it('emits a hue and a soft tint for every name, in every preset, as canonical hex and an 18% rgba', () => {
    for (const id of PALETTE_IDS) {
      const tokens = paletteTokens(PALETTE_PRESETS[id].colors) as Record<string, string>;
      for (const hue of HQ_HUES) {
        expect(tokens[`--hq-hue-${hue}`], `${id} ${hue}`).toMatch(/^#[0-9A-F]{6}$/);
        expect(tokens[`--hq-hue-${hue}-soft`], `${id} ${hue}-soft`).toMatch(/^rgba\(\d{1,3}, \d{1,3}, \d{1,3}, 0\.18\)$/);
      }
    }
  });

  it('derives distinct hues that meet contrast on medium grey surfaces and their own tints', () => {
    const palette = resolvePalette('graphite', { raised: '#999999', surface: '#999999' });
    const tokens = paletteTokens(palette) as Record<string, string>;
    const colours = HQ_HUES.map((hue) => tokens[`--hq-hue-${hue}`]!);
    expect(new Set(colours).size).toBe(HQ_HUES.length);
    for (const hue of HQ_HUES) {
      const colour = parseColor(tokens[`--hq-hue-${hue}`]!);
      const raised = parseColor(palette.raised);
      const tint = composite(parseColor(tokens[`--hq-hue-${hue}-soft`]!), raised);
      expect(contrastRatio(colour, raised), hue).toBeGreaterThanOrEqual(3);
      expect(contrastRatio(colour, parseColor(palette.surface)), hue).toBeGreaterThanOrEqual(3);
      expect(contrastRatio(colour, tint), hue).toBeGreaterThanOrEqual(3);
    }
  });

  it('keeps the ten hues apart: no two share a colour in any preset', () => {
    for (const id of PALETTE_IDS) {
      const tokens = paletteTokens(PALETTE_PRESETS[id].colors) as Record<string, string>;
      expect(new Set(HQ_HUES.map((hue) => tokens[`--hq-hue-${hue}`])).size, id).toBe(HQ_HUES.length);
    }
  });
});

describe('palette tokens', () => {
  it('sets exactly the shared colour roles and never the artwork, radius or size tokens', () => {
    for (const id of PALETTE_IDS) {
      const tokens = paletteTokens(PALETTE_PRESETS[id].colors);
      expect(Object.keys(tokens).sort()).toEqual([...HQ_COLOR_ROLES].sort());
      for (const artwork of HQ_ARTWORK_TOKENS) expect(tokens).not.toHaveProperty(artwork);
      for (const value of Object.values(tokens)) expect(value).toMatch(/^(#[0-9A-F]{6}|rgba\(\d{1,3}, \d{1,3}, \d{1,3}, (0|0\.\d+)\))$/);
    }
  });

  it('maps the Warm Graphite study tokens onto the actual chrome roles', () => {
    const tokens = paletteTokens(PALETTE_PRESETS.graphite.colors);
    expect(tokens['--hq-canvas']).toBe('#33302D');
    expect(tokens['--hq-surface-selected']).toBe('#614A3D');
    expect(tokens['--hq-text-selected']).toBe('#FFF6EC');
    expect(tokens['--hq-control']).toBe('#4E4843');
    expect(tokens['--hq-accent']).toBe('#F2A27C');
    expect(tokens['--hq-accent-soft']).toBe('rgba(242, 162, 124, 0.14)');
  });
});

describe('colour input', () => {
  it('normalizes 3- and 6-digit hex with or without # and rejects everything else', () => {
    expect(normalizeHex('#f2a27c')).toBe('#F2A27C');
    expect(normalizeHex(' f2a27c ')).toBe('#F2A27C');
    expect(normalizeHex('#abc')).toBe('#AABBCC');
    for (const bad of ['', '#', '#F2A27', '#F2A27C0', 'red', 'url(x)', '#GGGGGG', 'var(--hq-text)', '#F2A27C;color:red']) {
      expect(normalizeHex(bad), bad).toBeNull();
    }
    expect(isPaletteHex('#f2a27c')).toBe(false);
  });

  it('applies valid overrides and ignores invalid values', () => {
    const colors = resolvePalette('sage', { accent: '#112233', text: 'red', muted: '#abc' });
    expect(colors.accent).toBe('#112233');
    expect(colors.text).toBe(PALETTE_PRESETS.sage.colors.text);
    expect(colors.muted).toBe(PALETTE_PRESETS.sage.colors.muted);
  });

  it('keeps a valid low-contrast custom colour and reports its weakest pair', () => {
    const colors = resolvePalette('graphite', { text: '#4A4540' });
    expect(colors.text).toBe('#4A4540');
    const weakest = weakestContrast(colors, 'text');
    expect(weakest).toMatchObject({ fg: 'text', min: 4.5, pass: false });
    expect(weakest!.ratio).toBeLessThan(1.5);
    expect(weakestContrast(colors, 'disabled')).toBeNull();
  });
});
