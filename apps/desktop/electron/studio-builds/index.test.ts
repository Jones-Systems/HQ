import { createHash } from 'node:crypto';
import { link, mkdir, mkdtemp, realpath, rename, rm, symlink, truncate, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { crc32, deflateSync } from 'node:zlib';
import { expect, it } from 'vitest';
import { StudioBuildLibrary, STUDIO_BUILD_LIMITS as limits, type StudioBuildList } from './index.js';

const tmpBase = realpath(tmpdir());
async function withFixtures(run: (fixture: () => Promise<string>) => Promise<void>) {
  const dirs: string[] = [];
  const fixture = async () => {
    const dir = await mkdtemp(join(await tmpBase, 'hq-studio-'));
    dirs.push(dir);
    return dir;
  };
  try { await run(fixture); }
  finally { await Promise.all(dirs.map(dir => rm(dir, { recursive: true }))); }
}
const root = (path: string, id = 'source-1') => ({ id, path, label: 'Mockups' });
const first = (list: StudioBuildList) => list.projects[0]!.builds[0]!.screens[0]!;
const hash = (bytes: Uint8Array) => 'sha256:' + createHash('sha256').update(bytes).digest('hex');

function chunk(type: string, data: Uint8Array) {
  const bytes = Buffer.alloc(data.length + 12);
  bytes.writeUInt32BE(data.length);
  bytes.write(type, 4);
  bytes.set(data, 8);
  bytes.writeUInt32BE(crc32(bytes.subarray(4, -4)), bytes.length - 4);
  return bytes;
}

const pngCache = new Map<string, Uint8Array>();
// Two RGB pixels. Oversize cases change the header only, before any decoding could be needed.
function png(seed = 1, w = 2, h = 1) {
  const key = `${seed}:${w}:${h}`;
  let cached = pngCache.get(key);
  if (!cached) {
    const header = Buffer.alloc(13);
    header.writeUInt32BE(w);
    header.writeUInt32BE(h, 4);
    header.set([8, 2], 8);
    cached = new Uint8Array(Buffer.concat([
      Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', header),
      chunk('IDAT', deflateSync(Uint8Array.of(0, seed, 2, 3, 4, 5, 6))), chunk('IEND', new Uint8Array()),
    ]));
    pngCache.set(key, cached);
  }
  return new Uint8Array(cached);
}

async function put(dir: string, name: string, bytes: string | Uint8Array = png()) {
  const path = join(dir, name);
  await mkdir(dirname(path), { recursive: true });
  await writeFile(path, bytes);
  return path;
}

it.concurrent('lists only direct PNGs in natural order, separates roots and returns verified, caller-owned bytes', () => withFixtures(async fixture => {
  const dir = await fixture(), second = await fixture();
  await put(dir, 'View10.png', png(10));
  await put(dir, 'View2.PNG', png(2));
  await put(dir, '.hidden.png');
  await put(dir, 'nested/unrelated.png');
  await put(dir, 'notes.txt', 'unrelated');
  await put(second, 'View2.PNG', png(2));
  const selection = root(dir);
  const library = new StudioBuildLibrary([selection, root(second, 'source-2')]);
  selection.path = second;
  await expect(library.read('unknown', hash(png()))).rejects.toThrow('Studio screen unavailable');
  const list = await library.list();
  expect(list.complete).toBe(true);
  expect(list.roots.map(r => r.state)).toEqual(['ready', 'ready']);
  expect(list.projects).toHaveLength(2);
  expect(list.projects[0]!.builds[0]!.screens.map(s => s.title)).toEqual(['View2', 'View10']);
  const screen = first(list);
  expect(screen).toMatchObject({ title: 'View2', route: '/', viewport: { w: 2, h: 1, dpr: 1 },
    w: 2, h: 1, mediaType: 'image/png', bytes: png(2).length, digest: hash(png(2)) });
  expect(list.projects[1]!.builds[0]!.screens[0]!.id).not.toBe(screen.id);
  const serialized = JSON.stringify(list);
  expect(JSON.parse(serialized)).toEqual(list);
  for (const forbidden of [dir, second, 'View2.PNG', 'nested', 'hidden', 'notes.txt']) expect(serialized).not.toContain(forbidden);
  expect(JSON.stringify(library)).toBe('{}');
  const copy = await library.read(screen.id, screen.digest);
  expect(copy).toEqual(png(2));
  copy.fill(0);
  await expect(library.read(screen.id, screen.digest)).resolves.toEqual(png(2));
  await expect(library.read(dir, screen.digest)).rejects.toThrow(/^Studio screen unavailable\. Refresh the library\.$/);
  Object.assign(screen, { digest: hash(png(10)) });
  await expect(library.read(screen.id, screen.digest)).rejects.toThrow('Studio screen unavailable');
  const renamed = new StudioBuildLibrary([{ ...root(dir), label: 'Renamed' }]);
  expect(first(await renamed.list()).id).toBe(screen.id);
}));

it.concurrent('groups projects, builds and logical views independently of titles, order and content', () => withFixtures(async fixture => {
  const dir = await fixture();
  await put(dir, 'Project10/.hq/screens/Start.png');
  await put(dir, 'Project2/.hq/screens/Start.png');
  await put(dir, 'Project2/.hq/builds/r10/Start.png', png(10));
  const build = 'Project2/.hq/builds/r2';
  await put(dir, build + '/Start.png', png(2));
  for (const name of ['a10', 'a2', 'End']) await put(dir, build + '/' + name + '.png');
  await put(dir, build + '/manifest.json', JSON.stringify({ schema: 'hq.studio-build/v1', title: 'Preview', sourceRevision: '9b9c032', screens: [
    { file: 'End.png', order: 2 }, { file: 'Start.png', title: 'Welcome', route: '/sign-in', viewport: { w: 1, h: 1, dpr: 2 }, order: 1 },
  ] }));
  await put(dir, 'Project2/ignored.png');
  await put(dir, 'nested/Project3/.hq/screens/Other.png');
  const result = await new StudioBuildLibrary([root(dir)]).list();
  expect(result.complete).toBe(true);
  expect(result.projects.map(p => p.title)).toEqual(['Project2', 'Project10']);
  const builds = result.projects[0]!.builds;
  expect(builds.map(b => [b.kind, b.title])).toEqual([['screens', 'Screens'], ['build', 'Preview'], ['build', 'r10']]);
  expect(builds[1]!.sourceRevision).toBe('9b9c032');
  expect(builds[1]!.screens.map(s => s.title)).toEqual(['Welcome', 'End', 'a2', 'a10']);
  expect(builds[1]!.screens[0]).toMatchObject({ route: '/sign-in', viewport: { w: 1, h: 1, dpr: 2 }, w: 2, h: 1 });
  expect(new Set(builds.map(b => b.screens[0]!.viewId)).size).toBe(1);
  expect(new Set(builds.map(b => b.screens[0]!.id)).size).toBe(3);
  expect(first(result).viewId).not.toBe(result.projects[1]!.builds[0]!.screens[0]!.viewId);
  const directProject = await new StudioBuildLibrary([root(join(dir, 'Project2'))]).list();
  expect(directProject.projects[0]!.builds.map(b => b.kind)).toEqual(['folder', 'screens', 'build', 'build']);
}));

it.concurrent('keeps a child subscription across restarts but never transfers it to a same-name replacement', () => withFixtures(async fixture => {
  const dir = await fixture(), shop = join(dir, 'Shop');
  await put(shop, '.hq/builds/ci-1/Home.png');
  const library = new StudioBuildLibrary([root(dir)]);
  const before = await library.list();
  const original = before.projects[0]!, saved = first(before);
  expect(original.id).toMatch(/^studio-project-[a-f0-9]{64}$/u);
  await put(shop, 'notes.txt', 'unrelated');
  const reopen = () => new StudioBuildLibrary([root(dir)]);
  expect(await reopen().list([original.id])).toEqual(before);

  const retired = join(dir, '.retired');
  await rename(shop, retired);
  await mkdir(shop);
  await rename(join(retired, '.hq'), join(shop, '.hq'));
  await expect(library.read(saved.id, saved.digest)).rejects.toThrow('Studio screen unavailable');
  await rename(join(shop, '.hq'), join(retired, '.hq'));
  await put(shop, '.hq/builds/ci-2/Home.png', png(2));
  const replacement = await library.list([original.id]);
  expect(replacement.complete).toBe(true);
  expect(replacement.projects.map(project => project.title)).toEqual(['Shop']);
  expect(replacement.projects[0]!.id).not.toBe(original.id);
  expect(first(replacement).viewId).not.toBe(saved.viewId);
  expect(library.order(first(replacement).id, { id: saved.id, order: 'ci-1' })?.comparison).toBeNull();
  expect(await reopen().list([original.id])).toEqual(replacement);

  // Even the same build name, filename and bytes must not revive an old read handle.
  await put(shop, '.hq/builds/ci-1/Home.png');
  const refreshed = await library.list([original.id]);
  expect(refreshed.projects[0]!.id).toBe(replacement.projects[0]!.id);
  expect(first(refreshed).digest).toBe(saved.digest);
  expect(first(refreshed).id).not.toBe(saved.id);
  expect(library.order(saved.id)).toBeNull();
  await expect(library.read(saved.id, saved.digest)).rejects.toThrow('Studio screen unavailable');
  await expect(library.read(first(refreshed).id, saved.digest)).resolves.toEqual(png());
}));

it.concurrent('keeps direct project IDs and confines preferences to the selected build series or release', () => withFixtures(async fixture => {
  const dir = await fixture(), builds = join(dir, '.hq/builds'), release = join(builds, 'ci-1');
  await put(dir, '.hq/screens/Outside.png');
  await put(builds, 'ci-2/Other.png');
  await put(release, 'Home.png');
  await put(release, 'Nested/.hq/screens/Hidden.png');
  const directId = 'studio-project-' + createHash('sha256').update(JSON.stringify(['source-1', ''])).digest('hex');
  for (const [path, expected] of [
    [dir, ['Outside', 'Home', 'Other']], [builds, ['Home', 'Other']], [release, ['Home']],
  ] as const) {
    const result = await new StudioBuildLibrary([root(path)]).list([dir, '../', directId]);
    expect(result.complete).toBe(true);
    expect(result.projects.map(project => project.id)).toEqual([directId]);
    const titles = result.projects[0]!.builds.flatMap(build => build.screens.map(screen => screen.title));
    expect(titles).toEqual(expected);
  }
}));

it.concurrent('admits release nine within 256 candidates and returns whole releases in append order', () => withFixtures(async fixture => {
  const dir = await fixture();
  const library = new StudioBuildLibrary([root(dir)]);
  const screens = Array.from({ length: 31 }, (_, i) => ({ file: `View${i}.png` }));
  async function publish(run: number) {
    const build = join(dir, '.hq/builds/ci-' + run);
    const bytes = png(run);
    await mkdir(build, { recursive: true });
    await Promise.all([
      ...screens.map(({ file }) => writeFile(join(build, file), bytes)),
      writeFile(join(build, 'manifest.json'), JSON.stringify({
        schema: 'hq.studio-build/v1', title: 'Preview', sourceRevision: 'rev-' + run, screens,
      })),
    ]);
  }
  await Promise.all(Array.from({ length: 8 }, (_, idx) => publish(idx + 1)));
  const full = await library.list();
  expect(full.complete).toBe(true);
  expect(full.projects[0]!.builds).toHaveLength(8);
  const old = first(full);
  await publish(9);
  await put(dir, 'Loose.png');
  await put(dir, '.hq/screens/Other.png');
  const result = await library.list();
  expect(result.complete).toBe(false);
  expect(result.roots[0]).toMatchObject({ state: 'partial', issues: ['limit'] });
  const builds = result.projects[0]!.builds;
  expect(builds.map(build => build.sourceRevision)).toEqual([2, 3, 4, 5, 6, 7, 8, 9].map(n => 'rev-' + n));
  for (const build of builds) expect(build.screens).toHaveLength(31);
  const newest = builds.at(-1)!.screens[0]!;
  expect(newest.viewId).toBe(old.viewId);
  expect(library.order(old.id)).toBeNull();
  expect(library.order(newest.id, { id: old.id, order: 'ci-1' })).toEqual({ id: newest.id, order: 'ci-9', comparison: 1 });
  expect(library.order(newest.id, { id: old.id, order: 'ci-0' })?.comparison).toBeNull();
  expect(library.order(builds[0]!.screens[1]!.id, { id: old.id, order: 'ci-1' })?.comparison).toBeNull();
  await expect(library.read(newest.id, newest.digest)).resolves.toEqual(png(9));
  await expect(library.read(old.id, old.digest)).rejects.toThrow('Studio screen unavailable');
}));

it.concurrent('reserves turns for sibling project heads and skips history that cannot fit with its manifest', () => withFixtures(async fixture => {
  const dir = await fixture();
  const history = join(dir, 'App2/.hq/builds');
  await put(history, 'ci-2/Home.png');
  await put(history, 'ci-0/Home.png');
  await put(dir, 'App10/.hq/builds/ci-1/Home.png');
  await put(history, 'ci-1/manifest.json', '{}');
  const bytes = png();
  await Promise.all(Array.from({ length: limits.files - 2 }, (_, i) => writeFile(join(history, 'ci-1', i + '.png'), bytes)));
  const result = await new StudioBuildLibrary([root(dir)]).list();
  expect(result.roots[0]).toMatchObject({ state: 'partial', issues: ['limit'] });
  expect(result.projects.map(project => [project.title, project.builds.map(build => build.title)])).toEqual([
    ['App2', ['ci-0', 'ci-2']], ['App10', ['ci-1']],
  ]);
}));

it.concurrent('serves subscribed B before a full-budget A, rotating competing subscriptions without partial releases', () => withFixtures(async fixture => {
  const dir = await fixture(), a = join(dir, 'A/.hq/builds/ci-1'), b = join(dir, 'B/.hq/builds');
  await put(a, '0.png');
  await put(b, 'ci-2/Home.png', png(2));
  const library = new StudioBuildLibrary([root(dir)]);
  const initial = await library.list();
  const idA = initial.projects[0]!.id, idB = initial.projects[1]!.id;
  const oldA = first(initial), oldB = initial.projects[1]!.builds[0]!.screens[0]!;
  expect(await library.list([idB])).toEqual(initial);
  const bytes = png();
  await Promise.all([
    ...Array.from({ length: limits.files - 2 }, (_, idx) => writeFile(join(a, (idx + 1) + '.png'), bytes)),
    put(a, 'manifest.json', '{}'),
  ]);

  const preferred = await library.list([idB, idB]);
  expect(preferred.roots[0]).toMatchObject({ state: 'partial', issues: ['limit'] });
  expect(preferred.projects).toEqual([initial.projects[1]]);
  expect(library.order(oldA.id)).toBeNull();
  await expect(library.read(oldA.id, oldA.digest)).rejects.toThrow('Studio screen unavailable');
  await expect(library.read(oldB.id, oldB.digest)).resolves.toEqual(png(2));

  const full = await library.list([idA, idB]);
  expect(full.projects.map(project => project.id)).toEqual([idA]);
  expect(full.projects[0]!.builds[0]!.screens).toHaveLength(limits.files - 1);
  await expect(library.read(oldB.id, oldB.digest)).rejects.toThrow('Studio screen unavailable');
  await put(b, 'ci-10/Home.png', png(10));
  const rotated = await library.list([idA, idB]);
  expect(rotated.projects.map(project => project.id)).toEqual([idB]);
  const history = rotated.projects[0]!.builds;
  expect(history.map(build => build.title)).toEqual(['ci-2', 'ci-10']);
  expect(library.order(history[1]!.screens[0]!.id, { id: oldB.id, order: 'ci-2' })?.comparison).toBe(1);
  expect(library.order(oldA.id)).toBeNull();

  const other = root(await fixture(), 'other');
  await put(other.path, 'Loose.png');
  const loose = (await new StudioBuildLibrary([other]).list()).projects[0]!;
  const multiple = new StudioBuildLibrary([root(dir), other]);
  const result = await multiple.list([loose.id]);
  expect(result.roots.map(item => item.state)).toEqual(['partial', 'ready']);
  expect(result.projects).toEqual([rotated.projects[0], loose]);
}));

it.concurrent('reads only the selected .hq/builds series in natural ID order, even with tied IDs and identical titles', () => withFixtures(async fixture => {
  const dir = await fixture(), builds = join(dir, '.hq/builds');
  await put(dir, 'Sibling.png');
  await put(dir, '.hq/screens/Other.png');
  await put(builds, '.pending-copy/Unfinished.png');
  const library = new StudioBuildLibrary([root(builds)]);
  async function publish(name: string) {
    await put(builds, name + '/Home.png');
    await put(builds, name + '/manifest.json', JSON.stringify({ title: 'Preview', sourceRevision: 'rev-' + name }));
  }
  await publish('ci-10');
  const head = first(await library.list());
  await publish('ci-2');
  await publish('ci-02');
  await put(builds, 'ci-2/.hq/screens/Nested.png');
  const result = await library.list();
  expect(result.complete).toBe(true);
  expect(result.projects).toHaveLength(1);
  const project = result.projects[0]!;
  expect(project.title).toBe('Mockups');
  expect(project.builds.map(b => [b.kind, b.sourceRevision, b.screens.map(s => s.title)])).toEqual([
    ['build', 'rev-ci-02', ['Home']], ['build', 'rev-ci-2', ['Home']], ['build', 'rev-ci-10', ['Home']],
  ]);
  expect(project.builds.at(-1)!.screens[0]).toEqual(head);
  const second = project.builds[1]!.screens[0]!;
  expect(library.order(second.id, { id: first(result).id, order: 'ci-02' })?.comparison).toBe(1);
  expect(library.order(second.id, { id: head.id, order: 'ci-10' })?.comparison).toBe(-1);
  expect(JSON.stringify(result)).not.toContain(dir);
  const screen = first(result);
  await expect(library.read(screen.id, screen.digest)).resolves.toEqual(png());
  await symlink(join(dir, '.hq/screens'), join(builds, 'ci-11'), 'dir');
  const partial = await library.list();
  expect(partial.roots[0]).toMatchObject({ state: 'partial', issues: ['unsafe-entry'] });
  expect(partial.projects).toEqual(result.projects);
  await rename(builds, builds + '-old');
  await mkdir(builds);
  await expect(library.read(screen.id, screen.digest)).rejects.toThrow('Studio screen unavailable');
  expect((await library.list()).roots[0]).toMatchObject({ state: 'unavailable', issues: ['changed'] });
}));

it.concurrent('withholds failed releases and all their handles while retaining a valid older sibling', () => withFixtures(async fixture => {
  const dir = await fixture(), builds = join(dir, '.hq/builds');
  await put(builds, 'ci-10/A.png');
  const last = await put(builds, 'ci-10/B.png');
  const library = new StudioBuildLibrary([root(dir)]);
  const known = first(await library.list());
  await writeFile(last, 'broken');
  await put(builds, 'ci-9/A.png');
  await put(builds, 'ci-9/manifest.json', '{"screens":[{"file":"missing.png"}]}');
  await put(builds, 'ci-8/A.png');
  await put(builds, 'ci-8/manifest.json', '{');
  await put(builds, 'ci-7/A.png');
  await symlink(last, join(builds, 'ci-7/B.png'));
  await put(builds, 'ci-6/A.png');
  await truncate(await put(builds, 'ci-6/B.png'), limits.pngBytes + 1);
  await put(builds, 'ci-2/Home.png');
  const result = await library.list();
  expect(result.complete).toBe(false);
  expect(result.roots[0]).toMatchObject({ state: 'partial',
    issues: expect.arrayContaining(['invalid-png', 'missing-file', 'invalid-metadata', 'unsafe-entry', 'limit']) });
  expect(result.projects[0]!.builds.map(b => b.title)).toEqual(['ci-2']);
  await expect(library.read(known.id, known.digest)).rejects.toThrow('Studio screen unavailable');
  await expect(library.read(first(result).id, first(result).digest)).resolves.toEqual(png());
  const single = new StudioBuildLibrary([root(join(builds, 'ci-10'))]);
  expect(await single.list()).toMatchObject({ complete: false, roots: [{ state: 'partial', issues: ['invalid-png'] }], projects: [] });
  await writeFile(last, png(10));
  const recovered = await single.list();
  expect(recovered.complete).toBe(true);
  expect(recovered.projects[0]!.builds[0]!.screens.map(screen => screen.title)).toEqual(['A', 'B']);
}));

it.concurrent('rejects modified bytes, same-content replacements and stale handles, then refreshes in call order', () => withFixtures(async fixture => {
  const dir = await fixture(), path = await put(dir, 'screen.png');
  const library = new StudioBuildLibrary([root(dir)]);
  const initial = first(await library.list());
  await writeFile(path, png(8));
  await expect(library.read(initial.id, initial.digest)).rejects.toThrow('Studio screen unavailable');
  const updated = first(await library.list());
  expect(updated.id).toBe(initial.id);
  expect(updated.digest).toBe(hash(png(8)));
  await expect(library.read(updated.id, initial.digest)).rejects.toThrow('Studio screen unavailable');
  const replacement = await put(dir, 'pending', png(8));
  await rename(replacement, path);
  await expect(library.read(updated.id, updated.digest)).rejects.toThrow('Studio screen unavailable');
  const refresh = library.list();
  await expect(library.read(updated.id, updated.digest)).resolves.toEqual(png(8));
  expect(first(await refresh)).toEqual(updated);
  await rename(path, join(dir, 'old'));
  expect((await library.list()).roots[0]!.state).toBe('empty');
  await rename(join(dir, 'old'), path);
  await expect(library.read(updated.id, updated.digest)).rejects.toThrow('Studio screen unavailable');
}));

it.concurrent('reports absent, invalid and replaced roots safely without losing a readable sibling', () => withFixtures(async fixture => {
  const dir = await fixture(), path = join(dir, 'selected');
  await put(path, 'screen.png');
  await symlink(path, join(dir, 'alias'), 'dir');
  const library = new StudioBuildLibrary([
    root(path), root(join(dir, 'missing'), 'missing'), root('relative', 'relative'), root(dir + '/selected/../selected', 'traversal'),
    root(join(dir, 'alias'), 'link'), { ...root(await fixture(), 'empty'), label: path },
  ]);
  const result = await library.list();
  expect(result.complete).toBe(false);
  expect(result.roots.map(r => r.state)).toEqual(['ready', 'missing', 'unavailable', 'unavailable', 'unavailable', 'empty']);
  expect(JSON.stringify(result)).not.toContain(dir);
  const screen = first(result);
  await rename(path, join(dir, 'original'));
  await put(path, 'screen.png');
  await expect(library.read(screen.id, screen.digest)).rejects.toThrow('Studio screen unavailable');
  const changed = await library.list();
  expect(changed.projects).toEqual([]);
  expect(changed.roots[0]).toMatchObject({ state: 'unavailable', issues: ['changed'] });
  expect(() => new StudioBuildLibrary([root(dir), root(path)])).toThrow('Invalid Studio root');
  expect(() => new StudioBuildLibrary([root(path, path)])).toThrow('Invalid Studio root');
  await expect(new StudioBuildLibrary([]).list()).resolves.toEqual({ complete: true, roots: [], projects: [] });
}));

it.concurrent('refuses symlinks at project, metadata, directory and leaf boundaries, hard links and parent swaps', () => withFixtures(async fixture => {
  const dir = await fixture(), outside = await fixture();
  const target = await put(outside, '.hq/screens/secret.png');
  const folder = join(dir, 'Good/.hq/screens');
  await put(folder, 'visible.png');
  await symlink(outside, join(dir, 'Linked'), 'dir');
  await mkdir(join(dir, 'Unsafe'));
  await symlink(join(outside, '.hq'), join(dir, 'Unsafe/.hq'), 'dir');
  await symlink(target, join(folder, 'linked.png'));
  await link(target, join(folder, 'hard.png'));
  await symlink(await put(outside, 'manifest.json', '{"title":"Secret"}'), join(folder, 'manifest.json'));
  const library = new StudioBuildLibrary([root(dir)]);
  const result = await library.list();
  expect(result.roots[0]).toMatchObject({ state: 'partial', issues: ['unsafe-entry'] });
  expect(result.projects).toHaveLength(1);
  expect(result.projects[0]!.builds[0]!.screens.map(s => s.title)).toEqual(['visible']);
  expect(JSON.stringify(result)).not.toMatch(/Secret|secret|hard|linked/);
  const screen = first(result);
  await rename(folder, folder + '-moved');
  await symlink(folder + '-moved', folder, 'dir');
  await expect(library.read(screen.id, screen.digest)).rejects.toThrow('Studio screen unavailable');
  expect((await library.list()).projects).toEqual([]);
}));

it.concurrent('uses manifests only as annotations and falls back to safe names for invalid declarations', () => withFixtures(async fixture => {
  const dir = await fixture();
  await put(dir, 'one.png');
  await put(dir, 'two.png');
  const library = new StudioBuildLibrary([root(dir)]);
  const original = first(await library.list());
  await put(dir, 'manifest.json', JSON.stringify({ title: 'Revision', screens: [{ file: 'two.png', title: 'First' }] }));
  const ordered = await library.list();
  expect(first(ordered).title).toBe('First');
  expect(ordered.projects[0]!.builds[0]!.screens[1]).toEqual(original);
  for (const invalid of [
    '{', { schema: 'unknown' }, { title: dir }, { screens: [{ file: '../private.png' }] },
    { screens: [{ file: 'one.png', route: '/Users/private/Documents' }] },
    { screens: [{ file: 'one.png', route: 'https://example.invalid/' }] },
    { screens: [{ file: 'one.png', title: 'file:///private' }] },
    { screens: [{ file: 'one.png', viewport: { w: 1, h: 2, dpr: 0 } }] },
    { screens: [{ file: 'one.png' }, { file: 'one.png' }] },
  ]) {
    await put(dir, 'manifest.json', typeof invalid === 'string' ? invalid : JSON.stringify(invalid));
    const result = await library.list();
    expect(result.roots[0]).toMatchObject({ state: 'partial', issues: ['invalid-metadata'] });
    expect(first(result)).toEqual(original);
    expect(JSON.stringify(result)).not.toMatch(/private|example\.invalid/);
  }
  await put(dir, 'manifest.json', JSON.stringify({ screens: [{ file: 'gone.png' }] }));
  expect((await library.list()).roots[0]!.issues).toEqual(['missing-file']);
  await rename(join(dir, 'one.png'), join(dir, 'one.old'));
  await rename(join(dir, 'two.png'), join(dir, 'two.old'));
  const missing = await library.list();
  expect(missing.projects).toEqual([]);
  expect(missing.roots[0]).toMatchObject({ state: 'partial', issues: ['missing-file'] });
}));

it.concurrent('reads only local gallery image states and binds any declared digest to the PNG bytes', () => withFixtures(async fixture => {
  const dir = await fixture();
  const base = join(dir, 'Collection');
  await put(base, 'images/phone/home.png', png(3));
  await put(base, 'screenshots/bad.png', png(4));
  await put(base, 'other/private.png');
  const outside = await fixture();
  await put(outside, 'private.png');
  await symlink(outside, join(base, 'images/alias'), 'dir');
  const states = [
    { id: 'initial', source: 'image', src: 'images/phone/home.png', digest: hash(png(3)) },
    { id: 'wrong', src: 'screenshots/bad.png', digest: hash(png(3)) },
    { id: 'missing', src: 'images/missing.png' },
    { id: 'link', src: 'images/alias/private.png' },
    { id: 'web', source: 'web-prototype', url: 'https://example.invalid/', src: 'images/phone/home.png' },
    ...['other/private.png', '../private.png', 'images/../other/private.png', 'images/%2e%2e/private.png',
      'images/..\\other/private.png', 'https://example.invalid/private.png', join(outside, 'private.png')]
      .map((src, i) => ({ id: 'unsafe' + i, src })),
  ];
  const presentation = { type: 'app', screens: [{ id: 'start', title: 'Welcome', route: '/welcome', states }] };
  await put(base, 'data/collection.json', JSON.stringify({ variations: [
    { id: 'release', title: 'Release', presentation },
    { id: 'website', presentation: { type: 'website', url: 'https://example.invalid/' } },
  ] }));
  const library = new StudioBuildLibrary([root(dir)]);
  const list = await library.list();
  expect(list.roots[0]).toMatchObject({ state: 'partial',
    issues: expect.arrayContaining(['invalid-metadata', 'unsafe-entry', 'missing-file', 'changed']) });
  expect(list.projects).toHaveLength(1);
  expect(list.projects[0]!.builds).toHaveLength(1);
  expect(list.projects[0]!.builds[0]).toMatchObject({ kind: 'gallery', title: 'Release',
    screens: [{ title: 'Welcome', route: '/welcome', digest: hash(png(3)) }] });
  expect(JSON.stringify(list)).not.toMatch(/\.png|example\.invalid|private|sourceProjectId|launchUrl|inventoryIntegrity/);
  await expect(library.read(first(list).id, first(list).digest)).resolves.toEqual(png(3));
}));

it.concurrent('charges missing gallery references against the same file budget as successful reads', () => withFixtures(async fixture => {
  const dir = await fixture();
  const states = Array.from({ length: limits.files - 1 }, (_, i) => ({ id: 'state' + i, src: 'images/missing.png' }));
  states.push({ id: 'last', src: 'screenshots/last.png' });
  await put(dir, 'screenshots/last.png');
  await put(dir, 'data/collection.json', JSON.stringify({ variations: [{ id: 'app',
    presentation: { type: 'screens', screens: [{ id: 'home', states }] } }] }));
  const list = await new StudioBuildLibrary([root(dir)]).list();
  expect(list.projects).toEqual([]);
  expect(list.roots[0]).toMatchObject({ state: 'partial', issues: ['missing-file', 'limit'] });
}));

it.concurrent('rejects corrupt or truncated PNGs, pixel bombs and oversized files without hiding valid screens', () => withFixtures(async fixture => {
  const dir = await fixture();
  await put(dir, 'ok.png');
  await put(dir, 'text.png', 'not a PNG');
  const corrupt = png();
  corrupt[42] ^= 1;
  await put(dir, 'crc.png', corrupt);
  await put(dir, 'truncated.png', png().slice(0, -1));
  await put(dir, 'empty.png', png(1, 0, 1));
  await put(dir, 'wide.png', png(1, limits.edge + 1, 1));
  await put(dir, 'huge.png', png(1, 8192, 4097));
  await truncate(await put(dir, 'large.png'), limits.pngBytes + 1);
  await put(dir, 'manifest.json', '{"title":"Oversized"}'.padEnd(limits.metadataBytes + 1));
  const result = await new StudioBuildLibrary([root(dir)]).list();
  expect(result.complete).toBe(false);
  expect(result.roots[0]).toMatchObject({ state: 'partial', issues: expect.arrayContaining(['invalid-png', 'limit']) });
  expect(result.projects[0]!.builds[0]!.title).toBe('Screens');
  expect(result.projects[0]!.builds[0]!.screens.map(s => s.title)).toEqual(['ok']);
}));

it.concurrent('bounds file reads across roots and resets the budget on refresh', () => withFixtures(async fixture => {
  const dir = await fixture(), other = await fixture();
  const bytes = png();
  await Promise.all([
    ...Array.from({ length: limits.files }, (_, i) => writeFile(join(dir, 'screen' + (i + 1) + '.png'), bytes)),
    put(other, 'later.png'),
  ]);
  const library = new StudioBuildLibrary([root(dir), root(other, 'other')]);
  const result = await library.list();
  expect(result.projects).toHaveLength(1);
  expect(result.projects[0]!.builds[0]!.screens).toHaveLength(limits.files);
  expect(result.roots[1]).toMatchObject({ state: 'partial', issues: ['limit'] });
  await rename(join(dir, 'screen1.png'), join(dir, '.hidden'));
  const refreshed = await library.list();
  expect(refreshed.complete).toBe(true);
  expect(refreshed.projects[1]!.builds[0]!.screens[0]!.title).toBe('later');
}));
