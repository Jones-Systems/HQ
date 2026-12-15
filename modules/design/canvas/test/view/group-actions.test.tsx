// @vitest-environment happy-dom
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { setHidden, setLocked } from '../../src/arrangement.ts';
import { arrangementKey, encodeArrangement } from '../../src/codec.ts';
import type { ConnectPort } from '../../src/connect.ts';
import { createFakeStorage, createSequentialIds } from '../../src/fakes.ts';
import { createProviderRegistry } from '../../src/providers.ts';
import { detectPlatform } from '../../src/view/CanvasView.tsx';
import { CanvasWorkspace, type CanvasWorkspaceProps } from '../../src/view/CanvasWorkspace.tsx';
import { A, B, BOARD, CANVAS, PROJECT, VIEWS, sampleArrangement, sampleProvider } from '../fixtures.ts';

afterEach(cleanup);

const mac = detectPlatform() === 'mac';
const mod = mac ? { metaKey: true } : { ctrlKey: true };
const surface = () => screen.getByRole('application');
const strip = () => document.querySelector<HTMLElement>('.hq-canvas-selection-actions');
const action = (name: string) => within(strip()!).getByRole('button', { name });
const group = () => within(surface()).queryByRole('group', { name: 'Artboard Group 2' });

async function mount(options: Pick<CanvasWorkspaceProps, 'flowFromSelection' | 'connect' | 'renderers'> = {},
  arrangement = sampleArrangement(), selection: readonly string[] = [A, B]) {
  const registry = createProviderRegistry();
  const provider = sampleProvider();
  registry.register(provider);
  const props = { projectId: PROJECT, canvasId: CANVAS, registry, ids: createSequentialIds(), ...options,
    session: { selection, focusId: null, camera: { x: 0, y: 0, zoom: 0.5 } } };
  const storage = createFakeStorage({ [arrangementKey(CANVAS)]: encodeArrangement(arrangement) });
  const view = await act(async () => render(<CanvasWorkspace {...props} storage={storage} />));
  if (!screen.queryByRole('group', { name: 'Artboard Desktop' })) {
    await screen.findByRole('group', { name: 'Artboard Desktop' });
  }
  return { ...view, props, provider };
}

it('groups beside Create flow, returns focus to the board and undoes each layout edit in one step', async () => {
  const create = vi.fn();
  await mount({ flowFromSelection: () => ({ create }) });
  expect(action('Create flow').nextElementSibling).toBe(action('Group'));
  expect(action('Group').getAttribute('aria-keyshortcuts')).toBe(mac ? 'Meta+G' : 'Control+G');
  fireEvent.click(action('Group'));
  expect(group()?.dataset.selected).toBe('true');
  expect(document.activeElement).toBe(group());
  expect(action('Create flow').getAttribute('aria-disabled')).toBe('true');
  expect(action('Ungroup').getAttribute('aria-keyshortcuts')).toBe(mac ? 'Meta+Shift+G' : 'Control+Shift+G');
  fireEvent.click(action('Ungroup'));
  expect(group()).toBeNull();
  expect(within(surface()).getAllByRole('button', { pressed: true }).map(node => node.dataset.nodeId)).toEqual([A, B]);
  fireEvent.keyDown(document.activeElement!, { ...mod, key: 'z' });
  expect(group()).not.toBeNull();
  const undo = screen.getByRole('button', { name: 'Undo' });
  fireEvent.click(undo);
  expect(group()).toBeNull();
  expect(undo.getAttribute('aria-disabled')).toBe('true');
  expect(create).not.toHaveBeenCalled();
});

it('keeps the arrangement menu and local edits available when a flow source disappears', async () => {
  const create = vi.fn();
  const { provider } = await mount({ flowFromSelection: () => ({ create }) });
  act(() => provider.update([]));
  const flow = action('Create flow');
  expect(flow.getAttribute('aria-disabled')).toBe('true');
  expect(document.getElementById(flow.getAttribute('aria-describedby')!)?.textContent).toMatch(/unavailable/);
  fireEvent.click(flow);
  const menu = () => {
    fireEvent.click(screen.getByRole('button', { name: 'Align and distribute' }));
    return within(screen.getByRole('dialog', { name: 'Align and distribute' }));
  };
  fireEvent.click(menu().getByRole('button', { name: 'Group in artboard' }));
  expect(group()?.dataset.selected).toBe('true');
  fireEvent.click(menu().getByRole('button', { name: 'Ungroup' }));
  fireEvent.click(action('Group'));
  expect(group()?.dataset.selected).toBe('true');
  expect(create).not.toHaveBeenCalled();
});

