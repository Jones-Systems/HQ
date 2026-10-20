// Loopback canary endpoints. They stand in for "some live endpoint a component should not reach".
// They bind 127.0.0.1 only and every configured probe endpoint points at them; traffic that no canary
// observes (for example mDNS) is outside this evidence. Every request, upgrade, bare TCP
// connection and UDP datagram is recorded. A recorded hit means a vector crossed the containment
// under test, whatever the in-page API reported.
import { createServer } from 'node:http';
import { createSocket } from 'node:dgram';

const PNG_1X1 = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR4nGP4z8DwHwAFAAH/q842iQAAAABJRU5ErkJggg==', 'base64');

function responseFor(path) {
  if (/css|stylesheet|import/u.test(path)) return ['text/css', 'body{}'];
  if (/script|worker|import\.dynamic/u.test(path)) return ['text/javascript', 'void 0;'];
  if (/image|img|poster|bg|attr/u.test(path)) return ['image/png', PNG_1X1];
  if (/refresh|iframe|object|embed|anchor|form|location|open/u.test(path)) return ['text/html', '<!doctype html><title>canary</title>canary page'];
  return ['text/plain', 'canary'];
}

export async function startCanary() {
  const hits = [];
  const listeners = new Set();
  const record = (hit) => {
    const entry = { t: Date.now(), ...hit };
    hits.push(entry);
    for (const listener of listeners) listener(entry);
  };

  const http = createServer((request, response) => {
    const [type, body] = responseFor(request.url ?? '');
    record({
      kind: 'http',
      method: request.method,
      path: request.url,
      secFetchDest: request.headers['sec-fetch-dest'] ?? null,
      secFetchMode: request.headers['sec-fetch-mode'] ?? null,
      secFetchSite: request.headers['sec-fetch-site'] ?? null,
      origin: request.headers.origin ?? null,
      referer: request.headers.referer ?? null,
    });
    response.writeHead(200, { 'content-type': type, 'access-control-allow-origin': '*', 'cache-control': 'no-store' });
    response.end(body);
  });
  http.on('upgrade', (request, socket) => {
    record({ kind: 'upgrade', path: request.url, origin: request.headers.origin ?? null });
    socket.destroy();
  });
  http.on('connection', (socket) => {
    // A preconnect shows up as a bare connection with no request line.
    const timer = setTimeout(() => record({ kind: 'connection', remotePort: socket.remotePort }), 400);
    socket.once('data', () => clearTimeout(timer));
    socket.once('close', () => clearTimeout(timer));
  });
  await new Promise((resolve) => http.listen(0, '127.0.0.1', resolve));

  const udp = createSocket('udp4');
  udp.on('message', (message, remote) => {
    record({
      kind: 'udp',
      bytes: message.length,
      // STUN: top two bits zero and magic cookie 0x2112A442 at byte 4.
      stun: message.length >= 20 && message.readUInt32BE(4) === 0x2112a442,
      remotePort: remote.port,
    });
  });
  await new Promise((resolve) => udp.bind(0, '127.0.0.1', resolve));

  return {
    httpPort: http.address().port,
    udpPort: udp.address().port,
    hits,
    onHit(listener) { listeners.add(listener); return () => listeners.delete(listener); },
    async close() {
      await new Promise((resolve) => { http.closeAllConnections?.(); http.close(resolve); });
      await new Promise((resolve) => udp.close(resolve));
    },
  };
}
