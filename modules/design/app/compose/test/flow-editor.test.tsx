// @vitest-environment happy-dom
import { webcrypto } from 'node:crypto';
import { Suspense, useState } from 'react';
import { act, cleanup, fireEvent, render, renderHook, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createToastStore, Dialog, ToastStoreProvider, ToastViewport } from '@hq/ui';
import { appendVersion, finishDraft, newFlow } from '../../../flows/src/authoring.ts';
import { flowId, hotspotId, projectId, screenId, versionId, type FlowDocument } from '../../../flows/src/contract.ts';
import { createFlowRepository } from '../../../flows/src/repository.ts';
import type { DesignSectionProps, JsonValue } from '../../../ui/contract.ts';
import { itemSub } from '../../../ui/src/navigation.ts';
import { createFlowsStorage } from '../../storage/index.ts';
import { projectScreens } from '../flow-authoring.ts';
import { useFlowCapturePreviews } from '../flow-captures.ts';
import { FlowEditor } from '../views/FlowEditor.tsx';
import { FlowsView } from '../views/FlowsView.tsx';
import { createDesignWorkspace } from '../workspace.ts';
import { DesignWorkspaceContext } from '../workspace-context.tsx';
import { alpha, dataUrl, durableFixture, png, saveVersion } from './content-fixtures.ts';

beforeEach(() => vi.stubGlobal('crypto', webcrypto));
afterEach(() => { cleanup(); vi.unstubAllGlobals(); vi.restoreAllMocks(); });

async function library({ distinctViews = false } = {}) {
  const f = durableFixture();
  for (const [n, id] of ['first', 'second', 'third'].entries()) {
    await saveVersion(f, alpha, { id, view: distinctViews ? id : undefined, route: `/${id}`, digest: f.store(png(n + 1, 16, 32)) });
  }
  const workspace = createDesignWorkspace(f.documents);
  const repository = createFlowRepository(createFlowsStorage(f.documents));
  const project = projectId(alpha.id);
  const versions = projectScreens(await workspace.readContent(alpha));
  async function insert(id: string, title: string) {
    let draft = { ...newFlow(project, flowId(id)), title };
    for (const version of versions) draft = appendVersion(draft, version, screenId(`${id}-${version.versionId}`));
    const checked = finishDraft(draft, null);
    if (!checked.ok) throw new Error(checked.reason);
    await repository.save(checked.flow, null);
    workspace.contentEvents.notify(alpha.id);
    return checked.flow;
  }
  let data: JsonValue | undefined;
  const props: Omit<DesignSectionProps, 'sub' | 'subExplicit' | 'navigateSub'> = {
    context: alpha, appearance: 'light', sectionId: 'flows',
    state: { read: () => data, write: (value) => { data = value; return true; } },
    navigate: () => undefined, proposeProjectSwitch: () => undefined, onCommand: () => () => undefined,
    surface: (kind) => ({ 'data-hqd-surface': kind, style: { colorScheme: 'normal', filter: 'none', mixBlendMode: 'normal',
      opacity: 1, isolation: 'isolate', forcedColorAdjust: 'none', backgroundColor: 'transparent' } }),
  };
  function View({ route }: { route: string | null }) {
    const [sub, setSub] = useState(route);
    return <DesignWorkspaceContext.Provider value={workspace}>
      <Suspense fallback={<p>Loading flows</p>}>
        <FlowsView {...props} sub={sub} subExplicit={sub !== null} navigateSub={setSub} />
      </Suspense>
    </DesignWorkspaceContext.Provider>;
  }
  async function mount(route: string | null = null) {
    let result!: ReturnType<typeof render>;
    await act(async () => {
      result = render(<View route={route} />);
      for (let i = 0; i < 4; i += 1) await new Promise((resolve) => setTimeout(resolve, 0));
    });
    await screen.findByRole('button', { name: 'New flow' });
    return result;
  }
  return { f, insert, mount, repository, project, workspace };
}

const button = (name: string) => screen.getByRole('button', { name });
const mode = (name: string) => fireEvent.click(screen.getByRole('radio', { name }));
const current = () => document.querySelector('[data-player]')?.getAttribute('data-current');
const stage = () => document.querySelector<HTMLElement>('[data-stage]')!;
const key = (value: string) => fireEvent.keyDown(stage(), { key: value });

