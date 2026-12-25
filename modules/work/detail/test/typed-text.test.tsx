import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, within } from '@testing-library/react';
import { createWorkStore, REPLAY_FEATURE, shownText, type Item, type ItemPatch, type WorkStore } from '../../core';
import { clonePlain } from '../../core/clone';
import { Coverage, rng, seedsUnderTest, tick, withContext } from '../../core/test/property-support';
import { createPlannerLive } from '../../live';
import { fixtureTransport } from '../../live/test/support';
import type { PlannerTransport, WorkRoute } from '../../live/transport';
import { clock, counter, setup } from '../../board/test/fixtures';
import { Host } from '../../board/test/host';
import { createDetailState } from '../detail-state';
import { NOTES_DEBOUNCE_MS } from '../edits';

// One rule for text typed on a card: it goes away only when the Planner has confirmed exactly that text, or the person
// discards it. Not on a Check, an Apply, Stop tracking, a refresh or a restart, nor because it equals a stored value.
// And what is sent, Keep mine included, is always the text as the person last left it, never an earlier copy. What HQ
// finds on this device when it opens is not sent at all until the person says so, and goes away once the Planner is
// found to hold it.
//
// Everything here goes through the page: the real card, store, live adapter and device storage over the fixture Planner.

const CARD = 'it-shed';
const FIELD_NAME = { notes: 'Notes', title: 'Card title' } as const;
type Field = keyof typeof FIELD_NAME;
const ORIGINAL: Record<Field, string> = { notes: 'Primer first.', title: 'Repaint the shed' };

beforeEach(() => void vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] }));
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

const settle = async () => { for (let i = 0; i < 6; i += 1) await act(tick); };

type Fault = 'lose' | 'drop' | 'refuse' | null;
type Stored = { schema: string; queued: unknown[]; unconfirmed: unknown[]; drafts: unknown[]; typed?: { text: string }[] };

/** A file an earlier HQ left, with the text it held as that HQ kept it: inside its queued and unconfirmed writes. */
const OLD_FILES = ['queued', 'edited twice', 'conflict', 'sending', 'unconfirmed', 'unconfirmed and landed', 'unconfirmed, then queued'] as const;
type OldFile = (typeof OLD_FILES)[number];

