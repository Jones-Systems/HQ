import { useEffect, useId, useRef, useState, type CSSProperties, type KeyboardEvent } from 'react';
import {
  Button, PALETTE_IDS, PALETTE_PRESETS, PALETTE_ROLE_INFO, PALETTE_ROLES, normalizeHex, paletteTokens, weakestContrast,
  type PaletteColors, type PaletteId, type PaletteRole,
} from '@hq/ui';
import { DESKTOP_DEFAULT_PALETTE, isEdited } from './palette-state';
import type { ColorEditor, PaletteController } from './usePalette';
import { ActionButton, Disclosure, Icon, Panel, Row, useDisclosure } from '../settings/parts';
import './appearance.css';

const PRIMARY_GROUPS = ['Backgrounds', 'Buttons and accent', 'Selection', 'Text'] as const;
const SWATCH_ROLES = ['canvas', 'surface', 'raised', 'accent', 'text'] as const satisfies readonly PaletteRole[];
const roleLabel = (role: PaletteRole | 'white') => role === 'white' ? 'white text' : PALETTE_ROLE_INFO[role].label.toLowerCase();
const editedCount = (overrides: Readonly<Record<string, string | undefined>>) => Object.keys(overrides).length;
const ratio = (value: number) => `${(Math.floor(value * 10) / 10).toFixed(1)}:1`;

function ContrastNote({ colors, role, id }: { colors: PaletteColors; role: PaletteRole; id: string }) {
  const weakest = weakestContrast(colors, role);
  if (!weakest) return null;
  const other = weakest.fg === role ? weakest.on : weakest.fg;
  const pair = `Lowest contrast with ${roleLabel(other)}`;
  // A passing pair says how well, in a word: AAA for text at 7:1 or more, AA for text that clears 4.5:1, "Meets 3:1" for edges and
  // indicators, which have no AA/AAA level. A failing one keeps its warning (a ▲ before the words, so colour is never the only cue).
  const word = weakest.min >= 4.5 ? (weakest.ratio >= 7 ? 'AAA' : 'AA') : `Meets ${weakest.min}:1`;
  return weakest.pass
    ? <span id={id} className="palette-contrast" title={pair}>{ratio(weakest.ratio)} · {word}<span className="hq-sr-only"> {pair}</span></span>
    : <span id={id} className="palette-contrast is-low" title={pair}>Low contrast {ratio(weakest.ratio)}, needs {weakest.min}:1<span className="hq-sr-only"> {pair}</span></span>;
}

function ColorRow({ palette, role, light }: { palette: ColorEditor; role: PaletteRole; light: boolean }) {
  const id = useId();
  const label = light ? `Light ${PALETTE_ROLE_INFO[role].label.toLowerCase()}` : PALETTE_ROLE_INFO[role].label;
  const value = palette.colors[role];
  const overridden = role in palette.overrides;
  const [draft, setDraft] = useState(value);
  const [invalid, setInvalid] = useState(false);
  useEffect(() => { setDraft(value); setInvalid(false); }, [value]);
  const commit = () => {
    const color = normalizeHex(draft);
    if (color) { palette.setColor(role, color); setDraft(color); setInvalid(false); } else setInvalid(true);
  };
  return <div className="palette-color" role="group" aria-labelledby={`${id}-label`}>
    <span id={`${id}-label`} className="palette-color-label">{label}{overridden && <span className="palette-edited"> · Edited</span>}</span>
    <span className="palette-color-inputs">
      <input type="color" aria-label={`${label} color picker`} value={value.toLowerCase()}
        onChange={event => { const color = normalizeHex(event.target.value); if (color) palette.setColor(role, color); }} />
      <input type="text" className="palette-hex" aria-label={`${label} hex value`} value={draft} maxLength={7}
        spellCheck={false} autoComplete="off" aria-invalid={invalid || undefined} aria-describedby={invalid ? `${id}-error` : `${id}-contrast`}
        onChange={event => {
          const text = event.target.value; setDraft(text);
          const color = /^#?[0-9a-f]{6}$/i.test(text.trim()) ? normalizeHex(text) : null;
          if (color) { palette.setColor(role, color); setInvalid(false); }
        }}
        onBlur={commit} onKeyDown={event => { if (event.key === 'Enter') { event.preventDefault(); commit(); } }} />
    </span>
    <span className="palette-color-meta">
      {invalid
        ? <span id={`${id}-error`} className="palette-contrast is-low" role="status">Use a hex color like #3E3A36. Still using {value}.</span>
        : <ContrastNote colors={palette.colors} role={role} id={`${id}-contrast`} />}
      {overridden && <Button size="sm" variant="ghost" aria-label={`Reset ${label}`} onClick={() => palette.resetColor(role)}>Reset</Button>}
    </span>
  </div>;
}

