import {
  providerId, type CanvasItemDescriptor, type CanvasItemProvider, type CanvasItemRef, type ProjectId,
} from '../../canvas/src/contract.ts';
import type { AssetRef, RightsStatus } from '../../references/src/contract.ts';
import { pinsForProject } from '../../references/src/graph-ops.ts';
import { deriveReferenceId, platformName } from '../../references/src/provenance.ts';
import type { ReferencesEnvironment } from '../sections/references/env.ts';
import type { createBridgedWorkspace } from './bridged-workspace.ts';
import { labelledProviderTitle, type EvidenceTag } from './labels.ts';

export const REFERENCES_PROVIDER_ID = providerId('hq.design.references');

type ReferenceFace =
  | { readonly kind: 'bookmark'; readonly host: string; readonly address: string }
  | { readonly kind: 'image'; readonly asset: AssetRef }
  | { readonly kind: 'unavailable'; readonly reason: string };

interface ReferenceCard extends CanvasItemDescriptor {
  readonly face: ReferenceFace;
  readonly meta: string;
}

export interface ReferenceCanvasProvider extends CanvasItemProvider {
  readonly tag: EvidenceTag;
  list(project: ProjectId): readonly ReferenceCard[];
  describe(ref: CanvasItemRef): ReferenceCard | null;
  subscribe(listener: () => void): () => void;
  revision(): number;
  refresh(project: ProjectId): Promise<{ readonly errors: readonly string[] }>;
  preview(ref: CanvasItemRef, signal: AbortSignal): Promise<string | null>;
}

type OpenReferences = () => Promise<ReferencesEnvironment>;

// No notes, query strings, fragments or bidi overrides in the picker, inspector, or board labels.
function label(text: string): string {
  return text.replace(/[\p{Cc}\p{Bidi_Control}\u2028\u2029]/gu, '').replace(/https?:\/\/\S+/giu, (url) => {
    try { return addressOf(url).address; } catch { return ''; }
  }).trim();
}

function addressOf(raw: string) {
  const url = new URL(raw);
  return { host: url.host, address: url.host + (url.pathname === '/' ? '' : url.pathname) };
}

function imageFace(asset: AssetRef | null, rights: RightsStatus, present = true): ReferenceFace {
  if (rights === 'restricted') return { kind: 'unavailable', reason: 'Preview restricted' };
  if (!asset || !present) return { kind: 'unavailable', reason: 'Image unavailable' };
  if (!['image/png', 'image/jpeg', 'image/webp'].includes(asset.mediaType)) return { kind: 'unavailable', reason: 'Preview unavailable' };
  return { kind: 'image', asset };
}

interface CardSource {
  readonly id: string;
  readonly kind: 'screenshot' | 'native' | 'link';
  readonly title: string;
  readonly source: string;
  readonly date: string;
  readonly asset: AssetRef | null;
  readonly rights: RightsStatus;
  readonly face: ReferenceFace;
}

function cardFor(project: ProjectId, tag: EvidenceTag, item: CardSource): ReferenceCard {
  const { id, face, asset, rights, date } = item;
  const bookmark = face.kind === 'bookmark';
  const source = label(item.source);
  const title = label(item.title) || source || 'Reference';
  const kind = bookmark ? 'Link only' : item.kind === 'native' ? 'Screen' : 'Screenshot';
  const suffix = face.kind === 'unavailable' ? ` · ${face.reason}` : '';
  // Both ref_ and cap_ IDs carry the canonical identity digest. A bookmark has no image digest.
  const revision = asset?.digest ?? `sha256:${id.slice(4)}`;
  return {
    ref: { providerId: REFERENCES_PROVIDER_ID, entityId: `${project}/${id}`, revision },
    kind: bookmark ? 'reference-link' : 'reference-image',
    provenance: 'reference',
    title: labelledProviderTitle(`${title} · ${kind}${suffix}`, tag),
    intrinsicSize: face.kind === 'image' && asset?.w && asset.h ? { width: asset.w, height: asset.h } : { width: 320, height: 180 },
    details: [
      { label: 'Source', value: bookmark ? face.address : source },
      { label: bookmark ? 'Saved' : 'Captured', value: date },
      ...(!bookmark ? [{ label: 'Rights', value: rights }] : []),
      { label: 'Data', value: tag.text },
    ],
    meta: bookmark ? `Saved ${date.slice(0, 10)} · Reference` : `Reference · ${source}`,
    face,
  };
}

