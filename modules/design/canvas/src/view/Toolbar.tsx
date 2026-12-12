import { useEffect, useMemo, useRef, useState, type Dispatch, type ReactNode } from 'react';
import { Presence } from '@hq/ui';
import {
  artboardId, canvasItemId, MAX_NODES, type CanvasItemDescriptor, type IdPort, type ProjectId, type Size,
} from '../contract.ts';
import { ARTBOARD_PRESETS, layoutRoots } from '../arrangement.ts';
import { planCopies } from '../copies.ts';
import { ArrangeControls, type SelectionTools } from './ArrangeControls.tsx';
import { redoAvailable, undoAvailable, visibleArrangement, type CanvasAction, type CanvasState } from '../controller.ts';
import { MAX_ZOOM, MIN_ZOOM, screenToWorld } from '../geometry.ts';
import { ZOOM_STEP, type Platform } from '../input.ts';
import { placementFrame, planPlacement, planVersionGrid, refKey, versionChoices } from '../placement.ts';
import type { ProviderRegistry } from '../providers.ts';
import { AddArtboardIcon, AddItemIcon, AlignIcon, DeleteIcon, DuplicateIcon, FitAllIcon, FitSelectionIcon, LinkIcon, RedoIcon, UndoIcon, ZoomInIcon, ZoomOutIcon } from './icons.tsx';
import { ToolButton } from './ToolButton.tsx';

