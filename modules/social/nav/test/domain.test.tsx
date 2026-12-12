import { useState } from 'react';
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { ModulePort } from '@hq/contracts';
import {
  FEATURE_HQ_BRAND_PROJECT, FEATURE_HQ_REFERENCES, FIXTURE_IDS, FIXTURE_OTHER_PROJECT_ID, FIXTURE_PROJECT_ID,
  recordCalls, resetSocialSessions, socialSession, type FixtureOptions, type RecordedPort,
} from '../../core';
import { DELIVERED_LIMITS } from '../../workbench';
import { createWorkbenchFixture, type WorkbenchFixture } from '../../workbench/fixtures/examples';
import { ACCOUNT_CHANNELS, NAV_ITEMS, PUBLISHING_NEEDS, SOURCES_PROPOSED, SWITCH_PROJECT_REASON, SocialDomain, parseSocialDestination } from '..';
import type { SocialNavigation } from '../SocialDomain';

const NOW = () => new Date('2026-10-20T12:00:00Z');
const CONTEXT = { id: FIXTURE_PROJECT_ID, name: 'Larkspur project' };

afterEach(() => {
  cleanup();
  resetSocialSessions();
  localStorage.removeItem('hq.social.sidebar.v1');
});

interface Setup {
  readonly fixture: WorkbenchFixture;
  readonly recorded: RecordedPort;
  readonly navigate: ReturnType<typeof vi.fn<(destination: string) => void>>;
  readonly user: ReturnType<typeof userEvent.setup>;
  readonly destination: () => string;
  readonly remount: () => void;
}

const sharedUser = userEvent.setup();

function setup({ destination = 'home', features, delay, example = true }: { destination?: string; features?: string[]; delay?: FixtureOptions['delay']; example?: boolean } = {}): Setup {
  const fixture = createWorkbenchFixture({ ...(features ? { features } : {}), ...(delay ? { delay } : {}), clock: NOW });
  const recorded = recordCalls(fixture.port);
  const navigate = vi.fn<(destination: string) => void>();
  let current = destination;
  let bump: () => void = () => {};
  function Shell() {
    const [where, setWhere] = useState(destination);
    const [generation, setGeneration] = useState(0);
    current = where;
    bump = () => act(() => setGeneration((value) => value + 1));
    const port: ModulePort = {
      context: CONTEXT, destination: where, appearance: 'light', desktop: { platform: 'browser', versions: { electron: null } },
      navigate: (next) => { navigate(next); setWhere(next); },
    };
    // A new key remounts the domain, as the shell does on every domain switch.
    return <SocialDomain key={generation} {...port} port={recorded.port} example={example} now={NOW} />;
  }
  render(<Shell />);
  return {
    fixture, recorded, navigate, destination: () => current, remount: () => bump(),
    user: sharedUser,
  };
}

const side = () => within(document.querySelector<HTMLElement>('aside[aria-label="Social workspace"]')!);
const findH1 = (name: string) => waitFor(() => {
  const h = document.querySelector('h1');
  if (h?.textContent !== name) throw new Error(`h1 ${name} not mounted`);
  return h;
});
const overview = () => findH1('Overview');
/** Calls with an effect: any execution, and any content-class write (everything but the snapshot read). */
const effects = (s: Setup) => s.recorded.calls().filter((call) => call.class === 'execution' || (call.class === 'content' && call.method !== 'snapshot'));

describe('destinations', () => {
  it('parses every reconciled Social destination and rejects others', () => {
    expect(parseSocialDestination('home')).toStrictEqual({ section: 'overview' });
    expect(parseSocialDestination('overview')).toStrictEqual({ section: 'overview' });
    expect(parseSocialDestination('sources')).toStrictEqual({ section: 'sources' });
    expect(parseSocialDestination('sources/fixture-source')).toStrictEqual({ section: 'sources', sourceId: 'fixture-source' });
    expect(parseSocialDestination('workbenches')).toStrictEqual({ section: 'workbenches' });
    expect(parseSocialDestination('workbenches/x-studio')).toStrictEqual({ section: 'workbenches' });
    expect(parseSocialDestination(`runs/${FIXTURE_IDS.failedRun}`)).toStrictEqual({ section: 'runs' });
    expect(parseSocialDestination(`library/${FIXTURE_IDS.autumnBlend}`)).toStrictEqual({ section: 'library' });
    expect(parseSocialDestination('library/new')).toStrictEqual({ section: 'library' });
    expect(parseSocialDestination('calendar/2026-11')).toStrictEqual({ section: 'calendar' });
    expect(parseSocialDestination('channels')).toStrictEqual({ section: 'channels' });
    for (const bad of ['brands', 'workbenches/unknown-tool', 'calendar?month=2026-11', 'sources/a/b', 'channels/x', '']) {
      expect(parseSocialDestination(bad)).toBeNull();
    }
  });
});

