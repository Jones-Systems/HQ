# OV-B0 summary: the real app, before the overhaul

Lane OV-B0 ran the real HQ desktop app (Electron under Xvfb) and walked it like a user. This file ranks what hurt
most and records the build/run recipe that worked. Evidence: `flow-walk.md` (every journey, step by step, with
`verified` / `blocked` / `inconclusive` marks), `selectors.md` (how each surface was driven), `shots/` with
`shots/manifest.json`.

## What ran

| Item | Value |
| --- | --- |
| Source | `work/hq-foundation` tip, HEAD `495adfb1b77014918523d1348380387fdb17cd24`, clean tree, built fresh |
| Runtime | Electron 44.9.0, Node 26.14.0 (CI pins 24.19.0; the repository `engines` field allows `>=26`), Python 3.13.5 |
| Modes | example (default), `--mode live` (real stdlib Planner), `--mode offline` |
| Window | 1440x900 (117 shots), 760x560 (10 shots) |
| Themes | light 108, dark 19 (all four dark palettes visited) |
| Shots | 127 PNGs: example 110, live 9, offline 5, synthetic harness 3 (the References section, not the HQ shell) |
| Console | empty in all three sessions (`ctl errors`), 0 entries in the capture tour |
| Drag method | `eval`-dispatched pointer events and DragEvent + DataTransfer, plus real key presses for keyboard moves; a synthetic drag proves handlers and visual states, not the feel of a hand drag |

## Top 20 issues, ranked by user impact

"Shots" use the numeric prefix of files in `shots/`.

