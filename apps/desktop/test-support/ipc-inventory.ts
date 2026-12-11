import { posix } from 'node:path';

/**
 * Static inventory of the HQ desktop IPC bridge: the channels the sandboxed preload invokes or listens on, and the
 * channels the Electron main process handles or sends. It reads source text only (the repository's TypeScript 7
 * package has no compiler API) and fails loudly on any IPC form it cannot resolve, so a new registration style
 * cannot silently fall out of the inventory.
 *
 * Recognized forms. Preload: `ipcRenderer.invoke('<literal>', ...)`, `ipcRenderer.on|once|addListener(...)` and
 * `ipcRenderer.removeListener|off(...)`. Main: `ipcMain.handle|handleOnce(<channel>, ...)`; a local wrapper whose
 * first parameter flows into `ipcMain.handle(<param>, ...)` and is only ever called directly; a registrar called with
 * `{ <prop>: ipcMain }` whose own module calls `<...>.<prop>.handle(<channel>, ...)`; and `webContents.send(...)`.
 * A channel is a string literal, or an identifier or `IDENT.key` naming a string const or a frozen object of string
 * consts, in the same module or a relative import.
 */

export class IpcInventoryError extends Error {
  override name = 'IpcInventoryError';
}

/** Reads a module's source by its path relative to the Electron source directory, e.g. `main.ts`. */
export type ReadSource = (path: string) => string;

/** Channel name → where each use was found (`file:line form`). */
export type ChannelSites = ReadonlyMap<string, readonly string[]>;

export interface PreloadInventory {
  /** Request channels: `ipcRenderer.invoke`. */
  readonly invoke: ChannelSites;
  /** Push channels the preload subscribes to. */
  readonly listen: ChannelSites;
  /** Push channels the preload unsubscribes from. */
  readonly unlisten: ChannelSites;
}

export interface MainInventory {
  /** Request channels registered with `ipcMain.handle`, directly or through a wrapper or registrar. */
  readonly handle: ChannelSites;
  /** Push channels the main process sends through `webContents.send`. */
  readonly send: ChannelSites;
}

const IDENT = '[A-Za-z_$][\\w$]*';
const CHANNEL_PREFIX = 'hq:';

interface Module {
  readonly file: string;
  readonly source: string;
  /** Source with comments blanked and string contents replaced, at identical offsets. */
  readonly code: string;
}

function fail(module: Pick<Module, 'file' | 'source'>, index: number, message: string): never {
  throw new IpcInventoryError(`${module.file}:${lineOf(module.source, index)}: ${message}`);
}

function lineOf(source: string, index: number): number {
  let line = 1;
  for (let i = 0; i < index && i < source.length; i++) if (source[i] === '\n') line++;
  return line;
}

/**
 * Blanks comments and replaces string/template contents with `_`, keeping every offset, so identifier searches and
 * bracket matching never see text inside comments or strings. An unterminated string or comment fails loudly
 * (for example a regex literal containing a quote), rather than letting the scan drift.
 */
function load(file: string, source: string): Module {
  let code = '';
  let i = 0;
  const at = { file, source };
  while (i < source.length) {
    const c = source[i]!, next = source[i + 1];
    if (c === '/' && next === '/') {
      const end = source.indexOf('\n', i);
      const stop = end === -1 ? source.length : end;
      code += ' '.repeat(stop - i);
      i = stop;
    } else if (c === '/' && next === '*') {
      const end = source.indexOf('*/', i + 2);
      if (end === -1) fail(at, i, 'unterminated block comment');
      code += source.slice(i, end + 2).replace(/[^\n]/g, ' ');
      i = end + 2;
    } else if (c === "'" || c === '"' || c === '`') {
      let j = i + 1;
      for (;;) {
        if (j >= source.length) fail(at, i, 'unterminated string literal');
        const d = source[j];
        if (d === '\\') { j += 2; continue; }
        if (d === c) break;
        if (d === '\n' && c !== '`') fail(at, i, 'unterminated string literal');
        j++;
      }
      code += c + source.slice(i + 1, j).replace(/[^\n]/g, '_') + c;
      i = j + 1;
    } else {
      code += c;
      i++;
    }
  }
  return { file, source, code };
}

