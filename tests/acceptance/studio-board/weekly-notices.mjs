import assert from 'node:assert/strict';

async function focusHistory(ui, selector, expanded) {
  const start = await ui.probe(sel => {
    const card = document.querySelector(sel);
    const days = card.closest('.wv-week-days');
    const origin = card.querySelector('button.wv-link');
    origin.focus({ preventScroll: true });
    if (document.activeElement !== origin) throw Error('Cannot focus the scheduled title');
    return {
      top: days.scrollTop, max: days.scrollHeight - days.clientHeight,
      bottom: card.getBoundingClientRect().bottom - days.getBoundingClientRect().top,
    };
  }, selector);
  await ui.press('F8');
  const id = await ui.probe(() => {
    const undo = document.activeElement;
    const slot = undo.closest('.hq-toast-slot:not([inert]):not([aria-hidden="true"])');
    if (!slot || !undo.matches('button:enabled') || undo.innerText.trim() !== 'Undo') throw Error('F8 missed Undo');
    const r = undo.getBoundingClientRect();
    if (!undo.contains(document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2))) throw Error('F8 left Undo covered');
    return slot.dataset.toastId;
  });
  await ui.press('F8');
  await ui.probe(({ selector, expanded, top }) => {
    const card = document.querySelector(selector);
    const origin = card.querySelector('button.wv-link');
    if (document.activeElement !== origin || card.closest('.wv-week-days').scrollTop !== top) {
      throw Error('F8 lost the scheduled card position');
    }
    // Keep timers paused while checking the disclosure and actions.
    const more = document.querySelector(`.hq-toast-viewport button.hq-toast-more[aria-expanded="${expanded}"]`);
    more.focus({ preventScroll: true });
    if (document.activeElement !== more) throw Error('Cannot focus earlier notifications');
  }, { selector, expanded, top: start.top });
  return { ...start, id };
}

