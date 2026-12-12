/**
 * A tiny deterministic software rasterizer and PNG encoder for the sample workspace's synthetic captures.
 *
 * Everything is generated in code from the scene description: no third-party images, no fonts, no canvas or DOM
 * (so it runs in tests and in the renderer alike). The same input always yields the same bytes, which is what lets
 * a capture digest stay stable. Text is drawn with a small stroke font (capitals, digits and a little punctuation),
 * which is enough for wordmarks, buttons and headings; running text is drawn as grey bars, the usual wireframe way.
 */

export type Rgb = readonly [number, number, number];

export function hex(value: string): Rgb {
  const clean = value.replace('#', '');
  const n = Number.parseInt(clean.length === 3 ? clean.replace(/./gu, (c) => c + c) : clean, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

const mix = (a: Rgb, b: Rgb, t: number): Rgb => [
  Math.round(a[0] + (b[0] - a[0]) * t), Math.round(a[1] + (b[1] - a[1]) * t), Math.round(a[2] + (b[2] - a[2]) * t),
];

/** Stroke glyphs on a 5x7 grid (x 0..5, y 0..7). `M` starts a stroke and `L` continues it. */
const GLYPHS: Readonly<Record<string, string>> = {
  A: 'M0,7 L2.5,0 L5,7 M1,4.6 L4,4.6', B: 'M0,0 L0,7 L3.4,7 L4.6,5.6 L4.6,4.4 L3.4,3.5 L0,3.5 M0,0 L3.2,0 L4.4,1 L4.4,2.5 L3.2,3.5',
  C: 'M5,1.4 L3.8,0 L1.2,0 L0,1.6 L0,5.4 L1.2,7 L3.8,7 L5,5.6', D: 'M0,0 L0,7 L2.8,7 L5,5 L5,2 L2.8,0 L0,0',
  E: 'M5,0 L0,0 L0,7 L5,7 M0,3.5 L3.6,3.5', F: 'M5,0 L0,0 L0,7 M0,3.5 L3.6,3.5',
  G: 'M5,1.4 L3.8,0 L1.2,0 L0,1.6 L0,5.4 L1.2,7 L3.8,7 L5,5.6 L5,3.8 L2.8,3.8', H: 'M0,0 L0,7 M5,0 L5,7 M0,3.5 L5,3.5',
  I: 'M1,0 L4,0 M2.5,0 L2.5,7 M1,7 L4,7', J: 'M4,0 L4,5.4 L2.8,7 L1.2,7 L0,5.6', K: 'M0,0 L0,7 M5,0 L0,4 M1.6,3 L5,7',
  L: 'M0,0 L0,7 L5,7', M: 'M0,7 L0,0 L2.5,4 L5,0 L5,7', N: 'M0,7 L0,0 L5,7 L5,0',
  O: 'M1.2,0 L3.8,0 L5,1.6 L5,5.4 L3.8,7 L1.2,7 L0,5.4 L0,1.6 L1.2,0', P: 'M0,7 L0,0 L3.4,0 L4.8,1.2 L4.8,3 L3.4,4.2 L0,4.2',
  Q: 'M1.2,0 L3.8,0 L5,1.6 L5,5.4 L3.8,7 L1.2,7 L0,5.4 L0,1.6 L1.2,0 M3,4.8 L5,7.4', R: 'M0,7 L0,0 L3.4,0 L4.8,1.2 L4.8,3 L3.4,4.2 L0,4.2 M2.6,4.2 L5,7',
  S: 'M5,1.2 L3.8,0 L1.2,0 L0,1.2 L0,2.6 L1.2,3.5 L3.8,3.5 L5,4.4 L5,5.8 L3.8,7 L1.2,7 L0,5.8', T: 'M0,0 L5,0 M2.5,0 L2.5,7',
  U: 'M0,0 L0,5.4 L1.4,7 L3.6,7 L5,5.4 L5,0', V: 'M0,0 L2.5,7 L5,0', W: 'M0,0 L1.2,7 L2.5,3 L3.8,7 L5,0',
  X: 'M0,0 L5,7 M5,0 L0,7', Y: 'M0,0 L2.5,3.6 L5,0 M2.5,3.6 L2.5,7', Z: 'M0,0 L5,0 L0,7 L5,7',
  0: 'M1.2,0 L3.8,0 L5,1.6 L5,5.4 L3.8,7 L1.2,7 L0,5.4 L0,1.6 L1.2,0', 1: 'M1,1.6 L2.8,0 L2.8,7 M1,7 L4.6,7',
  2: 'M0.2,1.6 L1.4,0 L3.6,0 L4.8,1.4 L4.8,2.8 L0,7 L5,7', 3: 'M0.2,0.8 L1.4,0 L3.8,0 L4.8,1.2 L4.8,2.6 L3.6,3.5 L2,3.5 M3.6,3.5 L5,4.6 L5,5.8 L3.8,7 L1.2,7 L0,6',
  4: 'M3.8,7 L3.8,0 L0,5 L5,5', 5: 'M4.8,0 L0.6,0 L0.2,3.2 L3.6,3 L5,4.2 L5,5.8 L3.8,7 L1.2,7 L0,6', 6: 'M4.6,0.6 L3.4,0 L1.4,0 L0,1.8 L0,5.4 L1.2,7 L3.8,7 L5,5.6 L5,4.2 L3.8,3.4 L1.4,3.4 L0,4.4',
  7: 'M0,0 L5,0 L1.8,7', 8: 'M1.2,3.5 L0,2.6 L0,1.2 L1.2,0 L3.8,0 L5,1.2 L5,2.6 L3.8,3.5 L1.2,3.5 L0,4.6 L0,5.8 L1.2,7 L3.8,7 L5,5.8 L5,4.6 L3.8,3.5', 9: 'M0.4,6.4 L1.6,7 L3.6,7 L5,5.2 L5,1.6 L3.8,0 L1.2,0 L0,1.4 L0,2.8 L1.2,3.6 L3.6,3.6 L5,2.6',
  '.': 'M2.2,6.6 L2.8,6.6 L2.8,7 L2.2,7 L2.2,6.6', ',': 'M2.8,6.2 L2.8,7 L2,8', '-': 'M1,3.5 L4,3.5', '!': 'M2.5,0 L2.5,4.6 M2.5,6.4 L2.5,7',
  $: 'M5,1.4 L3.8,0.6 L1.4,0.6 L0.2,1.6 L0.2,2.6 L1.4,3.4 L3.6,3.6 L4.8,4.4 L4.8,5.4 L3.6,6.4 L1.2,6.4 L0,5.6 M2.5,-0.6 L2.5,7.6',
  '&': 'M5,7 L1.4,2.2 L1.4,0.8 L2.4,0 L3.4,0.8 L3.4,2 L0.6,4.4 L0.6,6 L1.6,7 L3,7 L5,4.2', "'": 'M2.5,0 L2.5,1.8', ':': 'M2.5,2 L2.5,2.6 M2.5,5.2 L2.5,5.8',
  '/': 'M5,0 L0,7', '%': 'M0.4,0.4 L1.6,0.4 L1.6,1.8 L0.4,1.8 L0.4,0.4 M3.4,5.2 L4.6,5.2 L4.6,6.6 L3.4,6.6 L3.4,5.2 M5,0 L0,7',
  '+': 'M2.5,1.5 L2.5,5.5 M0.5,3.5 L4.5,3.5', '(': 'M3.4,0 L1.6,2 L1.6,5 L3.4,7', ')': 'M1.6,0 L3.4,2 L3.4,5 L1.6,7', '?': 'M0.4,1.6 L1.4,0 L3.6,0 L4.8,1.4 L4.8,2.6 L2.5,4.4 L2.5,5 M2.5,6.4 L2.5,7',
  '>': 'M1,1 L4,3.5 L1,6', '<': 'M4,1 L1,3.5 L4,6', '×': 'M1,1.5 L4,5.5 M4,1.5 L1,5.5', '✓': 'M0.6,3.8 L2,5.4 L4.6,1.2',
};

const PARSED_GLYPHS: ReadonlyMap<string, readonly (readonly [number, number][])[]> = new Map(
  Object.entries(GLYPHS).map(([char, path]) => [char, path.split('M').filter((part) => part !== '').map((stroke) => stroke.split('L').map((pair) => {
    const [x = '0', y = '0'] = pair.trim().split(',');
    return [Number(x), Number(y)] as [number, number];
  }))]),
);

export class Raster {
  readonly width: number;
  readonly height: number;
  readonly data: Uint8Array;

  constructor(width: number, height: number, background: Rgb = [255, 255, 255]) {
    this.width = width;
    this.height = height;
    this.data = new Uint8Array(width * height * 3);
    this.rect(0, 0, width, height, background);
  }

  private put(x: number, y: number, color: Rgb, alpha = 1): void {
    if (x < 0 || y < 0 || x >= this.width || y >= this.height) return;
    const at = (y * this.width + x) * 3;
    if (alpha >= 1) {
      this.data[at] = color[0]; this.data[at + 1] = color[1]; this.data[at + 2] = color[2];
    } else if (alpha > 0) {
      this.data[at] = Math.round(this.data[at]! * (1 - alpha) + color[0] * alpha);
      this.data[at + 1] = Math.round(this.data[at + 1]! * (1 - alpha) + color[1] * alpha);
      this.data[at + 2] = Math.round(this.data[at + 2]! * (1 - alpha) + color[2] * alpha);
    }
  }

  rect(x: number, y: number, w: number, h: number, color: Rgb, alpha = 1): this {
    const x0 = Math.max(0, Math.round(x)); const y0 = Math.max(0, Math.round(y));
    const x1 = Math.min(this.width, Math.round(x + w)); const y1 = Math.min(this.height, Math.round(y + h));
    for (let yy = y0; yy < y1; yy += 1) for (let xx = x0; xx < x1; xx += 1) this.put(xx, yy, color, alpha);
    return this;
  }

  /** A rounded rectangle with a one-pixel soft edge so curves are not stair-stepped at small sizes. */
  roundRect(x: number, y: number, w: number, h: number, radius: number, color: Rgb, alpha = 1): this {
    const r = Math.max(0, Math.min(radius, w / 2, h / 2));
    const x0 = Math.max(0, Math.floor(x)); const y0 = Math.max(0, Math.floor(y));
    const x1 = Math.min(this.width, Math.ceil(x + w)); const y1 = Math.min(this.height, Math.ceil(y + h));
    for (let yy = y0; yy < y1; yy += 1) {
      for (let xx = x0; xx < x1; xx += 1) {
        const px = xx + 0.5; const py = yy + 0.5;
        const cx = px < x + r ? x + r : px > x + w - r ? x + w - r : px;
        const cy = py < y + r ? y + r : py > y + h - r ? y + h - r : py;
        const distance = Math.hypot(px - cx, py - cy);
        const cover = Math.max(0, Math.min(1, r - distance + 0.5));
        if (cover > 0) this.put(xx, yy, color, alpha * cover);
      }
    }
    return this;
  }

  circle(cx: number, cy: number, radius: number, color: Rgb, alpha = 1): this {
    return this.roundRect(cx - radius, cy - radius, radius * 2, radius * 2, radius, color, alpha);
  }

  /** Vertical gradient between two colours, optionally with a slight horizontal tilt. */
  gradient(x: number, y: number, w: number, h: number, top: Rgb, bottom: Rgb, tilt = 0): this {
    const x0 = Math.max(0, Math.round(x)); const y0 = Math.max(0, Math.round(y));
    const x1 = Math.min(this.width, Math.round(x + w)); const y1 = Math.min(this.height, Math.round(y + h));
    for (let yy = y0; yy < y1; yy += 1) {
      for (let xx = x0; xx < x1; xx += 1) {
        const t = Math.max(0, Math.min(1, (yy - y) / Math.max(1, h) + ((xx - x) / Math.max(1, w) - 0.5) * tilt));
        this.put(xx, yy, mix(top, bottom, t));
      }
    }
    return this;
  }

  /** A thick line with round caps. */
  line(x1: number, y1: number, x2: number, y2: number, thickness: number, color: Rgb, alpha = 1): this {
    const half = thickness / 2;
    const minX = Math.max(0, Math.floor(Math.min(x1, x2) - half - 1)); const maxX = Math.min(this.width, Math.ceil(Math.max(x1, x2) + half + 1));
    const minY = Math.max(0, Math.floor(Math.min(y1, y2) - half - 1)); const maxY = Math.min(this.height, Math.ceil(Math.max(y1, y2) + half + 1));
    const dx = x2 - x1; const dy = y2 - y1; const length2 = dx * dx + dy * dy;
    for (let yy = minY; yy < maxY; yy += 1) {
      for (let xx = minX; xx < maxX; xx += 1) {
        const px = xx + 0.5; const py = yy + 0.5;
        const t = length2 === 0 ? 0 : Math.max(0, Math.min(1, ((px - x1) * dx + (py - y1) * dy) / length2));
        const distance = Math.hypot(px - (x1 + dx * t), py - (y1 + dy * t));
        const cover = Math.max(0, Math.min(1, half - distance + 0.5));
        if (cover > 0) this.put(xx, yy, color, alpha * cover);
      }
    }
    return this;
  }

  /** Width in pixels of `text` at `size` (the glyph height in pixels). */
  static textWidth(text: string, size: number, tracking = 0.34): number {
    return Math.max(0, text.length * (size * (5 / 7) + size * tracking) - size * tracking);
  }

  /** Capitals, digits and a little punctuation. Lowercase is drawn as capitals. */
  text(value: string, x: number, y: number, size: number, color: Rgb, options: { readonly weight?: number; readonly tracking?: number; readonly align?: 'left' | 'center' | 'right' } = {}): this {
    const tracking = options.tracking ?? 0.34;
    const width = Raster.textWidth(value, size, tracking);
    const left = options.align === 'center' ? x - width / 2 : options.align === 'right' ? x - width : x;
    const unit = size / 7;
    const thickness = Math.max(1, unit * (options.weight ?? 1.1));
    let cursor = left;
    for (const char of value.toUpperCase()) {
      const strokes = PARSED_GLYPHS.get(char);
      if (strokes) {
        for (const stroke of strokes) {
          for (let i = 1; i < stroke.length; i += 1) {
            const a = stroke[i - 1]!; const b = stroke[i]!;
            this.line(cursor + a[0] * unit, y + a[1] * unit, cursor + b[0] * unit, y + b[1] * unit, thickness, color);
          }
        }
      }
      cursor += size * (5 / 7) + size * tracking;
    }
    return this;
  }

  /** Placeholder running text: rounded grey bars of varying length. */
  bars(x: number, y: number, w: number, lines: number, lineHeight: number, color: Rgb, alpha = 1, seed = 1): this {
    const barHeight = Math.max(2, Math.round(lineHeight * 0.42));
    for (let i = 0; i < lines; i += 1) {
      const share = i === lines - 1 ? 0.55 : 0.82 + (((seed * 31 + i * 17) % 17) / 100);
      this.roundRect(x, y + i * lineHeight, Math.min(w, w * share), barHeight, barHeight / 2, color, alpha);
    }
    return this;
  }
}

// ----------------------------------------------------------------------------------------------- PNG

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n += 1) {
    let c = n;
    for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    table[n] = c >>> 0;
  }
  return table;
})();