/** Index just past the bracket that closes the one opened at `open`. */
function closing(module: Module, open: number): number {
  let depth = 0;
  for (let i = open; i < module.code.length; i++) {
    const c = module.code[i];
    if (c === '(' || c === '[' || c === '{') depth++;
    else if (c === ')' || c === ']' || c === '}') {
      depth--;
      if (depth === 0) return i + 1;
    }
  }
  return fail(module, open, 'unbalanced brackets');
}

/** The first argument of the call whose `(` is at `open`, as original source text. */
function firstArgument(module: Module, open: number): { readonly text: string; readonly index: number } {
  let depth = 0;
  for (let i = open + 1; i < module.code.length; i++) {
    const c = module.code[i];
    if (c === '(' || c === '[' || c === '{') depth++;
    else if (depth > 0 && (c === ')' || c === ']' || c === '}')) depth--;
    else if (depth === 0 && (c === ',' || c === ')')) {
      const raw = module.source.slice(open + 1, i);
      const text = raw.trim();
      if (!text) fail(module, open, 'IPC call has no channel argument');
      return { text, index: open + 1 + raw.indexOf(text) };
    }
  }
  return fail(module, open, 'unterminated call');
}

function occurrences(module: Module, name: string): number[] {
  const found: number[] = [];
  const pattern = new RegExp(`(?<![\\w$.])${name.replace(/\$/g, '\\$')}(?![\\w$])`, 'g');
  for (const match of module.code.matchAll(pattern)) found.push(match.index);
  return found;
}

