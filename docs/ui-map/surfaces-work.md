# HQ UI map › Work

Work spans Planner data across projects. The shell projects [Work pages](../../modules/work/nav/routes.ts) into its navigation. Start at [Weekly plan](#work-weekly-plan) for date placement, [Calendar](#work-calendar) for hours and [list board destinations](#work-list-board-destinations) for the weekly alias and unsupported IDs. A planning edit starts no work.

Each card is a surface. Fields: **Entry points** (how a user or another surface reaches it), **Destinations** (module-local route strings it accepts), **Source** (owning files), **Selectors** (stable handles: `name` = accessible name, `attr` = attribute, `class` = CSS class, `text` = visible text or title, `route`, `key` = storage key), **States**, **Keyboard**, **Shared components**, **Evidence** and, where they apply, **Missing / limits**. The same data, in machine-readable form, is in [`registry.json`](registry.json); the drift check in `apps/desktop/src/ui-map/ui-map.test.ts` keeps both honest. Evidence states are `unverified`, `verified`, `blocked` and `inconclusive`; a `verified` entry marked *(historical)* was observed on an earlier candidate and does not qualify the current source. Nothing in these cards was upgraded by running a check.

Existing detailed note: [work.md](work.md).

## Frame and navigation

### Work domain frame

`work.frame` · status **built** · evidence unverified, verified

- **Entry points:** Rail → Work (Ctrl/⌘+3); palette Go to → Work and its pages; reference navigation to an item; Settings → Social & Work set-up links
- **Destinations:** `home`, `glance`, `board`, `board/by-date`, `lists`, `board/week`, `board/plan/weekly`, `board/plan/<listBoardId>`, `list`, `calendar`, `calendar/<YYYY-MM>`, `timeline`, `review`, `archive`, `settings`, `item/<itemId>`
- **Source:** [`index.tsx`](../../modules/work/index.tsx), [`WorkDomain.tsx`](../../modules/work/nav/WorkDomain.tsx), [`routes.ts`](../../modules/work/nav/routes.ts), [`session.ts`](../../modules/work/nav/session.ts), [`useWidth.ts`](../../modules/work/nav/useWidth.ts), [`undo.ts`](../../modules/work/nav/undo.ts), [`nav.css`](../../modules/work/nav/nav.css), [`frame.css`](../../modules/work/views/frame.css), [`meta.ts`](../../modules/work/views/meta.ts), [`destinations.ts`](../../apps/desktop/src/navigation/destinations.ts), [`shell.css`](../../apps/desktop/src/shell/shell.css)
- **Selectors:** name `Work workspace` (complementary), name `Work navigation width` (separator), name `Work detail width` (separator), name `Show Work navigation` (button), name `Show item details` (button), class `wd-domain`, class `wd-side`, class `wd-main`, class `wd-page`, class `wd-scroll`, attr `data-page`, text `This Work page doesn't exist`, text `Loading the Planner…`, text `Planner items aren't project-scoped · showing all planning`, text `Custom list unavailable`, text `Open Weekly plan`, attr `data-hosted-nav`
- **States:** Home opens Status board and lists opens By date. The weekly alias uses the Week page. A calendar month sets the initial period. Work keeps the last page, filters, scroll and unsent capture in session. Item detail opens over the last page. The detail pane has a collapsible splitter. Below 720 px of Work area a dialog sheet makes the page inert. A hosted Work domain omits its own navigation and splitter. The heading names the page. Return context identifies the source of a reference. Planner items span projects. Loading, unreachable Planner and unknown destination have separate states. Unknown destinations such as `constructor` leave the last valid page in place for item detail
- **Keyboard:** N opens capture; 1–7 open Work views (outside typing, modals and scoped key owners); Ctrl/⌘+Z undoes the last planning action (`workUndoHandler`; one keypress consumes one undo)
- **Shared components:** Splitter, Dialog, StateView, toast
- **Evidence:** 12 px content gutters, board scroller wheel/keyboard, 200% text endpoint, empty-board alignment, calendar Month→Week→Day and Agenda round trip (synthetic fixture, port 4184): `verified` (historical) — 2026-10-21 correction; later source changes make it historical; all frame journeys at this head (native, light/dark, narrow, keyboard): `unverified`
- **Note:** The shell remembers a destination. Work also keeps UI state in a session for the current context.
- **See also:** [Work presentation](work.md)

### Work navigation

`work.nav` · status **built** · evidence unverified

- **Entry points:** Desktop Work branch in the shared rail or narrow Navigation sheet · Standalone Work secondary column
- **Source:** [`WorkNav.tsx`](../../modules/work/nav/WorkNav.tsx), [`routes.ts`](../../modules/work/nav/routes.ts), [`icons.tsx`](../../modules/work/nav/icons.tsx), [`keys.ts`](../../modules/work/nav/keys.ts), [`meta.ts`](../../modules/work/views/meta.ts), [`nav.css`](../../modules/work/nav/nav.css), [`primary.ts`](../../apps/desktop/src/navigation/primary.ts), [`shell.css`](../../apps/desktop/src/shell/shell.css), [`landing.ts`](../../modules/work/capture/landing.ts), [`Rail.tsx`](../../apps/desktop/src/shell/Rail.tsx), [`section-navigation.tsx`](../../apps/desktop/src/shell/section-navigation.tsx)
- **Selectors:** name `Work` (navigation); class `wd-nav`; class `wd-nav-item`; class `wd-nav-group`; class `wd-group`; class `wd-nav-trail`; attr `data-count`; attr `data-wk-capture-target`; attr `aria-keyshortcuts`; text `Views`; text `Boards`; text `Planner`; class `wd-nav-key`; class `wd-nav-count`; text `Weekly plan`; route `board/week`
- **States:** Work publishes Inbox and Review counts, shortcuts, capture and undo to the shell. Item detail keeps the page behind it. The weekly alias highlights Weekly plan. Other plan IDs have no current row. Standalone groups Views, Boards and Planner include Weekly plan under Boards. The current page has `aria-current="page"`. Standalone Inbox counts give way to shortcut hints on hover or focus. A visible Status board entry can receive capture feedback
- **Keyboard:** number keys 1–7: Glance 1, Board 2, List 3, Calendar 4, Timeline 5, Review 6, Archive 7
- **Evidence:** entry points, states and selectors derived from source (no check run): `unverified`

### Work filter bar and toolbar capture

`work.toolbar` · status **built** · evidence unverified

- **Entry points:** Work toolbar on all pages · Filter planning on supported planning views, including Weekly plan
- **Source:** [`TopBar.tsx`](../../modules/work/nav/TopBar.tsx), [`ToolbarCapture.tsx`](../../modules/work/nav/ToolbarCapture.tsx), [`WorkDomain.tsx`](../../modules/work/nav/WorkDomain.tsx), [`nav.css`](../../modules/work/nav/nav.css), [`capture.css`](../../modules/work/capture/capture.css), [`toolbarHelp.ts`](../../modules/work/capture/toolbarHelp.ts)
- **Selectors:** name `Filter planning` (group), text `Search planning`, text `Capture to Inbox…`, text `Press N for the full capture`, text `Choose a status or a date (N)`, text `Planner unreachable`, attr `data-active`, attr `data-alert`, class `wd-fchip-select`, class `wd-fchip-clear`, attr `` aria-label={`Clear ${label} ``, name `Quick capture` (form), text `Clear filters`, text `Status or date…`, text `Add date`, text `Remove date`, class `wd-filter-toggle`, class `wd-filter-set`, class `wd-filter-count`, attr `data-hold-help`, attr `data-help-dismissed`
- **States:** Filters opens a row for Search, Kind, Horizon and Area. The count stays visible while closed. Values persist in the Work session. Clear one or all. Planner settings and unsupported list IDs omit filters. Enter captures a title to Inbox. The field empties as the title is sent, so what is typed then is the next title. A title that was not saved returns to the field, or is named in a message with Keep as HQ draft when the next one is already typed. A date suggestion needs Add date. Calendar and Weekly plan can prefill the date chip. Status or date… expands the current title and exact date when idle. The toolbar keeps the draft across navigation and shows Planner errors. When a press leaves the focused capture field, its help can keep its space through release so the card or filter target stays still
- **Keyboard:** Enter submits the toolbar form · N outside typing opens full Capture · Opening Filters focuses search. Escape in the group or Enter in search folds it and returns focus to the toggle · Escape dismisses capture help until input or focus returns
- **Shared components:** Button, StatusChip
- **Evidence:** entry points, states and selectors derived from source (no check run): `unverified` · Press Set time while quick capture has focus, cancel a second press and check for a single action: `unverified`
- **See also:** [Work Capture dialog](surfaces-overlays.md#work-capture-dialog)

### Work sync status and example marker

`work.sync-status` · status **built** · evidence unverified

- **Entry points:** Top bar end of the Work page
- **Source:** [`TopBar.tsx`](../../modules/work/nav/TopBar.tsx), [`SyncStatus.tsx`](../../modules/work/board/SyncStatus.tsx), [`feedback.ts`](../../modules/work/board/feedback.ts), [`feedback.css`](../../modules/work/board/feedback.css), [`durability.ts`](../../modules/work/core/durability.ts), [`useRetry.ts`](../../modules/work/board/useRetry.ts), [`store.ts`](../../modules/work/core/store.ts)
- **Selectors:** class `wd-status`; class `wd-example`; class `wd-example-tag`; text `Example data`; attr `data-state`; name `Unconfirmed changes` (region); text `Queue held`; text `Possibly already saved`; text `Not synced yet`; text `Not connected`; text `Checking…`; text `changes paused`; text `kept on this device`; text `this session only`; text `Copy your edits before closing HQ`; text `Check`; text `waiting for the Planner`; text `Check now`; text `Apply: save it now`; text `Stop tracking`; text `Changed in the Planner while offline`; text `Keep mine`; text `Discard`; text `Not confirmed before HQ closed`; text `Send`; text `Send all`
- **States:** Saving, Saved, queued and offline distinguish a confirmed response from waiting. Unconfirmed changes report device storage when available, session-only retention when disabled and a prompt to copy edits if storage fails. Not kept on this device stays while a change could not be stored. Try again reads once, in the bar with a snapshot or on the initial unavailable page. Checking… prevents a second press. Check in the top bar looks up a result without repeating the change. The standalone notice calls this Check now. A possible match is flagged. Apply appears only after Check proves the request was not applied and the store allows it. Queue held stops further checks and sends. Stop tracking dismisses the record without confirming the write, and leaves text it carried in its field, unsent. Apply is withdrawn once that text has been changed; the text as it is now is saved instead. The Saved, last synced and Synced times show the clock today, and the day with it on any other day. A queued change that the Planner changed meanwhile or refused is shown with its value: Keep mine sends it again, Discard drops it. Typed text on a card that is not open shows the same way when the field changed elsewhere (Keep mine / Use theirs) or the card is gone (Discard). Changes HQ finds on this device when it opens are not sent by themselves: each shows its value under Not confirmed before HQ closed, on every Work page or on its open card. Send compares it with the Planner first, Discard drops it, Send all sends every one listed there. One the Planner already holds goes away without a question. Closing, quitting or reloading HQ while Work changes are not stored on this device yet, or could not be, is held once and explained; closing again while that notice shows leaves. Example data discloses the sample Planner. The example marker can reveal its note on hover or focus. Click pins the note
- **Keyboard:** Escape closes the example note
- **Shared components:** StatusIndicator, InlineNotice, StatusChip, Button
- **Evidence:** entry points, states and selectors derived from source (no check run): `unverified`
- **Missing / limits:** Store recovery, device durability and Planner responses need runtime qualification.

### Work toasts and undo

`work.toasts` · status **built** · evidence unverified

- **Entry points:** Work planning feedback and store notices
- **Source:** [`WorkToasts.tsx`](../../modules/work/board/WorkToasts.tsx), [`feedback.ts`](../../modules/work/board/feedback.ts), [`undo.ts`](../../modules/work/nav/undo.ts), [`ToastViewport.tsx`](../../packages/hq-ui/src/feedback/ToastViewport.tsx), [`feedback.css`](../../packages/hq-ui/src/feedback/feedback.css), [`weekly-confirmation.css`](../../apps/desktop/src/shell/weekly-confirmation.css), [`shell.css`](../../apps/desktop/src/shell/shell.css)
- **Selectors:** name `Work notifications`; text `Planning change only · no run started`; text `F8`; class `wv-topline`
- **States:** Work uses the shell toast viewport when present and mounts a fallback when needed. Planning feedback says no run started. Undo stays available only for a live undo entry. Using it from a toast or the keyboard consumes it once. An undo the Planner could not take keeps its entry. For an unconfirmed write, the message clears on reconciliation and the status or recovery notice owns Check. Other unknown feedback can carry its own Check. The desktop folds earlier confirmations during bursts. Undo and dismiss keep their own hit areas. An early Undo waits for the matching save. Repeating the gesture cannot act on the preceding capture while the reversal is in progress.. Work confirmations and earlier successes scroll in the reserved row above Weekly plan. Enlarged labels wrap. Priority and mixed notifications keep the floating stack
- **Keyboard:** F8 moves focus to the newest active toast and back · Ctrl/⌘+Z yields to text, dialogs, menus and handled events and ignores repeats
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

- **Entry points:** Work → Calendar (4) · Calendar month destination · Weekly plan → View hours or day heading
- **Destinations:** `calendar`, `calendar/<YYYY-MM>`
- **Source:** [`Calendar.tsx`](../../modules/work/views/Calendar.tsx), [`TimeGrid.tsx`](../../modules/work/views/TimeGrid.tsx), [`time-grid.ts`](../../modules/work/views/time-grid.ts), [`moves.ts`](../../modules/work/views/moves.ts), [`calendar.css`](../../modules/work/views/calendar.css), [`calendar-motion.ts`](../../modules/work/views/calendar-motion.ts), [`PlanningViews.tsx`](../../modules/work/views/PlanningViews.tsx), [`ScheduleDialog.tsx`](../../modules/work/views/ScheduleDialog.tsx), [`TimeGrid.tsx`](../../packages/hq-ui/src/calendar/TimeGrid.tsx), [`frame.css`](../../modules/work/views/frame.css), [`working-position.ts`](../../modules/work/views/working-position.ts)
- **Selectors:** name `Calendar sidebar width` (separator), name `Calendar sidebar` (complementary), name `Unscheduled items` (region), text `Unscheduled`, text `New item on this day`, text `Restore calendar sidebar`, text `Double-click to open this week`, attr `data-day`, attr `data-drop`, attr `data-calendar-remove`, attr `data-item-id`, attr `data-time-day`, attr `data-grid-all-day`, name `Undo last change` (button), text `Planner time zone`, name `Resize start of` (button), name `Calendar view` (group), name `Calendar range` (group), name `Show date kinds` (group), text `Nothing is saved yet`, text `Edit date & time…`, text `Pick another day…`, text `Set day & time…`, text `Remove this date`, text `Calendar date options`, name `Dates without a set day`, class `wv-cal-options`, attr `data-compact`, attr `data-mode`
- **States:** Month links accept Planner years 1900–2200. Other years open the unknown page. Agenda and Month/Week/Day share a range bar. Calendar date options groups date kinds and finished items. Coarse dates remain in their period band. Resize or collapse the Unscheduled sidebar (0–420 px). Schedule by kind on the target day, open the editor or drop onto a day or time to choose a kind. Enter on a chip opens options. A day date can be edited here. Other precision levels link to detail. Moving to the tray removes the selected date. Week and Day show the Planner zone. Drag or resize a timed entry at either edge. All-day conversion clears its clock. Moves use guarded date updates with Undo. Drag empty time or double-click for a proposed range in Quick capture (15-minute snap, 30-minute default). The gesture alone saves nothing. In timed views the day headings and week controls stay above scrolling hours. The supporting lists move below the grid when space is limited. Back restores the same time range and scroll position for the current session. Selecting Undo during a pending schedule reserves the reversal for that change.
- **Keyboard:** Page Up/Down changes the range and T returns to today. A selects Agenda, V cycles the grid and M/W/D selects a grid directly · Month day numbers take arrows and Home/End. Enter, Space or double-click opens Week. Shift+Enter seeds capture · Alt+←/→ moves a movable chip one day and Alt+↑/↓ one week. Escape cancels drag · In an available time column ↑/↓ adjusts the proposal and Enter or Space seeds Quick capture
- **Shared components:** PageHeader, Menu, Splitter, Dialog, TimeGrid, Button
- **Evidence:** 12 px content gutters, board scroller wheel/keyboard, 200% text endpoint, empty-board alignment, calendar Month→Week→Day and Agenda round trip (synthetic fixture, port 4184): `verified` (historical) — 2026-10-21 correction; later source changes make it historical; Week/Day/Agenda modes, timed and all-day drops, drop dialogs at this head: `unverified`; Week resize, create-to-capture, toolbar Undo, zone label (rendered tests); Planner zone label in dev-preview example data: `verified` (historical) — 2026-12-01, layer D branch head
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

### Work Weekly plan

`work.plan-week` · status **built** · evidence unverified

- **Entry points:** Work → Boards → Weekly plan · Go to → Weekly plan · Weekly list alias or Open Weekly plan on an unavailable list
- **Destinations:** `board/week`, `board/plan/weekly`
- **Source:** [`PlanWeek.tsx`](../../modules/work/views/PlanWeek.tsx), [`plan-week-model.ts`](../../modules/work/views/plan-week-model.ts), [`plan-week-drag.ts`](../../modules/work/views/plan-week-drag.ts), [`plan-week.css`](../../modules/work/views/plan-week.css), [`moves.ts`](../../modules/work/views/moves.ts), [`PlanningViews.tsx`](../../modules/work/views/PlanningViews.tsx), [`ScheduleDialog.tsx`](../../modules/work/views/ScheduleDialog.tsx), [`routes.ts`](../../modules/work/nav/routes.ts), [`WorkDomain.tsx`](../../modules/work/nav/WorkDomain.tsx), [`working-position.ts`](../../modules/work/views/working-position.ts), [`weekly-confirmation.css`](../../apps/desktop/src/shell/weekly-confirmation.css), [`frame.css`](../../modules/work/views/frame.css), [`scheduled-card.mjs`](../../tests/acceptance/studio-board/scheduled-card.mjs), [`shell.css`](../../apps/desktop/src/shell/shell.css)
- **Selectors:** name `Previous week` (button), name `Next week` (button), attr `data-plan-item`, attr `data-plan-zone`, attr `data-plan-date`, text `Weekly plan`, name `Week range` (group), name `Backlog` (region), text `This week, no day`, text `View hours`, text `Plan for…`, text `Choose date, time & kind…`, text `Time overlap`, text `Capture for`, class `wv-plan-card`, text `Sort in Review`, text `Weekly planning shortcuts`, attr `data-overdue`, attr `data-paused`, class `wv-plan-drop-badge`, class `wv-plan-time`, class `wv-week-summary`; class `wv-topline`; class `wv-project-note`; attr `data-following-date`
- **States:** Filtered live, open items outside On hold appear once per visible day or ISO week date. Grouped Backlog holds those without a matching date. Inbox captures offer Sort in Review. Seven days follow Planner week start. This week, no day holds week dates. Overdue and overlap labels accompany planned counts. The days stack at 30 em of day area. Backlog moves above the days at 560 px of week area. Drag or Plan for… changes the represented date. Week clears the clock and zone. Backlog removes only that date. A new date defaults to Target. Date kind, Set time or Edit time, Done and Undo use planning controls. Each + focuses toolbar capture with the corresponding day, week or no date. View hours opens Calendar Week. A day heading opens Day on double-click or keyboard activation. Weekly planning shortcuts explains movement, capture and scheduling. Drag previews the drop effect. Touch uses a 320 ms hold. Escape or a lost window cancels the gesture. Paused cards explain why they cannot move. Returning from a Wiki page restores the visible week, backlog and day list positions, and focus on the original card when still available.. The desktop week reserves its scope row for save confirmation and Undo. A saved date remains in view when the confirmation row grows. Scrolling the days manually ends this behavior. The confirmation row sizes to the project note’s line height when only labels are enlarged. Each line and action can be reached within notification history. Opening history or enlarging labels keeps the scheduled controls in view. Manual scrolling or focusing a different card stops the follow behavior. A change to the scroll range alone preserves it
- **Keyboard:** Page Up/Down changes weeks, T returns to this week and W opens hours · Enter opens a focused card. P opens the planning menu. Alt+←/→ steps within the week. Alt+→ can place a Backlog or week card · Enter or Space on a day heading opens Day · Up/Down moves among cards. S opens scheduling. Shift+Enter on a day seeds toolbar capture. Escape cancels dragging
- **Shared components:** PageHeader, Menu, Dialog, Button, list motion
- **Evidence:** entry points, states and selectors derived from source (no check run): `unverified` · Use the keyboard and a touch hold to move a card, cancel a drag and preserve an exact date through capture: `unverified`

### Work list board destinations

`work.weekly-plan` · status **partial** · evidence unverified

- **Entry points:** Work destination `board/plan/<listBoardId>`
- **Destinations:** `board/plan/weekly`, `board/plan/<listBoardId>`
- **Source:** [`routes.ts`](../../modules/work/nav/routes.ts), [`WorkDomain.tsx`](../../modules/work/nav/WorkDomain.tsx), [`primary.ts`](../../apps/desktop/src/navigation/primary.ts), [`PlanWeek.tsx`](../../modules/work/views/PlanWeek.tsx), [`plan-week.css`](../../modules/work/views/plan-week.css)
- **Selectors:** route `board/plan/weekly`; text `Custom list unavailable`; text `Open Weekly plan`; route `board/plan/`, attr `data-backlog-empty`
- **States:** The weekly ID renders and highlights the same Weekly plan as `board/week`. Other accepted list IDs show Custom list unavailable. Open Weekly plan goes to `board/week` without creating a list. Empty Backlog takes less space. The week heading stays visible while working with the cards
- **Shared components:** StateView
- **Evidence:** entry points, states and selectors derived from source (no check run): `unverified`
- **Missing / limits:** Editable custom lists and list-board storage remain unavailable.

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

- **Entry points:** Open from a board card (Enter or title), List title, Glance, Calendar, Timeline, Review; destination `item/<itemId>` · Plan review → Open card or a confirmed linked creation
- **Destinations:** `item/<itemId>`
- **Source:** [`CardDetail.tsx`](../../modules/work/detail/CardDetail.tsx), [`DateEditor.tsx`](../../modules/work/detail/DateEditor.tsx), [`Checklist.tsx`](../../modules/work/detail/Checklist.tsx), [`ChipPicker.tsx`](../../modules/work/detail/ChipPicker.tsx), [`StatusPills.tsx`](../../modules/work/detail/StatusPills.tsx), [`HqLinks.tsx`](../../modules/work/detail/HqLinks.tsx), [`References.tsx`](../../modules/work/detail/References.tsx), [`detail-state.ts`](../../modules/work/detail/detail-state.ts), [`edits.ts`](../../modules/work/detail/edits.ts), [`detail.css`](../../modules/work/detail/detail.css), [`WorkLinks.tsx`](../../modules/work/references/WorkLinks.tsx), [`review.ts`](../../modules/work/references/review.ts), [`notification-clearance.ts`](../../modules/work/detail/notification-clearance.ts), [`nav.css`](../../modules/work/nav/nav.css)
- **Selectors:** text `This item isn’t in the Planner snapshot`; text `Loading the Planner…`; text `Changed elsewhere`; text `Archived`; text `Why`; text `Priority`; text `Kind`; text `Horizon`; text `A label, for example Garden`; text `Add a step`; text `Move step up`; text `Saved`; text `Saving…`; text `Save result unknown`; text `Offline · kept on this device`; attr `data-step-id`; attr `data-advanced`; class `work-detail-foot`
- **States:** side pane beside the page, or the shared Dialog sheet below 720 px. fields Why, Priority, Kind, Horizon, dates, labels, checklist, notes, HQ links, references. save indicator: Unsaved changes / Saving… / Saved / Save result unknown / Offline · kept on this device / Offline · not kept on this device; typed text stays in its field, and on this device where storage is available, until the Planner confirms it or it is discarded; only the text as it is now is sent, and text left while an earlier save is outstanding is sent after it; text HQ finds on this device when it opens stays in its field and is sent only with Send or after it is changed (leaving the field unchanged sends nothing); Escape in the title or area drops what was typed since the field was left, but nothing while Changed elsewhere asks; text another window left in the same field follows once the first is settled; a queued pick or list that needs a choice appears here with its value (Keep mine / Discard). changed elsewhere and archived banners; item missing from the snapshot title; loading the Planner. a pick, step or date shows at once while its save is on its way, and quick edits to one list are sent in order; an open date form or a step being typed that was changed or removed elsewhere asks (Keep mine / Use theirs) before it is saved, and the date form closes then because the notice keeps its dates; an unfinished date, step or link form belongs to its card and goes when another card or none is open. Design review links use a neutral snapshot. Work separates links for the active Design project from ordinary workspace links and read-only entries. Saved Planner references open only with a valid HTTP or HTTPS address. Other references display their label or address as plain text. The card scroll area leaves room for overlapping confirmations. Scroll to Archive and the planning note while Inbox Undo remains available
- **Keyboard:** checklist rows reorder with Move step up/down; Escape closes the sheet and restores focus to the card
- **Shared components:** Dialog, Menu, SaveIndicator, LinkPicker
- **Evidence:** entry points, states and selectors derived from source (no check run): `unverified`
- **See also:** [Work detail sheet](surfaces-overlays.md#work-detail-sheet), [Link picker dialog](surfaces-overlays.md#link-picker-dialog)

### Work capture and HQ drafts

`work.capture` · status **built** · evidence unverified

- **Entry points:** N outside typing or Status or date… in the toolbar · Board column add · Weekly plan + or Calendar date and time gestures through the toolbar · Design → Requests → Plan review opens a separate linked capture
- **Source:** [`QuickCapture.tsx`](../../modules/work/capture/QuickCapture.tsx), [`DraftsPanel.tsx`](../../modules/work/capture/DraftsPanel.tsx), [`drafts.ts`](../../modules/work/capture/drafts.ts), [`landing.ts`](../../modules/work/capture/landing.ts), [`suggest.ts`](../../modules/work/capture/suggest.ts), [`capture.css`](../../modules/work/capture/capture.css), [`keys.ts`](../../modules/work/nav/keys.ts), [`WorkDomain.tsx`](../../modules/work/nav/WorkDomain.tsx), [`ToolbarCapture.tsx`](../../modules/work/nav/ToolbarCapture.tsx), [`SyncStatus.tsx`](../../modules/work/board/SyncStatus.tsx), [`Rail.tsx`](../../apps/desktop/src/shell/Rail.tsx), [`section-navigation.tsx`](../../apps/desktop/src/shell/section-navigation.tsx), [`review.ts`](../../modules/work/capture/review.ts), [`nav.css`](../../modules/work/nav/nav.css)
- **Selectors:** text `Capture`, name `HQ drafts` (region), text `Status`, text `Date kind`, name `Day`, text `Planner unreachable`, attr `role="alert"`, class `work-capture`, text `Keep as HQ draft`, text `Remove date`, text `Status or date…`, attr `data-wk-capture-target`, text `Plan review`, text `Review design request`, text `Create in Work`, text `Open card`
- **States:** Capture requires a title. Inbox is the default. Board add sets its own starting status. Suggested dates require confirmation. Expanding the toolbar keeps the title and exact date including a proposed time range. Remove date clears the chip. Consuming the draft clears only the matching toolbar state. Capture feedback can target the Inbox list, Status board entry or current Work rail button. Ordinary offline capture can explicitly retain an HQ draft. HQ drafts lists local drafts. Unknown outcomes go through the Work Check path without automatic resubmission. Plan review seeds Review design request. It requires an online Planner with HQ links and an exact request revision. Existing matches offer Open card. Example, pending, held, changed or unsupported states can prevent creation. Create in Work rechecks both owners and validates the returned link before opening its card. Unverified saves require checking Work. This path has no offline draft or Save and add another. Weekly plan makes extra room beside the capture field for Status or date… with enlarged labels
- **Keyboard:** N opens ordinary capture. Escape dismisses an idle dialog. Enter saves from the title and Shift+Enter adds another in ordinary capture. Linked review requires Create in Work
- **Shared components:** Dialog, Menu, Button
- **Evidence:** entry points, states and selectors derived from source (no check run): `unverified` · Check explicit review creation, an existing linked card, missing capability and an unconfirmed reply: `unverified`
- **See also:** [Work Capture dialog](surfaces-overlays.md#work-capture-dialog)

## Cross-cutting

### Work references provider

`work.references` · status **built** · evidence unverified

- **Entry points:** Palette cross-HQ search and resolved Work links · Wiki reader → Find in Work → submit a title → open a result · Card detail → HQ links · Open a linked Design request from a Work card
- **Source:** [`index.ts`](../../modules/work/references/index.ts), [`provider.ts`](../../modules/work/references/provider.ts), [`References.tsx`](../../modules/work/detail/References.tsx), [`HqLinks.tsx`](../../modules/work/detail/HqLinks.tsx), [`reference-providers.ts`](../../apps/desktop/src/reference-providers.ts), [`domain.ts`](../../modules/wiki/app/src/domain.ts), [`view-work.ts`](../../modules/wiki/ui/src/view-work.ts), [`WorkDomain.tsx`](../../modules/work/nav/WorkDomain.tsx), [`references.ts`](../../apps/desktop/src/references.ts), [`PresentationShell.tsx`](../../apps/desktop/src/PresentationShell.tsx), [`ReturnPill.tsx`](../../apps/desktop/src/navigation/ReturnPill.tsx), [`CardDetail.tsx`](../../modules/work/detail/CardDetail.tsx), [`WorkLinks.tsx`](../../modules/work/references/WorkLinks.tsx), [`review.ts`](../../modules/work/references/review.ts)
- **Selectors:** class `work-hqlinks`, class `work-links`, class `work-advanced`, route `item/${item.id}`, text `Find in Work`, name `Search Work items` (searchbox), text `Wiki page`, text `HQ links are read-only`, class `hq-return-pill`, route `requests/requests`
- **States:** The provider searches workspace item titles. Resolution may open `item/<itemId>` over the last Work page. Stale or unavailable resolution can leave a read-only notice. From a Wiki lookup the shell retains the page as the return destination. From a Work card a resolved Wiki link can instead retain Work as the origin. Back restores that frame. Adding and removing HQ links needs Planner reference support and an available editor. Link to… also needs the reference port. Navigation starts no run. Current request links use the active Design project and omit private title updates. A mismatched project or unresolved target stays read-only. Back can return to the original Work item. Opening a Wiki link rechecks the exact namespace and page in the workspace. Selecting a different Design project does not retarget the link.
- **Shared components:** ReferencePort, LinkPicker, LinkList, ReturnPill
- **Evidence:** entry points, states and selectors derived from source (no check run): `unverified`
