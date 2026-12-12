// Seeded properties of the schema engine: the one check that decides which
// caller files the CLI accepts and which service answers it prints.
//
// The generator reads a schema and builds a value it allows, so every shape is
// covered without fixtures. For every shape and seed:
//
// 1. Sound: a value the schema allows conforms, has no mismatch and projects
//    to itself.
// 2. Additive fields: with unknown keys added (prototype names among them) the
//    closed reading refuses the value and names a path to an added key, while
//    the service-answer reading accepts it and projects back exactly the
//    original. An HQ reference stays closed under both readings.
// 3. One fault (a wrong JSON type, a missing required key, a value one past a
//    limit, outside an enum or breaking a pattern) is refused under both
//    readings, and `mismatch` names a path on the way to it.
//
// The last test holds the same through the CLI: a service answer with additive
// fields prints exactly what the plain answer prints, and an answer with one
// fault, or a well-formed answer about another item or an impossible date, is
// never printed as a success. Once a write was sent it is exit 7 with effect
// `unknown` and the replay document, never `applied`.
import test from 'node:test';
import assert from 'node:assert/strict';
import { run } from '../src/cli.ts';
import { commands, schemas } from '../src/commands.ts';
import { conforms, mismatch, project, object, day, errorSchema, historyResponse, item, itemId, reference, referenceEnvelope, referenceInput, settings, state, timestamp, version, wallTime } from '../src/schema.ts';
import { batchResponse, batchSpec, dateInput, dryResponse, fields, itemResponse, replayDocument, requestId, settingsResponse, writeEnvelope } from '../src/write-schema.ts';
import { date as dateFixture, item as itemFixture, state as stateFixture, json } from './fixtures.mjs';
import { info } from './write-fixtures.mjs';
import { Coverage, Rng, seedsUnderTest } from './property-support.mjs';

