'use strict';

const { app, BrowserWindow, ipcMain } = require('electron');
const fs = require('node:fs/promises');
const path = require('node:path');
const assert = require('node:assert/strict');
const { fixtureReporter } = require('./native-diagnostics.cjs');
const report = fixtureReporter(__dirname, 'main');
const context = require('../tools/updater/bootstrap.cjs').getContext();
const { createTransaction } = require('../tools/updater/transaction.cjs');

// A real HQ session keeps running after health; this fixture exits right after it. Like a real caller it first
// lets its own launch's transaction commit (the retained helper holds the installation gate to do so), and it
// treats a busy gate as retryable. Both stay bounded inside the watchdog; no updater gate is bypassed.
async function settled(deadline) {
  const engine = createTransaction();
  for (;;) {
    const journal = await engine.read(context.record);
    if (!journal || ['committed', 'restored'].includes(journal.state)) return;
    if (Date.now() >= deadline) throw new Error('Synthetic launch transaction did not settle');
    await new Promise(resolve => setTimeout(resolve, 200));
  }
}
async function retryingBusyGate(operation, deadline) {
  for (;;) {
    try { return await operation(); } catch (error) {
      if (error?.code !== 'busy' || error.refusal?.guard !== 'installation-gate-owner' || Date.now() >= deadline) throw error;
      await new Promise(resolve => setTimeout(resolve, 200));
    }
  }
}

async function main() {
  report('entered');
  assert.equal(context?.record.synthetic, true);
  assert.equal(app.commandLine.hasSwitch('use-mock-keychain'), true);
  assert.equal(context.record.bundleId, 'org.jones-systems.hq.updater-test');
  assert.equal(app.getName(), 'HQ Updater Test');
  assert.equal(app.getPath('userData'), context.record.userData);
  assert.equal(app.getPath('sessionData'), context.record.sessionData);
  assert.equal(process.versions.electron, context.installed.electronVersion);
  const controlFile = path.join(context.record.stateRoot, 'smoke-control.json');
  let control = { mode: 'healthy' };
  try { control = JSON.parse(await fs.readFile(controlFile, 'utf8')); await fs.unlink(controlFile); }
  catch (error) { if (error.code !== 'ENOENT') throw error; }
  if (control.mode === 'fail-health') {
    report('failed-health');
    await fs.writeFile(path.join(context.record.userData, 'post-open-synthetic-write.txt'), 'preserve after failed health');
    app.exit(23);
    return;
  }
  if (!app.isReady()) app.disableHardwareAcceleration();
  await app.whenReady();
  assert.equal(await context.markMainReady(), false);
  report('main-ready');
  const window = new BrowserWindow({ show: false, webPreferences: { preload: path.join(__dirname, 'native-preload.cjs'), contextIsolation: true, sandbox: true, nodeIntegration: false } });
  let acknowledge;
  const mounted = new Promise(resolve => { acknowledge = resolve; });
  ipcMain.handle('hq-synthetic-shell-mounted', async event => {
    try {
      assert.equal(event.sender, window.webContents);
      assert.equal(event.senderFrame, window.webContents.mainFrame);
      report('renderer-ready');
      const healthy = await context.markRendererReady();
      assert.equal(healthy, true);
      report('healthy');
      acknowledge();
    } catch (error) { report('renderer-error', error); throw error; }
  });
  await window.loadFile(path.join(__dirname, 'native-shell.html'));
  await mounted;
  const deadline = Date.now() + 15000;
  await settled(deadline);
  if (control.mode === 'schedule') await retryingBusyGate(() => context.schedule(control.candidate), deadline);
  await fs.writeFile(path.join(context.record.userData, 'synthetic-preserved.txt'), 'same profile across updates');
  await fs.writeFile(path.join(context.record.stateRoot, `smoke-${context.installed.buildSequence}.json`), JSON.stringify({ installed: context.installed, appName: app.getName(), userData: app.getPath('userData'), sessionData: app.getPath('sessionData'), mode: control.mode, healthy: true }));
  await new Promise(resolve => setTimeout(resolve, 750));
  ipcMain.removeHandler('hq-synthetic-shell-mounted');
  await context.dispose();
  window.destroy();
  app.exit(0);
}

const watchdog = setTimeout(() => { report('watchdog'); app.exit(24); }, 25000);
watchdog.unref();
main().catch(error => {
  report('error', error);
  app.exit(2);
});
