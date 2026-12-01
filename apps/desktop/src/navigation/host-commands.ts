import type { HostCommand } from '@hq/ui';
import type { Chord } from './platform';

/**
 * A command a module hands to the shell's one palette: `HostCommand` from `@hq/ui`'s command registry
 * (`useRegisterCommands(scope, commands)`), widened so the palette also takes a ready key chord. The shell lists
 * whatever is registered without knowing which module registered it. A module never mounts a palette of its own.
 */
export interface HostCommandLike {
  readonly id: string;
  readonly title: string;
  /** Heading the command is listed under. Commands without one are listed under "Commands". */
  readonly group?: string;
  /** Extra words the search matches. */
  readonly keywords?: readonly string[];
  /** The key chord the module already handles, shown beside the title. Text such as `Mod+Shift+P`, or a ready chord. */
  readonly shortcut?: string | Chord;
  /** When present the command is listed but cannot run, and this is why (and, ideally, how to enable it). */
  readonly disabledReason?: string;
  run(): void;
}

/** Compile-time check that every registered `HostCommand` is something the palette accepts. */
export const asPaletteCommand = (command: HostCommand): HostCommandLike => command;

export const HOST_GROUP_FALLBACK = 'Commands';
export const hostGroupId = (group: string | undefined): string => `host:${(group ?? HOST_GROUP_FALLBACK).trim().toLowerCase()}`;

const MOD = new Set(['mod', 'cmd', 'command', 'meta', 'ctrl', 'control']);
const ALT = new Set(['alt', 'option', 'opt']);
const NAMED_KEYS: Readonly<Record<string, string>> = {
  left: 'ArrowLeft', right: 'ArrowRight', up: 'ArrowUp', down: 'ArrowDown', esc: 'Escape', escape: 'Escape', enter: 'Enter', return: 'Enter',
  arrowleft: 'ArrowLeft', arrowright: 'ArrowRight', arrowup: 'ArrowUp', arrowdown: 'ArrowDown', backslash: '\\', comma: ',', space: 'Space', tab: 'Tab',
};

/** A chord from text like `Mod+Shift+P` or `Alt+ArrowLeft`; `null` when it does not read as one (the raw text is then shown). */
export function parseShortcut(value: string | Chord): Chord | null {
  if (typeof value !== 'string') return value;
  const tokens = value.split('+').map(token => token.trim()).filter(Boolean);
  if (tokens.length === 0) return null;
  const key = tokens.at(-1)!;
  let mod = false; let alt = false; let shift = false;
  for (const token of tokens.slice(0, -1)) {
    const lower = token.toLowerCase();
    if (MOD.has(lower)) mod = true; else if (ALT.has(lower)) alt = true; else if (lower === 'shift') shift = true; else return null;
  }
  const lower = key.toLowerCase();
  const named = NAMED_KEYS[lower];
  if (!named && key.length !== 1) return null;
  return { ...(mod ? { mod: true } : {}), ...(alt ? { alt: true } : {}), ...(shift ? { shift: true } : {}), key: named ?? lower };
}
