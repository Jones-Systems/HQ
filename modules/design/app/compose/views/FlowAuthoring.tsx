import { useLayoutEffect, useRef, useState } from 'react';
import { InlineNotice } from '@hq/ui';
import { newFlow, type FlowDraft } from '../../../flows/src/authoring.ts';
import { flowId, projectId, type FlowDocument, type ScreenId } from '../../../flows/src/contract.ts';
import {
  openFlowEdit, projectScreens, saveFlowEdit, type FlowStore, type FlowUndo, type ProjectScreen, type StoredFlow,
} from '../flow-authoring.ts';
import type { CaptureReader } from '../flow-captures.ts';
import { FlowAction } from './FlowAction.tsx';
import { FlowEditor } from './FlowEditor.tsx';

interface OpenEditor {
  readonly base: StoredFlow | null;
  readonly initial: FlowDraft;
  readonly versions: readonly ProjectScreen[];
  readonly screen: ScreenId | null;
}

interface AuthoringProps {
  readonly store: FlowStore;
  readonly flow: FlowDocument | null;
  readonly readCapture: CaptureReader | null;
  readonly currentScreen: ScreenId | null;
  readonly onSaved: (flow: FlowDocument, screen: ScreenId) => void;
  readonly onProjects: () => void;
}

/** Mounted for one project. A refresh can replace the library, never the revision a draft was opened against. */
export function FlowAuthoring({ store, flow, readCapture, currentScreen, onSaved, onProjects }: AuthoringProps) {
  const [editor, setEditor] = useState<OpenEditor | null>(null);
  const [operation, setOperation] = useState<'new' | 'edit' | 'undo' | null>(null);
  const [undo, setUndo] = useState<FlowUndo | null>(null);
  const [error, setError] = useState<string | null>(null);
  const busy = useRef(false);
  const mounted = useRef(false);
  const selected = useRef({ id: flow?.id, screen: currentScreen });
  useLayoutEffect(() => { selected.current = { id: flow?.id, screen: currentScreen }; }, [flow?.id, currentScreen]);
  useLayoutEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; };
  }, []);

  async function begin(existing: FlowDocument | null) {
    if (busy.current || editor) return;
    busy.current = true;
    setOperation(existing ? 'edit' : 'new');
    setError(null);
    try {
      const [content, base] = await Promise.all([store.readContent(), existing ? openFlowEdit(store, existing) : null]);
      if (!mounted.current || selected.current.id !== flow?.id) return;
      if (String(content.projectId) !== store.project || existing && !base) {
        store.changed();
        setError('The saved flow or project changed. Review it before editing.');
        return;
      }
      const initial = base?.flow ?? newFlow(projectId(store.project), flowId(`flow-${crypto.randomUUID()}`));
      setEditor({ base, initial, versions: projectScreens(content), screen: existing ? selected.current.screen : null });
    } catch {
      setError('Couldn’t open this project’s saved versions. Try opening the project again.');
    } finally {
      busy.current = false;
      if (mounted.current) setOperation(null);
    }
  }

  async function restore() {
    if (!undo || undo.saved.flow.id !== flow?.id || busy.current || editor) return;
    busy.current = true;
    setOperation('undo');
    setError(null);
    const result = await saveFlowEdit(store, undo.saved, undo.restore, true);
    busy.current = false;
    if (!mounted.current) return;
    setOperation(null);
    if (result.status !== 'failed') setUndo(null);
    if (result.status !== 'saved') setError(result.reason);
    else if (selected.current.id === undo.restore.id) {
      onSaved(undo.restore, undo.restore.screens.find((item) => item.id === selected.current.screen)?.id ?? undo.restore.start);
    }
  }

  const reason = operation ? 'Wait for the current action to finish.' : null;
  return <>
    {error && <InlineNotice tone="warning" title={error} onDismiss={() => setError(null)} />}
    {flow && undo?.saved.flow.id === flow.id &&
      <FlowAction variant="ghost" reason={reason} busy={operation === 'undo'} busyLabel="Undoing" onClick={() => void restore()}>Undo edit</FlowAction>}
    {flow && <FlowAction reason={reason} busy={operation === 'edit'} busyLabel="Opening" onClick={() => void begin(flow)}>Edit flow</FlowAction>}
    <FlowAction variant={flow ? 'secondary' : 'primary'} reason={reason} busy={operation === 'new'} busyLabel="Opening" onClick={() => void begin(null)}>New flow</FlowAction>
    {editor && <FlowEditor initial={editor.initial} original={editor.base?.flow ?? null} versions={editor.versions}
      initialScreen={editor.screen} readCapture={readCapture} onClose={() => setEditor(null)} onProjects={onProjects}
      onSave={async (next, selected) => {
        const result = await saveFlowEdit(store, editor.base, next);
        if (mounted.current && result.status === 'saved') {
          setEditor(null);
          setUndo(result.undo);
          onSaved(next, editor.base?.flow.start === next.start ? selected : next.start);
        }
        return result;
      }} />}
  </>;
}
