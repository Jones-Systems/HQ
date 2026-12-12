import { randomUUID } from 'node:crypto';
import type { JonesReviewDelivery, JonesReviewTarget, JonesReviewTargets, JonesSelection } from '@hq/contracts/jones-code';
import { record } from '../services.js';
import { matchingEnvironment } from './compatibility.js';
import { environmentIdentity, hash, jonesId, liveRead, receiverId, safeLabel, timestamp } from './identity.js';
import type { Binding } from './receiver.js';
import type { McpClient } from './wire.js';

interface ProjectRef { readonly projectId: string; readonly projectCreatedAt?: string }
interface ThreadRef extends ProjectRef { readonly threadId: string; readonly threadCreatedAt?: string }
interface SlotBinding extends ThreadRef {
  readonly threadCreatedAt: string;
  readonly updatedAt: string;
}
type Slot = { readonly revision: number } & (
  | { readonly status: 'ready' | 'routing'; readonly binding: SlotBinding }
  | { readonly status: 'unbound' | 'needs_reset'; readonly binding: SlotBinding | null }
);
interface ReviewPin extends ThreadRef {
  readonly environmentId: string;
  readonly serverVersion: string;
  readonly projectCreatedAt: string;
  readonly threadCreatedAt: string;
  readonly slot: Slot;
  readonly displayDigest: string;
}
interface Reviewed { readonly pin: ReviewPin; readonly target: JonesReviewTarget }
type ReviewTool = 't3_environment_read' | 't3_dispatcher_get' | 't3_project_read' | 't3_thread_read';
interface ReviewScope {
  readonly client: McpClient;
  readonly profile: { readonly hostId?: string; readonly label: string };
  readonly bindings: readonly Binding[];
  readonly canDeliver?: () => boolean;
  current(): boolean;
  confirmHost(hostId: string): void;
  projectChoice(project: ProjectRef, label: string, fingerprint: string): JonesSelection;
}

function displayLabel(value: unknown): string {
  if (!safeLabel(value, 256)) throw Error('Invalid review label');
  return value.trim();
}

function checkBinding(binding: Binding, identity: ReturnType<typeof environmentIdentity>) {
  const id = binding.mode === 'existing-thread' ? binding.threadId : binding.projectId;
  if ((binding.mode !== 'existing-thread' && binding.mode !== 'new-thread') || !jonesId(id) || !jonesId(binding.projectId)
    || binding.identity.hostId !== identity.hostId || binding.identity.fingerprint !== identity.fingerprint
    || binding.identity.receiverId !== receiverId(identity.hostId, binding.mode, id)) throw Error('Saved identity changed');
}

function sameSlot(a: Slot, b: Slot | null) {
  return b !== null && a.revision === b.revision && a.status === b.status
    && a.binding?.updatedAt === b.binding?.updatedAt && a.binding?.projectId === b.binding?.projectId
    && a.binding?.threadId === b.binding?.threadId && a.binding?.threadCreatedAt === b.binding?.threadCreatedAt;
}

// The destination ID keeps the v1 packet opaque. Its suffix freezes the two
// policy choices while the digest binds the live slot, recipient and model.
function deliveryFor(scope: ReviewScope, pin: ReviewPin, item: Record<string, unknown>, primary: boolean): JonesReviewDelivery | undefined {
  if (!scope.current() || !scope.canDeliver?.()) return;
  const matches = scope.bindings.filter(b => b.mode === 'existing-thread' && b.projectId === pin.projectId &&
    b.threadId === pin.threadId && b.projectCreatedAt === pin.projectCreatedAt && b.threadCreatedAt === pin.threadCreatedAt);
  if (matches.length !== 1) return;
  const { locator, identity, model } = matches[0]!;
  if (!/^destination:[a-f0-9-]{36}$/.test(locator) || !model || !safeLabel(model.provider, 120) ||
    !safeLabel(model.model, 120) || item.providerInstanceId !== model.provider || item.model !== model.model) return;
  const digest = hash(JSON.stringify([locator, identity.hostId, identity.receiverId, identity.fingerprint,
    pin.environmentId, pin.serverVersion, pin.projectId, pin.projectCreatedAt, pin.threadId, pin.threadCreatedAt,
    pin.displayDigest, pin.slot.revision, pin.slot.status, pin.slot.binding?.updatedAt, pin.slot.binding?.projectId,
    pin.slot.binding?.threadId, pin.slot.binding?.threadCreatedAt, model.provider, model.model]));
  return { prefix: `review-v1:${locator}:${primary ? 'dispatcher' : 'thread'}:${digest}:`, model };
}

