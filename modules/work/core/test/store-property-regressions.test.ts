import { describe, expect, it } from 'vitest';
import { createFixturePlanner } from '../fixtures/adapter';
import { PLANNER_PORT_KEYS, type PlannerPort } from '../port';
import type { ItemPatch } from '../types';
import { counter, gate, settled, setup } from './queue-support';

// Named regressions found by the Work store property suite (store-properties.test.ts).

/** Answers the next call to `method` now, as the Planner holds it, but hands the answer over only when released. */
function lateAnswer(port: PlannerPort, method: 'snapshot' | 'patch') {
  const release = gate();
  let armed = false;
  const wrapped: PlannerPort = {
    ...port,
    [method]: (...args: unknown[]) => {
      const answer = (port[method] as (...a: unknown[]) => Promise<unknown>)(...args);
      if (!armed) return answer;
      armed = false;
      answer.catch(() => undefined);
      return release.opened.then(() => answer);
    },
  };
  return { wrapped, arm: () => { armed = true; }, release: release.open };
}

describe('malformed edits are refused, never thrown', () => {
  it.each([['null', null], ['a string', 'notes'], ['a number', 7]])('refuses %s as a patch locally and sends nothing', async (_name, patch) => {
    const h = await setup();
    const a = h.byTitle('A');
    const writes = h.net.writes().length;
    // Before the fix `'status' in patch` threw a TypeError, so the store's patch promise rejected instead of answering.
    await expect(h.store.patch(a.id, patch as unknown as ItemPatch)).resolves.toEqual({
      status: 'failed', error: { kind: 'invalid', errors: [{ field: 'body', message: 'Expected an object of fields.' }] },
    });
    expect(h.net.writes()).toHaveLength(writes);
    // The item's queue chain is still usable.
    expect((await h.store.patch(a.id, { notes: 'after' })).status).toBe('saved');
  });
});

// A revision conflict's `current` item carries no state version, so the store orders it against snapshots by when
// each request was sent: an answer to a request sent before the store learned a newer revision of an item never takes
// that item back.
describe('the confirmed view never goes back to an older revision', () => {
  it('a snapshot requested before a conflict answer does not replace the newer current item', async () => {
    let late!: ReturnType<typeof lateAnswer>;
    const h = await setup({ wrap: (port) => (late = lateAnswer(port, 'snapshot')).wrapped });
    const a = h.byTitle('A');
    late.arm();
    const reloading = h.store.load(); // its snapshot still holds A at revision 1
    await h.device.patch(a.id, a.revision, { notes: 'theirs' }, h.otherRid());
    const outcome = await h.store.patch(a.id, { notes: 'mine' });
    expect(outcome).toMatchObject({ status: 'failed', error: { kind: 'revision_conflict', current: { revision: 2 } } });
    expect(h.byTitle('A')).toMatchObject({ revision: 2, notes: 'theirs' });

    late.release();
    await reloading;
    // Before the fix the late snapshot put A back at revision 1 with its old notes.
    expect(h.byTitle('A')).toMatchObject({ revision: 2, notes: 'theirs' });
    expect(h.store.getState().refreshDue).toBe(true);
    await h.store.poll();
    expect(h.store.getState().confirmed!.items).toEqual((await h.device.snapshot()).items);
  });

  it('a conflict answered before a newer snapshot arrived does not replace the newer item', async () => {
    let late!: ReturnType<typeof lateAnswer>;
    const h = await setup({ wrap: (port) => (late = lateAnswer(port, 'patch')).wrapped });
    const a = h.byTitle('A');
    await h.device.patch(a.id, a.revision, { notes: 'theirs' }, h.otherRid());
    late.arm();
    const patching = h.store.patch(a.id, { notes: 'mine' }); // refused at revision 2; the answer waits
    await settled();
    await h.device.patch(a.id, a.revision + 1, { notes: 'theirs again' }, h.otherRid());
    await h.store.poll();
    expect(h.byTitle('A')).toMatchObject({ revision: 3, notes: 'theirs again' });

    late.release();
    const outcome = await patching;
    // The caller still gets the Planner's answer as given.
    expect(outcome).toMatchObject({ status: 'failed', error: { kind: 'revision_conflict', current: { revision: 2 } } });
    // Before the fix the board went back to revision 2, and stayed there: the state version had not moved, so no
    // poll refreshed it until something else changed in the Planner.
    expect(h.byTitle('A')).toMatchObject({ revision: 3, notes: 'theirs again' });
    expect(h.store.getState().conflicts).toEqual([expect.objectContaining({ itemId: a.id, current: expect.objectContaining({ revision: 3 }) })]);
    await h.store.poll();
    expect(h.byTitle('A')).toMatchObject({ revision: 3, notes: 'theirs again' });
  });

  it('a conflict still replaces an item learned before the write was sent, even at a higher revision', async () => {
    // A Planner store replaced at the same address can hold an item at a lower revision than the one shown. The
    // conflict answer to a write sent after the shown copy was learned is authoritative, so the item stays editable.
    let target!: PlannerPort;
    const forward = Object.fromEntries(PLANNER_PORT_KEYS.map((key) => [key, (...args: unknown[]) => (target[key] as (...a: unknown[]) => Promise<unknown>)(...args)])) as unknown as PlannerPort;
    const h = await setup({ wrap: (port) => { target = port; return forward; } });
    const a = h.byTitle('A');
    for (let i = 0; i < 8; i += 1) await h.store.markReviewed(a.id);
    expect(h.byTitle('A').revision).toBe(9);

    const replaced = createFixturePlanner({ now: h.now, newId: counter('item'), stateVersion: 50 });
    for (const title of ['C', 'B', 'A']) await replaced.port.create({ title, status: 'next' }, h.otherRid());
    target = replaced.port;
    const outcome = await h.store.patch(a.id, { notes: 'mine' });
    expect(outcome).toMatchObject({ status: 'failed', error: { kind: 'revision_conflict', current: { id: a.id, revision: 1 } } });
    expect(h.byTitle('A')).toMatchObject({ revision: 1 });
    expect((await h.store.patch(a.id, { notes: 'mine' })).status).toBe('saved');
  });
});
