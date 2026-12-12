import { openSync, closeSync, fstatSync, readSync, writeFileSync, fsyncSync, renameSync, rmSync } from 'node:fs';
import { dirname, basename, join } from 'node:path';
import { randomUUID } from 'node:crypto';
import { CliError, usage } from './transport.ts';
export const MAX_RESULT_FILE_BYTES = 32 * 1024 * 1024;
export function readJSON(path: string, limit = 4 * 1024 * 1024): any {
  let fd: number | undefined;
  try {
    fd = openSync(path, 'r');
    const stat = fstatSync(fd);
    if (stat.isFile() && stat.size > limit) throw usage('Input file exceeds its size limit.');
    const chunks: Buffer[] = [];
    let size = 0;
    const chunkSize = stat.isFile() ? Math.min(limit + 1, Math.max(stat.size + 1, 1024)) : Math.min(limit + 1, 65536);
    while (true) {
      const remaining = limit + 1 - size;
      const buf = Buffer.allocUnsafe(Math.min(chunkSize, remaining));
      const count = readSync(fd, buf, 0, buf.length, null);
      if (!count) break;
      size += count;
      if (size > limit) throw usage('Input file exceeds its size limit.');
      chunks.push(count === buf.length ? buf : buf.subarray(0, count));
    }
    const raw = chunks.length === 0 ? Buffer.alloc(0) : chunks.length === 1 ? chunks[0] : Buffer.concat(chunks, size);
    return JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(raw));
  } catch (error) {
    if (error instanceof CliError) throw error;
    throw usage(error instanceof SyntaxError ? 'Input file must contain valid JSON.' : 'Cannot read a bounded UTF-8 JSON input file.');
  }
  finally { if (fd !== undefined) closeSync(fd); }
}
export function atomicJSON(path: string, value: unknown): void {
  const temp = join(dirname(path), `.${basename(path)}.${randomUUID()}.tmp`);
  let fd: number | undefined;
  const cleanup = () => { if (fd !== undefined) { closeSync(fd); fd = undefined; } rmSync(temp, { force: true }); };
  const interrupt = () => { cleanup(); process.exit(130); };
  const terminate = () => { cleanup(); process.exit(143); };
  process.once('SIGINT', interrupt); process.once('SIGTERM', terminate);
  try {
    fd = openSync(temp, 'wx', 0o600);
    writeFileSync(fd, JSON.stringify(value) + '\n'); fsyncSync(fd); closeSync(fd); fd = undefined;
    renameSync(temp, path);
    syncDirectory(dirname(path));
  } catch { throw usage('Could not atomically write the caller-owned intent file.', 'intent_file'); }
  finally {
    cleanup();
    // A signal that arrives during this synchronous write is dispatched on a later
    // poll phase. Keep the handlers until then; removing them now would drop it.
    setImmediate(() => setImmediate(() => { process.removeListener('SIGINT', interrupt); process.removeListener('SIGTERM', terminate); }));
  }
}
// Persist the rename itself; platforms that cannot sync a directory keep file-level durability.
function syncDirectory(path: string): void {
  let fd: number | undefined;
  try { fd = openSync(path, 'r'); fsyncSync(fd); }
  catch (error) { if (!['EISDIR', 'EPERM', 'EINVAL', 'ENOTSUP'].includes((error as { code?: string }).code ?? '')) throw error; }
  finally { if (fd !== undefined) closeSync(fd); }
}