| # | Issue | Where | Evidence | Why it matters |
| --- | --- | --- | --- | --- |
| 1 | Service status disagrees with itself and goes stale. Work's strip says "Reachable" while the Planner is down; Social's chip says "Synced" after an outage until a request fails; Local Wiki is "Indexing" in the sources popover and Settings but "Ready" in the Wiki | Shell strip, sources chip, Settings Overview | 127, 132, 137, 104, 135 | Users act on a status that is wrong; the old X3 finding still reproduces |
| 2 | Work text is truncated until items cannot be told apart. List titles collapse to about five characters ("Rene…", "Sort t…") because a badge takes the column; month chips cut at ~110px; Timeline titles at ~14 characters; Week events shrink to one-line stubs | Work List, Calendar, Timeline | 090, 083, 085, 087 | The main reading surfaces of Work cannot be read |
| 3 | Two command palettes behind one shortcut. Ctrl+K inside Design opens a Design-only palette that answers "work" with "No matching commands"; the top-bar button opens the shell palette that finds Wiki and Work; Design also adds a duplicate "Commands Ctrl K" button | Shell, Design | 057, 058, 060 | The same keystroke gives different answers depending on focus |
| 4 | Design's review loop is a chain of dead ends with contradictory copy. Compare says "Nothing changed" and "Nothing to compare yet"; Annotations says no version exists while the project lists five; Taste has no project header; Requests opens its form beside "No version can start a request yet"; Runs repeats its empty state; example mode offers no way to add a capture | Design Review, Requests, Runs | 038, 041-044, 047 | A designer cannot tell why nothing works or how to proceed |
| 5 | Work outage and recovery is noisy and breaks layout. One pending change shows three stacked bars; the unconfirmed card never appears on the board; after "Check now" the page scrolled 361px sideways and clipped the toolbar and Inbox (cause not isolated) | Work (live) | 127, 128, 129 | Hard to know what was saved; the page looks broken after recovery |
| 6 | Social's calendar view is one cycling button whose name states the current state ("Calendar view: Day. Return to Day"), while Work uses a real Month/Week/Day/Agenda segmented control; Agenda is a separate toggle and contradicts the tray ("No planned drafts" beside "Everything is planned") | Social Calendar | 064, 067, 071, 072, 083 | Inconsistent, unlabelled-by-action control for the product's core scheduling view |
| 7 | Time and week conventions disagree. Social states a zone the user never chose and its grid starts at 9 a.m.; Work uses the machine's zone and starts at 7 a.m.; Social weeks start Monday, Work's Sunday | Both calendars | 067, 085 | Same plan, two clocks; times can be misread |
| 8 | The getting-started panel/pill sits on top of content in every domain: ~340x620px on first launch, then a pill over Social's footer note, Wiki's status, the Design canvas "Saved" and the sidebars. It never docks; its progress ring reads as a spinner | Shell | 021, 022, 063, 097, 090 | Covers real content; looks permanently loading |
| 9 | Overlapping Social events give no conflict signal: two events 11:45–13:30 sit side by side at ~52px with truncated titles; the accessible name has the time but not the day, so keyboard moves across days are silent | Social Week | 070, 069 | Double-booking is invisible |
| 10 | Design canvas: every added item lands at the same world position (stacked, one visible), with no offset or feedback; the first "Add item" click did nothing (inconclusive); two inspectors compete (a static keyboard list at the far right and the canvas inspector) | Design Canvas | 033-036 | The first thing a user does on the canvas looks broken |
| 11 | Layout shifts after the first edit: Social's banner row vanishes and the grid jumps 54px; Work's "Saved" indicator wraps the filter bar and pushes content 42px; Settings Appearance moves 7px between light and dark | Social, Work, Settings | 064, 065, 084, 106, 108 | Targets move under the pointer |
| 12 | Offline states: Social keeps four skeleton cards under the terminal "unreachable" banner (reads as still loading); Work keeps capture controls live while "changes paused"; Work shows two "Try again" buttons; "Try again" shows no checking state | Offline | 133, 134 | Ambiguous whether to wait, retry or stop |
| 13 | After a cross-domain jump, the Back pill floats over Work's header strip and the page shows a raw route slug ("From Design · Projects · design · projects/discovery"); an error toast from a Design refresh stays across domains for 15+ seconds; the same Discovery error appears three times (card, bar, toast) | Shell, Design Discovery | 062, 056, 058 | Developer text and duplicate error noise |
| 14 | Work Status board: columns past Active are off-screen behind a sideways scroll at 1440px; the detail panel overlays and clips the Next column; the page can also scroll sideways, giving two nested horizontal scrollers | Work boards | 081, 062, 128 | Half the board is hidden at the default size |
| 15 | Design Projects empty state: an amber "Cached" badge with zero projects; a box nested inside the "No projects yet" card with tight text; the new project's title opens as an auto-focused large field that looks like an unexplained input; two same-named "Add view" buttons | Design Projects | 001, 024 | First impression of Design is confusing |
| 16 | Imports lives under Requests, not Resources; its rights fieldset has an unstyled 1px black legend; empty icon tiles (References) and the palette footer's "open" key render as empty boxes (glyph tofu, old X14) | Design, shell palette | 048, 049, 060 | Hard to find and visibly unfinished |
| 17 | Work chrome clutter: each nav item shows a keyboard digit and some a count right beside it ("Review 9 6", "Status board 1 2"); the strip says "Sample data · not set up" and a second "Example data" chip repeats it; the breadcrumb reads "Work › Board" on By date and Plan week; every Plan week card repeats "Plan for…" and "Date kind" | Work | 090, 093, 094 | Competing numbers and stale labels |
| 18 | Settings reads as half-built: stale "Indexing" (and a ticked checklist item while it says Indexing…), many disabled or read-only controls with no path to enabling them (Updates, Planner settings, exports, account actions), a checked-and-disabled checkbox | Settings | 102-107 | Users cannot tell what is unavailable by design |
| 19 | Narrow Work calendar: the Views list takes 150px, filters stack and the month grid is squeezed to ~220px, mostly below the fold; Social narrow is fixed | Work at 760x560 | 122, 123 | Calendar unusable at small widths |
| 20 | Discoverability and keyboard polish: the rail has no collapse button (tooltip only) and its splitter focus ring is a loud orange double stripe; Design's Flows and Compare modes (Player, Storyboards, Outline, Strip, Matrix…) are reachable only through the palette | Shell, Design | 115, 057 | Capable features are hidden |

## What already works (keep it)

