// @vitest-environment happy-dom
import { webcrypto } from 'node:crypto';
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import type { CatalogEntry } from '@hq/contracts/catalog';
import { createBridgeWorkspaceDocuments } from '../bridge-documents.ts';
import { openPreviewSource, previewIdentity, previewKey } from '../preview-navigation.ts';
import { registerProject } from '../screen-versions.ts';
import { InteractivePanel } from '../views/InteractivePanel.tsx';
import { createDesignWorkspace } from '../workspace.ts';
import { DesignWorkspaceContext, useDesignProject } from '../workspace-context.tsx';
import { createTransportDouble } from './bridge-double.ts';

afterEach(async () => { await act(async () => { cleanup(); }); vi.unstubAllGlobals(); });

function Panel() {
  const project = useDesignProject({ id: 'original', name: 'Original' });
  return <InteractivePanel context={project} navigate={() => {}} />;
}

it('shows the exact selection, applies a choice only on confirmation and rechecks both launch actions', async () => {
  vi.stubGlobal('crypto', webcrypto);
  const records = createBridgeWorkspaceDocuments(createTransportDouble().transport);
  await registerProject(records, 'one', 'Shop');
  await registerProject(records, 'two', 'Shop');
  const entry: CatalogEntry = {
    hostId: 'fixture' as CatalogEntry['hostId'], rootId: 'root' as CatalogEntry['rootId'],
    sourceProjectId: 'd'.repeat(64) as CatalogEntry['sourceProjectId'], relativePath: 'site', displayName: 'Shop',
    repoIdentity: { localOnly: true }, previews: [],
    metadata: { experienceKind: 'web-prototype', launchStatus: 'available', launchUrl: 'https://example.org/' },
  };
  const item = { entry, freshness: 'ready', hostLabel: 'Gallery' };
  let revision = 'first';
  const call = vi.fn(async () => ({ ok: false as const, kind: 'unavailable' as const }));
  const workspace = createDesignWorkspace(records, {
    preview: { call }, onSelectProject() {}, previewBookmark: { read: () => null, write() {} },
    sources: { list: async () => [{ ...item, entry: { ...entry, revision } }] },
  });
  await act(async () => { render(<DesignWorkspaceContext.Provider value={workspace}><Panel /></DesignWorkspaceContext.Provider>); });
  const source = screen.getByRole<HTMLSelectElement>('combobox', { name: 'Interactive source project' });
  await within(source).findByRole('option', { name: /Shop/ });
  await act(async () => { fireEvent.change(source, { target: { value: previewKey(previewIdentity(item)) } }); });
  const destination = await screen.findByRole<HTMLSelectElement>('combobox', { name: 'Save captures to' });
  expect(Array.from(destination.options, option => option.textContent)).toEqual(['Keep separate', 'Shop · one', 'Shop · two']);
  const button = (name: string | RegExp) => screen.getByRole<HTMLButtonElement>('button', { name });
  const click = async (name: string | RegExp) => {
    await waitFor(() => expect(button(name).disabled).toBe(false));
    await act(async () => { fireEvent.click(button(name)); });
  };
  const linked = async (id: string) => {
    await waitFor(() => {
      expect(screen.getByRole('combobox', { name: 'Save captures to' })).toBe(destination);
      expect(destination.value).toBe(id);
      expect(workspace.activeProject.current()?.id).toBe(id || entry.sourceProjectId);
      expect(button('Open live preview').disabled).toBe(false);
    });
  };
  await linked('');
  fireEvent.change(destination, { target: { value: 'two' } });
  expect(button('Open live preview').disabled).toBe(true);
  expect(button(/^Resume /).disabled).toBe(true);
  expect(source.disabled).toBe(true);
  expect(await openPreviewSource(workspace.interactive, previewIdentity(item))).toBe(false);
  expect(await openPreviewSource(workspace.interactive, previewIdentity(item), true)).toBe(false);
  expect(call).not.toHaveBeenCalled();
  expect(destination.value).toBe('two');
  expect(await records.getDocument('design/projects/source-bindings')).toBeNull();
  fireEvent.keyDown(destination, { key: 'Escape' });
  await linked('');
  fireEvent.change(destination, { target: { value: 'two' } });
  await click('Link project');
  await linked('two');
  expect(screen.getByText('Shop · two', { selector: 'strong' })).toBeTruthy();
  fireEvent.change(destination, { target: { value: 'one' } });
  await click('Replace link');
  await linked('one');
  await click('Unlink project');
  await linked('');
  expect(call).not.toHaveBeenCalled();
  for (const launch of ['Open live preview', /^Resume /]) {
    revision += '-changed';
    await click(launch);
    await screen.findByRole('alert');
    expect(call).not.toHaveBeenCalled();
  }
});
