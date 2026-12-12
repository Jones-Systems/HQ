import { useCallback, useEffect, useRef, useState } from 'react';
import { Button, InlineNotice, Presence, Skeleton, StateView, StatusIndicator, useToast } from '@hq/ui';
import type { WikiAdminNamespace, WikiAdminResult, WikiAdminStatus, WikiAdminTransport, WikiSelection } from '@hq/contracts/wiki-admin';
import type { WikiSourceChange } from '@hq/wiki';
import { useSettingsActions, type Outcome } from './actions';
import { ActionButton, ChipStatus, Disclosure, FailureNotice, Icon, Panel, RotateLabel, Row, SettingsHeading, closeOnEscape, focusSettingsRow, useTargetFocus } from './parts';
import { readStatus } from './read-status';
import { WIKI_NAMES, WIKI_NAMESPACES, wikiRowChip, wikiRowDetail } from './status';

const POLL_MS = 2000;
export const POLL_LIMIT_MS = 120_000;
const UNAVAILABLE_WINDOW = "Native Wiki management isn't available in this window.";
const CONNECTIONS_CHANGED = 'hq-connections-changed';

/** The desktop subscribes once, including while another domain is mounted. */
export function subscribeWikiChanges(listener: (change: WikiSourceChange) => void) {
  const receive = (event: Event) => {
    if (!(event instanceof CustomEvent)) return;
    const wiki = event.detail?.wiki;
    if (Array.isArray(wiki?.changed) && Array.isArray(wiki.configured)) listener(wiki);
  };
  window.addEventListener(CONNECTIONS_CHANGED, receive);
  return () => window.removeEventListener(CONNECTIONS_CHANGED, receive);
}

function notifyWikiChanges(previous: WikiAdminStatus, next: WikiAdminStatus, edited?: WikiAdminNamespace) {
  // A save can replace the source even if the config digest and both status labels are identical.
  // A recheck can adopt an external config without identifying which profiles changed.
  const configuredIn = (status: WikiAdminStatus) =>
    status.sources.filter(source => source.state !== 'not-configured').map(source => source.namespace);
  const before = configuredIn(previous);
  const configured = configuredIn(next);
  const changed = edited ? [edited] : previous.revision !== next.revision ? WIKI_NAMESPACES
    : WIKI_NAMESPACES.filter(namespace => before.includes(namespace) !== configured.includes(namespace));
  if (!changed.length && previous.sources.length === next.sources.length && next.sources.every(source =>
    previous.sources.find(item => item.namespace === source.namespace)?.state === source.state)) return;
  const wiki: WikiSourceChange = { changed, configured };
  window.dispatchEvent(new CustomEvent(CONNECTIONS_CHANGED, { detail: { wiki } }));
}

type Kind = Extract<WikiAdminResult<unknown>, { ok: false }>['kind'];
/** A failed bridge call can leave the result of a configuration change unknown. */
function refused(kind: Kind, what: string, recheck: () => void): Outcome {
  switch (kind) {
    case 'conflict': return { ok: false, title: `Couldn't ${what}`, detail: 'The Wiki configuration changed. Nothing was changed. Recheck, then choose the source again.', check: recheck };
    case 'source-unavailable': return { ok: false, title: `Couldn't ${what}`, detail: 'The repository could not be read. Check that the selected bare repository matches the profile’s remote and branch. Nothing was changed.' };
    case 'invalid': return { ok: false, title: `Couldn't ${what}`, detail: 'That profile or repository was not accepted. Import or choose the source again. Nothing was changed.' };
    default: return { ok: false, title: `Couldn't ${what}`, detail: 'HQ could not confirm the result. Check the saved repositories before trying again.', unknown: true, check: recheck };
  }
}

