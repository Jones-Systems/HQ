// @vitest-environment happy-dom
import { webcrypto } from 'node:crypto';
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { addVersion, addView } from '../../../projects/src/content.ts';
import { projectId, versionId, viewId } from '../../../projects/src/ids.ts';
import type { ReturnedCandidate } from '../../../requests/src/contract.ts';
import { brandId } from '../../../requests/src/validate.ts';
import { ReturnedTab } from '../../sections/requests/ReturnedTab.tsx';
import { SIMULATION_LABEL } from '../../sections/runs/pipeline.ts';
import { createBridgeWorkspaceDocuments } from '../bridge-documents.ts';
import { SAMPLE_TAG } from '../labels.ts';
import { ReturnedComparisonProvider, returnedVersions } from '../returned-comparison.tsx';
import { createMemoryTransport } from '../sample/memory-transport.ts';
import { createDesignWorkspace } from '../workspace.ts';
import { DesignWorkspaceContext } from '../workspace-context.tsx';
import { alpha, beta, dataUrl } from './content-fixtures.ts';
import { buildPng } from './imports-bridge-double.ts';

beforeEach(() => {
  vi.stubGlobal('crypto', webcrypto);
  vi.spyOn(HTMLElement.prototype, 'scrollIntoView').mockImplementation(() => {});
});
afterEach(() => { cleanup(); vi.restoreAllMocks(); vi.unstubAllGlobals(); });

async function fixture(sample = false) {
  const memory = createMemoryTransport();
  const records = createBridgeWorkspaceDocuments(memory.transport);
  const workspace = createDesignWorkspace(records, {}, sample ? { storageTag: SAMPLE_TAG } : {});
  const { repository } = await workspace.contentFor(alpha);
  const view = viewId('checkout');
  const original = buildPng({ width: 64, height: 80, seed: 3 });
  const changed = buildPng({ width: 64, height: 80, seed: 4 });
  const first = await records.putBlob(original);
  const second = await records.putBlob(changed);
  const missing = `sha256:${'c'.repeat(64)}`;
  await repository.update(projectId(alpha.id), (content, now) => {
    const start = addView(content, { id: view, kind: 'screen', title: 'Checkout' }, now);
    return ([['original', first.digest], ['changed', second.digest], ['unreadable', missing], ['newer', first.digest]] as const)
      .reduce((previous, [id, captureDigest]) => addVersion(previous, {
        id: versionId(id), viewId: view, label: 'Receipt', origin: sample ? 'synthetic-fixture' : 'owner-created',
        capture: { route: '/receipt', viewport: { w: 64, h: 80, dpr: 1 }, sourceRevision: `rev-${id}`, captureDigest },
      }, now), start);
  });
  workspace.contentEvents.notify(alpha.id);
  const session = await workspace.closure.requests.create({ title: 'Space the lines', sources: [{
    projectId: brandId(alpha.id), viewId: view, versionId: brandId('original'), sourceRevision: 'rev-original',
  }] });
  session.edit({ type: 'set-intent', intent: 'Add spacing.' });
  session.edit({ type: 'add-evidence', evidence: { evidenceId: brandId('image'), label: 'Receipt', kind: 'capture',
    digest: first.digest, versionId: brandId('original') } });
  const packet = await session.freeze();
  if (!packet) throw new Error('Expected a frozen packet');
  const bound: ReturnedCandidate = {
    candidateId: brandId('linked'), packet: { packetId: packet.packetId, authoringDigest: packet.authoringDigest },
    baselineVersionId: brandId('original'), candidateVersionId: brandId('changed'), observedStatus: 'Reported',
    observedAt: '2026-01-02T00:00:00Z', claims: [], evidence: [],
  };
  const navigate = vi.fn();
  const mount = (project = alpha) => render(<DesignWorkspaceContext.Provider value={workspace}>
    <ReturnedComparisonProvider project={project} revision={workspace.contentEvents.revision(project.id)}>
      <ReturnedTab sessions={[session]} preferRequestId={session.state.requestId} simulationLabel={SIMULATION_LABEL}
        compareSlot={workspace.closure.requests.compareSlot} onOpenDraft={navigate} onOpenRuns={navigate} onBack={navigate} />
    </ReturnedComparisonProvider>
  </DesignWorkspaceContext.Provider>);
  return { workspace, memory, session, packet, bound, mount, navigate, original, changed };
}

