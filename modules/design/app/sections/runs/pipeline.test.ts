import assert from 'node:assert/strict';
import test from 'node:test';
import { digestOf } from '../../../connector/src/canonical.ts';
import { intakeEvidence, type ExecutionStatus } from '../../../connector/src/evidence.ts';
import { syntheticEvidence } from '../../../connector/src/fakes.ts';
import { brandId } from '../../../connector/src/ids.ts';
import { doubles, compareSlot, frozen, sent, source } from '../test/doubles.ts';
import { createRunsEnvironment } from './env.ts';
import { SIMULATED_DESTINATION } from './pipeline.ts';

test('production defaults to disconnected with no synthetic destination or send', async () => {
  const d = doubles();
  const { requests } = await d.open();
  const runs = await createRunsEnvironment({ ...d, requests, compareSlot });
  assert.equal(runs.catalog.destinations.length, 0);
  assert.equal(runs.controller.view().sendEnabled, false);
  runs.controller.requestSend();
  assert.equal(await runs.pipeline.confirm(), null);
  assert.deepEqual(await d.outbox.list(), []);
});

async function report(f: Awaited<ReturnType<typeof sent>>, status: ExecutionStatus, id: string) {
  f.d.advance();
  const { attempt } = f.result;
  const raw = syntheticEvidence({
    dispatchId: f.dispatchId, attemptId: attempt.attemptId, receipt: attempt.receipt!,
    packet: f.d.outbox.backing.get(f.dispatchId)!.record.packet, model: attempt.receipt!.observedModel, evidenceId: id,
  });
  const result = await intakeEvidence({
    outbox: f.d.outboxStore, evidence: f.d.evidenceStore, clock: { now: () => Date.parse(f.d.clock.now()) },
  }, {
    ...raw, execution: { ...raw.execution, status, observedAt: f.d.clock.now() },
    candidate: { ...raw.candidate, summary: id },
  });
  assert.ok(result.ok);
}

test('waiting, unknown execution and unsuccessful terminals never create inbox entries', async () => {
  for (const terminal of ['cancelled', 'failed'] as const) {
    const f = await sent();
    const state = () => f.session.handoffView(f.packet.packetId, f.d.clock.now())?.state;
    assert.equal(state(), 'queued');
    for (const status of ['running', 'unknown', terminal] as const) {
      await report(f, status, `ev.${status}`);
      await f.runs.pipeline.refresh(f.session);
      assert.equal(state(), status);
      assert.equal(f.session.inbox.length, 0);
    }
    await report(f, 'completed', 'ev.contradiction');
    await f.runs.pipeline.refresh(f.session);
    assert.equal(state(), terminal);
    assert.equal(f.session.inbox.length, 0);
  }
});

test('conflicting terminal reports do not become a return even when the latest report says completed', async () => {
  const f = await sent();
  await report(f, 'failed', 'ev.failure');
  await report(f, 'completed', 'ev.later');
  await f.runs.pipeline.refresh(f.session);
  assert.equal(f.session.handoffView(f.packet.packetId, f.d.clock.now())?.state, 'unknown');
  assert.equal(f.session.inbox.length, 0);
});

test('only the deciding completion is recorded, even with later progress and repeated refresh', async () => {
  const f = await sent();
  await report(f, 'completed', 'ev.older');
  await report(f, 'completed', 'ev.deciding');
  await report(f, 'running', 'ev.progress');
  await f.runs.pipeline.refresh(f.session);
  await f.runs.pipeline.refresh(f.session);
  assert.equal(f.session.inbox.length, 1);
  assert.match(f.session.state.candidates[0]!.claims[0]!.text, /ev\.deciding/);
  assert.equal(f.session.state.sends.length, 1);
});

