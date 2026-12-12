// Reader: title and text lead; properties, provenance and the page's links stay one glance away. Pages come from the
// session cache (instant Back), a failure keeps what loaded, and every problem shows in place with a way forward.

import { Fragment, createElement as h, useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type ReactElement, type RefObject } from 'react';
import type { BacklinkResult, Page, PageField, PageKey, RawReason, WikiError } from '../../contract/src/index.ts';
import type { ViewCtx } from './context.ts';
import { pageDestination } from './destinations.ts';
import { ErrorNotice, Notice, Skeleton } from './feedback.ts';
import { describeError, folderParts, isOutage, namespaceLabel, pageName, shortCommit } from './format.ts';
import { Icon } from './icons.ts';
import { useResource, type Resource } from './load.ts';
import { useOutageToasts } from './outage.ts';
import { documentHeadings, sameText, type DocumentHeadings } from './reader-model.ts';
import { recoveryActions } from './recovery.ts';
import { renderDocument } from './render-ast.ts';
import { backlinksResource, pageId, pageResource } from './resources.ts';
import { useIndexChange } from './status.ts';
import { GRAPH_BATCH, PageGraph, type GraphState } from './view-graph.ts';
import { BacklinksSection, OutLinksSection } from './view-links.ts';
import { Outline } from './view-outline.ts';
import { PreviewProvider } from './view-preview.ts';
import { IndexNote } from './view-status.ts';
import { WorkPanel } from './view-work.ts';

const RAW_EXPLANATIONS: Readonly<Record<RawReason, string>> = {
  'frontmatter-unsupported': 'The frontmatter uses syntax this reader cannot represent safely, so the file is shown verbatim.',
  'markdown-unsupported': 'The Markdown could not be turned into a safe document, so the file is shown verbatim.',
  'not-text': 'The file is not valid text. Undecodable bytes appear as replacement characters.',
};

/** Properties shown before "Show all N properties". */
export const PROPERTIES_SHOWN = 6;

function FieldValue(props: { readonly field: PageField }): ReactElement {
  const { value } = props.field;
  return Array.isArray(value)
    ? h('ul', { className: 'wiki-field-list wiki-chips' }, value.map((item, i) => h('li', { key: i, className: 'wiki-chip' }, String(item))))
    : h('span', null, String(value));
}

/** Frontmatter as a compact two-column grid. A `title` field that repeats the page title is not a property. */
function Properties(props: { readonly fields: readonly PageField[]; readonly title: string }): ReactElement | null {
  const fields = props.fields.filter((field) => !(field.name.toLowerCase() === 'title' && typeof field.value === 'string' && sameText(field.value, props.title)));
  const [all, setAll] = useState(false);
  if (fields.length === 0) return null;
  const shown = all ? fields : fields.slice(0, PROPERTIES_SHOWN);
  return h(
    'section',
    { className: 'wiki-fields', 'aria-label': 'Properties' },
    h(
      'dl',
      { className: 'wiki-properties' },
      shown.map((field) =>
        h('div', { key: field.name, className: 'wiki-prop', 'data-field-name': field.name }, h('dt', null, field.name), h('dd', null, h(FieldValue, { field }))),
      ),
    ),
    fields.length > PROPERTIES_SHOWN
      ? h('button', { type: 'button', className: 'wiki-text-button', 'aria-expanded': all, onClick: () => setAll(!all) }, all ? 'Show fewer properties' : `Show all ${fields.length} properties`)
      : null,
  );
}

/** Size and the full provenance, one click away. */
function PageDetails(props: { readonly page: Page }): ReactElement {
  const { page } = props;
  return h(
    'details',
    { className: 'wiki-details' },
    h('summary', null, 'Page details'),
    h(Properties, { fields: page.fields, title: page.title }),
    h(
      'dl',
      { className: 'wiki-provenance', 'aria-label': 'Provenance' },
      h('div', { className: 'wiki-row', 'data-field': 'repository' }, h('dt', null, 'Repository'), h('dd', null, namespaceLabel(page.key.namespace))),
      h('div', { className: 'wiki-row', 'data-field': 'path' }, h('dt', null, 'Path'), h('dd', null, h('code', null, page.key.path))),
      h('div', { className: 'wiki-row', 'data-field': 'commit' }, h('dt', null, 'Commit'), h('dd', null, h('code', { title: page.commit }, shortCommit(page.commit)))),
      h('div', { className: 'wiki-row', 'data-field': 'size' }, h('dt', null, 'Size'), h('dd', null, `${page.byteLength} bytes`)),
    ),
  );
}

