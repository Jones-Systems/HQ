import type { ProjectContext } from '@hq/contracts';
import { Button, Dialog, ErrorBoundary, Portal, Select } from '@hq/ui';
import { createContext, Suspense, useState, type ComponentType } from 'react';
import type { StaticCapture } from '../../../compare/src/contract.ts';
import type { VersionRecord } from '../../../projects/src/content.ts';
import type { DecisionPacket, ReturnedCandidate } from '../../../requests/src/contract.ts';
import { useSimulationLabel } from '../../../requests/ui/context.ts';
import { useLoadable } from '../../../requests/ui/hooks.ts';
import { PROVENANCE_LABELS, returnProvenance } from '../../../requests/ui/model.ts';
import { ReturnTime } from '../../../requests/ui/ReturnPacket.tsx';
import './returned-comparison.css';

export interface SavedScreen {
  readonly version: VersionRecord;
  readonly view: string;
  readonly capture: StaticCapture;
}

export interface ReturnedPair {
  readonly original: SavedScreen;
  readonly candidate: SavedScreen;
}

export type ReturnVersions =
  | { readonly reason: string }
  | { readonly original: SavedScreen; readonly bound: SavedScreen | null; readonly choices: readonly SavedScreen[] };

/** The host supplies only the current project's saved versions and a read-only viewer. */
export interface ReturnedComparisonHost {
  readonly project: ProjectContext;
  readonly revision: number;
  readonly sample: boolean;
  readonly Viewer: ComponentType<ReturnedPair & { project: ProjectContext }>;
  load(requestId: string, packet: DecisionPacket, candidate: ReturnedCandidate): Promise<ReturnVersions>;
}

export const ReturnedComparisonContext = createContext<ReturnedComparisonHost | null>(null);

interface Props {
  readonly host: ReturnedComparisonHost;
  readonly requestId: string;
  readonly packet: DecisionPacket;
  readonly candidate: ReturnedCandidate;
}

function describe({ view, version, capture }: SavedScreen) {
  const origin = capture.fixture ? 'Sample' : capture.origin === 'imported' ? 'Imported' : 'Browser capture';
  return `${view} · v${version.ordinal} · ${version.label} · ${origin} · ${version.id}`;
}

function SavedVersions({ host, requestId, packet, candidate, provenance }: Props & { provenance: string }) {
  const { project, Viewer } = host;
  const [choice, setChoice] = useState('');
  const [open, setOpen] = useState(false);
  const close = () => setOpen(false);
  const { state, reload } = useLoadable(() => host.load(requestId, packet, candidate), 'versions');
  if (state.status === 'loading') return <p role="status">Checking saved versions…</p>;
  if (state.status === 'error') return <div role="status">Couldn’t read this project’s versions. <Button size="sm" onClick={reload}>Try again</Button></div>;
  if ('reason' in state.value) return <p role="note">{state.value.reason}</p>;
  const { original, bound, choices } = state.value;
  const selected = bound ?? choices.find(item => item.version.id === choice);
  const attribution = <>
    <p><strong>Original</strong> {describe(original)} · Revision {original.version.capture.sourceRevision}</p>
    {selected && <p><strong>{bound ? 'Linked by this return' : 'Chosen by you'}</strong> {describe(selected)}
      {selected.version.capture.sourceRevision && <> · Revision {selected.version.capture.sourceRevision}</>}</p>}
  </>;
  return <>
    {attribution}
    {!bound && (choices.length === 0
      ? <p>Save another capture in this project to compare it with the original.</p>
      : <Select label="Saved version to compare" placeholder="Choose a saved version" value={choice}
        description="This return has no linked version. Your choice is for viewing only and does not verify the change."
        onChange={event => setChoice(event.currentTarget.value)}>
        {choices.map(item => <option key={item.version.id} value={item.version.id}>{describe(item)}</option>)}
      </Select>)}
    {(bound || choices.length > 0) && <Button size="sm" disabled={!selected} onClick={() => setOpen(true)}>Compare with original</Button>}
    {open && selected && <Portal>
      <Dialog open className="hqd-returned-dialog" title={`Compare · Packet #${packet.lineage.sequence}`} onClose={close}
        actions={<Button onClick={close}>Back to return</Button>}>
        <div className="hqd-returned-attribution">
          <p><strong>{packet.title}</strong> · {project.name} · {provenance} · <ReturnTime at={candidate.observedAt} /></p>
          {attribution}
          <p>{host.sample && 'Fictional sample · Session only. '}
            {bound ? 'The return links these versions. Implementation remains unverified.' : 'You chose this version for comparison only. The return has no linked version.'}</p>
          <details>
            <summary>Frozen packet and return</summary>
            <p>Project {project.id} · Request {requestId} · Packet {packet.packetId} · Frozen <ReturnTime at={packet.frozenAt} /></p>
            <p>{packet.authoringDigest}</p>
            <p>Return {candidate.candidateId}{candidate.provenance?.host && ` · ${candidate.provenance.host}`}
              {candidate.provenance?.model && ` · ${candidate.provenance.model}`}</p>
            <p>Original view {original.version.viewId} · {original.capture.captureDigest}</p>
            <p>Comparison view {selected.version.viewId} · {selected.capture.captureDigest}</p>
          </details>
        </div>
        <ErrorBoundary fallback={() => <p role="alert">Couldn’t show the comparison. Return to the review to continue.</p>}>
          <Suspense fallback={<p role="status">Opening comparison…</p>}>
            <Viewer project={project} original={original} candidate={selected} />
          </Suspense>
        </ErrorBoundary>
      </Dialog>
    </Portal>}
  </>;
}

/** Keep the selected review mounted, including its draft note and judgments, while the dialog is open. */
export function ReturnedComparison(props: Props) {
  const simulation = useSimulationLabel();
  const provenance = PROVENANCE_LABELS[returnProvenance(props.candidate, simulation)];
  return <section className="hqd-returned-comparison" aria-label="Compare saved versions">
    {props.candidate.candidateVersionId === null && <>
      <h2 tabIndex={-1}>Compare saved versions</h2>
      <p>{props.packet.title} · Packet #{props.packet.lineage.sequence} · {provenance}</p>
    </>}
    {props.packet.projectId === props.host.project.id
      ? <SavedVersions key={props.host.revision} {...props} provenance={provenance} />
      : <p role="note">This packet belongs to a different project.</p>}
  </section>;
}
