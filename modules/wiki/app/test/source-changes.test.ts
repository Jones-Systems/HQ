import assert from 'node:assert/strict';
import { test } from 'node:test';
import { act } from 'react';
import type { IndexStatus, Page, WikiResult, WikiService } from '../../contract/src/index.ts';
import { createSyntheticService, indexStatus, PAGES, SOURCES } from '../../ui/fixtures/synthetic.ts';
import { backButton, historyLabels, recentButtons, shown } from '../../ui/test/chrome.ts';
import { byText, click, mount, one, settle, textOf } from '../../ui/test/render.ts';
import { deferred, fail, release } from '../../ui/test/support.ts';
import { createWikiDomain } from '../src/domain.ts';
import { bridgeOver, modulePort } from './harness.ts';

const pricing = 'page/bl/lessons/pricing.md';
const replacement = { changed: ['bl'], configured: ['bl', 'appdev'] } as const;
const original = createSyntheticService();

test('a late empty setup check cannot hide a newly configured Wiki or its search results', async () => {
  const empty = deferred<WikiResult<IndexStatus>>();
  let service: WikiService = {
    ...original,
    listSources: async () => ({ ok: true, value: [] }),
    indexStatus: () => empty.promise,
  };
  const wiki = createWikiDomain({ getPort: () => service });
  const app = await mount(wiki.Component, modulePort({ destination: 'search?q=onboarding' }));
  try {
    assert.match(textOf(app.container), /Checking Wiki setup/u);
    service = original;
    await act(async () => wiki.sourcesChanged(replacement));
    await release(empty, { ok: true, value: { namespaces: [] } });
    assert.ok(one(app.container, '.wiki-hit[data-namespace="bl"]'));
    assert.ok(one(app.container, '.wiki-disambiguation'));
    service = {
      ...original,
      search: request => original.search({ ...request, namespaces: ['appdev'] }),
      resolveAlias: async () => ({ ok: true, value: { status: 'missing' } }),
    };
    await act(async () => wiki.sourcesChanged(replacement));
    await settle();
    assert.equal(app.container.querySelector('.wiki-hit[data-namespace="bl"], .wiki-disambiguation'), null);
    assert.ok(one(app.container, '.wiki-hit[data-namespace="appdev"]'));
    assert.deepEqual(await historyLabels(app.container), ['Search “onboarding”']);
  } finally { await app.unmount(); }
});

test('removing the current source retires its pages, choices and recents but keeps other visits', async () => {
  const requests: string[] = [];
  const props = (destination: string) => modulePort({ destination, navigate: value => requests.push(value) });
  let bridge = bridgeOver(original);
  const wiki = createWikiDomain({ getPort: () => bridge.port });
  const app = await mount(wiki.Component, props('page/appdev/notes/navigation.md'));
  try {
    await settle();
    await app.rerender(props(pricing));
    await settle();
    await click(byText(app.container, '.wiki-parsed button[data-target="ambiguous"]', 'Onboarding'));
    assert.equal(recentButtons(app.container).length, 2);
    bridge = bridgeOver({
      ...original,
      listSources: async () => ({ ok: true, value: [SOURCES.appdev] }),
      indexStatus: async () => ({ ok: true, value: { namespaces: indexStatus().namespaces.slice(1) } }),
    });
    await act(async () => wiki.sourcesChanged({ changed: ['bl'], configured: ['appdev'] }));
    await settle();
    assert.deepEqual(requests, ['home']);
    await app.rerender(props('home'));
    assert.equal(shown(app.container), 'Home');
    assert.deepEqual(await historyLabels(app.container), ['Home', 'Navigation']);
    assert.deepEqual(recentButtons(app.container).map(textOf), ['Navigation']);
    assert.doesNotMatch(textOf(app.container), /Pricing|Onboarding|Disambiguation/u);
    assert.equal(bridge.calls.some(call => call.method === 'getPage'), false);
    await click(backButton(app.container));
    assert.equal(textOf(one(app.container, '.wiki-page-title')), 'Navigation');
  } finally { await app.unmount(); }
});

