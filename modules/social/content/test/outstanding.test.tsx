import { useState } from 'react';
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { FEATURE_HQ_REQUEST_ID, FEATURE_HQ_REFERENCES, FIXTURE_IDS, PortFailure, createFixtureWorkspace, recordCalls, resetSocialSessions, socialSession, useSocialSession, workspaceSnapshot, type SaveDraft } from '../../core';
import { BrandManager, SocialContent } from '..';

// Saves whose reply was lost, while the person keeps typing or tries again. Text must never be dropped and one save
// must never leave two drafts.

afterEach(() => {
  cleanup();
  resetSocialSessions();
  localStorage.removeItem('hq.social.library-panel.v1');
  vi.restoreAllMocks();
});

const lostReply = () => new PortFailure({ kind: 'unknown', attemptedAt: '2026-10-20T12:00:00Z' });

function setup(destination: string, features?: readonly string[]) {
  const fixture = createFixtureWorkspace({ features });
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

it('a new draft that finishes saving after the person moved on leaves them where they are', async () => {
  const h = setup('library/new');
  await screen.findByRole('heading', { name: 'New draft' });
  h.title('Slow save');
  let answer!: () => void;
  const waiting = new Promise<void>((resolve) => { answer = resolve; });
  vi.spyOn(h.recorded.port, 'saveDraft').mockImplementationOnce(async (request) => { await waiting; return h.port.saveDraft(request); });
  h.press('Save draft');
  h.press('Back to all drafts');
  fireEvent.click(await screen.findByRole('button', { name: /^Sourdough starter open day/u }));
  await screen.findByRole('heading', { name: 'Edit draft' });
  const reading = h.body().value;
  await act(async () => { answer(); });
  await waitFor(() => expect(h.stored(() => true).some((draft) => 'title' in draft && draft.title === 'Slow save')).toBe(true));
  expect(h.body().value).toBe(reading);
  h.press('Back to all drafts');
  fireEvent.click(await screen.findByRole('button', { name: 'New draft' }));
  expect((await screen.findByLabelText('Title') as HTMLInputElement).value).toBe('');
});

async function brands(features?: readonly string[]) {
  const fixture = createFixtureWorkspace({ features });
  const session = socialSession('brands');
  const port = { ...fixture.port };
  await session.load(port);
  function Brands() {
    const snapshot = workspaceSnapshot(useSocialSession('brands').state.workspace);
    return snapshot ? <BrandManager session={session} port={port} snapshot={snapshot} /> : null;
  }
  const page = render(<Brands />);
  const name = (value: string) => fireEvent.change(screen.getByLabelText('New brand name'), { target: { value } });
  name('Fernhill Seed Library');
  return {
    fixture, port, name,
    /** Leaves the Brands page and comes back to it. */
    reopen: () => { page.unmount(); render(<Brands />); },
    /** The next request reaches the service only when `arrive` is called; its reply never comes back. */
    delayNext: () => {
      let sent: Parameters<typeof port.addBrand> | undefined;
      vi.spyOn(port, 'addBrand').mockImplementationOnce(async (...request) => { sent = request; throw lostReply(); });
      return { arrive: () => fixture.port.addBrand(...sent!) };
    },
    add: () => fireEvent.click(screen.getByRole('button', { name: 'Add brand' })),
    stored: () => fixture.controls.inspect().brands.filter((brand) => brand.name === 'Fernhill Seed Library'),
  };
}

describe('a new brand whose reply was lost', () => {
  it('is found in the workspace and shown as added', async () => {
    const h = await brands();
    vi.spyOn(h.port, 'addBrand').mockImplementationOnce(async (name) => { await h.fixture.port.addBrand(name); throw lostReply(); });
    h.add();
    expect(await screen.findByText('Added Fernhill Seed Library.')).toBeTruthy();
    expect(within(screen.getByRole('list', { name: 'Brands' })).getAllByText('Fernhill Seed Library')).toHaveLength(1);
    expect((screen.getByLabelText('New brand name') as HTMLInputElement).value).toBe('');
  });

  it('is not added again when the first request arrived before a second try', async () => {
    const h = await brands();
    vi.spyOn(h.port, 'addBrand').mockRejectedValueOnce(lostReply());
    h.add();
    await screen.findByRole('alert');
    await h.fixture.port.addBrand('Fernhill Seed Library');
    h.add();
    expect(await screen.findByText('Added Fernhill Seed Library.')).toBeTruthy();
    expect(h.stored()).toHaveLength(1);
  });

  it('is added on the second try when the first never arrived', async () => {
    const h = await brands();
    vi.spyOn(h.port, 'addBrand').mockRejectedValueOnce(lostReply());
    h.add();
    await screen.findByRole('alert');
    h.add();
    expect(await screen.findByText('Added Fernhill Seed Library.')).toBeTruthy();
    expect(h.stored()).toHaveLength(1);
  });
});

describe('a new brand whose reply was lost, with a service that recognises a repeated request', () => {
  const recognised = [FEATURE_HQ_REQUEST_ID];

  it('is made once, even when the first request arrives after the second try', async () => {
    const h = await brands(recognised);
    const late = h.delayNext();
    h.add();
    await screen.findByRole('alert');
    h.add();
    expect(await screen.findByText('Added Fernhill Seed Library.')).toBeTruthy();
    await late.arrive();
    expect(h.stored()).toHaveLength(1);
  });

  it('is still made once when the person left the page and typed it again', async () => {
    const h = await brands(recognised);
    const late = h.delayNext();
    h.add();
    await screen.findByRole('alert');
    h.reopen();
    h.name('Fernhill Seed Library');
    h.add();
    expect(await screen.findByText('Added Fernhill Seed Library.')).toBeTruthy();
    await late.arrive();
    expect(h.stored()).toHaveLength(1);
  });

  it('is still made once when the page was left before the reply was due', async () => {
    const h = await brands(recognised);
    let sent: Parameters<typeof h.port.addBrand> | undefined;
    vi.spyOn(h.port, 'addBrand').mockImplementationOnce((...request) => { sent = request; return new Promise(() => {}); });
    h.add();
    h.reopen();
    h.name('Fernhill Seed Library');
    h.add();
    expect(await screen.findByText('Added Fernhill Seed Library.')).toBeTruthy();
    await h.fixture.port.addBrand(...sent!);
    expect(h.stored()).toHaveLength(1);
  });

  it('keeps its request while a second try is refused or another brand is added', async () => {
    const h = await brands(recognised);
    const late = h.delayNext();
    h.add();
    await screen.findByRole('alert');
    h.fixture.controls.failNext('addBrand', { kind: 'unavailable' });
    h.add();
    await waitFor(() => expect(screen.getByRole('alert').textContent).toMatch(/unreachable/u));
    h.name('Another brand');
    h.add();
    expect(await screen.findByText('Added Another brand.')).toBeTruthy();
    h.name('Fernhill Seed Library');
    h.add();
    expect(await screen.findByText('Added Fernhill Seed Library.')).toBeTruthy();
    await late.arrive();
    expect(h.stored()).toHaveLength(1);
  });

  it('a second brand with the same name can still be added on purpose', async () => {
    const h = await brands(recognised);
    for (const count of [1, 2]) {
      h.name('Fernhill Seed Library');
      h.add();
      await waitFor(() => expect(h.stored()).toHaveLength(count));
      expect(await screen.findByText('Added Fernhill Seed Library.')).toBeTruthy();
      await waitFor(() => expect((screen.getByRole('button', { name: 'Add brand' }) as HTMLButtonElement).disabled).toBe(false));
    }
  });
});

describe('a new draft whose reply was lost, with a service that recognises a repeated save', () => {
  const features = [FEATURE_HQ_REFERENCES, FEATURE_HQ_REQUEST_ID];

  /** A new draft was sent, its reply was lost, and Check did not find it. */
  async function sentAndNotSeen() {
    const h = setup('library/new', features);
    await screen.findByRole('heading', { name: 'New draft' });
    h.title('Late arrival');
    h.type('First text');
    const late = h.delayNextSave();
    h.press('Save draft');
    expect(await screen.findByText('Save result unknown')).toBeTruthy();
    h.press('Check');
    expect(await screen.findByText(/saving again will not make a second one/u)).toBeTruthy();
    return { ...h, late, mine: () => h.stored((draft) => /First text|Newer text/u.test(draft.body)) };
  }

  it('saving again leaves one draft, even when the first save arrives after it', async () => {
    const h = await sentAndNotSeen();
    h.press('Save draft');
    await screen.findByRole('heading', { name: 'Edit draft' });
    await h.late.arrive();
    expect(h.mine()).toMatchObject([{ title: 'Late arrival', body: 'First text', version: 1 }]);
  });

  it.each(['before', 'after'])('newer text ends up in the one draft when the first save arrives %s saving again', async (when) => {
    const h = await sentAndNotSeen();
    h.type('Newer text');
    h.press('Check');
    await screen.findByText(/saving again will not make a second one/u);
    if (when === 'before') await h.late.arrive();
    h.press('Save draft');
    await screen.findByRole('heading', { name: 'Edit draft' });
    await waitFor(() => expect(h.mine()).toMatchObject([{ title: 'Late arrival', body: 'Newer text' }]));
    if (when === 'after') await h.late.arrive();
    expect(h.mine()).toMatchObject([{ body: 'Newer text' }]);
    expect(h.body().value).toBe('Newer text');
    expect(screen.queryByText('Save result unknown')).toBeNull();
    // The replaced text is never sent again.
    expect(h.recorded.callsOf('content').filter((call) => call.method === 'saveDraft').map((call) => (call.args[0] as SaveDraft).body))
      .not.toContain('First text');
  });

  it('does not overwrite a change made elsewhere to the draft the first save had made', async () => {
    const h = await sentAndNotSeen();
    h.type('Newer text');
    h.press('Check');
    await screen.findByText(/saving again will not make a second one/u);
    const made = await h.late.arrive();
    h.controls.editElsewhere(made.id, { body: 'Newer text from elsewhere' });
    h.press('Save draft');
    expect(await screen.findByText('Changed elsewhere.')).toBeTruthy();
    expect(screen.queryByText(/Could not check/u)).toBeNull();
    expect(h.body().value).toBe('Newer text');
    expect(h.mine()).toMatchObject([{ body: 'Newer text from elsewhere', version: 2 }]);

    // The text continues under the stored draft, so New draft is blank again.
    h.press('Back to all drafts');
    fireEvent.click(await screen.findByRole('button', { name: 'New draft' }));
    await screen.findByRole('heading', { name: 'New draft' });
    expect(h.body().value).toBe('');
    h.press('Back to all drafts');
    fireEvent.click(await screen.findByRole('button', { name: /^Late arrival/u }));
    await waitFor(() => expect(h.body().value).toBe('Newer text'));
    expect(screen.getByText('Changed elsewhere.')).toBeTruthy();
  });

  it('a second lost reply still leaves one draft', async () => {
    const h = await sentAndNotSeen();
    h.loseNextReply();
    h.press('Save draft');
    expect(await screen.findByText('Save result unknown')).toBeTruthy();
    await h.late.arrive();
    h.press('Check');
    await screen.findByText(/A draft with exactly this text now exists/u);
    h.press('Open it');
    await screen.findByRole('heading', { name: 'Edit draft' });
    expect(h.mine()).toHaveLength(1);
  });

  it.each([['had arrived', 2], ['never arrived', 1]] as const)('text refused on saving again can be corrected and saved once, when the first save %s', async (first, version) => {
    const h = await sentAndNotSeen();
    h.type('Newer text');
    h.press('Check');
    await screen.findByText(/saving again will not make a second one/u);
    if (first === 'had arrived') await h.late.arrive();
    h.controls.failNext('saveDraft', { kind: 'invalid', message: 'Unknown brand' });
    h.press('Save draft');
    expect(await screen.findByText(/^Unknown brand/u)).toBeTruthy();
    expect(h.body().value).toBe('Newer text');
    h.press('Save draft');
    await screen.findByRole('heading', { name: 'Edit draft' });
    await waitFor(() => expect(h.mine()).toMatchObject([{ body: 'Newer text', version }]));
  });

  it('a third save after two lost replies with different text still leaves the text as it is now', async () => {
    const h = await sentAndNotSeen();
    h.type('Second text');
    h.press('Check');
    await screen.findByText(/saving again will not make a second one/u);
    await h.late.arrive();
    h.delayNextSave();
    h.press('Save draft');
    expect(await screen.findByText('Save result unknown')).toBeTruthy();
    h.type('Newer text');
    h.press('Check');
    await screen.findByText(/A draft with exactly this text now exists/u);
    h.press('Open it');
    await screen.findByRole('heading', { name: 'Edit draft' });
    expect(h.body().value).toBe('Newer text');
    h.press('Save draft');
    await waitFor(() => expect(h.mine()).toMatchObject([{ body: 'Newer text', version: 2 }]));
    expect(h.stored((draft) => draft.body === 'Second text')).toEqual([]);
  });

  it('“Save mine as a copy” pressed again leaves one copy', async () => {
    const h = setup(`library/${FIXTURE_IDS.openDay}`, features);
    await screen.findByRole('heading', { name: 'Edit draft' });
    h.type('My rewrite');
    h.controls.editElsewhere(FIXTURE_IDS.openDay, { body: 'Their rewrite' });
    h.press('Save draft');
    await screen.findByText('Changed elsewhere.');
    const late = h.delayNextSave();
    h.press('Save mine as a copy');
    expect(await screen.findByText('Save result unknown')).toBeTruthy();
    h.press('Check');
    await screen.findByText(/saving again will not make a second one/u);
    h.press('Save mine as a copy');
    await waitFor(() => expect(screen.queryByText('Save result unknown')).toBeNull());
    await late.arrive();
    expect(h.stored((draft) => draft.body === 'My rewrite')).toHaveLength(1);
    expect(h.stored((draft) => draft.id === FIXTURE_IDS.openDay)[0]).toMatchObject({ body: 'Their rewrite' });
  });
});
