import { createHash } from 'node:crypto';
import type { Dirent } from 'node:fs';
import { basename, dirname } from 'node:path';
import {
  checkDirectory, child, entries, inspect, issueOf, natural, readTarget, Refusal, segment, selectedRoot, STUDIO_BUILD_LIMITS as limits,
  type Budget, type Directory, type FileTarget, type StudioBuildIssue,
} from './files.js';
import { folderBuild, galleryBuilds, label, type BuildInput, type StudioViewport } from './metadata.js';
import { pngSize } from './png.js';

export { STUDIO_BUILD_LIMITS, type StudioBuildIssue } from './files.js';
export type { StudioViewport } from './metadata.js';

/** Main owns this selection and its lifetime. Never pass it through the renderer port. */
export interface StudioBuildRoot { readonly id: string; readonly path: string; readonly label: string }
export interface StudioRootStatus {
  readonly id: string;
  readonly label: string;
  readonly state: 'ready' | 'empty' | 'partial' | 'missing' | 'unavailable';
  readonly issues: readonly StudioBuildIssue[];
}
export interface StudioBuildList {
  readonly complete: boolean;
  readonly roots: readonly StudioRootStatus[];
  readonly projects: readonly StudioProject[];
}
export interface StudioProject {
  readonly id: string;
  readonly rootId: string;
  readonly title: string;
  readonly builds: readonly StudioBuild[];
}
export interface StudioBuild {
  readonly id: string;
  readonly title: string;
  readonly kind: 'folder' | 'screens' | 'build' | 'gallery';
  readonly sourceRevision?: string;
  readonly screens: readonly StudioScreen[];
}
export interface StudioScreen {
  readonly id: string;
  readonly viewId: string;
  readonly title: string;
  readonly route: string;
  readonly viewport: StudioViewport;
  readonly digest: string;
  readonly mediaType: 'image/png';
  readonly bytes: number;
  readonly w: number;
  readonly h: number;
}

interface Location { target: FileTarget; digest: string; release?: { projectId: string; order: string } }
const sha256 = (value: Uint8Array | string) => createHash('sha256').update(value).digest('hex');
const opaque = (kind: string, ...parts: string[]) => 'studio-' + kind + '-' + sha256(JSON.stringify(parts));
const digestOf = (bytes: Uint8Array) => 'sha256:' + sha256(bytes);
const isBuildsFolder = (path: string) => basename(path) === 'builds' && basename(dirname(path)) === '.hq';

async function json(folder: Directory, name: string, budget: Budget): Promise<unknown> {
  const bytes = await readTarget(await inspect(folder, [name], limits.metadataBytes, budget));
  try { return JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes)); }
  catch { throw new Refusal('invalid-metadata'); }
}

