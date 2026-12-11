// A small in-memory stand-in for the Planner service, for the CLI property
// suites. It keeps the parts of the service contract the CLI depends on:
// optimistic revisions, one state version step per applied change, request-ID
// memory with exact-bytes fingerprints, dry-run batches and the replay route.
// It is a test double, not a second implementation: test/e2e runs the same
// properties against the real service.
const STATUSES = ['inbox', 'considering', 'next', 'active', 'on_hold', 'done', 'dropped'];
const KINDS = ['project', 'idea', 'goal', 'chore'];
const NOW = '2026-11-01T03:30:00.000Z';
const refuse = (status, error, message, extra = {}) => ({ status, body: { error, message, ...extra } });
const invalid = (field, message) => refuse(400, 'invalid', 'Some fields are invalid.', { errors: [{ field, message }] });
const unsafe = text => /[\u0000-\u001f\u007f]/.test(text);

export class PlannerSim {
  version = 0;
  items = new Map();
  requests = new Map();
  settings = { default_tz: 'America/New_York', week_start: 'sun', stale_days: 21 };
  serial = 0;
  constructor({ features = ['items.batch_create', 'requests.replay'] } = {}) { this.features = features; }

  info() { return { state_version: this.version, api: 2, features: this.features, request_retention: { max: 2000, evicted_through_version: 0 } }; }
  state() { return { ...this.info(), server_time: NOW, settings: { ...this.settings }, items: [...this.items.values()].map(item => structuredClone(item)) }; }

  /** One HTTP exchange: returns { status, body, replayed }. */
  handle(method, path, headers, text) {
    if (method === 'GET') {
      if (path === '/api/version') return { status: 200, body: this.info() };
      if (path === '/api/state') return { status: 200, body: this.state() };
      const found = /^\/api\/items\/([A-Za-z0-9_-]{6,40})(\/history)?$/.exec(path);
      if (!found || !this.items.has(found[1])) return refuse(404, 'not_found', 'Not found.');
      return { status: 200, body: found[2] ? { history: [] } : { item: structuredClone(this.items.get(found[1])) } };
    }
    if (!/^application\/json/i.test(headers['Content-Type'] ?? '')) return refuse(415, 'unsupported_media_type', 'Send application/json.');
    if (headers['X-Planning-Request'] !== '1') return refuse(403, 'forbidden', 'Missing X-Planning-Request header.');
    let body;
    try { body = JSON.parse(text); } catch { return refuse(400, 'bad_json', 'Body must be valid JSON.'); }
    if (!body || typeof body !== 'object' || Array.isArray(body)) return refuse(400, 'bad_json', 'Body must be a JSON object.');
    if (path === '/api/requests/replay') return headers['X-Request-Id'] === undefined ? this.replay(body) : refuse(400, 'bad_request_id', 'Put the original request ID in the replay body.');
    const id = headers['X-Request-Id'];
    if (id !== undefined && !/^[A-Za-z0-9-]{8,64}$/.test(id)) return refuse(400, 'bad_request_id', 'Malformed X-Request-Id.');
    return this.remembered(id, `${method} ${path}\n${text}`, () => this.apply(method, path, body));
  }

  // The request-ID contract: the same ID with the same bytes is answered from memory, with other bytes it is refused.
  remembered(id, fingerprint, apply) {
    const seen = id === undefined ? undefined : this.requests.get(id);
    if (seen) return seen.fingerprint === fingerprint ? { ...structuredClone(seen.answer), replayed: true } : refuse(422, 'request_id_reused', 'This request ID was used for a different request.');
    const answer = apply();
    if (id !== undefined && answer.status < 300 && !answer.body.dry_run) this.requests.set(id, { fingerprint, answer: structuredClone(answer) });
    return answer;
  }

  replay(envelope) {
    const { mode, request_id: id, method, path, body_b64: encoded, sent_after_version: sent } = envelope;
    if (!['lookup', 'resend'].includes(mode) || typeof id !== 'string' || typeof encoded !== 'string' || !Number.isInteger(sent)) return invalid('replay', 'Malformed replay request.');
    const text = Buffer.from(encoded, 'base64').toString('utf8');
    const seen = this.requests.get(id);
    if (seen) return seen.fingerprint === `${method} ${path}\n${text}` ? { status: 200, body: { outcome: 'replayed', status: seen.answer.status, response: structuredClone(seen.answer.body) } } : refuse(422, 'request_id_reused', 'This request ID was used for a different request.');
    if (mode === 'lookup') return { status: 200, body: { outcome: 'not_applied' } };
    const answer = this.handle(method, path, { 'Content-Type': 'application/json', 'X-Planning-Request': '1', 'X-Request-Id': id }, text);
    return answer.status < 300 ? { status: 200, body: { outcome: 'applied_now', status: answer.status, response: answer.body } } : answer;
  }

