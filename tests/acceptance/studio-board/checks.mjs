import assert from 'node:assert/strict';
import { projectName, sha256, viewport } from './fixture.mjs';

export const frameName = 'Midday boats';
export const flowName = 'Plan an island day';
export const note = 'Show the pier beside each departure.';

const prefixes = {
  projects: 'design/projects/', board: 'design.canvas.arrangement.v1/',
  flows: 'design/flows/', marks: 'design/annotations/', requests: 'design/requests/',
  outbox: 'design/connector/outbox/', receipts: 'design/connector/evidence/',
};

// These probes use only public read operations. Keep bytes in the renderer and
// compare their hashes with the producer inputs, independently of UI labels.
export async function readWork(ui) {
  return ui.probe(async roots => {
    const docs = {};
    for (const [name, prefix] of Object.entries(roots)) {
      const list = await window.hqServices.design.call('doc.list', { prefix });
      if (!list.ok) throw new Error('Cannot list ' + name + ': ' + list.kind);
      docs[name] = [];
      for (const key of [...list.value].sort()) {
        if (!key.startsWith(prefix)) throw new Error('Unexpected document prefix');
        const result = await window.hqServices.design.call('doc.get', { key });
        if (!result.ok || result.value?.key !== key) throw new Error('Cannot read ' + name);
        docs[name].push(result.value);
      }
    }
    return docs;
  }, prefixes);
}

async function bytesOf({ id, digest }) {
  const result = id ? await window.hqServices.studio.call('studio.image', { id, digest })
    : await window.hqServices.design.call('blob.get', { digest });
  if (!result.ok || !(result.value instanceof Uint8Array)) throw new Error('Missing image bytes');
  const data = await crypto.subtle.digest('SHA-256', result.value);
  return {
    digest: 'sha256:' + Array.from(new Uint8Array(data), b => b.toString(16).padStart(2, '0')).join(''),
    bytes: result.value.byteLength,
  };
}

// Independently derive the deterministic project, view and version identities.
// These vectors are JSON arrays of strings and the viewport in sorted key order.
const idFor = (kind, parts) => kind + '-' + sha256(JSON.stringify(parts)).slice(7);
export async function readSource(ui, fixture, retired) {
  const result = await ui.probe(() => window.hqServices.studio.call('studio.list', {}));
  assert.equal(result.ok, true);
  const { folders, collections } = result.value;
  if (!fixture) {
    assert.deepEqual([folders, collections], [[], []]);
    return;
  }
  const { folderId } = fixture;
  const screens = retired ? fixture.builds[1].screens : fixture.screens;
  assert.deepEqual(folders, [{ id: folderId, label: 'Folder 1', state: 'ready' }]);
  assert.equal(collections.length, 1);
  const [collection] = collections;
  assert.equal(collection.folderId, folderId);
  assert.equal(collection.title, projectName);
  assert.equal(collection.screens.length, screens.length);
  assert.equal(new Set(collection.screens.map(s => s.id)).size, screens.length);
  // The selected parent can survive a replacement of its child project.
  // Use the directory we created, independently of what the app returned.
  const directory = fixture.projectIdentity.split(':');
  assert.equal(directory.length, 3);
  const collectionId = idFor('studio-project', [folderId, projectName, ...directory]);
  assert.equal(collection.id, collectionId);
  const projectId = idFor('project', [folderId, collectionId]);
  if (retired) {
    assert.equal(retired.projectId, projectId);
    assert.equal(retired.versions.length, 2);
    assert.equal(screens.length, 1);
    assert.equal(screens[0].file, fixture.builds[0].screens[1].file);
  }
  const versions = retired ? [...retired.versions] : [];
  const orders = retired ? [...retired.orders] : [];
  for (const [i, source] of collection.screens.entries()) {
    const { title, route, build, digest, bytes, sourceRevision, rgba } = screens[i];
    const { id, key } = source;
    assert(id && key);
    const release = fixture.builds.find(entry => entry.screens.includes(screens[i]));
    assert.ok(release, 'A screen must belong to a published build');
    const buildId = idFor('studio-build', [collectionId, 'build', release.buildId]);
    assert.equal(id, idFor('studio-screen', [buildId, screens[i].file]));
    assert.equal(key, idFor('studio-view', [collectionId, 'png', screens[i].file]));
    assert.deepEqual(source, { id, key, title, route, build, buildId, release: true, width: viewport.w, height: viewport.h,
      viewport, digest, bytes, revision: sourceRevision });
    assert.deepEqual(await ui.probe(bytesOf, { id, digest }), { digest, bytes });
    const viewId = idFor('screen', [projectId, folderId, collectionId, key]);
    const { dpr, h, w } = viewport;
    const versionId = idFor('build', [viewId, id, route, { dpr, h, w }, sourceRevision, digest]);
    orders.push({ versionId, id, order: release.buildId });
    versions.push({ id: versionId, viewId, title, route, build, digest, bytes, sourceRevision, rgba });
  }
  assert.notEqual(versions[0].viewId, versions[1].viewId);
  if (versions.length === 3) assert.equal(versions[2].viewId, versions[1].viewId);
  const scope = sha256(JSON.stringify([projectId, folderId, collectionId])).slice(7);
  return { folderId, collectionId, projectId, versions, scope, orders };
}