function PageHeader(props: { readonly ctx: ViewCtx; readonly page: Page }): ReactElement {
  const { ctx, page } = props;
  const folder = folderParts(page.key.path).join(' / ');
  return h(
    'header',
    { className: 'wiki-page-header' },
    h('h1', { className: 'wiki-page-title', tabIndex: -1 }, page.title),
    h(
      'p',
      { className: 'wiki-meta' },
      h(
        'button',
        { type: 'button', className: 'wiki-ns wiki-meta-repo', 'data-namespace': page.key.namespace, title: `Browse ${namespaceLabel(page.key.namespace)} topics`, onClick: () => ctx.openTopics(page.key.namespace) },
        namespaceLabel(page.key.namespace),
      ),
      folder === '' ? null : h('code', { className: 'wiki-meta-folder' }, folder),
      h('span', { className: 'wiki-meta-commit' }, 'Commit ', h('code', { title: page.commit }, page.commit.slice(0, 7))),
    ),
    h(PageDetails, { page }),
  );
}

function Content(props: { readonly ctx: ViewCtx; readonly page: Page; readonly headings: DocumentHeadings | null }): ReactElement {
  const { content } = props.page;
  if (content.state === 'parsed') {
    const headings = props.headings ?? documentHeadings(content.ast, props.page.title);
    if (content.ast.children.every((block) => block === headings.skipped)) {
      return h('div', { className: 'wiki-content wiki-parsed', 'data-content': 'parsed' },
        h(Notice, { tone: 'neutral', variant: 'empty', title: 'This page has no body text', live: 'off',
          actions: [{ label: 'Browse topics', onAction: () => props.ctx.openTopics(props.page.key.namespace) }] },
        'Page details and any links are still available.'));
    }
    return renderDocument(content.ast, props.ctx, headings);
  }
  return h(
    'div',
    { className: 'wiki-content wiki-raw', 'data-content': 'raw', 'data-raw-reason': content.reason },
    h(
      Notice,
      { tone: 'info', title: 'Shown as plain text', live: 'off', className: 'wiki-raw-note' },
      RAW_EXPLANATIONS[content.reason],
      h('span', { className: 'wiki-raw-reason' }, content.reason),
    ),
    h('pre', { className: 'wiki-raw-text' }, content.text),
  );
}

function LoadingPage(props: { readonly title: string | undefined }): ReactElement {
  return h(
    'div',
    { className: 'wiki-page-loading', 'aria-busy': 'true' },
    props.title === undefined ? h(Skeleton, { shape: 'title' }) : h('h1', { className: 'wiki-page-title', tabIndex: -1, 'data-provisional': 'true' }, props.title),
    h(Skeleton, { shape: 'line', className: 'wiki-skeleton-meta' }),
    h(Skeleton, { shape: 'line', lines: 4 }),
    h(Skeleton, { shape: 'line', lines: 3 }),
    h('p', { className: 'wiki-loading wiki-sr-only', role: 'status', 'data-state': 'loading' }, 'Loading page…'),
  );
}

/** A page that cannot be shown: not in this repository, or the Wiki could not answer. */
function PageProblem(props: { readonly ctx: ViewCtx; readonly pageKey: PageKey; readonly error: WikiError; readonly retry: () => void }): ReactElement {
  const { ctx, pageKey, error } = props;
  const actions = recoveryActions(ctx, error, { retry: props.retry, searchFor: pageName(pageKey.path) });
  if (error.code !== 'not-found') return h(ErrorNotice, { error, what: 'this page', actions });
  const text = describeError(error);
  return h(
    Notice,
    {
      tone: 'warning',
      title: `This page isn’t in ${namespaceLabel(pageKey.namespace)}`,
      live: 'assertive',
      actions,
      data: { 'data-state': 'error', 'data-code': error.code, 'data-reason': error.reason },
    },
    h('p', { className: 'wiki-notice-detail' }, `${text.detail} It may have been renamed or removed.`),
    error.message === '' ? null : h('p', { className: 'wiki-notice-message' }, error.message),
    h('p', { className: 'wiki-notice-code' }, `${pageKey.path} · ${error.code}`),
  );
}

