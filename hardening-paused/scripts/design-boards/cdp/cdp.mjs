// Minimal CDP driver: static loopback server + headless Chrome.
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync, readFileSync, existsSync } from 'node:fs';
import { join, extname } from 'node:path';
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml' };
export async function serve(root) {
  const server = createServer(async (req, res) => {
    const path = new URL(req.url, 'http://x').pathname;
    try {
      const body = await readFile(join(root, path === '/' ? 'index.html' : path));
      res.writeHead(200, { 'content-type': TYPES[extname(path === '/' ? 'a.html' : path)] ?? 'application/octet-stream' }); res.end(body);
    } catch { res.writeHead(404); res.end(); }
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  return { url: `http://127.0.0.1:${server.address().port}/`, close: () => server.close() };
}
export async function chrome({ width = 1500, height = 950 } = {}) {
  const dir = mkdtempSync('/dev/shm/hqdb-chrome-');
  const child = spawn('/usr/bin/google-chrome', ['--headless=new', '--no-sandbox', '--disable-gpu', '--no-first-run', '--no-proxy-server',
    `--user-data-dir=${dir}`, '--remote-debugging-port=0', `--window-size=${width},${height}`, 'about:blank'], { stdio: 'ignore' });
  const file = join(dir, 'DevToolsActivePort');
  for (let i = 0; i < 200 && !existsSync(file); i++) await new Promise((r) => setTimeout(r, 50));
  await new Promise((r) => setTimeout(r, 200));
  const port = readFileSync(file, 'utf8').split('\n')[0];
  const targets = await (await fetch(`http://127.0.0.1:${port}/json`)).json();
  const ws = new WebSocket(targets.find((t) => t.type === 'page').webSocketDebuggerUrl);
  await new Promise((r) => { ws.onopen = r; });
  let id = 0; const pending = new Map(); const events = [];
  ws.onmessage = (m) => { const d = JSON.parse(m.data); if (d.id) { pending.get(d.id)?.(d); pending.delete(d.id); } else events.push(d); };
  const send = (method, params = {}) => new Promise((resolve, reject) => { const n = ++id; pending.set(n, (d) => d.error ? reject(new Error(method + ': ' + d.error.message)) : resolve(d.result)); ws.send(JSON.stringify({ id: n, method, params })); });
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  await send('Page.enable'); await send('Runtime.enable');
  const evaluate = async (expression) => { const r = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true }); if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description ?? r.exceptionDetails.text); return r.result.value; };
  const mouse = (type, x, y, extra = {}) => send('Input.dispatchMouseEvent', { type, x, y, button: 'left', buttons: type === 'mouseReleased' ? 0 : 1, clickCount: 1, ...extra });
  const key = (type, k, code, vk, text) => send('Input.dispatchKeyEvent', { type, key: k, code, windowsVirtualKeyCode: vk, ...(text ? { text } : {}) });
  return { send, evaluate, sleep, mouse, key, events,
    async click(x, y) { await mouse('mouseMoved', x, y, { button: 'none', buttons: 0 }); await mouse('mousePressed', x, y); await sleep(40); await mouse('mouseReleased', x, y); await sleep(60); },
    async type(text) { await send('Input.insertText', { text }); },
    async shot(path) { const { data } = await send('Page.captureScreenshot'); (await import('node:fs')).writeFileSync(path, Buffer.from(data, 'base64')); },
    async waitFor(expression, ms = 8000) { const end = Date.now() + ms; while (Date.now() < end) { const v = await evaluate(expression); if (v) return v; await sleep(50); } throw new Error('timeout: ' + expression); },
    async close() { ws.close(); child.kill(); await new Promise((r) => child.once('exit', r)); await sleep(200); rmSync(dir, { recursive: true, force: true, maxRetries: 5 }); } };
}
export const center = (sel) => `(() => { const e = ${sel}; const b = e.getBoundingClientRect(); return { x: b.x + b.width / 2, y: b.y + b.height / 2, w: b.width, h: b.height }; })()`;
