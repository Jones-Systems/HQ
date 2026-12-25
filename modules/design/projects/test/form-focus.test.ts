/** Closing an inline form keeps it mounted while it animates out. It must not take focus back from its opener. */
import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { act, createElement as h, useRef } from 'react';
import { Window } from 'happy-dom';
import { createProjectsController } from '../src/controller.ts';
import { createProvisionalLocalRegistry } from '../src/registry.ts';
import { ProjectsSection } from '../src/views/section.ts';
import { FALLBACK_UI, type PresenceLikeProps, type ProjectsUi } from '../src/views/ui.ts';
import { createFakeClock, createFakeThumbnailPort, createSpyStorage, seedSyntheticWorkspace, sequentialIds } from '../fakes/index.ts';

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

/** Like the shared primitive during its exit: the current children stay mounted after `show` turns false. */
function ExitingPresence({ show, children }: PresenceLikeProps) {
  const shown = useRef(false);
  if (show) shown.current = true;
  return shown.current ? h('div', null, children) : null;
}
const ui: ProjectsUi = { ...FALLBACK_UI, Presence: ExitingPresence };

for (const name of ['Add view', 'Add version']) {
  test(`cancelling ${name} leaves focus on the button that opened it`, async (t) => {
    const storage = createSpyStorage();
    const clock = createFakeClock();
    const thumbnails = createFakeThumbnailPort();
    await seedSyntheticWorkspace(storage, thumbnails, 1, { clock, namePrefix: 'Atlas' });
    const controller = createProjectsController({
      registry: createProvisionalLocalRegistry({ storage, clock, ids: sequentialIds() }), storage, thumbnails, clock,
    });
    const host = document.createElement('div');
    document.body.append(host);
    const root = createRoot(host);
    t.after(async () => { await act(async () => { root.unmount(); }); controller.dispose(); host.remove(); });
    await act(async () => { root.render(h(ProjectsSection, { controller, ui })); });
    await act(async () => { await controller.start(); });
    await act(async () => { controller.openProject(controller.getSnapshot().registry.projects[0]!.id); });
    const button = (text: string) => [...host.querySelectorAll('button')].find((node) => node.textContent === text)!;
    const opener = button(name);
    await act(async () => { opener.click(); });
    assert.equal(document.activeElement?.tagName, 'INPUT');
    await act(async () => { button('Cancel').click(); });
    // Compare text: a failed assertion on the node itself would print the whole window.
    assert.equal(document.activeElement === opener ? name : document.activeElement?.outerHTML.slice(0, 160), name);
  });
}
