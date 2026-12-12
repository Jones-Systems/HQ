// @vitest-environment happy-dom
import { webcrypto } from 'node:crypto';
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import type { CatalogEntry } from '@hq/contracts/catalog';
import type { CaptureRecord, PreviewParams, PreviewSession, PreviewTransport, PreviewValues } from '@hq/contracts/preview';
import { createToastStore, Dialog, ToastStoreProvider, ToastViewport } from '@hq/ui';
import { versionId } from '../../../annotations/src/contract.ts';
import { loadAnnotations } from '../../../annotations/src/controller.ts';
import type { DesignServiceParams } from '@hq/contracts/services';
import { ANNOTATIONS_KEY_ROOT, createAnnotationsStorage } from '../../storage/index.ts';
import { reviewDraftFor } from '../interactive-drafts.ts';
import { createBridgeWorkspaceDocuments } from '../bridge-documents.ts';
import type { InteractiveCatalogItem } from '../runtime-ports.ts';
import { VisualEditDialog } from '../views/InteractiveEdit.tsx';
import { InteractivePanel } from '../views/InteractivePanel.tsx';
import { EMPTY_EDIT, readVisualEdit } from '../visual-edits.ts';
import { createDesignWorkspace } from '../workspace.ts';
import { DesignWorkspaceContext } from '../workspace-context.tsx';
import { createTransportDouble } from './bridge-double.ts';

beforeEach(() => {
  vi.stubGlobal('crypto', webcrypto);
  vi.spyOn(HTMLElement.prototype, 'scrollIntoView').mockImplementation(() => {});
});
afterEach(async () => { await act(async () => { cleanup(); }); vi.restoreAllMocks(); vi.unstubAllGlobals(); });

const button = (name: string) => screen.getByRole<HTMLButtonElement>('button', { name });
const image = 'data:image/png;base64,AA==';
const viewport = { w: 1024, h: 720, dpr: 2 as const };
const emptyEvents = { ok: true, value: { events: [], status: { state: 'ok' } } };

async function setup() {
  const entry: CatalogEntry = {
    sourceProjectId: 'd'.repeat(64) as CatalogEntry['sourceProjectId'], hostId: 'fixture' as CatalogEntry['hostId'],
    rootId: 'site' as CatalogEntry['rootId'], displayName: 'Sample', revision: 'sample-revision', relativePath: 'sample',
    repoIdentity: { localOnly: true }, previews: [],
    metadata: { experienceKind: 'website', launchStatus: 'available', launchUrl: 'https://example.com/plans#monthly' },
  };
  const item: InteractiveCatalogItem = { entry, freshness: 'fresh', hostLabel: 'Fixture' };
  const storage = createTransportDouble();
  storage.failWith((route) => route === 'event.read' ? emptyEvents : undefined);
  const records = createBridgeWorkspaceDocuments(storage.transport);
  const calls: (keyof PreviewParams)[] = [];
  let session: PreviewSession = { sessionId: 'test', versionId: '', generation: 0, route: '/plans', state: '#monthly',
    viewport, contentSize: { w: 1200, h: 2000 }, status: 'open', pickQualified: false };
  const preview: PreviewTransport = {
    async call<R extends keyof PreviewParams>(route: R, params: PreviewParams[R]) {
      calls.push(route);
      let value: PreviewValues[keyof PreviewValues] = null;
      if (route === 'open') {
        session = { ...session, versionId: (params as PreviewParams['open']).versionId };
        value = session;
      } else if (route === 'capture') {
        const shot: CaptureRecord = { ...session, captureId: 'sample', captureDigest: `sha256:${'a'.repeat(64)}`,
          scroll: { x: 12, y: 150 }, capturedAt: '2026-01-01T00:00:00Z' };
        value = shot;
      } else if (route === 'place' || route === 'status') value = session;
      else if (route === 'image') value = image;
      return { ok: true as const, value: value as PreviewValues[R] };
    },
  };
  const workspace = createDesignWorkspace(records, { preview, sources: { async list() { return [item]; } },
    onSelectProject: () => undefined, previewBookmark: { read: () => null, write() {} } });
  const ui = workspace.interactive;
  await ui.refresh();
  await ui.select(item);
  await ui.open(viewport);
  await ui.capture();
  const version = ui.snapshot().version!;
  const read = async () => (await loadAnnotations(createAnnotationsStorage(records), versionId(version))).document.annotations;
  const navigate = vi.fn();
  await act(async () => {
    render(<DesignWorkspaceContext.Provider value={workspace}>
      <InteractivePanel context={{ id: entry.sourceProjectId, name: entry.displayName }} navigate={navigate} />
    </DesignWorkspaceContext.Provider>);
  });
  await waitFor(() => expect(button('Visual edit').disabled).toBe(false));
  const writes = () => storage.calls.filter(({ route }) => route === 'doc.put').length;
  return { ui, storage, read, version, calls, navigate, drafts: () => reviewDraftFor(workspace, item), requests: workspace.closure.requests.store, writes, before: writes(),
    advance: () => { session = { ...session, generation: session.generation + 1 }; } };
}

