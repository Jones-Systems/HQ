/** Original still lifes for the fictional shops. The same tins appear on the shelf, in the bag and at checkout. */
import type { Box, Pen } from './raster.ts';

export const FOREST = '#153e35';
export const INK = '#19362e';
export const PAPER = '#fffdf6';
export const PEACH = '#ffce94';
export const WINE = '#732f40';

export interface Blend {
  readonly name: string;
  readonly kind: string;
  readonly notes: string;
  readonly price: number;
  readonly ground: string;
  readonly wrap: string;
  readonly ink: string;
  readonly garnish?: 'bergamot' | 'rose' | 'peach' | 'leaves' | 'spice' | 'chamomile';
}

export const EARL: Blend = {
  name: 'Earl Grey', kind: 'Black tea', notes: 'Bergamot & lavender', price: 14,
  ground: '#e5dff0', wrap: '#aa96da', ink: '#3b265e', garnish: 'bergamot',
};
export const JASMINE: Blend = {
  name: 'Jasmine Pearl', kind: 'Green tea', notes: 'Jasmine & honey', price: 16,
  ground: '#dce8d2', wrap: '#8db994', ink: '#163f34',
};
export const ROSE: Blend = {
  name: 'Rose Garden', kind: 'Herbal tea', notes: 'Rose & hibiscus', price: 15,
  ground: '#f7dcd0', wrap: '#ed9786', ink: WINE, garnish: 'rose',
};
export const TEAS: readonly Blend[] = [
  EARL, JASMINE, ROSE,
  { name: 'Golden Hour', kind: 'Oolong', notes: 'Toasted peach', price: 19, ground: '#f7e5be', wrap: '#ecb661', ink: '#713921', garnish: 'peach' },
  { name: 'First Mist', kind: 'Green tea', notes: 'Sweet grass & sea salt', price: 17, ground: '#dce8e5', wrap: '#79afa9', ink: '#0c4449', garnish: 'leaves' },
  { name: 'Orchard Chai', kind: 'Black tea', notes: 'Apple & cardamom', price: 15, ground: '#efd8c9', wrap: '#d47956', ink: '#542518', garnish: 'spice' },
  { name: 'Moonflower', kind: 'Herbal tea', notes: 'Vanilla & chamomile', price: 12, ground: '#d9e2ee', wrap: '#87a1cc', ink: '#243559', garnish: 'chamomile' },
  { name: 'Cloud Peak', kind: 'Oolong', notes: 'Cream & orchid', price: 18, ground: '#f2e1df', wrap: '#df9ab2', ink: '#652b49' },
];

type Context = CanvasRenderingContext2D;
type Paint = string | CanvasGradient;
const TAU = 2 * Math.PI;

function wash(c: Context, x: number, y: number, x2: number, y2: number, ...colors: string[]): CanvasGradient {
  const gradient = c.createLinearGradient(x, y, x2, y2);
  colors.forEach((color, index) => gradient.addColorStop(index / (colors.length - 1), color));
  return gradient;
}

function oval(c: Context, x: number, y: number, rx: number, ry: number, color: Paint, angle = 0): void {
  c.beginPath();
  c.ellipse(x, y, rx, ry, angle, 0, TAU);
  c.fillStyle = color;
  c.fill();
}

function fill(c: Context, d: string, color: Paint): void {
  c.fillStyle = color;
  c.fill(new Path2D(d));
}

function stroke(c: Context, d: string, color: Paint, width: number): void {
  c.strokeStyle = color;
  c.lineWidth = width;
  c.lineCap = 'round';
  c.lineJoin = 'round';
  c.stroke(new Path2D(d));
}

function shadow(c: Context, x: number, y: number, w: number, h: number): void {
  c.save();
  c.translate(x, y);
  c.scale(w, h);
  const shade = c.createRadialGradient(0, 0, 0, 0, 0, 1);
  shade.addColorStop(0, '#2219108c');
  shade.addColorStop(0.55, '#2416274d');
  shade.addColorStop(1, '#2a1b2700');
  oval(c, 0, 0, 1, 1, shade);
  c.restore();
}

