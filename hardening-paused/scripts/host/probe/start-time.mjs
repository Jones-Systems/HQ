import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
const [electron, main, bare] = process.argv.slice(2);
async function once(entry, mark) {
  const dir = mkdtempSync('/dev/shm/hq-start-'), t = performance.now();
  const child = spawn(electron, ['--no-sandbox', '--disable-gpu', entry], { env: { ...process.env, HQ_USER_DATA_DIR: dir, HQ_QUALIFY_SHUTDOWN: '1' }, stdio: ['ignore', 'pipe', 'pipe'] });
  const ms = await new Promise(done => { let text = ''; const see = b => { text += b; if (text.includes(mark)) done(performance.now() - t); }; child.stdout.on('data', see); child.stderr.on('data', see); setTimeout(() => done(NaN), 10_000).unref(); });
  child.kill('SIGKILL'); await new Promise(r => child.once('close', r)); rmSync(dir, { recursive: true, force: true }); return Math.round(ms);
}
for (const [name, entry, mark] of [['bare', bare, 'PROBE bare done'], ['hq', main, 'HQ-SHUTDOWN renderer-created']]) { const runs = []; for (let i = 0; i < 6; i++) runs.push(await once(entry, mark)); console.log(name, runs.join(' '), 'ms'); }
