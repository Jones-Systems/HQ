// Item detail panel. Choice fields save immediately with undo; text fields
// save on blur/Enter (notes also after a pause) and show their own saved
// state. If another device changed the same field, the owner's typed text is
// kept on screen and they choose which version wins. Typed text belongs to its
// item and is kept, also when the panel closes, until the server confirms it.

import { ApiError, NetworkError } from './api.js';
import { moveItem, patchItem, reportError, setArchived } from './actions.js';
import { openDateEditor } from './date-editor.js';
import {
  KIND_HINT, KIND_LABEL, PRECISION_LABEL, dateState, formatValue, periodBounds, relativeDays, viewerLocalTime,
} from './dates.js';
import { announce, button, clear, h, icon } from './dom.js';
import { registerDragType } from './drag.js';
import {
  HORIZONS, KINDS, MOTIVATIONS, PRIORITIES, REFERENCE_KINDS, REFERENCE_LABEL, STATUSES, areasOf, isOpen,
} from './model.js';
import { api } from './api.js';
import { displayZone, getItem, isPending, state } from './state.js';
import { confirmDialog, openMenu, segmented, selectControl, toast } from './ui.js';
import { ago } from './views/glance.js';

const NOTES_DEBOUNCE_MS = 1200;

let panel = null;
let currentId = null;
let signature = '';
const typed = new Map(); // item id -> Map(field key -> { text, over: the stored text it was typed over })
const writes = new Map(); // item id -> its last write
let notesTimer = null;
let ctxRef = null;
let historyOpen = false;

export function mountDetail(el, ctx) {
  panel = el;
  ctxRef = ctx;
  // Focus target of last resort when a re-render removes the focused control.
  panel.tabIndex = -1;
}

export function detailOpenId() {
  return currentId;
}

export function closeDetailPanel() {
  saveTyped(currentId);
  currentId = null;
  signature = '';
  historyOpen = false;
  panel.hidden = true;
  panel.replaceChildren();
  document.body.classList.remove('detail-open');
}

export function renderDetail(id, ctx) {
  ctxRef = ctx;
  if (!id) {
    if (currentId) closeDetailPanel();
    return;
  }
  const item = getItem(id);
  if (!item) {
    if (state.phase === 'ready') {
      if (currentId) closeDetailPanel();
      panel.hidden = false;
      document.body.classList.add('detail-open');
      panel.replaceChildren(h('div', { class: 'detail-missing' },
        h('p', { text: 'That item is not in the planning store.' }),
        button('Close', { onClick: () => ctx.closeItem() })));
    }
    return;
  }
  const sig = `${item.id}|${item.revision}|${isPending(item.id)}|${state.connection}|${state.items.length}`;
  if (id !== currentId) {
    saveTyped(currentId);
    historyOpen = false;
  } else if (sig === signature) {
    return;
  }
  const wasOpen = currentId === id;
  currentId = id;
  signature = sig;
  const focusInPanel = panel.contains(document.activeElement) && document.activeElement !== panel;
  const focus = captureFocus();
  const scroll = panel.querySelector('.detail-scroll')?.scrollTop || 0;
  build(item, ctx);
  panel.hidden = false;
  document.body.classList.add('detail-open');
  if (focus) restoreFocus(focus);
  else if (!wasOpen) panel.querySelector('.detail-title')?.focus({ preventScroll: true });
  else if (focusInPanel) panel.focus({ preventScroll: true });
  const sc = panel.querySelector('.detail-scroll');
  if (sc && wasOpen) sc.scrollTop = scroll;
}

function captureFocus() {
  const el = document.activeElement;
  if (!el || !panel.contains(el) || !el.dataset.field) return null;
  return { key: el.dataset.field, start: el.selectionStart, end: el.selectionEnd };
}

function restoreFocus({ key, start, end }) {
  const el = panel.querySelector(`[data-field="${CSS.escape(key)}"]`);
  if (!el) {
    panel.focus({ preventScroll: true });
    return;
  }
  el.focus({ preventScroll: true });
  if (typeof start === 'number' && el.setSelectionRange) {
    try { el.setSelectionRange(start, end); } catch { /* not a text control */ }
  }
}

function setSaveState(id, text, kind = '') {
  const el = id === currentId && panel.querySelector('.detail-save');
  if (!el) return;
  el.className = `detail-save ${kind}`;
  el.textContent = text;
}

/** Nothing is on its way any more. */
function showSaved(id, text = 'All changes saved', kind = '') {
  if (hasUnsaved(id)) setSaveState(id, 'Unsaved', 'is-dirty');
  else setSaveState(id, text, kind);
}