/** People at the card in one or two windows of HQ on one computer, and a phone on the same Planner. */
async function open(field: Field, { windows = 1, old }: { windows?: 1 | 2; old?: OldFile } = {}) {
  const env = await setup({ features: [REPLAY_FEATURE], load: false });
  const wire = fixtureTransport(env.fixture);
  const now = clock();
  let offline = false;
  /** The file on this computer. A save over a revision its window has not read is refused, as in the app. */
  let [file, revision]: [Stored | null, number] = [null, 0];
  /** The Planner's text was changed by someone other than this window, or HQ cannot know: only then may it ask. */
  let foreign = false;
  const stored = () => env.fixture.control.stored().find((entry) => entry.id === CARD)!;
  const textOf = (patch: unknown) => (patch as ItemPatch | undefined)?.[field] as string | undefined;

  function createWindow(name: string) {
    const requestId = counter(`typed-${name}-`);
    const holding: WorkRoute[] = [];
    const held: (() => void)[] = [];
    /** What happens to the next save or Apply: its answer is lost, it never arrives, or the Planner refuses it for now. */
    let fault: Fault = null;
    let disk = true;
    let store!: WorkStore;
    let page: HTMLElement | null = null;
    let close = () => {};
    /** What the person typed and nobody has confirmed or discarded, and that text once they asked for it to be saved. */
    let typed: string | null = null;
    let left: string | null = null;
    /** The text as HQ found it when it opened, until the person has it saved. While it is unchanged, leaving the field sends nothing. */
    let found: string | null = null;
    /** Texts of this field that are not shown yet: what the windows held at the last restart. */
    let next: string[] = [];
    const show = (text: string) => { [typed, found, left] = [next.splice(next.indexOf(text), 1)[0]!, text, null]; };
    /** What the Planner has told HQ this field holds since it opened. */
    let read = new Set<string>();
    /** The person has this text saved. */
    const ask = () => { [left, found] = [typed, null]; };
    /** The last text of this field the Planner took from this window. */
    let taken: string | undefined;
    const faults: string[] = [];
    /** The requests the Planner has carried out, and those HQ has asked about since the last look. */
    const landed = new Set<string>();
    const tracked = new Set<string>();
    let noticed = 0;

    const planner = (alive: () => boolean): PlannerTransport['call'] => async (route, params) => {
      if (offline || !alive()) return { ok: false, kind: 'unavailable' };
      const replay = params as { mode?: string; original?: { params: { patch?: unknown } } };
      const sent = route === 'patch' ? textOf((params as { patch: unknown }).patch)
        : route === 'replay' && replay.mode === 'resend' ? textOf(replay.original!.params.patch) : undefined;
      if (typed === null && next.includes(sent ?? '') && route === 'replay') show(sent!);
      // Only the text as it is now is ever sent; by itself, only after the person left it.
      if (sent !== undefined && (sent !== typed || (route === 'patch' && sent !== left))) {
        faults.push(`${route} sent “${sent}”; the field holds “${typed}”, left as “${left}”`);
      }
      const meets = sent === undefined ? null : fault;
      if (sent !== undefined) fault = null;
      if (meets === 'refuse') return { ok: false, kind: 'unavailable' };
      // A request with no answer is the person's to check: the same text does not go again by itself.
      if (meets) left = null;
      if (meets === 'drop') return { ok: false, kind: 'unknown' };
      const answer = await wire.transport.call(route, params);
      const { status, body } = answer as { status?: number; body?: { outcome?: string } };
      if (route === 'state' && status === 200) for (const each of (body as unknown as { items: Item[] }).items) if (each.id === CARD) read.add(shownText(each[field]));
      if (status === 200 && sent !== undefined) landed.add((params as { requestId: string }).requestId);
      // An Apply the Planner refuses was still asked for: the text goes the ordinary way, compared with the newer card.
      if (route === 'replay' && sent !== undefined && status !== 200 && sent === typed) ask();
      if (status === 200) taken = sent ?? (body?.outcome === 'replayed' ? textOf(replay.original!.params.patch) : undefined) ?? taken;
      return meets === 'lose' ? { ok: false, kind: 'unknown' } : answer;
    };
    const transport = (alive: () => boolean): PlannerTransport => ({
      async call(route, params) {
        const answer = await planner(alive)(route, params);
        const at = holding.indexOf(route);
        if (at >= 0) {
          holding.splice(at, 1);
          await new Promise<void>((resolve) => held.push(resolve));
        }
        return answer;
      },
    });

    async function start() {
      let [alive, seen] = [true, -1];
      const live = createPlannerLive(transport(() => alive));
      store = createWorkStore(live.port, {
        now, newRequestId: requestId, recovery: live.recovery,
        persistence: {
          load: async () => { seen = revision; return clonePlain(file); },
          save: async (value) => {
            if (!alive || !disk || seen !== revision) throw new Error('refused');
            file = clonePlain(value) as Stored;
            seen = revision += 1;
          },
        },
      });
      noticed = 0;
      store.subscribe(() => { for (const { requestId } of store.getState().unconfirmed) tracked.add(requestId); });
      await store.load();
      const shown = render(<Host store={store} feedback={env.feedback} detail={createDetailState()} initialOpen={CARD} />);
      page = shown.container;
      close = () => { alive = false; page = null; shown.unmount(); while (held.length) held.shift()!(); holding.length = 0; };
      await settle();
      if (typed === null && find()) settled(null);
    }

    const card = () => page!.querySelector<HTMLElement>('aside.work-detail')!;
    /** The field; null while HQ has not read the Planner since a restart. */
    const find = () => within(card()).queryByLabelText(FIELD_NAME[field], { selector: 'textarea, input' }) as HTMLTextAreaElement | null;
    const input = () => find()!;
    // Looked up several times a step; a search by role would make up most of this test's time.
    const button = (label: string) => [...page!.querySelectorAll('button')].find((each) => each.textContent === label && !each.closest('[inert], [aria-hidden="true"]'));
    const press = async (label: string) => {
      const target = button(label);
      if (target) fireEvent.click(target);
      await settle();
      return !!target;
    };
    /** The field's text was settled: the text another window left there is the field's text now. */
    const settled = (was: string | null) => {
      typed = left = found = null;
      const shown = find()?.value;
      if (next.includes(shown ?? '')) show(shown!);
      // The same text left twice may be kept once.
      else if (next.some((text) => text !== was)) faults.push(`“${next}” from another window is gone: the card shows “${shown}”`);
      else next = [];
    };
    return {
      press, button, start,
      close: () => close(),
      isOpen: () => page !== null,
      /** The next save meets this; null calls off one that has not happened. */
      fail: (what: Fault) => void (fault = what),
      disk: (works: boolean) => void (disk = works),
      store: () => store,
      readable: () => find() !== null,
      shown: () => input().value,
      typed: () => typed,
      texts: () => (typed === null ? next : [typed, ...next]),
      adopt(texts: string[]) { [typed, left, found, next, taken, read] = [null, null, null, texts, undefined, new Set()]; },
      /** Throws when typed text is gone without the Planner's confirmation or a Discard, or was sent when it must not be. */
      verify() {
        const shown = find()?.value;
        if (typed === null && next.length && shown !== undefined) settled(null);
        // The Planner has it: it took it, or HQ found it on the device and has read it there.
        const arrived = taken === typed || (found === typed && read.has(typed!));
        if (shown !== undefined && typed !== null && shown !== typed) {
          if (!arrived) faults.push(`typed “${typed}” is gone: the card shows “${shown}”`);
          settled(typed);
        } else if (typed !== null && arrived && store.typed.stored().length <= next.length) settled(typed);
        if (button('Keep mine') && !foreign) faults.push('HQ asks about a change nobody made');
        const kept = file?.typed?.map(({ text }) => text) ?? [];
        if (typed !== null && store.typed.get(CARD, field) && !kept.includes(typed) && !page!.textContent!.includes('Not kept on this device')) {
          faults.push(`“${typed}” is not on this device, and HQ does not say so`);
        }
        // HQ says that a change never arrived only of one that did not.
        const { unconfirmed, notices } = store.getState();
        const said = notices.filter(({ text }) => text.includes('never reached the Planner')).length;
        const answered = [...tracked].filter((id) => !unconfirmed.some(({ requestId }) => requestId === id));
        if (said - noticed > answered.filter((id) => !landed.has(id)).length) faults.push('HQ says a change never reached the Planner, which has it');
        for (const id of answered) tracked.delete(id);
        noticed = said;
        if (faults.length) throw new Error(`window ${name}: ${faults.join('\n')}`);
      },
      async type(text: string) {
        if (input().value === text) return;
        typed = text;
        fireEvent.change(input(), { target: { value: text } });
        await settle();
      },
      async leave() {
        // An empty title cannot be saved, so the text asked for before it still is.
        if (typed !== found && (field !== 'title' || typed !== '')) ask();
        fireEvent.blur(input());
        await settle();
      },
      /** The typing pause that saves notes by itself. */
      pause() { if (field === 'notes' && typed !== found) ask(); },
      async escape() {
        const [was, kept, asks] = [typed, store.typed.stored().length, button('Keep mine')];
        fireEvent.keyDown(input(), { key: 'Escape' });
        await settle();
        if (asks && input().value !== was) faults.push(`Escape dropped “${was}”, which HQ said it keeps until the person chooses`);
        // What was typed since the field was last left is dropped; text already on its way stays.
        const shown = input().value;
        if (kept && store.typed.stored().length === kept) { typed = shown; if (left !== typed) left = null; } else settled(was);
      },
      async keepMine() {
        if (!button('Keep mine')) return false;
        ask();
        return press('Keep mine');
      },
      /** For text HQ found when it opened. */
      async send() {
        if (!button('Send')) return false;
        if (found !== typed) faults.push(`HQ asks about “${typed}”, which was typed since it opened`);
        if (field !== 'title' || typed !== '') ask();
        return press('Send');
      },
      async discard() {
        const name = ['Use theirs', 'Discard'].find((candidate) => button(candidate));
        if (!name) return false;
        const was = typed;
        await press(name);
        settled(was);
        return true;
      },
      async stopTracking() {
        const request = store.getState().unconfirmed[0]?.write;
        if (!button('Stop tracking')) return false;
        // Whether it was saved is not known, and the person has let it go: it is theirs to save again.
        if (request?.op === 'patch' && textOf(request.patch) === typed) left = null;
        foreign = true;
        return press('Stop tracking');
      },
      // Not awaited: a poll that sends what waited also waits for held answers.
      async poll() { void store.poll(); await settle(); },
      /** The next answer to `route` waits for `release`. */
      hold: (route: WorkRoute) => void holding.push(route),
      /** Lets one held answer through, the oldest unless told otherwise. */
      async release(which = 0) { holding.length = 0; held.splice(which % Math.max(held.length, 1), 1)[0]?.(); await settle(); return held.length > 0; },
      waiting: () => held.length,
    };
  }

  const one = createWindow('one');
  const two = createWindow('two');
  if (old) {
    const item = stored();
    const patch = (text: string) => ({ op: 'patch', id: CARD, revision: item.revision, patch: { [field]: text } });
    const entry = (id: string, text: string, over: object = {}) => ({ queueId: `old-${id}`, requestId: `old-request-${id}`, write: patch(text), base: item, queuedAt: now().toISOString(), state: 'queued', ...over });
    const params = { id: CARD, requestId: 'old-request-lost', revision: item.revision, patch: { [field]: 'old text' } };
    const lost = {
      requestId: params.requestId, write: patch('old text'), attemptedAt: now().toISOString(), baseVersion: env.fixture.control.stateVersion(), state: 'unconfirmed', possiblySavedIds: [],
      intent: { v: 1, requestId: params.requestId, sentAfterVersion: env.fixture.control.stateVersion(), call: { route: 'patch', params } },
    };
    if (old === 'unconfirmed and landed') await wire.transport.call('patch', params as never);
    const [queued, unconfirmed] = {
      queued: [[entry('a', 'old text')], []],
      'edited twice': [[entry('a', 'old'), entry('b', 'old text', { base: { ...item, [field]: 'old' } })], []],
      conflict: [[entry('a', 'old text', { state: 'conflict', conflict: { fields: [field], current: { ...item, [field]: 'phone', revision: item.revision + 1 } } })], []],
      sending: [[entry('a', 'old text', { state: 'sending' })], []],
      unconfirmed: [[], [lost]],
      'unconfirmed and landed': [[], [lost]],
      'unconfirmed, then queued': [[entry('b', 'old text, longer', { base: { ...item, [field]: 'old text' } })], [lost]],
    }[old];
    [file, revision] = [{ schema: 'hq.work-durable/v1', savedAt: now().toISOString(), queued, unconfirmed, drafts: [] } as Stored, 1];
    const text = old === 'unconfirmed, then queued' ? 'old text, longer' : 'old text';
    one.adopt([text]);
    foreign = true;
  }
  async function reopen(texts: string[]) {
    one.close();
    if (two.isOpen()) two.close();
    two.adopt([]);
    one.adopt(texts);
    one.disk(true);
    await one.start();
  }
  await one.start();
  if (windows === 2) { foreign = true; await two.start(); }

  return {
    ...one, two, stored,
    verify() { one.verify(); if (two.isOpen()) two.verify(); },
    async phone(patch: ItemPatch) {
      if (textOf(patch) !== undefined) foreign = true;
      await env.device.patch(CARD, stored().revision, patch, env.otherRid());
      await settle();
    },
    async wait() {
      one.pause();
      two.pause();
      await act(async () => { vi.advanceTimersByTime(NOTES_DEBOUNCE_MS); });
      await settle();
    },
    async network(up: boolean) { offline = !up; await one.poll(); if (two.isOpen()) await two.poll(); },
    /** Quits HQ and opens it again, in one window. */
    async restart() {
      for (const window of [one, two]) if (window.isOpen()) { window.disk(true); await window.poll(); }
      await reopen([...one.texts(), ...(two.isOpen() ? two.texts() : [])]);
    },
    /** The same, with this device as it is: what it could not store is gone, an answer included. */
    async crash() {
      foreign = true;
      await reopen((file?.typed ?? []).map(({ text }) => text));
    },
  };

}

