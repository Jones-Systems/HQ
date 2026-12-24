import { createElement } from 'react';
import { act, cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createFixtureWorkspace } from '../fixture';
import { FIXTURE_IDS } from '../fixtures/workspace';
import type { SocialWorkspacePort } from '../port';
import { recordCalls } from '../recorder';
import { MESSAGES } from '../validate';
import { isDirty, resetSocialSessions, socialSession, useSocialSession, workspaceSnapshot } from '../session';

afterEach(() => {
  cleanup();
  resetSocialSessions();
});

function Editor({ projectId }: { projectId: string }) {
  const { state } = useSocialSession(projectId);
  return createElement('output', null, state.editors.note?.fields.body ?? 'no editor');
}

const NEW_DRAFT = { title: 'Unsaved', body: '', brand_id: 'default', channel: 'General' as const, planned_date: '', archived: 0 as const };

describe('Social session state', () => {
  it('keeps unsaved text across a module remount, per project', () => {
    const first = render(createElement(Editor, { projectId: 'project-a' }));
    act(() => {
      socialSession('project-a').openEditor('note', null, NEW_DRAFT);
      socialSession('project-a').editDraft('note', { body: 'Half-written thought' });
    });
    expect(screen.getByText('Half-written thought')).toBeTruthy();
    first.unmount();

    render(createElement(Editor, { projectId: 'project-a' }));
    expect(screen.getByText('Half-written thought')).toBeTruthy();
    cleanup();
    render(createElement(Editor, { projectId: 'project-b' }));
    expect(screen.getByText('no editor')).toBeTruthy();
  });

  it('never replaces an open editor when it is opened again', () => {
    const session = socialSession('p');
    session.openEditor('note', null, NEW_DRAFT);
    session.editDraft('note', { body: 'Mine' });
    session.openEditor('note', null, { ...NEW_DRAFT, body: 'Other' });
    expect(session.getState().editors.note?.fields.body).toBe('Mine');
  });

  it('keeps text on conflict, then saves it as a copy without overwriting the other version', async () => {
    const { port, controls } = createFixtureWorkspace();
    const session = socialSession('p');
    await session.load(port);
    session.openEditor('d', workspaceSnapshot(session.getState().workspace)!.content.find((item) => item.id === FIXTURE_IDS.autumnBlend)!);
    session.editDraft('d', { body: 'My version' });
    const theirs = controls.editElsewhere(FIXTURE_IDS.autumnBlend, { body: 'Their version' });

    expect(await session.saveEditor(port, 'd')).toBeNull();
    const editor = session.getState().editors.d!;
    expect(editor).toMatchObject({ status: 'conflict', error: { kind: 'conflict', message: MESSAGES.conflict }, fields: { body: 'My version' } });

    const copy = await session.saveAsCopy(port, 'd');
    expect(copy).toMatchObject({ body: 'My version', version: 1 });
    expect(copy!.id).not.toBe(FIXTURE_IDS.autumnBlend);
    expect(controls.inspect().content.find((item) => item.id === FIXTURE_IDS.autumnBlend)).toEqual(theirs);
  });

  it('reopens the latest copy on request', async () => {
    const { port, controls } = createFixtureWorkspace();
    const session = socialSession('p');
    await session.load(port);
    session.openEditor('d', workspaceSnapshot(session.getState().workspace)!.content.find((item) => item.id === FIXTURE_IDS.openDay)!);
    session.editDraft('d', { body: 'Mine' });
    controls.editElsewhere(FIXTURE_IDS.openDay, { body: 'Theirs' });
    await session.saveEditor(port, 'd');
    const latest = await session.reopenLatest(port, 'd');
    expect(latest?.body).toBe('Theirs');
    expect(session.getState().editors.d).toMatchObject({ status: 'editing', fields: { body: 'Theirs' } });
    expect(isDirty(session.getState().editors.d!)).toBe(false);
  });

  it('keeps the conflicted text and the conflict when reloading the latest copy fails', async () => {
    const { port, controls } = createFixtureWorkspace();
    const session = socialSession('p');
    await session.load(port);
    session.openEditor('d', workspaceSnapshot(session.getState().workspace)!.content.find((item) => item.id === FIXTURE_IDS.openDay)!);
    session.editDraft('d', { body: 'Mine' });
    controls.editElsewhere(FIXTURE_IDS.openDay, { body: 'Theirs' });
    await session.saveEditor(port, 'd');
    controls.setUnavailable(true);
    expect(await session.reopenLatest(port, 'd')).toBeNull();
    expect(session.getState().editors.d).toMatchObject({ status: 'conflict', fields: { body: 'Mine' } });
    expect(session.getState().workspace).toMatchObject({ status: 'error', error: { kind: 'unavailable' } });
  });

  it('keeps the last snapshot visible as stale when a reload fails', async () => {
    const { port, controls } = createFixtureWorkspace();
    const session = socialSession('p');
    await session.load(port);
    controls.setUnavailable(true);
    await session.load(port);
    const load = session.getState().workspace;
    expect(load.status).toBe('error');
    expect(load).toMatchObject({ error: { kind: 'unavailable' }, last: { observedAt: expect.any(String) } });
  });

  /** A port whose next workspace reads are answered in the test's order, each with what was stored when it was asked. */
  function heldReads(port: SocialWorkspacePort) {
    const releases: (() => void)[] = [];
    const held: SocialWorkspacePort = {
      ...port,
      snapshot: async () => {
        const stored = await port.snapshot();
        await new Promise<void>((resolve) => { releases.push(resolve); });
        return stored;
      },
    };
    return { held, release: async (index: number) => { await vi.waitFor(() => expect(releases.length).toBeGreaterThan(index)); releases[index]!(); } };
  }

  it('keeps a draft saved during a refresh when the older refresh answers afterwards', async () => {
    const { port } = createFixtureWorkspace();
    const session = socialSession('p');
    await session.load(port);
    const { held, release } = heldReads(port);
    const refresh = session.load(held);
    await vi.waitFor(() => expect(session.getState().workspace.status).toBe('loading'));
    await Promise.resolve();

    session.openEditor('new', null, NEW_DRAFT);
    const created = await session.saveEditor(held, 'new');
    session.openEditor('d', workspaceSnapshot(session.getState().workspace)!.content.find((item) => item.id === FIXTURE_IDS.openDay)!);
    session.editDraft('d', { body: 'Saved during the refresh' });
    const changed = await session.saveEditor(held, 'd');
    expect(workspaceSnapshot(session.getState().workspace)!.content).toEqual(expect.arrayContaining([created, changed]));

    await release(0);
    await refresh;
    const { content } = workspaceSnapshot(session.getState().workspace)!;
    expect(content).toEqual(expect.arrayContaining([created, changed]));
    expect(content.filter((item) => item.id === FIXTURE_IDS.openDay)).toHaveLength(1);
  });

  it('answers a load asked for during another with a read made after it was asked', async () => {
    const { port } = createFixtureWorkspace();
    const session = socialSession('p');
    const { held, release } = heldReads(port);
    const first = session.load(held);
    await release(0).then(() => undefined);
    await first;

    const older = session.load(held);
    await vi.waitFor(() => expect(session.getState().workspace.status).toBe('loading'));
    await new Promise((resolve) => setTimeout(resolve, 0));
    const brand = await port.addBrand('Added while loading');
    const after = session.load(held);
    void release(1);
    void release(2);
    await Promise.all([older, after]);
    expect(workspaceSnapshot(session.getState().workspace)!.brands).toContainEqual(brand);
  });

  it('makes no execution call from loading, editing or saving', async () => {
    const recorded = recordCalls(createFixtureWorkspace().port);
    const session = socialSession('p');
    await session.load(recorded.port);
    session.openEditor('n', null, NEW_DRAFT);
    await session.saveEditor(recorded.port, 'n');
    session.setView('library', { channel: 'X' });
    expect(recorded.callsOf('execution')).toEqual([]);
    expect(session.getState().view.library).toEqual({ channel: 'X' });
  });
});
