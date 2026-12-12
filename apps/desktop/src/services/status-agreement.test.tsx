import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { toast } from '@hq/ui';
import type { ModulePort } from '@hq/contracts';
import type { HqServices, ServiceConfigStatus, ServiceResponse } from '@hq/contracts/services';
import { resetWorkSessions, setWorkSessionPort } from '../../../../modules/work/nav';
import { resetSocialSessions } from '../../../../modules/social/core';
import { Connections } from '../Connections';
import { DataSourcesProvider, WIKI_REREAD_MS, WIKI_VISIT_EVENT } from '../settings/DataSources';
import { chipFor } from '../settings/status';
import { summarizeSources } from '../onboarding/onboarding-state';
import { useDataSources } from '../settings/DataSources';
import { createServiceDomains } from './domains';
import { OBSERVATION_STALE_MS, observedStatus } from './observed-status';
import { findServiceStatus } from './test-support';

const props = (): ModulePort => ({ context: { id: 'agreement', name: 'Synthetic' }, destination: 'home', appearance: 'light', desktop: { platform: 'browser', versions: { electron: null } }, navigate: vi.fn() });
const configured: ServiceConfigStatus = { configured: true, policy: 'ok', transport: 'loopback-http' };
const never = () => new Promise<never>(() => {});

let wikiState: string[] = ['ready'];
const wikiAdmin = { call: vi.fn(async () => ({ ok: true, value: { sources: wikiState.map(state => ({ state })) } })) };
function install(workCall: () => Promise<ServiceResponse> = never) {
  const value = { config: { status: async () => configured }, work: { call: vi.fn(workCall) }, social: { call: vi.fn(never) }, wikiAdmin } as unknown as HqServices;
  Object.defineProperty(window, 'hqServices', { configurable: true, value });
  return value;
}

/** The three surfaces that read one source's status: the domain strip, the Sources popover list and the onboarding panel's summary. */
function Surfaces({ domains }: { domains: ReturnType<typeof createServiceDomains> }) {
  const { statuses } = useDataSources();
  const summary = summarizeSources(statuses);
  return <>
    <domains.Work {...props()} />
    <Connections onManage={() => {}} />
    <output aria-label="Settings chip">{`${chipFor(statuses.work).label}|${chipFor(statuses.wiki).label}`}</output>
    <output aria-label="Getting started">{`${summary.work.kind}|${summary.wiki.kind}`}</output>
  </>;
}
const stripText = () => document.querySelector('.service-status .hq-indicator')!.textContent ?? '';
const popoverRow = (name: string) => screen.getByText(name, { selector: '.connection-copy strong' }).closest('.connection-row') as HTMLElement;
const popoverText = (name: string) => within(popoverRow(name)).getByRole('status').textContent ?? '';

beforeEach(() => { wikiState = ['ready']; wikiAdmin.call.mockClear(); });
afterEach(() => {
  cleanup(); vi.useRealTimers(); vi.restoreAllMocks();
  observedStatus.reset(); toast.dismiss();
  resetWorkSessions(); setWorkSessionPort(null); resetSocialSessions();
  Reflect.deleteProperty(window, 'hqServices');
});

