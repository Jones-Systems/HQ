import assert from 'node:assert/strict';
import { lstat } from 'node:fs/promises';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { desktopRenderer } from '../../../tools/dev-preview/prereq.mjs';
import { TOOL_REPO } from '../../../tools/dev-preview/session.mjs';
import { until } from '../runtime.mjs';

const url = 'https://example.com/store?device=phone#checkout';
const title = 'Guest checkout';
const notes = 'Compare button spacing';
const express = 'Express checkout sheet';
const confirmation = 'Order confirmation with delivery estimate';
const group = '[data-hq-nav-id="group:inspiration"]';
const references = '[data-hq-nav-id="section:references"]';
const offer = '.hqp-gallery .hqp-sample-offer button';
const viewer = '.hq-refs-lightbox';
const portrait = viewer + ' img[data-presentation="phone"]';
const front = '.taste-deck-card[data-position="front"]';
const card = name => '.hq-refs-open[aria-label="Show details for ' + name + '"]';

// Hit-test the actual portrait inside the wider letterbox, including both ends.
async function inspectPortrait(selector) {
  const image = document.querySelector(selector);
  const { naturalWidth, naturalHeight, currentSrc, alt } = image;
  if (!currentSrc.startsWith('data:image/png;base64,')) throw Error('Expected a local PNG');
  const bytes = Uint8Array.from(atob(currentSrc.split(',')[1]), c => c.charCodeAt(0));
  const hash = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes));
  const digest = 'sha256:' + Array.from(hash, n => n.toString(16).padStart(2, '0')).join('');
  const box = image.getBoundingClientRect();
  const scale = Math.min(box.width / naturalWidth, box.height / naturalHeight);
  const width = naturalWidth * scale, height = naturalHeight * scale;
  const left = box.left + (box.width - width) / 2, top = box.top + (box.height - height) / 2;
  const visible = [1, width / 2, width - 1].every(x =>
    [1, height / 2, height - 1].every(y => document.elementFromPoint(left + x, top + y) === image));
  const { objectFit, objectPosition, filter, opacity } = getComputedStyle(image);
  return { alt, digest, naturalWidth, naturalHeight, width, height, visible, objectFit, objectPosition, filter, opacity };
}

