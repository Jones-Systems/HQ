// The Work query and matches live only while this panel is mounted. Page content is never used as a query.
import { createElement as h, useEffect, useRef, useState, type ReactElement } from 'react';
import type { WikiWorkLookup, WorkMatch } from './context.ts';

type LookupState = 'idle' | 'pending' | 'failed' | 'open-failed' | readonly WorkMatch[];

export function WorkPanel(props: {
  readonly id: string;
  readonly lookup: WikiWorkLookup;
  readonly destination: string;
  readonly close: () => void;
}): ReactElement {
  const [query, setQuery] = useState('');
  const [state, setState] = useState<LookupState>('idle');
  const ticket = useRef(0);
  const input = useRef<HTMLInputElement | null>(null);
  useEffect(() => {
    input.current?.focus();
    return () => { ticket.current++; };
  }, []);

  const term = query.trim();
  const search = async (): Promise<void> => {
    if (term === '' || state === 'pending') return;
    const request = ++ticket.current;
    setState('pending');
    try {
      const matches = await props.lookup(term, props.destination);
      if (request === ticket.current) setState(matches);
    } catch {
      if (request === ticket.current) setState('failed');
    }
  };

  return h('section', {
    id: props.id, className: 'wiki-work', 'aria-label': 'Find in Work',
    onKeyDown: (event) => {
      if (event.key === 'Escape' && !event.nativeEvent.isComposing) {
        event.preventDefault();
        event.stopPropagation();
        props.close();
      }
    },
  },
  h('form', { className: 'wiki-work-form', onSubmit: (event) => { event.preventDefault(); void search(); } },
    h('input', {
      ref: input, type: 'search', className: 'wiki-input', 'aria-label': 'Search Work items', placeholder: 'Find a Work item by title',
      autoComplete: 'off', spellCheck: false, maxLength: 256, value: query,
      onChange: (event) => {
        ticket.current++;
        setQuery(event.target.value);
        setState('idle');
      },
    }),
    h('button', { type: 'submit', className: 'wiki-button', disabled: term === '' || state === 'pending' },
      state === 'failed' ? 'Retry' : 'Find item')),
  h('p', { className: 'wiki-muted', role: 'status' },
    state === 'idle' ? 'Open a planning item in Work, then use Return to come back to this page.'
      : state === 'pending' ? 'Looking for Work items…'
      : state === 'failed' ? 'Work search is unavailable. Try again.'
      : state === 'open-failed' ? 'Couldn’t open that item. Find it again to check availability.'
      : state.length === 0 ? 'No matching items available. Try a shorter title.'
      : `${state.length} ${state.length === 1 ? 'match' : 'matches'}${state.length === 8 ? ' shown. Refine the title for more specific results.' : ''}`),
  typeof state === 'string' ? null : h('ul', { className: 'wiki-linklist' }, state.map((item) =>
    h('li', { key: item.id }, h('button', {
      type: 'button', className: 'wiki-work-item',
      onClick: () => {
        try { item.open(); } catch { setState('open-failed'); return; }
        // Resolution belongs to the shell. Drop the query and restore the article before leaving it.
        props.close();
      },
    }, item.title, h('span', { className: 'wiki-muted' }, item.id))))));
}
