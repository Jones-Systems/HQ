import { crc32 } from 'node:zlib';
import { Refusal, STUDIO_BUILD_LIMITS as limits } from './files.js';

const signature = [137, 80, 78, 71, 13, 10, 26, 10];
const depths: Record<number, number[]> = { 0: [1, 2, 4, 8, 16], 2: [8, 16], 3: [1, 2, 4, 8], 4: [8, 16], 6: [8, 16] };

/** Check static PNG framing and CRCs without inflating untrusted IDAT or ancillary data in main. */
export function pngSize(bytes: Uint8Array): { w: number; h: number } {
  const invalid = () => new Refusal('invalid-png');
  if (bytes.length < 33 || !signature.every((value, i) => bytes[i] === value)) throw invalid();
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const w = view.getUint32(16), h = view.getUint32(20), depth = bytes[24]!, color = bytes[25]!;
  if (!w || !h || !depths[color]?.includes(depth) || bytes[26] !== 0 || bytes[27] !== 0 || bytes[28]! > 1) throw invalid();
  if (w > limits.edge || h > limits.edge || w * h > limits.pixels) throw new Refusal('limit');
  let palette = false, endedData = false, dataBytes = 0, chunks = 0;
  for (let at = 8; at + 12 <= bytes.length;) {
    if (++chunks > 4096) throw new Refusal('limit');
    const length = view.getUint32(at), end = at + 12 + length;
    const type = String.fromCharCode(...bytes.subarray(at + 4, at + 8));
    if (end > bytes.length || !/^[A-Za-z]{2}[A-Z][A-Za-z]$/.test(type)
      || crc32(bytes.subarray(at + 4, end - 4)) !== view.getUint32(end - 4)) throw invalid();
    if (at === 8) {
      if (type !== 'IHDR' || length !== 13) throw invalid();
    } else if (type === 'PLTE') {
      if (palette || dataBytes || color === 0 || color === 4 || !length || length % 3 || length > 768
        || (color === 3 && length / 3 > 2 ** depth)) throw invalid();
      palette = true;
    } else if (type === 'IDAT') {
      if (endedData || (color === 3 && !palette)) throw invalid();
      dataBytes += length;
    } else if (type === 'IEND') {
      if (length || !dataBytes || end !== bytes.length) throw invalid();
      return { w, h };
    } else {
      if (/^[A-Z]/.test(type) || ['acTL', 'fcTL', 'fdAT'].includes(type)) throw invalid();
      if (dataBytes) endedData = true;
    }
    at = end;
  }
  throw invalid();
}
