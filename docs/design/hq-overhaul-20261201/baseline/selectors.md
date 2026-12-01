# OV-B0 selectors: how each surface was driven

Everything below was observed in the running desktop app at the baseline HEAD (see `summary.md`) and used by the
walk. "Name" means the accessible name (aria-label or visible text). Class names are the real scopes in the
repository. Nothing here is a proposal.

## How the driving works

- Control API: `node tools/dev-preview/ctl.mjs --session <name> <verb>` against a `serve.mjs` session (verbs used:
  `status`, `shot`, `domain`, `settings`, `click --text|--contains|--nth|--selector|--x --y`, `key --mods`, `type`,
  `eval`, `window`, `media`, `wait`, `settle`, `errors`, `svc down|up`, `ledger`, `log`, `quit`).
- `click --text` matches the accessible name exactly. Names that include a count or badge (for example the Social
  nav item "Library 4") need `--contains`, otherwise the click silently does nothing (see `summary.md` recipe notes).
- Duplicate names exist (two "Add view" buttons in the empty Design project, two "Try again" buttons on Work
  offline): use `--nth`, a `--selector`, or coordinates; `--nth` indexes in DOM order.
- Native OS dialogs (file chooser, folder chooser) cannot be driven; every journey that needs one is `blocked`.
- Drag: there is no native drag verb. Method per surface is in the table at the end of this file.
- The app is loaded from the built renderer (`apps/desktop/dist/index.html`, file URL); `document.title` is
  `<Domain> — HQ` (for example "Design — HQ").

## Shell (all domains)

| Surface | Selector / role / name | Notes |
| --- | --- | --- |
| Root | `.shell[data-hq-chrome="true"]`, class `is-rail-compact` when the rail is 64px, CSS var `--shell-rail-w` | `<html lang="en" data-theme="light\|dark">` is the quickest theme probe |
| Skip link | `a.shell-skip`, name "Skip to content", `href="#hq-content"` | Present; first tab stop |
| Top bar | `header.shell-topbar` | Scope text next to the project button changes per domain ("Work isn't project-scoped", "Social is scoped by brand", "Wiki is scoped by namespace") |
| Project button | button "Project: Local projects" (`.hq-btn--ghost.hq-btn--sm`) | |
| Data sources chip | `.shell-chip`, name "Data sources: …" (name carries the live status text) | Click opens the "DATA SOURCES" popover: one row per Social / Work / Local Wiki with a refresh icon and "Manage in Settings" |
| Search button | `.shell-search`, name "Search HQ and commands" (shows "Ctrl+K") | Opens the shell palette |
| Appearance | `.shell-segmented`, three `button[role="radio"]` named Light / Dark / System | At 760px wide it collapses to one icon button that cycles |
| Rail | `.shell-rail-item` buttons Design / Social / Work / Wiki; active one has `aria-current="page"` | Ctrl+1..4 switch domains |
| Settings | `.shell-rail-settings` (gear at the bottom of the rail) | Ctrl+, opens; Esc closes back to the previous domain |
| Rail splitter | `.hq-splitter[aria-label="Primary navigation width"]`, `role="separator"`, `aria-valuemin=64`, `aria-valuemax=280` | ArrowLeft/ArrowRight step 8px; labels go inline at ~128px, full rail at ~168px; double-click returns to compact |
| Shell palette | input `.hq-palette-input` (`role="combobox"`), aria-label "Search HQ or run a command…" | Groups: Go to, Design sections, Settings, Appearance, Show getting started, plus cross-domain results (WIKI, IN WORK, SEARCH) |
| Return pill | `.hq-return-anchor` > `button.hq-return-pill`, name "Back to <Domain> · <Section>" | Alt+← does the same. Appears after a cross-domain palette jump |
| Getting started | panel `section.gs-card` (aria-labelledby its title); collapsed pill `.gs-pill` "Getting started · n/5"; rows `.gs-item-button` | The pill re-expands in any domain; progress ring is `.gs-ring` (the settle tool reports `div.gs-bar` as a pending loading indicator) |
| Toasts | bottom-right, text-addressable ("Created '…'", "Moved '…'"), with Undo / Retry / Dismiss buttons | No stable class was needed; they were addressed by their text |

## Design

