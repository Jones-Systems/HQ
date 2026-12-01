import { useEffect, useRef, useState, type Dispatch, type ReactNode } from 'react';
import { Presence } from '@hq/ui';
import {
  artboardId, canvasItemId, type CanvasItemDescriptor, type IdPort, type NodeId, type Point, type ProjectId, type Rect, type Size,
} from '../contract.ts';
import { ARTBOARD_PRESETS, allBounds, type Alignment } from '../arrangement.ts';
import type { CanvasArrangement } from '../contract.ts';
import { redoAvailable, undoAvailable, visibleArrangement, type CanvasAction, type CanvasState } from '../controller.ts';
import { MAX_ZOOM, MIN_ZOOM, screenToWorld } from '../geometry.ts';
import { ZOOM_STEP, type Platform } from '../input.ts';
import { planPlacement } from '../placement.ts';
import type { ProviderRegistry } from '../providers.ts';
import { AddArtboardIcon, AddItemIcon, AlignIcon, DeleteIcon, DuplicateIcon, FitAllIcon, FitSelectionIcon, LinkIcon, RedoIcon, UndoIcon, ZoomInIcon, ZoomOutIcon } from './icons.tsx';
import { ToolButton } from './ToolButton.tsx';

/** A newly added item is scaled down to fit this box, keeping its shape, so a full-page capture does not fill the view. */
export const NEW_ITEM_BOX: Size = { width: 480, height: 360 };

/** Frame for a new item: its own size, or smaller to fit `NEW_ITEM_BOX`, centred on `center` and on whole units. */
export function placementFrame(size: Size, center: Point): Rect {
  const scale = Math.min(1, NEW_ITEM_BOX.width / Math.max(size.width, 1), NEW_ITEM_BOX.height / Math.max(size.height, 1));
  const width = Math.max(1, Math.round(size.width * scale));
  const height = Math.max(1, Math.round(size.height * scale));
  return { x: Math.round(center.x - width / 2), y: Math.round(center.y - height / 2), width, height };
}

/** How far each further item added or duplicated at the same spot is moved, so they read as separate frames, not one. */
export const PLACEMENT_STEP = 32;

/**
 * `frame`, moved down and right by `PLACEMENT_STEP` for each visible item already at that spot. A second item
 * added in the same view lands beside the first instead of exactly over it.
 */
export function offsetFrame(arrangement: CanvasArrangement, frame: Rect, step = PLACEMENT_STEP): Rect {
  const near = (candidate: Rect) => arrangement.items.some((item) => !item.hidden
    && Math.abs(item.frame.x - candidate.x) < step / 2 && Math.abs(item.frame.y - candidate.y) < step / 2);
  let next = frame;
  for (let tries = 0; tries < 200 && near(next); tries += 1) next = { ...next, x: next.x + step, y: next.y + step };
  return next;
}

const ALIGNMENTS: readonly [Alignment, string][] = [['left', 'Left edges'], ['center', 'Centres'], ['right', 'Right edges'], ['top', 'Top edges'], ['middle', 'Middles'], ['bottom', 'Bottom edges']];

const READ_ONLY = 'This canvas is read-only';

/** Why an edit-style action cannot run, or `null` when it can. */
function editReason(state: CanvasState, available: boolean, nothing: string): string | null {
  if (state.readOnly) return READ_ONLY;
  if (state.gesture) return 'Finish the current move first';
  return available ? null : nothing;
}

function Group({ label, children }: { label: string; children: ReactNode }) {
  return <div className="hq-canvas-tool-group" role="group" aria-label={label}>{children}</div>;
}

/**
 * A toolbar button that opens a small panel under it. Escape closes the panel and returns focus to the button; a
 * press outside closes it; focus moves to the first choice when it opens.
 */
