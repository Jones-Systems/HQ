// @vitest-environment happy-dom
import { webcrypto } from 'node:crypto';
import { Suspense } from 'react';
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { addPlacements, canvasItemId, emptyArrangement, providerId, saveArrangement } from '../../../canvas/src/index.ts';
import type { DesignSectionProps } from '../../../ui/contract.ts';
import { surfaceProps } from '../../../ui/src/theme.ts';
import { createProjectResume } from '../project-resume.ts';
import { PROJECT_VERSIONS_PROVIDER_ID, projectVersionEntity } from '../project-versions.ts';
import { CanvasView } from '../views/CanvasView.tsx';
import { createDesignWorkspace } from '../workspace.ts';
import { DesignWorkspaceContext } from '../workspace-context.tsx';
import { alpha, beta, dataUrl, durableFixture, png, saveVersion } from './content-fixtures.ts';

// The saved image can finish loading before the async review commits. Release it at a known point.
function holdImage(event: Event) {
  if (event.target instanceof HTMLImageElement && event.target.closest('[aria-label="Saved capture"]')) event.stopPropagation();
}
function loaded(image: HTMLImageElement) {
  document.removeEventListener('load', holdImage, true);
  try { fireEvent.load(image); } finally { document.addEventListener('load', holdImage, true); }
}
beforeEach(() => {
  vi.stubGlobal('crypto', webcrypto);
  document.addEventListener('load', holdImage, true);
});
afterEach(() => {
  document.removeEventListener('load', holdImage, true);
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

const card = (id: string) => document.querySelector<HTMLElement>(`[data-node-id="${id}"]`)!;
function select(id: string, shiftKey = false) {
  act(() => card(id).focus());
  fireEvent.keyDown(card(id), { key: 'Enter', shiftKey });
}
const visual = () => screen.getByRole('button', { name: 'Visual edit' });
const back = () => screen.getByRole('button', { name: 'Back to canvas' });
const editDialogs = () => screen.queryAllByRole('dialog', { name: /^Visual edit/u });
const reviewImage = async () => (await screen.findByLabelText('Saved capture')).querySelector('img')!;

async function mountBoard() {
  const f = durableFixture();
  const digest = f.store(png(1));
  await saveVersion(f, alpha, { id: 'older', digest, route: '/cart' });
  await saveVersion(f, alpha, { id: 'later', digest: f.store(png(2)), route: '/new' });
  await saveVersion(f, alpha, { id: 'metadata' });
  const resume = createProjectResume({ getItem: () => null, setItem: () => {} });
  const remember = vi.spyOn(resume.screens, 'mark');
  const workspace = createDesignWorkspace(f.documents, {}, { resume });
  if (!workspace.bridged) throw new Error('Expected a stored project');
  workspace.activeProject.set(alpha);
  const env = await workspace.canvasFor(alpha);
  if (!env) throw new Error('Expected a project board');
  const content = await workspace.readContent(alpha);
  const board = addPlacements(emptyArrangement(env.canvasId, env.projectId), content.versions.map((version, index) => ({
    id: canvasItemId(version.id),
    ref: { providerId: providerId(PROJECT_VERSIONS_PROVIDER_ID), entityId: projectVersionEntity(alpha.id, version.viewId), revision: version.id },
    frame: { x: index * 110, y: 0, width: 100, height: 200 },
  })));
  expect((await saveArrangement(env.storage, board, null)).status).toBe('saved');
  const before = f.double.calls.length;
  const writes = () => f.double.calls.slice(before).filter(call => ['doc.put', 'blob.put', 'event.append'].includes(call.route));
  const navigate = vi.fn();
  const props: DesignSectionProps = {
    context: beta, appearance: 'dark', sectionId: 'canvas', state: { read: () => undefined, write: () => true },
    sub: null, subExplicit: false, navigateSub: () => undefined, navigate,
    proposeProjectSwitch: () => undefined, onCommand: () => () => undefined, surface: surfaceProps,
  };
  await act(async () => {
    render(<DesignWorkspaceContext.Provider value={workspace}>
      <Suspense fallback={null}><div style={{ width: 400, height: 560 }}><CanvasView {...props} /></div></Suspense>
    </DesignWorkspaceContext.Provider>);
    for (let i = 0; i < 4; i += 1) await new Promise((resolve) => setTimeout(resolve, 0));
  });
  await waitFor(() => expect(card('older')).toBeTruthy(), { interval: 5 });
  return { f, workspace, writes, navigate, digest, remember };
}

async function editor() {
  const image = await reviewImage();
  expect(image.src).toBe(dataUrl(png(1)));
  expect(editDialogs()).toHaveLength(0);
  const review = screen.getByRole('dialog', { name: /^Review /u });
  expect(within(review).getByRole<HTMLButtonElement>('button', { name: 'Visual edit' }).disabled).toBe(true);
  loaded(image);
  const modal = within(await screen.findByRole('dialog', { name: /^Visual edit/u }));
  expect(review.hasAttribute('inert')).toBe(true);
  const stage = modal.getByRole('button', { name: 'Edit captured image' });
  const photo = within(stage).getByRole<HTMLImageElement>('img', { hidden: true });
  expect(photo.src).toBe(image.src);
  Object.defineProperties(photo, { naturalWidth: { value: 320 }, naturalHeight: { value: 640 } });
  fireEvent.load(photo);
  return { image, stage, modal };
}

it('exposes one keyboard action for a single saved screen and returns through review without replaying the gesture', async () => {
  // Test the controls and tab stops in a narrow host. Actual wrapping and hit targets need a renderer.
  vi.stubGlobal('innerWidth', 760);
  vi.stubGlobal('innerHeight', 560);
  const user = userEvent.setup();
  const { workspace, writes, navigate, remember } = await mountBoard();
  select('metadata');
  expect(screen.queryByRole('button', { name: 'Visual edit' })).toBeNull();
  select('older');
  select('later', true);
  expect(screen.queryByRole('button', { name: 'Visual edit' })).toBeNull();
  select('older');
  const opener = visual();
  const actions = within(opener.closest<HTMLElement>('[role="group"]')!);
  expect(actions.getByRole('button', { name: 'Play from here' })).toBeTruthy();
  expect(opener.getAttribute('aria-haspopup')).toBe('dialog');
  actions.getByRole('button', { name: 'Comment' }).focus();
  await user.tab();
  expect(document.activeElement).toBe(opener);
  await act(async () => { await user.keyboard('{Enter}'); });
  const { stage, image } = await editor();
  expect(document.activeElement).toBe(stage);
  loaded(image);
  fireEvent.keyDown(stage, { key: 'F', shiftKey: true });
  expect(screen.queryByRole('dialog', { name: 'New flow' })).toBeNull();
  fireEvent.keyDown(stage, { key: 'Enter' });
  await user.keyboard('{Escape}');
  expect(editDialogs()).toHaveLength(1);
  await user.keyboard('{Escape}');
  expect(editDialogs()).toHaveLength(0);
  expect(document.activeElement).toBe(back());
  // A duplicate activation behind the modal must not create a second pending edit.
  await act(async () => { fireEvent.click(opener); });
  await act(async () => { workspace.contentEvents.notify(alpha.id); });
  loaded(await reviewImage());
  expect(editDialogs()).toHaveLength(0);
  await user.click(back());
  expect(document.activeElement).toBe(opener);
  expect(card('older').getAttribute('aria-pressed')).toBe('true');
  await act(async () => { await user.keyboard(' '); });
  const fresh = await editor();
  fireEvent.click(fresh.modal.getByRole('button', { name: 'Cancel' }));
  expect(editDialogs()).toHaveLength(0);
  expect(writes()).toEqual([]);
  expect(remember).not.toHaveBeenCalled();
  expect(navigate).not.toHaveBeenCalled();
});

it('saves one new mark on the chosen version and lets a mark selected during the next load win', async () => {
  const { f, workspace, writes, digest, navigate } = await mountBoard();
  select('older');
  await act(async () => {
    fireEvent.click(visual());
    for (let i = 0; i < 4; i += 1) await new Promise((resolve) => setTimeout(resolve, 0));
  });
  const { modal, stage } = await editor();
  for (const key of ['Enter', 'ArrowRight', 'ArrowDown', 'Enter']) fireEvent.keyDown(stage, { key, shiftKey: true });
  fireEvent.change(modal.getByLabelText('Replacement text'), { target: { value: 'Checkout' } });
  expect(writes()).toEqual([]);
  await act(async () => { fireEvent.click(modal.getByRole('button', { name: 'Save visual edit' })); });
  await screen.findByRole('button', { name: 'Edit mockup' });
  expect(editDialogs()).toHaveLength(0);
  expect(writes().map(call => call.params)).toEqual([expect.objectContaining({
    key: 'design/annotations/older', value: expect.objectContaining({
      annotations: [expect.objectContaining({ anchor: expect.objectContaining({ versionId: 'older', captureDigest: digest }) })],
    }),
  })]);
  expect(f.blobs.get(digest)).toEqual(png(1));
  expect(await workspace.closure.requests.store.listRequests()).toEqual([]);
  expect(navigate).not.toHaveBeenCalled();
  fireEvent.click(back());
  await act(async () => {
    fireEvent.click(visual());
    for (let i = 0; i < 4; i += 1) await new Promise((resolve) => setTimeout(resolve, 0));
  });
  const image = await reviewImage();
  fireEvent.click(screen.getByRole('button', { name: 'Select annotation A' }));
  loaded(image);
  expect(editDialogs()).toHaveLength(0);
  fireEvent.click(screen.getByRole('button', { name: 'Edit mockup' }));
  expect(screen.getByLabelText<HTMLTextAreaElement>('Replacement text').value).toBe('Checkout');
  fireEvent.click(within(editDialogs()[0]!).getByRole('button', { name: 'Cancel' }));
  expect(writes()).toHaveLength(1);
});

it('drops a late session after Escape and keeps Comment separate from the cancelled action', async () => {
  const { workspace, writes } = await mountBoard();
  const session = await workspace.annotationSessionFor(alpha, { selection: 'older' });
  const pending = Promise.withResolvers<typeof session>();
  const read = vi.spyOn(workspace, 'annotationSessionFor').mockReturnValue(pending.promise);
  select('older');
  const opener = visual();
  opener.focus();
  await act(async () => { fireEvent.click(opener); });
  await waitFor(() => expect(read).toHaveBeenCalledWith(alpha, expect.objectContaining({ selection: 'older' })));
  fireEvent.keyDown(back(), { key: 'Escape' });
  await act(async () => { pending.resolve(session); });
  expect(screen.queryByRole('dialog')).toBeNull();
  expect(document.activeElement).toBe(opener);
  await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Comment' })); });
  loaded(await reviewImage());
  expect(editDialogs()).toHaveLength(0);
  expect(writes()).toEqual([]);
});

it('holds a changed capture, including during an open draft, without replaying the command on recovery', async () => {
  const { workspace, writes } = await mountBoard();
  const session = (await workspace.annotationSessionFor(alpha, { selection: 'older' }))!;
  const other = (await workspace.annotationSessionFor(alpha, { selection: 'later' }))!;
  const changed = { ...session.target.frame, captureDigest: other.target.frame.captureDigest };
  const read = vi.spyOn(workspace, 'annotationSessionFor').mockReturnValue(Promise.resolve({
    ...session, target: { ...session.target, frame: changed },
  }));
  select('older');
  await act(async () => {
    fireEvent.click(visual());
    for (let i = 0; i < 4; i += 1) await new Promise((resolve) => setTimeout(resolve, 0));
  });
  await screen.findByText(/does not match this screen/u);
  expect(editDialogs()).toHaveLength(0);
  read.mockRestore();
  await act(async () => { workspace.contentEvents.notify(alpha.id); });
  loaded(await reviewImage());
  expect(editDialogs()).toHaveLength(0);
  fireEvent.click(back());

  await act(async () => {
    fireEvent.click(visual());
    for (let i = 0; i < 4; i += 1) await new Promise((resolve) => setTimeout(resolve, 0));
  });
  const { stage, modal } = await editor();
  for (const key of ['Enter', 'ArrowRight', 'ArrowDown', 'Enter']) fireEvent.keyDown(stage, { key, shiftKey: true });
  const save = modal.getByRole<HTMLButtonElement>('button', { name: 'Save visual edit' });
  expect(save.disabled).toBe(false);
  act(() => session.controller.setFrame(changed));
  expect(save.disabled).toBe(true);
  expect(modal.getByText(/saved version or note changed/u)).toBeTruthy();
  fireEvent.keyDown(stage, { key: 'Escape' });
  fireEvent.click(modal.getByRole('button', { name: 'Discard draft' }));
  expect(editDialogs()).toHaveLength(0);
  expect(writes()).toEqual([]);
});

it('keeps unavailable pixels and read-only annotations in review even after the image resolves', async () => {
  const { f, digest, writes } = await mountBoard();
  f.blobs.set(digest, png(2));
  await f.documents.putDocument('design/annotations/older', { schema: 'future' });
  const before = writes();
  select('older');
  await act(async () => {
    fireEvent.click(visual());
    for (let i = 0; i < 4; i += 1) await new Promise((resolve) => setTimeout(resolve, 0));
  });
  const retry = await screen.findByRole('button', { name: 'Retry capture' });
  expect(editDialogs()).toHaveLength(0);
  f.blobs.set(digest, png(1));
  await act(async () => { fireEvent.click(retry); });
  loaded(await reviewImage());
  const review = within(screen.getByRole('dialog', { name: /^Review /u }));
  expect(review.getByText(/Unsupported annotations/u)).toBeTruthy();
  expect(review.getByRole<HTMLButtonElement>('button', { name: 'Visual edit' }).disabled).toBe(true);
  expect(editDialogs()).toHaveLength(0);
  expect(writes()).toEqual(before);
});