// Only the scoped release record and its paired content document can advance, once each.
export function checkRefresh(before, after, project) {
  const changed = [
    prefixes.projects + 'design.projects/content/' + project.projectId,
    prefixes.projects + 'screen-order/' + project.scope,
  ];
  const projects = before.projects.map(doc => {
    if (!changed.includes(doc.key)) return doc;
    const next = after.projects.find(candidate => candidate.key === doc.key);
    assert.ok(next, 'Missing a document for the updated project');
    assert.equal(next.revision, doc.revision + 1);
    return next;
  });
  assert.equal(projects.filter(doc => changed.includes(doc.key)).length, 2);
  assert.deepEqual(after, { ...before, projects }, 'Refresh rewrote unrelated work');
}

export async function checkProject(ui, work, project) {
  const { projectId, folderId, collectionId, versions } = project;
  const docs = Object.fromEntries(work.projects.map(doc => [doc.key.slice(prefixes.projects.length), doc.value]));
  assert.equal(work.projects.length, 4);
  const releaseCount = new Set(project.orders.map(item => item.order)).size;
  const orderKey = 'screen-order/' + project.scope;
  assert.deepEqual(docs[orderKey], {
    version: 1, scope: project.scope, base: releaseCount - 1, items: project.orders,
  });
  assert.equal(work.projects.find(doc => doc.key === prefixes.projects + orderKey).revision, releaseCount);
  const registry = docs['design.projects/provisional-registry'].projects;
  assert.equal(registry.length, 1);
  assert.equal(registry[0].id, projectId);
  assert.equal(registry[0].name, projectName);
  assert.deepEqual(docs['screen-subscriptions'], { version: 1, items: [{ folderId, collectionId, projectId }] });
  const content = docs['design.projects/content/' + projectId];
  assert.equal(content.projectId, projectId);
  assert.equal(content.schema, 'hq.design.project-content/v1');
  assert.deepEqual(content.views.map(({ id, title, kind }) => ({ id, title, kind })),
    versions.slice(0, 2).map(v => ({ id: v.viewId, title: v.title, kind: 'screen' })));
  assert.equal(content.versions.length, versions.length);
  for (const [index, v] of versions.entries()) {
    const saved = content.versions[index];
    const { digest, bytes } = v;
    assert.equal(saved.id, v.id);
    assert.equal(saved.viewId, v.viewId);
    assert.equal(saved.ordinal, index === 2 ? 2 : 1);
    assert.equal(saved.label, v.build);
    assert.equal(saved.origin, 'imported');
    assert.deepEqual(saved.capture, { route: v.route, viewport, captureDigest: digest, sourceRevision: v.sourceRevision });
    assert.deepEqual(saved.thumbnail, { digest, bytes, mediaType: 'image/png', w: viewport.w, h: viewport.h });
    assert.deepEqual(await ui.probe(bytesOf, { digest }), { digest, bytes });
  }
  return content;
}

export function checkBoard(work, project, count = 2) {
  const { projectId, versions } = project;
  const canvasId = projectId + '-canvas';
  assert.equal(work.board.length, 1);
  const [doc] = work.board;
  assert.equal(doc.key, prefixes.board + canvasId);
  assert.equal(doc.value.format, 'hq.design.storage.text/v1');
  const board = JSON.parse(doc.value.text);
  assert.equal(board.schema, 'hq.design.canvas-arrangement/v1');
  assert.equal(board.projectId, projectId);
  assert.equal(board.canvasId, canvasId);
  assert.deepEqual(board.artboards, []);
  assert.equal(board.items.length, count);
  assert.equal(new Set(board.items.map(item => item.id)).size, count);
  return versions.slice(0, count).map(version => {
    const item = board.items.find(node => node.ref.revision === version.id);
    assert(item?.id && item.hidden === false && item.locked === false);
    assert.deepEqual(item.ref, { providerId: 'hq.design.project-versions',
      entityId: projectId + '/' + version.viewId, revision: version.id });
    assert(item.frame.width > 0 && item.frame.height > 0 && Object.values(item.frame).every(Number.isFinite));
    return item;
  });
}

