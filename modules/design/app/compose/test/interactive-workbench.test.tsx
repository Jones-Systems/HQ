// @vitest-environment happy-dom
import { webcrypto } from 'node:crypto';
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import type { CatalogEntry } from '@hq/contracts/catalog';
import type { CaptureRecord, PreviewParams, PreviewSession, PreviewTransport, PreviewValues } from '@hq/contracts/preview';
import { createBridgeWorkspaceDocuments } from '../bridge-documents.ts';
import { reviewDraftFor } from '../interactive-drafts.ts';
import { previewIdentity } from '../preview-navigation.ts';
import type { InteractiveCatalogItem } from '../runtime-ports.ts';
import { InteractivePanel } from '../views/InteractivePanel.tsx';
import { createDesignWorkspace } from '../workspace.ts';
import { DesignWorkspaceContext } from '../workspace-context.tsx';
import { createTransportDouble } from './bridge-double.ts';

beforeEach(() => {
  vi.stubGlobal('crypto', webcrypto);
  vi.spyOn(HTMLElement.prototype, 'scrollIntoView').mockImplementation(() => {});
});
afterEach(async () => { await act(async () => { cleanup(); }); vi.unstubAllGlobals(); vi.restoreAllMocks(); });

async function workbench(qualified = true, storage = createTransportDouble()) {
  const entry: CatalogEntry = {
    sourceProjectId: 'b'.repeat(64) as CatalogEntry['sourceProjectId'], hostId: 'test-host' as CatalogEntry['hostId'],
    rootId: 'site' as CatalogEntry['rootId'], displayName: 'Sample website', revision: 'test-revision', relativePath: 'sample',
    repoIdentity: { localOnly: true }, previews: [],
    metadata: { experienceKind: 'website', launchStatus: 'available', launchUrl: 'https://example.com/plans#compare' },
  };
  const item: InteractiveCatalogItem = { entry, freshness: 'fresh', hostLabel: 'Fixture' };
  storage.failWith((route) => route === 'event.read' ? { ok: true, value: { events: [], status: { state: 'ok' } } } : undefined);
  const placements: PreviewParams['place'][] = [];
  const opens: PreviewParams['open'][] = [];
  const modes: string[] = [];
  const navigate = vi.fn();
  let session: PreviewSession = { sessionId: 'initial', versionId: '', generation: 0, route: '/plans', state: '#compare',
    viewport: { w: 1024, h: 720, dpr: 1 }, contentSize: { w: 1024, h: 1500 }, status: 'open', pickQualified: qualified };
  const preview: PreviewTransport = {
    async call<R extends keyof PreviewParams>(route: R, params: PreviewParams[R]) {
      let value: PreviewValues[keyof PreviewValues] = null;
      if (route === 'open') {
        const request = params as PreviewParams['open'];
        opens.push(request);
        const url = new URL(request.url);
        session = { ...session, sessionId: 'session-' + opens.length, versionId: request.versionId, viewport: request.viewport,
          route: url.pathname + url.search, state: url.hash };
        value = session;
      } else if (route === 'navigate') {
        const url = new URL((params as PreviewParams['navigate']).route, 'https://example.com');
        session = { ...session, generation: session.generation + 1, route: url.pathname + url.search, state: url.hash };
        value = session;
      } else if (route === 'place') {
        placements.push(params as PreviewParams['place']); value = session;
      } else if (route === 'capture') {
        const record: CaptureRecord = { ...session, captureId: 'shot', captureDigest: `sha256:${'e'.repeat(64)}`,
          scroll: { x: 0, y: 100 }, capturedAt: '2026-01-01T00:00:00Z' };
        value = record;
      } else if (route === 'status') value = session;
      else if (route === 'mode') modes.push((params as PreviewParams['mode']).mode);
      else if (route === 'image') value = 'data:image/png;base64,AA==';
      else if (route === 'events') value = { after: 0, events: [] };
      return { ok: true as const, value: value as PreviewValues[R] };
    },
  };
  const workspace = createDesignWorkspace(createBridgeWorkspaceDocuments(storage.transport), {
    preview, previewBookmark: { read: () => previewIdentity(item), write() {} },
    sources: { async list() { return [item]; } }, onSelectProject: () => undefined,
  });
  await act(async () => {
    render(<DesignWorkspaceContext.Provider value={workspace}>
      <InteractivePanel context={{ id: entry.sourceProjectId, name: entry.displayName }} navigate={navigate} />
    </DesignWorkspaceContext.Provider>);
  });
  expect(opens).toHaveLength(0);
  await click('Resume Fixture/Sample website');
  await screen.findByRole('button', { name: 'Close preview' });
  return { workspace, entry, placements, opens, modes, navigate, storage, drafts: reviewDraftFor(workspace, item) };
}

