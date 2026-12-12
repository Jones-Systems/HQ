import { useState, type PointerEvent } from 'react';
import { Button, Select, TextField } from '@hq/ui';
import { drawnRect, fitsScreen, rectStyle } from '../../../flows/src/authoring.ts';
import {
  hotspotId, type Hotspot, type HotspotId, type Point, type Rect, type Screen, type ScreenPreviewPort, type TransitionTarget,
} from '../../../flows/src/contract.ts';
import { screenName } from '../../../flows/src/presentation.ts';
import { hotspotLetter } from '../../../flows/src/views.ts';

interface LinkEditorProps {
  readonly screen: Screen;
  readonly screens: readonly Screen[];
  readonly links: readonly Hotspot[];
  readonly selected: HotspotId | null;
  readonly previews: ScreenPreviewPort;
  readonly onSelect: (link: Hotspot) => void;
  readonly onEdit: (link: Hotspot, field?: string) => void;
  readonly onRemove: (id: HotspotId) => void;
}

function localPoint(event: PointerEvent<HTMLDivElement>): Point {
  const bounds = event.currentTarget.getBoundingClientRect();
  return { x: (event.clientX - bounds.left) / bounds.width, y: (event.clientY - bounds.top) / bounds.height };
}

interface Stroke {
  readonly pointer: number;
  readonly from: Point;
  readonly preview: Rect | null;
}

/** Put the letter on the roomier side of the outline. A full-height link has
 * no outside space, so clamp the offset to the visible image in that case. */
function letterStyle(rect: Rect, viewport: Screen['viewport']) {
  const above = rect.y / viewport.h;
  const below = Math.max(0, 1 - (rect.y + rect.height) / viewport.h);
  return {
    ...(rect.x <= viewport.w / 2 ? { left: 0 } : { right: 0 }),
    ...(above >= below
      ? { top: 0, translate: `0 max(-100%, ${-100 * above}cqh)` }
      : { bottom: 0, translate: `0 min(100%, ${100 * below}cqh)` }),
  };
}

/** Pointer drawing and the four number fields edit exactly the same rectangle in source CSS pixels. */
function LinkSurface({ screen, previews, links, active, onSelect, onDraw }: Pick<LinkEditorProps, 'screen' | 'previews' | 'links' | 'onSelect'> & {
  readonly active: Hotspot | undefined;
  readonly onDraw: (rect: Rect) => void;
}) {
  const [stroke, setStroke] = useState<Stroke | null>(null);
  const { viewport } = screen;
  const image = previews.previewUrl(screen);
  const begin = (event: PointerEvent<HTMLDivElement>) => {
    if (stroke || event.button !== 0 || event.isPrimary === false) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    setStroke({ pointer: event.pointerId, from: localPoint(event), preview: null });
  };
  const move = (event: PointerEvent<HTMLDivElement>) => {
    if (stroke?.pointer !== event.pointerId) return;
    setStroke({ ...stroke, preview: drawnRect(stroke.from, localPoint(event), viewport) });
  };
  const end = (event: PointerEvent<HTMLDivElement>) => {
    if (stroke?.pointer !== event.pointerId) return;
    setStroke(null);
    const to = localPoint(event);
    const rect = drawnRect(stroke.from, to, viewport);
    if (rect && rect.width >= 2 && rect.height >= 2) {
      onDraw(rect);
      return;
    }
    const x = to.x * viewport.w, y = to.y * viewport.h;
    const hit = links.findLast(({ rect: box }) => x >= box.x && x < box.x + box.width && y >= box.y && y < box.y + box.height);
    if (hit) onSelect(hit);
  };
  const cancel = (event: PointerEvent<HTMLDivElement>) => {
    if (stroke?.pointer === event.pointerId) setStroke(null);
  };
  return <div className="hqd-flow-drawing">
    <div className="hqd-flow-drawing__area">
      <div className="hqd-flow-drawing__source" data-flow-drawing={screen.id}
        style={{ aspectRatio: `${viewport.w} / ${viewport.h}`, width: `min(100%, 100cqh * ${viewport.w / viewport.h})` }}
        onPointerDown={begin} onPointerMove={move} onPointerUp={end} onPointerCancel={cancel} onLostPointerCapture={cancel}>
        {image
          ? <img data-hq-content="captured" src={image} alt={`Saved capture of ${screenName(screen)}`} draggable={false} />
          : <span className="hqd-flow-drawing__missing">{previews.unavailableReason?.(screen) || 'No saved image'}</span>}
        {links.map((item, i) => fitsScreen(item.rect, viewport) && <span key={item.id} aria-hidden="true"
          className="hqd-flow-drawing__link" data-selected={active === item} style={rectStyle(item.rect, viewport)}>
          <b style={letterStyle(item.rect, viewport)}>{hotspotLetter(i)}</b>
        </span>)}
        {stroke?.preview && <span className="hqd-flow-drawing__link is-drawing" style={rectStyle(stroke.preview, viewport)} />}
      </div>
    </div>
    <p>{viewport.w} × {viewport.h} px · {active ? 'Drag to redraw the selected link.' : 'Drag to draw a link.'}</p>
  </div>;
}

