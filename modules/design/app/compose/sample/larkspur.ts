/**
 * The sample project's synthetic screens: "Larkspur Tea Co.", a fictional small-batch tea shop.
 *
 * Every capture is drawn here from shapes and a stroke font (see `raster.ts`), so there are no third-party images and
 * the bytes are identical on every run. The shop, its products and its prices are invented for this sample and are not
 * real data. Button geometry is exported so the sample flows can place hotspots exactly over the drawn buttons.
 */
import { encodePng, hex, Raster, type Rgb } from './raster.ts';

export const SAMPLE_BRAND = 'Larkspur Tea Co.';

const INK = hex('#2b2440'); const INK_SOFT = hex('#5a5273'); const LAVENDER = hex('#7c6bb5'); const LAVENDER_LIGHT = hex('#e9e4f5');
const LAVENDER_PALE = hex('#f4f1fa'); const CREAM = hex('#faf6ee'); const WHITE = hex('#ffffff'); const LINE = hex('#ddd6ec');
const LEAF = hex('#6a9a7b'); const GOLD = hex('#d6a64a'); const ROSE = hex('#d98a8a'); const SAGE = hex('#c8dccb');

export interface Box { readonly x: number; readonly y: number; readonly w: number; readonly h: number }
export interface Viewport { readonly w: number; readonly h: number; readonly dpr: number }

/** Draws in logical (viewport) pixels; the output raster may be a scaled copy. */
class Pen {
  readonly raster: Raster;
  readonly k: number;
  constructor(raster: Raster, k: number) { this.raster = raster; this.k = k; }
  rect(x: number, y: number, w: number, h: number, c: Rgb, a = 1) { this.raster.rect(x * this.k, y * this.k, w * this.k, h * this.k, c, a); return this; }
  round(x: number, y: number, w: number, h: number, r: number, c: Rgb, a = 1) { this.raster.roundRect(x * this.k, y * this.k, w * this.k, h * this.k, r * this.k, c, a); return this; }
  circle(x: number, y: number, r: number, c: Rgb, a = 1) { this.raster.circle(x * this.k, y * this.k, r * this.k, c, a); return this; }
  grad(x: number, y: number, w: number, h: number, a: Rgb, b: Rgb, tilt = 0) { this.raster.gradient(x * this.k, y * this.k, w * this.k, h * this.k, a, b, tilt); return this; }
  line(x1: number, y1: number, x2: number, y2: number, t: number, c: Rgb) { this.raster.line(x1 * this.k, y1 * this.k, x2 * this.k, y2 * this.k, t * this.k, c); return this; }
  text(value: string, x: number, y: number, size: number, c: Rgb, o: { weight?: number; tracking?: number; align?: 'left' | 'center' | 'right' } = {}) {
    this.raster.text(value, x * this.k, y * this.k, size * this.k, c, o); return this;
  }
  bars(x: number, y: number, w: number, lines: number, lh: number, c: Rgb = LINE, a = 1, seed = 1) { this.raster.bars(x * this.k, y * this.k, w * this.k, lines, lh * this.k, c, a, seed); return this; }
  button(box: Box, label: string, fill: Rgb = INK, color: Rgb = WHITE, size = 13) {
    this.round(box.x, box.y, box.w, box.h, box.h / 2, fill);
    this.text(label, box.x + box.w / 2, box.y + (box.h - size) / 2, size, color, { align: 'center', weight: 1.25, tracking: 0.3 });
    return this;
  }
  outline(box: Box, radius: number, c: Rgb, t = 1.5) {
    this.round(box.x, box.y, box.w, box.h, radius, c);
    this.round(box.x + t, box.y + t, box.w - t * 2, box.h - t * 2, Math.max(0, radius - t), WHITE);
    return this;
  }
}

