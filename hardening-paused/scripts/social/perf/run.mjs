import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
const dir = mkdtempSync('/dev/shm/hq-chrome-');
const chrome = spawn('google-chrome', ['--headless=new', '--no-sandbox', '--disable-gpu', '--no-first-run', '--remote-debugging-port=0', '--remote-debugging-address=127.0.0.1', `--user-data-dir=${dir}`, 'about:blank'], { stdio: ['ignore', 'ignore', 'pipe'], detached: true });
const stop = () => { try { process.kill(-chrome.pid, 'SIGKILL'); } catch {} setTimeout(() => { rmSync(dir, { recursive: true, force: true }); process.exit(); }, 300); };
setTimeout(() => { console.log('timed out'); stop(); }, 60000);
const url = await new Promise((r) => { let b = ''; chrome.stderr.on('data', (d) => { b += d; const m = /ws:\/\/\S+/.exec(b); if (m) r(m[0]); }); });
const { port } = new URL(url);
const page = (await (await fetch(`http://127.0.0.1:${port}/json`)).json()).find((t) => t.type === 'page');
const ws = new WebSocket(page.webSocketDebuggerUrl); await new Promise((r) => ws.addEventListener('open', r));
let id = 0; const send = (method, params = {}) => new Promise((r) => { const n = ++id; const on = (e) => { const m = JSON.parse(e.data); if (m.id === n) { ws.removeEventListener('message', on); r(m.result); } }; ws.addEventListener('message', on); ws.send(JSON.stringify({ id: n, method, params })); });
await send('Page.enable'); await send('Page.navigate', { url: `file://${process.argv[2]}` });
for (;;) { await new Promise((r) => setTimeout(r, 500)); const v = (await send('Runtime.evaluate', { expression: "document.getElementById('out')?.textContent ?? ''" })).result.value; if (v) { console.log(v); break; } }
stop();