async function weeklyFrame({ selector, title, scheduled, id, expanded, enlarged }) {
  function one(root, query) {
    const matches = root.querySelectorAll(query);
    if (matches.length !== 1) throw Error(`Expected one ${query}, found ${matches.length}`);
    return matches[0];
  }
  const card = one(document, selector);
  const days = card.closest('.wv-week-days');
  const viewport = one(document, '.hq-toast-viewport');
  const more = one(viewport, 'button.hq-toast-more');
  const slots = [...viewport.querySelectorAll('.hq-toast-slot:not([inert]):not([aria-hidden="true"])')];
  const ids = slots.map(slot => slot.dataset.toastId);
  if (slots.length !== (expanded ? 2 : 1) || !ids.includes(id) || new Set(ids).size !== ids.length ||
      !ids.every(value => value?.startsWith('work-feedback-'))) throw Error('Wrong Work confirmations ' + ids);
  if (more !== document.activeElement || more.getAttribute('aria-expanded') !== String(expanded)) {
    throw Error('Incorrect disclosure state or focus');
  }

  const failures = [];
  const targets = [];
  const positions = new Map();
  const styles = new Map();
  const settle = () => new Promise(resolve => {
    const timer = setTimeout(resolve, 250);
    requestAnimationFrame(() => requestAnimationFrame(() => { clearTimeout(timer); resolve(); }));
  });
  const remember = el => positions.set(el, [el.scrollLeft, el.scrollTop]);
  const box = el => el.getBoundingClientRect();
  const overlaps = (a, b) => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;

  // Clip to the actual scrollports, including nested ones. Client dimensions round to CSS pixels.
  function visiblePart(el, rect) {
    let left = Math.max(0, rect.left), top = Math.max(0, rect.top);
    let right = Math.min(innerWidth, rect.right), bottom = Math.min(innerHeight, rect.bottom);
    for (let p = el; p; p = p.parentElement) {
      const css = getComputedStyle(p);
      const r = box(p);
      if (p === viewport || css.overflowX !== 'visible') {
        left = Math.max(left, r.left + p.clientLeft);
        right = Math.min(right, r.left + p.clientLeft + p.clientWidth);
      }
      if (p === viewport || css.overflowY !== 'visible') {
        top = Math.max(top, r.top + p.clientTop);
        bottom = Math.min(bottom, r.top + p.clientTop + p.clientHeight);
      }
    }
    return { left, top, right, bottom };
  }

  const controls = [more, ...card.querySelectorAll('button'),
    ...slots.flatMap(slot => [...slot.querySelectorAll('.hq-toast-title, .hq-meta, button')])];
  function check(name, el, parent, read) {
    // Reveal each complete line or control using only user-scrollable notification ancestors.
    for (let p = parent; viewport.contains(p); p = p.parentElement) {
      if (!['auto', 'scroll'].includes(getComputedStyle(p).overflowY) || p.scrollHeight <= p.clientHeight) continue;
      if (!positions.has(p)) remember(p);
      const r = read();
      const top = box(p).top + p.clientTop;
      if (r.top < top || r.bottom > top + p.clientHeight) {
        p.scrollBy({ top: r.top - top + (r.height - p.clientHeight) / 2, behavior: 'instant' });
      }
    }
    const r = read();
    const part = visiblePart(parent, r);
    if (!r.width || !r.height || part.right - part.left < r.width - 1 || part.bottom - part.top < r.height - 1) {
      failures.push('Clipped ' + name);
    }
    for (const other of controls) {
      if (el.contains(other)) continue;
      const visible = visiblePart(other.parentElement, box(other));
      if (visible.right > visible.left && visible.bottom > visible.top && overlaps(r, visible)) {
        failures.push(name + ' overlaps ' + other.className);
      }
    }
    return r;
  }

  function measure(name, el, expected) {
    const target = { name };
    targets.push(target);
    if (!el.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true }) ||
        el.closest('[inert], [aria-hidden="true"], [aria-disabled="true"], :disabled')) failures.push('Unavailable ' + name);
    if (el === card || el.matches('button')) {
      const r = check(name, el, el.parentElement, () => box(el));
      target.box = r.toJSON();
      target.hits = 0;
      for (const x of [0.2, 0.5, 0.8]) for (const y of [0.2, 0.5, 0.8]) {
        if (el.contains(document.elementFromPoint(r.left + r.width * x, r.top + r.height * y))) target.hits++;
      }
      if (target.hits !== 9) failures.push('Blocked ' + name);
    }
    if (!expected) return;
    target.text = el.innerText.replace(/\s+/gu, ' ').trim();
    target.lines = [];
    const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    const range = document.createRange();
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      if (!node.data.trim()) continue;
      const parent = node.parentElement;
      target.fontSize = parseFloat(getComputedStyle(parent).fontSize);
      if (enlarged && target.fontSize !== styles.get(parent)?.size * 2) failures.push('Text did not double on ' + name);
      range.selectNodeContents(node);
      const count = range.getClientRects().length;
      if (!count || !parent.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true })) failures.push('Hidden text on ' + name);
      for (let i = 0; i < count; i++) {
        const line = check(name, el, parent, () => range.getClientRects()[i]);
        target.lines.push(line.toJSON());
      }
    }
    if (!target.lines.length || target.text !== expected) failures.push('Wrong text on ' + name);
  }

  try {
    if (enlarged) {
      // Match studio-layout's text-only reflow. Snapshot all computed sizes before touching inheritance.
      for (let p = card.parentElement; p; p = p.parentElement) remember(p);
      remember(viewport);
      for (const el of viewport.querySelectorAll('*')) if (el instanceof HTMLElement) remember(el);
      for (const el of document.body.querySelectorAll('*')) {
        if (!(el instanceof HTMLElement) || el.closest('script, style, [data-hq-content="captured"]')) continue;
        if (!el.matches('input, textarea, select') && ![...el.childNodes].some(n => n.nodeType === 3 && n.data.trim())) continue;
        const css = getComputedStyle(el);
        styles.set(el, { font: el.style.fontSize, height: el.style.lineHeight,
          size: parseFloat(css.fontSize), line: parseFloat(css.lineHeight) });
      }
      for (const [el, { size, line }] of styles) {
        el.style.fontSize = size * 2 + 'px';
        if (Number.isFinite(line)) el.style.lineHeight = line * 2 + 'px';
      }
      await settle();
      // Check the toolbar before moving any scrollport. The status strip used to cover the date action.
      const work = card.closest('.wd-domain');
      measure('capture options', one(work, 'button.wd-capture-more'), 'Status or date…');
      measure('filters', one(work, 'button.wd-filter-toggle'));
      // With history open the saved date must stay in view by itself. The second pass
      // follows an intentional scroll, which releases the automatic reveal.
      if (!expanded) {
        card.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'instant' });
        await settle();
      }
    }

    const top = days.scrollTop;
    const visibleCard = visiblePart(card.parentElement, box(card));
    if (overlaps(visibleCard, box(viewport))) failures.push('Notifications cover the scheduled card');
    if (!enlarged) {
      measure('card', card);
      measure('title', one(card, 'button.wv-link'), title);
      measure('done', one(card, 'button.wk-done'));
      measure('kind', one(card, '.wv-plan-kind button'), 'Target');
    }
    measure('time', one(card, 'button[aria-label^="Edit time for"]'), '9 AM – 9:30 AM');
    measure('plan', one(card, '.wv-plan-menu button'), 'Plan for…');
    measure('history', more, expanded ? 'Show fewer notifications' : '1 more notification');
    for (const slot of slots) {
      const current = slot.dataset.toastId === id;
      const label = current ? 'schedule' : 'capture';
      const toast = one(slot, '.hq-toast[data-tone="success"]');
      measure(label, one(toast, '.hq-toast-title'), current ? scheduled : `Captured “${title}” to Inbox`);
      measure(label + ' scope', one(toast, '.hq-meta'), 'Planning change only · no run started');
      measure(label + ' Undo', one(toast, 'button:not([aria-label="Dismiss notification"])'), 'Undo');
      measure(label + ' dismiss', one(toast, 'button[aria-label="Dismiss notification"]'));
    }
    if (days.scrollTop !== top) failures.push('Reading notifications scrolled the week');
    if (document.activeElement !== more) failures.push('Disclosure lost focus');
    return { top, height: box(days).height, ids, visibleCard, targets, failures };
  } finally {
    for (const [el, { font, height }] of styles) {
      el.style.fontSize = font;
      el.style.lineHeight = height;
    }
    if (enlarged) await settle();
    for (const [el, [left, top]] of positions) el.scrollTo({ left, top, behavior: 'instant' });
    if (enlarged && days.scrollTop !== positions.get(days)[1]) failures.push('Week scroll was not restored');
  }
}