test('a second edit while unmounted still reconciles a saved page from the removed source', async () => {
  const requests: string[] = [];
  const props = modulePort({ destination: pricing, navigate: value => requests.push(value) });
  let service = original;
  const wiki = createWikiDomain({ getPort: () => service });
  const first = await mount(wiki.Component, props);
  try {
    await settle();
    assert.equal(textOf(one(first.container, '.wiki-page-title')), 'Pricing');
  } finally { await first.unmount(); }
  wiki.sourcesChanged({ changed: ['bl'], configured: ['appdev'] });
  service = {
    ...original,
    listSources: async () => ({ ok: true, value: [SOURCES.appdev] }),
    indexStatus: async () => ({ ok: true, value: { namespaces: indexStatus().namespaces.slice(1) } }),
  };
  wiki.sourcesChanged({ changed: ['appdev'], configured: ['appdev'] });
  const again = await mount(wiki.Component, props);
  try {
    await settle();
    assert.deepEqual(requests, ['home']);
    assert.equal(shown(again.container), 'Home');
    assert.deepEqual(await historyLabels(again.container), ['Home']);
    assert.equal(recentButtons(again.container).length, 0);
  } finally { await again.unmount(); }
});

test('a same-path replacement drops the article and backlinks immediately, isolating late reads across remounts', async () => {
  const pending = deferred<WikiResult<Page>>();
  const page = PAGES.find(item => item.key.path === 'lessons/pricing.md')!;
  let service: WikiService = original;
  const wiki = createWikiDomain({ getPort: () => service });
  const props = modulePort({ destination: pricing });
  const app = await mount(wiki.Component, props);
  try {
    await settle();
    assert.equal(textOf(one(app.container, '.wiki-page-title')), 'Pricing');
    assert.match(textOf(one(app.container, '.wiki-backlinks')), /Cash flow/u);
    service = { ...original, getPage: () => pending.promise, getBacklinks: async () => fail('unavailable', 'index-unavailable') };
    await act(async () => wiki.sourcesChanged(replacement));
    await settle();
    assert.ok(one(app.container, '.wiki-page-loading'));
    assert.equal(app.container.querySelector('.wiki-page-title, .wiki-backlink, [data-side="recent"]'), null);
    assert.doesNotMatch(textOf(app.container), /Churn playbook|Cash flow/u);
    service = {
      ...service,
      getPage: async () => ({ ok: true, value: { ...page, title: 'New edition', fields: [], outLinks: [],
        content: { state: 'parsed', ast: { type: 'document', children: [] } } } }),
    };
    await act(async () => wiki.sourcesChanged(replacement));
    await settle();
    assert.equal(textOf(one(app.container, '.wiki-page-title')), 'New edition');
    await release(pending, { ok: true, value: { ...page, title: 'Late edition' } });
    assert.deepEqual(await historyLabels(app.container), ['New edition']);
  } finally { await app.unmount(); }
  const again = await mount(wiki.Component, props);
  try {
    await settle();
    assert.equal(textOf(one(again.container, '.wiki-page-title')), 'New edition');
    assert.doesNotMatch(textOf(again.container), /Late edition|Churn playbook/u);
  } finally { await again.unmount(); }
});

test('ordinary outages keep a cached read, but replacement while unmounted cannot fall back to it', async t => {
  let service = original;
  const wiki = createWikiDomain({ getPort: () => service });
  const props = modulePort({ destination: pricing });
  const first = await mount(wiki.Component, props);
  try {
    await settle();
    assert.ok(one(first.container, '.wiki-parsed'));
  } finally { await first.unmount(); }
  const later = Date.now() + 61_000;
  t.mock.method(Date, 'now', () => later);
  service = { ...original, getPage: async () => fail('unavailable', 'source-unavailable') };
  const offline = await mount(wiki.Component, props);
  try {
    await settle();
    assert.ok(one(offline.container, '.wiki-parsed'));
    assert.ok(one(offline.container, '[data-reason="source-unavailable"]'));
  } finally { await offline.unmount(); }
  wiki.sourcesChanged(replacement);
  const changed = await mount(wiki.Component, props);
  try {
    await settle();
    assert.ok(one(changed.container, '[data-reason="source-unavailable"]'));
    assert.equal(changed.container.querySelector('.wiki-parsed, .wiki-page-title, [data-side="recent"]'), null);
  } finally { await changed.unmount(); }
});
