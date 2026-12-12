import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const css = readFileSync(new URL('./navigation.css', import.meta.url), 'utf8');

describe('the palette’s stylesheet', () => {
  it('marks a command that cannot run with a ⊘ before its reason, so it is not told apart by colour alone', () => {
    expect(css).toMatch(/\.hq-palette-reason::before\s*\{\s*content:\s*"⊘ "/u);
  });

  it('keeps the panel’s edge and draws the active row with the system highlight in forced colours', () => {
    const forced = css.slice(css.indexOf('@media (forced-colors: active) {\n  .hq-palette'));
    expect(forced).toMatch(/\.hq-palette\s*\{\s*border:\s*1px solid CanvasText/u);
    expect(forced).toMatch(/aria-selected="true"\]\s*\{\s*background:\s*Highlight;\s*color:\s*HighlightText/u);
  });

  it('moves the list a short way for a page only through motion tokens, and the loading line never animates', () => {
    expect(css).toMatch(/hq-palette-page-in[^}]*var\(--hq-motion-distance-md\)/u);
    expect(css).toMatch(/\.hq-palette-list\[data-page-motion="in"\]\s*\{\s*animation:[^;]*var\(--hq-duration-base\)/u);
    const start = css.indexOf('.hq-palette-pending {');
    expect(start).toBeGreaterThanOrEqual(0);
    expect(css.slice(start, css.indexOf('}', start))).not.toMatch(/animation/u);
  });

  it('draws no literal colour except the swatch rim: every other colour is a token or a system colour keyword', () => {
    const withoutRim = css.replace(/rgba\(0, 0, 0, 0\.3\)/gu, '');
    expect(withoutRim).not.toMatch(/#[0-9a-f]{3,8}\b/iu);
  });
});
