/**
 * Fictional storefront captures. All artwork, copy and prices belong to this sample.
 * The opt-in seed stores only the resulting PNGs and their digests in the current session.
 */
import { Pen, supportsCanvas, type Box } from './raster.ts';
import { blossom, EARL, FOREST, INK, JASMINE, PAPER, PEACH, ROSE, stillLife, TEAS, WINE, type Blend } from './tea-art.ts';

export type { Box } from './raster.ts';
export const SAMPLE_BRAND = 'Larkspur Tea Co.';
export interface Viewport { readonly w: number; readonly h: number; readonly dpr: number }
export const DESKTOP: Viewport = { w: 1280, h: 800, dpr: 1 };
export const MOBILE: Viewport = { w: 390, h: 844, dpr: 3 };

const MUTED = '#56685e';
const LINE = '#d8ded2';
const LINEN = '#f5f1e5';
const SAGE = '#e4edda';
const back = { x: 12, y: 46, w: 44, h: 44 };
const primary = { x: 22, y: 748, w: 346, h: 56 };
const freeShipping = 40;
const shipping = 4;
const money = (value: number) => `$${value.toFixed(2)}`;
export const ADD_LABEL = `Add to cart  ·  $${EARL.price}`;

/** The flow and the artwork both use these logical pixels. */
export const HOTSPOTS = {
  homeShop: { x: 64, y: 418, w: 174, h: 52 },
  homeMobileShop: { x: 99, y: 442, w: 192, h: 48 },
  homeMobileCard: { x: 22, y: 576, w: 346, h: 100 },
  productBack: back, productAdd: primary,
  cartBack: back, cartCheckout: primary,
  checkoutBack: back, checkoutPay: primary,
  doneBackToShop: primary,
  shopCard: { x: 64, y: 244, w: 270, h: 244 },
  shopHome: { x: 64, y: 17, w: 236, h: 46 },
} as const satisfies Record<string, Box>;

const icons = {
  next: 'M4 12 H20 M13 5 L20 12 L13 19',
  back: 'M20 12 H4 M11 5 L4 12 L11 19',
  more: 'M9 5 L16 12 L9 19',
  down: 'M5 9 L12 16 L19 9',
  menu: 'M3 6 H21 M3 12 H21 M3 18 H16',
  bag: 'M5 7 H19 L21 21 H3Z M8 9 V6 A4 4 0 0 1 16 6 V9',
  search: 'M17 17 L22 22 M19 11 A8 8 0 1 0 3 11 A8 8 0 1 0 19 11Z',
  heart: 'M12 21 C9 18 2 13 2 8 A5.5 5.5 0 0 1 12 5 A5.5 5.5 0 0 1 22 8 C22 13 15 18 12 21Z',
  lock: 'M5 10 H19 V21 H5Z M8 10 V7 A4 4 0 0 1 16 7 V10 M12 14 V17',
  van: 'M4 18 H2 V5 H15 V18 H9 M15 9 H19 L22 13 V18 H21 M15 18 H17 M9 18 A2.5 2.5 0 1 1 4 18 A2.5 2.5 0 1 1 9 18 M21 18 A2 2 0 1 1 17 18 A2 2 0 1 1 21 18',
  star: 'M12 1 L15 8 L23 9 L17 14 L19 22 L12 18 L5 22 L7 14 L1 9 L9 8Z',
  tick: 'M4 12 L10 18 L21 6',
  wifi: 'M2 9 Q12 0 22 9 M5 13 Q12 6 19 13 M9 17 Q12 14 15 17 M12 20 V20.1',
  plus: 'M4 12 H20 M12 4 V20',
  card: 'M2 5 H22 V19 H2Z M2 10 H22 M6 15 H10',
};

const glyphs: Partial<Record<keyof typeof icons, string>> = { back: '<', more: '>', next: '>', tick: '✓', plus: '+' };