Bar: `nav[aria-label="Design"]` with `.hqd-nav-item` buttons Projects / Resources / Review / Requests / Runs
(`aria-keyshortcuts` Alt+1…Alt+5). Second-level list: `.hqd-section-item` (Projects: Projects, Discovery.
Resources: References, Components, Flows. Review: Canvas, Compare, Annotations, Taste. Requests: Requests, Imports.
Runs: none).

| Surface | Selector / name | Notes |
| --- | --- | --- |
| Design's own palette | button "Commands Ctrl K" (`.hqd-palette-button`); palette `.hqd-palette-*`, input "Go to, open, show…" (combobox) | Opened by Ctrl+K while focus is inside Design; shows only Design sections and commands |
| Panel toggles | `.hqd-icon-button[aria-label="Sidebar"]`, `[aria-label="Inspector"]` (both `aria-pressed`) | Ctrl+\ and Ctrl+Shift+\ toggle the same panels |
| Version stamp | `.hqp-version` | Version cards in a project |
| New project | button "New project"; inline form with a single text input and "Create project" / "Cancel" | Enter submits |
| Add view / Add version | buttons "Add view" and "Add version"; forms have a kind select (Page, Screen, Component, Prototype, Flow, Other) and, for versions, View select, Version label, Captured route, Viewport select | Per-view "Add version" exists only while a view has zero versions |
| Canvas surface | `.hq-canvas`; items `.hq-canvas-item[data-node-id]`; toolbar `button[aria-label="Add item"]`, `button[aria-label="Fit all"]` | "Add item" opens a menu of project versions |
| Canvas inspector fields | X / Y / W / H inputs, Locked, Hidden, "Reset to intrinsic size", Arrange (To front / Forward / Backward / To back), "Snap to grid", "Grid size" | |
| Requests / Returned | tabs named "Requests" and "Returned (0)" | Pill-style tabs; Components uses underline tabs (Components / Tokens / Motion) |
| Imports | section "Imports" under Requests; stepper Choose / Review / Done; "Choose files…" is disabled | |
| Discovery | "Refresh", "Filter by name", grid/explore toggle | The failed refresh raises a sticky error toast with Retry and Dismiss |

Keyboard-only paths worth knowing: Alt+1…5 for sections, F6 / Shift+F6 for regions, Esc closes a palette or prompt.
The canvas also supports arrow-key nudge (1px per press, each press is its own undo step) and Ctrl+A select all.

## Social

Nav items `.sd-nav-item`: Overview, Sources, Workbenches, Library (count), Calendar, Run history (count),
Channels & accounts. Brand picker is a button (menu) above the nav, "Manage brands" below it.

| Surface | Selector / name | Notes |
| --- | --- | --- |
| Calendar view switch | `button[aria-label^="Calendar view:"]`, a single button whose name states the current view and the next one ("Calendar view: Month. Switch to Week") | It cycles Month → Week → Day; on Day the name becomes "Calendar view: Day. Return to Day" |
| Agenda | separate toggle button "Agenda" | |
| Date navigation | "Previous", "Today", "Next"; Brand `<select>` | |
| Month chips / cells | `.cal-chip`, `.cal-day-number` | Hit-testing uses `elementFromPoint`; drag starts after 6px |
| Time grid | `.hq-calendar-time-event` (name carries the time, not the day); resize handle `.hq-calendar-time-resize`, name "Resize <title>" | |
| Undo | `button[aria-label="Undo last calendar change"]` (header) plus the toast's Undo | Both exist for the same change |
| Library | rows `.soc-lib-row-main`; filters are pill dropdowns (Active / Archived / All, brand, channel, date) | Editor has native selects for Brand and Channel and a native `<input type="date">` |
| Workbench | `.sw-rail-item` list; form tabs "Form" / "Advanced JSON"; "Load example"; "Run <name>" (Ctrl+Enter) | Result shows a run receipt number and a Queued → Running → Succeeded stepper |
| Services state | warning banner "Social service unreachable" with "Try again" and "Open Social settings"; header chip "Offline" or "Synced hh:mm" | |

## Work

Nav items `.wd-nav-item`: Glance, List, Calendar, Timeline, Review, Archive; Boards: Status board, By date, Plan
week; Planner settings. Each item shows a keyboard digit badge (1…7); some also show a count badge next to it
(for example "Review 9 6", "Status board 1 2"), so two badges sit side by side.

