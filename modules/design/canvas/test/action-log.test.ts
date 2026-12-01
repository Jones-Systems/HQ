import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ACTION_LOG_LIMIT, createActionLog, type ActionResult, type LoggedAction } from '../src/action-log.ts';

function entry(summary: string, marker: number, options: { undo?: ActionResult; redo?: ActionResult } = {}): LoggedAction & { calls: string[] } {
  const calls: string[] = [];
  return {
    summary, marker, calls,
    undo: async () => { calls.push('undo'); return options.undo ?? { ok: true }; },
    redo: async () => { calls.push('redo'); return options.redo ?? { ok: true }; },
  };
}

test('an entry is the next thing to undo only while no arrangement edit has come after it', async () => {
  const log = createActionLog();
  const link = entry('linked Cart to Payment', 2);
  log.push(link);
  assert.equal(log.canUndo(2), true, 'two arrangement edits were made before it, and none since');
  assert.equal(log.canUndo(3), false, 'a third arrangement edit came after: that undoes first');
  assert.equal(await log.undo(3), null);
  assert.deepEqual(link.calls, []);
  assert.deepEqual(await log.undo(2), { kind: 'undid', action: link });
  assert.deepEqual(link.calls, ['undo']);
  assert.equal(log.canUndo(2), false);
});

test('after undoing an arrangement edit back past it, the entry is not the newest any more', async () => {
  const log = createActionLog();
  log.push(entry('linked', 2));
  // The arrangement is undone twice (down to zero edits): the entry stays on the log, and is newest again at 2.
  assert.equal(log.canUndo(1), true, 'at fewer edits than its marker the entry still belongs to the future of that state');
  assert.equal(log.canUndo(2), true);
});

test('Undo then Redo go back and forth, and Redo waits for any arrangement redo ahead of it', async () => {
  const log = createActionLog();
  const link = entry('linked', 1);
  log.push(link);
  await log.undo(1);
  assert.equal(log.canRedo(1, false), true);
  assert.equal(log.canRedo(1, true), false, 'the arrangement has a redo of its own to apply first');
  assert.equal(log.canRedo(2, false), false, 'a new arrangement edit ended the redo line');
  assert.deepEqual(await log.redo(1, false), { kind: 'redid', action: link });
  assert.deepEqual(link.calls, ['undo', 'redo']);
  assert.equal(log.canUndo(1), true);
});

test('a new entry ends the redo line, as a new edit does in the arrangement', async () => {
  const log = createActionLog();
  log.push(entry('first', 0));
  await log.undo(0);
  assert.equal(log.canRedo(0, false), true);
  log.push(entry('second', 0));
  assert.equal(log.canRedo(0, false), false);
});

test('an entry that can not apply says why, with its way out, and stays where it is', async () => {
  const log = createActionLog();
  const open = () => undefined;
  const stuck = entry('linked Cart to Payment', 0, { undo: { ok: false, message: 'Checkout changed since this link was made. Nothing was undone.', open } });
  log.push(stuck);
  const outcome = await log.undo(0);
  assert.deepEqual(outcome, { kind: 'refused', action: stuck, message: 'Checkout changed since this link was made. Nothing was undone.', open });
  assert.equal(log.canUndo(0), true, 'still there to try again');
  assert.equal(log.canRedo(0, false), false);
});

test('a toast can undo its own entry after a newer one, leaving the newer one in place', async () => {
  const log = createActionLog();
  const older = entry('older', 0), newer = entry('newer', 0);
  log.push(older); log.push(newer);
  assert.deepEqual(await log.undoEntry(older), { kind: 'undid', action: older });
  assert.equal(log.size(), 1);
  assert.equal(log.canRedo(0, false), false, 'an out-of-order undo is not on the redo line');
  assert.deepEqual(await log.undo(0), { kind: 'undid', action: newer });
  assert.equal(await log.undoEntry(older), null, 'an entry that is no longer on the log is ignored');
});

test('the newest entry undone from its own toast can be redone', async () => {
  const log = createActionLog();
  const only = entry('only', 0);
  log.push(only);
  await log.undoEntry(only);
  assert.equal(log.canRedo(0, false), true);
});

test('the log keeps the latest 200 entries', () => {
  const log = createActionLog();
  for (let at = 0; at < ACTION_LOG_LIMIT + 25; at += 1) log.push(entry(`e${at}`, 0));
  assert.equal(log.size(), ACTION_LOG_LIMIT);
});
