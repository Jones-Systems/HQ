/**
 * Linking two screens from the board. The board never stores a link: connecting writes a real hotspot into one of the
 * project's saved flows through the flows module's own operations (`addScreen`, `addHotspot`) and `repository.save`, so
 * the player, Outline and Storyboard see it at once and a link can't disagree with the flow it lives in.
 *
 * `planConnect` is pure: it decides which flow to write to and returns the revised document, or says why it can't.
 * `commitConnect` saves it and returns a log entry; `reverseEntry` and `reapplyEntry` undo and redo it, but only while the
 * flow is still exactly as that edit left it (compared by digest), so an undo can never discard someone else's change.
 */
import type { FlowDocument, FlowId, Hotspot, Screen, ScreenId, Viewport } from '../../flows/src/contract.ts';
import { hotspotId, screenId } from '../../flows/src/contract.ts';
import { addHotspot, addScreen, declareRoute, retargetHotspot } from '../../flows/src/editor.ts';
import { deriveEdges, indexFlow } from '../../flows/src/edges.ts';
import { jcsDigest } from '../../flows/src/jcs.ts';
import type { FlowRepository } from '../../flows/src/repository.ts';
import { writeFlowRevision } from './flow-write.ts';

/** What the board knows about one end: the version a card pins, and the capture record that version came from. */
export interface ConnectEnd {
  readonly versionId: string;
  readonly title: string;
  readonly route: string;
  readonly viewport: Viewport;
  readonly captureDigest?: string;
}

export interface ConnectRequest {
  readonly flows: readonly FlowDocument[];
  readonly from: ConnectEnd;
  readonly to: ConnectEnd;
  /** Set once the owner has picked a flow, when the source screen is in several. */
  readonly flowId?: string;
  readonly newId: (prefix: 'screen' | 'hotspot') => string;
}

export type ConnectPlan =
  | {
    readonly status: 'ready';
    readonly before: FlowDocument;
    readonly after: FlowDocument;
    readonly flowTitle: string;
    readonly label: string;
    readonly hotspotId: string;
    /** True when the target had no step in the flow yet and one was added for it. */
    readonly addedScreen: boolean;
  }
  | { readonly status: 'choose-flow'; readonly flows: readonly { readonly id: string; readonly title: string }[] }
  | { readonly status: 'not-in-a-flow' }
  | { readonly status: 'refused'; readonly reason: string };

export const CONNECT_ANIMATION = 'push';
export const CONNECT_DURATION_MS = 240;
const MAX_LABEL = 160;

/** The label a new link starts with: "To Payment", cut to the label limit on a word. */
export function linkLabel(title: string): string {
  const full = `To ${title.trim()}`;
  return full.length <= MAX_LABEL ? full : `${full.slice(0, MAX_LABEL - 1).trimEnd()}…`;
}

/** The flows that have a step for this version, in the order given. */
export function flowsHolding(flows: readonly FlowDocument[], versionId: string): readonly FlowDocument[] {
  return flows.filter((flow) => flow.screens.some((screen) => screen.versionId === versionId));
}

/** Declares the target's route, and state if it needs one, so the screen added for it validates. Returns the state to use. */
function withRoute(flow: FlowDocument, end: ConnectEnd): { readonly flow: FlowDocument; readonly state: string } | { readonly error: string } {
  const taken = (state: string) => flow.screens.some((screen) => screen.route === end.route && screen.state === state);
  const declared = flow.routes.find((route) => route.route === end.route);
  const state = !taken('default') ? 'default' : end.versionId;
  if (declared?.states.includes(state)) return { flow, state };
  const result = declareRoute(flow, { route: end.route, states: [...(declared?.states ?? []), state] });
  return result.ok ? { flow: result.flow, state } : { error: result.errors.join('; ') };
}

