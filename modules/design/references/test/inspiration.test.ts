import assert from 'node:assert/strict';
import { test } from 'node:test';
import { newQueueItem, remainingBatch } from '../../app/sections/references/queue.ts';
import { LIBRARY_DOCUMENT_KEY, LINKS_DOCUMENT_KEY, LINKS_SCHEMA } from '../src/contract.ts';
import { fakePorts } from '../src/fakes.ts';
import { planFlatAdoption } from '../src/graph-flat.ts';
import { emptyLibrary, STARRED_ID } from '../src/library.ts';
import { parseLinkDocument, type LinkDocument } from '../src/links.ts';
import { parseLibraryDocument } from '../src/persist.ts';
import { describeEvidence, normalizeLinkUrl } from '../src/provenance.ts';
import { ReferenceLibrary } from '../src/service.ts';
import { buildGraphView } from '../ui/graph-view-model.ts';
import { ALL_FILTERS, buildLibraryView, parsePatterns } from '../ui/view-model.ts';
import { appScreenshot, screenshot } from './fixtures.ts';
import { appTree, openGraph, writes } from './graph-fixtures.ts';

const savedUrl = 'https://example.test/discover?mode=ios#checkout';
const project = { id: 'proj_alpha', name: 'Alpha' };
const initial = { query: '', selectedId: null, collectionId: null };

test('a link is a durable, fragment-specific bookmark with no image, execution, publication grant or capture', async () => {
  const ports = fakePorts();
  const library = await ReferenceLibrary.open(ports);
  const saved = await library.saveLink({ url: ' HTTPS://EXAMPLE.TEST:443/discover?mode=ios#checkout ', notes: 'Compare later', tags: ['Checkout'] });
  assert.ok(saved.status === 'created');
  assert.deepEqual(ports.storage.operations, [
    { op: 'readDocument', namespace: 'workspace', key: LINKS_DOCUMENT_KEY },
    { op: 'readDocument', namespace: 'workspace', key: LIBRARY_DOCUMENT_KEY },
    { op: 'readDocument', namespace: 'workspace', key: LIBRARY_DOCUMENT_KEY },
    { op: 'writeDocument', namespace: 'workspace', key: LINKS_DOCUMENT_KEY },
  ]);
  assert.equal(await ports.storage.readDocument('workspace', LIBRARY_DOCUMENT_KEY), null);
  assert.deepEqual((await ports.storage.readDocument('workspace', LINKS_DOCUMENT_KEY))?.value, {
    schema: LINKS_SCHEMA, collections: {}, memberships: {}, uses: {},
    links: { [saved.id]: { url: savedUrl, title: 'example.test/discover', notes: 'Compare later', tags: ['checkout'],
      savedAt: ports.clock.now(), tombstonedAt: null } },
  });
  const original = library.state.references[saved.id]!;
  assert.deepEqual(original.source, { kind: 'url', url: savedUrl });
  assert.equal(original.title, 'example.test/discover');
  assert.equal(original.capturedAt, ports.clock.now());
  assert.equal(original.asset, null);
  assert.equal(original.nativeEvidence, null);
  assert.equal(original.rights.status, 'unknown');
  assert.equal(describeEvidence(original).executionClass, 'link-only');
  ports.clock.advance(3000);
  const duplicate = await library.saveLink({ url: savedUrl, title: 'Overwrite', notes: 'Replace' });
  assert.ok(duplicate.status === 'unchanged');
  assert.equal(duplicate.id, saved.id);
  assert.equal(writes(ports), 1);
  assert.deepEqual(await library.setRights(saved.id, { status: 'permitted', basis: 'A bookmark' }), { ok: false, code: 'link-only' });
  assert.deepEqual(planFlatAdoption(library.state), { trees: [], skipped: [{ id: saved.id, code: 'link-only' }] });
  const exported = await library.export({ mode: 'publishable' });
  assert.deepEqual(exported.references, []);
  assert.deepEqual(exported.blobs, []);
  assert.deepEqual(exported.excluded, [{ id: saved.id, reason: 'rights-not-permitted' }]);
  assert.equal((await library.saveLink({ url: savedUrl.replace('checkout', 'start') })).status, 'created');
  const reopened = await ReferenceLibrary.open(ports);
  assert.deepEqual(reopened.state.references[saved.id], original);
  const view = buildLibraryView(reopened.state, reopened.access, { ...initial, query: 'kind:link compare', selectedId: saved.id }, project);
  assert.deepEqual(view.cards.map((item) => item.id), [saved.id]);
  assert.equal(view.detail!.url, savedUrl);
  assert.ok(view.detail!.provenance.some((row) => row.term === 'Saved' && row.value.startsWith(original.capturedAt)));
  assert.equal(view.detail!.card.thumbnail, null);
});