export async function checkWeeklyNotices(ui, report, selector, title, day) {
  const date = new Date(day).toLocaleDateString('en-US', {
    timeZone: 'UTC', weekday: 'short', month: 'short', day: 'numeric',
  });
  const scheduled = `Scheduled for ${date} · “${title}”.`;
  const proof = report.observations.weeklyNotices = {};
  const start = proof.start = await focusHistory(ui, selector, false);
  async function measure(expanded) {
    const phase = expanded ? 'expanded' : 'collapsed';
    const input = { selector, title, scheduled, id: start.id, expanded };
    const frame = proof[phase] = await ui.probe(weeklyFrame, input);
    // Opening history may reduce the height of the days pane. Only reveal
    // the part of the saved card that would otherwise fall below its edge.
    const delta = expanded ? Math.max(0, start.bottom - frame.height) : 0;
    if (delta > 0) assert(Math.abs(frame.top - start.top - delta) <= 1, 'Unexpected scroll on history reflow');
    else assert.equal(frame.top, start.top, 'Weekly plan scroll changed while history was ' + phase);
    assert.deepEqual(frame.failures, [], 'Weekly plan with history ' + phase);
    if (report.size.width === 760) {
      const large = proof[phase + '200'] = await ui.probe(weeklyFrame, { ...input, enlarged: true });
      assert.deepEqual(large.ids, frame.ids);
      assert.deepEqual(large.failures, [], 'Weekly plan at 200% with history ' + phase);
    }
  }
  await ui.press('Enter');
  await ui.settle();
  await measure(true);
  const open = proof.open = await focusHistory(ui, selector, true);
  assert.equal(open.id, start.id, 'F8 must reach the same Undo in history');
  assert.equal(open.top, proof.expanded.top);

  // A reset to the top would be invisible on a week that starts at zero.
  function position({ selector, top }) {
    const days = document.querySelector(selector).closest('.wv-week-days');
    const before = days.scrollTop;
    days.scrollTop = top;
    return { before, after: days.scrollTop };
  }
  proof.reading = await ui.probe(position, { selector, top: Math.min(start.max, open.max) });
  try {
    await ui.press('Escape');
    await ui.settle();
  } finally {
    proof.closed = await ui.probe(position, { selector, top: start.top });
  }
  assert.equal(proof.closed.before, proof.reading.after, 'Escape lost the reading position');
  await measure(false);
}
