// @vitest-environment happy-dom
import { webcrypto } from 'node:crypto';
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Suspense } from 'react';
import { createToastStore, Dialog, Portal, ToastStoreProvider } from '@hq/ui';
import { ReviewCloseBoundary } from '../ReviewCloseBoundary.tsx';
import { AnnotationsView, SavedScreenReview, type SavedScreenReviewProps } from '../views/AnnotationsView.tsx';
import { DesignWorkspaceContext } from '../workspace-context.tsx';
import { createProjectResume } from '../project-resume.ts';
import { createDesignWorkspace } from '../workspace.ts';
import { alpha, beta, dataUrl, durableFixture, png, saveVersion } from './content-fixtures.ts';

beforeEach(() => vi.stubGlobal('crypto', webcrypto));
afterEach(() => { cleanup(); vi.unstubAllGlobals(); vi.restoreAllMocks(); });

const surface: SavedScreenReviewProps['surface'] = (kind) => ({
  'data-hqd-surface': kind,
  style: { colorScheme: 'normal', filter: 'none', mixBlendMode: 'normal', opacity: 1,
    isolation: 'isolate', forcedColorAdjust: 'none', backgroundColor: 'transparent' },
});

async function fixture() {
  const f = durableFixture();
  f.fail((route) => route === 'event.read' ? { ok: true, value: { events: [], status: { state: 'ok' } } } : undefined);
  const digest = f.store(png(3));
  await saveVersion(f, alpha, { id: 'v3', digest, sourceRevision: 'saved-revision', route: '/summary#open' });
  await saveVersion(f, alpha, { id: 'newest', digest: f.store(png(4)), sourceRevision: 'unrelated-revision' });
  const workspace = createDesignWorkspace(f.documents);
  workspace.activeProject.set(beta);
  const onOpenRequest = vi.fn<(id: string) => void>();
  const panel = (versionId: string, captureDigest: string) => <DesignWorkspaceContext.Provider value={workspace}>
    <SavedScreenReview project={alpha} surface={surface} versionId={versionId} captureDigest={captureDigest} onOpenRequest={onOpenRequest} />
  </DesignWorkspaceContext.Provider>;
  return { workspace, digest, onOpenRequest, panel, documents: f.documents, storage: f.double };
}