async function discover(root: StudioBuildRoot, directory: Directory, budget: Budget) {
  const projects: StudioProject[] = [];
  const locations = new Map<string, Location>();
  const issues = new Set<StudioBuildIssue>();
  // Classify the canonical selection by spelling alone. Never open its parent.
  const buildsOnly = isBuildsFolder(directory.path);
  const singleBuild = isBuildsFolder(dirname(directory.path));
  const standardSelection = buildsOnly || singleBuild;
  const isRelease = (kind: StudioBuild['kind']) => singleBuild || kind === 'build';

  async function attempt<T>(work: () => Promise<T>, optional = false): Promise<T | undefined> {
    try { return await work(); }
    catch (error) {
      const issue = issueOf(error);
      if (!optional || issue !== 'missing-file') issues.add(issue);
      return undefined;
    }
  }

  async function startProject(base: Directory, projectId: string, builds: StudioBuild[], direct?: Dirent[]) {
    await checkDirectory(base);
    const history: StudioBuild[] = [];

    async function add(kind: StudioBuild['kind'], folder: Directory, key: string, input: BuildInput) {
      const id = opaque('build', projectId, kind, key);
      const screens: StudioScreen[] = [];
      // A rejected release must also revoke previously known read handles.
      const pending = new Map<string, Location>();
      for (const item of input.screens) {
        if (budget.files <= 0) {
          if (isRelease(kind)) throw new Refusal('limit');
          issues.add('limit');
          break;
        }
        const read = async () => {
          const target = await inspect(folder, item.path, limits.pngBytes, budget);
          const bytes = await readTarget(target);
          const { w, h } = pngSize(bytes);
          const digest = digestOf(bytes);
          if (item.digest && item.digest !== digest) throw new Refusal('changed');
          const screenId = opaque('screen', id, item.key);
          // The same logical view can have different bytes in every build.
          const viewId = opaque('view', projectId, kind === 'gallery' ? 'gallery' : 'png', item.key);
          screens.push({
            id: screenId, viewId, title: item.title ?? label(target.name.slice(0, -4)) ?? 'Screen',
            route: item.route ?? '/', viewport: item.viewport ?? { w, h, dpr: 1 },
            digest, mediaType: 'image/png', bytes: bytes.length, w, h,
          });
          pending.set(screenId, { target, digest, ...(kind === 'build' ? { release: { projectId, order: key } } : {}) });
        };
        if (isRelease(kind)) await read();
        else await attempt(read);
      }
      for (const [screenId, location] of pending) locations.set(screenId, location);
      const destination = kind === 'build' ? history : builds;
      if (screens.length) destination.push({ id, kind, title: input.title ?? label(key) ?? 'Screens', screens,
        ...(input.sourceRevision ? { sourceRevision: input.sourceRevision } : {}) });
    }

    async function pngFolder(kind: StudioBuild['kind'], folder: Directory, key: string, contents?: Dirent[]) {
      const files = contents ?? await entries(folder, budget);
      const release = isRelease(kind);
      const names: string[] = [];
      for (const file of files) {
        if (file.name.startsWith('.') || !/\.png$/i.test(file.name)) continue;
        if (segment(file.name) && file.isFile()) names.push(file.name);
        else if (release) throw new Refusal('unsafe-entry');
        else issues.add('unsafe-entry');
      }
      const hasManifest = files.some(file => file.name === 'manifest.json');
      if (release && names.length + Number(hasManifest) > budget.files) throw new Refusal('limit');
      let manifest: BuildInput | undefined;
      if (hasManifest) {
        const read = async () => folderBuild(names, directory.path, await json(folder, 'manifest.json', budget));
        manifest = release ? await read() : await attempt(read);
      }
      if (release && !names.length) throw new Refusal('missing-file');
      await add(kind, folder, key, manifest ?? folderBuild(names, directory.path));
    }

    const hq = standardSelection ? undefined : await attempt(() => child(base, '.hq'), true);
    const versions = buildsOnly ? base : hq && await attempt(() => child(hq, 'builds'), true);
    const releases = versions && (buildsOnly ? direct : await attempt(() => entries(versions, budget)));
    const remaining = (releases ?? []).filter(entry => {
      if (entry.name.startsWith('.')) return false;
      if (entry.isSymbolicLink()) issues.add('unsafe-entry');
      return entry.isDirectory();
    });

    // entries() sorts by natural build ID. Spend the budget from the newest end.
    async function nextRelease() {
      if (!versions || !remaining.length) return false;
      if (budget.files <= 0 || budget.entries <= 0) { issues.add('limit'); return false; }
      const { name } = remaining.pop()!;
      await attempt(async () => pngFolder('build', await child(versions, name), name));
      return remaining.length > 0;
    }

    async function finish() {
      if (direct && !buildsOnly) await attempt(() => pngFolder('folder', base, '', direct));
      if (hq) {
        const screens = await attempt(() => child(hq, 'screens'), true);
        if (screens) await attempt(() => pngFolder('screens', screens, ''));
      }
      builds.push(...history.reverse());
      const data = standardSelection ? undefined : await attempt(() => child(base, 'data'), true);
      if (data) {
        const collection = await attempt(() => json(data, 'collection.json', budget), true);
        if (collection !== undefined) {
          const gallery = await attempt(async () => galleryBuilds(collection, directory.path, issue => issues.add(issue)));
          if (gallery) for (const [id, build] of gallery) await add('gallery', base, id, build);
        }
      }
    }
    const hasHistory = await nextRelease();
    return { nextRelease, hasHistory, finish };
  }

  function source(base: Directory, name: string, direct?: Dirent[]) {
    // Main pins the selection itself. A child can be replaced without changing that selection.
    const { dev, ino, birthtimeNs } = base.stat;
    const id = base.parent
      ? opaque('project', root.id, name, String(dev), String(ino), String(birthtimeNs))
      : opaque('project', root.id, name);
    const builds: StudioBuild[] = [];
    projects.push({ id, rootId: root.id, title: label(name) ?? root.label, builds });
    return { id, start: () => attempt(() => startProject(base, id, builds, direct)) };
  }

  if (singleBuild && !segment(basename(directory.path))) throw new Refusal('unsafe-entry');
  const contents = await entries(directory, budget);
  const sources = [source(directory, '', contents)];
  if (!standardSelection) for (const entry of contents) {
    if (entry.name.startsWith('.')) continue;
    if (entry.isSymbolicLink()) issues.add('unsafe-entry');
    if (!entry.isDirectory()) continue;
    const base = await attempt(() => child(directory, entry.name));
    if (base) sources.push(source(base, entry.name));
  }
  async function result() {
    await checkDirectory(directory);
    return { projects: projects.filter(project => project.builds.length), locations, issues: [...issues] };
  }
  return { sources, result };
}

type Discovery = Awaited<ReturnType<typeof discover>>;
type ProjectSource = Discovery['sources'][number];

