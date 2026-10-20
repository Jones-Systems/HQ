import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { test } from 'node:test';
import { amendCsp, developmentShellCsp, parseCsp, productionShellCsp, serializeCsp } from '../fixture/csp.mjs';
import { constantBootstrap, inlineHashes, sha256Source } from '../fixture/component.mjs';

test('amendCsp replaces a lone none, appends otherwise, and never touches other directives', () => {
  const production = productionShellCsp();
  const scheme = amendCsp(production, { 'frame-src': ['hq-component:'] });
  assert.equal(parseCsp(scheme).get('frame-src').join(' '), 'hq-component:');
  assert.equal(scheme.replace(/frame-src [^;]+/u, "frame-src 'none'"), production);
  const hashed = amendCsp(production, { 'script-src': ["'sha256-AAAA'"] });
  assert.equal(parseCsp(hashed).get('script-src').join(' '), "'self' 'sha256-AAAA'");
  assert.equal(serializeCsp(parseCsp(production)), production);
});

test('development transformation matches the reference plugin', () => {
  const dev = developmentShellCsp(productionShellCsp(), 5173);
  assert.equal(parseCsp(dev).get('style-src').join(' '), "'self' 'unsafe-inline'");
  assert.equal(parseCsp(dev).get('connect-src').join(' '), "'self' ws://127.0.0.1:5173");
});

test('sha256Source is the CSP hash form', () => {
  assert.equal(sha256Source('abc'), `'sha256-${createHash('sha256').update('abc').digest('base64')}'`);
  assert.equal(sha256Source('abc'), "'sha256-ungWv48Bz+pBQUDeXa4iI7ADYaOWF3qctBD/YfIAFa0='");
});

test('inlineHashes lists executable scripts, style elements and style attributes only', () => {
  const html = '<style>a{}</style><script>1+1</script><script type="application/json" id="d">{}</script><script src="x.js"></script><p style="color: red">x</p>';
  const hashes = inlineHashes(html);
  assert.deepEqual(hashes.scripts, [sha256Source('1+1')]);
  assert.deepEqual(hashes.styles, [sha256Source('a{}')]);
  assert.deepEqual(hashes.attributes, [sha256Source('color: red')]);
});

test('constantBootstrap makes the bootstrap script text independent of the nonce', () => {
  const doc = (nonce) => `<head><script>const NONCE = "${nonce}";run(NONCE)</script></head>`;
  assert.notEqual(inlineHashes(doc('aaaaaaaaaaaa')).scripts[0], inlineHashes(doc('bbbbbbbbbbbb')).scripts[0], 'T10 as shipped: hash differs per frame');
  const a = constantBootstrap(doc('aaaaaaaaaaaa'), 'aaaaaaaaaaaa');
  const b = constantBootstrap(doc('bbbbbbbbbbbb'), 'bbbbbbbbbbbb');
  assert.deepEqual(inlineHashes(a).scripts, inlineHashes(b).scripts, 'proof-local variant: one hash for every frame');
  // Regression: the first run of the hash scenarios placed the data element after the bootstrap, which
  // then read a missing element while the head was still parsing and threw.
  for (const [html, nonce] of [[a, 'aaaaaaaaaaaa'], [b, 'bbbbbbbbbbbb']]) {
    const data = html.indexOf(`<script type="application/json" id="hq-nonce">"${nonce}"</script>`);
    assert.ok(data >= 0, 'nonce data element present');
    assert.ok(data < html.indexOf('<script>'), 'nonce data element precedes the first executable script');
  }
  assert.throws(() => constantBootstrap('<head></head>', 'nonce'), /marker/u);
});
