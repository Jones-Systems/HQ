import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const css = readFileSync(new URL('./navigation.css', import.meta.url), 'utf8');
const block = (selector: string): string => {
  const start = css.indexOf(`${selector} {`);
  expect(start, `${selector} is styled`).toBeGreaterThanOrEqual(0);
  return css.slice(start, css.indexOf('}', start));
};

describe('the Back control’s stylesheet', () => {
  it('sits in the layout: not positioned, not lifted by a z-index, not shadowed like an overlay', () => {
    const pill = block('.hq-return-pill');
    expect(pill).not.toMatch(/position:\s*(absolute|fixed|sticky)/u);
    expect(pill).not.toMatch(/z-index/u);
    expect(pill).not.toMatch(/box-shadow/u);
    expect(css).not.toMatch(/\.hq-return-(anchor|row)/u);
  });

  it('shrinks before the title bar’s neighbours do, and stays one control high', () => {
    const pill = block('.hq-return-pill');
    expect(pill).toMatch(/flex:\s*0 1 auto/u);
    expect(pill).toMatch(/min-width:\s*0/u);
    expect(pill).toMatch(/height:\s*var\(--hq-size-control-sm\)/u);
  });
});

describe('the command palette’s motion', () => {
  it('mirrors the opening scale when it closes, with transform only and tokens for every distance and duration', () => {
    const exit = block('.hq-palette-layer[data-hq-presence="exit"] > .hq-palette');
    expect(exit).toMatch(/animation:\s*hq-palette-out var\(--hq-duration-base\) var\(--hq-ease-exit\)/u);
    const start = css.indexOf('@keyframes hq-palette-out');
    const keyframes = css.slice(start, css.indexOf('\n', start));
    expect(keyframes).toMatch(/transform:/u);
    expect(keyframes).not.toMatch(/\b(top|left|width|height|margin|padding)\s*:/u);
    expect(keyframes).toMatch(/var\(--hq-motion-distance-sm\)/u);
    expect(keyframes).toMatch(/var\(--hq-motion-scale-enter\)/u);
    expect(keyframes).not.toMatch(/\d+(ms|s)\b/u);
  });
});