test('invalid addresses and forged link evidence fail before storage and on document read', async () => {
  const ports = fakePorts();
  const library = await ReferenceLibrary.open(ports);
  for (const url of ['relative/path', 'https:missing-slashes', 'https:///host', 'file:///image.png', 'javascript:void(0)',
    'https://example.test/a b', 'https://name:secret@example.test/', 'https://example.test/?api_key=example',
    'https://example.test/#access_token=example', 'https://example.test/?token=example', 'https://example.test/' + 'a'.repeat(2048)]) {
    assert.equal(normalizeLinkUrl(url), null);
    assert.equal((await library.saveLink({ url })).status, 'rejected');
  }
  assert.equal((await library.importReference(screenshot({ kind: 'link' }))).status, 'rejected');
  assert.equal((await library.importReference(screenshot({ kind: 'link', asset: undefined }))).status, 'rejected');
  assert.equal((await library.importReference(appScreenshot({ kind: 'link', asset: undefined }))).status, 'rejected');
  assert.equal(writes(ports), 0);
  assert.equal(ports.storage.blobs.size, 0);
  const saved = await library.saveLink({ url: savedUrl });
  assert.ok(saved.status === 'created');
  const link = library.state.references[saved.id]!;
  assert.deepEqual(parseLibraryDocument(library.state), { status: 'invalid', path: `$.references.${link.id}.kind` });
  const doc = (await ports.storage.readDocument('workspace', LINKS_DOCUMENT_KEY))!.value as LinkDocument;
  for (const alteration of [
    { asset: { mediaType: 'image/png', digest: 'sha256:' + 'a'.repeat(64), bytes: 5, w: 4, h: 4, durationMs: null } },
    { url: 'https://example.test/?password=example' },
    { url: 'https://example.test/changed' },
    { capturedBy: 'observed' },
    { tags: ['bad!'] },
    { rights: { ...link.rights, status: 'permitted', basis: 'Unverified' } },
    { nativeEvidence: { platform: 'ios', runtime: 'device', buildRef: 'build', claim: 'observed' } },
  ]) {
    const tampered: unknown = { ...doc, links: { [saved.id]: { ...doc.links[saved.id], ...alteration } } };
    assert.equal((await parseLinkDocument(tampered, emptyLibrary())).status, 'invalid');
  }
});

test('stars, named collections, edits and explicit project use round-trip independently', async () => {
  const ports = fakePorts();
  const library = await ReferenceLibrary.open(ports);
  const shot = await library.importReference(appScreenshot({ rights: { status: 'permitted', basis: 'Synthetic' } }));
  assert.ok(shot.status === 'created');
  const before = library.state.references[shot.id]!;
  const named = await library.createCollection('Starred', '', shot.id);
  assert.ok(named.ok);
  assert.notEqual(named.value, STARRED_ID);
  assert.equal(writes(ports), 2, 'creating and adding a member is atomic');
  await library.setStarred(shot.id, true);
  await library.setStarred(shot.id, true);
  assert.equal(writes(ports), 3, 'the first star is atomic and repeats are idempotent');
  assert.ok((await library.updateDetails(shot.id, { title: 'Toolbar', notes: 'Compact spacing', tags: ['Tool bar', 'tool bar'] }, before)).ok);
  assert.ok((await library.useInProject(shot.id, project.id)).ok);
  const reopened = await ReferenceLibrary.open(ports);
  const edited = reopened.state.references[shot.id]!;
  assert.deepEqual(edited, { ...before, title: 'Toolbar', notes: 'Compact spacing', tags: ['tool bar'] });
  const selection = { query: 'spacing', collectionId: named.value, selectedId: shot.id,
    filters: { type: 'apps' as const, source: 'ios:com.example.notes', pattern: 'tool bar', starred: true, inProject: true } };
  const view = () => buildLibraryView(reopened.state, reopened.access, selection, project);
  assert.deepEqual(view().cards.map((card) => card.id), [shot.id]);
  assert.equal(view().collections.length, 1);
  assert.equal(view().collections[0]!.containsDetail, true);
  assert.equal(view().starCount, 1);
  assert.deepEqual((await reopened.export({ mode: 'publishable' })).collections.map((item) => item.id), [named.value]);
  await reopened.setStarred(shot.id, false);
  assert.equal(view().cards.length, 0);
  assert.equal(view().detail!.card.starred, false, 'an open reference remains addressable after it leaves the filtered grid');
  assert.equal(view().collections[0]!.count, 1);
  await reopened.removeFromCollection(named.value, shot.id);
  assert.equal(view().collections[0]!.containsDetail, false);
  assert.equal(view().detail!.notes, 'Compact spacing');
});

