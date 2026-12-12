// @vitest-environment happy-dom
import { webcrypto } from 'node:crypto';
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { addVersion, addView } from '../../../projects/src/content.ts';
import { projectId, versionId, viewId } from '../../../projects/src/ids.ts';
import { brandId, parseAnnotationRef, parseSourceRef } from '../../../requests/src/validate.ts';
import { surfaceProps } from '../../../ui/src/theme.ts';
import { RequestsSection } from '../../sections/requests/View.tsx';
import { createBridgeWorkspaceDocuments } from '../bridge-documents.ts';
import { mountRequests } from '../closure-views.tsx';
import { SAMPLE_TAG } from '../labels.ts';
import { createMemoryTransport } from '../sample/memory-transport.ts';
import { createDesignWorkspace } from '../workspace.ts';
import { DesignWorkspaceContext } from '../workspace-context.tsx';
import { alpha, beta, dataUrl, png } from './content-fixtures.ts';

beforeEach(() => vi.stubGlobal('crypto', webcrypto));
afterEach(() => { cleanup(); vi.restoreAllMocks(); vi.unstubAllGlobals(); });

const Requests = mountRequests(RequestsSection);
const viewport = { w: 48, h: 80, dpr: 2 };
const scroll = { x: 4, y: 120 };
const source = (id: string) => parseSourceRef({ projectId: alpha.id, viewId: 'screen', versionId: id, sourceRevision: `rev-${id}` });

async function fixture(sample = false) {
  const memory = createMemoryTransport();
  const records = createBridgeWorkspaceDocuments(memory.transport);
  const getBlob = vi.fn(records.getBlob);
  const workspace = createDesignWorkspace({ ...records, getBlob }, {}, sample ? { storageTag: SAMPLE_TAG } : {});
  const { repository } = await workspace.contentFor(alpha);
  const original = png(1, 96, 160), later = png(2, 96, 160);
  const first = await records.putBlob(original), second = await records.putBlob(later);
  await repository.update(projectId(alpha.id), (content, now) => {
    const start = addView(content, { id: viewId('screen'), title: 'Summary', kind: 'screen' }, now);
    return ([['old', first.digest], ['new', second.digest]] as const).reduce((state, [id, captureDigest]) =>
      addVersion(state, { id: versionId(id), viewId: viewId('screen'), label: 'Checkout', origin: 'owner-created',
        capture: { route: '/order#total', viewport, scroll, sourceRevision: `rev-${id}`, captureDigest } }, now), start);
  });
  workspace.contentEvents.notify(alpha.id);
  const session = await workspace.closure.requests.create({ title: 'Order total', sources: [source('old')] });
  const mark = parseAnnotationRef({ id: 'point', letter: 'D', kind: 'box', note: 'Show the discount', anchor: {
    versionId: 'old', route: '/order', state: '#total', viewport, scroll, captureDigest: first.digest,
    target: { kind: 'region', rect: { x: 16, y: 160, width: 0, height: 0 } },
  } });
  session.edit({ type: 'set-intent', intent: 'Keep the discount visible.' });
  session.edit({ type: 'add-annotation', annotation: mark });
  session.edit({ type: 'add-evidence', evidence: { evidenceId: brandId('proof'), kind: 'capture',
    label: 'Checkout', digest: first.digest, versionId: mark.anchor.versionId } });
  async function mount() {
    await session.flush();
    const writes = memory.writes();
    render(<DesignWorkspaceContext.Provider value={workspace}>
      <Requests context={alpha} sectionId="requests" sub={null} subExplicit={false} appearance="light" surface={surfaceProps}
        state={{ read: () => session.state.requestId, write: () => true }} navigate={vi.fn()} navigateSub={vi.fn()}
        onCommand={() => () => {}} proposeProjectSwitch={vi.fn()} />
    </DesignWorkspaceContext.Provider>);
    await screen.findByLabelText('What should change');
    return writes;
  }
  return { session, workspace, memory, mount, mark, original, later, first, second, getBlob };
}

// happy-dom has no image decoder. Supply the dimensions a browser reports on load.
function loaded(image: HTMLElement, width = 96, height = 160) {
  Object.defineProperties(image, { naturalWidth: { value: width }, naturalHeight: { value: height } });
  fireEvent.load(image);
}

it('inspects only the pinned capture and draft mark, returns focus and keeps the unsent body unchanged', async () => {
  const { mount, memory, workspace, session, original, first, getBlob } = await fixture();
  const annotations = vi.spyOn(workspace, 'annotationsEnv');
  const writes = await mount();
  const draft = session.state.draft;
  const image = await screen.findByAltText(/Saved capture of Summary · v1 · Checkout/u);
  loaded(image);
  expect(image.getAttribute('src')).toBe(dataUrl(original));
  expect(image.getAttribute('data-hqd-surface')).toBe('capture');
  const pin = document.querySelector<HTMLElement>('.hqd-source-mark[data-letter="D"]')!;
  expect([pin.style.left, pin.style.top]).toEqual(['25%', '50%']);
  const inspect = screen.getByRole('button', { name: 'Inspect source' });
  inspect.focus();
  fireEvent.click(inspect);
  const dialog = screen.getByRole('dialog', { name: 'Source preview' });
  expect(within(dialog).getByRole('img').getAttribute('src')).toBe(dataUrl(original));
  expect(dialog.contains(document.activeElement)).toBe(true);
  fireEvent.click(within(dialog).getByRole('button', { name: 'Hide marks' }));
  expect(dialog.querySelector('.hqd-source-mark')).toBeNull();
  fireEvent.keyDown(dialog, { key: 'Escape' });
  expect(document.activeElement).toBe(inspect);
  expect(session.state.draft).toBe(draft);
  expect(draft?.attachments).toEqual([]);
  expect(session.state.sends).toEqual([]);
  expect(memory.writes()).toBe(writes);
  expect(annotations).not.toHaveBeenCalled();
  fireEvent.change(screen.getByLabelText('What should change'), { target: { value: 'Edited while viewing the original.' } });
  await act(async () => { await session.flush(); });
  expect(session.state.draft?.intent).toBe('Edited while viewing the original.');
  expect(getBlob).toHaveBeenCalledExactlyOnceWith(first.digest);
});

