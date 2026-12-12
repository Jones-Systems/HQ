import assert from 'node:assert/strict';
import { attachSite, frameGeometry } from './browser.mjs';
import { digest, fragment, intent, note, projectName, region, route, viewport } from './fixture.mjs';
import { sizes } from './native-checks.mjs';
import { displayedImage, readBlob, verifyCapture, verifyComment, verifyLink, verifyRequest } from './readback.mjs';

export { sizes };

export async function journey({ session, ui, runtime, site, report, step, check, snapshot, evidence, observer }) {
  const { click, fill, probe, see, shot, wait } = ui;
  const original = report.viewport;
  const appearance = async () => {
    const features = { 'prefers-color-scheme': report.theme, 'prefers-reduced-motion': 'reduce' };
    await session.media({ features });
    await wait('HQ appearance', async () => (await session.pageState()).theme === report.theme);
    await session.settle();
  };
  const image = selector => wait('Decoded ' + selector, () => probe(displayedImage, selector));
  const centre = selector => probe(selector => document.querySelector(selector).scrollIntoView({ block: 'center' }), selector);
  const website = '.hqs-website';
  const change = '.hqw-review [aria-label="Change request"]';
  const location = route + fragment;

  await step('Empty saved workspace', async () => {
    await appearance();
    if (!await session.eval('!!document.querySelector(".hqp-gallery")')) await session.openDomain('Design');
    await see('Empty Projects gallery', `document.querySelector('.hqp-gallery')?.innerText.includes('No projects yet')`);
    if (await session.eval(`[...document.querySelectorAll('.gs-card button')].some(b => b.offsetWidth && b.innerText.trim() === 'Hide')`)) {
      await click('.gs-card button', 'Hide');
      await session.settle();
    }
    const empty = await snapshot();
    assert.ok(!empty.registry?.projects.length && !empty.websites && !empty.contents.length);
    assert.deepEqual(empty.annotations, []);
    assert.deepEqual(empty.requests, []);
  });

  const projectId = await step('Create a saved project', async () => {
    await click('.hqp-gallery button', 'New project');
    await fill('form[aria-label="New project"] input', projectName);
    await click('form[aria-label="New project"] button', 'Create project');
    const id = await see('Opened project', `document.querySelector('.hqp-project')?.dataset.project`);
    assert.match(id, /^project-[a-f0-9-]{36}$/);
    const { registry } = await snapshot();
    assert.equal(registry.projects.length, 1);
    assert.equal(registry.projects[0].id, id);
    assert.equal(registry.projects[0].name, projectName);
    return id;
  });

  const link = await step('Save website and revision without opening', async () => {
    await click(website + ' button', 'Link a website');
    await fill(website + ' input[inputmode="url"]', site.origin + '/');
    await fill(website + ' input[placeholder="Build or commit"]', site.revision);
    await click(website + ' button', 'Save link');
    await see('Website link saved', `document.querySelector('.hqs-website > span')?.title === ${JSON.stringify(site.origin + '/')}`);
    const linked = await snapshot();
    const source = verifyLink(linked, projectId, site);
    assert.ok(!linked.content?.versions.length && !linked.requests.length);
    await shot('linked-website');
    assert.deepEqual(site.requests, [], 'Saving a link must not open the website');
    return { source, websites: linked.websites };
  });

  const live = await step('Open preview from the linked project', async () => {
    await click(website + ' button', 'Open preview');
    await see('Live workbench', `!!document.querySelector('.hqw-workbench .hqw-frame')`);
    await session.settle();
    assert.equal(await session.eval(`document.querySelector('.hqw-review [aria-label="Source"] code')?.textContent`), link.source);
    await snapshot();
    return attachSite(session, runtime, site, ui, observer);
  });

  async function frame(path) {
    await session.settle();
    let previous;
    const box = await wait('Fitted, unpaused frame at ' + path, async () => {
      const current = await probe(frameGeometry);
      const stable = current && JSON.stringify(previous) === JSON.stringify(current);
      previous = current;
      return stable && current;
    });
    assert.ok(Math.abs(box.height - box.width * viewport.h / viewport.w) <= 1, 'Distorted frame');
    assert.ok(box.width <= viewport.w && box.height <= viewport.h, 'Upscaled frame');
    assert.ok(Math.abs(parseInt(box.scale, 10) - 100 * box.width / viewport.w) <= 1, 'Scale indicator disagrees with frame');
    const native = await live.inspect(path, box);
    assert.deepEqual(await probe(frameGeometry), box, 'Frame moved during native observation');
    report.frames.push({ path, outer: report.viewport, box, native });
    return { box, native };
  }

  await step('Follow two page links and a fragment in the live site', async () => {
    let { native: previous } = await frame('/');
    for (const path of ['/walks', route, location]) {
      check();
      await live.follow(path);
      const { native } = await frame(path);
      if (path === location) assert.equal(native.timeOrigin, previous.timeOrigin, 'Fragment replaced the document');
      else assert.notEqual(native.timeOrigin, previous.timeOrigin, 'Expected a new document at ' + path);
      previous = native;
    }
    await shot('website-frame');
  });

  await step('Resize HQ and return without replacing the live document', async () => {
    const before = report.frames.at(-1);
    for (const size of [sizes[original.width === 760 ? 1440 : 760], original]) {
      check();
      assert.deepEqual(await session.window(size), size);
      report.viewport = size;
      const current = await frame(location);
      assert.equal(current.native.timeOrigin, before.native.timeOrigin);
      if (size !== original) {
        assert.notEqual(current.box.width, before.box.width, 'Website did not refit');
        await shot('resized-frame');
      } else {
        assert.equal(current.box.width, before.box.width);
        assert.equal(current.box.height, before.box.height);
      }
    }
    const browsing = await snapshot();
    assert.deepEqual(browsing.websites, link.websites);
    assert.ok(!browsing.content?.versions.length);
    assert.deepEqual(browsing.requests, []);
    site.verify(true);
    live.close();
  });

  const capture = await step('Capture this exact frame once', async () => {
    await click('.hqw-tools button', 'Capture');
    await see('Saved capture', `document.querySelector('.hqw-summary code')?.title`, 15_000);
    const saved = await snapshot();
    assert.equal(saved.content?.versions.length, 1, 'Capture must persist exactly one project version');
    assert.deepEqual(saved.requests, []);
    const png = Buffer.from(await probe(readBlob, saved.content.versions[0].capture.captureDigest));
    const version = verifyCapture(saved, projectId, site, png);
    assert.deepEqual(saved.websites, link.websites);
    const shown = await image('.hqw-summary img');
    assert.equal(shown.digest, version.capture.captureDigest);
    assert.deepEqual(shown.size, [viewport.w, viewport.h]);
    assert.deepEqual(shown.card, [255, 190, 69, 255], 'Missing gold meeting card at the selected fragment');
    assert.equal(await session.eval(`document.querySelector('.hqw-summary code').title`), shown.digest);
    await evidence.write('website-capture.png', png);
    report.capture = { projectId, version, shown, bytes: png.length };
    await click('.hqw-tools button', 'Review capture');
    await shot('saved-capture');
    return { version, shown, content: saved.content };
  });

  const mark = await step('Mark the meeting card on the saved capture', async () => {
    await click('.hqw-review button', 'Mark capture');
    await see('Ready saved-image editor', `!!document.querySelector('.hqw-drawing[aria-disabled=false] svg')`);
    assert.deepEqual(await image('.hqw-drawing img'), capture.shown);
    await click('.hqw-editor button', 'Region');
    await see('Keyboard focus on image', `document.activeElement.matches('.hqw-drawing')`);
    // From the image centre, each shifted arrow moves 20 CSS pixels.
    for (const [key, repeat] of [['ArrowLeft', 5], ['ArrowUp', 2], ['Enter', 1], ['ArrowRight', 10], ['ArrowDown', 4], ['Enter', 1]]) {
      check();
      await session.key(key, key === 'Enter' ? [] : ['shift'], repeat);
    }
    await see('Two corners selected', `document.querySelector('.hqw-editor [role=status]')?.innerText.includes('Area selected')`);
    const selected = await probe(() => {
      const rect = document.querySelector('.hqw-drawing svg > rect');
      return Object.fromEntries(['x', 'y', 'width', 'height'].map(key => [key, rect[key].baseVal.value]));
    });
    assert.deepEqual(selected, region);
    await centre('.hqw-drawing');
    await shot('selected-area');
    await fill('.hqw-editor textarea', note);
    await shot('comment-area');
    await click('.hqw-editor button', 'Save comment');
    await see('Included comment A', `!document.querySelector('.hqw-editor') && document.querySelector('.hqw-marks [aria-label="Include A"]')?.checked`);
    const saved = await snapshot();
    assert.deepEqual(saved.content, capture.content);
    assert.deepEqual(saved.requests, []);
    return verifyComment(saved, capture.version);
  });

  const stored = await step('Save one private change request', async () => {
    await fill(change + ' textarea', intent);
    await click(change + ' summary', 'Includes capture reference + 1 comment');
    const included = await session.eval(`document.querySelector('.hqw-includes').innerText`);
    for (const expected of [capture.version.id, capture.shown.digest, note, site.revision, location,
      `Region at ${region.x}, ${region.y} · ${region.width} × ${region.height}`]) {
      assert.ok(included.includes(expected), 'Missing request context: ' + expected);
    }
    await centre('.hqw-includes');
    await shot('request-context');
    await click(change + ' button', 'Save unsent request');
    const id = await see('Unsent request receipt', `document.querySelector('.hqw-section[aria-label="Change request"] [role=status] code')?.title`);
    const saved = await snapshot();
    assert.deepEqual(saved.content, capture.content);
    assert.deepEqual(verifyComment(saved, capture.version), mark);
    verifyRequest(saved, id, projectId, capture.version, mark);
    report.request = saved.draft;
    await centre(change + ' [role=status] code');
    await shot('unsent-receipt');
    return saved;
  });

  await step('Open the exact draft in Requests', async () => {
    await click(change + ' button', 'Open Requests');
    await see('Requests draft editor', `!!document.querySelector('#hqr-draft-title')`);
    const current = await probe(() => {
      const row = document.querySelector('.hqr-request-row[aria-current=true]');
      const panel = document.querySelector('#hqr-draft-title').closest('.hqr-panel');
      return {
        requestId: row?.closest('li').dataset.hqMotionKey, status: row?.dataset.status,
        title: panel.querySelector('.hqr-field input').value, intent: panel.querySelector('.hqr-field textarea').value,
        privacy: panel.querySelector('.hqr-privacy').dataset.privacy, text: panel.innerText,
      };
    });
    assert.equal(current.requestId, stored.draft.requestId);
    assert.equal(current.status, 'draft');
    assert.equal(current.title, stored.draft.title);
    assert.equal(current.intent, intent);
    assert.equal(current.privacy, 'local-unsent');
    for (const expected of ['Not sent', 'No destination chosen yet', site.revision, note]) assert.ok(current.text.includes(expected), expected);
    await live.gone();
    await observer.empty();
    assert.deepEqual(await snapshot(), stored);
    await centre('#hqr-draft-title');
    await shot('requests-draft');
    await centre('.hqr-panel .hqr-letter[aria-label="Reference A"]');
    await shot('requests-source');
  });

  await step('Restart Electron in the same private profile', async () => {
    const before = await session.eval('performance.timeOrigin');
    await session.restart();
    await appearance();
    assert.notEqual(await session.eval('performance.timeOrigin'), before);
    await observer.empty();
    assert.deepEqual(await snapshot(), stored);
  });

  await step('Reopen the project and verify its saved image and area', async () => {
    if (!await session.eval(`!!document.querySelector('.hqp-project,.hqp-gallery')`)) {
      await click('.shell-project-menu > button');
      await click('[role=menuitem]', 'Browse Design projects…');
    }
    await see('Projects after restart', `!!document.querySelector('.hqp-project,.hqp-gallery')`);
    if (await session.eval(`!!document.querySelector('.hqp-project')`)) await click('.hqp-project button', 'All projects');
    await click('.hqp-gallery button.hqp-tile', projectName);
    const tile = '.hqp-project button[data-version="' + capture.version.id + '"]';
    await click(tile);
    assert.equal(await session.eval(`document.querySelector('.hqp-project').dataset.project`), projectId);
    assert.deepEqual(await image(tile + ' img.hqp-thumb'), capture.shown);
    await shot('reopened-project');
    await click('.hqp-version-entry[data-selected=true] .hqp-version-actions button', 'Annotate');
    assert.deepEqual(await image('.hqd-screen-review [aria-label="Saved capture"] img'), capture.shown);
    await see('Original area resolved exactly', `!!document.querySelector('.hqd-screen-review svg [data-letter=A][data-status=exact] rect')`);
    assert.equal(await session.eval(`document.querySelector('.hqd-screen-review .hqa-item-text')?.textContent`), note);
    await click('.hqd-screen-review .hqa-source summary');
    const details = await session.eval(`document.querySelector('.hqd-screen-review .hqa-source').innerText`);
    for (const expected of [capture.version.id, capture.shown.digest, site.revision, location]) assert.ok(details.includes(expected), expected);
    await shot('verified-source');
    await click('.hqd-screen-review .hqa-source summary');
    await centre('.hqd-screen-review .hqa-image');
    await session.settle();
    report.reopenedArea = await probe(() => {
      const review = document.querySelector('.hqd-screen-review');
      const image = review.querySelector('[aria-label="Saved capture"] img');
      const box = image.getBoundingClientRect();
      const mark = review.querySelector('svg [data-letter=A][data-status=exact] rect').getBoundingClientRect();
      const x = image.naturalWidth / box.width, y = image.naturalHeight / box.height;
      return { x: (mark.left - box.left) * x, y: (mark.top - box.top) * y, width: mark.width * x, height: mark.height * y };
    });
    for (const [key, value] of Object.entries(region)) {
      assert.ok(Math.abs(report.reopenedArea[key] - value) < 1, 'Reopened annotation moved: ' + key);
    }
    await shot('reopened-area');
    const final = await snapshot();
    assert.deepEqual(final, stored);
    const png = Buffer.from(await probe(readBlob, capture.shown.digest));
    assert.equal(digest(png), capture.shown.digest);
    verifyCapture(final, projectId, site, png);
    await observer.empty();
    site.verify(true);
  });
}
