import assert from 'node:assert/strict';
import { assertNoServiceMutations } from '../fixtures/http.mjs';

const title = 'Review trail notes';
const wikiPage = 'bl/policies/retry-policy.md';
export const writes = ledger => ledger.filter(entry => entry.method !== 'GET');
const describe = ({ method, path, status }) => [method, path, status];
const rail = domain => `button[data-rail-item="${domain}"]`;
const section = id => `button[data-hq-nav-id="${id}"]`;
const eventBody = (day, id) => `[data-time-day="${day}"] [data-event-id="${id}"] .hq-calendar-time-event-body`;

export function verifyRequests({ work, social, gallery }, itemId) {
  const patch = ['PATCH', '/api/items/' + itemId, 200];
  assert.deepEqual(writes(work).map(describe), [['POST', '/api/items', 201], patch, patch, patch, patch],
    'Only capture, schedule, move, resize and link may write to Planner');
  assert.deepEqual(writes(social).map(describe), [['POST', '/api/content', 201], ['POST', '/api/content', 200]],
    'Only draft creation and editorial scheduling may write to Social');
  assert.ok(social.filter(r => r.method === 'GET').every(r => r.path === '/api/workspace'), 'Only workspace reads');
  assert.deepEqual(gallery, [], 'No gallery activity');
}

async function openDomain(ui, domain) {
  await ui.click(rail(domain));
  await ui.wait(domain + ' selected', s => document.querySelector(s)?.getAttribute('aria-current') === 'page', rail(domain));
}

async function shownTime(ui, selector, expected) {
  await ui.wait('enabled calendar event ' + expected, ([s, label]) => {
    const event = document.querySelector(s);
    return event && !event.disabled && event.getAttribute('aria-label')?.startsWith(label + ',');
  }, [selector, expected]);
}

export function plannerReadback(ui, work, report, initial, title) {
  // Wait only for the response. Each UI intent is issued once and checked against
  // an independent service read, including the same item and date identifiers.
  return async function saved(name, revision) {
    const request = await ui.poll(() => {
      const entry = writes(work.ledger)[revision - 1];
      return (entry?.status || entry?.error) && entry;
    }, 'Planner response for ' + name);
    assert.equal(request.status, revision === 1 ? 201 : 200, request.error || name);
    const state = await work.state();
    assert.equal(state.items.length, 1);
    const item = state.items[0];
    report.observations[name] = { id: item.id, revision: item.revision, dates: item.dates, stateVersion: state.state_version };
    assert.equal(item.title, title);
    assert.equal(item.status, 'inbox');
    assert.equal(item.revision, revision);
    assert.equal(item.id, report.itemId ?? request.response.item.id);
    assert.equal(state.state_version, initial.state_version + revision);
    assert.equal(writes(work.ledger).length, revision);
    return item;
  };
}

export async function scheduleBacklog(ui, step, itemId, initial, saved, beforeSchedule) {
  const card = `[data-plan-item="${itemId}"]`;
  const setTime = `[data-plan-zone="backlog"] ${card} button[aria-label^="Set time for"]`;
  await ui.capture('backlog', setTime);
  const day = await ui.read(() => document.querySelector('.wv-week-days .is-today')?.dataset.planZone);
  assert.match(day, /^\d{4}-\d{2}-\d{2}$/);
  const scheduled = `[data-plan-zone="${day}"] ${card} button[aria-label^="Edit time for"]`;
  let dateId;
  function checkSlot(item, start, end) {
    assert.equal(item.dates.length, 1);
    const date = item.dates[0];
    assert.ok(date.id);
    dateId ??= date.id;
    assert.deepEqual([date.id, date.kind, date.precision, date.value, date.time, date.end_time, date.tz],
      [dateId, 'target', 'day', day, start, end, initial.settings.default_tz]);
  }
  await step('Schedule the backlog card for today at 09:00', async () => {
    await ui.click(setTime);
    await ui.wait('timed schedule dialog', () => !!document.querySelector('.wv-picker input[type=time]'));
    assert.deepEqual(await ui.read(() => [...document.querySelectorAll('.wv-picker input:not([type=checkbox])')].map(i => i.value)),
      [day, '09:00', '30']);
    beforeSchedule?.();
    await ui.click('.hq-dialog-actions button', 'Schedule');
    checkSlot(await saved('schedule', 2), '09:00', '09:30');
    await ui.wait('same card moved out of the backlog', ([s, id]) => {
      const button = document.querySelector(s);
      return button && !button.disabled && button.closest('[data-plan-date]')?.dataset.planDate === id &&
        !document.querySelector('[data-plan-zone="backlog"] [data-plan-item]');
    }, [scheduled, dateId]);
  });
  return { day, dateId, scheduled, checkSlot };
}