it('places a scrolled region and includes only an explicitly added and checked image', async () => {
  const { mount, mark, session, later } = await fixture();
  session.edit({ type: 'remove-annotation', id: mark.id });
  session.edit({ type: 'add-annotation', annotation: { ...mark, anchor: { ...mark.anchor,
    target: { kind: 'region', rect: { x: 16, y: 140, width: 24, height: 20 } } } } });
  await mount();
  const image = await screen.findByAltText(/Saved capture of/u);
  loaded(image);
  const region = document.querySelector<HTMLElement>('.hqd-source-mark')!;
  expect([region.style.left, region.style.top, region.style.width, region.style.height]).toEqual(['25%', '25%', '50%', '25%']);
  const input = screen.getByLabelText('Add image…');
  expect(document.getElementById(input.getAttribute('aria-describedby')!)?.textContent).toContain('Only checked images');
  fireEvent.change(input, { target: { files: [new File([new Uint8Array(later)], 'Separate.png', { type: 'image/png' })] } });
  const checkbox = await screen.findByRole('checkbox', { name: /Separate.png/u }) as HTMLInputElement;
  expect(checkbox.checked).toBe(false);
  expect(session.state.draft?.attachments).toHaveLength(1);
  fireEvent.click(checkbox);
  await act(async () => { await session.flush(); });
  expect(session.state.draft?.attachments[0]?.selected).toBe(true);
});

it('ignores a late first read when another explicit source is selected, without editing the draft', async () => {
  const { mount, session, original, later, first, getBlob } = await fixture();
  const pending = Promise.withResolvers<Uint8Array>();
  getBlob.mockReturnValueOnce(pending.promise);
  session.edit({ type: 'add-source', source: source('new') });
  await mount();
  const draft = session.state.draft;
  await waitFor(() => expect(getBlob).toHaveBeenCalledWith(first.digest));
  fireEvent.click(screen.getByRole('radio', { name: /rev-new/u }));
  const image = await screen.findByAltText(/Saved capture of Summary · v2/u);
  await act(async () => { pending.resolve(original); });
  expect(image.getAttribute('src')).toBe(dataUrl(later));
  expect(screen.getByAltText(/Saved capture of/u)).toBe(image);
  expect(session.state.draft).toBe(draft);
});

it('refuses a different project even if all version, view and digest values match', async () => {
  const { mount, workspace, getBlob } = await fixture();
  const content = await workspace.readContent(alpha);
  vi.spyOn(workspace, 'readContent').mockResolvedValue({ ...content, projectId: projectId(beta.id) });
  await mount();
  await screen.findByText('Couldn’t verify the source for this draft.');
  expect(getBlob).not.toHaveBeenCalled();
});

it('keeps text editing available when the draft evidence disagrees with the saved version', async () => {
  const { mount, session, second, getBlob } = await fixture();
  session.edit({ type: 'add-evidence', evidence: { evidenceId: brandId('other'), kind: 'capture', label: 'Changed',
    versionId: brandId('old'), digest: second.digest } });
  await mount();
  await screen.findByText('Couldn’t verify the source for this draft.');
  const inspect = screen.getByRole('button', { name: 'Inspect source' });
  expect(inspect.getAttribute('aria-disabled')).toBe('true');
  fireEvent.click(inspect);
  expect(screen.queryByRole('dialog')).toBeNull();
  expect(getBlob).not.toHaveBeenCalled();
  expect((screen.getByLabelText('What should change') as HTMLTextAreaElement).disabled).toBe(false);
});

it('refuses bytes from a different version even when the local reader returns them', async () => {
  const { mount, later, getBlob } = await fixture();
  getBlob.mockResolvedValueOnce(later);
  await mount();
  await screen.findByText('The saved capture image could not be read.');
  expect(screen.queryByAltText(/Saved capture of/u)).toBeNull();
  expect(getBlob).toHaveBeenCalledTimes(1);
});

it('shows the original note without a mark if the decoded pixels do not match the recorded viewport', async () => {
  const { mount } = await fixture();
  await mount();
  loaded(await screen.findByAltText(/Saved capture of/u), 96, 320);
  expect(screen.getByText('Show the discount')).toBeTruthy();
  expect(document.querySelector('.hqd-source-mark')).toBeNull();
});

it('leaves sample requests on their session-only text path', async () => {
  const { mount, getBlob } = await fixture(true);
  await mount();
  expect(screen.queryByRole('button', { name: 'Inspect source' })).toBeNull();
  expect(getBlob).not.toHaveBeenCalled();
});