export function checkFlow(work, project, playerId) {
  assert.equal(work.flows.length, 1);
  const [doc] = work.flows;
  const flow = doc.value;
  assert.equal(doc.key, prefixes.flows + 'design/flows/' + encodeURIComponent(playerId));
  assert.equal(flow.id, playerId);
  assert.equal(flow.projectId, project.projectId);
  assert.equal(flow.schema, 'hq.design.flow/v1');
  assert.equal(flow.title, flowName);
  assert.equal(flow.start, 'step-1');
  assert.deepEqual(flow.screens, project.versions.slice(0, 2).map((v, i) => ({
    id: 'step-' + (i + 1), versionId: v.id, title: v.title, route: v.route,
    state: 'default', viewport, captureDigest: v.digest,
  })));
}

export function checkBox(work, version) {
  assert.equal(work.marks.length, 1);
  const [doc] = work.marks;
  assert.equal(doc.key, prefixes.marks + version.id);
  assert.equal(doc.value.versionId, version.id);
  assert.equal(doc.value.annotations.length, 1);
  const [mark] = doc.value.annotations;
  assert(mark.id && mark.letter === 'A' && mark.kind === 'box');
  const { target, ...source } = mark.anchor;
  assert.deepEqual(source, { versionId: version.id, captureDigest: version.digest, route: version.route,
    state: '', viewport, scroll: { x: 0, y: 0 } });
  assert.equal(target.kind, 'region');
  return mark;
}

export function checkComment(work, version, point) {
  const mark = checkBox(work, version);
  assert.equal(mark.note, note);
  const { x, y, width, height } = mark.anchor.target.rect;
  assert.equal(width, 0);
  assert.equal(height, 0);
  assert(Math.abs(x - point.px) <= point.tolerance && Math.abs(y - point.py) <= point.tolerance,
    'The saved comment must be at the clicked point in the original capture');
  return mark;
}

export function checkUnsentDraft(work, project, mark) {
  const version = project.versions[1];
  assert.deepEqual(work.outbox, []);
  assert.deepEqual(work.receipts, []);
  assert.equal(work.requests.length, 1, 'One draft, no packet, freeze or handoff');
  const [doc] = work.requests;
  const draft = doc.value;
  assert.equal(doc.key, prefixes.requests + draft.requestId + '/draft');
  assert.equal(draft.schema, 'hq.design.request-draft/v1');
  assert.equal(draft.privacy, 'local-unsent');
  assert.equal(draft.phase, 'draft');
  assert.deepEqual(draft.destination, { kind: 'unassigned' });
  assert.deepEqual(draft.attachments, []);
  assert(draft.intent.includes(`${version.title} · v1 · First sailing`));
  assert.equal(draft.annotations[0].anchor.versionId, version.id);
  assert.deepEqual(draft.annotations, [mark]);
  assert.deepEqual(draft.sources, [{ projectId: project.projectId, viewId: version.viewId,
    versionId: version.id, sourceRevision: version.sourceRevision }]);
  assert.equal(draft.evidence.length, 1);
  const [capture] = draft.evidence;
  assert(capture.evidenceId && capture.kind === 'capture');
  assert.equal(capture.digest, version.digest);
  assert.equal(capture.versionId, version.id);
  return draft;
}

export function checkDraft(work, project, mark) {
  const draft = checkUnsentDraft(work, project, mark);
  assert(draft.title.includes(note) && draft.intent.startsWith(note));
  assert(!draft.intent.includes(project.versions[1].id), 'The opaque version ID belongs in the source and capture evidence');
  assert.match(draft.intent, /A · Comment at \(\d+(?:\.\d)?, \d+(?:\.\d)?\) px$/u);
  return draft;
}

export async function pixels(ui, selector, version) {
  await ui.wait('decoded ' + selector, sel => {
    const images = document.querySelectorAll(sel);
    return images.length === 1 && images[0].complete && images[0].naturalWidth > 0;
  }, selector);
  const actual = await ui.probe(async sel => {
    const img = document.querySelector(sel);
    await img.decode();
    const canvas = document.createElement('canvas');
    const w = canvas.width = img.naturalWidth;
    const h = canvas.height = img.naturalHeight;
    const ctx = canvas.getContext('2d');
    ctx.drawImage(img, 0, 0);
    const data = await crypto.subtle.digest('SHA-256', ctx.getImageData(0, 0, w, h).data);
    return { w, h, rgba: 'sha256:' + Array.from(new Uint8Array(data), b => b.toString(16).padStart(2, '0')).join('') };
  }, selector);
  ui.recordImage({ selector, versionId: version.id ?? null, expectedRgba: version.rgba, ...actual });
  assert.deepEqual(actual, { w: viewport.w, h: viewport.h, rgba: version.rgba }, 'Decoded pixels for ' + selector);
}
