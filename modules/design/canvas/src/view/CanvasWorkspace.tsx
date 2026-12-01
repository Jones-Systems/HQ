import { createPortal } from 'react-dom';
import { useClaimInspector, useInspectorSlot } from '../../../ui/src/inspector-slot.tsx';
import { SecondaryBar, SecondaryPanel } from '../../../ui/src/secondary-panels.tsx';
import { useEffect, useMemo, useReducer, useRef, useState, type ReactNode } from 'react';
import { StatusIndicator, useToast } from '@hq/ui';
import type { CanvasId, CanvasStoragePort, IdPort, ProjectId } from '../contract.ts';
import { serializeSession, visibleArrangement, type CanvasSession } from '../controller.ts';
import { fallbackTitle, inspect } from '../inspector.ts';
import { resolveBeads, resolveLinks, resolveStubs, type CanvasBead, type CanvasLink, type CanvasStub } from '../links.ts';
import type { ProviderRegistry } from '../providers.ts';
import { CanvasView, detectPlatform, faceBody, type CanvasItemRenderer } from './CanvasView.tsx';
import { Inspector, type LinkInspection } from './Inspector.tsx';
import { Toolbar } from './Toolbar.tsx';
import { useCanvasDocument, type SaveStatus } from './useCanvasDocument.ts';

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
export function CanvasWorkspace({ projectId, canvasId, storage, registry, ids, renderers, banner, session, onSessionChange, links: sourceLinks, beads: sourceBeads, stubs: sourceStubs }: CanvasWorkspaceProps) {
  const { state, dispatch, status, retry } = useCanvasDocument(storage, canvasId, projectId, session);
  const registryVersion = useRegistryVersion(registry);
  const platform = useMemo(detectPlatform, []);
  // Hosted in the Design chrome, the inspector is the chrome's one panel (and it is simply absent while that is hidden);
  // on its own, the canvas keeps a panel beside the surface.
  const slot = useInspectorSlot();
  useClaimInspector(slot, true);
  const toast = useToast();
  const arrangement = visibleArrangement(state);
  const model = useMemo(() => inspect(arrangement, state.selection, registry), [arrangement, state.selection, registry, registryVersion]);

  useEffect(() => {
    if (status.kind !== 'loading') onSessionChange?.(serializeSession(state));
  }, [state.camera, state.selection, state.focusId, status.kind]);

  // Links follow their frames, so a drag moves them. One thing is selected at a time: a link, or items.
  const resolved = useMemo(() => resolveLinks(arrangement, sourceLinks ?? []), [arrangement, sourceLinks]);
  const beads = useMemo(() => resolveBeads(arrangement, sourceBeads ?? []), [arrangement, sourceBeads]);
  const stubs = useMemo(() => resolveStubs(arrangement, sourceStubs ?? [], sourceLinks ?? []), [arrangement, sourceStubs, sourceLinks]);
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

  // Adding or duplicating says what happened and where; Undo takes it back in one press.
  const placed = ({ title, count, beside }: { readonly title: string; readonly count: number; readonly beside?: string }) => {
    toast.show({ tone: 'success', title: beside !== undefined ? `Added “${title}” beside ${beside} (no room inside)` : count === 1 ? `Added “${title}” to the board` : `Added ${title}`,
      description: 'Selected and in view. Drag to place it.',
      action: { label: 'Undo', onAction: () => { for (let step = 0; step < count; step += 1) dispatch({ type: 'undo' }); } } });
  };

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

  return <div className="hq-canvas-workspace">
    <SecondaryBar name="canvas-tools" label="Canvas tools"><Toolbar state={state} dispatch={dispatch} registry={registry} projectId={projectId} ids={ids} platform={platform} onPlaced={placed} /></SecondaryBar>
    {banner && <div className="hq-canvas-banner">{banner}</div>}
    <div className="hq-canvas-body">
      <CanvasView state={state} dispatch={dispatch} registry={registry} platform={platform} renderers={renderers} settled={status.kind !== 'loading'}
        links={resolved} beads={beads} stubs={stubs} selectedLinkId={selectedLink?.link.id ?? null} onSelectLink={setLinkId} />
      {slot === undefined ? <SecondaryPanel name="canvas-inspector" label="Canvas inspector" initial={256}>{inspector}</SecondaryPanel>
        : slot.element === null ? null : createPortal(inspector, slot.element)}
    </div>
    <div className="hq-canvas-status" data-status={status.kind}><SaveState status={status} retry={retry} /></div>
  </div>;
}
