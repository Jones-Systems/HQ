import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createProjectsController } from '../src/controller.ts';
import { confirmSaves } from '../src/confirmed-write.ts';
import { createProvisionalLocalRegistry } from '../src/registry.ts';
import { createFakeClock, createFakeThumbnailPort, createSpyStorage, sequentialIds } from '../fakes/index.ts';

/** `reply: 'lost'`: the write lands and its answer does not. `'lost-and-away'`: nor can it be read back until `back()`. */
async function setup() {
  const spy = createSpyStorage();
  let reply: 'normal' | 'lost' | 'lost-and-away' | 'refused' = 'normal';
  let away = false;
  const storage = confirmSaves({
    async readDocument(...args) { if (away) throw new Error('storage is restarting'); return spy.readDocument(...args); },
    async writeDocument(...args) {
      if (reply === 'refused') throw new Error('storage is full');
      const written = await spy.writeDocument(...args);
      if (reply === 'normal') return written;
      away = reply === 'lost-and-away';
      throw new Error('no reply');
    },
  });
  const clock = createFakeClock();
  const registry = createProvisionalLocalRegistry({ storage, clock, ids: sequentialIds('registry') });
  const controller = createProjectsController({ registry, storage, thumbnails: createFakeThumbnailPort(), clock, ids: sequentialIds('new') });
  await controller.start();
  const names = async () => { reply = 'normal'; return (await registry.list()).map((project) => project.name); };
  const views = () => {
    const active = controller.getSnapshot().active;
    return active?.status === 'ready' ? active.content.views.map((view) => view.title) : null;
  };
  return { controller, names, views, replies: (next: typeof reply) => { reply = next; }, back: () => { away = false; reply = 'normal'; } };
}

test('a project whose save lost its reply is opened, not reported as unsaved', async () => {
  const { controller, names, replies } = await setup();
  replies('lost');
  assert.deepEqual(await controller.createProject('Spring launch'), { ok: true });
  assert.equal(controller.getSnapshot().session.screen, 'project');
  assert.deepEqual(await names(), ['Spring launch']);
});

test('trying again after a project could not be confirmed opens the first one instead of adding a second', async () => {
  const { controller, names, replies, back } = await setup();
  replies('lost-and-away');
  const first = await controller.createProject('Spring launch');
  assert.equal(first.ok, false);
  assert.equal(!first.ok && first.unconfirmed, true, 'HQ cannot say that nothing was saved');
  back();
  assert.deepEqual(await controller.createProject('Spring launch'), { ok: true });
  assert.deepEqual(await names(), ['Spring launch']);
  // A deliberate second project with the same name is still possible afterwards.
  assert.deepEqual(await controller.createProject('Spring launch'), { ok: true });
  assert.deepEqual(await names(), ['Spring launch', 'Spring launch']);
});

test('a view whose save lost its reply is shown, and one that could not be confirmed is not added twice', async () => {
  const { controller, views, replies, back } = await setup();
  await controller.createProject('Spring launch');
  await controller.refreshContent(controller.getSnapshot().session.activeProjectId!);
  replies('lost');
  assert.deepEqual(await controller.addView('Home', 'page'), { ok: true });
  assert.deepEqual(views(), ['Home']);
  replies('lost-and-away');
  const second = await controller.addView('Checkout', 'page');
  assert.equal(!second.ok && second.unconfirmed, true);
  back();
  await controller.addView('Checkout', 'page');
  assert.deepEqual(views(), ['Home', 'Checkout']);
});

test('a refused save still says that nothing was saved', async () => {
  const { controller, names, replies } = await setup();
  replies('refused');
  assert.deepEqual(await controller.createProject('Spring launch'), { ok: false, error: 'storage is full' });
  assert.deepEqual(await names(), []);
});
