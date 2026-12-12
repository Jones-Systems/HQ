import { useEffect, useId, useRef, useState, type DragEvent, type ReactNode } from 'react';
import { Button, InlineNotice, Tooltip, useToast } from '@hq/ui';
import type { BlobDigest, CollectionId, ImportOutcome, ReferenceId, SavedLinkInput } from '../src/contract.ts';
import { ReferenceCollections } from './ReferenceCollections.tsx';
import { ReferenceGrid, type RevealedReference } from './ReferenceGrid.tsx';
import { ReferenceLightbox } from './ReferenceLightbox.tsx';
import { SaveLink } from './SaveLink.tsx';
import type { LibraryFilters, LibraryViewModel, ReferenceDetail, ReferenceTasteSubject } from './view-model.ts';
import './references.css';

export interface ReferenceLibraryActions {
  readonly onQueryChange: (query: string) => void;
  readonly onSelectCollection: (id: CollectionId | null) => void;
  readonly onSelectReference: (id: ReferenceId | null) => void;
  readonly onCreateCollection: (name: string, member?: ReferenceId) => void | Promise<boolean>;
  readonly onFilters?: (patch: Partial<LibraryFilters>) => void;
  readonly onClearFilters?: () => void;
  readonly onExplore?: (filter: { source: string } | { pattern: string }) => void;
  readonly onBack?: () => void;
  readonly onStar?: (id: ReferenceId, starred: boolean) => void;
  readonly onMembership?: (collection: CollectionId, id: ReferenceId, add: boolean) => void;
  readonly onUpdateDetails?: (base: ReferenceDetail, patch: { title: string; notes: string; tags: readonly string[] }) => Promise<boolean>;
  readonly onSaveLink?: (input: SavedLinkInput) => Promise<ImportOutcome>;
  readonly onCopyAddress?: ((url: string) => Promise<void>) | undefined;
  readonly onImportFromLink?: (files: readonly File[], url: string) => void;
  readonly onShowProjects?: () => void;
  readonly onDeleteCollection: (id: CollectionId) => void;
  readonly onUseInProject: (id: ReferenceId) => void;
  readonly onReload: () => void;
}

export interface ReferenceLibraryViewProps extends ReferenceLibraryActions {
  readonly view: LibraryViewModel;
  /** Injected verified preview lookup. Returning null shows a placeholder. */
  readonly previewUrl: (digest: BlobDigest) => string | null;
  /** True while a preview is still being read, so its card shows a skeleton rather than "unavailable". */
  readonly previewPending?: (digest: BlobDigest) => boolean;
  readonly importControls?: ReactNode;
  readonly flowControls?: ReactNode;
  readonly actionError?: string | null;
  readonly onVisible?: (ids: readonly ReferenceId[]) => void;
  /** "Rate taste" on a card and in the lightbox. Omit and the action is not offered. */
  readonly onSendToTaste?: (subject: ReferenceTasteSubject) => void;
  /** Where bulk import (bundles, recordings, HTML) lives. Omit and the pointer to it is not shown. */
  readonly onOpenImports?: () => void;
  /** Files dropped on the library. The owner of the import queue decides what to do with them. */
  readonly onDropFiles?: (files: readonly File[]) => void;
  /** A reference the owner just saved: the grid scrolls to it and washes it once. */
  readonly revealed?: RevealedReference | null;
}

const hasFiles = (event: DragEvent) => Array.from(event.dataTransfer?.types ?? []).includes('Files');

