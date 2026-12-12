import { createElement as h, memo, useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import { FRESHNESS_STATUSES, type FreshnessStatus } from '../contract.ts';
import type { ProjectsController, ProjectsSnapshot } from '../controller.ts';
import { workspaceKey, type GalleryFilters, type GalleryGrouping, type GalleryItem, type GalleryOrigin, type GallerySort } from '../gallery.ts';
import { galleryKeyTarget, galleryMetrics, layoutGrid, planThumbnails, visibleBlocks, type GridBlock } from '../grid.ts';
import { parseHostId } from '../ids.ts';
import { thumbnailKey } from '../loader.ts';
import { CLEARED_FILTERS, count, filterControls, filtersActive, galleryPhase, shownItems, type FilterControls } from '../view-model.ts';
import { Chevron } from './chevron.ts';
import { ActionButton } from './controls.ts';
import { NewProjectForm } from './forms.ts';
import { CaptureFrame } from './frame.ts';
import { scrollParent, usePrefetch, useSize } from './hooks.ts';
import { useProjectsUi } from './ui.ts';

export { count } from '../view-model.ts';

export interface GalleryViewOptions {
  /** Viewport used before the scroll container is measured (and for server rendering). */
  readonly initialViewport?: { readonly width: number; readonly height: number };
  readonly onOpenSource?: (item: Extract<GalleryItem, { kind: 'source' }>, trigger: HTMLButtonElement) => void;
  readonly prefetchRows?: number;
  readonly maxPrefetch?: number;
  /** The host supplies setup once, including when the gallery is empty. */
  readonly folders?: ReactNode;
  readonly example?: ReactNode;
  readonly hasCollections?: boolean;
}

const FRESHNESS_LABELS: Record<FreshnessStatus, string> = {
  fresh: 'Fresh', stale: 'Stale', offline: 'Offline', timeout: 'Timed out', error: 'Refresh failed',
  partial: 'Partial', 'missing-at-source': 'Missing at source',
};

// Inset for the focus ring, shared with the scroller padding.
const EDGE = 6;

const PLUS = h('svg', { width: 14, height: 14, viewBox: '0 0 16 16', 'aria-hidden': true, focusable: false, fill: 'none', stroke: 'currentColor', strokeWidth: 1.5, strokeLinecap: 'round' },
  h('path', { d: 'M8 3.5v9M3.5 8h9' }));
const SEARCH = h('svg', { className: 'hqp-search-icon', width: 16, height: 16, viewBox: '0 0 16 16', 'aria-hidden': true, focusable: false, fill: 'none', stroke: 'currentColor', strokeWidth: 1.5, strokeLinecap: 'round' },
  h('circle', { cx: 7, cy: 7, r: 4.25 }), h('path', { d: 'm10.5 10.5 3 3' }));
const FILTER = h('svg', { width: 16, height: 16, viewBox: '0 0 16 16', 'aria-hidden': true, focusable: false, fill: 'none', stroke: 'currentColor', strokeWidth: 1.5, strokeLinecap: 'round' },
  h('path', { d: 'M2 5h2m4 0h6M2 11h6m4 0h2' }), h('circle', { cx: 6, cy: 5, r: 2 }), h('circle', { cx: 10, cy: 11, r: 2 }));

const Tile = memo(function Tile({ controller, item, resume, featured, live, onOpenSource }: {
  controller: ProjectsController; item: GalleryItem; resume: boolean; featured: boolean;
  /** Only a measured, visible tile owns reads. The grid owns the prefetch window. */
  live: boolean;
  onOpenSource?: GalleryViewOptions['onOpenSource'];
}) {
  const projectId = item.kind === 'workspace' ? item.projectId : null;
  const hasSummary = item.kind === 'workspace' && item.summary !== undefined;
  useEffect(() => (live && projectId && !hasSummary ? controller.requestSummary(projectId, 'visible') : undefined), [controller, projectId, hasSummary, live]);
  if (item.kind === 'workspace') {
    const summary = item.summary;
    const counts = summary ? `${count(summary.viewCount, 'view')} · ${count(summary.versionCount, 'version')}` : 'Workspace';
    return h('button', {
      type: 'button', className: 'hqp-tile', 'data-key': item.key, title: item.title,
      'aria-label': item.title, 'aria-description': resume ? `Continue · ${counts}` : counts,
      onClick: () => controller.openProject(item.projectId),
    },
    h(CaptureFrame, { loader: controller.thumbnails, preview: item.thumbnail, priority: 'visible', live, empty: summary?.versionCount === 0 ? 'No captures yet' : 'No preview' }),
    h('span', { className: 'hqp-tile-info' },
      h('span', { className: 'hqp-tile-title' }, item.title),
      h('span', { className: 'hqp-tile-meta' }, counts),
      resume || featured ? h('span', { className: 'hqp-continue' },
        h('span', null, resume ? 'Continue' : 'Open project'), h(Chevron, { direction: 'right' })) : null));
  }
  const status = FRESHNESS_LABELS[item.freshness.status];
  const links = item.linkedProjectIds.length ? `Linked ×${item.linkedProjectIds.length}` : '';
  const description = [item.hostLabel, item.relativePath, status, links].filter(Boolean).join(' · ');
  return h(onOpenSource ? 'button' : 'article', {
    ...(onOpenSource ? { type: 'button', onClick: (event: { currentTarget: HTMLButtonElement }) => onOpenSource(item, event.currentTarget) } : {}),
    className: 'hqp-tile hqp-tile-source', 'data-key': item.key, title: `${item.title} · ${description}`,
    'aria-label': `${item.title} on ${item.hostLabel}, read-only source entry`,
    'aria-description': description,
  },
  h(CaptureFrame, { key: item.thumbnail && thumbnailKey(item.thumbnail),
    loader: controller.thumbnails, preview: item.thumbnail, priority: 'visible', live }),
  h('span', { className: 'hqp-tile-label' },
    h('span', { className: 'hqp-tile-title' }, item.title),
    h('span', { className: 'hqp-read-only' }, links || 'Read-only')),
  h('span', { className: 'hqp-source-meta' },
    h('span', { className: 'hqp-tile-meta' }, item.hostLabel),
    h('span', { className: 'hqp-freshness', 'data-status': item.freshness.status }, status)));
});

function GroupHeader({ controller, block }: { controller: ProjectsController; block: Extract<GridBlock, { type: 'header' }> }) {
  const { group } = block;
  return h('h2', { className: 'hqp-group' },
    h('button', { type: 'button', 'aria-expanded': !group.collapsed, onClick: () => controller.toggleGroup(group.key) },
      h(Chevron, { direction: 'down' }),
      h('span', { className: 'hqp-group-name', title: group.label }, group.label),
      h('span', { className: 'hqp-count' }, String(group.total))));
}

// Mount the observers with the actual grid, including after loading or a search with no matches.
function GalleryGrid({ controller, snapshot, options, focusKey, setFocusKey }: {
  controller: ProjectsController; snapshot: ProjectsSnapshot; options: GalleryViewOptions;
  focusKey: string | null; setFocusKey: (key: string | null) => void;
}) {
  const scroller = useRef<HTMLDivElement | null>(null);
  const measure = useRef<HTMLSpanElement | null>(null);
  const viewport = useSize(scroller, options.initialViewport ?? { width: 960, height: 720 });
  const text = useSize(measure, { width: 13, height: 20 });
  const groups = snapshot.gallery;
  const single = groups.length === 1 && !groups[0]!.collapsed;
  const featured = single && groups[0]!.total === 1 && groups[0]!.items[0]?.kind === 'workspace';
  const rowCapacity = useMemo(() => groups.reduce((max, group) => Math.max(max, group.total), 2), [groups]);
  const metrics = useMemo(() => {
    const width = Math.max(0, viewport.width - 2 * EDGE);
    const base = galleryMetrics(width, single, text);
    // Keep row positions independent of asynchronous summary and thumbnail arrivals.
    const fill = Math.floor((width + base.gap) / rowCapacity) - base.gap;
    const minTileWidth = Math.max(base.minTileWidth, 256, fill);
    const tileHeight = Math.max(base.tileHeight, Math.min(400, Math.round(minTileWidth * .68)) + 2 * text.height + 20);
    return { ...base, minTileWidth, tileHeight };
  }, [viewport.width, single, rowCapacity, text]);
  const layout = useMemo(() => layoutGrid(groups, metrics), [groups, metrics]);
  const sourceButtons = options.onOpenSource !== undefined;
  const { index, buttons } = useMemo(() => {
    const tiles = layout.blocks.filter((block) => block.type === 'tile');
    return {
      index: new Map(tiles.map((tile, i) => [tile.key, i + 1] as const)),
      buttons: tiles.filter((tile) => tile.item.kind === 'workspace' || sourceButtons),
    };
  }, [layout, sourceButtons]);
  const { scroll } = snapshot.session.gallery;
  const height = Math.max(0, viewport.height - 2 * EDGE);
  const target = focusKey ? buttons.find((tile) => tile.key === focusKey) : undefined;
  // Move the window before focusing so a distant target is mounted, even after a resize.
  let top = scroll;
  if (target) {
    // A tall card can already fill the viewport at the remembered scroll position.
    if (target.y < top && target.y + target.height < top + height) top = target.y;
    else if (target.y > top && target.y + target.height > top + height) top = target.y + target.height - height;
  }
  top = featured ? 0 : Math.max(0, Math.min(top, layout.totalHeight - height));

  const blocks = visibleBlocks(layout, top, height, metrics.tileHeight);
  const visible = new Set(visibleBlocks(layout, top, height).map((block) => block.key));
  const prefetch = viewport.measured
    ? planThumbnails(layout, top, height, { prefetchRows: options.prefetchRows ?? 2, maxPrefetch: options.maxPrefetch ?? 12 }).prefetch
    : [];
  usePrefetch(controller.thumbnails, prefetch);

  useLayoutEffect(() => {
    const node = scroller.current;
    if (!node || !viewport.measured) return;
    if (Math.abs(node.scrollTop - top) > 0.5) node.scrollTop = top;
    if (top !== scroll) controller.setGalleryScroll(top);
    if (focusKey) {
      const button = [...node.querySelectorAll<HTMLButtonElement>('button[data-key]')].find((tile) => tile.dataset.key === focusKey);
      button?.focus({ preventScroll: true });
      button?.scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
      setFocusKey(null);
    }
  }, [controller, viewport.measured, top, scroll, focusKey, setFocusKey]);

  function navigate(event: KeyboardEvent<HTMLDivElement>) {
    if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey || event.defaultPrevented) return;
    const current = (event.target as HTMLElement).closest<HTMLButtonElement>('button[data-key]')?.dataset.key;
    if (!current) return;
    const next = galleryKeyTarget(buttons, event.key, current, height);
    if (!next) return;
    event.preventDefault();
    setFocusKey(next.key);
  }

  return h('div', {
    ref: scroller, className: 'hqp-scroller', tabIndex: -1, 'data-rendered-tiles': blocks.filter((block) => block.type === 'tile').length,
    'data-total-tiles': snapshot.registry.projects.length + snapshot.catalog.length,
    // A single project flows with its artwork and wrapping title. It has no other rows to position.
    'data-featured': featured,
    style: { padding: EDGE, margin: -EDGE, height: featured ? undefined : layout.totalHeight + 2 * EDGE },
    onKeyDown: navigate,
    onScroll: (event: { currentTarget: HTMLDivElement }) => {
      const next = event.currentTarget.scrollTop;
      if (viewport.measured && next !== scroll) controller.setGalleryScroll(next);
    },
  },
  h('span', { ref: measure, className: 'hqp-measure', 'aria-hidden': true }, 'M'),
  h('div', { className: 'hqp-canvas', role: 'list', 'data-reflow': text.height >= 30, style: { height: featured ? undefined : layout.totalHeight } },
    blocks.map((block) => block.type === 'header'
      ? single ? null : h('div', { key: block.key, className: 'hqp-cell hqp-cell-header', role: 'presentation', style: { top: block.y, height: block.height } },
        h(GroupHeader, { controller, block }))
      : h('div', {
        key: block.key, role: 'listitem', className: 'hqp-cell', 'data-visible': visible.has(block.key),
        'aria-posinset': index.get(block.key), 'aria-setsize': index.size,
        style: featured ? undefined : { left: block.x, top: block.y, width: block.width, height: block.height },
      }, h(Tile, { controller, item: block.item, featured, resume: block.item.kind === 'workspace' && block.item.projectId === snapshot.session.activeProjectId,
        live: viewport.measured && visible.has(block.key),
        onOpenSource: block.item.kind === 'source' ? options.onOpenSource : undefined })))));
}

