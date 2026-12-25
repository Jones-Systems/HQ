import { expect, it } from 'vitest';
import type { CatalogSnapshot } from '@hq/contracts/catalog';
import { createSourceHost } from './host.js';
import type { State } from './registry.js';

const waiting = Symbol('waiting');
const soon = <T>(answer: Promise<T>) => Promise.race([answer, new Promise<typeof waiting>(resolve => setTimeout(() => resolve(waiting), 300))]);

function sources(options: { choose?: () => Promise<void>; fetch?: (url: URL) => Promise<Response> } = {}) {
  let disk: State = { schema: 'hq.sources/v2', sources: [] };
  const map = async (_: unknown, context: unknown) => ({ ...(context as object), complete: true, entries: [] }) as unknown as CatalogSnapshot;
  return createSourceHost({
    userData: 'unused', store: { read: async () => structuredClone(disk), write: async next => { disk = structuredClone(next); } },
    catalog: { call: async route => { if (route === 'catalog.chooseRoot') await options.choose?.(); return { ok: true, value: [] }; } },
    jones: { projects: async () => ({ projects: [], nextCursor: null }), environment: async () => ({ hostId: 'jones-one', fingerprint: 'fp' }) },
    mappers: async () => ({ gallery: map, jones: map }), fetch: options.fetch as unknown as typeof fetch,
  });
}

it('reads the saved catalog while the native folder picker is open', async () => {
  let close!: () => void;
  const opened = new Promise<void>(resolve => { close = resolve; });
  const host = sources({ choose: () => opened });
  const choosing = host.call('chooseLocal', {});
  const answer = await soon(host.call('list', {}));
  close(); await choosing;
  expect(answer).toEqual({ ok: true, value: [] });
});

it('reads the saved catalog while a gallery being refreshed does not answer', async () => {
  let dead = false, release!: () => void;
  const hang = new Promise<void>(resolve => { release = resolve; });
  const host = sources({ fetch: async () => { if (dead) { await hang; throw Error('timed out'); } return new Response('{"files":{}}'); } });
  const enrolled = await host.call('enrollGallery', { baseUrl: 'https://gallery.example.test/', label: 'Gallery' }) as { ok: true; value: { sourceId: string }[] };
  dead = true;
  const refreshing = host.call('refresh', { sourceId: enrolled.value[0]!.sourceId });
  const answer = await soon(host.call('list', {}));
  release(); await refreshing;
  expect(answer).toMatchObject({ ok: true });
});

it('measures a changed gallery of 100 projects at 50 ms per request', async () => {
  const files = Object.fromEntries(['data/gallery-index.json', ...Array.from({ length: 100 }, (_, i) => `projects/p${i}/data/collection.json`)].map(path => [path, 'a'.repeat(64)]));
  let current = 0, most = 0;
  const host = sources({ fetch: async url => {
    most = Math.max(most, ++current); await new Promise(resolve => setTimeout(resolve, 50)); current--;
    return new Response(url.pathname.endsWith('manifest.json') ? JSON.stringify({ files }) : '{}');
  } });
  const started = performance.now();
  const enrolling = host.call('enrollGallery', { baseUrl: 'https://gallery.example.test/', label: 'Gallery' });
  const listed = host.call('list', {}).then(() => performance.now() - started);
  await enrolling;
  console.log(`refresh ${(performance.now() - started).toFixed(0)} ms, list answered after ${(await listed).toFixed(0)} ms, most requests at once ${most}`);
}, 20_000);
