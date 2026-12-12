import assert from 'node:assert/strict';
import { center } from '../studio-board/board.mjs';
import { pixels, readWork } from '../studio-board/checks.mjs';
import { sha256, viewport } from '../studio-board/fixture.mjs';
import { readBlob } from '../studio-live/readback.mjs';

// Supply only the file selection. The bookmark's change handler owns the source
// and the visible queue still requires an explicit import.
async function selectScreenshot(title, color, { w, h }) {
  const inputs = document.querySelectorAll('.hq-refs-source-actions input[type=file][aria-label="Choose a screenshot for this source"]');
  if (inputs.length !== 1 || inputs[0].disabled) throw Error('Expected one bookmark screenshot chooser');
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#fff9ed';
  ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = color;
  ctx.fillRect(24, 96, w - 48, 280);
  ctx.fillRect(24, 550, w - 48, 68);
  ctx.font = 'bold 24px sans-serif';
  ctx.fillText('Guest checkout', 24, 60);
  ctx.fillText('Market tote', 24, 430);
  ctx.fillText('$24', 310, 430);
  ctx.fillStyle = 'white';
  ctx.fillText(title, 48, 593);
  const hash = async data => 'sha256:' + new Uint8Array(await crypto.subtle.digest('SHA-256', data)).toHex();
  const png = await new Promise(resolve => canvas.toBlob(resolve, 'image/png'));
  if (png?.type !== 'image/png' || !png.size || png.size > 256 * 1024) throw Error('Expected a small local PNG');
  const transfer = new DataTransfer();
  transfer.items.add(new File([png], title + '.png', { type: png.type, lastModified: Date.UTC(2026, 0, 1) }));
  inputs[0].files = transfer.files;
  inputs[0].dispatchEvent(new Event('change', { bubbles: true }));
  return { digest: await hash(await png.arrayBuffer()), rgba: await hash(ctx.getImageData(0, 0, w, h).data) };
}

// Read both notices in one renderer turn. Waiting for clearance could let a toast expire.
function placementFrame(title) {
  const failures = [];
  function one(name, matches) {
    if (matches.length !== 1) failures.push(`Expected one ${name}, found ${matches.length}`);
    return matches[0];
  }
  function measure(name, element) {
    if (!element) return null;
    const box = element.getBoundingClientRect().toJSON();
    const visible = element.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true })
      && !element.closest('[hidden], [inert], [aria-hidden="true"], [aria-disabled="true"], :disabled')
      && box.width > 0 && box.height > 0 && box.left >= 0 && box.top >= 0
      && box.right <= innerWidth && box.bottom <= innerHeight;
    if (!visible) failures.push('Hidden, disabled or clipped ' + name);
    return { box, visible };
  }
  function action(notice, label) {
    const button = one(label, [...(notice?.querySelectorAll('button') ?? [])]
      .filter(el => el.innerText.trim() === label));
    if (!button) return null;
    const target = measure(label, button);
    const { left, top, width, height } = target.box;
    const inset = [0.2, 0.5, 0.8];
    target.points = inset.flatMap(dx => inset.map(dy => {
      const x = left + width * dx, y = top + height * dy;
      return { x, y, hit: button.contains(document.elementFromPoint(x, y)) };
    }));
    if (target.points.some(point => !point.hit)) failures.push('Blocked ' + label);
    return target;
  }

  const placement = one('placement', document.querySelectorAll('.hq-canvas-status .hq-canvas-placement'));
  const active = '.hq-toast-viewport .hq-toast-slot:not([inert]):not([aria-hidden="true"])';
  const saved = one('saved reference', [...document.querySelectorAll(active + ' .hq-toast[data-tone="success"]')]
    .filter(el => el.getAttribute('aria-label') === `Saved “${title}”`));
  function notice(name, element, selector) {
    const target = measure(name, element);
    if (!target) return null;
    const message = element.querySelector(selector);
    if (!message?.innerText.includes(title)) failures.push('Missing reference title in ' + name);
    target.message = measure(name + ' message', message);
    return target;
  }
  const canvas = notice('placement', placement, '.hq-toast-text');
  const toast = notice('saved reference', saved, '.hq-toast-title');
  // The painted toast body passes pointer events through to the board.
  let overlapArea = null;
  if (canvas && toast) {
    const a = canvas.box, b = toast.box;
    overlapArea = Math.max(0, Math.min(a.right, b.right) - Math.max(a.left, b.left))
      * Math.max(0, Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top));
    if (overlapArea > 0) failures.push('Saved reference overlaps Canvas placement');
  }
  return { width: innerWidth, height: innerHeight, theme: document.documentElement.dataset.theme,
    toastId: saved?.closest('.hq-toast-slot').dataset.toastId, placement: canvas, savedReference: toast, overlapArea,
    undo: action(placement, 'Undo'), rateTaste: action(saved, 'Rate taste'), failures };
}

