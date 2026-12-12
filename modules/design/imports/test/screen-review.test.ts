import assert from 'node:assert/strict';
import { test } from 'node:test';
import { projectId } from '../src/contract.ts';
import { createImportsController, deriveStep } from '../src/controller.ts';
import { editImportedRecord, listImports, listRecords } from '../src/importer.ts';
import { items, png, PROJECT, setup, source } from './fixtures.ts';

const screens = (seed = 0) => {
  const home = items(seed)[0]!;
  return source(seed, { items: [home, {
    ...home, key: 'Detail.webp', title: 'Detail', provenance: { originalName: 'Detail.webp', note: 'Converted from WebP' },
    payload: { kind: 'png', bytes: png(640, 480, seed + 1) },
  }] });
};

test('only included screens reach the manifest, blobs and records, with one pick and one commit', async () => {
  const { deps, storage } = setup();
  let picks = 0;
  let previews = 0;
  const controller = createImportsController(deps, PROJECT, { pickSource: async () => { picks++; return screens(); } }, {
    preview: async () => ++previews === 1 ? 'https://example.invalid/remote.png' : 'data:image/png;base64,AA==',
  });
  await controller.choose();
  assert.deepEqual(controller.getState().screens.map(({ key, width, height, preview }) => [key, width, height, preview]), [
    ['screens/home.png', 390, 844, null], ['Detail.webp', 640, 480, 'data:image/png;base64,AA=='],
  ]);
  await controller.setIncluded(null, false);
  assert.equal(controller.getState().summary?.canApply, false);
  await controller.apply();
  assert.equal(storage.commitCalls, 0);
  const reviewing = controller.setIncluded('Detail.webp', true);
  assert.equal(controller.getState().busyAction, 'review');
  await controller.apply();
  assert.equal(storage.commitCalls, 0);
  await reviewing;
  assert.deepEqual(controller.getState().summary?.rows.map((row) => row.key), ['Detail.webp']);
  await Promise.all([controller.apply(), controller.apply()]);
  assert.deepEqual([picks, previews, storage.commitCalls], [1, 2, 1]);
  const [record] = await listRecords(deps, PROJECT);
  assert.equal(record?.provenance.originalName, 'Detail.webp');
  assert.equal(record?.provenance.note, 'Converted from WebP');
  assert.deepEqual(controller.getState().applied?.firstScreen, { viewId: record?.viewId, versionId: record?.versionId });
  assert.equal(controller.getState().outcome?.title, 'Imported 1 screen');
  assert.deepEqual(controller.getState().screens.map((screen) => screen.key), ['Detail.webp']);
  assert.equal((await storage.listBlobs('workspace')).length, 1);
  assert.deepEqual((await listImports(deps))[0]?.manifest.records.map((row) => row.itemKey), ['Detail.webp']);
  assert.equal(JSON.stringify(storage.committedOps).includes('screens/home.png'), false);

  controller.reset();
  assert.deepEqual(controller.getState().screens, []);
  await controller.choose();
  await controller.setIncluded('screens/home.png', false);
  assert.equal(controller.getState().summary?.canApply, false, 'only an unchanged screen remains');
  await controller.apply();
  assert.equal(storage.commitCalls, 1);
  await controller.setIncluded(null, true);
  assert.equal(controller.getState().summary?.canApply, true);
});

test('replanning failures discard the old write plan and preserve the selection for correction', async () => {
  const { deps, storage } = setup();
  const controller = createImportsController(deps, PROJECT, { pickSource: async () => screens() });
  await controller.choose();
  const read = storage.readEvents.bind(storage);
  storage.readEvents = async () => { throw new Error('Unavailable'); };
  await controller.setIncluded('Detail.webp', false);
  assert.equal(controller.getState().outcome?.where, 'review');
  assert.equal(controller.getState().summary?.canApply, false);
  await controller.apply();
  assert.equal(storage.commitCalls, 0);
  storage.readEvents = read;
  await controller.setIncluded('Detail.webp', true);
  await controller.apply();
  assert.equal(controller.getState().applied?.counts.items, 2);
});

test('rapid toggles discard an obsolete read failure and never expose a stale plan', async () => {
  const { deps, storage } = setup();
  const controller = createImportsController(deps, PROJECT, { pickSource: async () => screens() });
  await controller.choose();
  const read = storage.readEvents.bind(storage);
  let reads = 0;
  storage.readEvents = async (...args) => {
    if (++reads === 1) throw new Error('Obsolete selection');
    return read(...args);
  };
  const changes = [
    controller.setIncluded('screens/home.png', false),
    controller.setIncluded('Detail.webp', false),
    controller.setIncluded('screens/home.png', true),
  ];
  await controller.apply();
  assert.equal(storage.commitCalls, 0);
  await Promise.all(changes);
  assert.equal(reads, 2);
  assert.equal(controller.getState().outcome, null);
  assert.deepEqual(controller.getState().summary?.rows.map((row) => row.key), ['screens/home.png']);
  await controller.apply();
  assert.deepEqual((await listRecords(deps, PROJECT)).map((record) => record.itemKey), ['screens/home.png']);
});

