import { constants, type BigIntStats, type Dirent } from 'node:fs';
import { lstat, open, opendir, realpath } from 'node:fs/promises';
import { isAbsolute, join, parse, resolve, sep } from 'node:path';

export const STUDIO_BUILD_LIMITS = Object.freeze({
  roots: 32, entries: 4096, directoryEntries: 1024, files: 256,
  pngBytes: 16 * 1024 * 1024, metadataBytes: 256 * 1024, totalBytes: 256 * 1024 * 1024,
  edge: 16_384, pixels: 33_554_432,
});

export type StudioBuildIssue = 'limit' | 'unsafe-entry' | 'changed' | 'missing-file' | 'unreadable'
  | 'invalid-png' | 'invalid-metadata';

export class Refusal extends Error {
  readonly issue: StudioBuildIssue;
  constructor(issue: StudioBuildIssue) { super(issue); this.issue = issue; }
}

export function issueOf(error: unknown): StudioBuildIssue {
  if (error instanceof Refusal) return error.issue;
  return (error as NodeJS.ErrnoException)?.code === 'ENOENT' ? 'missing-file' : 'unreadable';
}

export interface Budget { entries: number; files: number; totalBytes: number }
export interface Directory { path: string; stat: BigIntStats; parent?: Directory }
export interface FileTarget { folder: Directory; name: string; stat: BigIntStats }

export function segment(name: string): boolean {
  return !!name && name.length <= 255 && name.trim() === name && !name.startsWith('.') && !name.endsWith('.')
    && !name.includes('..') && !/[\\/:%?#\p{C}\uFFFD]/u.test(name);
}

const collator = new Intl.Collator('en', { numeric: true, sensitivity: 'base' });
export function natural(a: string, b: string): number {
  return collator.compare(a, b) || (a < b ? -1 : a > b ? 1 : 0);
}

function sameNode(a: BigIntStats, b: BigIntStats): boolean {
  return a.dev === b.dev && a.ino === b.ino && a.birthtimeNs === b.birthtimeNs;
}

export async function checkDirectory(folder: Directory, checkReal = true): Promise<void> {
  const chain: Directory[] = [];
  for (let current: Directory | undefined = folder; current; current = current.parent) chain.push(current);
  const [stats, real] = await Promise.all([
    Promise.all(chain.map(dir => lstat(dir.path, { bigint: true }))),
    checkReal ? realpath(folder.path) : Promise.resolve(folder.path),
  ]);
  for (let i = 0; i < chain.length; i++) {
    const current = stats[i]!;
    if (!current.isDirectory() || !sameNode(chain[i]!.stat, current)) throw new Refusal('changed');
  }
  if (real !== folder.path) throw new Refusal('changed');
}

export async function selectedRoot(path: string): Promise<Directory> {
  if (!(constants.O_NOFOLLOW > 0) || !(constants.O_NONBLOCK > 0) || !isAbsolute(path)) throw new Refusal('unsafe-entry');
  const clean = path.endsWith(sep) ? path.slice(0, -1) : path;
  if (clean !== resolve(path) || clean === parse(path).root || clean.includes('\0')) throw new Refusal('unsafe-entry');
  const stat = await lstat(clean, { bigint: true });
  if (!stat.isDirectory() || await realpath(clean) !== clean) throw new Refusal('unsafe-entry');
  return { path: clean, stat };
}

export async function child(parent: Directory, name: string): Promise<Directory> {
  if (name !== '.hq' && !segment(name)) throw new Refusal('unsafe-entry');
  const path = join(parent.path, name);
  const stat = await lstat(path, { bigint: true });
  if (!stat.isDirectory() || await realpath(path) !== path) throw new Refusal('unsafe-entry');
  return { path, stat, parent };
}

export async function entries(folder: Directory, budget: Budget): Promise<Dirent[]> {
  if (budget.entries <= 0) throw new Refusal('limit');
  await checkDirectory(folder);
  const result: Dirent[] = [];
  for await (const entry of await opendir(folder.path)) {
    if (budget.entries <= 0 || result.length >= STUDIO_BUILD_LIMITS.directoryEntries) throw new Refusal('limit');
    budget.entries--;
    result.push(entry);
  }
  await checkDirectory(folder);
  return result.sort((a, b) => natural(a.name, b.name));
}

function checkFile(before: BigIntStats, now: BigIntStats): void {
  if (!now.isFile() || now.nlink !== 1n || !sameNode(before, now) || now.size !== before.size
    || now.ctimeNs !== before.ctimeNs || now.mtimeNs !== before.mtimeNs) throw new Refusal('changed');
}

/** A list reserves bytes before reading, including for a file that turns out to be invalid. */
export async function inspect(base: Directory, parts: readonly string[], maxBytes: number, budget: Budget): Promise<FileTarget> {
  if (budget.files <= 0) throw new Refusal('limit');
  budget.files--;
  if (!parts.length || !parts.every(segment)) throw new Refusal('unsafe-entry');
  let folder = base;
  for (const part of parts.slice(0, -1)) folder = await child(folder, part);
  const name = parts.at(-1)!;
  const stat = await lstat(join(folder.path, name), { bigint: true });
  if (!stat.isFile() || stat.nlink !== 1n) throw new Refusal('unsafe-entry');
  if (stat.size < 0n || stat.size > BigInt(Math.min(maxBytes, budget.totalBytes))) throw new Refusal('limit');
  budget.totalBytes -= Number(stat.size);
  return { folder, name, stat };
}

export async function readTarget({ folder, name, stat }: FileTarget): Promise<Uint8Array> {
  const path = join(folder.path, name);
  async function recheck() {
    const [, fileStat, real] = await Promise.all([
      checkDirectory(folder, false),
      lstat(path, { bigint: true }),
      realpath(path),
    ]);
    checkFile(stat, fileStat);
    if (real !== path) throw new Refusal('changed');
  }
  await recheck();
  const handle = await open(path, constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK);
  try {
    checkFile(stat, await handle.stat({ bigint: true }));
    await recheck();
    const bytes = new Uint8Array(Number(stat.size));
    let offset = 0, reads = 0;
    while (offset < bytes.length) {
      if (++reads > 4096) throw new Refusal('limit');
      const { bytesRead } = await handle.read(bytes, offset, bytes.length - offset, offset);
      if (!bytesRead) throw new Refusal('changed');
      offset += bytesRead;
    }
    if ((await handle.read(new Uint8Array(1), 0, 1, offset)).bytesRead) throw new Refusal('changed');
    checkFile(stat, await handle.stat({ bigint: true }));
    await recheck();
    return bytes;
  } finally {
    await handle.close();
  }
}
