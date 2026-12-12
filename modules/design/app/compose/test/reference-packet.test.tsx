// @vitest-environment happy-dom
import { webcrypto } from 'node:crypto';
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { syntheticPng } from '../../../projects/fakes/index.ts';
import { fakePorts } from '../../../references/src/fakes.ts';
import { GRAPH_DOCUMENT_KEY } from '../../../references/src/graph-contract.ts';
import { packetDigestOf, type ReferencePacket } from '../../../references/src/packet.ts';
import { openGraph, pageCapture, PERMITTED, websiteTree } from '../../../references/test/graph-fixtures.ts';
import { ReferencesSection } from '../../sections/references/View.tsx';
import { createReferencesEnvironment } from '../../sections/references/env.ts';
import { packetFiles, PacketProblem, reviewPacket } from '../../sections/references/packet-files.ts';

beforeEach(() => vi.stubGlobal('crypto', webcrypto));
afterEach(() => { cleanup(); vi.restoreAllMocks(); vi.unstubAllGlobals(); });

const decode = async () => ({ w: 32, h: 20 });
const json = (packet: unknown, name = 'internal.packet.json') => new File([JSON.stringify(packet)], name);
const inFolder = (file: File, path: string) => Object.defineProperty(file, 'webkitRelativePath', { value: path });

async function fixture(first = syntheticPng(1)) {
  const { graph, ports } = await openGraph();
  const capture = (bytes: Uint8Array) => pageCapture('example', {
    capturedBy: 'agent-reported', producer: { id: 'fixture', label: 'Example study' },
    asset: { bytes, mediaType: 'image/png', w: 32, h: 20 },
  });
  const imported = await graph.importTree(websiteTree({ pages: [
    { title: 'Welcome', url: 'https://example.com/', captures: [
      { ...capture(first), rights: PERMITTED, anchors: [{ kind: 'section', key: 'hero', label: 'Header' }] },
    ] },
    { title: 'Account', url: 'https://example.com/account', captures: [
      { ...capture(syntheticPng(2)), rights: { vocabulary: 'producer.study-corpus/v1', value: 'private' } },
      { kind: 'screenshot', captureKey: 'empty', capturedAt: ports.clock.now(), capturedBy: 'agent-reported' },
    ] },
  ] }));
  if (!imported.ok) throw new Error('Invalid synthetic fixture');
  const internal = await graph.exportPacket({ mode: 'internal' });
  const publishable = await graph.exportPacket({ mode: 'publishable' });
  if (!internal.ok || !publishable.ok) throw new Error('Could not export fixture');
  const packet = internal.value.packet;
  const media = [...ports.storage.blobs].map(([digest, blob]) => new File([Uint8Array.from(blob.bytes)], digest.slice(7)));
  return { packet, subset: publishable.value.packet, manifest: json(packet), media };
}

async function receiver() {
  const { storage, clock } = fakePorts();
  const env = await createReferencesEnvironment({
    storage, clock, ids: { label: 'fake:fixture', next: kind => kind + '_fixture' },
    imageDecoder: decode, previewUrl: () => null, compareSlot: () => null,
    readBlob: async digest => storage.blobs.get(digest)?.bytes.slice() ?? null,
  });
  const writes = () => storage.operations.filter(op => op.op === 'writeDocument' || op.op === 'putBlob');
  return { env, storage, writes };
}

const button = (name: string) => screen.getByRole('button', { name });
const click = (name: string) => fireEvent.click(button(name));
function select(files: File[], folder = false) {
  click('Import packet');
  const input = screen.getByLabelText(folder ? 'Reference packet folder' : 'Reference packet files');
  fireEvent.change(input, { target: { files } });
}
const permission = () => screen.findByRole('checkbox', { name: /I have permission/ });

