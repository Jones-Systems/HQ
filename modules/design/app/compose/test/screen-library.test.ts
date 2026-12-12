import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import type { BuildScreen, ScreenCollection, ScreenLibraryParams, ScreenLibraryTransport, ScreenLibraryValues, ScreenReleaseResult, SourceResult } from '@hq/contracts/catalog';
import { summarize } from '../../../projects/src/content.ts';
import { ProjectContentRepository } from '../../../projects/src/repository.ts';
import { systemClock, type ProjectRecord } from '../../../projects/src/contract.ts';
import { createProjectsStorage } from '../../storage/index.ts';
import { createBridgeWorkspaceDocuments, DesignBridgeError } from '../bridge-documents.ts';
import { createBridgedWorkspace } from '../bridged-workspace.ts';
import { createProjectContentEvents } from '../content-events.ts';
import { screenTarget, walkthroughs } from '../screen-actions.ts';
import { createScreenLibrary } from '../screen-library.ts';
import { folderCover, projectRegistry, registerProject } from '../screen-versions.ts';
import { createMemoryTransport } from '../sample/memory-transport.ts';
import { dataUrl, digestOf, png } from './content-fixtures.ts';

const subscriptions = 'design/projects/screen-subscriptions';
const orderPrefix = 'design/projects/screen-order/';
const legacyId = (row: ScreenCollection) => 'project-' + digestOf(Buffer.from(JSON.stringify([row.folderId, row.id]))).slice(7);

function fixture({ oneCollectionPerScan = false } = {}) {
  const memory = createMemoryTransport();
  const records = createBridgeWorkspaceDocuments(memory.transport);
  const content = new ProjectContentRepository(createProjectsStorage(records), systemClock);
  const events = createProjectContentEvents();
  const files = new Map<string, Uint8Array>();
  function screen(key: string, seed: number, build = 'First release', id = key): BuildScreen {
    const bytes = png(seed);
    files.set(id, bytes);
    return { id, key, title: key, route: '/' + key, build, revision: 'r' + seed, width: 32, height: 20, bytes: bytes.length, digest: digestOf(bytes) };
  }
  function release(key: string, seed: number, buildId: string): BuildScreen {
    return { ...screen(key, seed, 'Review', key + '-' + buildId), buildId, revision: 'same-revision', viewport: { w: 32, h: 20, dpr: 1 } };
  }
  const runs = new Map<string, { key: string; run: number }>();
  function named(key: string, run: number, seed = run): BuildScreen {
    const group = digestOf(Buffer.from('ci-' + run)).slice(7);
    const id = 'studio-screen-' + digestOf(Buffer.from(group + key)).slice(7);
    runs.set(id, { key, run });
    return { ...screen(key, seed, 'Review', id), buildId: 'studio-build-' + group, revision: 'same', release: true };
  }
  const first = screen('Cart', 1);
  const second = screen('Checkout', 2);
  const collection: ScreenCollection = { folderId: 'local-a', id: 'shop', title: 'Storefront', screens: [first, second] };
  const index = { folders: [{ id: 'local-a', label: 'Folder 1', state: 'ready' }], collections: [collection] };
  let reads = 0;
  const scans: string[][] = [];
  const source: ScreenLibraryTransport = {
    async call<R extends keyof ScreenLibraryParams>(route: R, params: ScreenLibraryParams[R]): Promise<SourceResult<ScreenLibraryValues[R]>> {
      if (route === 'studio.list') {
        const preferred = (params as ScreenLibraryParams['studio.list']).preferred ?? [];
        scans.push([...preferred]);
        if (oneCollectionPerScan) {
          const row = index.collections.find(item => item.id === preferred[0]) ?? index.collections[0];
          const value = { ...index, collections: row ? [row] : [] };
          return { ok: true, value: structuredClone(value) as unknown as ScreenLibraryValues[R] };
        }
      }
      if (route === 'studio.image') {
        reads++;
        const value = files.get((params as ScreenLibraryParams['studio.image']).id);
        if (!value) return { ok: false, kind: 'stale' };
        return { ok: true, value: value as ScreenLibraryValues[R] };
      }
      if (route === 'studio.order') {
        const value = (params as ScreenLibraryParams['studio.order']).screens.map(({ id, saved }): ScreenReleaseResult => {
          const current = runs.get(id)!;
          const previous = saved && runs.get(saved.id);
          const comparison = previous && previous.key === current.key && saved?.order === 'ci-' + previous.run
            ? (current.run === previous.run ? 0 : current.run < previous.run ? -1 : 1) : null;
          return { id, order: 'ci-' + current.run, comparison };
        });
        return { ok: true, value: value as unknown as ScreenLibraryValues[R] };
      }
      if (route === 'studio.forget') { index.collections.length = 0; index.folders.length = 0; }
      return { ok: true, value: structuredClone(index) as unknown as ScreenLibraryValues[R] };
    },
  };
  const open = (storage = records) => createScreenLibrary(source, storage, events);
  const load = async (project: ProjectRecord) => {
    const result = await content.load(project.id);
    assert.equal(result.status, 'ok');
    return result.content;
  };
  const versions = async (project: ProjectRecord) => (await load(project)).versions;
  return { screen, release, named, scans, events, load, versions, records, files, memory, index, first, second, open, reads: () => reads };
}