test('editing a stale draft cannot overwrite another window, and a lost save response fences further writes', async () => {
  const ports = fakePorts();
  const first = await ReferenceLibrary.open(ports);
  const saved = await first.saveLink({ url: savedUrl });
  assert.ok(saved.status === 'created');
  const base = first.state.references[saved.id]!;
  const other = await ReferenceLibrary.open(ports);
  await other.updateDetails(saved.id, { notes: 'Other window' });
  const result = await first.updateDetails(saved.id, { notes: 'My draft', tags: ['pattern'] }, base);
  assert.deepEqual(result, { ok: false, code: 'details-changed' });
  assert.equal(first.state.references[saved.id]!.notes, 'Other window');
  assert.deepEqual(first.state.references[saved.id]!.tags, []);
  const count = writes(ports);
  assert.equal((await first.updateDetails(saved.id, { title: 'Not applied', tags: ['!'] })).ok, false);
  assert.equal(writes(ports), count);
  ports.storage.failNextWrite = 'after-apply';
  assert.deepEqual(await first.setStarred(saved.id, true), { ok: false, code: 'unknown-write-effect' });
  assert.equal((await first.saveLink({ url: 'https://example.test/next' })).status, 'rejected');
  assert.equal(writes(ports), count + 1);
  await first.reload();
  assert.deepEqual(first.state.collections[STARRED_ID]!.referenceIds, [saved.id]);
  assert.equal(writes(ports), count + 1, 'reload observes the original write without replay');
});

test('site and link filters are distinct, the source spans both, and the sample label survives pattern editing', async () => {
  const library = await ReferenceLibrary.open(fakePorts());
  await library.importReference(screenshot({ tags: ['sample', 'pricing'] }));
  await library.saveLink({ url: 'https://example.com/pricing' });
  const browse = (type: typeof ALL_FILTERS.type) => buildLibraryView(library.state, library.access, {
    ...initial, filters: { ...ALL_FILTERS, type, source: 'https://example.com' },
  }, null);
  assert.equal(browse('all').sources[0]!.count, 2);
  assert.deepEqual(browse('sites').cards.map((card) => card.origin), ['Sample']);
  assert.deepEqual(browse('links').cards.map((card) => card.origin), ['Link only']);
  assert.deepEqual(browse('all').patterns, [{ tag: 'pricing', count: 1 }]);
  assert.ok(parsePatterns('Sample').error);
  assert.deepEqual(parsePatterns('Pricing, Onboarding, pricing', true).tags, ['onboarding', 'pricing', 'sample']);
});

test('declared steps use the graph’s screen order and the latest live image, even with a shared screen', async () => {
  const { graph } = await openGraph();
  assert.ok((await graph.importTree(appTree({ flows: [
    { key: 'new', title: 'Create', steps: ['list', 'editor'] }, { key: 'preferences', title: 'Preferences', steps: ['list', 'settings'] },
  ] }))).ok);
  const view = buildGraphView(graph.state, graph.access, { subjectId: null, captureId: null }, project);
  assert.deepEqual(view.flows.map((flow) => flow.steps.map((step) => step.subject.title)), [['Note list', 'Editor'], ['Note list', 'Settings']]);
  assert.equal(view.flows[0]!.steps[0]!.head!.id, view.flows[1]!.steps[0]!.head!.id);
  assert.equal(view.flows[0]!.steps[0]!.head!.asset!.h, 2556);
});

test('suggested link sources never get applied to other files by the batch shortcut', () => {
  const file = { name: 'screen.png', type: 'image/png', size: 1, lastModified: 10, arrayBuffer: async () => new ArrayBuffer(1) };
  const first = { ...newQueueItem(file), sourceUrl: savedUrl };
  const second = { ...newQueueItem(file), sourceUrl: savedUrl };
  const other = { ...newQueueItem(file), sourceUrl: savedUrl + '-2' };
  const plain = newQueueItem(file);
  const queue = [first, second, other, plain];
  assert.deepEqual(remainingBatch(queue, first), [second]);
  assert.deepEqual(remainingBatch(queue, other), []);
  assert.deepEqual(remainingBatch(queue, plain), []);
});
