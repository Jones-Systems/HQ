// @vitest-environment happy-dom
import { act, renderHook } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { PALETTE_PRESETS, type PaletteId } from '@hq/ui';
import { usePalette } from './usePalette';
import type { StoragePort } from '../state';

afterEach(() => { document.documentElement.removeAttribute('style'); });

const store = () => { const setItem = vi.fn(); const port: StoragePort = { getItem: () => null, setItem }; return { port, setItem }; };

it('shows a previewed palette without writing anything, and the stored choice is untouched', () => {
  const { port, setItem } = store();
  const { result, rerender } = renderHook(({ preview }: { preview: PaletteId | null }) => usePalette(port, true, preview), { initialProps: { preview: null as PaletteId | null } });
  const kept = result.current.state.preset;
  rerender({ preview: 'harbor' });
  expect(result.current.colors.canvas).toBe(PALETTE_PRESETS.harbor.colors.canvas);
  expect(result.current.state.preset).toBe(kept);
  rerender({ preview: null });
  expect(result.current.colors.canvas).toBe(PALETTE_PRESETS[kept].colors.canvas);
  expect(setItem).not.toHaveBeenCalled();
});

it('keeps a palette only when it is selected, and then writes it once', () => {
  const { port, setItem } = store();
  const { result } = renderHook(() => usePalette(port, true, null));
  act(() => { result.current.select('sage'); });
  expect(result.current.state.preset).toBe('sage');
  expect(setItem).toHaveBeenCalledTimes(1);
});
