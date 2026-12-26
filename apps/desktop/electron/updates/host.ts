import type { BuildReceipt, InstallationRecord, PreparedCandidate, UpdateArchitecture, UpdateErrorCode, UpdatePreferences, UpdateResult, UpdateStatus } from '@hq/contracts/updates';
import { verifyNativeBundle, type BundleVerifier } from './archive.js';
import { REPOSITORY_URL, UpdateFailure, closed, contract, object } from './contract.js';
import { checkCompatibility, discover, type DiscoveredCandidate, type DiscoveryOptions } from './discovery.js';
import { verifyProvenance, type ProvenanceVerifier } from './provenance.js';
import { createUpdateStorage, isDamaged, type SavedState, type UpdateStorage } from './storage.js';
import { nodeTransport, type Transport } from './transport.js';

export interface UpdateClock {
  now(): number;
  random(): number;
  setTimeout(callback: () => void, milliseconds: number): unknown;
  clearTimeout(timer: unknown): void;
}
export interface UpdateHostOptions {
  readonly installed: BuildReceipt | null;
  readonly record: InstallationRecord | null;
  readonly schedule: (candidate: PreparedCandidate) => Promise<void>;
  /** Cancels the accepted update only while it is this one. */
  readonly cancelScheduled: (candidateId: string) => Promise<void>;
  readonly recovery?: UpdateStatus['recovery'];
  /** The accepted update this start could not begin to install, with the failure. It is still scheduled. */
  readonly notInstalled?: { readonly code?: unknown; readonly syscall?: unknown; readonly candidate: PreparedCandidate } | null;
  readonly platform?: string;
  readonly architecture?: string;
  readonly adapters?: {
    readonly transport?: Transport;
    readonly verifyProvenance?: ProvenanceVerifier;
    readonly verifyBundle?: BundleVerifier;
    readonly storage?: UpdateStorage;
    readonly discover?: (options: DiscoveryOptions) => Promise<DiscoveredCandidate | null>;
    readonly clock?: UpdateClock;
  };
}
const messages: Readonly<Record<UpdateErrorCode, string>> = {
  unavailable: 'Updates are available in a configured macOS installation.',
  invalid: 'The update request is invalid.', busy: 'Another update operation is in progress.',
  'stale-candidate': 'The update changed. Check the current candidate before continuing.',
  network: 'The update service could not be reached. Try again later.',
  'rate-limited': 'The update service is busy. The next automatic check has been delayed.',
  provenance: 'The release could not be authenticated. Nothing was scheduled.',
  integrity: 'The downloaded update did not pass validation. Download it again.',
  unverified: 'HQ could not check the update just now. Try again.',
  incompatible: 'This update is not compatible with this installation.',
  space: 'There is not enough free space to prepare the update.',
  cancelled: 'The download was cancelled.', permission: 'The updater cannot access its own update storage.',
  'recovery-required': 'Update recovery needs attention. Your current session remains open.',
};
/** Says what became of the download, which decides what the person can do next. */
function explain(code: UpdateErrorCode, action?: string, downloadKept = false): string {
  if (code === 'integrity' && action === 'check') return 'The details of the latest update did not pass validation. Try again later.';
  if (code === 'unverified' && downloadKept) return 'HQ could not check the update just now. Your download was kept. Try again.';
  if (code === 'unverified' && action === 'download') return 'HQ could not check the download, so it was not kept. Download it again.';
  return messages[code];
}
/** Why this start could not install the scheduled update. Only Install compares the files with what was downloaded, so damage is not certain here. */
function explainNotInstalled(failure: { readonly code?: unknown }): NonNullable<UpdateStatus['error']> {
  if (isDamaged(failure) || failure.code === 'invalid') return { code: 'integrity', message: 'The scheduled update did not pass HQ’s check, so it was not installed. HQ tries again at its next start, or you can cancel it and install it again.' };
  if (failure.code === 'space') return { code: 'space', message: 'There was not enough free space to install the scheduled update. HQ tries again at its next start, or you can cancel it.' };
  if (failure.code === 'permission') return { code: 'permission', message: 'HQ may not change the folder it is installed in, so the scheduled update could not be installed. HQ tries again at its next start, or you can cancel it.' };
  if (failure.code === 'retained') return { code: 'space', message: 'The scheduled update could not be installed because HQ already keeps as many earlier versions as it may. Cancel it to stay on this version.' };
  return { code: 'unverified', message: 'The scheduled update could not be installed at this start. HQ tries again at its next start, or you can cancel it.' };
}
const defaultClock: UpdateClock = {
  now: () => Date.now(), random: () => Math.random(),
  setTimeout: (callback, milliseconds) => { const timer = setTimeout(callback, milliseconds); timer.unref(); return timer; },
  clearTimeout: timer => clearTimeout(timer as ReturnType<typeof setTimeout>),
};
const validPreferences = (value: unknown): value is UpdatePreferences => closed(value, ['automaticChecks', 'backgroundDownload']) && typeof value.automaticChecks === 'boolean' && typeof value.backgroundDownload === 'boolean';
const validTime = (value: unknown): value is string | null => value === null || typeof value === 'string' && value.length < 40 && !Number.isNaN(Date.parse(value));