// ----------------------------------------------------------------- saving

const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

/** One item's writes go out one after another, each with the revision the one before it left. */
function inOrder(id, write) {
  const next = (writes.get(id) ?? Promise.resolve()).then(() => write());
  writes.set(id, next.catch(() => {}));
  return next;
}

/**
 * Save one field. `change` is the new value, or a function that makes it from the stored one as it is when the request
 * goes out; such an edit fits any version, so only a plain value asks when another device changed the same field.
 */
function saveField({ id }, key, change, options) {
  return inOrder(id, () => {
    const before = getItem(id)?.[key];
    return send(id, key, change, { ...options, again: () => {
      if (typeof change !== 'function' && !same(getItem(id)?.[key], before)) {
        askWhich(id, options.label, () => saveField({ id }, key, change, { label: options.label }));
        return false;
      }
      return send(id, key, change, options);
    } });
  });
}

/** `again` runs once when the item had changed: the latest version is here by then, and perhaps only another field differs. */
async function send(id, key, change, { label, undo = false, message = null, onConfirmed = null, onFailed = null, again = null }) {
  const item = getItem(id);
  if (!item) return false;
  const value = typeof change === 'function' ? change(item[key]) : change;
  if (same(item[key], value)) {
    onConfirmed?.();
    return true;
  }
  setSaveState(id, 'Saving…', 'is-saving');
  let unanswered = false;
  try {
    await patchItem(item, { [key]: value }, {
      label, undo, message, report: false, onConfirmed, onRejected: () => { if (unanswered) onFailed?.(); },
    });
    showSaved(id, 'Saved', 'is-saved');
    return true;
  } catch (err) {
    if (again && err instanceof ApiError && err.code === 'revision_conflict') return again();
    unanswered = err instanceof NetworkError;
    if (!unanswered) onFailed?.();
    setSaveState(id, unanswered ? 'Not confirmed yet' : 'Not saved', 'is-error');
    reportError(err, label);
    return false;
  }
}

/** Another device changed what the person was changing: they choose. */
function askWhich(id, label, keepMine, useTheirs = () => {}) {
  if (id !== currentId) {
    toast(`${label}: changed elsewhere`, { kind: 'error', detail: 'This item was edited on another device or tab. Open it to see the latest version.' });
    return;
  }
  setSaveState(id, 'Changed elsewhere', 'is-error');
  const host = panel.querySelector('.detail-conflict');
  const choose = (choice) => async () => {
    host.hidden = true;
    await choice();
    if (id !== currentId) return;
    signature = '';
    renderDetail(id, ctxRef);
  };
  host.hidden = false;
  host.dataset.about = '';
  host.replaceChildren(
    h('div', { class: 'conflict-text' }, icon('alert', { size: 16 }),
      h('span', { text: `${label} was changed on another device. Your version is still shown.` })),
    h('div', { class: 'conflict-actions' },
      button('Keep mine', { kind: 'primary', onClick: choose(keepMine) }),
      button('Use theirs', { onClick: choose(useTheirs) })));
}

// ------------------------------------------------------------- typed text

const TEXT_LABEL = { title: 'Title', area: 'Area', notes: 'Notes' };
const isStep = (key) => key.startsWith('step:');
/** False for the boxes that add something new; they start empty. */
const isStored = (key) => key in TEXT_LABEL || isStep(key);
const cleaned = (key, text) => (key === 'notes' ? text : text.trim());

function typedIn(id) {
  if (!typed.has(id)) typed.set(id, new Map());
  return typed.get(id);
}

function storedText(item, key) {
  if (isStep(key)) return item.next_steps.find((s) => `step:${s.id}` === key)?.text ?? '';
  return isStored(key) ? item[key] ?? '' : key === 'ref-kind' ? 'url' : '';
}

const shownText = (item, key) => typedIn(item.id).get(key)?.text ?? storedText(item, key);

function keepTyped(item, key, text) {
  const texts = typedIn(item.id);
  texts.set(key, { text, over: texts.has(key) ? texts.get(key).over : storedText(getItem(item.id) ?? item, key) });
  if (isStored(key)) setSaveState(item.id, 'Unsaved', 'is-dirty');
}

/** Stored fields of the item whose typed text the server does not have. */
function unsavedKeys(item) {
  return [...typedIn(item.id)].filter(([key, entry]) => isStored(key) && cleaned(key, entry.text) !== storedText(item, key)).map(([key]) => key);
}

function hasUnsaved(id) {
  const item = getItem(id);
  return Boolean(item) && unsavedKeys(item).length > 0;
}

