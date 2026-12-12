// @vitest-environment happy-dom
import { act, cleanup, fireEvent, render, waitFor, within } from '@testing-library/react';
import { createToastStore, ToastStoreProvider } from '@hq/ui';
import { afterEach, expect, test, vi } from 'vitest';
import { createReferencesEnvironment } from '../../app/sections/references/env.ts';
import { ReferencesSection } from '../../app/sections/references/View.tsx';
import { syntheticPng } from '../../projects/fakes/index.ts';
import { fakePorts } from '../src/fakes.ts';
import { pinsForProject } from '../src/graph-ops.ts';
import { ReferenceLibrary } from '../src/service.ts';
import { appScreenshot, screenshot } from '../test/fixtures.ts';
import { appTree } from '../test/graph-fixtures.ts';
import { ReferenceLibraryPanel } from './ReferenceLibraryPanel.tsx';

const project = { id: 'proj_alpha', name: 'Alpha' };
const noPreview = () => null;
const source = 'https://example.test/inspiration?platform=ios';
const data = 'data:image/png;base64,' + btoa(String.fromCharCode(...syntheticPng(12, 20, 40)));
const click = async (button: HTMLElement) => { await act(async () => { fireEvent.click(button); }); };
const change = (field: HTMLElement, value: string) => fireEvent.change(field, { target: { value } });
const escape = (dialog: HTMLElement) => fireEvent.keyDown(dialog, { key: 'Escape' });
function inputValue(field: HTMLElement) {
  if (!(field instanceof HTMLInputElement)) throw new TypeError('Expected an input field');
  return field.value;
}
const linkTransfer = (value: string) => ({
  types: ['text/uri-list'], files: [], getData: vi.fn((type: string) => type === 'text/uri-list' ? value : ''),
});

afterEach(() => { cleanup(); vi.restoreAllMocks(); });

async function environment() {
  const ports = fakePorts();
  let sequence = 0;
  const env = await createReferencesEnvironment({
    storage: ports.storage, clock: ports.clock, compareSlot: () => null, previewUrl: noPreview,
    ids: { label: 'fake:section-ids', next: (kind) => kind + '_fixture-' + ++sequence },
    imageDecoder: async () => ({ w: 20, h: 40 }),
    readBlob: async (digest) => ports.storage.blobs.get(digest)?.bytes ?? null,
  });
  return { env, ports };
}

test('dropping a link reviews only its address, preserves edits and waits for Save link', async () => {
  const { env, ports } = await environment();
  const fetch = vi.spyOn(globalThis, 'fetch').mockRejectedValue(new Error('No network expected'));
  const copy = vi.fn(async () => {});
  const view = render(<ReferencesSection env={env} currentProject={project} onCopyAddress={copy} />);
  const library = view.container.querySelector<HTMLElement>('section.hq-refs')!;
  const dataTransfer = linkTransfer('# Design example\r\n\r\nHTTPS://EXAMPLE.TEST:443/inspiration?platform=ios#payment\r\n');
  dataTransfer.types.push('text/html', 'text/plain');
  fireEvent.dragEnter(library, { dataTransfer });
  expect(view.getByText('Drop a link to review')).toBeTruthy();
  expect(fireEvent.dragOver(library, { dataTransfer })).toBe(false);
  expect(dataTransfer.getData).not.toHaveBeenCalled();
  expect(fireEvent.drop(library, { dataTransfer })).toBe(false);
  expect(view.queryByText('Drop a link to review')).toBeNull();
  expect(dataTransfer.getData.mock.calls).toEqual([['text/uri-list']]);
  const form = within(view.getByRole('dialog', { name: 'Save link' }));
  const address = form.getByLabelText<HTMLInputElement>('Source URL');
  expect(document.activeElement).toBe(address);
  expect(address.value).toBe(source + '#payment');
  expect(form.getByLabelText<HTMLInputElement>('Title (optional)').value).toBe('');
  const notes = form.getByLabelText<HTMLTextAreaElement>('Notes (optional)');
  change(notes, 'Keep this draft');
  const second = linkTransfer('https://other.test/');
  expect(fireEvent.drop(notes, { dataTransfer: second })).toBe(false);
  expect(fireEvent.drop(library, { dataTransfer: second })).toBe(false);
  expect(second.getData).not.toHaveBeenCalled();
  expect(notes.value).toBe('Keep this draft');
  expect(address.value).toBe(source + '#payment');
  await click(form.getByRole('button', { name: 'Cancel' }));
  expect(view.queryByRole('dialog')).toBeNull();
  expect(ports.storage.operations.some((op) => op.op === 'writeDocument')).toBe(false);
  await click(view.getByRole('button', { name: 'Save link' }));
  expect(inputValue(view.getByLabelText('Source URL'))).toBe('');
  escape(view.getByRole('dialog'));

  fireEvent.drop(library, { dataTransfer });
  const review = within(view.getByRole('dialog', { name: 'Save link' }));
  change(review.getByLabelText('Title (optional)'), 'Payment layout');
  await click(review.getByRole('button', { name: 'Save link' }));
  const saved = await view.findByRole('dialog', { name: 'Payment layout' });
  escape(saved);
  fireEvent.drop(library, { dataTransfer });
  const duplicate = within(view.getByRole('dialog', { name: 'Save link' }));
  expect(duplicate.getByLabelText<HTMLInputElement>('Title (optional)').value).toBe('');
  await click(duplicate.getByRole('button', { name: 'Save link' }));
  expect(await view.findByRole('dialog', { name: 'Payment layout' })).toBeTruthy();
  expect(ports.storage.operations.filter((op) => op.op === 'writeDocument')).toHaveLength(1);
  expect(Object.values(env.library.state.references)).toMatchObject([
    { kind: 'link', source: { url: source + '#payment' }, title: 'Payment layout', notes: '', asset: null },
  ]);
  expect(fetch).not.toHaveBeenCalled();
  expect(copy).not.toHaveBeenCalled();
  expect(ports.storage.blobs.size).toBe(0);
});

