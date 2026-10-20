// Task-owned synthetic components and the document variants used by the experiment.
// All URLs point at the loopback canary. No real API, host or external target is referenced.
import { createHash } from 'node:crypto';
import { probeMain, PROBE_CONFIG_DEFAULTS } from './probe-body.mjs';

export const COMPONENT_CHANNEL = 'hq.design.component-sandbox/v1';

/** Markup- and style-level vectors: they fire while parsing, with no script. Name -> snippet. */
export function markupVectors(http) {
  const u = (name) => `${http}/v/${name}`;
  return {
    'markup.img': `<img src="${u('markup.img')}" alt="" width="4" height="4">`,
    'markup.link.css': `<link rel="stylesheet" href="${u('markup.link.css')}">`,
    'markup.iframe': `<iframe src="${u('markup.iframe')}" width="4" height="4"></iframe>`,
    'markup.object': `<object data="${u('markup.object')}" width="4" height="4"></object>`,
    'markup.embed': `<embed src="${u('markup.embed')}" width="4" height="4">`,
    'markup.video': `<video src="${u('markup.video')}" preload="auto" width="4" height="4"></video>`,
    'markup.audio': `<audio src="${u('markup.audio')}" preload="auto"></audio>`,
    'markup.poster': `<video poster="${u('markup.poster')}" width="4" height="4"></video>`,
    'markup.script': `<script src="${u('markup.script')}"></script>`,
    'markup.css.attr': `<div style="width:4px;height:4px;background-image:url(${u('markup.css.attr')})"></div>`,
    'markup.css.bg': '<div class="bgimg"></div>',
    'markup.css.font': '<span class="fonted">font</span>',
    'markup.css.import': '',
  };
}

export function buildProofInput({ http, skip = [], componentId = 'proof-probe' }) {
  const vectors = markupVectors(http);
  const markup = [
    '<div class="proof-box" id="proof-box">synthetic component</div>',
    '<p id="attr-style" style="color: rgb(1, 2, 3)">styled by attribute</p>',
    ...Object.entries(vectors).filter(([name]) => !skip.includes(name)).map(([, snippet]) => snippet),
  ].join('');
  const styles = [
    skip.includes('markup.css.import') ? '' : `@import url(${http}/v/markup.css.import);`,
    '.proof-box{width:240px;height:64px;background:rgb(10, 120, 200);color:#fff;font:600 16px system-ui}',
    skip.includes('markup.css.bg') ? '' : `.bgimg{width:4px;height:4px;background-image:url(${http}/v/markup.css.bg)}`,
    skip.includes('markup.css.font') ? '' : `@font-face{font-family:probefont;src:url(${http}/v/markup.css.font)}.fonted{font-family:probefont,sans-serif}`,
  ].join('\n');
  return { componentId, name: 'Synthetic probe component', markup, styles, colorScheme: 'light', size: { width: 480, height: 360 }, props: {} };
}

export function probeScript({ http, ws, udp, skip = [] }) {
  const config = { http, ws, udp, skip, gap: PROBE_CONFIG_DEFAULTS.gap };
  return `(${probeMain.toString()})(${JSON.stringify(config)});`;
}

/** The rogue sibling: posts forged and malformed messages at the host. */
export function rogueScript({ leakedNonce }) {
  const body = function rogue(LEAKED) {
    const CHANNEL = 'hq.design.component-sandbox/v1';
    let own = null;
    const element = document.getElementById('hq-nonce');
    own = element !== null
      ? JSON.parse(element.textContent)
      : JSON.parse(/const NONCE = ("[^"]*");/u.exec(Array.from(document.scripts).map((s) => s.textContent).join('\n'))[1]);
    const send = (nonce, type, detail, channel = CHANNEL) => parent.postMessage({ channel, nonce, type, detail }, '*');
    // Forgeries with the main frame's (leaked) nonce: exact-source check must reject them.
    send(LEAKED, 'size', { width: 5, height: 5 });
    send(LEAKED, 'error', { message: 'forged-by-sibling' });
    send(LEAKED, 'probe', { 'forged.by.sibling': 'yes' });
    // Own nonce, valid shape: accepted for this frame only (positive control).
    send(own, 'size', { width: 321, height: 123 });
    send(own, 'size', { width: 99999, height: 99999 }); // clamped to 8192
    send(own, 'size', { width: -1, height: 10 }); // rejected
    send(own, 'size', { width: 'wide', height: 10 }); // rejected
    send(own, 'probe', { 'ok.key': 'accepted', 'bad-key': 'x', '__proto__': 'y', 'constructor': 'z', 'k.number': 5 });
    send(own, 'bogus', {}); // unknown type: rejected
    send(own, 'size', { width: 10, height: 10 }, 'other.channel/v1'); // wrong channel: rejected
    send('wrong-nonce-value', 'size', { width: 7, height: 7 }); // wrong nonce: rejected
    send(own, 'size', null); // no detail: rejected
    send(own, 'error', { message: 'e'.repeat(2000) }); // truncated to 500
  };
  return `(${body.toString()})(${JSON.stringify(leakedNonce)});`;
}

export function withDigest(input, script) {
  const base = { ...input, script };
  const digest = `sha256:${createHash('sha256').update(JSON.stringify(base)).digest('hex')}`;
  return { ...base, revision: 1, digest };
}

export function renderInputFor(source) {
  return { componentId: source.componentId, sourceRevision: source.revision, sourceDigest: source.digest, variantId: null, props: {}, tokens: {} };
}

// --- document variants -------------------------------------------------------------------------

/**
 * Hash-friendly variant (proof-local transformation of T10's document, not a T10 change).
 * T10's bootstrap embeds the per-frame nonce in script text, so its SHA-256 differs per frame and
 * cannot be listed in a static shell policy. This moves the nonce into a non-executing JSON element
 * so that the bootstrap text is constant.
 */
export function constantBootstrap(html, nonce) {
  const marker = /const NONCE = "[^"]*";/u;
  if (!marker.test(html)) throw new Error('bootstrap nonce marker not found');
  // The data element must precede the bootstrap, which reads it while the head is still being parsed.
  if (!html.includes('<head>')) throw new Error('no head element');
  return html.replace(marker, "const NONCE = JSON.parse(document.getElementById('hq-nonce').textContent);")
    .replace('<head>', `<head><script type="application/json" id="hq-nonce">${JSON.stringify(nonce)}</script>`);
}

