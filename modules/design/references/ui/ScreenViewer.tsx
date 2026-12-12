import { useEffect, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import { Button, Dialog, IconButton, PreservedContent } from '@hq/ui';
import type { ThumbnailPresentation } from './view-model.ts';

interface Props {
  readonly itemKey: string;
  readonly noun: 'reference' | 'screen';
  readonly title: string;
  readonly src: string | null;
  readonly pending?: boolean;
  readonly presentation?: ThumbnailPresentation;
  readonly placeholder: ReactNode;
  readonly position: number | null;
  readonly total: number;
  readonly previous?: (() => void) | null;
  readonly next?: (() => void) | null;
  readonly close: () => void;
  readonly headingAction?: ReactNode;
  readonly children: ReactNode;
}

/** Shared, keyboard-contained viewer for a library result or one ordered flow step. */
export function ScreenViewer({
  itemKey, noun, title, src, pending, presentation, placeholder, position, total, previous, next, close, headingAction, children,
}: Props) {
  const heading = useRef<HTMLHeadingElement>(null);
  const details = useRef<HTMLElement>(null);
  const imageScroll = useRef<HTMLDivElement>(null);
  const count = useRef<HTMLParagraphElement>(null);
  const [focusMode, setFocusMode] = useState(false);
  const [actualSize, setActualSize] = useState(false);
  const [failed, setFailed] = useState<string | null>(null);
  const hasImage = !!src && failed !== src;
  const closeLabel = noun === 'reference' ? 'Close reference details' : 'Close flow';
  const previousKey = useRef(itemKey);
  const inspectorKey = useRef(itemKey);
  useEffect(() => {
    // A hidden inspector has no scroll box. Reset once it is visible on the new item.
    if (!focusMode && inspectorKey.current !== itemKey) {
      if (details.current) details.current.scrollTop = 0;
      inspectorKey.current = itemKey;
    }
    if (previousKey.current === itemKey) return;
    previousKey.current = itemKey;
    // Neither an end-of-list disabled arrow nor a replaced step button should lose focus to the page.
    (focusMode ? count.current : heading.current)?.focus({ preventScroll: true });
  }, [itemKey, focusMode]);

  useEffect(() => {
    if (actualSize) imageScroll.current?.focus({ preventScroll: true });
  }, [actualSize]);

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
    if (event.target instanceof HTMLElement && event.target.closest('input, textarea, select, [contenteditable], [data-zoomed]')) return;
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
    event.preventDefault();
    (event.key === 'ArrowLeft' ? previous : next)?.();
  };

  const body = <div className="hq-refs-lightbox-body" data-focused={focusMode || undefined} onKeyDown={onKeyDown}>
    <div className="hq-refs-lightbox-stage">
      <div className="hq-refs-image-tools">
        <Button size="sm" variant="ghost" aria-pressed={focusMode} onClick={() => setFocusMode(!focusMode)}>
          {focusMode ? 'Show details' : 'Hide details'}
        </Button>
        {hasImage && <Button size="sm" variant="ghost" aria-pressed={actualSize} onClick={() => setActualSize(!actualSize)}>
          {actualSize ? 'Fit image' : 'Actual size'}
        </Button>}
        {focusMode && <IconButton size="sm" label={closeLabel} icon="×" onClick={close} />}
      </div>
      {src && hasImage
        ? <div className="hq-refs-stage">
          <PreservedContent kind="captured" recordedScheme="light" className="hq-refs-artwork">
            <div ref={imageScroll} className="hq-refs-image-scroll" key={itemKey} data-zoomed={actualSize || undefined}
              tabIndex={actualSize ? 0 : undefined} role={actualSize ? 'region' : undefined}
              aria-label={actualSize ? 'Full size image. Scroll or use arrow keys to pan.' : undefined}>
              <img className="hq-refs-detail-image" data-presentation={presentation} src={src} alt={title} onError={() => setFailed(src)} />
            </div>
          </PreservedContent>
        </div>
        : <div className="hq-refs-stage hq-refs-stage--empty" aria-busy={pending || undefined}>
          {pending ? <span role="status">Loading preview…</span> : failed && failed === src ? 'Preview unavailable' : placeholder}
        </div>}
      <div className="hq-refs-lightbox-nav">
        {position !== null && <Button size="sm" variant="secondary" aria-label={noun === 'reference' ? 'Previous reference' : 'Previous screen'} aria-keyshortcuts="ArrowLeft"
          disabled={!previous} onClick={previous ?? undefined}><span aria-hidden="true">‹</span> Previous</Button>}
        <p className="hq-refs-lightbox-count" role="status" ref={count} tabIndex={-1}>
          <span className={focusMode ? 'hq-refs-focus-title' : 'hq-sr-only'}>{title}, </span>
          {position !== null ? position + ' of ' + total : 'Outside current filters'}
        </p>
        {position !== null && <Button size="sm" variant="secondary" aria-label={noun === 'reference' ? 'Next reference' : 'Next screen'} aria-keyshortcuts="ArrowRight"
          disabled={!next} onClick={next ?? undefined}>Next <span aria-hidden="true">›</span></Button>}
      </div>
    </div>
    {/* Keep the inspector mounted so a round trip through Hide details retains its scroll and editor state. */}
    <aside ref={details} className="hq-refs-detail" hidden={focusMode}
      aria-label={focusMode ? undefined : noun === 'reference' ? 'Reference details' : 'Flow details'}>
      <div className="hq-refs-detail-head">
        <h3 ref={heading} tabIndex={-1}>{title}</h3>
        {headingAction}
        <IconButton size="sm" label={closeLabel} icon="×" onClick={close} />
      </div>
      {children}
    </aside>
  </div>;

  if (typeof document === 'undefined') return <div className="hq-refs-lightbox hq-refs-lightbox--inline">{body}</div>;
  return <div className="hq-refs-lightbox-root">
    <Dialog open onClose={close} title={title} className="hq-refs-lightbox" initialFocusRef={heading}>{body}</Dialog>
  </div>;
}