function ReaderTools(props: {
  readonly ctx: ViewCtx;
  readonly page: Page;
  readonly backlinks: Resource<BacklinkResult>;
  readonly outline: boolean;
  readonly scope: RefObject<HTMLElement | null>;
  readonly jump: (selector: string, button: HTMLElement) => void;
}): ReactElement {
  const { ctx, page, backlinks, scope } = props;
  const id = useId();
  const origin = pageDestination(page.key);
  const lookup = origin !== null && origin.length <= 512 ? ctx.findWork : null;
  const [graph, setGraph] = useState<GraphState | null>(() => ctx.place.graph ?? null);
  const [work, setWork] = useState(false);
  const graphButton = useRef<HTMLButtonElement | null>(null);
  const workButton = useRef<HTMLButtonElement | null>(null);
  const offset = useRef<number | null>(null);
  const panel = graph ? 'graph' : work ? 'work' : null;
  const changeGraph = (next: GraphState | null): void => {
    if (next === null) delete ctx.place.graph;
    else ctx.place.graph = { ...next, origin: offset.current ?? ctx.place.graph?.origin ?? 0 };
    setGraph(next);
  };
  const toggle = (next: 'graph' | 'work'): void => {
    const scroller = scope.current?.closest<HTMLElement>('.wiki-scroll');
    const closing = panel === next;
    offset.current ??= ctx.place.graph?.origin ?? scroller?.scrollTop ?? 0;
    changeGraph(!closing && next === 'graph' ? { filter: '', limit: GRAPH_BATCH } : null);
    setWork(!closing && next === 'work');
    if (closing) {
      (next === 'graph' ? graphButton : workButton).current?.focus({ preventScroll: true });
    }
  };
  useLayoutEffect(() => {
    // Back restores the selected node and the reading position itself.
    if (offset.current === null) return;
    if (panel === null) {
      const scroller = scope.current?.closest<HTMLElement>('.wiki-scroll');
      if (scroller) scroller.scrollTop = offset.current;
      offset.current = null;
      return;
    }
    const body = scope.current?.querySelector<HTMLElement>(panel === 'graph' ? '.wiki-graph' : '.wiki-work');
    body?.scrollIntoView?.({ block: 'start' });
    if (panel === 'graph') (body?.querySelector<HTMLElement>('input, .wiki-graph-node') ?? body)?.focus({ preventScroll: true });
  }, [panel, scope]);
  const jump = (label: string, selector: string): ReactElement =>
    h('button', { type: 'button', className: 'wiki-rail-jump', 'data-section': selector, onClick: (event) => props.jump(selector, event.currentTarget) }, label);
  return h(Fragment, null,
    h('nav', { className: 'wiki-reader-tools', 'aria-label': 'Page navigation' },
      h('button', { type: 'button', ref: graphButton, 'aria-expanded': graph !== null, 'aria-controls': graph ? id : undefined, onClick: () => toggle('graph') },
        h(Icon, { name: 'graph' }), 'Page graph'),
      props.outline ? jump('Contents', '.wiki-outline') : null,
      jump('Backlinks', '.wiki-backlinks'),
      jump('Links', '.wiki-outlinks'),
      lookup ? h('button', { type: 'button', ref: workButton, 'aria-expanded': work, 'aria-controls': work ? id : undefined, onClick: () => toggle('work') }, 'Find in Work') : null,
    ),
    graph ? h(PageGraph, { id, ctx, page, backlinks, state: graph, change: (next) => next === null ? toggle('graph') : changeGraph(next) }) : null,
    work && lookup && origin ? h(WorkPanel, { id, lookup, destination: origin, close: () => toggle('work') }) : null,
  );
}

