// @vitest-environment happy-dom
/** One inspector: hosted in the Design chrome, the canvas draws it into the chrome's slot; on its own it keeps its panel. */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import { createFakeStorage } from '../../src/fakes.ts';
import { createProviderRegistry } from '../../src/providers.ts';
import { InspectorSlotContext, type InspectorSlot } from '../../../ui/src/inspector-slot.tsx';
import { CanvasWorkspace } from '../../src/view/CanvasWorkspace.tsx';
import { CANVAS, PROJECT, sampleProvider } from '../fixtures.ts';

afterEach(() => { cleanup(); document.body.replaceChildren(); vi.restoreAllMocks(); });

function mount(slot: InspectorSlot | undefined) {
  const registry = createProviderRegistry();
  registry.register(sampleProvider());
  let counter = 0;
  const ids = { next: (kind: 'item' | 'artboard') => `${kind}-${(counter += 1)}` };
  const workspace = <CanvasWorkspace projectId={PROJECT} canvasId={CANVAS} storage={createFakeStorage()} registry={registry} ids={ids as never} />;
  return render(slot === undefined ? workspace : <InspectorSlotContext.Provider value={slot}>{workspace}</InspectorSlotContext.Provider>);
}
const loaded = () => waitFor(() => expect(screen.getByRole('toolbar', { name: 'Canvas tools' })).toBeTruthy());

describe('the canvas inspector and the chrome', () => {
  it('draws into the chrome\'s slot, named for the selection, and tells the chrome the slot is in use', async () => {
    const host = document.body.appendChild(document.createElement('div'));
    const release = vi.fn();
    const claim = vi.fn(() => release);
    const view = mount({ element: host, claim });
    await loaded();
    expect(within(host).getByRole('region', { name: 'Selection' })).toBeTruthy();
    expect(within(host).getByRole('heading', { name: 'Canvas' })).toBeTruthy();
    expect(view.container.querySelector('[data-secondary-panel="canvas-inspector"]'), 'no second panel beside the surface').toBeNull();
    expect(claim).toHaveBeenCalledTimes(1);
    view.unmount();
    expect(release).toHaveBeenCalledTimes(1);
  });

  it('draws no inspector while the chrome\'s is hidden, rather than opening a second one', async () => {
    const view = mount({ element: null, claim: () => () => undefined });
    await loaded();
    expect(screen.queryByRole('heading', { name: 'Canvas' })).toBeNull();
    expect(view.container.querySelector('[data-secondary-panel="canvas-inspector"]')).toBeNull();
  });

  it('on its own, keeps the panel beside the surface', async () => {
    const view = mount(undefined);
    await loaded();
    expect(view.container.querySelector('[data-secondary-panel="canvas-inspector"]')).not.toBeNull();
    expect(screen.getByRole('region', { name: 'Inspector' })).toBeTruthy();
  });
});