export async function journey(session, report, capture, guard, withProject = false) {
  const call = async (method, ...args) => {
    guard();
    const start = performance.now();
    const result = await session[method](...args);
    guard();
    if (method === 'wait') assert.ok(performance.now() - start < args[0].timeout, 'Late UI match ' + args[0].selector);
    return result;
  };
  const read = (fn, ...args) => call('eval', '(' + fn + ')(...' + JSON.stringify(args) + ')');
  const wait = (label, fn, ...args) => until(() => read(fn, ...args), label, 8000);
  const see = (selector, text) => call('wait', { selector, text, timeout: 8000 });
  const key = name => call('key', name);
  const click = async (selector, text) => {
    await see(selector, text);
    const hit = await call('click', { selector, text });
    assert.equal(hit.count, 1, 'Ambiguous control ' + selector);
  };
  const field = async (selector, text) => {
    await see(selector + ':focus');
    await call('type', text);
    assert.equal(await read(() => document.activeElement.value), text);
  };
  const check = name => report.checks.push(name);
  const profile = join(session.runtimeRoot, 'profile');
  const profileId = async () => {
    const info = await lstat(profile, { bigint: true });
    assert.ok(info.isDirectory() && !(info.mode & 0o077n));
    await assert.rejects(lstat(join(profile, 'service-config.json')), { code: 'ENOENT' });
    return [info.dev, info.ino, info.birthtimeNs].join(':');
  };
  const renderer = async () => {
    assert.equal(await read(() => location.href.split('#')[0]), pathToFileURL(desktopRenderer(TOOL_REPO)).href);
    assert.ok(await read(() => window.hqDesktop?.platform === 'desktop' && !window.require && !window.process));
    return read(() => performance.timeOrigin);
  };
  async function openReferences() {
    await click(group);
    await see(group + ':focus');
    if (await read(s => document.querySelector(s).getAttribute('aria-expanded') === 'false', group)) await key('ArrowRight');
    await see(group + '[aria-expanded="true"]');
    await key('ArrowRight');
    await see(references + ':focus');
    await key('Enter');
    await see(references + '[aria-current="page"]');
    await see('.hq-refs');
  }
  async function documentAt(key) {
    const result = await read(key => window.hqServices.design.call('doc.get', { key }), key);
    assert.ok(result.ok && result.value?.key === key, 'Missing ' + key);
    return result.value;
  }
  async function localReferences() {
    const keys = await read(() => window.hqServices.design.call('doc.list', { prefix: 'design/references/' }));
    assert.ok(keys.ok);
    if (keys.value.length === 0) return null;
    assert.deepEqual(keys.value, ['design/references/links'], 'No capture library or graph writes');
    return documentAt('design/references/links');
  }
  async function linkDetail(name) {
    await see(viewer + ' h3', name);
    assert.deepEqual(await read(() => {
      const root = document.querySelector('.hq-refs-lightbox');
      return [root.querySelector('h3').textContent, root.querySelector('dd').textContent,
        root.querySelector('.hq-refs-origin').textContent.startsWith('Link only'), !!root.querySelector('img, a[href]')];
    }), [name, url, true, false]);
  }
  async function screen(label, width, theme) {
    const size = { width, height: width === 1440 ? 900 : 560 };
    assert.deepEqual(await call('window', size), size);
    await call('media', { features: { 'prefers-color-scheme': theme, 'prefers-reduced-motion': 'reduce' } });
    const settled = await call('settle');
    const state = await call('pageState');
    assert.deepEqual([state.theme, state.reducedMotion, state.viewport], [theme, true, size]);
    assert.deepEqual(await capture(label + '-' + width + '-' + theme), size);
    Object.assign(report.captures.at(-1), { state, settled });
    assert.ok(settled.fonts && settled.animationsDone, 'Unsettled ' + label);
  }
  async function inspect(label, selector, expectedDigest, alt) {
    await wait('Decoded ' + label, s => document.querySelector(s)?.naturalWidth, selector);
    for (const theme of ['light', 'dark']) for (const width of [760, 1440]) {
      await screen(label, width, theme);
      const image = await read(inspectPortrait, selector);
      report.captures.at(-1).image = image;
      assert.equal(image.alt, alt);
      assert.deepEqual([image.naturalWidth, image.naturalHeight, image.digest], [390, 844, expectedDigest]);
      assert.deepEqual([image.objectFit, image.objectPosition, image.filter, image.opacity], ['contain', '50% 50%', 'none', '1']);
      assert.ok(image.visible && image.width > 0 && image.height > 0, report.captures.at(-1).name + ' clipped or obscured');
    }
  }
  const noRemoteResources = async () => assert.equal(await read(() =>
    performance.getEntriesByType('resource').filter(entry => /^(https?|wss?):/i.test(entry.name)).length), 0);

  const identity = await profileId();
  async function restart(before) {
    await call('restart');
    const result = { before, after: await renderer(), sameProfile: await profileId() === identity };
    assert.notEqual(result.after, before);
    assert.ok(result.sameProfile);
    return result;
  }
  const before = await renderer();
  await call('media', { features: { 'prefers-reduced-motion': 'reduce', 'prefers-color-scheme': 'light' } });
  await see(offer, 'Explore the sample workspace');
  await call('settle');
  if (await read(() => [...document.querySelectorAll('.gs-card button')].some(b => b.offsetWidth && b.innerText.trim() === 'Hide'))) {
    await click('.gs-card button', 'Hide');
    await call('settle');
  }
  await see('[data-hq-nav-id="section:projects"][aria-current="page"]');
  assert.equal(await localReferences(), null);
  await openReferences();
  await see('.hq-refs-welcome');
  assert.ok(await read(() => !document.querySelector('[data-hqd-sample]')));
  check('Empty Projects to Inspiration by keyboard');

  await click('.hq-refs-save-link');
  await field('.hq-refs-save-dialog input[name=url]', url);
  await key('Tab');
  await field('.hq-refs-save-dialog input[name=title]', 'Guest');
  await click('.hq-refs-save-dialog button[type=submit]', 'Save link');
  await linkDetail('Guest');
  const initial = await localReferences();
  const [id] = Object.keys(initial.value.links);
  assert.deepEqual(Object.keys(initial.value.links), [id]);
  const original = initial.value.links[id];
  assert.equal(original.url, url);
  await click(viewer + ' button', 'Edit details');
  await see(viewer + ' input[name=title]:focus');
  await call('key', 'ArrowRight', [], 'Guest'.length);
  await call('type', ' checkout');
  await key('Tab');
  await field(viewer + ' textarea[name=notes]', notes);
  await key('Tab');
  await field(viewer + ' input[name=patterns]', 'Billing');
  await click(viewer + ' button[type=submit]', 'Save details');
  await linkDetail(title);
  await see('.hq-refs-notes', notes);
  await click('.hq-refs-detail-head .hq-refs-star');
  await see('.hq-refs-detail-head [aria-pressed=true]');
  await click('.hq-refs-filing .hq-refs-chip--add');
  await field('.hq-refs-filing input[placeholder="Collection name"]', 'Review');
  await click('.hq-refs-filing button[type=submit]', 'Create and add');
  await see('.hq-refs-filing label:has(input:checked)', 'Review');
  await click(viewer + ' button', 'Close reference details');
  await see(card(title) + ':focus');
  await click('.hq-refs-types button', 'Sites');
  await see('.hq-refs-empty', 'No references match');
  await click('.hq-refs-types button', 'Links');
  await click('.hq-refs-collection button[title="Review"]');
  await click('.hq-refs-search input');
  await field('.hq-refs-search input', 'tag:billing spacing');
  await see(card(title));
  await call('type', ' missing');
  await see('.hq-refs-empty');
  await call('key', 'Backspace', [], ' missing'.length);
  await see(card(title));
  const stored = await localReferences();
  assert.deepEqual(stored.value.links, { [id]: { url, title, notes, tags: ['billing'], savedAt: original.savedAt, tombstonedAt: null } });
  report.bookmark = { id, url, title, revision: stored.revision, digest: stored.valueDigest };
  await screen('filtered', 1440, 'light');
  await noRemoteResources();
  check('Inert bookmark, rename, edit, star, collection and filters');

  report.restart = await restart(before);
  await see('.hq-refs, .hqp-gallery');
  if (await read(() => !!document.querySelector('.hqp-gallery'))) await openReferences();
  await click('.hq-refs-collection button[title="Review"]');
  await see('.hq-refs-collection button[aria-pressed=true]');
  await click(card(title));
  await linkDetail(title);
  await see('.hq-refs-detail-head [aria-pressed=true]');
  await see('.hq-refs-filing label:has(input:checked)', 'Review');
  await see('.hq-refs-notes', notes);
  assert.deepEqual(await localReferences(), stored);
  await screen('reopened', 760, 'dark');
  await key('Escape');
  await see(card(title) + ':focus');
  await call('window', { width: 1440, height: 900 });
  check('New renderer, same profile, unchanged bookmark and filing');

  await click('[data-hq-nav-id="section:projects"]');
  await click(offer, 'Explore the sample workspace');
  await see('[data-hqd-sample] .hqp-tile', 'Larkspur');
  await openReferences();
  await see('[data-hqd-sample-note]', 'session only');
  await click('.hq-refs-types button', 'Apps');
  await see('.hq-refs-summary', '2 shown');
  await see(card(express) + ' img');
  await screen('sample', 1440, 'light');
  await click(card(express));
  await see(viewer + ' h3:focus', express);
  await key('ArrowRight');
  await see(viewer + ' h3:focus', confirmation);
  await key('Escape');
  await see(card(confirmation) + ':focus');
  await key('ArrowLeft');
  await see(card(express) + ':focus');
  await key('Enter');
  await see(viewer + ' h3:focus', express);
  const digest = await read(() => [...document.querySelectorAll('.hq-refs-lightbox dd')]
    .find(node => node.textContent.startsWith('sha256:'))?.textContent);
  assert.match(digest, /^sha256:[0-9a-f]{64}$/);
  await inspect('portrait', portrait, digest, express);
  check('Sample grid and viewer arrows, focus return, full portrait matches provenance');

  await click(viewer + ' button', 'Rate taste');
  await see('.hq-refs-card[data-queued=true]', express);
  await key('Escape');
  await see(card(express) + ':focus');
  await click('.hq-toast button', 'Open Taste');
  await see('[data-hqd-sample] [data-taste-mode=queue] .taste-deck-count', '1 waiting');
  await see(front + ' .taste-deck-label', express);
  await see(front + ' .taste-deck-origin', 'From References');
  await inspect('taste', front + ' img', digest, 'Preview of ' + express);
  await click('.taste-inspiration');
  await see('.hq-refs-card[data-queued=true]', express);
  await click('[data-hqd-sample] button', 'Leave sample');
  await see(offer);
  await openReferences();
  await see(card(title));
  assert.ok(await read(() => !document.querySelector('[data-hqd-sample], .hq-refs-card[data-queued]')));
  assert.deepEqual(await localReferences(), stored);
  await noRemoteResources();
  check('Taste receives the same portrait, sample leaves durable references unchanged');

  if (withProject) {
    const { projectJourney } = await import('./project.mjs');
    await projectJourney({ read, wait, see, click, field, key, card, screen, documentAt, restart, noRemoteResources,
      async openSource() {
        await openReferences();
        await click('.hq-refs-collections button', 'All references');
        await click(card(title));
        await linkDetail(title);
      },
    }, report);
    await noRemoteResources();
  }
}
