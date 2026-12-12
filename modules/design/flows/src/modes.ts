/**
 * The ways to look at one saved flow: Player, Storyboards, Outline and Board. They are views of the same document, so
 * switching never reloads or rewrites it, and the player keeps its place across them.
 *
 * Written with `createElement` like the rest of this section so `node --test` can render it. Styling is `flows.css`.
 * Captures are drawn untouched: only the cards around them are styled.
 */
import { createElement as h, useMemo, type ReactElement } from 'react';
import type { FlowDocument, Screen, ScreenId, ScreenPreviewPort } from './contract.ts';
import { deriveEdges, describeResolution, indexFlow, screenDepths, type FlowEdge, type FlowIndex } from './edges.ts';
import { routeName, screenNames, screenSequence } from './presentation.ts';

export const FLOW_MODES = [
  { id: 'player', title: 'Player', hint: 'Step through the flow like a prototype' },
  { id: 'storyboards', title: 'Storyboards', hint: 'Every screen as a card, with where it leads' },
  { id: 'outline', title: 'Outline', hint: 'The same flow as a list of steps and links' },
  { id: 'board', title: 'Board', hint: 'Screens and links as a connected map' },
] as const;
export type FlowMode = (typeof FLOW_MODES)[number]['id'];

/** The view a route's `sub` names; anything else, including no choice, is the player. */
export function parseFlowMode(sub: string | null | undefined): FlowMode {
  return FLOW_MODES.find((mode) => mode.id === sub)?.id ?? 'player';
}

/** A visible switch between the views. Pressing one never changes the flow, only how it is shown. */
export function FlowModeSwitcher({ mode, onChange }: { readonly mode: FlowMode; readonly onChange: (mode: FlowMode) => void }): ReactElement {
  return h('div', { className: 'hqd-flows__modes', role: 'group', 'aria-label': 'Flow view', 'data-flow-modes': true },
    h('div', { className: 'hqd-flows__segmented' },
      FLOW_MODES.map((item) => h('button', { key: item.id, type: 'button', className: 'hqd-flows__seg', 'aria-pressed': item.id === mode, 'data-flow-mode': item.id,
        title: item.hint, onClick: () => onChange(item.id) }, item.title))));
}

export interface LinkRow {
  readonly id: string;
  readonly label: string;
  readonly kind: 'ok' | 'back' | 'exit' | 'broken';
  readonly to: ScreenId | null;
  /** What the link leads to, in words. */
  readonly target: string;
}

/** The links leaving a screen, in saved order, with where each goes. A broken link keeps its reason. */
export function linksFrom(edges: readonly FlowEdge[], index: FlowIndex, screenId: ScreenId, names: ReadonlyMap<ScreenId, string>): readonly LinkRow[] {
  return edges.filter((edge) => edge.from === screenId).map((edge) => ({
    id: edge.id, label: edge.label, kind: edge.resolution.status, to: edge.resolution.status === 'ok' ? edge.resolution.to : null,
    target: edge.resolution.status === 'ok' ? names.get(edge.resolution.to) ?? describeResolution(edge.resolution, index) : describeResolution(edge.resolution, index),
  }));
}

/** Screens no link reaches from the start. They are still part of the flow and are listed, never dropped. */
export function unreachableScreens(flow: FlowDocument, index: FlowIndex, edges: readonly FlowEdge[]): readonly Screen[] {
  if (flow.hotspots.length === 0) return [];
  const reached = screenDepths(flow, index, edges);
  return screenSequence(flow).filter((screen) => !reached.has(screen.id));
}