function load(photo: HTMLImageElement, valid = true) {
  Object.defineProperties(photo, { naturalWidth: { value: 2048 }, naturalHeight: { value: valid ? 1440 : 3000 } });
  fireEvent.load(photo);
}

function open(trigger = 'Visual edit', valid = true) {
  const opener = button(trigger);
  opener.focus();
  fireEvent.click(opener);
  const modal = screen.getByRole('dialog', { name: /^Visual edit/u });
  const view = within(modal);
  const board = view.getByRole('button', { name: 'Edit captured image' });
  // The synthetic browser can report a failed decode before the test supplies pixel dimensions.
  const photo = within(board).getByRole<HTMLImageElement>('img', { hidden: true });
  expect(photo.getAttribute('src')).toBe(image);
  expect(screen.getByLabelText('Host live preview surface').contains(board)).toBe(false);
  load(photo, valid);
  expect(photo.hidden).toBe(!valid);
  if (valid) expect(view.getByRole('img', { name: 'Saved capture of /plans#monthly' })).toBe(photo);
  const field = (label: string) => view.getByLabelText<HTMLInputElement>(label);
  const enter = (label: string, value: string) => fireEvent.change(field(label), { target: { value } });
  const key = (key: string, extra = {}) => fireEvent.keyDown(board, { key, ...extra });
  return { modal, view, board, photo, field, enter, key, opener };
}

function quitVetoed() {
  const event = new Event('beforeunload', { cancelable: true });
  fireEvent(window, event);
  return event.defaultPrevented;
}

it('vetoes Quit on the first local comment before an area exists, then permits a fresh Quit after Save', async () => {
  const f = await setup();
  const { field, enter, view, photo, key, opener } = open();
  const comment = field('Comment (optional)');
  const capture = f.ui.snapshot().capture;
  expect(quitVetoed()).toBe(false);
  comment.focus();
  act(() => {
    enter('Comment (optional)', 'Last character ✓');
    expect(quitVetoed()).toBe(true);
  });
  expect(view.getByRole('alert').textContent).toMatch(/Unsaved visual edit.*Cancel.*quit again/u);
  expect(document.activeElement).toBe(comment);
  expect(comment.value).toBe('Last character ✓');
  expect(quitVetoed()).toBe(true);
  expect(f.writes()).toBe(f.before);
  expect(await f.read()).toEqual([]);
  expect(f.ui.snapshot().capture).toBe(capture);
  expect(photo.getAttribute('src')).toBe(image);
  for (const k of ['Enter', 'ArrowRight', 'ArrowDown', 'Enter']) key(k, { shiftKey: true });
  await act(async () => { fireEvent.click(button('Save visual edit')); });
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  expect(document.activeElement).toBe(opener);
  expect(quitVetoed()).toBe(false);
  expect(f.writes()).toBe(f.before + 1);
  const marks = await f.read();
  expect(marks).toHaveLength(1);
  expect(readVisualEdit(marks[0]!)?.note).toBe('Last character ✓');
  expect(await f.requests.listRequests()).toEqual([]);
});

