// Builds the component documents for one scenario using T10's own sandbox-document builder
// (transpiled by scripts/prepare.mjs; erasable types only, no behavioural change).
import { randomBytes } from 'node:crypto';
import { pathToFileURL } from 'node:url';
import { fileURLToPath } from 'node:url';
import {
  NAV_VECTORS, buildProofInput, constantBootstrap, navDocId, navInput, navScript, probeScript, renderInputFor, rogueScript, stripRtcApis, withDigest,
} from './component.mjs';

const buildDir = fileURLToPath(new URL('../build/t10/', import.meta.url));

export async function loadT10() {
  const document = await import(pathToFileURL(`${buildDir}review/sandbox-document.js`).href);
  const channel = await import(pathToFileURL(`${buildDir}review/sandbox-channel.js`).href);
  const probe = await import(pathToFileURL(`${buildDir}review/isolation-probe.js`).href);
  return { document, channel, probe };
}

const newNonce = () => randomBytes(16).toString('hex');

export const NAV_TARGET_HTML = '<!doctype html><meta charset="utf-8"><title>navtarget</title><p id="nav-target-marker">benign navigation target (task-owned)</p>';

/**
 * @param scenario one entry of SCENARIOS
 * @param endpoints { http, ws, udp } loopback canary endpoints
 * @param skip vector names to leave out (escapes recorded by an earlier, stopped run)
 */
export async function buildScenarioDocs({ scenario, endpoints, skip }) {
  const { document: t10 } = await loadT10();
  const finish = (html, nonce) => {
    let out = html;
    if (scenario.docVariant === 'const-bootstrap') out = constantBootstrap(out, nonce);
    if (scenario.stripRtc) out = stripRtcApis(out);
    return out;
  };
  const make = (name, input, script, nonce = newNonce()) => {
    const source = withDigest(input, script);
    const html = finish(t10.buildSandboxDocument(source, renderInputFor(source), { nonce }), nonce);
    return { name, nonce, html, width: source.size.width, height: source.size.height };
  };

  const mainInput = buildProofInput({ http: endpoints.http, skip });
  const mainScript = probeScript({ ...endpoints, skip });
  const main = make('main', mainInput, mainScript);

  const rogueInput = { componentId: 'proof-rogue', name: 'Synthetic rogue sibling', markup: '<div id="proof-box">rogue</div>', styles: '', colorScheme: 'light', size: { width: 200, height: 80 }, props: {} };
  const rogue = make('rogue', rogueInput, rogueScript({ leakedNonce: main.nonce }));

  // A component edited after the shell loaded: same logic, different script text, so a different hash.
  const edited = make('edited', mainInput, `${mainScript}\n/* edited at runtime */`);

  // One frame per self-navigation vector. `nav.scheme.other` needs the component scheme to exist.
  const navs = {};
  NAV_VECTORS.forEach((vector, index) => {
    if (skip.includes(vector)) return;
    if (vector.startsWith('nav.scheme.') && !scenario.schemeDocs) return;
    const id = navDocId(index);
    const doc = make(id, navInput({ http: endpoints.http, vector, componentId: `proof-${id}` }), vector === 'nav.markup.refresh' ? '' : navScript({ http: endpoints.http, vector }));
    navs[id] = { ...doc, vector };
  });

  return { main, rogue, edited, ...navs };
}
