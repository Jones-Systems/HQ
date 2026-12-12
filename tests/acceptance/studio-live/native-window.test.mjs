import assert from 'node:assert/strict';
import { PassThrough } from 'node:stream';
import test from 'node:test';
import { completedOutcome, ownedGuest, sizes, verifyContent, verifyPlacement } from './native-checks.mjs';
import { nativeWindow } from './native-window.mjs';

const wide = { x: 344.5, y: 167, width: 983, height: 691 };
const narrow = { x: 162.5, y: 167, width: 499, height: 351 };

function sample(size, box) {
  const { width, height } = size;
  return {
    bounds: { x: 20, y: 40, width, height: height + 32 }, content: { x: 20, y: 72, width, height },
    root: { x: 0, y: 0, width, height }, workArea: { x: 0, y: 30, width: 1920, height: 997 },
    rootVisible: true, visible: true, hidden: false, minimized: false, zoom: 1,
    guest: { id: 2, visible: true, backgroundThrottling: true, bounds: { ...box, x: Math.round(box.x) } },
  };
}

test('a fitted renderer box can still overrun real native content by 48 right and 70 below', () => {
  const clipped = sample({ width: 1280, height: 788 }, wide);
  assert.throws(() => verifyContent(clipped, sizes[1440]), /content size/);
  assert.throws(() => verifyPlacement(clipped, wide), /outside native content/);
  for (const [size, box] of [[sizes[760], narrow], [sizes[1440], wide]]) {
    const state = sample(size, box);
    verifyContent(state, size);
    verifyPlacement(state, box);
    state.guest.bounds.x++;
    assert.throws(() => verifyPlacement(state, box), /disagrees/);
    state.guest.visible = false;
    assert.throws(() => verifyPlacement(state, box), /hidden/);
  }
});

test('a duplicate URL cannot stand in for the exact attached, isolated CDP target', () => {
  const url = 'http://127.0.0.1:1234/';
  const guest = {
    mainFrame: { url }, getURL: () => url, getOSProcessId: () => 3,
    isCrashed: () => false, isDestroyed: () => false, isLoadingMainFrame: () => false,
    session: { isPersistent: () => false, getPreloads: () => [], getPreloadScripts: () => [] },
  };
  class WebContentsView { webContents = guest; }
  const view = new WebContentsView();
  const shell = { session: {}, getOSProcessId: () => 2 };
  const window = { contentView: { children: [view] }, webContents: shell };
  const electron = { WebContentsView, session: { defaultSession: shell.session },
    webContents: { fromDevToolsTargetId: id => id === 'ours' ? guest : { ...guest } } };
  assert.equal(ownedGuest(electron, window, 'ours', url), view);
  assert.throws(() => ownedGuest(electron, window, 'other', url), /CDP target/);
  assert.throws(() => ownedGuest(electron, window, 'ours', url, new WebContentsView()), /view changed/);
  assert.throws(() => ownedGuest(electron, window, 'ours', url + 'walks'), /guest page/);
  guest.session = shell.session;
  assert.throws(() => ownedGuest(electron, window, 'ours', url), /isolated/);
});

function driver(diagnostic, locked) {
  const report = { mode: diagnostic ? 'occlusion-diagnostic-only' : 'native-acceptance' };
  const site = { origin: 'http://127.0.0.1:1234', requests: [{ path: '/' }], verify() {} };
  const observer = nativeWindow(report, site, diagnostic);
  const actions = [];
  function launch(pid) {
    const stdin = new PassThrough(), stdout = new PassThrough();
    let size, adjusted = false;
    stdin.on('data', bytes => {
      const request = JSON.parse(bytes.toString());
      actions.push(request.action);
      if (request.width) size = sizes[request.width];
      const state = sample(size, size.width === 760 ? narrow : wide);
      Object.assign(state, { pid, focused: !locked, idleState: locked ? 'locked' : 'active', lockObserved: locked });
      if (!request.targetId) delete state.guest;
      else state.guest.backgroundThrottling = !adjusted;
      if (request.action === 'diagnose') adjusted = true;
      stdout.write('studio-live ' + JSON.stringify({ state }) + '\n');
    });
    observer.bind({ pid, stdin, stdout }, 'shell');
    return observer.resize(sizes[1440]);
  }
  return { actions, report, observer, launch };
}

test('locked acceptance refuses even a visible document and never requests a diagnostic', async () => {
  const { actions, observer, launch } = driver(false, true);
  await launch(1);
  await assert.rejects(observer.frame('guest', '/', wide, 'visible'), /unlocked/);
  assert.deepEqual(actions, ['launch', 'frame']);
});

test('the opt-in intervention refuses a visible fixture or an unlocked session', async () => {
  for (const [locked, visibility] of [[true, 'visible'], [false, 'hidden']]) {
    const { actions, observer, launch } = driver(true, locked);
    await launch(1);
    await assert.rejects(observer.frame('guest', '/', wide, visibility), /initially hidden/);
    assert.ok(!actions.includes('diagnose'));
  }
});

test('only ordinary acceptance can pass after both native sizes, return and restart', async () => {
  for (const diagnostic of [false, true]) {
    const { actions, report, observer, launch } = driver(diagnostic, diagnostic);
    await launch(1);
    await observer.frame('guest', '/', wide, diagnostic ? 'hidden' : 'visible');
    await observer.resize(sizes[760]);
    await observer.frame('guest', '/walks', narrow, 'visible');
    await observer.resize(sizes[1440]);
    await observer.frame('guest', '/walks', wide, 'visible');
    await observer.empty();
    assert.throws(() => completedOutcome(report), /restart/);
    await launch(2);
    await observer.empty();
    assert.equal(actions.filter(action => action === 'diagnose').length, Number(diagnostic));
    assert.equal(completedOutcome(report), diagnostic ? 'diagnostic-only' : 'passed');
    report.mode = 'native-acceptance';
    report.native[0].lockObserved = true;
    assert.throws(() => completedOutcome(report), /cannot qualify/);
  }
});
