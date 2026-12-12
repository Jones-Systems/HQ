import { useCallback, useLayoutEffect, useMemo, useRef, useState, type Dispatch, type MutableRefObject } from 'react';
import { useToast } from '@hq/ui';
import { createActionLog, type LoggedAction, type LogOutcome } from '../action-log.ts';
import { itemAt, orderTargets, stepTarget, type ConnectOutcome, type ConnectPort, type ConnectPreparation, type ConnectResult, type ConnectView, type HotspotDraft, type RetargetChoice, type RetargetChoices } from '../connect.ts';
import type { CanvasItemId, NodeId, Placement, Point, Rect } from '../contract.ts';
import type { ResolvedLink } from '../links.ts';
import { type CanvasAction, type CanvasState } from '../controller.ts';
import { keyCommand } from '../input.ts';

interface Linking {
  readonly from: NodeId;
  readonly target: NodeId | null;
  readonly pointer: Point | null;
  readonly via: 'keyboard' | 'pointer';
}

export interface FlowChoice {
  readonly from: Placement;
  readonly to: Placement;
  readonly flows: readonly { readonly id: string; readonly title: string }[];
}

interface HotspotEdit {
  readonly from: Placement;
  readonly to: Placement;
  readonly draft: HotspotDraft;
}

function stillPlaced(state: CanvasState, port: ConnectPort | undefined, original: Placement) {
  const card = state.history.present.items.find((item) => item.id === original.id);
  return !!card && !card.hidden && card.ref.providerId === original.ref.providerId
    && card.ref.entityId === original.ref.entityId && card.ref.revision === original.ref.revision && !!port?.canConnect(card);
}

/** A broken link being given a new target: which one, and the places it could go. */
export interface RetargetOffer {
  readonly flow: string;
  readonly hotspot: string;
  readonly choices: RetargetChoices;
}

export interface UseConnectArgs {
  readonly linkOnBoard: (from: CanvasItemId, to: CanvasItemId) => void;
  readonly port: ConnectPort | undefined;
  readonly state: CanvasState;
  readonly stateRef: MutableRefObject<CanvasState>;
  readonly dispatch: Dispatch<CanvasAction>;
  /** The visible cards, in drawing order. */
  readonly placements: readonly Placement[];
  readonly titleOf: (id: string) => string;
  readonly announce: (text: string) => void;
}

/**
 * Linking two cards, and the one Undo that covers it. The board owns the gesture and the words; writing the link is the
 * `ConnectPort`'s job. A link written through the port goes on an action log beside the arrangement's own history, and
 * Undo and Redo (keys, toolbar, toast) pop whichever came last across both.
 */