export { NEW_ITEM_BOX, PLACEMENT_STEP, offsetFrame, placementFrame } from '../placement.ts';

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
function ToolPopover({ label, icon, text, unavailable, children }: {
  label: string; icon: ReactNode; text?: string; unavailable: string | null; children: (close: () => void) => ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const close = (refocus: boolean) => {
    setOpen(false);
    if (refocus) root.current?.querySelector<HTMLElement>('.hq-canvas-tool-button')?.focus();
  };
  useEffect(() => {
    if (!open) return;
    root.current?.querySelector<HTMLElement>('.hq-canvas-popover input, .hq-canvas-popover button')?.focus();
    const outside = (event: PointerEvent) => { if (root.current && !root.current.contains(event.target as Node)) setOpen(false); };
    document.addEventListener('pointerdown', outside);
    return () => document.removeEventListener('pointerdown', outside);
  }, [open]);
  useEffect(() => { if (unavailable) setOpen(false); }, [unavailable]);

  return <div className="hq-canvas-popover-anchor" ref={root}>
    <ToolButton label={label} icon={icon} text={text} unavailable={unavailable} expanded={open} haspopup="dialog" onClick={() => setOpen((current) => !current)} />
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
  readonly tools?: SelectionTools;
  readonly inspectorVisible?: boolean;
  readonly catalog?: ReturnType<ProviderRegistry['catalog']>;
  readonly onDeleteLink?: () => void;
  readonly onDuplicate?: () => void;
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
export function Toolbar({ state, dispatch, registry, projectId, ids, platform, onPlaced, catalog, tools, inspectorVisible, onDeleteLink, onDuplicate, extraUndo = false, extraRedo = false, linkTool, flows }: ToolbarProps) {
  const mod = platform === 'mac' ? '⌘' : 'Ctrl+';
  const arrangement = visibleArrangement(state);
  const viewCentre = { x: state.viewport.width / 2, y: state.viewport.height / 2 };
  const centre = screenToWorld(state.camera, viewCentre);
  const zoomPercent = Math.round(state.camera.zoom * 100);
  const hasSelection = state.selection.length > 0;
  const hasContent = useMemo(() => !!arrangement.artboards.length || arrangement.items.some((item) => !item.hidden), [arrangement]);
  const canInsert = editReason(state, arrangement.items.length + arrangement.artboards.length < MAX_NODES, 'This board is full');

  const entries = useMemo(() => catalog ?? registry.catalog(projectId), [catalog, registry, projectId]);
  const roots = useMemo(() => layoutRoots(state.history.present, state.selection), [state.history.present, state.selection]);
  const controls: SelectionTools = tools ?? { canAlign: roots.length > 1, canDistribute: roots.length > 2, canSpace: roots.length > 1 && roots.every((node) => !node.locked) };
  const canArrange = controls.canAlign || !!controls.group || !!controls.ungroup || !!controls.link;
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
      <ToolPopover label="Add item" text="Add item" icon={<AddItemIcon />} unavailable={canInsert}>
        {(close) => <AddItemPanel catalog={entries} state={state} onPick={(descriptor) => { place(descriptor); close(); }}
          onBatch={(items) => { placeBatch(state, dispatch, ids, items, onPlaced); close(); }} />}
      </ToolPopover>
      <ToolPopover label="Add artboard" icon={<AddArtboardIcon />} unavailable={canInsert}>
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
      <ToolButton label="Duplicate" shortcut={`${mod}D`} icon={<DuplicateIcon />} unavailable={editReason(state, hasSelection, 'Select something to duplicate')} onClick={onDuplicate ?? (() => duplicateSelection(state, dispatch, ids, onPlaced))} />
      <ToolButton label={onDeleteLink ? 'Delete board link' : 'Delete'} shortcut="Delete" icon={<DeleteIcon />}
        unavailable={editReason(state, !!onDeleteLink || roots.some((node) => !node.locked), hasSelection ? 'Unlock the selection to delete it' : 'Select something to delete')}
        onClick={onDeleteLink ?? (() => dispatch({ type: 'edit', edit: { kind: 'remove', ids: state.selection } }))} />
      {!inspectorVisible && <ToolPopover label="Align and distribute" icon={<AlignIcon />} unavailable={editReason(state, canArrange, 'Select two or more items to align them')}>
        {(close) => <div className="hq-inspector hq-inspector-actions"><ArrangeControls selection={state.selection} dispatch={dispatch} tools={controls} onDone={close} /></div>}
      </ToolPopover>}
    </Group>
    <Group label="View">
      <ToolButton label="Zoom out" shortcut="−" icon={<ZoomOutIcon />} unavailable={state.camera.zoom <= MIN_ZOOM ? 'Already at the smallest zoom' : null}
        onClick={() => dispatch({ type: 'zoom-at', anchor: viewCentre, factor: 1 / ZOOM_STEP, ease: true })} />
      <ToolButton label={`Zoom ${zoomPercent}%, reset to 100%`} shortcut="Shift+0" text={`${zoomPercent}%`}
        unavailable={state.camera.zoom === 1 ? 'Already at 100%' : null} onClick={() => dispatch({ type: 'zoom-to', zoom: 1, ease: true })} />
      <ToolButton label="Zoom in" shortcut="+" icon={<ZoomInIcon />} unavailable={state.camera.zoom >= MAX_ZOOM ? 'Already at the largest zoom' : null}
        onClick={() => dispatch({ type: 'zoom-at', anchor: viewCentre, factor: ZOOM_STEP, ease: true })} />
      <ToolButton label="Fit all" shortcut="Shift+1" icon={<FitAllIcon />} unavailable={hasContent ? null : 'Nothing on the canvas yet'}
        onClick={() => dispatch({ type: 'fit', target: 'all', ease: true })} />
      <ToolButton label="Fit selection" shortcut="Shift+2" icon={<FitSelectionIcon />} align="end" unavailable={hasSelection ? null : 'Select an item first'}
        onClick={() => dispatch({ type: 'fit', target: 'selection', ease: true })} />
    </Group>
  </div>;
}

export function duplicateSelection(state: CanvasState, dispatch: Dispatch<CanvasAction>, ids: IdPort, onPlaced?: ToolbarProps['onPlaced']) {
  if (state.readOnly || state.gesture) return;
  const copies = planCopies(state.history.present, state.selection, ids);
  if (!copies) return;
  dispatch({ type: 'edit', edit: { kind: 'duplicate', copies } });
  const count = copies.selection.length;
  onPlaced?.({ title: count === 1 ? 'Copy' : `${count} copies`, count });
}

export function placeBatch(state: CanvasState, dispatch: Dispatch<CanvasAction>, ids: IdPort,
  items: readonly CanvasItemDescriptor[], onPlaced?: ToolbarProps['onPlaced']) {
  if (state.readOnly || state.gesture || !items.length) return;
  const placements = planVersionGrid(state.history.present, state.selection, state.camera, state.viewport, items, ids);
  dispatch({ type: 'edit', edit: { kind: 'add-placements', placements } });
  onPlaced?.({ title: items.length === 1 ? items[0]!.title : `${items.length} versions`, count: items.length });
}

type Catalog = ReturnType<ProviderRegistry['catalog']>;

export function AddItemPanel({ catalog, state, onPick, onBatch }: {
  catalog: Catalog; state: CanvasState; onPick: (descriptor: CanvasItemDescriptor) => void; onBatch: (items: readonly CanvasItemDescriptor[]) => void;
}) {
  const [query, setQuery] = useState('');
  const [checked, setChecked] = useState<ReadonlySet<string>>(new Set());
  const items = useMemo(() => catalog.flatMap((entry) => entry.items), [catalog]);
  const choices = useMemo(() => versionChoices(state.history.present, items), [state.history.present, items]);
  const picked = items.filter((item) => checked.has(refKey(item.ref)));
  if (!items.length) return <p className="hq-canvas-choices-empty">Nothing to add yet. Capture a version in Projects, then come back.</p>;
  const term = query.trim().toLocaleLowerCase();
  const results = catalog.map(({ provider, items }) => ({
    provider, items: term ? items.filter((item) => `${item.title} ${item.ref.revision} ${provider.label}`.toLocaleLowerCase().includes(term)) : items,
  })).filter((entry) => entry.items.length > 0);
  return <div className="hq-canvas-choices">
    <div className="hq-canvas-search">
      <input type="search" aria-label="Find a version or item" placeholder="Find a version or item" value={query} onChange={(event) => setQuery(event.target.value)} />
      {picked.length > 0
        ? <button type="button" onClick={() => onBatch(picked)}>Add {picked.length} selected</button>
        : !term && <>
          {choices.latest.length > 0 && <button type="button" title="Newest unplaced version of each view" onClick={() => onBatch(choices.latest)}>Add latest ({choices.latest.length})</button>}
          {choices.all.length > choices.latest.length && <button type="button" onClick={() => onBatch(choices.all)}>Add all unplaced ({choices.all.length})</button>}
        </>}
    </div>
    {!results.length && <p className="hq-canvas-choices-empty" role="status">No matching items</p>}
    {results.map(({ provider, items }) => <section key={provider.id} aria-label={provider.label}>
      <h3>{provider.label}</h3>
      <ul>{items.map((item) => {
        const key = refKey(item.ref);
        return <li key={key}>
          {item.kind === 'view-version' && <input type="checkbox" aria-label={`Select ${item.title}`} checked={checked.has(key)}
            onChange={() => setChecked((current) => {
              const next = new Set(current);
              if (next.has(key)) next.delete(key); else next.add(key);
              return next;
            })} />}
          <button type="button" onClick={() => onPick(item)} title={item.title}>
            <span>{item.title}</span><small>{item.intrinsicSize.width}×{item.intrinsicSize.height}</small>
          </button>
        </li>;
      })}</ul>
    </section>)}
  </div>;
}
