import type { DecisionPacket } from '../src/contract.ts';
import { plural } from './model.ts';

export type SourceLabel = (versionId: string) => string | null;

export function versionName(id: string): string {
  return `Version ${id.length > 20 ? `${id.slice(0, 10)}…${id.slice(-6)}` : id}`;
}

export function ReturnTime({ at }: { readonly at: string }) {
  return <time dateTime={at}>{at.slice(0, 19).replace('T', ' ')} UTC</time>;
}

/** The first frozen source is the baseline used by reportOwnerReturn. */
export function ReturnPacket({ packet, sourceLabel, baseline = packet.sources[0]?.versionId }: {
  readonly packet: DecisionPacket;
  readonly sourceLabel?: SourceLabel;
  readonly baseline?: string;
}) {
  const name = baseline && sourceLabel?.(baseline)?.trim();
  const capture = packet.evidence.find((item) => item.kind === 'capture' && item.versionId === baseline);
  const scope = packet.intent.split('\n', 1)[0]?.trim() ?? '';
  return <span className="hqr-version-text">
    <strong className="hqr-version-label">{packet.title} · Packet #{packet.lineage.sequence}</strong>
    {scope && scope !== packet.title && <span>{scope.length > 100 ? `${scope.slice(0, 99)}…` : scope}</span>}
    <span className="hqr-version-note">
      {baseline && (name || <>{capture && `${capture.label} · `}{versionName(baseline)}</>)}
      {packet.sources.length > 1 && ` + ${plural(packet.sources.length - 1, 'other version')}`}
      {packet.annotations.length > 0 && ` · ${plural(packet.annotations.length, 'mark')}`}
    </span>
    <span className="hqr-version-note">Frozen <ReturnTime at={packet.frozenAt} /></span>
  </span>;
}
