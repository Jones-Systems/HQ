import { useEffect, useRef, useState } from 'react';
import { Button } from '@hq/ui';
import { LOCAL_HOST_ID } from '../../../discovery/src/adapters/local-directory.ts';
import type { ProjectsController } from '../../../projects/src/controller.ts';
import { CaptureFrame } from '../../../projects/src/views/frame.ts';
import type { DesignSectionProps } from '../../../ui/contract.ts';
import type { CatalogEntryWithSource } from '../catalog-read-port.ts';
import { ENROLLED_LABELS } from '../enrolled-catalog.ts';
import { findPreview, openPreviewSource, previewKind, previewUnavailableReason } from '../preview-navigation.ts';
import { isProjectWebsite } from '../project-previews.ts';
import { catalogProject, interactiveTarget } from '../runtime-ports.ts';
import { matchesPreview } from '../source-binding.ts';
import { useDesignWorkspace } from '../workspace-context.tsx';

const states = {
  fresh: 'Fresh', stale: 'Cached', offline: 'Offline · saved snapshot', error: 'Refresh failed',
  timeout: 'Refresh timed out', partial: 'Partial snapshot', 'missing-at-source': 'Missing at source',
};

interface DetailProps {
  entry: CatalogEntryWithSource;
  controller: ProjectsController;
  surface: DesignSectionProps['surface'];
  onClose(): void;
  onPair(): void;
}

export function EnrolledSourceDetails({ entry, controller, surface, onClose, onPair }: DetailProps) {
  const { interactive, projectPreviews } = useDesignWorkspace();
  const close = useRef<HTMLButtonElement>(null);
  const [problem, setProblem] = useState('');
  const preview = interactive.snapshot();
  const candidate = findPreview(preview.items, entry);
  const item = candidate && !isProjectWebsite(candidate) && (!entry.rootId || candidate.entry.rootId === entry.rootId) ? candidate : null;
  const fresh = entry.freshness.status === 'fresh';
  const available = fresh && item !== null && interactiveTarget(item) !== null;
  const destination = available ? projectPreviews?.destination(item) : undefined;
  const pairable = destination && destination.projects.some(saved => saved.id !== entry.sourceProjectId);
  const snapshot = controller.getSnapshot?.();
  const project = available && snapshot?.registry.status === 'ready'
    ? snapshot.registry.projects.find(saved => saved.id === catalogProject(item).id) : undefined;
  const cover = project && snapshot?.summaries.get(project.id)?.cover;
  const updated = entry.freshness.lastSuccessAt;
  const published = entry.publishedAt;
  const source = entry.sourceKind ? ENROLLED_LABELS[entry.sourceKind].label : null;
  const local = entry.hostId === LOCAL_HOST_ID;
  const blocked = preview.destinationEditing ? 'Apply or cancel the capture destination change first.'
    : preview.held ? 'Resolve the current preview notice first.'
    : !interactive.available || !interactive.selectProjectAvailable ? 'Live preview is unavailable in this workspace.' : null;

  useEffect(() => { close.current?.focus(); }, []);
  useEffect(() => {
    if (project && !cover) return controller.requestSummary(project.id, 'visible');
  }, [controller, project, cover]);

  const prepare = async (pair: boolean) => {
    if (!available || blocked || preview.busy || preview.session) return;
    setProblem('');
    await interactive.refresh();
    if (!close.current) return;
    const latest = interactive.snapshot();
    const checked = findPreview(latest.items, entry);
    if (latest.busy || latest.held || latest.destinationEditing || latest.session || latest.error || !matchesPreview(item, checked)) {
      setProblem('The source or capture destination changed. Check the current details before continuing.');
      return;
    }
    if (pair) {
      const selected = await interactive.select(checked);
      if (!close.current) return;
      if (selected && matchesPreview(checked, interactive.snapshot().selected)) onPair();
      else setProblem('Couldn’t confirm the selection. Check the preview panel for details.');
    } else if (!await openPreviewSource(interactive, entry)) {
      setProblem('Couldn’t confirm the preview. Check the preview panel for details.');
    }
  };

  return <section aria-label={`${entry.displayName} source details`} className="hqp-source-details hqe-details"
    onKeyDown={event => {
      if (event.key === 'Escape') { event.stopPropagation(); onClose(); }
    }}>
    <div className="hqe-heading">
      <div>
        <span>{[source, entry.hostLabel !== source && entry.hostLabel, 'Read-only'].filter(Boolean).join(' · ')}</span>
        <h2>{entry.displayName}</h2>
      </div>
      <Button ref={close} size="sm" variant="ghost" onClick={onClose}>Close source details</Button>
    </div>
    <div className="hqe-summary">
      {cover && project && <figure>
        <div {...surface('capture')}><CaptureFrame loader={controller.thumbnails} preview={cover} priority="visible" /></div>
        <figcaption>Saved in {project.name}</figcaption>
      </figure>}
      <div>
        <span className="hqe-freshness">{states[entry.freshness.status]}</span>
        {published !== undefined && <> · {published
          ? <>Published <time dateTime={published}>{new Date(published).toLocaleString()}</time></> : 'Publish date unknown'}</>}
        {updated && <> · {published !== undefined && 'Checked '}<time dateTime={updated}>{new Date(updated).toLocaleString()}</time></>}
        <p>{entry.relativePath}{entry.revision && <> · <code>{entry.revision}</code></>}</p>
        {available && destination && !blocked && <p>{item.project ? <>Captures go to <strong>{item.project.name}</strong>.</>
          : pairable ? 'Capture screens directly or pair with a saved project.' : 'New captures stay with this source.'}</p>}
        {local ? <p>{fresh ? 'Read-only repository on this device.' : 'Refresh the local folder to check for changes.'}</p>
          : !fresh ? <p>Live preview and pairing need a fresh snapshot. Refresh this source in Settings → Projects & Jones.</p>
          : !available ? <p role="status">{preview.busy ? 'Checking preview…' : previewUnavailableReason(item)}</p>
          : blocked && <p role="status">{blocked}</p>}
        <div className="hqe-actions">
          {available && !blocked && <>
            <Button size="sm" disabled={preview.busy} onClick={() => void prepare(false)}>Open {previewKind(item).toLowerCase()}</Button>
            {pairable && <Button size="sm" variant="secondary" disabled={preview.busy} onClick={() => void prepare(true)}>
              {destination.projectId ? 'Manage pairing' : 'Pair with project'}
            </Button>}
          </>}
          {project && <Button size="sm" variant="ghost" onClick={() => controller.openProject(project.id)}>Open saved project</Button>}
        </div>
        {problem && <p role="alert">{problem}</p>}
      </div>
    </div>
    <details>
      <summary>Source information</summary>
      <dl>
        <dt>Host</dt><dd>{entry.hostId}</dd>
        {entry.rootId && <><dt>Root</dt><dd>{entry.rootId}</dd></>}
        <dt>Source ID</dt><dd>{entry.sourceProjectId}</dd>
        {!source && <><dt>Repository</dt><dd>{entry.repoIdentity.normalizedRemote ?? 'Local repository'}</dd></>}
        <dt>Revision</dt><dd>{entry.revision ?? 'Not reported'}</dd>
        <dt>Last successful read</dt><dd>{updated ?? 'Not reported'}</dd>
        {entry.snapshotGeneration != null && <><dt>Generation</dt><dd>{entry.snapshotGeneration}</dd></>}
      </dl>
    </details>
  </section>;
}
