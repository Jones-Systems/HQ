import assert from 'node:assert/strict';
import { test } from 'node:test';
import { pageKeyId, type BacklinkEntry, type OutLink, type PageKey } from '../../contract/src/index.ts';
import { createSyntheticService, indexStatus, key, PAGES } from '../fixtures/synthetic.ts';
import { createWikiView } from '../src/index.ts';
import { pageGraph } from '../src/reader-model.ts';
import { backButton, browseButton, fakeClock, filterChip, forwardButton, homeButton, press, searchInput, topicsButton } from './chrome.ts';
import { dom } from './dom.ts';
import { all, byText, click, mount, one, textOf, typeInto } from './render.ts';
import { fail, launch, override, spy, trapEgress } from './support.ts';

const pricing = 'page/bl/lessons/pricing.md';
const focused = (target: HTMLElement): void => assert.equal(dom.document.activeElement, target as unknown);
const graphButton = (container: ParentNode): HTMLElement => byText(container, '.wiki-reader-tools button', 'Page graph');

test('the Browse drawer contains Tab and gives focus back on Escape or a repeat selection', async () => {
  const app = await launch();
  try {
    const browse = browseButton(app.container);
    await click(browse);
    focused(homeButton(app.container));
    const close = one(app.container, 'button[aria-label="Close navigation"]');
    const last = topicsButton(app.container, 'appdev');
    await press(last, 'Tab');
    focused(close);
    await press(close, 'Tab', { shiftKey: true });
    focused(last);
    await press(last, 'Escape');
    focused(browse);
    assert.equal(browse.getAttribute('aria-expanded'), 'false');
    await click(browse);
    await click(homeButton(app.container));
    focused(browse);
    await click(browse);
    await press(homeButton(app.container), '/');
    focused(searchInput(app.container));
    assert.equal(browse.getAttribute('aria-expanded'), 'false');
    assert.deepEqual(app.requested, []);
  } finally { await app.unmount(); }
});

test('graph identity is logical, repeated and self edges are folded, and unresolved links stay out', () => {
  const current = key('bl', 'notes/start.md');
  const first = key('bl', 'notes/a.md');
  const second = key('appdev', 'notes/a.md');
  const incoming = key('bl', 'notes/in.md');
  const link = (target: PageKey): OutLink => ({ text: 'Same title', target: { kind: 'page', key: target } });
  const nodes = pageGraph({
    key: current,
    outLinks: [link(current), link(first), link(second), link(first), ...PAGES[0]!.outLinks.filter(({ target }) => target.kind !== 'page')],
  }, [{ source: current, title: 'Self' }, { source: first, title: 'Actual title' }, { source: incoming, title: 'Read me' }]);
  assert.deepEqual(nodes.map((node) => [pageKeyId(node.key), node.direction, node.label]), [
    ['bl/notes/a.md', 'both', 'Actual title'],
    ['bl/notes/in.md', 'in', 'Read me'],
    ['appdev/notes/a.md', 'out', 'Same title'],
  ]);
});

test('graph navigation reads no neighbours until a node is opened, then Back restores that node', async () => {
  const egress = trapEgress();
  const { calls, service } = spy();
  const app = await launch({ destination: pricing, service });
  try {
    const before = calls.length;
    one(app.container, 'main').scrollTop = 215;
    await click(graphButton(app.container));
    one(app.container, 'main').scrollTop = 0;
    const graph = one(app.container, '.wiki-graph');
    assert.equal(all(graph, 'button[data-target="page"]').length, 2);
    const both = one(graph, '[data-direction="both"] button');
    const incoming = one(graph, '[data-direction="in"] button');
    assert.match(textOf(both), /Cash flow.*BusinessLessons.*lessons\/cash-flow.md/);
    assert.match(textOf(incoming), /Onboarding.*guides\/onboarding.md/);
    assert.doesNotMatch(textOf(graph), /Churn|pricing study|example\.com/);
    focused(both);
    await press(both, 'End');
    focused(incoming);
    assert.equal(calls.length, before);
    await click(incoming);
    assert.equal(app.shell(), 'page/bl/guides/onboarding.md');
    await click(backButton(app.container));
    focused(one(app.container, '.wiki-graph [data-direction="in"] button'));
    await press(one(app.container, '.wiki-graph [data-direction="in"] button'), 'Escape');
    assert.equal(app.container.querySelector('.wiki-graph'), null);
    assert.equal(one(app.container, 'main').scrollTop, 215, 'closing the graph resumes the original passage');
    focused(graphButton(app.container));
    await click(forwardButton(app.container));
    assert.equal(textOf(one(app.container, '.wiki-page-title')), 'Onboarding');
    assert.deepEqual(egress.calls, []);
  } finally {
    await app.unmount();
    egress.restore();
  }
});

