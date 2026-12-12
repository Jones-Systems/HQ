import type { ArtboardId, Camera, CanvasArrangement, CanvasItemId, CanvasItemRef, GridSettings, NodeId, Point, Rect, Size } from './contract.ts';
import {
  MIN_NODE_SIZE, addArtboard, addPlacement, addPlacements, alignNodes, allBounds, distributeNodes, findNode, groupItems, moveNodes, nodeFrame, readingOrder, removeNodes,
  renameArtboard, renameNode, reorderNodes, selectionBounds, setConnection, setFrame, setGrid, setHidden, setLocked,
  type Alignment, type NewPlacement, type ZOrder,
} from './arrangement.ts';
import { duplicateNodes, type Copies } from './copies.ts';
import { DEFAULT_CAMERA, clampZoom, ensureVisible, fitRect, intersects, panBy, rectFromPoints, screenToWorld, zoomAt, zoomTo } from './geometry.ts';
import { canRedo, canUndo, commit, createHistory, redo, undo, type History } from './history.ts';
import { ZOOM_STEP, keyCommand, normalizeWheel, type KeyInput, type Platform, type WheelInput } from './input.ts';
import { snapMove, snapResize, type ResizeHandle, type SnapGuide } from './snap.ts';

/** Edits that change the persisted arrangement. Each committed edit is one undo step. */
export type ArrangementEdit =
  | { readonly kind: 'add-placement'; readonly id: CanvasItemId; readonly ref: CanvasItemRef; readonly frame: Rect }
  | { readonly kind: 'add-placements'; readonly placements: readonly NewPlacement[] }
  | { readonly kind: 'duplicate'; readonly copies: Copies }
  | { readonly kind: 'group'; readonly ids: readonly NodeId[]; readonly id: ArtboardId; readonly name: string }
  | { readonly kind: 'ungroup'; readonly id: ArtboardId }
  | { readonly kind: 'rename'; readonly id: NodeId; readonly name: string }
  | { readonly kind: 'connection'; readonly from: CanvasItemId; readonly to: CanvasItemId; readonly label: string | null }
  | { readonly kind: 'add-artboard'; readonly id: ArtboardId; readonly name: string; readonly frame: Rect }
  | { readonly kind: 'remove'; readonly ids: readonly string[] }
  | { readonly kind: 'move'; readonly ids: readonly string[]; readonly dx: number; readonly dy: number }
  | { readonly kind: 'set-frame'; readonly id: string; readonly frame: Partial<Rect> }
  | { readonly kind: 'align'; readonly ids: readonly string[]; readonly alignment: Alignment }
  | { readonly kind: 'distribute'; readonly ids: readonly string[]; readonly axis: 'horizontal' | 'vertical'; readonly spacing?: number }
  | { readonly kind: 'reorder'; readonly ids: readonly string[]; readonly order: ZOrder }
  | { readonly kind: 'lock'; readonly ids: readonly string[]; readonly locked: boolean }
  | { readonly kind: 'hide'; readonly ids: readonly string[]; readonly hidden: boolean }
  | { readonly kind: 'rename-artboard'; readonly id: string; readonly name: string }
  | { readonly kind: 'grid'; readonly grid: Partial<GridSettings> };

export function applyEdit(arrangement: CanvasArrangement, edit: ArrangementEdit): CanvasArrangement {
  switch (edit.kind) {
    case 'add-placement': return addPlacement(arrangement, edit);
    case 'add-placements': return addPlacements(arrangement, edit.placements);
    case 'duplicate': return duplicateNodes(arrangement, edit.copies);
    case 'group': return groupItems(arrangement, edit.ids, edit.id, edit.name);
    case 'ungroup': return removeNodes(arrangement, [edit.id]);
    case 'rename': return renameNode(arrangement, edit.id, edit.name);
    case 'connection': return setConnection(arrangement, edit.from, edit.to, edit.label);
    case 'add-artboard': return addArtboard(arrangement, edit);
    case 'remove': return removeNodes(arrangement, edit.ids);
    case 'move': return moveNodes(arrangement, edit.ids, edit.dx, edit.dy);
    case 'set-frame': return setFrame(arrangement, edit.id, edit.frame);
    case 'align': return alignNodes(arrangement, edit.ids, edit.alignment);
    case 'distribute': return distributeNodes(arrangement, edit.ids, edit.axis, edit.spacing);
    case 'reorder': return reorderNodes(arrangement, edit.ids, edit.order);
    case 'lock': return setLocked(arrangement, edit.ids, edit.locked);
    case 'hide': return setHidden(arrangement, edit.ids, edit.hidden);
    case 'rename-artboard': return renameArtboard(arrangement, edit.id, edit.name);
    case 'grid': return setGrid(arrangement, edit.grid);
  }
}

