import { createConnectorController, type ConnectorController, type ConnectorView } from '../../../connector/src/controller.ts';
import { bindDestination, latestAttempt, sameBinding, type DestinationBinding } from '../../../connector/src/dispatch.ts';
import { intakeEvidence, type EvidenceEntry } from '../../../connector/src/evidence.ts';
import { createFakeReceiver, syntheticCatalog, syntheticDestination, syntheticEvidence, syntheticIdentity } from '../../../connector/src/fakes.ts';
import { evaluateDestination } from '../../../connector/src/eligibility.ts';
import { readbackEvidence } from '../../../connector/src/evidence-feed.ts';
import type { EvidenceReadbackRegistry, TransportDescriptor, TransportPort, TransportRegistry } from '../../../connector/src/contract.ts';
import { HOST_CATALOG_SCHEMA, findDestination, type Destination, type HostCatalog } from '../../../connector/src/host-catalog.ts';
import { brandId, isIdText, type DispatchId } from '../../../connector/src/ids.ts';
import { createOutbox, type Outbox, type SubmitResult } from '../../../connector/src/outbox.ts';
import {
  HANDOFF_STATUS_SCHEMA, type DecisionPacket, type HandoffStatus, type PacketId, type ReturnedCandidate,
} from '../../../requests/src/contract.ts';
import { RequestSession } from '../../../requests/src/session.ts';
import { parseReturnedCandidate } from '../../../requests/src/validate.ts';
import type { RunsEnvironmentOptions } from './env.ts';
import { reviewRoute } from '../../compose/review-destination.ts';
import { matchesSend, projectEvidence } from './pipeline-evidence.ts';
import { toConnectorPacket, verifyPacket } from './verify-packet.ts';

export const DISCONNECTED_LABEL = 'Not connected — nothing sent';
export const AGENT_REPORTED_LABEL = 'Agent-reported — not independently verified';
export const SIMULATION_LABEL = 'Simulated — nothing sent';
export const SIMULATED_DESTINATION = Object.freeze({
  kind: 'existing-thread' as const, destinationId: syntheticDestination().destinationId, label: SIMULATION_LABEL,
});

export interface RunsPipeline {
  readonly controller: ConnectorController;
  readonly mode: 'production' | 'example';
  readonly connectionLabel: string;
  readonly catalog: HostCatalog;
  freeze(session: RequestSession): Promise<DecisionPacket | null>;
  selectPacket(session: RequestSession, packetId: PacketId): Promise<void>;
  confirm(): Promise<SubmitResult | null>;
  refresh(session: RequestSession): Promise<void>;
  readStatus(session: RequestSession, packetId: PacketId): Promise<HandoffStatus | null>;
  simulateReturn(session: RequestSession, dispatchId: DispatchId): Promise<ReturnedCandidate | null>;
  reportOwnerReturn(
    session: RequestSession, input: Parameters<RequestSession['reportReturn']>[0],
  ): ReturnType<RequestSession['reportReturn']>;
  review(session: RequestSession, ...args: Parameters<RequestSession['review']>): ReturnType<RequestSession['review']>;
}

/** Connector reports are not independent verification, even through a qualified transport. */
export function returnCounts(candidates: readonly ReturnedCandidate[]) {
  return {
    simulated: candidates.filter((item) => item.provenance?.origin !== 'owner-reported' && item.observedStatus === SIMULATION_LABEL).length,
    agentReported: candidates.filter((item) => item.provenance?.origin !== 'owner-reported' && item.observedStatus !== SIMULATION_LABEL).length,
    ownerReported: candidates.filter((item) => item.provenance?.origin === 'owner-reported').length,
    realVerified: 0 as const,
  };
}

