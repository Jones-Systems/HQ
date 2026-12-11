// Seeded properties of the argument parser and of the result it prints for
// arguments it refuses. The generator reads the command table itself, so a new
// command or flag is covered without editing this file.
//
// 1. Round trip: any input a command's schema allows parses back to exactly
//    that input, however it is written: `--key value` or `--key=value`, flags in
//    any order and anywhere among the command words.
// 2. Fail closed: one fault in otherwise valid arguments (unknown, duplicate or
//    malformed option, missing or wrong-typed value, extra or missing
//    positional, unknown command) is exit 2 `usage_error` with effect `none`,
//    and the service is never contacted.
// 3. Help never runs a command: with `--help` or `-h` the answer is the command
//    list or a usage error, and the service is never contacted.
import test from 'node:test';
import assert from 'node:assert/strict';
import { parse, run } from '../src/cli.ts';
import { commands } from '../src/commands.ts';
import { conforms, day, failure, itemId } from '../src/schema.ts';
import { requestId } from '../src/write-schema.ts';
import { Coverage, Rng, seedsUnderTest } from './property-support.mjs';

const CASES = 40; // generated inputs for each command and seed
const ID_CHARS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789_-';
const URLS = ['http://127.0.0.1:3210', 'http://localhost:8765', 'http://[::1]:9000', 'https://planner.example', 'https://planner.example:8443', 'http://127.0.0.1:3210/'];
// Free text as a shell would hand it over: one argument, whatever it contains.
const TEXTS = ['Synthetic', 'two words', 'tab\there', 'line one\nline two', 'ends with a newline\n', 'carriage\rreturn', 'windows\r\nline', 'line\u2028separator',
  'paragraph\u2029separator', 'emoji \u{1F9ED}', '\u00fcn\u00efc\u00f6d\u00e9', 'a=b=c', '=starts-with-equals', '-single-dash', '--double-dash', '--', '-h', '--help', '"quoted"', "it's",
  '$HOME `x` $(y)', 'back\\slash', ' padded ', '0', 'true', 'null', '{"json": 1}', '\uff46\uff55\uff4c\uff4c', 'nul\u0000byte', 'x'.repeat(200), '__proto__', 'constructor'];
// A fetch that fails the test: nothing in this file may reach the service.
const noNetwork = () => { const calls = []; return { calls, deps: { env: { HQ_PLANNER_URL: 'http://127.0.0.1:3210' }, fetch: async (...args) => { calls.push(args); throw new Error('Unexpected network'); } } }; };
const flag = key => `--${key.replaceAll('_', '-')}`;
const pad = number => String(number).padStart(2, '0');