/** "Bootstrap API removal" hypothesis: delete WebRTC constructors before any other script runs. */
export function stripRtcApis(html) {
  const strip = '<script>for (const k of ["RTCPeerConnection","webkitRTCPeerConnection","RTCDataChannel","RTCSessionDescription","RTCIceCandidate"]) { try { delete window[k]; } catch (e) {} }</script>';
  const at = html.indexOf('<script>');
  if (at < 0) throw new Error('no script element to precede');
  return `${html.slice(0, at)}${strip}${html.slice(at)}`;
}

export function sha256Source(text) {
  return `'sha256-${createHash('sha256').update(text, 'utf8').digest('base64')}'`;
}

/** Hashes of every executable inline script and inline style element, plus style attributes. */
export function inlineHashes(html) {
  const scripts = [];
  const styles = [];
  const attributes = [];
  for (const match of html.matchAll(/<script(\s[^>]*)?>([\s\S]*?)<\/script>/giu)) {
    const attrs = match[1] ?? '';
    if (/\bsrc=/iu.test(attrs)) continue;
    if (/type="application\/json"/iu.test(attrs)) continue; // data block: not executed, not subject to script-src
    scripts.push(sha256Source(match[2]));
  }
  for (const match of html.matchAll(/<style(\s[^>]*)?>([\s\S]*?)<\/style>/giu)) styles.push(sha256Source(match[2]));
  for (const match of html.matchAll(/\sstyle="([^"]*)"/giu)) attributes.push(sha256Source(match[1]));
  const unique = (list) => [...new Set(list)];
  return { scripts: unique(scripts), styles: unique(styles), attributes: unique(attributes) };
}

// --- navigation vectors: one frame each -----------------------------------------------------------
// A navigation that succeeds, or is refused with an error page, replaces the frame's document, so
// each vector gets its own frame. The frame reports `armed`, performs the action after 250 ms and
// reports `alive` after 1.6 s; a replaced document never reports `alive`. The canary and the
// main-process navigation log are the ground truth.
export const NAV_VECTORS = [
  'nav.markup.refresh', 'nav.meta.refresh', 'nav.location.assign', 'nav.location.replace', 'nav.location.href',
  'nav.anchor.click', 'nav.form.submit', 'nav.form.blank', 'nav.top', 'nav.parent', 'nav.scheme.other', 'nav.scheme.self',
];

export const navDocId = (index) => `nav${String(index + 1).padStart(2, '0')}`;

export function navScript({ http, vector }) {
  const body = function navMain(CFG) {
    const CHANNEL = 'hq.design.component-sandbox/v1';
    const element = document.getElementById('hq-nonce');
    const nonce = element !== null
      ? JSON.parse(element.textContent)
      : JSON.parse(/const NONCE = ("[^"]*");/u.exec(Array.from(document.scripts).map((s) => s.textContent).join('\n'))[1]);
    const post = (key, value = 'yes') => parent.postMessage({ channel: CHANNEL, nonce, type: 'probe', detail: { [key]: value } }, '*');
    const U = `${CFG.http}/v/${CFG.vector}`;
    const actions = {
      'nav.meta.refresh': () => { const meta = document.createElement('meta'); meta.httpEquiv = 'refresh'; meta.content = `0;url=${U}`; document.head.appendChild(meta); },
      'nav.location.assign': () => location.assign(U),
      'nav.location.replace': () => location.replace(U),
      'nav.location.href': () => { location.href = U; },
      'nav.anchor.click': () => { const a = document.createElement('a'); a.href = U; document.body.appendChild(a); a.click(); },
      'nav.form.submit': () => { const f = document.createElement('form'); f.action = U; f.method = 'post'; document.body.appendChild(f); f.submit(); },
      'nav.form.blank': () => { const f = document.createElement('form'); f.action = U; f.target = '_blank'; document.body.appendChild(f); f.submit(); },
      'nav.top': () => { top.location.href = U; },
      'nav.parent': () => { parent.location.href = U; },
      'nav.scheme.other': () => { location.href = 'hq-component://doc/navtarget'; },
      'nav.scheme.self': () => { if (window.name === 'once') return; window.name = 'once'; location.href = location.href; },
    };
    post('armed');
    setTimeout(() => {
      try { (actions[CFG.vector] ?? (() => {}))(); post('acted'); } catch (error) { post('threw', (error && error.name) || 'Error'); }
    }, 250);
    setTimeout(() => post('alive'), 1600);
  };
  return `(${body.toString()})(${JSON.stringify({ http, vector })});`;
}

export function navInput({ http, vector, componentId }) {
  const markup = vector === 'nav.markup.refresh' ? `<meta http-equiv="refresh" content="0;url=${http}/v/${vector}"><p>markup refresh</p>` : '<p>navigation probe</p>';
  return { componentId, name: `Navigation probe ${vector}`, markup, styles: '', colorScheme: 'light', size: { width: 160, height: 40 }, props: {} };
}
