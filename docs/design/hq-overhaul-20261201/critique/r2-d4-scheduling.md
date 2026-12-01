# Round 2 critique: D4 scheduling and planning

Artifact Type: work-note
Artifact ID: note.hq-overhaul-r2-d4-critique
Purpose: Verdict on the single round 2 direction for D4 ("Fine Grain r2", Opus), flow by flow, with the defects still open and the owner decisions it puts on the table.
Governing artifact: note.hq-design-overhaul-20261201
Owner: lane OV-F4b (flow review, Opus 5.5 xhigh)
Authority effect: none

Reviewed: `variations/d4-scheduling/opus-r2/`. Judged against [the round 1 critique](r1-d4-scheduling.md), [the build spec](r1-d4-build-spec.md) and [the round 2 brief](r1-d4-round2-brief.md). There is no competitor this round: the bolder producer did not run.
Companion files: [build delta](r2-d4-build-delta.md), [round 3 brief](r2-d4-round3-brief.md), `r2-d4-critique.json`.

## Verdict

**Ready for build, once the small delta is applied.** r2 does what the brief asked. All nine Daybook items are in, each where the build spec puts it. It draws on today's shell. It renders the 760×560 window and a real forced-colours pass, and it puts both answers to the three riskiest decisions side by side. Of the 17 round 1 defects, 13 are fixed (one only because Plan · Day is not drawn), 4 are partly fixed and none is still fully open.

What is still wrong is mostly detail:

- **The one real flow gap:** when you carry a block over another one, you cannot see the block you are overlapping. The amber label says "Overlaps 30 m · allowed", but the other block is hidden under the one you carry. This shows in every carry render.
- **Text in the build spec that r2 copied:** the Schedule popover's overlap sentence is wrong for most overlaps. A few forced-colours rules still collide.
- **Narrow-window placement:** the trailing sheets cover the save state and Undo. Social at 760px loses its New draft button.

Each has an exact fix in [the delta](r2-d4-build-delta.md). Plan · Day and the narrow Undo/save-state problem go to round 3. Neither is in the builder's current scope.

## What this review covers and what it does not

- I read `rationale.md` and looked at these renders:
  - All 15 light 1440 screens, including the three decision boards, `states` and `forced-colours-light`.
  - In dark: `social-week`, `social-week-dark-slate`, `board-dark-sage`, `stale`, `unconfirmed` and `forced-colours-dark`.
  - Five narrow screens in light (social-week, work-week, stale, board, detail), plus `schedule-narrow-dark` and `forced-colours-narrow-dark`.
  - I did not open the rest of the dark files (work-week, schedule, month-landing, recurrence, board, detail, the decision boards, keyboard, states, and the other narrow screens). Where I checked dark, the light findings hold, with one addition (R16).
- I checked r2's claims against its CSS (`fine-grain-r2.css`, forced-colours block) and against the builder's branch (`design/hq-overhaul-d-schedule-20261201`, read with `git show`). The builder already opens a hovered or focused event to show its whole title. It still breaks side-by-side titles with `overflow-wrap: anywhere`.
- Everything is a static mock-up apart from the settle loops. Hand feel, timing and screen-reader output are judged from the specs, not from behaviour.
- I am an Opus model judging an Opus direction. Each finding names the render that shows it, so it can be checked.

## Round 1 defects O1–O17

| ID | Status | Evidence |
| --- | --- | --- |
| O1 quarter-hour stripes | **Fixed** | Lines only within one hour of the carried block, light and dark (`social-week-*`, `keyboard-light`). |
| O2 muddy dark tints | **Fixed** | 1px hue edge and 18% fill. Blocks stay distinct in `social-week-dark` and `-dark-slate`. |
| O3 detail clips the board | **Fixed** | Sheet below the board bar; columns keep their width (`detail-light`). It covers Active and the rails while open, which the spec allows. |
| O4 not today's shell | **Fixed** | Title bar, rail, domain status row, Social's brand nav, Work's nav with digit keys and its filter row are all drawn. |
| O5 no overlap cue while dragging | **Partly** | The amber label and footer are there, but the block being overlapped is hidden under the carried one in `social-week`, `decision-drag` A and `social-week-narrow`. See R1. |
| O6 key collisions | **Fixed** | Rebuilt against `KeyboardHint.tsx`, `nav/keys.ts` and the Work calendar. The sheet leaves out three bindings (R12). |
| O7 cramped 15-minute blocks | **Partly** | The title owns the 12px row and a peek is drawn. But the peek adds no time (R6), side-by-side titles break mid-word (R4), and in forced colours the border crosses the tiny title (R7c). |
| O8 board HUD | **Fixed** | Removed; the gap names itself (`board-light`). |
| O9 six statuses | **Fixed** | All seven at 1440: four open, three 44px rails. Columns are 244px, not 248px (decision 4). |
| O10 marker remap | **Fixed** | Today's shapes, with labels (`states`). |
| O11 "linked from Social" | **Fixed** | Gone. |
| O12 unsupported recurrence a footnote | **Fixed, with a copy defect** | Own screen with the Repeat row disabled and focusable. The popover shows a capability ID and a design note to the user (R8). |
| O13 Event preselected | **Fixed** | One field, Target preselected, "Lands in Inbox · nothing starts". |
| O14 new motion tokens | **Fixed** | Existing tokens only; the 600ms spring-load wait is a timer constant; the 420ms loop is labelled demo-only. |
| O15 window shown as capacity | **Fixed by omission** | Plan · Day is not drawn at all (round 3). |
| O16 stale panel takes the tray | **Partly** | Popover on the saved block at 1440 (good). At 760 the trailing sheet covers the save slot, Undo and half of "Your move" (R2). |
| O17 week start, narrow, forced colours | **Partly** | Week start is stated per domain and both narrow and forced colours are rendered. Forced colours still has three collisions (R7). |

