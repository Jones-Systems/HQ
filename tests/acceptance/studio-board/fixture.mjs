import assert from 'node:assert/strict';
import { createHash, randomUUID } from 'node:crypto';
import { mkdir, realpath, stat, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { produceBuild } from '../../../tools/studio-builds/produce.mjs';

export const sha256 = bytes => 'sha256:' + createHash('sha256').update(bytes).digest('hex');
export const viewport = { w: 390, h: 660, dpr: 1 };
export const projectName = 'Tideline';

// Run in Chromium on a detached canvas. No fonts, images or data to fetch.
async function illustrate({ title, later }) {
  const canvas = document.createElement('canvas');
  canvas.width = 390;
  canvas.height = 660;
  const ctx = canvas.getContext('2d', { alpha: false });
  const ink = '#103946', cream = '#fff9eb', mint = '#c2e7d8', orange = '#ff7856';
  function box(color, x, y, w, h, r = 0) {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, r);
    ctx.fill();
  }
  function shape(color, path) {
    ctx.fillStyle = color;
    ctx.fill(new Path2D(path));
  }
  function type(text, x, y, size, color = ink, face = '600', align = 'left') {
    ctx.font = face === 'serif' ? size + 'px Georgia, serif' : face + ' ' + size + 'px sans-serif';
    ctx.fillStyle = color;
    ctx.textAlign = align;
    ctx.fillText(text, x, y);
  }
  const harbor = title === 'Harbor';
  box(cream, 0, 0, 390, 660);
  box(harbor ? mint : ink, 0, 0, 390, harbor ? 350 : 222);
  const foreground = harbor ? ink : cream;
  type('≈', 24, 46, 35, harbor ? ink : mint);
  type('tideline', 52, 44, 22, foreground, 'serif');
  type('ISLAND   /   04', 366, 42, 11, foreground, '700', 'right');

  if (harbor) {
    // Headlands, lantern room and reflections in the channel.
    box('#ffb26c', 216, 88, 104, 104, 52);
    shape('#73aca2', 'M0 89 Q72 125 122 192 L196 225 H0Z M390 148 L246 220 H390Z');
    shape(ink, 'M0 176 L48 182 L104 207 L156 214 L203 251 H0Z');
    shape(cream, 'M77 131 H94 L100 207 H70Z');
    box(orange, 72, 157, 26, 16);
    box(ink, 72, 122, 26, 13);
    box('#ffd283', 79, 124, 12, 8);
    shape(ink, 'M68 122 L85 108 L102 122Z M138 98 Q148 96 154 103 Q162 96 170 101 L154 108Z');
    shape('#288788', 'M0 241 Q105 211 215 231 T390 223 V350 H0Z');
    shape(ink, 'M0 306 Q75 260 203 291 T390 264 V350 H0Z');
    for (const [x, y, w] of [[216, 246, 70], [251, 256, 66], [235, 267, 27], [268, 277, 32], [46, 258, 30]]) {
      box(mint, x, y, w, 3, 2);
    }
    type('SALTWATER TRAIL     •     DAY TRIP', 26, 393, 12);
    type('A day at', 24, 454, 52, ink, 'serif');
    type('Beacon Isle', 24, 506, 52, ink, 'serif');
    type('12 min crossing    /    Foot passengers', 26, 548, 15, ink, '400');
  } else {
    type('Crossings', 24, 119, 45, cream, 'serif');
    type('West Quay  →  Beacon Isle', 26, 157, 16, mint);
    shape(orange, 'M343 71 L343 146 H300Z');
    shape(cream, 'M349 95 L374 146 H349Z M296 152 H376 L362 166 H310Z');
    shape(cream, 'M0 190 Q95 223 195 201 T390 194 V223 H0Z');
    type('SATURDAY    /    16  MAY', 26, 253, 12);
    type('OUTBOUND', 364, 253, 11, '#37706f', '700', 'right');
    ['09:20', later ? '12:45' : '12:30', '17:15'].forEach((time, index) => {
      const y = 275 + index * 94;
      box(index === 1 ? mint : '#f1ecdd', 22, y, 346, 83, 16);
      type(time, 40, y + 52, 31, ink, 'serif');
      type(['Morning', 'Midday', 'Evening'][index], 157, y + 37, 16);
      type('Direct   ·   12 min', 157, y + 57, 13, '#37706f', '400');
      box(index === 1 ? ink : '#c5cbc0', 321, y + 30, 22, 22, 11);
      box(index === 1 ? orange : cream, 325, y + 34, 14, 14, 7);
    });
  }
  box(ink, 22, 579, 346, 59, 30);
  type(harbor ? 'See crossings' : 'Review sailing', 49, 615, 17, cream);
  type('→', 340, 617, 26, orange, '600', 'right');
  const pixels = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
  const rgba = await crypto.subtle.digest('SHA-256', pixels);
  return {
    rgba: 'sha256:' + Array.from(new Uint8Array(rgba), byte => byte.toString(16).padStart(2, '0')).join(''),
    png: canvas.toDataURL('image/png').split(',')[1],
  };
}