async function scan(sources: readonly ProjectSource[]) {
  const active = [];
  for (const source of sources) {
    const started = await source.start();
    if (started) active.push(started);
  }
  // Give each project in this group a turn before reading another project's older history.
  let round = active.filter(source => source.hasHistory);
  while (round.length) {
    const next = [];
    for (const source of round) if (await source.nextRelease()) next.push(source);
    round = next;
  }
  for (const source of active) await source.finish();
}

export class StudioBuildLibrary {
  readonly #roots: StudioBuildRoot[];
  readonly #pinned = new Map<string, Directory>();
  readonly #locations = new Map<string, Location>();
  #previousFirstId: string | undefined;
  #serial = Promise.resolve();

  constructor(roots: readonly StudioBuildRoot[]) {
    const seen = new Set<string>();
    if (!Array.isArray(roots) || roots.length > limits.roots) throw new TypeError('Invalid Studio roots');
    this.#roots = Array.from(roots, root => {
      if (!root || typeof root.id !== 'string' || !/^[A-Za-z0-9][A-Za-z0-9_.-]{0,127}$/.test(root.id)
        || seen.has(root.id) || typeof root.path !== 'string') throw new TypeError('Invalid Studio root');
      seen.add(root.id);
      return { id: root.id, path: root.path, label: label(root.label) ?? 'Selected folder' };
    });
  }

  // Bound in-flight file memory and publish each refresh before subsequent reads.
  #run<T>(operation: () => Promise<T>): Promise<T> {
    const next = this.#serial.then(operation);
    this.#serial = next.then(() => {}, () => {});
    return next;
  }

  async #discover(root: StudioBuildRoot, budget: Budget) {
    try {
      const directory = this.#pinned.get(root.id) ?? await selectedRoot(root.path);
      this.#pinned.set(root.id, directory);
      return await discover(root, directory, budget);
    } catch (error) { return { error }; }
  }

  /** Preferences schedule observed projects only. The result stays in selection and natural folder order. */
  list(preferred?: readonly string[]): Promise<StudioBuildList> {
    const priority = new Set(preferred);
    return this.#run(async () => {
      const roots: StudioRootStatus[] = [], projects: StudioProject[] = [];
      const budget: Budget = { ...limits };
      this.#locations.clear();
      const discovered = new Map<string, Discovery | { error: unknown }>();
      if (priority.size) {
        const matches = new Map<string, ProjectSource>();
        for (const root of this.#roots) {
          const found = await this.#discover(root, budget);
          discovered.set(root.id, found);
          if ('error' in found) continue;
          for (const source of found.sources) if (priority.has(source.id)) matches.set(source.id, source);
          if (matches.size === priority.size) break;
        }
        const subscribed = [...priority].flatMap(id => matches.get(id) ?? []);
        // Rotate only matching subscriptions. A large head can fill an entire refresh.
        const offset = subscribed.findIndex(source => source.id === this.#previousFirstId) + 1;
        const turns = [...subscribed.slice(offset), ...subscribed.slice(0, offset)];
        this.#previousFirstId = turns[0]?.id;
        await scan(turns);
      }
      for (const root of this.#roots) {
        const { id, label } = root;
        try {
          const found = discovered.get(id) ?? await this.#discover(root, budget);
          if ('error' in found) throw found.error;
          await scan(found.sources.filter(source => !priority.has(source.id)));
          const result = await found.result();
          projects.push(...result.projects);
          for (const [key, location] of result.locations) this.#locations.set(key, location);
          roots.push({ id, label, state: result.issues.length ? 'partial' : result.projects.length ? 'ready' : 'empty',
            issues: result.issues });
        } catch (error) {
          const issue = issueOf(error);
          roots.push({ id, label, state: issue === 'missing-file' ? 'missing' : issue === 'limit' ? 'partial' : 'unavailable',
            issues: [issue] });
        }
      }
      return { roots, projects, complete: roots.every(root => root.state === 'ready' || root.state === 'empty') };
    });
  }

  /** Compare only against a release of this exact project and filename, without reopening old builds. */
  order(id: string, saved?: { id: string; order: string }) {
    const location = this.#locations.get(id);
    if (!location?.release) return null;
    const { projectId, order } = location.release;
    let comparison: -1 | 0 | 1 | null = null;
    if (saved && segment(saved.order)) {
      const build = opaque('build', projectId, 'build', saved.order);
      if (opaque('screen', build, location.target.name) === saved.id) {
        const delta = natural(order, saved.order);
        comparison = delta < 0 ? -1 : delta > 0 ? 1 : 0;
      }
    }
    return { id, order, comparison };
  }

  read(screenId: string, digest: string): Promise<Uint8Array> {
    return this.#run(async () => {
      try {
        const location = this.#locations.get(screenId);
        if (!location || location.digest !== digest) throw new Refusal('changed');
        const bytes = await readTarget(location.target);
        if (digestOf(bytes) !== digest) throw new Refusal('changed');
        return bytes;
      } catch { throw new Error('Studio screen unavailable. Refresh the library.'); }
    });
  }
}
