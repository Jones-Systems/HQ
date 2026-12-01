import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { checkout } from '../../../flows/test/fixtures.ts';
import { deriveBoardLinks } from '../board-links.ts';
import { PROJECT_VERSIONS_PROVIDER_ID } from '../project-versions.ts';

describe('links on the board', () => {
  const flow = checkout();
  const links = deriveBoardLinks([flow]);

  it('draws only transitions between two of the flow’s screens: not exits, back steps or broken links', () => {
    assert.deepEqual(links.map((link) => link.label), ['Checkout', 'Clear cart', 'Pay', 'Simulate decline', 'Retry']);
    for (const missing of ['Help', 'Back', 'View receipt', 'Promo']) assert.ok(!links.some((link) => link.label === missing), `${missing} has no second screen to draw to`);
  });

  it('pins both ends to the exact versions the screens use, never to the latest', () => {
    const pay = links.find((link) => link.label === 'Pay')!;
    assert.deepEqual(pay.from, { providerId: PROJECT_VERSIONS_PROVIDER_ID, revision: 'v-checkout-2' });
    assert.deepEqual(pay.to, { providerId: PROJECT_VERSIONS_PROVIDER_ID, revision: 'v-done-1' });
    assert.equal(pay.id, 'flow-checkout:h-pay');
    assert.equal(pay.group, 'Checkout');
  });

  it('numbers the links that move the flow on, and marks a return to an earlier step as a loop', () => {
    assert.deepEqual(links.filter((link) => link.kind === 'forward').map((link) => [link.label, link.step]), [['Checkout', 1], ['Clear cart', 2], ['Pay', 3], ['Simulate decline', 4]]);
    const retry = links.find((link) => link.label === 'Retry')!;
    assert.equal(retry.kind, 'loop');
    assert.equal(retry.step, undefined);
  });

  it('opens the flow it came from, only when asked to', () => {
    assert.equal(links[0]!.open, undefined);
    const opened: string[] = [];
    const [first] = deriveBoardLinks([flow], (item) => opened.push(item.id));
    first!.open!();
    assert.deepEqual(opened, ['flow-checkout']);
  });

  it('has no links for no flows, and does not change the flow it reads', () => {
    assert.deepEqual(deriveBoardLinks([]), []);
    const before = JSON.stringify(flow);
    deriveBoardLinks([flow]);
    assert.equal(JSON.stringify(flow), before);
  });
});
