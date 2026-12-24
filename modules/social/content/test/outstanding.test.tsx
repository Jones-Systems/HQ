import { useState } from 'react';
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { FIXTURE_IDS, PortFailure, createFixtureWorkspace, recordCalls, resetSocialSessions, type SaveDraft } from '../../core';
import { SocialContent } from '..';

// Saves whose reply was lost, while the person keeps typing or tries again. Text must never be dropped and one save
// must never leave two drafts.

afterEach(() => {
  cleanup();
  resetSocialSessions();
  localStorage.removeItem('hq.social.library-panel.v1');
  vi.restoreAllMocks();
});

const lostReply = () => new PortFailure({ kind: 'unknown', attemptedAt: '2026-10-20T12:00:00Z' });

function setup(destination: string) {
  const fixture = createFixtureWorkspace();
  const recorded = recordCalls(fixture.port);
  function Mount() {
    const [current, setCurrent] = useState(destination);
    return <SocialContent port={recorded.port} projectId="fixture-project" destination={current} now={() => new Date('2026-10-20T12:00:00Z')} navigate={setCurrent} />;
  }
  render(<Mount />);
  const body = () => screen.getByLabelText('Body') as HTMLTextAreaElement;
  return {
    ...fixture, recorded, body,
    type: (value: string) => fireEvent.change(body(), { target: { value } }),
    title: (value: string) => fireEvent.change(screen.getByLabelText('Title'), { target: { value } }),
    press: (name: string | RegExp) => fireEvent.click(screen.getByRole('button', { name })),
    /** The service stores the next save, but its reply is lost. */
    loseNextReply: () => vi.spyOn(recorded.port, 'saveDraft').mockImplementationOnce(async (request) => { await fixture.port.saveDraft(request); throw lostReply(); }),
    /** The next save reaches the service only when `arrive` is called. */
    delayNextSave: () => {
      let request: SaveDraft | undefined;
      vi.spyOn(recorded.port, 'saveDraft').mockImplementationOnce(async (sent) => { request = sent; throw lostReply(); });
      return { arrive: () => fixture.port.saveDraft(request!) };
    },
    stored: (match: (draft: { id: string; body: string }) => boolean) => fixture.controls.inspect().content.filter(match),
  };
}