it('holds an unchanged seeded region during Save and after refusal until an explicit successful Save', async () => {
  const source = { x: 12, y: 60, width: 48, height: 24 };
  const capture = { route: '/plans', state: '', viewport, scroll: { x: 0, y: 0 } };
  const initial = { ...EMPTY_EDIT, area: { source, box: source }, note: 'Seed comment' };
  const pending = Promise.withResolvers<boolean>();
  const commit = vi.fn<() => Promise<boolean>>().mockReturnValueOnce(pending.promise).mockResolvedValue(true);
  const saved = vi.fn();
  const close = vi.fn();
  render(<VisualEditDialog session={{ capture, image, version: 'v1', initial }} commit={commit}
    onSaved={saved} onClose={close} hold={null} error={null} hint="Save a local mark" />);
  const board = button('Edit captured image');
  load(within(board).getByRole<HTMLImageElement>('img', { hidden: true }));
  expect(quitVetoed()).toBe(false);
  act(() => {
    fireEvent.click(button('Save visual edit'));
    expect(quitVetoed()).toBe(true);
  });
  expect(screen.getByRole('alert').textContent).toMatch(/Saving.*Quit again/u);
  fireEvent.keyDown(board, { key: 'Escape' });
  expect(close).not.toHaveBeenCalled();
  expect(quitVetoed()).toBe(true);
  await act(async () => { pending.resolve(false); });
  expect(saved).not.toHaveBeenCalled();
  expect(screen.getByRole('alert').textContent).toContain('Could not save');
  expect(screen.getByLabelText<HTMLTextAreaElement>('Comment (optional)').value).toBe(initial.note);
  expect(quitVetoed()).toBe(true);
  expect(commit).toHaveBeenCalledOnce();
  await act(async () => { fireEvent.click(button('Save visual edit')); });
  expect(saved).toHaveBeenCalledOnce();
  expect(quitVetoed()).toBe(false);
  expect(commit).toHaveBeenCalledTimes(2);
});

it('protects incomplete field input and releases a reverted visual draft', async () => {
  const f = await setup();
  const { enter, field } = open();
  for (const [label, value] of [['Fill', '#D'], ['Size (px)', '']]) {
    enter(label, value);
    expect(quitVetoed()).toBe(true);
    expect(field(label).value).toBe(value);
    fireEvent.keyDown(field(label), { key: 'Escape' });
    expect(quitVetoed()).toBe(false);
  }
  enter('Replacement text', 'Temporary');
  expect(quitVetoed()).toBe(true);
  fireEvent.click(button('Undo visual edit'));
  expect(quitVetoed()).toBe(false);
  fireEvent.click(button('Redo visual edit'));
  expect(quitVetoed()).toBe(true);
  expect(f.writes()).toBe(f.before);
});

it.each([[760, 560], [1440, 900]])('reserves Undo before the first nested Save at %i × %i', async (width, height) => {
  vi.stubGlobal('innerWidth', width);
  vi.stubGlobal('innerHeight', height);
  const store = createToastStore();
  const undo = vi.fn();
  store.show({ tone: 'success', title: 'Added to the board', duration: Infinity, action: { label: 'Undo', onAction: undo } });
  render(<ToastStoreProvider store={store}><ToastViewport compactConfirmations /></ToastStoreProvider>);
  const stack = screen.getByRole('region', { name: 'Notifications (F8)' });
  vi.spyOn(stack, 'getBoundingClientRect').mockReturnValue(new DOMRect(width - 360, height - 70, 344, 54));
  const source = { x: 146, y: 375, width: 165, height: 68 };
  const capture = { route: '/plans', state: '', viewport, scroll: { x: 0, y: 0 } };
  const commit = vi.fn<(note: string, anchor: typeof source) => Promise<boolean>>().mockResolvedValue(true);
  const saved = vi.fn();
  render(<Dialog open title="Board review" onClose={vi.fn()}>
    <VisualEditDialog session={{ capture, image, version: 'v1', initial: { ...EMPTY_EDIT, area: { source, box: source } } }}
      commit={commit} onSaved={saved} onClose={vi.fn()} hold={null} error={null} hint="Save a local mark" />
  </Dialog>);
  const dialog = screen.getByRole('dialog', { name: /^Visual edit/u });
  const editor = within(dialog);
  expect(dialog.style.getPropertyValue('--hqw-edit-footer-right')).toBe('360px');
  expect(dialog.style.getPropertyValue('--hqw-edit-footer-height')).toBe('70px');
  const board = editor.getByRole('button', { name: 'Edit captured image' });
  expect(document.activeElement).toBe(board);
  load(within(board).getByRole<HTMLImageElement>('img', { hidden: true }));
  const field = editor.getByLabelText('Replacement text');
  field.focus();
  fireEvent.change(field, { target: { value: 'New title' } });
  expect(document.activeElement).toBe(field);
  await act(async () => { fireEvent.click(editor.getByRole('button', { name: 'Save visual edit' })); });
  expect(commit).toHaveBeenCalledExactlyOnceWith(expect.stringContaining('New title'), source);
  expect(saved).toHaveBeenCalledOnce();
  expect(undo).not.toHaveBeenCalled();
  fireEvent.click(within(stack).getByRole('button', { name: 'Undo' }));
  expect(undo).toHaveBeenCalledOnce();
});

