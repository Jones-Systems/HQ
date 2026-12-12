import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import type { BuildScreen, ScreenCollection, ScreenLibraryParams, ScreenLibraryTransport, ScreenLibraryValues, SourceResult } from '@hq/contracts/catalog';
import { ProjectContentRepository } from '../../../projects/src/repository.ts';
import { systemClock, type ProjectRecord } from '../../../projects/src/contract.ts';
import { createProjectsStorage } from '../../storage/index.ts';
import { createBridgeWorkspaceDocuments, DesignBridgeError } from '../bridge-documents.ts';
import { createBridgedWorkspace } from '../bridged-workspace.ts';
import { createProjectContentEvents } from '../content-events.ts';
import { createScreenLibrary } from '../screen-library.ts';
import { projectRegistry, registerProject } from '../screen-versions.ts';
import { createMemoryTransport } from '../sample/memory-transport.ts';
import { dataUrl, digestOf, png } from './content-fixtures.ts';

const subscriptions = 'design/projects/screen-subscriptions';
const legacyId = (row: ScreenCollection) => 'project-' + digestOf(Buffer.from(JSON.stringify([row.folderId, row.id]))).slice(7);

function fixture() {
  const memory = createMemoryTransport();
  const records = createBridgeWorkspaceDocuments(memory.transport);
  const content = new ProjectContentRepository(createProjectsStorage(records), systemClock);
  const events = createProjectContentEvents();
  const files = new Map<string, Uint8Array>();
  function screen(key: string, seed: number, build = 'First release'): BuildScreen {
    const bytes = png(seed);
    const id = key + '-' + seed;
    files.set(id, bytes);
    return { id, key, title: key, route: '/' + key, build, revision: 'r' + seed, width: 32, height: 20, bytes: bytes.length, digest: digestOf(bytes) };
  }
  const first = screen('Cart', 1);
  const second = screen('Checkout', 2);
  const collection: ScreenCollection = { folderId: 'local-a', id: 'shop', title: 'Storefront', screens: [first, second] };
  const index = { folders: [{ id: 'local-a', label: 'Folder 1', state: 'ready' }], collections: [collection] };
  let reads = 0;
  const source: ScreenLibraryTransport = {
    async call<R extends keyof ScreenLibraryParams>(route: R, params: ScreenLibraryParams[R]): Promise<SourceResult<ScreenLibraryValues[R]>> {
      if (route === 'studio.image') {
        reads++;
        const value = files.get((params as ScreenLibraryParams['studio.image']).id);
        if (!value) return { ok: false, kind: 'stale' };
        return { ok: true, value: value as ScreenLibraryValues[R] };
      }
      if (route === 'studio.forget') { index.collections.length = 0; index.folders.length = 0; }
      return { ok: true, value: structuredClone(index) as unknown as ScreenLibraryValues[R] };
    },
  };
  const open = (storage = records) => createScreenLibrary(source, storage, events);
  const versions = async (project: ProjectRecord) => {
    const result = await content.load(project.id);
    assert.equal(result.status, 'ok');
    return result.content.versions;
  };
  return { screen, events, versions, records, files, memory, index, first, second, open, reads: () => reads };
}