- Honest "planning change only · nothing posted / no run started" language, with Undo on every move (toast and live region).
- Work's board drag: lifted ghost, highlighted column, landing slot and settle; Work and Social calendars both support real keyboard rescheduling.
- Social's workbench run (receipt, stepper, "View results") and the Channels page's plain explanation of why accounts cannot be linked.
- Global shortcuts (Ctrl+1..4, Ctrl+,, Esc, Alt+1..5, F6, Ctrl+\), the skip link, the Back pill with Alt+←, and the segmented appearance control.
- Wiki reader and search; By date's read-only explanation; the Flows empty state's three-step explainer; "Getting started hidden — reopen from Ctrl K" with Undo.
- Narrow Social layout; four dark palettes that apply live.

## Blocked or not exercised

- Design Compare/Annotations/Taste with content, Requests creation, Returned review, Runs content, Flows, live preview, preview workbench: versions made in example mode have no capture, there is no source project, and imports need a native dialog.
- Reference import and the reference graph inside the real shell: the graph and library were run through the repository's synthetic harness instead (shots 138-140, plain Electron window, fake storage).
- Folder chooser, gallery enrolment, connection save, browser authorization: native dialogs or real accounts.
- Work Timeline drag, Plan week drag, board keyboard moves, List/Review/Archive row actions: not attempted.
- Social recurrence: no such control exists in the UI.
- Screen readers, roving rail focus, animation timing and hand-drag feel: not testable here.
- Inconclusive: first "Add item" no-op on the canvas; cause of the Work page's sideways scroll after reconnect; whether Social's outage would surface at all without a failing request.

## Build and run recipe that worked

All commands from the repository root, under `umask 0022`. Before the build and before each capture batch CPU was
sampled over 3 s from `/proc/stat` and was 66–75% busy (never at the 85% hold line); one heavy process ran at a time.

| Step | Command | Time |
| --- | --- | --- |
| Install | `npm ci --ignore-scripts --no-audit --no-fund` | 5 s (162 packages) |
| Build | `npm run build` | 19 s |
| First capture, installs Electron | `node tools/dev-preview/capture.mjs --install-electron --out <dir>` | 46 s (10 shots) |
| Capture tour | `node tools/dev-preview/capture.mjs --sizes 1440x900,760x560 --reduced-motion --out <dir>` | 41 s (20 shots) |
| Example session | `node tools/dev-preview/serve.mjs --name ex --out <dir> --idle-timeout 120 &` | `READY` within the 12 s wait |
| Live session | `node tools/dev-preview/serve.mjs --mode live --name lv --out <dir> --idle-timeout 120 &` | `READY` within the 16 s wait |
| Offline session | `node tools/dev-preview/serve.mjs --mode offline --name off --out <dir> --idle-timeout 60 &` | `READY` within the 14 s wait |
| Drive | `node tools/dev-preview/ctl.mjs --session <name> <verb>` (status, shot, domain, settings, click, key, type, eval, window, media, wait, settle, errors, svc down/up, quit) | per call, sub-second |
| Finish | `node tools/dev-preview/ctl.mjs --session <name> quit` for every session | all three sessions quit; none left running |
| References harness | `HQD_PREVIEW_CANDIDATE="$(git rev-parse HEAD)" node_modules/.bin/vite build --config modules/design/references/harness/vite.config.ts`, then `vite preview` with the same config (port 5191), loaded in a plain Electron window | build 2 s |

Working notes for the next runner:

- No `/usr/bin/time` on the host; wrap with `date +%s`.
- `ctl click --text` needs `--contains` for names that include a count ("Library 4"); otherwise nothing happens and a
  wrong screenshot follows.
- `ctl settings` toggles Settings. Select a dark palette with `.palette-card:nth-child(n)` and verify `aria-checked`.
- Synthetic pointer drags need a `setPointerCapture` shim; Work's calendar needs DragEvent + DataTransfer.
- Durable evidence from this walk is the four files in this folder and `shots/`; everything else (helper scripts,
  session logs, the raw tour) lived in scratch and was not kept.