const changedElsewhere = (item, key) => {
  const entry = typedIn(item.id).get(key);
  const stored = storedText(item, key);
  return Boolean(entry) && stored !== entry.over && stored !== cleaned(key, entry.text);
};

function askAboutText(id, key) {
  const texts = typedIn(id);
  const host = id === currentId && panel.querySelector('.detail-conflict');
  // Already asking: the buttons stay, because the person may be pressing one of them.
  if (host && !host.hidden && host.dataset.about === key) return;
  askWhich(id, isStep(key) ? 'Next step' : TEXT_LABEL[key], () => {
    const item = getItem(id);
    if (item && texts.has(key)) texts.set(key, { text: texts.get(key).text, over: storedText(item, key) });
    return saveText(id, key);
  }, () => texts.delete(key));
  if (host) host.dataset.about = key;
}

/** Save what is typed in one field by the time its turn comes; the text is kept until the server confirms it. */
function saveText(id, key) {
  return inOrder(id, () => storeText(id, key));
}

async function storeText(id, key, retry = true) {
  const item = getItem(id);
  const texts = typedIn(id);
  const sent = texts.get(key);
  if (!item || !sent) return true;
  const value = cleaned(key, sent.text);
  if (value === storedText(item, key)) {
    texts.delete(key);
    showSaved(id);
    return true;
  }
  if (changedElsewhere(item, key)) {
    askAboutText(id, key);
    return false;
  }
  const step = (s) => `step:${s.id}` === key;
  const change = !isStep(key) ? value || (key === 'area' ? null : '') : (steps) => {
    if (!value) return steps.filter((s) => !step(s));
    // Removed on another device, and the person chose to keep it.
    if (!steps.some(step)) return [...steps, { text: value, done: false }];
    return steps.map((s) => (step(s) ? { ...s, text: value } : s));
  };
  return send(id, isStep(key) ? 'next_steps' : key, change, {
    label: isStep(key) ? 'Next step' : TEXT_LABEL[key],
    undo: key === 'area',
    again: retry && (() => {
      if (texts.get(key) === sent) return storeText(id, key, false);
      // Changed since it was sent: the pause after typing, or leaving the field, saves the words as they are then.
      showSaved(id);
      return false;
    }),
    onConfirmed: (result) => {
      if (texts.get(key) === sent) texts.delete(key);
      // More was typed meanwhile, now over what the server has just stored (it may tidy the text).
      else if (texts.has(key)) texts.set(key, { text: texts.get(key).text, over: storedText(result?.item ?? getItem(id), key) });
    },
  });
}

/** Leaving an item saves what is still typed in it. */
function saveTyped(id) {
  clearTimeout(notesTimer);
  notesTimer = null;
  const item = id && getItem(id);
  if (!item) return;
  // An empty title cannot be saved, so the stored one stays.
  if (typedIn(id).has('title') && !shownText(item, 'title').trim()) typedIn(id).delete('title');
  for (const key of unsavedKeys(item)) saveText(id, key);
}

// ------------------------------------------------------------------ build

