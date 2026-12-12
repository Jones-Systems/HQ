import { isPaletteHex, isPaletteRole, PALETTE_ROLES, type PaletteColors, type PaletteOverrides, type PaletteRole } from '@hq/ui';
import tokens from '../../../../packages/hq-ui/src/tokens/hq-tokens.json';
import type { StoragePort } from '../state';

export const LIGHT_PALETTE_KEY = 'hq.palette.light.v1';

/** Keep the kit's authored light values and aliases intact until the corresponding role is edited.
 * The dark preset mixer brightens foregrounds and soft fills, so it cannot generate a light theme. */
const ROLES = {
  canvas: ['canvas'], nav: ['nav'], surface: ['surface'], raised: ['surface-raised', 'surface-overlay'],
  accent: ['accent', 'accent-strong'], onAccent: ['on-accent'], control: ['key', 'control'], controlBorder: ['border-control'],
  selected: ['surface-selected'], selectedText: ['text-selected'], text: ['text'], muted: ['text-muted'],
  accentText: ['accent-text', 'accent-on-soft'], sunken: ['surface-sunken', 'field'], border: ['border'],
  controlHover: ['key-hover', 'control-hover'], controlPressed: ['key-pressed', 'control-pressed'],
  controlBorderHover: ['border-control-hover'], disabledFill: ['control-disabled'], disabled: ['text-disabled'], subtle: ['text-subtle'],
  accentHover: ['accent-hover'], accentPressed: ['accent-pressed'], focus: ['focus'], success: ['success', 'success-on-soft'],
  warning: ['warning', 'warning-on-soft'], danger: ['danger', 'danger-on-soft'], dangerFill: ['danger-fill'], info: ['info', 'info-on-soft'],
} as const satisfies Record<PaletteRole, readonly (keyof typeof tokens.color)[]>;

export const LIGHT_COLORS: PaletteColors = Object.fromEntries(PALETTE_ROLES.map(role =>
  [role, tokens.color[ROLES[role][0]].light])) as PaletteColors;

export function readLightPalette(storage: StoragePort): PaletteOverrides {
  try {
    const value: unknown = JSON.parse(storage.getItem(LIGHT_PALETTE_KEY) ?? 'null');
    if (!value || typeof value !== 'object' || Array.isArray(value)) return {};
    return Object.fromEntries(Object.entries(value).filter(([role, color]) =>
      isPaletteRole(role) && isPaletteHex(color) && color !== LIGHT_COLORS[role]));
  } catch { return {}; }
}

export function lightTokens(overrides: PaletteOverrides): Record<string, string> {
  const result: Record<string, string> = {};
  for (const role of PALETTE_ROLES) {
    const color = overrides[role];
    if (!isPaletteHex(color)) continue;
    for (const name of ROLES[role]) result[`--hq-${name}`] = color;
  }
  return result;
}

export function setLightColor(previous: PaletteOverrides, role: PaletteRole, color: string): PaletteOverrides {
  if (!isPaletteRole(role) || !isPaletteHex(color)) return previous;
  const next = { ...previous };
  if (LIGHT_COLORS[role] === color) delete next[role];
  else next[role] = color;
  return next;
}
