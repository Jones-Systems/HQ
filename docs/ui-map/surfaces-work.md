# HQ UI map › Work

Work is a view of Planner data (not project-scoped). Pages come from `NAV_ITEMS` in `modules/work/nav/routes.ts`: Views (Glance, List, Calendar, Timeline, Review, Archive), Boards (Status board, By date, Plan week) and Planner settings; card detail opens at `item/<id>`. The editable Weekly plan (`board/plan/<id>`) is reserved and not built. Every planning write is local planning data and never starts anything.

Each card is a surface. Fields: **Entry points** (how a user or another surface reaches it), **Destinations** (module-local route strings it accepts), **Source** (owning files), **Selectors** (stable handles: `name` = accessible name, `attr` = attribute, `class` = CSS class, `text` = visible text or title, `route`, `key` = storage key), **States**, **Keyboard**, **Shared components**, **Evidence** and, where they apply, **Missing / limits**. The same data, in machine-readable form, is in [`registry.json`](registry.json); the drift check in `apps/desktop/src/ui-map/ui-map.test.ts` keeps both honest. Evidence states are `unverified`, `verified`, `blocked` and `inconclusive`; a `verified` entry marked *(historical)* was observed on an earlier candidate and does not qualify the current source. Nothing in these cards was upgraded by running a check.

Existing detailed note: [work.md](work.md).

## Frame and navigation

### Work domain frame

`work.frame` · status **built** · evidence unverified, verified

- **Entry points:** Rail → Work (Ctrl/⌘+3); palette Go to → Work and its pages; reference navigation to an item; Settings → Social & Work set-up links
- **Destinations:** `home (Status board)`, `glance`, `board`, `board/by-date (alias lists)`, `board/week`, `board/plan/<id> (reserved)`, `list`, `calendar[/<YYYY-MM>]`, `timeline`, `review`, `archive`, `settings`, `item/<itemId>`
- **Source:** [`index.tsx`](../../modules/work/index.tsx), [`WorkDomain.tsx`](../../modules/work/nav/WorkDomain.tsx), [`routes.ts`](../../modules/work/nav/routes.ts), [`session.ts`](../../modules/work/nav/session.ts), [`useWidth.ts`](../../modules/work/nav/useWidth.ts), [`undo.ts`](../../modules/work/nav/undo.ts), [`nav.css`](../../modules/work/nav/nav.css), [`frame.css`](../../modules/work/views/frame.css), [`meta.ts`](../../modules/work/views/meta.ts)
- **Selectors:** name `Work workspace` (complementary); name `Work navigation width` (separator); name `Work detail width` (separator); name `Show Work navigation` (button); name `Show item details` (button); class `wd-domain`; class `wd-side`; class `wd-main`; class `wd-page`; class `wd-scroll`; attr `data-page`; text `This Work page doesn't exist`; text `Loading the Planner…`; text `Planner items aren't project-scoped · showing all planning`
- **States:** loading the Planner snapshot; unknown destination StateView "This Work page doesn't exist"; detail pane beside the page when the work area is wide; shared Dialog sheet below 720 px (the page behind is `inert`); navigation and detail splitters (0 collapses; restore chevrons "Show Work navigation" / "Show item details"); a visually hidden h1 "Work · <page>" names the page; the Work scroll area remembers its offset per page; return from a reference shows "From <label> · <domain> · <destination>"; Planner items carry no project: Work says it shows all planning
- **Keyboard:** N opens capture; 1–7 open Work views (outside typing, modals and scoped key owners); Ctrl/⌘+Z undoes the last planning action (`workUndoHandler`; one keypress consumes one undo)
- **Shared components:** Splitter, Dialog, StateView, toast
- **Evidence:** 12 px content gutters, board scroller wheel/keyboard, 200% text endpoint, empty-board alignment, calendar Month→Week→Day and Agenda round trip (synthetic fixture, port 4184): `verified` (historical) — 2026-10-21 correction; later source changes make it historical; all frame journeys at this head (native, light/dark, narrow, keyboard): `unverified`
- **Note:** Work has no per-domain storage key; only the shell remembers the last Work destination.
- **See also:** [Work presentation](work.md)

### Work navigation

`work.nav` · status **built** · evidence unverified

