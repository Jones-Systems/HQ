import { useEffect, useRef, useState } from 'react';
import { Button, Dialog, InlineNotice, Portal, Select } from '@hq/ui';
import type { JonesReviewTarget, JonesReviewTargets, JonesSelection } from '@hq/contracts/jones-code';
import type { RequestDraft } from '../../../requests/src/contract.ts';
import type { RequestSession } from '../../../requests/src/session.ts';
import { frozenCopy, handoffHold, prepareHandoff, reviewMessage, type HandoffInput, type HandoffResult } from './handoff.ts';
import './thread-handoff.css';

export type ReviewHost = Pick<HandoffInput, 'port' | 'name' | 'content'>;
interface Props { host: ReviewHost; session: RequestSession; draft: RequestDraft }

export function ThreadHandoff(props: Props) {
  const [reviewing, setReviewing] = useState(false);
  const hold = handoffHold(props.session, props.draft);
  return <div className="hqd-share">
    <span>{hold ?? 'Private until you choose what to copy.'}</span>
    <Button size="sm" variant="secondary" aria-disabled={!!hold} onClick={() => { if (!hold) setReviewing(true); }}>
      Review handoff
    </Button>
    {reviewing && <Review {...props} close={() => setReviewing(false)} />}
  </div>;
}

const targetName = (target: JonesReviewTarget) =>
  `${target.kind === 'dispatcher' ? 'Dispatcher · ' : ''}${target.projectLabel} / ${target.title}`;

const unavailable: Record<JonesReviewTargets['dispatcherStatus'], string> = {
  unbound: 'No Dispatcher is set up here.', needs_reset: 'Dispatcher needs attention in Jones Code.',
  unavailable: 'Couldn’t verify Dispatcher.', 'not-requested': '', ready: '', routing: '',
};

function Review({ host, session, draft, close }: Props & { close: () => void }) {
  const [targets, setTargets] = useState<JonesReviewTargets | null>(null);
  const [target, select] = useState<JonesReviewTarget | null>(null);
  const [browsing, setBrowsing] = useState(false);
  const [projects, setProjects] = useState<readonly JonesSelection[]>([]);
  const [project, setProject] = useState('');
  const [threads, setThreads] = useState<readonly JonesSelection[]>([]);
  const [thread, setThread] = useState('');
  const [external, setExternal] = useState(false);
  const [destructive, setDestructive] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [attempt, setAttempt] = useState(0);
  const [acting, setActing] = useState(false);
  const [result, setResult] = useState<HandoffResult | null>(null);
  const inFlight = useRef(false);
  const mounted = useRef(false);
  const generation = useRef(0);
  const { port } = host;
  const flags = { external, destructive };
  const hold = handoffHold(session, draft);
  const frozen = frozenCopy(session, draft);
  const choices = targets ? [...(targets.dispatcher ? [targets.dispatcher] : []), ...targets.threads] : [];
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
        select(response.value.dispatcher);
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
        if (!response.ok || response.value.threads.length !== 1 || response.value.environmentLabel !== targets?.environmentLabel) throw Error();
        select(response.value.threads[0]!);
      } else {
        const response = mode === 'projects' ? await port.call('jonesCode.projects', {})
          : await port.call('jonesCode.listThreads', { token });
        if (!active()) return;
        if (!response.ok) throw Error();
        (mode === 'projects' ? setProjects : setThreads)(response.value);
        if (!response.value.length) setError(mode === 'projects' ? 'No available projects in this connection.' : 'No eligible active threads returned.');
      }
    } catch {
      if (active()) setError('Couldn’t verify that selection. Refresh and choose again.');
    } finally { if (active()) setLoading(false); }
  };

  const submit = async () => {
    if (loading || locked || inFlight.current || hold || (browsing && !target) || (external && target?.kind === 'thread')) return;
    inFlight.current = true;
    setActing(true);
    const operation = generation.current;
    const current = () => mounted.current && operation === generation.current;
    const outcome = await prepareHandoff({ ...host, session, draft, flags, target, current });
    if (!current()) return;
    if (outcome.status === 'changed') select(null);
    setResult(outcome);
    setActing(false);
  };
  const destinationNeeded = (browsing && !target) || (external && target?.kind === 'thread');
  const label = target ? 'Copy and open thread' : 'Copy text only';
  return <Portal><Dialog open title="Review handoff" className="hqd-handoff" onClose={() => { if (!inFlight.current || result) close(); }}
    actions={<>
      <Button variant="ghost" disabled={acting} onClick={close}>{result ? 'Done' : 'Cancel'}</Button>
      {!result && <Button variant="primary" disabled={loading || acting || !!hold || destinationNeeded} onClick={() => void submit()}>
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
            {choices.map((item) => <option key={item.token} value={item.token} disabled={external && item.kind === 'thread'}>{targetName(item)}</option>)}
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
          {project && <Select label="Coding thread" value={thread} placeholder="Choose a thread"
            onChange={(e) => void browse('resolve', e.currentTarget.value)}>
            {threads.map((item) => <option key={item.token} value={item.token}>{item.label}</option>)}
          </Select>}
          <div><Button variant="ghost" size="sm" onClick={() => { setBrowsing(false); select(null); setError(''); }}>Back to destinations</Button>
            <Button variant="ghost" size="sm" onClick={() => void browse('projects')}>Browse projects</Button></div>
        </>}
        {target && <div className="hqd-handoff-target">
          <strong>{targetName(target)}</strong>
          <span>{target.kind === 'dispatcher' ? 'Suggested by the active connection. Review its proposed route before forwarding.' : 'Existing thread in the active connection.'}</span>
          <code>{target.link}</code>
        </div>}
        {targets && !targets.dispatcher && !browsing && <span>{unavailable[targets.dispatcherStatus]}</span>}
        {!!targets?.unavailableCount && <span>{targets.unavailableCount} saved destinations couldn’t be verified.</span>}
        <label className="hqd-review-check"><input type="checkbox" checked={external} onChange={(e) => {
          setExternal(e.target.checked);
          if (e.target.checked) { setBrowsing(false); select(targets?.dispatcher ?? null); }
        }} />Includes someone else’s feedback</label>
        <label className="hqd-review-check"><input type="checkbox" checked={destructive}
          onChange={(e) => setDestructive(e.target.checked)} />Could remove data or access</label>
      </fieldset>
      {loading && <span role="status">Checking Jones Code…</span>}
      {!!error && <span role="status">{error}</span>}
      <label className="hqd-handoff-message">Text to copy<textarea readOnly value={message} rows={9} /></label>
      {result ? <InlineNotice tone={result.status === 'requested' || result.status === 'copied' ? 'info' : 'warning'}
        title={result.message} /> : <p>{!frozen && 'Freezing saves this version of the request in HQ. '}
        {target ? 'Only the thread address opens. Paste and send in Jones Code.' : 'Only the text above goes to the clipboard.'}</p>}
    </div>
  </Dialog></Portal>;
}
