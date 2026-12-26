import { describe, expect, it, vi } from 'vitest';
import { createToastApi, createToastStore, type ToastApi } from '@hq/ui';
import type { ServiceDomain, ServiceResponse, SocialServiceTransport, WorkServiceTransport } from '@hq/contracts/services';
import { OBSERVATION_STALE_MS, createObservedStatusStore, describe as describeSource, describeObservation, formatClock, observeSocial, observeWork, outcomeOf, type Observation, type SourceWording } from './observed-status';
import { searchCoverageGaps, summarizeSources } from './attention';
import { CHECKING, NOT_CHECKED, WIKI_NOT_CHECKED, serviceStatus } from './data-source-status';

const ok: ServiceResponse = { ok: true, status: 200, body: {}, replayed: false };
const unavailable: ServiceResponse = { ok: false, kind: 'unavailable' };
const unknown: ServiceResponse = { ok: false, kind: 'unknown' };
const at = (hour: number, minute: number, second = 0) => new Date(2026, 10, 3, hour, minute, second).getTime();

function fixture(start = at(14, 2)) {
  let time = start;
  const toast = { warning: vi.fn<ToastApi['warning']>(() => 'toast'), success: vi.fn<ToastApi['success']>(() => 'toast') };
  const store = createObservedStatusStore({ now: () => time, toast });
  return { store, toast, setTime: (value: number) => { time = value; } };
}

describe('outcomeOf', () => {
  it('reads only what the transport contract says an answer means', () => {
    expect(outcomeOf(ok)).toBe('reachable');
    // Every received HTTP response is `ok: true`, 4xx and 5xx included: the service answered.
    expect(outcomeOf({ ok: true, status: 503, body: null, replayed: false })).toBe('reachable');
    expect(outcomeOf(unavailable)).toBe('unreachable');
    expect(outcomeOf(unknown)).toBe('unknown');
    for (const malformed of [null, undefined, 'ok', {}, { ok: true }, { ok: true, status: 200 }, { ok: false }, { ok: false, kind: 'other' }]) expect(outcomeOf(malformed)).toBe('unknown');
  });
});