// Reviewing only reads the active connection. It never grants qualification
// or creates a binding.
async function openReview(scope: ReviewScope) {
  const signal = AbortSignal.timeout(20_000);
  const read = async (tool: ReviewTool, args: Record<string, unknown>) => {
    if (!scope.current()) throw Error('Profile changed');
    signal.throwIfAborted();
    return scope.client.call(tool, args, signal);
  };
  const start = await read('t3_environment_read', {});
  if (!scope.current() || !record(start) || !jonesId(start.environmentId) || !liveRead(start, start.environmentId)) throw Error('Environment unavailable');
  const environmentId = start.environmentId;
  const identity = environmentIdentity(start);
  if (scope.profile.hostId !== undefined && scope.profile.hostId !== identity.hostId) throw Error('Profile changed');
  for (const binding of scope.bindings) checkBinding(binding, identity);
  const descriptor = (await scope.client.inspect?.({ descriptorOnly: true, signal }))?.descriptor;
  if (!scope.current() || !matchingEnvironment(start, descriptor)) throw Error('Environment mismatch');
  const serverVersion = descriptor.serverVersion;
  scope.confirmHost(identity.hostId);
  const environmentLabel = displayLabel(start.label ?? scope.profile.label);

  async function finish(slot: Slot | null) {
    const stable = slot !== null && sameSlot(slot, await dispatcher());
    const end = await read('t3_environment_read', {});
    if (!scope.current() || !liveRead(end, environmentId) || !matchingEnvironment(end, descriptor)
      || displayLabel(end.label ?? scope.profile.label) !== environmentLabel) throw Error('Environment changed');
    return stable;
  }

  async function dispatcher(): Promise<Slot | null> {
    const result = await read('t3_dispatcher_get', {}).catch(() => null);
    if (!liveRead(result, environmentId) || result.slot !== 'primary' || !Number.isSafeInteger(result.revision)
      || Number(result.revision) < 0) return null;
    const { status, binding } = result;
    const revision = Number(result.revision);
    if ((status === 'unbound' || status === 'needs_reset') && binding === null) return { status, revision, binding };
    if ((status !== 'ready' && status !== 'routing' && status !== 'needs_reset')
      || (status !== 'needs_reset' && result.issueReason != null)
      || !liveRead(binding, environmentId) || !jonesId(binding.projectId) || !jonesId(binding.threadId)
      || !timestamp(binding.threadCreatedAt) || !timestamp(binding.updatedAt)) return null;
    return { status, revision, binding: { updatedAt: binding.updatedAt, projectId: binding.projectId,
      threadId: binding.threadId, threadCreatedAt: binding.threadCreatedAt } };
  }

  const projects = new Map<string, Promise<Required<ProjectRef> & { label: string }>>();
  async function project(ref: ProjectRef) {
    let entry = projects.get(ref.projectId);
    if (!entry) {
      entry = read('t3_project_read', { projectId: ref.projectId }).then(value => {
        if (!liveRead(value, environmentId) || value.id !== ref.projectId || value.deletedAt != null || value.archivedAt != null
          || !timestamp(value.createdAt)) throw Error('Invalid project');
        return { projectId: ref.projectId, projectCreatedAt: value.createdAt, label: displayLabel(value.title) };
      });
      projects.set(ref.projectId, entry);
    }
    const result = await entry;
    if (ref.projectCreatedAt !== undefined && result.projectCreatedAt !== ref.projectCreatedAt) throw Error('Project changed');
    return result;
  }

  async function thread(ref: ThreadRef, slot: Slot, token: string = randomUUID()): Promise<Reviewed> {
    const primary = slot.binding?.threadId === ref.threadId;
    if (primary && (slot.status !== 'ready' || slot.binding.projectId !== ref.projectId
      || slot.binding.threadCreatedAt !== ref.threadCreatedAt)) throw Error('Dispatcher changed');
    const owner = await project(ref);
    // thread_read has no metadata-only view. Discard the bounded page, runs and wire links.
    const value = await read('t3_thread_read', { threadId: ref.threadId, historySource: 'live', view: 'messages',
      limit: 1, runLimit: 1, maxCharsPerItem: 256 });
    if (!liveRead(value, environmentId) || !liveRead(value.thread, environmentId)) throw Error('Thread unavailable');
    const item = value.thread;
    if (item.threadId !== ref.threadId || item.projectId !== ref.projectId || !timestamp(item.createdAt)
      || (ref.threadCreatedAt !== undefined && item.createdAt !== ref.threadCreatedAt)
      || item.deletedAt != null || item.archivedAt != null || item.settled === true || item.settledAt != null) throw Error('Thread changed');
    const title = displayLabel(item.title);
    const metadata = { token, title, projectLabel: owner.label, environmentLabel, threadCreatedAt: item.createdAt,
      link: `t3-thread://v2/${encodeURIComponent(environmentId)}/${encodeURIComponent(ref.threadId)}` as const };
    const pin: ReviewPin = { environmentId, serverVersion, projectId: ref.projectId, projectCreatedAt: owner.projectCreatedAt,
      threadId: ref.threadId, threadCreatedAt: item.createdAt, slot,
      displayDigest: hash(JSON.stringify([environmentLabel, owner.label, title])) };
    const target: JonesReviewTarget = primary && slot.status === 'ready'
      ? { ...metadata, kind: 'dispatcher', slotRevision: slot.revision, slotStatus: slot.status }
      : { ...metadata, kind: 'thread', slotRevision: null, slotStatus: null };
    const delivery = deliveryFor(scope, pin, item, primary);
    return { pin, target: delivery ? { ...target, delivery } : target };
  }
  return { environmentId, serverVersion, environmentLabel, fingerprint: identity.fingerprint, dispatcher, project, thread, finish };
}

