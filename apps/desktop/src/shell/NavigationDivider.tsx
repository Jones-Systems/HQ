import { useRef, type KeyboardEvent, type PointerEvent } from 'react';
import { Splitter } from '@hq/ui';
import { RAIL_EXPANDED_MIN, RAIL_MAX, RAIL_MIN, resizeRail, toggleRail, type RailState } from '../state';

/** The kit owns capture, direction, Home/End and toggle. Step across the gap where labels cannot fit. */
export function NavigationDivider({ rail, onChange }: { rail: RailState; onChange: (next: RailState) => void }) {
  const drag = useRef<{ id: number; start: RailState } | null>(null);
  const end = (event: PointerEvent<HTMLDivElement>) => {
    const active = drag.current;
    if (!active || event.pointerId !== active.id) return;
    if (event.type === 'pointercancel') onChange(active.start);
    drag.current = null;
  };
  const step = (event: KeyboardEvent<HTMLDivElement>) => {
    const expanding = event.key === 'ArrowRight' && rail.width === RAIL_MIN;
    const folding = event.key === 'ArrowLeft' && rail.width === RAIL_EXPANDED_MIN;
    if (!expanding && !folding) return;
    event.preventDefault();
    event.stopPropagation();
    onChange(toggleRail(rail));
  };
  return <div className="shell-rail-grip" onKeyDownCapture={step}
    onPointerDownCapture={event => {
      if (event.button === 0 && !drag.current) drag.current = { id: event.pointerId, start: rail };
    }} onPointerCancelCapture={end} onPointerUpCapture={end} onLostPointerCapture={end}>
    <Splitter label="Primary navigation width" value={rail.width} min={RAIL_MIN} max={RAIL_MAX}
      onResize={width => onChange(resizeRail(drag.current?.start ?? rail, width))}
      onToggle={() => onChange(toggleRail(rail))} />
  </div>;
}