describe('screen folders and saved project versions', () => {
  it('starts a fresh project after Stop syncing and keeps the legacy versions, feedback and other subscriptions', async () => {
    const f = fixture();
    f.index.collections.push({ ...f.index.collections[0]!, id: 'sibling' });
    const library = f.open();
    await library.refresh();
    const row = library.snapshot().collections[0]!;
    const p = await library.connect(row, undefined, 'P');
    assert.ok(p);
    assert.equal(p.id, legacyId(row));
    const original = await f.versions(p);
    const session = await createBridgedWorkspace(f.records).annotationSessionFor(p, { selection: original[1]!.id });
    assert.ok(session);
    session.controller.selectTool('comment');
    session.controller.draw('comment', [{ x: 4, y: 3 }], 'Keep this on P');
    await session.controller.save();
    const sibling = await library.connect(library.snapshot().collections[1]!, undefined, 'Q');
    assert.ok(sibling);
    const unrelated = await f.versions(sibling);

    await library.disconnect(row);
    const changed = f.screen('Cart', 3);
    f.index.collections[0] = { ...row, screens: [changed, f.second] };
    const next = f.open();
    await next.refresh();
    const q = await next.connect(next.snapshot().collections[0]!, undefined, 'Q');
    assert.ok(q);
    assert.equal(q.name, 'Q');
    assert.notEqual(q.id, p.id);
    assert.notEqual(q.id, sibling.id);
    const saved = await f.versions(q);
    assert.deepEqual(saved.map(version => version.capture.captureDigest), [changed.digest, f.second.digest]);
    assert.notEqual(saved[1]!.id, original[1]!.id, 'even identical pixels have distinct feedback anchors');
    const writes = f.memory.writes();
    const reopened = f.open();
    await reopened.refresh();
    assert.equal(f.memory.writes(), writes);
    assert.deepEqual(reopened.snapshot().subscriptions, [
      { folderId: row.folderId, collectionId: 'sibling', projectId: sibling.id },
      { folderId: row.folderId, collectionId: row.id, projectId: q.id },
    ]);
    assert.deepEqual(await f.versions(p), original);
    assert.deepEqual(await f.versions(sibling), unrelated);
    const workspace = createBridgedWorkspace(f.records);
    const prior = await workspace.annotationSessionFor(p, { selection: original[1]!.id });
    const current = await workspace.annotationSessionFor(q, { selection: saved[1]!.id });
    assert.equal(prior?.controller.snapshot.editor.document.annotations[0]?.note, 'Keep this on P');
    assert.deepEqual(current?.controller.snapshot.editor.document.annotations, []);

    const connected = reopened.snapshot().collections[0]!;
    await reopened.disconnect(connected);
    assert.equal((await reopened.connect(connected, p.id))?.id, p.id);
    const resumed = await f.versions(p);
    assert.deepEqual(resumed.slice(0, 2), original);
    assert.equal(resumed[2]!.viewId, original[0]!.viewId);
    assert.deepEqual(await f.versions(q), saved);
  });

  it('keeps same-name creations distinct even with unchanged content and an unbound legacy project', async () => {
    const f = fixture();
    const library = f.open();
    await library.refresh();
    const row = library.snapshot().collections[0]!;
    const legacy = await registerProject(f.records, legacyId(row), row.title);
    const created = await library.connect(row);
    assert.ok(created);
    await library.disconnect(row);
    const repeated = await library.connect(row);
    assert.ok(repeated);
    assert.equal(new Set([legacy.id, created.id, repeated.id]).size, 3);
    assert.deepEqual(await f.versions(legacy), []);
  });

  it('reserves the destination before a competing window can create a losing project or import into the winner', async () => {
    const f = fixture();
    const winner = f.open();
    await winner.refresh();
    const row = winner.snapshot().collections[0]!;
    const p = await winner.connect(row, undefined, 'P');
    assert.ok(p);
    await winner.disconnect(row);
    const racing = f.open({ ...f.records, async putDocument(key, value, options) {
      if (key === subscriptions) await winner.connect(row, undefined, 'Q');
      return f.records.putDocument(key, value, options);
    } });
    await racing.refresh();
    const stale = racing.snapshot().collections[0]!;
    assert.equal(await racing.connect(stale, undefined, 'Losing project'), undefined);
    assert.equal(await racing.connect(stale, undefined, 'Retry'), undefined);
    await racing.refresh();
    const projects = await projectRegistry(f.records).list();
    assert.deepEqual(projects.map(project => project.name), ['P', 'Q']);
    assert.equal(racing.snapshot().subscriptions[0]?.projectId, projects[1]!.id);
    assert.equal((await f.versions(projects[1]!)).length, 2);
  });

  for (const lost of ['reservation', 'registration', 'confirmation', 'versions']) {
    it(`resumes the same new project on reopening after losing the ${lost} reply`, async () => {
      const f = fixture();
      const first = f.open();
      await first.refresh();
      const row = first.snapshot().collections[0]!;
      const p = await first.connect(row, undefined, 'P');
      assert.ok(p);
      const original = await f.versions(p);
      await first.disconnect(row);
      let reserved = false;
      const interrupted = f.open({ ...f.records, async putDocument(key, value, options) {
        const result = await f.records.putDocument(key, value, options);
        const stage = key === subscriptions ? (reserved ? 'confirmation' : 'reservation')
          : key.endsWith('/provisional-registry') ? 'registration' : 'versions';
        if (key === subscriptions) reserved = true;
        if (stage === lost) throw new DesignBridgeError('unknown');
        return result;
      } });
      await interrupted.refresh();
      assert.equal(await interrupted.connect(interrupted.snapshot().collections[0]!, undefined, 'Q'), undefined);
      assert.ok(interrupted.snapshot().problem);
      const reopened = f.open();
      await reopened.refresh();
      assert.equal(reopened.snapshot().problem, null);
      const projects = await projectRegistry(f.records).list();
      assert.deepEqual(projects.map(project => project.name), ['P', 'Q']);
      const q = projects[1]!;
      assert.deepEqual((await f.records.getDocument(subscriptions))?.value, {
        version: 1, items: [{ folderId: row.folderId, collectionId: row.id, projectId: q.id }],
      });
      assert.equal((await f.versions(q)).length, 2);
      assert.deepEqual(await f.versions(p), original);
      const writes = f.memory.writes();
      await reopened.refresh();
      assert.equal(f.memory.writes(), writes);
    });
  }

  it('does not publish a refresh to the old project if another window stops syncing during an image read', async () => {
    const f = fixture();
    const library = f.open();
    await library.refresh();
    const row = library.snapshot().collections[0]!;
    const p = await library.connect(row);
    assert.ok(p);
    const original = await f.versions(p);
    f.index.collections[0] = { ...row, screens: [f.screen('Cart', 3)] };
    const refreshing = f.open({ ...f.records, async putBlob(bytes, options) {
      await library.disconnect(row);
      return f.records.putBlob(bytes, options);
    } });
    await refreshing.refresh();
    assert.ok(refreshing.snapshot().problem);
    assert.deepEqual(library.snapshot().subscriptions, []);
    assert.deepEqual(await f.versions(p), original);
  });

  it('discovers without writing, saves on explicit connection and keeps the original anchors after two refreshes and a reopen', async () => {
    const f = fixture();
    const library = f.open();
    await library.choose();
    assert.equal(f.memory.writes(), 0);
    assert.equal(f.reads(), 0);
    const project = await library.connect(library.snapshot().collections[0]!);
    assert.ok(project);
    const versions = await f.versions(project);
    assert.equal(versions.length, 2);
    assert.equal(versions[0]!.capture.captureDigest, f.first.digest);
    assert.equal(versions[0]!.thumbnail?.digest, f.first.digest);
    const writes = f.memory.writes();
    const reopened = f.open();
    await reopened.refresh(); await reopened.refresh();
    assert.equal(f.memory.writes(), writes);
    assert.equal(f.reads(), 2, 'the application skips unchanged image reads');
    assert.equal(f.events.revision(project.id), 1);
    const newest = f.screen('Cart', 3, 'Second release');
    f.index.collections[0] = { ...f.index.collections[0]!, screens: [newest, f.second] };
    await reopened.refresh();
    const all = await f.versions(project);
    assert.deepEqual(all.slice(0, 2), versions);
    assert.equal(all.length, 3);
    assert.equal(all[2]!.viewId, versions[0]!.viewId);
    assert.equal(all[2]!.ordinal, 2);
    assert.equal(all[2]!.capture.captureDigest, newest.digest);
    assert.equal(f.events.revision(project.id), 2);
    await reopened.forget('local-a');
    assert.equal(reopened.snapshot().subscriptions.length, 0);
    const workspace = createBridgedWorkspace(f.records);
    const session = await workspace.annotationSessionFor(project, { selection: versions[0]!.id });
    assert.equal(session?.target.captureUrl, dataUrl(png(1)));
    assert.equal(session?.target.version, versions[0]!.id);
    assert.deepEqual(await f.versions(project), all);
  });

  it('binds to an explicit existing project among duplicate names, stops updates on request, and never copies from a stale collection', async () => {
    const f = fixture();
    const one = await registerProject(f.records, 'first', 'Storefront');
    const other = await registerProject(f.records, 'other', 'Storefront');
    const library = f.open();
    await library.refresh();
    const stale = library.snapshot().collections[0]!;
    await library.refresh();
    assert.equal(await library.connect(stale, other.id), undefined);
    const current = library.snapshot().collections[0]!;
    assert.equal((await library.connect(current, other.id))?.id, other.id);
    assert.equal((await f.versions(one)).length, 0);
    assert.equal((await f.versions(other)).length, 2);
    assert.equal((await projectRegistry(f.records).list()).length, 2);
    await library.disconnect(current);
    f.index.collections[0] = { ...current, screens: [f.screen('Home', 4)] };
    await f.open().refresh();
    assert.equal((await f.versions(other)).length, 2);
  });

  it('rejects changed bytes without exposing a partial build and reconciles one durable project on refresh', async () => {
    const f = fixture();
    const library = f.open();
    await library.refresh();
    f.files.set(f.second.id, png(7));
    const row = library.snapshot().collections[0]!;
    const result = await Promise.all([library.connect(row), library.connect(row)]);
    assert.deepEqual(result, [undefined, undefined]);
    assert.ok(library.snapshot().problem);
    const projects = await projectRegistry(f.records).list();
    assert.equal(projects.length, 1);
    assert.deepEqual(await f.versions(projects[0]!), []);
    f.files.set(f.second.id, png(2));
    await library.refresh();
    assert.equal(library.snapshot().problem, null);
    assert.equal((await f.versions(projects[0]!)).length, 2);
    assert.equal((await projectRegistry(f.records).list()).length, 1);
  });
});
