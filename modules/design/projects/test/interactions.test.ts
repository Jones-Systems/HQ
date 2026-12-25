/** Synthetic DOM events exercise focus, selection and dispatch. Browser layout and image decoding need a renderer. */
import assert from 'node:assert/strict';
import { after, test, type TestContext } from 'node:test';
import { act, createElement as h } from 'react';
import { Window } from 'happy-dom';
import { createProjectsController } from '../src/controller.ts';
import { versionId, viewId } from '../src/ids.ts';
import { confirmSaves } from '../src/confirmed-write.ts';
import { createProvisionalLocalRegistry } from '../src/registry.ts';
import { visibleViews } from '../src/view-model.ts';
import { ProjectsSection, type ProjectsSectionProps } from '../src/views/section.ts';
import { FALLBACK_UI } from '../src/views/ui.ts';
import {
  createFakeCatalog, createFakeClock, createFakeThumbnailPort, createSpyStorage, previewRefFor,
  seedSyntheticWorkspace, sequentialIds, syntheticCatalogEntry, syntheticPng,
} from '../fakes/index.ts';

// Share one happy-dom Window across the tests in this file; each test resets DOM and storage.
const win = new Window();
const globals = { window: win, document: win.document, HTMLElement: win.HTMLElement, localStorage: win.localStorage, IS_REACT_ACT_ENVIRONMENT: true };
const prior = Object.keys(globals).map((key) => [key, Object.getOwnPropertyDescriptor(globalThis, key)] as const);
for (const [key, value] of Object.entries(globals)) Object.defineProperty(globalThis, key, { configurable: true, value });
const { createRoot } = await import('react-dom/client');

after(async () => {
  try {
    await win.happyDOM.close();
  } finally {
    for (const [key, descriptor] of prior) {
      if (descriptor) Object.defineProperty(globalThis, key, descriptor);
      else Reflect.deleteProperty(globalThis, key);
    }
  }
});

async function mount(t: TestContext, count: number, options: Pick<ProjectsSectionProps, 'actions' | 'gallery' | 'ui'>) {
  const storage = createSpyStorage();
  const thumbnails = createFakeThumbnailPort();
  thumbnails.mode = 'manual';
  const clock = createFakeClock();
  const catalog = createFakeCatalog();
  await seedSyntheticWorkspace(storage, thumbnails, count, { clock, namePrefix: 'Atlas' });
  const saves = confirmSaves(storage);
  const controller = createProjectsController({
    registry: createProvisionalLocalRegistry({ storage: saves, clock, ids: sequentialIds() }), storage: saves, thumbnails, catalog, clock,
  });
  const host = document.createElement('div');
  document.body.append(host);
  const root = createRoot(host);
  t.after(async () => {
    await act(async () => { root.unmount(); });
    controller.dispose();
    host.remove();
    win.localStorage.clear();
  });
  // Mount before loading: the transition into a ready gallery must attach the virtual window.
  await act(async () => {
    root.render(h(ProjectsSection, {
      controller, ...options, gallery: { initialViewport: { width: 240, height: 240 }, maxPrefetch: 0, ...options.gallery },
    }));
  });
  await act(async () => { await controller.start(); });
  const button = (text: string) => {
    const matches = [...host.querySelectorAll('button')].filter((node) => node.textContent === text);
    assert.equal(matches.length, 1, `expected one “${text}” button`);
    return matches[0]!;
  };
  const click = async (node: HTMLButtonElement) => { await act(async () => { node.click(); }); };
  const press = async (node: HTMLElement, key: string) => {
    await act(async () => {
      node.focus();
      node.dispatchEvent(new win.KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }) as unknown as KeyboardEvent);
    });
  };
  return { host, controller, thumbnails, catalog, storage, button, click, press };
}