function destination(target: TransitionTarget): string {
  return target.kind === 'screen' ? `screen:${target.screenId}` : target.kind;
}

export function FlowLinkEditor({ screen, screens, links, selected, previews, onSelect, onEdit, onRemove }: LinkEditorProps) {
  const active = links.find((link) => link.id === selected) ?? links[0];
  const { w, h } = screen.viewport;
  const add = (rect?: Rect) => {
    const next = screens[screens.indexOf(screen) + 1];
    const target: TransitionTarget = next ? { kind: 'screen', screenId: next.id } : { kind: 'back' };
    const width = Math.max(1, Math.round(w * 0.6)), height = Math.min(44, Math.max(1, Math.round(h * 0.16)));
    const x = Math.floor((w - width) / 2);
    const y = Math.max(0, Math.floor(h * 0.9 - height - (height + 8) * links.length));
    onEdit({
      id: hotspotId(crypto.randomUUID()), screenId: screen.id, label: `Link ${hotspotLetter(links.length)}`,
      rect: rect ?? { x, y, width, height }, transition: { target, animation: 'instant', durationMs: 0 },
    });
  };
  const target = active?.transition.target;
  function changeTarget(value: string) {
    if (!active) return;
    const match = screens.find((item) => `screen:${item.id}` === value);
    const next: TransitionTarget = match ? { kind: 'screen', screenId: match.id } : { kind: 'back' };
    onEdit({ ...active, transition: { ...active.transition, target: next } });
  }
  return <>
    <LinkSurface key={JSON.stringify([screen.id, active?.id])} screen={screen} links={links} active={active} previews={previews} onSelect={onSelect}
      onDraw={(rect) => active ? onEdit({ ...active, rect }) : add(rect)} />
    <section className="hqd-flow-links" aria-label="Screen links">
      <div className="hqd-flow-editor__row">
        <h3>Links</h3>
        <Button size="sm" onClick={() => add()}>Add link</Button>
      </div>
      {active && target ? <>
        <Select label="Selected link" size="sm" value={active.id}
          onChange={(event) => {
            const item = links.find((link) => link.id === event.currentTarget.value);
            if (item) onSelect(item);
          }}
          options={links.map((link, i) => ({ value: link.id, label: `${hotspotLetter(i)} · ${link.label || 'Untitled'}` }))} />
        <TextField label="Link name" multiline={false} size="sm" maxLength={300} value={active.label}
          onChange={(event) => onEdit({ ...active, label: event.currentTarget.value }, 'label')} />
        <Select label="Destination" size="sm" value={destination(target)} onChange={(event) => changeTarget(event.currentTarget.value)}>
          {target.kind === 'route' && <option value="route">Route · {target.route} {target.state}</option>}
          {target.kind === 'external' && <option value="external">Exit · {target.url}</option>}
          {target.kind === 'screen' && !screens.some((item) => item.id === target.screenId) && <option value={destination(target)}>Missing screen</option>}
          {screens.map((item, i) => <option key={item.id} value={`screen:${item.id}`}>{i + 1} · {screenName(item)}</option>)}
          <option value="back">Back in link history</option>
        </Select>
        <fieldset className="hqd-flow-links__bounds">
          <legend>Link area in pixels</legend>
          {(['x', 'y', 'width', 'height'] as const).map((key) => <TextField key={key} multiline={false} size="sm" type="number"
            label={{ x: 'X', y: 'Y', width: 'Width', height: 'Height' }[key]}
            min={key === 'x' || key === 'y' ? 0 : 0.000001} step="any" max={key === 'x' || key === 'width' ? w : h}
            value={Number.isFinite(active.rect[key]) ? active.rect[key] : ''}
            onChange={(event) => onEdit({ ...active, rect: { ...active.rect, [key]: event.currentTarget.valueAsNumber } }, key)} />)}
        </fieldset>
        <Button variant="danger-ghost" size="sm" onClick={() => onRemove(active.id)}>Remove link</Button>
      </> : <p>Draw on the screen or add a link and enter its position. You can step through the flow without links.</p>}
    </section>
  </>;
}