export async function identity(path) {
  assert.equal(await realpath(path), path);
  const info = await stat(path, { bigint: true });
  assert(info.isDirectory());
  return [info.dev, info.ino, info.birthtimeNs].join(':');
}

const writeNew = (path, bytes) => writeFile(path, bytes, { flag: 'wx', mode: 0o600 });

export async function createFixture(root, probe, evidence) {
  const selected = join(root, 'selected');
  const project = join(selected, projectName);
  const profile = join(root, 'profile');
  const profileId = await identity(profile);
  await mkdir(selected, { mode: 0o700 });
  await mkdir(project, { mode: 0o700 });
  const projectIdentity = await identity(project);
  const folder = { id: randomUUID(), label: 'Folder 1', path: selected, identity: await identity(selected) };
  const builds = [];

  async function publish(later) {
    const buildId = later ? 'sailing-2' : 'sailing-1';
    const sourceRevision = later ? 'tideline-r2' : 'tideline-r1';
    const title = later ? 'Revised timetable' : 'First sailing';
    const input = join(root, buildId);
    await mkdir(input, { mode: 0o700 });
    const screens = [];
    const manifest = { schema: 'hq.studio-build/v1', title, sourceRevision, screens: [] };
    for (const name of later ? ['Crossings'] : ['Harbor', 'Crossings']) {
      const metadata = { file: name + '.png', title: name, route: '/' + name.toLowerCase(), viewport };
      const { png, rgba } = await probe(illustrate, { title: name, later });
      const bytes = Buffer.from(png, 'base64');
      assert(bytes.length > 0 && bytes.length < 256 * 1024);
      await writeNew(join(input, metadata.file), bytes);
      const original = 'source-' + buildId + '-' + metadata.file;
      await evidence.write(original, bytes);
      manifest.screens.push(metadata);
      screens.push({ ...metadata, original, build: title, sourceRevision, digest: sha256(bytes), bytes: bytes.length, rgba });
    }
    await writeNew(join(input, 'manifest.json'), JSON.stringify(manifest));
    assert.equal(await identity(selected), folder.identity);
    assert.equal(await identity(project), projectIdentity);
    const result = await produceBuild({ project, input, buildId, sourceRevision });
    assert.deepEqual(result, { buildId, sourceRevision, screens: screens.length });
    builds.push({ buildId, screens });
  }

  await publish(false);
  return {
    folderId: folder.id, projectIdentity, builds,
    get screens() { return builds.flatMap(build => build.screens); },
    // The only seeded app input is a selected root. Do this while HQ is closed.
    async select() {
      assert.equal(await identity(selected), folder.identity);
      assert.equal(await identity(profile), profileId);
      assert.equal(await identity(project), projectIdentity);
      await writeNew(join(profile, 'design-screen-folders.json'), JSON.stringify({ version: 1, folders: [folder] }));
    },
    async revise() {
      await publish(true);
      assert.equal(new Set(this.screens.map(screen => screen.digest)).size, 3);
    },
  };
}