/** A tea tin: lid band, body, wrapped label with a name. */
function tin(p: Pen, cx: number, top: number, w: number, h: number, body: Rgb, label: string, trim: Rgb = GOLD) {
  const x = cx - w / 2; const lid = h * 0.14;
  p.round(x + w * 0.04, top + h * 0.97, w * 0.92, h * 0.05, h * 0.025, INK, 0.12); // soft ground shadow
  p.round(x, top + lid * 0.55, w, h - lid * 0.55, w * 0.07, body);
  p.round(x - w * 0.02, top, w * 1.04, lid, lid * 0.4, trim);
  p.rect(x, top + h * 0.34, w, h * 0.32, WHITE, 0.92);
  p.rect(x, top + h * 0.34, w, h * 0.012, trim);
  p.rect(x, top + h * 0.66 - h * 0.012, w, h * 0.012, trim);
  p.text(label, cx, top + h * 0.425, Math.max(8, w * 0.1), INK, { align: 'center', weight: 1.2, tracking: 0.28 });
  p.circle(cx, top + h * 0.57, w * 0.045, body);
  p.circle(cx - w * 0.13, top + h * 0.57, w * 0.02, body, 0.5); p.circle(cx + w * 0.13, top + h * 0.57, w * 0.02, body, 0.5);
}

function leaf(p: Pen, cx: number, cy: number, size: number, color: Rgb, tilt = 1) {
  for (let i = 0; i < 6; i += 1) p.circle(cx + tilt * i * size * 0.16, cy - i * size * 0.1, size * (0.22 - i * 0.02), color, 0.9);
}

function wordmark(p: Pen, x: number, y: number, size: number, color: Rgb = INK) {
  p.circle(x + size * 0.42, y + size * 0.5, size * 0.55, LAVENDER);
  leaf(p, x + size * 0.3, y + size * 0.7, size * 0.55, WHITE);
  p.text('LARKSPUR', x + size * 1.6, y - size * 0.02, size, color, { weight: 1.3, tracking: 0.3 });
  p.text('TEA CO', x + size * 1.6 + Raster.textWidth('LARKSPUR', size, 0.3) + size * 0.55, y - size * 0.02, size, LAVENDER, { weight: 1.3, tracking: 0.3 });
}

const STATUS = (p: Pen, w: number) => {
  p.text('9:41', 24, 16, 11, INK, { weight: 1.3 });
  p.round(w - 56, 16, 26, 11, 3, INK); p.rect(w - 28, 19, 2, 5, INK);
  p.circle(w - 70, 21, 3, INK); p.circle(w - 80, 21, 3, INK, 0.5);
};

// ---------------------------------------------------------------------------------------- scene geometry

export const DESKTOP: Viewport = { w: 1280, h: 800, dpr: 1 };
export const MOBILE: Viewport = { w: 390, h: 844, dpr: 3 };

/** Buttons the sample flows link from. Logical pixels of each screen's viewport. */
export const HOTSPOTS = {
  homeShop: { x: 48, y: 372, w: 168, h: 52 },
  homeMobileShop: { x: 24, y: 330, w: 150, h: 48 },
  homeMobileCard: { x: 24, y: 560, w: 342, h: 112 },
  productBack: { x: 12, y: 44, w: 44, h: 44 },
  productAdd: { x: 24, y: 752, w: 342, h: 56 },
  cartBack: { x: 12, y: 44, w: 44, h: 44 },
  cartCheckout: { x: 24, y: 752, w: 342, h: 56 },
  checkoutBack: { x: 12, y: 44, w: 44, h: 44 },
  checkoutPay: { x: 24, y: 752, w: 342, h: 56 },
  doneBackToShop: { x: 24, y: 752, w: 342, h: 56 },
  shopCard: { x: 48, y: 330, w: 270, h: 340 },
  shopHome: { x: 48, y: 22, w: 230, h: 30 },
} as const satisfies Record<string, Box>;

function desktopNav(p: Pen, active: string) {
  p.rect(0, 0, 1280, 72, WHITE); p.rect(0, 72, 1280, 1, LINE);
  wordmark(p, 48, 26, 16);
  ['SHOP', 'TEAS', 'GIFTS', 'ABOUT'].forEach((label, i) => {
    const x = 640 + i * 96;
    p.text(label, x, 29, 12, label === active ? LAVENDER : INK_SOFT, { weight: 1.2, tracking: 0.3 });
    if (label === active) p.rect(x, 50, Raster.textWidth(label, 12, 0.3), 2, LAVENDER);
  });
  p.round(1096, 20, 136, 34, 17, LAVENDER_LIGHT); p.text('CART (0)', 1164, 31, 11, INK, { align: 'center', weight: 1.2 });
}

