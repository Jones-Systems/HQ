import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { ClaimId } from '../src/contract.ts';
import { linkOf } from '../src/draft.ts';
import { exportRequests } from '../src/export.ts';
import { canonicalBytes, digestOf } from '../src/jcs.ts';
import { reviewCandidate } from '../src/review.ts';
import { candidate, env, evidence, readyDraft, source } from './fixtures.ts';

const packetKey = (requestId: string) => `design/requests/${requestId}/packets/000001`;
const draftKey = (requestId: string) => `design/requests/${requestId}/draft`;

async function frozen() {
  const e = env();
  const ready = await readyDraft(e);
  const packet = (await ready.session.freeze())!;
  return { e, ...ready, packet, returned: candidate(linkOf(packet)) };
}

test('freezing and reviewing never trigger dispatch; only an explicit send reaches the spy', async () => {
  const { e, session, packet, returned } = await frozen();
  assert.equal(e.dispatch.calls.length, 0, 'freeze: zero connector calls');
  await session.review(returned, 'defer', 'Later');
  assert.equal(e.dispatch.calls.length, 0, 'review: zero connector calls');
  e.dispatch.requestSend(linkOf(packet)); // what the explicit Send button does
  assert.deepEqual(e.dispatch.calls, [linkOf(packet)]);
});

test('claim levels stay distinct and owner judgments are additive', async () => {
  const { session, returned } = await frozen();
  const initial = reviewCandidate(returned, session.state.reviews);
  assert.deepEqual(initial.claims['agent-reported'].map((claim) => claim.claimId), ['claim-spacing']);
  assert.deepEqual(initial.claims.observed.map((claim) => claim.claimId), ['claim-capture']);
  assert.equal(initial.decision, null);

  await session.review(returned, 'defer', 'Check on mobile first.', [{ claimId: 'claim-spacing' as ClaimId, judgment: 'disputed' }]);
  await session.review(returned, 'accept', 'Looks right.');
  const folded = reviewCandidate(returned, session.state.reviews);
  assert.equal(folded.decision, 'accept');
  assert.deepEqual(folded.history.map((event) => event.decision), ['defer', 'accept'], 'decisions are appended, not replaced');
  const judged = folded.claims['owner-judged'][0]!;
  assert.equal(judged.claimId, 'claim-spacing');
  assert.equal(judged.reportedLevel, 'agent-reported');
  assert.equal(judged.judgment, 'disputed');
  assert.equal(folded.claims['agent-reported'].length, 0);
});

test('decision events are durable across restart', async () => {
  const { e, requestId, session, returned } = await frozen();
  await session.review(returned, 'accept', 'Ship it.');
  const { session: reopened } = await e.restart(requestId);
  assert.deepEqual(reopened.state.reviews.map((event) => event.decision), ['accept']);
  assert.deepEqual(reopened.state.candidates, [returned]);
});

test('revise creates a linked new draft and keeps the original evidence', async () => {
  const { e, requestId, session, packet, returned } = await frozen();
  const packetBytes = e.storage.peek('workspace', packetKey(requestId))!;
  session.edit({ type: 'set-intent', intent: 'Unsent note kept through revise.' });
  const event = (await session.review(returned, 'revise', 'Spacing still too loose on mobile.'))!;
  const draft = session.state.draft!;

  assert.equal(draft.origin, 'revision');
  assert.equal(draft.draftId, event.revisionDraftId);
  assert.deepEqual(draft.continuesFrom, linkOf(packet));
  assert.deepEqual(draft.review, { reviewEventId: event.eventId, candidateId: returned.candidateId });
  assert.equal(draft.intent, 'Unsent note kept through revise.', 'unsent edits carry forward');
  const ids = draft.evidence.map((item) => item.evidenceId);
  assert.deepEqual(ids.slice(0, packet.evidence.length), packet.evidence.map((item) => item.evidenceId), 'original evidence first and intact');
  assert.ok(ids.includes(`candidate.${returned.candidateId}` as never) && ids.includes(evidence('ev-cand-capture').evidenceId));
  assert.deepEqual(e.storage.peek('workspace', packetKey(requestId)), packetBytes, 'reviewed packet unchanged');

  const next = (await session.freeze())!;
  assert.equal(next.lineage.origin, 'revision');
  assert.deepEqual(next.lineage.review, draft.review);
  assert.deepEqual(next.supersedes, linkOf(packet));
});

