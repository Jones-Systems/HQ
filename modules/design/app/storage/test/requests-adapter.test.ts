import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { after, before, describe, it } from 'node:test';
import type { Digest, StoragePort as T6StoragePort } from '../../../requests/src/contract.ts';
import { linkOf } from '../../../requests/src/draft.ts';
import { bindWorkspace, type WorkspaceRecords } from '../backing.ts';
import { canonicalBytes, NonCanonicalBytesError } from '../canonical.ts';
import { createRequestsStoragePort, RequestsStorageScopeError } from '../requests.ts';
import { copyClosedStore, crashSweep, makeDir, openAt, proveCleanup, removeDir } from './helpers.ts';
import { cloneT6Context, connectorReturn, imageBytes, newT6Context, t6ReadyDraft, t6Session, t6Store, type T6Context } from './t6-env.ts';

proveCleanup();

const enc = (value: unknown) => canonicalBytes(value);

async function withPort(run: (port: T6StoragePort, root: string, workspace: WorkspaceRecords) => Promise<void>): Promise<void> {
  const dir = makeDir();
  try {
    const root = join(dir, 'store');
    const { storage } = await openAt(root);
    try {
      await run(storage.requests as T6StoragePort, root, storage.workspace);
    } finally {
      await storage.close();
    }
  } finally {
    removeDir(dir);
  }
}

describe('requests adapter: create-only freeze', () => {
  it('creates once, reports an identical retry, and refuses to overwrite a different document', async () => {
    await withPort(async (port, root) => {
      const key = 'design/requests/r1/packets/000001';
      assert.equal(await port.createDocument('workspace', key, enc({ packet: 'first' })), 'created');
      assert.equal(await port.createDocument('workspace', key, enc({ packet: 'first' })), 'exists-identical');
      assert.equal(await port.createDocument('workspace', key, enc({ packet: 'second' })), 'exists-different');
      assert.deepEqual(await port.readDocument('workspace', key), enc({ packet: 'first' }), 'the original bytes survive the refused overwrite');
      const files = readdirSync(join(root, 'generations'), { recursive: true }).map(String).filter((name) => name.endsWith('.json') && name.includes('docs'));
      assert.ok(files.some((name) => readFileSync(join(root, 'generations', name), 'utf8').includes('first')));
      assert.equal(files.some((name) => readFileSync(join(root, 'generations', name), 'utf8').includes('second')), false);
    });
  });

  it('keeps writeDocument as a plain replace, and reads back the exact bytes', async () => {
    await withPort(async (port) => {
      const key = 'design/requests/r1/draft';
      await port.writeDocument('workspace', key, enc({ revision: 1 }));
      await port.writeDocument('workspace', key, enc({ revision: 2, text: 'é🎯' }));
      assert.deepEqual(await port.readDocument('workspace', key), enc({ revision: 2, text: 'é🎯' }));
      assert.equal(await port.readDocument('workspace', 'design/requests/r1/none'), null);
      assert.deepEqual(await port.listDocuments('workspace', 'design/requests/'), [key]);
    });
  });

  it('refuses bytes that are not canonical JSON and keys outside its scope', async () => {
    await withPort(async (port) => {
      await assert.rejects(port.writeDocument('workspace', 'design/requests/r1/draft', new TextEncoder().encode('{"b":1,"a":2}')), NonCanonicalBytesError);
      await assert.rejects(port.createDocument('workspace', 'design/requests/r1/draft', new TextEncoder().encode('not json')), NonCanonicalBytesError);
      for (const key of ['design/connector/outbox/d1', 'workspace', 'design/requestsX/a']) {
        await assert.rejects(port.readDocument('workspace', key), RequestsStorageScopeError, key);
        await assert.rejects(port.createDocument('workspace', key, enc({})), RequestsStorageScopeError, key);
      }
      const drafts = port.draftDocuments!;
      for (const key of ['design/requests/r1/packets/000001', 'design/requests/../draft', 'design/projects/r1/draft']) {
        await assert.rejects(drafts.read(key), RequestsStorageScopeError, key);
        await assert.rejects(drafts.write(key, enc({}), null), RequestsStorageScopeError, key);
      }
      await assert.rejects(drafts.write('design/requests/r1/draft', enc({}), undefined as never), RequestsStorageScopeError);
      assert.deepEqual(await port.listDocuments('workspace', 'design/requests/'), []);
      await assert.rejects(port.listDocuments('workspace', 'design/'), RequestsStorageScopeError);
    });
  });

  it('stores blobs by sha256 digest and appends events idempotently by eventId', async () => {
    await withPort(async (port) => {
      const digest = await port.putBlob(imageBytes(3));
      assert.match(digest, /^sha256:[0-9a-f]{64}$/u);
      assert.deepEqual(await port.getBlob(digest), imageBytes(3));
      assert.equal(await port.getBlob('sha256:' + '0'.repeat(64) as never), null);
      const stream = 'design/requests/r1/review';
      await port.appendEvent('workspace', stream, enc({ eventId: 'e1', decision: 'accept' }));
      await port.appendEvent('workspace', stream, enc({ eventId: 'e1', decision: 'accept' })); // retry after an unknown outcome
      await port.appendEvent('workspace', stream, enc({ eventId: 'e2', decision: 'defer' }));
      assert.deepEqual(await port.readEvents('workspace', stream), [enc({ eventId: 'e1', decision: 'accept' }), enc({ eventId: 'e2', decision: 'defer' })]);
      assert.deepEqual(await port.readEvents('workspace', 'design/requests/r2/review'), []);
    });
  });

  it('has no cache namespace unless one is supplied, and never puts events there', async () => {
    const dir = makeDir();
    try {
      const { store, storage } = await openAt(join(dir, 'store'));
      try {
        const workspaceOnly = createRequestsStoragePort({ workspace: await bindWorkspace(store) });
        await assert.rejects(workspaceOnly.readDocument('cache', 'design/requests/x'), RequestsStorageScopeError);
        await assert.rejects(storage.requests.appendEvent('cache', 'design/requests/x/review', enc({})), RequestsStorageScopeError);
        await storage.requests.writeDocument('cache', 'design/requests/x', enc({ cached: true }));
        assert.equal(await storage.requests.readDocument('workspace', 'design/requests/x'), null, 'a cache write is invisible to the workspace');
        assert.deepEqual(await storage.requests.readDocument('cache', 'design/requests/x'), enc({ cached: true }));
      } finally {
        await storage.close();
      }
    } finally {
      removeDir(dir);
    }
  });
});

