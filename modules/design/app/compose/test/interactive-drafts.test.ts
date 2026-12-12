import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { CatalogEntry } from '@hq/contracts/catalog';
import type { DesignServiceParams, JsonValue } from '@hq/contracts/services';
import { projectDesignDocument } from '../../storage/design-export-projections.ts';
import { createBridgeWorkspaceDocuments } from '../bridge-documents.ts';
import { reviewDraftFor } from '../interactive-drafts.ts';
import { SAMPLE_TAG } from '../labels.ts';
import type { InteractiveCatalogItem } from '../runtime-ports.ts';
import { createDesignWorkspace } from '../workspace.ts';
import { createTransportDouble } from './bridge-double.ts';

const entry: CatalogEntry = {
  sourceProjectId: 'a'.repeat(64) as CatalogEntry['sourceProjectId'], hostId: 'host' as CatalogEntry['hostId'],
  rootId: 'root' as CatalogEntry['rootId'], displayName: 'Website', relativePath: 'site', revision: 'revision-one',
  repoIdentity: { localOnly: true }, previews: [],
  metadata: { experienceKind: 'website', launchStatus: 'available', launchUrl: 'https://example.com/plans?fixture=private' },
};
const item: InteractiveCatalogItem = { entry, freshness: 'fresh', hostLabel: 'Fixture' };
const version = 'capture-' + 'a'.repeat(64);
const proposal = { kind: 'proposal', version, excluded: ['unselected'], text: '  private review\n', pending: false } as const;

function fixture() {
  const double = createTransportDouble();
  const records = createBridgeWorkspaceDocuments(double.transport);
  const workspace = () => createDesignWorkspace(records);
  const open = async (source = item, space = workspace()) => {
    const store = reviewDraftFor(space, source);
    let close!: () => void;
    await new Promise<void>(resolve => {
      const ready = () => { if (store.snapshot().status !== 'loading') resolve(); };
      close = store.subscribe(ready);
      ready();
    });
    return Object.assign(store, { close });
  };
  const puts = () => double.calls.filter(call => call.route === 'doc.put').map(call => call.params as DesignServiceParams['doc.put']);
  return { double, records, workspace, open, puts };
}

test('leaving flushes one coalesced draft, isolated from bookmarks, exports and Requests', async () => {
  const f = fixture();
  const space = f.workspace();
  const store = await f.open(item, space);
  assert.equal(reviewDraftFor({ ...space }, item), store);
  assert.deepEqual(f.puts(), []);
  store.set({ ...proposal, text: 'first keystrokes' });
  store.nextNote('note for next mark');
  store.set(proposal);
  store.set({ kind: 'edit', version, id: 'mark', original: 'old', text: '', pending: false });
  const expected = store.snapshot().entries;
  store.close();
  await store.flush();
  const [write] = f.puts();
  assert.equal(f.puts().length, 1);
  assert.equal(write!.expectedRevision, null);
  assert.match(write!.key, /^design\/projects\/design\.projects\/review-drafts\/[a-f0-9]{64}$/u);
  assert.doesNotMatch(JSON.stringify(write), /example\.com|fixture=private|revision-one|first keystrokes/u);
  assert.equal(projectDesignDocument(write!.key, write!.value), null);
  const fresh = await f.open();
  assert.deepEqual(fresh.snapshot().entries, expected);
  assert.equal(fresh.snapshot().nextNote, 'note for next mark');
  assert.equal(f.puts().length, 1);
  assert.equal(f.double.calls.every(call => call.route === 'doc.get' || call.route === 'doc.put'), true);
});

test('matching names cannot carry drafts across projects, enrollment, presentation, revision or sample mode', async () => {
  const f = fixture();
  const opened = await f.open();
  opened.set(proposal);
  await opened.flush();
  for (const patch of [
    { hostId: 'different-host' as CatalogEntry['hostId'] }, { rootId: 'different-root' as CatalogEntry['rootId'] },
    { sourceProjectId: 'b'.repeat(64) as CatalogEntry['sourceProjectId'] }, { relativePath: 'other' }, { revision: 'next' },
    { metadata: { ...entry.metadata, launchUrl: 'https://example.org/' } },
  ]) {
    assert.deepEqual((await f.open({ ...item, entry: { ...entry, ...patch } })).snapshot().entries, []);
  }
  assert.deepEqual((await f.open({ ...item, project: { id: 'destination', name: entry.displayName } })).snapshot().entries, []);
  const before = f.double.calls.length;
  for (const memory of [await f.open(item, createDesignWorkspace(f.records, {}, { storageTag: SAMPLE_TAG })),
    await f.open({ ...item, entry: { ...entry, revision: undefined } })]) {
    assert.equal(memory.snapshot().status, 'memory');
    assert.deepEqual(memory.snapshot().entries, []);
    memory.set(proposal);
    await memory.flush();
  }
  assert.equal(f.double.calls.length, before);
  assert.equal(f.puts().length, 1);
});

