import { useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { Button, Dialog, Portal, Select, TextField } from '@hq/ui';
import {
  appendVersion, dropStep, finishDraft, linksTouching, moveScreen, removeLink, upsertLink, versionProblem, type FlowDraft,
} from '../../../flows/src/authoring.ts';
import {
  FLOW_PLATFORMS, screenId, type FlowDocument, type HotspotId, type ScreenId,
} from '../../../flows/src/contract.ts';
import { screenName } from '../../../flows/src/presentation.ts';
import { canonicalize } from '../../../flows/src/jcs.ts';
import type { FlowSaveResult, ProjectScreen } from '../flow-authoring.ts';
import { useFlowCapturePreviews, type CaptureReader } from '../flow-captures.ts';
import { FlowAction } from './FlowAction.tsx';
import { FlowLinkEditor } from './FlowLinkEditor.tsx';

interface EditorProps {
  readonly initial: FlowDraft;
  readonly original: FlowDocument | null;
  readonly initialScreen: ScreenId | null;
  readonly versions: readonly ProjectScreen[];
  readonly readCapture: CaptureReader | null;
  readonly onClose: () => void;
  readonly onProjects: () => void;
  readonly onSave: (flow: FlowDocument, selected: ScreenId) => Promise<FlowSaveResult>;
}

interface Selection {
  readonly draft: FlowDraft;
  readonly screen: ScreenId | null;
  readonly link: HotspotId | null;
}

function VersionPicker({ versions, draft, add }: {
  readonly versions: readonly ProjectScreen[];
  readonly draft: FlowDraft;
  readonly add: (version: ProjectScreen) => void;
}) {
  const [choice, setChoice] = useState('');
  const options = versions.map((version) => ({ version, problem: versionProblem(draft, version) }));
  const available = options.filter((item) => !item.problem);
  const chosen = (available.find(({ version }) => version.versionId === choice) ?? available[0])?.version;
  return <div className="hqd-flow-editor__picker">
    <Select label="Saved version" size="sm" value={chosen?.versionId ?? ''} placeholder="No more versions"
      onChange={(event) => setChoice(event.currentTarget.value)}
      options={options.map(({ version, problem }) => ({
        value: version.versionId, label: problem ? `${version.label} · ${problem}` : version.label, disabled: !!problem,
      }))} />
    <FlowAction reason={chosen ? null : 'No other project version is available to add.'} onClick={() => chosen && add(chosen)}>Add screen</FlowAction>
    {chosen && <p title={`${chosen.route} · ${chosen.versionId}`}>{chosen.route} · {chosen.viewport.w} × {chosen.viewport.h}</p>}
  </div>;
}

export function FlowEditor({ initial, original, initialScreen, versions, readCapture, onClose, onProjects, onSave }: EditorProps) {
  const [selection, setSelection] = useState<Selection>({ draft: initial, screen: initialScreen ?? initial.start, link: null });
  const { draft } = selection;
  const [history, setHistory] = useState<readonly Selection[]>([]);
  const group = useRef<string | undefined>(undefined);
  const [discard, setDiscard] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<Exclude<FlowSaveResult, { status: 'saved' }> | null>(null);
  const writing = useRef(false);
  const list = useRef<HTMLOListElement>(null);
  const screen = draft.screens.find((item) => item.id === selection.screen) ?? draft.screens[0];
  const position = screen ? draft.screens.indexOf(screen) : -1;
  const links = draft.hotspots.filter((item) => item.screenId === screen?.id);
  const removedLinks = screen ? linksTouching(draft, screen.id).size : 0;
  const previews = useFlowCapturePreviews(screen ? [screen] : [], readCapture);
  const checked = useMemo(() => finishDraft(draft, original), [draft, original]);
  const dirty = draft !== initial && (!original || !checked.ok || canonicalize(checked.flow) !== canonicalize(original));
  const blocked = error && error.status !== 'failed' ? error.reason : null;
  const problem = blocked || (!checked.ok ? checked.reason : !dirty ? 'Make a change to save this flow.' : null);
  const editing = !!original;
  const label = editing ? 'Save changes' : 'Create flow';
  const versionNames = new Map(versions.map((version) => [version.versionId, version.label]));
  useLayoutEffect(() => {
    list.current?.querySelector('[aria-current="step"]')?.scrollIntoView?.({ block: 'nearest' });
  }, [screen?.id, position]);

  const select = (next: Selection) => {
    group.current = undefined;
    setSelection(next);
    setDiscard(false);
  };
  const change = (next: FlowDraft, selected: ScreenId | null = screen?.id ?? null, link: HotspotId | null = selection.link, field?: string) => {
    if (writing.current || blocked || next === draft) return;
    if (!field || group.current !== field) setHistory((past) => [...past.slice(-31), selection]);
    group.current = field;
    setSelection({ draft: next, screen: selected, link });
    setDiscard(false);
    setError(null);
  };
  const undo = () => {
    const previous = history.at(-1);
    if (!previous || writing.current || blocked) return;
    select(previous);
    setHistory(history.slice(0, -1));
    setError(null);
  };
  const cancel = () => {
    if (writing.current) return;
    if (dirty && !blocked) { setDiscard(!discard); return; }
    onClose();
  };
  const save = async () => {
    if (!screen || writing.current || problem || !checked.ok) return;
    writing.current = true;
    setSaving(true);
    const result = await onSave(checked.flow, screen.id);
    if (result.status !== 'saved') {
      setError(result);
      setSaving(false);
      writing.current = false;
    }
  };
  const keyDown = (event: KeyboardEvent) => {
    if (!event.metaKey && !event.ctrlKey || event.altKey || event.shiftKey) return;
    if (event.key === 'Enter') { event.preventDefault(); void save(); }
    if (event.key.toLowerCase() === 'z' && !(event.target instanceof HTMLInputElement)) {
      event.preventDefault();
      undo();
    }
  };
  const actions = discard ? <>
    <span role="alert">Discard your changes?</span>
    <Button size="sm" onClick={() => setDiscard(false)}>Keep editing</Button>
    <Button size="sm" variant="danger" onClick={onClose}>Discard changes</Button>
  </> : <>
    <FlowAction reason={blocked || (saving ? 'Saving changes.' : history.length ? null : 'There are no changes to undo.')} onClick={undo}>Undo</FlowAction>
    <span className="hqd-flow-editor__message" role={error ? 'alert' : 'status'}>{error?.reason || (!checked.ok && dirty ? checked.reason : null)}</span>
    <FlowAction reason={saving ? 'Saving changes.' : null} onClick={cancel}>{blocked ? 'Close' : 'Cancel'}</FlowAction>
    <FlowAction variant="primary" reason={problem} busy={saving} busyLabel="Saving" onClick={() => void save()}>{label}</FlowAction>
  </>;

  return <Portal>
    <Dialog open title={editing ? 'Edit flow' : 'New flow'} className="hqd-flow-editor" onClose={cancel} dismissOnScrim={false} actions={actions}>
      <div className="hqd-flow-editor__body" onKeyDown={keyDown} onBlur={() => { group.current = undefined; }} inert={saving || !!blocked || discard}>
        <div className="hqd-flow-editor__fields">
          <TextField label="Flow name" multiline={false} size="sm" value={draft.title} maxLength={300} placeholder="Name this flow"
            onChange={(event) => change({ ...draft, title: event.currentTarget.value }, selection.screen, selection.link, 'title')} />
          <Select label="Platform" size="sm" value={draft.platform} options={FLOW_PLATFORMS.map((platform) => ({
            value: platform, label: { web: 'Web', ios: 'iOS', android: 'Android', desktop: 'Desktop' }[platform],
          }))} onChange={(event) => {
            const platform = FLOW_PLATFORMS.find((item) => item === event.currentTarget.value);
            if (platform) change({ ...draft, platform });
          }} />
          {versions.length > 0 && <VersionPicker versions={versions} draft={draft} add={(version) => {
            const id = screenId(crypto.randomUUID());
            change(appendVersion(draft, version, id), id, null);
          }} />}
        </div>
        {screen ? <div className="hqd-flow-editor__work">
          <section className="hqd-flow-steps" aria-label="Screen order">
            <h3>Screens · {draft.screens.length}</h3>
            <ol ref={list}>
              {draft.screens.map((item, i) => <li key={item.id}>
                <button type="button" aria-current={item === screen ? 'step' : undefined} data-flow-step={item.id}
                  title={`${versionNames.get(item.versionId) ?? item.versionId} · ${item.route}`}
                  onClick={() => select({ draft, screen: item.id, link: null })}>
                  <span>{i + 1}</span>
                  <span>{screenName(item)}<small>{versionNames.get(item.versionId) ?? item.versionId}</small></span>
                  {draft.start === item.id && <b>Start</b>}
                </button>
              </li>)}
            </ol>
            <div className="hqd-flow-steps__actions">
              <FlowAction reason={!position ? 'This is the first screen.' : null} onClick={() => change(moveScreen(draft, screen.id, -1))}>Earlier</FlowAction>
              <FlowAction reason={position === draft.screens.length - 1 ? 'This is the last screen.' : null}
                onClick={() => change(moveScreen(draft, screen.id, 1))}>Later</FlowAction>
              <FlowAction reason={draft.start === screen.id ? 'This is the start screen.' : null}
                onClick={() => change({ ...draft, start: screen.id })}>Set as start</FlowAction>
              <Button size="sm" variant="danger-ghost" onClick={() => {
                const next = dropStep(draft, screen.id);
                change(next, (next.screens[position] ?? next.screens.at(-1))?.id ?? null, null);
              }}>Remove screen</Button>
            </div>
            {removedLinks > 0 && <p>Removing this screen also removes {removedLinks} {removedLinks === 1 ? 'link' : 'links'}.</p>}
          </section>
          <FlowLinkEditor screen={screen} screens={draft.screens} links={links} selected={selection.link} previews={previews}
            onSelect={(link) => select({ draft, screen: screen.id, link: link.id })}
            onEdit={(link, field) => change(upsertLink(draft, link), screen.id, link.id, field && `${link.id}/${field}`)}
            onRemove={(id) => change(removeLink(draft, id), screen.id, null)} />
        </div> : <div className="hqd-flow-editor__empty">
          <h3>{versions.length ? 'Choose a version and add your first screen' : 'Save a screen version in Projects first'}</h3>
          <p>{versions.length ? 'Arrange screens in playback order, then draw links between them.' : 'Return here to create a flow from those versions.'}</p>
          {!versions.length && !dirty && <Button size="sm" onClick={onProjects}>Open Projects</Button>}
        </div>}
      </div>
    </Dialog>
  </Portal>;
}
