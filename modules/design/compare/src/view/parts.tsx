/** Pieces the side-by-side panels and the swipe stage share. */
import { Button, InlineNotice, Popover, Skeleton, type ButtonProps } from '@hq/ui';
import { useCallback, useId, useLayoutEffect, useState, type ReactNode, type RefCallback } from 'react';
import type { OverlayFrame, PreviewQualification, PreviewSession, ScrollPosition, SyntheticBlock, VersionSummary, Viewport, ViewSummary } from '../contract.ts';
import type { PanelRuntime } from '../controller.ts';
import { fitScale, stageScale } from '../geometry.ts';
import { captureOriginLabel } from '../labels.ts';
import { matchesPin, type Panel } from '../model.ts';

export const chain = (...names: ReadonlyArray<string | false | null | undefined>): string => names.filter(Boolean).join(' ');

/** The reason an action is unavailable, shown on hover and keyboard focus and read through `aria-describedby`. */
export function Reason({ id, children }: { readonly id: string; readonly children: ReactNode }) {
  return <span id={id} role="tooltip" className="cmp-reason hq-enter-fade">{children}</span>;
}

/** Keep the slider description mounted when the short layout moves the instructions into a popover. */
export function PairHint({ id, label, children }: { readonly id: string; readonly label: string; readonly children: ReactNode }) {
  return <>
    <p className="cmp-swipe-hint" id={id}>{children}</p>
    <Popover label={label} placement="top-end" trigger={
      <Button size="sm" className="cmp-tips" aria-label={label}>Tips</Button>
    }>{children}</Popover>
  </>;
}

export interface ActionButtonProps extends Omit<ButtonProps, 'onClick' | 'disabled' | 'aria-disabled' | 'aria-describedby'> {
  /** Why the action can't run now, or null when it can. An unavailable action stays visible and focusable. */
  readonly reason: string | null;
  readonly onAction: () => void;
}

/** A button that is never silently disabled: `aria-disabled` keeps it focusable, and every activation path is guarded. */
export function ActionButton({ reason, onAction, className, children, ...rest }: ActionButtonProps) {
  const id = useId();
  return <span className="cmp-action">
    <Button {...rest} className={chain('cmp-btn', className)} aria-disabled={reason !== null ? true : undefined}
      aria-describedby={reason !== null ? id : undefined} onClick={() => { if (reason === null) onAction(); }}>{children}</Button>
    {reason !== null && <Reason id={id}>{reason}</Reason>}
  </span>;
}

export function Chevron({ open }: { readonly open: boolean }) {
  return <svg className="cmp-chevron" width="12" height="12" viewBox="0 0 16 16" aria-hidden="true" fill="none" stroke="currentColor"
    strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" data-open={open}><path d="m4 6 4 4 4-4" /></svg>;
}

export function SourceTag({ panel, runtime, qualification }: {
  readonly panel: Panel;
  readonly runtime: PanelRuntime | undefined;
  readonly qualification?: PreviewQualification;
}) {
  if (panel.source.kind === 'live-preview') {
    const live = runtime?.qualification ?? qualification;
    if (live === 'labelled-fake') return <span className="cmp-chip cmp-chip-fake">Fake preview</span>;
    return <span className="cmp-chip">{runtime?.status === 'unavailable' ? 'Preview unavailable' : 'Live preview'}</span>;
  }
  const capture = runtime?.capture;
  if (!capture) return <span className="cmp-chip">Static capture</span>;
  return <span className="cmp-chip cmp-origin" data-capture-origin={capture.fixture ? 'sample' : capture.origin}>
    {captureOriginLabel(capture)}
  </span>;
}

/** The menu includes capture origin. The selected title has its own adjacent provenance label. */
export function labelVersions(versions: readonly VersionSummary[], views: readonly ViewSummary[] = []) {
  const names = new Map(views.map((view) => [view.viewId, view.name]));
  const counts = new Map<string, number>();
  for (const { label } of versions) counts.set(label, (counts.get(label) ?? 0) + 1);
  const labels = versions.map(({ label, viewId, createdAt, ordinal }) => {
    const name = names.get(viewId);
    if (ordinal !== undefined) {
      return `${name && name !== label ? `${name} · ` : ''}v${ordinal} · ${label}`;
    }
    if (counts.get(label) === 1) return label;
    return name ? `${name} · ${label}` : `${label} (${createdAt.slice(0, 10)})`;
  });
  counts.clear();
  for (const label of labels) counts.set(label, (counts.get(label) ?? 0) + 1);
  return versions.map((version, i) => {
    const title = labels[i]!;
    const shortLabel = counts.get(title) === 1 ? title : `${title} · ${version.versionId}`;
    const origin = version.ordinal !== undefined && version.captures.length === 1
      ? captureOriginLabel(version.captures[0]!) : null;
    return { ...version, shortLabel, origin, label: origin ? `${shortLabel} · ${origin}` : shortLabel };
  });
}