function GalleryFiltersPanel({ filters, controls, hosts, change, id, show }: {
  filters: GalleryFilters; controls: FilterControls; hosts: ReadonlyMap<string, string>;
  change: (patch: Partial<GalleryFilters>) => void; id: string; show: boolean;
}) {
  if (!show) return h('div', { id, hidden: true });
  const pick = (label: string, value: string, options: ReadonlyArray<readonly [string, string]>, onChange: (value: string) => void) =>
    h('label', { className: 'hqp-pick' }, h('span', null, label),
      h('select', { value, onChange: (event: { target: { value: string } }) => onChange(event.target.value) },
        options.map(([optionValue, text]) => h('option', { key: optionValue, value: optionValue }, text))));
  const currentHost = filters.hosts[0];
  return h('div', { className: 'hqp-filter-panel', id },
    controls.origin ? pick('Show', filters.origin, [['all', 'All'], ['workspace', 'Workspace'], ['source', 'Sources']],
      (value) => change({ origin: value as GalleryOrigin })) : null,
    controls.host ? pick('Host', currentHost ?? '', [['', 'Any host'], ...hosts,
      ...(currentHost && !hosts.has(currentHost) ? [[currentHost, 'Unavailable host'] as const] : [])],
      (value) => { const host = parseHostId(value); change({ hosts: host ? [host] : [] }); }) : null,
    controls.freshness ? pick('Freshness', filters.freshness[0] ?? '', [['', 'Any status'], ...FRESHNESS_STATUSES.map((status) => [status, FRESHNESS_LABELS[status]] as const)],
      (value) => change({ freshness: value ? [value as FreshnessStatus] : [] })) : null,
    controls.group ? pick('Group', filters.groupBy, [['origin', 'Origin'], ['host', 'Host'], ['freshness', 'Freshness'], ['none', 'None']],
      (value) => change({ groupBy: value as GalleryGrouping })) : null);
}

