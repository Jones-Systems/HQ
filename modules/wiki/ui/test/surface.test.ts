// The view reads through exactly the seven contract methods and never causes work, network or navigation by itself.

import assert from 'node:assert/strict';
import { before, test } from 'node:test';
import { WIKI_SERVICE_METHODS, type WikiService } from '../../contract/src/index.ts';
import { createSyntheticService } from '../fixtures/synthetic.ts';
import { backButton, filterChip, forwardButton, historyButton, historyItems, homeButton, topicsButton } from './chrome.ts';
import { all, byText, click, one, submit, typeInto } from './render.ts';
import { launch, spy, trapEgress, validating, type Call } from './support.ts';

test('the injected service is exactly the seven read methods', () => {
  assert.deepEqual(Object.keys(createSyntheticService()).sort(), [...WIKI_SERVICE_METHODS].sort());
  assert.equal(WIKI_SERVICE_METHODS.length, 7);
});

/** A service that throws on any property that is not one of the seven. */
function sealed(base: WikiService): WikiService {
  return new Proxy(base, {
    get(target, property, receiver) {
      if (typeof property === 'string' && !(WIKI_SERVICE_METHODS as readonly string[]).includes(property)) {
        throw new Error(`The view reached for service.${property}`);
      }
      return Reflect.get(target, property, receiver);
    },
  });
}

async function walkthrough(service: WikiService, log: string[]): Promise<void> {
  const app = await launch({ service });
  await typeInto(one(app.container, 'input[name="q"]'), 'pricing');
  await submit(one(app.container, 'form'));
  await click(filterChip(app.container, 'appdev'));
  await click(byText(app.container, '.wiki-hit-title', 'Pricing'));
  await click(byText(app.container, '.wiki-parsed button[data-target="ambiguous"]', 'Onboarding'));
  await click(all(app.container, '.wiki-candidates button')[0]!);
  await click(topicsButton(app.container, 'bl'));
  await click(topicsButton(app.container, 'appdev'));
  await click(backButton(app.container));
  await click(forwardButton(app.container));
  await click(historyButton(app.container));
  await click(historyItems(app.container)[0]!);
  await click(homeButton(app.container));
  log.push(...app.requested);
  await app.unmount();
}

let capturedCalls: Call[] = [];
let capturedTouched = new Set<string>();
let capturedRequested: string[] = [];
let capturedEgress: string[] = [];
let capturedRejected: string[] = [];

before(async () => {
  const egress = trapEgress();
  try {
    const checked = validating(createSyntheticService());
    const recorded = spy(sealed(checked.service));
    const requested: string[] = [];
    await walkthrough(recorded.service, requested);
    capturedCalls = recorded.calls;
    capturedTouched = recorded.touched;
    capturedRequested = requested;
    capturedEgress = [...egress.calls];
    capturedRejected = checked.rejected;
  } finally {
    egress.restore();
  }
});

test('a full walkthrough touches only the seven methods and requests only logical destinations', () => {
  const seven = new Set<string>(WIKI_SERVICE_METHODS);
  assert.ok([...capturedTouched].every((name) => seven.has(name)), `touched: ${[...capturedTouched].join(', ')}`);
  assert.ok(capturedCalls.every((call) => seven.has(call.method)));
  assert.ok(new Set(capturedCalls.map((call) => call.method)).size >= 6, 'the walkthrough exercised most of the surface');
  assert.deepEqual(capturedRejected, []);
  assert.ok(capturedRequested.length > 5);
  for (const destination of capturedRequested) assert.match(destination, /^(home|page\/(bl|appdev)\/[^:]+|search\?q=[^&]+|topics\/(bl|appdev))$/, destination);
  assert.deepEqual(capturedEgress, [], 'no fetch, XHR, WebSocket or window.open');
});

test('navigating and searching only read: every view-initiated destination is a request, nothing is dispatched elsewhere', () => {
  const names = new Set(capturedCalls.map((call) => call.method));
  for (const forbidden of ['refresh', 'reindex', 'fetch', 'pull', 'sync', 'write', 'execute', 'run', 'send', 'dispatch']) assert.equal(names.has(forbidden), false, forbidden);
  assert.equal(typeof (createSyntheticService() as unknown as Record<string, unknown>)['refresh'], 'undefined', 'refresh belongs to the host, not WikiService');
});

test('requests carry logical keys and queries only', () => {
  const forbiddenKeys = ['root', 'ref', 'url', 'path', 'argv', 'cwd', 'commit', 'remote'];
  for (const call of capturedCalls) {
    const request = (call.args[0] ?? {}) as Record<string, unknown>;
    for (const key of forbiddenKeys) assert.equal(key in request, false, `${call.method} carried ${key}`);
  }
});
