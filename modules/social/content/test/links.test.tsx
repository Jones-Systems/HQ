import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { ReferenceEnvelope } from '@hq/contracts';
import type { ReferencePort } from '@hq/ui';
import {
  createFixtureWorkspace, draftFields, FIXTURE_IDS, PortFailure, recordCalls, resetSocialSessions, sameStoredFields, socialSession,
  FEATURE_HQ_BRAND_PROJECT, FEATURE_HQ_REQUEST_ID, FEATURE_HQ_REFERENCES,
} from '../../core';
import { createSocialReferenceProvider } from '../../references';
import { SocialContent } from '../SocialContent';
import { addDraftLink, referenceSavePort, saveDraftLinks, UNSAVED_LINKS } from '../links';
import { reconcileUnknownSave } from '../actions';
import { SocialDomain } from '../../nav';

afterEach(() => { cleanup(); resetSocialSessions(); });
const projectId = 'fixture-project';
const source = FIXTURE_IDS.autumnBlend;
const envelope: ReferenceEnvelope = { version: 1, domain: 'social', projectId, kind: 'draft',
  entityId: FIXTURE_IDS.slowerRhythm, title: 'Notes on a slower posting rhythm',
  returnDestination: { domain: 'social', destination: 'library' }, sourceRevision: '1' };

function setup(features?: string[], draftId = source) {
  const fixture = createFixtureWorkspace({ ...(features ? { features } : {}) });
  const recorded = recordCalls(fixture.port);
  const provider = createSocialReferenceProvider(recorded.port, projectId);
  const references: ReferencePort = { find: provider.find, resolve: provider.resolve, open: vi.fn() };
  const navigate = vi.fn();
  const props = { projectId, port: recorded.port, references, destination: `library/${draftId}`, navigate };
  return { ...fixture, recorded, references, navigate, props, session: socialSession(projectId) };
}

const linksRegion = () => document.querySelector<HTMLElement>('section[aria-label="Draft links"]')!;
const findLinksRegion = () => waitFor(() => {
  const el = linksRegion();
  if (!el) throw new Error('Draft links not ready');
  return el;
});
const linksScope = () => within(linksRegion());

/** Pasting a serialized reference is a developer tool, so it lives behind Advanced, closed until opened. */
function openAdvanced() {
  const toggle = linksScope().getByRole('button', { name: 'Advanced' });
  if (toggle.getAttribute('aria-expanded') !== 'true') fireEvent.click(toggle);
}

function paste() {
  openAdvanced();
  fireEvent.change(linksScope().getByLabelText('Serialized HQ reference'), { target: { value: JSON.stringify(envelope) } });
  fireEvent.click(linksScope().getByRole('button', { name: 'Add reference' }));
}

