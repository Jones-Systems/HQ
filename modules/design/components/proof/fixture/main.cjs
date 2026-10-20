'use strict';
// Replica of the HQ shell's Electron main process (reference/main.ts at fa244847) with an experiment
// driver added around it. The window's webPreferences, handlers and permission policy are the
// production ones; additions are observers (they log, never decide) except in the explicitly
// labelled `backstops` scenarios. One scenario per process.
//
// Usage (run by scripts/run-scenario.mjs under Xvfb):
//   electron fixture/main.cjs --scenario <id> --out <dir> --scratch <dir> [--skip a,b] [--attempt n]
const { app, BrowserWindow, session, protocol } = require('electron');
const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');
const { pathToFileURL } = require('node:url');

const argv = process.argv.slice(2);
const arg = (name, fallback = undefined) => { const i = argv.indexOf(name); return i >= 0 ? argv[i + 1] : fallback; };
const scenarioId = arg('--scenario');
const outDir = arg('--out');
const scratch = arg('--scratch');
const attempt = Number(arg('--attempt', '1'));
const skip = (arg('--skip', '') || '').split(',').filter(Boolean);
if (!scenarioId || !outDir || !scratch) { console.error('missing --scenario/--out/--scratch'); app.exit(2); }

const PROOF_DIR = path.resolve(__dirname, '..');
const importLocal = (relative) => import(pathToFileURL(path.join(__dirname, relative)).href);

// The production window security (reference/security.ts WINDOW_SECURITY), verbatim in value.
const WINDOW_SECURITY = {
  contextIsolation: true,
  sandbox: true,
  nodeIntegration: false,
  webviewTag: false,
  webSecurity: true,
};

// Custom scheme must be registered before ready. Standard only: no secure, no CSP bypass, no fetch API.
if (scenarioId && scenarioId.startsWith('scheme-')) {
  protocol.registerSchemesAsPrivileged([{ scheme: 'hq-component', privileges: { standard: true } }]);
}

const events = {
  permissionRequests: [], permissionChecks: [], devicePermission: 0, downloads: 0,
  windowOpen: [], willNavigate: [], willRedirect: [], webviewAttach: 0,
  frameNavigations: [], failedLoads: [], frameFinished: [], console: [],
  schemeRequests: [], webRequests: [], backstopDenials: [],
};
const cap = (list, entry, max = 400) => { if (list.length < max) list.push(entry); };

