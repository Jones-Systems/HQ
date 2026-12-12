import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { PaletteColors, PaletteId, PaletteOverrides, PaletteRole } from '@hq/ui';
import { persist, type StoragePort } from '../state';
import { LIGHT_COLORS, LIGHT_PALETTE_KEY, readLightPalette, setLightColor } from './light-palette';
import {
  PALETTE_KEY, activeColors, applyPalette, readPaletteState, resetPaletteColor, resetPreset, selectPreset,
  serializePaletteState, setPaletteColor, type PaletteState,
} from './palette-state';

export interface ColorEditor {
  readonly colors: PaletteColors;
  readonly overrides: PaletteOverrides;
  setColor(role: PaletteRole, color: string): void;
  resetColor(role: PaletteRole): void;
  resetPreset(): void;
}

export interface PaletteController extends ColorEditor {
  readonly state: PaletteState;
  readonly light: ColorEditor;
  /** False after a change could not be written; the change still applies for this session. */
  readonly saved: boolean;
  select(preset: PaletteId): void;
}

/**
 * Reads the stored palette once, applies it to `<html>` while the resolved theme is dark, and writes only after
 * an explicit change, so reading an old or malformed preference never overwrites it.
 */
export function usePalette(storage: StoragePort, dark: boolean, preview: PaletteId | null = null): PaletteController {
  const [state, setState] = useState(() => readPaletteState(storage));
  const [saved, setSaved] = useState(true);
  const changed = useRef(false);
  const [light, setLight] = useState(() => readLightPalette(storage));
  const [lightSaved, setLightSaved] = useState(true);
  const lightChanged = useRef(false);
  const changeLight = (role: PaletteRole, color: string) => {
    lightChanged.current = true;
    setLight(previous => setLightColor(previous, role, color));
  };
  // A preview shows another preset's colours (with that preset's own edits) without touching the stored state, so nothing
  // is written until the user keeps one. `controller.colors` therefore follows what is on screen.
  const colors = useMemo(() => activeColors(preview ? selectPreset(state, preview) : state), [state, preview]);

  useLayoutEffect(() => {
    const root = document.documentElement;
    applyPalette(root, dark ? colors : null, light);
  }, [dark, colors, light]);
  useEffect(() => () => applyPalette(document.documentElement, null), []);
  useEffect(() => {
    if (!changed.current) return;
    setSaved(persist(storage, PALETTE_KEY, serializePaletteState(state)));
  }, [storage, state]);
  useEffect(() => {
    if (lightChanged.current) setLightSaved(persist(storage, LIGHT_PALETTE_KEY, JSON.stringify(light)));
  }, [storage, light]);

  const update = useCallback((change: (previous: PaletteState) => PaletteState) => {
    changed.current = true;
    setState(change);
  }, []);
  return {
    state, colors, saved: saved && lightSaved, overrides: state.overrides[state.preset],
    light: {
      colors: { ...LIGHT_COLORS, ...light }, overrides: light, setColor: changeLight,
      resetColor: role => changeLight(role, LIGHT_COLORS[role]),
      resetPreset: () => { lightChanged.current = true; setLight({}); },
    },
    select: (preset) => update((previous) => selectPreset(previous, preset)),
    setColor: (role, color) => update((previous) => setPaletteColor(previous, role, color)),
    resetColor: (role) => update((previous) => resetPaletteColor(previous, role)),
    resetPreset: () => update(resetPreset),
  };
}
