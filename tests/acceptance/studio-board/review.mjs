import assert from 'node:assert/strict';
import { assertNoServiceMutations } from '../fixtures/http.mjs';
import { startPlanner } from '../fixtures/planner.mjs';
import { until } from '../runtime.mjs';
import { connections } from '../studio-live/readback.mjs';
import { cardDetail, plannerReadback, scheduleBacklog, writes } from '../studio-planning/journey.mjs';
import { checkDraft, note, readWork } from './checks.mjs';
import { projectName, sha256 } from './fixture.mjs';
import { inspectSource } from './inspect-source.mjs';
import { prepareDraft, unsentEditor } from './journey.mjs';
import { checkScheduledCard } from './scheduled-card.mjs';
import { checkWeeklyNotices } from './weekly-notices.mjs';

const title = 'Review design request';
const link = '.work-hqlinks [data-reference-status="available"] button[aria-label="Open Design request"]:not(:disabled)';
const plan = '.hqd-plan-review button';
const create = '.work-capture-actions button';

export async function startReview(runtime, repo, report, signal) {
  // Observe names only on the fixture's own proxy. The runtime still owns its sockets and cleanup.
  let authHeaders = false;
  const work = await startPlanner({
    ...runtime,
    listen(server) {
      server.on('request', ({ headers }) => {
        authHeaders ||= ['authorization', 'cookie', 'proxy-authorization', 'x-api-key', 'x-workspace-token']
          .some(name => Object.hasOwn(headers, name));
      });
      return runtime.listen(server);
    },
  }, repo);
  const initial = await work.state();
  assert.deepEqual(initial.items, []);
  assert.ok(initial.features.includes('hq-references-v1'));
  report.observations = { initialVersion: initial.state_version, returns: [] };
  return {
    origin: work.origin,
    journey: context => reviewJourney(context, work, initial, signal),
    record() {
      // Keep bodies and header values out of both evidence snapshots.
      report.requests = work.ledger.map(({ method, path, status, error }) => ({ method, path, status, error }));
      report.authHeaders = authHeaders;
    },
    verify() {
      if (report.outcome !== 'passed') return;
      assert.equal(authHeaders, false, 'Planner must not receive credentials');
      const path = '/api/items/' + report.itemId;
      const reads = ['/api/state', '/api/version', path, path + '/history'];
      for (const entry of work.ledger) {
        assert.ok(!entry.error && !entry.responseLost && !entry.body.includes(note), 'Unexpected Planner request or lost response');
        if (entry.method === 'GET') assert.ok(reads.includes(entry.path) && entry.status === 200 && !entry.bodyUtf8);
      }
      assert.deepEqual(writes(report.requests).map(r => [r.method, r.path, r.status]), [
        ['POST', '/api/items', 201], ['PATCH', path, 200],
      ], 'Only one explicit creation and one schedule may write');
    },
  };
}

async function privateDraft(ui, project, mark, draft) {
  const status = await ui.probe(connections);
  assert.deepEqual(status, {
    work: { configured: true, policy: 'ok', transport: 'loopback-http' },
    social: { configured: false, policy: 'ok', transport: null },
    jones: 'not-configured', profiles: 0, destinations: 0, liveSend: 'held', networkResources: 0,
  });
  const docs = await readWork(ui);
  assert.deepEqual(checkDraft(docs, project, mark), draft);
  const review = await ui.probe(async stream => {
    const result = await window.hqServices.design.call('event.read', { stream });
    return result.ok && { state: result.value.status.state, count: result.value.events.length };
  }, 'design/requests/' + draft.requestId + '/review');
  assert.deepEqual(review, { state: 'ok', count: 0 });
  return { status, review, docs };
}

async function checkWorkPrivacy(ui) {
  assert.ok(await ui.probe(text => {
    const values = [...document.querySelectorAll('input, textarea')].map(field => field.value);
    const navigation = localStorage.getItem('hq.navigation.v1:hq-local') ?? '';
    return !!document.querySelector('[data-rail-item="work"][aria-current="page"]') &&
      ![document.body.textContent, document.body.innerHTML, navigation, ...values].some(value => value.includes(text));
  }, note), 'The private comment must stay out of Work');
}

