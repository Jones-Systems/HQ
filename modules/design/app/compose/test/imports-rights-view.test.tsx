import { Suspense } from 'react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { createHash, webcrypto } from 'node:crypto';
import type { DesignSectionProps } from '../../../ui/contract.ts';
import { createDesignWorkspace } from '../workspace.ts';
import { DesignWorkspaceContext } from '../workspace-context.tsx';
import { ImportsView } from '../views/ImportsView.tsx';
import { createBridgeWorkspaceDocuments } from '../bridge-documents.ts';
import { DESIGN_HELD_FEATURES, withConvertedImportRights } from '../capabilities.ts';
import { memoryFor } from '../../../projects/src/session.ts';
import { projectId } from '../../../projects/src/ids.ts';
import { contentKey } from '../../../projects/src/repository.ts';
import { syntheticPng } from '../../../projects/fakes/index.ts';
import { listRecords } from '../../../imports/src/importer.ts';
import { projectId as importsProjectId } from '../../../imports/src/contract.ts';
import * as imageTools from '../../sections/references/images.ts';
import { createTransportDouble } from './bridge-double.ts';
import { withDesktopCatalog } from './content-fixtures.ts';
import { createImportsDouble } from './imports-bridge-double.ts';

beforeEach(() => vi.stubGlobal('crypto', webcrypto));
afterEach(() => { cleanup(); vi.restoreAllMocks(); vi.unstubAllGlobals(); });
const enabled = { imports: 'enabled', pick: 'enabled', export: 'disabled', held: DESIGN_HELD_FEATURES } as const;
const props: DesignSectionProps = {
  context: { id: 'rights-example', name: 'Example' }, appearance: 'light', sectionId: 'imports',
  state: { read: () => undefined, write: () => true }, navigate: () => undefined,
  sub: null, subExplicit: false, navigateSub: () => undefined,
  proposeProjectSwitch: () => undefined, onCommand: () => () => undefined,
  surface: (kind) => ({ 'data-hqd-surface': kind, style: { colorScheme: 'normal', filter: 'none', mixBlendMode: 'normal',
    opacity: 1, isolation: 'isolate', forcedColorAdjust: 'none', backgroundColor: 'transparent' } }),
};

const choose = () => screen.getByRole<HTMLButtonElement>('button', { name: 'Choose files…' });

async function chooseFiles() {
  const button = choose();
  // Let the synthetic picker span the view's minimum busy period while the real planner runs.
  vi.useFakeTimers({ toFake: ['Date'] });
  try {
    fireEvent.click(button);
    expect(button.getAttribute('aria-busy')).toBe('true');
    vi.setSystemTime(Date.now() + 450);
    await screen.findByRole('heading', { name: 'Review the import' });
  } finally {
    vi.useRealTimers();
  }
}

it('requires explicit rights and discards a prepared plan when the statement changes', async () => {
  const workspace = createDesignWorkspace(null);
  await act(async () => { render(<DesignWorkspaceContext.Provider value={workspace}>
    <Suspense fallback={<p>Loading</p>}><ImportsView {...props} /></Suspense>
  </DesignWorkspaceContext.Provider>); });
  expect(choose().disabled).toBe(true);
  fireEvent.change(screen.getByLabelText('Rights basis'), { target: { value: 'licensed' } });
  fireEvent.change(screen.getByLabelText('Rights holder'), { target: { value: 'Example creator' } });
  expect(choose().disabled).toBe(true);
  fireEvent.change(screen.getByLabelText('License (required)'), { target: { value: 'Example license' } });
  expect(choose().disabled).toBe(false);
  await chooseFiles();
  fireEvent.change(screen.getByLabelText('Rights holder'), { target: { value: 'Another example creator' } });
  await screen.findByRole('heading', { name: 'Choose files to import' });
  await waitFor(() => expect(screen.queryByRole('heading', { name: 'Review the import' })).toBeNull());
});