function icon(p: Pen, name: keyof typeof icons, x: number, y: number, size = 22, color = INK): void {
  const c = p.context;
  if (!c) {
    const glyph = glyphs[name];
    if (glyph) p.text(glyph, x, y + size * 0.31, size, color, { align: 'center' });
    return;
  }
  c.save();
  c.translate(x - size / 2, y - size / 2);
  c.scale(size / 24, size / 24);
  c.lineJoin = 'round';
  c.lineCap = 'round';
  c.lineWidth = name === 'tick' || name === 'wifi' ? 2.6 : 1.8;
  c.fillStyle = c.strokeStyle = color;
  const path = new Path2D(icons[name]);
  if (name === 'star') c.fill(path);
  else c.stroke(path);
  c.restore();
}

function wordmark(p: Pen, box: Box, name = SAMPLE_BRAND, color = FOREST): void {
  const { x, y, w, h } = box;
  const size = w * 0.118;
  if (p.context) blossom(p.context, x + size * 0.52, y + h / 2, size * 0.54, color, PEACH);
  else p.circle(x + size * 0.52, y + h / 2, size * 0.45, color);
  p.text(name, x + size * 1.33, y + h / 2 + size * 0.32, size, color,
    { face: 'serif', tracking: -size * 0.045, maxWidth: w - size * 1.33 });
}

function button(p: Pen, box: Box, label: string, fill = FOREST, color = PAPER, arrow = false): void {
  const { x, y, w, h } = box;
  p.box(box, fill, h / 2);
  const mid = y + h / 2;
  p.text(label, x + w / 2 - (arrow ? 12 : 0), mid + 5.5, 16, color, { weight: 600, align: 'center', maxWidth: w - (arrow ? 58 : 30) });
  if (arrow) icon(p, 'next', x + w - 28, mid, 19, color);
}

function filterRow(p: Pen, x: number, y: number, ink: string): void {
  let left = x;
  for (const label of ['All teas', 'Black', 'Green', 'Herbal', 'Oolong']) {
    const w = 42 + label.length * 8;
    const selected = label === 'All teas';
    p.box({ x: left, y, w, h: 38 }, selected ? ink : PAPER, 19, selected ? ink : LINE);
    p.text(label, left + w / 2, y + 25, 15, selected ? PAPER : ink, { align: 'center', weight: 500 });
    left += w + 10;
  }
}

function desktopNav(p: Pen, top: number, shop = false): void {
  p.rect(0, top, DESKTOP.w, 80, PAPER);
  wordmark(p, { ...HOTSPOTS.shopHome, y: HOTSPOTS.shopHome.y + top });
  ['Teas', 'Gift sets', 'Our story', 'Brew guide'].forEach((label, i) => {
    const x = 455 + i * 126;
    p.text(label, x, top + 46, 16, INK, { align: 'center', weight: 500 });
    if (i === 0 && shop) p.rect(x - 17, top + 55, 34, 1.5, FOREST);
  });
  icon(p, 'search', 1071, top + 40, 23);
  icon(p, 'bag', 1126, top + 39, 24);
  p.text('Cart (0)', 1150, top + 46, 16, INK, { weight: 500 });
  p.rect(0, top + 79, DESKTOP.w, 1, LINE);
}

function productTile(p: Pen, box: Box, tea: Blend, house = 'Larkspur'): void {
  const { x, y, w, h } = box;
  stillLife(p, { x, y, w, h: h - 62 }, tea, 'shelf', 12, house);
  icon(p, 'heart', x + w - 24, y + 24, 20, INK);
  p.text(tea.name, x, y + h - 32, 23, INK, { face: 'serif', tracking: -0.5, maxWidth: w - 60 });
  p.text(`$${tea.price}`, x + w, y + h - 33, 17, INK, { weight: 600, align: 'right' });
  p.text(tea.notes, x, y + h - 8, 15, MUTED, { maxWidth: w - 14 });
}

