import assert from 'node:assert/strict';
import { BUSY } from '../../../tools/dev-preview/config.mjs';
import { findInPage } from '../../../tools/dev-preview/page.mjs';
import { until } from '../runtime.mjs';
import { compareDetail } from './compare-detail.mjs';
import { armClick, bindPage, measure } from './measure.mjs';

const offer = '.hqp-gallery .hqp-sample-offer button';
const tile = '[data-hqd-sample] .hqp-tile[aria-label="Larkspur Tea Co. (sample)"]';
const canvas = '.hq-canvas .hq-canvas-item';
const canvasImages = '.hq-canvas-capture img';
const add = '.hq-canvas-toolbar button[aria-label="Add item"]';
const sheet = '.shell-tree-sheet';
const toggle = '.shell-rail-toggle[aria-label="Open navigation"]';
const radio = '[data-flow-modes] [role=radio][aria-checked=true]';
const stage = '[data-player] [data-stage]';
const playback = '[data-player] .hqd-flows__footer details.hqd-flows__more';
const playbackControls = {
  summary: playback + ' > summary:first-of-type',
  restart: playback + ' button[data-player-restart]',
  rate: playback + ' button[data-rate-flow]',
  capture: playback + ' details[data-capture-details] > summary:first-of-type',
  history: playback + ' details[data-player-history] > summary:first-of-type',
};
const compare = '[aria-label="Comparison mode"] button';
const slider = '.cmp-swipe-divider';
const amount = '.cmp-fade input[aria-label="Crossfade amount"]';
const tabs = '.hqc-tabs [role=tab][aria-selected=true]';
const held = '.hqc-preview .hqc-frame[data-evidence=held][data-run=none]';
const palette = '.hq-palette [role=combobox]';
const settings = '.settings-page';
const mod = process.platform === 'darwin' ? 'meta' : 'ctrl';

class Blocked extends Error {}

function annotate(item, run) {
  const { first, stable, id, notes } = item;
  const flag = text => {
    notes.push(text);
    run.findings.push(id + ' ' + text);
  };
  if (!stable) return flag('unsettled-' + item.pending.join('-'));
  const delta = stable.target.map((n, i) => Math.round(10 * (n - first.target[i])) / 10);
  item.targetDelta = delta;
  if (delta.some(n => Math.abs(n) > 1)) notes.push('delta=' + delta.join(','));
  if (stable.outerOverflow.some(n => n > 1)) flag('window-overflow');
  if (stable.focus.tag !== 'body' && stable.focus.fraction < 100) flag('focus-clipped=' + stable.focus.name);
  const covered = stable.controls.suspects.find(c => c.fraction === 100 && !c.centerHit);
  const clipped = stable.controls.suspects.find(c => c.clips.some(row => row.some(v => /-(hidden|clip)$/.test(v))));
  if (covered) flag('center-blocked=' + covered.name + ' by ' + covered.by.join(','));
  if (clipped) flag('clipped=' + clipped.name);
  if (stable.labels.length) notes.push('check-labels');
  if (stable.images.some(i => i.fit !== 'fits' || i.filter !== 'none' || i.opacity !== '1' || i.effects?.length)) flag('check-image-fit');
  if (stable.images.some(i => i.fraction < 100)) {
    const partial = 'min-image-visible=' + Math.min(...stable.images.map(i => i.fraction ?? 0)) + '%';
    if (['canvas-fit', 'flow-player', 'flow-focus', 'compare-before', 'compare-after', 'compare-swipe', 'compare-crossfade'].includes(id)) flag(partial);
    else notes.push(partial);
  }
  if (run.reduced && item.maxMotionMs > 1) notes.push('motion=' + Math.round(item.maxMotionMs) + 'ms');
  if (run.textScale === 2 && (!stable.text || Math.abs(stable.text.applied - 2 * stable.text.base) > .1)) flag('text-scale');
}