it.each(['licensed', 'permission', 'public-domain'] as const)('permits an explicit %s statement in bridged presentation', async (basis) => {
  // Compose the real bridged shape over an in-memory transport, replacing only its file-picker fixture.
  const double = createTransportDouble();
  double.failWith((route) => route === 'design.capabilities' ? { ok: true, value: enabled } : undefined);
  const workspace = createDesignWorkspace(createBridgeWorkspaceDocuments(double.transport));
  if (!workspace.bridged) throw new Error('Expected the bridged presentation');
  const synthetic = createDesignWorkspace(null);
  workspace.importsFor = (context, source) => {
    if (!source) throw new Error('This fixture requires an explicit synthetic source');
    return synthetic.importsFor(context, source);
  };
  await act(async () => { render(<DesignWorkspaceContext.Provider value={workspace}>
    <Suspense fallback={<p>Loading</p>}><ImportsView {...props} /></Suspense>
  </DesignWorkspaceContext.Provider>); });
  expect(choose().disabled).toBe(true);
  expect((screen.getByRole('option', { name: basis === 'public-domain' ? 'Public domain' : basis === 'licensed' ? 'Licensed' : 'Permission' }) as HTMLOptionElement).disabled).toBe(false);
  fireEvent.change(screen.getByLabelText('Rights basis'), { target: { value: basis } });
  fireEvent.change(screen.getByLabelText('Rights holder'), { target: { value: 'Synthetic rights holder' } });
  if (basis === 'licensed') {
    expect(choose().disabled).toBe(true);
    fireEvent.change(screen.getByLabelText('License (required)'), { target: { value: 'Synthetic license' } });
  }
  expect(choose().disabled).toBe(false);
  await chooseFiles();
});

const active = { id: 'current-design', name: 'Current Design' };
function realPickerFixture(access: () => unknown = () => enabled) {
  const double = createImportsDouble();
  vi.stubGlobal('hqServices', { design: withDesktopCatalog(double.transport) });
  double.failWith((route) => route === 'design.capabilities' ? { ok: true, value: access() } : undefined);
  double.setPick({ status: 'picked', files: [
    { name: 'First.png', mediaType: 'image/png', bytes: syntheticPng(41) },
    { name: 'Second.png', mediaType: 'image/png', bytes: syntheticPng(42) },
  ] });
  const workspace = createDesignWorkspace(createBridgeWorkspaceDocuments(double.transport));
  const navigate = vi.fn();
  workspace.activeProject.set(active);
  async function show(context = props.context) {
    await act(async () => { render(<DesignWorkspaceContext.Provider value={workspace}>
      <ImportsView {...props} context={context} navigate={navigate} />
    </DesignWorkspaceContext.Provider>); });
  }
  return { double, workspace, navigate, show };
}

function stateRights() {
  fireEvent.change(screen.getByLabelText('Rights basis'), { target: { value: 'permission' } });
  fireEvent.change(screen.getByLabelText('Rights holder'), { target: { value: 'Example Studio' } });
}

it('reviews only local previews, commits the chosen subset to the active project and opens the exact saved version', async () => {
  const { double, workspace, navigate, show } = realPickerFixture();
  const preview = imageTools.imageDataUrl(syntheticPng(44), 'image/png');
  vi.spyOn(imageTools, 'readThumbnail').mockResolvedValue(preview);
  await show();
  expect(screen.getByRole('button', { name: 'Change project (Current Design)' })).toBeTruthy();
  expect(screen.queryByRole('button', { name: 'Create bundle' })).toBeNull();
  stateRights();
  await chooseFiles();
  expect(screen.getByAltText('Preview of First.png').getAttribute('src')).toBe(preview);
  expect(screen.getByAltText('Preview of Second.png').getAttribute('data-hqd-surface')).toBe('capture');
  expect(double.commits).toHaveLength(0);
  const omit = screen.getByRole<HTMLInputElement>('checkbox', { name: 'Include First.png' });
  omit.focus();
  fireEvent.click(omit);
  const apply = await screen.findByRole('button', { name: 'Apply import' });
  expect(omit.checked).toBe(false);
  expect(document.activeElement).toBe(omit);
  expect(screen.getByText('1 of 2 selected')).toBeTruthy();
  fireEvent.click(apply);
  const done = await screen.findByRole('heading', { name: 'Imported 1 screen' });
  expect(document.activeElement).toBe(done);
  expect(double.count('import.pick')).toBe(1);
  expect(double.commits).toHaveLength(1);
  expect(JSON.stringify(double.commits)).not.toContain('First.png');
  expect(JSON.stringify(double.commits)).toContain('Example Studio');
  expect(double.documents.has('design/projects/' + contentKey(projectId(props.context.id)))).toBe(false);
  const saved = await workspace.readContent(active);
  expect(saved.versions).toHaveLength(1);
  expect(saved.versions[0]?.label).toBe('Imported Second.png');
  expect(navigate).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole('button', { name: 'View in Projects' }));
  await waitFor(() => expect(navigate).toHaveBeenCalledWith({ nav: 'projects', section: 'projects' }));
  const projects = await workspace.projectsFor(props.context);
  const session = projects.getSnapshot().session;
  expect(session.activeProjectId).toBe(active.id);
  expect(memoryFor(session, projectId(active.id)).selection).toEqual({ viewId: saved.versions[0]!.viewId, versionId: saved.versions[0]!.id });
});

