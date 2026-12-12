import { useMemo } from 'react';
import type { CachedCatalogReadPort, CatalogEntryWithSource } from '../catalog-read-port.ts';
import type { InteractiveSnapshot, InteractiveWorkspace } from '../interactive-workspace.ts';
import { isProjectWebsite } from '../project-previews.ts';
import type { InteractiveCatalogItem } from '../runtime-ports.ts';
import type { DesignWorkspace } from '../workspace.ts';

function matchesEntry(row: CatalogEntryWithSource, { entry }: InteractiveCatalogItem) {
  return row.hostId === entry.hostId && row.sourceProjectId === entry.sourceProjectId
    && row.rootId !== undefined && row.rootId === entry.rootId && row.relativePath === entry.relativePath
    && row.revision === entry.revision && row.sourceKind !== undefined && row.sourceKind === entry.metadata.sourceKind;
}

// The picker reads launch targets and verified destinations separately. A saved address can
// never reinstate a row withdrawn by the browsing catalog, even if a new list is still pending.
function enrolledPreview(interactive: InteractiveWorkspace, readPort: CachedCatalogReadPort): InteractiveWorkspace {
  let previous: InteractiveSnapshot | undefined;
  let entries: readonly CatalogEntryWithSource[] | undefined;
  let byId = new Map<string, CatalogEntryWithSource>();
  let projected: InteractiveSnapshot;
  const snapshot = () => {
    const state = interactive.snapshot();
    if (state.session) return state;
    const current = readPort.current();
    if (previous === state && entries === current) return projected;
    if (entries !== current) byId = new Map(current.map(row => [row.sourceProjectId, row]));
    const items = previous?.items === state.items && entries === current ? projected.items : state.items.filter(item => {
      if (isProjectWebsite(item)) return true;
      const row = byId.get(item.entry.sourceProjectId);
      return row && matchesEntry(row, item) && row.freshness.status === 'fresh'
        && (item.freshness === 'ready' || item.freshness === 'fresh');
    });
    previous = state;
    entries = current;
    projected = { ...state, items, selected: state.selected && items.includes(state.selected) ? state.selected : null };
    return projected;
  };
  return {
    ...interactive, snapshot,
    subscribe(listener) {
      const offPreview = interactive.subscribe(listener);
      const offCatalog = readPort.subscribe(listener);
      return () => { offCatalog(); offPreview(); };
    },
  };
}

/** Keep the existing panel, selection, bookmarks and open checks attached to one workspace for its whole lifetime. */
export function useEnrolledPreview(workspace: DesignWorkspace, readPort: CachedCatalogReadPort) {
  return useMemo(() => readPort.status().enrolled === undefined ? workspace
    : { ...workspace, interactive: enrolledPreview(workspace.interactive, readPort) }, [workspace, readPort]);
}