export function flattenVersions(byView: ReadonlyMap<string, readonly VersionSummary[]>): readonly VersionSummary[] {
  const seen = new Set<string>();
  const all: VersionSummary[] = [];
  for (const list of byView.values()) {
    for (const version of list) {
      if (seen.has(version.versionId)) continue;
      seen.add(version.versionId);
      all.push(version);
    }
  }
  return all;
}

export function VersionSelect({ panel, runtime, choices, onSelect, className, label = 'Version' }: {
  readonly panel: Panel;
  readonly runtime: PanelRuntime | undefined;
  readonly choices: readonly (VersionSummary & { readonly shortLabel?: string })[];
  readonly onSelect: (versionId: string) => void;
  readonly className?: string;
  readonly label?: string;
}) {
  const known = choices.find((item) => item.versionId === panel.source.versionId);
  const staticMode = panel.source.kind === 'static-capture';
  const title = known?.label ?? runtime?.version?.label ?? 'Unavailable version';
  return <label className={chain('cmp-version', className)}>
    <span className="cmp-version-title" aria-hidden="true">{known?.shortLabel ?? title}</span>
    <Chevron open={false} />
    <select aria-label={label} title={title.endsWith(panel.source.versionId) ? title : `${title} · ${panel.source.versionId}`}
      value={panel.source.versionId} onChange={(event) => onSelect(event.target.value)}>
      {!known && <option value={panel.source.versionId}>{runtime?.version?.label ?? 'Unavailable version'}</option>}
      {choices.map((item) => {
        const noCapture = staticMode && item.captures.length === 0;
        return <option key={item.versionId} value={item.versionId} disabled={noCapture}>
          {item.label}{noCapture ? ' (no capture)' : ''}
        </option>;
      })}
    </select>
  </label>;
}

export function Synthetic({ blocks }: { readonly blocks: readonly SyntheticBlock[] }) {
  return <>{blocks.map((block, i) => <div key={i} className="cmp-block" style={{
    left: block.x, top: block.y, width: block.width, height: block.height, background: block.fill,
  }}>{block.text}</div>)}</>;
}

/** Read before the old node leaves, even when a swap beats the browser's scroll event. */
export function localScroll(remember: boolean, initial?: ScrollPosition): RefCallback<HTMLDivElement> {
  let { x, y } = initial ?? { x: 0, y: 0 };
  return (node) => {
    if (!node) return;
    node.scrollLeft = x;
    node.scrollTop = y;
    if (!remember) return;
    // A larger stage can clamp one axis. Keep the requested offset until the reader moves it.
    const left = node.scrollLeft;
    const top = node.scrollTop;
    return () => {
      if (node.scrollLeft !== left) x = node.scrollLeft;
      if (node.scrollTop !== top) y = node.scrollTop;
    };
  };
}