test('local conversion cannot replace a missing picker capability', async () => {
  const { deps, storage } = setup();
  let converted = false;
  const controller = createImportsController(deps, PROJECT, {
    convertImages: async () => { converted = true; return screens(); },
  });
  await controller.choose([new File(['synthetic'], 'still.jpg')]);
  assert.equal(converted, false);
  assert.equal(controller.getState().canPick, false);
  assert.equal(controller.getState().summary, null);
  assert.equal(storage.commitCalls, 0);
});

test('an unconfirmed write cannot be replaced by changing screens, dismissal, a new picker, or another write', async () => {
  const { deps, storage } = setup();
  let picks = 0;
  const controller = createImportsController(deps, PROJECT, { pickSource: async () => { picks++; return screens(); } });
  await controller.choose();
  const commit = storage.commit.bind(storage);
  storage.commit = async (ops) => { await commit(ops); throw new Error('Lost reply'); };
  await controller.apply();
  const pending = controller.getState();
  assert.equal(pending.outcome?.tone, 'unknown');
  controller.dismissOutcome();
  controller.reset();
  await controller.setIncluded(null, false);
  await controller.choose();
  await controller.apply();
  await controller.undo(pending.outcome!.importId!);
  await controller.exportNow();
  assert.equal(controller.getState(), pending);
  await controller.check();
  assert.equal(deriveStep(controller.getState()), 'done');
  assert.ok(controller.getState().applied?.firstScreen);
  assert.deepEqual([picks, storage.commitCalls], [1, 1]);
});

test('a current access check gates both selection and apply, and held export never prepares a bundle', async () => {
  const { deps, storage } = setup();
  let available = false;
  let picks = 0;
  const controller = createImportsController(deps, PROJECT, { pickSource: async () => { picks++; return screens(); } }, {
    checkAccess: async () => { if (!available) throw new Error('Imports unavailable'); }, exportHeld: true,
  });
  await controller.choose();
  assert.equal(picks, 0);
  available = true;
  await controller.choose();
  available = false;
  await controller.apply();
  assert.equal(controller.getState().outcome?.tone, 'danger');
  assert.equal(controller.getState().outcome?.checkable, undefined);
  assert.equal(storage.commitCalls, 0);
  assert.equal(await controller.exportNow(), null);
  assert.equal(controller.getState().lastExport, null);
  available = true;
  await controller.apply();
  assert.deepEqual([picks, storage.commitCalls], [1, 1]);
});

test('history, conflicts, undo and resolution stay within one project on a shared store', async () => {
  const { deps, storage, clock } = setup();
  let seed = 0;
  const a = createImportsController(deps, PROJECT, { pickSource: async () => screens(seed) });
  await a.choose();
  await a.apply();
  const record = (await listRecords(deps, PROJECT))[0]!;
  await editImportedRecord(deps, record.recordId, { notes: 'Local edit' });
  seed++;
  clock.tick();
  await a.choose();
  await a.apply();
  const id = a.getState().applied!.importId;
  assert.equal(a.getState().conflicts.length, 1);
  const b = createImportsController(deps, projectId('second-project'));
  await b.refresh();
  assert.deepEqual(b.getState().history, []);
  assert.deepEqual(b.getState().conflicts, []);
  const before = storage.commitCalls;
  await b.undo(id);
  await b.resolve(record.recordId, 'take-incoming');
  assert.equal(storage.commitCalls, before);
});

test('a conflicting version becomes a Projects destination only after taking the incoming screen', async () => {
  const { deps, clock } = setup();
  let seed = 0;
  const controller = createImportsController(deps, PROJECT, {
    pickSource: async () => source(seed, { items: [items(seed)[0]!] }),
  });
  await controller.choose();
  await controller.apply();
  const previous = (await listRecords(deps, PROJECT))[0]!;
  await editImportedRecord(deps, previous.recordId, { notes: 'Local edit' });
  clock.tick();
  seed++;
  await controller.choose();
  await controller.apply();
  assert.equal(controller.getState().applied?.counts.conflicts, 1);
  assert.equal(controller.getState().applied?.firstScreen, undefined);
  await controller.resolve(previous.recordId, 'take-incoming');
  const current = (await listRecords(deps, PROJECT))[0]!;
  assert.notEqual(current.versionId, previous.versionId);
  assert.deepEqual(controller.getState().applied?.firstScreen, { viewId: current.viewId, versionId: current.versionId });
});