describe('one status per source, the same on every surface', () => {
  it('shows the strip and the popover agreeing while an answer is fresh, then aging together into "Last reachable"', async () => {
    install();
    const domains = createServiceDomains(() => window.hqServices as never);
    render(<DataSourcesProvider><Surfaces domains={domains} /></DataSourcesProvider>);
    await findServiceStatus('Work', 'Set up');
    expect(popoverText('Work')).toBe('Set up · not checked');

    vi.useFakeTimers({ toFake: ['Date'] });
    const start = Date.now();
    act(() => { observedStatus.record('work', 'reachable'); });
    // Updated deliberately (was: the line says Reachable): a ready, fresh source draws no line at all, so the popover is where it reads.
    expect(document.querySelector('.service-status')).toBeNull();
    expect(popoverText('Work')).toMatch(/^Reachable · observed \d\d:\d\d$/);
    expect(screen.getByLabelText('Getting started').textContent).toBe('connected|ready');

    // Five minutes pass with no traffic: nothing confirms the answer any more, and every surface says so at once.
    vi.setSystemTime(start + OBSERVATION_STALE_MS + 1000);
    act(() => { window.dispatchEvent(new Event('focus')); });
    expect(stripText()).toContain('Last reachable');
    expect(stripText()).not.toMatch(/(^|\s)Reachable/u);
    expect(popoverText('Work')).toMatch(/^Last reachable · \d\d:\d\d · not rechecked since$/);
    expect(screen.getByLabelText('Settings chip').textContent).toBe('Last reachable|Ready');
    expect(screen.getByLabelText('Getting started').textContent).toBe('configured|ready');
    // The strip offers the one thing that settles it.
    expect(within(document.querySelector<HTMLElement>('.service-status')!).getByRole('button', { name: 'Check' })).toBeTruthy();
  });

  it('shows "Checking…" in the strip and the popover while the explicit check runs, then the same result in both', async () => {
    let finish!: (value: ServiceResponse) => void;
    install(() => new Promise<ServiceResponse>(resolve => { finish = resolve; }));
    const domains = createServiceDomains(() => window.hqServices as never);
    render(<DataSourcesProvider><Surfaces domains={domains} /></DataSourcesProvider>);
    await findServiceStatus('Work', 'Set up');
    vi.useFakeTimers({ toFake: ['Date'] });
    const start = Date.now();
    act(() => { observedStatus.record('work', 'reachable'); });
    vi.setSystemTime(start + OBSERVATION_STALE_MS + 1000);
    act(() => { window.dispatchEvent(new Event('focus')); });
    fireEvent.click(within(document.querySelector<HTMLElement>('.service-status')!).getByRole('button', { name: 'Check' }));
    await waitFor(() => expect(popoverText('Work')).toBe('Checking…'));
    expect(stripText()).toContain('Checking…');
    expect(within(document.querySelector<HTMLElement>('.service-status')!).queryByRole('button', { name: 'Check' })).toBeNull();
    await act(async () => { finish({ ok: true, status: 200, body: { api: 2, state_version: 7, features: ['replay', 'hq_references', 'batch'] }, replayed: false }); });
    await waitFor(() => expect(popoverText('Work')).toMatch(/^Reachable/u));
    // This Planner answers with fewer features than the full set, so it is "Reachable · limited": still a line, and the same words in both.
    expect(stripText()).toContain('Reachable');
  });

  it('marks a doubted answer the same way everywhere: a later request with no clear answer', async () => {
    install();
    const domains = createServiceDomains(() => window.hqServices as never);
    render(<DataSourcesProvider><Surfaces domains={domains} /></DataSourcesProvider>);
    await findServiceStatus('Work', 'Set up');
    vi.useFakeTimers({ toFake: ['Date'] });
    const start = Date.now();
    act(() => { observedStatus.record('work', 'reachable'); });
    vi.setSystemTime(start + 90_000);
    act(() => { observedStatus.recordResponse('work', { ok: false, kind: 'unknown' }); });
    expect(stripText()).toContain('Last reachable');
    expect(popoverText('Work')).toMatch(/a later request got no clear answer$/u);
  });
});

describe('Local Wiki: Indexing and Ready agree', () => {
  it('reads the index again while it says Indexing, and stops once it is ready', async () => {
    vi.useFakeTimers();
    wikiState = ['indexing'];
    install();
    const domains = createServiceDomains(() => window.hqServices as never);
    render(<DataSourcesProvider><Surfaces domains={domains} /></DataSourcesProvider>);
    await act(async () => { await vi.advanceTimersByTimeAsync(0); });
    expect(popoverText('Local Wiki')).toBe('Indexing');
    const reads = () => wikiAdmin.call.mock.calls.length;
    const before = reads();
    wikiState = ['ready'];
    await act(async () => { await vi.advanceTimersByTimeAsync(WIKI_REREAD_MS + 50); });
    expect(popoverText('Local Wiki')).toBe('Index ready');
    expect(screen.getByLabelText('Getting started').textContent).toMatch(/\|ready$/u);
    expect(reads()).toBeGreaterThan(before);
    const settled = reads();
    await act(async () => { await vi.advanceTimersByTimeAsync(WIKI_REREAD_MS * 5); });
    expect(reads()).toBe(settled);
  });

  it('reads it again when the Wiki opens, so the two cannot disagree for long', async () => {
    install();
    const domains = createServiceDomains(() => window.hqServices as never);
    render(<DataSourcesProvider><Surfaces domains={domains} /></DataSourcesProvider>);
    await waitFor(() => expect(popoverText('Local Wiki')).toBe('Index ready'));
    wikiState = ['stale'];
    act(() => { window.dispatchEvent(new Event(WIKI_VISIT_EVENT)); });
    await waitFor(() => expect(popoverText('Local Wiki')).toBe('Index stale'));
  });
});
