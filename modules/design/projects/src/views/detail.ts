import { createElement as h, useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import type { ProjectContent, VersionRecord, ViewRecord } from '../content.ts';
import type { ProjectsController, ProjectsSnapshot } from '../controller.ts';
import { memoryFor } from '../session.ts';
import {
  activeKind, captureChips, captureSummary, count, detailFilterControls, formatCaptureDate, kindLabel, kindTabs, originLabel,
  overviewLine, shortDigest, tabAfterKey, viewportLabel, visibleViewGroups,
} from '../view-model.ts';
import { Chevron } from './chevron.ts';
import { ActionButton } from './controls.ts';
import { AddVersionForm, AddViewForm } from './forms.ts';
import { CaptureFrame, previewRatio } from './frame.ts';
import { scrollParent } from './hooks.ts';
import { useProjectsUi } from './ui.ts';

/** The host supplies project navigation and opts into individual version actions. */
export interface ProjectActions {
  readonly openCanvas?: () => void;
  readonly compare?: () => void;
  readonly annotate?: (versionId: string) => void;
  readonly play?: (versionId: string) => void;
  readonly place?: (versionId: string) => void;
}

const PANEL_KEY = 'hq.design.secondary.project-information.v1';
const MIN_PANEL = 160;
const panelWidth = (value: number) => value <= 0 ? 0 : Math.max(MIN_PANEL, Math.min(560, value));

function readInformationSize(): { width: number; restored: number } {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(PANEL_KEY) ?? 'null');
    if (saved && typeof saved === 'object' && 'width' in saved && 'restored' in saved
      && typeof saved.width === 'number' && Number.isFinite(saved.width) && saved.width >= 0 && saved.width <= 560
      && typeof saved.restored === 'number' && Number.isFinite(saved.restored) && saved.restored > 0 && saved.restored <= 560) {
      return { width: panelWidth(saved.width), restored: panelWidth(saved.restored) };
    }
  } catch { /* Display preference storage is optional. */ }
  return { width: 228, restored: 228 };
}