async function click(name: string) {
  await waitFor(() => expect(screen.getByRole<HTMLButtonElement>('button', { name }).disabled).toBe(false));
  await act(async () => { fireEvent.click(screen.getByRole('button', { name })); });
}

async function leave({ drafts }: Awaited<ReturnType<typeof workbench>>) {
  await act(async () => { cleanup(); await drafts.flush(); });
}

it('restores proposal text, omitted marks and a pending note edit after Requests without submitting either', async () => {
  const first = await workbench();
  await click('Capture');
  await waitFor(() => {
    expect(first.workspace.interactive.snapshot().version).toBeTruthy();
    expect(first.workspace.interactive.snapshot().busy).toBe(false);
    expect(first.drafts.snapshot().status).toBe('ready');
  });
  await act(async () => {
    const ui = first.workspace.interactive;
    await ui.comment(ui.snapshot().version!, 'label', [{ x: 40, y: 140 }], 'Stored note');
  });
  const write = vi.spyOn(first.workspace.interactive, 'createProposal');
  fireEvent.click(await screen.findByRole('checkbox', { name: 'Include A' }));
  await click('Edit');
  fireEvent.change(screen.getByRole('textbox', { name: 'Note for A' }), { target: { value: 'Pending revision' } });
  fireEvent.change(screen.getByRole('textbox', { name: 'Change proposal' }), { target: { value: 'Revise the heading' } });
  await click('Open Requests');
  expect(first.navigate).toHaveBeenCalledWith({ nav: 'requests', section: 'requests' });
  await leave(first);
  expect(write).not.toHaveBeenCalled();

  const second = await workbench(true, first.storage);
  const previous = await screen.findByRole<HTMLTextAreaElement>('textbox', { name: 'Previous proposal' });
  expect(previous.value).toBe('Revise the heading');
  expect(previous.readOnly).toBe(true);
  expect(screen.queryByRole('textbox', { name: 'Note for A' })).toBeNull();
  await click('Capture');
  expect((await screen.findByRole<HTMLTextAreaElement>('textbox', { name: 'Note for A' })).value).toBe('Pending revision');
  expect(screen.getByRole<HTMLTextAreaElement>('textbox', { name: 'Change proposal' }).value).toBe('Revise the heading');
  expect(screen.getByRole<HTMLInputElement>('checkbox', { name: 'Include A' }).checked).toBe(false);
  expect(screen.getByRole<HTMLButtonElement>('button', { name: 'Save unsent request' }).disabled).toBe(true);
  expect(second.workspace.interactive.snapshot().annotations?.snapshot.editor.document.annotations[0]?.note).toBe('Stored note');
  expect(await second.workspace.closure.requests.store.listRequests()).toEqual([]);
  await click('Cancel');
  await click('Clear');
  await leave(second);

  await workbench(true, first.storage);
  await click('Capture');
  await screen.findByRole('button', { name: 'Edit' });
  expect(screen.getByRole<HTMLTextAreaElement>('textbox', { name: 'Change proposal' }).value).toBe('');
  expect(screen.queryByRole('textbox', { name: 'Note for A' })).toBeNull();
});

