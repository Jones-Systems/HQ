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
  if (path === '/meta') return res.end(page('<meta http-equiv="refresh" content="0;url=/plain"></head><body>one</body></html>'));
  if (path === '/onload') return res.end(page('<script>addEventListener("load",()=>location.replace("/plain"))</script></head><body>one</body></html>'));
  if (path === '/later') return res.end(page('</head><body>one<script>setTimeout(()=>{location.href="/plain"},300)</script></body></html>'));
  res.end(page('</head><body><h1>Plain</h1></body></html>'));
});
await new Promise(r => server.listen(0, '127.0.0.1', r));
const base = `http://127.0.0.1:${server.address().port}`;
app.whenReady().then(main).catch(e => { console.log('PROBE error', e); app.exit(1); });
async function main() {
const window = createMainWindow();
const host = createPreviewHost({ window: () => window, putBlob: async () => true });
const viewport = { w: 800, h: 600, dpr: 1 };
for (const path of ['/late-redirect', '/meta', '/onload']) for (let i = 0; i < 60; i++) {
  const t = performance.now(), r = await host.call('open', { versionId: 'v', url: base + path, viewport, label: 'v' });
  (globalThis.tally ??= {})[path + ' ' + (r.ok ? 'ok' : r.kind + '/' + r.reason + (performance.now() - t > 2500 ? ' after 3 s' : ''))] = ((globalThis.tally)[path + ' ' + (r.ok ? 'ok' : r.kind + '/' + r.reason + (performance.now() - t > 2500 ? ' after 3 s' : ''))] ?? 0) + 1;
  await host.closeAll();
}
console.log('PROBE tally', JSON.stringify(globalThis.tally)); console.log('PROBE done'); process.exit(0);

const r = await host.call('open', { versionId: 'v', url: base + '/plain', viewport, label: 'v' });
for (const path of ['/late-redirect', '/meta', '/onload']) for (let i = 0; i < 3; i++) {
  const t = performance.now(), n = await host.call('navigate', { sessionId: r.value.sessionId, route: path });
  console.log(`PROBE navigate ${path}: ${n.ok ? 'ok ' + n.value.route : n.kind + '/' + n.reason} after ${(performance.now() - t).toFixed(0)} ms`);
}
console.log('PROBE stats', JSON.stringify(globalThis.__hqPreviewQualification.stats().traces.filter(x => x.error).slice(-4)));
console.log('PROBE done'); process.exit(0);
}
