import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { appendVersion, finishDraft, newFlow } from '../../../flows/src/authoring.ts';
import { flowId, projectId, screenId, type FlowDocument } from '../../../flows/src/contract.ts';
import type { JsonValue, SectionStateHandle } from '../../../ui/contract.ts';
import { openFlowEdit, projectScreens, saveFlowEdit, type FlowStore } from '../flow-authoring.ts';
import { flowPlaces, rememberedScreen, rememberScreen } from '../flow-selection.ts';
import { alpha, beta, durableFixture, png, saveVersion } from './content-fixtures.ts';

async function storedProject() {
  const f = durableFixture();
  await saveVersion(f, alpha, { id: 'old', digest: f.store(png(1)) });
  await saveVersion(f, alpha, { id: 'new', digest: f.store(png(2)) });
  const { repository } = await f.workspace.flowsFor(alpha);
  const store: FlowStore = {
    project: alpha.id, repository,
    async readContent() {
      const project = await f.workspace.contentFor(alpha);
      const result = await project.repository.load(project.content.projectId);
      if (result.status !== 'ok') throw new Error(result.status);
      return result.content;
    },
    changed: () => f.contentEvents.notify(alpha.id),
  };
  const versions = projectScreens(await store.readContent());
  const first = appendVersion({ ...newFlow(projectId(alpha.id), flowId('saved')), title: 'Purchase' }, versions[0]!, screenId('one'));
  const result = finishDraft(appendVersion(first, versions[1]!, screenId('two')), null);
  if (!result.ok) throw new Error(result.reason);
  const flow = result.flow;
  const puts = () => f.double.calls.filter((call) => call.route === 'doc.put')
    .map((call) => call.params as { key: string; expectedRevision: number | null })
    .filter((call) => call.key.startsWith('design/flows/')).map((call) => call.expectedRevision);
  return { f, flow, repository, store, puts };
}

async function opened(store: FlowStore, flow: FlowDocument) {
  const base = await openFlowEdit(store, flow);
  assert.ok(base);
  return base;
}