/** Only the project's explicit uses and whole-capture pins confer a place in its catalog. */
function cardsFor(env: ReferencesEnvironment, project: string, canvasProject: ProjectId, tag: EvidenceTag) {
  const cards = new Map<string, ReferenceCard>();
  const listed: ReferenceCard[] = [];
  const { library, graph } = env;
  const add = (item: CardSource, show = true) => {
    const card = cardFor(canvasProject, tag, item);
    if (cards.has(card.ref.entityId)) return;
    cards.set(card.ref.entityId, card);
    if (show) listed.push(card);
  };
  const linked = new Set(Object.values(library.state.uses)
    .filter((use) => use.projectId === project && use.tombstonedAt === null).map((use) => use.referenceId));
  // An adopted image can be restricted in either editor. Only an explicit origin binds those decisions.
  const restricted = new Set<string>();
  if (linked.size) for (const capture of Object.values(graph.state.captures)) {
    const id = capture.referenceId;
    if (id && linked.has(id) && capture.asset?.digest === library.state.references[id]?.asset?.digest
      && (capture.rights.private || capture.rights.effective === 'restricted')) restricted.add(id);
  }
  for (const id of linked) {
    const record = library.state.references[id];
    if (!record || record.tombstonedAt !== null) continue;
    const { source, kind, asset } = record;
    if (kind !== 'screenshot' && kind !== 'link' && kind !== 'native') continue;
    const rights = restricted.has(id) ? 'restricted' : record.rights.status;
    const site = source.kind === 'url' ? addressOf(source.url) : null;
    const name = source.kind === 'app' ? `${source.appName} · ${platformName(source.platform)}` : site?.host;
    if (!name || (kind === 'link' && !site)) continue;
    add({
      id, kind, title: record.title, source: name, date: record.capturedAt, asset, rights,
      face: kind === 'link' && site ? { kind: 'bookmark', ...site } : imageFace(asset, rights),
    });
  }
  for (const pin of pinsForProject(graph.state, project)) {
    const capture = graph.state.captures[pin.captureId];
    if (pin.anchorId !== null || !capture || capture.tombstonedAt !== null
      || (capture.asset?.digest ?? null) !== pin.assetDigest || (capture.kind !== 'screenshot' && capture.kind !== 'native')) continue;
    const subject = graph.state.subjects[capture.subjectId];
    const parent = subject?.parentId && graph.state.subjects[subject.parentId];
    if (!subject || subject.tombstonedAt !== null || !parent || parent.tombstonedAt !== null) continue;
    const original = capture.referenceId ? library.state.references[capture.referenceId] : undefined;
    if (capture.referenceId && (!original || original.tombstonedAt !== null || original.asset?.digest !== capture.asset?.digest)) continue;
    const rights = capture.rights.private || original?.rights.status === 'restricted' ? 'restricted' : capture.rights.effective;
    // Adoption can leave two explicit pins to one image. Keep both resolvable, with one picker entry.
    add({
      id: capture.id, kind: capture.kind, title: original?.title ?? subject.title, date: capture.capturedAt, asset: capture.asset, rights,
      source: subject.identity.kind === 'page' ? addressOf(subject.identity.url).host : parent.title,
      face: imageFace(capture.asset, rights, capture.availability.content === 'present'),
    }, !original || !linked.has(original.id));
  }
  return { cards, listed };
}

