'use strict';

const SUBMISSION_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** @typedef {'Accepted' | 'Invalid' | 'Rejected' | 'In Progress'} NotaryStatus */
/** @typedef {{submissionId: string, status: NotaryStatus}} NotaryResult */

/** @returns {NotaryResult} */
function parseNotaryResult(output) {
  if (typeof output !== 'string') throw new Error('Malformed notarytool JSON');
  let value;
  try {
    value = JSON.parse(output);
  } catch {
    throw new Error('Malformed notarytool JSON');
  }
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('Expected a notarytool result object');

  // JSON.parse accepts duplicate keys. Scan the already validated JSON for
  // root keys, decoding escapes so equivalent spellings count as duplicates.
  const keys = new Set();
  let depth = 0;
  for (const [token, string, colon] of output.matchAll(/("(?:[^"\\]|\\.)*")\s*(:)?|[{}\[\]]/g)) {
    if (token === '{' || token === '[') depth++;
    else if (token === '}' || token === ']') depth--;
    else if (depth === 1 && colon) {
      const key = JSON.parse(string);
      if (keys.has(key)) throw new Error('Duplicate notarytool result field');
      keys.add(key);
    }
  }
  // The command can add diagnostic fields. Only the submission ID and status
  // are part of the result used for admission.
  if (!keys.has('id') || !keys.has('status')) throw new Error('Missing notarytool submission ID or status');
  if (typeof value.id !== 'string' || !SUBMISSION_ID.test(value.id)) throw new Error('Invalid notarytool submission ID');
  const { status } = value;
  if (status !== 'Accepted' && status !== 'Invalid' && status !== 'Rejected' && status !== 'In Progress') throw new Error('Unexpected notarytool status');
  return { submissionId: value.id, status };
}

module.exports = { parseNotaryResult };
