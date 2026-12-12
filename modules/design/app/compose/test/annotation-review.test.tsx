// @vitest-environment happy-dom
import { webcrypto } from 'node:crypto';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Suspense } from 'react';
import { AnnotationsView, SavedScreenReview, type SavedScreenReviewProps } from '../views/AnnotationsView.tsx';
import { DesignWorkspaceContext } from '../workspace-context.tsx';
import { createDesignWorkspace } from '../workspace.ts';
import { alpha, beta, dataUrl, durableFixture, png, saveVersion } from './content-fixtures.ts';

beforeEach(() => vi.stubGlobal('crypto', webcrypto));
afterEach(() => { cleanup(); vi.unstubAllGlobals(); vi.restoreAllMocks(); });

const surface: SavedScreenReviewProps['surface'] = (kind) => ({
  'data-hqd-surface': kind,
  style: { colorScheme: 'normal', filter: 'none', mixBlendMode: 'normal', opacity: 1,
    isolation: 'isolate', forcedColorAdjust: 'none', backgroundColor: 'transparent' },
});

async function fixture() {
  const f = durableFixture();
  f.fail((route) => route === 'event.read' ? { ok: true, value: { events: [], status: { state: 'ok' } } } : undefined);
  const digest = f.store(png(3));
  await saveVersion(f, alpha, { id: 'v3', digest, sourceRevision: 'saved-revision', route: '/summary#open' });
  await saveVersion(f, alpha, { id: 'newest', digest: f.store(png(4)), sourceRevision: 'unrelated-revision' });
  const workspace = createDesignWorkspace(f.documents);
  workspace.activeProject.set(beta);
  const onOpenRequest = vi.fn<(id: string) => void>();
  const panel = (versionId: string, captureDigest: string) => <DesignWorkspaceContext.Provider value={workspace}>
    <SavedScreenReview project={alpha} surface={surface} versionId={versionId} captureDigest={captureDigest} onOpenRequest={onOpenRequest} />
  </DesignWorkspaceContext.Provider>;
  return { workspace, digest, onOpenRequest, panel };
}

describe('saved screen review entry', () => {
  it('keeps the screen being discussed when a newer capture arrives in the background', async () => {
    const f = durableFixture();
    const workspace = createDesignWorkspace(f.documents);
    await saveVersion(f, alpha, { id: 'first', digest: f.store(png(1)) });
    await act(async () => {
      render(<DesignWorkspaceContext.Provider value={workspace}><Suspense fallback={<p>Opening</p>}>
        <AnnotationsView context={alpha} surface={surface} navigate={() => undefined} appearance="light" sectionId="annotations"
          state={{ read: () => undefined, write: () => true }} sub={null} subExplicit={false} navigateSub={() => undefined}
          proposeProjectSwitch={() => undefined} onCommand={() => () => undefined} />
      </Suspense></DesignWorkspaceContext.Provider>);
    });
    fireEvent.load((await screen.findByLabelText('Saved capture')).querySelector('img')!);
    await act(async () => { fireEvent.keyDown(screen.getByRole('group', { name: 'Mark capture' }), { key: 'Enter' }); });
    fireEvent.change(screen.getByLabelText('Note for A'), { target: { value: 'Keep this visible' } });
    await act(async () => {
      await saveVersion({ workspace: f.workspace, contentEvents: workspace.contentEvents }, alpha, { id: 'later', digest: f.store(png(2)) });
    });
    expect((await screen.findByRole('combobox', { name: 'Annotation version' }) as HTMLSelectElement).value).toBe('first');
    expect((screen.getByLabelText('Note for A') as HTMLTextAreaElement).value).toBe('Keep this visible');
    expect(screen.getByText('pinned to first')).toBeTruthy();
  });

  it('refuses a missing identifier or swapped capture without opening the newest image or accepting input', async () => {
    const { panel, digest, workspace } = await fixture();
    const view = render(panel('', digest));
    expect(screen.getByText(/Save this screen with a capture/u)).toBeTruthy();
    await act(async () => { view.rerender(panel('newest', digest)); });
    expect(await screen.findByText(/does not match this screen/u)).toBeTruthy();
    expect(screen.queryByLabelText('Saved capture')).toBeNull();
    expect(screen.queryByLabelText('Annotation tools')).toBeNull();
    expect(await workspace.closure.requests.store.listRequests()).toEqual([]);
  });

  it('marks the named screen even with another project active, creates an unsent draft and opens only on explicit action', async () => {
    const { panel, digest, workspace, onOpenRequest } = await fixture();
    await act(async () => { render(panel('v3', digest)); });
    const image = (await screen.findByLabelText('Saved capture')).querySelector('img')!;
    expect(image.src).toBe(dataUrl(png(3)));
    expect(screen.queryByLabelText('Annotation version')).toBeNull();
    fireEvent.load(image);
    const stage = screen.getByRole('group', { name: 'Mark capture' });
    fireEvent.keyDown(stage, { key: 'Enter' });
    const note = screen.getByLabelText('Note for A');
    const create = () => screen.getByRole('button', { name: 'Create request' });
    expect(create().hasAttribute('disabled')).toBe(true);
    fireEvent.change(note, { target: { value: 'Make the total easier to read' } });
    await act(async () => { fireEvent.click(create()); });
    const open = await screen.findByRole('button', { name: 'Open in Requests' });
    const ids = await workspace.closure.requests.store.listRequests();
    expect(ids).toHaveLength(1);
    const { state } = await workspace.closure.requests.open(ids[0]!);
    expect(state.draft?.sources[0]?.versionId).toBe('v3');
    expect(state.draft?.sources[0]?.projectId).toBe(alpha.id);
    expect(state.draft?.annotations[0]?.anchor.target).toEqual({ kind: 'region', rect: { x: 160, y: 320, width: 0, height: 0 } });
    expect(state.draft?.annotations[0]?.anchor.captureDigest).toBe(digest);
    expect(state.draft?.intent).toContain('Make the total easier to read');
    expect(state.packets).toHaveLength(0);
    expect(state.sends).toHaveLength(0);
    expect(onOpenRequest).not.toHaveBeenCalled();
    fireEvent.click(open);
    expect(onOpenRequest).toHaveBeenCalledExactlyOnceWith(ids[0]);
  });
});
