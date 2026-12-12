import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { CatalogEntry } from '@hq/contracts/catalog';
import { createBridgeWorkspaceDocuments } from '../bridge-documents.ts';
import { createProjectPreviews, isProjectWebsite } from '../project-previews.ts';
import { catalogProject, interactiveTarget, type InteractiveCatalogItem } from '../runtime-ports.ts';
import { registerProject } from '../screen-versions.ts';
import { createTransportDouble } from './bridge-double.ts';

const key = 'design/projects/source-bindings';
const entry: CatalogEntry = {
  hostId: 'gallery-1' as CatalogEntry['hostId'], rootId: 'first' as CatalogEntry['rootId'],
  sourceProjectId: 'a'.repeat(64) as CatalogEntry['sourceProjectId'], relativePath: 'shop', displayName: 'Shop',
  revision: 'one', repoIdentity: { localOnly: true }, previews: [],
  metadata: { experienceKind: 'website', launchStatus: 'available', launchUrl: 'https://example.org/' },
};
const source: InteractiveCatalogItem = { entry, freshness: 'ready', hostLabel: 'Gallery' };

async function fixture() {
  const store = createTransportDouble();
  const records = createBridgeWorkspaceDocuments(store.transport);
  const first = await registerProject(records, 'one', 'Shop');
  const second = await registerProject(records, 'two', 'Shop');
  let items: InteractiveCatalogItem[] = [{ ...source, project: first }];
  const catalog = { list: async () => items };
  const previews = createProjectPreviews(records, catalog);
  const initial = (await previews.list())[0]!;
  return { records, store, previews, initial, first, second, catalog, set: (...next: InteractiveCatalogItem[]) => { items = next; } };
}

test('only a local choice links a registry ID, survives restart and follows the enrolled identity across revisions', async () => {
  const f = await fixture();
  assert.equal(catalogProject(f.initial).id, entry.sourceProjectId, 'ignore the supplied project and matching display name');
  await assert.rejects(f.previews.saveBinding(f.initial, 'absent'));
  assert.equal(await f.records.getDocument(key), null);
  await f.previews.saveBinding(f.initial, f.second.id);
  assert.deepEqual((await f.records.getDocument(key))?.value, { version: 1, links: [{
    hostId: entry.hostId, rootId: entry.rootId, sourceProjectId: entry.sourceProjectId, projectId: f.second.id,
  }] });
  const reopened = createProjectPreviews(f.records, f.catalog);
  const [paired] = await reopened.list();
  assert.deepEqual(paired!.project, { id: f.second.id, name: f.second.name });
  await reopened.validate(paired!);
  await assert.rejects(f.previews.validate(f.initial));
  await assert.rejects(f.previews.saveBinding(f.initial, f.first.id), /changed/);
  for (const change of [{ hostId: 'gallery-2' as CatalogEntry['hostId'] }, { rootId: 'second' as CatalogEntry['rootId'] },
    { sourceProjectId: 'b'.repeat(64) as CatalogEntry['sourceProjectId'] }]) {
    f.set({ ...source, entry: { ...entry, ...change } });
    assert.equal((await reopened.list())[0]?.project, undefined);
    await assert.rejects(reopened.validate(paired!));
    await assert.rejects(reopened.saveBinding(paired!, null));
  }
  f.set({ ...source, entry: { ...entry, revision: 'two', displayName: 'Renamed' } });
  await assert.rejects(reopened.validate(paired!));
  const [next] = await reopened.list();
  assert.equal(next!.project?.id, f.second.id);
  await reopened.saveBinding(next!, f.first.id);
  const [replaced] = await reopened.list();
  assert.equal(replaced!.project?.id, f.first.id);
  await reopened.saveBinding(replaced!, null);
  assert.equal(catalogProject((await reopened.list())[0]!).id, entry.sourceProjectId);
});

test('stale, ambiguous, missing and changed targets cannot accept an old picker or launch a stale preview', async () => {
  const f = await fixture();
  for (const items of [[], [source, source], [{ ...source, freshness: 'stale' }], [{ ...source, freshness: 'partial' }],
    [{ ...source, entry: { ...entry, rootId: undefined } }],
    [{ ...source, entry: { ...entry, metadata: { ...entry.metadata, launchStatus: 'unavailable' } } }]]) {
    f.set(...items);
    assert.ok((await f.previews.list()).every(item => !interactiveTarget(item) && !f.previews.destination(item)));
    await assert.rejects(f.previews.saveBinding(f.initial, f.first.id));
    await assert.rejects(f.previews.validate(f.initial));
  }
  f.set({ ...source, entry: { ...entry, metadata: { ...entry.metadata, launchUrl: 'https://example.org/other' } } });
  await assert.rejects(f.previews.validate(f.initial));
  await assert.rejects(f.previews.saveBinding(f.initial, f.first.id));
  assert.equal(await f.records.getDocument(key), null);
});

test('a missing project can be unlinked but corrupt pairing data never falls back to a hash or breaks saved websites', async () => {
  const f = await fixture();
  const { hostId, rootId, sourceProjectId } = entry;
  const lost = { hostId, rootId: rootId!, sourceProjectId, projectId: 'missing' };
  await f.records.putDocument(key, { version: 1, links: [lost] }, { expectedRevision: null });
  const [missing] = await f.previews.list();
  assert.equal(interactiveTarget(missing!), null);
  assert.equal(f.previews.destination(missing!)?.projectId, 'missing');
  await assert.rejects(f.previews.validate(missing!));
  await f.previews.saveBinding(missing!, null);
  assert.ok(interactiveTarget((await f.previews.list())[0]!));
  await f.previews.save(f.first, 'https://example.org/', '', null);
  for (const links of [[lost, lost], [{ ...lost, rootId: '' }], [{ ...lost, sourceProjectId: 'invalid' }]]) {
    await f.records.putDocument(key, { version: 1, links }, { expectedRevision: (await f.records.getDocument(key))!.revision });
    const [own, blocked] = await f.previews.list();
    assert.ok(isProjectWebsite(own!));
    assert.ok(interactiveTarget(own!));
    assert.equal(f.previews.destination(own!), undefined);
    assert.equal(interactiveTarget(blocked!), null);
    assert.equal(f.previews.destination(blocked!), undefined);
    await assert.rejects(f.previews.saveBinding(own!, f.second.id));
    await assert.rejects(f.previews.saveBinding(f.initial, f.second.id));
  }
});

test('a lost binding receipt or failed readback does not cause a second write', async () => {
  for (const failAfterPut of [false, true]) {
    const f = await fixture();
    let writes = 0;
    f.store.failWith(route => {
      if (route === 'doc.put') {
        writes++;
        if (!failAfterPut) return { ok: false, kind: 'unknown' };
      }
      if (route === 'doc.get' && writes) return { ok: false, kind: 'unavailable' };
    });
    await assert.rejects(f.previews.saveBinding(f.initial, f.first.id));
    assert.equal(writes, 1);
    assert.equal(f.store.documents.has(key), failAfterPut);
  }
});
