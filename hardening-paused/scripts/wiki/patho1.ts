// Parser and analysis cost of hostile pages at the 2 MiB blob cap.
import { parseMarkdown } from '/home/user/hq-wt/wiki/modules/wiki/core/src/markdown.ts';
import { analyzePage } from '/home/user/hq-wt/wiki/modules/wiki/core/src/analyze.ts';
import { validateSourceProfile } from '/home/user/hq-wt/wiki/modules/wiki/core/src/profile.ts';
const M = Number(process.argv[3]) * 1024; const rep = (s: string, sep = '') => (s + sep).repeat(Math.floor(M / (s + sep).length));
const p = validateSourceProfile({ namespace: 'bl', gitDir: '/x.git', expectedRemote: 'https://example.invalid/a.git', ref: 'main', rootPrefix: '', pageExtensions: ['.md'], fieldMappings: { title: 'title', aliases: ['aliases'], topics: ['tags'], relationships: ['related'] }, topicMode: 'field' });
if (!p.ok) throw new Error('profile');
const para = (s: string, n: number) => rep(s.repeat(n), '\n\n');
const cases: Record<string, string> = {
  'plain prose': para('the quick brown fox jumps ', 40),
  '*a _b paragraphs, 2000 runs': para('*a _b ', 1000),
  '**a* mixed runs': para('**a* ', 1000),
  '*a**b_ odd runs': para('*a**b_ c', 600),
  '[[ no close, one paragraph': rep('[['),
  '[[ with 1000 filler': para('[[' + 'a'.repeat(1), 1000),
  '[[a one line': rep('[[a '),
  '[a](b one line': rep('[a](b '),
  '[a](<b one line': rep('[a](<b'),
  '![[': rep('![['),
  '` runs growing': (() => { let s = ''; for (let i = 1; s.length < M; i = i % 1500 + 1) s += '`'.repeat(i) + 'a'; return s.slice(0, M); })(),
  '<a one line': rep('<a '), '<http://a one line': rep('<http://a '),
  'table 64 cols': '|' + 'a|'.repeat(64) + '\n|' + '-|'.repeat(64) + '\n' + rep('|' + 'a|'.repeat(64), '\n'),
  'pipes then dashes lines': rep('a|b\n-|-|-', '\n'),
  'deep quotes': rep('> '.repeat(23) + 'a', '\n'),
  'nested lists': rep(Array.from({ length: 20 }, (_, i) => ' '.repeat(i * 2) + '- a').join('\n'), '\n'),
  'list items': rep('- a', '\n'), 'loose list': rep('- a\n', '\n'),
  'definitions': Array.from({ length: 60000 }, (_, i) => `[d${i}]: ./p${i}.md`).join('\n'),
  'def + refs': Array.from({ length: 30000 }, (_, i) => `[d${i}]: ./p${i}.md`).join('\n') + '\n\n' + Array.from({ length: 60000 }, (_, i) => `[d${i % 30000}]`).join(' '),
  'indented code': rep('    code\n', '\n'), 'blank indented': '    a\n' + rep('\n'),
  'html open': rep('<div>', '\n'), 'frontmatter huge': '---\n' + rep('a: b', '\n'), 'fm list': '---\ntags:\n' + rep('  - a', '\n') + '\n---\n',
  'escaped': rep('\\*'), 'setext': rep('a\n---', '\n'), 'headings': rep('# a #', '\n'), 'hash run': '# ' + rep('#'), 'colon': rep('a:', ' '),
};
const names = Object.keys(cases);
if (process.argv[2] === 'list') { console.log(names.length); process.exit(0); }
const name = names[Number(process.argv[2])]!; const text = cases[name]!;
const input = Buffer.from(text.slice(0, M));
const base = process.resourceUsage().maxRSS;
const a = performance.now(); parseMarkdown(input.toString()); const b = performance.now(); analyzePage('a.md', input, p.value); const c = performance.now();
console.log(name.padEnd(34), `${input.length >> 10} KB`.padStart(8), `parse ${(b - a).toFixed(0)} ms`.padStart(14), `analyse ${(c - b).toFixed(0)} ms`.padStart(16), `peak RSS ${(process.resourceUsage().maxRSS / 1024).toFixed(0)} MB (start ${(base / 1024).toFixed(0)})`);