test('unsupported, wrong-scope and malformed drafts are never rewritten or used to create a request', async () => {
  const f = fixture();
  const first = await f.open();
  first.set(proposal);
  await first.flush();
  const [key, record] = [...f.double.documents][0]!;
  const unsupported: Record<string, JsonValue>[] = [{ schema: 'future' }, { scope: 'another' }, { extra: true },
    { entries: [proposal, proposal] }, { entries: [{ ...proposal, other: true }] },
    { entries: [{ ...proposal, submission: { creationId: '../draft', digest: 'sha256:' + 'b'.repeat(64) } }] },
    { entries: [{ ...proposal, submission: { creationId: 'request_' + crypto.randomUUID(), digest: 'invalid' } }] }];
  for (const change of unsupported) {
    const modified = { ...record, value: { ...record.value as object, ...change } };
    f.double.documents.set(key, modified);
    const next = await f.open();
    assert.equal(next.snapshot().status, 'unsupported');
    assert.deepEqual(next.snapshot().entries, []);
    next.set(proposal);
    await next.commit(proposal, async () => assert.fail('must not create a request'));
    await next.flush();
    assert.equal(f.double.documents.get(key), modified);
  }
  assert.equal(f.puts().length, 1);
});

test('a competing window keeps its text and cannot adopt or replay the winner’s revision', async () => {
  const f = fixture();
  const first = await f.open();
  const other = await f.open();
  first.set(proposal);
  await first.flush();
  const theirs = { ...proposal, text: 'concurrent text' };
  other.set(theirs);
  await other.flush();
  assert.equal(other.snapshot().status, 'conflict');
  assert.deepEqual(other.snapshot().entries, [theirs]);
  await other.commit(theirs, async () => assert.fail('conflicting draft must not be submitted'));
  await other.flush();
  assert.deepEqual(f.puts().map(put => put.expectedRevision), [null, null]);
  await other.reload();
  assert.deepEqual(other.snapshot().entries, [proposal]);
  assert.equal(f.puts().length, 2);
});

test('a lost reply requires the exact next revision and complete document, with no second write', async () => {
  for (const observation of ['exact', 'later', 'different', 'other writer', 'missing']) {
    const f = fixture();
    const send = f.double.transport.call;
    f.double.transport.call = async (route, params) => {
      const result = await send(route, params);
      if (route === 'doc.put') {
        const [key, stored] = [...f.double.documents][0]!;
        if (observation === 'later') f.double.documents.set(key, { ...stored, revision: stored.revision + 1 });
        if (observation === 'different') f.double.documents.set(key, { ...stored, value: {} });
        if (observation === 'other writer') f.double.documents.set(key, { ...stored, value: {
          ...stored.value as object, writeId: '11111111-1111-1111-1111-111111111111',
        } });
        if (observation === 'missing') f.double.documents.delete(key);
        throw Error('Lost reply');
      }
      return result;
    };
    const store = await f.open();
    store.set(proposal);
    await store.flush();
    assert.equal(store.snapshot().status, observation === 'exact' ? 'saved' : 'unknown');
    assert.deepEqual(store.snapshot().entries, [proposal]);
    await store.flush();
    assert.equal(f.puts().length, 1);
  }
});

test('a newer edit and Clear survive an in-flight save and a rapid remount', async () => {
  const f = fixture();
  const workspace = f.workspace();
  const store = await f.open(item, workspace);
  store.set(proposal);
  const writing = store.flush();
  const later = { ...proposal, text: 'edited while saving' };
  store.set(later);
  store.close();
  assert.equal(reviewDraftFor(workspace, item), store);
  store.clear(later);
  await writing;
  assert.deepEqual(f.puts().map(put => put.expectedRevision), [null, 1]);
  assert.deepEqual((await f.open()).snapshot().entries, []);
});

