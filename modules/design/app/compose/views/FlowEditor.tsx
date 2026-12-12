import { useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { Button, Dialog, Portal, Select, TextField } from '@hq/ui';
import {
  appendVersion, dropStep, finishDraft, linksTouching, moveScreen, removeLink, upsertLink, versionProblem, type FlowDraft,
} from '../../../flows/src/authoring.ts';
import {
  FLOW_PLATFORMS, screenId, type FlowDocument, type HotspotId, type Screen, type ScreenId,
} from '../../../flows/src/contract.ts';
import { screenName } from '../../../flows/src/presentation.ts';
import { canonicalize } from '../../../flows/src/jcs.ts';
import { replacementFor, samePin, type FlowSaveResult, type ProjectScreen } from '../flow-authoring.ts';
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

function versionName(version: ProjectScreen) {
  return version.ordinal ? `v${version.ordinal} · ${version.versionLabel ?? version.versionId}` : version.label;
}

function fitAroundNotifications(dialog: HTMLElement, stack: HTMLElement) {
  // Keep short confirmations from moving hit targets as they expire. Expanded stacks can collapse again.
  let reserved = 0;
  function fit() {
    const box = stack.getBoundingClientRect();
    const occupied = box.height > 0 ? Math.ceil(window.innerHeight - box.top) : 0;
    const compact = occupied <= window.innerHeight / 3;
    const beside = !compact && box.left >= 320;
    if (compact) reserved = Math.max(reserved, occupied);
    const bottom = beside ? 0 : Math.max(reserved, occupied);
    const right = beside ? Math.ceil(window.innerWidth - box.left) : 0;
    if (dialog.style.getPropertyValue('--hqd-flow-bottom') === `${bottom}px` &&
        dialog.style.getPropertyValue('--hqd-flow-right') === `${right}px`) return;
    dialog.style.setProperty('--hqd-flow-bottom', `${bottom}px`);
    dialog.style.setProperty('--hqd-flow-right', `${right}px`);
    const active = document.activeElement;
    if (active instanceof HTMLElement && dialog.contains(active)) active.scrollIntoView?.({ block: 'nearest' });
  }
  function resize() { reserved = 0; fit(); }
  // F8 targets the shell's Undo outside the portal. Keep the kit's focus trap for every other destination.
  function allowNotificationFocus(event: FocusEvent) {
    if (event.target instanceof Node && stack.contains(event.target) && !dialog.closest('[inert]')) event.stopPropagation();
  }
  fit();
  const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(fit);
  observer?.observe(stack);
  window.addEventListener('resize', resize);
  document.body.addEventListener('focusin', allowNotificationFocus);
  return () => {
    observer?.disconnect();
    window.removeEventListener('resize', resize);
    document.body.removeEventListener('focusin', allowNotificationFocus);
  };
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
        value: version.versionId, label: `${version.label} · ${version.versionId}${problem ? ` · ${problem}` : ''}`, disabled: !!problem,
      }))} />
    <FlowAction reason={chosen ? null : 'No other project version is available to add.'} onClick={() => chosen && add(chosen)}>Add screen</FlowAction>
    {chosen && <p title={`${chosen.route} · ${chosen.versionId}`}>{chosen.route} · {chosen.viewport.w} × {chosen.viewport.h}</p>}
  </div>;
}