it('fits late and expanded notifications without moving actions on expiry or retaining a stale window size', async () => {
  await setup();
  render(<ToastViewport />);
  const stack = screen.getByRole('region', { name: 'Notifications (F8)' });
  const bounds = vi.spyOn(stack, 'getBoundingClientRect').mockReturnValue(new DOMRect());
  let measure!: () => void;
  const disconnected = vi.fn();
  vi.stubGlobal('ResizeObserver', class {
    readonly callback: () => void;
    constructor(callback: () => void) { this.callback = callback; }
    observe(target: Element) { if (target === stack) measure = this.callback; }
    disconnect() { if (measure === this.callback) disconnected(); }
  });
  const { modal, board } = open();
  const inset = (name: string) => modal.style.getPropertyValue(`--hqw-edit-${name}`);
  expect(inset('footer-right')).toBe('0px');
  bounds.mockReturnValue(new DOMRect(window.innerWidth - 360, window.innerHeight - 100.5, 344, 84.5));
  measure();
  expect(inset('footer-height')).toBe('101px');
  bounds.mockReturnValue(new DOMRect());
  measure();
  expect(inset('footer-right')).toBe('360px');
  expect(inset('footer-height')).toBe('101px');
  bounds.mockReturnValue(new DOMRect(window.innerWidth - 360, window.innerHeight / 2, 344, window.innerHeight / 2 - 16));
  measure();
  expect(inset('side')).toBe('360px');
  expect(inset('footer-right')).toBe('0px');
  expect(inset('footer-height')).toBe('0px');
  bounds.mockReturnValue(new DOMRect(window.innerWidth - 360, window.innerHeight - 70, 344, 54));
  measure();
  expect(inset('side')).toBe('0px');
  expect(inset('footer-height')).toBe('101px');
  vi.stubGlobal('innerWidth', 600);
  bounds.mockReturnValue(new DOMRect(240, window.innerHeight - 70, 344, 54));
  fireEvent(window, new Event('resize'));
  expect(inset('footer-bottom')).toBe('70px');
  expect(inset('footer-right')).toBe('0px');
  expect(document.activeElement).toBe(board);
  fireEvent.click(button('Cancel'));
  expect(disconnected).toHaveBeenCalledOnce();
});

