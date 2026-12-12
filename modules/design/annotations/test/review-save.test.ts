import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import type { AnnotationDocument, AnnotationStorePort } from '../src/contract.ts';
import { AnnotationController, loadAnnotations } from '../src/controller.ts';
import { FakeClipboard, MemoryAnnotationStore, SequentialIds } from '../src/fakes.ts';
import { V1, frame } from './fixtures.ts';

async function open(store: AnnotationStorePort) {
  const controller = new AnnotationController(await loadAnnotations(store, V1), {
    store, ids: new SequentialIds(), clipboard: new FakeClipboard(),
  });
  controller.setFrame(frame());
  controller.selectTool('comment');
  return controller;
}

function signal() {
  let release!: () => void;
  const wait = new Promise<void>((resolve) => { release = resolve; });
  return { wait, release };
}

describe('review save lifecycle', () => {
  test('one undo step per note focus session, with the last value flushed when the last editor leaves', async () => {
    const store = new MemoryAnnotationStore();
    const editor = await open(store);
    const leaveCompare = editor.autosave();
    const leaveReview = editor.autosave();
    editor.draw('comment', [{ x: 30, y: 60 }]);
    await editor.save();
    const { id } = editor.snapshot.editor.document.annotations[0]!;
    const group = Symbol();
    editor.setNote(id, 'In', group);
    editor.setNote(id, 'Increase spacing', group);
    assert.equal(editor.snapshot.editor.past.length, 2);
    editor.undo();
    assert.equal(editor.snapshot.editor.document.annotations[0]!.note, '');
    editor.redo();
    await editor.save();
    assert.equal(editor.snapshot.editor.document.annotations[0]!.note, 'Increase spacing');
    editor.setNote(id, 'Increase spacing to 12 px', Symbol());
    assert.equal(editor.snapshot.editor.past.length, 3);
    leaveCompare();
    const flushed = signal();
    const unsubscribe = editor.subscribe(() => { if (editor.snapshot.save === 'saved') flushed.release(); });
    leaveReview();
    await flushed.wait;
    unsubscribe();
    const reloaded = await open(store);
    assert.equal(reloaded.snapshot.editor.document.annotations[0]!.note, 'Increase spacing to 12 px');
    assert.equal(reloaded.snapshot.editor.document.nextLetterIndex, 1);
  });

  test('a later edit during the first save is serialized and wins without duplicate writes', async () => {
    const memory = new MemoryAnnotationStore();
    const entered = signal();
    const finish = signal();
    let writing = false;
    const editor = await open({
      adapter: 'fake', load: (id) => memory.load(id),
      async save(document) {
        assert.equal(writing, false);
        writing = true;
        if (!memory.saves) { entered.release(); await finish.wait; }
        await memory.save(document);
        writing = false;
      },
    });
    const leave = editor.autosave();
    editor.draw('comment', [{ x: 11, y: 72 }]);
    await entered.wait;
    const { id } = editor.snapshot.editor.document.annotations[0]!;
    editor.setNote(id, 'Second edit');
    editor.toggleRevisit(id);
    const saving = editor.save();
    finish.release();
    await saving;
    leave();
    assert.equal(memory.saves, 2);
    assert.deepEqual((await loadAnnotations(memory, V1)).document, editor.snapshot.editor.document);
    assert.equal(editor.snapshot.save, 'saved');
  });

  test('a stale controller refuses to overwrite a later version of the document', async () => {
    const store = new MemoryAnnotationStore();
    const review = await open(store);
    const other = await open(store);
    other.draw('comment', [{ x: 30, y: 20 }], 'Saved elsewhere');
    await other.save();
    review.draw('comment', [{ x: 10, y: 10 }], 'Review edit');
    await assert.rejects(review.save(), /changed/u);
    assert.equal(review.snapshot.save, 'conflict');
    assert.equal(store.saves, 1);
    assert.equal((await open(store)).snapshot.editor.document.annotations[0]!.note, 'Saved elsewhere');
    assert.match(review.exportText(), /Review edit/u);
  });

  test('lost write receipts are read back without replay, including a delayed arrival', async () => {
    const memory = new MemoryAnnotationStore();
    const writes: AnnotationDocument[] = [];
    const editor = await open({
      adapter: 'fake', load: (id) => memory.load(id),
      async save(document) { writes.push(document); throw new Error('Reply lost'); },
    });
    editor.draw('comment', [{ x: 13, y: 24 }]);
    await assert.rejects(editor.save(), /Reply lost/u);
    assert.equal(editor.snapshot.save, 'unknown');
    await assert.rejects(editor.save(), /unknown/u);
    assert.equal(writes.length, 1);
    await memory.save(writes[0]!);
    assert.equal(await editor.save(), 'saved');
    assert.equal(editor.snapshot.save, 'saved');
    assert.equal(writes.length, 1);
  });

  test('a definite refusal keeps edits for explicit retry and never writes unsupported data', async () => {
    const memory = new MemoryAnnotationStore();
    let denied = true;
    const editor = await open({
      adapter: 'fake', load: (id) => memory.load(id),
      async save(document) {
        if (denied) throw Object.assign(new Error('Unavailable'), { kind: 'unavailable' });
        await memory.save(document);
      },
    });
    editor.draw('comment', [{ x: 14, y: 20 }]);
    await assert.rejects(editor.save(), /Unavailable/u);
    assert.equal(editor.snapshot.save, 'failed');
    assert.equal(memory.saves, 0);
    denied = false;
    await editor.save();
    assert.equal(memory.saves, 1);
    memory.records.set(V1, JSON.stringify({ schema: 'future' }));
    editor.undo();
    await assert.rejects(editor.save(), /cannot be edited/u);
    assert.equal(memory.saves, 1);
  });
});
