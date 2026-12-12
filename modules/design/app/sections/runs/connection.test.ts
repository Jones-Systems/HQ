import assert from 'node:assert/strict';
import test from 'node:test';
import type { EvidenceReadbackPort, TransportPort, TransportQualification } from '../../../connector/src/contract.ts';
import { createFakeReceiver, syntheticCatalog, syntheticDestination, syntheticEvidence, syntheticIdentity } from '../../../connector/src/fakes.ts';
import { latestAttempt } from '../../../connector/src/dispatch.ts';
import { brandId } from '../../../connector/src/ids.ts';
import type { DestinationMode } from '../../../connector/src/host-catalog.ts';
import { createRequestsEnvironment } from '../requests/env.ts';
import { doubles, compareSlot, source } from '../test/doubles.ts';
import { createRunsEnvironment, type RunsConnection } from './env.ts';
import { AGENT_REPORTED_LABEL, DISCONNECTED_LABEL, SIMULATION_LABEL, returnCounts } from './pipeline.ts';

// This real-shaped port is an in-memory source fixture, not host qualification.
async function fixture(qualification: TransportQualification = { level: 'qualified', evidenceRef: 'fixture-only' }, route?: string) {
  const d = doubles();
  const requests = createRequestsEnvironment({ ...d, storage: d.storage, compareSlot });
  const clock = { now: () => Date.parse(d.clock.now()) };
  const receiver = createFakeReceiver({ clock, identity: syntheticIdentity() });
  let destination = syntheticDestination({ endpoint: { transport: 'jones-code', locator: 'fixture:existing-thread' }, label: 'Fixture existing thread' });
  const locator = 'destination:f084ae6d-2567-4f90-adb0-65a76c00c7ce';
  if (route) destination = syntheticDestination({
    destinationId: brandId('DestinationId', locator), threadRef: brandId('ThreadRef', syntheticIdentity().receiverId),
    endpoint: { transport: 'jones-code', locator }, label: 'Studio',
  });
  let lookupAbsent = false;
  let modes: readonly DestinationMode[] | undefined;
  let readbackQualified = true;
  const transport: TransportPort = {
    get descriptor() { return { kind: 'jones-code', provenance: 'jones', label: 'Qualified label alone proves nothing', qualification, modes } as const; },
    identify: (endpoint, signal) => receiver.identify(endpoint, signal),
    async send(handoff, endpoint, signal) {
      assert.equal(latestAttempt((await d.outbox.get(handoff.dispatchId))!.record)?.state, 'submitting');
      const result = await receiver.send(handoff, endpoint, signal);
      return result.kind === 'rejected' ? result : { ...result, receipt: { ...result.receipt, provenance: 'jones' } };
    },
    async lookup(query, signal) {
      const result = await receiver.lookup(query, signal);
      if (lookupAbsent) return { kind: 'not-found' };
      return result.kind === 'found' ? { ...result, receipt: { ...result.receipt, provenance: 'jones' } } : result;
    },
  };
  let reads = 0;
  const readback: EvidenceReadbackPort = {
    get descriptor() {
      return readbackQualified ? transport.descriptor : { ...transport.descriptor, qualification: { level: 'unqualified', reason: 'Unavailable' } as const };
    },
    async readEvidence(query) {
      reads++;
      const record = (await d.outbox.get(query.dispatchId))!.record;
      const attempt = latestAttempt(record)!;
      const raw = syntheticEvidence({ dispatchId: query.dispatchId, attemptId: attempt.attemptId, receipt: attempt.receipt!, packet: record.packet, model: attempt.receipt!.observedModel });
      return { kind: 'found', documents: [{ ...raw, provenance: 'jones' }] };
    },
  };
  const connection: RunsConnection = {
    getCatalog: () => ({ ...syntheticCatalog(), destinations: [destination] }),
    transports: { 'jones-code': transport }, readback: { 'jones-code': readback },
  };
  const open = () => createRunsEnvironment({ ...d, requests, compareSlot, connection });
  const runs = await open();
  const session = await requests.create({ title: 'Source fixture', sources: [source] });
  session.edit({ type: 'set-intent', intent: 'Update fixture spacing' });
  session.edit({ type: 'set-destination', destination: { kind: 'existing-thread', destinationId: route ? 'review-v1:' + locator + ':' + route : destination.destinationId, label: destination.label } });
  const packet = await runs.pipeline.freeze(session);
  assert.ok(packet);
  await runs.pipeline.selectPacket(session, packet.packetId);
  return {
    d, requests, runs, session, packet, receiver, open, reads: () => reads, connection,
    setLookupAbsent(value: boolean) { lookupAbsent = value; },
    setModes(value: readonly DestinationMode[]) { modes = value; },
    disableReadback() { readbackQualified = false; },
    changeEndpoint() { destination = { ...destination, endpoint: { ...destination.endpoint, locator: 'fixture:changed' } }; },
  };
}

