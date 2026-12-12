// These functions run in the isolated sample renderer via dev preview. Never change routes, data or focus here.
export function bindPage({ renderer, textScale }) {
  const shell = document.querySelector('[data-hq-chrome]');
  const main = document.querySelector('main');
  const key = Symbol.for('hq.studio-layout');
  const policy = document.querySelector('meta[http-equiv="Content-Security-Policy"]')?.content ?? '';
  if (!shell || !main || window[key] || location.href.split('#')[0] !== renderer
    || window.hqDesktop?.platform !== 'desktop' || !window.hqServices?.design || !window.hqServices?.studio
    || window.require || window.process || !/(^|;)\s*connect-src\s+'none'\s*(;|$)/i.test(policy)
    || document.querySelector('[data-hqd-sample]')) throw Error('Expected the built desktop on an empty profile');

  // HQ mixes absolute and inherited fonts. Read all base sizes before writing any, including late-mounted labels.
  const originals = new Map();
  function reflow() {
    for (const [el, style] of originals) {
      el.style.fontSize = style.fontSize;
      el.style.lineHeight = style.lineHeight;
    }
    originals.clear();
    for (const el of document.body.querySelectorAll('*')) {
      if (!(el instanceof HTMLElement) || el.closest('script,style,[data-hq-content="captured"]')) continue;
      if (!el.matches('input,textarea,select') && ![...el.childNodes].some(n => n.nodeType === 3 && n.textContent.trim())) continue;
      const css = getComputedStyle(el);
      originals.set(el, {
        fontSize: el.style.fontSize, lineHeight: el.style.lineHeight,
        size: parseFloat(css.fontSize), line: parseFloat(css.lineHeight),
      });
    }
    for (const [el, { size, line }] of originals) {
      el.style.fontSize = size * textScale + 'px';
      if (Number.isFinite(line)) el.style.lineHeight = line * textScale + 'px';
    }
  }
  if (textScale === 2) {
    reflow();
    new MutationObserver(reflow).observe(document.body, { subtree: true, childList: true, characterData: true });
  }

  let opener;
  window[key] = {
    guard() {
      if (location.href.split('#')[0] !== renderer || !shell.isConnected || main !== document.querySelector('main')
        || performance.getEntriesByType('resource').some(e => /^https?:/i.test(e.name))
        || document.querySelector('.hqc-frame[data-run]:not([data-evidence="held"][data-run="none"]), iframe, webview')) {
        throw Error('Desktop, in-place navigation or local content guard failed');
      }
    },
    remember() { opener = document.activeElement; },
    position() {
      return [...document.querySelectorAll('#hq-content,main,.hqd-workspace,.hqd-compose-body,.settings-scroll,.cmp-strip,.hqd-board__viewport')]
        .filter(el => el.getClientRects().length)
        .map(el => [el.classList[0] || el.localName, el.scrollLeft, el.scrollTop]);
    },
    restored() { return opener !== document.body && opener?.isConnected && document.activeElement === opener; },
    text(root) {
      for (const [el, { size }] of originals) {
        if (size && root.contains(el) && el.getClientRects().length) {
          return { tag: el.localName, base: size, applied: parseFloat(getComputedStyle(el).fontSize) };
        }
      }
      return null;
    },
  };
  return performance.timeOrigin;
}

