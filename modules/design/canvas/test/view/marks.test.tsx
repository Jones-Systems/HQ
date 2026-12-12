// @vitest-environment happy-dom
/**
 * Beads and stubs on the board: step numbers above a card's corner and short marked ends for links that do not reach
 * another card. Both are chrome beside the capture, never over it, and neither is stored.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { createCanvasState, visibleArrangement, type CanvasAction } from '../../src/controller.ts';
import type { NavigationBead } from '../../src/connect.ts';
import { resolveBeads, resolveLinks, resolveStubs, type CanvasBead, type CanvasLink, type CanvasStub } from '../../src/links.ts';
import { createProviderRegistry } from '../../src/providers.ts';
import { CanvasView } from '../../src/view/CanvasView.tsx';
import { VIEWS, sampleArrangement, sampleProvider } from '../fixtures.ts';

afterEach(() => { cleanup(); vi.restoreAllMocks(); });

const end = (revision: string) => ({ providerId: String(VIEWS), revision });
const bead = (group: string, step: number, revision = 'version-1'): CanvasBead => ({ end: end(revision), group, step, total: 6 });

function setup(options: { beads?: readonly CanvasBead[]; stubs?: readonly CanvasStub[]; links?: readonly CanvasLink[]; zoom?: number; focus?: string }) {
  const registry = createProviderRegistry();
  registry.register(sampleProvider());
  const state = createCanvasState(sampleArrangement(), options.zoom === undefined ? {} : { camera: { x: 0, y: 0, zoom: options.zoom } });
  const arrangement = visibleArrangement(state);
  const links = options.links ?? [];
  const view = render(<CanvasView state={state} dispatch={vi.fn<(action: CanvasAction) => void>()} registry={registry} platform="other"
    links={resolveLinks(arrangement, links)} beads={resolveBeads(arrangement, options.beads ?? [])} stubs={resolveStubs(arrangement, options.stubs ?? [], links)}
    focus={options.focus ? { flow: options.focus, inside: new Set(['item-a']) } : undefined} />);
  return view;
}

describe('beads', () => {
  it('shows the step number above the card’s corner with an accessible name that says the flow and the step', () => {
    const { container } = setup({ beads: [bead('Checkout', 6)] });
    const row = container.querySelector('.hq-canvas-beads')!;
    const chip = screen.getByRole('img', { name: 'Checkout, step 6 of 6' });
    expect(row.contains(chip)).toBe(true);
    expect(chip.textContent).toBe('6');
    expect(row.getAttribute('style')).toMatch(/left: \d+px/);
  });

  it('keeps beads out of the capture: a sibling of the card, never inside it', () => {
    const { container } = setup({ beads: [bead('Checkout', 1)] });
    expect(container.querySelector('[data-node-id] .hq-canvas-bead')).toBeNull();
    expect(container.querySelector('[data-hq-content] .hq-canvas-bead')).toBeNull();
  });

  it('names the true start, shows unvisited without a number and keeps a focused membership out of the overflow', () => {
    const beads: NavigationBead[] = [
      { ...bead('Checkout', 0), flow: 'checkout', screen: 'orphan', visit: 'unvisited' },
      { ...bead('Onboarding', 2), flow: 'onboarding', visit: 'reached' },
      { ...bead('Checkout', 4), flow: 'second-checkout', visit: 'reached' },
      { ...bead('Returns', 1), flow: 'returns', visit: 'start' },
    ];
    const { container } = setup({ beads, focus: 'returns' });
    const first = container.querySelector('.hq-canvas-bead')!;
    expect(first.getAttribute('data-flow-id')).toBe('returns');
    expect(first.textContent).toContain('Start 1');
    expect(first.getAttribute('aria-label')).toBe('Returns, start, step 1 of 6');
    const orphan = screen.getByRole('img', { name: 'Checkout, unvisited from start' });
    expect(orphan.textContent).toContain('Unvisited');
    expect(orphan.textContent).not.toContain('0');
    expect(orphan.getAttribute('data-visit')).toBe('unvisited');
    expect(screen.getByRole('img', { name: 'Also in Checkout, step 4 of 6' }).textContent).toBe('+1');
  });

  it('shows at most three and then "+N", whose name lists the rest', () => {
    setup({ beads: ['A', 'B', 'C', 'D', 'E'].map((group, at) => bead(group, at + 1)) });
    expect(screen.getAllByRole('img', { name: /^[A-C], step \d of 6$/u })).toHaveLength(3);
    const more = screen.getByRole('img', { name: /^Also in/u });
    expect(more.textContent).toBe('+2');
    expect(more.getAttribute('aria-label')).toMatch(/D, step 4 of 6; E, step 5 of 6/u);
  });

  it('draws nothing for a card that no flow has a step for', () => {
    const { container } = setup({ beads: [bead('Checkout', 1, 'version-404')] });
    expect(container.querySelector('.hq-canvas-beads')).toBeNull();
  });
});

describe('stubs', () => {
  const stubs: readonly CanvasStub[] = [
    { id: 's-back', from: end('version-1'), kind: 'back', label: '↶ Back', detail: 'Back', group: 'Checkout' },
    { id: 's-exit', from: end('version-1'), kind: 'exit', label: 'Leaves the flow · example.com' },
    { id: 's-broken', from: end('version-2'), kind: 'broken', label: 'No screen', group: 'Checkout' },
  ];

  it('draws a line and a pill for each, told apart by kind and by words', () => {
    const { container } = setup({ stubs });
    expect([...container.querySelectorAll('.hq-canvas-stub')].map((group) => group.getAttribute('data-kind'))).toEqual(['back', 'exit', 'broken']);
    expect(screen.getByText('↶ Back')).toBeTruthy();
    expect(screen.getByText('Leaves the flow · example.com')).toBeTruthy();
    expect(screen.getByText('No screen')).toBeTruthy();
    expect(container.querySelector('[data-stub-id="s-broken"] i')?.textContent).toBe('⚠');
  });

  it('draws a link to a screen that is not on the board as a stub that says so', () => {
    const missing: CanvasLink = { id: 'go', from: end('version-1'), to: end('version-404'), label: 'Confirmation', kind: 'forward', group: 'Checkout' };
    const { container } = setup({ links: [missing] });
    expect(screen.getByText('Confirmation · not on board')).toBeTruthy();
    expect(container.querySelector('.hq-canvas-stub[data-kind="unplaced"]')).not.toBeNull();
    expect(container.querySelectorAll('.hq-canvas-link')).toHaveLength(0);
  });

  it('opens the flow from a pill that has one, without starting a gesture on the board', () => {
    const open = vi.fn();
    const dispatch = vi.fn<(action: CanvasAction) => void>();
    const registry = createProviderRegistry();
    registry.register(sampleProvider());
    const state = createCanvasState(sampleArrangement());
    const arrangement = visibleArrangement(state);
    render(<CanvasView state={state} dispatch={dispatch} registry={registry} platform="other" stubs={resolveStubs(arrangement, [{ ...stubs[2]!, open }], [])} />);
    dispatch.mockClear();
    const pill = screen.getByRole('button', { name: /No screen/u });
    fireEvent.pointerDown(pill, { button: 0, pointerId: 1 });
    expect(dispatch).not.toHaveBeenCalled();
    fireEvent.click(pill);
    expect(open).toHaveBeenCalledTimes(1);
    expect(pill.getAttribute('title')).toMatch(/Open the flow/u);
  });

  it('keeps only the mark on a zoomed-out board, with the words as its name, so pills do not pile onto the next card', () => {
    const { container } = setup({ stubs, zoom: 0.3 });
    expect(screen.queryByText('Leaves the flow · example.com')).toBeNull();
    const broken = container.querySelector('.hq-canvas-stub-pill[data-stub-id="s-broken"]')!;
    expect(broken.getAttribute('data-compact')).toBe('true');
    expect(broken.textContent).toBe('⚠');
    expect(screen.getByRole('img', { name: 'Leaves the flow · example.com' }).textContent).toBe('↗');
    expect(screen.getByRole('img', { name: '↶ Back' }).textContent).toBe('↶');
    const positions = [...container.querySelectorAll<HTMLElement>('.hq-canvas-stub-pill')].map((pill) => parseFloat(pill.style.top));
    expect((positions[1]! - positions[0]!) * 0.3).toBeGreaterThanOrEqual(24);
  });

  it('keeps the lines in the layer behind the cards', () => {
    const { container } = setup({ stubs });
    const world = container.querySelector('.hq-canvas-world')!;
    expect(world.firstElementChild).toBe(container.querySelector('svg.hq-canvas-links'));
    expect(container.querySelector('svg.hq-canvas-links .hq-canvas-stub')).not.toBeNull();
  });
});
