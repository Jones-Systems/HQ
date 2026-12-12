import type { ProjectContext } from '@hq/contracts';
import { createScreenPlaces } from './screen-places.ts';
import type { UiStatePort } from '../../ui/contract.ts';
import type { ProjectsController } from '../../projects/src/controller.ts';
import type { ProjectContentRepository } from '../../projects/src/repository.ts';
import { parseProjectId, parseViewId, parseVersionId, type ProjectId, type ViewId, type VersionId } from '../../projects/src/ids.ts';
import { memoryFor } from '../../projects/src/session.ts';
import type { CanvasSession } from '../../canvas/src/controller.ts';
import { canvasSessionToJson, parseCanvasSession } from './session.ts';

interface ResumePoint {
  project: ProjectId;
  view: ViewId | null;
  version: VersionId | null;
}

const scopeKey = (id: string) => `hq.design.continue.v1:${id}`;
const boardKey = (id: string) => `hq.design.board-position.v1:${id}`;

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

  function point(scope: string): ResumePoint | null {
    const value = read(scopeKey(scope), 2048);
    if (!value || typeof value !== 'object' || Object.keys(value).length !== 3) return null;
    const project = parseProjectId(value.project);
    const view = parseViewId(value.view);
    const version = parseVersionId(value.version);
    return project && (view || value.view === null) && ((view && version) || value.version === null)
      ? { project, view, version } : null;
  }

  async function attach(scope: string, controller: ProjectsController, repository: ProjectContentRepository) {
    const prior = point(scope);
    const registry = controller.getSnapshot().registry;
    if (prior && registry.status === 'ready' && registry.projects.some(p => p.id === prior.project)) {
      // Seed Continue without navigating, opening a website, or writing a project.
      controller.dispatch({ type: 'open-project', projectId: prior.project });
      if (prior.view) {
        const loaded = await repository.load(prior.project).catch(() => null);
        if (loaded?.status === 'ok' && loaded.content.views.some(v => v.id === prior.view)) {
          const version = loaded.content.versions.find(v => v.viewId === prior.view && v.id === prior.version);
          controller.select(prior.view, version?.id ?? null);
        }
      }
      controller.backToGallery();
    }

    let previous = controller.getSnapshot().session;
    controller.subscribe(() => {
      const { session, registry } = controller.getSnapshot();
      const project = session.activeProjectId;
      if (session === previous || !project || registry.status !== 'ready') return;
      const selection = memoryFor(session, project).selection;
      const changed = previous.activeProjectId !== project || memoryFor(previous, project).selection !== selection;
      previous = session;
      if (changed && registry.projects.some(p => p.id === project)) {
        remember(scopeKey(scope), { project, view: selection.viewId, version: selection.versionId }, 2048);
      }
    });
  }

  function verifiedProject(controller: ProjectsController): ProjectContext | null {
    const { registry, session } = controller.getSnapshot();
    const project = registry.status === 'ready' && registry.projects.find(p => p.id === session.activeProjectId);
    return project ? { id: project.id, name: project.name } : null;
  }

  return {
    has: (scope: string) => !!point(scope),
    attach, verifiedProject,
    screens: createScreenPlaces(() => read('hq.design.screen-places.v1', 32 * 1024),
      places => remember('hq.design.screen-places.v1', places, 32 * 1024)),
    board: (project: string) => parseCanvasSession(read(boardKey(project), 64 * 1024)),
    saveBoard: (project: string, session: CanvasSession) => remember(boardKey(project), canvasSessionToJson(session), 64 * 1024),
  };
}

export type ProjectResume = ReturnType<typeof createProjectResume>;