describe('Flow editor footer', () => {
  function notifications(undo?: () => void) {
    const store = createToastStore();
    if (undo) store.show({ tone: 'success', title: 'Placed on board', duration: Infinity, action: { label: 'Undo', onAction: undo } });
    store.show({ tone: 'success', title: 'Saved “Checkout” in Flows', duration: Infinity });
    render(<ToastStoreProvider store={store}><ToastViewport compactConfirmations /></ToastStoreProvider>);
    return screen.getByRole('region', { name: 'Notifications (F8)' });
  }

  async function openEditor() {
    const { f, insert, workspace } = await library({ distinctViews: true });
    const flow = await insert('checkout', 'Checkout');
    await saveVersion(f, alpha, { id: 'revised', view: 'first', route: '/first', digest: f.store(png(4, 16, 32)) });
    const versions = projectScreens(await workspace.readContent(alpha));
    const save = vi.fn(async (_next: FlowDocument) => ({ status: 'saved' as const, undo: null }));
    const close = vi.fn();
    const { unmount } = render(<FlowEditor initial={flow} original={flow} initialScreen={flow.start}
      versions={versions} readCapture={null} onSave={save} onClose={close} onProjects={vi.fn()} />);
    const dialog = screen.getByRole('dialog', { name: 'Edit flow' });
    return { dialog, save, close, unmount, field: within(dialog).getByLabelText<HTMLInputElement>('Flow name') };
  }

  it.each([[760, 560], [1440, 900]])('reserves space before editing at %i × %i and holds it through expiry', async (width, height) => {
    vi.stubGlobal('innerWidth', width);
    vi.stubGlobal('innerHeight', height);
    const stack = notifications();
    const bounds = vi.spyOn(stack, 'getBoundingClientRect').mockReturnValue(new DOMRect(width - 360, height - 60, 344, 44));
    let measure!: () => void;
    const disconnected = vi.fn();
    vi.stubGlobal('ResizeObserver', class {
      readonly callback: () => void;
      constructor(callback: () => void) { this.callback = callback; }
      observe(target: Element) { if (target === stack) measure = this.callback; }
      disconnect() { if (measure === this.callback) disconnected(); }
    });
    const { dialog, field, save, unmount } = await openEditor();
    const inset = (edge: string) => dialog.style.getPropertyValue(`--hqd-flow-${edge}`);
    expect(inset('bottom')).toBe('60px');
    expect(inset('right')).toBe('0px');
    expect(document.activeElement).toBe(field);
    fireEvent.click(button('Replace version'));
    const picker = within(dialog).getByLabelText('Replacement version');
    fireEvent.change(picker, { target: { value: 'revised' } });
    expect(button('Save changes').getAttribute('aria-disabled')).toBeNull();
    bounds.mockReturnValue(new DOMRect(width - 360, height - 108.5, 344, 92.5));
    measure();
    expect(inset('bottom')).toBe('109px');
    bounds.mockReturnValue(new DOMRect(width - 360, height / 2, 344, height / 2 - 16));
    measure();
    expect(inset('right')).toBe('360px');
    expect(inset('bottom')).toBe('0px');
    bounds.mockReturnValue(new DOMRect());
    measure();
    expect(inset('right')).toBe('0px');
    expect(inset('bottom')).toBe('109px');
    fireEvent(window, new Event('resize'));
    expect(inset('bottom')).toBe('0px');
    expect(document.activeElement).toBe(picker);
    await act(async () => { fireEvent.click(button('Save changes')); });
    expect(save).toHaveBeenCalledOnce();
    expect(save.mock.calls[0]![0].screens.map(step => step.versionId)).toEqual(['revised', 'second', 'third']);
    expect(save.mock.calls[0]![0].hotspots).toEqual([]);
    unmount();
    expect(disconnected).toHaveBeenCalledOnce();
  });

  it('keeps notification Undo separate from draft Undo and restores focus through F8, discard and Tab', async () => {
    const undo = vi.fn();
    const stack = notifications(undo);
    const { dialog, field, save, close } = await openEditor();
    const notifyUndo = within(stack).getByRole('button', { name: 'Undo' });
    fireEvent.change(field, { target: { value: 'Draft' } });
    const platform = within(dialog).getByLabelText('Platform');
    platform.focus();
    fireEvent.keyDown(platform, { key: 'F8' });
    expect(document.activeElement).toBe(notifyUndo);
    fireEvent.keyDown(notifyUndo, { key: 'F8' });
    expect(document.activeElement).toBe(platform);
    const overlay = render(<Dialog open title="Review" onClose={vi.fn()}><button>Review now</button></Dialog>);
    act(() => notifyUndo.focus());
    expect(document.activeElement).toBe(button('Review now'));
    overlay.unmount();
    expect(document.activeElement).toBe(platform);
    fireEvent.keyDown(platform, { key: 'Escape' });
    const keep = button('Keep editing');
    expect(document.activeElement).toBe(keep);
    fireEvent.keyDown(keep, { key: 'Enter', metaKey: true });
    fireEvent.keyDown(keep, { key: 'Escape' });
    expect(document.activeElement).toBe(platform);
    button('Cancel').focus();
    fireEvent.click(button('Cancel'));
    fireEvent.click(button('Keep editing'));
    expect(document.activeElement).toBe(button('Cancel'));
    platform.focus();
    fireEvent.keyDown(platform, { key: 'Enter', ctrlKey: true, repeat: true });
    fireEvent.keyDown(platform, { key: 'Enter', ctrlKey: true, isComposing: true });
    expect(save).not.toHaveBeenCalled();
    expect(close).not.toHaveBeenCalled();
    field.focus();
    fireEvent.keyDown(field, { key: 'Tab', shiftKey: true });
    expect(document.activeElement).toBe(button('Save changes'));
    fireEvent.keyDown(button('Save changes'), { key: 'Tab' });
    expect(document.activeElement).toBe(field);
    fireEvent.click(notifyUndo);
    expect(undo).toHaveBeenCalledOnce();
    expect(field.value).toBe('Draft');
    const draftUndo = within(dialog).getByRole('button', { name: 'Undo' });
    draftUndo.focus();
    fireEvent.keyDown(draftUndo, { key: 'z', ctrlKey: true });
    expect(field.value).toBe('Checkout');
    fireEvent.click(button('Cancel'));
    expect(close).toHaveBeenCalledOnce();
  });
});

