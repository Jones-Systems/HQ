import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import fs from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { basename, dirname, join } from 'node:path';
import { test } from 'node:test';
import { crc32, deflateSync } from 'node:zlib';
import { produceBuild, run } from '../../tools/studio-builds/produce.mjs';
import { files, StudioBuildLibrary } from '../../tools/studio-builds/studio.mjs';

const limits = files.STUDIO_BUILD_LIMITS;

function pixel(red = 255) {
  function chunk(type, data) {
    const bytes = Buffer.alloc(data.length + 12);
    bytes.writeUInt32BE(data.length);
    bytes.write(type, 4);
    bytes.set(data, 8);
    bytes.writeUInt32BE(crc32(bytes.subarray(4, -4)), bytes.length - 4);
    return bytes;
  }
  return Buffer.concat([
    Buffer.from('89504e470d0a1a0a', 'hex'),
    chunk('IHDR', Buffer.from([0, 0, 0, 1, 0, 0, 0, 1, 8, 6, 0, 0, 0])),
    chunk('IDAT', deflateSync(Buffer.from([0, red, 0, 0, 255]))),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}
const defaultPixel = pixel();

async function fixture(t) {
  const root = await fs.mkdtemp(join(await fs.realpath(tmpdir()), 'hq-producer-'));
  t.after(() => fs.rm(root, { recursive: true }));
  const project = join(root, 'Demo App'), input = join(root, 'captures');
  await fs.mkdir(project);
  await fs.mkdir(input);
  const options = { project, input, buildId: 'build-2', sourceRevision: 'abc123' };
  const library = new StudioBuildLibrary([{ id: 'demo', path: project, label: 'Demo' }]);
  return { root, project, input, options, library, builds: join(project, '.hq', 'builds') };
}

test('the real reader recovers revision, metadata, exact bytes and stable views across ordered builds', async t => {
  const { root, project, input, builds, library } = await fixture(t);
  const metadata = {
    title: 'Preview', sourceRevision: 'abc123', extra: root,
    screens: [
      { file: 'Start.png', order: 4, title: 'Welcome', route: '/start', viewport: { w: 390, h: 844, dpr: 3 }, path: root },
      { file: 'Cart.png', order: 2 },
    ],
  };
  for (const name of ['Step10.png', 'Start.png', 'Step2.PNG', 'Cart.png']) await fs.writeFile(join(input, name), pixel());
  await fs.mkdir(join(input, 'nested'));
  await fs.writeFile(join(input, 'nested', 'skipped.png'), 'ignored');
  await fs.writeFile(join(input, '.hidden.png'), 'ignored');
  await fs.writeFile(join(input, 'manifest.json'), JSON.stringify(metadata));
  const args = ['--project', project, '--input', input, '--build-id'];
  assert.deepEqual(await run([...args, 'build-2']), { buildId: 'build-2', sourceRevision: 'abc123', screens: 4 });
  const manifest = await fs.readFile(join(builds, 'build-2', 'manifest.json'), 'utf8');
  assert.equal(manifest.includes(root), false);
  assert.deepEqual(JSON.parse(manifest), {
    schema: 'hq.studio-build/v1', title: 'Preview', sourceRevision: 'abc123',
    screens: [
      { file: 'Cart.png', order: 0 },
      { file: 'Start.png', title: 'Welcome', route: '/start', viewport: { w: 390, h: 844, dpr: 3 }, order: 1 },
      { file: 'Step2.PNG', order: 2 }, { file: 'Step10.png', order: 3 },
    ],
  });
  delete metadata.sourceRevision;
  await fs.writeFile(join(input, 'manifest.json'), JSON.stringify(metadata));
  await fs.writeFile(join(input, 'Start.png'), pixel(42));
  await run([...args, 'build-10', '--revision', 'def456']);
  const list = await library.list();
  assert.equal(list.complete, true);
  assert.equal(list.projects.length, 1);
  assert.equal(JSON.stringify(list).includes(root), false);
  const [before, after] = list.projects[0].builds;
  assert.deepEqual(list.projects[0].builds.map(build => [build.kind, build.title, build.sourceRevision]),
    [['build', 'Preview', 'abc123'], ['build', 'Preview', 'def456']]);
  assert.deepEqual(before.screens.map(screen => screen.title), ['Cart', 'Welcome', 'Step2', 'Step10']);
  assert.deepEqual(before.screens.map(screen => screen.viewId), after.screens.map(screen => screen.viewId));
  assert.notEqual(before.screens[1].id, after.screens[1].id);
  for (const [screen, bytes] of [[before.screens[1], pixel()], [after.screens[1], pixel(42)]]) {
    assert.equal(screen.route, '/start');
    assert.deepEqual(screen.viewport, { w: 390, h: 844, dpr: 3 });
    assert.equal(screen.digest, 'sha256:' + createHash('sha256').update(bytes).digest('hex'));
    assert.deepEqual(await library.read(screen.id, screen.digest), new Uint8Array(bytes));
  }
});

test('a refresh during the copy cannot see a partial build, and a later failure preserves the first build', async t => {
  const { input, options, library, builds } = await fixture(t);
  await fs.writeFile(join(input, 'a.png'), pixel());
  const open = fs.open;
  let observed = false;
  t.mock.method(fs, 'open', async (path, flags, mode) => {
    if (flags === 'wx' && basename(path) === 'manifest.json') {
      assert.deepEqual(await fs.readdir(dirname(path)), ['a.png']);
      const list = await library.list();
      assert.equal(list.complete, true);
      assert.deepEqual(list.projects, []);
      observed = true;
    }
    return open(path, flags, mode);
  });
  await produceBuild(options);
  assert.equal(observed, true);
  const original = await library.list();
  assert.equal(original.projects[0].builds[0].title, options.buildId);
  assert.deepEqual(original.projects[0].builds[0].screens[0].viewport, { w: 1, h: 1, dpr: 1 });
  const broken = pixel();
  broken[42] ^= 1;
  await fs.writeFile(join(input, 'b.png'), broken);
  await assert.rejects(produceBuild({ ...options, buildId: 'build-3' }), /b\.png.*invalid-png/);
  assert.deepEqual(await fs.readdir(builds), [options.buildId]);
  assert.deepEqual(await library.list(), original);
});

test('competing and repeated publications never replace a file, an empty folder or a finished build', async t => {
  const { input, options, builds } = await fixture(t);
  await fs.writeFile(join(input, 'a.png'), pixel());
  const results = await Promise.allSettled([produceBuild(options), produceBuild(options)]);
  assert.equal(results.filter(result => result.status === 'fulfilled').length, 1);
  assert.match(results.find(result => result.status === 'rejected').reason.message, /exists/);
  await fs.writeFile(join(input, 'a.png'), pixel(42));
  await assert.rejects(produceBuild(options), /already exists/);
  assert.deepEqual(await fs.readFile(join(builds, options.buildId, 'a.png')), pixel());
  await fs.mkdir(join(builds, 'empty'));
  await fs.writeFile(join(builds, 'taken'), 'keep');
  for (const buildId of ['empty', 'taken']) await assert.rejects(produceBuild({ ...options, buildId }), /already exists/);
  assert.deepEqual(await fs.readdir(join(builds, 'empty')), []);
  assert.equal(await fs.readFile(join(builds, 'taken'), 'utf8'), 'keep');
  assert.deepEqual((await fs.readdir(builds)).sort(), ['build-2', 'empty', 'taken']);
});

test('a replaced staged file stops publication and is left alone on failure', async t => {
  const { input, options, library } = await fixture(t);
  const original = join(input, 'a.png');
  await fs.writeFile(original, pixel());
  const open = fs.open;
  let replacement;
  t.mock.method(fs, 'open', async (path, flags, mode) => {
    if (flags === 'wx' && basename(path) === 'manifest.json') {
      replacement = join(dirname(path), 'a.png');
      await fs.unlink(replacement);
      await fs.symlink(original, replacement);
    }
    return open(path, flags, mode);
  });
  await assert.rejects(produceBuild(options), /changed.*Hidden staging files may remain/);
  assert.equal(await fs.readlink(replacement), original);
  assert.deepEqual(await fs.readFile(original), pixel());
  const list = await library.list();
  assert.equal(list.complete, true);
  assert.deepEqual(list.projects, []);
});

test('rejects unsafe arguments, ambiguous revisions and malformed metadata before writing', async t => {
  const { input, project, options } = await fixture(t);
  await assert.rejects(produceBuild(options), /No visible PNGs/);
  await fs.writeFile(join(input, 'a.png'), pixel());
  await assert.rejects(produceBuild({ ...options, sourceRevision: undefined }), /Supply --revision/);
  await assert.rejects(produceBuild({ ...options, sourceRevision: 'refs/heads/example' }), /invalid-metadata/);
  for (const buildId of ['../escape', '.hidden', 'a/b', 'x%2f', '']) {
    await assert.rejects(produceBuild({ ...options, buildId }), /safe --build-id/);
  }
  for (const args of [['--project', project, '--project', input], ['--command', 'anything']]) {
    await assert.rejects(run(args), /produce\.mjs/);
  }
  for (const value of [
    '{', Buffer.from([0xff]), '[]', { schema: 'other' }, { sourceRevision: 'another' },
    { screens: [{ file: '../a.png' }] }, { screens: [{ file: 'missing.png' }] },
    { screens: [{ file: 'a.png' }, { file: 'a.png' }] },
    { screens: [{ file: 'a.png', route: '/Users/example/Documents' }] },
    { screens: [{ file: 'a.png', viewport: { w: 1, h: 1, dpr: 17 } }] },
  ]) {
    await fs.writeFile(join(input, 'manifest.json'), typeof value === 'string' || Buffer.isBuffer(value) ? value : JSON.stringify(value));
    await assert.rejects(produceBuild(options), /manifest\.json/);
  }
  assert.deepEqual(await fs.readdir(project), []);
});

test('refuses linked roots, PNGs, metadata and destination ancestors without changing their targets', async t => {
  const { root, input, project, builds, options } = await fixture(t);
  const outside = join(root, 'outside');
  await fs.mkdir(outside);
  const target = join(outside, 'original.png');
  await fs.writeFile(target, pixel());
  const alias = join(root, 'alias');
  await fs.symlink(outside, alias, 'dir');
  await assert.rejects(produceBuild({ ...options, input: alias }), /unsafe-entry/);
  await assert.rejects(produceBuild({ ...options, project: alias }), /unsafe-entry/);
  await fs.writeFile(join(input, 'a.png'), pixel());
  for (const [name, link] of [['b.png', fs.symlink], ['b.png', fs.link], ['manifest.json', fs.symlink]]) {
    await link(target, join(input, name));
    await assert.rejects(produceBuild(options), /unsafe-entry/);
    await fs.unlink(join(input, name));
  }
  for (const path of [join(project, '.hq'), builds, join(builds, options.buildId)]) {
    await fs.symlink(outside, path, 'dir');
    await assert.rejects(produceBuild(options), /unsafe-entry|already exists/);
    assert.equal(await fs.readlink(path), outside);
    await fs.unlink(path);
    await fs.mkdir(path);
  }
  assert.deepEqual(await fs.readdir(outside), ['original.png']);
  assert.deepEqual(await fs.readFile(target), pixel());
});

test('bounds input sizes and reserves a reader file slot for the generated manifest', async t => {
  const { input, project, options } = await fixture(t);
  const image = join(input, 'a.png');
  await fs.writeFile(image, pixel());
  const manifest = join(input, 'manifest.json');
  await fs.writeFile(manifest, '{}'.padEnd(limits.metadataBytes + 1));
  await assert.rejects(produceBuild(options), /limit/);
  await fs.unlink(manifest);
  await fs.truncate(image, limits.pngBytes + 1);
  await assert.rejects(produceBuild(options), /limit/);
  await fs.writeFile(image, defaultPixel);
  await Promise.all(Array.from({ length: limits.files - 1 }, (_, i) => fs.writeFile(join(input, `${i + 1}.png`), defaultPixel)));
  await assert.rejects(produceBuild(options), /Too many PNGs/);
  assert.deepEqual(await fs.readdir(project), []);
});
