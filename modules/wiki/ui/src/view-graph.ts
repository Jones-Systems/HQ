// The reader already has the graph inputs. Following a node is the only action that opens another page.
import { createElement as h, useMemo, useRef, type KeyboardEvent, type ReactElement } from 'react';
import { pageKeyId, type BacklinkResult, type Page } from '../../contract/src/index.ts';
import type { ViewCtx } from './context.ts';
import { namespaceLabel, pageName } from './format.ts';
import type { Resource } from './load.ts';
import { pageGraph, type GraphNode } from './reader-model.ts';

export const GRAPH_BATCH = 8;

const DIRECTIONS = [
  { id: 'both', arrow: '↔', title: 'Both directions' },
  { id: 'out', arrow: '→', title: 'Links from here' },
  { id: 'in', arrow: '←', title: 'Links here' },
] as const;

export interface GraphState {
  readonly filter: string;
  readonly limit: number;
}

export function PageGraph(props: {
  readonly ctx: ViewCtx;
  readonly page: Page;
  readonly backlinks: Resource<BacklinkResult>;
  readonly id: string;
  readonly state: GraphState;
  readonly change: (state: GraphState | null) => void;
}): ReactElement {
  const { ctx, page, backlinks, state, change } = props;
  const field = useRef<HTMLInputElement | null>(null);
  const nodes = useMemo(() => pageGraph(page, backlinks.value?.entries ?? []), [page, backlinks.value]);
  const title = (node: GraphNode): string =>
    (node.direction === 'out' ? ctx.session.titleOf(node.key) : undefined) ?? (node.label.trim() || pageName(node.key.path));
  const needle = state.filter.trim().toLowerCase();
  const matches = needle === '' ? nodes : nodes.filter((node) =>
    [title(node), namespaceLabel(node.key.namespace), node.key.path].some((text) => text.toLowerCase().includes(needle)));
  // A long inbound list must not hide every outgoing edge in the first batch.
  const first = DIRECTIONS.flatMap(({ id }) => matches.filter((node) => node.direction === id).slice(0, 1));
  const shown = [...first, ...matches.filter((node) => !first.includes(node))].slice(0, state.limit);
  const pending = backlinks.status === 'loading' || backlinks.refreshing;
  const updateFilter = (filter: string): void => change({ filter, limit: GRAPH_BATCH });
  const onKeyDown = (event: KeyboardEvent<HTMLElement>): void => {
    if (event.altKey || event.metaKey || event.ctrlKey || event.nativeEvent.isComposing) return;
    if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      if (state.filter === '') change(null);
      else {
        updateFilter('');
        field.current?.focus();
      }
      return;
    }
    const buttons = Array.from(event.currentTarget.querySelectorAll<HTMLButtonElement>('.wiki-graph-node'));
    const index = buttons.findIndex((button) => button === event.target);
    if (index < 0 && !(event.target === field.current && event.key === 'ArrowDown')) return;
    if (event.key === 'ArrowUp' && index === 0 && field.current !== null) {
      event.preventDefault();
      field.current.focus();
      return;
    }
    const next = event.key === 'Home' ? 0 : event.key === 'End' ? buttons.length - 1
      : event.key === 'ArrowDown' ? index + 1 : event.key === 'ArrowUp' ? index - 1 : null;
    if (next === null) return;
    event.preventDefault();
    buttons[next]?.focus();
  };
  const result = backlinks.value;
  return h('section', { id: props.id, className: 'wiki-graph', 'aria-label': 'Page graph', onKeyDown, tabIndex: -1 },
    h('div', { className: 'wiki-graph-head' },
      h('span', { className: 'wiki-muted', role: 'status' },
        needle === '' ? `${nodes.length} connected ${nodes.length === 1 ? 'page' : 'pages'}` : `${matches.length} of ${nodes.length} pages`),
      nodes.length > GRAPH_BATCH || state.filter !== '' ? h('input', {
        type: 'search', className: 'wiki-input', ref: field, 'aria-label': 'Filter connected pages', placeholder: 'Filter connected pages',
        autoComplete: 'off', spellCheck: false, value: state.filter, onChange: (event) => updateFilter(event.target.value.slice(0, 200)),
      }) : null,
    ),
    pending ? h('p', { role: 'status', className: 'wiki-muted' }, 'Checking backlinks…') : null,
    backlinks.error === null ? null : h('p', { role: 'status', className: 'wiki-graph-note' },
      result === undefined ? 'Backlinks are unavailable. Only outgoing connections are shown. ' : 'Showing the last available backlinks. ',
      h('button', { type: 'button', className: 'wiki-text-button', disabled: pending, onClick: backlinks.retry }, 'Retry backlinks')),
    result?.truncated ? h('p', { className: 'wiki-graph-note' }, `Includes ${result.entries.length} of ${result.total} backlinks. Other connections may be missing.`) : null,
    shown.length === 0
      ? needle !== '' ? h('p', { className: 'wiki-muted' }, 'No matching connections. ',
          h('button', { type: 'button', className: 'wiki-text-button', onClick: () => { updateFilter(''); field.current?.focus(); } }, 'Clear filter'))
        : pending ? null : h('p', { className: 'wiki-muted' }, 'No resolved connections to show. ',
            h('button', { type: 'button', className: 'wiki-text-button', onClick: () => ctx.openTopics(page.key.namespace) }, 'Browse topics'))
      : h('div', { className: 'wiki-graph-tree' },
          h('div', { className: 'wiki-graph-origin' }, h('span', { className: 'wiki-eyebrow' }, 'This page'), h('strong', null, page.title)),
          h('div', { className: 'wiki-graph-branches' }, DIRECTIONS.map(({ id, title: direction, arrow }) => {
            const group = shown.filter((node) => node.direction === id);
            if (group.length === 0) return null;
            return h('div', { key: id, className: 'wiki-graph-branch', 'data-direction': id },
              h('h3', { className: 'wiki-graph-direction' }, h('span', { 'aria-hidden': true }, arrow), direction),
              h('ul', { className: 'wiki-linklist' }, group.map((node) => {
                const key = pageKeyId(node.key);
                return h('li', { key },
                  h('button', { type: 'button', className: 'wiki-graph-node', 'data-return-key': `graph/${key}`, 'data-target': 'page',
                    onClick: () => ctx.openPage(node.key) },
                    h('strong', null, title(node)),
                    h('span', { className: 'wiki-muted' }, namespaceLabel(node.key.namespace), ' · ', node.key.path)));
              })));
          }))),
    matches.length > shown.length
      ? h('button', { type: 'button', className: 'wiki-text-button', onClick: () => change({ ...state, limit: state.limit + GRAPH_BATCH }) },
          `Show ${Math.min(GRAPH_BATCH, matches.length - shown.length)} more`)
      : null,
  );
}
