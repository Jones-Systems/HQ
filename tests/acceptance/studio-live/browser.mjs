import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { basename, join } from 'node:path';
import { findInPage } from '../../../tools/dev-preview/page.mjs';
import { connect, until } from '../runtime.mjs';
import { digest, fragment, region, route, viewport } from './fixture.mjs';

export class ProductGate extends Error {}

export function diagnosticView() {
  const visible = el => el.getClientRects().length && getComputedStyle(el).visibility !== 'hidden';
  const messages = selector => [...document.querySelectorAll(selector)].filter(visible)
    .slice(0, 10).map(el => ({ text: el.innerText.slice(0, 350), reason: el.title.slice(0, 180) }));
  const frame = document.querySelector('.hqw-frame');
  return {
    alerts: messages('.hqs-website [role=alert], .hqw-panel [role=alert], .hqw-error, .hqd-screen-review [role=alert], .hqp-project [role=alert], .hqr-panel [role=alert]'),
    holds: messages('.hqp-reason, .hqw-frame-note, .hqw-message, .hqw-panel > [role=status], .hqw-editor [role=status], .hqa-stage [role=status]'),
    disabled: [...document.querySelectorAll('button:disabled,button[aria-disabled=true]')].filter(visible).slice(0, 32)
      .map(el => ({ name: el.getAttribute('aria-label') ?? el.innerText,
        reason: document.getElementById(el.getAttribute('aria-describedby'))?.textContent ?? el.title })),
    frame: frame?.getBoundingClientRect().toJSON(), scale: document.querySelector('.hqw-scale')?.textContent,
    viewport: [innerWidth, innerHeight], visibility: document.visibilityState,
    text: document.querySelector('main')?.innerText.slice(0, 2600),
    route: document.querySelector('.hqw-route')?.value,
  };
}

// Scrolling the toolbar to the centre would push the native view out of its
// scrollport. Hit-test Capture where the owner sees it, without moving the page.
function captureButton() {
  const buttons = document.querySelectorAll('.hqw-tools button[aria-label="Capture"]');
  if (buttons.length !== 1) return { count: buttons.length };
  const [button] = buttons;
  const box = button.getBoundingClientRect();
  const x = box.left + box.width / 2, y = box.top + box.height / 2;
  return { count: 1, x, y, disabled: button.disabled || button.getAttribute('aria-disabled') === 'true',
    hit: button.contains(document.elementFromPoint(x, y)) && !document.querySelector('.hqw-frame-note') };
}

