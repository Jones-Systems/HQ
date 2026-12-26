import { execFile } from 'node:child_process';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { promisify } from 'node:util';
import { randomId, readOrNull, unlinkIfPresent } from './durable.ts';
import { StoreError } from './errors.ts';
import { errorCode, type StoreFs } from './fs.ts';
import { canonicalBytes } from './jcs.ts';
import { LOCK_FORMAT, TEMP_PREFIX } from './layout.ts';

const LOCK_TEMP_PREFIX = `${TEMP_PREFIX}lock-`;

/** Lock nonces held by open stores in this process; a same-pid lock without one is stale. */
const heldInProcess = new Set<string>();

export interface LockOptions {
  readonly fs: StoreFs;
  readonly root: string;
  readonly lockPath: string;
  readonly pid: number;
  readonly isProcessAlive: (pid: number) => boolean;
  /** Names the current start of the computer, or null when it can't be told. */
  readonly bootId: () => Promise<string | null>;
}

export function defaultIsProcessAlive(pid: number): boolean {
  try {
    process.kill(pid, 0);
    return true;
  } catch (error) {
    return errorCode(error) !== 'ESRCH';
  }
}

/** A name for a start of the computer, or null for anything that cannot be one. */
const bootName = (value: unknown): string | null => (typeof value === 'string' && /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(value) ? value : null);

/** The system's own name for this start of the computer. Unlike a time, no change of the clock affects it. */
export async function defaultBootId(): Promise<string | null> {
  try {
    const text = process.platform === 'linux' ? await readFile('/proc/sys/kernel/random/boot_id', 'utf8')
      : process.platform === 'darwin' ? (await promisify(execFile)('/usr/sbin/sysctl', ['-n', 'kern.bootsessionuuid'], { timeout: 5_000 })).stdout : '';
    return bootName(text.trim());
  } catch {
    return null;
  }
}

/**
 * Single-writer lock. The lock file is written completely under a temp name and then hard-linked
 * into place, so it is either absent or whole. Returns the release function.
 *
 * A lock whose process is certainly gone is taken over; in any doubt it stays. Its one successor is
 * the process that links its own lock under a name made from the gone one's nonce. Only that process
 * may replace the lock file, which is never removed meanwhile, and it has a successor in the same way
 * if it stops halfway. So whoever is overtaken finds that it does not come last, and gives up.
 */
export async function acquireLock(options: LockOptions): Promise<() => Promise<void>> {
  const nonce = randomId();
  const boot = bootName(await options.bootId());
  const { fs, lockPath } = options;
  const temp = join(options.root, `${LOCK_TEMP_PREFIX}${nonce}`);
  const successorPath = (holder: Holder) => join(options.root, `${LOCK_TEMP_PREFIX}after-${holder.nonce}`);
  let claimed: string | null = null;
  await fs.writeNew(temp, canonicalBytes({ format: LOCK_FORMAT, pid: options.pid, nonce, boot }));
  heldInProcess.add(nonce);
  try {
    await fs.fsyncFile(temp);
    for (;;) {
      const holders = await line();
      const last = holders.at(-1);
      if (last?.nonce === nonce) {
        if (claimed) await fs.rename(temp, lockPath);
        else await fs.unlink(temp);
        for (const gone of holders.slice(0, -1)) await unlinkIfPresent(fs, successorPath(gone));
        return release;
      }
      if (last && (claimed || isLive(last, options, boot, 'lock'))) throw new StoreError('locked', 'Another writer holds the store lock', { pid: last.pid });
      const path = last ? successorPath(last) : lockPath;
      try {
        await fs.link(temp, path);
        if (last) claimed = path;
      } catch (error) {
        // Another process was faster. It is in the line now.
        if (errorCode(error) !== 'EEXIST') throw error;
      }
    }
  } catch (error) {
    heldInProcess.delete(nonce);
    for (const path of [temp, claimed]) if (path) await unlinkIfPresent(fs, path).catch(() => false);
    throw error;
  }

  /** The lock's holder and those who took over from it, each from the one before. The last one holds it. */
  async function line(): Promise<Holder[]> {
    const holders: Holder[] = [];
    for (let path = lockPath; ; path = successorPath(holders.at(-1)!)) {
      const bytes = await readOrNull(fs, path);
      if (!bytes) return holders;
      const holder = parseLock(bytes);
      if (!holder) throw new StoreError('locked', 'The store lock file is unreadable; refusing to reclaim it');
      holders.push(holder);
    }
  }

  async function release(): Promise<void> {
    try {
      const holder = parseLock(await readOrNull(fs, lockPath));
      if (holder?.nonce === nonce) await fs.unlink(lockPath);
    } finally {
      heldInProcess.delete(nonce);
    }
  }
}

interface Holder {
  readonly pid: number;
  readonly nonce: string;
  readonly boot: string | null;
}

function isLive(holder: Holder, options: LockOptions, boot: string | null, kind: 'lock' | 'temp'): boolean {
  // A temp can already be visible before writeNew returns and registers its nonce.
  if (holder.pid === options.pid && kind === 'lock') return heldInProcess.has(holder.nonce);
  // After a power cut or a forced restart the lock stays, and another process often gets the same number.
  if (boot !== null && holder.boot !== null && holder.boot !== boot) return false;
  return holder.pid === options.pid || options.isProcessAlive(holder.pid);
}

/** Contenders create lock temps before taking LOCK. Incomplete payloads may still be in flight. */
export async function canSweepRootTemp(options: LockOptions, name: string): Promise<boolean> {
  if (!name.startsWith(LOCK_TEMP_PREFIX)) return true;
  const holder = parseLock(await readOrNull(options.fs, join(options.root, name)));
  return holder !== null && !isLive(holder, options, bootName(await options.bootId()), 'temp');
}

function parseLock(bytes: Uint8Array | null): Holder | null {
  if (!bytes) return null;
  try {
    const value: unknown = JSON.parse(new TextDecoder().decode(bytes));
    if (typeof value !== 'object' || value === null) return null;
    const record = value as Record<string, unknown>;
    if (record.format !== LOCK_FORMAT || !Number.isSafeInteger(record.pid) || typeof record.nonce !== 'string' || !/^[\w-]{1,64}$/.test(record.nonce)) return null;
    // Versions before this one did not write `boot`.
    return { pid: record.pid as number, nonce: record.nonce, boot: bootName(record.boot) };
  } catch {
    return null;
  }
}