test('a deep link recovers when startup status becomes usable, without a repeat navigation or polling the page', async () => {
  const base = createSyntheticService();
  let ready = false;
  const { calls, service } = spy(override(base, {
    listSources: async () => ready ? base.listSources() : { ok: true, value: [] },
    indexStatus: async () => ready ? base.indexStatus() : { ok: true, value: {
      namespaces: indexStatus().namespaces.map(({ namespace }) => ({ namespace, state: 'unavailable' as const, source: null, pageCount: 0 })),
    } },
    getPage: async (request) => ready ? base.getPage(request) : fail('unavailable', 'index-unavailable'),
    getBacklinks: async (request) => ready ? base.getBacklinks(request) : fail('unavailable', 'index-unavailable'),
  }));
  const requested: string[] = [];
  const clock = fakeClock();
  try {
    const app = await mount(createWikiView(service), { destination: pricing, appearance: 'light' as const, navigate: (next: string) => { requested.push(next); } });
    try {
      const reads = () => calls.filter(({ method }) => method === 'getPage' || method === 'getBacklinks').map(({ method }) => method).sort();
      assert.ok(one(app.container, '[data-reason="index-unavailable"]'));
      await clock.advance(250);
      assert.deepEqual(reads(), ['getBacklinks', 'getPage']);
      ready = true;
      await clock.advance(500);
      assert.equal(textOf(one(app.container, '.wiki-page-title')), 'Pricing');
      assert.equal(all(app.container, '.wiki-backlink').length, 2);
      assert.deepEqual(reads(), ['getBacklinks', 'getBacklinks', 'getPage', 'getPage']);
      const settled = calls.length;
      await clock.advance(4000);
      assert.equal(calls.length, settled);
      assert.deepEqual(requested, []);
    } finally { await app.unmount(); }
  } finally { clock.restore(); }
});

test('a failed backlink lookup leaves outgoing nodes usable, and retry only reads backlinks', async () => {
  const base = createSyntheticService();
  let reads = 0;
  const { service, calls } = spy(override(base, {
    getBacklinks: (request) => ++reads === 1 ? Promise.resolve(fail('unavailable', 'index-unavailable')) : base.getBacklinks(request),
  }));
  const app = await launch({ destination: pricing, service });
  try {
    await click(graphButton(app.container));
    assert.match(textOf(one(app.container, '.wiki-graph')), /Only outgoing connections/);
    assert.equal(all(app.container, '.wiki-graph [data-direction="out"] button').length, 1);
    const before = calls.length;
    await click(byText(app.container, '.wiki-graph button', 'Retry backlinks'));
    assert.deepEqual(calls.slice(before).map(({ method }) => method), ['getBacklinks']);
    assert.equal(all(app.container, '.wiki-graph [data-direction="both"] button').length, 1);
    assert.equal(one(app.container, '.wiki-page-title').textContent, 'Pricing');
  } finally { await app.unmount(); }
});

