import { createPortal } from 'react-dom';
import { useClaimInspector, useInspectorSlot } from '../../../ui/src/inspector-slot.tsx';
import { SecondaryBar, SecondaryPanel } from '../../../ui/src/secondary-panels.tsx';
import { useCallback, useEffect, useId, useMemo, useReducer, useRef, useState, type ReactNode } from 'react';
import { Button, Dialog, Portal, StatusIndicator, Toast, TOAST_AUTO_DISMISS_MS, Tooltip, useToast } from '@hq/ui';
import type { ConnectPort, RetargetChoices } from '../connect.ts';
import { artboardId, MAX_NODES, type CanvasId, type CanvasItemId, type CanvasItemRef, type CanvasStoragePort, type IdPort, type ProjectId } from '../contract.ts';
import { layoutRoots } from '../arrangement.ts';
import { refKey, versionChoices } from '../placement.ts';
import { serializeSession, visibleArrangement, type ArrangementEdit, type CanvasSession, type CanvasState } from '../controller.ts';
import { fallbackTitle, inspect } from '../inspector.ts';
import { connectionId, flowChipStates, resolveBeads, resolveLinks, resolveStubs, type CanvasFlowChip, type CanvasLink, type CanvasStub } from '../links.ts';
import type { ProviderRegistry } from '../providers.ts';
import { CanvasView, detectPlatform, faceBody, type BoardBead, type CanvasItemRenderer } from './CanvasView.tsx';
import { ConnectHotspot } from './ConnectHotspot.tsx';
import { Inspector, type LinkInspection } from './Inspector.tsx';
import { AddItemPanel, Toolbar, duplicateSelection, placeBatch, type ToolbarProps } from './Toolbar.tsx';
import type { SelectionTools } from './ArrangeControls.tsx';
import { useCanvasDocument, type SaveStatus } from './useCanvasDocument.ts';
import { useConnect, type RetargetOffer } from './useConnect.ts';
import { LinkIcon } from './icons.tsx';
import type { RetargetChoice } from '../connect.ts';

export interface CanvasWorkspaceProps<Flow extends CanvasFlowChip = CanvasFlowChip> {
  readonly incoming?: { readonly ref: CanvasItemRef; claim(): boolean } | undefined;
  readonly renderSelectionActions?: (ref: CanvasItemRef, focused: Flow | null) => ReactNode;
  /** All visible pins in selection order. The host opens a draft without changing the arrangement. */
  readonly flowFromSelection?: (refs: readonly CanvasItemRef[]) => { readonly reason: string } | { readonly create: () => void };
  readonly projectId: ProjectId;
  readonly canvasId: CanvasId;
  readonly storage: CanvasStoragePort;
  readonly registry: ProviderRegistry;
  readonly ids: IdPort;
  readonly renderers?: Readonly<Record<string, CanvasItemRenderer>>;
  /** Problems with where items come from. Shown above the canvas, which keeps drawing what loaded. */
  readonly banner?: ReactNode;
  /** Restored camera/selection after a domain switch (keep-alive). */
  readonly session?: CanvasSession;
  readonly onSessionChange?: (session: CanvasSession) => void;
  readonly onOpenProjects?: () => void;
  /**
   * Links between screens, derived from a saved flow. Drawn between the placed items they join, selectable, and listed
   * in the inspector. They are never stored with the arrangement, and one whose end isn't on the board is left out.
   */
  readonly links?: readonly CanvasLink[];
  /** Each saved flow's step number for a version, drawn as a bead on the card that pins it. Never stored. */
  readonly beads?: readonly BoardBead[];
  /** Links that leave a card without reaching another placed card: back, out of the flow, broken. Never stored. */
  readonly stubs?: readonly CanvasStub[];
  /** The project's saved flows as toolbar chips; a click focuses one (session-only, never stored). */
  readonly flows?: readonly Flow[];
  /**
   * How a link made on the board is written (into a saved flow, by the host). Absent when the board can't link, and the
   * board then shows no saved-flow tool. A board-only connection never uses this port.
   */
  readonly connect?: ConnectPort;
}

/** Focus returns to the board between the flow choice and the hotspot editor. */
function FlowChooser({ choice, titleOf, onChoose, onCancel }: {
  readonly choice: NonNullable<ReturnType<typeof useConnect>['choice']>;
  readonly titleOf: (id: string) => string;
  readonly onChoose: (flowId: string) => void;
  readonly onCancel: () => void;
}) {
  return <Portal><Dialog open title="Add this link to which flow?" onClose={onCancel}
    description={<>{titleOf(choice.from.id)} → {titleOf(choice.to.id)}</>}
    actions={<Button size="sm" variant="ghost" onClick={onCancel}>Cancel</Button>}>
    <ul className="hq-canvas-flow-choices">{choice.flows.map((flow) => <li key={flow.id}>
      <button type="button" className="hq-canvas-chooser-row" onClick={() => onChoose(flow.id)}>
        {flow.title}{choice.flows.some((other) => other.id !== flow.id && other.title === flow.title) && ` · ${flow.id}`}
      </button>
    </li>)}</ul>
  </Dialog></Portal>;
}