it('keeps a new point comment on its exact capture and asks before reusing a Pick note in a new preview', async () => {
  const first = await workbench();
  await click('Pick element');
  await waitFor(() => expect(screen.getByRole<HTMLInputElement>('textbox', { name: 'Comment for next mark' }).disabled).toBe(false));
  fireEvent.change(screen.getByRole('textbox', { name: 'Comment for next mark' }), { target: { value: 'Future mark' } });
  await click('Comment');
  const editor = within(await screen.findByRole('region', { name: 'Comment on capture' }));
  const photo = editor.getByRole<HTMLImageElement>('img');
  Object.defineProperties(photo, { naturalWidth: { value: 1024 }, naturalHeight: { value: 720 } });
  fireEvent.load(photo);
  fireEvent.keyDown(editor.getByRole('button', { name: 'Mark captured image' }), { key: 'Enter' });
  fireEvent.change(editor.getByRole('textbox', { name: 'Comment' }), { target: { value: 'Point comment' } });
  await leave(first);

  const second = await workbench(true, first.storage);
  await screen.findByText('Future mark');
  await click('Pick element');
  const input = screen.getByRole<HTMLInputElement>('textbox', { name: 'Comment for next mark' });
  expect(input.value).toBe('');
  await click('Use for next mark');
  expect(input.value).toBe('Future mark');
  await click('Comment');
  const resumed = within(await screen.findByRole('region', { name: 'Comment on capture' }));
  expect(resumed.getByRole<HTMLTextAreaElement>('textbox', { name: 'Comment' }).value).toBe('Point comment');
  const image = resumed.getByRole<HTMLImageElement>('img');
  Object.defineProperties(image, { naturalWidth: { value: 1024 }, naturalHeight: { value: 720 } });
  fireEvent.load(image);
  expect(resumed.getByText(/Point selected/)).toBeTruthy();
  await click('Save comment');
  await screen.findByRole('checkbox', { name: 'Include A' });
  await waitFor(() => expect(second.drafts.snapshot().committing).toBe(false));
  expect(second.drafts.snapshot().entries).toEqual([]);
  expect(second.drafts.snapshot().nextNote).toBe('Future mark');
  expect(second.workspace.interactive.snapshot().annotations?.snapshot.editor.document.annotations).toHaveLength(1);
});

it('closes a changed enrollment before Capture and leaves the preview closed', async () => {
  const { workspace, entry, opens } = await workbench();
  const capture = vi.spyOn(workspace.interactive, 'capture');
  Object.assign(entry, { rootId: 'replaced-root' });
  await click('Capture');
  await screen.findByText(/Couldn’t verify the source and destination/);
  expect(capture).not.toHaveBeenCalled();
  expect(workspace.interactive.snapshot().session).toBeNull();
  expect(opens).toHaveLength(1);
});