export function planConnect(request: ConnectRequest): ConnectPlan {
  const { from, to } = request;
  if (from.versionId === to.versionId) return { status: 'refused', reason: 'A screen can’t link to itself here. Choose another screen.' };
  const holding = flowsHolding(request.flows, from.versionId);
  if (holding.length === 0) return { status: 'not-in-a-flow' };
  const chosen = request.flowId === undefined ? (holding.length === 1 ? holding[0] : undefined) : holding.find((flow) => flow.id === request.flowId);
  if (chosen === undefined) {
    return request.flowId === undefined
      ? { status: 'choose-flow', flows: holding.map((flow) => ({ id: flow.id, title: flow.title })) }
      : { status: 'refused', reason: `${from.title} isn’t in that flow.` };
  }

  const source = chosen.screens.find((screen) => screen.versionId === from.versionId)!;
  let flow = chosen;
  let target = flow.screens.find((screen) => screen.versionId === to.versionId);
  const addedScreen = target === undefined;
  if (target === undefined) {
    const routed = withRoute(flow, to);
    if ('error' in routed) return { status: 'refused', reason: routed.error };
    const id: ScreenId = screenId(request.newId('screen'));
    const screen: Screen = { id, title: to.title, versionId: to.versionId as Screen['versionId'], route: to.route, state: routed.state, viewport: to.viewport, ...(to.captureDigest ? { captureDigest: to.captureDigest } : {}) };
    const added = addScreen(routed.flow, screen);
    if (!added.ok) return { status: 'refused', reason: added.errors.join('; ') };
    flow = added.flow;
    target = screen;
  }
  // However an existing link names its target (a screen, or a route and state), it already goes there.
  const reaching = deriveEdges(flow, indexFlow(flow));
  if (reaching.some((edge) => edge.from === source.id && edge.resolution.status === 'ok' && edge.resolution.to === target!.id)) {
    return { status: 'refused', reason: `${from.title} already links to ${to.title} in ${chosen.title}.` };
  }

  const label = linkLabel(to.title);
  const link: Hotspot = {
    id: hotspotId(request.newId('hotspot')), screenId: source.id, label,
    // Whole screen until an area is drawn: the link works from anywhere on the source.
    rect: { x: 0, y: 0, width: source.viewport.w, height: source.viewport.h },
    transition: { target: { kind: 'screen', screenId: target.id }, animation: CONNECT_ANIMATION, durationMs: CONNECT_DURATION_MS },
  };
  const written = addHotspot(flow, link);
  if (!written.ok) return { status: 'refused', reason: written.errors.join('; ') };
  return { status: 'ready', before: chosen, after: written.flow, flowTitle: chosen.title, label, hotspotId: link.id, addedScreen };
}

/** Where a link's target can be pointed: one of the flow's screens (not the one it leaves), back, or a web address. */
export type RetargetTo =
  | { readonly kind: 'screen'; readonly screenId: string }
  | { readonly kind: 'back' }
  | { readonly kind: 'external'; readonly url: string };

export type RetargetPlan =
  | {
    readonly status: 'ready';
    readonly before: FlowDocument;
    readonly after: FlowDocument;
    readonly flowTitle: string;
    readonly label: string;
    readonly hotspotId: string;
    /** What the link goes to now, in words: a screen's title, "Back", or the address's host. */
    readonly targetName: string;
  }
  | { readonly status: 'refused'; readonly reason: string };

/** The words for an address in a toast: its host, since a whole address is long and the full one is in the flow. */
export function hostOf(url: string): string {
  try { return new URL(url).host || url; } catch { return url; }
}

/** The screens a link can be pointed at, with which one it reaches now. Null when the link isn't in the flow. */
export function retargetChoices(flow: FlowDocument, hotspot: string): { readonly label: string; readonly screens: readonly { readonly id: string; readonly title: string; readonly detail: string; readonly current: boolean }[] } | null {
  const found = flow.hotspots.find((candidate) => candidate.id === hotspot);
  if (found === undefined) return null;
  const edge = deriveEdges(flow, indexFlow(flow)).find((candidate) => candidate.hotspotId === hotspot);
  const reaching = edge?.resolution.status === 'ok' ? edge.resolution.to : null;
  return {
    label: found.label,
    screens: flow.screens.filter((screen) => screen.id !== found.screenId)
      .map((screen) => ({ id: screen.id, title: screen.title, detail: screen.state === 'default' ? screen.route : `${screen.route} \u00b7 ${screen.state}`, current: screen.id === reaching })),
  };
}