it('uses the exact linked pair and frozen packet even with a later packet, identical labels and a newer saved version', async () => {
  const { workspace, session, bound, mount, original, changed, memory, navigate } = await fixture();
  session.edit({ type: 'set-title', title: 'Later packet' });
  const later = await session.freeze();
  if (!later) throw new Error('Expected a second packet');
  await session.refreshReturns({ list: async () => [bound] });
  const layout = await workspace.compareFor(alpha);
  const snapshot = layout.getSnapshot();
  const writes = memory.writes();
  mount();
  const button = await screen.findByRole('button', { name: 'Compare with original' });
  expect(screen.queryByLabelText('Saved version to compare')).toBeNull();
  expect(memory.calls).not.toContain('blob.get');
  fireEvent.click(button);
  const dialog = within(screen.getByRole('dialog', { name: 'Compare · Packet #1' }));
  expect(dialog.getByText('Space the lines')).toBeTruthy();
  expect((await dialog.findByRole('img')).getAttribute('src')).toBe(dataUrl(original));
  fireEvent.click(dialog.getByRole('button', { name: 'After candidate' }));
  expect(dialog.getByRole('img').getAttribute('src')).toBe(dataUrl(changed));
  expect(memory.writes()).toBe(writes);
  await act(async () => {
    expect(await session.reportReturn({ packetId: later.packetId, claims: ['Another return'] })).toBeTruthy();
  });
  const afterArrival = memory.writes();
  expect(dialog.getByRole('img').getAttribute('src')).toBe(dataUrl(changed));
  fireEvent.keyDown(dialog.getByRole('button', { name: 'Back to return' }), { key: 'Escape' });
  expect(screen.queryByRole('dialog')).toBeNull();
  expect(document.querySelector('.hqr-returned-row[aria-current="true"]')?.getAttribute('data-hq-motion-key')).toBe(bound.candidateId);
  expect(layout.getSnapshot()).toBe(snapshot);
  expect(memory.writes()).toBe(afterArrival);
  expect(navigate).not.toHaveBeenCalled();
});

it('never reads another project to offer a comparison', async () => {
  const { session, bound, mount, workspace } = await fixture();
  await session.refreshReturns({ list: async () => [bound] });
  const read = vi.spyOn(workspace, 'readContent');
  mount(beta);
  expect(screen.getByText('This packet belongs to a different project.')).toBeTruthy();
  expect(screen.queryByRole('button', { name: 'Compare with original' })).toBeNull();
  expect(read).not.toHaveBeenCalled();
});