export async function projectJourney(ui, report) {
  const { read, wait, see, click, field, key, card, screen, documentAt, restart, noRemoteResources, openSource } = ui;
  const result = report.project = { decoded: [] };
  const probes = { probe: read, wait, recordImage: image => result.decoded.push(image) };
  const source = { kind: 'url', url: report.bookmark.url.split('#')[0] };
  const saved = '.hq-canvas-status[data-status="saved"]';
  const picker = '.hq-canvas-popover[aria-label="Add item"] section[aria-label="References"]';
  const projects = '[data-hq-nav-id="section:projects"]';

  async function gallery() {
    await click(projects);
    await see('.hqp-gallery, .hqp-project');
    if (await read(() => !!document.querySelector('.hqp-project'))) await click('.hqp-back', 'All projects');
    await see('.hqp-gallery');
    assert.ok(await read(() => !document.querySelector('[data-hqd-sample]')));
  }
  async function importFor(name, title, color) {
    await gallery();
    await click('.hqp-gallery button', 'New project');
    await field('form[aria-label="New project"] input', name);
    await click('form[aria-label="New project"] button', 'Create project');
    await see('.hqp-project:not([aria-busy]) .hqp-title', name);
    const projectId = await read(() => document.querySelector('.hqp-project').dataset.project);
    assert.match(projectId, /^project-[a-f0-9-]{36}$/);
    await openSource();
    await see('.hq-refs-source-actions button:not(:disabled)', 'Import screenshot');
    const image = await read(selectScreenshot, title, color, viewport);
    await wait('Bookmark prefilled the screenshot source', url =>
      document.querySelector('.hq-refs-import-form input[type=url]')?.value === url, report.bookmark.url);
    await click('.hq-refs-import-form button[type=submit]', 'Import image');
    await see('.hq-refs-queue-row[data-status=saved]', title + '.png');
    await click(card(title));
    await see('.hq-refs-lightbox h3', title);
    const id = 'ref_' + sha256(JSON.stringify({ asset: image.digest, kind: 'screenshot', source, v: 1 })).slice(7);
    await pixels(probes, '.hq-refs-detail-image[alt="' + title + '"]', { id, ...image });
    await click('.hq-refs-filing label:has(input:not(:checked))', 'Review');
    await see('.hq-refs-filing label:has(input:checked)', 'Review');
    await click('.hq-refs-lightbox-actions button', 'Use in ' + name);
    await see('.hq-refs-lightbox-actions .hq-status-label', 'Used in ' + name);
    await click('.hq-refs-detail-head button', 'Close reference details');
    await see(card(title) + ':focus');
    await click('.hq-refs-collections button', 'In project');
    await see('.hq-refs-summary [role=status]', '1 shown');
    await see(card(title));
    await click('[data-hq-nav-id="section:canvas"]');
    return { name, projectId, title, label: title + ' · Screenshot', id, ...image };
  }
  async function choices(item) {
    await see('button.shell-active-project[aria-label="Change project (' + item.name + ')"]');
    await see('.hqd-crumb li[aria-current="page"]', 'Canvas');
    const names = await read(() => [...document.querySelectorAll('button.shell-active-project')]
      .filter(button => button.getClientRects().length).map(button => button.innerText));
    assert.deepEqual(names, [item.name]);
    await see(saved);
    await click('.hq-canvas-toolbar button[aria-label="Add item"]:not([aria-disabled=true])');
    const choice = picker + ' button[title="' + item.label + '"]';
    await see(choice);
    assert.deepEqual(await read(s => [...document.querySelectorAll(s + ' button')].map(b => b.title), picker), [item.label]);
    return choice;
  }
  async function snapshot() {
    const work = await readWork(probes);
    assert.deepEqual([work.requests, work.outbox, work.receipts], [[], [], []]);
    assert.equal(work.board.length, 1);
    const registry = work.projects.find(doc => doc.key === 'design/projects/design.projects/provisional-registry');
    return { board: work.board[0], registry, library: await documentAt('design/references/library'),
      graph: await documentAt('design/references/graph'), links: await documentAt('design/references/links') };
  }

  // The sample ends in dark mode. Switch before the import starts the saved toast's timer.
  await screen('before-import', 1440, 'light');
  const first = result.first = await importFor('Market', 'Review order', '#164d55');
  await click(await choices(first));
  await see('.hq-canvas-item[aria-pressed=true]', first.label);
  await see(saved);
  const notices = result.placementNotices = [];
  async function checkNotices(width, height, theme) {
    const frame = await read(placementFrame, first.title);
    notices.push(frame);
    assert.deepEqual([frame.width, frame.height, frame.theme], [width, height, theme]);
    assert.deepEqual(frame.failures, [], 'Placement and saved reference at ' + width);
    assert.ok(frame.toastId && frame.toastId === notices[0].toastId, 'Expected the original saved reference');
  }
  await checkNotices(1440, 900, 'light');
  const canvasId = first.projectId + '-canvas';
  const board = await documentAt('design.canvas.arrangement.v1/' + canvasId);
  result.board = { revision: board.revision, digest: board.valueDigest };
  const layout = JSON.parse(board.value.text);
  assert.deepEqual([layout.projectId, layout.canvasId, layout.items.length], [first.projectId, canvasId, 1]);
  const [placement] = layout.items;
  assert.deepEqual(placement.ref, { providerId: 'hq.design.references',
    entityId: first.projectId + '/' + first.id, revision: first.digest });
  result.placement = placement;
  await screen('placement', 760, 'dark');
  await checkNotices(760, 560, 'dark');
  await screen('placement', 1440, 'light');
  report.checks.push('Placement Undo and saved reference Rate taste stayed visible and separately reachable');

  async function verifyPlacement(label) {
    const node = '.hq-canvas-item[data-node-id="' + placement.id + '"][aria-label="' + first.label + '"]';
    await see(saved);
    await pixels(probes, node + ' [data-kind="reference-image"] .hq-canvas-capture img[src^="data:image/png;base64,"]', first);
    await center(probes, node);
    assert.equal(sha256(Buffer.from(await read(readBlob, first.digest))), first.digest);
    assert.ok(await read(() => !document.querySelector('[data-hqd-sample], .hq-canvas-notice, .hq-canvas-item :is(a, iframe)')));
    await screen(label, 1440, 'light');
  }
  await verifyPlacement('placed');
  report.checks.push('Filed a local screenshot from the bookmark and placed its exact project reference');

  const other = result.other = await importFor('Outlet', 'Confirm order', '#793755');
  assert.notEqual(first.projectId, other.projectId);
  assert.notEqual(first.digest, other.digest);
  await choices(other);
  assert.ok(await read(() => !document.querySelector('.hq-canvas-item, .hq-canvas-notice')));
  await key('Escape');
  await gallery();
  const before = await snapshot();
  assert.deepEqual(before.board, board);
  assert.equal(before.links.value.links[report.bookmark.id].url, report.bookmark.url);
  const { references, uses } = before.library.value;
  assert.equal(before.registry.value.projects.length, 2);
  assert.equal(Object.keys(uses).length, 2);
  for (const item of [first, other]) {
    assert.ok(before.registry.value.projects.some(p => p.id === item.projectId && p.name === item.name));
    const record = references[item.id];
    assert.deepEqual([record.source, record.asset.digest, record.rights.status], [source, item.digest, 'unknown']);
    assert.ok(Object.values(uses).some(use => use.referenceId === item.id && use.projectId === item.projectId && use.tombstonedAt === null));
    assert.ok(Object.values(before.graph.value.captures).some(c => c.referenceId === item.id && c.asset.digest === item.digest));
  }
  const review = Object.values(before.links.value.collections).find(c => c.name === 'Review');
  assert.deepEqual(review.referenceIds, [report.bookmark.id, first.id, other.id]);
  await noRemoteResources();
  report.checks.push('Different pixels at one URL have separate identities, uses and Canvas choices');

  result.restart = await restart(report.restart.after);
  await click('.hqp-gallery button[data-key="workspace:' + first.projectId + '"]', first.name);
  await click('.hqp-project[data-project="' + first.projectId + '"] .hqp-head-actions button:not([aria-disabled=true])', 'Open canvas');
  await verifyPlacement('restored');
  await choices(first);
  assert.deepEqual(await snapshot(), before);
  report.checks.push('Restart preserved the original placement, PNG, decoded pixels and reference documents');
}
