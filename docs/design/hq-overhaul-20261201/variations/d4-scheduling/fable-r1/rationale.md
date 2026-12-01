# Daybook

HQ design overhaul, round 1, area D4 Scheduling and planning. Producer `fable-r1`. Stance: bolder evolution.

All data in the mock-ups is fictional. Nothing here was built into HQ; the mock-ups are static HTML.

## How to read this directory

| File | What it is |
| --- | --- |
| `index.html` | Gallery: concept, 19 screens, component and state sheet, live motion lab, motion spec table, expected-behaviour table, proposed tokens. |
| `index.html?screen=<id>&theme=light\|dark` | One 1440×900 frame. Add `&palette=slate\|graphite\|harbor\|sage` for a dark palette (Warm Graphite is the default dark) and `&motion=reduce` to preview reduced motion. |
| `index.html?part=components\|motion\|missing\|tokens` | One gallery section alone. |
| `hq-tokens.css`, `hq-tokens.json` | Unchanged copies of `packages/hq-ui/src/tokens/`. |
| `proposed-tokens.css` | The only place new tokens are declared. Loaded after the copy. |
| `daybook.css`, `daybook.js` | Mock-up styles and builders. |
| `render.py` | Serial headless renderer: `python3 render.py [screen ...]`. |
| `renders/` | 41 PNGs: 19 screens in light and dark, plus three screens in the other dark palettes. |

Screen ids: `social-month`, `social-week`, `social-day`, `social-agenda`, `work-month`, `work-week`, `keyboard`,
`agenda`, `day-desk`, `recurrence`, `recurrence-degraded`, `conflicts`, `undo`, `kanban`, `work-card`,
`work-detail`, `timeline`, `event-states`, `motion`. The names used in `synthesis/variation-briefs.md` also work:
`work-board`, `work-calendar`, `work-timeline`, `work-agenda` and `calendar-interactions` are aliases.

## 1. Concept and name

**Daybook: one block, one grid, one day.**

Today Social and Work each draw their own calendar. They differ in chips, view switch, Undo and week start, and
in the time grid the thing you picked up does not move: an outline shows the target while the event stays put.

Daybook makes three moves.

1. **One plan block.** A colour spine and a glyph say what kind of plan it is (the channel in Social, the date
   kind in Work). A title, a time and one save state follow. The same object is the month chip, the grid block,
   the agenda row, the shelf card and, with the same grammar, the board card.
2. **One physical grid.** The block lifts, a landing slot snaps by 15 minutes, the live time shows in the hour
   gutter and beside the pointer, and the block settles with a short spring. Every change is written once, on the
   drop, to the service that owns it, and is listed in a visible Undo ledger.
3. **One day, both domains.** The **Day Desk** is a four-step daily ritual (carry over, choose, time-block,
   close) that puts Social drafts and Work items on the same day with a capacity budget. It is a reader over two
   stores. Each drop saves to its own service and nothing is copied between them.

It stays recognisably HQ: the same shell, cool neutral surfaces, restrained accent, compact sans type, filled
selection, 8px control radius, and the existing light theme and four dark palettes.

## 2. What changes versus today, and why

Baseline shots are in `baseline/shots/`; numbered findings are from `baseline/summary.md`.