it('switching the active Design project drops pending files and rights, with no shell fallback write', async () => {
  const { double, workspace, show } = realPickerFixture();
  await show();
  stateRights();
  await chooseFiles();
  await act(async () => { workspace.activeProject.set({ id: 'different', name: 'New project' }); });
  expect(screen.getByRole('button', { name: 'Change project (New project)' })).toBeTruthy();
  expect(screen.queryByRole('button', { name: 'Apply import' })).toBeNull();
  expect(screen.getByLabelText<HTMLInputElement>('Rights holder').value).toBe('');
  expect(choose().disabled).toBe(true);
  expect(double.commits).toHaveLength(0);
});

it('a project switch while access is being rechecked stops the original write before dispatch', async () => {
  const { double, workspace, show } = realPickerFixture();
  await show();
  stateRights();
  await chooseFiles();
  const pending = Promise.withResolvers<unknown>();
  const checks = double.count('design.capabilities');
  double.failWith((route) => route === 'design.capabilities' ? pending.promise : undefined);
  fireEvent.click(screen.getByRole('button', { name: 'Apply import' }));
  expect(double.count('design.capabilities')).toBe(checks + 1);
  await act(async () => {
    workspace.activeProject.set({ id: 'next-project', name: 'Next project' });
    pending.resolve({ ok: true, value: enabled });
  });
  expect(screen.getByRole('button', { name: 'Change project (Next project)' })).toBeTruthy();
  expect(double.count('import.commit')).toBe(0);
  expect(choose().disabled).toBe(true);
});

it('asks for a project before opening a picker in the local placeholder workspace', async () => {
  const { double, workspace, show, navigate } = realPickerFixture();
  workspace.activeProject.set(null);
  await show({ id: 'hq-local', name: 'Local projects' });
  expect(screen.queryByRole('button', { name: 'Choose files…' })).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: 'Open Projects' }));
  expect(navigate).toHaveBeenCalledWith({ nav: 'projects', section: 'projects' });
  expect(double.calls).toHaveLength(0);
});

it.each([{ ...enabled, imports: 'disabled' }, { ...enabled, pick: 'disabled' }, { ...enabled, held: [] }])(
  'keeps both pickers closed if host access is disabled or invalid (%#)', async (access) => {
    vi.stubGlobal('createImageBitmap', vi.fn());
    vi.stubGlobal('OffscreenCanvas', class { convertToBlob() {} });
    const { double, show } = realPickerFixture(() => access);
    await show();
    stateRights();
    expect(choose().disabled).toBe(true);
    const convert = screen.getByRole<HTMLButtonElement>('button', { name: 'Choose JPEG or WebP…' });
    expect(convert.disabled).toBe(true);
    expect(document.querySelector('input[type=file]')).toBeNull();
    fireEvent.click(choose());
    fireEvent.click(convert);
    expect(double.count('import.pick')).toBe(0);
    expect(double.commits).toHaveLength(0);
  });