export async function controls(session, report, evidence, check) {
  // Read the first launch endpoint before site logs can displace it from the bounded log.
  const address = /DevTools listening on ws:\/\/(127\.0\.0\.1:\d+)\/devtools\/browser\//.exec(await session.log())?.[1];
  const probe = (fn, arg) => session.eval(`(${fn})(${JSON.stringify(arg)})`);
  async function wait(label, query, ms = 10_000) {
    try {
      return await until(async () => {
        check();
        const value = await query();
        const { alerts } = await probe(diagnosticView);
        if (alerts.length) throw new ProductGate(label + ' — ' + JSON.stringify(alerts));
        return value;
      }, label, ms);
    } catch (error) {
      if (error.message.startsWith('Timed out:')) {
        const { holds } = await probe(diagnosticView);
        const gate = holds.find(item => /unavailable|paused while it is out of view|read-only|cannot accept|image is missing|needs durable storage|check the earlier save/i.test(item.text));
        if (gate) throw new ProductGate(label + ' — ' + gate.text, { cause: error });
      }
      throw error;
    }
  }
  const see = (label, expression, ms) => wait(label, () => session.eval(expression), ms);
  async function click(selector, text) {
    const spec = { selector, text, act: true };
    const label = text ?? selector;
    const capture = label === 'Capture';
    let found;
    try {
      await wait('Enabled control: ' + label, async () => {
        found = capture ? await probe(captureButton) : await probe(findInPage, spec);
        assert.ok(found.count <= 1, 'Ambiguous control: ' + label);
        return found.count === 1 && !found.disabled && found.hit;
      });
    } catch (error) {
      if (found?.disabled && error.message.startsWith('Timed out:')) {
        const view = await probe(diagnosticView);
        const reason = view.disabled.find(item => item.name === label)?.reason;
        throw new ProductGate('Disabled control: ' + label + (reason ? ' — ' + reason : ''), { cause: error });
      }
      throw error;
    }
    check();
    const hit = capture ? await probe(captureButton) : await session.click(spec);
    assert.ok(hit.hit && !hit.disabled && hit.count === 1, 'Expected one uncovered control: ' + label);
    if (capture) await session.click({ x: hit.x, y: hit.y });
    report.actions.push({ control: label, x: hit.x, y: hit.y });
  }
  async function fill(selector, text) {
    await click(selector);
    const input = `document.querySelector(${JSON.stringify(selector)})`;
    assert.ok(await session.eval(`document.activeElement === ${input} && ${input}.value === '' && !${input}.readOnly`), selector);
    check();
    await session.type(text);
    assert.equal(await session.eval(input + '.value'), text);
  }
  async function shot(name, diagnostic = false) {
    const state = await session.pageState();
    const result = await session.shot(name, { settle: !diagnostic });
    const bytes = await readFile(result.file);
    const file = basename(result.file);
    await evidence.write(file, bytes);
    report.screenshots.push({ file, sha256: digest(bytes), state, settled: result.settled });
    if (diagnostic) return;
    assert.deepEqual(state.viewport, report.viewport);
    assert.equal(state.theme, report.theme);
    assert.ok(state.reducedMotion && state.electron);
    assert.deepEqual({ width: result.width, height: result.height }, report.viewport);
  }
  return { click, fill, probe, wait, see, shot, address };
}

