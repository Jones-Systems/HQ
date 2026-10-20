// Shell CSP handling for the replica fixture. The production policy is read from the verbatim copy of
// apps/desktop/index.html at fa244847 (reference/index.html), never retyped, so the fixture cannot drift
// from the reference silently (tests/fidelity.test.mjs also compares it with the git object).
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const reference = (name) => fileURLToPath(new URL(`../reference/${name}`, import.meta.url));

export function productionShellCsp() {
  const html = readFileSync(reference('index.html'), 'utf8');
  const match = /<meta http-equiv="Content-Security-Policy" content="([^"]+)"/u.exec(html);
  if (match === null) throw new Error('reference/index.html has no CSP meta element');
  return match[1];
}

export function parseCsp(text) {
  const directives = new Map();
  for (const part of text.split(';')) {
    const tokens = part.trim().split(/\s+/u).filter(Boolean);
    if (tokens.length > 0) directives.set(tokens[0], tokens.slice(1));
  }
  return directives;
}

export function serializeCsp(directives) {
  return [...directives].map(([name, sources]) => [name, ...sources].join(' ')).join('; ');
}

/** The shell's own development transformation (reference/vite.config.ts), with the real dev origin. */
export function developmentShellCsp(csp, port) {
  return csp.replace("style-src 'self'", "style-src 'self' 'unsafe-inline'")
    .replace("connect-src 'none'", `connect-src 'self' ws://127.0.0.1:${port}`);
}

/**
 * Adds source expressions to a directive. A lone 'none' is replaced, matching how an owner would
 * amend the policy by hand. Returns a new policy string.
 */
export function amendCsp(csp, additions) {
  const directives = parseCsp(csp);
  for (const [name, sources] of Object.entries(additions)) {
    const current = directives.get(name) ?? [];
    const base = current.length === 1 && current[0] === "'none'" ? [] : current;
    directives.set(name, [...base, ...sources.filter((source) => !base.includes(source))]);
  }
  return serializeCsp(directives);
}
