// @vitest-environment happy-dom
import { webcrypto } from 'node:crypto';
import { Suspense, useState } from 'react';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import type { CatalogEntry } from '@hq/contracts/catalog';
import { flowId, projectId } from '../../../flows/src/contract.ts';
import { createFlowRepository, flowKey } from '../../../flows/src/repository.ts';
import { checkout } from '../../../flows/test/fixtures.ts';
import { itemSub } from '../../../ui/src/navigation.ts';
import { surfaceProps } from '../../../ui/src/theme.ts';
import { createFlowsStorage } from '../../storage/index.ts';
import type { InteractiveCatalogItem } from '../runtime-ports.ts';
import { FlowsView } from '../views/FlowsView.tsx';
import { createDesignWorkspace } from '../workspace.ts';
import { DesignWorkspaceContext } from '../workspace-context.tsx';
import { alpha, durableFixture } from './content-fixtures.ts';

beforeEach(() => vi.stubGlobal('crypto', webcrypto));
afterEach(async () => { await act(async () => { cleanup(); }); vi.unstubAllGlobals(); vi.restoreAllMocks(); });

async function library() {
  const { documents, double } = durableFixture();
  const entry: CatalogEntry = {
    sourceProjectId: 'b'.repeat(64) as CatalogEntry['sourceProjectId'], hostId: 'fixture' as CatalogEntry['hostId'],
    rootId: 'root' as CatalogEntry['rootId'], displayName: 'Shop', relativePath: 'shop',
    repoIdentity: { localOnly: true }, previews: [],
    metadata: { experienceKind: 'website', launchStatus: 'available', launchUrl: 'https://example.org/' },
  };
  let items: InteractiveCatalogItem[] = [{ entry, hostLabel: 'Fixture', freshness: 'fresh' }];
  const selected = vi.fn(), navigate = vi.fn(), preview = vi.fn(async () => ({ ok: false as const, kind: 'unavailable' as const }));
  const workspace = createDesignWorkspace(documents, {
    sources: { list: async () => items }, preview: { call: preview }, onSelectProject: selected,
    previewBookmark: { read: () => null, write() {} },
  });
  if (!workspace.bridged) throw Error('Expected a saved library');
  const store = createFlowRepository(createFlowsStorage(documents));
  const other = { ...checkout(), id: flowId(`interactive-${entry.sourceProjectId}`), projectId: projectId(entry.sourceProjectId), title: 'Other flow' };
  await store.save({ ...checkout(), projectId: projectId(alpha.id) });
  await store.save(other);
  const { repository } = await workspace.flowsFor(alpha);
  function View() {
    const [sub, setSub] = useState<string | null>('outline');
    return <DesignWorkspaceContext.Provider value={workspace}>
      <Suspense fallback={<p>Loading flows</p>}>
        <FlowsView context={alpha} sectionId="flows" appearance="light" state={{ read: () => undefined, write: () => true }}
          sub={sub} subExplicit navigateSub={next => { navigate(next); setSub(next); }} navigate={() => {}}
          surface={surfaceProps} proposeProjectSwitch={() => {}} onCommand={() => () => {}} />
      </Suspense>
    </DesignWorkspaceContext.Provider>;
  }
  let view!: ReturnType<typeof render>;
  await act(async () => { view = render(<View />); });
  const picker = await screen.findByRole<HTMLSelectElement>('combobox', { name: 'Saved flows' });
  const choose = () => fireEvent.change(picker, { target: { value: other.id } });
  const removeSource = async () => { items = []; await workspace.interactive.refresh(); };
  const removeFlow = () => double.documents.delete(`design/flows/${flowKey(other.id)}`);
  return { workspace, repository, other, picker, choose, selected, navigate, preview, removeSource, removeFlow, view };
}

it('guards an edited destination and routes once after the selected project confirms its flow without opening a site', async () => {
  const { workspace, other, picker, choose, selected, navigate, preview } = await library();
  const interactive = workspace.interactive;
  const select = interactive.select;
  const done = Promise.withResolvers<void>();
  const switching = vi.spyOn(interactive, 'select').mockImplementation(async item => {
    const result = await select(item);
    await done.promise;
    return result;
  });
  act(() => interactive.setDestinationEditing(true));
  expect(picker.querySelector<HTMLOptionElement>('optgroup option')?.disabled).toBe(true);
  expect(screen.getByText(/Apply or cancel the capture destination change/)).toBeTruthy();
  choose();
  expect(switching).not.toHaveBeenCalled();
  expect(document.querySelector('[data-outline]')).toBeTruthy();
  act(() => interactive.setDestinationEditing(false));
  choose();
  await waitFor(() => expect(selected).toHaveBeenCalledWith({ id: other.projectId, label: 'Shop', navigation: 'preserve-design' }));
  expect(navigate).not.toHaveBeenCalled();
  await act(async () => { done.resolve(); });
  await waitFor(() => expect(document.querySelector('[data-player]')?.getAttribute('data-player')).toBe(other.id));
  expect(navigate).toHaveBeenCalledWith(itemSub(other.id));
  expect(navigate).toHaveBeenCalledTimes(1);
  expect(preview).not.toHaveBeenCalled();
});

it('withdraws choices on a content change and ignores a late read after the source disappears', async () => {
  const { workspace, other, repository, removeSource, selected } = await library();
  const gate = Promise.withResolvers<void>();
  const load = repository.load;
  const reading = vi.spyOn(repository, 'load').mockImplementationOnce(async id => { await gate.promise; return load(id); });
  await act(async () => { workspace.contentEvents.notify(other.projectId); });
  expect(reading).toHaveBeenCalledWith(other.id);
  expect(screen.queryByLabelText('Saved flows')).toBeNull();
  await act(removeSource);
  await act(async () => { gate.resolve(); });
  expect(screen.queryByLabelText('Saved flows')).toBeNull();
  expect(selected).not.toHaveBeenCalled();
});

it('stays in the current project if the walkthrough was removed without a notification', async () => {
  const { removeFlow, choose, selected, navigate } = await library();
  expect(removeFlow()).toBe(true);
  choose();
  await waitFor(() => expect(screen.queryByLabelText('Saved flows')).toBeNull());
  expect(document.querySelector('[data-outline]')).toBeTruthy();
  expect(selected).not.toHaveBeenCalled();
  expect(navigate).not.toHaveBeenCalled();
});

it('abandons a pending choice when the user leaves Flows', async () => {
  const { view, repository, choose, other, selected, navigate } = await library();
  const gate = Promise.withResolvers<void>();
  const load = repository.load;
  const reading = vi.spyOn(repository, 'load').mockImplementationOnce(async id => { await gate.promise; return load(id); });
  choose();
  expect(reading).toHaveBeenCalledWith(other.id);
  view.unmount();
  await act(async () => { gate.resolve(); });
  expect(selected).not.toHaveBeenCalled();
  expect(navigate).not.toHaveBeenCalled();
});