describe('authoring against the bridged flow repository', () => {
  it('pins the chosen versions, creates only once and commits Undo as a new guarded revision', async () => {
    const { f, flow, store, repository, puts } = await storedProject();
    const before = f.contentEvents.revision(alpha.id);
    assert.deepEqual(await saveFlowEdit(store, null, flow), { status: 'saved', undo: null });
    assert.equal(f.contentEvents.revision(alpha.id), before + 1);
    assert.deepEqual(puts(), [null]);
    assert.deepEqual((await f.workspace.flowsFor(alpha)).flows, [flow]);
    assert.deepEqual(await repository.listForProject(projectId(beta.id)), []);
    assert.equal((await saveFlowEdit(store, null, { ...flow, title: 'Duplicate' })).status, 'stale');
    const base = await opened(store, flow);
    assert.equal(base.revision, 1);
    const edited = { ...flow, title: 'Checkout', start: screenId('two'), screens: [...flow.screens].reverse() };
    const result = await saveFlowEdit(store, base, edited);
    if (result.status !== 'saved' || !result.undo) throw new Error(result.status);
    assert.equal(result.undo.saved.revision, 2);
    assert.deepEqual(await repository.listForProject(flow.projectId), [edited]);
    assert.deepEqual(await saveFlowEdit(store, result.undo.saved, result.undo.restore, true), { status: 'saved', undo: null });
    assert.equal((await opened(store, flow)).revision, 3);
    assert.deepEqual(puts(), [null, null, 1, 2]);
    assert.deepEqual(flow.screens.map((item) => item.versionId), ['old', 'new']);
    assert.notEqual(flow.screens[0]!.captureDigest, flow.screens[1]!.captureDigest);
  });

  it('rejects foreign and changed pins without a write, including the same ID with a different digest', async () => {
    const { flow, store, puts } = await storedProject();
    assert.equal((await saveFlowEdit(store, null, { ...flow, projectId: projectId(beta.id) })).status, 'failed');
    for (const patch of [{ route: '/other' }, { viewport: { w: 300, h: 600, dpr: 2 } }, { captureDigest: flow.screens[1]!.captureDigest }]) {
      const changed = { ...flow, screens: [{ ...flow.screens[0]!, ...patch }, flow.screens[1]!] };
      assert.equal((await saveFlowEdit(store, null, changed)).status, 'stale');
    }
    assert.deepEqual(puts(), []);
  });

  it('rejects a stale selection before editing and detects a same-content rewrite between Save and Undo', async () => {
    const { flow, repository, store, puts } = await storedProject();
    await repository.save(flow, null);
    assert.equal(await openFlowEdit(store, { ...flow, title: 'Stale title' }), null);
    const edited = { ...flow, title: 'Edited' };
    const result = await saveFlowEdit(store, await opened(store, flow), edited);
    if (result.status !== 'saved' || !result.undo) throw new Error(result.status);
    await repository.save(edited, 2);
    assert.equal((await saveFlowEdit(store, result.undo.saved, result.undo.restore, true)).status, 'stale');
    assert.deepEqual(puts(), [null, 1, 2]);
    assert.equal((await opened(store, edited)).revision, 3);
  });

  it('lets the storage guard catch a Canvas edit that lands between the preflight and the write', async () => {
    const { flow, repository, store, puts } = await storedProject();
    await repository.save(flow, null);
    const base = await opened(store, flow);
    const canvas = { ...flow, title: 'Changed elsewhere' };
    const racing: FlowStore = { ...store, repository: {
      load: repository.load,
      async save(next, expected) {
        await repository.save(canvas, 1);
        await repository.save(next, expected);
      },
    } };
    assert.equal((await saveFlowEdit(racing, base, { ...flow, title: 'My draft' })).status, 'stale');
    assert.deepEqual(puts(), [null, 1, 1]);
    assert.deepEqual(await repository.listForProject(flow.projectId), [canvas]);
  });

  it('reconciles a lost response once and never repeats an uncertain write', async () => {
    const { flow, repository, store, puts } = await storedProject();
    const lost: FlowStore = { ...store, repository: {
      load: repository.load,
      async save(next, expected) {
        await repository.save(next, expected);
        throw new Error('lost receipt');
      },
    } };
    assert.equal((await saveFlowEdit(lost, null, flow)).status, 'saved');
    let reads = 0;
    const unavailable: FlowStore = { ...lost, repository: {
      save: lost.repository.save,
      async load(id) {
        if (++reads > 1) throw new Error('unavailable readback');
        return repository.load(id);
      },
    } };
    const edited = { ...flow, title: 'May have saved' };
    assert.equal((await saveFlowEdit(unavailable, await opened(store, flow), edited)).status, 'uncertain');
    assert.equal(reads, 2);
    assert.deepEqual(puts(), [null, 1]);
    assert.deepEqual(await repository.listForProject(flow.projectId), [edited]);
  });
});

describe('selection across section visits', () => {
  it('remembers only IDs, scopes them to the project and ignores a removed screen', async () => {
    const { flow } = await storedProject();
    let data: JsonValue = { other: 'kept' };
    const state: SectionStateHandle = { read: () => data, write: (value) => { data = value; return true; } };
    const places = rememberScreen(state, [], flow, screenId('two'));
    assert.equal(rememberedScreen(flowPlaces(state), flow), 'two');
    assert.equal(rememberedScreen(places, { ...flow, projectId: projectId(beta.id) }), undefined);
    assert.equal(rememberedScreen(places, { ...flow, screens: [flow.screens[0]!] }), undefined);
    assert.deepEqual(state.read(), { other: 'kept', flowPlaces: [{ project: alpha.id, flow: 'saved', screen: 'two' }] });
  });
});