describe('secondary navigation', () => {
  it('keeps brand management and filtered counts available in a host with an old collapsed sidebar', async () => {
    const saved = '{"width":0,"restored":256}';
    localStorage.setItem('hq.social.sidebar.v1', saved);
    const recorded = recordCalls(createWorkbenchFixture({ clock: NOW }).port);
    const host: { current?: SocialNavigation } = {};
    const view = render(<SocialDomain context={CONTEXT} destination="home" appearance="light" now={NOW}
      desktop={{ platform: 'browser', versions: { electron: null } }} port={recorded.port} navigate={vi.fn()}
      presentNavigation={value => {
        host.current = value;
        return () => { delete host.current; };
      }} />);
    await overview();
    expect(view.container.querySelector('.sd-nav, .sd-divider')).toBeNull();
    expect(host.current?.counts.library).toEqual({ count: 4, dirty: false });
    expect(host.current?.counts.runs).toEqual({ count: 5, active: true });
    fireEvent.change(side().getByLabelText('Brand'), { target: { value: FIXTURE_IDS.harbor } });
    expect(host.current?.counts.library?.count).toBe(1);
    fireEvent.click(side().getByRole('button', { name: 'Manage brands' }));
    expect(screen.getByRole('dialog', { name: 'Manage brands' })).toBeTruthy();
    view.unmount();
    expect(host.current).toBeUndefined();
    expect(localStorage.getItem('hq.social.sidebar.v1')).toBe(saved);
    expect(recorded.calls().map(call => call.method)).toEqual(['snapshot']);
  });

  it('collapses fully, restores its last size, and retains the preference across remounts without content effects', async () => {
    const s = setup();
    await overview();
    const splitter = screen.getByRole('separator', { name: 'Social sidebar' });
    splitter.focus();
    await s.user.keyboard('{End}{Home}');
    expect(splitter.getAttribute('aria-valuenow')).toBe('0');
    expect(screen.queryByRole('complementary', { name: 'Social workspace' })).toBeNull();
    expect(screen.getByRole('separator', { name: 'Social sidebar' })).toBeTruthy();
    s.remount();
    const restoredSplitter = screen.getByRole('separator', { name: 'Social sidebar' });
    expect(restoredSplitter.getAttribute('aria-valuenow')).toBe('0');
    restoredSplitter.focus();
    await s.user.keyboard('{Enter}');
    expect(restoredSplitter.getAttribute('aria-valuenow')).toBe('320');
    expect(side().getByRole('button', { name: 'Overview' })).toBeTruthy();
    expect(s.navigate).not.toHaveBeenCalled();
    expect(effects(s)).toHaveLength(0);
  });

  it('opens the collapsed sidebar with an arrow key and ignores invalid stored widths', async () => {
    localStorage.setItem('hq.social.sidebar.v1', '{"width":-1,"restored":9999}');
    const s = setup();
    await overview();
    const splitter = screen.getByRole('separator', { name: 'Social sidebar' });
    expect(splitter.getAttribute('aria-valuenow')).toBe('216');
    splitter.focus();
    await s.user.keyboard('{Home}{ArrowRight}');
    expect(Number(splitter.getAttribute('aria-valuenow'))).toBeGreaterThan(0);
    expect(side().getByRole('button', { name: 'Overview' })).toBeTruthy();
    expect(effects(s)).toHaveLength(0);
  });

  it('opens a new section at its top, wherever the last one was scrolled to', async () => {
    setup();
    await overview();
    const main = document.querySelector('.sd-main') as HTMLElement;
    main.scrollTop = 240;
    expect(main.scrollTop).toBe(240);
    fireEvent.click(side().getByRole('button', { name: 'Sources' }));
    expect(screen.getByRole('heading', { level: 1, name: 'Sources' })).toBeTruthy();
    expect(main.scrollTop).toBe(0);
  });

  it('lands focus on the new page heading when the control that moved it leaves with the old page', async () => {
    const s = setup();
    await overview();
    await s.user.click(screen.getByRole('button', { name: /Packet 1 has no sources/u }));
    const heading = await screen.findByRole('heading', { level: 1, name: 'Run history' });
    await vi.waitFor(() => expect(document.activeElement).toBe(heading));
    // The sidebar keeps its own focus: changing pages from there never jumps to the heading.
    const library = side().getByRole('button', { name: 'Library' });
    await s.user.click(library);
    await screen.findByRole('heading', { level: 1, name: 'Library' });
    expect(document.activeElement).toBe(library);
  });

  it('lists the T3 pages in order, with Channels & accounts under Later', async () => {
    setup();
    await overview();
    const nav = within(screen.getByRole('navigation', { name: 'Social' }));
    // Accessible names stay the page names; icons and counts are decorative (aria-hidden).
    const names = nav.getAllByRole('button').map((button) => button.querySelector('.sd-nav-label')?.textContent);
    expect(names).toStrictEqual(['Overview', 'Sources', 'Workbenches', 'Library', 'Calendar', 'Run history', 'Channels & accounts']);
    // Sources is a working import desk now; only its saved-source registry is proposed, and the page says so.
    expect(nav.getByRole('button', { name: 'Sources' }).querySelector('.sd-tag')).toBeNull();
    expect(nav.getByRole('button', { name: 'Library' }).querySelector('.sd-nav-count')?.textContent).toBe('4');
    expect(within(nav.getByRole('group', { name: 'Later' })).getByRole('button').textContent).toBe('Channels & accounts');
    expect(NAV_ITEMS.map((item) => item.destination)).toStrictEqual(['overview', 'sources', 'workbenches', 'library', 'calendar', 'runs', 'channels']);
    expect(nav.getByRole('button', { name: 'Overview' }).getAttribute('aria-current')).toBe('page');
  });

  it('marks the current section and returns each section to its last destination', async () => {
    const s = setup({ destination: `library/${FIXTURE_IDS.autumnBlend}` });
    await screen.findByLabelText('Body');
    expect(side().getByRole('button', { name: 'Library' }).getAttribute('aria-current')).toBe('page');
    fireEvent.click(side().getByRole('button', { name: 'Run history' }));
    expect(s.destination()).toBe('runs');
    expect(await screen.findByRole('heading', { level: 1, name: 'Run history' })).toBeTruthy();
    fireEvent.click(side().getByRole('button', { name: 'Library' }));
    expect(s.destination()).toBe(`library/${FIXTURE_IDS.autumnBlend}`);
    // The current section's own item goes to its landing view.
    fireEvent.click(side().getByRole('button', { name: 'Library' }));
    expect(s.destination()).toBe('library');
    expect(s.recorded.callsOf('execution')).toHaveLength(0);
  });

  it('shows an honest page for an unknown destination without changing anything', async () => {
    const s = setup({ destination: 'brands' });
    expect(screen.getByText("This Social page doesn't exist")).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Open overview' }));
    expect(s.destination()).toBe('overview');
    expect(effects(s)).toHaveLength(0);
  });

  it('opens a draft from Overview by navigating only, and marks Library current', async () => {
    const s = setup();
    await overview();
    fireEvent.click(screen.getByRole('button', { name: /^Autumn blend tasting notes/u }));
    expect(s.destination()).toBe(`library/${FIXTURE_IDS.autumnBlend}`);
    expect(await screen.findByRole('heading', { name: 'Edit draft' })).toBeTruthy();
    expect(side().getByRole('button', { name: 'Library' }).getAttribute('aria-current')).toBe('page');
    expect(effects(s)).toHaveLength(0);
  });
});

