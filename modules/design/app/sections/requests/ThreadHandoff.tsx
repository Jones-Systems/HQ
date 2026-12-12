import { useEffect, useId, useRef, useState } from 'react';
import { Button, Dialog, InlineNotice, Portal, Select, Tooltip } from '@hq/ui';
import type { JonesReviewTarget, JonesReviewTargets, JonesSelection } from '@hq/contracts/jones-code';
import { reviewedDestination, type ReviewFlags } from '../../compose/review-destination.ts';
import type { DecisionPacket, RequestDraft } from '../../../requests/src/contract.ts';
import type { RequestSession } from '../../../requests/src/session.ts';
import { frozenCopy, handoffHold, prepareForRuns, prepareHandoff, reviewMessage, type HandoffInput, type HandoffResult } from './handoff.ts';
import './thread-handoff.css';

export type ReviewHost = Pick<HandoffInput, 'port' | 'name' | 'content'>;
interface Props { host: ReviewHost; session: RequestSession; draft: RequestDraft; onPrepared?: (packet: DecisionPacket) => void }

export function ThreadHandoff(props: Props) {
  const [reviewing, setReviewing] = useState(false);
  const [flags, setFlags] = useState<ReviewFlags>({ external: false, destructive: false });
  const hold = handoffHold(props.session, props.draft);
  const description = useId();
  const hint = hold ?? 'Check the text and destination before choosing what to share.';
  return <div className="hqd-share">
    <Tooltip content={hint}>
      <Button size="sm" variant="primary" aria-haspopup="dialog" aria-disabled={!!hold} aria-describedby={description}
        onClick={() => { if (!hold) setReviewing(true); }}>
        Review handoff
      </Button>
    </Tooltip>
    <span id={description} className={hold ? 'hqd-action-hint' : 'hq-sr-only'}>{hint}</span>
    {reviewing && <Review {...props} flags={flags} setFlags={setFlags} close={() => setReviewing(false)} />}
  </div>;
}

const targetName = (target: JonesReviewTarget) =>
  `${target.kind === 'dispatcher' ? 'Dispatcher · ' : ''}${target.projectLabel} / ${target.title}`;

function suggestion(targets: JonesReviewTargets | null) {
  const slot = targets?.dispatcher;
  return targets?.dispatcherStatus === 'ready' && slot?.kind === 'dispatcher' && slot.slotStatus === 'ready'
    && Number.isSafeInteger(slot.slotRevision) && slot.slotRevision >= 0
    && slot.environmentLabel === targets.environmentLabel ? slot : null;
}

function directThread(item: JonesReviewTarget, targets: JonesReviewTargets) {
  return item.kind === 'thread' && item.slotStatus === null && item.slotRevision === null
    && item.environmentLabel === targets.environmentLabel
    && item.link !== targets.dispatcher?.link && item.token !== targets.dispatcher?.token;
}

const unavailable: Record<JonesReviewTargets['dispatcherStatus'], string> = {
  unbound: 'No Dispatcher is set up here.', needs_reset: 'Dispatcher needs attention in Jones Code.',
  unavailable: 'Couldn’t verify Dispatcher.', 'not-requested': '', ready: 'Couldn’t verify Dispatcher.',
  routing: 'Dispatcher is routing. Refresh when it’s ready. The downstream coding thread is unknown.',
};

