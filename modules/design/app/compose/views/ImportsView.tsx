import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { InlineNotice, Presence, StatusIndicator, useListMotion, useToast } from '@hq/ui';
import type { DesignSectionProps } from '../../../ui/contract.ts';
import { ImportsPanel, type ImportsCrossLink, type ImportsKit } from '../../../imports/src/ImportsPanel.ts';
import '../../../imports/src/imports.css';
import type { ImportedScreen, ImportsCapabilities, ImportsControllerOptions } from '../../../imports/src/controller.ts';
import { importSourceId, isId, projectId, type ImportSource } from '../../../imports/src/contract.ts';
import { designModule as referencesModule } from '../../../references/design-module.ts';
import { syntheticPng } from '../../../projects/fakes/index.ts';
import { memoryFor } from '../../../projects/src/session.ts';
import { ImageDrop, preventImportDrop } from '../../sections/imports/ImageDrop.tsx';
import { canConvertImportImages, importPreview, withConvertedImportRights, withImportRights } from '../capabilities.ts';
import { importRightsHelp, selectedImportRights, type RightsDraft } from '../sources/import-rights.ts';
import { FAKE_TAG, SYNTHETIC_TAG } from '../labels.ts';
import { useDesignProject, useDesignWorkspace } from '../workspace-context.tsx';
import { ProjectScope } from './ProjectScope.tsx';
import { SectionFrame } from './SectionFrame.tsx';

const SYNTHETIC_RIGHTS = { basis: 'owned', holder: 'Synthetic Owner' } as const;

/** Stand-in for a file picker. Bytes are generated; nothing is read from disk. */
function syntheticSource(): ImportSource {
  return {
    kind: 'hq.files', version: 1, sourceId: importSourceId('src-compose-synthetic'),
    items: [
      { key: 'screens/home.png', title: 'Home', rights: SYNTHETIC_RIGHTS, provenance: { originalName: 'home.png' }, payload: { kind: 'png', bytes: syntheticPng(301, 39, 84) } },
      { key: 'screens/settings.png', title: 'Settings', rights: SYNTHETIC_RIGHTS, provenance: { originalName: 'settings.png' }, payload: { kind: 'png', bytes: syntheticPng(302, 39, 84) } },
    ],
  };
}

/** The shared motion and feedback primitives, handed to a section that cannot import `@hq/ui` itself. */
const KIT: ImportsKit = { Presence, InlineNotice, StatusIndicator, useToast, useListMotion };

type Context = DesignSectionProps['context'];
type Availability = 'checking' | 'unavailable' | 'disabled' | 'no-picker' | 'enabled';
const REASONS = {
  checking: 'Checking whether imports are available…',
  unavailable: 'Couldn’t check import access. Try again to choose images.',
  disabled: 'Imports are unavailable in this workspace.',
  'no-picker': 'Image selection is unavailable in this workspace.',
  enabled: null,
} as const;

export function ImportsView({ context: shell, navigate, surface }: DesignSectionProps) {
  const workspace = useDesignWorkspace();
  const context = useDesignProject(shell);
  const placeholder = workspace.bridged && context.id === 'hq-local';
  const supported = isId(context.id);
  return <div style={{ display: 'contents' }} onDragOver={preventImportDrop} onDrop={preventImportDrop}>
    <SectionFrame lane="T13 imports" entry="imports/src/ImportsPanel.ts › ImportsPanel"
      scope={<ProjectScope project={context} navigate={navigate} />}
      tags={workspace.bridged ? [workspace.storageTag] : [FAKE_TAG, SYNTHETIC_TAG]}
      notes={workspace.bridged ? ['Only the images you select are read. Backup and export are unavailable.'] : ['Two synthetic screens, held in memory only.']}>
      {placeholder || !supported ? <section className="hqd-imports hqd-imports__empty" aria-labelledby="hqd-imports-title">
        <h2 id="hqd-imports-title">Import screens</h2>
        <p>{placeholder ? 'Open or create a project to give your screens a home.' : 'This project’s identifier isn’t supported by Imports. Choose another project.'}</p>
        <button type="button" className="hq-btn hq-btn--primary" onClick={() => navigate({ nav: 'projects', section: 'projects' })}>Open Projects</button>
      </section> : <ProjectImports key={workspace.storageTag.status + ':' + context.id} shell={shell} context={context} navigate={navigate} surface={surface} />}
    </SectionFrame>
  </div>;
}

