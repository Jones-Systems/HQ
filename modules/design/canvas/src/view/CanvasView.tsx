import {
  isValidElement, memo, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState,
  type CSSProperties, type Dispatch, type ReactNode, type PointerEvent as ReactPointerEvent,
} from 'react';
import type { Artboard, CanvasItemDescriptor, NodeId, Placement, Point, Rect } from '../contract.ts';
import { DRAG_THRESHOLD_PX, handlesKey, visibleArrangement, type CanvasAction, type CanvasState } from '../controller.ts';
import { edgeAnchor, type ConnectView, type NavigationBead } from '../connect.ts';
import { ensureVisible, intersects, screenToWorld, visibleWorld, worldToScreen } from '../geometry.ts';
import { keyCommand, type Platform } from '../input.ts';
import { fallbackTitle, PROVENANCE_LABELS } from '../inspector.ts';
import type { ResolvedBead, ResolvedLink, ResolvedStub } from '../links.ts';
import type { Description, ProviderRegistry } from '../providers.ts';
import { RESIZE_HANDLES } from '../snap.ts';
import { LabelInput } from './LabelInput.tsx';
import { cameraStyle, useCameraMotion } from './camera-motion.ts';
import { cardDetail, layoutLabels } from './label-layout.ts';
import './caption-editor.css';

/**
 * What a renderer draws inside the frame: a node for the body alone, or a body with the caption's second line. The
 * frame adds the title and the caption strip, so a renderer never draws over its own capture.
 */
export interface CanvasItemFace {
  readonly body: ReactNode;
  /** Replaces the caption's second line. The default is the item's size and provenance. */
  readonly meta?: string;
}

/** Renders a provider item's content inside its placement frame (world units, before zoom). */
export type CanvasItemRenderer = (descriptor: CanvasItemDescriptor, placement: Placement) => ReactNode | CanvasItemFace;

export interface CanvasViewProps {
  readonly state: CanvasState;
  readonly dispatch: Dispatch<CanvasAction>;
  readonly registry: ProviderRegistry;
  readonly registryVersion?: number;
  readonly platform: Platform;
  /** Optional per-provider renderers supplied by root. Missing renderers show a labelled card. */
  readonly renderers?: Readonly<Record<string, CanvasItemRenderer>>;
  readonly label?: string;
  /**
   * The document has loaded, so items added from now on scale in and removed items scale out. Items present when it
   * loads appear without moving. Default true.
   */
  readonly settled?: boolean;
  /** Links between placed items, drawn behind the frames and selectable. */
  readonly links?: readonly ResolvedLink[];
  /** Step numbers for the flows a card is in, drawn above its top-left corner, outside the capture. */
  readonly beads?: readonly ResolvedBead[];
  /** Short marked ends for links that do not reach another placed card. */
  readonly stubs?: readonly ResolvedStub[];
  /** A flow in focus: its threads stay, the others fade, and every card outside it is drawn as a dashed outline with its caption. Session-only. */
  readonly focus?: { readonly flow: string; readonly inside: ReadonlySet<string> };
  /** A link being made from one card to another, and the keys and pointer events that drive it. Absent when the board can't link. */
  readonly connect?: ConnectView;
  readonly selectedLinkId?: string | null;
  readonly onSelectLink?: (id: string | null) => void;
  readonly onEditLink?: (item: ResolvedLink) => void;
}

/** The words on a stub's pill, so it is told apart by more than its line. */
const STUB_GLYPH: Readonly<Record<ResolvedStub['kind'], string>> = { back: '', exit: '', broken: '⚠', unplaced: '+' };
const STUB_MARK: Readonly<Record<ResolvedStub['kind'], string>> = { back: '↶', exit: '↗', broken: '⚠', unplaced: '+' };

export interface BoardBead extends NavigationBead {
  readonly orderLabel?: string;
}

/** What a bead says to someone who can't see it. */
const beadName = (bead: BoardBead) => {
  const order = bead.orderLabel ?? (bead.visit === 'unvisited' ? 'unvisited from start' : `step ${bead.step} of ${bead.total}`);
  return `${bead.group}, ${bead.visit === 'start' ? 'start, ' : ''}${order}`;
};

/** Beads sit above a card's top-left corner. Several flows on a wide card show names; otherwise numbers, with the names in the tooltip. */
function BeadRow({ item, zoom, focus }: { readonly item: ResolvedBead; readonly zoom: number; readonly focus?: string }) {
  const width = Math.min(item.placement.frame.width * zoom, 400);
  const count = Math.min(item.shown.length, Math.max(1, Math.floor((width - (item.more ? 32 : 0)) / 78)));
  const named = count > 1 && width >= count * 158 + (item.more ? 32 : 0);
  // Keep a focused membership visible even if it would otherwise be folded into "+N".
  const membership: readonly BoardBead[] = item.beads;
  const ordered = focus ? [...membership.filter((bead) => bead.flow === focus), ...membership.filter((bead) => bead.flow !== focus)] : membership;
  const rest = ordered.slice(count);
  return <div className="hq-canvas-beads" data-for={item.placement.id} style={{ left: item.placement.frame.x, top: item.placement.frame.y, width: width / zoom }}>
    {ordered.slice(0, count).map((bead, at) => <span key={`${bead.flow ?? bead.group}:${bead.screen ?? at}`}
      className="hq-canvas-bead" role="img" aria-label={beadName(bead)} title={beadName(bead)}
      data-visit={bead.visit} data-flow-id={bead.flow} data-named={named || undefined} onPointerDown={(event) => event.stopPropagation()}>
      {named && <span>{bead.group} </span>}{bead.visit === 'unvisited' ? (width < 96 ? '–' : 'Unvisited')
        : bead.visit === 'start' && (width >= 96 || !rest.length) ? `Start ${bead.step}` : bead.step}
    </span>)}
    {rest.length > 0 && <span className="hq-canvas-bead" role="img" aria-label={`Also in ${rest.map(beadName).join('; ')}`} title={rest.map(beadName).join('\n')}
      onPointerDown={(event) => event.stopPropagation()}>+{rest.length}</span>}
  </div>;
}

