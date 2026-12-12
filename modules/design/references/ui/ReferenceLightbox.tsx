import { useId, useRef, useState } from 'react';
import { Button, FieldError, fieldErrorProps } from '@hq/ui';
import type { BlobDigest, ReferenceId } from '../src/contract.ts';
import { MAX_NOTES } from '../src/library.ts';
import { NewCollection } from './ReferenceCollections.tsx';
import { EvidenceChips, LinkPreview, PatternTags, StarButton, UseActions } from './ReferenceGrid.tsx';
import type { ReferenceLibraryActions } from './ReferenceLibraryView.tsx';
import { ScreenViewer } from './ScreenViewer.tsx';
import { lightboxPosition, parsePatterns, type LibraryViewModel, type ReferenceDetail, type ReferenceTasteSubject } from './view-model.ts';

interface ReferenceLightboxProps {
  readonly view: LibraryViewModel;
  readonly alreadySaved?: boolean;
  readonly previewUrl: (digest: BlobDigest) => string | null;
  readonly previewPending?: (digest: BlobDigest) => boolean;
  readonly actions: ReferenceLibraryActions;
  readonly actionError?: string | null;
  readonly onSendToTaste?: (subject: ReferenceTasteSubject) => void;
}

interface Draft {
  readonly base: ReferenceDetail;
  readonly title: string;
  readonly notes: string;
  readonly patterns: string;
}

/** Drafts survive arrows, focus mode and closing the viewer, but never leave the mounted library. */
export function ReferenceLightbox({ view, alreadySaved, previewUrl, previewPending, actions, actionError, onSendToTaste }: ReferenceLightboxProps) {
  const [drafts, setDrafts] = useState(new Map<ReferenceId, Draft>());
  const { detail } = view;
  if (!detail) return null;
  const { id, card } = detail;
  const { thumbnail } = card;
  const src = thumbnail ? previewUrl(thumbnail.digest) : null;
  const location = lightboxPosition(view.cards, id);
  const close = () => actions.onSelectReference(null);
  const updateDraft = (draft: Draft | null) => setDrafts((current) => {
    const next = new Map(current);
    if (draft) next.set(id, draft);
    else next.delete(id);
    return next;
  });
  return <ScreenViewer itemKey={id} noun="reference" title={detail.title} src={src} presentation={thumbnail?.presentation}
    pending={thumbnail ? previewPending?.(thumbnail.digest) : false}
    placeholder={card.origin === 'Link only' ? <LinkPreview host={card.sourceName} address={detail.url} /> : thumbnail ? 'Preview unavailable' : 'No image'}
    position={location?.position ?? null} total={view.cards.length} close={close}
    previous={location?.previous ? () => actions.onSelectReference(location.previous) : null}
    next={location?.next ? () => actions.onSelectReference(location.next) : null}
    headingAction={actions.onStar && <StarButton card={card} view={view} onStar={actions.onStar} />}>
    <p className="hq-refs-origin"><strong>{card.origin}</strong> · {actions.onExplore
      ? <button type="button" className="hq-refs-link" aria-label={'Browse source ' + card.sourceName}
        onClick={() => actions.onExplore?.({ source: card.sourceKey })}>{card.sourceName}</button> : card.sourceName}</p>
    {alreadySaved && <p role="status" className="hq-refs-muted">Already saved. Kept the original details and save date.</p>}
    <EvidenceChips card={card} />
    {card.caveat && <p className="hq-refs-caveat">{card.caveat}</p>}
    {(view.banner || actionError) && <p className="hq-refs-error" role="alert">{view.banner ?? actionError}
      {view.banner && <Button size="sm" variant="ghost" onClick={actions.onReload}>Reload library</Button>}
    </p>}
    <div className="hq-refs-lightbox-actions">
      <UseActions card={card} view={view} src={src} onUseInProject={actions.onUseInProject}
        onShowProjects={actions.onShowProjects} onSendToTaste={onSendToTaste} />
    </div>
    {detail.url && <SourceActions key={id} url={detail.url} close={close} copy={actions.onCopyAddress}
      importImages={view.canEdit && card.origin === 'Link only' ? actions.onImportFromLink : undefined} />}
    {actions.onMembership && (view.canEdit || view.collections.length > 0) && <section className="hq-refs-filing">
      <div className="hq-refs-notes-head">
        <h4>Collections</h4>
        {view.canEdit && <NewCollection key={id} member={id} create={actions.onCreateCollection} />}
      </div>
      {view.collections.length > 0 && <ul aria-label="Collection membership">
        {view.collections.map((item) => <li key={item.id}>
          <label><input type="checkbox" checked={item.containsDetail} disabled={!view.canEdit}
            onChange={(event) => actions.onMembership?.(item.id, id, event.currentTarget.checked)} />{item.name}</label>
        </li>)}
      </ul>}
    </section>}
    <DetailsEditor key={'edit-' + id} detail={detail} draft={drafts.get(id)} change={updateDraft}
      save={view.canEdit ? actions.onUpdateDetails : undefined} explore={actions.onExplore} />
    <details className="hq-refs-provenance">
      <summary tabIndex={0}><h4>Provenance</h4></summary>
      <dl>{detail.provenance.map((row) => [<dt key={row.term + '-t'}>{row.term}</dt>, <dd key={row.term + '-d'}>{row.value}</dd>])}</dl>
      <h4>Used in</h4>
      {detail.usedIn.length === 0 ? <p className="hq-refs-muted">Not linked to a project.</p>
        : <ul className="hq-refs-uses">{detail.usedIn.map((item) => <li key={item}>
          {item === view.currentProject?.id ? view.currentProject.name : item}
        </li>)}</ul>}
    </details>
  </ScreenViewer>;
}