describe('saved screen review entry', () => {
  it('remembers a deliberate choice after reopening and validates its project and capture identity', async () => {
    const f = durableFixture();
    const digest = f.store(png(1));
    await saveVersion(f, alpha, { id: 'keep', digest, route: '/private-page' });
    await saveVersion(f, alpha, { id: 'newer', digest: f.store(png(2)) });
    await saveVersion(f, beta, { id: 'different', digest: f.store(png(3)) });
    const prefs = new Map<string, string>();
    const restore = () => createProjectResume({
      getItem: key => prefs.get(key) ?? null, setItem: (key, value) => { prefs.set(key, value); },
    });
    const open = async (project = alpha) => {
      const workspace = createDesignWorkspace(f.documents, {}, { resume: restore() });
      await act(async () => {
        render(<DesignWorkspaceContext.Provider value={workspace}><Suspense fallback={<p>Opening</p>}>
          <AnnotationsView context={project} surface={surface} navigate={() => undefined} appearance="light" sectionId="annotations"
            state={{ read: () => undefined, write: () => true }} sub={null} subExplicit={false} navigateSub={() => undefined}
            proposeProjectSwitch={() => undefined} onCommand={() => () => undefined} />
        </Suspense></DesignWorkspaceContext.Provider>);
        await workspace.contentFor(project);
      });
      await act(async () => {
        for (let i = 0; i < 3; i += 1) await new Promise((resolve) => setTimeout(resolve, 0));
      });
      return screen.findByRole<HTMLSelectElement>('combobox', { name: 'Annotation version' });
    };
    const picker = await open();
    expect(picker.value).toBe('newer');
    await act(async () => { fireEvent.change(picker, { target: { value: 'keep' } }); });
    await waitFor(() => expect(screen.getByRole<HTMLSelectElement>('combobox', { name: 'Annotation version' }).value).toBe('keep'));
    expect(JSON.stringify([...prefs])).not.toMatch(/private-page|Alpha|Version keep/);
    cleanup();
    expect((await open(beta)).value).toBe('different');
    cleanup();
    expect((await open()).value).toBe('keep');
    cleanup();
    restore().screens.mark(alpha.id, 'keep', f.store(png(9)));
    expect((await open()).value).toBe('newer');
  });

  it('keeps the screen being discussed when a newer capture arrives in the background', async () => {
    const f = durableFixture();
    const workspace = createDesignWorkspace(f.documents);
    await saveVersion(f, alpha, { id: 'first', digest: f.store(png(1)) });
    await act(async () => {
      render(<DesignWorkspaceContext.Provider value={workspace}><Suspense fallback={<p>Opening</p>}>
        <AnnotationsView context={alpha} surface={surface} navigate={() => undefined} appearance="light" sectionId="annotations"
          state={{ read: () => undefined, write: () => true }} sub={null} subExplicit={false} navigateSub={() => undefined}
          proposeProjectSwitch={() => undefined} onCommand={() => () => undefined} />
      </Suspense></DesignWorkspaceContext.Provider>);
    });
    fireEvent.load((await screen.findByLabelText('Saved capture')).querySelector('img')!);
    await act(async () => { fireEvent.keyDown(screen.getByRole('group', { name: 'Mark capture' }), { key: 'Enter' }); });
    fireEvent.change(screen.getByLabelText('Note for A'), { target: { value: 'Keep this visible' } });
    await act(async () => {
      await saveVersion({ workspace: f.workspace, contentEvents: workspace.contentEvents }, alpha, { id: 'later', digest: f.store(png(2)) });
    });
    expect((await screen.findByRole('combobox', { name: 'Annotation version' }) as HTMLSelectElement).value).toBe('first');
    expect((screen.getByLabelText('Note for A') as HTMLTextAreaElement).value).toBe('Keep this visible');
    expect(screen.getByText('pinned to first')).toBeTruthy();
  });

  it('refuses a missing identifier or swapped capture without opening the newest image or accepting input', async () => {
    const { panel, digest, workspace } = await fixture();
    const view = render(panel('', digest));
    expect(screen.getByText(/Save this screen with a capture/u)).toBeTruthy();
    await act(async () => { view.rerender(panel('newest', digest)); });
    expect(await screen.findByText(/does not match this screen/u)).toBeTruthy();
    expect(screen.queryByLabelText('Saved capture')).toBeNull();
    expect(screen.queryByLabelText('Annotation tools')).toBeNull();
    expect(await workspace.closure.requests.store.listRequests()).toEqual([]);
  });

  it('marks the named screen even with another project active, creates an unsent draft and opens only on explicit action', async () => {
    const { panel, digest, workspace, onOpenRequest } = await fixture();
    await act(async () => {
      render(panel('v3', digest));
      for (let i = 0; i < 3; i += 1) await new Promise((resolve) => setTimeout(resolve, 0));
    });
    const image = (await screen.findByLabelText('Saved capture')).querySelector('img')!;
    expect(image.src).toBe(dataUrl(png(3)));
    expect(screen.queryByLabelText('Annotation version')).toBeNull();
    fireEvent.load(image);
    const stage = screen.getByRole('group', { name: 'Mark capture' });
    fireEvent.keyDown(stage, { key: 'Enter' });
    const note = screen.getByLabelText('Note for A');
    const create = () => screen.getByRole('button', { name: 'Create request' });
    expect(create().hasAttribute('disabled')).toBe(true);
    fireEvent.change(note, { target: { value: 'Make the total easier to read' } });
    await act(async () => { fireEvent.click(create()); });
    const open = await screen.findByRole('button', { name: 'Open in Requests' });
    const ids = await workspace.closure.requests.store.listRequests();
    expect(ids).toHaveLength(1);
    const { state } = await workspace.closure.requests.open(ids[0]!);
    expect(state.draft?.sources[0]?.versionId).toBe('v3');
    expect(state.draft?.sources[0]?.projectId).toBe(alpha.id);
    expect(state.draft?.annotations[0]?.anchor.target).toEqual({ kind: 'region', rect: { x: 160, y: 320, width: 0, height: 0 } });
    expect(state.draft?.annotations[0]?.anchor.captureDigest).toBe(digest);
    expect(state.draft?.intent).toContain('Make the total easier to read');
    expect(state.packets).toHaveLength(0);
    expect(state.sends).toHaveLength(0);
    expect(onOpenRequest).not.toHaveBeenCalled();
    fireEvent.click(open);
    expect(onOpenRequest).toHaveBeenCalledExactlyOnceWith(ids[0]);
  });
});