function PalettePreview({ colors }: { colors: PaletteColors }) {
  const style = { ...paletteTokens(colors), colorScheme: 'dark' } as CSSProperties;
  return <div className="palette-preview" data-hq-token-scope="" style={style} inert>
    <div className="palette-preview-nav">
      <span className="palette-preview-item is-selected">Projects</span>
      <span className="palette-preview-item">References</span>
      <span className="palette-preview-item">Flows</span>
    </div>
    <div className="palette-preview-body">
      <strong>Review</strong>
      <span className="palette-preview-muted">Secondary text and metadata</span>
      <span className="palette-preview-actions">
        <Button size="sm" variant="primary">Primary</Button>
        <Button size="sm">Secondary</Button>
        <Button size="sm" aria-pressed>Selected</Button>
        <Button size="sm" disabled>Disabled</Button>
      </span>
      <span className="palette-preview-link">Accent text</span>
    </div>
  </div>;
}

function ColorFields({ palette, light = false }: { palette: ColorEditor; light?: boolean }) {
  return <>
    {PRIMARY_GROUPS.map(group => <fieldset key={group} className="palette-group">
      <legend>{group}</legend>
      {PALETTE_ROLES.filter(role => PALETTE_ROLE_INFO[role].group === group).map(role => <ColorRow key={role} palette={palette} role={role} light={light} />)}
    </fieldset>)}
    <details className="palette-more">
      <summary>More colors</summary>
      <p>Hover, pressed, disabled, focus and status colors. {!light && 'Overlays, tints and text-selection highlights follow these colors automatically.'}</p>
      <div className="palette-group">{PALETTE_ROLES.filter(role => PALETTE_ROLE_INFO[role].group === 'More colors').map(role => <ColorRow key={role} palette={palette} role={role} light={light} />)}</div>
    </details>
  </>;
}