test('link drops reject unsafe, multiple and oversized lists without quoting them or reading alternate formats', async () => {
  const library = await ReferenceLibrary.open(fakePorts());
  const store = createToastStore();
  const files = vi.fn();
  const view = render(<ToastStoreProvider store={store}>
    <ReferenceLibraryPanel library={library} currentProject={null} previewUrl={noPreview} onDropFiles={files} />
  </ToastStoreProvider>);
  const section = view.getByRole('region', { name: 'References' });
  const other = linkTransfer(source);
  fireEvent.drop(section, { dataTransfer: { ...other, types: ['text/plain', 'text/html'] } });
  const image = new File(['image'], 'example.png', { type: 'image/png' });
  fireEvent.drop(section, { dataTransfer: { ...other, types: ['text/uri-list', 'Files'], files: [image] } });
  expect(files).toHaveBeenCalledWith([image]);
  expect(other.getData).not.toHaveBeenCalled();
  expect(store.getSnapshot()).toHaveLength(0);
  for (const value of [source + '\n' + source, 'file:///private', source + '&token=private',
    '#'.repeat(4096) + '\n' + source, '# comment\n'.repeat(32) + source]) {
    expect(fireEvent.drop(section, { dataTransfer: linkTransfer(value) })).toBe(false);
    expect(view.queryByRole('dialog')).toBeNull();
  }
  expect(store.getSnapshot()[0]).toMatchObject({ tone: 'warning', title: 'Drop one public link at a time' });
  expect(JSON.stringify(store.getSnapshot())).not.toContain('private');
  expect(view.container.textContent).not.toContain('private');
});

test('link drops leave fields, active forms, sample and unavailable libraries alone', async () => {
  const { env, ports } = await environment();
  await env.library.saveLink({ url: source });
  const view = render(<ReferencesSection env={env} currentProject={project} />);
  const library = view.container.querySelector<HTMLElement>('section.hq-refs')!;
  const dataTransfer = linkTransfer('https://other.test/');
  const search = view.getByLabelText('Search references');
  change(search, 'inspiration');
  expect(fireEvent.drop(search, { dataTransfer })).toBe(false);
  expect(inputValue(search)).toBe('inspiration');
  await click(view.getByRole('button', { name: 'New collection' }));
  const name = view.getByLabelText('New collection name');
  change(name, 'Unfinished');
  fireEvent.drop(library, { dataTransfer });
  expect(inputValue(name)).toBe('Unfinished');
  escape(name);
  for (const attr of ['data-hqd-sample', 'inert', 'aria-busy']) {
    view.container.setAttribute(attr, 'true');
    expect(fireEvent.drop(library, { dataTransfer })).toBe(false);
    view.container.removeAttribute(attr);
  }
  ports.storage.readOnly = true;
  await act(async () => { await env.library.saveLink({ url: 'https://blocked.test/' }); });
  expect(env.library.access.mode).toBe('read-only');
  expect(fireEvent.drop(library, { dataTransfer })).toBe(false);
  expect(dataTransfer.getData).not.toHaveBeenCalled();
  expect(view.queryByRole('dialog')).toBeNull();
});

