import { createPortal } from 'react-dom';
import { useClaimInspector, useInspectorSlot } from '../../../ui/src/inspector-slot.tsx';
import { SecondaryBar, SecondaryPanel } from '../../../ui/src/secondary-panels.tsx';
import { useCallback, useEffect, useMemo, useReducer, useRef, useState, type ReactNode } from 'react';
import { Button, StatusIndicator, useToast } from '@hq/ui';
import type { ConnectPort, RetargetChoices } from '../connect.ts';
import type { CanvasId, CanvasStoragePort, IdPort, ProjectId } from '../contract.ts';
import { serializeSession, visibleArrangement, type CanvasSession, type CanvasState } from '../controller.ts';
import { fallbackTitle, inspect } from '../inspector.ts';
import { flowChipStates, resolveBeads, resolveLinks, resolveStubs, type CanvasBead, type CanvasFlowChip, type CanvasLink, type CanvasStub } from '../links.ts';
import type { ProviderRegistry } from '../providers.ts';
import { CanvasView, detectPlatform, faceBody, type CanvasItemRenderer } from './CanvasView.tsx';
import { Inspector, type LinkInspection } from './Inspector.tsx';
import { Toolbar } from './Toolbar.tsx';
import { useCanvasDocument, type SaveStatus } from './useCanvasDocument.ts';
import { useConnect, type RetargetOffer } from './useConnect.ts';
import type { RetargetChoice } from '../connect.ts';

export interface CanvasWorkspaceProps {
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
  /**
   * Links between screens, derived from a saved flow. Drawn between the placed items they join, selectable, and listed
   * in the inspector. They are never stored with the arrangement, and one whose end isn't on the board is left out.
   */
  readonly links?: readonly CanvasLink[];
  /** Each saved flow's step number for a version, drawn as a bead on the card that pins it. Never stored. */
  readonly beads?: readonly CanvasBead[];
  /** Links that leave a card without reaching another placed card: back, out of the flow, broken. Never stored. */
  readonly stubs?: readonly CanvasStub[];
  /** The project's saved flows as toolbar chips; a click focuses one (session-only, never stored). */
  readonly flows?: readonly CanvasFlowChip[];
  /**
   * How a link made on the board is written (into a saved flow, by the host). Absent when the board can't link, and the
   * board then shows no link tool. The board stores nothing of a link itself.
   */
  readonly connect?: ConnectPort;
}

