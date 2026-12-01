// Renders the forced-colours sheet with Chromium's forced-colours emulation over the DevTools protocol.
// Usage: node forced.mjs [light|dark]  ->  renders/forced-<scheme>.png
import { spawn } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
const here = path.dirname(fileURLToPath(import.meta.url));
const scheme = process.argv[2] || 'light';
const port = 9300 + Math.floor(Math.random() * 400);
const chrome = spawn('chromium', ['--headless=new', '--disable-gpu', '--hide-scrollbars', '--no-sandbox', `--remote-debugging-port=${port}`, '--window-size=1440,900', 'about:blank'], { stdio: 'ignore' });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let ws; let id = 0; const pending = new Map();
const send = (method, params = {}) => new Promise((res) => { const i = ++id; pending.set(i, res); ws.send(JSON.stringify({ id: i, method, params })); });
try {
  let targets;
  for (let k = 0; k < 50; k++) { try { targets = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json(); if (targets.length) break; } catch {} await sleep(150); }
  const page = targets.find((t) => t.type === 'page');
  ws = new WebSocket(page.webSocketDebuggerUrl);
  await new Promise((r) => ws.addEventListener('open', r));
  ws.addEventListener('message', (e) => { const m = JSON.parse(e.data); if (m.id && pending.has(m.id)) { pending.get(m.id)(m.result); pending.delete(m.id); } });
  await send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false });
  await send('Emulation.setEmulatedMedia', { features: [{ name: 'forced-colors', value: 'active' }, { name: 'prefers-color-scheme', value: scheme }] });
  await send('Page.enable');
  await send('Page.navigate', { url: `file://${here}/index.html?theme=${scheme}&palette=graphite&screen=forced` });
  await sleep(1500);
  const shot = await send('Page.captureScreenshot', { format: 'png', clip: { x: 0, y: 0, width: 1440, height: 900, scale: 1 } });
  writeFileSync(path.join(here, `renders/forced-${scheme}.png`), Buffer.from(shot.data, 'base64'));
  console.log(`rendered renders/forced-${scheme}.png`);
} finally { try { ws?.close(); } catch {} chrome.kill(); }
