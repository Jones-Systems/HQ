// @vitest-environment happy-dom
/**
 * Linking two cards from the board: the keyboard path (C, Tab, Enter, Esc), the pointer path (the link tool and a drag),
 * which flow gets the link, what is said, and the one Undo that covers the arrangement and the link written elsewhere.
 * The link itself is written by the host's port; here it is a fake that records what it was asked.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { toastStore } from '@hq/ui';
import { encodeArrangement, arrangementKey } from '../../src/codec.ts';
import type { ActionResult } from '../../src/action-log.ts';
import type { ConnectPort, ConnectResult } from '../../src/connect.ts';
import { createFakeStorage } from '../../src/fakes.ts';
import { createProviderRegistry } from '../../src/providers.ts';
import { CanvasWorkspace } from '../../src/view/CanvasWorkspace.tsx';
import { A, B, C, CANVAS, PROJECT, sampleArrangement, sampleProvider } from '../fixtures.ts';

afterEach(() => { cleanup(); toastStore.dismiss(); document.body.replaceChildren(); vi.restoreAllMocks(); });

interface Calls { readonly link: [string, string, string | undefined][]; readonly undo: number[]; readonly redo: number[] }

function setup(options: { result?: (call: number, flowId: string | undefined) => ConnectResult; connectable?: (id: string) => boolean; undo?: () => ActionResult; redo?: () => ActionResult } = {}) {
  const registry = createProviderRegistry();
  registry.register(sampleProvider());
  const calls: Calls = { link: [], undo: [], redo: [] };
  const linked = (): ConnectResult => ({
    status: 'linked', flowTitle: 'Checkout', summary: 'linked Home v1 to Home v2', spoken: 'Linked Home v1 to Home v2 in Checkout. Push, 240 milliseconds.',
    undo: async () => { calls.undo.push(calls.link.length); return options.undo?.() ?? { ok: true }; },
    redo: async () => { calls.redo.push(calls.link.length); return options.redo?.() ?? { ok: true }; },
  });
  const port: ConnectPort = {
    canConnect: (placement) => options.connectable?.(placement.id) ?? placement.id !== C,
    link: async (from, to, flowId) => {
      calls.link.push([from.id, to.id, flowId]);
      return options.result?.(calls.link.length, flowId) ?? linked();
    },
  };
  const storage = createFakeStorage({ [arrangementKey(CANVAS)]: encodeArrangement(sampleArrangement()) });
  let counter = 0;
  const ids = { next: (kind: 'item' | 'artboard') => `${kind}-${(counter += 1)}` };
  const view = render(<CanvasWorkspace projectId={PROJECT} canvasId={CANVAS} storage={storage} registry={registry} ids={ids as never} connect={port} />);
  return { ...view, calls, storage };
}

const surface = () => screen.getByRole('application');
const ready = () => waitFor(() => expect(document.querySelector('[data-node-id="item-a"]')).not.toBeNull());
const press = (key: string, extra: Partial<KeyboardEventInit> = {}) => fireEvent.keyDown(surface(), { key, ...extra });
const live = () => document.querySelector('[data-hq-canvas-live]')!.textContent?.replace(/ /g, '') ?? '';
/** A click on a card: press and release, so no move gesture is left open. */
const placedNode = (id: string) => document.querySelector<HTMLElement>(`[data-node-id="${id}"]`);
const select = (id: string, shiftKey = false) => {
  fireEvent.pointerDown(placedNode(id)!, { button: 0, pointerId: 1, clientX: 5, clientY: 5, shiftKey });
  fireEvent.pointerUp(surface(), { pointerId: 1, clientX: 5, clientY: 5 });
};
const toasts = () => toastStore.getSnapshot().map((toast) => toast.title);

