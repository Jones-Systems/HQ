/**
 * Composition supplies project thumbnails, component symbols, flow summaries and linked references. Images load lazily.
 * The canvas adds the caption outside the image so a renderer never draws over its own capture.
 */
import { useCallback, useEffect, useSyncExternalStore } from 'react';
import { Skeleton } from '@hq/ui';
import type { DesignSectionProps } from '../../ui/contract.ts';
import type { CanvasItemRenderer } from '../../canvas/src/view/index.ts';
import { PROVENANCE_LABELS } from '../../canvas/src/inspector.ts';
import { COMPONENTS_PROVIDER_ID } from '../../components/src/review/canvas-provider.ts';
import { FLOWS_PROVIDER_ID } from '../../flows/src/canvas.ts';
import { captureKey, type CaptureValue, type FlowSummary, type Loaded, type LoadCache } from './canvas-load-cache.ts';
import { PROJECT_VERSIONS_PROVIDER_ID } from './project-versions.ts';
import { REFERENCES_PROVIDER_ID, type ReferenceCanvasProvider } from './reference-canvas-contract.ts';

function useLoaded<T>(cache: LoadCache<T>, key: string): Loaded<T> {
  useEffect(() => { cache.want(key); }, [cache, key]);
  const subscribe = useCallback((listener: () => void) => cache.subscribeKey?.(key, listener) ?? cache.subscribe(listener), [cache, key]);
  return useSyncExternalStore(subscribe, () => cache.peek(key), () => cache.peek(key));
}

function Placeholder({ text }: { text: string }) {
  return <div className="hq-canvas-placeholder"><span>{text}</span></div>;
}

/**
 * The capture inside its frame. The well is marked as preserved content and carries the shared capture surface, so
 * chrome themes, filters and blend modes never reach the pixels. A fallback is a labelled placeholder, never a blank.
 */
export function CaptureBody({ cache, entityId, revision, title, surface, imageLabel = 'Capture' }: {
  cache: LoadCache<CaptureValue>; entityId: string; revision: string; title: string; surface: DesignSectionProps['surface'];
  imageLabel?: 'Capture' | 'Reference image';
}) {
  const loaded = useLoaded(cache, captureKey(entityId, revision));
  if (loaded.status === 'loading') return <div className="hq-canvas-skeleton" aria-busy="true"><Skeleton shape="block" /></div>;
  if (loaded.status === 'failed') return <Placeholder text={`${imageLabel} unavailable`} />;
  if (loaded.value === null) return <Placeholder text="No capture yet" />;
  const props = surface('capture');
  return <div {...props} className="hq-canvas-capture" data-hq-content="captured" role="img" aria-label={`${imageLabel} of ${title}`}
    style={{ ...props.style, backgroundColor: 'var(--hq-artwork-matte)' }}>
    <img src={loaded.value.url} alt="" draggable={false} decoding="async" />
  </div>;
}

function FlowBody({ cache, entityId, kind }: { cache: LoadCache<FlowSummary>; entityId: string; kind: string }) {
  const loaded = useLoaded(cache, entityId);
  const label = kind === 'flow-player' ? 'Prototype' : 'Flow map';
  if (loaded.status === 'loading') return <div className="hq-canvas-skeleton" aria-busy="true"><Skeleton shape="block" /></div>;
  if (loaded.status === 'failed') return <Placeholder text={`${label} unavailable`} />;
  const { title, steps } = loaded.value;
  return <div className="hq-canvas-summary"><strong>{title}</strong><span>{label} · {steps} {steps === 1 ? 'step' : 'steps'}</span></div>;
}

// Keep the symbol independent of text size. The frame owns the name and decides when a caption fits.
const componentRenderer: CanvasItemRenderer = ({ kind, intrinsicSize, provenance }) => {
  if (kind !== 'component-variant' && kind !== 'motion-study') return null;
  const variant = kind === 'component-variant';
  return {
    body: <svg className="hq-canvas-component-mark" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" focusable="false">
      {variant
        ? <path d="M12 0 17 5 12 10 7 5ZM5 7 10 12 5 17 0 12ZM19 7 24 12 19 17 14 12ZM12 14 17 19 12 24 7 19Z" />
        : <><path d="M15 4 23 12 15 20 7 12Z" /><path d="M4 7h4M1 12h3M4 17h4" stroke="currentColor" strokeWidth="2" strokeLinecap="round" /></>}
    </svg>,
    meta: `${variant ? 'Component variant' : 'Motion study'} · ${intrinsicSize.width}×${intrinsicSize.height} · ${PROVENANCE_LABELS[provenance]}`,
  };
};

interface ReferenceRenderer {
  readonly provider: ReferenceCanvasProvider;
  readonly images: LoadCache<CaptureValue>;
}

function referenceRenderer({ provider, images }: ReferenceRenderer, surface: DesignSectionProps['surface']): CanvasItemRenderer {
  return ({ ref }) => {
    const card = provider.describe(ref);
    if (!card) return <Placeholder text="Reference unavailable" />;
    const { face, title, meta } = card;
    if (face.kind === 'unavailable') return { body: <Placeholder text={face.reason} />, meta };
    if (face.kind === 'bookmark') {
      const line = { overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' } as const;
      return { body: <div className="hq-canvas-summary" title={face.address}>
        <strong style={line}>{face.host}</strong>
        <span style={line}>{face.address.slice(face.host.length) || 'Link only'}</span>
      </div>, meta };
    }
    return { body: <CaptureBody cache={images} entityId={ref.entityId} revision={ref.revision} title={title}
      imageLabel="Reference image" surface={surface} />, meta };
  };
}

/** Renderers keyed by provider id. A provider without one shows the canvas's labelled placeholder. */
export function createCanvasRenderers(options: {
  readonly captures: LoadCache<CaptureValue>;
  readonly flows: LoadCache<FlowSummary>;
  readonly references?: ReferenceRenderer;
  readonly surface: DesignSectionProps['surface'];
}): Readonly<Record<string, CanvasItemRenderer>> {
  const { captures, flows, references, surface } = options;
  return {
    ...(references ? { [REFERENCES_PROVIDER_ID]: referenceRenderer(references, surface) } : {}),
    [COMPONENTS_PROVIDER_ID]: componentRenderer,
    [PROJECT_VERSIONS_PROVIDER_ID]: (descriptor) => ({
      body: <CaptureBody cache={captures} entityId={descriptor.ref.entityId} revision={descriptor.ref.revision} title={descriptor.title} surface={surface} />,
      meta: `${descriptor.intrinsicSize.width}×${descriptor.intrinsicSize.height} · ${PROVENANCE_LABELS[descriptor.provenance]}`,
    }),
    [FLOWS_PROVIDER_ID]: (descriptor) => ({
      body: <FlowBody cache={flows} entityId={descriptor.ref.entityId} kind={descriptor.kind} />,
      meta: PROVENANCE_LABELS[descriptor.provenance],
    }),
  };
}
