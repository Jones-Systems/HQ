import assert from 'node:assert/strict';
import { findInPage } from '../../../tools/dev-preview/page.mjs';
import { viewport } from '../studio-board/fixture.mjs';

// Both illustrations in studio-board/fixture.mjs paint the same bottom button.
// The center misses the default link. The cream gap above it hits only the default.
export const artwork = { x: 22, y: 579, width: 346, height: 59 };
export const defaultArea = { x: 78, y: 550, width: 234, height: 44 };
const center = { x: artwork.x + artwork.width / 2, y: artwork.y + artwork.height / 2 };
const gap = { x: center.x, y: 564 };

// A miss reveals link hints and can resize the stage. Map each tap afresh from
// the capture, independently of where the player put the transparent button.
export async function artworkPoint(ui, player, link, inside) {
  const from = link.screenId, to = link.transition.target.screenId;
  const frame = player + '[data-current="' + from + '"] [data-stage][data-hotspots="off"] [data-screen="' + from + '"]';
  const edge = 'button[data-edge-id="' + link.id + '"][data-from="' + from + '"][data-to="screen:' + to + '"][data-resolution="ok"]';
  const source = inside ? center : gap;
  assert.deepEqual(link.rect, artwork, 'Saved link bounds on ' + from);
  const image = await ui.probe(findInPage, { selector: frame + ' > img', act: true });
  assert.equal(image.count, 1, 'Expected one active capture on ' + from);
  await ui.settle();
  const point = await ui.probe(({ frame, edge, source, inside, w, h }) => {
    const screen = document.querySelector(frame);
    const img = screen.querySelector(':scope > img');
    const buttons = screen.querySelectorAll(edge);
    if (buttons.length !== 1 || buttons[0].matches(':disabled, [aria-disabled="true"]')) throw Error('Expected one enabled ' + edge);
    const [button] = buttons;
    const box = img.getBoundingClientRect();
    const sx = box.width / w, sy = box.height / h;
    const x = Math.round(box.left + source.x * sx), y = Math.round(box.top + source.y * sy);
    const hit = document.elementFromPoint(x, y);
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 1;
    const ctx = canvas.getContext('2d');
    ctx.drawImage(img, Math.floor(source.x), Math.floor(source.y), 1, 1, 0, 0, 1, 1);
    return { x, y, source, rgba: [...ctx.getImageData(0, 0, 1, 1).data], image: box.toJSON(),
      button: button.getBoundingClientRect().toJSON(), hit: inside ? button.contains(hit) : hit === screen };
  }, { frame, edge, source, inside, ...viewport });
  const { image: box, button } = point;
  const sx = box.width / viewport.w, sy = box.height / viewport.h;
  assert(sx > 0 && sy > 0 && Math.abs(box.width - viewport.w * sy) <= 1, 'Expected a fitted capture');
  assert(Math.abs(button.left - box.left - artwork.x * sx) <= 1 && Math.abs(button.width - artwork.width * sx) <= 1
    && Math.abs(button.top - box.top - artwork.y * sy) <= 1 && Math.abs(button.height - artwork.height * sy) <= 1,
    'Rendered link must align with the illustrated button on ' + from);
  assert.deepEqual(point.rgba, inside ? [16, 57, 70, 255] : [255, 249, 235, 255], 'Expected button ink or cream gap');
  assert(point.hit, 'Wrong pointer target at ' + JSON.stringify(point));
  return point;
}

export async function missDefault(ui, player, link) {
  const selected = player + '[data-current="' + link.screenId + '"]';
  const outside = await artworkPoint(ui, player, link, false);
  const notice = sel => document.querySelector(sel + ' [data-player-miss]')?.textContent;
  assert.equal(await ui.probe(notice, selected), undefined, 'Unexpected earlier miss');
  await ui.tap(outside);
  const miss = await ui.wait('recorded miss on ' + link.screenId, notice, selected);
  const match = /^No hotspot at (\d+), (\d+)\.$/.exec(miss);
  assert(match, miss);
  const x = Number(match[1]), y = Number(match[2]);
  assert(x >= defaultArea.x && x < defaultArea.x + defaultArea.width
    && y >= defaultArea.y && y < defaultArea.y + defaultArea.height && y < artwork.y,
    'Miss must land in the part of the default link above the artwork');
  await ui.visible(selected + ' [data-stage][data-hotspots="on"]');
  return { outside, miss };
}
