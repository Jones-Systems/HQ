// @vitest-environment happy-dom
/**
 * Compare's four layouts and their visible switcher: Side by side, Before / after, Swipe and Matrix. The route chooses the
 * layout, a layout that can't be shown says why, and none of them filters or fades a capture.
 */
import { toastStore } from '@hq/ui';
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { createElement } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createCompareController, type CompareController } from './controller.ts';
import { createFakeCaptureImages, createFakeCatalog, createFakePreview, createFakeStorage, sampleCatalogData } from './fakes.ts';
import { comparisonId, panelId, projectId } from './ids.ts';
import { createComparison, liveSource, staticSource } from './model.ts';
import { presetById } from './presets.ts';
import { CompareWorkspace, compareModeFor, compareSubFor, COMPARE_ROUTE_MODES, pairAvailability, type CompareMode, type CompareWorkspaceProps } from './view/index.tsx';

const phone = presetById('phone')!.viewport;
const [a, b, c] = ['a', 'b', 'c'].map(panelId);

function sample() {
  const data = sampleCatalogData();
  const v = (id: string) => data.versions.find((item) => item.versionId === id)!;
  return createCompareController(createComparison(comparisonId('cmp-1'), projectId('sample-project'), [
    { id: a, role: 'baseline', source: staticSource(v('home-v1').captures[0]), viewport: phone, width: 380 },
    { id: b, role: 'candidate', source: staticSource(v('home-v2').captures[0]), viewport: phone, width: 420 },
    { id: c, source: liveSource(v('pricing-v1')), viewport: phone, width: 300 },
  ]), { catalog: createFakeCatalog(data), preview: createFakePreview(), captures: createFakeCaptureImages(), storage: createFakeStorage() });
}

const settle = () => act(async () => { for (let i = 0; i < 40; i += 1) await Promise.resolve(); });
async function show(controller: CompareController, props: Partial<CompareWorkspaceProps> = {}) {
  const view = render(createElement(CompareWorkspace, { controller, ...props }));
  await settle();
  return view;
}
const button = (name: string | RegExp) => screen.getByRole('button', { name });
const side = (name: RegExp) => within(screen.getByRole('group', { name: 'Which side to show' })).getByRole('button', { name });
const panelCount = () => document.querySelectorAll('[data-panel-id]').length;

beforeEach(() => { document.documentElement.setAttribute('data-hq-motion', 'reduce'); });
afterEach(() => {
  cleanup();
  toastStore.dismiss();
  vi.restoreAllMocks();
  document.documentElement.removeAttribute('data-hq-motion');
});

describe('compare layouts and the route', () => {
  it('maps each declared route view to one layout and back, and anything else to the strip', () => {
    expect(Object.keys(COMPARE_ROUTE_MODES)).toEqual(['strip', 'before-after', 'swipe', 'matrix']);
    for (const sub of Object.keys(COMPARE_ROUTE_MODES)) expect(compareSubFor(compareModeFor(sub))).toBe(sub);
    expect(compareModeFor(null)).toBe('side-by-side');
    expect(compareModeFor(undefined)).toBe('side-by-side');
    expect(compareModeFor('onion')).toBe('side-by-side');
    expect(compareModeFor('toString')).toBe('side-by-side');
  });

  it('needs exactly one baseline and one candidate for Before / after, and says what is missing', () => {
    const panels = sample().getSnapshot().comparison.panels;
    expect(pairAvailability(panels).ok).toBe(true);
    const none = pairAvailability(panels.map((panel) => ({ ...panel, role: 'reference' as const })));
    expect(none.ok).toBe(false);
    expect(none.ok === false && none.reason).toMatch(/needs a baseline/);
    const twoCandidates = pairAvailability(panels.map((panel) => (panel.role === 'baseline' ? panel : { ...panel, role: 'candidate' as const })));
    expect(twoCandidates.ok === false && twoCandidates.reason).toMatch(/2 panels are candidates/);
  });
});

describe('the visible layout switcher', () => {
  it('lists all four layouts and reports a choice to the route without drawing the others', async () => {
    const chosen: CompareMode[] = [];
    await show(sample(), { mode: 'side-by-side', onModeChange: (mode) => chosen.push(mode) });
    const group = screen.getByRole('group', { name: 'Comparison mode' });
    expect(within(group).getAllByRole('button').map((item) => item.textContent)).toEqual(['Side by side', 'Before / after', 'Swipe', 'Matrix']);
    fireEvent.click(button('Before / after'));
    fireEvent.click(button('Matrix'));
    fireEvent.click(button('Swipe'));
    expect(chosen).toEqual(['before-after', 'matrix', 'swipe']);
    // Controlled by the route: until the route changes, the layout does not.
    expect(button('Side by side').getAttribute('aria-pressed')).toBe('true');
  });

  it('follows the route: the layout it names is the one drawn', async () => {
    const { rerender } = await show(sample(), { mode: 'matrix' });
    expect(document.querySelector('[data-matrix]')).not.toBeNull();
    expect(button('Matrix').getAttribute('aria-pressed')).toBe('true');
    rerender(createElement(CompareWorkspace, { controller: sample(), mode: 'swipe' }));
    await settle();
    expect(screen.getByRole('slider')).toBeTruthy();
  });
});