describe('screen folders and saved project versions', () => {
  it('rechecks the same subscription once when a release retires between listing and reading its bytes', async () => {
    const f = fixture();
    const one = f.named('Cart', 1);
    const row = { ...f.index.collections[0]!, screens: [one] };
    f.index.collections[0] = row;
    const library = f.open();
    await library.choose();
    const project = await library.connect(library.snapshot().collections[0]!);
    assert.ok(project);
    const old = await f.load(project);
    const two = f.named('Cart', 2), three = f.named('Cart', 3);
    f.index.collections[0] = { ...row, screens: [one, two, three] };
    f.files.delete(two.id);
    const get = f.files.get.bind(f.files);
    f.files.get = id => {
      if (id === two.id) f.index.collections[0] = { ...row, screens: [one, three] };
      return get(id);
    };
    await library.refresh();
    assert.equal(f.scans.length, 2);
    assert.equal(f.reads(), 3);
    assert.equal(library.snapshot().problem, null);
    assert.equal(library.snapshot().added, 1);
    const latest = await f.load(project);
    assert.deepEqual(latest.versions[0], old.versions[0]);
    assert.equal(latest.versions.length, 2);
    assert.equal(latest.versions[1]!.capture.captureDigest, three.digest);
    assert.equal(f.events.revision(project.id), 2);
  });

  it('stops after one rescan and never moves a subscription to a replacement collection', async () => {
    const f = fixture();
    const library = f.open();
    await library.choose();
    const project = await library.connect(library.snapshot().collections[0]!);
    assert.ok(project);
    const writes = f.memory.writes();
    const row = f.index.collections[0]!;
    const next = f.screen('Cart', 3, 'Third release', 'release-3');
    f.index.collections[0] = { ...row, screens: [...row.screens, next] };
    f.files.delete(next.id);
    await library.refresh();
    assert.equal(f.scans.length, 2);
    assert.ok(library.snapshot().problem);
    assert.equal(f.memory.writes(), writes);
    const get = f.files.get.bind(f.files);
    f.files.get = id => {
      if (id === next.id) f.index.collections[0] = { ...row, id: 'another-shop', screens: [f.screen('Cart', 4)] };
      return get(id);
    };
    await library.refresh();
    assert.equal(f.scans.length, 4);
    assert.equal(library.snapshot().collections[0]!.id, 'another-shop');
    assert.ok(library.snapshot().problem);
    assert.equal(f.memory.writes(), writes);
    const paused = library.snapshot().subscriptions[0]!;
    await library.disconnect(paused);
    assert.equal(library.snapshot().subscriptions.length, 0);
    assert.equal((await f.versions(project)).length, 2);
  });

  it('rotates priority across subscribed collections and drops a stopped source from the very next scan', async () => {
    const f = fixture();
    const a = 'studio-project-' + 'a'.repeat(64), b = 'studio-project-' + 'b'.repeat(64);
    const row = f.index.collections[0]!;
    f.index.collections.splice(0, 1, { ...row, id: a }, { ...row, id: b, screens: [f.screen('New', 4)] });
    const library = f.open();
    await library.choose();
    for (const item of library.snapshot().collections) assert.ok(await library.connect(item));
    await library.refresh();
    await library.refresh();
    assert.deepEqual(f.scans, [[a, b], [b, a]]);
    await library.disconnect(library.snapshot().collections[0]!);
    await f.open().refresh();
    assert.deepEqual(f.scans.at(-1), [b]);
  });

  it('retries A after its release retires and gives B the next refresh when the reader can serve only one', async () => {
    const f = fixture({ oneCollectionPerScan: true });
    const a = 'studio-project-' + 'a'.repeat(64), b = 'studio-project-' + 'b'.repeat(64);
    const row = f.index.collections[0]!;
    const cart = { ...row, id: a, screens: [f.named('Cart', 1)] };
    const shop = { ...row, id: b, screens: [f.named('Shop', 1)] };
    f.index.collections.splice(0, 1, shop, cart);
    const library = f.open();
    await library.choose();
    const [first, second] = library.snapshot().collections;
    const shopProject = await library.connect(first!);
    const cartProject = await library.connect(second!);
    assert.ok(shopProject && cartProject);
    await library.refresh();

    const retired = f.named('Cart', 2), latest = f.named('Cart', 3), next = f.named('Shop', 4);
    f.index.collections[0] = { ...shop, screens: [next] };
    f.index.collections[1] = { ...cart, screens: [retired] };
    f.files.delete(retired.id);
    const get = f.files.get.bind(f.files);
    f.files.get = id => {
      if (id === retired.id) f.index.collections[1] = { ...cart, screens: [latest] };
      return get(id);
    };
    await library.refresh();
    assert.deepEqual(f.scans, [[b, a], [a, b], [a, b]]);
    assert.equal(library.snapshot().problem, null);
    assert.equal(library.snapshot().added, 1);
    assert.equal((await f.versions(cartProject)).at(-1)?.capture.captureDigest, latest.digest);
    assert.equal((await f.versions(shopProject)).length, 1);

    await library.refresh();
    assert.deepEqual(f.scans, [[b, a], [a, b], [a, b], [b, a]]);
    assert.equal(library.snapshot().problem, null);
    assert.equal(library.snapshot().added, 1);
    assert.equal((await f.versions(shopProject)).at(-1)?.capture.captureDigest, next.digest);
    assert.equal(f.reads(), 5);
  });

  it('keeps independent release heads through partial scans, corrections and a restart with no overlap', async () => {
    const f = fixture();
    const cart = f.named('Cart', 2), checkout = f.named('Checkout', 10);
    const row = { ...f.index.collections[0]!, screens: [cart, checkout] };
    f.index.collections[0] = row;
    const library = f.open();
    await library.refresh();
    const project = await library.connect(library.snapshot().collections[0]!);
    assert.ok(project);
    const original = await f.load(project);
    const pin = walkthroughs(screenTarget(project, original, original.versions[1]!.id)!, [], 'pin')[0]!.flow;
    f.index.folders[0]!.state = 'partial';
    const middle = f.named('Cart', 5);
    f.index.collections[0] = { ...row, screens: [f.named('Cart', 1), middle, f.named('Checkout', 5)] };
    const reopened = f.open();
    await reopened.refresh();
    assert.equal(reopened.snapshot().problem, null);
    assert.equal(reopened.snapshot().added, 1);
    assert.equal(f.reads(), 3);
    assert.equal(reopened.snapshot().covers.get(row.id)?.digest, middle.digest);
    const correction = f.named('Cart', 5, 50);
    f.index.collections[0] = { ...row, screens: [correction] };
    await reopened.refresh();
    assert.equal(reopened.snapshot().added, 1);
    const later = f.named('Checkout', 11);
    f.index.collections[0] = { ...row, screens: [f.named('Cart', 4), f.named('Checkout', 8), later] };
    await f.open().refresh();
    const current = await f.load(project);
    assert.deepEqual(current.versions.slice(0, 2), original.versions);
    assert.deepEqual(current.versions.slice(2).map(v => v.capture.captureDigest), [middle.digest, correction.digest, later.digest]);
    assert.equal(f.reads(), 5);
    const target = screenTarget(project, current, original.versions[1]!.id)!;
    assert.equal(walkthroughs(target, [pin], 'saved')[0]!.flow.screens[0]!.captureDigest, cart.digest);
    assert.equal(walkthroughs(target, [], 'quick')[0]!.flow.screens[0]!.captureDigest, correction.digest);
    const writes = f.memory.writes();
    await f.open().refresh();
    assert.equal(f.memory.writes(), writes);
    assert.equal(f.reads(), 5);
  });

  it('requires a visible legacy anchor before backfilling order and rejects a substituted release or handle', async () => {
    const f = fixture();
    const head = f.named('Cart', 10);
    const row = { ...f.index.collections[0]!, screens: [{ ...head, release: undefined }] };
    f.index.collections[0] = row;
    const library = f.open();
    await library.refresh();
    const project = await library.connect(library.snapshot().collections[0]!);
    assert.ok(project);
    const saved = await f.versions(project);
    assert.deepEqual(await f.records.listDocuments(orderPrefix), []);
    const late = f.named('Cart', 2);
    f.index.collections[0] = { ...row, screens: [late] };
    await library.refresh();
    assert.match(library.snapshot().problem!, /Restore the last saved build/);
    f.index.collections[0] = { ...row, screens: [head] };
    await library.refresh();
    assert.equal(library.snapshot().problem, null);
    assert.equal(f.events.revision(project.id), 1);
    const [key] = await f.records.listDocuments(orderPrefix);
    const doc = await f.records.getDocument(key!);
    assert.ok(doc);
    const order = doc.value as { items: { versionId: string; id: string; order: string }[] };
    const earlier = f.named('Cart', 1);
    f.index.collections[0] = { ...row, screens: [late] };
    for (const item of [{ ...order.items[0]!, order: 'ci-1' }, { ...order.items[0]!, order: 'ci-1', id: earlier.id }]) {
      await f.records.putDocument(key!, { ...order, items: [item] });
      await library.refresh();
      assert.match(library.snapshot().problem!, /Restore the last saved build/);
      assert.deepEqual(await f.versions(project), saved);
      assert.equal(f.reads(), 1);
    }
    f.index.collections[0] = { ...row, screens: [head] };
    await library.refresh();
    f.index.collections[0] = { ...row, screens: [f.named('Cart', 11)] };
    await f.open().refresh();
    assert.equal((await f.versions(project)).length, 2);
  });

  it('uses only committed heads after losing the order or project reply, even when the source rotates again', async () => {
    const f = fixture();
    const row = { ...f.index.collections[0]!, screens: [f.named('Cart', 2)] };
    f.index.collections[0] = row;
    const initial = f.open();
    await initial.refresh();
    const project = await initial.connect(initial.snapshot().collections[0]!);
    assert.ok(project);
    const interrupted = (match: string) => f.open({ ...f.records, async putDocument(key, value, options) {
      const result = await f.records.putDocument(key, value, options);
      if (key.includes(match)) throw new DesignBridgeError('unknown');
      return result;
    } });
    f.index.collections[0] = { ...row, screens: [f.named('Cart', 10)] };
    await interrupted(orderPrefix).refresh();
    assert.equal((await f.versions(project)).length, 1);
    const middle = f.named('Cart', 5);
    f.index.collections[0] = { ...row, screens: [middle] };
    await interrupted('/content/').refresh();
    assert.equal((await f.versions(project)).at(-1)?.capture.captureDigest, middle.digest);
    const later = f.named('Cart', 7);
    f.index.collections[0] = { ...row, screens: [f.named('Cart', 4), later] };
    const reopened = f.open();
    await reopened.refresh();
    assert.equal(reopened.snapshot().problem, null);
    assert.equal(reopened.snapshot().added, 1);
    assert.deepEqual((await f.versions(project)).map(version => version.capture.captureDigest),
      [row.screens[0]!.digest, middle.digest, later.digest]);
  });

  it('isolates the record by destination and holds an unreadable order without rewriting it or the project', async () => {
    const f = fixture();
    const row = { ...f.index.collections[0]!, screens: [f.named('Cart', 10)] };
    f.index.collections[0] = row;
    const library = f.open();
    await library.refresh();
    const connected = library.snapshot().collections[0]!;
    const first = await library.connect(connected);
    assert.ok(first);
    const [key] = await f.records.listDocuments(orderPrefix);
    await f.records.putDocument(key!, { version: 2, items: [] });
    f.index.collections[0] = { ...row, screens: [f.named('Cart', 3)] };
    const writes = f.memory.writes();
    await library.refresh();
    assert.match(library.snapshot().problem!, /stop syncing and add the collection to a new project/);
    assert.equal(f.memory.writes(), writes);
    assert.equal(f.reads(), 1);
    const current = library.snapshot().collections[0]!;
    await library.disconnect(current);
    const second = await library.connect(current);
    assert.ok(second);
    assert.notEqual(first.id, second.id);
    assert.equal((await f.records.listDocuments(orderPrefix)).length, 2);
    assert.deepEqual((await f.records.getDocument(key!))?.value, { version: 2, items: [] });
    assert.equal((await f.versions(first))[0]!.capture.captureDigest, row.screens[0]!.digest);
    assert.equal((await f.versions(second))[0]!.capture.captureDigest, current.screens[0]!.digest);
  });

  it('retains the winning proposal when a second window prepares against the same project revision', async () => {
    const f = fixture();
    const row = { ...f.index.collections[0]!, screens: [f.named('Cart', 2)] };
    f.index.collections[0] = row;
    const initial = f.open();
    await initial.refresh();
    const project = await initial.connect(initial.snapshot().collections[0]!);
    assert.ok(project);
    let attempts = 0;
    const losing = f.open({ ...f.records, async putDocument(key, value, options) {
      if (key.includes('/content/')) {
        attempts++;
        if (attempts === 1) throw new DesignBridgeError('unavailable');
      }
      return f.records.putDocument(key, value, options);
    } });
    const winning = f.open({ ...f.records, async putDocument(key, value, options) {
      if (key.includes('/content/')) {
        f.index.collections[0] = { ...row, screens: [f.named('Cart', 12)] };
        await losing.refresh();
      }
      return f.records.putDocument(key, value, options);
    } });
    const winner = f.named('Cart', 10);
    f.index.collections[0] = { ...row, screens: [winner] };
    await winning.refresh();
    assert.equal(attempts, 1, 'The interrupted window must wait for an explicit refresh');
    assert.ok(losing.snapshot().problem);
    assert.equal(winning.snapshot().added, 1);
    assert.deepEqual((await f.versions(project)).map(version => version.capture.captureDigest),
      [row.screens[0]!.digest, winner.digest]);
    const later = f.named('Cart', 11);
    f.index.collections[0] = { ...row, screens: [f.named('Cart', 8), later] };
    await losing.refresh();
    assert.equal(attempts, 2, 'One new write after the interrupted window reconnects');
    assert.equal(losing.snapshot().problem, null);
    assert.equal(losing.snapshot().added, 1);
    assert.deepEqual((await f.versions(project)).map(version => version.capture.captureDigest),
      [row.screens[0]!.digest, winner.digest, later.digest]);
  });

  it('rechecks the subscription after preparing the order and resumes the same proposal on explicit reconnect', async () => {
    const f = fixture();
    const row = { ...f.index.collections[0]!, screens: [f.named('Cart', 2)] };
    f.index.collections[0] = row;
    const initial = f.open();
    await initial.refresh();
    const connected = initial.snapshot().collections[0]!;
    const project = await initial.connect(connected);
    assert.ok(project);
    const next = f.named('Cart', 10);
    f.index.collections[0] = { ...row, screens: [next] };
    const racing = f.open({ ...f.records, async putDocument(key, value, options) {
      const written = await f.records.putDocument(key, value, options);
      if (key.startsWith(orderPrefix)) await initial.disconnect(connected);
      return written;
    } });
    await racing.refresh();
    assert.ok(racing.snapshot().problem);
    assert.equal((await f.versions(project)).length, 1);
    const [key] = await f.records.listDocuments(orderPrefix);
    const prepared = await f.records.getDocument(key!);
    await initial.refresh();
    await initial.connect(initial.snapshot().collections[0]!, project.id);
    assert.deepEqual(await f.records.getDocument(key!), prepared);
    assert.deepEqual((await f.versions(project)).map(v => v.capture.captureDigest), [row.screens[0]!.digest, next.digest]);
  });

  it('keeps ci-10 ahead of late ci-2 in Projects, the folder cover and Play, then advances without moving a saved pin', async () => {
    const f = fixture();
    const cart = f.release('Cart', 10, 'group-a'), checkout = f.release('Checkout', 11, 'group-a');
    const row = { ...f.index.collections[0]!, screens: [cart, checkout] };
    f.index.collections[0] = row;
    const library = f.open();
    await library.refresh();
    const project = await library.connect(library.snapshot().collections[0]!);
    assert.ok(project);
    const original = await f.load(project);
    const [first, second] = original.versions;
    const pinned = walkthroughs(screenTarget(project, original, second!.id)!, [], 'pinned')[0]!.flow;
    const writes = f.memory.writes();
    const late = [f.release('Cart', 2, 'group-z'), f.release('Checkout', 3, 'group-z')];
    f.index.collections[0] = { ...row, screens: [...late, cart, checkout] };
    const reopened = f.open();
    await reopened.refresh();
    await reopened.refresh();
    assert.equal(reopened.snapshot().added, 0);
    assert.equal(reopened.snapshot().problem, null);
    assert.equal(f.memory.writes(), writes);
    assert.equal(f.reads(), 2);
    assert.equal(f.events.revision(project.id), 1);
    assert.equal(folderCover(reopened.snapshot().collections[0]!)?.id, cart.id);
    assert.equal(reopened.snapshot().covers.get(row.id)?.digest, cart.digest);
    const unchanged = await f.load(project);
    assert.deepEqual(unchanged, original);
    assert.equal(summarize(unchanged).cover?.digest, checkout.digest);
    const quick = walkthroughs(screenTarget(project, unchanged, second!.id)!, [], 'quick')[0]!;
    assert.deepEqual(quick.flow.screens.map(step => step.versionId), [first!.id, second!.id]);

    const next = f.release('Cart', 12, 'group-b');
    f.index.collections[0] = { ...row, screens: [...late, cart, checkout, next] };
    await reopened.refresh();
    assert.equal(reopened.snapshot().added, 1);
    const advanced = await f.load(project);
    assert.deepEqual(advanced.versions.slice(0, 2), original.versions);
    assert.equal(advanced.versions[2]?.ordinal, 2);
    assert.equal(summarize(advanced).cover?.digest, next.digest);
    const target = screenTarget(project, advanced, second!.id)!;
    assert.equal(walkthroughs(target, [], 'new')[0]?.flow.screens[0]?.captureDigest, next.digest);
    const saved = walkthroughs(target, [pinned], 'other')[0]!;
    assert.equal(saved.saved, true);
    assert.equal(saved.flow.screens[0]?.captureDigest, cart.digest);
  });

  it('anchors each view separately when an arriving build advances one screen and predates another', async () => {
    const f = fixture();
    const early = f.release('Cart', 1, 'early'), recent = f.release('Checkout', 10, 'recent');
    const row = { ...f.index.collections[0]!, screens: [early, recent] };
    f.index.collections[0] = row;
    const library = f.open();
    await library.refresh();
    const project = await library.connect(library.snapshot().collections[0]!);
    assert.ok(project);
    const newer = f.release('Cart', 2, 'middle'), older = f.release('Checkout', 3, 'middle');
    f.index.collections[0] = { ...row, screens: [early, newer, older, recent] };
    await library.refresh();
    assert.deepEqual((await f.versions(project)).map(item => item.capture.captureDigest), [early.digest, recent.digest, newer.digest]);
    assert.equal(library.snapshot().covers.get(row.id)?.digest, recent.digest);
    assert.equal(f.reads(), 3);
  });

  it('holds an unplaced release across offline and partial scans, then accepts corrected pixels at the saved slot', async () => {
    const f = fixture();
    const early = f.release('Cart', 1, 'early'), head = f.release('Cart', 10, 'saved');
    const row = { ...f.index.collections[0]!, screens: [early, head] };
    f.index.collections[0] = row;
    const library = f.open();
    await library.refresh();
    const project = await library.connect(library.snapshot().collections[0]!);
    assert.ok(project);
    const original = await f.versions(project);
    const writes = f.memory.writes();
    f.index.collections.length = 0;
    f.index.folders[0]!.state = 'unavailable';
    f.files.delete(head.id);
    const reopened = f.open();
    await reopened.refresh();
    assert.deepEqual(await f.versions(project), original);
    const late = f.release('Cart', 2, 'late');
    for (const state of ['partial', 'ready']) {
      f.index.collections[0] = { ...row, screens: state === 'partial' ? [early, late] : [late] };
      f.index.folders[0]!.state = state;
      await reopened.refresh();
      assert.ok(reopened.snapshot().problem);
      assert.equal(reopened.snapshot().added, 0);
      assert.deepEqual(await reopened.preview(reopened.snapshot().covers.get(row.id)!), png(10));
    }
    assert.equal(f.reads(), 2);
    assert.equal(f.memory.writes(), writes);
    const pixels = png(20);
    const corrected = { ...head, digest: digestOf(pixels), bytes: pixels.length, route: '/updated' };
    f.files.set(head.id, pixels);
    f.index.collections[0] = { ...row, screens: [early, late, corrected] };
    await reopened.refresh();
    assert.equal(reopened.snapshot().problem, null);
    assert.equal(reopened.snapshot().added, 1);
    assert.equal(reopened.snapshot().covers.get(row.id)?.digest, corrected.digest);
    const saved = await f.versions(project);
    assert.deepEqual(saved.slice(0, 2), original);
    assert.equal(saved[2]?.capture.captureDigest, corrected.digest);
    assert.deepEqual(await f.records.getBlob(head.digest), png(10));
  });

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
    assert.equal(library.snapshot().covers.has(row.id), false);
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
    const newest = f.screen('Cart', 3, 'Second release', 'next-cart');
    f.index.collections[0] = { ...f.index.collections[0]!, screens: [newest, f.second] };
    await reopened.refresh();
    assert.ok(reopened.snapshot().problem);
    assert.deepEqual(await f.versions(project), versions);
    assert.equal(f.memory.writes(), writes);
    f.index.collections[0] = { ...f.index.collections[0]!, screens: [f.first, f.second, newest] };
    await reopened.refresh();
    assert.equal(reopened.snapshot().problem, null);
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
