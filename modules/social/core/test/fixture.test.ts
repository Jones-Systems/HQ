import { afterEach, describe, expect, it, vi } from 'vitest';
import { clonePlain } from '../clone';
import { FEATURE_HQ_BRAND_PROJECT, FEATURE_HQ_REFERENCES, RUN_STATUSES, portErrorOf } from '../port';
import { createFixtureWorkspace, serviceTimestamp, type FixtureOptions } from '../fixture';
import { FIXTURE_IDS, FIXTURE_OTHER_PROJECT_ID, FIXTURE_PROJECT_ID, FIXTURE_WORK_ITEM_ID } from '../fixtures/workspace';
import { recordCalls } from '../recorder';
import { submitRunOnce } from '../runs';
import { describeSocialPortConformance, type SocialPortHarness } from './port-conformance';

/** A clock after every seeded record that ticks one second per reading. */
function tickingClock(): () => Date {
  let ms = Date.parse('2026-10-20T12:00:00Z');
  return () => new Date((ms += 1000));
}

function harness(options: FixtureOptions): SocialPortHarness {
  const { port, controls } = createFixtureWorkspace({ clock: tickingClock(), ...options });
  return {
    port, features: options.features ?? [FEATURE_HQ_REFERENCES],
    editElsewhere: (id) => void controls.editElsewhere(id, { title: 'Edited in another window' }),
    loseNextSubmitResponse: () => controls.loseNextSubmitResponse(),
    advanceRuns: (outcome) => controls.advanceRuns(outcome),
    restart: () => controls.restart(),
  };
}

describeSocialPortConformance('fixture advertising hq-references-v1', () => harness({}));
describeSocialPortConformance("fixture without features (today's service)", () => harness({ features: [] }));