export function cardDetail(ui, id, title) {
  return ui.wait('original Work card and exact destination', ({ id, title }) => {
    const state = JSON.parse(localStorage.getItem('hq.navigation.v1:hq-local'));
    return state?.domain === 'work' && state.destinations.work === 'item/' + id &&
      document.querySelector('textarea.work-detail-title')?.value === title;
  }, { id, title });
}

export async function journey(ui, fixtures, report, step) {
  const { work, social } = fixtures;
  const seen = report.observations;
  const initial = await work.state();
  assert.deepEqual(initial.items, []);
  await step('Open Work and Weekly plan', async () => {
    if (await ui.read(() => [...document.querySelectorAll('.gs-card button')].some(b => b.offsetWidth && b.innerText.trim() === 'Hide'))) {
      await ui.click('.gs-card button', 'Hide');
      await ui.settle();
    }
    await openDomain(ui, 'work');
    await ui.click(section('work:week'));
    await ui.poll(() => work.ledger.some(r => r.path === '/api/state' && r.status === 200), 'live Planner read');
    await ui.wait('empty backlog loaded', () => document.querySelector('[data-plan-zone="backlog"]')?.innerText.includes('No other open items.'));
    assertNoServiceMutations(work.ledger, 'Work before capture');
  });

  const saved = plannerReadback(ui, work, report, initial, title);
  await step('Capture into the backlog with Enter', async () => {
    await ui.fill('.wd-capture-input', title);
    await ui.key('Enter');
    const item = await saved('capture', 1);
    report.itemId = item.id;
    assert.deepEqual(item.dates, []);
    await ui.wait('captured backlog card', ({ id, title }) => {
      const card = document.querySelector('[data-plan-zone="backlog"] [data-plan-item]');
      return card?.dataset.planItem === id && card.innerText.includes(title);
    }, { id: item.id, title });
  });
  const { day, dateId, scheduled, checkSlot } = await scheduleBacklog(ui, step, report.itemId, initial, saved);
  await ui.pair('weekly-plan', scheduled);

  const event = eventBody(day, report.itemId + ':' + dateId);
  await step('View hours in the seven-day calendar', async () => {
    await ui.click('.wv-week button', 'View hours');
    await shownTime(ui, event, title + ', 9:00 a.m.–9:30 a.m.');
    assert.equal(await ui.read(() => document.querySelectorAll('.wv-time-grid [data-time-day]').length), 7);
  });
  const resize = `${event} ~ button[aria-label="Resize ${title}"]`;
  async function change(name, revision, selector, edge, minutes, start, end, range) {
    await ui.settle();
    return step('Pointer ' + name + ' to ' + range, async () => {
      seen[name + 'Drag'] = await ui.drag(selector, edge, minutes, range, previewDay => {
        assert.equal(previewDay, day);
        assert.equal(writes(work.ledger).length, revision - 1, 'Preview must not write');
      });
      const item = await saved(name, revision);
      checkSlot(item, start, end);
      await shownTime(ui, event, title + ', ' + range);
      return item;
    });
  }
  await change('move', 3, event, 'move', 60, '10:00', '10:30', '10:00 a.m.–10:30 a.m.');
  const resized = await change('resize', 4, resize, 'end', 30, '10:00', '11:00', '10:00 a.m.–11:00 a.m.');
  await step('Leave Work and reopen the same calendar event', async () => {
    await openDomain(ui, 'design');
    await ui.wait('Work unmounted', () => !document.querySelector('.wd-domain'));
    await openDomain(ui, 'work');
    await shownTime(ui, event, title + ', 10:00 a.m.–11:00 a.m.');
    assert.deepEqual(await saved('reentry', 4), resized);
  });
  await ui.pair('work-calendar', event);

  const detail = () => cardDetail(ui, report.itemId, title);
  const available = '.work-hqlinks [data-reference-status="available"] button[aria-label="Open Retry Policy"]';
  const linked = await step('Open the event and link the synthetic Wiki page', async () => {
    await ui.click(event);
    await detail();
    await ui.click('.work-hqlinks-actions button', 'Link to…');
    await ui.fill('.hq-reference-search', 'quokkaharbor');
    await ui.click('.hq-reference-results [role=option]', 'Retry Policy', true);
    const item = await saved('linked', 5);
    assert.deepEqual(item.dates, resized.dates);
    assert.equal(item.references.length, 1);
    const target = seen.reference = item.references[0].target;
    assert.deepEqual([target.domain, target.kind, target.entityId, target.title], ['wiki', 'page', wikiPage, 'Retry Policy']);
    assert.deepEqual(target.returnDestination, { domain: 'wiki', destination: 'page/' + wikiPage });
    assert.match(target.sourceRevision, /^wiki-c1:[0-9a-f]{64}$/);
    await ui.wait('resolved Wiki link', s => !!document.querySelector(s), available);
    return item;
  });
  await step('Open the linked article and confirm its body and return destination', async () => {
    await ui.click(available);
    await ui.wait('loaded Retry Policy and matching return pill', ({ title, commit }) =>
      !!document.querySelector('[data-rail-item=wiki][aria-current=page]') &&
      document.querySelector('.wiki-page-title:not([data-provisional])')?.textContent === 'Retry Policy' &&
      document.querySelector('.wiki-meta-commit code')?.title === commit &&
      document.querySelector('.wiki-article-body')?.innerText.includes('quokkaharbor') &&
      document.querySelector('.hq-return-label')?.textContent === 'Back to ' + title,
    { title, commit: report.wikiCommits.bl });
  });
  await ui.pair('wiki-reader', '.wiki-page-title');
  await step('Return from Wiki to the originating Work card without a write', async () => {
    await ui.click('button.hq-return-pill');
    await detail();
    await ui.wait('same linked record and active Work destination', s =>
      !!document.querySelector(s) && !!document.querySelector('[data-rail-item=work][aria-current=page]') &&
      !document.querySelector('.hq-return-pill:not([hidden])'), available);
    assert.deepEqual(await saved('returned', 5), linked);
    assertNoServiceMutations(social.ledger, 'Social before intentional saves');
  });
  await ui.capture('wiki-return', 'textarea.work-detail-title');
  await socialCalendar(ui, social, seen, step);
}