/** Drawn rather than typed: arrow glyphs are missing from some hosts' fonts and render as empty boxes. */
const LINK_MARK: Readonly<Record<LinkRow['kind'], string>> = {
  ok: 'M3 8h10M9 4l4 4-4 4',
  back: 'M13 4v4a2 2 0 0 1-2 2H4M7 6.5 3.5 10 7 13.5',
  exit: 'M5.5 10.5l5-5M6 5.5h4.5V10',
  broken: 'M8 2.5 14 13H2zM8 7v3M8 11.6v.2',
};
const markIcon = (kind: LinkRow['kind']): ReactElement => h('svg', { width: 12, height: 12, viewBox: '0 0 16 16', fill: 'none', stroke: 'currentColor', strokeWidth: 1.5,
  strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': true, focusable: false }, h('path', { d: LINK_MARK[kind] }));
const LINK_KIND_LABEL: Readonly<Record<LinkRow['kind'], string>> = { ok: 'Goes to', back: 'Goes back to', exit: 'Leaves the prototype', broken: 'Does not lead anywhere' };

function LinkList({ links, onShow }: { readonly links: readonly LinkRow[]; readonly onShow: (screenId: ScreenId) => void }): ReactElement {
  if (links.length === 0) return h('p', { className: 'hqd-flows__muted', 'data-links': 0 }, 'No links leave this screen.');
  return h('ul', { className: 'hqd-flows__links', 'aria-label': 'Links from this screen' },
    links.map((link) => h('li', { key: link.id, 'data-link-kind': link.kind },
      h('span', { className: 'hqd-flows__link-mark', 'aria-hidden': true }, markIcon(link.kind)),
      h('span', { className: 'hqd-flows__link-label' }, link.label),
      link.to === null
        ? h('span', { className: 'hqd-flows__link-target', title: LINK_KIND_LABEL[link.kind] }, link.target)
        : h('button', { type: 'button', className: 'hqd-flows__link-go', title: `${LINK_KIND_LABEL[link.kind]} ${link.target}`, onClick: () => onShow(link.to!) }, link.target))));
}

export interface FlowModeViewProps {
  readonly flow: FlowDocument;
  readonly previews: ScreenPreviewPort;
  /** Opens a screen in the player. */
  readonly onShow: (screenId: ScreenId) => void;
  readonly current: ScreenId | null;
}

/** Every screen as a card in reading order: its capture, its place in the flow, and where its links lead. */
export function FlowStoryboards({ flow, previews, onShow, current }: FlowModeViewProps): ReactElement {
  const sequence = useMemo(() => screenSequence(flow), [flow]);
  const names = useMemo(() => screenNames(flow), [flow]);
  const index = useMemo(() => indexFlow(flow), [flow]);
  const edges = useMemo(() => deriveEdges(flow, index), [flow, index]);
  const lost = useMemo(() => new Set(unreachableScreens(flow, index, edges).map((screen) => screen.id)), [flow, index, edges]);
  return h('ol', { className: 'hqd-flows__cards', 'aria-label': 'Storyboards', 'data-storyboard': true },
    sequence.map((screen, n) => {
      const name = names.get(screen.id) ?? screen.title;
      const preview = previews.previewUrl(screen);
      return h('li', { key: screen.id, className: 'hqd-flows__card', 'data-current': screen.id === current ? 'true' : undefined, 'data-screen': screen.id },
        h('button', { type: 'button', className: 'hqd-flows__card-open', 'aria-current': screen.id === current ? 'step' : undefined,
          onClick: () => onShow(screen.id), 'aria-label': `${n + 1}. ${name}. Open in the player` },
          h('span', { className: 'hqd-flows__card-image', 'aria-hidden': true },
            preview ? h('img', { src: preview, 'data-hq-content': 'captured', alt: '', draggable: false, style: { aspectRatio: `${screen.viewport.w} / ${screen.viewport.h}` } })
              : h('span', { className: 'hqd-flows__muted' }, previews.unavailableReason?.(screen) ?? 'No image')),
          h('span', { className: 'hqd-flows__card-head' },
            h('span', { className: 'hqd-flows__thumb-n' }, `${n + 1}`),
            h('strong', null, name),
            screen.id === flow.start ? h('span', { className: 'hqd-flows__thumb-tag is-start' }, 'Start')
              : lost.has(screen.id) ? h('span', { className: 'hqd-flows__thumb-tag' }, 'No link to here') : null),
          h('span', { className: 'hqd-flows__muted', title: screen.route }, routeName(screen.route))),
        h(LinkList, { links: linksFrom(edges, index, screen.id, names), onShow }));
    }));
}

/** The flow as plain text: numbered steps, each with the links that leave it. Reads the same without any image. */
export function FlowOutline({ flow, onShow, current }: Pick<FlowModeViewProps, 'flow' | 'onShow' | 'current'>): ReactElement {
  const sequence = useMemo(() => screenSequence(flow), [flow]);
  const names = useMemo(() => screenNames(flow), [flow]);
  const index = useMemo(() => indexFlow(flow), [flow]);
  const edges = useMemo(() => deriveEdges(flow, index), [flow, index]);
  const depths = useMemo(() => screenDepths(flow, index, edges), [flow, index, edges]);
  return h('ol', { className: 'hqd-flows__outline', 'aria-label': 'Outline', 'data-outline': true },
    sequence.map((screen, n) => {
      const name = names.get(screen.id) ?? screen.title;
      const depth = depths.get(screen.id);
      return h('li', { key: screen.id, className: 'hqd-flows__outline-item', 'data-screen': screen.id,
        'data-current': screen.id === current ? 'true' : undefined, 'data-depth': depth ?? 'none' },
        h('div', { className: 'hqd-flows__outline-head' },
          h('span', { className: 'hqd-flows__thumb-n' }, `${n + 1}`),
          h('button', { type: 'button', className: 'hqd-flows__link-go', 'aria-current': screen.id === current ? 'step' : undefined,
            onClick: () => onShow(screen.id), title: `Open ${name} in the player` }, name),
          screen.id === flow.start ? h('span', { className: 'hqd-flows__thumb-tag is-start' }, 'Start')
            : depth === undefined && flow.hotspots.length > 0 ? h('span', { className: 'hqd-flows__thumb-tag' }, 'No link to here') : null,
          h('span', { className: 'hqd-flows__muted', title: screen.route }, routeName(screen.route))),
        h(LinkList, { links: linksFrom(edges, index, screen.id, names), onShow }));
    }));
}

/** Names the screens no link reaches, with a way to open each. Rendered above the board so they are never lost off the map. */
export function UnreachableBand({ flow, onShow }: Pick<FlowModeViewProps, 'flow' | 'onShow'>): ReactElement | null {
  const index = useMemo(() => indexFlow(flow), [flow]);
  const edges = useMemo(() => deriveEdges(flow, index), [flow, index]);
  const names = useMemo(() => screenNames(flow), [flow]);
  const lost = useMemo(() => unreachableScreens(flow, index, edges), [flow, index, edges]);
  if (lost.length === 0) return null;
  return h('section', { className: 'hqd-flows__band', 'aria-label': 'Not reachable from start', 'data-unreachable': lost.length },
    h('strong', null, 'Not reachable from start'),
    h('span', { className: 'hqd-flows__muted' }, 'No link leads to these screens. Open one from here.'),
    h('ul', null, lost.map((screen) => h('li', { key: screen.id },
      h('button', { type: 'button', className: 'hqd-flows__link-go', onClick: () => onShow(screen.id) }, names.get(screen.id) ?? screen.title)))));
}