function card(p: Pen, x: number, y: number, w: number, h: number, name: string, price: string, body: Rgb, rating = false) {
  p.round(x, y, w, h, 14, WHITE); p.round(x, y, w, h, 14, LINE, 0.55);
  p.round(x + 1.5, y + 1.5, w - 3, h - 3, 13, WHITE);
  p.round(x + 12, y + 12, w - 24, h * 0.58, 10, LAVENDER_PALE);
  tin(p, x + w / 2, y + 26, Math.min(96, w * 0.34), h * 0.5, body, 'TEA');
  p.text(name, x + 16, y + h * 0.58 + 26, 12, INK, { weight: 1.2 });
  p.text(price, x + 16, y + h * 0.58 + 50, 12, LAVENDER, { weight: 1.2 });
  if (rating) for (let i = 0; i < 5; i += 1) p.circle(x + w - 20 - i * 14, y + h * 0.58 + 32, 4.5, GOLD);
}

const drawHomeV1 = (p: Pen) => {
  p.rect(0, 0, 1280, 800, CREAM); desktopNav(p, 'SHOP');
  p.grad(0, 73, 1280, 420, LAVENDER_LIGHT, hex('#cfc4ea'), 0.25);
  p.text('SMALL BATCH TEA', 48, 128, 12, LAVENDER, { weight: 1.3, tracking: 0.4 });
  p.text('TEA FOR', 48, 168, 46, INK, { weight: 1.2 }); p.text('QUIET MORNINGS', 48, 234, 46, INK, { weight: 1.2 });
  p.bars(48, 308, 420, 3, 20, INK_SOFT, 0.35, 3);
  p.button(HOTSPOTS.homeShop, 'SHOP TEAS');
  tin(p, 840, 130, 170, 300, LAVENDER, 'EARL GREY'); tin(p, 1010, 170, 150, 270, LEAF, 'JASMINE'); tin(p, 1150, 200, 130, 240, ROSE, 'ROSE', INK);
  leaf(p, 740, 400, 60, LEAF, 1); leaf(p, 1220, 430, 50, SAGE, -1);
  p.text('NEW THIS SEASON', 48, 520, 11, INK_SOFT, { weight: 1.2, tracking: 0.38 });
  card(p, 48, 548, 372, 232, 'EARL GREY LARKSPUR', '$14', LAVENDER);
  card(p, 454, 548, 372, 232, 'JASMINE PEARL', '$16', LEAF);
  card(p, 860, 548, 372, 232, 'SMOKY LAPSANG', '$15', ROSE);
};

