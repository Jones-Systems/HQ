// @vitest-environment happy-dom
/** Inspector fields commit on blur. A press on the board selects something else before the browser moves focus. */
import { afterEach, describe, expect, it } from 'vitest';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { arrangementKey, encodeArrangement } from '../../src/codec.ts';
import { createFakeStorage } from '../../src/fakes.ts';
import { createProviderRegistry } from '../../src/providers.ts';
import { CanvasWorkspace } from '../../src/view/CanvasWorkspace.tsx';
import { A, B, C, CANVAS, PROJECT, sampleArrangement, sampleProvider } from '../fixtures.ts';

afterEach(() => { cleanup(); document.body.replaceChildren(); });

const card = (id: string) => document.querySelector<HTMLElement>(`[data-node-id="${id}"]`)!;
const field = (name: string) => screen.getByLabelText(name) as HTMLInputElement;

/** The browser order for a mouse press: pointerdown, then focus moves (blurring the field), then pointerup. */
function press(id: string) {
  fireEvent.pointerDown(card(id), { button: 0, pointerId: 1, clientX: 5, clientY: 5 });
  act(() => card(id).focus());
  fireEvent.pointerUp(card(id), { button: 0, pointerId: 1, clientX: 5, clientY: 5 });
}
function type(name: string, value: string) {
  act(() => field(name).focus());
  fireEvent.change(field(name), { target: { value } });
}
async function board() {
  const registry = createProviderRegistry();
  registry.register(sampleProvider());
  const storage = createFakeStorage({ [arrangementKey(CANVAS)]: encodeArrangement(sampleArrangement()) });
  render(<CanvasWorkspace projectId={PROJECT} canvasId={CANVAS} storage={storage} registry={registry} ids={{ next: (kind: string) => `${kind}-1` } as never} />);
  await waitFor(() => expect(card(A)).not.toBeNull());
}

describe('an inspector edit followed by a press on another frame', () => {
  it('keeps the typed position', async () => {
    await board();
    press(A);
    type('Y', '300');
    press(B);
    expect(card(A).style.top).toBe('300px');
    expect(card(B).style.top).toBe('40px');
  });

  it('keeps the typed label', async () => {
    await board();
    press(A);
    type('Frame label', 'Renamed');
    press(B);
    expect(document.querySelector(`[data-label-for="${A}"]`)?.textContent).toBe('Renamed');
  });

  it('never applies a value typed for one frame to the next', async () => {
    await board();
    // B and C share X = 1200, so the field's value does not change when the selection does.
    press(B);
    type('X', '1000');
    press(C);
    expect(field('X').value).toBe('1200');
    act(() => field('X').focus());
    act(() => field('X').blur());
    expect(card(C).style.left).toBe('1200px');
  });
});

describe('a number the canvas refuses or rounds', () => {
  it.each(['600', '8.4'])('puts the current grid size back after typing %s', async (typed) => {
    await board();
    const before = field('Grid size').value;
    type('Grid size', typed);
    act(() => field('Grid size').blur());
    expect(before).toBe('8');
    expect(field('Grid size').value).toBe('8');
  });
});
