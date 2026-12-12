import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import type { DesignServiceParams } from '@hq/contracts/services';
import { AnnotationController, loadAnnotations } from '../../../annotations/src/controller.ts';
import { FakeClipboard, SequentialIds } from '../../../annotations/src/fakes.ts';
import { addVersion } from '../../../projects/src/content.ts';
import { projectId, versionId, viewId } from '../../../projects/src/ids.ts';
import type { WorkspaceDocuments } from '../../storage/index.ts';
import { createReviewAnnotationStore } from '../annotation-session.ts';
import { createBridgedWorkspace } from '../bridged-workspace.ts';
import { DesignOperationError } from '../errors.ts';
import { alpha, dataUrl, digestOf, durableFixture, png, saveVersion } from './content-fixtures.ts';

describe('annotation saves across windows', () => {
  const key = 'design/annotations/v1';

  async function fixture() {
    const f = durableFixture();
    const digest = f.store(png(1));
    await saveVersion(f, alpha, { id: 'v1', digest });
    await saveVersion(f, alpha, { id: 'v2', digest });
    const { target } = (await f.workspace.annotationSessionFor(alpha, { selection: 'v1' }))!;
    async function open(documents: WorkspaceDocuments = f.documents, live = false) {
      let editor: AnnotationController | undefined;
      const store = createReviewAnnotationStore(documents, live ? () => editor?.snapshot.editor.document : undefined);
      editor = new AnnotationController(await loadAnnotations(store, target.version), {
        store, ids: new SequentialIds(), clipboard: new FakeClipboard(),
      });
      editor.setFrame(target.frame);
      editor.selectTool('comment');
      return editor;
    }
    const revisions = () => f.double.calls.filter(({ route }) => route === 'doc.put')
      .map(({ params }) => params as DesignServiceParams['doc.put'])
      .filter((put) => put.key === key).map((put) => put.expectedRevision);
    function loseNextReply(afterCommit: () => void) {
      const send = f.double.transport.call;
      f.double.transport.call = async (route, params) => {
        const result = await send(route, params);
        if (route !== 'doc.put') return result;
        f.double.transport.call = send;
        afterCommit();
        throw new Error('Lost reply after commit');
      };
    }
    return { ...f, open, revisions, loseNextReply };
  }

  it('keeps the winner when two windows create a document and when live review races a saved edit', async () => {
    const f = await fixture();
    const winner = await f.open();
    // Let the other window commit after the editor has checked its base, just before its put.
    const racing: WorkspaceDocuments = { ...f.documents, async putDocument(key, value, options) {
      await winner.save();
      return f.documents.putDocument(key, value, options);
    } };
    const second = await f.open(racing);
    winner.draw('comment', [{ x: 10, y: 12 }], 'First window');
    second.draw('comment', [{ x: 20, y: 32 }], 'Second window');
    await assert.rejects(second.save(), { code: 'conflict' });
    assert.equal(second.snapshot.save, 'conflict');
    assert.match(second.exportText(), /Second window/u);
    await assert.rejects(second.save(), /changed/u);
    assert.deepEqual(f.revisions(), [null, null]);

    const live = await f.open(racing, true);
    const { id } = winner.snapshot.editor.document.annotations[0]!;
    winner.setNote(id, 'Saved edit');
    live.setNote(id, 'Live edit');
    await assert.rejects(live.save(), { code: 'conflict' });
    assert.equal(live.snapshot.save, 'conflict');
    assert.match(live.exportText(), /Live edit/u);
    assert.deepEqual(f.revisions(), [null, null, 1, 1]);
    assert.equal(f.double.documents.get(key)?.revision, 2);
    const reopened = await createBridgedWorkspace(f.documents).annotationSessionFor(alpha, { selection: 'v1' });
    assert.deepEqual(reopened?.controller.snapshot.editor.document, winner.snapshot.editor.document);
    assert.equal(f.double.documents.has('design/annotations/v2'), false);
  });

  it('does not adopt an intervening revision even if the original note was restored', async () => {
    const f = await fixture();
    const live = await f.open(f.documents, true);
    live.draw('comment', [{ x: 20, y: 32 }], 'Original');
    await live.save();
    const stale = await f.open();
    const { id } = live.snapshot.editor.document.annotations[0]!;
    live.setNote(id, 'Intervening edit');
    await live.save();
    live.undo();
    await live.save();
    assert.deepEqual(live.snapshot.editor.document, stale.snapshot.editor.document);
    stale.setNote(id, 'Stale edit');
    await assert.rejects(stale.save(), { code: 'conflict' });
    assert.equal(stale.snapshot.save, 'conflict');
    assert.deepEqual(f.revisions(), [null, 1, 2]);
  });

  it('confirms a lost reply once and serializes a newer edit against the confirmed revision', async () => {
    const f = await fixture();
    const editor = await f.open();
    editor.draw('comment', [{ x: 7, y: 9 }], 'Initial note');
    const { id } = editor.snapshot.editor.document.annotations[0]!;
    f.loseNextReply(() => editor.setNote(id, 'Next edit'));
    await Promise.all([editor.save(), editor.save()]);
    assert.equal(editor.snapshot.save, 'saved');
    assert.equal(editor.snapshot.editor.document.annotations[0]!.note, 'Next edit');
    assert.deepEqual(f.revisions(), [null, 1]);
    assert.deepEqual((await f.open()).snapshot.editor.document, editor.snapshot.editor.document);
  });

  it('holds a live review if its active draft changes before a lost reply can be verified', async () => {
    const f = await fixture();
    const live = await f.open(f.documents, true);
    live.draw('comment', [{ x: 7, y: 9 }], 'Committed note');
    const { id } = live.snapshot.editor.document.annotations[0]!;
    f.loseNextReply(() => live.setNote(id, 'Unsaved edit'));
    await assert.rejects(live.save(), { kind: 'unknown' });
    await assert.rejects(live.save(), { kind: 'unknown' });
    assert.equal(live.snapshot.save, 'unknown');
    assert.match(live.exportText(), /Unsaved edit/u);
    assert.equal((await f.open()).snapshot.editor.document.annotations[0]!.note, 'Committed note');
    assert.deepEqual(f.revisions(), [null]);
  });

  for (const laterCopy of [false, true]) {
    it(`checks a lost reply without replay and ${laterCopy ? 'rejects a later identical copy' : 'accepts the exact revision'}`, async () => {
      const f = await fixture();
      const editor = await f.open();
      editor.draw('comment', [{ x: 7, y: 9 }], 'Check this save');
      f.loseNextReply(() => f.fail((next) => next === 'doc.get' ? { ok: false, kind: 'unavailable' } : undefined));
      await assert.rejects(editor.save(), { kind: 'unknown' });
      assert.equal(editor.snapshot.save, 'unknown');
      f.fail(null);
      if (laterCopy) {
        await f.documents.putDocument(key, f.double.documents.get(key)!.value, { expectedRevision: 1 });
        await assert.rejects(editor.save(), { kind: 'unknown' });
        assert.equal(editor.snapshot.save, 'unknown');
      } else {
        assert.equal(await editor.save(), 'saved');
        assert.equal(editor.snapshot.save, 'saved');
      }
      assert.deepEqual(f.revisions(), laterCopy ? [null, 1] : [null]);
    });
  }
});