const CASES = 6; // generated values for each shape and seed
// `answer`: the CLI reads this shape from the service, where additive fields are allowed and dropped.
const SHAPES = {
  item: { schema: item, answer: true }, state: { schema: state, answer: true }, version: { schema: version, answer: true }, settings: { schema: settings, answer: true },
  history: { schema: historyResponse, answer: true }, item_response: { schema: itemResponse, answer: true }, settings_response: { schema: settingsResponse, answer: true },
  batch_response: { schema: batchResponse, answer: true }, dry_response: { schema: dryResponse, answer: true }, error_details: { schema: errorSchema.properties.details, answer: true },
  fields_file: { schema: fields }, batch_spec: { schema: batchSpec }, replay_document: { schema: replayDocument }, date_input: { schema: dateInput },
  write_result: { schema: writeEnvelope('planner.items.create') }, read_result: { schema: schemas([commands.find(c => c.id === 'planner.items.list')])[0].output },
};
const TEXTS = ['Synthetic', 'two words', 'line one\nline two', 'emoji \u{1F9ED}', '\u00fcn\u00efc\u00f6d\u00e9', '__proto__', 'constructor', '0', ''];
const IDS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789_-';
const word = (rng, low, high, alphabet = IDS) => Array.from({ length: rng.between(low, high) }, () => alphabet[rng.int(alphabet.length)]).join('');
// For each pattern the schemas use: strings that match and strings that must not.
const PATTERNS = [
  { is: pattern => pattern === itemId.pattern, good: rng => word(rng, 6, rng.chance(0.2) ? 40 : 12), bad: ['short', 'has space', 'x'.repeat(41), 'item0001\n', ''] },
  { is: pattern => pattern === requestId.pattern, good: rng => word(rng, 8, rng.chance(0.2) ? 64 : 16, IDS.replace('_', '')), bad: ['short', 'has_underscore', 'x'.repeat(65), 'request-1234\n'] },
  { is: pattern => pattern === day.pattern, good: rng => rng.pick(['2026-11-01', '1900-01-01', '2200-12-31']), bad: ['2026-1-01', '2026-11-01\n', '20261101', ' 2026-11-01'] },
  { is: pattern => pattern === timestamp.pattern, good: rng => rng.pick(['2026-11-01T03:30:00Z', '2026-11-01T03:30:00.5Z', '1999-12-31T23:59:59.123456Z']),
    bad: ['2026-11-01T03:30:00', '2026-11-01T03:30:00+00:00', '2026-11-01T03:30:00.1234567Z', '2026-11-01 03:30:00Z', '2026-11-01T03:30:00Z\n'] },
  { is: pattern => pattern === wallTime.pattern, good: rng => rng.pick(['00:00', '09:05', '23:59']), bad: ['24:00', '9:05', '09:60', '09:05\n'] },
  // A route inside HQ: reference text that is not an absolute or network-path link.
  { is: pattern => pattern.startsWith('^(?![a-zA-Z'), good: (rng, max) => rng.pick(['item/item0002', '/boards/main?view=list', '#notes', 'x'.repeat(max)]),
    bad: ['https://example.com/x', '//host/path', '\\\\host\\path', 'javascript:alert(1)', ' item/1', 'item/1 ', ''] },
  // Reference text: no control character, no space at either end, within its length.
  { is: pattern => pattern.startsWith('^(?=[\\s\\S]{1,'), good: (rng, max) => rng.pick(['project-demo', 'Two words', 'emoji \u{1F9ED}', 'x', 'x'.repeat(max)]), bad: [' leading', 'trailing ', 'bell\u0007inside', 'line\nbreak', ''] },
];
const follow = (schema, root) => root.$defs[schema.$ref.replace('#/$defs/', '')];
function string(rng, schema) {
  const known = schema.pattern === undefined ? undefined : PATTERNS.find(entry => entry.is(schema.pattern));
  assert.ok(schema.pattern === undefined || known, `no generator for the pattern ${schema.pattern}`);
  if (known) return known.good(rng, schema.maxLength);
  const low = schema.minLength ?? 0, high = schema.maxLength ?? Infinity;
  return rng.pick([...TEXTS.filter(text => [...text].length >= low && [...text].length <= high), ...(high <= 20000 ? ['x'.repeat(high)] : [])]);
}
/** A value the schema allows. */
function build(rng, schema, root = schema, depth = 0) {
  if (schema.$ref) return build(rng, follow(schema, root), root, depth + 1);
  // A few levels into a self-referring schema only its scalar choices are taken, so the value ends.
  if (schema.anyOf) { const flat = schema.anyOf.filter(option => !['array', 'object'].includes(option.type)); return build(rng, rng.pick(depth > 2 && flat.length ? flat : schema.anyOf), root, depth); }
  if ('const' in schema) return schema.const;
  if (schema.enum) return rng.pick(schema.enum);
  if (schema.type === 'null') return null;
  if (schema.type === 'boolean') return rng.chance(0.5);
  if (schema.type === 'integer') { const low = schema.minimum ?? -3, high = schema.maximum ?? low + 5000; return rng.pick([low, high, rng.between(low, high)]); }
  if (schema.type === 'number') return rng.pick([0, -1.5, 3, 1e21]);
  if (schema.type === 'string') return string(rng, schema);
  if (schema.type === 'array') { const low = schema.minItems ?? 0; return Array.from({ length: rng.between(low, Math.max(low, Math.min(schema.maxItems ?? 3, 3))) }, () => build(rng, schema.items, root, depth)); }
  assert.equal(schema.type, 'object', `no generator for ${JSON.stringify(schema).slice(0, 200)}`);
  const out = {};
  for (const [key, child] of Object.entries(schema.properties ?? {})) if (schema.required?.includes(key) || rng.chance(0.6)) out[key] = build(rng, child, root, depth);
  if (typeof schema.additionalProperties === 'object') for (const key of rng.sample(['note', 'from', 'to', 'count', 'nested'], rng.int(3))) out[key] = build(rng, schema.additionalProperties, root, depth);
  return out;
}
/** Every position of a conforming value, with the schema that governs it. */
function sitesOf(declared, value, root, path = [], closed = false, out = []) {
  let schema = declared;
  while (schema.$ref || schema.anyOf) schema = schema.$ref ? follow(schema, root) : schema.anyOf.find(option => conforms(option, value, false, root));
  // An HQ reference and its envelope refuse unknown keys under either reading.
  closed ||= schema === referenceEnvelope || (declared === reference || declared === referenceInput) && value.kind === 'hq';
  out.push({ path, declared, schema, closed });
  if (schema.type === 'array') value.forEach((entry, index) => sitesOf(schema.items, entry, root, [...path, index], closed, out));
  if (schema.type === 'object') for (const [key, entry] of Object.entries(value)) sitesOf(Object.hasOwn(schema.properties ?? {}, key) ? schema.properties[key] : schema.additionalProperties, entry, root, [...path, key], closed, out);
  return out;
}
const show = path => path.reduce((text, key) => typeof key === 'number' ? `${text}[${key}]` : text ? `${text}.${key}` : key, '');
const leadsTo = (found, target) => found === '' || found === target || typeof found === 'string' && (target.startsWith(`${found}.`) || target.startsWith(`${found}[`));
function edit(value, path, change) {
  const holder = { root: structuredClone(value) }, keys = ['root', ...path];
  change(keys.slice(0, -1).reduce((node, key) => node[key], holder), keys.at(-1));
  return holder.root;
}
const replace = (value, path, replacement) => edit(value, path, (node, key) => { node[key] = replacement; });
const remove = (value, path) => edit(value, path, (node, key) => { delete node[key]; });
// An own property, as JSON.parse makes one, whatever its name.
const add = (value, path, key, extra) => edit(value, [...path, key], (node, name) => { Object.defineProperty(node, name, { value: extra, enumerable: true, writable: true, configurable: true }); });
const EXTRA_KEYS = ['added_by_service', 'zz', '__proto__', 'constructor', 'toString', 'hasOwnProperty', 'valueOf'];
const EXTRA_VALUES = [1, 'x', null, true, [], { deep: [1, { deeper: null }] }];
const takesExtras = site => site.schema.type === 'object' && site.schema.additionalProperties === false;
function extend(rng, value, places, coverage) {
  const planted = [];
  for (const site of places) {
    const key = rng.pick(EXTRA_KEYS);
    value = add(value, site.path, key, rng.pick(EXTRA_VALUES));
    planted.push(show([...site.path, key]));
    if (key === '__proto__') coverage.hit('extras:prototype_key');
  }
  return { value, planted };
}
const JUNK = { null: null, string: 'junk', number: 12345, boolean: true, array: [], object: {} };
const typeOf = value => value === null ? 'null' : Array.isArray(value) ? 'array' : typeof value;
/** The JSON types a schema can accept, read from the schema alone. */
function types(schema, root, seen = new Set()) {
  if (schema.$ref) { if (seen.has(schema.$ref)) return []; seen.add(schema.$ref); return types(follow(schema, root), root, seen); }
  if (schema.anyOf) return schema.anyOf.flatMap(option => types(option, root, seen));
  if ('const' in schema) return [typeOf(schema.const)];
  if (schema.enum) return schema.enum.map(typeOf);
  return schema.type === 'integer' ? ['number'] : schema.type ? [schema.type] : Object.keys(JUNK);
}
/** The single faults that apply at one position: each damages a copy of the value and says where. */
function faults(rng, { declared, schema, path }, root) {
  const out = [], swap = (kind, make) => out.push({ kind, at: show(path), apply: value => replace(value, path, make()) });
  const foreign = Object.keys(JUNK).filter(type => !types(declared, root).includes(type));
  if (foreign.length) swap('wrong_type', () => JUNK[rng.pick(foreign)]);
  if ('const' in schema) swap('outside_enum', () => typeof schema.const === 'boolean' ? !schema.const : typeof schema.const === 'number' ? schema.const + 1 : `${schema.const}x`);
  if (schema.enum) swap('outside_enum', () => 'zz-not-a-member');
  if (schema.type === 'integer') swap('past_limit', () => rng.pick([1.5, 2 ** 53, ...(schema.minimum === undefined ? [] : [schema.minimum - 1]), ...(schema.maximum === undefined ? [] : [schema.maximum + 1])]));
  if (schema.type === 'string' && schema.maxLength !== undefined) swap('past_limit', () => 'x'.repeat(schema.maxLength + 1));
  if (schema.type === 'string' && schema.minLength) swap('past_limit', () => '');
  if (schema.type === 'string' && schema.pattern) swap('bad_pattern', () => rng.pick(PATTERNS.find(entry => entry.is(schema.pattern)).bad));
  if (schema.type === 'array' && schema.maxItems !== undefined) swap('past_limit', () => Array.from({ length: schema.maxItems + 1 }, () => build(rng, schema.items, root)));
  if (schema.type === 'array' && schema.minItems) swap('past_limit', () => []);
  if (schema.type === 'object') for (const key of schema.required ?? []) out.push({ kind: 'missing', at: show([...path, key]), apply: value => remove(value, [...path, key]) });
  return out;
}

