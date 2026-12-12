// @vitest-environment happy-dom
/**
 * Compare's four layouts and their visible switcher: Side by side, Before / after, Swipe and Matrix. The route chooses the
 * layout, a layout that can't be shown says why, and only an explicit Crossfade produces a blended preview.
 */
import { toastStore } from '@hq/ui';
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { createElement } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { OverlayFrame, StaticCapture } from './contract.ts';
import { createCompareController, type CompareController } from './controller.ts';
import { createFakeCaptureImages, createFakeCatalog, createFakePreview, createFakeStorage, sampleCatalogData } from './fakes.ts';
import { comparisonId, panelId, projectId, versionId } from './ids.ts';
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

  it('keeps keyboard focus inside each replacement preview on swap and on both edges of a peek', async () => {
    await show(sample(), { mode: 'before-after' });
    const surface = () => document.querySelector<HTMLElement>('[data-before-after] .cmp-scroller')!;
    await waitFor(() => expect(surface()).toBeTruthy());
    surface().focus();
    for (const [key, down, role] of [['b', true, 'candidate'], [' ', true, 'baseline'], [' ', false, 'candidate']] as const) {
      const previous = surface();
      if (down) fireEvent.keyDown(previous, { key });
      else fireEvent.keyUp(previous, { key });
      expect(surface()).not.toBe(previous);
      expect(surface().closest('[data-role]')?.getAttribute('data-role')).toBe(role);
      expect(document.activeElement).toBe(surface());
    }
    const button = side(/^Before/);
    button.focus();
    fireEvent.click(button);
    expect(document.activeElement).toBe(button);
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

describe('optional crossfade', () => {
  const amount = () => screen.getByRole('slider', { name: 'Crossfade amount' }) as HTMLInputElement;
  const sources = () => [...document.querySelectorAll<HTMLImageElement>('.cmp-capture')].map((image) => image.src);

  it('selects exact imported stills with repeated labels and unknown times across all four layouts and crossfade', async () => {
    const data = sampleCatalogData();
    const versions = data.versions.slice(0, 3).map((version, index) => {
      const { captureId, captureDigest, versionId, viewport } = version.captures[0];
      const capture: StaticCapture = { kind: 'static-capture', captureId, captureDigest, versionId, viewport,
        origin: 'imported', fixture: false, route: '/home?tab=1', state: '#cart', mediaType: 'image/png' };
      return { ...version, label: 'Preview', ordinal: index + 1, captures: [capture] };
    });
    const preview = createFakePreview();
    const controller = createCompareController(createComparison(comparisonId('imports'), projectId('sample-project'), [
      { id: a, role: 'baseline', source: staticSource(versions[0].captures[0]), viewport: phone },
      { id: b, role: 'candidate', source: liveSource(data.versions[3]), viewport: phone },
    ]), { catalog: createFakeCatalog({ ...data, versions: [...versions, data.versions[3]] }), preview, captures: createFakeCaptureImages() });
    await show(controller);
    const selects = screen.getAllByLabelText('Version') as HTMLSelectElement[];
    expect([...selects[0].options].slice(0, 3).map((item) => item.textContent)).toEqual(
      [1, 2, 3].map((ordinal) => `Home · v${ordinal} · Preview · Imported PNG`));
    fireEvent.change(selects[1], { target: { value: 'home-v2' } });
    await settle();
    expect(controller.getSnapshot().comparison.panels[1].source).toEqual(staticSource(versions[1].captures[0]));
    expect(document.querySelectorAll('[data-capture-origin="imported"]')).toHaveLength(2);
    expect([...document.querySelectorAll('.cmp-version-title')].map((item) => item.textContent))
      .toEqual(['Home · v1 · Preview', 'Home · v2 · Preview']);
    const first = document.querySelector<HTMLElement>('[data-panel-id="a"]')!;
    fireEvent.click(within(first).getByRole('button', { name: /Details/ }));
    expect(first.querySelector('[data-evidence="imported-capture"]')?.textContent).toContain('capture time unknown');
    expect(first.querySelector('.cmp-route')?.textContent).toBe('/home?tab=1#cart');
    expect(within(first).getByLabelText('Source').querySelector<HTMLOptionElement>('[value="live-preview"]')?.disabled).toBe(true);
    const original = sources();
    expect(original).toHaveLength(2);
    fireEvent.click(button('Matrix'));
    expect(document.querySelector('[data-version="home-v2"]')?.textContent).toContain('v2 · Preview · Imported PNG');
    fireEvent.click(button('Before / after'));
    expect(sources()).toEqual([original[0]]);
    fireEvent.click(side(/^After/));
    expect(sources()).toEqual([original[1]]);
    fireEvent.click(button('Swipe'));
    expect(sources()).toEqual(original);
    fireEvent.click(button('Crossfade'));
    expect(amount().value).toBe('50');
    expect(sources()).toEqual(original);
    expect(document.querySelectorAll('[data-capture-origin="imported"]')).toHaveLength(2);
    expect(document.querySelector('[data-layer="candidate"]')?.getAttribute('data-version-id')).toBe('home-v2');
    fireEvent.change(screen.getByLabelText('Candidate version'), { target: { value: 'home-v3' } });
    await settle();
    expect(button('Crossfade').getAttribute('aria-pressed')).toBe('false');
    expect(controller.getSnapshot().comparison.panels[1].source).toEqual(staticSource(versions[2].captures[0]));
    expect(sources()[1]).not.toBe(original[1]);
    expect(sources()[0]).toBe(original[0]);
  });

  it('keeps exact sources and annotation slots in the default view and supports manual blends with reduced motion', async () => {
    const controller = sample();
    const tools: boolean[] = [];
    await show(controller, {
      mode: 'before-after', renderOverlay: (frame) => frame.versionId,
      renderTools: ({ crossfade }) => { tools.push(crossfade); return null; },
    });
    const snapshot = controller.getSnapshot();
    const exact = [a, b].map((id) => snapshot.runtime.get(id)?.imageSrc);
    expect(sources()).toEqual([exact[0]]);
    expect(document.querySelector('.cmp-overlay')?.textContent).toBe('home-v1');
    expect(button('Crossfade').getAttribute('aria-pressed')).toBe('false');
    fireEvent.click(button('Crossfade'));
    expect(sources()).toEqual(exact);
    expect(tools.at(-1)).toBe(true);
    expect(document.querySelector('.cmp-overlay')).toBeNull();
    expect(button('Play crossfade').getAttribute('aria-disabled')).toBe('true');
    fireEvent.click(button('Play crossfade'));
    expect(screen.queryByRole('button', { name: 'Pause crossfade' })).toBeNull();
    expect(amount().value).toBe('50');
    fireEvent.input(amount(), { target: { value: '27' } });
    expect(amount().getAttribute('aria-valuetext')).toBe('73% baseline, 27% candidate');
    fireEvent.keyDown(amount(), { key: 'ArrowRight', shiftKey: true });
    expect(amount().value).toBe('37');
    expect(document.querySelector<HTMLElement>('.cmp-fade')?.style.getPropertyValue('--cmp-candidate')).toBe('0.37');
    expect(document.querySelector('[data-layer="candidate"]')!.getAttribute('style')).not.toContain('clip-path');
    fireEvent.keyDown(amount(), { key: 'End' });
    expect(amount().value).toBe('100');
    fireEvent.keyDown(amount(), { key: 'Home' });
    expect(amount().value).toBe('0');
    expect(sources()).toEqual(exact);
    fireEvent.click(button('Crossfade'));
    expect(tools.at(-1)).toBe(false);
    expect(document.querySelector('.cmp-overlay')?.textContent).toBe('home-v1');
    expect(controller.getSnapshot().comparison).toBe(snapshot.comparison);
    expect(controller.getSnapshot().dirty).toBe(false);
  });

  it('starts only on Play and uses elapsed time and speed in both directions', async () => {
    document.documentElement.removeAttribute('data-hq-motion');
    const controller = sample();
    await show(controller, { mode: 'swipe' });
    fireEvent.click(button('Crossfade'));
    const request = vi.spyOn(window, 'requestAnimationFrame').mockImplementation(() => 41);
    const cancel = vi.spyOn(window, 'cancelAnimationFrame').mockImplementation(() => {});
    const tick = (now: number) => act(() => { request.mock.calls.at(-1)![0](now); });
    const speed = screen.getByLabelText('Crossfade speed');
    fireEvent.change(speed, { target: { value: '2' } });
    expect(request).not.toHaveBeenCalled();
    fireEvent.click(button('Play crossfade'));
    tick(100);
    tick(600);
    expect(amount().value).toBe('100');
    tick(850);
    expect(amount().value).toBe('75');
    fireEvent.change(speed, { target: { value: '0.5' } });
    tick(900);
    tick(1300);
    expect(amount().value).toBe('65');
    fireEvent.keyDown(amount(), { key: 'ArrowLeft' });
    expect(button('Play crossfade')).toBeTruthy();
    expect(amount().value).toBe('64');
    expect(cancel).toHaveBeenCalledWith(41);
    fireEvent.click(button('Play crossfade'));
    fireEvent.blur(window);
    expect(button('Play crossfade')).toBeTruthy();
    fireEvent.click(button('Play crossfade'));
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(button('Play crossfade')).toBeTruthy();
    fireEvent.click(button('Play crossfade'));
    document.documentElement.setAttribute('data-hq-motion', 'reduce');
    await waitFor(() => expect(button('Play crossfade').getAttribute('aria-disabled')).toBe('true'));
    document.documentElement.removeAttribute('data-hq-motion');
    await waitFor(() => expect(button('Play crossfade').hasAttribute('aria-disabled')).toBe(false));
    expect(controller.getSnapshot().dirty).toBe(false);
  });

  it('discards playback on version, route and role changes and on unmount', async () => {
    document.documentElement.removeAttribute('data-hq-motion');
    const controller = sample();
    const view = await show(controller, { mode: 'swipe' });
    vi.spyOn(window, 'requestAnimationFrame').mockImplementation(() => 97);
    const cancel = vi.spyOn(window, 'cancelAnimationFrame').mockImplementation(() => {});
    const play = () => { fireEvent.click(button('Crossfade')); fireEvent.click(button('Play crossfade')); cancel.mockClear(); };
    play();
    fireEvent.change(screen.getByLabelText('Candidate version'), { target: { value: 'home-v3' } });
    expect(cancel).toHaveBeenCalledWith(97);
    await settle();
    expect(controller.getSnapshot().comparison.panels[1].source.versionId).toBe('home-v3');
    expect(button('Crossfade').getAttribute('aria-pressed')).toBe('false');
    play();
    view.rerender(createElement(CompareWorkspace, { controller, mode: 'before-after' }));
    expect(cancel).toHaveBeenCalledWith(97);
    expect(panelCount()).toBe(1);
    play();
    act(() => { controller.setRole(b, 'reference'); });
    expect(cancel).toHaveBeenCalledWith(97);
    act(() => { controller.setRole(b, 'candidate'); });
    expect(button('Crossfade').getAttribute('aria-pressed')).toBe('false');
    play();
    view.unmount();
    expect(cancel).toHaveBeenCalledWith(97);
  });

  it('explains why duplicate, mismatched or live sources cannot be blended', async () => {
    const controller = sample();
    await show(controller, { mode: 'before-after' });
    const unavailable = (reason: RegExp) => {
      const toggle = button('Crossfade');
      expect(toggle.getAttribute('aria-disabled')).toBe('true');
      expect(document.getElementById(toggle.getAttribute('aria-describedby')!)?.textContent).toMatch(reason);
      fireEvent.click(toggle);
      expect(screen.queryByRole('slider')).toBeNull();
    };
    await act(async () => { await controller.selectVersion(b, versionId('home-v1')); });
    unavailable(/different versions/);
    await act(async () => { await controller.selectVersion(b, versionId('home-v2')); });
    act(() => { controller.applyPreset(b, 'laptop'); });
    unavailable(/same viewport/);
    await act(async () => { await controller.selectVersion(b, versionId('home-v2'), 'live-preview'); });
    unavailable(/saved capture/);
  });
});

describe('version choices and frame size', () => {
  it('uses the captured scroll for document overlays without stretching a viewport shot or scrolling into missing pixels', async () => {
    const data = sampleCatalogData();
    const scroll = { x: 12.5, y: 300.25 };
    const contentSize = { width: 450, height: 3000 };
    const capturedAt = '2026-01-01T01:02:03Z';
    const capture = { ...data.versions[0].captures[0], fixture: false, scroll, contentSize, capturedAt };
    const version = { ...data.versions[0], captures: [capture] };
    const controller = createCompareController(createComparison(comparisonId('viewport'), projectId('sample-project'), [
      { id: a, role: 'baseline', source: staticSource(capture), viewport: phone },
    ]), { catalog: createFakeCatalog({ ...data, versions: [version] }), captures: {
      async readCapture() { return { src: 'data:image/png;base64,AA==', imageSize: { width: phone.w, height: phone.h } }; },
    } });
    const frames: OverlayFrame[] = [];
    await show(controller, { renderOverlay: (frame) => { frames.push(frame); return null; } });
    expect(frames.at(-1)).toMatchObject({ versionId: 'home-v1', scroll, contentSize, capturedAt, captureDigest: capture.captureDigest });
    expect(document.querySelector<HTMLElement>('.cmp-overlay')?.style.transform).toBe('translate(-12.5px, -300.25px)');
    expect(document.querySelector<HTMLElement>('.cmp-source')?.style.height).toBe('844px');
    expect(document.querySelector<HTMLImageElement>('.cmp-capture')?.height).toBe(844);
    act(() => controller.scroll(a, { x: 40, y: 90 }));
    expect(controller.getSnapshot().comparison.panels[0].scroll).toEqual({ x: 0, y: 0 });
    expect(frames.at(-1)?.scroll).toEqual(scroll);
  });

  it('disambiguates same-day choices by view and exact id and prevents adding a missing capture without a preview', async () => {
    const data = sampleCatalogData();
    const versions = data.versions.map((v, i) => ({ ...v, label: 'First pass', createdAt: data.versions[0].createdAt,
      captures: i === 2 ? [] : v.captures }));
    const controller = createCompareController(createComparison(comparisonId('cmp-labels'), projectId('sample-project'), [
      { id: a, role: 'baseline', source: staticSource(versions[0].captures[0]), viewport: phone },
    ]), { catalog: createFakeCatalog({ ...data, versions }), captures: createFakeCaptureImages() });
    await show(controller);
    const select = screen.getByLabelText('Version') as HTMLSelectElement;
    const labels = [...select.options].map((option) => option.textContent);
    expect(new Set(labels).size).toBe(4);
    expect(labels[0]).toContain('Home · First pass · home-v1');
    expect(labels[3]).toBe('Pricing · First pass');
    expect(select.options[2].disabled).toBe(true);
    fireEvent.change(select, { target: { value: 'pricing-v1' } });
    await settle();
    expect(controller.getSnapshot().runtime.get(a)?.version?.versionId).toBe('pricing-v1');
    fireEvent.click(button('Matrix'));
    const missing = document.querySelector<HTMLButtonElement>('[data-version="home-v3"]')!;
    expect(missing.getAttribute('aria-disabled')).toBe('true');
    fireEvent.click(missing);
    await settle();
    expect(controller.getSnapshot().comparison.panels).toHaveLength(1);
    expect(controller.getSnapshot().lastError).toBeNull();
  });

  it('uses the same scale for capture and annotations at 100% without changing independent layout widths', async () => {
    const controller = sample();
    await show(controller, { renderOverlay: ({ scale }) => String(scale) });
    const original = controller.getSnapshot().comparison;
    const first = document.querySelector<HTMLElement>('[data-panel-id="a"]')!;
    const size = screen.getByLabelText('Capture size');
    fireEvent.change(size, { target: { value: 'actual' } });
    expect(first.querySelector<HTMLElement>('.cmp-source')?.style.transform).toBe('scale(1)');
    expect(first.querySelector('.cmp-overlay')?.textContent).toBe('1');
    expect(first.querySelector<HTMLElement>('.cmp-scroller')?.style.height).toBe('844px');
    fireEvent.change(size, { target: { value: 'fit' } });
    expect(first.querySelector('.cmp-overlay')?.textContent).toBe(String((380 - 24) / 390));
    expect(controller.getSnapshot().comparison).toBe(original);
  });
});
