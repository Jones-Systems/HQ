import { BUSY } from '../../../tools/dev-preview/config.mjs';
import { measure } from './measure.mjs';

const size = '.cmp-toolbar .cmp-select select';
const divider = '.cmp-swipe-divider';
const amount = '.cmp-fade input[aria-label="Crossfade amount"]';
const stage = '.cmp-stage[tabindex="0"]';

// Dev preview sends both edges of a key. Observe the temporary panel before the app handles keyup.
function position(watchSpace = false) {
  if (watchSpace) {
    const binding = window[Symbol.for('hq.studio-layout')];
    binding.peek = null;
    window.addEventListener('keyup', event => {
      if (event.key === ' ' && event.isTrusted) binding.peek = position();
    }, { capture: true, once: true });
    return;
  }
  const el = document.querySelector('.cmp-stage');
  if (!el) return null;
  const side = el.closest('[data-before-after]');
  const panel = el.closest('.cmp-panel');
  const images = [...el.querySelectorAll('img.cmp-capture')];
  return {
    mode: side?.dataset.beforeAfter ?? (el.closest('.cmp-fade') ? 'fade' : 'swipe'),
    peek: side?.dataset.peek === 'true', focused: el === document.activeElement,
    versions: panel ? [panel.dataset.versionId] : ['baseline', 'candidate'].map(role =>
      el.querySelector('[data-layer=' + role + ']')?.dataset.versionId),
    size: document.querySelector('.cmp-toolbar .cmp-select select')?.value,
    unscaled: images.length > 0 && images.every(img => {
      const box = img.getBoundingClientRect();
      return box.width > 0 && box.height > 0 && Math.abs(box.width - img.width) <= 1 && Math.abs(box.height - img.height) <= 1;
    }),
    pan: [el.scrollLeft, el.scrollTop], range: [el.scrollWidth - el.clientWidth, el.scrollHeight - el.clientHeight],
  };
}