describe('observed status store', () => {
  it('records reachable and unreachable with the time of the call', () => {
    const { store } = fixture();
    expect(store.getSnapshot()).toEqual({ social: null, work: null, wiki: null });
    store.recordResponse('work', ok);
    expect(store.getSnapshot().work).toEqual({ state: 'reachable', at: at(14, 2) });
    expect(store.getSnapshot().social).toBeNull();
  });

  it('does not toast on the first observation, whichever way it goes', () => {
    for (const first of [ok, unavailable]) {
      const { store, toast } = fixture();
      store.recordResponse('work', first);
      expect(toast.warning).not.toHaveBeenCalled(); expect(toast.success).not.toHaveBeenCalled();
    }
  });

  it('raises one warning when a reachable service becomes unreachable, and one success when it returns', () => {
    const { store, toast } = fixture();
    store.recordResponse('work', ok);
    store.recordResponse('work', unavailable);
    expect(toast.warning).toHaveBeenCalledTimes(1);
    expect(toast.warning).toHaveBeenCalledWith('Work service unreachable', expect.objectContaining({ id: 'hq-service-work' }));
    expect(store.getSnapshot().work?.state).toBe('unreachable');
    store.recordResponse('work', unavailable); store.recordResponse('work', unavailable);
    expect(toast.warning).toHaveBeenCalledTimes(1);
    store.recordResponse('work', ok);
    expect(toast.success).toHaveBeenCalledTimes(1);
    // Updated deliberately (was: "Work service reconnected"): the outcome and when it was seen.
    expect(toast.success).toHaveBeenCalledWith(expect.stringMatching(/^Work is reachable again · checked \d\d:\d\d$/u), { id: 'hq-service-work' });
    expect(store.getSnapshot().work?.state).toBe('reachable');
  });

  it('an unknown outcome never changes reachability or raises a toast; after an answer it only marks that answer as doubted', () => {
    const { store, toast } = fixture();
    const listener = vi.fn(); store.subscribe(listener);
    store.recordResponse('work', unknown);
    expect(store.getSnapshot()).toEqual({ social: null, work: null, wiki: null }); expect(listener).not.toHaveBeenCalled();
    store.recordResponse('work', ok); listener.mockClear();
    store.recordResponse('work', unknown);
    // Updated deliberately (was: nothing at all changes): the answer is kept, flagged as no longer the latest word, once.
    expect(store.getSnapshot().work).toMatchObject({ state: 'reachable', doubtAt: at(14, 2) }); expect(listener).toHaveBeenCalledTimes(1);
    const doubted = store.getSnapshot(); listener.mockClear();
    store.recordResponse('work', unknown); store.recordResponse('work', 'not a response');
    expect(store.getSnapshot()).toBe(doubted); expect(listener).not.toHaveBeenCalled();
    expect(toast.warning).not.toHaveBeenCalled(); expect(toast.success).not.toHaveBeenCalled();
  });

  it('keeps each domain and its toast id separate', () => {
    const { store, toast } = fixture();
    store.recordResponse('work', ok); store.recordResponse('social', ok);
    store.recordResponse('social', unavailable);
    expect(store.getSnapshot().work?.state).toBe('reachable'); expect(store.getSnapshot().social?.state).toBe('unreachable');
    expect(toast.warning).toHaveBeenCalledTimes(1);
    expect(toast.warning).toHaveBeenCalledWith('Social service unreachable', expect.objectContaining({ id: 'hq-service-social' }));
  });

  it('refreshes the time at most once a minute so quiet repeats never re-render', () => {
    const { store, setTime } = fixture(at(14, 2, 5));
    const listener = vi.fn(); store.subscribe(listener);
    store.recordResponse('work', ok); expect(listener).toHaveBeenCalledTimes(1);
    setTime(at(14, 2, 50)); store.recordResponse('work', ok);
    expect(listener).toHaveBeenCalledTimes(1); expect(store.getSnapshot().work?.at).toBe(at(14, 2, 5));
    setTime(at(14, 3, 1)); store.recordResponse('work', ok);
    expect(listener).toHaveBeenCalledTimes(2); expect(store.getSnapshot().work?.at).toBe(at(14, 3, 1));
  });

  it('subscribes, unsubscribes and resets without toasts', () => {
    const { store, toast } = fixture();
    const listener = vi.fn(); const stop = store.subscribe(listener);
    store.recordResponse('work', ok); stop(); store.recordResponse('work', unavailable);
    expect(listener).toHaveBeenCalledTimes(1);
    store.reset();
    expect(store.getSnapshot()).toEqual({ social: null, work: null, wiki: null }); expect(toast.success).not.toHaveBeenCalled();
  });

  it('raises no toast for a domain whose own status line is on screen: the change is already in front of the user', () => {
    const toasts = createToastStore();
    let inView: ServiceDomain | null = 'work';
    const store = createObservedStatusStore({ now: () => at(9, 0), toast: createToastApi(toasts), visible: domain => domain === inView });
    store.recordResponse('work', ok);
    store.recordResponse('work', unavailable);
    store.recordResponse('social', ok);
    store.recordResponse('social', unavailable);
    // The state still changed everywhere; only the second surface is withheld, and only for the domain in view.
    expect(store.getSnapshot().work?.state).toBe('unreachable');
    expect(toasts.getSnapshot().map(record => record.id)).toEqual(['hq-service-social']);
    inView = null;
    store.recordResponse('work', ok);
    expect(toasts.getSnapshot().map(record => record.id)).toEqual(['hq-service-social', 'hq-service-work']);
  });

  it('shows at most one toast per domain as the service flaps, updated in place', () => {
    const toasts = createToastStore();
    const store = createObservedStatusStore({ now: () => at(9, 0), toast: createToastApi(toasts) });
    store.recordResponse('work', ok);
    for (let round = 0; round < 3; round += 1) { store.recordResponse('work', unavailable); store.recordResponse('work', ok); }
    store.recordResponse('work', unavailable);
    const records = toasts.getSnapshot();
    expect(records).toHaveLength(1);
    expect(records[0]).toMatchObject({ id: 'hq-service-work', tone: 'warning', title: 'Work service unreachable' });
    store.recordResponse('work', ok);
    expect(toasts.getSnapshot()).toHaveLength(1);
    expect(toasts.getSnapshot()[0]).toMatchObject({ id: 'hq-service-work', tone: 'success', title: expect.stringMatching(/^Work is reachable again · checked \d\d:\d\d$/u) });
  });
});