- **Entry points:** Secondary navigation column of the Work domain
- **Source:** [`WorkNav.tsx`](../../modules/work/nav/WorkNav.tsx), [`routes.ts`](../../modules/work/nav/routes.ts), [`icons.tsx`](../../modules/work/nav/icons.tsx), [`keys.ts`](../../modules/work/nav/keys.ts), [`meta.ts`](../../modules/work/views/meta.ts), [`nav.css`](../../modules/work/nav/nav.css)
- **Selectors:** name `Work` (navigation); class `wd-nav`; class `wd-nav-item`; class `wd-nav-group`; class `wd-group`; class `wd-nav-trail`; attr `data-count`; attr `data-wk-capture-target`; attr `aria-keyshortcuts`; text `Views`; text `Boards`; text `Planner`; class `wd-nav-key`; class `wd-nav-count`
- **States:** groups Views (Glance, List, Calendar, Timeline, Review, Archive), Boards (Status board, By date, Plan week) and Planner (Planner settings); counts where they help (Inbox on the Status board) with their words for assistive technology; selected item `aria-current="page"`; a capture lands on the visible Inbox list or the Status board item; a count hides the key hint beside it (no digit-against-count collision); the hint returns on hover and keyboard focus
- **Keyboard:** number keys 1–7: Glance 1, Board 2, List 3, Calendar 4, Timeline 5, Review 6, Archive 7
- **Evidence:** entry points, states and selectors derived from source (no check run): `unverified`

### Work filter bar and toolbar capture

`work.toolbar` · status **built** · evidence unverified

