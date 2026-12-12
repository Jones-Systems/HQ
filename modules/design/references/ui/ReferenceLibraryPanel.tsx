import { useCallback, useEffect, useMemo, useState, useSyncExternalStore, type ReactNode } from 'react';
import type { AssetRef, BlobDigest, LibraryState, ReferenceId } from '../src/contract.ts';
import type { ReferenceLibrary } from '../src/service.ts';
import type { RevealedReference } from './ReferenceGrid.tsx';
import { ReferenceLibraryView } from './ReferenceLibraryView.tsx';
import type { LibraryViewModel, ProjectRef, ReferenceTasteSubject, ViewSelection } from './view-model.ts';
import { ALL_FILTERS, buildLibraryView, writeIssue } from './view-model.ts';

// The workspace owns the library. Switching sections restores the browse context, never an open modal or a draft.
const browsing = new WeakMap<ReferenceLibrary, { selection: ViewSelection; returnTo: ViewSelection | null }>();
const initial: ViewSelection = { query: '', collectionId: null, selectedId: null, filters: ALL_FILTERS };

export interface ReferenceLibraryPanelProps {
  /** Opened by root with qualified (or explicitly labelled fake) ports. */
  readonly library: ReferenceLibrary;
  readonly currentProject: ProjectRef | null;
  readonly previewUrl: (digest: BlobDigest) => string | null;
  readonly previewImage?: ((asset: AssetRef) => Promise<string | null>) | null;
  readonly importControls?: (disabled: boolean) => ReactNode;
  readonly onShowProjects?: () => void;
  readonly onCopyAddress?: ((url: string) => Promise<void>) | undefined;
  /** The section owns file selection and the import queue, including the source suggested by a saved link. */
  readonly onImportFromLink?: (files: readonly File[], url: string) => void;
  readonly flowControls?: ReactNode;
  /** Optional additional sink for failed mutations. */
  readonly onError?: (code: string) => void;
  /** "Rate taste" on a card and in the lightbox. Omit and the action is not offered. */
  readonly onSendToTaste?: (subject: ReferenceTasteSubject) => void;
  /** Ids of references already waiting for a Taste rating; their cards say so. */
  readonly queuedForTaste?: readonly string[];
  /** Where bulk import (bundles, recordings, HTML) lives. Omit and the pointer to it is not shown. */
  readonly onOpenImports?: () => void;
  /** Files dropped on the library; the section that owns the import queue handles them. */
  readonly onDropFiles?: (files: readonly File[]) => void;
  /** A reference the owner just saved: the grid scrolls to it and washes it once. */
  readonly revealed?: RevealedReference | null;
}