function crc32(parts: readonly Uint8Array[]): number {
  let crc = 0xffffffff;
  for (const bytes of parts) for (let i = 0; i < bytes.length; i += 1) crc = CRC_TABLE[(crc ^ bytes[i]!) & 0xff]! ^ (crc >>> 8);
  return (crc ^ 0xffffffff) >>> 0;
}

function adler32(bytes: Uint8Array): number {
  let a = 1; let b = 0;
  for (let i = 0; i < bytes.length; i += 1) { a = (a + bytes[i]!) % 65521; b = (b + a) % 65521; }
  return ((b << 16) | a) >>> 0;
}

const be32 = (value: number): Uint8Array => new Uint8Array([(value >>> 24) & 255, (value >>> 16) & 255, (value >>> 8) & 255, value & 255]);
const ascii = (text: string): Uint8Array => Uint8Array.from(text, (char) => char.charCodeAt(0));

function chunk(type: string, data: Uint8Array): Uint8Array {
  const name = ascii(type);
  const out = new Uint8Array(12 + data.length);
  out.set(be32(data.length), 0); out.set(name, 4); out.set(data, 8);
  out.set(be32(crc32([name, data])), 8 + data.length);
  return out;
}

/** An RGB PNG using stored (uncompressed) deflate blocks: deterministic, dependency-free and valid. */
export function encodePng(raster: Raster): Uint8Array {
  const { width, height } = raster;
  const stride = width * 3 + 1;
  const raw = new Uint8Array(stride * height);
  for (let y = 0; y < height; y += 1) {
    raw[y * stride] = 0;
    raw.set(raster.data.subarray(y * width * 3, (y + 1) * width * 3), y * stride + 1);
  }
  const blocks = Math.ceil(raw.length / 65535);
  const deflate = new Uint8Array(2 + raw.length + blocks * 5 + 4);
  deflate[0] = 0x78; deflate[1] = 0x01;
  let at = 2;
  for (let offset = 0; offset < raw.length; offset += 65535) {
    const size = Math.min(65535, raw.length - offset);
    deflate[at++] = offset + size >= raw.length ? 1 : 0;
    deflate[at++] = size & 255; deflate[at++] = size >>> 8; deflate[at++] = ~size & 255; deflate[at++] = (~size >>> 8) & 255;
    deflate.set(raw.subarray(offset, offset + size), at);
    at += size;
  }
  deflate.set(be32(adler32(raw)), at);
  const header = new Uint8Array(13);
  header.set(be32(width), 0); header.set(be32(height), 4); header[8] = 8; header[9] = 2;
  const parts = [Uint8Array.of(137, 80, 78, 71, 13, 10, 26, 10), chunk('IHDR', header), chunk('IDAT', deflate), chunk('IEND', new Uint8Array())];
  const png = new Uint8Array(parts.reduce((sum, part) => sum + part.length, 0));
  let cursor = 0;
  for (const part of parts) { png.set(part, cursor); cursor += part.length; }
  return png;
}