const drawHomeV2 = (p: Pen) => {
  p.rect(0, 0, 1280, 800, CREAM);
  p.rect(0, 0, 1280, 32, INK); p.text('FREE SHIPPING ON ORDERS OVER $40', 640, 11, 10, WHITE, { align: 'center', weight: 1.2, tracking: 0.36 });
  p.rect(0, 32, 1280, 1, INK);
  p.rect(0, 33, 1280, 72, WHITE); p.rect(0, 104, 1280, 1, LINE);
  wordmark(p, 48, 58, 16);
  ['SHOP', 'TEAS', 'GIFTS', 'ABOUT'].forEach((label, i) => p.text(label, 640 + i * 96, 61, 12, label === 'SHOP' ? LAVENDER : INK_SOFT, { weight: 1.2, tracking: 0.3 }));
  p.round(1096, 52, 136, 34, 17, LAVENDER_LIGHT); p.text('CART (0)', 1164, 63, 11, INK, { align: 'center', weight: 1.2 });
  p.grad(0, 105, 1280, 360, hex('#f0eaf9'), hex('#d9cff0'), 0.15);
  p.round(48, 146, 72, 26, 13, GOLD); p.text('NEW', 84, 153, 11, INK, { align: 'center', weight: 1.3 });
  p.text('TEA THAT', 48, 196, 44, INK, { weight: 1.2 }); p.text('TAKES ITS TIME', 48, 258, 44, INK, { weight: 1.2 });
  p.bars(48, 332, 440, 2, 20, INK_SOFT, 0.35, 5);
  p.button({ x: 48, y: 392, w: 168, h: 52 }, 'SHOP TEAS');
  p.outline({ x: 232, y: 392, w: 192, h: 52 }, 26, INK, 1.5); p.text('TAKE THE QUIZ', 328, 392 + 20, 13, INK, { align: 'center', weight: 1.25, tracking: 0.3 });
  tin(p, 900, 128, 230, 320, LAVENDER, 'EARL GREY');
  leaf(p, 760, 420, 70, LEAF, 1); leaf(p, 1140, 430, 60, SAGE, -1);
  for (let i = 0; i < 5; i += 1) p.circle(56 + i * 18, 482, 6, GOLD);
  p.text('4.9 FROM 2,400 REVIEWS', 160, 477, 11, INK_SOFT, { weight: 1.2, tracking: 0.3 });
  card(p, 48, 520, 372, 252, 'EARL GREY LARKSPUR', '$14', LAVENDER, true);
  card(p, 454, 520, 372, 252, 'JASMINE PEARL', '$16', LEAF, true);
  card(p, 860, 520, 372, 252, 'SMOKY LAPSANG', '$15', ROSE, true);
};

const drawShop = (p: Pen) => {
  p.rect(0, 0, 1280, 800, CREAM); desktopNav(p, 'SHOP');
  p.text('ALL TEAS', 48, 112, 30, INK, { weight: 1.2 }); p.bars(48, 158, 360, 1, 20, INK_SOFT, 0.35, 2);
  ['ALL', 'BLACK', 'GREEN', 'HERBAL', 'GIFT SETS'].forEach((label, i) => {
    const w = Raster.textWidth(label, 11, 0.3) + 36; const x = 48 + [0, 70, 160, 250, 350][i]!;
    if (i === 0) p.round(x, 196, w, 34, 17, INK); else p.outline({ x, y: 196, w, h: 34 }, 17, LINE, 1.5);
    p.text(label, x + w / 2, 207, 11, i === 0 ? WHITE : INK, { align: 'center', weight: 1.2, tracking: 0.3 });
  });
  const items: [string, string, Rgb][] = [['EARL GREY', '$14', LAVENDER], ['JASMINE PEARL', '$16', LEAF], ['SMOKY LAPSANG', '$15', ROSE], ['SENCHA', '$17', SAGE],
    ['CHAMOMILE', '$12', GOLD], ['MINT GARDEN', '$12', LEAF], ['ASSAM', '$13', hex('#a56b4a')], ['OOLONG', '$19', LAVENDER]];
  items.forEach(([name, price, color], i) => card(p, 48 + (i % 4) * 300, 252 + Math.floor(i / 4) * 270, 270, 250, name, price, color, i % 2 === 0));
};

// ------------------------------------------------------------------------------------------- mobile

function mobileTop(p: Pen, title: string, back: boolean) {
  p.rect(0, 0, 390, 844, WHITE); STATUS(p, 390);
  if (back) { p.line(26, 66, 18, 66, 2, INK); p.line(18, 66, 24, 60, 2, INK); p.line(18, 66, 24, 72, 2, INK); }
  p.text(title, 195, 58, 14, INK, { align: 'center', weight: 1.3, tracking: 0.3 });
  p.rect(0, 100, 390, 1, LINE);
}

