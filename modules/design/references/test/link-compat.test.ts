import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { CollectionId, LibraryState, ReferenceId } from '../src/contract.ts';
import { LIBRARY_DOCUMENT_KEY, LINKS_DOCUMENT_KEY } from '../src/contract.ts';
import { fakePorts } from '../src/fakes.ts';
import { STARRED_ID, usesForProject } from '../src/library.ts';
import type { LinkDocument } from '../src/links.ts';
import { parseLibraryDocument } from '../src/persist.ts';
import { ReferenceLibrary } from '../src/service.ts';
import { buildLibraryView } from '../ui/view-model.ts';
import { appScreenshot, screenshot } from './fixtures.ts';
import { writes } from './graph-fixtures.ts';

const url = 'https://example.com/pricing#plans';
const project = { id: 'proj_example', name: 'Example' };

async function setup() {
  const ports = fakePorts();
  const library = await ReferenceLibrary.open(ports);
  const shot = await library.importReference(screenshot());
  assert.ok(shot.status === 'created');
  assert.ok((await library.setRights(shot.id, { status: 'permitted', basis: 'Synthetic fixture' })).ok);
  const group = await library.createCollection('Pricing', '', shot.id);
  assert.ok(group.ok);
  const use = await library.useInProject(shot.id, project.id);
  assert.ok(use.ok);
  const readLibrary = () => ports.storage.readDocument('workspace', LIBRARY_DOCUMENT_KEY);
  const readLinks = () => ports.storage.readDocument('workspace', LINKS_DOCUMENT_KEY);
  return { ports, library, shot: shot.id, group: group.value, use: use.value, readLibrary, readLinks };
}

// Pin the old reader's closed kind set independently of the current UI's list.
function readV1(value: unknown): LibraryState {
  const parsed = parseLibraryDocument(value);
  assert.ok(parsed.status === 'ok');
  const { references, collections, uses } = parsed.state;
  for (const record of Object.values(references)) {
    assert.ok(['screenshot', 'recording', 'web-prototype', 'native'].includes(record.kind));
  }
  for (const row of Object.values(collections)) assert.ok(row.referenceIds.every((id) => Object.hasOwn(references, id)));
  for (const row of Object.values(uses)) assert.ok(Object.hasOwn(references, row.referenceId));
  return parsed.state;
}

