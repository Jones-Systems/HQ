/**
 * The views of one flow (Player, Storyboards, Outline, Board) and their switcher, under the real React server renderer.
 * Pointer behaviour and layout are checked in a browser; here: what each view says, and that none drops a screen or a link.
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { createElement as h, isValidElement, type ReactElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { deriveEdges, indexFlow } from '../src/edges.ts';
import { FLOW_MODES, FlowModeSwitcher, linksFrom, parseFlowMode, unreachableScreens } from '../src/modes.ts';
import { screenNames } from '../src/presentation.ts';
import { FlowsWorkspace } from '../src/views.ts';
import { checkout, checkoutRaw, parsed } from './fixtures.ts';

const render = (element: ReactElement): string => renderToStaticMarkup(element);

describe('flow view modes', () => {
  it('names four views and falls back to the player for anything else', () => {
    assert.deepEqual(FLOW_MODES.map((mode) => mode.id), ['player', 'storyboards', 'outline', 'board']);
    assert.equal(parseFlowMode('outline'), 'outline');
    assert.equal(parseFlowMode(null), 'player');
    assert.equal(parseFlowMode('map'), 'player');
    assert.equal(parseFlowMode(undefined), 'player');
  });

  it('shows a visible switch with the current view pressed, and reports the choice without changing the flow', () => {
    const chosen: string[] = [];
    const element = FlowModeSwitcher({ mode: 'outline', onChange: (mode) => chosen.push(mode) });
    const markup = render(element);
    assert.match(markup, /role="group" aria-label="Flow view"/);
    const buttons = [...markup.matchAll(/<button\b[^>]*data-flow-mode="([^"]+)"[^>]*>([^<]*)</gu)];
    assert.deepEqual(buttons.map((button) => button[2]), ['Player', 'Storyboards', 'Outline', 'Board']);
    assert.deepEqual(buttons.filter((button) => button[0].includes('aria-pressed="true"')).map((button) => button[1]), ['outline']);
    // Activate each button through its own handler.
    const group = (element.props as { children: ReactElement }).children;
    const items = (group.props as { children: ReactElement[] }).children;
    for (const item of items) { assert.ok(isValidElement(item)); (item.props as { onClick: () => void }).onClick(); }
    assert.deepEqual(chosen, ['player', 'storyboards', 'outline', 'board']);
  });

  it('adds the switch only when a caller can change the view, so embedded players stay as they were', () => {
    assert.doesNotMatch(render(h(FlowsWorkspace, { flow: checkout() })), /data-flow-modes/);
    assert.match(render(h(FlowsWorkspace, { flow: checkout(), mode: 'player', onModeChange: () => {} })), /data-flow-modes="true"/);
  });

  it('lets the caller supply its own switch, which replaces the built-in one', () => {
    const markup = render(h(FlowsWorkspace, { flow: checkout(), mode: 'outline', onModeChange: () => {}, modeSwitcher: h('div', { 'data-kit-switch': true }) }));
    assert.match(markup, /data-kit-switch="true"/);
    assert.doesNotMatch(markup, /data-flow-modes/);
    assert.match(markup, /data-outline="true"/, 'the view still follows mode');
  });

  it('shows the player by default: filmstrip, map and player, none of the other views', () => {
    const markup = render(h(FlowsWorkspace, { flow: checkout(), mode: 'player', onModeChange: () => {} }));
    assert.match(markup, /data-flow-mode="player"/);
    assert.match(markup, /class="hqd-flows__filmstrip"/);
    assert.doesNotMatch(markup, /data-storyboard|data-outline|data-flow-board/);
  });

  it('Storyboards: one card per screen in reading order, the start marked, and every link written out with where it goes', () => {
    const flow = checkout();
    const markup = render(h(FlowsWorkspace, { flow, mode: 'storyboards', onModeChange: () => {} }));
    assert.match(markup, /data-storyboard="true"/);
    const cards = [...markup.matchAll(/<li class="hqd-flows__card"[^>]*data-screen="([^"]+)"/gu)].map((match) => match[1]);
    assert.equal(cards.length, flow.screens.length);
    assert.equal(new Set(cards).size, flow.screens.length, 'no screen is dropped or repeated');
    assert.equal(cards[0], 'cart', 'the start screen leads');
    assert.equal((markup.match(/hqd-flows__thumb-tag is-start/gu) ?? []).length, 1);
    // A link whose target does not exist is shown as such, in words, never silently omitted.
    assert.match(markup, /data-link-kind="broken"/);
    assert.match(markup, /Broken: screen receipt does not exist/);
    assert.match(markup, /data-link-kind="exit"/);
    assert.match(markup, /data-link-kind="back"/);
    assert.equal((markup.match(/<li data-link-kind=/gu) ?? []).length, flow.hotspots.length, 'every link appears exactly once');
    assert.match(markup, /aria-label="1\. [^"]*\. Open in the player"/);
  });

  it('Outline: the same steps as a numbered list that reads without any image', () => {
    const flow = checkout();
    const markup = render(h(FlowsWorkspace, { flow, mode: 'outline', onModeChange: () => {} }));
    assert.match(markup, /data-outline="true"/);
    assert.equal((markup.match(/hqd-flows__outline-item/gu) ?? []).length, flow.screens.length);
    assert.doesNotMatch(markup, /<img/);
    assert.equal((markup.match(/<li data-link-kind=/gu) ?? []).length, flow.hotspots.length);
  });

  it('Board: the connected map, and a band naming screens no link reaches', () => {
    const raw = checkoutRaw() as { screens: Record<string, unknown>[]; routes: Record<string, unknown>[] };
    // A page nobody links to: its own route, no hotspot leads there.
    raw.routes.push({ route: '/forgotten', states: ['default'] });
    raw.screens.push({ id: 'orphan', title: 'Forgotten page', versionId: 'v-orphan-1', route: '/forgotten', state: 'default', viewport: { w: 390, h: 844, dpr: 3 } });
    const flow = parsed(raw);
    const index = indexFlow(flow);
    const lost = unreachableScreens(flow, index, deriveEdges(flow, index));
    assert.ok(lost.some((screen) => screen.id === 'orphan'), 'the unlinked screen is found');
    const markup = render(h(FlowsWorkspace, { flow, mode: 'board', onModeChange: () => {} }));
    assert.match(markup, /data-flow-board="true"/);
    assert.match(markup, /aria-label="Not reachable from start"/);
    assert.match(markup, /Forgotten page/);
    assert.doesNotMatch(render(h(FlowsWorkspace, { flow: checkout(), mode: 'board', onModeChange: () => {} })).replace(/data-flow-mode="board"/u, ''), /Not reachable from start"[^>]*data-unreachable="[1-9]/u);
  });

  it('lists a screen\'s links in saved order with readable targets', () => {
    const flow = checkout();
    const index = indexFlow(flow);
    const rows = linksFrom(deriveEdges(flow, index), index, 'cart' as never, screenNames(flow));
    assert.deepEqual(rows.map((row) => row.label), ['Checkout', 'Clear cart', 'Help']);
    assert.deepEqual(rows.map((row) => row.kind), ['ok', 'ok', 'exit']);
    assert.equal(rows[0]!.target, screenNames(flow).get('checkout' as never));
  });
});