function desktopHome(p: Pen, bold: boolean): void {
  p.rect(0, 0, DESKTOP.w, DESKTOP.h, PAPER);
  if (bold) {
    p.rect(0, 0, DESKTOP.w, 30, FOREST);
    p.text(`Free shipping on orders of $${freeShipping} or more`, 640, 20, 13, PAPER, { align: 'center', weight: 500, tracking: 0.3 });
  }
  desktopNav(p, bold ? 30 : 0);
  if (bold) {
    p.rect(0, 110, DESKTOP.w, 422, FOREST);
    stillLife(p, { x: 560, y: 110, w: 720, h: 422 }, EARL, 'garden');
    p.text('THE SIGNATURE COLLECTION', 67, 171, 13, PEACH, { weight: 600, tracking: 2.5 });
    p.text('Tea for slow', 61, 257, 83, PAPER, { face: 'serif', tracking: -3.2, maxWidth: 482 });
    p.text('mornings.', 61, 337, 85, PEACH, { face: 'italic', tracking: -3, maxWidth: 482 });
    p.text('Bright bergamot, soft lavender and a little time.', 66, 389, 19, PAPER, { maxWidth: 480 });
    button(p, HOTSPOTS.homeShop, 'Shop teas', PEACH, FOREST, true);
  } else {
    p.rect(0, 80, 640, 452, LINEN);
    stillLife(p, { x: 640, y: 80, w: 640, h: 452 }, EARL, 'pair');
    p.text('LOOSE LEAF  /  SMALL BATCH', 66, 156, 13, MUTED, { weight: 600, tracking: 2.3 });
    p.text('The everyday', 61, 242, 74, FOREST, { face: 'serif', tracking: -2, maxWidth: 520 });
    p.text('tea ritual.', 61, 317, 76, FOREST, { face: 'italic', tracking: -2, maxWidth: 520 });
    p.text('Hand-blended teas for the first cup of the day.', 66, 377, 19, MUTED, { maxWidth: 500 });
    button(p, HOTSPOTS.homeShop, 'Shop teas', FOREST, PAPER, true);
  }
  p.text(bold ? 'Customer favorites' : 'On the tea shelf', 64, 580, 35, FOREST, { face: 'serif', tracking: -1 });
  p.text('View all teas', 1183, 578, 16, FOREST, { weight: 500, align: 'right' });
  icon(p, 'next', 1205, 572);
  [EARL, JASMINE, ROSE].forEach((tea, i) => productTile(p, { x: 64 + i * 392, y: 602, w: 368, h: 190 }, tea));
}

function desktopShop(p: Pen): void {
  p.rect(0, 0, DESKTOP.w, DESKTOP.h, PAPER);
  desktopNav(p, 0, true);
  p.text('The tea collection', 62, 153, 56, FOREST, { face: 'serif', tracking: -2 });
  filterRow(p, 64, 180, FOREST);
  p.text('Sort by  ·  Featured', 1184, 205, 16, INK, { align: 'right', weight: 500 });
  icon(p, 'down', 1206, 199, 18);
  const first = HOTSPOTS.shopCard;
  TEAS.forEach((tea, i) => productTile(p, {
    ...first, x: first.x + (i % 4) * (first.w + 24), y: first.y + Math.floor(i / 4) * (first.h + 26),
  }, tea));
}

function statusBar(p: Pen): void {
  p.rect(0, 0, MOBILE.w, MOBILE.h, PAPER);
  p.text('9:41', 30, 29, 16, INK, { weight: 650 });
  for (let i = 0; i < 4; i++) p.rect(284 + i * 4.8, 24 - i * 2.5, 3.5, 4 + i * 2.5, INK, 1);
  icon(p, 'wifi', 318, 21, 18);
  p.box({ x: 335, y: 16, w: 24, h: 12 }, PAPER, 3, MUTED);
  p.rect(337, 18, 20, 8, INK, 1.5);
  p.rect(360, 20, 1.5, 4, INK, 1);
  p.rect(129, 827, 132, 5, INK, 2.5);
}

