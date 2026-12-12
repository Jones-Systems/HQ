import { randomUUID } from 'node:crypto';
import type { JonesReviewTarget, JonesReviewTargets, JonesSelection } from '@hq/contracts/jones-code';
import { record } from '../services.js';
import { matchingEnvironment } from './compatibility.js';
import { environmentIdentity, hash, jonesId, liveRead, receiverId, safeLabel, timestamp } from './identity.js';
import type { Binding } from './receiver.js';
import type { McpClient } from './wire.js';

interface ProjectRef { readonly projectId: string; readonly projectCreatedAt?: string }
interface ThreadRef extends ProjectRef { readonly threadId: string; readonly threadCreatedAt?: string }
interface Slot extends ThreadRef {
  readonly threadCreatedAt: string;
  readonly revision: number;
  readonly status: 'ready' | 'routing';
  readonly updatedAt: string;
}
interface ReviewPin extends ThreadRef {
  readonly environmentId: string;
  readonly serverVersion: string;
  readonly threadCreatedAt: string;
  readonly slot: Slot | null;
  readonly displayDigest: string;
}
interface Reviewed { readonly pin: ReviewPin; readonly target: JonesReviewTarget }
type InactiveDispatcher = 'unavailable' | 'unbound' | 'needs_reset';
type ReviewTool = 't3_environment_read' | 't3_dispatcher_get' | 't3_project_read' | 't3_thread_read';
interface ReviewScope {
  readonly client: McpClient;
  readonly profile: { readonly hostId?: string; readonly label: string };
  readonly bindings: readonly Binding[];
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

function sameSlot(a: Slot, b: Slot) {
  return a.revision === b.revision && a.status === b.status && a.updatedAt === b.updatedAt
    && a.projectId === b.projectId && a.threadId === b.threadId && a.threadCreatedAt === b.threadCreatedAt;
}

// A review is a fresh read of the active connection. It never refreshes delivery
// qualification, persists a binding or uses a delivery locator.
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

  async function finish() {
    const end = await read('t3_environment_read', {});
    if (!scope.current() || !liveRead(end, environmentId) || !matchingEnvironment(end, descriptor)
      || displayLabel(end.label ?? scope.profile.label) !== environmentLabel) throw Error('Environment changed');
  }

  async function dispatcher(): Promise<Slot | InactiveDispatcher> {
    const result = await read('t3_dispatcher_get', {});
    if (!liveRead(result, environmentId) || result.slot !== 'primary' || !Number.isSafeInteger(result.revision)
      || Number(result.revision) < 0) return 'unavailable';
    if (result.status === 'unbound' || result.status === 'needs_reset') return result.status;
    const binding = result.binding;
    if ((result.status !== 'ready' && result.status !== 'routing') || result.issueReason != null
      || !record(binding) || !jonesId(binding.projectId) || !jonesId(binding.threadId)
      || !timestamp(binding.threadCreatedAt) || !timestamp(binding.updatedAt)) return 'unavailable';
    return { status: result.status, revision: Number(result.revision), updatedAt: binding.updatedAt,
      projectId: binding.projectId, threadId: binding.threadId, threadCreatedAt: binding.threadCreatedAt };
  }

  const projects = new Map<string, Promise<ProjectRef & { label: string }>>();
  async function project(ref: ProjectRef) {
    let entry = projects.get(ref.projectId);
    if (!entry) {
      entry = read('t3_project_read', { projectId: ref.projectId }).then(value => {
        if (!liveRead(value, environmentId) || value.id !== ref.projectId || value.deletedAt != null || value.archivedAt != null
          || (value.createdAt !== undefined && !timestamp(value.createdAt))) throw Error('Invalid project');
        return { projectId: ref.projectId, projectCreatedAt: value.createdAt, label: displayLabel(value.title) };
      });
      projects.set(ref.projectId, entry);
    }
    const result = await entry;
    if (ref.projectCreatedAt !== undefined && result.projectCreatedAt !== ref.projectCreatedAt) throw Error('Project changed');
    return result;
  }

  async function thread(ref: ThreadRef, slot: Slot | null, token: string): Promise<Reviewed> {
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
    const target: JonesReviewTarget = slot
      ? { ...metadata, kind: 'dispatcher', slotRevision: slot.revision, slotStatus: slot.status }
      : { ...metadata, kind: 'thread', slotRevision: null, slotStatus: null };
    return { pin, target };
  }
  async function primary(expected?: ReviewPin, token: string = randomUUID()): Promise<Reviewed | InactiveDispatcher> {
    const before = await dispatcher();
    if (typeof before === 'string') return before;
    if (expected && (!expected.slot || !sameSlot(expected.slot, before))) throw Error('Dispatcher changed');
    const reviewed = await thread(expected ?? before, before, token);
    const after = await dispatcher();
    if (typeof after === 'string' || !sameSlot(before, after)) throw Error('Dispatcher changed');
    return reviewed;
  }
  return { environmentId, serverVersion, environmentLabel, fingerprint: identity.fingerprint, primary, project, thread, finish };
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
      if (selected) {
        if (review.fingerprint !== selected.fingerprint || !timestamp(selected.threadCreatedAt)) throw Error('Selection changed');
        const reviewed = await review.thread(selected, null, randomUUID());
        await review.finish();
        if (reviewed.target.kind !== 'thread') throw Error('Invalid selection');
        remember(reviewed);
        return { environmentLabel, dispatcher: null, dispatcherStatus: 'not-requested', threads: [reviewed.target], projects: [], unavailableCount: 0 };
      }

      const saved: (Reviewed | (ProjectRef & { label: string }))[] = [];
      let unavailableCount = 0;
      // Limit concurrent reads even when the active profile has many saved destinations.
      for (let index = 0; index < scope.bindings.length; index += 4) {
        const batch = scope.bindings.slice(index, index + 4);
        const results = await Promise.allSettled(batch.map(async binding => {
          if (binding.mode === 'new-thread') return review.project(binding);
          return review.thread({ ...binding, threadId: binding.threadId! }, null, randomUUID());
        }));
        for (const result of results) {
          if (result.status === 'rejected') { unavailableCount++; continue; }
          saved.push(result.value);
        }
      }

      const primary = await review.primary().catch(() => 'unavailable' as const);
      await review.finish();
      const threads: JonesReviewTargets['threads'][number][] = [];
      const projects: JonesSelection[] = [];
      for (const value of saved) {
        if (!('target' in value)) projects.push(scope.projectChoice(value, value.label, review.fingerprint));
        else if (value.target.kind === 'thread') {
          remember(value);
          threads.push(value.target);
        }
      }
      const base = { environmentLabel, threads, projects, unavailableCount };
      if (typeof primary === 'string') return { ...base, dispatcher: null, dispatcherStatus: primary };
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
        const current = pin.slot ? await review.primary(pin, token) : await review.thread(pin, null, token);
        if (typeof current === 'string') throw Error('Dispatcher unavailable');
        await review.finish();
        if (pins.get(token) !== pin || current.pin.displayDigest !== pin.displayDigest) throw Error('Review target changed');
        return current.target;
      } catch (error) {
        pins.delete(token);
        throw error;
      }
    },
  };
}
