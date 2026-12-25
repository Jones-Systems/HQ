import { app } from 'electron';
import { createServer } from 'node:http';
const dist = process.env.PROBE_DIST;
app.setPath('userData', process.env.HQ_USER_DATA_DIR);
const { createPreviewHost } = await import(`file://${dist}/preview/host.js`);
const { createMainWindow } = await import(`file://${dist}/contents-factory.js`);
const held = new Set(); const log = [];
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');
const page = body => `<!doctype html><html><head><title>t</title>${body}`;
const server = createServer((req, res) => {
  const url = new URL(req.url, 'http://x'), path = url.pathname;
  const seen = `${path}${url.search}`; res.on('close', () => { if (!res.writableEnded) log.push(`aborted ${seen}`); });
  if (path === '/hang') { held.add(res); return; }
  if (path === '/slow.png') { setTimeout(() => { res.setHeader('content-type', 'image/png'); res.end(PNG); }, Number(url.searchParams.get('ms'))); return; }
  if (path === '/slowdata') { setTimeout(() => res.end('data'), Number(url.searchParams.get('ms'))); return; }
  if (path === '/events') { res.setHeader('content-type', 'text/event-stream'); res.write('data: hi\n\n'); const t = setInterval(() => res.write('data: tick\n\n'), 500); res.on('close', () => clearInterval(t)); return; }
  res.setHeader('content-type', 'text/html');
  if (path === '/slowdoc') { setTimeout(() => res.end(page('</head><body><h1>Slow doc</h1></body></html>')), Number(url.searchParams.get('ms'))); return; }
  if (path === '/stream') { res.write(page('</head><body><h1>Start</h1>')); setTimeout(() => res.end('<p id="rest">rest</p></body></html>'), Number(url.searchParams.get('ms'))); return; }
  if (path === '/image') return res.end(page('</head><body><h1>Ready</h1><img src="/hang"></body></html>'));
  if (path === '/headscript') return res.end(page('<script src="/hang"></script></head><body><h1>Ready</h1></body></html>'));
  if (path === '/slowimage') return res.end(page('</head><body><h1>Ready</h1><img id="s" src="/slow.png?ms=' + url.searchParams.get('ms') + '"></body></html>'));
  if (path === '/busy') return res.end(page(`</head><body><h1>Ready</h1><img src="/hang"><img id="s" src="/slow.png?ms=${url.searchParams.get('ms')}"><script>
    window.r={ticks:0}; fetch('/slowdata?ms=${url.searchParams.get('ms')}').then(x=>x.text()).then(x=>r.fetch='ok '+x,e=>r.fetch='failed '+e.message);
    const es=new EventSource('/events'); es.onmessage=()=>r.ticks++; es.onerror=()=>r.es='error '+es.readyState;
    document.getElementById('s').addEventListener('error',()=>r.img='error'); document.getElementById('s').addEventListener('load',()=>r.img='loaded'); addEventListener('load',()=>r.load=true);</script></body></html>`));
  res.end(page('</head><body><h1>Plain</h1></body></html>'));
});
await new Promise(r => server.listen(0, '127.0.0.1', r));
const base = `http://127.0.0.1:${server.address().port}`;
const viewport = { w: 800, h: 600, dpr: 1 }, sleep = ms => new Promise(r => setTimeout(r, ms));
app.whenReady().then(main).catch(e => { console.log('PROBE error', e); process.exit(1); });
async function main() {
  const window = createMainWindow(); const host = createPreviewHost({ window: () => window, putBlob: async () => true });
  const open = path => host.call('open', { versionId: 'v', url: base + path, viewport, label: 'v' });
  const view = () => window.contentView.children.at(-1).webContents;
  const show = v => v === 'NO ANSWER' ? v : v.ok ? `ok ${v.value?.route ?? ''}` : `${v.kind}/${v.reason}`;
  async function timed(name, promise, limit) { const t = performance.now(); const r = await Promise.race([promise, sleep(limit).then(() => 'NO ANSWER')]); console.log(`PROBE ${name}: ${show(r)} after ${(performance.now() - t).toFixed(0)} ms`); return r; }
  const LONG = Number(process.env.PROBE_LIMIT ?? 12000);
  for (const path of (process.env.PROBE_PATHS ?? '/plain,/slowdoc?ms=8000,/slowimage?ms=6000,/image,/headscript,/stream?ms=8000').split(',')) { const r = await timed(`open ${path}`, open(path), LONG); if (r.ok) { const g = (await host.call('place', { sessionId: r.value.sessionId, rect: { x: 0, y: 0, width: 800, height: 600 }, visible: true })).value ?? r.value; const c = await timed(`  capture ${path}`, host.call('capture', { sessionId: g.sessionId, expectedGeneration: g.generation }), 8000); if (process.env.PROBE_AFTER && path !== '/plain') { await sleep(2000); console.log('PROBE   later', JSON.stringify(await Promise.race([view().mainFrame.executeJavaScript('({ready:document.readyState, rest:!!document.getElementById("rest"), images:[...document.images].map(i=>[i.complete,i.naturalWidth])})'), sleep(2000).then(() => 'no answer')]))); } } await host.closeAll(); }
  // A link inside an already open page, not a route of the host.
  const r = await open('/plain'); const id = r.value.sessionId; await timed('place', host.call('place', { sessionId: id, rect: { x: 0, y: 0, width: 400, height: 300 }, visible: true }), 5000);
  view().mainFrame.executeJavaScript(`location.href='/image'`).catch(() => {});
  await sleep(4500); await timed('status 4.5 s after a link to /image', host.call('status', { sessionId: id }), 2000); const s = await timed('status again', host.call('status', { sessionId: id }), 2000);
  if (s.ok) { await timed('mode', host.call('mode', { sessionId: id, generation: s.value.generation, mode: 'pick' }), 6000); await timed('capture', host.call('capture', { sessionId: id, expectedGeneration: s.value.generation }), 9000); }
  await host.closeAll();
  if (process.env.PROBE_BUSY) {
    const b = await timed('open /busy', open('/busy?ms=9000'), 30000); if (b.ok) { await sleep(Number(process.env.PROBE_BUSY)); console.log('PROBE busy page state', JSON.stringify(await Promise.race([view().mainFrame.executeJavaScript('({...r, ready:document.readyState, img2:document.getElementById("s").complete, w:document.getElementById("s").naturalWidth})'), sleep(3000).then(() => 'no answer')]))); }
    await host.closeAll();
  }
  console.log('PROBE server saw', JSON.stringify(log)); for (const x of held) x.destroy(); process.exit(0);
}
