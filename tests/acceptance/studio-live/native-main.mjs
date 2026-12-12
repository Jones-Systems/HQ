// Test entry point for the unpackaged app. Only the spawning runner's inherited
// pipes carry size and observation requests. Nothing is exposed to web content.
import assert from 'node:assert/strict';
import { readFileSync, realpathSync, statSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { createInterface } from 'node:readline';
import { pathToFileURL } from 'node:url';
import { app, BrowserWindow, powerMonitor, screen, session, webContents, WebContentsView } from 'electron';
import { OWNER_FILE, scratchDir } from '../../../tools/dev-preview/files.mjs';
import { desktopRenderer } from '../../../tools/dev-preview/prereq.mjs';
import { fragment, route } from './fixture.mjs';
import { inside, ownedGuest, requireOcclusion, sizes, verifyContent, verifyPlacement } from './native-checks.mjs';

const repo = join(import.meta.dirname, '../../..');
const profile = process.env.HQ_USER_DATA_DIR;
const root = dirname(profile);
const renderer = pathToFileURL(desktopRenderer(repo)).href;
assert.ok(process.platform === 'darwin' && !app.isPackaged && process.cwd() === repo);
assert.deepEqual(Object.keys(process.env).filter(key => key.startsWith('HQ_')), ['HQ_USER_DATA_DIR']);
assert.equal(dirname(root), scratchDir(repo));
assert.equal(profile, join(root, 'profile'));
assert.equal(realpathSync(profile), profile);
assert.equal(JSON.parse(readFileSync(join(root, OWNER_FILE), 'utf8')).pid, process.ppid);
for (const path of [root, profile]) {
  const info = statSync(path);
  assert.ok(info.isDirectory() && info.uid === process.getuid() && !(info.mode & 0o077));
}

await import('../../../apps/desktop/dist-electron/main.js');
let lockObserved = false;
app.whenReady().then(() => {
  lockObserved = powerMonitor.getSystemIdleState(1) === 'locked';
  powerMonitor.on('lock-screen', () => { lockObserved = true; });
});

let owner, shell, launch, view, guest, size, adjusted = false;
function observe(request) {
  const { action } = request;
  assert.ok(app.getPath('userData') === profile && !globalThis.__hqPreviewQualification);
  const windows = BrowserWindow.getAllWindows();
  assert.equal(windows.length, 1, 'Expected one HQ window');
  if (!owner) {
    assert.equal(action, 'launch');
    assert.match(request.origin, /^http:\/\/127\.0\.0\.1:\d{1,5}$/);
    assert.equal(new URL(request.origin).origin, request.origin);
    assert.equal(typeof request.diagnostic, 'boolean');
    launch = request;
    owner = windows[0];
    shell = owner.webContents;
    assert.equal(owner.contentView.children.length, 0);
  } else {
    assert.ok(['resize', 'frame', 'diagnose', 'empty'].includes(action));
  }
  assert.ok(windows[0] === owner && !owner.isDestroyed() && owner.webContents === shell
    && webContents.fromDevToolsTargetId(launch.shellTarget) === shell, 'HQ window or renderer changed');
  assert.ok(!shell.isDestroyed() && !shell.isCrashed() && shell.session === session.defaultSession
    && shell.getURL().split('#')[0] === renderer && shell.getBackgroundThrottling(),
  'Expected the built HQ renderer with normal throttling');

  if (action === 'launch' || action === 'resize') {
    assert.ok(Object.hasOwn(sizes, request.width));
    size = sizes[request.width];
    owner.setContentSize(size.width, size.height, false);
    const bounds = owner.getBounds();
    if (!inside(bounds, screen.getDisplayMatching(bounds).workArea)) owner.center();
  }
  const idleState = powerMonitor.getSystemIdleState(1);
  if (idleState === 'locked') lockObserved = true;
  const bounds = owner.getBounds();
  const state = {
    pid: process.pid, windowId: owner.id, shellId: shell.id, shellTarget: launch.shellTarget, shellPid: shell.getOSProcessId(),
    bounds, content: owner.getContentBounds(), workArea: screen.getDisplayMatching(bounds).workArea,
    root: owner.contentView.getBounds(), rootVisible: owner.contentView.getVisible(), zoom: shell.getZoomFactor(),
    hidden: app.isHidden(), visible: owner.isVisible(), minimized: owner.isMinimized(), focused: owner.isFocused(),
    idleState, lockObserved,
  };
  if (action === 'empty') {
    assert.equal(owner.contentView.children.length, 0, 'Live guest still attached');
    assert.ok(!guest || guest.isDestroyed(), 'Live guest still exists');
  }
  if (action === 'frame' || action === 'diagnose') {
    const { targetId, path } = request;
    assert.match(targetId, /^[0-9a-f]{32}$/i);
    assert.ok(['/', '/walks', route, route + fragment].includes(path));
    view = ownedGuest({ WebContentsView, webContents, session }, owner, targetId, launch.origin + path, view);
    guest ??= view.webContents;
    assert.ok(view.webContents === guest, 'Guest WebContents changed');
    state.guest = {
      targetId, id: guest.id, pid: guest.getOSProcessId(), path, visible: view.getVisible(),
      bounds: view.getBounds(), backgroundThrottling: guest.getBackgroundThrottling(),
    };
    assert.equal(state.guest.backgroundThrottling, !adjusted);
    if (adjusted) assert.equal(idleState, 'locked', 'Diagnostic session unlocked');
    if (action === 'diagnose') {
      assert.ok(launch.diagnostic && !adjusted && path === '/' && guest.getTitle() === 'Along the water · Tide Almanac');
      verifyContent(state, size);
      verifyPlacement(state, request.box);
      requireOcclusion(state, request.visibility);
      guest.setBackgroundThrottling(false);
      adjusted = true;
      assert.ok(!guest.getBackgroundThrottling() && shell.getBackgroundThrottling());
    }
  }
  return state;
}

const input = createInterface({ input: process.stdin });
input.on('line', line => {
  try {
    assert.ok(line.length <= 2048);
    process.stdout.write('studio-live ' + JSON.stringify({ state: observe(JSON.parse(line)) }) + '\n');
  } catch (error) {
    input.close();
    process.stdout.write('studio-live ' + JSON.stringify({ error: error.message.slice(0, 400) }) + '\n');
  }
});
