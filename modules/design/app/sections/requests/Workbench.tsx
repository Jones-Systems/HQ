import { Button, InlineNotice, Presence, Skeleton, StatusChip, Tabs, useToast } from '@hq/ui';
import { useContext, useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type ComponentType, type ReactNode } from 'react';
import type { CompareSlotProps, DecisionPacket, NavigationPort } from '../../../requests/src/contract.ts';
import type { RequestSession } from '../../../requests/src/session.ts';
import { ValidationError } from '../../../requests/src/validate.ts';
import { RequestList } from '../../../requests/ui/RequestList.tsx';
import { useLoadable, useSessionStates } from '../../../requests/ui/hooks.ts';
import { requestAge, requestTitle } from '../../../requests/ui/model.ts';
import { versionLabel, type SourceVersionChoice } from '../../../requests/ui/SourceVersionPicker.tsx';
import { SIMULATION_LABEL } from '../runs/pipeline.ts';
import { ReviewPlanContext } from '../../compose/review-plan.ts';
import { resolvePacket, type RequestTarget } from '../../compose/request-navigation.ts';
import { protectRequestDraft } from './draft-lifecycle.ts';
import { NewRequest } from './NewRequest.tsx';
import { ReturnedTab } from './ReturnedTab.tsx';
import './request-page.css';

/** What the workbench needs from its host. Every method is local reading or an explicit create; none sends. */
export interface WorkbenchPorts {
  readonly sessionOnly?: boolean;
  readonly projectId?: string;
  /** Opens every request of the active project. */
  loadRequests(): Promise<readonly RequestSession[]>;
  /** The project's saved versions, read fresh. */
  loadVersions(): Promise<readonly SourceVersionChoice[]>;
  /** Writes a new private draft from one saved version. */
  createRequest(versionId: string): Promise<RequestSession>;
  readIncoming?(): string | null;
  acknowledgeIncoming?(requestId: string, available: boolean): void;
  readSelected(): string | null;
  writeSelected(requestId: string): void;
  openProjects(): void;
  openRequests(session?: RequestSession, packet?: DecisionPacket): void;
  openRuns(session?: RequestSession, packet?: DecisionPacket): void;
}

/** What the selected request's body gets from the workbench. */
export interface RequestContext {
  readonly focusTitle: boolean;
  readonly sourceLabel: (versionId: string) => string | null;
  readonly openReturned: () => void;
  readonly packet: DecisionPacket | null;
  readonly navigation: NavigationPort;
  readonly openRequests: (packet?: DecisionPacket) => void;
}

export interface RequestsWorkbenchProps {
  readonly mode: 'requests' | 'runs';
  readonly contentRevision?: number;
  readonly target?: RequestTarget | null;
  readonly ports: WorkbenchPorts;
  readonly compareSlot: ComponentType<CompareSlotProps>;
  readonly children: (session: RequestSession, context: RequestContext) => ReactNode;
}

type TabId = 'requests' | 'returned';
const NO_SESSIONS: readonly RequestSession[] = [];

/**
 * The Requests and Runs page: the project's requests as a list with status chips, the selected request beside it,
 * and, in Requests, a Returned tab for work that came back across all of them.
 */
