import { useCallback, useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { ProjectContext } from '@hq/contracts';
import { useToast } from '@hq/ui';
import type { CanvasItemRef } from '../../../canvas/src/contract.ts';
import { appendVersion, newFlow, versionProblem, type FlowDraft } from '../../../flows/src/authoring.ts';
import { flowId, projectId, screenId } from '../../../flows/src/contract.ts';
import '../../../flows/src/flow-authoring.css';
import type { ProjectContent } from '../../../projects/src/content.ts';
import { projectScreens, saveFlowEdit, type FlowStore, type ProjectScreen } from '../flow-authoring.ts';
import type { CaptureReader } from '../flow-captures.ts';
import { PROJECT_VERSIONS_PROVIDER_ID, projectVersionEntity } from '../project-versions.ts';
import type { DesignWorkspace } from '../workspace.ts';
import { FlowEditor } from './FlowEditor.tsx';

export type BoardFlowSource = Awaited<ReturnType<DesignWorkspace['flowsFor']>>;

interface BoardFlowDraft {
  readonly initial: FlowDraft;
  readonly versions: readonly ProjectScreen[];
  readonly readCapture: CaptureReader | null;
  readonly store: FlowStore;
}

/** Keep the opened version list and pins together while the board follows project refreshes. */
export function useBoardFlow(workspace: DesignWorkspace, project: ProjectContext, content: ProjectContent,
  source: BoardFlowSource | null | undefined, onProjects: () => void) {
  const [editor, setEditor] = useState<BoardFlowDraft | null>(null);
  const toast = useToast();
  const mounted = useRef(false);
  useLayoutEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; };
  }, []);
  const enabled = workspace.bridged && workspace.storageTag.status === 'workspace';
  const catalog = useMemo(() => {
    if (!enabled || content.projectId !== project.id) return null;
    const versions = projectScreens(content);
    const byId = new Map<string, ProjectScreen>(versions.map((version) => [version.versionId, version]));
    const entities = new Map<string, string>(content.versions.map((version) => [version.id, projectVersionEntity(content.projectId, version.viewId)]));
    return { versions, byId, entities };
  }, [enabled, content, project.id]);

  const flowFromSelection = useCallback((refs: readonly CanvasItemRef[]) => {
    if (!catalog || !refs.length) return { reason: 'Select saved screens from this project.' };
    if (source === undefined) return { reason: 'Loading saved flows…' };
    if (!source || !('flows' in source)) return { reason: 'Saved flows couldn’t load. Reopen the project to try again.' };
    const selected: ProjectScreen[] = [];
    const seen = new Set<string>();
    const empty = newFlow(projectId(project.id), flowId('selection'));
    for (const ref of refs) {
      if (ref.providerId !== PROJECT_VERSIONS_PROVIDER_ID) return { reason: 'Select only saved project screens.' };
      const version = catalog.byId.get(ref.revision);
      if (!version || catalog.entities.get(ref.revision) !== ref.entityId) return { reason: 'A selected version no longer matches its project view.' };
      if (seen.has(ref.revision)) return { reason: 'Select only one copy of each version.' };
      const reason = versionProblem(empty, version);
      if (reason) return { reason };
      seen.add(ref.revision);
      selected.push(version);
    }
    return { create: () => {
      let initial = newFlow(empty.projectId, flowId(`flow-${crypto.randomUUID()}`));
      for (const [index, version] of selected.entries()) initial = appendVersion(initial, version, screenId(`step-${index + 1}`));
      if (initial.screens.length !== selected.length) {
        toast.show({ tone: 'warning', title: 'Couldn’t add every selected version. Check the selection and try again.' });
        return;
      }
      setEditor((current) => current ?? { initial, versions: catalog.versions, readCapture: source.readCapture, store: {
        project: project.id, repository: source.repository, readContent: () => workspace.readContent(project),
        changed: () => workspace.contentEvents.notify(project.id),
      } });
    } };
  }, [catalog, project, source, workspace, toast]);

  const dialog = editor && <FlowEditor initial={editor.initial} initialScreen={editor.initial.start} original={null}
    versions={editor.versions} readCapture={editor.readCapture} onProjects={onProjects} onClose={() => setEditor(null)}
    onSave={async (flow) => {
      const result = await saveFlowEdit(editor.store, null, flow);
      if (mounted.current && result.status === 'saved') {
        setEditor(null);
        toast.show({ tone: 'success', title: `Saved “${flow.title}” in Flows` });
      }
      return result;
    }} />;
  return { flowFromSelection: enabled ? flowFromSelection : undefined, dialog };
}