it('rechecks access before apply and reconciles a lost commit reply exactly once', async () => {
  let allowed = true;
  const { double, show } = realPickerFixture(() => allowed ? enabled : { ...enabled, pick: 'disabled' });
  await show();
  stateRights();
  await chooseFiles();
  allowed = false;
  fireEvent.click(screen.getByRole('button', { name: 'Apply import' }));
  await screen.findByRole('button', { name: 'Check availability again' });
  expect(double.commits).toHaveLength(0);
  allowed = true;
  fireEvent.click(screen.getByRole('button', { name: 'Check availability again' }));
  const apply = screen.getByRole<HTMLButtonElement>('button', { name: 'Apply import' });
  await waitFor(() => expect(apply.disabled).toBe(false));
  double.loseNextCommitReply();
  fireEvent.click(apply);
  const check = await screen.findByRole('button', { name: 'Check' });
  expect(screen.getByRole<HTMLButtonElement>('button', { name: 'Choose different files' }).disabled).toBe(true);
  expect(screen.getByRole<HTMLInputElement>('checkbox', { name: 'Include Second.png' }).getAttribute('aria-disabled')).toBe('true');
  fireEvent.click(check);
  await screen.findByRole('heading', { name: 'Imported 2 screens' });
  expect(double.count('import.pick')).toBe(1);
  expect(double.commits).toHaveLength(1);
});

// Synthetic headers and a deterministic codec double exercise the renderer boundary. Real codecs need native qualification.
const jpeg = new Uint8Array([255, 216, 255, 192, 0, 8, 8, 0, 2, 0, 3, 1]);
const webp = new Uint8Array([82, 73, 70, 70, 18, 0, 0, 0, 87, 69, 66, 80, 86, 80, 56, 76, 5, 0, 0, 0, 47, 2, 64, 0, 0, 0]);
const selected = (name: string, bytes: Uint8Array, type = 'image/jpeg') =>
  new File([new Uint8Array(bytes)], name, { type, lastModified: Date.UTC(2026, 1, 1) });

function imageCodec() {
  const close = vi.fn();
  const decode = vi.fn(async () => ({ width: 3, height: 2, close }));
  const encode = vi.fn(async () => new Blob([new Uint8Array(syntheticPng(1, 3, 2))], { type: 'image/png' }));
  vi.stubGlobal('createImageBitmap', decode);
  vi.stubGlobal('OffscreenCanvas', class {
    getContext() { return { drawImage: vi.fn() }; }
    convertToBlob() { return encode(); }
  });
  vi.spyOn(imageTools, 'readThumbnail').mockResolvedValue(null);
  return { close, decode, encode };
}

it('converts explicit JPEG and WebP selections locally and preserves original names, hashes and rights in a single commit', async () => {
  const { close, decode } = imageCodec();
  const { double, workspace, show } = realPickerFixture();
  await show();
  expect(document.querySelector('input[type=file]')).toBeNull();
  stateRights();
  const input = screen.getByLabelText<HTMLInputElement>('JPEG or WebP images');
  const open = vi.spyOn(input, 'click').mockImplementation(() => {});
  await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Choose JPEG or WebP…' })); });
  expect(open).toHaveBeenCalledOnce();
  expect(decode).not.toHaveBeenCalled();
  fireEvent.change(input, { target: { files: [selected('Start.JPG', jpeg), selected('Finish.webp', webp, 'image/webp')] } });
  await screen.findByRole('heading', { name: 'Review the import' });
  expect(screen.getByText('WebP → PNG')).toBeTruthy();
  expect(screen.getByText('JPEG → PNG')).toBeTruthy();
  expect(close).toHaveBeenCalledTimes(2);
  expect(double.count('import.pick')).toBe(0);
  expect(double.commits).toHaveLength(0);
  fireEvent.click(screen.getByRole('button', { name: 'Apply import' }));
  await screen.findByRole('heading', { name: 'Imported 2 screens' });
  expect(double.commits).toHaveLength(1);
  if (!workspace.bridged) throw new Error('Expected a bridge');
  const records = await listRecords(workspace.importsFor(active).deps, importsProjectId(active.id));
  expect(records).toHaveLength(2);
  for (const [name, bytes] of [['Start.JPG', jpeg], ['Finish.webp', webp]] as const) {
    const row = records.find((item) => item.itemKey === name)!;
    expect(row.title).toBe(name.split('.')[0]);
    expect(row.provenance.originalName).toBe(name);
    expect(row.provenance.note).toContain(createHash('sha256').update(bytes).digest('hex'));
    expect(row.rights).toEqual({ basis: 'permission', holder: 'Example Studio' });
  }
  const content = await workspace.readContent(active);
  expect(content.versions).toHaveLength(2);
  expect(content.versions.every((version) => version.thumbnail?.mediaType === 'image/png')).toBe(true);
});