test('an interrupted revise is rebuilt to the same draft on reopen', async () => {
  const { e, requestId, session, returned } = await frozen();
  session.edit({ type: 'set-title', title: 'Retain this pending edit' });
  const before = session.draftBytes();
  let writes = 0;
  e.storage.crashAt({ op: 'write', stage: 'rename', key: key => key === draftKey(requestId) && ++writes === 2 });
  const event = (await session.review(returned, 'revise', 'Again'))!;
  assert.ok(event, 'the appended event is authoritative');
  assert.equal(session.state.unknown, true);
  assert.deepEqual(e.storage.peek('workspace', draftKey(requestId)), before);
  const replacement = session.draftBytes();
  e.clock.now();
  const { session: reopened } = await e.restart(requestId);
  assert.equal(reopened.state.draft!.draftId, event.revisionDraftId);
  assert.equal(reopened.state.draft!.origin, 'revision');
  assert.equal(reopened.state.draft!.createdAt, event.at);
  assert.equal(reopened.state.draft!.updatedAt, event.at);
  assert.equal(reopened.state.draft!.title, 'Retain this pending edit');
  assert.deepEqual(reopened.draftBytes(), replacement);
  assert.match(reopened.state.recovered.join(' '), /interrupted revise/u);
  await session.reconcile();
  assert.equal(session.state.save, 'saved');
  assert.equal(session.state.unknown, false);
  assert.deepEqual(session.draftBytes(), replacement);
  assert.deepEqual(session.state.reviews, [event]);
  assert.deepEqual(e.dispatch.calls, []);
});

test('a byte-only port preserves a competing save even with identical draft identity, edit count and timestamps', async () => {
  const { e, session, requestId, returned } = await frozen();
  const key = draftKey(requestId);
  session.edit({ type: 'add-source', source: source('another-source') });
  await session.flush();
  const winner = canonicalBytes({ ...session.state.draft, title: 'Different bytes at the same edit count' });
  const append = e.storage.appendEvent.bind(e.storage);
  e.storage.appendEvent = async (...args) => {
    e.storage.corrupt('workspace', key, winner);
    return append(...args);
  };
  const before = e.storage.calls.length;
  const event = (await session.review(returned, 'revise'))!;
  const proposed = session.draftBytes();
  assert.equal(session.state.unknown, true);
  assert.equal(session.state.draft!.draftId, event.revisionDraftId);
  const { session: reopened } = await e.restart(requestId);
  assert.deepEqual(reopened.draftBytes(), winner);
  assert.match(reopened.state.recovered.join(' '), /saved draft was kept/u);
  await session.reconcile();
  assert.deepEqual(session.draftBytes(), proposed);
  assert.equal(session.state.unknown, true);
  await session.useSavedDraft(session.state.draftRecovery!.saved);
  assert.deepEqual(session.draftBytes(), winner);
  assert.equal(session.state.save, 'saved');
  assert.deepEqual(session.state.reviews, [event]);
  assert.equal(e.storage.calls.slice(before).filter(call => call.op === 'write').length, 0);
});

test('the checked input stays private and a missing or corrupted binding cannot authorize legacy replay', async () => {
  const { e, session, requestId, returned } = await frozen();
  session.edit({ type: 'set-intent', intent: 'Private pre-revision edit' });
  await session.flush();
  const original = session.draftBytes();
  const fingerprint = await digestOf(session.state.draft);
  e.storage.crashAt({ op: 'write', stage: 'rename' });
  const event = (await session.review(returned, 'revise'))!;
  const pending = session.draftBytes();
  e.storage.restart();
  const base = `design/requests/${requestId}/bases/${event.revisionDraftId}`;
  const bytes = e.storage.peek('workspace', base)!;
  assert.ok(new TextDecoder().decode(bytes).includes(fingerprint));
  const read = e.storage.readDocument.bind(e.storage);
  const before = e.storage.calls.length;
  for (const damaged of [null, canonicalBytes({ input: fingerprint, revision: null })]) {
    e.storage.readDocument = async (ns, key) => key === base ? damaged : read(ns, key);
    await session.reconcile();
    assert.equal(session.state.unknown, true);
    assert.ok(!session.state.draftRecovery);
    assert.deepEqual(session.draftBytes(), pending);
    assert.deepEqual(e.storage.peek('workspace', draftKey(requestId)), original);
  }
  assert.equal(e.storage.calls.slice(before).some(call => call.op === 'write'), false);
  e.storage.readDocument = read;
  const snapshot = await e.store.open(requestId);
  assert.deepEqual(snapshot.draftBytes, pending);
  const exported = await exportRequests([snapshot], e.storage, e.clock.now());
  const text = new TextDecoder().decode(exported.bytes);
  assert.equal(text.includes('Private pre-revision edit'), false);
  assert.equal(text.includes(fingerprint.slice('sha256:'.length)), false);
  assert.deepEqual(exported.bundle.requests[0]!.reviews, [event]);
});

