import { Button, Dialog, Portal, useAsyncAction } from '@hq/ui';
import { useRef, useState, type RefObject } from 'react';
import type { RequestDraft } from '../src/contract.ts';
import { canonicalize } from '../src/jcs.ts';
import type { DraftRecovery, RequestSession } from '../src/session.ts';

function Version({ draft, label, field }: { draft: RequestDraft; label: string; field?: RefObject<HTMLTextAreaElement | null> }) {
  return <section aria-label={label}>
    <h3>{label}</h3>
    <p className="hqr-muted">{draft.origin} · {draft.draftId} · edit {draft.revision}</p>
    <strong>{draft.title || 'Untitled request'}</strong>
    <p>{draft.intent || 'No description'}</p>
    <p>Destination · {draft.destination.kind === 'unassigned' ? 'Unassigned' : draft.destination.label}</p>
    {draft.clarifications.map(item => <p key={item.clarificationId}>{item.question} — {item.dismissed ? 'Dismissed' : item.answer ?? 'Open'}</p>)}
    {draft.annotations.map(item => <p key={item.id}>Mark {item.letter} · {item.note}</p>)}
    {draft.attachments.map(item => <p key={item.attachmentId}>{item.selected ? 'Selected' : 'Unselected'} · {item.label}</p>)}
    {draft.evidence.map(item => <p key={item.evidenceId}>Evidence · {item.label}</p>)}
    <label className="hqr-field">{field ? 'Full local draft' : 'Full saved draft'}
      <textarea ref={field} readOnly rows={4} value={canonicalize(draft)} spellCheck={false} />
    </label>
  </section>;
}

export function DraftConflict({ session, choice, copyDraft }: {
  session: RequestSession;
  choice: DraftRecovery;
  copyDraft: ((text: string) => Promise<void>) | undefined;
}) {
  const [reviewing, setReviewing] = useState<DraftRecovery | null>(null);
  const field = useRef<HTMLTextAreaElement>(null);
  const selectDraft = () => {
    field.current?.focus();
    field.current?.select();
  };
  const copy = useAsyncAction(async () => {
    selectDraft();
    if (!copyDraft) throw Error('Copy unavailable');
    await copyDraft(canonicalize(choice.local));
  }, { error: false });
  const choose = useAsyncAction((reviewed: RequestDraft) => session.useSavedDraft(reviewed), { error: false });
  const close = () => { if (!choose.pending) setReviewing(null); };
  const open = () => {
    if (!copy.pending) copy.reset();
    choose.reset();
    setReviewing(choice);
  };
  return <div>
    <Button size="sm" aria-haspopup="dialog" onClick={open}>Review saved version</Button>
    {reviewing === choice && <Portal><Dialog open className="hqr-recovery" title="Use the saved version?" onClose={close}
      description="Copy any edits you want to keep. Using the saved version discards your local edits. Nothing will be sent."
      actions={<>
        <Button disabled={choose.pending} onClick={close}>Keep my edits</Button>
        <Button variant="danger" disabled={copy.pending} busy={choose.pending} busyLabel="Checking" onClick={() => void choose.run(choice.saved)}>
          Discard my edits and use saved version
        </Button>
      </>}>
      <p>Request {choice.local.requestId}</p>
      {choice.local.sources.map(source => <p key={source.versionId}>
        {source.projectId} · {source.viewId} · {source.versionId} · {source.sourceRevision}
      </p>)}
      {choice.unconfirmed && <p>The original save is still unconfirmed. Choosing the current version won’t retry it.</p>}
      {choice.readOnly && <p>{choice.readOnly} This request will remain read-only.</p>}
      <div className="hqr-recovery-versions">
        <Version label="Your local edits" draft={choice.local} field={field} />
        <Version label={choice.documentRevision === undefined ? 'Saved version' : `Saved version · revision ${choice.documentRevision}`} draft={choice.saved} />
      </div>
      <div className="hqr-inline">
        {copyDraft
          ? <Button size="sm" disabled={choose.pending} busy={copy.pending} busyLabel="Copying" onClick={() => void copy.run()}>Copy local draft</Button>
          : <Button size="sm" disabled={choose.pending} onClick={selectDraft}>Select local draft</Button>}
        <p role="status">{copy.status === 'success' ? 'Local draft copied. Paste it somewhere private before discarding.'
          : copy.status === 'error' ? 'Copy unconfirmed. Select the full local draft and copy it manually.'
            : 'Includes private text and attachment references. Images stay on this device.'}</p>
      </div>
      {choose.status === 'error' && <p role="alert">Couldn’t verify the saved version. Your edits are still here.</p>}
    </Dialog></Portal>}
  </div>;
}
