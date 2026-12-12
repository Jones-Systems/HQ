/**
 * Unlike layout edges, playable links live only in a saved flow. Staging a hotspot changes neither document.
 * The flow authoring operations preserve the screen order, route defaults and existing branches.
 *
 * `planConnect` is pure: it decides which flow to write to and returns the revised document, or says why it can't.
 * `commitConnect` saves it and returns a log entry; `reverseEntry` and `reapplyEntry` undo and redo it, but only while the
 * flow is still exactly as that edit left it (compared by digest), so an undo can never discard someone else's change.
 */
import type { FlowDocument, FlowId, Hotspot, Rect, Screen, Viewport } from '../../flows/src/contract.ts';
import { hotspotId, screenId } from '../../flows/src/contract.ts';
import { appendVersion, fitsScreen, upsertLink, versionProblem } from '../../flows/src/authoring.ts';
import { retargetHotspot } from '../../flows/src/editor.ts';
import { parseFlow } from '../../flows/src/model.ts';
import { flowVersionLocation } from './capture-location.ts';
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
  readonly rect?: Rect;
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

type PreparedConnection = Exclude<ConnectPlan, { status: 'ready' }> | {
  readonly status: 'ready';
  readonly before: FlowDocument;
  readonly source: Screen;
  readonly label: string;
  readonly editing: boolean;
  readonly initial: Rect;
  readonly areas: readonly Hotspot[];
  readonly problem: (rect: Rect) => string | null;
  readonly apply: (rect: Rect) => Extract<ConnectPlan, { status: 'ready' | 'refused' }>;
};

function matchesPin(screen: Screen, end: ConnectEnd): boolean {
  const { w, h, dpr } = screen.viewport;
  return screen.versionId === end.versionId && flowVersionLocation(screen) === end.route
    && w === end.viewport.w && h === end.viewport.h && dpr === end.viewport.dpr
    && (screen.captureDigest === undefined || screen.captureDigest === end.captureDigest);
}

/** The player gives later hotspots priority. Never silently steal clicks from another branch. */
function areaProblem(rect: Rect, viewport: Viewport, others: readonly Hotspot[]): string | null {
  if (!fitsScreen(rect, viewport)) return 'Keep the hotspot inside the screen and enter a positive width and height.';
  const { x, y, width, height } = rect;
  if (width === viewport.w && height === viewport.h) return 'Choose a smaller area so the whole screen doesn’t act as a link.';
  const overlap = others.find(({ rect: box }) => x < box.x + box.width && box.x < x + width && y < box.y + box.height && box.y < y + height);
  if (overlap && overlap.rect.width === viewport.w && overlap.rect.height === viewport.h) {
    return `“${overlap.label}” covers this screen. Shrink that hotspot first on the board or in Flows.`;
  }
  return overlap ? `Overlaps “${overlap.label}”. Move or resize this hotspot to keep both links usable.` : null;
}

/** A button-sized suggestion for review, also used by callers without a drawing surface. */
function suggestedArea({ w, h }: Viewport, problem: (rect: Rect) => string | null): Rect {
  const width = Math.min(160, Math.max(0.5, Math.floor(w / 2)));
  const height = Math.min(44, Math.max(0.5, Math.floor(h / 6)));
  const x = Math.floor((w - width) / 2);
  const y = Math.floor((h - height) * 0.9);
  for (const row of [y, Math.floor((h - height) / 2), 0, h - height]) {
    for (const col of [x, 0, w - width]) {
      const rect = { x: col, y: row, width, height };
      if (!problem(rect)) return rect;
    }
  }
  // A crowded screen can still be drawn on. Validation also runs when applying the chosen area.
  return { x, y, width, height };
}

