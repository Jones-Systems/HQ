import { useId, useRef, useState } from 'react';
import { Button, IconButton } from '@hq/ui';
import type { CollectionId, ReferenceId } from '../src/contract.ts';
import type { ReferenceLibraryActions } from './ReferenceLibraryView.tsx';
import type { LibraryViewModel } from './view-model.ts';

/** The same editor creates an empty collection here, or files the open reference in it in one save. */
export function NewCollection({ create, member }: { create: ReferenceLibraryActions['onCreateCollection']; member?: ReferenceId }) {
  const [adding, setAdding] = useState(false);
  const [busy, setBusy] = useState(false);
  const [draft, setDraft] = useState('');
  const inputId = useId();
  const addButton = useRef<HTMLButtonElement>(null);
  const finish = (restoreFocus: boolean) => {
    setAdding(false);
    setDraft('');
    if (restoreFocus) queueMicrotask(() => addButton.current?.focus());
  };
  if (!adding) return <Button ref={addButton} variant="ghost" size="sm" className="hq-refs-chip hq-refs-chip--add" onClick={() => setAdding(true)}>
    <span aria-hidden="true">+</span> New collection
  </Button>;
  return <form className="hq-refs-new" onBlur={(event) => {
    if (!draft.trim() && !event.currentTarget.contains(event.relatedTarget as Node | null)) finish(false);
  }} onSubmit={async (event) => {
    event.preventDefault();
    const name = draft.trim();
    if (!name || busy) return;
    setBusy(true);
    const saved = await create(name, member);
    setBusy(false);
    if (saved !== false) finish(true);
  }}>
    <label className="hq-sr-only" htmlFor={inputId}>New collection name</label>
    <input id={inputId} autoFocus value={draft} readOnly={busy} maxLength={200} placeholder="Collection name"
      onChange={(event) => setDraft(event.currentTarget.value)}
      onKeyDown={(event) => { if (event.key === 'Escape') { event.stopPropagation(); if (!busy) finish(true); } }} />
    <Button size="sm" variant="primary" type="submit" busy={busy} disabled={!draft.trim()}>{member ? 'Create and add' : 'Add'}</Button>
    <IconButton size="sm" label="Cancel new collection" icon="×" disabled={busy} onClick={() => finish(true)} />
  </form>;
}

export function ReferenceCollections({ view, actions }: { view: LibraryViewModel; actions: ReferenceLibraryActions }) {
  const [removing, setRemoving] = useState<CollectionId | null>(null);
  const { onFilters, onSelectCollection } = actions;
  const selected = view.collections.find((item) => item.selected);
  return <nav className="hq-refs-collections" aria-label="Reference collections">
    <ul className="hq-refs-chips">
      <li><Button variant="ghost" size="sm" className="hq-refs-chip"
        aria-pressed={view.allSelected && !view.filters.starred && !view.filters.inProject}
        onClick={() => { setRemoving(null); onSelectCollection(null); onFilters?.({ starred: false, inProject: false }); }}>All references</Button></li>
      {onFilters && <>
        <li><Button variant="ghost" size="sm" className="hq-refs-chip" aria-pressed={view.filters.starred}
          onClick={() => onFilters({ starred: !view.filters.starred })}>
          <span className="hq-refs-star" aria-hidden="true">{view.filters.starred ? '★' : '☆'}</span> Starred
          <span className="hq-refs-chip-count">{view.starCount}</span>
        </Button></li>
        {(view.currentProject || view.filters.inProject) && <li><Button variant="ghost" size="sm" className="hq-refs-chip"
          aria-pressed={view.filters.inProject} onClick={() => onFilters({ inProject: !view.filters.inProject })}>
          <span className="hq-refs-collection-name">In {view.currentProject?.name ?? 'current project'}</span>
        </Button></li>}
      </>}
      {view.collections.map((collection) => <li key={collection.id} className="hq-refs-collection">
        <Button variant="ghost" size="sm" className="hq-refs-chip" aria-pressed={collection.selected}
          title={collection.name} onClick={() => { setRemoving(null); onSelectCollection(collection.id); }}>
          <span className="hq-refs-collection-name">{collection.name}</span> <span className="hq-refs-chip-count">{collection.count}</span>
        </Button>
        {view.canEdit && collection.selected && <IconButton size="sm" icon="×" label={'Delete collection ' + collection.name + ' (references are kept)'}
          title="Delete collection — references and files are kept" onClick={() => setRemoving(collection.id)} />}
      </li>)}
      {view.canEdit && <li><NewCollection create={actions.onCreateCollection} /></li>}
    </ul>
    {view.canEdit && selected && selected.id === removing && <div className="hq-refs-confirm" role="group" aria-label="Delete collection">
      <span>Delete “{selected.name}”? References and files stay in the library.</span>
      <Button size="sm" variant="ghost" onClick={() => setRemoving(null)}>Cancel</Button>
      <Button size="sm" variant="danger" onClick={() => { setRemoving(null); actions.onDeleteCollection(selected.id); }}>Delete collection</Button>
    </div>}
  </nav>;
}
