import { createElement as h, useEffect, useRef } from 'react';
import type { ProjectsController } from '../controller.ts';
import { ProjectDetail, type ProjectActions } from './detail.ts';
import { GalleryView, type GalleryViewOptions } from './gallery.ts';
import { useProjects } from './hooks.ts';
import { FALLBACK_UI, ProjectsUiContext, type ProjectsUi } from './ui.ts';

export interface ProjectsSectionProps {
  readonly controller: ProjectsController;
  readonly gallery?: GalleryViewOptions;
  /** Project navigation and optional actions on an explicitly selected version. */
  readonly actions?: ProjectActions;
  /** Shared motion and feedback primitives. Without them the section renders the same markup with no animation or toasts. */
  readonly ui?: ProjectsUi;
}

/** Section root: either the all-projects gallery or the open project's overview and captures. */
export function ProjectsSection({ controller, gallery, actions, ui }: ProjectsSectionProps) {
  const snapshot = useProjects(controller);
  const entered = useRef(false);
  useEffect(() => { entered.current = true; }, []);
  const project = snapshot.session.screen === 'project' ? snapshot.session.activeProjectId : null;
  return h(ProjectsUiContext.Provider, { value: ui ?? FALLBACK_UI },
    h('div', { className: 'hqp-root' },
      h('div', { key: project ? `project:${project}` : 'gallery', className: 'hqp-screen' },
        project
          ? h(ProjectDetail, { controller, snapshot, focusTitle: entered.current, ...(actions ? { actions } : {}) })
          : h(GalleryView, { controller, snapshot, focusTitle: entered.current, ...(gallery ? { options: gallery } : {}) }))));
}