function someId(rng, { leadingDash = true } = {}) {
  let out = '';
  for (let i = rng.between(6, rng.chance(0.2) ? 40 : 12); i > 0; i--) out += ID_CHARS[rng.int(ID_CHARS.length)];
  // A word that starts with "-" is read as an option, so it cannot be a positional.
  return leadingDash || !out.startsWith('-') ? out : `a${out.slice(1)}`;
}
function someDay(rng) {
  const year = rng.pick([1900, 2026, 2027, 2028, 2200]), month = rng.between(1, 12);
  const days = new Date(Date.UTC(year, month, 0)).getUTCDate();
  return `${year}-${pad(month)}-${pad(rng.pick([1, rng.between(1, days), days]))}`;
}
function someInteger(rng, schema) {
  const low = schema.minimum ?? 0, high = schema.maximum ?? Number.MAX_SAFE_INTEGER;
  return rng.pick([low, high, Math.min(high, low + 1), Math.min(high, low + rng.int(1000))]);
}
function someText(rng, schema) {
  const fits = TEXTS.filter(text => [...text].length >= (schema.minLength ?? 1) && [...text].length <= (schema.maxLength ?? Infinity));
  return rng.pick(fits);
}
// A value the schema allows for one property, as the parser should hand it back.
function value(rng, name, schema) {
  if (name === 'planner_url') return rng.pick(URLS);
  if ('const' in schema) return schema.const;
  if (schema.enum) return rng.pick(schema.enum);
  if (schema.anyOf) return value(rng, name, schema.anyOf.find(option => option.type !== 'null'));
  if (schema.type === 'integer') return someInteger(rng, schema);
  if (schema.type === 'boolean') return rng.chance(0.5);
  if (schema.type === 'array') return Array.from({ length: rng.between(1, 3) }, () => value(rng, name, schema.items));
  if (schema.pattern === itemId.pattern) return someId(rng);
  if (schema.pattern === requestId.pattern) return someId(rng).replaceAll('_', '-').padEnd(8, '0');
  if (schema.pattern === day.pattern) return someDay(rng);
  assert.equal(schema.type, 'string', `no generator for ${name}: ${JSON.stringify(schema)}`);
  assert.equal(schema.pattern, undefined, `no generator for the pattern of ${name}`);
  return someText(rng, schema);
}
// One valid input for a command: every required property and some of the others.
function input(rng, command) {
  const out = {};
  for (const [name, schema] of Object.entries(command.input.properties)) {
    const required = command.input.required.includes(name);
    if (!required && !rng.chance(name === command.positional ? 0.6 : 0.35)) continue;
    out[name] = name === command.positional && schema.pattern === itemId.pattern ? someId(rng, { leadingDash: false })
      : name === 'command_id' ? rng.pick([...commands.map(c => c.id), 'not.a.command', 'two words']) : value(rng, name, schema);
  }
  if (out.from && out.to && out.from > out.to) [out.from, out.to] = [out.to, out.from];
  return out;
}
// The arguments for an input. `style` picks `--key value` or `--key=value` for
// each flag; flags are shuffled and spread among the command words.
function render(rng, command, values, style = () => rng.chance(0.5)) {
  const groups = [];
  for (const [name, raw] of Object.entries(values)) {
    if (name === command.positional) continue;
    for (const entry of Array.isArray(raw) ? raw : [raw]) {
      if (typeof entry === 'boolean') groups.push(entry && style(name, entry) ? [flag(name)] : [`${flag(name)}=${entry}`]);
      // A separate value that starts with "--" would be read as the next option, so it takes the "=" form.
      else groups.push(String(entry).startsWith('--') || style(name, entry) ? [`${flag(name)}=${entry}`] : [flag(name), String(entry)]);
    }
  }
  const words = [...command.words, ...(values[command.positional] === undefined ? [] : [String(values[command.positional])])];
  const slots = Array.from({ length: words.length + 1 }, () => []);
  // Repeated --date keeps its order; everything else may go anywhere.
  for (const group of rng.shuffled(groups.filter(g => !g[0].startsWith('--date')))) slots[rng.int(slots.length)].push(group);
  slots[rng.int(slots.length)].push(...groups.filter(g => g[0].startsWith('--date')));
  return slots.flatMap((slot, index) => [...slot.flat(), ...(index < words.length ? [words[index]] : [])]);
}
const expected = (command, values) => ({ command, input: values });

test('the seeded generator is the one the Planner suites use', () => {
  const first = new Rng(1), second = new Rng(20261211);
  assert.deepEqual([first.next(), first.next(), first.next()], [0.6270739405881613, 0.002735721180215478, 0.5274470399599522]);
  assert.deepEqual([second.int(1000), second.int(1000), second.between(5, 9), second.pick(['a', 'b', 'c']), second.shuffled([1, 2, 3, 4, 5])], [538, 842, 7, 'c', [5, 1, 3, 2, 4]]);
});

