// @vitest-environment happy-dom
import { webcrypto } from 'node:crypto';
import { Suspense, useState } from 'react';
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { designModule as runsModule } from '../../../connector/design-module.ts';
import { shortDigest } from '../../../connector/src/view-model.ts';
import { designModule as requestsModule } from '../../../requests/design-module.ts';
import type { DesignLocation } from '../../../ui/contract.ts';
import { surfaceProps } from '../../../ui/src/theme.ts';
import { createAnnotationRequest } from '../annotation-request.ts';
import { createDesignWorkspace } from '../workspace.ts';
import { DesignWorkspaceContext } from '../workspace-context.tsx';
import { routeHost } from './confirmed-route-host.ts';
import { alpha, durableFixture, png, saveVersion } from './content-fixtures.ts';

beforeEach(() => vi.stubGlobal('crypto', webcrypto));
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

async function mountRequest(outcome: 'accepted' | 'lost') {
  const f = durableFixture();
  f.fail(route => route === 'event.read' ? { ok: true, value: { events: [], status: { state: 'ok' } } } : undefined);
  const digest = f.store(png(7));
  await saveVersion(f, alpha, { id: 'cart', digest, route: '/shop#cart', sourceRevision: 'cart-r1' });
  const author = createDesignWorkspace(f.documents);
  const source = (await author.annotationSessionFor(alpha, { selection: 'cart' }))!;
  source.controller.selectTool('comment');
  source.controller.draw('comment', [{ x: 42, y: 80 }], 'Remove this saved card.');
  const mark = source.controller.snapshot.editor.document.annotations[0]!;
  const result = await createAnnotationRequest(author, alpha, source, mark);
  if (result.status !== 'saved') throw Error(result.reason);
  // Same view and pixels, different revision. Reopen from records without the author's cached session.
  await saveVersion(f, alpha, { id: 'newer', digest, route: '/shop#cart', sourceRevision: 'cart-r2' });
  const host = await routeHost(outcome);
  const workspace = createDesignWorkspace(f.documents, host.ports);
  const reader = createDesignWorkspace(f.documents).closure;
  const ids = await reader.requests.store.listRequests();
  expect(ids).toEqual([result.requestId]);
  const read = () => reader.requests.store.open(ids[0]!);
  expect(await read()).toMatchObject({ readOnly: null, draft: { destination: { kind: 'unassigned' } }, packets: [], sends: [] });

  const Requests = await requestsModule.view();
  const Runs = await runsModule.view();
  function Sections() {
    const [location, navigate] = useState<DesignLocation>({ nav: 'requests', section: 'requests' });
    const View = location.nav === 'requests' && location.section === 'requests' ? Requests
      : location.nav === 'runs' && location.section === 'connector' ? Runs : null;
    if (!View) throw Error('Unexpected Design destination');
    return <View context={alpha} sectionId={location.section!} navigate={navigate} appearance="light" surface={surfaceProps}
      state={{ read: () => undefined, write: () => true }} sub={null} subExplicit={false}
      navigateSub={() => undefined} proposeProjectSwitch={() => undefined} onCommand={() => () => undefined} />;
  }
  await act(async () => { render(<DesignWorkspaceContext.Provider value={workspace}><Suspense fallback="Loading">
    <Sections />
  </Suspense></DesignWorkspaceContext.Provider>); });
  return { host, reader, read, digest, mark, requestId: result.requestId };
}

const cases = [
  {
    name: 'confirms the exact review once and keeps completed Dispatcher routing out of Returned',
    outcome: 'accepted', destructive: true, flags: '11',
    summary: 'External feedback · May remove data or access. Requires separate approval.',
    initialHeading: 'Accepted by receiver · Attempt 1', initialState: 'queued',
    refreshedHeading: 'Dispatcher review finished', receipt: 'accepted',
    detail: /Check the proposed route in Jones Code\. Coding work is unconfirmed/u,
  },
  {
    name: 'reconciles a lost reply without resending or promoting completion evidence for a queued review',
    outcome: 'lost', destructive: false, flags: '10',
    summary: 'External feedback · No destructive changes authorized.',
    initialHeading: 'Effect unknown · Attempt 1', initialState: 'unknown',
    refreshedHeading: 'Queued · Attempt 1', receipt: 'held',
    detail: /Queued in Jones Code\. Execution is unconfirmed/u,
  },
] as const;

