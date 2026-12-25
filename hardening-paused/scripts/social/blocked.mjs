// With the proposed rule: can a proxy answer make the queue stick, and does replay repeat an effect?
import http from 'node:http'; import { spawn } from 'node:child_process'; import { mkdtempSync, rmSync } from 'node:fs';
const W = process.argv[2]; const dir = mkdtempSync('/dev/shm/hq-gw-');
const { installFakeDom } = await import(`${W}/tests/fake_dom.mjs`); installFakeDom();
let mode = 'pass', upstream; const seen = [];
const proxy = http.createServer((q, s) => { const c = []; q.on('data', d => c.push(d)); q.on('end', () => {
  const bad = () => { s.writeHead(502); s.end(); };
  if (mode === 'down' || (mode === 'block-writes' && q.method !== 'GET')) return bad();
  const u = http.request({ host: '127.0.0.1', port: upstream, method: q.method, path: q.url, headers: q.headers }, r => { const o = []; r.on('data', d => o.push(d)); r.on('end', () => {
    if (q.method !== 'GET') seen.push(`${q.method} ${q.url} ${r.statusCode}`);
    if (mode === 'lose' && q.method !== 'GET') { mode = 'pass'; return bad(); }
    s.writeHead(r.statusCode, r.headers); s.end(Buffer.concat(o)); }); }); u.end(Buffer.concat(c)); }); });
await new Promise(r => proxy.listen(0, '127.0.0.1', r)); const pport = proxy.address().port;
const child = spawn('python3', ['-m', 'planning', '--data', `${dir}/p.sqlite3`, '--port', '0', '--allowed-host', `127.0.0.1:${pport}`], { cwd: W, env: { ...process.env, PYTHONDONTWRITEBYTECODE: '1' }, stdio: ['ignore', 'pipe', 'ignore'] });
upstream = await new Promise(r => child.stdout.on('data', d => { const m = /:(\d+)\//.exec(d); if (m) r(+m[1]); }));
const real = globalThis.fetch; globalThis.fetch = (p, i) => real(`http://127.0.0.1:${pport}${p}`, i);
const st = await import(`${W}/public/js/state.js`); await st.load();
const create = (title) => st.mutate({ method: 'POST', path: '/api/items', body: { fields: { title } }, label: title }).then(() => 'saved', e => `${e.constructor.name}: ${e.message}`);
const titles = async () => (await (await real(`http://127.0.0.1:${upstream}/api/state`)).json()).items.map(i => i.title);
const show = async (label) => console.log(label.padEnd(52), 'queued', st.state.unconfirmed.length, st.state.connection, JSON.stringify(await titles()));
try {
  mode = 'lose'; console.log(await create('A')); await st.checkServer(); await show('A applied, answer lost, then settled:');
  mode = 'down'; console.log(await create('B')); await st.checkServer(); await show('B never arrived, still down:');
  mode = 'pass'; await st.checkServer(); await show('B after the proxy recovers:');
  mode = 'lose'; console.log(await create('')); await st.checkServer(); await show('refused by the Planner, refusal lost, then settled:');
  mode = 'lose'; console.log(await st.mutate({ method: 'POST', path: '/api/import', body: { data: { format: 'jones-planning-export', version: 1, items: [] }, mode: 'replace', confirm: 'replace' } }).then(() => 'saved', e => e.constructor.name)); await st.checkServer(); await show('replace import applied, answer lost, then settled:');
  mode = 'block-writes'; console.log(await create('C')); for (let i = 0; i < 3; i++) await st.checkServer(); await show('proxy refuses every write, 3 checks later:'); console.log('next save:', await create('D'));
  console.log(seen.join('\n'));
} finally { child.kill('SIGTERM'); proxy.close(); proxy.closeAllConnections(); setTimeout(() => { rmSync(dir, { recursive: true, force: true }); process.exit(); }, 300); }