const drawHomeMobile = (p: Pen) => {
  p.rect(0, 0, 390, 844, CREAM); STATUS(p, 390);
  wordmark(p, 20, 50, 13); p.round(310, 44, 62, 28, 14, LAVENDER_LIGHT); p.text('CART', 341, 52, 10, INK, { align: 'center', weight: 1.2 });
  p.grad(0, 96, 390, 330, LAVENDER_LIGHT, hex('#cfc4ea'), 0.2);
  p.text('SMALL BATCH', 24, 128, 10, LAVENDER, { weight: 1.3, tracking: 0.4 });
  p.text('TEA FOR', 24, 154, 36, INK, { weight: 1.2 }); p.text('QUIET', 24, 200, 36, INK, { weight: 1.2 }); p.text('MORNINGS', 24, 246, 36, INK, { weight: 1.2 });
  p.bars(24, 298, 220, 1, 18, INK_SOFT, 0.35, 4);
  p.button(HOTSPOTS.homeMobileShop, 'SHOP TEAS', INK, WHITE, 12);
  tin(p, 300, 150, 100, 180, LAVENDER, 'EARL GREY'); tin(p, 232, 206, 80, 140, LEAF, 'JASMINE');
  p.text('NEW THIS SEASON', 24, 456, 10, INK_SOFT, { weight: 1.2, tracking: 0.38 });
  const rows: [string, string, Rgb][] = [['EARL GREY LARKSPUR', '$14', LAVENDER], ['JASMINE PEARL', '$16', LEAF]];
  rows.forEach(([name, price, color], i) => {
    const y = 484 + i * 124; p.round(24, y, 342, 112, 14, WHITE); p.round(24, y, 342, 112, 14, LINE, 0.5); p.round(25.5, y + 1.5, 339, 109, 13, WHITE);
    p.round(36, y + 12, 88, 88, 10, LAVENDER_PALE); tin(p, 80, y + 20, 40, 70, color, 'TEA');
    p.text(name, 140, y + 30, 11, INK, { weight: 1.2 }); p.text(price, 140, y + 56, 12, LAVENDER, { weight: 1.2 }); p.bars(140, y + 80, 170, 1, 14, LINE, 1, i + 1);
  });
};

const drawProductMobile = (p: Pen) => {
  mobileTop(p, 'EARL GREY LARKSPUR', true);
  p.round(24, 120, 342, 300, 16, LAVENDER_PALE); tin(p, 195, 142, 130, 250, LAVENDER, 'EARL GREY'); leaf(p, 64, 380, 40, LEAF, 1); leaf(p, 340, 392, 36, SAGE, -1);
  p.text('EARL GREY LARKSPUR', 24, 446, 16, INK, { weight: 1.25 }); p.text('$14', 24, 480, 18, LAVENDER, { weight: 1.3 });
  for (let i = 0; i < 5; i += 1) p.circle(290 + i * 15, 487, 5, GOLD);
  p.bars(24, 520, 342, 4, 22, INK_SOFT, 0.3, 6);
  ['50 G', '100 G', '250 G'].forEach((label, i) => {
    const box = { x: 24 + i * 96, y: 640, w: 86, h: 40 };
    if (i === 1) { p.round(box.x, box.y, box.w, box.h, 20, INK); p.text(label, box.x + box.w / 2, box.y + 14, 11, WHITE, { align: 'center', weight: 1.25 }); }
    else { p.outline(box, 20, LINE, 1.5); p.text(label, box.x + box.w / 2, box.y + 14, 11, INK, { align: 'center', weight: 1.25 }); }
  });
  p.button(HOTSPOTS.productAdd, 'ADD TO CART', INK, WHITE, 13);
};

