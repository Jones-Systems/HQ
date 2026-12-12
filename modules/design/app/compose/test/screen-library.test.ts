import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import type { BuildScreen, ScreenCollection, ScreenLibraryParams, ScreenLibraryTransport, ScreenLibraryValues, SourceResult } from '@hq/contracts/catalog';
import { ProjectContentRepository } from '../../../projects/src/repository.ts';
import { systemClock, type ProjectRecord } from '../../../projects/src/contract.ts';
import { createProjectsStorage } from '../../storage/index.ts';
import { createBridgeWorkspaceDocuments } from '../bridge-documents.ts';
import { createBridgedWorkspace } from '../bridged-workspace.ts';
import { createProjectContentEvents } from '../content-events.ts';
import { createScreenLibrary } from '../screen-library.ts';
import { projectRegistry, registerProject } from '../screen-versions.ts';
import { createMemoryTransport } from '../sample/memory-transport.ts';
import { dataUrl, digestOf, png } from './content-fixtures.ts';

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
  const open = () => createScreenLibrary(source, records, events);
  const versions = async (project: ProjectRecord) => {
    const result = await content.load(project.id);
    assert.equal(result.status, 'ok');
    return result.content.versions;
  };
  return { screen, events, versions, records, files, memory, index, first, second, open, reads: () => reads };
}

describe('screen folders and saved project versions', () => {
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