export async function compareDetail({ run, read, click, key, tabTo, view, waitFor, requireState }) {
  const pair = run.comparePair;
  requireState(pair?.length === 2, 'Missing sample comparison pair');
  const modes = '[aria-label="Comparison mode"] button';
  const fade = () => click('.cmp-toolbar button', 'Crossfade');
  const fullyVisible = part => part?.fraction === 100 && !part.clips.length;
  const fullStage = stable => fullyVisible(stable?.parts.find(p => p.tag === 'cmp-stage')) && stable.images.every(fullyVisible);
  const pins = { before: [pair[0]], after: [pair[1]], swipe: pair, fade: pair };

  function check(state, mode, origin, { focus = false, peek = false, fit = false } = {}) {
    requireState(state?.mode === mode && state.peek === peek && pins[mode].every((id, i) => state.versions[i] === id),
      'Wrong comparison or versions at ' + mode);
    requireState(fit ? state.size === 'fit' : state.size === 'actual' && state.unscaled, 'Wrong capture size at ' + mode);
    if (focus) requireState(state.focused, 'Pan region lost focus at ' + mode);
    if (origin) state.pan.forEach((offset, i) => {
      const expected = Math.min(origin.pan[i], state.range[i]);
      requireState(Math.abs(offset - expected) <= 1 && (!expected || offset > 0),
        mode + ' pan ' + 'xy'[i] + ' expected ' + expected + ', got ' + offset);
    });
  }

  async function step(id, action, mode, origin, options = {}) {
    const ready = { before: '[data-before-after=before]', after: '[data-before-after=after]', swipe: divider, fade: amount };
    await view('compare-detail-' + id, action, ready[mode], { images: '.cmp-stage img', minimum: pins[mode].length });
    const item = run.views.at(-1);
    const state = await read(position);
    item.detail = state;
    check(state, mode, origin, options);
    requireState(item.stable, 'Unsettled comparison at ' + id);
    if (mode === 'fade') {
      const candidate = item.stable.images.find(img => img.layer === 'candidate');
      requireState(candidate?.mask === 'none' && Number(candidate.blend) === (options.opacity ?? .5), 'Wrong blend at ' + id);
    }
    if (options.fit) requireState(fullStage(item.stable) && state.range.every(n => n <= 1), 'Clipped fitted stage at ' + id);
    else state.range.forEach((limit, i) => {
      if (!limit) item.notes.push('no-pan-overflow-' + 'xy'[i]);
    });
    return state;
  }

  async function pan(mode) {
    await click(modes, mode === 'before' ? 'Before / after' : 'Swipe');
    await tabTo(size);
    await key('1');
    await waitFor(() => read(s => !!document.querySelector(s), stage), '100% ' + mode);
    if (mode === 'before') await click('.cmp-before-controls button', 'Before baseline');
    await tabTo(stage);
    const start = await read(position);
    check(start, mode, null, { focus: true });
    const origin = await step(mode, async () => {
      for (const [i, arrow] of ['ArrowRight', 'ArrowDown'].entries()) {
        if (!start.range[i]) continue;
        await key(arrow);
        await waitFor(async () => (await read(position))?.pan[i] > start.pan[i], mode + ' pan ' + arrow);
      }
    }, mode, null, { focus: true });
    requireState(origin.range.every((limit, i) => !limit || origin.pan[i] > 0), mode + ' failed to retain keyboard pan');
    return origin;
  }

  async function blend(mode, origin) {
    await step(mode + '-blend', fade, 'fade', origin);
    await step(mode + '-return', fade, mode, origin);
  }
  async function fit(mode) {
    await tabTo(size, 24, true);
    await step(mode + '-fit', () => key('f'), mode, null, { fit: true });
  }

  const before = await pan('before');
  await step('swap', () => key('b'), 'after', before, { focus: true });
  await step('swap-back', () => key('b'), 'before', before, { focus: true });
  await read(position, true);
  await step('release', () => key('Space'), 'before', before, { focus: true });
  const peek = await read(() => window[Symbol.for('hq.studio-layout')].peek);
  run.views.at(-1).peek = peek;
  check(peek, 'after', before, { focus: true, peek: true });
  await blend('before', before);
  await fit('before');

  await step('fade-fit', fade, 'fade', null, { fit: true });
  await tabTo(amount);
  for (const [press, opacity] of [['Home', 0], ['End', 1]]) {
    await step('fade-' + opacity, () => key(press), 'fade', null, { fit: true, opacity });
    requireState(await read(s => document.activeElement.matches(s), amount), 'Crossfade lost focus at ' + press);
  }
  await step('fade-off', fade, 'before', null, { fit: true });

  const swipe = await pan('swipe');
  await blend('swipe', swipe);
  for (const fitted of [false, true]) {
    if (fitted) await fit('swipe');
    await tabTo(divider);
    const moves = fitted ? [['Home', 0], ['End', 100]] : [['Home', 0], ['ArrowRight', 10], ['End', 100], ['ArrowLeft', 90]];
    for (const [press, value] of moves) {
      const triggered = await read(() => performance.now());
      await key(press, press.startsWith('Arrow') ? ['shift'] : []);
      // The divider's hit area straddles the endpoints. Its visible knob must stay inside every clip.
      const { stable } = await read(measure, { triggered, busy: BUSY.selectors.join(','), subject: '.cmp-swipe-knob',
        ready: divider + ':focus[aria-valuenow="' + value + '"]', images: '.cmp-layer img', minimum: 2 });
      const knob = stable?.parts.find(p => p.tag === 'cmp-swipe-knob');
      const layer = stable?.images.find(img => img.layer === 'candidate');
      const hit = await read(() => {
        const handle = document.querySelector('.cmp-swipe-divider:focus .cmp-swipe-knob');
        if (!handle) return false;
        const r = handle.getBoundingClientRect();
        return handle.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2));
      });
      Object.assign(run.keyboard.at(-1), { fitted, expectedValue: value, knob, hit, mask: layer?.mask });
      check(await read(position), 'swipe', null, { fit: fitted });
      if (fitted) requireState(fullStage(stable), 'Clipped fitted Swipe at ' + press);
      requireState(fullyVisible(knob) && hit && layer?.blend === '1' && (layer.mask.endsWith(' ' + value + '%)')
        || (value === 0 && layer.mask === 'inset(0px)')), 'Swipe focus, handle or mask at ' + press);
    }
    // Centre the hit area for the next layout measurement, including the narrow text-stress profile.
    for (let value = moves.at(-1)[1]; value > 50; value -= 10) await key('ArrowLeft', ['shift']);
  }
}
