import { app, BrowserWindow, session, ipcMain, dialog } from 'electron';
import { writeSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import type { BuildReceipt, InstallationRecord, PreparedCandidate, UpdateStatus } from '@hq/contracts/updates';
import { createUpdateHost, type UpdateHostOptions } from './updates/host.js';
import { createShellHealthGate, registerUpdateBridge, UPDATE_STATUS } from './update-bridge.js';
import { validateDevelopmentUrl } from './security.js';
import { createMainWindow } from './contents-factory.js';
import { createPreviewHost } from './preview/host.js';
import { CAPTURE_RECEIPTS_ENABLED, createCaptureReceiptPersister } from './capture-receipts.js';
import { createJonesHost } from './jones-code/host.js';
import { createSourceHost } from './sources/host.js';
import { createGenerationSourcesHost } from './sources/generation-host.js';

import { allowedSender, CHANNELS, createServices } from './services.js';
import { openServiceConfig } from './service-config.js';
import { wikiAdminIpcHandler } from './wiki-admin.js';
import { createWikiBridge, openEmittedWiki, wikiIpcHandler } from './wiki-host.js';
import { catalogPersistence, createCatalogHost } from './catalog-host.js';
import { createScreenFolderHost } from './screen-folders.js';
import { createSaveDialog } from './save-dialog.js';
import { createWorkExport } from './work-export.js';
import { createWorkLocal } from './work-local.js';
import { createProductionDesignHost } from './design-host-production.js';
import { createImportPickWiring } from './import-pick-wiring.js';
import { attachRendererRecovery, createCrashLog, registerCrashLogging } from './crash-handling.js';
import { createQuitGuard } from './quit-guard.js';

interface BootstrapContext {
  readonly record: InstallationRecord;
  readonly installed: BuildReceipt | null;
  readonly recovery: UpdateStatus['recovery'];
  readonly notInstalled: UpdateHostOptions['notInstalled'];
  markMainReady(): Promise<boolean>;
  markRendererReady(): Promise<boolean>;
  schedule(candidate: PreparedCandidate): Promise<void>;
  cancelScheduled(candidateId: string): Promise<void>;
  dispose(): Promise<void>;
}
const bootstrap: BootstrapContext | undefined = app.isPackaged
  ? createRequire(import.meta.url)('../../../tools/updater/bootstrap.cjs').getContext()
  : undefined;
if (app.isPackaged && !bootstrap) throw Error('HQ must start through its installation bootstrap.');
const updateListeners = new Set<(status: UpdateStatus) => void>();
const updateOptions = () => ({
  installed: bootstrap?.installed ?? null,
  record: bootstrap?.record ?? null,
  recovery: bootstrap?.recovery ?? null,
  notInstalled: bootstrap?.notInstalled ?? null,
  schedule: async (candidate: PreparedCandidate) => { if (!bootstrap) throw Error('Updates unavailable'); await bootstrap.schedule(candidate); },
  cancelScheduled: async (candidateId: string) => { if (!bootstrap) throw Error('Updates unavailable'); await bootstrap.cancelScheduled(candidateId); },
});
let updates = createUpdateHost({ ...updateOptions(), record: null });
let unsubscribeUpdates = updates.subscribe(status => { for (const listener of updateListeners) listener(status); });
const updatePort = {
  status: () => updates.status(),
  call: (route: unknown, params: unknown) => updates.call(route, params),
  subscribe: (listener: (status: UpdateStatus) => void) => { updateListeners.add(listener); return () => { updateListeners.delete(listener); }; },
};
const shellHealth = createShellHealthGate(async () => {
  if (!bootstrap) return;
  if (!await bootstrap.markRendererReady()) throw Error('HQ startup health is incomplete.');
  if (quit.shuttingDown) return;
  // First adoption changes the installation record from legacy to this build at health.
  unsubscribeUpdates();
  await updates.dispose();
  if (quit.shuttingDown) return;
  updates = createUpdateHost(updateOptions());
  unsubscribeUpdates = updates.subscribe(status => { for (const listener of updateListeners) listener(status); });
  updates.start();
  for (const listener of updateListeners) listener(updates.status());
}, Boolean(bootstrap));
let updateBridge: ReturnType<typeof registerUpdateBridge> | undefined;

// Explicit temporary userData is supported only in unpackaged qualification runs.
if (!app.isPackaged && process.env.HQ_USER_DATA_DIR) app.setPath('userData', process.env.HQ_USER_DATA_DIR);
const crashLog = createCrashLog(app.getPath('userData'));
registerCrashLogging(process, app, crashLog);
const ownsInstance = app.requestSingleInstanceLock();
if (!ownsInstance) app.quit();
const save = createSaveDialog(async request => {
  const result = await dialog.showSaveDialog({ defaultPath: request.defaultPath, filters: request.filters.map(filter => ({ name: filter.name, extensions: [...filter.extensions] })) });
  return result.canceled ? null : result.filePath ?? null;
});
// Imports are enabled; the native picker is bound to the main window and settles as canceled when it or the host closes.
const importPick = createImportPickWiring({ window: () => mainWindow, showOpenDialog: (window, options) => dialog.showOpenDialog(window, options) });
const design = createProductionDesignHost({ profileDir: () => app.getPath('userData'), save, pick: importPick });
const wiki = createWikiBridge(() => openEmittedWiki(app.getPath('userData')));
// Fixed markers on the synthetic runner's existing stderr pipe. Never await a diagnostic during quit.
const markShutdown = !app.isPackaged && process.env.HQ_USER_DATA_DIR && process.env.HQ_QUALIFY_SHUTDOWN === '1'
  ? (event: 'armed' | 'barrier-started' | 'domains-settled' | 'barrier-complete' | 'will-quit' | 'quit'
      | 'renderer-created' | 'renderer-gone' | 'renderer-destroyed') => {
    try { writeSync(2, `\nHQ-SHUTDOWN ${event}\n`); } catch { /* A closed diagnostic pipe cannot veto quit. */ }
  } : undefined;
if (markShutdown) {
  markShutdown('armed');
  app.once('will-quit', () => markShutdown('will-quit'));
  app.once('quit', () => markShutdown('quit'));
}
const builtUrl = new URL('../dist/index.html', import.meta.url).href;
let mainWindow: BrowserWindow | undefined;
const preview = createPreviewHost({ window: () => mainWindow, putBlob: async (bytes, expectedDigest) => (await design.call('blob.put', { bytes, expectedDigest })).ok, ...(CAPTURE_RECEIPTS_ENABLED ? { persistReceipt: createCaptureReceiptPersister(design.receiptBacking()) } : {}) });
const developmentUrl = validateDevelopmentUrl(process.env.HQ_DEV_SERVER_URL, app.isPackaged);
const quit = createQuitGuard({
  progress: markShutdown,
  window: () => mainWindow,
  closePreviews: () => preview.closeAll(),
  closeDesign: () => design.close(),
  closeWiki: () => wiki.close(),
  disposeUpdates: () => updates.dispose(),
  disconnect() {
    updateBridge?.dispose();
    unsubscribeUpdates();
    updateListeners.clear();
  },
  release: async () => { await bootstrap?.dispose(); },
  finish(failed) {
    if (failed) process.exitCode = 1;
    app.quit();
  },
});
if (ownsInstance) app.on('before-quit', quit.beforeQuit);

async function createWindow(): Promise<void> {
  if (quit.shuttingDown || mainWindow) return;
  const window = createMainWindow();
  mainWindow = window;
  quit.watch(window, () => { mainWindow = undefined; });
  if (markShutdown) {
    markShutdown('renderer-created');
    window.webContents.once('render-process-gone', () => markShutdown('renderer-gone'));
    window.webContents.once('destroyed', () => markShutdown('renderer-destroyed'));
  }
  window.webContents.on('did-start-loading', () => { void preview.closeAll(); });
  window.webContents.on('render-process-gone', () => { void preview.closeAll(); });
  attachRendererRecovery(window, crashLog, dialog);
  window.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  window.webContents.on('will-navigate', (event) => event.preventDefault());
  window.webContents.on('will-redirect', (event) => event.preventDefault());
  window.webContents.on('will-attach-webview', (event) => event.preventDefault());
  if (developmentUrl) await window.loadURL(developmentUrl);
  else await window.loadFile(fileURLToPath(new URL('../dist/index.html', import.meta.url)));
}

if (ownsInstance) app.whenReady().then(async () => {
  if (quit.shuttingDown) return;
  const config = await openServiceConfig(app.getPath('userData'));
  if (quit.shuttingDown) return;
  const services = createServices(config);
  const workLocal = createWorkLocal({ root: app.getPath('userData'), endpoint: () => config.get('work') });
  const catalog = createCatalogHost(catalogPersistence(app.getPath('userData')), async replacing => {
    const result = await dialog.showOpenDialog({ title: replacing ? 'Replace selected catalog directory' : 'Choose catalog directory', buttonLabel: replacing ? 'Replace directory' : 'Choose directory', properties: ['openDirectory'] });
    return result.canceled ? null : result.filePaths[0] ?? null;
  });
  const screenFolders = createScreenFolderHost(app.getPath('userData'), async () => {
    const result = await dialog.showOpenDialog({
      title: 'Add a screen folder', buttonLabel: 'Add folder', properties: ['openDirectory'],
      message: 'Choose a folder of PNGs or projects with .hq/screens or .hq/builds. HQ will check this folder for updates.',
    });
    return result.canceled ? null : result.filePaths[0] ?? null;
  });
  const jones = createJonesHost(app.getPath('userData'));
  const sources = createSourceHost({ userData: app.getPath('userData'), catalog, jones });
  const generationSources = createGenerationSourcesHost({ userData: app.getPath('userData') });
  const exportWork = createWorkExport(config, save);
  const authorized = (event: Electron.IpcMainInvokeEvent) => mainWindow !== undefined && allowedSender(event, mainWindow.webContents, builtUrl, developmentUrl);
  const handleDomain = (channel: string, listener: (event: Electron.IpcMainInvokeEvent, ...args: unknown[]) => unknown) => {
    ipcMain.handle(channel, async (event, ...args) => {
      if (!authorized(event) || !await shellHealth.wait() || !authorized(event)) return { ok: false, kind: 'unavailable' };
      return listener(event, ...args);
    });
  };
  updateBridge = registerUpdateBridge({ ipc: ipcMain, authorized, host: updatePort, health: shellHealth,
    send: status => {
      if (mainWindow && !mainWindow.isDestroyed() && !mainWindow.webContents.isDestroyed()) mainWindow.webContents.send(UPDATE_STATUS, status);
    },
  });
  handleDomain('hq:svc:preview', (event, route: unknown, params: unknown) => authorized(event) ? preview.call(route, params) : { ok: false, kind: 'unavailable' });
  handleDomain('hq:svc:sources', (event, route: unknown, params: unknown) => authorized(event) ? sources.call(route, params) : { ok: false, kind: 'unavailable' });
  handleDomain('hq:svc:generation-sources', (event, route: unknown, params: unknown) => authorized(event) ? generationSources.call(route, params) : { ok: false, kind: 'unavailable' });
  handleDomain('hq:svc:wiki-admin', wikiAdminIpcHandler(authorized, wiki, async kind => {
    const result = await dialog.showOpenDialog({ title: kind === 'profile' ? 'Import Wiki source profile' : 'Choose local bare Wiki repository', properties: kind === 'profile' ? ['openFile'] : ['openDirectory'], ...(kind === 'profile' ? { filters: [{ name: 'Source profile', extensions: ['json'] }] } : {}) });
    return result.canceled ? null : result.filePaths[0] ?? null;
  }));
  handleDomain(CHANNELS.wiki, wikiIpcHandler(authorized, wiki));
  handleDomain(CHANNELS.social, (event, route: unknown, params: unknown) => authorized(event) ? services.social(route, params) : { ok: false, kind: 'unavailable' });
  handleDomain(CHANNELS.work, (event, route: unknown, params: unknown) => authorized(event) ? (route === 'export' ? exportWork(params) : services.work(route, params)) : { ok: false, kind: 'unavailable' });
  handleDomain(CHANNELS.workLocal, (event, route: unknown, params: unknown) => authorized(event) ? workLocal.call(route, params) : { ok: false, kind: 'unavailable' });
  handleDomain(CHANNELS.design, async (event, route: unknown, params: unknown) => {
    if (!authorized(event) || typeof route !== 'string') return { ok: false, kind: 'unavailable' };
    if (route.startsWith('jonesCode.')) return jones.call(route, params);
    if (route.startsWith('catalog.') || route.startsWith('studio.')) {
      if (!await design.ready() || !authorized(event)) return { ok: false, kind: 'unavailable' };
      return route.startsWith('studio.') ? screenFolders.call(route, params) : catalog.call(route, params);
    }
    return design.call(route, params);
  });
  handleDomain(CHANNELS.config, (event, route: unknown, params: unknown) => {
    if (!authorized(event)) return { configured: false, policy: 'rejected', transport: null };
    if (route === 'set') return config.set(params);
    if (route === 'status') return config.status(params);
    return { configured: false, policy: 'rejected', transport: null };
  });
  session.defaultSession.setPermissionRequestHandler((_contents, _permission, callback) => callback(false));
  session.defaultSession.setPermissionCheckHandler(() => false);
  session.defaultSession.setDevicePermissionHandler(() => false);
  session.defaultSession.on('will-download', (event) => event.preventDefault());
  await bootstrap?.markMainReady();
  await createWindow();
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) void createWindow();
  });
}).catch(() => {
  if (quit.shuttingDown) return;
  console.error('HQ could not start.');
  app.exit(1);
});

// UI lifetime has no authority over independently running remote work.
app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});
