import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { COLOR_MODES, contrastRatio, parseColor, type ColorMode } from '../../../../packages/hq-ui/src/contrast';

const css = readFileSync(new URL('./shell.css', import.meta.url), 'utf8');
const tokens = JSON.parse(readFileSync(new URL('../../../../packages/hq-ui/src/tokens/hq-tokens.json', import.meta.url), 'utf8')) as { color: Record<string, Record<ColorMode, string>> };
const rule = (selector: string): string => {
  const start = css.indexOf(`${selector} {`);
  expect(start, `${selector} is styled`).toBeGreaterThanOrEqual(0);
  return css.slice(start, css.indexOf('}', start));
};

describe('splitter focus', () => {
  it('is one calm bar: no outline around the hit area, a bar at least as wide as the hover bar', () => {
    expect(rule('.shell > .hq-splitter:focus-visible')).toMatch(/outline:\s*none/u);
    const bar = rule('.shell > .hq-splitter:focus-visible::after');
    expect(bar).toMatch(/background:\s*var\(--hq-focus\)/u);
    expect(Number(/width:\s*(\d+)px/u.exec(bar)?.[1])).toBeGreaterThanOrEqual(3);
  });

  it('keeps a visible ring for forced colours, where the bar’s background is dropped', () => {
    expect(css).toMatch(/forced-colors: active\) \{[^}]*\.shell > \.hq-splitter:focus-visible \{ outline: 2px solid Highlight/u);
  });

  it('draws the bar in a colour with at least 3:1 against the canvas on one side and the sheet on the other, in both themes', () => {
    for (const mode of COLOR_MODES) {
      for (const against of ['canvas', 'surface']) {
        const ratio = contrastRatio(parseColor(tokens.color.focus![mode]), parseColor(tokens.color[against]![mode]));
        expect(ratio, `focus on ${against} (${mode})`).toBeGreaterThanOrEqual(3);
      }
    }
  });
});

describe('rail fold control', () => {
  it('is styled as a rail item, not as a destination: no pill of its own, folded height in the compact rail', () => {
    expect(css).toMatch(/\.shell-rail\.is-compact \.shell-rail-toggle \{ height: 40px; \}|\.shell-rail\.is-compact \.shell-rail-settings, \.shell-rail\.is-compact \.shell-rail-toggle \{ height: 40px; \}/u);
    expect(css).toMatch(/\.shell-rail\.is-compact \.shell-rail-toggle \.shell-rail-label \{ display: none; \}/u);
  });
});
