// @vitest-environment happy-dom
import { webcrypto } from 'node:crypto';
import { Suspense } from 'react';
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createToastStore, ToastStoreProvider } from '@hq/ui';
import { TASTE_DOCUMENT_KEY } from '../../../taste/src/project-service.ts';
import type { DesignSectionProps } from '../../../ui/contract.ts';
import { surfaceProps } from '../../../ui/src/theme.ts';
import { createDesignWorkspace, type DesignWorkspace } from '../workspace.ts';
import { SAMPLE_TAG } from '../labels.ts';
import { DesignWorkspaceContext } from '../workspace-context.tsx';
import { TasteSourcesView } from '../views/TasteSourcesView.tsx';
import { alpha, beta, dataUrl, digestOf, durableFixture, png, saveVersion, type DurableFixture } from './content-fixtures.ts';

beforeEach(() => vi.stubGlobal('crypto', webcrypto));
afterEach(() => { cleanup(); vi.unstubAllGlobals(); vi.restoreAllMocks(); });

const reference = { id: 'flower', kind: 'reference', label: 'Flower study', from: 'references' } as const;
const puts = (f: DurableFixture) => f.double.calls.filter(({ route, params }) =>
  route === 'doc.put' && 'key' in params && params.key === TASTE_DOCUMENT_KEY);
const versionPicker = () => screen.getByRole<HTMLSelectElement>('combobox', { name: 'Version to rate' });
const choose = (id: string) => fireEvent.change(versionPicker(), { target: { value: id } });
const deck = () => screen.findByRole('group', { name: /^Waiting to rate/u });
const image = (name: string) => screen.findByRole<HTMLImageElement>('img', { name });

async function open(workspace: DesignWorkspace) {
  const navigate = vi.fn<DesignSectionProps['navigate']>();
  const store = createToastStore();
  const props: Omit<DesignSectionProps, 'context'> = {
    appearance: 'light', sectionId: 'taste', state: { read: () => undefined, write: () => true },
    sub: null, subExplicit: false, navigateSub: () => undefined, navigate, proposeProjectSwitch: () => undefined,
    surface: surfaceProps, onCommand: () => () => undefined,
  };
  const tree = (context: DesignSectionProps['context']) => <ToastStoreProvider store={store}>
    <DesignWorkspaceContext.Provider value={workspace}>
      <Suspense fallback={null}><TasteSourcesView {...props} context={context} /></Suspense>
    </DesignWorkspaceContext.Provider>
  </ToastStoreProvider>;
  let view!: ReturnType<typeof render>;
  await act(async () => { view = render(tree(alpha)); });
  return { navigate, switchProject: async () => { await act(async () => { view.rerender(tree(beta)); }); } };
}

