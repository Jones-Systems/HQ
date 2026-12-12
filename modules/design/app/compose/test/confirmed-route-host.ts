import type {
  JonesDestination, JonesParams, JonesReceipt, JonesResult, JonesReviewTarget, JonesTransport, JonesValues,
} from '@hq/contracts/jones-code';
import { createJonesConnection } from '../../../../../apps/desktop/src/interactive-runtime.ts';
import type { ResultEvidence } from '../../../connector/src/evidence.ts';
import { syntheticEvidence, syntheticIdentity } from '../../../connector/src/fakes.ts';
import { brandId } from '../../../connector/src/ids.ts';

const identity = syntheticIdentity();
const model = { provider: 'synthetic', model: 'review-model' };
const locator = 'destination:f084ae6d-2567-4f90-adb0-65a76c00c7ce';
const saved: JonesDestination = {
  destinationId: brandId('DestinationId', locator), label: 'Saved review thread',
  endpoint: { transport: 'jones-code', locator }, mode: 'existing-thread',
  identity, threadRef: brandId('ThreadRef', identity.receiverId), model,
  deliveryQualified: true, deliveryReason: 'Synthetic fixture only', status: 'reachable',
  freshness: { status: 'fresh', generation: 1, lastSuccessAt: '2026-01-01T00:00:00Z' },
};
const dispatcher = {
  kind: 'dispatcher', token: 'slot-token', title: 'Review', projectLabel: 'Shop', environmentLabel: 'Studio',
  link: 't3-thread://v2/studio/review', threadCreatedAt: '2026-01-01T00:00:00Z', slotStatus: 'ready', slotRevision: 7,
  delivery: { prefix: `review-v1:${locator}:dispatcher:${'a'.repeat(64)}:`, model },
} satisfies JonesReviewTarget;
const thread = {
  kind: 'thread', token: 'thread-token', title: 'Checkout', projectLabel: 'Shop', environmentLabel: 'Studio',
  link: 't3-thread://v2/studio/checkout', threadCreatedAt: '2026-01-01T00:00:00Z', slotStatus: null, slotRevision: null,
  delivery: { prefix: `review-v1:${locator}:thread:${'b'.repeat(64)}:`, model },
} satisfies JonesReviewTarget;

type Reply<R extends keyof JonesParams> = (params: JonesParams[R]) => JonesResult<JonesValues[R]>;
type Replies = { [R in keyof JonesParams]?: Reply<R> };

/** The real renderer adapter and review dialog share one in-memory IPC peer. */
export async function routeHost(outcome: 'accepted' | 'lost' | 'queued-thread') {
  const calls: [keyof JonesParams, unknown][] = [];
  const copies: string[] = [];
  const submissions: JonesParams['jonesCode.send'][] = [];
  const direct = outcome === 'queued-thread';
  const target = direct ? thread : dispatcher;
  let receipt: JonesReceipt | undefined;
  let report: ResultEvidence | undefined;

  function acceptQueued() {
    if (!direct || receipt?.status !== 'held') throw Error('Expected a queued thread submission');
    const { reason: _queued, ...prior } = receipt;
    receipt = { ...prior, status: 'accepted', at: new Date().toISOString() };
  }

  function reportRun(status: 'running' | 'completed', summary: string) {
    const sent = submissions[0]?.handoff;
    if (!direct || !sent || receipt?.status !== 'accepted') throw Error('Expected an accepted thread submission');
    const evidence = syntheticEvidence({ ...sent, receipt, model, evidenceId: `ev.synthetic-${status}` });
    report = {
      ...evidence, provenance: 'jones', candidate: { ...evidence.candidate, summary, artifacts: [] },
      execution: { ...evidence.execution, status, observedAt: new Date().toISOString() },
    };
  }

  const replies: Replies = {
    'jonesCode.status': () => ({ ok: true, value: {
      state: 'connected', destinations: [saved], descriptor: {
        kind: 'jones-code', provenance: 'jones', label: 'Synthetic Jones', modes: ['existing-thread'],
        qualification: { level: 'qualified', evidenceRef: 'fixture-only' },
      },
    } }),
    'jonesCode.reviewTargets': () => ({ ok: true, value: {
      environmentLabel: target.environmentLabel, dispatcherStatus: direct ? 'unbound' : 'ready',
      dispatcher: direct ? null : dispatcher, projects: [], threads: direct ? [thread] : [], unavailableCount: 0,
    } }),
    'jonesCode.verifyReviewTarget': ({ token }) => token === target.token
      ? { ok: true, value: target } : { ok: false, kind: 'unavailable' },
    'jonesCode.identify': () => ({ ok: true, value: identity }),
    'jonesCode.send': request => {
      submissions.push(request);
      receipt = {
        receiptId: brandId('ReceiptId', 'jcs1:synthetic-run'), idempotencyKey: request.handoff.idempotencyKey,
        observedHostId: identity.hostId, observedReceiverId: identity.receiverId, observedModel: model,
        provenance: 'jones', at: new Date().toISOString(), status: outcome === 'accepted' ? 'accepted' : 'held',
        ...(outcome === 'accepted' ? {} : { reason: 'queued' }),
      };
      // A queued submission survives even when its acknowledgement never reaches the renderer.
      return outcome === 'lost' ? { ok: false, kind: 'unknown' } : { ok: true, value: { kind: receipt.status, receipt } };
    },
    'jonesCode.lookup': ({ idempotencyKey }) => receipt && idempotencyKey === receipt.idempotencyKey
      ? { ok: true, value: { kind: 'found', receipt } } : { ok: true, value: { kind: 'not-found' } },
    'jonesCode.readEvidence': () => {
      if (direct) return { ok: true, value: report ? { kind: 'found', documents: [report] } : { kind: 'none-yet' } };
      const sent = submissions[0]?.handoff;
      if (!sent || !receipt) return { ok: true, value: { kind: 'none-yet' } };
      const evidence = syntheticEvidence({ ...sent, receipt, model });
      return { ok: true, value: { kind: 'found', documents: [{ ...evidence, provenance: 'jones' }] } };
    },
  };
  const transport: JonesTransport = {
    async call<R extends keyof JonesParams>(route: R, params: JonesParams[R]): Promise<JonesResult<JonesValues[R]>> {
      calls.push([route, params]);
      const reply: Reply<R> | undefined = replies[route];
      if (!reply) throw new Error(`Unexpected Jones call: ${route}`);
      return reply(params);
    },
  };
  const runtime = createJonesConnection(transport);
  await runtime.refresh();
  const handoff = { call: transport.call, async copy(text: string) { copies.push(text); } };
  return { calls, copies, submissions, dispatcher, thread, saved, acceptQueued, reportRun,
    ports: { handoff, runsConnection: runtime.connection } };
}
