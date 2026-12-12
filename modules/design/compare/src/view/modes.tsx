/**
 * Two more ways to read a comparison: Before / after and Matrix.
 *
 * Neither draws a derived image. Before / after shows the baseline or the candidate, one at a time, as the stored
 * capture itself; Matrix is a grid of the project's views and versions that adds or removes panels. Captures are never
 * filtered, blended or faded here: the toggle swaps which panel is shown, instantly.
 */
import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import type { VersionSummary } from '../contract.ts';
import type { CompareController, CompareSnapshot } from '../controller.ts';
import { MAX_PANELS, type Panel } from '../model.ts';
import { Button, Kbd } from '@hq/ui';
import { chain, labelVersions, Reason } from './parts.tsx';
import type { CompareMode } from './swipe.ts';

/** The route views the section declares, and the mode each one is. */
export const COMPARE_ROUTE_MODES: Readonly<Record<string, CompareMode>> = Object.freeze({
  strip: 'side-by-side', 'before-after': 'before-after', swipe: 'swipe', matrix: 'matrix',
});

/** The mode a route's `sub` names; anything else is the strip. */
export function compareModeFor(sub: string | null | undefined): CompareMode {
  return sub !== null && sub !== undefined && Object.hasOwn(COMPARE_ROUTE_MODES, sub) ? COMPARE_ROUTE_MODES[sub]! : 'side-by-side';
}

/** The route view that shows a mode. */
export function compareSubFor(mode: CompareMode): string {
  return mode === 'side-by-side' ? 'strip' : mode;
}

export type BeforeAfterSide = 'before' | 'after';

export type PairAvailability =
  | { readonly ok: true; readonly pair: { readonly baseline: Panel; readonly candidate: Panel } }
  | { readonly ok: false; readonly reason: string };

/**
 * Before / after needs one baseline and one candidate, like Swipe, but never layers them, so a live preview is fine.
 * Anything else leaves the control in place with the reason it can't run.
 */
export function pairAvailability(panels: readonly Panel[]): PairAvailability {
  const baselines = panels.filter((panel) => panel.role === 'baseline');
  const candidates = panels.filter((panel) => panel.role === 'candidate');
  if (baselines.length !== 1) return { ok: false, reason: 'Before / after needs a baseline panel. Set one panel’s role to Baseline in its details.' };
  if (candidates.length === 0) return { ok: false, reason: 'Before / after needs a candidate panel. Set one panel’s role to Candidate in its details.' };
  if (candidates.length > 1) return { ok: false, reason: `Before / after shows one baseline and one candidate, and ${candidates.length} panels are candidates. Set the others to Reference.` };
  return { ok: true, pair: { baseline: baselines[0]!, candidate: candidates[0]! } };
}

const INTERACTIVE = 'input, textarea, select, button, a, summary, dialog, [role="dialog"], [role="menu"], [role="slider"], [role="button"], [contenteditable]:not([contenteditable="false"])';
const other = (side: BeforeAfterSide): BeforeAfterSide => (side === 'before' ? 'after' : 'before');

/**
 * Baseline or candidate, one at a time. The panel is the same one the strip shows, so its details and marks stay available.
 * `B` swaps which one is shown and holding Space shows the other while held: a cut, never a blend and never an automatic blink.
 */
export function BeforeAfter({ pair, side, onSide, renderPanel }: {
  readonly pair: { readonly baseline: Panel; readonly candidate: Panel };
  readonly side: BeforeAfterSide;
  readonly onSide: (side: BeforeAfterSide) => void;
  readonly renderPanel: (panel: Panel) => ReactNode;
}) {
  const [peek, setPeek] = useState(false);
  const showing = peek ? other(side) : side;
  const root = useRef<HTMLDivElement>(null);
  const pendingFocus = useRef<'stage' | 'scroller' | null>(null);
  useLayoutEffect(() => {
    const next = pendingFocus.current;
    pendingFocus.current = null;
    if (!next || !root.current) return;
    const active = document.activeElement;
    if (active && active !== document.body && !root.current.contains(active)) return;
    const target = next === 'stage' && root.current.querySelector<HTMLElement>('.cmp-stage[tabindex]');
    (target || root.current.querySelector<HTMLElement>('.cmp-scroller') || root.current).focus({ preventScroll: true });
  }, [showing]);

  useEffect(() => {
    // Each side owns a different scroll container. Keep a keyboard reader on
    // the same kind of surface without taking focus from the side buttons.
    const keepFocus = () => {
      const element = document.activeElement;
      if (!element || !root.current?.contains(element)) return;
      if (element.matches('.cmp-stage')) pendingFocus.current = 'stage';
      else if (element === root.current || element.matches('.cmp-scroller')) pendingFocus.current = 'scroller';
    };
    const onControl = (target: EventTarget | null) => target instanceof Element && target.closest(INTERACTIVE) !== null;
    const down = (event: KeyboardEvent) => {
      if (event.isComposing || event.altKey || event.ctrlKey || event.metaKey || event.defaultPrevented || onControl(event.target)) return;
      if (event.key === 'b' || event.key === 'B') {
        event.preventDefault();
        if (!event.repeat) { keepFocus(); onSide(other(side)); }
      } else if (event.key === ' ') {
        event.preventDefault();
        if (!peek) { keepFocus(); setPeek(true); }
      }
    };
    const release = () => {
      if (peek) { keepFocus(); setPeek(false); }
    };
    const up = (event: KeyboardEvent) => { if (event.key === ' ') release(); };
    document.addEventListener('keydown', down);
    document.addEventListener('keyup', up);
    window.addEventListener('blur', release);
    return () => { document.removeEventListener('keydown', down); document.removeEventListener('keyup', up); window.removeEventListener('blur', release); };
  }, [side, onSide, peek]);
  const shown = showing === 'before' ? pair.baseline : pair.candidate;
  return <div ref={root} tabIndex={-1} role="group" aria-label="Comparison preview" className="cmp-before-after" data-before-after={showing} data-peek={peek || undefined}>
    <div className="cmp-strip" key={shown.id}>{renderPanel(shown)}</div>
  </div>;
}

