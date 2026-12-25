import { execFile } from 'node:child_process';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { promisify } from 'node:util';
import { randomId, readOrNull, unlinkIfPresent } from './durable.ts';
import { StoreError } from './errors.ts';
import { errorCode, type StoreFs } from './fs.ts';
import { canonicalBytes } from './jcs.ts';
import { LOCK_FORMAT, TEMP_PREFIX } from './layout.ts';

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
    return errorCode(error) === 'EPERM';
  }
}

/** The system's own name for this start of the computer. Unlike a time, no change of the clock affects it. */
export async function defaultBootId(): Promise<string | null> {
  try {
    const text = process.platform === 'linux' ? await readFile('/proc/sys/kernel/random/boot_id', 'utf8')
      : process.platform === 'darwin' ? (await promisify(execFile)('/usr/sbin/sysctl', ['-n', 'kern.bootsessionuuid'], { timeout: 5_000 })).stdout : '';
    return text.trim() || null;
  } catch {
    return null;
  }
}

/**
 * Single-writer lock. The lock file is written completely under a temp name and then hard-linked
 * into place, so it is either absent or whole. A lock whose process is certainly gone is reclaimed;
 * in any doubt it stays. Returns the release function.
 */
export async function acquireLock(options: LockOptions): Promise<() => Promise<void>> {
  const nonce = randomId();
  const boot = await options.bootId();
  const body = canonicalBytes({ format: LOCK_FORMAT, pid: options.pid, nonce, boot });
  const { fs, lockPath } = options;
  const temp = join(options.root, `${TEMP_PREFIX}lock-${nonce}`);
  await fs.writeNew(temp, body);
  heldInProcess.add(nonce);
  try {
    for (let attempt = 0; attempt < 2; attempt += 1) {
      try {
        await fs.link(temp, lockPath);
        await fs.unlink(temp);
        return release;
      } catch (error) {
        if (errorCode(error) !== 'EEXIST' || attempt > 0) throw error;
        const holder = parseLock(await readOrNull(fs, lockPath));
        const live = holder !== null && (holder.pid === options.pid ? heldInProcess.has(holder.nonce)
          // After a power cut or a forced restart the lock stays, and another process often gets the same number.
          : options.isProcessAlive(holder.pid) && !(boot !== null && holder.boot !== null && holder.boot !== boot));
        if (live) throw new StoreError('locked', 'Another writer holds the store lock', { pid: holder.pid });
        if (holder === null) throw new StoreError('locked', 'The store lock file is unreadable; refusing to reclaim it');
        await unlinkIfPresent(fs, lockPath);
      }
    }
    throw new StoreError('locked', 'Could not acquire the store lock');
  } catch (error) {
    heldInProcess.delete(nonce);
    await unlinkIfPresent(fs, temp).catch(() => false);
    throw error;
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

function parseLock(bytes: Uint8Array | null): { pid: number; nonce: string; boot: string | null } | null {
  if (!bytes) return null;
  try {
    const value: unknown = JSON.parse(new TextDecoder().decode(bytes));
    if (typeof value !== 'object' || value === null) return null;
    const record = value as Record<string, unknown>;
    if (record.format !== LOCK_FORMAT || !Number.isSafeInteger(record.pid) || typeof record.nonce !== 'string') return null;
    // Versions before this one did not write `boot`.
    return { pid: record.pid as number, nonce: record.nonce, boot: typeof record.boot === 'string' ? record.boot : null };
  } catch {
    return null;
  }
}