interface MoveStart {
  readonly ids: readonly string[];
  readonly origin: Point;
  readonly start: Point;
}

export type Gesture =
  | { readonly kind: 'resize'; readonly id: NodeId; readonly handle: ResizeHandle; readonly frame: Rect; readonly origin: Point; readonly start: Point }
  | (MoveStart & { readonly kind: 'press'; readonly target: NodeId; readonly movable: boolean })
  | (MoveStart & { readonly kind: 'move' })
  | { readonly kind: 'marquee'; readonly origin: Point; readonly current: Point; readonly additive: boolean; readonly base: readonly NodeId[] }
  | { readonly kind: 'pan'; readonly last: Point };

export interface CanvasState {
  readonly history: History<CanvasArrangement>;
  /** Flow edits use the logical depth, even after old snapshots fall off the bounded undo stack. */
  readonly editDepth: number;
  /** Increments on new edits only, so a new branch can invalidate pending flow redos. */
  readonly editSequence: number;
  /** Uncommitted arrangement shown during a drag; committed once on pointer up. */
  readonly preview: CanvasArrangement | null;
  readonly camera: Camera;
  /** Keep a fitted view centered when the available stage changes. Any direct camera move releases it. */
  readonly fitTarget: 'all' | 'selection' | null;
  /** Viewport size in CSS pixels. */
  readonly viewport: Size;
  readonly selection: readonly NodeId[];
  /** Node holding keyboard focus inside the canvas, or `null` for the canvas surface. */
  readonly focusId: NodeId | null;
  readonly gesture: Gesture | null;
  readonly guides: readonly SnapGuide[];
  /** Loaded from a record that cannot be edited safely (future schema, invalid, mismatch). */
  readonly readOnly: boolean;
  /**
   * Counts camera moves the view eases: zoom buttons and presets, fit, keyboard zoom and focus reveal. Wheel, pinch,
   * pan and drag never change it, so they stay direct. View state only; it is not part of the record or of history.
   */
  readonly cameraEase: number;
}

interface PointerMotion {
  readonly point: Point;
  readonly noSnap?: boolean;
  readonly proportional?: boolean;
}

export type CanvasAction =
  | { readonly type: 'load'; readonly arrangement: CanvasArrangement; readonly readOnly?: boolean }
  | { readonly type: 'edit'; readonly edit: ArrangementEdit }
  | { readonly type: 'undo' }
  | { readonly type: 'redo' }
  | { readonly type: 'clear-redo' }
  | { readonly type: 'viewport'; readonly size: Size }
  | { readonly type: 'camera'; readonly camera: Camera }
  | { readonly type: 'pan'; readonly dx: number; readonly dy: number }
  | { readonly type: 'zoom-at'; readonly anchor: Point; readonly factor: number; readonly ease?: boolean }
  | { readonly type: 'zoom-to'; readonly zoom: number; readonly anchor?: Point; readonly ease?: boolean }
  | { readonly type: 'fit'; readonly target: 'all' | 'selection'; readonly ease?: boolean }
  | { readonly type: 'wheel'; readonly input: WheelInput; readonly anchor: Point }
  | { readonly type: 'key'; readonly input: KeyInput; readonly platform: Platform }
  | { readonly type: 'pointer-down'; readonly point: Point; readonly target: NodeId | null; readonly toggle: boolean; readonly pan: boolean; readonly interior?: boolean; readonly modified?: boolean }
  | { readonly type: 'resize-start'; readonly point: Point; readonly id: NodeId; readonly handle: ResizeHandle }
  | ({ readonly type: 'pointer-move' } & PointerMotion)
  | ({ readonly type: 'pointer-up'; readonly modified?: boolean } & Partial<PointerMotion>)
  | { readonly type: 'pointer-cancel' }
  | { readonly type: 'select'; readonly ids: readonly NodeId[]; readonly mode?: 'replace' | 'toggle' | 'add' }
  | { readonly type: 'focus'; readonly id: NodeId | null }
  | { readonly type: 'restore-session'; readonly session: CanvasSession };

/** Screen distance a pointer must travel before a press on an item becomes a move. */
export const DRAG_THRESHOLD_PX = 3;
export const DEFAULT_VIEWPORT: Size = { width: 1024, height: 768 };

