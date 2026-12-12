/**
 * Session-only drawing surface. Electron typesets on a detached canvas with local fonts. Headless consumers
 * use the same layout with a deterministic software pen. The session hashes the PNG actually drawn, since
 * rasterized type can differ across platforms. No font files, image loads or global canvas caches.
 */

export interface Box { readonly x: number; readonly y: number; readonly w: number; readonly h: number }

interface TypeStyle {
  readonly face?: 'serif' | 'italic';
  readonly align?: 'left' | 'center' | 'right';
  readonly weight?: number;
  readonly tracking?: number;
  readonly maxWidth?: number;
}

export function supportsCanvas(): boolean {
  return typeof document !== 'undefined' && typeof Path2D === 'function'
    && typeof CanvasRenderingContext2D === 'function' && typeof CanvasRenderingContext2D.prototype.roundRect === 'function';
}

function drawingContext(width: number, height: number): CanvasRenderingContext2D | null {
  if (!supportsCanvas()) return null;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  return canvas.getContext('2d', { alpha: false, willReadFrequently: true });
}

/** All coordinates, including the text baseline and the rectangles used for flow links, are viewport pixels. */
export class Pen {
  readonly context: CanvasRenderingContext2D | null;
  private readonly fallback: Raster | null;
  private readonly k: number;

  constructor(width: number, height: number, viewport: { readonly w: number; readonly h: number }) {
    this.context = drawingContext(width, height);
    this.fallback = this.context ? null : new Raster(width, height);
    this.k = Math.min(width / viewport.w, height / viewport.h);
    this.context?.scale(width / viewport.w, height / viewport.h);
  }

  rect(x: number, y: number, w: number, h: number, color: string, radius = 0): void {
    const c = this.context;
    if (c) {
      c.fillStyle = color;
      if (!radius) c.fillRect(x, y, w, h);
      else {
        c.beginPath();
        c.roundRect(x, y, w, h, radius);
        c.fill();
      }
    } else {
      const k = this.k;
      if (radius) this.fallback!.roundRect(x * k, y * k, w * k, h * k, radius * k, hex(color));
      else this.fallback!.rect(x * k, y * k, w * k, h * k, hex(color));
    }
  }

  box({ x, y, w, h }: Box, color: string, radius = 0, border?: string): void {
    if (border) {
      this.rect(x, y, w, h, border, radius);
      this.rect(x + 1, y + 1, w - 2, h - 2, color, Math.max(0, radius - 1));
    } else this.rect(x, y, w, h, color, radius);
  }

  circle(x: number, y: number, r: number, color: string): void {
    this.rect(x - r, y - r, r * 2, r * 2, color, r);
  }

  line(x: number, y: number, x2: number, y2: number, color: string, width = 1): void {
    const c = this.context;
    if (c) {
      c.beginPath();
      c.strokeStyle = color;
      c.lineWidth = width;
      c.lineCap = 'round';
      c.moveTo(x, y);
      c.lineTo(x2, y2);
      c.stroke();
    } else {
      const k = this.k;
      this.fallback!.line(x * k, y * k, x2 * k, y2 * k, width * k, hex(color));
    }
  }

  text(value: string, x: number, y: number, size: number, color: string, style: TypeStyle = {}): void {
    const c = this.context;
    const { face, weight = 400, align = 'left', tracking = 0, maxWidth } = style;
    if (c) {
      c.font = `${face === 'italic' ? 'italic ' : ''}${weight} ${size}px ${face ? 'Georgia, "Times New Roman", serif' : 'system-ui, sans-serif'}`;
      c.letterSpacing = `${tracking}px`;
      c.textAlign = align;
      c.textBaseline = 'alphabetic';
      c.fillStyle = color;
      if (maxWidth) c.fillText(value, x, y, maxWidth);
      else c.fillText(value, x, y);
    } else {
      const k = this.k;
      const copy = value.replace(/[·•]/gu, '.').replace(/[–—−]/gu, '-').replace(/’/gu, "'");
      const spacing = Math.max(0.16, 0.24 + tracking / size);
      const limit = maxWidth ?? copy.length * size * 0.58;
      const cap = Math.min(size * 0.7, limit / Math.max(1, Raster.textWidth(copy, 1, spacing)));
      this.fallback!.text(copy, x * k, (y - cap) * k, cap * k, hex(color), {
        align, tracking: spacing, weight: weight >= 600 ? 1.35 : 1.05,
      });
    }
  }

  png(): Uint8Array {
    if (!this.context) return encodePng(this.fallback!);
    const url = this.context.canvas.toDataURL('image/png');
    const prefix = 'data:image/png;base64,';
    if (!url.startsWith(prefix)) throw new Error('Could not draw the sample capture');
    const bytes = atob(url.slice(prefix.length));
    const png = new Uint8Array(bytes.length);
    for (let i = 0; i < bytes.length; i += 1) png[i] = bytes.charCodeAt(i);
    return png;
  }
}

export type Rgb = readonly [number, number, number];