// Arm before dev-preview resolves the pointer target. Start sampling on the first
// frame after capture, even if the mouse-release command hasn't returned yet.
export function armClick(measure, { selector, content = [], label, ...options }) {
  const binding = window[Symbol.for('hq.studio-layout')];
  binding.guard();
  const visible = el => {
    const r = el.getBoundingClientRect();
    return r.width > 0 && r.height > 0 && getComputedStyle(el).visibility === 'visible';
  };
  function usable(el) {
    if (label && el.innerText.trim() !== label) return false;
    if (!el.matches('button:enabled,input:enabled:not([readonly])')
      || el.closest('[inert],[aria-disabled=true],[aria-hidden=true],[aria-busy=true]')) return false;
    for (let p = el; p; p = p.parentElement) if (getComputedStyle(p).opacity === '0') return false;
    const r = el.getBoundingClientRect();
    return el.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2))
      && content.every(s => [...document.querySelectorAll(s)].some(visible));
  }
  if ([...document.querySelectorAll(options.ready)].some(visible)) throw Error('Already at ' + options.ready);
  const triggered = performance.now();
  let result;
  function dispatch(event) {
    const dispatched = performance.now();
    if (!event.isTrusted || !event.target.closest(selector)) return;
    const invocationToDispatchMs = dispatched - triggered;
    result = new Promise(resolve => requestAnimationFrame(resolve))
      .then(() => measure({ ...options, triggered, usable }))
      .then(sample => ({
        ...sample, invocationToDispatchMs,
        dispatchToUsableMs: sample.first && sample.firstMs - invocationToDispatchMs,
        dispatchToStableMs: sample.stable && sample.stableMs - invocationToDispatchMs,
      }));
  }
  binding.takeClick = () => {
    window.removeEventListener('click', dispatch, true);
    delete binding.takeClick;
    if (!result) throw Error('Missing trusted click on ' + selector);
    return result;
  };
  window.addEventListener('click', dispatch, { capture: true, once: true });
}

