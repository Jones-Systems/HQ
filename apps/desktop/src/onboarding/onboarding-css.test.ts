import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';

const css = readFileSync(new URL('./onboarding.css', import.meta.url), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
const rules = css.split('}').map(block => block.trim()).filter(Boolean);
const rule = (selector: string) => rules.find(block => block.startsWith(`${selector} {`)) ?? '';

it('docks in the layout: the tray is an in-flow row, with nothing positioned over the page', () => {
  expect(rule('.gs-anchor')).toMatch(/flex:\s*none/);
  expect(rule('.gs-anchor')).toMatch(/position:\s*relative/);
  expect(rule('.gs-anchor[data-docked]')).toMatch(/border:\s*0\b/);
  // Only a step's hit area (a pseudo-element inside the tray) is positioned; the tray itself and its two states are not.
  for (const selector of ['.gs-anchor', '.gs-card', '.gs-inner', '.gs-pill', '.gs-pill-slot', '.gs-header', '.gs-body']) expect(rule(selector), selector).not.toMatch(/position:\s*(absolute|fixed|sticky)/);
  expect(css).not.toMatch(/position:\s*(fixed|sticky)/);
  expect(css).not.toMatch(/z-index/);
  expect(css).not.toMatch(/box-shadow/);
});

it('draws progress as still steps, with no ring, bar or looping animation', () => {
  expect(css).not.toMatch(/\.gs-ring|\.gs-bar|infinite|@keyframes\s+(?!gs-check)/);
  expect(rule('.gs-steps')).toMatch(/display:\s*inline-flex/);
});

it('uses the same collapsible completion timing for the docked launcher, checklist wash and tick', () => {
  expect(rule('.gs-pill.hq-flash, .gs-item.hq-flash')).toContain('animation-duration: var(--hq-duration-slow)');
  for (const selector of ['.gs-item.is-fresh .gs-check-mark', '.gs-item.is-fresh .gs-check svg', '.gs-allset .gs-check-mark']) {
    expect(rule(selector), selector).toMatch(/animation: gs-check-(draw|pop) var\(--hq-duration-slow\)/);
  }
});

it('uses tokens for colour and motion', () => {
  expect(css).not.toMatch(/#[0-9a-fA-F]{3,8}\b|rgba?\(|hsla?\(/);
  expect(css).not.toMatch(/transition:[^;]*\b\d+ms\b/);
  expect(css).not.toMatch(/cubic-bezier\(/);
});
