import { useEffect } from 'react';
import { StateView, StatusChip, type ReferencePort } from '@hq/ui';
import { useSocialSession, portErrorNotice, workspaceSnapshot, type SocialWorkspacePort } from '../core';
import { useSocialFrame } from '../ui';
import { Calendar, type CalendarProps } from './Calendar';
import { Library } from './Library';
import { localToday, parseContentDestination, type WeekStart } from './model';
import './content.css';

export interface SocialContentProps {
  readonly references?: ReferencePort;
  readonly port: SocialWorkspacePort;
  /** The HQ project ID; session state is kept per project and survives remounts. */
  readonly projectId: string;
  /** `library[/<draftId>|/new]` or `calendar[/<YYYY-MM>]`. Anything else shows the library. */
  readonly destination: string;
  readonly navigate: (destination: string) => void;
  readonly now?: () => Date;
  /** First day of the calendar week; the shell can pass Work's Planner `week_start` so both calendars agree. Defaults to Sunday. */
  readonly weekStart?: WeekStart;
  readonly calendarTools?: CalendarProps['tools'];
}

const CLOCK_FMT = new Intl.DateTimeFormat([], { dateStyle: 'medium', timeStyle: 'short' });

function clock(iso: string): string {
  const time = new Date(iso);
  return Number.isNaN(time.getTime()) ? iso : CLOCK_FMT.format(time);
}

/**
 * Social content pages: the library with its draft editor, and the editorial calendar.
 * Only content-class calls are made; nothing here can start a run.
 */
export function SocialContent({ port, projectId, destination, navigate, references, now = () => new Date(), weekStart, calendarTools }: SocialContentProps) {
  const { state, session } = useSocialSession(projectId);
  const framed = useSocialFrame() !== null;
  const location = parseContentDestination(destination) ?? { page: 'library' as const };
  const load = state.workspace;
  const snapshot = workspaceSnapshot(load);

  // Load once per session; a remount reuses the session's snapshot instead of reloading.
  useEffect(() => {
    if (session.getState().workspace.status === 'idle') void session.load(port);
  }, [session, port]);

  if (!snapshot) {
    if (load.status === 'error') {
      const offline = load.error.kind === 'unavailable';
      const notice = portErrorNotice(load.error, 'load');
      return (
        <StateView
          state={offline ? 'unavailable' : 'error'}
          title={notice.title}
          description={notice.message}
          action={{ label: 'Try again', onAction: () => void session.load(port) }}
        />
      );
    }
    return <StateView state="loading" title="Loading the Social workspace…" />;
  }

  const stale = load.status === 'error';
  const paused = stale && load.error.kind === 'unavailable' ? 'The Social service is unreachable. Saving is paused; your text is kept.' : undefined;
  const brand = typeof state.view.calendarBrand === 'string' ? state.view.calendarBrand : 'all';

  return (
    <div className="soc-content">
      {/* Inside the Social domain the page header's sync pill shows freshness; mounted on its own, this line does. */}
      {!framed && <div className="soc-freshness" role="status">
        {load.status === 'loading' && <StatusChip tone="info" label="Refreshing" />}
        {stale
          ? <StatusChip tone={load.error.kind === 'unavailable' ? 'unavailable' : 'warning'} label={load.error.kind === 'unavailable' ? 'Offline' : 'Stale'} detail={`showing data last synced ${clock(snapshot.observedAt)}`} />
          : <span className="hq-meta">Last synced {clock(snapshot.observedAt)}</span>}
        {stale && <button type="button" className="hq-save-action" onClick={() => void session.load(port)}>Check again</button>}
      </div>}
      {location.page === 'calendar' ? (
        <Calendar
          session={session} port={port} snapshot={snapshot} month={location.month ?? localToday(now()).slice(0, 7)}
          tools={calendarTools} brand={calendarTools?.brand ?? brand} onBrandChange={(value) => session.setView('calendarBrand', value)}
          navigate={navigate} paused={paused} now={now}
          {...(weekStart ? { weekStart } : {})}
        />
      ) : (
        <Library projectId={projectId} references={references} session={session} state={state} port={port} snapshot={snapshot} draftId={location.draftId} navigate={navigate} paused={paused} />
      )}
    </div>
  );
}