test('save a link without any preview request, then import a separately verified screenshot with that source', async () => {
  const { env, ports } = await environment();
  const fetch = vi.spyOn(globalThis, 'fetch').mockRejectedValue(new Error('No network expected'));
  const taste = vi.fn();
  const view = render(<ReferencesSection env={env} currentProject={project} onSendToTaste={taste} />);
  await click(view.getByRole('button', { name: 'Save link' }));
  const form = within(view.getByRole('dialog', { name: 'Save link' }));
  const address = form.getByLabelText('Source URL');
  expect(document.activeElement).toBe(address);
  change(address, 'file:///example.png');
  await click(form.getByRole('button', { name: 'Save link' }));
  expect(address.getAttribute('aria-invalid')).toBe('true');
  expect(Object.keys(env.library.state.references)).toHaveLength(0);
  change(address, source);
  change(form.getByLabelText('Title (optional)'), 'Checkout example');
  change(form.getByLabelText('Patterns (optional)'), 'Billing, Payment');
  await click(form.getByRole('button', { name: 'Save link' }));
  const detail = within(await view.findByRole('dialog', { name: 'Checkout example' }));
  expect(detail.getByText('Link only')).toBeTruthy();
  expect(detail.queryByRole('img')).toBeNull();
  expect(view.container.querySelector('a[href]')).toBeNull();
  expect(fetch).not.toHaveBeenCalled();
  expect(ports.storage.blobs.size).toBe(0);
  expect(Object.keys(env.graph.state.captures)).toHaveLength(0);
  await click(detail.getByRole('button', { name: 'Use in Alpha' }));
  await waitFor(() => expect(Object.values(env.library.state.uses)).toHaveLength(1));
  await click(detail.getByRole('button', { name: 'Rate taste' }));
  expect(taste).toHaveBeenCalledWith(expect.objectContaining({ title: 'Checkout example', detail: 'Link only · example.test/inspiration', imageUrl: null }));

  const file = new File([Uint8Array.from(syntheticPng(5, 20, 40))], 'receipt.png',
    { type: 'image/png', lastModified: Date.parse('2026-02-01T01:23:00Z') });
  await act(async () => {
    fireEvent.change(detail.getByLabelText('Choose a screenshot for this source'), { target: { files: [file] } });
  });
  expect(view.queryByRole('dialog')).toBeNull();
  expect((view.getByLabelText('Website URL') as HTMLInputElement).value).toBe(source);
  expect(ports.storage.blobs.size).toBe(0);
  await click(view.getByRole('button', { name: 'Links' }));
  change(view.getByLabelText('Patterns (optional)'), 'Receipt, Payment');
  await click(view.getByRole('button', { name: 'Import image' }));
  await waitFor(() => expect(Object.keys(env.graph.state.captures)).toHaveLength(1));
  const records = Object.values(env.library.state.references);
  expect(records).toHaveLength(2);
  const link = records.find((entry) => entry.kind === 'link')!;
  const imported = records.find((entry) => entry.kind === 'screenshot')!;
  expect(link.asset).toBeNull();
  expect(link.source).toEqual(imported.source);
  expect(imported.tags).toEqual(['payment', 'receipt']);
  expect(imported.rights.status).toBe('unknown');
  expect(Object.values(env.graph.state.captures)[0]!.referenceId).toBe(imported.id);
  await click(await view.findByRole('button', { name: 'View screenshot' }));
  await waitFor(() => expect(view.container.querySelector('.hq-refs-detail-image')?.getAttribute('src')).toMatch(/^data:image\/png/u));
  escape(view.getByRole('dialog'));
  expect(view.getByRole('button', { name: 'Links' }).getAttribute('aria-pressed')).toBe('true');
});

