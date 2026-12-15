// @vitest-environment happy-dom
import { webcrypto } from 'node:crypto';
import { useState } from 'react';
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import type { ProjectContext } from '@hq/contracts';
import { addVersion, addView } from '../../../projects/src/content.ts';
import { WORKSPACE_NAMESPACE } from '../../../projects/src/contract.ts';
import { projectId, versionId, viewId } from '../../../projects/src/ids.ts';
import { contentKey, ProjectContentRepository } from '../../../projects/src/repository.ts';
import { createDesignComposition } from '../../index.ts';
import { createProjectsStorage } from '../../storage/index.ts';
import { createBridgeWorkspaceDocuments } from '../bridge-documents.ts';
import { createMemoryTransport } from '../sample/memory-transport.ts';
import { registerProject } from '../screen-versions.ts';
import { createDesignWorkspace } from '../workspace.ts';
import { alpha, beta, dataUrl } from './content-fixtures.ts';
import { buildPng } from './imports-bridge-double.ts';

beforeEach(() => {
  vi.stubGlobal('crypto', webcrypto);
  vi.stubGlobal('matchMedia', () => ({ matches: false, addEventListener() {}, removeEventListener() {} }));
  vi.spyOn(HTMLElement.prototype, 'scrollIntoView').mockImplementation(() => {});
});
afterEach(() => {
  cleanup();
  for (const project of [alpha, beta]) window.localStorage.removeItem('hq.design.ui-session.v1:' + project.id);
  window.localStorage.removeItem('hq.design.screen-places.v1');
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

const feedback = 'Give the total more space.';
const statement = 'The total has more space.';
const artifact = 'Receipt layout study';
const pickerName = 'Saved version to compare';
const compareName = 'Compare with original';
const dialogName = 'Compare · Packet #1';

async function fixture() {
  const memory = createMemoryTransport();
  const documents = createBridgeWorkspaceDocuments(memory.transport);
  const reader = createDesignWorkspace(documents).closure;
  const storage = createProjectsStorage(documents);
  const repository = new ProjectContentRepository(storage, reader.requests.clock);
  async function image(seed: number) {
    const bytes = buildPng({ width: 64, height: 80, seed });
    return { bytes, digest: (await documents.putBlob(bytes)).digest };
  }
  const original = await image(1);
  const chosen = await image(2);
  const newest = await image(3);
  const checkout = viewId('checkout');
  async function save(project: ProjectContext, versions: [string, string][]) {
    await registerProject(documents, project.id, project.name);
    return repository.update(projectId(project.id), (content, now) => {
      const start = addView(content, { id: checkout, title: 'Checkout', kind: 'screen' }, now);
      return versions.reduce((previous, [id, captureDigest]) => addVersion(previous, {
        id: versionId(id), viewId: checkout, label: 'Receipt', origin: 'owner-created',
        capture: { route: '/receipt#total', viewport: { w: 64, h: 80, dpr: 1 }, sourceRevision: 'rev-' + id, captureDigest },
      }, now), start);
    });
  }
  const saved = await save(alpha, [['original', original.digest], ['chosen', chosen.digest], ['later', newest.digest]]);
  await save(beta, [['original', newest.digest], ['foreign', chosen.digest]]);

  const call = vi.fn(async () => ({ ok: false, kind: 'unavailable' } as const));
  const copy = vi.fn(async (_text: string) => {});
  async function mount(start: string) {
    const { designDomain: { Component: Design }, designDeactivate } = createDesignComposition({
      documents: createBridgeWorkspaceDocuments(memory.transport), handoff: { call, copy }, sources: { list: async () => [] },
    }, { projectFirst: true });
    function Host({ context }: { context: ProjectContext }) {
      const [destination, navigate] = useState(start);
      return <Design context={context} destination={destination} navigate={navigate} appearance="light"
        desktop={{ platform: 'desktop', versions: { electron: null } }} />;
    }
    let view!: ReturnType<typeof render>;
    await act(async () => {
      view = render(<Host context={alpha} />);
      for (let i = 0; i < 5; i += 1) await new Promise((resolve) => setTimeout(resolve, 0));
    });
    return {
      close() { view.unmount(); designDeactivate(); },
      switchProject(context: ProjectContext) { view.rerender(<Host context={context} />); },
    };
  }
  return { memory, reader, storage, saved, original, chosen, newest, call, copy, mount };
}

async function recordReturn() {
  const f = await fixture();
  const app = await f.mount('review/annotations');
  const versions = await screen.findByRole<HTMLSelectElement>('combobox', { name: 'Annotation version' });
  expect(versions.value).toBe('later');
  await act(async () => {
    fireEvent.change(versions, { target: { value: 'original' } });
    for (let i = 0; i < 4; i += 1) await new Promise((resolve) => setTimeout(resolve, 0));
  });
  await waitFor(() => expect(screen.getByLabelText('Saved capture').querySelector('img')?.getAttribute('src')).toBe(dataUrl(f.original.bytes)));
  const image = screen.getByLabelText('Saved capture').querySelector('img')!;
  expect(screen.getByRole<HTMLSelectElement>('combobox', { name: 'Annotation version' }).value).toBe('original');
  fireEvent.load(image);
  fireEvent.keyDown(screen.getByRole('group', { name: 'Mark capture' }), { key: 'Enter' });
  fireEvent.change(screen.getByLabelText('Note for A'), { target: { value: feedback } });
  await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Create request' })); });
  const open = await screen.findByRole('button', { name: 'Open in Requests' });
  const ids = await f.reader.requests.store.listRequests();
  expect(ids).toHaveLength(1);
  const requestId = ids[0]!;
  const read = () => f.reader.requests.store.open(requestId);
  const initial = await read();
  expect(initial).toMatchObject({ readOnly: null, packets: [], sends: [], handoff: [] });
  const draft = initial.draft;
  if (!draft) throw new Error('The saved feedback request has no draft');
  expect(draft).toMatchObject({
    requestId, sources: [{ projectId: alpha.id, viewId: 'checkout', versionId: 'original', sourceRevision: 'rev-original' }],
    annotations: [{ note: feedback, anchor: { versionId: 'original', captureDigest: f.original.digest,
      target: { kind: 'region', rect: { x: 32, y: 40, width: 0, height: 0 } } } }],
    evidence: [{ kind: 'capture', versionId: 'original', digest: f.original.digest }],
  });
  await act(async () => {
    fireEvent.click(open);
    for (let i = 0; i < 4; i += 1) await new Promise((resolve) => setTimeout(resolve, 0));
  });
  expect((await screen.findByLabelText<HTMLTextAreaElement>('What should change')).value).toBe(draft.intent);
  fireEvent.click(screen.getByRole('button', { name: 'Review handoff' }));
  const handoff = within(await screen.findByRole('dialog', { name: 'Review handoff' }));
  await handoff.findByText(/No verified connection/);
  const text = handoff.getByLabelText<HTMLTextAreaElement>('Text to copy').value;
  expect(text).toContain(feedback);
  expect(text).toContain(`Project ${alpha.id} · View checkout · Version original · Revision rev-original`);
  expect(text).toContain(`Capture ${f.original.digest}`);
  fireEvent.click(handoff.getByRole('button', { name: 'Freeze and copy text' }));
  await handoff.findByText('Copied the review text. Nothing was sent.');
  expect(f.copy.mock.calls).toEqual([[text]]);
  fireEvent.click(handoff.getByRole('button', { name: 'Done' }));
  const frozen = await read();
  expect(frozen).toMatchObject({
    readOnly: null, sends: [], handoff: [], candidates: [],
    packets: [{ projectId: alpha.id, lineage: { requestId, sequence: 1, draft: { draftId: draft.draftId, revision: draft.revision } },
      title: draft.title, intent: draft.intent, sources: draft.sources, annotations: draft.annotations, evidence: draft.evidence,
      destination: { kind: 'unassigned' } }],
  });
  const packet = frozen.packets[0]!;
  expect(screen.getByTitle(packet.authoringDigest)).toBeTruthy();

  // Make the copied packet an explicit choice, distinct from the current head.
  fireEvent.change(screen.getByLabelText('Title'), { target: { value: 'Check the footer next' } });
  fireEvent.click(screen.getByRole('button', { name: 'Freeze request' }));
  await screen.findByText('Superseded');
  fireEvent.click(screen.getByRole('tab', { name: 'Returned (0)' }));
  fireEvent.click(await screen.findByRole('button', { name: 'Record a manual return' }));
  const form = within(screen.getByRole('form', { name: 'Manual return' }));
  expect(form.getAllByRole('radio', { checked: false })).toHaveLength(2);
  fireEvent.click(form.getByRole('radio', { name: /Packet #1.*Version original/ }));
  fireEvent.change(form.getByRole('textbox', { name: /What came back/ }), { target: { value: statement } });
  fireEvent.change(form.getByRole('textbox', { name: /Artifact note/ }), { target: { value: artifact } });
  fireEvent.click(form.getByRole('button', { name: 'Save for packet #1' }));
  const review = await screen.findByRole('button', { name: 'Open for review' });
  const recorded = await read();
  const link = { packetId: packet.packetId, authoringDigest: packet.authoringDigest };
  expect(recorded).toMatchObject({
    packets: [packet, { lineage: { sequence: 2, parent: link } }], sends: [], handoff: [], reviews: [],
    candidates: [{ packet: link, baselineVersionId: 'original', candidateVersionId: null, provenance: { origin: 'owner-reported' },
      claims: [{ text: statement, level: 'agent-reported' }], evidence: [{ kind: 'note', label: artifact }] }],
  });
  const candidate = recorded.candidates[0]!;
  expect(review.closest('li')?.getAttribute('data-hq-motion-key')).toBe(candidate.candidateId);
  fireEvent.click(review);
  const picker = await screen.findByRole<HTMLSelectElement>('combobox', { name: pickerName });
  expect(picker.value).toBe('');
  expect(Array.from(picker.options, option => option.value).sort()).toEqual(['', 'chosen', 'later']);
  const compare = screen.getByRole<HTMLButtonElement>('button', { name: compareName });
  expect(compare.disabled).toBe(true);
  fireEvent.change(picker, { target: { value: 'chosen' } });
  expect(compare.disabled).toBe(false);
  return { ...f, app, requestId, read, recorded, packet, candidate, compare };
}

async function inspectPair(f: Awaited<ReturnType<typeof recordReturn>>) {
  const { packet, candidate, requestId } = f;
  await act(async () => { fireEvent.click(screen.getByRole('button', { name: compareName })); });
  const dialog = within(await screen.findByRole('dialog', { name: dialogName }));
  expect(dialog.getByText(packet.title)).toBeTruthy();
  expect(dialog.getByText(/Owner-reported/)).toBeTruthy();
  expect(dialog.getByText(/The return has no linked version/)).toBeTruthy();
  const summary = dialog.getByText('Frozen packet and return');
  fireEvent.click(summary);
  const details = summary.closest('details')!;
  expect(details.textContent).toContain(`Project ${alpha.id} · Request ${requestId} · Packet ${packet.packetId}`);
  expect(details.querySelector('time')?.getAttribute('datetime')).toBe(packet.frozenAt);
  expect(dialog.getByText(packet.authoringDigest)).toBeTruthy();
  expect(dialog.getByText(`Return ${candidate.candidateId}`)).toBeTruthy();
  expect(dialog.getByText(`Original view checkout · ${f.original.digest}`)).toBeTruthy();
  expect(dialog.getByText(`Comparison view checkout · ${f.chosen.digest}`)).toBeTruthy();
  const before = await dialog.findByRole('img', { name: 'Static capture of baseline · original' });
  expect(before.getAttribute('src')).toBe(dataUrl(f.original.bytes));
  fireEvent.click(dialog.getByRole('button', { name: 'After candidate' }));
  expect(dialog.getByRole('img', { name: 'Static capture of candidate · chosen' }).getAttribute('src')).toBe(dataUrl(f.chosen.bytes));
  fireEvent.click(dialog.getByRole('button', { name: 'Back to return' }));
  expect(screen.queryByRole('dialog')).toBeNull();
}

it('compares the frozen mark with a deliberate saved version and reopens the same reviewed return after restart', async () => {
  const f = await recordReturn();
  const { candidate, requestId } = f;
  const writes = f.memory.writes();
  const note = 'The total still touches the divider.';
  fireEvent.change(screen.getByLabelText('Decision note'), { target: { value: note } });
  fireEvent.click(screen.getByRole('checkbox', { name: 'Dispute' }));
  await inspectPair(f);
  expect(screen.getByLabelText<HTMLTextAreaElement>('Decision note').value).toBe(note);
  expect(screen.getByRole<HTMLInputElement>('checkbox', { name: 'Dispute' }).checked).toBe(true);
  expect(f.memory.writes()).toBe(writes);
  fireEvent.click(screen.getByRole('button', { name: 'Reject' }));
  await screen.findByRole('heading', { name: 'Decision history' });
  f.app.close();

  const restarted = await f.mount('requests/requests');
  fireEvent.click(await screen.findByRole('tab', { name: 'Returned (1)' }));
  const row = within((await screen.findByText(statement)).closest('li')!);
  expect(row.getByText('Rejected')).toBeTruthy();
  fireEvent.click(row.getByRole('button', { name: 'Open' }));
  const review = within(screen.getByRole('region', { name: 'Review returned candidate' }));
  expect(review.getByText(/You disputed this/)).toBeTruthy();
  expect(review.getByRole('list', { name: 'Returned artifacts' }).textContent).toContain(artifact);
  expect(review.getByText(/The total still touches the divider/)).toBeTruthy();
  const picker = await screen.findByRole<HTMLSelectElement>('combobox', { name: pickerName });
  expect(picker.value).toBe('');
  fireEvent.change(picker, { target: { value: 'chosen' } });
  await inspectPair(f);
  restarted.close();
  expect(await f.read()).toMatchObject({
    readOnly: null, packets: f.recorded.packets, candidates: [candidate], sends: [], handoff: [],
    reviews: [{ requestId, candidateId: candidate.candidateId, packet: candidate.packet, decision: 'reject', note,
      judgments: [{ claimId: candidate.claims[0]!.claimId, judgment: 'disputed' }] }],
  });
  expect(await f.reader.outboxStore.list()).toEqual([]);
  expect(f.call.mock.calls).toEqual([['jonesCode.reviewTargets', {}]]);
  expect(f.copy).toHaveBeenCalledTimes(1);
});

it('refuses a changed frozen capture at open and on reload, and isolates a project with the same version ID', async () => {
  const f = await recordReturn();
  // A stale host snapshot keeps the version ID and revision but points to different, readable bytes.
  const { content, revision } = f.saved;
  await f.storage.writeDocument(WORKSPACE_NAMESPACE, contentKey(content.projectId), {
    ...content, versions: content.versions.map(version => version.id === 'original'
      ? { ...version, capture: { ...version.capture, captureDigest: f.newest.digest } } : version),
  }, { expectedRevision: revision });
  const writes = f.memory.writes();
  await act(async () => { fireEvent.click(f.compare); });
  const dialog = within(await screen.findByRole('dialog', { name: dialogName }));
  await dialog.findByText(/Both saved captures must be available and match their digests/);
  expect(dialog.queryByRole('img')).toBeNull();
  f.app.switchProject(beta);
  await screen.findByText('No requests in this project yet.');
  expect(screen.queryByRole('dialog')).toBeNull();
  fireEvent.click(screen.getByRole('tab', { name: 'Returned (0)' }));
  await screen.findByText('Nothing has come back yet');
  expect(screen.queryByText(statement)).toBeNull();
  expect(screen.queryByRole('region', { name: 'Compare saved versions' })).toBeNull();
  expect(screen.getByRole('button', { name: 'Record a manual return' }).getAttribute('aria-disabled')).toBe('true');
  f.app.close();

  const restarted = await f.mount('requests/requests');
  fireEvent.click(await screen.findByRole('button', { name: 'Review returned work' }));
  await screen.findByText('The saved project and the frozen sources for this return do not match.');
  expect(screen.queryByRole('combobox', { name: pickerName })).toBeNull();
  expect(screen.queryByRole('button', { name: compareName })).toBeNull();
  expect(screen.getByRole('region', { name: 'Review returned candidate' }).textContent).toContain(statement);
  restarted.close();
  expect(f.memory.writes()).toBe(writes);
  expect(await f.read()).toMatchObject({ candidates: [f.candidate], reviews: [], sends: [], handoff: [] });
  expect(f.call.mock.calls).toEqual([['jonesCode.reviewTargets', {}]]);
  expect(f.copy).toHaveBeenCalledTimes(1);
});
