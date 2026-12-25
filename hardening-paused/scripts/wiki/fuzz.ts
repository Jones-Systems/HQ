// Random hostile pages: the stored snapshot must be accepted again, and no read may answer "internal".
import { createMemoryIndexStore, createWikiHost } from '/home/user/hq-wt/wiki/modules/wiki/core/src/index.ts';
import { clock, commitOf, memorySource, profileFor, must } from '/home/user/hq-wt/wiki/modules/wiki/core/test/support.ts';
let seed = Number(process.argv[2] ?? 1); const rnd = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 2 ** 32); const pick = <T,>(xs: readonly T[]): T => xs[Math.floor(rnd() * xs.length)]!;
const bits = ['a', 'B', 'İ', 'ﬃ', 'é', 'e\u0301', '\u200b', '\u2028', '\u0085', '\u00a0', '\u0007', '\t', '😀', '\ud83d', '|', '\\', '\\|', '[', ']', '(', ')', '<', '>', '*', '_', '`', '#', '-', '1.', ':', '!', '"', "'", '%', '%20', '%zz', '%00', '/', '..', '.', '?', '~~~', '```', '> ', '- ', '    ', '\n', '\n\n', '[[', ']]', '[[a]]', '[[b|c]]', '[x](a.md)', '[x](../b.md)', '[x](%2e%2e/c.md)', '[r]: a.md', '[r]', '---', '===', '| - |', '<https://x.y/z>', 'mailto:a@b.c', '\ufeff', 'word', '日本', '\r', '\r\n', '[x](javascript:a)', '[x](//h)', '[x](#f)', 'x'.repeat(300)];
const text = (n: number) => Array.from({ length: Math.floor(rnd() * n) }, () => pick(bits)).join('');
const names = ['a.md', 'b.md', 'dir/a.md', 'dir/ü.md', 'dir/u\u0308.md', 'sp ace/x y.md', 'q?.md', 'h#.md', '%41.md', 'A.md', '.md', 'c:d.md', "it's.md", 'x\\y.md', ' lead.md', 'trail .md', 'tab\t.md', 'e/f/g/h.MD', '\u200b.md', '-.md', '~.md'];
let bad = 0, runs = 0; const end = Date.now() + 45_000;
while (Date.now() < end && bad < 8) {
  runs++; const start = seed; const files: Record<string, string> = {};
  for (const n of names) if (rnd() < 0.7) files[n] = (rnd() < 0.5 ? `---\ntitle: ${text(4).replace(/[\r\n]/g, ' ')}\naliases: [${text(3).replace(/[\r\n]/g, ' ')}, b]\ntags:\n  - ${text(3).replace(/[\r\n]/g, ' ')}\n  - ${pick(['T', 't', 'x/y', '#', ''])}\nrelated: [[a]]\n---\n` : '') + text(60);
  const store = createMemoryIndexStore(); const cfg = profileFor('bl', { topicMode: pick(['field', 'directory', 'none']) });
  const src = () => memorySource({ files, commit: commitOf('z') });
  const report = (what: string) => { bad++; console.log(`seed ${start}: ${what}`); };
  const h1 = createWikiHost({ profiles: [cfg], sources: { bl: src() }, store, clock }); const st = must(await h1.refresh()).namespaces[0]!;
  if (st.state !== 'ready') { report('state ' + st.state); continue; }
  const s2 = src(); const h2 = createWikiHost({ profiles: [cfg], sources: { bl: s2 }, store, clock }); await h2.refresh();
  if (s2.blobReads.length) report('stored snapshot was rejected');
  const check = (l: string, r: { ok: boolean; error?: { code: string } }) => { if (!r.ok) report(`${l} -> ${JSON.stringify(r)}`); };
  for (const p of Object.keys(files)) { const key = { namespace: 'bl' as const, path: p }; const g = await h1.service.getPage({ key }); if (!g.ok && g.error.code !== 'internal' && !/^(\.md|c:d\.md|x\\y\.md|tab\t\.md)$/.test(p)) report(`getPage ${JSON.stringify(p)} ${JSON.stringify(g)}`); if (!g.ok && g.error.code === 'internal') report(`getPage internal ${JSON.stringify(p)}`);
    if (g.ok) { check('backlinks', await h1.service.getBacklinks({ key }));
      // A page link in the page must be a backlink of its target.
      for (const l of g.value.outLinks) if (l.target.kind === 'page' && l.target.key.path !== p) { const b = await h1.service.getBacklinks({ key: l.target.key }); if (!b.ok || !b.value.entries.some((e) => e.source.path === p)) report(`no backlink ${p} -> ${l.target.key.path}`); } } }
  check('topics', await h1.service.listTopics({ namespace: 'bl' })); check('search', await h1.service.search({ query: 'word a b' }));
}
console.log(`${runs} random wikis, ${bad} problems`);