describe('a Social save whose reply was lost', () => {
  it('keeps text typed while Check is still reading', async () => {
    const h = setup(`library/${FIXTURE_IDS.openDay}`);
    await screen.findByRole('heading', { name: 'Edit draft' });
    const before = h.body().value;
    h.loseNextReply();
    h.press('Archive');
    expect(await screen.findByText('Save result unknown')).toBeTruthy();
    let answer!: () => void;
    const waiting = new Promise<void>((resolve) => { answer = resolve; });
    vi.spyOn(h.recorded.port, 'snapshot').mockImplementationOnce(async () => { const read = await h.port.snapshot(); await waiting; return read; });
    h.press('Check');
    h.type(`${before} Typed during Check.`);
    await act(async () => { answer(); });
    await screen.findByRole('button', { name: 'Restore' });
    expect(h.body().value).toBe(`${before} Typed during Check.`);
    expect(screen.queryByText('Changed elsewhere.')).toBeNull();

    h.press('Save draft');
    await waitFor(() => expect(h.stored((draft) => draft.id === FIXTURE_IDS.openDay)[0]).toMatchObject({ body: `${before} Typed during Check.`, archived: 1, version: 3 }));
  });

  it('“Save mine as a copy” is found by Check instead of making a second copy', async () => {
    const h = setup(`library/${FIXTURE_IDS.openDay}`);
    await screen.findByRole('heading', { name: 'Edit draft' });
    h.type('My rewrite');
    h.controls.editElsewhere(FIXTURE_IDS.openDay, { body: 'Their rewrite' });
    h.press('Save draft');
    await screen.findByText('Changed elsewhere.');
    h.loseNextReply();
    h.press('Save mine as a copy');
    expect(await screen.findByText('Save result unknown')).toBeTruthy();
    h.press('Check');
    expect(await screen.findByText(/A draft with exactly this text now exists/u)).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Save mine as a copy' })).toBeNull();
    h.press('Open it');
    await waitFor(() => expect(h.body().value).toBe('My rewrite'));
    expect(h.stored((draft) => draft.body === 'My rewrite')).toHaveLength(1);
    expect(h.stored((draft) => draft.id === FIXTURE_IDS.openDay)[0]).toMatchObject({ body: 'Their rewrite' });
  });

  it('a new draft that arrives after Check is not made a second time by saving again', async () => {
    const h = setup('library/new');
    await screen.findByRole('heading', { name: 'New draft' });
    h.title('Late arrival');
    h.type('Only once');
    const late = h.delayNextSave();
    h.press('Save draft');
    expect(await screen.findByText('Save result unknown')).toBeTruthy();
    h.press('Check');
    expect(await screen.findByText(/may still arrive/u)).toBeTruthy();
    expect(screen.queryByText(/the save did not happen/u)).toBeNull();
    await late.arrive();
    h.press('Save draft');
    expect(await screen.findByText(/A draft with exactly this text now exists/u)).toBeTruthy();
    expect(h.stored((draft) => draft.body === 'Only once')).toHaveLength(1);
  });

  it('text added to a new draft since the lost save moves onto the stored draft', async () => {
    const h = setup('library/new');
    await screen.findByRole('heading', { name: 'New draft' });
    h.title('Kept title');
    h.type('First part.');
    h.loseNextReply();
    h.press('Save draft');
    expect(await screen.findByText('Save result unknown')).toBeTruthy();
    h.type('First part. Second part.');
    h.press('Check');
    await screen.findByText(/now exists/u);
    h.press('Open it');
    await screen.findByRole('heading', { name: 'Edit draft' });
    expect(h.body().value).toBe('First part. Second part.');
    h.press('Save draft');
    await waitFor(() => expect(h.stored((draft) => draft.body === 'First part. Second part.')).toHaveLength(1));
    expect(h.stored((draft) => draft.body === 'First part.')).toEqual([]);
  });

  it('an earlier save that arrives late is not reported as someone else’s change', async () => {
    const h = setup(`library/${FIXTURE_IDS.openDay}`);
    await screen.findByRole('heading', { name: 'Edit draft' });
    h.type('Mine');
    const late = h.delayNextSave();
    h.press('Save draft');
    expect(await screen.findByText('Save result unknown')).toBeTruthy();
    h.press('Check');
    expect(await screen.findByText(/the save did not happen/u)).toBeTruthy();
    await late.arrive();
    h.press('Save draft');
    expect(await screen.findByText('Checked: your save was stored.')).toBeTruthy();
    expect(screen.queryByText('Changed elsewhere.')).toBeNull();
    expect(h.body().value).toBe('Mine');
  });

  it('text typed while the other version loads is kept', async () => {
    const h = setup(`library/${FIXTURE_IDS.openDay}`);
    await screen.findByRole('heading', { name: 'Edit draft' });
    h.type('Mine');
    h.controls.editElsewhere(FIXTURE_IDS.openDay, { body: 'Theirs' });
    h.press('Save draft');
    await screen.findByText('Changed elsewhere.');
    let answer!: () => void;
    const waiting = new Promise<void>((resolve) => { answer = resolve; });
    vi.spyOn(h.recorded.port, 'snapshot').mockImplementationOnce(async () => { const read = await h.port.snapshot(); await waiting; return read; });
    h.press('Load their version');
    fireEvent.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Load their version' }));
    h.type('Mine, and more');
    await act(async () => { answer(); });
    expect(await screen.findByText(/Your text is kept here\./u)).toBeTruthy();
    expect(h.body().value).toBe('Mine, and more');
  });

  it('archiving from the list checks the result instead of reporting a failure', async () => {
    const h = setup('library');
    h.loseNextReply();
    fireEvent.click(await screen.findByRole('button', { name: 'Actions for Sourdough starter open day' }));
    fireEvent.click(screen.getByRole('menuitem', { name: 'Archive' }));
    expect(await screen.findByText('Archived “Sourdough starter open day”.')).toBeTruthy();
    expect(screen.queryByRole('button', { name: /^Sourdough starter open day/u })).toBeNull();
  });

  it('archiving from the list says when the result is still unknown', async () => {
    const h = setup('library');
    h.loseNextReply();
    await screen.findByRole('button', { name: 'Actions for Sourdough starter open day' });
    vi.spyOn(h.recorded.port, 'snapshot').mockRejectedValueOnce(new PortFailure({ kind: 'unavailable' }));
    fireEvent.click(screen.getByRole('button', { name: 'Actions for Sourdough starter open day' }));
    fireEvent.click(screen.getByRole('menuitem', { name: 'Archive' }));
    expect(await screen.findByText('Archive result unknown for “Sourdough starter open day”.')).toBeTruthy();
    expect(screen.queryByText(/^Could not archive/u)).toBeNull();
  });
});
