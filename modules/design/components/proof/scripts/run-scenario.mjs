// Launches ONE scenario in Electron under Xvfb with a clean environment and a scratch profile.
// Requires the shared check lock (run via run-locked.sh). The renderer sandbox is not weakened:
// no --no-sandbox, no --disable-web-security, no extra privileges.
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { admit } from './admission.mjs';
import { prepare } from './prepare.mjs';
import { provenance } from './provenance.mjs';

const proofDir = fileURLToPath(new URL('..', import.meta.url));
export const DEFAULT_ELECTRON = '/tmp/hqd-sandbox-proof/electron-44.4.5/electron';
export const DEFAULT_SCRATCH = '/tmp/hqd-sandbox-proof/runs';

export async function runScenario({ id, out, skip = [], attempt = 1, electron = process.env.HQ_PROOF_ELECTRON ?? DEFAULT_ELECTRON, scratch = DEFAULT_SCRATCH }) {
  if (process.env.HQ_CHECK_LOCK_HELD !== '1') throw new Error('run under scripts/run-locked.sh (shared check lock not held)');
  if (!existsSync(electron)) throw new Error(`Electron runtime not found at ${electron}; see README prerequisites`);
  const admission = admit();
  if (!admission.admitted) return { id, admitted: false, admission };
  prepare();
  mkdirSync(scratch, { recursive: true });
  mkdirSync(out, { recursive: true });
  const profile = mkdtempSync(join(scratch, 'profile-'));
  const home = mkdtempSync(join(scratch, 'home-'));
  const args = [
    '-a', '-s', '-screen 0 1280x900x24', electron,
    `--user-data-dir=${profile}`, '--disable-gpu',
    join(proofDir, 'fixture', 'main.cjs'),
    '--scenario', id, '--out', out, '--scratch', scratch, '--attempt', String(attempt), '--skip', skip.join(','),
  ];
  // Allowlisted environment: no credentials, no inherited tokens, scratch HOME.
  const env = { PATH: '/usr/bin:/bin', HOME: home, LANG: 'C.UTF-8', ELECTRON_ENABLE_LOGGING: '1' };
  const child = spawn('xvfb-run', args, { env, stdio: ['ignore', 'pipe', 'pipe'] });
  let log = '';
  child.stdout.on('data', (chunk) => { log += chunk; });
  child.stderr.on('data', (chunk) => { log += chunk; });
  const timer = setTimeout(() => child.kill('SIGKILL'), 240000);
  const code = await new Promise((resolve) => child.on('close', resolve));
  clearTimeout(timer);
  const kept = log.split('\n').filter((line) => line && !/dbus|Failed to connect to the bus|NameHasOwner|libva|vaapi|GPU process|gpu_|viz_main|sandbox_linux|Gtk|gl_factory|angle/iu.test(line)).join('\n');
  writeFileSync(join(out, `${id}${attempt > 1 ? `.attempt${attempt}` : ''}.log`), `${kept}\n`);
  // Sidecar: exactly what produced this attempt (files, skip set, capacity sample, runtime).
  writeFileSync(join(out, `${id}${attempt > 1 ? `.attempt${attempt}` : ''}.provenance.json`), `${JSON.stringify({ scenario: id, attempt, skip, exitCode: code, admission, args: args.filter((a) => !a.startsWith('--user-data-dir')).map((a) => a.split(proofDir).join('<proof>')), provenance: provenance(electron) }, null, 2)}\n`);
  rmSync(profile, { recursive: true, force: true });
  rmSync(home, { recursive: true, force: true });
  return { id, admitted: true, admission, code, attempt };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const [id, ...rest] = process.argv.slice(2);
  const flag = (name, fallback) => { const i = rest.indexOf(name); return i >= 0 ? rest[i + 1] : fallback; };
  const outcome = await runScenario({ id, out: flag('--out', join(proofDir, 'results', 'raw')), skip: (flag('--skip', '') || '').split(',').filter(Boolean), attempt: Number(flag('--attempt', '1')) });
  console.log(JSON.stringify(outcome));
  process.exit(outcome.admitted ? outcome.code : 6);
}
