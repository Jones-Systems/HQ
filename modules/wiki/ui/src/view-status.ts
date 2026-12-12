import { createElement as h, type ReactElement } from 'react';
import type { WikiNamespace } from '../../contract/src/index.ts';
import type { ViewCtx } from './context.ts';
import { indexDetail } from './status.ts';

/** Show the index caveat beside the content it affects, including on a direct link into the reader. */
export function IndexNote(props: { readonly ctx: ViewCtx; readonly scope: readonly WikiNamespace[] }): ReactElement | null {
  const { status } = props.ctx;
  if (!status || props.scope.length === 0) return null;
  const busy = status.loading || status.index.refreshing || status.sources.refreshing;
  const rows = status.rows.filter((row) => props.scope.includes(row.namespace) && row.state !== 'loading' && indexDetail(row) !== '');
  if (rows.length === 0 && !status.error) return null;
  return h('div', { className: 'wiki-index-note', role: 'status' },
    h('div', null,
      status.error ? h('p', null, 'Couldn’t verify the current index.') : null,
      status.loading ? h('p', null, 'Checking the local Wiki…') : rows.map((row) =>
        h('p', { key: row.namespace, 'data-index-state': row.state },
          props.scope.length > 1 ? h('strong', null, row.label, ' · ') : null, indexDetail(row)))),
    h('button', { className: 'wiki-text-button', type: 'button', disabled: busy, onClick: status.retry }, busy ? 'Checking…' : 'Check status'));
}