/** A small five-petal printer's mark, repeated on the label, masthead and porcelain. */
export function blossom(c: Context, x: number, y: number, r: number, color: string, center: string): void {
  for (let i = 0; i < 5; i++) {
    const angle = i * TAU / 5;
    oval(c, x + Math.sin(angle) * r * 0.53, y - Math.cos(angle) * r * 0.53, r * 0.36, r * 0.54, color, angle);
  }
  oval(c, x, y, r * 0.24, r * 0.24, center);
}

function leaf(c: Context, x: number, y: number, angle: number, length: number, color: string): void {
  c.save();
  c.translate(x, y);
  c.rotate(angle);
  c.scale(length / 100, length / 100);
  fill(c, 'M0 0 C-38 -27 -5 -68 16 -100 C12 -70 46 -28 0 0Z', color);
  fill(c, 'M0 0 Q7 -42 16 -100 C12 -70 46 -28 0 0Z', '#16342738');
  stroke(c, 'M0 2 Q5 -36 15 -94 M4 -25 L-10 -42 M5 -33 L23 -52 M9 -54 L1 -68', '#fff3bf96', 1.35);
  c.restore();
}

function sprig(c: Context, x: number, y: number, angle: number, size: number, flowers: string): void {
  c.save();
  c.translate(x, y);
  c.rotate(angle);
  c.scale(size, size);
  stroke(c, 'M0 0 Q33 -99 1 -202 M14 -114 Q55 -143 63 -174', '#718549', 2.6);
  leaf(c, 8, -36, -1.13, 91, '#477447');
  leaf(c, 14, -69, 0.95, 97, '#8aa453');
  leaf(c, 15, -104, -0.76, 98, '#72984f');
  leaf(c, 12, -139, 0.32, 74, '#9bac62');
  leaf(c, 5, -181, -0.51, 48, '#5a853e');
  blossom(c, 62, -167, 19, flowers, '#dfa043');
  blossom(c, 36, -148, 13, flowers, '#f5c065');
  blossom(c, -1, -205, 15, flowers, '#e4aa51');
  c.restore();
}

function citrus(c: Context, x: number, y: number, radius: number): void {
  c.save();
  c.translate(x, y);
  c.rotate(-0.26);
  c.scale(radius / 50, radius / 50);
  oval(c, -7, 1, 51, 50, wash(c, -45, -43, -25, 42, '#ffda52', '#e8981f', '#9f451b'));
  oval(c, 0, 0, 48, 50, '#ffd766');
  oval(c, 0, 0, 44, 46, '#fff3cd');
  c.scale(0.95, 1);
  for (let i = 0; i < 10; i++) {
    c.rotate(TAU / 10);
    fill(c, 'M-1 -4 Q-14 -35 -12 -41 Q0 -46 12 -41 Q13 -35 1 -4Z', i % 3 ? '#f7a52e' : '#f79720');
    stroke(c, 'M-6 -37 L-3 -23 M0 -39 L0 -31 M5 -38 L2 -20', '#ffe37e', 1.5);
  }
  c.restore();
}

/** A tasting note beside each tin, also repeated in the larger close-ups and the finished cup. */
function garnish(c: Context, tea: Blend, x: number, y: number, radius: number): void {
  c.save();
  c.translate(x, y);
  c.scale(radius / 40, radius / 40);
  shadow(c, 3, 32, 56, 14);
  if (tea.garnish === 'bergamot') citrus(c, 0, 0, 40);
  else if (tea.garnish === 'rose') {
    for (const [r, color] of [[40, '#db626d'], [32, '#ff9993'], [25, '#b83552'], [17, '#f77780'], [10, '#88283c']] as const) {
      c.rotate(0.55);
      blossom(c, 0, 0, r, color, '#f9c46a');
      stroke(c, `M${-r * 0.6} 0 Q0 ${r * 0.78} ${r * 0.83} ${-r * 0.36}`, '#ffb69c', 2);
    }
  } else if (tea.garnish === 'peach') {
    leaf(c, 0, -30, 0.82, 47, '#637e35');
    fill(c, 'M0 -32 C38 -53 65 10 0 42 C-65 10 -38 -53 0 -32Z', wash(c, -24, -28, 22, 21, '#ffe378', '#ffab54', '#e06043'));
    stroke(c, 'M0 -31 Q19 -6 2 37', '#e87c4a', 3);
  } else if (tea.garnish === 'leaves') {
    leaf(c, 25, 32, -1.35, 81, '#4e883f');
    leaf(c, 25, 32, -0.83, 96, '#859e49');
    leaf(c, 25, 32, -0.18, 61, '#396c49');
  } else if (tea.garnish === 'spice') {
    for (let i = 0; i < 8; i++) {
      c.rotate(TAU / 8);
      fill(c, 'M0 0 Q-22 -22 0 -47 Q22 -22 0 0Z', '#8b4221');
      oval(c, 0, -21, 5, 13, '#532714');
      oval(c, -2, -19, 3, 8, '#cc7b36');
    }
  } else if (tea.garnish === 'chamomile') {
    for (let i = 0; i < 12; i++) {
      c.rotate(TAU / 12);
      oval(c, 0, -23, 7, 20, PAPER);
    }
    oval(c, 0, 0, 15, 15, '#f5ac31');
  } else blossom(c, 0, 0, 35, '#fff6d4', '#d7a135');
  c.restore();
}

