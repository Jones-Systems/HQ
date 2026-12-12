import { digestOf } from '../../../connector/src/canonical.ts';
import { DISPATCH_SCHEMA, latestAttempt, type DispatchRecord } from '../../../connector/src/dispatch.ts';
import { parseResultEvidence, type EvidenceEntry } from '../../../connector/src/evidence.ts';
import type { Destination } from '../../../connector/src/host-catalog.ts';
import { isIdText } from '../../../connector/src/ids.ts';
import { dispatchLifecycle } from '../../../connector/src/lifecycle.ts';
import { isTimestamp } from '../../../connector/src/validate.ts';
import type { DecisionPacket, HandoffState, SendRecord } from '../../../requests/src/contract.ts';

export function matchesSend(packet: DecisionPacket, send: SendRecord, record: DispatchRecord): boolean {
  return packet.destination.kind === 'existing-thread'
    && send.requestId === packet.lineage.requestId
    && send.packet.packetId === packet.packetId && send.packet.authoringDigest === packet.authoringDigest
    && send.destination.destinationId === packet.destination.destinationId
    && record.schema === DISPATCH_SCHEMA && record.destination.mode === 'existing-thread'
    && record.packet.packetId === packet.packetId && record.packet.packetDigest === packet.authoringDigest
    && record.destination.destinationId === packet.destination.destinationId;
}

export async function projectEvidence(
  packet: DecisionPacket, record: DispatchRecord, entries: readonly EvidenceEntry[],
  destination: Destination, qualified: boolean,
): Promise<{ state: HandoffState; completed: EvidenceEntry | null }> {
  const withoutReturn = (state: HandoffState) => ({ state, completed: null });
  const attempt = latestAttempt(record);
  const lifecycle = dispatchLifecycle(record, entries, { catalogDestination: destination });
  // Intake can retain evidence for a held receipt. Only an accepted attempt can report execution.
  if (attempt?.state !== 'accepted') return withoutReturn(lifecycle.stage);
  const receipt = attempt.receipt;
  if (receipt?.status !== 'accepted' || !isIdText(receipt.receiptId) || !isTimestamp(receipt.at)
    || !isIdText(attempt.confirmationId) || !isTimestamp(attempt.confirmedAt)
    || !isIdText(attempt.idempotencyKey) || receipt.idempotencyKey !== attempt.idempotencyKey
    || lifecycle.anomalies.length > 0) return withoutReturn('unknown');

  const deciding = lifecycle.evidence.latest;
  if (!deciding) return withoutReturn('queued');
  if (deciding.execution === 'unknown') return withoutReturn('unknown');
  if (!qualified) return withoutReturn('unknown');

  // Use the exact entry that won the lifecycle's receipt, route and terminal checks.
  const matches = entries.filter(entry => entry.evidence.evidenceId === deciding.evidenceId);
  const entry = matches[0];
  if (!entry || matches.length !== 1 || entry.digest !== deciding.digest || entry.fake !== lifecycle.fake) {
    return withoutReturn('unknown');
  }
  const parsed = parseResultEvidence(entry.evidence);
  if (!parsed.ok || await digestOf(parsed.evidence) !== entry.digest) return withoutReturn('unknown');
  const { candidate, execution } = parsed.evidence;
  if (candidate.sourceVersionId && !packet.sources.some(source => source.versionId === candidate.sourceVersionId)) {
    return withoutReturn('unknown');
  }
  if (receipt.observedModel && (receipt.observedModel.provider !== execution.model?.provider
    || receipt.observedModel.model !== execution.model?.model)) return withoutReturn('unknown');
  if (lifecycle.stage !== 'returned' || execution.status !== 'completed') return withoutReturn(lifecycle.stage);
  return { state: 'returned', completed: entry };
}