test('any input a command schema allows parses back to itself, however it is written', () => {
  const coverage = new Coverage();
  for (const seed of seedsUnderTest()) {
    const rng = new Rng(seed);
    for (const command of commands) for (let index = 0; index < CASES; index++) {
      const values = input(rng, command);
      assert.equal(conforms(command.input, values), true, `seed ${seed}: generated input for ${command.id} must be valid: ${JSON.stringify(values)}`);
      const forms = { mixed: render(rng, command, values), separated: render(rng, command, values, () => false), equals: render(rng, command, values, () => true) };
      for (const [form, argv] of Object.entries(forms)) {
        let parsed;
        try { parsed = parse(argv); } catch (error) { assert.fail(`seed ${seed}, ${command.id} case ${index} (${form}): ${JSON.stringify(argv)} was refused: ${error.message}`); }
        assert.deepEqual(parsed, expected(command, values), `seed ${seed}, ${command.id} case ${index} (${form}): ${JSON.stringify(argv)}`);
        coverage.hit(`form:${form}`);
      }
      coverage.hit(command.id);
      for (const [name, raw] of Object.entries(values)) for (const entry of Array.isArray(raw) ? raw : [raw]) {
        if (typeof entry === 'string' && /[\n\r\u2028\u2029]/.test(entry)) coverage.hit('value:line_break');
        if (typeof entry === 'string' && entry.startsWith('-')) coverage.hit('value:leading_dash');
        if (typeof entry === 'string' && entry.includes('=')) coverage.hit('value:equals_sign');
        if (Array.isArray(raw) && raw.length > 1) coverage.hit('value:repeated');
        if (entry === false) coverage.hit('value:false');
        if (name === command.positional) coverage.hit('value:positional');
      }
    }
  }
  const required = [...commands.map(c => c.id), 'form:mixed', 'form:separated', 'form:equals', 'value:line_break', 'value:leading_dash', 'value:equals_sign', 'value:repeated', 'value:false', 'value:positional'];
  assert.deepEqual(coverage.missing(required), [], JSON.stringify(coverage.counts));
});

test('regression: --key=value keeps a value that contains line breaks', () => {
  // The value pattern stopped at the first line terminator, so the token was refused as "Malformed option."
  // while the same value given as a separate argument was accepted.
  for (const text of ['line one\nline two', 'ends with a newline\n', '\nstarts with one', 'carriage\rreturn', 'windows\r\nline', 'line\u2028separator', 'paragraph\u2029separator']) {
    const separated = parse(['planner', 'items', 'create', '--title', 'T', '--notes', text]);
    assert.deepEqual(parse(['planner', 'items', 'create', '--title', 'T', `--notes=${text}`]), separated, JSON.stringify(text));
    assert.equal(separated.input.notes, text);
  }
});

