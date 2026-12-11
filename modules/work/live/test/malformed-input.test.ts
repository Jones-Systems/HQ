import { describe, expect, it } from 'vitest';
import { createFixturePlanner, REPLAY_FEATURE, type Anchor, type ItemPatch, type NewItemFields } from '../../core';
import { clock, ids, rid } from '../../core/test/port-conformance';
import { createPlannerLive } from '../adapter';
import { failure, fixtureTransport } from './support';

// Named regressions found by the Work store property suite (core/test/planner-properties.test.ts): malformed write
// input to the live adapter is refused as `invalid` before anything is sent, as the Planner service refuses it. It is
// never thrown as a TypeError (which a caller must treat as a write of unknown outcome) and never coerced into a
// different write.

async function live() {
  const fixture = createFixturePlanner({ now: clock(), newId: ids(), features: [REPLAY_FEATURE] });
  const wire = fixtureTransport(fixture);
  const planner = createPlannerLive(wire.transport);
  await planner.port.snapshot();
  const a = (await planner.port.create({ title: 'A', status: 'next' }, rid())).item!;
  const b = (await planner.port.create({ title: 'B', status: 'next' }, rid())).item!;
  const c = (await planner.port.create({ title: 'C', status: 'next' }, rid())).item!;
  return { fixture, wire, port: planner.port, a, b, c };
}

const NOT_AN_OBJECT = { kind: 'invalid', errors: [{ field: 'body', message: 'Expected an object of fields.' }] };

describe('live adapter: malformed write input', () => {
  it.each([['null', null], ['a string', 'title'], ['an array', [{ title: 'x' }]]])('refuses %s as create fields, sending nothing', async (_name, fields) => {
    const { fixture, wire, port } = await live();
    const sent = wire.writes().length;
    const version = fixture.control.stateVersion();
    // Before the fix a null body threw `TypeError: Cannot convert undefined or null to object` from the wire encoder.
    expect(await failure(port.create(fields as unknown as NewItemFields, rid()))).toEqual(NOT_AN_OBJECT);
    expect(wire.writes()).toHaveLength(sent);
    expect(fixture.control.stateVersion()).toBe(version);
  });

  it.each([['null', null], ['a string', 'notes']])('refuses %s as a patch, sending nothing', async (_name, patch) => {
    const { fixture, wire, port, a } = await live();
    const sent = wire.writes().length;
    expect(await failure(port.patch(a.id, a.revision, patch as unknown as ItemPatch, rid()))).toEqual(NOT_AN_OBJECT);
    expect(wire.writes()).toHaveLength(sent);
    expect(fixture.control.stored().find((i) => i.id === a.id)).toMatchObject({ revision: a.revision });
  });

  it('refuses a move naming both neighbours, as the service does, instead of moving after one of them', async () => {
    const { fixture, wire, port, a, b, c } = await live();
    const sent = wire.writes().length;
    const before = fixture.control.stored();
    const anchor = { after_id: b.id, before_id: c.id } as unknown as Anchor;
    // Before the fix the adapter dropped `before_id` and the move landed after B at a new revision.
    expect(await failure(port.move(a.id, a.revision, 'next', anchor, rid()))).toEqual({
      kind: 'invalid', errors: [{ field: 'body', message: 'Give either after_id or before_id, not both.' }],
    });
    expect(wire.writes()).toHaveLength(sent);
    expect(fixture.control.stored()).toEqual(before);
    // The fixture Planner, standing in for the service, refuses the same body the same way.
    expect(await failure(fixture.port.move(a.id, a.revision, 'next', anchor, rid()))).toMatchObject({ kind: 'invalid' });
  });
});
