import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { compareInventories, extractMainChannels, extractPreloadChannels, IpcInventoryError, type ReadSource } from '../test-support/ipc-inventory';
import { CHANNELS } from './services';
import { UPDATE_COMMAND, UPDATE_STATUS } from './update-bridge';

/**
 * The preload's `ipcRenderer.invoke` channels and the main process's `ipcMain.handle` registrations (direct, through
 * the `handleDomain` wrapper, or through the update bridge registrar) must be the same set, as must the push
 * channels the main process sends and the preload listens on. A drift either way is a renderer call that can only
 * reject at run time, or a privileged handler nothing reaches.
 */

const electron = fileURLToPath(new URL('.', import.meta.url));
const real: ReadSource = (path) => readFileSync(join(electron, path), 'utf8');

/** The real sources with one file edited. Fails if the edit no longer applies, so a negative case cannot pass vacuously. */
function edited(file: string, edit: (source: string) => string): ReadSource {
  const original = real(file), changed = edit(original);
  if (changed === original) throw new Error(`the edit to ${file} no longer applies`);
  return (path) => (path === file ? changed : real(path));
}

function problems(read: ReadSource): string[] {
  return compareInventories(extractPreloadChannels(read), extractMainChannels(read));
}

describe('HQ desktop IPC channel inventory', () => {
  it('matches every preload invoke with exactly one main-process handler, and every push channel both ways', () => {
    const preload = extractPreloadChannels(real), main = extractMainChannels(real);
    expect(compareInventories(preload, main)).toEqual([]);
    const invoked = [...preload.invoke.keys()].sort();
    expect([...main.handle.keys()].sort()).toEqual(invoked);
    expect([...main.send.keys()].sort()).toEqual([...preload.listen.keys()].sort());
    // The static resolution agrees with the runtime constants, and every registration form contributed.
    expect(invoked).toEqual(expect.arrayContaining([...Object.values(CHANNELS), UPDATE_COMMAND]));
    expect(main.send.has(UPDATE_STATUS)).toBe(true);
    const forms = [...main.handle.values()].flat();
    expect(forms.some((site) => site.startsWith('main.ts:') && site.endsWith(' handleDomain()'))).toBe(true);
    expect(forms.some((site) => site.startsWith('update-bridge.ts:') && site.includes('registerUpdateBridge() via ipc.handle'))).toBe(true);
    expect(invoked.length).toBeGreaterThanOrEqual(10);
  });

  it('names a channel the preload invokes but the main process no longer handles', () => {
    const read = edited('main.ts', (source) => source.replace(/^\s*handleDomain\(CHANNELS\.social,.*\n/m, ''));
    expect(problems(read)).toEqual([expect.stringMatching(/^unhandled channel hq:svc:social: invoked by the preload \(preload\.cts:\d+ invoke\)/)]);
  });

  it('names an orphan handler the preload no longer invokes', () => {
    const read = edited('preload.cts', (source) => source.replace(/^\s*wikiAdmin:.*\n/m, ''));
    expect(problems(read)).toEqual([expect.stringMatching(/^orphan channel hq:svc:wiki-admin: handled by the main process \(main\.ts:\d+ handleDomain\(\)\)/)]);
  });

  it('names both sides of a misspelled channel', () => {
    const read = edited('preload.cts', (source) => source.replace("ipcRenderer.invoke('hq:svc:work-local'", "ipcRenderer.invoke('hq:svc:worklocal'"));
    expect(problems(read)).toEqual([
      expect.stringMatching(/^unhandled channel hq:svc:worklocal:/),
      expect.stringMatching(/^orphan channel hq:svc:work-local:/),
    ]);
  });

  it('names a registrar-registered channel that goes missing, and a duplicate registration', () => {
    const missing = edited('update-bridge.ts', (source) => source.replace("UPDATE_COMMAND = 'hq:updates:command'", "UPDATE_COMMAND = 'hq:updates:commands'"));
    expect(problems(missing)).toEqual([expect.stringMatching(/^unhandled channel hq:updates:command:/), expect.stringMatching(/^orphan channel hq:updates:commands:/)]);
    const twice = edited('main.ts', (source) => source.replace(/^(\s*handleDomain\(CHANNELS\.work,.*\n)/m, '$1$1'));
    expect(problems(twice)).toEqual([expect.stringMatching(/^duplicate channel hq:svc:work: registered more than once \(main\.ts:\d+ handleDomain\(\), main\.ts:\d+ handleDomain\(\)\)/)]);
  });

  it('names push channels that are sent but not heard, or heard but never sent', () => {
    const read = edited('main.ts', (source) => source.replace('webContents.send(UPDATE_STATUS,', "webContents.send('hq:updates:progress',"));
    expect(problems(read)).toEqual([
      expect.stringMatching(/^silent channel hq:updates:status: the preload listens/),
      expect.stringMatching(/^unheard channel hq:updates:progress: the main process sends it/),
    ]);
  });

  it('ignores IPC text in comments and strings', () => {
    const read = edited('main.ts', (source) => source.replace(/^(\s*handleDomain\(CHANNELS\.social,)/m, "  // ipcMain.handle('hq:ghost', () => null);\n  const note = \"ipcMain.handle('hq:ghost')\"; void note;\n$1"));
    expect(problems(read)).toEqual([]);
  });

  it('fails loudly on registrations it cannot resolve instead of dropping them', () => {
    const cases: [file: string, edit: (source: string) => string, message: RegExp][] = [
      ['main.ts', (s) => s.replace(/^(\s*handleDomain\(CHANNELS\.social,)/m, '  ipcMain.handle(dynamicChannel, () => null);\n$1'), /^main\.ts:\d+: cannot find const "dynamicChannel"/],
      ['main.ts', (s) => s.replace(/^(\s*handleDomain\(CHANNELS\.social,)/m, "  ipcMain.handle(`hq:${name}`, () => null);\n$1"), /^main\.ts:\d+: cannot resolve channel expression "`hq:\$\{name\}`"/],
      ['main.ts', (s) => s.replace('handleDomain(CHANNELS.social,', 'handleDomain(CHANNELS.ghost,'), /^main\.ts:\d+: "CHANNELS" in services\.ts has no string property "ghost"/],
      ['main.ts', (s) => s.replace(/^(\s*handleDomain\(CHANNELS\.social,)/m, '  const register = handleDomain; void register;\n$1'), /^main\.ts:\d+: IPC wrapper handleDomain is referenced other than by a direct call/],
      ['main.ts', (s) => s.replace(/^(\s*handleDomain\(CHANNELS\.social,)/m, "  ipcMain.on('hq:svc:sync', () => null);\n$1"), /^main\.ts:\d+: ipcMain\.on is not part of the inventoried invoke\/handle contract/],
      ['main.ts', (s) => s.replace(/^(\s*handleDomain\(CHANNELS\.social,)/m, '  keep(ipcMain);\n$1'), /^main\.ts:\d+: ipcMain is passed somewhere other than a registrar's options object/],
      ['main.ts', (s) => s.replace("handleDomain('hq:svc:preview',", "handleDomain('svc:preview',"), /^main\.ts:\d+: IPC channel "svc:preview" is outside the hq: namespace/],
      ['update-bridge.ts', (s) => s.replace('options.ipc.handle(UPDATE_COMMAND,', "options.ipc.handle(UPDATE_COMMAND + '',"), /^update-bridge\.ts:\d+: cannot resolve channel expression "UPDATE_COMMAND \+ ''"/],
      ['update-bridge.ts', (s) => s.replace('options.ipc.handle(UPDATE_COMMAND,', 'options.ipc.listen(UPDATE_COMMAND,'), /^update-bridge\.ts:\d+: registrar uses ipc\.listen/],
      ['preload.cts', (s) => s.replace("contextBridge.exposeInMainWorld('hqUpdates', updates);", "contextBridge.exposeInMainWorld('hqUpdates', updates);\ncontextBridge.exposeInMainWorld('ipc', ipcRenderer);"), /^preload\.cts:\d+: ipcRenderer is used other than as a direct method call/],
      ['preload.cts', (s) => s.replace("ipcRenderer.invoke('hq:svc:social'", "ipcRenderer.send('hq:svc:social'"), /^preload\.cts:\d+: ipcRenderer\.send is not part of the inventoried invoke\/handle contract/],
    ];
    for (const [file, edit, message] of cases) {
      const read = edited(file, edit);
      let thrown: unknown;
      try { problems(read); } catch (error) { thrown = error; }
      expect(thrown, String(message)).toBeInstanceOf(IpcInventoryError);
      expect((thrown as Error).message).toMatch(message);
    }
  });
});

it('hands the address a Work or Social call was made for on to the code that refuses another one', () => {
  // `binding` is optional there, for callers that have none, so dropping it here would go unnoticed otherwise.
  const main = real('main.ts');
  for (const call of ['services.social(route, params, binding)', 'services.work(route, params, binding)', 'exportWork(params, binding)']) expect(main).toContain(call);
  expect(main.match(/\b(?:services\.social|services\.work|exportWork)\(/gu)).toHaveLength(3);
});
