// The replica must reproduce the shell at fa244847 exactly where it claims to. These checks keep the
// verbatim reference copies honest (against the git object when it is available) and keep the
// fixture's window security, handlers and preload port aligned with them.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { productionShellCsp, parseCsp } from '../fixture/csp.mjs';

const REF = 'fa244847e1c1de64637674f25cacf90229a71226';
const proof = (path) => fileURLToPath(new URL(`../${path}`, import.meta.url));
const read = (path) => readFileSync(proof(path), 'utf8');
const OBJECTS = {
  'reference/index.html': 'apps/desktop/index.html',
  'reference/main.ts': 'apps/desktop/electron/main.ts',
  'reference/security.ts': 'apps/desktop/electron/security.ts',
  'reference/preload.cts': 'apps/desktop/electron/preload.cts',
  'reference/vite.config.ts': 'apps/desktop/vite.config.ts',
};

test('reference copies equal the git objects at fa244847 (when the object is present)', (t) => {
  let present = true;
  try { execFileSync('git', ['cat-file', '-e', `${REF}^{commit}`], { stdio: 'ignore' }); } catch { present = false; }
  if (!present) { t.skip(`commit ${REF} is not in this clone`); return; }
  for (const [local, upstream] of Object.entries(OBJECTS)) {
    const wanted = execFileSync('git', ['rev-parse', `${REF}:${upstream}`], { encoding: 'utf8' }).trim();
    const got = execFileSync('git', ['hash-object', proof(local)], { encoding: 'utf8' }).trim();
    assert.equal(got, wanted, `${local} differs from ${upstream}@${REF}`);
  }
});

test('production shell CSP is the exact reference policy', () => {
  assert.equal(productionShellCsp(),
    "default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self' data:; font-src 'self'; connect-src 'none'; object-src 'none'; base-uri 'none'; form-action 'none'; frame-src 'none'");
  const csp = parseCsp(productionShellCsp());
  assert.deepEqual(csp.get('frame-src'), ["'none'"]);
  assert.deepEqual(csp.get('connect-src'), ["'none'"]);
});

test('window security values equal reference/security.ts WINDOW_SECURITY', () => {
  const reference = /WINDOW_SECURITY = \{([\s\S]*?)\} as const/u.exec(read('reference/security.ts'))[1];
  const wanted = Object.fromEntries([...reference.matchAll(/(\w+):\s*(true|false)/gu)].map((m) => [m[1], m[2] === 'true']));
  const fixture = /const WINDOW_SECURITY = \{([\s\S]*?)\};/u.exec(read('fixture/main.cjs'))[1];
  const got = Object.fromEntries([...fixture.matchAll(/(\w+):\s*(true|false)/gu)].map((m) => [m[1], m[2] === 'true']));
  assert.deepEqual(got, wanted);
  assert.deepEqual(wanted, { contextIsolation: true, sandbox: true, nodeIntegration: false, webviewTag: false, webSecurity: true });
});

test('fixture window keeps the production handlers and permission policy', () => {
  const ref = read('reference/main.ts');
  const fx = read('fixture/main.cjs');
  assert.match(ref, /setWindowOpenHandler\(\(\) => \(\{ action: 'deny' \}\)\)/u);
  assert.match(fx, /setWindowOpenHandler\([^)]*\) => \{[^}]*action: 'deny'/u);
  for (const event of ['will-navigate', 'will-redirect', 'will-attach-webview']) {
    assert.ok(ref.includes(`'${event}'`) && fx.includes(`'${event}'`), event);
  }
  assert.match(fx, /\.\.\.WINDOW_SECURITY, preload:/u);
  assert.match(fx, /setPermissionRequestHandler\([^)]*\) => \{[^}]*callback\(false\)/u);
  assert.match(fx, /setPermissionCheckHandler\([^)]*\) => \{[^}]*return false/u);
  assert.match(fx, /setDevicePermissionHandler\([^)]*\) => \{[^}]*return false/u);
  assert.match(fx, /'will-download'/u);
  assert.match(fx, /event\.preventDefault\(\)/u);
});

test('replica preload exposes exactly the production port surface', () => {
  const ref = read('reference/preload.cts');
  const fx = read('fixture/preload.cjs');
  for (const text of [ref, fx]) {
    assert.match(text, /exposeInMainWorld\('hqDesktop', desktop\)/u);
    assert.match(text, /platform: 'desktop'/u);
    assert.match(text, /versions: Object\.freeze\(\{ electron: process\.versions\.electron \?\? null \}\)/u);
  }
  assert.equal((fx.match(/exposeInMainWorld/gu) ?? []).length, 1);
  assert.ok(!/ipcRenderer|ipcMain/u.test(fx), 'the replica adds no IPC to the preload');
});

test('the development transformation is the reference one', () => {
  const vite = read('reference/vite.config.ts');
  assert.ok(vite.includes(`html.replace("style-src 'self'", "style-src 'self' 'unsafe-inline'")`));
  assert.ok(vite.includes(`.replace("connect-src 'none'", "connect-src 'self' ws://127.0.0.1:5173")`));
});