export function RequestsWorkbench({ mode, ports, compareSlot, children, target = null, contentRevision = 0 }: RequestsWorkbenchProps) {
  const toast = useToast();
  const panelId = useId();
  const requests = useLoadable(ports.loadRequests, 'requests');
  const versions = useLoadable(ports.loadVersions, `versions:${contentRevision}`);
  const [created, setCreated] = useState<readonly RequestSession[]>([]);
  const review = useContext(ReviewPlanContext);
  const [fromWork] = useState(() => {
    const link = review?.incoming;
    return mode === 'requests' && !ports.sessionOnly && link?.domain === 'design' && link.kind === 'request'
      ? link : null;
  });
  const [incoming] = useState(() => fromWork?.entityId ?? ports.readIncoming?.() ?? null);
  const [arrival, setArrival] = useState(() => incoming ? null : target);
  const arrived = useRef<'missing' | 'selected' | null>(null);
  const detailRef = useRef<HTMLDivElement>(null);
  const [chosenId, setChosenId] = useState<string | null>(() => incoming ?? arrival?.requestId ?? ports.readSelected());
  const [tab, setTab] = useState<TabId>('requests');
  const [creating, setCreating] = useState<boolean | null>(null);
  const [createBusy, setCreateBusy] = useState(false);
  const [highlightId, setHighlightId] = useState<string | null>(null);
  const [focusTitleId, setFocusTitleId] = useState<string | null>(null);
  const [returnedFor, setReturnedFor] = useState<string | null>(null);

  const loaded = requests.state.status === 'ready' ? requests.state.value : null;
  const all = useMemo(() => {
    if (loaded === null) return null;
    const ids = new Set(created.map((session) => session.state.requestId as string));
    const rest = loaded.filter((session) => !ids.has(session.state.requestId as string))
      .sort((a, b) => requestAge(b.state) - requestAge(a.state));
    return [...created, ...rest];
  }, [loaded, created]);
  const states = useSessionStates(all ?? NO_SESSIONS);
  const visible = all === null ? null : mode === 'runs' ? all.filter((_, index) => (states[index]?.packets.length ?? 0) > 0) : all;
  const awaitingReview = incoming && chosenId === incoming;
  const wrongProject = (awaitingReview && fromWork && (fromWork.projectId !== review?.projectId
    || (ports.projectId !== undefined && fromWork.projectId !== ports.projectId)))
    || (arrival && arrival.projectId !== ports.projectId);
  const exact = wrongProject ? undefined : visible?.find(session => session.state.requestId === chosenId);
  const packet = exact && arrival?.packet ? resolvePacket(exact.state, arrival.packet) : null;
  const selected = arrival?.packet && !packet ? null : exact ?? (awaitingReview || arrival ? null : visible?.[0] ?? null);
  const needsReview = mode === 'requests' && visible?.find(session => session !== selected
    && (session.state.save === 'error' || (session.state.save !== 'saved' && session.state.unknown)));
  useLayoutEffect(() => {
    if (mode !== 'requests' || tab !== 'requests' || !selected || ports.sessionOnly) return;
    return protectRequestDraft(selected, toast, window);
  }, [mode, tab, selected, toast, ports.sessionOnly]);
  // A toast action can outlive its row, even if the same request is selected again later.
  const visit = useMemo(() => ({ selected, tab }), [selected, tab]);
  const active = useRef<typeof visit | null>(null);
  useLayoutEffect(() => {
    active.current = visit;
    return () => { active.current = null; };
  }, [visit]);
  useLayoutEffect(() => {
    if (arrival && !arrival.packet && selected) detailRef.current?.focus();
  }, [arrival, selected]);
  useEffect(() => {
    if (!incoming || !visible || chosenId !== incoming) return;
    if (!fromWork) ports.acknowledgeIncoming?.(incoming, Boolean(exact));
    else if (!arrived.current || (arrived.current === 'missing' && exact)) {
      if (!arrived.current) review?.acknowledge?.(fromWork);
      arrived.current = exact ? 'selected' : 'missing';
      detailRef.current?.focus();
      if (exact) ports.writeSelected(incoming);
    }
  }, [fromWork, review, incoming, visible, chosenId, ports, exact]);
  const returnedCount = states.reduce((total, state) => total + state.candidates.length, 0);

  const labels = useMemo(() => {
    const map = new Map<string, string>();
    if (versions.state.status === 'ready') for (const version of versions.state.value) {
      map.set(version.id, `${version.viewTitle} · ${versionLabel(version)}`);
    }
    return map;
  }, [versions.state]);

  const choose = (session: RequestSession) => {
    const id = session.state.requestId as string;
    setArrival(null);
    setChosenId(id);
    setFocusTitleId(null);
    ports.writeSelected(id);
  };
  const open = creating ?? (visible !== null && visible.length === 0 && mode === 'requests');
  const toggleCreate = () => {
    if (!open) versions.reload();
    setCreating(!open);
  };

  const create = async (versionId: string) => {
    if (createBusy) return;
    setCreateBusy(true);
    try {
      const session = await ports.createRequest(versionId);
      if (!active.current) return;
      const id = session.state.requestId as string;
      setCreated((previous) => [session, ...previous]);
      if (active.current !== visit) return;
      setArrival(null);
      setChosenId(id); setHighlightId(id); setFocusTitleId(id);
      setTab('requests'); setCreating(false);
      ports.writeSelected(id);
      toast.success('Request created', { description: `“${requestTitle(session.state)}” is a private draft on this device. Nothing was sent.` });
    } catch (error) {
      if (error instanceof ValidationError) {
        toast.error("Couldn't create the request", { description: `${error.message} Nothing was created, and your chosen version is still selected.` });
      } else {
        toast.unknown('Request creation result unknown', {
          description: 'Request creation failed or its outcome is unknown. Reopen to reconcile before trying again. Your chosen version is still selected.',
          action: { label: 'Check', onAction: requests.reload },
        });
      }
    } finally {
      setCreateBusy(false);
    }
  };

  const sourceLabel = (versionId: string) => labels.get(versionId) ?? null;
  const context = (session: RequestSession): RequestContext => {
    const { requestId } = session.state;
    return {
      focusTitle: focusTitleId === requestId,
      sourceLabel,
      openReturned: () => { setReturnedFor(requestId); setTab('returned'); },
      packet: packet ?? null,
      navigation: { navigate(intent) {
        if (mode !== 'requests' || tab !== 'requests' || active.current !== visit || intent.requestId !== requestId) return;
        if (intent.type === 'open-runs') ports.openRuns(session);
        if (intent.type === 'open-packet') {
          const frozen = session.state.packets.find(item => item.packetId === intent.packetId);
          if (frozen) ports.openRuns(session, frozen);
        }
      } },
      openRequests: (opened) => {
        if (mode === 'runs' && active.current === visit) ports.openRequests(session, opened);
      },
    };
  };

  const rail = <section className="hqd-request-rail" aria-labelledby={`${panelId}-rail`}>
    <div className="hqd-rail-head">
      <h2 id={`${panelId}-rail`}>{mode === 'runs' ? 'Frozen requests in this project' : 'Requests in this project'}</h2>
      {mode === 'requests' && <Button variant="primary" size="sm" aria-expanded={open} aria-controls={`${panelId}-new`} onClick={toggleCreate}>New request</Button>}
    </div>
    {mode === 'requests' && <Presence show={open} motion="collapse" id={`${panelId}-new`}>
      <NewRequest versions={versions.state} onRetryVersions={versions.reload} onCreate={(id) => { void create(id); }}
        onCancel={() => setCreating(false)} onOpenProjects={ports.openProjects} busy={createBusy} />
    </Presence>}
    {requests.state.status === 'loading' && <div aria-busy="true" className="hqd-rail-loading">
      <span role="status" className="hq-sr-only">Loading requests…</span>
      <Skeleton shape="block" height="52px" /><Skeleton shape="block" height="52px" />
    </div>}
    {requests.state.status === 'error' && <InlineNotice tone="danger" title="Requests unavailable"
      actions={[{ label: 'Try again', onAction: requests.reload }]}>Stored data was not replaced.</InlineNotice>}
    {needsReview && <InlineNotice tone="warning" title="Another request has unsaved edits"
      actions={[{ label: 'Review edits', onAction: () => choose(needsReview) }]}>
      Check the draft before closing HQ.
    </InlineNotice>}
    {visible !== null && visible.length > 0 && <RequestList sessions={visible} selectedId={selected?.state.requestId ?? null} onSelect={choose}
      sourceLabel={mode === 'requests' ? sourceLabel : undefined}
      label={mode === 'runs' ? 'Frozen requests' : 'Requests'} highlightId={highlightId} />}
    {visible !== null && visible.length === 0 && <p className="hqd-rail-empty">{mode === 'runs'
      ? 'No request has been frozen in this project.' : 'No requests in this project yet.'}</p>}
  </section>;

  const detail = <div className="hqd-request-detail" ref={detailRef} tabIndex={fromWork || arrival ? -1 : undefined}>
    {selected
      ? <div key={selected.state.requestId as string} className="hq-enter-fade">
        <ReviewPlanContext.Provider value={ports.sessionOnly ? null : review}>{children(selected, context(selected))}</ReviewPlanContext.Provider>
      </div>
      : visible === null
        ? <div aria-busy="true"><Skeleton shape="block" height="160px" /></div>
        : arrival ? <InlineNotice tone="warning" title={arrival.packet ? 'This frozen packet is unavailable' : 'This request is unavailable'}
          actions={[{ label: 'Try again', onAction: requests.reload }]}>Check the project or select another request.</InlineNotice>
        : awaitingReview ? <InlineNotice tone="warning" title="This draft isn’t available in this project"
          actions={[{ label: 'Try again', onAction: requests.reload }]}>Check the project or select another request.</InlineNotice>
        : mode === 'runs'
          ? <div className="hqd-empty-state">
            <h2>No frozen requests yet</h2>
            <p>Freeze a request in Requests to review its packet here. Opening a packet sends nothing.</p>
            <Button variant="primary" onClick={() => ports.openRequests()}>Open Requests</Button>
            <p className="hqd-safety-note">Navigation sends nothing.</p>
          </div>
          : <div className="hqd-empty-state">
            <h2>No requests yet</h2>
            <p>Start with a saved version of this project. {ports.sessionOnly ? 'Sample drafts last for this session.' : 'Creating a request saves a private draft on this device.'}</p>
            <Button variant="primary" onClick={() => { if (!open) toggleCreate(); }}>New request</Button>
            <p className="hqd-safety-note">Navigation sends nothing.</p>
          </div>}
  </div>;

  return <div className="hqd-request-page" data-mode={mode}>
    {mode === 'runs' ? <header className="hqd-page-heading">
      <div><h1>Runs</h1><p>Review frozen requests and their returned work.</p></div>
      <StatusChip tone="neutral" label={ports.sessionOnly ? 'Session only' : 'On this device'} />
    </header> : <>
      <h1 className="hq-sr-only">Requests</h1>
      {ports.sessionOnly && <StatusChip tone="neutral" label="Session only" />}
    </>}
    {mode === 'requests'
      ? <Tabs label="Requests and returned work" selectedId={tab} className="hqd-request-tabs"
        onSelectedChange={(id) => { setTab(id as TabId); if (id !== 'returned') setReturnedFor(null); }}
        tabs={[
          { id: 'requests', label: 'Requests', panel: <div className="hqd-request-layout">{rail}{detail}</div> },
          { id: 'returned', label: `Returned (${returnedCount})`, panel: tab === 'returned' && all !== null
            ? <ReturnedTab sessions={all} compareSlot={compareSlot} simulationLabel={SIMULATION_LABEL} preferRequestId={returnedFor}
              onOpenDraft={(session) => { choose(session); setReturnedFor(null); setTab('requests'); }}
              onOpenRuns={() => ports.openRuns(selected?.state.packets.length ? selected : undefined)}
              onBack={() => { setReturnedFor(null); setTab('requests'); }} />
            : null },
        ]} />
      : <div className="hqd-request-layout">{rail}{detail}</div>}
  </div>;
}
