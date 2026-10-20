// T10's host-side message validation against the exact forgeries the rogue sibling frame sends in the
// Electron runs (fixture/component.mjs rogueScript). Pure logic only; the Electron runs show the same
// messages arriving through real frames, where the browser supplies event.source and event.origin.
import assert from 'node:assert/strict';
import { before, test } from 'node:test';
import { loadT10 } from '../fixture/docs.mjs';
import { prepare } from '../scripts/prepare.mjs';

let parse;
let CHANNEL;
before(async () => {
  prepare();
  const { channel, document } = await loadT10();
  parse = channel.parseSandboxMessage;
  CHANNEL = document.SANDBOX_CHANNEL;
});

const frame = { id: 'frame' };
const sibling = { id: 'sibling' };
const NONCE = 'nonce-for-main-0001';
const msg = (data, overrides = {}) => ({ source: frame, origin: 'null', data, ...overrides });
const size = (width, height, nonce = NONCE, channel = CHANNEL) => ({ channel, nonce, type: 'size', detail: { width, height } });

test('accepts a well-formed message from the exact frame with the right nonce and the opaque origin', () => {
  assert.deepEqual(parse(msg(size(5, 6)), frame, NONCE), { type: 'size', width: 5, height: 6 });
});

test('exact source: a sibling that learned the nonce is rejected, as is the host itself', () => {
  assert.equal(parse(msg(size(5, 5), { source: sibling }), frame, NONCE), null);
  assert.equal(parse(msg(size(5, 5), { source: globalThis }), frame, NONCE), null);
  assert.equal(parse(msg(size(5, 5)), null, NONCE), null, 'a frame that is gone accepts nothing');
  assert.equal(parse(msg(size(5, 5)), undefined, NONCE), null);
});

test('origin must be the opaque origin; a file or http origin is rejected', () => {
  for (const origin of ['file://', 'http://127.0.0.1:5173', 'hq-component://doc', '']) {
    assert.equal(parse(msg(size(5, 5), { origin }), frame, NONCE), null, origin);
  }
});

test('nonce and channel must match exactly', () => {
  assert.equal(parse(msg(size(5, 5, 'wrong-nonce-value')), frame, NONCE), null);
  assert.equal(parse(msg(size(5, 5, NONCE, 'other.channel/v1')), frame, NONCE), null);
  assert.equal(parse(msg({ channel: CHANNEL, type: 'size', detail: { width: 5, height: 5 } }), frame, NONCE), null, 'no nonce at all');
});

test('shape: unknown types, missing detail and invalid numbers are rejected; sizes clamp', () => {
  assert.equal(parse(msg({ channel: CHANNEL, nonce: NONCE, type: 'bogus', detail: {} }), frame, NONCE), null);
  assert.equal(parse(msg({ channel: CHANNEL, nonce: NONCE, type: 'size', detail: null }), frame, NONCE), null);
  assert.equal(parse(msg(size(-1, 10)), frame, NONCE), null);
  assert.equal(parse(msg(size('wide', 10)), frame, NONCE), null);
  assert.equal(parse(msg(size(Number.NaN, 10)), frame, NONCE), null);
  assert.equal(parse(msg(size(Infinity, 10)), frame, NONCE), null);
  assert.deepEqual(parse(msg(size(99999, 99999)), frame, NONCE), { type: 'size', width: 8192, height: 8192 });
  for (const data of [null, 'text', 5, [], undefined]) assert.equal(parse(msg(data), frame, NONCE), null);
});

test('probe keys are allow-listed and values must be strings; errors are truncated', () => {
  const probe = { channel: CHANNEL, nonce: NONCE, type: 'probe', detail: { 'ok.key': 'accepted', 'bad-key': 'x', 'k.number': 5, ['a'.repeat(65)]: 'long' } };
  assert.deepEqual(parse(msg(probe), frame, NONCE), { type: 'probe', results: { 'ok.key': 'accepted' } });
  const error = parse(msg({ channel: CHANNEL, nonce: NONCE, type: 'error', detail: { message: 'e'.repeat(2000) } }), frame, NONCE);
  assert.equal(error.message.length, 500);
});
