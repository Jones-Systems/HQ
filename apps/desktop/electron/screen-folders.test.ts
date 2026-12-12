import { afterEach, expect, it, vi } from 'vitest';
import { mkdir, mkdtemp, rename, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { createHash } from 'node:crypto';
import type { ScreenLibrary, SourceResult } from '@hq/contracts/catalog';
import { syntheticPng } from '../../../modules/design/projects/fakes/index.ts';
import { createScreenFolderHost, type SelectedFolder } from './screen-folders';

const owned: string[] = [];
afterEach(async () => { for (const root of owned.splice(0)) await rm(root, { recursive: true, force: true }); });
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
  const choose = vi.fn<() => Promise<string | null>>().mockResolvedValue(first);
  const open = () => createScreenFolderHost(home, choose, index);
  return { home, open, host: open(), choose, first, second };
}
function library(result: SourceResult<unknown>): ScreenLibrary {
  if (!result.ok || !result.value) throw Error('Missing screen library');
  return result.value as ScreenLibrary;
}

it('projects late releases in reader order with stable opaque groups even when every title repeats', async () => {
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
});

it('remembers distinct native selections, discloses no folder path and duplicates no selection on reopen', async () => {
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

it('keeps the other source usable if a selected directory is replaced in place', async () => {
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

it('refuses renderer paths, handles cancellation and preserves malformed storage', async () => {
  const { host, choose, first, home } = await fixture();
  for (const route of ['studio.choose', 'studio.forget', 'studio.list', 'studio.image', 'studio.export']) {
    expect(await host.call(route, { path: first })).toEqual({ ok: false, kind: 'invalid' });
  }
  expect(choose).not.toHaveBeenCalled();
  choose.mockResolvedValueOnce(null);
  expect(await host.call('studio.choose', {})).toEqual({ ok: true, value: null });
  expect(library(await host.call('studio.list', {})).folders).toEqual([]);
  await writeFile(join(home, 'design-screen-folders.json'), '{"version":5}');
  expect(await host.call('studio.choose', {})).toEqual({ ok: false, kind: 'unavailable' });
  expect(await host.call('studio.list', {})).toEqual({ ok: false, kind: 'unavailable' });
});
