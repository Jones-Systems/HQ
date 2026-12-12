// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createCanvasState, reduceCanvas, visibleArrangement, type CanvasAction, type CanvasState } from '../../src/controller.ts';
import { inspect } from '../../src/inspector.ts';
import { resolveLinks, type CanvasLink } from '../../src/links.ts';
import { createProviderRegistry } from '../../src/providers.ts';
import { CanvasView } from '../../src/view/CanvasView.tsx';
import { Inspector, type LinkInspection } from '../../src/view/Inspector.tsx';
import { A, B, VIEWS, sampleArrangement, sampleProvider } from '../fixtures.ts';

afterEach(() => { cleanup(); vi.restoreAllMocks(); });

const end = (revision: string) => ({ providerId: String(VIEWS), revision });
const LINKS: readonly CanvasLink[] = [
  { id: 'go', from: end('version-1'), to: end('version-2'), label: 'Continue', kind: 'forward', step: 1, group: 'Onboarding' },
  { id: 'back', from: end('version-2'), to: end('version-1'), label: 'Start over', kind: 'loop', group: 'Onboarding' },
];

function setup(state: CanvasState = createCanvasState(sampleArrangement()), selectedLinkId: string | null = null) {
  const registry = createProviderRegistry();
  registry.register(sampleProvider());
  const dispatch = vi.fn<(action: CanvasAction) => void>();
  const onSelectLink = vi.fn<(id: string | null) => void>();
  const resolved = resolveLinks(visibleArrangement(state), LINKS);
  const view = render(<CanvasView state={state} dispatch={dispatch} registry={registry} platform="other" links={resolved} selectedLinkId={selectedLinkId} onSelectLink={onSelectLink} />);
  return { ...view, dispatch, onSelectLink, registry, resolved };
}

const label = (text: string) => screen.getByText(text).closest('[data-link-id]') as HTMLElement;

describe('links on the board', () => {
  it('draws each link as a curve with an arrowhead behind the frames, and a label chip above them', () => {
    const { container } = setup();
    const svg = container.querySelector('svg.hq-canvas-links')!;
    expect(svg.getAttribute('aria-hidden')).toBe('true');
    expect([...svg.querySelectorAll('.hq-canvas-link')].map((group) => group.getAttribute('data-link-id'))).toEqual(['go', 'back']);
    expect(svg.querySelectorAll('.hq-canvas-link-head')).toHaveLength(2);
    // Behind the frames: the svg comes before the first item in the world layer.
    const world = container.querySelector('.hq-canvas-world')!;
    expect(world.firstElementChild).toBe(svg);
    expect(label('Continue').getAttribute('data-kind')).toBe('forward');
    expect(label('Start over').getAttribute('data-kind')).toBe('loop');
    expect(within(label('Continue')).getByText('1')).toBeTruthy();
  });

  it('draws nothing when there are no links, and none for ends that are not placed', () => {
    const registry = createProviderRegistry();
    registry.register(sampleProvider());
    const { container } = render(<CanvasView state={createCanvasState(sampleArrangement())} dispatch={() => {}} registry={registry} platform="other"
      links={resolveLinks(sampleArrangement(), [{ id: 'gone', from: end('version-1'), to: end('version-404'), label: 'Nowhere', kind: 'forward' }])} />);
    expect(container.querySelector('svg.hq-canvas-links')).toBeNull();
    expect(screen.queryByText('Nowhere')).toBeNull();
  });

  it('marks the selected link', () => {
    const { container } = setup(undefined, 'back');
    expect(container.querySelector('[data-link-id="back"][data-selected]')).not.toBeNull();
    expect(container.querySelector('[data-link-id="go"][data-selected]')).toBeNull();
    expect(label('Start over').hasAttribute('data-selected')).toBe(true);
  });

  it('selects a link on its own: items are deselected, and nothing else starts a gesture', () => {
    const { dispatch, onSelectLink } = setup();
    dispatch.mockClear(); // the surface reports its size when it mounts
    fireEvent.pointerDown(label('Continue'), { button: 0, pointerId: 1, clientX: 10, clientY: 10 });
    expect(onSelectLink).toHaveBeenCalledWith('go');
    expect(dispatch).toHaveBeenCalledTimes(1);
    expect(dispatch).toHaveBeenCalledWith({ type: 'select', ids: [] });
  });

  it('selects a link by pressing its curve, not only its label', () => {
    const { container, onSelectLink } = setup();
    fireEvent.pointerDown(container.querySelector('[data-link-id="back"] .hq-canvas-link-hit')!, { button: 0, pointerId: 1 });
    expect(onSelectLink).toHaveBeenCalledWith('back');
  });

  it('clears the link when the empty canvas or an item is pressed, and on Escape', () => {
    const { container, onSelectLink } = setup(undefined, 'go');
    const root = container.querySelector<HTMLElement>('.hq-canvas')!;
    Object.assign(root, { setPointerCapture: () => {}, hasPointerCapture: () => true, releasePointerCapture: () => {} });
    fireEvent.pointerDown(root, { button: 0, pointerId: 1 });
    expect(onSelectLink).toHaveBeenLastCalledWith(null);
    onSelectLink.mockClear();
    fireEvent.pointerDown(screen.getByRole('button', { name: 'Home v1' }), { button: 0, pointerId: 1 });
    expect(onSelectLink).toHaveBeenLastCalledWith(null);
    onSelectLink.mockClear();
    fireEvent.keyDown(root, { key: 'Escape' });
    expect(onSelectLink).toHaveBeenCalledWith(null);
  });

  it('hides the labels, not the links, when the board is zoomed far out', () => {
    const zoomed = reduceCanvas(createCanvasState(sampleArrangement()), { type: 'camera', camera: { x: 0, y: 0, zoom: 0.15 } });
    const { container } = setup(zoomed);
    expect(container.querySelectorAll('.hq-canvas-link')).toHaveLength(2);
    expect(screen.queryByText('Continue')).toBeNull();
  });

  it('keeps both directions keyboard-selectable when the gap cannot hold a label', async () => {
    const arrangement = sampleArrangement();
    const close = { ...arrangement, items: arrangement.items.map((item) => item.id === B
      ? { ...item, frame: { ...item.frame, x: 480 } } : item) };
    const state = createCanvasState(close, { camera: { x: 0, y: 0, zoom: 0.48 } });
    const { container, onSelectLink, dispatch } = setup(reduceCanvas(state, { type: 'select', ids: [A] }));
    expect(container.querySelectorAll('.hq-canvas-link-label:not([data-folded])')).toHaveLength(0);
    expect(container.querySelectorAll('.hq-canvas-link-hit')).toHaveLength(2);
    const forward = screen.getByRole('button', { name: 'Onboarding · Continue' });
    const back = screen.getByRole('button', { name: 'Onboarding · Start over' });
    const user = userEvent.setup();
    forward.focus();
    await user.tab();
    expect(document.activeElement).toBe(back);
    dispatch.mockClear();
    await user.keyboard('{Delete}');
    expect(dispatch).not.toHaveBeenCalled();
    await user.keyboard('{Enter}');
    expect(onSelectLink).toHaveBeenCalledTimes(1);
    expect(onSelectLink).toHaveBeenCalledWith('back');
    expect(document.activeElement).toBe(screen.getByRole('application'));
  });

  it('reserves screen space for parallel lanes and restores both labels as they separate', () => {
    const { container, registry, resolved, rerender } = setup(createCanvasState(sampleArrangement(), { camera: { x: 0, y: 0, zoom: 0.45 } }));
    const visible = () => container.querySelectorAll('.hq-canvas-link-label:not([data-folded])');
    expect(visible()).toHaveLength(1);
    rerender(<CanvasView state={createCanvasState(sampleArrangement())} dispatch={() => {}} registry={registry} platform="other" links={resolved} />);
    expect(visible()).toHaveLength(2);
  });
});

