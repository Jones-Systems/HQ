import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { appendVersion, finishDraft, newFlow } from '../../../flows/src/authoring.ts';
import { flowId, hotspotId, projectId, screenId, type FlowDocument } from '../../../flows/src/contract.ts';
import type { JsonValue, SectionStateHandle } from '../../../ui/contract.ts';
import { openFlowEdit, projectScreens, replacementFor, saveFlowEdit, type FlowStore } from '../flow-authoring.ts';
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

  it('requires matching view, location, capture and geometry before moving a pin, even when titles and pixels repeat', async () => {
    const { f, flow, store } = await storedProject();
    const step = { ...flow.screens[0]!, title: 'Owner’s checkout step' };
    const digest = step.captureDigest!;
    await saveVersion(f, alpha, { id: 'other', view: 'other-view', digest });
    await saveVersion(f, alpha, { id: 'later', digest });
    const [current, used, other, later] = projectScreens(await store.readContent());
    assert.equal(current!.title, other!.title);
    for (const candidate of [
      current!, used!, other!, { ...later!, projectId: projectId(beta.id) }, { ...later!, route: '/different' },
      { ...later!, captureDigest: undefined }, { ...later!, scroll: { x: 0, y: 15 } },
      ...[{ w: 300 }, { h: 300 }, { dpr: 2 }].map((patch) => ({ ...later!, viewport: { ...step.viewport, ...patch } })),
    ]) assert.equal(replacementFor(flow, step, current, candidate).ok, false);
    assert.equal(replacementFor(flow, step, undefined, later!).ok, false);
    const result = replacementFor(flow, step, current, later!);
    assert.deepEqual(result, { ok: true, screen: { ...step, versionId: later!.versionId } });
  });

  it('revalidates both pins and retained link bounds on Save and Undo before allowing a write', async () => {
    const { f, flow, repository, store, puts } = await storedProject();
    const step = flow.screens[1]!;
    const digest = f.store(png(3));
    await saveVersion(f, alpha, { id: 'later', digest });
    const content = await store.readContent();
    const later = projectScreens(content).at(-1)!;
    const original = { ...flow, start: step.id };
    await repository.save(original, null);
    const base = await opened(store, original);
    const next = { ...original, screens: [flow.screens[0]!, { ...step, versionId: later.versionId, captureDigest: digest }] };
    const missing = (id: string): FlowStore => ({ ...store, readContent: async () => ({
      ...content, versions: content.versions.filter((version) => version.id !== id),
    }) });
    for (const id of [step.versionId, later.versionId]) {
      assert.equal((await saveFlowEdit(missing(id), base, next)).status, 'stale');
    }
    const moved: FlowStore = { ...store, readContent: async () => ({
      ...content, versions: content.versions.map((item) => item.id !== 'later' ? item
        : { ...item, capture: { ...item.capture, captureDigest: step.captureDigest } }),
    }) };
    assert.equal((await saveFlowEdit(moved, base, next)).status, 'stale');
    const outside: FlowDocument = { ...next, hotspots: [
      { id: hotspotId('overflow'), screenId: step.id, label: 'Previous', rect: { x: 310, y: 20, width: 11, height: 10 },
        transition: { target: { kind: 'back' }, animation: 'instant', durationMs: 0 } },
    ] };
    assert.equal((await saveFlowEdit(store, base, outside)).status, 'stale');
    assert.deepEqual(puts(), [null]);
    const saved = await saveFlowEdit(store, base, next);
    if (saved.status !== 'saved' || !saved.undo) throw new Error(saved.status);
    assert.deepEqual(await repository.listForProject(flow.projectId), [next]);
    assert.equal((await saveFlowEdit(missing(step.versionId), saved.undo.saved, saved.undo.restore, true)).status, 'stale');
    assert.deepEqual(puts(), [null, 1]);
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
