#!/usr/bin/env node
// Serial headless renders for Fine Grain r3. One Chromium, driven over the DevTools protocol so a render can turn on
// forced-colours emulation (Emulation.setEmulatedMedia, forced-colors: active), which applies the forced palette in
// Blink rather than only matching the media query. Usage, from this directory:
//   node render.mjs                      every job
//   node render.mjs social-week board    only jobs whose screen is listed
// Needs Node 22+ (global WebSocket) and `chromium` on PATH. Writes renders/*.png. No network.
import { spawn } from 'node:child_process';
import { mkdirSync, writeFileSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const WIDE = ['social-week', 'work-week', 'schedule', 'month-landing', 'stale', 'unconfirmed', 'board', 'detail',
  'recurrence-unsupported', 'decision-drag', 'decision-view', 'decision-settle', 'keyboard', 'states',
  'tray-drag', 'refused-midnight', 'plan-day'];
const NARROW = ['social-week', 'work-week', 'schedule', 'stale', 'board', 'detail', 'plan-day'];
/* r3: narrow-sheet answer B (full height + status strip) with an unconfirmed save and a conflict pending, and the board. */
const jobsR3 = [];
for (const s of ['schedule', 'stale', 'detail']) for (const t of ['light', 'dark']) jobsR3.push({ name: `${s}-b-narrow-${t}`, q: `screen=${s}&theme=${t}&narrow=1&sheets=b&state=pending`, w: 760, h: 560 });
for (const s of ['schedule', 'stale']) jobsR3.push({ name: `${s}-pending-narrow-light`, q: `screen=${s}&theme=light&narrow=1&sheets=a&state=pending`, w: 760, h: 560 });
for (const t of ['light', 'dark']) jobsR3.push({ name: `narrow-sheets-board-${t}`, q: `screen=narrow-sheets&theme=${t}`, w: 1440, h: 900 });
const jobs = [];
for (const s of WIDE) for (const t of ['light', 'dark']) jobs.push({ name: `${s}-${t}`, q: `screen=${s}&theme=${t}`, w: 1440, h: 900 });
for (const s of NARROW) for (const t of ['light', 'dark']) jobs.push({ name: `${s}-narrow-${t}`, q: `screen=${s}&theme=${t}&narrow=1`, w: 760, h: 560 });
jobs.push({ name: 'social-week-dark-slate', q: 'screen=social-week&theme=dark&palette=slate', w: 1440, h: 900 });
jobs.push({ name: 'board-dark-sage', q: 'screen=board&theme=dark&palette=sage', w: 1440, h: 900 });
jobs.push(...jobsR3);
for (const t of ['light', 'dark']) jobs.push({ name: `forced-colours-${t}`, q: `screen=forced&theme=${t}`, w: 1440, h: 900, forced: true });
jobs.push({ name: 'forced-colours-narrow-dark', q: 'screen=forced&theme=dark&narrow=1', w: 760, h: 560, forced: true });

const wanted = process.argv.slice(2);
const todo = wanted.length ? jobs.filter((j) => wanted.some((w) => j.name === w || j.q.startsWith(`screen=${w}&`))) : jobs;
mkdirSync(join(HERE, 'renders'), { recursive: true });

const port = 9300 + Math.floor(Math.random() * 400);
const profile = mkdtempSync(join(tmpdir(), 'fg-r3-'));
const chrome = spawn('chromium', ['--headless=new', '--disable-gpu', '--hide-scrollbars', '--force-device-scale-factor=1',
  '--no-first-run', '--no-default-browser-check', `--user-data-dir=${profile}`, `--remote-debugging-port=${port}`, 'about:blank'],
{ stdio: 'ignore' });

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function target() {
  for (let i = 0; i < 60; i += 1) {
    try { const list = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json(); const p = list.find((t) => t.type === 'page'); if (p) return p.webSocketDebuggerUrl; } catch { /* starting */ }
    await sleep(250);
  }
  throw new Error('Chromium did not start');
}
const ws = new WebSocket(await target());
await new Promise((r) => ws.addEventListener('open', r, { once: true }));
let seq = 0; const waiting = new Map(); const events = [];
ws.addEventListener('message', (m) => { const d = JSON.parse(m.data); if (d.id && waiting.has(d.id)) { waiting.get(d.id)(d); waiting.delete(d.id); } else if (d.method) events.push(d); });
const send = (method, params = {}) => new Promise((resolve, reject) => { const id = ++seq; waiting.set(id, (d) => (d.error ? reject(new Error(`${method}: ${d.error.message}`)) : resolve(d.result))); ws.send(JSON.stringify({ id, method, params })); });
await send('Page.enable');
let ok = 0; const failed = [];
for (const j of todo) {
  try {
    await send('Emulation.setDeviceMetricsOverride', { width: j.w, height: j.h, deviceScaleFactor: 1, mobile: false });
    await send('Emulation.setEmulatedMedia', { features: [{ name: 'forced-colors', value: j.forced ? 'active' : 'none' }, { name: 'prefers-color-scheme', value: j.q.includes('theme=dark') ? 'dark' : 'light' }] });
    events.length = 0;
    await send('Page.navigate', { url: `file://${HERE}/index.html?${j.q}` });
    for (let i = 0; i < 80 && !events.some((e) => e.method === 'Page.loadEventFired'); i += 1) await sleep(50);
    await sleep(j.q.includes('narrow-sheets') ? 1500 : 450);
    const zc = process.env.ZOOM ? process.env.ZOOM.split(',').map(Number) : null; // ZOOM=x,y,w,h,scale: a close-up for checking, written to ZOOM_OUT
    const shot = await send('Page.captureScreenshot', { format: 'png', clip: zc ? { x: zc[0], y: zc[1], width: zc[2], height: zc[3], scale: zc[4] } : { x: 0, y: 0, width: j.w, height: j.h, scale: 1 } });
    writeFileSync(zc ? process.env.ZOOM_OUT : join(HERE, 'renders', `${j.name}.png`), Buffer.from(shot.data, 'base64'));
    ok += 1;
  } catch (e) { failed.push(`${j.name}: ${e.message}`); }
}
ws.close(); chrome.kill();
console.log(`rendered ${ok} of ${todo.length}; failed: ${failed.length ? failed.join('; ') : 'none'}`);
process.exit(failed.length ? 1 : 0);
