import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { versionId } from '../../../projects/src/ids.ts';
import { openAnnotationSession } from '../annotation-session.ts';
import { createDesignWorkspace } from '../workspace.ts';
import { annotationRequestReason, clearReviewRequest, createAnnotationRequest, readReviewRequest, reviewDraftFor, selectReviewRequest } from '../annotation-request.ts';
import { alpha, beta, durableFixture, png, saveVersion } from './content-fixtures.ts';

async function fixture(revision = 'rev-7') {
  const f = durableFixture();
  f.fail((route) => route === 'event.read' ? { ok: true, value: { events: [], status: { state: 'ok' } } } : undefined);
  const digest = f.store(png(7));
  await saveVersion(f, alpha, { id: 'v1', digest, route: '/cart?mode=wide#summary', ...(revision ? { sourceRevision: revision } : {}) });
  // Same pixels, different version and source. The newest one must not be substituted.
  await saveVersion(f, alpha, { id: 'v2', digest, route: '/cart?mode=wide#summary', sourceRevision: 'rev-8' });
  const workspace = createDesignWorkspace(f.documents);
  const session = (await workspace.annotationSessionFor(alpha, { selection: 'v1' }))!;
  const { controller } = session;
  controller.selectTool('comment');
  controller.draw('comment', [{ x: 4, y: 3 }], 'Exclude this sibling');
  controller.draw('comment', [{ x: 200.5, y: 250 }, { x: 20, y: 100 }], 'Align the total with the price.\nKeep the unit visible.');
  const mark = controller.snapshot.editor.document.annotations[1]!;
  return { f, workspace, session, mark, digest };
}