export async function measure({ ready, subject, images, slots, minimum = 1, busy, absent, triggered, usable, watch }) {
  const start = performance.now();
  const binding = window[Symbol.for('hq.studio-layout')];
  const all = (selector, root = document) => [...root.querySelectorAll(selector)];
  const round = n => Math.round(n * 10) / 10;
  const elapsed = now => usable ? now - triggered : Math.round(now - triggered);
  const rect = el => el.getBoundingClientRect();
  const box = r => [r.left, r.top, r.width, r.height].map(round);
  const present = el => el && rect(el).width > 0 && rect(el).height > 0 && getComputedStyle(el).visibility === 'visible';
  const name = el => el && (el.getAttribute('aria-label') || el.getAttribute('title') || el.innerText || el.tagName)
    .trim().replace(/\s+/g, ' ').slice(0, 64);
  const tag = el => el && (el.classList[0] || el.localName);
  // Chromium can keep nonzero boxes behind a closed ::details-content. A nested
  // summary can itself be inside the hidden body of an outer disclosure.
  function hiddenInClosedDetails(el) {
    const closed = 'details:not([open])';
    let ancestor = el.parentElement?.closest(closed);
    if (!ancestor || el.checkVisibility() !== false) return false;
    while (ancestor) {
      if (ancestor instanceof HTMLElement) {
        const summary = [...ancestor.children].find(child => child instanceof HTMLElement && child.localName === 'summary');
        if (!summary?.contains(el)) return true;
      }
      ancestor = ancestor.parentElement?.closest(closed);
    }
    return false;
  }
  const controls = 'button,a[href],input,select,textarea,summary,[role=button],[role=slider],[role=option],[role=separator]';
  const landmarks = '#hq-content,main,.hqd-compose-body,.hqp-scroller,.hqp-information,.hq-canvas,.hq-canvas-toolbar,'
    + '.hq-canvas-item,.hqd-flow-library__bar,[data-stage],[data-screen],[data-flow-board],[data-node],.cmp-toolbar,'
    + '.cmp-panel,.cmp-stage,.cmp-sizer,.hqc-library,.hqc-preview,.hqc-inspector,.settings-scroll,[role=dialog]';

  // Intersect each axis with the actual clipping ancestors, preserving scrollable and hard clips separately.
  function exposure(el, r, imageBox, tolerance = 1) {
    let { left, top, right, bottom } = r;
    const clips = [];
    function cut(x, y, endX, endY, modeX, modeY, owner) {
      const flags = [];
      if (modeX !== 'visible' && (left < x - tolerance || right > endX + tolerance)) {
        left = Math.max(left, x);
        right = Math.min(right, endX);
        flags.push('x-' + modeX);
      }
      if (modeY !== 'visible' && (top < y - tolerance || bottom > endY + tolerance)) {
        top = Math.max(top, y);
        bottom = Math.min(bottom, endY);
        flags.push('y-' + modeY);
      }
      if (flags.length) clips.push([owner, ...flags]);
    }
    if (imageBox) cut(imageBox.left, imageBox.top, imageBox.right, imageBox.bottom, 'clip', 'clip', 'image');
    for (let p = el.parentElement; p; p = p.parentElement) {
      const css = getComputedStyle(p);
      if (css.overflowX === 'visible' && css.overflowY === 'visible') continue;
      const b = rect(p);
      const sx = b.width / (p.offsetWidth || 1), sy = b.height / (p.offsetHeight || 1);
      const x = b.left + p.clientLeft * sx, y = b.top + p.clientTop * sy;
      cut(x, y, x + p.clientWidth * sx, y + p.clientHeight * sy, css.overflowX, css.overflowY, tag(p));
    }
    cut(0, 0, innerWidth, innerHeight, 'viewport', 'viewport', 'window');
    const width = Math.max(0, right - left), height = Math.max(0, bottom - top);
    const visible = [width, height].map(round);
    const fraction = r.width && r.height ? Math.round(100 * width * height / (r.width * r.height)) : 0;
    return { visible, fraction, clips };
  }

  function inspectControl(el, { hits, tolerance } = {}) {
    const r = rect(el);
    const view = exposure(el, r, undefined, tolerance);
    const blocked = [];
    let centerHit;
    for (const [x, y] of [[.5, .5], [.2, .25], [.8, .25], [.2, .75], [.8, .75]]) {
      const hit = document.elementFromPoint(r.x + x * r.width, r.y + y * r.height);
      const reached = el.contains(hit);
      hits?.push(reached);
      centerHit ??= reached;
      if (!reached) blocked.push(tag(hit) ?? 'outside');
    }
    return { name: name(el), tag: tag(el), box: box(r), ...view, centerHit, missed: blocked.length, by: [...new Set(blocked)] };
  }

  // Keep positive evidence for the requested controls, even when there are no suspects.
  function watchControls(buttons) {
    const result = {};
    for (const [id, selector] of Object.entries(watch)) {
      const matches = all(selector);
      if (matches.length !== 1) {
        result[id] = { count: matches.length };
        continue;
      }
      const el = matches[0];
      const hits = [];
      result[id] = {
        label: el.textContent.trim().replace(/\s+/g, ' ').slice(0, 64),
        focused: document.activeElement === el, inspected: buttons.includes(el), rendered: el.checkVisibility(),
        cssVisible: el.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true }),
        ...inspectControl(el, { hits, tolerance: 0 }), hits,
      };
    }
    return result;
  }

  function imageFit(img) {
    const r = rect(img);
    const { objectFit, objectPosition, filter, opacity } = getComputedStyle(img);
    const { naturalWidth: w, naturalHeight: h } = img;
    const result = { name: img.alt || name(img.closest('[aria-label]')), box: box(r), natural: [w, h], objectFit, objectPosition, filter, opacity };
    if (!w || !h || !r.width || !r.height) return { ...result, fit: 'missing' };
    const scale = objectFit === 'cover' ? Math.max(r.width / w, r.height / h) : Math.min(r.width / w, r.height / h);
    const fill = objectFit === 'fill';
    const width = fill ? r.width : w * scale, height = fill ? r.height : h * scale;
    const painted = new DOMRect(r.x + (r.width - width) / 2, r.y + (r.height - height) / 2, width, height);
    const layer = img.closest('[data-layer]');
    const fit = !['cover', 'contain', 'fill'].includes(objectFit) || objectPosition !== '50% 50%' ? 'unknown'
      : fill && Math.abs(width - height * w / h) > 1 ? 'distorted'
      : width > r.width + 1 || height > r.height + 1 ? 'cropped' : 'fits';
    const effects = [];
    for (let el = img.parentElement; el; el = el.parentElement) {
      const css = getComputedStyle(el);
      if (css.filter !== 'none' || (css.opacity !== '1' && !el.matches('.cmp-fade [data-layer=candidate]'))) {
        effects.push({ tag: tag(el), opacity: css.opacity, filter: css.filter });
      }
    }
    return { ...result, fit, painted: box(painted), ...exposure(img, painted, r), effects,
      ...(layer && { layer: layer.dataset.layer, mask: getComputedStyle(layer).clipPath, blend: getComputedStyle(layer).opacity }) };
  }

  function snapshot(target, parts, pictures, buttons) {
    const focus = document.activeElement;
    const suspects = buttons.map(el => inspectControl(el)).filter(c => c.missed || c.clips.length);
    const labels = [];
    for (const el of all('button,button span,label,h1,h2,h3,summary,.hq-nav-label,.hqp-tile-title,.hq-canvas-caption', scope())) {
      if (!present(el) || el.clientWidth <= 2 || !el.textContent.trim()) continue;
      const x = el.scrollWidth - el.clientWidth, y = el.scrollHeight - el.clientHeight;
      if (x > 1 || y > 1) labels.push({ name: name(el), excess: [x, y], overflow: getComputedStyle(el).overflow });
    }
    return {
      target: box(rect(target)), scroll: binding.position(),
      focus: { tag: tag(focus), name: name(focus), box: box(rect(focus)), ...exposure(focus, rect(focus)) },
      current: all('[aria-current=page]').filter(present).map(name),
      text: binding.text(target.closest('[role=dialog],.settings-page,.hqd-compose-frame') ?? scope()),
      outerOverflow: [document.documentElement.scrollWidth - innerWidth, document.documentElement.scrollHeight - innerHeight],
      parts: parts.map(el => ({ tag: tag(el), box: box(rect(el)), ...exposure(el, rect(el)) })),
      controls: { inspected: buttons.length, suspects, ...(watch && { watched: watchControls(buttons) }) }, labels,
      expectedImages: images ? (slots ? all(slots).length : minimum) : undefined,
      images: pictures.map(imageFit),
    };
  }

  function scope() {
    return all('[aria-modal=true],.hq-canvas-popover').find(present) ?? document;
  }
  let first, firstMs, signature, since, latest, pending, maxMotionMs = 0;
  const nextFrame = () => new Promise(resolve => requestAnimationFrame(resolve));
  do {
    binding.guard();
    const target = all(ready).find(el => present(el) && (!usable || usable(el)));
    const now = performance.now();
    if (target && (!absent || !all(absent).some(present)) && document.querySelector('[data-hqd-sample]')) {
      const parts = all(landmarks + (subject ? ',' + subject : '')).filter(present);
      const buttons = all(controls, scope()).filter(el => present(el) && !el.closest('[inert]')
        && !hiddenInClosedDetails(el)
        && !el.matches(':disabled,[aria-disabled=true],.shell-skip:not(:focus),[data-folded]'));
      const pictures = images ? all(images) : [];
      const finite = document.getAnimations().filter(a => a.playState === 'running' && Number.isFinite(a.effect?.getComputedTiming().endTime));
      for (const animation of finite) maxMotionMs = Math.max(maxMotionMs, animation.effect.getComputedTiming().endTime);
      pending = [
        ...(document.fonts.status !== 'loaded' ? ['fonts'] : []),
        ...(finite.length ? ['animations'] : []),
        ...(all(busy).some(present) ? ['busy'] : []),
        ...(images && (pictures.length < minimum || (slots && all(slots).some(el => !el.querySelector('img')))
          || pictures.some(img => !img.complete || !img.naturalWidth)) ? ['images'] : []),
      ];
      latest = () => snapshot(target, parts, pictures, buttons);
      if (!first) {
        firstMs = elapsed(now);
        first = usable ? { target: box(rect(target)), control: inspectControl(target) } : latest();
      }
      const next = JSON.stringify([target, ...parts, ...buttons, ...pictures].map(el => [...box(rect(el)), el.scrollLeft, el.scrollTop]));
      if (signature !== next) since = now;
      signature = pending.length ? undefined : next;
      if (!pending.length && now - since >= 160) {
        return { first, firstMs, stable: latest(), stableMs: elapsed(now), maxMotionMs };
      }
    } else {
      signature = undefined;
      latest = undefined;
      pending = ['destination'];
    }
    await nextFrame();
  } while (performance.now() - start < 4500);
  return { first, firstMs, last: latest?.(), maxMotionMs, pending: pending?.length ? pending : ['moving'] };
}
