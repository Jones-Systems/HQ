import { webcrypto } from 'node:crypto';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { editImportedRecord, listRecords } from '../../../imports/src/importer.ts';
import { projectId } from '../../../imports/src/contract.ts';
import { surfaceProps } from '../../../ui/src/theme.ts';
import * as images from '../../sections/references/images.ts';
import { createBridgeWorkspaceDocuments } from '../bridge-documents.ts';
import { DESIGN_HELD_FEATURES } from '../capabilities.ts';
import { SAMPLE_TAG } from '../labels.ts';
import { ImportsView } from '../views/ImportsView.tsx';
import { createDesignWorkspace } from '../workspace.ts';
import { DesignWorkspaceContext } from '../workspace-context.tsx';
import { alpha, beta, digestOf, png, withDesktopCatalog } from './content-fixtures.ts';
import { createImportsDouble } from './imports-bridge-double.ts';

afterEach(() => { cleanup(); vi.restoreAllMocks(); vi.unstubAllGlobals(); });

const enabled = { imports: 'enabled', pick: 'enabled', export: 'disabled', held: DESIGN_HELD_FEATURES };
const original = png(4, 3, 2);
const image = (name = 'Start.png', bytes = original, type = 'image/png') =>
  new File([new Uint8Array(bytes)], name, { type, lastModified: Date.UTC(2026, 1, 1) });
const jpeg = () => image('Next.jpg', new Uint8Array([255, 216, 255, 192, 0, 8, 8, 0, 2, 0, 3, 1]), 'image/jpeg');
const webp = () => image('End.webp', new Uint8Array([82, 73, 70, 70, 18, 0, 0, 0, 87, 69, 66, 80, 86, 80, 56, 76, 5, 0, 0, 0, 47, 2, 64, 0, 0, 0]), 'image/webp');
const chooser = () => screen.getByRole('group', { name: 'Choose images' });
const apply = () => screen.getByRole<HTMLButtonElement>('button', { name: 'Apply import' });
const review = () => screen.findByRole('heading', { name: 'Review the import' });
function permit() {
  fireEvent.change(screen.getByLabelText('Rights basis'), { target: { value: 'permission' } });
  fireEvent.change(screen.getByLabelText('Rights holder'), { target: { value: 'Test Studio' } });
}

function drop(files: File[], extra = {}, target = chooser()) {
  const items = files.map(() => ({ kind: 'file', webkitGetAsEntry: () => ({ isFile: true, isDirectory: false }) }));
  const event = new Event('drop', { bubbles: true, cancelable: true });
  Object.defineProperty(event, 'dataTransfer', { value: { files, items, types: ['Files'], ...extra } });
  fireEvent(target, event);
  expect(event.defaultPrevented).toBe(true);
}

async function show(sample = false) {
  const double = createImportsDouble();
  double.failWith((route) => route === 'design.capabilities' ? { ok: true, value: enabled } : undefined);
  vi.stubGlobal('crypto', webcrypto);
  vi.stubGlobal('hqServices', { design: withDesktopCatalog(double.transport) });
  const close = vi.fn();
  const decode = vi.fn(async () => ({ width: 3, height: 2, close }));
  const encode = vi.fn(async () => new Blob([new Uint8Array(png(9, 3, 2))], { type: 'image/png' }));
  vi.stubGlobal('createImageBitmap', decode);
  vi.stubGlobal('OffscreenCanvas', class {
    getContext() { return { drawImage: vi.fn() }; }
    convertToBlob() { return encode(); }
  });
  vi.spyOn(images, 'readThumbnail').mockResolvedValue(null);
  const workspace = createDesignWorkspace(createBridgeWorkspaceDocuments(double.transport), {}, sample ? { storageTag: SAMPLE_TAG } : {});
  if (!workspace.bridged) throw new Error('Expected a bridged workspace');
  workspace.activeProject.set(alpha);
  await act(async () => {
    render(<DesignWorkspaceContext.Provider value={workspace}>
      <ImportsView context={alpha} sectionId="imports" appearance="light" surface={surfaceProps}
        navigate={vi.fn()} navigateSub={vi.fn()} sub={null} subExplicit={false} proposeProjectSwitch={vi.fn()}
        state={{ read: () => undefined, write: () => true }} onCommand={() => () => undefined} />
    </DesignWorkspaceContext.Provider>);
  });
  return { double, workspace, decode, close, encode, deps: workspace.importsFor(alpha).deps };
}

