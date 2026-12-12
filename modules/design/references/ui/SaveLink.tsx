import { useId, useRef, useState } from 'react';
import { Button, Dialog, FieldError, fieldErrorProps } from '@hq/ui';
import type { CollectionId, ImportOutcome, ReferenceId, SavedLinkInput } from '../src/contract.ts';
import { MAX_NOTES } from '../src/library.ts';
import { normalizeLinkUrl } from '../src/provenance.ts';
import { parsePatterns, writeIssue, type LibraryViewModel } from './view-model.ts';

interface Props {
  readonly view: LibraryViewModel;
  readonly initialUrl: string;
  readonly save: (input: SavedLinkInput) => Promise<ImportOutcome>;
  readonly close: () => void;
  readonly reload: () => void;
  readonly onSaved: (id: ReferenceId, duplicate: boolean) => void;
}

/** A bookmark only. No remote preview, page request, favicon lookup or external navigation. */
export function SaveLink({ view, initialUrl, save, close, reload, onSaved }: Props) {
  const id = useId();
  const address = useRef<HTMLInputElement>(null);
  const title = useRef<HTMLInputElement>(null);
  const notes = useRef<HTMLTextAreaElement>(null);
  const patterns = useRef<HTMLInputElement>(null);
  const [collection, setCollection] = useState<CollectionId | null>(() => view.collections.find((item) => item.selected)?.id ?? null);
  const [error, setError] = useState<{ field?: 'url' | 'patterns'; message: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [existing, setExisting] = useState<ReferenceId | null>(null);
  const cancel = () => { if (!busy) close(); };
  const submit = async () => {
    if (busy || !view.canEdit) return;
    const url = normalizeLinkUrl(address.current?.value.trim() ?? '');
    if (!url) {
      setError({ field: 'url', message: writeIssue('invalid-link') });
      address.current?.focus();
      return;
    }
    const parsed = parsePatterns(patterns.current?.value ?? '');
    if (!parsed.tags) {
      setError({ field: 'patterns', message: parsed.error });
      patterns.current?.focus();
      return;
    }
    setError(null);
    setBusy(true);
    try {
      const input = { url, title: title.current?.value, notes: notes.current?.value, tags: parsed.tags, collectionId: collection };
      const result = await save(input);
      if (result.status === 'rejected') setError({ message: writeIssue(result.issues[0]?.code) });
      else if (result.status === 'tombstoned') setError({ message: 'This link was previously removed. It hasn’t been added again.' });
      else if (result.status !== 'created' && result.differences.some((field) =>
        (field === 'notes' && input.notes) || (field === 'title' && input.title?.trim()) || (field === 'tags' && input.tags.length))) {
        // Keep new annotations available to copy. An address-only repeat can open the original immediately.
        setExisting(result.id);
      } else onSaved(result.id, result.status !== 'created');
    } catch {
      setError({ message: writeIssue('unavailable') });
    } finally {
      setBusy(false);
    }
  };
  const urlError = error?.field === 'url' ? error.message : undefined;
  const patternError = error?.field === 'patterns' ? error.message : undefined;
  return <Dialog open title="Save link" className="hq-refs-save-dialog" onClose={cancel} initialFocusRef={address}
    description="Save a public address without visiting the page or downloading images." dismissOnScrim={false}>
    <form className="hq-refs-edit" aria-label="Save link" noValidate onSubmit={(event) => {
      event.preventDefault();
      void submit();
    }} onChange={() => { setError(null); setExisting(null); }}>
      <label>Source URL
        <input ref={address} name="url" type="url" defaultValue={initialUrl} placeholder="https://example.com/checkout" required maxLength={2048}
          autoComplete="off" spellCheck={false} readOnly={busy} {...fieldErrorProps(id + '-url', urlError)} />
      </label>
      <FieldError id={id + '-url'}>{urlError}</FieldError>
      <label>Title (optional)
        <input ref={title} name="title" placeholder="Defaults to the site and path" maxLength={300} readOnly={busy} />
      </label>
      <div className="hq-refs-save-options">
        <label>Patterns (optional)
          <input name="patterns" ref={patterns} placeholder="Login, checkout" readOnly={busy}
            {...fieldErrorProps(id + '-patterns', patternError)} />
        </label>
        {view.collections.length > 0 && <label>Collection
          <select disabled={busy} value={collection ?? ''} onChange={(event) => setCollection((event.currentTarget.value || null) as CollectionId | null)}>
            <option value="">No collection</option>
            {view.collections.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
          </select>
        </label>}
      </div>
      <FieldError id={id + '-patterns'}>{patternError}</FieldError>
      <label>Notes (optional)
        <textarea ref={notes} name="notes" placeholder="What caught your eye?" maxLength={MAX_NOTES} rows={2} readOnly={busy} />
      </label>
      {existing && <p role="status">Already saved. Your original details are intact. Copy any new text before viewing the link.</p>}
      {(view.banner || (error && !error.field)) && <p className="hq-refs-error" role="alert">{view.banner ?? error?.message}</p>}
      <div className="hq-refs-edit-actions">
        {view.banner && <Button onClick={() => { setError(null); reload(); }}>Reload library</Button>}
        <Button variant="ghost" onClick={cancel} disabled={busy}>Cancel</Button>
        {existing ? <Button variant="primary" onClick={() => onSaved(existing, true)}>View saved link</Button>
          : <Button variant="primary" type="submit" disabled={!view.canEdit} busy={busy} busyLabel="Saving link">Save link</Button>}
      </div>
    </form>
  </Dialog>;
}
