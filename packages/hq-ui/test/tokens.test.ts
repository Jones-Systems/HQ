import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { HQ_ARTWORK_TOKENS, HQ_COLOR_ROLES, HQ_COMPACT_DENSITY_TOKENS, HQ_ELEVATION_TOKENS, HQ_MORE_CONTRAST_TOKENS, HQ_SHADOW_TOKENS, HQ_TOKEN_NAMES } from '../src/tokens';

/** Published package artifacts stay synchronized with the canonical visual-system source and generated report. */
const COPIES = [
  { local: '../src/tokens/hq-tokens.css', upstream: 'tokens/hq-tokens.css' },
  { local: '../src/tokens/hq-tokens.json', upstream: 'tokens/hq-tokens.json' },
  { local: '../src/tokens/t0-bridge.css', upstream: 'tokens/t0-bridge.css' },
  { local: './fixtures/t2-contrast-report.md', upstream: 'tokens/contrast-report.md' },
] as const;
const read = (path: string) => readFileSync(new URL(path, import.meta.url));
const tokensCss = read('../src/tokens/hq-tokens.css').toString('utf8');
const tokensJson = JSON.parse(read('../src/tokens/hq-tokens.json').toString('utf8')) as {
  color: Record<string, { light: string; dark: string }>;
  invariant: Record<string, { value: string }>;
  elevation: Record<string, { value: string }>;
  'density-compact': Record<string, string>;
  'component-more-contrast': Record<string, string>;
  component: Record<string, string>;
  shadow: Record<string, { light: string; dark: string }>;
};
describe('canonical token copies', () => {
  it.each(COPIES)('$local matches the current canonical $upstream', ({ local, upstream }) => {
    expect(read(local)).toEqual(read(`../../../docs/design/hq-visual-system/${upstream}`));
  });
});

