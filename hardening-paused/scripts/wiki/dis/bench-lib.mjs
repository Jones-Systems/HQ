// Real host (built dist-electron), real file store, real bridge and compose code. Synthetic images only.
import { mkdtemp, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { createHash } from 'node:crypto';
import zlib from 'node:zlib';
const R = (process.env.TREE ?? '/home/user/hq-wt/wiki') + '/';
export const { openEmittedDesignStore } = await import('/home/user/hq-wt/wiki/apps/desktop/dist-electron/design-host.js'); export const { createDesignHost } = await import(process.env.HOST ?? '/home/user/hq-wt/wiki/apps/desktop/dist-electron/design-host.js');
export const { createBridgeWorkspaceDocuments } = await import(R + 'modules/design/app/compose/bridge-documents.ts');
export const { createProjectContentEvents } = await import(R + 'modules/design/app/compose/content-events.ts');
export const versions = await import(R + 'modules/design/app/compose/screen-versions.ts');
export const { ProjectContentRepository } = await import(R + 'modules/design/projects/src/repository.ts');
export const { createProjectsStorage } = await import(R + 'modules/design/app/storage/index.ts');
export const load = path => import(R + path);
export const hex = v => createHash('sha256').update(v).digest('hex');
export async function open(dir, extra = {}) {
  const calls = {}; const spent = {};
  const host = createDesignHost(() => openEmittedDesignStore(dir, { imports: 'enabled' }));
  const transport = { async call(route, params) {
    calls[route] = (calls[route] ?? 0) + 1; const t = performance.now();
    const result = structuredClone(await host.call(route, structuredClone(params)));
    spent[route] = (spent[route] ?? 0) + performance.now() - t; return result;
  } };
  return { host, transport, calls, spent, records: createBridgeWorkspaceDocuments(transport), events: createProjectContentEvents(), ...extra };
}
export const tempDir = () => mkdtemp(join(process.env.TMPDIR ?? '/dev/shm', 'hqd-bench-'));
export const remove = dir => rm(dir, { recursive: true, force: true });
const crcTable = Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
const crc = b => { let c = 0xffffffff; for (const x of b) c = crcTable[(c ^ x) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
const chunk = (type, data) => { const h = Buffer.alloc(8); h.writeUInt32BE(data.length); h.write(type, 4, 'latin1'); const body = Buffer.concat([h.subarray(4), data]); const t = Buffer.alloc(4); t.writeUInt32BE(crc(body)); return Buffer.concat([h.subarray(0, 4), body, t]); };
/** A small valid RGB PNG whose pixels depend on the seed. */
export function png(w, h, seed) {
  const head = Buffer.alloc(13); head.writeUInt32BE(w, 0); head.writeUInt32BE(h, 4); head[8] = 8; head[9] = 2;
  const raw = Buffer.alloc((w * 3 + 1) * h); for (let y = 0; y < h; y++) for (let x = 0; x < w * 3; x++) raw[y * (w * 3 + 1) + 1 + x] = (seed * 31 + x * 7 + y * 13) & 255;
  return new Uint8Array(Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', head), chunk('IDAT', zlib.deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]));
}
/** One synced folder with `screens` logical screens in one build. */
export function build(screens, buildIndex) {
  const images = new Map();
  const list = Array.from({ length: screens }, (_, i) => {
    const bytes = png(24, 40, buildIndex * 5000 + i); const id = 'studio-screen-' + hex(`${buildIndex}/${i}`); images.set(id, bytes);
    return { id, key: `checkout/step-${i}`, title: `Checkout step ${i}`, route: `/checkout/step-${i}`, build: `Release ${buildIndex}`,
      buildId: `build-${buildIndex}`, release: true, viewport: { w: 24, h: 40, dpr: 1 }, revision: hex('rev' + buildIndex).slice(0, 40), width: 24, height: 40, bytes: bytes.length, digest: 'sha256:' + hex(bytes) };
  });
  const collection = { id: 'studio-project-' + hex('collection'), folderId: 'folder-1', title: 'Checkout', screens: list };
  // Same answers as the host for named releases: this build's order, compared with the saved slot's order.
  const order = 'release-' + String(buildIndex).padStart(4, '0');
  const source = { async call(route, p) {
    if (route === 'studio.image') return { ok: true, value: images.get(p.id) };
    if (route === 'studio.order') return { ok: true, value: p.screens.map(({ id, saved }) => ({ id, order, comparison: saved ? Math.sign(order.localeCompare(saved.order)) : null })) };
    throw Error(route);
  } };
  return { collection, source };
}
