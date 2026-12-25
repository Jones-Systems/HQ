// @vitest-environment happy-dom
import { webcrypto } from 'node:crypto';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { createDesignComposition } from '../../index.ts';
import { createBridgeWorkspaceDocuments } from '../bridge-documents.ts';
import { createClosureWorkspace } from '../closure-workspace.ts';
import { createMemoryTransport } from '../sample/memory-transport.ts';
import { registerProject } from '../screen-versions.ts';
import { createBridgedWorkspace } from '../bridged-workspace.ts';
import { alpha, saveVersion } from './content-fixtures.ts';

beforeEach(() => {
  vi.stubGlobal('crypto', webcrypto);
  vi.stubGlobal('matchMedia', () => ({ matches: false, addEventListener() {}, removeEventListener() {} }));
});
afterEach(() => { cleanup(); vi.restoreAllMocks(); vi.unstubAllGlobals(); window.localStorage.clear(); });

type Transport = ReturnType<typeof createMemoryTransport>['transport'];
/** Refuses the first read under a prefix, as a busy or restarting host does, then answers normally. */
function failOnce(transport: Transport, prefix: string) {
  let failures = 0;
  const wrapped = { async call(route: never, params: never) {
    const key = (params as { key?: string; prefix?: string }).key ?? (params as { prefix?: string }).prefix ?? '';
    if ((route === 'doc.get' || route === 'doc.list') && key.startsWith(prefix) && failures === 0) { failures += 1; return { ok: false, kind: 'unavailable' }; }
    return transport.call(route, params);
  } } as unknown as Transport;
  return { transport: wrapped, failures: () => failures };
}

async function saved() {
  const memory = createMemoryTransport();
  const documents = createBridgeWorkspaceDocuments(memory.transport);
  const workspace = createBridgedWorkspace(documents);
  await registerProject(documents, alpha.id, alpha.name);
  await saveVersion({ workspace, contentEvents: workspace.contentEvents }, alpha, { id: 'cart', sourceRevision: 'cart-r1' });
  const session = await createClosureWorkspace(documents).requests.create({ title: 'Checkout spacing',
    sources: [{ projectId: alpha.id, viewId: 'view', versionId: 'cart', sourceRevision: 'cart-r1' }] as never });
  return { transport: memory.transport, requestId: session.state.requestId };
}

it('a request whose first read failed opens on the next try', async () => {
  const { transport, requestId } = await saved();
  const flaky = failOnce(transport, `design/requests/${requestId}/draft`);
  const { requests } = createClosureWorkspace(createBridgeWorkspaceDocuments(flaky.transport));
  await expect(requests.open(requestId)).rejects.toThrow();
  expect(flaky.failures()).toBe(1);
  expect((await requests.open(requestId)).state.draft?.title).toBe('Checkout spacing');
});

for (const section of ['references', 'runs'] as const) {
  it(`${section} opens on the next try after its first read failed`, async () => {
    const { transport } = await saved();
    const flaky = failOnce(transport, section === 'references' ? 'design/references' : 'design/connector');
    const closure = createClosureWorkspace(createBridgeWorkspaceDocuments(flaky.transport));
    await expect(closure[section]()).rejects.toThrow();
    expect(flaky.failures()).toBe(1);
    await closure[section]();
  });
}

for (const [destination, prefix, failed] of [
  ['requests', 'design/requests/', 'Requests unavailable'],
  ['resources/references', 'design/references', 'This section could not be shown'],
  ['runs', 'design/connector', 'This section could not be shown'],
] as const) it(`Try again on ${destination} recovers from one failed read`, async () => {
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
  const { transport, requestId } = await saved();
  const flaky = failOnce(transport, destination === 'requests' ? `${prefix}${requestId}/draft` : prefix);
  const { designDomain: { Component: Design }, designDeactivate } = createDesignComposition({
    documents: createBridgeWorkspaceDocuments(flaky.transport), sources: { list: async () => [] } }, { projectFirst: true });
  await act(async () => { render(<Design context={alpha} destination={destination} navigate={() => {}} appearance="light"
    desktop={{ platform: 'desktop', versions: { electron: null } }} />); });
  await screen.findByText(failed, {}, { timeout: 4000 });
  for (let attempt = 0; attempt < 3; attempt += 1) {
    const button = screen.queryByRole('button', { name: 'Try again' });
    if (!button) break;
    await act(async () => { fireEvent.click(button); await new Promise((resolve) => setTimeout(resolve, 100)); });
  }
  expect(flaky.failures()).toBe(1);
  await waitFor(() => expect(screen.queryByText(failed)).toBeNull());
  designDeactivate();
}, 15000);
