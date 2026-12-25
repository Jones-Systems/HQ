import { useState } from 'react';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { createFixtureWorkspace, recordCalls, resetSocialSessions, socialSession } from '../../core';
import { SocialContent } from '..';

afterEach(() => { cleanup(); resetSocialSessions(); });
const NOW = () => new Date('2026-10-20T12:00:00Z');
const TITLE = 'Autumn blend tasting notes';

function start() {
  const fixture = createFixtureWorkspace();
  const recorded = recordCalls(fixture.port);
  function Host() {
    const [current, setCurrent] = useState('library');
    return <SocialContent port={recorded.port} projectId="fixture-project" destination={current} now={NOW} navigate={setCurrent} />;
  }
  render(<Host />);
  return { fixture, recorded };
}
const session = () => socialSession('fixture-project');
const editorId = () => Object.keys(session().getState().editors).find((key) => !key.startsWith('change:'));
function show(label: string) {
  const load = session().getState().workspace;
  const id = editorId();
  const stored = load.status === 'ready' ? load.snapshot.content.find((d) => d.id === id) : null;
  const editor = id ? session().getState().editors[id] : undefined;
  console.log(`${label}: stored v${stored?.version} archived ${stored?.archived} | editor v${editor?.base?.version} archived ${editor?.base?.archived} status ${editor?.status}`);
}
async function menu(name: string) {
  fireEvent.click(screen.getByRole('button', { name: `Actions for ${TITLE}` }));
  fireEvent.click(await screen.findByRole('menuitem', { name }));
}
async function editAndSave(label: string) {
  fireEvent.change(screen.getByRole('textbox', { name: 'Title' }), { target: { value: `${TITLE}, revised` } });
  fireEvent.click(screen.getByRole('button', { name: 'Save draft' }));
  await waitFor(() => expect(session().getState().editors[editorId()!]?.status).not.toBe('saving'));
  const conflict = !!screen.queryByText(/Changed elsewhere/);
  console.log(`${label}: after the save, conflict notice ${conflict}, status ${session().getState().editors[editorId()!]?.status}`);
  return conflict;
}

describe('archive, undo and restore of the open draft', () => {
  it('archive', async () => {
    start();
    fireEvent.click(await screen.findByRole('button', { name: new RegExp(`^${TITLE}`) }));
    await screen.findByRole('textbox', { name: 'Title' });
    await menu('Archive'); await screen.findByText(/^Archived /); show('archive');
    expect(await editAndSave('archive')).toBe(false);
  });
  it('archive then undo', async () => {
    start();
    fireEvent.click(await screen.findByRole('button', { name: new RegExp(`^${TITLE}`) }));
    await screen.findByRole('textbox', { name: 'Title' });
    await menu('Archive'); await screen.findByText(/^Archived /);
    fireEvent.click(screen.getByRole('button', { name: 'Undo' }));
    await screen.findByText(/^Restored /); show('undo');
    expect(await editAndSave('undo')).toBe(false);
  });
  it('restore an archived draft that is open', async () => {
    start();
    fireEvent.click(await screen.findByRole('button', { name: new RegExp(`^${TITLE}`) }));
    await screen.findByRole('textbox', { name: 'Title' });
    await menu('Archive'); await screen.findByText(/^Archived /);
    // List archived drafts and start again from the archived record, as a fresh page would.
    const { act } = await import('@testing-library/react');
    act(() => { session().setView('library', { brand: 'all', channel: 'all', planned: 'all', archived: 'all', query: '' }); session().closeEditor(editorId()!); });
    await screen.findByRole('textbox', { name: 'Title' });
    show('reopened');
    await menu('Restore'); await screen.findByText(/^Restored /); show('restore');
    expect(await editAndSave('restore')).toBe(false);
  });
  it('text typed while the archive is being saved', async () => {
    let release = () => {};
    const gate = new Promise<void>((resolve) => { release = resolve; });
    const fixture = createFixtureWorkspace();
    const port = { ...fixture.port, saveDraft: async (request: never) => { if ((request as { archived: number }).archived === 1) await gate; return fixture.port.saveDraft(request); } };
    function Host() {
      const [current, setCurrent] = useState('library');
      return <SocialContent port={port as never} projectId="fixture-project" destination={current} now={NOW} navigate={setCurrent} />;
    }
    render(<Host />);
    fireEvent.click(await screen.findByRole('button', { name: new RegExp(`^${TITLE}`) }));
    await screen.findByRole('textbox', { name: 'Title' });
    await menu('Archive');
    fireEvent.change(await screen.findByRole('textbox', { name: 'Title' }), { target: { value: `${TITLE}, typed meanwhile` } });
    release();
    await screen.findByText(/^Archived /); show('typed');
    expect((screen.getByRole('textbox', { name: 'Title' }) as HTMLInputElement).value).toBe(`${TITLE}, typed meanwhile`);
    fireEvent.click(screen.getByRole('button', { name: 'Save draft' }));
    await waitFor(() => expect(session().getState().editors[editorId()!]?.status).not.toBe('saving'));
    show('typed, saved');
    expect(screen.queryByText(/Changed elsewhere/)).toBeNull();
  });
});