## Flow notes, as a user

**Move in the grid (`social-week`, `decision-drag`).** One object and one label: the snapped block reads "Wed 2 · 2:45 – 3:45 p.m. · 1 h". Pins at 2:45 and 3:45 stand in the gutter and the hour labels near them hide. The footer says what release will do. This is calm and clear. The overlap cue is honest in words but not on screen: nothing visible sits under the block it says it overlaps (R1). The decision board's A puts the day on line 2 and the main screens put it on line 1. The spec already fixes the order as day first, so keep that (R13).

**Drag from the tray.** Only the Schedule popover is drawn. Dragging a tray chip onto the week grid (answer B across surfaces) is described, not rendered (R14). The popover is a real improvement on round 1. It is about 330×470px and anchored to the item. It leaves the preview column visible, numbers the free slots and says "free for 30 m". Its overlap sentence is wrong, though. The preview is 11:00–11:30 and the existing block is 11:00–11:15, yet it reads "Ends while “Saturday market hours” (11:00 – 11:15 a.m.) is planned". The wording comes from build spec 8.4, so the delta fixes the spec (R3). The preview also lies under the 15-minute block instead of beside it.

**Month drop (`month-landing`).** This is right. The chip lifts as a copy, the target cell gets a ring, the slot opens between 9:00 and 2:00 and reads "keeps 11:00 a.m.", and the footer gives the whole sentence. The short slot label is the correct call at a 120px cell. Month chips show "2:00" and "5:00" with no a.m. or p.m., which is ambiguous in a 12-hour locale (R11).

**Overlap allowed.** At rest, side-by-side blocks in a 113px column read "Atla s…" and "Ven d…". The title is split mid-word and the warning glyph eats a third of the width. Baseline issue 2 returns inside every overlap (R4). The builder's CSS has the same cause (`overflow-wrap: anywhere`).

**Refused drop (`states`).** The red label "Can't end after midnight · this would end 12:30 a.m." arrives before release, with no shake. The midnight hairline is in the CSS but not drawn on any screen (R14). In forced colours the refused block draws solid, like a moving block, because `.blk.moving` overrides the dashed rule (R7a).

**Stale version (`stale`, `stale-narrow`).** At 1440 this is the best screen in the set. The saved block has a danger edge, `!` and "Changed elsewhere". "Your move" is dashed, with a connector. The save slot reads "Conflict · 1" and the footer gives the sentence with Review. The resolver sits beside the saved block, with Keep saved focused and no revision numbers. At 760 the trailing sheet starts at the top of the content area. It hides the save state, the view menu and the tray toggle, and clips the "Your move" outline at its edge (R2).

**Unconfirmed save, then Undo (`unconfirmed`).** The hatch, dashed edge, `?` and "1 unconfirmed" are clear in light and dark. The split Undo disables its main button and the matching history row ("Check the unconfirmed move first"); the other rows stay undoable. The toast uses the round 1 sentence. Two problems remain. The state word truncates to "Unconfirmed · lo…" on a two-hour block, and at 60 minutes (`states`) no word shows at all (R5). The persistent toast also covers about 1.5 hours of three columns, including "Sing at the winter fair", for as long as the state lasts (R10).

**Board drag and gap (`board`, `board-narrow`).** The whole card lifts with a 3° tilt. The origin stays as a placeholder, the Active ring appears and the gap reads "Active · position 2 of 3". At narrow, the rail tooltip "Active · opens in 0.2 s · release now: top of Active" is excellent: it says what release does right now. Two small problems. The lifted card covers the On hold and Done rails, which are drop targets; that is acceptable for one frame but worth a pointer-offset check in the app. And the header says "14 cards" while the columns add up to 19 (mock data only). At 760 the density control is cut to "Comfort." (R15).