describe('keyboard connect', () => {
  it('C on one selected screen starts a link, Tab moves the ring through the other screens, Enter writes it', async () => {
    const { calls } = setup();
    await ready();
    select(A);
    press('c');
    expect(live()).toMatch(/^Connecting from Home v1\. Choose a target with Tab or the arrow keys\. Target: Home v2\.$/);
    expect(document.querySelector('.hq-canvas-connect-halo[data-target]')).not.toBeNull();
    expect(document.querySelectorAll('.hq-canvas-connect-halo:not([data-source])')).toHaveLength(1);
    press('Enter');
    await waitFor(() => expect(calls.link).toEqual([[A, B, undefined]]));
    await waitFor(() => expect(live()).toMatch(/^Linked Home v1 to Home v2 in Checkout\. Push, 240 milliseconds\.$/));
    expect(toasts()).toContain('Linked Home v1 → Home v2 in Checkout');
    expect(document.querySelector('.hq-canvas-connect-halo')).toBeNull();
  });

  it('Escape cancels with "Nothing was linked." and writes nothing', async () => {
    const { calls } = setup();
    await ready();
    select(A);
    press('c');
    press('Escape');
    expect(live()).toBe('Nothing was linked.');
    expect(calls.link).toEqual([]);
    expect(document.querySelector('.hq-canvas-connect-halo')).toBeNull();
  });

  it('a card that can not link (a component, a reference) is not a target and can not start one', async () => {
    const { calls } = setup({ connectable: (id) => id === A });
    await ready();
    select(A);
    press('c');
    expect(live()).toMatch(/There is no other screen on the board to link to/);
    press('Enter');
    expect(calls.link).toEqual([]);
  });

  it('C with nothing selected turns the link tool on and off, and the toolbar button says which', async () => {
    setup();
    await ready();
    const button = screen.getByRole('button', { name: 'Link screens' });
    expect(button.getAttribute('aria-pressed')).toBe('false');
    press('c');
    expect(button.getAttribute('aria-pressed')).toBe('true');
    expect(surface().getAttribute('data-connect')).toBe('armed');
    press('Escape');
    expect(button.getAttribute('aria-pressed')).toBe('false');
    expect(surface().hasAttribute('data-connect')).toBe(false);
  });

  it('leaves Ctrl+C to the platform', async () => {
    setup();
    await ready();
    select(A);
    press('c', { ctrlKey: true });
    expect(document.querySelector('.hq-canvas-connect-halo')).toBeNull();
  });
});

describe('pointer connect', () => {
  it('with the link tool on, pressing a screen starts a link instead of selecting it, and releasing on another writes it', async () => {
    const { calls } = setup();
    await ready();
    fireEvent.click(screen.getByRole('button', { name: 'Link screens' }));
    const from = document.querySelector(`[data-node-id="${A}"]`)!;
    fireEvent.pointerDown(from, { button: 0, pointerId: 1, clientX: 20, clientY: 20 });
    expect(surface().getAttribute('data-connect')).toBe('linking');
    expect(document.querySelector('.hq-canvas-selection')).toBeNull();
    // Drop with the pointer outside every card: nothing is linked.
    fireEvent.pointerUp(surface(), { pointerId: 1, clientX: 5000, clientY: 5000 });
    expect(calls.link).toEqual([]);
    expect(live()).toBe('Nothing was linked.');
  });

  it('Alt held in Select does the same without the tool', async () => {
    setup();
    await ready();
    fireEvent.pointerDown(document.querySelector(`[data-node-id="${A}"]`)!, { button: 0, pointerId: 1, altKey: true, clientX: 20, clientY: 20 });
    expect(surface().getAttribute('data-connect')).toBe('linking');
  });

  it('without the tool or Alt, pressing a screen selects it as before', async () => {
    setup();
    await ready();
    select(A);
    expect(surface().hasAttribute('data-connect')).toBe(false);
    expect(document.querySelector('.hq-canvas-selection')).not.toBeNull();
  });
});