/**
 * Where a broken link should go: one of the flow's own screens, back, or out of the flow. Nothing is written until a row
 * is chosen (or a URL is confirmed), and Escape leaves everything as it was.
 */
function RetargetPanel({ offer, onApply, onCancel }: {
  readonly offer: RetargetOffer;
  readonly onApply: (choice: RetargetChoice) => void;
  readonly onCancel: () => void;
}) {
  const first = useRef<HTMLButtonElement>(null);
  const [url, setUrl] = useState('');
  const [leaving, setLeaving] = useState(false);
  useEffect(() => { first.current?.focus(); }, []);
  const choices: RetargetChoices = offer.choices;
  const valid = /^https?:\/\/\S+$/u.test(url.trim());
  return <div className="hq-canvas-chooser hq-canvas-retarget" role="dialog" aria-label={`Where should ${choices.label} go?`}
    onKeyDown={(event) => { if (event.key === 'Escape') { event.stopPropagation(); onCancel(); } }}>
    <p>Where should “{choices.label}” go?</p>
    <ul>
      {choices.screens.map((screen, at) => <li key={screen.id}>
        <button type="button" ref={at === 0 ? first : undefined} className="hq-canvas-chooser-row" data-current={screen.current || undefined}
          aria-label={`${screen.title}, ${screen.detail}${screen.current ? ', current target' : ''}`} onClick={() => onApply({ kind: 'screen', screenId: screen.id })}>
          <span>{screen.current ? '✓ ' : ''}{screen.title}</span><small>{screen.detail}</small>
        </button>
      </li>)}
      <li><button type="button" className="hq-canvas-chooser-row" onClick={() => onApply({ kind: 'back' })}><span>↶ Back</span><small>the previous screen</small></button></li>
      <li>{leaving
        ? <form className="hq-canvas-retarget-url" onSubmit={(event) => { event.preventDefault(); if (valid) onApply({ kind: 'external', url: url.trim() }); }}>
          <label>Address to leave to<input autoFocus type="url" inputMode="url" value={url} placeholder="https://" onChange={(event) => setUrl(event.target.value)} /></label>
          <Button size="sm" type="submit" disabled={!valid}>Use this address</Button>
          <small>Recorded with the link and never opened.</small>
        </form>
        : <button type="button" className="hq-canvas-chooser-row" onClick={() => setLeaving(true)}><span>↗ Leave the flow…</span><small>a web address, recorded and never opened</small></button>}</li>
    </ul>
    <Button size="sm" variant="ghost" onClick={onCancel}>Cancel</Button>
  </div>;
}

/** Re-render when providers register, unregister or report changes. */
function useRegistryVersion(registry: ProviderRegistry): number {
  const [version, bump] = useReducer((count: number) => count + 1, 0);
  useEffect(() => registry.subscribe(bump), [registry]);
  return version;
}

const SAVE_TOAST = 'design-canvas-save';

/** The save state in words and a shape: Saving, Saved, or what stopped it. Offers Retry only where repeating is safe. */
function SaveState({ status, retry }: { status: SaveStatus; retry: () => void }) {
  switch (status.kind) {
    case 'loading': return <StatusIndicator tone="neutral" busy label="Opening" />;
    case 'pending': return <StatusIndicator tone="neutral" busy label="Saving" />;
    case 'saved': return <StatusIndicator tone="success" label="Saved" />;
    case 'read-only': return <StatusIndicator tone="warning" label="Read-only" detail={status.message} />;
    case 'conflict': return <StatusIndicator tone="danger" label="Couldn't save" detail="changed elsewhere" />;
    case 'error': return <StatusIndicator tone="danger" label={status.stage === 'load' ? "Couldn't open" : "Couldn't save"}
      detail={status.stage === 'load' ? 'showing an empty canvas' : 'kept in this session'} action={{ label: 'Retry', onAction: retry }} />;
  }
}

/**
 * Canvas workspace: toolbar, surface, inspector and save status. Root mounts
 * this with injected storage, providers and ids; it imports no other section.
 */
