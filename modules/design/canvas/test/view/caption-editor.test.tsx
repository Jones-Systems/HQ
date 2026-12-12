// @vitest-environment happy-dom
import { useCallback, useReducer } from 'react';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { ConnectView } from '../../src/connect.ts';
import { createCanvasState, reduceCanvas, type CanvasAction, type CanvasState } from '../../src/controller.ts';
import { MAX_ZOOM, MIN_ZOOM } from '../../src/geometry.ts';
import { createProviderRegistry } from '../../src/providers.ts';
import { CanvasView } from '../../src/view/CanvasView.tsx';
import { A, B, BOARD, rect, sampleArrangement, sampleProvider } from '../fixtures.ts';

afterEach(cleanup);

const board = () => screen.getByRole('application');
const node = (id: string) => board().querySelector<HTMLElement>(`[data-node-id="${id}"]`)!;
const caption = (id: string) => board().querySelector<HTMLElement>(`[data-label-for="${id}"]`);
const field = () => screen.getByRole<HTMLInputElement>('textbox', { name: 'Rename frame' });
const editor = () => board().querySelector<HTMLElement>('.hq-canvas-rename')!;
const key = (target: HTMLElement, key: string) => fireEvent.keyDown(target, { key });

function mount(options: Parameters<typeof createCanvasState>[1] = {}, arrangement = sampleArrangement(), connect?: ConnectView) {
  const registry = createProviderRegistry();
  registry.register(sampleProvider());
  const renamed = vi.fn();
  const focused = vi.fn();
  const initial: CanvasState = { ...createCanvasState(arrangement, options), selection: [A], focusId: A };
  function Board() {
    const [state, dispatch] = useReducer(reduceCanvas, initial);
    const send = useCallback((action: CanvasAction) => {
      if (action.type === 'edit' && action.edit.kind === 'rename') renamed(action.edit.id, action.edit.name);
      dispatch(action);
    }, []);
    return <div onFocus={(event) => focused(event.target.getAttribute('aria-label'))}>
      <CanvasView state={state} dispatch={send} registry={registry} platform="other" connect={connect} />
      <button type="button">Next control</button>
    </div>;
  }
  render(<Board />);
  return { renamed, focused };
}

