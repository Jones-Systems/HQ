import type { ProjectContext } from '@hq/contracts';
import { createScreenPlaces } from './screen-places.ts';
import type { UiStatePort } from '../../ui/contract.ts';
import type { ProjectsController } from '../../projects/src/controller.ts';
import type { ProjectContentRepository } from '../../projects/src/repository.ts';
import type { ProjectContent } from '../../projects/src/content.ts';
import { parseProjectId, parseViewId, parseVersionId, type ProjectId, type ViewId, type VersionId } from '../../projects/src/ids.ts';
import { EMPTY_PROJECT_MEMORY, memoryFor } from '../../projects/src/session.ts';
import { visibleViews } from '../../projects/src/view-model.ts';
import type { CanvasSession } from '../../canvas/src/controller.ts';
import { isIdentifier } from '../../canvas/src/contract.ts';
import { authoringDigest } from './canonical.ts';
import { canvasSessionToJson, parseCanvasSession } from './session.ts';

interface ResumePoint {
  project: ProjectId;
  view: ViewId | null;
  version: VersionId | null;
  /** The source revision can contain private text. Only its binding to this frame is remembered. */
  binding?: string;
}

const scopeKey = (id: string) => `hq.design.continue.v1:${id}`;
const historyKey = (id: string) => `hq.design.continue-history.v1:${id}`;
const boardKey = (id: string) => `hq.design.board-position.v1:${id}`;
const MAX_PROJECTS = 16;
const HISTORY_LIMIT = 32 * 1024;

function parsePoint(input: unknown, history = false): ResumePoint | null {
  if (!input || typeof input !== 'object' || Array.isArray(input)) return null;
  const value = input as Record<string, unknown>;
  const project = parseProjectId(value.project);
  const view = parseViewId(value.view);
  const version = parseVersionId(value.version);
  if (!project || (!view && value.view !== null) || ((!view || !version) && value.version !== null)) return null;
  const keys = Object.keys(value).length;
  if (keys === 3) return { project, view, version };
  if (history && keys === 4 && version && typeof value.binding === 'string' && /^sha256:[a-f0-9]{64}$/u.test(value.binding)) {
    return { project, view, version, binding: value.binding };
  }
  return null;
}

function sameChoice(a: ResumePoint, b: ResumePoint) {
  return a.project === b.project && a.view === b.view && a.version === b.version;
}

// Projects accepts arbitrary printable legacy IDs. Limit new preferences to opaque identifier
// tokens, including when carrying forward a hand-edited or older entry.
function persistable(point: ResumePoint) {
  return isIdentifier(point.project) && (point.view === null || isIdentifier(point.view))
    && (point.version === null || (point.view !== null && isIdentifier(point.version)));
}

function bindingFor(point: ResumePoint, digest?: string, revision?: string) {
  return authoringDigest([point.project, point.view, point.version, digest ?? null, revision ?? null]);
}

async function checkedSelection(point: ResumePoint, content: ProjectContent) {
  if (point.project !== content.projectId || !content.views.some(view => view.id === point.view)) return null;
  const version = content.versions.find(item => item.id === point.version && item.viewId === point.view);
  if (!version || version.origin === 'synthetic-fixture') return { view: point.view, version: null };
  if (point.binding) {
    const actual = await bindingFor(point, version.capture.captureDigest, version.capture.sourceRevision).catch(() => null);
    if (actual !== point.binding) return { view: point.view, version: null };
  }
  return { view: point.view, version: version.id };
}

