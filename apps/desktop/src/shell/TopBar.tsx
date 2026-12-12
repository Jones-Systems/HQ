import type { ReactNode } from 'react';
import { StatusIndicator } from '@hq/ui';
import type { Appearance, DomainId, ProjectContext } from '@hq/contracts';
import type { DesignNavigationSnapshot } from '../../../../modules/design/ui/src/host-navigation';
import { DOMAIN_LABELS } from '../domain-metadata';
import { ReturnPill, describeSection } from '../navigation';
import type { DataSource } from '../services/data-source-status';
import { AppearanceControl } from './AppearanceControl';
import { ProjectSwitcher } from './ProjectSwitcher';
import { SourcesStatus } from './SourcesStatus';
import { ShellIcon } from './icons';
import type { RecentProject } from './recent-projects';

/**
 * The location crumb's leaf: the name the owning module gives the section (`Status board`, `Library`), never the route
 * text it navigates by. The home destination has no crumb. A destination Social or Work does not recognise has none either,
 * and Wiki reads it as home; Design names its default section instead.
 */
export function destinationLabel(domain: DomainId, destination: string): string | null {
  const route = (destination.split(/[?#]/u)[0] ?? '').trim();
  if (!route || route === 'home') return null;
  return describeSection(domain, route);
}

export interface TopBarProps {
  readonly inert?: boolean;
  readonly design?: DesignNavigationSnapshot | null;
  readonly designHeader?: (element: HTMLElement | null) => void;
  readonly project: ProjectContext;
  readonly recentProjects: readonly RecentProject[];
  readonly fallbackProject: RecentProject;
  readonly domain: DomainId;
  readonly destination: string;
  readonly settingsOpen: boolean;
  /** Where Back returns to after following a reference; null hides it. Back lives here, in the title bar, never over a module. */
  readonly returnLabel: string | null;
  /** The open Settings category, for the crumb "Settings › Category". */
  readonly settingsCategory?: string | null;
  /** Leaves Settings. The pill slot carries it while Settings is open: one back, in one place. */
  readonly onCloseSettings?: () => void;
  readonly appearance: Appearance;
  readonly storageAvailable: boolean;
  /** Slot for the command palette trigger. */
  readonly search?: ReactNode;
  readonly onBack: () => void;
  readonly onSelectProject: (project: RecentProject) => void;
  readonly onBrowseProjects: () => void;
  readonly onManageSources: (source: DataSource | null, opener: HTMLElement) => void;
  readonly onAppearance: (next: Appearance, cycled: boolean) => void;
}

export function TopBar(props: TopBarProps) {
  const { domain, settingsOpen, returnLabel } = props;
  const section = settingsOpen ? 'Settings' : DOMAIN_LABELS[domain];
  const leaf = settingsOpen ? props.settingsCategory ?? null : domain === 'wiki' ? null : destinationLabel(domain, props.destination);
  const design = domain === 'design' ? props.design : null;
  const project = !settingsOpen && design?.activeProject && design.activeProject.id !== props.project.id ? design.activeProject : null;
  return (
    <header className="shell-topbar" aria-label="HQ workspace" inert={props.inert || undefined}>
      {!settingsOpen && design?.sampleDestination
        ? !project && <span className="shell-sample" title="Session only">Sample</span>
        : <ProjectSwitcher current={props.project} recent={props.recentProjects} fallback={props.fallbackProject} domain={domain}
          sourceOnly={!!project} onSelect={props.onSelectProject} onBrowse={props.onBrowseProjects} />}
      {/* While Settings is open the slot is Settings' own Back, to the domain under it; otherwise the reference trail's. */}
      <ReturnPill label={settingsOpen ? DOMAIN_LABELS[domain] : returnLabel} onBack={settingsOpen && props.onCloseSettings ? props.onCloseSettings : props.onBack} />
      {project && <button type="button" className="shell-active-project" title={project.name}
        aria-label={`Change project (${project.name})`} onClick={props.onBrowseProjects}>{project.name}</button>}
      {design && <div className="shell-design-header" ref={props.designHeader} hidden={settingsOpen} />}
      {(!design || settingsOpen) && <span className="shell-crumbs">
        <span className="shell-crumb-section" aria-current={leaf ? undefined : 'location'}>{section}</span>
        {leaf && <><ShellIcon name="separator" className="shell-crumb-separator" /><span className="shell-crumb-leaf" aria-current="location">{leaf}</span></>}
      </span>}
      <span className="shell-spacer" />
      {!props.storageAvailable && (
        <span className="shell-storage" title="Preferences apply for this session only. Local storage is unavailable.">
          <StatusIndicator tone="warning" label="Preferences not saved" />
        </span>
      )}
      <SourcesStatus onManage={props.onManageSources} />
      {props.search}
      <AppearanceControl appearance={props.appearance} onChange={props.onAppearance} />
    </header>
  );
}