test('fixed seeds: every shape accepts what it allows, drops additive fields and refuses any one fault', () => {
  const coverage = new Coverage();
  for (const seed of seedsUnderTest()) {
    const rng = new Rng(seed);
    for (const [name, { schema, answer }] of Object.entries(SHAPES)) for (let index = 0; index < CASES; index++) {
      const value = build(rng, schema), why = `seed ${seed}, ${name} case ${index}`;
      // `mismatch` reads a $ref from the schema it is handed, so it names paths for shapes without one: the caller files it is used for.
      const named = !JSON.stringify(schema).includes('"$ref"');
      assert.equal(mismatch(schema, value), undefined, `${why}: a generated value is refused at ${JSON.stringify(mismatch(schema, value))}: ${JSON.stringify(value).slice(0, 400)}`);
      assert.deepEqual([conforms(schema, value), conforms(schema, value, true)], [true, true], why);
      assert.deepEqual(project(schema, value), value, `${why}: projection changed a value that has no unknown field`);
      const sites = sitesOf(schema, value, schema);
      coverage.hit(`shape:${name}`);

      for (const closed of [false, true]) {
        const places = rng.sample(sites.filter(site => takesExtras(site) && site.closed === closed), closed ? 1 : rng.between(1, 3));
        if (!places.length) continue;
        const extended = extend(rng, value, places, coverage);
        assert.equal(conforms(schema, extended.value), false, `${why}: the closed reading accepted unknown keys at ${extended.planted}`);
        if (named) assert.ok(extended.planted.some(target => leadsTo(mismatch(schema, extended.value), target)), `${why}: mismatch named ${JSON.stringify(mismatch(schema, extended.value))}; the unknown keys are at ${extended.planted}`);
        assert.equal(conforms(schema, extended.value, true), !closed, `${why}: with additive fields allowed, unknown keys at ${extended.planted} ${closed ? 'entered an HQ reference' : 'were refused'}`);
        if (!closed) assert.deepEqual(project(schema, extended.value), value, `${why}: projection did not drop exactly the unknown keys at ${extended.planted}`);
        coverage.hit(closed ? 'extras:reference_stays_closed' : 'extras:dropped');
      }

      for (const site of rng.sample(sites, 8)) {
        const options = faults(rng, site, schema);
        if (!options.length) continue;
        const fault = rng.pick(options), damaged = fault.apply(value);
        const told = `${why}: ${fault.kind} at ${JSON.stringify(fault.at)}`;
        assert.equal(conforms(schema, damaged), false, `${told} was accepted`);
        if (answer) assert.equal(conforms(schema, damaged, true), false, `${told} was accepted as a service answer`);
        if (named) assert.ok(leadsTo(mismatch(schema, damaged), fault.at), `${told}: mismatch named ${JSON.stringify(mismatch(schema, damaged))}`);
        coverage.hit(`fault:${fault.kind}`); coverage.hit(`faulted:${name}`);
      }
    }
  }
  assert.equal(Object.keys(Object.prototype).length, 0, 'a generated key reached Object.prototype');
  const required = [...Object.keys(SHAPES).flatMap(name => [`shape:${name}`, `faulted:${name}`]), 'extras:dropped', 'extras:reference_stays_closed', 'extras:prototype_key',
    'fault:wrong_type', 'fault:missing', 'fault:past_limit', 'fault:outside_enum', 'fault:bad_pattern'];
  assert.deepEqual(coverage.missing(required), [], JSON.stringify(coverage.counts));
});