test('keyboard navigation mounts the distant card and restores focus after explicit version actions', async (t) => {
  const calls: string[] = [];
  const { host, controller, storage, button, click, press } = await mount(t, 3, {
    actions: {
      annotate: (id) => calls.push(`annotate ${id}`), play: (id) => calls.push(`play ${id}`), place: (id) => calls.push(`place ${id}`),
      openCanvas: () => calls.push('canvas'), compare: () => calls.push('compare'),
    },
  });
  const last = 'button[data-key="workspace:fake-project-3"]';
  assert.equal(host.querySelector(last), null);
  await press(host.querySelector<HTMLButtonElement>('button[data-key]')!, 'End');
  const tile = host.querySelector<HTMLButtonElement>(last);
  assert.ok(tile);
  assert.equal(document.activeElement, tile);
  const scroll = controller.getSnapshot().session.gallery.scroll;
  assert.ok(scroll > 0);
  await click(tile);
  assert.equal(document.activeElement, host.querySelector('h1'));
  assert.equal(host.querySelector('.hqp-version-guide')?.textContent, 'Select a version to play, place on canvas or annotate.');
  assert.equal(host.querySelector('[data-view="fake-view-3-1"]')?.getAttribute('data-layout'), 'series');
  assert.equal(host.querySelector('.hqp-version-actions'), null);
  const grip = host.querySelector<HTMLElement>('[role="separator"]')!;
  assert.equal(grip.getAttribute('aria-valuenow'), '228');
  await press(grip, 'Home');
  assert.equal(host.querySelector('.hqp-information-body')?.hasAttribute('hidden'), true);
  await press(grip, 'Enter');
  assert.equal(grip.getAttribute('aria-valuenow'), '228');
  assert.equal(host.querySelector('.hqp-information-body')?.hasAttribute('hidden'), false);

  await click(host.querySelector<HTMLButtonElement>('[data-version="fake-version-3-1-1"]')!);
  const stale = button('Annotate');
  await act(async () => {
    controller.select(viewId('fake-view-3-1'), versionId('fake-version-3-1-2'));
    stale.click();
  });
  assert.equal(calls.length, 0, 'opening, selection and stale activation cannot dispatch work');
  assert.equal(host.querySelector('.hqp-version-actions')?.previousElementSibling?.getAttribute('data-version'), 'fake-version-3-1-2');
  for (const name of ['Annotate', 'Play', 'Place on canvas', 'Open canvas', 'Compare']) await click(button(name));
  assert.deepEqual(calls, ['annotate fake-version-3-1-2', 'play fake-version-3-1-2', 'place fake-version-3-1-2', 'canvas', 'compare']);
  await click(button('All projects'));
  assert.equal(document.activeElement, host.querySelector(last));
  assert.equal(controller.getSnapshot().session.gallery.scroll, scroll);
  assert.match(document.activeElement?.textContent ?? '', /Continue/u);
  assert.equal(storage.writes().length, 0);
});

test('browsing and filtering a history keeps exact version numbers, selection and action targets', async (t) => {
  const calls: string[] = [];
  const { host, controller, button, click, press } = await mount(t, 3, {
    gallery: { initialViewport: { width: 1172, height: 720 } },
    actions: { play: (id) => calls.push(id) },
  });
  await click(host.querySelector<HTMLButtonElement>('button[data-key="workspace:fake-project-3"]')!);
  const cards = () => [...host.querySelectorAll<HTMLButtonElement>('[data-view="fake-view-3-1"] button[data-version]')];
  const [first, middle, last] = cards();
  assert.ok(first && middle && last);
  assert.equal(last.querySelector('.hqp-latest')?.textContent, 'Latest');
  await press(first, 'End');
  assert.equal(document.activeElement, last);
  await press(last, 'ArrowLeft');
  assert.equal(document.activeElement, middle);
  assert.equal(host.querySelector('.hqp-version-actions'), null);
  await click(middle);
  assert.equal(middle.querySelector('.hqp-version-meta')?.textContent, '1280×800 @ 2x · Example');
  await press(middle, 'ArrowRight');
  assert.equal(document.activeElement, last);
  assert.equal(middle.getAttribute('aria-pressed'), 'true', 'focus alone never changes the selection');
  await press(last, 'Home');
  assert.equal(document.activeElement, first);

  const filters = { query: ' V2 ', kinds: ['component'] } as const;
  await act(async () => { controller.setDetailFilters(filters); });
  assert.equal(host.querySelectorAll('button[data-version]').length, 1);
  assert.equal(cards()[0]?.dataset.version, 'fake-version-3-1-2');
  assert.equal(host.querySelector('.hqp-view-meta .hqp-count')?.textContent, '1 of 3 versions');
  assert.equal(host.querySelector('.hqp-latest'), null, 'a filtered result cannot become the latest version');
  const { active } = controller.getSnapshot();
  assert.ok(active?.status === 'ready');
  assert.deepEqual(visibleViews(active.content, filters), [], 'Quick Open must clear a version-only filter before revealing a sibling');
  await act(async () => { controller.setDetailFilters({ query: 'version 3' }); });
  assert.equal(cards()[0]?.dataset.version, 'fake-version-3-1-3');
  assert.equal(host.querySelector('.hqp-version-actions'), null);
  await act(async () => { controller.setDetailFilters({ query: 'View 1' }); });
  assert.equal(cards().length, 3);
  assert.deepEqual(calls, []);
  await click(button('Play'));
  assert.deepEqual(calls, ['fake-version-3-1-2']);
});

