import { useId, useRef, useState, type KeyboardEvent, type PointerEvent, type ReactNode } from 'react';
import { Button, Dialog, Portal, TextField } from '@hq/ui';
import type { ConnectOutcome, HotspotDraft } from '../connect.ts';
import type { Point, Rect } from '../contract.ts';
import './connect.css';

interface HotspotProps {
  readonly draft: HotspotDraft;
  readonly preview: ReactNode;
  readonly onCancel: () => void;
  readonly onSave: (rect: Rect) => Promise<ConnectOutcome>;
}

const fields = { x: 'X', y: 'Y', width: 'Width', height: 'Height' };
const keys = ['x', 'y', 'width', 'height'] as const;
const same = (a: Rect, b: Rect) => keys.every((key) => Object.is(a[key], b[key]));
const clamp = (value: number, max: number) => Math.max(0, Math.min(value, max));

/** Only this fitted image plane counts. The board frame, letterboxing, camera and DPR play no part. */
function point(event: PointerEvent<HTMLDivElement>): Point | null {
  const box = event.currentTarget.getBoundingClientRect();
  if (!(box.width > 0 && box.height > 0)) return null;
  return { x: (event.clientX - box.left) / box.width, y: (event.clientY - box.top) / box.height };
}

/** A draft stays local until Save. A cancelled stroke leaves the last accepted rectangle intact. */
export function ConnectHotspot({ draft, preview, onCancel, onSave }: HotspotProps) {
  const { w, h } = draft.viewport;
  const id = useId();
  const plane = useRef<HTMLDivElement>(null);
  const [ratio, setRatio] = useState(w / h);
  const [rect, setRect] = useState(draft.initial);
  const [stroke, setStroke] = useState<{ pointer: number; from: Point; area: Rect | null } | null>(null);
  const [notice, setNotice] = useState<{ message: string; blocked: boolean } | null>(null);
  const [busy, setBusy] = useState(false);
  const saving = useRef(false);
  const past = useRef<Rect[]>([]);
  const future = useRef<Rect[]>([]);
  const shown = stroke?.area ?? rect;
  const problem = draft.problem(shown);
  const locked = busy || !!notice?.blocked;
  const canSave = !locked && !problem && !stroke && (!draft.editing || !same(draft.initial, rect));
  const place = (box: Rect) => ({
    left: `${box.x / w * 100}%`, top: `${box.y / h * 100}%`,
    width: `${box.width / w * 100}%`, height: `${box.height / h * 100}%`,
  });

  function change(next: Rect) {
    if (locked || same(next, rect)) return;
    past.current.push(rect);
    future.current = [];
    setNotice(null);
    setRect(next);
  }

  function move(event: PointerEvent<HTMLDivElement>) {
    if (stroke?.pointer !== event.pointerId) return;
    const to = point(event);
    if (to) setStroke({ ...stroke, area: draft.draw(stroke.from, to) });
  }

  function end(event: PointerEvent<HTMLDivElement>) {
    if (stroke?.pointer !== event.pointerId) return;
    setStroke(null);
    const to = point(event);
    if (!to) return;
    const drawn = draft.draw(stroke.from, to);
    if (drawn) change(drawn);
    else if (Math.abs(to.x - stroke.from.x) * w < 1 && Math.abs(to.y - stroke.from.y) * h < 1) {
      change({ ...rect, x: clamp(Math.round(to.x * w - rect.width / 2), w - rect.width),
        y: clamp(Math.round(to.y * h - rect.height / 2), h - rect.height) });
    }
  }

  function cancelStroke(event: PointerEvent<HTMLDivElement>) {
    if (stroke?.pointer === event.pointerId) setStroke(null);
  }

  async function save() {
    if (!canSave || saving.current) return;
    saving.current = true;
    setBusy(true);
    setNotice(null);
    try {
      const result = await onSave(rect);
      if (result.status !== 'linked') setNotice({ message: result.message, blocked: result.status === 'changed' || result.status === 'uncertain' });
    } catch {
      setNotice({ message: 'Couldn’t confirm the save. Check the flow before trying again.', blocked: true });
    } finally {
      saving.current = false;
      setBusy(false);
    }
  }

  function onKey(event: KeyboardEvent<HTMLDivElement>) {
    if (event.nativeEvent.isComposing || locked || stroke || event.altKey) return;
    if ((event.metaKey || event.ctrlKey) && event.key === 'Enter') {
      event.preventDefault();
      if (!event.repeat) void save();
      return;
    }
    if (event.target !== plane.current) return;
    if (event.metaKey || event.ctrlKey) {
      if (event.key.toLowerCase() !== 'z') return;
      event.preventDefault();
      const next = (event.shiftKey ? future : past).current.pop();
      if (next) {
        (event.shiftKey ? past : future).current.push(rect);
        setNotice(null);
        setRect(next);
      }
      return;
    }
    const dx = event.key === 'ArrowLeft' ? -1 : event.key === 'ArrowRight' ? 1 : 0;
    const dy = event.key === 'ArrowUp' ? -1 : event.key === 'ArrowDown' ? 1 : 0;
    if (!dx && !dy) return;
    event.preventDefault();
    if (event.shiftKey) {
      change({ ...rect, width: dx ? Math.min(w - rect.x, Math.max(1, rect.width + dx)) : rect.width,
        height: dy ? Math.min(h - rect.y, Math.max(1, rect.height + dy)) : rect.height });
    } else {
      change({ ...rect, x: clamp(rect.x + dx, w - rect.width), y: clamp(rect.y + dy, h - rect.height) });
    }
  }

  const cancel = () => { if (!saving.current) onCancel(); };
  return <Portal><Dialog open title={draft.editing ? 'Edit hotspot' : 'Set hotspot'} onClose={cancel} initialFocusRef={plane}
    className="hq-canvas-hotspot" dismissOnScrim={false}
    description={<>{draft.sourceTitle} → {draft.targetTitle} · {draft.flowTitle}</>}
    actions={<>
      <Button size="sm" variant="ghost" disabled={busy} onClick={cancel}>{notice?.blocked ? 'Close' : 'Cancel'}</Button>
      <Button size="sm" variant="primary" busy={busy} busyLabel="Saving" disabled={!canSave && !busy}
        aria-describedby={`${id}-notice`} onClick={() => void save()}>{draft.editing ? 'Save hotspot' : 'Save link'}</Button>
    </>}>
    <div className="hq-canvas-hotspot-editor" onKeyDown={onKey}>
      <div className="hq-canvas-hotspot-well">
        <div ref={plane} tabIndex={0} role="group" aria-label={`Hotspot on ${draft.sourceTitle}`}
          aria-describedby={`${id}-help ${id}-position ${id}-notice`} data-hotspot-surface={draft.sourceVersion}
          style={{ aspectRatio: String(ratio), width: `min(100%, 100cqh * ${ratio})` }}
          onLoadCapture={(event) => {
            const image = event.target;
            if (image instanceof HTMLImageElement && image.naturalWidth && image.naturalHeight) setRatio(image.naturalWidth / image.naturalHeight);
          }}
          onPointerDown={(event) => {
            if (locked || stroke || event.button !== 0 || event.isPrimary === false) return;
            const from = point(event);
            if (!from) return;
            event.preventDefault();
            event.currentTarget.focus({ preventScroll: true });
            event.currentTarget.setPointerCapture(event.pointerId);
            setStroke({ pointer: event.pointerId, from, area: null });
          }}
          onPointerMove={move} onPointerUp={end} onPointerCancel={cancelStroke} onLostPointerCapture={cancelStroke}>
          {preview ?? <div className="hq-canvas-placeholder"><span>Preview unavailable. Enter the area in pixels.</span></div>}
          {draft.areas.map((area, index) => <span key={index} className="hq-canvas-hotspot-area"
            aria-hidden="true" title={area.label} style={place(area.rect)} />)}
          {keys.every((key) => Number.isFinite(shown[key])) && shown.width > 0 && shown.height > 0 &&
            <span className="hq-canvas-hotspot-area" data-active data-invalid={!!problem || undefined} aria-hidden="true" style={place(shown)} />}
        </div>
      </div>
      <div className="hq-canvas-hotspot-controls">
        <div><strong>{draft.label}</strong><p>{w} × {h} px · Version {draft.sourceVersion}</p></div>
        <p id={`${id}-help`}>Drag to draw or click to center. Use arrows to move and Shift + arrows to resize.</p>
        <fieldset disabled={locked || !!stroke}>
          <legend>Link area in pixels</legend>
          {keys.map((key) => <TextField key={key} label={fields[key]} size="sm" multiline={false} type="number"
            aria-describedby={`${id}-notice`}
            min={key === 'x' || key === 'y' ? 0 : 0.000001} max={key === 'x' || key === 'width' ? w : h} step="any"
            value={Number.isFinite(shown[key]) ? shown[key] : ''}
            onChange={(event) => change({ ...rect, [key]: event.currentTarget.valueAsNumber })} />)}
        </fieldset>
        <span id={`${id}-position`} className="hq-sr-only" aria-live="polite">
          {keys.every((key) => Number.isFinite(rect[key])) && `X ${rect.x}, Y ${rect.y}, width ${rect.width}, height ${rect.height} pixels.`}
        </span>
        <p id={`${id}-notice`} role="status" data-error={!!(notice || problem) || undefined}>
          {notice?.message ?? problem ?? (draft.areas.length > 0 ? 'Dashed areas belong to other links.' : '')}
        </p>
      </div>
    </div>
  </Dialog></Portal>;
}