describe('token names', () => {
  const declared = [...new Set([...tokensCss.matchAll(/(--hq-[a-z0-9-]+)\s*:/g)].map((m) => m[1]!))];

  it('exports exactly the custom properties the token CSS declares', () => {
    expect([...HQ_TOKEN_NAMES].sort()).toEqual([...declared].sort());
    expect(new Set(HQ_TOKEN_NAMES).size).toBe(HQ_TOKEN_NAMES.length);
  });

  it('has 69 colour roles, each a light-dark() pair equal to the JSON source', () => {
    expect(HQ_COLOR_ROLES).toHaveLength(69);
    expect(HQ_COLOR_ROLES.map((name) => name.slice('--hq-'.length))).toEqual(Object.keys(tokensJson.color));
    for (const role of HQ_COLOR_ROLES) {
      const { light, dark } = tokensJson.color[role.slice('--hq-'.length)]!;
      expect(tokensCss).toContain(`  ${role}: light-dark(${light}, ${dark});`);
    }
  });

  it('keeps the 4 artwork tokens theme-invariant', () => {
    expect(HQ_ARTWORK_TOKENS).toHaveLength(4);
    for (const token of HQ_ARTWORK_TOKENS) {
      const { value } = tokensJson.invariant[token.slice('--hq-'.length)]!;
      expect(tokensCss).toContain(`  ${token}: ${value};`);
      expect(value).not.toMatch(/light-dark/);
    }
  });

  it('switches shadows per scheme and scopes colour by [data-theme]', () => {
    for (const shadow of HQ_SHADOW_TOKENS) expect(tokensCss.split(`${shadow}:`)).toHaveLength(4);
    expect(tokensCss).toContain(':root { color-scheme: light dark; }');
    expect(tokensCss).toContain('[data-theme="light"] { color-scheme: light; }');
    expect(tokensCss).toContain('[data-theme="dark"] { color-scheme: dark; }');
  });

  it('declares elevation e0 to e4 twice, in :root and in [data-hq-token-scope], and aliases the older shadow names', () => {
    expect(HQ_ELEVATION_TOKENS).toEqual(['--hq-elev-0', '--hq-elev-1', '--hq-elev-2', '--hq-elev-3', '--hq-elev-4']);
    expect(HQ_ELEVATION_TOKENS.map((name) => name.slice('--hq-'.length))).toEqual(Object.keys(tokensJson.elevation));
    for (const elevation of HQ_ELEVATION_TOKENS) expect(tokensCss.split(`${elevation}:`), elevation).toHaveLength(3);
    const scope = /\[data-hq-token-scope\] \{([^}]*(?:\([^)]*\)[^}]*)*)\n\}/.exec(tokensCss)?.[1] ?? '';
    for (const elevation of HQ_ELEVATION_TOKENS) expect(scope, elevation).toContain(`${elevation}:`);
    expect(tokensJson.shadow.raised).toMatchObject({ light: 'var(--hq-elev-1)', dark: 'var(--hq-elev-1)' });
    expect(tokensJson.shadow.overlay).toMatchObject({ light: 'var(--hq-elev-2)', dark: 'var(--hq-elev-2)' });
    expect(tokensJson.shadow.drag).toMatchObject({ light: 'var(--hq-elev-4)', dark: 'var(--hq-elev-4)' });
  });

  it('rewrites only listed size and layout tokens under compact density, never below the hit target', () => {
    expect(HQ_COMPACT_DENSITY_TOKENS.map((name) => name.slice('--hq-'.length))).toEqual(Object.keys(tokensJson['density-compact']));
    const block = /\[data-hq-density="compact"\] \{([^}]*)\}/.exec(tokensCss)?.[1] ?? '';
    for (const [name, value] of Object.entries(tokensJson['density-compact'])) {
      expect(block, name).toContain(`--hq-${name}: ${value};`);
      expect(tokensCss.split(`--hq-${name}:`).length, name).toBeGreaterThan(2);
      if (name.startsWith('size-')) expect(parseFloat(value), name).toBeGreaterThanOrEqual(24);
    }
    expect(block).not.toMatch(/type|font|radius/);
  });

  it('restores stronger edges under more contrast in both the OS media query and the explicit attribute', () => {
    expect(HQ_MORE_CONTRAST_TOKENS.map((name) => name.slice('--hq-'.length))).toEqual(Object.keys(tokensJson['component-more-contrast']));
    const media = /@media \(prefers-contrast: more\) \{\s*:root, \[data-hq-token-scope\] \{([^}]*)\}/.exec(tokensCss)?.[1] ?? '';
    const attribute = /:root\[data-hq-contrast="more"\], :root\[data-hq-contrast="more"\] \[data-hq-token-scope\] \{([^}]*)\}/.exec(tokensCss)?.[1] ?? '';
    expect(media.length).toBeGreaterThan(0);
    expect(media.replace(/\s+/g, ' ').trim()).toBe(attribute.replace(/\s+/g, ' ').trim());
    for (const [name, ref] of Object.entries(tokensJson['component-more-contrast'])) {
      expect(attribute, name).toContain(`--hq-${name}: var(--hq-${ref.slice(1, -1)});`);
      expect(tokensJson.component[name], name).toBeDefined();
    }
  });

  it('keeps shadows in colour-safe light-dark() pairs: no raw dark-only literals leak into the elevation values', () => {
    for (const { value } of Object.values(tokensJson.elevation)) {
      expect(value).not.toMatch(/(^|[^-a-z])rgba?\((?!24 35 54)/);
    }
    expect(tokensJson.elevation['elev-0']!.value).toBe('none');
  });

  it('pins preserved wells through --hq-content-scheme with no filter, blend or opacity', () => {
    const well = /\[data-hq-content\] \{([^}]*)\}/.exec(tokensCss)?.[1] ?? '';
    expect(well).toContain('color-scheme: var(--hq-content-scheme, normal);');
    expect(well).toContain('background: var(--hq-artwork-matte);');
    expect(well).toContain('filter: none;');
    expect(well).toContain('mix-blend-mode: normal;');
    expect(well).toContain('opacity: 1;');
  });
});
