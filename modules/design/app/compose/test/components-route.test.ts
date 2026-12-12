import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { componentsRoute } from '../components-route.ts';
import { itemSub } from '../../../ui/src/navigation.ts';

describe('the Components route', () => {
  it('maps the fixed views, an entry and everything else to one place each', () => {
    assert.deepEqual(componentsRoute('tokens'), { view: 'tokens', itemId: null });
    assert.deepEqual(componentsRoute('motion'), { view: 'motion', itemId: null });
    assert.deepEqual(componentsRoute(null), { view: 'components', itemId: null });
    assert.deepEqual(componentsRoute(undefined), { view: 'components', itemId: null });
    assert.deepEqual(componentsRoute('strip'), { view: 'components', itemId: null });
  });

  it('reads a library entry back from the address it formats to, including ids that need encoding', () => {
    for (const id of ['synthetic-button', 'a b/c', 'ünï']) {
      const sub = itemSub(id);
      assert.notEqual(sub, null);
      assert.deepEqual(componentsRoute(sub), { view: 'components', itemId: id });
    }
    // A second spelling of the same id is not an address.
    assert.deepEqual(componentsRoute('item/a%2fb'), { view: 'components', itemId: null });
  });
});
