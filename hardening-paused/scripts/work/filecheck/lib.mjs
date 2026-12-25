import { createServer } from '/home/user/hq-wt/work/node_modules/vite/dist/node/index.js';
import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync, chownSync } from 'node:fs';
const profileDir = () => { const d = mkdtempSync('/dev/shm/work-filecheck/profile-'); chownSync(d, 65534, 65534); return d; };
const W = '/home/user/hq-wt/work', here = '/tmp/claude-0/s/438329747010/scratchpad/work/filecheck';
/** transform: { 'path suffix': (code) => code } applied before the TypeScript step, so no repository file is edited. */
export async function open(transform = {}, name = 'base') {
  const vite = await createServer({ configFile: false, root: here, cacheDir: here + '/cache-' + name, logLevel: 'error', esbuild: { jsx: 'automatic' },
    server: { host: '127.0.0.1', port: 0, hmr: false, watch: null, fs: { allow: [W, here] } },
    resolve: { alias: [ { find: /^@social\/(.*)/, replacement: W + '/modules/social/$1' }, { find: /^(react|react-dom)(\/.*)?$/, replacement: W + '/node_modules/$1$2' }, { find: /^@hq\/(ui|contracts)(\/.*)?$/, replacement: W + '/node_modules/@hq/$1$2' } ] },
    plugins: [{ name: 'variant', enforce: 'pre', transform(code, id) { for (const [suffix, fn] of Object.entries(transform)) if (id.split('?')[0].endsWith(suffix)) { const out = fn(code); if (out === code) throw new Error('variant did not apply to ' + suffix); return out; } } }] });
  await vite.listen(); const base = 'http://127.0.0.1:' + vite.httpServer.address().port + '/';
  const profile = profileDir();
  const chrome = spawn('setpriv', ['--reuid=65534','--regid=65534','--clear-groups','env','HOME=/dev/shm/work-filecheck','google-chrome','--headless=new', '--no-sandbox', '--no-proxy-server', '--disable-gpu', '--no-first-run', '--window-size=1440,1000', '--user-data-dir=' + profile, '--remote-debugging-port=0', '--remote-debugging-address=127.0.0.1', 'about:blank'], { stdio: ['ignore', 'ignore', 'pipe'] });
  const ws0 = await new Promise(r => chrome.stderr.on('data', d => { const m = /listening on (ws:\S+)/.exec(d); if (m) r(m[1]); }));
  const page = (await (await fetch('http://' + new URL(ws0).host + '/json/list')).json()).find(t => t.type === 'page');
  const ws = new WebSocket(page.webSocketDebuggerUrl); await new Promise(r => ws.addEventListener('open', r));
  let id = 0; const wait = new Map(), errors = [];
  ws.addEventListener('message', ({ data }) => { const m = JSON.parse(data); if (m.id) wait.get(m.id)(m.result ?? m.error); else if (m.method === 'Runtime.exceptionThrown') errors.push(m.params.exceptionDetails.exception?.description?.split('\n')[0]); });
  const send = (method, params = {}) => new Promise(r => { wait.set(++id, r); ws.send(JSON.stringify({ id, method, params })); });
  const ev = async e => { const r = await send('Runtime.evaluate', { expression: e, returnByValue: true, awaitPromise: true }); if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description ?? 'eval'); return r.result?.value; };
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  await send('Runtime.enable'); await send('Page.enable');
  const go = async (query, sel) => { await send('Page.navigate', { url: base + '?' + query }); for (let i = 0; i < 200; i++) { await sleep(100); if (await ev(`location.search.includes(${JSON.stringify(query)}) && !!document.querySelector(${JSON.stringify(sel)})`).catch(() => false)) { await sleep(400); return; } } throw new Error('page did not show ' + sel + ' ' + errors.join('; ')); };
  const VK = { Enter: 13, ArrowLeft: 37, ArrowUp: 38, ArrowRight: 39, ArrowDown: 40, ' ': 32 };
  const down = (key, { repeat = false, mods = 0 } = {}) => { const t = key.length === 1 && !(mods & 1) ? key : key === 'Enter' ? '\r' : undefined; return send('Input.dispatchKeyEvent', { type: t ? 'keyDown' : 'rawKeyDown', key, code: key.length === 1 ? 'Key' + key.toUpperCase() : key, windowsVirtualKeyCode: VK[key] ?? key.toUpperCase().charCodeAt(0), autoRepeat: repeat, modifiers: mods, ...(t ? { text: t, unmodifiedText: t } : {}) }); };
  const up = (key, mods = 0) => send('Input.dispatchKeyEvent', { type: 'keyUp', key, windowsVirtualKeyCode: VK[key] ?? key.toUpperCase().charCodeAt(0), modifiers: mods });
  /** Hold a key the way an operating system does: 500 ms, then a repeat each 33 ms. */
  const hold = async (key, repeats, { mods = 0, delay = 500 } = {}) => { await down(key, { mods }); await sleep(delay); for (let i = 0; i < repeats; i++) { await down(key, { mods, repeat: true }); await sleep(33); } await up(key, mods); await sleep(400); };
  const close = async () => { ws.close(); chrome.kill(); await new Promise(r => chrome.once('exit', r)); await vite.close(); rmSync(profile, { recursive: true, force: true }); };
  return { go, ev, send, down, up, hold, sleep, errors, close };
}