/** The pill at the end of a stub. It opens the flow it came from when there is one. */
function StubPill({ stub, pill, reveal }: {
  readonly stub: ResolvedStub;
  readonly pill?: { y: number; compact: boolean };
  readonly reveal: (point: Point) => void;
}) {
  const compact = pill?.compact ?? true;
  const text = compact
    ? <i aria-hidden="true">{STUB_MARK[stub.kind]}</i>
    : <>{STUB_GLYPH[stub.kind] && <i aria-hidden="true">{STUB_GLYPH[stub.kind]}</i>}<span>{stub.label}</span></>;
  const title = stub.group ? `${stub.group}: ${stub.detail ?? stub.label}` : stub.detail ?? stub.label;
  const style = { left: stub.end.x, top: pill?.y ?? stub.end.y };
  const props = {
    className: 'hq-canvas-stub-pill', 'data-kind': stub.kind, 'data-compact': compact || undefined,
    'data-folded': !pill || undefined, 'data-stub-id': stub.id, 'aria-label': compact ? stub.label : undefined, style,
  };
  return stub.open
    ? <button type="button" {...props} title={`${title} · ${stub.action ?? 'Open the flow'}`}
      onFocus={() => reveal({ x: style.left, y: style.top })}
      onPointerDown={(event) => event.stopPropagation()}
      onKeyDown={(event) => { if (event.key !== 'Escape') event.stopPropagation(); }}
      onClick={stub.open}>{text}</button>
    : <span {...props} title={title} role={compact ? 'img' : undefined}>{text}</span>;
}

/**
 * A link being made: a halo on every card it could land on, the nearest or hovered one marked, and a dashed line from the
 * source to the pointer (or to the marked card). Outlines and a line only; a capture is never covered or tinted.
 */
function ConnectLayer({ view, items }: { readonly view: ConnectView; readonly items: readonly Placement[] }) {
  const from = items.find((item) => item.id === view.from);
  if (from === undefined) return null;
  const valid = new Set<string>(view.valid);
  const target = items.find((item) => item.id === view.target);
  const toward: Point | null = view.pointer ?? (target ? { x: target.frame.x + target.frame.width / 2, y: target.frame.y + target.frame.height / 2 } : null);
  const start = toward ? edgeAnchor(from.frame, toward) : null;
  const end = view.pointer ?? (target && start ? edgeAnchor(target.frame, start) : null);
  return <>
    {items.filter((item) => valid.has(item.id)).map((item) => <div key={item.id} className="hq-canvas-connect-halo" aria-hidden="true" data-target={item.id === view.target || undefined} style={px(item.frame)} />)}
    <div className="hq-canvas-connect-halo" aria-hidden="true" data-source style={px(from.frame)} />
    {start && end && <svg className="hq-canvas-links hq-canvas-connect-line" aria-hidden="true" focusable="false"><path d={`M ${start.x} ${start.y} L ${end.x} ${end.y}`} /></svg>}
  </>;
}

/** The links of a board: a curve and an arrowhead each, behind the frames, plus a label chip above them. */
function LinkLayer({ links, stubs, pills, selectedId, focus }: {
  readonly links: readonly ResolvedLink[]; readonly stubs: readonly ResolvedStub[];
  readonly pills: ReturnType<typeof layoutLabels>['pills']; readonly selectedId: string | null; readonly focus: string | null;
}) {
  return <svg className="hq-canvas-links" aria-hidden="true" focusable="false" data-links={links.length}>
    {stubs.map((stub) => {
      const d = `M ${stub.start.x} ${stub.start.y} L ${stub.end.x} ${pills.get(stub.id)?.y ?? stub.end.y}`;
      return <g key={stub.id} className="hq-canvas-stub" data-kind={stub.kind} data-stub-id={stub.id}>
        {stub.open && !pills.has(stub.id) && <path className="hq-canvas-link-hit" d={d}
          onPointerDown={(event) => event.stopPropagation()} onClick={stub.open}><title>{stub.label}</title></path>}
        <path className="hq-canvas-stub-line" d={d} />
      </g>;
    })}
    {links.map(({ link, path, end, angle, connection }) => <g key={link.id} className="hq-canvas-link hq-enter-fade" data-link-id={link.id} data-kind={link.kind} data-selected={link.id === selectedId || undefined}
      data-link-scope={connection ? 'board' : 'flow'}
      data-dim={focus !== null && link.flow !== focus ? true : undefined} data-focused={focus !== null && link.flow === focus ? true : undefined}>
      <title>{`${connection ? 'Board only' : link.group ?? 'Saved flow'} · ${link.label}`}</title>
      <path className="hq-canvas-link-hit" d={path} />
      <path className="hq-canvas-link-line" d={path} />
      <g transform={`translate(${end.x} ${end.y}) rotate(${Math.round(angle * 100) / 100})`}><path className="hq-canvas-link-head" d="M0 0 L-9 -5 L-9 5 Z" /></g>
    </g>)}
  </svg>;
}