it('keeps unqualified modes off, supports keyboard region editing on the saved image and reads back the selected unsent draft', async () => {
  const { workspace, modes, navigate, entry } = await workbench(false);
  expect(screen.getByRole<HTMLButtonElement>('button', { name: 'Pick' }).disabled).toBe(true);
  expect(screen.getByRole<HTMLButtonElement>('button', { name: 'Cite' }).disabled).toBe(true);
  await click('Comment');
  const editor = await screen.findByRole('region', { name: 'Comment on capture' });
  const board = within(editor).getByRole('button', { name: 'Mark captured image' });
  expect(screen.getByLabelText('Host live preview surface').contains(board)).toBe(false);
  const photo = within(editor).getByRole<HTMLImageElement>('img');
  Object.defineProperties(photo, { naturalWidth: { value: 1024 }, naturalHeight: { value: 720 } });
  fireEvent.load(photo);
  await click('Region');
  fireEvent.keyDown(board, { key: 'Enter' });
  fireEvent.keyDown(board, { key: 'ArrowLeft', shiftKey: true });
  fireEvent.keyDown(board, { key: 'ArrowUp', shiftKey: true });
  fireEvent.keyDown(board, { key: 'Enter' });
  fireEvent.change(within(editor).getByRole('textbox', { name: 'Comment' }), { target: { value: 'Align these prices' } });
  await click('Save comment');
  await screen.findByRole('checkbox', { name: 'Include A' });
  expect(workspace.interactive.snapshot().annotations?.snapshot.editor.document.annotations[0]?.anchor.target)
    .toEqual({ kind: 'region', rect: { x: 492, y: 440, width: 20, height: 20 } });
  expect(modes).toEqual([]);
  await click('Edit');
  fireEvent.change(screen.getByRole('textbox', { name: 'Note for A' }), { target: { value: 'Align prices to the right' } });
  await click('Save edit');
  await waitFor(() => expect(screen.queryByRole('textbox', { name: 'Note for A' })).toBeNull());
  expect(screen.getByText(/Includes capture reference \+ 1 comment/u)).toBeTruthy();
  const include = screen.getByRole('checkbox', { name: 'Include A' });
  fireEvent.click(include);
  expect(screen.getByText(/Includes capture reference \+ 0 comments/u)).toBeTruthy();
  fireEvent.click(include);
  fireEvent.change(screen.getByRole('textbox', { name: 'Change proposal' }), { target: { value: 'Make pricing easier to compare' } });
  await click('Save unsent request');
  await screen.findByText(/Saved an unsent request/u);
  const requests = workspace.closure.requests;
  const ids = await requests.store.listRequests();
  expect(ids).toHaveLength(1);
  const { state } = await requests.open(ids[0]!);
  expect(state.draft?.annotations[0]?.note).toBe('Align prices to the right');
  expect(state.draft?.evidence[0]?.label).toBe('/plans#compare');
  expect(state.packets).toEqual([]);
  expect(state.sends).toEqual([]);
  expect(navigate).not.toHaveBeenCalled();
  await click('Open Requests');
  expect(workspace.activeProject.current()?.id).toBe(entry.sourceProjectId);
  expect(navigate).toHaveBeenCalledWith({ nav: 'requests', section: 'requests' });
});

it('reopens the same observed section at the chosen size and requires rechecking a description from a different capture', async () => {
  const { opens, workspace, modes, navigate } = await workbench();
  await click('Pick element');
  expect(modes.at(-1)).toBe('pick');
  await click('Cite selected text');
  expect(modes.at(-1)).toBe('cite');
  await click('Browse');
  expect(modes.at(-1)).toBe('off');
  await click('Capture');
  await click('Add screen to flow');
  await waitFor(() => expect(workspace.interactive.snapshot().flow?.screens[0]?.route).toBe('/plans#compare'));
  expect(screen.getByRole<HTMLButtonElement>('button', { name: 'Add screen to flow' }).disabled).toBe(true);
  fireEvent.change(screen.getByRole('textbox', { name: 'Change proposal' }), { target: { value: 'Rearrange the plans' } });
  await act(async () => { fireEvent.change(screen.getByRole('combobox', { name: 'Resize preview' }), { target: { value: 'phone' } }); });
  await waitFor(() => expect(opens).toHaveLength(2));
  expect(opens[1]?.url).toBe('https://example.com/plans#compare');
  expect(opens[1]?.viewport).toEqual({ w: 390, h: 844, dpr: 1 });
  await click('Capture');
  await screen.findByRole('button', { name: 'Use for this capture' });
  expect(screen.getByRole<HTMLButtonElement>('button', { name: 'Save unsent request' }).disabled).toBe(true);
  await click('Use for this capture');
  expect(screen.getByRole<HTMLButtonElement>('button', { name: 'Save unsent request' }).disabled).toBe(false);
  await click('Open flow');
  expect(navigate).toHaveBeenCalledWith({ nav: 'resources', section: 'flows', sub: 'item/' + workspace.interactive.snapshot().flow?.id });
});

