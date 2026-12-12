import { useLayoutEffect, useState } from 'react';
import type { DecisionPacket, RequestId, SourceRef } from '../../requests/src/contract.ts';
import type { RequestSession, SessionState } from '../../requests/src/session.ts';
import type { DesignSectionProps } from '../../ui/contract.ts';
import type { RequestsEnvironment } from '../sections/requests/env.ts';

type Section = 'requests' | 'runs';
type PacketTarget = Pick<DecisionPacket, 'packetId' | 'authoringDigest' | 'sources'>;
export interface RequestTarget {
  readonly section: Section;
  readonly projectId: string;
  readonly requestId: RequestId;
  readonly packet: PacketTarget | null;
}

function inProject(sources: readonly SourceRef[], projectId: string) {
  return sources.length > 0 && sources.every(source => source.projectId === projectId);
}

export function requestInProject(state: SessionState, projectId: string) {
  const sources = state.draft?.sources ?? state.packets.at(-1)?.sources ?? [];
  return (!state.draft || state.draft.requestId === state.requestId) && inProject(sources, projectId) && state.packets.every(packet =>
    packet.projectId === projectId && packet.lineage.requestId === state.requestId && inProject(packet.sources, projectId));
}

/** A continuation can point at different versions. Resolve against the chosen frozen body. */
export function resolvePacket(state: SessionState, target: PacketTarget): DecisionPacket | undefined {
  const packet = state.packets.find(item => item.packetId === target.packetId);
  if (!packet || packet.lineage.requestId !== state.requestId || packet.authoringDigest !== target.authoringDigest
    || packet.sources.length !== target.sources.length || !inProject(packet.sources, packet.projectId)) return;
  return packet.sources.every((source, index) => {
    const expected = target.sources[index]!;
    return source.projectId === expected.projectId && source.viewId === expected.viewId
      && source.versionId === expected.versionId && source.sourceRevision === expected.sourceRevision;
  }) ? packet : undefined;
}

// Requests and Runs have separate chrome state. Carry one explicit choice across the section remount only.
const pending = new WeakMap<RequestsEnvironment, RequestTarget>();

/** The shell can abandon a transition before the lazy destination mounts. */
export function cancelRequestNavigation(env: RequestsEnvironment, destination?: string) {
  const target = pending.get(env);
  if (target && destination !== (target.section === 'runs' ? 'runs/connector' : 'requests/requests')) pending.delete(env);
}

export function useRequestTarget(env: RequestsEnvironment, section: Section): RequestTarget | null {
  const [arrival] = useState(() => pending.get(env));
  useLayoutEffect(() => {
    if (arrival && pending.get(env) === arrival) pending.delete(env);
  }, [env, arrival]);
  return arrival?.section === section ? arrival : null;
}

export function openRequestSection(env: RequestsEnvironment, navigate: DesignSectionProps['navigate'],
  section: Section, projectId: string, session?: RequestSession, packet?: DecisionPacket) {
  if (session) {
    const state = session.state;
    if (!requestInProject(state, projectId) || (section === 'runs' && !state.packets.length)
      || (packet && !resolvePacket(state, packet))) return;
    pending.set(env, { section, projectId, requestId: state.requestId,
      packet: packet ? { packetId: packet.packetId, authoringDigest: packet.authoringDigest, sources: packet.sources } : null });
  } else cancelRequestNavigation(env);
  navigate(section === 'runs' ? { nav: 'runs', section: 'connector' } : { nav: 'requests', section: 'requests' });
}
