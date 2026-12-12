import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

// Layout rules that only a browser can show, pinned as text so a later edit cannot quietly undo them. Each one was
// checked in the real app at 1440 and 760 px (overhaul layer D); these tests guard the rule, not the pixels.

const calendar = readFileSync('modules/work/views/calendar.css', 'utf8');
const board = readFileSync('modules/work/board/board.css', 'utf8');
const nav = readFileSync('modules/work/nav/nav.css', 'utf8');
const list = readFileSync('modules/work/views/list.css', 'utf8');
const timeline = readFileSync('modules/work/views/timeline.css', 'utf8');

describe('Work calendar layout', () => {
  it('measures the calendar, not the window, and stacks the side tray under the grid when it is narrow', () => {
    expect(calendar).toMatch(/\.wv-cal \{[^}]*container: wv-cal \/ inline-size/u);
    expect(calendar).toMatch(/@container wv-cal \(max-width: 640px\) \{[^}]*\.wv-cal-layout \{ grid-template-columns: minmax\(0, 1fr\);/u);
    expect(calendar).toMatch(/\.wv-cal-divider \{ display: none; \}/u);
  });

  it('wraps month and all-day chip titles to up to three lines instead of cutting them at one', () => {
    expect(calendar).toMatch(/\.wv-day \.wv-chip-title[^{]*\{[^}]*white-space: normal[^}]*-webkit-line-clamp: 3/u);
    expect(calendar).toMatch(/\.wv-day \.wv-chip-time \+ \.wv-chip-title \{ flex: 1 1 100%; \}/u);
  });

  it('shows the overdue flag as "!" in the week grid and the month cell, where there is no room for the word', () => {
    expect(calendar).toMatch(/\.wv-day \.wv-chip-flag, \.wv-time-grid \.wv-chip-flag \{ font-size: 0; \}/u);
  });
});

describe('Status board layout', () => {
  it('lets a card chip wrap onto a second line rather than clip its label at the card edge', () => {
    expect(board).toMatch(/\.work-chips \.wk-chip \{[^}]*white-space: normal/u);
  });

  it('shares the width between columns so all of them fit at 1440 px without a nested scroller', () => {
    expect(board).toMatch(/\.work-col \{[^}]*flex: 1 1 0; min-width: 168px; max-width: 320px/u);
    expect(board).toMatch(/\.work-col--rail \{ flex: 0 0 44px;/u);
  });

  it('clips the columns wrap so the scroller\'s side margins never add a sideways scroll to the page', () => {
    expect(board).toMatch(/\.work-columns-wrap \{[^}]*overflow-x: clip/u);
  });

  it('lets a narrow column keep its title room: hover tools float over the corner, but only where there is a pointer', () => {
    expect(board).toMatch(/\.work-col \{[^}]*container: work-col \/ inline-size/u);
    expect(board).toMatch(/@media \(hover: hover\) \{\s*@container work-col \(max-width: 230px\) \{[\s\S]*?\.work-card-tools \{ position: absolute;/u);
  });
});

describe('navigation, List and Timeline', () => {
  it('hides the key hint while a count is shown so a digit never sits against a number', () => {
    expect(nav).toMatch(/\.wd-nav-trail:has\(\.wd-nav-count\) \.wd-nav-key \{ opacity: 0; \}/u);
    expect(nav).toMatch(/\.wd-nav-item:hover \.wd-nav-key, \.wd-nav-item:focus-visible \.wd-nav-key \{ opacity: 1; \}/u);
  });

  it('reserves the save indicator\'s slot so the first edit does not move the bar', () => {
    expect(nav).toMatch(/\.wd-status \{[^}]*min-inline-size: [1-9][^}]*min-block-size/u);
  });

  it('keeps the filters level with the capture field while the capture panel is open', () => {
    expect(nav).toMatch(/\.wd-topbar \{[^}]*align-items: flex-start;/u);
    expect(nav).toMatch(/\.wd-topbar \.wd-filter-toggle \{ min-height: var\(--hq-size-control-md/u);
  });

  it('lets a List date chip wrap onto a second line rather than cut its date off', () => {
    expect(list).toMatch(/\.wl-table \.wv-date \{[^}]*white-space: normal/u);
  });

  it('keeps List titles on one line at 1440 px: columns drop before the title shrinks', () => {
    expect(list).toMatch(/@container[^{]*\(max-width: 1260px\)/u);
  });

  it('keeps the Timeline label column wide enough at 760 px for two lines of title, and the table at least as wide as its columns', () => {
    const m = /@media \(max-width: 960px\) \{[\s\S]*?\.wv-tl \{ --wv-tl-label: (\d+)px; --wv-tl-dates: (\d+)px; min-width: (\d+)px; \}/u.exec(timeline);
    expect(m).not.toBeNull();
    const [label, dates, min] = [Number(m![1]), Number(m![2]), Number(m![3])];
    expect(label).toBeGreaterThanOrEqual(240);
    expect(min).toBeGreaterThanOrEqual(label + 480 + dates);
  });

  it('wraps the Timeline date text at the narrow breakpoint instead of ending it with an ellipsis', () => {
    expect(timeline).toMatch(/@media \(max-width: 960px\) \{[\s\S]*?\.wv-tl-date-text \{ white-space: normal;/u);
  });

  it('wraps Timeline titles onto two lines before cutting them', () => {
    expect(timeline).toMatch(/-webkit-line-clamp: 2/u);
  });
});
