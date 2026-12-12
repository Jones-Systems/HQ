import { Button } from '@hq/ui';
import { draftHold, type ReviewDrafts } from '../interactive-drafts.ts';
import type { InteractiveSnapshot } from '../interactive-workspace.ts';

export function DraftStatus({ drafts }: { drafts: ReviewDrafts }) {
  const { status, entries, nextNote, store } = drafts;
  const hasText = !!entries.length || !!nextNote;
  if (status === 'ready') return null;
  if (status === 'loading' || status === 'saving' || status === 'saved' || status === 'memory') {
    if (!hasText && status === 'saved') return null;
    return <p role="status" className="hqw-muted">{status === 'loading' ? 'Checking local drafts…'
      : status === 'memory' ? 'Review text stays in this session only. Durable drafts need a saved workspace and a source revision.'
      : status === 'saving' ? 'Saving review text on this device…' : 'Review text saved on this device. Nothing sent.'}</p>;
  }
  return <div className="hqw-stack">
    <p role="alert">{status === 'unsupported' ? 'HQ can’t read this draft format. The saved document is untouched.'
      : status === 'unavailable' ? 'Couldn’t load local drafts. Check that workspace storage is available.'
      : status === 'refused' ? 'Storage refused the draft update. Check workspace access before retrying.'
      : status === 'invalid' ? 'Review text isn’t saved. Shorten it or clear drafts you no longer need.'
      : status === 'conflict' ? 'The draft changed elsewhere. Copy your edits before reloading.'
      : 'Couldn’t confirm the local draft save. Copy any edits, then reload to check what was saved.'}</p>
    {status === 'refused' && <Button size="sm" onClick={() => void store.retry()}>Retry draft update</Button>}
    {status !== 'invalid' && <Button variant="ghost" size="sm" onClick={() => void store.reload()}>
      {hasText ? 'Discard local edits and reload' : 'Reload drafts'}
    </Button>}
  </div>;
}

export function DraftRecovery({ drafts, snapshot }: { drafts: ReviewDrafts; snapshot: InteractiveSnapshot }) {
  const { entries, nextNote, store } = drafts;
  const { version, annotations } = snapshot;
  const earlier = entries.filter(entry => entry.kind !== 'proposal' && entry.version !== version);
  const pending = entries.filter(entry => entry.pending && (entry.kind === 'proposal' || entry.version === version));
  const held = !!draftHold(drafts) || snapshot.busy || snapshot.held;
  const tool = annotations?.snapshot.editor.tool;
  const marking = tool === 'pick' || tool === 'cite';
  return <>
    {earlier.length > 0 && <details className="hqw-includes">
      <summary>Review comments from earlier captures ({earlier.length})</summary>
      <p>Capture the same view again to continue editing, or copy the text here.</p>
      {earlier.map(entry => <div key={entry.kind + entry.version}>
        <code>{entry.version}</code>
        <p className="hqw-note hqw-recovery">{entry.text || 'Empty note edit'}</p>
        <Button size="sm" variant="ghost" disabled={held} onClick={() => store.clear(entry)}>Clear earlier draft</Button>
      </div>)}
    </details>}
    {nextNote && !annotations?.snapshot.pendingNote && <div className="hqw-stack">
      <p>Unfinished note for Pick or Cite</p>
      <p className="hqw-note hqw-recovery">{nextNote}</p>
      {!marking && <p className="hqw-muted">Choose Pick or Cite before using this note.</p>}
      <div className="hqw-actions">
        <Button size="sm" disabled={held || !marking} onClick={() => annotations?.setPendingNote(nextNote)}>Use for next mark</Button>
        <Button size="sm" variant="ghost" disabled={held} onClick={() => store.nextNote('')}>Clear note</Button>
      </div>
    </div>}
    {!drafts.committing && pending.map(entry => <div className="hqw-stack" key={entry.kind}>
      <p role="alert">{entry.kind === 'proposal' ? entry.submission
        ? 'This request may already exist. Open Requests and check the capture and text before resuming.'
        : 'This older proposal has no request ID. Check Requests and copy the text before clearing it.'
        : 'This comment may already be saved. Check the comments on this capture first.'}</p>
      <p className="hqw-note hqw-recovery">{entry.text}</p>
      <div className="hqw-actions">
        {(entry.kind !== 'proposal' || entry.submission) &&
          <Button size="sm" disabled={held} onClick={() => store.set({ ...entry, pending: false })}>I checked, resume editing</Button>}
        <Button size="sm" variant="ghost" disabled={held} onClick={() => store.clear(entry)}>Clear draft</Button>
      </div>
    </div>)}
  </>;
}
