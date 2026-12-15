// @vitest-environment happy-dom
/**
 * Linking two cards from the board: the keyboard path (C, Tab, Enter, Esc), the pointer path (the link tool and a drag),
 * which flow gets the link, what is said, and the one Undo that covers the arrangement and the link written elsewhere.
 * The link itself is written by the host's port; here it is a fake that records what it was asked.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Dialog, ToastViewport, toastStore } from '@hq/ui';
import { encodeArrangement, arrangementKey } from '../../src/codec.ts';
import type { ActionResult } from '../../src/action-log.ts';
import type { ConnectPort, ConnectPreparation, ConnectResult, HotspotDraft } from '../../src/connect.ts';
import type { CanvasItemDescriptor } from '../../src/contract.ts';
import type { CanvasLink } from '../../src/links.ts';
import { createFakeStorage } from '../../src/fakes.ts';
import { createProviderRegistry } from '../../src/providers.ts';
import { CanvasWorkspace, type CanvasWorkspaceProps } from '../../src/view/CanvasWorkspace.tsx';
import { ConnectHotspot } from '../../src/view/ConnectHotspot.tsx';
import { A, B, C, CANVAS, PROJECT, VIEWS, sampleArrangement, sampleProvider } from '../fixtures.ts';

afterEach(() => { cleanup(); toastStore.dismiss(); document.body.replaceChildren(); vi.restoreAllMocks(); vi.unstubAllGlobals(); });

interface Calls { readonly link: [string, string, string | undefined][]; readonly undo: number[]; readonly redo: number[] }

function setup(options: {
  result?: (call: number, flowId: string | undefined) => ConnectResult;
  connectable?: (id: string) => boolean; undo?: () => ActionResult; redo?: () => ActionResult;
  prepare?: ConnectPort['prepare']; links?: readonly CanvasLink[];
  renderSelectionActions?: CanvasWorkspaceProps['renderSelectionActions'];
} = {}) {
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
    prepare: options.prepare,
    link: async (from, to, flowId) => {
      calls.link.push([from.id, to.id, flowId]);
      return options.result?.(calls.link.length, flowId) ?? linked();
    },
  };
  const storage = createFakeStorage({ [arrangementKey(CANVAS)]: encodeArrangement(sampleArrangement()) });
  let counter = 0;
  const ids = { next: (kind: 'item' | 'artboard') => `${kind}-${(counter += 1)}` };
  const view = render(<CanvasWorkspace projectId={PROJECT} canvasId={CANVAS} storage={storage} registry={registry} ids={ids as never}
    connect={port} links={options.links} renderSelectionActions={options.renderSelectionActions} {...(options.prepare ? {
      session: { camera: { x: 0, y: 0, zoom: 0.5 }, selection: [], focusId: null },
      renderers: { [VIEWS]: (item: CanvasItemDescriptor) => <span>Preview of {item.ref.revision}</span> },
    } : {})} />);
  return { ...view, calls, storage };
}

const surface = () => screen.getByRole('application');
const ready = async () => {
  await act(async () => { await Promise.resolve(); });
  if (!document.querySelector('[data-node-id="item-a"]')) {
    await waitFor(() => expect(document.querySelector('[data-node-id="item-a"]')).not.toBeNull());
  }
};
const press = (key: string, extra: Partial<KeyboardEventInit> = {}) => fireEvent.keyDown(surface(), { key, ...extra });
const live = () => document.querySelector('[data-hq-canvas-live]')!.textContent?.replace(/ /g, '') ?? '';
/** A click on a card: press and release, so no move gesture is left open. */
const placedNode = (id: string) => document.querySelector<HTMLElement>(`[data-node-id="${id}"]`);
const select = (id: string, shiftKey = false) => {
  fireEvent.pointerDown(placedNode(id)!, { button: 0, pointerId: 1, clientX: 5, clientY: 5, shiftKey });
  fireEvent.pointerUp(surface(), { pointerId: 1, clientX: 5, clientY: 5 });
};
const toasts = () => toastStore.getSnapshot().map((toast) => toast.title);