function LightEditor({ palette }: { palette: ColorEditor }) {
  const disclosure = useDisclosure(false);
  const [confirmReset, setConfirmReset] = useState(false);
  const edited = Object.keys(palette.overrides).length;
  return <Row title="Light colors" description={edited ? `${edited} light ${edited === 1 ? 'color' : 'colors'} edited.` : 'Used whenever HQ is light.'}
    control={<ActionButton ref={disclosure.trigger} size="sm" variant="ghost" aria-expanded={disclosure.open} aria-controls="light-editor"
      onClick={() => { disclosure.toggle(); setConfirmReset(false); }}>
      <span>{disclosure.open ? 'Hide light colors' : 'Edit light colors'}</span><Icon name="chevron" className="settings-chevron" />
    </ActionButton>}>
    <Disclosure open={disclosure.open} id="light-editor" label="Light theme colors">
      <section className="palette-editor" aria-label="Light colors">
        <div className="palette-editor-head">
          <h4>Light colors</h4>
          <ActionButton size="sm" reason={edited ? null : 'Change a light color before resetting.'} onClick={() => setConfirmReset(true)}>Reset light colors</ActionButton>
        </div>
        {confirmReset && <div className="palette-confirm" role="group" aria-label="Confirm light color reset">
          <p>Restore all light colors? Dark palettes keep their edits.</p>
          <span className="palette-confirm-actions">
            <Button size="sm" variant="primary" onClick={() => { palette.resetPreset(); setConfirmReset(false); }}>Restore light colors</Button>
            <Button size="sm" onClick={() => setConfirmReset(false)}>Cancel</Button>
          </span>
        </div>}
        <ColorFields palette={palette} light />
      </section>
    </Disclosure>
  </Row>;
}
export function PaletteSettings({ palette, dark }: { palette: PaletteController; dark: boolean }) {
  const preset = PALETTE_PRESETS[palette.state.preset];
  const [confirmReset, setConfirmReset] = useState(false);
  const cards = useRef(new Map<PaletteId, HTMLButtonElement>());
  const edited = isEdited(palette.state, palette.state.preset);
  const customize = useDisclosure(edited);
  const { open: customizing } = customize;
  useEffect(() => { setConfirmReset(false); }, [palette.state.preset]);
  const [seen, setSeen] = useState(palette.state.preset);
  if (seen !== palette.state.preset) { setSeen(palette.state.preset); if (edited && !customizing) customize.toggle(); }
  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const step = event.key === 'ArrowRight' || event.key === 'ArrowDown' ? 1 : event.key === 'ArrowLeft' || event.key === 'ArrowUp' ? -1 : 0;
    if (!step) return;
    event.preventDefault();
    const next = PALETTE_IDS[(PALETTE_IDS.indexOf(palette.state.preset) + step + PALETTE_IDS.length) % PALETTE_IDS.length]!;
    palette.select(next); cards.current.get(next)?.focus();
  };
  return <Panel className="palette-settings">
    <Row id="settings-anchor-dark-palette" title="Dark palette" description="Used whenever HQ is dark. The same controls and selection styles work across all four palettes.">
      {/* Both sentences always occupy the same cell, so the page keeps its height when the theme flips between light and dark. */}
      <p className="palette-note settings-row-note">
        <span className="palette-note-line" {...(dark ? { 'aria-hidden': true } : {})}>HQ is light right now. Choose Dark, or System on a dark device, to see this palette across HQ.</span>
        <span className="palette-note-line" {...(dark ? {} : { 'aria-hidden': true })}>HQ is dark right now, so this palette is showing across HQ.</span>
      </p>
    </Row>
    <div className="palette-body">
      <div className="palette-presets" role="radiogroup" aria-label="Dark palette" onKeyDown={onKeyDown}>
        {PALETTE_IDS.map(id => {
          const item = PALETTE_PRESETS[id];
          const selected = id === palette.state.preset;
          const colors = id === palette.state.preset ? palette.colors : item.colors;
          return <button key={id} type="button" role="radio" aria-checked={selected} tabIndex={selected ? 0 : -1}
            className="palette-card" ref={element => { if (element) cards.current.set(id, element); else cards.current.delete(id); }}
            onClick={() => palette.select(id)}>
            <span className="palette-swatches" aria-hidden="true">{SWATCH_ROLES.map(role => <i key={role} style={{ background: colors[role] }} />)}</span>
            <span className="palette-card-copy">
              <strong>{item.name}</strong>
              <small>{item.description}</small>
              <small className="palette-card-tags">{[id === DESKTOP_DEFAULT_PALETTE ? 'Default' : null, selected ? 'Selected' : null,
                editedCount(palette.state.overrides[id]) > 0 ? `${editedCount(palette.state.overrides[id])} ${editedCount(palette.state.overrides[id]) === 1 ? 'color' : 'colors'} edited` : null].filter(Boolean).join(' · ')}</small>
            </span>
          </button>;
        })}
      </div>
      <PalettePreview colors={palette.colors} />
      {!palette.saved && <p className="palette-save-failed" role="alert">Palette changes apply now but could not be saved. Local storage is unavailable, so they will be lost when HQ restarts.</p>}
    </div>
    <Row id="settings-anchor-customize" title="Customize colors" description={edited ? `${preset.name} has your edits.` : `Fine-tune every color of ${preset.name}.`}
      control={<ActionButton ref={customize.trigger} size="sm" variant="ghost" aria-expanded={customizing} aria-controls="palette-editor" onClick={customize.toggle}>
        <span>{customizing ? 'Hide colors' : 'Customize colors'}</span><Icon name="chevron" className="settings-chevron" />
      </ActionButton>}>
      <Disclosure open={customizing} id="palette-editor" label={`${preset.name} colors`}>
        <section className="palette-editor" aria-label={`${preset.name} colors`}>
          <div className="palette-editor-head">
            <h4>{preset.name} colors</h4>
            <ActionButton size="sm" reason={edited ? null : preset.name + ' has no edits to reset. Change a color below first.'} onClick={() => setConfirmReset(true)}>Reset {preset.name}</ActionButton>
          </div>
          {confirmReset && <div className="palette-confirm" role="group" aria-label={`Confirm reset of ${preset.name}`}>
            <p>Restore {preset.name} to its original colors? Edits to other palettes stay.</p>
            <span className="palette-confirm-actions">
              <Button size="sm" variant="primary" onClick={() => { palette.resetPreset(); setConfirmReset(false); }}>Restore original colors</Button>
              <Button size="sm" onClick={() => setConfirmReset(false)}>Cancel</Button>
            </span>
          </div>}
          <ColorFields palette={palette} />
        </section>
      </Disclosure>
    </Row>
    <LightEditor palette={palette.light} />
  </Panel>;
}