test('large graphs are bounded, disclose partial results, and filter by path without additional reads', async () => {
  const entries: BacklinkEntry[] = Array.from({ length: 12 }, (_, i) => ({
    source: key('bl', `notes/n-${i}.md`), title: `Page ${i}`, excerpt: '<b>inert</b>',
  }));
  const { service, calls } = spy(override(createSyntheticService(), {
    getBacklinks: async ({ key: target }) => ({ ok: true, value: { entries, target, total: 45, truncated: true } }),
  }));
  const app = await launch({ destination: pricing, service });
  try {
    const before = calls.length;
    assert.equal(textOf(one(app.container, '.wiki-backlink-excerpt')), '<b>inert</b>');
    assert.equal(app.container.querySelector('.wiki-backlink-excerpt b'), null);
    await click(graphButton(app.container));
    const graph = one(app.container, '.wiki-graph');
    assert.match(textOf(graph), /12 of 45 backlinks/);
    assert.equal(all(graph, '.wiki-graph-node').length, 8);
    const filter = one(graph, 'input');
    await typeInto(filter, 'n-11.md');
    assert.deepEqual(all(graph, '.wiki-graph-node strong').map(textOf), ['Page 11']);
    await press(filter, 'ArrowDown');
    focused(one(graph, '.wiki-graph-node'));
    await press(one(graph, '.wiki-graph-node'), 'Escape');
    focused(filter);
    await click(byText(graph, 'button', /Show 5 more/));
    assert.equal(all(graph, '.wiki-graph-node').length, 13);
    assert.equal(calls.length, before);
  } finally { await app.unmount(); }
});

test('contents, local heading selection and return to reading stay inside the article', async () => {
  const app = await launch({ destination: pricing });
  try {
    const jump = byText(app.container, '.wiki-reader-tools button', 'Contents');
    await click(jump);
    const first = one(app.container, '.wiki-outline-link');
    const second = byText(app.container, '.wiki-outline-link', 'Inert text');
    focused(first);
    await press(first, 'ArrowDown');
    focused(second);
    await click(second);
    focused(one(app.container, '#wiki-h-2'));
    assert.equal(second.getAttribute('aria-current'), 'location');
    const links = byText(app.container, '.wiki-reader-tools button', 'Backlinks');
    await click(links);
    focused(one(app.container, '.wiki-backlinks button'));
    await click(one(app.container, '.wiki-resume'));
    focused(links);
    assert.deepEqual(app.requested, []);
  } finally { await app.unmount(); }
});

test('a Home shortcut opens just its branch, with keyboard navigation and filter state restored on Back', async () => {
  const app = await launch();
  try {
    await click(one(app.container, '.wiki-home-topics [data-topic-id="finance"]'));
    assert.equal(app.shell(), 'topics/bl');
    assert.equal(all(app.container, '.wiki-topic-root > .wiki-topic').length, 1);
    assert.equal(one(app.container, '.wiki-topic-root > .wiki-topic').dataset.topicId, 'finance');
    const field = one(app.container, '.wiki-topics-filter');
    await typeInto(field, 'cash');
    await press(field, 'ArrowDown');
    const root = one(app.container, '.wiki-toggle');
    focused(root);
    await press(root, 'ArrowRight');
    const row = one(app.container, '.wiki-topic-page-button');
    focused(row);
    await press(row, 'ArrowLeft');
    focused(root);
    await press(root, 'ArrowRight');
    await click(row);
    assert.equal(app.shell(), 'page/bl/lessons/cash-flow.md');
    await click(backButton(app.container));
    assert.equal((one(app.container, '.wiki-topics-filter') as HTMLInputElement).value, 'cash');
    focused(one(app.container, '.wiki-topic-page-button'));
    await click(byText(app.container, 'button', 'All topics'));
    assert.equal(all(app.container, '.wiki-topic-root > .wiki-topic').length, 4);
  } finally { await app.unmount(); }
});

test('a topic miss can search repository text and return without losing the filter', async () => {
  const app = await launch({ destination: 'topics/bl' });
  try {
    await typeInto(one(app.container, '.wiki-topics-filter'), 'timing matters');
    await click(byText(app.container, 'button', 'Search page text'));
    assert.equal(app.shell(), 'search?q=timing%20matters');
    assert.equal(filterChip(app.container, 'appdev').getAttribute('aria-pressed'), 'false');
    assert.ok(byText(app.container, '.wiki-hit-title', 'Cash flow'));
    await click(backButton(app.container));
    assert.equal((one(app.container, '.wiki-topics-filter') as HTMLInputElement).value, 'timing matters');
  } finally { await app.unmount(); }
});
