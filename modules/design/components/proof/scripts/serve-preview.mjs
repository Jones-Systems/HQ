// Serves one scenario's replica shell over loopback http for a browser-engine look (T3 preview /
// Chromium) without Electron. Same page, policy and documents as the Electron run; the scheme
// scenarios cannot run here (custom protocols exist only in Electron). Evidence from this route is
// browser evidence for that page only: it is not Electron evidence.
//
//   node scripts/serve-preview.mjs <scenario-id>        prints {"url": ..., "hits": ...} and serves until stopped
//
// GET /            the replica shell (policy meta CSP identical to the Electron run)
// GET /__hits      JSON list of canary hits (ground truth for egress)
import { cpSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { join, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { startCanary } from '../fixture/canary.mjs';
import { inlineHashes } from '../fixture/component.mjs';
import { buildScenarioDocs } from '../fixture/docs.mjs';
import { SCENARIOS, shellPolicyFor, stepsFor } from '../fixture/scenarios.mjs';
import { prepare } from './prepare.mjs';

const proofDir = fileURLToPath(new URL('..', import.meta.url));
const id = process.argv[2];
const scenario = SCENARIOS[id];
if (!scenario || scenario.schemeDocs) { console.error('pick a non-scheme scenario id'); process.exit(2); }

prepare();
const canary = await startCanary();
const endpoints = { http: `http://127.0.0.1:${canary.httpPort}`, ws: `ws://127.0.0.1:${canary.httpPort}`, udp: canary.udpPort };
const skip = (process.argv[3] ?? '').split(',').filter(Boolean);
const docs = await buildScenarioDocs({ scenario, endpoints, skip });
const runDir = mkdtempSync(join('/tmp/hqd-sandbox-proof', `preview-${id}-`));
cpSync(join(proofDir, 'build', 't10'), join(runDir, 't10'), { recursive: true });
cpSync(join(proofDir, 'fixture', 'shell.js'), join(runDir, 'shell.js'));

const server = createServer((request, response) => {
  const path = decodeURIComponent((request.url ?? '/').split('?')[0]);
  if (path === '/__hits') { response.writeHead(200, { 'content-type': 'application/json' }).end(JSON.stringify(canary.hits)); return; }
  const rel = path.replace(/^\/+/u, '') || 'index.html';
  const file = resolve(runDir, rel);
  if (!file.startsWith(`${runDir}${sep}`)) { response.writeHead(404).end('not found'); return; }
  try {
    const body = readFileSync(file);
    response.writeHead(200, { 'content-type': file.endsWith('.html') ? 'text/html' : file.endsWith('.js') ? 'text/javascript' : 'application/octet-stream', 'cache-control': 'no-store' }).end(body);
  } catch { response.writeHead(404).end('not found'); }
});
await new Promise((done) => server.listen(0, '127.0.0.1', done));
const port = server.address().port;

const policy = shellPolicyFor(scenario, docs, port);
const known = new Set(Object.entries(docs).filter(([name]) => name !== 'edited').flatMap(([, d]) => inlineHashes(d.html).scripts));
const editedHash = inlineHashes(docs.edited.html).scripts.find((h) => !known.has(h)) ?? "'sha256-none'";
const navIds = Object.keys(docs).filter((name) => /^nav\d+$/u.test(name));
const config = {
  delivery: scenario.delivery, skip, canaryHttp: endpoints.http,
  docs: Object.fromEntries(Object.entries(docs).map(([name, d]) => [name, { name, html: d.html, nonce: d.nonce, width: d.width, height: d.height, vector: d.vector ?? null }])),
  steps: stepsFor(scenario, editedHash, navIds),
};
const html = readFileSync(join(proofDir, 'reference', 'index.html'), 'utf8')
  .replace(/(<meta http-equiv="Content-Security-Policy" content=")[^"]+(")/u, (_m, a, b) => `${a}${policy}${b}`)
  .replace('<div id="root"></div>', '<div id="root"><div id="stage"></div></div>')
  .replace('<script type="module" src="/src/main.tsx"></script>', () => `<script type="application/json" id="hq-proof-config">${JSON.stringify(config).replace(/</gu, '\\u003c')}</script>\n    <script type="module" src="./shell.js"></script>`);
writeFileSync(join(runDir, 'index.html'), html);

console.log(JSON.stringify({ scenario: id, url: `http://127.0.0.1:${port}/`, hitsUrl: `http://127.0.0.1:${port}/__hits`, policy }));
process.on('SIGTERM', () => { server.close(); void canary.close().finally(() => process.exit(0)); });
