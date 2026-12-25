// usage: node bench.ts <pages> [bytesPerPage]
import { mkdtempSync, rmSync, mkdirSync, statSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { monitorEventLoopDelay } from 'node:perf_hooks';
import { createBareRepo, REMOTE } from '/tmp/claude-0/s/438329747010/scratchpad/host/wiki-disproof/base/modules/wiki/core/test/bare-repo.ts';
import { openWikiRuntime } from '/tmp/claude-0/s/438329747010/scratchpad/host/wiki-disproof/base/apps/desktop/electron/wiki-runtime.mts';
import { writeFileSync } from 'node:fs';
const N = Number(process.argv[2] ?? 5000), WORDS = Number(process.argv[3] ?? 500);
const root = mkdtempSync('/dev/shm/wikibench-');
process.on('exit', () => rmSync(root, { recursive: true, force: true }));
let seed = 42; const rnd = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 2 ** 32);
const VOC = 30000; const word = () => { const r = Math.floor(VOC ** rnd()); let s = '', x = r * 7919 + 17; while (x > 0) { s += 'abcdefghijklmnopqrstuvwxyz'[x % 26]; x = Math.floor(x / 26); } return s + 'e'; };
const files: { path: string; content: string }[] = [];
for (let i = 0; i < N; i++) {
  const body: string[] = []; let w = 0;
  while (w < WORDS) { const p: string[] = []; const len = 40 + Math.floor(rnd() * 40); for (let k = 0; k < len; k++) p.push(rnd() < 0.012 ? `[[Page ${Math.floor(rnd() * N)}]]` : rnd() < 0.01 ? `[${word()}](../d${Math.floor(rnd() * N) % 50}/p${Math.floor(rnd() * N)}.md)` : word()); w += len; body.push((body.length % 4 === 0 ? `## ${word()} ${word()}\n\n` : '') + p.join(' ') + '.'); }
  files.push({ path: `d${i % 50}/p${i}.md`, content: `---\ntitle: Page ${i}\ntags: [t${i % 300}, u${i % 37}]\n---\n# Page ${i}\n\n${body.join('\n\n')}\n` });
}
const bytes = files.reduce((a, f) => a + f.content.length, 0);
const repo = createBareRepo(root, 'r', { files });
const home = join(root, 'home'); mkdirSync(join(home, 'wiki'), { recursive: true });
writeFileSync(join(home, 'wiki/config.json'), JSON.stringify({ version: 1, sources: [{ namespace: 'bl', gitDir: repo.gitDir, expectedRemote: REMOTE, ref: 'main', rootPrefix: '', pageExtensions: ['.md'], fieldMappings: { title: 'title', aliases: ['aliases'], topics: ['tags'], relationships: ['related'] }, topicMode: 'field' }] }));
console.log(`pages ${N}, corpus ${(bytes / 1e6).toFixed(1)} MB`);
const session = async (label: string) => {
  const h = monitorEventLoopDelay({ resolution: 5 }); h.enable();
  let last = performance.now(), worst = 0, over100 = 0; const t = setInterval(() => { const n = performance.now(); const gap = n - last - 5; if (gap > worst) worst = gap; if (gap > 100) over100 += gap; last = n; }, 5);
  const t0 = performance.now(); const rt = await openWikiRuntime(home); const open = performance.now() - t0;
  await rt.whenIdle(); const idle = performance.now() - t0; await new Promise((r) => setTimeout(r, 20)); clearInterval(t); h.disable();
  console.log(`${label}: open ${open.toFixed(0)} ms, index ready ${idle.toFixed(0)} ms, longest main-thread block ${worst.toFixed(0)} ms, total blocked in >100 ms gaps ${over100.toFixed(0)} ms, rss ${(process.memoryUsage().rss / 1e6).toFixed(0)} MB, heap ${(process.memoryUsage().heapUsed / 1e6).toFixed(0)} MB`);
  return rt;
};
const time = async (label: string, n: number, f: (i: number) => Promise<unknown>) => { const xs: number[] = []; for (let i = 0; i < n; i++) { const a = performance.now(); const r = await f(i) as { ok: boolean }; xs.push(performance.now() - a); if (!r.ok) console.log(label, JSON.stringify(r)); } xs.sort((a, b) => a - b); console.log(`  ${label}: median ${xs[n >> 1]!.toFixed(2)} ms, max ${xs[n - 1]!.toFixed(2)} ms`); };
let rt = await session('first index'); 
const dir = join(home, 'wiki/index-v1'); console.log('  stored index MB', readdirSync(dir).map((f) => (statSync(join(dir, f)).size / 1e6).toFixed(1)).join());
await time('indexStatus', 50, () => rt.call('indexStatus', []));
await time('search 1 rare', 30, (i) => rt.call('search', [{ query: files[i]!.content.split(/\s+/)[40] }]));
await time('search 3 common', 30, () => rt.call('search', [{ query: 'oge page e', limit: 50 }]));
await time('getPage', 50, (i) => rt.call('getPage', [{ key: { namespace: 'bl', path: files[i * 7]!.path } }]));
await time('getBacklinks', 50, (i) => rt.call('getBacklinks', [{ key: { namespace: 'bl', path: files[i * 7]!.path } }]));
await time('listTopics', 20, () => rt.call('listTopics', [{ namespace: 'bl' }]));
await rt.close();
rt = await session('reopen, stored index'); await rt.close();
