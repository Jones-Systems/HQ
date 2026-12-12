import { useState } from 'react';
import { Button } from '@hq/ui';
import type { AnnotationRef } from '../../../annotations/src/contract.ts';
import { LIMITS as ANNOTATION_LIMITS } from '../../../annotations/src/validate.ts';
import { screenName } from '../../../flows/src/presentation.ts';
import { LIMITS } from '../../../requests/src/validate.ts';
import type { DesignSectionProps } from '../../../ui/contract.ts';
import { itemSub } from '../../../ui/src/navigation.ts';
import { surfaceProps } from '../../../ui/src/theme.ts';
import { flowScreenReason } from '../interactive-authoring.ts';
import { anchorMatches, type InteractiveSnapshot } from '../interactive-workspace.ts';
import { draftHold, type ReviewDrafts } from '../interactive-drafts.ts';
import { describePreviewError } from '../preview-frame.ts';
import { flowScreenLocation } from '../preview-navigation.ts';
import { selectReviewRequest } from '../annotation-request.ts';
import { catalogProject } from '../runtime-ports.ts';
import { EMPTY_EDIT, readVisualEdit, type VisualEdit } from '../visual-edits.ts';
import { useDesignWorkspace } from '../workspace-context.tsx';
import { InteractiveAction } from './InteractiveAction.tsx';
import { DraftRecovery, DraftStatus } from './InteractiveDrafts.tsx';
import { InteractiveEdit, type EditSession } from './InteractiveEdit.tsx';

interface ReviewProps {
  readonly snapshot: InteractiveSnapshot;
  readonly navigate: DesignSectionProps['navigate'];
  readonly onBrowse: () => void;
}

export function CapturedFlow({ snapshot, navigate, onBrowse }: ReviewProps) {
  const workspace = useDesignWorkspace();
  const { flow, selected, session } = snapshot;
  if (!flow || !selected || String(flow.projectId) !== catalogProject(selected).id) return null;
  const openFlow = () => {
    workspace.activeProject.set(catalogProject(selected));
    navigate({ nav: 'resources', section: 'flows', sub: itemSub(flow.id) });
  };
  return <section aria-label="Captured flow" className="hqw-stack hqw-flow">
    <div className="hqw-actions">
      <strong>{flow.screens.length} {flow.screens.length === 1 ? 'screen' : 'screens'}</strong>
      <Button size="sm" variant="ghost" onClick={openFlow}>Open flow</Button>
    </div>
    <details>
      <summary>{flow.title}</summary>
      <ol>{flow.screens.map((screen) => {
        const location = flowScreenLocation(screen);
        return <li key={screen.id}>
          {session && location
            ? <Button size="sm" variant="ghost" title={location} disabled={snapshot.busy || snapshot.held}
              onClick={() => { void workspace.interactive.navigate(location); onBrowse(); }}>{screenName(screen)}</Button>
            : <span>{screenName(screen)}</span>}
          <span className="hqw-muted">{screen.viewport.w} × {screen.viewport.h}</span>
        </li>;
      })}</ol>
    </details>
  </section>;
}

function markLabel(mark: AnnotationRef) {
  const { target } = mark.anchor;
  if (target.kind === 'text') return '“' + target.quote + '”';
  if (target.kind === 'element') return target.path;
  return mark.kind === 'label' ? 'Point' : mark.kind === 'box' ? 'Region' : 'Drawing';
}

/** Show the whole quoted context that Requests stores, including text on each side of a selection. */
function IncludedComment({ mark }: { mark: AnnotationRef }) {
  const { target } = mark.anchor;
  return <div>
    <p className="hqw-note"><strong>{mark.letter}</strong> · {mark.note || (target.kind === 'text' ? 'Selected text' : target.kind === 'element' ? 'Picked element' : markLabel(mark))}</p>
    {target.kind === 'text' ? <p className="hqw-note">{target.prefix}<mark>{target.quote}</mark>{target.suffix}</p>
      : target.kind === 'element' ? <code>{target.path}</code>
      : target.kind === 'region' ? <p className="hqw-muted">
          {mark.kind === 'label' ? 'Point' : 'Region'} at {Math.round(target.rect.x)}, {Math.round(target.rect.y)}
          {mark.kind === 'box' && <> · {Math.round(target.rect.width)} × {Math.round(target.rect.height)}</>}
        </p> : null}
  </div>;
}

