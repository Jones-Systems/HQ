import { rmSync } from 'node:fs';
import { mkdtemp, rm, writeFile, readFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { json, item, state } from './fixtures.mjs';
export { json, item, state };
export const info = { state_version: 8, api: 2, features: ['items.batch_create', 'requests.replay'], request_retention: { max: 2000, evicted_through_version: 0 } };
export const clock = () => new Date('2026-11-01T03:30:00Z');
export function server(handler, version = info) {
  const calls = [];
  const deps = { env: { HQ_PLANNER_URL: 'http://127.0.0.1:3210' }, clock, fetch: async (url, options) => {
    const path = new URL(url).pathname;
    const call = { path, url, ...options, parsed: options.body ? JSON.parse(options.body) : undefined };
    calls.push(call);
    if (options.method === 'GET' && path === '/api/version') return typeof version === 'function' ? version(call) : json(version);
    if (options.method === 'GET' && path === '/api/state') return json(state());
    return handler(call, calls);
  } };
  return { deps, calls, writes: () => calls.filter(c => c.method !== 'GET') };
}
export function replay(overrides = {}) { return { schema: 'hq.planner.replay/v1', request_id: 'request-1234', method: 'POST', path: '/api/items', body_b64: Buffer.from('{"fields":{"title":"Synthetic"}}').toString('base64'), sent_after_version: 8, planner_url: 'http://127.0.0.1:3210', created_at: clock().toISOString(), ...overrides }; }
export const batchSpec = items => ({ schema: 'hq.planner.batch-create/v1', board: 'planner:main', items });
const signalCleanups = new Map();
let shuttingDown = false;
let signalCleanupPromise;
export function isShuttingDown() { return shuttingDown; }
async function drainPhase(phase, ran) {
  let ok = true;
  while (true) {
    const pending = [...signalCleanups.entries()]
      .filter(([fn, p]) => (phase === 'service' ? p === 'service' : p !== 'service') && !ran.has(fn))
      .map(([fn]) => fn);
    if (!pending.length) break;
    for (const fn of pending) ran.add(fn);
    const results = await Promise.allSettled(pending.map(fn => fn()));
    if (results.some(r => r.status !== 'fulfilled')) ok = false;
  }
  return ok;
}
const handleSignal = code => () => {
  shuttingDown = true;
  signalCleanupPromise ??= (async () => {
    const ran = new Set();
    let ok = true;
    while (true) {
      const before = ran.size;
      const servicesOk = await drainPhase('service', ran);
      const scratchesOk = await drainPhase('scratch', ran);
      if (!servicesOk || !scratchesOk) ok = false;
      if (ran.size === before) break;
    }
    process.exit(ok ? code : 1);
  })();
};
const onInterrupt = handleSignal(130);
const onTerminate = handleSignal(143);
export function registerSignalCleanup(fn, phase = 'scratch') {
  if (signalCleanups.size === 0) {
    process.once('SIGINT', onInterrupt);
    process.once('SIGTERM', onTerminate);
  }
  signalCleanups.set(fn, phase);
  return () => {
    signalCleanups.delete(fn);
    if (signalCleanups.size === 0) {
      process.removeListener('SIGINT', onInterrupt);
      process.removeListener('SIGTERM', onTerminate);
    }
  };
}
export async function scratch(t) {
  if (isShuttingDown()) throw Error('Shutting down');
  let root;
  const rootPromise = mkdtemp(join(tmpdir(), '.writes-')).then(dir => { root = dir; return dir; });
  const unregister = registerSignalCleanup(async () => {
    const dir = root ?? await rootPromise.catch(() => undefined);
    if (dir) rmSync(dir, { recursive: true, force: true });
  }, 'scratch');
  try {
    await rootPromise;
    if (isShuttingDown()) throw Error('Shutting down');
  } catch (error) {
    if (root) await rm(root, { recursive: true, force: true });
    unregister();
    throw error;
  }
  t.after(async () => { await rm(root, { recursive: true, force: true }); unregister(); });
  return { root, path: name => resolve(root, name), write: async (name, value) => { const path = resolve(root, name); await writeFile(path, JSON.stringify(value)); return path; }, read: async name => JSON.parse(await readFile(resolve(root, name), 'utf8')) };
}
export function itemReply(call, overrides = {}) { return json({ item: item({ ...(call.parsed?.fields ?? call.parsed?.patch), ...overrides }), state_version: 9 }); }