// The footer is reached by scrolling, even with the capture confirmation still present.
function cardFooter(title) {
  const footer = document.querySelector('.work-detail:not(.work-detail-ghost) .work-detail-foot');
  const stack = document.querySelector('.hq-toast-viewport');
  const notice = stack?.querySelector('.hq-toast-slot:not([inert]) .hq-toast--success');
  const undo = notice?.querySelector('button:not([aria-label="Dismiss notification"])');
  const archive = footer?.querySelector('button');
  const note = footer?.querySelector('.hq-meta');
  if (!notice || notice.querySelector('.hq-toast-title')?.textContent !== `Captured “${title}” to Inbox`
    || undo?.innerText !== 'Undo' || archive?.innerText !== 'Archive'
    || note?.innerText !== 'Editing a card is a planning change only. Nothing starts.') throw Error('Missing card actions or confirmation');
  footer.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'instant' });
  const a = footer.getBoundingClientRect();
  const b = stack.getBoundingClientRect();
  function hits(el) {
    const box = el.getBoundingClientRect();
    let count = 0;
    for (const x of [0.2, 0.5, 0.8]) for (const y of [0.2, 0.5, 0.8]) {
      if (el.contains(document.elementFromPoint(box.left + box.width * x, box.top + box.height * y))) count++;
    }
    return count;
  }
  return { footer: a.toJSON(), notices: b.toJSON(),
    overlap: a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top,
    hits: { archive: hits(archive), scope: hits(note), undo: hits(undo) } };
}