function createReferenceCanvasProvider(project: string, canvasProject: ProjectId, tag: EvidenceTag, open: OpenReferences): ReferenceCanvasProvider {
  const listeners = new Set<() => void>();
  let env: ReferencesEnvironment | null = null;
  let cards: ReturnType<typeof cardsFor> | null = null;
  let revision = 0;
  let opened = false;
  let pending: Promise<{ readonly errors: readonly string[] }> | null = null;
  let unsubscribe: (() => void) | undefined;
  const changed = () => {
    cards = null;
    revision++;
    for (const listener of listeners) listener();
  };
  const current = () => {
    if (!env || env.library.access.mode === 'fenced' || env.graph.access.mode === 'fenced') return null;
    return cards ??= cardsFor(env, project, canvasProject, tag);
  };
  const describe = (ref: CanvasItemRef) => {
    if (ref.providerId !== REFERENCES_PROVIDER_ID) return null;
    const card = current()?.cards.get(ref.entityId);
    return card?.ref.revision === ref.revision ? card : null;
  };
  const refresh = async () => {
    // A stale list must never keep a revoked picture visible after a failed re-read.
    unsubscribe?.();
    env = null;
    changed();
    try {
      const next = await open();
      const { library, graph } = next;
      if (library.access.mode === 'fenced' || graph.access.mode === 'fenced') throw new Error('Unconfirmed save');
      if (opened) await Promise.all([library.reload(), graph.reload()]);
      opened = true;
      const stopLibrary = library.subscribe(changed);
      const stopGraph = graph.subscribe(changed);
      unsubscribe = () => { stopLibrary(); stopGraph(); };
      env = next;
      const incomplete = [library.access, graph.access].some((access) => access.mode === 'read-only' && access.reason !== 'storage-read-only');
      return { errors: incomplete ? ['Some references are unavailable'] : [] };
    } catch {
      return { errors: ['References unavailable'] };
    } finally {
      pending = null;
      changed();
    }
  };
  return {
    id: REFERENCES_PROVIDER_ID, label: labelledProviderTitle('References', tag), tag, describe,
    list: (id) => id === canvasProject ? current()?.listed ?? [] : [],
    subscribe(listener) { listeners.add(listener); return () => { listeners.delete(listener); }; },
    revision: () => revision,
    refresh(id) {
      if (id !== canvasProject) return Promise.resolve({ errors: ['Wrong project'] });
      return pending ??= refresh();
    },
    async preview(ref, signal) {
      const card = describe(ref);
      const previewImage = env?.previewImage;
      if (signal.aborted || !env || !previewImage || card?.face.kind !== 'image') return null;
      const { asset } = card.face;
      // The capture library's v1 parser checks the ID shape. Recheck its source binding before reading bytes.
      const id = ref.entityId.slice(canvasProject.length + 1);
      const record = env.library.state.references[env.graph.state.captures[id]?.referenceId ?? id];
      if (record && await deriveReferenceId(record.source, record.kind, asset.digest) !== record.id) return null;
      if (signal.aborted || describe(ref) !== card) return null;
      const url = await previewImage(asset);
      return !signal.aborted && describe(ref) === card && url?.startsWith(`data:${asset.mediaType};base64,`) ? url : null;
    },
  };
}

type CanvasFor = ReturnType<typeof createBridgedWorkspace>['canvasFor'];

/** Preserve the workspace's stable promise for React use(), including failed builds and retries. */
export function withCanvasReferences(canvasFor: CanvasFor, open: OpenReferences, tag: EvidenceTag) {
  const attach = async (base: ReturnType<CanvasFor>, project: string) => {
    const env = await base;
    if (!env) return null;
    const references = createReferenceCanvasProvider(project, env.projectId, tag, open);
    env.registry.register(references);
    const { errors } = await references.refresh(env.projectId);
    return { ...env, references, sourceErrors: [...env.sourceErrors, ...errors] };
  };
  const wired = new WeakMap<ReturnType<CanvasFor>, ReturnType<typeof attach>>();
  return (project: Parameters<CanvasFor>[0], read?: Parameters<CanvasFor>[1]) => {
    const base = canvasFor(project, read);
    const existing = wired.get(base);
    if (existing) return existing;
    const next = attach(base, project.id);
    wired.set(base, next);
    return next;
  };
}