function mobileHeader(p: Pen, title: string | null, backBox?: Box, action?: 'heart' | 'bag' | 'lock'): void {
  statusBar(p);
  if (backBox) {
    const { x, y, w, h } = backBox;
    p.box(backBox, LINEN, h / 2);
    icon(p, 'back', x + w / 2, y + h / 2, 23);
  } else if (action === 'bag') icon(p, 'menu', 33, 68);
  if (action) icon(p, action, 356, 68, 23);
  if (title) p.text(title, 195, 75, 20, FOREST, { align: 'center', weight: 600 });
  else wordmark(p, { x: 90, y: 46, w: 210, h: 44 });
}

function mobileHome(p: Pen): void {
  mobileHeader(p, null, undefined, 'bag');
  p.rect(0, 100, MOBILE.w, 414, FOREST);
  p.text('Tea for slow', 195, 154, 48, PAPER, { align: 'center', face: 'serif', tracking: -1.6, maxWidth: 348 });
  p.text('mornings.', 195, 200, 49, PEACH, { align: 'center', face: 'italic', tracking: -1.6 });
  stillLife(p, { x: 0, y: 210, w: 390, h: 224 }, EARL, 'garden');
  button(p, HOTSPOTS.homeMobileShop, 'Shop Earl Grey', PEACH, FOREST, true);
  p.text('Best sellers', 22, 557, 31, FOREST, { face: 'serif', tracking: -1 });
  p.text('View all', 342, 554, 14, MUTED, { weight: 500, align: 'right' });
  icon(p, 'next', 360, 549, 18);
  [EARL, JASMINE].forEach((tea, i) => {
    const first = HOTSPOTS.homeMobileCard;
    const row = { ...first, y: first.y + i * (first.h + 14) };
    const { x, y, w, h } = row;
    p.box(row, PAPER, 14, LINE);
    stillLife(p, { x: x + 7, y: y + 7, w: 89, h: h - 14 }, tea, 'shelf', 9);
    p.text(tea.name, x + 110, y + 32, 22, FOREST, { face: 'serif', tracking: -0.4, maxWidth: 185 });
    p.text(tea.notes, x + 110, y + 55, 14, MUTED, { maxWidth: 193 });
    p.text(`$${tea.price}  ·  100 g`, x + 110, y + 80, 14, INK, { weight: 550 });
    icon(p, 'more', x + w - 20, y + h / 2, 17, MUTED);
  });
}

function mobileProduct(p: Pen): void {
  mobileHeader(p, null, HOTSPOTS.productBack, 'heart');
  stillLife(p, { x: 0, y: 100, w: 390, h: 293 }, EARL, 'closeup');
  for (let i = 0; i < 3; i++) p.circle(183 + i * 12, 378, 3, i === 0 ? EARL.ink : '#b7acc4');
  p.text(EARL.kind.toUpperCase(), 23, 426, 12, MUTED, { weight: 600, tracking: 1.8 });
  p.text(EARL.name, 21, 472, 43, FOREST, { face: 'serif', tracking: -1.3 });
  p.text(`$${EARL.price}`, 368, 469, 24, INK, { align: 'right', weight: 600 });
  for (let i = 0; i < 5; i++) icon(p, 'star', 30 + 18 * i, 497, 16, '#a46619');
  p.text('4.9  ·  128 reviews', 122, 502, 14, MUTED);
  p.text('Ceylon black tea, fragrant bergamot peel', 22, 540, 16, INK, { maxWidth: 346 });
  p.text('and a pinch of lavender. Try it with milk.', 22, 563, 16, INK, { maxWidth: 346 });
  p.text('Choose a size', 22, 606, 16, INK, { weight: 600 });
  p.text('Makes 40 cups', 368, 606, 14, MUTED, { align: 'right' });
  ['50 g', '100 g', '250 g'].forEach((label, i) => {
    const x = 22 + i * 119;
    p.box({ x, y: 622, w: 108, h: 46 }, i === 1 ? SAGE : PAPER, 11, i === 1 ? FOREST : LINE);
    p.text(label, x + 54, 651, 16, INK, { weight: i === 1 ? 650 : 450, align: 'center' });
  });
  p.text('Loose leaf  ·  Refillable tin', 195, 711, 15, MUTED, { align: 'center' });
  button(p, HOTSPOTS.productAdd, ADD_LABEL);
}

