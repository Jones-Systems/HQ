import assert from 'node:assert/strict';
import { lstat, mkdir, readFile, stat, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { BUSY, NAV, keyEvents } from '../../../tools/dev-preview/config.mjs';
import { createLauncher, startDisplay } from '../../../tools/dev-preview/launch.mjs';
import { findInPage, mountedInPage, pageStateInPage, settleInPage } from '../../../tools/dev-preview/page.mjs';
import { desktopMain, desktopRenderer, electronBinary } from '../../../tools/dev-preview/prereq.mjs';
import { connect, isolatedEnvironment, until } from '../runtime.mjs';
import { identity, sha256 } from './fixture.mjs';

// Share the acceptance runtime's detached groups and CDP socket ownership.
// Retain the connection for real pointer drags and keyboard input across steps.
export async function desktop({ repo, runtime, size, theme, evidence, report, signal, plannerOrigin }) {
  for (const dir of ['tmp', 'home', 'config', 'cache', 'profile']) {
    await mkdir(join(runtime.root, dir), { mode: 0o700 });
  }
  const env = isolatedEnvironment(runtime.root, { PATH: process.env.PATH, LANG: 'en_US.UTF-8', TZ: 'UTC' });
  const profile = env.HQ_USER_DATA_DIR;
  const profileIdentity = await identity(profile);
  const config = join(profile, 'service-config.json');
  if (plannerOrigin !== undefined) {
    assert.match(plannerOrigin, /^http:\/\/127\.0\.0\.1:\d+$/);
    await writeFile(config, JSON.stringify({ work: plannerOrigin }), { flag: 'wx', mode: 0o600 });
  }
  async function checkProfile() {
    assert.equal(await identity(profile), profileIdentity);
    if (plannerOrigin === undefined) await assert.rejects(stat(config), { code: 'ENOENT' });
    else {
      assert.ok((await lstat(config)).isFile());
      assert.ok(await readFile(config, 'utf8') === JSON.stringify({ work: plannerOrigin }), 'Unexpected service configuration');
      await assert.rejects(lstat(join(profile, 'jones-code', 'profiles.json')), { code: 'ENOENT' });
    }
  }
  const wrapped = createLauncher(runtime, repo, env);
  const renderer = pathToFileURL(desktopRenderer(repo)).href;
  await startDisplay(wrapped, env, size);
  let child, cdp;

  async function probe(fn, arg) {
    signal.throwIfAborted();
    const result = await cdp.send('Runtime.evaluate', {
      expression: '(' + fn.toString() + ')(' + JSON.stringify(arg) + ')',
      returnByValue: true, awaitPromise: true,
    });
    const error = result.exceptionDetails;
    if (error) throw new Error(error.exception?.description ?? error.text);
    return result.result.value;
  }

  const wait = (label, fn, arg) => until(() => probe(fn, arg), label, 12_000);
  const visible = (selector, text) => wait(text || selector, spec => {
    const elements = [...document.querySelectorAll(spec.selector)];
    return elements.some(el => el.getClientRects().length && getComputedStyle(el).visibility === 'visible'
      && (!spec.text || el.innerText?.replace(/\s+/g, ' ').trim() === spec.text));
  }, { selector, text });
  async function settle() {
    const state = await probe(settleInPage, { busy: BUSY, timeout: 5000 });
    assert(state.fonts && state.animationsDone, 'Fonts and finite animations must settle');
    assert.deepEqual(state.pending, [], 'Unexpected busy UI');
  }

  async function isolated() {
    await checkProfile();
    assert.deepEqual(await probe(() => ({
      renderer: location.href.split('#')[0],
      node: typeof window.process !== 'undefined' || typeof window.require !== 'undefined',
      csp: Boolean(document.querySelector('meta[http-equiv="Content-Security-Policy"]')?.content),
      services: Boolean(window.hqServices?.design && window.hqServices?.studio),
      remoteResources: performance.getEntriesByType('resource').filter(e => /^https?:/.test(e.name)).length,
      sample: Boolean(document.querySelector('[data-hqd-sample]')),
    })), { renderer, node: false, csp: true, services: true, remoteResources: 0, sample: false });
    const state = await probe(pageStateInPage, { current: NAV.current });
    assert(state.electron && state.reducedMotion);
    assert.equal(state.theme, theme);
    assert.equal(state.scheme, theme);
    assert.deepEqual(state.viewport, size);
    return state;
  }

  async function launch() {
    signal.throwIfAborted();
    assert(!child, 'Close the previous app before restart');
    await checkProfile();
    const started = performance.now();
    child = wrapped(electronBinary(repo), [desktopMain(repo), '--remote-debugging-address=127.0.0.1',
      '--remote-debugging-port=0', '--user-data-dir=' + profile], { stdio: ['ignore', 'ignore', 'pipe'] });
    let buffer = '', endpoint;
    child.stderr.on('data', data => {
      buffer = (buffer + data).slice(-8192);
      endpoint ??= /DevTools listening on (ws:\/\/[^\s]+)\s/.exec(buffer)?.[1];
    });
    const browser = new URL(await until(() => {
      signal.throwIfAborted();
      if (child.launchError) throw child.launchError;
      if (child.exitCode !== null || child.signalCode) throw new Error('Electron exited before CDP was ready');
      return endpoint;
    }, 'Electron CDP endpoint'));
    assert(browser.protocol === 'ws:' && browser.hostname === '127.0.0.1' && browser.port);
    const page = await until(async () => {
      const res = await fetch('http://' + browser.host + '/json/list', {
        redirect: 'error', signal: AbortSignal.any([signal, AbortSignal.timeout(3000)]),
      });
      assert(res.ok);
      return (await res.json()).find(t => t.type === 'page' && t.url.split('#')[0] === renderer);
    }, 'built HQ renderer');
    assert.equal(new URL(page.webSocketDebuggerUrl).origin, browser.origin);
    const handshake = AbortSignal.any([signal, AbortSignal.timeout(10_000)]);
    handshake.throwIfAborted();
    cdp = await Promise.race([connect(page.webSocketDebuggerUrl, runtime), new Promise((_, reject) => {
      handshake.addEventListener('abort', () => reject(handshake.reason), { once: true });
    })]);
    await wait('HQ shell', mountedInPage, { mounted: NAV.mounted });
    await cdp.send('Emulation.setDeviceMetricsOverride', { ...size, deviceScaleFactor: 1, mobile: false });
    await cdp.send('Emulation.setEmulatedMedia', { features: [
      { name: 'prefers-reduced-motion', value: 'reduce' }, { name: 'prefers-color-scheme', value: theme },
    ] });
    await wait('theme applied', t => document.documentElement.dataset.theme === t, theme);
    await settle();
    const state = await isolated();
    const origin = await probe(() => performance.timeOrigin);
    assert(!report.launches.some(record => record.origin === origin), 'Expected a new renderer');
    report.launches.push({ origin, ...state, ms: Math.round(performance.now() - started) });
  }

  async function stop() {
    await isolated();
    await cdp.send('Browser.close').catch(error => {
      if (error.message !== 'CDP connection closed') throw error;
    });
    await until(() => child.exitCode !== null || child.signalCode !== null, 'graceful Electron exit', 15_000);
    assert.equal(child.signalCode, null);
    assert.equal(child.exitCode, 0);
    report.launches.at(-1).exitCode = child.exitCode;
    cdp.close();
    await runtime.stop(child);
    child = cdp = undefined;
  }

  async function shot(name, { reveal, failure = false } = {}) {
    if (!cdp) return;
    if (!failure) {
      if (reveal) {
        const target = await probe(findInPage, { selector: reveal, act: true });
        assert.equal(target.count, 1, 'Expected one screenshot subject for ' + name);
      }
      await settle();
      await isolated();
    }
    const bytes = Buffer.from((await cdp.send('Page.captureScreenshot', { format: 'png' })).data, 'base64');
    const filename = String(report.shots.length + 1).padStart(2, '0') + '-' + name + '.png';
    await evidence.write(filename, bytes);
    const dimensions = { width: bytes.readUInt32BE(16), height: bytes.readUInt32BE(20) };
    report.shots.push({ filename, dimensions, sha256: sha256(bytes), bytes: bytes.length });
    if (!failure) assert.deepEqual(dimensions, size);
  }

  async function pointer(type, { x, y }, buttons = 0, clickCount = 0) {
    signal.throwIfAborted();
    assert(x > 0 && y > 0 && x < size.width && y < size.height, 'Gesture outside viewport');
    await cdp.send('Input.dispatchMouseEvent', {
      type, x, y, button: buttons || clickCount ? 'left' : 'none', buttons, clickCount,
    });
  }
  async function tap(point, count = 1) {
    await pointer('mouseMoved', point);
    for (let n = 1; n <= count; n++) {
      await pointer('mousePressed', point, 1, n);
      await pointer('mouseReleased', point, 0, n);
    }
  }
  async function click(selector, text) {
    let found;
    const point = await until(async () => {
      found = await probe(findInPage, { selector, text, act: true });
      assert(found.count <= 1, 'Ambiguous target ' + (text ?? selector));
      if (!found.hit || found.disabled) return false;
      // A hover or a finishing layout can move an adjacent button under
      // the pointer. Recheck the hit before pressing, never replay a click.
      await pointer('mouseMoved', found);
      const target = await probe(findInPage, { selector, text, act: true });
      return target.count === 1 && target.hit && !target.disabled && target.name === found.name
        && target.x === found.x && target.y === found.y && target;
    }, 'enabled and uncovered ' + (text ?? selector), 12_000).catch(error => {
      throw new Error(error.message + ' ' + JSON.stringify(found), { cause: error });
    });
    await pointer('mousePressed', point, 1, 1);
    await pointer('mouseReleased', point, 0, 1);
  }
  async function drag(point, dx, dy, kind) {
    await pointer('mouseMoved', point);
    await pointer('mousePressed', point, 1, 1);
    for (let i = 1; i <= 8; i++) {
      await pointer('mouseMoved', { x: point.x + dx * i / 8, y: point.y + dy * i / 8 }, 1);
    }
    if (kind === 'visual-edit') await visible('.hqw-edit-source');
    else if (kind === 'hotspot') await visible('.hq-canvas-hotspot-controls fieldset:disabled');
    else await wait(kind + ' gesture', expected => document.querySelector('.hq-canvas')?.dataset.gesture === expected, kind);
    await pointer('mouseReleased', { x: point.x + dx, y: point.y + dy }, 0, 1);
  }
  async function press(key, whileHeld) {
    signal.throwIfAborted();
    const [down, up] = keyEvents(key);
    await cdp.send('Input.dispatchKeyEvent', down);
    try {
      if (whileHeld) await whileHeld();
    } finally {
      await cdp.send('Input.dispatchKeyEvent', up);
    }
  }
  async function type(selector, value, key) {
    await wait('editor focused with selected contents ' + selector, sel => {
      const el = document.querySelector(sel);
      return el && el === document.activeElement && el.selectionStart === 0 && el.selectionEnd === el.value.length;
    }, selector);
    await cdp.send('Input.insertText', { text: value });
    assert.equal(await probe(sel => document.querySelector(sel)?.value, selector), value);
    if (key) await press(key);
  }
  function recordImage(observation) {
    report.decoded.push({ step: report.steps.at(-1).name, ...observation });
  }
  return { probe, wait, visible, settle, launch, stop, shot, click, tap, drag, press, type, recordImage };
}
