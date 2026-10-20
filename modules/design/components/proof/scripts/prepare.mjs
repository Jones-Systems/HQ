// Transpiles the T10 sandbox modules the fixture reuses (erasable TypeScript only, via node:module
// stripTypeScriptTypes) into build/t10. No T10 file is modified; the build output is untracked.
import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { stripTypeScriptTypes } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const proofDir = fileURLToPath(new URL('..', import.meta.url));
const srcDir = join(proofDir, '..', 'src');
const buildDir = join(proofDir, 'build', 't10');

export const ENTRIES = ['review/sandbox-document.ts', 'review/sandbox-channel.ts', 'review/isolation-probe.ts'];

export function prepare() {
  rmSync(buildDir, { recursive: true, force: true });
  const done = new Map();
  const visit = (relative) => {
    if (done.has(relative)) return;
    const source = readFileSync(join(srcDir, relative), 'utf8');
    const js = stripTypeScriptTypes(source, { mode: 'strip' }).replace(/(from\s+['"][^'"]+)\.ts(['"])/gu, '$1.js$2');
    const out = join(buildDir, relative.replace(/\.ts$/u, '.js'));
    mkdirSync(dirname(out), { recursive: true });
    writeFileSync(out, js);
    done.set(relative, { sourceSha256: createHash('sha256').update(source).digest('hex'), outputSha256: createHash('sha256').update(js).digest('hex') });
    for (const match of source.matchAll(/^import\s+(?!type\b)[^;]*?from\s+'(\.[^']+)\.ts';/gmu)) {
      visit(join(dirname(relative), match[1]).replace(/\\/gu, '/') + '.ts');
    }
  };
  for (const entry of ENTRIES) visit(entry);
  const manifest = { schema: 'hq.design.sandbox-proof.build/v1', files: Object.fromEntries([...done].sort()) };
  writeFileSync(join(proofDir, 'build', 'MANIFEST.json'), `${JSON.stringify(manifest, null, 2)}\n`);
  return manifest;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const manifest = prepare();
  console.log(`prepared ${Object.keys(manifest.files).length} T10 modules into build/t10`);
}