function priceLine(p: Pen, label: string, amount: string, y: number, total = false): void {
  const color = total ? INK : MUTED;
  const size = total ? 21 : 16;
  const weight = total ? 600 : 400;
  p.text(label, 22, y, size, color, { weight });
  p.text(amount, 368, y, size, color, { weight, align: 'right' });
}

function totals(p: Pen): void {
  priceLine(p, 'Subtotal', money(EARL.price), 605);
  priceLine(p, 'Standard shipping', money(shipping), 638);
  p.rect(22, 657, 346, 1, LINE);
  priceLine(p, 'Total', money(EARL.price + shipping), 693, true);
}

function mobileCart(p: Pen): void {
  mobileHeader(p, 'Your cart', HOTSPOTS.cartBack);
  p.rect(0, 101, MOBILE.w, 76, SAGE);
  icon(p, 'van', 35, 129, 24);
  p.text(`$${freeShipping - EARL.price} away from free shipping`, 58, 134, 15, FOREST, { weight: 500 });
  p.rect(22, 151, 346, 5, '#c7d4bf', 3);
  p.rect(22, 151, 346 * EARL.price / freeShipping, 5, FOREST, 3);
  stillLife(p, { x: 22, y: 204, w: 113, h: 120 }, EARL, 'shelf', 12);
  p.text(EARL.name, 152, 231, 24, INK, { face: 'serif' });
  p.text(`$${EARL.price}`, 368, 230, 17, INK, { weight: 600, align: 'right' });
  p.text('100 g  ·  Loose leaf tin', 152, 256, 14, MUTED);
  p.box({ x: 152, y: 277, w: 110, h: 38 }, PAPER, 19, LINE);
  p.line(165, 296, 177, 296, INK, 1.5);
  p.text('1', 207, 302, 16, INK, { weight: 500, align: 'center' });
  icon(p, 'plus', 242, 296, 16);
  p.text('Remove', 368, 301, 14, MUTED, { align: 'right' });
  p.rect(22, 349, 346, 1, LINE);
  p.text('Pairs well with', 22, 391, 26, FOREST, { face: 'serif', tracking: -0.5 });
  p.rect(22, 411, 346, 104, LINEN, 14);
  stillLife(p, { x: 32, y: 421, w: 84, h: 84 }, JASMINE, 'shelf', 10);
  p.text(JASMINE.name, 129, 454, 21, INK, { face: 'serif' });
  p.text(`${JASMINE.kind}  ·  $${JASMINE.price}`, 129, 480, 14, MUTED);
  p.circle(333, 463, 20, PAPER);
  icon(p, 'plus', 333, 463, 19);
  p.rect(22, 564, 346, 1, LINE);
  totals(p);
  button(p, HOTSPOTS.cartCheckout, 'Checkout', FOREST, PAPER, true);
}

