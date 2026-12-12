import { useLayoutEffect, useState, type KeyboardEvent, type RefObject } from 'react';
import { Button, IconButton, SegmentedControl, Select, TextArea, TextField, contrastRatio, parseColor } from '@hq/ui';
import { LIMITS } from '../../../annotations/src/validate.ts';
import { editBounds, HEX, WEIGHTS, type EditFrame, type VisualEdit } from '../visual-edits.ts';

interface FieldProps {
  readonly capture: EditFrame;
  readonly locked: boolean;
  readonly edit: VisualEdit;
  readonly change: (patch: Partial<VisualEdit>, group?: string) => void;
  readonly text: RefObject<HTMLTextAreaElement | null>;
  readonly onSample: (channel: 'fill' | 'color') => void;
}

/** Keep incomplete input out of the preview. The form checks the native constraints again before saving. */
function ValueField({ label, value, min, max, onValue, prefix }: {
  label: string; value: number; min: number; max: number; onValue: (value: number) => void; prefix?: string;
}) {
  const [pending, setPending] = useState<string | null>(null);
  useLayoutEffect(() => setPending(null), [value, min, max]);
  return <TextField label={label} hideLabel={!!prefix} startAdornment={prefix} multiline={false} type="number"
    required min={min} max={max} step={1} value={pending ?? value} error={pending !== null ? `Use ${min}–${max}` : undefined}
    title={`${label} · ${min}–${max}`} onKeyDown={(event) => resetPending(event, pending, setPending)}
    onChange={({ currentTarget }) => {
      const n = currentTarget.valueAsNumber;
      if (Number.isInteger(n) && n >= min && n <= max) { setPending(null); onValue(n); }
      else setPending(currentTarget.value);
    }} />;
}

function resetPending(event: KeyboardEvent, pending: string | null, reset: (value: null) => void) {
  if (event.key === 'Escape' && pending !== null) { event.preventDefault(); reset(null); }
}

function ColorField({ label, value, onValue, sample }: {
  label: string; value: string; onValue: (value: string) => void; sample: () => void;
}) {
  const [pending, setPending] = useState<string | null>(null);
  useLayoutEffect(() => setPending(null), [value]);
  function update(raw: string) {
    const hex = raw.toUpperCase();
    if (HEX.test(hex)) { setPending(null); onValue(hex); }
    else setPending(raw);
  }
  return <div className="hqw-edit-color">
    <TextField label={label} multiline={false} spellCheck={false} maxLength={7} required
      pattern="#[0-9a-fA-F]{6}" title="Enter # and six hex digits" value={pending ?? value} error={pending !== null ? 'Use # and 6 hex digits' : undefined}
      onChange={(event) => update(event.currentTarget.value)} onKeyDown={(event) => resetPending(event, pending, setPending)}
      endAdornment={<input type="color" value={value} aria-label={'Choose ' + label.toLowerCase()}
        onChange={(event) => update(event.currentTarget.value)} />} />
    <IconButton size="sm" label={'Sample ' + label.toLowerCase() + ' from capture'} onClick={sample}
      icon={<svg viewBox="0 0 24 24"><path d="m13 7 4-4a3 3 0 0 1 4 4l-4 4m-6-6 8 8m-6-6L4 16l-1 5 5-1 9-9" /></svg>} />
  </div>;
}

const alignment = (['left', 'center', 'right'] as const).map((value, i) => ({
  value, ariaLabel: 'Align ' + value,
  label: <svg aria-hidden="true" viewBox="0 0 20 20"><path d={`M3 4h14M${3 + i * 3} 8h8M3 12h14M${3 + i * 3} 16h8`} /></svg>,
}));

export function InteractiveEditFields({ capture, edit, change, text, onSample, locked }: FieldProps) {
  const bounds = editBounds(capture);
  const { area } = edit;
  const box = area?.box;
  const contrast = contrastRatio(parseColor(edit.color), parseColor(edit.fill));
  const low = contrast < (edit.size >= 24 || (edit.size >= 19 && edit.weight >= 700) ? 3 : 4.5);
  return <>
    <TextArea label="Replacement text" readOnly={locked} ref={text} placeholder="Leave blank for fill only" rows={2} value={edit.text}
      maxLength={LIMITS.note} onChange={(event) => change({ text: event.currentTarget.value }, 'text')} />
    <fieldset disabled={locked}>
      <div className="hqw-edit-type">
        <ValueField label="Size (px)" min={1} max={512} value={edit.size} onValue={(size) => change({ size }, 'size')} />
        <Select label="Weight" value={edit.weight} onChange={(event) => change({ weight: Number(event.currentTarget.value) })}>
          {WEIGHTS.map((weight, i) => <option key={weight} value={weight}>{['Regular', 'Medium', 'Semibold', 'Bold', 'Extra bold'][i]}</option>)}
        </Select>
        <div className="hqw-edit-align">
          <span className="hq-field-label">Align</span>
          <SegmentedControl label="Text alignment" options={alignment} value={edit.align}
            onValueChange={(align) => change({ align: align as VisualEdit['align'] })} />
        </div>
      </div>
      <div className="hqw-edit-pair">
        <ColorField label="Fill" value={edit.fill} onValue={(fill) => change({ fill }, 'fill')} sample={() => onSample('fill')} />
        <ColorField label="Text color" value={edit.color} onValue={(color) => change({ color }, 'color')} sample={() => onSample('color')} />
        <ValueField label="Radius (px)" min={0} max={4096} value={edit.radius} onValue={(radius) => change({ radius }, 'radius')} />
        <div className="hqw-edit-contrast">
          <span className="hq-field-label">{low ? 'Low contrast' : 'Contrast'}</span>
          <span>{contrast.toFixed(1)} : 1</span>
        </div>
      </div>
      {box && area && <div className="hqw-edit-position">
        <div className="hqw-edit-heading">Position &amp; size <span>Document px</span></div>
        <div className="hqw-edit-pair">
          <ValueField label="X position" prefix="X" min={bounds.x} max={bounds.x + bounds.width - box.width} value={box.x}
            onValue={(x) => change({ area: { ...area, box: { ...box, x } } }, 'x')} />
          <ValueField label="Y position" prefix="Y" min={bounds.y} max={bounds.y + bounds.height - box.height} value={box.y}
            onValue={(y) => change({ area: { ...area, box: { ...box, y } } }, 'y')} />
          <ValueField label="Width" prefix="W" min={1} max={bounds.x + bounds.width - box.x} value={box.width}
            onValue={(width) => change({ area: { ...area, box: { ...box, width } } }, 'width')} />
          <ValueField label="Height" prefix="H" min={1} max={bounds.y + bounds.height - box.y} value={box.height}
            onValue={(height) => change({ area: { ...area, box: { ...box, height } } }, 'height')} />
        </div>
        <Button size="sm" variant="ghost" disabled={box.x === area.source.x && box.y === area.source.y
          && box.width === area.source.width && box.height === area.source.height}
          onClick={() => change({ area: { ...area, box: area.source } })}>Match source area</Button>
      </div>}
    </fieldset>
    <TextArea label="Comment (optional)" readOnly={locked} rows={2} value={edit.note} maxLength={LIMITS.note}
      placeholder="What should change and why?" onChange={(event) => change({ note: event.currentTarget.value }, 'note')} />
  </>;
}