/** Asks which flow gets a link when the source screen is in several. Nothing is written until a row is chosen. */
function FlowChooser({ choice, titleOf, onChoose, onCancel }: {
  readonly choice: NonNullable<ReturnType<typeof useConnect>['choice']>;
  readonly titleOf: (id: string) => string;
  readonly onChoose: (flowId: string) => void;
  readonly onCancel: () => void;
}) {
  const first = useRef<HTMLButtonElement>(null);
  useEffect(() => { first.current?.focus(); }, []);
  return <div className="hq-canvas-chooser" role="dialog" aria-label="Add this link to which flow?" onKeyDown={(event) => { if (event.key === 'Escape') { event.stopPropagation(); onCancel(); } }}>
    <p>Add the link from {titleOf(choice.from.id)} to {titleOf(choice.to.id)} to which flow?</p>
    <ul>{choice.flows.map((flow, at) => <li key={flow.id}><button type="button" ref={at === 0 ? first : undefined} className="hq-canvas-chooser-row" onClick={() => onChoose(flow.id)}>{flow.title}</button></li>)}</ul>
    <Button size="sm" variant="ghost" onClick={onCancel}>Cancel</Button>
  </div>;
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
export function CanvasWorkspace({ projectId, canvasId, storage, registry, ids, renderers, banner, session, onSessionChange, links: sourceLinks, beads: sourceBeads, stubs: sourceStubs, flows: sourceFlows, connect: connectPort }: CanvasWorkspaceProps) {
  const { state, dispatch: rawDispatch, status, retry } = useCanvasDocument(storage, canvasId, projectId, session);
  const registryVersion = useRegistryVersion(registry);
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
  const nameOf = (id: string) => {
    const placement = arrangement.items.find((item) => item.id === id);
    if (!placement) return id;
    const description = registry.describe(placement.ref);
    return description.status === 'ready' ? description.descriptor.title : fallbackTitle(placement.ref);
  };
  // Toasts and announcements name a card by its view, not its full caption ("Cart (mobile)", not "Cart (mobile) · First pass (sample)").
  const shortName = (id: string) => nameOf(id).split(' · ')[0] ?? nameOf(id);
  const linking = useConnect({ port: connectPort, state, stateRef, dispatch: rawDispatch, placements: visible, titleOf: shortName, announce });
  // One Undo covers the arrangement and the links written into flows: every dispatch from the surface and toolbar goes through it.
  const dispatch = linking.dispatch;
  const model = useMemo(() => inspect(arrangement, state.selection, registry), [arrangement, state.selection, registry, registryVersion]);

  useEffect(() => {
    if (status.kind !== 'loading') onSessionChange?.(serializeSession(state));
  }, [state.camera, state.selection, state.focusId, status.kind]);

  // Links follow their frames, so a drag moves them. One thing is selected at a time: a link, or items.
  const resolved = useMemo(() => resolveLinks(arrangement, sourceLinks ?? []), [arrangement, sourceLinks]);
  const beads = useMemo(() => resolveBeads(arrangement, sourceBeads ?? []), [arrangement, sourceBeads]);
  // A broken link's pill asks where it should go (when the host can rewrite links); the others open their flow.
  const retargetRef = useRef(linking.startRetarget);
  retargetRef.current = linking.startRetarget;
  const canRetarget = linking.canRetarget;
  const stubs = useMemo(() => resolveStubs(arrangement, (sourceStubs ?? []).map((stub) => stub.kind === 'broken' && canRetarget && stub.flow !== undefined && stub.hotspot !== undefined
    ? { ...stub, action: 'Choose where it goes', open: () => retargetRef.current(stub.flow!, stub.hotspot!) } : stub), sourceLinks ?? []), [arrangement, sourceStubs, sourceLinks, canRetarget]);
  // Focus is for this session only: it changes what is drawn, never the arrangement or the flow.
  const chipStates = useMemo(() => flowChipStates(arrangement, sourceFlows ?? []), [arrangement, sourceFlows]);
  const [focusedFlow, setFocusedFlow] = useState<string | null>(null);
  const focused = chipStates.find((item) => item.chip.id === focusedFlow) ?? null;
  const focus = useMemo(() => (focused === null ? undefined : { flow: focused.chip.id, inside: new Set(focused.cards) }), [focused]);
  useEffect(() => { if (focusedFlow !== null && focused === null) setFocusedFlow(null); }, [focusedFlow, focused]);
  const [linkId, setLinkId] = useState<string | null>(null);
  const selectedLink = resolved.find((item) => item.link.id === linkId) ?? null;
  useEffect(() => { if (state.selection.length > 0) setLinkId(null); }, [state.selection]);
  const titleOf = (id: string) => {
    const placement = arrangement.items.find((item) => item.id === id);
    if (!placement) return id;
    const description = registry.describe(placement.ref);
    return description.status === 'ready' ? description.descriptor.title : fallbackTitle(placement.ref);
  };
  const inspection: LinkInspection | undefined = sourceLinks === undefined ? undefined : {
    all: resolved, selected: selectedLink, titleOf,
    onSelectLink: (id) => { setLinkId(id); if (id !== null) dispatch({ type: 'select', ids: [] }); },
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

  // The toast binds to the committed arrangement history for this placement or batch of copies.
  const pendingPlacement = useRef<{ title: string; count: number; beside?: string; before: CanvasState['history'] } | null>(null);
  const placed = (notice: { readonly title: string; readonly count: number; readonly beside?: string }) => {
    pendingPlacement.current = { ...notice, before: state.history };
  };
  useEffect(() => {
    const notice = pendingPlacement.current;
    if (notice === null) return;
    pendingPlacement.current = null;
    const { title, count, beside, before } = notice;
    const history = state.history;
    if (count < 1 || history === before || history.past.at(-count) !== before.present) return;
    toast.show({ tone: 'success', title: beside !== undefined ? `Added “${title}” beside ${beside} (no room inside)` : count === 1 ? `Added “${title}” to the board` : `Added ${title}`,
      description: 'Selected and in view. Drag to place it.',
      action: { label: 'Undo', onAction: () => {
        if (!linking.undoPlacement(history, count)) toast.show({ tone: 'info', title: 'This placement’s Undo has expired.' });
      } } });
  }, [state.history, linking.undoPlacement, toast]);

  // The selected item's capture, drawn small by the same renderer as its frame.
  const preview = useMemo(() => {
    if (model.kind !== 'item') return null;
    const placement = arrangement.items.find((item) => item.id === model.id);
    const description = placement ? registry.describe(placement.ref) : null;
    const renderer = placement ? renderers?.[placement.ref.providerId] : undefined;
    return placement && description?.status === 'ready' && renderer ? faceBody(renderer(description.descriptor, placement)) : null;
  }, [model, arrangement, registry, renderers, registryVersion]);

  const inspector = <Inspector model={model} selection={state.selection} gridSize={arrangement.grid.size} gridSnap={arrangement.grid.snap}
    readOnly={state.readOnly} hiddenIds={arrangement.items.filter((item) => item.hidden).map((item) => item.id)} preview={preview} dispatch={dispatch}
    {...(inspection ? { links: inspection } : {})} {...(slot !== undefined ? { label: 'Selection' } : {})} />;

  return <div className="hq-canvas-workspace" onKeyDownCapture={(event) => {
    // Escape leaves focus first, unless a link is being made (that Escape cancels the link).
    if (event.key === 'Escape' && focusedFlow !== null && !linking.linking && !linking.armed && !linking.choice) { event.stopPropagation(); event.preventDefault(); setFocusedFlow(null); announce('Left focus.'); }
  }}>
    <SecondaryBar name="canvas-tools" label="Canvas tools"><Toolbar state={state} dispatch={dispatch} registry={registry} projectId={projectId} ids={ids} platform={platform} onPlaced={placed}
      extraUndo={linking.canUndo} extraRedo={linking.canRedo}
      {...(chipStates.length > 0 ? { flows: { chips: chipStates.map((item) => ({ id: item.chip.id, title: item.chip.title, placed: item.placed, total: item.total, issues: item.chip.issues, focused: item.chip.id === focusedFlow, ...(item.chip.open ? { open: item.chip.open } : {}) })), onFocus: (id: string) => { setFocusedFlow(id === focusedFlow ? null : id); announce(id === focusedFlow ? 'Left focus.' : `Focused on ${chipStates.find((item) => item.chip.id === id)?.chip.title ?? 'the flow'}. Escape leaves focus.`); } } } : {})} {...(linking.enabled ? { linkTool: { armed: linking.armed, onToggle: linking.toggleArmed } } : {})} /></SecondaryBar>
    {focused !== null && <div className="hq-canvas-focus-banner" role="status"><strong>Focused on {focused.chip.title}</strong><span> · {focused.total} {focused.total === 1 ? 'screen' : 'screens'} · Esc to leave</span></div>}
    {banner && <div className="hq-canvas-banner">{banner}</div>}
    <div className="hq-canvas-body">
      <CanvasView state={state} dispatch={dispatch} registry={registry} platform={platform} renderers={renderers} settled={status.kind !== 'loading'}
        links={resolved} beads={beads} stubs={stubs} {...(linking.view ? { connect: linking.view } : {})} {...(focus ? { focus } : {})} selectedLinkId={selectedLink?.link.id ?? null} onSelectLink={setLinkId} />
      {linking.offer !== null && <RetargetPanel offer={linking.offer} onApply={linking.applyRetarget} onCancel={linking.cancelRetarget} />}
      {linking.choice !== null && <FlowChooser choice={linking.choice} titleOf={nameOf} onChoose={linking.choose} onCancel={linking.cancelChoice} />}
      {slot === undefined ? <SecondaryPanel name="canvas-inspector" label="Canvas inspector" initial={256}>{inspector}</SecondaryPanel>
        : slot.element === null ? null : createPortal(inspector, slot.element)}
    </div>
    <div className="hq-canvas-status" data-status={status.kind}><SaveState status={status} retry={retry} /></div>
    <div className="hq-sr-only" role="status" aria-live="polite" data-hq-canvas-live>{spoken}</div>
  </div>;
}
