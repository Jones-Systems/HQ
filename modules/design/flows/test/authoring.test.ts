import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import {
  appendVersion, drawnRect, dropStep, finishDraft, linksTouching, moveScreen, newFlow, rectStyle,
  removeLink, upsertLink, versionProblem, type FlowDraft, type ScreenVersion,
} from '../src/authoring.ts';
import { flowId, hotspotId, projectId, screenId, versionId, type FlowDocument, type Hotspot } from '../src/contract.ts';
import { deriveEdges } from '../src/edges.ts';
import { createPlayer } from '../src/player.ts';
import { screenSequence } from '../src/presentation.ts';
import { FlowsWorkspace } from '../src/views.ts';
import { checkout } from './fixtures.ts';

const project = projectId('project-a');
const viewport = { w: 400, h: 800, dpr: 3 };
const first = screenId('a'), second = screenId('b'), third = screenId('c');
const version = (id: string): ScreenVersion => ({
  projectId: project, title: 'Account', route: '/account', versionId: versionId(id), viewport,
  captureDigest: `sha256:${id.repeat(64)}`,
});

function complete(draft: FlowDraft, original: FlowDocument | null = null) {
  const result = finishDraft(draft, original);
  if (!result.ok) throw new Error(result.reason);
  return result.flow;
}

function fixture(): FlowDocument {
  let draft: FlowDraft = { ...newFlow(project, flowId('account')), title: ' Account recovery ' };
  for (const id of [first, second, third]) draft = appendVersion(draft, version(id), id);
  return complete(draft);
}

const link: Hotspot = {
  id: hotspotId('reset'), screenId: first, label: 'Reset password',
  rect: { x: 40, y: 400, width: 200, height: 45 },
  transition: { target: { kind: 'screen', screenId: third }, animation: 'push', durationMs: 200 },
};