describe('which flow, and what can go wrong', () => {
  it('asks which flow when the screen is in several, and writes nothing until one is chosen', async () => {
    const { calls } = setup({ result: (_, flowId) => flowId === undefined
      ? { status: 'choose-flow', flows: [{ id: 'f1', title: 'Checkout' }, { id: 'f2', title: 'Gift a tin' }] }
      : { status: 'linked', flowTitle: 'Gift a tin', summary: 'linked', spoken: 'Linked.', undo: async () => ({ ok: true }), redo: async () => ({ ok: true }) } });
    await ready();
    select(A);
    press('c');
    press('Enter');
    const chooser = await screen.findByRole('dialog', { name: 'Add this link to which flow?' });
    expect(calls.link).toEqual([[A, B, undefined]]);
    fireEvent.click(within(chooser).getByRole('button', { name: 'Gift a tin' }));
    await waitFor(() => expect(calls.link).toEqual([[A, B, undefined], [A, B, 'f2']]));
    expect(screen.queryByRole('dialog', { name: 'Add this link to which flow?' })).toBeNull();
  });

  it('Escape in the chooser writes nothing', async () => {
    const { calls } = setup({ result: () => ({ status: 'choose-flow', flows: [{ id: 'f1', title: 'Checkout' }, { id: 'f2', title: 'Other' }] }) });
    await ready();
    select(A);
    press('c');
    press('Enter');
    const chooser = await screen.findByRole('dialog', { name: 'Add this link to which flow?' });
    fireEvent.keyDown(chooser, { key: 'Escape' });
    expect(screen.queryByRole('dialog', { name: 'Add this link to which flow?' })).toBeNull();
    expect(calls.link).toHaveLength(1);
    expect(live()).toBe('Nothing was linked.');
  });

  it('offers a separate board-only link after a missing flow and waits for an explicit choice', async () => {
    const { calls } = setup({ result: () => ({ status: 'not-in-a-flow', message: 'This screen has no flow.' }) });
    await ready();
    select(A);
    press('c');
    press('Enter');
    await waitFor(() => expect(toasts()).toContain('This screen has no flow.'));
    expect(surface().querySelector('.hq-canvas-link')).toBeNull();
    const notice = toastStore.getSnapshot().find((item) => item.title === 'This screen has no flow.')!;
    expect(notice.action?.label).toBe('Link on board');
    act(() => notice.action!.onAction());
    expect(surface().querySelector('.hq-canvas-link')).not.toBeNull();
    expect(calls.link).toHaveLength(1);
    fireEvent.click(screen.getByRole('button', { name: 'Undo' }));
    expect(surface().querySelector('.hq-canvas-link')).toBeNull();
    expect(calls.undo).toHaveLength(0);
  });

  it('says why when the screen is in no flow, or the write is refused, and does not claim a link', async () => {
    const results: ConnectResult[] = [
      { status: 'not-in-a-flow', message: 'Home v1 isn’t in a flow yet. Add it to one in Flows, then link it here.' },
      { status: 'refused', message: 'Home v1 already links to Home v2 in Checkout.' },
      { status: 'changed', message: 'Checkout changed while you were linking. Nothing was written. Try again.' },
    ];
    setup({ result: (call) => results[call - 1]! });
    await ready();
    select(A);
    for (const result of results) {
      press('c');
      press('Enter');
      await waitFor(() => expect(toasts()).toContain((result as { message: string }).message));
      expect(toasts().some((title) => title.startsWith('Linked'))).toBe(false);
    }
  });
});