function StatePanel({ title, role, children }: { title: string; role?: 'status' | 'alert'; children?: ReactNode }) {
  return h('section', { className: 'hqp-state', role }, h('h2', null, title), children);
}

function LoadingTiles() {
  const ui = useProjectsUi();
  return h('div', { className: 'hqp-loading', 'aria-busy': true },
    h('p', { className: 'hqp-status-text', role: 'status' }, 'Loading projects…'),
    h('div', { className: 'hqp-skeleton-grid', 'aria-hidden': true },
      Array.from({ length: 6 }, (_, index) => h('div', { key: index, className: 'hqp-tile hqp-tile-skeleton' },
        h('span', { className: 'hqp-frame' }, h(ui.Skeleton, { shape: 'block', className: 'hqp-skeleton' })),
        h(ui.Skeleton, { shape: 'text', width: '62%' }), h(ui.Skeleton, { shape: 'text', width: '38%' })))));
}

export function GalleryView({ controller, snapshot, options = {}, focusTitle = false }: {
  controller: ProjectsController; snapshot: ProjectsSnapshot; options?: GalleryViewOptions;
  /** Restore the prior project card on return, or focus the title if it is no longer present. */
  focusTitle?: boolean;
}) {
  const ui = useProjectsUi();
  const root = useRef<HTMLElement | null>(null);
  const title = useRef<HTMLHeadingElement | null>(null);
  const search = useRef<HTMLInputElement | null>(null);
  const opener = useRef<HTMLButtonElement | null>(null);
  const filterToggle = useRef<HTMLButtonElement | null>(null);
  const panelId = useId();
  const [creating, setCreating] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const { registry, catalog, session, gallery } = snapshot;
  const { filters } = session.gallery;
  const projects = registry.projects.length;
  const sources = catalog.length;
  const total = projects + sources;
  const shown = shownItems(gallery);
  const phase = galleryPhase({ registryStatus: registry.status, total, shown });
  const [focusKey, setFocusKey] = useState(() => focusTitle && phase === 'ready' && session.activeProjectId ? workspaceKey(session.activeProjectId) : null);
  const hosts = useMemo(() => new Map<string, string>(catalog.map((entry) => [entry.hostId, entry.hostLabel] as const)), [catalog]);
  const controls = filterControls({ projects, sources, hosts: hosts.size, filters });
  const filtered = filtersActive(filters);
  const advanced = controls.origin || controls.host || controls.freshness || controls.group;
  const narrowed = Number(filters.origin !== 'all') + filters.hosts.length + filters.freshness.length;
  const showFilters = controls.bar && total > 0;

  useLayoutEffect(() => {
    const port = scrollParent(root.current);
    if (port) port.scrollTop = 0;
    if (focusTitle) title.current?.focus({ preventScroll: true });
  }, []);

  function change(patch: Partial<GalleryFilters>) {
    if (session.gallery.scroll) controller.setGalleryScroll(0);
    controller.setGalleryFilters(patch);
  }
  function clear() {
    change(CLEARED_FILTERS);
    if (total > 1) search.current?.focus();
    else title.current?.focus();
  }
  const closeCreate = () => { setCreating(false); opener.current?.focus(); };
  const createSlot = h(ui.Presence, { show: creating, motion: 'collapse', initial: false, className: 'hqp-slot' },
    h('div', { className: 'hqp-slot-body' }, h(NewProjectForm, { controller, onClose: closeCreate })));
  const readyToAdd = phase === 'empty' && options.hasCollections;
  const newProject = h(ActionButton, {
    label: 'New project', variant: projects > 0 || readyToAdd ? 'secondary' : 'primary', icon: PLUS, expanded: creating, onClick: () => setCreating(!creating), buttonRef: opener,
  });
  const clearFilters = h('button', { type: 'button', className: 'hq-btn hq-btn--secondary hq-btn--sm', onClick: clear }, 'Clear filters');
  const setup = options.folders ? h('div', { className: `hqp-folders${phase === 'empty' ? ' hqp-folders-empty' : ''}` }, options.folders) : null;
  const header = h('header', { className: 'hqp-page-head hqp-gallery-head' },
    h('div', { className: 'hqp-title-row' },
      h('h1', { className: 'hqp-title', ref: title, tabIndex: -1 }, 'Projects'),
      total > 0 ? h('span', { className: 'hqp-count', 'aria-label': count(total, 'item') }, String(total)) : null,
      projects > 0 ? h('span', { className: 'hqp-registry', title: registry.provenance.label, 'data-registry': registry.provenance.kind },
        registry.provenance.kind === 'provisional-local' ? 'On this device' : registry.provenance.label) : null),
    newProject,
    showFilters ? h('div', { className: 'hqp-filterbar', role: 'search', 'aria-label': 'Filter projects' },
      h('label', { className: 'hqp-search' }, SEARCH,
        h('input', { ref: search, type: 'search', 'aria-label': 'Search projects', value: filters.query, placeholder: 'Search projects', autoComplete: 'off',
          onChange: (event: { target: { value: string } }) => change({ query: event.target.value }) })),
      controls.sort ? h('select', { value: filters.sort, 'aria-label': 'Sort projects',
        onChange: (event: { target: { value: string } }) => change({ sort: event.target.value as GallerySort }) },
      h('option', { value: 'name' }, 'Name'), h('option', { value: 'recent' }, 'Recent')) : null,
      advanced ? h(ActionButton, { label: narrowed ? `Filters (${narrowed})` : 'Filters', icon: FILTER, variant: 'secondary', expanded, controls: panelId,
        onClick: () => setExpanded(!expanded), buttonRef: filterToggle }) : null) : null);

  return h('section', { ref: root, className: 'hqp-gallery', 'aria-label': 'Project gallery',
    onKeyDown: (event: KeyboardEvent<HTMLElement>) => {
      if (event.key === 'Escape' && expanded && (event.target as HTMLElement).closest('.hqp-filter-panel, .hqp-filterbar')) {
        event.preventDefault();
        event.stopPropagation();
        setExpanded(false);
        filterToggle.current?.focus();
      }
    } },
    header,
    createSlot,
    h(ui.Presence, { show: registry.status === 'error' && phase !== 'error', motion: 'collapse', initial: false },
      h('div', { className: 'hqp-slot-body' }, h(ui.InlineNotice, {
        tone: 'warning', variant: 'bar', title: "Couldn't refresh projects", live: 'polite',
        actions: [{ label: 'Retry', onAction: () => void controller.refreshRegistry() }],
      }, 'Showing the last list. Nothing was changed.'))),
    showFilters && advanced ? h(GalleryFiltersPanel, { filters, controls, hosts, change, id: panelId, show: expanded }) : null,
    phase === 'loading' ? h(LoadingTiles) : null,
    phase === 'error' ? h(StatePanel, { title: "Couldn't load your projects", role: 'alert' },
      h('p', null, registry.error ?? 'The project list did not load. Nothing was changed.'),
      h('button', { type: 'button', className: 'hq-btn hq-btn--secondary', onClick: () => void controller.refreshRegistry() }, 'Try again')) : null,
    phase === 'empty' ? h('section', { className: 'hqp-state hqp-start', 'data-discovered': !!readyToAdd },
      h('div', { className: 'hqp-start-work' },
        h('h2', null, readyToAdd ? 'Screens ready to add' : 'No projects yet'),
        readyToAdd ? null : h('p', null, options.folders
          ? 'Start a project for a website or blank canvas, or bring in existing screens below.'
          : 'Create a project to save screens and compare versions.'),
        setup),
      options.example) : null,
    phase === 'no-match' ? h(StatePanel, { title: 'No projects match', role: 'status' },
      h('p', null, filters.query.trim() ? 'Try a different name or clear your filters.' : 'Try another source or clear your filters.'), clearFilters) : null,
    filtered && phase === 'ready' ? h('div', { className: 'hqp-filter-status' },
      h('span', { role: 'status' }, `Showing ${shown} of ${total}`), clearFilters) : null,
    phase === 'ready' ? h(GalleryGrid, { controller, snapshot, options, focusKey, setFocusKey }) : null,
    phase === 'empty' ? null : setup,
    phase === 'ready' ? options.example : null);
}
