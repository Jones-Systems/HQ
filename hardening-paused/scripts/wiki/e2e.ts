// usage: node bench.ts <pages> [bytesPerPage]
import { mkdtempSync, rmSync, mkdirSync, statSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { monitorEventLoopDelay } from 'node:perf_hooks';
import { createBareRepo, REMOTE } from '/home/user/hq-wt/wiki/modules/wiki/core/test/bare-repo.ts';
import { openWikiRuntime } from '/home/user/hq-wt/wiki/apps/desktop/electron/wiki-runtime.mts';
import { writeFileSync } from 'node:fs';
import { mount, all, textOf, settle } from '/home/user/hq-wt/wiki/modules/wiki/ui/test/render.ts';
import { createWikiDomain } from '/home/user/hq-wt/wiki/modules/wiki/app/src/domain.ts';
import { createWikiBridge } from '/home/user/hq-wt/wiki/apps/desktop/electron/wiki-host.ts';
import { WIKI_SERVICE_METHODS } from '/home/user/hq-wt/wiki/modules/wiki/contract/src/index.ts';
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
const small = createBareRepo(root, 's', { files: files.slice(0, 20) });
const home = join(root, 'home'); mkdirSync(join(home, 'wiki'), { recursive: true });
writeFileSync(join(home, 'wiki/config.json'), JSON.stringify({ version: 1, sources: [{ ...{ gitDir: small.gitDir, expectedRemote: REMOTE, ref: 'main', rootPrefix: '', pageExtensions: ['.md'], fieldMappings: { title: 'title', aliases: [], topics: ['tags'], relationships: [] }, topicMode: 'field' }, namespace: 'appdev' }, { namespace: 'bl', gitDir: repo.gitDir, expectedRemote: REMOTE, ref: 'main', rootPrefix: '', pageExtensions: ['.md'], fieldMappings: { title: 'title', aliases: ['aliases'], topics: ['tags'], relationships: ['related'] }, topicMode: 'field' }] }));
console.log(`pages ${N}, corpus ${(bytes / 1e6).toFixed(1)} MB`);

// The real desktop bridge and runtime behind the real Wiki module, as when HQ starts on the Wiki.
const bridge = createWikiBridge(() => openWikiRuntime(home));
const port = Object.fromEntries(WIKI_SERVICE_METHODS.map((m) => [m, (...args: unknown[]) => bridge.call(m, args)]));
const t0 = performance.now(); const at = () => ((performance.now() - t0) / 1000).toFixed(1) + ' s';
void bridge.admin('status', {}); // the shell's own status read on launch
const domain = createWikiDomain({ getPort: () => port as never });
const app = await mount(domain.Component as never, { destination: 'home', appearance: 'light', navigate: () => {}, context: { id: 'p' } } as never);
let readyAt = '';
for (;;) {
  const s = await bridge.admin('status', {}) as { value: { sources: { state: string }[] } };
  if (s.value.sources.every((x) => x.state === 'ready')) { readyAt = at(); break; }
  await new Promise((r) => setTimeout(r, 50)); await settle();
}
console.log('both indexes ready in the host at', readyAt);
for (let i = 0; i < 100; i++) { await new Promise((r) => setTimeout(r, 100)); await settle(); }
console.log('Wiki home at', at(), '->', all(app.container, '.wiki-card[data-namespace]').map(textOf).join(' || '), '| status:', textOf(app.container).slice(0, 200));
await app.unmount(); await bridge.close(); process.exit(0);
