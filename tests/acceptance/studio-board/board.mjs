import assert from 'node:assert/strict';
import { findInPage } from '../../../tools/dev-preview/page.mjs';
import { checkBoard, frameName, pixels, readWork } from './checks.mjs';
import { viewport } from './fixture.mjs';

export const card = id => '.hq-canvas-item[data-node-id="' + id + '"]';

export async function drawRegion(ui, surface, area, kind) {
  await ui.probe(findInPage, { selector: surface, act: true });
  await ui.settle();
  const stroke = await ui.wait('both corners on the fitted capture', ({ surface, area, w, h }) => {
    const plane = document.querySelector(surface);
    const box = plane.getBoundingClientRect();
    const point = (u, v) => {
      const x = Math.round(box.left + u * box.width / w);
      const y = Math.round(box.top + v * box.height / h);
      return plane.contains(document.elementFromPoint(x, y)) && {
        x, y, px: Math.round((x - box.left) * w / box.width), py: Math.round((y - box.top) * h / box.height),
      };
    };
    const start = point(area.x, area.y);
    const end = point(area.x + area.width, area.y + area.height);
    return start && end && { start, end };
  }, { surface, area, ...viewport });
  const { start, end } = stroke;
  await ui.drag(start, end.x - start.x, end.y - start.y, kind);
  return { x: start.px, y: start.py, width: end.px - start.px, height: end.py - start.py };
}

export async function saved(ui, count) {
  await ui.wait('saved board with ' + count + ' cards', n =>
    document.querySelectorAll('.hq-canvas-item[data-node-id]').length === n
    && !!document.querySelector('.hq-canvas:not([data-gesture])')
    && !!document.querySelector('.hq-canvas-status[data-status="saved"]'), count);
  await ui.settle();
  return readWork(ui);
}

export async function place(ui, project, index) {
  const version = project.versions[index];
  const selector = '.hqp-project button[data-version="' + version.id + '"]';
  await ui.click(selector);
  await ui.visible(selector + '[aria-pressed="true"]');
  await ui.click(selector + ' + .hqp-version-actions button', 'Place on canvas');
  const work = await saved(ui, index + 1);
  const items = checkBoard(work, project, index + 1);
  await ui.visible(card(items[index].id) + '[data-selected="true"]');
  return items;
}

// Never scroll a transformed board node into view. A fit must make it reachable
// through the actual stage, including at the compact renderer size.
export async function center(ui, selector) {
  return ui.wait('uncovered center of ' + selector, sel => {
    const nodes = document.querySelectorAll(sel);
    if (nodes.length !== 1) return false;
    const [node] = nodes;
    const { left, top, width, height } = node.getBoundingClientRect();
    const x = left + width / 2, y = top + height / 2;
    return width && height && node.contains(document.elementFromPoint(x, y)) && { x, y, width, height };
  }, selector);
}

export async function fit(ui, project, items, report, phase) {
  await ui.click('.hq-canvas-toolbar button[aria-label="Fit all"]');
  await ui.settle();
  const geometry = await ui.probe(selectors => {
    const rect = element => {
      const { x, y, width, height } = element.getBoundingClientRect();
      return { x, y, width, height };
    };
    return {
      width: innerWidth, height: innerHeight, stage: rect(document.querySelector('.hq-canvas')),
      cards: selectors.map(sel => rect(document.querySelector(sel))),
    };
  }, items.map(item => card(item.id)));
  report.fits.push({ phase, ...geometry, frames: items.map(item => item.frame) });
  const { stage, cards } = geometry;
  const left = Math.min(...items.map(({ frame: f }) => f.x));
  const top = Math.min(...items.map(({ frame: f }) => f.y));
  const right = Math.max(...items.map(({ frame: f }) => f.x + f.width));
  const bottom = Math.max(...items.map(({ frame: f }) => f.y + f.height));
  // Fit all centers the union with 48 CSS px padding per side, capped at 100%.
  const zoom = Math.min(1, (stage.width - 96) / (right - left), (stage.height - 96) / (bottom - top));
  const near = (a, b) => assert(Math.abs(a - b) <= 1.5, 'Expected ' + a + ' near ' + b + ' CSS px');
  assert(zoom > 0);
  for (const [i, box] of cards.entries()) {
    const { id, frame } = items[i];
    assert(box.width > 0 && box.height > 0);
    assert(box.x >= Math.max(0, stage.x) && box.y >= Math.max(0, stage.y));
    assert(box.x + box.width <= Math.min(geometry.width, stage.x + stage.width));
    assert(box.y + box.height <= Math.min(geometry.height, stage.y + stage.height));
    near(box.width, frame.width * zoom);
    near(box.height, frame.height * zoom);
    near(box.x, stage.x + stage.width / 2 + (frame.x - (left + right) / 2) * zoom);
    near(box.y, stage.y + stage.height / 2 + (frame.y - (top + bottom) / 2) * zoom);
    await center(ui, card(id));
    await pixels(ui, card(id) + ' .hq-canvas-capture img', project.versions[i]);
  }
  return geometry;
}

export async function editBoard(ui, project, items, report) {
  await fit(ui, project, items, report, 'placed');
  await ui.shot('placed');
  const [other, target] = items;
  const selector = card(target.id);
  const point = await center(ui, selector);
  const dx = target.frame.x >= other.frame.x ? 26 : -26;
  const dy = target.frame.y >= other.frame.y ? 18 : -18;
  await ui.drag(point, dx, dy, 'move');
  const moved = checkBoard(await saved(ui, 2), project);
  assert.deepEqual(moved[0], other);
  const before = target.frame, after = moved[1].frame;
  assert.equal(moved[1].id, target.id);
  assert.equal(after.width, before.width);
  assert.equal(after.height, before.height);
  assert((after.x - before.x) * dx > 0 && (after.y - before.y) * dy > 0, 'Frame must move in both drag directions');
  await fit(ui, project, moved, report, 'moved');

  const handle = await center(ui, '.hq-canvas-selection [data-resize-handle="se"]');
  const current = await center(ui, selector);
  assert(Math.abs(handle.x - current.x - current.width / 2) < 2);
  assert(Math.abs(handle.y - current.y - current.height / 2) < 2);
  await ui.drag(handle, -Math.round(current.width * 0.18), -Math.round(current.height * 0.18), 'resize');
  const resized = checkBoard(await saved(ui, 2), project);
  assert.deepEqual(resized[0], other);
  assert.equal(resized[1].id, target.id);
  const smaller = resized[1].frame;
  assert.equal(smaller.x, after.x);
  assert.equal(smaller.y, after.y);
  assert(smaller.width < after.width && smaller.height < after.height, 'Southeast handle must shrink both dimensions');

  await ui.tap(await center(ui, selector), 2);
  await ui.type('.hq-canvas-rename input[aria-label="Rename frame"]', frameName, 'Enter');
  await ui.visible(selector + '[aria-label="' + frameName + '"]');
  const named = checkBoard(await saved(ui, 2), project);
  assert.deepEqual(named, [other, { ...resized[1], label: frameName }]);
  await fit(ui, project, named, report, 'edited');
  await ui.shot('edited');
  return named;
}

export async function playFromCard(ui, item) {
  const selector = card(item.id) + '[aria-label="' + frameName + '"]';
  await ui.tap(await center(ui, selector));
  await ui.visible(selector + '[data-selected="true"]');
  await ui.click('.hq-canvas-screen-actions button', 'Play from here');
}