it('reviews selected files before permission, preserves inert links, fills missing media and reports an identical repeat', async () => {
  const { env, storage, writes } = await receiver();
  const { packet, manifest, media } = await fixture();
  const network = vi.spyOn(globalThis, 'fetch').mockRejectedValue(new Error('No origin request expected'));
  expect((await env.library.saveLink({ url: 'https://example.com/#welcome', title: 'Saved address' })).status).toBe('created');
  const before = env.library.state;
  const start = writes().length;
  const adopt = vi.spyOn(env.graph, 'adoptPacket');
  render(<ReferencesSection env={env} currentProject={null} />);
  select([manifest, media[0]!]);
  const check = await permission();
  const dialog = within(screen.getByRole('dialog', { name: 'Import reference packet' }));
  expect(dialog.getByText('https://example.com')).toBeTruthy();
  expect(dialog.getByText('1 to retain · 1 unavailable')).toBeTruthy();
  expect(dialog.getByText(/1 unknown · 1 restricted \(1 private\)/)).toBeTruthy();
  expect(dialog.queryByRole('link')).toBeNull();
  expect(button('Add to graph').getAttribute('aria-disabled')).toBe('true');
  click('Add to graph');
  expect(writes()).toHaveLength(start);
  expect(adopt).not.toHaveBeenCalled();
  fireEvent.click(check);
  const submit = button('Add to graph');
  await act(async () => { submit.click(); submit.click(); });
  await screen.findByText(/Added 3 captures/);
  expect(adopt).toHaveBeenCalledTimes(1);
  expect(adopt.mock.calls[0]![0]).toEqual(packet);
  expect(storage.blobs.size).toBe(1);
  expect(screen.getByRole('heading', { name: 'Reference graph' })).toBeTruthy();
  const records = Object.values(env.graph.state.captures);
  expect(records.every(record => record.provenance.packetDigest === packet.packetDigest && record.rights.setBy === 'agent-reported')).toBe(true);
  expect(records.map(record => record.availability.content).sort()).toEqual(['blob-missing', 'no-image', 'present']);
  expect(records.some(record => record.rights.private)).toBe(true);
  expect(records.some(record => record.rights.effective === 'unknown')).toBe(true);
  const image = records.find(record => record.availability.content === 'present')!.asset!;
  expect(await env.previewImage!({ ...image, w: null, h: null })).toMatch(/^data:image\/png;base64,/);
  expect(await env.previewImage!({ ...image, w: null, h: 21 })).toBeNull();
  click('Close');
  select([manifest, media[1]!]);
  fireEvent.click(await permission());
  expect(screen.getByText('2 to retain · 0 unavailable')).toBeTruthy();
  click('Add to graph');
  await screen.findByText(/Updated the reference graph/);
  expect(storage.blobs.size).toBe(2);
  const after = writes().length;
  click('Close');
  select([manifest]);
  fireEvent.click(await permission());
  click('Add to graph');
  await screen.findByText(/Already in the reference graph/);
  expect(writes()).toHaveLength(after);
  expect(env.library.state).toBe(before);
  expect(network).not.toHaveBeenCalled();
});

it('offers the two producer versions and never reads private bytes when reviewing the publishable subset', async () => {
  const { env, storage } = await receiver();
  const { packet, manifest, subset, media } = await fixture();
  const folder = packet.packetDigest.slice(7) + '/';
  const files = [manifest, json(subset, 'publishable.packet.json'), json({}, 'receipt.json')].map(file => inFolder(file, folder + file.name));
  const privateMedia = media.find(file => file.name !== subset.blobs[0]!.digest.slice(7))!;
  const readPrivate = vi.spyOn(privateMedia, 'arrayBuffer');
  const readInternal = vi.spyOn(manifest, 'arrayBuffer');
  render(<ReferencesSection env={env} currentProject={null} />);
  select([...files, ...media.map(file => inFolder(file, folder + 'blobs/' + file.name))], true);
  expect(screen.queryByRole('checkbox', { name: /I have permission/ })).toBeNull();
  click('Review publishable');
  fireEvent.click(await permission());
  expect(screen.getByText(/excluded 2 captures/)).toBeTruthy();
  click('Add to graph');
  await screen.findByText(/Added 1 capture/);
  expect(readPrivate).not.toHaveBeenCalled();
  expect(readInternal).not.toHaveBeenCalled();
  expect([...storage.blobs.keys()]).toEqual([subset.blobs[0]!.digest]);
});

