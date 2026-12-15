/**
 * An in-memory stand-in for the desktop host's Design storage service, used only by the sample workspace.
 *
 * It answers the same document, blob and event routes as the real host, so the production composition runs over it
 * unchanged. Nothing is written anywhere durable: the maps live and die with this object, which lives and dies with
 * the session. Every route it does not implement (importing files, exporting, enrolled folders) answers
 * `unavailable`, so the sample cannot reach the disk, a folder or the network.
 */
import type { DesignServiceParams, DesignServiceRoute, DesignServiceTransport, DesignServiceValues, DesignStorageResult, StoredDocument } from '@hq/contracts/services';
import { authoringDigest, sha256Hex } from '../canonical.ts';
import { DESIGN_HELD_FEATURES } from '../capabilities.ts';

export interface MemoryTransport {
  readonly transport: DesignServiceTransport;
  /** Every route called, in order; lets a test prove which routes were (not) used. */
  readonly calls: readonly DesignServiceRoute[];
  /** Number of document, blob and event writes accepted. */
  writes(): number;
}

export function createMemoryTransport(): MemoryTransport {
  const documents = new Map<string, StoredDocument>();
  const blobs = new Map<string, Uint8Array>();
  const streams = new Map<string, { seq: number; payload: unknown; clientEventId: string | undefined }[]>();
  const calls: DesignServiceRoute[] = [];
  let writes = 0;
  const clone = <T>(value: T): T => value instanceof Uint8Array ? new Uint8Array(value) as T : structuredClone(value);
  const ok = <R extends DesignServiceRoute>(value: unknown): DesignStorageResult<DesignServiceValues[R]> => ({ ok: true, value: clone(value) as DesignServiceValues[R] });

  const transport: DesignServiceTransport = {
    async call<R extends DesignServiceRoute>(route: R, params: DesignServiceParams[R]): Promise<DesignStorageResult<DesignServiceValues[R]>> {
      calls.push(route);
      switch (route) {
        case 'doc.list': {
          const { prefix } = params as DesignServiceParams['doc.list'];
          return ok([...documents.keys()].filter((key) => key.startsWith(prefix)).sort());
        }
        case 'doc.get':
          return ok(documents.get((params as DesignServiceParams['doc.get']).key) ?? null);
        case 'doc.put': {
          const input = params as DesignServiceParams['doc.put'];
          const value = clone(input.value);
          const valueDigest = await authoringDigest(value);
          const old = documents.get(input.key);
          if (input.expectedRevision !== undefined && input.expectedRevision !== (old?.revision ?? null)) return { ok: false, kind: 'conflict' };
          const stored: StoredDocument = {
            namespace: 'workspace', key: input.key, revision: (old?.revision ?? 0) + 1,
            valueDigest, updatedAt: new Date().toISOString(), value,
          } as StoredDocument;
          documents.set(input.key, stored);
          writes += 1;
          return ok(stored);
        }
        case 'blob.put': {
          const input = params as DesignServiceParams['blob.put'];
          const digest = `sha256:${await sha256Hex(input.bytes)}`;
          if (digest !== input.expectedDigest) return { ok: false, kind: 'invalid' };
          blobs.set(digest, new Uint8Array(input.bytes));
          writes += 1;
          return ok({ digest, bytes: input.bytes.byteLength });
        }
        case 'blob.get':
          return ok(blobs.get((params as DesignServiceParams['blob.get']).digest) ?? null);
        case 'blob.has':
          return ok(blobs.has((params as DesignServiceParams['blob.has']).digest));
        case 'event.append': {
          const input = params as DesignServiceParams['event.append'];
          const log = streams.get(input.stream) ?? [];
          const existing = input.clientEventId === undefined ? undefined : log.find((event) => event.clientEventId === input.clientEventId);
          if (existing) return ok({ seq: existing.seq, payload: existing.payload });
          const event = { seq: log.length + 1, payload: clone(input.payload), clientEventId: input.clientEventId };
          log.push(event);
          streams.set(input.stream, log);
          writes += 1;
          return ok({ seq: event.seq, payload: event.payload });
        }
        case 'event.read': {
          const log = streams.get((params as DesignServiceParams['event.read']).stream) ?? [];
          return ok({ events: log.map(({ seq, payload }) => ({ seq, payload })), status: { state: 'ok' } });
        }
        case 'cache.get':
          return ok(null);
        case 'design.capabilities':
          return ok({ imports: 'disabled', pick: 'disabled', export: 'disabled', held: DESIGN_HELD_FEATURES });
        default:
          return { ok: false, kind: 'unavailable' };
      }
    },
  };
  return { transport, calls, writes: () => writes };
}