describe('the one inspector and links', () => {
  function inspector(selection: readonly string[], selectedId: string | null = null) {
    const { registry, resolved } = setup();
    const arrangement = sampleArrangement();
    const onSelectLink = vi.fn<(id: string | null) => void>();
    const onSelectNode = vi.fn<(id: string) => void>();
    const links: LinkInspection = {
      all: resolved, selected: resolved.find((item) => item.link.id === selectedId) ?? null, titleOf: (id) => id === A ? 'Home v1' : id === B ? 'Home v2' : id,
      onSelectLink, onSelectNode: onSelectNode as LinkInspection['onSelectNode'],
    };
    const model = inspect(arrangement, selection as never, registry);
    cleanup();
    render(<Inspector model={model} selection={selection as never} gridSize={8} gridSnap readOnly={false} hiddenIds={[]} dispatch={() => {}} links={links} />);
    return { onSelectLink, onSelectNode };
  }

  it('lists the links out of and into the selected item, each a button that selects the link', () => {
    const { onSelectLink } = inspector([A]);
    const out = screen.getByRole('list', { name: /Links out \(1\)/ });
    expect(within(out).getByRole('button').textContent).toMatch(/Continue.*to Home v2/u);
    const into = screen.getByRole('list', { name: /Links in \(1\)/ });
    expect(within(into).getByRole('button').textContent).toMatch(/Start over.*from Home v2/u);
    fireEvent.click(within(out).getByRole('button'));
    expect(onSelectLink).toHaveBeenCalledWith('go');
  });

  it('shows a selected link on its own, with its ends and where it is edited', () => {
    const { onSelectNode, onSelectLink } = inspector([], 'back');
    expect(screen.getAllByRole('region', { name: 'Inspector' })).toHaveLength(1);
    expect(screen.getByRole('heading', { name: 'Start over' })).toBeTruthy();
    expect(screen.getByText('Returns to an earlier step')).toBeTruthy();
    expect(screen.getByText('Onboarding')).toBeTruthy();
    expect(screen.getByText(/comes from the saved flow, so it can’t be edited on the board/)).toBeTruthy();
    const ends = within(screen.getByRole('list', { name: 'Link ends' })).getAllByRole('button');
    fireEvent.click(ends[1]!);
    expect(onSelectNode).toHaveBeenCalledWith(A);
    fireEvent.click(screen.getByRole('button', { name: 'Deselect' }));
    expect(onSelectLink).toHaveBeenCalledWith(null);
  });

  it('counts the links when nothing is selected, and has no link sections without any', () => {
    inspector([]);
    expect(screen.getByText('Links').nextElementSibling?.textContent).toBe('2');
    cleanup();
    const registry = createProviderRegistry();
    registry.register(sampleProvider());
    render(<Inspector model={inspect(sampleArrangement(), [A], registry)} selection={[A]} gridSize={8} gridSnap readOnly={false} hiddenIds={[]} dispatch={() => {}} />);
    expect(screen.queryByRole('region', { name: 'Links' })).toBeNull();
  });
});