function mobileCheckout(p: Pen): void {
  mobileHeader(p, 'Checkout', HOTSPOTS.checkoutBack, 'lock');
  p.text('Delivery', 22, 144, 30, FOREST, { face: 'serif', tracking: -0.7 });
  p.text('Edit', 368, 142, 15, MUTED, { weight: 500, align: 'right' });
  p.text('12 Clover Lane, Bellflower', 22, 177, 16, INK);
  p.text('tea@example.test', 22, 201, 15, MUTED);
  p.box({ x: 22, y: 222, w: 346, h: 76 }, SAGE, 12, FOREST);
  p.circle(45, 260, 9, FOREST);
  p.circle(45, 260, 4, PAPER);
  p.text('Standard shipping', 66, 253, 16, INK, { weight: 600 });
  p.text('3–5 business days', 66, 277, 14, MUTED);
  p.text(money(shipping), 351, 265, 16, INK, { align: 'right', weight: 500 });
  p.text('Payment', 22, 346, 29, FOREST, { face: 'serif', tracking: -0.7 });
  p.box({ x: 22, y: 365, w: 346, h: 62 }, PAPER, 12, LINE);
  icon(p, 'card', 51, 396, 25);
  p.text('Sample card  ••••  0042', 77, 402, 16, INK);
  icon(p, 'more', 346, 396, 16);
  p.text('Your order', 22, 479, 29, FOREST, { face: 'serif', tracking: -0.7 });
  stillLife(p, { x: 22, y: 498, w: 62, h: 66 }, EARL, 'shelf', 8);
  p.text(EARL.name, 100, 526, 18, INK, { weight: 500 });
  p.text('100 g tin  ·  Qty 1', 100, 550, 14, MUTED);
  p.text(money(EARL.price), 368, 536, 16, INK, { align: 'right' });
  totals(p);
  p.text('Sample checkout · No payment will be taken', 195, 729, 13, MUTED, { align: 'center', maxWidth: 346 });
  button(p, HOTSPOTS.checkoutPay, `Pay ${money(EARL.price + shipping)}`);
}

function mobileDone(p: Pen): void {
  mobileHeader(p, null);
  stillLife(p, { x: 0, y: 100, w: 390, h: 253 }, EARL, 'cup');
  p.circle(195, 352, 32, PAPER);
  p.circle(195, 352, 26, SAGE);
  icon(p, 'tick', 195, 352, 25, FOREST);
  p.text('Thank you!', 195, 436, 45, FOREST, { align: 'center', face: 'serif', tracking: -1.2 });
  p.text('Your Earl Grey is being packed.', 195, 475, 17, INK, { align: 'center' });
  p.text('Order LTC-4821', 195, 504, 15, MUTED, { align: 'center' });
  p.rect(22, 543, 346, 113, LINEN, 14);
  icon(p, 'van', 56, 583, 28);
  p.text('Estimated delivery', 84, 582, 16, MUTED);
  p.text('3–5 business days', 84, 613, 23, FOREST, { face: 'serif' });
  p.text('Sample order · Nothing was charged or sent', 195, 716, 13, MUTED, { align: 'center', maxWidth: 346 });
  button(p, HOTSPOTS.doneBackToShop, 'Back to shop', FOREST, PAPER, true);
}

export type SceneId = 'home-v1' | 'home-v2' | 'shop' | 'home-mobile' | 'product-mobile' | 'cart-mobile' | 'checkout-mobile' | 'done-mobile';

export interface Scene {
  readonly id: SceneId;
  readonly route: string;
  readonly viewport: Viewport;
  /** Output pixels per logical pixel, independent of the simulated device's DPR. */
  readonly scale: number;
  readonly draw: (pen: Pen) => void;
}

// Keep uncompressed software PNGs small. The browser encodes full desktop and high-density phone artwork.
const desktopScale = supportsCanvas() ? 1 : 0.5;
const mobileScale = supportsCanvas() ? 2 : 1;

