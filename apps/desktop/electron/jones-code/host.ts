import { app, safeStorage, shell } from 'electron';
import { randomUUID } from 'node:crypto';
import { join } from 'node:path';
import type { JonesDescriptor, JonesDestination, JonesIdentity, JonesParams, JonesResult, JonesSelection, JonesStatus } from '@hq/contracts/jones-code';
import { record, keys } from '../services.js';
import { previewTarget } from '../preview/policy.js';
import { credentialCodec } from './credentials.js';
import { jsonStore } from './storage.js';
import { authorizeJones, type Credential } from './oauth.js';
import { createMcpClient, type McpClient } from './wire.js';
import { createReceiver, validHandoff, type Binding, type Ledger } from './receiver.js';
import { environmentIdentity, jonesId, liveRead, receiverId, safeLabel as label, timestamp } from './identity.js';
import { createReviewLookup, liveReviewTarget } from './review.js';
import { readProjectInventory } from './projects.js';
import { probeCompatibility, type Compatibility, type DeliveryMode } from './compatibility.js';
import { JONES_EXISTING_THREAD_QUALIFIED, JONES_NEW_THREAD_QUALIFIED } from './status.js';
interface Configuration { readonly base: string; readonly label: string; readonly bindings: readonly Binding[] }
interface Selection {
  readonly kind: 'project' | 'thread';
  readonly id: string;
  readonly projectId: string;
  readonly projectCreatedAt?: string;
  readonly threadCreatedAt?: string;
  readonly model: Binding['model'];
  readonly fingerprint: string;
  readonly epoch: number;
}
const key = (value: unknown) => typeof value === 'string' && value.length > 0 && value.length <= 256 && /^[a-zA-Z0-9:._-]+$/.test(value);
function createJonesConnectionHost(userData: string) {
  const directory = join(userData, 'jones-code');
  const configStore = jsonStore<Configuration>(directory, 'configuration.json');
  const credentials = jsonStore<Credential>(directory, 'credential.enc', credentialCodec(safeStorage));
  let config: Configuration | null | undefined, credential: Credential | null | undefined, client: McpClient | undefined;
  let state: JonesStatus['state'] = 'not-configured', generation = 0, serial = Promise.resolve();
  let observedAt: string | null = null;
  let verifiedHostId: string | undefined;
  const threadSelections = new Map<string, Selection>();
  const projectSelections = new Map<string, Selection>();
  const reviewSelections = new Map<string, Selection>();
  const reviews = createReviewLookup();
  function confirmHost(hostId: string) {
    if (verifiedHostId !== undefined && verifiedHostId !== hostId) throw Error('Environment changed');
    verifiedHostId = hostId;
  }
  function invalidateSelections() {
    generation++;
    threadSelections.clear();
    projectSelections.clear();
    reviewSelections.clear();
    reviews.clear();
  }
  function choice(pool: Map<string, Selection>, selection: Selection, label: string): JonesSelection {
    const token = randomUUID();
    // The bounded project inventory replaces this entire pool on refresh.
    if (pool !== projectSelections && pool.size >= 512) pool.delete(pool.keys().next().value!);
    pool.set(token, selection);
    return { token, label, kind: selection.kind };
  }
  let compatibility: Compatibility = { modes: [], reason: 'Delivery capabilities have not been verified' }, checkedAt = 0;
  const qualificationMode = () => !app.isPackaged && !!process.env.HQ_USER_DATA_DIR && process.env.HQ_QUALIFY_JONES === '1';
  const qualifiedModes = (): readonly DeliveryMode[] => state === 'connected' ? compatibility.modes.filter(mode => qualificationMode() || (mode === 'new-thread' ? JONES_NEW_THREAD_QUALIFIED : JONES_EXISTING_THREAD_QUALIFIED)) : [];
  function descriptor(): JonesDescriptor {
    const modes = qualifiedModes();
    return { kind: 'jones-code', label: 'Jones Code', provenance: 'jones', modes,
      qualification: modes.length ? { level: 'qualified', evidenceRef: 'hq-native-s1' } : { level: 'unqualified', reason: compatibility.modes.length ? 'Native Jones delivery qualification is required' : compatibility.reason } };
  }
  async function refreshCompatibility(force = false) {
    if (!force && Date.now() - checkedAt < 30000) return;
    compatibility = { modes: [], reason: 'Delivery capabilities are unavailable' };
    try {
      const connection = await getClient();
      const probe = await probeCompatibility(connection);
      if (connection !== client) return;
      const { hostId, fingerprint } = environmentIdentity(probe.identity);
      if (probe.verified) confirmHost(hostId);
      compatibility = config?.bindings.some(binding => binding.identity.fingerprint !== fingerprint)
        ? { modes: [], reason: 'Enrolled environment identity changed' } : probe.compatibility;
      observedAt = new Date().toISOString();
    } catch { /* A failed compatibility probe leaves project enrollment available and delivery closed. */ }
    checkedAt = Date.now();
  }
  const exclusive = <T>(fn: () => Promise<T>): Promise<T> => { const next = serial.then(fn); serial = next.then(() => {}, () => {}); return next; };
  async function load() {
    if (config === undefined) {
      const saved = await configStore.read();
      if (saved && (!previewTarget(saved.base) || !label(saved.label) || !Array.isArray(saved.bindings) || saved.bindings.length > 100)) throw Error('Invalid receiver configuration');
      config = saved;
    }
    if (!config) { state = 'not-configured'; return; }
    if (credential === undefined) credential = await credentials.read();
    if (!credential || credential.base !== config.base || credential.expiresAt <= Date.now()) { state = 'needs-authorization'; return; }
    if (state !== 'authorizing') state = 'connected';
  }
  async function getClient() {
    await load(); if (state !== 'connected' || !config || !credential) throw Error('Needs authorization');
    const boundCredential = credential;
    client ??= createMcpClient({ base: config.base, token: async () => { if (boundCredential.expiresAt <= Date.now()) throw Error('Needs authorization'); return boundCredential.accessToken; }, unauthorized: () => { if (credential?.sessionLabel === boundCredential.sessionLabel) { state = 'needs-authorization'; credential = null; client = undefined; observedAt = null; invalidateSelections(); } } });
    return client;
  }
  async function sessionLabel() { await getClient(); return credential!.sessionLabel; }
  const receiver = createReceiver({ client: getClient, sessionLabel, binding: async locator => { await load(); const binding = config?.bindings.find(b => b.locator === locator); if (!binding) throw Error('Binding unavailable'); return binding; }, ledger: jsonStore<Ledger>(directory, 'ledger.json') });
  function status(): JonesStatus {
    const destinations: JonesDestination[] = (config?.bindings ?? []).map(binding => ({ destinationId: binding.locator as JonesDestination['destinationId'], label: binding.label, endpoint: { transport: 'jones-code', locator: binding.locator }, mode: binding.mode, identity: binding.identity,
      ...(binding.mode === 'existing-thread' ? { threadRef: binding.identity.receiverId as unknown as NonNullable<JonesDestination['threadRef']> } : {}), ...(binding.model ? { model: binding.model } : {}),
      deliveryQualified: qualifiedModes().includes(binding.mode), deliveryReason: descriptor().qualification.level === 'unqualified' ? (descriptor().qualification as { reason: string }).reason : compatibility.reason,
      freshness: { status: state === 'connected' && observedAt ? 'fresh' : 'stale', lastSuccessAt: observedAt, generation }, status: state === 'connected' && observedAt ? 'reachable' : 'unknown' }));
    return { state, descriptor: descriptor(), destinations };
  }
  async function readIdentity() {
    const value = await (await getClient()).call('t3_environment_read', {});
    if (!record(value) || !jonesId(value.environmentId) || !liveRead(value, value.environmentId)) throw Error('Identity unavailable');
    const identity = environmentIdentity(value);
    if (verifiedHostId !== undefined && identity.hostId !== verifiedHostId) throw Error('Environment changed');
    return { environmentId: value.environmentId, ...identity };
  }
  function checkProjectIdentity(profile: Profile, { hostId, fingerprint }: { hostId: string; fingerprint: string }) {
    if (!config || config.base !== profile.base || (profile.hostId !== undefined && profile.hostId !== hostId)
      || (verifiedHostId !== undefined && verifiedHostId !== hostId)
      || config.bindings.some(binding => binding.identity.hostId !== hostId || binding.identity.fingerprint !== fingerprint)) {
      throw Error('Enrolled identity changed');
    }
  }
  async function environment(profile?: Profile): Promise<{ hostId: string; fingerprint: string }> {
    const epoch = generation;
    const { hostId, fingerprint } = await readIdentity();
    if (epoch !== generation) throw Error('Profile changed');
    if (profile) checkProjectIdentity(profile, { hostId, fingerprint });
    observedAt = new Date().toISOString();
    return { hostId, fingerprint };
  }
  async function projects(profile: Profile, active: () => boolean) {
    const epoch = generation;
    const connection = await getClient();
    const current = () => active() && generation === epoch && client === connection && config?.base === profile.base
      && state === 'connected' && !!credential && credential.expiresAt > Date.now();
    const inventory = await readProjectInventory({
      client: connection, current,
      checkIdentity: identity => checkProjectIdentity(profile, identity),
    });
    if (!current()) throw Error('Profile changed');
    return inventory;
  }
  async function reviewScope(profile: Profile, active: () => boolean, epoch = generation) {
    const connection = await getClient();
    if (!config || config.base !== profile.base) throw Error('Profile mismatch');
    const settings = config;
    const current = () => settings === config && active() && epoch === generation && connection === client && state === 'connected'
      && !!credential && credential.expiresAt > Date.now();
    return {
      canDeliver: () => current() && qualifiedModes().includes('existing-thread'),
      client: connection, profile, bindings: config.bindings, current, confirmHost,
      projectChoice: (project: { projectId: string; projectCreatedAt?: string }, title: string, fingerprint: string) =>
        choice(reviewSelections, { kind: 'project', id: project.projectId, projectId: project.projectId,
          projectCreatedAt: project.projectCreatedAt, model: null, fingerprint, epoch }, title),
    };
  }
  return {
    environment, projects, invalidateSelections,
    async projectChoices(profile: Profile, active: () => boolean): Promise<JonesSelection[]> {
      const epoch = generation;
      const { identity, listing } = await projects(profile, active);
      if (!active() || epoch !== generation) throw Error('Profile changed');
      threadSelections.clear();
      projectSelections.clear();
      return listing.projects.map(item => choice(projectSelections, {
        kind: 'project', id: item.id, projectId: item.id, projectCreatedAt: item.createdAt,
        model: null, fingerprint: identity.fingerprint, epoch,
      }, item.title.trim()));
    },
    async review(route: 'jonesCode.reviewTargets' | 'jonesCode.verifyReviewTarget', params: Record<string, unknown>, profile: Profile, active: () => boolean) {
      const epoch = generation;
      const scope = await reviewScope(profile, active, epoch);
      if (route === 'jonesCode.verifyReviewTarget') return reviews.verify(scope, String(params.token));
      if (params.threadToken === undefined) return reviews.targets(scope);
      const token = String(params.threadToken);
      const selected = reviewSelections.get(token) ?? threadSelections.get(token);
      if (!selected || selected.kind !== 'thread' || selected.epoch !== epoch) throw Error('Selection unavailable');
      return reviews.targets(scope, { ...selected, threadId: selected.id });
    },
    async call(route: unknown, params: unknown, selection?: { profile: Profile; active(): boolean }): Promise<JonesResult<unknown>> {
      if (!record(params) || typeof route !== 'string') return { ok: false, kind: 'invalid' };
      const empty = ['jonesCode.status', 'jonesCode.authorize'].includes(route);
      if (empty && !keys(params, [])) return { ok: false, kind: 'invalid' };
      try {
        await load();
        if (route === 'jonesCode.status') { if (state === 'connected') await refreshCompatibility(); return { ok: true, value: status() }; }
        if (route === 'jonesCode.configure') {
          if (!keys(params, ['baseUrl', 'label']) || !label(params.label)) return { ok: false, kind: 'invalid' };
          const target = previewTarget(params.baseUrl); if (!target || !['', '/'].includes(target.pathname) || target.search || target.hash) return { ok: false, kind: 'invalid' };
          return await exclusive(async () => {
            if (state === 'authorizing') return { ok: false, kind: 'unavailable' };
            const next: Configuration = { base: target.origin, label: String(params.label), bindings: config?.base === target.origin ? config.bindings : [] };
            await configStore.write(next); config = next; invalidateSelections(); client = undefined; checkedAt = 0;
            if (credential?.base !== next.base) credential = null;
            await load(); return { ok: true, value: status() };
          });
        }
        if (route === 'jonesCode.authorize') {
          if (!config || state === 'authorizing') return { ok: false, kind: 'unavailable' };
          state = 'authorizing'; invalidateSelections();
          try { const value = await authorizeJones(config.base, url => shell.openExternal(url)); await credentials.write(value); credential = value; client = undefined; state = 'connected'; checkedAt = 0; await refreshCompatibility(true); }
          catch { state = 'needs-authorization'; return { ok: false, kind: 'unavailable' }; }
          return { ok: true, value: status() };
        }
        if (route === 'jonesCode.listThreads') {
          if (!keys(params, ['token']) || !key(params.token)) return { ok: false, kind: 'invalid' };
          const token = String(params.token);
          const reviewing = reviewSelections.has(token);
          const selected = (reviewing ? reviewSelections : projectSelections).get(token);
          if (!selected || selected.kind !== 'project' || selected.epoch !== generation) return { ok: false, kind: 'unavailable' };
          const identity = await readIdentity();
          if (identity.fingerprint !== selected.fingerprint || selected.epoch !== generation) throw Error('Profile changed');
          const value = await (await getClient()).call('t3_thread_list', { projectId: selected.id, limit: 100, historySource: 'live' });
          if (selected.epoch !== generation || !liveRead(value, identity.environmentId) || !Array.isArray(value.threads)
            || value.threads.length > 100 || (value.projectId !== undefined && value.projectId !== selected.id)) throw Error('Threads unavailable');
          const choices: JonesSelection[] = [];
          for (const item of value.threads) {
            if (!liveRead(item, identity.environmentId) || !jonesId(item.threadId) || item.projectId !== selected.id
              || !timestamp(item.createdAt) || !label(item.title) || item.settled === true || item.settledAt != null
              || item.deletedAt != null || item.archivedAt != null) continue;
            const model = label(item.providerInstanceId) && label(item.model)
              ? { provider: String(item.providerInstanceId), model: String(item.model) } : null;
            if (!model && !reviewing) continue;
            choices.push(choice(reviewing ? reviewSelections : threadSelections, { ...selected, kind: 'thread', id: item.threadId,
              threadCreatedAt: item.createdAt, model }, item.title.trim()));
          }
          return { ok: true, value: choices };
        }
        if (route === 'jonesCode.bind') {
          if (!keys(params, ['token', 'mode', 'label']) || !key(params.token) || !label(params.label)
            || (params.mode !== 'existing-thread' && params.mode !== 'new-thread')) return { ok: false, kind: 'invalid' };
          const selected = (params.mode === 'new-thread' ? projectSelections : threadSelections).get(String(params.token));
          if (!selected || selected.epoch !== generation || (params.mode === 'new-thread' ? selected.kind !== 'project' : selected.kind !== 'thread')) return { ok: false, kind: 'unavailable' };
          const observed = await environment();
          if (observed.fingerprint !== selected.fingerprint) return { ok: false, kind: 'unavailable' };
          const mode = params.mode;
          const identity: JonesIdentity = { hostId: observed.hostId as JonesIdentity['hostId'], receiverId: receiverId(observed.hostId, mode, selected.id), fingerprint: observed.fingerprint };
          return await exclusive(async () => {
            if (!config || selected.epoch !== generation) return { ok: false, kind: 'unavailable' };
            const previous = config.bindings.find(b => b.mode === params.mode && b.projectId === selected.projectId && b.threadId === (selected.kind === 'thread' ? selected.id : undefined));
            if ((!previous && config.bindings.length >= 100) || (previous && previous.identity.fingerprint !== observed.fingerprint)
              || (previous?.threadCreatedAt !== undefined && previous.threadCreatedAt !== selected.threadCreatedAt)
              || (previous?.projectCreatedAt !== undefined && previous.projectCreatedAt !== selected.projectCreatedAt)) return { ok: false, kind: 'unavailable' };
            const binding: Binding = { locator: previous?.locator ?? `destination:${randomUUID()}`, label: String(params.label), mode,
              projectId: selected.projectId, projectCreatedAt: selected.projectCreatedAt,
              ...(selected.kind === 'thread' ? { threadId: selected.id, threadCreatedAt: selected.threadCreatedAt } : {}), identity, model: selected.model };
            const next = { ...config, bindings: [...config.bindings.filter(b => b.locator !== binding.locator), binding] }; await configStore.write(next); config = next; invalidateSelections();
            return { ok: true, value: status() };
          });
        }
        if (!key(params.locator)) return { ok: false, kind: 'invalid' };
        const locator = String(params.locator);
        if (route === 'jonesCode.identify' && keys(params, ['locator'])) {
          await refreshCompatibility(true); const binding = config?.bindings.find(b => b.locator === locator);
          if (!binding || !qualifiedModes().includes(binding.mode)) return { ok: false, kind: 'unavailable', reason: compatibility.reason };
          return { ok: true, value: await receiver.identify(locator) };
        }
        if (route === 'jonesCode.send') {
          if (!keys(params, ['locator', 'handoff']) || !validHandoff(params.handoff)) return { ok: false, kind: 'invalid' };
          const binding = config?.bindings.find(b => b.locator === locator);
          await refreshCompatibility(true);
          if (!binding || !qualifiedModes().includes(binding.mode)) return { ok: true, value: { kind: 'rejected', reason: 'This environment is not qualified for delivery' } };
          if (binding.mode === 'existing-thread') {
            if (!selection?.active() || !params.handoff.destination.destinationId.startsWith('review-v1:')) {
              return { ok: true, value: { kind: 'rejected', reason: 'Review the current destination before sending.' } };
            }
            const scope = await reviewScope(selection.profile, selection.active);
            return { ok: true, value: await receiver.send(locator, params.handoff, {
              current: scope.canDeliver,
              check: candidate => candidate === binding ? liveReviewTarget(scope, candidate) : Promise.resolve(null),
            }) };
          }
          if (params.handoff.destination.destinationId !== locator) return { ok: false, kind: 'invalid' };
          return { ok: true, value: await receiver.send(locator, params.handoff) };
        }
        if (route === 'jonesCode.fence') { await refreshCompatibility(true); if (!qualifiedModes().includes('new-thread')) return { ok: false, kind: 'unavailable', reason: compatibility.reason }; }
        if ((route === 'jonesCode.lookup' || route === 'jonesCode.fence') && keys(params, ['locator', 'idempotencyKey']) && key(params.idempotencyKey)) return { ok: true, value: await receiver[route === 'jonesCode.lookup' ? 'lookup' : 'fence'](locator, String(params.idempotencyKey)) };
        if (route === 'jonesCode.readEvidence' && keys(params, ['locator', 'idempotencyKey', 'dispatchId', 'attemptId', 'receiptId']) && [params.idempotencyKey, params.dispatchId, params.attemptId, params.receiptId].every(key)) return { ok: true, value: await receiver.readEvidence(locator, String(params.idempotencyKey), params as unknown as JonesParams['jonesCode.readEvidence']) };
        return { ok: false, kind: 'invalid' };
      } catch { return { ok: false, kind: route === 'jonesCode.send' ? 'unknown' : 'unavailable' }; }
    },
  };
}

