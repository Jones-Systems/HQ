import { createElement as h, useId, useLayoutEffect, useMemo, useRef, useState, type ChangeEvent, type KeyboardEvent } from 'react';
import { rectStyle } from './authoring.ts';
import { boardNeighbor, boardScale, layoutBoard, type BoardZoom } from './board-layout.ts';
import type { FlowDocument, ScreenId, ScreenPreviewPort } from './contract.ts';
import type { FlowMap, MapNode } from './map.ts';
import { linksFrom, markIcon } from './modes.ts';
import { edgeTargetAttribute, hotspotLetter, type TraversedEdge } from './presentation.ts';

interface BoardProps {
  readonly flow: FlowDocument;
  readonly map: FlowMap;
  readonly names: ReadonlyMap<ScreenId, string>;
  readonly previews: ScreenPreviewPort;
  readonly current: ScreenId | null;
  readonly previous: ScreenId | null;
  readonly traversed: TraversedEdge | null;
  readonly onPlayFrom: (id: ScreenId) => void;
  readonly zoom: BoardZoom;
  readonly onZoom: (zoom: BoardZoom) => void;
  readonly reduced: boolean;
}

/** Board inspection stays local. Only opening a screen changes the shared Player selection. */
export function FlowBoard({ flow, map, names, previews, current, previous, traversed, onPlayFrom, zoom, onZoom, reduced }: BoardProps) {
  const id = useId();
  const viewport = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ width: 0, height: 0 });
  const [inspected, setInspected] = useState<ScreenId | null>(null);
  const [hot, setHot] = useState<string | null>(null);
  const compact = size.width > 0 && size.width < 880;
  const layout = useMemo(() => layoutBoard(map, compact), [map, compact]);
  const scale = boardScale(zoom, size, layout);
  const start = layout.byId.get(flow.start);
  const playing = current ? layout.byId.get(current) : undefined;
  const origin = playing ?? start ?? layout.nodes[0];
  const selected = (inspected ? layout.byId.get(inspected) : undefined) ?? origin;
  const links = useMemo(() => selected ? linksFrom(map.edges, map.index, selected.screenId, names) : [], [map, names, selected]);
  const images = useMemo(() => new Map(flow.screens.map(screen => {
    const preview = previews.previewUrl(screen);
    const missing = preview ? null : previews.unavailableReason?.(screen) || 'No image';
    return [screen.id, { preview, missing }] as const;
  })), [flow, previews]);
  const pointed = flow.hotspots.find(item => item.id === hot && item.screenId === selected?.screenId);
  const destination = links.find(link => link.id === pointed?.id)?.to;

  useLayoutEffect(() => {
    const box = viewport.current;
    if (!box) return;
    const measure = () => {
      const { clientWidth: width, clientHeight: height } = box;
      setSize(old => old.width === width && old.height === height ? old : { width, height });
    };
    measure();
    if (typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(measure);
    observer.observe(box);
    return () => observer.disconnect();
  }, []);

  // Keep the chosen card in view on both axes without scrolling the page or stealing focus from the view switch.
  const reveal = (node: MapNode | undefined, smooth: boolean) => {
    const box = viewport.current;
    if (!box || !node) return;
    box.scrollTo?.({
      left: (node.x + layout.cardWidth / 2) * scale - box.clientWidth / 2,
      top: (node.y + layout.cardHeight / 2) * scale - box.clientHeight / 2,
      behavior: smooth && !reduced ? 'smooth' : 'auto',
    });
  };
  useLayoutEffect(() => { reveal(selected, false); }, [layout, scale, size]);

  const inspect = (screenId: ScreenId) => {
    setHot(null);
    setInspected(screenId);
    reveal(layout.byId.get(screenId), true);
    const buttons = viewport.current?.querySelectorAll<HTMLButtonElement>('[data-node]') ?? [];
    [...buttons].find(button => button.dataset.node === screenId)?.focus({ preventScroll: true });
  };
  const keyDown = (event: KeyboardEvent<HTMLElement>) => {
    if (event.altKey || event.ctrlKey || event.metaKey || !selected || (event.target as HTMLElement).tagName === 'SELECT') return;
    if (event.key === 'Escape' && origin) {
      event.preventDefault();
      event.stopPropagation();
      inspect(origin.screenId);
    } else if ((event.target as HTMLElement).hasAttribute('data-node') && /^(Arrow(Left|Right|Up|Down)|Home|End)$/u.test(event.key)) {
      event.preventDefault();
      const next = boardNeighbor(layout.nodes, selected, event.key);
      if (next) inspect(next);
    }
  };

  const jump = (label: string, screenId: ScreenId) => h('button', {
    type: 'button', className: 'hqd-board__jump', title: names.get(screenId), onClick: () => inspect(screenId),
  }, label, h('strong', null, names.get(screenId)));
  const controls = h('div', { className: 'hqd-board__tools' },
    start ? jump('Start', start.screenId) : h('span', null, 'Start screen missing'),
    playing && playing !== start ? jump('In Player', playing.screenId) : null,
    h('div', { className: 'hqd-board__zoom' },
      h('button', { type: 'button', 'data-map-fit': true, 'aria-pressed': zoom === 'fit', onClick: () => onZoom(zoom === 'fit' ? 'auto' : 'fit') }, 'Fit map'),
      h('select', {
        'aria-label': 'Map zoom', value: zoom,
        onChange: (event: ChangeEvent<HTMLSelectElement>) => {
          const value = event.currentTarget.value;
          onZoom(value === 'auto' || value === 'fit' ? value : Number(value));
        },
      }, h('option', { value: 'auto' }, 'Auto'), h('option', { value: 'fit' }, zoom === 'fit' ? `Fit · ${Math.round(scale * 100)}%` : 'Fit'),
      [0.75, 1, 1.25, 1.5, 2].map(value => h('option', { key: value, value }, `${value * 100}%`)))));

  const wires = h('svg', {
    className: 'hqd-board__paths', width: layout.width, height: layout.height, 'aria-hidden': true, focusable: false,
  },
  h('defs', null, ['normal', 'active'].map(tone => h('marker', {
    key: tone, id: `${id}-${tone}`, viewBox: '0 0 10 10', refX: 9, refY: 5, markerWidth: 9, markerHeight: 9,
    markerUnits: 'userSpaceOnUse', orient: 'auto',
  }, h('path', { d: 'M0 0 L10 5 L0 10 Z', fill: tone === 'active' ? 'var(--hq-accent)' : 'var(--hq-text-subtle)' })))),
  layout.paths.map(({ edge, kind, d }) => {
    const followed = edge.id === traversed?.edgeId;
    const active = pointed ? edge.id === pointed.id : followed || edge.from === selected?.screenId;
    return h('path', {
      key: edge.id, d, 'data-edge-id': edge.id, 'data-from': edge.from, 'data-to': edgeTargetAttribute(edge.resolution),
      'data-path': kind, 'data-status': edge.resolution.status, 'data-traversed': followed || undefined, 'data-active': active || undefined,
      markerEnd: `url(#${id}-${active ? 'active' : 'normal'})`,
    }, h('title', null, edge.label));
  }),
  layout.paths.map(({ edge, badge }) => !badge || edge.from !== selected?.screenId || badge.index > 25 ? null :
    h('g', { key: edge.id, transform: `translate(${badge.x} ${badge.y})`, 'data-map-letter': edge.id, 'data-hot': pointed?.id === edge.id || undefined },
      h('circle', { r: 8 }), h('text', { textAnchor: 'middle', y: 4 }, hotspotLetter(badge.index)))));

  const cards = layout.nodes.map(node => {
    const screen = map.index.screensById.get(node.screenId)!;
    const name = names.get(screen.id)!;
    const { preview, missing } = images.get(screen.id)!;
    const chosen = selected === node;
    const outgoing = layout.outgoing.get(screen.id) ?? [];
    const count = outgoing.length;
    const ratio = screen.viewport.w / screen.viewport.h;
    const imageWidth = layout.horizontal ? Math.min(46, 68 * ratio)
      : Math.min(layout.cardWidth - 12, (layout.cardHeight - 76) * ratio);
    return h('div', {
      key: screen.id, className: 'hqd-board__card', 'data-selected': chosen || undefined, 'data-target': destination === screen.id || undefined,
      'data-horizontal': layout.horizontal || undefined, 'data-previous': previous === screen.id && current !== screen.id || undefined,
      'data-detached': !node.reachable && map.edges.length > 0 || undefined,
      style: { left: node.x, top: node.y, width: layout.cardWidth, height: layout.cardHeight },
    },
    h('button', {
      type: 'button', className: 'hqd-board__open', 'data-node': screen.id,
      'data-current': screen.id === current || undefined, 'data-start': node.isStart || undefined,
      'aria-current': screen.id === current ? 'step' : undefined, tabIndex: chosen ? 0 : -1,
      'aria-label': `${node.number}. ${name}${node.isStart ? ', start screen' : ''}. Open in Player`,
      'aria-description': missing ?? undefined,
      'aria-describedby': `${id}-keys`, title: `Open ${name} in Player · ${screen.route}`,
      onClick: () => onPlayFrom(screen.id),
    },
    h('span', { className: 'hqd-board__meta' }, node.number,
      node.isStart ? h('b', null, 'Start') : null,
      screen.id === current ? h('span', { className: 'hqd-board__playing', title: 'In Player' }) : null),
    h('span', { className: 'hqd-board__well' }, preview
      ? h('span', { className: 'hqd-board__image', style: { width: imageWidth, height: imageWidth / ratio } },
        h('img', { src: preview, 'data-hq-content': 'captured', alt: '', draggable: false, style: { objectFit: 'contain' } }),
        chosen && pointed ? h('span', { 'data-map-hotspot': pointed.id, style: rectStyle(pointed.rect, screen.viewport) }) : null)
      : h('span', { className: 'hqd-board__missing', title: missing ?? undefined }, missing)),
    h('strong', null, name)),
    h('button', {
      type: 'button', className: 'hqd-board__inspect', 'data-map-inspect': screen.id, tabIndex: -1,
      'aria-label': `Inspect ${count} ${count === 1 ? 'link' : 'links'} from ${name}`, 'aria-pressed': chosen, onClick: () => inspect(screen.id),
    }, `${count} ${count === 1 ? 'link' : 'links'}`,
    outgoing.map(edge => edge.resolution.status === 'ok' ? null : h('span', {
      key: edge.id, title: edge.label, 'data-edge-id': edge.id, 'data-from': edge.from, 'data-to': edgeTargetAttribute(edge.resolution),
      'data-status': edge.resolution.status,
    }, markIcon(edge.resolution.status)))));
  });

  const details = selected && h('section', { className: 'hqd-board__details', 'aria-label': 'Links from this screen', 'data-map-details': selected.screenId },
    h('div', { className: 'hqd-board__heading' },
      h('strong', { 'aria-live': 'polite' }, `Links from ${names.get(selected.screenId)}`),
      images.get(selected.screenId)?.missing ? h('span', { className: 'hqd-flows__muted' }, images.get(selected.screenId)?.missing) : null,
      h('button', { type: 'button', className: 'hqd-flows__link-go', onClick: () => onPlayFrom(selected.screenId) }, 'Open in Player')),
    links.length === 0 ? h('span', { className: 'hqd-flows__muted' }, 'No links leave this screen.') :
      h('ul', null, links.map((link, index) => {
        const target = link.to;
        const text = [h('b', { key: 'letter' }, hotspotLetter(index)), link.label,
          h('span', { key: 'destination' }, `→ ${link.target}`)];
        return h('li', {
          key: link.id, 'data-map-link': link.id, 'data-link-kind': link.kind,
          onMouseEnter: () => setHot(link.id), onMouseLeave: () => setHot(null),
          onFocus: () => setHot(link.id), onBlur: () => setHot(null),
        }, target
          ? h('button', { type: 'button', onClick: () => inspect(target), title: 'Follow this link on the map',
            'aria-label': `${hotspotLetter(index)}. ${link.label}. Follow to ${link.target} on the map` }, ...text)
          : h('span', { tabIndex: 0 }, ...text));
      })));

  return h('div', { className: 'hqd-board', onKeyDown: keyDown },
    controls,
    h('p', { id: `${id}-keys`, className: 'hqd-flows__sr' }, 'Use arrow keys to inspect screens, Home for the start, Tab for links and Escape to return to the current screen.'),
    h('div', { ref: viewport, className: 'hqd-board__viewport', 'data-map-density': compact ? 'compact' : 'regular',
      style: { maxHeight: layout.height + 32 } },
      h('div', { className: 'hqd-board__bounds', style: { width: layout.width * scale, height: layout.height * scale } },
        h('div', { className: 'hqd-board__graph', style: { width: layout.width, height: layout.height, transform: `scale(${scale})` } },
          wires, cards))),
    details);
}