describe('fixture workspace', () => {
  afterEach(() => vi.restoreAllMocks());

  it('points its brand and sample links into the project it is shown in', async () => {
    const features = [FEATURE_HQ_REFERENCES, FEATURE_HQ_BRAND_PROJECT];
    const snapshot = await createFixtureWorkspace({ clock: tickingClock(), features, projectId: 'hq-local' }).port.snapshot();
    const brand = (id: string) => snapshot.brands.find((item) => item.id === id);
    expect(brand(FIXTURE_IDS.larkspur)?.project_id).toBe('hq-local');
    // The second brand stays in another project, for the project-mismatch case.
    expect(brand(FIXTURE_IDS.harbor)?.project_id).toBe(FIXTURE_OTHER_PROJECT_ID);
    const links = snapshot.content.find((draft) => draft.id === FIXTURE_IDS.steepingThread)?.links ?? [];
    expect(links.map((link) => [link.domain, link.projectId, link.entityId])).toEqual([
      ['social', 'hq-local', FIXTURE_IDS.exampleRun], ['work', 'hq-local', FIXTURE_WORK_ITEM_ID],
    ]);
    // Without a project the seed keeps its own fixture project.
    const plain = await createFixtureWorkspace({ clock: tickingClock(), features }).port.snapshot();
    expect(plain.content.find((draft) => draft.id === FIXTURE_IDS.steepingThread)?.links?.every((link) => link.projectId === FIXTURE_PROJECT_ID)).toBe(true);
  });

  it('is fictional, deterministic and covers every run status', async () => {
    const { port } = createFixtureWorkspace({ clock: tickingClock() });
    const snapshot = await port.snapshot();
    expect(new Set(snapshot.runs.map((run) => run.status))).toEqual(new Set(RUN_STATUSES));
    expect(snapshot.runs.some((run) => run.is_example === 1)).toBe(true);
    expect(snapshot.content.some((draft) => draft.archived === 1)).toBe(true);
    expect(snapshot.content.some((draft) => draft.planned_date === '')).toBe(true);
    expect(snapshot.brands.map((brand) => brand.name)).toEqual(['Harbor Lane Bakery', 'Larkspur Tea Co.', 'My workspace']);
    expect(snapshot).toEqual(await createFixtureWorkspace({ clock: tickingClock() }).port.snapshot());
  });

  it('makes no network request', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch');
    const { port, controls } = createFixtureWorkspace({ clock: tickingClock() });
    await port.snapshot();
    const run = await port.submitRun('x-studio', { notes: 'Offline' }, false);
    controls.advanceRuns();
    controls.advanceRuns();
    controls.advanceRuns();
    await port.run(run.id);
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it('labels proposed fields: links only with hq-references-v1, project_id only with hq-brand-project-v1', async () => {
    const plain = await createFixtureWorkspace({ features: [] }).port.snapshot();
    expect(plain.content.every((draft) => !('links' in draft))).toBe(true);
    expect(plain.brands.every((brand) => !('project_id' in brand))).toBe(true);

    const proposed = createFixtureWorkspace({ features: [FEATURE_HQ_REFERENCES, FEATURE_HQ_BRAND_PROJECT] });
    const snapshot = await proposed.port.snapshot();
    expect(snapshot.content.find((draft) => draft.id === FIXTURE_IDS.steepingThread)?.links).toHaveLength(2);
    expect(snapshot.brands.find((brand) => brand.id === FIXTURE_IDS.larkspur)?.project_id).toBe(FIXTURE_PROJECT_ID);
    expect(snapshot.brands.find((brand) => brand.id === 'default')?.project_id).toBeNull();
    expect((await proposed.port.addBrand('New brand')).project_id).toBeNull();
  });

  it('returns copies, so callers cannot change stored records', async () => {
    const { port } = createFixtureWorkspace();
    const first = await port.snapshot();
    first.content[0]!.title = 'Mutated by caller';
    first.brands.length = 0;
    const second = await port.snapshot();
    expect(second.content[0]!.title).not.toBe('Mutated by caller');
    expect(second.brands.length).toBeGreaterThan(0);
  });

  it('returns run output only once the run is terminal', async () => {
    const { port, controls } = createFixtureWorkspace({ clock: tickingClock() });
    expect(await port.run(FIXTURE_IDS.exampleRun)).toHaveProperty('output');
    expect(await port.run(FIXTURE_IDS.interruptedRun)).not.toHaveProperty('output');
    expect((await port.snapshot()).runs.every((run) => !('output' in run))).toBe(true);
    controls.advanceRuns({ ok: true, output: { ok: true, draft: 'A fictional first draft.' } });
    expect((await port.run(FIXTURE_IDS.runningRun)).output).toEqual({ ok: true, draft: 'A fictional first draft.' });
  });

  it('rejects every call while unavailable, with no effect', async () => {
    const { port, controls } = createFixtureWorkspace();
    const before = controls.inspect();
    controls.setUnavailable(true);
    for (const call of [port.snapshot(), port.addBrand('Offline'), port.submitRun('x-studio', {}, false)]) {
      expect(portErrorOf(await call.catch((reason: unknown) => reason))).toEqual({ kind: 'unavailable' });
    }
    expect(controls.inspect()).toEqual(before);
    controls.setUnavailable(false);
    await expect(port.snapshot()).resolves.toBeTruthy();
  });

  it('injects one failure per method without an effect', async () => {
    const { port, controls } = createFixtureWorkspace();
    controls.failNext('addBrand', { kind: 'forbidden' });
    expect(portErrorOf(await port.addBrand('Refused').catch((reason: unknown) => reason))).toEqual({ kind: 'forbidden' });
    expect(controls.inspect().brands.some((brand) => brand.name === 'Refused')).toBe(false);
    await expect(port.addBrand('Accepted')).resolves.toMatchObject({ name: 'Accepted' });
  });

  it('can lose a submission before the service accepts it', async () => {
    const { port, controls } = createFixtureWorkspace({ clock: tickingClock() });
    const before = controls.inspect().runs.length;
    controls.loseNextSubmitResponse({ accepted: false });
    const outcome = await submitRunOnce(port, 'x-studio', { notes: 'Never arrived' }, false);
    expect(outcome).toMatchObject({ kind: 'unknown' });
    expect(controls.inspect().runs).toHaveLength(before);
  });

  it('records rejected calls with their port error', async () => {
    const recorded = recordCalls(createFixtureWorkspace().port);
    await recorded.port.run('bad').catch(() => undefined);
    expect(recorded.calls()).toEqual([expect.objectContaining({ method: 'run', class: 'read', outcome: 'error', error: { kind: 'invalid', message: 'Invalid run ID' } })]);
    recorded.clear();
    expect(recorded.calls()).toEqual([]);
  });

  it('stamps records in the service timestamp format', () => {
    expect(serviceTimestamp(new Date('2026-10-20T12:00:00.000Z'))).toBe('2026-10-20T12:00:00+00:00');
    expect(serviceTimestamp(new Date('2026-10-20T12:00:00.042Z'))).toBe('2026-10-20T12:00:00.042000+00:00');
  });
});

import { FEATURE_HQ_EDITORIAL_TIMEBOX } from '../port';

describe('fixture editorial timeboxes', () => {
  it('saves and clears atomically, retains times on old-client omission and refuses stale versions', async () => {
    const { port, controls } = createFixtureWorkspace({ features: [FEATURE_HQ_EDITORIAL_TIMEBOX] });
    const draft = (await port.snapshot()).content.find((item) => item.id === FIXTURE_IDS.autumnBlend)!;
    const slot = { start: '09:15', duration_minutes: 30, timezone: 'America/New_York' };
    const saved = await port.saveDraft({ ...draft, planning_slot: slot });
    expect(saved).toMatchObject({ planning_slot: slot, version: draft.version + 1 });
    await expect(port.saveDraft({ ...draft, planning_slot: null })).rejects.toMatchObject({ error: { kind: 'conflict' } });
    const { planning_slot: _slot, ...legacy } = saved;
    const retained = await port.saveDraft({ ...legacy, title: 'Old client edit' });
    expect(retained.planning_slot).toEqual(slot);
    controls.restart();
    expect((await port.snapshot()).content.find((item) => item.id === draft.id)?.planning_slot).toEqual(slot);
    const cleared = await port.saveDraft({ ...retained, planning_slot: null });
    expect(cleared).toMatchObject({ planned_date: draft.planned_date, planning_slot: null });
    const retimed = await port.saveDraft({ ...cleared, planning_slot: slot });
    const { planning_slot: _time, ...older } = retimed;
    expect(await port.saveDraft({ ...older, planned_date: '' })).toMatchObject({ planned_date: '', planning_slot: null });
  });
  it('does not advertise or return slots on an unsupported fixture', async () => {
    const fixture = createFixtureWorkspace({ features: [] });
    expect((await fixture.port.snapshot()).content.every((draft) => !('planning_slot' in draft))).toBe(true);
  });

  it('clonePlain preserves own __proto__ keys as own data properties without changing prototypes', () => {
    const input = JSON.parse('{"__proto__":{"poisoned":true},"ok":1}') as Record<string, unknown>;
    const cloned = clonePlain(input);
    expect(Object.getPrototypeOf(cloned)).toBe(Object.prototype);
    expect(Object.prototype.hasOwnProperty.call(cloned, '__proto__')).toBe(true);
    expect(Object.getOwnPropertyDescriptor(cloned, '__proto__')).toEqual({
      value: { poisoned: true }, enumerable: true, writable: true, configurable: true,
    });
    expect(cloned.ok).toBe(1);
    (Object.getOwnPropertyDescriptor(cloned, '__proto__')!.value as { poisoned: boolean }).poisoned = false;
    expect((Object.getOwnPropertyDescriptor(input, '__proto__')!.value as { poisoned: boolean }).poisoned).toBe(true);
  });
});
