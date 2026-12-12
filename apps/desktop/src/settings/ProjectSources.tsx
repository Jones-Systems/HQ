import { useEffect, useId, useState } from 'react';
import { Button, InlineNotice, Presence, Skeleton, useListMotion } from '@hq/ui';
import type { SourceParams, SourceResult, SourceStatus } from '@hq/contracts/catalog';
import type { JonesResult, JonesSelection } from '@hq/contracts/jones-code';
import { useSettingsActions, type Outcome } from './actions';
import { ActionButton, ChipBadge, ChipStatus, Disclosure, FailureNotice, Field, Icon, Panel, Row, SettingsHeading, closeOnEscape, useDisclosure } from './parts';
import { useProjectStatus, type ProjectStatus } from './project-status';
import { jonesSummary, projectSourceChip, projectSourceDetail, projectSourceKind } from './status';

const changed = () => window.dispatchEvent(new Event('hq-sources-changed'));
const NO_SOURCES = "Native source enrollment isn't available in this window.";
const NO_JONES = "Native Jones connection isn't available in this window.";

const refusedSource = (what: string, kind: Extract<SourceResult<unknown>, { ok: false }>['kind'], check: () => void): Outcome => {
  if (kind === 'invalid') return { ok: false, title: `Couldn't ${what}`, detail: 'Check the source details. Nothing was changed.' };
  if (kind === 'stale') return { ok: false, title: `Couldn't ${what}`, detail: 'The source list changed. Check it before trying again.', check };
  return { ok: false, unknown: true, title: `Couldn't ${what}`, detail: 'Check the saved sources before trying again.', check };
};
const refusedJones = (what: string, result: Extract<JonesResult<unknown>, { ok: false }>): Outcome =>
  result.kind === 'invalid'
    ? { ok: false, title: `Couldn't ${what}`, detail: 'Check the connection and selection. Nothing was changed.' }
    : { ok: false, unknown: true, title: `Couldn't confirm the attempt to ${what}`, detail: 'Check the active environment and its authorization before trying again.' };

/** The Settings page can share its Overview snapshot and retries with this panel. */
export function ProjectSources({ headingId, project }: { headingId?: string; project?: ProjectStatus }) {
  return project ? <ProjectPanel headingId={headingId} snapshot={project} /> : <StandaloneProjects headingId={headingId} />;
}

function StandaloneProjects({ headingId }: { headingId?: string }) {
  const snapshot = useProjectStatus();
  return <ProjectPanel headingId={headingId} snapshot={snapshot} />;
}

