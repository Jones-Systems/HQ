import { app, BrowserWindow } from 'electron';
import { createServer } from 'node:http';
const dist = process.env.PROBE_DIST;
app.setPath('userData', process.env.HQ_USER_DATA_DIR);
const { createPreviewHost } = await import(`file://${dist}/preview/host.js`);
const { createMainWindow } = await import(`file://${dist}/contents-factory.js`);
const held = new Set();
const page = body => `<!doctype html><html><head><title>t</title>${body}`;
const server = createServer((req, res) => {
  const path = new URL(req.url, 'http://x').pathname;
  if (path === '/hang') { held.add(res); return; }
  res.setHeader('content-type', 'text/html');
  if (path === '/image') return res.end(page('</head><body><h1>Ready</h1><img src="/hang"></body></html>'));
  if (path === '/redirect') return res.end(page('<script>location.replace("/plain")</script></head><body>one</body></html>'));
  if (path === '/late-redirect') return res.end(page('</head><body>one<script>setTimeout(()=>{location.href="/plain"},0)</script></body></html>'));
  res.end(page('</head><body><h1>Plain</h1></body></html>'));
});
await new Promise(r => server.listen(0, '127.0.0.1', r));
const base = `http://127.0.0.1:${server.address().port}`;
app.whenReady().then(main).catch(e => { console.log('PROBE error', e); app.exit(1); });
async function main() {
const window = createMainWindow();
const host = createPreviewHost({ window: () => window, putBlob: async () => true });
const viewport = { w: 800, h: 600, dpr: 1 };
const LIMIT = 25_000;
async function timed(name, promise, limit = LIMIT) {
  const t = performance.now(); let timer;
  const r = await Promise.race([promise.then(v => v.ok ? `ok route=${v.value?.route}` : `refused ${v.kind}/${v.reason}`), new Promise(res => { timer = setTimeout(() => res('NO ANSWER'), limit); })]);
  clearTimeout(timer); console.log(`PROBE ${name}: ${r} after ${(performance.now() - t).toFixed(0)} ms`); return r;
}
const open = (path, id) => host.call('open', { versionId: id, url: base + path, viewport, label: id });
let r = await open('/plain', 'plain'); console.log('PROBE plain open', JSON.stringify(r).slice(0, 160));
const id = r.ok && r.value.sessionId;
if (id) {
  await timed('navigate /plain#hash', host.call('navigate', { sessionId: id, route: '/plain#hash' }), 5000);
  await timed('navigate /redirect', host.call('navigate', { sessionId: id, route: '/redirect' }), 5000);
  await timed('navigate /image (hanging image)', host.call('navigate', { sessionId: id, route: '/image' }));
}
await timed('close all', host.closeAll().then(() => ({ ok: true })), 5000);
await timed('open /redirect', open('/redirect', 'redirect'), 5000);
await timed('open /late-redirect', open('/late-redirect', 'late'), 5000);
const opening = open('/image', 'image');
await timed('open /image (hanging image)', opening);
await timed('deactivate during that open', host.call('deactivate', {}), 5000);
await timed('that open after deactivate', opening, 5000);
for (const res of held) res.destroy();
app.exit(0);
}