interface Profile { readonly token: string; readonly base: string; readonly label: string; readonly hostId?: string }
interface Profiles { readonly active: string | null; readonly profiles: readonly Profile[] }
export function createJonesHost(userData: string) {
  const store = jsonStore<Profiles>(join(userData, 'jones-code'), 'profiles.json');
  const hosts = new Map<string, ReturnType<typeof createJonesConnectionHost>>();
  let configuration: Profiles | undefined, serial = Promise.resolve();
  async function load() {
    configuration ??= await store.read() ?? { active: null, profiles: [] };
    if (!Array.isArray(configuration.profiles) || configuration.profiles.length > 16
      || configuration.profiles.some(p => !jonesId(p.token) || !previewTarget(p.base) || !label(p.label))
      || new Set(configuration.profiles.map(p => p.token)).size !== configuration.profiles.length) throw Error('Profiles unavailable');
    return configuration;
  }
  function host(profile: Profile) { let value = hosts.get(profile.token); if (!value) { value = createJonesConnectionHost(join(userData, 'jones-code', 'profiles', profile.token)); hosts.set(profile.token, value); } return value; }
  async function selected(hostId?: string) {
    const state = await load();
    const matches = state.profiles.filter(p => hostId !== undefined ? p.hostId === hostId : p.token === state.active);
    const [profile] = matches;
    if (!profile || matches.length !== 1) throw Error('Environment is missing or ambiguous');
    return { profile, connection: host(profile), active: () => configuration === state };
  }
  async function status() {
    const state = await load(); const snapshots = await Promise.all(state.profiles.map(async profile => ({ profile, result: await host(profile).call('jonesCode.status', {}) })));
    const active = snapshots.find(item => item.profile.token === state.active)?.result;
    const fallback: JonesStatus = { state: 'not-configured', destinations: [], descriptor: { kind: 'jones-code', label: 'Jones Code', provenance: 'jones', modes: ['existing-thread'], qualification: { level: 'unqualified', reason: 'Native Jones qualification required' } } };
    const value = active?.ok ? active.value as JonesStatus : fallback;
    const modes = [...new Set(snapshots.flatMap(item => item.result.ok ? (item.result.value as JonesStatus).descriptor.modes : []))];
    const aggregateDescriptor: JonesDescriptor = modes.length ? { ...value.descriptor, modes, qualification: { level: 'qualified', evidenceRef: 'hq-native-s1' } } : value.descriptor;
    return { ...value, descriptor: aggregateDescriptor, destinations: snapshots.flatMap(item => item.result.ok ? (item.result.value as JonesStatus).destinations : []), profiles: state.profiles.map(p => ({ token: p.token, label: p.label, active: p.token === state.active })) };
  }
  async function rememberHost(profile: Profile, hostId: string, active: () => boolean) {
    const next = serial.then(async () => {
      const state = await load();
      if (!active()) throw Error('Profile changed');
      if (state.profiles.some(p => p.token !== profile.token && p.hostId === hostId)) throw Error('Ambiguous environment');
      if (profile.hostId === hostId) return;
      const updated = { ...state, profiles: state.profiles.map(p => p.token === profile.token ? { ...p, hostId } : p) };
      await store.write(updated);
      configuration = updated;
    });
    serial = next.catch(() => {}); await next;
  }
  async function activate(current: Profiles, next: Profiles) {
    await store.write(next);
    if (current.active !== null && current.active !== next.active) hosts.get(current.active)?.invalidateSelections();
    configuration = next;
  }
  return {
    async environment(hostId?: string) {
      const { profile, connection, active } = await selected(hostId);
      const identity = await connection.environment(profile);
      await rememberHost(profile, identity.hostId, active);
      return identity;
    },
    async projects(hostId?: string) {
      const { profile, connection, active } = await selected(hostId);
      return (await connection.projects(profile, active)).listing;
    },
    async call(route: unknown, params: unknown): Promise<JonesResult<unknown>> {
      if (!record(params)) return { ok: false, kind: 'invalid' };
      try {
        if (route === 'jonesCode.configure') {
          if (!keys(params, ['baseUrl', 'label']) || !label(params.label)) return { ok: false, kind: 'invalid' };
          const url = previewTarget(params.baseUrl); if (!url || url.pathname !== '/' || url.search || url.hash) return { ok: false, kind: 'invalid' };
          const operation = serial.then(async (): Promise<JonesResult<unknown>> => {
            const current = await load(); const existing = current.profiles.find(p => p.base === url.origin);
            if (!existing && current.profiles.length >= 16) return { ok: false, kind: 'unavailable' };
            const profile: Profile = existing ? { ...existing, label: String(params.label) } : { token: randomUUID(), base: url.origin, label: String(params.label) };
            const result = await host(profile).call(route, params); if (!result.ok) return result;
            const next = { active: profile.token, profiles: [...current.profiles.filter(p => p.token !== profile.token), profile] }; await activate(current, next);
            return { ok: true, value: await status() };
          }); serial = operation.then(() => {}, () => {}); return await operation;
        }
        if (route === 'jonesCode.selectProfile') {
          if (!keys(params, ['token']) || !key(params.token)) return { ok: false, kind: 'invalid' };
          const operation = serial.then(async (): Promise<JonesResult<unknown>> => { const current = await load(); if (!current.profiles.some(p => p.token === params.token)) return { ok: false, kind: 'unavailable' }; const next = { ...current, active: String(params.token) }; await activate(current, next); return { ok: true, value: await status() }; });
          serial = operation.then(() => {}, () => {}); return await operation;
        }
        if (route === 'jonesCode.status') return keys(params, []) ? { ok: true, value: await status() } : { ok: false, kind: 'invalid' };
        if (route === 'jonesCode.projects') {
          if (!keys(params, [])) return { ok: false, kind: 'invalid' };
          const { profile, connection, active } = await selected();
          return { ok: true, value: await connection.projectChoices(profile, active) };
        }
        // Resolve review tokens only against the active profile. Never enter
        // the cross-profile delivery locator search, even for malformed input.
        if (route === 'jonesCode.reviewTargets' || route === 'jonesCode.verifyReviewTarget' || route === 'jonesCode.openReviewTarget') {
          const valid = route === 'jonesCode.reviewTargets'
            ? keys(params, []) || (keys(params, ['threadToken']) && key(params.threadToken))
            : keys(params, ['token']) && key(params.token);
          if (!valid) return { ok: false, kind: 'invalid' };
          const current = await load();
          const profile = current.profiles.find(p => p.token === current.active);
          if (!profile) return { ok: false, kind: 'unavailable' };
          const lookup = route === 'jonesCode.openReviewTarget' ? 'jonesCode.verifyReviewTarget' : route;
          const value = await host(profile).review(lookup, params, profile, () => configuration === current);
          if (route === 'jonesCode.openReviewTarget') {
            if (configuration !== current || !('link' in value)) return { ok: false, kind: 'unavailable' };
            // Build the desktop route from the verified identity alone. No web redirect or prompt query.
            const parts = /^t3-thread:\/\/v2\/([^/?#]+)\/([^/?#]+)$/u.exec(value.link);
            if (!parts) return { ok: false, kind: 'invalid' };
            const environment = decodeURIComponent(parts[1]!);
            const thread = decodeURIComponent(parts[2]!);
            if (!jonesId(environment) || !jonesId(thread)) return { ok: false, kind: 'invalid' };
            const link = `t3code://threads/${encodeURIComponent(environment)}/${encodeURIComponent(thread)}`;
            try { await shell.openExternal(link); }
            catch { return { ok: false, kind: 'unknown' }; }
            return { ok: true, value: { requested: true } };
          }
          return configuration === current ? { ok: true, value } : { ok: false, kind: 'unavailable' };
        }
        if (route === 'jonesCode.send') {
          const current = await selected();
          return current.connection.call(route, params, current);
        }
        let target: ReturnType<typeof createJonesConnectionHost>;
        if (typeof params.locator === 'string' && route !== 'jonesCode.listThreads') {
          const current = await load(); let found: typeof target | undefined;
          for (const profile of current.profiles) { const candidate = host(profile), result = await candidate.call('jonesCode.status', {}); if (result.ok && (result.value as JonesStatus).destinations.some(destination => destination.endpoint.locator === params.locator)) { found = candidate; break; } }
          if (!found) return { ok: false, kind: 'unavailable' }; target = found;
        } else target = (await selected()).connection;
        const result = await target.call(route, params);
        if (result.ok && ['jonesCode.authorize', 'jonesCode.bind'].includes(String(route))) return { ok: true, value: await status() };
        return result;
      } catch { return { ok: false, kind: route === 'jonesCode.send' ? 'unknown' : 'unavailable' }; }
    },
  };
}
