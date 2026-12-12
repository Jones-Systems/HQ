import { useEffect, useMemo, useState } from 'react';
import { Skeleton } from '@hq/ui';
import type { DataSource } from '../services/data-source-status';
import {
  HIDE_WELCOME_EVENT, ONBOARDING_CHANGED_EVENT, SHOW_WELCOME_EVENT, checklistProgress, evaluateChecklist, platformShortcut, readOnboarding, summarizeSources,
} from '../onboarding';
import type { StoragePort } from '../state';
import { useDataSources } from './DataSources';
import { useSourceCheck } from './use-source-check';
import { useSettingsActions } from './actions';
import type { ProjectStatus } from './project-status';
import type { SettingsCategory } from './categories';
import { ActionButton, ChipBadge, FailureNotice, Panel, RotateLabel, Row, SettingsHeading, focusSettingsRow, type IconName } from './parts';
import { chipFor, detailFor, jonesSummary, projectsSummary, serviceDetail, type Chip } from './status';


const NEEDS_ATTENTION = new Set<Chip['tone']>(['danger', 'warning', 'unavailable']);

interface Summary { key: string; icon: IconName; name: string; chip?: Chip; detail?: string; loading?: boolean; category: SettingsCategory; row?: DataSource; anchor?: string }

/**
 * The Getting started tray's state, in Settings: how many steps are done, or that it is hidden, with Show or Hide. It owns no
 * state: it reads what the tray stored (`hq.onboarding.v1`) and asks the tray, by event, to show or hide, so the two never differ.
 */
export function GettingStartedRow({ storage }: { storage: StoragePort }) {
  const { statuses } = useDataSources();
  const [stored, setStored] = useState(() => readOnboarding(storage));
  useEffect(() => {
    const sync = () => setStored(readOnboarding(storage));
    window.addEventListener(ONBOARDING_CHANGED_EVENT, sync);
    return () => window.removeEventListener(ONBOARDING_CHANGED_EVENT, sync);
  }, [storage]);
  const progress = useMemo(() => checklistProgress(evaluateChecklist(stored, summarizeSources(statuses), platformShortcut(typeof navigator === 'undefined' ? '' : navigator.platform))), [stored, statuses]);
  const hidden = stored.state === 'hidden';
  return <Row icon="overview" title="Getting started" statusInline
    description={hidden ? 'Hidden. Show it to see the steps again; it docks below the page you are on.'
      : progress.complete ? 'All steps done.' : `${progress.done} of ${progress.total} steps done. The tray docks below the page you are on.`}
    status={<ChipBadge chip={hidden ? { tone: 'neutral', label: 'Hidden' } : progress.complete ? { tone: 'success', label: 'Done' } : { tone: 'info', label: `${progress.done} of ${progress.total}` }} />}
    control={<ActionButton size="sm" onClick={() => window.dispatchEvent(new Event(hidden ? SHOW_WELCOME_EVENT : HIDE_WELCOME_EVENT))}>{hidden ? 'Show' : 'Hide'}</ActionButton>} />;
}

/** One status row per data source, with the control that fixes it one click away. */
export function Overview({ headingId, project, onManage, storage }: { headingId: string; project: ProjectStatus; onManage: (category: SettingsCategory, row?: DataSource) => void; storage?: StoragePort }) {
  const { statuses, busy: checkingAny } = useDataSources();
  const runCheck = useSourceCheck();
  const actions = useSettingsActions();
  const recheck = () => actions.run({
    id: 'recheck-all', row: 'overview', lost: "Couldn't recheck every source", check: () => { void recheck(); },
    work: async () => {
      const results = [];
      for (const source of ['social', 'work', 'wiki'] as const) {
        const result = await runCheck(source);
        if (!result) return { ok: false, title: 'Source check interrupted', detail: 'Recheck to get the latest status.' };
        results.push(chipFor(result));
      }
      const { sources, jones } = await project.refresh();
      if ((sources !== null && !sources?.ok) || (jones !== null && !jones?.ok)) {
        return { ok: false, title: "Couldn't read every source", detail: 'Check the project and Jones rows for details.' };
      }
      if (sources?.ok) results.push(projectsSummary(sources.value).chip);
      if (jones?.ok) results.push(jonesSummary(jones.value).chip);
      const attention = results.filter(chip => NEEDS_ATTENTION.has(chip.tone)).length;
      return { ok: true, toast: { title: 'Rechecked all data sources', ...(attention ? { description: `${attention} of ${results.length} need attention.` } : {}) } };
    },
  });
  const projects = projectsSummary(project.sources, project.catalog.state === 'failed');
  const jones = jonesSummary(project.jones, project.connection.state === 'failed');
  const manage = (row: Summary) => {
    onManage(row.category, row.row);
    const anchor = row.anchor;
    if (anchor) queueMicrotask(() => focusSettingsRow(anchor));
  };
  const rows: readonly Summary[] = [
    { key: 'social', icon: 'social', name: 'Social', chip: chipFor(statuses.social), detail: serviceDetail('social', statuses.social), category: 'services', row: 'social' },
    { key: 'work', icon: 'work', name: 'Work', chip: chipFor(statuses.work), detail: serviceDetail('work', statuses.work), category: 'services', row: 'work' },
    { key: 'wiki', icon: 'wiki', name: 'Local Wiki', chip: chipFor(statuses.wiki), detail: detailFor('wiki', statuses.wiki), category: 'wiki', row: 'wiki' },
    { key: 'projects', icon: 'projects', name: 'Project sources', ...projects, loading: project.catalog.state === 'loading', category: 'projects', anchor: 'settings-anchor-projects-folder' },
    { key: 'jones', icon: 'jones', name: 'Jones requests', ...jones, loading: project.connection.state === 'loading', category: 'projects', anchor: 'settings-anchor-jones' },
  ];
  const working = actions.pendingId === 'recheck-all';
  return <>
    <SettingsHeading id={headingId} title="Overview" actions={
      <ActionButton size="sm" working={working} reason={actions.blocked('recheck-all') ?? (checkingAny && !working ? 'Another check is running.' : null)} onClick={() => void recheck()}>
        <RotateLabel busy={working} label="Recheck all" busyLabel="Rechecking" />
      </ActionButton>
    }>Manage saved connections and check which sources are available.</SettingsHeading>
    <FailureNotice failure={actions.failures.overview} onDismiss={() => actions.dismiss('overview')} />
    <Panel role="group" aria-label="Data source status" busy={project.loading}>
      {rows.map(row => <Row key={row.key} icon={row.icon} title={row.name} statusInline
        status={row.loading ? <Skeleton width="72px" /> : row.chip && <ChipBadge chip={row.chip} />}
        description={row.loading ? <Skeleton width="55%" /> : row.detail}
        control={<ActionButton size="sm" aria-label={`Manage ${row.name}`} onClick={() => manage(row)}>Manage</ActionButton>} />)}
    </Panel>
    {storage && <>
      <h3 className="settings-subheading">App</h3>
      <Panel role="group" aria-label="App"><GettingStartedRow storage={storage} /></Panel>
    </>}
  </>;
}