test('a refused write retains local edits and requires a deliberate retry before the device copy changes', async () => {
  const f = fixture();
  const store = await f.open();
  f.double.failWith(route => route === 'doc.put' ? { ok: false, kind: 'read-only' } : undefined);
  store.set(proposal);
  await store.flush();
  assert.equal(store.snapshot().status, 'refused');
  assert.deepEqual(store.snapshot().entries, [proposal]);
  f.double.failWith(null);
  await store.flush();
  assert.equal(f.puts().length, 1);
  assert.equal(f.double.documents.size, 0);
  await store.retry();
  assert.equal(store.snapshot().status, 'saved');
  assert.deepEqual((await f.open()).snapshot().entries, [proposal]);
});

test('a confirmed request consumes just the proposal even after the panel closes during the save', async () => {
  const f = fixture();
  const store = await f.open();
  const comment = { kind: 'comment', version, tool: 'label', text: 'Still editing', points: [{ x: 6, y: 9 }], pending: false } as const;
  store.set(comment);
  store.set(proposal);
  const result = await store.commit(proposal, async () => {
    store.close();
    return 'saved';
  });
  assert.equal(result, 'saved');
  const reopened = await f.open();
  assert.deepEqual(reopened.snapshot().entries, [comment]);
  assert.deepEqual(f.puts().map(put => put.expectedRevision), [null, 1]);
});

test('only a deliberate save can consume a proposal, and uncertain submissions stay fenced on restart', async () => {
  const f = fixture();
  const store = await f.open();
  store.set(proposal);
  let calls = 0;
  const save = () => store.commit(proposal, async () => { calls++; return 'unknown'; });
  await Promise.all([save(), save()]);
  const after = await f.open();
  const pending = after.snapshot().entries[0]!;
  assert.ok(pending.kind === 'proposal' && pending.submission);
  assert.match(pending.submission.creationId, /^request_[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/u);
  assert.match(pending.submission.digest, /^sha256:[a-f0-9]{64}$/u);
  assert.deepEqual(pending, { ...proposal, pending: true, submission: pending.submission });
  await after.commit(pending, async () => { calls++; return 'saved'; });
  assert.equal(calls, 1);
  assert.equal(f.puts().length, 1);
  after.clear(pending);
  await after.flush();
  assert.deepEqual((await f.open()).snapshot().entries, []);
});

test('reviewed resume, editing through empty text and a refused submission retain the original request identity', async () => {
  const f = fixture();
  const first = await f.open();
  first.set({ ...proposal, version: null });
  const initial = first.snapshot().entries[0]!;
  let observed: unknown;
  await first.commit(initial, async () => {
    observed = (await f.open()).snapshot().entries[0];
    return 'unknown';
  }, { version, marks: [] });
  const other = await f.open();
  const pending = other.snapshot().entries[0]!;
  assert.ok(pending.kind === 'proposal' && pending.submission);
  assert.deepEqual(observed, { ...proposal, pending: true, submission: pending.submission });
  other.set({ ...pending, pending: false });
  other.set({ ...proposal, text: '' });
  await other.flush();
  const reopened = await f.open();
  assert.deepEqual(reopened.snapshot().entries, [{ ...proposal, text: '', submission: pending.submission }]);
  reopened.set(proposal);
  const resumed = reopened.snapshot().entries[0]!;
  const result = await reopened.commit(resumed, async submission => {
    assert.deepEqual(submission, pending.submission);
    return 'refused';
  });
  assert.equal(result, 'refused');
  assert.deepEqual((await f.open()).snapshot().entries, [{ ...proposal, submission: pending.submission }]);
});

test('an immediate save after resume still checks the observed revision when the pending draft was cleared elsewhere', async () => {
  const f = fixture();
  const first = await f.open();
  first.set(proposal);
  await first.commit(proposal, async () => 'unknown');
  const other = await f.open();
  const pending = other.snapshot().entries[0]!;
  first.clear(first.snapshot().entries[0]!);
  await first.flush();
  other.set({ ...pending, pending: false });
  let created = false;
  await other.commit(other.snapshot().entries[0]!, async () => { created = true; return 'saved'; });
  assert.equal(created, false);
  assert.equal(other.snapshot().status, 'conflict');
  assert.deepEqual(other.snapshot().entries, [{ ...pending, pending: false }]);
  assert.deepEqual((await f.open()).snapshot().entries, []);
});