export function InteractiveReview({ snapshot, navigate, onBrowse, onMark, drafts }: ReviewProps & {
  readonly onMark: () => void;
  readonly drafts: ReviewDrafts;
}) {
  const workspace = useDesignWorkspace();
  const { interactive } = workspace;
  const { capture, image, version, annotations, selected, flow } = snapshot;
  const [selection, setSelection] = useState<{ version: string; excluded: readonly string[] } | null>(null);
  const [editing, setEditing] = useState<AnnotationRef | null>(null);
  const [visual, setVisual] = useState<EditSession | null>(null);
  const [receipt, setReceipt] = useState<{ id: string; version: string } | null>(null);
  const [revisitOnly, setRevisitOnly] = useState(false);
  if (!selected) return null;

  const editor = annotations?.snapshot.editor;
  const all = editor?.document.annotations ?? [];
  const marks = all.filter(({ anchor }) => anchorMatches(anchor, capture, version));
  const { store, entries } = drafts;
  const draft = entries.find(entry => entry.kind === 'proposal');
  const editDraft = entries.find(entry => entry.kind === 'edit' && entry.version === version);
  const comment = entries.find(entry => entry.kind === 'comment' && entry.version === version);
  const needsReview = !!draft?.version && draft.version !== version;
  const excluded = draft && !needsReview ? draft.excluded : selection && selection.version === version ? selection.excluded : [];
  const omitted = new Set(excluded);
  const included = marks.filter((mark) => !omitted.has(mark.id));
  const statuses = new Map(annotations?.snapshot.resolved.map((result) => [result.annotation.id, result.status] as const));
  const revisits = new Set(editor?.document.revisit);
  const changing = drafts.committing && editing ? marks.find(mark => mark.id === editing.id)
    : editDraft?.kind === 'edit'
    ? marks.find(mark => mark.id === editDraft.id && mark.note === editDraft.original && !readVisualEdit(mark))
    : editing && marks.includes(editing) ? editing : null;
  const visible = revisitOnly && marks.some(mark => revisits.has(mark.id)) ? marks.filter(mark => mark === changing || revisits.has(mark.id)) : marks;
  const proposal = draft?.text ?? '';
  const busy = snapshot.held ? 'Check the previous action before continuing.'
    : snapshot.busy || drafts.committing ? 'Wait for the current action to finish.' : null;
  const unavailable = busy ?? draftHold(drafts);
  const needCapture = busy ?? (!capture || !version ? 'Capture the page first.' : null);
  const readOnly = needCapture ?? unavailable ?? (annotations?.snapshot.readOnly ? 'Saved comments are read-only.' : null);
  const visualReason = readOnly ?? (changing || editDraft ? 'Save or cancel your comment edit first.' : !image ? 'Capture again to load the image.' : null);
  const existingScreen = capture && version ? flowScreenReason(flow, capture, version) : null;
  const saveReason = needCapture ?? unavailable ?? (!selected.entry.revision ? 'This source needs a revision to save a request.'
    : changing || editDraft ? 'Save or cancel your comment edit first.'
    : draft?.pending ? 'Check Requests before continuing.'
    : needsReview ? draft?.submission ? 'Capture the original view to check this request.' : 'Confirm the description for this capture.'
    : !proposal.trim() ? 'Describe the change first.'
    : included.length > LIMITS.list ? 'Choose up to ' + LIMITS.list + ' comments.' : null);

  const save = async () => {
    if (!version || !draft || saveReason) return;
    await store.commit(draft, async submission => {
      const current = interactive.snapshot();
      if (!submission || current.capture !== capture || current.selected !== selected
        || current.annotations?.snapshot.editor.document !== editor?.document) return 'refused';
      const id = await interactive.createProposal(proposal, { version, annotationIds: included.map((mark) => mark.id), submission });
      if (!id) return interactive.snapshot().held ? 'unknown' : 'refused';
      setReceipt({ id, version });
      return 'saved';
    }, { version, marks: included });
  };
  const openRequests = () => {
    const project = catalogProject(selected);
    workspace.activeProject.set(project);
    if (receipt && receipt.version === version) selectReviewRequest(workspace.closure.requests, project.id, receipt.id);
    navigate({ nav: 'requests', section: 'requests' });
  };
  const saveEdit = async () => {
    if (!version || !changing || !editDraft || readOnly) return;
    setEditing(changing);
    const result = await store.commit(editDraft, async () => {
      if (interactive.snapshot().capture !== capture) return 'refused';
      const saved = await interactive.editMark(version, controller => controller.snapshot.editor.document.annotations.includes(changing)
        ? controller.setNote(changing.id, editDraft.text) : { status: 'rejected', reason: 'stale-mark' });
      return saved ? 'saved' : interactive.snapshot().held ? 'unknown' : 'refused';
    });
    if (result === 'saved') setEditing(null);
  };
  const mockup = (initial: VisualEdit, mark?: AnnotationRef) => {
    if (visualReason || !capture || !image || !version) return;
    annotations?.selectTool(null);
    setVisual({ capture, image, version, initial, mark });
  };

  return <>
    {visual && <InteractiveEdit session={visual} snapshot={snapshot} onClose={() => setVisual(null)} onSaved={() => setVisual(null)} />}
    <section className="hqw-section" aria-label="Capture">
      <div className="hqw-actions">
        <h3>{capture ? 'Saved capture' : 'Review'}</h3>
        <span className="hqw-spacer" />
        <Button size="sm" variant="ghost" className="hqw-return" onClick={onBrowse}>Back to preview</Button>
      </div>
      {capture ? <div className="hqw-summary">
        {image && <img className="hqw-thumb" {...surfaceProps('capture')} src={image} alt={'Capture of ' + capture.route + capture.state} />}
        <div>
          <p>{capture.route}{capture.state}</p>
          <p className="hqw-muted">{capture.viewport.w} × {capture.viewport.h} · <code title={capture.captureDigest}>{capture.captureDigest.slice(7, 19)}</code></p>
        </div>
      </div> : <p className="hqw-muted">Capture a page to try a visual edit, add it to a flow or save a change request. Comment lets you mark a point or area.</p>}
      <div className="hqw-actions">
        {capture && <InteractiveAction reason={visualReason} title="Try changes on the saved image" onClick={() => mockup(EMPTY_EDIT)}>
          Visual edit
        </InteractiveAction>}
        {capture && <InteractiveAction reason={readOnly ?? (!image ? 'Capture again to load the image.' : null)} onClick={onMark}>Mark capture</InteractiveAction>}
        <InteractiveAction reason={needCapture ?? existingScreen} onClick={() => void interactive.addScreen(version)}>Add screen to flow</InteractiveAction>
      </div>
      {existingScreen && <p className="hqw-muted">{existingScreen}</p>}
      {comment && !comment.pending && (readOnly || !image ? <div className="hqw-stack">
        <p className="hqw-muted">Unfinished comment on this capture. You can copy the text here.</p>
        <p className="hqw-note hqw-recovery">{comment.text}</p>
      </div> : <p className="hqw-muted">Choose Mark capture to continue your unfinished comment.</p>)}
      <DraftStatus drafts={drafts} />
      <DraftRecovery drafts={drafts} snapshot={snapshot} />
      {editDraft && !changing && !drafts.committing && !editDraft.pending && <div className="hqw-stack">
        <p role="alert">This comment changed or is unavailable. Copy your edit before clearing it.</p>
        <p className="hqw-note hqw-recovery">{editDraft.text}</p>
        <Button size="sm" variant="ghost" disabled={!!unavailable} onClick={() => store.clear(editDraft)}>Clear note edit</Button>
      </div>}
      <CapturedFlow snapshot={snapshot} navigate={navigate} onBrowse={onBrowse} />
    </section>
    {all.length > marks.length && <p role="status" className="hqw-muted">Comments on another capture are kept separately and excluded here.</p>}
    {version && editor && (marks.length > 0 || editor.future.length > 0 || annotations?.snapshot.readOnly) &&
      <section className="hqw-section" aria-label="Annotations">
        <div className="hqw-actions">
          <h3>Comments · {marks.length}</h3>
          <span className="hqw-spacer" />
          <InteractiveAction variant="ghost" reason={readOnly ?? (changing ? 'Finish your edit first.' : !editor.past.length ? 'No edits to undo.' : null)}
            onClick={() => void interactive.editMark(version, (controller) => controller.undo())}>Undo</InteractiveAction>
          <InteractiveAction variant="ghost" reason={readOnly ?? (changing ? 'Finish your edit first.' : !editor.future.length ? 'No edits to redo.' : null)}
            onClick={() => void interactive.editMark(version, (controller) => controller.redo())}>Redo</InteractiveAction>
        </div>
        {annotations?.snapshot.readOnly && <p role="status" className="hqw-muted">These comments are read-only. Their saved format could not be opened.</p>}
        {marks.length > 0 && <p className="hqw-muted">Checked comments go into the request.</p>}
        {marks.some((mark) => revisits.has(mark.id)) && <label className="hqw-check">
          <input type="checkbox" checked={revisitOnly} disabled={!!changing} onChange={(event) => setRevisitOnly(event.target.checked)} />Only comments marked to revisit</label>}
        <ol className="hqw-marks">{visible.map((mark) => {
          const status = statuses.get(mark.id);
          const edit = readVisualEdit(mark);
          return <li className="hqw-stack" key={mark.id}>
            <label className="hqw-check">
              <input type="checkbox" aria-label={'Include ' + mark.letter} checked={!omitted.has(mark.id)} disabled={!!unavailable || draft?.pending}
                onChange={({ target }) => {
                  const ids = target.checked ? excluded.filter(id => id !== mark.id) : [...excluded, mark.id];
                  setSelection({ version, excluded: ids });
                  if (draft && !needsReview) store.set({ ...draft, version, excluded: ids });
                }} />
              <strong>{mark.letter}</strong><span>{edit ? 'Visual edit' : markLabel(mark)}</span>
            </label>
            {status && <p className="hqw-muted">Anchor · {status}</p>}
            {changing === mark ? <>
              <textarea aria-label={'Note for ' + mark.letter} autoFocus={editing === mark} rows={2} maxLength={ANNOTATION_LIMITS.note}
                value={editDraft?.text ?? mark.note} readOnly={!!readOnly || editDraft?.pending}
                onChange={({ target }) => store.set({ kind: 'edit', version, id: mark.id, original: mark.note, text: target.value, pending: false })} />
              <div className="hqw-actions">
                <InteractiveAction reason={readOnly ?? (editDraft?.pending ? 'Check the saved comment first.'
                  : !editDraft ? 'Change the note first.' : null)} onClick={() => void saveEdit()}>Save edit</InteractiveAction>
                <Button size="sm" variant="ghost" disabled={!!unavailable} onClick={() => {
                  if (editDraft) store.clear(editDraft);
                  setEditing(null);
                }}>Cancel</Button>
              </div>
            </> : <>
              {edit ? <>
                <div className="hqw-edit-summary">
                  <span aria-hidden="true" style={{ backgroundColor: edit.fill, color: edit.color }}>{edit.text && 'Aa'}</span>
                  <span>{edit.text ? '“' + edit.text + '”' : 'Fill only'}</span>
                </div>
                {edit.note && <p className="hqw-note">{edit.note}</p>}
                <details><summary>Implementation details</summary><p className="hqw-note">{mark.note}</p></details>
              </> : mark.note && <p className="hqw-note">{mark.note}</p>}
              {!annotations?.snapshot.readOnly && <div className="hqw-actions">
                {edit ? <InteractiveAction variant="ghost" reason={visualReason} onClick={() => mockup(edit, mark)}>Edit mockup</InteractiveAction>
                  : <Button size="sm" variant="ghost" disabled={!!readOnly || !!changing || !!editDraft}
                    onClick={() => setEditing(mark)}>{mark.note ? 'Edit' : 'Add note'}</Button>}
                <Button size="sm" variant="ghost" aria-pressed={revisits.has(mark.id)} disabled={!!readOnly || !!changing}
                  onClick={() => void interactive.editMark(version, (controller) => controller.toggleRevisit(mark.id))}>Revisit</Button>
                <Button size="sm" variant="danger-ghost" disabled={!!readOnly || !!changing}
                  onClick={() => void interactive.editMark(version, (controller) => controller.remove(mark.id))}>Remove</Button>
              </div>}
            </>}
          </li>;
        })}</ol>
        {marks.some((mark) => mark.kind === 'pick' || mark.kind === 'cite') && <div className="hqw-actions">
          <InteractiveAction variant="ghost" reason={needCapture} onClick={() => void interactive.resolve(version)}>Check anchors</InteractiveAction>
        </div>}
      </section>}
    <section className="hqw-section" aria-label="Change request">
      <h3>Change request</h3>
      {needsReview ? <div className="hqw-stack">
        <p role="status">{draft?.submission ? 'This proposal is linked to a different capture. Capture the same view to continue.'
          : capture ? 'The capture changed. Check the description before using it here.'
          : 'This proposal belongs to a saved capture. Capture the same view to continue, or review it for another capture.'}</p>
        <textarea aria-label="Previous proposal" rows={3} value={proposal} readOnly />
      </div> : <textarea aria-label="Change proposal" placeholder="Describe the change you want" rows={3} maxLength={LIMITS.intent}
        value={proposal} readOnly={!!unavailable || draft?.pending} onChange={({ target }) => {
          if (target.value || draft?.submission) store.set({ kind: 'proposal', version, text: target.value, excluded, pending: false });
          else if (draft) store.clear(draft);
          setReceipt(null);
        }} />}
      {draft?.submission && !draft.pending && <p className="hqw-muted">
        Saving checks the original capture, text and comments for request <code>{draft.submission.creationId.slice(-8)}</code>.
        To start a different request, check Requests, copy your text, then clear this proposal.
      </p>}
      {draft && !draft.pending && <div className="hqw-actions">
        {needsReview && capture && !draft.submission && <Button size="sm" disabled={!!unavailable}
          onClick={() => store.set({ ...draft, version, excluded })}>Use for this capture</Button>}
        <Button size="sm" variant="ghost" disabled={!!unavailable} onClick={() => store.clear(draft)}>Clear</Button>
      </div>}
      {capture && version && <details className="hqw-includes">
        <summary>Includes capture reference + {included.length} {included.length === 1 ? 'comment' : 'comments'}</summary>
        <p>{selected.entry.displayName} · {selected.entry.revision ?? 'Revision unavailable'}</p>
        <p>{capture.route}{capture.state} · {capture.viewport.w} × {capture.viewport.h}</p>
        <code>{version}</code>
        <code>{capture.captureDigest}</code>
        {included.map((mark) => <IncludedComment key={mark.id} mark={mark} />)}
      </details>}
      <p className="hqw-muted">Save to Requests without attaching the image. Nothing is sent.</p>
      <div className="hqw-actions">
        <InteractiveAction variant="primary" reason={saveReason} onClick={() => void save()}>Save unsent request</InteractiveAction>
        <Button size="sm" variant="ghost" disabled={drafts.committing} onClick={openRequests}>Open Requests</Button>
      </div>
      {receipt && receipt.version === version && <p role="status">Saved an unsent request · <code title={receipt.id}>{receipt.id.slice(-8)}</code></p>}
      {snapshot.error && <p className="hqw-error">{describePreviewError(snapshot.error)}</p>}
    </section>
    <section className="hqw-section" aria-label="Source">
      <h3>{selected.entry.displayName}</h3>
      <p className="hqw-muted">{selected.hostLabel} · {selected.freshness}</p>
      <code>{selected.entry.sourceProjectId}</code>
    </section>
  </>;
}