describe('typed text stays until the Planner confirms it or the person discards it', () => {
  it('Escape does not drop the text that Changed elsewhere says is kept', async () => {
    const h = await open('title');
    await h.type('mine');
    await h.phone({ title: 'theirs' });
    await h.leave();
    expect(h.button('Keep mine')).toBeTruthy();
    await h.escape();
    expect(h.shown()).toBe('mine');
    h.verify();
    await h.keepMine();
    expect(h.stored().title).toBe('mine');
  });

  it('the original text typed back while a Check is running is saved, not dropped', async () => {
    const h = await open('notes');
    h.fail('lose');
    await h.type('mistake');
    await h.leave();
    h.hold('replay');
    expect(await h.press('Check now')).toBe(true);
    await h.type(ORIGINAL.notes);
    h.hold('state');
    await h.release();
    h.verify();
    while (await h.release()) { /* every held answer */ }
    h.verify();
    await h.leave();
    await h.poll();
    h.verify();
    expect(h.stored().notes).toBe(ORIGINAL.notes);
    expect(h.button('Keep mine')).toBeUndefined();
  });

  it('new text typed while a Check is running is saved, with no needless choice left open', async () => {
    const h = await open('notes');
    h.fail('lose');
    await h.type('mistake');
    await h.leave();
    h.hold('replay');
    await h.press('Check now');
    await h.type('better');
    h.hold('state');
    await h.release();
    expect(h.button('Keep mine')).toBeUndefined();
    while (await h.release()) { /* every held answer */ }
    await h.leave();
    await h.poll();
    h.verify();
    expect(h.stored().notes).toBe('better');
    expect(h.button('Keep mine')).toBeUndefined();
  });

  describe.each([['in one session', false], ['after a restart', true]] as const)('text whose queued save never arrived, %s', (_name, restart) => {
    async function lost() {
      const h = await open('notes');
      await h.network(false);
      await h.type('local text');
      await h.leave();
      h.fail('drop');
      await h.network(true);
      expect(h.store().getState().unconfirmed).toHaveLength(1);
      if (restart) await h.restart();
      await h.press('Check now');
      expect(h.stored().notes).toBe(ORIGINAL.notes);
      return h;
    }

    it('is still in the field after Stop tracking', async () => {
      const h = await lost();
      expect(await h.press('Stop tracking')).toBe(true);
      h.verify();
      expect(h.shown()).toBe('local text');
      await h.restart();
      h.verify();
      await h.leave();
      expect(h.stored().notes).toBe(ORIGINAL.notes);
      expect(await h.send()).toBe(true);
      expect(h.stored().notes).toBe('local text');
    });

    it('is still in the field, with the choice to keep it, after the Planner refuses Apply', async () => {
      const h = await lost();
      await h.phone({ notes: 'phone' });
      expect(await h.press('Apply: save it now')).toBe(true);
      h.verify();
      expect(h.shown()).toBe('local text');
      expect(h.stored().notes).toBe('phone');
      await h.restart();
      h.verify();
      expect(await h.keepMine()).toBe(true);
      h.verify();
      expect(h.stored().notes).toBe('local text');
    });
  });

  it('Keep mine sends the text as it is now, not the edit the person gave up', async () => {
    const h = await open('notes');
    await h.type('mistake');
    await h.phone({ notes: 'phone' });
    await h.leave();
    expect(h.button('Keep mine')).toBeTruthy();
    await h.type(ORIGINAL.notes);
    await h.leave();
    await h.keepMine();
    h.verify();
    expect(h.stored().notes).toBe(ORIGINAL.notes);
    expect(h.button('Keep mine')).toBeUndefined();
  });

  it('two Checks of one lost save share its answer, which never touches what was typed after it', async () => {
    const h = await open('notes');
    h.fail('lose');
    await h.type('mistake');
    await h.leave();
    h.hold('replay');
    await h.press('Check now');
    const { requestId } = h.store().getState().unconfirmed[0]!;
    void h.store().checkUnconfirmed(requestId);
    await settle();
    await h.type('better');
    await h.leave();
    await h.type('mistake');
    expect(h.waiting()).toBe(1);
    await h.release();
    h.verify();
    expect(h.shown()).toBe('mistake');
    await h.leave();
    await h.poll();
    expect(h.stored().notes).toBe('mistake');
    expect(h.button('Keep mine')).toBeUndefined();
  });

  it('a late answer to a request the person stopped tracking does nothing', async () => {
    const h = await open('notes');
    h.fail('lose');
    await h.type('mistake');
    await h.leave();
    h.hold('replay');
    await h.press('Check now');
    await h.stopTracking();
    await h.type('better');
    await h.leave();
    if (h.button('Keep mine')) await h.keepMine();
    expect(h.stored().notes).toBe('better');
    await h.type('mistake');
    await h.release();
    h.verify();
    expect(h.shown()).toBe('mistake');
    expect(h.button('Keep mine')).toBeUndefined();
  });

  it('Apply is not offered for text the person has replaced, and the text as it is now is saved instead', async () => {
    const h = await open('notes');
    h.fail('drop');
    await h.type('mistake');
    await h.leave();
    await h.press('Check now');
    expect(h.button('Apply: save it now')).toBeTruthy();
    await h.type(ORIGINAL.notes);
    expect(h.button('Apply: save it now')).toBeUndefined();
    h.fail('refuse');
    await h.leave();
    h.verify();
    expect(h.stored().notes).toBe(ORIGINAL.notes);
    await h.poll();
    h.verify();
    expect(h.store().getState()).toMatchObject({ queued: [], unconfirmed: [] });
  });

  it('typing while Apply is running waits for its answer: HQ does not say that the change never arrived', async () => {
    const h = await open('notes');
    h.fail('drop');
    await h.type('mistake');
    await h.leave();
    await h.press('Check now');
    h.verify();
    h.hold('replay');
    expect(await h.press('Apply: save it now')).toBe(true);
    expect(h.stored().notes).toBe('mistake');
    await h.type('better');
    h.verify();
    expect(h.store().getState().unconfirmed).toHaveLength(1);
    await h.leave();
    h.verify();
    while (await h.release()) { /* every held answer */ }
    await h.poll();
    h.verify();
    expect(h.stored().notes).toBe('better');
    expect(h.store().getState()).toMatchObject({ queued: [], unconfirmed: [], conflicts: [] });
    expect(h.button('Keep mine')).toBeUndefined();
  });

  it('typing while an Apply that never arrives is running is saved once that is known', async () => {
    const h = await open('notes');
    h.fail('drop');
    await h.type('mistake');
    await h.leave();
    await h.press('Check now');
    h.hold('replay');
    h.fail('drop');
    await h.press('Apply: save it now');
    await h.type('better');
    await h.leave();
    h.verify();
    while (await h.release()) { /* every held answer */ }
    expect(h.stored().notes).toBe(ORIGINAL.notes);
    await h.press('Check now');
    await h.poll();
    h.verify();
    expect(h.stored().notes).toBe('better');
    expect(h.store().getState()).toMatchObject({ queued: [], unconfirmed: [] });
  });

  it('a save cut off by a crash is not sent again after Stop tracking until the person says so', async () => {
    const h = await open('notes');
    h.hold('patch');
    await h.type('mine');
    h.fail('drop');
    await h.leave();
    await h.network(false);
    await h.restart();
    await h.network(true);
    expect(h.store().getState().unconfirmed).toHaveLength(1);
    await h.network(false);
    await h.stopTracking();
    await h.network(true);
    h.verify();
    expect(h.stored().notes).toBe(ORIGINAL.notes);
    expect(h.shown()).toBe('mine');
    await h.leave();
    expect(h.stored().notes).toBe(ORIGINAL.notes);
    expect(await h.send()).toBe(true);
    expect(h.stored().notes).toBe('mine');
  });

  it('a title that was cleared after it waited offline is not sent', async () => {
    const h = await open('title');
    await h.network(false);
    await h.type('mistake');
    await h.leave();
    await h.type('');
    await h.leave();
    await h.network(true);
    h.verify();
    expect(h.stored().title).toBe(ORIGINAL.title);
    expect(h.shown()).toBe('');
    await h.type('Paint the shed');
    await h.leave();
    expect(h.stored().title).toBe('Paint the shed');
  });

  it('text whose save the device refuses is not said to be kept, and is once the device works again', async () => {
    const h = await open('notes');
    h.disk(false);
    await h.network(false);
    await h.type('mine');
    await h.leave();
    h.verify();
    expect(document.body.textContent).toContain('Not kept on this device');
    expect(document.body.textContent).toContain('Offline · not kept on this device');
    expect(document.body.textContent).not.toContain('Changes are kept on this device');
    h.disk(true);
    await h.poll();
    h.verify();
    expect(document.body.textContent).not.toContain('ot kept on this device');
    await h.restart();
    await h.network(true);
    h.verify();
    expect(await h.send()).toBe(true);
    expect(h.stored().notes).toBe('mine');
  });

  it.each([['notes', 'Primer first. Then two coats.'], ['title', 'Repaint the old shed']] as const)('%s typed just before HQ closed wait in their field for Send, Discard or more typing once it is open again', async (field, text) => {
    for (const answer of ['send', 'discard', 'type'] as const) {
      const h = await open(field);
      await h.type(text);
      await h.restart();
      await h.poll();
      await h.leave();
      if (field === 'title') await h.escape();
      h.verify();
      expect(h.stored()[field]).toBe(ORIGINAL[field]);
      expect(h.shown()).toBe(text);
      expect(document.body.textContent).toContain('Not confirmed before HQ closed');
      expect(h.store().getState().save).toEqual({ kind: 'queued', count: 1 });
      if (answer === 'type') { await h.type(`${text} And sand it.`); await h.leave(); }
      else await h[answer]();
      h.verify();
      const expected = { send: text, discard: ORIGINAL[field], type: `${text} And sand it.` }[answer];
      expect(h.stored()[field]).toBe(expected);
      expect(h.shown()).toBe(expected);
      expect(document.body.textContent).not.toContain('Not confirmed before HQ closed');
      cleanup();
    }
  });

  it('text the Planner took although this device could not note it is let go of when HQ opens again', async () => {
    const h = await open('notes');
    await h.type('mine');
    h.disk(false);
    h.fail('lose');
    await h.leave();
    await h.crash();
    h.verify();
    expect(h.stored().notes).toBe('mine');
    expect(h.store().typed.stored()).toEqual([]);
    expect(document.body.textContent).not.toContain('Not confirmed before HQ closed');
  });

  it('text typed just before HQ closed asks first when it changed elsewhere meanwhile', async () => {
    const h = await open('notes');
    await h.type('mine');
    await h.network(false);
    await h.phone({ notes: 'phone' });
    await h.restart();
    await h.network(true);
    h.verify();
    expect(h.stored().notes).toBe('phone');
    expect(h.shown()).toBe('mine');
    expect(await h.keepMine()).toBe(true);
    expect(h.stored().notes).toBe('mine');
  });
});

