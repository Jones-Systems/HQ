// Scenario policies and documents: each approach changes the shell policy only by the minimal amendment
// it needs, and the hash policy lists exactly the inline code that was known when the shell loaded.
import assert from 'node:assert/strict';
import { before, test } from 'node:test';
import { parseCsp, productionShellCsp } from '../fixture/csp.mjs';
import { inlineHashes } from '../fixture/component.mjs';
import { buildScenarioDocs } from '../fixture/docs.mjs';
import { SCENARIOS, shellPolicyFor, stepsFor } from '../fixture/scenarios.mjs';
import { prepare } from '../scripts/prepare.mjs';

const endpoints = { http: 'http://127.0.0.1:1', ws: 'ws://127.0.0.1:1', udp: 2 };
const docsFor = (id) => buildScenarioDocs({ scenario: SCENARIOS[id], endpoints, skip: [] });
const differing = (policy) => {
  const base = parseCsp(productionShellCsp());
  const now = parseCsp(policy);
  return [...new Set([...base.keys(), ...now.keys()])].filter((name) => (base.get(name) ?? []).join(' ') !== (now.get(name) ?? []).join(' ')).sort();
};

before(() => { prepare(); });

test('baseline leaves the production policy untouched', async () => {
  const docs = await docsFor('baseline-file');
  assert.equal(shellPolicyFor(SCENARIOS['baseline-file'], docs, 0), productionShellCsp());
  assert.equal(shellPolicyFor(SCENARIOS['blob-b0'], docs, 0), productionShellCsp());
});

test('the scheme approach amends frame-src and nothing else', async () => {
  const docs = await docsFor('scheme-file');
  for (const id of ['scheme-file', 'scheme-file-backstops', 'scheme-file-strip']) {
    const policy = shellPolicyFor(SCENARIOS[id], docs, 0);
    assert.deepEqual(differing(policy), ['frame-src'], id);
    assert.equal(parseCsp(policy).get('frame-src').join(' '), 'hq-component:');
  }
});

test('the development shell differs from production by exactly the reference transformation', async () => {
  const docs = await docsFor('baseline-http');
  assert.deepEqual(differing(shellPolicyFor(SCENARIOS['baseline-http'], docs, 5999)), ['connect-src', 'style-src']);
});

test('hash policy lists every inline script and style known at load, and not the later edit', async () => {
  const docs = await docsFor('hash-file');
  const policy = parseCsp(shellPolicyFor(SCENARIOS['hash-file'], docs, 0));
  const scriptSrc = policy.get('script-src');
  const styleSrc = policy.get('style-src');
  assert.ok(!scriptSrc.includes("'unsafe-inline'") && !styleSrc.includes("'unsafe-inline'"));
  assert.ok(scriptSrc.includes("'self'"));
  const known = Object.entries(docs).filter(([name]) => name !== 'edited');
  assert.ok(known.length >= 3);
  for (const [name, doc] of known) {
    const hashes = inlineHashes(doc.html);
    for (const hash of hashes.scripts) assert.ok(scriptSrc.includes(hash), `${name}: script hash listed`);
    for (const hash of hashes.styles) assert.ok(styleSrc.includes(hash), `${name}: style hash listed`);
  }
  const knownScripts = new Set(known.flatMap(([, doc]) => inlineHashes(doc.html).scripts));
  const editedOnly = inlineHashes(docs.edited.html).scripts.filter((hash) => !knownScripts.has(hash));
  assert.equal(editedOnly.length, 1, 'the edit changes exactly one script (the component), not the bootstrap');
  assert.ok(!scriptSrc.includes(editedOnly[0]), 'a component authored after load is not covered');
  // The only constant bootstrap hash is shared by every frame.
  const bootstrapHashes = new Set(known.map(([, doc]) => inlineHashes(doc.html).scripts[0]));
  assert.equal(bootstrapHashes.size, 1);
});

test('style attributes need unsafe-hashes; the minimal hash scenario omits them', async () => {
  const docs = await docsFor('hash-file');
  const full = parseCsp(shellPolicyFor(SCENARIOS['hash-file'], docs, 0)).get('style-src');
  const minimal = parseCsp(shellPolicyFor(SCENARIOS['hash-min-file'], docs, 0)).get('style-src');
  assert.ok(full.includes("'unsafe-hashes'"));
  assert.ok(!minimal.includes("'unsafe-hashes'"));
  const attr = inlineHashes(docs.main.html).attributes;
  assert.ok(attr.length >= 1 && attr.every((hash) => full.includes(hash)));
});

test('blob variants amend only what they name', async () => {
  const docs = await docsFor('blob-b1');
  assert.deepEqual(differing(shellPolicyFor(SCENARIOS['blob-b1'], docs, 0)), ['frame-src']);
  const b2 = parseCsp(shellPolicyFor(SCENARIOS['blob-b2'], docs, 0));
  assert.deepEqual(differing(shellPolicyFor(SCENARIOS['blob-b2'], docs, 0)), ['frame-src', 'script-src', 'style-src']);
  assert.ok(b2.get('script-src').includes('blob:'));
});

test('every scenario runs the same probe suite; only delivery and policy differ', async () => {
  const mainScripts = new Set();
  for (const scenario of Object.values(SCENARIOS)) {
    const docs = await buildScenarioDocs({ scenario, endpoints, skip: [] });
    const navIds = Object.keys(docs).filter((name) => /^nav\d+$/u.test(name));
    const steps = stepsFor(scenario, "'sha256-x'", navIds);
    assert.equal(steps[0].name, 'main');
    assert.ok(steps[0].probe);
    assert.equal(steps.filter((s) => s.op === 'frame' && /^nav\d+$/u.test(s.name)).length, scenario.schemeDocs ? 12 : 10, scenario.id);
    assert.ok(steps.some((s) => s.op === 'self-forge') && steps.some((s) => s.op === 'selfchecks'), scenario.id);
    assert.equal(steps.some((s) => s.name === 'edited'), scenario.edited, scenario.id);
    // Same component logic everywhere (nonce and stripping aside).
    mainScripts.add(/\(function probeMain[\s\S]*?\)\(\{[^}]*\}\);/u.exec(docs.main.html)?.[0].replace(/"nonce[^"]*"/gu, ''));
  }
  assert.equal(mainScripts.size, 1, 'the probe suite text is identical in every scenario');
});

test('no scenario references anything but the loopback canary', async () => {
  for (const scenario of Object.values(SCENARIOS)) {
    const docs = await buildScenarioDocs({ scenario, endpoints, skip: [] });
    for (const [name, doc] of Object.entries(docs)) {
      const urls = doc.html.match(/\b(?:https?|wss?|ftp):\/\/[^\s"'`)<>]+/gu) ?? [];
      for (const url of urls) assert.match(url, /^(?:http|ws):\/\/127\.0\.0\.1:1(?:\/|$)/u, `${scenario.id}/${name}: ${url}`);
    }
  }
});
