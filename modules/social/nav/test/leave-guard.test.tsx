import { act, cleanup, render, screen } from '@testing-library/react';
import { ToastViewport, toastStore } from '@hq/ui';
import { afterEach, expect, it } from 'vitest';
import { FIXTURE_PROJECT_ID, resetSocialSessions, socialSession, type DraftFields } from '../../core';
import { createWorkbenchFixture } from '../../workbench/fixtures/examples';
import { SocialDomain } from '..';

const BLANK = { brand_id: 'default', channel: 'General', title: '', body: '' } as DraftFields;
const KEYS = ['new', 'other'];

afterEach(() => {
  act(() => { for (const key of KEYS) socialSession(FIXTURE_PROJECT_ID).closeEditor(key); });
  act(() => toastStore.dismiss());
  cleanup();
  resetSocialSessions();
});

function open(example = false) {
  const { port } = createWorkbenchFixture({});
  const show = (social: boolean) => (
    <>
      {social && <SocialDomain context={{ id: FIXTURE_PROJECT_ID, name: 'Larkspur project' }} destination="channels" navigate={() => {}} appearance="light"
        desktop={{ platform: 'browser', versions: { electron: null } }} port={port} example={example} />}
      <ToastViewport />
    </>
  );
  const view = render(show(true));
  return { session: socialSession(FIXTURE_PROJECT_ID), leaveSocial: () => view.rerender(show(false)) };
}

/** What HQ asks the window before it quits, closes or reloads. True: it may go. */
function mayLeave(): boolean {
  let allowed = true;
  act(() => { allowed = window.dispatchEvent(new Event('beforeunload', { cancelable: true })); });
  return allowed;
}

it('holds the first attempt to leave with an unsaved draft and says so, also from another domain', () => {
  const { session, leaveSocial } = open();
  expect(mayLeave()).toBe(true);
  act(() => { session.openEditor('new', null, { ...BLANK, title: 'Spring sale' }); });
  leaveSocial();
  expect(mayLeave()).toBe(false);
  expect(screen.getByText('A Social draft is not saved')).toBeTruthy();
  // The person was told, and chose to go.
  expect(mayLeave()).toBe(true);
  // Once the notice is gone, a later quit is a new question.
  act(() => toastStore.dismiss());
  expect(mayLeave()).toBe(false);
});

it('asks again once more has been typed, and not after the draft is closed', () => {
  const { session } = open();
  act(() => { session.openEditor('new', null, { ...BLANK, body: 'Doors open' }); session.openEditor('other', null, { ...BLANK, title: 'Second' }); });
  expect(mayLeave()).toBe(false);
  expect(screen.getByText('2 Social drafts are not saved')).toBeTruthy();
  act(() => session.editDraft('new', { body: 'Doors open at nine' }));
  expect(mayLeave()).toBe(false);
  act(() => { for (const key of KEYS) session.closeEditor(key); });
  expect(toastStore.getSnapshot()).toEqual([]);
  expect(mayLeave()).toBe(true);
});

it('does not hold for a new draft nobody typed in, or for the example workspace', () => {
  const { session } = open(true);
  act(() => { session.openEditor('new', null, { ...BLANK, title: 'Example' }); });
  expect(mayLeave()).toBe(true);
  cleanup();
  act(() => session.closeEditor('new'));
  open();
  act(() => { session.openEditor('new', null, BLANK); });
  expect(mayLeave()).toBe(true);
});