/** Upright canister with an embossed brass lid and a curved, screen-printed paper wrap. */
function tin(p: Pen, c: Context, tea: Blend, x: number, base: number, h: number, house: string): void {
  c.save();
  c.translate(x, base - h);
  c.scale(h / 300, h / 300);
  shadow(c, 18, 283, 151, 26);
  const brass = wash(c, -98, 0, 98, 0, '#714022', '#d9a857', '#fff1ad', '#c88c41', '#f0c374', '#aa6929', '#673c1d');
  const body = 'M-94 30 H94 V274 C94 305 -94 305 -94 274Z';
  oval(c, 0, 276, 94, 23, brass);
  fill(c, body, tea.wrap);
  c.save();
  c.clip(new Path2D(body));
  c.globalAlpha = 0.66;
  for (let row = 0; row < 5; row++) {
    for (let col = -2; col <= 2; col++) {
      const dx = col * 47 + (row % 2) * 22;
      const dy = row * 52 + 66;
      blossom(c, dx, dy, 13, (row + col) % 2 ? tea.ink : '#fff2d5', tea.wrap);
      oval(c, dx + 16, dy + 14, 3.2, 8, tea.ink, 0.83);
      oval(c, dx + 3, dy + 21, 3.4, 7, tea.ink, -1.03);
    }
  }
  c.restore();
  fill(c, 'M-68 97 Q0 63 68 97 V231 Q0 260 -68 231Z', '#fff9e4');
  stroke(c, 'M-63 101 Q0 70 63 101 V227 Q0 254 -63 227Z', '#b08a4d', 1.6);
  blossom(c, 0, 109, 10, tea.ink, '#e7b580');
  p.text(house, 0, 146, 29, tea.ink, { face: 'serif', tracking: -1.2, align: 'center', maxWidth: 116 });
  p.text('TEA CO.', 0, 163, 9, tea.ink, { weight: 600, tracking: 2.5, align: 'center' });
  stroke(c, 'M-32 176 H32', '#bf9b61', 1);
  p.text(tea.name, 0, 202, 23, tea.ink, { face: 'italic', align: 'center', maxWidth: 113 });
  p.text('100 g', 0, 223, 11, tea.ink, { align: 'center', tracking: 1 });
  fill(c, body, wash(c, -94, 0, 94, 0, '#2e133365', '#fff8df35', '#ffffff05', '#3123310a', '#1b122650'));
  fill(c, 'M-96 18 V41 C-96 67 96 67 96 41 V18Z', brass);
  stroke(c, 'M-95 39 C-95 65 95 65 95 39', '#fff3b7', 1.5);
  stroke(c, 'M-94 44 C-94 69 94 69 94 44', '#4e311759', 2.5);
  oval(c, 0, 19, 96, 19, '#ffedb4');
  oval(c, 0, 19, 91, 16.5, wash(c, 0, 2, 0, 37, '#a26526', '#dfae65', '#ffe8a6'));
  oval(c, 0, 20, 82, 13, '#a97433');
  oval(c, 0, 21, 81, 12, wash(c, -80, 0, 85, 0, '#edc778', '#f9df99', '#bd8748'));
  c.restore();
}