describe('wording', () => {
  it('formats local HH:MM and the two observed phrases', () => {
    expect(formatClock(at(9, 7))).toBe('09:07'); expect(formatClock(at(0, 0))).toBe('00:00'); expect(formatClock(at(23, 59, 59))).toBe('23:59');
    expect(describeObservation({ state: 'reachable', at: at(14, 2) })).toEqual({ tone: 'success', label: 'Reachable', detail: 'observed 14:02' });
    expect(describeObservation({ state: 'unreachable', at: at(9, 40) })).toEqual({ tone: 'warning', label: 'Unreachable', detail: 'last tried 09:40' });
  });
  it('says which day an answer from an earlier day is from, on every surface', () => {
    const seen = new Date(2026, 9, 20, 15, 4).getTime(), next = new Date(2026, 9, 21, 9, 0).getTime();
    const work = (observed: Observation, now: number) => describeSource('work', { config: NOT_CHECKED, observed, now });
    expect(work({ state: 'unreachable', at: seen }, seen).text).toBe('Unreachable · last tried 15:04');
    expect(work({ state: 'unreachable', at: seen }, next).text).toBe('Unreachable · last tried Oct 20, 15:04');
    const stale = work({ state: 'reachable', at: seen }, next);
    expect(stale.text).toBe('Last reachable · Oct 20, 15:04 · not rechecked since');
    const ready = { level: 'ready', label: 'Ready' } as SourceWording;
    expect(summarizeSources({ work: stale, social: ready, wiki: ready }).sentence).toBe('Work last reachable Oct 20, 15:04');
    expect(searchCoverageGaps({ work: stale, social: ready, wiki: ready })).toEqual(['Work was last reachable Oct 20, 15:04, so some cards may be missing.']);
  });
});

describe('observing transports', () => {
  it('forwards the exact route, params and answer, and records the outcome', async () => {
    const { store } = fixture();
    const answers: ServiceResponse[] = [ok, unavailable];
    const inner = { call: vi.fn(async () => answers.shift()!) } as unknown as WorkServiceTransport;
    const work = observeWork(inner, store);
    const params = { id: 'item-123456' };
    const first = await work.call('item', params);
    expect(first).toBe(ok); expect(inner.call).toHaveBeenCalledWith('item', params);
    expect(store.getSnapshot().work?.state).toBe('reachable');
    expect(await work.call('item', params)).toBe(unavailable);
    expect(store.getSnapshot().work?.state).toBe('unreachable');
  });

  it('lets a thrown error through unchanged and records nothing', async () => {
    const { store } = fixture();
    const failure = new Error('bridge lost');
    const work = observeWork({ call: async () => { throw failure; } }, store);
    await expect(work.call('state', {})).rejects.toBe(failure);
    expect(store.getSnapshot()).toEqual({ social: null, work: null, wiki: null });
  });

  it('never lets observation alter an answer even if recording fails', async () => {
    const toast = { warning: () => { throw new Error('toast failed'); }, success: vi.fn<ToastApi['success']>(() => 'toast') };
    const store = createObservedStatusStore({ now: () => at(14, 2), toast });
    const answers: ServiceResponse[] = [ok, unavailable];
    const work = observeWork({ call: async () => answers.shift()! }, store);
    expect(await work.call('state', {})).toBe(ok);
    expect(await work.call('state', {})).toBe(unavailable);
  });

  it('observes Social separately', async () => {
    const { store } = fixture();
    const social = observeSocial({ call: async () => unavailable } as SocialServiceTransport, store);
    expect(await social.call('workspace', {})).toBe(unavailable);
    expect(store.getSnapshot()).toMatchObject({ social: { state: 'unreachable' }, work: null });
  });
});