function build(item, ctx) {
  const offline = state.connection === 'offline';
  const unsaved = hasUnsaved(item.id);
  const root = h('div', { class: 'detail-inner' });

  // Header
  const head = h('header', { class: 'detail-head' },
    button('Close details', { icon: 'x', iconOnly: true, kind: 'ghost', onClick: () => ctx.closeItem(), attrs: { 'data-detail-close': '', dataset: { field: 'close' } } }),
    h('span', { class: ['detail-save', isPending(item.id) ? 'is-saving' : !offline && unsaved && 'is-dirty'], role: 'status', text: isPending(item.id) ? 'Saving…' : offline ? 'Offline — read only' : unsaved ? 'Unsaved' : 'All changes saved' }),
    h('div', { class: 'detail-head-actions' },
      button('More actions', { icon: 'more', iconOnly: true, kind: 'ghost', onClick: (e) => moreMenu(item, e.currentTarget), attrs: { dataset: { field: 'more' } } })));
  root.append(head);

  const scroll = h('div', { class: 'detail-scroll' });
  const conflict = h('div', { class: 'detail-conflict', role: 'alert', hidden: true });
  scroll.append(conflict);

  if (item.archived_at) {
    scroll.append(h('div', { class: 'banner banner-muted' }, icon('archive', { size: 16 }),
      h('span', { text: 'Archived. Hidden from the board, calendar and glance.' }),
      button('Restore', { kind: 'subtle', onClick: () => inOrder(item.id, () => setArchived(item, false)).catch(() => {}) })));
  }
  if (item.is_example) {
    scroll.append(h('div', { class: 'banner banner-example' }, icon('sparkle', { size: 16 }),
      h('span', { text: 'Example item — not one of your records. Remove all examples from Data & settings.' })));
  }

  // Title
  const title = h('textarea', {
    class: 'detail-title', rows: 1, maxLength: 200, 'aria-label': 'Title', disabled: offline,
    dataset: { field: 'title' }, value: shownText(item, 'title'), enterkeyhint: 'done',
  });
  autosize(title);
  title.addEventListener('input', () => { keepTyped(item, 'title', title.value); autosize(title); });
  title.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') { e.preventDefault(); title.blur(); }
    if (e.key === 'Escape' && typedIn(item.id).has('title')) { e.stopPropagation(); typedIn(item.id).delete('title'); title.value = item.title; showSaved(item.id); }
  });
  title.addEventListener('blur', () => {
    if (!typedIn(item.id).has('title')) return;
    if (!title.value.trim()) {
      toast('A title is required.', { kind: 'error' });
      title.value = item.title;
      typedIn(item.id).delete('title');
      return;
    }
    saveText(item.id, 'title');
  });
  scroll.append(h('div', { class: 'detail-title-row' }, h('span', { class: 'detail-kind' }, icon(KINDS.find((k) => k.id === item.kind)?.icon || 'idea', { size: 20 })), title));

  // Status chips
  // Toggle buttons rather than radios: each is its own tab stop and there is
  // no arrow-key roving, which the radio pattern would promise.
  const statusRow = h('div', { class: 'status-picker', role: 'group', 'aria-label': 'Status' });
  for (const s of STATUSES) {
    const on = item.status === s.id;
    statusRow.append(h('button', {
      type: 'button', 'aria-pressed': String(on), disabled: offline, dataset: { field: `status:${s.id}` },
      class: ['status-option', `st-${s.id}`, on && 'is-selected'], title: s.hint,
      on: { click: () => { if (!on) inOrder(item.id, () => moveItem(item, s.id, { place: 'top' })).catch(() => {}); } },
    }, h('span', { class: 'st-dot', 'aria-hidden': 'true' }), s.label));
  }
  scroll.append(group('Status', statusRow));

  const props = h('div', { class: 'prop-grid' });
  props.append(prop('Why', choice('motivation', MOTIVATIONS, item, offline)));
  props.append(prop('Horizon', choice('horizon', HORIZONS, item, offline)));
  props.append(prop('Kind', choice('kind', KINDS, item, offline, { required: true })));
  props.append(prop('Priority', choice('priority', PRIORITIES, item, offline)));
  const area = h('input', {
    type: 'text', class: 'input', maxLength: 40, list: 'area-options', disabled: offline, placeholder: 'e.g. Home, Health, Work',
    dataset: { field: 'area' }, value: shownText(item, 'area'), 'aria-label': 'Area', autocomplete: 'off',
  });
  ensureAreaList();
  area.addEventListener('input', () => keepTyped(item, 'area', area.value));
  area.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); area.blur(); } });
  area.addEventListener('change', () => saveText(item.id, 'area'));
  // After a re-render the browser sees no change to this new box, so leaving it saves too.
  area.addEventListener('blur', () => saveText(item.id, 'area'));
  props.append(prop('Area', area));
  scroll.append(props);

  // Dates
  const dates = h('section', { class: 'detail-section' });
  dates.append(sectionHead('Dates', 'calendar', button('Add date', {
    icon: 'plus', kind: 'subtle', disabled: offline, onClick: () => openDateEditor({ item: getItem(item.id) }),
    attrs: { dataset: { field: 'add-date' } },
  })));
  if (!item.dates.length) {
    dates.append(h('p', { class: 'muted small', text: 'No dates. That is fine — unscheduled is a normal state.' }));
  }
  const zone = displayZone();
  const sorted = [...item.dates].sort((a, b) => (periodBounds(a.precision, a.value)?.[0] || '').localeCompare(periodBounds(b.precision, b.value)?.[0] || ''));
  for (const entry of sorted) {
    const st = dateState(entry, ctx.today, isOpen(item));
    const bounds = periodBounds(entry.precision, entry.value);
    const rel = entry.precision === 'day' && bounds ? relativeDays(ctx.today, bounds[0]) : st === 'current' ? 'this period' : '';
    const localText = viewerLocalTime(entry, zone);
    const row = h('div', { class: ['date-row', `dk-${entry.kind}`, `ds-${st}`] },
      h('span', { class: 'date-kind', title: KIND_HINT[entry.kind] }, icon(entry.kind, { size: 16 }), KIND_LABEL[entry.kind]),
      h('div', { class: 'date-main' },
        h('div', { class: 'date-value', text: formatValue(entry, ctx.today) }),
        h('div', { class: 'date-sub' },
          h('span', { text: [PRECISION_LABEL[entry.precision], entry.tz, rel, st === 'overdue' ? 'overdue' : st === 'passed' && entry.kind === 'target' ? 'target passed' : ''].filter(Boolean).join(' · ') }),
          localText ? h('span', { text: ` · ${localText} for you` }) : ''),
        entry.note ? h('div', { class: 'date-note', text: entry.note }) : ''),
      button('Edit date', {
        icon: 'edit', iconOnly: true, kind: 'ghost', disabled: offline,
        onClick: () => openDateEditor({ item: getItem(item.id), entry }),
        attrs: { dataset: { field: `edit-date:${entry.id}` } },
      }));
    dates.append(row);
  }
  scroll.append(dates);

  // Next steps
  scroll.append(stepsSection(item, offline));

  // Notes
  const notes = h('textarea', {
    class: 'input notes', rows: 5, maxLength: 20000, disabled: offline, placeholder: 'Background, ideas, links in prose…',
    dataset: { field: 'notes' }, value: shownText(item, 'notes'), 'aria-label': 'Notes',
  });
  autosize(notes, 120);
  notes.addEventListener('input', () => {
    keepTyped(item, 'notes', notes.value);
    autosize(notes, 120);
    clearTimeout(notesTimer);
    notesTimer = setTimeout(() => saveText(item.id, 'notes'), NOTES_DEBOUNCE_MS);
  });
  notes.addEventListener('blur', () => { clearTimeout(notesTimer); saveText(item.id, 'notes'); });
  scroll.append(h('section', { class: 'detail-section' }, sectionHead('Notes', 'note'), notes));

  // References
  scroll.append(referencesSection(item, offline));

  // Meta & history
  const meta = h('section', { class: 'detail-section detail-meta' });
  meta.append(h('p', { class: 'muted small', text: `Created ${ago(item.created_at)} · updated ${ago(item.updated_at)} · revision ${item.revision}` }));
  const histBtn = button(historyOpen ? 'Hide history' : 'Show history', { icon: 'history', kind: 'ghost', attrs: { 'aria-expanded': String(historyOpen), dataset: { field: 'history' } } });
  const histHost = h('div', { class: 'history', hidden: !historyOpen });
  histBtn.addEventListener('click', () => {
    historyOpen = !historyOpen;
    histHost.hidden = !historyOpen;
    histBtn.setAttribute('aria-expanded', String(historyOpen));
    histBtn.querySelector('span').textContent = historyOpen ? 'Hide history' : 'Show history';
    if (historyOpen) loadHistory(item.id, histHost);
  });
  if (historyOpen) loadHistory(item.id, histHost);
  meta.append(histBtn, histHost);
  scroll.append(meta);

  root.append(scroll);
  panel.replaceChildren(root);
  const asking = unsavedKeys(item).find((key) => changedElsewhere(item, key));
  if (asking && !offline) askAboutText(item.id, asking);
}