it('previews a scaled drag on the actual image, cancels interrupted gestures and saves one version-bound region', async () => {
  const f = await setup();
  const { board, photo, field, enter, view, key, opener } = open();
  expect(document.activeElement).toBe(board);
  vi.spyOn(photo, 'getBoundingClientRect').mockReturnValue(new DOMRect(40, 20, 512, 360));
  Object.defineProperty(board, 'setPointerCapture', { value: vi.fn() });
  const pointer = (type: string, clientX: number, clientY: number, target: Element = board) => fireEvent(target,
    Object.assign(new Event(type, { bubbles: true, cancelable: true }), { pointerId: 7, isPrimary: true, button: 0, clientX, clientY }));
  const handle = (name: string) => board.querySelector(`[data-adjust="${name}"]`)!;
  pointer('pointerdown', 240, 180);
  pointer('pointerup', 90, 100);
  expect(field('X position').value).toBe('112');
  expect(field('Y position').value).toBe('310');
  pointer('pointerdown', 120, 120, handle('move'));
  pointer('pointermove', 250, 250);
  pointer('pointercancel', 250, 250);
  pointer('pointerup', 250, 250);
  expect(field('X position').value).toBe('112');
  pointer('pointerdown', 120, 120, handle('move'));
  pointer('pointerup', 132, 128);
  pointer('pointerdown', 252, 188, handle('se'));
  pointer('pointermove', 260, 190);
  pointer('pointerup', 272, 192);
  expect(field('Width').value).toBe('340');
  fireEvent.click(button('Undo visual edit'));
  expect(field('Width').value).toBe('300');
  fireEvent.click(button('Redo visual edit'));
  expect(field('Height').value).toBe('168');
  key('ArrowRight', { shiftKey: true });
  key('ArrowUp', { altKey: true });
  enter('Replacement text', 'Try <b>this</b>');
  enter('Size (px)', '26');
  enter('Weight', '700');
  fireEvent.click(view.getByRole('radio', { name: 'Align right' }));
  enter('Text color', '#ffeeaa');
  enter('Fill', '#123abc');
  enter('Radius (px)', '12');
  enter('Comment (optional)', 'Make this easier to see.');
  expect(board.textContent).toBe('Try <b>this</b>');
  expect(board.querySelector('b, a')).toBeNull();
  fireEvent.click(view.getByRole('radio', { name: 'Original' }));
  expect(board.querySelector('[data-adjust]')).toBeNull();
  expect(board.querySelector('img')).toBe(photo);
  expect(button('Save visual edit').disabled).toBe(true);
  fireEvent.click(view.getByRole('radio', { name: 'Mockup' }));
  expect(f.writes()).toBe(f.before);
  await act(async () => { fireEvent.click(button('Save visual edit')); });
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  expect(document.activeElement).toBe(opener);
  const [mark] = await f.read();
  expect(f.writes()).toBe(f.before + 1);
  expect(mark?.anchor).toMatchObject({ versionId: f.version, captureDigest: f.ui.snapshot().capture?.captureDigest, viewport,
    scroll: { x: 12, y: 150 }, route: '/plans', state: '#monthly',
    target: { kind: 'region', rect: { x: 112, y: 310, width: 300, height: 160 } } });
  expect(readVisualEdit(mark!)).toMatchObject({ area: { box: { x: 146, y: 326, width: 340, height: 167 } },
    text: 'Try <b>this</b>', color: '#FFEEAA', fill: '#123ABC', radius: 12, weight: 700, size: 26, align: 'right', note: 'Make this easier to see.' });
  expect(f.calls.filter((route) => !['status', 'place'].includes(route))).toEqual(['open', 'capture', 'image']);
  expect(await f.requests.listRequests()).toEqual([]);
  expect(f.navigate).not.toHaveBeenCalled();
});

it('samples the original PNG at device scale and keeps unreadable pixels, Escape and undo local', async () => {
  const f = await setup();
  const { board, photo, field, key, view } = open();
  vi.spyOn(photo, 'getBoundingClientRect').mockReturnValue(new DOMRect(40, 20, 512, 360));
  const drawImage = vi.fn();
  const getImageData = vi.fn(() => ({ data: new Uint8ClampedArray([43, 160, 121, 255]) }));
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({ drawImage, getImageData } as unknown as CanvasRenderingContext2D);
  for (const k of ['Enter', 'ArrowRight', 'ArrowDown', 'Enter']) key(k, { shiftKey: true });
  const original = field('Fill').value;
  fireEvent.click(button('Sample fill from capture'));
  expect(board.querySelector('[data-adjust]')).toBeNull();
  expect(button('Save visual edit').disabled).toBe(true);
  fireEvent.click(board, { detail: 1, clientX: 90, clientY: 100 });
  expect(drawImage).toHaveBeenCalledWith(photo, 200, 320, 1, 1, 0, 0, 1, 1);
  expect(field('Fill').value).toBe('#2BA079');
  expect(board.querySelector('[data-adjust]')).not.toBeNull();
  key('z', { metaKey: true });
  expect(field('Fill').value).toBe(original);
  const textColor = field('Text color').value;
  getImageData.mockReturnValueOnce({ data: new Uint8ClampedArray([1, 2, 3, 0]) });
  fireEvent.click(button('Sample text color from capture'));
  key('ArrowRight');
  key('Enter');
  expect(view.getByText(/opaque pixel/u)).toBeTruthy();
  expect(field('Text color').value).toBe(textColor);
  key('Escape');
  expect(button('Save visual edit').disabled).toBe(false);
  expect(f.writes()).toBe(f.before);
});