test('bookmark edits, filing and project use leave the old document and its revision untouched', async () => {
  const { ports, library, shot, group, use, readLibrary, readLinks } = await setup();
  const original = await readLibrary();
  assert.equal(await readLinks(), null);
  const count = writes(ports);
  const saved = await library.saveLink({ url, collectionId: group, notes: 'Original' });
  assert.ok(saved.status === 'created');
  assert.equal(writes(ports), count + 1, 'creating and filing the bookmark is one write');
  assert.ok((await library.updateDetails(saved.id, { title: 'Plans', notes: 'Inspect', tags: ['Pricing'] })).ok);
  assert.ok((await library.setStarred(saved.id, true)).ok);
  const linkUse = await library.useInProject(saved.id, project.id);
  assert.ok(linkUse.ok);
  const fromDisk = await readLibrary();
  assert.deepEqual(fromDisk, original);
  const legacy = readV1(fromDisk!.value);
  assert.deepEqual(legacy.collections[group]!.referenceIds, [shot]);
  assert.deepEqual(legacy.uses, { [use.id]: use });
  assert.equal(legacy.references[shot]!.rights.setBy, 'owner-judged');
  assert.equal(ports.storage.blobs.size, 1);

  const reopened = await ReferenceLibrary.open(ports);
  assert.deepEqual(reopened.state, library.state);
  const view = buildLibraryView(reopened.state, reopened.access, {
    collectionId: group, selectedId: saved.id, query: 'inspect', filters: { type: 'links', source: '', pattern: 'pricing',
      inProject: true, starred: true },
  }, project);
  assert.deepEqual(view.cards.map((card) => card.title), ['Plans']);
  assert.equal(view.detail?.url, url);
  assert.deepEqual(view.detail?.usedIn, [project.id]);
  const published = await reopened.export({ mode: 'publishable' });
  assert.deepEqual(published.references.map((record) => record.id), [shot]);
  assert.deepEqual(published.collections, [legacy.collections[group]]);
  assert.ok(!JSON.stringify(published).includes(url));
  const internal = await reopened.export({ mode: 'internal' });
  assert.deepEqual(internal.references.map((record) => record.id), [shot]);
  assert.deepEqual(internal.uses, [use]);
  assert.ok(internal.omitted.includes('saved-links'));

  const overlay = await readLinks();
  assert.ok((await reopened.setTags(shot, ['Updated'])).ok);
  assert.ok((await reopened.renameCollection(group, 'Revised')).ok);
  assert.ok((await reopened.deleteCollection(group)).ok);
  assert.ok((await reopened.restoreCollection(group)).ok);
  assert.deepEqual(await readLinks(), overlay, 'v1 writes never copy or overwrite the overlay');
  const updated = readV1((await readLibrary())!.value);
  assert.deepEqual(updated.references[shot], { ...legacy.references[shot], tags: ['updated'] });
  assert.deepEqual(updated.collections[group], { ...legacy.collections[group], name: 'Revised' });
  assert.deepEqual(updated.uses, legacy.uses);
  assert.ok((await reopened.unlinkUse(linkUse.value.id)).ok);
  assert.ok((await reopened.removeFromCollection(group, saved.id)).ok);
  const final = await ReferenceLibrary.open(ports);
  assert.deepEqual(final.state.collections[group]!.referenceIds, [shot]);
  assert.deepEqual(usesForProject(final.state, project.id), [use]);
});

test('a collection created with a link stays atomic, even when its members later change kind', async () => {
  const { ports, library, shot, readLibrary } = await setup();
  const before = await readLibrary();
  const saved = await library.saveLink({ url });
  assert.ok(saved.status === 'created');
  const count = writes(ports);
  const created = await library.createCollection('Review', '', saved.id);
  assert.ok(created.ok);
  assert.equal(writes(ports), count + 1);
  const id = created.value;
  const reopened = await ReferenceLibrary.open(ports);
  assert.deepEqual(reopened.state.collections[id]!.referenceIds, [saved.id]);
  assert.ok((await reopened.addToCollection(id, shot)).ok);
  assert.ok((await reopened.setStarred(shot, true)).ok);
  assert.ok((await reopened.setStarred(saved.id, true)).ok);
  assert.ok((await reopened.removeFromCollection(id, saved.id)).ok);
  assert.ok((await reopened.renameCollection(id, 'Mixed')).ok);
  assert.ok((await reopened.deleteCollection(id)).ok);
  assert.ok((await reopened.restoreCollection(id)).ok);
  assert.ok((await reopened.deleteReference(saved.id)).ok);
  assert.equal((await reopened.saveLink({ url, collectionId: id })).status, 'tombstoned');
  assert.ok((await reopened.restoreReference(saved.id)).ok);
  assert.equal((await reopened.saveLink({ url, collectionId: id })).status, 'unchanged');
  const final = await ReferenceLibrary.open(ports);
  assert.equal(final.state.collections[id]!.name, 'Mixed');
  assert.deepEqual(final.state.collections[id]!.referenceIds, [shot, saved.id]);
  assert.deepEqual(final.state.collections[STARRED_ID]!.referenceIds, [shot, saved.id]);
  assert.deepEqual(await readLibrary(), before);

  const start = ports.storage.operations.length;
  assert.deepEqual(await final.importReference(appScreenshot({ collectionIds: [id] })),
    { status: 'rejected', issues: [{ field: 'collectionIds', code: 'split-write' }] });
  assert.deepEqual(ports.storage.operations.slice(start), [], 'no partial new capture or orphan blob');
  const imported = await final.importReference(appScreenshot());
  assert.ok(imported.status === 'created');
  assert.ok((await final.addToCollection(id, imported.id)).ok);
  assert.deepEqual((await ReferenceLibrary.open(ports)).state.collections[id]!.referenceIds, [shot, saved.id, imported.id]);
});

