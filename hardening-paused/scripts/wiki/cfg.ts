import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'; import { execFileSync } from 'node:child_process';
import { buildCorpus } from '/home/user/hq-wt/wiki/modules/wiki/app/test/corpus.ts';
const root = mkdtempSync('/dev/shm/wikicfg-'); try { const c = buildCorpus(root + '/c'); writeFileSync(root + '/config.json', JSON.stringify({ version: 1, sources: c.profiles }));
console.log(execFileSync('node', ['/home/user/hq-wt/wiki/modules/wiki/core/scripts/validate-sources.ts', '--config', root + '/config.json'], { encoding: 'utf8' }).split('\n').slice(0, 6).join('\n')); } finally { rmSync(root, { recursive: true, force: true }); }