function cup(c: Context, x: number, base: number, scale: number): void {
  c.save();
  c.translate(x, base);
  c.scale(scale, scale);
  shadow(c, 14, -3, 158, 27);
  const glaze = wash(c, -100, -25, 96, -44, '#dca674', '#fff1c9', '#fff9e6', '#e0b182');
  oval(c, 0, -14, 123, 20, '#b67d51');
  oval(c, 0, -18, 125, 20, glaze);
  oval(c, 0, -18, 98, 13, '#90603a50');
  stroke(c, 'M82 -98 C147 -119 139 -45 66 -45', '#bb8d60', 16);
  stroke(c, 'M85 -102 C143 -119 138 -50 66 -49', '#fff3d4', 10);
  fill(c, 'M-94 -112 Q-85 -18 -27 -17 H27 Q85 -18 94 -112Z', glaze);
  oval(c, 0, -112, 94, 20, '#fffce7');
  oval(c, 0, -112, 88, 16, '#c29258');
  oval(c, 0, -109, 85, 13, wash(c, -70, -114, 61, -105, '#b55313', '#84350d', '#e6922c'));
  stroke(c, 'M-62 -112 Q-40 -121 9 -118', '#ffe89ba1', 2.2);
  stroke(c, 'M-91 -104 C-72 -84 72 -84 91 -104', '#bc8440', 2.5);
  blossom(c, 0, -57, 14, FOREST, PEACH);
  stroke(c, 'M-24 -144 C-60 -178 14 -181 -21 -223 M13 -139 C-12 -164 50 -173 18 -203', '#fff5dc9e', 3.5);
  c.restore();
}

/** A circular window on the tea terraces. Keep the silhouettes inside the disc, clear of the headline. */
function terraces(c: Context): void {
  c.save();
  c.beginPath();
  c.arc(300, 190, 174, 0, TAU);
  c.clip();
  c.fillStyle = wash(c, 0, 18, 0, 320, '#f9a778', '#ffdfa1', '#f5cd77');
  c.fillRect(120, 10, 360, 360);
  oval(c, 373, 92, 43, 43, '#fff5c6');
  fill(c, 'M110 168 Q187 96 264 157 T490 117 V380 H110Z', '#a5ac72');
  fill(c, 'M110 150 C247 235 345 93 490 161 V380 H110Z', '#749456');
  fill(c, 'M110 205 Q169 137 290 207 T490 180 V380 H110Z', '#457751');
  fill(c, 'M110 280 Q297 115 490 253 V380 H110Z', '#225640');
  for (let i = 0; i < 7; i++) {
    stroke(c, `M110 ${227 + 16 * i} Q190 ${148 + 12 * i} 290 ${235 + 16 * i} T490 ${193 + 15 * i}`, '#e1dc8f80', 3);
  }
  stroke(c, 'M177 96 Q188 92 195 102 Q201 90 214 89 M195 75 Q203 72 209 80 Q214 72 222 71', FOREST, 2.5);
  c.restore();
}

type Arrangement = 'shelf' | 'pair' | 'garden' | 'closeup' | 'cup';