async function socialCalendar(ui, social, seen, step) {
  const title = 'Trail guide update';
  const body = 'New trail notes for the next edition.';
  const initial = await social.state();
  assert.deepEqual(initial.content, []);
  assert.ok(initial.features.includes('hq-editorial-timebox-v1'), 'Social needs editorial time support and timezone data');
  assert.equal(initial.publishing, undefined);
  assert.ok(!initial.features.includes('hq-publishing-simulator-v1'));
  const draft = await step('Save one undated Social draft', async () => {
    await openDomain(ui, 'social');
    await ui.click(section('social:library'));
    await ui.click('.soc-lib-empty button', 'New draft');
    await ui.fill('.soc-cmp .soc-field--title input', title);
    await ui.fill('.soc-cmp .soc-field--body textarea', body);
    assertNoServiceMutations(social.ledger, 'Before Save draft');
    await ui.click('.soc-savebar-actions button[aria-keyshortcuts="Control+S Meta+S"]');
    await ui.wait('Social save confirmed', () => !!document.querySelector('.soc-cmp .soc-save-status[data-state=saved]'));
    const { content } = await social.state();
    assert.equal(content.length, 1);
    assert.deepEqual([content[0].title, content[0].body, content[0].planned_date, content[0].planning_slot], [title, body, '', null]);
    return content[0];
  });
  const event = await step('Plan the draft in Calendar without publishing', async () => {
    await ui.click(section('social:calendar'));
    await ui.click(`.cal-tray [data-chip-id="${draft.id}"]`);
    await ui.click('.cal-check input[type=checkbox]');
    const day = await ui.read(() => document.querySelector('.cal-field input[type=date]').value);
    const timezone = await ui.read(() => Intl.DateTimeFormat().resolvedOptions().timeZone);
    assert.match(day, /^\d{4}-\d{2}-\d{2}$/);
    await ui.click('.hq-dialog-actions button', 'Save planning time');
    await ui.wait('dated draft in month', id => [...document.querySelectorAll('.cal-month [data-chip-id]')]
      .some(chip => chip.dataset.chipId === id && !chip.disabled), draft.id);
    await ui.click('.cal-bar .hq-calendar-views button', 'Month');
    const selector = eventBody(day, draft.id);
    await shownTime(ui, selector, title + ', 9:00 a.m.–9:30 a.m.');
    const state = await social.state();
    assert.equal(state.content.length, 1);
    const item = state.content[0];
    assert.deepEqual([item.id, item.title, item.body, item.version, item.planned_date, item.archived],
      [draft.id, title, body, draft.version + 1, day, 0]);
    assert.deepEqual(item.planning_slot, { start: '09:00', duration_minutes: 30, timezone });
    assert.deepEqual(state.runs, []);
    assert.equal(state.publishing, undefined);
    seen.social = { id: item.id, version: item.version, day, slot: item.planning_slot, runs: state.runs.length,
      features: state.features };
    return selector;
  });
  await ui.pair('social-calendar', event);
}