// Plain service answers for one item, and the commands that read them.
const ITEM = itemFixture({ area: 'Home', next_steps: [{ id: 'step0001', text: 'First step', done: false }], dates: [dateFixture()], references: [
  { id: 'refer001', kind: 'url', label: 'Docs', url: 'https://example.com/docs' },
  { id: 'refer002', kind: 'hq', label: 'Related', target: { version: 1, domain: 'work', projectId: 'project-demo', kind: 'item', entityId: 'item0002', title: 'Synthetic linked item', returnDestination: { domain: 'work', destination: 'item/item0002' } } }] });
const ANSWERS = {
  'GET /api/version': [version, info],
  'GET /api/state': [state, stateFixture({ ...info, items: [ITEM, itemFixture({ id: 'item0002', status: 'next', archived_at: '2026-10-21T12:00:00Z' })] })],
  'GET /api/items/item0001': [object({ item }), { item: ITEM }],
  'GET /api/items/item0001/history': [historyResponse, { history: [{ at: '2026-10-20T12:00:00Z', action: 'created', detail: { title: 'Synthetic task', nested: { list: [1, null] } } }] }],
  'POST /api/items': [itemResponse, { item: ITEM, state_version: 9 }],
  'PATCH /api/items/item0001': [itemResponse, { item: ITEM, changed: ['title'], state_version: 9 }],
  'POST /api/items/item0001/archive': [itemResponse, { item: { ...ITEM, archived_at: '2026-11-01T03:30:00Z' }, state_version: 9 }],
  'PUT /api/settings': [settingsResponse, { settings: { default_tz: 'America/New_York', week_start: 'mon', stale_days: 9 }, state_version: 9 }],
};
const ID = ['--request-id', 'request-1234'];
const COMMANDS = [
  { argv: ['planner', 'status'], routes: ['GET /api/version'] }, { argv: ['planner', 'boards'], routes: ['GET /api/state'] },
  { argv: ['planner', 'items', 'list', '--archive', 'all'], routes: ['GET /api/state'] }, { argv: ['planner', 'settings', 'get'], routes: ['GET /api/state'] },
  { argv: ['planner', 'items', 'get', 'item0001'], routes: ['GET /api/items/item0001'] }, { argv: ['planner', 'items', 'history', 'item0001'], routes: ['GET /api/items/item0001/history'] },
  { argv: ['planner', 'items', 'create', '--title', 'Synthetic task', ...ID], routes: ['GET /api/version', 'POST /api/items'] },
  { argv: ['planner', 'items', 'update', 'item0001', '--revision', '3', '--title', 'Synthetic task', ...ID], routes: ['GET /api/version', 'PATCH /api/items/item0001'] },
  { argv: ['planner', 'items', 'archive', 'item0001', '--revision', '3', ...ID], routes: ['GET /api/version', 'POST /api/items/item0001/archive'] },
  { argv: ['planner', 'settings', 'set', '--stale-days', '9', ...ID], routes: ['GET /api/version', 'PUT /api/settings'] },
];
// A well-formed answer that is not the answer to this request: another item, or a date that does not exist.
function contradict(rng, route, body) {
  const copy = structuredClone(body), items = copy.item ? [copy.item] : copy.items ?? [];
  if (!items.length) return undefined;
  const target = rng.pick(items);
  if (route.includes('item0001') && rng.chance(0.5)) { target.id = 'item0009'; return { value: copy, told: 'the answer is about item0009' }; }
  target.dates = [dateFixture(rng.pick([{ value: '2026-02-30' }, { precision: 'week', value: '2026-W54' }, { tz: 'America/New_York' }, { time: '09:00' }]))];
  return { value: copy, told: `the answer holds the impossible date ${JSON.stringify(target.dates[0])}` };
}
async function answered(argv, changed = {}) {
  const writes = [];
  const fetch = async (url, init) => {
    const route = `${init.method} ${new URL(url).pathname}`;
    assert.ok(Object.hasOwn(ANSWERS, route), `unexpected request ${route}`);
    if (init.method !== 'GET') writes.push(route);
    return json(changed[route] ?? ANSWERS[route][1]);
  };
  return { ...await run(argv, { env: { HQ_PLANNER_URL: 'http://127.0.0.1:3210' }, clock: () => new Date('2026-11-01T03:30:00Z'), fetch }), writes };
}