describe('request draft document revisions across independent clients', () => {
  let readySeedDir: string | null = null;
  let readySeedRoot = '';
  let readySeedContext!: T6Context;
  let readyRequestId!: Awaited<ReturnType<typeof t6ReadyDraft>>['requestId'];

  before(async () => {
    readySeedDir = makeDir();
    readySeedRoot = join(readySeedDir, 'store');
    readySeedContext = newT6Context();
    const { storage } = await openAt(readySeedRoot);
    try {
      const { requestId } = await t6ReadyDraft(t6Store(storage.requests as T6StoragePort, readySeedContext), readySeedContext);
      readyRequestId = requestId;
    } finally {
      await storage.close();
    }
  });
  after(() => {
    if (readySeedDir) { removeDir(readySeedDir); readySeedDir = null; }
  });

  async function withReady(run: (ctx: {
    readonly port: T6StoragePort;
    readonly workspace: WorkspaceRecords;
    readonly context: T6Context;
    readonly requestId: typeof readyRequestId;
    readonly openSession: (overridePort?: T6StoragePort, overrideContext?: T6Context) => ReturnType<typeof t6Session>;
  }) => Promise<void>): Promise<void> {
    const dir = makeDir();
    try {
      const root = copyClosedStore(readySeedRoot, join(dir, 'store'));
      const { storage } = await openAt(root);
      try {
        const port = storage.requests as T6StoragePort;
        const context = cloneT6Context(readySeedContext);
        await run({
          port,
          workspace: storage.workspace,
          context,
          requestId: readyRequestId,
          openSession: (overridePort = port, overrideContext = context) => t6Session(t6Store(overridePort, overrideContext), overrideContext, readyRequestId),
        });
      } finally {
        await storage.close();
      }
    } finally {
      removeDir(dir);
    }
  }

  it('rejects a writer overtaken after its base check and pins the version chosen in review', async () => {
    await withReady(async ({ port, workspace, requestId, openSession }) => {
      const first = await openSession();
      const key = `design/requests/${requestId}/draft`;
      const attempts: (number | null | undefined)[] = [];
      const secondPort = createRequestsStoragePort<Digest>({ workspace: {
        ...workspace,
        async putDocument(key, value, options) {
          attempts.push(options?.expectedRevision);
          if (attempts.length === 1) await first.flush();
          return workspace.putDocument(key, value, options);
        },
      } });
      const other = newT6Context();
      const second = await t6Session(t6Store(secondPort, other), other, requestId);
      first.edit({ type: 'set-title', title: 'Winner' });
      second.edit({ type: 'set-title', title: 'Local alternative' });
      const local = second.draftBytes();
      await second.flushPending();
      await second.flush();
      assert.deepEqual(attempts, [2], 'three coalesced edits advanced the document just once after creation');
      assert.equal(second.state.unknown, true);
      assert.deepEqual(second.draftBytes(), local);
      assert.deepEqual(await port.readDocument('workspace', key), first.draftBytes());
      await second.reconcile();
      const reviewed = second.state.conflictingDraft!;
      assert.equal(reviewed.title, 'Winner');
      await port.writeDocument('workspace', key, first.draftBytes()!);
      first.edit({ type: 'set-title', title: 'Edit from the old base' });
      await first.flush();
      assert.equal(first.state.unknown, true, 'preflight cannot adopt a newer revision with the same bytes');
      await second.useSavedDraft(reviewed);
      assert.equal(second.state.conflictingDraft, null, 'same bytes at a later revision require a new choice');
      assert.deepEqual(second.draftBytes(), local);
      await second.reconcile();
      await second.useSavedDraft(second.state.conflictingDraft!);
      second.edit({ type: 'set-title', title: 'After review' });
      await second.flush();
      assert.deepEqual(attempts, [2, 4]);
      assert.deepEqual(await port.readDocument('workspace', key), second.draftBytes());
    });
  });

  it('cannot resurrect a draft when another client freezes before the delayed put', async () => {
    await withReady(async ({ port, workspace, context, requestId, openSession }) => {
      const session = await openSession();
      let attempts = 0;
      const delayed = createRequestsStoragePort<Digest>({ workspace: {
        ...workspace,
        async putDocument(key, value, options) {
          if (++attempts === 1) await session.freeze();
          return workspace.putDocument(key, value, options);
        },
      } });
      const editor = await t6Session(t6Store(delayed, context), context, requestId);
      editor.edit({ type: 'set-title', title: 'Late edit' });
      await editor.flush();
      await editor.reconcile();
      await editor.flushPending();
      assert.equal(attempts, 1);
      assert.equal(editor.state.draft?.title, 'Late edit');
      assert.equal(editor.state.unknown, true);
      assert.equal(session.state.draft?.origin, 'continuation');
      const reviewed = editor.state.draftRecovery!;
      assert.equal(reviewed.documentRevision, 3);
      assert.deepEqual(reviewed.saved, session.state.draft);
      assert.deepEqual(reviewed.local, editor.state.draft);
      session.edit({ type: 'set-intent', intent: 'Only in the continuation' });
      await session.flush();
      await editor.useSavedDraft(reviewed.saved);
      assert.equal(editor.state.draftRecovery, null);
      assert.equal(editor.state.draft?.title, 'Late edit');
      assert.equal(editor.state.unknown, true);
      await editor.reconcile();
      await editor.useSavedDraft(editor.state.conflictingDraft!);
      assert.equal(editor.state.unknown, false);
      assert.equal(editor.state.save, 'saved');
      assert.equal(attempts, 1, 'a reviewed discard never writes the old draft');
      assert.deepEqual(editor.draftBytes(), session.draftBytes());
      const reopened = await t6Store(port, context).open(requestId);
      assert.equal(reopened.packets.length, 1);
      assert.equal(reopened.packets[0]!.title, 'Tighten home heading');
      assert.ok(Object.isFrozen(reopened.packets[0]));
      assert.equal(reopened.draft?.intent, 'Only in the continuation');
      assert.equal(reopened.draftDocumentRevision, 4);
    });
  });

  it('preserves a competing save that beats freeze cleanup, including on recovery', async () => {
    await withReady(async ({ port, workspace, context, requestId }) => {
      const freezing = createRequestsStoragePort<Digest>({ workspace: {
        ...workspace,
        async putDocument(key, value, options) {
          if (key.includes('/packets/')) {
            const editor = await t6Session(t6Store(port, context), context, requestId);
            editor.edit({ type: 'set-title', title: 'Concurrent save' });
            await editor.flush();
          }
          return workspace.putDocument(key, value, options);
        },
      } });
      const freezer = await t6Session(t6Store(freezing, context), context, requestId);
      freezer.edit({ type: 'set-title', title: 'Frozen title' });
      freezer.edit({ type: 'set-intent', intent: 'Included in the freeze' });
      const packet = await freezer.freeze();
      assert.equal(packet?.title, 'Frozen title');
      assert.equal(freezer.state.unknown, true);
      await freezer.reconcile();
      const review = freezer.state.draftRecovery!;
      assert.ok(review.readOnly);
      assert.equal(review.local.title, 'Frozen title');
      assert.equal(review.saved.title, 'Concurrent save');
      await freezer.useSavedDraft(review.saved);
      assert.equal(freezer.state.save, 'saved');
      assert.equal(freezer.state.unknown, false);
      assert.ok(freezer.state.readOnly);
      assert.equal(freezer.edit({ type: 'set-title', title: 'Must stay read-only' }), false);
      assert.equal(await freezer.freeze(), null);
      const reopened = await t6Store(port, context).open(requestId);
      assert.ok(reopened.readOnly);
      assert.deepEqual(reopened.packets, [packet]);
      assert.equal(reopened.draft?.title, 'Concurrent save');
      assert.equal(reopened.draft?.intent, 'Included in the freeze');
      assert.equal(reopened.draftDocumentRevision, 4);
    });
  });

  it('reviews the exact Revise that beat freeze cleanup without rewriting either result', () => reviewRace(false));
  it('recognizes another Revise of a revision while the same input is frozen', () => reviewRace(true));

  async function reviewRace(reviseFirst: boolean) {
    await withReady(async ({ port, workspace, context, requestId, openSession }) => {
      const reviser = await openSession();
      const first = (await reviser.freeze())!;
      const returned = connectorReturn(linkOf(first));
      if (reviseFirst) assert.ok(await reviser.review(returned, 'revise'));
      reviser.edit({ type: 'set-intent', intent: 'Edited before both decisions' });
      await reviser.flush();
      const input = reviser.state.draft!;
      const root = `design/requests/${requestId}`;
      const key = `${root}/draft`;
      const packetKey = `${root}/packets/000002`;
      const writes: [string, number | null | undefined][] = [];
      const freezing = createRequestsStoragePort<Digest>({ workspace: {
        ...workspace,
        async putDocument(name, value, options) {
          writes.push([name, options?.expectedRevision]);
          if (name === packetKey) await reviser.review(returned, 'revise');
          return workspace.putDocument(name, value, options);
        },
      } });
      const freezer = await t6Session(t6Store(freezing, context), context, requestId);
      const second = (await freezer.freeze())!;
      const decision = reviser.state.reviews.at(-1)!;
      const local = freezer.draftBytes();
      const winner = { revision: reviseFirst ? 6 : 5, bytes: reviser.draftBytes()! };
      assert.equal(input.origin, reviseFirst ? 'revision' : 'continuation');
      assert.equal(reviser.state.reviews.length, reviseFirst ? 2 : 1);
      assert.equal(second.lineage.draft.draftId, input.draftId);
      assert.equal(reviser.state.draft?.draftId, decision.revisionDraftId);
      assert.deepEqual(reviser.state.draft?.continuesFrom, linkOf(first));
      assert.deepEqual(freezer.state.draft?.continuesFrom, linkOf(second));
      assert.deepEqual(await port.draftDocuments!.read(key), winner);
      assert.equal(freezer.state.unknown, true);
      await freezer.reconcile();
      const choice = freezer.state.draftRecovery;
      assert.ok(choice?.readOnly, 'the competing revision must be reviewable while both records stay read-only');
      assert.deepEqual(choice.saved, reviser.state.draft);
      assert.deepEqual(enc(choice.local), local);
      assert.equal(choice.unconfirmed, true);
      assert.equal(freezer.state.save, 'error');
      await freezer.flushPending();
      assert.equal(await freezer.freeze(), null);

      // A real event and matching IDs alone cannot prove which draft won.
      for (const observed of [
        { ...winner, bytes: enc({ ...choice.saved, intent: 'Different text at the same revision' }) },
        { ...winner, revision: winner.revision + 1 },
        { revision: winner.revision + 2, bytes: enc({ ...choice.saved, revision: 1 }) },
        { revision: winner.revision + 1, bytes: enc({ ...choice.saved, revision: 1, createdAt: first.frozenAt }) },
        { revision: winner.revision + 1, bytes: enc({ ...choice.saved, revision: 1,
          sources: choice.saved.sources.map(source => ({ ...source, projectId: 'another-project' })) }) },
      ]) {
        const changed = await t6Store({ ...freezing, draftDocuments: {
          ...freezing.draftDocuments!, read: async () => observed,
        } }, context).open(requestId);
        assert.ok(changed.readOnly);
        assert.equal(changed.freezeConflict, false);
        assert.deepEqual(changed.draftBytes, observed.bytes);
      }
      // Neither the packet digest nor the replacement includes the input's update time.
      const changedInput = await t6Store({ ...freezing, async readDocument(ns, name) {
        const bytes = await freezing.readDocument(ns, name);
        if (name !== packetKey || !bytes) return bytes;
        const record = JSON.parse(new TextDecoder().decode(bytes));
        record.consumedDraft.updatedAt = first.frozenAt;
        return enc(record);
      } }, context).open(requestId);
      assert.ok(changedInput.readOnly);
      assert.equal(changedInput.freezeConflict, false);

      // A later review changes the snapshot even though the draft still matches.
      const later = { ...decision, eventId: 'another-review', decision: 'defer', revisionDraftId: undefined };
      await port.appendEvent('workspace', `${root}/review`, enc(later));
      await freezer.useSavedDraft(choice.saved);
      assert.equal(freezer.state.conflictingDraft, null);
      assert.equal(freezer.state.unknown, true);
      assert.deepEqual(freezer.draftBytes(), local);
      await freezer.reconcile();
      const fresh = freezer.state.draftRecovery;
      assert.ok(fresh && fresh !== choice);
      await freezer.useSavedDraft(fresh.saved);
      assert.equal(freezer.state.unknown, false);
      assert.equal(freezer.state.save, 'saved');
      assert.equal(freezer.editable, false);
      assert.deepEqual(freezer.draftBytes(), winner.bytes);
      const reopened = await t6Store(freezing, context).open(requestId);
      assert.ok(reopened.readOnly);
      assert.equal(reopened.freezeConflict, true);
      assert.deepEqual(reopened.recovered, []);
      assert.deepEqual(reopened.packets, [first, second]);
      assert.deepEqual(reopened.history[1], input);
      assert.deepEqual(reopened.draft, reviser.state.draft);
      assert.deepEqual(reopened.reviews.map(event => event.eventId), [...reviser.state.reviews.map(event => event.eventId), later.eventId]);
      assert.deepEqual(reopened.candidates, [returned]);
      assert.deepEqual(reopened.sends, []);
      assert.deepEqual(await port.draftDocuments!.read(key), winner);
      assert.deepEqual(writes, [[packetKey, null], [key, winner.revision - 1]], 'only the freeze and its rejected CAS');

      // The winner's cached editor can accept another edit before seeing packet 2.
      assert.equal(reviser.edit({ type: 'set-intent', intent: 'Typed after the competing freeze' }), true);
      const edits = reviser.draftBytes();
      await reviser.flushPending();
      assert.equal(reviser.state.unknown, true);
      await reviser.reconcile();
      const recovery = reviser.state.draftRecovery;
      assert.ok(recovery?.readOnly);
      assert.deepEqual(enc(recovery.local), edits);
      assert.deepEqual(enc(recovery.saved), winner.bytes);
      assert.equal(recovery.documentRevision, winner.revision);
      assert.equal(recovery.unconfirmed, false);
      await reviser.useSavedDraft(recovery.saved);
      assert.equal(reviser.state.unknown, false);
      assert.equal(reviser.editable, false);
      assert.deepEqual(reviser.draftBytes(), winner.bytes);
      assert.deepEqual(await port.draftDocuments!.read(key), winner);
    });
  }

  it('offers the saved Revise after a lost receipt and a concurrent Freeze', () => finishRace('receipt'));
  it('refreshes a stale Freeze choice when a pending edit commits', () => finishRace('edit'));

  async function finishRace(race: 'receipt' | 'edit') {
    await withReady(async ({ port, context, requestId, openSession }) => {
      const session = await openSession();
      const first = (await session.freeze())!;
      const returned = connectorReturn(linkOf(first));
      assert.ok(await session.review(returned, 'revise'));
      session.edit({ type: 'set-intent', intent: 'Reviewed revision' });
      await session.flush();
      const key = `design/requests/${requestId}/draft`;
      const documents = port.draftDocuments!;
      const input = (await documents.read(key))!;
      const attempts: (number | null)[] = [];
      let arrive!: () => void, release!: () => void;
      const arrived = new Promise<void>(resolve => { arrive = resolve; });
      const released = new Promise<void>(resolve => { release = resolve; });
      let editing: Promise<void> | undefined;
      const reviser = await t6Session(t6Store({ ...port, draftDocuments: {
        read: name => documents.read(name),
        async write(name, bytes, revision) {
          attempts.push(revision);
          if (revision === input.revision + 1) {
            arrive();
            await released;
          }
          const saved = await documents.write(name, bytes, revision);
          if (race === 'receipt') throw new Error('Reply lost after write');
          return saved;
        },
      } }, context), context, requestId);
      const freezer = await t6Session(t6Store({ ...port, async createDocument(ns, name, bytes) {
        if (name.endsWith('/packets/000002')) {
          assert.ok(await reviser.review(returned, 'revise'));
          if (race === 'edit') {
            reviser.edit({ type: 'set-title', title: 'Two edits' });
            reviser.edit({ type: 'set-intent', intent: 'One more saved change' });
            editing = reviser.flushPending();
            await Promise.race([arrived, editing]);
            assert.equal(reviser.state.save, 'saving');
          }
        }
        return port.createDocument(ns, name, bytes);
      } }, context), context, requestId);
      assert.ok(await freezer.freeze());
      const held = race === 'receipt' ? reviser : freezer;
      const local = held.draftBytes();
      const winner = (await documents.read(key))!;
      assert.equal(winner.revision, input.revision + 1);
      assert.equal(held.state.unknown, true);
      await held.reconcile();
      const choice = held.state.draftRecovery;
      assert.ok(choice?.readOnly && choice.unconfirmed);
      assert.deepEqual(enc(choice.saved), winner.bytes);
      if (race === 'receipt') {
        assert.deepEqual(local, winner.bytes);
      } else {
        release();
        await editing;
        assert.equal(reviser.state.save, 'saved');
        await held.useSavedDraft(choice.saved);
        assert.equal(held.state.unknown, true);
        assert.deepEqual(held.draftBytes(), local);
        assert.equal(held.state.draftRecovery, null);
        await held.reconcile();
      }
      const reviewed = held.state.draftRecovery;
      assert.ok(reviewed?.readOnly);
      const final = (await documents.read(key))!;
      assert.deepEqual(enc(reviewed.local), local);
      assert.deepEqual(enc(reviewed.saved), final.bytes);
      assert.equal(final.revision, input.revision + (race === 'edit' ? 2 : 1));
      if (race === 'edit') assert.equal(reviewed.saved.intent, 'One more saved change');
      await held.useSavedDraft(reviewed.saved);
      assert.equal(held.state.unknown, false);
      assert.equal(held.editable, false);
      assert.deepEqual(held.draftBytes(), final.bytes);
      assert.deepEqual((await t6Store(port, context).open(requestId)).draftBytes, final.bytes);
      assert.deepEqual(await documents.read(key), final);
      assert.deepEqual(attempts, race === 'edit' ? [input.revision, input.revision + 1] : [input.revision]);
    });
  }

  it('retries a refusal explicitly and reconciles a lost reply without replaying or losing newer edits', async () => {
    await withReady(async ({ port, workspace, context, requestId }) => {
      const attempts: (number | null | undefined)[] = [];
      const unreliable: WorkspaceRecords = {
        ...workspace,
        async putDocument(key, value, options) {
          attempts.push(options?.expectedRevision);
          if (attempts.length === 1) throw Object.assign(new Error('Unavailable'), { kind: 'unavailable' });
          const receipt = await workspace.putDocument(key, value, options);
          if (attempts.length === 2) {
            editor.edit({ type: 'set-title', title: 'Typed while saving' });
            context.scheduler.advance(400);
            throw new Error('Lost reply');
          }
          return receipt;
        },
      };
      const editor = await t6Session(t6Store(createRequestsStoragePort<Digest>({ workspace: unreliable }), context), context, requestId);
      editor.edit({ type: 'set-title', title: 'First attempt' });
      assert.equal(await editor.freeze(), null);
      assert.equal(editor.state.unknown, false);
      assert.equal(editor.state.save, 'error');
      await editor.flushPending();
      assert.equal(await editor.freeze(), null);
      assert.deepEqual(attempts, [2]);
      await editor.flush();
      await editor.flushPending();
      assert.equal(editor.state.unknown, true);
      await editor.reconcile();
      assert.equal(editor.state.unknown, false);
      assert.equal(editor.state.save, 'error');
      assert.equal(editor.state.draft?.title, 'Typed while saving');
      assert.deepEqual(attempts, [2, 2]);
      await editor.flush();
      assert.deepEqual(attempts, [2, 2, 3]);
      assert.equal(editor.state.save, 'saved');
      assert.deepEqual(await port.readDocument('workspace', `design/requests/${requestId}/draft`), editor.draftBytes());
    });
  });

  it('holds a mismatched acknowledgement even if a later revision contains identical bytes', async () => {
    await withReady(async ({ port, workspace, context, requestId }) => {
      const key = `design/requests/${requestId}/draft`;
      let attempts = 0;
      const mismatched = createRequestsStoragePort<Digest>({ workspace: {
        ...workspace,
        async putDocument(key, value, options) {
          attempts++;
          const receipt = await workspace.putDocument(key, value, options);
          return { ...receipt, value: { unrelated: true } };
        },
      } });
      const editor = await t6Session(t6Store(mismatched, context), context, requestId);
      editor.edit({ type: 'set-title', title: 'Unconfirmed edit' });
      await editor.flush();
      assert.equal(editor.state.unknown, true);
      await port.writeDocument('workspace', key, editor.draftBytes()!);
      await editor.reconcile();
      await editor.flush();
      assert.equal(editor.state.unknown, true);
      assert.equal(editor.state.conflictingDraft, null);
      const review = editor.state.draftRecovery!;
      assert.equal(review.documentRevision, 4);
      assert.equal(review.unconfirmed, true);
      assert.deepEqual(review.local, review.saved);
      assert.equal(editor.state.save, 'error');
      await editor.useSavedDraft(review.saved);
      assert.equal(editor.state.unknown, false);
      assert.equal(editor.state.save, 'saved');
      assert.equal(editor.state.savedAt, null, 'choosing a later revision does not acknowledge the original attempt');
      assert.equal(attempts, 1);
    });
  });

  it('keeps typing during a lost reply until the current revision is reviewed and checked again', async () => {
    await withReady(async ({ port, context, requestId }) => {
      const drafts = port.draftDocuments!;
      let attempts = 0;
      const delayed = t6Store({ ...port, draftDocuments: {
        read: drafts.read,
        async write(key, bytes, revision) {
          attempts++;
          await drafts.write(key, bytes, revision);
          editor.edit({ type: 'set-intent', intent: 'Only on this device' });
          const next = await t6Session(t6Store(port, context), context, requestId);
          next.edit({ type: 'set-title', title: 'Another writer' });
          await next.flush();
          throw new Error('Lost reply');
        },
      } }, context);
      const editor = await t6Session(delayed, context, requestId);
      editor.edit({ type: 'set-title', title: 'First edit' });
      await editor.flushPending();
      await editor.reconcile();
      const review = editor.state.draftRecovery!;
      assert.equal(review.local.intent, 'Only on this device');
      assert.equal(review.saved.title, 'Another writer');
      assert.equal(review.unconfirmed, true);
      assert.equal(editor.state.unknown, true);
      assert.equal(await editor.freeze(), null);
      await editor.flush();
      const read = delayed.open.bind(delayed);
      delayed.open = async (...args) => {
        const snapshot = await read(...args);
        await drafts.write(`design/requests/${requestId}/draft`, enc(review.saved), review.documentRevision!);
        return snapshot;
      };
      await editor.useSavedDraft(review.saved);
      assert.equal(editor.state.draftRecovery, null, 'the final exact read catches even identical bytes at a different revision');
      assert.equal(editor.state.unknown, true);
      assert.deepEqual(editor.state.draft, review.local);
      delayed.open = read;
      await editor.reconcile();
      await editor.useSavedDraft(editor.state.conflictingDraft!);
      assert.equal(editor.state.save, 'saved');
      assert.equal(editor.state.draft?.title, 'Another writer');
      assert.equal(attempts, 1);
    });
  });

  it('a save between the final draft check and Revise append wins through restart, stale review and discard', async () => {
    await withReady(async ({ port, context, requestId, openSession }) => {
      const writer = await openSession();
      const packet = (await writer.freeze())!;
      const key = `design/requests/${requestId}/draft`;
      const drafts = port.draftDocuments!;
      const attempts: (number | null)[] = [];
      let appends = 0;
      const racing: T6StoragePort = {
        ...port,
        async appendEvent(ns, stream, bytes) {
          if (++appends === 1) {
            writer.edit({ type: 'set-intent', intent: 'Saved by the other editor' });
            await writer.flush();
          }
          await port.appendEvent(ns, stream, bytes);
        },
        draftDocuments: {
          read: drafts.read,
          async write(key, bytes, revision) {
            attempts.push(revision);
            return drafts.write(key, bytes, revision);
          },
        },
      };
      const editor = await t6Session(t6Store(racing, context), context, requestId);
      const checked = editor.state.draft!;
      const returned = connectorReturn(linkOf(packet));
      const decision = (await editor.review(returned, 'revise'))!;
      const local = editor.draftBytes();
      assert.equal(editor.state.draft?.draftId, decision.revisionDraftId);
      assert.equal(editor.state.draft?.intent, checked.intent);
      assert.equal(editor.state.unknown, true);
      assert.equal(editor.state.save, 'error');
      assert.deepEqual(attempts, [3]);
      const winner = { revision: 4, bytes: writer.draftBytes() };
      assert.deepEqual(await drafts.read(key), winner);

      const reopened = await t6Store(racing, context).open(requestId);
      assert.deepEqual(reopened.reviews, [decision]);
      assert.equal(reopened.revisionConflict, decision.eventId);
      assert.deepEqual(reopened.draft, writer.state.draft);
      assert.deepEqual(reopened.recovered, []);
      assert.equal(reopened.readOnly, null);
      await editor.reconcile();
      await editor.flushPending();
      const stale = editor.state.draftRecovery!;
      assert.deepEqual(stale.saved, writer.state.draft);
      assert.equal(stale.local.createdAt, decision.at);
      assert.equal(stale.local.updatedAt, decision.at);
      assert.equal(editor.state.unknown, true);
      assert.deepEqual(editor.draftBytes(), local);
      assert.deepEqual(await drafts.read(key), winner);
      writer.edit({ type: 'set-title', title: 'Newer again' });
      await writer.flush();
      await editor.useSavedDraft(stale.saved);
      assert.equal(editor.state.unknown, true);
      assert.deepEqual(editor.draftBytes(), local);
      await editor.reconcile();
      await editor.useSavedDraft(editor.state.conflictingDraft!);
      assert.equal(editor.state.unknown, false);
      assert.equal(editor.state.save, 'saved');
      assert.deepEqual(editor.draftBytes(), writer.draftBytes());
      assert.deepEqual(await drafts.read(key), { revision: 5, bytes: writer.draftBytes() });
      assert.deepEqual(attempts, [3], 'only the rejected conditional replacement was attempted');
      assert.equal(appends, 1);

      // The conflict neither replays nor permanently locks the winning draft.
      const next = (await editor.review(returned, 'revise'))!;
      assert.notEqual(next.revisionDraftId, decision.revisionDraftId);
      const fresh = await t6Store(racing, context).open(requestId);
      assert.deepEqual(fresh.reviews, [decision, next]);
      assert.equal(fresh.revisionConflict, undefined);
      assert.equal(fresh.draft?.draftId, next.revisionDraftId);
      assert.equal(fresh.draft?.title, 'Newer again');
      assert.equal(fresh.draft?.intent, 'Saved by the other editor');
      assert.deepEqual(fresh.sends, []);
      assert.deepEqual(attempts, [3, 5]);
    });
  });

  it('a lost Revise reply cannot replay against identical input bytes written at a later revision', async () => {
    await withReady(async ({ port, context, requestId, openSession }) => {
      const session = await openSession();
      const packet = (await session.freeze())!;
      const key = `design/requests/${requestId}/draft`;
      const original = session.draftBytes()!;
      const editor = await t6Session(t6Store({
        ...port,
        async appendEvent(ns, stream, bytes) {
          await port.writeDocument('workspace', key, original);
          await port.appendEvent(ns, stream, bytes);
          throw new Error('Lost decision reply');
        },
      }, context), context, requestId);
      assert.equal(await editor.review(connectorReturn(linkOf(packet)), 'revise'), null);
      await editor.reconcile();
      assert.equal(editor.state.unknown, true);
      assert.equal(editor.state.draftRecovery!.documentRevision, 4);
      assert.equal(editor.state.conflictingDraft, null);
      await editor.useSavedDraft(editor.state.draftRecovery!.saved);
      assert.equal(editor.state.unknown, false);
      assert.equal(editor.state.reviews.length, 1);
      assert.deepEqual(await port.draftDocuments!.read(key), { bytes: original, revision: 4 });
    });
  });

  it('drains a suspended save and later typing before Revise, then recovers the exact replacement at the event time', async () => {
    await withReady(async ({ port, context, requestId, openSession }) => {
      const session = await openSession();
      const packet = (await session.freeze())!;
      const drafts = port.draftDocuments!;
      const revisions: (number | null)[] = [];
      let release!: () => void;
      let started!: () => void;
      const pending = new Promise<void>(resolve => { release = resolve; });
      const saving = new Promise<void>(resolve => { started = resolve; });
      let attempted: Uint8Array | undefined;
      const store = t6Store({ ...port, draftDocuments: {
        read: drafts.read,
        async write(key, bytes, revision) {
          revisions.push(revision);
          if (revisions.length === 1) { started(); await pending; }
          if (revisions.length === 3) {
            attempted = bytes;
            throw new Error('Stopped before writing the revision draft');
          }
          return drafts.write(key, bytes, revision);
        },
      } }, context);
      const editor = await t6Session(store, context, requestId);
      editor.edit({ type: 'set-title', title: 'First save' });
      const drain = editor.flushPending();
      await saving;
      editor.edit({ type: 'set-intent', intent: 'Typed during the save' });
      const decision = editor.review(connectorReturn(linkOf(packet)), 'revise', 'Keep both edits');
      assert.equal(editor.editable, false);
      assert.equal(context.scheduler.pending, 0);
      release();
      await drain;
      const event = (await decision)!;
      assert.deepEqual(revisions, [3, 4, 5]);
      assert.equal(editor.state.unknown, true);
      assert.deepEqual(attempted, editor.draftBytes());
      assert.equal(editor.state.draft?.title, 'First save');
      assert.equal(editor.state.draft?.intent, 'Typed during the save');
      assert.equal(editor.state.draft?.createdAt, event.at);
      context.clock.now();
      await editor.reconcile();
      assert.equal(editor.state.save, 'saved');
      assert.equal(editor.state.unknown, false);
      assert.deepEqual(revisions, [3, 4, 5, 5]);
      assert.deepEqual(editor.draftBytes(), attempted);
      const reopened = await t6Store(port, context).open(requestId);
      assert.equal(reopened.draftDocumentRevision, 6);
      assert.deepEqual(reopened.draftBytes, attempted);
      assert.deepEqual(reopened.reviews, [event]);
      assert.deepEqual(reopened.sends, []);
    });
  });
});