async function startRegion() {
  const f = await setup();
  fireEvent.click(button('Mark capture'));
  const editor = within(screen.getByRole('region', { name: 'Comment on capture' }));
  load(editor.getByRole<HTMLImageElement>('img'));
  fireEvent.click(button('Region'));
  const drawing = button('Mark captured image');
  for (const key of ['Enter', 'ArrowLeft', 'ArrowUp', 'Enter']) fireEvent.keyDown(drawing, { key, shiftKey: true });
  fireEvent.change(editor.getByLabelText('Comment'), { target: { value: 'Change the title' } });
  // Commit the private comment before opening the mockup. Whether its timer
  // fires during a long edit must not change which annotation writes we expect.
  const drafts = f.drafts();
  await act(async () => { await drafts.flush(); });
  return { f, drafts, editor };
}

it('keeps the last visual character and Quit protection when a poll retires the region after a veto', async () => {
  const { f, drafts } = await startRegion();
  const before = f.writes();
  const seed = drafts.snapshot().entries[0];
  const { enter, field, view, modal } = open('Mock up area');
  const comment = 'Keep this separate from the region!';
  enter('Replacement text', 'Next sailing');
  enter('Comment (optional)', comment);
  expect(quitVetoed()).toBe(true);
  f.advance();
  await act(async () => { await f.ui.poll(); });
  await waitFor(() => expect(f.ui.snapshot().capture).toBeNull());
  expect(screen.queryByRole('region', { name: 'Comment on capture', hidden: true })).toBeNull();
  expect(screen.getByRole('dialog', { name: /^Visual edit/u })).toBe(modal);
  expect(quitVetoed()).toBe(true);
  expect(view.getByRole('alert').textContent).toMatch(/Quit paused.*capture or comment changed/u);
  for (const [label, value] of [['Comment (optional)', comment], ['Replacement text', 'Next sailing']]) {
    const input = field(label);
    expect(input.readOnly).toBe(true);
    expect(input.closest('fieldset[disabled]')).toBeNull();
    expect(input.value).toBe(value);
    input.focus();
    input.select();
    expect(input.value.slice(input.selectionStart!, input.selectionEnd!)).toBe(value);
  }
  expect(button('Save visual edit').disabled).toBe(true);
  fireEvent.click(button('Save visual edit'));
  fireEvent.click(view.getByRole('button', { name: 'Cancel' }));
  fireEvent.click(button('Keep editing'));
  expect(field('Comment (optional)').value).toBe(comment);
  expect(quitVetoed()).toBe(true);
  fireEvent.click(view.getByRole('button', { name: 'Cancel' }));
  fireEvent.click(button('Discard draft'));
  expect(quitVetoed()).toBe(false);
  expect(drafts.snapshot().entries[0]).toBe(seed);
  expect(drafts.snapshot().entries[0]?.text).toBe('Change the title');
  expect(f.writes()).toBe(before);
  expect(await f.read()).toEqual([]);
  expect(await f.requests.listRequests()).toEqual([]);
});

