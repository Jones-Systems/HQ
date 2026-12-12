import assert from 'node:assert/strict';
import { test } from 'node:test';
import { runInNewContext } from 'node:vm';
import { Window } from 'happy-dom';
import { measure } from './measure.mjs';

test('only unrendered closed bodies leave the census, even when every center is covered', async t => {
  const window = new Window();
  t.after(() => window.happyDOM.close());
  const { document } = window;
  document.body.innerHTML = `
    <details data-hqd-sample>
      <summary aria-label="opener"><span role="button" aria-label="inside opener"></span></summary>
      <button aria-label="hidden"></button>
      <details><summary aria-label="nested"></summary></details>
      <summary aria-label="second"></summary>
      <button data-rendered aria-label="transition"></button>
    </details>
    <details open>
      <summary data-rendered aria-label="open"></summary>
      <button data-rendered aria-label="covered"></button>
    </details>
    <button aria-label="unrelated"></button>
    <div class="cover"></div>`;

  // Supply independent layout, visibility and hit results in a disposable DOM.
  // In particular, false visibility alone must never exempt an opener or unrelated button.
  for (const el of document.querySelectorAll('*')) {
    el.getBoundingClientRect = () => new window.DOMRect(10, 10, 60, 24);
    el.checkVisibility = () => el.hasAttribute('data-rendered');
  }
  document.elementFromPoint = () => document.querySelector('.cover');
  document.getAnimations = () => [];
  Object.defineProperty(document, 'fonts', { value: { status: 'loaded' } });
  window[Symbol.for('hq.studio-layout')] = { guard() {}, position: () => [], text: () => null };
  let now = 0;
  const { stable } = await runInNewContext(`(${measure})({ ready: '[data-hqd-sample]', busy: '.busy', triggered: 0 })`, {
    window, document, HTMLElement: window.HTMLElement, innerWidth: 800, innerHeight: 600,
    getComputedStyle: () => ({ visibility: 'visible', overflowX: 'visible', overflowY: 'visible' }),
    performance: { now: () => now }, requestAnimationFrame: frame => frame(now += 100),
  });
  const { inspected, suspects } = stable.controls;
  assert.equal(inspected, 6);
  assert.deepEqual(Array.from(suspects, c => c.name), ['opener', 'inside opener', 'transition', 'open', 'covered', 'unrelated']);
  assert.ok(suspects.every(c => c.fraction === 100 && !c.centerHit && c.missed === 5 && c.by[0] === 'cover'));
});