function staged(overrides: Partial<HotspotDraft> = {}) {
  const undo = vi.fn(async () => ({ ok: true as const }));
  const redo = vi.fn(async () => ({ ok: true as const }));
  const save = vi.fn<HotspotDraft['save']>(async () => ({
    status: 'linked', flowTitle: 'Checkout', summary: 'added hotspot', spoken: 'Link saved.', undo, redo,
  }));
  const draft: HotspotDraft = {
    sourceVersion: 'version-1', sourceTitle: 'Home v1', targetTitle: 'Home v2', flowTitle: 'Checkout',
    label: 'Continue', editing: false, viewport: { w: 400, h: 200 },
    initial: { x: 30, y: 50, width: 80, height: 40 }, areas: [{ label: 'Help', rect: { x: 0, y: 0, width: 15, height: 15 } }],
    draw: () => null, problem: (rect) => rect.x + rect.width > 400 || !(rect.width > 0) ? 'Keep the area on the screen.' : null,
    save, ...overrides,
  };
  const prepare = vi.fn<NonNullable<ConnectPort['prepare']>>(async () => ({ status: 'place-hotspot', draft }));
  return { draft, prepare, save, undo, redo };
}

describe('placing a saved-flow hotspot', () => {
  async function open() {
    await ready();
    act(() => surface().focus());
    select(A);
    press('c');
    press('Enter');
    return screen.findByRole('dialog', { name: 'Set hotspot' });
  }

  it('reserves the visible stack before interaction, including disclosure and expanded notices', async () => {
    const { draft, save } = staged({ editing: true });
    toastStore.show({ tone: 'success', title: 'Placed', duration: Infinity });
    toastStore.show({ tone: 'success', title: 'Linked', duration: Infinity });
    render(<ToastViewport compactConfirmations />);
    const stack = screen.getByRole('region', { name: 'Notifications (F8)' });
    const bounds = vi.spyOn(stack, 'getBoundingClientRect');
    bounds.mockReturnValue(new DOMRect(window.innerWidth - 360, window.innerHeight - 100, 344, 84));
    let measure!: () => void;
    const disconnected = vi.fn();
    vi.stubGlobal('ResizeObserver', class {
      readonly callback: () => void;
      constructor(callback: () => void) { this.callback = callback; }
      observe(target: Element) { if (target === stack) measure = this.callback; }
      disconnect() { disconnected(); }
    });
    const { unmount } = render(<ConnectHotspot draft={draft} preview={null} onCancel={vi.fn()} onSave={save} />);
    const editor = screen.getByRole('dialog', { name: 'Edit hotspot' });
    const inset = (edge: string) => editor.style.getPropertyValue(`--hotspot-${edge}`);
    expect(inset('bottom')).toBe('100px');
    bounds.mockReturnValue(new DOMRect(window.innerWidth - 360, window.innerHeight - 70, 344, 54));
    measure();
    expect(inset('bottom')).toBe('100px');
    fireEvent.click(within(stack).getByRole('button', { name: '1 more notification' }));
    bounds.mockReturnValue(new DOMRect(window.innerWidth - 360, window.innerHeight / 2, 344, window.innerHeight / 2 - 16));
    measure();
    expect(inset('right')).toBe('360px');
    expect(inset('bottom')).toBe('0px');
    fireEvent.change(within(editor).getByLabelText('X'), { target: { value: '22' } });
    await act(async () => { fireEvent.click(within(editor).getByRole('button', { name: 'Save hotspot' })); });
    expect(save).toHaveBeenCalledExactlyOnceWith({ ...draft.initial, x: 22 });
    unmount();
    expect(disconnected).toHaveBeenCalledOnce();
  });

  it('allows each numeric control to shrink inside its own field, including the shared input wrapper', () => {
    const { draft, save } = staged({ label: 'A long link label '.repeat(30) });
    const style = document.createElement('style');
    style.textContent = readFileSync(join(import.meta.dirname, '../../src/view/connect.css'), 'utf8');
    document.head.append(style);
    try {
      render(<ConnectHotspot draft={draft} preview={null} onCancel={vi.fn()} onSave={save} />);
      for (const name of ['X', 'Y', 'Width', 'Height']) {
        const input = screen.getByRole('spinbutton', { name });
        expect(getComputedStyle(input.closest('.hq-field-control')!).minWidth).toMatch(/^0(px)?$/);
        expect(getComputedStyle(input).width).toBe('100%');
      }
    } finally {
      style.remove();
    }
  });

  it('lets F8 visit notifications and return to the same field without releasing the board or closing the editor', async () => {
    const { prepare, save } = staged();
    const undo = vi.fn();
    toastStore.show({ tone: 'success', title: 'Placed', action: { label: 'Undo', onAction: undo } });
    toastStore.show({ tone: 'success', title: 'Linked', action: { label: 'Undo', onAction: vi.fn() } });
    render(<ToastViewport compactConfirmations />);
    setup({ prepare });
    const dialog = await open();
    const field = within(dialog).getByLabelText('Width');
    const stack = screen.getByRole('region', { name: 'Notifications (F8)' });
    field.focus();
    fireEvent.keyDown(field, { key: 'F8' });
    const latest = within(stack).getByRole('button', { name: 'Undo' });
    expect(document.activeElement).toBe(latest);
    fireEvent.keyDown(latest, { key: 'F8' });
    expect(document.activeElement).toBe(field);
    const more = within(stack).getByRole('button', { name: '1 more notification' });
    more.focus();
    fireEvent.click(more);
    fireEvent.keyDown(more, { key: 'Escape' });
    expect(more.getAttribute('aria-expanded')).toBe('false');
    fireEvent.click(more);
    const earlier = within(stack).getByRole('group', { name: 'Placed' });
    fireEvent.click(within(earlier).getByRole('button', { name: 'Undo' }));
    expect(undo).toHaveBeenCalledOnce();
    act(() => surface().focus());
    expect(dialog.contains(document.activeElement)).toBe(true);
    expect(save).not.toHaveBeenCalled();
  });

  it('yields focus to a later modal and resumes editing when it closes', async () => {
    const { prepare } = staged();
    setup({ prepare });
    const dialog = await open();
    const field = within(dialog).getByLabelText('Y');
    field.focus();
    const alert = render(<Dialog open role="alertdialog" title="Review changes" onClose={vi.fn()}><button>Review</button></Dialog>);
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Review' }));
    alert.unmount();
    expect(document.activeElement).toBe(field);
  });

  it('cancels a stroke before the dialog, wraps Tab through the footer and submits only a deliberate shortcut', async () => {
    const { prepare, save } = staged();
    setup({ prepare });
    const dialog = await open();
    const plane = within(dialog).getByRole('group', { name: 'Hotspot on Home v1' });
    const submit = within(dialog).getByRole('button', { name: 'Save link' });
    vi.spyOn(plane, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 0, 200, 100));
    const point = { pointerId: 1, button: 0, isPrimary: true, clientX: 120, clientY: 40 };
    fireEvent.pointerDown(plane, point);
    fireEvent.keyDown(plane, { key: 'Escape' });
    fireEvent.pointerUp(plane, point);
    fireEvent.keyDown(plane, { key: 'Tab', shiftKey: true });
    expect(document.activeElement).toBe(submit);
    fireEvent.keyDown(submit, { key: 'Tab' });
    expect(document.activeElement).toBe(plane);
    const field = within(dialog).getByLabelText('Height');
    field.focus();
    fireEvent.change(field, { target: { value: '32' } });
    fireEvent.keyDown(field, { key: 'Enter', metaKey: true, repeat: true });
    fireEvent.keyDown(field, { key: 'Enter', ctrlKey: true, isComposing: true });
    expect(save).not.toHaveBeenCalled();
    fireEvent.keyDown(field, { key: 'Enter', metaKey: true });
    await waitFor(() => expect(dialog.isConnected).toBe(false));
    expect(save).toHaveBeenCalledExactlyOnceWith({ x: 30, y: 50, width: 80, height: 32 });
    expect(surface().contains(document.activeElement)).toBe(true);
  });

  it('groups review actions for one pin and lets a destination click open a draft without writing', async () => {
    const { prepare, save } = staged();
    const play = vi.fn();
    const { calls, storage } = setup({ prepare, renderSelectionActions: (pin) => <div className="hq-canvas-screen-actions">
      <button onClick={() => play(pin.revision)}>Play from here</button><button>Comment</button>
    </div> });
    await ready();
    select(A);
    const actions = within(screen.getByRole('group', { name: 'Screen actions' }));
    fireEvent.click(actions.getByRole('button', { name: 'Play from here' }));
    expect(play).toHaveBeenCalledWith('version-1');
    fireEvent.click(actions.getByRole('button', { name: 'Link from here' }));
    expect(surface().getAttribute('data-connect')).toBe('linking');
    expect(document.activeElement).toBe(surface());
    fireEvent.click(screen.getByRole('button', { name: 'Cancel link' }));
    expect(prepare).not.toHaveBeenCalled();
    expect(placedNode(A)?.getAttribute('aria-pressed')).toBe('true');
    select(B, true);
    expect(screen.queryByRole('group', { name: 'Screen actions' })).toBeNull();
    select(B, true);
    fireEvent.click(screen.getByRole('button', { name: 'Link from here' }));
    // At half zoom this is inside B, whose top left in world units is (1200, 40).
    const target = { button: 0, pointerId: 7, clientX: 660, clientY: 70 };
    fireEvent.pointerDown(placedNode(B)!, target);
    expect(prepare).not.toHaveBeenCalled();
    fireEvent.pointerUp(surface(), target);
    const editor = await screen.findByRole('dialog', { name: 'Set hotspot' });
    expect(prepare).toHaveBeenCalledTimes(1);
    expect(prepare.mock.calls[0]?.slice(0, 2)).toMatchObject([{ id: A }, { id: B }]);
    fireEvent.keyDown(editor, { key: 'Escape' });
    expect(save).not.toHaveBeenCalled();
    expect(calls.link).toHaveLength(0);
    expect(storage.writes).toHaveLength(0);
  });

  it('keeps review available without offering a one-click link through a write-only host', async () => {
    const { calls } = setup({ renderSelectionActions: () => <button>Comment</button> });
    await ready();
    select(A);
    expect(screen.getByRole('button', { name: 'Comment' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Link from here' })).toBeNull();
    expect(calls.link).toHaveLength(0);
  });

  it('previews the pinned version, edits in pixels, and logs only the confirmed save for Undo and Redo', async () => {
    const { prepare, save, undo, redo } = staged();
    const { calls } = setup({ prepare });
    const dialog = await open();
    const plane = within(dialog).getByRole('group', { name: 'Hotspot on Home v1' });
    expect(document.activeElement).toBe(plane);
    expect(plane.getAttribute('data-hotspot-surface')).toBe('version-1');
    expect(plane.textContent).toContain('Preview of version-1');
    expect(plane.querySelector('[title="Help"]')).not.toBeNull();
    expect(calls.link).toHaveLength(0);
    const key = (key: string, extra = {}) => fireEvent.keyDown(plane, { key, ...extra });
    key('ArrowRight');
    key('ArrowDown', { shiftKey: true });
    key('z', { ctrlKey: true });
    expect((within(dialog).getByLabelText('Height') as HTMLInputElement).value).toBe('40');
    key('z', { ctrlKey: true, shiftKey: true });
    const width = within(dialog).getByLabelText('Width');
    const submit = within(dialog).getByRole('button', { name: 'Save link' }) as HTMLButtonElement;
    fireEvent.change(width, { target: { value: '399' } });
    expect(submit.disabled).toBe(true);
    expect(within(dialog).getByText('Keep the area on the screen.')).toBeTruthy();
    fireEvent.change(width, { target: { value: '42.625' } });
    expect(save).not.toHaveBeenCalled();
    fireEvent.click(submit);
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(save.mock.calls).toEqual([[{ x: 31, y: 50, width: 42.625, height: 41 }]]);
    expect(live()).toBe('Link saved.');
    press('z', { ctrlKey: true });
    await waitFor(() => expect(live()).toBe('Undid: added hotspot'));
    press('z', { ctrlKey: true, shiftKey: true });
    await waitFor(() => expect(live()).toBe('Redid: added hotspot'));
    expect(undo).toHaveBeenCalledTimes(1);
    expect(redo).toHaveBeenCalledTimes(1);
  });

  it('drops between cards at half zoom and draws against the fitted image, ignoring a foreign pointer and a cancelled stroke', async () => {
    const area = { x: 100, y: 50, width: 200, height: 100 };
    const draw = vi.fn<HotspotDraft['draw']>(() => area);
    const { prepare, save } = staged({ draw });
    setup({ prepare });
    await ready();
    fireEvent.click(screen.getByRole('button', { name: 'Link screens' }));
    fireEvent.pointerDown(placedNode(A)!, { button: 0, pointerId: 1, clientX: 30, clientY: 30 });
    fireEvent.pointerUp(surface(), { pointerId: 1, clientX: 650, clientY: 60 });
    const dialog = await screen.findByRole('dialog', { name: 'Set hotspot' });
    const plane = within(dialog).getByRole('group', { name: 'Hotspot on Home v1' });
    vi.spyOn(plane, 'getBoundingClientRect').mockReturnValue(new DOMRect(10.5, 20.5, 202, 102));
    const start = { pointerId: 2, button: 0, isPrimary: true, clientX: 162, clientY: 97 };
    const end = { ...start, clientX: 61, clientY: 46 };
    fireEvent.pointerDown(plane, start);
    fireEvent.pointerUp(plane, { ...end, pointerId: 3 });
    expect(draw).not.toHaveBeenCalled();
    fireEvent.pointerMove(plane, end);
    fireEvent.pointerCancel(plane, end);
    expect((within(dialog).getByLabelText('Width') as HTMLInputElement).value).toBe('80');
    fireEvent.pointerDown(plane, start);
    fireEvent.pointerUp(plane, end);
    expect(draw).toHaveBeenLastCalledWith({ x: 0.75, y: 0.75 }, { x: 0.25, y: 0.25 });
    expect(save).not.toHaveBeenCalled();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Save link' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(save.mock.calls).toEqual([[area]]);
  });

  it('discards a draft on Escape and ignores a late preparation after cancellation', async () => {
    const { prepare, save, draft } = staged();
    setup({ prepare });
    const dialog = await open();
    fireEvent.keyDown(within(dialog).getByLabelText('X'), { key: 'Escape' });
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(surface().contains(document.activeElement)).toBe(true);
    let finish!: (value: ConnectPreparation) => void;
    prepare.mockImplementationOnce(() => new Promise<ConnectPreparation>((resolve) => { finish = resolve; }));
    press('c'); press('Enter'); press('Escape');
    await act(async () => finish({ status: 'place-hotspot', draft }));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(save).not.toHaveBeenCalled();
  });

  it('previews a selected pair in order, confirms the flow choice, and preserves the draft after a definite failure', async () => {
    const { prepare, save } = staged();
    prepare.mockResolvedValueOnce({ status: 'choose-flow', flows: [{ id: 'first', title: 'First' }, { id: 'second', title: 'Checkout' }] });
    save.mockResolvedValueOnce({ status: 'failed', message: 'Check the workspace and try again.' });
    setup({ prepare });
    await ready();
    select(A); select(B, true);
    press('c');
    const chooser = await screen.findByRole('dialog', { name: 'Add this link to which flow?' });
    fireEvent.click(within(chooser).getByRole('button', { name: 'Checkout' }));
    const dialog = await screen.findByRole('dialog', { name: 'Set hotspot' });
    expect(prepare.mock.calls.map(([from, to, id]) => [from.id, to.id, id])).toEqual([[A, B, undefined], [A, B, 'second']]);
    expect(save).not.toHaveBeenCalled();
    fireEvent.change(within(dialog).getByLabelText('X'), { target: { value: '123.125' } });
    const submit = within(dialog).getByRole('button', { name: 'Save link' });
    fireEvent.click(submit);
    await within(dialog).findByText('Check the workspace and try again.');
    expect((within(dialog).getByLabelText('X') as HTMLInputElement).value).toBe('123.125');
    fireEvent.click(submit);
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(save.mock.calls).toHaveLength(2);
    expect(save.mock.calls[0]).toEqual(save.mock.calls[1]);
  });

  it('does not open a draft for a different version of the same view', async () => {
    const { prepare, save } = staged({ sourceVersion: 'version-2' });
    setup({ prepare });
    await ready();
    select(A); press('c'); press('Enter');
    await waitFor(() => expect(live()).toMatch(/screens changed/i));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(save).not.toHaveBeenCalled();
  });

  it('centers on click and keeps a single dispatched save pending through Escape and repeat activation', async () => {
    const { prepare, save, undo, redo } = staged();
    let finish!: () => void;
    const pending = new Promise<void>((resolve) => { finish = resolve; });
    save.mockImplementationOnce(async () => {
      await pending;
      return { status: 'linked', summary: 'saved', spoken: 'Confirmed.', flowTitle: 'Checkout', undo, redo };
    });
    setup({ prepare });
    const dialog = await open();
    const plane = within(dialog).getByRole('group', { name: 'Hotspot on Home v1' });
    vi.spyOn(plane, 'getBoundingClientRect').mockReturnValue(new DOMRect(10, 20, 200, 100));
    const point = { pointerId: 2, button: 0, isPrimary: true, clientX: 110, clientY: 70 };
    fireEvent.pointerDown(plane, point); fireEvent.pointerUp(plane, point);
    const submit = within(dialog).getByRole('button', { name: 'Save link' });
    fireEvent.click(submit); fireEvent.click(submit);
    fireEvent.keyDown(dialog, { key: 'Escape' });
    expect(dialog.isConnected).toBe(true);
    expect(save.mock.calls).toEqual([[{ x: 160, y: 80, width: 80, height: 40 }]]);
    await act(async () => { finish(); await pending; });
    await waitFor(() => expect(live()).toBe('Confirmed.'));
    expect(dialog.isConnected).toBe(false);
  });

  it.each(['changed', 'uncertain'] as const)('keeps the area visible and blocks another submit after a %s result', async (status) => {
    const { prepare, save } = staged();
    save.mockResolvedValue({ status, message: 'Review the current flow.' });
    setup({ prepare });
    const dialog = await open();
    const button = within(dialog).getByRole('button', { name: 'Save link' }) as HTMLButtonElement;
    fireEvent.click(button);
    await within(dialog).findByText('Review the current flow.');
    expect(button.disabled).toBe(true);
    expect(document.activeElement).toBe(within(dialog).getByRole('button', { name: 'Close' }));
    fireEvent.keyDown(within(dialog).getByLabelText('Y'), { key: 'Enter', ctrlKey: true });
    expect(save).toHaveBeenCalledTimes(1);
    fireEvent.click(within(dialog).getByRole('button', { name: 'Close' }));
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('selects the exact saved link for keyboard and pointer edits and leaves layout edges separate', async () => {
    const { prepare, save } = staged({ editing: true });
    const link: CanvasLink = {
      id: 'f:go', flow: 'f', label: 'Continue', kind: 'forward',
      from: { providerId: VIEWS, revision: 'version-1' }, to: { providerId: VIEWS, revision: 'version-2' },
    };
    setup({ prepare, links: [link] });
    await ready();
    const edge = surface().querySelector<HTMLElement>('.hq-canvas-link-label[data-link-scope="flow"]')!;
    fireEvent.pointerDown(edge, { button: 0, pointerId: 1 });
    expect(screen.getByRole('button', { name: 'Edit hotspot' })).toBeTruthy();
    expect(screen.queryByText(/can’t be edited on the board/)).toBeNull();
    press('Enter');
    const editor = await screen.findByRole('dialog', { name: 'Edit hotspot' });
    expect(prepare.mock.calls[0]?.slice(2)).toEqual(['f', 'f:go']);
    expect((within(editor).getByRole('button', { name: 'Save hotspot' }) as HTMLButtonElement).disabled).toBe(true);
    fireEvent.keyDown(editor, { key: 'Escape' });
    fireEvent.doubleClick(edge, { button: 0 });
    fireEvent.keyDown(await screen.findByRole('dialog', { name: 'Edit hotspot' }), { key: 'Escape' });
    select(A); select(B, true); press('C', { shiftKey: true });
    const layout = surface().querySelector<HTMLElement>('.hq-canvas-link-label[data-link-scope="board"]')!;
    expect(layout.textContent).toContain('Board · Continue');
    fireEvent.doubleClick(layout, { button: 0 }); press('Enter');
    expect(prepare).toHaveBeenCalledTimes(2);
    expect(save).not.toHaveBeenCalled();
  });
});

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

describe('Canvas placement confirmation', () => {
  const undoPlacement = () => within(screen.getByRole('group', { name: /^Added / })).getByRole('button', { name: 'Undo' });

  it('keeps one notice in the status bar and undoes only the latest copy from the keyboard', async () => {
    const shell = render(<ToastViewport compactConfirmations />);
    const user = userEvent.setup();
    setup();
    await ready();
    for (const id of [A, B]) {
      select(id);
      fireEvent.click(screen.getByRole('button', { name: 'Duplicate' }));
    }
    const notice = screen.getByRole('group', { name: 'Added “Copy” to the board' });
    expect(notice.closest('.hq-canvas-status')).not.toBeNull();
    const action = within(notice).getByRole('button', { name: 'Undo' });
    expect(action.tabIndex).toBe(0);
    expect(toasts()).toEqual([]);
    expect(shell.container.querySelector('.hq-toast')).toBeNull();
    expect(live()).toBe('Added “Copy” to the board');
    expect(document.activeElement).toBe(placedNode('item-2'));
    act(() => action.focus());
    await user.keyboard('{Enter}');
    expect(placedNode('item-2')).toBeNull();
    expect(placedNode('item-1')).not.toBeNull();
    expect(document.activeElement).toBe(surface());
    expect(live()).toBe('Placement undone.');
    expect(notice.isConnected).toBe(false);
  });

  it('retires the old action on a newer edit, even when that edit is undone', async () => {
    setup();
    await ready();
    select(A);
    fireEvent.click(screen.getByRole('button', { name: 'Duplicate' }));
    const action = undoPlacement();
    const original = placedNode('item-1')!.style.left;
    fireEvent.pointerDown(action, { button: 0 });
    press('ArrowRight');
    const moved = placedNode('item-1')!.style.left;
    expect(moved).not.toBe(original);

    expect(action.isConnected).toBe(false);
    expect(screen.queryByRole('group', { name: /^Added / })).toBeNull();
    fireEvent.click(action);
    expect(placedNode('item-1')!.style.left).toBe(moved);
    press('z', { ctrlKey: true });
    expect(placedNode('item-1')!.style.left).toBe(original);
    expect(screen.queryByRole('group', { name: /^Added / })).toBeNull();
  });

  it('defers to a newer saved-flow action even when the arrangement is unchanged', async () => {
    const { calls } = setup();
    await ready();
    select(A);
    fireEvent.click(screen.getByRole('button', { name: 'Duplicate' }));
    const action = undoPlacement();
    select(A);
    press('c');
    press('Enter');
    await waitFor(() => expect(toasts()).toEqual(['Linked Home v1 → Home v2 in Checkout']));
    expect(action.isConnected).toBe(false);
    press('z', { ctrlKey: true });
    await waitFor(() => expect(calls.undo).toEqual([1]));
    expect(placedNode('item-1')).not.toBeNull();
    expect(screen.queryByRole('group', { name: /^Added / })).toBeNull();
  });

  it('undoes all copies from a single action', async () => {
    setup();
    await ready();
    select(A);
    select(B, true);
    fireEvent.click(screen.getByRole('button', { name: 'Duplicate' }));
    expect(live()).toBe('Added 2 copies');
    expect(placedNode('item-1')).not.toBeNull();
    expect(placedNode('item-2')).not.toBeNull();

    fireEvent.click(undoPlacement());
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
