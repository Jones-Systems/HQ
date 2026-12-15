import { SERVICE_DOMAINS } from '../../../../apps/desktop/src/services/domains';
/// <reference path="../../../../apps/desktop/src/environment.d.ts" />
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import SocialDefault, { SocialModule } from '@hq/social';
import { App } from '../../../../apps/desktop/src/App';
import { MODULES } from '../../../../apps/desktop/src/modules';
import { localToday, monthLabel, shiftMonth } from '../../content';
import { FIXTURE_IDS, recordCalls, resetSocialSessions, type RecordedPort } from '../../core';
const { createWorkbenchFixture } = await vi.importActual<typeof import('../../workbench/fixtures/examples')>('../../workbench/fixtures/examples');
import { setSocialWorkspacePort } from '..';

/**
 * test.social-domain.001: the actual Social descriptor mounts through T0's registry inside the real shell
 * (`App` → `MODULES.social`), which remounts the module on every domain switch. Every Social port call is
 * recorded, so restoration is proved with zero execution and no writes.
 */

let recorded: RecordedPort;

beforeEach(() => {
  Object.defineProperty(window, 'hqServices', { configurable: true, value: {
    config: { status: async () => ({ configured: false, policy: 'ok', transport: null }) },
    social: { call: async () => ({ ok: false, kind: 'unavailable' }) },
    work: { call: async () => ({ ok: false, kind: 'unavailable' }) },
  } });
  window.localStorage.clear();
  resetSocialSessions();
  recorded = recordCalls(createWorkbenchFixture().port);
  fixtureRecorder.port = recorded.port;
  setSocialWorkspacePort(recorded.port);
});

afterEach(() => {
  Reflect.deleteProperty(window, 'hqServices');
  cleanup();
  resetSocialSessions();
  setSocialWorkspacePort(null);
  delete document.documentElement.dataset.theme;
});

const rail = () => within(document.querySelector<HTMLElement>('nav[aria-label="Domains"]')!);
const socialNav = () => within(document.querySelector<HTMLElement>('nav[aria-label="Social sections"]')!);
const side = () => within(document.querySelector<HTMLElement>('aside[aria-label="Social workspace"]')!);
const main = () => document.querySelector<HTMLElement>('main')!;
const writes = () => recorded.calls().filter((call) => call.method !== 'snapshot' && call.class === 'content');

const sharedUser = userEvent.setup();

async function switchDomain(name: 'Design' | 'Social' | 'Work') {
  const button = rail().getByRole('button', { name });
  await act(async () => { await sharedUser.click(button); });
  expect(button.getAttribute('aria-current')).toBe('page');
}

/** Design → Social → Work → Social, checking the module really remounted each time. */
async function roundTrip(check: () => Promise<void> | void) {
  const before = main().firstElementChild;
  await switchDomain('Design');
  expect(await screen.findByRole('navigation', { name: 'Design' })).toBeTruthy();
  await switchDomain('Social');
  expect(main().firstElementChild).not.toBe(before);
  await check();
  const second = main().firstElementChild;
  await switchDomain('Work');
  expect(screen.queryByRole('navigation', { name: 'Social sections' })).toBeNull();
  await switchDomain('Social');
  expect(main().firstElementChild).not.toBe(second);
  await check();
}

