import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, within } from '@testing-library/react';
import { createWorkStore, REPLAY_FEATURE, type ItemPatch, type WorkStore } from '../../core';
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
// And what is sent, Keep mine included, is always the text as the person last left it, never an earlier copy.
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

/** One person at the card in HQ, and a phone on the same Planner. `fail` receives any broken part of the rule. */
async function open(field: Field) {
  const env = await setup({ features: [REPLAY_FEATURE], load: false });
  const wire = fixtureTransport(env.fixture);
  const now = clock();
  const requestId = counter('typed-');
  const holding: WorkRoute[] = [];
  const held: (() => void)[] = [];
  let document_: unknown = null;
  let offline = false;
  /** What happens to the next save: its answer is lost, it never arrives, or the Planner refuses it for now. */
  let fault: 'lose' | 'drop' | 'refuse' | null = null;
  let stop = () => {};
  let store!: WorkStore;
  /** What the person typed and nobody has confirmed or discarded, and that text as they last left the field. */
  let typed: string | null = null;
  let left: string | null = null;
  /** The last text of this field the Planner took from this HQ. */
  let taken: string | undefined;
  const faults: string[] = [];

  const textOf = (patch: unknown) => (patch as ItemPatch | undefined)?.[field] as string | undefined;
  const transport = (alive: () => boolean): PlannerTransport => ({
    async call(route, params) {
      if (offline || !alive()) return { ok: false, kind: 'unavailable' };
      const sent = route === 'patch' ? textOf((params as { patch: unknown }).patch) : undefined;
      if (sent !== undefined && sent !== left) faults.push(`sent “${sent}”, but the person left “${left}”`);
      const next = route === 'patch' ? fault : null;
      if (route === 'patch') fault = null;
      if (next === 'drop') return { ok: false, kind: 'unknown' };
      if (next === 'refuse') return { ok: false, kind: 'unavailable' };
      const before = env.fixture.control.stateVersion();
      const answer = await wire.transport.call(route, params);
      if (env.fixture.control.stateVersion() !== before) {
        const applied = sent ?? (route === 'replay' ? textOf((params as { original: { params: { patch?: unknown } } }).original.params.patch) : undefined);
        if (applied !== undefined) taken = applied;
      }
      if (next === 'lose') return { ok: false, kind: 'unknown' };
      const at = holding.indexOf(route);
      if (at >= 0) {
        holding.splice(at, 1);
        await new Promise<void>((resolve) => held.push(resolve));
      }
      return answer;
    },
  });

  async function start() {
    let alive = true;
    const live = createPlannerLive(transport(() => alive));
    store = createWorkStore(live.port, {
      now, newRequestId: requestId, recovery: live.recovery,
      persistence: {
        load: async () => clonePlain(document_),
        save: async (value) => { if (alive) document_ = clonePlain(value); },
      },
    });
    await store.load();
    const page = render(<Host store={store} feedback={env.feedback} detail={createDetailState()} initialOpen={CARD} />);
    stop = () => { alive = false; page.unmount(); };
    await settle();
  }
  await start();

  const card = () => document.querySelector<HTMLElement>('aside.work-detail')!;
  /** The field; null while HQ has not read the Planner since a restart. */
  const find = () => within(card()).queryByRole('textbox', { name: FIELD_NAME[field] }) as HTMLTextAreaElement | null;
  const input = () => find()!;
  const button = (name: string) => within(document.body).queryAllByRole('button', { name })[0];
  const stored = () => env.fixture.control.stored().find((entry) => entry.id === CARD)!;
  const press = async (name: string) => {
    const target = button(name);
    if (target) fireEvent.click(target);
    await settle();
    return !!target;
  };
  return {
    press, button, stored,
    /** The next save meets this; null calls off one that has not happened. */
    fail: (next: typeof fault) => void (fault = next),
    store: () => store,
    readable: () => find() !== null,
    shown: () => input().value,
    typed: () => typed,
    /** Throws when typed text is gone without the Planner's confirmation or a Discard, or an earlier copy was sent. */
    verify() {
      const shown = find()?.value;
      if (shown !== undefined && typed !== null && shown !== typed) {
        if (taken !== typed) faults.push(`typed “${typed}” is gone: the card shows “${shown}”`);
        typed = left = null;
      }
      if (faults.length) throw new Error(faults.join('\n'));
    },
    async type(text: string) {
      if (input().value === text) return;
      typed = text;
      fireEvent.change(input(), { target: { value: text } });
      await settle();
    },
    async leave() {
      left = typed ?? left;
      fireEvent.blur(input());
      await settle();
    },
    async wait() {
      if (field === 'notes') left = typed ?? left;
      await act(async () => { vi.advanceTimersByTime(NOTES_DEBOUNCE_MS); });
      await settle();
    },
    async escape() {
      fireEvent.keyDown(input(), { key: 'Escape' });
      await settle();
      // What was typed since the field was last left is dropped; text already on its way stays.
      const { items, confirmed } = store.getState();
      const value = (list: typeof items) => list.find(({ id }) => id === CARD)![field];
      typed = left = input().value === left && value(items) !== value(confirmed!.items) ? left : null;
    },
    async keepMine() {
      if (!button('Keep mine')) return false;
      left = typed;
      return press('Keep mine');
    },
    async discard() {
      const name = ['Use theirs', 'Discard'].find((candidate) => button(candidate));
      if (!name) return false;
      typed = left = null;
      return press(name);
    },
    async phone(patch: ItemPatch) {
      await env.device.patch(CARD, stored().revision, patch, env.otherRid());
      await settle();
    },
    // Not awaited: a poll that sends what waited also waits for held answers.
    async poll() { void store.poll(); await settle(); },
    async network(up: boolean) { offline = !up; void store.poll(); await settle(); },
    /** The next answer to `route` waits for `release`. */
    hold: (route: WorkRoute) => void holding.push(route),
    async release() { holding.length = 0; held.shift()?.(); await settle(); return held.length > 0; },
    async restart() {
      stop();
      // An opened card saves the notes it still holds, as leaving them would.
      if (field === 'notes') left = typed;
      while (held.length) held.shift()!();
      holding.length = 0;
      await start();
    },
  };
}