function ReaderPage(props: { readonly ctx: ViewCtx; readonly pageKey: PageKey }): ReactElement {
  const { ctx, pageKey } = props;
  const page = useResource(pageResource(ctx.service, pageKey), ctx.cache);
  const backlinks = useResource(backlinksResource(ctx.service, pageKey), ctx.cache);
  const retryPage = useOutageToasts(ctx, page);
  const reload = (): void => { page.retry(); backlinks.retry(); };
  useIndexChange(ctx, [pageKey.namespace], reload);
  const scope = useRef<HTMLDivElement | null>(null);
  const rail = useRef<HTMLElement | null>(null);
  useLayoutEffect(() => {
    if (rail.current && ctx.place.railScroll) rail.current.scrollTop = ctx.place.railScroll;
  }, [ctx.place, page.value, backlinks.value]);
  const jump = (selector: string, button: HTMLElement): void => {
    const scroller = button.closest<HTMLElement>('.wiki-scroll');
    const section = scroller?.querySelector<HTMLElement>(selector);
    if (!section || !scroller) return;
    ctx.place.reading = { section: selector, offset: scroller.scrollTop };
    section.scrollIntoView?.({ block: 'start' });
    (section.querySelector<HTMLElement>('button') ?? section).focus({ preventScroll: true });
  };
  const resume = (): void => {
    const scroller = scope.current?.closest<HTMLElement>('.wiki-scroll');
    if (!scroller) return;
    const reading = ctx.place.reading;
    scroller.scrollTop = reading?.offset ?? 0;
    const button = reading && scope.current?.querySelector<HTMLElement>(`.wiki-rail-jump[data-section="${reading.section}"]`);
    (button ?? scope.current?.querySelector<HTMLElement>('.wiki-page-title'))?.focus({ preventScroll: true });
  };
  const value = page.value;
  const source = ctx.status?.rows.find((row) => row.namespace === pageKey.namespace)?.source;
  // When the Wiki is unreachable the page's own notice says so once; the rail does not repeat it.
  const quiet = page.error !== null && isOutage(page.error) && backlinks.error !== null && isOutage(backlinks.error);

  const headings = useMemo(() => (value !== undefined && value.content.state === 'parsed' ? documentHeadings(value.content.ast, value.title) : null), [value]);

  // Opening a page records it, so the sidebar's recent list and the history popover can name it.
  useEffect(() => {
    if (value !== undefined) ctx.session.visit(value.key, value.title);
  }, [ctx.session, value]);
  useEffect(() => {
    for (const entry of backlinks.value?.entries ?? []) ctx.session.rememberTitle(entry.source, entry.title);
  }, [ctx.session, backlinks.value]);

  // Content that replaces a skeleton rises in; a page that was already cached appears at once.
  const rise = useRef(false);
  if (page.status === 'loading') rise.current = true;

  let article: ReactElement;
  if (value !== undefined) {
    article = h(
      'div',
      { className: 'wiki-article-body', 'data-enter': rise.current ? 'rise' : undefined },
      h(PageHeader, { ctx, page: value }),
      h(IndexNote, { ctx, scope: [pageKey.namespace] }),
      source && value.commit !== source.commit && value.commit !== source.freshness.graph.indexedCommit && page.error === null
        ? h('div', { className: 'wiki-index-note', role: 'status' }, 'This page and the local repository are at different revisions.',
            h('button', { type: 'button', className: 'wiki-text-button', disabled: page.refreshing, onClick: reload }, page.refreshing ? 'Reloading…' : 'Reload page'))
        : null,
      h(ReaderTools, { ctx, page: value, backlinks, scope, jump, outline: (headings?.outline.length ?? 0) > 0 }),
      h(Content, { ctx, page: value, headings }),
    );
  } else if (page.status === 'error' && page.error !== null) {
    article = h('div', { className: 'wiki-article-body' }, h(PageProblem, { ctx, pageKey, error: page.error, retry: retryPage }));
  } else {
    article = h(LoadingPage, { title: ctx.session.titleOf(pageKey) });
  }

  return h(
    'article',
    { className: 'wiki-reader', 'aria-label': 'Reader', 'data-page': pageId(pageKey) },
    h(
      PreviewProvider,
      null,
      h(
        'div',
        { className: 'wiki-reader-layout' },
        h(
          'div',
          { className: 'wiki-article', ref: scope },
          // A refresh that failed keeps the page that loaded and says so above it.
          page.error !== null && value !== undefined
            ? h(ErrorNotice, { error: page.error, what: 'this page', variant: 'bar', tone: 'warning', actions: recoveryActions(ctx, page.error, { retry: retryPage }) })
            : null,
          article,
        ),
        h(
          'aside',
          { className: 'wiki-rail', 'aria-label': 'Page context', ref: rail, onScroll: (event) => { ctx.place.railScroll = event.currentTarget.scrollTop; } },
          value === undefined ? null : h('button', { type: 'button', className: 'wiki-text-button wiki-resume', onClick: resume }, 'Back to reading'),
          headings === null ? null : h(Outline, { items: headings.outline, scope }),
          h(BacklinksSection, { ctx, current: pageKey, backlinks, quiet }),
          value === undefined ? null : h(OutLinksSection, { ctx, links: value.outLinks }),
        ),
      ),
    ),
  );
}

/** One reader per page: keyed, so previews, the outline and expanded properties never carry over between pages. */
export function ReaderView(props: { readonly ctx: ViewCtx; readonly pageKey: PageKey }): ReactElement {
  return h(ReaderPage, { key: pageId(props.pageKey), ctx: props.ctx, pageKey: props.pageKey });
}