test('a pair fills the row and filtering to one project retains focus and selection on return', async (t) => {
  const calls: string[] = [];
  const { host, controller, button, click } = await mount(t, 2, {
    gallery: { initialViewport: { width: 1172, height: 720 } },
    actions: { play: (id) => calls.push(id) },
  });
  const cells = () => [...host.querySelectorAll<HTMLElement>('.hqp-cell[role="listitem"]')];
  assert.equal(cells().length, 2);
  assert.ok(cells().every((cell) => parseFloat(cell.style.width) > 550), 'two projects use both halves of the gallery');
  await act(async () => { controller.setGalleryFilters({ query: 'Atlas 1' }); });
  const cover = () => host.querySelector<HTMLButtonElement>('[data-featured="true"] button[data-key="workspace:fake-project-1"]')!;
  assert.equal(cells().length, 1);
  assert.equal(cells()[0]!.style.height, '', 'the only cover can grow with its aspect ratio and caption');
  assert.match(cover().textContent ?? '', /Open project/u);
  await click(cover());
  const card = () => host.querySelector<HTMLButtonElement>('[data-layout="landscape"] button[data-version]')!;
  assert.equal(card().getAttribute('aria-description'), 'Select a version to play.');
  assert.equal(host.querySelector('.hqp-version-guide')?.textContent, 'Select a version to play.');
  assert.equal(host.querySelector('.hqp-version-actions'), null);
  const fold = host.querySelector<HTMLButtonElement>('.hqp-view-title button')!;
  await click(fold);
  assert.equal(host.querySelector('.hqp-version-guide'), null, 'no unselectable actions while all versions are collapsed');
  await click(fold);
  card().focus();
  await click(card());
  assert.equal(document.activeElement, card());
  assert.equal(card().getAttribute('aria-pressed'), 'true');
  assert.equal(host.querySelectorAll('.hqp-version-actions button').length, 1);
  assert.deepEqual(calls, []);
  await click(button('Play'));
  assert.deepEqual(calls, ['fake-version-1-1-1']);
  await click(button('All projects'));
  assert.equal(document.activeElement, cover());
  assert.match(cover().textContent ?? '', /Continue/u);
  await click(cover());
  assert.equal(card().getAttribute('aria-pressed'), 'true');
  assert.deepEqual(calls, ['fake-version-1-1-1'], 'returning does not replay a version action');
  await click(button('All projects'));
  await click(button('Clear filters'));
  assert.equal(host.querySelector('[data-featured="true"]'), null);
  assert.equal(cells().length, 2);
});