export function createCanvasState(arrangement: CanvasArrangement, options: { readonly readOnly?: boolean; readonly viewport?: Size; readonly camera?: Camera } = {}): CanvasState {
  return {
    history: createHistory(arrangement), editDepth: 0, editSequence: 0, preview: null, camera: options.camera ?? DEFAULT_CAMERA, fitTarget: null,
    viewport: options.viewport ?? DEFAULT_VIEWPORT, selection: [], focusId: null, gesture: null, guides: [],
    readOnly: options.readOnly ?? false, cameraEase: 0,
  };
}

/** The arrangement to render: the drag preview when one is active, else the committed record. */
export const visibleArrangement = (state: CanvasState): CanvasArrangement => state.preview ?? state.history.present;
export const committedArrangement = (state: CanvasState): CanvasArrangement => state.history.present;
export const undoAvailable = (state: CanvasState): boolean => !state.readOnly && state.gesture === null && canUndo(state.history);
export const redoAvailable = (state: CanvasState): boolean => !state.readOnly && state.gesture === null && canRedo(state.history);

function present(arrangement: CanvasArrangement, ids: readonly NodeId[]): readonly NodeId[] {
  if (!ids.length) return ids;
  if (ids.length === 1) return findNode(arrangement, ids[0]!) ? ids : [];
  const available = new Set([...arrangement.items, ...arrangement.artboards].map((node) => node.id));
  return ids.filter((id) => available.has(id));
}

function withArrangement(state: CanvasState, history: History<CanvasArrangement>, direction: 'edit' | 'undo' | 'redo' = 'edit'): CanvasState {
  if (history === state.history) return state;
  const arrangement = history.present;
  const focused = state.focusId && findNode(arrangement, state.focusId);
  const focusId = focused && (focused.kind === 'artboard' || !focused.node.hidden) ? focused.node.id : null;
  return {
    ...state, history, selection: present(arrangement, state.selection), focusId, fitTarget: null,
    editDepth: state.editDepth + (direction === 'undo' ? -1 : 1),
    editSequence: state.editSequence + (direction === 'edit' ? 1 : 0),
  };
}

function edit(state: CanvasState, change: ArrangementEdit): CanvasState {
  if (state.readOnly || state.gesture) return state;
  const next = withArrangement(state, commit(state.history, applyEdit(state.history.present, change)));
  if (next === state) return state;
  let selection: readonly NodeId[];
  switch (change.kind) {
    case 'add-placements': selection = change.placements.map((placement) => placement.id); break;
    case 'duplicate': selection = change.copies.selection; break;
    case 'group': selection = [change.id]; break;
    case 'ungroup': selection = state.history.present.items.filter((item) => item.artboardId === change.id && !item.hidden).map((item) => item.id); break;
    case 'add-placement':
    case 'add-artboard': selection = [change.id]; break;
    default: return next;
  }
  const selected = { ...next, selection, focusId: selection[0] ?? null };
  if (change.kind === 'ungroup') return selected;
  const bounds = selectionBounds(next.history.present, selection);
  if (!bounds) return selected;
  if (change.kind === 'add-placements' || bounds.width * next.camera.zoom > next.viewport.width - 80
    || bounds.height * next.camera.zoom > next.viewport.height - 80) return fit(selected, 'selection', true);
  return setCamera(selected, ensureVisible(next.camera, next.viewport, bounds, 40), true);
}

function center(state: CanvasState): Point {
  return { x: state.viewport.width / 2, y: state.viewport.height / 2 };
}

function setCamera(state: CanvasState, camera: Camera, ease = false): CanvasState {
  if (camera.x === state.camera.x && camera.y === state.camera.y && camera.zoom === state.camera.zoom) return state;
  return { ...state, camera, fitTarget: null, cameraEase: ease ? state.cameraEase + 1 : state.cameraEase };
}

function fit(state: CanvasState, target: 'all' | 'selection', ease: boolean): CanvasState {
  const arrangement = visibleArrangement(state);
  const bounds = target === 'selection' ? selectionBounds(arrangement, state.selection) : allBounds(arrangement);
  if (!bounds) return state;
  const next = setCamera(state, fitRect(bounds, state.viewport, 48, target === 'selection' ? 4 : 1), ease);
  return next.fitTarget === target ? next : { ...next, fitTarget: target };
}

function focus(state: CanvasState, id: NodeId | null): CanvasState {
  if (id === null) return state.focusId === null ? state : { ...state, focusId: null };
  const found = findNode(visibleArrangement(state), id);
  if (!found || (found.kind === 'item' && found.node.hidden)) return state;
  return { ...setCamera(state, ensureVisible(state.camera, state.viewport, found.node.frame), true), focusId: id };
}