test('a stale overlay retries once and a stale collection target is checked before saving', async () => {
  const { ports, library, group, readLinks } = await setup();
  const other = await ReferenceLibrary.open(ports);
  const first = await library.saveLink({ url, collectionId: group });
  assert.ok(first.status === 'created');
  const before = writes(ports);
  const second = await other.saveLink({ url: url + '-2', collectionId: group });
  assert.ok(second.status === 'created');
  assert.equal(writes(ports), before + 2, 'one conflicting CAS followed by one write');
  const saved = await readLinks();
  assert.ok((await library.deleteCollection(group)).ok);
  const stale = await other.saveLink({ url: url + '-3', collectionId: group });
  assert.deepEqual(stale, { status: 'rejected', issues: [{ field: '', code: 'collection-unavailable' }] });
  assert.deepEqual(await readLinks(), saved);
  assert.deepEqual(other.state.collections[group]!.referenceIds.slice(1), [first.id, second.id]);
});

test('a repeated save rechecks membership and preserves edits from a v1-only writer', async () => {
  const { ports, library, group, shot, readLibrary } = await setup();
  const saved = await library.saveLink({ url, collectionId: group, notes: 'Keep me' });
  assert.ok(saved.status === 'created');
  const other = await ReferenceLibrary.open(ports);
  assert.ok((await other.removeFromCollection(group, saved.id)).ok);
  const original = readV1((await readLibrary())!.value);
  const edited = { ...original, references: { [shot]: { ...original.references[shot], title: 'Legacy edit' } } };
  ports.storage.seedDocument('workspace', LIBRARY_DOCUMENT_KEY, edited);
  const before = writes(ports);
  assert.equal((await library.saveLink({ url, collectionId: group })).status, 'unchanged');
  assert.equal(writes(ports), before + 1, 'the stale no-op must restore the missing membership once');
  assert.deepEqual(readV1((await readLibrary())!.value), edited);
  assert.equal(library.state.references[shot]!.title, 'Legacy edit');
  assert.equal(library.state.references[saved.id]!.notes, 'Keep me');
  assert.deepEqual((await ReferenceLibrary.open(ports)).state.collections[group]!.referenceIds, [shot, saved.id]);
});

test('windows starring a capture and a bookmark agree on a single first Starred collection', async () => {
  const { ports, library, shot, readLibrary } = await setup();
  const original = await readLibrary();
  const saved = await library.saveLink({ url });
  assert.ok(saved.status === 'created');
  const other = await ReferenceLibrary.open(ports);
  assert.ok((await library.setStarred(shot, true)).ok);
  assert.ok((await other.setStarred(saved.id, true)).ok);
  assert.deepEqual(await readLibrary(), original);
  const reopened = await ReferenceLibrary.open(ports);
  assert.equal(reopened.access.mode, 'writable');
  assert.deepEqual(reopened.state.collections[STARRED_ID]!.referenceIds, [shot, saved.id]);
});

test('a lost create-and-file reply fences both keys until reload, with no blind replay', async () => {
  const { ports, library, group, shot, readLibrary } = await setup();
  const original = await readLibrary();
  for (const outcome of ['before-apply', 'after-apply'] as const) {
    const count = writes(ports);
    ports.storage.failNextWrite = outcome;
    assert.deepEqual(await library.saveLink({ url, collectionId: group }),
      { status: 'rejected', issues: [{ field: '', code: 'unknown-write-effect' }] });
    assert.deepEqual(await library.setTags(shot, ['unsafe']), { ok: false, code: 'fenced' });
    assert.equal((await library.saveLink({ url })).status, 'rejected');
    assert.deepEqual(await library.reload(), { mode: 'writable' });
    const members = library.state.collections[group]!.referenceIds;
    assert.equal(members.length, outcome === 'after-apply' ? 2 : 1);
    if (members.length === 2) assert.equal(library.state.references[members[1]!]!.kind, 'link');
    assert.equal(writes(ports), count + 1);
    assert.deepEqual(await readLibrary(), original);
  }
});