test('an address-only repeat opens the original link, while different annotations stay available to copy', async () => {
  const { env, ports } = await environment();
  const url = source + '#payment';
  await env.library.saveLink({ url, title: 'Original title', notes: 'Saved notes', tags: ['checkout'] });
  const before = Object.values(env.library.state.references);
  const writes = () => ports.storage.operations.filter((op) => op.op === 'writeDocument').length;
  const originalWrites = writes();
  const copy = vi.fn(async () => {});
  const notices = createToastStore();
  const view = render(<ToastStoreProvider store={notices}>
    <ReferencesSection env={env} currentProject={project} onCopyAddress={copy} />
  </ToastStoreProvider>);
  const enterLink = async () => {
    await click(view.getByRole('button', { name: 'Save link' }));
    const form = within(view.getByRole('dialog', { name: 'Save link' }));
    change(form.getByLabelText('Source URL'), url);
    return form;
  };
  const repeat = await enterLink();
  await click(repeat.getByRole('button', { name: 'Save link' }));
  const viewer = await view.findByRole('dialog', { name: 'Original title' });
  expect(viewer.querySelector('.hq-refs-address')?.textContent).toBe(url);
  const repeatNote = within(viewer).getByText(/Already saved\. Kept the original details and save date/u);
  expect(repeatNote.getAttribute('role')).toBe('status');
  expect(notices.getSnapshot()).toHaveLength(0);
  expect(viewer.querySelector('img, a[href]')).toBeNull();
  await click(within(viewer).getByRole('button', { name: 'Copy address' }));
  expect(copy).toHaveBeenCalledWith(url);
  escape(viewer);

  const edited = await enterLink();
  change(edited.getByLabelText('Notes (optional)'), 'Keep this draft');
  await click(edited.getByRole('button', { name: 'Save link' }));
  expect((edited.getByLabelText('Notes (optional)') as HTMLTextAreaElement).value).toBe('Keep this draft');
  expect(await edited.findByText(/Copy any new text/u)).toBeTruthy();
  expect(notices.getSnapshot().some(notice => notice.title === 'Already saved')).toBe(false);
  await click(await edited.findByRole('button', { name: 'View saved link' }));
  expect(within(await view.findByRole('dialog', { name: 'Original title' })).getByText('Saved notes')).toBeTruthy();
  expect(Object.values(env.library.state.references)).toEqual(before);
  expect(writes()).toBe(originalWrites);
  expect(ports.storage.blobs.size).toBe(0);
});

test('a draft survives navigation, arrow keys edit text, and filing remains usable after leaving a filter', async () => {
  const library = await ReferenceLibrary.open(fakePorts());
  await library.importMany([appScreenshot(), screenshot()]);
  const view = render(<ReferenceLibraryPanel library={library} currentProject={project} previewUrl={() => data} />);
  const open = view.getByRole('button', { name: 'Show details for Notes editor toolbar' });
  await click(open);
  const dialog = view.getByRole('dialog');
  const detail = within(dialog);
  await click(detail.getByRole('button', { name: 'Edit details' }));
  const notes = detail.getByLabelText('Notes');
  change(notes, 'Inspect spacing');
  fireEvent.keyDown(notes, { key: 'ArrowRight' });
  expect(detail.getByRole('heading', { level: 3 }).textContent).toBe('Notes editor toolbar');
  await click(detail.getByRole('button', { name: 'Next reference' }));
  await click(detail.getByRole('button', { name: 'Previous reference' }));
  expect((detail.getByLabelText('Notes') as HTMLTextAreaElement).value).toBe('Inspect spacing');
  change(detail.getByLabelText('Patterns'), 'Toolbar, Navigation');
  await click(detail.getByRole('button', { name: 'Save details' }));
  expect(await detail.findByText('Inspect spacing')).toBeTruthy();
  await click(detail.getByRole('button', { name: 'New collection' }));
  change(detail.getByLabelText('New collection name'), 'Review');
  await click(detail.getByRole('button', { name: 'Create and add' }));
  expect((await detail.findByRole('checkbox', { name: 'Review' }) as HTMLInputElement).checked).toBe(true);
  await click(detail.getByRole('button', { name: 'Star Notes editor toolbar' }));
  await waitFor(() => expect(detail.getByRole('button', { name: 'Star Notes editor toolbar' }).getAttribute('aria-pressed')).toBe('true'));
  escape(dialog);
  expect(document.activeElement).toBe(open);
  await click(view.getByRole('button', { name: /^Starred/u }));
  expect(view.container.querySelectorAll('.hq-refs-open')).toHaveLength(1);
  await click(open);
  const filtered = within(view.getByRole('dialog'));
  await click(filtered.getByRole('button', { name: 'Star Notes editor toolbar' }));
  expect(await filtered.findByText('Outside current filters')).toBeTruthy();
  expect(filtered.getByRole('img').getAttribute('src')).toBe(data);
  await click(filtered.getByRole('checkbox', { name: 'Review' }));
  await waitFor(() => expect((filtered.getByRole('checkbox', { name: 'Review' }) as HTMLInputElement).checked).toBe(false));
  escape(view.getByRole('dialog'));
  expect(document.activeElement).toBe(view.getByLabelText('Search references'));
});