/** Check the original binding again immediately before the transport call.
 * Active-profile and slot changes invalidate an earlier approval, even when
 * another thread happens to have exactly the same title. */
export async function liveReviewTarget(scope: ReviewScope, binding: Binding): Promise<JonesReviewTarget | null> {
  if (!scope.canDeliver?.() || !scope.bindings.includes(binding) || !binding.threadId ||
    !binding.projectCreatedAt || !binding.threadCreatedAt) return null;
  const review = await openReview(scope);
  const slot = await review.dispatcher();
  if (!slot) return null;
  const { target } = await review.thread({ ...binding, threadId: binding.threadId }, slot);
  if (!target.delivery || !await review.finish(slot) || !scope.current() || !scope.canDeliver()) return null;
  return target;
}

export function createReviewLookup() {
  const pins = new Map<string, ReviewPin>();
  function remember({ target, pin }: Reviewed) {
    if (pins.size >= 256) pins.delete(pins.keys().next().value!);
    pins.set(target.token, pin);
  }
  return {
    clear() { pins.clear(); },
    async targets(scope: ReviewScope, selected?: ThreadRef & { fingerprint: string }): Promise<JonesReviewTargets> {
      const review = await openReview(scope);
      const { environmentLabel } = review;
      // An ordinary thread can become Dispatcher. Fence every review token with
      // the primary slot, including a confirmed absence of a binding.
      const slot = await review.dispatcher();
      if (selected) {
        if (!slot || slot.binding?.threadId === selected.threadId || review.fingerprint !== selected.fingerprint
          || !timestamp(selected.threadCreatedAt)) throw Error('Selection changed');
        const reviewed = await review.thread(selected, slot);
        if (!(await review.finish(slot)) || reviewed.target.kind !== 'thread') throw Error('Invalid selection');
        remember(reviewed);
        return { environmentLabel, dispatcher: null, dispatcherStatus: 'not-requested', threads: [reviewed.target], projects: [], unavailableCount: 0 };
      }

      const saved: (Reviewed | (ProjectRef & { label: string }))[] = [];
      let unavailableCount = 0;
      const bindings = scope.bindings.filter(binding => binding.mode === 'new-thread' || binding.threadId !== slot?.binding?.threadId);
      // Limit concurrent reads even when the active profile has many saved destinations.
      for (let index = 0; index < bindings.length; index += 4) {
        const batch = bindings.slice(index, index + 4);
        const results = await Promise.allSettled(batch.map(async binding => {
          if (binding.mode === 'new-thread') return review.project(binding);
          if (!slot) throw Error('Dispatcher unavailable');
          return review.thread({ ...binding, threadId: binding.threadId! }, slot);
        }));
        for (const result of results) {
          if (result.status === 'rejected') { unavailableCount++; continue; }
          saved.push(result.value);
        }
      }

      const primary = slot?.status === 'ready' ? await review.thread(slot.binding, slot).catch(() => null) : null;
      const stable = await review.finish(slot);
      const threads: JonesReviewTargets['threads'][number][] = [];
      const projects: JonesSelection[] = [];
      for (const value of saved) {
        if (!('target' in value)) projects.push(scope.projectChoice(value, value.label, review.fingerprint));
        else if (value.target.kind === 'thread') {
          if (!stable) { unavailableCount++; continue; }
          remember(value);
          threads.push(value.target);
        }
      }
      const base = { environmentLabel, threads, projects, unavailableCount };
      if (!stable || !slot) return { ...base, dispatcher: null, dispatcherStatus: 'unavailable' };
      if (!primary) return { ...base, dispatcher: null, dispatcherStatus: slot.status === 'ready' ? 'unavailable' : slot.status };
      if (primary.target.kind !== 'dispatcher') throw Error('Invalid Dispatcher');
      remember(primary);
      return { ...base, dispatcher: primary.target, dispatcherStatus: primary.target.slotStatus };
    },
    async verify(scope: ReviewScope, token: string): Promise<JonesReviewTarget> {
      const pin = pins.get(token);
      if (!pin) throw Error('Unknown review target');
      try {
        const review = await openReview(scope);
        if (review.environmentId !== pin.environmentId || review.serverVersion !== pin.serverVersion) throw Error('Environment changed');
        if (!sameSlot(pin.slot, await review.dispatcher())) throw Error('Dispatcher changed');
        const current = await review.thread(pin, pin.slot, token);
        if (!(await review.finish(pin.slot)) || pins.get(token) !== pin
          || current.pin.displayDigest !== pin.displayDigest) throw Error('Review target changed');
        return current.target;
      } catch (error) {
        pins.delete(token);
        throw error;
      }
    },
  };
}
