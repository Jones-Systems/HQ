// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { toastStore } from '@hq/ui';
import { arrangementKey, decodeArrangement, encodeArrangement } from '../../src/codec.ts';
import type { ConnectPort } from '../../src/connect.ts';
import type { CanvasStoragePort } from '../../src/contract.ts';
import { createFakeStorage, createSequentialIds } from '../../src/fakes.ts';
import { createProviderRegistry } from '../../src/providers.ts';
import { CanvasWorkspace } from '../../src/view/CanvasWorkspace.tsx';
import { detectPlatform } from '../../src/view/CanvasView.tsx';
import { A, B, CANVAS, PROJECT, ref, sampleArrangement, sampleProvider } from '../fixtures.ts';

afterEach(() => { cleanup(); toastStore.dismiss(); vi.restoreAllMocks(); });

const seeded = () => createFakeStorage({ [arrangementKey(CANVAS)]: encodeArrangement(sampleArrangement()) });
const surface = () => screen.getByRole('application');
const toolbarUndo = () => within(screen.getByRole('toolbar', { name: 'Canvas tools' })).getByRole('button', { name: 'Undo' });
const card = (id: string) => document.querySelector<HTMLElement>(`[data-node-id="${id}"]`)!;
const press = (key: string, extra: KeyboardEventInit = {}) => fireEvent.keyDown(surface(), { key, ...extra });
const mod = detectPlatform() === 'mac' ? { metaKey: true } : { ctrlKey: true };
const clickFrame = (id: string, shiftKey = false) => {
  fireEvent.pointerDown(card(id), { button: 0, pointerId: 1, clientX: 20, clientY: 20, shiftKey });
  fireEvent.pointerUp(surface(), { pointerId: 1, clientX: 20, clientY: 20 });
};

function mount(storage: CanvasStoragePort = seeded()) {
  const registry = createProviderRegistry();
  const provider = sampleProvider();
  registry.register(provider);
  const ids = createSequentialIds();
  const view = render(<CanvasWorkspace storage={storage} registry={registry} ids={ids} projectId={PROJECT} canvasId={CANVAS} />);
  return { ...view, provider, ids };
}