function ReplaceVersion({ draft, screen, current, versions, change }: {
  readonly draft: FlowDraft;
  readonly screen: Screen;
  readonly current: ProjectScreen | undefined;
  readonly versions: readonly ProjectScreen[];
  readonly change: (draft: FlowDraft) => void;
}) {
  const [open, setOpen] = useState(false);
  const picker = useRef<HTMLSelectElement>(null);
  useLayoutEffect(() => {
    if (open) picker.current?.focus();
  }, [open]);
  const options = versions
    .filter((item) => item.projectId === draft.projectId && item.viewId === current?.viewId)
    .map((version) => ({ version, result: version.versionId === screen.versionId ? null : replacementFor(draft, screen, current, version) }));
  const reasons = new Set(options.flatMap(({ result }) => result && !result.ok ? [result.reason] : []));
  const reason = !current?.viewId || !current.captureDigest ? 'This step has no matching project capture.'
    : options.some(({ result }) => result?.ok) ? null
    : [...reasons].join(' ') || 'Save another version of this view in Projects first.';
  return <div className="hqd-flow-steps__replace">
    <FlowAction reason={reason} aria-expanded={open && !reason} onClick={() => setOpen(!open)}>Replace version</FlowAction>
    {reason && <p>{reason}</p>}
    {open && !reason && current && <>
      <Select label="Replacement version" size="sm" ref={picker} value={screen.versionId}
        onChange={(event) => {
          const result = options.find(({ version }) => version.versionId === event.currentTarget.value)?.result;
          if (!result?.ok) return;
          change({ ...draft, screens: draft.screens.map((item) => item === screen ? result.screen : item) });
        }}
        description="Links stay with this step. Feedback stays on its original version.">
        {options.map(({ version, result }) => <option key={version.versionId} value={version.versionId} disabled={result?.ok === false}>
          {versionName(version)} · {version.versionId}{result && !result.ok && ` · ${result.reason}`}
        </option>)}
      </Select>
      <p role="status">Step {draft.screens.indexOf(screen) + 1} · {versionName(current)}</p>
      <details onToggle={({ currentTarget }) => {
        if (currentTarget.open) currentTarget.scrollIntoView({ block: 'nearest', inline: 'nearest' });
      }}>
        <summary tabIndex={0}>Version ID</summary>
        <code>{current.versionId}</code>
      </details>
    </>}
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
  const body = useRef<HTMLDivElement>(null);
  const keep = useRef<HTMLButtonElement>(null);
  const cancelButton = useRef<HTMLButtonElement>(null);
  const saveButton = useRef<HTMLButtonElement>(null);
  const beforeDiscard = useRef<HTMLElement | null>(null);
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
  const byVersion = useMemo(() => new Map(versions.map((version) => [version.versionId, version])), [versions]);
  const pinned = (item: Screen) => {
    const version = byVersion.get(item.versionId);
    return version && version.projectId === draft.projectId && samePin(item, version) ? version : undefined;
  };
  useLayoutEffect(() => {
    const dialog = body.current?.closest<HTMLElement>('.hqd-flow-editor');
    const stack = document.querySelector<HTMLElement>('.hq-toast-viewport');
    if (dialog && stack) return fitAroundNotifications(dialog, stack);
  }, []);
  useLayoutEffect(() => {
    if (discard) keep.current?.focus();
    else if (beforeDiscard.current) {
      const previous = beforeDiscard.current;
      beforeDiscard.current = null;
      (previous.isConnected ? previous : cancelButton.current)?.focus();
    } else if (blocked) cancelButton.current?.focus();
  }, [discard, blocked]);
  useLayoutEffect(() => {
    // In the single-column layout the outer scroller must stay on the focused control.
    const options = { block: 'nearest', container: 'nearest' } as const;
    list.current?.querySelector('[aria-current="step"]')?.scrollIntoView?.(options);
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
    if (discard) { setDiscard(false); return; }
    if (dirty && !blocked) {
      const active = document.activeElement;
      beforeDiscard.current = active instanceof HTMLElement && body.current?.contains(active) ? active : cancelButton.current;
      setDiscard(true);
      return;
    }
    onClose();
  };
  const save = async () => {
    if (!screen || writing.current || discard || problem || !checked.ok) return;
    writing.current = true;
    saveButton.current?.focus();
    setSaving(true);
    const result = await onSave(checked.flow, screen.id);
    if (result.status !== 'saved') {
      setError(result);
      setSaving(false);
      writing.current = false;
    }
  };
  const keyDown = (event: KeyboardEvent) => {
    if (event.defaultPrevented || event.nativeEvent.isComposing || (!event.metaKey && !event.ctrlKey) || event.altKey || event.shiftKey) return;
    if (event.key === 'Enter') {
      event.preventDefault();
      event.stopPropagation();
      if (!event.repeat) void save();
    }
    if (!discard && event.key.toLowerCase() === 'z' && !(event.target instanceof HTMLInputElement)) {
      event.preventDefault();
      event.stopPropagation();
      undo();
    }
  };
  const actions = discard ? <>
    <span role="alert">Discard your changes?</span>
    <Button ref={keep} size="sm" onClick={cancel}>Keep editing</Button>
    <Button size="sm" variant="danger" onClick={onClose}>Discard changes</Button>
  </> : <>
    <FlowAction reason={blocked || (saving ? 'Saving changes.' : history.length ? null : 'There are no changes to undo.')} onClick={undo}>Undo</FlowAction>
    <span className="hqd-flow-editor__message" role={error ? 'alert' : 'status'}>{error?.reason || (!checked.ok && dirty ? checked.reason : null)}</span>
    <FlowAction ref={cancelButton} reason={saving ? 'Saving changes.' : null} onClick={cancel}>{blocked ? 'Close' : 'Cancel'}</FlowAction>
    <FlowAction ref={saveButton} variant="primary" reason={problem} busy={saving} busyLabel="Saving" onClick={() => void save()}>{label}</FlowAction>
  </>;

  return <Portal><div onKeyDown={keyDown}>
    <Dialog open title={editing ? 'Edit flow' : 'New flow'} className="hqd-flow-editor" onClose={cancel} dismissOnScrim={false} actions={actions}>
      <div ref={body} className="hqd-flow-editor__body" onBlur={() => { group.current = undefined; }} inert={saving || !!blocked || discard}>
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
              {draft.screens.map((item, i) => {
                const version = pinned(item);
                const caption = version ? versionName(version) : item.versionId;
                return <li key={item.id}>
                  <button type="button" aria-current={item === screen ? 'step' : undefined} data-flow-step={item.id}
                    title={`${version ? caption : 'Unknown version'} · ${item.versionId} · ${item.route}`}
                    onClick={() => select({ draft, screen: item.id, link: null })}>
                    <span>{i + 1}</span>
                    <span>{screenName(item)}<small>{caption}</small></span>
                    {draft.start === item.id && <b>Start</b>}
                  </button>
                </li>;
              })}
            </ol>
            {editing && <ReplaceVersion key={screen.id} draft={draft} screen={screen} current={pinned(screen)} versions={versions} change={change} />}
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
          <FlowLinkEditor key={screen.versionId} screen={screen} screens={draft.screens} links={links} selected={selection.link} previews={previews}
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
  </div></Portal>;
}
