import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Digest } from '../../../requests/src/contract.ts';
import { RequestStore } from '../../../requests/src/store.ts';
import { createRequestsStoragePort } from '../../storage/index.ts';
import { createBridgeWorkspaceDocuments } from '../bridge-documents.ts';
import { createTransportDouble } from './bridge-double.ts';

function client(bridge: ReturnType<typeof createTransportDouble>) {
  const workspace = createBridgeWorkspaceDocuments(bridge.transport);
  // Deliberately make the initial bytes identical across two independent clients.
  return new RequestStore({
    storage: createRequestsStoragePort<Digest>({ workspace }),
    clock: { now: () => '2026-01-01T00:00:00.000Z' },
    ids: { next: kind => kind + '_fixture' },
  });
}

test('a live proposal reservation admits just one creator even for identical initial drafts', async () => {
  const bridge = createTransportDouble();
  const draft = { creationId: 'proposal-test', title: 'Review header' };
  // The winning writer opens the new request, including its empty review stream.
  bridge.failWith((route, params) => route === 'event.read' && 'stream' in params
    && params.stream === 'design/requests/proposal-test/review'
    ? { ok: true, value: { events: [], status: { state: 'ok' } } } : undefined);
  const attempts = await Promise.allSettled([client(bridge).createRequest(draft), client(bridge).createRequest(draft)]);
  const winners = attempts.filter(attempt => attempt.status === 'fulfilled');
  assert.equal(winners.length, 1, attempts.map(attempt => attempt.status === 'rejected' ? String(attempt.reason) : 'created').join(', '));
  assert.equal(winners[0]!.value.draft?.requestId, draft.creationId);
  assert.deepEqual(winners[0]!.value.reviews, []);
  assert.equal(bridge.calls.filter(call => call.route === 'event.read').length, 1);
  const other = attempts.find(attempt => attempt.status === 'rejected');
  assert.match(String(other?.reason), /request already exists/u);
  await assert.rejects(client(bridge).createRequest({ ...draft, title: 'Changed' }), /request already exists/u);
  assert.deepEqual(await client(bridge).listRequests(), [draft.creationId]);
  const stored = bridge.documents.get('design/requests/proposal-test/draft');
  assert.equal(stored?.revision, 1);
  assert.equal((stored?.value as { title: string }).title, draft.title);
});

test('a reserved identity never escapes its key or replaces a missing continuation', async () => {
  const bridge = createTransportDouble();
  const store = client(bridge);
  await assert.rejects(store.createRequest({ creationId: '../other' }), /storage-key safe/u);
  assert.equal(bridge.calls.length, 0);
  const records = createBridgeWorkspaceDocuments(bridge.transport);
  const packet = 'design/requests/existing/packets/000001';
  await records.putDocument(packet, { existing: true }, { expectedRevision: null });
  await assert.rejects(store.createRequest({ creationId: 'existing' }), /request already exists/u);
  assert.deepEqual([...bridge.documents.keys()], [packet]);
});