function ProjectImports({ shell, context, navigate, surface }: Pick<DesignSectionProps, 'context' | 'navigate' | 'surface'> & { readonly shell: Context }) {
  const workspace = useDesignWorkspace();
  const { deps, capabilities: base } = workspace.importsFor(context, syntheticSource);
  const durable = workspace.bridged && workspace.storageTag.status === 'workspace';
  const conversion = durable && Boolean(base.pickSource) && canConvertImportImages();
  const [draft, setDraft] = useState<RightsDraft>({ basis: '', holder: '', license: '', attribution: '' });
  const rights = useRef<ReturnType<typeof selectedImportRights>>(null);
  const mounted = useRef(false);
  useLayoutEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; };
  }, []);
  useLayoutEffect(() => { rights.current = selectedImportRights(draft); }, [draft]);
  const current = useCallback(() => mounted.current && (workspace.activeProject.current()?.id ?? shell.id) === context.id,
    [workspace, shell.id, context.id]);

  const [availability, setAvailability] = useState<Availability>('checking');
  const readAccess = useCallback(async (): Promise<Availability> => {
    if (!current()) return 'unavailable';
    let next: Availability;
    try {
      const { capabilities } = await workspace.readCapabilities();
      next = capabilities.imports !== 'enabled' || (workspace.bridged && !durable) ? 'disabled'
        : capabilities.pick !== 'enabled' || !base.pickSource ? 'no-picker' : 'enabled';
    } catch { next = 'unavailable'; }
    if (current()) setAvailability(next);
    return next;
  }, [base, workspace, current, durable]);
  useEffect(() => { void readAccess(); }, [readAccess]);

  // Keep the controller stable as the statement is edited. An edit clears the plan synchronously.
  const capabilities = useMemo<ImportsCapabilities>(() => {
    const pick = base.pickSource;
    if (!pick) return {};
    return {
      pickSource: async () => rights.current ? withImportRights(pick, rights.current)() : null,
      ...(conversion ? { convertImages: async (files: readonly File[]) => {
        const statement = rights.current;
        return statement ? withConvertedImportRights(statement, () => current() && rights.current === statement)(files) : null;
      } } : {}),
    };
  }, [base, conversion, current]);
  const options = useMemo<ImportsControllerOptions>(() => ({
    minBusyMs: workspace.bridged ? 0 : 450, preview: importPreview, exportHeld: true,
    async checkAccess(action) {
      const statement = rights.current;
      const next = await readAccess();
      if (!current()) throw new Error('The project changed. Choose images in the current project.');
      const requiresPicker = action === 'choose' || action === 'apply';
      if (next !== 'enabled' && (requiresPicker || next !== 'no-picker')) throw new Error(REASONS[next]);
      if (requiresPicker && (!statement || statement !== rights.current)) throw new Error('Check the rights statement and choose images again.');
    },
  }), [workspace.bridged, readAccess, current]);

  // Projects owns a controller for the shell. Target the active Design project and the exact version we wrote.
  async function viewInProjects(screen: ImportedScreen) {
    if (!current()) return;
    try {
      const projects = await workspace.projectsFor(shell);
      if (!current()) return;
      const id = projectId(context.id);
      projects.openProject(id);
      const { filters, collapsedViews } = memoryFor(projects.getSnapshot().session, id);
      if (filters.query) projects.setDetailFilters({ query: '' });
      if (filters.kinds.length && !filters.kinds.includes('screen')) projects.setDetailFilters({ kinds: [] });
      if (collapsedViews.includes(screen.viewId)) projects.toggleView(screen.viewId);
      projects.select(screen.viewId, screen.versionId);
    } catch {
      // Still offer the Projects section and its own retry UI if the session cannot be prepared.
    }
    if (current()) navigate({ nav: 'projects', section: 'projects' });
  }
  const crossLink: ImportsCrossLink = {
    lead: 'Collecting inspiration?',
    label: 'Open References',
    onOpen: () => navigate({ nav: referencesModule.nav, section: referencesModule.id }),
  };
  return <ImportsPanel deps={deps} projectId={projectId(context.id)} capabilities={capabilities} options={options} kit={KIT} crossLink={crossLink}
    workflow={{
      name: context.name, example: !workspace.bridged, conversion, capture: surface('capture'),
      ...(conversion ? { DropTarget: ImageDrop } : {}),
      verifyPicker: async () => {
        const statement = rights.current;
        return conversion && statement !== null && await readAccess() === 'enabled' && current() && statement === rights.current;
      },
      pickerReason: REASONS[availability] ?? importRightsHelp(draft),
      writeReason: availability === 'no-picker' ? null : REASONS[availability],
      ...(durable ? { viewInProjects } : {}),
      ...(availability === 'unavailable' || availability === 'no-picker' || availability === 'disabled'
        ? { retry: () => { setAvailability('checking'); void readAccess(); } } : {}),
    }}
    renderRights={(locked, reset, step) => {
      if (step === 'done') return null;
      const change = (patch: Partial<RightsDraft>) => {
        if (locked) return;
        if (step === 'review') reset();
        setDraft((value) => ({ ...value, ...patch }));
      };
      const fields = <fieldset disabled={locked} className="hqd-imports__rights" aria-describedby="import-rights-help">
        <legend className="hq-sr-only">Image rights</legend>
        <p id="import-rights-help">{step === 'review' ? 'Editing rights clears the selected files.' : 'These rights apply to every image you choose. You’ll review them before saving.'}</p>
        <div className="hqd-imports__fields">
          <label>Rights basis<select required value={draft.basis} onChange={(event) => change({ basis: event.target.value as RightsDraft['basis'], license: '' })}>
            <option value="">How can you use these?</option>
            <option value="owned">Owned</option>
            <option value="licensed">Licensed</option>
            <option value="permission">Permission</option>
            <option value="public-domain">Public domain</option>
          </select></label>
          <label>Rights holder<input required maxLength={300} placeholder="Person or organization" value={draft.holder} onChange={(event) => change({ holder: event.target.value })} /></label>
          {draft.basis === 'licensed' && <label>License (required)<input required maxLength={300} value={draft.license} onChange={(event) => change({ license: event.target.value })} /></label>}
          <label>Attribution (optional)<input maxLength={300} value={draft.attribution} onChange={(event) => change({ attribution: event.target.value })} /></label>
        </div>
      </fieldset>;
      return step === 'review' ? <details className="hqd-imports__statement">
        <summary>Rights · {draft.holder}</summary>{fields}
      </details> : fields;
    }} />;
}