it('reviews a mixed drop as one selection and commits only confirmed images, preserving PNG bytes', async () => {
  const { double, workspace, close, encode, deps } = await show();
  permit();
  fireEvent.dragOver(chooser(), { dataTransfer: { types: ['Files'] } });
  expect(screen.getByText('Release to review images')).toBeTruthy();
  drop([image(), jpeg(), webp()]);
  const heading = await review();
  expect(document.activeElement).toBe(heading);
  expect(close).toHaveBeenCalledTimes(3);
  expect(encode).toHaveBeenCalledTimes(2);
  expect(screen.getByText('JPEG → PNG')).toBeTruthy();
  expect(screen.getByText('WebP → PNG')).toBeTruthy();
  const stray = image('Unrelated.png');
  const read = vi.spyOn(stray, 'arrayBuffer');
  drop([stray], {}, heading);
  fireEvent.click(screen.getByRole('checkbox', { name: 'Include Next.jpg' }));
  await waitFor(() => expect(apply().disabled).toBe(false));
  expect(read).not.toHaveBeenCalled();
  expect(double.count('import.pick')).toBe(0);
  expect(double.commits).toHaveLength(0);
  fireEvent.click(apply());
  await screen.findByRole('heading', { name: 'Imported 2 screens' });
  expect(double.commits).toHaveLength(1);
  expect(JSON.stringify(double.commits)).not.toContain('Next.jpg');
  const records = await listRecords(deps, projectId(alpha.id));
  const start = records.find((record) => record.itemKey === 'Start.png')!;
  expect(start.rights).toEqual({ basis: 'permission', holder: 'Test Studio' });
  expect(start.provenance.note).toBeUndefined();
  const content = await workspace.readContent(alpha);
  expect(content.versions.find((version) => version.id === start.versionId)?.capture.captureDigest).toBe(digestOf(original));
});

it('requires complete rights and a fresh picker grant before reading a drop, even on repeat drops', async () => {
  const { double } = await show();
  const file = image();
  const read = vi.spyOn(file, 'arrayBuffer');
  const checks = double.count('design.capabilities');
  drop([file]);
  permit();
  expect(double.count('design.capabilities')).toBe(checks);
  const access = Promise.withResolvers<unknown>();
  double.failWith((route) => route === 'design.capabilities' ? access.promise : undefined);
  drop([file]);
  drop([file]);
  expect(double.count('design.capabilities')).toBe(checks + 1);
  expect(read).not.toHaveBeenCalled();
  await act(async () => { access.resolve({ ok: true, value: { ...enabled, pick: 'disabled' } }); });
  expect(screen.getByRole('button', { name: 'Check availability again' })).toBeTruthy();
  expect(read).not.toHaveBeenCalled();
  expect(double.commits).toHaveLength(0);
});

it('refuses folders, links, mixed data and oversized batches without reading a file or URL', async () => {
  const { double, decode } = await show();
  permit();
  const file = image();
  const read = vi.spyOn(file, 'arrayBuffer');
  const getData = vi.fn();
  drop([file], { items: [{ kind: 'file', webkitGetAsEntry: () => ({ isDirectory: true }) }] });
  expect(screen.getByText(/Folders and links/u)).toBeTruthy();
  drop([], { types: ['text/uri-list'], getData });
  drop([file], { types: ['Files', 'text/html'], getData });
  drop([file], { items: [{ kind: 'string', getAsString: getData }] });
  drop(Array(257).fill(file));
  expect(screen.getByText(/up to 256 images/u)).toBeTruthy();
  const large = Object.defineProperty(image('Large.png'), 'size', { value: 16 * 1024 * 1024 + 1 });
  drop([file, large]);
  await screen.findByText(/larger than 16 MB/u);
  drop([file, image('Other.png', original, 'text/html')]);
  await screen.findByText(/matching file types/u);
  expect(getData).not.toHaveBeenCalled();
  expect(read).not.toHaveBeenCalled();
  expect(decode).not.toHaveBeenCalled();
  expect(double.commits).toHaveLength(0);
});