function InformationPanel({ children }: { children?: ReactNode }) {
  const [size, setSize] = useState(readInformationSize);
  const initial = useRef(size);
  const root = useRef<HTMLDivElement>(null);
  const drag = useRef<{ id: number; x: number; width: number } | null>(null);
  const id = useId();
  useLayoutEffect(() => {
    root.current?.style.setProperty('--hqp-information-width', `${size.width}px`);
    if (size === initial.current) return;
    try { localStorage.setItem(PANEL_KEY, JSON.stringify(size)); } catch { /* Keep resizing available. */ }
  }, [size]);
  const resize = (value: number) => setSize(current => {
    const width = panelWidth(value);
    if (width === current.width) return current;
    return { width, restored: width > 0 ? width : current.restored };
  });
  const toggle = () => setSize(current => ({ ...current, width: current.width === 0 ? current.restored : 0 }));
  const action = `${size.width === 0 ? 'Show' : 'Hide'} Project information`;
  return h('div', { className: 'hqp-information', ref: root, 'data-secondary-panel': 'project-information', 'data-collapsed': size.width === 0 },
    h('div', { className: 'hq-splitter hqp-information-grip', role: 'separator', tabIndex: 0, 'aria-label': 'Resize Project information',
      'aria-orientation': 'vertical', 'aria-valuemin': 0, 'aria-valuemax': 560, 'aria-valuenow': size.width,
      title: 'Resize Project information · drag or use arrow keys · double-click to toggle',
      onPointerDown: event => {
        if (event.button !== 0 || drag.current) return;
        event.preventDefault(); event.currentTarget.focus(); event.currentTarget.setPointerCapture(event.pointerId);
        drag.current = { id: event.pointerId, x: event.clientX, width: size.width };
      },
      onPointerMove: event => {
        if (drag.current?.id !== event.pointerId) return;
        const width = drag.current.width - event.clientX + drag.current.x;
        resize(width < MIN_PANEL / 2 ? 0 : width);
      },
      onPointerUp: event => {
        if (drag.current?.id !== event.pointerId) return;
        const previous = drag.current?.width;
        drag.current = null;
        if (previous !== undefined && previous > 0) setSize(current => current.width === 0 ? { ...current, restored: previous } : current);
        if (event.currentTarget.hasPointerCapture?.(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId);
      },
      onPointerCancel: event => {
        if (drag.current?.id !== event.pointerId) return;
        const previous = drag.current?.width;
        drag.current = null;
        if (previous !== undefined && previous > 0) setSize(current => current.width === 0 ? { ...current, restored: previous } : current);
        if (event.currentTarget.hasPointerCapture?.(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId);
      },
      onLostPointerCapture: () => { drag.current = null; }, onDoubleClick: toggle,
      onKeyDown: event => {
        const step = event.shiftKey ? 32 : 8;
        if (event.key === 'ArrowLeft') resize(size.width + step);
        else if (event.key === 'ArrowRight') resize(size.width <= MIN_PANEL ? 0 : size.width - step);
        else if (event.key === 'Home') resize(0);
        else if (event.key === 'End') resize(560);
        else if (event.key === 'Enter') toggle();
        else return;
        event.preventDefault();
      },
    }),
    h('button', { className: 'hqp-information-toggle hq-btn hq-btn--ghost hq-btn--sm', type: 'button', 'aria-label': action, title: action, 'aria-controls': id, 'aria-expanded': size.width > 0, onClick: toggle },
      h('span', null, 'Project information'), h(Chevron, { direction: size.width > 0 ? 'right' : 'left', className: 'hqp-toggle-chevron' })),
    h('div', { className: 'hqp-information-body', hidden: size.width === 0, id }, children));
}

function versionHint(actions: ProjectActions) {
  const choices = [];
  if (actions.play) choices.push('play');
  if (actions.place) choices.push('place on canvas');
  if (actions.annotate) choices.push('annotate');
  const last = choices.pop();
  if (!last) return undefined;
  return `Select a version to ${choices.length ? `${choices.join(', ')} or ` : ''}${last}.`;
}

function VersionCard({ controller, content, version, view, selected, actions, hint, latest }: {
  controller: ProjectsController; content: ProjectContent; version: VersionRecord; view: ViewRecord; selected: boolean; actions: ProjectActions;
  hint: string | undefined; latest: boolean;
}) {
  const chips = captureChips(version);
  const hasActions = selected && (actions.annotate || actions.play || actions.place);
  const action = (label: string, run: ((id: string) => void) | undefined) => run ? h('button', {
    type: 'button', className: 'hq-btn hq-btn--sm hq-btn--secondary',
    onClick: () => {
      // Never redirect an activation to a different selection after navigation or a content refresh.
      const { active, session } = controller.getSnapshot();
      if (active?.status !== 'ready' || active.projectId !== content.projectId) return;
      const { selection } = memoryFor(session, active.projectId);
      if (selection.viewId === view.id && selection.versionId === version.id
        && active.content.versions.some((current) => current.id === version.id && current.viewId === view.id)) run(version.id);
    },
  }, label) : null;
  return h('div', { className: 'hqp-version-entry', 'data-selected': selected },
    h('button', {
      type: 'button', className: 'hqp-version', 'aria-pressed': selected, 'data-version': version.id,
      'aria-label': `${view.title}, version ${version.ordinal}: ${version.label}, ${chips.viewport}, ${chips.origin}${latest ? ', latest' : ''}`,
      'aria-description': selected ? undefined : hint,
      title: `${version.label} · ${version.capture.route}`,
      onClick: () => controller.select(view.id, version.id),
    },
    h(CaptureFrame, { loader: controller.thumbnails, preview: version.thumbnail, priority: 'visible' }),
    h('span', { className: 'hqp-version-title' },
      h('span', { className: 'hqp-ordinal' }, `v${version.ordinal}`),
      h('span', { className: 'hqp-version-name' }, version.label),
      latest ? h('span', { className: 'hqp-latest' }, 'Latest') : null,
      selected ? h('svg', { className: 'hqp-selected-mark', width: 16, height: 16, viewBox: '0 0 16 16', 'aria-hidden': true, focusable: false, fill: 'none', stroke: 'currentColor', strokeWidth: 1.8, strokeLinecap: 'round', strokeLinejoin: 'round' },
        h('path', { d: 'm3.5 8.5 3 3 6-6.5' })) : null),
    h('span', { className: 'hqp-version-meta' }, `${chips.viewport}${chips.density ? ` @ ${chips.density}` : ''} · ${chips.origin}`)),
    hasActions ? h('div', { className: 'hqp-version-actions', role: 'group', 'aria-label': `Actions for ${view.title}, version ${version.ordinal}` },
      action('Play', actions.play), action('Place on canvas', actions.place), action('Annotate', actions.annotate)) : null);
}

function browseVersions(event: KeyboardEvent<HTMLDivElement>) {
  if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
  if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
  const cards = [...event.currentTarget.querySelectorAll<HTMLButtonElement>('button[data-version]')];
  const index = cards.findIndex((card) => card === event.target);
  if (index < 0 || cards.length < 2) return;
  const next = event.key === 'Home' ? 0 : event.key === 'End' ? cards.length - 1 : index + (event.key === 'ArrowLeft' ? -1 : 1);
  event.preventDefault();
  cards[next]?.focus();
}

function ViewGroup({ controller, content, view, versions, total, collapsed, selectedVersion, actions, hint, onAddVersion }: {
  controller: ProjectsController; content: ProjectContent; view: ViewRecord; collapsed: boolean; selectedVersion: string | null;
  versions: readonly VersionRecord[]; total: number; hint: string | undefined;
  actions: ProjectActions; onAddVersion: (view: ViewRecord, trigger: HTMLButtonElement) => void;
}) {
  const first = versions[0];
  const ratio = first && (previewRatio(first.thumbnail) ?? first.capture.viewport.w / first.capture.viewport.h);
  const layout = versions.length > 1 ? 'series' : !ratio ? 'empty' : ratio < 1 ? 'portrait' : 'landscape';
  const bodyId = `hqp-view-${view.id}`;
  return h('section', { className: 'hqp-view', 'data-view': view.id, 'data-layout': layout },
    h('h2', { className: 'hqp-view-title' },
      h('button', { type: 'button', 'aria-expanded': !collapsed, 'aria-controls': bodyId, onClick: () => controller.toggleView(view.id) },
        h(Chevron, { direction: 'down' }),
        h('span', { className: 'hqp-view-name' }, view.title),
        h('span', { className: 'hqp-view-meta' },
          h('span', { className: 'hqp-kind' }, kindLabel(view.kind)),
          h('span', { className: 'hqp-count' }, versions.length === total ? count(total, 'version') : `${versions.length} of ${count(total, 'version')}`)))),
    h('div', { id: bodyId, hidden: collapsed }, collapsed ? null : versions.length === 0
      ? h('div', { className: 'hqp-view-empty' },
        h('p', null, 'No versions yet.'),
        content.views.length > 1 ? h('button', { type: 'button', className: 'hq-btn hq-btn--secondary hq-btn--sm',
          onClick: (event: { currentTarget: HTMLButtonElement }) => onAddVersion(view, event.currentTarget) }, 'Add version') : null)
      : h('div', { className: 'hqp-versions', onKeyDown: browseVersions }, versions.map((version) => h(VersionCard, {
        key: version.id, controller, content, version, view, selected: version.id === selectedVersion, actions, hint,
        latest: total > 1 && version.ordinal === total,
      })))));
}

function Selection({ content, versionId, hint }: { content: ProjectContent; versionId: string | null; hint: string | undefined }) {
  if (content.versions.length === 0) return null;
  const version = content.versions.find((candidate) => candidate.id === versionId);
  if (!version) return h('aside', { className: 'hqp-selection', 'aria-label': 'Selected version' },
    h('h3', null, 'Selected version'),
    h('p', { className: hint ? 'hqp-version-guide' : 'hqp-empty' }, hint ?? 'Select a version to see its details.'));
  const view = content.views.find((candidate) => candidate.id === version.viewId);
  const { capture } = version;
  const rows: Array<[string, string]> = [
    ['Route', capture.route], ['Viewport', `${viewportLabel(capture.viewport)} @ ${capture.viewport.dpr}x`],
    ['Source revision', capture.sourceRevision ?? 'Not recorded'], ['Capture digest', capture.captureDigest ? shortDigest(capture.captureDigest) : 'Not recorded'],
    ['Origin', originLabel(version.origin)], ['Captured', formatCaptureDate(version.createdAt)],
  ];
  return h('aside', { className: 'hqp-selection', 'aria-label': 'Selected version' },
    h('h3', null, 'Selected version'),
    h('p', { className: 'hqp-selected-view' }, view?.title ?? 'Unknown view'),
    h('p', { className: 'hqp-selected-name' }, `v${version.ordinal} · ${version.label}`),
    h('details', { className: 'hqp-details' },
      h('summary', null, 'Capture details'),
      h('dl', null, rows.flatMap(([term, value]) => [h('dt', { key: `${term}-t` }, term), h('dd', { key: `${term}-d` }, value)])),
      h('p', { className: 'hqp-note' }, 'Versions are immutable. Adding a version keeps earlier ones intact.')));
}

function Links({ controller, snapshot, content, disabled }: { controller: ProjectsController; snapshot: ProjectsSnapshot; content: ProjectContent; disabled: boolean }) {
  const [choice, setChoice] = useState('');
  const [failure, setFailure] = useState<string | null>(null);
  const linked = new Set(content.links.map((link) => link.sourceProjectId));
  const candidates = snapshot.catalog.filter((entry) => !linked.has(entry.sourceProjectId));
  const entry = candidates.find((candidate) => candidate.sourceProjectId === choice);
  const wait = disabled ? 'Wait for this project to finish saving.' : undefined;
  return h('section', { className: 'hqp-links', 'aria-label': 'Linked sources' },
    h('h3', null, 'Linked sources'),
    content.links.length === 0 ? h('p', { className: 'hqp-empty' }, 'No linked sources. Linking is always explicit.') : null,
    content.links.length > 0 ? h('ul', null, content.links.map((link) => {
      const source = snapshot.catalog.find((candidate) => candidate.sourceProjectId === link.sourceProjectId);
      return h('li', { key: link.sourceProjectId },
        h('span', null, source ? `${source.displayName} (${source.hostLabel})` : `${link.sourceProjectId} (not in current catalog)`),
        h(ActionButton, { label: 'Unlink', variant: 'ghost', className: 'hq-btn--sm', reason: wait, onClick: () => {
          setFailure(null);
          void controller.unlinkSource(link.sourceProjectId).then((result) => { if (!result.ok) setFailure(result.error); });
        } }));
    })) : null,
    candidates.length > 0 ? h('div', { className: 'hqp-inline-form' },
      h('select', { 'aria-label': 'Source entry to link', value: choice, disabled, onChange: (event: { target: { value: string } }) => setChoice(event.target.value) },
        h('option', { value: '' }, 'Choose source…'),
        candidates.map((candidate) => h('option', { key: candidate.sourceProjectId, value: candidate.sourceProjectId },
          `${candidate.displayName} · ${candidate.hostLabel} · ${candidate.relativePath}`))),
      h(ActionButton, { label: 'Link', className: 'hq-btn--sm', reason: wait ?? (entry ? undefined : 'Choose a source first.'), onClick: () => {
        if (!entry) return;
        setFailure(null);
        void controller.linkSource(entry).then((result) => { if (result.ok) setChoice(''); else setFailure(result.error); });
      } })) : null,
    failure ? h('p', { role: 'alert' }, failure) : null);
}

function KindTabs({ controller, content, selected }: { controller: ProjectsController; content: ProjectContent; selected: ReturnType<typeof activeKind> }) {
  const tabs = kindTabs(content);
  const panelId = useId();
  const idFor = (kind: string | null) => `${panelId}-tab-${kind ?? 'all'}`;
  const activeIndex = Math.max(0, tabs.findIndex((tab) => tab.kind === selected));
  const refs = useRef<(HTMLButtonElement | null)[]>([]);
  const choose = (index: number) => {
    const tab = tabs[index];
    if (!tab) return;
    controller.setDetailFilters({ kinds: tab.kind ? [tab.kind] : [] });
    refs.current[index]?.focus();
  };
  return h('div', { className: 'hqp-tabs', role: 'tablist', 'aria-label': 'Show views of kind' },
    tabs.map((tab, index) => h('button', {
      key: tab.kind ?? 'all', ref: (node: HTMLButtonElement | null) => { refs.current[index] = node; }, id: idFor(tab.kind), type: 'button', role: 'tab',
      className: 'hqp-tab', 'aria-selected': index === activeIndex, tabIndex: index === activeIndex ? 0 : -1, 'aria-controls': 'hqp-captures',
      onClick: () => choose(index),
      onKeyDown: (event: KeyboardEvent) => {
        const next = tabAfterKey(event.key, index, tabs.length);
        if (next === null) return;
        event.preventDefault();
        choose(next);
      },
    }, tab.label, h('span', { className: 'hqp-tab-count' }, String(tab.count))))
  );
}

export function ProjectDetail({ controller, snapshot, actions = {}, focusTitle = false }: {
  controller: ProjectsController; snapshot: ProjectsSnapshot; actions?: ProjectActions;
  /** Move focus to the project title on arrival, so keyboard and screen reader users land on the new screen. */
  focusTitle?: boolean;
}) {
  const ui = useProjectsUi();
  const active = snapshot.active;
  const root = useRef<HTMLElement | null>(null);
  const title = useRef<HTMLHeadingElement | null>(null);
  const addViewButton = useRef<HTMLButtonElement | null>(null);
  const addVersionButton = useRef<HTMLButtonElement | null>(null);
  const opener = useRef<HTMLButtonElement | null>(null);
  const [panel, setPanel] = useState<{ readonly kind: 'view' } | { readonly kind: 'version'; readonly viewId: string | null } | null>(null);
  const memory = memoryFor(snapshot.session, active?.projectId ?? null);
  const ready = active?.status === 'ready';
  const content = ready ? active.content : null;
  const views = useMemo(() => content ? visibleViewGroups(content, memory.filters).map((group) => ({
    ...group, collapsed: memory.collapsedViews.includes(group.view.id),
  })) : [], [content, memory.filters, memory.collapsedViews]);

  // The page scrolls the whole section: start at the top, then restore this project's remembered position once its content is on screen.
  useLayoutEffect(() => {
    const port = scrollParent(root.current);
    if (port) port.scrollTop = 0;
    if (focusTitle) title.current?.focus({ preventScroll: true });
    // Mount only.
  }, []);
  useLayoutEffect(() => {
    const port = scrollParent(root.current);
    if (!port || !ready) return undefined;
    port.scrollTop = memory.scroll.y;
    port.scrollLeft = memory.scroll.x;
    const remember = () => controller.setDetailScroll(port.scrollLeft, port.scrollTop);
    port.addEventListener('scroll', remember, { passive: true });
    return () => port.removeEventListener('scroll', remember);
    // Keyed by project and readiness only; later positions come from scroll events.
  }, [active?.projectId, ready]);
  useLayoutEffect(() => {
    // Reveal newly offered controls without moving focus or scrolling on a restored selection.
    const group = root.current?.querySelector<HTMLElement>('.hqp-version-actions');
    if (group && group.previousElementSibling === group.ownerDocument.activeElement) {
      group.scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
    }
  }, [memory.selection.versionId]);
  useEffect(() => { if (!ready) setPanel(null); }, [ready]);

  if (!active) return null;
  const name = active.record?.name ?? 'Unresolved project';
  const summary = content ? captureSummary(content) : null;
  const saving = snapshot.edit.status === 'saving';

  const noCanvas = !actions.openCanvas ? "Canvas isn't available here." : !content ? "This project isn't loaded." : undefined;
  const noCompare = !actions.compare ? "Compare isn't available here." : !content ? "This project isn't loaded."
    : content.versions.length === 0 ? 'Add a version to compare.' : undefined;
  const header = h('header', { className: 'hqp-page-head' },
    h('button', { type: 'button', className: 'hqp-back', onClick: () => controller.backToGallery() },
      h(Chevron, { direction: 'left' }), 'All projects'),
    h('div', { className: 'hqp-head-text' },
      h('h1', { className: 'hqp-title', ref: title, tabIndex: -1 }, name),
      summary ? h('p', { className: 'hqp-meta' }, overviewLine(summary)) : null,
      active.record && active.status !== 'read-only' ? null : h('div', { className: 'hqp-badges' },
        active.record ? null : h('span', { className: 'hqp-badge hqp-badge-warning' }, 'Not in registry'),
        active.status === 'read-only' ? h('span', { className: 'hqp-badge hqp-badge-warning' }, 'Read-only') : null)),
    h('div', { className: 'hqp-head-actions' },
      h(ActionButton, { label: 'Compare', variant: 'secondary', reason: noCompare, onClick: () => actions.compare?.() }),
      h(ActionButton, { label: 'Open canvas', variant: 'primary', reason: noCanvas, onClick: () => actions.openCanvas?.() })));

  if (active.status === 'loading') {
    return h('section', { ref: root, className: 'hqp-project', 'aria-busy': true, 'data-project': active.projectId }, header,
      h('p', { className: 'hqp-status-text', role: 'status' }, 'Loading project…'),
      h('div', { className: 'hqp-skeleton-grid', 'aria-hidden': true },
        Array.from({ length: 3 }, (_, index) => h('div', { key: index, className: 'hqp-version hqp-tile-skeleton' },
          h('span', { className: 'hqp-frame hqp-frame-sample' }, h(ui.Skeleton, { shape: 'block', className: 'hqp-skeleton' })),
          h(ui.Skeleton, { shape: 'text', width: '58%' }), h(ui.Skeleton, { shape: 'text', width: '36%' })))));
  }
  if (!content) {
    return h('section', { ref: root, className: 'hqp-project', 'data-project': active.projectId }, header,
      h(ui.InlineNotice, { tone: active.status === 'error' ? 'danger' : 'info', title: active.status === 'error' ? "Couldn't open this project" : 'Opened read-only', live: 'polite',
        actions: active.status === 'error' ? [{ label: 'Retry', onAction: () => void controller.refreshContent(active.projectId) }] : [],
      }, 'reason' in active ? active.reason : undefined));
  }

  const controls = detailFilterControls(content, memory.filters);
  const hint = views.some(({ collapsed, versions }) => !collapsed && versions.length > 0) ? versionHint(actions) : undefined;
  const selectedId = content.versions.find((version) => version.id === memory.selection.versionId && version.viewId === memory.selection.viewId)?.id ?? null;
  const noVersionTarget = content.views.length === 0 ? 'Add a view first.' : undefined;
  const closePanel = () => { setPanel(null); opener.current?.focus(); };
  const addActions = h('div', { className: 'hqp-head-actions hqp-add-actions' },
    h(ActionButton, { label: 'Add view', variant: 'secondary', expanded: panel?.kind === 'view', buttonRef: addViewButton,
      onClick: () => { opener.current = addViewButton.current; setPanel(panel?.kind === 'view' ? null : { kind: 'view' }); } }),
    h(ActionButton, { label: 'Add version', variant: 'secondary', expanded: panel?.kind === 'version', reason: noVersionTarget, buttonRef: addVersionButton,
      onClick: () => { opener.current = addVersionButton.current; setPanel(panel?.kind === 'version' ? null : { kind: 'version', viewId: memory.selection.viewId }); } }));
  const reveal = (attribute: 'data-view' | 'data-version', id: string) => {
    const { active: current, session } = controller.getSnapshot();
    if (current?.status !== 'ready' || current.projectId !== content.projectId || session.generation !== snapshot.session.generation) return;
    const latest = memoryFor(session, current.projectId);
    const viewId = attribute === 'data-view' ? id : current.content.versions.find((version) => version.id === id)?.viewId;
    const view = current.content.views.find((candidate) => candidate.id === viewId);
    if (!view) return;
    const visible = visibleViewGroups(current.content, latest.filters).some((group) =>
      group.view.id === view.id && (attribute === 'data-view' || group.versions.some((version) => version.id === id)));
    if (!visible) controller.setDetailFilters({ query: '', kinds: [] });
    if (latest.collapsedViews.includes(view.id)) controller.toggleView(view.id);
    requestAnimationFrame(() => {
      const node = [...(root.current?.querySelectorAll<HTMLElement>(`[${attribute}]`) ?? [])].find((candidate) => candidate.getAttribute(attribute) === id);
      (attribute === 'data-view' ? node?.querySelector('button') : node)?.focus();
    });
  };

  return h('section', { ref: root, className: 'hqp-project', 'data-project': content.projectId }, header,
    content.views.length > 0 ? h('div', { className: 'hqp-toolbar-row' },
      controls.tabs ? h(KindTabs, { controller, content, selected: activeKind(memory.filters) }) : null,
      controls.search ? h('label', { className: 'hqp-search' },
        h('input', { type: 'search', 'aria-label': 'Filter views', placeholder: 'View or version', value: memory.filters.query, autoComplete: 'off',
          'aria-description': 'Search by view name, version label or number such as v2.',
          onChange: (event: { target: { value: string } }) => controller.setDetailFilters({ query: event.target.value }) })) : null,
      addActions) : null,
    h(ui.Presence, { show: panel?.kind === 'view', motion: 'collapse', initial: false, className: 'hqp-slot' },
      h('div', { className: 'hqp-slot-body' }, h(AddViewForm, {
        controller, onClose: closePanel,
        onAdded: (view) => reveal('data-view', view.id),
      }))),
    h(ui.Presence, { show: panel?.kind === 'version' && content.views.length > 0, motion: 'collapse', initial: false, className: 'hqp-slot' },
      h('div', { className: 'hqp-slot-body' }, h(AddVersionForm, {
        key: panel?.kind === 'version' ? panel.viewId ?? 'none' : 'idle', controller, content, defaultView: panel?.kind === 'version' ? panel.viewId : memory.selection.viewId, onClose: closePanel,
        onAdded: (version) => reveal('data-version', version.id),
      }))),
    h('div', { className: 'hqp-detail-body', 'data-saving': saving },
      h('div', { className: 'hqp-captures', id: 'hqp-captures', role: controls.tabs ? 'tabpanel' : undefined, 'aria-label': 'Captures' },
        content.views.length === 0
          ? h('div', { className: 'hqp-state hqp-state-inline' }, h('h2', null, 'No views yet'),
            h('p', null, 'Add a page or screen to start saving versions.'), addActions)
          : views.length === 0
            ? h('div', { className: 'hqp-state hqp-state-inline', role: 'status' }, h('h2', null, 'No views match'),
              h('p', null, 'Try a view name, version label or number such as v2.'),
              h('button', { type: 'button', className: 'hq-btn hq-btn--secondary', onClick: () => {
                controller.setDetailFilters({ query: '', kinds: [] });
                title.current?.focus();
              } }, 'Clear filters'))
            : views.map(({ view, versions, total, collapsed }) => h(ViewGroup, {
              key: view.id, controller, content, view, versions, total, collapsed, selectedVersion: selectedId, actions, hint,
              onAddVersion: (target, trigger) => { opener.current = trigger; setPanel({ kind: 'version', viewId: target.id }); },
            }))),
      h(InformationPanel, null, h('div', { className: 'hqp-side' },
        h(Selection, { content, versionId: selectedId, hint }),
        h(Links, { controller, snapshot, content, disabled: saving })))));
}