function select(state: CanvasState, ids: readonly NodeId[], mode: 'replace' | 'toggle' | 'add'): CanvasState {
  const valid = present(visibleArrangement(state), ids);
  let selection: readonly NodeId[];
  if (mode === 'replace') selection = [...new Set(valid)];
  else if (mode === 'add') selection = [...new Set([...state.selection, ...valid])];
  else {
    const toggled = new Set(state.selection);
    for (const id of valid) if (toggled.has(id)) toggled.delete(id); else toggled.add(id);
    selection = [...toggled];
  }
  if (selection.length === state.selection.length && selection.every((id, index) => id === state.selection[index])) return state;
  return { ...state, selection, fitTarget: state.fitTarget === 'selection' ? null : state.fitTarget };
}

/** Next focus target in reading order, or `null` when focus should leave the canvas. */
export function nextFocus(state: CanvasState, direction: 1 | -1): NodeId | null {
  const order = readingOrder(visibleArrangement(state));
  if (order.length === 0) return null;
  if (state.focusId === null) return direction === 1 ? order[0]! : null;
  const index = order.indexOf(state.focusId);
  const next = index + direction;
  return index === -1 ? order[0]! : next >= 0 && next < order.length ? order[next]! : null;
}

/** Grows or shrinks the one selected item from its top-left corner, never below the smallest size. A group is left alone. */
function resizeSelected(state: CanvasState, dw: number, dh: number): CanvasState {
  const [id] = state.selection;
  if (state.selection.length !== 1 || id === undefined) return state;
  const frame = nodeFrame(state.history.present, id);
  if (frame === null) return state;
  return edit(state, { kind: 'set-frame', id, frame: { width: Math.max(MIN_NODE_SIZE, frame.width + dw), height: Math.max(MIN_NODE_SIZE, frame.height + dh) } });
}

function key(state: CanvasState, input: KeyInput, platform: Platform): CanvasState {
  const command = keyCommand(input, platform, state.selection.length > 0);
  if (!command) return state;
  switch (command.kind) {
    case 'pan': return setCamera(state, panBy(state.camera, command.dx, command.dy));
    case 'nudge': return edit(state, { kind: 'move', ids: state.selection, dx: command.dx, dy: command.dy });
    case 'resize': return resizeSelected(state, command.dw, command.dh);
    case 'zoom-step': return setCamera(state, zoomAt(state.camera, center(state), command.direction === 1 ? ZOOM_STEP : 1 / ZOOM_STEP), true);
    case 'zoom-reset': return setCamera(state, zoomTo(state.camera, center(state), 1), true);
    case 'fit': return fit(state, command.target, true);
    case 'focus-step': {
      const next = nextFocus(state, command.direction);
      return next === null ? state : focus(state, next);
    }
    case 'activate': return state.focusId ? select(state, [state.focusId], command.toggle ? 'toggle' : 'replace') : state;
    case 'escape':
      if (state.gesture) return cancelGesture(state);
      return state.selection.length > 0 ? select(state, [], 'replace') : state;
    case 'select-all': return select(state, readingOrder(visibleArrangement(state)), 'replace');
    case 'remove': return edit(state, { kind: 'remove', ids: state.selection });
    case 'undo': return reduceCanvas(state, { type: 'undo' });
    case 'redo': return reduceCanvas(state, { type: 'redo' });
    case 'reorder': return edit(state, { kind: 'reorder', ids: state.selection, order: command.order });
  }
}

/** Whether `keyCommand` would handle this key, so the view can prevent the browser default. */
export function handlesKey(state: CanvasState, input: KeyInput, platform: Platform): boolean {
  const command = keyCommand(input, platform, state.selection.length > 0);
  if (!command) return false;
  if (command.kind === 'focus-step') return nextFocus(state, command.direction) !== null;
  return true;
}

function cancelGesture(state: CanvasState): CanvasState {
  if (!state.gesture) return state;
  if (state.gesture.kind === 'marquee') return { ...state, gesture: null, guides: [], selection: state.gesture.base };
  return { ...state, gesture: null, preview: null, guides: [] };
}

