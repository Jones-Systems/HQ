// Phase 1 reproductions (uncommitted). Each test fails on origin/main 44199ee for the reason in its name.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { IndexStatus } from '../../contract/src/index.ts';
import { SOURCES, createSyntheticService } from '../fixtures/synthetic.ts';
import { createWikiView } from '../src/index.ts';
import { fakeClock, flush } from './chrome.ts';
import { mount, one, textOf } from './render.ts';
import { override, spy } from './support.ts';

const building = { ...SOURCES.bl, indexedAt: null, freshness: { ...SOURCES.bl.freshness, graph: { state: 'indexing' as const, indexedCommit: null } } };

for (const seconds of [3, 6]) {
  test(`wiki-4: a first index that takes ${seconds} s appears without a manual status check`, async () => {
    const base = createSyntheticService();
    let ready = false;
    const during: IndexStatus = { namespaces: [
      { namespace: 'bl', state: 'building', source: building, pageCount: 0 },
      { namespace: 'appdev', state: 'unavailable', source: null, pageCount: 0 }, // queued behind bl, as the desktop runtime does
    ] };
    const { service } = spy(override(base, {
      listSources: async () => ready ? base.listSources() : { ok: true, value: [building] },
      indexStatus: async () => ready ? base.indexStatus() : { ok: true, value: during },
    }));
    const clock = fakeClock();
    const app = await mount(createWikiView(service), { destination: 'home', appearance: 'light' as const, navigate: () => {} });
    try {
      for (let ms = 0; ms < seconds * 1000; ms += 250) await clock.advance(250);
      ready = true;
      for (let ms = 0; ms < 60_000; ms += 1000) await clock.advance(1000);
      assert.doesNotMatch(textOf(one(app.container, '.wiki-card[data-namespace="bl"]')), /Preparing the first index/);
      assert.doesNotMatch(textOf(one(app.container, '.wiki-card[data-namespace="appdev"]')), /Unavailable/);
    } finally { clock.restore(); await app.unmount(); }
  });
}

test('wiki-6: lists read before a reindex are asked for again after it, even inside a minute', async () => {
  const base = createSyntheticService();
  const next = 'f'.repeat(40);
  let reindexed = false;
  const { service, calls } = spy(override(base, {
    listSources: async () => {
      const answer = await base.listSources();
      if (!reindexed || !answer.ok) return answer;
      return { ok: true, value: answer.value.map((s) => s.namespace === 'bl' ? { ...s, commit: next, freshness: { ...s.freshness, graph: { state: 'current' as const, indexedCommit: next } } } : s) };
    },
    indexStatus: async () => {
      const answer = await base.indexStatus();
      if (!reindexed || !answer.ok) return answer;
      return { ok: true, value: { namespaces: answer.value.namespaces.map((n) => n.namespace === 'bl' && n.source ? { ...n, source: { ...n.source, commit: next, freshness: { ...n.source.freshness, graph: { state: 'current' as const, indexedCommit: next } } } } : n) } };
    },
    listTopics: async (request) => {
      const answer = await base.listTopics(request);
      return answer.ok && reindexed && request.namespace === 'bl' ? { ok: true, value: { ...answer.value, topics: answer.value.topics.slice(0, 1) } } : answer;
    },
  }));
  const View = createWikiView(service);
  let destination = 'topics/bl';
  const props = (statusVersion: number) => ({ destination, statusVersion, appearance: 'light' as const, navigate: (to: string) => { destination = to; } });
  const app = await mount(View, props(0));
  const topics = () => app.container.querySelectorAll('.wiki-topic-root > .wiki-topic').length;
  const go = async (to: string, version: number) => { destination = to; await app.rerender(props(version)); await flush(); };
  try {
    await flush();
    assert.ok(topics() > 1);
    await go('page/bl/lessons/pricing.md', 0);
    reindexed = true; // Settings finished a reindex: the shell raises statusVersion
    await go('page/bl/lessons/pricing.md', 1);
    assert.equal(calls.filter((c) => c.method === 'getPage').length, 2, 'the open page noticed the new index');
    await go('topics/bl', 1);
    assert.equal(topics(), 1, 'topics come from the new index');
  } finally { await app.unmount(); }
});