function openMockup(label: string, digestImage: string, width = 320) {
  fireEvent.click(screen.getByRole('button', { name: label }));
  const modal = within(screen.getByRole('dialog', { name: /^Visual edit/u }));
  const stage = modal.getByRole('button', { name: 'Edit captured image' });
  const photo = within(stage).getByRole('img', { hidden: true });
  expect(photo.getAttribute('src')).toBe(digestImage);
  Object.defineProperties(photo, { naturalWidth: { value: width }, naturalHeight: { value: 640 } });
  fireEvent.load(photo);
  return { modal, stage };
}

function quitVetoed() {
  const event = new Event('beforeunload', { cancelable: true });
  fireEvent(window, event);
  return event.defaultPrevented;
}

it.each(['read-only', 'unknown'])('keeps a saved-screen mockup protected after a %s write without replaying it', async (kind) => {
  const { panel, digest, storage, workspace } = await fixture();
  await act(async () => {
    render(<ToastStoreProvider store={createToastStore()}><ReviewCloseBoundary>
      {panel('v3', digest)}
    </ReviewCloseBoundary></ToastStoreProvider>);
  });
  fireEvent.load((await screen.findByLabelText('Saved capture')).querySelector('img')!);
  const { modal, stage } = openMockup('Visual edit', dataUrl(png(3)));
  const note = modal.getByLabelText<HTMLTextAreaElement>('Comment (optional)');
  note.focus();
  fireEvent.change(note, { target: { value: 'Preserve this visual edit' } });
  expect(quitVetoed()).toBe(true);
  expect(document.activeElement).toBe(note);
  expect(note.value).toBe('Preserve this visual edit');
  expect(screen.queryByRole('dialog', { name: 'Review unsaved edits' })).toBeNull();
  for (const key of ['Enter', 'ArrowRight', 'ArrowDown', 'Enter']) fireEvent.keyDown(stage, { key, shiftKey: true });
  const writes = () => storage.calls.filter(call => call.route === 'doc.put');
  const before = writes().length;
  storage.failWith(route => route === 'doc.put' ? { ok: false, kind } : undefined);
  await act(async () => { fireEvent.click(modal.getByRole('button', { name: 'Save visual edit' })); });
  await waitFor(() => expect(screen.queryByRole('dialog', { name: /^Visual edit/u })).toBeNull());
  expect(quitVetoed()).toBe(true);
  const recovery = within(screen.getByRole('dialog', { name: 'Review unsaved edits' }));
  expect(recovery.getByLabelText<HTMLTextAreaElement>('Local review text').value).toContain('Preserve this visual edit');
  fireEvent.click(recovery.getByRole('checkbox'));
  fireEvent.click(recovery.getByRole('button', { name: 'Allow close without saving' }));
  expect(quitVetoed()).toBe(false);
  expect(writes()).toHaveLength(before + 1);
  expect(await workspace.closure.requests.store.listRequests()).toEqual([]);
});