export function detectPlatform(): Platform {
  const nav = typeof navigator === 'undefined' ? undefined : navigator;
  return nav && /Mac|iPhone|iPad/u.test(nav.platform || nav.userAgent) ? 'mac' : 'other';
}

const isFace = (value: ReactNode | CanvasItemFace): value is CanvasItemFace =>
  typeof value === 'object' && value !== null && !isValidElement(value) && !Array.isArray(value) && 'body' in value;

/** The body of a renderer's output, for callers that draw it outside the frame, such as the inspector's preview. */
export const faceBody = (drawn: ReactNode | CanvasItemFace): ReactNode => (isFace(drawn) ? drawn.body : drawn);

const hasModifier = (event: Pick<MouseEvent, 'shiftKey' | 'altKey' | 'ctrlKey' | 'metaKey'>) =>
  event.shiftKey || event.altKey || event.ctrlKey || event.metaKey;

const DOUBLE_TAP_MS = 400;
const DOUBLE_TAP_RADIUS_PX = 20;

function screenRect(state: CanvasState, frame: Rect): Rect {
  const origin = worldToScreen(state.camera, frame);
  return { x: origin.x, y: origin.y, width: frame.width * state.camera.zoom, height: frame.height * state.camera.zoom };
}

const px = (rect: Rect) => ({ left: rect.x, top: rect.y, width: rect.width, height: rect.height });

type LabelPosition = 'caption' | 'below' | 'inset' | 'outline' | 'artboard';

function labelPosition(node: Placement | Artboard, zoom: number, captions: ReadonlySet<string>, focus: CanvasViewProps['focus']): LabelPosition {
  if (!('ref' in node)) return 'artboard';
  if (focus && !focus.inside.has(node.id)) return 'outline';
  const detail = cardDetail(node.frame, zoom);
  if (detail === 'full') return 'caption';
  // A compact title withheld by layoutLabels would overlap another mark. Use the selected card's lower edge.
  return detail === 'compact' && !captions.has(node.id) ? 'inset' : 'below';
}

// The editor is a sibling of the scaled world. Even a tiny or collision-suppressed label gets a usable field.
function labelEditorRect(state: CanvasState, frame: Rect, position: LabelPosition): Rect {
  const box = screenRect(state, frame);
  const { viewport } = state;
  const inset = Math.min(4, viewport.width / 4, viewport.height / 4);
  const preferredWidth = position === 'artboard' ? 220 : Math.max(position === 'inset' ? 112 : 160, box.width);
  const width = Math.min(preferredWidth, 360, viewport.width - 2 * inset);
  const height = Math.min(32, viewport.height - 2 * inset);
  const bottom = box.y + box.height;
  const top = position === 'artboard' ? box.y - height - 6
    : position === 'outline' ? box.y + (box.height - height) / 2
      : position === 'below' ? bottom + 2 : bottom - height - 4;
  const left = position === 'outline' ? box.x + (box.width - width) / 2 : box.x;
  return {
    x: Math.max(inset, Math.min(left, viewport.width - width - inset)),
    y: Math.max(inset, Math.min(top, viewport.height - height - inset)),
    width, height,
  };
}

/** A frame in world units for the overlay. CSS turns these and the camera into screen positions, so it follows a camera move. */
const frameVars = (frame: Rect) => ({
  '--hq-fx': String(frame.x), '--hq-fy': String(frame.y), '--hq-fw': String(frame.width), '--hq-fh': String(frame.height),
}) as CSSProperties;

const sentence = (kind: string) => {
  const words = kind.replace(/[-_]+/gu, ' ').trim();
  return words.charAt(0).toUpperCase() + words.slice(1);
};

function ItemContent({ placement, description, renderers, title, compact, tiny }: {
  placement: Placement; description: Description; renderers: Readonly<Record<string, CanvasItemRenderer>>; title: string; compact: boolean; tiny: boolean;
}) {
  if (description.status !== 'ready') {
    const reason = description.status === 'missing-provider' ? 'Provider not available'
      : description.status === 'missing-item' ? 'Revision not found' : description.message;
    return <div className="hq-canvas-card is-missing" data-compact={tiny ? 'tiny' : compact || undefined} title={reason}>
      <div className="hq-canvas-card-body"><div className="hq-canvas-placeholder"><span>{reason}</span></div></div>
      {!compact && <div className="hq-canvas-caption"><strong title={title}>{title}</strong></div>}
    </div>;
  }
  const { descriptor } = description;
  const renderer = renderers[placement.ref.providerId];
  const drawn = renderer ? renderer(descriptor, placement) : null;
  const face = isFace(drawn) ? drawn : { body: drawn };
  const meta = face.meta ?? `${descriptor.intrinsicSize.width}×${descriptor.intrinsicSize.height} · ${PROVENANCE_LABELS[descriptor.provenance]}`;
  return <div className="hq-canvas-card" data-kind={descriptor.kind} data-compact={tiny ? 'tiny' : compact || undefined}>
    <div className="hq-canvas-card-body">
      {face.body ?? <div className="hq-canvas-placeholder"><span>{sentence(descriptor.kind)}</span></div>}
    </div>
    {!compact && <div className="hq-canvas-caption">
      <strong title={title}>{title}</strong>
      <span title={meta}>{meta}</span>
    </div>}
  </div>;
}

