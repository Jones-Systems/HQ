import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { hotspotId, screenId } from '../src/contract.ts';
import { retargetHotspot } from '../src/editor.ts';
import { jcsDigest } from '../src/jcs.ts';
import { validateFlow } from '../src/model.ts';
import { checkout } from './fixtures.ts';

describe('flow editing', () => {
  it('retargeting repairs a broken hotspot; invalid edits are rejected with no partial result', async () => {
    const flow = checkout();
    const before = await jcsDigest(flow);
    const transition = { target: { kind: 'screen', screenId: screenId('cart') }, animation: 'dismiss', durationMs: 200 } as const;
    const repaired = retargetHotspot(flow, hotspotId('h-receipt'), transition);
    assert.ok(repaired.ok && !validateFlow(repaired.flow).some((issue) => issue.subject.id === 'h-receipt'));
    const invalid = retargetHotspot(flow, hotspotId('h-receipt'), { ...transition, durationMs: -1 });
    assert.equal(invalid.ok, false);
    assert.equal(await jcsDigest(flow), before, 'the original document is unchanged');
  });
});
