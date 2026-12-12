import {
  FLOW_SCHEMA, isBoundedText,
  type FlowDocument, type FlowId, type Hotspot, type HotspotId, type Point, type ProjectId,
  type Rect, type Screen, type ScreenId, type VersionId, type Viewport,
} from './contract.ts';
import { deriveEdges } from './edges.ts';
import { parseFlow } from './model.ts';

/** Only a draft can be empty. A saved start always names a screen, independently of its position. */
export type FlowDraft = Omit<FlowDocument, 'start'> & { readonly start: ScreenId | null };

export function newFlow(projectId: ProjectId, id: FlowId): FlowDraft {
  return { schema: FLOW_SCHEMA, id, projectId, title: '', platform: 'web', start: null, screens: [], routes: [], hotspots: [] };
}

export interface ScreenVersion {
  readonly projectId: ProjectId;
  readonly versionId: VersionId;
  readonly title: string;
  readonly route: string;
  readonly viewport: Viewport;
  readonly captureDigest?: string;
}

export function versionProblem(draft: FlowDraft, version: ScreenVersion, replacing?: Screen): string | null {
  if (version.projectId !== draft.projectId) return 'Choose a version from this project.';
  if (draft.screens.some((screen) => screen.id !== replacing?.id && screen.versionId === version.versionId)) return 'Already in this flow.';
  if (!isBoundedText(version.route, 512)) return 'This route is too long for a flow.';
  const { w, h, dpr } = version.viewport;
  if (!(w >= 1 && w <= 100_000 && h >= 1 && h <= 100_000 && dpr >= 0.25 && dpr <= 8)) return 'This viewport is outside the supported range.';
  if (replacing) {
    if (replacing.versionId === version.versionId) return 'This step already uses this version.';
    if (w !== replacing.viewport.w || h !== replacing.viewport.h || dpr !== replacing.viewport.dpr) {
      return 'Choose a version with the same screen size and pixel ratio.';
    }
    if (draft.hotspots.some((link) => link.screenId === replacing.id && !fitsScreen(link.rect, version.viewport))) {
      return 'Move or resize the link areas to fit this screen first.';
    }
  }
  return null;
}

export function appendVersion(draft: FlowDraft, version: ScreenVersion, id: ScreenId): FlowDraft {
  if (versionProblem(draft, version) || draft.screens.some((item) => item.id === id)) return draft;
  const { versionId, title, route, viewport, captureDigest } = version;
  const declaration = draft.routes.find((item) => item.route === route);
  // Adding a version must never change the meaning of an existing route's default state.
  const taken = new Set(declaration?.states);
  for (const screen of draft.screens) if (screen.route === route) taken.add(screen.state);
  let state = taken.has('default') ? String(versionId) : 'default';
  for (let n = 2; taken.has(state); n++) state = `version-${n}`;
  const routes = declaration
    ? draft.routes.map((item) => item === declaration ? { ...item, states: [...item.states, state] } : item)
    : [...draft.routes, { route, states: [state] }];
  const screen: Screen = { id, versionId, title, route, state, viewport, ...(captureDigest ? { captureDigest } : {}) };
  return { ...draft, start: draft.start ?? id, routes, screens: [...draft.screens, screen] };
}

export function moveScreen(draft: FlowDraft, id: ScreenId, by: -1 | 1): FlowDraft {
  const at = draft.screens.findIndex((screen) => screen.id === id);
  const to = at + by;
  if (at < 0 || to < 0 || to >= draft.screens.length) return draft;
  const screens = [...draft.screens];
  screens.splice(to, 0, ...screens.splice(at, 1));
  return { ...draft, screens };
}

/** The editor names the affected links before removal. Unrelated broken targets stay visible. */
export function linksTouching(draft: FlowDraft, id: ScreenId): Set<HotspotId> {
  const edges = deriveEdges({ ...draft, start: draft.start ?? id });
  return new Set(edges.filter((edge) => edge.from === id || (edge.resolution.status === 'ok' && edge.resolution.to === id))
    .map((edge) => edge.hotspotId));
}

