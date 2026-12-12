import type { ProjectContext } from '@hq/contracts';
import { Button } from '@hq/ui';
import { use, useEffect, useState, useSyncExternalStore } from 'react';
import type { DesignSectionProps } from '../../../ui/contract.ts';
import { createCompareController, type CompareController } from '../../../compare/src/controller.ts';
import { comparisonId, panelId, projectId } from '../../../compare/src/ids.ts';
import { createBaselineCandidate, staticSource } from '../../../compare/src/model.ts';
import { CompareWorkspace, compareModeFor, compareSubFor, pairAvailability } from '../../../compare/src/view/index.tsx';
import { BeforeAfter, BeforeAfterControls, type BeforeAfterSide } from '../../../compare/src/view/modes.tsx';
import { buildFrame, Surface } from '../../../compare/src/view/parts.tsx';
import type { ReturnedPair, SavedScreen } from '../../sections/requests/ReturnedComparison.tsx';
import { createProjectCompareCatalog, createWorkspaceCaptureImages } from '../compare-catalog.ts';
import { FAKE_TAG, SYNTHETIC_TAG } from '../labels.ts';
import type { DesignWorkspace } from '../workspace.ts';
import { useDesignProject, useDesignWorkspace } from '../workspace-context.tsx';
import { AnnotationSlot, AnnotationTools, type DrawTool } from './AnnotationSlot.tsx';
import { ProjectScope } from './ProjectScope.tsx';
import { withSectionErrorBoundary } from './SectionErrorBoundary.tsx';
import { SectionFrame } from './SectionFrame.tsx';

/** Compare with annotations in its overlay slot: marks attach to the exact static capture of each panel. */
function CompareViewContent({ context, navigate, sub, navigateSub }: DesignSectionProps) {
  const workspace = useDesignWorkspace();
  const project = useDesignProject(context);
  const [tool, setTool] = useState<DrawTool | null>(null);
  const controller = use(workspace.compareFor(project));
  return <SectionFrame lane="T4 compare + T5 annotations" entry="compare/src/view › CompareWorkspace (renderOverlay → annotations overlay)"
    scope={<ProjectScope project={project} navigate={navigate} />} tags={workspace.bridged ? [workspace.storageTag] : [FAKE_TAG, SYNTHETIC_TAG]}
    notes={workspace.bridged ? ['Saved captures use the selected version. Live previews are unavailable.'] : ['synthetic captures and labelled fake previews (no host surface)', 'marks need a static capture; live previews cannot be annotated']}>
    <CompareWorkspace key={project.id} controller={controller} onOpenProjects={() => navigate({ nav: 'projects', section: 'projects' })}
      mode={compareModeFor(sub)} onModeChange={(next) => navigateSub(compareSubFor(next))}
      renderTools={({ mode, crossfade, hasPanels, hasCapture }) => <AnnotationTools tool={tool} onChange={setTool}
        unavailableReason={crossfade ? 'Turn off Crossfade and use Before / after or Side by side to annotate a saved capture.'
          : mode === 'swipe' ? 'Marks attach to one capture at a time. Switch to Side by side to draw or see them.'
          : mode === 'matrix' ? 'The matrix lists versions, not captures. Switch to Side by side to draw or see marks.'
          : !hasPanels ? 'Add a panel to draw marks on its capture.'
          : hasCapture ? null : 'Marks attach to a static capture. Every panel here is a live preview, which has no frozen bytes to anchor to.'} />}
      renderOverlay={(frame) => <AnnotationSlot frame={frame} tool={tool} />} />
  </SectionFrame>;
}

export const CompareView = withSectionErrorBoundary(CompareViewContent);