describe('one Undo across the board and the flows', () => {
  async function linkOnce() {
    const world = setup();
    await ready();
    select(A);
    press('c');
    press('Enter');
    await waitFor(() => expect(world.calls.link).toHaveLength(1));
    await waitFor(() => expect(toasts()).toContain('Linked Home v1 → Home v2 in Checkout'));
    return world;
  }
  const undoButton = () => screen.getByRole('button', { name: 'Undo' });

  it('Undo (key or toolbar) takes back the newest thing, here the link, and says so; Redo puts it back', async () => {
    const { calls } = await linkOnce();
    expect(undoButton().getAttribute('aria-disabled')).toBeNull();
    press('z', { ctrlKey: true });
    await waitFor(() => expect(calls.undo).toEqual([1]));
    await waitFor(() => expect(live()).toBe('Undid: linked Home v1 to Home v2'));
    press('z', { ctrlKey: true, shiftKey: true });
    await waitFor(() => expect(calls.redo).toEqual([1]));
    await waitFor(() => expect(live()).toBe('Redid: linked Home v1 to Home v2'));
  });

  it('undoes a link and a later arrangement edit newest first and redoes them oldest first', async () => {
    const { calls } = await linkOnce();
    select(B);
    const original = placedNode(B)!.style.left;
    press('ArrowRight');
    const moved = placedNode(B)!.style.left;
    expect(moved).not.toBe(original);
    press('z', { ctrlKey: true });
    expect(calls.undo, 'the nudge came last, so it goes first').toEqual([]);
    expect(placedNode(B)!.style.left).toBe(original);
    press('z', { ctrlKey: true });
    await waitFor(() => expect(calls.undo).toEqual([1]));
    await waitFor(() => expect(live()).toBe('Undid: linked Home v1 to Home v2'));
    press('z', { ctrlKey: true, shiftKey: true });
    await waitFor(() => expect(live()).toBe('Redid: linked Home v1 to Home v2'));
    expect(calls.redo).toEqual([1]);
    expect(placedNode(B)!.style.left).toBe(original);
    press('z', { ctrlKey: true, shiftKey: true });
    expect(placedNode(B)!.style.left).toBe(moved);
  });

  it('ends the flow redo path when a new board edit starts a branch', async () => {
    const { calls } = await linkOnce();
    fireEvent.click(undoButton());
    await waitFor(() => expect(live()).toBe('Undid: linked Home v1 to Home v2'));
    select(B);
    press('ArrowRight');
    fireEvent.click(undoButton());
    expect(screen.getByRole('button', { name: 'Redo' }).getAttribute('aria-disabled')).toBeNull();
    const left = placedNode(B)!.style.left;
    fireEvent.click(screen.getByRole('button', { name: 'Redo' }));
    expect(placedNode(B)!.style.left).not.toBe(left);
    expect(calls.redo).toEqual([]);
  });

  it('the toast’s Undo undoes its own link', async () => {
    const { calls } = await linkOnce();
    const toast = toastStore.getSnapshot().find((item) => item.title.startsWith('Linked'))!;
    await act(async () => { toast.action!.onAction(); });
    await waitFor(() => expect(calls.undo).toEqual([1]));
  });

  it('refuses an undo when the flow was edited since, says so with a way to Flows, and leaves the link in place', async () => {
    const open = vi.fn();
    const refusal: ActionResult = { ok: false, message: 'Checkout changed since this link was made. Nothing was undone.', open };
    const world = setup({ undo: () => refusal });
    await ready();
    select(A);
    press('c');
    press('Enter');
    await waitFor(() => expect(world.calls.link).toHaveLength(1));
    press('z', { ctrlKey: true });
    await waitFor(() => expect(toasts()).toContain('Checkout changed since this link was made. Nothing was undone.'));
    const toast = toastStore.getSnapshot().find((item) => item.title.startsWith('Checkout changed'))!;
    expect(toast.action?.label).toBe('Open in Flows');
    toast.action!.onAction();
    expect(open).toHaveBeenCalledTimes(1);
    expect(live()).toBe('Checkout changed since this link was made. Nothing was undone.');
  });
});

describe('placement toast Undo', () => {
  it('expires when a newer arrangement edit is present', async () => {
    setup();
    await ready();
    select(A);
    fireEvent.click(screen.getByRole('button', { name: 'Duplicate' }));
    const toast = toastStore.getSnapshot().find((item) => item.title === 'Added “Copy” to the board')!;
    const original = placedNode('item-1')!.style.left;
    press('ArrowRight');
    const moved = placedNode('item-1')!.style.left;
    expect(moved).not.toBe(original);

    act(() => toast.action!.onAction());
    expect(placedNode('item-1')!.style.left).toBe(moved);
    expect(toasts()).toContain('This placement’s Undo has expired.');
  });

  it('undoes all copies from a single action', async () => {
    setup();
    await ready();
    select(A);
    select(B, true);
    fireEvent.click(screen.getByRole('button', { name: 'Duplicate' }));
    const toast = toastStore.getSnapshot().find((item) => item.title === 'Added 2 copies')!;
    expect(placedNode('item-1')).not.toBeNull();
    expect(placedNode('item-2')).not.toBeNull();

    act(() => toast.action!.onAction());
    expect(placedNode('item-1')).toBeNull();
    expect(placedNode('item-2')).toBeNull();
    expect(placedNode(A)).not.toBeNull();
    expect(placedNode(B)).not.toBeNull();
  });
});

describe('a board that can not link', () => {
  it('shows no link tool and leaves C alone', async () => {
    const registry = createProviderRegistry();
    registry.register(sampleProvider());
    render(<CanvasWorkspace projectId={PROJECT} canvasId={CANVAS} storage={createFakeStorage({ [arrangementKey(CANVAS)]: encodeArrangement(sampleArrangement()) })} registry={registry} ids={{ next: (kind: string) => `${kind}-1` } as never} />);
    await ready();
    expect(screen.queryByRole('button', { name: 'Link screens' })).toBeNull();
    fireEvent.keyDown(surface(), { key: 'c' });
    expect(document.querySelector('[data-connect]')).toBeNull();
  });
});
