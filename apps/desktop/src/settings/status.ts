import type { StatusTone } from '@hq/ui';
import type { WikiAdminNamespace, WikiSourceState } from '@hq/contracts/wiki-admin';
import type { SourceStatus as CatalogSourceStatus } from '@hq/contracts/catalog';
import type { JonesStatus } from '@hq/contracts/jones-code';
import { LEVEL_TONE, type DataSource, type SourceStatus } from '../services/data-source-status';
import { LAST_REACHABLE, type SourceWording } from '../services/observed-status';

type SettingsStatus = SourceStatus & Partial<Pick<SourceWording, 'label' | 'detail' | 'indicator' | 'level'>>;

/** Plain words for a status: a shape comes from the tone, the word is always shown, raw enums never are. */
export interface Chip { readonly tone: StatusTone; readonly label: string; readonly detail?: string; readonly busy?: boolean }

export const WIKI_NAMES: Readonly<Record<WikiAdminNamespace, string>> = { bl: 'BusinessLessons', appdev: 'App Development' };
export const WIKI_NAMESPACES = ['bl', 'appdev'] as const satisfies readonly WikiAdminNamespace[];

/** Maps the observed status text the shell store reports to a chip. Unknown text falls back to its own words. */
export function chipFor(status: SettingsStatus): Chip {
  const chip = chipWords(status);
  // A described source wears the one shape its level has everywhere else (chip, popover, status line, rail pip).
  return status.level ? { ...chip, tone: LEVEL_TONE[status.level] } : chip;
}
function chipWords(status: SettingsStatus): Chip {
  if (status.label === 'Reachable' || status.label === 'Unreachable' || status.label === LAST_REACHABLE || status.label === 'Refused' || status.label === 'Planner error' || status.label === 'Not a compatible Planner') {
    return { tone: status.indicator ?? (status.label === 'Reachable' ? 'success' : status.label === LAST_REACHABLE ? 'unknown' : 'danger'), label: status.label, ...(status.detail ? { detail: status.detail } : {}) };
  }
  switch (status.text) {
    case 'Checking…': return { tone: 'neutral', label: 'Checking…', busy: true };
    case 'Unavailable · no service bridge': return { tone: 'unavailable', label: 'Check unavailable' };
    case 'Unavailable': case 'Index unavailable': return { tone: 'unavailable', label: 'Unavailable' };
    case 'Address rejected': return { tone: 'danger', label: 'Address rejected' };
    case 'Sample data · not set up': return { tone: 'neutral', label: 'Sample data', detail: 'not set up' };
    case 'Set up · not checked': return { tone: 'unknown', label: 'Set up · not checked' };
    case 'Reachable': return { tone: 'success', label: 'Reachable' };
    case 'Unreachable': return { tone: 'danger', label: 'Unreachable' };
    case 'Index not checked': return { tone: 'unknown', label: 'Not checked' };
    case 'Not set up': return { tone: 'neutral', label: 'Not set up' };
    case 'Index ready': return { tone: 'success', label: 'Ready' };
    case 'Indexing': return { tone: 'neutral', label: 'Indexing', busy: true };
    case 'Index stale': return { tone: 'warning', label: 'Stale' };
    default: return { tone: status.tone === 'good' ? 'success' : status.tone === 'bad' ? 'warning' : 'neutral', label: status.text };
  }
}

export const SERVICE_BLURB: Record<'social' | 'work', string> = {
  social: 'Content, drafts and calendar planning through the Social service.',
  work: 'Tasks and schedules from Planner.',
};

export function serviceDetail(source: 'social' | 'work', status: SourceWording): string {
  switch (status.level) {
    case 'ready': return SERVICE_BLURB[source];
    case 'limited': return 'Planner answered with limited features. Check its version.';
    case 'failed': return 'Check the Planner service and the saved address.';
    case 'unreachable': return status.label === 'Address rejected' ? detailFor(source, status) : 'Check the service or change the saved address.';
    case 'unavailable': return status.text === 'Unavailable · no service bridge' ? 'An address is saved. Open the desktop app to check it.' : detailFor(source, status);
    case 'sample': return `Add a ${source === 'work' ? 'Planner' : 'Social'} address to replace sample data.`;
    default: return detailFor(source, status);
  }
}

/** One line for the Overview row: what the status means for this source and what to do about it. */
export function detailFor(source: DataSource, status: SettingsStatus): string {
  if (status.label === LAST_REACHABLE) return 'Check again to confirm the saved address still works.';
  if (status.label === 'Reachable' || status.label === 'Unreachable') return status.text;
  switch (status.text) {
    case 'Checking…': return 'Checking now.';
    case 'Sample data · not set up': return `Showing sample data kept in this window. Add an address to use the ${source === 'social' ? 'Social' : 'Work'} service.`;
    case 'Set up · not checked': return 'An address is saved. Check the connection to confirm it answers.';
    case 'Reachable': return 'The service answered the last check.';
    case 'Unreachable': return 'The saved address did not answer. It was kept.';
    case 'Address rejected': return 'The address was not allowed. Save an allowed one to connect.';
    case 'Unavailable': return source === 'wiki' ? 'Native Wiki management could not be read.' : 'Service settings could not be read in this window.';
    case 'Index not checked': return 'Recheck to read the state of each repository.';
    case 'Not set up': return 'Import a source profile to search a local repository.';
    case 'Index ready': return 'Search and reading use your local repositories.';
    case 'Indexing': return 'Building the local search index.';
    case 'Index stale': return 'An index is out of date. Reindex it from Local Wiki.';
    case 'Index unavailable': return 'Check the repository and index in Local Wiki.';
    default: return status.text;
  }
}

