// @vitest-environment happy-dom
import { afterEach, describe, expect, it } from 'vitest';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { createLoadCache } from '../../../app/compose/canvas-load-cache.ts';
import { createCanvasRenderers } from '../../../app/compose/canvas-renderers.tsx';
import { COMPONENTS_PROVIDER_ID } from '../../../components/src/review/canvas-provider.ts';
import { addArtboard, addPlacement, emptyArrangement } from '../../src/arrangement.ts';
import { arrangementKey, encodeArrangement } from '../../src/codec.ts';
import { artboardId } from '../../src/contract.ts';
import { createCanvasState, reduceCanvas } from '../../src/controller.ts';
import { createFakeProvider, createFakeStorage, createSequentialIds } from '../../src/fakes.ts';
import { createProviderRegistry } from '../../src/providers.ts';
import { CanvasView } from '../../src/view/CanvasView.tsx';
import { CanvasWorkspace } from '../../src/view/CanvasWorkspace.tsx';
import { A, BOARD, CANVAS, PROJECT, rect } from '../fixtures.ts';

afterEach(cleanup);

const title = 'Shop action r1 · Product detail (sample)';

function componentBoard() {
  const registry = createProviderRegistry();
  const provider = createFakeProvider(COMPONENTS_PROVIDER_ID, 'Components', [
    { entityId: 'action', revision: 'r1', title, kind: 'component-variant', provenance: 'component-sandbox', size: { width: 240, height: 120 } },
  ]);
  registry.register(provider);
  const renderers = createCanvasRenderers({
    captures: createLoadCache(async () => null),
    flows: createLoadCache(async () => ({ title: '', steps: 0 })),
    surface: () => { throw new Error('A component has no captured pixels'); },
  });
  let board = addArtboard(emptyArrangement(CANVAS, PROJECT), { id: BOARD, name: 'Desktop', frame: rect(40, 40, 2320, 400) });
  board = addArtboard(board, { id: artboardId('mobile'), name: 'Mobile', frame: rect(40, 500, 2320, 620) });
  board = addPlacement(board, { id: A, ref: { providerId: provider.id, entityId: 'action', revision: 'r1' }, frame: rect(1880, 80, 440, 300) });
  return { board, registry, renderers };
}

describe('component frames on a fitted board', () => {
  it.each([
    { width: 694, height: 298, detail: 'true', caption: false }, // The reflow viewport leaves 56.1px for the tile.
    { width: 694, height: 144, detail: 'tiny', caption: false },
    { width: 1208, height: 744, detail: 'true', caption: true },
  ])('keeps a symbol in the body and only a collision-free title outside at $width × $height', ({ width, height, detail, caption }) => {
    const { board, registry, renderers } = componentBoard();
    const state = reduceCanvas(createCanvasState(board, { viewport: { width, height } }), { type: 'fit', target: 'all' });
    const { container } = render(<CanvasView state={state} dispatch={() => {}} platform="other" registry={registry} renderers={renderers} />);
    const tile = screen.getByRole('button', { name: title });
    expect(tile.title).toBe(title);
    expect(tile.querySelector('.hq-canvas-card')?.getAttribute('data-compact')).toBe(detail);
    expect(tile.querySelector('.hq-canvas-card-body svg.hq-canvas-component-mark')).not.toBeNull();
    expect(tile.textContent).toBe('');
    expect(container.querySelector(`[data-label-for="${A}"]`)?.textContent).toBe(caption ? title : undefined);
  });

  it('reveals the title on keyboard focus and keeps inspection and inline naming on the same frame', async () => {
    const { board, registry, renderers } = componentBoard();
    const storage = createFakeStorage({ [arrangementKey(CANVAS)]: encodeArrangement(board) });
    const { container } = render(<CanvasWorkspace projectId={PROJECT} canvasId={CANVAS} storage={storage} ids={createSequentialIds()}
      registry={registry} renderers={renderers} session={{ camera: { x: 0, y: 0, zoom: 0.04 }, selection: [], focusId: A }} />);
    const tile = await screen.findByRole('button', { name: title });
    expect(tile.tabIndex).toBe(0);
    act(() => tile.focus());
    expect(container.querySelector('.hq-canvas-readout')?.textContent).toBe(title);
    fireEvent.keyDown(tile, { key: 'Enter' });
    expect(tile.getAttribute('aria-pressed')).toBe('true');
    fireEvent.keyDown(tile, { key: '@', code: 'Digit2', shiftKey: true });
    expect(tile.querySelector('.hq-canvas-caption strong')?.textContent).toBe(title);
    expect(tile.querySelector('.hq-canvas-caption span')?.textContent).toBe('Component variant · 240×120 · Component sandbox');
    fireEvent.keyDown(tile, { key: 'F2' });
    const input = screen.getByRole<HTMLInputElement>('textbox', { name: 'Rename frame' });
    expect(input.value).toBe(title);
    fireEvent.keyDown(input, { key: 'Escape' });
    expect(document.activeElement).toBe(tile);
    expect(container.querySelector('.hq-canvas-status')?.getAttribute('data-status')).toBe('saved');
  });
});