export async function journey({ session, run, renderer, capture, guard, timing, detail }) {
  const evaluate = (fn, ...args) => session.eval('(' + fn + ')(...' + JSON.stringify(args) + ')');
  await session.wait({ selector: offer, timeout: 12_000 });
  run.timeOrigin = await evaluate(bindPage, { renderer, textScale: run.textScale });
  await session.settle({ timeout: 1500 });
  const read = (fn, ...args) => {
    guard();
    return session.eval('window[Symbol.for("hq.studio-layout")].guard();(' + fn + ')(...' + JSON.stringify(args) + ')');
  };
  const visible = selector => read(s => [...document.querySelectorAll(s)].some(el =>
    el.getClientRects().length && getComputedStyle(el).visibility === 'visible'), selector);
  const focused = selector => read(s => document.activeElement.matches(s), selector);
  const attr = (selector, key) => read((s, k) => document.querySelector(s)?.getAttribute(k), selector, key);
  const remember = () => read(() => window[Symbol.for('hq.studio-layout')].remember());
  const restored = () => read(() => window[Symbol.for('hq.studio-layout')].restored());
  const requireState = (ok, why) => { if (!ok) throw new Blocked(why); };

  async function waitFor(probe, label) {
    try { await until(probe, label, 2500); }
    catch (error) {
      if (error.message === 'Timed out: ' + label) throw new Blocked(error.message);
      throw error;
    }
  }
  async function click(selector, text, observation) {
    const spec = { selector, text };
    const found = await read(findInPage, { ...spec, act: true });
    requireState(found.count === 1 && !found.disabled && found.hit, 'Unavailable ' + (text || selector) + ' ' + JSON.stringify(found));
    if (observation) {
      guard();
      await session.eval('(' + armClick + ')(' + measure + ',' + JSON.stringify(observation) + ')');
    }
    return session.click(spec);
  }

  async function key(key, mods = []) {
    const describe = () => read(() => {
      const el = document.activeElement;
      return [el.localName, el.classList[0], (el.getAttribute('aria-label') || el.innerText || '').trim().slice(0, 48)];
    });
    const event = { keys: [...mods, key].join('+'), before: await describe() };
    run.keyboard.push(event);
    await session.key(key, mods);
    event.afterDispatch = await describe();
  }
  async function tabTo(selector, limit = 48, backwards = false) {
    if (await focused(selector)) return;
    const event = { keys: backwards ? 'Shift+Tab' : 'Tab', target: selector, presses: 0 };
    run.keyboard.push(event);
    do {
      requireState(event.presses < limit, 'Tab did not reach ' + selector);
      await session.key('Tab', backwards ? ['shift'] : []);
      event.presses++;
    } while (!(await focused(selector)));
    event.reached = true;
  }

  async function view(id, action, ready, options = {}) {
    const item = { id, ready, notes: [] };
    run.views.push(item);
    const { triggered, scroll } = await read(() => ({
      triggered: performance.now(), scroll: window[Symbol.for('hq.studio-layout')].position(),
    }));
    item.beforeScroll = scroll;
    await action();
    Object.assign(item, await read(measure, { triggered, ready, busy: BUSY.selectors.join(','), ...options }));
    await inspect(item);
  }

  async function inspect(item) {
    const state = await session.pageState();
    assert.deepEqual([state.viewport, state.scheme, state.theme, state.reducedMotion], [run.size, run.theme, run.theme, run.reduced]);
    run.media = { size: state.viewport, scheme: state.scheme, theme: state.theme, reduced: state.reducedMotion };
    await read(() => true);
    annotate(item, run);
    if (!timing) await capture(item);
    requireState(item.first && (item.stable || item.last), 'Did not reach ' + item.id);
  }

  // Continue independent sections after a known UI miss. Transport, isolation and evidence errors stop the session.
  async function group(name, body) {
    const length = run.views.length;
    try { await body(); }
    catch (error) {
      if (!(error instanceof Blocked)) throw error;
      const block = { group: name, reason: error.message };
      run.blocked.push(block);
      const item = run.views.length > length ? run.views.at(-1) : null;
      if (item) item.error = error.message;
      await read(() => true);
      if (!timing && !item?.png) {
        block.id = 'blocked-' + name;
        await capture(block);
      }
    }
  }

  async function destinationFor(section, openSheet) {
    if (run.size.width < 1000) {
      if (openSheet) await openSheet();
      else {
        await click(toggle);
        await waitFor(() => visible(sheet + ' .hq-nav-destination'), 'navigation sheet');
        await session.settle({ timeout: 1500 });
      }
    }
    const destination = '.hq-nav-destination[data-hq-nav-id="section:' + section + '"]';
    if (section === 'components' && !(await visible(destination))) {
      await click('[data-hq-nav-id="group:inspiration"][aria-expanded=false]');
      await waitFor(() => visible(destination), 'Inspiration destinations');
      await session.settle({ timeout: 1500 });
    }
    return destination;
  }
  const navigate = async section => click(await destinationFor(section));

  async function dismiss(selector, expected) {
    await key('Escape');
    await waitFor(async () => !await visible(selector), 'close ' + selector);
    await waitFor(expected ?? restored, 'focus return from ' + selector);
    run.keyboard.at(-1).returnedFrom = selector;
  }

  if (timing) {
    async function entry(visit, id, selector, ready, options, text) {
      const item = { id, visit, selector, ready, ...options, notes: [] };
      run.views.push(item);
      await click(selector, text, { selector, ready, busy: BUSY.selectors.join(','), ...options });
      Object.assign(item, await read(() => window[Symbol.for('hq.studio-layout')].takeClick()));
      await inspect(item);
    }
    const projects = visit => entry(visit, 'projects', offer, tile, { images: tile + ' img' }, 'Explore the sample workspace');
    await group('sample', () => projects('fresh'));
    if (run.blocked.length) return;
    for (const visit of ['fresh', 'repeat']) {
      async function section(name, id, ready, options) {
        await group(visit + '-' + id, async () => {
          const selector = await destinationFor(name, async () => {
            await entry(visit, 'sheet-' + id, toggle, sheet + ' .hq-nav-destination');
            requireState(await focused(sheet + ' [data-rail-item=design]'), 'Sheet did not focus Design');
          });
          await entry(visit, id, selector, ready, { ...options, absent: sheet });
        });
      }
      if (visit === 'repeat') await section('projects', 'projects-return', tile, { images: tile + ' img' });
      await section('canvas', 'canvas', '.hq-canvas-toolbar button[aria-label="Fit all"]',
        { content: [canvas + '[data-node-id]'], images: canvasImages });
      await section('flows', 'flow-player', '[data-player][data-current] button[data-player-next]',
        { content: [stage + ' [data-screen]'], images: stage + ' img' });
      await section('compare', 'compare-strip', compare, {
        label: 'Before / after', images: '.cmp-strip img', minimum: 2,
        content: ['.cmp-strip [data-role=baseline][data-version-id="larkspur-tea-co-home-first-pass"]',
          '.cmp-strip [data-role=candidate][data-version-id="larkspur-tea-co-home-bolder-hero"]'],
      });
      await section('components', 'components', '.hqc-library input[type=search]',
        { content: [held, '.hqc-lib-item', '.hqc-controls'], subject: '.hqc-controls' });
    }
    // A rail return keeps the sample alive. Repeat the original offer separately to include sample creation.
    await group('repeat-sample', async () => {
      await click('[data-hqd-sample] button', 'Leave sample');
      await waitFor(() => visible(offer), 'sample offer');
      await projects('repeat');
    });
    await read(() => true);
    return;
  }

  await group('sample', () => view('projects', () => click(offer, 'Explore the sample workspace'), tile, { images: tile + ' img' }));
  if (run.blocked.length) return;
  await group('project-detail', async () => {
    await tabTo(tile);
    await view('project-detail', () => key('Enter'), '.hqp-project button[data-version]', {
      images: '.hqp-version img', slots: '.hqp-version',
    });
    requireState(await focused('.hqp-project .hqp-title'), 'Project heading did not receive focus');
  });

  await group('canvas', async () => {
    await view('canvas', () => navigate('canvas'), canvas, { images: canvasImages });
    await view('canvas-fit', () => click('.hq-canvas-toolbar button[aria-label="Fit all"]'), canvas, { images: canvasImages, minimum: 8 });
    await tabTo(add, 20, true);
    await remember();
    await view('canvas-chooser', () => key('Enter'), '.hq-canvas-popover input');
    const inSearch = await focused('.hq-canvas-popover input');
    await dismiss('.hq-canvas-popover');
    requireState(inSearch, 'Item search did not receive focus');
  });

  if (run.size.width < 1000) await group('navigation', async () => {
    await view('navigation', () => click(toggle), sheet + ' .hq-nav-destination');
    const inDesign = await focused(sheet + ' [data-rail-item=design]');
    await dismiss(sheet, () => focused(toggle));
    requireState(inDesign, 'Sheet did not focus Design');
  });

  async function playbackDetails() {
    const order = ['summary', 'restart', 'rate', 'capture', 'history'];
    const state = () => read(selector => {
      const details = document.querySelector(selector);
      const player = details?.closest('[data-player]');
      return {
        open: details?.open, flow: player?.dataset.player, screen: player?.dataset.current,
        steps: details?.querySelectorAll('[data-player-history] [data-step]').length,
        queued: details?.querySelector('[data-rate-flow]')?.hasAttribute('data-queued'),
        nestedOpen: details?.querySelectorAll('details[open]').length,
      };
    }, playback);
    const before = await state();
    const proof = { before, stops: [] };
    run.playbackDetails = proof;
    const labels = {
      summary: 'Playback details', restart: 'Restart', rate: 'Rate this flow',
      capture: 'Capture details', history: 'Playback history (' + before.steps + ')',
    };
    const closed = watched => watched?.summary?.inspected && watched.summary.rendered
      && order.slice(1).every(id => watched[id]?.rendered === false && watched[id].inspected === false);
    requireState(before.open === false && before.flow && before.screen && before.steps > 0
      && before.queued === false && before.nestedOpen === 0 && closed(run.views.at(-1).stable?.controls.watched),
      'Expected the closed Playback details opener and hidden body in the Player snapshot');

    // Only this pointer action may scroll the opener. Keep the pointer here while
    // the keyboard moves focus and the disclosure changes height.
    proof.pointer = await click(playbackControls.summary, labels.summary);
    const misses = [];
    async function stop(action, id, open = true) {
      const triggered = await read(() => performance.now());
      const sample = await read(measure, {
        triggered, busy: BUSY.selectors.join(','), ready: playback + (open ? '[open]' : ':not([open])'),
        watch: open ? { summary: playbackControls.summary, [id]: playbackControls[id] } : playbackControls,
      });
      const frame = sample.stable ?? sample.last;
      const watched = frame?.controls.watched;
      const control = watched?.[id];
      const current = await state();
      const row = {
        id: 'playback-' + action, target: id, ...current, focus: frame?.focus, watched,
        stableMs: sample.stableMs, pending: sample.pending,
      };
      proof.stops.push(row);
      await capture(row);
      requireState(sample.stable && current.open === open && control?.focused && control.label === labels[id],
        'Expected settled focus on ' + labels[id] + ' at ' + action);
      requireState(current.flow === before.flow && current.screen === before.screen && current.steps === before.steps
        && current.queued === false && current.nestedOpen === 0, 'Playback or rating changed at ' + action);
      if (!open) requireState(closed(watched), 'Playback details body still exposed after Enter');
      // Preserve both return and collapse evidence when the focused summary is covered.
      if (!control.inspected || !control.rendered || !control.cssVisible || control.fraction !== 100
        || control.clips.length || !control.centerHit || control.hits.length !== 5 || !control.hits.every(Boolean)) {
        misses.push(action);
      }
    }

    await stop('open', 'summary');
    await remember();
    for (const id of order.slice(1)) {
      await key('Tab');
      await stop('tab-' + id, id);
    }
    for (const id of order.slice(0, -1).reverse()) {
      await key('Tab', ['shift']);
      await stop('back-' + id, id);
    }
    requireState(await restored() && await focused(playbackControls.summary), 'Shift+Tab lost the Playback details opener');
    await key('Enter');
    await stop('closed', 'summary', false);
    requireState(await restored(), 'Enter lost the original Playback details opener');
    requireState(!misses.length, 'Hidden, clipped or obstructed Playback details controls at ' + misses.join(', '));
  }

  await group('flow-player', async () => {
    await view('flow-player', () => navigate('flows'), stage, { images: stage + ' img', watch: playbackControls });
    const startNameFits = await read(() => {
      const marker = document.querySelector('[data-player] .hqd-flows__thumb-tag.is-start');
      const name = marker?.closest('button')?.querySelector('strong');
      if (name?.textContent !== 'Home') return false;
      const title = document.createRange();
      title.selectNodeContents(name);
      const lines = title.getClientRects();
      const box = name.getBoundingClientRect();
      return lines.length === 1 && lines[0].width > 0 && lines[0].right <= box.right + 1
        && lines[0].left >= box.left - 1 && marker.getBoundingClientRect().width > 0;
    });
    requireState(startNameFits, 'The first step must show Home on one line beside or above Start');
    await group('playback-details', playbackDetails);
    await click(radio, 'Player');
    await tabTo(stage);
    const before = await attr('[data-player]', 'data-current');
    await key('ArrowRight');
    await waitFor(async () => {
      const after = await attr('[data-player]', 'data-current');
      return after && after !== before;
    }, 'next saved screen');
    const current = await attr('[data-player]', 'data-current');
    await view('flow-focus', () => key('f'), '.hqd-flows__focus [data-stage]', { images: '.hqd-flows__focus [data-stage] img' });
    await dismiss('.hqd-flows__focus', () => focused(stage));
    requireState(await attr('[data-player]', 'data-current') === current, 'Focus mode lost the current screen');
  });

  await group('flow-views', async () => {
    const flow = await attr('[data-flows-workspace]', 'data-flows-workspace');
    const current = await attr('[data-player]', 'data-current');
    requireState(flow && current, 'No active sample flow');
    await click(radio, 'Player');
    for (const [mode, content, slots] of [
      ['storyboards', '[data-storyboard]', '[data-storyboard] [data-screen]'],
      ['outline', '[data-outline]'],
      ['board', '[data-flow-board]', '[data-flow-board] button[data-node]'],
    ]) {
      requireState(await focused(radio), 'Flow radio lost focus');
      await view('flow-' + mode, () => key('ArrowRight'), '[data-flow-mode="' + mode + '"] ' + content,
        slots ? { slots, images: slots + ' img' } : {});
      const selected = await attr(content + ' [data-current=true]', mode === 'board' ? 'data-node' : 'data-screen');
      requireState(selected === current && flow === await attr('[data-flows-workspace]', 'data-flows-workspace'),
        'Flow or screen changed on ' + mode);
    }
    await tabTo('[data-flow-board] button[data-node][tabindex="0"]');
    const chosen = await attr('[data-node]:focus', 'data-node');
    await key('Enter');
    await waitFor(async () => await focused(stage) && await attr('[data-player]', 'data-current') === chosen, 'Board selection in Player');
  });

  await group('compare', async () => {
    await view('compare-strip', () => navigate('compare'), '.cmp-strip [data-panel-id]', { images: '.cmp-strip img', minimum: 2 });
    const pair = await read(() => [...document.querySelectorAll('.cmp-strip [data-panel-id]')].map(el => el.dataset.versionId));
    requireState(pair.length === 2 && new Set(pair).size === 2 && pair.every(Boolean), 'Expected two distinct versions');
    run.comparePair = pair;
    await click(compare, 'Side by side');
    await key('Tab');
    requireState(await read(s => document.activeElement.matches(s) && document.activeElement.innerText.trim() === 'Before / after', compare),
      'Tab did not reach Before / after');
    await view('compare-before', () => key('Enter'), '[data-before-after=before] [data-role=baseline]', { images: '.cmp-strip img' });
    requireState(await attr('.cmp-strip [data-role=baseline]', 'data-version-id') === pair[0], 'Baseline changed');
    await tabTo('[data-before-after] .cmp-scroller');
    await view('compare-after', () => key('b'), '[data-before-after=after] [data-role=candidate]', { images: '.cmp-strip img' });
    requireState(await attr('.cmp-strip [data-role=candidate]', 'data-version-id') === pair[1], 'Candidate changed');
  });

  async function adjust(selector) {
    const layers = await read(() => ['baseline', 'candidate'].map(role =>
      document.querySelector('.cmp-layer[data-layer=' + role + ']')?.dataset.versionId));
    requireState(run.comparePair?.every((id, i) => layers[i] === id), 'Comparison layers changed');
    await tabTo(selector);
    const value = () => read(s => {
      const el = document.querySelector(s);
      return Number(el.value ?? el.getAttribute('aria-valuenow'));
    }, selector);
    const before = await value();
    await key('ArrowRight');
    await waitFor(async () => await value() === before + 1, 'slider increment ' + selector);
    const after = await value();
    const { clipPath, opacity } = await read(() => {
      const style = getComputedStyle(document.querySelector('.cmp-layer[data-layer=candidate]'));
      return { clipPath: style.clipPath, opacity: Number(style.opacity) };
    });
    Object.assign(run.keyboard.at(-1), { beforeValue: before, afterValue: after, clipPath, opacity });
    requireState(selector === slider ? clipPath.endsWith(' ' + after + '%)') && opacity === 1
      : clipPath === 'none' && Math.abs(opacity - after / 100) < .001, 'Layer did not reflect slider adjustment');
  }
  await group('swipe', async () => {
    await view('compare-swipe', () => click(compare, 'Swipe'), slider, { images: '.cmp-layer img', minimum: 2 });
    await adjust(slider);
  });
  await group('crossfade', async () => {
    await view('compare-crossfade', () => click('.cmp-toolbar button', 'Crossfade'), amount, { images: '.cmp-layer img', minimum: 2 });
    if (run.reduced) requireState(await visible('[aria-label="Play crossfade"][aria-disabled=true]'), 'Crossfade playback enabled under reduced motion');
    await adjust(amount);
  });
  await group('matrix', async () => {
    await view('compare-matrix', () => click(compare, 'Matrix'), '[data-matrix] button[data-version]');
    const pinned = await read(() => [...document.querySelectorAll('[data-matrix] [aria-pressed=true]')].map(el => el.dataset.version));
    requireState(pinned.length === 2 && run.comparePair?.every(id => pinned.includes(id)), 'Matrix lost the pair');
  });

  if (detail) await group('compare-detail', () => compareDetail({
    run, read, click, key, tabTo, view, waitFor, requireState,
  }));

  await group('components', async () => {
    await view('components', () => navigate('components'), held, { subject: '.hqc-controls' });
    requireState(await visible('.hqc-lib-item') && await visible('.hqc-controls'), 'Component panels missing');
    await click('.hqc-library input[type=search]');
    await key('ArrowDown');
    requireState(await focused('.hqc-lib-item'), 'Down did not enter library results');
    await click(tabs, 'Components');
    for (const panel of ['library', 'inspector']) {
      const control = '.hqc-panel-toggles button[aria-label$=" ' + panel + '"]';
      const region = '.hqc-' + panel;
      await tabTo(control, 3);
      await view('components-no-' + panel, () => key('Enter'), control + '[aria-expanded=false]', { absent: region });
      requireState(await focused(control), 'Lost ' + panel + ' toggle focus');
      await key('Enter');
      await waitFor(async () => await visible(region) && await focused(control + '[aria-expanded=true]'), 'restore ' + panel);
    }
  });
  await group('component-tabs', async () => {
    await click(tabs, 'Components');
    for (const name of ['tokens', 'motion']) {
      requireState(await focused(tabs), 'Lost component tab focus');
      await view('components-' + name, () => key('ArrowRight'), '#hqc-panel-' + name + ' .hqc-' + name);
      requireState(await focused('#hqc-tab-' + name + '[aria-selected=true]'), 'Wrong active component tab');
    }
  });

  const opener = await visible(tabs) ? tabs : '[data-hqd-stop=workspace]';
  await group('palette', async () => {
    await tabTo(opener);
    await remember();
    await view('palette', () => key('k', [mod]), palette + '[aria-activedescendant]', { subject: '.hq-palette-list' });
    const active = () => attr(palette, 'aria-activedescendant');
    const previous = await active();
    await key('ArrowDown');
    const advanced = await active() !== previous && await focused(palette);
    await key('Tab');
    const trapped = await focused(palette);
    await dismiss('.hq-palette');
    requireState(advanced, 'Palette selection did not advance');
    requireState(trapped, 'Tab left the palette');
  });
  await group('settings', async () => {
    await tabTo(opener);
    await remember();
    await view('settings', () => key(',', [mod]), '.settings-content [aria-label="Data source status"]');
    requireState(await focused('.settings-header h1'), 'Settings title did not receive focus');
    await key('Tab');
    requireState(await focused('.settings-categories button[aria-current=page]'), 'Tab did not reach Overview');
    await key('End');
    await key('ArrowLeft');
    requireState(await read(() => document.activeElement.querySelector('.settings-nav-label')?.innerText === 'Appearance'),
      'End and Left did not reach Appearance');
    await view('settings-appearance', () => key('Enter'), '.settings-content [aria-label="Color theme"]');
    await dismiss(settings);
  });
  await read(() => true);
}
