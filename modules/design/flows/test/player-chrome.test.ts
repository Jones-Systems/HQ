/**
 * What the player draws over a capture: outlines and a letter chip per hotspot, never destination text, a tint, or motion on
 * the capture; and the list beside it that says where each letter goes. Step motion translates and never fades.
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, it } from 'node:test';
import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { hotspotLetter, stepMotion, FlowsWorkspace } from '../src/views.ts';
import { checkout } from './fixtures.ts';

const player = () => renderToStaticMarkup(h(FlowsWorkspace, { flow: checkout(), mode: 'player' }));

describe('hotspots over a capture', () => {
  it('letters them A, B, C… and carries on past Z', () => {
    assert.deepEqual([0, 1, 2, 25].map(hotspotLetter), ['A', 'B', 'C', 'Z']);
    assert.deepEqual([26, 27, 51, 52].map(hotspotLetter), ['AA', 'AB', 'AZ', 'BA']);
  });

  it('puts a letter chip on each outline and no destination text on the capture', () => {
    const markup = player();
    const frame = markup.slice(markup.indexOf('data-hq-content="captured"'), markup.indexOf('Saved captures are still images'));
    const chips = [...frame.matchAll(/hqd-flows__hotspot-chip[^>]*>([^<]*)</gu)].map((match) => match[1]);
    assert.ok(chips.length > 0, 'the start screen has hotspots');
    assert.deepEqual(chips, chips.map((_, at) => hotspotLetter(at)), 'chips are lettered in order');
    assert.doesNotMatch(frame, /hotspot-label/);
    assert.doesNotMatch(frame.replace(/<[^>]*>/g, ''), /→/, 'no "label → destination" text drawn inside the frame');
  });

  it('lists each letter beside the capture with its label, destination and transition', () => {
    const row = renderToStaticMarkup(h(FlowsWorkspace, { flow: checkout(), mode: 'player' })).match(/hqd-flows__link-row[\s\S]*?<\/div>/u)?.[0] ?? '';
    assert.match(row, /A · /);
    assert.match(row, /→/);
    assert.match(row, / (push|pop|fade|modal|dismiss) \d+/, 'the animation and its duration are named');
  });
});

describe('player motion', () => {
  const source = readFileSync(new URL('../src/views.ts', import.meta.url), 'utf8');

  it('translates a new screen into place with no opacity, because the wrapper holds the capture', () => {
    const call = source.match(/motion\.animate\(slide\.current[^;]*;/u)?.[0] ?? '';
    assert.ok(call.length > 0, 'found the step animation');
    assert.doesNotMatch(call, /opacity/);
    assert.match(call, /transform: from/, 'the starting transform comes from stepMotion');
    const mapping = source.slice(source.indexOf('export function stepMotion'), source.indexOf('export function stepMotion') + 900);
    assert.doesNotMatch(mapping, /opacity/);
  });

  it('maps each declared transition to a translation, or a cut, from the link that was followed', () => {
    assert.equal(stepMotion('push', 'forward'), 'translate(16px, 0)');
    assert.equal(stepMotion('pop', 'back'), 'translate(-16px, 0)');
    assert.equal(stepMotion('modal', 'forward'), 'translate(0, 16px)');
    assert.equal(stepMotion('dismiss', 'back'), 'translate(0, -16px)');
    assert.equal(stepMotion('fade', 'forward'), null, 'a fade is a cut: the capture is never blended');
    assert.equal(stepMotion('instant', 'forward'), null);
  });

  it('slides a step with no link by its direction, and cuts when the screen did not change', () => {
    assert.equal(stepMotion(null, 'forward'), 'translate(16px, 0)');
    assert.equal(stepMotion(null, 'back'), 'translate(-16px, 0)');
    assert.equal(stepMotion(null, 'none'), null);
  });

  it('keeps no probe or pulse animation on hotspots', () => {
    const css = readFileSync(new URL('../src/flows.css', import.meta.url), 'utf8');
    assert.doesNotMatch(css, /hqd-flows-pulse|hqd-flows-probe/);
  });
});