function Review({ host, session, draft, close, flags, setFlags, onPrepared }: Props & {
  close: () => void; flags: ReviewFlags; setFlags: (flags: ReviewFlags) => void;
}) {
  const [targets, setTargets] = useState<JonesReviewTargets | null>(null);
  const [target, select] = useState<JonesReviewTarget | null>(null);
  const [browsing, setBrowsing] = useState(false);
  const [projects, setProjects] = useState<readonly JonesSelection[]>([]);
  const [project, setProject] = useState('');
  const [threads, setThreads] = useState<readonly JonesSelection[]>([]);
  const [thread, setThread] = useState('');
  const { external, destructive } = flags;
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [attempt, setAttempt] = useState(0);
  const [acting, setActing] = useState(false);
  const [result, setResult] = useState<HandoffResult | null>(null);
  const inFlight = useRef(false);
  const mounted = useRef(false);
  const generation = useRef(0);
  const { port } = host;
  const delivery = target && onPrepared ? reviewedDestination(target, flags) : null;
  const hold = handoffHold(session, draft);
  const frozen = frozenCopy(session, draft);
  const suggested = suggestion(targets);
  const saved = targets && !external ? targets.threads.filter(item => directThread(item, targets)) : [];
  const choices = suggested ? [suggested, ...saved] : saved;
  const locked = acting || !!result;
  const message = reviewMessage(draft, host.name, flags, target);
  const currentLoad = () => {
    const token = ++generation.current;
    setLoading(true); setError('');
    return () => mounted.current && token === generation.current;
  };

  useEffect(() => {
    mounted.current = true;
    const active = currentLoad();
    setBrowsing(false); select(null); setTargets(null);
    setProject(''); setThread(''); setProjects([]); setThreads([]);
    void (async () => {
      try {
        const response = await port.call('jonesCode.reviewTargets', {});
        if (!active()) return;
        if (!response.ok) throw Error();
        setTargets(response.value);
        select(suggestion(response.value));
        setProjects(response.value.projects);
      } catch {
        if (active()) setError('No verified connection. Check Jones Code in Settings, or copy the text for your own review.');
      } finally { if (active()) setLoading(false); }
    })();
    return () => { mounted.current = false; ++generation.current; };
  }, [port, attempt]);

  const browse = async (mode: 'projects' | 'threads' | 'resolve', token = '') => {
    const active = currentLoad();
    select(null);
    if (mode !== 'resolve') { setThreads([]); setThread(''); }
    if (mode === 'projects') { setProject(''); setBrowsing(true); }
    if (mode === 'threads') setProject(token);
    if (mode === 'resolve') setThread(token);
    try {
      if (mode === 'resolve') {
        const response = await port.call('jonesCode.reviewTargets', { threadToken: token });
        if (!active()) return;
        if (!response.ok || !targets || response.value.threads.length !== 1
          || response.value.environmentLabel !== targets.environmentLabel) throw Error();
        const item = response.value.threads[0]!;
        if (!directThread(item, targets) || !directThread(item, response.value)) throw Error();
        select(item);
      } else {
        const response = mode === 'projects' ? await port.call('jonesCode.projects', {})
          : await port.call('jonesCode.listThreads', { token });
        if (!active()) return;
        if (!response.ok) throw Error();
        (mode === 'projects' ? setProjects : setThreads)(response.value);
        if (!response.value.length) setError(mode === 'projects' ? 'No available projects in this connection.' : 'No eligible active threads returned.');
      }
    } catch {
      if (active()) setError(mode === 'resolve'
        ? 'Can’t use this thread directly. For Dispatcher, go back to destinations and refresh.'
        : 'Couldn’t verify that selection. Refresh and choose again.');
    } finally { if (active()) setLoading(false); }
  };

  const destinationNeeded = (browsing && !target) || (external && target?.kind === 'thread')
    || (target?.kind === 'dispatcher' && target !== suggested);
  const submit = async (prepare = false) => {
    if (loading || locked || inFlight.current || hold || destinationNeeded) return;
    inFlight.current = true;
    setActing(true);
    const operation = generation.current;
    const current = () => mounted.current && operation === generation.current;
    const input = { ...host, session, draft, flags, target, current };
    const outcome = prepare ? await prepareForRuns(input) : await prepareHandoff(input);
    if (!current()) return;
    if (outcome.status === 'prepared') {
      close();
      onPrepared?.(outcome.packet);
      return;
    }
    if (outcome.status === 'changed') select(null);
    setResult(outcome);
    setActing(false);
  };
  const label = target ? 'Copy and open thread' : 'Copy text only';
  return <Portal><Dialog open title="Review handoff" className="hqd-handoff" onClose={() => { if (!inFlight.current || result) close(); }}
    actions={<>
      <Button variant="ghost" disabled={acting} onClick={close}>{result ? 'Done' : 'Cancel'}</Button>
      {delivery && !result && <Button variant="primary" disabled={loading || acting || !!hold || destinationNeeded}
        onClick={() => void submit(true)}>Prepare in Runs</Button>}
      {!result && <Button variant={delivery ? 'secondary' : 'primary'} disabled={loading || acting || !!hold || destinationNeeded} onClick={() => void submit()}>
        {acting ? 'Checking…' : frozen ? label : target ? 'Freeze, copy and open thread' : 'Freeze and copy text'}
      </Button>}
    </>}>
    <div className="hqd-handoff-content">
      <fieldset disabled={locked || loading}>
        <legend>Destination{targets ? ` · ${targets.environmentLabel}` : ''}</legend>
        {!browsing && <div className="hqd-handoff-choices">
          <Select label="Destination" hideLabel value={target?.token ?? 'manual'} onChange={(e) => {
            select(choices.find((item) => item.token === e.currentTarget.value) ?? null);
          }}>
            {choices.map((item) => <option key={item.token} value={item.token}>{targetName(item)}</option>)}
            <option value="manual">Copy review text only</option>
          </Select>
          {targets && !external && <Button size="sm" variant="ghost" onClick={() => {
            if (!projects.length) void browse('projects');
            else { setBrowsing(true); select(null); setThread(''); setProject(''); setThreads([]); }
          }}>Choose another thread</Button>}
          <Button size="sm" variant="ghost" onClick={() => setAttempt((n) => n + 1)}>Refresh</Button>
        </div>}
        {browsing && <>
          <Select label="Jones Code project" value={project} placeholder="Choose a project"
            onChange={(e) => void browse('threads', e.currentTarget.value)}>
            {projects.map((item) => <option key={item.token} value={item.token}>{item.label}</option>)}
          </Select>
          {/* The list exposes only labels and opaque tokens. Check identity on selection, never by title. */}
          {project && <Select label="Thread to check" value={thread} placeholder="Choose a thread"
            description="HQ checks the selected thread before offering it as a destination. Dispatcher is available only through the ready slot."
            onChange={(e) => void browse('resolve', e.currentTarget.value)}>
            {threads.map((item) => <option key={item.token} value={item.token}>{item.label}</option>)}
          </Select>}
          <div><Button variant="ghost" size="sm" onClick={() => { setBrowsing(false); select(null); setError(''); }}>Back to destinations</Button>
            <Button variant="ghost" size="sm" onClick={() => void browse('projects')}>Browse projects</Button></div>
        </>}
        {targets && !browsing && !result && <span role="status">
          {suggested ? `Dispatcher is ready · Slot revision ${suggested.slotRevision}` : unavailable[targets.dispatcherStatus]}
        </span>}
        {target && result?.status !== 'copied-only' && <div className="hqd-handoff-target">
          <strong>{targetName(target)}</strong>
          <span>{target.kind === 'dispatcher'
            ? 'Suggested destination. The downstream coding thread is unknown. Review the proposed route in Jones Code before approving it.'
            : 'Existing thread in the active connection.'}</span>
          <code>{target.link}</code>
          {delivery && target.delivery && <span>Prepare a saved version for {target.delivery.model.model} · {target.delivery.model.provider}. Review the full packet and confirm separately in Runs.</span>}
        </div>}
        {!!targets?.unavailableCount && <span>{targets.unavailableCount} saved destinations couldn’t be verified.</span>}
        <label className="hqd-review-check"><input type="checkbox" checked={external} onChange={(e) => {
          setFlags({ ...flags, external: e.target.checked });
          if (e.target.checked && (browsing || target?.kind === 'thread')) {
            setBrowsing(false); select(suggested); setError('');
          }
        }} />Includes someone else’s feedback</label>
        {external && <span>External feedback can go through a ready Dispatcher or stay as text only.</span>}
        <label className="hqd-review-check"><input type="checkbox" checked={destructive}
          onChange={(e) => setFlags({ ...flags, destructive: e.target.checked })} />Could remove data or access</label>
      </fieldset>
      {loading && <span role="status">Checking Jones Code…</span>}
      {!!error && <span role="status">{error}</span>}
      <label className="hqd-handoff-message">Text to copy<textarea readOnly value={message} rows={9} /></label>
      {result ? <InlineNotice tone={result.status === 'requested' || result.status === 'copied' ? 'info' : 'warning'}
        title={result.message} /> : <p>{!frozen && 'Freezing saves this version of the request in HQ. '}
        {target ? 'Copy and open uses only the thread address. Paste and send in Jones Code.' : 'Only the text above goes to the clipboard.'}</p>}
    </div>
  </Dialog></Portal>;
}