**Detail sheet (`detail`, `detail-narrow`).** It never squeezes the board and the opened card stays visible. The inline date row is complete: Day, Time, Length chips, All day ("Clears the time; keeps the day"), Zone from Planner settings, a disabled Repeat with its reason, "Saves once when you leave this row" and Show in Calendar. Full height at 760, as the spec says.

**Narrow window (six screens).** The toolbar wraps to two rows, the tray starts collapsed, the view control becomes a menu, and Week keeps seven 104px columns that scroll sideways behind a fade. That is the spec's rule, carried out. Work's nav collapses to icons, which gives the calendar 610px. What is missing: Social's **New draft** button and the Brand control's label disappear with no stated new home (R9). The Undo label falls back to plain "Undo", as the spec allows. Every trailing sheet covers the save slot and Undo (R2). The producer says so.

**Forced colours (`forced-colours-*`).** It is rendered, which round 1 lacked, and most states survive as borders: dashed origin, landing, unconfirmed and your move; double for changed elsewhere; a Highlight ring for selection; a dashed Highlight board gap. Three collisions remain (R7):
- The refused block draws solid.
- The carried block lets the block under it show through ("Steeping…" text under "Winter oolong", in both light and narrow dark).
- The resize handles and the tiny block's border draw across the text, so "9:15 – 10:15" and "Market stall map" look struck through.

**Keyboard (`keyboard`).** The pick-up label "2:30 – 4:15 p.m. · 1 h 45 m · Shift ↓ made it 15 m longer · one save on Enter" and the footer "2:00 → 2:30 p.m. · 1 h 30 m → 1 h 45 m · not saved yet" are exactly the round 1 merge. The sheet marks each binding new or kept and adds no digits. It leaves out arrows for focus, `/` and `?`, all of which the rationale lists (R12).

## Are the decision boards fair?

- **(a) Drag model: mostly fair, tilted slightly toward A.** Both answers are drawn at the real 113px width, and B is reduced to one read-out as asked. B's cost (two objects in one column, and the ghost covers its slot and the neighbour) is shown and stated. A's matching cost is not stated: the snapped block **hides the neighbour completely** ("Behind the counter" is visible in B and invisible in A). Both answers are static, and the producer rightly says hand feel needs `tools/dev-preview`.
- **(b) Social view control: fair.** Segments and menu forms for both answers, keys in both, and B given its best honest reading (a list mode over the chosen period). One gap: A never says what range Agenda covers after Month (a month-long list, or the current week?). It should copy Work's existing Agenda rule.
- **(c) Drop settle: fair.** Live loops, curve plots with the other answer faint, and a nine-frame filmstrip, so the difference survives as a PNG. B is labelled demo-only and its token cost is stated.

## Defects still open or new

Severity: **medium** must be fixed before or during build; **low** is polish.

| ID | Severity | Defect | Where | Fix |
| --- | --- | --- | --- | --- |
| R1 | medium | While carrying, the block being overlapped is hidden under the carried block, so "Overlaps 30 m · allowed" points at nothing visible. | `social-week-*`, `decision-drag` A, `social-week-narrow-*` | Delta D1 |
| R2 | medium | At 760 the trailing sheets (resolver, Schedule) start at the top of the content area and cover the save slot, the view menu and the tray toggle. The resolver also clips "Your move" at its edge. | `stale-narrow-*`, `schedule-narrow-*` | Delta D7 (resolver), round 3 (Schedule) |
| R3 | medium | Overlap sentence "Ends while <title> … is planned" is wrong when the new time starts with or inside the other block. It comes from build spec 8.4. | `schedule-*` | Delta D2 |
| R4 | medium | Side-by-side titles break mid-word ("Atla s…", "Ven d…") and the warning glyph takes width under 72px. The builder has the same cause (`overflow-wrap: anywhere`). | `social-week-*` Fri | Delta D3 |
| R5 | low | The state word truncates ("Unconfirmed · lo…") and is missing at 60 minutes and below. Changed elsewhere has the same issue at 60 minutes. | `unconfirmed-*`, `states` | Delta D4 |
| R6 | low | The 15-minute peek grows to 34px but shows only the title it already showed. No time. | `states` (15 m hover peek) | Delta D5 |
| R7 | medium | Forced colours: (a) the refused block draws solid because `.moving` overrides the dashed rule; (b) the carried block is see-through, so the block under it shows through; (c) the handles and the tiny block's border cross the text. | `forced-colours-light`, `forced-colours-narrow-dark` | Delta D6 |
| R8 | low | The unsupported-recurrence popover shows a capability ID (`hq-editorial-recurrence-v1`) and an eight-line design note to the user. | `recurrence-unsupported-*` | Delta D11 |
| R9 | medium | At 760, Social's New draft button disappears, and the Brand control is left as an unlabelled icon, with no stated home for either. | `social-week-narrow-*` | Delta D8 |
| R10 | low | The persistent unconfirmed toast covers about 1.5 hours of three columns until it is dismissed. | `unconfirmed-*` | Delta L4 |
| R11 | low | Month chip times show no a.m. or p.m. ("2:00 Cold brew", "5:00 Week in review"). | `month-landing-*` | Delta L2 |
| R12 | low | The shortcut sheet leaves out three bindings from the rationale: arrows for focus, `/` and `?`. | `keyboard-*` | Delta D10 |
| R13 | low | The label order differs: day on line 2 in `decision-drag` A, line 1 elsewhere. The spec says day first. | `decision-drag-*` | None (spec stands) |
| R14 | low | Not drawn: dragging a tray chip onto the week grid, the midnight hairline, Plan · Day. | — | Round 3 |
| R15 | low | Board at 760: the density label cuts to "Comfort."; the header count (14) disagrees with the columns (19, mock data). | `board-narrow-*`, `board-*` | Delta L5 |
| R16 | low | In dark (default and Slate), the gutter pins' small text looks faint. The rationale gives the label's contrast only in light and never measures the pins in dark. | `social-week-dark`, `social-week-dark-slate` | Delta D13 |

