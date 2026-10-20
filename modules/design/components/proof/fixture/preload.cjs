// Replica of apps/desktop/electron/preload.cts at fa244847 (reference/preload.cts), minus the
// type-only @hq/contracts import. The port surface is identical: platform and the Electron version.
const { contextBridge } = require('electron');

const desktop = Object.freeze({
  platform: 'desktop',
  versions: Object.freeze({ electron: process.versions.electron ?? null }),
});
contextBridge.exposeInMainWorld('hqDesktop', desktop);