/** Points an existing link somewhere else, keeping its transition's animation and duration. */
export function planRetarget(flow: FlowDocument, hotspot: string, to: RetargetTo): RetargetPlan {
  const found = flow.hotspots.find((candidate) => candidate.id === hotspot);
  if (found === undefined) return { status: 'refused', reason: 'That link is no longer in the flow.' };
  let target: Hotspot['transition']['target'];
  let targetName: string;
  switch (to.kind) {
    case 'screen': {
      const screen = flow.screens.find((candidate) => candidate.id === to.screenId);
      if (screen === undefined) return { status: 'refused', reason: 'That screen isn\u2019t in the flow.' };
      if (screen.id === found.screenId) return { status: 'refused', reason: 'A link can\u2019t go back to the screen it is on. Choose another.' };
      target = { kind: 'screen', screenId: screen.id }; targetName = screen.title;
      break;
    }
    case 'back': target = { kind: 'back' }; targetName = 'Back'; break;
    case 'external': target = { kind: 'external', url: to.url }; targetName = hostOf(to.url); break;
  }
  const written = retargetHotspot(flow, found.id, { ...found.transition, target });
  if (!written.ok) return { status: 'refused', reason: written.errors.join('; ') };
  return { status: 'ready', before: flow, after: written.flow, flowTitle: flow.title, label: found.label, hotspotId: found.id, targetName };
}

/** One flow edit on the board's action log. Undo and redo apply only while the flow is exactly as the last of them left it. */
export interface FlowEntry {
  readonly flowId: string;
  readonly flowTitle: string;
  /** What the owner sees in the toast and the live region, for example "linked Cart to Payment". */
  readonly summary: string;
  readonly before: FlowDocument;
  readonly after: FlowDocument;
  readonly beforeDigest: string;
  readonly afterDigest: string;
}

export type EntryOutcome =
  | { readonly status: 'done'; readonly entry: FlowEntry }
  | { readonly status: 'changed'; readonly flowTitle: string }
  | { readonly status: 'uncertain'; readonly flowTitle: string }
  | { readonly status: 'failed'; readonly reason: string };

type Store = Pick<FlowRepository, 'load' | 'save'>;

export async function commitConnect(store: Store, plan: { readonly before: FlowDocument; readonly after: FlowDocument }, summary: string): Promise<EntryOutcome> {
  try {
    const [beforeDigest, afterDigest] = await Promise.all([jcsDigest(plan.before), jcsDigest(plan.after)]);
    const entry = { flowId: plan.before.id, flowTitle: plan.before.title, summary, before: plan.before, after: plan.after, beforeDigest, afterDigest };
    return await swap(store, entry, 'before');
  } catch (error) {
    return { status: 'failed', reason: error instanceof Error ? error.message : 'The flow could not be saved.' };
  }
}

async function swap(store: Store, entry: FlowEntry, from: 'after' | 'before'): Promise<EntryOutcome> {
  const to = from === 'after' ? 'before' : 'after';
  try {
    const now = await store.load(entry.flowId as FlowId);
    const expectedDigest = from === 'after' ? entry.afterDigest : entry.beforeDigest;
    if (now.status !== 'ok' || await jcsDigest(now.flow) !== expectedDigest) return { status: 'changed', flowTitle: entry.flowTitle };
    const result = await writeFlowRevision(store, entry[to], now.revision, to === 'after' ? entry.afterDigest : entry.beforeDigest);
    switch (result.status) {
      case 'saved': return { status: 'done', entry };
      case 'conflict': return { status: 'changed', flowTitle: entry.flowTitle };
      case 'uncertain': return { status: 'uncertain', flowTitle: entry.flowTitle };
      case 'failed': return result;
    }
  } catch (error) {
    return { status: 'failed', reason: error instanceof Error ? error.message : 'The flow could not be saved.' };
  }
}

/** Puts the flow back as it was before the entry, if nothing has changed it since. */
export const reverseEntry = (store: Store, entry: FlowEntry): Promise<EntryOutcome> => swap(store, entry, 'after');
/** Applies the entry again, if the flow is still as it was before it. */
export const reapplyEntry = (store: Store, entry: FlowEntry): Promise<EntryOutcome> => swap(store, entry, 'before');
