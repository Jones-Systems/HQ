import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const css = readFileSync(new URL('./appearance.css', import.meta.url), 'utf8');

describe('the Appearance stylesheet', () => {
  it('draws a ▲ before a low-contrast warning, so colour is never the only cue', () => {
    expect(css).toMatch(/\.palette-contrast\.is-low::before\s*\{\s*content:\s*"▲ "/u);
  });

  it('shows every palette as a five-colour strip', () => {
    expect(css).toMatch(/\.palette-swatches\s*\{[^}]*repeat\(5, 10px\)/u);
  });
});