export function useConnect({ port, state, stateRef, dispatch, placements, titleOf, announce, linkOnBoard }: UseConnectArgs) {
  const toast = useToast();
  const log = useRef(createActionLog()).current;
  const [, setVersion] = useState(0);
  const bump = useCallback(() => setVersion((version) => version + 1), []);
  const enabled = port !== undefined && !state.readOnly;
  const previousEdit = useRef(state.editSequence);
  useLayoutEffect(() => {
    if (previousEdit.current === state.editSequence) return;
    previousEdit.current = state.editSequence;
    log.clearRedo();
  }, [state.editSequence, log]);

  const [armed, setArmed] = useState(false);
  const linkingRef = useRef<Linking | null>(null);
  const [linking, setLinkingState] = useState<Linking | null>(null);
  const setLinking = useCallback((next: Linking | null) => { linkingRef.current = next; setLinkingState(next); }, []);
  const [choice, setChoice] = useState<FlowChoice | null>(null);
  const [offer, setOffer] = useState<RetargetOffer | null>(null);
  const [hotspot, setHotspot] = useState<HotspotEdit | null>(null);
  // Escape invalidates read-only preparation. Once Save starts, its real outcome must be reconciled.
  const opening = useRef<symbol | null>(null);
  const [preparing, setPreparing] = useState(false);
  useLayoutEffect(() => {
    if (!enabled) {
      setPreparing(false); setHotspot(null); setChoice(null); setOffer(null); setLinking(null); setArmed(false);
    }
    return () => { opening.current = null; };
  }, [enabled, setLinking]);

  const byId = useCallback((id: string) => placements.find((placement) => placement.id === id) ?? null, [placements]);
  // A layout drag changes placements every frame. Resolve eligibility only when starting a link,
  // then keep its ordered targets while the pointer moves.
  const orderFor = useMemo(() => {
    let cached: { source: Placement; targets: ReturnType<typeof orderTargets> } | undefined;
    return (from: Placement) => {
      if (cached && cached.source === from) return cached.targets;
      const connectable = port ? placements.filter((placement) => port.canConnect(placement)
        && (placement.ref.providerId !== from.ref.providerId || placement.ref.revision !== from.ref.revision)) : [];
      cached = { source: from, targets: orderTargets(from, connectable) };
      return cached.targets;
    };
  }, [port, placements]);

  const showOutcome = useCallback((outcome: LogOutcome | null) => {
    if (outcome === null) return;
    bump();
    if (outcome.kind === 'refused') {
      toast.show({ tone: 'warning', title: outcome.message, ...(outcome.open ? { action: { label: 'Open in Flows', onAction: outcome.open } } : {}) });
      announce(outcome.message);
      return;
    }
    const said = `${outcome.kind === 'undid' ? 'Undid' : 'Redid'}: ${outcome.action.summary}`;
    toast.show({ tone: 'info', title: said });
    announce(said);
  }, [announce, bump, toast]);

  const historyBusy = useRef(false);
  const runHistory = useCallback(async (run: () => Promise<LogOutcome | null>) => {
    if (historyBusy.current || stateRef.current.readOnly) return;
    historyBusy.current = true;
    const before = stateRef.current.editSequence;
    try {
      const outcome = await run();
      if (before !== stateRef.current.editSequence) log.clearRedo();
      showOutcome(outcome);
    }
    catch { toast.error('Could not confirm the flow change. Check the flow before trying again.'); }
    finally { historyBusy.current = false; }
  }, [log, showOutcome, stateRef, toast]);

  /** A write that landed goes on the log and gets a toast with Undo; other outcomes explain whether the write was refused or uncertain. */
  const settle = useCallback((result: Exclude<ConnectResult, { status: 'choose-flow' }>, said: string) => {
    if (result.status === 'linked') {
      const entry: LoggedAction = { summary: result.summary, marker: stateRef.current.editDepth, undo: result.undo, redo: result.redo };
      log.push(entry);
      dispatch({ type: 'clear-redo' });
      bump();
      toast.show({ tone: 'success', title: result.message ?? said, action: { label: 'Undo', onAction: () => { void runHistory(() => log.undoEntry(entry)); } } });
      announce(result.spoken);
      return;
    }
    toast.show({ tone: result.status === 'failed' ? 'danger' : result.status === 'not-in-a-flow' ? 'info' : 'warning', title: result.message });
    announce(result.message);
  }, [announce, bump, dispatch, log, stateRef, toast, runHistory]);

  const currentPair = useCallback((from: Placement, to: Placement) => {
    const current = stateRef.current;
    return !current.readOnly && !current.gesture && stillPlaced(current, port, from) && stillPlaced(current, port, to);
  }, [port, stateRef]);

  const report = useCallback(async (from: Placement, to: Placement, flowId?: string, linkId?: string) => {
    if (!port || historyBusy.current || opening.current || hotspot) return;
    const changed = { status: 'changed' as const, message: 'The screens changed. Select two available saved versions and try again.' };
    if (!currentPair(from, to)) { settle(changed, ''); return; }
    let result: ConnectResult | ConnectPreparation;
    if (port.prepare) {
      const token = Symbol();
      opening.current = token;
      setPreparing(true);
      try { result = await port.prepare(from, to, flowId, linkId); }
      catch { result = { status: 'failed', message: 'Couldn’t open the link. Check the saved flow and try again.' }; }
      if (opening.current !== token) return;
      opening.current = null;
      setPreparing(false);
      if (!currentPair(from, to)) { settle(changed, ''); return; }
      if (result.status === 'place-hotspot') {
        if (result.draft.sourceVersion !== from.ref.revision) { settle(changed, ''); return; }
        setHotspot({ from, to, draft: result.draft });
        return;
      }
    } else {
      try { result = await port.link(from, to, flowId); }
      catch { result = { status: 'uncertain', message: 'Couldn’t confirm the save. Check the flow before trying again.' }; }
    }
    if (result.status === 'not-in-a-flow') {
      toast.show({ tone: 'info', title: result.message, action: { label: 'Link on board', onAction: () => linkOnBoard(from.id, to.id) } });
      announce(result.message);
      return;
    }
    if (result.status === 'choose-flow') {
      setChoice({ from, to, flows: result.flows });
      announce('Choose which flow gets this link.');
      return;
    }
    settle(result, `Linked ${titleOf(from.id)} → ${titleOf(to.id)} in ${result.status === 'linked' ? result.flowTitle : ''}`);
  }, [announce, currentPair, hotspot, linkOnBoard, port, settle, titleOf, toast]);

  const saveHotspot = async (rect: Rect): Promise<ConnectOutcome> => {
    if (!hotspot || !currentPair(hotspot.from, hotspot.to)) {
      return { status: 'changed', message: 'The screens changed. Close this editor and select the saved versions again.' };
    }
    if (historyBusy.current) return { status: 'refused', message: 'A flow change is in progress. Wait for it to finish.' };
    historyBusy.current = true;
    try {
      const { draft } = hotspot;
      const result = await draft.save(rect);
      if (result.status === 'linked') {
        setHotspot(null);
        settle(result, `Linked ${draft.sourceTitle} → ${draft.targetTitle} in ${result.flowTitle}`);
      }
      return result;
    } finally { historyBusy.current = false; }
  };

  const startRetarget = useCallback(async (flow: string, hotspot: string) => {
    const retarget = port?.retarget;
    if (retarget === undefined || state.readOnly) return;
    const choices = await retarget.options(flow, hotspot);
    if (choices === null) {
      const message = 'That link is no longer in the flow, so there is nothing to change.';
      toast.show({ tone: 'warning', title: message });
      announce(message);
      return;
    }
    setOffer({ flow, hotspot, choices });
    announce(`Where should ${choices.label} go? Choose a screen, Back, or leaving the flow. Escape cancels.`);
  }, [announce, port, state.readOnly, toast]);

  const applyRetarget = useCallback(async (picked: RetargetChoice) => {
    const pending = offer, retarget = port?.retarget;
    setOffer(null);
    if (pending === null || retarget === undefined || stateRef.current.readOnly || historyBusy.current) return;
    historyBusy.current = true;
    try {
      const result = await retarget.apply(pending.flow, pending.hotspot, picked, pending.choices.revision);
      if (result.status !== 'choose-flow') settle(result, `${pending.choices.label} now goes somewhere new`);
    } catch {
      settle({ status: 'uncertain', message: 'Couldn’t confirm the save. Check the flow before trying again.' }, '');
    } finally { historyBusy.current = false; }
  }, [offer, port, settle, stateRef]);

  const cancel = useCallback((spoken = 'Nothing was linked.') => { setLinking(null); announce(spoken); }, [announce, setLinking]);

  const finish = useCallback((fromId: NodeId, toId: NodeId | null) => {
    setLinking(null);
    const from = byId(fromId), to = toId === null ? null : byId(toId);
    if (from === null || to === null) { announce('Nothing was linked.'); return; }
    void report(from, to);
  }, [announce, byId, report, setLinking]);

  const targetAt = useCallback((from: NodeId, world: Point): NodeId | null => {
    const over = itemAt(placements, world);
    const source = byId(from);
    return over !== null && source !== null && over.id !== from && orderFor(source).includes(over.id as NodeId) ? over.id as NodeId : null;
  }, [byId, orderFor, placements]);

  const startKeyboard = useCallback((from: Placement) => {
    const first = orderFor(from)[0] ?? null;
    setLinking({ from: from.id as NodeId, target: first, pointer: null, via: 'keyboard' });
    announce(first === null
      ? `Connecting from ${titleOf(from.id)}. There is no other screen on the board to link to.`
      : `Connecting from ${titleOf(from.id)}. Choose a target with Tab or the arrow keys. Target: ${titleOf(first)}.`);
  }, [announce, orderFor, setLinking, titleOf]);

  // Only offer a click-to-choose destination when the host previews the hotspot before writing.
  const startFromSelection = (from: Placement) => {
    const current = stateRef.current;
    if (!port?.prepare || current.readOnly || current.gesture || current.selection.length !== 1 || current.selection[0] !== from.id
      || !stillPlaced(current, port, from) || linkingRef.current || choice || offer || hotspot || opening.current) return;
    startKeyboard(from);
  };

  // A selected pair uses the same direction as Shift+C. Only an interactive host can preview it before writing.
  const pair = useMemo(() => {
    const [first, second] = state.selection;
    if (!enabled || !port?.prepare || state.selection.length !== 2 || !first || !second) return null;
    const from = byId(first), to = byId(second);
    return from && to && from.ref.revision !== to.ref.revision && port.canConnect(from) && port.canConnect(to) ? { from, to } : null;
  }, [byId, enabled, port, state.selection]);
  const toggleArmed = () => {
    if (!armed && pair) { void report(pair.from, pair.to); return; }
    setArmed(!armed);
    announce(armed ? 'Connect tool off.' : 'Connect tool on. Drag from one screen to another to link them. Press Escape to stop.');
  };

  const view: ConnectView | undefined = !enabled ? undefined : {
    armed,
    from: linking?.from ?? null,
    target: linking?.target ?? null,
    pointer: linking?.pointer ?? null,
    valid: linking === null ? [] : (byId(linking.from) ? orderFor(byId(linking.from)!) : []),
    onKey: (event) => {
      const current = linkingRef.current;
      if (choice || offer || hotspot || opening.current) return false;
      if (current?.via === 'keyboard') {
        const order = byId(current.from) ? orderFor(byId(current.from)!) : [];
        const step = (direction: 1 | -1) => {
          const next = stepTarget(order, current.target, direction);
          setLinking({ ...current, target: next });
          if (next !== null) announce(`Target: ${titleOf(next)}.`);
        };
        switch (event.key) {
          case 'Tab': step(event.shiftKey ? -1 : 1); return true;
          case 'ArrowRight': case 'ArrowDown': step(1); return true;
          case 'ArrowLeft': case 'ArrowUp': step(-1); return true;
          case 'Enter': case ' ':
            if (current.target === null) announce('There is no target to link to.'); else finish(current.from, current.target);
            return true;
          case 'Escape': cancel(); return true;
          default: return false;
        }
      }
      if (event.key === 'Escape' && (current !== null || armed)) {
        if (current !== null) cancel(); else { setArmed(false); announce('Connect tool off.'); }
        return true;
      }
      if (event.ctrlKey || event.metaKey || event.altKey || event.shiftKey || (event.key !== 'c' && event.key !== 'C')) return false;
      const [only] = stateRef.current.selection;
      const selected = stateRef.current.selection.length === 1 && only !== undefined ? byId(only) : null;
      if (selected !== null && port?.canConnect(selected)) { startKeyboard(selected); return true; }
      toggleArmed();
      return true;
    },
    onPointerStart: (id, altKey) => {
      const pending = linkingRef.current;
      if (pending?.via === 'keyboard' && port?.prepare) {
        const from = byId(pending.from);
        if (!from || !orderFor(from).includes(id)) { cancel(); return true; }
        setLinking({ from: pending.from, target: id, pointer: null, via: 'pointer' });
        return true;
      }
      if (!armed && !altKey) return false;
      if (opening.current || choice || offer || hotspot) return true;
      const placement = byId(id);
      if (placement === null || !port?.canConnect(placement)) {
        if (!armed) return false;
        const message = 'Start a flow link on a saved screen. Press Escape to move other items.';
        toast.show({ tone: 'info', title: message });
        announce(message);
        return true;
      }
      setLinking({ from: id, target: null, pointer: null, via: 'pointer' });
      return true;
    },
    onPointerMove: (world) => {
      const current = linkingRef.current;
      if (current === null || current.via !== 'pointer') return;
      setLinking({ ...current, pointer: world, target: targetAt(current.from, world) });
    },
    onPointerEnd: (world) => {
      const current = linkingRef.current;
      if (current === null || current.via !== 'pointer') return;
      finish(current.from, targetAt(current.from, world));
    },
    onCancel: () => { if (linkingRef.current !== null) cancel(); },
  };

  /** Undo and Redo from any source reach the newest entry across the arrangement and the flow log. */
  const guardedDispatch = useCallback((action: CanvasAction) => {
    const current = stateRef.current;
    const edits = current.editDepth;
    const command = action.type === 'key' ? keyCommand(action.input, action.platform, current.selection.length > 0) : null;
    const undo = action.type === 'undo' || command?.kind === 'undo';
    const redo = action.type === 'redo' || command?.kind === 'redo';
    if ((undo || redo) && (historyBusy.current || current.gesture || current.readOnly)) return;
    if (undo && log.canUndo(edits)) { void runHistory(() => log.undo(edits)); return; }
    if (redo && log.canRedo(edits)) { void runHistory(() => log.redo(edits)); return; }
    dispatch(action);
  }, [dispatch, log, runHistory, stateRef]);

  const undoPlacement = useCallback((history: CanvasState['history']): boolean => {
    const current = stateRef.current;
    if (current.history !== history || current.readOnly || current.gesture !== null || historyBusy.current || log.canUndo(current.editDepth)) return false;
    dispatch({ type: 'undo' });
    return true;
  }, [dispatch, log, stateRef]);

  const edits = state.editDepth;
  return {
    view,
    startFromSelection,
    keyboard: linking?.via === 'keyboard',
    canLinkPair: !!pair,
    preparing,
    cancelPreparation: () => { opening.current = null; setPreparing(false); announce('Nothing was linked.'); },
    hotspot,
    saveHotspot,
    cancelHotspot: () => { setHotspot(null); announce('Nothing was changed.'); },
    editLink: enabled && port?.prepare ? (item: ResolvedLink) => {
      if (!item.connection && item.link.flow) void report(item.from, item.to, item.link.flow, item.link.id);
    } : undefined,
    armed: enabled && armed,
    toggleArmed,
    choice,
    choose: (flowId: string) => { const pending = choice; setChoice(null); if (pending !== null) void report(pending.from, pending.to, flowId); },
    cancelChoice: () => { setChoice(null); announce('Nothing was linked.'); },
    offer,
    startRetarget: (flow: string, hotspot: string) => { void startRetarget(flow, hotspot); },
    applyRetarget: (picked: RetargetChoice) => { void applyRetarget(picked); },
    cancelRetarget: () => { setOffer(null); announce('Nothing was changed.'); },
    canRetarget: enabled && port?.retarget !== undefined,
    dispatch: guardedDispatch,
    undoPlacement,
    canUndo: log.canUndo(edits),
    canRedo: state.editSequence === previousEdit.current && log.canRedo(edits),
    linking: linking !== null,
    enabled,
  };
}
