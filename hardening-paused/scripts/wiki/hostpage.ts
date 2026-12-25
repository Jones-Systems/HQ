// One hostile 2 MiB page through the whole host: build, store round trip, reload, getPage and validation.
import { createWikiHost, createMemoryIndexStore } from '/home/user/hq-wt/wiki/modules/wiki/core/src/index.ts';
import { clock, commitOf, memorySource, profileFor } from '/home/user/hq-wt/wiki/modules/wiki/core/test/support.ts';
const kb = Number(process.argv[3]), M = kb * 1024;
const gen = (f: (i: number) => string) => { let s = ''; for (let i = 0; s.length < M; i++) s += f(i); return s.slice(0, M); };
const others = (n: number, body: (i: number) => string) => Object.fromEntries(Array.from({ length: n }, (_, i) => [`p${i}.md`, body(i)]));
const cases: Record<string, () => Record<string, string>> = {
  'unique missing wiki links': () => ({ 'a.md': gen((i) => `[[m${i}]] `) }),
  'unique missing path links': () => ({ 'a.md': gen((i) => `[x](m${i}.md) `) }),
  'links, one per line': () => ({ 'a.md': gen((i) => `[x](m${i}.md)\n`) }),
  'links in list items': () => ({ 'a.md': gen((i) => `- [x](p${i % 3000}.md)\n`), ...others(3000, () => '# P') }),
  'one long paragraph, 3000 targets': () => ({ 'a.md': gen((i) => `[x](p${i % 3000}.md) `), ...others(3000, () => '# P') }),
  'ambiguous names': () => ({ 'a.md': gen((i) => `[[n${i % 60}]] `), ...others(200, () => `---\naliases: [${Array.from({ length: 60 }, (_, k) => `n${k}`).join(', ')}]\n---\n`) }),
  'loose list': () => ({ 'a.md': gen(() => '- a\n\n') }),
  'unique words': () => ({ 'a.md': gen((i) => `${i.toString(36)} `) }),
  'invalid text': () => ({ 'a.md': gen(() => '\ufffd\ufffd ') }),
};
const names = Object.keys(cases); if (process.argv[2] === 'list') { console.log(names.length); process.exit(0); }
const name = names[Number(process.argv[2])]!; const files = cases[name]!();
const store = createMemoryIndexStore(); const h = createWikiHost({ profiles: [profileFor('bl')], sources: { bl: memorySource({ files, commit: commitOf('h') }) }, store, clock });
const a = performance.now(); const st = await h.refresh(); const b = performance.now();
const json = JSON.stringify(await store.read('bl', commitOf('h'))); const c = performance.now();
const page = await h.service.getPage({ key: { namespace: 'bl', path: 'a.md' } }); const d = performance.now(); structuredClone(page);
console.log(name.padEnd(34), `${kb} KB`, st.ok && st.value.namespaces[0]!.state, `build ${(b - a).toFixed(0)} ms`, `stored ${(json.length / 1e6).toFixed(1)} MB`, `getPage ${(d - c).toFixed(0)} ms ${page.ok ? page.value.content.state : page.error.code}`, `peak RSS ${(process.resourceUsage().maxRSS / 1024).toFixed(0)} MB`);