/** Connects the library service to the view. */
export function ReferenceLibraryPanel({
  library, currentProject, previewUrl, previewImage, importControls, onShowProjects, onError,
  onSendToTaste, queuedForTaste, onOpenImports, onDropFiles, revealed, onImportFromLink, onCopyAddress, flowControls,
}: ReferenceLibraryPanelProps) {
  const subscribe = useCallback((listener: () => void) => library.subscribe(listener), [library]);
  const readState = () => library.state;
  const readAccess = () => library.access;
  const state = useSyncExternalStore(subscribe, readState, readState);
  const access = useSyncExternalStore(subscribe, readAccess, readAccess);
  const [selection, setSelection] = useState<ViewSelection>(() => browsing.get(library)?.selection ?? initial);
  const [returnTo, setReturnTo] = useState<ViewSelection | null>(() => browsing.get(library)?.returnTo ?? null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [visible, setVisible] = useState<readonly ReferenceId[]>([]);
  useEffect(() => {
    browsing.set(library, { selection: { ...selection, selectedId: null }, returnTo });
  }, [library, selection, returnTo]);
  const view = useMemo(() => buildLibraryView(state, access, selection, currentProject, { queuedForTaste }),
    [state, access, selection, currentProject, queuedForTaste]);
  const { lookup, pending } = usePreviews(state.references, view, visible, previewImage);
  const report = async (result: Promise<{ ok: boolean; code?: string }>) => {
    const outcome = await result.catch(() => ({ ok: false, code: 'unavailable' }));
    setActionError(outcome.ok ? null : writeIssue(outcome.code));
    if (!outcome.ok && outcome.code) onError?.(outcome.code);
    return outcome.ok;
  };
  return <ReferenceLibraryView view={view} previewUrl={previewImage ? lookup : previewUrl} previewPending={previewImage ? pending : undefined}
    importControls={importControls?.(!view.canEdit)} onShowProjects={onShowProjects}
    onSendToTaste={onSendToTaste} onOpenImports={onOpenImports} onDropFiles={onDropFiles}
    revealed={revealed && state.references[revealed.id]?.tombstonedAt === null ? revealed : null}
    flowControls={flowControls} onCopyAddress={onCopyAddress} onImportFromLink={onImportFromLink} actionError={actionError}
    onVisible={previewImage ? setVisible : undefined}
    onQueryChange={(query) => setSelection((current) => ({ ...current, query }))}
    onSelectCollection={(collectionId) => setSelection((current) => ({ ...current, collectionId }))}
    onFilters={(patch) => setSelection((current) => ({ ...current, filters: { ...(current.filters ?? ALL_FILTERS), ...patch } }))}
    onClearFilters={() => setSelection(initial)}
    onExplore={(filter) => {
      setReturnTo(returnTo ?? selection);
      setSelection({ ...initial, filters: { ...ALL_FILTERS, ...filter } });
    }}
    onBack={returnTo ? () => { setSelection(returnTo); setReturnTo(null); } : undefined}
    onSelectReference={(selectedId) => {
      setActionError(null);
      setSelection((current) => ({ ...current, selectedId }));
    }}
    onCreateCollection={(name, member) => report(library.createCollection(name, '', member))}
    onDeleteCollection={(id) => { void report(library.deleteCollection(id)); }}
    onMembership={(collection, id, add) => {
      void report(add ? library.addToCollection(collection, id) : library.removeFromCollection(collection, id));
    }}
    onStar={(id, starred) => { void report(library.setStarred(id, starred)); }}
    onUpdateDetails={(base, patch) => report(library.updateDetails(base.id, patch,
      { title: base.title, notes: base.notes, tags: base.card.tags }))}
    onSaveLink={(input) => library.saveLink(input)}
    onUseInProject={(id) => { if (currentProject !== null) void report(library.useInProject(id, currentProject.id)); }}
    onReload={() => { void library.reload().then(() => setActionError(null), () => setActionError('Could not reload the library.')); }} />;
}

interface PreviewRead {
  result?: string | null;
  promise: Promise<void>;
}

/** Keep the open image, then the visible cards, then fill any remaining budget in result order. */
function usePreviews(
  records: LibraryState['references'], view: LibraryViewModel, visible: readonly ReferenceId[],
  provider: ReferenceLibraryPanelProps['previewImage'],
) {
  const requested = useMemo(() => {
    const assets = new Map<BlobDigest, { key: string; asset: AssetRef }>();
    if (!provider) return assets;
    const shown = new Set(view.cards.map((card) => card.id));
    const order = [...(view.detail ? [view.detail.id] : []), ...visible.filter((id) => shown.has(id)), ...shown];
    let remaining = 32 * 1024 * 1024;
    for (const id of order) {
      const asset = records[id]?.asset;
      if (!asset?.mediaType.startsWith('image/') || assets.has(asset.digest) || asset.bytes > remaining) continue;
      assets.set(asset.digest, { key: JSON.stringify(asset), asset });
      remaining -= asset.bytes;
      if (assets.size === 24) break;
    }
    return assets;
  }, [records, view.cards, view.detail, visible, provider]);

  // A provider change must invalidate pending work synchronously. Every validated asset field is part of the key.
  const cache = useMemo(() => new Map<string, PreviewRead>(), [provider]);
  const [ready, setReady] = useState<{ cache: typeof cache; images: ReadonlyMap<string, string | null> } | null>(null);
  useEffect(() => {
    if (!provider) { setReady(null); return; }
    let active = true;
    const wanted = new Set([...requested.values()].map((item) => item.key));
    for (const key of cache.keys()) if (!wanted.has(key)) cache.delete(key);
    const publish = () => {
      if (!active) return;
      const images = new Map<string, string | null>();
      for (const [key, item] of cache) if (item.result !== undefined) images.set(key, item.result);
      setReady({ cache, images });
    };
    for (const { key, asset } of requested.values()) {
      let item = cache.get(key);
      if (!item) {
        const promise = Promise.resolve().then(() => provider(asset)).catch(() => null);
        const entry: PreviewRead = {
          promise: promise.then((result) => { entry.result = result; }),
        };
        cache.set(key, entry);
        item = entry;
      }
      if (item.result === undefined) void item.promise.then(publish);
    }
    publish();
    return () => { active = false; };
  }, [requested, provider, cache]);

  const read = (digest: BlobDigest) => {
    const item = requested.get(digest);
    if (!item) return null;
    return ready?.cache === cache ? ready.images.get(item.key) : undefined;
  };
  return { lookup: (digest: BlobDigest) => read(digest) ?? null, pending: (digest: BlobDigest) => read(digest) === undefined };
}
