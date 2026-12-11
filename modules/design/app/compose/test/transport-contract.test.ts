import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import type { DesignServiceTransport } from '@hq/contracts/services';
import { createTransportDouble } from './bridge-double.ts';
import { TRANSPORT_CONTRACT, type TransportContractCase } from './transport-contract.ts';

// The real main-process side of this contract runs in apps/desktop/electron/design-transport-contract.test.ts.
describe('Design transport contract: transport double', () => {
  for (const contract of TRANSPORT_CONTRACT) it(contract.name, async () => contract.run(createTransportDouble().transport));
});

/** A double that drifts from production in one way, by rewriting `doc.put` requests or replies. */
function drifted(rewrite: (params: Record<string, unknown>, reply: Record<string, unknown>) => Record<string, unknown> | null, before?: (params: Record<string, unknown>) => Record<string, unknown>): DesignServiceTransport {
  const { transport } = createTransportDouble();
  return {
    async call(route, params) {
      if (route !== 'doc.put') return transport.call(route, params);
      const sent = before ? before({ ...params }) : params;
      const reply = await transport.call(route, sent as never) as Record<string, unknown>;
      return (rewrite(params as Record<string, unknown>, reply) ?? reply) as never;
    },
  };
}

function caseNamed(fragment: string): TransportContractCase {
  const found = TRANSPORT_CONTRACT.find((contract) => contract.name.includes(fragment));
  assert.ok(found, fragment);
  return found;
}

describe('the transport contract rejects a drifted double', () => {
  it('that ignores expectedRevision', async () => {
    const ignoring = () => drifted(() => null, ({ expectedRevision: _ignored, ...rest }) => rest);
    await assert.rejects(caseNamed('stale expectedRevision').run(ignoring()));
    await assert.rejects(caseNamed('create-only').run(ignoring()));
  });
  it('whose digest is not the canonical digest of the stored value', async () => {
    const plain = drifted((_params, reply) => reply.ok ? { ...reply, value: { ...(reply.value as object), valueDigest: `sha256:${'0'.repeat(64)}` } } : null);
    await assert.rejects(caseNamed('increments the revision').run(plain));
  });
  it('that restarts revisions at 0', async () => {
    const zero = drifted((_params, reply) => reply.ok ? { ...reply, value: { ...(reply.value as { revision: number }), revision: (reply.value as { revision: number }).revision - 1 } } : null);
    await assert.rejects(caseNamed('increments the revision').run(zero));
  });
});
