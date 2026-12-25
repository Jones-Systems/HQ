// usage: node --expose-gc same.ts <tree> <pages>: digest of the snapshot, and live heap of an open index
import { createHash } from 'node:crypto'; import { mkdtempSync, rmSync } from 'node:fs'; import { join } from 'node:path';
const tree = process.argv[2]!, count = Number(process.argv[3]);
const core = await import(`${tree}/modules/wiki/core/src/index.ts`), { createBareRepo, REMOTE } = await import(`${tree}/modules/wiki/core/test/bare-repo.ts`);
const { buildSnapshot } = await import(`${tree}/modules/wiki/core/src/build.ts`), { createNamespaceIndex } = await import(`${tree}/modules/wiki/core/src/namespace-index.ts`);
const root = mkdtempSync('/dev/shm/wikisame-'); process.on('exit', () => rmSync(root, { recursive: true, force: true }));
let seed = 7; const rnd = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 2 ** 32);
const word = () => { let s = '', x = Math.floor(30000 ** rnd()) * 7919 + 17; while (x > 0) { s += 'abcdefghijklmnopqrstuvwxyz'[x % 26]; x = Math.floor(x / 26); } return s + 'e'; };
const files: { path: string; content: string }[] = [];
for (let i = 0; i < count; i++) { let body = ''; for (let w = 0; w < 500; w++) body += (w % 60 === 0 ? `\n\n## ${word()}\n\n` : ' ') + (rnd() < 0.02 ? `[[Page ${Math.floor(rnd() * count)}]]` : rnd() < 0.01 ? `**${word()} É ${word()}**` : word()); files.push({ path: `d${i % 50}/p${i}.md`, content: `---\ntitle: Page ${i}\ntags: [t${i % 30}]\nrelated: [Page ${(i * 7) % count}]\n---\n# Page ${i}\n${body}\n` }); }
files.push({ path: 'raw/bad.md', content: '---\na: &x 1\n---\n# Bad\n[[Page 1]]' }, { path: 'raw/nul.md', content: 'a\u0000b' }, { path: 'raw/empty.md', content: '' });
const repo = createBareRepo(root, 'r', { files }); files.length = 0;
const checked = core.validateSourceProfile({ namespace: 'bl', gitDir: repo.gitDir, expectedRemote: REMOTE, ref: 'main', rootPrefix: '', pageExtensions: ['.md'], fieldMappings: { title: 'title', aliases: ['aliases'], topics: ['tags'], relationships: ['related'] }, topicMode: 'field' });
const profile = checked.value, source = core.createNodeGitObjectSource(profile), pin = (await source.resolvePin()).value;
gc!(); const empty = process.memoryUsage().heapUsed;
const make = async (digest: boolean) => { const built = await buildSnapshot({ profile, source, pin, indexedAt: '2026-01-01T00:00:00.000Z' }); if (!built.ok) throw Error('build failed');
  if (digest) { const text = JSON.stringify(built.snapshot); console.log('snapshot', built.snapshot.pages.length, 'pages', text.length, 'chars sha256', createHash('sha256').update(text).digest('hex').slice(0, 16)); }
  return createNamespaceIndex(built.snapshot, 'field', ['.md']); };
const index: unknown = await make(process.argv[4] === 'digest');
await source.close(); await new Promise((r) => setTimeout(r, 20)); gc!(); console.log('live index', ((process.memoryUsage().heapUsed - empty) / 1e6).toFixed(0), 'MB'); void (index as { pages: unknown }).pages;