export function dropStep(draft: FlowDraft, id: ScreenId): FlowDraft {
  const removed = draft.screens.find((screen) => screen.id === id);
  if (!removed) return draft;
  const touching = linksTouching(draft, id);
  const screens = draft.screens.filter((screen) => screen.id !== id);
  const hotspots = draft.hotspots.filter((hotspot) => !touching.has(hotspot.id));
  const routes = draft.routes.flatMap((route) => {
    if (route.route !== removed.route || screens.some((screen) => screen.route === route.route && screen.state === removed.state)) return [route];
    const states = route.states.filter((state) => state !== removed.state);
    return states.length ? [{ ...route, states }] : [];
  });
  return { ...draft, screens, routes, hotspots, start: draft.start === id ? screens[0]?.id ?? null : draft.start };
}

export function upsertLink(draft: FlowDraft, link: Hotspot): FlowDraft {
  const old = draft.hotspots.find((item) => item.id === link.id);
  if (old && old.screenId !== link.screenId) return draft;
  const hotspots = old ? draft.hotspots.map((item) => item === old ? link : item) : [...draft.hotspots, link];
  return { ...draft, hotspots };
}

export function removeLink(draft: FlowDraft, id: HotspotId): FlowDraft {
  return { ...draft, hotspots: draft.hotspots.filter((item) => item.id !== id) };
}

/** Pointer coordinates are relative to the displayed image. DPR never scales a CSS-pixel hotspot. */
export function drawnRect(from: Point, to: Point, viewport: Viewport): Rect | null {
  if (![from.x, from.y, to.x, to.y].every(Number.isFinite)) return null;
  const clamp = (value: number, max: number) => Math.max(0, Math.min(max, Math.round(value * max)));
  const x1 = clamp(from.x, viewport.w), x2 = clamp(to.x, viewport.w);
  const y1 = clamp(from.y, viewport.h), y2 = clamp(to.y, viewport.h);
  if (x1 === x2 || y1 === y2) return null;
  return { x: Math.min(x1, x2), y: Math.min(y1, y2), width: Math.abs(x1 - x2), height: Math.abs(y1 - y2) };
}

export function rectStyle(rect: Rect, viewport: Viewport) {
  return {
    left: `${rect.x / viewport.w * 100}%`, top: `${rect.y / viewport.h * 100}%`,
    width: `${rect.width / viewport.w * 100}%`, height: `${rect.height / viewport.h * 100}%`,
  };
}

export function fitsScreen({ x, y, width, height }: Rect, { w, h }: Viewport): boolean {
  return x >= 0 && y >= 0 && width >= 1e-6 && height >= 1e-6 && x + width <= w && y + height <= h;
}

export type FinishedDraft = { readonly ok: true; readonly flow: FlowDocument } | { readonly ok: false; readonly reason: string };

export function finishDraft(draft: FlowDraft, original: FlowDocument | null): FinishedDraft {
  const title = draft.title.trim();
  if (!isBoundedText(title, 300)) return { ok: false, reason: 'Enter a flow name of up to 300 characters.' };
  if (!draft.screens.length) return { ok: false, reason: 'Add a saved screen version first.' };
  if (!draft.screens.some((screen) => screen.id === draft.start)) return { ok: false, reason: 'Choose a start screen.' };
  const screens = new Map(draft.screens.map((screen) => [screen.id, screen]));
  const originalVersions = new Map(original?.screens.map((screen) => [screen.id, screen.versionId]));
  const existing = new Map(original?.hotspots.map((link) => [link.id, link]));
  for (const link of draft.hotspots) {
    const before = existing.get(link.id);
    const screen = screens.get(link.screenId);
    if (before === link && originalVersions.get(link.screenId) === screen?.versionId) continue;
    if (!screen) return { ok: false, reason: 'Choose a screen for this link.' };
    if (!isBoundedText(link.label.trim(), 300)) return { ok: false, reason: `Name the link on ${screen.title}.` };
    if (!fitsScreen(link.rect, screen.viewport)) return { ok: false, reason: `Keep the link area inside ${screen.title} and give it a positive width and height.` };
    if (before === link) continue;
    const { target } = link.transition;
    if (target.kind === 'screen' && !screens.has(target.screenId)) return { ok: false, reason: `Choose a destination for ${link.label}.` };
  }
  const hotspots = draft.hotspots.map((link) => ({ ...link, label: link.label.trim() }));
  const result = parseFlow({ ...draft, title, hotspots });
  return result.ok ? result : { ok: false, reason: 'Check the screen and link details before saving.' };
}