describe('Social draft references', () => {
  it('searches, links with a versioned save, opens, remounts with source state, unlinks and undoes without execution', async () => {
    const s = setup();
    const view = render(<SocialContent {...s.props} />);
    await findLinksRegion();
    s.recorded.clear();
    fireEvent.click(linksScope().getByRole('button', { name: 'Link to…' }));
    const picker = await waitFor(() => {
      const dialogs = [...document.querySelectorAll<HTMLElement>('dialog, [role="dialog"]')].filter((el) => !el.closest('[aria-hidden="true"], [inert]'));
      if (dialogs.length !== 1) throw new Error(`Expected 1 open dialog, found ${dialogs.length}`);
      return within(dialogs[0]!.parentElement!).getByRole('dialog');
    });
    const opt = await within(picker).findByRole('option', { name: /Notes on a slower posting rhythm/ });
    fireEvent.click(opt);
    await waitFor(() => linksScope().getByRole('button', { name: 'Undo' }));
    expect(s.controls.inspect().content.find((draft) => draft.id === source)).toMatchObject({ version: 4, links: [expect.objectContaining({ entityId: envelope.entityId })] });
    await waitFor(() => expect((linksScope().getByRole('button', { name: `Open ${envelope.title}` }) as HTMLButtonElement).disabled).toBe(false));
    fireEvent.click(linksScope().getByRole('button', { name: `Open ${envelope.title}` }));
    expect(s.references.open).toHaveBeenCalledWith(expect.objectContaining({ entityId: envelope.entityId }), {
      label: 'Autumn blend tasting notes', to: { domain: 'social', destination: `library/${source}` },
    });
    expect(s.navigate).not.toHaveBeenCalled();
    view.unmount();
    render(<SocialContent {...s.props} />);
    await findLinksRegion();
    const unlinkBtn = await waitFor(() => linksScope().getByRole('button', { name: `Unlink ${envelope.title}` }));
    fireEvent.click(unlinkBtn);
    await waitFor(() => linksScope().getByRole('button', { name: 'Undo' }));
    expect(s.controls.inspect().content.find((draft) => draft.id === source)?.links).toEqual([]);
    fireEvent.click(linksScope().getByRole('button', { name: 'Undo' }));
    await waitFor(() => expect(s.controls.inspect().content.find((draft) => draft.id === source)?.links).toHaveLength(1));
    expect(s.recorded.calls().filter((call) => call.method === 'saveDraft').map((call) => (call.args[0] as { version: number }).version)).toEqual([3, 4, 5]);
    expect(s.recorded.callsOf('execution')).toEqual([]);
  });

  it('keeps unsupported proposed links across save attempts and remount, sending none to the port', async () => {
    const s = setup([]);
    const stored = s.controls.inspect().content.find((draft) => draft.id === source)!;
    s.session.openEditor(source, stored, { ...stored, links: [envelope] });
    const view = render(<SocialContent {...s.props} />);
    await screen.findByText(UNSAVED_LINKS);
    fireEvent.click(screen.getByRole('button', { name: 'Save draft' }));
    expect(await screen.findByRole('alert')).toHaveProperty('textContent', expect.stringContaining('cannot save links yet'));
    expect(s.recorded.calls().filter((call) => call.method === 'saveDraft')).toEqual([]);
    expect(s.session.getState().editors[source]?.fields.links).toEqual([envelope]);
    expect((screen.getByRole('button', { name: 'Link to…' }) as HTMLButtonElement).disabled).toBe(true);
    view.unmount();
    render(<SocialContent {...s.props} />);
    expect(await screen.findByText(UNSAVED_LINKS)).toBeTruthy();
    expect(screen.getByText(envelope.title, { selector: '.soc-link-title' })).toBeTruthy();
    expect(s.recorded.callsOf('execution')).toEqual([]);
  });

  it('rejects duplicates, the 31st link, invalid drops and foreign projects without a save', async () => {
    expect(() => addDraftLink([envelope], { ...envelope, title: 'Renamed' }, projectId)).toThrow('Already linked');
    const full = Array.from({ length: 30 }, (_, i) => ({ ...envelope, entityId: `fictional-${i}` }));
    expect(() => addDraftLink(full, envelope, projectId)).toThrow('30-link');
    expect(() => addDraftLink([], { ...envelope, projectId: 'other' }, projectId)).toThrow('read-only');
    const s = setup();
    render(<SocialContent {...s.props} />);
    const section = await findLinksRegion();
    fireEvent.drop(section, { dataTransfer: { getData: () => 'invalid' } });
    expect(await linksScope().findByRole('alert')).toHaveProperty('textContent', 'Paste or drop a valid serialized HQ reference.');
    expect(s.recorded.calls().filter((call) => call.method === 'saveDraft')).toEqual([]);
    expect(s.recorded.callsOf('execution')).toEqual([]);
  });

  it('adds a dropped envelope once, allows Undo, and retains a conflicting proposed link', async () => {
    const s = setup();
    render(<SocialContent {...s.props} />);
    const section = await findLinksRegion();
    fireEvent.drop(section, { dataTransfer: { getData: () => JSON.stringify(envelope) } });
    fireEvent.drop(section, { dataTransfer: { getData: () => JSON.stringify(envelope) } });
    await waitFor(() => linksScope().getByRole('button', { name: 'Undo' }));
    expect(s.recorded.calls().filter((call) => call.method === 'saveDraft')).toHaveLength(1);
    fireEvent.click(linksScope().getByRole('button', { name: 'Undo' }));
    await waitFor(() => expect(s.controls.inspect().content.find((draft) => draft.id === source)?.links).toEqual([]));
    s.controls.editElsewhere(source, { title: 'Someone else' });
    paste();
    expect(await screen.findByText('Changed elsewhere.')).toBeTruthy();
    expect(s.session.getState().editors[source]?.fields.links).toEqual([envelope]);
    expect(s.controls.inspect().content.find((draft) => draft.id === source)?.links).toEqual([]);
    expect(s.recorded.callsOf('execution')).toEqual([]);
  });

  it('updates snapshots only explicitly and saves the inverse with Undo', async () => {
    const s = setup();
    render(<SocialContent {...s.props} />);
    await findLinksRegion();
    paste();
    await waitFor(() => linksScope().getByRole('button', { name: 'Undo' }));
    s.controls.editElsewhere(envelope.entityId, { title: 'New target title' });
    s.recorded.clear();
    fireEvent.click(linksScope().getByRole('button', { name: 'Check references' }));
    await linksScope().findByText(/Latest title: New target title/);
    expect(s.controls.inspect().content.find((draft) => draft.id === source)?.links?.[0]?.title).toBe(envelope.title);
    expect(s.recorded.calls().filter((call) => call.method === 'saveDraft')).toEqual([]);
    await waitFor(() => expect((linksScope().getByRole('button', { name: `Update title ${envelope.title}` }) as HTMLButtonElement).disabled).toBe(false));
    fireEvent.click(linksScope().getByRole('button', { name: `Update title ${envelope.title}` }));
    await waitFor(() => linksScope().getByRole('button', { name: 'Undo' }));
    expect(s.controls.inspect().content.find((draft) => draft.id === source)?.links?.[0]).toMatchObject({ title: 'New target title', sourceRevision: '2' });
    fireEvent.click(linksScope().getByRole('button', { name: 'Undo' }));
    await waitFor(() => expect(s.controls.inspect().content.find((draft) => draft.id === source)?.links).toEqual([envelope]));
    expect(s.recorded.callsOf('execution')).toEqual([]);
  });

  it('does not navigate or mutate a foreign project reference or draft', async () => {
    const s = setup(['hq-references-v1', FEATURE_HQ_BRAND_PROJECT], FIXTURE_IDS.openDay);
    render(<SocialContent {...s.props} />);
    await screen.findByText('Another project: this draft is read-only. The project has not changed.');
    expect((screen.getByRole('button', { name: 'Save draft' }) as HTMLButtonElement).disabled).toBe(true);
    expect((screen.getByRole('button', { name: 'Link to…' }) as HTMLButtonElement).disabled).toBe(true);
    fireEvent.drop(screen.getByRole('region', { name: 'Draft links' }), { dataTransfer: { getData: () => JSON.stringify(envelope) } });
    expect(s.recorded.calls().filter((call) => call.method === 'saveDraft')).toEqual([]);
    expect(s.navigate).not.toHaveBeenCalled();
    expect(s.recorded.callsOf('execution')).toEqual([]);
  });

  it('reconciles unknown link saves by exact links as well as text, without retrying', async () => {
    const s = setup();
    await s.session.load(s.recorded.port);
    const draft = s.controls.inspect().content.find((item) => item.id === source)!;
    s.session.openEditor(source, draft);
    s.controls.failNext('saveDraft', { kind: 'unknown', attemptedAt: new Date().toISOString() });
    await expect(saveDraftLinks(s.session, s.recorded.port, source, [envelope])).rejects.toThrow('not confirmed');
    expect(s.session.getState().editors[source]?.fields.links).toEqual([envelope]);
    const fields = s.session.getState().editors[source]!.fields;
    expect(sameStoredFields({ ...draft, version: 4, links: [] }, fields, ['hq-references-v1'])).toBe(false);
    s.controls.editElsewhere(source);
    expect(await reconcileUnknownSave(s.session, s.recorded.port, source)).toEqual({ kind: 'changed' });
    expect(s.recorded.calls().filter((call) => call.method === 'saveDraft')).toHaveLength(1);
    expect(s.recorded.callsOf('execution')).toEqual([]);
  });

  it('renders return context informationally with no return seam or execution', async () => {
    const s = setup();
    render(<SocialDomain context={{ id: projectId, name: 'Fictional project' }} destination="library" navigate={s.navigate}
      port={s.recorded.port} references={s.references} returnContext={{ label: 'Fictional source', to: { domain: 'work', destination: 'list' } }}
      desktop={{ platform: 'browser', versions: { electron: null } }} appearance="light" />);
    await screen.findByText('Reference opened from Fictional source.');
    await act(async () => {});
    expect(s.recorded.callsOf('execution')).toEqual([]);
    expect(s.navigate).not.toHaveBeenCalled();
  });

  it('keeps a proposed link when a claimed successful save omits it, then reconciles the unknown result', async () => {
    const s = setup();
    const port = { ...s.recorded.port, saveDraft: async (request: Parameters<typeof s.recorded.port.saveDraft>[0]) => {
      const saved = await s.recorded.port.saveDraft(request);
      return { ...saved, links: [] };
    } };
    await s.session.load(port);
    s.session.openEditor(source, s.controls.inspect().content.find((draft) => draft.id === source)!);
    await expect(saveDraftLinks(s.session, port, source, [envelope])).rejects.toThrow('not confirmed');
    expect(s.session.getState().editors[source]).toMatchObject({ status: 'error', error: { kind: 'unknown' }, fields: { links: [envelope] } });
    expect(await reconcileUnknownSave(s.session, port, source)).toMatchObject({ kind: 'applied' });
    expect(s.recorded.calls().filter((call) => call.method === 'saveDraft')).toHaveLength(1);
    expect(s.recorded.callsOf('execution')).toEqual([]);
  });

  it('links changed elsewhere on the draft a lost save had made are a conflict, not an endless unknown result', async () => {
    const features = [FEATURE_HQ_REFERENCES, FEATURE_HQ_REQUEST_ID];
    const s = setup(features);
    await s.session.load(s.recorded.port);
    s.session.openEditor('new', null, { title: 'Linked', body: 'First text', brand_id: 'default', channel: 'X', planned_date: '', archived: 0, links: [envelope] });
    const port = referenceSavePort(s.recorded.port, features);
    vi.spyOn(s.recorded.port, 'saveDraft').mockImplementationOnce(async (request) => {
      const made = await s.port.saveDraft(request);
      await s.port.saveDraft({ ...draftFields(made), id: made.id, version: 1, links: [] });
      throw new PortFailure({ kind: 'unknown', attemptedAt: '2026-10-20T12:00:00Z' });
    });
    await s.session.saveEditor(referenceSavePort(s.recorded.port, features), 'new');
    s.session.editDraft('new', { body: 'Newer text' });
    expect(await s.session.saveEditor(port, 'new')).toBeNull();
    expect(Object.values(s.session.getState().editors)).toMatchObject([{ status: 'conflict', fields: { body: 'Newer text' } }]);
    expect(s.controls.inspect().content.filter((draft) => draft.title === 'Linked')).toMatchObject([{ body: 'First text', links: [], version: 2 }]);
  });

  it('links changed since a lost save end up on the one draft it had made', async () => {
    const features = [FEATURE_HQ_REFERENCES, FEATURE_HQ_REQUEST_ID];
    const s = setup(features);
    await s.session.load(s.recorded.port);
    s.session.openEditor('new', null, { title: 'Linked', body: 'Text', brand_id: 'default', channel: 'X', planned_date: '', archived: 0, links: [envelope] });
    vi.spyOn(s.recorded.port, 'saveDraft').mockImplementationOnce(async (request) => {
      await s.port.saveDraft(request);
      throw new PortFailure({ kind: 'unknown', attemptedAt: '2026-10-20T12:00:00Z' });
    });
    await s.session.saveEditor(referenceSavePort(s.recorded.port, features), 'new');
    s.session.editDraft('new', { links: [] });
    expect(await s.session.saveEditor(referenceSavePort(s.recorded.port, features), 'new')).toMatchObject({ links: [], version: 2 });
    expect(s.controls.inspect().content.filter((draft) => draft.title === 'Linked')).toMatchObject([{ links: [], version: 2 }]);
  });

  it('strips even an empty links field when the flag is absent', async () => {
    const s = setup([]);
    const draft = s.controls.inspect().content.find((item) => item.id === source)!;
    await referenceSavePort(s.recorded.port, []).saveDraft({ ...draft, links: [] });
    expect(s.recorded.calls()[0]?.args[0]).not.toHaveProperty('links');
    expect(s.recorded.callsOf('execution')).toEqual([]);
  });

  it('shows a foreign reference read-only, and dragging its readable snapshot makes no calls', async () => {
    const s = setup();
    const draft = s.controls.inspect().content.find((item) => item.id === source)!;
    s.session.openEditor(source, draft, { ...draft, links: [{ ...envelope, projectId: 'elsewhere' }] });
    render(<SocialContent {...s.props} />);
    await screen.findByText('Another project: links are read-only. The project has not changed.');
    expect(screen.queryByRole('button', { name: `Unlink ${envelope.title}` })).toBeNull();
    const open = await screen.findByRole('button', { name: `Open ${envelope.title}` });
    expect((open as HTMLButtonElement).disabled).toBe(true);
    await waitFor(() => expect(s.recorded.calls().every((call) => call.outcome !== 'pending')).toBe(true));
    s.recorded.clear();
    fireEvent.dragStart(screen.getByText(envelope.title, { selector: '.soc-link-title' }));
    fireEvent.dragEnd(screen.getByText(envelope.title, { selector: '.soc-link-title' }));
    fireEvent.click(open);
    expect(s.recorded.calls()).toEqual([]);
    expect(s.references.open).not.toHaveBeenCalled();
    expect(s.navigate).not.toHaveBeenCalled();
  });

  it('shows each link as a title, where it lives and a status in words, with developer text behind a closed Advanced', async () => {
    const s = setup(undefined, FIXTURE_IDS.steepingThread);
    render(<SocialContent {...s.props} />);
    const run = await screen.findByText('Signal inbox · Neighborhood tea', { selector: '.soc-link-title' });
    const row = run.closest('li')!;
    expect(row.querySelector('.soc-link-meta')?.textContent).toBe('Run in Social');
    await waitFor(() => expect(row.querySelector('.hq-status-label')?.textContent ?? '').toMatch(/Up to date|Changed since linked|Not checked yet|Can’t be found|Archived/u));
    const list = row.closest('ul')!;
    expect(list.textContent).not.toMatch(/Serialized|JSON|Snapshot|Not resolved|fixture-item-1/u);

    const toggle = screen.getByRole('button', { name: 'Advanced' });
    expect(toggle.getAttribute('aria-expanded')).toBe('false');
    const field = screen.getByLabelText('Serialized HQ reference');
    expect(field.closest('[hidden]')).not.toBeNull();
    fireEvent.click(toggle);
    expect(toggle.getAttribute('aria-expanded')).toBe('true');
    expect(field.closest('[hidden]')).toBeNull();
    expect(s.recorded.callsOf('execution')).toEqual([]);
  });
});