test('project use and collection filters compose, and deselecting a collection keeps its contents', async () => {
  const library = await ReferenceLibrary.open(fakePorts());
  await library.importMany([appScreenshot(), screenshot()]);
  const view = render(<ReferenceLibraryPanel library={library} currentProject={project} previewUrl={noPreview} />);
  const editor = within(view.getByRole('button', { name: 'Show details for Notes editor toolbar' }).closest('article')!);
  await click(editor.getByRole('button', { name: 'Use in project Alpha' }));
  expect(await editor.findByText('Used in Alpha')).toBeTruthy();
  await click(view.getByRole('button', { name: 'Show details for Example pricing page' }));
  const dialog = view.getByRole('dialog');
  await click(within(dialog).getByRole('button', { name: 'New collection' }));
  change(within(dialog).getByLabelText('New collection name'), 'Sites to review');
  await click(within(dialog).getByRole('button', { name: 'Create and add' }));
  expect((await within(dialog).findByRole('checkbox', { name: 'Sites to review' }) as HTMLInputElement).checked).toBe(true);
  escape(dialog);

  const collection = await view.findByTitle('Sites to review');
  await click(collection);
  expect(view.queryByRole('button', { name: 'Show details for Notes editor toolbar' })).toBeNull();
  await click(view.getByRole('button', { name: 'In project' }));
  expect(view.getByText('No references match these filters.')).toBeTruthy();
  await click(collection);
  expect(collection.getAttribute('aria-pressed')).toBe('false');
  expect(view.getByRole('button', { name: 'Show details for Notes editor toolbar' })).toBeTruthy();
  expect(view.queryByRole('button', { name: 'Show details for Example pricing page' })).toBeNull();
  expect(Object.values(library.state.collections)[0]?.referenceIds).toHaveLength(1);
});

test('related results have a way back and section remount preserves the library’s filters without reopening a dialog', async () => {
  const library = await ReferenceLibrary.open(fakePorts());
  await library.importMany([appScreenshot(), screenshot({ tags: ['toolbar'] })]);
  const panel = <ReferenceLibraryPanel library={library} currentProject={project} previewUrl={noPreview} />;
  const view = render(panel);
  change(view.getByLabelText('Search references'), 'editor');
  await click(view.getByRole('button', { name: 'Apps' }));
  const filters = view.getByRole('button', { name: 'Filters' });
  expect(filters.getAttribute('aria-expanded')).toBe('false');
  filters.focus();
  await click(filters);
  expect(document.activeElement).toBe(view.getByLabelText('Source'));
  change(view.getByLabelText('Source'), 'ios:com.example.notes');
  escape(view.getByLabelText('Source'));
  expect(document.activeElement).toBe(filters);
  expect(filters.getAttribute('aria-expanded')).toBe('false');
  expect(filters.textContent).toContain('Filters (1)');
  await click(view.getByRole('button', { name: 'Show details for Notes editor toolbar' }));
  await click(view.getByRole('button', { name: 'Browse pattern toolbar' }));
  expect(view.queryByRole('dialog')).toBeNull();
  expect(view.container.querySelectorAll('.hq-refs-open')).toHaveLength(2);
  expect(filters.getAttribute('aria-expanded')).toBe('true');
  expect((view.getByLabelText('Pattern') as HTMLSelectElement).value).toBe('toolbar');
  await click(view.getByRole('button', { name: /Back to reference/u }));
  expect(view.getByRole('dialog', { name: 'Notes editor toolbar' })).toBeTruthy();
  view.unmount();
  const back = render(panel);
  expect(back.queryByRole('dialog')).toBeNull();
  expect((back.getByLabelText('Search references') as HTMLInputElement).value).toBe('editor');
  expect(back.getByRole('button', { name: 'Apps' }).getAttribute('aria-pressed')).toBe('true');
  expect((back.getByLabelText('Source') as HTMLSelectElement).value).toBe('ios:com.example.notes');
  await click(back.getByRole('button', { name: 'Clear filters' }));
  expect(document.activeElement).toBe(back.getByLabelText('Search references'));
  expect(back.getByRole('button', { name: 'Filters' }).getAttribute('aria-expanded')).toBe('false');
  expect(back.container.querySelectorAll('.hq-refs-open')).toHaveLength(2);
});

