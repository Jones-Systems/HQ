import { animateElement, InlineNotice } from '@hq/ui';
import { useId, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent, type Ref, type RefCallback, type RefObject } from 'react';
import type { ScrollPosition, VersionSummary } from '../contract.ts';
import type { PanelRuntime } from '../controller.ts';
import { ROLE_LABELS } from '../labels.ts';
import { describeViewport } from '../presets.ts';
import { Crossfade } from './Crossfade.tsx';
import type { PanelActions } from './ComparePanel.tsx';
import { buildFrame, chain, localScroll, PairHint, PendingStage, SourceTag, Surface, useStageScale, VersionSelect } from './parts.tsx';
import {
  clampSwipe, describeMismatch, NO_MATCH_REASON, SWIPE_DEFAULT, SWIPE_MAX, SWIPE_MIN, swipeClip, swipeKeyValue, swipeValueAt, swipeValueText,
  viewportsDiffer, type SwipePair, type ViewportMatchPlan,
} from './swipe.ts';

export interface SwipeDividerProps {
  /** Share of the width, from the left, that still shows the baseline: 0–100. */
  readonly value: number;
  readonly onChange: (value: number) => void;
  /** The element whose box the divider travels across; pointer positions are measured against it. */
  readonly trackRef: RefObject<HTMLElement | null>;
  /** Double-click or double-tap: the stage owns the eased move back to the middle. */
  readonly onRecentre: () => void;
  readonly describedBy?: string;
  readonly dividerRef?: Ref<HTMLDivElement>;
}

/** Keep the focus ring and the line at either endpoint visible without scrolling the workspace. */
function revealKnob(knob: HTMLElement | null) {
  const scroller = knob?.closest<HTMLElement>('.cmp-scroller');
  const stage = scroller?.closest<HTMLElement>('.cmp-stage');
  if (!knob || !scroller || !stage || !stage.clientWidth || !stage.clientHeight) return;
  const margin = 8;
  const delta = (start: number, end: number, origin: number, length: number) => {
    if (start - margin < origin) return start - margin - origin;
    if (end + margin > origin + length) return end + margin - origin - length;
    return 0;
  };
  // A wide document can also overflow its device viewport. Resolve that clip first.
  if (scroller.scrollWidth > scroller.clientWidth) {
    const box = knob.getBoundingClientRect();
    scroller.scrollLeft += delta(box.left, box.right, scroller.getBoundingClientRect().left + scroller.clientLeft, scroller.clientWidth);
  }
  const box = knob.getBoundingClientRect();
  const bounds = stage.getBoundingClientRect();
  stage.scrollLeft += delta(box.left, box.right, bounds.left + stage.clientLeft, stage.clientWidth);
  stage.scrollTop += delta(box.top, box.bottom, bounds.top + stage.clientTop, stage.clientHeight);
}

/**
 * The swipe divider as a slider. Arrow keys move it 1% (Shift 10%), Home and End go to the ends, and a pointer or a
 * finger drags it with pointer capture. It sits in a zero-height sticky rail so it stays in view while the capture scrolls.
 */
export function SwipeDivider({ value, onChange, trackRef, onRecentre, describedBy, dividerRef }: SwipeDividerProps) {
  const [dragging, setDragging] = useState(false);
  const active = useRef(false);
  const knob = useRef<HTMLSpanElement>(null);
  const pendingReveal = useRef(false);
  useLayoutEffect(() => {
    if (pendingReveal.current) revealKnob(knob.current);
    pendingReveal.current = false;
  }, [value]);

  const move = (clientX: number) => {
    const box = trackRef.current?.getBoundingClientRect();
    if (box !== undefined) onChange(swipeValueAt(clientX, box));
  };
  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.altKey || event.ctrlKey || event.metaKey) return;
    const next = swipeKeyValue(value, event.key, event.shiftKey);
    if (next === null) return;
    event.preventDefault();
    event.stopPropagation();
    if (event.currentTarget === event.currentTarget.ownerDocument.activeElement) {
      if (next === value) revealKnob(knob.current);
      else pendingReveal.current = true;
    }
    onChange(next);
  };
  const onPointerDown = (event: PointerEvent<HTMLDivElement>) => {
    if (event.button !== 0) return;
    event.currentTarget.setPointerCapture?.(event.pointerId);
    event.currentTarget.focus({ preventScroll: true });
    active.current = true;
    setDragging(true);
    move(event.clientX);
  };
  const onPointerMove = (event: PointerEvent<HTMLDivElement>) => { if (active.current) move(event.clientX); };
  const end = () => { active.current = false; setDragging(false); };

  return <div className="cmp-swipe-rail">
    <div ref={dividerRef} className={chain('cmp-swipe-divider', dragging && 'is-dragging')} role="slider" tabIndex={0}
      aria-orientation="horizontal" aria-label="Swipe divider between baseline and candidate" aria-describedby={describedBy}
      aria-valuemin={SWIPE_MIN} aria-valuemax={SWIPE_MAX} aria-valuenow={Math.round(clampSwipe(value))} aria-valuetext={swipeValueText(value)}
      style={{ left: `${clampSwipe(value)}%`, '--cmp-swipe-x': `${clampSwipe(value)}cqi` } as CSSProperties}
      onKeyDown={onKeyDown} onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={end} onPointerCancel={end}
      onLostPointerCapture={end} onDoubleClick={onRecentre}>
      <span ref={knob} className="cmp-swipe-knob" aria-hidden="true">
        <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
          <path d="m6 4-4 4 4 4M10 4l4 4-4 4" />
        </svg>
      </span>
    </div>
  </div>;
}