describe('Flows workspace with stored project versions', () => {
  it('authors a named flow, keeps drawing and fields in source pixels, edits it, then undoes the exact saved change', async () => {
    const { mount, repository, project } = await library();
    await mount();
    await act(async () => { fireEvent.click(button('New flow')); });
    const editor = await screen.findByRole('dialog', { name: 'New flow' });
    const action = (name: string) => fireEvent.click(within(editor).getByRole('button', { name }));
    expect(button('Create flow').getAttribute('aria-disabled')).toBe('true');
    action('Create flow');
    expect(await repository.listForProject(project)).toEqual([]);
    fireEvent.change(within(editor).getByLabelText('Flow name'), { target: { value: 'Enroll' } });
    action('Add screen');
    action('Add screen');
    action('Add screen');
    action('Earlier');
    action('Set as start');
    const steps = () => [...editor.querySelectorAll<HTMLElement>('[data-flow-step]')];
    const ids = steps().map((element) => element.dataset.flowStep);
    expect(steps()[1]!.textContent).toContain('Version third');
    expect(steps()[1]!.textContent).toContain('Start');
    action('Remove screen');
    expect(steps()).toHaveLength(2);
    action('Undo');
    expect(steps().map((element) => element.dataset.flowStep)).toEqual(ids);
    action('Add link');
    const drawing = editor.querySelector<HTMLElement>('[data-flow-drawing]')!;
    Object.defineProperty(drawing, 'setPointerCapture', { value: vi.fn() });
    vi.spyOn(drawing, 'getBoundingClientRect').mockReturnValue(new DOMRect(10, 20, 160, 320));
    const pointer = { pointerId: 7, isPrimary: true, button: 0 };
    fireEvent.pointerDown(drawing, { ...pointer, clientX: 30, clientY: 60 });
    fireEvent.pointerUp(drawing, { ...pointer, clientX: 130, clientY: 110 });
    expect((within(editor).getByLabelText('Width') as HTMLInputElement).value).toBe('200');
    fireEvent.change(within(editor).getByLabelText('X'), { target: { value: '48' } });
    fireEvent.change(within(editor).getByLabelText('Link name'), { target: { value: 'Try again' } });
    fireEvent.change(within(editor).getByLabelText('Destination'), { target: { value: `screen:${ids[0]}` } });
    // The confirmed write refreshes the saved library through Suspense.
    await act(async () => { action('Create flow'); });
    await waitFor(() => expect(current()).toBe(ids[1]));
    const [created] = await repository.listForProject(project);
    expect(created!.title).toBe('Enroll');
    expect(created!.screens.map((item) => item.versionId)).toEqual(['first', 'third', 'second']);
    expect(created!.start).toBe(ids[1]);
    expect(created!.hotspots[0]).toMatchObject({
      label: 'Try again', screenId: ids[1], rect: { x: 48, y: 80, width: 200, height: 100 },
      transition: { target: { kind: 'screen', screenId: ids[0] } },
    });
    await act(async () => { key('h'); });
    expect(button('Links').getAttribute('aria-pressed')).toBe('true');
    const link = stage().querySelector<HTMLButtonElement>('button[data-edge-id]')!;
    expect(link.dataset.edgeId).toBe(created!.hotspots[0]!.id);
    expect(link.dataset.from).toBe(ids[1]);
    expect(link.dataset.to).toBe(`screen:${ids[0]}`);
    await act(async () => { fireEvent.click(link); });
    await waitFor(() => expect(current()).toBe(ids[0]));
    await act(async () => { fireEvent.click(button('Back')); });
    await waitFor(() => expect(current()).toBe(ids[1]));
    await act(async () => { fireEvent.click(button('Edit flow')); });
    const edit = await screen.findByRole('dialog', { name: 'Edit flow' });
    fireEvent.click(within(edit).getByRole('button', { name: 'Remove link' }));
    await act(async () => { fireEvent.click(within(edit).getByRole('button', { name: 'Save changes' })); });
    const undo = await screen.findByRole('button', { name: 'Undo edit' });
    await act(async () => { fireEvent.click(undo); });
    await waitFor(async () => expect(await repository.load(created!.id)).toMatchObject({ status: 'ok', revision: 3, flow: created }));
    await waitFor(() => expect(screen.queryByRole('button', { name: 'Undo edit' })).toBeNull());
  });

  it('replaces only the selected step, keeps both links and old feedback, and supports draft and saved undo', async () => {
    const { f, insert, mount, repository } = await library({ distinctViews: true });
    const flow = await insert('checkout', 'Checkout');
    const [a, b, c] = flow.screens;
    const rect = { x: 10, y: 20, width: 90, height: 32 };
    const original: FlowDocument = { ...flow, hotspots: [
      { id: hotspotId('next'), label: 'Continue', screenId: a!.id, rect,
        transition: { target: { kind: 'route', route: b!.route }, animation: 'push', durationMs: 200 } },
      { id: hotspotId('finish'), label: 'Finish', screenId: b!.id, rect,
        transition: { target: { kind: 'screen', screenId: c!.id }, animation: 'fade', durationMs: 100 } },
    ] };
    await repository.save(original, 1);
    const { controller } = (await f.workspace.annotationSessionFor(alpha, { selection: 'second' }))!;
    controller.selectTool('comment');
    controller.draw('comment', [{ x: 32, y: 44 }], 'Only on the original capture');
    await controller.save();
    const oldFeedback = f.double.documents.get('design/annotations/second');
    expect(oldFeedback?.value).toMatchObject({ annotations: [{ note: 'Only on the original capture', anchor: { versionId: 'second' } }] });
    const bytes = png(4, 16, 32);
    const digest = f.store(bytes);
    await saveVersion(f, alpha, { id: 'b2', view: 'second', route: '/second', digest });
    await saveVersion(f, alpha, { id: 'b3', view: 'second', route: '/second', digest: f.store(png(5, 16, 32)) });
    await saveVersion(f, alpha, { id: 'elsewhere', view: 'second', route: '/other', digest });
    await mount();
    await act(async () => { fireEvent.click(button('Edit flow')); });
    const editor = await screen.findByRole('dialog', { name: 'Edit flow' });
    const step = editor.querySelector<HTMLElement>('[data-flow-step="checkout-second"]')!;
    expect(button('Replace version').getAttribute('aria-disabled')).toBe('true');
    fireEvent.click(step);
    fireEvent.click(button('Replace version'));
    const picker = within(editor).getByRole<HTMLSelectElement>('combobox', { name: 'Replacement version' });
    expect(document.activeElement).toBe(picker);
    expect(picker.value).toBe('second');
    const identity = within(editor).getByText('Version ID').closest('details')!;
    expect(identity.open).toBe(false);
    expect(identity.querySelector('code')?.textContent).toBe('second');
    expect([...picker.options].filter((item) => !item.disabled).map((item) => item.value)).toEqual(['second', 'b2', 'b3']);
    expect(picker.querySelector<HTMLOptionElement>('[value="elsewhere"]')?.disabled).toBe(true);
    fireEvent.change(picker, { target: { value: 'elsewhere' } });
    expect(step.textContent).toContain('v1 · Version second');
    expect(button('Save changes').getAttribute('aria-disabled')).toBe('true');
    const replace = () => fireEvent.change(picker, { target: { value: 'b2' } });
    replace();
    expect([...picker.options].map((item) => item.value)).toEqual(['second', 'b2', 'b3', 'elsewhere']);
    expect(step.textContent).toContain('v2 · Version b2');
    expect(identity.querySelector('code')?.textContent).toBe('b2');
    expect(identity.parentElement?.querySelector('[role="status"]')?.textContent).toBe('Step 2 · v2 · Version b2');
    expect(step.getAttribute('aria-current')).toBe('step');
    fireEvent.keyDown(picker, { key: 'z', metaKey: true });
    expect(picker.value).toBe('second');
    expect(identity.querySelector('code')?.textContent).toBe('second');
    expect(button('Save changes').getAttribute('aria-disabled')).toBe('true');
    replace();
    await waitFor(() => expect(editor.querySelector('[data-flow-drawing] img')?.getAttribute('src')).toBe(dataUrl(bytes)));
    await act(async () => { fireEvent.keyDown(picker, { key: 'Enter', metaKey: true }); });
    await screen.findByRole('button', { name: 'Undo edit' });
    const expected = { ...original, screens: [a, { ...b, versionId: versionId('b2'), captureDigest: digest }, c] };
    expect(await repository.load(flow.id)).toMatchObject({ status: 'ok', revision: 3, flow: expected });
    expect(current()).toBe(b!.id);
    await act(async () => { key('r'); });
    expect(current()).toBe(a!.id);
    const next = stage().querySelector<HTMLButtonElement>('button[data-edge-id="next"]')!;
    expect(next.dataset.resolution).toBe('ok');
    expect(next.dataset.from).toBe(a!.id);
    await act(async () => { fireEvent.click(next); });
    await waitFor(() => expect(current()).toBe(b!.id));
    await waitFor(() => expect(stage().querySelector('img')?.getAttribute('src')).toBe(dataUrl(bytes)));
    await act(async () => { fireEvent.click(button('Comment')); });
    const review = await screen.findByRole('dialog', { name: /^Review / });
    expect(await within(review).findByText('b2', { selector: 'dd' })).toBeTruthy();
    expect(review.textContent).not.toContain('Only on the original capture');
    fireEvent.click(within(review).getByRole('button', { name: 'Back to flow' }));
    await act(async () => { fireEvent.click(stage().querySelector('button[data-edge-id="finish"]')!); });
    await waitFor(() => expect(current()).toBe(c!.id));
    fireEvent.click(button('Undo edit'));
    await waitFor(async () => expect(await repository.load(flow.id)).toMatchObject({ status: 'ok', revision: 4, flow: original }));
    expect(f.double.documents.get('design/annotations/second')).toEqual(oldFeedback);
    expect(f.double.documents.has('design/annotations/b2')).toBe(false);
  });

  it('keeps one screen through layout changes, focused playback, a named-flow switch and a return visit', async () => {
    const { insert, mount } = await library();
    const first = await insert('flow-a', 'Account');
    const second = await insert('flow-b', 'Billing');
    const mounted = await mount(itemSub(second.id));
    const picker = screen.getByRole('combobox', { name: 'Saved flows' });
    expect(picker.title).toBe(second.title);
    expect(current()).toBe('flow-b-first');
    key('ArrowRight');
    expect(current()).toBe('flow-b-second');
    await waitFor(() => expect(button('Comment').getAttribute('aria-disabled')).not.toBe('true'));
    await act(async () => { fireEvent.click(button('Comment')); });
    const review = await screen.findByRole('dialog', { name: /^Review / });
    expect(await within(review).findByText('second', { selector: 'dd' })).toBeTruthy();
    fireEvent.click(within(review).getByRole('button', { name: 'Back to flow' }));
    expect(current()).toBe('flow-b-second');
    expect(document.activeElement).toBe(stage());
    mode('Storyboards');
    expect(document.querySelector('[data-storyboard] [data-current]')?.getAttribute('data-screen')).toBe('flow-b-second');
    mode('Outline');
    expect(document.querySelector('[data-outline] [data-current]')?.getAttribute('data-screen')).toBe('flow-b-second');
    mode('Board');
    expect(document.querySelector('[data-node="flow-b-second"]')?.getAttribute('data-current')).toBe('true');
    const edit = button('Edit flow');
    const create = button('New flow');
    const choices = within(screen.getByRole('radiogroup', { name: 'Flow view' }));
    choices.getByRole('radio', { name: 'Board' }).focus();
    for (const name of ['Player', 'Storyboards', 'Outline', 'Board']) {
      fireEvent.keyDown(choices.getByRole('radio', { checked: true }), { key: 'ArrowRight' });
      expect(document.activeElement).toBe(choices.getByRole('radio', { name, checked: true }));
      expect(picker.isConnected).toBe(true);
      expect(edit.isConnected).toBe(true);
      expect(create.isConnected).toBe(true);
    }
    expect(document.querySelector('[data-node="flow-b-second"]')?.getAttribute('data-current')).toBe('true');
    fireEvent.click(document.querySelector('[data-node="flow-b-third"]')!);
    expect(current()).toBe('flow-b-third');
    key('f');
    const focused = screen.getByRole('dialog', { name: 'Billing' });
    expect(focused.querySelector('[data-player-layout="portrait"] [data-stage]')).toBe(stage());
    expect(focused.querySelector('[data-play-from]')).toBeNull();
    key('ArrowLeft');
    expect(current()).toBe('flow-b-second');
    key('Escape');
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(current()).toBe('flow-b-second');
    fireEvent.change(screen.getByLabelText('Saved flows'), { target: { value: first.id } });
    expect(picker.title).toBe(first.title);
    expect(current()).toBe('flow-a-first');
    key('End');
    expect(current()).toBe('flow-a-third');
    fireEvent.change(screen.getByLabelText('Saved flows'), { target: { value: second.id } });
    expect(current()).toBe('flow-b-second');
    mounted.unmount();
    await mount('player');
    expect(current()).toBe('flow-b-second');
    key('r');
    expect(current()).toBe('flow-b-first');
  });

  it('keeps a stale draft inspectable and refuses a second save over a newer revision', async () => {
    const { insert, mount, repository } = await library();
    const flow = await insert('flow-a', 'Account');
    await mount();
    await act(async () => { fireEvent.click(button('Edit flow')); });
    const editor = await screen.findByRole('dialog', { name: 'Edit flow' });
    const name = within(editor).getByLabelText('Flow name') as HTMLInputElement;
    fireEvent.change(name, { target: { value: 'My draft' } });
    const remote = { ...flow, title: 'Saved elsewhere' };
    await repository.save(remote, 1);
    fireEvent.click(button('Save changes'));
    await within(editor).findByText(/changed elsewhere/u);
    expect(name.value).toBe('My draft');
    expect(document.activeElement).toBe(within(editor).getByRole('button', { name: 'Close' }));
    expect(button('Save changes').getAttribute('aria-disabled')).toBe('true');
    fireEvent.click(button('Save changes'));
    expect(await repository.load(flow.id)).toMatchObject({ status: 'ok', revision: 2, flow: remote });
  });

  it('does not substitute a different flow for an explicit missing ID', async () => {
    const { insert, mount } = await library();
    await insert('flow-a', 'Account');
    await mount(itemSub('missing'));
    expect(screen.getByText(/isn’t available in this project/u)).toBeTruthy();
    expect(current()).toBeUndefined();
    fireEvent.change(screen.getByLabelText('Saved flows'), { target: { value: 'flow-a' } });
    expect(current()).toBe('flow-a-first');
  });

  it('loads the selected capture first, drops queued reads after a switch and ignores late results', async () => {
    const { insert, f } = await library();
    const flow = await insert('flow-a', 'Read order');
    const [first, second, third] = flow.screens;
    const calls: string[] = [];
    let release!: () => void;
    const held = new Promise<void>((resolve) => { release = resolve; });
    const read = async (digest: string) => {
      calls.push(digest);
      if (digest === third!.captureDigest) await held;
      return f.blobs.get(digest) ?? null;
    };
    const { result, rerender } = renderHook((screens: typeof flow.screens) => useFlowCapturePreviews(screens, read, third!.id),
      { initialProps: flow.screens });
    await waitFor(() => expect(calls).toEqual([third!.captureDigest]));
    rerender([second!]);
    await act(async () => { release(); });
    await waitFor(() => expect(result.current.previewUrl(second!)).toMatch(/^data:image\/png/u));
    expect(result.current.previewUrl(third!)).toBeNull();
    expect(calls).not.toContain(first!.captureDigest);
    expect(calls).toEqual([third!.captureDigest, second!.captureDigest]);
  });
});