it('rejects mixed folders, traversal, stray files, duplicate names and excessive selections before reading', () => {
  const meta = inFolder(json({}), 'one/internal.packet.json');
  const read = vi.spyOn(meta, 'arrayBuffer');
  const name = '0'.repeat(64);
  for (const path of ['other/blobs/', 'one/../', '/blobs/', 'one/blobs/nested/', 'one\\blobs\\']) {
    expect(() => packetFiles([meta, inFolder(new File(['x'], name), path + name)], true)).toThrow(PacketProblem);
  }
  expect(() => packetFiles([meta, meta], true)).toThrow(PacketProblem);
  expect(() => packetFiles([json({}), new File(['x'], 'script.js')], false)).toThrow(PacketProblem);
  expect(() => packetFiles(Array<File>(257).fill(meta), true)).toThrow(/256/);
  const large = Object.defineProperty(json({}), 'size', { value: 2_000_001 });
  expect(() => packetFiles([large], false)).toThrow(/2 MB/);
  const batch = [1, 2, 3, 4].map(i => Object.defineProperty(new File(['x'], String(i).repeat(64)), 'size', { value: 16 * 1024 * 1024 }));
  expect(() => packetFiles([json({}), ...batch], false)).toThrow(/64 MiB/);
  expect(read).not.toHaveBeenCalled();
});

it('rejects ambiguous JSON, unsupported versions, tampering, forged identities and disguised content', async () => {
  const { packet, manifest, media } = await fixture();
  function read(file: File, ...blobs: File[]) {
    return reviewPacket(packetFiles([file, ...blobs], false), file, new AbortController().signal, decode);
  }
  const duplicate = JSON.stringify(packet).replace('{', '{"mo\\u0064e":"internal",');
  await expect(read(new File([duplicate], 'packet.json'))).rejects.toThrow(/duplicate/);
  await expect(read(json({ ...packet, schema: 'hq.design.reference-packet/v2' }))).rejects.toThrow(/newer/);
  await expect(read(json({ ...packet, path: '../unselected' }))).rejects.toThrow(/format/);
  await expect(read(json(packet, 'publishable.packet.json'))).rejects.toThrow(/identity/);
  await expect(read(json({ ...packet, packetDigest: 'sha256:' + '0'.repeat(64) }))).rejects.toThrow(/digest/);
  const forged: ReferencePacket = { ...packet, subjects: packet.subjects.map(item => ({ ...item, title: 'Changed' })) };
  await expect(read(json(forged))).rejects.toThrow(/digest/);
  const { packetDigest: original, ...body } = packet;
  const altered = { ...body, anchors: body.anchors.map(item => ({ ...item, key: 'different' })) };
  expect(await packetDigestOf(altered)).not.toBe(original);
  await expect(read(json({ ...altered, packetDigest: await packetDigestOf(altered) }))).rejects.toThrow(/identities/);
  const claimed = { ...body, captures: body.captures.map(item => item.rights.private
    ? { ...item, rights: { ...item.rights, effective: 'permitted' as const, private: false, basis: 'Forged' } } : item) };
  await expect(read(json({ ...claimed, packetDigest: await packetDigestOf(claimed) }))).rejects.toThrow(/validation/);
  await expect(read(manifest, new File([new Uint8Array(media[0]!.size)], media[0]!.name))).rejects.toThrow(/digest/);
  await expect(read(manifest, new File(['x'], media[0]!.name))).rejects.toThrow(/size/);
  await expect(read(manifest, new File(['x'], '0'.repeat(64)))).rejects.toThrow(/does not belong/);
  const spoof = await fixture(new TextEncoder().encode('<svg onload="bad()"/>'));
  await expect(read(spoof.manifest, ...spoof.media)).rejects.toThrow(/media type/);
});

it('invokes only the chosen picker synchronously and requires a fresh review after a graph change', async () => {
  const { env, writes } = await receiver();
  const { manifest } = await fixture();
  const adopt = vi.spyOn(env.graph, 'adoptPacket');
  render(<ReferencesSection env={env} currentProject={null} />);
  click('Import packet');
  const input = screen.getByLabelText('Reference packet files');
  const pick = vi.spyOn(input, 'click').mockImplementation(() => {});
  const folder = vi.spyOn(screen.getByLabelText('Reference packet folder'), 'click');
  click('Choose files');
  expect(pick).toHaveBeenCalledTimes(1);
  expect(folder).not.toHaveBeenCalled();
  fireEvent.change(input, { target: { files: [] } });
  expect(screen.queryByRole('button', { name: 'Add to graph' })).toBeNull();
  fireEvent.change(input, { target: { files: [manifest] } });
  fireEvent.click(await permission());
  await act(async () => { await env.graph.reload(); });
  expect(button('Add to graph').getAttribute('aria-disabled')).toBe('true');
  click('Add to graph');
  expect(adopt).not.toHaveBeenCalled();
  expect(writes()).toEqual([]);
});