// One fault in otherwise valid arguments. Each returns the damaged arguments, or undefined when it does not apply.
const BAD_INTEGERS = ['1.5', '-1', '+1', '1e3', '0x10', 'abc', ' 5', '5 ', '\uff15', '1_000', '1,000', 'NaN', 'Infinity', '9007199254740993', '9'.repeat(400)];
const WRONG = ['INBOX', 'both', 'other', '2026-02-30', '2026-13-01', '26-1-1', 'short', 'has space', 'bad!chars', 'x'.repeat(65)];
const without = (values, name) => Object.fromEntries(Object.entries(values).filter(([key]) => key !== name));
const either = (rng, name, text) => rng.chance(0.5) ? [`${flag(name)}=${text}`] : [flag(name), text];
const faults = {
  unknown_option: (rng, command, values) => {
    const foreign = [...new Set(commands.flatMap(c => Object.keys(c.input.properties)))].filter(name => !Object.hasOwn(command.input.properties, name));
    return [...render(rng, command, values), ...either(rng, rng.chance(0.5) || !foreign.length ? 'zzz_unknown' : rng.pick(foreign), '1')];
  },
  prototype_name: (rng, command, values) => [...render(rng, command, values), `--${rng.pick(['constructor', 'to-string', 'value-of', 'has-own-property', 'proto', 'prototype', 'is-prototype-of'])}=1`],
  duplicate: (rng, command, values) => {
    const scalar = Object.keys(values).filter(name => name !== command.positional && name !== 'date');
    const name = scalar.length ? rng.pick(scalar) : 'timeout_ms';
    return [...render(rng, command, { ...values, [name]: values[name] ?? 5 }), ...either(rng, name, String(values[name] ?? 5))];
  },
  malformed_option: (rng, command, values) => [...render(rng, command, values), rng.pick(['--Title=x', '--9x=1', '--=x', '--', '---x', '--a_b=1', '--\u00e9=1', '--title\n=x', '-x', '-', '-title', '-1'])],
  // A flag left without a value takes neither the next option nor an empty string as its value. A flag that
  // accepts any text is the one that would: nothing later in the schema refuses what it swallowed.
  missing_value: (rng, command, values) => {
    const free = Object.entries(command.input.properties).filter(([name, schema]) => name !== command.positional && name !== 'planner_url' && schema.type === 'string' && !schema.enum && !schema.pattern && !schema.minLength).map(([name]) => name);
    const name = free.length && rng.chance(0.7) ? rng.pick(free) : 'timeout_ms';
    const argv = render(rng, command, without(values, name));
    return rng.pick([[...argv, flag(name)], [flag(name), '--timeout-ms=5', ...render(rng, command, without(without(values, name), 'timeout_ms'))], [...argv, `${flag(name)}=`], [...argv, flag(name), '']]);
  },
  bad_integer: (rng, command, values) => [...render(rng, command, without(values, 'timeout_ms')), ...either(rng, 'timeout_ms', rng.pick([...BAD_INTEGERS, '0', '60001']))],
  bad_choice: (rng, command, values) => {
    const names = Object.entries(command.input.properties).filter(([name, schema]) => name !== command.positional && (schema.enum || 'const' in schema || schema.pattern)).map(([name]) => name);
    if (!names.length) return undefined;
    const name = rng.pick(names);
    return [...render(rng, command, without(values, name)), ...either(rng, name, rng.pick(WRONG.filter(text => !conforms(command.input.properties[name], text))))];
  },
  bad_boolean: (rng, command, values) => {
    const name = ['dry_run', 'check'].find(key => Object.hasOwn(command.input.properties, key));
    return name && [...render(rng, command, without(values, name)), ...rng.pick([[`${flag(name)}=yes`], [`${flag(name)}=1`], [`${flag(name)}=TRUE`], [`${flag(name)}=`], [flag(name), 'true']])];
  },
  bad_url: (rng, command, values) => [...render(rng, command, without(values, 'planner_url')),
    ...either(rng, 'planner_url', rng.pick(['http://example.com', 'https://x.example/path', 'https://user:pw@x.example', 'https://x.example?q=1', 'https://x.example#f', 'ftp://x.example', 'not a url', 'https://x.example\\y', '//x.example']))],
  // A date window is checked beyond its pattern: real days, in order.
  bad_window: (rng, command, values) => Object.hasOwn(command.input.properties, 'from')
    ? [...render(rng, command, without(without(values, 'from'), 'to')), ...rng.pick([['--from', '2026-02-30'], ['--to=2026-13-01'], ['--from', '1899-12-31'], ['--to', '2201-01-01'], ['--from=2026-05-02', '--to=2026-05-01']])] : undefined,
  extra_positional: (rng, command, values) => command.positional && values[command.positional] === undefined ? undefined : [...render(rng, command, values), rng.pick(['extra', 'item0001', 'true', '0'])],
  missing_required: (rng, command, values) => command.input.required.length ? render(rng, command, without(values, rng.pick(command.input.required))) : undefined,
  positional_as_flag: (rng, command, values) => command.positional ? [...render(rng, command, without(values, command.positional)), ...either(rng, command.positional, String(values[command.positional] ?? 'item0001'))] : undefined,
  unknown_command: rng => rng.pick([[], ['planner'], ['planner', 'items'], ['planner', 'item', 'list'], ['Planner', 'status'], ['items', 'list'], ['status'], ['planner', 'items', 'delete', 'item0001'], ['help'], ['planner', 'items', 'createbatch'], ['--timeout-ms', '5']]),
};

