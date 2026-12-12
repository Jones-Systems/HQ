import { useState, type Dispatch } from 'react';
import type { Alignment } from '../arrangement.ts';
import type { NodeId } from '../contract.ts';
import type { ArrangementEdit, CanvasAction } from '../controller.ts';
import { PLACEMENT_GAP } from '../placement.ts';

export interface SelectionTools {
  readonly group?: () => void;
  readonly ungroup?: () => void;
  readonly link?: () => void;
  readonly linkTitle?: string;
  readonly canAlign: boolean;
  readonly canDistribute: boolean;
  readonly canSpace: boolean;
}

const ALIGNMENTS: readonly [Alignment, string][] = [
  ['left', 'M3 2v16 M6 6h10 M6 14h6'], ['center', 'M10 2v16 M3 6h14 M6 14h8'], ['right', 'M17 2v16 M4 6h10 M8 14h6'],
  ['top', 'M2 3h16 M6 6v10 M14 6v6'], ['middle', 'M2 10h16 M6 3v14 M14 6v8'], ['bottom', 'M2 17h16 M6 4v10 M14 8v6'],
];

/** In the inspector when available, otherwise in the toolbar's disclosure. */
export function ArrangeControls({ selection, dispatch, tools, onDone }: {
  selection: readonly NodeId[]; dispatch: Dispatch<CanvasAction>; tools: SelectionTools; onDone?: () => void;
}) {
  const [gap, setGap] = useState(String(PLACEMENT_GAP));
  const spacing = Number(gap);
  const valid = gap.trim().length > 0 && Number.isFinite(spacing) && spacing >= 0;
  const apply = (edit: ArrangementEdit) => { dispatch({ type: 'edit', edit }); onDone?.(); };
  const ids = selection;
  return <>
    {tools.canAlign && <div className="hq-arrange-align" role="group" aria-label="Align">
      {ALIGNMENTS.map(([alignment, path]) => <button key={alignment} type="button" aria-label={`Align ${alignment}`} title={`Align ${alignment}`}
        onClick={() => apply({ kind: 'align', ids, alignment })}>
        <svg width="16" height="16" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true"><path d={path} /></svg>
      </button>)}
    </div>}
    {tools.canDistribute && <div role="group" aria-label="Distribute">
      {(['horizontal', 'vertical'] as const).map((axis) => <button key={axis} type="button"
        aria-label={`Distribute ${axis}ly`} title={`Distribute ${axis}ly`}
        onClick={() => apply({ kind: 'distribute', ids, axis })}>Equal {axis === 'horizontal' ? 'X' : 'Y'} gaps</button>)}
    </div>}
    {tools.canSpace && <div className="hq-arrange-spacing" role="group" aria-label="Spacing">
      <label className="hq-inspector-field"><span>Gap</span>
        <input type="number" min="0" step="any" aria-label="Gap" value={gap} aria-invalid={!valid || undefined} onChange={(event) => setGap(event.target.value)} />
      </label>
      {(['horizontal', 'vertical'] as const).map((axis) => <button type="button" key={axis} disabled={!valid}
        title={valid ? `Arrange with a gap of ${spacing}` : 'Enter a gap of zero or more'}
        onClick={() => apply({ kind: 'distribute', ids, axis, spacing })}>{axis === 'horizontal' ? 'Row' : 'Column'}</button>)}
    </div>}
    {(tools.group || tools.ungroup || tools.link) && <div role="group" aria-label="Selection actions">
      {tools.group && <button type="button" onClick={() => { tools.group?.(); onDone?.(); }}>Group in artboard</button>}
      {tools.ungroup && <button type="button" onClick={() => { tools.ungroup?.(); onDone?.(); }}>Ungroup</button>}
      {tools.link && <button type="button" title={tools.linkTitle} onClick={() => { tools.link?.(); onDone?.(); }}>Link on board</button>}
    </div>}
  </>;
}
