import { mkdtemp, mkdir, writeFile, rm, realpath } from 'node:fs/promises';
import { join } from 'node:path';
import { crc32 } from 'node:zlib';
import { randomBytes } from 'node:crypto';
import { monitorEventLoopDelay, performance } from 'node:perf_hooks';
const [dist, base, count = '256', size = '500000', folders = '1'] = process.argv.slice(2);
const { createScreenFolderHost } = await import(`file://${dist}/screen-folders.js`);
function chunk(type, data) { const b = Buffer.alloc(12 + data.length); b.writeUInt32BE(data.length, 0); b.write(type, 4, 'latin1'); data.copy(b, 8); b.writeUInt32BE(crc32(b.subarray(4, 8 + data.length)), 8 + data.length); return b; }
function png() { const h = Buffer.alloc(13); h.writeUInt32BE(1280, 0); h.writeUInt32BE(800, 4); h[8] = 8; h[9] = 2; return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', h), chunk('IDAT', randomBytes(Number(size))), chunk('IEND', Buffer.alloc(0))]); }
const root = await realpath(await mkdtemp(join(base, 'gallery-')));
try {
  const picks = [];
  for (let f = 0; f < Number(folders); f++) { const d = join(root, `set-${f}`); await mkdir(d); for (let i = 0; i < Number(count); i++) await writeFile(join(d, `screen-${i}.png`), png()); picks.push(d); }
  const host = createScreenFolderHost(join(root, 'user-data'), async () => picks.shift() ?? null);
  for (let f = 0; f < Number(folders); f++) { const r = await host.call('studio.choose', {}); if (!r.ok) throw Error('choose failed'); }
  for (let run = 0; run < 4; run++) {
    const delay = monitorEventLoopDelay({ resolution: 1 }); delay.enable();
    const cpu = process.cpuUsage(), t = performance.now();
    const r = await host.call('studio.list', {});
    const ms = performance.now() - t, used = process.cpuUsage(cpu); delay.disable();
    console.log(`list ${run}: ${ms.toFixed(0)} ms, cpu ${((used.user + used.system) / 1000).toFixed(0)} ms, longest main-thread stall ${(delay.max / 1e6).toFixed(0)} ms, screens ${r.value.collections.reduce((n, c) => n + c.screens.length, 0)}, states ${r.value.folders.map(x => x.state)}`);
  }
} finally { await rm(root, { recursive: true, force: true }); }