describe('brand switcher', () => {
  it('uses one hosted Calendar picker for the grid, tray and project warning, with setup and management behind controls', async () => {
    const recorded = recordCalls(createWorkbenchFixture({ clock: NOW, features: [FEATURE_HQ_BRAND_PROJECT] }).port);
    const user = userEvent.setup();
    const navigate = vi.fn();
    render(<SocialDomain context={CONTEXT} destination="calendar/2026-10" appearance="light" now={NOW}
      desktop={{ platform: 'browser', versions: { electron: null } }} port={recorded.port}
      example navigate={navigate} presentNavigation={() => () => {}} />);

    const grid = within(await screen.findByRole('table', { name: 'Planned drafts, October 2026' }));
    const tray = within(screen.getByRole('complementary', { name: 'No date yet' }));
    const picker = screen.getByRole('combobox', { name: 'Brand' });
    expect(side().getByLabelText('Brand')).toBe(picker);
    fireEvent.change(picker, { target: { value: FIXTURE_IDS.larkspur } });
    expect(grid.getByRole('button', { name: /^Autumn blend/u })).toBeTruthy();
    expect(tray.getByRole('button', { name: /^Steeping times/u })).toBeTruthy();
    expect(tray.queryByRole('button', { name: /^Notes on a slower/u })).toBeNull();
    fireEvent.change(picker, { target: { value: FIXTURE_IDS.harbor } });
    expect(grid.queryByRole('button', { name: /^Autumn blend/u })).toBeNull();
    expect(tray.getByText('Everything is planned')).toBeTruthy();
    expect(screen.getByRole('heading', { name: /belongs to a different HQ project/u })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Switch HQ project' })).toHaveProperty('disabled', true);

    const menu = screen.getByRole('button', { name: 'Calendar options' });
    menu.focus();
    await user.keyboard('{ArrowDown}nm{Enter}');
    expect(screen.getByRole('dialog', { name: 'Manage brands' })).toBeTruthy();
    await user.keyboard('{Escape}');
    expect(document.activeElement).toBe(menu);
    const status = screen.getByRole('button', { name: 'Example workspace' });
    await user.click(status);
    const panel = within(screen.getByRole('group', { name: 'Social workspace status' }));
    expect(panel.getByText(/^Fictional example workspace/u)).toBeTruthy();
    const settings = vi.fn();
    window.addEventListener('hq-open-settings', settings);
    try {
      await user.click(panel.getByRole('button', { name: 'Set up Social' }));
      expect(settings).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ detail: { source: 'social' } }));
      expect(status.getAttribute('aria-expanded')).toBe('false');
      expect(document.activeElement).toBe(status);
    } finally {
      window.removeEventListener('hq-open-settings', settings);
    }
    expect(navigate).not.toHaveBeenCalled();
    expect(recorded.calls().map(call => call.method)).toEqual(['snapshot']);
  });

  it('scopes Overview, Library and Calendar to the chosen brand and survives a remount', async () => {
    const s = setup();
    await overview();
    fireEvent.change(side().getByLabelText('Brand'), { target: { value: FIXTURE_IDS.harbor } });
    expect(screen.getByText('Harbor Lane Bakery', { selector: '.sx-head-description' })).toBeTruthy();
    const nextUp = within(screen.getByRole('region', { name: 'Next up' }));
    expect(nextUp.getByText('Sourdough starter open day')).toBeTruthy();
    expect(nextUp.queryByText('Autumn blend tasting notes')).toBeNull();

    const view = socialSession(CONTEXT.id).getState().view;
    expect((view.library as { brand: string }).brand).toBe(FIXTURE_IDS.harbor);
    expect(view.calendarBrand).toBe(FIXTURE_IDS.harbor);

    s.remount();
    await overview();
    expect((side().getByLabelText('Brand') as HTMLSelectElement).value).toBe(FIXTURE_IDS.harbor);
    expect(effects(s)).toHaveLength(0);
  });

  it('manages brands from the switcher in a dialog', async () => {
    const s = setup();
    await overview();
    fireEvent.click(side().getByRole('button', { name: 'Manage brands' }));
    const dialog = within(screen.getByRole('dialog', { name: 'Manage brands' }));
    expect(dialog.getByRole('heading', { name: 'Brands' })).toBeTruthy();
    expect(dialog.getByText('My workspace')).toBeTruthy();
    expect(s.recorded.callsOf('execution')).toHaveLength(0);
  });
});

