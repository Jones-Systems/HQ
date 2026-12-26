import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it, type TestContext } from 'node:test';
import type { DocumentKey, JsonValue, Migration, StoragePort } from '../src/contract.ts';
import { isStoreError } from '../src/errors.ts';
import { createFaultInjectingFs } from '../src/fault-fs.ts';
import { nodeFs, type StoreFs } from '../src/fs.ts';
import { documentKey, streamId } from '../src/ids.ts';
import { canonicalize } from '../src/jcs.ts';
import { bytes, copyClosedStoreTo, faultSweepFs, liveGenerationDir, open, runBounded, scratch, treeContent, WORKSPACE } from './helpers.ts';

const key = (value: string): DocumentKey => documentKey(value);

/** v1 → v2 renames `name` to `title` on every project document. */
const renameTitle: Migration = {
  from: 1,
  to: 2,
  description: 'rename project name to title',
  run: async ({ store }) => {
    for (const id of await store.listDocuments(WORKSPACE, { prefix: 'projects/' })) {
      const document = await store.getDocument(WORKSPACE, id);
      const value = document?.value as { name: string };
      await store.putDocument(WORKSPACE, id, { title: value.name });
    }
  },
};

async function seedV1(t: TestContext): Promise<string> {
  const root = join(scratch(t), 'store');
  const { store } = await open(root, { schemaVersion: 1 });
  await store.putDocument(WORKSPACE, key('projects/a'), { name: 'Alpha' });
  await store.putDocument(WORKSPACE, key('projects/b'), { name: 'Beta' });
  await store.putBlob(WORKSPACE, bytes('capture'));
  await store.appendEvent(WORKSPACE, streamId('requests/1'), { type: 'frozen', payload: { packet: 'p1' } });
  await store.close();
  return root;
}

async function projects(store: StoragePort): Promise<JsonValue> {
  const out: Record<string, JsonValue> = {};
  for (const id of await store.listDocuments(WORKSPACE, { prefix: 'projects/' })) out[id] = (await store.getDocument(WORKSPACE, id))?.value ?? null;
  return out;
}