const drawCartMobile = (p: Pen) => {
  mobileTop(p, 'YOUR CART', true);
  p.round(24, 124, 342, 108, 14, WHITE); p.outline({ x: 24, y: 124, w: 342, h: 108 }, 14, LINE, 1.5);
  p.round(36, 136, 84, 84, 10, LAVENDER_PALE); tin(p, 78, 142, 38, 68, LAVENDER, 'TEA');
  p.text('EARL GREY LARKSPUR', 136, 142, 11, INK, { weight: 1.2 }); p.text('100 G', 136, 166, 10, INK_SOFT, { weight: 1.1 });
  p.round(136, 188, 104, 32, 16, LAVENDER_PALE); p.text('-', 154, 197, 12, INK, { align: 'center' }); p.text('1', 188, 197, 12, INK, { align: 'center', weight: 1.3 }); p.text('+', 222, 197, 12, INK, { align: 'center' });
  p.text('$14.00', 350, 142, 12, INK, { align: 'right', weight: 1.25 });
  p.round(24, 256, 342, 44, 22, LAVENDER_PALE); p.text('PROMO CODE', 44, 272, 10, INK_SOFT, { weight: 1.2, tracking: 0.3 });
  p.rect(24, 560, 342, 1, LINE);
  p.text('SUBTOTAL', 24, 580, 11, INK_SOFT, { weight: 1.2, tracking: 0.3 }); p.text('$14.00', 366, 580, 12, INK, { align: 'right', weight: 1.25 });
  p.text('SHIPPING', 24, 612, 11, INK_SOFT, { weight: 1.2, tracking: 0.3 }); p.text('$4.00', 366, 612, 12, INK, { align: 'right', weight: 1.25 });
  p.text('TOTAL', 24, 656, 13, INK, { weight: 1.3, tracking: 0.3 }); p.text('$18.00', 366, 656, 14, INK, { align: 'right', weight: 1.3 });
  p.button(HOTSPOTS.cartCheckout, 'CHECKOUT', INK, WHITE, 13);
};

const drawCheckoutMobile = (p: Pen) => {
  mobileTop(p, 'CHECKOUT', true);
  const field = (y: number, label: string, value: number) => {
    p.text(label, 24, y, 10, INK_SOFT, { weight: 1.2, tracking: 0.32 });
    p.outline({ x: 24, y: y + 20, w: 342, h: 48 }, 10, LINE, 1.5); p.bars(38, y + 36, value, 1, 16, INK, 0.45, 2);
  };
  field(124, 'EMAIL', 190); field(204, 'NAME ON CARD', 150); field(284, 'CARD NUMBER', 240);
  p.outline({ x: 24, y: 384, w: 164, h: 48 }, 10, LINE, 1.5); p.outline({ x: 202, y: 384, w: 164, h: 48 }, 10, LINE, 1.5);
  p.text('EXPIRY', 24, 364, 10, INK_SOFT, { weight: 1.2, tracking: 0.32 }); p.text('CVC', 202, 364, 10, INK_SOFT, { weight: 1.2, tracking: 0.32 });
  p.round(24, 468, 342, 96, 14, LAVENDER_PALE); p.text('ORDER SUMMARY', 40, 484, 10, INK_SOFT, { weight: 1.2, tracking: 0.32 });
  p.text('1 X EARL GREY', 40, 512, 11, INK, { weight: 1.2 }); p.text('$18.00', 350, 512, 12, INK, { align: 'right', weight: 1.3 });
  p.bars(40, 538, 200, 1, 14, INK_SOFT, 0.3, 3);
  p.text('THIS IS A SAMPLE. NO CARD IS TAKEN.', 195, 700, 9, INK_SOFT, { align: 'center', weight: 1.2, tracking: 0.3 });
  p.button(HOTSPOTS.checkoutPay, 'PAY $18.00', INK, WHITE, 13);
};

const drawDoneMobile = (p: Pen) => {
  mobileTop(p, 'ORDER PLACED', false);
  p.circle(195, 250, 62, SAGE); p.circle(195, 250, 48, LEAF);
  p.line(172, 252, 188, 268, 7, WHITE); p.line(188, 268, 220, 232, 7, WHITE);
  p.text('THANK YOU', 195, 352, 28, INK, { align: 'center', weight: 1.25 });
  p.text('ORDER LTC-4821', 195, 402, 12, LAVENDER, { align: 'center', weight: 1.3, tracking: 0.34 });
  p.bars(70, 446, 250, 3, 22, INK_SOFT, 0.3, 7);
  p.round(24, 548, 342, 88, 14, LAVENDER_PALE); p.text('ARRIVES IN 3 TO 5 DAYS', 195, 584, 11, INK, { align: 'center', weight: 1.25, tracking: 0.3 });
  p.button(HOTSPOTS.doneBackToShop, 'BACK TO SHOP', INK, WHITE, 13);
};

// ------------------------------------------------------------------------------------------- scene table

export type SceneId = 'home-v1' | 'home-v2' | 'shop' | 'home-mobile' | 'product-mobile' | 'cart-mobile' | 'checkout-mobile' | 'done-mobile';

