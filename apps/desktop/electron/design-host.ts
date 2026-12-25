import { createHash } from 'node:crypto';
import { join } from 'node:path';
import type { DesignStorageResult, JsonValue, StoredDocument } from '@hq/contracts/services';
import type { BlobDigest, BlobRef, EventRead, ImportWriteOp } from '@hq/contracts/design-records';
import { ReadersWriterGate } from './readers-writer-gate.js';
import type { SaveBytes } from './save-dialog.js';
import type { ImportPickerResult as ImportPickResult } from './import-picker.js';
import { jsonValue, keys, record } from './services.js';

type NodeResult = { readonly ok: true; readonly value: unknown } | { readonly ok: false; readonly kind: 'unavailable'; readonly reason: string };
const publicResult = (result: NodeResult): DesignStorageResult<unknown> => result.ok ? result : result.reason === 'disabled' ? disabled() : { ok: false, kind: 'unavailable' };
function exportBuildFailure(error: unknown): DesignStorageResult<never> {
  return { ok: false, kind: error instanceof Error && error.name === 'ExportProjectionError' ? 'invalid' : 'unavailable' };
}
interface WorkspaceRecords {
  getDocument(key: string): Promise<StoredDocument | null>;
  putDocument(key: string, value: JsonValue, options?: { readonly expectedRevision?: number | null }): Promise<StoredDocument>;
  listDocuments(prefix?: string): Promise<readonly string[]>;
  putBlob(bytes: Uint8Array, options?: { readonly expectedDigest?: BlobDigest }): Promise<BlobRef>;
  getBlob(digest: string): Promise<Uint8Array | null>;
  hasBlob(digest: string): Promise<boolean>;
  appendEvent(stream: string, event: { readonly type: string; readonly payload: JsonValue; readonly clientEventId?: string }): Promise<{ readonly seq: number; readonly payload: JsonValue }>;
  readEvents(stream: string): Promise<EventRead>;
}
export interface DesignStore {
  readonly transactions: {
    readonly workspace: WorkspaceRecords;
    readonly status: { readonly accepted: boolean; readonly state: string };
    recover(): Promise<{ readonly ok: boolean; readonly reason?: string }>;
    commit(ops: readonly ImportWriteOp[]): Promise<NodeResult>;
    repair(txnId: string): Promise<NodeResult>;
    diagnostics(): Promise<NodeResult>;
  };
  readonly exportBundle: {
    readonly status: { readonly state: string; readonly reason?: string };
    preview(exportedAt: string): Promise<NodeResult>;
    build(exportedAt: string): Promise<NodeResult>;
  };
  readonly workspace: {
    getDocument(key: string): Promise<StoredDocument | null>;
    putDocument(key: string, value: JsonValue, options?: { readonly expectedRevision?: number | null }): Promise<StoredDocument>;
    listDocuments(prefix?: string): Promise<readonly string[]>;
  };
  readonly cache: { getDocument(key: string): Promise<StoredDocument | null>; putDocument(key: string, value: JsonValue): Promise<StoredDocument> };
  close(): Promise<void>;
}
export const DOCUMENT_ROOTS = ['design/projects/', 'design/components/', 'design/flows/', 'design/compare/', 'design/annotations/', 'design.canvas.arrangement.v1/', 'design/requests/', 'design/connector/outbox/', 'design/connector/evidence/', 'design/references/'] as const;
export const TASTE_JOURNAL_KEY = 'design/taste/journal.v1';
export const DESIGN_BLOB_CAP = 16 * 1024 * 1024;
const disabled = () => ({ ok: false as const, kind: 'unavailable' as const, reason: 'disabled' as const });
/** Features this build holds back. Fixed: they are owner-held or await qualification, so nothing switches them on at runtime. */
export const DESIGN_HELD_FEATURES = Object.freeze([
  Object.freeze({ feature: 'generation-sources', status: 'held', reason: 'external-access-held' }),
  Object.freeze({ feature: 'component-runner', status: 'held', reason: 'native-qualification-pending' }),
  Object.freeze({ feature: 'jones-code-live-send', status: 'held', reason: 'live-effects-held' }),
] as const);
const digest = (v: unknown): v is BlobDigest => typeof v === 'string' && /^sha256:[0-9a-f]{64}$/.test(v);
const eventType = (stream: unknown) => typeof stream === 'string' && allowedDocumentKey(stream) && stream.startsWith('design/requests/') ? 'requests.event-bytes' : stream === 'design/imports' ? 'imports.event' : null;
export const DESIGN_VALUE_CAP = 2_000_000;
/** Imports documents. `doc.get` and `doc.list` read them; only the atomic `import.commit` writes them, never `doc.put`. */
export const IMPORT_DOCUMENT_ROOTS = ['design/imports/records/', 'design/imports/versions/', 'design/imports/manifests/', 'design/imports/conflicts/', 'design/imports/undo/'] as const;
const IMPORTS_LIST_ROOT = 'design/imports/';
function wellFormedKey(value: unknown): value is string {
  return typeof value === 'string' && value.length <= 256 && value.trim() === value
    && !/[\u0000-\u001f\u007f-\u009f]/u.test(value)
    && !/[\ud800-\udbff](?![\udc00-\udfff])|(?<![\ud800-\udbff])[\udc00-\udfff]/.test(value)
    && !value.split('/').includes('..');
}
/** Keys `doc.put` and ordinary commits may write. Imports documents are deliberately not here. */
export function allowedDocumentKey(value: unknown, prefix = false): value is string {
  return wellFormedKey(value) && DOCUMENT_ROOTS.some(root => value.startsWith(root) && (prefix || value.length > root.length));
}
export function importsDocumentKey(value: unknown, prefix = false): value is string {
  return wellFormedKey(value) && ((prefix && value === IMPORTS_LIST_ROOT)
    || IMPORT_DOCUMENT_ROOTS.some(root => value.startsWith(root) && (prefix || value.length > root.length)));
}
const readableDocumentKey = (value: unknown, prefix = false): value is string => allowedDocumentKey(value, prefix) || importsDocumentKey(value, prefix);
function validImportOps(value: unknown): value is readonly ImportWriteOp[] {
  if (!Array.isArray(value) || !value.length || value.length > 10_000) return false;
  let bytes = 0;
  for (const op of value) {
    if (!record(op) || op.namespace !== 'workspace') return false;
    if (op.op === 'put-document') {
      if (!keys(op, ['op', 'namespace', 'key', 'value', 'expectedRevision']) || !(allowedDocumentKey(op.key) || importsDocumentKey(op.key)) || !jsonValue(op.value)
        || !(op.expectedRevision === null || (typeof op.expectedRevision === 'string' && /^[1-9][0-9]*$/.test(op.expectedRevision) && Number.isSafeInteger(Number(op.expectedRevision))))) return false;
      bytes += Buffer.byteLength(JSON.stringify(op));
    } else if (op.op === 'append-event') {
      if (!keys(op, ['op', 'namespace', 'stream', 'payload', 'expectedSeq']) || !eventType(op.stream) || !jsonValue(op.payload) || !Number.isSafeInteger(op.expectedSeq) || (op.expectedSeq as number) < 0) return false;
      bytes += Buffer.byteLength(JSON.stringify(op));
    } else if (op.op === 'put-blob') {
      if (!keys(op, ['op', 'namespace', 'digest', 'mediaType', 'bytes']) || !digest(op.digest) || !(op.bytes instanceof Uint8Array) || op.bytes.byteLength > DESIGN_BLOB_CAP
        || typeof op.mediaType !== 'string' || !op.mediaType.trim() || op.mediaType.length > 256 || 'sha256:' + createHash('sha256').update(op.bytes).digest('hex') !== op.digest) return false;
      bytes += Buffer.byteLength(JSON.stringify({ ...op, bytes: Buffer.from(op.bytes).toString('base64') }));
    } else return false;
    if (bytes > 64 * 1024 * 1024) return false;
  }
  return true;
}
function checkedDocument(value: StoredDocument | null): StoredDocument | null {
  if (value !== null && (!jsonValue(value.value) || Buffer.byteLength(JSON.stringify(value.value)) > DESIGN_VALUE_CAP)) throw new Error('Unavailable document');
  return value;
}
export async function openEmittedDesignStore(userData: string, options: { readonly imports?: 'disabled' | 'enabled' } = {}): Promise<DesignStore> {
  if (options.imports === 'enabled') {
    const module = await import(new URL('./design-host/modules/design/app/storage/enabled-candidate.js', import.meta.url).href) as { openEnabledDesignStorage(options: { root: string }): Promise<DesignStore> };
    return module.openEnabledDesignStorage({ root: join(userData, 'design-store') });
  }
  const module = await import(new URL('./design-host/modules/design/app/storage/node.js', import.meta.url).href) as { openDesignStorage(options: { root: string }): Promise<DesignStore> };
  return module.openDesignStorage({ root: join(userData, 'design-store') });
}
function pickResult(value: unknown): DesignStorageResult<unknown> {
  if (!record(value)) return { ok: false, kind: 'unavailable' };
  if (value.status === 'canceled') return { ok: true, value: { status: 'canceled' } };
  if (value.status === 'rejected' && typeof value.reason === 'string') return { ok: true, value: { status: 'rejected', reason: value.reason } };
  if (value.status !== 'picked' || !Array.isArray(value.files)) return { ok: false, kind: 'unavailable' };
  const files = [];
  for (const file of value.files) {
    if (!record(file) || typeof file.name !== 'string' || file.mediaType !== 'image/png' || !(file.bytes instanceof Uint8Array)) return { ok: false, kind: 'unavailable' };
    files.push({ name: file.name, mediaType: 'image/png' as const, bytes: new Uint8Array(file.bytes) });
  }
  return { ok: true, value: { status: 'picked', files } };
}
/** Lazy singleton, with an idempotent close that drains every admitted operation before closing. */
export function createDesignHost(open: () => Promise<DesignStore>, save?: SaveBytes, pick?: () => Promise<ImportPickResult>) {
  const gate = new ReadersWriterGate();
  let store: Promise<DesignStore> | undefined, closing = false, closePromise: Promise<void> | undefined;
  const active = new Set<Promise<unknown>>();
  function getStore(): Promise<DesignStore> { return store ??= open().then(async current => {
      try {
        const recovered = await current.transactions.recover();
        if (!recovered.ok && recovered.reason !== 'disabled') throw new Error('Recovery unavailable');
        return current;
      } catch (error) { await current.close(); throw error; }
      // A failed open is not remembered, so trying again can work once the cause (a full disk, for example) is gone.
    }).catch(error => { store = undefined; throw error; }); }
  async function execute(route: unknown, params: unknown): Promise<DesignStorageResult<unknown>> {
    try {
      if (!record(params)) return { ok: false, kind: 'invalid' };
      if (route === 'cache.put') {
        if (!keys(params, ['key', 'value']) || params.key !== 'design.discovery.catalog' || !jsonValue(params.value) || Buffer.byteLength(JSON.stringify(params.value)) > DESIGN_VALUE_CAP) return { ok: false, kind: 'invalid' };
      } else if (route === 'blob.put') {
        if (!keys(params, ['bytes', 'expectedDigest']) || !(params.bytes instanceof Uint8Array) || params.bytes.byteLength > DESIGN_BLOB_CAP || !digest(params.expectedDigest) || 'sha256:' + createHash('sha256').update(params.bytes).digest('hex') !== params.expectedDigest) return { ok: false, kind: 'invalid' };
        params = { bytes: new Uint8Array(params.bytes), expectedDigest: params.expectedDigest };
      } else if (route === 'blob.get' || route === 'blob.has') {
        if (!keys(params, ['digest']) || !digest(params.digest)) return { ok: false, kind: 'invalid' };
      } else if (route === 'event.append' || route === 'event.read') {
        if (!keys(params, route === 'event.read' ? ['stream'] : ['stream', 'payload'], route === 'event.append' ? ['clientEventId'] : []) || !eventType(params.stream)) return { ok: false, kind: 'invalid' };
        if (route === 'event.append' && (!jsonValue(params.payload) || Buffer.byteLength(JSON.stringify(params.payload)) > DESIGN_VALUE_CAP || ('clientEventId' in params && (typeof params.clientEventId !== 'string' || !/^[A-Za-z0-9._:-]{1,160}$/.test(params.clientEventId))))) return { ok: false, kind: 'invalid' };
      } else if (route === 'import.commit') {
        if (!keys(params, ['ops']) || !validImportOps(params.ops)) return { ok: false, kind: 'invalid' };
      } else if (route === 'import.repair') {
        if (!keys(params, ['txnId']) || typeof params.txnId !== 'string' || !/^[a-f0-9]{64}$/.test(params.txnId)) return { ok: false, kind: 'invalid' };
      } else if (route === 'import.status' || route === 'storage.diagnostics' || route === 'import.pick' || route === 'design.capabilities') {
        if (!keys(params, [])) return { ok: false, kind: 'invalid' };
      } else if (route === 'export.preview' || route === 'export.save') {
        if (!keys(params, ['exportedAt']) || typeof params.exportedAt !== 'string' || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?Z$/.test(params.exportedAt) || !Number.isFinite(Date.parse(params.exportedAt))) return { ok: false, kind: 'invalid' };
      } else if (route === 'cache.get') {
        if (!keys(params, ['key']) || params.key !== 'design.discovery.catalog') return { ok: false, kind: 'invalid' };
      } else if (route === 'doc.list') {
        if (!keys(params, ['prefix']) || !readableDocumentKey(params.prefix, true)) return { ok: false, kind: 'invalid' };
      } else if (route === 'doc.get' || route === 'doc.put') {
        if (!keys(params, route === 'doc.put' ? ['key', 'value'] : ['key'], route === 'doc.put' ? ['expectedRevision'] : [])
          || !(params.key === TASTE_JOURNAL_KEY || (route === 'doc.get' ? readableDocumentKey(params.key) : allowedDocumentKey(params.key)))) return { ok: false, kind: 'invalid' };
        if (route === 'doc.put' && (!(!Object.hasOwn(params, 'expectedRevision') || params.expectedRevision === null || (Number.isSafeInteger(params.expectedRevision) && (params.expectedRevision as number) >= 0)) || !jsonValue(params.value) || Buffer.byteLength(JSON.stringify(params.value)) > DESIGN_VALUE_CAP)) return { ok: false, kind: 'invalid' };
      } else return { ok: false, kind: 'invalid' };
    } catch { return { ok: false, kind: 'invalid' }; }
    if (route === 'import.pick') {
      try { return pick ? pickResult(await pick()) : disabled(); } catch { return { ok: false, kind: 'unavailable' }; }
    }
    let current: DesignStore;
    try { current = await getStore(); } catch { return { ok: false, kind: 'unavailable' }; }
    const p = params as Record<string, unknown>;
    try {
      switch (route) {
        // Read-only and storage-free: it reports the opened store's advertised status and what was injected, nothing else.
        // Export needs the save dialog as well as the store, so it is enabled only when both are present.
        case 'design.capabilities': return { ok: true, value: {
          imports: current.transactions.status.accepted ? 'enabled' : 'disabled',
          pick: pick ? 'enabled' : 'disabled',
          export: current.exportBundle.status.state !== 'disabled' && save ? 'enabled' : 'disabled',
          held: DESIGN_HELD_FEATURES.map(item => ({ ...item })),
        } };
        case 'import.commit': return current.transactions.status.accepted ? publicResult(await current.transactions.commit(p.ops as readonly ImportWriteOp[])) : disabled();
        case 'import.status': return current.transactions.status.accepted ? { ok: true, value: current.transactions.status } : disabled();
        case 'import.repair': {
          if (!current.transactions.status.accepted) return disabled();
          const result = await current.transactions.repair(p.txnId as string);
          if (!result.ok) return publicResult(result);
          return { ok: true, value: { txnId: p.txnId, repaired: true } };
        }
        case 'storage.diagnostics': return current.transactions.status.accepted ? publicResult(await current.transactions.diagnostics()) : disabled();
        case 'export.preview': {
          if (current.exportBundle.status.state === 'disabled') return disabled();
          try { return publicResult(await current.exportBundle.preview(p.exportedAt as string)); }
          catch (error) { return exportBuildFailure(error); }
        }
        case 'export.save': {
          if (current.exportBundle.status.state === 'disabled') return disabled();
          if (!save) return { ok: false, kind: 'unavailable' };
          let result: NodeResult;
          try { result = await current.exportBundle.build(p.exportedAt as string); }
          catch (error) { return exportBuildFailure(error); }
          if (!result.ok) return publicResult(result);
          if (!record(result.value) || !(result.value.bytes instanceof Uint8Array)) return { ok: false, kind: 'unavailable' };
          try { return { ok: true, value: await save(result.value.bytes, { defaultPath: 'design-export.json', filters: [{ name: 'Design bundle', extensions: ['json'] }] }) }; }
          catch { return { ok: false, kind: 'unknown' }; }
        }
        case 'cache.put': return { ok: true, value: await current.cache.putDocument(p.key as string, p.value as JsonValue) };
        case 'blob.put': return { ok: true, value: await current.transactions.workspace.putBlob(p.bytes as Uint8Array, { expectedDigest: p.expectedDigest as BlobDigest }) };
        case 'blob.get': {
          const bytes = await current.transactions.workspace.getBlob(p.digest as string);
          if (bytes && (bytes.byteLength > DESIGN_BLOB_CAP || 'sha256:' + createHash('sha256').update(bytes).digest('hex') !== p.digest)) throw new Error('Unavailable blob');
          return { ok: true, value: bytes };
        }
        case 'blob.has': return { ok: true, value: await current.transactions.workspace.hasBlob(p.digest as string) };
        case 'event.append': {
          const event = await current.transactions.workspace.appendEvent(p.stream as string, { type: eventType(p.stream)!, payload: p.payload as JsonValue, ...(p.clientEventId === undefined ? {} : { clientEventId: p.clientEventId as string }) });
          return { ok: true, value: { seq: event.seq, payload: event.payload } };
        }
        case 'event.read': {
          const read = await current.transactions.workspace.readEvents(p.stream as string);
          return { ok: true, value: { events: read.events.map(({ seq, payload }) => ({ seq, payload })), status: read.status } };
        }
        case 'cache.get': return { ok: true, value: checkedDocument(await current.cache.getDocument(p.key as string)) };
        case 'doc.get': return { ok: true, value: checkedDocument(await current.transactions.workspace.getDocument(p.key as string)) };
        case 'doc.list': return { ok: true, value: [...await current.transactions.workspace.listDocuments(p.prefix as string)] };
        default: return { ok: true, value: await current.transactions.workspace.putDocument(p.key as string, p.value as JsonValue, Object.hasOwn(p, 'expectedRevision') ? { expectedRevision: p.expectedRevision as number | null } : {}) };
      }
    } catch (error) {
      const code = record(error) ? error.code : (error instanceof Error && 'code' in error ? error.code : undefined);
      if (!['doc.put', 'cache.put', 'blob.put', 'event.append', 'import.commit', 'import.repair', 'export.save'].includes(String(route)) || code === 'closed') return { ok: false, kind: 'unavailable' };
      if (code === 'conflict') return { ok: false, kind: 'conflict' };
      if (code === 'read-only') return { ok: false, kind: 'read-only' };
      if (code === 'invalid-argument' || code === 'too-large') return { ok: false, kind: 'invalid' };
      return { ok: false, kind: 'unknown' };
    }
  }
  return {
    receiptBacking() {
      return {
        putDocument(key: string, value: unknown, options: { expectedRevision: null }): Promise<unknown> {
          if (closing) return Promise.reject(Object.assign(new Error('Host closing'), { code: 'closed' }));
          let captured: unknown;
          try {
            if (!wellFormedKey(key) || !/^hq\/captures\/receipts\/[a-z0-9][a-z0-9-]{0,63}$/.test(key)
              || !record(options) || !keys(options, ['expectedRevision']) || options.expectedRevision !== null
              || !jsonValue(value)) throw new Error('Invalid receipt write');
            captured = structuredClone(value);
            if (!jsonValue(captured) || Buffer.byteLength(JSON.stringify(captured)) > DESIGN_VALUE_CAP) throw new Error('Invalid receipt write');
          } catch { return Promise.reject(Object.assign(new Error('Invalid receipt write'), { code: 'invalid-argument' })); }
          if (closing) return Promise.reject(Object.assign(new Error('Host closing'), { code: 'closed' }));
          const operation = gate.shared(async () => {
            const current = await getStore();
            return current.transactions.workspace.putDocument(key, captured as JsonValue, { expectedRevision: null });
          });
          active.add(operation);
          void operation.then(() => active.delete(operation), () => active.delete(operation));
          return operation;
        },
      };
    },
    async ready(): Promise<boolean> { if (closing) return false; try { await getStore(); return true; } catch { return false; } },
    call(route: unknown, params: unknown) {
      if (closing) return Promise.resolve<DesignStorageResult<unknown>>({ ok: false, kind: 'unavailable' });
      let captured: unknown;
      try { if (!record(params)) throw Error(); captured = structuredClone(params); } catch { return Promise.resolve<DesignStorageResult<unknown>>({ ok: false, kind: 'invalid' }); }
      const exclusive = typeof route === 'string' && (route.startsWith('import.') || route.startsWith('export.'));
      const operation = route === 'import.pick' ? execute(route, captured) : exclusive ? gate.exclusive(() => execute(route, captured)) : gate.shared(() => execute(route, captured));
      active.add(operation);
      void operation.finally(() => active.delete(operation));
      return operation;
    },
    close(): Promise<void> {
      if (!closePromise) {
        closing = true;
        closePromise = (async () => {
          await Promise.allSettled([...active]);
          if (store) {
            let current: DesignStore;
            try { current = await store; } catch { return; }
            await current.close();
          }
        })();
      }
      return closePromise;
    },
  };
}
