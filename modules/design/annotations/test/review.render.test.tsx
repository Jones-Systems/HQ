// @vitest-environment happy-dom
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AnnotationController, loadAnnotations } from '../src/controller.ts';
import { FakeClipboard, MemoryAnnotationStore, SequentialIds } from '../src/fakes.ts';
import { AnnotationsPanel } from '../src/ui/AnnotationsPanel.tsx';
import { V1, frame } from './fixtures.ts';

afterEach(() => { cleanup(); vi.restoreAllMocks(); });

async function mount(unavailable?: string) {
  const store = new MemoryAnnotationStore();
  const controller = new AnnotationController(await loadAnnotations(store, V1), {
    store, ids: new SequentialIds(), clipboard: new FakeClipboard(),
  });
  const source = frame({ viewport: { w: 1280, h: 800, dpr: 2 } });
  controller.setFrame(source);
  render(<AnnotationsPanel controller={controller} sourceFrame={source} overlayFrame={{ ...source, zoom: 0.5 }}
    unavailable={unavailable} durable />);
  const marks = () => controller.snapshot.editor.document.annotations;
  const flush = async () => { await act(async () => { await controller.save(); }); };
  return { controller, store, marks, flush };
}

const button = (name: string) => screen.getByRole('button', { name });
const overlay = () => screen.getByTestId('annotation-overlay');
const pointer = (clientX: number, clientY: number) => ({ button: 0, pointerId: 5, clientX, clientY });

describe('review input on a synthetic screen', () => {
  it('anchors the release sample at half zoom, edits a note, drags the badge and resizes from a corner', async () => {
    const { marks, store, flush } = await mount();
    const svg = overlay();
    // This is a deterministic input projection, not a browser layout test.
    vi.spyOn(svg, 'getBoundingClientRect').mockReturnValue(new DOMRect(100, 50, 640, 400));
    expect(button('Comment').getAttribute('aria-pressed')).toBe('true');
    fireEvent.pointerDown(svg, pointer(200, 150));
    fireEvent.pointerUp(svg, pointer(200, 150));
    expect(marks()[0]?.anchor.target).toEqual({ kind: 'region', rect: { x: 200, y: 200, width: 0, height: 0 } });
    const note = screen.getByLabelText('Note for A');
    expect(document.activeElement).toBe(note);
    fireEvent.change(note, { target: { value: 'Adjust the title' } });
    fireEvent.blur(note);
    fireEvent.pointerDown(svg.querySelector('[data-mark-badge]')!, pointer(210, 140));
    fireEvent.pointerUp(svg, pointer(220, 160));
    expect(marks()[0]?.anchor.target).toEqual({ kind: 'region', rect: { x: 220, y: 240, width: 0, height: 0 } });
    fireEvent.pointerDown(svg, pointer(350, 250));
    fireEvent.pointerMove(svg, pointer(340, 220));
    fireEvent.pointerUp(svg, pointer(260, 200));
    expect(marks()[1]?.anchor.target).toEqual({ kind: 'region', rect: { x: 320, y: 300, width: 180, height: 100 } });
    fireEvent.pointerDown(svg.querySelector('[data-handle="se"]')!, pointer(350, 250));
    fireEvent.pointerUp(svg, pointer(900, 550));
    expect(marks()[1]?.anchor.target).toEqual({ kind: 'region', rect: { x: 320, y: 300, width: 960, height: 500 } });
    fireEvent.click(button('Undo'));
    expect(marks()[1]?.anchor.target).toEqual({ kind: 'region', rect: { x: 320, y: 300, width: 180, height: 100 } });
    fireEvent.click(button('Redo'));
    await flush();
    const reopened = (await loadAnnotations(store, V1)).document;
    expect(reopened.annotations).toEqual(marks());
    expect(reopened.annotations[0]?.note).toBe('Adjust the title');
  });

  it('cancels interrupted gestures and supports keyboard placement, editable coordinates, nudging and deletion', async () => {
    const { marks, flush } = await mount();
    const stage = screen.getByRole('group', { name: 'Mark capture' });
    fireEvent.pointerDown(overlay(), pointer(10, 20));
    fireEvent.pointerCancel(overlay(), pointer(12, 22));
    fireEvent.pointerUp(overlay(), pointer(50, 60));
    expect(marks()).toHaveLength(0);
    fireEvent.pointerDown(overlay(), pointer(10, 20));
    fireEvent.keyDown(stage, { key: 'Escape' });
    fireEvent.pointerUp(overlay(), pointer(12, 22));
    expect(marks()).toHaveLength(0);
    fireEvent.keyDown(stage, { key: 'l' });
    fireEvent.keyDown(stage, { key: 'ArrowRight', shiftKey: true });
    fireEvent.keyDown(stage, { key: 'Enter' });
    expect(marks()[0]?.anchor.target).toEqual({ kind: 'region', rect: { x: 650, y: 400, width: 0, height: 0 } });
    fireEvent.change(screen.getByLabelText('Note for A'), { target: { value: 'New copy' } });
    expect(overlay().textContent).toContain('New copy');
    const x = screen.getByLabelText('Position X');
    fireEvent.change(x, { target: { value: '123.25' } });
    fireEvent.blur(x);
    fireEvent.keyDown(stage, { key: 'ArrowDown' });
    expect(marks()[0]?.anchor.target).toEqual({ kind: 'region', rect: { x: 123.25, y: 401, width: 0, height: 0 } });
    fireEvent.keyDown(stage, { key: 'Delete' });
    expect(marks()).toHaveLength(0);
    fireEvent.keyDown(stage, { key: 'z', ctrlKey: true });
    expect(marks()[0]?.note).toBe('New copy');
    fireEvent.keyDown(stage, { key: 'z', metaKey: true, shiftKey: true });
    expect(marks()).toHaveLength(0);
    await flush();
  });

  it('does not draw over missing bytes, offer static Pick/Cite or report a fake clipboard write as a copy', async () => {
    const { marks, store } = await mount('Capture unavailable');
    expect(screen.queryByTestId('annotation-overlay')).toBeNull();
    for (const name of ['Comment', 'Pick element', 'Cite text']) expect(button(name).hasAttribute('disabled')).toBe(true);
    fireEvent.keyDown(screen.getByRole('group', { name: 'Mark capture' }), { key: 'Enter' });
    expect(marks()).toHaveLength(0);
    expect(store.saves).toBe(0);
    fireEvent.click(button('Copy'));
    await waitFor(() => expect(screen.getByLabelText('Annotation export')).toBeTruthy());
    expect(screen.queryByText('Annotations copied')).toBeNull();
  });

  it('erases the badge that was hit, even when two marks overlap', async () => {
    const { marks, flush } = await mount();
    for (let index = 0; index < 2; index++) {
      fireEvent.pointerDown(overlay(), pointer(40, 70));
      fireEvent.pointerUp(overlay(), pointer(40, 70));
    }
    fireEvent.click(button('Eraser'));
    fireEvent.pointerDown(overlay().querySelector('[data-letter="B"] [data-mark-badge]')!, pointer(53, 57));
    fireEvent.pointerUp(overlay(), pointer(53, 57));
    expect(marks().map((mark) => mark.letter)).toEqual(['A']);
    fireEvent.click(button('Undo'));
    expect(marks().map((mark) => mark.letter)).toEqual(['A', 'B']);
    await flush();
  });
});
