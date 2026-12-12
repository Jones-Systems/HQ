// @vitest-environment happy-dom
import { webcrypto } from 'node:crypto';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { surfaceProps } from '../../../ui/src/theme.ts';
import { projectId, screenId } from '../../../flows/src/contract.ts';
import { cancelPlacement, isCanvasEntryCurrent, pendingPlacement, requestPlacement, screenTarget, walkthroughs } from '../screen-actions.ts';
import { createScreenPlaces } from '../screen-places.ts';
import { useScreenActions } from '../views/ScreenActions.tsx';
import { createDesignWorkspace } from '../workspace.ts';
import { DesignWorkspaceContext } from '../workspace-context.tsx';
import { alpha, durableFixture, png, saveVersion } from './content-fixtures.ts';

beforeEach(() => vi.stubGlobal('crypto', webcrypto));
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

async function fixture() {
  const source = durableFixture();
  for (const [index, id] of ['one', 'two', 'newer-one', 'newer-two'].entries()) {
    const view = index % 2 ? 'payment' : 'home';
    await saveVersion(source, alpha, { id, view, route: `/${view}`, digest: source.store(png(index + 1, 16, 32)) });
  }
  const workspace = createDesignWorkspace(source.documents);
  if (!workspace.bridged) throw new Error('Expected a bridged workspace.');
  const content = await workspace.readContent(alpha);
  const target = screenTarget(alpha, content, 'one')!;
  return { workspace, content, target };
}

describe('starting from a saved screen', () => {
  it('offers quick play progress only for the same entry and verified screen, even after the draft ID changes', async () => {
    const { content, target } = await fixture();
    let stored: unknown = [{ project: alpha.id, version: 'one', digest: {}, note: 'bad' }];
    const places = createScreenPlaces(() => stored, value => { stored = value; });
    const item = walkthroughs(target, [], 'temporary-id')[0]!;
    const second = item.flow.screens[1]!;
    places.step(target.version.id, item, second);
    const reopened = walkthroughs(target, [], 'fresh-id');
    expect(places.playback(content, 'one', reopened)).toEqual({ index: 0, position: 1 });
    expect(places.playback(content, 'newer-one', reopened)).toBeUndefined();
    expect(places.playback(content, 'one', [{ ...item, saved: true }])).toBeUndefined();
    expect(places.playback(content, 'one', [{ ...item, flow: { ...item.flow,
      screens: [item.flow.screens[0]!, { ...second, captureDigest: 'different' }] } }])).toBeUndefined();
    expect(JSON.stringify(stored)).not.toMatch(/bad|Main view|Version|temporary-id|payment/);
    for (let i = 0; i < 30; i++) places.mark(`project-${i}`, 'one', 'capture');
    expect(stored).toHaveLength(24);
    expect(places.playback(content, 'one', reopened)).toBeUndefined();
  });

  it('pins an earlier version and the newest capture of each other view without writing', async () => {
    const { target, workspace, content } = await fixture();
    const quick = walkthroughs(target, [], 'quick')[0]!;
    expect(quick.saved).toBe(false);
    expect(quick.flow.screens.map((step) => step.versionId)).toEqual(['one', 'newer-two']);
    const selected = screenTarget(alpha, content, 'newer-two')!;
    const saved = walkthroughs(selected, [quick.flow], 'other')[0]!;
    expect(saved.saved).toBe(true);
    expect(saved.entry).toBe(quick.flow.screens[1]!.id);
    const changed = { ...quick.flow, screens: quick.flow.screens.map((step) => ({ ...step, route: '/wrong' })) };
    expect(walkthroughs(selected, [changed], 'fresh')[0]?.saved).toBe(false);
    const { repository } = await workspace.flowsFor(alpha);
    expect(await repository.listForProject(projectId(alpha.id))).toEqual([]);
  });

  it('rejects a different project or view and consumes a placement exactly once', async () => {
    const { target, workspace, content } = await fixture();
    expect(screenTarget({ ...alpha, id: 'other' }, content, 'one')).toBeNull();
    requestPlacement(workspace, target);
    expect(pendingPlacement(workspace, 'other')).toBeUndefined();
    const intent = pendingPlacement(workspace, alpha.id)!;
    expect(screenTarget(alpha, content, 'one', intent.ref)).toEqual(target);
    expect(screenTarget(alpha, content, 'one', { ...intent.ref, entityId: 'project-alpha/payment' })).toBeNull();
    expect(intent.claim()).toBe(true);
    expect(intent.claim()).toBe(false);
    requestPlacement(workspace, target);
    const cancelled = pendingPlacement(workspace, alpha.id)!;
    cancelPlacement(workspace);
    expect(cancelled.claim()).toBe(false);
  });

  it('requires a unique entry in the chosen project and rechecks its capture even when the flow is unchanged', async () => {
    const { target, content, workspace } = await fixture();
    const { flow } = walkthroughs(target, [], 'chosen')[0]!;
    const other = walkthroughs(target, [], 'same-title')[0]!.flow;
    const focused = { ...target, canvas: { focusedFlow: flow } };
    expect(walkthroughs(focused, [other], 'draft')).toEqual([]);
    expect(walkthroughs(focused, [{ ...flow, projectId: projectId('other') }, other], 'draft')).toEqual([]);
    const repeated = { ...flow, screens: [...flow.screens, { ...flow.screens[0]!, id: screenId('duplicate') }] };
    expect(walkthroughs({ ...target, canvas: { focusedFlow: repeated } }, [repeated, other], 'draft')).toEqual([]);
    const { repository } = await workspace.flowsFor(alpha);
    await repository.save(flow, null);
    const item = walkthroughs(focused, [flow, other], 'draft')[0]!;
    const changed = { ...content, versions: content.versions.map(version => version.id === target.version.id
      ? { ...version, capture: { ...version.capture, captureDigest: 'changed' } } : version) };
    expect(await isCanvasEntryCurrent(focused, item, repository, async () => changed)).toBe(false);
  });

  it('plays, comments, resumes on the same step and explicitly saves the named flow', async () => {
    const { target, workspace } = await fixture();
    const { repository } = await workspace.flowsFor(alpha);
    function Host() {
      const { open, dialog } = useScreenActions({ surface: surfaceProps, navigate: vi.fn() }, 'Back to canvas');
      return <><button onClick={() => open('play', target)}>Play from here</button>{dialog}</>;
    }
    render(<DesignWorkspaceContext.Provider value={workspace}><Host /></DesignWorkspaceContext.Provider>);
    await act(async () => { fireEvent.click(screen.getByText('Play from here')); });
    const current = () => document.querySelector('[data-player]')?.getAttribute('data-current');
    await waitFor(() => expect(current()).toBe('step-1'));
    fireEvent.click(screen.getByRole('button', { name: 'Next' }));
    expect(current()).toBe('step-2');
    await screen.findByRole('img', { name: /Saved capture of/ });
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Comment' })); });
    fireEvent.click(await screen.findByRole('button', { name: 'Back to playback' }));
    expect(current()).toBe('step-2');
    fireEvent.click(screen.getByText('Save as flow'));
    fireEvent.change(screen.getByLabelText('Flow name'), { target: { value: 'Buy tea' } });
    fireEvent.click(screen.getByText('Save flow'));
    await screen.findByText('Saved in Flows · Buy tea');
    expect((await repository.listForProject(projectId(alpha.id))).map((flow) => flow.title)).toEqual(['Buy tea']);
    fireEvent.click(screen.getByText('Back to canvas'));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(screen.getByText('Play from here')).toBeTruthy();
  });
});