/** Local name bound by `import { <exported> [as <local>] } from '<from>'`, or null. */
function importedLocal(module: Module, exported: string, from: string): { readonly local: string; readonly end: number } | null {
  for (const match of module.source.matchAll(/\bimport\s+(?:type\s+)?\{([^}]*)\}\s*from\s*(['"])([^'"]+)\2/g)) {
    if (match[3] !== from) continue;
    for (const part of match[1]!.split(',')) {
      const [name, alias] = part.trim().replace(/^type\s+/, '').split(/\s+as\s+/);
      if (name === exported) return { local: (alias ?? name)!.trim(), end: match.index + match[0].length };
    }
  }
  return null;
}

/** The module and exported name a local identifier is imported from, if it is a named relative import. */
function importOf(module: Module, local: string): { readonly path: string; readonly exported: string } | null {
  for (const match of module.source.matchAll(/\bimport\s+(?:type\s+)?\{([^}]*)\}\s*from\s*(['"])([^'"]+)\2/g)) {
    for (const part of match[1]!.split(',')) {
      const [name, alias] = part.trim().replace(/^type\s+/, '').split(/\s+as\s+/);
      if ((alias ?? name)?.trim() !== local) continue;
      const specifier = match[3]!;
      if (!specifier.startsWith('.')) fail(module, match.index, `"${local}" comes from package "${specifier}"; only relative modules are inventoried`);
      return { path: posix.normalize(posix.join(posix.dirname(module.file), specifier)).replace(/\.(m|c)?js$/, '.$1ts'), exported: name!.trim() };
    }
  }
  return null;
}

const STRING = /^(['"])([^'"\\\n]*)\1$/;

/** Resolves a channel expression to its string value, following same-module consts and relative imports. */
function resolveChannel(module: Module, expression: string, index: number, read: ReadSource): string {
  const literal = STRING.exec(expression);
  if (literal) return literal[2]!;
  const member = new RegExp(`^(${IDENT})(?:\\s*\\.\\s*(${IDENT}))?$`).exec(expression);
  if (!member) return fail(module, index, `cannot resolve channel expression "${expression}"`);
  const [, name, key] = member as unknown as [string, string, string | undefined];
  let owner = module, exported = name;
  const imported = importOf(module, name);
  if (imported) {
    owner = loadModule(read, imported.path);
    exported = imported.exported;
  }
  const declaration = new RegExp(`(?:^|[;\\n])\\s*(?:export\\s+)?const\\s+${exported.replace(/\$/g, '\\$')}\\s*(?::[^=]+)?=\\s*`).exec(owner.source);
  if (!declaration) return fail(module, index, `cannot find const "${exported}" for channel expression "${expression}" in ${owner.file}`);
  const rest = owner.source.slice(declaration.index + declaration[0].length);
  if (key === undefined) {
    const value = /^(['"])([^'"\\\n]*)\1/.exec(rest);
    if (!value) return fail(module, index, `const "${exported}" in ${owner.file} is not a string literal`);
    return value[2]!;
  }
  const object = /^(?:Object\.freeze\(\s*)?\{([^{}]*)\}/.exec(rest);
  if (!object) return fail(module, index, `const "${exported}" in ${owner.file} is not an object of string literals`);
  for (const property of object[1]!.matchAll(new RegExp(`(?:^|[,{\\s])(${IDENT}|'[^']*'|"[^"]*")\\s*:\\s*(['"])([^'"\\\\\\n]*)\\2`, 'g'))) {
    if (property[1]!.replace(/^['"]|['"]$/g, '') === key) return property[3]!;
  }
  return fail(module, index, `"${exported}" in ${owner.file} has no string property "${key}" (channel expression "${expression}")`);
}

const cache = new WeakMap<ReadSource, Map<string, Module>>();
function loadModule(read: ReadSource, path: string): Module {
  let modules = cache.get(read);
  if (!modules) cache.set(read, modules = new Map());
  let module = modules.get(path);
  if (!module) modules.set(path, module = load(path, read(path)));
  return module;
}

function add(sites: Map<string, string[]>, module: Module, channel: string, index: number, form: string): void {
  if (!channel.startsWith(CHANNEL_PREFIX)) fail(module, index, `IPC channel "${channel}" is outside the ${CHANNEL_PREFIX} namespace`);
  const list = sites.get(channel) ?? [];
  list.push(`${module.file}:${lineOf(module.source, index)} ${form}`);
  sites.set(channel, list);
}

/** `.name(` immediately after `index`, skipping whitespace: the member name and the `(` offset, or null. */
function memberCall(module: Module, after: number): { readonly member: string; readonly open: number } | null {
  const match = new RegExp(`^\\s*\\.\\s*(${IDENT})\\s*\\(`).exec(module.code.slice(after));
  return match ? { member: match[1]!, open: after + match[0].length - 1 } : null;
}

export function extractPreloadChannels(read: ReadSource, file = 'preload.cts'): PreloadInventory {
  const module = loadModule(read, file);
  const invoke = new Map<string, string[]>(), listen = new Map<string, string[]>(), unlisten = new Map<string, string[]>();
  const binding = importedLocal(module, 'ipcRenderer', 'electron');
  if (!binding) return { invoke, listen, unlisten };
  for (const index of occurrences(module, binding.local)) {
    if (index < binding.end) continue;
    const call = memberCall(module, index + binding.local.length);
    if (!call) fail(module, index, `${binding.local} is used other than as a direct method call; a raw IPC object must not escape the preload`);
    const argument = firstArgument(module, call.open);
    const channel = resolveChannel(module, argument.text, argument.index, read);
    if (call.member === 'invoke') add(invoke, module, channel, index, 'invoke');
    else if (call.member === 'on' || call.member === 'once' || call.member === 'addListener') add(listen, module, channel, index, call.member);
    else if (call.member === 'removeListener' || call.member === 'off' || call.member === 'removeAllListeners') add(unlisten, module, channel, index, call.member);
    else fail(module, index, `${binding.local}.${call.member} is not part of the inventoried invoke/handle contract`);
  }
  return { invoke, listen, unlisten };
}

/** The extent `[open, close)` of the braced body of a function declared at `declaration` whose parameters open at `paren`. */
function functionBody(module: Module, paren: number, arrow: boolean): readonly [number, number] {
  let at = closing(module, paren);
  if (arrow) {
    const match = /^\s*(?::[^=]*?)?=>\s*/.exec(module.code.slice(at));
    if (!match) return fail(module, paren, 'cannot find the arrow of an IPC wrapper');
    at += match[0].length;
  } else {
    at = module.code.indexOf('{', at);
  }
  if (module.code[at] !== '{') return fail(module, paren, 'an IPC wrapper must have a braced body');
  return [at, closing(module, at)];
}

interface Wrapper { readonly name: string; readonly declared: number; readonly body: readonly [number, number] }

/** The innermost local function whose first parameter is `parameter` and whose body contains `index`. */
function enclosingWrapper(module: Module, parameter: string, index: number): Wrapper | null {
  const escaped = parameter.replace(/\$/g, '\\$');
  const forms = [
    { pattern: new RegExp(`\\b(?:const|let|var)\\s+(${IDENT})\\s*=\\s*(?:async\\s*)?(\\()\\s*${escaped}\\b`, 'g'), arrow: true },
    { pattern: new RegExp(`\\bfunction\\s+(${IDENT})\\s*(\\()\\s*${escaped}\\b`, 'g'), arrow: false },
  ];
  let best: Wrapper | null = null;
  for (const { pattern, arrow } of forms) {
    for (const match of module.code.matchAll(pattern)) {
      if (match.index > index) continue;
      const paren = match.index + match[0].lastIndexOf('(');
      const body = functionBody(module, paren, arrow);
      if (body[0] <= index && index < body[1] && (!best || body[0] > best.body[0])) best = { name: match[1]!, declared: match.index, body };
    }
  }
  return best;
}

function registerWrapper(module: Module, wrapper: Wrapper, handle: Map<string, string[]>, read: ReadSource): void {
  for (const index of occurrences(module, wrapper.name)) {
    if (index >= wrapper.declared && index < wrapper.body[0]) continue;
    const call = new RegExp('^\\s*\\(').exec(module.code.slice(index + wrapper.name.length));
    if (!call) fail(module, index, `IPC wrapper ${wrapper.name} is referenced other than by a direct call, so its channels cannot be inventoried`);
    const argument = firstArgument(module, index + wrapper.name.length + call[0].length - 1);
    add(handle, module, resolveChannel(module, argument.text, argument.index, read), index, `${wrapper.name}()`);
  }
}

/** A registrar call `F({ ..., prop: ipcMain, ... })` around `index`: the callee and property name. */
function registrarAround(module: Module, index: number, local: string): { readonly callee: string; readonly property: string } | null {
  const before = module.code.slice(0, index);
  const property = new RegExp(`(?:^|[{,\\s])(${IDENT})\\s*:\\s*$`).exec(before)?.[1]
    ?? (/[{,]\s*$/.test(before) && /^\s*[,}]/.test(module.code.slice(index + local.length)) ? local : null);
  if (!property) return null;
  let depth = 0;
  for (let i = index - 1; i >= 0; i--) {
    const c = module.code[i];
    if (c === ')' || c === ']' || c === '}') depth++;
    else if (c === '(' || c === '[' || c === '{') {
      if (depth > 0) { depth--; continue; }
      if (c !== '{') return null;
      const callee = new RegExp(`(${IDENT})\\s*\\(\\s*$`).exec(module.code.slice(0, i));
      return callee ? { callee: callee[1]!, property } : null;
    }
  }
  return null;
}

function registerRegistrar(module: Module, at: number, registrar: { readonly callee: string; readonly property: string }, handle: Map<string, string[]>, read: ReadSource): void {
  const imported = importOf(module, registrar.callee);
  if (!imported) fail(module, at, `IPC registrar ${registrar.callee} must be imported from a relative module so its registrations can be inventoried`);
  const owner = loadModule(read, imported.path);
  let registered = 0;
  for (const match of owner.code.matchAll(new RegExp(`\\.\\s*${registrar.property}\\s*\\.\\s*(${IDENT})\\s*\\(`, 'g'))) {
    const member = match[1]!;
    if (member === 'removeHandler') continue;
    if (member !== 'handle' && member !== 'handleOnce') fail(owner, match.index, `registrar uses ${registrar.property}.${member}, which is not part of the inventoried invoke/handle contract`);
    const argument = firstArgument(owner, match.index + match[0].length - 1);
    add(handle, owner, resolveChannel(owner, argument.text, argument.index, read), match.index, `${registrar.callee}() via ${registrar.property}.${member}`);
    registered++;
  }
  if (!registered) fail(module, at, `${registrar.callee} receives ipcMain but registers no recognizable channel in ${owner.file}`);
}

export function extractMainChannels(read: ReadSource, file = 'main.ts'): MainInventory {
  const module = loadModule(read, file);
  const handle = new Map<string, string[]>(), send = new Map<string, string[]>();
  const binding = importedLocal(module, 'ipcMain', 'electron');
  const wrappers = new Map<string, Wrapper>();
  if (binding) {
    for (const index of occurrences(module, binding.local)) {
      if (index < binding.end) continue;
      const call = memberCall(module, index + binding.local.length);
      if (!call) {
        const registrar = registrarAround(module, index, binding.local);
        if (!registrar) fail(module, index, `${binding.local} is passed somewhere other than a registrar's options object`);
        registerRegistrar(module, index, registrar, handle, read);
        continue;
      }
      if (call.member === 'removeHandler') continue;
      if (call.member !== 'handle' && call.member !== 'handleOnce') fail(module, index, `${binding.local}.${call.member} is not part of the inventoried invoke/handle contract`);
      const argument = firstArgument(module, call.open);
      if (STRING.test(argument.text) || !new RegExp(`^${IDENT}$`).test(argument.text) || !enclosingWrapper(module, argument.text, index)) {
        add(handle, module, resolveChannel(module, argument.text, argument.index, read), index, `${binding.local}.${call.member}`);
        continue;
      }
      const wrapper = enclosingWrapper(module, argument.text, index)!;
      if (!wrappers.has(wrapper.name)) {
        wrappers.set(wrapper.name, wrapper);
        registerWrapper(module, wrapper, handle, read);
      }
    }
  }
  for (const match of module.code.matchAll(/\bwebContents\s*\.\s*send\s*\(/g)) {
    const argument = firstArgument(module, match.index + match[0].length - 1);
    add(send, module, resolveChannel(module, argument.text, argument.index, read), match.index, 'webContents.send');
  }
  return { handle, send };
}

/** Every mismatch between the preload and main inventories, each naming its channel; empty when they agree. */
export function compareInventories(preload: PreloadInventory, main: MainInventory): string[] {
  const problems: string[] = [];
  const where = (sites: ChannelSites, channel: string) => sites.get(channel)!.join(', ');
  for (const channel of [...preload.invoke.keys()].sort()) {
    if (!main.handle.has(channel)) problems.push(`unhandled channel ${channel}: invoked by the preload (${where(preload.invoke, channel)}) but no ipcMain.handle registers it`);
  }
  for (const channel of [...main.handle.keys()].sort()) {
    if (!preload.invoke.has(channel)) problems.push(`orphan channel ${channel}: handled by the main process (${where(main.handle, channel)}) but the preload never invokes it`);
    else if (main.handle.get(channel)!.length > 1) problems.push(`duplicate channel ${channel}: registered more than once (${where(main.handle, channel)}); Electron rejects a second handler`);
  }
  for (const channel of [...preload.listen.keys()].sort()) {
    if (!main.send.has(channel)) problems.push(`silent channel ${channel}: the preload listens (${where(preload.listen, channel)}) but the main process never sends it`);
  }
  for (const channel of [...main.send.keys()].sort()) {
    if (!preload.listen.has(channel)) problems.push(`unheard channel ${channel}: the main process sends it (${where(main.send, channel)}) but the preload never listens`);
  }
  for (const channel of [...preload.unlisten.keys()].sort()) {
    if (!preload.listen.has(channel)) problems.push(`stray unsubscribe ${channel}: the preload removes a listener (${where(preload.unlisten, channel)}) it never adds`);
  }
  return problems;
}
