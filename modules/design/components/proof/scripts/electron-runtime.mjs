// Extracts an ALREADY-CACHED official Electron zip into a new, empty scratch directory. It downloads
// nothing, installs nothing and needs no elevation. The zip's SHA-256 must equal the value published in
// the official release's SHASUMS256.txt (pinned below for the version used in the recorded runs).
//
//   node scripts/electron-runtime.mjs [zip] [destination]
//
// Defaults: the 44.4.5 zip in ~/.cache/electron and /tmp/hqd-sandbox-proof/electron-44.4.5.
// The lockfile at fa244847 pins electron 44.9.0, whose binary was NOT present on the host, so the runs
// used 44.4.5 (same major, Chromium 152.0.7977.130). That variance is part of the evidence limits.
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readdirSync, readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

export const PINNED = { version: '44.4.5', sha256: '04586a0ec46c3283fbdaef85530f561f71f0b5e136ad0cb9ef63683615609780' };

export function extract(zip, destination) {
  const digest = createHash('sha256').update(readFileSync(zip)).digest('hex');
  if (digest !== PINNED.sha256) throw new Error(`zip sha256 ${digest} does not equal the official ${PINNED.version} checksum`);
  mkdirSync(destination, { recursive: true });
  if (readdirSync(destination).length > 0) throw new Error(`${destination} is not empty; use a new directory`);
  execFileSync('unzip', ['-q', zip, '-d', destination]);
  return join(destination, 'electron');
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const zip = process.argv[2] ?? join(homedir(), '.cache/electron/bfa62fe1b54e5e709b522b5f731c7644136b8ab3a8123f8d2facc4ecf2b925fe/electron-v44.4.5-linux-x64.zip');
  const destination = process.argv[3] ?? '/tmp/hqd-sandbox-proof/electron-44.4.5';
  if (!existsSync(zip)) { console.error(`cached zip not found: ${zip}`); process.exit(2); }
  console.log(extract(zip, destination));
}