function candidateFrom(entry: EvidenceEntry, packet: DecisionPacket): ReturnedCandidate {
  const label = entry.fake ? SIMULATION_LABEL : AGENT_REPORTED_LABEL;
  const id = `${entry.fake ? 'sim' : 'connector'}.${entry.digest.slice('sha256:'.length)}`;
  const evidence = entry.evidence;
  return parseReturnedCandidate({
    candidateId: id,
    packet: { packetId: packet.packetId, authoringDigest: packet.authoringDigest },
    baselineVersionId: evidence.candidate.sourceVersionId ?? packet.sources[0]!.versionId,
    candidateVersionId: null,
    claims: [{
      claimId: `${id}.claim`, text: `${label}. ${evidence.candidate.summary}`,
      level: 'agent-reported', evidence: [],
    }],
    observedStatus: label,
    observedAt: evidence.execution.observedAt,
    evidence: [{ evidenceId: `${id}.evidence`, kind: 'note', label, digest: entry.digest }],
    provenance: {
      origin: 'connector', host: evidence.execution.hostId,
      ...(evidence.execution.model ? { model: `${evidence.execution.model.provider}/${evidence.execution.model.model}` } : {}),
    },
  });
}

function qualifiedJones(descriptor: TransportDescriptor) {
  return descriptor.kind === 'jones-code' && descriptor.provenance === 'jones'
    && descriptor.qualification.level === 'qualified' && typeof descriptor.qualification.evidenceRef === 'string'
    && descriptor.qualification.evidenceRef.trim().length > 0
    && (descriptor.modes === undefined || (Array.isArray(descriptor.modes) && descriptor.modes.includes('existing-thread')));
}

