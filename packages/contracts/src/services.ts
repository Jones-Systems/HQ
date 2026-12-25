import type { CatalogParams, CatalogValues } from './catalog.js';
import type { DesignRecordParams as importRecordParams, DesignRecordValues as importRecordValues } from './design-records.js';
/** Closed desktop capabilities. One shared renderer realm: domain use is a convention, not isolation. */
export type ServiceResponse<B = unknown> =
  | { readonly ok: true; readonly status: number; readonly body: B; readonly replayed: boolean }
  | { readonly ok: false; readonly kind: 'unavailable' | 'unknown' };

export const SOCIAL_SERVICE_ROUTES = ['workspace', 'sample', 'run', 'saveContent', 'addBrand', 'submitRun', 'setBrandProject', 'source', 'saveSource', 'archiveSource', 'publishingConnect', 'publishingDisconnect', 'publishingRequest', 'publishingCancel', 'publishingApprove'] as const;
export type SocialServiceRoute = (typeof SOCIAL_SERVICE_ROUTES)[number];
/** Structurally identical to the Social live transport. Main validates the closed body keys. */
export interface SocialServiceParams {
  readonly workspace: Record<string, never>;
  readonly sample: { readonly tool: string };
  readonly run: { readonly id: string };
  readonly saveContent: Readonly<Record<string, unknown>>;
  readonly addBrand: { readonly name: string; readonly request_id?: string };
  readonly setBrandProject: { id: string; project_id: string | null };
  readonly source: { id: string };
  readonly saveSource: {
    name: string;
    kind: 'feed-items' | 'tiktok-niche' | 'tiktok-manifest' | 'tiktok-records' | 'seo-config' | 'seo-packet'
      | 'search-panel' | 'search-entities' | 'search-inventory' | 'search-answers' | 'reddit-bundle' | 'creator-batch';
    file_name: string;
    text: string;
    as_of: string;
  };
  readonly archiveSource: { id: string; archived: 0 | 1 };
  readonly publishingConnect: { channel: string; label: string };
  readonly publishingDisconnect: { id: string };
  readonly publishingRequest: { draft_id: string; draft_version: number; connection_id: string };
  readonly publishingCancel: { id: string };
  readonly publishingApprove: { id: string; content_sha256: string };
  readonly submitRun: { readonly tool: string; readonly input: Record<string, unknown>; readonly is_example: boolean; readonly source_ids?: readonly string[] };
}
export interface SocialServiceTransport {
  /** `binding` comes from `ServiceConfigStatus`: main sends the request only while that address is in use. */
  call<R extends SocialServiceRoute>(route: R, params: SocialServiceParams[R], binding?: string): Promise<ServiceResponse>;
}

export const WORK_SERVICE_ROUTES = ['state', 'version', 'item', 'history', 'create', 'patch', 'move', 'archive', 'restore', 'reviewed', 'settings', 'replay', 'export'] as const;
export type WorkServiceRoute = (typeof WORK_SERVICE_ROUTES)[number];
export type WorkMutationRoute = 'create' | 'patch' | 'move' | 'archive' | 'restore' | 'reviewed' | 'settings';
export interface WorkServiceParams {
  readonly export: { readonly format: 'json' | 'markdown' };
  readonly state: Record<string, never>;
  readonly version: Record<string, never>;
  readonly item: { readonly id: string };
  readonly history: { readonly id: string };
  readonly create: { readonly requestId: string; readonly fields: Readonly<Record<string, unknown>> };
  readonly patch: { readonly requestId: string; readonly id: string; readonly revision: number; readonly patch: Readonly<Record<string, unknown>> };
  readonly move: { readonly requestId: string; readonly id: string; readonly revision: number; readonly status: string; readonly after_id?: string; readonly before_id?: string; readonly place?: 'top' | 'bottom' };
  readonly archive: { readonly requestId: string; readonly id: string; readonly revision: number };
  readonly restore: WorkServiceParams['archive'];
  readonly reviewed: WorkServiceParams['archive'];
  readonly settings: { readonly requestId: string; readonly settings: Readonly<Record<string, unknown>> };
  readonly replay: { readonly mode: 'lookup' | 'resend'; readonly requestId: string; readonly original: WorkMutationCall; readonly sentAfterVersion?: number };
}
export type WorkMutationCall = { [R in WorkMutationRoute]: { readonly route: R; readonly params: WorkServiceParams[R] } }[WorkMutationRoute];
export interface WorkServiceTransport {
  /** `binding`: see `SocialServiceTransport`. */
  call<R extends WorkServiceRoute>(route: R, params: WorkServiceParams[R], binding?: string): Promise<ServiceResponse>;
}