it('requires deliberate discard even if a live session ends before the first Quit attempt', async () => {
  const f = await setup();
  const { enter, field, view } = open();
  enter('Comment (optional)', 'Hold this last word');
  await act(async () => { await f.ui.deactivate(); });
  expect(f.ui.snapshot().session).toBeNull();
  expect(field('Comment (optional)').value).toBe('Hold this last word');
  expect(button('Save visual edit').disabled).toBe(true);
  fireEvent.click(view.getByRole('button', { name: 'Cancel' }));
  expect(quitVetoed()).toBe(true);
  fireEvent.click(button('Discard draft'));
  expect(quitVetoed()).toBe(false);
  expect(f.writes()).toBe(f.before);
  expect(await f.read()).toEqual([]);
});

it('saves the reviewed mockup without clearing a newer note in the underlying region', async () => {
  const { f, drafts } = await startRegion();
  const seed = drafts.snapshot().entries[0]!;
  const { enter, field } = open('Mock up area');
  enter('Comment (optional)', 'Visual note');
  expect(quitVetoed()).toBe(true);
  await act(async () => {
    drafts.set({ ...seed, text: 'Newer region note' });
    await drafts.flush();
  });
  expect(field('Comment (optional)').value).toBe('Visual note');
  await act(async () => { fireEvent.click(button('Save visual edit')); });
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  expect(quitVetoed()).toBe(false);
  expect(drafts.snapshot().entries).toEqual([{ ...seed, text: 'Newer region note' }]);
  const marks = await f.read();
  expect(marks).toHaveLength(1);
  expect(readVisualEdit(marks[0]!)?.note).toBe('Visual note');
});

it('starts with a keyboard region, preserves a canceled draft and updates one mark without changing its identity or inclusion', async () => {
  const { f, drafts, editor } = await startRegion();
  const writes = () => f.storage.calls.filter(call => call.route === 'doc.put').slice(f.before)
    .map(call => call.params as DesignServiceParams['doc.put']);
  const draftKey = writes()[0]?.key;
  expect(draftKey).toMatch(/^design\/projects\/design\.projects\/review-drafts\/[a-f0-9]{64}$/u);
  expect(writes()[0]?.value).toMatchObject({ entries: [{ kind: 'comment', text: 'Change the title', version: f.version, tool: 'box' }] });
  const first = open('Mock up area');
  expect(first.field('Comment (optional)').value).toBe('Change the title');
  expect(quitVetoed()).toBe(false);
  first.enter('Comment (optional)', 'Only in the mockup');
  expect(quitVetoed()).toBe(true);
  expect(first.field('Comment (optional)').value).toBe('Only in the mockup');
  expect(drafts.snapshot().entries).toMatchObject([{ text: 'Change the title' }]);
  first.enter('Width', '240');
  first.key('Escape');
  expect(document.activeElement).toBe(button('Keep editing'));
  expect(quitVetoed()).toBe(true);
  fireEvent.click(button('Keep editing'));
  expect(document.activeElement).toBe(first.board);
  expect(quitVetoed()).toBe(true);
  first.key('Escape');
  fireEvent.click(first.view.getByRole('button', { name: 'Discard draft' }));
  expect(quitVetoed()).toBe(false);
  expect((editor.getByLabelText('Comment') as HTMLTextAreaElement).value).toBe('Change the title');
  expect(writes().map(write => write.key)).toEqual([draftKey]);
  const second = open('Mock up area');
  second.enter('Replacement text', 'Title');
  second.enter('Width', '240');
  second.enter('Height', '64');
  await act(async () => { fireEvent.click(button('Save visual edit')); });
  // The controller renders the new mark while its storage write is still in flight.
  // Wait for the editor to close and the actual checkbox to accept input.
  const include = () => screen.getByRole<HTMLInputElement>('checkbox', { name: 'Include A' });
  await waitFor(() => {
    expect(screen.queryByRole('region', { name: 'Comment on capture' })).toBeNull();
    expect(include().disabled).toBe(false);
  });
  expect(include().checked).toBe(true);
  fireEvent.click(include());
  expect(include().checked).toBe(false);
  await act(async () => { await drafts.flush(); });
  const markKey = ANNOTATIONS_KEY_ROOT + f.version;
  expect(writes().map(write => write.key)).toEqual([draftKey, markKey, draftKey]);
  expect(writes()[2]?.value).toMatchObject({ entries: [] });
  const [initial] = await f.read();
  const reopened = open('Edit mockup');
  expect(reopened.field('Replacement text').value).toBe('Title');
  expect(reopened.field('Width').value).toBe('240');
  expect(button('Update visual edit').disabled).toBe(true);
  expect(quitVetoed()).toBe(false);
  reopened.enter('Replacement text', 'Revised');
  expect(quitVetoed()).toBe(true);
  reopened.key('ArrowDown', { altKey: true, shiftKey: true });
  await act(async () => { fireEvent.click(button('Update visual edit')); });
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  expect(quitVetoed()).toBe(false);
  const saved = await f.read();
  expect(saved).toHaveLength(1);
  expect(saved[0]).toMatchObject({ id: initial!.id, letter: 'A', anchor: initial!.anchor });
  expect(readVisualEdit(saved[0]!)).toMatchObject({ text: 'Revised', area: { box: { width: 240, height: 74 } } });
  expect(include().checked).toBe(false);
  await act(async () => { fireEvent.click(button('Undo')); });
  await waitFor(() => expect(button('Redo').disabled).toBe(false));
  expect(f.ui.snapshot().error).toBeNull();
  expect(writes().map(write => write.key)).toEqual([draftKey, markKey, draftKey, markKey, markKey]);
  expect(await f.read()).toEqual([initial]);
  expect(include().checked).toBe(false);
  expect(await f.requests.listRequests()).toEqual([]);
});