## Decisions for the owner

The build spec follows each default until the owner says otherwise. Decisions 1 to 3 repeat round 1's decisions 3, 1 and 4, now with both answers drawn.

| # | Decision | Options | Recommended default | Why (one line) |
| --- | --- | --- | --- | --- |
| 1 | In-grid drag model | (a) The block itself moves and snaps. (b) A free ghost with a snapped landing slot. | **(a) in the time grid; (b) across surfaces** (tray to grid, Month, board), with D1 so the overlapped block stays visible. | At 113px, B puts two objects in one column. A shows the result where the hand is, and D1 removes its one hidden cost. |
| 2 | Social view control | (a) Month · Week · Day · Agenda as one control (segments at a toolbar container of 1100px or more, a checked menu below that). (b) Month · Week · Day plus a separate Agenda toggle. | **(a)**, with Agenda's range copied from Work's existing rule. | One question, one answer, and Social behaves like Work. It reverses a written line, so it needs a yes. |
| 3 | Drop settle | (a) 240ms, `--hq-duration-slow` + `--hq-ease-spring`. (b) 420ms with about 9% overshoot. | **(a)**, on the calendar-local `--hq-calendar-settle`. | No new token, and settled before a fast user starts the next drag (B is still moving at 280ms). |
| 4 | Board column width | 248px (spec) or 244px (r2). | **244px.** | Measured on today's shell, 4 × 248 plus 3 rails needs about 1160px against 1147px. 248 would collapse Active or force a sideways scroll at 1440. |
| 5 | Stale resolver under 900px | (a) Full-width sheet (spec). (b) Trailing sheet, 320px, starting below the toolbar, grid scrolled so both positions sit left of it. | **(b).** | A full-width sheet hides the two positions the resolver asks about. Starting below the toolbar keeps the save state and Undo in view. |
| 6 | While carrying over another block | (a) Keep the carried block full width; outline the overlapped block in amber above it; name it in the footer. (b) Re-lay the target day side by side on each snap step, so you see the post-drop layout. | **(a) now; try (b) in `tools/dev-preview` later.** | (a) is a few lines and keeps neighbours still. (b) is the purest "what you hold is what lands", but neighbours change width at every step. |
| 7 | Disabled Repeat row before any service supports it | (a) Show it disabled with its reason (Schedule popover and detail). (b) Omit it until a Repeat control exists anywhere (spec 8.7 as written). | **(b) in the Schedule popover; (a) in the detail date row.** | The popover stays compact. The detail row is where someone looks for repeat, and the reason is one line. |
| 8 | Week at 760px | (a) Seven columns at 104px or more, scrolling sideways behind a fade (spec, r2). (b) A three-day window. | **(a).** | It keeps one Week model. (b) is a new rule. Add the fade and announce the hidden days. |
| 9 | Work's nav at 760px | (a) Icons only, like Social. (b) Today's labelled nav. | **(a), later.** | It gives the calendar 610px instead of about 220px. The digit hints move to tooltips. It is not in the builder's remaining time. |
| 10 | State word on blocks | (a) The word shows on the block from 45 minutes up, replacing the time line. (b) The word only in the accessible name and tooltip, as the spec says now. | **(a).** | "Hatch plus the word" was the round 1 merge. The time is already in the name and tooltip, and the state matters more. |