test('Revise will neither retry a refused save nor append a decision after an uncertain save', async () => {
  for (const failure of ['read-only', 'unknown']) {
    const { e, session, returned } = await frozen();
    let attempts = 0;
    e.store.saveDraft = async () => {
      attempts++;
      throw Object.assign(new Error('Stopped'), { kind: failure });
    };
    session.edit({ type: 'set-intent', intent: 'Still local' });
    const local = session.draftBytes();
    assert.equal(await session.review(returned, 'revise'), null);
    assert.equal(session.state.save, 'error');
    assert.equal(session.state.unknown, failure === 'unknown');
    assert.equal(session.state.busy, null);
    assert.equal(await session.review(returned, 'revise'), null);
    e.scheduler.advance(500);
    await session.flushPending();
    assert.equal(attempts, 1);
    assert.deepEqual(session.draftBytes(), local);
    assert.equal(e.storage.calls.some(call => call.op === 'event' || call.key.includes('/candidates/') && call.op === 'create'), false);
  }
});

test('a lost review acknowledgement recovers once from the stored event and saved edits', async () => {
  const { e, session, returned } = await frozen();
  session.edit({ type: 'set-title', title: 'Before the event' });
  e.storage.crashAt({ op: 'event', stage: 'ack' });
  assert.equal(await session.review(returned, 'revise'), null);
  assert.equal(session.state.unknown, true);
  assert.equal(await session.review(returned, 'revise'), null);
  e.storage.restart();
  e.clock.now();
  await session.reconcile();
  const event = session.state.reviews[0]!;
  assert.equal(session.state.unknown, false);
  assert.equal(session.state.draft?.createdAt, event.at);
  assert.equal(session.state.draft?.title, 'Before the event');
  assert.equal(session.state.draft?.draftId, event.revisionDraftId);
  assert.equal(e.storage.calls.filter(call => call.op === 'event').length, 1);
  assert.deepEqual(e.dispatch.calls, []);
});

test('a mismatched stored candidate cannot rebuild a draft or release a pending revision', async () => {
  const { e, requestId, session, returned } = await frozen();
  const before = session.draftBytes();
  e.storage.crashAt({ op: 'write', stage: 'rename' });
  await session.review(returned, 'revise');
  const pending = session.draftBytes();
  e.storage.restart();
  e.storage.corrupt('workspace', `design/requests/${requestId}/candidates/${returned.candidateId}`, canonicalBytes({
    ...returned, packet: { ...returned.packet, authoringDigest: 'sha256:' + '0'.repeat(64) },
  }));
  await session.reconcile();
  assert.equal(session.state.unknown, true);
  assert.equal(session.state.save, 'error');
  assert.ok(!session.state.draftRecovery);
  assert.deepEqual(session.draftBytes(), pending);
  assert.deepEqual(e.storage.peek('workspace', draftKey(requestId)), before);
  assert.ok((await e.store.open(requestId)).readOnly);
});

test('a candidate for another packet digest is rejected and nothing is appended', async () => {
  const { session, packet, returned } = await frozen();
  const forged = { ...returned, packet: { packetId: packet.packetId, authoringDigest: `sha256:${'0'.repeat(64)}` as never } };
  assert.equal(await session.review(forged, 'accept'), null);
  assert.match(session.state.error ?? '', /does not match a frozen packet/u);
  assert.equal(session.state.reviews.length, 0);
});

test('a superseded packet can be accepted or deferred but not revised', async () => {
  const { session, returned } = await frozen();
  session.edit({ type: 'set-title', title: 'Second pass' });
  await session.freeze();
  assert.equal(await session.review(returned, 'revise'), null);
  assert.match(session.state.error ?? '', /latest packet/u);
  assert.ok(await session.review(returned, 'defer'));
});
