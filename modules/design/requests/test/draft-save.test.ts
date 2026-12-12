import assert from 'node:assert/strict';
import { test } from 'node:test';
import { canonicalBytes } from '../src/jcs.ts';
import { draftKeyOf, env, readyDraft, source } from './fixtures.ts';

test('a queued drain and a late debounce cannot retry a refused save', async () => {
  const e = env();
  const { session, requestId } = await readyDraft(e);
  const save = e.store.saveDraft.bind(e.store);
  let attempts = 0;
  e.store.saveDraft = async draft => {
    if (++attempts === 1) throw Object.assign(new Error('Unavailable'), { kind: 'unavailable' });
    return save(draft);
  };
  session.edit({ type: 'set-title', title: 'Local edit' });
  e.scheduler.advance(399);
  await Promise.all([session.flushPending(), session.flush(), session.flushPending()]);
  e.scheduler.advance(1);
  await session.flushPending();
  assert.equal(attempts, 1);
  assert.equal(session.state.save, 'error');
  assert.equal(session.state.unknown, false);
  assert.equal(session.state.draft?.title, 'Local edit');
  await session.flush();
  assert.equal(attempts, 2);
  assert.equal(session.state.save, 'saved');
  assert.deepEqual(e.storage.peek('workspace', draftKeyOf(requestId)), session.draftBytes());
});

test('a storage refusal allows explicit retry while an uncertain outcome fences all further writes', async () => {
  const e = env();
  const { session, requestId } = await readyDraft(e);
  const initial = e.storage.peek('workspace', draftKeyOf(requestId));
  let attempts = 0;
  e.storage.writeDocument = async () => {
    if (++attempts === 1) throw Object.assign(new Error('Read only'), { code: 'read-only' });
    throw Object.assign(new Error('Stopped waiting'), { kind: 'unavailable', outcome: 'unknown-effect' });
  };
  session.edit({ type: 'set-title', title: 'Keep me' });
  await session.flushPending();
  await session.flushPending();
  assert.equal(attempts, 1);
  assert.equal(session.state.unknown, false);
  assert.match(session.state.error ?? '', /Draft not saved/u);
  await session.flush();
  assert.equal(session.state.unknown, true);
  assert.match(session.state.error ?? '', /Draft save unconfirmed/u);
  await session.reconcile();
  await session.flush();
  assert.equal(session.state.unknown, true);
  assert.equal(session.state.draft?.title, 'Keep me');
  assert.equal(attempts, 2);
  assert.deepEqual(e.storage.peek('workspace', draftKeyOf(requestId)), initial);
});

test('a lost reply holds subsequent typing until the exact attempted version is confirmed', async () => {
  const e = env();
  const { session, requestId } = await readyDraft(e);
  const save = e.store.saveDraft.bind(e.store);
  let attempts = 0;
  e.store.saveDraft = async draft => {
    if (++attempts > 1) return save(draft);
    session.edit({ type: 'set-intent', intent: 'Typed during the first save' });
    e.scheduler.advance(400);
    await save(draft);
    throw Object.assign(new Error('Lost reply'), { kind: 'unknown' });
  };
  session.edit({ type: 'set-title', title: 'First edit' });
  await session.flushPending();
  const newest = session.draftBytes();
  assert.equal(session.state.unknown, true);
  assert.equal(session.edit({ type: 'set-title', title: 'Held' }), false);
  await session.flush();
  await session.reconcile();
  assert.equal(session.state.unknown, false);
  assert.equal(session.state.save, 'error');
  assert.deepEqual(session.draftBytes(), newest);
  assert.notDeepEqual(e.storage.peek('workspace', draftKeyOf(requestId)), newest);
  assert.equal(attempts, 1);
  await session.flush();
  assert.deepEqual(e.storage.peek('workspace', draftKeyOf(requestId)), newest);
  assert.equal(attempts, 2);
});

test('an old read or a foreign source cannot clear an uncertain write, even after leaving', async () => {
  const e = env();
  const { session, requestId } = await readyDraft(e);
  const key = draftKeyOf(requestId);
  let attempts = 0;
  e.store.saveDraft = async () => { attempts++; throw new Error('Transport stopped'); };
  session.edit({ type: 'set-title', title: 'Unconfirmed' });
  const local = session.draftBytes()!;
  await session.flushPending();
  await session.reconcile();
  assert.equal(session.state.unknown, true);
  assert.deepEqual(session.draftBytes(), local);
  e.storage.corrupt('workspace', key, canonicalBytes({ ...session.state.draft, sources: [source('other-version')] }));
  await session.reconcile();
  assert.equal(session.state.conflictingDraft, null);
  assert.equal(session.state.unknown, true);
  session.dispose();
  e.scheduler.advance(400);
  await session.flushPending();
  assert.deepEqual(session.draftBytes(), local);
  e.storage.corrupt('workspace', key, local);
  await session.reconcile();
  assert.equal(session.state.save, 'saved');
  assert.equal(session.state.unknown, false);
  assert.equal(attempts, 1);
});

test('two editors cannot silently replace a competing draft or a changed review choice', async () => {
  const e = env();
  const { session, requestId } = await readyDraft(e);
  const other = await e.open(requestId);
  session.edit({ type: 'set-title', title: 'First writer' });
  other.edit({ type: 'set-title', title: 'Local alternative' });
  const local = other.draftBytes();
  await Promise.all([session.flushPending(), other.flushPending()]);
  assert.deepEqual(e.storage.peek('workspace', draftKeyOf(requestId)), session.draftBytes());
  assert.equal(other.state.unknown, true);
  await other.reconcile();
  const reviewed = other.state.conflictingDraft!;
  assert.equal(reviewed.title, 'First writer');
  assert.deepEqual(other.draftBytes(), local);
  session.edit({ type: 'set-title', title: 'Changed during review' });
  await session.flush();
  await other.useSavedDraft(reviewed);
  assert.deepEqual(other.draftBytes(), local);
  assert.equal(other.state.conflictingDraft, null);
  await other.reconcile();
  await other.useSavedDraft(other.state.conflictingDraft!);
  assert.deepEqual(other.draftBytes(), session.draftBytes());
  assert.equal(other.state.save, 'saved');
  assert.deepEqual(e.dispatch.calls, []);
});