it('discards the batch on a disguised PNG and supports a fresh mixed selection from the keyboard picker', async () => {
  const { double } = await show();
  permit();
  drop([jpeg(), image('Bad.png', new Uint8Array([1, 2, 3]))]);
  await screen.findByText(/Choose a valid PNG/u);
  expect(screen.queryByRole('button', { name: 'Apply import' })).toBeNull();
  const input = screen.getByLabelText<HTMLInputElement>('JPEG or WebP images');
  expect(input.accept).toContain('image/png');
  const open = vi.spyOn(input, 'click').mockImplementation(() => {});
  const button = screen.getByRole('button', { name: 'Choose JPEG or WebP…' });
  button.focus();
  await act(async () => { button.click(); });
  expect(open).toHaveBeenCalledOnce();
  fireEvent.change(input, { target: { files: [image(), jpeg()] } });
  await review();
  expect(screen.getByText('2 of 2 selected')).toBeTruthy();
  fireEvent.change(screen.getByLabelText('Rights holder'), { target: { value: 'New holder' } });
  expect(screen.queryByRole('button', { name: 'Apply import' })).toBeNull();
  expect(double.commits).toHaveLength(0);
});

it('stops an in-flight selection when the project changes before the next file', async () => {
  const { double, workspace, decode } = await show();
  permit();
  const first = image();
  const pending = Promise.withResolvers<ArrayBuffer>();
  const read = vi.spyOn(first, 'arrayBuffer').mockReturnValueOnce(pending.promise);
  const next = jpeg();
  const later = vi.spyOn(next, 'arrayBuffer');
  drop([first, next]);
  await waitFor(() => expect(read).toHaveBeenCalledOnce());
  await act(async () => { workspace.activeProject.set(beta); });
  await act(async () => { pending.resolve(new Uint8Array(original).buffer); });
  expect(decode).not.toHaveBeenCalled();
  expect(later).not.toHaveBeenCalled();
  expect(screen.getByLabelText<HTMLInputElement>('Rights holder').value).toBe('');
  expect(double.commits).toHaveLength(0);
});

it('isolates the sample even if the bridge advertises file access', async () => {
  const { double } = await show(true);
  permit();
  const file = image();
  const read = vi.spyOn(file, 'arrayBuffer');
  drop([file]);
  expect(screen.queryByRole('button', { name: 'Choose JPEG or WebP…' })).toBeNull();
  expect(read).not.toHaveBeenCalled();
  expect(double.count('import.pick')).toBe(0);
  expect(double.commits).toHaveLength(0);
});

it('routes a changed drop over a locally edited native import through conflict recovery', async () => {
  const { double, deps } = await show();
  permit();
  double.setPick({ status: 'picked', files: [{ name: 'Start.png', mediaType: 'image/png', bytes: original }] });
  fireEvent.click(screen.getByRole('button', { name: 'Choose files…' }));
  await review();
  fireEvent.click(apply());
  fireEvent.click(await screen.findByRole('button', { name: 'Import more' }));
  const records = () => listRecords(deps, projectId(alpha.id));
  const initial = (await records())[0]!;
  await editImportedRecord(deps, initial.recordId, { title: 'My title' });
  drop([image('Start.png', png(5, 3, 2))]);
  await review();
  expect(screen.getByText('Keep edits for review')).toBeTruthy();
  fireEvent.click(apply());
  fireEvent.click(await screen.findByRole('button', { name: 'Keep mine' }));
  await waitFor(() => expect(screen.queryByRole('group', { name: 'Resolve Start.png' })).toBeNull());
  expect(await records()).toMatchObject([{ title: 'My title', versionId: initial.versionId }]);
  expect(double.count('import.pick')).toBe(1);
});