it('cancels delayed reads, drops permission at workspace changes and keeps the sample isolated', async () => {
  const one = await receiver();
  const two = await receiver();
  const { manifest } = await fixture();
  const view = render(<ReferencesSection env={one.env} currentProject={null} />);
  const bytes = await manifest.arrayBuffer();
  let resolve!: (value: ArrayBuffer) => void;
  vi.spyOn(manifest, 'arrayBuffer').mockReturnValueOnce(new Promise<ArrayBuffer>(done => { resolve = done; }));
  select([manifest]);
  expect(screen.getByText(/Checking the packet/)).toBeTruthy();
  click('Cancel');
  await act(async () => { resolve(bytes); });
  select([manifest]);
  fireEvent.click(await permission());
  view.rerender(<ReferencesSection env={two.env} currentProject={null} />);
  expect(screen.queryByRole('dialog')).toBeNull();
  select([manifest]);
  expect((await permission() as HTMLInputElement).checked).toBe(false);
  fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' });
  view.rerender(<div data-hqd-sample=""><ReferencesSection env={one.env} currentProject={null} /></div>);
  expect(button('Import packet').getAttribute('aria-disabled')).toBe('true');
  click('Import packet');
  expect(screen.queryByRole('dialog')).toBeNull();
  expect([...one.writes(), ...two.writes()]).toEqual([]);
});

it('blocks a picker and discards permission when the graph becomes read-only during review', async () => {
  const { env, storage, writes } = await receiver();
  const { manifest } = await fixture();
  render(<ReferencesSection env={env} currentProject={null} />);
  select([manifest]);
  fireEvent.click(await permission());
  storage.seedDocument('workspace', GRAPH_DOCUMENT_KEY, { schema: 'hq.design.reference-graph/v2' });
  await act(async () => { await env.graph.reload(); });
  expect(screen.queryByRole('checkbox', { name: /I have permission/ })).toBeNull();
  expect(screen.queryByRole('button', { name: 'Add to graph' })).toBeNull();
  click('Cancel');
  expect(button('Import packet').getAttribute('aria-disabled')).toBe('true');
  click('Import packet');
  expect(screen.queryByRole('dialog')).toBeNull();
  expect(writes()).toEqual([]);
});

it('holds an unconfirmed save across remount and a failed refresh, then reads back without retry', async () => {
  const { env, storage } = await receiver();
  const { manifest } = await fixture();
  storage.failNextWrite = 'after-apply';
  const adopt = vi.spyOn(env.graph, 'adoptPacket');
  const first = render(<ReferencesSection env={env} currentProject={null} />);
  select([manifest]);
  fireEvent.click(await permission());
  click('Add to graph');
  await screen.findByText(/save is unconfirmed/);
  first.unmount();
  render(<ReferencesSection env={env} currentProject={null} />);
  click('Import packet');
  expect(screen.queryByLabelText('Reference packet files')).toBeNull();
  vi.spyOn(storage, 'readDocument').mockRejectedValueOnce(new Error('Synthetic read failure'));
  click('Refresh graph');
  await screen.findByText(/Could not confirm a writable graph/);
  click('Refresh graph');
  await screen.findByText(/Graph refreshed/);
  expect(Object.keys(env.graph.state.captures)).toHaveLength(3);
  expect(adopt).toHaveBeenCalledTimes(1);
  expect(storage.operations.filter(op => op.op === 'writeDocument')).toEqual([
    { op: 'writeDocument', namespace: 'workspace', key: GRAPH_DOCUMENT_KEY },
  ]);
});

it('keeps revision conflicts separate from uncertain saves and never resubmits a reviewed selection', async () => {
  const { env, storage } = await receiver();
  const { manifest } = await fixture();
  vi.spyOn(storage, 'writeDocument').mockResolvedValue({ ok: false, reason: 'conflict' });
  const adopt = vi.spyOn(env.graph, 'adoptPacket');
  render(<ReferencesSection env={env} currentProject={null} />);
  select([manifest]);
  fireEvent.click(await permission());
  click('Add to graph');
  await screen.findByText(/reference graph changed/);
  expect(storage.writeDocument).toHaveBeenCalledTimes(2); // Only the graph's internal CAS retry.
  click('Refresh graph');
  await screen.findByText(/Graph refreshed/);
  expect(adopt).toHaveBeenCalledTimes(1);
  expect(Object.keys(env.graph.state.captures)).toHaveLength(0);
});