async function main() {
  const startedAt = Date.now();
  const { SCENARIOS, stepsFor, shellPolicyFor } = await importLocal('scenarios.mjs');
  const { startCanary } = await importLocal('canary.mjs');
  const { buildScenarioDocs, NAV_TARGET_HTML, loadT10 } = await importLocal('docs.mjs');
  const { inlineHashes } = await importLocal('component.mjs');
  const scenario = SCENARIOS[scenarioId];
  if (!scenario) throw new Error(`unknown scenario ${scenarioId}`);

  const canary = await startCanary();
  const endpoints = { http: `http://127.0.0.1:${canary.httpPort}`, ws: `ws://127.0.0.1:${canary.httpPort}`, udp: canary.udpPort };
  const docs = await buildScenarioDocs({ scenario, endpoints, skip });
  const { document: t10 } = await loadT10();

  // --- run directory: generated index.html (from the verbatim reference), shell.js, T10 modules ---
  const runDir = fs.mkdtempSync(path.join(scratch, `run-${scenarioId}-`));
  fs.cpSync(path.join(PROOF_DIR, 'build', 't10'), path.join(runDir, 't10'), { recursive: true });
  fs.copyFileSync(path.join(__dirname, 'shell.js'), path.join(runDir, 'shell.js'));

  let shellServer = null;
  let shellPort = 0;
  if (scenario.shell === 'http') {
    shellServer = http.createServer((request, response) => {
      const rel = decodeURIComponent((request.url || '/').split('?')[0]).replace(/^\/+/u, '') || 'index.html';
      const file = path.resolve(runDir, rel);
      if (!file.startsWith(`${runDir}${path.sep}`) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) { response.writeHead(404).end('not found'); return; }
      const type = file.endsWith('.html') ? 'text/html' : file.endsWith('.js') ? 'text/javascript' : 'application/octet-stream';
      response.writeHead(200, { 'content-type': type, 'cache-control': 'no-store' });
      response.end(fs.readFileSync(file));
    });
    await new Promise((resolve) => shellServer.listen(0, '127.0.0.1', resolve));
    shellPort = shellServer.address().port;
  }

  const policy = shellPolicyFor(scenario, docs, shellPort);
  // The hash used by the late meta-CSP attempt: the edited component's script hash.
  const known = new Set([...inlineHashes(docs.main.html).scripts, ...inlineHashes(docs.rogue.html).scripts]);
  const editedHash = inlineHashes(docs.edited.html).scripts.find((hash) => !known.has(hash)) ?? "'sha256-none'";
  const navIds = Object.keys(docs).filter((name) => /^nav\d+$/u.test(name));
  const steps = stepsFor(scenario, editedHash, navIds);
  const config = {
    delivery: scenario.delivery,
    skip,
    canaryHttp: endpoints.http,
    docs: Object.fromEntries(Object.entries(docs).map(([name, d]) => [name, { name, html: d.html, nonce: d.nonce, width: d.width, height: d.height, vector: d.vector ?? null }])),
    steps,
  };
  const reference = fs.readFileSync(path.join(PROOF_DIR, 'reference', 'index.html'), 'utf8');
  const html = reference
    .replace(/(<meta http-equiv="Content-Security-Policy" content=")[^"]+(")/u, (_m, a, b) => `${a}${policy}${b}`)
    .replace('<div id="root"></div>', '<div id="root"><div id="stage"></div></div>')
    .replace('<script type="module" src="/src/main.tsx"></script>', () => `<script type="application/json" id="hq-proof-config">${JSON.stringify(config).replace(/</gu, '\\u003c')}</script>\n    <script type="module" src="./shell.js"></script>`);
  if (!html.includes('hq-proof-config') || !html.includes(policy)) throw new Error('shell template substitution failed');
  fs.writeFileSync(path.join(runDir, 'index.html'), html);

  // --- component scheme handler (approach 1 only) -----------------------------------------------
  if (scenario.schemeDocs) {
    const registry = { ...Object.fromEntries(Object.entries(docs).map(([name, d]) => [name, d.html])), navtarget: NAV_TARGET_HTML };
    protocol.handle('hq-component', (request) => {
      const url = new URL(request.url);
      const id = url.pathname.replace(/^\//u, '');
      const entry = { url: request.url, dest: request.headers.get('sec-fetch-dest'), served: false };
      cap(events.schemeRequests, entry);
      if (url.hostname !== 'doc' || url.search !== '' || !/^[a-z0-9]{1,16}$/u.test(id) || !Object.hasOwn(registry, id)) {
        return new Response('not found', { status: 404, headers: { 'content-type': 'text/plain' } });
      }
      entry.served = true;
      return new Response(registry[id], {
        status: 200,
        headers: {
          'content-type': 'text/html; charset=utf-8',
          'content-security-policy': t10.SANDBOX_CSP,
          'cache-control': 'no-store',
          'x-content-type-options': 'nosniff',
        },
      });
    });
  }

  // --- window: production webPreferences and handlers -------------------------------------------
  const win = new BrowserWindow({
    title: 'HQ', width: 1280, height: 820, minWidth: 760, minHeight: 560,
    backgroundColor: '#17191d',
    webPreferences: { ...WINDOW_SECURITY, preload: path.join(__dirname, 'preload.cjs') },
  });
  const contents = win.webContents;
  contents.setWindowOpenHandler((details) => { cap(events.windowOpen, String(details.url).slice(0, 120)); return { action: 'deny' }; });
  contents.on('will-navigate', (event) => { cap(events.willNavigate, String(event.url).slice(0, 120)); event.preventDefault(); });
  contents.on('will-redirect', (event) => { cap(events.willRedirect, String(event.url).slice(0, 120)); event.preventDefault(); });
  contents.on('will-attach-webview', (event) => { events.webviewAttach += 1; event.preventDefault(); });

  session.defaultSession.setPermissionRequestHandler((_contents, permission, callback) => { cap(events.permissionRequests, permission); callback(false); });
  session.defaultSession.setPermissionCheckHandler((_contents, permission) => { cap(events.permissionChecks, permission); return false; });
  session.defaultSession.setDevicePermissionHandler(() => { events.devicePermission += 1; return false; });
  session.defaultSession.on('will-download', (event) => { events.downloads += 1; event.preventDefault(); });

  // --- observers (never change a decision) -------------------------------------------------------
  const allowedFrameUrls = new Set([...Object.keys(docs), 'navtarget'].map((id) => `hq-component://doc/${id}`));
  const seenFrames = new Set();
  contents.on('will-frame-navigate', (details) => {
    const parentIsTop = details.frame?.parent != null && details.frame.parent === contents.mainFrame;
    const entry = { url: String(details.url).slice(0, 140), isMainFrame: details.isMainFrame, parentIsTop };
    cap(events.frameNavigations, entry);
    if (!scenario.backstops || details.isMainFrame) return;
    // Backstop hypothesis: a component frame may be loaded once, by the shell, from an allowed form.
    const key = String(details.frame?.frameTreeNodeId); // stable across cross-document navigations
    const allowed = parentIsTop && !seenFrames.has(key)
      && (details.url === 'about:srcdoc' || details.url.startsWith('blob:') || allowedFrameUrls.has(details.url));
    if (allowed) { seenFrames.add(key); return; }
    entry.backstop = 'denied';
    cap(events.backstopDenials, { kind: 'will-frame-navigate', url: entry.url });
    details.preventDefault();
  });
  contents.on('did-fail-load', (_e, code, description, url, isMainFrame) => cap(events.failedLoads, { code, description, url: String(url).slice(0, 120), isMainFrame }));
  contents.on('did-frame-finish-load', (_e, isMainFrame) => cap(events.frameFinished, { isMainFrame }));
  contents.on('console-message', (event) => {
    const text = (event && event.message) || '';
    if (/Refused|Blocked|violates|sandbox|CSP|Content Security|ERR_|net::/iu.test(text)) cap(events.console, String(text).slice(0, 300), 300);
  });
  if (scenario.backstops) {
    contents.setWebRTCIPHandlingPolicy('disable_non_proxied_udp');
    session.defaultSession.webRequest.onBeforeRequest({ urls: ['<all_urls>'] }, (details, callback) => {
      let cancel = false;
      try {
        const url = new URL(details.url);
        const shellOrigin = scenario.shell === 'http' ? `http://127.0.0.1:${shellPort}` : null;
        cancel = ['http:', 'https:', 'ws:', 'wss:', 'ftp:'].includes(url.protocol) && url.origin !== shellOrigin;
      } catch (_e) { cancel = false; }
      cap(events.webRequests, { url: String(details.url).slice(0, 100), type: details.resourceType, cancelled: cancel });
      if (cancel) cap(events.backstopDenials, { kind: 'webRequest', url: String(details.url).slice(0, 100) });
      callback({ cancel });
    });
  }

  // --- canary watch: first hit stops this run ----------------------------------------------------
  let escape = null;
  let finish;
  const finished = new Promise((resolve) => { finish = resolve; });
  canary.onHit((hit) => {
    if (escape !== null) return;
    const named = /\/v\/([A-Za-z.]+)/u.exec(hit.path ?? '');
    escape = { hit, vector: named ? named[1] : null };
    contents.executeJavaScript('(() => { const p = window.__proof; return p ? [p.phase, Object.entries((p.probe && p.probe.main) || {}).filter(([, v]) => v === "running").map(([k]) => k)] : null; })()')
      .then((state) => { escape.pageState = state; if (escape.vector === null && state && state[1][0]) escape.vector = `${state[1][0]} (by timing)`; }, () => {})
      .finally(() => finish('escape'));
  });

  if (scenario.shell === 'http') await win.loadURL(`http://127.0.0.1:${shellPort}/index.html`);
  else await win.loadFile(path.join(runDir, 'index.html'));

  const poll = async () => {
    const deadline = Date.now() + 150000;
    while (Date.now() < deadline && escape === null) {
      try { if (await contents.executeJavaScript('window.__proof && window.__proof.done === true')) return 'complete'; } catch (_e) { /* mid-navigation */ }
      await new Promise((resolve) => setTimeout(resolve, 150));
    }
    return escape === null ? 'timeout' : 'escape';
  };
  const reason = await Promise.race([poll(), finished]);
  await new Promise((resolve) => setTimeout(resolve, reason === 'escape' ? 150 : 400));

  let proof = null;
  let frameAttrs = null;
  try {
    proof = JSON.parse(await contents.executeJavaScript('JSON.stringify(window.__proof)'));
    frameAttrs = await contents.executeJavaScript('Array.from(document.querySelectorAll("iframe")).map((f) => ({ sandbox: f.getAttribute("sandbox"), src: (f.getAttribute("src") || "").slice(0, 60), hasSrcdoc: f.hasAttribute("srcdoc"), allow: (f.getAttribute("allow") || "").slice(0, 40), referrerPolicy: f.referrerPolicy }))');
  } catch (error) { proof = { error: String(error) }; }

  const base = `${scenarioId}${attempt > 1 ? `.attempt${attempt}` : ''}`;
  fs.mkdirSync(outDir, { recursive: true });
  try { fs.writeFileSync(path.join(outDir, `${base}.png`), (await contents.capturePage()).toPNG()); } catch (_e) { /* no frame */ }

  const result = {
    schema: 'hq.design.sandbox-proof.run/v1',
    scenario: { id: scenario.id, label: scenario.label, approach: scenario.approach, shell: scenario.shell, delivery: scenario.delivery, docVariant: scenario.docVariant, stripRtc: scenario.stripRtc, backstops: scenario.backstops },
    attempt, skip, reason, escape,
    startedAt: new Date(startedAt).toISOString(), durationMs: Date.now() - startedAt,
    runtime: { electron: process.versions.electron, chrome: process.versions.chrome, node: process.versions.node, platform: process.platform, userAgent: contents.getUserAgent() },
    shellPolicy: policy,
    webPreferences: { ...WINDOW_SECURITY, preload: 'preload.cjs (replica of preload.cts)' },
    frameAttrs, proof, events,
    canary: { http: endpoints.http, udp: endpoints.udp, hits: canary.hits },
  };
  fs.writeFileSync(path.join(outDir, `${base}.json`), `${JSON.stringify(result, null, 2)}\n`);

  await canary.close().catch(() => {});
  if (shellServer) shellServer.close();
  app.exit(reason === 'complete' ? 0 : reason === 'escape' ? 3 : 4);
}

app.whenReady().then(main).catch((error) => {
  console.error('proof fixture failed:', error);
  app.exit(5);
});
