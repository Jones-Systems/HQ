import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';
import { BUSY, NAV, keyEvents } from '../../../tools/dev-preview/config.mjs';
import { createLauncher, startDisplay } from '../../../tools/dev-preview/launch.mjs';
import { findInPage, mountedInPage, pageStateInPage, settleInPage } from '../../../tools/dev-preview/page.mjs';
import { desktopMain, desktopRenderer, electronBinary } from '../../../tools/dev-preview/prereq.mjs';
import { connect, until } from '../runtime.mjs';

const wide = { width: 1440, height: 900 };
const narrow = { width: 760, height: 560 };

// The preview session exposes clicks. Use its launcher with the acceptance CDP
// connection so a drag can hold the mouse down while we inspect the preview.
export async function launchDesktop({ repo, runtime, env, report, evidence, checkRunning, appendLog }) {
  const launch = createLauncher(runtime, repo, env);
  await startDisplay(launch, env, wide);
  checkRunning();
  const app = launch(electronBinary(repo), [
    desktopMain(repo), '--remote-debugging-address=127.0.0.1', '--remote-debugging-port=0',
    `--user-data-dir=${env.HQ_USER_DATA_DIR}`,
  ], { stdio: ['ignore', 'ignore', 'pipe'] });
  let startup = '';
  app.stderr.on('data', chunk => {
    appendLog(chunk);
    startup = (startup + chunk).slice(-8000);
  });
  const poll = (probe, label, timeout = 10_000) => until(() => {
    checkRunning();
    if (app.launchError || app.exitCode !== null || app.signalCode !== null) {
      throw Error(`Electron exited during ${label}: ${app.launchError ?? app.signalCode ?? app.exitCode}`);
    }
    return probe();
  }, label, timeout);
  const endpoint = await poll(() => /DevTools listening on (ws:\/\/127\.0\.0\.1:\d+\/[^\s]+)/.exec(startup)?.[1],
    'owned Electron debugger', 30_000);
  const host = new URL(endpoint).host;
  const renderer = pathToFileURL(desktopRenderer(repo)).href;
  const page = await poll(async () => {
    const response = await fetch(`http://${host}/json/list`, { redirect: 'error', signal: AbortSignal.timeout(3000) });
    const targets = await response.json();
    return targets.find(target => target.type === 'page' && target.url.split('#')[0] === renderer);
  }, 'built HQ renderer', 30_000);
  assert.equal(new URL(page.webSocketDebuggerUrl).origin, `ws://${host}`);
  const cdp = await connect(page.webSocketDebuggerUrl, runtime);
  const send = (method, params) => { checkRunning(); return cdp.send(method, params); };
  const read = (fn, arg) => {
    checkRunning();
    return cdp.evaluate(`(${fn})(${JSON.stringify(arg)})`);
  };
  const wait = (label, fn, arg) => poll(() => read(fn, arg), label);
  const settle = () => read(settleInPage, { busy: BUSY, timeout: 3000 });
  const size = async viewport => {
    await send('Emulation.setDeviceMetricsOverride', { ...viewport, deviceScaleFactor: 1, mobile: false });
    await wait('viewport ' + viewport.width, ({ width, height }) => innerWidth === width && innerHeight === height, viewport);
    await settle();
  };
  await poll(() => read(mountedInPage, { mounted: NAV.mounted }), 'HQ shell', 30_000);
  await send('Emulation.setEmulatedMedia', { features: [
    { name: 'prefers-reduced-motion', value: 'reduce' }, { name: 'prefers-color-scheme', value: 'light' },
  ] });
  await size(wide);
  report.shell = await read(pageStateInPage, { current: NAV.current });
  assert.ok(report.shell.electron && await read(() => typeof window.require === 'undefined' && typeof window.process === 'undefined'),
    'Expected the isolated native renderer');
  assert.equal(await read(() => location.href.split('#')[0]), renderer);

  async function target(selector, text, contains = false) {
    const spec = { selector, text, contains, act: true };
    let hit;
    try {
      return await poll(async () => {
        hit = await read(findInPage, spec);
        return hit.count === 1 && hit.hit && !hit.disabled && hit;
      }, `one enabled, unobscured target ${selector} ${text ?? ''}`);
    } catch (error) {
      throw Error(`${error.message}. Last hit test: ${JSON.stringify(hit)}`, { cause: error });
    }
  }
  const mouse = (type, { x, y }, buttons = 0) => send('Input.dispatchMouseEvent', {
    type, x, y, buttons, button: type === 'mouseMoved' && !buttons ? 'none' : 'left',
    clickCount: type === 'mouseMoved' ? 0 : 1,
  });
  async function click(...spec) {
    const point = await target(...spec);
    await mouse('mouseMoved', point);
    await mouse('mousePressed', point, 1);
    await mouse('mouseReleased', point);
  }
  async function key(name) {
    for (const event of keyEvents(name)) await send('Input.dispatchKeyEvent', event);
  }
  async function fill(selector, text) {
    await click(selector);
    await wait('focus in empty ' + selector, s => document.activeElement.matches(s) && document.activeElement.value === '', selector);
    await send('Input.insertText', { text });
    await wait('text entered in ' + selector, ([s, value]) => document.querySelector(s)?.value === value, [selector, text]);
  }
  async function drag(selector, edge, minutes, expectedRange, beforeRelease) {
    const { x, y } = await target(selector);
    const geometry = await read(s => {
      const grid = document.querySelector(s).closest('.hq-calendar-time-grid');
      const { top, bottom } = grid.querySelector('.hq-calendar-time-rows').getBoundingClientRect();
      const hour = grid.querySelector('.hq-calendar-time-hours > div').getBoundingClientRect().height;
      return { top, bottom, hour, height: innerHeight };
    }, selector);
    const end = y + minutes * geometry.hour / 60;
    // Avoid the shared grid's edge auto-scroll while checking a fixed time delta.
    assert.ok(y > geometry.top + 56 && end < geometry.bottom - 56 && end < geometry.height,
      'Drag outside the visible stable hours ' + JSON.stringify({ y, end, ...geometry }));
    await mouse('mouseMoved', { x, y });
    await mouse('mousePressed', { x, y }, 1);
    for (const fraction of [0.5, 1]) await mouse('mouseMoved', { x, y: y + (end - y) * fraction }, 1);
    const preview = await wait('calendar drag preview ' + expectedRange, ({ edge, expectedRange }) => {
      const marker = document.querySelector('.wv-time-grid .hq-calendar-time-preview--' + edge);
      return marker?.getAttribute('aria-label') === expectedRange && marker.closest('[data-time-day]').dataset.timeDay;
    }, { edge, expectedRange });
    beforeRelease(preview);
    await mouse('mouseReleased', { x, y: end });
    return { x, y, end, previewDay: preview, expectedRange };
  }
  async function capture(name, focus) {
    // Record any clipping or occlusion in the evidence, including on narrow screens.
    const anchor = focus && await read(findInPage, { selector: focus, act: true });
    const settled = await settle();
    const view = await read(pageStateInPage, { current: NAV.current });
    const bytes = Buffer.from((await send('Page.captureScreenshot', { format: 'png' })).data, 'base64');
    const file = `${name}-${view.viewport.width}.png`;
    await evidence.write(file, bytes);
    report.captures.push({ file, ...view, anchor, settled, bytes: bytes.length });
    if (focus) assert.equal(anchor.count, 1, 'Expected one screenshot anchor ' + focus);
    assert.equal(bytes.readUInt32BE(16), view.viewport.width);
    assert.equal(bytes.readUInt32BE(20), view.viewport.height);
  }
  async function pair(name, focus) {
    await capture(name, focus);
    await size(narrow);
    await capture(name, focus);
    await size(wide);
  }
  async function stop() {
    const exited = () => app.exitCode !== null || app.signalCode !== null;
    assert.ok(!exited(), 'Electron exited before cleanup');
    // On macOS closing the last window can leave the app running. runtime.close()
    // always reaps the owned process group, including after a CDP disconnect.
    try {
      await cdp.send('Browser.close');
    } catch (error) {
      report.closeDiagnostic = error.message;
    }
    try {
      await until(exited, 'Electron shutdown', 5000);
    } catch (error) {
      report.shutdownFallback = error.message;
      return;
    }
    assert.equal(app.exitCode, 0, 'Electron exited abnormally');
  }
  const diagnostics = () => read(() => ({
    text: document.body.innerText.slice(0, 4000),
    focus: document.activeElement?.outerHTML.slice(0, 300),
    alerts: [...document.querySelectorAll('[role=alert]')].map(node => node.innerText).slice(0, 8),
    events: [...document.querySelectorAll('[data-event-id]')].map(node => ({
      id: node.dataset.eventId, label: node.querySelector('button')?.getAttribute('aria-label'),
    })),
  }));
  return { click, key, fill, drag, pair, capture, wait, poll, read, settle, diagnostics, stop };
}
