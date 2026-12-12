import { useEffect, useState, type Dispatch } from 'react';
import type { NodeId, Rect } from '../contract.ts';
import type { ZOrder } from '../arrangement.ts';
import type { ArrangementEdit, CanvasAction } from '../controller.ts';
import type { InspectorModel } from '../inspector.ts';
import type { ResolvedLink } from '../links.ts';
import { ArrangeControls, type SelectionTools } from './ArrangeControls.tsx';
import { LabelInput } from './LabelInput.tsx';

interface InspectorProps {
  readonly model: InspectorModel;
  readonly selection: readonly NodeId[];
  readonly gridSize: number;
  readonly gridSnap: boolean;
  readonly readOnly: boolean;
  /** Hidden placements, offered for re-showing when nothing is selected. */
  readonly hiddenIds: readonly string[];
  readonly dispatch: Dispatch<CanvasAction>;
  readonly tools?: SelectionTools;
  /** Links drawn on the board, and what to do with them. Without `links` the inspector has no link sections. */
  readonly links?: LinkInspection;
  /** The region's name. Inside the chrome's inspector panel it is "Selection", so the panel's own name isn't repeated. */
  readonly label?: string;
}

export interface LinkInspection {
  /** Every link drawn on the board. */
  readonly all: readonly ResolvedLink[];
  /** The selected link, shown on its own when nothing else is selected. */
  readonly selected: ResolvedLink | null;
  readonly titleOf: (id: string) => string;
  readonly onSelectLink: (id: string | null) => void;
  readonly onEditLink?: (item: ResolvedLink) => void;
  readonly onSelectNode: (id: NodeId) => void;
}

const KIND_TEXT = { forward: 'Goes on to a later step', loop: 'Returns to an earlier step' } as const;

/** The links leaving and arriving at one item, each a button that selects the link. */
function ItemLinks({ id, inspection }: { id: string; inspection: LinkInspection }) {
  const out = inspection.all.filter((item) => item.from.id === id);
  const into = inspection.all.filter((item) => item.to.id === id);
  if (out.length === 0 && into.length === 0) return null;
  const list = (title: string, items: readonly ResolvedLink[], other: 'to' | 'from') => items.length === 0 ? null : <>
    <h3>{title}</h3>
    <ul className="hq-inspector-links" aria-label={title}>
      {items.map((item) => <li key={item.link.id}>
        <button type="button" onClick={() => inspection.onSelectLink(item.link.id)} data-link-kind={item.link.kind}>
          <span>{item.link.label}</span><small>{other === 'from' ? 'from' : item.link.kind === 'loop' ? 'returns to' : 'to'} {inspection.titleOf(item[other].id)}</small>
        </button>
      </li>)}
    </ul>
  </>;
  return <section className="hq-inspector-section" aria-label="Links">
    {list(`Links out (${out.length})`, out, 'to')}
    {list(`Links in (${into.length})`, into, 'from')}
  </section>;
}

