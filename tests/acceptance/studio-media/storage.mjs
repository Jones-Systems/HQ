import assert from 'node:assert/strict';
import { readdir } from 'node:fs/promises';
import { join } from 'node:path';
import { readWork } from '../studio-board/checks.mjs';
import { sha256, viewport } from '../studio-board/fixture.mjs';
import { readBlob } from '../studio-live/readback.mjs';

export const projectName = 'Field Guide';
export const rights = { basis: 'permission', holder: 'Example Trail Studio' };
const registry = 'design/projects/design.projects/provisional-registry';
const contentRoot = 'design/projects/design.projects/content/';

async function readImports() {
  const read = async (route, params) => {
    const result = await window.hqServices.design.call(route, params);
    if (!result.ok) throw Error(route + ' failed: ' + result.kind);
    return result.value;
  };
  const docs = {};
  for (const key of await read('doc.list', { prefix: 'design/imports/' })) {
    if (!key.startsWith('design/imports/')) throw Error('Unexpected import key');
    docs[key] = await read('doc.get', { key });
  }
  const journal = await read('event.read', { stream: 'design/imports' });
  if (journal.status.state !== 'ok') throw Error('Unreadable import journal');
  return { docs, events: journal.events };
}

export async function snapshot(ui, profile, projectId) {
  const work = await readWork(ui);
  assert.deepEqual([work.requests, work.outbox, work.receipts], [[], [], []]);
  const projects = work.projects.find(doc => doc.key === registry)?.value.projects;
  assert.deepEqual(projects?.map(({ id, name }) => ({ id, name })), [{ id: projectId, name: projectName }]);
  const contents = work.projects.filter(doc => doc.key.startsWith(contentRoot));
  assert.ok(contents.every(doc => doc.key === contentRoot + projectId));
  const imports = await ui.probe(readImports);
  // The preload has no blob listing. Count physical workspace blobs too, including
  // unreferenced conversions that would be invisible to the document readers.
  const paths = await readdir(join(profile, 'design-store', 'generations'), { recursive: true });
  const blobs = paths.filter(path => /\/ns\/workspace\/blobs\/[a-f0-9]{2}\/[a-f0-9]{64}$/.test(path))
    .map(path => 'sha256:' + path.slice(-64)).sort();
  return { contents, ...imports, blobs };
}

export async function verifySaved(ui, saved, projectId, inputs) {
  const { contents, docs, events, blobs } = saved;
  const included = inputs.filter(file => file.name !== 'Draft.png');
  assert.deepEqual(included.map(file => file.name), ['Dawn.jpg', 'Day.png', 'Dusk.webp']);
  assert.equal(contents.length, 1);
  const content = contents[0].value;
  assert.equal(content.projectId, projectId);
  assert.equal(content.views.length, 3);
  assert.equal(content.versions.length, 3);
  assert.equal(events.length, 1);
  const { importId, type, counts } = events[0].payload;
  assert.equal(type, 'import.applied');
  assert.equal(counts.created, 3);
  const manifest = docs['design/imports/manifests/' + importId].value;
  assert.equal(manifest.projectId, projectId);
  assert.deepEqual(manifest.records.map(r => r.itemKey).sort(), included.map(file => file.name).sort());
  assert.equal(Object.keys(docs).length, 7, 'One manifest, three records and three immutable versions');
  const versions = [];
  for (const file of included) {
    const { name, type, rgba } = file;
    const { recordId, viewId, versionId, action } = manifest.records.find(r => r.itemKey === name);
    assert.equal(action, 'created');
    const record = docs['design/imports/records/' + recordId].value;
    const version = docs['design/imports/versions/' + versionId].value;
    assert.equal(record.itemKey, name);
    assert.equal(record.tombstone, null);
    for (const entry of [record, version]) {
      assert.deepEqual([entry.projectId, entry.viewId, entry.versionId], [projectId, viewId, versionId]);
      assert.deepEqual(entry.rights, rights);
      assert.equal(entry.provenance.originalName, name);
      const format = type === 'image/jpeg' ? 'JPEG' : 'WebP';
      assert.equal(entry.provenance.note, type === 'image/png' ? undefined :
        'Converted from ' + format + ' to PNG. Original SHA-256 ' + file.digest.slice(7));
    }
    const { digest } = version.content;
    const png = Buffer.from(await ui.probe(readBlob, digest));
    assert.equal(sha256(png), digest);
    assert.equal(png.subarray(0, 8).toString('hex'), '89504e470d0a1a0a');
    if (type === 'image/png') assert.equal(digest, file.digest, 'Original PNG must be byte-for-byte intact');
    const { w, h } = viewport;
    const thumbnail = { digest, mediaType: 'image/png', bytes: png.length, w, h };
    assert.deepEqual(version.content, { kind: 'image', ...thumbnail });
    assert.equal(content.views.find(v => v.id === viewId)?.title, name.split('.')[0]);
    const linked = content.versions.find(v => v.id === versionId);
    assert.deepEqual([linked.viewId, linked.origin, linked.ordinal], [viewId, 'imported', 1]);
    assert.deepEqual(linked.capture, { route: 'imported/' + name, viewport, captureDigest: digest });
    assert.deepEqual(linked.thumbnail, thumbnail);
    versions.push({ name, id: versionId, viewId, digest, rgba });
  }
  assert.deepEqual(blobs, versions.map(v => v.digest).sort(), 'Only confirmed PNGs may reach storage');
  return versions;
}