export const SCENES: Readonly<Record<SceneId, Scene>> = Object.freeze({
  'home-v1': { id: 'home-v1', route: '/', viewport: DESKTOP, scale: desktopScale, draw: (p: Pen) => desktopHome(p, false) },
  'home-v2': { id: 'home-v2', route: '/', viewport: DESKTOP, scale: desktopScale, draw: (p: Pen) => desktopHome(p, true) },
  shop: { id: 'shop', route: '/shop', viewport: DESKTOP, scale: desktopScale, draw: desktopShop },
  'home-mobile': { id: 'home-mobile', route: '/', viewport: MOBILE, scale: mobileScale, draw: mobileHome },
  'product-mobile': { id: 'product-mobile', route: '/shop/earl-grey', viewport: MOBILE, scale: mobileScale, draw: mobileProduct },
  'cart-mobile': { id: 'cart-mobile', route: '/cart', viewport: MOBILE, scale: mobileScale, draw: mobileCart },
  'checkout-mobile': { id: 'checkout-mobile', route: '/checkout', viewport: MOBILE, scale: mobileScale, draw: mobileCheckout },
  'done-mobile': { id: 'done-mobile', route: '/order/done', viewport: MOBILE, scale: mobileScale, draw: mobileDone },
});

export interface RenderedScene { readonly scene: Scene; readonly png: Uint8Array; readonly width: number; readonly height: number }

function render(scene: Scene, scale: number): RenderedScene {
  const width = Math.max(1, Math.round(scene.viewport.w * scale));
  const height = Math.max(1, Math.round(scene.viewport.h * scale));
  const p = new Pen(width, height, scene.viewport);
  scene.draw(p);
  return { scene, png: p.png(), width, height };
}

export function renderScene(id: SceneId): RenderedScene {
  return render(SCENES[id], SCENES[id].scale);
}

export function renderThumbnail(id: SceneId, longEdge?: number): RenderedScene {
  const scene = SCENES[id];
  const { w, h } = scene.viewport;
  // Draw the cover at reading size with room for high-density displays. Even the
  // smaller software captures keep a separate, lower-resolution preview.
  const edge = longEdge ?? (w > h ? 896 : 640);
  return render(scene, Math.min(edge / Math.max(w, h), scene.scale * 0.8));
}

// A second invented shop for the reference library. Web studies match the 4:3 gallery frame.
// The app studies use a full phone viewport in both the library and its linked graph.
export const REFERENCE_WEB = { w: 800, h: 600 };
export const REFERENCE_HERO = { x: 0, y: 68, w: 800, h: 426 };
export const REFERENCE_BUTTON = { x: 40, y: 383, w: 174, h: 50 };
const referenceHouse = 'Briarfinch';
export const REFERENCE_BRAND = `${referenceHouse} Tea Co.`;

function webStudy(p: Pen, grid: boolean): void {
  p.rect(0, 0, 800, 600, PAPER);
  wordmark(p, { x: 40, y: 12, w: 228, h: 44 }, REFERENCE_BRAND, WINE);
  p.text('Shop tea', 488, 40, 16, WINE, { weight: 600 });
  p.text('Our gardens', 594, 40, 16, WINE);
  icon(p, 'bag', 748, 33, 22, WINE);
  p.rect(0, 67, 800, 1, LINE);
  if (!grid) {
    p.box(REFERENCE_HERO, '#f9e4d9');
    stillLife(p, { x: 352, y: 68, w: 448, h: 426 }, ROSE, 'closeup', 0, referenceHouse);
    p.text('HERBAL INFUSION', 41, 154, 13, WINE, { weight: 600, tracking: 2.2 });
    p.text('Rose', 38, 228, 76, WINE, { face: 'serif', tracking: -2 });
    p.text('Garden', 38, 302, 76, WINE, { face: 'italic', tracking: -2, maxWidth: 292 });
    p.text('Rose petals and tart hibiscus.', 41, 349, 18, WINE, { maxWidth: 285 });
    button(p, REFERENCE_BUTTON, 'Shop rose', WINE, PAPER, true);
    ['No caffeine', '100 g loose leaf', 'Makes 40 cups'].forEach((label, i) => {
      if (i) p.rect(i * 267, 522, 1, 50, LINE);
      p.text(label, 133 + i * 267, 555, 23, WINE, { face: 'serif', align: 'center' });
    });
    return;
  }
  p.text('Find your blend', 39, 137, 54, WINE, { face: 'serif', tracking: -2 });
  filterRow(p, 40, 167, WINE);
  [ROSE, JASMINE, EARL].forEach((tea, i) => {
    const x = 40 + i * 246;
    productTile(p, { x, y: 235, w: 228, h: 278 }, tea, referenceHouse);
    p.box({ x, y: 529, w: 228, h: 42 }, PAPER, 21, WINE);
    p.text('Add to cart', x + 114, 555, 15, WINE, { align: 'center', weight: 550 });
  });
}

