/**
 * What the player draws over a capture: outlines and a letter chip per hotspot, never destination text, a tint, or motion on
 * the capture; and the list beside it that says where each letter goes. Step motion translates and never fades.
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, it } from 'node:test';
import { createElement as h, type KeyboardEvent } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { hotspotLetter, stepKeys, stepMotion, FlowsWorkspace, type FlowsUi } from '../src/views.ts';
import { checkout } from './fixtures.ts';

const player = () => renderToStaticMarkup(h(FlowsWorkspace, { flow: checkout(), mode: 'player' }));

describe('saved-flow reflow styles', () => {
  const css = readFileSync(new URL('../src/flows.css', import.meta.url), 'utf8');

  it('lets the mode switch wrap as a unit without squeezing Edit and New below their labels', () => {
    assert.match(css, /\.hqd-flow-library__bar,\s*\.hqd-flow-library__authoring\s*\{[^}]*flex-wrap:\s*wrap/u);
    assert.doesNotMatch(css, /\.hqd-flow-library__bar[^{]*\{[^}]*grid-template-columns:\s*minmax\(0, 1fr\) auto minmax\(0, 1fr\)/u);
    assert.match(css, /\.hqd-flow-library__authoring \.hq-btn\s*\{[^}]*flex:\s*none/u);
    assert.match(css, /\.hqd-flow-library__bar [^{]*\.hq-segmented-item[^{]*\{[^}]*height:\s*auto/u);
  });

  it('bounds the portrait stage to the player viewport even when the tools need more height', () => {
    assert.match(css, /\.hqd-flow-library\[data-layout="player"\]\s*\{\s*height:\s*100%/u);
    assert.match(css, /\.hqd-flow-library > \.hqd-flows\[data-flow-mode="player"\][^{]*\{[^}]*container-type:\s*size;[^}]*overflow:\s*auto/u);
    const stage = css.match(/\[data-player-layout="portrait"\] [^{]*\.hqd-flows__stage[^{]*\{([^}]*100cqh[^}]*)\}/u)?.[1] ?? '';
    assert.match(stage, /position:\s*sticky/u);
    assert.match(stage, /min-height:\s*0;/u);
    assert.match(stage, /height:\s*100cqh/u);
  });
});

describe('saved-flow playback', () => {
  const flow = checkout();
  const previews = { label: 'Fixture', previewUrl: () => 'blob:screen' };
  const ui = { review: () => h('div'), focus: () => h('div') };

  it('keeps Restart help inline in Playback details and on the button when it is in the toolbar', () => {
    const hints: string[] = [];
    const action: NonNullable<FlowsUi['action']> = (props) => {
      if (props['data-player-restart']) {
        assert.equal(props['aria-keyshortcuts'], 'R');
        hints.push(props.hint);
      }
      return h('button', null, props.children);
    };
    const props = { flow, previews, ui: { ...ui, action } };
    const saved = renderToStaticMarkup(h(FlowsWorkspace, { ...props, library: 'saved' }));
    assert.match(saved, /<summary>Playback details<\/summary>.*R Restart/su);
    assert.deepEqual(hints, ['']);
    renderToStaticMarkup(h(FlowsWorkspace, props));
    assert.deepEqual(hints, ['', 'Restart at the start screen (R)']);
  });

  it('keeps the filmstrip and direct actions outside the closed disclosure, with one rating and restart inside', () => {
    const markup = renderToStaticMarkup(h(FlowsWorkspace, { flow, previews, ui, library: 'saved', onRate: () => {}, onModeChange: () => {} }));
    const [main, details] = markup.split('<summary>Playback details</summary>');
    assert.ok(main && details);
    assert.match(main, /data-player-layout="portrait"/);
    assert.match(main, /data-stage="true"[^>]*tabindex="0"/);
    assert.match(main, /data-player-previous.*data-player-next.*data-player-comment.*data-hotspot-toggle.*data-player-focus/s);
    assert.equal((main.match(/data-play-from=/gu) ?? []).length, flow.screens.length);
    assert.equal((main.match(/<img\b[^>]*data-hq-content="captured"/gu) ?? []).length, flow.screens.length);
    assert.doesNotMatch(main, /data-rate-flow|data-player-restart|data-flow-modes|<details[^>]* open=/);
    assert.match(details, /data-player-restart.*5 screens · 9 links.*data-rate-flow.*C Comment.*data-capture-details.*data-player-history/s);
  });

  it('labels the same still differently in a sample and a saved project, without promoting playback to native evidence', () => {
    const sample = renderToStaticMarkup(h(FlowsWorkspace, { flow, previews, library: 'sample' }));
    const saved = renderToStaticMarkup(h(FlowsWorkspace, { flow, previews, library: 'saved' }));
    assert.match(sample, /data-player-source="sample"><strong>Sample screen</);
    assert.match(sample, /data-playback="sample">Fictional screens for this session only/);
    assert.doesNotMatch(sample, /Saved capture|data-playback="recorded"/);
    assert.match(saved, /data-player-source="capture"><strong>Saved capture</);
    assert.match(saved, /alt="Saved capture of Cart"/);
    for (const output of [sample, saved]) {
      assert.match(output, /data-evidence="web-approximation">Web approximation of an iOS design — not native evidence/);
      assert.match(output, /aspect-ratio:390 \/ 844.*object-fit:contain/s);
    }
  });

  it('keeps a wide capture full width even in a phone flow, and a missing capture unavailable for review', () => {
    const wide = { ...flow, screens: flow.screens.map(screen => ({ ...screen, viewport: { w: 844, h: 390, dpr: 1 } })) };
    const markup = renderToStaticMarkup(h(FlowsWorkspace, { flow: wide, previews, library: 'saved' }));
    assert.match(markup, /data-player-layout="standard".*aspect-ratio:844 \/ 390.*object-fit:contain/s);
    const missing = renderToStaticMarkup(h(FlowsWorkspace, { flow, ui, library: 'saved',
      previews: { label: 'Missing', previewUrl: () => null, unavailableReason: () => 'Image unavailable' } }));
    assert.match(missing, /data-player-source="unavailable"/);
    assert.match(missing, /data-player-comment="true" disabled=""[^>]*title="Image unavailable"/);
  });

  it('moves focus with vertical filmstrip keys without intercepting vertical scrolling on the stage', () => {
    const order = flow.screens.map(screen => screen.id);
    const moves: string[] = [];
    const show = (id: string) => moves.push(`show ${id}`);
    const strip = stepKeys(order, order[1]!, show, id => moves.push(`focus ${id}`));
    const key = (key: string) => ({ key, preventDefault() { moves.push('handled'); } } as KeyboardEvent<HTMLElement>);
    stepKeys(order, order[1]!, show)(key('ArrowDown'));
    strip(key('ArrowDown'));
    strip(key('ArrowUp'));
    assert.deepEqual(moves, ['handled', 'show checkout', 'focus checkout', 'handled', 'show cart', 'focus cart']);
  });
});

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
