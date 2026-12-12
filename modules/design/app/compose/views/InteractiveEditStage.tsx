import { useId, useLayoutEffect, useRef, useState, type KeyboardEvent, type PointerEvent, type RefObject } from 'react';
import { Button, IconButton, SegmentedControl, Select } from '@hq/ui';
import type { CaptureRecord } from '@hq/contracts/preview';
import type { Point, Rect } from '../../../annotations/src/contract.ts';
import { rectFromPoints, sourceToOverlayPoint, sourceToOverlayRect } from '../../../annotations/src/geometry.ts';
import type { Handle } from '../../../annotations/src/marks.ts';
import { surfaceProps } from '../../../ui/src/theme.ts';
import { capturePoint, isViewportImage } from '../preview-frame.ts';
import { adjustBox, editPoint, selectArea, type EditArea, type VisualEdit } from '../visual-edits.ts';

interface StageProps {
  readonly capture: CaptureRecord;
  readonly image: string;
  readonly loaded: boolean | null;
  readonly edit: VisualEdit;
  readonly board: RefObject<HTMLButtonElement | null>;
  readonly disabled: boolean;
  readonly original: boolean;
  readonly canRedraw: boolean;
  readonly sample: 'fill' | 'color' | null;
  readonly onSample: (hex: string | null) => void;
  readonly undo?: () => void;
  readonly redo?: () => void;
  readonly onCompare: (original: boolean) => void;
  readonly onLoad: (valid: boolean) => void;
  readonly onArea: (area: EditArea | null) => void;
  readonly onType: () => void;
}

const corners = ['nw', 'ne', 'sw', 'se'] as const;
const steps: Record<string, Point> = {
  ArrowLeft: { x: -1, y: 0 }, ArrowRight: { x: 1, y: 0 }, ArrowUp: { x: 0, y: -1 }, ArrowDown: { x: 0, y: 1 },
};
type Drag = { id: number; start: Point; handle: Handle | null };

/** Read just one opaque pixel from the original saved PNG, never the composed board or desktop. */
function colorAt(capture: CaptureRecord, image: HTMLImageElement, at: Point): string | null {
  if (!isViewportImage(capture, image.naturalWidth, image.naturalHeight)) return null;
  const x = Math.min(image.naturalWidth - 1, Math.floor((at.x - capture.scroll.x) * capture.viewport.dpr));
  const y = Math.min(image.naturalHeight - 1, Math.floor((at.y - capture.scroll.y) * capture.viewport.dpr));
  try {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 1;
    const context = canvas.getContext('2d');
    if (!context) return null;
    context.drawImage(image, x, y, 1, 1, 0, 0, 1, 1);
    const pixel = context.getImageData(0, 0, 1, 1).data;
    if (pixel[3] !== 255) return null;
    return '#' + Array.from(pixel.slice(0, 3), (channel) => channel.toString(16).padStart(2, '0')).join('').toUpperCase();
  } catch {
    return null;
  }
}

/** Keep layout, wrapping and the radius in source CSS pixels. Only the finished patch is scaled for display. */
function Patch({ edit, box, zoom, onClip }: { edit: VisualEdit; box: Rect; zoom: number; onClip: (clipped: boolean) => void }) {
  const content = useRef<HTMLSpanElement>(null);
  useLayoutEffect(() => {
    const node = content.current;
    if (node) onClip(node.offsetHeight > box.height || node.scrollWidth > box.width);
  }, [edit.text, edit.size, edit.weight, box.width, box.height, onClip]);
  return <span className="hqw-edit-clip" aria-hidden="true">
    <span className="hqw-edit-patch" style={{
      width: box.width, height: box.height, transform: `scale(${zoom})`, borderRadius: edit.radius,
      backgroundColor: edit.fill, color: edit.color, fontSize: edit.size, fontWeight: edit.weight, textAlign: edit.align,
    }}><span ref={content}>{edit.text}</span></span>
  </span>;
}