export async function createRunsPipeline(
  options: Omit<RunsEnvironmentOptions, 'compareSlot'>,
): Promise<RunsPipeline> {
  const clock = { now: () => Date.parse(options.clock.now()) };
  const mode = options.mode ?? 'production';
  if (mode === 'example' && options.connection) throw new Error('Example mode cannot use a production connection.');
  const emptyCatalog: HostCatalog = Object.freeze({
    schema: HOST_CATALOG_SCHEMA, generation: 0, complete: true,
    observedAt: options.clock.now(), destinations: Object.freeze([]),
  });
  const exampleDestination = syntheticDestination({ label: SIMULATION_LABEL });
  const exampleCatalog: HostCatalog = Object.freeze({
    ...syntheticCatalog(), destinations: Object.freeze([exampleDestination]),
  });
  let openPacket: DecisionPacket | null = null;
  function getCatalog(packet = openPacket): HostCatalog {
    if (mode === 'example') return exampleCatalog;
    const catalog = options.connection?.getCatalog() ?? emptyCatalog;
    if (catalog.schema !== HOST_CATALOG_SCHEMA) return emptyCatalog;
    const seen = new Set<string>();
    const ambiguous = new Set<string>();
    for (const { destinationId } of catalog.destinations) {
      if (seen.has(destinationId)) ambiguous.add(destinationId);
      seen.add(destinationId);
    }
    const destinations = catalog.destinations.filter(item => !ambiguous.has(item.destinationId)
      && item.mode === 'existing-thread' && isIdText(item.threadRef) && item.endpoint.transport === 'jones-code'
      && (!('deliveryQualified' in item) || item.deliveryQualified === true));
    const bound = packet?.destination;
    if (bound?.kind !== 'existing-thread' || !bound.destinationId.startsWith('review-v1:')) return { ...catalog, destinations };
    // A reviewed packet has one eligible binding. Never fall through to a
    // similarly named endpoint, the example, or a different profile.
    const route = reviewRoute(bound.destinationId);
    const matches = route && destinations.filter(item => item.destinationId === route.locator &&
      item.endpoint.locator === route.locator && !!item.model && item.threadRef === String(item.identity.receiverId));
    const exact = matches?.length === 1 ? matches[0] : null;
    return { ...catalog, destinations: exact ? [{
      ...exact, destinationId: brandId('DestinationId', bound.destinationId), label: bound.label,
    }] : [] };
  }
  let selected: { session: RequestSession; packet: DecisionPacket } | null = null;
  let confirmation: DestinationBinding | null = null;
  let generation = 0;
  let submitting = false;

  function currentDestination(binding: DestinationBinding, packet = openPacket): Destination | null {
    const destination = findDestination(getCatalog(packet), binding.destinationId);
    return destination && sameBinding(binding, bindDestination(destination))
      && evaluateDestination(destination, transports).eligible ? destination : null;
  }

  function exampleReceiver() {
    const receiver = createFakeReceiver({ clock, identity: syntheticIdentity() });
    // A fresh example receiver has no durable ledger; absence cannot clear an unknown effect.
    receiver.setLookupMode('absence-only');
    return receiver;
  }
  const port = mode === 'example' ? exampleReceiver() : options.connection?.transports['jones-code'];
  // Qualification can change while the panel is open or while the outbox probes identity.
  const guardedPort: TransportPort | undefined = port && {
    get descriptor() { return port.descriptor; },
    async identify(endpoint, signal) {
      if (!confirmation || !currentDestination(confirmation)) throw new Error('Confirmation no longer valid.');
      const identity = await port.identify(endpoint, signal);
      if (!confirmation || !currentDestination(confirmation)) throw new Error('Confirmation no longer valid.');
      return identity;
    },
    lookup: (query, signal) => port.lookup(query, signal),
    async send(handoff, endpoint, signal) {
      if (!confirmation || !currentDestination(confirmation)) {
        return { kind: 'rejected', reason: 'Confirmation cancelled or destination changed before send.' };
      }
      return port.send(handoff, endpoint, signal);
    },
  };
  const transports: TransportRegistry = {
    get 'jones-code'() { return mode === 'production' && guardedPort && qualifiedJones(guardedPort.descriptor) ? guardedPort : undefined; },
    'fake-receiver': mode === 'example' ? guardedPort : undefined,
  };
  const evidencePort = options.connection?.readback?.['jones-code'];
  const readback: EvidenceReadbackRegistry = {
    get 'jones-code'() {
      return transports['jones-code'] && evidencePort && qualifiedJones(evidencePort.descriptor) ? evidencePort : undefined;
    },
  };
  const outbox = createOutbox({
    store: options.outboxStore, clock, transports, sessionId: options.ids.next('connector-session'), verifyPacket,
  });
  await outbox.recover();

  const refused = (reason: string): SubmitResult =>
    ({ outcome: 'refused', code: 'packet-invalid', reason, dispatchId: null });

  const canReadEvidence = (binding: DestinationBinding, packet = openPacket) =>
    !!currentDestination(binding, packet) && (mode === 'example' || !!readback['jones-code']);

  async function readState(session: RequestSession, only?: PacketId) {
    const statuses = new Map<PacketId, HandoffStatus>();
    const candidates: { candidate: ReturnedCandidate; binding: DestinationBinding; packet: DecisionPacket }[] = [];
    for (const packet of session.state.packets) {
      if (only && packet.packetId !== only) continue;
      const send = session.state.sends.find(item => item.packet.packetId === packet.packetId);
      if (!send || packet.destination.kind !== 'existing-thread' || packet.lineage.requestId !== session.state.requestId) continue;
      const destination = findDestination(getCatalog(packet), brandId('DestinationId', packet.destination.destinationId));
      if (!destination) continue;
      const dispatchId = await outbox.dispatchIdFor(await toConnectorPacket(packet), destination);
      const record = await outbox.get(dispatchId);
      if (!record || record.dispatchId !== dispatchId || !matchesSend(packet, send, record)) continue;
      const entries = await options.evidenceStore.listByDispatch(dispatchId);
      const { state, completed } = await projectEvidence(packet, record, entries, destination, canReadEvidence(record.destination, packet));
      const dispatcher = reviewRoute(record.destination.destinationId)?.dispatcher;
      const attempt = latestAttempt(record);
      const receipt = attempt?.receipt;
      const model = record.destination.model;
      const status: HandoffStatus = {
        schema: HANDOFF_STATUS_SCHEMA,
        packet: { packetId: packet.packetId, authoringDigest: packet.authoringDigest },
        state: completed && dispatcher ? 'held' : state,
        observedAt: attempt?.updatedAt ?? record.updatedAt,
        destination: { destinationId: record.destination.destinationId, label: record.destination.transport === 'fake-receiver' ? SIMULATION_LABEL : destination.label },
        pinned: { host: record.destination.hostId, ...(model ? { model: `${model.provider}/${model.model}` } : {}) },
        actual: {
          ...(receipt ? { host: receipt.observedHostId } : {}),
          ...(receipt?.observedModel ? { model: `${receipt.observedModel.provider}/${receipt.observedModel.model}` } : {}),
        },
        detail: record.destination.transport === 'fake-receiver' ? SIMULATION_LABEL
          : receipt?.status === 'held' && receipt.reason === 'queued' ? 'Queued in Jones Code. Execution is unconfirmed.'
          : dispatcher && completed ? 'Dispatcher finished the review. Check the proposed route in Jones Code. Coding work is unconfirmed.'
          : completed ? AGENT_REPORTED_LABEL
          : state === 'unknown' ? 'Delivery is unconfirmed. Check status before taking further action.'
          : 'No completed result has been verified.',
      };
      statuses.set(packet.packetId, status);
      if (completed && !dispatcher) candidates.push({ candidate: candidateFrom(completed, packet), binding: record.destination, packet });
    }
    return { statuses, candidates };
  }

  async function refresh(session: RequestSession, revision: number): Promise<void> {
    if (revision !== generation) return;
    const { statuses, candidates } = await readState(session);
    if (revision !== generation) return;
    // These lane readback methods serialize writes without replacing an unsaved editor draft.
    await session.refreshHandoff({ read: async (link) => revision === generation ? statuses.get(link.packetId) ?? null : null });
    // A previously saved failed or cancelled status can refuse a later terminal change.
    if (candidates.length === 0 || revision !== generation) return;
    await session.refreshReturns({
      async list() {
        if (revision !== generation) return [];
        return candidates.filter(({ candidate, binding, packet }) => canReadEvidence(binding, packet) && session.state.statuses.some(status =>
          status.state === 'returned' && status.packet.packetId === candidate.packet.packetId
          && status.packet.authoringDigest === candidate.packet.authoringDigest
          && status.destination?.destinationId === binding.destinationId)).map(item => item.candidate);
      },
    });
  }

  async function selectedDispatch(dispatchId: DispatchId, revision: number) {
    const selection = selected;
    if (!selection) return null;
    const { session, packet } = selection;
    const send = session.state.sends.find(item => item.packet.packetId === packet.packetId);
    const stored = await options.outboxStore.get(dispatchId);
    if (!stored || !send || stored.record.dispatchId !== dispatchId || !matchesSend(packet, send, stored.record)) return null;
    const destination = currentDestination(stored.record.destination);
    if (!destination || await outbox.dispatchIdFor(stored.record.packet, destination) !== dispatchId) return null;
    return revision === generation && selection === selected ? stored : null;
  }

  // Every controller confirmation uses this facade, including confirmations initiated by the panel.
  const guarded: Outbox = {
    ...outbox,
    // Only the example lacks a durable receiver ledger; production reconciliation uses qualified lookup.
    async reconcile(dispatchId) {
      if (mode === 'example') return outbox.recover();
      if (!dispatchId || !await selectedDispatch(dispatchId, generation)) return [];
      return outbox.reconcile(dispatchId);
    },
    async submit(request) {
      const revision = generation;
      const binding = confirmation;
      if (submitting || !selected || !binding) return refused('Select a request before confirming.');
      const { session, packet } = selected;
      const stillConfirmed = () => generation === revision && confirmation === binding && currentDestination(binding);
      submitting = true;
      try {
        if (packet.packetId !== request.packet.packetId || packet.authoringDigest !== request.packet.packetDigest
          || packet.destination.kind !== 'existing-thread' || packet.destination.destinationId !== binding.destinationId
          || !sameBinding(binding, bindDestination(request.destination)) || !await verifyPacket(request.packet)) {
          return refused('Only a verified packet for a qualified existing-thread destination is allowed.');
        }
        if (!stillConfirmed()) return refused('The confirmation was cancelled or its destination changed.');
        const snapshot = await options.requests.store.open(session.state.requestId);
        const head = snapshot.packets.at(-1);
        const destination = stillConfirmed();
        if (!destination || !head || head.packetId !== packet.packetId || head.authoringDigest !== packet.authoringDigest) {
          return refused('The selected frozen packet does not match this request and destination.');
        }
        let pending: Promise<SubmitResult> | null = null;
        // RequestSession writes the T6 record before invoking this synchronous handoff callback.
        // The awaited T12 work remains here; a void DispatchSlot never stands in for a receipt.
        const handed = await session.send({
          requestSend: (link, sent) => {
            if (!stillConfirmed() || link.packetId !== packet.packetId || link.authoringDigest !== packet.authoringDigest
              || !sent || sent.destinationId !== destination.destinationId
              || !session.state.sends.some(item => item.sendId === sent.sendId && item.packet.packetId === packet.packetId)) {
              throw new Error('The confirmed request changed.');
            }
            pending = outbox.submit({ ...request, destination });
          },
        }, packet.packetId, destination.destinationId);
        if (handed === 'blocked') return refused(session.state.error ?? 'The request cannot be sent.');
        if (handed === 'unknown' || !pending) return {
          outcome: 'persist-failed', dispatchId: await outbox.dispatchIdFor(request.packet, destination),
          reason: session.state.error ?? 'Unknown handoff. Do not resend.',
        };
        const result: SubmitResult = await pending;
        // The outbox result is durable; a failed lane read-back must not relabel it unknown. Refresh re-reads it.
        await refresh(session, revision).catch(() => undefined);
        return result;
      } catch (error) {
        return {
          outcome: 'persist-failed',
          dispatchId: await outbox.dispatchIdFor(request.packet, request.destination),
          reason: `Outcome unknown. Read saved state; do not resend. ${error instanceof Error ? error.message : String(error)}`,
        };
      } finally {
        confirmation = null;
        submitting = false;
      }
    },
  };
  const connector = createConnectorController({
    outbox: guarded, transports, clock, evidence: options.evidenceStore, getCatalog,
    readEvidence(dispatchId) {
      const revision = generation;
      return readbackEvidence({
        outbox: { get: async id => id === dispatchId ? selectedDispatch(id, revision) : null },
        evidence: options.evidenceStore, readback, clock,
      }, dispatchId);
    },
    newConfirmationId: () => options.ids.next('confirmation'),
  });
  function invalidate() {
    generation++;
    confirmation = null;
  }
  // The underlying connector describes receiver work. For a routing request
  // that work ends at a proposed destination, before any implementation.
  let last: ConnectorView | undefined;
  let displayed: ConnectorView = connector.view();
  const controller: ConnectorController = {
    ...connector,
    view() {
      const view = connector.view();
      if (view === last) return displayed;
      last = view;
      const { lifecycle, status } = view;
      const dispatcher = view.selectedId && reviewRoute(view.selectedId)?.dispatcher;
      const queued = status?.state === 'held' && status.reason === 'queued';
      if (dispatcher && lifecycle?.stage === 'returned') {
        displayed = { ...view, lifecycle: { ...lifecycle, stageLabel: 'Dispatcher review finished',
          explanation: 'Check the proposed route in Jones Code. Coding work is unconfirmed.' } };
      } else if (queued && lifecycle?.stage === 'held') {
        const explanation = 'Waiting in Jones Code. Check status before taking further action.';
        displayed = { ...view, lifecycle: { ...lifecycle, stageLabel: 'Queued', explanation },
          status: { ...status, stateLabel: 'Queued', reason: null, explanation } };
      } else displayed = view;
      return displayed;
    },
    cancel() { invalidate(); connector.cancel(); },
    setPacket(packet) {
      invalidate();
      if (!packet || !selected || packet.packetId !== selected.packet.packetId || packet.packetDigest !== selected.packet.authoringDigest) {
        selected = null;
        openPacket = null;
      }
      return connector.setPacket(packet);
    },
    select(id) { invalidate(); return connector.select(id); },
    requestSend() {
      if (!selected || submitting || connector.view().busy) return;
      const id = connector.view().selectedId;
      const destination = id && findDestination(getCatalog(), id);
      if (!destination || !currentDestination(bindDestination(destination))) return;
      confirmation = structuredClone(bindDestination(destination));
      connector.requestSend();
    },
  };

  return {
    controller, mode,
    get catalog() { return getCatalog(); },
    get connectionLabel() {
      if (mode === 'example') return SIMULATION_LABEL;
      return getCatalog().destinations.some((item) => item.mode === 'existing-thread' && evaluateDestination(item, transports).eligible)
        ? 'Connected — explicit confirmation required' : DISCONNECTED_LABEL;
    },
    async freeze(session) {
      await session.flush();
      if (session.state.save !== 'saved') return null;
      return session.freeze();
    },
    async selectPacket(session, packetId) {
      controller.cancel();
      if (submitting || controller.view().busy) throw new Error('Wait for the pending confirmation.');
      const revision = generation;
      selected = null;
      openPacket = null;
      const packet = session.state.packets.find((item) => item.packetId === packetId);
      if (!packet) throw new Error('Unknown frozen packet.');
      const input = await toConnectorPacket(packet);
      if (revision !== generation) return;
      openPacket = packet;
      await connector.setPacket(input);
      if (revision !== generation) return;
      if (packet.destination.kind === 'existing-thread') await connector.select(brandId('DestinationId', packet.destination.destinationId));
      if (revision === generation) selected = { session, packet };
    },
    confirm: () => controller.confirm(),
    async readStatus(session, packetId) {
      return (await readState(session, packetId)).statuses.get(packetId) ?? null;
    },
    async refresh(session) {
      if (selected && selected.session !== session) return;
      const revision = generation;
      if (selected?.session === session) await controller.checkStatus();
      await refresh(session, revision);
      if (revision === generation) await controller.refresh();
    },
    async simulateReturn(session, dispatchId) {
      if (mode !== 'example' || !selected || selected.session !== session) return null;
      const revision = generation;
      const { packet } = selected;
      const record = (await selectedDispatch(dispatchId, revision))?.record;
      const attempt = record ? latestAttempt(record) : null;
      if (!record || attempt?.state !== 'accepted' || attempt.receipt?.status !== 'accepted'
        || attempt.receipt.idempotencyKey !== attempt.idempotencyKey || attempt.receipt.provenance !== 'fake') return null;
      const raw = syntheticEvidence({
        dispatchId, attemptId: attempt.attemptId, receipt: attempt.receipt, packet: record.packet,
        model: attempt.receipt.observedModel, evidenceId: `${dispatchId}.return`,
      });
      // No synthetic screenshot or version is presented as an actual artifact.
      const result = await intakeEvidence({ outbox: options.outboxStore, evidence: options.evidenceStore, clock }, {
        ...raw, candidate: { ...raw.candidate, summary: SIMULATION_LABEL, artifacts: [] },
      });
      if (!result.ok || revision !== generation) return null;
      await refresh(session, revision);
      if (revision !== generation) return null;
      await controller.refresh();
      if (revision !== generation) return null;
      return session.state.candidates.find((item) => item.candidateId === candidateFrom(result.entry, packet).candidateId) ?? null;
    },
    reportOwnerReturn: (session, input) => session.reportReturn(input),
    async review(session, candidate, ...args) {
      // Session review can also create a candidate. The pipeline only reviews a return already in this inbox.
      const saved = session.state.candidates.find(item => item.candidateId === candidate.candidateId
        && item.packet.packetId === candidate.packet.packetId && item.packet.authoringDigest === candidate.packet.authoringDigest);
      return saved ? session.review(saved, ...args) : null;
    },
  };
}