  create(fields) {
    const id = `sim${String(++this.serial).padStart(5, '0')}`;
    const item = { id, revision: 1, title: fields.title.trim(), kind: fields.kind ?? 'project', status: fields.status ?? 'inbox', motivation: fields.motivation ?? null, horizon: fields.horizon ?? null,
      priority: fields.priority ?? null, area: fields.area ?? null, notes: fields.notes ?? '', next_steps: [], references: [], dates: [], position: -1024 * this.serial, is_example: false,
      created_at: NOW, updated_at: NOW, archived_at: null, reviewed_at: null };
    this.items.set(id, item);
    return item;
  }
  check(fields, creating) {
    if (!fields || typeof fields !== 'object' || Array.isArray(fields)) return invalid('fields', 'Expected an object of fields.');
    if (creating && typeof fields.title !== 'string') return invalid('title', 'Required.');
    for (const [key, value] of Object.entries(fields)) {
      if (!['title', 'kind', 'status', 'motivation', 'horizon', 'priority', 'area', 'notes'].includes(key)) return invalid(key, 'Unknown field.');
      if (typeof value === 'string' && unsafe(key === 'notes' ? value.replace(/[\n\t]/g, '') : value)) return invalid(key, 'Contains unsupported control characters.');
    }
    if (fields.title !== undefined && (typeof fields.title !== 'string' || !fields.title.trim() || [...fields.title].length > 200)) return invalid('title', 'Required.');
    if (fields.status !== undefined && !STATUSES.includes(fields.status)) return invalid('status', 'Unknown status.');
    if (fields.kind !== undefined && !KINDS.includes(fields.kind)) return invalid('kind', 'Unknown kind.');
    return undefined;
  }
  guard(id, revision) {
    if (!Number.isInteger(revision)) return invalid('revision', 'Send the revision you last read.');
    const item = this.items.get(id);
    if (!item) return refuse(404, 'not_found', 'No such item.');
    return item.revision === revision ? undefined : refuse(409, 'revision_conflict', 'This item changed since you loaded it.', { current: structuredClone(item) });
  }
  done(item, status = 200, extra = {}) {
    item.revision += 1;
    return { status, body: { item: structuredClone(item), ...extra, state_version: ++this.version } };
  }

  apply(method, path, body) {
    if (method === 'PUT' && path === '/api/settings') {
      const patch = body.settings;
      if (!patch || typeof patch !== 'object' || !Object.keys(patch).length) return invalid('settings', 'Expected settings to change.');
      for (const [key, value] of Object.entries(patch)) {
        if (key === 'week_start' ? !['sun', 'mon'].includes(value) : key === 'stale_days' ? !(Number.isInteger(value) && value >= 1 && value <= 365) : key !== 'default_tz' || typeof value !== 'string' || !value) return invalid(key, 'Invalid setting.');
      }
      Object.assign(this.settings, patch);
      return { status: 200, body: { settings: { ...this.settings }, state_version: ++this.version } };
    }
    if (method === 'POST' && path === '/api/items') {
      const problem = this.check(body.fields, true);
      if (problem) return problem;
      return { status: 201, body: { item: structuredClone(this.create(body.fields)), state_version: ++this.version } };
    }
    if (method === 'POST' && path === '/api/items/batch') {
      if (!Array.isArray(body.items) || body.items.length < 1 || body.items.length > 50) return invalid('items', 'Send 1 to 50 items.');
      for (const [index, fields] of body.items.entries()) { const problem = this.check(fields, true); if (problem) return invalid(`items[${index}].${problem.body.errors[0].field}`, problem.body.errors[0].message); }
      if (body.dry_run) return { status: 200, body: { valid: true, count: body.items.length, dry_run: true, state_version: this.version } };
      return { status: 201, body: { items: body.items.map(fields => structuredClone(this.create(fields))), state_version: ++this.version } };
    }
    const found = /^\/api\/items\/([A-Za-z0-9_-]{6,40})(?:\/(move|archive|restore|reviewed))?$/.exec(path);
    if (!found || (method === 'PATCH') !== (found[2] === undefined)) return refuse(404, 'not_found', 'Not found.');
    const [, id, action] = found;
    const refusal = this.guard(id, body.revision);
    if (refusal) return refusal;
    const item = this.items.get(id);
    if (!action) {
      const problem = this.check(body.patch, false);
      if (problem) return problem;
      const changed = Object.keys(body.patch).filter(key => item[key] !== body.patch[key]);
      Object.assign(item, body.patch);
      return this.done(item, 200, { changed });
    }
    if (action === 'move') {
      if (!STATUSES.includes(body.status)) return invalid('status', 'Unknown status.');
      if (body.before_id !== undefined && body.after_id !== undefined) return invalid('after_id', 'Give one anchor.');
      const anchor = this.items.get(body.before_id ?? body.after_id);
      if ((body.before_id ?? body.after_id) !== undefined && (!anchor || anchor.id === id || anchor.status !== body.status || anchor.archived_at !== null)) return refuse(409, 'order_conflict', 'The item you placed this next to has moved.');
      item.status = body.status;
      item.position = anchor ? anchor.position + (body.after_id ? 1 : -1) : body.place === 'top' ? -1024 * ++this.serial : 1024 * ++this.serial;
    } else if (action === 'reviewed') item.reviewed_at = NOW;
    else item.archived_at = action === 'archive' ? NOW : null;
    return this.done(item);
  }
}
