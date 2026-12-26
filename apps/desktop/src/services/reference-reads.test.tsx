// @vitest-environment happy-dom
import { afterEach, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import * as Work from '@hq/work';
import { envelope } from '../../../../modules/work/references/test/fixtures';
import { resetWorkDurability } from '../../../../modules/work/core';
import { registeredPersistence } from '../../../../modules/work/core/durability';
import { createExampleWorkspace } from '../../../../modules/social/nav';
import { resetWorkSessions } from '../../../../modules/work/nav';
import { createFixtureWorkspace, resetSocialSessions } from '../../../../modules/social/core';
import { createServiceDomains } from './domains';
import { observedStatus } from './observed-status';

const unconfigured = { configured: false, policy: 'ok', transport: null } as const;
const configured = { configured: true, policy: 'ok', transport: 'loopback-http' } as const;
const props = { context: { id: 'hq-local', name: 'Synthetic workspace' }, destination: 'board', appearance: 'light' as const,
  desktop: { platform: 'browser' as const, versions: { electron: null } }, navigate: vi.fn() };
const unavailable = () => Promise.resolve({ ok: false as const, kind: 'unavailable' as const });

afterEach(() => { cleanup(); observedStatus.reset(); resetSocialSessions(); resetWorkSessions(); resetWorkDurability(); vi.restoreAllMocks(); Work.setWorkSessionPort(null); });

it('reference reads and the mounted Work use one example port; search does not bind a session', async () => {
  const planner = Work.examplePlanner();
  const example = vi.fn(() => planner);
  const bind = vi.spyOn(Work, 'setWorkSessionPort');
  const status = vi.fn(async () => unconfigured);
  const domains = createServiceDomains(() => ({ config: { status }, work: { call: unavailable }, social: { call: unavailable } }), { planner: example });
  const before = await domains.referenceReads.work.snapshot();
  const first = before.items[0]!;
  const provider = Work.createWorkReferenceProvider(props.context.id, domains.referenceReads.work);
  const reference = { ...envelope, projectId: props.context.id, entityId: first.id, sourceRevision: String(first.revision) };
  expect(await provider.resolve(reference)).toMatchObject({ status: 'available', latestTitle: first.title });
  const updated = await planner.patch(first.id, first.revision, { title: 'Updated synthetic card' }, 'req-example-ref-1');
  expect(await provider.resolve(reference)).toMatchObject({ status: 'changed', latestTitle: 'Updated synthetic card', latestRevision: String(updated.item!.revision) });
  expect(await provider.resolve({ ...reference, entityId: 'gone' })).toMatchObject({ status: 'missing' });
  expect(bind).not.toHaveBeenCalled();
  render(<domains.Work {...props} />);
  await screen.findByRole('region', { name: 'Work service' });
  await vi.waitFor(() => expect(bind).toHaveBeenCalledWith(planner, { example: true }));
  expect(example).toHaveBeenCalledTimes(1);
  expect(status).toHaveBeenCalledTimes(1);
  expect((await domains.referenceReads.work.snapshot()).items.find(item => item.id === first.id)?.title).toBe('Updated synthetic card');
});

it('resolves live Work items through the bound read route without mounting or falling back', async () => {
  const bind = vi.spyOn(Work, 'setWorkSessionPort');
  const example = vi.fn(Work.examplePlanner);
  const first = (await Work.examplePlanner().snapshot()).items[0]!;
  const item = { ...first, id: envelope.entityId, revision: 1 };
  const call = vi.fn().mockResolvedValueOnce({ ok: true, status: 200, body: { item }, replayed: false })
    .mockResolvedValueOnce({ ok: true, status: 404, body: { error: 'not_found', message: 'That item does not exist.' }, replayed: false })
    .mockResolvedValueOnce({ ok: true, status: 404, body: { error: 'Route not found' }, replayed: false })
    .mockResolvedValueOnce({ ok: true, status: 404, body: null, replayed: false })
    .mockResolvedValueOnce({ ok: true, status: 503, body: null, replayed: false })
    .mockRejectedValueOnce(new Error('offline'));
  const domains = createServiceDomains(() => ({
    config: { status: async () => ({ ...configured, binding: 'selected' }) }, work: { call }, social: { call: unavailable },
  }), { planner: example }, envelope.projectId);
  const provider = Work.createWorkReferenceProvider(envelope.projectId, domains.referenceReads.work);
  expect(await provider.resolve({ ...envelope, entityId: 'gone' })).toMatchObject({ status: 'missing' });
  expect(call).not.toHaveBeenCalled();
  expect(await provider.resolve(envelope)).toMatchObject({ status: 'available', latestTitle: item.title });
  expect(await provider.resolve(envelope)).toMatchObject({ status: 'missing' });
  expect(await provider.resolve(envelope)).toMatchObject({ status: 'unavailable' });
  expect(await provider.resolve(envelope)).toMatchObject({ status: 'unavailable' });
  expect(await provider.resolve(envelope)).toMatchObject({ status: 'unavailable' });
  expect(await provider.resolve(envelope)).toMatchObject({ status: 'unavailable' });
  expect(call.mock.calls).toEqual(Array(6).fill(['item', { id: item.id }, 'selected']));
  expect(example).not.toHaveBeenCalled();
  expect(bind).not.toHaveBeenCalled();
});

it('Social reads share the selected example including later changes', async () => {
  const fixture = createFixtureWorkspace();
  const example = vi.fn(() => fixture.port);
  const domains = createServiceDomains(() => ({ config: { status: async () => unconfigured }, work: { call: unavailable }, social: { call: unavailable } }), { social: example });
  const before = await domains.referenceReads.social.snapshot();
  const draft = before.content[0]!;
  fixture.controls.editElsewhere(draft.id, { title: 'Changed synthetic draft' });
  expect((await domains.referenceReads.social.snapshot()).content.find(row => row.id === draft.id)?.title).toBe('Changed synthetic draft');
  expect(example).toHaveBeenCalledTimes(1);
});

it('failed live reads never select examples, even if configuration changes before a later read', async () => {
  let configuration: typeof configured | typeof unconfigured = configured;
  const status = vi.fn(async () => configuration);
  const planner = vi.fn(() => Work.examplePlanner());
  const social = vi.fn(() => createFixtureWorkspace().port);
  const domains = createServiceDomains(() => ({ config: { status }, work: { call: unavailable }, social: { call: unavailable } }), { planner, social });
  await expect(domains.referenceReads.work.snapshot()).rejects.toBeDefined();
  await expect(domains.referenceReads.work.item(envelope.entityId)).rejects.toBeDefined();
  await expect(domains.referenceReads.social.snapshot()).rejects.toBeDefined();
  configuration = unconfigured;
  await expect(domains.referenceReads.work.snapshot()).rejects.toBeDefined();
  await expect(domains.referenceReads.work.item(envelope.entityId)).rejects.toBeDefined();
  await expect(domains.referenceReads.social.snapshot()).rejects.toBeDefined();
  expect(planner).not.toHaveBeenCalled(); expect(social).not.toHaveBeenCalled();
  expect(status).toHaveBeenCalledTimes(2);
});

it('missing or failed configuration remains unavailable and never creates examples', async () => {
  const planner = vi.fn(() => Work.examplePlanner());
  const social = vi.fn(() => createFixtureWorkspace().port);
  for (const getServices of [() => undefined, () => ({ config: { status: async () => { throw Error('Unavailable'); } }, work: { call: unavailable }, social: { call: unavailable } })]) {
    const domains = createServiceDomains(getServices, { planner, social });
    await expect(domains.referenceReads.work.snapshot()).rejects.toBeDefined();
    await expect(domains.referenceReads.work.item(envelope.entityId)).rejects.toMatchObject({ error: { kind: 'unavailable' } });
    await expect(domains.referenceReads.social.snapshot()).rejects.toMatchObject({ error: { kind: 'unavailable' } });
  }
  expect(planner).not.toHaveBeenCalled(); expect(social).not.toHaveBeenCalled();
});

it('reference-first Social selection seeds the shown workspace and shares its port on mount', async () => {
  const example = vi.fn(createExampleWorkspace);
  const domains = createServiceDomains(() => ({ config: { status: async () => unconfigured }, work: { call: unavailable }, social: { call: unavailable } }), { social: example }, props.context.id);
  const before = await domains.referenceReads.social.snapshot();
  expect(example).toHaveBeenCalledWith(props.context.id);
  const links = before.content.flatMap(item => item.links ?? []);
  expect(links.length).toBeGreaterThan(0);
  expect(links.every(link => link.projectId === props.context.id)).toBe(true);
  render(<domains.Social {...props} />);
  await screen.findByRole('complementary', { name: 'Social workspace' });
  expect(example).toHaveBeenCalledTimes(1);
  expect((await domains.referenceReads.social.snapshot()).content).toEqual(before.content);
});

it('registers live durability on the reference-selected port before session binding, once per renderer', async () => {
  const device = { call: vi.fn(unavailable) };
  let bound: Parameters<typeof Work.setWorkSessionPort>[0] = null;
  const bind = vi.spyOn(Work, 'setWorkSessionPort').mockImplementation((port, options) => {
    bound = port;
    expect(port && registeredPersistence(port)).toBeDefined();
    expect(options?.example).toBe(false);
    expect(options?.recovery).toBeTruthy();
  });
  const domains = createServiceDomains(() => ({ config: { status: async () => configured }, work: { call: unavailable }, social: { call: unavailable }, workLocal: device }));
  await expect(domains.referenceReads.work.snapshot()).rejects.toBeDefined();
  expect(bind).not.toHaveBeenCalled(); expect(device.call).not.toHaveBeenCalled();
  const view = render(<domains.Work {...props} />);
  await vi.waitFor(() => expect(bind).toHaveBeenCalledTimes(1));
  expect(bound).toBeTruthy();
  view.unmount(); render(<domains.Work {...props} />);
  await screen.findByRole('region', { name: 'Work service' });
  expect(bind).toHaveBeenCalledTimes(1);
});