export interface SwipeStageProps {
  readonly pair: SwipePair;
  readonly baselineRuntime: PanelRuntime | undefined;
  readonly candidateRuntime: PanelRuntime | undefined;
  readonly baselineChoices: readonly VersionSummary[];
  readonly candidateChoices: readonly VersionSummary[];
  readonly baselineActions: PanelActions;
  readonly candidateActions: PanelActions;
  readonly value: number;
  readonly onChange: (value: number) => void;
  /** How to bring the two viewports together, or null when neither panel can take the other's. */
  readonly matchPlan: ViewportMatchPlan | null;
  readonly onMatch: () => void;
  /** Fallback width until the stage is measured. */
  readonly availableWidth?: number | null;
  readonly actualSize?: boolean;
  readonly panRef?: RefCallback<HTMLDivElement>;
  /** When blending from Before / after, start at the selected panel's document position. */
  readonly documentStart?: ScrollPosition;
  /** Provided only for an explicitly enabled crossfade. A new choice immediately exits the preview. */
  readonly onEndCrossfade?: () => void;
}

/**
 * The two sources share one scale and scroll position. Swipe clips the candidate to the right of the divider.
 * Only a user-requested crossfade mounts the blend controls and replaces the clip with a derived preview.
 */
export function SwipeStage({
  pair, baselineRuntime, candidateRuntime, baselineChoices, candidateChoices, baselineActions, candidateActions,
  value, onChange, matchPlan, onMatch, availableWidth, actualSize = false, panRef, documentStart, onEndCrossfade,
}: SwipeStageProps) {
  const { baseline, candidate } = pair;
  const trackRef = useRef<HTMLDivElement>(null);
  const dividerRef = useRef<HTMLDivElement>(null);
  const layerRef = useRef<HTMLDivElement>(null);
  const hintId = useId();
  const differ = viewportsDiffer(pair);
  const viewport = baseline.viewport;
  const crossfade = onEndCrossfade !== undefined;
  const { stage, scale } = useStageScale(viewport, availableWidth ?? Math.max(baseline.width, candidate.width), actualSize, panRef);
  const scrollRef = useMemo(() => localScroll(actualSize, actualSize ? documentStart : undefined), [actualSize, panRef, documentStart]);
  const frameWidth = viewport.w * scale;
  const frameHeight = viewport.h * scale;
  const baselineLabel = baselineRuntime?.version?.label ?? 'Unresolved version';
  const candidateLabel = candidateRuntime?.version?.label ?? 'Unresolved version';

  // An unfinished recentre would override the next key's mask and the knob measurement.
  const recentring = useRef<(Animation | null)[]>([]);
  const stopRecentre = () => {
    for (const animation of recentring.current) animation?.cancel();
    recentring.current.length = 0;
  };
  useLayoutEffect(() => stopRecentre, [crossfade, panRef]);
  const moveDivider = (next: number) => {
    stopRecentre();
    onChange(next);
  };
  const recentre = () => {
    const from = clampSwipe(value);
    moveDivider(SWIPE_DEFAULT);
    const motion = { duration: 'slow', easing: 'standard' } as const;
    if (dividerRef.current) recentring.current.push(animateElement(dividerRef.current, [{ left: `${from}%` }, { left: `${SWIPE_DEFAULT}%` }], motion));
    if (layerRef.current) recentring.current.push(animateElement(layerRef.current, [{ clipPath: swipeClip(from) }, { clipPath: swipeClip(SWIPE_DEFAULT) }], motion));
  };

  const baselineFrame = buildFrame(baseline, baselineRuntime, scale);
  const candidateFrame = buildFrame(candidate, candidateRuntime, scale);

  let body;
  let swiping = false;
  if (differ) {
    body = <InlineNotice tone="warning" className="cmp-swipe-notice" title="These two use different viewports"
      live="off" actions={matchPlan === null ? [] : [{ label: 'Match viewports', onAction: onMatch }]}>
      {describeMismatch(pair)}{matchPlan === null ? ` ${NO_MATCH_REASON}` : ''}
    </InlineNotice>;
  } else if (baselineFrame !== null && candidateFrame !== null && baselineRuntime !== undefined && candidateRuntime !== undefined) {
    const left = baselineRuntime.imageSize ?? baselineFrame.contentSize;
    const right = candidateRuntime.imageSize ?? candidateFrame.contentSize;
    const maxWidth = Math.max(left.width, right.width);
    const maxHeight = Math.max(left.height, right.height);
    swiping = true;
    body = <div className="cmp-swipe-frame" style={{ width: frameWidth, '--cmp-swipe-h': `${frameHeight}px` } as CSSProperties}>
      <div className="cmp-scroller" ref={scrollRef} tabIndex={0} aria-label={`${baselineLabel} and ${candidateLabel} content`}
        style={{ width: frameWidth }}>
        <div className="cmp-sizer" ref={trackRef} style={{ width: maxWidth * scale, height: maxHeight * scale }}>
          {!crossfade && <SwipeDivider value={value} onChange={moveDivider} trackRef={trackRef} onRecentre={recentre}
            describedBy={hintId} dividerRef={dividerRef} />}
          <div className="cmp-source cmp-layer" data-layer="baseline" data-version-id={baseline.source.versionId}
            style={{ width: maxWidth, height: maxHeight, transform: `scale(${scale})` }}>
            <Surface panel={baseline} runtime={baselineRuntime} frame={baselineFrame} label={baselineLabel} />
          </div>
          <div ref={layerRef} className="cmp-source cmp-layer cmp-layer-candidate" data-layer="candidate" data-version-id={candidate.source.versionId}
            style={{ width: maxWidth, height: maxHeight, transform: `scale(${scale})`, clipPath: crossfade ? undefined : swipeClip(value) }}>
            <Surface panel={candidate} runtime={candidateRuntime} frame={candidateFrame} label={candidateLabel} />
          </div>
        </div>
      </div>
    </div>;
  } else {
    const waiting = baselineFrame ? { panel: candidate, runtime: candidateRuntime, label: candidateLabel }
      : { panel: baseline, runtime: baselineRuntime, label: baselineLabel };
    body = <PendingStage panel={waiting.panel} runtime={waiting.runtime} width={frameWidth} height={frameHeight}
      label={`the ${ROLE_LABELS[waiting.panel.role].toLowerCase()}`} />;
  }

  const frame = differ ? body : <div className="cmp-stage" ref={stage} tabIndex={actualSize ? 0 : undefined}
    role={actualSize ? 'group' : undefined} aria-label={actualSize ? 'Pan comparison at 100%' : undefined}>{body}</div>;
  return <div className="cmp-swipe" role="group" aria-label={`${crossfade ? 'Crossfade' : 'Swipe'} ${baselineLabel} against ${candidateLabel}`}>
    <div className="cmp-swipe-head">
      <div className="cmp-swipe-side">
        <span className="cmp-role cmp-role-baseline">Baseline</span>
        <VersionSelect label="Baseline version" panel={baseline} runtime={baselineRuntime} choices={baselineChoices}
          onSelect={(id) => { onEndCrossfade?.(); baselineActions.selectVersion(id, baseline.source.kind); }} />
        <SourceTag panel={baseline} runtime={baselineRuntime} />
      </div>
      <div className="cmp-swipe-side cmp-swipe-side-end">
        <SourceTag panel={candidate} runtime={candidateRuntime} />
        <VersionSelect label="Candidate version" panel={candidate} runtime={candidateRuntime} choices={candidateChoices}
          onSelect={(id) => { onEndCrossfade?.(); candidateActions.selectVersion(id, candidate.source.kind); }} />
        <span className="cmp-role cmp-role-candidate">Candidate</span>
      </div>
    </div>
    {crossfade ? <Crossfade>{frame}</Crossfade> : frame}
    {swiping && !crossfade && <PairHint id={hintId} label="Swipe tips">
      {describeViewport(viewport)} · Drag the divider or use the arrow keys. Shift moves 10%. Double-click to centre.
    </PairHint>}
    {pair.others > 0 && <p className="cmp-swipe-hint">
      {pair.others} other panel{pair.others === 1 ? ' is' : 's are'} hidden {crossfade ? 'in this preview' : 'while you swipe'}.
    </p>}
  </div>;
}