describe('Taste studio', () => {
  it('shows the queued image first, switches to a single saved subject and returns without rating either', async () => {
    const f = durableFixture();
    const design = png(1);
    const handoff = png(2);
    await saveVersion(f, alpha, { id: 'poster', digest: f.store(design) });
    const workspace = createDesignWorkspace(f.documents);
    workspace.tasteQueue.add({ ...reference, imageUrl: dataUrl(handoff) });
    const { navigate } = await open(workspace);
    const queue = await deck();
    const queuedImage = await image('Preview of Flower study');
    expect(queuedImage.src).toBe(dataUrl(handoff));
    fireEvent.click(screen.getByRole('button', { name: 'Actual size' }));
    const viewport = queuedImage.parentElement!;
    expect(document.activeElement).toBe(viewport);
    fireEvent.keyDown(viewport, { key: 'ArrowRight' });
    fireEvent.keyDown(viewport, { key: 'Escape' });
    expect(document.activeElement).toBe(queue);
    expect(screen.getByRole('button', { name: 'Actual size' })).toBeTruthy();
    expect(screen.queryByRole('radio', { name: /^Overall/u })).toBeNull();
    expect(f.double.calls.filter((call) => call.route === 'blob.get')).toHaveLength(0);
    fireEvent.click(screen.getByRole('button', { name: 'Back to References' }));
    expect(navigate).toHaveBeenCalledWith({ nav: 'resources', section: 'references' });
    choose('poster');
    const capture = await image('Saved capture of Version poster');
    expect(capture.src).toBe(dataUrl(design));
    expect(capture.closest('[data-hqd-surface="capture"] [data-hq-content="captured"]')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Like, rating 4' })).toBeNull();
    expect(await screen.findByRole('radio', { name: 'Overall: 4, Like' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Back to queue (1)' }));
    const front = await deck();
    expect(document.activeElement).toBe(front);
    expect(within(front).getByRole('button', { name: 'Like, rating 4' })).toBeTruthy();
    expect(workspace.tasteQueue.snapshot()).toHaveLength(1);
    expect(puts(f)).toHaveLength(0);
  });

  it('recovers an imported reference sent before the grid had its image, without another write', async () => {
    const f = durableFixture();
    const bytes = png(11);
    const digest = f.store(bytes);
    vi.stubGlobal('createImageBitmap', async () => ({ width: 32, height: 20, close: () => undefined }));
    f.fail((route) => route === 'blob.put' ? { ok: true, value: { digest, bytes: bytes.byteLength } }
      : route === 'blob.has' ? { ok: true, value: true } : undefined);
    const workspace = createDesignWorkspace(f.documents);
    const env = await workspace.closure.references();
    const saved = await env.importScreenshot({
      name: 'study.png', type: 'image/png', size: bytes.length, lastModified: Date.parse('2026-01-01T00:00:00Z'),
      arrayBuffer: async () => bytes.slice().buffer,
    }, { title: reference.label, source: { kind: 'app', platform: 'ios', appId: 'com.example.art', appName: 'Art', screen: 'Study' } });
    expect(saved.status).toBe('saved');
    if (saved.status !== 'saved') throw new Error('Expected a stored reference');
    const before = f.double.calls.length;
    workspace.tasteQueue.add({ ...reference, id: saved.id });
    await open(workspace);
    expect((await image('Preview of Flower study')).src).toBe(dataUrl(bytes));
    const calls = f.double.calls.slice(before);
    expect(calls.some((call) => call.route === 'blob.get')).toBe(true);
    expect(calls.filter((call) => ['doc.put', 'blob.put', 'event.append'].includes(call.route))).toHaveLength(0);
  });

  it('keeps an unavailable handoff offline and focuses a truthful completion after a skip-only queue', async () => {
    const f = durableFixture();
    const workspace = createDesignWorkspace(f.documents);
    workspace.tasteQueue.add({ ...reference, imageUrl: '/an-unsent-image.png', from: 'unrecognised' });
    const { navigate } = await open(workspace);
    const front = await deck();
    expect(screen.queryByText(/nothing to rate until/u)).toBeNull();
    expect(screen.queryByRole('img')).toBeNull();
    expect(screen.getByText('No preview was sent.')).toBeTruthy();
    front.focus();
    fireEvent.keyDown(front, { key: 'ArrowRight', repeat: true });
    fireEvent.keyDown(front, { key: 'ArrowLeft', shiftKey: true });
    fireEvent.keyDown(front, { key: 's' });
    const done = await screen.findByText(/Queue clear. 1 skipped without a rating/u);
    await waitFor(() => expect(document.activeElement).toBe(done));
    expect(screen.queryByText(/Everything waiting is rated/u)).toBeNull();
    expect(workspace.tasteQueue.snapshot()).toHaveLength(0);
    expect(puts(f)).toHaveLength(0);
    fireEvent.click(screen.getByRole('button', { name: 'Browse References' }));
    expect(navigate).toHaveBeenCalledWith({ nav: 'resources', section: 'references' });
  });

  it('keeps the last known sender on a mixed queue receipt without rating skipped designs', async () => {
    document.documentElement.setAttribute('data-hq-motion', 'reduce');
    const f = durableFixture();
    const workspace = createDesignWorkspace(f.documents);
    workspace.tasteQueue.add(reference);
    workspace.tasteQueue.add({ id: 'button', label: 'Tea button', kind: 'component', from: 'components' });
    const { navigate } = await open(workspace);
    const front = await deck();
    expect(screen.getByRole('button', { name: 'Back to References' })).toBeTruthy();
    fireEvent.keyDown(front, { key: 's' });
    await screen.findByRole('button', { name: 'Back to Components' });
    fireEvent.click(within(front).getByRole('button', { name: 'Skip' }));
    await screen.findByText(/Queue clear. 2 skipped/u);
    fireEvent.click(screen.getByRole('button', { name: 'Back to Components' }));
    expect(navigate).toHaveBeenCalledWith({ nav: 'resources', section: 'components' });
    expect(puts(f)).toHaveLength(0);
  });

  it('labels a sample rating as session-only and reflects the selected profile’s sample size', async () => {
    document.documentElement.setAttribute('data-hq-motion', 'reduce');
    const f = durableFixture();
    const workspace = createDesignWorkspace(f.documents, {}, { storageTag: SAMPLE_TAG });
    workspace.tasteQueue.add(reference);
    await open(workspace);
    const front = await deck();
    expect(within(front).getByText('0 designs rated · Limited sample')).toBeTruthy();
    fireEvent.click(screen.getByLabelText('General taste'));
    expect(puts(f)).toHaveLength(0);
    fireEvent.keyDown(front, { key: '4' });
    await screen.findByText('Rated for this session');
    await screen.findByText('1 design rated · Limited sample');
    expect(screen.queryByText('Saved')).toBeNull();
    fireEvent.click(screen.getByLabelText(`Project · ${alpha.name}`));
    expect(screen.getByText('0 designs rated · Limited sample')).toBeTruthy();
    expect(puts(f)).toHaveLength(1);
  });

  it('keeps a replacement handoff if the previous save finishes after it arrives', async () => {
    const f = durableFixture();
    let release!: () => void;
    const held = new Promise<void>((resolve) => { release = resolve; });
    let waiting = false;
    const workspace = createDesignWorkspace({ ...f.documents, async putDocument(key, value, options) {
      const saved = await f.documents.putDocument(key, value, options);
      if (key === TASTE_DOCUMENT_KEY) { waiting = true; await held; }
      return saved;
    } });
    const replacement = { ...reference, label: 'Updated study' };
    workspace.tasteQueue.add(reference);
    await open(workspace);
    fireEvent.click(within(await deck()).getByRole('button', { name: 'Like, rating 4' }));
    await waitFor(() => expect(waiting).toBe(true));
    act(() => {
      workspace.tasteQueue.remove(reference.id, reference.kind);
      workspace.tasteQueue.add(replacement);
    });
    expect(screen.getByText(replacement.label)).toBeTruthy();
    await act(async () => release());
    await screen.findByText('Current rating · Like (4)');
    expect(workspace.tasteQueue.snapshot()).toEqual([replacement]);
    expect(puts(f)).toHaveLength(1);
  });

  it('loads only the current gallery page, coalesces shared images and leaves the journal unopened', async () => {
    const f = durableFixture();
    const shared = f.store(png(13));
    await saveVersion(f, alpha, { id: 'earlier', digest: f.store(png(14)) });
    for (const id of ['a', 'b', 'c', 'd']) await saveVersion(f, alpha, { id, digest: shared });
    const before = f.double.calls.length;
    await open(createDesignWorkspace(f.documents));
    const gallery = await screen.findByRole('region', { name: 'Saved versions' });
    const tiles = within(gallery).getAllByRole('button', { name: /^Review Version /u });
    expect(tiles).toHaveLength(4);
    expect(tiles[0]!.textContent).toContain('Version d');
    await waitFor(() => expect(gallery.querySelectorAll('img')).toHaveLength(4));
    expect(f.double.calls.slice(before).filter(({ route }) => route === 'blob.get')).toHaveLength(1);
    fireEvent.click(within(gallery).getByRole('button', { name: 'Older' }));
    const earlier = within(gallery).getByRole('button', { name: /^Review Version earlier,/u });
    await waitFor(() => expect(earlier.querySelector('img')?.src).toBe(dataUrl(png(14))));
    const reads = f.double.calls.slice(before);
    expect(reads.filter(({ route }) => route === 'blob.get')).toHaveLength(2);
    expect(reads.some(({ params }) => 'key' in params && params.key === TASTE_DOCUMENT_KEY)).toBe(false);
    expect(puts(f)).toHaveLength(0);
  });

  it('browses actual versions with the keyboard and reserves rating keys for the focused score', async () => {
    const f = durableFixture();
    await saveVersion(f, alpha, { id: 'first', digest: f.store(png(3)) });
    await saveVersion(f, alpha, { id: 'second', digest: f.store(png(4)) });
    await open(createDesignWorkspace(f.documents));
    fireEvent.click(await screen.findByRole('button', { name: /^Review Version second,/u }));
    const design = await screen.findByRole('group', { name: 'Saved design: Version second' });
    expect(document.activeElement).toBe(design);
    const capture = await image('Saved capture of Version second');
    fireEvent.click(screen.getByRole('button', { name: 'Actual size' }));
    const viewport = capture.closest<HTMLElement>('[data-actual]')!;
    expect(document.activeElement).toBe(viewport);
    fireEvent.keyDown(viewport, { key: 'ArrowRight' });
    expect(versionPicker().value).toBe('second');
    fireEvent.click(screen.getByRole('button', { name: 'Fit image' }));
    expect(document.activeElement).toBe(design);
    fireEvent.keyDown(design, { key: 'ArrowRight' });
    expect((await image('Saved capture of Version first')).src).toBe(dataUrl(png(3)));
    expect(versionPicker().value).toBe('first');
    const one = await screen.findByRole('radio', { name: 'Overall: 1, Strongly dislike' });
    fireEvent.keyDown(design, { key: 'Enter' });
    expect(document.activeElement).toBe(one);
    fireEvent.keyDown(one, { key: 'ArrowRight' });
    const two = screen.getByRole('radio', { name: 'Overall: 2, Dislike' });
    expect(document.activeElement).toBe(two);
    fireEvent.keyDown(two, { key: '4', repeat: true });
    fireEvent.keyDown(two, { key: 'Escape' });
    expect(document.activeElement).toBe(design);
    expect(puts(f)).toHaveLength(0);
    fireEvent.keyDown(design, { key: 'Enter' });
    fireEvent.keyDown(one, { key: '4' });
    await screen.findByText('1 entry · verified');
    expect(puts(f)).toHaveLength(1);
    const saved = f.double.documents.get(TASTE_DOCUMENT_KEY)!.value as { jsonl: string };
    expect(JSON.parse(saved.jsonl.trim()).payload).toMatchObject({
      scope: { kind: 'project', projectId: alpha.id }, value: 4, subject: { kind: 'version', versionId: 'first' },
    });
  });

  it('reconciles a version rating whose acknowledgement was lost without sending a second write', async () => {
    const f = durableFixture();
    await saveVersion(f, alpha, { id: 'saved', digest: f.store(png(12)) });
    const workspace = createDesignWorkspace({ ...f.documents, async putDocument(key, value, options) {
      const saved = await f.documents.putDocument(key, value, options);
      if (key === TASTE_DOCUMENT_KEY) throw new Error('synthetic lost acknowledgement');
      return saved;
    } });
    await open(workspace);
    await screen.findByLabelText('Version to rate');
    choose('saved');
    fireEvent.click(await screen.findByRole('radio', { name: 'Overall: 4, Like' }));
    await screen.findByText('Saved.');
    expect(screen.getByRole<HTMLInputElement>('radio', { name: 'Overall: 4, Like' }).checked).toBe(true);
    expect(screen.queryByRole('button', { name: 'Retry' })).toBeNull();
    expect(puts(f)).toHaveLength(1);
  });

  it('falls back only to the same version’s verified thumbnail and never displays damaged bytes', async () => {
    const f = durableFixture();
    const thumb = png(5);
    const tracking = digestOf(png(6));
    f.blobs.set(tracking, png(7));
    await saveVersion(f, alpha, { id: 'thumb', digest: tracking,
      thumbnail: { digest: f.store(thumb), mediaType: 'image/png', bytes: thumb.byteLength } });
    await saveVersion(f, alpha, { id: 'corrupt', digest: tracking });
    await saveVersion(f, alpha, { id: 'metadata' });
    await open(createDesignWorkspace(f.documents));
    await screen.findByLabelText('Version to rate');
    choose('thumb');
    expect((await image('Thumbnail of Version thumb')).src).toBe(dataUrl(thumb));
    expect(screen.getByText('Saved thumbnail')).toBeTruthy();
    choose('corrupt');
    await screen.findByText('Saved image unavailable.');
    expect(screen.queryByRole('img')).toBeNull();
    f.blobs.set(tracking, png(6));
    fireEvent.click(screen.getByRole('button', { name: 'Try image again' }));
    expect((await image('Saved capture of Version corrupt')).src).toBe(dataUrl(png(6)));
    choose('metadata');
    expect(screen.getByText('No image saved with this version.')).toBeTruthy();
    expect(screen.queryByRole('img')).toBeNull();
    expect(puts(f)).toHaveLength(0);
  });

  it('ignores an old image when another project reuses a version id', async () => {
    const f = durableFixture();
    const first = f.store(png(8));
    const second = png(9);
    await saveVersion(f, alpha, { id: 'same', digest: first });
    await saveVersion(f, beta, { id: 'same', digest: f.store(second) });
    let release!: () => void;
    const held = new Promise<void>((resolve) => { release = resolve; });
    let waiting = false;
    const workspace = createDesignWorkspace({ ...f.documents, async getBlob(digest) {
      if (digest === first) { waiting = true; await held; }
      return f.documents.getBlob(digest);
    } });
    workspace.tasteQueue.add(reference);
    const { switchProject } = await open(workspace);
    await deck();
    choose('same');
    await waitFor(() => expect(waiting).toBe(true));
    await switchProject();
    await deck();
    expect(versionPicker().value).toBe('');
    choose('same');
    expect((await image('Saved capture of Version same')).src).toBe(dataUrl(second));
    await act(async () => release());
    expect(screen.getByRole('img').getAttribute('src')).toBe(dataUrl(second));
    expect(puts(f)).toHaveLength(0);
  });

  it('keeps an unconfirmed note through a read-only check and clears it only after an explicit successful retry', async () => {
    const f = durableFixture();
    await saveVersion(f, alpha, { id: 'note', digest: f.store(png(10)) });
    await open(createDesignWorkspace(f.documents));
    await screen.findByLabelText('Version to rate');
    choose('note');
    const field = await screen.findByLabelText<HTMLTextAreaElement>('Note');
    fireEvent.click(field.closest('details')!.querySelector('summary')!);
    fireEvent.change(field, { target: { value: 'Keep the large heading' } });
    f.fail((route) => route === 'doc.put' ? { ok: false, kind: 'unknown' } : undefined);
    fireEvent.click(screen.getByRole('button', { name: 'Add note' }));
    await screen.findByText(/The save may or may not have reached the journal/u);
    expect(field.value).toBe('Keep the large heading');
    expect(puts(f)).toHaveLength(1);
    expect((await image('Saved capture of Version note')).src).toBe(dataUrl(png(10)));
    f.fail(null);
    fireEvent.click(screen.getByRole('button', { name: 'Retry' }));
    await screen.findByText('1 entry · verified');
    expect(field.value).toBe('');
    expect(screen.getByRole('list', { name: 'Saved notes' }).textContent).toBe('Keep the large heading');
    expect(puts(f)).toHaveLength(2);
  });
});
