// Real Planner + a stand-in proxy that loses one answer after the Planner applied the write.
import http from 'node:http';
import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
const W = '/home/user/hq-wt/planner/services/planner';
const dir = mkdtempSync('/tmp/claude-0/s/438329747010/scratchpad/planner/data/gw-');
const PROXY = 0;
const { installFakeDom } = await import(`${W}/tests/fake_dom.mjs`);
installFakeDom();
let lose = 1, upstream;
const proxy = http.createServer((q, s) => {
  const chunks = []; q.on('data', c => chunks.push(c)); q.on('end', () => {
    const u = http.request({ host: '127.0.0.1', port: upstream, method: q.method, path: q.url, headers: q.headers }, r => {
      const out = []; r.on('data', c => out.push(c)); r.on('end', () => {
        if (q.method === 'POST' && q.url === '/api/items' && lose-- > 0) { s.writeHead(502, { 'content-type': 'text/html' }); s.end('<html>502 Bad Gateway</html>'); return; }
        s.writeHead(r.statusCode, r.headers); s.end(Buffer.concat(out));
      });
    }); u.end(Buffer.concat(chunks));
  });
});
await new Promise(r => proxy.listen(PROXY, '127.0.0.1', r));
const pport = proxy.address().port;
const child = spawn('python3', ['-m', 'planning', '--data', `${dir}/p.sqlite3`, '--port', '0', '--allowed-host', `127.0.0.1:${pport}`], { cwd: W, env: { ...process.env, PYTHONDONTWRITEBYTECODE: '1' }, stdio: ['ignore', 'pipe', 'ignore'] });
upstream = await new Promise(r => child.stdout.on('data', d => { const m = /:(\d+)\//.exec(d); if (m) r(+m[1]); }));
const real = globalThis.fetch;
globalThis.fetch = (p, i) => real(`http://127.0.0.1:${pport}${p}`, i);
const st = await import(`${W}/public/js/state.js`);
await st.load();
for (const attempt of [1, 2]) {
  try { await st.mutate({ method: 'POST', path: '/api/items', body: { fields: { title: 'Trip' } }, label: 'New item' }); console.log(`save ${attempt}: saved`); }
  catch (e) { console.log(`save ${attempt}: ${e.constructor.name} "${e.message}" unconfirmed=${st.state.unconfirmed.length} connection=${st.state.connection}`); if (st.state.unconfirmed.length) { await st.checkServer(); break; } }
}
const items = (await (await fetch('/api/state')).json()).items;
console.log('stored items:', items.map(i => i.title));
child.kill('SIGTERM'); proxy.close(); proxy.closeAllConnections(); rmSync(dir, { recursive: true }); process.exit(0);
