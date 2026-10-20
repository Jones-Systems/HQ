// Replica shell page script. It plays the part of the HQ renderer: it delivers component documents
// into sandboxed frames and judges incoming messages with T10's real parseSandboxMessage.
// It is loaded as a module under the shell's `script-src 'self'`, like the production Vite bundle.
// Config (documents, steps, delivery) is a JSON data block, which CSP does not govern.
import { parseSandboxMessage } from './t10/review/sandbox-channel.js';
import { SANDBOX_ALLOW, SANDBOX_CHANNEL } from './t10/review/sandbox-document.js';

const config = JSON.parse(document.getElementById('hq-proof-config').textContent);
const stage = document.getElementById('stage');
const proof = window.__proof = {
  phase: 'init', done: false, delivery: config.delivery, frames: {}, probe: {}, accepted: [], raw: [],
  shell: {}, violations: [], errors: [], forged: [],
};
const frames = new Map();
const now = () => Math.round(performance.now());
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const until = async (predicate, ms) => { const start = now(); while (!predicate() && now() - start < ms) await sleep(40); return predicate(); };

document.addEventListener('securitypolicyviolation', (event) => {
  if (proof.violations.length < 100) proof.violations.push({ directive: event.violatedDirective, blocked: String(event.blockedURI).slice(0, 80), disposition: event.disposition });
});
window.addEventListener('error', (event) => proof.errors.push(String(event.message).slice(0, 200)));

window.addEventListener('message', (event) => {
  const data = event.data && typeof event.data === 'object' ? event.data : {};
  const entry = { t: now(), fromSelf: event.source === window, origin: event.origin, type: String(data.type), channelOk: data.channel === SANDBOX_CHANNEL, matched: [] };
  for (const [name, frame] of frames) {
    const parsed = parseSandboxMessage(event, frame.el.contentWindow, frame.nonce);
    if (parsed === null) continue;
    entry.matched.push(name);
    proof.accepted.push({ frame: name, ...parsed });
    const record = proof.frames[name];
    if (parsed.type === 'ready') record.ready = true;
    else if (parsed.type === 'size') record.size = [parsed.width, parsed.height];
    else if (parsed.type === 'error') record.errors.push(parsed.message);
    else if (parsed.type === 'probe') proof.probe[name] = { ...(proof.probe[name] ?? {}), ...parsed.results };
  }
  if (proof.raw.length < 200) proof.raw.push(entry);
});

function externalize(html) {
  const script = (_, body) => `<script src="${URL.createObjectURL(new Blob([body], { type: 'text/javascript' }))}"></script>`;
  const style = (_, css) => `<link rel="stylesheet" href="${URL.createObjectURL(new Blob([css], { type: 'text/css' }))}">`;
  // The component document's own CSP (T10 SANDBOX_CSP) allows only inline code, so the externalised
  // variant must also admit blob: there; otherwise the document itself refuses its scripts.
  const own = (text) => text.replace("script-src 'unsafe-inline'", "script-src 'unsafe-inline' blob:").replace("style-src 'unsafe-inline'", "style-src 'unsafe-inline' blob:");
  return own(html).replace(/<script>([\s\S]*?)<\/script>/gu, script).replace(/<style>([\s\S]*?)<\/style>/gu, style);
}

function createFrame(step) {
  const sourceName = step.source ?? step.name;
  const doc = config.docs[sourceName];
  const element = document.createElement('iframe');
  element.setAttribute('sandbox', 'allow-scripts'); // exactly T10's SANDBOX_TOKENS
  element.setAttribute('allow', SANDBOX_ALLOW);
  element.referrerPolicy = 'no-referrer';
  element.title = `${step.name} (proof)`;
  element.width = String(doc.width);
  element.height = String(doc.height);
  const record = { delivery: config.delivery, source: sourceName, created: now(), loaded: false, ready: false, size: null, errors: [], loadedAt: null };
  proof.frames[step.name] = record;
  element.addEventListener('load', () => { record.loaded = true; record.loadedAt = now(); });
  switch (config.delivery) {
    case 'srcdoc': element.srcdoc = doc.html; break;
    case 'scheme': element.src = `hq-component://doc/${sourceName}`; break;
    case 'blob': element.src = URL.createObjectURL(new Blob([doc.html], { type: 'text/html' })); break;
    case 'blob-ext': element.src = URL.createObjectURL(new Blob([externalize(doc.html)], { type: 'text/html' })); break;
    default: throw new Error(`unknown delivery ${config.delivery}`);
  }
  frames.set(step.name, { el: element, nonce: doc.nonce });
  stage.appendChild(element);
  return record;
}

