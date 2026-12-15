import { afterAll, expect, it } from 'vitest';
import { mkdir, mkdtemp, rename, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { createHash } from 'node:crypto';
import type { ScreenLibrary, ScreenLibraryTransport, SourceResult } from '@hq/contracts/catalog';
import { createBridgeWorkspaceDocuments } from '../../../modules/design/app/compose/bridge-documents.ts';
import { createProjectContentEvents } from '../../../modules/design/app/compose/content-events.ts';
import { createMemoryTransport } from '../../../modules/design/app/compose/sample/memory-transport.ts';
import { createScreenLibrary } from '../../../modules/design/app/compose/screen-library.ts';
import { syntheticPng } from '../../../modules/design/projects/fakes/index.ts';
import { createScreenFolderHost, type SelectedFolder } from './screen-folders';

const owned: string[] = [];
afterAll(async () => { await Promise.all(owned.splice(0).map(root => rm(root, { recursive: true, force: true }))); });
const bytes = new Uint8Array([1, 2, 3]);
const digest = 'sha256:' + createHash('sha256').update(bytes).digest('hex');
const index = async ({ id }: SelectedFolder) => ({
  state: 'ready' as const,
  collections: [{ id, folderId: id, title: 'Example', screens: [
    { id: id + '-order', key: 'order', title: 'Order', build: 'Weather', bytes: bytes.length, digest, width: 10, height: 10, route: '/order' },
  ] }],
  read: async () => bytes,
});

async function fixture() {
  const home = await mkdtemp(join(tmpdir(), 'hq-screen-folders-'));
  owned.push(home);
  const first = join(home, 'private-first'), second = join(home, 'private-second');
  await mkdir(first); await mkdir(second);
  const queue: (string | null)[] = [];
  let chooseCalls = 0;
  const choose = Object.assign(async (): Promise<string | null> => {
    chooseCalls++;
    return queue.length ? queue.shift()! : first;
  }, {
    mockResolvedValueOnce(value: string | null) { queue.push(value); },
    calls: () => chooseCalls,
  });
  const open = () => createScreenFolderHost(home, choose, index);
  return { home, open, host: open(), choose, first, second };
}
function library(result: SourceResult<unknown>): ScreenLibrary {
  if (!result.ok || !result.value) throw Error('Missing screen library');
  return result.value as ScreenLibrary;
}

it.concurrent('uses only opaque, bounded, unique priority hints for previously selected folders', async () => {
  const { home, choose } = await fixture();
  const scanCalls: [SelectedFolder, readonly string[]][] = [];
  const scan = async (folder: SelectedFolder, ids: readonly string[]) => { scanCalls.push([folder, ids]); return index(folder); };
  const host = createScreenFolderHost(home, choose, scan);
  const id = 'studio-project-' + 'd'.repeat(64);
  await host.call('studio.choose', {});
  scanCalls.length = 0;
  for (const preferred of ['/another', [home], [id, id], new Array(1), Array(1201).fill(id)]) {
    expect(await host.call('studio.list', { preferred })).toEqual({ ok: false, kind: 'invalid' });
  }
  expect(scanCalls).toHaveLength(0);
  const result = library(await host.call('studio.list', { preferred: [id] }));
  expect(scanCalls).toEqual([[expect.objectContaining({ id: result.folders[0]!.id }), [id]]]);
  expect(result.collections).toHaveLength(1);
});

it.concurrent('keeps the fifth folder’s subscription whole when its seventh release pushes the total over 1,200 screens', async () => {
  const { home, choose } = await fixture();
  const pixels = syntheticPng(1);
  const hash = 'sha256:' + createHash('sha256').update(pixels).digest('hex');
  let releases = 6;
  const host = createScreenFolderHost(home, choose, async folder => {
    const count = folder.label === 'Folder 5' ? releases : 8;
    const opaque = (kind: string, n: number) => 'studio-' + kind + '-' + createHash('sha256').update(folder.id + ':' + n).digest('hex');
    const screens = Array.from({ length: count * 31 }, (_, i) => {
      const run = Math.floor(i / 31) + 1;
      const key = 'view-' + (i % 31);
      return {
        id: opaque('screen', i), key, title: key, route: '/', build: 'ci-' + run, buildId: opaque('build', run),
        release: true as const, bytes: pixels.length, digest: hash, width: 32, height: 20,
      };
    });
    const orders = new Map(screens.map(screen => [screen.id, screen.build]));
    return {
      state: 'ready',
      collections: [{ id: opaque('project', 0), folderId: folder.id, title: folder.label, screens }],
      read: async () => pixels,
      order: ({ id }) => orders.has(id) ? { id, order: orders.get(id)!, comparison: null } : null,
    };
  });
  const records = createBridgeWorkspaceDocuments(createMemoryTransport().transport);
  const controller = createScreenLibrary(host as ScreenLibraryTransport, records, createProjectContentEvents());
  for (let i = 1; i <= 5; i++) {
    const path = join(home, 'source-' + i);
    await mkdir(path);
    choose.mockResolvedValueOnce(path);
    await controller.choose();
  }
  const initial = controller.snapshot().collections;
  expect(initial.map(row => row.screens.length)).toEqual([248, 248, 248, 248, 186]);
  expect(await controller.connect(initial[4]!)).toBeDefined();
  expect(controller.snapshot().added).toBe(186);

  releases = 7;
  await controller.refresh();
  const grown = controller.snapshot();
  expect(grown).toMatchObject({ added: 31, problem: null });
  expect(grown.folders.map(folder => folder.state)).toEqual(['ready', 'ready', 'ready', 'partial', 'ready']);
  const ids = initial.map(row => row.id);
  expect(grown.collections.map(row => row.id)).toEqual([ids[0], ids[1], ids[2], ids[4]]);
  expect(grown.collections.map(row => row.screens.length)).toEqual([248, 248, 248, 217]);
  const dropped = initial[3]!.screens[0]!;
  expect(await host.call('studio.image', { id: dropped.id, digest: hash })).toEqual({ ok: false, kind: 'stale' });
  expect(await host.call('studio.order', { screens: [{ id: dropped.id }] })).toEqual({ ok: false, kind: 'stale' });

  const rotated = library(await host.call('studio.list', { preferred: [...ids.slice(1), ids[0]!] }));
  expect(rotated.collections.map(row => row.id)).toEqual(ids.slice(1));
  expect(rotated.folders.map(folder => folder.state)).toEqual(['partial', 'ready', 'ready', 'ready', 'ready']);
  expect(await host.call('studio.image', { id: dropped.id, digest: hash })).toEqual({ ok: true, value: pixels });
});

it.concurrent('requires explicit reconnection when a different child replaces a subscribed project at the same name', async () => {
  const { home, first, choose } = await fixture();
  const child = join(first, 'Storefront');
  const publish = async (release: string, seed: number) => {
    const path = join(child, '.hq', 'builds', release);
    await mkdir(path, { recursive: true });
    await writeFile(join(path, 'Home.png'), syntheticPng(seed));
  };
  const storage = createMemoryTransport();
  const records = createBridgeWorkspaceDocuments(storage.transport);
  const events = createProjectContentEvents();
  const open = () => createScreenLibrary(createScreenFolderHost(home, choose) as ScreenLibraryTransport, records, events);
  await publish('ci-1', 1);
  const initial = open();
  await initial.choose();
  const row = initial.snapshot().collections[0]!;
  const project = await initial.connect(row);
  expect(project).toBeDefined();
  const writes = storage.writes();
  await rename(child, join(home, 'original'));
  await publish('ci-2', 2);
  const reopened = open();
  await reopened.refresh();
  const replacement = reopened.snapshot().collections[0]!;
  expect(replacement.title).toBe(row.title);
  expect(replacement.id).not.toBe(row.id);
  expect(reopened.snapshot().subscriptions[0]?.collectionId).toBe(row.id);
  expect(storage.writes()).toBe(writes);
  expect(events.revision(project!.id)).toBe(1);
  const second = await reopened.connect(replacement);
  expect(second).toBeDefined();
  expect(second!.id).not.toBe(project!.id);
  await reopened.disconnect(reopened.snapshot().subscriptions.find(item => item.collectionId === row.id)!);
  expect(reopened.snapshot().subscriptions.map(item => item.projectId)).toEqual([second!.id]);
  expect(events.revision(project!.id)).toBe(1);
});

it.concurrent('projects late releases in reader order with stable opaque groups even when every title repeats', async () => {
  const { home, first, choose } = await fixture();
  const host = createScreenFolderHost(home, choose);
  async function publish(run: number) {
    const path = join(first, '.hq', 'builds', 'ci-' + run);
    await mkdir(path, { recursive: true });
    await writeFile(join(path, 'manifest.json'), JSON.stringify({ title: 'Review', sourceRevision: 'r' + run }));
    await writeFile(join(path, 'Home.png'), syntheticPng(run));
    await writeFile(join(path, 'Order.png'), syntheticPng(run + 1));
  }
  await publish(10);
  const head = library(await host.call('studio.choose', {})).collections[0]!.screens;
  await publish(2);
  const screens = library(await host.call('studio.list', {})).collections[0]!.screens;
  expect(screens.map(screen => [screen.build, screen.revision])).toEqual([
    ['Review', 'r2'], ['Review', 'r2'], ['Review', 'r10'], ['Review', 'r10'],
  ]);
  expect(screens.slice(2)).toEqual(head);
  expect(screens[0]!.key).toBe(head[0]!.key);
  expect(screens[0]!.buildId).not.toBe(head[0]!.buildId);
  expect(screens.map(screen => screen.buildId)).toEqual([screens[0]!.buildId, screens[0]!.buildId, head[0]!.buildId, head[0]!.buildId]);
  for (const screen of screens) expect(screen.buildId).toMatch(/^studio-build-[0-9a-f]{64}$/u);
  expect(JSON.stringify(screens)).not.toMatch(/ci-|private-first|\.png/u);
  const id = screens[0]!.id;
  const saved = { id: head[0]!.id, order: 'ci-10' };
  expect(await host.call('studio.order', { screens: [{ id, saved }] })).toEqual({
    ok: true, value: [{ id, order: 'ci-2', comparison: -1 }],
  });
  for (const order of ['.hidden', 'ci-2/other', '../ci-2', first, 'x'.repeat(256)]) {
    expect(await host.call('studio.order', { screens: [{ id, saved: { ...saved, order } }] })).toEqual({ ok: false, kind: 'invalid' });
  }
  expect(await host.call('studio.order', { screens: Array(257).fill({ id }) })).toEqual({ ok: false, kind: 'invalid' });
  await host.call('studio.forget', { folderId: library(await host.call('studio.list', {})).folders[0]!.id });
  expect(await host.call('studio.order', { screens: [{ id }] })).toEqual({ ok: false, kind: 'stale' });
});

it.concurrent('advances a connected view after source retention and ignores a late release with the same title and revision', async () => {
  const { home, first, choose } = await fixture();
  const builds = join(first, '.hq', 'builds');
  async function publish(name: string, seed: number) {
    const dir = join(builds, name);
    await mkdir(dir, { recursive: true });
    await writeFile(join(dir, 'manifest.json'), JSON.stringify({ title: 'Review', sourceRevision: 'same' }));
    await writeFile(join(dir, 'Home.png'), syntheticPng(seed));
  }
  const memory = createMemoryTransport();
  const records = createBridgeWorkspaceDocuments(memory.transport);
  const events = createProjectContentEvents();
  const open = () => createScreenLibrary(createScreenFolderHost(home, choose) as ScreenLibraryTransport, records, events);
  await publish('ci-2', 2);
  const initial = open();
  await initial.choose();
  expect(memory.writes()).toBe(0);
  const row = initial.snapshot().collections[0]!;
  const project = await initial.connect(row);
  expect(project).toBeDefined();
  const writes = memory.writes();
  await rename(join(builds, 'ci-2'), join(home, 'retired'));
  await publish('ci-02', 1);
  const reopened = open();
  await reopened.refresh();
  expect(reopened.snapshot()).toMatchObject({ added: 0, problem: null });
  expect(reopened.snapshot().covers.get(row.id)?.digest).toBe(row.screens[0]!.digest);
  expect(memory.writes()).toBe(writes);
  await publish('ci-10', 10);
  await reopened.refresh();
  expect(reopened.snapshot()).toMatchObject({ added: 1, problem: null });
  const latest = reopened.snapshot().collections[0]!.screens.at(-1)!;
  expect(reopened.snapshot().covers.get(row.id)?.digest).toBe(latest.digest);
  expect(events.revision(project!.id)).toBe(2);
  const keys = await records.listDocuments('design/projects/screen-order/');
  expect(keys).toHaveLength(1);
  const order = await records.getDocument(keys[0]!);
  expect(JSON.stringify(order?.value)).not.toMatch(/private-first|\.png|Review|\/|same/u);
  const after = memory.writes();
  await open().refresh();
  expect(memory.writes()).toBe(after);
});

it.concurrent('remembers distinct native selections, discloses no folder path and duplicates no selection on reopen', async () => {
  const { open, host, choose, home, second } = await fixture();
  const one = library(await host.call('studio.choose', {}));
  expect(one.collections).toHaveLength(1);
  expect(await open().call('studio.choose', {})).toEqual({ ok: true, value: one });
  choose.mockResolvedValueOnce(second);
  const both = library(await host.call('studio.choose', {}));
  expect(both.folders).toHaveLength(2);
  expect(JSON.stringify(both)).not.toContain(home);
  expect(JSON.stringify(both)).not.toContain('private-');
  expect(library(await open().call('studio.list', {}))).toEqual(both);
  const first = both.collections[0]!.screens[0]!;
  const request = { id: first.id, digest };
  expect(await host.call('studio.image', request)).toEqual({ ok: true, value: bytes });
  expect(await host.call('studio.image', { ...request, digest: 'sha256:' + '0'.repeat(64) })).toEqual({ ok: false, kind: 'stale' });
  const kept = library(await host.call('studio.forget', { folderId: one.folders[0]!.id }));
  expect(kept.collections).toEqual([both.collections[1]]);
  expect(await host.call('studio.image', request)).toEqual({ ok: false, kind: 'stale' });
  expect(library(await open().call('studio.list', {}))).toEqual(kept);
});

it.concurrent('keeps the other source usable if a selected directory is replaced in place', async () => {
  const { host, choose, first, second } = await fixture();
  const source = library(await host.call('studio.choose', {})).collections[0]!;
  choose.mockResolvedValueOnce(second);
  await host.call('studio.choose', {});
  await rename(first, first + '-old');
  await mkdir(first);
  expect(await host.call('studio.image', { id: source.screens[0]!.id, digest })).toEqual({ ok: false, kind: 'stale' });
  const current = library(await host.call('studio.list', {}));
  expect(current.folders.map(folder => folder.state)).toEqual(['unavailable', 'ready']);
  expect(current.collections).toHaveLength(1);
  expect(current.collections[0]!.folderId).toBe(current.folders[1]!.id);
  expect(await host.call('studio.choose', {})).toEqual({ ok: false, kind: 'stale' });
});

it.concurrent('refuses renderer paths, handles cancellation and preserves malformed storage', async () => {
  const { host, choose, first, home } = await fixture();
  for (const route of ['studio.choose', 'studio.forget', 'studio.list', 'studio.image', 'studio.order', 'studio.export']) {
    expect(await host.call(route, { path: first })).toEqual({ ok: false, kind: 'invalid' });
  }
  expect(choose.calls()).toBe(0);
  choose.mockResolvedValueOnce(null);
  expect(await host.call('studio.choose', {})).toEqual({ ok: true, value: null });
  expect(library(await host.call('studio.list', {})).folders).toEqual([]);
  await writeFile(join(home, 'design-screen-folders.json'), '{"version":5}');
  expect(await host.call('studio.choose', {})).toEqual({ ok: false, kind: 'unavailable' });
  expect(await host.call('studio.list', {})).toEqual({ ok: false, kind: 'unavailable' });
});