describe('annotation session version selection', () => {
  it('keeps the host document frame on the selected version while an older capture stays image-local', async () => {
    const f = durableFixture();
    const digest = f.store(png(8, 64, 128));
    await saveVersion(f, alpha, { id: 'legacy', digest });
    const { repository } = await f.workspace.contentFor(alpha);
    const observations = { capturedAt: '2025-12-31T22:00:00.700Z', contentSize: { w: 410, h: 2030 }, scroll: { x: 5.5, y: 245.25 } };
    const viewport = { w: 32, h: 64, dpr: 2 };
    await repository.update(projectId(alpha.id), (content, now) => addVersion(content, {
      id: versionId('observed'), viewId: viewId('view-main'), label: 'Observed', origin: 'owner-created',
      capture: { route: '/catalog?set=1#active', viewport, captureDigest: digest, ...observations },
    }, now));
    f.contentEvents.notify(alpha.id);
    const selected = (await f.workspace.annotationSessionFor(alpha, { selection: 'observed' }))!;
    assert.deepEqual(selected.target.frame, {
      versionId: 'observed', route: '/catalog?set=1', state: '#active', viewport, captureDigest: digest, ...observations,
    });
    assert.deepEqual(selected.controller.snapshot.frame?.scroll, observations.scroll);
    const older = (await f.workspace.annotationSessionFor(alpha, { selection: 'legacy' }))!;
    assert.deepEqual(older.target.frame.scroll, { x: 0, y: 0 });
    assert.equal('contentSize' in older.target.frame, false);
    assert.equal('capturedAt' in older.target.frame, false);
  });

  it('defaults to the newest version with a stored capture and shows its verified bytes', async () => {
    const f = durableFixture();
    const older = png(1);
    const newer = png(2);
    await saveVersion(f, alpha, { id: 'v1', digest: f.store(older) });
    await saveVersion(f, alpha, { id: 'v2', digest: f.store(newer) });
    // The newest version names a capture whose bytes are not stored on this device.
    await saveVersion(f, alpha, { id: 'v3', digest: digestOf(png(3)) });
    const session = (await f.workspace.annotationSessionFor(alpha))!;
    assert.equal(session.selection, 'default');
    assert.equal(session.target.version, 'v2');
    assert.equal(session.target.captureUrl, dataUrl(newer));
    assert.equal(session.target.frame.captureDigest, digestOf(newer));
    assert.deepEqual(session.choices.map((choice) => choice.id), ['v3', 'v2', 'v1'], 'every annotatable version, newest first');
  });

  it('falls back to the newest version that names a capture when no bytes are stored, and says so', async () => {
    const f = durableFixture();
    await saveVersion(f, alpha, { id: 'v1', digest: digestOf(png(1)) });
    await saveVersion(f, alpha, { id: 'v2', digest: digestOf(png(2)) });
    const session = (await f.workspace.annotationSessionFor(alpha))!;
    assert.equal(session.target.version, 'v2');
    assert.equal(session.target.captureUrl, null);
    assert.equal(session.target.thumbnailUrl, null);
  });

  it('skips a stored capture whose bytes are damaged', async () => {
    const f = durableFixture();
    const good = png(1);
    await saveVersion(f, alpha, { id: 'v1', digest: f.store(good) });
    const damaged = digestOf(png(2));
    f.blobs.set(damaged, png(3));
    await saveVersion(f, alpha, { id: 'v2', digest: damaged });
    const session = (await f.workspace.annotationSessionFor(alpha))!;
    assert.equal(session.target.version, 'v1');
    assert.equal(session.target.captureUrl, dataUrl(good));
  });

  it('never anchors marks to a missing capture: versions without a digest are not offered, and none means no session', async () => {
    const f = durableFixture();
    assert.equal(await f.workspace.annotationSessionFor(alpha), null);
    await saveVersion(f, alpha, { id: 'v1' });
    f.contentEvents.notify(alpha.id);
    assert.equal(await f.workspace.annotationSessionFor(alpha), null);
    await saveVersion(f, alpha, { id: 'v2', digest: f.store(png(1)) });
    await saveVersion(f, alpha, { id: 'v3' });
    const session = (await f.workspace.annotationSessionFor(alpha))!;
    assert.equal(session.target.version, 'v2');
    assert.ok(session.target.frame.captureDigest.startsWith('sha256:'), 'never an empty digest');
    assert.deepEqual(session.choices.map((choice) => choice.id), ['v2']);
  });

  it('opens an explicitly chosen version, not the default', async () => {
    const f = durableFixture();
    const first = png(1);
    await saveVersion(f, alpha, { id: 'v1', digest: f.store(first) });
    await saveVersion(f, alpha, { id: 'v2', digest: f.store(png(2)) });
    const session = (await f.workspace.annotationSessionFor(alpha, { selection: 'v1' }))!;
    assert.equal(session.selection, 'explicit');
    assert.equal(session.target.version, 'v1');
    assert.equal(session.target.captureUrl, dataUrl(first));
    assert.equal(session.controller.snapshot.frame?.versionId, 'v1');
    assert.notEqual(await f.workspace.annotationSessionFor(alpha, { selection: 'v1' }), await f.workspace.annotationSessionFor(alpha));
  });

  it('does not infer lineage: a later version based on an earlier one does not change the default, and basedOn is not followed', async () => {
    const f = durableFixture();
    await saveVersion(f, alpha, { id: 'base', digest: f.store(png(1)) });
    await saveVersion(f, alpha, { id: 'derived', digest: f.store(png(2)), basedOn: 'base' });
    await saveVersion(f, alpha, { id: 'unrelated', digest: f.store(png(3)) });
    assert.equal((await f.workspace.annotationSessionFor(alpha))!.target.version, 'unrelated');
    assert.equal((await f.workspace.annotationSessionFor(alpha, { selection: 'derived' }))!.target.version, 'derived');
  });

  it('refuses an unknown version and a version without a capture with classifiable errors', async () => {
    const f = durableFixture();
    await saveVersion(f, alpha, { id: 'with-capture', digest: f.store(png(1)) });
    await saveVersion(f, alpha, { id: 'no-capture' });
    await assert.rejects(f.workspace.annotationSessionFor(alpha, { selection: 'missing' }), (error: unknown) =>
      error instanceof DesignOperationError && error.kind === 'not-found' && error.operation === 'annotations.open' && error.outcome === 'no-effect');
    await assert.rejects(f.workspace.annotationSessionFor(alpha, { selection: 'no-capture' }), (error: unknown) =>
      error instanceof DesignOperationError && error.kind === 'invalid' && error.reason === 'no-capture' && error.section === 'annotations');
  });

  it('keeps the route and the hash apart the way the live frame does', async () => {
    const f = durableFixture();
    await saveVersion(f, alpha, { id: 'v1', digest: f.store(png(1)), route: '/page?tab=2#open' });
    await saveVersion(f, alpha, { id: 'v2', digest: f.store(png(2)), route: '/plain' });
    const hashed = (await f.workspace.annotationSessionFor(alpha, { selection: 'v1' }))!.target.frame;
    assert.deepEqual([hashed.route, hashed.state], ['/page?tab=2', '#open']);
    const plain = (await f.workspace.annotationSessionFor(alpha, { selection: 'v2' }))!.target.frame;
    assert.deepEqual([plain.route, plain.state], ['/plain', '']);
  });

  it('keeps one controller per version across content changes so unsaved marks survive a refresh', async () => {
    const f = durableFixture();
    await saveVersion(f, alpha, { id: 'v1', digest: f.store(png(1)) });
    const before = (await f.workspace.annotationSessionFor(alpha))!;
    await saveVersion(f, alpha, { id: 'v2', digest: f.store(png(2)) });
    const moved = (await f.workspace.annotationSessionFor(alpha))!;
    assert.equal(moved.target.version, 'v2', 'the default follows the newest stored capture');
    const back = (await f.workspace.annotationSessionFor(alpha, { selection: 'v1' }))!;
    assert.equal(back.controller, before.controller);
  });
});

it('copies a saved version through the selected clipboard and reports a rejected write', async () => {
  const f = durableFixture();
  await saveVersion(f, alpha, { id: 'one', digest: f.store(png(1)) });
  let denied = false;
  const copied: string[] = [];
  const workspace = createBridgedWorkspace(f.documents, {
    clipboard: { adapter: 'real', async writeText(text) {
      if (denied) throw Error('Permission denied');
      copied.push(text);
    } },
  });
  const session = await workspace.annotationSessionFor(alpha);
  assert.ok(session);
  assert.deepEqual(copied, []);
  const exported = await session.controller.copy({ title: 'Order review' });
  assert.deepEqual(copied, [exported]);
  denied = true;
  await assert.rejects(session.controller.copy(), /Permission denied/u);
  assert.deepEqual(copied, [exported]);
});
