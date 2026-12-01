# OV-B0 flow walk: the real HQ desktop app, before the overhaul

A user-style walk through every flow of the real Electron app, run under Xvfb on a Linux VPS. Screenshots are in
`shots/`; `[NNN]` below is the three-digit prefix of a file in that folder (`shots/manifest.json` has the full name,
area, step, theme, size, HEAD and mode of each). Selectors and drive methods are in `selectors.md`. The top-20 issue
list and the run recipe are in `summary.md`.

## Run facts

- Repository state: `work/hq-foundation` tip, HEAD `495adfb1b77014918523d1348380387fdb17cd24` (merge of PR 217), clean
  tree, built fresh (renderer plus Electron output) before the walk.
- Runtime: Electron 44.9.0, Node 26.14.0, Python 3.13.5 (live mode), Liberation Sans as the only available face,
  1440x900 default window, 760x560 for narrow checks.
- Modes walked: example (default, built-in synthetic data), `--mode live` (real stdlib Planner behind a recording
  proxy; Social is an empty read fixture), `--mode offline` (endpoints configured, nothing listening).
- Console: `ctl errors` was empty at the end of every session (example, live, offline). The capture tour reported
  0 console entries too. The only repeated tool warning is a "still showing loading indicators" note for
  `div.gs-bar`, the progress element of the getting-started panel.