describe('brand ↔ HQ project (proposed)', () => {
  const linked = [FEATURE_HQ_REFERENCES, FEATURE_HQ_BRAND_PROJECT];

  it('shows a mismatch banner that never switches project and keeps Switch HQ project disabled with its reason', async () => {
    const s = setup({ features: linked });
    await overview();
    expect(screen.queryByRole('region', { name: /belongs to a different HQ project/u })).toBeNull();

    fireEvent.change(side().getByLabelText('Brand'), { target: { value: FIXTURE_IDS.harbor } });
    const banner = within(screen.getByRole('region', { name: 'Harbor Lane Bakery belongs to a different HQ project' }));
    expect(banner.getByText(new RegExp(`names “${FIXTURE_OTHER_PROJECT_ID}”, but HQ is showing Larkspur project`, 'u'))).toBeTruthy();
    expect(banner.getByText(/HQ has not switched projects, and nothing about this link is saved in HQ\./u)).toBeTruthy();
    const button = banner.getByRole('button', { name: 'Switch HQ project' }) as HTMLButtonElement;
    expect(button.disabled).toBe(true);
    expect(button.getAttribute('aria-describedby')).toBeTruthy();
    expect(document.getElementById(button.getAttribute('aria-describedby')!)!.textContent).toBe(SWITCH_PROJECT_REASON);
    fireEvent.click(button);
    expect(side().getByText('Proposed link to a different HQ project. HQ did not switch.')).toBeTruthy();

    fireEvent.change(side().getByLabelText('Brand'), { target: { value: FIXTURE_IDS.larkspur } });
    expect(screen.queryByRole('button', { name: 'Switch HQ project' })).toBeNull();
    expect(side().getByText('Proposed link to this HQ project. Not a saved HQ mapping.')).toBeTruthy();
    fireEvent.change(side().getByLabelText('Brand'), { target: { value: 'default' } });
    expect(side().getByText('Not linked to an HQ project.')).toBeTruthy();

    expect(s.navigate).not.toHaveBeenCalled();
    expect(effects(s)).toHaveLength(0);
  });

  it('says the link is unsupported, with no banner, when the service lacks hq-brand-project-v1', async () => {
    setup();
    await overview();
    fireEvent.change(side().getByLabelText('Brand'), { target: { value: FIXTURE_IDS.harbor } });
    expect(side().getByText('HQ project link: proposed, needs Social service support (hq-brand-project-v1).')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Switch HQ project' })).toBeNull();
  });
});

describe('Overview', () => {
  it('shows the capability strip and the delivered limits', async () => {
    setup();
    await overview();
    const strip = within(screen.getByRole('region', { name: 'What Social can do here' }));
    for (const text of ['Analysis', 'Drafts & calendar', 'Live collection', 'Accounts & posting']) expect(strip.getByText(text)).toBeTruthy();
    expect(strip.getAllByText('Not available')).toHaveLength(2);
    expect(strip.getByRole('note').textContent).toBe('Delivered limits No account connection, posting, live collection or scheduling. Workbenches analyze only the material you supply, offline.');
  });

  it('lists next up, needs attention, recent research and links across HQ, with one freshness source: the sync pill', async () => {
    const s = setup();
    await overview();
    for (const name of ['Next up', 'Needs attention', 'Recent research', 'Linked across HQ']) {
      expect(screen.getByRole('region', { name })).toBeTruthy();
    }
    // The page repeats no freshness line: the header's sync pill carries it.
    expect(screen.queryAllByText(/^As of /u)).toHaveLength(0);
    expect(screen.getByRole('button', { name: /^Example workspace/u })).toBeTruthy();

    const nextUp = within(screen.getByRole('region', { name: 'Next up' }));
    expect(nextUp.getAllByRole('listitem').map((item) => item.querySelector('.sx-row-title')?.textContent)).toStrictEqual(['Autumn blend tasting notes', 'Sourdough starter open day']);
    expect(nextUp.queryByText('Past')).toBeNull();

    const attention = within(screen.getByRole('region', { name: 'Needs attention' }));
    expect(attention.getByText('Failed')).toBeTruthy();
    expect(attention.getByText('Interrupted')).toBeTruthy();
    expect(attention.getByText(/the source registry is proposed/u)).toBeTruthy();

    const recent = within(screen.getByRole('region', { name: 'Recent research' }));
    expect(recent.getAllByRole('listitem')).toHaveLength(5);
    expect(recent.getByText('Example data')).toBeTruthy();
    fireEvent.click(recent.getByRole('button', { name: /^Signal inbox/u }));
    expect(s.destination()).toBe(`runs/${FIXTURE_IDS.exampleRun}`);
    expect(effects(s)).toHaveLength(0);
  });

  it('links across HQ: opens a run in this workspace, and says why a record in another area cannot open without the reference service', async () => {
    const s = setup();
    await overview();
    const links = within(screen.getByRole('region', { name: 'Linked across HQ' }));
    expect(links.getByText('Plan the cupping hour')).toBeTruthy();
    // The run is read from this workspace's own snapshot; the Work card needs the shell's reference service.
    expect(links.getByText('Available')).toBeTruthy();
    expect(links.getByText('Not checked')).toBeTruthy();
    const card = links.getByRole('button', { name: 'Open Plan the cupping hour' }) as HTMLButtonElement;
    expect(card.disabled).toBe(true);
    expect(document.getElementById(card.getAttribute('aria-describedby')!)!.textContent).toMatch(/needs the HQ reference service/u);
    // Says what Open does, and that other projects are read-only; the stale "arrives with HQ references" copy is gone.
    expect(links.getByText(/Open goes to the record in its own area/u)).toBeTruthy();
    expect(links.getByText(/Links into another project are read-only/u)).toBeTruthy();
    expect(screen.queryByText(/arrives with HQ references/u)).toBeNull();
    fireEvent.click(links.getByRole('button', { name: 'Open Signal inbox · Neighborhood tea' }));
    expect(s.destination()).toBe(`runs/${FIXTURE_IDS.exampleRun}`);
    expect(effects(s)).toHaveLength(0);
  });

  it('shows the nearest past dates, labelled Past, when nothing is planned from today on', async () => {
    const fixture = createWorkbenchFixture({ clock: () => new Date('2026-12-01T12:00:00Z') });
    const recorded = recordCalls(fixture.port);
    render(<SocialDomain context={CONTEXT} destination="home" appearance="light" desktop={{ platform: 'browser', versions: { electron: null } }} navigate={() => {}} port={recorded.port} example now={() => new Date('2026-12-01T12:00:00Z')} />);
    await overview();
    const nextUp = within(screen.getByRole('region', { name: 'Next up' }));
    expect(nextUp.getByText('Past')).toBeTruthy();
    // Most recent past date first.
    expect(nextUp.getAllByRole('listitem').map((item) => item.querySelector('.sx-row-title')?.textContent)).toStrictEqual(['Sourdough starter open day', 'Autumn blend tasting notes']);
    expect(nextUp.getByText(/Nothing is planned from today on/u)).toBeTruthy();
  });

  it('sorts needs attention by consequence: unsaved drafts, then failed runs, then interrupted ones', async () => {
    socialSession(FIXTURE_PROJECT_ID).openEditor(FIXTURE_IDS.steepingThread, null, {
      title: 'Half-written thread', body: 'Draft text', brand_id: FIXTURE_IDS.larkspur, channel: 'X', planned_date: '', archived: 0,
    });
    setup();
    await overview();
    const attention = within(screen.getByRole('region', { name: 'Needs attention' }));
    expect(attention.getAllByRole('listitem').map((item) => item.querySelector('.sx-row-title')?.textContent))
      .toStrictEqual(['Half-written thread', 'SEO workbench', 'Reddit opportunities']);
    expect(attention.getAllByRole('listitem').map((item) => item.querySelector('.hq-status-label')?.textContent)).toStrictEqual(['Unsaved changes', 'Failed', 'Interrupted']);
  });

  it('lists unsaved drafts from this session under Needs attention', async () => {
    const s = setup({ destination: `library/${FIXTURE_IDS.steepingThread}` });
    const body = await screen.findByLabelText('Body') as HTMLTextAreaElement;
    fireEvent.change(body, { target: { value: `${body.value} 2/ Taste at two minutes.` } });
    fireEvent.click(side().getByRole('button', { name: 'Overview' }));
    const attention = within(await screen.findByRole('region', { name: 'Needs attention' }));
    expect(attention.getByText('Steeping times thread')).toBeTruthy();
    expect(attention.getByText('Unsaved changes')).toBeTruthy();
    expect(effects(s)).toHaveLength(0);
  });

  it('opens an unsaved Start draft from Needs attention at its run receipt, not a missing page', async () => {
    socialSession(FIXTURE_PROJECT_ID).openEditor(`workbench-run:${FIXTURE_IDS.exampleRun}`, null, {
      title: 'Draft from a run', body: 'Half-written', brand_id: FIXTURE_IDS.larkspur, channel: 'General', planned_date: '', archived: 0,
    });
    const s = setup();
    await overview();
    const attention = within(screen.getByRole('region', { name: 'Needs attention' }));
    fireEvent.click(attention.getByRole('button', { name: /^Draft from a run/u }));
    expect(s.destination()).toBe(`runs/${FIXTURE_IDS.exampleRun}`);
    expect(screen.queryByText("This Social page doesn't exist")).toBeNull();
    expect(effects(s)).toHaveLength(0);
  });

  it('opens an unsaved stored draft, and a new unsaved draft, in the Library editor that holds the text', async () => {
    const session = socialSession(FIXTURE_PROJECT_ID);
    session.openEditor(FIXTURE_IDS.steepingThread, null, {
      title: 'Half-written thread', body: 'Draft text', brand_id: FIXTURE_IDS.larkspur, channel: 'X', planned_date: '', archived: 0,
    });
    session.openEditor('new', null, {
      title: 'Brand new idea', body: 'Just started', brand_id: FIXTURE_IDS.larkspur, channel: 'General', planned_date: '', archived: 0,
    });
    const s = setup();
    await overview();
    const attention = () => within(screen.getByRole('region', { name: 'Needs attention' }));
    fireEvent.click(attention().getByRole('button', { name: /^Half-written thread/u }));
    expect(s.destination()).toBe(`library/${FIXTURE_IDS.steepingThread}`);
    fireEvent.click(side().getByRole('button', { name: 'Overview' }));
    await overview();
    fireEvent.click(attention().getByRole('button', { name: /^Brand new idea/u }));
    expect(s.destination()).toBe('library/new');
    expect(effects(s)).toHaveLength(0);
  });

  it('shows Offline with the last synced time and Unknown for active runs when the service is unreachable', async () => {
    const s = setup();
    await overview();
    s.fixture.controls.setUnavailable(true);
    await act(() => socialSession(CONTEXT.id).load(s.recorded.port));
    // The page keeps its data and adds no stale line of its own: the frame says Offline once, in the pill and the bar under the title.
    expect(screen.getByRole('button', { name: /^Offline · last synced / })).toBeTruthy();
    expect(screen.queryByText(/The Social service is unreachable\. Showing the last synced data\./u)).toBeNull();
    expect(screen.getByRole('region', { name: 'Needs attention' })).toBeTruthy();
    expect(screen.queryAllByText(/^As of /u)).toHaveLength(0);
    const attention = within(screen.getByRole('region', { name: 'Needs attention' }));
    expect(attention.getAllByText('Unknown')).toHaveLength(2);
    expect(attention.getAllByText(/don't start it again until its status is known/u)).toHaveLength(2);
    // Unknown is the last tier: failed and interrupted runs come first.
    expect(attention.getAllByRole('listitem').map((item) => item.querySelector('.hq-status-label')?.textContent)).toStrictEqual(['Failed', 'Interrupted', 'Unknown', 'Unknown']);
    s.fixture.controls.setUnavailable(false);
    // The frame's bar under the title says what is paused and holds Check again; the pill keeps the limits.
    const bar = screen.getByText(/^Offline · last synced .+ · changes paused$/u).closest('.hq-notice') as HTMLElement;
    fireEvent.click(within(bar).getByRole('button', { name: 'Check again' }));
    expect(await screen.findByRole('button', { name: /^Example workspace/u })).toBeTruthy();
    expect(screen.queryByRole('button', { name: /^Offline/u })).toBeNull();
    expect(screen.queryByText(/changes paused/u)).toBeNull();
    expect(s.recorded.callsOf('execution')).toHaveLength(0);
  });

  it('says links need Social service support when hq-references-v1 is absent', async () => {
    setup({ features: [] });
    await overview();
    const links = within(screen.getByRole('region', { name: 'Linked across HQ' }));
    expect(links.getByText('Not available')).toBeTruthy();
    expect(links.getByText(/needs Social service support \(hq-references-v1\)/u)).toBeTruthy();
  });

  it('shows loading, then the page frame with an inline error and Try again, before any snapshot', async () => {
    let release: () => void = () => {};
    let gate = new Promise<void>((resolve) => { release = resolve; });
    const s = setup({ delay: () => gate });
    expect(screen.getByText('Loading the Social workspace…')).toBeTruthy();
    expect(screen.queryByRole('heading', { level: 1 })).toBeNull();
    expect(side().getByRole('option', { name: 'Loading brands…' })).toBeTruthy();
    s.fixture.controls.failNext('snapshot', { kind: 'unavailable' });
    await act(async () => release());

    // No full-screen error: the page keeps its header, the sidebar and the sync pill; the failure is inline.
    expect(await screen.findByRole('heading', { level: 1, name: 'Overview' })).toBeTruthy();
    const notice = screen.getByRole('status');
    expect(within(notice).getByText('Social service unreachable')).toBeTruthy();
    expect(within(notice).getByText(/^The Social service is unreachable\. Nothing was changed\. Check again when it is running\./u)).toBeTruthy();
    // The example workspace has no settings to fix.
    expect(within(notice).queryByRole('button', { name: 'Open Social settings' })).toBeNull();
    expect(screen.getByRole('button', { name: /^Offline/u })).toBeTruthy();
    expect(side().getByRole('option', { name: 'Brands unavailable' })).toBeTruthy();
    expect(side().getByRole('button', { name: 'Overview' }).getAttribute('aria-current')).toBe('page');

    // Try again holds the failure in place (busy) instead of flipping back to the loading shape.
    gate = new Promise<void>((resolve) => { release = resolve; });
    fireEvent.click(within(notice).getByRole('button', { name: 'Try again' }));
    expect(screen.getByRole('heading', { level: 1, name: 'Overview' })).toBeTruthy();
    expect(screen.queryByText('Loading the Social workspace…')).toBeNull();
    await act(async () => release());
    expect(await overview()).toBeTruthy();
    expect(screen.queryByText('Social service unreachable')).toBeNull();
    expect(s.recorded.callsOf('execution')).toHaveLength(0);
  });

  it('offers Social settings when a configured service is unreachable before any snapshot', async () => {
    const opened = vi.fn<(source: unknown) => void>();
    const listener = (event: Event) => opened((event as CustomEvent).detail?.source);
    window.addEventListener('hq-open-settings', listener);
    try {
      let release: () => void = () => {};
      const gate = new Promise<void>((resolve) => { release = resolve; });
      const s = setup({ delay: () => gate, example: false });
      s.fixture.controls.failNext('snapshot', { kind: 'unavailable' });
      await act(async () => release());
      const notice = await screen.findByRole('status');
      fireEvent.click(within(notice).getByRole('button', { name: 'Open Social settings' }));
      expect(opened).toHaveBeenCalledWith('social');
      expect(effects(s)).toHaveLength(0);
    } finally {
      window.removeEventListener('hq-open-settings', listener);
    }
  });

  it('keeps the page and adds one offline bar under the title while the service is unreachable', async () => {
    const s = setup({ destination: 'library' });
    expect(await screen.findByRole('heading', { level: 1, name: 'Library' })).toBeTruthy();
    expect(screen.queryByText(/changes paused$/u)).toBeNull();
    s.fixture.controls.setUnavailable(true);
    await act(() => socialSession(CONTEXT.id).load(s.recorded.port));

    // The page and its data stay; one bar says what is shown and what is paused, with Check again beside it.
    expect(screen.getByRole('heading', { level: 1, name: 'Library' })).toBeTruthy();
    const bar = screen.getByText(/^Offline · last synced .+ · changes paused$/u).closest('.hq-notice') as HTMLElement;
    expect(bar).toBeTruthy();
    expect(bar.getAttribute('role')).toBeNull(); // The domain's toast announces the change; the bar doesn't repeat it.
    expect(screen.getAllByText('Autumn blend tasting notes').length).toBeGreaterThan(0);

    s.fixture.controls.setUnavailable(false);
    fireEvent.click(within(bar).getByRole('button', { name: 'Check again' }));
    await vi.waitFor(() => expect(screen.queryByText(/changes paused$/u)).toBeNull());
    expect(s.recorded.callsOf('execution')).toHaveLength(0);
  });

  it('says a failed refresh shows older data without claiming changes are paused', async () => {
    const s = setup({ destination: 'library' });
    expect(await screen.findByRole('heading', { level: 1, name: 'Library' })).toBeTruthy();
    s.fixture.controls.failNext('snapshot', { kind: 'forbidden' });
    await act(() => socialSession(CONTEXT.id).load(s.recorded.port));
    expect(screen.getByText(/^Not refreshed · showing data from /u)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /^Not refreshed/u }));
    const status = within(screen.getByRole('group', { name: 'Social workspace status' }));
    expect(status.getByText('The workspace could not be refreshed')).toBeTruthy();
    expect(status.queryByText(/pause/u)).toBeNull();
    expect(effects(s)).toHaveLength(0);
  });
});

describe('Sources (import desk; saved sources proposed)', () => {
  it('says saved sources are proposed and need the source registry, and is not built on fixtures', async () => {
    const s = setup({ destination: 'sources/fixture-source' });
    expect(screen.getByRole('heading', { level: 1, name: 'Sources' })).toBeTruthy();
    expect(screen.getByText(SOURCES_PROPOSED)).toBeTruthy();
    expect(SOURCES_PROPOSED.startsWith('Proposed — needs the Social service source registry')).toBe(true);
    expect(screen.getByText(/The source “fixture-source” can't be shown: there is no source registry yet\./u)).toBeTruthy();
    expect(screen.queryByRole('table')).toBeNull();
    // Nothing is listed as saved: the page has no files until one is checked this session.
    expect(screen.queryByRole('heading', { name: 'This session' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Open workbenches' }));
    expect(s.destination()).toBe('workbenches');
    expect(effects(s)).toHaveLength(0);
  });
});

describe('Channels & accounts', () => {
  it('is an honest capability page whose controls have no external effect', async () => {
    const s = setup({ destination: 'channels' });
    expect(screen.getByRole('heading', { level: 1, name: 'Channels & accounts' })).toBeTruthy();
    // One matrix: a row per channel, a column per capability. Only text checks and analysis exist today.
    const matrix = within(screen.getByRole('table', { name: 'What HQ Social can do for each channel today' }));
    expect(matrix.getAllByRole('columnheader').map((header) => header.textContent)).toStrictEqual([
      'Channel', 'Text checks & analysis', 'Account connection', 'Collection', 'Publishing & scheduling', 'Connect',
    ]);
    for (const channel of ACCOUNT_CHANNELS) expect(matrix.getByRole('rowheader', { name: channel })).toBeTruthy();
    expect(screen.getAllByText('Available')).toHaveLength(ACCOUNT_CHANNELS.length);
    expect(screen.getAllByText('Planned')).toHaveLength(ACCOUNT_CHANNELS.length * 3);
    for (const item of PUBLISHING_NEEDS) expect(screen.getByText(item)).toBeTruthy();
    expect(screen.getByRole('heading', { level: 2, name: 'What publishing would need' })).toBeTruthy();

    const connect = screen.getAllByRole('button', { name: 'Connect account…' });
    expect(connect).toHaveLength(ACCOUNT_CHANNELS.length);
    for (const button of connect) expect(button.getAttribute('aria-disabled')).toBe('true');
    fireEvent.click(connect[0]!);
    expect(screen.getByRole('status').textContent).toBe("Nothing changed. Connecting X accounts isn't available in HQ.");
    expect(s.destination()).toBe('channels');
    expect(effects(s)).toHaveLength(0);

    // Honesty copy: nothing reads as connected, posted, published, scheduled or live. The header's status panel
    // repeats the delivered limits, the one sentence that names those capabilities, only to deny them.
    const text = document.querySelector('.sd-channels')!.textContent!;
    expect(text).toContain(DELIVERED_LIMITS);
    expect(text.replace(DELIVERED_LIMITS, '')).not.toMatch(/\b(connected|posted|published|scheduled|live)\b/iu);
  });
});

describe('mounted sections', () => {
  it('mounts the workbench section, with its limits in the page header status, for workbench and run destinations', async () => {
    const s = setup({ destination: 'workbenches' });
    expect(await screen.findByRole('heading', { level: 1, name: 'Workbenches' })).toBeTruthy();
    const status = screen.getByRole('button', { name: /^Example workspace/u });
    expect(status.getAttribute('aria-expanded')).toBe('false');
    fireEvent.click(status);
    const panel = within(screen.getByRole('group', { name: 'Social workspace status' }));
    expect(panel.getByText('Delivered limits')).toBeTruthy();
    expect(panel.getByText(/^Fictional example workspace/u)).toBeTruthy();
    expect(effects(s)).toHaveLength(0);
    cleanup();
    resetSocialSessions();
    setup({ destination: 'runs' });
    expect(await screen.findByRole('heading', { level: 1, name: 'Run history' })).toBeTruthy();
  });

  it('mounts the content section for library and calendar destinations', async () => {
    setup({ destination: 'calendar/2026-10' });
    expect(await screen.findByRole('heading', { level: 2, name: 'October 2026' })).toBeTruthy();
    expect(screen.getByRole('heading', { level: 1, name: 'Calendar' })).toBeTruthy();
  });
});
