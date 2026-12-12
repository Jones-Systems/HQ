import assert from 'node:assert/strict';
import { test } from 'node:test';
import { inflateSync } from 'node:zlib';
import type { Hotspot, Viewport } from '../../../flows/src/contract.ts';
import { validateFlow } from '../../../flows/src/model.ts';
import { summarize } from '../../../projects/src/content.ts';
import { DEFAULT_LIMITS } from '../../../projects/src/controller.ts';
import { createBridgeWorkspaceDocuments } from '../bridge-documents.ts';
import { bindFlowToProject } from '../project-versions.ts';
import { createSampleWorkspace, SAMPLE_PROJECT } from '../sample/index.ts';
import { EARL } from '../sample/tea-art.ts';

function dimensions(png: Uint8Array) {
  const header = new DataView(png.buffer, png.byteOffset, png.byteLength);
  return { w: header.getUint32(16), h: header.getUint32(20) };
}

// The Node pen writes unfiltered RGB rows in one IDAT. Check the actual stored pixels independently
// of the coordinates exported by the artwork. The first card must show the blend sold in this flow.
function checkLinks(png: Uint8Array, viewport: Viewport, links: readonly Hotspot[]): void {
  const { w, h } = dimensions(png);
  const view = new DataView(png.buffer, png.byteOffset, png.byteLength);
  assert.equal(view.getUint32(37), 0x49444154, 'IDAT after IHDR');
  const rows = inflateSync(png.subarray(41, 41 + view.getUint32(33)));
  const stride = 1 + w * 3;
  assert.equal(rows.length, stride * h);
  const pixel = (x: number, y: number) => rows.readUIntBE(y * stride + 1 + x * 3, 3);
  for (const { id, rect } of links) {
    const left = Math.round(rect.x * w / viewport.w);
    const right = Math.round((rect.x + rect.width) * w / viewport.w) - 1;
    const top = Math.round(rect.y * h / viewport.h);
    const bottom = Math.round((rect.y + rect.height) * h / viewport.h) - 1;
    const cx = Math.floor((left + right) / 2);
    const cy = Math.floor((top + bottom) / 2);
    if (id === 'h-shop-home') {
      // The wordmark has no button background. Both the flower and the name must be inside the link.
      const paper = pixel(left, top);
      const hasInk = (x: number, end: number) => {
        for (let row = top; row <= bottom; row++) {
          for (let col = x; col < end; col++) if (pixel(col, row) !== paper) return true;
        }
        return false;
      };
      assert.ok(hasInk(left, left + Math.floor((right - left) / 8)) && hasInk(cx, right), 'shop logo');
    } else {
      assert.notEqual(pixel(cx, top), pixel(cx, top - 1), `${id} top`);
      assert.notEqual(pixel(cx, bottom), pixel(cx, bottom + 1), `${id} bottom`);
      assert.notEqual(pixel(left, cy), pixel(left - 1, cy), `${id} left`);
      assert.notEqual(pixel(right, cy), pixel(right + 1, cy), `${id} right`);
      if (id === 'h-home-card') {
        assert.equal(pixel(left + Math.round(15 * w / viewport.w), cy), Number.parseInt(EARL.ground.slice(1), 16), 'Earl Grey card');
      }
    }
  }
}

test('Larkspur artwork in the seeded session', async (t) => {
  const { workspace, memory } = await createSampleWorkspace();
  const documents = createBridgeWorkspaceDocuments(memory.transport);
  const { content } = await workspace.contentFor(SAMPLE_PROJECT);
  const read = async (digest: string) => {
    const png = await documents.getBlob(digest);
    assert.ok(png);
    return png;
  };

  await t.test('the desktop redesign covers the gallery and keeps its original for Compare', async () => {
    const homes = content.versions.filter((v) => v.capture.route === '/' && v.capture.viewport.w > v.capture.viewport.h);
    assert.equal(homes.length, 2);
    const [first, second] = homes;
    assert.equal(second.basedOn, first.id);
    assert.notEqual(second.capture.captureDigest, first.capture.captureDigest);
    const cover = summarize(content).cover;
    assert.ok(cover);
    assert.equal(cover.digest, second.thumbnail?.digest);
    assert.deepEqual(dimensions(await read(cover.digest)), { w: 512, h: 320 }, 'bounded software cover');
  });

  await t.test('every version has a separate thumbnail with accurate dimensions within the gallery budget', async () => {
    let urlBytes = 0;
    for (const version of content.versions) {
      const { thumbnail, capture } = version;
      assert.ok(thumbnail && capture.captureDigest);
      assert.notEqual(thumbnail.digest, capture.captureDigest);
      const png = await read(thumbnail.digest);
      assert.equal(png.byteLength, thumbnail.bytes);
      assert.ok(thumbnail.bytes <= DEFAULT_LIMITS.maxThumbnailBytes);
      const { w, h } = dimensions(png);
      assert.deepEqual({ w, h }, { w: thumbnail.w, h: thumbnail.h });
      const full = dimensions(await read(capture.captureDigest));
      assert.ok(w < full.w && h < full.h);
      assert.ok(Math.abs(w - h * capture.viewport.w / capture.viewport.h) <= 0.5);
      if (capture.viewport.w < capture.viewport.h) assert.deepEqual({ w, h }, { w: 296, h: 640 });
      urlBytes += 'data:image/png;base64,'.length + 4 * Math.ceil(png.byteLength / 3);
    }
    assert.ok(urlBytes <= 64 * 1024 * 1024);
  });

  await t.test('each mobile and desktop link sits on the control in its pinned capture', async () => {
    const { flows } = await workspace.flowsFor(SAMPLE_PROJECT);
    assert.equal(flows.length, 2);
    for (const flow of flows) {
      assert.deepEqual(validateFlow(flow), []);
      assert.ok(bindFlowToProject(flow, content).screens.every((item) => item.binding === 'exact'));
      assert.equal(flow.hotspots.length, flow.platform === 'ios' ? 9 : 2);
      for (const screen of flow.screens) {
        const links = flow.hotspots.filter((link) => link.screenId === screen.id);
        assert.ok(links.length > 0);
        checkLinks(await read(screen.captureDigest!), screen.viewport, links);
      }
    }
  });

  await t.test('library and graph share four distinct images, with two full portrait phone screens', async () => {
    const { library, graph } = await workspace.closure.references();
    const records = Object.values(library.state.references);
    const images = new Set(records.map((ref) => ref.asset?.digest));
    assert.equal(images.size, 4);
    assert.deepEqual(new Set(Object.values(graph.state.captures).map((capture) => capture.asset?.digest)), images);
    assert.equal(records.filter((ref) => ref.source.kind === 'app').length, 2);
    for (const ref of records) {
      assert.ok(ref.asset);
      const actual = dimensions(await read(ref.asset.digest));
      assert.deepEqual(actual, { w: ref.asset.w, h: ref.asset.h });
      if (ref.source.kind === 'app') assert.deepEqual(actual, { w: 390, h: 844 });
      else assert.equal(actual.w * 3, actual.h * 4);
    }
  });
});
