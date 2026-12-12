import { useEffect, useState } from 'react';
import { Button, StatusChip } from '@hq/ui';
import type { AssetRef, BlobDigest } from '../src/contract.ts';
import type { CaptureId, SubjectId } from '../src/graph-contract.ts';
import { describeEvidence, platformName } from '../src/provenance.ts';
import { AVAILABILITY_TEXT, rightsLabel, type ReferenceFlow } from './graph-view-model.ts';
import { ScreenViewer } from './ScreenViewer.tsx';
import { thumbnailPresentation, type ProjectRef } from './view-model.ts';

export interface FlowPreviews {
  readonly previewUrl: (digest: BlobDigest) => string | null;
  readonly previewImage?: ((asset: AssetRef) => Promise<string | null>) | null;
}

export function FlowPicker({ flows, open }: { flows: readonly ReferenceFlow[]; open: (id: SubjectId) => void }) {
  if (!flows.length) return null;
  if (flows.length === 1) {
    const flow = flows[0]!;
    return <Button className="hq-refs-flow-picker" size="sm" onClick={() => open(flow.id)}
      title={flow.app.appName + ' · ' + flow.title}><span>Flow · {flow.title}</span></Button>;
  }
  return <select className="hq-refs-flow-picker" aria-label="Browse flows" value=""
    onChange={(event) => {
      const flow = flows.find((item) => item.id === event.currentTarget.value);
      if (flow) open(flow.id);
    }}>
    <option value="">Browse flows ({flows.length})</option>
    {flows.map((flow) => <option key={flow.id} value={flow.id}>
      {flow.app.appName} · {flow.title} ({flow.steps.length})
    </option>)}
  </select>;
}

interface FlowProps extends FlowPreviews {
  readonly flow: ReferenceFlow;
  readonly project: ProjectRef | null;
  readonly pinned: ReadonlySet<CaptureId>;
  readonly pin: (id: CaptureId) => void;
  readonly banner: string | null;
  readonly error: string | null;
  readonly close: () => void;
  readonly reload: () => void;
}

/** Read only the visible step, through the same verified workspace preview port as the library. */
function useScreenImage(asset: AssetRef | null, { previewImage, previewUrl }: FlowPreviews) {
  const [image, setImage] = useState<{ asset: AssetRef; provider: FlowPreviews['previewImage']; src: string | null } | null>(null);
  useEffect(() => {
    if (!asset || !previewImage) return;
    let active = true;
    void Promise.resolve().then(() => previewImage(asset)).catch(() => null).then((src) => {
      if (active) setImage({ asset, provider: previewImage, src });
    });
    return () => { active = false; };
  }, [asset, previewImage]);
  if (!asset) return null;
  if (!previewImage) return previewUrl(asset.digest);
  return image?.asset === asset && image.provider === previewImage ? image.src : undefined;
}

export function ReferenceFlowViewer(props: FlowProps) {
  const { flow, project, pinned, close, pin, banner, error, reload } = props;
  const [index, setIndex] = useState(0);
  const position = Math.min(index, flow.steps.length - 1);
  const step = flow.steps[position]!;
  const capture = step.head;
  const asset = capture?.availability.content === 'present' && capture.asset?.mediaType.startsWith('image/') ? capture.asset : null;
  const src = useScreenImage(asset, props);
  const evidence = capture && describeEvidence({ kind: capture.kind, source: flow.app, nativeEvidence: capture.nativeEvidence });
  const rights = capture && rightsLabel(capture);
  const availability = step.availability ? AVAILABILITY_TEXT[step.availability] : 'No capture yet';
  return <ScreenViewer itemKey={step.subject.id + '-' + position} noun="screen" title={step.subject.title}
    position={position + 1} total={flow.steps.length} close={close} pending={src === undefined} src={src ?? null}
    placeholder={asset || capture?.availability.content === 'present' ? 'Preview unavailable' : availability}
    presentation={asset ? thumbnailPresentation(flow.app, asset.w, asset.h) : undefined}
    previous={position > 0 ? () => setIndex(position - 1) : null}
    next={position + 1 < flow.steps.length ? () => setIndex(position + 1) : null}>
    <p className="hq-refs-origin">{flow.app.appName} · {platformName(flow.app.platform)}</p>
    <h4>{flow.title}</h4>
    <ol className="hq-refs-steps" aria-label="Flow screens">
      {flow.steps.map((item, i) => <li key={item.subject.id + '-' + i}>
        <Button size="sm" variant="ghost" aria-current={i === position ? 'step' : undefined} onClick={() => setIndex(i)}>
          <span>{i + 1}</span> {item.subject.title}
        </Button>
      </li>)}
    </ol>
    {banner && <p className="hq-refs-error" role="alert">{banner} <Button size="sm" onClick={reload}>Reload graph</Button></p>}
    {error && !banner && <p className="hq-refs-error" role="alert">{error}</p>}
    {capture && evidence && rights ? <>
      <p className="hq-refs-badges">
        <StatusChip label={evidence.label} tone="neutral" />
        <StatusChip label={rights.label} tone={rights.publishable ? 'success' : 'unknown'} />
      </p>
      {evidence.caveat && <p className="hq-refs-caveat">{evidence.caveat}</p>}
      <div className="hq-refs-lightbox-actions">
        {project && pinned.has(capture.id) ? <StatusChip tone="success" label={'Pinned in ' + project.name} />
          : <Button size="sm" disabled={!project || !!banner} onClick={() => pin(capture.id)}>
            {project ? 'Pin this capture in ' + project.name : 'Open a project to pin'}
          </Button>}
      </div>
      <h4>Provenance</h4>
      <dl>
        <dt>App ID</dt><dd>{flow.app.appId}</dd>
        <dt>Captured</dt><dd>{capture.capturedAt} ({capture.capturedBy})</dd>
        <dt>Availability</dt><dd>{availability}</dd>
        {asset?.w && asset.h && <><dt>Size</dt><dd>{asset.w} × {asset.h}</dd></>}
        {capture.provenance.producer && <><dt>Producer</dt><dd>{capture.provenance.producer.label ?? capture.provenance.producer.id}</dd></>}
        {capture.rights.basis && <><dt>Rights basis</dt><dd>{capture.rights.basis}</dd></>}
        {capture.rights.attribution && <><dt>Attribution</dt><dd>{capture.rights.attribution}</dd></>}
        {capture.asset && <><dt>Digest</dt><dd>{capture.asset.digest}</dd></>}
      </dl>
    </> : <p className="hq-refs-muted">This step has no saved capture.</p>}
  </ScreenViewer>;
}
