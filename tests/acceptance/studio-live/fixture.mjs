import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { createServer } from 'node:http';

export const projectName = 'Tide Almanac';
export const note = 'Include the pier number in the meeting point.';
export const intent = 'Help walkers find the group by naming the pier on the meeting card.';
export const route = '/walks/cove';
export const fragment = '#meeting';
export const viewport = { w: 1024, h: 720, dpr: 1 };
export const region = { x: 412, y: 320, width: 200, height: 80 };
export const digest = bytes => 'sha256:' + createHash('sha256').update(bytes).digest('hex');

// A real document navigation and a same-document link. Only the selected fragment
// turns the meeting card gold. Its corners are also the keyboard annotation target.
const pages = new Map([
  ['/', ['Along the water', '/walks', 'Browse walks']],
  ['/walks', ['Coastal walks', route, 'Visit the cove']],
  [route, ['Cove walk', fragment, 'Meeting point']],
].map(([path, [title, href, label]]) => [path, `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><title>${title} · Tide Almanac</title>
<link rel="icon" href="data:,">
<style>
  * { box-sizing: border-box }
  body { margin: 0; background: #124b50; color: #fcf6e6; font: 18px system-ui }
  header { border-bottom: 1px solid #83adab; display: flex; align-items: center; gap: 36px }
  a { display: flex; align-items: center; width: 320px; height: 96px; padding-left: 40px;
    color: #124b50; background: #fcf6e6; font-weight: 650 }
  main { text-align: center; padding-top: 64px }
  h1 { font: 64px Georgia, serif; margin: 8px 0 }
  #meeting { position: absolute; top: calc(50% - 40px); left: calc(50% - 100px);
    width: 200px; line-height: 80px; background: #a4cfca; color: #113e41; font-weight: 700 }
  #meeting:target { background: #ffbe45 }
  footer { position: absolute; bottom: 0; width: 100%; padding: 32px 48px; background: #0a3539 }
</style></head>
<body><header><a href="${href}">${label}</a><strong>TIDE ALMANAC</strong></header>
<main>FIELD GUIDE &nbsp; / &nbsp; 03<h1>${title}</h1>
${path === route ? '<div id="meeting">Meet by the pier</div>' : '<p>Short routes around the bay</p>'}</main>
<footer>North shore &nbsp; · &nbsp; 2.4 km &nbsp; · &nbsp; 45 min</footer></body></html>`]));

export async function startSite(runtime) {
  const revision = digest(JSON.stringify([...pages])).slice(7);
  const requests = [];
  const server = createServer((req, res) => {
    const page = pages.get(req.url);
    const icon = req.url === '/favicon.ico';
    const allowed = req.method === 'GET' && (page || icon) && req.headers.host === '127.0.0.1:' + server.address()?.port
      && !['authorization', 'cookie', 'proxy-authorization', 'content-length', 'transfer-encoding'].some(key => key in req.headers);
    if (requests.length >= 32) { res.destroy(); return; }
    requests.push({ path: page || icon ? req.url : '<unexpected>', allowed: Boolean(allowed), at: new Date().toISOString() });
    res.writeHead(allowed ? (icon ? 204 : 200) : 403, {
      'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer',
      'Content-Security-Policy': "default-src 'none'; style-src 'unsafe-inline'; img-src data:; base-uri 'none'; form-action 'none'; frame-ancestors 'none'",
    });
    res.end(allowed && !icon ? page : '');
  });
  server.maxConnections = 16;
  const origin = await runtime.listen(server);
  return {
    origin, revision, requests,
    verify(complete) {
      assert.ok(requests.length < 32 && requests.every(r => r.allowed), 'Only bounded, credential-free fixture GETs are allowed');
      if (complete) assert.deepEqual(requests.map(r => r.path).filter(p => p !== '/favicon.ico'), [...pages.keys()],
        'Exactly one visit per page. The fragment, resize, draft and restart must not reload the site.');
    },
  };
}