export function hex(value: string): Rgb {
  const clean = value.replace('#', '');
  const n = Number.parseInt(clean.length === 3 ? clean.replace(/./gu, (c) => c + c) : clean, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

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
  '@': 'M4,7 L1,7 L0,5.5 L0,1.5 L1,0 L4,0 L5,1.5 L5,4.5 L3.5,5 L3.5,2 L2.5,2 L1.5,3 L1.5,4.5 L2.5,5 L3.5,4.5',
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
    if (background[0] === background[1] && background[1] === background[2]) {
      this.data.fill(background[0]);
    } else {
      this.rect(0, 0, width, height, background);
    }
  }

  rect(x: number, y: number, w: number, h: number, color: Rgb, alpha = 1): this {
    const x0 = Math.max(0, Math.round(x)); const y0 = Math.max(0, Math.round(y));
    const x1 = Math.min(this.width, Math.round(x + w)); const y1 = Math.min(this.height, Math.round(y + h));
    if (!(x0 < x1 && y0 < y1 && alpha > 0)) return this;
    const { data, width } = this;
    const [r, g, b] = color;
    const rowStride = width * 3;
    if (alpha >= 1) {
      if (x0 === 0 && x1 === width && r === g && g === b) {
        data.fill(r, y0 * rowStride, y1 * rowStride);
        return this;
      }
      const firstRowStart = y0 * rowStride + x0 * 3;
      const span = (x1 - x0) * 3;
      for (let at = firstRowStart, end = firstRowStart + span; at < end; at += 3) {
        data[at] = r; data[at + 1] = g; data[at + 2] = b;
      }
      const template = data.subarray(firstRowStart, firstRowStart + span);
      for (let yy = y0 + 1; yy < y1; yy += 1) data.set(template, yy * rowStride + x0 * 3);
      return this;
    }
    const inv = 1 - alpha;
    const ra = r * alpha; const ga = g * alpha; const ba = b * alpha;
    for (let yy = y0; yy < y1; yy += 1) {
      let at = yy * rowStride + x0 * 3;
      for (let xx = x0; xx < x1; xx += 1, at += 3) {
        data[at] = Math.round(data[at]! * inv + ra);
        data[at + 1] = Math.round(data[at + 1]! * inv + ga);
        data[at + 2] = Math.round(data[at + 2]! * inv + ba);
      }
    }
    return this;
  }

  /** A rounded rectangle with a one-pixel soft edge so curves are not stair-stepped at small sizes. */
  roundRect(x: number, y: number, w: number, h: number, radius: number, color: Rgb, alpha = 1): this {
    const r = Math.max(0, Math.min(radius, w / 2, h / 2));
    const x0 = Math.max(0, Math.floor(x)); const y0 = Math.max(0, Math.floor(y));
    const x1 = Math.min(this.width, Math.ceil(x + w)); const y1 = Math.min(this.height, Math.ceil(y + h));
    if (!(x0 < x1 && y0 < y1 && alpha > 0 && r >= 0)) return this;
    const { data, width } = this;
    const [cr, cg, cb] = color;
    const rowStride = width * 3;
    const lx = x + r; const rx = x + w - r;
    const ty = y + r; const by = y + h - r;
    const rPlusHalf = r + 0.5;
    const rPlusHalf2 = rPlusHalf * rPlusHalf;
    const innerX0 = Math.max(x0, Math.ceil(lx - 0.5));
    const innerX1 = Math.min(x1, Math.floor(rx - 0.5) + 1);
    const blend = (at: number, a: number) => {
      if (a >= 1) { data[at] = cr; data[at + 1] = cg; data[at + 2] = cb; }
      else if (a > 0) {
        const inv = 1 - a;
        data[at] = Math.round(data[at]! * inv + cr * a);
        data[at + 1] = Math.round(data[at + 1]! * inv + cg * a);
        data[at + 2] = Math.round(data[at + 2]! * inv + cb * a);
      }
    };
    const solidCover = Math.min(1, rPlusHalf);
    for (let yy = y0; yy < y1; yy += 1) {
      const py = yy + 0.5;
      const dy = py < ty ? ty - py : py > by ? py - by : 0;
      const rowBase = yy * rowStride;
      if (dy === 0 && innerX0 < innerX1 && alpha * solidCover >= 1) {
        for (let xx = x0; xx < innerX0; xx += 1) {
          const dx = lx - (xx + 0.5);
          const cover = r - dx + 0.5;
          if (cover > 0) blend(rowBase + xx * 3, alpha * (cover >= 1 ? 1 : cover));
        }
        for (let at = rowBase + innerX0 * 3, end = rowBase + innerX1 * 3; at < end; at += 3) {
          data[at] = cr; data[at + 1] = cg; data[at + 2] = cb;
        }
        for (let xx = innerX1; xx < x1; xx += 1) {
          const dx = xx + 0.5 - rx;
          const cover = r - dx + 0.5;
          if (cover > 0) blend(rowBase + xx * 3, alpha * (cover >= 1 ? 1 : cover));
        }
        continue;
      }
      const dy2 = dy * dy;
      for (let xx = x0; xx < x1; xx += 1) {
        const px = xx + 0.5;
        const dx = px < lx ? lx - px : px > rx ? px - rx : 0;
        if (dx === 0) {
          const cover = r - dy + 0.5;
          if (cover > 0) blend(rowBase + xx * 3, alpha * (cover >= 1 ? 1 : cover));
        } else {
          const d2 = dx * dx + dy2;
          if (d2 < rPlusHalf2) {
            const cover = r - Math.hypot(dx, dy) + 0.5;
            if (cover > 0) blend(rowBase + xx * 3, alpha * (cover >= 1 ? 1 : cover));
          }
        }
      }
    }
    return this;
  }

  /** A thick line with round caps. */
  line(x1: number, y1: number, x2: number, y2: number, thickness: number, color: Rgb, alpha = 1): this {
    const half = thickness / 2;
    const minX = Math.max(0, Math.floor(Math.min(x1, x2) - half - 1)); const maxX = Math.min(this.width, Math.ceil(Math.max(x1, x2) + half + 1));
    const minY = Math.max(0, Math.floor(Math.min(y1, y2) - half - 1)); const maxY = Math.min(this.height, Math.ceil(Math.max(y1, y2) + half + 1));
    const maxR = half + 0.5;
    if (!(minX < maxX && minY < maxY && alpha > 0 && maxR > 0)) return this;
    const { data, width } = this;
    const [cr, cg, cb] = color;
    const rowStride = width * 3;
    const dx = x2 - x1; const dy = y2 - y1; const length2 = dx * dx + dy * dy;
    const maxR2 = maxR * maxR;
    for (let yy = minY; yy < maxY; yy += 1) {
      const py = yy + 0.5;
      const rowBase = yy * rowStride;
      const pyMinusY1 = py - y1;
      for (let xx = minX; xx < maxX; xx += 1) {
        const px = xx + 0.5;
        let t = length2 === 0 ? 0 : ((px - x1) * dx + pyMinusY1 * dy) / length2;
        if (t < 0) t = 0;
        else if (t > 1) t = 1;
        const ex = px - (x1 + dx * t);
        const ey = py - (y1 + dy * t);
        const d2 = ex * ex + ey * ey;
        if (!(d2 < maxR2)) continue;
        const cover = half - Math.hypot(ex, ey) + 0.5;
        if (!(cover > 0)) continue;
        const a = alpha * (cover >= 1 ? 1 : cover);
        const at = rowBase + xx * 3;
        if (a >= 1) { data[at] = cr; data[at + 1] = cg; data[at + 2] = cb; }
        else if (a > 0) {
          const inv = 1 - a;
          data[at] = Math.round(data[at]! * inv + cr * a);
          data[at + 1] = Math.round(data[at + 1]! * inv + cg * a);
          data[at + 2] = Math.round(data[at + 2]! * inv + cb * a);
        }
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
    const thickness = Math.max(0.4, unit * (options.weight ?? 1.1));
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
}

// ----------------------------------------------------------------------------------------------- PNG

const [CRC_T0, CRC_T1, CRC_T2, CRC_T3] = (() => {
  const t0 = new Uint32Array(256);
  const t1 = new Uint32Array(256);
  const t2 = new Uint32Array(256);
  const t3 = new Uint32Array(256);
  for (let n = 0; n < 256; n += 1) {
    let c = n;
    for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t0[n] = c >>> 0;
  }
  for (let n = 0; n < 256; n += 1) {
    t1[n] = (t0[t0[n]! & 0xff]! ^ (t0[n]! >>> 8)) >>> 0;
    t2[n] = (t0[t1[n]! & 0xff]! ^ (t1[n]! >>> 8)) >>> 0;
    t3[n] = (t0[t2[n]! & 0xff]! ^ (t2[n]! >>> 8)) >>> 0;
  }
  return [t0, t1, t2, t3] as const;
})();

function crc32(parts: readonly Uint8Array[]): number {
  let crc = 0xffffffff;
  for (const bytes of parts) {
    let i = 0;
    const len = bytes.length;
    const end4 = len - 3;
    for (; i < end4; i += 4) {
      const c = crc ^ (bytes[i]! | (bytes[i + 1]! << 8) | (bytes[i + 2]! << 16) | (bytes[i + 3]! << 24));
      crc = CRC_T3[c & 0xff]! ^ CRC_T2[(c >>> 8) & 0xff]! ^ CRC_T1[(c >>> 16) & 0xff]! ^ CRC_T0[c >>> 24]!;
    }
    for (; i < len; i += 1) crc = CRC_T0[(crc ^ bytes[i]!) & 0xff]! ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function adler32(bytes: Uint8Array): number {
  let a = 1; let b = 0;
  const len = bytes.length;
  let i = 0;
  while (i < len) {
    const end = i + 5552 < len ? i + 5552 : len;
    for (; i < end; i += 1) { a += bytes[i]!; b += a; }
    a %= 65521;
    b %= 65521;
  }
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