| Surface | Selector / name | Notes |
| --- | --- | --- |
| Capture | `.wd-capture-input` ("Capture to Inbox…", key N) | Plus an adjacent "Status or date…" field |
| Page scroller | `.wd-scroll` | Scrolled 361px sideways once in live mode after a reconnect (scrollWidth 1518 > clientWidth 1157) |
| Calendar view switch | `.wk-seg-item` named Month / Week / Day / Agenda (a real segmented control) | Different from Social's cycling button |
| Calendar day | `.wv-day-num` cells (drop targets for HTML5 DnD), `.wv-day-add`; chips are `draggable` | Drop zone "Drop a date here to remove it" |
| Keyboard hint | `.work-keyhint-button` ("Keyboard ?") | Board hint popover |
| Status board | cards carry `data-card-id`; drag via pointer (`createDragController`) | Columns past Active scroll sideways at 1440px; a circular chevron button scrolls |
| Detail panel | opens from a card; status chips Inbox / Considering / Next / Active / On hold / Done / Dropped; Why / Horizon / Priority / Kind / Area / Dates / Next steps / Notes | Overlays the right of the board |
| Service state | strip "Reachable observed hh:mm Settings"; offline: "Unreachable last tried hh:mm Settings"; board empty state "Planner service unreachable" with "Try again" | Offline also shows a second "Offline not synced yet · changes paused Try again" on the toolbar |
| Unconfirmed change | toolbar chip "1 unconfirmed Check", dashed bar with "Check now", row "Check asks the Planner whether it was saved…" with "Stop tracking", then "Apply: save it now" after reconnect | Live mode only |

## Wiki

`.wiki-side-item` (Home, each repository with its page count, Wiki settings), search `.wiki-searchbar-input`
(placeholder "Search the Wiki", `/` focuses it), `.wiki-topic-page-button` for topic pages. Page reader has
breadcrumbs, "Page details" disclosure, "Linked from" and "Links on this page".

## Settings

Opens over the app (rail stays). Header shows "Settings / <category>" and "← Back to <domain>". Left list:
Overview, Social & Work, Local Wiki, Projects & Jones (DATA SOURCES); Appearance, Updates (APP). Theme tiles are
`.theme-tile` (Light / Dark / System); dark palettes are `.palette-card` (Slate, Warm Graphite, Harbor, Sage) with
`aria-checked` on the selected one. Clicking a palette by visible text did not change the selection; clicking
`.palette-card:nth-child(n)` did (see `summary.md`). Overview has "Manage" per source and "Recheck all".

## Evidence hooks (cross-cutting)

- Theme: `document.documentElement.dataset.theme`; active domain: `.shell-rail-item[aria-current="page"]`.
- Console: `ctl errors --raw` (empty in all three modes for the whole walk).
- Window size: `ctl window 1440x900` / `760x560`; OS appearance emulation: `ctl media` (verified that "System"
  follows it).

## Drag and drop: method used per surface

| Surface | Native mechanism | Method used in this walk | Keyboard alternative (also verified) |
| --- | --- | --- | --- |
| Design canvas item move | pointer events, pointer capture | `eval`-dispatched PointerEvent sequence (with a `setPointerCapture` shim, because synthetic events have no capturable pointer) | Arrow keys nudge 1px, each undoable |
| Social calendar: tray draft → day | pointer events, 6px threshold, `elementFromPoint` | `eval`-dispatched PointerEvents | Header copy promises keyboard move for a selected draft; verified only in the time grid (next row) |
| Social time grid: tray → time slot, resize | pointer events | `eval`-dispatched PointerEvents on the event and on `.hq-calendar-time-resize` | Alt+arrows move by 15 min / across days; Alt+Shift+↑/↓ resize |
| Work calendar chip → day | HTML5 drag and drop | `eval`-dispatched DragEvent + DataTransfer on the chip and the `.wv-day-num` cell | Alt+←/→ on a focused chip moves a day (verified; the hint also documents Alt+↓ for a week, not exercised) |
| Work status board card → column | pointer events (`createDragController`) | `eval`-dispatched PointerEvents (ghost, column highlight, landing slot and settle all rendered) | Documented in the Keyboard hint (Alt+←/→ status, Alt+↑/↓ reorder); not exercised |
| Work timeline, Plan week | HTML5 drag / pointer | not exercised | Alt+←/→ documented in the hint bar, not exercised |