for (const qualification of [
  { level: 'unqualified', reason: 'No native evidence' },
  { level: 'qualified', evidenceRef: '  ' },
] as const) {
  test(`a ${qualification.level} transport without evidence remains disconnected`, async () => {
    const f = await fixture(qualification);
    assert.equal(f.runs.pipeline.connectionLabel, DISCONNECTED_LABEL);
    assert.equal(f.runs.controller.view().sendEnabled, false);
    f.runs.controller.requestSend();
    assert.equal(await f.runs.pipeline.confirm(), null);
    assert.equal(f.receiver.calls.send, 0);
    assert.equal(f.session.state.sends.length, 0);
  });
}

test('qualified injection sends only on explicit confirmation; receipt and agent report survive reopen', async () => {
  const f = await fixture();
  await f.runs.pipeline.refresh(f.session);
  assert.equal(f.receiver.calls.send, 0);
  assert.equal(await f.runs.pipeline.confirm(), null);
  f.runs.controller.requestSend();
  assert.equal(f.receiver.calls.send, 0);
  const result = await f.runs.pipeline.confirm();
  assert.equal(result?.outcome, 'attempted');
  assert.equal(f.receiver.calls.send, 1);
  assert.equal(f.session.state.sends.length, 1);
  assert.deepEqual(f.d.writes, ['outbox:submitting', 'outbox:accepted']);
  await f.runs.pipeline.refresh(f.session);
  assert.equal(f.reads(), 1);
  const candidate = f.session.state.candidates[0]!;
  assert.equal(candidate.observedStatus, AGENT_REPORTED_LABEL);
  assert.equal(candidate.candidateVersionId, null);
  assert.equal(candidate.claims[0]?.level, 'agent-reported');
  assert.deepEqual(returnCounts(f.session.state.candidates), { simulated: 0, agentReported: 1, ownerReported: 0, realVerified: 0 });
  assert.equal(await f.runs.pipeline.simulateReturn(f.session, f.runs.controller.view().status!.dispatchId), null);
  const reopened = await f.open();
  const session = await f.requests.open(f.session.state.requestId);
  await reopened.pipeline.selectPacket(session, f.packet.packetId);
  await reopened.pipeline.refresh(session);
  assert.equal(session.state.candidates.length, 1);
  assert.equal(reopened.controller.view().status?.state, 'accepted');
  reopened.controller.requestSend();
  assert.equal(await reopened.pipeline.confirm(), null);
  assert.equal(f.receiver.calls.send, 1);
});

test('unknown effect remains lookup-only across a new session; absence never permits resend', async () => {
  const f = await fixture();
  f.receiver.failNextSend('throw-after-effect');
  f.runs.controller.requestSend();
  await f.runs.pipeline.confirm();
  assert.equal(f.runs.controller.view().status?.state, 'unknown');
  f.setLookupAbsent(true);
  const reopened = await f.open();
  await reopened.pipeline.selectPacket(f.session, f.packet.packetId);
  await reopened.pipeline.refresh(f.session);
  assert.equal(reopened.controller.view().status?.state, 'unknown');
  assert.equal(reopened.controller.view().resolveUnknown.available, false);
  reopened.controller.requestSend();
  assert.equal(await reopened.pipeline.confirm(), null);
  assert.equal(f.receiver.calls.send, 1);
  assert.equal(f.receiver.calls.lookup, 1);
  f.setLookupAbsent(false);
  await reopened.pipeline.refresh(f.session);
  assert.equal(reopened.controller.view().status?.state, 'accepted');
  assert.equal(f.receiver.calls.send, 1);
});

