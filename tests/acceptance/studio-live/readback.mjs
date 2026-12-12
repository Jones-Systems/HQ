import assert from 'node:assert/strict';
import { digest, fragment, intent, note, projectName, region, route, viewport } from './fixture.mjs';

// These probes run in the HQ renderer. Only the UI may write to the profile.
export async function workspace() {
  const call = async (route, params) => {
    const result = await window.hqServices.design.call(route, params);
    if (!result.ok) throw Error(route + ' read failed: ' + result.kind);
    return result.value;
  };
  const list = prefix => call('doc.list', { prefix: 'design/' + prefix });
  const read = async key => key ? (await call('doc.get', { key }))?.value ?? null : null;
  const contents = await list('projects/design.projects/content/');
  const annotations = await list('annotations/');
  const requests = await list('requests/');
  const draftKey = requests.find(key => key.endsWith('/draft'));
  const review = draftKey ? await call('event.read', { stream: draftKey.replace(/\/draft$/, '/review') }) : null;
  return {
    registry: await read('design/projects/design.projects/provisional-registry'),
    websites: await read('design/projects/preview-links'),
    contents, content: await read(contents[0]),
    annotations, marks: await read(annotations[0]),
    requests, draft: await read(draftKey), review: review && { state: review.status.state, count: review.events.length },
    outbox: await list('connector/outbox/'), deliveries: await list('connector/evidence/'),
  };
}

export async function connections() {
  const { config, design, jonesCode } = window.hqServices;
  const jones = await jonesCode.call('jonesCode.status', {});
  if (!jones.ok) throw Error('Could not check Jones connection: ' + jones.kind);
  const capabilities = await design.call('design.capabilities', {});
  if (!capabilities.ok) throw Error('Could not check Design holds: ' + capabilities.kind);
  return {
    work: await config.status('work'), social: await config.status('social'),
    jones: jones.value.state, profiles: jones.value.profiles.length, destinations: jones.value.destinations.length,
    liveSend: capabilities.value.held.find(item => item.feature === 'jones-code-live-send')?.status,
    networkResources: performance.getEntriesByType('resource').filter(e => /^(https?|wss?):/i.test(e.name)).length,
  };
}

export function verifyDisconnected(status, records, ledger) {
  const absent = { configured: false, policy: 'ok', transport: null };
  assert.deepEqual(status, { work: absent, social: absent, jones: 'not-configured', profiles: 0, destinations: 0,
    liveSend: 'held', networkResources: 0 });
  assert.deepEqual(ledger, { work: [], social: [] });
  assert.deepEqual(records.outbox, []);
  assert.deepEqual(records.deliveries, []);
  assert.deepEqual(records.requests, records.draft ? [`design/requests/${records.draft.requestId}/draft`] : [],
    'No second request, packet, handoff, candidate or send may be recorded');
  assert.deepEqual(records.review, records.draft ? { state: 'ok', count: 0 } : null);
}

export function verifyLink(saved, projectId, site) {
  assert.equal(saved.registry.projects.length, 1);
  const [project] = saved.registry.projects;
  assert.equal(project.id, projectId);
  assert.equal(project.name, projectName);
  assert.equal(saved.websites.links.length, 1);
  const [link] = saved.websites.links;
  assert.deepEqual(link, { id: link.id, projectId, url: site.origin + '/', revision: site.revision });
  assert.match(link.id, /^[a-f0-9-]{36}$/);
  return digest(JSON.stringify({ hostId: 'hq-project-web', relativePath: link.id, rootId: 'saved-websites' })).slice(7);
}

export async function readBlob(digest) {
  const result = await window.hqServices.design.call('blob.get', { digest });
  if (!result.ok || !(result.value instanceof Uint8Array) || result.value.byteLength > 2 * 1024 * 1024) {
    throw Error('Expected a stored, thumbnail-sized PNG');
  }
  return Array.from(result.value);
}