test('one fault in otherwise valid arguments is exit 2 usage_error and never reaches the service', async () => {
  const coverage = new Coverage();
  for (const seed of seedsUnderTest()) {
    const rng = new Rng(seed);
    for (const command of commands) for (const [name, damage] of Object.entries(faults)) for (let index = 0; index < 4; index++) {
      const argv = damage(rng, command, input(rng, command));
      if (!argv) continue;
      const network = noNetwork();
      const why = `seed ${seed}, ${command.id}, ${name}: ${JSON.stringify(argv)}`;
      const { exitCode, result } = await run(argv, network.deps);
      assert.deepEqual([exitCode, result.ok, result.command, result.effect, result.error?.code], [2, false, 'hq.usage', 'none', 'usage_error'], `${why}\n${JSON.stringify(result)}`);
      assert.equal(conforms(failure('hq.usage'), result), true, why);
      assert.equal(typeof result.error.message, 'string', why);
      assert.equal(network.calls.length, 0, `${why}\nthe service was contacted`);
      assert.equal(JSON.stringify(result).includes('\n'), false, 'the result prints as one line');
      coverage.hit(name); coverage.hit(`${name}:${command.id}`);
    }
  }
  assert.equal(Object.hasOwn(Object.prototype, 'polluted'), false);
  assert.deepEqual(coverage.missing(Object.keys(faults)), [], JSON.stringify(coverage.counts));
  // Every command met every fault that applies to it.
  for (const command of commands) for (const name of ['unknown_option', 'prototype_name', 'duplicate', 'malformed_option', 'missing_value', 'bad_integer', 'bad_url', 'extra_positional']) assert.ok(coverage.counts[`${name}:${command.id}`], `${name} never ran for ${command.id}`);
});

test('help never runs the command it accompanies', async () => {
  const coverage = new Coverage();
  for (const seed of seedsUnderTest()) {
    const rng = new Rng(seed);
    for (const command of commands) for (let index = 0; index < 6; index++) {
      const values = input(rng, command);
      const valid = render(rng, command, values, () => true); // "=" forms only, so the help word cannot be taken as a value
      const broken = rng.chance(0.4) ? [...valid, rng.pick(['--zzz-unknown=1', '--timeout-ms=1', '--Title=x', '--timeout-ms=abc', `--timeout-ms=${values.timeout_ms ?? 5}`, '--timeout-ms=5'])] : undefined;
      const argv = [...(broken ?? valid)];
      argv.splice(rng.int(argv.length + 1), 0, rng.pick(['--help', '-h']));
      const network = noNetwork();
      const why = `seed ${seed}, ${command.id}: ${JSON.stringify(argv)}`;
      const { exitCode, result } = await run(argv, network.deps);
      assert.equal(network.calls.length, 0, `${why}\nthe service was contacted`);
      if (broken) {
        assert.ok(exitCode === 2 && result.error.code === 'usage_error' || exitCode === 0 && result.command === 'hq.commands', `${why}\n${JSON.stringify(result).slice(0, 300)}`);
        coverage.hit(exitCode === 2 ? 'broken:refused' : 'broken:listed');
      } else {
        assert.deepEqual([exitCode, result.ok, result.command, result.effect], [0, true, 'hq.commands', 'none'], `${why}\n${JSON.stringify(result).slice(0, 300)}`);
        assert.deepEqual(result.data.commands.map(c => c.id), commands.map(c => c.id), why);
        coverage.hit('valid:listed');
      }
    }
  }
  assert.deepEqual(coverage.missing(['valid:listed', 'broken:refused']), [], JSON.stringify(coverage.counts));
});