test('explicit example mode remains simulated and never accepts production wiring', async () => {
  const f = await fixture();
  const example = await createRunsEnvironment({ ...f.d, requests: f.requests, compareSlot, mode: 'example' });
  assert.equal(example.pipeline.connectionLabel, SIMULATION_LABEL);
  assert.equal(example.catalog.destinations[0]?.endpoint.transport, 'fake-receiver');
  await assert.rejects(() => createRunsEnvironment({ ...f.d, requests: f.requests, compareSlot, mode: 'example', connection: f.connection }));
  assert.equal(f.receiver.calls.send, 0);
});

test('completed evidence stays out of the inbox while held, including after restart, until lookup confirms acceptance', async () => {
  const f = await fixture();
  f.receiver.failNextSend('hold');
  f.runs.controller.requestSend();
  await f.runs.pipeline.confirm();
  await f.runs.pipeline.refresh(f.session);
  assert.equal(f.d.evidence.entries[0]?.evidence.execution.status, 'completed');
  assert.equal(f.session.handoffView(f.packet.packetId, f.d.clock.now())?.state, 'held');
  assert.deepEqual(f.session.state.candidates, []);

  const reopened = await f.open();
  const session = await f.requests.open(f.session.state.requestId);
  await reopened.pipeline.selectPacket(session, f.packet.packetId);
  await reopened.pipeline.refresh(session);
  assert.equal(session.inbox.length, 0);
  reopened.controller.requestSend();
  assert.equal(await reopened.pipeline.confirm(), null);
  f.receiver.promoteHeld(f.receiver.handoffs[0]!.idempotencyKey);
  await reopened.pipeline.refresh(session);
  assert.equal(session.handoffView(f.packet.packetId, f.d.clock.now())?.state, 'returned');
  assert.equal(session.inbox.length, 1);
  assert.equal(f.receiver.calls.send, 1);
  assert.equal(f.d.evidence.entries.length, 1);
});

test('confirmation cannot follow a changed endpoint or qualification for a different mode', async () => {
  const f = await fixture();
  f.runs.controller.requestSend();
  f.changeEndpoint();
  assert.equal((await f.runs.pipeline.confirm())?.outcome, 'refused');
  f.runs.controller.requestSend();
  f.setModes(['new-thread']);
  assert.equal((await f.runs.controller.confirm())?.outcome, 'refused');
  assert.equal(f.runs.pipeline.connectionLabel, DISCONNECTED_LABEL);
  assert.equal(f.runs.controller.view().sendEnabled, false);
  assert.equal(f.session.state.sends.length, 0);
  assert.equal(f.receiver.calls.send, 0);
});

test('an explicitly disqualified or ambiguous destination cannot inherit transport qualification', async () => {
  const f = await fixture();
  const destination = f.runs.catalog.destinations[0]!;
  const denied = { ...destination, deliveryQualified: false };
  for (const destinations of [[denied], [destination, { ...destination, threadRef: undefined }]]) {
    const runs = await createRunsEnvironment({
      ...f.d, requests: f.requests, compareSlot,
      connection: { ...f.connection, getCatalog: () => ({ ...syntheticCatalog(), destinations }) },
    });
    await runs.pipeline.selectPacket(f.session, f.packet.packetId);
    assert.equal(runs.pipeline.connectionLabel, DISCONNECTED_LABEL);
    runs.controller.requestSend();
    assert.equal(await runs.pipeline.confirm(), null);
  }
  assert.equal(f.receiver.calls.send, 0);
  assert.equal(f.session.state.sends.length, 0);
});