function ensureAreaList() {
  let list = document.getElementById('area-options');
  if (!list) {
    list = h('datalist', { id: 'area-options' });
    document.body.append(list);
  }
  clear(list);
  for (const a of areasOf(state.items)) list.append(h('option', { value: a }));
}

const CHOICE_LABEL = { motivation: 'Why', horizon: 'Horizon', kind: 'Kind', priority: 'Priority' };

function choice(key, options, item, offline, { required = false } = {}) {
  const control = segmented({
    name: key, label: CHOICE_LABEL[key], compact: true, allowNone: !required,
    options: options.map((o) => ({ id: o.id, label: o.label, hint: o.hint, icon: key === 'kind' ? o.icon : null })),
    value: item[key],
    onChange: (v) => saveField(item, key, v, { label: CHOICE_LABEL[key], undo: true }),
  });
  control.querySelectorAll('button').forEach((b) => {
    b.dataset.field = `${key}:${b.dataset.value}`;
    if (offline) b.disabled = true;
  });
  return control;
}

function prop(label, control) {
  return h('div', { class: 'prop' }, h('span', { class: 'prop-label', text: label }), control);
}

function group(label, control) {
  return h('div', { class: 'prop prop-wide' }, h('span', { class: 'prop-label', text: label }), control);
}

function sectionHead(title, iconName, action = null) {
  return h('div', { class: 'detail-section-head' },
    h('h3', null, icon(iconName, { size: 16 }), h('span', { text: title })), action || '');
}

function autosize(el, min = 0) {
  requestAnimationFrame(() => {
    el.style.height = 'auto';
    el.style.height = `${Math.max(min, el.scrollHeight)}px`;
  });
}