it('revocation between render and conversion prevents even opening the image dialog', async () => {
  const { decode } = imageCodec();
  let allowed = true;
  const { double, show } = realPickerFixture(() => allowed ? enabled : { ...enabled, pick: 'disabled' });
  await show();
  stateRights();
  const open = vi.spyOn(screen.getByLabelText<HTMLInputElement>('JPEG or WebP images'), 'click').mockImplementation(() => {});
  allowed = false;
  await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Choose JPEG or WebP…' })); });
  expect(open).not.toHaveBeenCalled();
  expect(decode).not.toHaveBeenCalled();
  expect(choose().disabled).toBe(true);
  expect(double.commits).toHaveLength(0);
});

it('rejects an entire mixed selection when a later file fails and never places a partial plan on screen', async () => {
  const { close } = imageCodec();
  const { double, show } = realPickerFixture();
  await show();
  stateRights();
  const wrong = selected('Renamed.webp', jpeg, 'image/webp');
  fireEvent.change(screen.getByLabelText('JPEG or WebP images'), { target: { files: [selected('Valid.jpg', jpeg), wrong] } });
  await screen.findByText(/Choose still JPEG or WebP images/u);
  expect(close).toHaveBeenCalledOnce();
  expect(screen.queryByRole('button', { name: 'Apply import' })).toBeNull();
  expect(double.commits).toHaveLength(0);
  expect(double.documents.size).toBe(0);
  expect(choose().disabled).toBe(false);
});

it('bounds conversion before reading or decoding, including animated WebP and oversized JPEG dimensions', async () => {
  const { decode } = imageCodec();
  const convert = withConvertedImportRights({ basis: 'owned', holder: 'Example' });
  const file = selected('image.jpg', jpeg);
  const read = vi.spyOn(file, 'arrayBuffer');
  expect(await convert([])).toBeNull();
  await expect(convert(Array(257).fill(file))).rejects.toMatchObject({ reason: 'too-many-files' });
  await expect(convert([file, file])).rejects.toMatchObject({ kind: 'invalid' });
  const batch = Array.from({ length: 5 }, (_, i) => Object.defineProperty(selected(i + '.jpg', jpeg), 'size', { value: 16 * 1024 * 1024 }));
  await expect(convert(batch)).rejects.toMatchObject({ reason: 'total-too-large' });
  Object.defineProperty(file, 'size', { value: 16 * 1024 * 1024 + 1 });
  await expect(convert([file])).rejects.toMatchObject({ reason: 'file-too-large' });
  expect(read).not.toHaveBeenCalled();
  const huge = jpeg.slice();
  huge[9] = 128;
  await expect(convert([selected('huge.jpg', huge)])).rejects.toMatchObject({ kind: 'invalid' });
  const animated = new Uint8Array([82, 73, 70, 70, 22, 0, 0, 0, 87, 69, 66, 80, 86, 80, 56, 88, 10, 0, 0, 0, 2, 0, 0, 0, 2, 0, 0, 1, 0, 0]);
  await expect(convert([selected('animated.webp', animated, 'image/webp')])).rejects.toMatchObject({ kind: 'invalid' });
  expect(decode).not.toHaveBeenCalled();
});

it('releases every bitmap on a decode mismatch or a failed or oversized PNG encode', async () => {
  const { decode, close, encode } = imageCodec();
  const convert = withConvertedImportRights({ basis: 'owned', holder: 'Example' });
  const files = [selected('still.jpg', jpeg)];
  decode.mockResolvedValueOnce({ width: 4, height: 2, close });
  await expect(convert(files)).rejects.toMatchObject({ kind: 'invalid' });
  expect(encode).not.toHaveBeenCalled();
  encode.mockRejectedValueOnce(new Error('Encoder unavailable'));
  await expect(convert(files)).rejects.toMatchObject({ kind: 'invalid' });
  encode.mockResolvedValueOnce(Object.defineProperty(new Blob(), 'size', { value: 16 * 1024 * 1024 + 1 }));
  await expect(convert(files)).rejects.toMatchObject({ kind: 'invalid' });
  encode.mockResolvedValueOnce(new Blob([jpeg], { type: 'image/png' }));
  await expect(convert(files)).rejects.toMatchObject({ kind: 'invalid' });
  expect(close).toHaveBeenCalledTimes(4);
});