- **Entry points:** Top of every Work page except Planner settings and the reserved weekly plan
- **Source:** [`TopBar.tsx`](../../modules/work/nav/TopBar.tsx), [`ToolbarCapture.tsx`](../../modules/work/nav/ToolbarCapture.tsx), [`WorkDomain.tsx`](../../modules/work/nav/WorkDomain.tsx), [`nav.css`](../../modules/work/nav/nav.css), [`capture.css`](../../modules/work/capture/capture.css)
- **Selectors:** name `Filter planning` (group); name `Quick capture` (group); text `Search planning`; text `Capture to Inbox…`; text `Press N for the full capture`; text `Choose a status or a date (N)`; text `Planner unreachable`; attr `data-active`; attr `data-alert`; class `wd-fchip-select`; class `wd-fchip-clear`; attr `` aria-label={`Clear ${label} ``
- **States:** always-visible labelled filters Kind, Horizon, Area plus search; each active filter has a Clear control; toolbar capture adds to Inbox on Enter; N opens the full capture dialog; Planner unreachable shows an alert and keeps the typed text
- **Keyboard:** N full capture; the toolbar capture is a form: Enter submits
- **Shared components:** Menu, Button
- **Evidence:** entry points, states and selectors derived from source (no check run): `unverified`
- **See also:** [Work Capture dialog](surfaces-overlays.md#work-capture-dialog)

### Work sync status and example marker

`work.sync-status` · status **built** · evidence unverified

- **Entry points:** Top bar end of the Work page
- **Source:** [`TopBar.tsx`](../../modules/work/nav/TopBar.tsx), [`SyncStatus.tsx`](../../modules/work/board/SyncStatus.tsx), [`feedback.ts`](../../modules/work/board/feedback.ts), [`feedback.css`](../../modules/work/board/feedback.css), [`durability.ts`](../../modules/work/core/durability.ts), [`useRetry.ts`](../../modules/work/board/useRetry.ts)
- **Selectors:** class `wd-status`; class `wd-example`; class `wd-example-tag`; text `Example data`; attr `data-state`; name `Unconfirmed changes` (region); text `Queue held`; text `Possibly already saved`; text `Not synced yet`; text `Not connected`; text `Checking…`; text `changes paused`
- **States:** queued, sending, conflict, rejected, held and unconfirmed projections are labelled in words and block repeated edits; unknown results stay Unconfirmed with the existing Check path; no replay action; Offline shows once, in the bar: with a snapshot on screen "Offline · last synced <time> · changes paused" with one Try again (it becomes "Checking…" while it reads); before any snapshot the page's own state carries the only Try again and the bar says "Offline · changes paused"; the Example data tag explains the sample planner on activation (Escape closes)
- **Keyboard:** Escape closes the example note
- **Shared components:** StatusIndicator
- **Evidence:** entry points, states and selectors derived from source (no check run): `unverified`
- **Missing / limits:** WRK-Q queue runtime evidence is absent: the queue projection is read-only design/API input here.

### Work toasts and undo

`work.toasts` · status **built** · evidence unverified

- **Entry points:** Any planning write: moves, dates, done, capture, restore
- **Source:** [`WorkToasts.tsx`](../../modules/work/board/WorkToasts.tsx), [`feedback.ts`](../../modules/work/board/feedback.ts), [`undo.ts`](../../modules/work/nav/undo.ts), [`ToastViewport.tsx`](../../packages/hq-ui/src/feedback/ToastViewport.tsx)
- **Selectors:** name `Work notifications`; text `Planning change only · no run started`; text `F8`
- **States:** one toast per action with one Undo; "Planning change only · no run started" on every write; shell toast viewport when hosted, standalone fallback otherwise
- **Keyboard:** F8 focuses the newest active toast
- **Shared components:** ToastViewport
- **Evidence:** entry points, states and selectors derived from source (no check run): `unverified`
- **See also:** [Shared toast viewport](surfaces-shell.md#toast-viewport)

## Views

### Work Glance

`work.glance` · status **built** · evidence unverified

- **Entry points:** Work → Glance (key 1)
- **Destinations:** `glance`
- **Source:** [`Glance.tsx`](../../modules/work/views/Glance.tsx), [`glance.css`](../../modules/work/views/glance.css), [`PlanningViews.tsx`](../../modules/work/views/PlanningViews.tsx), [`parts.tsx`](../../modules/work/views/parts.tsx)
- **Selectors:** text `Now`; text `Worth a look`; text `Recently changed`; text `Inbox`; name `Items by status` (navigation); name `Worth a look` (region); name `Recently changed` (region); text `Your planning hub is empty`; text `Nothing needs a look.`; text `Nothing marked Active or Now.`; text `No dates coming up.`; text `Inbox is clear.`
- **States:** sections Now, upcoming dates, Inbox, Worth a look, Recently changed and an items-by-status strip; each section has an empty sentence; the whole hub has "Your planning hub is empty"; Now offers Done with Undo
- **Shared components:** StateView, PageHeader
- **Evidence:** entry points, states and selectors derived from source (no check run): `unverified`

### Work List

`work.list` · status **built** · evidence unverified

- **Entry points:** Work → List (key 3)
- **Destinations:** `list`
- **Source:** [`ListView.tsx`](../../modules/work/views/ListView.tsx), [`list.css`](../../modules/work/views/list.css), [`PlanningViews.tsx`](../../modules/work/views/PlanningViews.tsx), [`parts.tsx`](../../modules/work/views/parts.tsx)
- **Selectors:** text `List`; text `Nothing to list`; attr `data-row-id`; attr `data-dir`; attr `data-hq-motion-key`; class `wv-`
- **States:** sortable rows with status, horizon and dates; titles open the same detail; its status select uses the same move path as the board; empty: "Nothing to list"
- **Shared components:** StateView, Menu
- **Evidence:** entry points, states and selectors derived from source (no check run): `unverified`

### Work Calendar

`work.calendar` · status **built** · evidence unverified, verified

- **Entry points:** Work → Calendar (key 4); calendar/<YYYY-MM>; a day opened from Month
- **Destinations:** `calendar`, `calendar/<YYYY-MM>`
- **Source:** [`Calendar.tsx`](../../modules/work/views/Calendar.tsx), [`TimeGrid.tsx`](../../modules/work/views/TimeGrid.tsx), [`time-grid.ts`](../../modules/work/views/time-grid.ts), [`moves.ts`](../../modules/work/views/moves.ts), [`calendar.css`](../../modules/work/views/calendar.css), [`calendar-motion.ts`](../../modules/work/views/calendar-motion.ts), [`PlanningViews.tsx`](../../modules/work/views/PlanningViews.tsx)
- **Selectors:** name `Calendar view` (radiogroup); name `Calendar sidebar width` (separator); name `Calendar sidebar` (complementary); name `Unscheduled items` (region); text `Unscheduled`; text `New item on this day`; text `Restore calendar sidebar`; text `Double-click to open this week`; attr `data-day`; attr `data-drop`; attr `data-calendar-remove`; attr `data-item-id`; attr `data-time-day`; attr `data-grid-all-day`; name `Undo last change` (button); text `Planner time zone`; text `nothing is saved yet`; name `Resize start of` (button)
- **States:** a "Calendar view" SegmentedControl (radio group) offers Month, Week, Day and Agenda; period controls; month grid with Month/quarter/year dates grouped aside; grouped unscheduled work in the sidebar tray; drop on a day opens the date-kind choice dialog; timed and all-day drops in Week/Day; sidebar splitter 0–420 px with a restore control; moves keep to the date patch path shared with the board and Plan week; Week/Day gestures: carried drag, top and bottom edge resize, conflict cue and the zone label ("Planner time zone: <zone>") come from the shared TimeGrid; each drop is one version-guarded patch and the toolbar Undo button (`Undo last change`, also Ctrl/⌘+Z and the toast) reverses it; drag empty time or double-click a Week/Day column opens quick capture seeded with that day, start and end (30-minute default, 15-minute snap); nothing is saved until the item is captured
- **Keyboard:** Alt+arrow keys move a focused chip by day (±1) or week (±7); Enter/Space on a day number opens the week
- **Shared components:** SegmentedControl, Menu, Splitter, Dialog, TimeGrid, Button
- **Evidence:** 12 px content gutters, board scroller wheel/keyboard, 200% text endpoint, empty-board alignment, calendar Month→Week→Day and Agenda round trip (synthetic fixture, port 4184): `verified` (historical) — 2026-10-21 correction; later source changes make it historical; Week/Day/Agenda modes, timed and all-day drops, drop dialogs at this head: `unverified`; Week resize, create-to-capture, toolbar Undo, zone label (rendered tests); Planner zone label in dev-preview example data: `verified` — 2026-12-01, layer D branch head
- **See also:** [Work calendar dialogs](surfaces-overlays.md#work-calendar-drop-and-schedule-dialogs), [Work presentation](work.md)

### Work Timeline

`work.timeline` · status **built** · evidence unverified

- **Entry points:** Work → Timeline (key 5)
- **Destinations:** `timeline`
- **Source:** [`Timeline.tsx`](../../modules/work/views/Timeline.tsx), [`timeline.css`](../../modules/work/views/timeline.css), [`moves.ts`](../../modules/work/views/moves.ts), [`PlanningViews.tsx`](../../modules/work/views/PlanningViews.tsx)
- **Selectors:** text `Timeline`; text `Today`; name `Timeline navigation` (group); name `Timeline range`; name `Horizon timeline` (region); name `Key` (group); attr `data-lane`; attr `data-row-id`; attr `data-over`; attr `data-wk-dragging`
- **States:** eight-quarter range with previous/next/today; horizon lanes and date-kind key; drop, menu or Alt+↑/↓ moves between horizons; a same-lane move is refused with a status message; empty and unreachable states per the planning views
- **Keyboard:** on a focused row: Enter opens detail, M opens the move menu, Alt+↑/↓ changes the horizon
- **Shared components:** Menu, StateView
- **Evidence:** entry points, states and selectors derived from source (no check run): `unverified`

### Work Review

`work.review` · status **built** · evidence unverified

- **Entry points:** Work → Review (key 6)
- **Destinations:** `review`
- **Source:** [`Review.tsx`](../../modules/work/views/Review.tsx), [`review.css`](../../modules/work/views/review.css), [`RetainedRows.tsx`](../../modules/work/views/RetainedRows.tsx), [`moves.ts`](../../modules/work/views/moves.ts), [`PlanningViews.tsx`](../../modules/work/views/PlanningViews.tsx)
- **Selectors:** text `Sort the Inbox`; text `No “why” yet`; text `Overdue deadlines`; text `Targets that have passed`; text `Horizon and date disagree`; text `Active but quiet`; text `All clear`; name `This week`; name `Days before an active item counts as quiet`; attr `data-triage`; attr `` aria-label={`Why for ${item.title} ``; attr `` aria-label={`Horizon for ${item.title} ``
- **States:** Inbox triage with scoped Why, horizon and move controls, session progress and read-only last-seven-day counts; reasons lists: overdue deadlines, passed targets, horizon/date disagreement, active but quiet (threshold input); retained row exits (Presence) after an action; "All clear" when empty
- **Keyboard:** ArrowUp/ArrowDown move between rows, Enter opens detail; triage keys are scoped to the row and consumed before the global 1–7 keys; inputs yield to typing
- **Shared components:** Presence, Menu, StateView
- **Evidence:** entry points, states and selectors derived from source (no check run): `unverified`

### Work Archive

`work.archive` · status **built** · evidence unverified

- **Entry points:** Work → Archive (key 7)
- **Destinations:** `archive`
- **Source:** [`Archive.tsx`](../../modules/work/views/Archive.tsx), [`RetainedRows.tsx`](../../modules/work/views/RetainedRows.tsx), [`PlanningViews.tsx`](../../modules/work/views/PlanningViews.tsx), [`views-base.css`](../../modules/work/views/views-base.css)
- **Selectors:** text `Archive`; text `Archive is empty`; class `wv-`
- **States:** archived items with Restore through the same retained exit as Review; empty: "Archive is empty"
- **Shared components:** Presence, StateView
- **Evidence:** entry points, states and selectors derived from source (no check run): `unverified`

## Boards

### Work Status board

`work.status-board` · status **built** · evidence unverified, verified

- **Entry points:** Work → Status board (home, key 2)
- **Destinations:** `home`, `board`
- **Source:** [`StatusBoard.tsx`](../../modules/work/board/StatusBoard.tsx), [`BoardColumn.tsx`](../../modules/work/board/BoardColumn.tsx), [`BoardCard.tsx`](../../modules/work/board/BoardCard.tsx), [`StatusTabs.tsx`](../../modules/work/board/StatusTabs.tsx), [`KeyboardHint.tsx`](../../modules/work/board/KeyboardHint.tsx), [`useBoardDrag.ts`](../../modules/work/board/useBoardDrag.ts), [`moves.ts`](../../modules/work/board/moves.ts), [`actions.ts`](../../modules/work/board/actions.ts), [`board.css`](../../modules/work/board/board.css), [`BoardSkeleton.tsx`](../../modules/work/board/BoardSkeleton.tsx)
- **Selectors:** text `Status board`; name `Status` (tablist); name `Board keyboard shortcuts` (group); text `No planning items yet`; text `Planner service unreachable`; text `Show more columns`; text `Show earlier columns`; attr `data-card-id`; attr `data-drop-status`; attr `data-drop-target`; attr `data-wk-capture-target`; attr `data-narrow`; attr `data-scroll-more`
- **States:** seven columns Inbox, Considering, Next, Active, On hold, Done, Dropped share the width (168–320 px each) so all of them fit at 1440 px without a nested scroller; the board keeps its own horizontal scroller when the area is narrower, and collapsed columns are 44 px rails; narrow: status tabs replace columns (drop onto a tab moves); loading skeleton; empty board ("No planning items yet"); Planner unreachable before any snapshot: one full-page state with a single Try again that reads once and shows "Checking…" meanwhile (the top bar says "Offline · changes paused" without a second action); card badges: Has notes, Checklist, Links; selected / pending / closing card states
- **Keyboard:** on a focused card: Enter opens detail, Alt+←/→ changes status, Alt+↑/↓ reorders, M opens the move menu; Alt+← on the first column is reserved and writes nothing; scroller: ←/→ scroll 120 px, Home/End
- **Shared components:** Menu, Portal, StateView, Skeleton
- **Evidence:** 12 px content gutters, board scroller wheel/keyboard, 200% text endpoint, empty-board alignment, calendar Month→Week→Day and Agenda round trip (synthetic fixture, port 4184): `verified` (historical) — 2026-10-21 correction; later source changes make it historical; native drag/drop combinations, touchpad hardware, edge chords at this head: `unverified`
- **See also:** [Work presentation](work.md)

### Work By date board

`work.by-date` · status **built** · evidence unverified

- **Entry points:** Work → By date
- **Destinations:** `board/by-date`, `lists (alias)`
- **Source:** [`ByDate.tsx`](../../modules/work/views/ByDate.tsx), [`by-date.css`](../../modules/work/views/by-date.css), [`PlanningViews.tsx`](../../modules/work/views/PlanningViews.tsx), [`parts.tsx`](../../modules/work/views/parts.tsx)
- **Selectors:** text `By date`; attr `data-board-kind`; attr `data-group`; attr `data-item-id`; attr `` aria-label={`${g.label} ``
- **States:** read-only grouping of items by date lane (weeks grouped by the Planner week start); Alt+arrow keys are inert here by design
- **Keyboard:** Alt+arrows are reserved and ignored
- **Shared components:** StateView
- **Evidence:** entry points, states and selectors derived from source (no check run): `unverified`

### Work Plan week

`work.plan-week` · status **built** · evidence unverified

- **Entry points:** Work → Plan week
- **Destinations:** `board/week`
- **Source:** [`PlanWeek.tsx`](../../modules/work/views/PlanWeek.tsx), [`plan-week-model.ts`](../../modules/work/views/plan-week-model.ts), [`plan-week-drag.ts`](../../modules/work/views/plan-week-drag.ts), [`plan-week.css`](../../modules/work/views/plan-week.css), [`moves.ts`](../../modules/work/views/moves.ts), [`PlanningViews.tsx`](../../modules/work/views/PlanningViews.tsx)
- **Selectors:** name `Previous week` (button); name `Next week` (button); attr `data-plan-item`; attr `data-plan-zone`; attr `data-plan-date`; attr `aria-label={label(z)}`; class `wv-`
- **States:** backlog, seven Planner-start day columns and an ISO-week lane; Plan for menus, P and Alt+arrows share the pointer-drag date patch path; week conversion clears clock fields; backlog removes only the represented date; scrolls horizontally at intermediate widths and stacks below 760 px
- **Keyboard:** P plans the focused item; Alt+←/→ moves it between days; Done uses move/Undo
- **Shared components:** Menu, PageHeader
- **Evidence:** entry points, states and selectors derived from source (no check run): `unverified`

### Work Weekly plan boards

`work.weekly-plan` · status **not-built** · evidence unverified

- **Entry points:** Destination `board/plan/<listBoardId>` is parsed but reserved (D-3)
- **Destinations:** `board/plan/<listBoardId>`
- **Source:** [`routes.ts`](../../modules/work/nav/routes.ts), [`WorkDomain.tsx`](../../modules/work/nav/WorkDomain.tsx)
- **Selectors:** text `Proposed — not available`; text `Weekly plan`; route `board/plan/`
- **States:** StateView "Proposed — not available": "Weekly plan boards (editable lists) are deferred (D-3). Nothing was changed. Use Plan week to arrange existing planning dates."
- **Evidence:** entry points, states and selectors derived from source (no check run): `unverified`
- **Missing / limits:** Exists today: route parsing and a placeholder page. Missing: editable weekly plan lists and any list-board storage.

## Detail, capture and settings

### Work Planner settings and export

`work.settings` · status **built** · evidence unverified

- **Entry points:** Work → Planner settings
- **Destinations:** `settings`
- **Source:** [`WorkDomain.tsx`](../../modules/work/nav/WorkDomain.tsx), [`WorkExport.tsx`](../../modules/work/export/WorkExport.tsx), [`port.ts`](../../modules/work/export/port.ts), [`export.css`](../../modules/work/export/export.css), [`work-export.ts`](../../apps/desktop/src/services/work-export.ts)
- **Selectors:** text `Planner settings`; text `Export planning`; text `Export JSON`; text `Export Markdown`; class `work-export`; class `wd-settings`; text `HQ does not change these settings yet.`; text `Export unavailable. No Planner export connection is available.`; text `Ready to export. Choose a format to open the save dialog.`; text `To import planning or replace-restore a backup, use the Planner’s own tools.`
- **States:** read-only Planner settings (week start); HQ does not change them; export: Ready / in progress (complete or cancel the save dialog) / saved / cancelled / failed with status / unknown (check your destination before exporting again) / unavailable with no export port; both buttons disabled without a port or while pending
- **Shared components:** Button
- **Evidence:** entry points, states and selectors derived from source (no check run): `unverified`
- **Note:** Export bytes and destinations stay in the main process; the renderer only sees a closed status result.

### Work card detail

`work.card-detail` · status **built** · evidence unverified

- **Entry points:** Open from a board card (Enter or title), List title, Glance, Calendar, Timeline, Review; destination `item/<itemId>`
- **Destinations:** `item/<itemId>`
- **Source:** [`CardDetail.tsx`](../../modules/work/detail/CardDetail.tsx), [`DateEditor.tsx`](../../modules/work/detail/DateEditor.tsx), [`Checklist.tsx`](../../modules/work/detail/Checklist.tsx), [`ChipPicker.tsx`](../../modules/work/detail/ChipPicker.tsx), [`StatusPills.tsx`](../../modules/work/detail/StatusPills.tsx), [`HqLinks.tsx`](../../modules/work/detail/HqLinks.tsx), [`References.tsx`](../../modules/work/detail/References.tsx), [`detail-state.ts`](../../modules/work/detail/detail-state.ts), [`edits.ts`](../../modules/work/detail/edits.ts), [`detail.css`](../../modules/work/detail/detail.css)
- **Selectors:** text `This item isn’t in the Planner snapshot`; text `Loading the Planner…`; text `Changed elsewhere`; text `Archived`; text `Why`; text `Priority`; text `Kind`; text `Horizon`; text `A label, for example Garden`; text `Add a step`; text `Move step up`; text `Saved`; text `Saving…`; text `Save result unknown`; text `Offline · kept on this device`; attr `data-step-id`; attr `data-advanced`
- **States:** side pane beside the page, or the shared Dialog sheet below 720 px; fields Why, Priority, Kind, Horizon, dates, labels, checklist, notes, HQ links, references; save indicator: Unsaved changes / Saving… / Saved / Save result unknown / Offline · kept on this device; changed elsewhere and archived banners; item missing from the snapshot title; loading the Planner
- **Keyboard:** checklist rows reorder with Move step up/down; Escape closes the sheet and restores focus to the card
- **Shared components:** Dialog, Menu, SaveIndicator, LinkPicker
- **Evidence:** entry points, states and selectors derived from source (no check run): `unverified`
- **See also:** [Work detail sheet](surfaces-overlays.md#work-detail-sheet), [Link picker dialog](surfaces-overlays.md#link-picker-dialog)

### Work capture and HQ drafts

`work.capture` · status **built** · evidence unverified

- **Entry points:** N anywhere in Work outside typing; toolbar capture; column add buttons on the board
- **Source:** [`QuickCapture.tsx`](../../modules/work/capture/QuickCapture.tsx), [`DraftsPanel.tsx`](../../modules/work/capture/DraftsPanel.tsx), [`drafts.ts`](../../modules/work/capture/drafts.ts), [`landing.ts`](../../modules/work/capture/landing.ts), [`suggest.ts`](../../modules/work/capture/suggest.ts), [`capture.css`](../../modules/work/capture/capture.css), [`keys.ts`](../../modules/work/nav/keys.ts)
- **Selectors:** text `Capture`; name `HQ drafts` (region); text `Status`; text `Date kind`; name `Day`; text `Planner unreachable`; attr `role="alert"`; class `work-capture`
- **States:** title required; status and date-kind choices; confirmed Inbox captures land on the visible Inbox list; Planner unreachable alert; an unknown save offers Check and never replays; HQ drafts panel lists captured drafts held for the Planner; a calendar-seeded capture (drag empty time or double-click in Week/Day) shows the day and the time range in its date chip, in the toolbar ("Target · Thu, Oct 22 · 2–3:30 PM") and in the dialog ("Target · 2026-10-22 · 14:00–15:30"); nothing is saved until the item is captured
- **Keyboard:** N opens; Escape closes; Enter submits from the title
- **Shared components:** Dialog, Menu, Button
- **Evidence:** entry points, states and selectors derived from source (no check run): `unverified`
- **See also:** [Work Capture dialog](surfaces-overlays.md#work-capture-dialog)

## Cross-cutting

### Work references provider

`work.references` · status **built** · evidence unverified

- **Entry points:** Palette cross-HQ search; reference navigation; card detail HQ links
- **Source:** [`index.ts`](../../modules/work/references/index.ts), [`provider.ts`](../../modules/work/references/provider.ts), [`References.tsx`](../../modules/work/detail/References.tsx), [`HqLinks.tsx`](../../modules/work/detail/HqLinks.tsx), [`reference-providers.ts`](../../apps/desktop/src/reference-providers.ts)
- **Selectors:** class `work-hqlinks`; class `work-links`; class `work-advanced`; route `item/${item.id}`
- **States:** envelopes for items resolve to `item/<itemId>`; unavailable targets keep the envelope and show a read-only notice
- **Shared components:** ReferencePort
- **Evidence:** entry points, states and selectors derived from source (no check run): `unverified`