test('invalid, colliding or newer keys make the service read-only without migration or partial repair', async () => {
  const { ports, library, shot, group, use, readLibrary, readLinks } = await setup();
  const base = await readLibrary();
  const saved = await library.saveLink({ url, collectionId: group });
  assert.ok(saved.status === 'created');
  const document = (await readLinks())!.value as LinkDocument;
  const count = writes(ports);
  assert.deepEqual(await library.saveLink({ url: url + '-other', collectionId: '' as CollectionId }),
    { status: 'rejected', issues: [{ field: 'collectionId', code: 'invalid' }] });
  assert.deepEqual(await library.createCollection('Empty ID', '', '' as ReferenceId),
    { ok: false, code: 'reference-not-found' });
  for (const invalid of [
    null, { ...document, schema: 'hq.design.reference-links/v2' }, { ...document, unexpected: true },
    { ...document, links: { invalid: document.links[saved.id] } },
    { ...document, memberships: { col_absent: [saved.id] } },
    { ...document, memberships: { [group]: [shot] } },
    { ...document, collections: { [group]: library.state.collections[group] } },
    { ...document, uses: { [use.id]: { ...use, referenceId: saved.id } } },
    { ...document, uses: { use_other: { ...use, id: 'use_other' } } },
  ]) {
    ports.storage.seedDocument('workspace', LINKS_DOCUMENT_KEY, invalid);
    const opened = await ReferenceLibrary.open(ports);
    assert.ok(opened.access.mode === 'read-only');
    assert.equal(opened.access.reason, invalid?.schema === 'hq.design.reference-links/v2' ? 'future-schema' : 'invalid-document');
    assert.deepEqual(opened.state, base!.value, 'valid captures remain readable');
    assert.equal((await opened.saveLink({ url })).status, 'rejected');
    assert.deepEqual(await opened.setTags(shot, []), { ok: false, code: 'read-only' });
    assert.deepEqual((await readLinks())!.value, invalid);
  }
  ports.storage.seedDocument('workspace', LINKS_DOCUMENT_KEY, document);
  ports.storage.seedDocument('workspace', LIBRARY_DOCUMENT_KEY, library.state);
  const rejected = await ReferenceLibrary.open(ports);
  assert.ok(rejected.access.mode === 'read-only' && rejected.access.reason === 'invalid-document');
  assert.deepEqual(await rejected.saveLink({ url }), { status: 'rejected', issues: [{ field: '', code: 'read-only' }] });
  assert.equal((await rejected.importReference(appScreenshot())).status, 'rejected');
  assert.deepEqual((await readLibrary())!.value, library.state, 'never move an unshipped v1 link to the overlay');
  assert.deepEqual((await readLinks())!.value, document);
  assert.equal(writes(ports), count);
  assert.equal(ports.storage.blobs.size, 1);
});

test('a newly unreadable sibling blocks a stale writer before it stages a capture', async () => {
  const { ports, library, readLibrary, readLinks } = await setup();
  const count = writes(ports);
  const original = await readLibrary();
  const newer = { schema: 'hq.design.reference-links/v2', future: true };
  ports.storage.seedDocument('workspace', LINKS_DOCUMENT_KEY, newer);
  assert.deepEqual(await library.importReference(appScreenshot()),
    { status: 'rejected', issues: [{ field: '', code: 'read-only' }] });
  assert.deepEqual(library.access, { mode: 'read-only', reason: 'future-schema', detail: newer.schema });
  assert.deepEqual(await readLibrary(), original);
  assert.deepEqual((await readLinks())!.value, newer);
  assert.equal(writes(ports), count);
  assert.equal(ports.storage.blobs.size, 1);
});
