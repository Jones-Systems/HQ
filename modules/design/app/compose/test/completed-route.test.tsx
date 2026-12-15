// @vitest-environment happy-dom
import { webcrypto } from 'node:crypto';
import { useState } from 'react';
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { shortDigest } from '../../../connector/src/view-model.ts';
import { createDesignComposition } from '../../index.ts';
import { createBridgeWorkspaceDocuments } from '../bridge-documents.ts';
import { createBridgedWorkspace } from '../bridged-workspace.ts';
import { createClosureWorkspace } from '../closure-workspace.ts';
import { createMemoryTransport } from '../sample/memory-transport.ts';
import { registerProject } from '../screen-versions.ts';
import { routeHost } from './confirmed-route-host.ts';
import { alpha, dataUrl, png, saveVersion } from './content-fixtures.ts';

beforeEach(() => {
  vi.stubGlobal('crypto', webcrypto);
  vi.stubGlobal('matchMedia', () => ({ matches: false, addEventListener() {}, removeEventListener() {} }));
  vi.spyOn(HTMLElement.prototype, 'scrollIntoView').mockImplementation(() => {});
});
afterEach(() => {
  cleanup();
  window.localStorage.removeItem('hq.design.ui-session.v1:' + alpha.id);
  window.localStorage.removeItem('hq.design.screen-places.v1');
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

const feedback = 'Give the checkout total more space.';
const result = 'Added space above the total.';

async function prepareThread() {
  const host = await routeHost('queued-thread');
  const memory = createMemoryTransport();
  const documents = createBridgeWorkspaceDocuments(memory.transport);
  const reader = createClosureWorkspace(documents);
  const workspace = createBridgedWorkspace(documents);
  const fixture = { workspace, contentEvents: workspace.contentEvents };
  await registerProject(documents, alpha.id, alpha.name);
  const bytes = png(1, 32, 64);
  const { digest } = await documents.putBlob(bytes);
  await saveVersion(fixture, alpha, { id: 'cart', digest, sourceRevision: 'cart-r1' });
  const later = await documents.putBlob(png(2, 32, 64));
  await saveVersion(fixture, alpha, { id: 'later', digest: later.digest, sourceRevision: 'cart-r2' });

  async function mount(start: string) {
    const { designDomain: { Component: Design }, designDeactivate } = createDesignComposition({
      ...host.ports, documents: createBridgeWorkspaceDocuments(memory.transport), sources: { list: async () => [] },
    }, { projectFirst: true });
    function App() {
      const [destination, navigate] = useState(start);
      return <Design context={alpha} destination={destination} navigate={navigate} appearance="light"
        desktop={{ platform: 'desktop', versions: { electron: null } }} />;
    }
    let view!: ReturnType<typeof render>;
    await act(async () => {
      view = render(<App />);
      for (let i = 0; i < 5; i += 1) await new Promise((resolve) => setTimeout(resolve, 0));
    });
    return () => { view.unmount(); designDeactivate(); };
  }

  const close = await mount('review/annotations');
  const versions = await screen.findByRole('combobox', { name: 'Annotation version' });
  await act(async () => { fireEvent.change(versions, { target: { value: 'cart' } }); });
  const image = () => screen.getByLabelText('Saved capture').querySelector('img')!;
  await waitFor(() => expect(image().getAttribute('src')).toBe(dataUrl(bytes)));
  fireEvent.load(image());
  fireEvent.keyDown(screen.getByRole('group', { name: 'Mark capture' }), { key: 'Enter' });
  fireEvent.change(screen.getByLabelText('Note for A'), { target: { value: feedback } });
  await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Create request' })); });
  const open = await screen.findByRole('button', { name: 'Open in Requests' });
  const ids = await reader.requests.store.listRequests();
  expect(ids).toHaveLength(1);
  const requestId = ids[0]!;
  const read = () => reader.requests.store.open(requestId);
  const writes = memory.writes();
  await act(async () => { fireEvent.click(open); });
  fireEvent.click(await screen.findByRole('button', { name: 'Review handoff' }));
  const dialog = within(await screen.findByRole('dialog', { name: 'Review handoff' }));
  await dialog.findByRole('option', { name: 'Shop / Checkout' });
  fireEvent.change(dialog.getByRole('combobox', { name: 'Destination' }), { target: { value: host.thread.token } });
  expect(dialog.getByText(host.thread.link)).toBeTruthy();
  const text = dialog.getByLabelText<HTMLTextAreaElement>('Text to copy').value;
  expect(text).toContain(feedback);
  expect(text).toContain('Version cart · Revision cart-r1');
  expect(await read()).toMatchObject({ draft: { destination: { kind: 'unassigned' } }, packets: [], sends: [] });
  expect(memory.writes()).toBe(writes);

  await act(async () => {
    fireEvent.click(dialog.getByRole('button', { name: 'Prepare in Runs' }));
    for (let i = 0; i < 5; i += 1) await new Promise((resolve) => setTimeout(resolve, 0));
  });
  const panel = within(await screen.findByRole('region', { name: 'Send request' }));
  const destinationId = host.thread.delivery.prefix + '00';
  const label = 'Thread · Checkout · Shop · Studio';
  const frozen = await read();
  expect(frozen).toMatchObject({
    packets: [{
      lineage: { requestId, sequence: 1 }, destination: { kind: 'existing-thread', destinationId, label },
      sources: [{ projectId: alpha.id, viewId: 'view-main', versionId: 'cart', sourceRevision: 'cart-r1' }],
      annotations: [{ note: feedback, anchor: { versionId: 'cart', captureDigest: digest } }],
      evidence: [{ kind: 'capture', versionId: 'cart', digest }],
    }], sends: [], handoff: [], candidates: [],
  });
  const packet = frozen.packets[0]!;
  const frozenWrites = memory.writes();
  expect(panel.queryByRole('button', { name: 'Confirm send' })).toBeNull();
  fireEvent.click(panel.getByRole('button', { name: 'Send…' }));
  const confirm = within(panel.getByRole('region', { name: 'Confirm send' }));
  expect(confirm.getByText(label)).toBeTruthy();
  expect(confirm.getByText(`${packet.packetId} · ${shortDigest(packet.authoringDigest)}`)).toBeTruthy();
  expect(host.calls).toEqual([
    ['jonesCode.status', {}], ['jonesCode.reviewTargets', {}],
    ['jonesCode.verifyReviewTarget', { token: host.thread.token }],
    ['jonesCode.verifyReviewTarget', { token: host.thread.token }],
  ]);
  expect(await reader.outboxStore.list()).toEqual([]);
  expect(memory.writes()).toBe(frozenWrites);
  return { host, memory, reader, requestId, read, packet, destinationId, panel, confirm, mount, close };
}

async function receiveReturn() {
  const f = await prepareThread();
  const { host, reader, read, packet, destinationId, panel, confirm } = f;
  const link = { packetId: packet.packetId, authoringDigest: packet.authoringDigest };
  const beforeSend = host.calls.length;
  fireEvent.click(confirm.getByRole('button', { name: 'Confirm send' }));
  await panel.findByRole('heading', { name: 'Queued · Attempt 1' });
  expect(host.submissions).toHaveLength(1);
  const { handoff } = host.submissions[0]!;
  const { dispatchId, attemptId, idempotencyKey } = handoff;
  const receiptId = 'jcs1:synthetic-run';
  const { locator } = host.saved.endpoint;
  expect(handoff).toMatchObject({
    fallback: 'forbidden', packet: { packetId: packet.packetId, packetDigest: packet.authoringDigest },
    destination: { destinationId, ...host.saved.identity, threadRef: host.saved.threadRef, model: host.saved.model },
  });
  expect(handoff.packetBody).toEqual(packet);
  expect(await reader.outboxStore.list()).toMatchObject([{ record: { dispatchId, attempts: [{
    attemptId, state: 'held', receipt: { receiptId, idempotencyKey, reason: 'queued' },
  }] } }]);
  expect(await read()).toMatchObject({ handoff: [{ packet: link, state: 'held' }], candidates: [] });

  const refresh = screen.getByRole('button', { name: 'Refresh saved results' });
  async function checkResults(heading: string) {
    fireEvent.click(refresh);
    await panel.findByRole('heading', { name: heading });
    await waitFor(() => expect(refresh.hasAttribute('aria-disabled')).toBe(false));
    expect(panel.getByRole<HTMLButtonElement>('button', { name: 'Send…' }).disabled).toBe(true);
    return read();
  }
  host.acceptQueued();
  expect(await checkResults('Queued at receiver')).toMatchObject({ handoff: [{ packet: link, state: 'queued' }], candidates: [] });
  expect(panel.getByRole('heading', { name: 'Accepted by receiver · Attempt 1' })).toBeTruthy();
  host.reportRun('running', 'Checking the checkout layout.');
  expect(await checkResults('Running')).toMatchObject({ handoff: [{ packet: link, state: 'running' }], candidates: [] });
  host.reportRun('completed', result);
  const returned = await checkResults('Returned');
  const entries = await reader.evidenceStore.listByDispatch(dispatchId);
  const completed = entries.find(entry => entry.evidence.execution.status === 'completed')!;
  expect(completed.evidence).toMatchObject({ attemptId, receiptId, packet: handoff.packet, candidate: { summary: result } });
  expect(returned).toMatchObject({
    readOnly: null, packets: [packet], sends: [{ packet: link }], handoff: [{ packet: link, state: 'returned' }], reviews: [],
    candidates: [{ packet: link, baselineVersionId: 'cart', candidateVersionId: null, provenance: { origin: 'connector' },
      claims: [{ level: 'agent-reported', text: expect.stringContaining(result) }], evidence: [{ digest: completed.digest }] }],
  });
  const evidenceRead = ['jonesCode.readEvidence', { locator, dispatchId, attemptId, idempotencyKey, receiptId }];
  expect(host.calls.slice(beforeSend)).toEqual([
    ['jonesCode.identify', { locator }], ['jonesCode.send', { locator, handoff }],
    ['jonesCode.lookup', { locator, idempotencyKey }], evidenceRead, evidenceRead, evidenceRead,
  ]);
  return { ...f, returned, link, handoff };
}

it('sends one reviewed comment to a saved thread and restores decisions on its exact completed return', async () => {
  const { host, memory, reader, read, requestId, link, handoff, returned, mount, close } = await receiveReturn();
  const candidate = returned.candidates[0]!;
  const calls = host.calls.slice();
  const writes = memory.writes();
  fireEvent.click(screen.getByRole('button', { name: 'Back to request' }));
  fireEvent.click(await screen.findByRole('tab', { name: 'Returned (1)' }));
  const open = await screen.findByRole('button', { name: 'Open for review' });
  expect(open.closest('li')?.getAttribute('data-hq-motion-key')).toBe(candidate.candidateId);
  fireEvent.click(open);
  const review = within(screen.getByRole('region', { name: 'Review returned candidate' }));
  expect(review.getByText(`Agent-reported — not independently verified. ${result}`)).toBeTruthy();
  expect(review.getByText('No comparable version was returned.')).toBeTruthy();
  expect(memory.writes()).toBe(writes);

  // Decisions append to the same return. Only Revise should replace the continuation.
  const decisions = [
    { action: 'Accept', label: 'Accepted', decision: 'accept', note: 'Spacing looks good.' },
    { action: 'Reject', label: 'Rejected', decision: 'reject', note: 'The narrow view still clips.' },
    { action: 'Revise', label: 'Revised', decision: 'revise', note: 'Wrap the total on small screens.' },
  ];
  for (const { action, label, decision, note } of decisions) {
    fireEvent.change(review.getByLabelText('Decision note'), { target: { value: note } });
    fireEvent.click(review.getByRole('button', { name: action }));
    await review.findByText(label, { selector: 'li strong' });
    if (decision !== 'revise') expect((await read()).draft).toEqual(returned.draft);
  }
  const saved = await read();
  expect(saved.recovered).toEqual([]);
  expect(saved.reviews).toMatchObject(decisions.map(({ decision, note }) => ({
    requestId, packet: link, candidateId: candidate.candidateId, decision, note,
  })));
  const revision = saved.reviews[2]!;
  expect(revision.revisionDraftId).not.toBe(returned.draft?.draftId);
  expect(saved.draft).toMatchObject({
    origin: 'revision', draftId: revision.revisionDraftId, continuesFrom: link,
    review: { reviewEventId: revision.eventId, candidateId: candidate.candidateId },
    evidence: [...returned.packets[0]!.evidence, { kind: 'candidate' }, ...candidate.evidence],
  });

  const afterDecisions = memory.writes();
  close();
  const stop = await mount('requests/requests');
  const openPacket = await screen.findByRole('button', { name: 'Open packet' });
  // The new composition lazily loads Runs again, just as it did at Prepare in Runs.
  await act(async () => { fireEvent.click(openPacket); });
  const restored = within(await screen.findByRole('region', { name: 'Send request' }));
  expect(await restored.findByRole('heading', { name: 'Returned' })).toBeTruthy();
  expect(restored.getByRole<HTMLButtonElement>('button', { name: 'Send…' }).disabled).toBe(true);
  fireEvent.click(screen.getByRole('button', { name: 'Back to request' }));
  fireEvent.click(await screen.findByRole('tab', { name: 'Returned (1)' }));
  const row = within((await screen.findByText('Revised')).closest('li')!);
  fireEvent.click(row.getByRole('button', { name: 'Open' }));
  const history = within(screen.getByRole('region', { name: 'Review returned candidate' }));
  for (const { label, note } of decisions) {
    expect(history.getByText(label, { selector: 'li strong' }).closest('li')?.textContent).toContain(note);
  }
  stop();
  expect(await read()).toMatchObject({ readOnly: null, draft: saved.draft, reviews: saved.reviews, packets: returned.packets,
    sends: returned.sends, handoff: returned.handoff, candidates: [candidate] });
  expect(await reader.outboxStore.list()).toMatchObject([{ record: { dispatchId: handoff.dispatchId, attempts: [{
    attemptId: handoff.attemptId, state: 'accepted', basis: 'readback', confirmedAt: handoff.confirmedAt,
    receipt: { status: 'accepted', idempotencyKey: handoff.idempotencyKey, receiptId: 'jcs1:synthetic-run' },
  }] } }]);
  expect(memory.writes()).toBe(afterDecisions);
  expect(host.calls).toEqual(calls);
  expect(host.copies).toEqual([]);
  expect(host.submissions).toHaveLength(1);
});