it('leaves modified or unrelated keystrokes and embedded fields alone', async () => {
  await mount({ renderers: { [VIEWS]: (_, item) => item.id === A ? <div contentEditable aria-label="Draft" role="textbox" /> : null } });
  const native = (target: HTMLElement, init: KeyboardEventInit) => {
    expect(fireEvent.keyDown(target, { key: 'g', cancelable: true, ...init })).toBe(true);
  };
  native(screen.getByRole('textbox', { name: 'Draft' }), mod);
  native(surface(), mac ? { ctrlKey: true } : { metaKey: true });
  native(surface(), { metaKey: true, ctrlKey: true });
  native(surface(), { ...mod, altKey: true });
  native(surface(), { ctrlKey: true, shiftKey: true, key: 'C' });
  native(surface(), { metaKey: true, shiftKey: true, key: 'C' });
  fireEvent.keyDown(surface(), { ...mod, key: 'g', repeat: true });
  expect(group()).toBeNull();
  fireEvent.keyDown(surface(), { ...mod, key: 'g' });
  expect(group()?.dataset.selected).toBe('true');
  native(screen.getByRole('textbox', { name: 'Artboard name' }), { ...mod, shiftKey: true });
  fireEvent.keyDown(group()!, { ...mod, key: 'G', shiftKey: true });
  expect(group()).toBeNull();
  expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Home v1' }));
});

it('retires a pressed action when the selection changes, during gestures and while linking', async () => {
  const link = vi.fn<ConnectPort['link']>();
  await mount({ connect: { canConnect: () => true, link } });
  const stale = action('Group');
  fireEvent.pointerDown(stale, { button: 0, pointerId: 1 });
  const third = screen.getByRole('button', { name: 'Pricing v7' });
  act(() => third.focus());
  fireEvent.keyDown(third, { key: 'Enter', shiftKey: true });
  expect(action('Group')).not.toBe(stale);
  fireEvent.click(stale);
  fireEvent.pointerDown(third, { button: 0, pointerId: 2, clientX: 30, clientY: 40 });
  expect(strip()).toBeNull();
  fireEvent.pointerCancel(surface(), { pointerId: 2 });
  expect(action('Group')).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: 'Link screens' }));
  expect(strip()).toBeNull();
  fireEvent.keyDown(surface(), { ...mod, key: 'g' });
  expect(group()).toBeNull();
  expect(link).not.toHaveBeenCalled();
});

it.each([
  { reason: 'locked item', arrangement: setLocked(sampleArrangement(), [A], true), selection: [A, B] },
  { reason: 'hidden item', arrangement: setHidden(sampleArrangement(), [B], true), selection: [A, B] },
  { reason: 'mixed roots', arrangement: sampleArrangement(), selection: [BOARD, B] },
  { reason: 'locked artboard', arrangement: setLocked(sampleArrangement(), [BOARD], true), selection: [BOARD] },
  { reason: 'empty artboard', arrangement: { ...sampleArrangement(), items: [] }, selection: [BOARD] },
])('withholds incompatible actions for $reason', async ({ arrangement, selection }) => {
  await mount({}, arrangement, selection);
  expect(strip()).toBeNull();
});

it('drops the prior selection actions on a read-only document', async () => {
  const { props, rerender } = await mount();
  const old = action('Group');
  const storage = createFakeStorage({ [arrangementKey(CANVAS)]: '{"schema":"hq.design.canvas-arrangement/v2"}' });
  rerender(<CanvasWorkspace {...props} storage={storage} />);
  await screen.findByText('Read-only');
  expect(strip()).toBeNull();
  fireEvent.click(old);
  fireEvent.keyDown(surface(), { ...mod, key: 'g' });
  expect(screen.getByRole('button', { name: 'Undo' }).getAttribute('aria-disabled')).toBe('true');
  expect(storage.writes).toEqual([]);
});
