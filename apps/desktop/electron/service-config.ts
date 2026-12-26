import { randomUUID } from 'node:crypto';
import { readFile, mkdir, writeFile, rename } from 'node:fs/promises';
import { join } from 'node:path';
import type { ServiceConfigStatus, ServiceDomain } from '@hq/contracts/services';

const rejected = (): ServiceConfigStatus => ({ configured: false, policy: 'rejected', transport: null });
const absent = (): ServiceConfigStatus => ({ configured: false, policy: 'ok', transport: null });
export function endpoint(value: unknown): URL | null {
  if (typeof value !== 'string') return null;
  try {
    const url = new URL(value);
    if (url.username || url.password || url.search || url.hash) return null;
    if (url.protocol !== 'https:' && !(url.protocol === 'http:' && ['127.0.0.1', '[::1]', 'localhost'].includes(url.hostname))) return null;
    return new URL(url.origin);
  } catch { return null; }
}
export function isDomain(value: unknown): value is ServiceDomain { return value === 'social' || value === 'work'; }
export interface ServiceConfig {
  get(domain: ServiceDomain): URL | null;
  status(domain: unknown): ServiceConfigStatus;
  set(input: unknown): Promise<ServiceConfigStatus>;
}
/**
 * Endpoints exist only in main memory and its private userData file; status has no address.
 *
 * A service keeps one address until HQ closes: edits waiting to be sent, retries and open pages were all made for it. A
 * different address is saved for the next start and `status` says so. The first address is used at once, because nothing
 * was made for another one. An address that is refused or cannot be saved changes nothing.
 */
export async function openServiceConfig(root: string): Promise<ServiceConfig> {
  const path = join(root, 'service-config.json');
  type Addresses = Partial<Record<ServiceDomain, string | null>>;
  let saved: Addresses = {};
  try {
    const file: unknown = JSON.parse(await readFile(path, 'utf8'));
    if (file && typeof file === 'object') for (const domain of ['social', 'work'] as const) {
      if (Object.hasOwn(file, domain)) {
        const value = (file as Record<string, unknown>)[domain];
        saved[domain] = endpoint(value)?.origin ?? null;
      }
    }
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'ENOENT') saved = { social: null, work: null };
  }
  const inUse: Addresses = { ...saved };
  const bindings: Readonly<Record<ServiceDomain, string>> = { social: randomUUID(), work: randomUUID() };
  let queue = Promise.resolve();
  const status = (domain: unknown): ServiceConfigStatus => {
    if (!isDomain(domain)) return rejected();
    if (!Object.hasOwn(inUse, domain)) return absent();
    const url = endpoint(inUse[domain]);
    return url ? { configured: true, policy: 'ok', transport: url.protocol === 'https:' ? 'https' : 'loopback-http', binding: bindings[domain],
      ...(saved[domain] === inUse[domain] ? {} : { restart: true as const }) } : rejected();
  };
  return {
    get: (domain) => endpoint(inUse[domain]), status,
    set(input) {
      let result: ServiceConfigStatus = rejected();
      const run = queue.then(async () => {
        if (!input || typeof input !== 'object' || Array.isArray(input)) return;
        const p = input as Record<string, unknown>;
        if (!isDomain(p.domain) || Object.keys(p).sort().join(',') !== 'baseUrl,domain') return;
        const domain = p.domain, origin = endpoint(p.baseUrl)?.origin;
        if (!origin) return;
        const next = { ...saved, [domain]: origin };
        try {
          await mkdir(root, { recursive: true, mode: 0o700 });
          await writeFile(path + '.tmp', JSON.stringify(next), { mode: 0o600 });
          await rename(path + '.tmp', path);
          saved = next;
          inUse[domain] ??= origin;
          result = status(domain);
        } catch { /* Sanitized failure; no path or URL crosses IPC. */ }
      });
      queue = run.catch(() => {});
      return run.then(() => result);
    },
  };
}