test('fixed seeds: additive fields in a service answer never reach the output, and a faulted answer is never a success', async () => {
  const coverage = new Coverage();
  for (const seed of seedsUnderTest()) {
    const rng = new Rng(seed);
    for (const { argv, routes } of COMMANDS) {
      const plain = await answered(argv), write = routes.length > 1;
      assert.deepEqual([plain.exitCode, plain.result.ok, plain.writes.length], [0, true, write ? 1 : 0], `${argv.join(' ')}: ${JSON.stringify(plain.result).slice(0, 300)}`);
      for (let round = 0; round < 8; round++) {
        const route = rng.pick(routes), [shape, body] = ANSWERS[route];
        const sites = sitesOf(shape, body, shape), open = sites.filter(takesExtras);
        const why = `seed ${seed}, ${argv.join(' ')}, answer to ${route}`;
        const kind = rng.pick(['additive', 'additive', 'fault', 'fault', 'closed', 'contradiction']);
        let changed, told;
        if (kind === 'additive') {
          const extended = extend(rng, body, rng.sample(open.filter(site => !site.closed), rng.between(1, 3)), coverage);
          const outcome = await answered(argv, { [route]: extended.value });
          assert.deepEqual([outcome.exitCode, outcome.result], [plain.exitCode, plain.result], `${why}: unknown keys at ${extended.planted} changed the output`);
          coverage.hit('additive:same_output');
          continue;
        }
        if (kind === 'closed') {
          const places = rng.sample(open.filter(site => site.closed), 1);
          if (!places.length) continue;
          const extended = extend(rng, body, places, coverage);
          changed = extended.value; told = `an unknown key in an HQ reference at ${extended.planted}`;
        } else if (kind === 'contradiction') {
          const other = contradict(rng, route, body);
          if (!other) continue;
          assert.equal(conforms(shape, other.value), true, `${why}: ${other.told}, and must still match its shape`);
          changed = other.value; told = other.told;
        } else {
          const options = rng.sample(sites, sites.length).map(site => faults(rng, site, shape)).find(found => found.length);
          const fault = rng.pick(options);
          changed = fault.apply(body); told = `${fault.kind} at ${JSON.stringify(fault.at)}`;
        }
        const outcome = await answered(argv, { [route]: changed });
        const got = [outcome.exitCode, outcome.result.ok, outcome.result.effect, outcome.result.error?.code, outcome.writes.length];
        const text = `${why}: ${told}\n${JSON.stringify(outcome.result).slice(0, 400)}`;
        if (!write) { assert.deepEqual(got, [6, false, 'none', 'bad_response', 0], text); coverage.hit('refused:read'); }
        else if (route === 'GET /api/version') { assert.deepEqual(got, [6, false, 'none', 'version_unavailable', 0], text); coverage.hit('refused:before_the_write'); }
        else {
          assert.deepEqual(got, [7, false, 'unknown', 'bad_response', 1], text);
          assert.deepEqual([outcome.result.replay?.request_id, outcome.result.replay?.path], ['request-1234', route.split(' ')[1]], text);
          coverage.hit('refused:after_the_write');
        }
        coverage.hit(`${kind}:refused`);
      }
    }
  }
  assert.equal(Object.keys(Object.prototype).length, 0, 'a service key reached Object.prototype');
  assert.deepEqual(coverage.missing(['additive:same_output', 'fault:refused', 'closed:refused', 'contradiction:refused', 'refused:read', 'refused:before_the_write', 'refused:after_the_write', 'extras:prototype_key']), [], JSON.stringify(coverage.counts));
});