// ------------------------------------------------------------- next steps

function stepsSection(item, offline) {
  const sec = h('section', { class: 'detail-section' });
  const done = item.next_steps.filter((s) => s.done).length;
  sec.append(sectionHead('Next steps', 'steps', item.next_steps.length
    ? h('span', { class: 'muted small', text: `${done} of ${item.next_steps.length} done` }) : null));
  const list = h('ol', { class: 'steps-list', dataset: { stepList: item.id } });
  item.next_steps.forEach((step, index) => {
    const key = `step:${step.id}`;
    const check = h('input', {
      type: 'checkbox', checked: step.done, disabled: offline, 'aria-label': `Done: ${step.text}`, dataset: { field: `step-done:${step.id}` },
      on: {
        change: () => {
          const done = check.checked;
          saveField(item, 'next_steps', (steps) => steps.map((s) => (s.id === step.id ? { ...s, done } : s)), { label: 'Next step' });
        },
      },
    });
    const text = h('input', {
      type: 'text', class: ['step-text', step.done && 'is-done'], value: shownText(item, key), maxLength: 300,
      disabled: offline, dataset: { field: key }, 'aria-label': `Step ${index + 1}`,
    });
    text.addEventListener('input', () => keepTyped(item, key, text.value));
    text.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') { e.preventDefault(); text.blur(); }
    });
    text.addEventListener('blur', () => saveText(item.id, key));
    const handle = h('span', { class: 'step-grip', title: 'Drag to reorder, or Alt+↑/↓', 'aria-hidden': 'true' }, icon('grip', { size: 14 }));
    const li = h('li', {
      class: 'step', dataset: { stepId: step.id, ...(offline ? {} : { dragType: 'step', id: item.id }) },
    }, handle, check, text,
    button('Remove step', {
      icon: 'x', iconOnly: true, kind: 'ghost', disabled: offline,
      onClick: () => {
        // These words may still be on their way from here, so finding them stored is no change from elsewhere.
        const mine = typedIn(item.id).get(key)?.text;
        typedIn(item.id).delete(key);
        removeStep(item.id, step.id, [step.text, mine]);
      },
    }));
    text.addEventListener('keydown', (e) => {
      if (!e.altKey || (e.key !== 'ArrowUp' && e.key !== 'ArrowDown')) return;
      e.preventDefault();
      reorderStep(item, step.id, e.key === 'ArrowUp' ? -1 : 1);
    });
    list.append(li);
  });
  sec.append(list);
  const add = h('input', {
    type: 'text', class: 'input', maxLength: 300, placeholder: 'Add a next step and press Enter', disabled: offline,
    dataset: { field: 'new-step' }, value: shownText(item, 'new-step'), 'aria-label': 'New next step',
  });
  add.addEventListener('input', () => keepTyped(item, 'new-step', add.value));
  add.addEventListener('keydown', (e) => {
    if (e.key !== 'Enter') return;
    e.preventDefault();
    const value = add.value.trim();
    if (!value) return;
    saveField(item, 'next_steps', (steps) => [...steps, { text: value, done: false }], { label: 'Next step', onFailed: takeDrafts(item, ['new-step']) });
  });
  sec.append(add);
  return sec;
}

/** Removes a step, but asks first when its words are none of those `seen` here. */
function removeStep(id, stepId, seen) {
  const attempt = async (retry = true) => {
    const now = getItem(id)?.next_steps.find((s) => s.id === stepId)?.text;
    if (now !== undefined && !seen.some((text) => text?.trim().split(/\s+/).join(' ') === now)) {
      showSaved(id);
      // Not awaited: the item's other changes are saved while the question is open.
      confirmDialog({ title: 'Remove this step?', message: `It was changed on another device. It now says “${now}”.`, confirmLabel: 'Remove', danger: true })
        .then((yes) => yes && removeStep(id, stepId, [now]));
      return false;
    }
    return send(id, 'next_steps', (steps) => steps.filter((s) => s.id !== stepId), {
      label: 'Remove step', undo: true, message: 'Step removed.', again: retry && (() => attempt(false)),
    });
  };
  return inOrder(id, attempt);
}

/** Empties boxes that add something new; the returned function puts the text back, unless something new is typed there. */
function takeDrafts(item, keys) {
  const texts = typedIn(item.id);
  const taken = keys.map((key) => [key, texts.get(key)]);
  const show = (key, text) => {
    const el = item.id === currentId && panel.querySelector(`[data-field="${CSS.escape(key)}"]`);
    if (el) el.value = text;
  };
  for (const key of keys) { texts.delete(key); show(key, storedText(item, key)); }
  return () => {
    if (keys.some((key) => texts.get(key)?.text)) return;
    for (const [key, entry] of taken) if (entry) { texts.set(key, entry); show(key, entry.text); }
  };
}

