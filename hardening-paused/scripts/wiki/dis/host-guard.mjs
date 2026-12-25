import { createHash } from 'node:crypto';
import { join } from 'node:path';
import { ReadersWriterGate } from '/home/user/hq-wt/wiki/apps/desktop/dist-electron/readers-writer-gate.js';
import { jsonValue, keys, record } from '/home/user/hq-wt/wiki/apps/desktop/dist-electron/services.js';
const publicResult = (result) => result.ok ? result : result.reason === 'disabled' ? disabled() : { ok: false, kind: 'unavailable' };
function exportBuildFailure(error) {
    return { ok: false, kind: error instanceof Error && error.name === 'ExportProjectionError' ? 'invalid' : 'unavailable' };
}
export const DOCUMENT_ROOTS = ['design/projects/', 'design/components/', 'design/flows/', 'design/compare/', 'design/annotations/', 'design.canvas.arrangement.v1/', 'design/requests/', 'design/connector/outbox/', 'design/connector/evidence/', 'design/references/'];
export const TASTE_JOURNAL_KEY = 'design/taste/journal.v1';
export const DESIGN_BLOB_CAP = 16 * 1024 * 1024;
const disabled = () => ({ ok: false, kind: 'unavailable', reason: 'disabled' });
/** Features this build holds back. Fixed: they are owner-held or await qualification, so nothing switches them on at runtime. */
export const DESIGN_HELD_FEATURES = Object.freeze([
    Object.freeze({ feature: 'component-runner', status: 'held', reason: 'native-qualification-pending' }),
    Object.freeze({ feature: 'jones-code-live-send', status: 'held', reason: 'live-effects-held' }),
]);
const digest = (v) => typeof v === 'string' && /^sha256:[0-9a-f]{64}$/.test(v);
const eventType = (stream) => typeof stream === 'string' && allowedDocumentKey(stream) && stream.startsWith('design/requests/') ? 'requests.event-bytes' : stream === 'design/imports' ? 'imports.event' : null;
export const DESIGN_VALUE_CAP = 2_000_000;
/** Imports documents. `doc.get` and `doc.list` read them; only the atomic `import.commit` writes them, never `doc.put`. */
export const IMPORT_DOCUMENT_ROOTS = ['design/imports/records/', 'design/imports/versions/', 'design/imports/manifests/', 'design/imports/conflicts/', 'design/imports/undo/'];
const IMPORTS_LIST_ROOT = 'design/imports/';
function wellFormedKey(value) {
    return typeof value === 'string' && value.length <= 256 && value.trim() === value
        && !/[\u0000-\u001f\u007f-\u009f]/u.test(value)
        && !/[\ud800-\udbff](?![\udc00-\udfff])|(?<![\ud800-\udbff])[\udc00-\udfff]/.test(value)
        && !value.split('/').includes('..');
}
/** Keys `doc.put` and ordinary commits may write. Imports documents are deliberately not here. */
export function allowedDocumentKey(value, prefix = false) {
    return wellFormedKey(value) && DOCUMENT_ROOTS.some(root => value.startsWith(root) && (prefix || value.length > root.length));
}
export function importsDocumentKey(value, prefix = false) {
    return wellFormedKey(value) && ((prefix && value === IMPORTS_LIST_ROOT)
        || IMPORT_DOCUMENT_ROOTS.some(root => value.startsWith(root) && (prefix || value.length > root.length)));
}
const readableDocumentKey = (value, prefix = false) => allowedDocumentKey(value, prefix) || importsDocumentKey(value, prefix);
function validImportOps(value) {
    if (!Array.isArray(value) || !value.length || value.length > 10_000)
        return false;
    let bytes = 0;
    for (const op of value) {
        if (!record(op) || op.namespace !== 'workspace')
            return false;
        if (op.op === 'put-document') {
            if (!keys(op, ['op', 'namespace', 'key', 'value', 'expectedRevision']) || !(allowedDocumentKey(op.key) || importsDocumentKey(op.key)) || !jsonValue(op.value)
                || !(op.expectedRevision === null || (typeof op.expectedRevision === 'string' && /^[1-9][0-9]*$/.test(op.expectedRevision) && Number.isSafeInteger(Number(op.expectedRevision)))))
                return false;
            if (Buffer.byteLength(JSON.stringify(op.value)) > DESIGN_VALUE_CAP) return false;
            bytes += Buffer.byteLength(JSON.stringify(op));
        }
        else if (op.op === 'append-event') {
            if (!keys(op, ['op', 'namespace', 'stream', 'payload', 'expectedSeq']) || !eventType(op.stream) || !jsonValue(op.payload) || !Number.isSafeInteger(op.expectedSeq) || op.expectedSeq < 0)
                return false;
            bytes += Buffer.byteLength(JSON.stringify(op));
        }
        else if (op.op === 'put-blob') {
            if (!keys(op, ['op', 'namespace', 'digest', 'mediaType', 'bytes']) || !digest(op.digest) || !(op.bytes instanceof Uint8Array) || op.bytes.byteLength > DESIGN_BLOB_CAP
                || typeof op.mediaType !== 'string' || !op.mediaType.trim() || op.mediaType.length > 256 || 'sha256:' + createHash('sha256').update(op.bytes).digest('hex') !== op.digest)
                return false;
            bytes += Buffer.byteLength(JSON.stringify({ ...op, bytes: Buffer.from(op.bytes).toString('base64') }));
        }
        else
            return false;
        if (bytes > 64 * 1024 * 1024)
            return false;
    }
    return true;
}
function checkedDocument(value) {
    if (value !== null && (!jsonValue(value.value) || Buffer.byteLength(JSON.stringify(value.value)) > DESIGN_VALUE_CAP))
        throw new Error('Unavailable document');
    return value;
}
export async function openEmittedDesignStore(userData, options = {}) {
    if (options.imports === 'enabled') {
        const module = await import(new URL('./design-host/modules/design/app/storage/enabled-candidate.js', import.meta.url).href);
        return module.openEnabledDesignStorage({ root: join(userData, 'design-store') });
    }
    const module = await import(new URL('./design-host/modules/design/app/storage/node.js', import.meta.url).href);
    return module.openDesignStorage({ root: join(userData, 'design-store') });
}
function pickResult(value) {
    if (!record(value))
        return { ok: false, kind: 'unavailable' };
    if (value.status === 'canceled')
        return { ok: true, value: { status: 'canceled' } };
    if (value.status === 'rejected' && typeof value.reason === 'string')
        return { ok: true, value: { status: 'rejected', reason: value.reason } };
    if (value.status !== 'picked' || !Array.isArray(value.files))
        return { ok: false, kind: 'unavailable' };
    const files = [];
    for (const file of value.files) {
        if (!record(file) || typeof file.name !== 'string' || file.mediaType !== 'image/png' || !(file.bytes instanceof Uint8Array))
            return { ok: false, kind: 'unavailable' };
        files.push({ name: file.name, mediaType: 'image/png', bytes: new Uint8Array(file.bytes) });
    }
    return { ok: true, value: { status: 'picked', files } };
}
/** Lazy singleton, with an idempotent close that drains every admitted operation before closing. */
export function createDesignHost(open, save, pick) {
    const gate = new ReadersWriterGate();
    let store, closing = false, closePromise;
    const active = new Set();
    function getStore() {
        return store ??= open().then(async (current) => {
            try {
                const recovered = await current.transactions.recover();
                if (!recovered.ok && recovered.reason !== 'disabled')
                    throw new Error('Recovery unavailable');
                return current;
            }
            catch (error) {
                await current.close();
                throw error;
            }
        });
    }
    async function execute(route, params) {
        try {
            if (!record(params))
                return { ok: false, kind: 'invalid' };
            if (route === 'cache.put') {
                if (!keys(params, ['key', 'value']) || params.key !== 'design.discovery.catalog' || !jsonValue(params.value) || Buffer.byteLength(JSON.stringify(params.value)) > DESIGN_VALUE_CAP)
                    return { ok: false, kind: 'invalid' };
            }
            else if (route === 'blob.put') {
                if (!keys(params, ['bytes', 'expectedDigest']) || !(params.bytes instanceof Uint8Array) || params.bytes.byteLength > DESIGN_BLOB_CAP || !digest(params.expectedDigest) || 'sha256:' + createHash('sha256').update(params.bytes).digest('hex') !== params.expectedDigest)
                    return { ok: false, kind: 'invalid' };
                params = { bytes: new Uint8Array(params.bytes), expectedDigest: params.expectedDigest };
            }
            else if (route === 'blob.get' || route === 'blob.has') {
                if (!keys(params, ['digest']) || !digest(params.digest))
                    return { ok: false, kind: 'invalid' };
            }
            else if (route === 'event.append' || route === 'event.read') {
                if (!keys(params, route === 'event.read' ? ['stream'] : ['stream', 'payload'], route === 'event.append' ? ['clientEventId'] : []) || !eventType(params.stream))
                    return { ok: false, kind: 'invalid' };
                if (route === 'event.append' && (!jsonValue(params.payload) || Buffer.byteLength(JSON.stringify(params.payload)) > DESIGN_VALUE_CAP || ('clientEventId' in params && (typeof params.clientEventId !== 'string' || !/^[A-Za-z0-9._:-]{1,160}$/.test(params.clientEventId)))))
                    return { ok: false, kind: 'invalid' };
            }
            else if (route === 'import.commit') {
                if (!keys(params, ['ops']) || !validImportOps(params.ops))
                    return { ok: false, kind: 'invalid' };
            }
            else if (route === 'import.repair') {
                if (!keys(params, ['txnId']) || typeof params.txnId !== 'string' || !/^[a-f0-9]{64}$/.test(params.txnId))
                    return { ok: false, kind: 'invalid' };
            }
            else if (route === 'import.status' || route === 'storage.diagnostics' || route === 'import.pick' || route === 'design.capabilities') {
                if (!keys(params, []))
                    return { ok: false, kind: 'invalid' };
            }
            else if (route === 'export.preview' || route === 'export.save') {
                if (!keys(params, ['exportedAt']) || typeof params.exportedAt !== 'string' || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?Z$/.test(params.exportedAt) || !Number.isFinite(Date.parse(params.exportedAt)))
                    return { ok: false, kind: 'invalid' };
            }
            else if (route === 'cache.get') {
                if (!keys(params, ['key']) || params.key !== 'design.discovery.catalog')
                    return { ok: false, kind: 'invalid' };
            }
            else if (route === 'doc.list') {
                if (!keys(params, ['prefix']) || !readableDocumentKey(params.prefix, true))
                    return { ok: false, kind: 'invalid' };
            }
            else if (route === 'doc.get' || route === 'doc.put') {
                if (!keys(params, route === 'doc.put' ? ['key', 'value'] : ['key'], route === 'doc.put' ? ['expectedRevision'] : [])
                    || !(params.key === TASTE_JOURNAL_KEY || (route === 'doc.get' ? readableDocumentKey(params.key) : allowedDocumentKey(params.key))))
                    return { ok: false, kind: 'invalid' };
                if (route === 'doc.put' && (!(!Object.hasOwn(params, 'expectedRevision') || params.expectedRevision === null || (Number.isSafeInteger(params.expectedRevision) && params.expectedRevision >= 0)) || !jsonValue(params.value) || Buffer.byteLength(JSON.stringify(params.value)) > DESIGN_VALUE_CAP))
                    return { ok: false, kind: 'invalid' };
            }
            else
                return { ok: false, kind: 'invalid' };
        }
        catch {
            return { ok: false, kind: 'invalid' };
        }
        if (route === 'import.pick') {
            try {
                return pick ? pickResult(await pick()) : disabled();
            }
            catch {
                return { ok: false, kind: 'unavailable' };
            }
        }
        let current;
        try {
            current = await getStore();
        }
        catch {
            return { ok: false, kind: 'unavailable' };
        }
        const p = params;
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
                case 'import.commit': return current.transactions.status.accepted ? publicResult(await current.transactions.commit(p.ops)) : disabled();
                case 'import.status': return current.transactions.status.accepted ? { ok: true, value: current.transactions.status } : disabled();
                case 'import.repair': {
                    if (!current.transactions.status.accepted)
                        return disabled();
                    const result = await current.transactions.repair(p.txnId);
                    if (!result.ok)
                        return publicResult(result);
                    return { ok: true, value: { txnId: p.txnId, repaired: true } };
                }
                case 'storage.diagnostics': return current.transactions.status.accepted ? publicResult(await current.transactions.diagnostics()) : disabled();
                case 'export.preview': {
                    if (current.exportBundle.status.state === 'disabled')
                        return disabled();
                    try {
                        return publicResult(await current.exportBundle.preview(p.exportedAt));
                    }
                    catch (error) {
                        return exportBuildFailure(error);
                    }
                }
                case 'export.save': {
                    if (current.exportBundle.status.state === 'disabled')
                        return disabled();
                    if (!save)
                        return { ok: false, kind: 'unavailable' };
                    let result;
                    try {
                        result = await current.exportBundle.build(p.exportedAt);
                    }
                    catch (error) {
                        return exportBuildFailure(error);
                    }
                    if (!result.ok)
                        return publicResult(result);
                    if (!record(result.value) || !(result.value.bytes instanceof Uint8Array))
                        return { ok: false, kind: 'unavailable' };
                    try {
                        return { ok: true, value: await save(result.value.bytes, { defaultPath: 'design-export.json', filters: [{ name: 'Design bundle', extensions: ['json'] }] }) };
                    }
                    catch {
                        return { ok: false, kind: 'unknown' };
                    }
                }
                case 'cache.put': return { ok: true, value: await current.cache.putDocument(p.key, p.value) };
                case 'blob.put': return { ok: true, value: await current.transactions.workspace.putBlob(p.bytes, { expectedDigest: p.expectedDigest }) };
                case 'blob.get': {
                    const bytes = await current.transactions.workspace.getBlob(p.digest);
                    if (bytes && (bytes.byteLength > DESIGN_BLOB_CAP || 'sha256:' + createHash('sha256').update(bytes).digest('hex') !== p.digest))
                        throw new Error('Unavailable blob');
                    return { ok: true, value: bytes };
                }
                case 'blob.has': return { ok: true, value: await current.transactions.workspace.hasBlob(p.digest) };
                case 'event.append': {
                    const event = await current.transactions.workspace.appendEvent(p.stream, { type: eventType(p.stream), payload: p.payload, ...(p.clientEventId === undefined ? {} : { clientEventId: p.clientEventId }) });
                    return { ok: true, value: { seq: event.seq, payload: event.payload } };
                }
                case 'event.read': {
                    const read = await current.transactions.workspace.readEvents(p.stream);
                    return { ok: true, value: { events: read.events.map(({ seq, payload }) => ({ seq, payload })), status: read.status } };
                }
                case 'cache.get': return { ok: true, value: checkedDocument(await current.cache.getDocument(p.key)) };
                case 'doc.get': return { ok: true, value: checkedDocument(await current.transactions.workspace.getDocument(p.key)) };
                case 'doc.list': return { ok: true, value: [...await current.transactions.workspace.listDocuments(p.prefix)] };
                default: return { ok: true, value: await current.transactions.workspace.putDocument(p.key, p.value, Object.hasOwn(p, 'expectedRevision') ? { expectedRevision: p.expectedRevision } : {}) };
            }
        }
        catch (error) {
            const code = record(error) ? error.code : (error instanceof Error && 'code' in error ? error.code : undefined);
            if (!['doc.put', 'cache.put', 'blob.put', 'event.append', 'import.commit', 'import.repair', 'export.save'].includes(String(route)) || code === 'closed')
                return { ok: false, kind: 'unavailable' };
            if (code === 'conflict')
                return { ok: false, kind: 'conflict' };
            if (code === 'read-only')
                return { ok: false, kind: 'read-only' };
            if (code === 'invalid-argument' || code === 'too-large')
                return { ok: false, kind: 'invalid' };
            return { ok: false, kind: 'unknown' };
        }
    }
    return {
        receiptBacking() {
            return {
                putDocument(key, value, options) {
                    if (closing)
                        return Promise.reject(Object.assign(new Error('Host closing'), { code: 'closed' }));
                    let captured;
                    try {
                        if (!wellFormedKey(key) || !/^hq\/captures\/receipts\/[a-z0-9][a-z0-9-]{0,63}$/.test(key)
                            || !record(options) || !keys(options, ['expectedRevision']) || options.expectedRevision !== null
                            || !jsonValue(value))
                            throw new Error('Invalid receipt write');
                        captured = structuredClone(value);
                        if (!jsonValue(captured) || Buffer.byteLength(JSON.stringify(captured)) > DESIGN_VALUE_CAP)
                            throw new Error('Invalid receipt write');
                    }
                    catch {
                        return Promise.reject(Object.assign(new Error('Invalid receipt write'), { code: 'invalid-argument' }));
                    }
                    if (closing)
                        return Promise.reject(Object.assign(new Error('Host closing'), { code: 'closed' }));
                    const operation = gate.shared(async () => {
                        const current = await getStore();
                        return current.transactions.workspace.putDocument(key, captured, { expectedRevision: null });
                    });
                    active.add(operation);
                    void operation.then(() => active.delete(operation), () => active.delete(operation));
                    return operation;
                },
            };
        },
        async ready() { if (closing)
            return false; try {
            await getStore();
            return true;
        }
        catch {
            return false;
        } },
        call(route, params) {
            if (closing)
                return Promise.resolve({ ok: false, kind: 'unavailable' });
            let captured;
            try {
                if (!record(params))
                    throw Error();
                captured = structuredClone(params);
            }
            catch {
                return Promise.resolve({ ok: false, kind: 'invalid' });
            }
            const exclusive = typeof route === 'string' && (route.startsWith('import.') || route.startsWith('export.'));
            const operation = route === 'import.pick' ? execute(route, captured) : exclusive ? gate.exclusive(() => execute(route, captured)) : gate.shared(() => execute(route, captured));
            active.add(operation);
            void operation.finally(() => active.delete(operation));
            return operation;
        },
        close() {
            if (!closePromise) {
                closing = true;
                closePromise = (async () => {
                    await Promise.allSettled([...active]);
                    if (store) {
                        let current;
                        try {
                            current = await store;
                        }
                        catch {
                            return;
                        }
                        await current.close();
                    }
                })();
            }
            return closePromise;
        },
    };
}
