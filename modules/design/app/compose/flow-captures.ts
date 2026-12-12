/**
 * Saved flow screens name their capture by digest. The desktop preview host stores each coherent
 * capture's PNG in the Design blob store under that same digest, so a screen's image is read back by
 * exact digest only. Bytes are re-hashed here; nothing is matched by route, title or recency.
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import type { Screen, ScreenId, ScreenPreviewPort } from '../../flows/src/contract.ts';
import { sha256Hex } from './canonical.ts';
import { imageDataUrl } from '../sections/references/images.ts';

export type CaptureReader = (digest: string) => Promise<Uint8Array | null>;
export type CaptureState = { readonly status: 'loading' } | { readonly status: 'ready'; readonly url: string } | { readonly status: 'missing' | 'unreadable' };

const DIGEST = /^sha256:[0-9a-f]{64}$/u;
const PNG = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];

export const CAPTURE_REASONS = {
  none: 'No capture was saved for this screen.',
  loading: 'Loading the saved capture…',
  missing: 'The saved capture image is not stored on this device.',
  unreadable: 'The saved capture image could not be read.',
  unavailable: 'Saved capture images are unavailable here.',
} as const;

/** Reads one capture by exact digest; bytes must be a PNG whose SHA-256 is that digest. */
export async function readCapture(read: CaptureReader, digest: string): Promise<CaptureState> {
  try {
    const bytes = await read(digest);
    if (bytes === null) return { status: 'missing' };
    if (!PNG.every((byte, n) => bytes[n] === byte) || `sha256:${await sha256Hex(bytes)}` !== digest) return { status: 'unreadable' };
    return { status: 'ready', url: imageDataUrl(bytes, 'image/png') };
  } catch { return { status: 'unreadable' }; }
}

/** Only retain the active flow's captures, with the selected screen first. A late read cannot repopulate an older selection. */
export function useFlowCapturePreviews(screens: readonly Screen[], read: CaptureReader | null, preferred?: ScreenId): ScreenPreviewPort {
  const wanted = useMemo(() => {
    const first = screens.find((screen) => screen.id === preferred)?.captureDigest;
    return [...new Set([first, ...screens.map((screen) => screen.captureDigest)]
      .filter((digest): digest is string => !!digest && DIGEST.test(digest)))].join(',');
  }, [screens, preferred]);
  const [snapshot, setSnapshot] = useState({ read, states: new Map<string, CaptureState>() });
  const queue = useRef(Promise.resolve());
  useEffect(() => {
    let current = true;
    const requested = new Set(wanted ? wanted.split(',') : []);
    const states = new Map<string, CaptureState>();
    if (read === snapshot.read) {
      for (const [digest, result] of snapshot.states) if (requested.has(digest)) states.set(digest, result);
    }
    if (read !== snapshot.read || states.size !== snapshot.states.size) setSnapshot({ read, states: new Map(states) });
    if (!read) return;
    // One serial reader per view. Reordering or changing flows abandons the previous queue after its in-flight read.
    queue.current = queue.current.then(async () => {
      for (const digest of requested) {
        if (!current) return;
        if (states.has(digest)) continue;
        const state = await readCapture(read, digest);
        if (!current) return;
        states.set(digest, state);
        setSnapshot({ read, states: new Map(states) });
      }
    });
    return () => { current = false; };
  }, [wanted, read]);
  const captures = snapshot.read === read ? snapshot.states : undefined;
  return useMemo((): ScreenPreviewPort => ({
    label: read ? 'Saved captures on this device' : 'Saved capture images unavailable',
    previewUrl(screen) {
      const state = screen.captureDigest === undefined ? undefined : captures?.get(screen.captureDigest);
      return state?.status === 'ready' ? state.url : null;
    },
    unavailableReason(screen) {
      if (screen.captureDigest === undefined || !DIGEST.test(screen.captureDigest)) return CAPTURE_REASONS.none;
      if (!read) return CAPTURE_REASONS.unavailable;
      const state = captures?.get(screen.captureDigest);
      return state === undefined || state.status === 'loading' ? CAPTURE_REASONS.loading : state.status === 'ready' ? '' : CAPTURE_REASONS[state.status];
    },
  }), [captures, read]);
}
