import { app, BrowserWindow } from 'electron';
import { createServer } from 'node:http';
const [mode, how] = process.env.PROBE_MODE.split(':');
app.setPath('userData', process.env.HQ_USER_DATA_DIR);
const dist = process.env.PROBE_DIST, start = performance.now(), say = text => console.log(`PROBE ${mode}:${how} ${text} at ${(performance.now() - start).toFixed(0)} ms`);
const { createPreviewHost } = await import(`file://${dist}/preview/host.js`);
const { createMainWindow } = await import(`file://${dist}/contents-factory.js`);
app.on('window-all-closed', () => {});
app.once('will-quit', () => say('will-quit')); app.once('quit', () => say('quit')); process.once('exit', () => say('exit'));
app.whenReady().then(async () => {
  const server = createServer((_q, res) => { res.setHeader('content-type', 'text/html'); res.end('<!doctype html><title>t</title><h1>Plain</h1>'); });
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  const window = mode === 'bare' ? new BrowserWindow({}) : createMainWindow();
  await window.loadURL('about:blank');
  if (mode === 'preview') {
    const host = createPreviewHost({ window: () => window, putBlob: async () => true });
    const r = await host.call('open', { versionId: 'v', url: `http://127.0.0.1:${server.address().port}/`, viewport: { w: 800, h: 600, dpr: 1 }, label: 'v' });
    say(`open ${r.ok}`); await host.closeAll(); say('closed previews');
  }
  server.closeAllConnections(); server.close();
  say(how); if (how === 'quit') { window.close(); setImmediate(() => app.quit()); } else if (how === 'exit') app.exit(0); else process.exit(0);
}).catch(e => { console.log('PROBE error', e); process.exit(2); });
