// Records exactly what produced a set of runs: git HEAD (+ whether the proof tree was dirty), a
// SHA-256 per executable fixture/script/reference file, the transpiled T10 module digests and the
// Electron runtime. Used for the per-attempt sidecars and for the frozen record of the first matrix.
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const proofDir = fileURLToPath(new URL('..', import.meta.url));
const sha = (file) => createHash('sha256').update(readFileSync(file)).digest('hex');

const RUN_FILES = ['fixture', 'reference', 'scripts/admission.mjs', 'scripts/prepare.mjs', 'scripts/run-scenario.mjs', 'scripts/run-matrix.mjs', 'scripts/run-locked.sh'];

function walk(path) {
  if (!existsSync(path)) return [];
  if (statSync(path).isFile()) return [path];
  return readdirSync(path).sort().flatMap((name) => walk(join(path, name)));
}

export function provenance(electron = process.env.HQ_PROOF_ELECTRON ?? '/tmp/hqd-sandbox-proof/electron-44.4.5/electron') {
  const git = (...args) => { try { return execFileSync('git', ['-C', proofDir, ...args], { encoding: 'utf8' }).trim(); } catch { return null; } };
  const files = {};
  for (const entry of RUN_FILES) for (const file of walk(join(proofDir, entry))) files[relative(proofDir, file)] = sha(file);
  const buildManifest = join(proofDir, 'build', 'MANIFEST.json');
  return {
    schema: 'hq.design.sandbox-proof.provenance/v1',
    recordedAt: new Date().toISOString(),
    gitHead: git('rev-parse', 'HEAD'),
    branch: git('branch', '--show-current'),
    proofTreeDirty: (git('status', '--porcelain', '--', '.') ?? '').length > 0,
    files,
    t10Modules: existsSync(buildManifest) ? JSON.parse(readFileSync(buildManifest, 'utf8')).files : null,
    electron: { path: electron, versionFile: existsSync(join(electron, '..', 'version')) ? readFileSync(join(electron, '..', 'version'), 'utf8').trim() : null, binarySha256: existsSync(electron) ? sha(electron) : null },
    node: process.version,
  };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const out = process.argv[2];
  const record = provenance();
  if (out) { mkdirSync(join(out, '..'), { recursive: true }); writeFileSync(out, `${JSON.stringify(record, null, 2)}\n`); }
  else console.log(JSON.stringify(record, null, 2));
}
