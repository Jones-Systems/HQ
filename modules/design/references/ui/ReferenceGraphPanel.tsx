import { useCallback, useMemo, useState, useSyncExternalStore, type ReactNode } from 'react';
import type { CaptureId, SubjectId } from '../src/graph-contract.ts';
import { pinsForProject } from '../src/graph-ops.ts';
import type { ReferenceGraph } from '../src/graph-service.ts';
import { FlowPicker, ReferenceFlowViewer, type FlowPreviews } from './ReferenceFlowViewer.tsx';
import { ReferenceGraphView } from './ReferenceGraphView.tsx';
import type { GraphSelection } from './graph-view-model.ts';
import { buildGraphView } from './graph-view-model.ts';
import type { ProjectRef } from './view-model.ts';

export interface ReferenceGraphPanelProps extends Partial<FlowPreviews> {
  /** Opened by root with qualified (or explicitly labelled fake) ports. */
  readonly graph: ReferenceGraph;
  readonly currentProject: ProjectRef | null;
  /** Optional sink for failed mutations; defaults to ignoring them. */
  readonly onError?: (code: string) => void;
  readonly hideWhenEmpty?: boolean;
  /** Let the library place the same graph's flow picker alongside its filters. */
  readonly children?: (flowControls: ReactNode) => ReactNode;
}

/** Connects the graph service to the view. Selection is view-local state. */
export function ReferenceGraphPanel({ graph, currentProject, onError, hideWhenEmpty, children, previewUrl, previewImage }: ReferenceGraphPanelProps) {
  const subscribe = useCallback((listener: () => void) => graph.subscribe(listener), [graph]);
  const readState = () => graph.state;
  const readAccess = () => graph.access;
  const state = useSyncExternalStore(subscribe, readState, readState);
  const access = useSyncExternalStore(subscribe, readAccess, readAccess);
  const [selection, setSelection] = useState<GraphSelection>({ subjectId: null, captureId: null });
  const [flowId, setFlowId] = useState<SubjectId | null>(null);
  const [error, setError] = useState<string | null>(null);
  const view = useMemo(() => buildGraphView(state, access, selection, currentProject), [state, access, selection, currentProject]);
  const flow = view.flows.find((item) => item.id === flowId);
  const pin = (id: CaptureId) => {
    if (!currentProject || !view.canEdit) return;
    void graph.pin(id, currentProject.id).then((outcome) => {
      setError(outcome.ok ? null : 'Could not confirm this pin. Check the saved graph before trying again.');
      if (!outcome.ok) onError?.(outcome.code);
    }, () => setError('Could not confirm this pin. Check the saved graph before trying again.'));
  };
  const reload = () => { void graph.reload().then(() => setError(null), () => setError('Could not reload the graph.')); };
  return <>
    {children?.(view.flows.length > 0 ? <FlowPicker flows={view.flows} open={setFlowId} /> : null)}
    {error && !flow && !view.banner && <p className="hq-refs-error" role="alert">{error}</p>}
    {!(hideWhenEmpty && !view.rows.length && !view.banner) && <ReferenceGraphView view={view}
      onSelectSubject={(subjectId: SubjectId | null) => setSelection({ subjectId, captureId: null })}
      onSelectCapture={(captureId: CaptureId) => setSelection((current) => ({ ...current, captureId }))}
      onBrowseFlow={setFlowId} onPinCapture={pin} onReload={reload} />}
    {flow && <ReferenceFlowViewer key={flow.id} flow={flow} project={currentProject}
      pinned={new Set(currentProject ? pinsForProject(state, currentProject.id).map((item) => item.captureId) : [])}
      pin={pin} banner={view.banner} error={error} close={() => setFlowId(null)} reload={reload}
      previewUrl={previewUrl ?? (() => null)} previewImage={previewImage} />}
  </>;
}