export function createUpdateHost(options: UpdateHostOptions) {
  const clock = options.adapters?.clock ?? defaultClock;
  const architecture = options.architecture ?? process.arch;
  const installed = options.installed, record = options.record;
  let supported = false;
  try {
    if (installed && record && (options.platform ?? process.platform) === 'darwin' && ['arm64', 'x64'].includes(architecture)) {
      contract.validateBuildReceipt(installed);
      contract.validateInstallation(record);
      supported = !record.synthetic && installed.bundleId === 'org.jones-systems.hq.local' && installed.architecture === architecture && installed.channel === record.channel && installed.compatibilityEpoch === record.compatibilityEpoch;
    }
  } catch { supported = false; }
  const verify = options.adapters?.verifyProvenance ?? verifyProvenance;
  const storage = supported && record ? options.adapters?.storage ?? createUpdateStorage(record, options.adapters?.transport ?? nodeTransport, verify, options.adapters?.verifyBundle ?? verifyNativeBundle) : null;
  const restored = options.recovery?.state === 'restored';
  const recovery = options.recovery ? Object.freeze({
    state: /^[a-z][a-z-]{0,63}$/.test(options.recovery.state) ? options.recovery.state : 'held',
    message: restored ? 'The last update was not completed. HQ went back to the version before it, and your data was kept.' : 'HQ has retained update recovery information. Existing profile files are preserved.',
  }) : null;
  /** A finished rollback is only news: HQ checked the restored app before it started. Any other recovery holds every update action. */
  const unfinished = recovery !== null && !restored;
  let preferences: UpdatePreferences = { automaticChecks: true, backgroundDownload: false };
  /** The scheduled update, as the installation itself holds it. What this host saved can be older, missing or damaged. */
  let accepted: PreparedCandidate | null = options.notInstalled?.candidate ?? null;
  let candidate: DiscoveredCandidate | null = null, prepared: PreparedCandidate | null = null;
  let phase: UpdateStatus['phase'] = !supported ? 'unavailable' : unfinished ? 'held' : accepted ? 'scheduled' : 'idle';
  let lastCheckedAt: string | null = null, nextCheckAt: string | null = null;
  let progress: UpdateStatus['progress'] = null, error: UpdateStatus['error'] = options.notInstalled ? explainNotInstalled(options.notInstalled) : null;
  /** An installation request ended without a known result. HQ settles it when it next starts; nothing else here may clear it. */
  let uncertain = false;
  let disposed = false, started = false, initialized: Promise<void> | null = null;
  /** Why the saved state can't be used. It is not written over then, and an update can only be cancelled. */
  let unreadable: UpdateStatus['error'] = null;
  let timer: unknown = null, failures = 0, persistence = Promise.resolve();
  let operation: { kind: 'check' | 'download' | 'schedule' | 'cancelScheduled'; controller: AbortController; done: Promise<UpdateResult> } | null = null;
  const listeners = new Set<(status: UpdateStatus) => void>();

  function status(): UpdateStatus {
    const shown = accepted ?? candidate;
    return Object.freeze({
      schemaVersion: 1, phase, supported: supported && !disposed,
      installed: Object.freeze({ version: installed?.version ?? 'Development', sourceSha: installed?.sourceSha ?? null, channel: record?.channel ?? installed?.channel ?? 'preview' }),
      preferences: Object.freeze({ ...preferences }), lastCheckedAt, nextCheckAt,
      candidate: shown ? Object.freeze({ candidateId: shown.candidateId, version: shown.manifest.version, sourceSha: shown.manifest.sourceSha, size: shown.manifest.archive.size, publishedAt: shown.manifest.publishedAt }) : null,
      progress: progress ? Object.freeze({ ...progress }) : null, error: error ? Object.freeze({ ...error }) : null, recovery,
    });
  }
  function emit(): void {
    if (disposed) return;
    const value = status();
    for (const listener of listeners) { try { listener(value); } catch { /* A renderer listener cannot interrupt updater cleanup. */ } }
  }
  function result(code?: UpdateErrorCode): UpdateResult { return code ? { ok: false, code, status: status() } : { ok: true, status: status() }; }
  function failureCode(value: unknown): UpdateErrorCode {
    if (object(value) && value.unknownEffect === true) return 'recovery-required';
    if (object(value) && typeof value.code === 'string' && Object.hasOwn(messages, value.code)) return value.code as UpdateErrorCode;
    if (object(value) && ['EACCES', 'EPERM'].includes(String(value.code))) return 'permission';
    if (object(value) && value.code === 'ENOSPC') return 'space';
    return isDamaged(value) ? 'integrity' : 'unverified';
  }
  /** Where the known update stands when nothing is running. */
  function restingPhase(): UpdateStatus['phase'] { return uncertain ? 'held' : accepted ? 'scheduled' : prepared ? 'ready' : candidate ? 'available' : 'idle'; }
  function fail(code: UpdateErrorCode, message = messages[code]): UpdateResult {
    const held = uncertain;
    uncertain ||= code === 'recovery-required';
    if (!held) error = { code, message };
    // A failed action does not undo an update already found or prepared: it stays usable beside the error.
    phase = uncertain || candidate && !unreadable ? restingPhase() : 'error';
    progress = null;
    emit();
    return result(code);
  }
  function saved(): SavedState { return { schemaVersion: 1, preferences, lastCheckedAt, candidate, prepared, scheduled: accepted !== null && accepted.candidateId === prepared?.candidateId }; }
  /** Writes one at a time, each with what is true by then. New `settings` count once they are written. */
  function persist(settings?: UpdatePreferences): Promise<void> {
    const next = persistence.then(async () => {
      await storage!.write({ ...saved(), ...(settings ? { preferences: settings } : {}) });
      preferences = settings ?? preferences;
    });
    persistence = next.catch(() => {});
    return next;
  }
  function clearTimer(): void {
    if (timer !== null) clock.clearTimeout(timer);
    timer = null; nextCheckAt = null;
  }
  function scheduleCheck(initial = false): void {
    clearTimer();
    if (!started || disposed || !supported || unreadable || unfinished || uncertain || accepted || !preferences.automaticChecks) return;
    const base = initial ? 30000 : failures ? Math.min(6 * 60 * 60 * 1000, 60000 * 2 ** Math.min(failures, 9)) : 6 * 60 * 60 * 1000;
    const milliseconds = base + Math.floor(Math.max(0, Math.min(1, clock.random())) * (initial ? 60000 : base / 6));
    nextCheckAt = new Date(clock.now() + milliseconds).toISOString();
    timer = clock.setTimeout(() => {
      timer = null; nextCheckAt = null;
      if (operation) { scheduleCheck(); return; }
      void call('check', {}).then(checked => {
        if (checked.ok && !disposed && preferences.backgroundDownload && candidate && !prepared && !accepted && !operation) void call('download', { candidateId: candidate.candidateId });
      });
    }, milliseconds);
    emit();
  }
  async function initialize(): Promise<void> {
    if (!supported || disposed) return;
    if (initialized) return initialized;
    initialized = (async () => {
      await storage!.initialize();
      const value = await storage!.read();
      if (!value) return;
      if (!closed(value, ['schemaVersion', 'preferences', 'lastCheckedAt', 'candidate', 'prepared', 'scheduled']) || value.schemaVersion !== 1 || !validPreferences(value.preferences) || !validTime(value.lastCheckedAt) || typeof value.scheduled !== 'boolean') throw new UpdateFailure('integrity');
      preferences = { ...value.preferences }; lastCheckedAt = value.lastCheckedAt;
      if (value.candidate !== null) {
        if (!closed(value.candidate, ['candidateId', 'manifest', 'manifestHash', 'archiveURL', 'bundle'])) throw new UpdateFailure('integrity');
        const manifest = contract.validateManifest(value.candidate.manifest);
        // An update saved before this build was installed is spent, whether or not this build could have taken it.
        if (manifest.buildSequence <= installed!.buildSequence) return;
        try { checkCompatibility(manifest, installed!, record!, architecture as UpdateArchitecture); }
        catch (error) {
          // This installation can never take it, so it is as good as spent.
          if (failureCode(error) === 'incompatible') return;
          throw error;
        }
        if (typeof value.candidate.manifestHash !== 'string' || !/^[a-f0-9]{64}$/.test(value.candidate.manifestHash) || value.candidate.candidateId !== contract.candidateId(manifest) || value.candidate.archiveURL !== `${REPOSITORY_URL}/releases/download/${encodeURIComponent(manifest.releaseTag)}/${manifest.archive.name}`) throw new UpdateFailure('integrity');
        candidate = { ...value.candidate, manifest } as unknown as DiscoveredCandidate;
      }
      if (value.prepared !== null) {
        if (!candidate) throw new UpdateFailure('integrity');
        prepared = contract.validatePreparedCandidate(value.prepared);
      }
      if (value.scheduled && !prepared) throw new UpdateFailure('integrity');
      // The saved flag no longer counts: this start came after the accepted installation was tried.
      phase = unfinished ? 'held' : restingPhase();
    })().catch(value => {
      const code = failureCode(value);
      unreadable = { code, message: messages[code] };
      if (!accepted) fail(code);
      throw value;
    });
    return initialized;
  }
  function run(kind: NonNullable<typeof operation>['kind'], work: (signal: AbortSignal) => Promise<void>): Promise<UpdateResult> {
    if (operation) return Promise.resolve(result('busy'));
    const controller = new AbortController();
    const deadline = clock.setTimeout(() => controller.abort(new UpdateFailure(kind === 'schedule' ? 'unverified' : 'network')), kind === 'download' ? 10 * 60 * 1000 : 60000);
    const current = { kind, controller, done: Promise.resolve(result()) };
    operation = current;
    current.done = (async () => {
      try {
        await work(controller.signal);
        if (controller.signal.aborted && (kind === 'check' || kind === 'download')) throw controller.signal.reason;
        return result();
      } catch (value) {
        // An uncertain installation stays uncertain, even when the deadline or a cancellation came first.
        const own = failureCode(value), reason = controller.signal.reason;
        const code = own === 'recovery-required' || !controller.signal.aborted ? own : reason instanceof UpdateFailure ? reason.code : 'cancelled';
        if (kind === 'check') failures++;
        if (code === 'cancelled') { phase = restingPhase(); progress = null; error = null; emit(); return result('cancelled'); }
        return fail(code, explain(code, kind, prepared !== null || object(value) && value.downloadKept === true));
      } finally {
        clock.clearTimeout(deadline);
        if (operation === current) operation = null;
        if (kind === 'check') scheduleCheck();
      }
    })();
    return current.done;
  }

  async function call(route: unknown, params: unknown): Promise<UpdateResult> {
    const noParams = ['status', 'check', 'cancelDownload', 'cancelScheduled'];
    const valid = typeof route === 'string' && (noParams.includes(route) ? closed(params, []) : route === 'preferences' ? validPreferences(params) : ['download', 'schedule'].includes(route) && closed(params, ['candidateId']) && typeof params.candidateId === 'string' && /^[a-f0-9]{64}$/.test(params.candidateId));
    if (!valid) return result('invalid');
    if (disposed || !supported) return route === 'status' ? result() : result('unavailable');
    try { await initialize(); }
    catch { if (!accepted || route !== 'status' && route !== 'cancelScheduled') return result(unreadable?.code ?? 'integrity'); }
    if (disposed) return result('unavailable');
    if (route === 'status') return result();
    if (route === 'cancelDownload') {
      if (operation?.kind !== 'download') return result('invalid');
      const pending = operation;
      pending.controller.abort(new UpdateFailure('cancelled'));
      await pending.done;
      return result();
    }
    if (unfinished || uncertain) return result('recovery-required');
    if (route === 'preferences') {
      try { await persist({ ...(params as UpdatePreferences) }); }
      catch (value) {
        // Only the setting is in doubt, never an installation; whatever is running goes on.
        const failed = failureCode(value), code = failed === 'recovery-required' ? 'permission' : failed;
        if (!operation) return fail(code);
        error = { code, message: messages[code] };
        emit(); return result(code);
      }
      scheduleCheck(true); emit(); return result();
    }
    if (operation) return result('busy');
    if (route === 'cancelScheduled') {
      if (!accepted) return result('invalid');
      const { candidateId } = accepted;
      return run('cancelScheduled', async () => {
        try {
          await options.cancelScheduled(candidateId);
          accepted = null;
          if (!unreadable) await persist();
        } catch { throw new UpdateFailure('recovery-required'); }
        phase = unreadable ? 'error' : restingPhase(); error = unreadable; scheduleCheck(); emit();
      });
    }
    if (accepted) return result('busy');
    if (route === 'check') return run('check', async signal => {
      phase = 'checking'; error = null; progress = null; clearTimer(); emit();
      const found = await (options.adapters?.discover ?? discover)({ installed: installed!, record: record!, known: candidate, architecture: architecture as UpdateArchitecture, transport: options.adapters?.transport ?? nodeTransport, verify, cachePath: storage!.trustCache, signal });
      if (signal.aborted) throw signal.reason;
      if (prepared && found?.candidateId !== prepared.candidateId) { await storage!.discard(prepared); prepared = null; }
      candidate = found; lastCheckedAt = new Date(clock.now()).toISOString(); failures = 0;
      await persist();
      phase = restingPhase(); emit();
    });
    if (!candidate || (params as { candidateId: string }).candidateId !== candidate.candidateId) return result('stale-candidate');
    if (route === 'download') {
      if (prepared) return result();
      const selected = candidate;
      return run('download', async signal => {
        phase = 'downloading'; error = null; progress = { received: 0, total: selected.manifest.archive.size }; emit();
        let lastProgress = clock.now();
        const value = await storage!.prepare(selected, signal, received => {
          phase = 'downloading'; progress = { received, total: selected.manifest.archive.size };
          if (clock.now() - lastProgress >= 100 || received === selected.manifest.archive.size) { lastProgress = clock.now(); emit(); }
        }, () => { phase = 'verifying'; emit(); });
        if (signal.aborted) { await storage!.discard(value); throw signal.reason; }
        prepared = value;
        await persist();
        phase = 'ready'; progress = null; emit();
      });
    }
    if (route === 'schedule') {
      if (!prepared) return result('invalid');
      const selected = prepared, discovered = candidate;
      return run('schedule', async signal => {
        try { await storage!.validatePrepared(selected, discovered, signal); }
        catch (value) {
          // A damaged copy never becomes valid again; drop it so the update can be downloaded afresh.
          if (!signal.aborted && isDamaged(value)) { await storage!.discard(selected); prepared = null; await persist(); }
          throw value;
        }
        if (signal.aborted) throw signal.reason;
        try {
          await options.schedule(selected);
          accepted = selected;
          await persist();
        } catch (value) { throw object(value) && value.nothingScheduled === true ? value : new UpdateFailure('recovery-required'); }
        phase = 'scheduled'; error = null; clearTimer(); emit();
      });
    }
    return result('invalid');
  }

  return {
    status, call,
    subscribe(listener: (value: UpdateStatus) => void) { if (!disposed) listeners.add(listener); return () => { listeners.delete(listener); }; },
    start() {
      if (started || disposed || !supported) return;
      started = true;
      void initialize().then(() => { if (!disposed) { scheduleCheck(true); emit(); } }).catch(() => {});
    },
    async dispose() {
      if (disposed) return;
      disposed = true; clearTimer(); listeners.clear();
      operation?.controller.abort(new UpdateFailure('cancelled'));
      await operation?.done;
      await initialized?.catch(() => {});
      await persistence;
    },
  };
}