async function reorderStep(item, stepId, delta) {
  let position = 0;
  const ok = await saveField(item, 'next_steps', (steps) => {
    const i = steps.findIndex((s) => s.id === stepId);
    const to = i + delta;
    if (i < 0 || to < 0 || to >= steps.length) return steps;
    position = to + 1;
    const next = [...steps];
    [next[i], next[to]] = [next[to], next[i]];
    return next;
  }, { label: 'Reorder steps', undo: true, message: 'Steps reordered.' });
  if (ok && position) announce(`Step moved to position ${position}.`);
}

let stepIndicator = null;
registerDragType('step', {
  findTarget(el, x, y, payload, source) {
    const list = source.parentElement;
    const row = el.closest('.step');
    if (!row || row.parentElement !== list) {
      if (!list.contains(el)) return null;
    }
    const rows = [...list.querySelectorAll('.step')].filter((r) => r !== source);
    let index = rows.findIndex((r) => {
      const rect = r.getBoundingClientRect();
      return y < rect.top + rect.height / 2;
    });
    if (index < 0) index = rows.length;
    return { list, rows, index };
  },
  indicate(target) {
    stepIndicator?.classList.remove('drop-before', 'drop-after');
    stepIndicator = null;
    if (!target) return null;
    const row = target.rows[target.index] || target.rows[target.rows.length - 1];
    if (row) {
      stepIndicator = row;
      row.classList.add(target.rows[target.index] ? 'drop-before' : 'drop-after');
    }
    return 'Reorder step';
  },
  onEnd() {
    stepIndicator?.classList.remove('drop-before', 'drop-after');
    stepIndicator = null;
  },
  drop(target, payload, source) {
    const item = getItem(payload.id);
    if (!item) return;
    const moving = source.dataset.stepId;
    const beforeId = target.rows[target.index]?.dataset.stepId;
    saveField(item, 'next_steps', (steps) => {
      const step = steps.find((s) => s.id === moving);
      if (!step) return steps;
      const next = steps.filter((s) => s.id !== moving);
      const before = next.findIndex((s) => s.id === beforeId);
      next.splice(before < 0 ? next.length : before, 0, step);
      return next;
    }, { label: 'Reorder steps', undo: true, message: 'Steps reordered.' });
  },
});

// ------------------------------------------------------------- references

