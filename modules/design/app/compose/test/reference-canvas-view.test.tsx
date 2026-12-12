// @vitest-environment happy-dom
import { webcrypto } from 'node:crypto';
import { Suspense } from 'react';
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import type { DesignSectionProps } from '../../../ui/contract.ts';
import { surfaceProps } from '../../../ui/src/theme.ts';
import { createBridgeWorkspaceDocuments } from '../bridge-documents.ts';
import { createMemoryTransport } from '../sample/memory-transport.ts';
import { CanvasView } from '../views/CanvasView.tsx';
import { createDesignWorkspace, type DesignWorkspace } from '../workspace.ts';
import { DesignWorkspaceContext } from '../workspace-context.tsx';
import { alpha, beta, dataUrl, png } from './content-fixtures.ts';

beforeEach(() => vi.stubGlobal('crypto', webcrypto));
afterEach(() => { cleanup(); vi.unstubAllGlobals(); vi.restoreAllMocks(); });

async function mount(workspace: DesignWorkspace) {
  const navigate = vi.fn();
  const props: DesignSectionProps = {
    context: beta, appearance: 'dark', sectionId: 'canvas', state: { read: () => undefined, write: () => true },
    sub: null, subExplicit: false, navigateSub: () => undefined, navigate,
    proposeProjectSwitch: () => undefined, onCommand: () => () => undefined, surface: surfaceProps,
  };
  workspace.activeProject.set(alpha);
  await act(async () => {
    render(<DesignWorkspaceContext.Provider value={workspace}>
      <Suspense fallback={<p>Loading board</p>}><CanvasView {...props} /></Suspense>
    </DesignWorkspaceContext.Provider>);
  });
  const add = await screen.findByRole('button', { name: 'Add item' });
  await waitFor(() => expect(add.hasAttribute('aria-disabled')).toBe(false));
  fireEvent.click(add);
  const picker = within(await screen.findByRole('dialog', { name: 'Add item' }));
  await picker.findByRole('heading', { name: 'References' });
  return { navigate, picker };
}

it('finds an active project bookmark in Add item and places an inert address without reads or external navigation', async () => {
  const memory = createMemoryTransport();
  const workspace = createDesignWorkspace(createBridgeWorkspaceDocuments(memory.transport));
  const { library } = await workspace.closure.references();
  const saved = await library.saveLink({ title: 'Shipping ideas', url: 'https://shop.example.test/delivery?mode=private#details' });
  const foreign = await library.saveLink({ title: 'Other project', url: 'https://foreign.example.test' });
  if (saved.status !== 'created' || foreign.status !== 'created') throw new Error('Expected two bookmarks');
  expect((await library.useInProject(saved.id, alpha.id)).ok).toBe(true);
  expect((await library.useInProject(foreign.id, beta.id)).ok).toBe(true);
  const request = vi.fn();
  const launch = vi.fn();
  vi.stubGlobal('fetch', request);
  vi.stubGlobal('open', launch);
  const { navigate, picker } = await mount(workspace);
  expect(picker.queryByText(/Other project/u)).toBeNull();
  fireEvent.change(picker.getByRole('searchbox'), { target: { value: 'shipping' } });
  fireEvent.click(picker.getByRole('button', { name: /Shipping ideas · Link only/u }));
  const card = await screen.findByRole('button', { name: 'Shipping ideas · Link only' });
  expect(card.getAttribute('aria-pressed')).toBe('true');
  expect(card.textContent).toContain('shop.example.test');
  expect(card.textContent).toContain('/delivery');
  expect(card.textContent).not.toMatch(/private|#details/u);
  expect(card.querySelector('a, iframe, img')).toBeNull();
  fireEvent.keyDown(card, { key: 'Enter' });
  expect(request).not.toHaveBeenCalled();
  expect(launch).not.toHaveBeenCalled();
  expect(navigate).not.toHaveBeenCalled();
  expect(memory.calls).not.toContain('blob.get');
  expect(screen.queryByRole('button', { name: 'Play from here' })).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: 'Open References' }));
  expect(navigate).toHaveBeenCalledWith({ nav: 'resources', section: 'references' });
});

it('uses the verified local image and removes its pixels on restriction and unlink without removing the placement', async () => {
  const memory = createMemoryTransport();
  const workspace = createDesignWorkspace(createBridgeWorkspaceDocuments(memory.transport));
  const env = await workspace.closure.references();
  const bytes = png(7, 120, 240);
  vi.stubGlobal('createImageBitmap', async () => ({ width: 120, height: 240, close() {} }));
  const saved = await env.importScreenshot({
    name: 'test.png', size: bytes.length, type: 'image/png', lastModified: Date.UTC(2026, 0, 1),
    arrayBuffer: async () => bytes.slice().buffer,
  }, { title: 'Checkout steps', source: { kind: 'app', platform: 'ios', appId: 'test.example.shop', appName: 'Example shop' } });
  if (saved.status !== 'saved') throw new Error('Expected a saved screenshot');
  const linked = await env.library.useInProject(saved.id, alpha.id);
  if (!linked.ok) throw new Error('Expected a project link');
  const { picker } = await mount(workspace);
  expect(memory.calls).not.toContain('blob.get');
  fireEvent.click(picker.getByRole('button', { name: /Checkout steps · Screenshot/u }));
  const well = await screen.findByRole('img', { name: /Reference image of Checkout steps/u });
  const placement = well.closest('[data-node-id]')!;
  expect(well.getAttribute('data-hqd-surface')).toBe('capture');
  expect(well.getAttribute('data-hq-content')).toBe('captured');
  expect(well.style.filter).toBe('none');
  expect(well.classList.contains('hq-canvas-capture')).toBe(true);
  expect(well.querySelector('img')?.getAttribute('src')).toBe(dataUrl(bytes));
  await act(async () => { expect((await env.library.setRights(saved.id, { status: 'restricted' })).ok).toBe(true); });
  expect(placement.querySelector('img')).toBeNull();
  expect(placement.textContent).toContain('Preview restricted');
  await act(async () => { expect((await env.library.unlinkUse(linked.value.id)).ok).toBe(true); });
  expect(placement.isConnected).toBe(true);
  expect(placement.textContent).toContain('Revision not found');
  expect(placement.textContent).not.toContain('Checkout steps');
});