/** Project sources (local folder, gallery, enrolled rows) and Jones change requests. */
function ProjectPanel({ headingId, snapshot }: { headingId?: string; snapshot: ProjectStatus }) {
  const fallbackId = useId();
  const heading = headingId ?? fallbackId;
  const sources = window.hqServices?.sources, jones = window.hqServices?.jonesCode;
  const actions = useSettingsActions();
  const { catalog, connection, refresh } = snapshot;
  const { value: rows = [], accept: setRows } = catalog;
  const { value: status, accept: setStatus } = connection;
  const [gallery, setGallery] = useState(''), [sourceLabel, setSourceLabel] = useState('Gallery'), [galleryError, setGalleryError] = useState('');
  const [base, setBase] = useState(''), [receiverLabel, setReceiverLabel] = useState('Jones Code'), [baseError, setBaseError] = useState('');
  const [choices, setChoices] = useState<readonly JonesSelection[]>([]), [project, setProject] = useState('');
  const [threads, setThreads] = useState<readonly JonesSelection[]>([]), [thread, setThread] = useState('');
  const [removing, setRemoving] = useState<string>();
  const galleryForm = useDisclosure(), jonesForm = useDisclosure();
  const list = useListMotion<HTMLDivElement>(rows.map(row => row.sourceId));
  const catalogFailed = catalog.state === 'failed', jonesFailed = connection.state === 'failed';
  const state = status?.state;
  const activeProfile = status?.profiles?.find(profile => profile.active);
  const active = activeProfile?.token ?? '';
  const resetSelection = () => { setChoices([]); setProject(''); setThreads([]); setThread(''); };
  useEffect(() => { resetSelection(); }, [active, state, jonesFailed]);

  const jonesReason = !jones ? NO_JONES : jonesFailed ? 'Retry the Jones status check first.'
    : state === 'authorizing' ? 'Finish authorizing in your browser first.' : null;
  const authorizeReason = jonesReason ?? (!state ? 'Reading the Jones connection…' : state === 'not-configured' ? 'Save a Jones connection first.' : null);
  const needsConnection = authorizeReason ?? (state === 'needs-authorization' ? 'Authorize in your browser first.' : state === 'unavailable' ? 'The Jones connection is unavailable.' : null);
  const sourceReason = !sources ? NO_SOURCES : catalogFailed ? 'Retry the project source check first.' : null;
  const checkSources = () => { void catalog.refresh(); };
  const retry = (section: 'catalog' | 'connection') => actions.run({
    id: `check:${section}`, row: 'status', lost: "Couldn't read project settings",
    work: async () => {
      await (section === 'catalog' ? catalog : connection).refresh();
      return { ok: true };
    },
  });

  // A native selection or removal can take effect before the registry write
  // or its reply fails. Re-read the inventory on settlement without replaying it.
  async function changeSources<R extends Exclude<keyof SourceParams, 'list' | 'status'>>(route: R, params: SourceParams[R]) {
    try { return await sources!.call(route, params); }
    finally { changed(); }
  }

  // Enrollment can succeed while its first catalog read fails. Identify changes by source ID, never by display label.
  const enrolled = (kind: SourceStatus['kind'], next: readonly SourceStatus[], title: string): Outcome => {
    setRows(next);
    const matches = next.filter(row => row.kind === kind);
    const updated = matches.filter(row => !rows.some(old => old.sourceId === row.sourceId
      && old.rootId === row.rootId && old.generation === row.generation && old.state === row.state));
    // Cancelling the native picker may refresh the existing root. That is not a new enrollment.
    if (kind === 'local' && !updated.some(row => !rows.some(old => old.sourceId === row.sourceId && old.rootId === row.rootId))) {
      return { ok: true };
    }
    if (!matches.length) return { ok: false, unknown: true, title: "Couldn't confirm enrollment", detail: 'Check the saved sources again.', check: checkSources };
    if (updated.length === 1 && updated[0]!.state !== 'ready') {
      const source = updated[0]!;
      return { ok: false, title: `${source.label} saved · ${projectSourceChip(source.state).label}`, detail: projectSourceDetail(source) };
    }
    return { ok: true, toast: { title } };
  };

  const chooseLocal = () => actions.run({
    id: 'local', row: 'local', lost: "Couldn't confirm the folder was enrolled", check: () => { void refresh(); },
    work: async () => {
      const result = await changeSources('chooseLocal', {});
      if (!result.ok) return refusedSource('choose a projects folder', result.kind, checkSources);
      return enrolled('local', result.value, 'Local projects folder enrolled');
    },
  });
  const enrollGallery = () => actions.run({
    id: 'gallery', row: 'gallery', lost: "Couldn't confirm the gallery was enrolled", check: () => { void refresh(); },
    work: async () => {
      setGalleryError('');
      const result = await changeSources('enrollGallery', { baseUrl: gallery, label: sourceLabel });
      if (!result.ok) {
        if (result.kind === 'invalid') setGalleryError('That address was not accepted. Use the gallery directory URL ending in /, over HTTPS or loopback HTTP.');
        return refusedSource('enroll the gallery', result.kind, checkSources);
      }
      setGallery(''); galleryForm.close();
      return enrolled('gallery', result.value, 'Gallery enrolled');
    },
  });
  const refreshRow = (row: SourceStatus) => actions.run({
    id: `refresh:${row.sourceId}`, row: row.sourceId, lost: `Couldn't confirm ${row.label} refreshed`, check: () => { void refresh(); },
    work: async () => {
      const result = await changeSources('refresh', { sourceId: row.sourceId });
      if (!result.ok) return refusedSource(`refresh ${row.label}`, result.kind, checkSources);
      const updated = result.value.find(item => item.sourceId === row.sourceId);
      if (!updated) return { ok: false, title: "Couldn't confirm the refresh", detail: 'Check the source list again.', check: checkSources };
      setRows(result.value);
      if (updated.state !== 'ready') return {
        ok: false, title: updated.state === 'partial' ? `Only part of ${row.label} loaded` : `Couldn't refresh ${row.label}`,
        detail: 'The source is still enrolled. Follow the steps above and refresh again.',
      };
      return { ok: true, toast: { title: `${row.label} refreshed` } };
    },
  });
  const removeRow = (row: SourceStatus) => actions.run({
    id: `remove:${row.sourceId}`, row: row.sourceId, lost: `Couldn't confirm ${row.label} was removed`, check: () => { void refresh(); },
    work: async () => {
      const result = await changeSources('remove', { sourceId: row.sourceId });
      setRemoving(undefined);
      if (!result.ok) return refusedSource(`remove ${row.label}`, result.kind, checkSources);
      setRows(result.value);
      if (result.value.some(item => item.sourceId === row.sourceId)) return { ok: false, unknown: true, title: "Couldn't confirm removal", detail: 'The source is still listed.', check: checkSources };
      return { ok: true, toast: { title: `${row.label} removed`, description: 'Project files were not touched.' } };
    },
  });
  const selectProfile = (token: string) => actions.run({
    id: 'profile', row: 'connection', lost: "Couldn't confirm the Jones environment changed", check: () => { void refresh(); },
    work: async () => {
      const result = await jones!.call('jonesCode.selectProfile', { token });
      if (!result.ok) return refusedJones('switch the Jones environment', result);
      setStatus(result.value); resetSelection(); changed();
      return { ok: true, toast: { title: 'Jones environment switched' } };
    },
  });
  const configure = () => actions.run({
    id: 'configure', row: 'connection', lost: "Couldn't confirm the Jones connection was saved", check: () => { void refresh(); },
    work: async () => {
      setBaseError('');
      const result = await jones!.call('jonesCode.configure', { baseUrl: base, label: receiverLabel });
      if (!result.ok) {
        if (result.kind === 'invalid') setBaseError('That address was not accepted. Use HTTPS, or HTTP on localhost.');
        return refusedJones('save the Jones connection', result);
      }
      setStatus(result.value); setBase(''); resetSelection(); jonesForm.close(); changed();
      return { ok: true, toast: { title: 'Jones connection saved', ...(result.value.state === 'needs-authorization' ? { meta: 'Authorize in your browser next' } : {}) } };
    },
  });
  const authorize = () => actions.run({
    id: 'authorize', row: 'connection', lost: "Couldn't confirm the Jones authorization", check: () => { void refresh(); },
    work: async () => {
      resetSelection();
      const result = await jones!.call('jonesCode.authorize', {});
      if (!result.ok) { changed(); return refusedJones('start the Jones authorization', result); }
      setStatus(result.value); changed();
      if (result.value.state === 'authorizing') return { ok: true };
      if (result.value.state !== 'connected') return { ok: false, title: 'Jones authorization incomplete', detail: 'Check the active environment and authorize again.' };
      return { ok: true, toast: { title: 'Jones connected' } };
    },
  });
  const readProjects = () => actions.run({
    id: 'projects', row: 'requests', lost: "Couldn't confirm the Jones projects were read",
    work: async () => {
      resetSelection();
      const result = await jones!.call('jonesCode.projects', {});
      if (!result.ok) { changed(); return refusedJones('read Jones projects', result); }
      if (!result.value.length) return { ok: false, title: 'No Jones projects found', detail: 'Check the active environment and read its projects again.' };
      setChoices(result.value);
      return { ok: true };
    },
  });
  const enrollJones = () => actions.run({
    id: 'enroll-jones', row: 'catalog-jones', lost: "Couldn't confirm the Jones projects were enrolled", check: () => { void refresh(); },
    work: async () => {
      const result = await changeSources('enrollJones', { label: activeProfile?.label ?? status!.descriptor.label });
      if (!result.ok) return refusedSource('enroll Jones projects', result.kind, checkSources);
      return enrolled('jones', result.value, 'Jones projects enrolled');
    },
  });
  const bind = (mode: 'new-thread' | 'existing-thread') => actions.run({
    id: `bind:${mode}`, row: 'requests', lost: "Couldn't confirm the destination was saved", check: () => { void refresh(); },
    work: async () => {
      const token = mode === 'new-thread' ? project : thread, pool = mode === 'new-thread' ? choices : threads;
      const label = pool.find(choice => choice.token === token)?.label ?? '';
      const result = await jones!.call('jonesCode.bind', { token, mode, label });
      if (!result.ok) return refusedJones('save the destination', result);
      setStatus(result.value); changed();
      return { ok: true, toast: { title: `${mode === 'new-thread' ? 'New-thread' : 'Existing-thread'} destination saved`, description: label } };
    },
  });
  const readThreads = () => actions.run({
    id: 'threads', row: 'requests', lost: "Couldn't confirm the Jones threads were read",
    work: async () => {
      setThreads([]); setThread('');
      const result = await jones!.call('jonesCode.listThreads', { token: project });
      if (!result.ok) { changed(); return refusedJones('read Jones threads', result); }
      if (!result.value.length) return { ok: false, title: 'No threads found', detail: 'Choose another project or save a new-thread destination.' };
      setThreads(result.value);
      return { ok: true };
    },
  });

  const lock = (id: string, reason?: string | null) => reason ?? actions.blocked(id);
  const summary = jonesSummary(status, jonesFailed);

  return <>
    <SettingsHeading id={heading} title="Projects & Jones">Find saved designs in Design → Projects.{window.hqServices?.studio && ' Add screen folders there to bring in PNGs or builds.'}</SettingsHeading>

    <div className="settings-subheading"><h3>Project sources</h3><p>These catalogs list projects without running them. Refresh a source to read its latest entries.</p></div>
    {catalogFailed && <InlineNotice variant="bar" tone="danger" title="Couldn't read project settings"
      actions={[{ label: 'Retry', busy: actions.pendingId === 'check:catalog', onAction: () => void retry('catalog') }]}>
      {catalog.value ? 'Showing the last known source list.' : 'The saved source list is unavailable.'}
    </InlineNotice>}
    <Panel aria-label="Project sources" role="group" busy={catalog.state === 'loading'}>
      <Presence show={!sources} motion="collapse" initial={false}><div className="settings-row-notice"><InlineNotice variant="bar" tone="warning" live="off" title={NO_SOURCES} /></div></Presence>
      <Row id="settings-anchor-projects-folder" icon="projects" title="Local projects folder" description={rows.some(row => row.kind === 'local')
        ? 'Choosing another folder replaces the current folder. Your saved designs stay in HQ.'
        : 'Choose the parent folder containing your project directories.'}
        control={<ActionButton size="sm" busy={actions.pendingId === 'local'} busyLabel="Choosing" reason={lock('local', sourceReason)} onClick={() => void chooseLocal()}>Choose local projects folder…</ActionButton>}>
        <FailureNotice failure={actions.failures.local} onDismiss={() => actions.dismiss('local')} />
      </Row>
      <Row icon="social" title="Gallery" description="Add a published project gallery using its directory URL."
        control={<ActionButton ref={galleryForm.trigger} size="sm" variant="ghost" aria-expanded={galleryForm.open} aria-controls="gallery-form" reason={lock('gallery', sourceReason)} onClick={galleryForm.toggle}><span>Enroll a gallery…</span><Icon name="chevron" className="settings-chevron" /></ActionButton>}>
        <FailureNotice failure={actions.failures.gallery} onDismiss={() => actions.dismiss('gallery')} />
        <Disclosure open={galleryForm.open} id="gallery-form" label="Enroll a gallery">
          <form className="settings-form" onKeyDown={closeOnEscape(galleryForm.close)} onSubmit={event => { event.preventDefault(); if (!sourceReason && !actions.pending) void enrollGallery(); }}>
            <Field label="Gallery label">{props => <input {...props} value={sourceLabel} onChange={event => setSourceLabel(event.target.value)} maxLength={160} required />}</Field>
            <Field label="Gallery base URL" help="Use the gallery directory URL ending in /. HTTPS or loopback HTTP only. Saved addresses stay in the native app." error={galleryError}>
              {props => <input {...props} type="url" value={gallery} onChange={event => { setGallery(event.target.value); setGalleryError(''); }} autoComplete="off" spellCheck={false} required />}
            </Field>
            <div className="settings-form-actions">
              <ActionButton type="submit" size="sm" variant="primary" busy={actions.pendingId === 'gallery'} busyLabel="Enrolling" reason={lock('gallery', sourceReason)}>Enroll gallery</ActionButton>
              <Button size="sm" variant="ghost" onClick={() => galleryForm.close()}>Cancel</Button>
            </div>
          </form>
        </Disclosure>
      </Row>
      <Row icon="jones" title="Jones project catalog"
        description={needsConnection ? 'Connect a Jones environment below to list its projects in Design.' : `List projects from ${activeProfile?.label ?? 'the active environment'} in Design.`}
        control={<ActionButton size="sm" busy={actions.pendingId === 'enroll-jones'} busyLabel="Enrolling" reason={lock('enroll-jones', needsConnection ?? sourceReason)} onClick={() => void enrollJones()}>Enroll Jones projects</ActionButton>}>
        <FailureNotice failure={actions.failures['catalog-jones']} onDismiss={() => actions.dismiss('catalog-jones')} />
      </Row>
      <div className="settings-list" ref={list}>
        {catalog.state === 'loading' ? <Row title={<Skeleton width="150px" />} description={<Skeleton width="45%" />} status={<Skeleton width="72px" />} />
          : rows.map(row => <Row key={row.sourceId} motionKey={row.sourceId} icon={row.kind === 'jones' ? 'jones' : row.kind === 'gallery' ? 'social' : 'projects'} flash={actions.flashes[row.sourceId] ?? 0}
            title={<>{row.label} <span className="settings-row-id">{projectSourceKind(row.kind)}</span></>}
            description={catalogFailed ? 'Retry to read the current catalog status.' : projectSourceDetail(row)}
            status={<ChipStatus chip={catalogFailed ? { tone: 'unknown', label: 'Last known', detail: projectSourceChip(row.state).label } : projectSourceChip(row.state)} />}
            control={<>
              <ActionButton size="sm" busy={actions.pendingId === `refresh:${row.sourceId}`} busyLabel="Refreshing" reason={lock(`refresh:${row.sourceId}`, sourceReason)} aria-label={`Refresh ${row.label}`} onClick={() => void refreshRow(row)}>Refresh</ActionButton>
              <ActionButton size="sm" variant="ghost" aria-expanded={removing === row.sourceId} reason={lock(`remove:${row.sourceId}`, sourceReason)} aria-label={`Remove enrollment for ${row.label}`} onClick={() => setRemoving(value => value === row.sourceId ? undefined : row.sourceId)}>Remove…</ActionButton>
            </>}>
            <FailureNotice failure={actions.failures[row.sourceId]} onDismiss={() => actions.dismiss(row.sourceId)} />
            <Disclosure open={removing === row.sourceId} id={`remove-${row.sourceId}`} label={`Confirm removal of ${row.label}`}>
              <div className="settings-form" onKeyDown={closeOnEscape(() => setRemoving(undefined))}>
                <p className="settings-confirm">Remove {row.label} from HQ? Project files are not touched.</p>
                <div className="settings-form-actions">
                  <ActionButton size="sm" variant="danger" busy={actions.pendingId === `remove:${row.sourceId}`} busyLabel="Removing" reason={lock(`remove:${row.sourceId}`, sourceReason)} onClick={() => void removeRow(row)}>Remove enrollment</ActionButton>
                  <Button size="sm" variant="ghost" onClick={() => setRemoving(undefined)}>Cancel</Button>
                </div>
              </div>
            </Disclosure>
          </Row>)}
      </div>
    </Panel>

    <div className="settings-subheading"><h3>Jones change requests</h3><p>Save a server address, then authorize in your browser. Choosing a destination sends nothing.</p></div>
    {jonesFailed && <InlineNotice variant="bar" tone="danger" title="Couldn't read the Jones connection"
      actions={[{ label: 'Retry', busy: actions.pendingId === 'check:connection', onAction: () => void retry('connection') }]}>
      {status ? 'Showing the last known settings. Check again before using this environment.' : 'Check again to read your saved environments.'}
    </InlineNotice>}
    <Panel aria-label="Jones change requests" role="group" busy={connection.state === 'loading'}>
      <Row id="settings-anchor-jones" icon="jones" title="Connection" statusInline
        status={connection.state === 'loading' ? <Skeleton width="72px" /> : <ChipBadge chip={summary.chip} />}
        description={connection.state === 'loading' ? <Skeleton width="50%" /> : summary.detail}
        flash={actions.flashes.connection ?? 0}
        control={<>
          {(state === 'authorizing' || state === 'unavailable') && !jonesFailed && <ActionButton size="sm" busy={actions.pendingId === 'check:connection'} busyLabel="Checking" reason={lock('check:connection')} onClick={() => void retry('connection')}>Check status</ActionButton>}
          <ActionButton size="sm" busy={actions.pendingId === 'authorize'} busyLabel="Authorizing" reason={lock('authorize', authorizeReason)} onClick={() => void authorize()}>Authorize in browser…</ActionButton>
          <ActionButton ref={jonesForm.trigger} size="sm" variant="ghost" aria-expanded={jonesForm.open} aria-controls="jones-form" reason={lock('configure', jonesReason)} onClick={jonesForm.toggle}><span>Save a connection…</span><Icon name="chevron" className="settings-chevron" /></ActionButton>
        </>}>
        <FailureNotice failure={actions.failures.connection} onDismiss={() => actions.dismiss('connection')} />
        <Disclosure open={jonesForm.open} id="jones-form" label="Save a Jones connection">
          <form className="settings-form" onKeyDown={closeOnEscape(jonesForm.close)} onSubmit={event => { event.preventDefault(); if (!jonesReason && !actions.pending) void configure(); }}>
            <Field label="Environment label">{props => <input {...props} value={receiverLabel} onChange={event => setReceiverLabel(event.target.value)} required maxLength={160} />}</Field>
            <Field label="Jones server URL" help="Use the server origin without a path. HTTPS or local HTTP only. The address stays in the native app." error={baseError}>
              {props => <input {...props} type="url" value={base} onChange={event => { setBase(event.target.value); setBaseError(''); }} autoComplete="off" spellCheck={false} required />}
            </Field>
            <div className="settings-form-actions">
              <ActionButton type="submit" size="sm" variant="primary" busy={actions.pendingId === 'configure'} busyLabel="Saving" reason={lock('configure', jonesReason)}>Save Jones connection</ActionButton>
              <Button size="sm" variant="ghost" onClick={() => jonesForm.close()}>Cancel</Button>
            </div>
          </form>
        </Disclosure>
      </Row>
      {status?.profiles && status.profiles.length > 0 && <Row title="Saved environment" description="Switch between saved Jones environments." control={
        <Field label="Saved Jones environment">{props => <select {...props} value={active} disabled={actions.pending || !!jonesReason} onChange={event => { if (event.target.value) void selectProfile(event.target.value); }}><option value="" disabled>Choose environment</option>{status.profiles?.map(profile => <option key={profile.token} value={profile.token}>{profile.label}</option>)}</select>}</Field>} />}
      <Row icon="projects" title="Projects and threads" description="Read the active environment’s projects to choose a change request destination."
        control={<ActionButton size="sm" busy={actions.pendingId === 'projects'} busyLabel="Reading" reason={lock('projects', needsConnection)} onClick={() => void readProjects()}>Read Jones projects</ActionButton>}>
        <FailureNotice failure={actions.failures.requests} onDismiss={() => actions.dismiss('requests')} />
        <Disclosure open={choices.length > 0} id="jones-destination" label="Choose a request destination">
          <div className="settings-form">
            <Field label="Request destination project">{props => <select {...props} value={project} disabled={actions.pending || !!needsConnection} onChange={event => { setProject(event.target.value); setThreads([]); setThread(''); }}><option value="">Select project</option>{choices.map(choice => <option key={choice.token} value={choice.token}>{choice.label}</option>)}</select>}</Field>
            <div className="settings-form-actions">
              <ActionButton size="sm" variant="primary" busy={actions.pendingId === 'bind:new-thread'} busyLabel="Saving" reason={lock('bind:new-thread', needsConnection ?? (!project ? 'Choose a project first.' : null))} onClick={() => void bind('new-thread')}>Save new-thread destination</ActionButton>
              <ActionButton size="sm" busy={actions.pendingId === 'threads'} busyLabel="Reading" reason={lock('threads', needsConnection ?? (!project ? 'Choose a project first.' : null))} onClick={() => void readThreads()}>Read existing threads</ActionButton>
            </div>
            {threads.length > 0 && <>
              <Field label="Existing thread">{props => <select {...props} value={thread} disabled={actions.pending || !!needsConnection} onChange={event => setThread(event.target.value)}><option value="">Select thread</option>{threads.map(choice => <option key={choice.token} value={choice.token}>{choice.label}</option>)}</select>}</Field>
              <div className="settings-form-actions"><ActionButton size="sm" variant="primary" busy={actions.pendingId === 'bind:existing-thread'} busyLabel="Saving" reason={lock('bind:existing-thread', needsConnection ?? (!thread ? 'Choose a thread first.' : null))} onClick={() => void bind('existing-thread')}>Save existing-thread destination</ActionButton></div>
            </>}
          </div>
        </Disclosure>
      </Row>
      {status?.destinations.map(destination => <Row key={destination.destinationId} icon="jones"
        title={<>{destination.label} <span className="settings-row-id">{destination.mode === 'new-thread' ? 'new thread' : 'existing thread'}</span></>}
        description={jonesFailed ? 'Retry to check delivery for this destination.' : destination.deliveryQualified ? 'Qualified for delivery.' : destination.deliveryReason}
        status={<ChipStatus chip={jonesFailed || destination.freshness.status === 'stale'
          ? { tone: 'unknown', label: 'Stale' }
          : !destination.deliveryQualified ? { tone: 'unavailable', label: 'Not qualified' }
          : destination.status === 'reachable' ? { tone: 'success', label: 'Reachable' } : { tone: 'unknown', label: 'Not checked' }} />} />)}
    </Panel>
  </>;
}
