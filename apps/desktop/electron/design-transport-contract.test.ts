import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import type { DesignServiceParams, DesignServiceRoute, DesignServiceTransport } from '@hq/contracts/services';
import { createTransportDouble } from '../../../modules/design/app/compose/test/bridge-double.ts';
import { CONTRACT_ROOT, TRANSPORT_CONTRACT } from '../../../modules/design/app/compose/test/transport-contract.ts';
import { openEnabledDesignStorage } from '../../../modules/design/app/storage/enabled-candidate.ts';
import { createProductionDesignHost } from './design-host-production';
import type { DesignStore } from './design-host';

/**
 * The renderer tests' Design transport double against production: the shared transport contract runs on
 * `createTransportDouble()` and on the main-process Design host exactly as `main.ts` builds it for the `hq:svc:design`
 * channel (`createProductionDesignHost`, imports enabled, the enabled store under `<userData>/design-store`), over a
 * temporary profile and an IPC hop that structured-clones requests and replies. A scripted differential run then
 * requires both to give the same replies, timestamps aside.
 */

/** The production Design host over a fresh temporary profile, reached through a structured-clone IPC hop. */
async function withRealTransport<T>(run: (transport: DesignServiceTransport) => Promise<T>): Promise<T> {
  const profile = await mkdtemp(join(tmpdir(), 'hq-transport-contract-'));
  const host = createProductionDesignHost({
    profileDir: () => profile,
    save: async () => ({ saved: false }),
    pick: { pick: async () => ({ status: 'canceled' }), cancelPending: () => {} },
    // The source of the module `openEmittedDesignStore` loads from the build for `imports: 'enabled'`.
    open: async (profileDir, options) => {
      expect(options).toEqual({ imports: 'enabled' });
      return await openEnabledDesignStorage({ root: join(profileDir, 'design-store') }) as unknown as DesignStore;
    },
  });
  try {
    return await run({ call: async (route, params) => structuredClone(await host.call(route, structuredClone(params))) as never });
  } finally {
    await host.close();
    await rm(profile, { recursive: true, force: true });
  }
}

const sides: readonly [name: string, withTransport: <T>(run: (t: DesignServiceTransport) => Promise<T>) => Promise<T>][] = [
  ['transport double', (run) => run(createTransportDouble().transport)],
  ['real main-process Design host', withRealTransport],
];

describe.concurrent.each(sides)('Design transport contract: %s', (_name, withTransport) => {
  for (const contract of TRANSPORT_CONTRACT) it.concurrent(contract.name, () => withTransport(transport => contract.run(transport)));
});

describe.concurrent('Design transport double and real host', () => {
  it.concurrent('give the same replies to the same scripted calls, timestamps aside', async () => {
    const key = `${CONTRACT_ROOT}differential`, other = `${CONTRACT_ROOT}differential-other`;
    const script: { [R in DesignServiceRoute]: [R, DesignServiceParams[R]] }[DesignServiceRoute][] = [
      ['doc.get', { key }],
      ['doc.put', { key, value: { n: 1 }, expectedRevision: 2 }],
      ['doc.put', { key, value: { n: 1 }, expectedRevision: null }],
      ['doc.put', { key, value: { n: 2 }, expectedRevision: null }],
      ['doc.put', { key, value: { n: 2 }, expectedRevision: 0 }],
      ['doc.put', { key, value: { n: 2 }, expectedRevision: 1 }],
      ['doc.put', { key, value: { n: 3, z: [true, null, 'é'] } }],
      ['doc.put', { key: other, value: 'plain string' }],
      ['doc.put', { key, value: { n: 4 }, expectedRevision: 2 }],
      ['doc.get', { key }],
      ['doc.list', { prefix: `${CONTRACT_ROOT}differential` }],
      ['doc.list', { prefix: `${CONTRACT_ROOT}none/` }],
    ];
    const run = async (transport: DesignServiceTransport) => {
      const replies: unknown[] = [];
      for (const [route, params] of script) replies.push(await transport.call(route, params as never));
      return JSON.parse(JSON.stringify(replies).replace(/"updatedAt":"[^"]*"/g, '"updatedAt":"<time>"')) as unknown;
    };
    const double = await run(createTransportDouble().transport);
    expect(await withRealTransport(run)).toEqual(double);
    expect(JSON.stringify(double)).toContain('"kind":"conflict"');
  });
});