it('refuses mismatched pixels and a stale host generation before writing', async () => {
  const f = await setup();
  const invalid = open('Visual edit', false);
  expect(invalid.board.getAttribute('aria-disabled')).toBe('true');
  expect(button('Save visual edit').disabled).toBe(true);
  fireEvent.click(button('Cancel'));
  const { key, enter, field } = open();
  for (const k of ['Enter', 'ArrowRight', 'ArrowDown', 'Enter']) key(k, { shiftKey: true });
  for (const [label, value] of [['Width', '5000'], ['Fill', '#D']]) {
    enter(label, value);
    fireEvent.click(button('Save visual edit'));
    expect(document.activeElement).toBe(field(label));
    expect(f.writes()).toBe(f.before);
    fireEvent.keyDown(field(label), { key: 'Escape' });
    expect(field(label).getAttribute('aria-invalid')).toBeNull();
  }
  expect(button('Save visual edit').disabled).toBe(false);
  f.advance();
  await act(async () => { fireEvent.click(button('Save visual edit')); });
  await waitFor(() => expect(f.ui.snapshot().capture).toBeNull());
  expect(button('Save visual edit').disabled).toBe(true);
  expect(f.writes()).toBe(f.before);
  expect(await f.read()).toEqual([]);
});

it('keeps an unresolved write on hold without retrying or creating a request', async () => {
  const f = await setup();
  const { key, view, enter, field } = open();
  for (const k of ['Enter', 'ArrowRight', 'ArrowDown', 'Enter']) key(k, { shiftKey: true });
  enter('Comment (optional)', 'Keep this text');
  f.storage.failWith((route) => route === 'doc.put' ? { ok: false, kind: 'unknown' } : route === 'event.read' ? emptyEvents : undefined);
  await act(async () => { fireEvent.click(button('Save visual edit')); });
  await waitFor(() => expect(f.ui.snapshot().held).toBe(true));
  expect(view.getByRole('alert').textContent).toMatch(/unresolved/u);
  expect(quitVetoed()).toBe(true);
  expect(view.getByRole('alert').textContent).toMatch(/Quit paused.*unresolved/u);
  expect(field('Comment (optional)').value).toBe('Keep this text');
  expect(button('Save visual edit').disabled).toBe(true);
  fireEvent.click(button('Save visual edit'));
  fireEvent.click(button('Cancel'));
  expect(quitVetoed()).toBe(true);
  fireEvent.click(button('Discard draft'));
  expect(quitVetoed()).toBe(false);
  expect(f.writes()).toBe(f.before + 1);
  expect(await f.requests.listRequests()).toEqual([]);
});