/** Presentational reference library. Every action is explicit and local; none dispatches work. */
export function ReferenceLibraryView(props: ReferenceLibraryViewProps) {
  const { view } = props;
  const toast = useToast();
  const searchId = useId();
  const cardButtons = useRef(new Map<ReferenceId, HTMLButtonElement>());
  const search = useRef<HTMLInputElement>(null);
  const addLink = useRef<HTMLButtonElement>(null);
  const filterButton = useRef<HTMLButtonElement>(null);
  const filterPanel = useRef<HTMLDivElement>(null);
  const filterId = useId();
  const activeFilters = Number(!!view.filters.source) + Number(!!view.filters.pattern);
  const [filtersOpen, setFiltersOpen] = useState(activeFilters > 0);
  const [savingLink, setSavingLink] = useState(false);
  const [acknowledged, setAcknowledged] = useState<number | null>(null);
  const imported = props.revealed;
  const visibleImport = imported && view.cards.some((card) => card.id === imported.id);
  useEffect(() => {
    if (imported && visibleImport) setAcknowledged(imported.nonce);
  }, [imported, visibleImport]);
  const openId = useRef<ReferenceId | null>(null);
  const dragDepth = useRef(0);
  const [dragging, setDragging] = useState(false);
  const selectedId = view.detail?.id ?? null;

  useEffect(() => {
    // Opening from the toolbar should not require tabbing through every named collection.
    if (filtersOpen && document.activeElement === filterButton.current) filterPanel.current?.querySelector('select')?.focus();
  }, [filtersOpen]);

  // Closing the lightbox returns focus to the card that was open, not to whichever card opened it first.
  useEffect(() => {
    if (selectedId === null && openId.current !== null) {
      const target = cardButtons.current.get(openId.current) ?? search.current ?? addLink.current;
      // The dialog restores its opener without scrolling. Only move again after stepping to another result.
      if (target && document.activeElement !== target) target.focus();
    }
    openId.current = selectedId;
  }, [selectedId]);

  const canDrop = props.onDropFiles !== undefined;
  const dropHandlers = canDrop ? {
    onDragEnter: (event: DragEvent) => {
      if (!hasFiles(event)) return;
      event.preventDefault();
      dragDepth.current += 1;
      setDragging(true);
    },
    onDragOver: (event: DragEvent) => {
      if (!hasFiles(event)) return;
      event.preventDefault();
      event.dataTransfer.dropEffect = view.canEdit ? 'copy' : 'none';
    },
    onDragLeave: (event: DragEvent) => {
      if (!hasFiles(event)) return;
      dragDepth.current = Math.max(0, dragDepth.current - 1);
      if (dragDepth.current === 0) setDragging(false);
    },
    onDrop: (event: DragEvent) => {
      if (!hasFiles(event)) return;
      // Always cancel: an unhandled file drop would navigate the window to the file.
      event.preventDefault();
      dragDepth.current = 0;
      setDragging(false);
      const files = Array.from(event.dataTransfer.files);
      if (files.length === 0) return;
      if (!view.canEdit) {
        toast.warning('Importing is paused', { description: view.banner ?? 'The library cannot be changed right now.' });
        return;
      }
      props.onDropFiles?.(files);
    },
  } : {};

  return <>
    <section className="hq-refs" aria-labelledby={`${searchId}-title`} {...dropHandlers}>
      <header className="hq-refs-header">
        <div className="hq-refs-heading">
          <h2 id={`${searchId}-title`}>References</h2>
          {view.totalLive > 0 && <div className="hq-refs-summary">
            <span role="status" title={view.totalLive + (view.totalLive === 1 ? ' reference' : ' references')}>
              {view.cards.length} shown
            </span>
            {view.filtered && props.onClearFilters && <Button variant="ghost" size="sm" onClick={() => {
              props.onClearFilters?.();
              setFiltersOpen(false);
              search.current?.focus();
            }}>Clear filters</Button>}
          </div>}
        </div>
        {view.totalLive > 0 && <div className="hq-refs-search">
          <label className="hq-sr-only" htmlFor={searchId}>Search references</label>
          <input id={searchId} ref={search} type="search" value={view.query} placeholder="Search references"
            onChange={(event) => props.onQueryChange(event.currentTarget.value)} />
        </div>}
        {props.onSaveLink && <Tooltip disabled={view.canEdit} content={view.banner ?? 'The library cannot be edited.'}>
          <Button ref={addLink} className="hq-refs-save-link" aria-disabled={!view.canEdit}
            onClick={() => { if (view.canEdit) setSavingLink(true); }}>Save link</Button>
        </Tooltip>}
        {props.importControls}
      </header>
      {view.banner === null ? null : <InlineNotice tone="warning" variant="bar" title={view.banner}
        actions={[{ label: 'Reload', onAction: props.onReload }]} />}
      {props.actionError && !selectedId && <p className="hq-refs-error" role="alert">{props.actionError}</p>}
      {imported && !visibleImport && acknowledged !== imported.nonce && <InlineNotice variant="bar" tone="info"
        title="Your last screenshot was saved outside these filters." onDismiss={() => setAcknowledged(imported.nonce)}
        actions={[{ label: 'View screenshot', onAction: () => {
          setAcknowledged(imported.nonce);
          props.onSelectReference(imported.id);
        } }]} />}
      {(view.totalLive > 0 || props.flowControls) && <div className="hq-refs-tools">
        {props.onBack && <Button variant="ghost" size="sm" onClick={props.onBack}>‹ Back to reference</Button>}
        {view.totalLive > 0 && props.onFilters && <>
          <div className="hq-refs-types" role="group" aria-label="Reference type">
            {(['all', 'apps', 'sites', 'links'] as const).map((type) =>
              <Button key={type} variant="ghost" size="sm" aria-pressed={view.filters.type === type} onClick={() => props.onFilters?.({ type })}>
                {{ all: 'All', apps: 'Apps', sites: 'Sites', links: 'Links' }[type]}
              </Button>)}
          </div>
          <Button ref={filterButton} variant="ghost" size="sm" aria-expanded={filtersOpen} aria-controls={filterId}
            onClick={() => setFiltersOpen(!filtersOpen)}>
            Filters{activeFilters > 0 && ` (${activeFilters})`} <span aria-hidden="true">{filtersOpen ? '▴' : '▾'}</span>
          </Button>
        </>}
        {view.totalLive > 0 && <ReferenceCollections view={view} actions={props} />}
        {props.flowControls}
      </div>}
      {view.totalLive > 0 && props.onFilters && <div ref={filterPanel} className="hq-refs-filters" id={filterId} hidden={!filtersOpen}
        role="group" aria-label="Filter by source and pattern" onKeyDown={(event) => {
          if (event.key !== 'Escape' || event.defaultPrevented) return;
          event.stopPropagation();
          setFiltersOpen(false);
          filterButton.current?.focus();
        }}>
        <Filters view={view} change={props.onFilters} />
      </div>}
      <div className="hq-refs-results">
        {view.totalLive === 0 ? <div className="hq-refs-welcome">
          <div className="hq-refs-welcome-mark" aria-hidden="true">▧</div>
          <h3>Bring in designs to compare</h3>
          <p>Save a link or import a screenshot you have permission to use.</p>
          {canDrop && <p>Drag screenshots here, or use Import screenshots.</p>}
          <div className="hq-refs-welcome-links">
            {props.onShowProjects && <button type="button" onClick={props.onShowProjects}>Show my project folders</button>}
            {props.onOpenImports && <p className="hq-refs-cross">Importing a bundle, recordings or HTML? <button type="button" className="hq-refs-link" onClick={props.onOpenImports}>Use Imports</button></p>}
          </div>
        </div> : view.emptyMessage === null
          ? <ReferenceGrid view={view} previewUrl={props.previewUrl} previewPending={props.previewPending} revealed={props.revealed}
            onOpen={props.onSelectReference} onUseInProject={props.onUseInProject} onSendToTaste={props.onSendToTaste}
            onStar={props.onStar} onVisible={props.onVisible} onShowProjects={props.onShowProjects}
            registerOpen={(id, element) => {
              if (element) cardButtons.current.set(id, element);
              else cardButtons.current.delete(id);
            }} />
          : <p className="hq-refs-empty">{view.emptyMessage}</p>}
      </div>
      {dragging && <div className="hq-refs-drop hq-enter-fade" aria-hidden="true">
        <div className="hq-refs-drop-label">
          <strong>{view.canEdit ? 'Drop screenshots to import' : 'Importing is paused'}</strong>
          <span>{view.canEdit ? 'PNG, JPEG or WebP' : 'The library cannot be changed right now'}</span>
        </div>
      </div>}
    </section>
    {savingLink && props.onSaveLink && <SaveLink view={view} save={props.onSaveLink} close={() => setSavingLink(false)} reload={props.onReload}
      onSaved={(id, duplicate) => {
        setSavingLink(false);
        if (duplicate) toast.warning('Already saved', { description: 'Kept the original details and save date.' });
        props.onSelectReference(id);
      }} />}
    <ReferenceLightbox view={view} previewUrl={props.previewUrl} previewPending={props.previewPending}
      actions={{ ...props, onExplore: props.onExplore && ((filter) => {
        setFiltersOpen(true);
        props.onExplore?.(filter);
      }) }} actionError={props.actionError} onSendToTaste={props.onSendToTaste} />
  </>;
}

function Filters({ view, change }: { view: LibraryViewModel; change: (patch: Partial<LibraryFilters>) => void }) {
  const { filters } = view;
  return <>
    <label>Source
      <select aria-label="Source" value={filters.source} onChange={(event) => change({ source: event.currentTarget.value })}>
        <option value="">All sources</option>
        {view.sources.map(({ key, name, count }) => <option key={key} value={key}>{name} ({count})</option>)}
        {filters.source && !view.sources.some(({ key }) => key === filters.source) &&
          <option value={filters.source}>{filters.source} (0)</option>}
      </select>
    </label>
    <label>Pattern
      <select aria-label="Pattern" value={filters.pattern} onChange={(event) => change({ pattern: event.currentTarget.value })}>
        <option value="">All patterns</option>
        {view.patterns.map(({ tag, count }) => <option key={tag} value={tag}>{tag} ({count})</option>)}
        {filters.pattern && !view.patterns.some(({ tag }) => tag === filters.pattern) &&
          <option value={filters.pattern}>{filters.pattern} (0)</option>}
      </select>
    </label>
  </>;
}
