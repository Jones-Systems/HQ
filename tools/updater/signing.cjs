'use strict';

const TEAM_ID = '2CUPSQS986';
const PRODUCTION_REF = 'refs/heads/main';
function productionReleaseTag(runId) {
  if (!/^[1-9][0-9]{0,19}$/.test(String(runId))) throw new Error('Invalid production run ID');
  return `hq-desktop-signed-${runId}`;
}
const PRODUCT_ID = 'org.jones-systems.hq.local';
const DEVELOPER_ID = Object.freeze({ schemaVersion: 1, mode: 'developer-id', teamId: TEAM_ID, identifier: PRODUCT_ID, hardenedRuntime: true, secureTimestamp: true, notarized: true, stapled: true });
const CODE_IDENTIFIER = /^[A-Za-z0-9.-]+$/;
const APPLE_ANCHOR = 'anchor apple generic';
const DEVELOPER_ID_CA = 'certificate 1[field.1.2.840.113635.100.6.2.6]';
const DEVELOPER_ID_LEAF = 'certificate leaf[field.1.2.840.113635.100.6.1.13]';
const DISPLAY_FIELDS = new Set(['Identifier', 'Signature', 'TeamIdentifier', 'Timestamp']);
const METADATA_LINE = /^([A-Za-z][A-Za-z0-9_.-]*(?: [A-Za-z0-9_.-]+)*)=(.*)$/;

function validateSigning(value, bundleId) {
  if (!value || Object.keys(value).sort().join(',') !== Object.keys(DEVELOPER_ID).sort().join(',') || bundleId !== PRODUCT_ID || Object.keys(DEVELOPER_ID).some(key => value[key] !== DEVELOPER_ID[key])) throw new Error('Invalid Developer ID signing policy');
  return value;
}
function requirement(identifier = PRODUCT_ID) {
  if (!CODE_IDENTIFIER.test(identifier)) throw new Error('Invalid code identifier');
  return `identifier "${identifier}" and ${APPLE_ANCHOR} and ${DEVELOPER_ID_CA} exists and ${DEVELOPER_ID_LEAF} exists and certificate leaf[subject.OU] = "${TEAM_ID}"`;
}