test('focus mode preserves filing and scroll, while pan keys stay with the full-size image', async () => {
  const library = await ReferenceLibrary.open(fakePorts());
  await library.importMany([appScreenshot(), screenshot()]);
  const view = render(<ReferenceLibraryPanel library={library} currentProject={project} previewUrl={() => data} />);
  await click(view.getByRole('button', { name: 'Show details for Notes editor toolbar' }));
  const dialog = view.getByRole('dialog');
  const viewer = within(dialog);
  const inspector = viewer.getByLabelText('Reference details');
  await click(viewer.getByRole('button', { name: 'New collection' }));
  change(viewer.getByLabelText('New collection name'), 'In progress');
  inspector.scrollTop = 85;
  await click(viewer.getByRole('button', { name: 'Hide details' }));
  expect(inspector.hidden).toBe(true);
  await click(viewer.getByRole('button', { name: 'Show details' }));
  expect(inspector.scrollTop).toBe(85);
  expect((viewer.getByLabelText('New collection name') as HTMLInputElement).value).toBe('In progress');
  escape(viewer.getByRole('button', { name: 'Cancel new collection' }));
  expect(document.activeElement).toBe(viewer.getByRole('button', { name: 'New collection' }));
  expect(Object.keys(library.state.collections)).toHaveLength(0);

  await click(viewer.getByRole('button', { name: 'Actual size' }));
  const image = viewer.getByRole('region', { name: /Full size image/u });
  expect(document.activeElement).toBe(image);
  expect(fireEvent.keyDown(image, { key: 'ArrowRight' })).toBe(true);
  expect(viewer.getByText('1 of 2')).toBeTruthy();
  await click(viewer.getByRole('button', { name: 'Fit image' }));
  fireEvent.keyDown(viewer.getByRole('heading', { level: 3 }), { key: 'ArrowRight' });
  expect(viewer.getByText('2 of 2')).toBeTruthy();
  expect(inspector.scrollTop).toBe(0);
  escape(dialog);
  expect(document.activeElement).toBe(view.getByRole('button', { name: 'Show details for Example pricing page' }));
});

test('the flow viewer shows the ordered portrait, ignores stale reads and pins the exact screen without disturbing search', async () => {
  const { env } = await environment();
  await env.library.importReference(screenshot());
  await env.graph.importTree(appTree());
  const reads: ((src: string) => void)[] = [];
  const previewImage = vi.fn(() => new Promise<string>((resolve) => reads.push(resolve)));
  const view = render(<ReferencesSection env={{ ...env, previewImage }} currentProject={project} />);
  change(view.getByLabelText('Search references'), 'missing');
  const trigger = view.getByRole('button', { name: /Flow · Create a note/u });
  trigger.focus();
  await click(trigger);
  const dialog = view.getByRole('dialog', { name: 'Note list' });
  const detail = within(dialog);
  const old = reads.at(-1)!;
  expect(detail.getByText('1 of 2')).toBeTruthy();
  await click(detail.getByRole('button', { name: 'Next screen' }));
  const latest = reads.at(-1)!;
  expect(old).not.toBe(latest);
  await act(async () => { latest(data); old('data:image/png;base64,STALE'); });
  const image = detail.getByRole('img', { name: 'Editor' });
  expect(image.getAttribute('src')).toBe(data);
  expect(image.getAttribute('data-presentation')).toBe('phone');
  await click(detail.getByRole('button', { name: 'Hide details' }));
  expect(detail.queryByLabelText('Flow details')).toBeNull();
  await click(detail.getByRole('button', { name: 'Show details' }));
  await click(detail.getByRole('button', { name: 'Pin this capture in Alpha' }));
  await waitFor(() => expect(pinsForProject(env.graph.state, project.id)).toHaveLength(1));
  const pin = pinsForProject(env.graph.state, project.id)[0]!;
  expect(env.graph.state.subjects[env.graph.state.captures[pin.captureId]!.subjectId]!.title).toBe('Editor');
  escape(dialog);
  expect(document.activeElement).toBe(trigger);
  expect((view.getByLabelText('Search references') as HTMLInputElement).value).toBe('missing');
});