/** The layouts share a 600 × 400 illustration space. Size by the subject so tall tins stay round in wide tiles. */
export function stillLife(p: Pen, frame: Box, tea: Blend, arrangement: Arrangement = 'shelf', radius = 0, house = 'Larkspur'): void {
  const { x, y, w, h } = frame;
  const landscape = arrangement === 'garden' || arrangement === 'cup';
  const ground = landscape ? (tea === ROSE ? WINE : FOREST) : arrangement === 'pair' ? '#f5d6a9' : tea.ground;
  const c = p.context;
  if (!c) {
    p.box(frame, ground, radius);
    const unit = Math.min(h / 400, w / 450);
    const cx = x + w / 2;
    const cy = y + h / 2;
    if (landscape) p.circle(cx, cy, 174 * unit, PEACH);
    if (arrangement === 'cup') {
      p.rect(cx - 114 * unit, cy, 228 * unit, 134 * unit, PAPER, 59 * unit);
      p.rect(cx - 102 * unit, cy + 6 * unit, 204 * unit, 28 * unit, '#944924', 14 * unit);
      return;
    }
    const can = (mid: number, s: number, blend: Blend) => {
      p.rect(mid - 94 * s, cy - 115 * s, 188 * s, 268 * s, blend.wrap, 18 * s);
      p.rect(mid - 96 * s, cy - 145 * s, 192 * s, 50 * s, '#d3a254', 14 * s);
      p.rect(mid - 70 * s, cy - 55 * s, 140 * s, 141 * s, PAPER, 14 * s);
      p.text(house, mid, cy, 24 * s, blend.ink, { align: 'center', maxWidth: 125 * s });
      p.text(blend.name, mid, cy + 45 * s, 19 * s, blend.ink, { align: 'center', maxWidth: 119 * s });
    };
    if (arrangement === 'pair') can(cx + 100 * unit, unit * 0.89, JASMINE);
    can(cx - (arrangement === 'pair' ? 70 : 0) * unit, unit, tea);
    return;
  }

  c.save();
  c.beginPath();
  c.roundRect(x, y, w, h, radius);
  c.clip();
  c.fillStyle = landscape ? ground : wash(c, x, y, x + w * 0.84, y + h, '#fff7e5', ground, ground);
  c.fillRect(x, y, w, h);
  if (!landscape) {
    c.fillStyle = wash(c, x, y + h * 0.7, x, y + h, '#38231c17', '#ffffff35');
    c.fillRect(x, y + h * 0.7, w, h * 0.3);
  }
  const subjectWidth = arrangement === 'shelf' ? 315 : arrangement === 'closeup' ? 440 : 552;
  const k = Math.min(h / 400, w / subjectWidth);
  c.translate(x + w / 2 - 300 * k, y + h / 2 - 200 * k);
  c.scale(k, k);
  if (landscape) terraces(c);

  const flower = tea === EARL ? '#ccaff5' : tea === ROSE ? '#c05567' : '#fff6d4';
  if (arrangement === 'pair') {
    sprig(c, 397, 302, 0.56, 1.27, PAPER);
    sprig(c, 196, 322, -0.43, 1.27, flower);
    tin(p, c, JASMINE, 396, 313, 252, house);
    tin(p, c, tea, 229, 362, 314, house);
    citrus(c, 114, 309, 54);
    leaf(c, 356, 352, 1.19, 121, '#517541');
    blossom(c, 363, 349, 21, PAPER, '#deb559');
  } else if (arrangement === 'cup') {
    sprig(c, 210, 315, -0.66, 1.08, flower);
    sprig(c, 408, 313, 0.48, 1.23, PAPER);
    cup(c, 296, 347, 1.52);
    garnish(c, tea, 130, 322, 49);
    leaf(c, 374, 365, 1.31, 105, '#92a449');
    blossom(c, 409, 354, 22, flower, '#eab642');
  } else if (arrangement === 'garden') {
    sprig(c, 152, 324, -0.35, 1.04, flower);
    sprig(c, 400, 292, 0.83, 1.02, PAPER);
    tin(p, c, tea, 279, 349, 301, house);
    cup(c, 443, 358, 0.99);
    shadow(c, 155, 355, 93, 17);
    citrus(c, 161, 303, 58);
    leaf(c, 106, 350, -1.04, 81, '#8da749');
    leaf(c, 221, 367, 1.26, 92, '#7c9946');
    blossom(c, 198, 356, 20, flower, '#f3bc67');
  } else {
    const large = arrangement === 'closeup';
    if (large) sprig(c, 335, 304, 0.47, 1.25, flower);
    else leaf(c, 342, 306, 0.71, 139, '#80a063');
    tin(p, c, tea, 300, 352, large ? 328 : 307, house);
    leaf(c, 245, 346, -1.42, large ? 115 : 85, '#476b39');
    garnish(c, tea, 188, 316, large ? 49 : 36);
    leaf(c, 362, 361, 1.21, 95, '#70883f');
    blossom(c, 405, 341, large ? 25 : 19, flower, '#ebae53');
  }
  c.restore();
}