describe('direct caption editing', () => {
  it('edits in the full caption strip, commits once and returns focus with the new accessible name', () => {
    const { renamed, focused } = mount();
    fireEvent.doubleClick(node(A).querySelector('.hq-canvas-caption strong')!);
    const input = field();
    expect(document.activeElement).toBe(input);
    expect(input.selectionEnd).toBe(input.value.length);
    expect(editor().closest('.hq-canvas-world')).toBeNull();
    const { top, height } = editor().style;
    expect(parseFloat(top)).toBeGreaterThanOrEqual(240 - 42);
    expect(parseFloat(top) + parseFloat(height)).toBeLessThanOrEqual(240);
    fireEvent.pointerDown(input, { button: 0, pointerId: 2 });
    expect(board().hasAttribute('data-gesture')).toBe(false);
    fireEvent.change(input, { target: { value: '  Welcome  ' } });
    fireEvent.keyDown(input, { key: 'Enter', isComposing: true });
    expect(renamed).not.toHaveBeenCalled();
    key(input, 'Enter');
    expect(renamed.mock.calls).toEqual([[A, 'Welcome']]);
    expect(document.activeElement).toBe(node(A));
    expect(focused).toHaveBeenLastCalledWith('Welcome');
    key(node(A), 'F2');
    fireEvent.change(field(), { target: { value: 'Discard' } });
    key(field(), 'Escape');
    expect(renamed).toHaveBeenCalledTimes(1);
    expect(document.activeElement).toBe(node(A));
  });

  it('clears an override once on blur without stealing focus back from the next control', () => {
    const sample = sampleArrangement();
    const items = sample.items.map((item) => item.id === A ? { ...item, label: 'Custom title' } : item);
    const { renamed } = mount({}, { ...sample, items });
    key(node(A), 'F2');
    fireEvent.change(field(), { target: { value: '   ' } });
    const next = screen.getByRole('button', { name: 'Next control' });
    act(() => next.focus());
    expect(document.activeElement).toBe(next);
    expect(node(A).getAttribute('aria-label')).toBe('Home v1');
    expect(renamed.mock.calls).toEqual([[A, '']]);
  });

  it('edits a captured compact caption below its card and saves before a drag on another card', () => {
    const { renamed } = mount({ camera: { x: 0, y: 0, zoom: 0.4 } });
    const tap = { button: 0, pointerId: 1, clientX: 70, clientY: 106 };
    fireEvent.pointerDown(caption(A)!, tap);
    fireEvent.pointerUp(board(), tap);
    fireEvent.doubleClick(board(), tap);
    expect(editor().style.left).toBe('16px');
    expect(parseFloat(editor().style.top)).toBeGreaterThanOrEqual(96);
    expect(caption(A)).toBeNull();
    fireEvent.change(field(), { target: { value: 'Landing' } });
    const before = node(B).style.left;
    const drag = { ...tap, clientX: 500, clientY: 40 };
    fireEvent.pointerDown(node(B), drag);
    fireEvent.pointerMove(board(), { ...drag, clientX: 540 });
    fireEvent.pointerUp(board(), { ...drag, clientX: 540 });
    fireEvent.doubleClick(board(), drag);
    expect(screen.queryByRole('textbox')).toBeNull();
    expect(node(B).style.left).not.toBe(before);
    expect(node(B).getAttribute('aria-pressed')).toBe('true');
    expect(caption(A)?.textContent).toBe('Landing');
    expect(renamed.mock.calls).toEqual([[A, 'Landing']]);
  });

  it('keeps a suppressed compact title editable without covering the next row', () => {
    const sample = sampleArrangement();
    const items = sample.items.map((item) => item.id === B ? { ...item, frame: rect(40, 250, 320, 200) } : item);
    mount({ camera: { x: 0, y: 0, zoom: 0.4 } }, { ...sample, items });
    expect(caption(A)).toBeNull();
    key(node(A), 'F2');
    expect(field().value).toBe('Home v1');
    const { top, height } = editor().style;
    expect(parseFloat(top)).toBeGreaterThan(16);
    expect(parseFloat(top) + parseFloat(height)).toBeLessThan(100);
    expect(caption(B)?.textContent).toBe('Home v2');
  });

  it.each([MIN_ZOOM, MAX_ZOOM])('clamps the unscaled editor to a narrow board at zoom %s', (zoom) => {
    const viewport = { width: 144, height: 88 };
    mount({ viewport, camera: { x: 36, y: 38, zoom } });
    key(node(A), 'F2');
    const { left, top, width, height } = editor().style;
    expect(parseFloat(left)).toBeGreaterThanOrEqual(0);
    expect(parseFloat(top)).toBeGreaterThanOrEqual(0);
    expect(parseFloat(width)).toBeGreaterThan(120);
    expect(parseFloat(height)).toBeGreaterThanOrEqual(28);
    expect(parseFloat(left) + parseFloat(width)).toBeLessThanOrEqual(viewport.width);
    expect(parseFloat(top) + parseFloat(height)).toBeLessThanOrEqual(viewport.height);
  });

  it('pairs touch taps on a caption and keeps artboard naming above the board', () => {
    mount({ camera: { x: -100, y: -200, zoom: 0.4 } });
    for (const pointerId of [1, 2]) {
      const tap = { button: 0, pointerId, pointerType: 'touch', clientX: 90, clientY: 184 };
      fireEvent.pointerDown(caption(A)!, tap);
      fireEvent.pointerUp(board(), tap);
    }
    expect(document.activeElement).toBe(field());
    key(field(), 'Escape');
    fireEvent.doubleClick(node(BOARD).querySelector('.hq-canvas-artboard-name')!);
    const input = screen.getByRole('textbox', { name: 'Rename artboard' });
    expect(parseFloat(editor().style.top) + parseFloat(editor().style.height)).toBeLessThan(80);
    fireEvent.change(input, { target: { value: '   ' } });
    key(input, 'Enter');
    expect(node(BOARD).getAttribute('aria-label')).toBe('Artboard Desktop');
    expect(document.activeElement).toBe(node(BOARD));
  });

  it('leaves pointer and keyboard control with an armed link tool', () => {
    const connect: ConnectView = {
      armed: true, from: null, target: null, pointer: null, valid: [],
      onPointerStart: () => true, onPointerMove: vi.fn(), onPointerEnd: vi.fn(), onKey: () => false, onCancel: vi.fn(),
    };
    mount({}, sampleArrangement(), connect);
    const tap = { button: 0, pointerId: 1, clientX: 80, clientY: 120 };
    fireEvent.pointerDown(node(A), tap);
    fireEvent.pointerUp(board(), tap);
    fireEvent.doubleClick(board(), tap);
    key(board(), 'F2');
    expect(connect.onPointerEnd).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole('textbox')).toBeNull();
  });
});