it('hides the last fitted native bounds during dialogs and saved-image marking and rejects a mismatched image', async () => {
  const { placements } = await workbench();
  expect(placements).toHaveLength(0);
  const frame = screen.getByLabelText('Host live preview surface');
  Object.defineProperty(frame.parentElement!, 'clientWidth', { value: 480 });
  vi.spyOn(frame, 'getBoundingClientRect').mockReturnValue(new DOMRect(16, 100, 480, 338));
  await act(async () => { window.dispatchEvent(new Event('resize')); });
  await waitFor(() => expect(placements.at(-1)?.visible).toBe(true));
  const bounds = placements.at(-1)?.rect;
  const overlay = document.createElement('div');
  overlay.setAttribute('data-hq-overlay', 'open');
  await act(async () => { document.body.append(overlay); });
  await waitFor(() => expect(placements.at(-1)?.visible).toBe(false));
  await act(async () => { overlay.remove(); });
  await waitFor(() => expect(placements.at(-1)?.visible).toBe(true));
  await click('Comment');
  await waitFor(() => expect(placements.at(-1)?.visible).toBe(false));
  expect(placements.at(-1)?.rect).toEqual(bounds);
  const editor = await screen.findByRole('region', { name: 'Comment on capture' });
  const photo = within(editor).getByRole<HTMLImageElement>('img');
  Object.defineProperties(photo, { naturalWidth: { value: 1024 }, naturalHeight: { value: 1400 } });
  fireEvent.load(photo);
  expect(within(editor).getByRole('button', { name: 'Mark captured image' }).getAttribute('aria-disabled')).toBe('true');
  expect(within(editor).getByRole<HTMLButtonElement>('button', { name: 'Save comment' }).disabled).toBe(true);
  await click('Cancel');
  await waitFor(() => expect(placements.at(-1)?.visible).toBe(true));
});

it('cancels an interrupted drag and saves the next point in scrolled document coordinates', async () => {
  const { workspace } = await workbench();
  await click('Comment');
  const editor = await screen.findByRole('region', { name: 'Comment on capture' });
  const board = within(editor).getByRole('button', { name: 'Mark captured image' });
  const photo = within(editor).getByRole<HTMLImageElement>('img');
  Object.defineProperties(photo, { naturalWidth: { value: 1024 }, naturalHeight: { value: 720 } });
  vi.spyOn(photo, 'getBoundingClientRect').mockReturnValue(new DOMRect(40, 20, 512, 360));
  const takePointer = vi.fn();
  Object.defineProperty(board, 'setPointerCapture', { value: takePointer });
  fireEvent.load(photo);
  fireEvent.change(within(editor).getByRole('textbox', { name: 'Comment' }), { target: { value: 'Move this heading up' } });
  const pointer = (type: string, clientX: number, clientY: number) => fireEvent(board,
    Object.assign(new Event(type, { bubbles: true, cancelable: true }), { pointerId: 7, isPrimary: true, button: 0, clientX, clientY }));
  await click('Region');
  pointer('pointerdown', 100, 150);
  pointer('pointermove', 180, 250);
  pointer('pointercancel', 180, 250);
  pointer('pointerup', 180, 250);
  expect(within(editor).getByRole<HTMLButtonElement>('button', { name: 'Save comment' }).disabled).toBe(true);
  await click('Point');
  pointer('pointerdown', 140, 70);
  pointer('pointerup', 145, 75);
  expect(takePointer).toHaveBeenCalledWith(7);
  await click('Save comment');
  await screen.findByRole('checkbox', { name: 'Include A' });
  const marks = workspace.interactive.snapshot().annotations?.snapshot.editor.document.annotations;
  expect(marks).toHaveLength(1);
  expect(marks?.[0]?.anchor.target).toEqual({ kind: 'region', rect: { x: 210, y: 210, width: 0, height: 0 } });
});