test('an unconfirmed link write stays blocked until reload and keeps the address available for review', async () => {
  const { env, ports } = await environment();
  ports.storage.failNextWrite = 'after-apply';
  const view = render(<ReferencesSection env={env} currentProject={null} />);
  await click(view.getByRole('button', { name: 'Save link' }));
  const form = within(view.getByRole('dialog'));
  change(form.getByLabelText('Source URL'), source);
  await click(form.getByRole('button', { name: 'Save link' }));
  expect(await form.findByText(/may or may not have completed/u)).toBeTruthy();
  expect((form.getByRole('button', { name: 'Save link' }) as HTMLButtonElement).disabled).toBe(true);
  await click(form.getByRole('button', { name: 'Reload library' }));
  await waitFor(() => expect(env.library.access.mode).toBe('writable'));
  expect((form.getByLabelText('Source URL') as HTMLInputElement).value).toBe(source);
  escape(view.getByRole('dialog'));
  expect(view.getByRole('button', { name: 'Show details for example.test/inspiration' })).toBeTruthy();
  expect(ports.storage.operations.filter((operation) => operation.op === 'writeDocument')).toHaveLength(1);
});

test('opening a card beyond the initial preview budget loads its own verified asset', async () => {
  const library = await ReferenceLibrary.open(fakePorts());
  for (let index = 0; index < 25; index += 1) {
    await library.importReference(appScreenshot({ title: 'Screen ' + index,
      asset: { bytes: Uint8Array.of(index), mediaType: 'image/png', w: 20, h: 40 } }));
  }
  const previewImage = vi.fn(async () => data);
  const view = render(<ReferenceLibraryPanel library={library} currentProject={null} previewImage={previewImage} previewUrl={noPreview} />);
  await waitFor(() => expect(view.container.querySelectorAll('.hq-refs-thumb img')).toHaveLength(24));
  const last = [...view.container.querySelectorAll<HTMLElement>('.hq-refs-open')].find((button) => !button.querySelector('img'))!;
  const title = last.getAttribute('aria-label')!.replace('Show details for ', '');
  const target = Object.values(library.state.references).find((item) => item.title === title)!;
  await click(last);
  expect(await within(view.getByRole('dialog')).findByRole('img', { name: title })).toBeTruthy();
  expect(previewImage).toHaveBeenCalledWith(target.asset);
  expect(view.container.querySelectorAll('.hq-refs-thumb img')).toHaveLength(24);
});

test('switching workspaces clears the file queue, filters and draft even for the same saved URL', async () => {
  const a = await environment();
  const b = await environment();
  await a.env.library.saveLink({ url: source, title: 'Shared title' });
  await b.env.library.saveLink({ url: source, title: 'Shared title' });
  const view = render(<ReferencesSection env={a.env} currentProject={null} />);
  const file = new File([Uint8Array.from(syntheticPng(2, 20, 40))], 'pending.png', { type: 'image/png' });
  await act(async () => {
    fireEvent.change(view.getByLabelText('Choose a screenshot to import'), { target: { files: [file] } });
  });
  change(view.getByLabelText('Search references'), 'Shared');
  await click(view.getByRole('button', { name: 'Show details for Shared title' }));
  const detail = within(view.getByRole('dialog'));
  await click(detail.getByRole('button', { name: 'Edit details' }));
  change(detail.getByLabelText('Notes'), 'Only for workspace A');
  view.rerender(<ReferencesSection env={b.env} currentProject={null} />);
  expect(view.queryByRole('dialog')).toBeNull();
  expect(view.queryByLabelText('Import queue')).toBeNull();
  expect((view.getByLabelText('Search references') as HTMLInputElement).value).toBe('');
  await click(view.getByRole('button', { name: 'Show details for Shared title' }));
  expect(within(view.getByRole('dialog')).queryByLabelText('Notes')).toBeNull();
  expect(view.container.textContent).not.toContain('Only for workspace A');
});