export const WORK_LOCAL_ROUTES = ['load', 'save'] as const;
export type WorkLocalRoute = (typeof WORK_LOCAL_ROUTES)[number];
export interface WorkLocalParams {
  readonly load: Record<string, never>;
  /** `binding` comes from `load`. `expectedRevision` must equal the stored revision (0 when nothing is stored). */
  readonly save: { readonly binding: string; readonly expectedRevision: number; readonly value: JsonValue };
}
export interface WorkLocalValues {
  readonly load: { readonly binding: string; readonly revision: number; readonly value: JsonValue | null };
  readonly save: { readonly revision: number };
}
export type WorkLocalResult<T> = { readonly ok: true; readonly value: T }
  | { readonly ok: false; readonly kind: 'conflict' | 'invalid' | 'too_large' | 'unavailable' };
export interface WorkLocalTransport {
  call<R extends WorkLocalRoute>(route: R, params: WorkLocalParams[R]): Promise<WorkLocalResult<WorkLocalValues[R]>>;
}

export type JsonValue = null | boolean | number | string | readonly JsonValue[] | { readonly [key: string]: JsonValue };
export interface StoredDocument {
  readonly namespace: string;
  readonly key: string;
  readonly revision: number;
  readonly valueDigest: string;
  readonly updatedAt: string;
  readonly value: JsonValue;
}
export type DesignStorageResult<T> = { readonly ok: true; readonly value: T }
  | { readonly ok: false; readonly kind: 'conflict' | 'invalid' | 'read-only' | 'unavailable' | 'unknown'; readonly reason?: 'disabled' };
export const DESIGN_SERVICE_ROUTES = ['doc.get', 'doc.put', 'doc.list', 'cache.get', 'cache.put', 'blob.put', 'blob.get', 'blob.has', 'event.append', 'event.read', 'import.commit', 'import.status', 'import.repair', 'storage.diagnostics', 'export.preview', 'export.save', 'catalog.roots', 'catalog.chooseRoot', 'catalog.forget', 'catalog.snapshot', 'catalog.preview', 'import.pick', 'design.capabilities'] as const;
export type DesignServiceRoute = (typeof DESIGN_SERVICE_ROUTES)[number];
export type ImportPickResult = { readonly status: 'canceled' }
  | { readonly status: 'rejected'; readonly reason: 'unavailable' | 'invalid-selection' | 'too-many-files' | 'not-regular-file' | 'file-too-large' | 'total-too-large' | 'invalid-png' | 'file-changed' | 'read-limit' }
  | { readonly status: 'picked'; readonly files: readonly { readonly name: string; readonly mediaType: 'image/png'; readonly bytes: Uint8Array }[] };
export interface DesignServiceParams extends importRecordParams, CatalogParams {
  readonly 'import.pick': Record<string, never>;
  readonly 'doc.get': { readonly key: string };
  /** Absent: unconditional write. `null`: the key must not exist. A number: must equal the current revision. */
  readonly 'doc.put': { readonly key: string; readonly value: JsonValue; readonly expectedRevision?: number | null };
  readonly 'doc.list': { readonly prefix: string };
  readonly 'cache.get': { readonly key: string };
}
export interface DesignServiceValues extends importRecordValues, CatalogValues {
  readonly 'import.pick': ImportPickResult;
  readonly 'doc.get': StoredDocument | null;
  readonly 'doc.put': StoredDocument;
  readonly 'doc.list': string[];
  readonly 'cache.get': StoredDocument | null;
}
export interface DesignServiceTransport {
  call<R extends DesignServiceRoute>(route: R, params: DesignServiceParams[R]): Promise<DesignStorageResult<DesignServiceValues[R]>>;
}
export type ServiceDomain = 'social' | 'work';
export interface ServiceConfigInput { readonly domain: ServiceDomain; readonly baseUrl: string }
/** The address in use. `binding` names it without saying what it is; `restart` says a different one is saved for the next start of HQ. */
export interface ServiceConfigStatus { readonly configured: boolean; readonly policy: 'ok' | 'rejected'; readonly transport: 'https' | 'loopback-http' | null; readonly binding?: string; readonly restart?: true }
export interface ServiceConfigTransport {
  set(input: ServiceConfigInput): Promise<ServiceConfigStatus>;
  status(domain: ServiceDomain): Promise<ServiceConfigStatus>;
}
export const GENERATION_SOURCE_ROUTES = ['snapshot', 'serving', 'registerPublisher', 'importPublisher', 'setOwnerState', 'refresh'] as const;
export type GenerationSourceRoute = (typeof GENERATION_SOURCE_ROUTES)[number];
export interface GenerationSourceSnapshot {
  readonly sourceId: string;
  readonly ownerState: 'active' | 'removed';
  readonly issuance: { readonly state: 'issued' | 'not_issued' | 'held'; readonly reason: 'issued' | 'not_issued' | 'binding_scope_changed' };
  readonly served: { readonly bindingRevision: string } | null;
  readonly accepted: { readonly bindingRevision: string };
}
export interface GenerationSourceIdentity {
  readonly rootId: string;
  /** Decimal strings preserve counters beyond JavaScript's safe integer range. */
  readonly epoch: string;
  readonly sequence: string;
  readonly manifestSha256: string;
}
export interface GenerationSourceBinding { readonly bindingRevision: string; readonly origin: string }
export type GenerationSourceServing =
  | { readonly status: 'unavailable'; readonly reason: 'source_unknown' | 'source_removed' | 'not_issued' | 'binding_scope_changed' | 'application_pending' }
  | { readonly status: 'empty' }
  | { readonly status: 'held'; readonly reason: string; readonly lastGood: GenerationSourceIdentity | null }
  | { readonly status: 'pending' | 'current'; readonly generation: GenerationSourceIdentity; readonly served: GenerationSourceBinding; readonly accepted: GenerationSourceBinding };