function pointerDown(state: CanvasState, action: Extract<CanvasAction, { type: 'pointer-down' }>): CanvasState {
  const base = cancelGesture(state);
  if (action.pan) return { ...base, gesture: { kind: 'pan', last: action.point } };
  const origin = screenToWorld(base.camera, action.point);
  if (action.target === null) {
    return {
      ...base, focusId: null, fitTarget: null,
      selection: action.toggle ? base.selection : [],
      gesture: { kind: 'marquee', origin, current: origin, additive: action.toggle, base: base.selection },
    };
  }
  const alreadySelected = base.selection.includes(action.target);
  const selected = action.toggle ? select(base, [action.target], 'toggle')
    : alreadySelected ? base : select(base, [action.target], 'replace');
  const next = { ...selected, focusId: action.target };
  // A press in an artboard selects it. Drag its empty interior to box-select children, or its title to carry the group.
  if (action.interior && (!alreadySelected || action.toggle)) {
    return { ...next, gesture: { kind: 'marquee', origin, current: origin, additive: action.toggle, base: base.selection } };
  }
  if (!next.selection.includes(action.target)) return next;
  const movable = !base.readOnly && !findNode(base.history.present, action.target)?.node.locked;
  const moveStart = { ids: next.selection, origin, start: action.point };
  if (!action.toggle && !action.modified && alreadySelected && next.selection.length > 1) {
    return { ...next, gesture: { kind: 'press', ...moveStart, target: action.target, movable } };
  }
  return movable ? { ...next, gesture: { kind: 'move', ...moveStart } } : next;
}

function pointerMove(state: CanvasState, { point, noSnap = false, proportional = false }: PointerMotion): CanvasState {
  const gesture = state.gesture;
  if (!gesture) return state;
  if (gesture.kind === 'pan') {
    return { ...setCamera(state, panBy(state.camera, gesture.last.x - point.x, gesture.last.y - point.y)), gesture: { kind: 'pan', last: point } };
  }
  const world = screenToWorld(state.camera, point);
  if (gesture.kind === 'marquee') {
    if (gesture.current === gesture.origin && Math.hypot(world.x - gesture.origin.x, world.y - gesture.origin.y) * state.camera.zoom < DRAG_THRESHOLD_PX) return state;
    const area = rectFromPoints(gesture.origin, world);
    const arrangement = visibleArrangement(state);
    const hits: NodeId[] = [
      ...arrangement.artboards.filter((board) => intersects(area, board.frame)
        && board.frame.x >= area.x && board.frame.y >= area.y
        && board.frame.x + board.frame.width <= area.x + area.width && board.frame.y + board.frame.height <= area.y + area.height).map((board) => board.id),
      ...arrangement.items.filter((item) => !item.hidden && intersects(area, item.frame)).map((item) => item.id),
    ];
    return { ...state, gesture: { ...gesture, current: world }, selection: gesture.additive ? [...new Set([...gesture.base, ...hits])] : hits };
  }
  if (!state.preview && Math.hypot(point.x - gesture.start.x, point.y - gesture.start.y) < DRAG_THRESHOLD_PX) return state;
  if (gesture.kind === 'press') {
    if (!gesture.movable || state.selection !== gesture.ids) return cancelGesture(state);
    // Crossing the threshold rules out a click even if the drag returns to its origin and clears the preview.
    state = { ...state, gesture: { kind: 'move', ids: gesture.ids, origin: gesture.origin, start: gesture.start } };
  }
  const base = state.history.present;
  const proposed = { x: world.x - gesture.origin.x, y: world.y - gesture.origin.y };
  if (!proposed.x && !proposed.y) return { ...state, preview: null, guides: [] };
  if (gesture.kind === 'resize') {
    const resized = snapResize(base, gesture.id, gesture.frame, gesture.handle, proposed, { zoom: state.camera.zoom, disabled: noSnap, proportional });
    return { ...state, preview: setFrame(base, gesture.id, resized.frame, true), guides: resized.guides };
  }
  const snapped = snapMove(base, gesture.ids, proposed, { zoom: state.camera.zoom, disabled: noSnap });
  if (proportional) {
    const axis = Math.abs(proposed.x) >= Math.abs(proposed.y) ? 'x' : 'y';
    return { ...state, preview: moveNodes(base, gesture.ids, axis === 'x' ? snapped.delta.x : 0, axis === 'y' ? snapped.delta.y : 0),
      guides: snapped.guides.filter((guide) => guide.axis === axis) };
  }
  return { ...state, preview: moveNodes(base, gesture.ids, snapped.delta.x, snapped.delta.y), guides: snapped.guides };
}