/** A selected link on its own: what it is, where it goes, and where it is edited. It has no frame to change here. */
function LinkPanel({ item, inspection, label, dispatch, readOnly }: {
  item: ResolvedLink; inspection: LinkInspection; label: string; dispatch: Dispatch<CanvasAction>; readOnly: boolean;
}) {
  const { link, connection } = item;
  const edit = !connection && link.flow ? inspection.onEditLink : undefined;
  const change = (name: string | null) => {
    if (connection) dispatch({ type: 'edit', edit: { kind: 'connection', from: connection.from, to: connection.to, label: name } });
  };
  return <section className="hq-inspector" aria-label={label} data-inspecting="link">
    <h2>{connection ? 'Board link' : link.label}</h2>
    {connection ? <label className="hq-inspector-field is-wide"><span>Label</span>
      <LabelInput key={`${link.id}:${link.label}`} label="Link label" value={link.label} disabled={readOnly} onCommit={change} />
    </label> : <dl>
      <Row label="Kind" value={KIND_TEXT[link.kind]} />
      {link.step !== undefined && <Row label="Step" value={String(link.step)} />}
      {link.group && <Row label="Flow" value={link.group} />}
    </dl>}
    <h3>Between</h3>
    <ul className="hq-inspector-links" aria-label="Link ends">
      <li><button type="button" onClick={() => inspection.onSelectNode(item.from.id)}><span>{inspection.titleOf(item.from.id)}</span><small>from</small></button></li>
      <li><button type="button" onClick={() => inspection.onSelectNode(item.to.id)}><span>{inspection.titleOf(item.to.id)}</span><small>to</small></button></li>
    </ul>
    <p className="hq-inspector-hint">{connection ? 'Only on this board. Saved flows stay unchanged.'
      : edit ? 'Edit the clickable area on the starting screen. Saving changes updates the flow.'
      : 'This link comes from the saved flow, so it can’t be edited on the board. Moving either screen moves the link with it.'}</p>
    <div className="hq-inspector-actions"><div>
      {connection && <button type="button" disabled={readOnly} onClick={() => { change(null); inspection.onSelectLink(null); }}>Remove link</button>}
      {edit && <button type="button" onClick={() => edit(item)}>Edit hotspot</button>}
      {link.open && <button type="button" onClick={link.open}>Open in Flows</button>}
      <button type="button" onClick={() => inspection.onSelectLink(null)}>Deselect</button>
    </div></div>
  </section>;
}

const round = (value: number) => Math.round(value * 100) / 100;

/** Numeric field that commits on Enter or blur and reverts on Escape or invalid input. */
function NumberField({ label, value, disabled, min, onCommit }: { label: string; value: number; disabled: boolean; min?: number; onCommit: (value: number) => void }) {
  const [text, setText] = useState(String(round(value)));
  useEffect(() => setText(String(round(value))), [value]);
  const commit = () => {
    const parsed = Number(text);
    if (text.trim() === '' || !Number.isFinite(parsed) || (min !== undefined && parsed < min)) { setText(String(round(value))); return; }
    if (parsed !== round(value)) onCommit(parsed);
  };
  return <label className="hq-inspector-field">
    <span>{label}</span>
    <input inputMode="decimal" value={text} disabled={disabled} aria-label={label}
      onChange={(event) => setText(event.target.value)} onBlur={commit}
      onKeyDown={(event) => {
        if (event.nativeEvent.isComposing) return;
        if (event.key === 'Enter') event.currentTarget.blur();
        if (event.key === 'Escape') setText(String(round(value)));
        if (event.key === 'ArrowUp' || event.key === 'ArrowDown') {
          event.preventDefault();
          const step = (event.key === 'ArrowUp' ? 1 : -1) * (event.shiftKey ? 10 : 1);
          const current = Number(text);
          setText(String(round(Math.max(min ?? -Infinity, (Number.isFinite(current) ? current : value) + step))));
        }
      }} />
  </label>;
}

function FrameFields({ id, frame, disabled, edit }: { id: string; frame: Rect; disabled: boolean; edit: (change: ArrangementEdit) => void }) {
  const set = (patch: Partial<Rect>) => edit({ kind: 'set-frame', id, frame: patch });
  return <div className="hq-inspector-grid">
    <NumberField label="X" value={frame.x} disabled={disabled} onCommit={(x) => set({ x })} />
    <NumberField label="Y" value={frame.y} disabled={disabled} onCommit={(y) => set({ y })} />
    <NumberField label="W" value={frame.width} disabled={disabled} min={1} onCommit={(width) => set({ width })} />
    <NumberField label="H" value={frame.height} disabled={disabled} min={1} onCommit={(height) => set({ height })} />
  </div>;
}

const ORDERS: readonly [ZOrder, string][] = [['front', 'To front'], ['forward', 'Forward'], ['backward', 'Backward'], ['back', 'To back']];

function Row({ label, value }: { label: string; value: string }) {
  return <><dt>{label}</dt><dd>{value}</dd></>;
}