it('saves, reopens and updates a visual edit on the exact version without a running website', async () => {
  vi.spyOn(HTMLElement.prototype, 'scrollIntoView').mockImplementation(() => {});
  const { panel, workspace, digest, documents } = await fixture();
  const original = dataUrl(png(3));
  // The data URL can finish loading before the async review commits. Release its load event explicitly.
  const holdCapture = (event: Event) => {
    if (event.target instanceof HTMLImageElement && event.target.closest('[aria-label="Saved capture"]')) event.stopPropagation();
  };
  document.addEventListener('load', holdCapture, true);
  let image: HTMLImageElement;
  try {
    await act(async () => { render(<Portal>
      <Dialog title="Board review" open onClose={() => undefined}>
        <button>Back to canvas</button>
        {panel('v3', digest)}
      </Dialog>
    </Portal>); });
    image = (await screen.findByLabelText('Saved capture')).querySelector('img')!;
    expect(screen.getByRole<HTMLButtonElement>('button', { name: 'Visual edit' }).disabled).toBe(true);
  } finally {
    document.removeEventListener('load', holdCapture, true);
  }
  fireEvent.load(image);
  const review = screen.getByRole('dialog', { name: 'Board review' });
  const { modal, stage } = openMockup('Visual edit', original);
  const note = modal.getByLabelText<HTMLTextAreaElement>('Comment (optional)');
  note.focus();
  act(() => {
    fireEvent.change(note, { target: { value: 'Saved screen comment' } });
    expect(quitVetoed()).toBe(true);
  });
  expect(document.activeElement).toBe(note);
  expect(note.value).toBe('Saved screen comment');
  expect(review.hasAttribute('inert')).toBe(true);
  for (const key of ['Enter', 'ArrowRight', 'ArrowDown', 'Enter']) fireEvent.keyDown(stage, { key, shiftKey: true });
  const replacement = modal.getByLabelText('Replacement text');
  replacement.focus();
  expect(document.activeElement).toBe(replacement);
  fireEvent.change(replacement, { target: { value: 'Review' } });
  fireEvent.change(modal.getByLabelText('Width'), { target: { value: '112' } });
  fireEvent.keyDown(stage, { key: 'ArrowLeft', shiftKey: true });
  await act(async () => { fireEvent.click(modal.getByRole('button', { name: 'Save visual edit' })); });
  await screen.findByRole('button', { name: 'Edit mockup' });
  expect(quitVetoed()).toBe(false);
  expect(await workspace.closure.requests.store.listRequests()).toEqual([]);
  expect(image.src).toBe(original);
  cleanup();

  const next = createDesignWorkspace(documents);
  await act(async () => {
    render(<DesignWorkspaceContext.Provider value={next}>
      <SavedScreenReview project={alpha} surface={surface} versionId="v3" captureDigest={digest} />
    </DesignWorkspaceContext.Provider>);
  });
  fireEvent.load((await screen.findByLabelText('Saved capture')).querySelector('img')!);
  fireEvent.click(screen.getByRole('button', { name: 'Select annotation A' }));
  const reopened = openMockup('Edit mockup', original);
  const comment = reopened.modal.getByLabelText<HTMLTextAreaElement>('Comment (optional)');
  expect(comment.value).toBe('Saved screen comment');
  expect(quitVetoed()).toBe(false);
  // Removing a saved comment is also a local edit, even though the field is now empty.
  fireEvent.change(comment, { target: { value: '' } });
  expect(quitVetoed()).toBe(true);
  expect(comment.value).toBe('');
  expect(reopened.modal.getByLabelText<HTMLInputElement>('Width').value).toBe('112');
  expect(reopened.modal.getByLabelText<HTMLInputElement>('X position').value).toBe('150');
  const text = reopened.modal.getByLabelText<HTMLTextAreaElement>('Replacement text');
  expect(text.value).toBe('Review');
  fireEvent.change(text, { target: { value: 'Check order' } });
  await act(async () => { fireEvent.click(reopened.modal.getByRole('button', { name: 'Update visual edit' })); });
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  expect(quitVetoed()).toBe(false);
  expect(screen.queryByRole('button', { name: 'Select annotation B' })).toBeNull();
  await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Create request' })); });
  await screen.findByText(/Private draft saved/u);
  const ids = await next.closure.requests.store.listRequests();
  expect(ids).toHaveLength(1);
  const { state } = await next.closure.requests.open(ids[0]!);
  expect(state.draft?.sources[0]).toMatchObject({ versionId: 'v3', projectId: alpha.id });
  expect(state.draft?.annotations[0]?.anchor).toMatchObject({ captureDigest: digest,
    target: { kind: 'region', rect: { x: 160, y: 320, width: 10, height: 10 } } });
  expect(state.draft?.intent).toContain('Check order');
  expect(state.draft?.title).toContain('Check order');
  expect(state.draft?.intent).toContain('Proposed x 150, y 320, 112 × 10');
  expect(state.packets).toHaveLength(0);
  expect(state.sends).toHaveLength(0);
});

it('keeps a mismatched image out of the saved screen editor and leaves no mark on cancel', async () => {
  const { panel, digest } = await fixture();
  await act(async () => { render(panel('v3', digest)); });
  fireEvent.load((await screen.findByLabelText('Saved capture')).querySelector('img')!);
  const { modal, stage } = openMockup('Visual edit', dataUrl(png(3)), 319);
  expect(stage.getAttribute('aria-disabled')).toBe('true');
  expect(modal.getByRole<HTMLButtonElement>('button', { name: 'Save visual edit' }).disabled).toBe(true);
  fireEvent.click(modal.getByRole('button', { name: 'Cancel' }));
  expect(screen.queryByRole('button', { name: 'Select annotation A' })).toBeNull();
});
