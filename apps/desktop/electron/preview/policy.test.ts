import { expect, it } from 'vitest';
import { previewTarget, requestAllowed } from './policy';
import { previewParams, validAgentEvent } from './validation';
it.each(['file:///tmp/x', 'https://user:secret@example.com/', 'http://example.com/', 'javascript:alert(1)', 'https://example.com/\\path'])('refuses unsafe target %s', value => expect(previewTarget(value)).toBeNull());
it('pins main navigation while allowing ordinary public subresources', () => {
  const target = new URL('https://example.com');
  expect(requestAllowed('https://example.com/page', target, true)).toBe(true);
  expect(requestAllowed('https://other.example/script.js', target, false)).toBe(true);
  expect(requestAllowed('https://other.example/', target, true)).toBe(false);
  for (const url of ['file:///tmp/a', 'hq-component://x/', 'http://127.0.0.1/', 'http://192.168.1.2/', 'http://host.local/']) expect(requestAllowed(url, target, false)).toBe(false);
  expect(requestAllowed('http://localhost:1234/', new URL('http://localhost:1234/'), true)).toBe(true);
});
it('blocks non-public destinations in cross-origin frames and subresources', () => {
  const target = new URL('https://preview.example/');
  for (const host of [
    'localhost', 'localhost.', 'foo.localhost', 'Foo.LocalHost..', 'localhost.localdomain', 'ip6-localhost',
    'ip6-loopback', 'project.local.', 'PROJECT.INTERNAL.', '0.1.2.3', '127.1', '127.1..', '127.255.255.255',
    '10.0.0.1', '172.16.0.1', '172.31.255.255', '192.168.0.1', '169.254.0.1',
    '100.64.0.1', '100.127.255.254', '198.18.0.1', '198.19.255.255',
    '[::]', '[::1]', '[fc00::1]', '[fdff::1]', '[fe80::1]', '[febf::1]',
    '[::ffff:127.0.0.1]', '[::ffff:8.8.8.8]', '[::7f00:1]', '[::2]', '[0:0:0:0:0:0:808:808]',
    '[64:ff9b::]', '[64:ff9b::1]', '[64:ff9b::7f00:1]', '[64:ff9b::8.8.8.8]',
  ]) {
    expect(requestAllowed(`https://${host}/asset`, target, false), host).toBe(false);
  }
});
it('keeps public hosts and addresses outside the restricted prefixes reachable', () => {
  const target = new URL('https://preview.example/');
  for (const host of [
    'localhost.example', '10.example.org', 'public.example.', '172.15.255.255', '172.32.0.0',
    '100.63.255.255', '100.128.0.0', '198.17.255.255', '198.20.0.0', '[2606:4700:4700::1111]',
    '[64:ff9b:1::1]', '[::1:2:3]',
  ]) {
    expect(requestAllowed(`https://${host}/asset`, target, false), host).toBe(true);
  }
});
it('keeps a deliberate local preview pinned to its exact origin', () => {
  for (const origin of ['http://localhost:4000', 'https://project.internal:4000', 'https://[fd00::1]:4000']) {
    const target = previewTarget(origin)!;
    expect(requestAllowed(origin + '/page', target, true)).toBe(true);
    expect(requestAllowed(origin + '/asset', target, false)).toBe(true);
    expect(requestAllowed(origin.replace(':4000', ':4001') + '/asset', target, false)).toBe(false);
  }
});
it('validates closed routes and bounded requests', () => {
  expect(previewParams('open', { versionId: 'version', label: 'Page', url: 'https://example.com', viewport: { w: 390, h: 844, dpr: 2 } })).toBe(true);
  expect(previewParams('status', { sessionId: 'session', url: 'https://example.com' })).toBe(false);
  expect(previewParams('navigate', { sessionId: 's', route: '//other.example/' })).toBe(false);
  expect(previewParams('resolve', { sessionId: 's', generation: 0, requests: Array(51).fill({ kind: 'element', path: 'body' }) })).toBe(false);
  expect(validAgentEvent({ type: 'element-picked' })).toBe(false);
});