describe('typed text stays until the Planner confirms it or the person discards it', () => {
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

  it('text that was typed but not yet saved is still there after a restart', async () => {
    const h = await open('title');
    await h.type('Repaint the old shed');
    await h.restart();
    h.verify();
    await h.leave();
    expect(h.stored().title).toBe('Repaint the old shed');
  });
});

// ------------------------------------------------------------------ any order

const STEPS = 45;
/** Orders that once broke the rule: a Check and a late answer (3025, 3063), Stop tracking (3017), Keep mine (3028). */
const BROKE = [3017, 3025, 3028, 3063];
const TEXTS: Record<Field, readonly string[]> = {
  notes: [ORIGINAL.notes, 'mistake', 'mine', 'mine and more', ''],
  title: [ORIGINAL.title, 'mistake', 'mine', 'mine and more'],
};
const OPERATIONS = {
  type: 9, leave: 7, wait: 1, escape: 1, lose: 3, drop: 3, refuse: 1, hold: 3, release: 5, offline: 2, online: 4, poll: 3,
  check: 6, apply: 5, stop: 3, keepMine: 5, discard: 2, phone: 3, phoneElsewhere: 1, restart: 2,
} as const;
type Operation = keyof typeof OPERATIONS;

async function run(seed: number, field: Field, coverage: Coverage) {
  const random = rng(seed);
  const h = await open(field);
  const trace: string[] = [];
  let phones = 0;
  const step = async (operation: Operation): Promise<string | boolean | void> => {
    if (['type', 'leave', 'escape'].includes(operation) && !h.readable()) return false;
    switch (operation) {
      case 'type': { const text = random.pick(TEXTS[field]); await h.type(text); return `“${text}”`; }
      case 'leave': return h.leave();
      case 'wait': return h.wait();
      case 'escape': return field === 'title' && h.typed() !== null ? h.escape() : false;
      case 'lose': h.fail('lose'); return;
      case 'drop': h.fail('drop'); return;
      case 'refuse': h.fail('refuse'); return;
      case 'hold': { const route = random.pick(['patch', 'replay', 'state'] as const); h.hold(route); return route; }
      case 'release': return void await h.release();
      case 'offline': return h.network(false);
      case 'online': return h.network(true);
      case 'poll': return h.poll();
      case 'check': return h.press('Check now');
      case 'apply': return h.press('Apply: save it now');
      case 'stop': return h.press('Stop tracking');
      case 'keepMine': return h.keepMine();
      case 'discard': return h.discard();
      case 'phone': { const text = `phone ${phones += 1}`; await h.phone({ [field]: text }); return `“${text}”`; }
      case 'phoneElsewhere': return h.phone({ area: `Area ${phones += 1}` });
      case 'restart': return h.restart();
    }
  };
  for (let i = 0; i < STEPS;) {
    const operation = random.weighted(OPERATIONS);
    try {
      const done = await step(operation);
      // A button that is not there is not a step.
      if (done === false) continue;
      i += 1;
      coverage.hit(operation);
      trace.push(typeof done === 'string' ? `${operation} ${done}` : operation);
      h.verify();
    } catch (error) {
      throw withContext(seed, i, trace.concat(`(${operation})`), error);
    }
  }
  // Whatever happened, the person can always get their text saved without help.
  try {
    h.fail(null);
    while (await h.release()) { /* every held answer */ }
    await h.network(true);
    for (let i = 0; i < 6 && (h.store().getState().unconfirmed.length || h.button('Keep mine')); i += 1) {
      await h.press('Check now');
      if (!await h.press('Apply: save it now')) await h.press('Stop tracking');
      await h.keepMine();
      h.verify();
    }
    await h.leave();
    await h.poll();
    h.verify();
    if (h.typed() !== null) expect(h.stored()[field]).toBe(h.typed());
    expect(h.shown()).toBe(h.stored()[field]);
    expect(h.store().getState()).toMatchObject({ queued: [], unconfirmed: [], pending: [] });
    expect(h.button('Keep mine')).toBeUndefined();
  } catch (error) {
    throw withContext(seed, STEPS, trace, error);
  }
}

describe('typing, saving, lost answers, Check, Apply, Stop tracking, Keep mine, Discard, restarts and a phone, in any order', () => {
  const coverage = new Coverage();
  it.each([...BROKE, ...seedsUnderTest()].flatMap((seed) => [[seed, 'notes'], [seed, 'title']] as const))('seed %i, %s', (seed, field) => run(seed, field, coverage));
  it('reached every operation', () => {
    expect(coverage.missing(Object.keys(OPERATIONS))).toEqual([]);
  });
});