/** Inspector of useful canvas properties. Source identity is read-only; only arrangement fields edit. */
export function Inspector({ model, selection, gridSize, gridSnap, readOnly, hiddenIds, dispatch, links, tools, label = 'Inspector' }: InspectorProps) {
  const edit = (change: ArrangementEdit) => dispatch({ type: 'edit', edit: change });
  const ids = [...selection];

  if (model.kind === 'empty' && links?.selected) return <LinkPanel item={links.selected} inspection={links} label={label} dispatch={dispatch} readOnly={readOnly} />;

  if (model.kind === 'empty') {
    return <section className="hq-inspector" aria-label={label}>
      <h2>Canvas</h2>
      <dl><Row label="Items" value={String(model.itemCount)} /><Row label="Artboards" value={String(model.artboardCount)} />
        {links && links.all.length > 0 && <Row label="Links" value={String(links.all.length)} />}</dl>
      <p className="hq-inspector-hint">{links && links.all.length > 0 ? 'Select an item or a link to see its source and where it leads.' : 'Drag across frames to select several. Double-click a frame to name it.'}</p>
      <fieldset disabled={readOnly}>
        <legend>Grid</legend>
        <label className="hq-inspector-check"><input type="checkbox" checked={gridSnap} onChange={(event) => edit({ kind: 'grid', grid: { snap: event.target.checked } })} /> Snap to grid</label>
        <NumberField label="Grid size" value={gridSize} disabled={readOnly} min={1} onCommit={(size) => edit({ kind: 'grid', grid: { size: Math.round(size) } })} />
      </fieldset>
      {hiddenIds.length > 0 && <button type="button" disabled={readOnly}
        onClick={() => edit({ kind: 'hide', ids: hiddenIds, hidden: false })}>Show {hiddenIds.length} hidden item{hiddenIds.length === 1 ? '' : 's'}</button>}
      <details className="hq-inspector-more">
        <summary>Board shortcuts</summary>
        <dl>
          <Row label="Pan" value="Space + drag" />
          <Row label="Extend selection" value="Shift + click or drag" />
          <Row label="Rename" value="F2 or double-click" />
          <Row label="Duplicate" value="⌘ / Ctrl + D" />
          <Row label="Group" value="⌘ / Ctrl + G" />
          <Row label="Ungroup" value="Shift + ⌘ / Ctrl + G" />
          <Row label="Link on board" value="Select two, Shift + C" />
          <Row label="Move 1 / 10" value="Arrows / Shift + arrows" />
          <Row label="Resize" value="⌘ / Ctrl + arrows" />
          <Row label="Keep proportions" value="Shift + corner drag" />
          <Row label="Ignore snapping" value="Hold ⌘ / Ctrl while dragging" />
          <Row label="Fit all / selection" value="Shift + 1 / 2" />
        </dl>
      </details>
    </section>;
  }

  const arrange = <fieldset disabled={readOnly} className="hq-inspector-actions">
    <legend>Arrange</legend>
    <ArrangeControls selection={selection} dispatch={dispatch} tools={tools ?? {
      canAlign: model.kind === 'multiple' && model.canAlign,
      canDistribute: model.kind === 'multiple' && model.canDistribute,
      canSpace: model.kind === 'multiple' && model.locked === false,
    }} />
    <div role="group" aria-label="Layer order">
      {ORDERS.map(([order, text]) => <button key={order} type="button" onClick={() => edit({ kind: 'reorder', ids, order })}>{text}</button>)}
    </div>
  </fieldset>;

  if (model.kind === 'multiple') {
    return <section className="hq-inspector" aria-label={label}>
      <h2>{model.count} selected</h2>
      <dl>
        <Row label="Bounds" value={`${round(model.bounds.x)}, ${round(model.bounds.y)} · ${round(model.bounds.width)} × ${round(model.bounds.height)}`} />
      </dl>
      <fieldset disabled={readOnly}>
        <label className="hq-inspector-check"><input type="checkbox" checked={model.locked === true}
          ref={(input) => { if (input) input.indeterminate = model.locked === null; }}
          onChange={(event) => edit({ kind: 'lock', ids, locked: event.target.checked })} /> Locked</label>
      </fieldset>
      {arrange}
    </section>;
  }

  if (model.kind === 'artboard') {
    return <section className="hq-inspector" aria-label={label}>
      <h2>Artboard</h2>
      <label className="hq-inspector-field is-wide"><span>Name</span>
        <LabelInput key={`${model.id}:${model.name}`} value={model.name} disabled={readOnly || model.locked} label="Artboard name"
          onCommit={(name) => edit({ kind: 'rename', id: model.id, name })} />
      </label>
      <FrameFields id={model.id} frame={model.frame} disabled={readOnly || model.locked} edit={edit} />
      <dl><Row label="Contains" value={`${model.childCount} item${model.childCount === 1 ? '' : 's'}`} /></dl>
      <fieldset disabled={readOnly}>
        <label className="hq-inspector-check"><input type="checkbox" checked={model.locked} onChange={(event) => edit({ kind: 'lock', ids, locked: event.target.checked })} /> Locked</label>
      </fieldset>
      {arrange}
    </section>;
  }

  const viewport = model.details.find((detail) => detail.label === 'Viewport');
  const more = model.details.filter((detail) => detail !== viewport);
  return <section className="hq-inspector" aria-label={label}>
    <h2>Frame</h2>
    <label className="hq-inspector-field is-wide"><span>Label</span>
      <LabelInput key={`${model.id}:${model.label ?? model.title}`} value={model.label ?? model.title} disabled={readOnly || model.locked}
        label="Frame label" allowEmpty onCommit={(name) => edit({ kind: 'rename', id: model.id, name })} />
    </label>
    {model.sourceMessage && <p className="hq-inspector-warning" role="status">{model.sourceMessage}. The placement is kept.</p>}
    <FrameFields id={model.id} frame={model.frame} disabled={readOnly || model.locked} edit={edit} />
    <fieldset disabled={readOnly}>
      <label className="hq-inspector-check"><input type="checkbox" checked={model.locked} onChange={(event) => edit({ kind: 'lock', ids, locked: event.target.checked })} /> Locked</label>
      <label className="hq-inspector-check"><input type="checkbox" checked={model.hidden} onChange={(event) => edit({ kind: 'hide', ids, hidden: event.target.checked })} /> Hidden</label>
      {model.intrinsicSize && <button type="button" disabled={model.locked}
        onClick={() => edit({ kind: 'set-frame', id: model.id, frame: { width: model.intrinsicSize!.width, height: model.intrinsicSize!.height } })}>Reset to intrinsic size</button>}
    </fieldset>
    {arrange}
    {links && <ItemLinks id={model.id} inspection={links} />}
    <dl>
      {model.artboardName && <Row label="Artboard" value={model.artboardName} />}
      <Row label="Provenance" value={model.provenance ?? 'Unknown'} />
    </dl>
    <details className="hq-inspector-more">
      <summary>Source details</summary>
      <dl>
        <Row label="Source" value={model.title} />
        <Row label="Provider" value={model.providerLabel ?? model.ref.providerId} />
        <Row label="Viewport" value={viewport?.value ?? (model.intrinsicSize ? `${model.intrinsicSize.width} × ${model.intrinsicSize.height}` : 'Unknown')} />
        <Row label="Pinned revision" value={model.ref.revision} />
        <Row label="Kind" value={model.itemKind ?? 'Unknown'} />
        <Row label="Entity" value={model.ref.entityId} />
        {model.intrinsicSize && <Row label="Intrinsic size" value={`${model.intrinsicSize.width} × ${model.intrinsicSize.height}`} />}
        {model.scale !== null && <Row label="Scale" value={`${round(model.scale * 100)}%`} />}
        {more.map((detail) => <Row key={detail.label} label={detail.label} value={detail.value} />)}
      </dl>
    </details>
  </section>;
}