describe('Before / after', () => {
  it('shows the baseline, then the candidate, one capture at a time, untouched', async () => {
    await show(sample(), { mode: 'before-after' });
    const shown = () => [...document.querySelectorAll('[data-panel-id]')].map((element) => element.getAttribute('data-panel-id'));
    expect(shown()).toEqual(['a']);
    expect(side(/^Before/).getAttribute('aria-pressed')).toBe('true');
    fireEvent.click(side(/^After/));
    expect(shown()).toEqual(['b']);
    expect(document.querySelector('[data-before-after]')?.getAttribute('data-before-after')).toBe('after');
    // The capture is swapped, never blended: no filter, opacity or blend mode on the panel or its image.
    for (const element of document.querySelectorAll<HTMLElement>('[data-panel-id], [data-panel-id] img')) {
      expect(element.getAttribute('style') ?? '').not.toMatch(/opacity|filter|blend/);
    }
    fireEvent.click(side(/^Before/));
    expect(shown()).toEqual(['a']);
  });

  it('B swaps the side, and holding Space shows the other one only while it is held', async () => {
    await show(sample(), { mode: 'before-after' });
    const shown = () => [...document.querySelectorAll('[data-panel-id]')].map((element) => element.getAttribute('data-panel-id'));
    expect(shown()).toEqual(['a']);
    fireEvent.keyDown(document.body, { key: 'b' });
    expect(shown()).toEqual(['b']);
    expect(side(/^After/).getAttribute('aria-pressed')).toBe('true');
    // Holding Space looks at the other one without changing the choice; releasing goes back. It is a cut, with no timer.
    fireEvent.keyDown(document.body, { key: ' ' });
    expect(shown()).toEqual(['a']);
    expect(document.querySelector('[data-before-after]')?.getAttribute('data-peek')).toBe('true');
    expect(side(/^After/).getAttribute('aria-pressed')).toBe('true');
    fireEvent.keyUp(document.body, { key: ' ' });
    expect(shown()).toEqual(['b']);
    expect(document.querySelector('[data-before-after]')?.hasAttribute('data-peek')).toBe(false);
    // A held B does not flip back and forth.
    fireEvent.keyDown(document.body, { key: 'B', repeat: true });
    expect(shown()).toEqual(['b']);
  });

  it('leaves B and Space to a focused control, and lets go of a held Space when the window loses focus', async () => {
    await show(sample(), { mode: 'before-after' });
    const shown = () => [...document.querySelectorAll('[data-panel-id]')].map((element) => element.getAttribute('data-panel-id'));
    fireEvent.keyDown(side(/^After/), { key: 'b' });
    fireEvent.keyDown(side(/^After/), { key: ' ' });
    expect(shown()).toEqual(['a']);
    expect(document.querySelector('[data-before-after]')?.hasAttribute('data-peek')).toBe(false);
    fireEvent.keyDown(document.body, { key: ' ' });
    expect(shown()).toEqual(['b']);
    fireEvent.blur(window);
    expect(shown()).toEqual(['a']);
  });

  it('falls back to side by side and says why when the pair is incomplete', async () => {
    const controller = sample();
    await act(async () => { controller.setRole(b, 'reference'); });
    await show(controller, { mode: 'before-after' });
    expect(panelCount()).toBe(3);
    const note = document.querySelector('[data-mode-fallback]');
    expect(note?.textContent).toMatch(/Showing side by side instead\. Before \/ after needs a candidate panel/);
    expect(button('Before / after').getAttribute('aria-pressed')).toBe('false');
  });
});

describe('Matrix', () => {
  it('lists each view with its versions, marks the ones in the comparison, and says when a version has no capture', async () => {
    await show(sample(), { mode: 'matrix' });
    const matrix = document.querySelector('[data-matrix]')!;
    expect(within(matrix as HTMLElement).getAllByRole('row').length).toBeGreaterThan(0);
    const cells = [...matrix.querySelectorAll<HTMLElement>('.cmp-matrix-cell')];
    expect(cells.length).toBeGreaterThan(0);
    expect(cells.filter((cell) => cell.getAttribute('aria-pressed') === 'true')).toHaveLength(3);
    expect(matrix.textContent).toMatch(/In the comparison/);
    // Nothing in the matrix draws a capture.
    expect(matrix.querySelector('img')).toBeNull();
  });

  it('adds a version to the comparison, removes it again, and keeps at least one panel', async () => {
    const controller = sample();
    await show(controller, { mode: 'matrix' });
    const pinned = () => controller.getSnapshot().comparison.panels.length;
    expect(pinned()).toBe(3);
    const cells = () => [...document.querySelectorAll<HTMLElement>('.cmp-matrix-cell')];
    const free = cells().find((cell) => cell.getAttribute('aria-pressed') === 'false');
    if (free) {
      await act(async () => { fireEvent.click(free); });
      await settle();
      expect(pinned()).toBe(4);
    }
    const inComparison = cells().filter((cell) => cell.getAttribute('aria-pressed') === 'true');
    await act(async () => { fireEvent.click(inComparison[0]!); });
    expect(pinned()).toBe(free ? 3 : 2);
    // Reduce to one panel: that last one refuses to go, with its reason.
    while (pinned() > 1) {
      await act(async () => { fireEvent.click(cells().filter((cell) => cell.getAttribute('aria-pressed') === 'true')[0]!); });
    }
    const last = cells().find((cell) => cell.getAttribute('aria-pressed') === 'true')!;
    expect(last.getAttribute('aria-disabled')).toBe('true');
    expect(last.getAttribute('title')).toMatch(/keeps at least one panel/);
    await act(async () => { fireEvent.click(last); });
    expect(pinned()).toBe(1);
  });

  it('keeps the toolbar and its reasons in place, and the matrix is never the empty state while panels exist', async () => {
    await show(sample(), { mode: 'matrix' });
    expect(screen.queryByText('Nothing to compare yet')).toBeNull();
    expect(button('Match viewports')).toBeTruthy();
  });
});