describe('annotation to private request', () => {
  it('keeps an older explicit version in the bounded picker and distinguishes repeated capture labels', async () => {
    const { workspace } = await fixture();
    const content = await workspace.readContent(alpha);
    const versions = Array.from({ length: 202 }, (_, i) => ({
      ...content.versions[0]!, id: versionId(`capture-${i + 1}`), label: 'Cart', ordinal: i + 1,
    }));
    const opened = await openAnnotationSession({
      content: { ...content, versions }, read: null, version: 'capture-1',
      controllerFor: (id) => workspace.annotationsEnv().controllerFor(id),
    });
    assert.ok(opened);
    assert.equal(opened.target.version, 'capture-1');
    assert.equal(opened.choices.length, 200);
    assert.equal(opened.choices.at(-1)?.id, 'capture-1');
    assert.equal(opened.choices.at(-1)?.label, 'Cart · v1');
    assert.equal(opened.choices[0]?.label, 'Cart · v202');
    assert.equal(opened.source.label, 'Cart');
    assert.equal(opened.source.sourceRevision, 'rev-7');
  });

  it('persists only the selected mark, full body, geometry, version, revision and capture reference, with no send or freeze', async () => {
    const { f, workspace, session, mark, digest } = await fixture();
    const pending = createAnnotationRequest(workspace, alpha, session, mark);
    assert.equal(createAnnotationRequest(workspace, alpha, session, mark), pending);
    const result = await pending;
    assert.equal(result.status, 'saved');
    assert.equal(reviewDraftFor(session, mark), pending);
    const fresh = createDesignWorkspace(f.documents);
    const reloaded = (await fresh.annotationSessionFor(alpha, { selection: 'v1' }))!;
    assert.deepEqual(reloaded.controller.snapshot.editor.document.annotations[1], mark);
    const ids = await fresh.closure.requests.store.listRequests();
    assert.deepEqual(ids, [result.requestId]);
    const { state } = await fresh.closure.requests.open(result.requestId);
    assert.equal(state.save, 'saved');
    const draft = state.draft!;
    assert.equal(draft.title, result.title);
    assert.ok(draft.intent.startsWith(mark.note));
    assert.match(draft.intent, /180\.5 × 150/u);
    assert.doesNotMatch(draft.intent, /sibling/u);
    assert.deepEqual(draft.sources, [{ projectId: alpha.id, viewId: 'view-main', versionId: 'v1', sourceRevision: 'rev-7' }]);
    assert.deepEqual(draft.annotations, [mark]);
    assert.equal(draft.annotations[0]!.anchor.route, '/cart?mode=wide');
    assert.equal(draft.annotations[0]!.anchor.state, '#summary');
    assert.deepEqual(draft.evidence.map((e) => [e.kind, e.versionId, e.digest]), [['capture', 'v1', digest]]);
    assert.deepEqual(draft.attachments, []);
    assert.deepEqual(draft.destination, { kind: 'unassigned' });
    assert.deepEqual(state.packets, []);
    assert.deepEqual(state.sends, []);
    // Creating a draft does not change the next Requests selection. Opening it is a separate action.
    const env = workspace.closure.requests;
    assert.equal(readReviewRequest(env, alpha.id), null);
    selectReviewRequest(env, alpha.id, result.requestId);
    assert.equal(readReviewRequest(env, beta.id), null);
    assert.equal(readReviewRequest(fresh.closure.requests, alpha.id), null);
    assert.equal(readReviewRequest(env, alpha.id), result.requestId);
    clearReviewRequest(env, alpha.id, result.requestId);
    assert.equal(readReviewRequest(env, alpha.id), null);
  });

  it('refuses blank, stale, mismatched, missing-capture and revisionless sources before any draft write', async () => {
    const { workspace, session, mark } = await fixture();
    assert.equal((await createAnnotationRequest(workspace, beta, session, mark)).status, 'blocked');
    const changed = { ...session, source: { ...session.source, sourceRevision: 'other' } };
    assert.equal((await createAnnotationRequest(workspace, alpha, changed, mark)).status, 'blocked');
    assert.match(annotationRequestReason({ ...session, target: { ...session.target, captureUrl: null } }, mark)!, /stored capture/u);
    session.controller.setNote(mark.id, '   ');
    assert.match(annotationRequestReason(session, session.controller.snapshot.editor.document.annotations[1]!)!, /Add a note/u);
    assert.equal((await createAnnotationRequest(workspace, alpha, session, mark)).status, 'blocked');
    assert.deepEqual(await workspace.closure.requests.store.listRequests(), []);
    const missing = await fixture('');
    assert.match(annotationRequestReason(missing.session, missing.mark)!, /no source revision/u);
    assert.equal((await createAnnotationRequest(missing.workspace, alpha, missing.session, missing.mark)).status, 'blocked');
    assert.deepEqual(await missing.workspace.closure.requests.store.listRequests(), []);
  });

  it('checks the stored mark again after saving and never hands off a replaced note', async () => {
    const { f, workspace, session, mark } = await fixture();
    await session.controller.save();
    const other = (await createDesignWorkspace(f.documents).annotationSessionFor(alpha, { selection: 'v1' }))!;
    other.controller.setNote(mark.id, 'Changed in another controller');
    await other.controller.save();
    const result = await createAnnotationRequest(workspace, alpha, session, mark);
    assert.equal(result.status, 'blocked');
    assert.deepEqual(await workspace.closure.requests.store.listRequests(), []);
  });

  it('holds an uncertain result across edits and refuses to replay the create', async () => {
    const { workspace, session, mark } = await fixture();
    let calls = 0;
    const requests = workspace.closure.requests;
    const create = requests.create;
    requests.create = async (init) => {
      calls++;
      await create(init);
      throw new Error('Create reply lost');
    };
    const result = await createAnnotationRequest(workspace, alpha, session, mark);
    assert.equal(result.status, 'unconfirmed');
    session.controller.setNote(mark.id, 'New wording');
    const edited = session.controller.snapshot.editor.document.annotations[1]!;
    assert.equal(await createAnnotationRequest(workspace, alpha, session, edited), result);
    assert.equal(calls, 1);
    assert.equal((await requests.store.listRequests()).length, 1);
  });
});