describe('describe: one status for every surface', () => {
  const at = new Date(2026, 10, 10, 14, 2).getTime();
  it('uses an observation only while the configuration is a valid saved address', () => {
    const reachable = { state: 'reachable' as const, at };
    expect(describeSource('work', { config: NOT_CHECKED, observed: null })).toMatchObject({ text: 'Set up · not checked', label: 'Set up', detail: 'not checked', indicator: 'neutral', tone: 'neutral' });
    expect(describeSource('work', { config: NOT_CHECKED, observed: reachable, now: at })).toEqual({ text: 'Reachable · observed 14:02', label: 'Reachable', detail: 'observed 14:02', indicator: 'success', tone: 'good', level: 'ready' });
    expect(describeSource('social', { config: NOT_CHECKED, observed: { state: 'unreachable', at }, now: at })).toMatchObject({ text: 'Unreachable · last tried 14:02', indicator: 'warning', tone: 'bad', level: 'unreachable' });
    const sample = serviceStatus({ configured: false, policy: 'ok', transport: null });
    expect(describeSource('work', { config: sample, observed: reachable, now: at })).toMatchObject({ text: 'Sample data · not set up', label: 'Sample data', indicator: 'info' });
    const rejected = serviceStatus({ configured: true, policy: 'rejected', transport: null });
    expect(describeSource('social', { config: rejected, observed: reachable, now: at })).toMatchObject({ text: 'Address rejected', label: 'Address rejected', detail: '', indicator: 'warning' });
    expect(describeSource('social', { config: CHECKING, observed: reachable, now: at })).toMatchObject({ text: 'Checking…' });
  });
  it('describes the Wiki from its observed index states, and its placeholder until then', () => {
    expect(describeSource('wiki', { config: WIKI_NOT_CHECKED, observed: null })).toMatchObject({ text: 'Index not checked', indicator: 'neutral' });
    expect(describeSource('wiki', { config: WIKI_NOT_CHECKED, observed: { states: ['ready'], at } })).toMatchObject({ text: 'Index ready', tone: 'good', indicator: 'success' });
    expect(describeSource('wiki', { config: WIKI_NOT_CHECKED, observed: { states: ['not-configured'], at } })).toMatchObject({ text: 'Not set up', indicator: 'info' });
    expect(describeSource('wiki', { config: WIKI_NOT_CHECKED, observed: { states: undefined, at } })).toMatchObject({ text: 'Index unavailable', tone: 'bad' });
  });
  it('records Wiki index states without toasts and ignores repeats', () => {
    const toast = { warning: vi.fn(), success: vi.fn() };
    const store = createObservedStatusStore({ now: () => at, toast });
    const listener = vi.fn(); store.subscribe(listener);
    store.recordWiki(['indexing']); store.recordWiki(['indexing']);
    expect(store.getSnapshot().wiki).toEqual({ states: ['indexing'], at });
    store.recordWiki(undefined);
    expect(store.getSnapshot().wiki).toEqual({ states: undefined, at });
    expect(listener).toHaveBeenCalledTimes(2);
    expect(toast.warning).not.toHaveBeenCalled(); expect(toast.success).not.toHaveBeenCalled();
    store.reset(); expect(store.getSnapshot()).toEqual({ social: null, work: null, wiki: null });
  });
});