// WebContentsView is a separate target. Connect only to this session's loopback
// debugger and this fixture, never to an arbitrary open tab or the main process.
export async function attachSite(session, runtime, site, ui, observer) {
  let { address } = ui;
  if (!address) {
    const endpoint = await readFile(join(session.runtimeRoot, 'profile', 'DevToolsActivePort'), 'utf8');
    const port = /^(\d{1,5})\r?\n\/devtools\/browser\//.exec(endpoint)?.[1];
    assert.ok(port && Number(port) > 0 && Number(port) <= 65535, 'Missing session loopback debugger');
    address = '127.0.0.1:' + port;
  }
  const targets = async () => {
    const response = await fetch(`http://${address}/json/list`, { redirect: 'error', signal: AbortSignal.timeout(3000) });
    assert.ok(response.ok);
    const pages = (await response.json()).filter(t => t.type === 'page');
    assert.ok(pages.every(t => t.url.startsWith('file:') || t.url.startsWith(site.origin + '/')), 'Unexpected page target');
    return pages.filter(t => t.url.startsWith(site.origin + '/'));
  };
  const pages = await targets();
  assert.equal(pages.length, 1, 'Expected one live website');
  const [page] = pages;
  assert.equal(page.url, site.origin + '/');
  assert.equal(page.webSocketDebuggerUrl, `ws://${address}/devtools/page/${page.id}`);
  const cdp = await connect(page.webSocketDebuggerUrl, runtime);
  return {
    async follow(expectedPath) {
      const link = await cdp.evaluate(`(() => {
        const a = document.querySelector('a');
        const box = a.getBoundingClientRect();
        const x = box.left + box.width / 5, y = box.top + box.height / 5;
        return { x, y, href: a.href, hit: document.elementFromPoint(x, y) === a };
      })()`);
      assert.equal(link.href, site.origin + expectedPath);
      assert.ok(link.hit, 'Fixture link is covered');
      for (const type of ['mousePressed', 'mouseReleased']) {
        await cdp.send('Input.dispatchMouseEvent', { type, x: link.x, y: link.y, button: 'left', clickCount: 1 });
      }
    },
    async inspect(path, box) {
      const url = site.origin + path;
      await ui.wait('HQ observed ' + path, () => ui.probe(path => {
        const route = document.querySelector('.hqw-route');
        return route?.title === 'Current page · ' + path && route.value === path && !route.readOnly;
      }, path));
      const visibility = await ui.wait('Isolated fixture ' + path, () => cdp.evaluate(`document.readyState === 'complete' &&
        location.href === ${JSON.stringify(url)} && !window.hqDesktop && !window.hqServices && !window.require && !window.process &&
        innerWidth === ${viewport.w} && innerHeight === ${viewport.h} && devicePixelRatio === ${viewport.dpr} && document.visibilityState`));
      await observer.frame(page.id, path, box, visibility);
      const native = await ui.wait('Loaded fixture ' + path, () => cdp.evaluate(`document.readyState === 'complete' &&
        location.href === ${JSON.stringify(url)} && document.visibilityState === 'visible' && ({
          title: document.title, timeOrigin: performance.timeOrigin, target: document.querySelector(':target')?.id ?? null,
          size: [innerWidth, innerHeight, devicePixelRatio], scroll: [scrollX, scrollY],
          card: document.getElementById('meeting')?.getBoundingClientRect().toJSON(),
          isolated: !window.hqDesktop && !window.hqServices && !window.require && !window.process,
          external: performance.getEntriesByType('resource').some(e => !e.name.startsWith('data:') && new URL(e.name).origin !== location.origin)
        })`));
      assert.ok(native.isolated && !native.external);
      assert.deepEqual(native.size, [viewport.w, viewport.h, viewport.dpr]);
      assert.deepEqual(native.scroll, [0, 0]);
      assert.equal(native.target, new URL(url).hash.slice(1) || null);
      if (path === route || path === route + fragment) {
        for (const [key, value] of Object.entries(region)) assert.equal(native.card?.[key], value, 'Wrong meeting card ' + key);
      }
      native.frames = await cdp.evaluate(`new Promise(resolve => {
        const sample = time => ({ time, visibility: document.visibilityState, timeOrigin: performance.timeOrigin });
        requestAnimationFrame(t => {
          const first = sample(t);
          requestAnimationFrame(next => resolve([first, sample(next)]));
        });
      })`);
      assert.equal(native.frames.length, 2);
      for (const frame of native.frames) {
        assert.equal(frame.visibility, 'visible');
        assert.equal(frame.timeOrigin, native.timeOrigin);
      }
      const placement = await observer.frame(page.id, path, box);
      native.placement = placement.guest;
      return native;
    },
    close: () => cdp.close(),
    gone: () => ui.wait('Live website closed on leaving Projects', async () => (await targets()).length === 0),
  };
}

export function frameGeometry() {
  const frame = document.querySelector('.hqw-frame');
  if (!frame || document.hidden || document.querySelector('.hqw-frame-note, [role=dialog], [aria-modal=true], [data-hq-overlay=open]')) return null;
  const { x, y, width, height, right, bottom } = frame.getBoundingClientRect();
  if (!width || !height || x < -0.5 || y < -0.5 || right > innerWidth + 0.5 || bottom > innerHeight + 0.5) return null;
  for (let parent = frame.parentElement; parent; parent = parent.parentElement) {
    const style = getComputedStyle(parent);
    const rect = parent.getBoundingClientRect();
    const top = rect.top + parent.clientTop, left = rect.left + parent.clientLeft;
    if (style.overflowY !== 'visible' && (y < top - 0.5 || bottom > top + parent.clientHeight + 0.5)) return null;
    if (style.overflowX !== 'visible' && (x < left - 0.5 || right > left + parent.clientWidth + 0.5)) return null;
  }
  return { x, y, width, height, beside: !!frame.closest('.is-beside'), scale: document.querySelector('.hqw-scale').textContent };
}