export interface GenerationSourceRevision { readonly recordRevision: string }
export type GenerationSourceImport =
  | { readonly kind: 'held'; readonly reason: string }
  | ({ readonly kind: 'advanced' | 'unchanged' } & GenerationSourceRevision);
export type GenerationSourceRefresh =
  | Extract<GenerationSourceServing, { readonly status: 'unavailable' | 'held' }>
  | { readonly status: 'activated'; readonly generation: GenerationSourceIdentity; readonly previous: GenerationSourceIdentity | null }
  | { readonly status: 'current'; readonly generation: GenerationSourceIdentity };
export type GenerationSourcesResult<T> = { readonly ok: true; readonly value: T }
  | { readonly ok: false; readonly kind: 'invalid' }
  | { readonly ok: false; readonly kind: 'unavailable'; readonly reason?: 'disabled' | 'record_invalid' | 'record_conflict' | 'record_unavailable' | 'record_uncertain'
    | 'invalid_publisher' | 'publisher_exists' | 'publisher_unregistered' | 'source_unknown'
    | 'source_id_collision' | 'store_root_changed' | 'store_root_collision' | 'writer_exists' | 'writer_closed' };
export interface GenerationSourcesParams {
  readonly snapshot: Record<string, never>;
  readonly serving: { readonly sourceId: string };
  readonly registerPublisher: { readonly publisherId: string; readonly expectedRevision: string };
  readonly importPublisher: { readonly publisherId: string; readonly expectedRevision: string };
  readonly setOwnerState: { readonly sourceId: string; readonly ownerState: 'active' | 'removed'; readonly expectedRevision: string };
  readonly refresh: { readonly sourceId: string };
}
export interface GenerationSourcesValues {
  readonly snapshot: readonly GenerationSourceSnapshot[];
  readonly serving: GenerationSourceServing;
  readonly registerPublisher: GenerationSourceRevision;
  readonly importPublisher: GenerationSourceImport;
  readonly setOwnerState: GenerationSourceRevision;
  readonly refresh: GenerationSourceRefresh;
}
export interface GenerationSourcesTransport {
  call<R extends GenerationSourceRoute>(route: R, params: GenerationSourcesParams[R]): Promise<GenerationSourcesResult<GenerationSourcesValues[R]>>;
}
export interface HqServices {
  readonly studio?: Readonly<import('./catalog.js').ScreenLibraryTransport>;
  readonly sources?: Readonly<import('./catalog.js').SourceTransport>;
  readonly generationSources?: Readonly<GenerationSourcesTransport>;
  readonly jonesCode?: Readonly<import('./jones-code.js').JonesTransport>;
  readonly preview?: Readonly<import('./preview.js').PreviewTransport>;
  readonly wikiAdmin?: Readonly<import('./wiki-admin.js').WikiAdminTransport>;
  readonly wiki?: Readonly<import('./wiki.js').WikiServiceTransport>;
  readonly social: Readonly<SocialServiceTransport>;
  readonly work: Readonly<WorkServiceTransport>;
  readonly workLocal?: Readonly<WorkLocalTransport>;
  readonly design: Readonly<DesignServiceTransport>;
  readonly config: Readonly<ServiceConfigTransport>;
}
declare global { interface Window { readonly hqServices?: Readonly<HqServices> } }