/** Only an interactive edit may reopen a matching link. A direct create still refuses duplicates. */
export function prepareConnect(request: ConnectRequest, edit?: { readonly linkId?: string }): PreparedConnection {
  const { from, to } = request;
  if (from.versionId === to.versionId) return { status: 'refused', reason: 'A screen can’t link to itself here. Choose another screen.' };
  const holding = flowsHolding(request.flows, from.versionId);
  if (holding.length === 0 && request.flowId === undefined) return { status: 'not-in-a-flow' };
  const chosen = request.flowId === undefined ? (holding.length === 1 ? holding[0] : undefined) : holding.find((flow) => flow.id === request.flowId);
  if (chosen === undefined) {
    return request.flowId === undefined
      ? { status: 'choose-flow', flows: holding.map((flow) => ({ id: flow.id, title: flow.title })) }
      : { status: 'refused', reason: `${from.title} isn’t in that flow. Review the saved flow and select the source again.` };
  }

  const sources = chosen.screens.filter((screen) => screen.versionId === from.versionId);
  const targets = chosen.screens.filter((screen) => screen.versionId === to.versionId);
  if (sources.length !== 1 || targets.length > 1) {
    return { status: 'refused', reason: 'This version appears in more than one step. Choose the exact step in Flows.' };
  }
  const source = sources[0]!;
  let target = targets[0];
  if (!matchesPin(source, from) || (target && !matchesPin(target, to))) {
    return { status: 'refused', reason: 'The saved versions differ from the flow. Review the version pins in Flows.' };
  }
  let flow = chosen;
  const addedScreen = !target;
  if (!target) {
    const version = { ...to, projectId: chosen.projectId, versionId: to.versionId as Screen['versionId'] };
    const reason = versionProblem(chosen, version);
    if (reason) return { status: 'refused', reason };
    const added = appendVersion(chosen, version, screenId(request.newId('screen')));
    if (added === chosen) return { status: 'refused', reason: 'Couldn’t add this version. Choose another screen or try again.' };
    flow = { ...added, start: chosen.start };
    target = flow.screens.at(-1)!;
  }

  const destination = target.id;
  const matching = deriveEdges(flow).filter((edge) => edge.from === source.id && edge.resolution.status === 'ok' && edge.resolution.to === destination);
  if (matching.length && (!edit || addedScreen)) {
    return { status: 'refused', reason: `${from.title} already links to ${to.title} in ${chosen.title}.` };
  }
  if (matching.length > 1 && !edit?.linkId) {
    return { status: 'refused', reason: 'Several links join these screens. Select one and press Enter, or double-click it to adjust its hotspot.' };
  }
  const edge = edit?.linkId ? matching.find((item) => `${chosen.id}:${item.id}` === edit.linkId) : matching[0];
  if (edit?.linkId && !edge) return { status: 'refused', reason: 'That link changed. Review the saved flow before editing again.' };
  const existing = edge && chosen.hotspots.find((item) => item.id === edge.hotspotId);
  const areas = chosen.hotspots.filter((item) => item.screenId === source.id && item !== existing);
  const problem = (rect: Rect) => areaProblem(rect, source.viewport, areas);
  const initial = existing?.rect ?? suggestedArea(source.viewport, problem);
  const label = existing?.label ?? linkLabel(to.title);
  return {
    status: 'ready', before: chosen, source, label, editing: !!existing, initial, areas, problem,
    apply(rect) {
      const reason = problem(rect);
      if (reason) return { status: 'refused', reason };
      const link: Hotspot = existing ? { ...existing, rect } : {
        id: hotspotId(request.newId('hotspot')), screenId: source.id, label, rect,
        transition: { target: { kind: 'screen', screenId: destination }, animation: CONNECT_ANIMATION, durationMs: CONNECT_DURATION_MS },
      };
      if (!existing && flow.hotspots.some((item) => item.id === link.id)) {
        return { status: 'refused', reason: 'That link identifier is in use. Start the link again.' };
      }
      const written = parseFlow(upsertLink(flow, link));
      if (!written.ok) return { status: 'refused', reason: written.errors.join('; ') };
      return { status: 'ready', before: chosen, after: written.flow, flowTitle: chosen.title, label, hotspotId: link.id, addedScreen };
    },
  };
}

export function planConnect(request: ConnectRequest): ConnectPlan {
  const prepared = prepareConnect(request);
  return prepared.status === 'ready' ? prepared.apply(request.rect ?? prepared.initial) : prepared;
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

export async function commitConnect(store: Store, plan: { readonly before: FlowDocument; readonly after: FlowDocument }, summary: string, expectedRevision?: number): Promise<EntryOutcome> {
  try {
    const [beforeDigest, afterDigest] = await Promise.all([jcsDigest(plan.before), jcsDigest(plan.after)]);
    const entry = { flowId: plan.before.id, flowTitle: plan.before.title, summary, before: plan.before, after: plan.after, beforeDigest, afterDigest };
    return await swap(store, entry, 'before', expectedRevision);
  } catch (error) {
    return { status: 'failed', reason: error instanceof Error ? error.message : 'The flow could not be saved.' };
  }
}

async function swap(store: Store, entry: FlowEntry, from: 'after' | 'before', expectedRevision?: number): Promise<EntryOutcome> {
  const to = from === 'after' ? 'before' : 'after';
  try {
    const now = await store.load(entry.flowId as FlowId);
    const expectedDigest = from === 'after' ? entry.afterDigest : entry.beforeDigest;
    if (now.status !== 'ok' || (expectedRevision !== undefined && now.revision !== expectedRevision) || await jcsDigest(now.flow) !== expectedDigest) {
      return { status: 'changed', flowTitle: entry.flowTitle };
    }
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