export function verifyCapture(saved, projectId, site, png) {
  const sourceProjectId = verifyLink(saved, projectId, site);
  const { content } = saved;
  assert.deepEqual(saved.contents, ['design/projects/design.projects/content/' + encodeURIComponent(projectId)]);
  assert.equal(content.projectId, projectId);
  assert.equal(content.links.length, 1);
  assert.equal(content.links[0].sourceProjectId, sourceProjectId);
  assert.equal(content.links[0].observedRevision, site.revision);
  assert.equal(content.views.length, 1);
  assert.equal(content.versions.length, 1);
  const [version] = content.versions;
  assert.equal(version.viewId, 'interactive-' + sourceProjectId);
  assert.equal(content.views[0].id, version.viewId);
  assert.equal(version.ordinal, 1);
  const { capture } = version;
  assert.equal(capture.route, route + fragment);
  assert.equal(capture.sourceRevision, site.revision);
  assert.deepEqual(capture.viewport, viewport);
  assert.deepEqual(capture.scroll, { x: 0, y: 0 });
  assert.ok(Number.isFinite(Date.parse(capture.capturedAt)));
  assert.equal(png.subarray(0, 8).toString('hex'), '89504e470d0a1a0a');
  assert.equal(png.readUInt32BE(16), viewport.w);
  assert.equal(png.readUInt32BE(20), viewport.h);
  assert.equal(digest(png), capture.captureDigest);
  assert.deepEqual(version.thumbnail, { digest: capture.captureDigest, bytes: png.length, mediaType: 'image/png', w: viewport.w, h: viewport.h });

  // This fresh local project owns the linked website. Its capture ID also pins
  // the workspace, keeping an identical frame in another project independent.
  assert.notEqual(projectId, sourceProjectId);
  const binding = { captureDigest: capture.captureDigest, projectId, route, scroll: { x: 0, y: 0 }, sourceProjectId,
    sourceRevision: site.revision, state: fragment, viewport: { dpr: viewport.dpr, h: viewport.h, w: viewport.w } };
  assert.equal(version.id, 'capture-' + digest(JSON.stringify(binding)).slice(7));
  return version;
}

export function verifyComment(saved, version) {
  assert.deepEqual(saved.annotations, ['design/annotations/' + version.id]);
  assert.equal(saved.marks.versionId, version.id);
  assert.equal(saved.marks.annotations.length, 1);
  const [mark] = saved.marks.annotations;
  assert.ok(mark.id);
  assert.equal(mark.note, note);
  assert.equal(mark.kind, 'box');
  assert.equal(mark.letter, 'A');
  assert.deepEqual(mark.anchor, {
    versionId: version.id, route, state: fragment, viewport, scroll: { x: 0, y: 0 },
    captureDigest: version.capture.captureDigest, target: { kind: 'region', rect: region },
  });
  return mark;
}

export function verifyRequest(saved, requestId, projectId, version, mark) {
  const { draft } = saved;
  assert.ok(draft?.draftId, 'Expected one saved draft');
  assert.equal(draft.requestId, requestId);
  assert.equal(draft.title, 'Changes to ' + projectName);
  assert.equal(draft.intent, intent);
  assert.equal(draft.phase, 'draft');
  assert.equal(draft.privacy, 'local-unsent');
  assert.equal(draft.origin, 'initial');
  assert.deepEqual(draft.destination, { kind: 'unassigned' });
  assert.deepEqual(draft.attachments, []);
  assert.deepEqual(draft.sources, [{ projectId, viewId: version.viewId, versionId: version.id, sourceRevision: version.capture.sourceRevision }]);
  assert.deepEqual(draft.annotations, [mark]);
  assert.equal(draft.evidence.length, 1);
  const [ref] = draft.evidence;
  assert.ok(ref.evidenceId);
  assert.deepEqual(ref, { evidenceId: ref.evidenceId, kind: 'capture', label: route + fragment,
    versionId: version.id, digest: version.capture.captureDigest });
}

export async function displayedImage(selector) {
  const image = document.querySelector(selector);
  if (!image?.complete || !image.naturalWidth || !image.getClientRects().length) return null;
  const canvas = document.createElement('canvas');
  canvas.width = image.naturalWidth;
  canvas.height = image.naturalHeight;
  const ctx = canvas.getContext('2d');
  ctx.drawImage(image, 0, 0);
  const hash = async bytes => 'sha256:' + [...new Uint8Array(await crypto.subtle.digest('SHA-256', bytes))]
    .map(n => n.toString(16).padStart(2, '0')).join('');
  if (!image.src.startsWith('data:image/png;base64,')) throw Error('Expected an embedded PNG');
  return {
    digest: await hash(Uint8Array.fromBase64(image.src.split(',')[1])),
    rgba: await hash(ctx.getImageData(0, 0, canvas.width, canvas.height).data),
    size: [canvas.width, canvas.height], card: [...ctx.getImageData(425, 332, 1, 1).data],
  };
}