describe('schema migrations', () => {
  it('snapshots before migrating, migrates a working copy and switches atomically', async (t) => {
    const root = await seedV1(t);
    const before = treeContent(liveGenerationDir(root));
    const { store, report } = await open(root, { schemaVersion: 2, migrations: [renameTitle] });
    assert.equal(report.migration?.from, 1);
    assert.equal(report.migration?.to, 2);
    assert.deepEqual(store.health().storedSchemaVersion, 2);
    assert.equal(store.health().generation, 'g000002');
    assert.deepEqual(await projects(store), { 'projects/a': { title: 'Alpha' }, 'projects/b': { title: 'Beta' } });
    assert.equal((await store.readEvents(WORKSPACE, streamId('requests/1'))).events.length, 1, 'journal carried forward untruncated');
    await store.close();
    const snapshotId = report.migration?.snapshotId ?? '';
    assert.deepEqual(treeContent(join(root, 'snapshots', snapshotId, 'data')), before, 'snapshot is an exact pre-migration copy');
    assert.deepEqual(treeContent(join(root, 'generations', 'g000001')), before, 'previous generation is untouched');
    const manifest = JSON.parse(readFileSync(join(root, 'snapshots', snapshotId, 'SNAPSHOT.json'), 'utf8')) as { schemaVersion: number };
    assert.equal(manifest.schemaVersion, 1);
    assert.equal(existsSync(join(root, 'MIGRATION.json')), false);
    const again = await open(root, { schemaVersion: 2, migrations: [renameTitle] });
    assert.equal(again.report.migration, null);
    await again.store.close();
  });

  it('a failed migration restores the snapshot exactly and retains it', async (t) => {
    const root = await seedV1(t);
    const pointer = readFileSync(join(root, 'CURRENT'));
    const before = treeContent(liveGenerationDir(root));
    const failing: Migration = {
      ...renameTitle,
      run: async (context) => {
        await renameTitle.run(context);
        await context.store.putDocument(WORKSPACE, key('half-done'), true);
        throw new Error('synthetic migration bug');
      },
    };
    await assert.rejects(open(root, { schemaVersion: 2, migrations: [failing] }), (error) => {
      assert.ok(isStoreError(error, 'migration-failed'));
      assert.equal(error.details.restoration, 'verified-unchanged');
      assert.equal(error.details.failedStep, '1->2');
      assert.equal((error.cause as Error).message, 'synthetic migration bug');
      return true;
    });
    assert.deepEqual(readFileSync(join(root, 'CURRENT')), pointer);
    assert.deepEqual(treeContent(liveGenerationDir(root)), before);
    const snapshots = readdirSync(join(root, 'snapshots'));
    assert.equal(snapshots.length, 1);
    assert.deepEqual(treeContent(join(root, 'snapshots', snapshots[0] ?? '', 'data')), before);
    assert.equal(readdirSync(join(root, 'quarantine')).length, 1, 'failed working copy kept for diagnosis');
    const { store } = await open(root, { schemaVersion: 1 });
    assert.deepEqual(await projects(store), { 'projects/a': { name: 'Alpha' }, 'projects/b': { name: 'Beta' } });
    assert.equal(await store.getDocument(WORKSPACE, key('half-done')), null);
    await store.close();
  });

  it('refuses to publish a working copy when a migration catches a partially applied commit', async (t) => {
    const root = await seedV1(t);
    const live = liveGenerationDir(root);
    const before = treeContent(live);
    const failure = new Error('second staged rename failed');
    let renames = 0;
    const fs: StoreFs = {
      ...nodeFs,
      async rename(from, to) {
        if (from.includes('.stage-') && ++renames === 2) throw failure;
        await nodeFs.rename(from, to);
      },
    };
    const step: Migration = {
      ...renameTitle,
      async run({ store }) {
        await assert.rejects(store.commit([
          { op: 'put', namespace: WORKSPACE, key: key('projects/a'), value: { title: 'Alpha' } },
          { op: 'put', namespace: WORKSPACE, key: key('projects/b'), value: { title: 'Beta' } },
        ]), (error) => error === failure);
        assert.equal(store.health().pendingRecovery, true);
      },
    };
    await assert.rejects(open(root, { schemaVersion: 2, migrations: [step], fs }), (error) =>
      isStoreError(error, 'migration-failed') && isStoreError(error.cause, 'integrity'));
    assert.equal(liveGenerationDir(root), live);
    assert.deepEqual(treeContent(live), before);
    const retry = await open(root, { schemaVersion: 2, migrations: [renameTitle] });
    try {
      assert.deepEqual(await projects(retry.store), { 'projects/a': { title: 'Alpha' }, 'projects/b': { title: 'Beta' } });
    } finally {
      await retry.store.close();
    }
  });

  it('restores from the snapshot when a failing migration damaged live data outside its port', async (t) => {
    const root = await seedV1(t);
    const live = liveGenerationDir(root);
    const before = treeContent(live);
    const errant: Migration = {
      ...renameTitle,
      run: async () => {
        writeFileSync(join(live, 'ns', 'workspace', 'docs', 'projects~2fa.json'), '{"damaged":true}');
        throw new Error('errant migration');
      },
    };
    await assert.rejects(open(root, { schemaVersion: 2, migrations: [errant] }), (error) => {
      assert.ok(isStoreError(error, 'migration-failed'));
      assert.equal(error.details.restoration, 'restored-from-snapshot');
      return true;
    });
    assert.notEqual(liveGenerationDir(root), live);
    assert.deepEqual(treeContent(liveGenerationDir(root)), before, 'restored generation equals the snapshot byte for byte');
    const { store } = await open(root, { schemaVersion: 1 });
    assert.deepEqual(await projects(store), { 'projects/a': { name: 'Alpha' }, 'projects/b': { name: 'Beta' } });
    await store.close();
  });

  it('a missing migration step is rejected before any write', async (t) => {
    const root = await seedV1(t);
    const before = treeContent(root);
    await assert.rejects(open(root, { schemaVersion: 3, migrations: [renameTitle] }), (error) => isStoreError(error, 'migration-failed'));
    assert.deepEqual(treeContent(root), before);
  });

  it('a crash at any point of a migration leaves exact v1 data or completed v2 data', async (t) => {
    const base = scratch(t);
    const reference = join(base, 'seed');
    const seeded = await open(reference, { schemaVersion: 1, fs: faultSweepFs });
    await seeded.store.putDocument(WORKSPACE, key('projects/a'), { name: 'Alpha' });
    await seeded.store.putDocument(WORKSPACE, key('projects/b'), { name: 'Beta' });
    await seeded.store.putBlob(WORKSPACE, bytes('capture'));
    await seeded.store.appendEvent(WORKSPACE, streamId('requests/1'), { type: 'frozen', payload: { packet: 'p1' } });
    await seeded.store.close();
    const v1Tree = canonicalize(treeContent(liveGenerationDir(reference)));
    const probeRoot = await copyClosedStoreTo(reference, join(base, 'probe'));
    const probeFs = createFaultInjectingFs(faultSweepFs);
    const probed = await open(probeRoot, { schemaVersion: 2, migrations: [renameTitle], fs: probeFs });
    await probed.store.close();
    const totalCalls = probeFs.mutatingCalls;
    const indices = Array.from({ length: totalCalls + 1 }, (_, i) => i);
    let points = 0;
    await runBounded(indices, 8, async (crashAt) => {
      const root = await copyClosedStoreTo(reference, join(base, `crash-${crashAt}`));
      const fs = createFaultInjectingFs(faultSweepFs, { crashAt, tear: crashAt % 2 === 0 });
      try {
        const { store } = await open(root, { schemaVersion: 2, migrations: [renameTitle], fs });
        await store.close();
      } catch (error) {
        if (!fs.crashed) throw error;
      }
      const observed = await open(root, { schemaVersion: 2, readOnly: true, fs: faultSweepFs });
      const version = observed.store.health().storedSchemaVersion;
      const state = await projects(observed.store);
      await observed.store.close();
      if (version === 1) {
        // Interrupted before the switch: live data is still exactly the v1 tree.
        assert.equal(canonicalize(treeContent(liveGenerationDir(root))), v1Tree, `crash ${crashAt} changed v1 data`);
      } else {
        assert.equal(version, 2);
        assert.deepEqual(state, { 'projects/a': { title: 'Alpha' }, 'projects/b': { title: 'Beta' } });
      }
      const resumed = await open(root, { schemaVersion: 2, migrations: [renameTitle], fs: faultSweepFs });
      assert.deepEqual(await projects(resumed.store), { 'projects/a': { title: 'Alpha' }, 'projects/b': { title: 'Beta' } });
      await resumed.store.close();
      if (crashAt === totalCalls) assert.equal(fs.crashed, false, 'final migration crash index must complete');
      else assert.equal(fs.crashed, true, `expected migration crash at mutating call ${crashAt}`);
      points += 1;
    });
    t.diagnostic(`${points} migration crash points`);
    assert.ok(points > 20);
  });

  it('resumed migration recovery removes the migration marker and fsyncs root over real nodeFs', async (t) => {
    const base = scratch(t);
    const seed = await seedV1(t);
    const traceRoot = await copyClosedStoreTo(seed, join(base, 'trace'));
    const traceFs = createFaultInjectingFs(nodeFs);
    const traced = await open(traceRoot, { schemaVersion: 2, migrations: [renameTitle], fs: traceFs });
    await traced.store.close();
    // Locate the marker commit (v1 interrupted) and the CURRENT switch (v2 interrupted before marker removal).
    const markerRenameIdx = traceFs.trace.findIndex((entry) => entry.op === 'rename' && (entry.to ?? '').endsWith('MIGRATION.json'));
    const currentRenameIdx = traceFs.trace.findIndex((entry) => entry.op === 'rename' && (entry.to ?? '').endsWith('CURRENT'));
    assert.ok(markerRenameIdx >= 0 && currentRenameIdx > markerRenameIdx);

    // 1. Crash after MIGRATION.json is written (still on v1), then fail real fsyncDir on root during recovery.
    const interruptedV1 = await copyClosedStoreTo(seed, join(base, 'interrupted-v1'));
    const crashV1 = createFaultInjectingFs(nodeFs, { crashAt: markerRenameIdx + 2 });
    await assert.rejects(open(interruptedV1, { schemaVersion: 2, migrations: [renameTitle], fs: crashV1 }));
    assert.equal(crashV1.crashed, true);
    assert.equal(existsSync(join(interruptedV1, 'MIGRATION.json')), true);

    let failedRootSync = false;
    const failingSyncFs: StoreFs = {
      ...nodeFs,
      async fsyncDir(dir) {
        if (dir === interruptedV1 && !failedRootSync) {
          failedRootSync = true;
          throw Object.assign(new Error('simulated EIO on root fsyncDir'), { code: 'EIO' });
        }
        return nodeFs.fsyncDir(dir);
      },
    };
    await assert.rejects(open(interruptedV1, { schemaVersion: 2, migrations: [renameTitle], fs: failingSyncFs }), /EIO/);
    assert.equal(failedRootSync, true, 'resumed migration recovery must fsync root after removing MIGRATION.json');

    // A subsequent open over real nodeFs completes migration cleanly to v2.
    const finished = await open(interruptedV1, { schemaVersion: 2, migrations: [renameTitle], fs: nodeFs });
    try {
      assert.equal(existsSync(join(interruptedV1, 'MIGRATION.json')), false);
      assert.deepEqual(await projects(finished.store), { 'projects/a': { title: 'Alpha' }, 'projects/b': { title: 'Beta' } });
    } finally {
      await finished.store.close();
    }

    // 2. Crash after CURRENT switched to v2 but before MIGRATION.json was removed; verify real unlink + fsyncDir(root).
    const interruptedV2 = await copyClosedStoreTo(seed, join(base, 'interrupted-v2'));
    const crashV2 = createFaultInjectingFs(nodeFs, { crashAt: currentRenameIdx + 2 });
    await assert.rejects(open(interruptedV2, { schemaVersion: 2, migrations: [renameTitle], fs: crashV2 }));
    assert.equal(crashV2.crashed, true);
    assert.equal(existsSync(join(interruptedV2, 'MIGRATION.json')), true);

    const recoveryFs = createFaultInjectingFs(nodeFs);
    const recoveredV2 = await open(interruptedV2, { schemaVersion: 2, migrations: [renameTitle], fs: recoveryFs });
    try {
      assert.equal(recoveredV2.report.migration, null);
      assert.equal(existsSync(join(interruptedV2, 'MIGRATION.json')), false);
      assert.deepEqual(await projects(recoveredV2.store), { 'projects/a': { title: 'Alpha' }, 'projects/b': { title: 'Beta' } });
      const unlinkIdx = recoveryFs.trace.findIndex((entry) => entry.op === 'unlink' && entry.path.endsWith('MIGRATION.json'));
      const syncIdx = recoveryFs.trace.findIndex((entry, i) => i > unlinkIdx && entry.op === 'fsyncDir' && entry.path === interruptedV2);
      assert.ok(unlinkIdx >= 0, 'recovery unlinked MIGRATION.json');
      assert.ok(syncIdx > unlinkIdx, 'recovery called real fsyncDir on root after unlinking MIGRATION.json');
    } finally {
      await recoveredV2.store.close();
    }
  });
});