| Today (evidence) | Daybook | Why |
| --- | --- | --- |
| In Week and Day the event stays put and an outline shows the target (`packages/hq-ui/src/calendar/TimeGrid.tsx`; shot 068 shows only the result). | The block itself lifts as a ghost. The origin stays as a dashed placeholder, and a landing slot shows the snapped result. `social-week`. | You should see the thing you are holding and the place it will land as two separate objects. |
| The time label sits inside the preview outline. | Live time in the hour gutter with a snap line across the week, and on a pill beside the ghost. | The label is never under the pointer, and the gutter is where the eye already reads time. |
| Three header rows, a permanent help paragraph and a 64% height cap sit above the grid. In shot 068 the time grid begins about 358px down a 900px window; in shot 085 (Work) about 432px down. | One toolbar (the PlanBar) and one context line. The time grid begins at about 233px (Social) and 270px (Work) and runs to the bottom of the window. Help becomes a one-line footer and a shortcut sheet. | The calendar is the page. |
| Social switches view with an Agenda button and a button that cycles Month, Week, Day; Work has four segments (summary #6, shot 068 against 085). | One four-way switch with `M` `W` `D` `A` in both. | One habit. This reverses an earlier choice for Social, so it is flagged in Risks. |
| Hour rows are 48px and the gutter is 88px (`geometry.ts`, shot 085). A 30-minute event shows a clipped title. | 56px hours and a 62px gutter. The block picks its layout from its height: 15 minutes shows the title, 30 adds the start, 45 and up add the range, 90 and up wrap the title and add the next step. `event-states`. | 30-minute blocks are the default size, so they must read at a glance. |
| Overlapping events split the column evenly; two already truncate to "Note…" and "Steep…" (shot 070). | Two share the column. Three or more in a narrow column cascade by start time with a counter. Day view returns to columns. `conflicts`. | Equal thirds of a 115px column are unreadable. |
| Overlap and rule failures are reported after the drop. | Overlap turns the slot amber while you carry and names the amount. A broken rule turns the slot, snap line and pill red before release, with the rule in words. | A drop should never surprise. |
| Social keeps one inverse and an "Undo" text button (shot 068). Work keeps 40 entries but shows none (`modules/work/core/store.ts`, `UNDO_LIMIT`). | A toolbar Undo that names what it reverses, a ledger of this session's planning changes, Ctrl/⌘+Z in both, and a toast with a visible countdown. `undo`. | Undo you can see is Undo you trust. |
| The board shows three full columns at 1440px. Active is cut off and the detail panel overlays the Next column (summary #14, shots 081 and 088). | Columns are 240px. Four open columns and three collapsed rails fit at 1440px. The detail is a sheet over the trailing edge that never squeezes the board. `kanban`, `work-detail`. | You should see the whole flow, and opening a card should not rearrange it. |
| The lifted board card shows only its title (shot 088). | The lifted card is the whole card. The gap it will fill is named: "Active · position 2 of 3". | The gap is the answer to "where will this go?". |
| Dates are added by typing in the detail panel or a date dialog. | A schedule popover with a typed quick entry and three free-slot suggestions, and a five-day schedule strip inside the detail. `social-day`, `work-detail`. | Most scheduling is "the next free half hour". |
| No recurrence in either data model. | A repeat control, a series mark and a three-way scope choice, drawn and clearly labelled as needing new capabilities; and a fallback that works today. `recurrence`, `recurrence-degraded`. | See section 5.4. |
| Social and Work planning never meet. Work has Plan week. | The Day Desk. `day-desk`. | See section 5.6. |

What stays: the shell and sidebar, every existing token and hue, 15-minute snap, a new timed block starting at
30 minutes, 12-hour clocks, writing only on drop, Escape writing nothing, Check for unknown results with no blind
retry, the undated tray (renamed the Unscheduled shelf), every existing view, and the two separate data stores.
The provenance line on toasts keeps each domain's own wording: "Planning change only · nothing posted" in Social
(as in shot 068) and "Planning change only · no run started" in Work (the example in
`packages/hq-ui/src/components/Toast.tsx`).

## 3. The nine points in the task

| # | Asked | Where | Summary |
| --- | --- | --- | --- |
| 1 | Month, Week, Day, Agenda for Social and Work in one language | `social-month`, `social-week`, `social-day`, `social-agenda`, `work-month`, `work-week`, `keyboard` (Work Day), `agenda` | One PlanBar, one block, one shelf. Only hue and glyph differ. |
| 2 | Drag to create, drag to move, resize, keyboard | `work-week` (create and resize), `social-week` and `social-month` (move, cross-day), `keyboard`, `motion` | Lifted ghost, snapped slot, live time, both edges resize, a pick-up mode with one save. |
| 3 | The unscheduled tray and assigning a time | every calendar screen, `social-day`, `day-desk`, `work-card` | The shelf groups by reason. A card carries a length before the drop. `S` opens the schedule popover. |
| 4 | Recurrence | `recurrence`, `recurrence-degraded` | Scope dialog on the grid; unsupported state offers Copy to dates. Needs new capabilities. |
| 5 | Conflicts and overlaps | `conflicts`, `event-states`, `undo` | Overlap is allowed and marked. Rule breaks are refused before release. A stale version opens a resolver on the block. |
| 6 | Undo | `undo`, PlanBar on every screen | Toast with countdown, named toolbar Undo, ledger, and a locked row after an uncertain save. |
| 7 | Planner or workbench day planning | `day-desk` | Four-step ritual with a capacity budget across both domains. |
| 8 | Kanban, timeline, detail | `kanban`, `work-card`, `timeline`, `work-detail` | Named gap, spring-loaded rails, three densities, horizon lanes, sheet over the board. |
| 9 | Motion | `motion`, the motion lab in `index.html`, section 8 | Storyboard, live loops and a 23-row spec. |

## 4. The seven design questions in the D4 brief

1. **Event at 15, 30, 60, 120 minutes and in every state.** `event-states` shows rest (both domains), hover,
   selected, origin, lifted, saving, unconfirmed, conflict, estimate, repeating, other-domain context and paused;
   four densities; the month chip and the agenda row for the same items. Resize from either edge is in
   `work-week` and the storyboard.
2. **Overlap and conflict.** During a drag over occupied time the slot takes the free half of the column, turns
   amber and the pill reads "Overlaps 30 m · allowed". After the drop the blocks share the column, or cascade when
   there are three or more, and Agenda marks the row "Overlaps 30 m". A rule that would be refused is red before
   release and the block flies home. A stale version leaves the block at the service's value, outlined in red,
   with a resolver.
3. **Create by dragging.** Release opens a one-field composer anchored to the slot: title, four kind chips in
   Work, Enter to save. Not the full editor. In Work the new item lands in Inbox with that date. `work-week`.
4. **Recurrence.** Section 5.4. Labelled in the mock-up itself with "Needs capability
   hq-editorial-recurrence-v1".
5. **One card and chip language; the left edge and the dashed outline.** Kept, and given one meaning each.
   The **spine plus glyph says what kind of plan this is**: channel in Social, date kind in Work calendars, why
   on board cards. It never means selected or changed. **Selection is fill plus ring.** **Dashes mean
   provisional**: the origin of a drag, an estimate with no end, a period with no set day, an unconfirmed save,
   an unsaved "your move". **Hatch means the result is unknown.** The synthesis asks to "evolve" the coloured
   edge. I kept it because in a 115px week column a 3px edge is the cheapest way to scan seven days by channel.
   It is one token: `--hq-plan-spine: 0px` removes it and the glyph still carries the meaning.
6. **Undo.** A toast for 8 seconds with a countdown bar and an Undo button; a persistent toolbar Undo that names
   the change; a ledger under its caret; Ctrl/⌘+Z in both domains from any planning view. An unconfirmed change
   is a locked row with Check and cannot be undone until it is confirmed.
7. **Card detail.** A sheet over the board's trailing edge, starting below the PlanBar so Undo and filters stay
   reachable. The board scrolls just enough to keep the open card visible beside it. In views that re-flow
   without loss (Timeline, List, Agenda) the same panel docks beside the view. Under 900px of window width it is
   a full-height sheet everywhere. I did not render 760×560; see section 12.

## 5. Flows, step by step

### 5.1 Move a draft to another day and time (`social-week`, `motion` row 1)

1. Press a block and move 5px, or hold 200ms. The block lifts in 60ms: scale 1.02, the drag shadow, upright.
   The origin stays as a dashed placeholder at 35%.
2. Carry. A landing slot shows the snapped result in the target column. The hour gutter replaces its nearest
   label with the live time, a dashed line crosses the week at that time, and a pill beside the ghost reads
   "Thu 3 Dec · 2:15 – 3:00 p.m.". Within 56px of an edge the grid scrolls.
3. Over occupied time the slot turns amber and names the overlap. Over a time the service would refuse, the slot,
   line and pill turn red and state the rule.
4. Release. The ghost settles into the slot. One `saveDraft` (Social) or one `store.patch` (Work) is sent. The
   block shows a sweep on its lower edge until the save returns, then washes with the accent for 1.2 seconds.
5. A toast reads what moved and where, with Undo and a countdown. The toolbar Undo now names the change.
6. Escape at any point before release flies the ghost home. Nothing is written and a status message says so.

In Month the same gesture uses the chip as the ghost. The slot appears at the chip's sorted position in the
target cell, and the pill states what is kept: "Tue 8 Dec · keeps 11:00 a.m." (`social-month`).

### 5.2 Create a block by dragging empty time (`work-week`, `motion` row 3)

1. Press on empty time. A hatched slot appears at 30 minutes and grows in 15-minute steps.
2. Release. A composer opens beside the slot with the date and range as its heading.
3. Type a title. In Work, pick Target, Deadline, Start or Event (Target is preselected). Enter saves; Escape
   removes the slot and writes nothing.
4. Keyboard: `N` opens the same composer at the grid's time cursor with 30 minutes.

### 5.3 Give a shelf item a time (`social-day`, `day-desk`)

1. Drag a shelf card onto the grid. The card's length chip (30 m by default) sets the slot's height. Change it
   on the card before dragging.
2. Or select the card and press `S`. The popover offers a typed quick entry ("today 2:30pm 30m", echoed back as
   "Reads as Tue 1 Dec · 2:30 – 3:00 p.m."), three free slots with number keys, and plain Date, Start and Length
   fields. "Date only" stays available.
3. A hatched preview shows in the grid while the popover is open. Save writes once.
4. Dropping a block on "Drop a block here to clear its date" returns it to the shelf, with Undo.

### 5.4 Repeat a plan (`recurrence`, `recurrence-degraded`)

**This is a data-model change in both domains.** Neither `Draft` nor Work's `PlanningDate` stores a series.

When the service advertises the proposed capability:

1. The event popover offers Repeat: daily, weekdays, weekly, every two weeks, monthly, with an end date or count.
   Only the disabled control and the scope dialog are drawn; the enabled control is specified here in words.
2. Occurrences show a repeat glyph and a soft ring when one of the series is selected. Later occurrences read
   slightly lighter.
3. Moving, resizing or clearing one occurrence opens "Change a repeating plan" beside the grid. It restates what
   you did and offers **This one**, **This and following** and **All**, each with its consequence in a sentence
   and a real count ("Fri 4 Dec and the 14 later weekdays move").
4. One save for the whole choice and one Undo entry. Cancel flies the block home.

When it does not (the state today):

1. The Repeat control is visible but disabled, with the reason: "Repeating needs a newer Social service. This
   workspace can only plan one date per draft."
2. **Copy to dates** works now. Pick dates from a suggested weekly run. It creates separate, unlinked drafts
   with the same text and time, one save each, each undoable, and says so: "changing one never changes the
   others."

Assumption to verify: that the existing draft create path may be given a copy of another draft's content from
the calendar. If it may not, Copy to dates is also blocked and the control only explains.

### 5.5 Resolve a stale version (`conflicts`)

1. You move a block. The save is refused because the item changed elsewhere first.
2. The block stays where the service has it, outlined in red with a "Changed elsewhere" tag. A dashed "Your move
   · not saved" outline shows where you put it. A notice above the grid names the item.
3. The resolver on the block shows the two versions side by side with their revisions and times.
4. "Keep Planner's" dismisses. "Apply my move to rev 14" sends one new save against the current revision.
   Nothing is resent automatically.

### 5.6 Plan the day (`day-desk`)

1. **Carry over.** Yesterday's unfinished blocks are listed first. Keep, move to later, or drop each.
2. **Choose.** The shelf groups what could go into today: carried over, this week's focus, Social drafts with no
   date, Inbox captures.
3. **Time-block.** Drag onto the day. Social drafts and Work items share one column with the same block. The
   capacity panel shows planned time against a day budget, split by domain, with a preview of what the block in
   hand would add ("+30 m if dropped"). The slot says whether it fits: "fits · 15 m before the next block".
4. **Close plan.** Shows the day as a list. It saves nothing new and starts nothing; every block was saved when
   it was dropped.

The ritual is optional. Leaving at any step leaves a valid plan, because there is no draft plan state.

### 5.7 Move a card on the board (`kanban`, `work-card`, `motion` row 5)

1. Lift. The whole card follows the pointer and may tilt up to 3° with horizontal speed. Its origin stays as a
   dashed placeholder.
2. A card-sized gap opens where it will land, labelled with the column and position. Neighbours glide.
3. Hold over a collapsed rail for 600ms and it springs open. Dropping on the rail without waiting also works.
4. Drop settles; Escape flies back. One patch, one Undo entry, "Planning change only · no run started".

## 6. Expected-but-missing behaviours added

Ids are from `synthesis/design-synthesis.md`. "UI only" means no store or service change.

| # | Behaviour | Id | Existing stores support it? |
| --- | --- | --- | --- |
| 1 | Drag empty time to create | EB-SC-02 | Yes. Work `store.create` takes timed dates; Social `saveDraft` with `planned_date` and `planning_slot` when `hq-editorial-timebox-v1` is advertised. |
| 2 | Resize from the top edge | EB-SC-03 | Yes. The same single save; the grid helpers need a start-resize branch. |
| 3 | The block moves under the pointer, with a landing slot | EB-SC-01, EB-WK-01 | UI only. |
| 4 | Live time in the gutter and on a pill | EB-WK-06 | UI only. |
| 5 | Keyboard pick-up mode with one save on Enter | | Yes. Both stores take the final value. Alt+arrows stays as an immediate nudge. |
| 6 | One four-way view switch with keys in both domains | | UI only. Reverses an earlier choice for Social. |
| 7 | Day peek for "+N more" without leaving Month | | UI only. |
| 8 | Planned-time meter per day and a month load strip | | Yes. Derived on the client. |
| 9 | Month landing slot at the sorted position, with what is kept | EB-SC-05 | UI only. |
| 10 | Schedule popover with free slots and typed entry | | Yes. Slots and parsing are local. |
| 11 | Choose a length on the shelf card before dropping | EB-WK-06 | Yes. Work `timeboxPatch` takes a duration; Social's grid helper needs the same parameter. Never stored before the drop. |
| 12 | Repeating plans with three scopes | EB-SC-07, EB-WK-08 | **No.** New capability in Social and an equivalent in the Planner. Fallback today: Copy to dates. |
| 13 | Overlap counter, cascade layout, amber slot while dragging | EB-SC-06 | UI only. Uses the column index `layoutCalendarEvents` returns. |
| 14 | Refusal shown before release, in words | EB-SC-06 | Yes. `checkSlot` and Work's patch helpers validate on the client. |
| 15 | Stale-version resolver on the block | | Work yes (`conflicts` holds `current` and `attempted`). Social partly: the conflict carries a message only, so "theirs" needs one extra read. |
| 16 | Undo ledger | EB-SC-09, EB-WK-07 | Work yes. Social partly: needs a session stack of inverses in the content module, client only, each bound to the version its change produced. |
| 17 | Toolbar Undo that names the change | EB-SC-09 | Yes. Work has `UndoEntry.label`; Social derives it from its message. |
| 18 | Unconfirmed block, locked ledger row, Check | | Yes. Work check and apply; Social's single read-only reconciliation. No resend is added. |
| 19 | Countdown on the Undo toast | | UI only. |
| 20 | Day Desk | | Partly. Each write exists. Missing: a shell-level reader that lists both domains and routes each save to its owner. Budget and working hours are a new device preference. |
| 21 | Carried-over group | | Yes. Derived in both. |
| 22 | Working-hours shading and past-day dimming | | New device preference. |
| 23 | Spring-loaded collapsed columns | EB-WK-04 | UI only. |
| 24 | Board density: Comfortable, Compact, Titles | | UI only. |
| 25 | Soft column limit ("4 / 3") | EB-WK-04 | No field. Device preference only; optional. |
| 26 | Named insertion gap | | UI only. |
| 27 | Timeline zoom to months | | Yes. Derived. |
| 28 | Schedule strip inside the detail | | Yes. A dates patch. |
| 29 | Named free gaps in Agenda | | Yes. Derived. |
| 30 | The other domain's blocks as read-only context | | Partly. Needs the reader in 20. |
| 31 | Edge auto-scroll in the grid, Month and Timeline | EB-SC-04 | UI only. |
| 32 | Click a block for a quick popover | EB-SC-08 | Yes. The same save as a drag. |
| 33 | Calendar fills the window and remembers its view | EB-SC-10, EB-SC-11 | UI only. |
| 34 | Detail as a sheet over the board; the board is not squeezed | EB-WK-03 | UI only. |

Listed in the synthesis and **not** solved here:

- EB-SC-13, blocks that cross midnight. Still refused, now before release and with the reason ("Ends after
  midnight · won't save"). Allowing it is a service rule change.
- EB-SC-12, duplicate. Only through Copy to dates. No Alt-drag was drawn.
- EB-WK-02, multi-select move. Not designed.
- EB-WK-04 in part: collapse and counts are covered; reordering columns is not designed.
- EB-WK-05, dragging a timeline bar's edges. Not drawn. The schedule strip in the detail is the path offered.

## 7. Component and state specs

### Plan block

- **Anatomy.** 3px spine in the channel or date-kind hue. Fill is that hue at 13% over the raised surface with a
  1px edge at 30%. Glyph (channel mark with letters, or date-kind icon), title at 600 weight, meta line with
  range and kind. Radius 6px.
- **Density by height.** 15 min: title only, 12px tall. 30 min: title and start on one row. 45 min and up: title
  and range. 90 min and up: two-line title and the next step. Narrow (two share a column): start time only.
- **States.** Rest. Hover: lift shadow, stronger edge, both resize grips. Selected or focused: stronger fill and
  a 2px ring outside a surface gap. Origin: dashed outline, content at 35%. Lifted ghost: scale 1.02, drag
  shadow, upright. Saving: a sweep on the lower edge. Unconfirmed: hatch, dashed warning outline, "Unconfirmed"
  tag, no drag. Conflict: danger outline, "Changed elsewhere" tag. Estimate: dotted lower edge, "30 m est.".
  Repeating: repeat glyph. Context from the other domain: outline only, dashed spine, lock glyph. Paused: 50%
  content, "Paused" tag, no drag, reason in the tooltip.
- **Month chip.** One line: glyph, start, title, one state tag. 21px tall.
- **Agenda row.** Time and length in a fixed column, glyph, title, trailing chips, a menu. Named gaps between
  rows. Date-only items lead the day with a "Set time" action.

### Time grid

56px per hour, 62px gutter, 15-minute snap. Working hours are unshaded; the rest is tinted. A now line in the
danger hue with a dot. Day headers carry a planned-time meter. Bands above the grid hold dates with no set time
or no set day; these are outlined with dashes and are never pinned to a day.

### PlanBar

Period step with Today, title, save state, Undo with a ledger caret, filters, one view switch. The save state is
one of Saved with time, Saving, "1 unconfirmed" or "1 conflict".

### Unscheduled shelf

Grouped by reason, not by store. Each card shows a length chip. A dashed drop zone at the foot clears a date.
The shelf collapses to a rail.

### Board card and column

Spine is why (Need, Want, Exploring); glyph is kind. Chips for why, horizon and the next date. Three densities.
States match the block: selected, origin, lifted, unconfirmed, conflict (`work-card`). A column header carries a
count and an optional soft limit. A collapsed column is a 44px rail with a dot, a count and a vertical name.

### Popovers, dialogs, toasts, notices

- Schedule popover, event popover, day peek and the Undo ledger are anchored popovers that never cover the
  object they describe.
- The recurrence scope choice is a dialog with a scrim, because it must be answered.
- Toasts: success expires after 8 seconds with a countdown; unknown and error stay until dismissed.
- Notices sit above the grid while a state lasts: unconfirmed (hatched), conflict (red), information (blue).

### Proposed tokens (`proposed-tokens.css`)

| Token | Value | Reason |
| --- | --- | --- |
| `--hq-plan-hour` | 56px | Hour height; today a 48px constant in `geometry.ts`. |
| `--hq-plan-gutter` | 62px | Hour gutter; today about 88px. |
| `--hq-plan-spine`, `--hq-plan-block-radius` | 3px, 6px | The block's spine and corner, shared by every surface. |
| `--hq-plan-slot` | `var(--hq-accent-soft)` | Landing slot and active drop target. |
| `--hq-plan-now` | `var(--hq-danger)` | Now line and Today line. |
| `--hq-plan-offhours` | light `rgba(24,35,54,.035)`, dark `rgba(0,0,0,.16)` | Outside working hours. |
| `--hq-plan-hatch` | warning ink at 16% light, 20% dark | Hatch for unknown results. |
| `--hq-shadow-lift`, `--hq-shadow-ghost` | see file | Promote Work's lift and drag shadows to the kit. |
| `--hq-duration-snap`, `--hq-duration-settle` | 70ms, 420ms | Snap step and drop settle. |
| `--hq-ease-settle` | `linear()` spring, about 9% overshoot | Drop, gap, switch thumb. |
| `--hq-ease-magnet` | `cubic-bezier(0.3, 1.5, 0.5, 1)` | The pull of each snap step. |
| `--hq-motion-scale-lift`, `--hq-motion-tilt-max` | 1.02, 3deg | Pickup scale; tilt limit for cards only. |

## 8. Motion spec

The full 23-row table with trigger, property, duration, easing, distance and reduced-motion fallback is in
`index.html?part=motion`, above live CSS loops. The storyboard is `renders/motion-*.png`. The core:

| Trigger | Property | Duration | Easing | Distance | Reduced motion |
| --- | --- | --- | --- | --- | --- |
| Drag lift, after 5px or a 200ms hold | scale to 1.02, drag shadow; origin becomes a placeholder | 60ms | standard | 2px | Outline and shadow only; still follows the pointer |
| Carry | translate per frame; cards tilt with speed, blocks and chips do not | per frame | direct | pointer | Upright |
| Snap step | slot top and height, gutter label | 70ms | magnet | 14px per 15 min | Instant |
| Drop | ghost to slot, scale to 1, then accent wash | 420ms, wash 1.2s | settle spring | 24px typical | No travel; wash plays |
| Cancel | ghost to origin | 240ms | standard | to origin | Instant |
| Refused | red before release; one shake, then home | 240ms + 240ms | standard | ±5, 4, 3, 2px | No shake; red slot and spoken reason |
| Resize | edge in snap steps, label follows | 70ms per step | magnet | 14px | Instant |
| Create | hatched slot grows; composer scales in | 70ms steps; 240ms | magnet; spring | 0.96 to 1 | Instant |
| Board gap | gap height; neighbours glide | 240ms | settle | card height | Instant |
| Rail spring-load | dwell bar, then width | 600ms dwell, 360ms open | linear; spring | column width | Opens after the dwell |
| View switch | thumb slides; chosen week grows into the grid; body cross-fades | 240, 360, 160ms | settle; enter | row to panel | Instant; focus moves to the title |
| Date navigation | body slides and fades in the direction of travel | 90ms out, 240ms in | exit; enter | 28px | Instant |
| Undo | block travels back, then wash | 360ms | settle | old to new slot | Wash only |
| Toast | rise, countdown bar, leave | 240ms, 8s, 160ms | enter; linear; exit | 8px | Bar steps once a second |
| Detail sheet | slide and fade | 240ms in, 160ms out | enter; exit | 16px | Instant |

Where this follows `synthesis/design-synthesis.md` section 3: arm at 5px or 200ms; pickup at 1.02 in 60ms;
calendar blocks never tilt and cards may tilt to 3°; 15-minute snap with a live label; auto-scroll inside 56px;
commit only on drop; no stagger on calendar blocks (only shelf and Agenda rows stagger, first appearance, first
eight); transform and opacity only, except the slot's top and height during a snap step.

Where it differs, on purpose:

- **Drop settle is 420ms with about 9% overshoot.** The synthesis default is 240ms with 3%. A thrown object reads
  as landing only if it visibly settles; at 240ms it reads as a cut. This is the main "richer motion" proposal
  and it is one token to turn down.
- **Toast rises 8px**, not 16px, because it sits over the grid's footer.
- **The snap step animates top and height** of the slot. It is one absolutely positioned element; a transform
  would blur its text mid-step.

## 9. Accessibility

### Contrast

Computed from token values with the WCAG 2 formula, compositing each tint over the surface it sits on. Light
theme and all four dark palettes; the figure is the worst case. Not measured from pixels.

| Pairing | Worst case | Note |
| --- | --- | --- |
| Block title on tinted fill | 5.5:1 (Sage, X) | Light is 11:1 or more. |
| Block meta on tinted fill | 4.9:1 | Was 4.2:1 with `--hq-text-muted` in dark; meta now mixes 55% text in dark. |
| Live time pill, on-accent on accent | 6.4:1 | |
| Landing-slot label | 5.5:1 | Was 4.2:1 as accent text on the slot in Warm Graphite; the label uses `--hq-text` in dark. |
| Refused-slot label | 5.1:1 | Was 3.6:1 as danger on its own tint; uses `--hq-text` in dark. |
| Warning and danger tags | 4.8:1 | Were 3.6 to 3.8:1 on a tint over a raised surface; tags now sit on a darker base in dark. |
| Success, info and proposal chips | 4.7:1 | Same correction. |
| Gutter live label | 5.3:1; refused variant 4.6:1 | |
| Warning text on raised (counter, pill) | 4.9:1 | |
| Hour labels, muted on surface | 6.1:1 | |
| Slot outline against the grid (non-text) | 4.4:1 | |
| Spine against its own fill (non-text) | 2.7:1 (Sage, TikTok); 3.1:1 or more elsewhere | Below 3:1 in one case. The spine is never the only signal: the mark carries letters and the row names the channel or kind. |
| Origin placeholder title | about 2.1 to 2.5:1 | Deliberate. It duplicates the lifted block and is hidden from assistive technology. |

The existing Work chip hues and status dots were copied unchanged and not re-measured.

### Colour is never alone

Every hue has a letter mark, an icon or a word. Unknown is a hatch and a dashed outline. Conflict is an outline
and a tag. A refused slot has a pill with the rule in words. Overlap has a counter.

### Focus and keyboard

- A 2px focus ring outside a surface-coloured gap on every block, chip, card and control.
- The grid is one tab stop with a roving focus. Arrows move between blocks by time, then by day; with no block
  focused they move a time cursor.
- `Space` picks up; arrows move by 15 minutes or by day; `Shift`+arrows change the length; `Enter` or `Space`
  drops with one save; `Esc` puts it back and a live region says nothing was saved.
- `N` new block at the cursor. `T` set time. `S` schedule from the shelf. `Backspace` clears the date, with Undo.
  `Ctrl/⌘+Z` undoes. `M` `W` `D` `A` switch view. `J` `K` step the period. `.` goes to today. `?` opens the
  sheet (`keyboard`).
- `Alt`+arrows and `Alt`+`Shift`+up or down keep today's meaning: an immediate nudge, each press a save.
- On the board the same pick-up mode applies; `M` opens a move menu as the non-drag path.
- Every popover returns focus to its trigger. The scope dialog traps focus and defaults to the least
  destructive choice, "This one".
- A live region announces each step of a keyboard move ("11:30 a.m. to 12:30 p.m., not saved yet"), each save,
  each refusal with its reason, and each Undo.

### Reduced motion and forced colours

- `prefers-reduced-motion`: no scale, tilt, settle flight, fly-back, shake, stagger or sliding body. A dragged
  object still follows the pointer. Colour changes and the wash remain. The saving sweep becomes a static line.
  Preview with `&motion=reduce`.
- `forced-colors`: blocks, slots and gaps get real borders in system colours; unknown and conflict use dashed
  2px borders; the hatch is dropped. Drawn in CSS but not rendered or tested here.

## 10. Implementation notes

### What changes

| Area | Files | Change |
| --- | --- | --- |
| Shared grid | `packages/hq-ui/src/calendar/geometry.ts`, `TimeGrid.tsx`, `calendar.css` | Hour height and gutter from tokens. A ghost layer and landing slot instead of the preview outline. Top-edge resize. Create by drag. Edge auto-scroll. Cascade layout for three or more in a narrow column. Pick-up mode. |
| New kit pieces | `packages/hq-ui/src/calendar/` | `PlanBlock`, `PlanBar`, `UnscheduledShelf`, `MonthGrid`, `AgendaList`, `SchedulePopover`, `UndoLedger`. Social and Work pass hue, glyph and labels. |
| Drag layer | `modules/work/board/useBoardDrag.ts`, `modules/work/motion/motion.ts` | Lift the board's pointer-based drag and settle into the kit so grid, Month, Timeline and By date use it. This replaces HTML5 drag-and-drop in `modules/work/views/Calendar.tsx`, `Timeline.tsx` and `ByDate.tsx`. |
| Social calendar | `modules/social/content/Calendar.tsx`, `CalendarChip.tsx`, `calendar-time.ts`, `calendar.css` | Adopt the kit pieces. Four-way switch. A session stack of inverses with a named Undo and Ctrl/⌘+Z. One extra read on a version conflict to show the current value. |
| Work calendar and views | `modules/work/views/Calendar.tsx`, `time-grid.ts`, `Timeline.tsx`, `PlanWeek.tsx` | Adopt the kit pieces. Surface the existing undo stack in the ledger. Months zoom on the timeline. |
| Board | `modules/work/board/StatusBoard.tsx`, `BoardColumn.tsx`, `BoardCard.tsx`, `board.css` | 240px columns, three densities, named gap, spring-loaded rails, optional soft limit. |
| Detail | `modules/work/detail/CardDetail.tsx`, `DateEditor.tsx`, `detail.css` | Sheet over the board; docked beside re-flowing views; schedule strip. |
| Day Desk | new, at shell level | A reader over both modules' public ports and a router that sends each save to its owner. It must not import either module's internals. |
| Tokens | `packages/hq-ui/src/tokens/` | The proposed tokens above. |
| Preferences | existing remembered-preference hook | Working hours, day budget, board density, soft limits, remembered view, week start. |

### What stays

Both stores and their contracts for everything except recurrence. `checkSlot`, `timeboxPatch`, `saveDraft`
versioning, Work's `revision`, `conflicts` and `unconfirmed` handling. The 15-minute snap constant. The shell,
navigation and every route.

### Data-model and service changes, listed separately

1. **Recurrence in Social.** A new advertised capability, proposed name `hq-editorial-recurrence-v1`: a series
   id and rule on the draft's planning, per-occurrence exceptions, and a scope on save (`this`, `following`,
   `all`) that is one versioned write with one inverse. Until advertised, the UI shows the degraded state.
2. **Recurrence in the Planner.** The equivalent on `PlanningDate`. Same degrade.
3. **Nothing else.** The Social conflict resolver uses one extra read, not a contract change. A conflict response
   that carried the current draft would remove that read; optional.

Not proposed: allowing blocks to cross midnight, a shared store, any automatic resend.

### Suggested order

Tokens and `PlanBlock`; the shared drag layer in the time grid; PlanBar and the four-way switch; shelf and
schedule popover; Undo ledger; board changes; detail sheet; Day Desk; recurrence last, behind its capability.

## 11. Risks

- **The four-way switch reverses an earlier choice for Social.** If the cycle button was deliberate, keep the
  PlanBar and swap only that control.
- **The Day Desk crosses a module boundary.** It needs a shell-level reader. If that boundary is firm, the Day
  Desk reduces to Work-only, which is a smaller idea.
- **The settle is slower than the synthesis default.** 420ms after every drop may feel heavy in a long planning
  session. It is one token.
- **Cascade hides titles when starts are less than 30 minutes apart.** The layout must fall back to columns
  then, and the mock-up does not show that fallback.
- **Week titles still truncate.** Day columns are about 115px at 1440px with the shelf open, a few pixels more
  than today. The density rules help; they do not fix it. Collapsing the shelf gives about 150px.
- **The spine was kept** although the synthesis asks to evolve the coloured edge. See 4.5.
- **Recurrence scope is easy to draw and hard to build.** "This and following" splits a series; the counts in
  the dialog must come from the service, not the client.
- **A session-only Social Undo stack can go stale.** Each inverse is guarded by the version its change produced,
  so a stale Undo is refused, never wrong. The ledger must say so, and it does.
- **Soft column limits have no store field.** As a device preference they differ between machines.
- **`M` collides.** The board uses `M` for its move menu today (`modules/work/board/moves.ts`) and the timeline
  keeps that. In the calendars `M` is Month. They never share a view, but the habit may. If `M` should mean move
  everywhere, the view keys become `1` to `4`.

## 12. Honest critique

The weakest parts, in order.

1. **The Day Desk is the least proven idea and the most expensive.** The ritual steps other than Time-block are
   named in the header but not drawn. Whether a daily ritual suits an owner-operated workspace is a question for
   the owner, not something the mock-up answers.
2. **Month view is the least changed.** The load strip is small and its meaning is not obvious without a legend.
3. **The recurrence dialog covers part of the week it is about.** It sits beside the moved occurrence, but the
   scrim dims the series it describes.
4. **The cascade is a compromise.** It keeps one readable line per block and loses the visual length of the
   earlier ones.
5. **The Undo ledger adds a fourth place Undo appears** (toast, toolbar, shortcut, ledger). That is a lot of
   surface for one function.
6. **Timeline changed least of the Work views.** Bars cannot be resized by their edges.
7. **Motion is specified more than it is demonstrated.** The lab loops are CSS approximations; the velocity tilt,
   FLIP gap and Month-to-Week morph are described and storyboarded, not built.

What was not done, plainly:

- **No 760×560 render.** The narrow rule for the detail is stated in words only, and the narrow calendar
  (summary #19) is not designed. This is a real gap.
- **The mock-up uses inline `style` attributes** for positions in the time grid. The D4 brief's contract asks
  for none.
- **Dark palettes are applied by script** from values copied out of `packages/hq-ui/src/palettes.ts`, not from a
  generated `palettes.css`. There is no `tokens/` subdirectory; the token copies and `proposed-tokens.css` sit at
  the top of this directory.
- **Week start is left as each domain has it** (Monday in Social, Sunday in Work; summary #7). I recommend one
  shared preference and did not draw it.
- **The synthesis and the D4 brief arrived after work had started.** I aligned drag rules, motion limits, toast
  wording, tokens file, aliases and added five screens. The items above are what remained.
- **No interaction was tested.** Nothing was built or launched. Forced colours and reduced motion are written in
  CSS and were not rendered.
- **Renders were taken one at a time on a busy shared host** and each PNG was inspected. Dark renders use Warm
  Graphite; `social-week`, `day-desk` and `kanban` are also rendered in Harbor, Sage and Slate.