function phoneStudy(p: Pen, express: boolean): void {
  statusBar(p);
  wordmark(p, { x: 90, y: 45, w: 210, h: 44 }, REFERENCE_BRAND, WINE);
  const total = money(ROSE.price + shipping);
  if (express) {
    stillLife(p, { x: 0, y: 98, w: 390, h: 285 }, ROSE, 'closeup', 0, referenceHouse);
    p.rect(0, 347, 390, 447, PAPER, 26);
    p.rect(171, 360, 48, 4, '#ccbcb7', 2);
    p.text('Express checkout', 22, 414, 35, WINE, { face: 'serif', tracking: -1 });
    p.text('Rose Garden  ·  100 g', 22, 459, 17, INK, { weight: 500 });
    p.text(money(ROSE.price), 368, 459, 17, INK, { align: 'right' });
    p.rect(22, 483, 346, 1, LINE);
    icon(p, 'van', 38, 523, 26, WINE);
    p.text('Clover Lane, Bellflower', 68, 518, 16, INK);
    p.text(`Standard shipping  ·  ${money(shipping)}`, 68, 543, 14, MUTED);
    icon(p, 'more', 355, 528, 18, WINE);
    p.rect(22, 564, 346, 1, LINE);
    icon(p, 'card', 38, 602, 26, WINE);
    p.text('Sample card  ••••  0021', 68, 607, 16, INK);
    icon(p, 'more', 355, 602, 18, WINE);
    p.rect(22, 640, 346, 1, LINE);
    priceLine(p, 'Total', total, 688, true);
    p.text('Demo only · No payment will be taken', 195, 726, 13, MUTED, { align: 'center' });
    button(p, primary, `Pay ${total}`, WINE);
  } else {
    p.text('Order confirmed', 195, 155, 40, WINE, { face: 'serif', align: 'center', tracking: -1.3, maxWidth: 350 });
    p.text('Sample order BT-104', 195, 190, 16, MUTED, { align: 'center' });
    stillLife(p, { x: 22, y: 221, w: 346, h: 255 }, ROSE, 'cup', 18, referenceHouse);
    p.text('Estimated delivery', 195, 527, 16, MUTED, { align: 'center' });
    p.text('November 23–25', 195, 570, 33, WINE, { face: 'serif', align: 'center' });
    p.rect(58, 622, 274, 2, LINE);
    ['Placed', 'Shipped', 'Delivered'].forEach((label, i) => {
      const x = 58 + i * 137;
      p.circle(x, 623, 12, i ? LINE : WINE);
      if (!i) icon(p, 'tick', x, 623, 14, PAPER);
      p.text(label, x, 662, 14, i ? MUTED : WINE, { align: 'center', weight: 500 });
    });
    p.text(`Rose Garden  ·  1 tin  ·  ${total} with shipping`, 195, 714, 14, MUTED, { align: 'center', maxWidth: 344 });
    button(p, primary, 'Continue shopping', WINE);
  }
}

export function renderReference(seed: number, width?: number, height?: number): Uint8Array {
  const viewport = seed < 2 ? REFERENCE_WEB : MOBILE;
  const p = new Pen(width ?? viewport.w, height ?? viewport.h, viewport);
  if (seed < 2) webStudy(p, seed === 1);
  else phoneStudy(p, seed === 3);
  return p.png();
}
