import { record } from '../services.js';
import { environmentIdentity, jonesId, liveRead, safeLabel, timestamp } from './identity.js';
import type { McpClient } from './wire.js';

const PAGE_SIZE = 100;
const MAX_PAGES = 10;
const MAX_BYTES = 16 * 1024 * 1024;

interface Project extends Record<string, unknown> {
  readonly id: string;
  readonly title: string;
  readonly createdAt: string;
}

interface ProjectScope {
  readonly client: McpClient;
  current(): boolean;
  checkIdentity(identity: ReturnType<typeof environmentIdentity>): void;
}

/** Project pages carry no required environment stamp. Fence each read on the same connection. */
export async function readProjectInventory(scope: ProjectScope) {
  const signal = AbortSignal.timeout(20_000);
  async function read(tool: 't3_environment_read' | 't3_project_list', args: Record<string, unknown>) {
    if (!scope.current()) throw Error('Profile changed');
    signal.throwIfAborted();
    const value = await scope.client.call(tool, args, signal);
    signal.throwIfAborted();
    if (!scope.current()) throw Error('Profile changed');
    return value;
  }
  async function environment() {
    const value = await read('t3_environment_read', {});
    if (!record(value) || !jonesId(value.environmentId) || !liveRead(value, value.environmentId)
      || !safeLabel(value.serverVersion)) throw Error('Environment unavailable');
    const identity = environmentIdentity(value);
    scope.checkIdentity(identity);
    return { environmentId: value.environmentId, serverVersion: value.serverVersion, identity };
  }

  const start = await environment();
  const projects: Project[] = [];
  const seen = new Set<string>();
  let cursor = 0, bytes = 0;
  for (let page = 0; page < MAX_PAGES; page++) {
    const value = await read('t3_project_list', { limit: PAGE_SIZE, ...(cursor ? { cursor } : {}) });
    if (!liveRead(value, start.environmentId) || !Array.isArray(value.projects) || value.projects.length > PAGE_SIZE
      || (value.projects.length === 0 && (cursor !== 0 || value.nextCursor !== null))
      || (value.nextCursor !== null && (typeof value.nextCursor !== 'number' || value.nextCursor !== cursor + value.projects.length))) {
      throw Error('Invalid project page');
    }
    bytes += Buffer.byteLength(JSON.stringify(value));
    if (bytes > MAX_BYTES) throw Error('Project inventory oversized');
    for (const item of value.projects) {
      if (!liveRead(item, start.environmentId) || !jonesId(item.id) || seen.has(item.id)) throw Error('Invalid project identity');
      seen.add(item.id);
      if (item.deletedAt != null || item.archivedAt != null || item.removedAt != null) continue;
      if (!safeLabel(item.title) || !timestamp(item.createdAt)) throw Error('Invalid project');
      projects.push({ ...item, id: item.id, title: item.title, createdAt: item.createdAt });
    }
    const after = await environment();
    if (after.environmentId !== start.environmentId || after.serverVersion !== start.serverVersion) throw Error('Environment changed');
    if (value.nextCursor === null) return { identity: start.identity, listing: { projects, nextCursor: null } };
    cursor = value.nextCursor;
  }
  throw Error('Project inventory exceeds page limit');
}