/** Measure the stage after its controls wrap. Fit the viewport, leaving longer pages scrollable inside it. */
export function useStageScale(viewport: Viewport, panelWidth: number, actualSize: boolean, panRef?: RefCallback<HTMLDivElement>) {
  const [element, setElement] = useState<HTMLDivElement | null>(null);
  const [size, setSize] = useState<{ width: number; height: number } | null>(null);
  const stage = useCallback((node: HTMLDivElement | null) => {
    setElement(node);
    const detach = panRef?.(node);
    if (typeof detach === 'function') return () => { detach(); setElement(null); };
  }, [panRef]);
  useLayoutEffect(() => {
    if (element === null) return;
    const measure = (contentWidth: number, contentHeight: number) => {
      // The scroller adds a one-pixel border on each side of the device viewport.
      const width = contentWidth - 2;
      const height = contentHeight - 2;
      if (width > 0 && height > 0) {
        setSize((previous) => previous?.width === width && previous.height === height ? previous : { width, height });
      }
    };
    // A swap or peek mounts a fresh stage and transfers focus before the first observer delivery.
    const style = getComputedStyle(element);
    const padding = (value: string) => Number.parseFloat(value) || 0;
    measure(element.clientWidth - padding(style.paddingLeft) - padding(style.paddingRight),
      element.clientHeight - padding(style.paddingTop) - padding(style.paddingBottom));
    if (typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(([entry]) => {
      if (entry) measure(entry.contentRect.width, entry.contentRect.height);
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, [element]);
  const scale = actualSize ? 1 : size === null ? fitScale(panelWidth, viewport) : stageScale(viewport, size);
  return { stage, scale };
}

/** The exact frame an overlay slot is handed: source CSS pixels plus the fit scale. Null until the panel has content. */
export function buildFrame(panel: Panel, runtime: PanelRuntime | undefined, scale: number): OverlayFrame | null {
  if (runtime?.status !== 'ready' || runtime.version?.versionId !== panel.source.versionId) return null;
  const capture = runtime.capture;
  if (panel.source.kind === 'static-capture' && (!capture || !matchesPin(panel, capture))) return null;
  const size = runtime.imageSize;
  // Legacy records only need a local drawing box. This fallback never becomes a document measurement.
  const content = runtime.contentSize ?? (size && {
    width: size.width + (capture?.scroll?.x ?? 0), height: size.height + (capture?.scroll?.y ?? 0),
  });
  if (!content) return null;
  return {
    panelId: panel.id, versionId: panel.source.versionId, sourceKind: panel.source.kind,
    route: panel.source.kind === 'live-preview' ? panel.source.route : (runtime.capture?.route ?? runtime.version.route),
    state: panel.source.kind === 'live-preview' ? panel.source.state : (runtime.capture?.state ?? runtime.version.state),
    viewport: panel.viewport, scroll: capture?.scroll ?? panel.scroll, contentSize: content, scale,
    captureDigest: panel.source.kind === 'static-capture' ? panel.source.captureDigest : null,
    ...(capture?.scroll ? { imageOrigin: capture.scroll } : {}),
    ...(capture?.capturedAt ? { capturedAt: capture.capturedAt } : {}),
  };
}

/** What a ready panel draws inside the scaled source frame: its capture, a labelled fake preview or a hosted surface. */
export function Surface({ panel, runtime, frame, renderHostSurface, label }: {
  readonly panel: Panel;
  readonly runtime: PanelRuntime;
  readonly frame: OverlayFrame;
  readonly renderHostSurface?: (session: PreviewSession, frame: OverlayFrame) => ReactNode;
  readonly label: string;
}) {
  const content = runtime.imageSize ?? frame.contentSize;
  if (panel.source.kind === 'static-capture' && runtime.imageSrc != null) {
    return <img className="cmp-capture" src={runtime.imageSrc} width={content.width} height={content.height} style={content}
      alt={`Static capture of ${label}`} draggable={false} />;
  }
  if (runtime.session == null) return null;
  const session = runtime.session;
  return session.surface.kind === 'synthetic' ? <Synthetic blocks={session.surface.blocks} />
    : renderHostSurface?.(session, frame) ?? <p className="cmp-message">Hosted preview surface requires root integration.</p>;
}

/** A panel that has no capture to draw yet: a skeleton while it loads, an in-place notice when it can't. */
export function PendingStage({ runtime, panel, width, height, label }: {
  readonly runtime: PanelRuntime | undefined;
  readonly panel: Panel;
  readonly width: number;
  readonly height: number;
  readonly label: string;
}) {
  const status = runtime?.status ?? 'loading';
  if (status === 'loading') {
    return <div className="cmp-scroller cmp-pending" aria-busy="true" style={{ width, height }}>
      <Skeleton shape="block" width="100%" height="100%" />
      <span className="cmp-pending-label" role="status">{panel.source.kind === 'live-preview' ? 'Loading preview…' : 'Loading capture…'}</span>
    </div>;
  }
  const failed = status === 'failed';
  return <InlineNotice tone={failed ? 'danger' : status === 'stale' ? 'warning' : 'info'} className="cmp-pending-notice"
    title={failed ? `Can't show ${label}` : status === 'stale' ? 'Preview is out of date' : 'Not available here'}
    live={failed ? undefined : 'off'}>
    {runtime?.error ?? 'Nothing to show yet.'}
  </InlineNotice>;
}
