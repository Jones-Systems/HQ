import { act, cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { FIXTURE_IDS, createFixtureWorkspace, resetSocialSessions } from '../../core';
import { SocialContent } from '../../content';
import { shortTime, syncState } from '../../ui';
import { SocialDomain } from '..';

// HQ can stay open for days. A time or a "Today" from an earlier day must not read as today's.

afterEach(() => { cleanup(); resetSocialSessions(); vi.useRealTimers(); });

const context = { id: 'fixture-project', name: 'Fixture' };

describe('Social across midnight', () => {
  it('a workspace read on an earlier day says which day', async () => {
    const snapshot = await createFixtureWorkspace({ clock: () => new Date(2026, 9, 20, 15, 4) }).port.snapshot();
    vi.useFakeTimers({ now: new Date(2026, 9, 20, 18, 0) });
    expect(syncState({ status: 'ready', snapshot }, false).label).toBe('Synced 3:04 PM');
    vi.setSystemTime(new Date(2026, 9, 21, 9, 0));
    expect(syncState({ status: 'ready', snapshot }, false).label).toBe('Synced Oct 20, 3:04 PM');
    expect(syncState({ status: 'error', error: { kind: 'unavailable' }, last: snapshot }, false).label).toBe('Offline · last synced Oct 20, 3:04 PM');
    vi.setSystemTime(new Date(2027, 0, 2, 9, 0));
    expect(shortTime(snapshot.observedAt)).toBe('Oct 20, 2026, 3:04 PM');
  });

  it('a draft saved on an earlier day says which day', async () => {
    const { port, controls } = createFixtureWorkspace({ clock: () => new Date(2026, 9, 1, 14, 31) });
    controls.editElsewhere(FIXTURE_IDS.openDay);
    vi.useFakeTimers({ now: new Date(2026, 9, 21, 9, 0), toFake: ['Date'] });
    render(<SocialContent port={port} projectId="fixture-project" destination={`library/${FIXTURE_IDS.openDay}`} navigate={() => {}} />);
    expect(await screen.findByText(/^Saved v\d+ · Oct 1, 2:31 PM$/u)).toBeTruthy();
  });

  it('Overview moves Today on when the day changes', async () => {
    const { port } = createFixtureWorkspace();
    let clock = new Date(2026, 9, 24, 23, 59, 30);
    const now = () => clock;
    vi.useFakeTimers();
    render(<SocialDomain context={context as never} destination="overview" appearance="light" now={now}
      desktop={{ platform: 'browser', versions: { electron: null } }} port={port} navigate={() => {}} />);
    await act(async () => { await vi.advanceTimersByTimeAsync(0); });
    expect(screen.getByText(/· Today$/u)).toBeTruthy();
    clock = new Date(2026, 9, 25, 0, 0, 30);
    await act(async () => { await vi.advanceTimersByTimeAsync(60_000); });
    expect(screen.queryByText(/· Today$/u)).toBeNull();
  });
});