describe('working directly on the board', () => {
  it('reveals the exact screen actions on release after placing three versions together', async () => {
    const registry = createProviderRegistry();
    registry.register(sampleProvider());
    const play = vi.fn();
    const connect = { canConnect: () => true, prepare: vi.fn<NonNullable<ConnectPort['prepare']>>(), link: vi.fn<ConnectPort['link']>() };
    render(<CanvasWorkspace storage={createFakeStorage()} registry={registry} ids={createSequentialIds()} projectId={PROJECT} canvasId={CANVAS}
      connect={connect} renderSelectionActions={(pin) => <>
        <button onClick={() => play(pin.revision)}>Play from here</button><button>Comment</button>
      </>} />);
    fireEvent.click(await screen.findByRole('button', { name: 'Choose versions' }));
    fireEvent.click(screen.getByRole('button', { name: 'Add all unplaced (3)' }));
    const board = within(surface());
    const second = board.getByRole('button', { name: 'Home v2' });
    const down = { button: 0, pointerId: 7, clientX: 310, clientY: 80 };
    fireEvent.pointerDown(second, down);
    fireEvent.pointerMove(surface(), { ...down, clientX: 312 });
    expect(board.getAllByRole('button', { pressed: true })).toHaveLength(3);
    expect(screen.queryByRole('group', { name: 'Screen actions' })).toBeNull();
    fireEvent.pointerUp(surface(), { ...down, clientX: 312 });
    expect(board.getByRole('button', { pressed: true })).toBe(second);
    expect(document.activeElement).toBe(second);
    const actions = within(screen.getByRole('group', { name: 'Screen actions' }));
    expect(actions.getByRole('button', { name: 'Comment' })).toBeTruthy();
    expect(actions.getByRole('button', { name: 'Link from here' })).toBeTruthy();
    const placement = screen.getByRole('group', { name: 'Added 3 versions' });
    expect(placement.closest('.hq-canvas-status')).not.toBeNull();
    expect(placement.closest('.hq-canvas-selection-actions, .hq-canvas-stage, .hq-canvas-toolbar')).toBeNull();
    expect(toastStore.getSnapshot()).toHaveLength(0);
    fireEvent.click(actions.getByRole('button', { name: 'Play from here' }));
    expect(play).toHaveBeenCalledWith('version-2');
    expect(connect.prepare).not.toHaveBeenCalled();
    expect(connect.link).not.toHaveBeenCalled();
    fireEvent.click(within(placement).getByRole('button', { name: 'Undo' }));
    expect(board.queryAllByRole('button')).toHaveLength(0);
  });

  it('honors modifiers and pointer capture before treating a tap as a single selection', async () => {
    mount();
    await screen.findByRole('button', { name: 'Home v1' });
    clickFrame(A);
    clickFrame(B, true);
    const pen = { pointerType: 'pen', pointerId: 2, button: 0, clientX: 80, clientY: 60 };
    fireEvent.pointerDown(card(B), { ...pen, altKey: true });
    fireEvent.pointerUp(surface(), pen);
    fireEvent.pointerDown(card(B), pen);
    fireEvent.pointerUp(surface(), { ...pen, shiftKey: true });
    fireEvent.pointerDown(card(B), pen);
    fireEvent.lostPointerCapture(surface(), pen);
    fireEvent.pointerUp(surface(), pen);
    expect(within(surface()).getAllByRole('button', { pressed: true })).toHaveLength(2);

    const before = [card(A).style.left, card(B).style.left];
    fireEvent.pointerDown(card(B), pen);
    fireEvent.pointerUp(surface(), { ...pen, clientX: 120 });
    expect(card(A).style.left).not.toBe(before[0]);
    expect(card(B).style.left).not.toBe(before[1]);

    const touch = { ...pen, pointerType: 'touch', pointerId: 3 };
    fireEvent.pointerDown(card(B), touch);
    fireEvent.pointerUp(surface(), { ...touch, pointerId: 4 });
    expect(card(A).getAttribute('aria-pressed')).toBe('true');
    fireEvent.pointerUp(surface(), touch);
    expect(within(surface()).getByRole('button', { pressed: true })).toBe(card(B));
  });

  it.each([true, false])('reveals an incoming version once, including when already placed (%s)', async (alreadyPlaced) => {
    const registry = createProviderRegistry();
    registry.register(sampleProvider());
    const incoming = { ref: ref('view-home', 'version-1'), claim: vi.fn().mockReturnValueOnce(true).mockReturnValue(false) };
    const props = { storage: alreadyPlaced ? seeded() : createFakeStorage(), registry, ids: createSequentialIds(), projectId: PROJECT, canvasId: CANVAS, incoming };
    const view = render(<CanvasWorkspace {...props} renderSelectionActions={(pin) => <button>Review {pin.revision}</button>} />);
    expect(await screen.findByRole('button', { name: 'Review version-1' })).toBeTruthy();
    view.rerender(<CanvasWorkspace {...props} />);
    expect(surface().querySelectorAll('[data-node-id][role="button"]')).toHaveLength(alreadyPlaced ? 3 : 1);
    if (alreadyPlaced) {
      expect(screen.getByRole('group', { name: 'Artboard Desktop' })).toBeTruthy();
      expect(card(A).getAttribute('aria-pressed')).toBe('true');
      expect(document.querySelector('.hq-canvas-placement')).toBeNull();
    }
    expect(screen.getByRole('button', { name: 'Home v1' }).getAttribute('aria-pressed')).toBe('true');
    if (!alreadyPlaced) {
      expect(screen.getByRole('group', { name: 'Added “Home v1” to the board' })).toBeTruthy();
      fireEvent.click(toolbarUndo());
      expect(surface().querySelectorAll('[data-node-id]')).toHaveLength(0);
      expect(document.querySelector('.hq-canvas-placement')).toBeNull();
    }
  });

  it('explains placement beside a full artboard and returns focus on Escape without consuming Undo', async () => {
    const base = sampleArrangement();
    const full = { ...base, items: base.items.map(item => item.id === A
      ? { ...item, frame: { x: 40, y: 40, width: 920, height: 720 } } : item) };
    mount(createFakeStorage({ [arrangementKey(CANVAS)]: encodeArrangement(full) }));
    await screen.findByRole('button', { name: 'Home v1' });
    clickFrame(A);
    fireEvent.click(screen.getByRole('button', { name: 'Add item' }));
    const chooser = within(screen.getByRole('dialog', { name: 'Add item' }));
    fireEvent.click(chooser.getByRole('button', { name: /Home v1/ }));
    const message = 'No room in Desktop. Added “Home v1” beside it.';
    const notice = screen.getByRole('group', { name: message });
    expect(document.querySelector('[data-hq-canvas-live]')?.textContent).toBe(message);
    const added = card('fake-item-1');
    expect(document.activeElement).toBe(added);
    const action = within(notice).getByRole('button', { name: 'Undo' });
    act(() => action.focus());
    fireEvent.keyDown(action, { key: 'Escape' });
    expect(notice.isConnected).toBe(false);
    expect(document.activeElement).toBe(added);
    press('z', mod);
    expect(added.isConnected).toBe(false);
    expect(card(A)).not.toBeNull();
  });

  it('does not attach a rejected copy’s Undo to the next edit', async () => {
    const { ids } = mount();
    await screen.findByRole('button', { name: 'Home v1' });
    clickFrame(A);
    vi.spyOn(ids, 'next').mockReturnValueOnce(A);
    press('d', mod);
    expect(surface().querySelectorAll('.hq-canvas-item')).toHaveLength(3);
    const left = card(A).style.left;
    press('ArrowRight');
    expect(card(A).style.left).not.toBe(left);
    expect(document.querySelector('.hq-canvas-placement')).toBeNull();
    expect(toastStore.getSnapshot()).toHaveLength(0);
  });

  it('starts from the latest exact pins and undoes and redoes the entire placement as one step', async () => {
    mount(createFakeStorage());
    fireEvent.click(await screen.findByRole('button', { name: 'Add latest versions (2)' }));
    expect(screen.getByRole('button', { name: 'Home v2' }).getAttribute('aria-pressed')).toBe('true');
    expect(screen.getByRole('button', { name: 'Pricing v7' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Home v1' })).toBeNull();
    expect(screen.getByRole('group', { name: 'Added 2 versions' })).toBeTruthy();
    fireEvent.click(toolbarUndo());
    expect(screen.getByRole('button', { name: 'Choose versions' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Redo' }));
    expect(surface().querySelectorAll('[data-node-id]')).toHaveLength(2);
  });

  it('keeps explicit revision choices as the search changes and places them together', async () => {
    mount(createFakeStorage());
    fireEvent.click(await screen.findByRole('button', { name: 'Choose versions' }));
    const picker = within(screen.getByRole('region', { name: 'Start a board' }));
    const search = picker.getByRole('searchbox');
    fireEvent.change(search, { target: { value: 'home' } });
    fireEvent.click(picker.getByRole('checkbox', { name: 'Select Home v1' }));
    fireEvent.change(search, { target: { value: 'pricing' } });
    fireEvent.click(picker.getByRole('checkbox', { name: 'Select Pricing v7' }));
    fireEvent.click(picker.getByRole('button', { name: 'Add 2 selected' }));
    expect(screen.getByRole('button', { name: 'Home v1' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Home v2' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Pricing v7' })).toBeTruthy();
  });

  it('renames inline by double click, cancels F2 with Escape and leaves typing out of board shortcuts', async () => {
    mount();
    await screen.findByRole('button', { name: 'Home v1' });
    fireEvent.doubleClick(card(A), { button: 0 });
    const field = screen.getByRole('textbox', { name: 'Rename frame' });
    fireEvent.change(field, { target: { value: 'Entry point' } });
    fireEvent.keyDown(field, { key: 'Delete' });
    fireEvent.keyDown(field, { key: 'Enter' });
    expect(card(A).getAttribute('aria-label')).toBe('Entry point');
    expect(document.activeElement).toBe(card(A));
    press('F2');
    const again = screen.getByRole('textbox', { name: 'Rename frame' });
    fireEvent.change(again, { target: { value: 'Discard me' } });
    fireEvent.keyDown(again, { key: 'Escape' });
    expect(card(A).getAttribute('aria-label')).toBe('Entry point');
    fireEvent.click(screen.getByRole('button', { name: 'Undo' }));
    expect(card(A).getAttribute('aria-label')).toBe('Home v1');
  });

  it('supports keyboard grouping, one-step copies, and board-only links between two placements', async () => {
    mount();
    await screen.findByRole('button', { name: 'Home v1' });
    clickFrame(A);
    clickFrame(B, true);
    press('g', mod);
    expect(screen.getByRole('group', { name: 'Artboard Group 2' })).toBeTruthy();
    press('d', mod);
    expect(surface().querySelectorAll('.hq-canvas-item')).toHaveLength(5);
    fireEvent.click(toolbarUndo());
    expect(surface().querySelectorAll('.hq-canvas-item')).toHaveLength(3);
    clickFrame(A);
    clickFrame(B, true);
    press('C', { shiftKey: true });
    expect(screen.getByRole('heading', { name: 'Board link' })).toBeTruthy();
    const name = screen.getByRole('textbox', { name: 'Link label' });
    fireEvent.change(name, { target: { value: 'Go home' } });
    fireEvent.blur(name);
    expect(surface().querySelector('.hq-canvas-link-label')?.textContent).toContain('Go home');
    press('Delete');
    expect(surface().querySelector('.hq-canvas-link-label')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Undo' }));
    expect(surface().querySelector('.hq-canvas-link-label')?.textContent).toContain('Go home');
  });

  it('cancels a lost resize capture, then commits a complete resize as one step', async () => {
    mount();
    await screen.findByRole('button', { name: 'Home v1' });
    clickFrame(A);
    const original = card(A).style.width;
    const resize = () => {
      const corner = surface().querySelector('[data-resize-handle="se"]')!;
      fireEvent.pointerDown(corner, { button: 0, pointerId: 2, clientX: 60, clientY: 60 });
      fireEvent.pointerMove(surface(), { pointerId: 2, clientX: 100, clientY: 95 });
      expect(card(A).style.width).not.toBe(original);
    };
    resize();
    fireEvent.lostPointerCapture(surface(), { pointerId: 2 });
    expect(card(A).style.width).toBe(original);
    resize();
    fireEvent.pointerUp(surface(), { pointerId: 2, clientX: 100, clientY: 95 });
    expect(card(A).style.width).not.toBe(original);
    fireEvent.click(screen.getByRole('button', { name: 'Undo' }));
    expect(card(A).style.width).toBe(original);
  });

  it('pans a multi-selection without re-describing each frame or changing the selection', async () => {
    const { provider } = mount();
    await screen.findByRole('button', { name: 'Home v1' });
    clickFrame(A);
    clickFrame(B, true);
    const before = provider.calls.filter((call) => call.method === 'describe').length;
    press(' ', { code: 'Space' });
    fireEvent.pointerDown(surface(), { button: 0, pointerId: 3, clientX: 30, clientY: 30 });
    fireEvent.pointerMove(surface(), { pointerId: 3, clientX: 46, clientY: 48 });
    fireEvent.pointerUp(surface(), { pointerId: 3 });
    fireEvent.keyUp(surface(), { key: ' ', code: 'Space' });
    expect(surface().querySelectorAll('.hq-canvas-item[data-selected]')).toHaveLength(2);
    expect(provider.calls.filter((call) => call.method === 'describe')).toHaveLength(before);
  });
});

describe('saving through navigation', () => {
  it('flushes a pending edit once and serializes an immediate reopen behind it', async () => {
    const store = seeded();
    let release!: () => void;
    const gate = new Promise<void>((resolve) => { release = resolve; });
    const storage: CanvasStoragePort = {
      readDocument: store.readDocument,
      async writeDocument(namespace, key, record) { await gate; await store.writeDocument(namespace, key, record); },
    };
    const first = mount(storage);
    await screen.findByRole('button', { name: 'Home v1' });
    clickFrame(A);
    press('ArrowRight');
    first.unmount();
    mount(storage);
    expect(card(A)).toBeNull();
    release();
    await screen.findByRole('button', { name: 'Home v1' });
    expect(card(A).style.left).toBe('41px');
    expect(store.writes).toHaveLength(1);
    expect(decodeArrangement(store.writes[0]!.text).ok).toBe(true);
  });

  it('preserves a failed draft on return, and never overwrites a concurrently changed document', async () => {
    const store = seeded();
    const first = mount(store);
    await screen.findByRole('button', { name: 'Home v1' });
    clickFrame(A);
    press('ArrowDown');
    const external = encodeArrangement({ ...sampleArrangement(), grid: { snap: false, size: 32 } });
    store.documents.set(`workspace:${arrangementKey(CANVAS)}`, external);
    first.unmount();
    mount(store);
    await waitFor(() => expect(document.querySelector('[data-status="conflict"]')).not.toBeNull());
    expect(card(A).style.top).toBe('41px');
    expect(store.writes).toHaveLength(0);
    expect(store.documents.get(`workspace:${arrangementKey(CANVAS)}`)).toBe(external);
  });

  /** The first write lands, then storage stops before it can answer or be read back, until `back()`. */
  function losingFirstReply() {
    const storage = seeded();
    const { readDocument, writeDocument } = storage;
    let away = false;
    storage.readDocument = async (...args) => { if (away) throw new Error('Storage is restarting'); return readDocument(...args); };
    storage.writeDocument = async (...args) => {
      if (away) throw new Error('Storage is restarting');
      await writeDocument(...args);
      if (storage.writes.length === 1) { away = true; throw new Error('No reply'); }
    };
    const savedLeft = () => {
      const saved = decodeArrangement(storage.documents.get(`workspace:${arrangementKey(CANVAS)}`)!);
      return saved.ok ? saved.arrangement.items.find((item) => item.id === B)!.frame.x : null;
    };
    return { storage, back: () => { away = false; }, savedLeft };
  }
  const status = (kind: string) => waitFor(() => expect(document.querySelector(`[data-status="${kind}"]`)).not.toBeNull());

  it('keeps saving changes after a save that landed without a reply', async () => {
    const { storage, back, savedLeft } = losingFirstReply();
    mount(storage);
    await screen.findByRole('button', { name: 'Home v1' });
    clickFrame(B);
    press('ArrowRight');
    await status('error');
    expect(savedLeft()).toBe(1201);
    back();
    press('ArrowRight');
    await status('saved');
    expect(savedLeft()).toBe(1202);
  });

  it('saves a change made while storage was away after the board is left and opened again', async () => {
    const { storage, back, savedLeft } = losingFirstReply();
    const first = mount(storage);
    await screen.findByRole('button', { name: 'Home v1' });
    clickFrame(B);
    press('ArrowRight');
    await status('error');
    press('ArrowRight');
    first.unmount();
    await act(async () => {});
    back();
    mount(storage);
    await waitFor(() => expect(card(B).style.left).toBe('1202px'));
    await status('error');
    clickFrame(B);
    press('ArrowRight');
    await status('saved');
    expect(savedLeft()).toBe(1203);
  });
});