test('revoked evidence qualification prevents both reads and promotion of unprojected evidence', async () => {
  const f = await fixture();
  f.runs.controller.requestSend();
  await f.runs.pipeline.confirm();
  await f.runs.controller.checkStatus();
  assert.equal(f.d.evidence.entries.length, 1);
  f.disableReadback();
  await f.runs.pipeline.refresh(f.session);
  assert.equal(f.reads(), 1);
  assert.equal(f.session.inbox.length, 0);
  assert.equal(f.session.handoffView(f.packet.packetId, f.d.clock.now())?.state, 'unknown');
  assert.equal(f.receiver.calls.send, 1);
});

test('a reused destination ID cannot move a saved completion to another endpoint', async () => {
  const f = await fixture();
  f.runs.controller.requestSend();
  await f.runs.pipeline.confirm();
  await f.runs.controller.checkStatus();
  assert.equal(f.d.evidence.entries.length, 1);
  f.changeEndpoint();
  await f.runs.pipeline.refresh(f.session);
  assert.equal(f.session.inbox.length, 0);
  assert.equal(f.reads(), 1);
  assert.equal(f.receiver.calls.send, 1);
});

test('cancelling during identity verification suppresses transport and keeps the durable single-use send', async () => {
  const f = await fixture();
  f.receiver.identify = async () => {
    f.runs.controller.cancel();
    return syntheticIdentity();
  };
  f.runs.controller.requestSend();
  await f.runs.pipeline.confirm();
  assert.equal(f.session.state.sends.length, 1);
  assert.equal(f.receiver.calls.send, 0);
  const reopened = await f.open();
  const session = await f.requests.open(f.session.state.requestId);
  await reopened.pipeline.selectPacket(session, f.packet.packetId);
  reopened.controller.requestSend();
  assert.equal((await reopened.pipeline.confirm())?.outcome, 'refused');
  assert.equal(f.receiver.calls.send, 0);
  assert.equal(session.state.sends.length, 1);
});

for (const [kind, flags] of [['dispatcher', '10'], ['thread', '01']] as const) {
  test(`reviewed ${kind} binds once, requires confirmation and attributes replies to the right role`, async () => {
    const f = await fixture(undefined, kind + ':' + 'a'.repeat(64) + ':' + flags);
    assert.equal(f.runs.pipeline.catalog.destinations.length, 1);
    const chosen = f.runs.pipeline.catalog.destinations[0]!;
    assert.ok(chosen.destinationId.startsWith('review-v1:'));
    assert.equal(chosen.endpoint.locator, 'destination:f084ae6d-2567-4f90-adb0-65a76c00c7ce');
    assert.equal(await f.runs.pipeline.confirm(), null);
    f.runs.controller.requestSend();
    assert.equal(f.receiver.calls.send, 0);
    assert.equal((await f.runs.pipeline.confirm())?.outcome, 'attempted');
    await f.runs.pipeline.refresh(f.session);
    assert.equal(f.receiver.calls.send, 1);
    assert.equal(f.session.state.candidates.length, kind === 'thread' ? 1 : 0);
    const status = await f.runs.pipeline.readStatus(f.session, f.packet.packetId);
    assert.equal(status?.state, kind === 'thread' ? 'returned' : 'held');
    if (kind === 'dispatcher') {
      assert.match(status?.detail ?? '', /proposed route/);
      assert.equal(f.runs.controller.view().lifecycle?.stageLabel, 'Dispatcher review finished');
    }
    await f.runs.controller.setPacket(null);
    assert.equal(f.runs.controller.view().selectedId, null);
    assert.equal(await f.runs.pipeline.confirm(), null);
    assert.equal(f.receiver.calls.send, 1);
  });
}
test('malformed or changed reviewed binding cannot fall through to a saved thread', async () => {
  for (const route of ['thread:' + 'f'.repeat(64) + ':10', 'dispatcher:invalid:11', 'thread:' + 'f'.repeat(64) + ':00']) {
    const f = await fixture(undefined, route);
    if (route.endsWith(':00')) f.changeEndpoint();
    assert.equal(f.runs.pipeline.catalog.destinations.length, 0);
    f.runs.controller.requestSend();
    assert.equal(await f.runs.pipeline.confirm(), null);
    assert.equal(f.receiver.calls.send, 0);
    assert.equal(f.session.state.sends.length, 0);
  }
});