export function InteractiveEditStage({ capture, image, loaded, edit, board, disabled, original, canRedraw, sample, onSample, undo, redo,
  onCompare, onLoad, onArea, onType }: StageProps) {
  const { viewport, scroll } = capture;
  const { area } = edit;
  const hint = useId();
  const scroller = useRef<HTMLDivElement>(null);
  const photo = useRef<HTMLImageElement>(null);
  const marker = useRef<HTMLSpanElement>(null);
  const [sampleFailed, setSampleFailed] = useState(false);
  const [fit, setFit] = useState(1);
  const [scale, setScale] = useState('fit');
  const [clipped, setClipped] = useState(false);
  const zoom = scale === 'fit' ? fit : Number(scale);
  const [cursor, setCursor] = useState(() => editPoint(capture, { x: scroll.x + viewport.w / 2, y: scroll.y + viewport.h / 2 }));
  const [corner, setCorner] = useState<Point | null>(null);
  const [drag, setDrag] = useState<Drag | null>(null);
  const locked = disabled || original;

  useLayoutEffect(() => {
    const node = scroller.current;
    if (!node) return;
    const measure = () => {
      const width = node.clientWidth - 32, height = node.clientHeight - 32;
      if (width > 0 && height > 0) setFit(Math.min(1, width / viewport.w, height / viewport.h));
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(node);
    return () => observer.disconnect();
  }, [viewport]);
  useLayoutEffect(() => {
    const node = scroller.current;
    if (!node || scale === 'fit') return;
    const box = area?.box;
    const center = box ? { x: box.x + box.width / 2, y: box.y + box.height / 2 } : cursor;
    node.scrollLeft = (center.x - scroll.x) * zoom + 16 - node.clientWidth / 2;
    node.scrollTop = (center.y - scroll.y) * zoom + 16 - node.clientHeight / 2;
  }, [scale]);
  useLayoutEffect(() => { setDrag(null); setCorner(null); }, [area, locked, scale, sample]);
  useLayoutEffect(() => {
    setSampleFailed(false);
    if (sample) board.current?.focus({ preventScroll: true });
  }, [sample, board]);
  useLayoutEffect(() => {
    if (scale !== 'fit' && !drag && document.activeElement === board.current) {
      marker.current?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    }
  }, [area, cursor, scale, drag, sample, board]);

  function locate(event: { clientX: number; clientY: number }) {
    const bounds = photo.current?.getBoundingClientRect();
    return bounds && capturePoint(capture, bounds, { x: event.clientX, y: event.clientY });
  }

  function begin(event: PointerEvent<HTMLButtonElement>) {
    if (locked || sample || drag || !event.isPrimary || event.button !== 0) return;
    const point = locate(event);
    if (!point) return;
    const at = editPoint(capture, point);
    const part = event.target instanceof Element && event.target.closest('[data-adjust]')?.getAttribute('data-adjust');
    const handle = part === 'move' ? part : corners.find((key) => key === part);
    if (area && !handle) return;
    event.currentTarget.focus({ preventScroll: true });
    event.currentTarget.setPointerCapture(event.pointerId);
    setDrag({ id: event.pointerId, start: at, handle: handle ?? null });
    setCursor(at);
  }

  function adjusted(at: Point) {
    return drag?.handle && area ? adjustBox(capture, area, drag.handle, { x: at.x - drag.start.x, y: at.y - drag.start.y }) : area;
  }

  function choose(start: Point | null, at: Point) {
    const next = start && selectArea(capture, start, at);
    if (next) { setCorner(null); onArea(next); }
    else setCorner(at);
  }

  function finish(event: PointerEvent<HTMLButtonElement>) {
    if (!drag || drag.id !== event.pointerId) return;
    setDrag(null);
    const point = locate(event);
    if (locked || !point) return;
    const at = editPoint(capture, point);
    setCursor(at);
    if (area) onArea(adjusted(at));
    else choose(corner ?? drag.start, at);
  }

  function cancel(event: PointerEvent<HTMLButtonElement>) {
    if (drag?.id === event.pointerId) setDrag(null);
  }

  function activate(at: Point) {
    if (sample) {
      const hex = photo.current && colorAt(capture, photo.current, at);
      if (hex) onSample(hex);
      else setSampleFailed(true);
    } else if (area) onType();
    else choose(corner, at);
  }

  function keyDown(event: KeyboardEvent<HTMLButtonElement>) {
    if (event.key === 'Escape' && (drag || corner)) {
      event.preventDefault(); setDrag(null); setCorner(null); return;
    }
    if (locked || drag || event.ctrlKey || event.metaKey) return;
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      if (!event.repeat) activate(cursor);
      return;
    }
    const step = steps[event.key];
    if (!step) return;
    event.preventDefault();
    const n = event.shiftKey ? 10 : 1;
    const delta = { x: step.x * n, y: step.y * n };
    if (area && !sample) onArea(adjustBox(capture, area, event.altKey ? 'se' : 'move', delta));
    else setCursor(editPoint(capture, { x: cursor.x + delta.x, y: cursor.y + delta.y }));
  }

  const frame = { scroll, viewport, zoom };
  function place(rect: Rect) {
    const { x, y, width, height } = sourceToOverlayRect(rect, frame);
    return { left: x, top: y, width, height };
  }
  const start = corner ?? drag?.start;
  const box = sample ? undefined : adjusted(cursor)?.box;
  const at = sourceToOverlayPoint(cursor, frame);
  const guidance = loaded === false ? 'Check the image dimensions before editing.'
    : sample && sampleFailed ? 'Couldn’t read that color. Choose an opaque pixel or enter a hex value instead.'
    : sample ? 'Click the original image or use arrows and Enter to sample ' + (sample === 'fill' ? 'fill.' : 'text color.')
    : original ? 'Original capture. Switch to Mockup to keep editing.'
    : box && clipped ? 'Text is clipped. Enlarge the box or reduce the font size.'
    : box ? 'Drag to move or resize. Arrows move, Option + arrows resize, Shift steps 10 px. Enter edits text.'
    : start ? 'Choose the opposite corner. Escape clears the first corner.'
    : 'Drag over an area, or use the arrow keys and press Enter at each corner.';

  return <div className="hqw-edit-stage">
    <div className="hqw-edit-toolbar">
      <IconButton label="Undo visual edit" title="Undo (⌘Z)" disabled={!undo || !!drag} onClick={undo}
        icon={<svg viewBox="0 0 24 24"><path d="M9 5 3 11l6 6M3 11h11a7 7 0 0 1 7 7" /></svg>} />
      <IconButton label="Redo visual edit" title="Redo (⇧⌘Z)" disabled={!redo || !!drag} onClick={redo}
        icon={<svg viewBox="0 0 24 24"><path d="m15 5 6 6-6 6m6-6H10a7 7 0 0 0-7 7" /></svg>} />
      <Select label="Mockup zoom" hideLabel value={scale} onChange={(event) => setScale(event.target.value)}>
        <option value="fit">Fit · {Math.round(fit * 100)}%</option><option value="1">100%</option><option value="2">200%</option>
      </Select>
      <SegmentedControl label="Compare capture" disabled={!!sample} value={original || sample ? 'original' : 'mockup'} onValueChange={(value) => onCompare(value === 'original')}
        options={[{ value: 'original', label: 'Original' }, { value: 'mockup', label: 'Mockup' }]} />
    </div>
    <div className="hqw-edit-scroller" ref={scroller}>
      <button type="button" className="hqw-edit-board" ref={board} aria-label="Edit captured image" aria-describedby={hint}
        style={{ width: viewport.w * zoom, height: viewport.h * zoom }} aria-disabled={locked} data-selecting={!area || !!sample || undefined}
        onKeyDown={keyDown} onPointerDown={begin} onPointerUp={finish} onPointerCancel={cancel} onLostPointerCapture={cancel}
        onDoubleClick={() => { if (!locked && !sample && area) onType(); }}
        onPointerMove={(event) => {
          if (locked || sample || (drag ? event.pointerId !== drag.id : !corner)) return;
          const at = locate(event);
          if (at) setCursor(editPoint(capture, at));
        }} onClick={(event) => {
          if (locked) return;
          if (event.detail === 0) activate(cursor);
          else if (sample) {
            const at = locate(event);
            if (at) activate(at);
          }
        }}>
        <img ref={photo} {...surfaceProps('capture')} draggable={false} src={image} alt={'Saved capture of ' + capture.route + capture.state}
          hidden={loaded === false}
          onLoad={({ currentTarget }) => onLoad(isViewportImage(capture, currentTarget.naturalWidth, currentTarget.naturalHeight))}
          onError={() => onLoad(false)} />
        {loaded === false && <span>Capture image unavailable</span>}
        {loaded && !original && (box && area ? <>
          <span aria-hidden="true" className="hqw-edit-source" style={place(area.source)} />
          <span ref={marker} className="hqw-edit-selection" data-adjust="move" style={place(box)}>
            <Patch edit={edit} box={box} zoom={zoom} onClip={setClipped} />
            {corners.map((key) => <span aria-hidden="true" key={key} data-adjust={key} />)}
          </span>
        </> : <>
          {start && <span className="hqw-edit-source" style={place(rectFromPoints(start, cursor))} />}
          <span ref={marker} className="hqw-edit-cursor" style={{ left: at.x, top: at.y }} />
        </>)}
      </button>
    </div>
    <div className="hqw-edit-help">
      <span id={hint} aria-live="polite" data-clipped={!!box && clipped && !original || undefined}>{guidance}</span>
      {sample && <Button size="sm" variant="ghost" onClick={() => onSample(null)}>Stop sampling</Button>}
      {box && canRedraw && !original && <Button size="sm" variant="ghost" disabled={disabled}
        onClick={() => { onArea(null); board.current?.focus(); }}>Redraw area</Button>}
      <span className="hq-sr-only" role="status">{!original && (box ? `Box at ${box.x}, ${box.y}, ${box.width} by ${box.height}` : `Cursor at ${cursor.x}, ${cursor.y}`)}</span>
    </div>
  </div>;
}