function referencesSection(item, offline) {
  const sec = h('section', { class: 'detail-section' });
  sec.append(sectionHead('References', 'link'));
  sec.append(h('p', { class: 'muted small', text: 'Static links and labels for context. They never start or change anything elsewhere.' }));
  const list = h('ul', { class: 'refs' });
  for (const ref of item.references) {
    const label = ref.kind === 'hq'
      ? h('span', { class: 'ref-label', text: `Linked in HQ: ${ref.target.title}` })
      : ref.url
      ? h('a', { href: ref.url, target: '_blank', rel: 'noopener noreferrer', class: 'ref-link' }, h('span', { text: ref.label }), icon('external', { size: 13 }))
      : h('span', { class: 'ref-label', text: ref.label });
    list.append(h('li', { class: 'ref' },
      h('span', { class: 'ref-kind', text: REFERENCE_LABEL[ref.kind] || ref.kind }), label,
      ref.url && ref.url !== ref.label ? refHost(ref.url) : '',
      button('Remove reference', {
        icon: 'x', iconOnly: true, kind: 'ghost', disabled: offline,
        onClick: () => saveField(item, 'references', (refs) => refs.filter((r) => r.id !== ref.id), { label: 'Remove reference', undo: true, message: 'Reference removed.' }),
      })));
  }
  sec.append(list);
  const kind = selectControl(REFERENCE_KINDS, shownText(item, 'ref-kind'));
  kind.setAttribute('aria-label', 'Reference kind');
  const label = h('input', { type: 'text', class: 'input', placeholder: 'Label', maxLength: 200, 'aria-label': 'Reference label', disabled: offline, dataset: { field: 'ref-label' }, value: shownText(item, 'ref-label') });
  const url = h('input', { type: 'url', class: 'input', placeholder: 'https://… (optional)', maxLength: 2000, 'aria-label': 'Reference link', disabled: offline, inputmode: 'url', dataset: { field: 'ref-url' }, value: shownText(item, 'ref-url') });
  kind.dataset.field = 'ref-kind';
  kind.addEventListener('change', () => keepTyped(item, 'ref-kind', kind.value));
  label.addEventListener('input', () => keepTyped(item, 'ref-label', label.value));
  url.addEventListener('input', () => keepTyped(item, 'ref-url', url.value));
  const add = button('Add', {
    icon: 'plus', kind: 'subtle', disabled: offline,
    onClick: () => {
      const l = label.value.trim();
      const u = url.value.trim();
      if (!l && !u) { label.focus(); return; }
      if (u && !/^https?:\/\//i.test(u)) { toast('Links must start with http:// or https://', { kind: 'error' }); url.focus(); return; }
      const added = { kind: kind.value, label: l || u, url: u };
      saveField(item, 'references', (refs) => [...refs, added], { label: 'Reference', onFailed: takeDrafts(item, ['ref-kind', 'ref-label', 'ref-url']) });
    },
  });
  sec.append(h('div', { class: 'ref-form' }, kind, label, url, add));
  return sec;
}

// Stored URLs passed the server's check but may still be unparseable here
// (for example a non-numeric port); the host hint is optional.
function refHost(url) {
  try {
    return h('span', { class: 'ref-url', text: new URL(url).host });
  } catch {
    return '';
  }
}

// ---------------------------------------------------------------- history

async function loadHistory(id, host) {
  host.replaceChildren(h('p', { class: 'muted small', text: 'Loading history…' }));
  try {
    const { history } = await api.history(id);
    host.replaceChildren();
    if (!history.length) host.append(h('p', { class: 'muted small', text: 'No history yet.' }));
    const list = h('ol', { class: 'history-list' });
    for (const entry of history) list.append(h('li', null, h('span', { class: 'history-when', text: ago(entry.at) }), h('span', { text: describeHistory(entry) })));
    host.append(list);
  } catch (err) {
    host.replaceChildren(h('p', { class: 'form-error', text: `History unavailable: ${err.message}` }));
  }
}

const STATUS_NAMES = Object.fromEntries(STATUSES.map((s) => [s.id, s.label]));
export function describeHistory(entry) {
  const d = entry.detail && typeof entry.detail === 'object' ? entry.detail : {};
  switch (entry.action) {
    case 'created': return d.example ? 'Example item created' : 'Created';
    case 'moved': return `Moved ${STATUS_NAMES[d.changes?.status?.[0]] || ''} → ${STATUS_NAMES[d.changes?.status?.[1]] || ''}`;
    case 'reordered': return 'Reordered on the board';
    case 'archived': return 'Archived';
    case 'restored': return 'Restored from archive';
    case 'reviewed': return 'Marked as reviewed';
    case 'imported': return 'Imported';
    default: {
      const parts = [];
      const changes = d.changes && typeof d.changes === 'object' ? d.changes : {};
      for (const [field, change] of Object.entries(changes)) {
        // Imported history may carry any JSON here; only [from, to] pairs are described.
        if (!Array.isArray(change)) continue;
        const to = change[1];
        parts.push(`${field === 'motivation' ? 'why' : field} → ${field === 'status' ? STATUS_NAMES[to] : (to ?? 'none')}`);
      }
      const others = (Array.isArray(d.fields) ? d.fields : []).map(String).filter((f) => !(f in changes) && f !== 'dates');
      if (others.length) parts.push(`edited ${others.map((f) => f.replace('_', ' ')).join(', ')}`);
      if (Array.isArray(d.dates)) parts.push(...d.dates.map(String));
      return parts.join('; ') || 'Updated';
    }
  }
}

// ------------------------------------------------------------------- menu

function moreMenu(item, anchor) {
  const latest = getItem(item.id);
  openMenu({
    anchor,
    label: 'Item actions',
    entries: [
      {
        label: 'Copy link to this item', icon: 'link',
        onSelect: async () => {
          const url = `${location.origin}${location.pathname}#/${ctxRef.view()}?item=${encodeURIComponent(item.id)}`;
          try { await navigator.clipboard.writeText(url); toast('Link copied.', { timeout: 2500 }); } catch { toast(url, { timeout: 10000 }); }
        },
      },
      { label: 'Add date…', icon: 'calendar', disabled: state.connection === 'offline', onSelect: () => openDateEditor({ item: getItem(item.id) }) },
      { separator: true },
      latest.archived_at
        ? { label: 'Restore from archive', icon: 'restore', onSelect: () => inOrder(item.id, () => setArchived(item, false)).catch(() => {}) }
        : {
          label: 'Archive', icon: 'archive', disabled: state.connection === 'offline',
          onSelect: async () => {
            try {
              await inOrder(item.id, () => setArchived(item, true));
              ctxRef.closeItem();
            } catch { /* reported */ }
          },
        },
    ],
  });
}