function ToolPopover({ label, icon, unavailable, children }: {
  label: string; icon: ReactNode; unavailable: string | null; children: (close: () => void) => ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const close = (refocus: boolean) => {
    setOpen(false);
    if (refocus) root.current?.querySelector<HTMLElement>('.hq-canvas-tool-button')?.focus();
  };
  useEffect(() => {
    if (!open) return;
    root.current?.querySelector<HTMLElement>('.hq-canvas-popover button')?.focus();
    const outside = (event: PointerEvent) => { if (root.current && !root.current.contains(event.target as Node)) setOpen(false); };
    document.addEventListener('pointerdown', outside);
    return () => document.removeEventListener('pointerdown', outside);
  }, [open]);
  useEffect(() => { if (unavailable) setOpen(false); }, [unavailable]);

  return <div className="hq-canvas-popover-anchor" ref={root}>
    <ToolButton label={label} icon={icon} unavailable={unavailable} expanded={open} haspopup="dialog" onClick={() => setOpen((current) => !current)} />
    <Presence show={open} motion="drop" className="hq-canvas-popover" role="dialog" aria-label={label}
      onKeyDown={(event) => { if (event.key === 'Escape') { event.stopPropagation(); close(true); } }}>
      {children(() => close(false))}
    </Presence>
  </div>;
}

export interface ToolbarProps {
  readonly state: CanvasState;
  readonly dispatch: Dispatch<CanvasAction>;
  readonly registry: ProviderRegistry;
  readonly projectId: ProjectId;
  readonly ids: IdPort;
  readonly platform: Platform;
  /** Called after an item is added, so the surface can say where it went and offer Undo. */
  /** Undo and Redo also reach edits the board keeps outside its arrangement, so they stay available when only those remain. */
  readonly extraUndo?: boolean;
  readonly extraRedo?: boolean;
  /** The saved flows on this board, as chips: a click focuses one. Absent when there are none. */
  readonly flows?: {
    readonly chips: readonly { readonly id: string; readonly title: string; readonly placed: number; readonly total: number; readonly issues: number; readonly focused: boolean; readonly open?: () => void }[];
    readonly onFocus: (id: string) => void;
  };
  /** The connect tool: absent when the board can't write links. */
  readonly linkTool?: { readonly armed: boolean; readonly onToggle: () => void };
  readonly onPlaced?: (placed: { readonly title: string; readonly count: number; /** The artboard that had no room, so the item went beside it. */ readonly beside?: string }) => void;
}

/** Canvas tools: history, insert and view. Every button is an icon with an accessible name and a tooltip. */
export function Toolbar({ state, dispatch, registry, projectId, ids, platform, onPlaced, extraUndo = false, extraRedo = false, linkTool, flows }: ToolbarProps) {
  const mod = platform === 'mac' ? '⌘' : 'Ctrl+';
  const arrangement = visibleArrangement(state);
  const viewCentre = { x: state.viewport.width / 2, y: state.viewport.height / 2 };
  const centre = screenToWorld(state.camera, viewCentre);
  const zoomPercent = Math.round(state.camera.zoom * 100);
  const hasSelection = state.selection.length > 0;

  const selected = arrangement.items.filter((item) => state.selection.includes(item.id));
  const selectedBoards = arrangement.artboards.filter((board) => state.selection.includes(board.id));
  const selectedCount = selected.length + selectedBoards.length;
  const place = (descriptor: CanvasItemDescriptor) => {
    const id = canvasItemId(ids.next('item'));
    // New items take the next free slot (in the target artboard, else in view), never on top of anything, then are selected and scrolled to.
    const size = placementFrame(descriptor.intrinsicSize, { x: 0, y: 0 });
    const plan = planPlacement(arrangement, state.selection, state.camera, state.viewport, [{ width: size.width, height: size.height }]);
    dispatch({ type: 'edit', edit: { kind: 'add-placement', id, ref: descriptor.ref, frame: plan.frames[0] ?? size } });
    dispatch({ type: 'select', ids: [id] });
    dispatch({ type: 'focus', id });
    onPlaced?.({ title: descriptor.title, count: 1, ...(plan.where === 'beside' && plan.artboard !== null ? { beside: plan.artboard.name } : {}) });
  };
  const duplicate = () => {
    const copies: NodeId[] = [];
    let working = arrangement;
    for (const item of selected) {
      const id = canvasItemId(ids.next('item'));
      const frame = offsetFrame(working, { ...item.frame, x: item.frame.x + PLACEMENT_STEP, y: item.frame.y + PLACEMENT_STEP });
      working = { ...working, items: [...working.items, { ...item, id, frame, locked: false }] };
      dispatch({ type: 'edit', edit: { kind: 'add-placement', id, ref: item.ref, frame } });
      copies.push(id);
    }
    for (const board of selectedBoards) {
      const id = artboardId(ids.next('artboard'));
      dispatch({ type: 'edit', edit: { kind: 'add-artboard', id, name: `${board.name} copy`, frame: { ...board.frame, x: board.frame.x + PLACEMENT_STEP, y: board.frame.y + PLACEMENT_STEP } } });
      copies.push(id);
    }
    dispatch({ type: 'select', ids: copies });
    onPlaced?.({ title: selectedCount === 1 ? 'Copy' : `${selectedCount} copies`, count: copies.length });
  };
  const placeArtboard = (name: string, size: Size) => {
    const id = artboardId(ids.next('artboard'));
    const frame = { x: Math.round(centre.x - size.width / 2), y: Math.round(centre.y - size.height / 2), width: size.width, height: size.height };
    dispatch({ type: 'edit', edit: { kind: 'add-artboard', id, name, frame } });
    dispatch({ type: 'select', ids: [id] });
  };

  return <div className="hq-canvas-toolbar" role="toolbar" aria-label="Canvas tools">
    <Group label="History">
      <ToolButton label="Undo" shortcut={`${mod}Z`} icon={<UndoIcon />} unavailable={editReason(state, undoAvailable(state) || extraUndo, 'Nothing to undo')}
        onClick={() => dispatch({ type: 'undo' })} />
      <ToolButton label="Redo" shortcut={platform === 'mac' ? '⇧⌘Z' : 'Ctrl+Shift+Z'} icon={<RedoIcon />}
        unavailable={editReason(state, redoAvailable(state) || extraRedo, 'Nothing to redo')} onClick={() => dispatch({ type: 'redo' })} />
    </Group>
    <Group label="Insert">
      <ToolPopover label="Add item" icon={<AddItemIcon />} unavailable={state.readOnly ? READ_ONLY : null}>
        {(close) => <AddItemPanel registry={registry} projectId={projectId} onPick={(descriptor) => { place(descriptor); close(); }} />}
      </ToolPopover>
      <ToolPopover label="Add artboard" icon={<AddArtboardIcon />} unavailable={state.readOnly ? READ_ONLY : null}>
        {(close) => <ul className="hq-canvas-choices">{ARTBOARD_PRESETS.map((preset) => <li key={preset.name}>
          <button type="button" onClick={() => { placeArtboard(preset.name, preset.size); close(); }}>
            <span>{preset.name}</span><small>{preset.size.width}×{preset.size.height}</small>
          </button>
        </li>)}</ul>}
      </ToolPopover>
    </Group>
    {flows !== undefined && flows.chips.length > 0 && <Group label="Flows">
      {flows.chips.map((chip) => <button key={chip.id} type="button" className="hq-canvas-flow-chip" aria-pressed={chip.focused}
        aria-label={`${chip.title}, ${chip.placed} of ${chip.total} screens placed${chip.issues > 0 ? `, ${chip.issues} broken ${chip.issues === 1 ? 'link' : 'links'}` : ''}. ${chip.focused ? 'Leave focus' : 'Focus this flow'}`}
        title={chip.focused ? 'Leave focus (Esc)' : 'Focus this flow'} onClick={() => flows.onFocus(chip.id)}>
        <span className="hq-canvas-flow-chip-title">{chip.title}</span>
        <small>{chip.placed} of {chip.total} placed</small>
        {chip.issues > 0 && <small className="hq-canvas-flow-chip-issues" aria-hidden="true">⚠ {chip.issues}</small>}
      </button>)}
    </Group>}
    {linkTool !== undefined && <Group label="Link">
      <ToolButton label="Link screens" shortcut="C" icon={<LinkIcon />} pressed={linkTool.armed} unavailable={state.readOnly ? READ_ONLY : null} onClick={linkTool.onToggle} />
    </Group>}
    <Group label="Selection">
      <ToolButton label="Duplicate" icon={<DuplicateIcon />} unavailable={editReason(state, hasSelection, 'Select something to duplicate')} onClick={duplicate} />
      <ToolButton label="Delete" shortcut="Delete" icon={<DeleteIcon />} unavailable={editReason(state, hasSelection, 'Select something to delete')}
        onClick={() => dispatch({ type: 'edit', edit: { kind: 'remove', ids: state.selection } })} />
      <ToolPopover label="Align and distribute" icon={<AlignIcon />} unavailable={editReason(state, selectedCount > 1, 'Select two or more items to align them')}>
        {(close) => <div className="hq-canvas-choices">
          <ul aria-label="Align">{ALIGNMENTS.map(([alignment, text]) => <li key={alignment}>
            <button type="button" onClick={() => { dispatch({ type: 'edit', edit: { kind: 'align', ids: state.selection, alignment } }); close(); }}><span>Align {text.toLowerCase()}</span></button>
          </li>)}</ul>
          <ul aria-label="Distribute">{(['horizontal', 'vertical'] as const).map((axis) => <li key={axis}>
            <button type="button" disabled={selectedCount < 3} title={selectedCount < 3 ? 'Select three or more to distribute' : undefined}
              onClick={() => { dispatch({ type: 'edit', edit: { kind: 'distribute', ids: state.selection, axis } }); close(); }}><span>Distribute {axis}ly</span></button>
          </li>)}</ul>
        </div>}
      </ToolPopover>
    </Group>
    <Group label="View">
      <ToolButton label="Zoom out" shortcut="−" icon={<ZoomOutIcon />} unavailable={state.camera.zoom <= MIN_ZOOM ? 'Already at the smallest zoom' : null}
        onClick={() => dispatch({ type: 'zoom-at', anchor: viewCentre, factor: 1 / ZOOM_STEP, ease: true })} />
      <ToolButton label={`Zoom ${zoomPercent}%, reset to 100%`} shortcut="Shift+0" text={`${zoomPercent}%`}
        unavailable={state.camera.zoom === 1 ? 'Already at 100%' : null} onClick={() => dispatch({ type: 'zoom-to', zoom: 1, ease: true })} />
      <ToolButton label="Zoom in" shortcut="+" icon={<ZoomInIcon />} unavailable={state.camera.zoom >= MAX_ZOOM ? 'Already at the largest zoom' : null}
        onClick={() => dispatch({ type: 'zoom-at', anchor: viewCentre, factor: ZOOM_STEP, ease: true })} />
      <ToolButton label="Fit all" shortcut="Shift+1" icon={<FitAllIcon />} unavailable={allBounds(arrangement) ? null : 'Nothing on the canvas yet'}
        onClick={() => dispatch({ type: 'fit', target: 'all', ease: true })} />
      <ToolButton label="Fit selection" shortcut="Shift+2" icon={<FitSelectionIcon />} align="end" unavailable={hasSelection ? null : 'Select an item first'}
        onClick={() => dispatch({ type: 'fit', target: 'selection', ease: true })} />
    </Group>
  </div>;
}

function AddItemPanel({ registry, projectId, onPick }: { registry: ProviderRegistry; projectId: ProjectId; onPick: (descriptor: CanvasItemDescriptor) => void }) {
  const catalog = registry.catalog(projectId).filter((entry) => entry.items.length > 0);
  if (catalog.length === 0) return <p className="hq-canvas-choices-empty">Nothing to add yet. Capture a version in Projects, then come back.</p>;
  return <div className="hq-canvas-choices">
    {catalog.map(({ provider, items }) => <section key={provider.id} aria-label={provider.label}>
      <h3>{provider.label}</h3>
      <ul>{items.map((item) => <li key={`${item.ref.entityId}@${item.ref.revision}`}>
        <button type="button" onClick={() => onPick(item)}>
          <span>{item.title}</span><small>{item.intrinsicSize.width}×{item.intrinsicSize.height}</small>
        </button>
      </li>)}</ul>
    </section>)}
  </div>;
}
