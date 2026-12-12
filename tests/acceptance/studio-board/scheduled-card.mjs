import assert from 'node:assert/strict';

// scheduleBacklog has already seen the enabled time button on this exact date.
// Wait only for the new confirmation to appear, never for a clear hit or layout.
async function scheduledFrame({ selector, title }) {
  const visible = el => el?.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true });
  const text = el => el?.innerText.replace(/\s+/gu, ' ').trim() ?? '';
  const active = '.hq-toast-viewport .hq-toast-slot:not([aria-hidden="true"]):not([inert])';
  const deadline = performance.now() + 1000;
  let slot, notice, message;
  do {
    await new Promise(resolve => requestAnimationFrame(resolve));
    slot = [...document.querySelectorAll(active)].at(-1);
    notice = slot?.querySelector('.hq-toast');
    message = notice?.querySelector('.hq-toast-title');
    if (visible(notice) && text(message).startsWith('Scheduled ')) break;
  } while (performance.now() < deadline);

  const viewport = { width: innerWidth, height: innerHeight };
  const failures = [];
  const cards = document.querySelectorAll(selector);
  const card = cards[0];
  if (cards.length !== 1) failures.push(`Expected one scheduled card, found ${cards.length}`);
  if (notice?.dataset.tone !== 'success' || !text(message).includes(title)) {
    failures.push('Missing successful scheduling confirmation for ' + title);
  }

  function clips(box, parent) {
    const cuts = [];
    if (box.left < 0 || box.top < 0 || box.right > innerWidth || box.bottom > innerHeight) cuts.push('viewport');
    for (let el = parent; el; el = el.parentElement) {
      const { overflowX, overflowY } = getComputedStyle(el);
      if (overflowX === 'visible' && overflowY === 'visible') continue;
      const rect = el.getBoundingClientRect();
      const left = rect.left + el.clientLeft, top = rect.top + el.clientTop;
      const right = left + el.clientWidth, bottom = top + el.clientHeight;
      // Client dimensions round to whole CSS pixels.
      const x = overflowX !== 'visible' && (box.left < left - 0.5 || box.right > right + 0.5);
      const y = overflowY !== 'visible' && (box.top < top - 0.5 || box.bottom > bottom + 0.5);
      if (x || y) cuts.push({ ancestor: el.className || el.tagName, left, top, right, bottom, x, y });
    }
    return cuts;
  }

  function measure(name, el, expected) {
    if (!el) {
      failures.push('Missing ' + name);
      return null;
    }
    const box = el.getBoundingClientRect();
    const result = { name, box: box.toJSON(), visible: visible(el), clips: clips(box, el.parentElement) };
    if (!result.visible || !box.width || !box.height || result.clips.length) failures.push('Hidden or clipped ' + name);
    if (expected !== undefined) {
      result.text = text(el);
      result.lines = [];
      // A button can fit even when a nested label is ellipsized or a wrapped line is cut off.
      const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
      const range = document.createRange();
      for (let node = walker.nextNode(); node; node = walker.nextNode()) {
        if (!node.data.trim()) continue;
        range.selectNodeContents(node);
        for (const line of range.getClientRects()) {
          result.lines.push({ box: line.toJSON(), visible: visible(node.parentElement), clips: clips(line, node.parentElement) });
        }
      }
      const matches = typeof expected === 'string' ? result.text === expected : expected.test(result.text);
      if (!matches || !result.lines.length ||
          result.lines.some(line => !line.visible || !line.box.width || !line.box.height || line.clips.length)) {
        failures.push('Wrong or clipped text on ' + name);
      }
    }
    if (el === card || el.matches('button')) {
      result.disabled = el.matches(':disabled, [aria-disabled="true"]') || !!el.closest('[inert]');
      result.points = [0.2, 0.5, 0.8].flatMap(dx => [0.2, 0.5, 0.8].map(dy => {
        const x = box.left + dx * box.width, y = box.top + dy * box.height;
        const top = document.elementFromPoint(x, y);
        return { x, y, hit: el.contains(top), element: top?.localName ?? null };
      }));
      if (result.disabled || result.points.some(point => !point.hit)) failures.push('Disabled or blocked ' + name);
    }
    return result;
  }

  function action(name, selector, expected) {
    const buttons = card?.querySelectorAll(selector);
    if (buttons?.length > 1) failures.push('Ambiguous ' + name);
    return measure(name, buttons?.[0], expected);
  }
  const targets = [
    measure('card', card),
    action('title', 'button.wv-link', title),
    action('done', 'button.wk-done'),
    action('time', 'button[aria-label^="Edit time for"]', '9 AM – 9:30 AM'),
    action('date kind', '.wv-plan-kind button', 'Target'),
    action('plan', '.wv-plan-menu button', 'Plan for…'),
  ];
  const undo = [...(notice?.querySelectorAll('button') ?? [])].find(button => text(button) === 'Undo');
  const more = slot?.closest('.hq-toast-viewport')?.querySelector('button.hq-toast-more');
  const notifications = [
    measure('notification slot', slot),
    measure('confirmation', notice),
    measure('message', message, /^Scheduled /u),
    measure('scope', notice?.querySelector('.hq-meta'), 'Planning change only · no run started'),
    measure('undo', undo, 'Undo'),
    measure('dismiss', notice?.querySelector('button[aria-label="Dismiss notification"]')),
    measure('earlier notifications', more, /\S/u),
  ];
  // The passive part of a toast paints over the card even when pointer input passes through.
  const bounds = part => [part.box, ...(part.lines ?? []).map(line => line.box)];
  const overlaps = (a, b) => a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;
  for (const target of targets.filter(Boolean)) {
    for (const notification of notifications.filter(Boolean)) {
      if (bounds(target).some(a => bounds(notification).some(b => overlaps(a, b)))) {
        failures.push(`${notification.name} overlaps ${target.name}`);
      }
    }
  }
  return { selector, viewport, targets, notifications, failures };
}

export async function checkScheduledCard(ui, report, selector, title) {
  const frame = report.observations.scheduledCard = await ui.probe(scheduledFrame, { selector, title });
  assert.deepEqual(frame.viewport, report.size);
  assert.deepEqual(frame.failures, [], 'Weekly plan immediately after scheduling');
}