// ------------------------------------------------------------------ any order

const STEPS = 45;
/** Well over the half second one order takes alone, for a computer that is busy with the rest of the tests. */
const LIMIT = 20_000;
/**
 * Orders that once broke the rule: a Check and a late answer (3025, 3063), Stop tracking (3017), Keep mine (3028). And
 * one with a restart after Stop tracking (9026), where a text that may have been saved must not go again by itself.
 */
const BROKE = [3017, 3025, 3028, 3063, 9026];
const TEXTS: Record<Field, readonly string[]> = {
  notes: [ORIGINAL.notes, 'mistake', 'mine', 'mine and more', ''],
  title: [ORIGINAL.title, 'mistake', 'mine', 'mine and more', ''],
};
const OPERATIONS = {
  type: 9, leave: 7, wait: 1, escape: 1, lose: 3, drop: 5, refuse: 1, hold: 3, release: 5, offline: 2, online: 4, poll: 3,
  check: 6, checkOnCard: 2, apply: 9, stop: 3, keepMine: 5, send: 2, discard: 2, phone: 3, phoneElsewhere: 1, diskFails: 2, diskWorks: 2, restart: 2, crash: 1,
} as const;
type Operation = keyof typeof OPERATIONS;
type Start = Parameters<typeof open>[1];

