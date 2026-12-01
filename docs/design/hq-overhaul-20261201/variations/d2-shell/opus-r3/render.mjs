// Serial renderer for the Quiet Frame r2 prototype. One headless Chromium, one tab, driven over the DevTools
// protocol with Node's built-in WebSocket, so forced colours can be emulated for real (Emulation.setEmulatedMedia
// with forced-colors: active), which the plain --screenshot flag cannot do.
// Usage: node render.mjs jobs.json   where jobs.json is [{ "out": "renders/x.png", "query": "screen=x&theme=light",
//        "w": 1440, "h": 900, "forced": "dark" | "light" | undefined }]
import { spawn } from 'node:child_process';
import { readFileSync, writeFileSync, mkdtempSync } from 'node:fs';
import { join, dirname, resolve } from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const jobs = JSON.parse(readFileSync(process.argv[2], 'utf8'));
const port = 9400 + Math.floor(Math.random() * 400);
const profile = mkdtempSync(join(process.env.RENDER_TMP || tmpdir(), 'qf-r2-'));
const chrome = spawn('chromium', ['--headless=new', '--disable-gpu', '--hide-scrollbars', '--no-first-run',
  '--allow-file-access-from-files', `--remote-debugging-port=${port}`, `--user-data-dir=${profile}`, 'about:blank'],
  { stdio: 'ignore' });

const sleep = ms => new Promise(r => setTimeout(r, ms));
async function json(path) {
  for (let i = 0; i < 80; i++) {
    try { const r = await fetch(`http://127.0.0.1:${port}${path}`); if (r.ok) return r.json(); } catch {}
    await sleep(150);
  }
  throw new Error('chromium did not start');
}
const targets = await json('/json/list');
const page = targets.find(t => t.type === 'page');
const ws = new WebSocket(page.webSocketDebuggerUrl);
await new Promise(r => ws.addEventListener('open', r, { once: true }));
let seq = 0; const pending = new Map(); const waiters = [];
ws.addEventListener('message', ev => {
  const m = JSON.parse(ev.data);
  if (m.id && pending.has(m.id)) { const p = pending.get(m.id); pending.delete(m.id); m.error ? p.rej(new Error(m.error.message)) : p.res(m.result); }
  else if (m.method) {
    if (m.method === 'Runtime.exceptionThrown') console.error('JS:', m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text);
    if (m.method === 'Log.entryAdded' && m.params.entry.level !== 'verbose') console.error('LOG:', m.params.entry.text);
    for (const w of waiters.splice(0)) w(m);
  }
});
const send = (method, params = {}) => new Promise((res, rej) => { const id = ++seq; pending.set(id, { res, rej }); ws.send(JSON.stringify({ id, method, params })); });
const loaded = () => new Promise(r => { const check = m => m.method === 'Page.loadEventFired' ? r() : waiters.push(check); waiters.push(check); });

await send('Page.enable');
await send('Runtime.enable');
await send('Log.enable');
for (const job of jobs) {
  const w = job.w || 1440, h = job.h || 900;
  await send('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 1, mobile: false });
  const features = [{ name: 'prefers-reduced-motion', value: 'reduce' }];
  if (job.forced) features.push({ name: 'forced-colors', value: 'active' }, { name: 'prefers-color-scheme', value: job.forced });
  else features.push({ name: 'forced-colors', value: 'none' });
  await send('Emulation.setEmulatedMedia', { media: 'screen', features });
  const url = `file://${resolve(here, 'index.html')}?${job.query}&render=1`;
  const done = loaded();
  await send('Page.navigate', { url });
  await done;
  await sleep(job.wait || 350);
  const shot = await send('Page.captureScreenshot', { format: 'png', clip: { x: 0, y: 0, width: w, height: h, scale: 1 } });
  writeFileSync(resolve(here, job.out), Buffer.from(shot.data, 'base64'));
  process.stdout.write(`${job.out}\n`);
}
ws.close();
chrome.kill();