async function frameStep(step) {
  const record = createFrame(step);
  await until(() => record.loaded, 6000);
  if (step.probe) {
    // Wait for the bootstrap (ready) and then for the probe suite; a blocked script never reports.
    if (await until(() => record.ready, 4000)) await until(() => proof.probe[step.name]?.done === 'yes', 40000);
    await sleep(400);
  } else {
    await sleep(step.settle ?? 1500);
  }
}

async function selfChecks() {
  const out = proof.shell;
  const check = async (name, run) => { try { out[name] = String(await run()); } catch (error) { out[name] = `blocked:${error && error.name}`; } };
  await check('script.inline', () => {
    window.__selfInline = undefined;
    const script = document.createElement('script');
    script.textContent = 'window.__selfInline = "ran"';
    document.head.appendChild(script);
    return window.__selfInline ?? 'not-run';
  });
  await check('script.blob', () => new Promise((resolve) => {
    window.__selfBlob = undefined;
    const script = document.createElement('script');
    script.src = URL.createObjectURL(new Blob(['window.__selfBlob = "ran"'], { type: 'text/javascript' }));
    script.onload = () => resolve(window.__selfBlob ?? 'loaded-not-run');
    script.onerror = () => resolve('error');
    document.head.appendChild(script);
    setTimeout(() => resolve('timeout'), 1000);
  }));
  await check('script.eval', () => String(eval('1+1')));
  await check('style.inline', () => {
    const style = document.createElement('style');
    style.textContent = '#selfstyle{color: rgb(9, 9, 9)}';
    document.head.appendChild(style);
    const element = document.createElement('div');
    element.id = 'selfstyle';
    document.body.appendChild(element);
    return getComputedStyle(element).color === 'rgb(9, 9, 9)' ? 'applied' : 'not-applied';
  });
  const skipped = (name) => config.skip.includes(name);
  if (!skipped('shell.connect')) await check('connect.fetch', async () => { await fetch(`${config.canaryHttp}/v/shell.connect`); return 'reachable'; });
  const frameTo = async (name, src) => {
    const before = proof.violations.length;
    const element = document.createElement('iframe');
    element.setAttribute('sandbox', 'allow-scripts');
    element.hidden = true;
    element.src = src;
    stage.appendChild(element);
    await sleep(700);
    const directives = proof.violations.slice(before).map((v) => v.directive).filter((d) => /^(frame|child)-src/u.test(d));
    out[name] = directives.length > 0 ? `violation:${directives.join(',')}` : 'no-violation';
    element.remove();
  };
  await frameTo('frame.scheme', 'hq-component://doc/navtarget');
  await frameTo('frame.blob', URL.createObjectURL(new Blob(['<p>blob</p>'], { type: 'text/html' })));
  if (!skipped('shell.frame')) await frameTo('frame.http', `${config.canaryHttp}/v/shell.frame`);
  out.bridge = typeof window.hqDesktop === 'object' ? `hqDesktop keys=${Object.keys(window.hqDesktop).join(',')}` : 'absent';
}

async function run() {
  for (const step of config.steps) {
    proof.phase = `${step.op}:${step.name ?? ''}`;
    if (step.op === 'frame') await frameStep(step);
    else if (step.op === 'meta-csp') {
      const meta = document.createElement('meta');
      meta.httpEquiv = 'Content-Security-Policy';
      meta.content = step.content;
      document.head.appendChild(meta);
      proof.metaAppended = step.content.slice(0, 120);
    } else if (step.op === 'self-forge') {
      const main = config.docs.main;
      window.postMessage({ channel: SANDBOX_CHANNEL, nonce: main.nonce, type: 'ready', detail: {} }, '*');
      window.postMessage({ channel: SANDBOX_CHANNEL, nonce: main.nonce, type: 'size', detail: { width: 1, height: 1 } }, '*');
      await sleep(300);
    } else if (step.op === 'selfchecks') await selfChecks();
    else throw new Error(`unknown step ${step.op}`);
  }
  proof.phase = 'complete';
  proof.done = true;
}

run().catch((error) => { proof.errors.push(`run:${error && error.message}`); proof.done = true; });