function codesignLines(output) {
  if (typeof output !== 'string' || /[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/.test(output)) throw new Error('Malformed codesign output');
  return output.split(/\r?\n/).filter(line => line !== '');
}

/** @typedef {{identifier: string, signature: string | null, teamId: string | null, authorities: string[], timestamp: string | null, hardenedRuntime: boolean}} SignatureDetails */

/** @returns {SignatureDetails} */
function parseSignatureDetails(output) {
  const fields = new Map();
  const authorities = [];
  let hardenedRuntime = null;
  for (const line of codesignLines(output)) {
    if (line.startsWith('CodeDirectory ')) {
      if (hardenedRuntime !== null) throw new Error('Duplicate codesign CodeDirectory');
      const flagFields = line.split(/[ \t]+/).filter(field => /^flags=/i.test(field));
      const flags = /^flags=0x([0-9a-f]{1,8})\(([a-z-]+(?:,[a-z-]+)*)\)$/i.exec(flagFields[0] ?? '');
      if (flagFields.length !== 1 || !flags) throw new Error('Malformed codesign CodeDirectory flags');
      const parts = flags[2].toLowerCase().split(',');
      hardenedRuntime = parts.includes('runtime') && !parts.includes('adhoc') && (Number.parseInt(flags[1], 16) & 0x10000) !== 0;
      continue;
    }
    const match = METADATA_LINE.exec(line);
    if (!match) continue;
    const [, name, value] = match;
    if (name === 'Authority') {
      // codesign repeats Authority for the certificate chain, with the leaf first.
      if (!value.trim() || authorities.includes(value)) throw new Error('Empty or duplicate codesign Authority');
      if (authorities.length && value.startsWith('Developer ID Application: ')) throw new Error('Unexpected codesign leaf Authority');
      authorities.push(value);
    } else if (DISPLAY_FIELDS.has(name)) {
      if (fields.has(name)) throw new Error(`Duplicate codesign ${name}`);
      if (!value.trim()) throw new Error(`Empty codesign ${name}`);
      fields.set(name, value);
    }
    // Other key=value metadata is additive and cannot supply a policy field.
  }
  const identifier = fields.get('Identifier');
  if (identifier === undefined) throw new Error('Missing codesign Identifier');
  if (!CODE_IDENTIFIER.test(identifier)) throw new Error('Malformed codesign Identifier');
  return {
    identifier, signature: fields.get('Signature') ?? null, teamId: fields.get('TeamIdentifier') ?? null,
    authorities, timestamp: fields.get('Timestamp') ?? null, hardenedRuntime: hardenedRuntime === true,
  };
}

/** @param {SignatureDetails} details */
function verifySignatureDetails(details, identifier, production) {
  if (details.identifier !== identifier) throw new Error('Code signature identity differs');
  if (!production) {
    if (details.signature !== 'adhoc') throw new Error('Expected explicit ad-hoc development signature');
    return;
  }
  const leafTeam = /^Developer ID Application: .+ \(([A-Z0-9]{10})\)$/.exec(details.authorities[0] ?? '')?.[1];
  if (details.signature === 'adhoc' || details.teamId !== TEAM_ID || leafTeam !== TEAM_ID || !details.timestamp || !details.hardenedRuntime) throw new Error('Developer ID team, timestamp or hardened runtime differs');
}

/** @typedef {{identifier: string, teamId: string}} DesignatedRequirement */

/** @returns {DesignatedRequirement} */
function parseDesignatedRequirement(output) {
  let expression;
  for (const line of codesignLines(output)) {
    const match = /^designated[ \t]+=>[ \t]+(.+)$/.exec(line);
    if (match) {
      if (expression !== undefined) throw new Error('Duplicate codesign designated requirement');
      expression = match[1];
    } else if (!METADATA_LINE.test(line)) {
      throw new Error('Unexpected codesign requirement line');
    }
  }
  if (expression === undefined) throw new Error('Missing codesign designated requirement');
  // Accept the conjunction emitted for Developer ID. The dumper can render
  // certificate presence as /* exists */ and omit quotes around simple values.
  const clauses = new Map();
  for (const term of expression.split(/[ \t]+and[ \t]+/)) {
    const clause = term.trim().replace(/[ \t]+/g, ' ');
    const identity = /^identifier (?:"([A-Za-z0-9.-]+)"|([A-Za-z0-9.-]+))$/.exec(clause);
    const team = /^certificate leaf\[subject\.OU\] = (?:"([A-Z0-9]{10})"|([A-Z0-9]{10}))$/.exec(clause);
    const presence = clause.replace(/ (?:exists|\/\* exists \*\/)$/, '');
    let field, value;
    if (identity) [field, value] = ['identifier', identity[1] ?? identity[2]];
    else if (team) [field, value] = ['teamId', team[1] ?? team[2]];
    else if (clause === APPLE_ANCHOR) [field, value] = ['anchor', true];
    else if (presence !== clause && presence === DEVELOPER_ID_CA) [field, value] = ['intermediate', true];
    else if (presence !== clause && presence === DEVELOPER_ID_LEAF) [field, value] = ['leaf', true];
    else throw new Error('Unstable or unexpected designated requirement clause');
    if (clauses.has(field)) throw new Error('Duplicate codesign designated requirement clause');
    clauses.set(field, value);
  }
  if (!['identifier', 'teamId', 'anchor', 'leaf'].every(field => clauses.has(field))) throw new Error('Missing codesign designated requirement clause');
  return { identifier: clauses.get('identifier'), teamId: clauses.get('teamId') };
}

/** @param {DesignatedRequirement} details */
function verifyDesignatedRequirement(details, identifier) {
  if (details.identifier !== identifier || details.teamId !== TEAM_ID) throw new Error('Unstable or unexpected designated requirement');
}
module.exports = { PRODUCTION_REF, productionReleaseTag, TEAM_ID, PRODUCT_ID, DEVELOPER_ID, validateSigning, requirement, parseSignatureDetails, verifySignatureDetails, parseDesignatedRequirement, verifyDesignatedRequirement };