export function BeforeAfterControls({ side, onSide }: {
  readonly side: BeforeAfterSide;
  readonly onSide: (side: BeforeAfterSide) => void;
}) {
  return <div className="cmp-before-controls">
    <div className="cmp-segmented" role="group" aria-label="Which side to show">
      <Button size="sm" variant="ghost" aria-pressed={side === 'before'} aria-label="Before baseline" title="Show baseline" onClick={() => onSide('before')}>Before</Button>
      <Button size="sm" variant="ghost" aria-pressed={side === 'after'} aria-label="After candidate" title="Show candidate" onClick={() => onSide('after')}>After</Button>
    </div>
    <p className="cmp-hint"><Kbd>B</Kbd> Swap · Hold <Kbd>Space</Kbd> to peek</p>
  </div>;
}

/** What a version offers to a matrix cell: whether it can be shown as a capture. Versions with none say so. */
const captureNote = (version: VersionSummary): string => (version.captures.length > 0 ? 'Capture saved' : 'No capture');

/**
 * The project's views as rows and their versions as cells. A cell is in the comparison or not; choosing it adds or
 * removes that exact version's panel. Nothing is compared or saved until you do.
 */
export function CompareMatrix({ controller, snapshot }: { readonly controller: CompareController; readonly snapshot: CompareSnapshot }) {
  const { panels } = snapshot.comparison;
  const matrixId = useId();
  const pinned = useMemo(() => new Set(panels.map((panel) => panel.source.versionId)), [panels]);
  const rows = snapshot.catalog.views.map((view) => ({ view, versions: snapshot.versions.get(view.viewId) ?? [] })).filter((row) => row.versions.length > 0);
  if (rows.length === 0) {
    if (snapshot.catalog.status === 'failed') return null;
    const loading = snapshot.catalog.status === 'idle' || snapshot.catalog.status === 'loading';
    return <div className="cmp-empty-state hq-enter-fade" aria-busy={loading || undefined}>
      <h2>{loading ? 'Loading versions…' : 'No versions to lay out yet'}</h2>
      {!loading && <p>Add versions in Projects, then choose any of them here to compare.</p>}
    </div>;
  }
  const full = panels.length >= MAX_PANELS;
  return <div className="cmp-matrix hq-enter-fade" data-matrix role="table" aria-label="Views and versions">
    {rows.map(({ view, versions }) => <div className="cmp-matrix-row" role="row" key={view.viewId}>
      <div className="cmp-matrix-view" role="rowheader">{view.name}</div>
      <ul className="cmp-matrix-cells" role="cell">
        {labelVersions(versions).map((version) => {
          const inComparison = pinned.has(version.versionId);
          const reason = inComparison && panels.length === 1 ? 'A comparison keeps at least one panel.'
            : !inComparison && full ? `A comparison holds up to ${MAX_PANELS} panels.`
            : !inComparison && version.captures.length === 0 && snapshot.preview === null ? 'This version has no saved capture.' : null;
          const reasonId = `${matrixId}-${version.versionId}`;
          return <li key={version.versionId} className="cmp-action">
            <button type="button" className={chain('cmp-matrix-cell', inComparison && 'is-in')} aria-pressed={inComparison} aria-disabled={reason !== null || undefined}
              aria-describedby={reason ? reasonId : undefined} title={reason ?? (inComparison ? 'Remove from the comparison' : 'Add to the comparison')} data-version={version.versionId}
              onClick={() => {
                if (reason !== null) return;
                if (inComparison) { const panel = panels.find((item) => item.source.versionId === version.versionId); if (panel) controller.removePanel(panel.id); }
                else void controller.addVersionPanel(version.versionId);
              }}>
              <strong>{version.shortLabel}{version.origin && <small> · {version.origin}</small>}</strong>
              {(inComparison || !version.origin) && <small>{inComparison ? 'In the comparison' : captureNote(version)}</small>}
            </button>
            {reason && <Reason id={reasonId}>{reason}</Reason>}
          </li>;
        })}
      </ul>
    </div>)}
  </div>;
}