describe('Social descriptor in the T0 registry', () => {
  it('is the registry entry for the social domain, as a named and a default export', () => {
    expect(MODULES.social).toBe(SERVICE_DOMAINS.Social);
    expect(SocialDefault).toBe(SocialModule);
  });

  it('mounts under the shell context with the shell destination and labels the example workspace', async () => {
    render(<App />);
    await switchDomain('Social');
    expect(await screen.findByRole('heading', { level: 1, name: 'Overview' })).toBeTruthy();
    expect(socialNav().getByRole('button', { name: 'Overview' }).getAttribute('aria-current')).toBe('page');
    expect(screen.getByRole('button', { name: /^Example workspace/u })).toBeTruthy();
    expect(screen.getByText(/^Fictional example workspace/u)).toBeTruthy();
    expect(within(screen.getByRole('region', { name: 'What Social can do here' })).getByText(/^No account connection, posting, live collection or scheduling\./u)).toBeTruthy();
    expect(recorded.callsOf('execution')).toHaveLength(0);
  });

  it('restores page, filters, selection, brand and unsaved text across Design → Social → Work → Social with zero execution', async () => {
    render(<App />);
    await switchDomain('Social');
    await screen.findByRole('heading', { level: 1, name: 'Overview' });

    fireEvent.change(side().getByLabelText('Brand'), { target: { value: FIXTURE_IDS.larkspur } });
    await sharedUser.click(socialNav().getByRole('button', { name: 'Library' }));
    const filters = within(await screen.findByRole('group', { name: 'Filter drafts' }));
    fireEvent.change(filters.getByLabelText('Channel'), { target: { value: 'LinkedIn' } });
    fireEvent.change(filters.getByLabelText('Search'), { target: { value: 'autumn' } });
    await sharedUser.click(screen.getByRole('button', { name: /^Autumn blend tasting notes/u }));
    const body = await screen.findByLabelText('Body') as HTMLTextAreaElement;
    body.focus();
    fireEvent.change(body, { target: { value: `${body.value} A fourth cup for November.` } });
    const callsBefore = recorded.calls().length;

    await roundTrip(async () => {
      expect(socialNav().getByRole('button', { name: 'Library' }).getAttribute('aria-current')).toBe('page');
      expect((side().getByLabelText('Brand') as HTMLSelectElement).value).toBe(FIXTURE_IDS.larkspur);
      const group = within(await screen.findByRole('group', { name: 'Filter drafts' }));
      expect((group.getByLabelText('Brand') as HTMLSelectElement).value).toBe(FIXTURE_IDS.larkspur);
      expect((group.getByLabelText('Channel') as HTMLSelectElement).value).toBe('LinkedIn');
      expect((group.getByLabelText('Search') as HTMLInputElement).value).toBe('autumn');
      expect((screen.getByLabelText('Title') as HTMLInputElement).value).toBe('Autumn blend tasting notes');
      expect((screen.getByLabelText('Body') as HTMLTextAreaElement).value).toBe('Three cups, three steeping times. Which one tastes like October? A fourth cup for November.');
      expect(screen.getAllByText('Unsaved changes').length).toBeGreaterThan(0);
    });

    // The remounts reused the session: no further reads, no writes, no execution.
    expect(recorded.calls().length).toBe(callsBefore);
    expect(recorded.calls().filter((call) => call.method === 'snapshot')).toHaveLength(1);
    expect(writes()).toHaveLength(0);
    expect(recorded.callsOf('execution')).toHaveLength(0);
  });

  it('restores a workbench draft and remembers each section destination with zero execution', async () => {
    render(<App />);
    await switchDomain('Social');
    await screen.findByRole('heading', { level: 1, name: 'Overview' });
    await sharedUser.click(socialNav().getByRole('button', { name: 'Workbenches' }));
    await sharedUser.click(await screen.findByRole('button', { name: 'Open Writing studio' }));
    await screen.findByRole('heading', { level: 1, name: 'Writing studio' });
    const roughNotes = screen.getByLabelText('Rough notes');
    roughNotes.focus();
    fireEvent.change(roughNotes, { target: { value: 'A cupping hour, kept across domains' } });

    const nextMonth = monthLabel(shiftMonth(localToday(new Date()).slice(0, 7), 1));
    await sharedUser.click(socialNav().getByRole('button', { name: 'Calendar' }));
    await sharedUser.click(await screen.findByRole('button', { name: 'Next month' }));
    await screen.findByRole('heading', { level: 2, name: nextMonth });
    await sharedUser.click(socialNav().getByRole('button', { name: 'Workbenches' }));
    await screen.findByRole('heading', { level: 1, name: 'Writing studio' });

    await roundTrip(async () => {
      expect(socialNav().getByRole('button', { name: 'Workbenches' }).getAttribute('aria-current')).toBe('page');
      await screen.findByRole('heading', { level: 1, name: 'Writing studio' });
      expect((screen.getByLabelText('Rough notes') as HTMLTextAreaElement).value).toBe('A cupping hour, kept across domains');
    });

    // The Calendar item returns to the month left open, not to the default month.
    fireEvent.click(socialNav().getByRole('button', { name: 'Calendar' }));
    expect(await screen.findByRole('heading', { level: 2, name: nextMonth })).toBeTruthy();
    expect(writes()).toHaveLength(0);
    expect(recorded.callsOf('execution')).toHaveLength(0);
  });

  it('follows the appearance the shell resolves without reading the OS theme itself', async () => {
    render(<App />);
    for (let step = 0; step < 3 && document.documentElement.dataset.theme !== 'dark'; step++) {
      await act(async () => { fireEvent.click(screen.getByRole('button', { name: /^Appearance:/ })); });
    }
    await switchDomain('Social');
    await screen.findByRole('heading', { level: 1, name: 'Overview' });
    expect(document.documentElement.dataset.theme).toBe('dark');
    await act(async () => {});
    expect(recorded.callsOf('execution')).toHaveLength(0);
  });
});

// The shell caches its example port; delegate each call to this test's current recorder.
const fixtureRecorder = vi.hoisted(() => ({ port: null as import('../../core').SocialWorkspacePort | null }));
vi.mock('../../workbench/fixtures/examples', async (importActual) => {
  const actual = await importActual<typeof import('../../workbench/fixtures/examples')>();
  const port = new Proxy({} as import('../../core').SocialWorkspacePort, {
    get(_target, key) {
      return (...args: unknown[]) => {
        const current = fixtureRecorder.port;
        if (!current) throw new Error('Social test recorder is not installed');
        return Reflect.apply(current[key as keyof typeof current], current, args);
      };
    },
  });
  return { ...actual, createWorkbenchFixture: (...args: Parameters<typeof actual.createWorkbenchFixture>) => ({ ...actual.createWorkbenchFixture(...args), port }) };
});
