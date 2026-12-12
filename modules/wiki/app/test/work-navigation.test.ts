// Synthetic shell port, no Planner access. The assembly must never translate a Wiki page into a Work query.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { ReferenceEnvelope, ReferencePort, ReturnContext } from '../../../../packages/contracts/src/index.ts';
import { createSyntheticService } from '../../ui/fixtures/synthetic.ts';
import { press } from '../../ui/test/chrome.ts';
import { all, byText, click, mount, one, settle, submit, textOf, typeInto } from '../../ui/test/render.ts';
import { deferred, release } from '../../ui/test/support.ts';
import { createWikiDomain } from '../src/domain.ts';
import { bridgeOver, modulePort } from './harness.ts';

const destination = 'page/bl/lessons/pricing.md';
const target: ReferenceEnvelope = {
  version: 1, domain: 'work', projectId: 'workspace', kind: 'item', entityId: 'W-8', title: 'Review <schedule>',
  sourceRevision: '7', returnDestination: { domain: 'work', destination: 'item/W-8' },
};

async function reader(references?: ReferencePort, existingReturn = false) {
  const { port, calls } = bridgeOver(createSyntheticService());
  const { Component } = createWikiDomain({ getPort: () => port });
  const app = await mount(Component, modulePort({
    destination, ...(references ? { references } : {}),
    ...(existingReturn ? { returnContext: { label: 'Original item' } } : {}),
  }));
  await settle();
  return { ...app, calls };
}

function portWith(find: ReferencePort['find'], open: ReferencePort['open'] = () => assert.fail('unexpected navigation')): ReferencePort {
  return { find, open, resolve: async () => assert.fail('the shell owns resolution') };
}

test('explicit Work lookup passes only the entered term and returns the original envelope to the shell', async () => {
  const searches: Parameters<ReferencePort['find']>[] = [];
  const opened: { item: ReferenceEnvelope; back: ReturnContext }[] = [];
  const references = portWith(async (...args) => {
    searches.push(args);
    return [{ ...target, domain: 'social' }, { ...target, kind: 'other' }, target];
  }, (item, back) => { opened.push({ item, back }); });
  const app = await reader(references);
  try {
    const before = app.calls.length;
    await click(byText(app.container, 'button', 'Find in Work'));
    const field = one(app.container, '.wiki-work input') as HTMLInputElement;
    assert.equal(field.value, '');
    await typeInto(field, '  schedule  ');
    assert.equal(searches.length, 0, 'neither opening nor typing shares the page or term');
    await submit(one(app.container, '.wiki-work form'));
    assert.deepEqual(searches, [['schedule', { projectId: 'project-synthetic', domains: ['work'], kinds: ['item'], limit: 8 }]]);
    assert.equal(all(app.container, '.wiki-work-item').length, 1);
    assert.match(textOf(one(app.container, '.wiki-work-item')), /Review <schedule>/);
    assert.equal(app.container.querySelector('schedule'), null);
    assert.equal(opened.length, 0);
    await click(one(app.container, '.wiki-work-item'));
    assert.equal(app.container.querySelector('.wiki-work'), null, 'the query and matches leave with the panel');
    assert.equal(opened[0]?.item, target);
    assert.deepEqual(opened[0]?.back, { label: 'Wiki page', to: { domain: 'wiki', destination } });
    assert.equal(app.calls.length, before);
  } finally { await app.unmount(); }
});

test('superseded Work results, errors and closed-panel data never become navigation targets', async () => {
  const slow = deferred<readonly ReferenceEnvelope[]>();
  const app = await reader(portWith(async (query) => {
    if (query === 'first') return slow.promise;
    if (query === 'failure') throw new Error('internal provider detail');
    return [];
  }));
  try {
    const button = byText(app.container, 'button', 'Find in Work');
    await click(button);
    const field = one(app.container, '.wiki-work input');
    await typeInto(field, 'first');
    await submit(one(app.container, '.wiki-work form'));
    await typeInto(field, 'second');
    await submit(one(app.container, '.wiki-work form'));
    await release(slow, [target]);
    assert.match(textOf(one(app.container, '.wiki-work')), /No matching items/);
    assert.equal(app.container.querySelector('.wiki-work-item'), null);
    await typeInto(field, 'failure');
    await submit(one(app.container, '.wiki-work form'));
    assert.match(textOf(one(app.container, '.wiki-work')), /Work search is unavailable/);
    assert.doesNotMatch(textOf(app.container), /internal provider detail/);
    await press(field, 'Escape');
    assert.equal(app.container.querySelector('.wiki-work'), null);
    await click(button);
    assert.equal((one(app.container, '.wiki-work input') as HTMLInputElement).value, '');
  } finally { await app.unmount(); }
});

test('no Work control without the port or while the shell owns an existing return trail', async () => {
  const refs = portWith(async () => assert.fail('unexpected lookup'));
  for (const provided of [false, true]) {
    const app = await reader(provided ? refs : undefined, provided);
    try {
      assert.equal(textOf(one(app.container, '.wiki-page-title')), 'Pricing');
      assert.doesNotMatch(textOf(one(app.container, '.wiki-reader-tools')), /Find in Work/);
    } finally { await app.unmount(); }
  }
});