describe('project-version flow drafts', () => {
  it('pins each version once, keeps route states distinct and refuses cross-project or unusable versions', () => {
    const draft = newFlow(project, flowId('draft'));
    assert.equal(finishDraft(draft, null).ok, false);
    assert.equal(finishDraft({ ...draft, title: 'Needs a screen' }, null).ok, false);
    const flow = fixture();
    assert.equal(flow.title, 'Account recovery');
    assert.equal(flow.start, first);
    assert.deepEqual(flow.screens.map((item) => item.versionId), ['a', 'b', 'c']);
    assert.equal(new Set(flow.screens.map((item) => item.state)).size, 3);
    assert.deepEqual(flow.routes[0]!.states, flow.screens.map((item) => item.state));
    assert.equal(flow.screens[1]!.captureDigest, version('b').captureDigest);
    assert.equal(appendVersion(flow, version('a'), screenId('again')), flow);
    assert.equal(appendVersion(flow, { ...version('d'), projectId: projectId('elsewhere') }, screenId('d')), flow);
    assert.match(versionProblem(flow, { ...version('d'), route: '/'.repeat(513) })!, /route/);
    assert.match(versionProblem(flow, { ...version('d'), viewport: { ...viewport, dpr: 12 } })!, /viewport/);
    assert.equal(finishDraft({ ...flow, start: screenId('missing') }, flow).ok, false);
  });

  it('keeps saved order independent of the start and graph, including across all layouts and a restored player', () => {
    const before = fixture();
    const flow = complete({ ...moveScreen(upsertLink(before, link), third, -1), start: second }, before);
    assert.deepEqual(screenSequence(flow).map((item) => item.id), ['a', 'c', 'b']);
    assert.deepEqual(before.screens.map((item) => item.id), ['a', 'b', 'c']);
    assert.equal(deriveEdges(flow)[0]!.from, first);
    const player = createPlayer(flow);
    assert.equal(player.initial().current, second);
    assert.equal(player.initial(third).current, third);
    assert.equal(player.reduce(player.initial(third), { type: 'start' }).current, second);
    const render = (mode: 'player' | 'storyboards' | 'outline' | 'board') =>
      renderToStaticMarkup(h(FlowsWorkspace, { flow, mode, initialScreenId: third }));
    const markup = render('player');
    assert.match(markup, /data-current="c"/u);
    assert.deepEqual([...markup.matchAll(/data-play-from="([^"]+)"/gu)].map((match) => match[1]), ['a', 'c', 'b']);
    assert.match(markup, /data-play-from="c"[^>]*aria-current="step"/u);
    for (const mode of ['storyboards', 'outline'] as const) {
      const cards = render(mode);
      assert.deepEqual([...cards.matchAll(/data-screen="([^"]+)"/gu)].map((match) => match[1]), ['a', 'c', 'b']);
    }
    assert.match(render('board'), /data-node="c"[^>]*data-current="true"/u);
    assert.match(renderToStaticMarkup(h(FlowsWorkspace, { flow, initialScreenId: screenId('gone') })), /data-current="b"/u);
  });

  it('targets, edits and removes a link without mutating the saved source or its transition', () => {
    const original = fixture();
    const added = complete(upsertLink(original, link), original);
    const player = createPlayer(added);
    const reached = player.reduce(player.initial(), { type: 'click', point: { x: 50, y: 420 } });
    assert.equal(reached.current, third);
    assert.equal(player.reduce(reached, { type: 'back' }).current, first);
    const edited = complete(upsertLink(added, { ...link, rect: { ...link.rect, x: 65 }, label: ' Continue ',
      transition: { ...link.transition, target: { kind: 'screen', screenId: second } } }), added);
    assert.equal(edited.hotspots.length, 1);
    assert.deepEqual(deriveEdges(edited)[0]!.resolution, { status: 'ok', to: second });
    assert.equal(edited.hotspots[0]!.label, 'Continue');
    assert.equal(edited.hotspots[0]!.transition.durationMs, 200);
    assert.equal(edited.hotspots[0]!.rect.x, 65);
    assert.deepEqual(added.hotspots[0], link);
    assert.deepEqual(complete(removeLink(edited, link.id), edited).hotspots, []);
    assert.equal(original.hotspots.length, 0);
    assert.equal(finishDraft(upsertLink(added, { ...link, rect: { ...link.rect, x: 399 } }), added).ok, false);
    assert.equal(finishDraft(upsertLink(added, { ...link, label: ' ' }), added).ok, false);
  });

  it('checks even unchanged link bounds on a replaced step without blocking edits to unrelated steps', () => {
    const original = { ...fixture(), hotspots: [{ ...link, rect: { ...link.rect, x: 201 } }] };
    const candidate = version('d');
    const replace = (id: typeof first) => ({ ...original, screens: original.screens.map((item) =>
      item.id === id ? { ...item, versionId: candidate.versionId, captureDigest: candidate.captureDigest } : item) });
    assert.match(versionProblem(original, candidate, original.screens[0])!, /link areas/);
    assert.equal(finishDraft(replace(first), original).ok, false);
    assert.equal(finishDraft(replace(third), original).ok, true);
    const fixed = upsertLink(original, { ...link, rect: { ...link.rect, x: 200 } });
    assert.equal(versionProblem(fixed, candidate, original.screens[0]), null);
  });

  it('removes incoming screen and route links and outgoing links, retaining unrelated damage for inspection', () => {
    const flow = checkout();
    const id = screenId('checkout');
    const touched = linksTouching(flow, id);
    assert.deepEqual([...touched].sort(), ['h-back', 'h-checkout', 'h-decline', 'h-pay', 'h-retry']);
    const after = complete(dropStep(flow, id), flow);
    assert.deepEqual(after.routes.find((route) => route.route === '/checkout')!.states, ['error']);
    assert.deepEqual(after.hotspots.map((item) => item.id), ['h-clear', 'h-help', 'h-receipt', 'h-promo']);
    assert.equal(deriveEdges(after).filter((edge) => edge.resolution.status === 'broken').length, 2);
    const next = dropStep(after, flow.start);
    assert.equal(next.start, next.screens[0]!.id);
    assert.equal(flow.hotspots.length, 9);
  });

  it('normalizes reverse drags and clips at the viewport without multiplying by device scale', () => {
    const area = drawnRect({ x: 0.75, y: 0.5 }, { x: 0.25, y: 0.2 }, viewport);
    assert.deepEqual(area, { x: 100, y: 160, width: 200, height: 240 });
    assert.deepEqual(rectStyle(area!, viewport), { left: '25%', top: '20%', width: '50%', height: '30%' });
    assert.deepEqual(drawnRect({ x: -1, y: -1 }, { x: 2, y: 2 }, viewport), { x: 0, y: 0, width: 400, height: 800 });
    assert.equal(drawnRect({ x: 0.25, y: 0.1 }, { x: 0.25, y: 0.45 }, viewport), null);
  });
});