function nodeLabel(description: Description, placement: Placement): string {
  return placement.label ?? (description.status === 'ready' ? description.descriptor.title : fallbackTitle(placement.ref));
}

const EMPTY_RENDERERS = {};

/**
 * The infinite canvas surface. All behavior lives in the pure reducer; this
 * component translates DOM input into actions and renders the camera.
 */
export function CanvasView({ state, dispatch, registry, registryVersion = 0, platform, renderers = EMPTY_RENDERERS, label = 'Design canvas', settled = true, links = [], beads = [], stubs = [], connect, focus, selectedLinkId = null, onSelectLink, onEditLink }: CanvasViewProps) {
  const root = useRef<HTMLDivElement>(null);
  const spaceHeld = useRef(false);
  const spacePanned = useRef(false);
  const lastPress = useRef<(Point & { id: NodeId }) | null>(null);
  const lastTap = useRef<(Point & { id: NodeId; time: number }) | null>(null);
  const pointer = useRef<number | null>(null);
  const [renameId, setRenameId] = useState<NodeId | null>(null);
  const restoreAfterRename = useRef<NodeId | null>(null);
  const linkingPointer = useRef(false);
  const noSnap = useRef(false);
  const stateRef = useRef(state);
  stateRef.current = state;
  const arrangement = visibleArrangement(state);
  const nodes = useMemo(() => new Map([...arrangement.items, ...arrangement.artboards].map((node) => [node.id, node])), [arrangement]);
  const renaming = renameId ? nodes.get(renameId) : undefined;
  const { camera } = state;
  const { settle } = useCameraMotion(root, camera, state.cameraEase, state.viewport);

  // Direct input starts from the camera the page shows, so a wheel or drag in the middle of an eased move does not jump.
  const settleCamera = useCallback(() => {
    const live = settle();
    if (live) dispatch({ type: 'camera', camera: live });
  }, [settle, dispatch]);

  useLayoutEffect(() => {
    const element = root.current;
    if (!element) return;
    const measure = () => {
      const { clientWidth: width, clientHeight: height } = element;
      if (width > 0 && height > 0) dispatch({ type: 'viewport', size: { width, height } });
    };
    measure();
    if (typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, [dispatch]);

  // React's wheel listener is passive; a native one is needed to stop page scroll and browser zoom.
  useEffect(() => {
    const element = root.current;
    if (!element) return;
    const onWheel = (event: WheelEvent) => {
      event.preventDefault();
      if (stateRef.current.gesture || event.target instanceof HTMLInputElement) return;
      settleCamera();
      const bounds = element.getBoundingClientRect();
      dispatch({
        type: 'wheel', anchor: { x: event.clientX - bounds.left, y: event.clientY - bounds.top },
        input: { deltaX: event.deltaX, deltaY: event.deltaY, deltaMode: event.deltaMode, ctrlKey: event.ctrlKey, metaKey: event.metaKey, shiftKey: event.shiftKey },
      });
    };
    element.addEventListener('wheel', onWheel, { passive: false });
    return () => element.removeEventListener('wheel', onWheel);
  }, [dispatch, settleCamera]);

  // Keep DOM focus on the node that holds canvas focus.
  useLayoutEffect(() => {
    const board = root.current;
    const id = restoreAfterRename.current;
    if (!board || !id || renameId) return;
    restoreAfterRename.current = null;
    // The inspector and screen readers should receive the updated accessible name on focus.
    const target = board.querySelector<HTMLElement>(`[data-node-id="${CSS.escape(id)}"]`);
    (target ?? board).focus({ preventScroll: true });
  }, [renameId]);

  useEffect(() => {
    const element = root.current;
    if (!element || !element.contains(document.activeElement) || document.activeElement instanceof HTMLInputElement) return;
    const target = state.focusId ? element.querySelector<HTMLElement>(`[data-node-id="${CSS.escape(state.focusId)}"]`) : element;
    if (target && document.activeElement !== target) target.focus({ preventScroll: true });
  }, [state.focusId]);

  // Items added after the document loaded scale in, and removed ones scale out. Items already there never move on load.
  const animateRef = useRef(false);
  const animate = animateRef.current;
  useEffect(() => { animateRef.current = settled; });
  const visibleItems = useMemo(() => arrangement.items.filter((item) => !item.hidden), [arrangement.items]);
  // A wide margin keeps nearby frames ready as the camera moves. Keep focus and the active pointer target mounted.
  const drawn = useMemo(() => {
    if (visibleItems.length <= 80) return visibleItems;
    const view = visibleWorld(camera, state.viewport);
    const margin = 320 / camera.zoom;
    const region = { x: view.x - margin, y: view.y - margin, width: view.width + 2 * margin, height: view.height + 2 * margin };
    return visibleItems.filter((item) => item.id === state.focusId || intersects(item.frame, region));
  }, [camera, state.viewport, state.focusId, visibleItems]);
  const drawnIds = useMemo(() => drawn === visibleItems ? null : new Set(drawn.map((item) => item.id)), [drawn, visibleItems]);
  const marks = useMemo(() => layoutLabels(camera.zoom, visibleItems, arrangement.artboards, beads, stubs, links),
    [camera.zoom, visibleItems, arrangement.artboards, beads, stubs, links]);
  const memberships = useMemo(() => new Map(beads.map((item) => [item.placement.id, item.beads.map(beadName).join('; ')])), [beads]);

  const position = renaming && labelPosition(renaming, camera.zoom, marks.captions, focus);
  const clearTaps = () => {
    lastPress.current = null;
    lastTap.current = null;
  };

  const startRename = (id: NodeId | null) => {
    const node = id ? nodes.get(id) : null;
    if (!node || node.locked || state.readOnly || renaming || connect?.armed || connect?.from || ('hidden' in node && node.hidden)) return;
    clearTaps();
    const live = settle() ?? camera;
    dispatch({ type: 'select', ids: [node.id] });
    if (node.id !== state.focusId) dispatch({ type: 'focus', id: node.id });
    // Reframing a visible, highly zoomed card at its top-left would move the caption out from under the pointer.
    const visible = 'ref' in node && intersects(node.frame, visibleWorld(live, state.viewport));
    dispatch({ type: 'camera', camera: visible ? live : ensureVisible(live, state.viewport, node.frame, 42) });
    setRenameId(node.id);
  };

  // After a real drag ends, the frames of what moved settle once more so the move reads as finished.
  const moving = state.gesture?.kind === 'move';
  const [dropped, setDropped] = useState<{ readonly tick: number; readonly ids: readonly string[] }>({ tick: 0, ids: [] });
  const drag = useRef<{ ids: readonly string[]; moved: boolean } | null>(null);
  useEffect(() => {
    if (state.gesture?.kind === 'move') {
      drag.current = { ids: state.gesture.ids, moved: (drag.current?.moved ?? false) || state.preview !== null };
      return;
    }
    const finished = drag.current;
    drag.current = null;
    if (finished?.moved) setDropped((current) => ({ tick: current.tick + 1, ids: finished.ids }));
  }, [state.gesture, state.preview]);

  const point = (event: { clientX: number; clientY: number }) => {
    const bounds = root.current!.getBoundingClientRect();
    return { x: event.clientX - bounds.left, y: event.clientY - bounds.top };
  };

  const motion = (event: ReactPointerEvent) => ({
    point: point(event), noSnap: platform === 'mac' ? event.metaKey : event.ctrlKey, proportional: event.shiftKey,
  });

  const editLink = (id: string | null) => {
    if (!onEditLink || !id || state.readOnly || state.gesture) return false;
    const item = links.find((entry) => entry.link.id === id);
    if (!item?.link.flow || item.connection) return false;
    onEditLink(item);
    return true;
  };

  const selectLink = (id: string | null) => {
    onSelectLink?.(id);
    dispatch({ type: 'select', ids: [] });
    root.current?.focus({ preventScroll: true });
  };

  const revealMark = (point: Point) => {
    // Keep an on-screen pointer target still between press and release.
    const position = worldToScreen(camera, point);
    if (position.x >= 0 && position.x <= state.viewport.width && position.y >= 0 && position.y <= state.viewport.height) return;
    const next = ensureVisible(camera, state.viewport, { ...point, width: 0, height: 0 });
    dispatch({ type: 'camera', camera: next });
  };

  const trackPress = (event: ReactPointerEvent) => {
    const press = lastPress.current;
    if (press && (hasModifier(event) || Math.hypot(event.clientX - press.x, event.clientY - press.y) >= DRAG_THRESHOLD_PX)) clearTaps();
    return lastPress.current;
  };

  const onPointerDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (event.button !== 0 && event.button !== 1) return;
    lastPress.current = null;
    if (pointer.current !== null && pointer.current !== event.pointerId) { lastTap.current = null; return; }
    // Native blur follows pointerdown, but the reducer rejects edits once the next gesture has begun.
    if (renaming) event.currentTarget.querySelector<HTMLInputElement>('.hq-canvas-rename input')?.blur();
    const hit = (event.target as HTMLElement).closest<HTMLElement>('[data-node-id], [data-label-for]');
    const target = (hit?.dataset.nodeId ?? hit?.dataset.labelFor ?? null) as NodeId | null;
    const pan = event.button === 1 || spaceHeld.current;
    const canRename = target !== null && !pan && !hasModifier(event) && !connect?.armed && !connect?.from;
    if (event.pointerType !== 'touch' || !canRename) lastTap.current = null;
    if (!pan && !target && connect?.from) { connect.onCancel(); return; }
    if (spaceHeld.current) spacePanned.current = true;
    const handle = RESIZE_HANDLES.find((name) => name === (event.target as HTMLElement).dataset.resizeHandle);
    const selectedId = state.selection[0];
    if (handle && selectedId && !pan) {
      event.preventDefault();
      pointer.current = event.pointerId;
      event.currentTarget.setPointerCapture(event.pointerId);
      settleCamera();
      dispatch({ type: 'resize-start', id: selectedId, handle, point: point(event) });
      return;
    }
    // With the connect tool on (or Alt held), pressing a card that can link starts a link rather than a drag.
    if (connect !== undefined && !pan && event.button === 0 && target !== null && connect.onPointerStart(target, event.altKey)) {
      settleCamera();
      pointer.current = event.pointerId;
      event.currentTarget.setPointerCapture(event.pointerId);
      linkingPointer.current = true;
      root.current?.focus({ preventScroll: true });
      return;
    }
    // A link is selected on its own: nothing else is, so the one inspector shows one thing.
    const linkHit = target === null && !pan && event.button === 0 ? (event.target as Element).closest?.('[data-link-id]') ?? null : null;
    if (linkHit) {
      event.preventDefault();
      selectLink(linkHit.getAttribute('data-link-id'));
      return;
    }
    if (!pan) onSelectLink?.(null);
    if (canRename) {
      lastPress.current = { id: target, x: event.clientX, y: event.clientY };
      // A compatibility mousedown after the second touch could blur the newly focused input.
      if (lastTap.current?.id === target && event.timeStamp - lastTap.current.time < DOUBLE_TAP_MS) event.preventDefault();
    }
    pointer.current = event.pointerId;
    event.currentTarget.setPointerCapture(event.pointerId);
    if (pan) event.preventDefault();
    if (!pan && target === null) root.current?.focus({ preventScroll: true });
    settleCamera();
    dispatch({ type: 'pointer-down', point: point(event), target, pan, modified: hasModifier(event),
      toggle: event.shiftKey || (platform === 'mac' ? event.metaKey : event.ctrlKey),
      ...(hit === event.target && hit?.classList.contains('hq-canvas-artboard') ? { interior: true } : {}) });
  };

  const cancelPointer = (event: ReactPointerEvent) => {
    if (pointer.current !== event.pointerId) return;
    clearTaps();
    pointer.current = null;
    if (linkingPointer.current) { linkingPointer.current = false; connect?.onCancel(); return; }
    dispatch({ type: 'pointer-cancel' });
  };

  const selected = useMemo(() => new Set<string>(state.selection), [state.selection]);
  const settledIds = useMemo(() => new Set(dropped.ids), [dropped.ids]);
  const draggingIds = new Set<string>(state.gesture?.kind === 'move' ? state.gesture.ids : []);
  const marquee = state.gesture?.kind === 'marquee' ? state.gesture : null;
  // Show only major grid points when zoomed out. Snapping still uses the saved interval.
  const gridStep = arrangement.grid.size * Math.max(1, Math.ceil(18 / (arrangement.grid.size * camera.zoom)));
  const showGrid = camera.zoom >= 0.08;
  const snapping = moving && arrangement.grid.snap && !noSnap.current;

  return <div
    ref={root}
    className="hq-canvas"
    tabIndex={state.focusId === null ? 0 : -1}
    role="application"
    aria-roledescription="canvas"
    aria-label={`${label}${state.readOnly ? ' (read-only)' : ''}`}
    data-gesture={state.gesture?.kind ?? undefined}
    data-connect={connect === undefined ? undefined : connect.from !== null ? 'linking' : connect.armed ? 'armed' : undefined}
    data-grid={showGrid ? 'on' : 'off'}
    data-snap={snapping || undefined}
    style={cameraStyle(camera, { '--hq-canvas-grid': String(gridStep) })}
    onPointerDown={onPointerDown}
    onDoubleClick={(event) => {
      if (event.button !== 0 || connect?.from || state.gesture || pointer.current !== null) return;
      const link = (event.target as Element).closest('[data-link-id]');
      if (link) { editLink(link.getAttribute('data-link-id')); return; }
      if (connect?.armed || hasModifier(event)) return;
      const hit = (event.target as Element).closest<HTMLElement>('[data-node-id], [data-label-for]');
      // Pointer capture can retarget a click to the surface, so retain the original pressed frame.
      const id = (hit?.dataset.nodeId ?? hit?.dataset.labelFor) as NodeId | undefined;
      startRename(id ?? (event.target === root.current ? lastPress.current?.id ?? null : null));
    }}
    onPointerMove={(event) => {
      if (pointer.current !== event.pointerId) return;
      trackPress(event);
      if (linkingPointer.current) { connect?.onPointerMove(screenToWorld(stateRef.current.camera, point(event))); return; }
      if (!stateRef.current.gesture) return;
      const move = motion(event);
      noSnap.current = move.noSnap;
      dispatch({ type: 'pointer-move', ...move });
    }}
    onPointerUp={(event) => {
      if (pointer.current !== event.pointerId) return;
      pointer.current = null;
      if (linkingPointer.current) { linkingPointer.current = false; connect?.onPointerEnd(screenToWorld(stateRef.current.camera, point(event))); return; }
      dispatch(stateRef.current.gesture?.kind === 'press'
        ? { type: 'pointer-up', ...motion(event), modified: hasModifier(event) }
        : { type: 'pointer-up' });
      const press = trackPress(event);
      // Touch devices do not consistently synthesize dblclick. Only pair taps on the same stationary target.
      if (press && event.pointerType === 'touch') {
        const previous = lastTap.current;
        if (previous?.id === press.id && event.timeStamp - previous.time < DOUBLE_TAP_MS
          && Math.hypot(press.x - previous.x, press.y - previous.y) <= DOUBLE_TAP_RADIUS_PX) {
          lastTap.current = null;
          startRename(press.id);
        } else lastTap.current = { ...press, time: event.timeStamp };
      }
    }}
    onPointerCancel={cancelPointer}
    onLostPointerCapture={cancelPointer}
    onFocus={(event) => {
      if (event.target === root.current) { if (stateRef.current.focusId !== null) dispatch({ type: 'focus', id: null }); return; }
      const id = (event.target as HTMLElement).dataset.nodeId as NodeId | undefined;
      if (id && id !== stateRef.current.focusId) dispatch({ type: 'focus', id });
    }}
    onKeyDown={(event) => {
      if (event.nativeEvent.isComposing || event.target instanceof HTMLInputElement || event.target instanceof HTMLTextAreaElement) return;
      if (connect?.onKey({ key: event.key, shiftKey: event.shiftKey, altKey: event.altKey, ctrlKey: event.ctrlKey, metaKey: event.metaKey })) { event.preventDefault(); return; }
      if (event.key === 'Enter' && !event.repeat && !event.ctrlKey && !event.metaKey && !event.altKey && !event.shiftKey && editLink(selectedLinkId)) {
        event.preventDefault(); return;
      }
      if (event.key === 'F2' && state.selection.length === 1 && !state.gesture && pointer.current === null) {
        event.preventDefault();
        startRename(state.selection[0]!);
        return;
      }
      if (event.key === ' ' && !event.shiftKey && !event.metaKey && !event.altKey && !event.ctrlKey) {
        event.preventDefault();
        if (!event.repeat) { spaceHeld.current = true; spacePanned.current = false; }
        return;
      }
      if (event.key === 'Escape' && selectedLinkId !== null) { event.preventDefault(); onSelectLink?.(null); return; }
      const input = { key: event.key, code: event.code, shiftKey: event.shiftKey, altKey: event.altKey, ctrlKey: event.ctrlKey, metaKey: event.metaKey };
      if (!handlesKey(stateRef.current, input, platform)) {
        if (event.key === ' ') event.preventDefault();
        return;
      }
      event.preventDefault();
      // Zoom, fit and focus steps ease from where the camera is; every other key (panning, nudging) acts on what is shown.
      const command = keyCommand(input, platform, stateRef.current.selection.length > 0);
      if (command && command.kind !== 'zoom-step' && command.kind !== 'zoom-reset' && command.kind !== 'fit' && command.kind !== 'focus-step') settleCamera();
      dispatch({ type: 'key', input, platform });
    }}
    onKeyUp={(event) => {
      if (event.key !== ' ' || !spaceHeld.current) return;
      spaceHeld.current = false;
      if (!spacePanned.current) dispatch({ type: 'key', input: { key: ' ', code: 'Space', shiftKey: false, ctrlKey: false, altKey: false, metaKey: false }, platform });
    }}
    onBlur={() => { spaceHeld.current = false; }}
  >
    <div className="hq-canvas-world">
      {links.length + stubs.length > 0 && <LinkLayer links={links} stubs={stubs} pills={marks.pills} selectedId={selectedLinkId} focus={focus?.flow ?? null} />}
      {arrangement.artboards.map((board) => <div
        key={board.id} className="hq-canvas-artboard" data-node-id={board.id} data-selected={selected.has(board.id) || undefined}
        data-renaming={board.id === renameId || undefined}
        role="group" aria-label={`Artboard ${board.name}`} tabIndex={state.focusId === board.id ? 0 : -1}
        title={board.name} style={px(board.frame)}>{marks.titles.has(board.id) && <span className="hq-canvas-artboard-name"
          style={{ maxWidth: marks.titles.get(board.id)! / camera.zoom }}>{board.name}</span>}</div>)}
      {drawn.map((item) => <ItemShell key={item.id} enter={animate && visibleItems.length <= 80} item={item} selected={selected.has(item.id)} dragging={draggingIds.has(item.id)}
        registry={registry} registryVersion={registryVersion} renderers={renderers}
        detail={cardDetail(item.frame, camera.zoom)} caption={marks.captions.has(item.id)} narrow={item.frame.width * camera.zoom < 176}
        membership={memberships.get(item.id)} editing={item.id === renameId}
        tabIndex={state.focusId === item.id ? 0 : -1} outside={focus !== undefined && !focus.inside.has(item.id)} />)}
      {connect !== undefined && connect.from !== null && <ConnectLayer view={connect} items={visibleItems} />}
      {beads.map((item) => marks.steps.has(item.placement.id) && <BeadRow key={item.placement.id} item={item} zoom={camera.zoom} focus={focus?.flow} />)}
      {stubs.map((stub) => <StubPill key={stub.id} stub={stub} pill={marks.pills.get(stub.id)} reveal={revealMark} />)}
      {links.map(({ link, mid, connection }) => {
        const width = marks.labels.get(link.id);
        const name = `${connection ? 'Board only' : link.group ?? 'Saved flow'} · ${link.label}`;
        return <button type="button" key={link.id} className="hq-canvas-link-label" data-link-id={link.id}
          data-kind={link.kind} data-folded={!width || undefined} data-selected={link.id === selectedLinkId || undefined}
          data-dim={focus !== undefined && link.flow !== focus.flow ? true : undefined} data-link-scope={connection ? 'board' : 'flow'}
          aria-label={name} aria-pressed={link.id === selectedLinkId} title={onEditLink && link.flow ? `${name} · Double-click to edit hotspot` : name}
          style={{ left: mid.x, top: mid.y, maxWidth: width ? width / camera.zoom : undefined }}
          onFocus={() => revealMark(mid)}
          onKeyDown={(event) => { if (event.key !== 'Escape') event.stopPropagation(); }}
          onClick={(event) => { if (!event.detail) selectLink(link.id); }}>
          {width && <>{link.step !== undefined && <b>{link.step}</b>}<span>{connection && 'Board · '}{link.label}</span></>}
        </button>;
      })}
    </div>
    <div className="hq-canvas-overlay" aria-hidden="true">
      {state.selection.map((id) => {
        const node = nodes.get(id);
        const settling = settledIds.has(id);
        if (!node || ('hidden' in node && (node.hidden || (drawnIds && !drawnIds.has(node.id))))) return null;
        const canResize = state.selection.length === 1 && !state.readOnly && !node.locked && !moving && !renaming && !connect?.armed && !connect?.from;
        return <div key={settling ? `${id}:${dropped.tick}` : id} className="hq-canvas-selection" data-appear={settling ? 'settle' : 'select'}
          data-dragging={draggingIds.has(id) || undefined} style={frameVars(node.frame)}>
          {canResize && RESIZE_HANDLES.map((handle) => <i key={handle} data-resize-handle={handle} />)}
        </div>;
      })}
      {state.guides.map((guide, index) => {
        const start = worldToScreen(camera, guide.axis === 'x' ? { x: guide.at, y: guide.from } : { x: guide.from, y: guide.at });
        const end = worldToScreen(camera, guide.axis === 'x' ? { x: guide.at, y: guide.to } : { x: guide.to, y: guide.at });
        return <div key={index} className="hq-canvas-guide" data-axis={guide.axis}
          style={guide.axis === 'x' ? { left: start.x, top: start.y, height: end.y - start.y } : { left: start.x, top: start.y, width: end.x - start.x }} />;
      })}
      {marquee && <div className="hq-canvas-marquee" style={px(screenRect(state, {
        x: Math.min(marquee.origin.x, marquee.current.x), y: Math.min(marquee.origin.y, marquee.current.y),
        width: Math.abs(marquee.current.x - marquee.origin.x), height: Math.abs(marquee.current.y - marquee.origin.y),
      }))} />}
    </div>
    {renaming && position && <div className="hq-canvas-rename" data-rename-at={position}
      style={px(labelEditorRect(state, renaming.frame, position))}>
      <LabelInput key={renaming.id} inline label={'ref' in renaming ? 'Rename frame' : 'Rename artboard'}
        value={'ref' in renaming ? nodeLabel(registry.describe(renaming.ref), renaming) : renaming.name} allowEmpty={'ref' in renaming}
        onCommit={(name) => dispatch({ type: 'edit', edit: { kind: 'rename', id: renaming.id, name } })}
        onFinish={(restore) => {
          restoreAfterRename.current = restore ? renaming.id : null;
          setRenameId(null);
        }} />
    </div>}
  </div>;
}

/** One placed item. `enter` is read once, when the item first mounts, so it never replays on later renders. */
const ItemShell = memo(function ItemShell({ item, selected, dragging, tabIndex, enter, outside, registry, registryVersion, renderers, detail, caption, narrow, membership, editing }: {
  item: Placement; selected: boolean; dragging: boolean; tabIndex: 0 | -1; enter: boolean; outside: boolean;
  registry: ProviderRegistry; registryVersion: number; renderers: Readonly<Record<string, CanvasItemRenderer>>;
  detail: ReturnType<typeof cardDetail>; caption: boolean; narrow: boolean; membership?: string; editing: boolean;
}) {
  const [entering] = useState(enter);
  const description = useMemo(() => registry.describe(item.ref), [registry, registryVersion, item.ref]);
  const label = nodeLabel(description, item);
  const short = narrow && !item.label && description.status === 'ready' && description.descriptor.kind === 'view-version'
    ? label.split(' · ')[0] : label;
  return <>
    {caption && !outside && !editing && <span className="hq-canvas-small-label" aria-hidden="true" title={label} data-label-for={item.id} data-selected={selected || undefined}
      style={{ left: item.frame.x, top: item.frame.y + item.frame.height, width: item.frame.width }}>{short}</span>}
    <div className={entering ? 'hq-canvas-item hq-canvas-land' : 'hq-canvas-item'} data-node-id={item.id} data-selected={selected || undefined}
      data-renaming={editing || undefined}
      data-locked={item.locked || undefined} data-dragging={dragging || undefined} data-outside={outside || undefined} role="button" aria-pressed={selected}
      aria-label={label} aria-description={membership} title={membership ? `${label} · ${membership}` : label} tabIndex={tabIndex} style={px(item.frame)}>
      {outside ? <div className="hq-canvas-outline-card"><span>{detail === 'full' ? label : short}</span></div>
        : <ItemContent placement={item} description={description} renderers={renderers} title={label} compact={detail !== 'full'} tiny={detail === 'tiny'} />}
    </div>
  </>;
});
