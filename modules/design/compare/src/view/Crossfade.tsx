import { useReducedMotion } from '@hq/ui';
import { useId, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { ActionButton, PairHint } from './parts.tsx';
import { swipeKeyValue, swipeValueText } from './swipe.ts';

// One traversal takes two seconds at 1×. Phase 0–100 travels forward, 100–200 returns.
const TRAVERSAL_MS = 2000;

/** A temporary viewing aid. Only this control and its derived layer opacity change during playback. */
export function Crossfade({ children }: { readonly children: ReactNode }) {
  const reduced = useReducedMotion();
  const hint = useId();
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState(1);
  const [amount, setAmount] = useState(50);
  const phase = useRef(50);

  useLayoutEffect(() => {
    if (!playing) return;
    const stop = () => setPlaying(false);
    if (reduced || document.hidden) { stop(); return; }
    let last: number | undefined;
    let frame: number;
    const tick = (now: number) => {
      if (last !== undefined) {
        phase.current = (phase.current + (now - last) * 100 * speed / TRAVERSAL_MS) % 200;
        setAmount(Math.round(100 - Math.abs(phase.current - 100)));
      }
      last = now;
      frame = window.requestAnimationFrame(tick);
    };
    const onKey = (event: KeyboardEvent) => { if (event.key === 'Escape') stop(); };
    frame = window.requestAnimationFrame(tick);
    document.addEventListener('keydown', onKey);
    document.addEventListener('visibilitychange', stop);
    window.addEventListener('blur', stop);
    window.addEventListener('pagehide', stop);
    return () => {
      window.cancelAnimationFrame(frame);
      document.removeEventListener('keydown', onKey);
      document.removeEventListener('visibilitychange', stop);
      window.removeEventListener('blur', stop);
      window.removeEventListener('pagehide', stop);
    };
  }, [playing, speed, reduced]);

  const scrub = (next: number) => {
    setPlaying(false);
    phase.current = next;
    setAmount(next);
  };

  return <div className="cmp-fade" style={{ '--cmp-candidate': amount / 100 } as CSSProperties}>
    <div className="cmp-fade-controls" role="group" aria-label="Blended preview">
      <ActionButton size="sm" aria-label={playing ? 'Pause crossfade' : 'Play crossfade'}
        reason={reduced ? 'Reduced motion is on. Use the slider for a manual crossfade.' : null}
        onAction={() => setPlaying(!playing)}>{playing ? 'Pause' : 'Play'}</ActionButton>
      <label className="cmp-select">
        <span className="hq-sr-only">Crossfade speed</span>
        <select value={speed} onChange={(event) => setSpeed(Number(event.currentTarget.value))}>
          <option value={0.5}>0.5×</option>
          <option value={1}>1×</option>
          <option value={2}>2×</option>
        </select>
      </label>
      <input type="range" min={0} max={100} step={1} value={amount} aria-label="Crossfade amount"
        aria-valuetext={swipeValueText(100 - amount)} aria-describedby={hint}
        onPointerDown={() => setPlaying(false)} onChange={(event) => scrub(Number(event.currentTarget.value))}
        onKeyDown={(event) => {
          if (event.altKey || event.ctrlKey || event.metaKey) return;
          const next = swipeKeyValue(amount, event.key, event.shiftKey);
          if (next === null) return;
          event.preventDefault();
          event.stopPropagation();
          scrub(next);
        }} />
      <span aria-hidden="true" className="cmp-amount">{amount}% candidate</span>
    </div>
    {children}
    <PairHint id={hint} label="Crossfade tips">Blended preview · {reduced ? 'Reduced motion is on. ' : ''}
      Arrow keys adjust 1%, Shift adjusts 10%. Home and End show each original.{!reduced && ' Esc pauses.'}</PairHint>
  </div>;
}