it('requires an explicit local choice and keeps that return, its judgments and its note through comparison', async () => {
  const { workspace, session, packet, memory, mount, navigate, changed } = await fixture(true);
  workspace.activeProject.set(alpha);
  const report = await session.reportReturn({ packetId: packet.packetId, claims: ['Adjusted spacing'] });
  if (!report) throw new Error('Expected a manual return');
  const writes = memory.writes();
  mount();
  const picker = await screen.findByRole<HTMLSelectElement>('combobox', { name: 'Saved version to compare' });
  expect(picker.value).toBe('');
  expect(Array.from(picker.options, item => item.value)).toEqual(['', 'changed', 'unreadable', 'newer']);
  const button = screen.getByRole<HTMLButtonElement>('button', { name: 'Compare with original' });
  expect(button.disabled).toBe(true);
  fireEvent.change(picker, { target: { value: 'changed' } });
  fireEvent.change(screen.getByLabelText('Decision note'), { target: { value: 'Check spacing' } });
  fireEvent.click(screen.getByRole('checkbox', { name: 'Dispute' }));
  expect(memory.calls).not.toContain('blob.get');
  fireEvent.click(button);
  const dialog = within(screen.getByRole('dialog'));
  expect(dialog.getByText(/Fictional sample/)).toBeTruthy();
  expect(dialog.getByText(/Owner-reported/)).toBeTruthy();
  fireEvent.click(await dialog.findByRole('button', { name: 'After candidate' }));
  expect(dialog.getByRole('img').getAttribute('src')).toBe(dataUrl(changed));
  fireEvent.click(dialog.getByRole('button', { name: 'Back to return' }));
  expect(screen.getByDisplayValue('Check spacing')).toBeTruthy();
  expect(screen.getByRole<HTMLInputElement>('checkbox', { name: 'Dispute' }).checked).toBe(true);
  expect(session.state.candidates[0]?.candidateVersionId).toBeNull();
  expect(session.state.reviews).toEqual([]);
  expect(session.state.sends).toEqual([]);
  expect(memory.writes()).toBe(writes);
  expect(navigate).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole('button', { name: 'Defer' }));
  await waitFor(() => expect(session.state.reviews[0]).toMatchObject({
    candidateId: report.candidateId, packet: report.packet, note: 'Check spacing', decision: 'defer',
    judgments: [{ claimId: report.claims[0]!.claimId, judgment: 'disputed' }],
  }));
});

it('refuses mismatched packet, project, source, evidence and unavailable explicit bindings without substituting a choice', async () => {
  const { workspace, packet, bound, session } = await fixture();
  const content = await workspace.readContent(alpha);
  const check = (candidate: ReturnedCandidate, source = packet) =>
    returnedVersions(alpha, session.state.requestId, source, candidate, content);
  expect(returnedVersions(beta, session.state.requestId, packet, bound, content)).toHaveProperty('reason');
  expect(check({ ...bound, packet: { ...bound.packet, authoringDigest: brandId('wrong') } })).toHaveProperty('reason');
  expect(check({ ...bound, baselineVersionId: brandId('newer') })).toHaveProperty('reason');
  expect(check(bound, { ...packet, sources: [{ ...packet.sources[0]!, sourceRevision: 'wrong' }] })).toHaveProperty('reason');
  expect(check(bound, { ...packet, evidence: [{ ...packet.evidence[0]!, digest: 'wrong' }] })).toHaveProperty('reason');
  expect(check({ ...bound, evidence: [{ ...packet.evidence[0]!, versionId: brandId('changed') }] })).toHaveProperty('reason');
  for (const id of ['original', 'elsewhere', 'latest']) {
    expect(check({ ...bound, candidateVersionId: brandId(id) })).toHaveProperty('reason');
  }
});

it('keeps review available when a pinned blob is missing and clears a manual choice on another return', async () => {
  const { session, packet, mount, bound } = await fixture();
  await session.refreshReturns({ list: async () => [{ ...bound, candidateVersionId: 'unreadable' }] });
  mount();
  fireEvent.click(await screen.findByRole('button', { name: 'Compare with original' }));
  await screen.findByText(/Both saved captures must be available/);
  expect(within(screen.getByRole('dialog')).queryByRole('img')).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: 'Back to return' }));
  expect(screen.getByRole('button', { name: 'Defer' })).toBeTruthy();
  for (const claim of ['First owner return', 'Second owner return']) {
    await act(async () => { await session.reportReturn({ packetId: packet.packetId, claims: [claim] }); });
    const row = screen.getByText(claim).closest('li')!;
    fireEvent.click(within(row).getByRole('button', { name: 'Open for review' }));
    const picker = await screen.findByRole<HTMLSelectElement>('combobox', { name: 'Saved version to compare' });
    expect(picker.value).toBe('');
    fireEvent.change(picker, { target: { value: 'changed' } });
  }
});
