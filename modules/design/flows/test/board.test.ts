import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { boardNeighbor, boardScale, layoutBoard } from '../src/board-layout.ts';
import { hotspotId, screenId, type FlowDocument, type ScreenPreviewPort } from '../src/contract.ts';
import { layoutFlowMap } from '../src/map.ts';
import { createPlayer } from '../src/player.ts';
import { edgeTargetAttribute, FlowsWorkspace } from '../src/views.ts';
import { checkout } from './fixtures.ts';

function roundTrip(): FlowDocument {
  const flow = checkout();
  const link = (name: string, from: number, to: number) => ({
    ...flow.hotspots[0]!, id: hotspotId(name), label: name, screenId: flow.screens[from]!.id,
    transition: { ...flow.hotspots[0]!.transition, target: { kind: 'screen' as const, screenId: flow.screens[to]!.id } },
  });
  return { ...flow, hotspots: [
    link('Browse', 0, 1), link('Featured', 0, 1), link('Continue', 1, 2), link('Next', 2, 3),
    link('Finish', 3, 4), link('Restart', 4, 0),
  ] };
}

describe('connected Board', () => {
  it('keeps both parallel paths distinct and sends the return below all five cards at both sizes', () => {
    const map = layoutFlowMap(roundTrip());
    for (const compact of [true, false]) {
      const board = layoutBoard(map, compact);
      const size = compact ? { width: 600, height: 208 } : { width: 1130, height: 515 };
      const scale = boardScale('auto', size, board);
      assert.ok(scale >= 0.94 && board.width * scale <= size.width && board.height * scale <= size.height);
      assert.notEqual(board.paths[0]!.d, board.paths[1]!.d);
      assert.deepEqual(board.paths.slice(0, 2).map(path => path.badge?.index), [0, 1]);
      const back = board.paths.at(-1)!;
      assert.equal(back.kind, 'return');
      assert.ok(back.badge && back.badge.y > Math.max(...board.nodes.map(node => node.y + board.cardHeight)));
      assert.ok(back.badge.y < board.height);
      assert.deepEqual(board.paths.map(path => path.edge.id), map.edges.map(edge => edge.id));
    }
  });

  it('separates a jump within a column and a self-loop from the two forward branches', () => {
    const flow = checkout();
    const jump = { ...flow.hotspots[0]!, id: hotspotId('jump'), screenId: screenId('cart-empty') };
    const loop = { ...jump, id: hotspotId('loop'), screenId: screenId('checkout') };
    const board = layoutBoard(layoutFlowMap({ ...flow, hotspots: [...flow.hotspots, jump, loop] }), true);
    assert.deepEqual(board.paths.slice(-2).map(path => path.kind), ['jump', 'loop']);
    assert.notEqual(board.paths.at(-1)!.d, board.paths.at(-2)!.d);
    const [lower, upper] = board.paths;
    assert.ok(lower?.badge && upper?.badge && lower.badge.y > upper.badge.y, 'screen order and hotspot order differ');
    const window = { width: 600, height: 208 };
    const scale = boardScale('auto', window, board);
    assert.ok(board.width * scale <= window.width && board.height * scale <= window.height, 'both branches fit in the narrow window');
    const size = { width: 600, height: 140 };
    assert.ok(boardScale('auto', size, board) > boardScale('fit', size, board));
    assert.equal(Math.round(boardScale('fit', size, board) * board.height), size.height);
    assert.equal(boardScale(1.5, size, board), 1.5);
  });

  it('moves between columns and rows and returns Home to the chosen start, independent of saved order', () => {
    const flow = checkout();
    const board = layoutBoard(layoutFlowMap({ ...flow, screens: [...flow.screens.slice(1), flow.screens[0]!] }), false);
    const move = (from: string, key: string) => boardNeighbor(board.nodes, board.byId.get(screenId(from))!, key);
    assert.equal(move('checkout', 'ArrowUp'), 'cart-empty');
    assert.equal(move('cart-empty', 'ArrowDown'), 'checkout');
    assert.equal(move('checkout', 'ArrowRight'), 'done');
    assert.equal(move('done', 'ArrowLeft'), 'checkout');
    assert.equal(move('done', 'Home'), 'cart');
    assert.equal(move('cart', 'ArrowLeft'), undefined);
    assert.equal(move('cart', 'Enter'), undefined);
  });

  it('keeps pinned captures intact, the resumed screen focusable and the start separately marked', () => {
    const flow = checkout();
    const previews: ScreenPreviewPort = {
      label: 'Pinned fixture',
      previewUrl: screen => screen.versionId === 'v-cart-3' && screen.captureDigest === 'sha256:aa' ? 'blob:cart-3' : null,
      unavailableReason: () => 'No saved image here',
    };
    const markup = renderToStaticMarkup(h(FlowsWorkspace, { flow, mode: 'board', previews, initialScreenId: screenId('checkout') }));
    const nodes = [...markup.matchAll(/<button[^>]*data-node="([^"]+)"[^>]*>/gu)];
    assert.deepEqual(nodes.map(match => match[1]), flow.screens.map(screen => screen.id));
    assert.deepEqual(nodes.filter(match => match[0].includes('tabindex="0"')).map(match => match[1]), ['checkout']);
    assert.match(markup, /data-node="cart"[^>]*data-start="true"/u);
    assert.match(markup, /data-node="checkout"[^>]*aria-current="step"/u);
    assert.match(markup, /data-map-details="checkout"/u);
    assert.match(markup, /data-map-link="h-pay"[^>]*>.*?<b>A<\/b>Pay.*?Order placed/u);
    assert.match(markup, /data-map-link="h-back".*?Previous screen/u);
    assert.match(markup, /<img src="blob:cart-3"[^>]*data-hq-content="captured"[^>]*object-fit:contain/u);
    assert.equal((markup.match(/<img /gu) ?? []).length, 1);
    assert.match(markup, /No saved image here/u);
    assert.doesNotMatch(markup, /data-player=|data-open-live=/u);
  });

  it('matches Player targets, keeps terminal links off the paths and lists orphan sources without inventing screens', () => {
    const fixture = checkout();
    const orphan = { ...fixture.hotspots[0]!, id: hotspotId('orphan'), screenId: screenId('missing') };
    const flow = { ...fixture, hotspots: [...fixture.hotspots, orphan] };
    const html = renderToStaticMarkup(h(FlowsWorkspace, { flow, mode: 'board' }));
    const player = createPlayer(flow);
    const drawn = [...html.matchAll(/<(path|span) [^>]*data-edge-id="([^"]+)" data-from="([^"]+)" data-to="([^"]+)"/gu)];
    assert.deepEqual(drawn.map(m => m[2]).sort(), fixture.hotspots.map(item => item.id).sort());
    for (const [, tag, edgeId, from, to] of drawn) {
      const edge = player.edgeFor(hotspotId(edgeId!))!;
      assert.equal(edge.from, from);
      assert.equal(edgeTargetAttribute(edge.resolution), to);
      assert.equal(tag, edge.resolution.status === 'ok' ? 'path' : 'span');
    }
    assert.match(html, /data-edge-row="orphan"[^>]*><td>Missing screen missing/u);
    assert.match(html, /Broken: screen receipt does not exist/u);
    assert.doesNotMatch(html, /<a\b|data-node="missing"/u);
    const unlinked = layoutBoard(layoutFlowMap({ ...fixture, hotspots: [] }), true);
    assert.equal(unlinked.paths.length, 0);
    assert.equal(new Set(unlinked.nodes.map(node => node.y)).size, 1);
  });
});
