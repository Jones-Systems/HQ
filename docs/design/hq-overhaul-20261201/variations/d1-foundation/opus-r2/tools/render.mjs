// Serial headless-Chromium renderer over the DevTools protocol (Node >= 22, built-in WebSocket; no packages).
// Usage: node tools/render.mjs <jobs.json> <profile-dir>
// jobs.json: [{ "url": "index.html?screen=...", "out": "renders/x.png", "w": 1440, "h": 900,
//               "media": [{"name": "prefers-reduced-motion", "value": "reduce"}] }]
// "media" goes to Emulation.setEmulatedMedia, which in Chromium also switches on forced-colours rendering when
// forced-colors is "active" (system colours replace author colours), not only the media query.
import { spawn } from 'node:child_process';
import { readFileSync, writeFileSync, existsSync, mkdirSync, unlinkSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { pathToFileURL } from 'node:url';

const [jobsPath, profile] = process.argv.slice(2);
const base = process.cwd();
const jobs = JSON.parse(readFileSync(jobsPath, 'utf8'));
mkdirSync(profile, { recursive: true });
if (existsSync(resolve(profile, 'DevToolsActivePort'))) unlinkSync(resolve(profile, 'DevToolsActivePort')); /* stale port from a previous run */
const chrome = spawn('chromium', ['--headless=new', '--disable-gpu', '--hide-scrollbars', '--no-first-run', '--no-default-browser-check',
  `--user-data-dir=${profile}`, '--remote-debugging-port=0', 'about:blank'], { stdio: 'ignore' });
const portFile = resolve(profile, 'DevToolsActivePort');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
for (let i = 0; i < 100 && !existsSync(portFile); i++) await sleep(100);
const [port, path] = readFileSync(portFile, 'utf8').trim().split('\n');
const ws = new WebSocket(`ws://127.0.0.1:${port}${path}`);
await new Promise((r) => ws.addEventListener('open', r, { once: true }));
let id = 0; const pending = new Map(); const listeners = [];
ws.addEventListener('message', (ev) => {
  const m = JSON.parse(ev.data);
  if (m.id && pending.has(m.id)) { const { res, rej } = pending.get(m.id); pending.delete(m.id); m.error ? rej(new Error(JSON.stringify(m.error))) : res(m.result); }
  else listeners.forEach((f) => f(m));
});
const send = (method, params = {}, sessionId) => new Promise((res, rej) => { const i = ++id; pending.set(i, { res, rej }); ws.send(JSON.stringify({ id: i, method, params, sessionId })); });
const waitEvent = (name, sessionId, timeout = 15000) => new Promise((res) => {
  const f = (m) => { if (m.method === name && m.sessionId === sessionId) { listeners.splice(listeners.indexOf(f), 1); res(m); } };
  listeners.push(f); setTimeout(() => res(null), timeout);
});
try {
  for (const job of jobs) {
    const { targetId } = await send('Target.createTarget', { url: 'about:blank' });
    const { sessionId } = await send('Target.attachToTarget', { targetId, flatten: true });
    await send('Page.enable', {}, sessionId);
    await send('Emulation.setDeviceMetricsOverride', { width: job.w, height: job.h, deviceScaleFactor: job.scale || 1, mobile: false }, sessionId);
    await send('Emulation.setEmulatedMedia', { features: job.media || [] }, sessionId);
    const [file, query] = job.url.split('?');
    const url = pathToFileURL(resolve(base, file)).href + (query ? '?' + query : '');
    const loaded = waitEvent('Page.loadEventFired', sessionId);
    await send('Page.navigate', { url }, sessionId);
    await loaded;
    for (let i = 0; i < 50; i++) {
      const r = await send('Runtime.evaluate', { expression: 'window.__ready === true || !!document.querySelector(".compose img")', returnByValue: true }, sessionId);
      if (r.result.value) break; await sleep(100);
    }
    await sleep(job.settle ?? 450);
    const shot = await send('Page.captureScreenshot', { format: 'png', clip: { x: 0, y: 0, width: job.w, height: job.h, scale: 1 }, captureBeyondViewport: false }, sessionId);
    const out = resolve(base, job.out); mkdirSync(dirname(out), { recursive: true });
    writeFileSync(out, Buffer.from(shot.data, 'base64'));
    await send('Target.closeTarget', { targetId });
    console.log('ok', job.out);
  }
} finally { ws.close(); chrome.kill(); }