it('shares Planner health wording and timestamp, then clears it on later observed traffic', () => {
  const { store, toast } = fixture();
  store.record('work', 'reachable', { text: 'Refused · start the Planner with --allowed-host for this address', tone: 'bad', indicator: 'warning' });
  const wording = () => describeSource('work', { config: NOT_CHECKED, observed: store.getSnapshot().work, now: at(14, 2) });
  expect(wording()).toMatchObject({ label: 'Refused', tone: 'bad', indicator: 'warning', detail: 'start the Planner with --allowed-host for this address · observed 14:02' });
  store.recordResponse('work', ok);
  expect(wording()).toMatchObject({ label: 'Reachable', detail: 'observed 14:02' });
  expect(toast.success).not.toHaveBeenCalled(); expect(toast.warning).not.toHaveBeenCalled();
});

describe('an old or doubted answer is history, not the current state', () => {
  const seenAt = at(14, 2);
  const reachable = { state: 'reachable' as const, at: seenAt };
  const wording = (now: number, observed: Parameters<typeof describeSource>[1]['observed'] = reachable) => describeSource('work', { config: NOT_CHECKED, observed, now });

  it('says Reachable only while the answer is fresh, then "Last reachable" with the time and no claim about now', () => {
    expect(wording(seenAt + 60_000)).toMatchObject({ label: 'Reachable', detail: 'observed 14:02', indicator: 'success' });
    expect(wording(seenAt + OBSERVATION_STALE_MS - 1)).toMatchObject({ label: 'Reachable' });
    const old = wording(seenAt + OBSERVATION_STALE_MS);
    expect(old).toMatchObject({ label: 'Last reachable', detail: '14:02 · not rechecked since', indicator: 'unknown', tone: 'neutral', stale: true });
    expect(old.text).toBe('Last reachable · 14:02 · not rechecked since');
    expect(old.text).not.toMatch(/^Reachable/u);
  });

  it('keeps an old Unreachable as what it was: the last try', () => {
    expect(wording(seenAt + 3 * OBSERVATION_STALE_MS, { state: 'unreachable', at: seenAt })).toMatchObject({ label: 'Unreachable', detail: 'last tried 14:02', indicator: 'warning' });
  });

  it('a later request with no clear answer ends the claim at once, and a clear answer restores it', () => {
    const { store, setTime } = fixture(seenAt);
    store.recordResponse('work', ok);
    setTime(seenAt + 90_000);
    store.recordResponse('work', unknown);
    const doubted = store.getSnapshot().work!;
    expect(doubted).toMatchObject({ state: 'reachable', at: seenAt, doubtAt: seenAt + 90_000 });
    expect(wording(seenAt + 90_000, doubted)).toMatchObject({ label: 'Last reachable', detail: '14:02 · a later request got no clear answer', stale: true });
    setTime(seenAt + 100_000);
    store.recordResponse('work', ok);
    const back = store.getSnapshot().work!;
    expect(back.doubtAt).toBeUndefined();
    expect(wording(seenAt + 100_000, back)).toMatchObject({ label: 'Reachable' });
  });

  it('a request with no clear answer before any answer proves nothing and records nothing', () => {
    const { store, toast } = fixture();
    const listener = vi.fn(); store.subscribe(listener);
    store.recordResponse('work', unknown);
    expect(store.getSnapshot().work).toBeNull(); expect(listener).not.toHaveBeenCalled();
    expect(toast.warning).not.toHaveBeenCalled();
  });

  it('says nothing new about the state: no toast and the same reachability', () => {
    const { store, toast } = fixture();
    store.recordResponse('work', ok); store.recordResponse('work', unknown);
    expect(store.getSnapshot().work?.state).toBe('reachable');
    expect(toast.warning).not.toHaveBeenCalled(); expect(toast.success).not.toHaveBeenCalled();
  });
});