export function CanvasWorkspace<Flow extends CanvasFlowChip = CanvasFlowChip>({ projectId, canvasId, storage, registry, ids, renderers, banner, session, onSessionChange, onOpenProjects, links: sourceLinks, beads: sourceBeads, stubs: sourceStubs, flows: sourceFlows, connect: connectPort, incoming, renderSelectionActions, flowFromSelection }: CanvasWorkspaceProps<Flow>) {
  const { state, dispatch: rawDispatch, status, retry } = useCanvasDocument(storage, canvasId, projectId, session);
  const registryVersion = useRegistryVersion(registry);
  const catalog = useMemo(() => registry.catalog(projectId), [registry, projectId, registryVersion]);
  const empty = !state.history.present.items.length && !state.history.present.artboards.length && !state.readOnly;
  const choices = useMemo(() => empty ? versionChoices(state.history.present, catalog.flatMap((group) => group.items)) : null, [empty, catalog, state.history.present]);
  const [choosing, setChoosing] = useState(false);
  const stage = useRef<HTMLDivElement>(null);
  const [focusLabel, setFocusLabel] = useState('');
  useEffect(() => { if (!empty) setChoosing(false); }, [empty]);
  const platform = useMemo(detectPlatform, []);
  // Hosted in the Design chrome, the inspector is the chrome's one panel (and it is simply absent while that is hidden);
  // on its own, the canvas keeps a panel beside the surface.
  const slot = useInspectorSlot();
  useClaimInspector(slot, true);
  const toast = useToast();
  const arrangement = visibleArrangement(state);
  const stateRef = useRef(state);
  stateRef.current = state;
  const [spoken, setSpoken] = useState('');
  const announce = useCallback((text: string) => setSpoken((previous) => (previous === text ? `${text}\u00a0` : text)), []);
  const visible = useMemo(() => arrangement.items.filter((item) => !item.hidden), [arrangement]);
  const placements = useMemo(() => new Map(state.history.present.items.map((item) => [item.id as string, item])), [state.history.present.items]);
  const titleOf = useCallback((id: string) => {
    const placement = placements.get(id);
    if (!placement) return id;
    if (placement.label) return placement.label;
    const description = registry.describe(placement.ref);
    return description.status === 'ready' ? description.descriptor.title : fallbackTitle(placement.ref);
  }, [placements, registry, registryVersion]);
  // Toasts and announcements name a card by its view, not its full caption ("Cart (mobile)", not "Cart (mobile) · First pass (sample)").
  const shortName = (id: string) => titleOf(id).split(' · ')[0] ?? titleOf(id);
  const [linkId, setLinkId] = useState<string | null>(null);
  const linkOnBoard = useCallback((from: CanvasItemId, to: CanvasItemId) => {
    const current = stateRef.current;
    if (current.readOnly || current.gesture || from === to) return;
    const board = current.history.present;
    if (![from, to].every((id) => board.items.some((item) => item.id === id && !item.hidden))) return;
    const existing = board.connections?.find((link) => link.from === from && link.to === to);
    if (!existing) rawDispatch({ type: 'edit', edit: { kind: 'connection', from, to, label: 'Continue' } });
    rawDispatch({ type: 'select', ids: [] });
    setLinkId(connectionId({ from, to }));
    announce(`${existing ? 'Selected' : 'Added'} board link from ${titleOf(from)} to ${titleOf(to)}. Saved flows are unchanged.`);
  }, [announce, titleOf]);
  const linking = useConnect({ port: connectPort, state, stateRef, dispatch: rawDispatch, placements: visible, titleOf: shortName, announce, linkOnBoard });
  const source = linking.hotspot?.from;
  const description = source && registry.describe(source.ref);
  const renderSource = source && renderers?.[source.ref.providerId];
  const preview = source && description?.status === 'ready' && renderSource ? faceBody(renderSource(description.descriptor, source)) : null;
  // One Undo covers the arrangement and the links written into flows: every dispatch from the surface and toolbar goes through it.
  const dispatch = linking.dispatch;
  const model = useMemo(() => inspect(arrangement, state.selection, registry), [arrangement, state.selection, registry, registryVersion]);

  useEffect(() => {
    if (status.kind !== 'loading' && !state.gesture && !state.readOnly) onSessionChange?.(serializeSession(state));
  }, [state.camera, state.selection, state.focusId, state.gesture, state.readOnly]);

  // Links follow their frames, so a drag moves them. One thing is selected at a time: a link, or items.
  const resolved = useMemo(() => resolveLinks(arrangement, sourceLinks ?? []), [arrangement, sourceLinks]);
  const beads = useMemo(() => resolveBeads(arrangement, sourceBeads ?? []), [arrangement, sourceBeads]);
  // A broken link's pill asks where it should go (when the host can rewrite links); the others open their flow.
  const retargetRef = useRef(linking.startRetarget);
  retargetRef.current = linking.startRetarget;
  const canRetarget = linking.canRetarget;
  const stubs = useMemo(() => resolveStubs(arrangement, (sourceStubs ?? []).map((stub) => stub.kind === 'broken' && canRetarget && stub.flow !== undefined && stub.hotspot !== undefined
    ? { ...stub, action: 'Choose where it goes', open: () => retargetRef.current(stub.flow!, stub.hotspot!) } : stub), sourceLinks ?? []), [arrangement, sourceStubs, sourceLinks, canRetarget]);
  // Keep the chip the user chose across refreshes so a vanished flow cannot become an unfocused Play.
  const chipStates = useMemo(() => flowChipStates(arrangement, sourceFlows ?? []), [arrangement, sourceFlows]);
  const [focusedFlow, setFocusedFlow] = useState<Flow | null>(null);
  const focused = chipStates.find((item) => item.chip.id === focusedFlow?.id) ?? null;
  const focus = useMemo(() => (focused === null ? undefined : { flow: focused.chip.id, inside: new Set(focused.cards) }), [focused]);
  const leaveFocus = () => { setFocusedFlow(null); announce('Left focus.'); };
  const toggleFocus = (id: string) => {
    if (id === focusedFlow?.id) return leaveFocus();
    const chip = sourceFlows?.find((flow) => flow.id === id);
    if (!chip) return;
    setFocusedFlow(chip);
    announce(`Focused on ${chip.title}. Escape leaves focus.`);
  };
  const selectedLink = !state.selection.length && linkId ? resolved.find((item) => item.link.id === linkId) ?? null : null;
  const editableHotspot = selectedLink?.link.flow && !selectedLink.connection && linking.editLink;
  useEffect(() => { if (linkId && !selectedLink) setLinkId(null); }, [linkId, selectedLink]);
  const connection = selectedLink?.connection;
  const deleteLink = connection ? () => {
    dispatch({ type: 'edit', edit: { kind: 'connection', from: connection.from, to: connection.to, label: null } });
    setLinkId(null);
  } : undefined;
  const inspection: LinkInspection = {
    all: resolved, selected: selectedLink, titleOf,
    ...(editableHotspot ? { onEditLink: editableHotspot } : {}),
    onSelectLink: (id) => {
      setLinkId(id);
      if (id === null) return;
      dispatch({ type: 'select', ids: [] });
      if (linking.editLink && resolved.some((item) => item.link.id === id && item.link.flow)) {
        stage.current?.querySelector<HTMLElement>('.hq-canvas')?.focus({ preventScroll: true });
        announce('Saved flow link selected. Press Enter to edit the hotspot.');
      }
    },
    onSelectNode: (id) => { setLinkId(null); dispatch({ type: 'select', ids: [id] }); dispatch({ type: 'focus', id }); },
  };

  // A failed write is a one-off event as well as a state: say what was kept, and clear the toast once it saves.
  const failed = useRef(false);
  useEffect(() => {
    if (status.kind === 'conflict') {
      failed.current = true;
      toast.error("Couldn't save the canvas", { id: SAVE_TOAST, description: 'It changed somewhere else. Your changes are kept in this session but were not saved.' });
    } else if (status.kind === 'error') {
      failed.current = true;
      toast.error(status.stage === 'load' ? "Couldn't open the saved layout" : "Couldn't save the canvas", {
        id: SAVE_TOAST, action: { label: 'Retry', onAction: retry },
        description: status.stage === 'load' ? 'Showing an empty canvas. The saved layout was not changed.' : 'Your layout is kept in this session. It saves again with your next change, or press Retry.',
      });
    } else if (failed.current && status.kind === 'saved') {
      failed.current = false;
      toast.dismiss(SAVE_TOAST);
    }
  }, [status.kind, toast, retry]);

  // Confirm only the next commit from this snapshot. A rejected batch must not claim the next edit.
  const [placement, setPlacement] = useState<{ before: CanvasState['history']; message: string } | null>(null);
  const placementNotice = useRef<HTMLDivElement>(null);
  const placed: NonNullable<ToolbarProps['onPlaced']> = ({ title, count, beside }) => {
    const message = beside !== undefined ? `No room in ${beside}. Added “${title}” beside it.`
      : count === 1 ? `Added “${title}” to the board` : `Added ${title}`;
    setPlacement(count > 0 ? { before: state.history, message } : null);
  };
  const confirmed = placement && !linking.canUndo && state.history !== placement.before
    && state.history.past.at(-1) === placement.before.present ? placement : null;
  useEffect(() => {
    if (!placement) return;
    if (!confirmed) { setPlacement(null); return; }
    const selected = stage.current?.querySelector<HTMLElement>('.hq-canvas [data-node-id][tabindex="0"]');
    selected?.focus({ preventScroll: true });
    announce(confirmed.message);
  }, [placement, confirmed, announce]);
  const dismissPlacement = () => {
    if (placementNotice.current?.contains(document.activeElement)) {
      stage.current?.querySelector<HTMLElement>('.hq-canvas[tabindex="0"], .hq-canvas [data-node-id][tabindex="0"]')?.focus({ preventScroll: true });
    }
    setPlacement(null);
  };

  useEffect(() => {
    if (!incoming || status.kind === 'loading' || state.gesture || state.viewport.width <= 0 || state.viewport.height <= 0) return;
    if (!incoming.claim()) return;
    const key = refKey(incoming.ref);
    const existing = visible.find((item) => refKey(item.ref) === key);
    if (existing) {
      dispatch({ type: 'select', ids: [existing.id] });
      dispatch({ type: 'focus', id: existing.id });
      announce('Selected the screen already on this canvas.');
      return;
    }
    if (state.readOnly || status.kind === 'error' || status.kind === 'conflict') {
      toast.show({ tone: 'warning', title: 'Can’t place this screen until the canvas is writable.' });
      return;
    }
    const descriptor = catalog.flatMap((group) => group.items).find((item) => refKey(item.ref) === key);
    if (!descriptor) {
      toast.show({ tone: 'warning', title: 'That screen version is unavailable', description: 'Refresh project sources and try again.' });
      return;
    }
    placeBatch(state, dispatch, ids, [descriptor], placed);
  }, [incoming, status.kind, state, catalog, visible, ids, dispatch, toast, announce]);

  const duplicate = () => duplicateSelection(state, dispatch, ids, placed);
  const roots = useMemo(() => layoutRoots(state.history.present, state.selection), [state.history.present, state.selection]);
  const editable = roots.every((node) => !node.locked);
  const from = placements.get(state.selection[0] ?? '');
  const to = placements.get(state.selection[1] ?? '');
  const reviewing = !linking.linking && !linking.preparing && !linking.armed && !linking.choice && !linking.offer && !linking.hotspot;
  const linkTitle = useMemo(() => from && to && state.selection.length === 2
    ? `${titleOf(from.id)} → ${titleOf(to.id)} · Board only` : '', [from, to, state.selection.length, titleOf]);
  const board = roots.length === 1 && roots[0] && 'name' in roots[0] ? roots[0] : null;
  const canChangeGroup = reviewing && !state.gesture && !state.readOnly;
  const changeGroup = (edit: ArrangementEdit) => {
    // Keep focus on the canvas when the pressed button or the selected artboard disappears.
    stage.current?.querySelector<HTMLElement>('.hq-canvas')?.focus({ preventScroll: true });
    dispatch({ type: 'edit', edit });
  };
  const tools: SelectionTools = {
    canAlign: (roots.length >= 2 && roots.some((node) => !node.locked)) || (model.kind === 'item' && !!model.artboardName && !model.locked),
    canDistribute: roots.length >= 3 && editable,
    canSpace: roots.length >= 2 && editable,
    ...(canChangeGroup && roots.length >= 2 && editable && roots.every((node) => 'ref' in node && !node.hidden)
      && arrangement.items.length + arrangement.artboards.length < MAX_NODES ? {
      group: () => changeGroup({ kind: 'group', ids: state.selection, id: artboardId(ids.next('artboard')), name: `Group ${arrangement.artboards.length + 1}` }),
    } : {}),
    ...(canChangeGroup && board && !board.locked && state.history.present.items.some((item) => item.artboardId === board.id) ? {
      ungroup: () => changeGroup({ kind: 'ungroup', id: board.id }),
    } : {}),
    ...(state.selection.length === 2 && from && to && !from.hidden && !to.hidden ? {
      link: () => linkOnBoard(from.id, to.id), linkTitle,
    } : {}),
  };

  const showPlacement = confirmed && reviewing && !state.gesture;
  const selectedScreen = reviewing && from && !from.hidden && !selectedLink && !state.gesture && state.selection.length === 1 ? from : null;
  const reviewActions = selectedScreen ? renderSelectionActions?.(selectedScreen.ref, focusedFlow) : null;
  const orderLabel = focused && selectedScreen && sourceBeads?.find((bead) => bead.flow === focused.chip.id
    && bead.end.providerId === selectedScreen.ref.providerId && bead.end.revision === selectedScreen.ref.revision)?.orderLabel;
  const flowHelp = useId();
  const flowAction = useMemo(() => {
    if (!flowFromSelection || !reviewing || state.gesture || !state.selection.length) return null;
    if (state.readOnly) return { reason: 'This canvas is read-only.' };
    const refs: CanvasItemRef[] = [];
    for (const id of state.selection) {
      const item = placements.get(id);
      if (!item || item.hidden) return { reason: 'Select only visible project screens.' };
      if (registry.describe(item.ref).status !== 'ready') return { reason: 'A selected version is unavailable. Check its source.' };
      refs.push(item.ref);
    }
    return flowFromSelection(refs);
  }, [flowFromSelection, reviewing, state.gesture, state.selection, state.readOnly, placements, registry, registryVersion]);
  const createFlow = flowAction && 'create' in flowAction ? flowAction.create : undefined;
  const flowProblem = flowAction && 'reason' in flowAction ? flowAction.reason : null;
  const canStartLink = linking.enabled && !!connectPort?.prepare && from && !!reviewActions && connectPort.canConnect(from);
  const groupAction = tools.group
    ? { label: 'Group', hint: 'Group in an artboard', keys: 'G', run: tools.group }
    : tools.ungroup ? { label: 'Ungroup', hint: 'Remove the artboard and keep its items', keys: 'Shift+G', run: tools.ungroup } : null;
  const screenActions = reviewActions || flowAction || groupAction ? <div className="hq-canvas-selection-actions" role="group" aria-label={canStartLink ? 'Screen actions' : 'Selection actions'}>
    {flowAction && <Tooltip disabled={!!flowProblem} content={state.selection.length === 1
      ? 'Start a saved flow with this version (Shift+F)' : 'Start a saved flow in selection order (Shift+F)'}>
      <Button size="sm" variant="primary" aria-haspopup="dialog" aria-keyshortcuts="Shift+F"
        aria-disabled={flowProblem ? true : undefined} aria-describedby={flowProblem ? flowHelp : undefined} onClick={createFlow}>
        <svg viewBox="0 0 16 16" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
          <rect x="1.5" y="3" width="5" height="10" rx="1.5" /><path d="M7 8h7m-3-3 3 3-3 3" />
        </svg>
        Create flow{state.selection.length > 1 && <span aria-hidden="true">· {state.selection.length}</span>}
      </Button>
    </Tooltip>}
    {/* Retire a pending press when the selection changes or another edit lands. */}
    {groupAction && <Tooltip key={`${state.editSequence}/${state.editDepth}/${state.selection.join(',')}`}
      content={`${groupAction.hint} (${platform === 'mac' ? 'Command' : 'Ctrl'}+${groupAction.keys})`}>
      <Button size="sm" variant="ghost" aria-keyshortcuts={`${platform === 'mac' ? 'Meta' : 'Control'}+${groupAction.keys}`} onClick={groupAction.run}>
        {groupAction.label}
      </Button>
    </Tooltip>}
    {flowProblem && <small id={flowHelp}>{flowProblem}</small>}
    {reviewActions}
    {canStartLink && from &&
      <Button size="sm" variant="ghost" aria-label="Link from here" aria-keyshortcuts="C" title="Link from here (C)"
        onClick={() => {
          stage.current?.querySelector<HTMLElement>('.hq-canvas')?.focus({ preventScroll: true });
          linking.startFromSelection(from);
        }}><LinkIcon />Link</Button>}
  </div> : null;
  const selectionName = model.kind === 'item' ? model.label ?? model.title : model.kind === 'artboard' ? model.name : '';
  const readout = !state.gesture && reviewing ? focusLabel || selectedLink?.link.label || selectionName : '';

  const inspector = <Inspector model={model} selection={state.selection} gridSize={arrangement.grid.size} gridSnap={arrangement.grid.snap}
    readOnly={state.readOnly} hiddenIds={arrangement.items.filter((item) => item.hidden).map((item) => item.id)} tools={tools} dispatch={dispatch}
    links={inspection} {...(slot !== undefined ? { label: 'Selection' } : {})} />;

  return <div className="hq-canvas-workspace" onKeyDownCapture={(event) => {
    if (event.defaultPrevented || event.nativeEvent.isComposing || event.target instanceof HTMLInputElement || event.target instanceof HTMLTextAreaElement) return;
    if (linking.hotspot || linking.choice || placementNotice.current?.contains(event.target as Node)) return;
    if (event.key === 'Escape' && linking.preparing) {
      event.preventDefault(); event.stopPropagation(); linking.cancelPreparation(); return;
    }
    if (event.key === 'Escape' && choosing) { event.preventDefault(); event.stopPropagation(); setChoosing(false); return; }
    // Escape leaves focus first, unless a link is being made (that Escape cancels the link).
    if (event.key === 'Escape' && focusedFlow !== null && !state.gesture && !linking.linking && !linking.armed && !linking.choice && !linking.offer) {
      event.stopPropagation(); event.preventDefault(); leaveFocus(); return;
    }
    // Only the board and its focusable nodes own selection shortcuts. Fields, links and stubs have their own keys.
    const target = event.target as Element;
    if (state.readOnly || state.gesture || linking.linking || !target.matches('.hq-canvas, .hq-canvas [data-node-id]')) return;
    const mod = !event.altKey && (platform === 'mac' ? event.metaKey && !event.ctrlKey : event.ctrlKey && !event.metaKey);
    const plain = !event.metaKey && !event.ctrlKey && !event.altKey;
    const key = event.key.toLowerCase();
    if (flowAction && event.shiftKey && plain && key === 'f') {
      event.preventDefault(); event.stopPropagation();
      if (!event.repeat) {
        if (flowProblem) announce(flowProblem);
        else createFlow?.();
      }
      return;
    }
    const command = mod && key === 'd' && !event.shiftKey && state.selection.length ? duplicate
      : mod && key === 'g' ? (event.shiftKey ? tools.ungroup : tools.group)
        : plain && event.shiftKey && key === 'c' ? tools.link
          : plain && (key === 'delete' || key === 'backspace') ? deleteLink : undefined;
    if (command) { event.preventDefault(); event.stopPropagation(); if (!event.repeat) command(); }
  }}>
    <SecondaryBar name="canvas-tools" label="Canvas tools"><Toolbar state={state} dispatch={dispatch} registry={registry} projectId={projectId} ids={ids} platform={platform} onPlaced={placed}
      tools={tools} inspectorVisible={!!slot?.element} catalog={catalog} onDuplicate={duplicate} {...(deleteLink ? { onDeleteLink: deleteLink } : {})}
      extraUndo={linking.canUndo} extraRedo={linking.canRedo}
      flows={{ chips: chipStates.map(({ chip, placed, total }) => ({ ...chip, placed, total, focused: chip.id === focusedFlow?.id })), onFocus: toggleFocus }}
      {...(linking.enabled ? { linkTool: { armed: linking.armed, onToggle: linking.toggleArmed } } : {})} /></SecondaryBar>
    {focusedFlow && <div className="hq-canvas-focus-banner" role="status">
      {focused ? <><strong>Focused on {focused.chip.title}</strong><span> · {orderLabel || `${focused.total} ${focused.total === 1 ? 'screen' : 'screens'}`} · Esc to leave</span></>
        : <><strong>“{focusedFlow.title}” is unavailable.</strong> <Button size="sm" onClick={leaveFocus}>Leave focus</Button></>}
    </div>}
    {banner && <div className="hq-canvas-banner">{banner}</div>}
    <div className="hq-canvas-body">
      <div className="hq-canvas-stage" ref={stage}
        onFocus={(event) => {
          const target = event.target;
          if (target.matches('[data-node-id], button[data-link-id], button[data-stub-id]')) {
            setFocusLabel(target.getAttribute('aria-label') ?? target.title);
          }
        }}
        onBlur={() => setFocusLabel('')}>
        <CanvasView state={state} dispatch={dispatch} registry={registry} registryVersion={registryVersion} platform={platform} renderers={renderers} settled={status.kind !== 'loading'}
          links={resolved} beads={beads} stubs={stubs} {...(linking.view ? { connect: linking.view } : {})} {...(focus ? { focus } : {})}
          selectedLinkId={selectedLink?.link.id ?? null} onSelectLink={setLinkId} onEditLink={linking.editLink} />
        {empty && choices && <section className="hq-canvas-empty" data-choosing={choosing || undefined} aria-label="Start a board"
          onKeyDown={(event) => { if (event.key === 'Escape') { event.stopPropagation(); setChoosing(false); } }}>
          {choosing ? <>
            <div className="hq-canvas-empty-header"><h2>Choose versions</h2><Button size="sm" variant="ghost" onClick={() => setChoosing(false)}>Cancel</Button></div>
            <AddItemPanel catalog={catalog} state={state} onPick={(item) => placeBatch(state, dispatch, ids, [item], placed)}
              onBatch={(items) => placeBatch(state, dispatch, ids, items, placed)} />
          </> : <>
            <h2>{choices.latest.length ? 'Start with project views' : 'Start a board'}</h2>
            <p>{choices.latest.length ? 'Place the newest version of each view, or pick revisions to compare.' : 'Add a version from Projects or use the toolbar to add an artboard.'}</p>
            <div className="hq-canvas-start-actions">
              {choices.latest.length > 0 && <Button variant="primary" size="sm" onClick={() => placeBatch(state, dispatch, ids, choices.latest, placed)}>Add latest versions ({choices.latest.length})</Button>}
              {!choices.latest.length && onOpenProjects && <Button variant="primary" size="sm" onClick={onOpenProjects}>Open Projects</Button>}
              {catalog.some((group) => group.items.length > 0) && <Button variant="ghost" size="sm" onClick={() => setChoosing(true)}>{choices.latest.length ? 'Choose versions' : 'Browse items'}</Button>}
            </div>
          </>}
        </section>}
        {linking.offer !== null && <RetargetPanel offer={linking.offer} onApply={linking.applyRetarget} onCancel={linking.cancelRetarget} />}
        {linking.choice !== null && <FlowChooser choice={linking.choice} titleOf={titleOf} onChoose={linking.choose} onCancel={linking.cancelChoice} />}
        {linking.hotspot && <ConnectHotspot draft={linking.hotspot.draft} preview={preview}
          onSave={linking.saveHotspot} onCancel={linking.cancelHotspot} />}
      </div>
      {slot === undefined ? <SecondaryPanel name="canvas-inspector" label="Canvas inspector" initial={256}>{inspector}</SecondaryPanel>
        : slot.element === null ? null : createPortal(inspector, slot.element)}
    </div>
    <div className="hq-canvas-status" data-status={status.kind}>
      <SaveState status={status} retry={retry} />
      {screenActions}
      {linking.keyboard && <Button size="sm" variant="ghost" onClick={() => {
        linking.view?.onCancel();
        stage.current?.querySelector<HTMLElement>('.hq-canvas')?.focus({ preventScroll: true });
      }}>Cancel link</Button>}
      <div className="hq-canvas-context">
        {confirmed && <div className="hq-canvas-placement" ref={placementNotice} hidden={!showPlacement}
          role="group" aria-label={confirmed.message} title={confirmed.message}>
          <Toast key={state.editSequence} message={confirmed.message} autoDismissMs={TOAST_AUTO_DISMISS_MS} onDismiss={dismissPlacement}
            action={{ label: 'Undo', onAction: () => {
              const undone = linking.undoPlacement(state.history);
              setPlacement(null);
              stage.current?.querySelector<HTMLElement>('.hq-canvas')?.focus({ preventScroll: true });
              announce(undone ? 'Placement undone.' : 'This placement’s Undo has expired.');
            } }} />
        </div>}
        {!showPlacement && readout && <span className="hq-canvas-readout" aria-hidden="true" title={readout}>{readout}</span>}
        {!showPlacement && ((!reviewActions && !flowAction) || (createFlow && state.selection.length > 1)) && <span className="hq-canvas-hint">{state.gesture?.kind === 'resize' ? 'Shift keeps proportions · Esc cancels'
          : state.gesture?.kind === 'move' ? `Hold ${platform === 'mac' ? '⌘' : 'Ctrl'} to ignore snapping`
          : linking.preparing ? 'Opening flow · Esc to cancel'
          : linking.keyboard ? !linking.view?.valid.length ? 'Place another saved screen to link to · Esc to cancel'
            : connectPort?.prepare ? 'Click a screen, or choose with arrows and press Enter' : 'Flow link · Tab or arrows to choose · Enter to continue · Esc to cancel'
          : linking.linking ? 'Drop on a highlighted screen · Esc to cancel'
          : selectedLink ? (connection ? 'Board only · Delete to remove' : editableHotspot ? 'Saved flow · Enter or double-click to edit hotspot' : 'Saved flow link')
          : linking.armed ? 'Drag from one saved screen to another · Esc to stop'
          : linking.canLinkPair ? 'C to set a flow hotspot · Shift + C for board only'
          : tools.link ? 'Shift + C to link on the board only · Shift + 2 to fit'
          : state.selection.length === 1 && from && linking.enabled && connectPort?.canConnect(from) ? 'C to link in a flow · F2 to name · Shift + 2 to fit'
          : state.selection.length > 1 ? `${state.selection.length} selected · Shift + 2 to fit`
          : state.selection.length === 1 ? 'F2 to name · Shift + 2 to fit' : 'Space + drag to pan · Shift + 1 to fit'}</span>}
      </div>
    </div>
    <div className="hq-sr-only" role="status" aria-live="polite" data-hq-canvas-live>{spoken}</div>
  </div>;
}