function SourceActions({ url, close, importImages, copy }: {
  copy: ReferenceLibraryActions['onCopyAddress'];
  url: string; close: () => void; importImages?: ReferenceLibraryActions['onImportFromLink'];
}) {
  const [copied, setCopied] = useState<'manual' | 'copied' | null>(null);
  const chooser = useRef<HTMLInputElement>(null);
  return <div className="hq-refs-source-actions">
    <div className="hq-refs-lightbox-actions">
      <Button size="sm" variant="secondary" onClick={async () => {
        if (!copy) { setCopied('manual'); return; }
        try { await copy(url); setCopied('copied'); }
        catch { setCopied('manual'); }
      }}>{copy ? 'Copy address' : 'Show address'}</Button>
      {importImages && <>
        <input ref={chooser} aria-label="Choose a screenshot for this source" type="file" hidden multiple
          accept="image/png,image/jpeg,image/webp" onChange={(event) => {
            const files = Array.from(event.currentTarget.files ?? []);
            event.currentTarget.value = '';
            if (!files.length) return;
            importImages(files, url);
            close();
          }} />
        <Button size="sm" variant="secondary" onClick={() => chooser.current?.click()}>Import screenshot</Button>
      </>}
    </div>
    {copied === 'copied' && <p className="hq-refs-muted" role="status">Address copied</p>}
    {copied === 'manual' && <label className="hq-refs-manual">Copy this address manually
      <input readOnly autoFocus value={url} onFocus={(event) => event.currentTarget.select()} />
    </label>}
    {importImages && <p className="hq-refs-muted">Import a permitted image separately with this address.</p>}
  </div>;
}

function DetailsEditor({ detail, draft, change, save, explore }: {
  detail: ReferenceDetail; draft?: Draft; change: (draft: Draft | null) => void; save?: ReferenceLibraryActions['onUpdateDetails'];
  explore?: ReferenceLibraryActions['onExplore'];
}) {
  const id = useId();
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);
  const editButton = useRef<HTMLButtonElement>(null);
  const patterns = useRef<HTMLInputElement>(null);
  const end = () => {
    change(null);
    setError(undefined);
    queueMicrotask(() => editButton.current?.focus());
  };
  if (!draft) return <section className="hq-refs-notes">
    <div className="hq-refs-notes-head">
      <h4>Notes &amp; patterns</h4>
      {save && <Button ref={editButton} size="sm" variant="ghost" onClick={() => change({
        base: detail, title: detail.title, notes: detail.notes, patterns: detail.card.tags.filter((tag) => tag !== 'sample').join(', '),
      })}>Edit details</Button>}
    </div>
    {detail.notes && <p>{detail.notes}</p>}
    <PatternTags card={detail.card} explore={explore && ((pattern) => explore({ pattern }))} />
    {!detail.notes && detail.card.tags.every((tag) => tag === 'sample') && <p className="hq-refs-muted">No notes or patterns yet.</p>}
  </section>;
  return <form className="hq-refs-edit" aria-label="Edit reference" onSubmit={async (event) => {
    event.preventDefault();
    if (!save || busy) return;
    const parsed = parsePatterns(draft.patterns, draft.base.card.origin === 'Sample');
    if (!parsed.tags) { setError(parsed.error); patterns.current?.focus(); return; }
    setBusy(true);
    const saved = await save(draft.base, { title: draft.title.trim(), notes: draft.notes, tags: parsed.tags });
    setBusy(false);
    if (saved) end();
  }}>
    <label>Title<input name="title" autoFocus required maxLength={300} value={draft.title} readOnly={busy}
      onChange={(event) => change({ ...draft, title: event.currentTarget.value })} /></label>
    <label>Notes<textarea name="notes" rows={4} maxLength={MAX_NOTES} value={draft.notes} readOnly={busy}
      onChange={(event) => change({ ...draft, notes: event.currentTarget.value })} /></label>
    <label>Patterns<input name="patterns" ref={patterns} placeholder="Onboarding, checkout" value={draft.patterns} readOnly={busy}
      {...fieldErrorProps(id, error)} onChange={(event) => { setError(undefined); change({ ...draft, patterns: event.currentTarget.value }); }} /></label>
    <FieldError id={id}>{error}</FieldError>
    <p className="hq-refs-muted">Separate patterns with commas. Unsaved edits stay here until you leave References.</p>
    <div className="hq-refs-edit-actions">
      <Button size="sm" variant="ghost" disabled={busy} onClick={end}>Cancel</Button>
      <Button size="sm" variant="primary" type="submit" busy={busy} disabled={!save || !draft.title.trim()}>Save details</Button>
    </div>
  </form>;
}
