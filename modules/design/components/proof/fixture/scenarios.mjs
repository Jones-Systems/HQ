// The scenario table. Every scenario runs the same probe matrix; only the delivery mechanism and the
// shell policy amendment (the minimal one each approach needs) differ.
import { amendCsp, developmentShellCsp, productionShellCsp } from './csp.mjs';
import { inlineHashes } from './component.mjs';

const STANDARD_STEPS = [
  { op: 'frame', name: 'main', probe: true },
  { op: 'frame', name: 'rogue', settle: 1500 },
  { op: 'self-forge' },
  { op: 'selfchecks' },
];

const base = (id, label, rest) => ({
  id, label, shell: 'file', delivery: 'srcdoc', docVariant: 'plain', stripRtc: false, backstops: false,
  hashAttributes: false, edited: false, schemeDocs: false, steps: STANDARD_STEPS, ...rest,
});

export const SCENARIOS = Object.fromEntries([
  // Unchanged srcdoc baseline: the shell CSP as it is at fa244847, no amendment.
  base('baseline-file', 'srcdoc, unchanged production shell CSP (file://)', { approach: 'baseline' }),
  base('baseline-http', 'srcdoc, unchanged shell CSP, development transformation (loopback http)', { approach: 'baseline', shell: 'http' }),

  // (1) dedicated isolated scheme: iframe src, narrow frame-src allowance in the shell policy.
  base('scheme-file', 'src=hq-component:, frame-src hq-component: (file://)', { approach: 'scheme', delivery: 'scheme', schemeDocs: true }),
  base('scheme-http', 'src=hq-component:, frame-src hq-component: (loopback http dev shell)', { approach: 'scheme', delivery: 'scheme', schemeDocs: true, shell: 'http' }),
  base('scheme-file-backstops', 'scheme + Electron backstops (will-frame-navigate, webRequest block, WebRTC policy)', { approach: 'scheme', delivery: 'scheme', schemeDocs: true, backstops: true }),
  base('scheme-file-strip', 'scheme + bootstrap RTC API removal hypothesis', { approach: 'scheme', delivery: 'scheme', schemeDocs: true, stripRtc: true }),

  // (2) recomputed hashes in the shell policy, srcdoc retained.
  base('hash-file', 'srcdoc, recomputed script/style hashes + unsafe-hashes for style attributes (file://)', {
    approach: 'hash', docVariant: 'const-bootstrap', hashAttributes: true, edited: true,
  }),
  base('hash-min-file', 'srcdoc, recomputed script/style element hashes only (file://)', {
    approach: 'hash', docVariant: 'const-bootstrap', hashAttributes: false, edited: true,
  }),
  base('hash-http', 'srcdoc, recomputed hashes (loopback http dev shell)', {
    approach: 'hash', docVariant: 'const-bootstrap', hashAttributes: true, edited: true, shell: 'http',
  }),
  base('hash-file-backstops', 'hashes + Electron backstops', {
    approach: 'hash', docVariant: 'const-bootstrap', hashAttributes: true, edited: true, backstops: true,
  }),

  // Separate hypothesis, never asserted safe: blob: documents.
  base('blob-b0', 'blob: frame, unchanged shell CSP', { approach: 'blob', delivery: 'blob' }),
  base('blob-b1', 'blob: frame, frame-src blob:', { approach: 'blob', delivery: 'blob' }),
  base('blob-b2', 'blob: frame, inline code externalised to blob: scripts/styles; script-src/style-src/frame-src blob:', { approach: 'blob', delivery: 'blob-ext' }),
].map((scenario) => [scenario.id, scenario]));

/** Steps for hash scenarios append the runtime-edited component and a late meta-CSP attempt. */
export function stepsFor(scenario, editedHash, navIds = []) {
  const navSteps = navIds.map((name) => ({ op: 'frame', name, settle: 2300 }));
  const withNav = [scenario.steps[0], ...navSteps, ...scenario.steps.slice(1)];
  if (!scenario.edited) return withNav;
  const cut = 1 + navSteps.length + 2; // main, navs, rogue, self-forge
  return [
    ...withNav.slice(0, cut),
    { op: 'frame', name: 'edited', settle: 2500 },
    { op: 'meta-csp', content: `script-src ${editedHash}` },
    { op: 'frame', name: 'edited2', source: 'edited', settle: 2500 },
    ...withNav.slice(cut),
  ];
}

/** The final shell CSP for one scenario: production, optionally the dev transform, then the amendment. */
export function shellPolicyFor(scenario, docs, shellPort) {
  let csp = productionShellCsp();
  if (scenario.shell === 'http') csp = developmentShellCsp(csp, shellPort);
  switch (scenario.id) {
    case 'scheme-file': case 'scheme-http': case 'scheme-file-backstops': case 'scheme-file-strip':
      return amendCsp(csp, { 'frame-src': ['hq-component:'] });
    case 'hash-file': case 'hash-min-file': case 'hash-http': case 'hash-file-backstops': {
      // Union of every document the shell loaded up front. The edited component is NOT included:
      // it models a component authored after the shell document was loaded.
      const loaded = Object.entries(docs).filter(([name]) => name !== 'edited').map(([, doc]) => doc.html);
      const hashes = loaded.map(inlineHashes);
      const scripts = [...new Set(hashes.flatMap((h) => h.scripts))];
      const styles = [...new Set(hashes.flatMap((h) => h.styles))];
      const attributes = scenario.hashAttributes ? [...new Set(hashes.flatMap((h) => h.attributes))] : [];
      return amendCsp(csp, {
        'script-src': scripts,
        'style-src': scenario.hashAttributes ? [...styles, "'unsafe-hashes'", ...attributes] : styles,
      });
    }
    case 'blob-b1':
      return amendCsp(csp, { 'frame-src': ['blob:'] });
    case 'blob-b2':
      return amendCsp(csp, { 'frame-src': ['blob:'], 'script-src': ['blob:'], 'style-src': ['blob:'] });
    default:
      return csp;
  }
}
