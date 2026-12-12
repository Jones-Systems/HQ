import { createElement as h, useState, type CSSProperties } from 'react';
import type { PreviewRef } from '../contract.ts';
import type { Priority, ThumbnailLoader } from '../loader.ts';
import { useThumbnail } from './hooks.ts';
import { useProjectsUi } from './ui.ts';

export interface CaptureFrameProps {
  readonly loader: ThumbnailLoader;
  readonly preview: PreviewRef | undefined;
  readonly priority: Priority;
  /** False until the grid is measured, so a provisional first layout requests nothing. */
  readonly live?: boolean;
  /** Keep every capture visible by default, including tall phone screens. */
  readonly fit?: 'cover' | 'contain';
  readonly empty?: string;
}

export function previewRatio(preview: PreviewRef | undefined) {
  return preview?.w && preview.h ? preview.w / preview.h : undefined;
}

/**
 * A capture's frame. While the image loads the frame shows a placeholder; when it arrives it replaces the placeholder
 * as a cut. Neither the image nor anything around it gets a filter, blend mode, opacity or animation.
 */
export function CaptureFrame({ loader, preview, priority, live = true, fit = 'contain', empty = 'No preview' }: CaptureFrameProps) {
  const ui = useProjectsUi();
  const state = useThumbnail(loader, live ? preview : undefined, priority);
  const [failed, setFailed] = useState<string | null>(null);
  const [intrinsic, setIntrinsic] = useState<PreviewRef | null>(null);
  const size = intrinsic && intrinsic.digest === preview?.digest ? intrinsic : preview;
  const ratio = previewRatio(size);
  const style = ratio ? { '--hqp-ratio': ratio, '--hqp-raster-width': `${size?.w}px` } as CSSProperties : undefined;
  if (!preview || state.status === 'error' || failed === preview.digest) {
    return h('span', { className: 'hqp-frame hqp-frame-empty', 'data-digest': preview?.digest },
      h('svg', { width: 32, height: 32, viewBox: '0 0 32 32', 'aria-hidden': true, focusable: false, fill: 'none', stroke: 'currentColor', strokeWidth: 1.5, strokeLinecap: 'round', strokeLinejoin: 'round' },
        h('path', { d: 'M7 22H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v1' }),
        h('rect', { x: 9, y: 10, width: 20, height: 18, rx: 3 }),
        h('path', { d: 'm10 24 5-5 4 4 4-4 5 5' }), h('circle', { cx: 22.5, cy: 15.5, r: 1.5 })),
      h('span', { className: 'hqp-frame-note' }, preview ? 'Preview unavailable' : empty));
  }
  if (state.status === 'ready') {
    // Fit the invariant artwork matte to the raster. The surrounding mount belongs to the chrome.
    return h('span', { className: `hqp-frame hqp-frame-${fit}`, 'data-digest': preview.digest, style },
      h('span', { className: 'hqp-reveal', 'data-hq-content': 'captured',
        style: fit === 'contain' && ratio ? { width: `min(100%, ${ratio * 100}cqh)`, height: `min(100%, ${100 / ratio}cqw)` } : undefined },
        h('img', { key: preview.digest, className: 'hqp-thumb', src: state.value, alt: '', decoding: 'async', draggable: false,
          onLoad: (event: { currentTarget: HTMLImageElement }) => {
            const { naturalWidth, naturalHeight } = event.currentTarget;
            if (naturalWidth && naturalHeight && (naturalWidth !== size?.w || naturalHeight !== size?.h)) {
              setIntrinsic({ ...preview, w: naturalWidth, h: naturalHeight });
            }
          },
          onError: () => setFailed(preview.digest),
          ...(size?.w && size.h ? { width: size.w, height: size.h } : {}) })));
  }
  return h('span', { className: 'hqp-frame hqp-frame-pending', 'aria-hidden': true, 'data-digest': preview.digest, style },
    h(ui.Skeleton, { shape: 'block', className: 'hqp-skeleton' }));
}