async function run(seed: number, field: Field, coverage: Coverage, start: Start = {}) {
  const random = rng(seed);
  const h = await open(field, start);
  const trace: string[] = [];
  let phones = 0;
  const step = async (operation: Operation, w: typeof h | typeof h.two): Promise<string | boolean | void> => {
    if (['type', 'leave', 'escape'].includes(operation) && !w.readable()) return false;
    switch (operation) {
      case 'type': { const text = random.pick(TEXTS[field]); await w.type(text); return `“${text}”`; }
      case 'leave': return w.leave();
      case 'wait': return h.wait();
      case 'escape': return field === 'title' && w.typed() !== null ? w.escape() : false;
      case 'lose': w.fail('lose'); return;
      case 'drop': w.fail('drop'); return;
      case 'refuse': w.fail('refuse'); return;
      case 'hold': { const route = random.pick(['patch', 'replay', 'state'] as const); w.hold(route); return route; }
      case 'release': return void await w.release(random.int(4));
      case 'offline': return h.network(false);
      case 'online': return h.network(true);
      case 'poll': return w.poll();
      case 'check': return w.press('Check now');
      case 'checkOnCard': return w.press('Check');
      case 'apply': return w.press('Apply: save it now');
      case 'stop': return w.stopTracking();
      case 'keepMine': return w.keepMine();
      case 'send': return w.send();
      case 'discard': return w.discard();
      case 'phone': { const text = `phone ${phones += 1}`; await h.phone({ [field]: text }); return `“${text}”`; }
      case 'phoneElsewhere': return h.phone({ area: `Area ${phones += 1}` });
      case 'diskFails': w.disk(false); return;
      case 'diskWorks': w.disk(true); return;
      case 'restart': return h.restart();
      case 'crash': return start.old ? false : h.crash();
    }
  };
  for (let i = 0; i < STEPS;) {
    const operation = random.weighted(OPERATIONS);
    const second = h.two.isOpen() && random.chance(0.4);
    try {
      const done = await step(operation, second ? h.two : h);
      // A button that is not there is not a step.
      if (done === false) continue;
      i += 1;
      coverage.hit(operation);
      trace.push(`${second ? 'two: ' : ''}${operation}${typeof done === 'string' ? ` ${done}` : ''}`);
      h.verify();
    } catch (error) {
      throw withContext(seed, i, trace.concat(`(${operation})`), error);
    }
  }
  // Whatever happened, the person can always get their text saved without help.
  try {
    for (const w of [h.two, h]) {
      if (!w.isOpen()) continue;
      w.fail(null);
      w.disk(true);
      while (await w.release()) { /* every held answer */ }
      await h.network(true);
      const busy = () => w.store().getState().unconfirmed.length || w.button('Keep mine') || w.store().typed.get(CARD, field);
      for (let i = 0; i < 8 && busy(); i += 1) {
        for (const act of [() => w.press('Check now'), async () => await w.press('Apply: save it now') || w.stopTracking(), w.keepMine, w.send]) {
          h.verify();
          await act();
        }
        h.verify();
        // A title cannot be empty, so only another one can be saved.
        if (field === 'title' && w.shown() === '') await w.type('mine');
        const last = w.shown();
        await w.leave();
        if (!w.button('Keep mine') && !w.button('Send') && !w.store().getState().unconfirmed.length) expect(h.stored()[field]).toBe(last);
        h.verify();
      }
      await w.poll();
      h.verify();
      expect(w.shown()).toBe(h.stored()[field]);
      expect(w.store().typed.stored()).toEqual([]);
      expect(w.store().getState()).toMatchObject({ queued: [], unconfirmed: [], pending: [] });
      expect(w.button('Keep mine')).toBeUndefined();
    }
  } catch (error) {
    throw withContext(seed, STEPS, trace, error);
  }
}

const coverage = new Coverage();
describe('typing, saving, lost answers, Check, Apply, Stop tracking, Keep mine, Discard, restarts and a phone, in any order', () => {
  it.each([...BROKE, ...seedsUnderTest()].flatMap((seed) => [[seed, 'notes'], [seed, 'title']] as const))('seed %i, %s', (seed, field) => run(seed, field, coverage), LIMIT);
});

describe('the same, in two windows on one computer', () => {
  it.each(seedsUnderTest().map((seed, i) => [seed, i % 2 ? 'title' : 'notes'] as const))('seed %i, %s', (seed, field) => run(seed, field, coverage, { windows: 2 }), LIMIT);
});

describe('the same, from the file of an HQ that kept typed text inside its writes', () => {
  it.each(OLD_FILES.flatMap((old, i) => [[old, 'notes', i + 1], [old, 'title', i + 101]] as const))('%s, %s, seed %i', (old, field, seed) => run(seed, field, coverage, { old }), LIMIT);
  it('all three reached every operation', () => {
    expect(coverage.missing(Object.keys(OPERATIONS))).toEqual([]);
  });
});
