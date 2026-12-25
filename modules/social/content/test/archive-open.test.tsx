import { useState } from 'react';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { createFixtureWorkspace, recordCalls, resetSocialSessions, socialSession } from '../../core';
import { SocialContent } from '..';

afterEach(() => { cleanup(); resetSocialSessions(); });
const NOW = () => new Date('2026-10-20T12:00:00Z');

describe('harden: archive the open draft', () => {
  it('rests the reopened editor on the archived version, so the next save is not a conflict', async () => {
    const fixture = createFixtureWorkspace();
    const recorded = recordCalls(fixture.port);
    function Host() {
      const [current, setCurrent] = useState('library');
      return <SocialContent port={recorded.port} projectId="fixture-project" destination={current} now={NOW} navigate={setCurrent} />;
    }
    render(<Host />);
    fireEvent.click(await screen.findByRole('button', { name: /^Autumn blend tasting notes/ }));
    await screen.findByRole('textbox', { name: 'Title' });
    fireEvent.click(screen.getByRole('button', { name: 'Actions for Autumn blend tasting notes' }));
    fireEvent.click(await screen.findByRole('menuitem', { name: 'Archive' }));
    await screen.findByText(/^Archived “Autumn blend/);
    const title = screen.getByRole('textbox', { name: 'Title' }) as HTMLInputElement;
    const session = socialSession('fixture-project');
    const load = session.getState().workspace;
    const id = Object.keys(session.getState().editors).find((key) => !key.startsWith('change:'))!;
    const stored = load.status === 'ready' ? load.snapshot.content.find((d) => d.id === id)! : null;
    console.log('stored v', stored?.version, 'archived', stored?.archived, '| editor base v', session.getState().editors[id]?.base?.version, 'archived', session.getState().editors[id]?.base?.archived);
    fireEvent.change(title, { target: { value: 'Autumn blend tasting notes, revised' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save draft' }));
    await waitFor(() => expect(session.getState().editors[id]?.status).not.toBe('saving'));
    expect(screen.queryByText(/Changed elsewhere/)).toBeNull();
    expect(session.getState().editors[id]?.status).toBe('editing');
  });
});
