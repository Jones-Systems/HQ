import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { fast, once } from './variants.mjs';
const W = '/home/user/hq-wt/planner/modules/work'; const src = readFileSync(W + '/board/moves.ts', 'utf8');
mkdirSync('gen', { recursive: true });
for (const [n, f] of [['base', (c) => c], ['fast', fast], ['once', once]]) writeFileSync(`gen/${n}.ts`, f(src).replaceAll("'../core'", `'${W}/core/index.ts'`));
