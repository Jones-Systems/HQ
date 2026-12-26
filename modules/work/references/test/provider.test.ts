import { describe, expect, it, vi } from 'vitest';
import { parseReference } from '@hq/contracts';
import { PlannerPortError } from '../../core';
import { createWorkReferenceProvider } from '../provider';
import { setup, fixedNow, NOW, item } from '../../board/test/fixtures';

import { envelope } from './fixtures';

describe('synthetic Work ReferenceProvider', () => {
  it('resolves only the requested item with the local clock and still searches the board', async () => {
    const env = await setup();
    const snapshot = vi.fn(env.fixture.port.snapshot);
    const current = env.byId(envelope.entityId);
    const readItem = vi.fn().mockResolvedValueOnce(current)
      .mockResolvedValueOnce({ ...current, title: 'Updated', revision: 2 })
      .mockResolvedValueOnce({ ...current, revision: 3, archived_at: NOW });
    const provider = createWorkReferenceProvider(envelope.projectId, { snapshot, item: readItem }, fixedNow);
    expect(await provider.resolve({ ...envelope, projectId: 'elsewhere' })).toEqual({
      status: 'unknown', observedAt: NOW, targetProjectId: envelope.projectId,
    });
    expect(await provider.resolve({ ...envelope, kind: 'draft' })).toEqual({ status: 'unknown', observedAt: NOW });
    expect(readItem).not.toHaveBeenCalled();
    const target = { observedAt: NOW, targetProjectId: envelope.projectId, destination: 'item/it-seed' };
    expect(await provider.resolve(envelope)).toEqual({ ...target, status: 'available', latestTitle: current.title, latestRevision: '1' });
    expect(await provider.resolve(envelope)).toEqual({ ...target, status: 'changed', latestTitle: 'Updated', latestRevision: '2' });
    expect(await provider.resolve(envelope)).toEqual({ ...target, status: 'archived', latestTitle: current.title, latestRevision: '3' });
    expect(snapshot).not.toHaveBeenCalled();
    expect(await provider.find('seed', { projectId: envelope.projectId, limit: 1 })).toHaveLength(1);
    expect(snapshot).toHaveBeenCalledTimes(1);
    expect(readItem.mock.calls).toEqual([[envelope.entityId], [envelope.entityId], [envelope.entityId]]);
  });

  it('treats only a typed item miss as missing and never retries the board on error', async () => {
    const snapshot = vi.fn();
    const readItem = vi.fn().mockRejectedValueOnce(new PlannerPortError({ kind: 'not_found' }))
      .mockRejectedValueOnce({ error: { kind: 'not_found' } })
      .mockRejectedValueOnce(new PlannerPortError({ kind: 'unavailable' }))
      .mockResolvedValueOnce(item('different', 'Other item', 'inbox', 1));
    const provider = createWorkReferenceProvider(envelope.projectId, { snapshot, item: readItem }, fixedNow);
    expect(await provider.resolve(envelope)).toEqual({ status: 'missing', observedAt: NOW });
    for (let i = 0; i < 3; i++) expect(await provider.resolve(envelope)).toEqual({ status: 'unavailable', observedAt: NOW });
    expect(snapshot).not.toHaveBeenCalled();
    snapshot.mockRejectedValueOnce(new PlannerPortError({ kind: 'not_found' }));
    expect(await createWorkReferenceProvider(envelope.projectId, { snapshot }, fixedNow).resolve(envelope))
      .toEqual({ status: 'unavailable', observedAt: NOW });
  });

  it('exposes the exact read-only interface and scoped, bounded search, including archives', async () => {
    const env = await setup({ items: [item('it-seed', 'Seed plan', 'inbox', 1), item('it-old', 'Old seed plan', 'done', 2, { archived_at: NOW })] });
    const provider = createWorkReferenceProvider(envelope.projectId, env.fixture.port, fixedNow);
    expect(Object.keys(provider).sort()).toEqual(['domain', 'find', 'kinds', 'resolve']);
    expect(provider.domain).toBe('work'); expect(provider.kinds).toEqual(['item']);
    expect((await provider.find('SEED', { projectId: envelope.projectId, limit: 30 })).map((e) => e.entityId)).toEqual(['it-seed', 'it-old']);
    expect(await provider.find('', { projectId: 'other', limit: 30 })).toEqual([]);
    expect(await provider.find('', { projectId: envelope.projectId, kinds: ['draft'], limit: 30 })).toEqual([]);
    for (const limit of [0, -1, NaN, Infinity]) expect(await provider.find('', { projectId: envelope.projectId, limit })).toEqual([]);
    expect(await provider.find('', { projectId: envelope.projectId, limit: 1 })).toHaveLength(1);
    for (const result of await provider.find('', { projectId: envelope.projectId, limit: 30 })) expect(parseReference(result)).toEqual(result);
  });
  it('resolves available, changed, archived and missing without writing', async () => {
    const env = await setup();
    const provider = createWorkReferenceProvider(envelope.projectId, env.fixture.port, fixedNow);
    expect(await provider.resolve(envelope)).toMatchObject({ status: 'available', latestRevision: '1', destination: 'item/it-seed' });
    await env.device.patch('it-seed', 1, { title: 'Updated seed plan' }, env.otherRid());
    expect(await provider.resolve(envelope)).toMatchObject({ status: 'changed', latestTitle: 'Updated seed plan', latestRevision: '2' });
    await env.device.setArchived('it-seed', 2, true, env.otherRid());
    expect(await provider.resolve(envelope)).toMatchObject({ status: 'archived' });
    expect(await provider.resolve({ ...envelope, entityId: 'gone' })).toEqual({ status: 'missing', observedAt: NOW });
    expect(env.calls.map((c) => c.method)).toEqual(['snapshot']);
  });
  it('stamps a live read with this computer\'s clock, not the Planner\'s, which can run ahead or behind', async () => {
    const env = await setup();
    for (const observedAt of ['2026-10-21T16:00:02.000Z', '2026-10-21T15:50:00.000Z']) {
      const snapshot = async () => ({ ...await env.fixture.port.snapshot(), observedAt });
      const provider = createWorkReferenceProvider(envelope.projectId, { snapshot }, fixedNow);
      expect(await provider.resolve(envelope)).toMatchObject({ status: 'available', observedAt: NOW });
      expect(await provider.resolve({ ...envelope, entityId: 'gone' })).toEqual({ status: 'missing', observedAt: NOW });
    }
  });
  it('does not infer availability across projects or unsupported kinds, and reports read outages', async () => {
    const snapshot = vi.fn().mockRejectedValue(new Error('offline'));
    const provider = createWorkReferenceProvider(envelope.projectId, { snapshot }, fixedNow);
    expect(await provider.resolve({ ...envelope, kind: 'unknown' })).toEqual({ status: 'unknown', observedAt: NOW });
    expect(await provider.resolve({ ...envelope, projectId: 'different' })).toMatchObject({ status: 'unknown', targetProjectId: envelope.projectId });
    expect(snapshot).not.toHaveBeenCalled();
    expect(await provider.resolve(envelope)).toEqual({ status: 'unavailable', observedAt: NOW });
    await expect(provider.find('', { projectId: envelope.projectId, limit: 1 })).rejects.toThrow('offline');
  });
});