/** Setup for the Local Wiki and one row per repository: Reindex, Change repository…, Remove…. */
export function WikiPanel({ headingId, admin, selected }: { headingId: string; admin?: WikiAdminTransport; selected: boolean }) {
  useTargetFocus('settings-wiki', selected);
  const toast = useToast();
  const actions = useSettingsActions();
  const [status, setStatus] = useState<WikiAdminStatus>();
  const [load, setLoad] = useState<'loading' | 'ready' | 'failed'>(admin ? 'loading' : 'ready');
  const [selection, setSelection] = useState<WikiSelection>();
  const [confirm, setConfirm] = useState<WikiAdminNamespace>();
  const [stalled, setStalled] = useState(false);
  const [pollRun, setPollRun] = useState(0);
  const readGeneration = useRef(0);
  const latest = useRef<WikiAdminStatus | undefined>(undefined);
  const lastSelection = useRef<WikiSelection | undefined>(undefined);
  if (selection) lastSelection.current = selection;
  const { flash, fail } = actions;
  const alive = useRef(true);
  useEffect(() => { alive.current = true; return () => { alive.current = false; ++readGeneration.current; }; }, []);

  /** Takes a status from the host, announces repositories that just finished indexing, and tells the shell. */
  const apply = useCallback((next: WikiAdminStatus, announce = true, edited?: WikiAdminNamespace) => {
    ++readGeneration.current;
    const previous = latest.current;
    latest.current = next;
    // The panel may have closed while the host was committing a save or removal.
    if (previous) notifyWikiChanges(previous, next, edited);
    if (!alive.current) return;
    setStatus(next);
    setLoad('ready');
    if (!previous) return;
    if (previous.revision !== next.revision) {
      setSelection(undefined);
      setConfirm(undefined);
    }
    for (const source of next.sources) {
      const before = previous.sources.find(item => item.namespace === source.namespace)?.state;
      if (!announce || before !== 'indexing' || source.state === 'indexing') continue;
      const name = WIKI_NAMES[source.namespace];
      if (source.state === 'ready') { flash(source.namespace); toast.success(`${name} reindexed`); }
      else {
        const detail = 'The index could not be completed. Check the repository, then reindex.';
        fail(source.namespace, { title: `Couldn't finish indexing ${name}`, detail, tone: 'danger' });
        toast.error(`Couldn't finish indexing ${name}`, { description: detail });
      }
    }
  }, [flash, fail, toast]);

  const refresh = useCallback(async () => {
    if (!admin) return;
    const current = ++readGeneration.current;
    if (!latest.current) setLoad('loading');
    const result = await readStatus(() => admin.call('status', {}));
    if (!alive.current || current !== readGeneration.current) return;
    if (result?.ok) apply(result.value);
    else setLoad('failed');
  }, [admin, apply]);
  useEffect(() => { void refresh(); }, [refresh]);

  // While any repository is indexing, read the status every two seconds: until none is, the page closes, or two minutes pass.
  const indexing = status?.sources.some(source => source.state === 'indexing') ?? false;
  useEffect(() => {
    if (!admin || !indexing || load === 'failed') return;
    setStalled(false);
    let live = true, reading = false;
    const timer = window.setInterval(() => {
      if (reading) return;
      reading = true;
      void refresh().finally(() => { reading = false; });
    }, POLL_MS);
    const stop = window.setTimeout(() => { window.clearInterval(timer); if (live) setStalled(true); }, POLL_LIMIT_MS);
    return () => { live = false; window.clearInterval(timer); window.clearTimeout(stop); };
  }, [admin, indexing, refresh, pollRun, load]);

  const recheck = (): Promise<boolean> => actions.run({
    id: 'recheck', row: 'panel', lost: "Couldn't recheck the Local Wiki", check: () => { void recheck(); },
    work: async () => {
      if (!admin) return { ok: false, title: "Couldn't recheck the Local Wiki", detail: UNAVAILABLE_WINDOW };
      ++readGeneration.current;
      const result = await readStatus(() => admin.call('recheck', {}));
      if (!result?.ok) {
        setLoad('failed');
        return { ok: false, title: "Couldn't recheck the Local Wiki", detail: 'Check the repository settings again before making changes.', check: () => { actions.dismiss('panel'); void refresh(); } };
      }
      apply(result.value, false); setStalled(false); setPollRun(value => value + 1);
      if (result.value.sources.some(source => source.state === 'indexing')) return { ok: true };
      if (result.value.sources.some(source => source.state !== 'ready' && source.state !== 'not-configured')) {
        return { ok: false, title: 'Local Wiki needs attention', detail: 'Check the repository status below.' };
      }
      return { ok: true, toast: { title: 'Local Wiki rechecked' } };
    },
  });
  const importProfile = (expected?: WikiAdminNamespace) => actions.run({
    id: 'import', row: 'panel', lost: "Couldn't import the source profile",
    work: async () => {
      if (!admin) return { ok: false, title: "Couldn't import the source profile", detail: UNAVAILABLE_WINDOW };
      const result = await admin.call('importProfile', {});
      if (!result.ok) return refused(result.kind, 'import the source profile', () => { void refresh(); });
      if (result.value && expected && expected !== result.value.namespace) {
        setSelection(undefined);
        return { ok: false, title: `This profile is for ${WIKI_NAMES[result.value.namespace]}`, detail: `Import a profile for ${WIKI_NAMES[expected]} or use the other repository’s setup button.` };
      }
      if (result.value) { setConfirm(undefined); setSelection(result.value); }
      return { ok: true };
    },
  });
  const chooseRepository = (namespace: WikiAdminNamespace, token?: string) => actions.run({
    id: `choose:${namespace}`, row: namespace, lost: `Couldn't choose a repository for ${WIKI_NAMES[namespace]}`,
    work: async () => {
      if (!admin) return { ok: false, title: "Couldn't choose a repository", detail: UNAVAILABLE_WINDOW };
      const result = await admin.call('chooseRepository', token ? { namespace, token } : { namespace })
        .catch(() => { setSelection(undefined); return undefined; });
      if (!result) return { ok: false, title: "Couldn't confirm the repository selection", detail: 'Choose the repository again before saving.' };
      if (!result.ok) { setSelection(undefined); return refused(result.kind, `choose a repository for ${WIKI_NAMES[namespace]}`, () => { void refresh(); }); }
      if (result.value) { setConfirm(undefined); setSelection(result.value); }
      return { ok: true };
    },
  });
  const saveSource = (chosen: WikiSelection) => actions.run({
    id: `save:${chosen.namespace}`, row: chosen.namespace, lost: `Couldn't confirm ${WIKI_NAMES[chosen.namespace]} was saved`, check: () => { void recheck(); },
    work: async () => {
      if (!admin || !status) return { ok: false, title: `Couldn't save ${WIKI_NAMES[chosen.namespace]}`, detail: UNAVAILABLE_WINDOW };
      // The host consumes the selection even when a save is refused or its reply is lost.
      const result = await admin.call('saveSource', { expectedRevision: status.revision, token: chosen.token })
        .finally(() => setSelection(undefined));
      if (!result.ok) return refused(result.kind, `save ${WIKI_NAMES[chosen.namespace]}`, () => { void recheck(); });
      apply(result.value, false, chosen.namespace); setStalled(false); setPollRun(value => value + 1);
      const state = result.value.sources.find(source => source.namespace === chosen.namespace)?.state;
      return { ok: true, toast: { title: `${WIKI_NAMES[chosen.namespace]} saved`, ...(state === 'indexing' ? { meta: 'Indexing now' } : {}) } };
    },
  });
  const removeSource = (namespace: WikiAdminNamespace) => actions.run({
    id: `remove:${namespace}`, row: namespace, lost: `Couldn't confirm ${WIKI_NAMES[namespace]} was removed`, check: () => { void recheck(); },
    work: async () => {
      if (!admin || !status) return { ok: false, title: `Couldn't remove ${WIKI_NAMES[namespace]}`, detail: UNAVAILABLE_WINDOW };
      const result = await admin.call('removeSource', { namespace, expectedRevision: status.revision, confirmed: true });
      setConfirm(undefined); setSelection(undefined);
      if (!result.ok) return refused(result.kind, `remove ${WIKI_NAMES[namespace]}`, () => { void recheck(); });
      apply(result.value, false, namespace);
      return { ok: true, toast: { title: `${WIKI_NAMES[namespace]} removed`, description: 'Repository files remain on disk.' } };
    },
  });
  const reindex = (namespace: WikiAdminNamespace) => actions.run({
    id: `reindex:${namespace}`, row: namespace, lost: `Couldn't confirm ${WIKI_NAMES[namespace]} started indexing`, check: () => { void recheck(); },
    work: async () => {
      if (!admin) return { ok: false, title: `Couldn't reindex ${WIKI_NAMES[namespace]}`, detail: UNAVAILABLE_WINDOW };
      const result = await admin.call('reindex', { namespace });
      if (!result.ok) return refused(result.kind, `reindex ${WIKI_NAMES[namespace]}`, () => { void recheck(); });
      apply(result.value, false); setStalled(false); setPollRun(value => value + 1);
      const state = result.value.sources.find(source => source.namespace === namespace)?.state;
      if (state === 'indexing') return { ok: true };
      if (state === 'ready') return { ok: true, toast: { title: `${WIKI_NAMES[namespace]} reindexed` } };
      return { ok: false, title: `Couldn't reindex ${WIKI_NAMES[namespace]}`, detail: 'The index could not be rebuilt. Check the repository, then try again.', retry: true };
    },
  });

  const reasonFor = (id: string) => !admin ? UNAVAILABLE_WINDOW
    : load === 'loading' ? 'Reading the Wiki settings…'
    : load === 'failed' && id !== 'recheck' ? 'Read the current Wiki settings first.' : actions.blocked(id);
  const closeSelection = (namespace: WikiAdminNamespace) => {
    setSelection(undefined); setConfirm(undefined);
    focusSettingsRow(`wiki-${namespace}`);
  };
  const sources = status?.sources ?? (admin ? [] : WIKI_NAMESPACES.map(namespace => ({ namespace, state: 'source-unavailable' as const })));
  const nothingSetUp = Boolean(status) && status!.sources.every(source => source.state === 'not-configured');
  const importButton = <ActionButton size="sm" variant={nothingSetUp ? 'primary' : 'secondary'} busy={actions.pendingId === 'import'} busyLabel="Importing" reason={reasonFor('import')} onClick={() => void importProfile()}>Import source profile…</ActionButton>;
  const recheckWorking = actions.pendingId === 'recheck';

  return <>
    <SettingsHeading id={headingId} title="Local Wiki" actions={<>
      {!nothingSetUp && importButton}
      <ActionButton size="sm" working={recheckWorking} reason={reasonFor('recheck')} onClick={() => void recheck()} aria-label="Recheck Local Wiki sources"><RotateLabel busy={recheckWorking} label="Recheck" busyLabel="Rechecking" /></ActionButton>
    </>}>Search local bare Git repositories. Recheck reads the saved setup and refreshes each index.</SettingsHeading>

    <Presence show={!admin} motion="collapse" initial={false}><InlineNotice variant="bar" tone="warning" live="off" title={UNAVAILABLE_WINDOW} /></Presence>
    <FailureNotice failure={actions.failures.panel} onDismiss={() => actions.dismiss('panel')} />

    <div id="settings-wiki" className={selected ? 'settings-wiki is-target' : 'settings-wiki'} role="group" aria-label="Local Wiki repositories" aria-busy={load === 'loading' || undefined} tabIndex={-1}>
    {admin && load === 'failed' && !status ? <StateView state="unavailable" title="Local Wiki settings are unavailable" description="HQ could not read the Wiki configuration. Nothing was changed."
      action={{ label: 'Try again', onAction: () => void refresh() }} /> : <>
      {load === 'failed' && !actions.failures.panel && <InlineNotice variant="bar" tone="warning" title="Wiki status is out of date"
        actions={[{ label: 'Try again', onAction: () => void refresh() }]}>Showing the last known repository settings.</InlineNotice>}
      {admin && nothingSetUp && <Panel className="settings-guide" role="group" aria-label="Set up Local Wiki">
        <div className="settings-guide-body">
          <h3>Set up your first repository</h3>
          <ol>
            <li><b>Import a source profile.</b> Choose the Wiki JSON file for BusinessLessons or App Development.</li>
            <li><b>Check the selected folder.</b> If the profile points elsewhere, choose the matching bare Git repository on this device.</li>
            <li><b>Save the source.</b> When the index is ready, return to Wiki to search it.</li>
          </ol>
          <div className="settings-form-actions">{importButton}</div>
        </div>
      </Panel>}
      <Panel busy={load === 'loading'}>
        {load === 'loading' ? [0, 1].map(index => <Row key={index} title={<Skeleton width="140px" />} description={<Skeleton width="50%" />} status={<Skeleton width="72px" />} />)
          : sources.map(source => {
            const namespace = source.namespace, name = WIKI_NAMES[namespace];
            const pendingHere = actions.pendingId?.endsWith(`:${namespace}`) ? actions.pendingId.split(':')[0] : undefined;
            const chip = load === 'failed' ? { tone: 'unknown' as const, label: 'Last known', detail: wikiRowChip(source.state).label }
              : pendingHere === 'reindex' ? { tone: 'neutral' as const, label: 'Reindexing', busy: true }
              : pendingHere === 'remove' ? { tone: 'neutral' as const, label: 'Removing', busy: true } : wikiRowChip(source.state);
            const configured = source.state !== 'not-configured' && admin;
            const chosen = selection?.namespace === namespace ? selection : undefined;
            const kept = chosen ?? (lastSelection.current?.namespace === namespace ? lastSelection.current : undefined);
            return <Row key={namespace} id={`wiki-${namespace}`} icon="wiki" flash={actions.flashes[namespace] ?? 0}
              title={<>{name} <span className="settings-row-id">{namespace}</span></>}
              description={load === 'failed' ? 'Read the current settings to check this repository.' : admin ? wikiRowDetail(source.state) : 'Native management is needed to read this repository.'}
              status={load === 'ready' && stalled && source.state === 'indexing' && !pendingHere
                ? <StatusIndicator tone="unknown" label="Still indexing" detail="not updating" live={false} action={{ label: 'Check', onAction: () => void recheck() }} />
                : <ChipStatus chip={chip} />}
              control={configured || !admin ? <>
                <ActionButton size="sm" working={pendingHere === 'reindex'} reason={reasonFor(`reindex:${namespace}`) ?? (source.state === 'indexing' ? 'Indexing is already in progress.' : null)} aria-label={`Reindex ${name}`} onClick={() => void reindex(namespace)}><RotateLabel busy={pendingHere === 'reindex'} label="Reindex" busyLabel="Reindexing" /></ActionButton>
                <ActionButton size="sm" variant="ghost" reason={reasonFor(`choose:${namespace}`)} aria-label={`Change repository for ${name}`} onClick={() => void chooseRepository(namespace)}>Change repository…</ActionButton>
                <ActionButton size="sm" variant="ghost" aria-expanded={confirm === namespace} reason={reasonFor(`remove:${namespace}`)} aria-label={`Remove ${name}…`} onClick={() => { setSelection(undefined); setConfirm(value => value === namespace ? undefined : namespace); }}>Remove…</ActionButton>
              </> : <ActionButton size="sm" reason={reasonFor('import')} aria-label={`Set up ${name}`} onClick={() => void importProfile(namespace)}>Set up…</ActionButton>}>
              <FailureNotice failure={actions.failures[namespace]} onDismiss={() => actions.dismiss(namespace)} />
              <Disclosure open={Boolean(chosen)} id={`wiki-selection-${namespace}`} label={`Selected repository for ${name}`}>
                {kept && <div className="settings-form" onKeyDown={closeOnEscape(() => closeSelection(namespace))}>
                  <p className="settings-selection"><Icon name="projects" />Selected {name}: {kept.label}</p>
                  <p>Save to index this repository, or choose a different folder before saving.</p>
                  <div className="settings-form-actions">
                    <ActionButton size="sm" variant="primary" busy={actions.pendingId === `save:${namespace}`} busyLabel="Saving" reason={reasonFor(`save:${namespace}`)} onClick={() => void saveSource(kept)}>Save source</ActionButton>
                    <ActionButton size="sm" busy={actions.pendingId === `choose:${namespace}`} busyLabel="Choosing" reason={reasonFor(`choose:${namespace}`)} onClick={() => void chooseRepository(namespace, kept.token)}>Choose repository…</ActionButton>
                    <Button size="sm" variant="ghost" onClick={() => closeSelection(namespace)}>Cancel</Button>
                  </div>
                </div>}
              </Disclosure>
              <Disclosure open={confirm === namespace} id={`wiki-confirm-${namespace}`} label={`Confirm removal of ${name}`}>
                <div className="settings-form" onKeyDown={closeOnEscape(() => closeSelection(namespace))}>
                  <p className="settings-confirm">Remove {name} from HQ? Repository files remain on disk.</p>
                  <div className="settings-form-actions">
                    <ActionButton size="sm" variant="danger" busy={actions.pendingId === `remove:${namespace}`} busyLabel="Removing" reason={reasonFor(`remove:${namespace}`)} onClick={() => void removeSource(namespace)}>Remove source</ActionButton>
                    <Button size="sm" variant="ghost" onClick={() => closeSelection(namespace)}>Cancel</Button>
                  </div>
                </div>
              </Disclosure>
            </Row>;
          })}
      </Panel>
    </>}
    </div>
    <p className="settings-footnote">Profiles specify the remote, branch and field mappings. HQ checks the repository when you save. Folder paths stay on this device.</p>
  </>;
}