- Drag method: there is no native drag verb in the control API, so drags were `eval`-dispatched pointer events (or
  DragEvent + DataTransfer for the Work calendar's HTML5 drag and drop). Keyboard moves were driven with real key
  presses. Both are labelled per step. A synthetic drag proves the handler and the visual states, not the feel of a
  real hand drag (no inertia, no jitter, no hover dwell).
- Data: example/synthetic only. No real account, folder, URL or service was configured. Native dialogs were never
  opened.
- Timezone: Work uses the machine's local zone; Social's example fixture states a different zone
  (see summary issue 7).

### Evidence vocabulary

`verified` = exercised end to end and the result observed. `blocked` = could not be exercised here, with the reason.
`inconclusive` = exercised but the cause or result is not established.

## Journey index

| # | Journey | Mode | Status | Shots |
| --- | --- | --- | --- | --- |
| J1 | First launch, getting-started panel | example | verified | 001-014, 016-019, 021, 022, 120, 121 |
| J2 | Design: create project, view, version | example | verified | 024, 026-028, 031 |
| J3 | Design: canvas add, select, move, nudge, undo, fit | example | verified (synthetic pointer) | 032-036 |
| J4 | Design: Compare, Annotations, Taste | example | landings verified; real content blocked | 038-042 |
| J5 | Design: Requests, Returned, Runs, Imports | example | landings verified; creating a request and importing blocked | 043, 044, 047, 048 |
| J6 | Design: Resources (References, Components, Flows) and Discovery | example | landings verified; Flows/live preview blocked; reference graph via synthetic harness | 049-056, 138-140 |
| J7 | Command palettes (shell and Design), cross-domain jump, return pill | example | verified | 057, 058, 060, 062 |
| J8 | Social: Overview | example | verified | 063 |
| J9 | Social: Calendar Month, drag a draft to a day, undo | example | verified (synthetic pointer) | 064-066 |
| J10 | Social: Calendar Week/Day/Agenda, time slot, resize, keyboard, conflict | example | verified; recurrence not present in UI | 067-072 |
| J11 | Social: Library and draft editor | example | verified | 073, 074 |
| J12 | Social: Workbenches (run), Sources, Run history, Channels | example | verified | 075-080 |
| J13 | Work: Glance, List, Review, Archive | example | verified (read paths; row actions not exercised) | 082, 090-092 |
| J14 | Work: Calendar Month/Week/Day/Agenda, drag and keyboard reschedule | example | verified (synthetic DnD) | 083-086 |
| J15 | Work: Timeline | example | landing verified; drag not exercised | 087 |
| J16 | Work: Status board drag, undo, capture; By date; Plan week | example | board verified (synthetic pointer); Plan week drag not exercised | 081, 088, 089, 093, 094, 096 |
| J17 | Work: card detail panel | example | verified | 062 |
| J18 | Wiki: browse, read, search | example | verified | 097-101 |
| J19 | Settings, every category | example | verified; native dialogs blocked | 102-107 |
| J20 | Appearance cycle and the four dark palettes | example | verified | 106, 108-114 |
| J21 | Shell chrome: rail resize, panel collapse/restore, shortcuts | example | verified | 115, 117, 118 |
| J22 | Narrow windows (760x560) | example | verified at two sizes only | 011-014, 016-019, 122, 123 |
| J23 | Live Work: capture, outage, unconfirmed change, reconnect, replay | live | verified | 124-129 |
| J24 | Live Social (empty read fixture) and a service outage | live | verified | 130-132 |
| J25 | Offline: Work, Social, Wiki, Design, data-source popover | offline | verified | 133-137 |

## Comparison with the 2026-11-03 cross-app flow assessment

| Item | Then | Now |
| --- | --- | --- |
| X1 first launch has no orientation | High | Partly addressed: a getting-started panel opens on first launch [021] and collapses to a pill [022]. The Projects empty state still shows an amber "Cached" badge with zero projects [001], and the panel covers content (summary issue 8). |
| X2 palette stops at Design | High | Shell palette now finds Wiki topics, Work cards and Wiki search [060, 062]. Ctrl+K inside Design still opens a second, Design-only palette that answers "work" with "No matching commands" [058]. Not resolved. |
| X3 three status sources disagree | High | Still reproduces: Work strip "Reachable" while the Planner is down [127]; Social unchanged until a request fails [132]; Local Wiki "Indexing" in the sources popover [137] and Settings [104] while the Wiki says Ready [135]. |
| X4 full-pane errors in Social and Wiki | High | Changed: Social shows an inline banner with Try again and Open Social settings [134]; Work shows an in-board empty state [133]; Wiki does not depend on a service [135]. New problem: skeleton cards stay under the terminal error (summary issue 12). |
| X5 cross-module references / way back | High | Back pill and Alt+← exist and work [062]. The destination shows a raw route slug ("projects/discovery"). |
| X6 narrow windows | Medium | Rail compacts and Social is much better [123]; Work's month calendar is still squeezed into ~220px [122]. |
| X7 keyboard-only | Medium | Verified: Ctrl+1..4, Ctrl+, Esc, Alt+1..5, F6, Ctrl+\, Ctrl+Shift+\, skip link present. Roving focus in the rail not tested (inconclusive). |
| X8 "Project" differs per domain | Medium | Addressed in the top bar: "Work isn't project-scoped", "Social is scoped by brand", "Wiki is scoped by namespace" [133-135]. |
| X9 Wiki not searchable from other domains | Medium | Addressed [060]. |
| X10 no motion | Medium | Board drag has a lifted, tilted ghost, a highlighted column and a settle [088, 089]; reduced-motion capture was used for the tour. Timings and the panel collapse animation were not measured (inconclusive). |
| X11 appearance cycle | Low | Addressed: a Light/Dark/System segmented control [001]. |
| X12 window title | Low | The domain is in the title ("Design — HQ"); finer location not checked. |
| X13 developer text in user flows | Low | The visible part of the Work card detail has none [062], but the lower half was not scrolled (inconclusive). A raw route slug appears in "From Design · Projects · design · projects/discovery". |
| X14 glyph tofu | Low | Still reproduces: the palette footer's "open" key renders as an empty box [060] and the empty References icon tile is blank [049]. |
| X15 stale capture notice | Low | The recovery model changed to "unconfirmed" changes (J23); the old stale text was not seen. |
| X16 gallery form | Low | Not exercised ("Enroll a gallery…" not opened) [105]. |

---

## J1. First launch and the getting-started panel (example, verified)

1. Start the app. It lands on Design › Projects with the getting-started panel open at bottom-left [001, 021].
2. Read the page: "No projects yet" card, "Choose projects folder / Refresh / Forget folder", "Interactive project"
   heading, and an inspector on the right showing Location, Appearance, Chrome state and a keyboard list.
3. Collapse the panel: it becomes a pill "Getting started · 1/5" [022]. Re-open it from any domain [120].
4. Click a checklist item ("Connect Work (Planner)"): Settings opens on Social & Work with the Work row outlined
   [121]. Using the palette moves the counter 1/5 → 2/5, and it reads 3/5 later in the walk [090].
5. Visit all five domains at 1440x900 and 760x560, light and dark [001-014, 016-019].

Issues:
- The panel covers about 340x620px of the nav and content on first launch [021]. Collapsed, the pill sits on top
  of whatever is at bottom-left: Social's sidebar footer note [063], Wiki's "Ready" status [097], the Work and
  Wiki sidebars, the Design canvas "Saved" status. It never docks into the rail.
- The pill and panel use a progress ring that reads as a spinner; the capture tool flags it as a pending loading
  indicator every time.
- "Cached" amber badge on an empty projects list says nothing useful [001]. The "No projects yet" card nests a
  second bordered box whose text sits tight under its buttons, and the "Interactive project" heading is 12px under
  the card.
- "Add a Wiki repository" is ticked in the checklist while the text still says "Indexing…" (X3 again).
- Dismissing ("Getting started hidden — reopen it from Ctrl K › Show getting started" with Undo) is a good pattern.

Console: none.

## J2. Design: create a project, add a view, add a version (example, verified)

1. Projects › "New project": an inline form with one input ("For example, Spring launch"). Type a name, Enter. Toast
   "Created 'Autumn launch'" [024]. The inspector does not change.
2. The new project opens with its title as an editable, auto-focused big heading (a blue ring around a large field)
   and "0 views · 0 versions", with "Add view" and "Add version".
3. "Add view": name, kind select (Page, Screen, Component, Prototype, Flow, Other), Enter. Toast. [026]
4. "Add version": View select, Version label, Captured route ("/"), Viewport (Desktop 1280x800, Laptop 1440x900,
   Tablet 820x1180). Toast "Added … Versions are immutable. Earlier ones are unchanged." [027, 028]
5. The version card shows a "No preview" tile, a check mark, chips (1280x800, Owner-created) and the route [031].
   The selected-version detail (Source revision "not recorded", Capture digest "not recorded") is below the fold,
   and the toast sits on it.

Issues:
- The title field looks like an unexplained input box (J2.2).
- The top "Add version" form preselects the last view rather than the one you meant; the per-view "Add version"
  button exists only while the view has no versions.
- Duplicate button names (two "Add view") make scripted and screen-reader navigation ambiguous.
- Example mode has no way to attach a capture to a created version: every version has "No capture yet", which blocks
  J4 and J5.

Console: none.

## J3. Design canvas (example, verified with synthetic pointer events)

1. Review › Canvas on a project with versions. Empty dotted canvas fills only the left ~570px; the canvas inspector
   says "Select an item to see its capture, source and frame." [032]
2. Toolbar "Add item" opens a menu of versions [033]. Add one [034]; add three more [035].
3. All four items land at the same world position (46,185 at 480x300), stacked so only the top one is visible. No
   offset, no auto-layout, no toast.
4. Select an item: inspector shows preview, name, Provider, Viewport, Pinned revision, Provenance, X/Y/W/H, Locked,
   Hidden, "Reset to intrinsic size", Arrange, Source details; grid settings "Snap to grid", "Grid size".
5. Drag (synthetic pointer events): the item moves and snaps to grid. "Fit all" zooms to 31% [036]. Ctrl+A selects
   all. Arrow keys nudge 1px; each press is a separate undo step, and Ctrl+Z reverts one pixel.
6. Reopen the canvas: items persisted, camera did not (back at 100%).

Issues:
- Stacked items with no feedback (J3.3). X/Y/W/H inputs are lavender-filled, unlike other inputs.
- The first "Add item" click appeared to do nothing (item count stayed 0); the retry worked. Cause not isolated:
  `inconclusive` (may be a mis-targeted scripted click).
- Two inspectors: the shell inspector (far right) shows a static keyboard list while the canvas inspector is docked
  inside the pane.
- Camera is not persisted after "Fit all".

Console: none.

## J4. Design: Compare, Annotations, Taste (example; landings verified, content blocked)

1. Review › Compare [038]: with capture-less versions a warning bar says "Nothing changed — That version has no
   static capture. Switch to live preview to view it.", while the page body says "Nothing to compare yet / Choose a
   version to start comparing." even after choosing one. "Add panel" menu works [039]; two panels [040].
2. Review › Annotations [041]: "No saved project version is available to annotate." with no action, although the
   project has five versions.
3. Review › Taste [042]: "No saved versions for this project yet." and no project scope header (other Review pages
   show "PROJECT … Change").

Status: Compare strip / before-after / swipe / matrix, Annotations and Taste with real content are `blocked`:
creating a capture needs a source project or a native import, neither available in example mode.

Issues: contradictory copy for the same state across the three pages; "Nothing changed" is the wrong title for a
missing capture; the palette lists Compare modes (Strip, Before-after, Swipe stage, Matrix) that the page does not
surface.

## J5. Design: Requests, Returned, Runs, Imports (example; landings verified, creation blocked)

1. Requests [043]: the "New request" form is open by default with a banner "No version can start a request yet —
   Capture one from a source project / Open Projects", while versions are listed below with radio buttons ("No
   source revision yet"). The version list is an inner scroll area clipped mid-card; "Create request" is disabled;
   "No requests in this project yet." sits below. Tabs: Requests / Returned (0).
2. Returned tab [047]: status legend (Simulated, Agent-reported, Owner-reported, Natively verified, all 0), "Nothing
   has come back yet", disabled "Record a manual return", and a card "Choose a returned item to review it here"
   even though nothing exists.
3. Runs [044]: "Frozen requests in this project / No request has been frozen" and a dashed card repeating the same
   message; "Navigation sends nothing." appears twice.
4. Imports (Requests › Imports) [048]: page opens scrolled to the rights fieldset, which has an unstyled 1px black
   legend border; "Choose files…" is disabled ("File selection is unavailable in this build"); stepper Choose /
   Review / Done.

Status: creating a request, recording a return, freezing a request and importing files are `blocked` (no capturable
version; native file dialog).

Issues: pre-opened form fighting its own banner; duplicated empty states; Imports is reachable only through
Requests, not from Resources where users look for references; the fieldset styling is inconsistent with the rest
of Design.

## J6. Design: Resources and Discovery (example; landings verified)

1. References [049]: "Bring in designs to compare" card, an icon tile that renders as an empty rectangle, "Import
   screenshots" (native dialog: `blocked`), "Show my project folders".
2. Components / Tokens / Motion [050-052]: underline tabs, each a single grey line ("No components yet." / "No
   design systems yet." / "No motion studies yet.") with no hint how to populate. The underline tab style differs
   from Requests' pill tabs.
3. Flows [053]: a good three-step explainer (open live preview, capture, add screen to flow) and "Go to the live
   preview", but the Interactive source project select offers only "Choose a source project", so live preview,
   capture and Flows are `blocked` here ("Live preview needs durable storage and a desktop preview connection").
4. Discovery [054-056]: "Source projects" grid/explore toggle [055], Filter, "This device" with "Not refreshed yet".
   Refresh produces an error three times at once: red "Error never updated" on the card, a red bar "This device ·
   error — Project catalog: unavailable. Showing the saved catalog." with Retry, and a toast "Couldn't refresh This
   device" with Retry and Dismiss [056]. The toast then stays across domain switches for 15+ seconds [058, 060].
5. Reference graph and library (synthetic harness, see below) [138-140].

Synthetic harness note: the real References section needs imports (native dialog), so it was run through the
repository's own combined harness (`modules/design/references/harness`, preview on port 5191), loaded in a plain
Electron window, not the HQ shell. It shows three seeded cards [138], a card detail lightbox with provenance and
Previous/Next "3 of 3" [139], and the Reference graph with a selected page and a captures side panel [140]. It is
fake in-memory storage; layout and wording are real, shell chrome is absent. Observations: the lightbox is a
`role="dialog"` with `aria-modal="true"`; its preview area is mostly empty gray below a small image; "3 of 3" pages
through only three cards. The import path was `blocked`: clicking "Import screenshots" opens the native chooser and
the harness refused it without a user gesture.

Status: landings `verified`; import, Flows, live preview `blocked`; the reference graph `verified` only as a
synthetic harness.

## J7. Command palettes and cross-domain navigation (example, verified)

1. In Design press Ctrl+K: Design's own palette opens (input "Go to, open, show…"; groups Go to, Sections, View)
   [057]. Type "work": "No matching commands" [058]. This palette also lists sections not visible in the UI: Flows ·
   Player / Storyboards / Outline / Board, Compare · Strip / Before-after / Swipe stage / Matrix, Components ·
   Tokens / Motion, Hide sidebar / inspector.
2. Click "Search HQ Ctrl+K" in the top bar: the shell palette opens (input "Search HQ or run a command…"; groups Go
   to with Ctrl+1..4, Design sections, Settings, Appearance, Show getting started). Type "bread": WIKI Topics · App
   Development; IN WORK "Learn three bread recipes · Work card"; SEARCH "Search Wiki for 'bread'" [060].
3. Choose the Work card: the domain switches to Work, the card's detail panel opens, a floating "Back to Design ·
   Projects  Alt ←" pill appears at top centre, and the board shows "From Design · Projects · design ·
   projects/discovery" above it [062]. Alt+← and the pill both return.

Issues:
- Two palettes behind one shortcut, with different looks and different results; Design's second "Commands Ctrl K"
  button duplicates the top bar's.
- The palette footer's "open" key renders as an empty box; a double blue underline sits under the input [060].
- The return pill floats over the Work header strip; the breadcrumb leaks a route slug.

## J8. Social Overview (example, verified)

1. Social opens on Overview [063]: status strip (Analysis, Drafts, Live collection, Accounts), Next up, Needs
   attention, Recent research, Linked across HQ.
2. Example dates are in the past (planned "Mon 2 Nov, 29 days ago"), so the page says "Nothing is planned from today
   on, so these are the nearest past dates."

Issues: dense for a landing page; the getting-started pill overlaps the sidebar footer note ("Analysis runs on data
you supply. Nothing is collected or posted automatically.").

## J9. Social calendar, Month: schedule and undo (example, verified with synthetic pointer events)

1. Calendar [064]: header "Your editorial plan. Drag a draft to a day, or select it to move it with the keyboard."
   Previous / Today / Next, a native Brand `<select>`, Agenda, and one view button. Banner "Nothing planned this
   month · Last planned: Nov 2". A "No date yet" tray (2 drafts) on the right, collapsible.
2. Drag an undated draft onto Dec 9: a chip appears, the banner row disappears and the grid jumps up 54px (layout
   shift) [065]. Toast "Moved 'Notes on a slower posting rhythm' to 9 Dec 2026. Planning change only · nothing
   posted [Undo]", plus an inline Undo in the header and a live-region announcement.
3. Undo: chip returns to the tray [066].

Issues: the banner/grid layout shift; two Undo affordances for one change; the native Brand select is unstyled and
taller than neighbouring controls; the view button is labelled by the current state, not the action.

## J10. Social calendar, Week / Day / Agenda (example, verified)

1. Switch to Week with the single view button [067]. Hint bar: "Times in Europe/Berlin. Drag to move · drag the lower
   edge to resize · Alt + arrows to move · Alt + Shift + ↑/↓ to resize." Hours start at 9:00 a.m.; a tall empty
   "All day" row; a red now-line.
2. Drag a draft from the tray onto the grid at ~11:15: it lands at 11:30–12:00 [068].
3. Keyboard on the event: Alt+↓ moves 15 minutes, Alt+Shift+↓ extends 15 minutes, Alt+→ moves to the next day
   (Wed → Thu) [069]. The accessible name carries the time but not the day.
4. Pointer resize via the lower-edge handle ("Resize <title>"), +48px = +45 minutes: verified.
5. Drop a second draft at 12:00 on the same day: both events sit side by side at ~52px, titles truncated ("Note…"
   "Steep…"), with no conflict warning or overlap marker [070]. Toast "Moved 'Steeping times thread' to 3 Dec 2026 at
   12:00 p.m. (Europe/Berlin), 30 min." + Undo (gone after ~10s).
6. Switch to Day: single column, banner "Nothing planned on this day. Next planned: Dec 3 →" [071]. The view button
   now reads "Calendar view: Day. Return to Day". Switch to Agenda: only that day, "No planned drafts in this range",
   while the tray says "Everything is planned" [072].

Status: scheduling, rescheduling (drag and keyboard), resize, assign-time and undo are `verified`. Conflict handling
is absent (no warning). Recurrence: not found anywhere in Social (Library has only a date field); recorded as
"no such feature in the UI", not as a defect.

Issues: unchosen time zone shown; no conflict signal; the view button cycles through Day with a nonsense label;
Agenda and the tray contradict each other; day not announced after Alt+→.

## J11. Social Library and draft editor (example, verified)

1. Library [073]: "Drafts 4 of 5" list with Active / Archived / All and brand/channel/date filters as pill
   dropdowns; right pane "Select a draft".
2. Open a draft [074]: provenance banner ("From run · Signal inbox…"), title with a 21/200 counter, body with a
   59/280 ring, a channel preview card ("Nothing is posted"), Checks, native Brand and Channel selects, a native
   date input with "Clear date", "Linked across HQ" (Link to…, Check references), Archive, "Save draft Ctrl S",
   "Saved v2 · 10:55 AM".

Issues: date only here (time only via the Week grid); native selects and date input clash with the pill dropdowns.

## J12. Social Workbenches, Sources, Run history, Channels (example, verified)

1. Workbenches [075]: a catalogue by intent (Discover, Create, Measure, Plan, Connect) with "Limit" labels, "Typed
   file import · Advanced JSON" and last-run chips.
2. Open "Writing studio" [079]: left rail plus a form (Form / Advanced JSON tabs, "Load example", "Run Writing
   studio Ctrl Enter"). Run (example): a result with run receipt 00001000 and a Queued → Running → Succeeded
   stepper, toast "Writing studio finished [View results]" [080]. The sidebar run counter went 5 → 6.
3. Sources [076], Run history [077], Channels & accounts [078]: six channels (X, LinkedIn, TikTok, Instagram,
   Facebook, Reddit) with Planned/Available chips, disabled "Connect account…", and an honest "Why accounts can't
   be linked yet" card.

Issues: the workbench page scrolls its own header away; otherwise truthful and calm.

## J13. Work: Glance, List, Review, Archive (example, verified read paths)

1. Glance [082]: greeting ("Late night planning"), counts line, status chips, Now / Next 21 days / Inbox columns,
   "Worth a look" and "Recently changed". Clean. The live version is [125].
2. List [090]: 14 items in a table with inline status/why/horizon/priority selects. Titles are truncated to about
   five characters ("Rene…", "Draft …", "Sort t…") because an "Example" badge and the icon take the title column;
   rows cannot be told apart without the next-date chips. The Status header shows a sort arrow.
3. Review [091]: prompts with keycaps (Need N, Want W, … Considering/Next/Active) and cards for Overdue deadlines,
   Targets that have passed, Active but quiet, Horizon and date disagree, No "why" yet. Dense but readable.
4. Archive [092]: landing only.

Issues: List title truncation (high impact); each nav item shows a keyboard digit and, for some, a count badge next
to it ("Review 9 6", "Status board 1 2"), which reads as two competing numbers; the strip says "Sample data · not set
up · Set up" and a second "Example data" chip sits in the toolbar. Row actions in List/Review/Archive were not
exercised.

## J14. Work calendar (example, verified with synthetic DnD)

1. Calendar [083]: Month | Week | Day | Agenda as one segmented control (unlike Social's cycling button); weeks
   start on Sunday (Social starts Monday); kind filter chips (Targets, Deadlines, Starts, Events); a coarse-date
   band ("Learn three bread recipes · Week of Dec 14") spans the week; an Unscheduled tray with "Schedule";
   "Inbox captures"; a drop zone "Drop a date here to remove it"; an "Outside this month" list.
2. Drag the deadline "Repaint the garden shed" from Fri Dec 4 to Mon Dec 7 (DragEvent + DataTransfer): moved; toast
   "Moved 'Repaint the garden shed' to Mon, Dec 7. Planning change only · no run started [Undo]" [084].
3. Keyboard: focus the chip, Alt+→: Mon Dec 7 → Tue Dec 8, focus retained, live region announces the move.
4. Week [085]: banner "Times in <the machine's local zone>" (Social said Europe/Berlin on the same machine);
   hours start at 7:00 a.m.; an event "Renew the librar…" shrinks to a one-line 24px stub; all-day chips truncate
   ("R… Overdue"). Agenda [086].

Issues: month chips truncate at ~110px; after the first edit a "Saved 4:58 AM EST" indicator appears and wraps the
filter chips to a second row, pushing content down 42px; the two calendars disagree on week start, default hour
and zone wording.

## J15. Work Timeline (example; landing verified)

Timeline [087]: horizon lanes (Now, Soon, Later, Someday, No horizon) across eight quarters; markers: diamond =
deadline, square = event, dot = target, bar = span, dashed = coarse; Earlier / Today / Later navigation. Row titles
truncate to ~14 characters at 1440px. Dragging in the timeline was not exercised (`inconclusive`: not attempted).

## J16. Work boards: Status board, By date, Plan week, capture (example)

1. Status board [081]: columns Inbox, Considering, Next, Active, On hold, Done, Dropped. At 1440px, columns past
   Active are off-screen behind a horizontal scroll with a circular chevron button; a "Keyboard ?" popover lists keys.
2. Drag "Sort the old postcards" Inbox → Considering (synthetic pointer events): a ghost lifts and tilts with a "Move
   to Considering" tooltip, the column highlights, a dashed landing slot appears, then it settles [088, 089].
   Toast "Moved 'Sort the old postcards' to Considering · Planning change only · no run started [Undo]".
3. Capture a new item through the capture bar: the card is added to the Inbox [096] and a "Saved hh:mm" indicator appears in the toolbar.
4. By date [093]: a read-only board grouped by each card's own dates (Today, This week, Later, Undated) with the
   copy "This board is read-only, so dragging is off." Clear.
5. Plan week [094]: Backlog plus seven day columns; every card repeats "Plan for…" (with a circle) and "Date kind"
   buttons; hint "Drag or use Plan for… (P). Alt+←/→ moves a day." Dragging here was not exercised.

Issues: the top-bar breadcrumb reads "Work › Board" for By date and Plan week (stale); the Planner settings page
(next) shows the capture bar touching the title with no gap.

Planner settings [095]: values are read-only ("HQ does not change these settings yet": week starts Sunday, display
zone, quiet after 21 days); Export planning card with disabled JSON/Markdown ("Export unavailable. No Planner export
connection is available."); the card's left edge is 20px off the text above it.

## J17. Work card detail panel (example, verified)

Open a card (from the board, or from the palette [062]): a right panel with status chips (Inbox, Considering, Next,
Active, On hold, Done, Dropped), Why, Horizon, Priority, Kind, Area (text), Dates (Target, "Week of Dec 14", Edit,
Remove, "+ Add a date"), Next steps, Notes. It overlays the right of the board and clips the Next column mid-card.

## J18. Wiki (example, verified)

Home [097]: two repository cards (BusinessLessons 9 pages, App Development 4) with "Ready", an "Updated 11 months
ago" hash, "Browse topics" and "Details", then "Topics to explore" chips. Repository [098]: segment toggle between
repositories, "Filter topics", Expand/Collapse all. Page reader [099]: breadcrumbs, metadata chips, aliases, "Page
details", "Linked from (2)" and "Links on this page (2)", Back/Forward and History. Search "/" shows typeahead [100]
and results [101].

Issues: the search field's magnifier sits on the first letter of the placeholder [097]; content is left-aligned with
large empty space on both sides at 1440; the "Ready" status at the sidebar foot is covered by the getting-started
pill. The reader itself is clean.

## J19. Settings, every category (example, verified)

Settings opens over the app with "Settings / <category>" and "← Back to <domain>". Overview [102] (health list, a
"Manage" per source, "Recheck all"); Social & Work [103] ("Check connection" disabled while unset; "Change X address"
not opened); Local Wiki [104]; Projects & Jones [105] ("Choose local projects folder…" needs a native dialog:
`blocked`; "Enroll a gallery…", "Save a connection…", "Authorize in browser…" disabled; none opened); Appearance
[106]; Updates [107] ("Updates unavailable…" with greyed checkboxes, one checked and disabled).

Issues: Local Wiki says "Indexing" in Overview while the Wiki says Ready, until "Recheck all"; many controls are
disabled or read-only without a path to enabling them; Back label depends on the previously active domain.

## J20. Appearance and dark palettes (example, verified)

Topbar: Light / Dark / System radios. System follows the OS (emulated light and dark: verified). Settings ›
Appearance has theme preview cards, a "Dark palette" chooser (Slate, Warm Graphite default, Harbor, Sage) with a live
preview, and "Customize colors" [106, 108-111]. Palette switch applies across domains [112-114]. All four palettes are selectable and apply live; Warm Graphite is the default.

Issues: Appearance layout shifts ~7px when switching light → dark (a sentence disappears); a click on a palette's
visible text did not select it, only a click on the card did (`.palette-card`). The rail splitter's focus ring is a
loud orange double stripe in Warm Graphite [115].

## J21. Shell chrome (example, verified)

Rail: compact by default (64px: icon plus 11px label). The splitter resizes with ←/→ in 8px steps; labels go inline
at ~128px and the full rail with "Settings" at ~168px [115]; double-click returns to compact. The rail has no
collapse button: discoverable only through the tooltip. Design Sidebar and Inspector buttons (and Ctrl+\ /
Ctrl+Shift+\) collapse and restore [117, 118]; with both collapsed the splitters render as bright white stubs and
content reflows full width.

Issues: the splitter focus ring; splitter stubs; panel animation not measured.

## J22. Narrow windows, 760x560 (verified at two sizes)

Capture tour at 760x560, light and dark [011-014, 016-019]: the rail stays compact; Social's sidebar collapses to an
icon strip and the editor goes full width [123] (old X6 fixed); at 760px the Appearance radios collapse to one icon
button that cycles and "Search HQ" loses its Ctrl+K hint. Work at 760 [122]: the Views list takes 150px, filters
stack, and the seven-column month is squeezed into ~220px with the tray beside or below; the grid is mostly below
the fold and "Saved hh:mm" wraps. Only 760x560 and 1440x900 were exercised.

## J23. Live mode: Work capture, outage, unconfirmed change, reconnect (verified)

1. Start `--mode live`. Work loads 8 real example cards ("Example: …") [124, 125]; the strip reads "Reachable
   observed hh:mm · Settings" (replacing "Sample data not set up").
2. Capture "Water the ferns": the request reaches the real Planner (`POST /api/items`), toast "Captured … to Inbox",
   "Saved hh:mm" [126].
3. Take the Planner down (`ctl svc down work`), then capture "Call the plumber": not saved; toast "Not confirmed yet.
   It stays marked Unconfirmed until the same request is answered. [Check]" [127]. Three stacked bars appear: a
   toolbar chip "1 unconfirmed Check", a dashed bar "1 unconfirmed · Unconfirmed changes are kept for this session
   only. Check now", and a row "New item 'Call the plumber' · Unconfirmed · Check asks the Planner whether it was
   saved; nothing is re-sent · Stop tracking". The unconfirmed card does not appear on the board.
4. Meanwhile the domain strip still says "Reachable observed hh:mm" while the Planner is down (X3).
5. Bring the Planner back (`ctl svc up work`) and "Check now": toast "Work service reconnected"; the row offers
   "Apply: save it now" (`POST /api/requests/replay`); applying shows "An unconfirmed change is now saved." [128, 129].

Issues: three redundant bars for one pending change, flush against the "Status board" heading; the page container
(`.wd-scroll`, scrollWidth 1518 > clientWidth 1157) was scrolled 361px sideways after "Check now", clipping the
toolbar, banners and Inbox column on the left [128] (trigger not isolated: `inconclusive`; two nested horizontal
scrollers); the strip never turns red during an outage.

## J24. Live mode: Social (empty read fixture) and an outage (verified)

Overview, Library and Calendar show truthful empties: "No drafts yet" with a "New draft" CTA [130]; the Calendar
shows "Time grid is read-only · Timed planning needs a newer Social service. Date-only planning remains available."
and an unchanged month grid [131]; the header chip reads "Synced hh:mm" and the strip "Reachable observed hh:mm".
Take Social down (`ctl svc down social`) and navigate Calendar → Library: the chip still says "Synced hh:mm" and the
strip "Reachable" [132] — no quiet re-check, so an outage surfaces only when a request fails.

## J25. Offline mode (verified)

1. Work [133]: strip "Unreachable last tried hh:mm Settings"; board region "Planner service unreachable / No
   planning snapshot has loaded yet, so nothing is shown. Nothing was changed. [Try again]". A second "Offline · not
   synced yet · changes paused · Try again" sits at the right of the toolbar. The capture bar and filters still
   render. "Try again" advances the strip's time (11:11 → 11:13) and the state stays Unreachable; no checking state
   was visible in the ~0.5s window.
2. Social [134]: strip "Unreachable"; a warning banner "Social service unreachable … Unsaved text in open drafts is
   kept for this session." with "Try again" and "Open Social settings"; brand picker "Brands unavailable"; header
   chip "Offline"; and four skeleton cards that stay under the banner indefinitely.
3. Wiki [135]: reads its bundled corpus; both repositories Ready. Design [136]: identical to example (local), with
   the "Cached" badge.
4. Data-source popover [137]: Social "Unreachable · last tried", Work "Unreachable · last tried", Local Wiki
   "Indexing" while the Wiki domain says Ready.

Issues: persistent skeletons under a terminal error; capture controls shown while "changes paused"; two "Try
again" buttons on one page; Wiki status disagreement (X3).

## Not exercised, and why

| Item | Status | Reason |
| --- | --- | --- |
| Design Compare strip / before-after / swipe / matrix, Annotations, Taste with content | blocked | Versions made in example mode have no capture; no source project; imports need a native file dialog |
| Design Requests creation, Returned review, Runs content | blocked | Same as above |
| Design Flows, live preview, interactive preview workbench | blocked | No source project in example mode ("Live preview needs durable storage and a desktop preview connection") |
| Reference import | blocked | Native file dialog; the harness refused the chooser without a user gesture |
| Folder chooser, gallery enrolment, connection save, browser authorization | blocked | Native dialogs or real accounts, which the brief forbids |
| Work Timeline drag, Plan week drag, board keyboard moves | not exercised | Time; mechanisms documented in `selectors.md` |
| Work List/Review/Archive row actions | not exercised | Read paths only |
| Social recurrence | not found | No recurrence control exists in the UI |
| Window sizes other than 1440x900 and 760x560 | not exercised | |
| Animation timing, scroll feel, real-hand drag | not measurable | Synthetic input; stills only |
| Screen reader and roving rail focus | not tested | No assistive technology available |
