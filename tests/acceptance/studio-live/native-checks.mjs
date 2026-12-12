import assert from 'node:assert/strict';

export const sizes = { 760: { width: 760, height: 560 }, 1440: { width: 1440, height: 900 } };

export function inside(inner, outer) {
  return inner.width > 0 && inner.height > 0 && inner.x >= outer.x && inner.y >= outer.y
    && inner.x + inner.width <= outer.x + outer.width && inner.y + inner.height <= outer.y + outer.height;
}

export function verifyContent(state, expected) {
  const { bounds, content, root, workArea } = state;
  assert.deepEqual({ width: content.width, height: content.height }, expected, 'Unexpected native content size');
  assert.deepEqual(root, { x: 0, y: 0, ...expected }, 'Unexpected native content view');
  assert.ok(inside(content, bounds) && inside(bounds, workArea), 'HQ must fit in the display work area');
  assert.ok(state.visible && !state.minimized && !state.hidden && state.rootVisible, 'HQ window is hidden');
  assert.equal(state.zoom, 1, 'Expected one content DIP per CSS pixel');
}

export function verifyPlacement(state, box) {
  const { guest, root } = state;
  assert.ok(guest.visible, 'Guest view hidden');
  assert.ok(inside(guest.bounds, root), 'Guest extends outside native content');
  for (const key of ['x', 'y', 'width', 'height']) {
    assert.equal(guest.bounds[key], Math.round(box[key]), 'Native guest disagrees with fitted frame ' + key);
  }
}

// A matching URL alone cannot identify the CDP page or prove attachment to HQ.
export function ownedGuest(electron, window, targetId, url, previous) {
  const children = window.contentView.children;
  assert.equal(children.length, 1, 'Expected exactly one attached guest');
  const [view] = children;
  assert.ok(view instanceof electron.WebContentsView && (!previous || view === previous), 'Guest view changed');
  const guest = view.webContents;
  assert.ok(guest !== window.webContents && electron.webContents.fromDevToolsTargetId(targetId) === guest,
    'The fixture CDP target must belong to the attached guest');
  assert.ok(!guest.isDestroyed() && !guest.isCrashed() && !guest.isLoadingMainFrame(), 'Guest is unavailable');
  assert.ok(guest.getOSProcessId() > 0 && guest.getOSProcessId() !== window.webContents.getOSProcessId());
  assert.ok(guest.getURL() === url && guest.mainFrame.url === url, 'Unexpected guest page');
  const session = guest.session;
  assert.ok(session !== window.webContents.session && session !== electron.session.defaultSession && !session.isPersistent()
    && !session.getPreloadScripts().length && !session.getPreloads().length, 'Expected isolated temporary guest session');
  return view;
}

export function requireVisibleSession(state) {
  assert.ok(!state.lockObserved && ['idle', 'active'].includes(state.idleState) && state.focused,
    'Native qualification requires an unlocked, focused HQ window');
  if (state.guest) assert.equal(state.guest.backgroundThrottling, true, 'Guest throttling changed during qualification');
}

export function requireOcclusion(state, visibility) {
  assert.ok(state.idleState === 'locked' && !state.focused && visibility === 'hidden' && state.guest.backgroundThrottling,
    'The diagnostic requires a locked session and an initially hidden fixture');
}

export function completedOutcome(report) {
  const launches = report.native.filter(sample => sample.action === 'launch');
  assert.equal(launches.length, 2, 'Expected a fresh observer on restart');
  assert.notEqual(launches[0].pid, launches[1].pid, 'Electron did not restart');
  const widths = new Set(report.native.filter(sample => sample.action === 'frame').map(sample => sample.content.width));
  assert.deepEqual(widths, new Set([760, 1440]), 'Missing a native guest width');
  if (report.mode === 'occlusion-diagnostic-only') {
    assert.ok(report.diagnosticAttempt, 'Missing diagnostic transition');
    return 'diagnostic-only';
  }
  assert.equal(report.mode, 'native-acceptance');
  assert.ok(!report.diagnosticAttempt && report.native.every(sample => !sample.lockObserved && sample.action !== 'diagnose'),
    'Locked or diagnostic run cannot qualify');
  return 'passed';
}
