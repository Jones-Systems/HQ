import { natural, Refusal, segment, STUDIO_BUILD_LIMITS as limits, type StudioBuildIssue } from './files.js';

export interface StudioViewport { readonly w: number; readonly h: number; readonly dpr: number }

export interface ScreenInput {
  key: string;
  path: string[];
  title?: string;
  route?: string;
  viewport?: StudioViewport;
  digest?: string;
}

export interface BuildInput { title?: string; sourceRevision?: string; screens: ScreenInput[] }

export function label(value: unknown): string | undefined {
  return typeof value === 'string' && value.length > 0 && value.length <= 160 && value.trim() === value
    && !/[\\/%\p{C}\uFFFD]/u.test(value) ? value : undefined;
}

function requireValid(condition: unknown): asserts condition {
  if (!condition) throw new Refusal('invalid-metadata');
}

function record(value: unknown): Record<string, unknown> {
  requireValid(typeof value === 'object' && !!value && !Array.isArray(value));
  return value as Record<string, unknown>;
}

function list(value: unknown): unknown[] {
  requireValid(Array.isArray(value));
  if (value.length > limits.files) throw new Refusal('limit');
  return value;
}

function details(row: Record<string, unknown>, root: string) {
  const result: Pick<ScreenInput, 'title' | 'route' | 'viewport'> = {};
  if (row.title !== undefined) {
    const title = label(row.title);
    requireValid(title);
    result.title = title;
  }
  const route = row.route;
  if (route !== undefined) {
    // Treat a route as display text. Refuse URL syntax, common OS locations and the selected path.
    requireValid(typeof route === 'string' && route.length <= 512 && route !== root && !route.startsWith(root + '/')
      && /^\/(?:[\w-]+(?:\/[\w-]+)*)?$/u.test(route)
      && !/^\/(?:Users|private|Volumes|tmp|var|etc|opt|Library|System|Applications|usr|root|mnt|proc|dev)(?:\/|$)/iu.test(route)
      && !/^\/home\//iu.test(route));
    result.route = route;
  }
  if (row.viewport !== undefined) {
    const { w, h, dpr = 1 } = record(row.viewport);
    requireValid(typeof w === 'number' && typeof h === 'number' && typeof dpr === 'number'
      && Number.isSafeInteger(w) && Number.isSafeInteger(h) && w > 0 && h > 0
      && w <= limits.edge && h <= limits.edge && w * h <= limits.pixels && dpr > 0 && dpr <= 16);
    result.viewport = { w, h, dpr };
  }
  return result;
}

/** Metadata can describe an enumerated PNG, but cannot introduce another file. */
export function folderBuild(names: string[], root: string, manifest?: unknown): BuildInput {
  const screens = new Map<string, ScreenInput & { order: number }>();
  for (const name of names) screens.set(name, { key: name, path: [name], order: Infinity });
  let title: string | undefined;
  let sourceRevision: string | undefined;
  if (manifest !== undefined) {
    const data = record(manifest);
    requireValid(data.schema === undefined || data.schema === 'hq.studio-build/v1');
    title = label(data.title);
    requireValid(data.title === undefined || title);
    if (data.sourceRevision !== undefined) {
      requireValid(typeof data.sourceRevision === 'string' && /^[a-zA-Z0-9][a-zA-Z0-9._-]{0,127}$/u.test(data.sourceRevision));
      sourceRevision = data.sourceRevision;
    }
    for (const [index, raw] of list(data.screens === undefined ? [] : data.screens).entries()) {
      const row = record(raw);
      requireValid(typeof row.file === 'string' && segment(row.file) && /\.png$/i.test(row.file));
      const screen = screens.get(row.file);
      if (!screen) throw new Refusal('missing-file');
      const order = row.order === undefined ? index : row.order;
      requireValid(screen.order === Infinity && typeof order === 'number' && Number.isSafeInteger(order) && order >= 0);
      Object.assign(screen, details(row, root), { order });
    }
  }
  return { ...(title ? { title } : {}), ...(sourceRevision ? { sourceRevision } : {}), screens: [...screens.values()].sort((a, b) => a.order - b.order || natural(a.key, b.key)) };
}

function galleryId(value: unknown): string {
  requireValid(typeof value === 'string' && /^[A-Za-z0-9_-]{1,128}$/.test(value));
  return value;
}

/** Local collection image states only. Registry indexes, viewer links and web prototypes stay with their own adapters. */
export function galleryBuilds(value: unknown, root: string, issue: (issue: StudioBuildIssue) => void): Map<string, BuildInput> {
  const builds = new Map<string, BuildInput>();
  let remaining = limits.files;
  for (const item of list(record(value).variations)) {
    const variation = record(item), presentation = record(variation.presentation);
    if (presentation.type !== 'app' && presentation.type !== 'screens') continue;
    const id = galleryId(variation.id);
    requireValid(!builds.has(id));
    const screens: ScreenInput[] = [];
    const seen = new Set<string>();
    builds.set(id, { title: label(variation.title) ?? id, screens });
    for (const rawScreen of list(presentation.screens)) {
      const screen = record(rawScreen);
      const screenId = galleryId(screen.id);
      for (const raw of list(screen.states)) {
        if (--remaining < 0) throw new Refusal('limit');
        try {
          const state = record(raw);
          if (state.source !== undefined && state.source !== 'image') continue;
          const key = screenId + ':' + galleryId(state.id);
          requireValid(!seen.has(key) && typeof state.src === 'string' && state.src.length <= 512 && /\.png$/i.test(state.src));
          const path = state.src.split('/');
          requireValid(path.length >= 2 && path.length <= 5 && ['images', 'screens', 'screenshots'].includes(path[0]!) && path.every(segment));
          const digest = state.digest;
          requireValid(digest === undefined || (typeof digest === 'string' && /^sha256:[a-f0-9]{64}$/.test(digest)));
          const metadata = details({ title: state.title ?? screen.title ?? screenId,
            route: state.route ?? screen.route, viewport: state.viewport ?? screen.viewport }, root);
          screens.push({ key, path, ...metadata, ...(digest ? { digest } : {}) });
          seen.add(key);
        } catch { issue('invalid-metadata'); }
      }
    }
  }
  return builds;
}