/** A convenience hint only. The local registry and the version's owning view are checked on every restore. */
export function createProjectResume(storage: UiStatePort) {
  function read(key: string, limit: number) {
    try {
      const raw = storage.getItem(key);
      return raw && raw.length <= limit ? JSON.parse(raw) : null;
    } catch { return null; }
  }

  function remember(key: string, value: unknown, limit: number) {
    try {
      const raw = JSON.stringify(value);
      if (raw.length <= limit && raw !== storage.getItem(key)) storage.setItem(key, raw);
    } catch { /* Unavailable preferences never prevent editing the saved project. */ }
  }

  // Retain the exact three-field preference for older readers. It alone chooses the featured project.
  function recent(scope: string): ResumePoint[] {
    const head = parsePoint(read(scopeKey(scope), 2048));
    if (!head) return [];
    const raw: unknown = read(historyKey(scope), HISTORY_LIMIT);
    if (!Array.isArray(raw) || raw.length > MAX_PROJECTS) return [head];
    const points = raw.map(item => parsePoint(item, true)).filter((point): point is ResumePoint => !!point && persistable(point));
    if (new Set(points.map(point => point.project)).size !== points.length) return [head];
    return [points.find(point => sameChoice(point, head)) ?? head, ...points.filter(point => point.project !== head.project)]
      .slice(0, MAX_PROJECTS);
  }

  function save(scope: string, next: ResumePoint, points = recent(scope)) {
    if (!isIdentifier(scope) || !persistable(next)) return;
    const { project, view, version } = next;
    const point = next.binding ? next : points.find(item => sameChoice(item, next)) ?? next;
    const updated = [point, ...points.filter(item => item.project !== project && persistable(item))].slice(0, MAX_PROJECTS);
    remember(historyKey(scope), updated, HISTORY_LIMIT);
    remember(scopeKey(scope), { project, view, version }, 2048);
  }

  // A manual selection must be remembered synchronously, including on immediate exit.
  // Add its revision check when the content is ready, without promoting a late result.
  async function rememberBinding(scope: string, point: ResumePoint, content: ProjectContent) {
    if (!isIdentifier(scope) || !persistable(point)) return;
    const version = content.versions.find(item => item.id === point.version && item.viewId === point.view);
    if (!version || version.origin === 'synthetic-fixture') return;
    const { captureDigest, sourceRevision } = version.capture;
    if (!captureDigest && !sourceRevision) return;
    const binding = await bindingFor(point, captureDigest, sourceRevision).catch(() => null);
    if (!binding) return;
    const points = recent(scope);
    const current = points.find(item => sameChoice(item, point));
    if (!current || current.binding || !points.every(persistable)) return;
    current.binding = binding;
    remember(historyKey(scope), points, HISTORY_LIMIT);
  }

  let boundScope: string | undefined;
  const attached = new Map<string, { controller: ProjectsController; applyingCapture: boolean }>();

  async function attach(scope: string, controller: ProjectsController, _repository: ProjectContentRepository) {
    if (!parseProjectId(scope)) return;
    boundScope ??= scope;
    const prior = recent(scope)[0];
    const registered = (id: ProjectId) => {
      const { registry } = controller.getSnapshot();
      return registry.status === 'ready' && registry.projects.some(p => p.id === id);
    };
    if (prior && registered(prior.project)) {
      // Before publishing the controller, populate its real counts and cover in the same read as
      // the selection. All other projects wait for an explicit open or normal gallery prefetch.
      controller.dispatch({ type: 'open-project', projectId: prior.project });
      await controller.refreshContent(prior.project);
      const { active } = controller.getSnapshot();
      if (active?.status === 'ready' && prior.view) {
        const choice = await checkedSelection(prior, active.content);
        if (choice) controller.select(choice.view, choice.version);
      }
      controller.backToGallery();
    }

    const observer = { controller, applyingCapture: false };
    attached.set(scope, observer);
    let previous = controller.getSnapshot();
    controller.subscribe(() => {
      const before = previous;
      previous = controller.getSnapshot();
      if (observer.applyingCapture) return;
      const { session, active } = previous;
      if (!active) return;
      const project = active.projectId;
      const opened = session.generation !== before.session.generation;
      const selection = memoryFor(session, project).selection;
      const selected = selection !== memoryFor(before.session, project).selection;
      const loaded = active.status === 'ready' && (before.active?.status !== 'ready' || before.active.content !== active.content);
      if ((!selected && !opened && !loaded) || !registered(project)) return;
      const point = { project, view: selection.viewId, version: selection.versionId };
      const points = recent(scope);
      const prior = points.find(item => item.project === project);
      if (selected) {
        save(scope, point, points);
        if (active.status === 'ready' && point.version && !(prior?.binding && sameChoice(prior, point))) {
          void rememberBinding(scope, point, active.content);
        }
        return;
      }
      const pending = selection === EMPTY_PROJECT_MEMORY.selection;
      if (opened) save(scope, pending && prior ? prior : point, points);
      if (!prior?.view || active.status !== 'ready' || (!pending && !sameChoice(prior, point))) return;
      if (!pending && !prior.binding && point.version) void rememberBinding(scope, point, active.content);
      // A direct Quick Open or a newer selection wins over an outstanding validation.
      void checkedSelection(prior, active.content).then(choice => {
        const view = choice?.view ?? null;
        const version = choice?.version ?? null;
        if (selection.viewId === view && selection.versionId === version) return;
        const current = controller.getSnapshot();
        if (current.active?.status === 'ready' && current.active.content === active.content
          && current.session.generation === session.generation && memoryFor(current.session, project).selection === selection
          && registered(project)) controller.select(view, version);
      });
    });
  }

  /** Bind the shell before the durable write. A changed source, failed write or unknown outcome
   * must never promote a preview's temporary version to a saved selection. */
  function prepareCapture(target: string, source: string, digest: string, revision?: string) {
    const scope = boundScope;
    const project = parseProjectId(target);
    const view = parseViewId(`interactive-${source}`);
    if (!scope || !project || !view) return;
    const before = attached.get(scope)?.controller.getSnapshot().session;
    return async (saved: string) => {
      const version = parseVersionId(saved);
      if (!version) return;
      const point = { project, view, version };
      const binding = await bindingFor(point, digest, revision);
      const observer = attached.get(scope);
      const controller = observer?.controller;
      if (controller && !controller.getSnapshot().registry.projects.some(item => item.id === project)) {
        await controller.refreshRegistry();
      }
      const current = controller?.getSnapshot();
      if (!before && current?.active) return;
      if (before && current && (before.generation !== current.session.generation
        || memoryFor(before, project).selection !== memoryFor(current.session, project).selection)) return;
      save(scope, { ...point, binding });
      if (!observer || !controller || current?.registry.status !== 'ready' || !current.registry.projects.some(item => item.id === project)) return;
      // Publish the confirmed version once. The intermediate open and filter changes aren't user choices.
      observer.applyingCapture = true;
      try {
        const gallery = current.active?.projectId !== project;
        controller.openProject(project);
        const memory = memoryFor(controller.getSnapshot().session, project);
        const { active } = controller.getSnapshot();
        if (active?.status === 'ready' && !visibleViews(active.content, memory.filters).some(item => item.id === view)) {
          controller.setDetailFilters({ query: '', kinds: [] });
        }
        if (memory.collapsedViews.includes(view)) controller.toggleView(view);
        controller.select(view, version);
        if (gallery) controller.backToGallery();
      } finally { observer.applyingCapture = false; }
    };
  }

  function verifiedProject(controller: ProjectsController): ProjectContext | null {
    const { registry, session } = controller.getSnapshot();
    const project = registry.status === 'ready' && registry.projects.find(p => p.id === session.activeProjectId);
    return project ? { id: project.id, name: project.name } : null;
  }

  return {
    has: (scope: string) => !!parseProjectId(scope) && !!parsePoint(read(scopeKey(scope), 2048)),
    bindScope(scope: string) { boundScope = parseProjectId(scope) ?? undefined; },
    attach, verifiedProject, prepareCapture,
    screens: createScreenPlaces(() => read('hq.design.screen-places.v1', 32 * 1024),
      places => remember('hq.design.screen-places.v1', places, 32 * 1024)),
    board: (project: string) => parseProjectId(project) ? parseCanvasSession(read(boardKey(project), 64 * 1024)) : undefined,
    saveBoard(project: string, session: CanvasSession) {
      if (!isIdentifier(project) || !session.selection.every(isIdentifier) || (session.focusId !== null && !isIdentifier(session.focusId))) return;
      const value = canvasSessionToJson(session);
      if (parseCanvasSession(value)) remember(boardKey(project), value, 64 * 1024);
    },
  };
}

type ResumeStore = ReturnType<typeof createProjectResume>;
type CaptureHooks = 'bindScope' | 'prepareCapture';
export type ProjectResume = Omit<ResumeStore, CaptureHooks> & Partial<Pick<ResumeStore, CaptureHooks>>;