const SOURCE_KIND: Record<CatalogSourceStatus['kind'], string> = { local: 'local folder', gallery: 'gallery', jones: 'Jones' };
/** Ready, stale, partial, unavailable or not set up for one project source, in words. */
export function projectSourceChip(state: CatalogSourceStatus['state']): Chip {
  switch (state) {
    case 'ready': return { tone: 'success', label: 'Ready' };
    case 'partial': return { tone: 'warning', label: 'Partly read' };
    case 'stale': return { tone: 'warning', label: 'Stale' };
    case 'unavailable': return { tone: 'unavailable', label: 'Unavailable' };
    case 'not-configured': return { tone: 'warning', label: 'Needs refresh' };
  }
}
export const projectSourceKind = (kind: CatalogSourceStatus['kind']) => SOURCE_KIND[kind];

export function projectSourceDetail(source: CatalogSourceStatus): string {
  const last = source.lastSuccessAt && new Date(source.lastSuccessAt);
  const gallery = source.kind === 'gallery';
  const published = !gallery ? '' : source.publishedAt ? ` Published ${new Date(source.publishedAt).toLocaleString()}.` : ' Publish date unknown.';
  const when = last && Number.isFinite(last.getTime()) ? `${published} Last ${gallery ? 'checked' : 'read'} ${last.toLocaleString()}.` : '';
  switch (source.state) {
    case 'ready': return `Catalog available in Design → Projects.${when}`;
    case 'partial': return `Only part of the catalog loaded. Refresh to check again.${when}`;
    case 'stale': return `Refresh failed. Showing the previous catalog.${when}`;
    case 'not-configured': return 'Source saved. Refresh to read the catalog.';
    case 'unavailable': return source.kind === 'local' ? 'Check folder access or choose the folder again.'
      : source.kind === 'jones' ? 'Check the saved Jones connection, then refresh.'
      : 'Check that the gallery publishes a catalog at this address, then refresh.';
  }
}

/** Overview chip and line for the enrolled project sources, computed from the catalog status alone. */
export function projectsSummary(rows: readonly CatalogSourceStatus[] | undefined, failed = false): { chip: Chip; detail: string } {
  if (failed) return { chip: { tone: 'unavailable', label: 'Status unavailable' }, detail: 'Recheck to read your saved project sources.' };
  if (!rows) return { chip: { tone: 'unavailable', label: 'Unavailable' }, detail: 'Native source enrollment is not available in this window.' };
  if (rows.length === 0) return { chip: { tone: 'neutral', label: 'No sources' }, detail: 'Saved designs live in Design → Projects. Add a folder, gallery or Jones catalog here.' };
  const worst = rows.find(row => row.state === 'unavailable') ?? rows.find(row => row.state === 'stale') ?? rows.find(row => row.state !== 'ready');
  const count = `${rows.length} source${rows.length === 1 ? '' : 's'}`;
  if (worst) return { chip: projectSourceChip(worst.state), detail: `${count} enrolled. ${worst.label} needs a refresh.` };
  return { chip: { tone: 'success', label: 'Ready' }, detail: `${count} available in Design → Projects.` };
}

export const JONES_STATE: Record<JonesStatus['state'], Chip> = {
  'not-configured': { tone: 'neutral', label: 'Not set up' },
  'needs-authorization': { tone: 'warning', label: 'Needs authorization' },
  authorizing: { tone: 'neutral', label: 'Authorizing…', busy: true },
  connected: { tone: 'success', label: 'Connected' },
  unavailable: { tone: 'unavailable', label: 'Unavailable' },
};

/** Connection state belongs to the selected profile. Delivery is qualified per destination. */
export function jonesSummary(status: JonesStatus | undefined, failed = false): { chip: Chip; detail: string } {
  if (failed) return { chip: { tone: 'unavailable', label: 'Status unavailable' }, detail: 'Recheck to read the saved Jones connection.' };
  if (!status) return { chip: { tone: 'unavailable', label: 'Unavailable' }, detail: 'Native Jones connection is not available in this window.' };
  const chip = JONES_STATE[status.state];
  const profile = status.profiles?.find(item => item.active);
  const detail = status.state === 'not-configured' ? 'Save a Jones connection to prepare change requests.'
    : status.state === 'needs-authorization' ? 'Authorize in your browser to finish connecting.'
    : status.state === 'connected' ? `${profile?.label ?? 'Jones Code'} is authorized. Check delivery for each destination.`
    : status.state === 'authorizing' ? 'Waiting for browser authorization.' : 'Check your saved environment or authorize again.';
  return { chip, detail };
}

export function wikiRowChip(state: WikiSourceState): Chip {
  switch (state) {
    case 'ready': return { tone: 'success', label: 'Ready' };
    case 'stale': return { tone: 'warning', label: 'Stale' };
    case 'indexing': return { tone: 'neutral', label: 'Indexing', busy: true };
    case 'index-unavailable': case 'source-unavailable': return { tone: 'unavailable', label: 'Unavailable' };
    case 'not-configured': return { tone: 'neutral', label: 'Not set up' };
  }
}

/** The sentence under a repository name: what the state means, without raw enums. */
export function wikiRowDetail(state: WikiSourceState): string {
  switch (state) {
    case 'ready': return 'Indexed and ready to search.';
    case 'stale': return 'The index is behind the repository. Reindex to catch up.';
    case 'indexing': return 'Building the search index.';
    case 'index-unavailable': return 'The index could not be read. Reindex to rebuild it.';
    case 'source-unavailable': return 'Choose the matching bare Git repository again, then save it.';
    case 'not-configured': return 'No repository yet. Import its source profile to set it up.';
  }
}