async function reviewJourney(context, work, initial, signal) {
  const { ui, report, step } = context;
  const { project, mark, draft } = await prepareDraft(context);
  await step('Inspect the saved Crossings image and return to the unsent draft', async () => {
    const before = await privateDraft(ui, project, mark, draft);
    const requests = work.ledger.length;
    await inspectSource(ui, report, project, draft);
    const after = await privateDraft(ui, project, mark, draft);
    report.inspection.draftSha256 = sha256(JSON.stringify(before.docs.requests[0].value));
    assert.equal(sha256(JSON.stringify(after.docs.requests[0].value)), report.inspection.draftSha256);
    assert.deepEqual(after, before, 'Inspecting must preserve all Design records, revisions and receipts');
    assert.equal(work.ledger.length, requests, 'Inspecting must not contact Planner');
  });
  const { projectId } = project;
  const { requestId, draftId, revision } = draft;
  const target = report.target = {
    version: 1, domain: 'design', kind: 'request', projectId, entityId: requestId, title: 'Design request',
    returnDestination: { domain: 'design', destination: 'requests/requests' },
    sourceRevision: 'request-draft:v1:' + sha256(JSON.stringify([draftId, revision])),
  };
  const planning = {
    ...ui, read: ui.probe, capture: (name, reveal) => ui.shot(name, { reveal }),
    poll: (probe, label) => until(() => { signal.throwIfAborted(); return probe(); }, label, 10_000),
  };
  const saved = plannerReadback(planning, work, report, initial, title);
  const before = await step('Plan review without creating a card', async () => {
    const snapshot = await privateDraft(ui, project, mark, draft);
    report.connections = snapshot.status;
    report.review = snapshot.review;
    report.draft = { requestId, draftId, revision, source: draft.sources[0] };
    await ui.click(plan, 'Plan review');
    await ui.visible('.work-review-link strong', projectName);
    await ui.visible('.work-review-link:not([open]) summary span', 'Link details');
    await ui.click('.work-review-link summary');
    await ui.visible('.work-review-link[open] dd', requestId);
    await ui.visible('.work-review-link[open] dd', target.sourceRevision);
    await ui.click('.work-review-link summary');
    await ui.visible('.work-review-link:not([open]) summary strong', projectName);
    await ui.visible(create, 'Create in Work');
    await ui.wait('neutral review title', expected =>
      document.querySelector('.work-capture-form input.work-input')?.value === expected, title);
    await checkWorkPrivacy(ui);
    await ui.shot('plan-review', { reveal: '.work-review-link' });
    assert.ok(work.ledger.some(r => r.path === '/api/state' && r.status === 200));
    const empty = await work.state();
    assert.deepEqual(empty.items, []);
    assert.equal(empty.state_version, initial.state_version);
    assertNoServiceMutations(work.ledger, 'Before Create in Work');
    return snapshot;
  });

  async function linkedCard() {
    await cardDetail(ui, report.itemId, title);
    await ui.visible(link);
    await checkWorkPrivacy(ui);
    const provenance = await ui.probe(() => [...document.querySelectorAll('.work-hqlinks .hq-reference-provenance')]
      .map(el => el.textContent.replace(/\s+/g, ' ').trim()));
    assert.deepEqual(provenance, [`design · request · ${requestId} · Project ${projectId} · Snapshot revision ${target.sourceRevision}`]);
  }
  const created = await step('Create one linked Inbox card in Work', async () => {
    const start = work.ledger.length;
    await ui.click(create, 'Create in Work');
    const item = await saved('create', 1);
    report.itemId = item.id;
    const [post] = writes(work.ledger);
    assert.ok(work.ledger.slice(start, post.count - 1).some(r => r.path === '/api/state' && r.status === 200),
      'Planner must be rechecked after confirmation and before creation');
    const id = item.references[0]?.id;
    assert.ok(id && post.requestId);
    assert.ok(!post.body.includes(note) && !JSON.stringify(item).includes(note), 'Private comment exposed to Planner');
    const fields = {
      title, kind: 'idea', status: 'inbox', motivation: null, horizon: null, priority: null, area: null,
      notes: '', next_steps: [], dates: [], references: [{ id, kind: 'hq', label: target.title, target }],
    };
    assert.deepEqual(JSON.parse(post.body), { fields });
    assert.deepEqual(post.response.item, item);
    assert.deepEqual(item, { ...item, ...fields, is_example: false, archived_at: null });
    await linkedCard();
    await ui.shot('created-review', { reveal: link });
    const footer = report.observations.inboxFooter = await ui.probe(cardFooter, title);
    assert.equal(footer.overlap, false, 'The capture confirmation must stay clear of the card footer');
    assert.deepEqual(footer.hits, { archive: 9, scope: 9, undo: 9 });
    return item;
  });

  const card = `[data-plan-item="${created.id}"]`;
  await step('Find the linked card in the Weekly plan backlog', async () => {
    await ui.click('.work-detail-head button[aria-label="Close card"]');
    await ui.wait('card closed', () => !document.querySelector('.work-detail'));
    if (await ui.probe(() => !!document.querySelector('.shell-rail.is-compact'))) {
      await ui.click('.shell-rail-toggle[aria-label="Open navigation"]');
    }
    await ui.click('button[data-hq-nav-id="work:week"]');
    await ui.visible('[data-plan-zone="backlog"] ' + card + ' .wv-link', title);
    assert.deepEqual(await saved('backlog', 1), created);
  });
  const { day, dateId } = await scheduleBacklog(planning, step, created.id, initial, saved,
    () => assert.equal(writes(work.ledger).length, 1, 'Opening the time picker must not write'));
  const scheduled = `[data-plan-zone="${day}"] ${card}[data-plan-date="${dateId}"]`;
  const planned = await step('Verify the schedule and reopen the same linked card', async () => {
    await checkScheduledCard(ui, report, scheduled, title);
    const item = await saved('planned', 2);
    const [post, patch] = writes(work.ledger);
    assert.ok(patch.requestId && patch.requestId !== post.requestId);
    assert.ok(!patch.body.includes(note) && !JSON.stringify(item).includes(note), 'Private comment exposed to Planner');
    const date = { id: dateId, kind: 'target', precision: 'day', value: day, time: '09:00', end_time: '09:30',
      tz: initial.settings.default_tz, note: '' };
    assert.deepEqual(JSON.parse(patch.body), { revision: 1, patch: { dates: [date] } });
    assert.deepEqual(patch.response.changed, ['dates']);
    assert.deepEqual(patch.response.item, item);
    assert.deepEqual(item, { ...created, dates: [{ ...item.dates[0], ...date }], revision: 2, updated_at: item.updated_at });
    await checkWorkPrivacy(ui);
    await ui.shot('scheduled-review');
    await checkWeeklyNotices(ui, report, scheduled, title, day);
    await ui.click(scheduled + ' .wv-link', title);
    await linkedCard();
    return item;
  });

  async function followLink() {
    await ui.click(link);
    await unsentEditor(ui, draft);
    const arrival = await ui.wait('incoming link selected the exact request', title => {
      const selected = document.querySelector('.hqr-request-row[aria-current="true"]');
      const state = JSON.parse(localStorage.getItem('hq.navigation.v1:hq-local'));
      return selected && state?.domain === 'design' &&
        document.querySelector('.hqd-request-detail[tabindex="-1"] .hqd-plan-review') &&
        document.querySelector('.hq-return-label')?.textContent === 'Back to ' + title &&
        { requestId: selected.closest('li')?.dataset.hqMotionKey, destination: state.destinations.design };
    }, title);
    report.observations.returns.push(arrival);
    assert.deepEqual(arrival, { requestId, destination: target.returnDestination.destination });
    assert.deepEqual(await privateDraft(ui, project, mark, draft), before, 'Design records must remain unsent and unchanged');
  }
  await step('Follow the scheduled card link back to the exact unsent request', async () => {
    await followLink();
    await ui.shot('linked-request', { reveal: '.hqr-request-row[aria-current="true"]' });
    assert.deepEqual(await saved('returned', 2), planned);
  });
  await step('Plan again and open the existing card without a duplicate', async () => {
    await ui.click(plan, 'Plan review');
    await ui.visible('.work-review-match button', 'Open card');
    await checkWorkPrivacy(ui);
    assert.equal(await ui.probe(() => document.querySelectorAll('.work-review-match').length), 1);
    assert.ok(await ui.probe(() => !document.querySelector('.work-capture-form') &&
      ![...document.querySelectorAll('.work-capture button')].some(b => b.textContent.includes('Create in Work'))));
    await ui.shot('existing-review', { reveal: '.work-review-match' });
    await ui.click(`.work-review-match button[aria-label="Open ${title}"]`);
    await linkedCard();
    await followLink();
    await ui.stop();
    assert.deepEqual(await saved('closed', 2), planned);
  });
}