export interface Scene {
  readonly id: SceneId;
  readonly route: string;
  readonly viewport: Viewport;
  /** Output pixels per logical pixel. Desktop screens are drawn at half size to keep the sample light. */
  readonly scale: number;
  readonly draw: (pen: Pen) => void;
}

export const SCENES: Readonly<Record<SceneId, Scene>> = Object.freeze({
  'home-v1': { id: 'home-v1', route: '/', viewport: DESKTOP, scale: 0.5, draw: drawHomeV1 },
  'home-v2': { id: 'home-v2', route: '/', viewport: DESKTOP, scale: 0.5, draw: drawHomeV2 },
  shop: { id: 'shop', route: '/shop', viewport: DESKTOP, scale: 0.5, draw: drawShop },
  'home-mobile': { id: 'home-mobile', route: '/', viewport: MOBILE, scale: 1, draw: drawHomeMobile },
  'product-mobile': { id: 'product-mobile', route: '/shop/earl-grey', viewport: MOBILE, scale: 1, draw: drawProductMobile },
  'cart-mobile': { id: 'cart-mobile', route: '/cart', viewport: MOBILE, scale: 1, draw: drawCartMobile },
  'checkout-mobile': { id: 'checkout-mobile', route: '/checkout', viewport: MOBILE, scale: 1, draw: drawCheckoutMobile },
  'done-mobile': { id: 'done-mobile', route: '/order/done', viewport: MOBILE, scale: 1, draw: drawDoneMobile },
});

export interface RenderedScene { readonly scene: Scene; readonly png: Uint8Array; readonly width: number; readonly height: number }

/** Full-size capture bytes. Deterministic: the same scene always encodes to the same bytes. */
export function renderScene(id: SceneId): RenderedScene {
  const scene = SCENES[id];
  const width = Math.round(scene.viewport.w * scene.scale); const height = Math.round(scene.viewport.h * scene.scale);
  const raster = new Raster(width, height, WHITE);
  scene.draw(new Pen(raster, scene.scale));
  return { scene, png: encodePng(raster), width, height };
}

/** A small thumbnail of the same drawing (not a resample: it is drawn again at thumbnail size). */
export function renderThumbnail(id: SceneId, longEdge = 240): RenderedScene {
  const scene = SCENES[id];
  const scale = longEdge / Math.max(scene.viewport.w, scene.viewport.h);
  const width = Math.max(1, Math.round(scene.viewport.w * scale)); const height = Math.max(1, Math.round(scene.viewport.h * scale));
  const raster = new Raster(width, height, WHITE);
  scene.draw(new Pen(raster, scale));
  return { scene, png: encodePng(raster), width, height };
}

/** A solid-colour illustration used for reference images (a layout study, not a real site). */
export function renderReference(seed: number, width = 320, height = 200): Uint8Array {
  const palette: readonly [Rgb, Rgb][] = [[LAVENDER_LIGHT, LAVENDER], [SAGE, LEAF], [hex('#f6e3d3'), ROSE], [hex('#efe6c9'), GOLD], [LAVENDER_PALE, INK]];
  const [light, strong] = palette[seed % palette.length]!;
  const raster = new Raster(width, height, light);
  const p = new Pen(raster, 1);
  p.rect(0, 0, width, 28, WHITE); p.round(10, 9, 70, 10, 5, strong); p.bars(width - 120, 11, 100, 1, 8, INK_SOFT, 0.4, seed);
  p.round(16, 48, width * 0.5, 14, 7, INK, 0.8); p.round(16, 72, width * 0.36, 14, 7, INK, 0.8);
  p.bars(16, 104, width * 0.46, 3, 14, INK_SOFT, 0.35, seed + 1);
  p.button({ x: 16, y: height - 54, w: 96, h: 30 }, 'OPEN', strong, WHITE, 10);
  p.round(width * 0.62, 44, width * 0.32, height * 0.58, 12, strong, 0.85); p.circle(width * 0.78, 44 + height * 0.29, height * 0.12, WHITE, 0.55);
  return encodePng(raster);
}
