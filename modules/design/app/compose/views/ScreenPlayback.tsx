import { use, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { animateElement, Button, InlineNotice, Select, useReducedMotion } from '@hq/ui';
import type { Screen } from '../../../flows/src/contract.ts';
import { PrototypePlayerView, usePrototypePlayer } from '../../../flows/src/views.ts';
import '../../../flows/src/flows.css';
import { finishDraft } from '../../../flows/src/authoring.ts';
import { saveFlowEdit, type FlowSaveResult, type FlowStore } from '../flow-authoring.ts';
import { useFlowCapturePreviews, type CaptureReader } from '../flow-captures.ts';
import { isCanvasEntryCurrent, walkthroughs, type Walkthrough, type ScreenTarget } from '../screen-actions.ts';
import type { DesignWorkspace } from '../workspace.ts';
import type { ScreenActionHost } from './ScreenActions.tsx';
import { FlowAction } from './FlowAction.tsx';
import { SavedScreenReview } from './AnnotationsView.tsx';
import './screen-playback.css';

type Host = ScreenActionHost & { readonly target: ScreenTarget };
type Workspace = Extract<DesignWorkspace, { bridged: true }>;

/** Keep the same flow and pinned version set during playback, even if an import lands in the background. */
export function ScreenPlayback({ workspace, ...host }: Host & { workspace: Workspace }) {
  const { target } = host;
  const [source] = useState(() => workspace.flowsFor(target.project, { revision: workspace.contentEvents.revision(target.project.id) }));
  const { flows, readCapture, repository } = use(source);
  const [choices] = useState(() => walkthroughs(target, flows, `flow-${crypto.randomUUID()}`));
  const [prior] = useState(() => workspace.resume?.screens.playback(target.content, target.version.id, choices));
  const focused = target.canvas?.focusedFlow;
  const [index, setIndex] = useState(() => {
    if (focused) return choices.findIndex(({ flow }) => flow.id === focused.id);
    if (target.canvas && choices.length > 1) return -1;
    return prior?.index ?? 0;
  });
  const item = choices[index];
  const picker = choices.length > 1 && <Select label="Play in flow" size="sm" value={item ? String(index) : ''} title={item?.flow.title}
    placeholder={item ? undefined : 'Choose a flow'} onChange={(event) => setIndex(Number(event.currentTarget.value))}>
    {choices.map(({ flow }, i) => <option key={flow.id} value={String(i)}>{flow.title} · {flow.screens.length} steps</option>)}
  </Select>;
  if (!item && focused) return <InlineNotice tone="warning" title="The focused flow can’t play this version">
    “{focused.title}” changed or has no unique match for this screen. Return to the canvas and choose a flow or leave focus.
  </InlineNotice>;
  if (!item && picker) return <><p>This version belongs to several flows.</p>{picker}</>;
  if (!item) return <InlineNotice tone="warning" title="This screen isn’t ready to play">
    Choose a saved version with a complete capture and screen size.
  </InlineNotice>;
  const player = <div className="hqd-playback">
    <Player {...host} key={item.flow.id} workspace={workspace} item={item} readCapture={readCapture}
      resume={prior?.index === index ? prior.position : undefined} picker={picker}
      repository={repository} />
  </div>;
  return target.canvas && item.saved
    ? <CanvasEntry key={item.flow.id} workspace={workspace} target={target} item={item} repository={repository}>{player}</CanvasEntry>
    : player;
}

function CanvasEntry({ workspace, target, item, repository, children }: {
  workspace: Workspace; target: ScreenTarget; item: Walkthrough; repository: FlowStore['repository']; children: ReactNode;
}) {
  const [status, setStatus] = useState<'checking' | 'ready' | 'stale' | 'failed'>('checking');
  useEffect(() => {
    let live = true;
    isCanvasEntryCurrent(target, item, repository, workspace.readContent).then((current) => {
      if (!live) return;
      setStatus(current ? 'ready' : 'stale');
      if (!current) workspace.retry(target.project.id);
    }, () => { if (live) setStatus('failed'); });
    return () => { live = false; };
  }, [workspace, target, item, repository]);
  if (status === 'checking') return <p role="status">Checking saved flow…</p>;
  if (status === 'failed') return <InlineNotice tone="warning" title="Couldn’t check the saved flow">
    Return to the canvas and try again.
  </InlineNotice>;
  if (status === 'stale') return <InlineNotice tone="warning" title="This saved flow is no longer available as shown">
    Return to the canvas and check “{item.flow.title}” and the selected version before playing again.
  </InlineNotice>;
  return children;
}

function SaveWalkthrough({ item, store, onSaved }: { item: Walkthrough; store: FlowStore; onSaved: () => void }) {
  const [naming, setNaming] = useState(false);
  const [name, setName] = useState(item.flow.title);
  const [result, setResult] = useState<FlowSaveResult | null>(null);
  const [saving, setSaving] = useState(false);
  const busy = useRef(false);
  const locked = saving || result?.status === 'uncertain' || result?.status === 'stale';
  const save = async () => {
    if (busy.current || locked) return;
    const checked = finishDraft({ ...item.flow, title: name }, null);
    if (!checked.ok) { setResult({ status: 'failed', reason: checked.reason }); return; }
    busy.current = true;
    setSaving(true);
    const saved = await saveFlowEdit(store, null, checked.flow);
    if (saved.status === 'saved') onSaved();
    setResult(saved);
    busy.current = saved.status !== 'failed';
    setSaving(false);
  };
  if (result?.status === 'saved') return <strong role="status" title={name.trim()}>Saved in Flows · {name.trim()}</strong>;
  if (!naming) return <>
    <span>Quick play · {item.flow.screens.length === 1 ? '1 screen' : `${item.flow.screens.length} screens`}</span>
    <Button size="sm" onClick={() => setNaming(true)}>Save as flow</Button>
  </>;
  return <form onSubmit={(event) => { event.preventDefault(); void save(); }}>
    <input autoFocus aria-label="Flow name" value={name} maxLength={300} disabled={locked}
      onFocus={(event) => event.currentTarget.select()} onChange={(event) => setName(event.currentTarget.value)} />
    <Button size="sm" type="submit" variant="primary" disabled={locked}>{saving ? 'Saving…' : 'Save flow'}</Button>
    {!locked && <Button size="sm" type="button" variant="ghost" onClick={() => { setNaming(false); setResult(null); }}>Cancel</Button>}
    {result && <span role="alert">{result.reason}</span>}
  </form>;
}

function Player({ target, surface, navigate, workspace, item, readCapture, resume, picker, repository }: Host & {
  workspace: Workspace;
  item: Walkthrough;
  readCapture: CaptureReader | null;
  resume: number | undefined;
  picker: ReactNode;
  repository: FlowStore['repository'];
}) {
  const { flow, entry } = item;
  const [saved, setSaved] = useState(item.saved);
  const [canResume, setCanResume] = useState(resume !== undefined && flow.screens[resume]?.id !== entry);
  const last = useRef({ id: entry, saved: item.saved });
  const reduced = useReducedMotion();
  const { player, state, dispatch } = usePrototypePlayer(flow, entry);
  const root = useRef<HTMLDivElement>(null);
  const position = flow.screens.findIndex((step) => step.id === state.current);
  const current = flow.screens[position];
  const viewport = current?.viewport;
  useEffect(() => {
    if (!current || (current.id === last.current.id && saved === last.current.saved)) return;
    last.current = { id: current.id, saved };
    setCanResume(false);
    workspace.resume?.screens.step(target.version.id, { ...item, saved }, current);
  }, [current, item, saved, target.version.id, workspace]);
  const nearby = useMemo(() => flow.screens.slice(Math.max(0, position - 1), position + 2), [flow, position]);
  const previews = useFlowCapturePreviews(nearby, readCapture, state.current ?? undefined);
  useEffect(() => { root.current?.querySelector<HTMLElement>('[data-stage]')?.focus({ preventScroll: true }); }, []);
  const review = (screen: Screen, resume: () => void) => <div className="hqd-playback-review">
    <Button className="hqd-playback-resume" size="sm" autoFocus onClick={resume}>
      <svg aria-hidden="true" viewBox="0 0 16 16"><path d="M4 2.5 13 8l-9 5.5Z" /></svg>
      Back to playback
    </Button>
    <div className="hqd-playback-pane">
      <SavedScreenReview project={target.project} surface={surface} navigate={navigate}
        versionId={screen.versionId} captureDigest={screen.captureDigest ?? ''} />
    </div>
  </div>;
  return <>
    <div className="hqd-playback-bar">
      {picker || (item.saved ? <strong title={item.flow.title}>{item.flow.title}</strong>
        : <SaveWalkthrough item={item} onSaved={() => setSaved(true)} store={{ project: target.project.id, repository,
          readContent: () => workspace.readContent(target.project), changed: () => workspace.contentEvents.notify(target.project.id) }} />)}
      {canResume && resume !== undefined && <Button size="sm" onClick={() => {
        dispatch({ type: 'start', screenId: flow.screens[resume]!.id });
        root.current?.querySelector<HTMLElement>('[data-stage]')?.focus({ preventScroll: true });
      }}>Resume at step {resume + 1}</Button>}
    </div>
    <div ref={root} className="hqd-playback-pane hqd-flows hqd-flows--focused"
      data-portrait={viewport && viewport.h > viewport.w ? true : undefined}>
      <PrototypePlayerView player={player} state={state} dispatch={dispatch} previews={previews}
        ui={{ review, motion: { reduced, animate: animateElement }, action: (props) => <FlowAction {...props} />,
          notice: (notice) => <InlineNotice tone={notice.tone} title={notice.title}>{notice.detail}</InlineNotice> }} />
    </div>
  </>;
}
