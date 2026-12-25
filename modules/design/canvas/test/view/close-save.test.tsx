// @vitest-environment happy-dom
import { afterEach, expect, it } from 'vitest';
import { act, cleanup, fireEvent, render, waitFor } from '@testing-library/react';
import { arrangementKey, encodeArrangement } from '../../src/codec.ts';
import { createFakeStorage } from '../../src/fakes.ts';
import { createProviderRegistry } from '../../src/providers.ts';
import { CanvasWorkspace } from '../../src/view/CanvasWorkspace.tsx';
import { A, CANVAS, PROJECT, sampleArrangement, sampleProvider } from '../fixtures.ts';

afterEach(() => { cleanup(); document.body.replaceChildren(); });

it.each([['waiting out the delay', false], ['closing the window at once', true]])('writes the last edit after %s', async (_name, closing) => {
  const registry = createProviderRegistry();
  registry.register(sampleProvider());
  const storage = createFakeStorage({ [arrangementKey(CANVAS)]: encodeArrangement(sampleArrangement()) });
  render(<CanvasWorkspace projectId={PROJECT} canvasId={CANVAS} storage={storage} registry={registry} ids={{ next: (kind: string) => `${kind}-1` } as never} />);
  const card = () => document.querySelector<HTMLElement>(`[data-node-id="${A}"]`)!;
  await waitFor(() => expect(card()).not.toBeNull());
  act(() => card().focus());
  fireEvent.keyDown(card(), { key: 'Enter' });
  fireEvent.keyDown(card(), { key: 'ArrowRight', code: 'ArrowRight' });
  expect(card().style.left).toBe('41px');
  if (closing) window.dispatchEvent(new Event('pagehide'));
  await act(async () => { await new Promise((resolve) => setTimeout(resolve, closing ? 20 : 500)); });
  expect(storage.writes).toHaveLength(1);
});