/** A temporary Compare controller with no storage, preview or annotation port. Leave the project layout alone. */
async function openReturnedPair(workspace: DesignWorkspace, project: ProjectContext, pair: ReturnedPair, signal: AbortSignal) {
  if (!workspace.bridged) throw new Error('Saved captures are unavailable.');
  // Like Taste, use the local capture reader exposed by the saved-flow adapter.
  const [{ repository, content }, { readCapture }] = await Promise.all([workspace.contentFor(project), workspace.flowsFor(project)]);
  signal.throwIfAborted();
  if (content.projectId !== project.id || !readCapture) throw new Error('Saved captures are unavailable.');
  const catalog = createProjectCompareCatalog(repository, content.projectId);
  const pin = (id: string, { capture }: SavedScreen) => ({ id: panelId(id), source: staticSource(capture), viewport: capture.viewport });
  const comparison = createBaselineCandidate(comparisonId('returned'), projectId(project.id),
    pin('original', pair.original), pin('candidate', pair.candidate));
  return createCompareController(comparison, {
    catalog: {
      // There is no version menu in this viewer. Recheck the two identities before Compare resolves their pixels.
      listViews: async () => [], listVersions: async () => [],
      async getVersion(id, abort) {
        const expected = [pair.original, pair.candidate].find(item => item.version.id === id);
        if (!expected) return null;
        const version = await catalog.getVersion(id, abort);
        if (!version || version.viewId !== expected.version.viewId
          || version.sourceRevision !== expected.version.capture.sourceRevision
          || version.route !== expected.capture.route || version.state !== expected.capture.state) return null;
        const capture = version.captures.find(item => item.captureId === expected.capture.captureId);
        return capture?.origin === expected.capture.origin ? version : null;
      },
    },
    captures: createWorkspaceCaptureImages(readCapture),
  });
}

/** Reuse Compare's before/after viewer without its layout editor or any way to change the two pins. */
function PinnedComparison({ controller, retry }: { controller: CompareController; retry: () => void }) {
  const snapshot = useSyncExternalStore(controller.subscribe, controller.getSnapshot, controller.getSnapshot);
  const [side, setSide] = useState<BeforeAfterSide>('before');
  const { panels } = snapshot.comparison;
  const result = pairAvailability(panels);
  const states = panels.map(panel => snapshot.runtime.get(panel.id));
  if (!result.ok || states.some(state => state && state.status !== 'loading' && state.status !== 'ready')) {
    return <div role="status">Both saved captures must be available and match their digests. <Button size="sm" onClick={retry}>Try again</Button></div>;
  }
  if (states.some(state => state?.status !== 'ready')) return <p role="status">Reading saved captures…</p>;
  return <div className="hqd-returned-pair">
    <BeforeAfterControls side={side} onSide={setSide} />
    <BeforeAfter pair={result.pair} side={side} onSide={setSide} renderPanel={panel => {
      const runtime = snapshot.runtime.get(panel.id);
      const frame = buildFrame(panel, runtime, 1);
      if (!frame || !runtime?.imageSrc) return <p role="status">This capture is unavailable.</p>;
      return <div className="hqd-returned-image" data-version-id={frame.versionId} data-role={panel.role}>
        <Surface panel={panel} runtime={runtime} frame={frame} label={`${panel.role} · ${frame.versionId}`} />
      </div>;
    }} />
  </div>;
}

export function ReturnedCompareView({ project, original, candidate }: ReturnedPair & { project: ProjectContext }) {
  const workspace = useDesignWorkspace();
  const [attempt, setAttempt] = useState(0);
  const [controller, setController] = useState<CompareController | 'failed' | null>(null);
  const retry = () => { setController(null); setAttempt(n => n + 1); };
  useEffect(() => {
    const abort = new AbortController();
    let active: CompareController | undefined;
    void openReturnedPair(workspace, project, { original, candidate }, abort.signal).then(next => {
      if (abort.signal.aborted) { next.dispose(); return; }
      active = next;
      setController(next);
    }, () => { if (!abort.signal.aborted) setController('failed'); });
    return () => { abort.abort(); active?.dispose(); };
  }, [workspace, project, original, candidate, attempt]);
  if (controller === 'failed') return <div role="status">Couldn’t open these saved captures. <Button size="sm" onClick={retry}>Try again</Button></div>;
  return controller ? <PinnedComparison controller={controller} retry={retry} /> : <p role="status">Opening comparison…</p>;
}
