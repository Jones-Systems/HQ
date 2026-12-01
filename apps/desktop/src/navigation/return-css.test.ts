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