test('empty, ready and filtered galleries show setup once and request only visible portraits with zero prefetch', async (t) => {
  const opens: Array<[string, HTMLButtonElement]> = [];
  const { host, controller, thumbnails, catalog, storage, button, click, press } = await mount(t, 0, {
    gallery: {
      folders: h('button', { type: 'button' }, 'Choose folder'),
      onOpenSource: (item, trigger) => opens.push([item.sourceProjectId, trigger]),
    },
  });
  assert.equal(button('Choose folder').parentElement, host.querySelector('.hqp-state .hqp-folders-empty'));
  const opener = button('New project');
  await click(opener);
  await press(host.querySelector<HTMLInputElement>('form input')!, 'Escape');
  assert.equal(document.activeElement, opener);
  const sources = await Promise.all([1, 2, 3].map(async (index) => {
    const bytes = syntheticPng(index, 12, 26);
    const preview = await previewRefFor(bytes, 'image/png', 12, 26);
    thumbnails.add(preview, bytes);
    return syntheticCatalogEntry(index, { preview });
  }));
  await act(async () => { catalog.replace(sources); });
  const source = host.querySelector<HTMLButtonElement>('button.hqp-tile-source')!;
  assert.ok(host.querySelector('[data-visible="false"] button.hqp-tile-source'), 'an overscan tile is mounted');
  const portrait = sources[0]!.previews[0]!;
  assert.deepEqual(thumbnails.requested, [portrait.digest]);
  await act(async () => {
    // Subscribe to the same in-flight read to wait for verification without a timer or a second transport.
    const verified = new Promise<void>((resolve, reject) => {
      const release = controller.thumbnails.subscribe(portrait, 'visible', (state) => {
        if (state.status === 'pending') return;
        release();
        if (state.status === 'ready') resolve();
        else reject(new Error(state.reason));
      });
    });
    thumbnails.resolveAll();
    await verified;
  });
  const image = source.querySelector('.hqp-frame-contain [data-hq-content="captured"] img');
  assert.ok(image);
  assert.equal(image.getAttribute('width'), '12');
  assert.equal(image.getAttribute('height'), '26');
  assert.equal(Number(source.querySelector<HTMLElement>('.hqp-frame')?.style.getPropertyValue('--hqp-ratio')), 12 / 26);
  assert.deepEqual(thumbnails.requested, [portrait.digest]);
  assert.equal(host.querySelector('.hqp-scroller + .hqp-folders > button'), button('Choose folder'));
  await click(source);
  assert.equal(opens.length, 1);
  assert.equal(opens[0]![0], sources[0]!.sourceProjectId);
  assert.equal(opens[0]![1], source);
  await act(async () => { catalog.replace([sources[0]!]); });
  assert.equal(host.querySelector('[data-featured="true"]'), null, 'a lone read-only source never offers to open a workspace');
  await act(async () => { catalog.replace(sources); });
  await click(button('Filters'));
  await press(host.querySelector<HTMLSelectElement>('.hqp-filter-panel select')!, 'Escape');
  assert.equal(document.activeElement, button('Filters'));
  await act(async () => { controller.setGalleryFilters({ query: 'missing' }); });
  assert.match(host.textContent ?? '', /No projects match/u);
  assert.ok(button('Choose folder'));
  await click(button('Clear filters'));
  assert.equal(document.activeElement, host.querySelector('[aria-label="Search projects"]'));
  assert.ok(host.querySelector('.hqp-tile-source'));
  assert.equal(storage.writes().length, 0);
});

test('the New project form says nothing was saved only when that is known', async (t) => {
  const said: string[] = [];
  const toast = { success: () => undefined, info: () => undefined, error: (_title: string, options?: { readonly description?: string }) => { said.push(options?.description ?? ''); } };
  const { host, storage, button, click } = await mount(t, 0, { ui: { ...FALLBACK_UI, useToast: () => toast } });
  await click(button('New project'));
  const input = host.querySelector<HTMLInputElement>('form input')!;
  const { readDocument, writeDocument } = storage;
  const submit = async () => {
    await act(async () => { host.querySelector('form')!.dispatchEvent(new win.Event('submit', { bubbles: true, cancelable: true }) as unknown as Event); });
  };
  await act(async () => {
    Object.getOwnPropertyDescriptor(win.HTMLInputElement.prototype, 'value')!.set!.call(input, 'Spring launch');
    input.dispatchEvent(new win.Event('input', { bubbles: true }) as unknown as Event);
  });
  storage.writeDocument = async () => { throw new Error('Storage is full'); };
  await submit();
  assert.equal(said.pop(), 'Storage is full. Nothing was saved. What you typed is still in the form.');
  storage.writeDocument = async (...args) => {
    await writeDocument(...args);
    storage.readDocument = async () => { throw new Error('Storage is restarting'); };
    throw new Error('No reply');
  };
  await submit();
  assert.equal(said.pop(), 'HQ could not confirm whether it was saved. What you typed is still in the form.');
  assert.equal(input.value, 'Spring launch');
  storage.readDocument = readDocument;
  storage.writeDocument = writeDocument;
  await submit();
  assert.deepEqual(said, []);
  assert.equal(host.querySelector('h1')?.textContent, 'Spring launch');
});
