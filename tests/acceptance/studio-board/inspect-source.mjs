import assert from 'node:assert/strict';
import { center } from './board.mjs';
import { pixels } from './checks.mjs';
import { unsentEditor } from './journey.mjs';

const inspect = '.hqr-draft button[aria-label="Inspect source"][aria-haspopup="dialog"]';
const dialog = '.hqd-source-inspect[role="dialog"][aria-modal="true"]';
const action = dialog + ' .hq-dialog-actions button:enabled:focus';

async function checkImage(ui, root, version, mark) {
  await pixels(ui, root + ' img', version);
  if (mark) await ui.visible(root + ' .hqd-source-mark[data-point] > span', mark.letter);
  const view = await ui.probe(sel => {
    const surface = document.querySelector(sel);
    const img = surface.querySelector('img');
    const { x, y, width, height } = img.getBoundingClientRect();
    const { filter, opacity } = getComputedStyle(img);
    const uncovered = [1, width / 2, width - 1].every(dx => [1, height / 2, height - 1].every(dy =>
      document.elementFromPoint(x + dx, y + dy) === img));
    const marks = [...surface.querySelectorAll('.hqd-source-mark')].map(el => {
      const { x, y, width, height } = el.getBoundingClientRect();
      return { letter: el.dataset.letter, x, y, width, height };
    });
    return { x, y, width, height, uncovered, marks, kind: img.dataset.hqdSurface, filter, opacity };
  }, root);
  assert.deepEqual([view.kind, view.filter, view.opacity], ['capture', 'none', '1']);
  assert.ok(view.uncovered && view.width > 0 && view.height > 0, 'Source image clipped or covered in ' + root);
  assert.equal(view.marks.length, mark ? 1 : 0);
  if (mark) {
    const { viewport, scroll, target } = mark.anchor;
    const [pin] = view.marks;
    assert.deepEqual([pin.letter, pin.width, pin.height], [mark.letter, 0, 0]);
    const x = view.x + (target.rect.x - scroll.x) * view.width / viewport.w;
    const y = view.y + (target.rect.y - scroll.y) * view.height / viewport.h;
    assert.ok(Math.abs(view.width - view.height * viewport.w / viewport.h) <= 1, 'Distorted source image');
    assert.ok(Math.abs(pin.x - x) <= 1 && Math.abs(pin.y - y) <= 1,
      `Expected mark ${pin.letter} at (${x}, ${y}) in ${root}, found (${pin.x}, ${pin.y})`);
  }
  return view;
}

async function selectedDraft(ui, draft) {
  await unsentEditor(ui, draft);
  await ui.visible('.hqr-draft-attachments .hqr-hint', 'Only checked images are included.');
  const selection = await ui.probe(() => ({
    selected: [...document.querySelectorAll('.hqr-request-row[aria-current="true"]')]
      .map(row => row.closest('li').dataset.hqMotionKey),
    attachments: document.querySelectorAll('.hqr-draft input[type="checkbox"]').length,
  }));
  assert.deepEqual(selection, { selected: [draft.requestId], attachments: 0 });
}

export async function inspectSource(ui, report, project, draft) {
  const [harbor, crossings] = project.versions;
  const [mark] = draft.annotations;
  assert.deepEqual([crossings.title, crossings.id], ['Crossings', draft.sources[0].versionId]);
  assert.notEqual(crossings.rgba, harbor.rgba);
  const label = `${crossings.title} · v1 · ${crossings.build}`;
  const proof = report.inspection = { versionId: crossings.id, hits: {} };
  await selectedDraft(ui, draft);
  await ui.visible('.hqr-source strong', label);
  await ui.visible(inspect + ' .hqd-source-mark > span', mark.letter);
  await ui.shot('draft-source', { reveal: inspect });
  proof.inline = await checkImage(ui, inspect, crossings, mark);
  proof.hits.inspect = await center(ui, inspect);
  await ui.click(inspect, 'Inspect source');
  await ui.visible(dialog + ' .hq-dialog-title', 'Source preview');
  await ui.visible(dialog + ' .hqd-source-caption:focus p', label + ' · Revision ' + crossings.sourceRevision);
  await ui.visible(dialog + ' .hqd-source-caption li', mark.letter + ' ' + mark.note);
  await ui.press('Tab');
  await ui.visible(action, 'Hide marks');
  proof.hits.hide = await center(ui, action);
  proof.preview = await checkImage(ui, dialog, crossings, mark);
  await ui.shot('source-preview');

  await ui.press('Space');
  await ui.visible(action, 'Show marks');
  proof.hits.show = await center(ui, action);
  assert.deepEqual(await checkImage(ui, dialog, crossings), { ...proof.preview, marks: [] });
  await ui.shot('source-without-marks');
  await ui.press('Space');
  await ui.visible(action, 'Hide marks');
  assert.deepEqual(await checkImage(ui, dialog, crossings, mark), proof.preview);
  await ui.press('Tab');
  await ui.visible(action, 'Back to draft');
  proof.hits.back = await center(ui, action);
  await ui.press('Enter');
  await ui.wait('Inspect source regains focus', ({ dialog, inspect }) =>
    !document.querySelector(dialog) && document.activeElement?.matches(inspect), { dialog, inspect });
  await selectedDraft(ui, draft);
  await checkImage(ui, inspect, crossings, mark);
  await ui.shot('source-returned');
}