function pointerUp(state: CanvasState, action: Extract<CanvasAction, { type: 'pointer-up' }>): CanvasState {
  // A captured pointer can cross the threshold between the last move event and release.
  if (state.gesture?.kind === 'press' && action.point) state = pointerMove(state, { ...action, point: action.point });
  const gesture = state.gesture;
  if (!gesture) return state;
  const committed = state.preview ? withArrangement(state, commit(state.history, state.preview)) : state;
  const released = { ...committed, gesture: null, guides: [], preview: null };
  return gesture.kind === 'press' && !action.modified && state.selection === gesture.ids
    ? select(released, [gesture.target], 'replace') : released;
}

/** Pure canvas reducer. Only `edit`, nudges, removals, drags, undo and redo change the arrangement. */
export function reduceCanvas(state: CanvasState, action: CanvasAction): CanvasState {
  switch (action.type) {
    case 'load': return createCanvasState(action.arrangement, { readOnly: action.readOnly ?? false, viewport: state.viewport, camera: state.camera });
    case 'edit': return edit(state, action.edit);
    case 'undo': return state.readOnly || state.gesture ? state : withArrangement(state, undo(state.history), 'undo');
    case 'redo': return state.readOnly || state.gesture ? state : withArrangement(state, redo(state.history), 'redo');
    case 'clear-redo': return state.history.future.length ? { ...state, history: { ...state.history, future: [] } } : state;
    case 'viewport': {
      const size = { width: Math.max(1, action.size.width), height: Math.max(1, action.size.height) };
      if (size.width === state.viewport.width && size.height === state.viewport.height) return state;
      const next = { ...state, viewport: size };
      return state.fitTarget && !state.gesture ? fit(next, state.fitTarget, false) : next;
    }
    case 'camera': return setCamera(state, { ...action.camera, zoom: clampZoom(action.camera.zoom) });
    case 'pan': return setCamera(state, panBy(state.camera, action.dx, action.dy));
    case 'zoom-at': return setCamera(state, zoomAt(state.camera, action.anchor, action.factor), action.ease === true);
    case 'zoom-to': return setCamera(state, zoomTo(state.camera, action.anchor ?? center(state), action.zoom), action.ease === true);
    case 'fit': return fit(state, action.target, action.ease === true);
    case 'wheel': {
      const intent = normalizeWheel(action.input, state.viewport.height);
      return intent.kind === 'zoom'
        ? setCamera(state, zoomAt(state.camera, action.anchor, intent.factor))
        : setCamera(state, panBy(state.camera, intent.dx, intent.dy));
    }
    case 'key': return key(state, action.input, action.platform);
    case 'pointer-down': return pointerDown(state, action);
    case 'resize-start': {
      if (state.readOnly || state.gesture || state.selection.length !== 1 || state.selection[0] !== action.id) return state;
      const found = findNode(state.history.present, action.id);
      if (!found || found.node.locked || (found.kind === 'item' && found.node.hidden)) return state;
      return { ...state, gesture: { kind: 'resize', id: action.id, frame: found.node.frame, handle: action.handle,
        start: action.point, origin: screenToWorld(state.camera, action.point) } };
    }
    case 'pointer-move': return pointerMove(state, action);
    case 'pointer-up': return pointerUp(state, action);
    case 'pointer-cancel': return cancelGesture(state);
    case 'select': return select(state, action.ids, action.mode ?? 'replace');
    case 'focus': return focus(state, action.id);
    case 'restore-session': return restoreSession(state, action.session);
  }
}

/**
 * Per-device view state for keep-alive across domain switches. It is not part
 * of the arrangement record and never enters history.
 */
export interface CanvasSession {
  readonly camera: Camera;
  readonly selection: readonly string[];
  readonly focusId: string | null;
}

export function serializeSession(state: CanvasState): CanvasSession {
  return { camera: state.camera, selection: [...state.selection], focusId: state.focusId };
}

export function restoreSession(state: CanvasState, session: CanvasSession): CanvasState {
  const camera = session.camera;
  const validCamera = [camera.x, camera.y, camera.zoom].every(Number.isFinite) && camera.zoom > 0;
  const arrangement = visibleArrangement(state);
  const selection = present(arrangement, session.selection as readonly NodeId[]);
  const focused = session.focusId && findNode(arrangement, session.focusId);
  const focusId = focused && (focused.kind === 'artboard' || !focused.node.hidden) ? focused.node.id : null;
  return {
    ...state, fitTarget: null, camera: validCamera ? { x: camera.x, y: camera.y, zoom: clampZoom(camera.zoom) } : state.camera,
    selection, focusId,
  };
}
