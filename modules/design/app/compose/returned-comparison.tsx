import type { ProjectContext } from '@hq/contracts';
import { lazy, useMemo, type ReactNode } from 'react';
import { parseProjectId, parseVersionId, parseViewId } from '../../compare/src/ids.ts';
import type { ProjectContent, VersionRecord } from '../../projects/src/content.ts';
import type { DecisionPacket, ReturnedCandidate } from '../../requests/src/contract.ts';
import { sourcesMatch } from '../sections/requests/handoff.ts';
import {
  ReturnedComparisonContext, type ReturnedComparisonHost, type ReturnVersions, type SavedScreen,
} from '../sections/requests/ReturnedComparison.tsx';
import { staticCaptureOf } from './compare-catalog.ts';
import { useDesignWorkspace } from './workspace-context.tsx';

const Viewer = lazy(async () => ({ default: (await import('./views/CompareView.tsx')).ReturnedCompareView }));

/** RequestPicker owns the resolved project, including shell-only selections and the session-only sample. */
export function ReturnedComparisonProvider({ project, revision, children }: {
  readonly project: ProjectContext;
  readonly revision: number;
  readonly children: ReactNode;
}) {
  const workspace = useDesignWorkspace();
  const host = useMemo<ReturnedComparisonHost | null>(() => workspace.bridged ? {
    project, revision, sample: workspace.storageTag.status === 'sample', Viewer,
    async load(requestId, packet, candidate) {
      return returnedVersions(project, requestId, packet, candidate, await workspace.readContent(project));
    },
  } : null, [workspace, project, revision]);
  return <ReturnedComparisonContext.Provider value={host}>{children}</ReturnedComparisonContext.Provider>;
}

/** Requests already verified the packet digest on load. Check the exact link and frozen sources against Projects. */
export function returnedVersions(project: ProjectContext, requestId: string, packet: DecisionPacket,
  candidate: ReturnedCandidate, content: ProjectContent): ReturnVersions {
  if (packet.lineage.requestId !== requestId || packet.packetId !== candidate.packet.packetId
    || packet.authoringDigest !== candidate.packet.authoringDigest || packet.projectId !== project.id
    || content.projectId !== project.id || !packet.sources.some(source => source.versionId === candidate.baselineVersionId)
    || !sourcesMatch(packet, content)) {
    return { reason: 'The saved project and the frozen sources for this return do not match.' };
  }

  if (!parseProjectId(project.id)) return { reason: 'Compare cannot open this project identifier.' };
  const titles = new Map(content.views.map(view => [view.id, view.title]));
  function screen(version: VersionRecord | undefined): SavedScreen | null {
    if (!version || !parseVersionId(version.id) || !parseViewId(version.viewId)) return null;
    const view = titles.get(version.viewId);
    const capture = staticCaptureOf(version, project.id);
    return view && capture ? { version, view, capture } : null;
  }
  const original = screen(content.versions.find(version => version.id === candidate.baselineVersionId));
  if (!original) return { reason: 'The original version has no supported saved capture in this project.' };

  // An unavailable explicit binding cannot be replaced by a different saved version.
  if (candidate.candidateVersionId !== null) {
    const bound = screen(content.versions.find(version => version.id === candidate.candidateVersionId));
    if (!bound) return { reason: `Compare can’t open the linked version “${candidate.candidateVersionId}” as a saved capture in this project.` };
    if (bound.version.id === original.version.id) {
      return { reason: 'The return links to the original version itself.' };
    }
    const evidence = [...candidate.evidence, ...candidate.claims.flatMap(claim => claim.evidence)];
    if (evidence.some(item => item.kind === 'capture' && item.versionId === bound.version.id
      && item.digest !== bound.capture.captureDigest)) {
      return { reason: 'The saved candidate differs from the capture identified by this return.' };
    }
    return { original, bound, choices: [] };
  }
  const choices = content.versions.flatMap(version => {
    const option = version.id === original.version.id ? null : screen(version);
    return option ? [option] : [];
  });
  return { original, bound: null, choices };
}