describe('requests adapter: the real PR33 RequestStore over the real file store', () => {
  it('freezes, survives a reopen, and refuses a second freeze of the same slot', async () => {
    const dir = makeDir();
    try {
      const root = join(dir, 'store');
      const context = newT6Context();
      const first = await openAt(root);
      const store = t6Store(first.storage.requests as T6StoragePort, context);
      const { requestId, session } = await t6ReadyDraft(store, context);
      const stale = session.state.draft!;
      const packet = (await session.freeze())!;
      assert.equal(packet.lineage.sequence, 1);
      await first.storage.close();

      const second = await openAt(root);
      const reopened = t6Store(second.storage.requests as T6StoragePort, context);
      const snapshot = await reopened.open(requestId);
      assert.equal(snapshot.packets.length, 1);
      assert.equal(snapshot.packets[0]!.authoringDigest, packet.authoringDigest);
      assert.equal(snapshot.history.length, 1, 'the consumed draft is kept as local history');
      assert.equal(snapshot.readOnly, null);
      // A second writer holding the consumed draft cannot take the slot or replace the packet.
      await assert.rejects(reopened.freeze(stale), (error) => error instanceof Error && error.name === 'StaleDraftError');
      const key = `design/requests/${requestId}/packets/000001`;
      const before = await second.storage.requests.readDocument('workspace', key);
      assert.equal(await second.storage.requests.createDocument('workspace', key, enc({ forged: true })), 'exists-different');
      assert.deepEqual(await second.storage.requests.readDocument('workspace', key), before);
      await second.storage.close();
    } finally {
      removeDir(dir);
    }
  });

  for (const tear of [false, true]) {
    it(`crash at every filesystem call of freeze leaves the request either unfrozen or recoverable (${tear ? 'torn' : 'clean'} writes)`, async () => {
      const report = await crashSweep({
        makeContext: newT6Context,
        cloneContext: cloneT6Context,
        setup: async (storage, context) => {
          const store = t6Store(storage.requests as T6StoragePort, context);
          await t6ReadyDraft(store, context);
        },
        act: async (storage, context) => {
          const store = t6Store(storage.requests as T6StoragePort, context);
          const snapshot = await store.open('fx-request-0001' as never);
          await store.freeze(snapshot.draft!);
        },
        observe: async (storage, context) => {
          const store = t6Store(storage.requests as T6StoragePort, context);
          const snapshot = await store.open('fx-request-0001' as never); // open completes an interrupted freeze
          assert.equal(snapshot.readOnly, null);
          return { packets: snapshot.packets.map((packet) => packet.authoringDigest.length), draft: snapshot.draft?.continuesFrom ? 'continuation' : 'original', history: snapshot.history.length };
        },
      }, tear);
      assert.ok(report.crashPoints > 5, `swept ${report.crashPoints} crash points`);
      assert.ok(report.old > 0 && report.fresh > 0, 'both outcomes were reached');
    });
  }

  it('keeps the session API working over the adapter (edit, flush, restart)', async () => {
    const dir = makeDir();
    try {
      const root = join(dir, 'store');
      const context = newT6Context();
      const first = await openAt(root);
      const store = t6Store(first.storage.requests as T6StoragePort, context);
      const { requestId, session } = await t6ReadyDraft(store, context, 'Original title');
      session.edit({ type: 'set-title', title: 'Edited title' });
      await session.flush();
      await first.storage.close();
      const second = await openAt(root);
      const again = await t6Session(t6Store(second.storage.requests as T6StoragePort, context), context, requestId);
      assert.equal(again.state.draft?.title, 'Edited title');
      await second.storage.close();
    } finally {
      removeDir(dir);
    }
  });
});