test('an accepted attempt alone cannot vouch for a held, unrelated or substituted receipt', async () => {
  const f = await sent();
  await report(f, 'completed', 'ev.completed');
  const stored = (await f.d.outbox.get(f.dispatchId))!;
  const { attempt } = f.result;
  const receipt = attempt.receipt!;
  for (const changed of [
    { ...receipt, status: 'held' as const },
    { ...receipt, idempotencyKey: 'other-operation' },
    { ...receipt, provenance: 'jones' as const },
    { ...receipt, observedModel: { provider: 'synthetic', model: 'substitute' } },
  ]) {
    f.d.outbox.backing.set(f.dispatchId, { ...stored, record: { ...stored.record, attempts: [{ ...attempt, receipt: changed }] } });
    await f.runs.pipeline.refresh(f.session);
    assert.equal(f.session.handoffView(f.packet.packetId, f.d.clock.now())?.state, 'unknown');
    assert.equal(f.session.inbox.length, 0);
  }
});

test('saved evidence must match the receipt, packet, source and digest before it can create a return', async () => {
  const f = await sent();
  await report(f, 'completed', 'ev.original');
  const entry = f.d.evidence.entries[0]!;
  const { evidence } = entry;
  const variants = [
    { ...evidence, receiptId: brandId('ReceiptId', 'receipt.other') },
    { ...evidence, packet: { ...evidence.packet, packetDigest: await digestOf('unrelated') } },
    { ...evidence, candidate: { ...evidence.candidate, sourceVersionId: brandId('VersionId', 'version.other') } },
  ];
  const entries = await Promise.all(variants.map(async changed => ({ ...entry, evidence: changed, digest: await digestOf(changed) })));
  for (const changed of [...entries, { ...entry, digest: await digestOf('wrong digest') }]) {
    f.d.evidenceStore.listByDispatch = async () => [changed];
    await f.runs.pipeline.refresh(f.session);
    assert.equal(f.session.inbox.length, 0);
  }
});

test('review cannot introduce an unrecorded return for an otherwise valid frozen packet', async () => {
  const f = await sent();
  const saved = await f.runs.pipeline.simulateReturn(f.session, f.dispatchId);
  assert.ok(saved);
  const other = { ...saved, candidateId: brandId('CandidateId', 'not-in-the-inbox') };
  assert.equal(await f.runs.pipeline.review(f.session, other, 'accept'), null);
  assert.equal(f.session.inbox.length, 1);
  assert.equal(f.session.state.reviews.length, 0);
});

test('a request change or cancellation invalidates an open confirmation before any write', async () => {
  const { runs, session, requests, d } = await frozen();
  const other = await requests.create({ title: 'Second request', sources: [source] });
  other.edit({ type: 'set-intent', intent: 'Change a different heading' });
  other.edit({ type: 'set-destination', destination: SIMULATED_DESTINATION });
  const packet = await runs.pipeline.freeze(other);
  assert.ok(packet);
  runs.controller.requestSend();
  const switching = runs.pipeline.selectPacket(other, packet.packetId);
  assert.equal(await runs.controller.confirm(), null);
  await switching;
  runs.controller.requestSend();
  const confirming = runs.pipeline.confirm();
  runs.controller.cancel();
  assert.equal((await confirming)?.outcome, 'refused');
  assert.equal(await runs.controller.confirm(), null);
  assert.equal(session.state.sends.length + other.state.sends.length, 0);
  assert.deepEqual(d.writes, []);
});

test('clearing the selection during refresh cannot record a late result for the previous request', async () => {
  const f = await sent();
  await report(f, 'completed', 'ev.late');
  const pending = f.runs.pipeline.refresh(f.session);
  await f.runs.controller.setPacket(null);
  await pending;
  assert.equal(f.session.inbox.length, 0);
  assert.equal(await f.runs.pipeline.simulateReturn(f.session, f.dispatchId), null);
  await f.runs.pipeline.selectPacket(f.session, f.packet.packetId);
  await f.runs.pipeline.refresh(f.session);
  assert.equal(f.session.inbox.length, 1);
});