for (const scenario of cases) {
  it(scenario.name, async () => {
    const { outcome } = scenario;
    const { host, reader, read, digest, mark, requestId } = await mountRequest(outcome);
    const { dispatcher, saved, calls, submissions, copies } = host;
    const { locator } = saved.endpoint;
    const destinationId = dispatcher.delivery.prefix + scenario.flags;
    const label = 'Dispatcher · Review · Shop · Studio';
    fireEvent.click(await screen.findByRole('button', { name: 'Review handoff' }));
    const dialog = within(await screen.findByRole('dialog', { name: 'Review handoff' }));
    await dialog.findByText('Dispatcher is ready · Slot revision 7');
    expect(dialog.getByText(dispatcher.link)).toBeTruthy();
    fireEvent.click(dialog.getByLabelText('Includes someone else’s feedback'));
    if (scenario.destructive) fireEvent.click(dialog.getByLabelText('Could remove data or access'));
    const text = (dialog.getByLabelText('Text to copy') as HTMLTextAreaElement).value;
    expect(text).toContain('Origin: external feedback.');
    expect(text).toContain('Version cart · Revision cart-r1');
    expect(text).toContain(mark.note);
    await act(async () => {
      fireEvent.click(dialog.getByRole('button', { name: 'Prepare in Runs' }));
      for (let i = 0; i < 5; i += 1) await new Promise((resolve) => setTimeout(resolve, 0));
    });

    const feedback = await screen.findByRole('region', { name: 'Frozen feedback' });
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(within(feedback).getByText(label)).toBeTruthy();
    expect(feedback.textContent).toContain(scenario.summary);
    expect(feedback.textContent).toContain('Its reply only covers routing.');
    const prepared = await read();
    expect(prepared.packets).toMatchObject([{
      lineage: { requestId, sequence: 1 }, destination: { kind: 'existing-thread', destinationId, label },
      sources: [{ projectId: alpha.id, viewId: 'view-main', versionId: 'cart', sourceRevision: 'cart-r1' }],
      annotations: [mark], evidence: [{ kind: 'capture', versionId: 'cart', digest }], attachments: [],
    }]);
    const packet = prepared.packets[0]!;
    fireEvent.click(within(feedback).getByText(/Full packet/u));
    expect(JSON.parse(feedback.querySelector('pre')!.textContent!)).toEqual(packet);
    const panel = within(screen.getByRole('region', { name: 'Send request' }));
    expect((panel.getByRole('radio', { checked: true }) as HTMLInputElement).value).toBe(destinationId);
    const send = panel.getByRole('button', { name: 'Send…' }) as HTMLButtonElement;
    expect(panel.queryByRole('button', { name: 'Confirm send' })).toBeNull();
    fireEvent.click(send);
    const confirm = within(panel.getByRole('region', { name: 'Confirm send' }));
    expect(confirm.getByText(label)).toBeTruthy();
    expect(confirm.getByText(`${packet.packetId} · ${shortDigest(packet.authoringDigest)}`)).toBeTruthy();
    const reviewCalls = [
      ['jonesCode.status', {}], ['jonesCode.reviewTargets', {}],
      ['jonesCode.verifyReviewTarget', { token: dispatcher.token }],
      ['jonesCode.verifyReviewTarget', { token: dispatcher.token }],
    ];
    expect(calls).toEqual(reviewCalls);
    expect(copies).toEqual([]);
    expect(await read()).toMatchObject({ sends: [], handoff: [], candidates: [] });
    expect(await reader.outboxStore.list()).toEqual([]);

    const button = confirm.getByRole('button', { name: 'Confirm send' });
    act(() => { fireEvent.click(button); fireEvent.click(button); });
    await panel.findByRole('heading', { name: scenario.initialHeading });
    expect(send.disabled).toBe(true);
    expect(submissions).toHaveLength(1);
    const { handoff } = submissions[0]!;
    const link = { packetId: packet.packetId, authoringDigest: packet.authoringDigest };
    expect(submissions[0]).toMatchObject({ locator, handoff: {
      fallback: 'forbidden', packet: { packetId: packet.packetId, packetDigest: packet.authoringDigest },
      destination: { destinationId, ...saved.identity, model: saved.model, threadRef: saved.threadRef },
    } });
    expect(handoff.packetBody).toEqual(packet);
    expect(await read()).toMatchObject({
      sends: [{ packet: link, destination: { destinationId } }], candidates: [],
      handoff: [{ packet: link, state: scenario.initialState }],
    });
    expect(await reader.evidenceStore.listByDispatch(handoff.dispatchId)).toEqual([]);
    expect(screen.queryByText(/Agent-reported — not independently verified/)).toBeNull();
    if (outcome === 'lost') {
      expect(screen.getByText('Delivery is unknown')).toBeTruthy();
      expect(screen.getByText(/Delivery is unconfirmed\. Check status/)).toBeTruthy();
    }

    const refresh = screen.getByRole('button', { name: 'Refresh saved results' });
    fireEvent.click(refresh);
    await panel.findByRole('heading', { name: scenario.refreshedHeading });
    await waitFor(() => expect(refresh.hasAttribute('aria-disabled')).toBe(false));
    expect(within(screen.getByRole('list', { name: 'Frozen packets' })).getByText(scenario.detail)).toBeTruthy();
    if (outcome === 'lost') expect(panel.getByText(/Evidence arrived while the receiver still holds/u)).toBeTruthy();
    expect(await reader.evidenceStore.listByDispatch(handoff.dispatchId)).toMatchObject([{
      evidence: { packet: handoff.packet, attemptId: handoff.attemptId, execution: { status: 'completed' } },
    }]);
    expect(await reader.outboxStore.list()).toMatchObject([{ record: {
      dispatchId: handoff.dispatchId, attempts: [{ attemptId: handoff.attemptId, state: scenario.receipt,
        receipt: { status: scenario.receipt, idempotencyKey: handoff.idempotencyKey } }],
    } }]);
    expect(await read()).toMatchObject({
      readOnly: null, packets: [packet], sends: [{ packet: link }], handoff: [{ packet: link, state: 'held' }], candidates: [],
    });
    expect(send.disabled).toBe(true);
    fireEvent.click(screen.getByRole('button', { name: 'Back to request' }));
    await screen.findByRole('button', { name: 'Open packet' });
    fireEvent.click(screen.getByRole('tab', { name: 'Returned (0)' }));
    await screen.findByText('Nothing has come back yet');
    expect(calls).toEqual([
      ...reviewCalls,
      ['jonesCode.identify', { locator }], ['jonesCode.send', { locator, handoff }],
      ...(outcome === 'lost' ? [['jonesCode.lookup', { locator, idempotencyKey: handoff.idempotencyKey }]] : []),
      ['jonesCode.readEvidence', { locator, dispatchId: handoff.dispatchId, attemptId: handoff.attemptId,
        idempotencyKey: handoff.idempotencyKey, receiptId: 'jcs1:synthetic-run' }],
    ]);
    expect(copies).toEqual([]);
  });
}
