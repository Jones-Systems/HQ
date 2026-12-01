# Round 1 critique: D4 scheduling and planning

Artifact Type: work-note
Artifact ID: note.hq-overhaul-r1-d4-critique
Purpose: Flow-by-flow comparison of the two round 1 directions for D4, with a recommendation, open owner decisions and defects.
Governing artifact: note.hq-design-overhaul-20261201
Owner: lane OV-F4 (flow review, Fable 5.2 xhigh)
Authority effect: none

Compared: `variations/d4-scheduling/opus-r1/` ("Fine Grain", refined) and `variations/d4-scheduling/fable-r1/` ("Daybook", bolder).
Companion files: [build spec](r1-d4-build-spec.md), [round 2 brief](r1-d4-round2-brief.md), `r1-d4-critique.json`.

## Verdict

**Build on Fine Grain (Opus) and merge nine named ideas from Daybook (Fable).**

Fine Grain can be built now inside the scheduling builder's cone. It refines the work already in flight, and it is accurate about what each store can do (Social keeps one inverse, Work keeps a stack). Daybook has the better single ideas in about a third of the flows, but as a whole it is a restart: seven new kit components, a new Social undo store, a shell-level cross-domain reader and new device preferences. Its week view also makes the worst baseline problem (unreadable titles) worse.

The merge list is in [Recommendation](#recommendation). The riskiest choices are left open for the owner with a default each.

## What this review covers and what it does not

- I read both `rationale.md` files, the brief, the synthesis (sections 1.5, 3.3, 5, 6, 7), the baseline summary and flow walk, the top patterns and the planning rules in `docs/engineering-specs/hq-ui-modernization.md`.
- I looked at all 32 light renders (13 Opus, 19 Fable) and 12 of the 35 dark renders (7 Opus, 5 Fable, including Slate and Sage). Dark findings below come from those 12.
- I checked the store and kit claims against source at this branch's base: `packages/hq-ui/src/calendar/`, `modules/social/content/Calendar.tsx` and `actions.ts`, `modules/social/core/validate.ts`, `modules/work/core/store.ts`, `modules/work/views/` and `modules/work/board/`. Results are in [Claims checked against source](#claims-checked-against-source).
- Both directions are static mock-ups. Nothing was dragged, typed or timed. Motion, hand feel, screen-reader output and forced colours are judged from the specs and the storyboards, not from behaviour.
- I am a Fable model judging a Fable and an Opus direction. Each judgement below names the evidence so it can be checked.

## The two directions in one paragraph each

**Fine Grain** keeps the page structure and tunes the grid. The block itself moves and snaps; an inverted label above it and two pins in the hour gutter state the result; the pane footer becomes an instruction line. Stale, unconfirmed and refused states keep both positions on the grid. Undo is one button in Social and a split button over the existing history in Work. Planning is a Work-only "Plan · Day" view. Recurrence is drawn but gated behind two proposed capabilities.

**Daybook** rebuilds the planning surface around one "plan block" and a "PlanBar". A lifted ghost follows the pointer while a separate landing slot snaps; the time shows in the gutter, on a week-wide snap line and on a pill. It adds a session Undo ledger in both domains, a three-density board with named gaps and spring-loaded rails, a detail sheet that does not squeeze the board, a "Copy to dates" fallback for recurrence, and a cross-domain "Day Desk" ritual with a capacity budget.

## Flow walk-through

Each flow is walked as a user. "Better" names the stronger answer for that flow; the merge takes it unless stated.

### 1. Assign a time from the tray

| | Fine Grain (Opus) | Daybook (Fable) |
| --- | --- | --- |
| Steps | Hover or `S` on a tray item opens "Schedule". Type `fri 9:15am 45m`, see the parsed line, or pick from a mini month and a start list; length chips; Schedule. Or drag the chip onto the grid, where it becomes a 30-minute block. | Drag a shelf card whose length chip (30 m default) sets the slot height. Or `S`: quick entry echoed as "Reads as Tue 1 Dec · 2:30 – 3:00 p.m.", three free slots on keys 1 to 3, then Date, Start and Length fields. A hatched preview shows on the grid while the popover is open. |
| Feedback | Parsed line before saving; overlap note that says overlaps are allowed; busy rows in the start list name what is there; free-slot chips. | The on-grid preview is the best feedback in either direction: you see the result where it will land. Free slots carry a reason ("no Facebook that day"). |
| Gaps | The popover is large (about 420 × 580px) and covers the list it schedules into. No on-grid preview. | Free-slot reasons need data the calendar does not have. The per-card length chip adds a control to every card for something a resize does after the drop. |

**Better: Fable's popover, with Opus's overlap note.** The compact popover with an on-grid preview is the clearer loop. Keep 30 minutes as the only tray-drag length (the accepted default); change length in the popover or by resizing.

### 2. Create by dragging empty time

| | Fine Grain (Opus) | Daybook (Fable) |
| --- | --- | --- |
| Steps | Drag draws a dashed block in 15-minute steps; a click or `Enter`/`N` on a focused slot makes 30 minutes. Release opens a card: title, parsed time with Edit, date-kind pills, kind pills, "Lands in Inbox". In Social it opens the draft editor prefilled. | Press shows a hatched 30-minute slot that grows. Release opens a one-field composer headed by the range, with four date-kind chips (Target preselected). `Enter` saves. In Social it would create a draft with the date and slot. |
| Feedback | Gutter pins and label follow the rubber band. | Hatch reads clearly as "not saved yet". |
| Gaps | The card is heavy for a one-field job. "Event" is preselected, but the store's default for a timebox is `target`. | The composer overlaps the shelf. A Social draft created from the calendar has no clean inverse (there is no delete), so "Undo per gesture" cannot hold there. |

**Better: Fable's one-field composer for Work; Opus's "open the editor prefilled" for Social.** Opus's Social answer is the honest one: nothing exists until the user saves the draft.

### 3. Move across days

| | Fine Grain (Opus) | Daybook (Fable) |
| --- | --- | --- |
| Steps | Past 5px the block lifts; the origin stays as a dashed outline; the block snaps by column and by 15 minutes; label reads "Wed 2 · 2:15 – 3:00 p.m. · 45m"; gutter pins mark start and end; footer says what release will do. | Past 5px or a 200ms hold the ghost lifts and follows the pointer freely; a landing slot snaps beneath it; the gutter label, a dashed line across the week and a pill all show the time. |
| Month | Not drawn as a drag. | The slot opens at the chip's sorted position in the target cell and the pill says what is kept: "Tue 8 Dec · keeps 11:00 a.m.". |
| Gaps | The target column fills with quarter-hour lines for its whole height, which reads as stripes, strongly so in dark. Edge auto-scroll is not described (auto-advance to the next week is). | Three time read-outs plus a week-wide line for one fact; the ghost overlaps its own slot in the render. |

**Better: Opus in the time grid, Fable in Month.** One snapped object with one label is the calmer answer inside the grid and is the cheapest refinement of the "visible moving event" already being built. Fable's Month slot with "keeps 11:00 a.m." answers a real question (what happens to the time?) that Opus leaves open. The free ghost against the snapped block is an open decision below.

### 4. Resize both edges

Both add a top handle and show both on hover or focus. Opus pins start and end in the gutter and limits steps at the day's edges. Fable shows a pill "Ends 3:15 p.m. · 2 h 15 m". Opus states the target size honestly: an 8px strip per edge, and blocks under 30 minutes resize by keyboard or in detail.

**Better: Opus**, with Fable's pill wording ("Ends 3:15 p.m. · 2 h 15 m") in the label, because during a resize the end and the length are the two facts that matter.

### 5. Keyboard move

| | Fine Grain (Opus) | Daybook (Fable) |
| --- | --- | --- |
| Model | Arrows move focus between plans and slots. `Space` picks up, arrows move the ghost (Shift for an hour), `Enter` drops with one save, `Esc` cancels. Alt+arrows stays as the immediate nudge. | Same pick-up mode. Shift+arrows change the length inside the same pick-up, so a move and a resize are still one save. Footer reads "11:00 → 11:30 a.m. · not saved yet". |
| Gaps | Shift as "one hour" means a resize needs a second gesture. `T`, `[` and `]` ignore PageUp/PageDown, which Work already uses to step the period. | `T` means "set time", which collides with the common Today key. `Backspace` clears a date. `J`/`K` duplicate PageUp/PageDown. |

**Better: the shared pick-up model, with Fable's Shift = length and Fable's "not saved yet" footer.** Shift for length mirrors the existing Alt+Shift resize. Both sets of extra keys need pruning; see decisions 5 and 6.

### 6. Overlap and conflict cue

| | Fine Grain (Opus) | Daybook (Fable) |
| --- | --- | --- |
| At rest | Columns share width with a 1px cutout; an amber rail in the gutter marks the span; a ⚠ only when two drafts on the same channel overlap. | Two share the column; three or more cascade with a "3 overlap" counter; Agenda rows say "Overlaps 30 m". |
| While dragging | Not shown on the grid; the Schedule popover has the note. | The slot turns amber and the pill reads "Overlaps 30 m · allowed". |
| Gaps | The gutter rail is easy to miss and is ambiguous in Week (which day?). No cue during the drag. | The cascade hides how long the earlier blocks are and needs a fallback that is not drawn (the rationale says so). |

**Better: Fable while dragging, Opus at rest.** "Overlaps 30 m · allowed" during the carry is the missing cue from baseline issue 9, and the word "allowed" keeps it honest. Keep the existing column layout; the cascade is not ready.

### 7. Refused drop

Both turn the target red and dashed before release, state the rule in words, and return the block without a save. Opus: "Can't end after midnight · this would end 12:30 a.m.". Fable: "Ends after midnight · won't save", plus a "Midnight · a block has to end by here" marker at the foot of the grid.

**Better: tie.** Take Opus's sentence (it states the consequence) and Fable's midnight marker. Both add a shake; neither needs it, because the red state and the reason already arrived before release.

### 8. Stale-version conflict

| | Fine Grain (Opus) | Daybook (Fable) |
| --- | --- | --- |
| On the grid | "Saved now" solid, "Your move" dashed, joined by a connector. | Saved block outlined red with a tag; "Your move · not saved" dashed. |
| Resolver | Side panel: both versions with what changed ("title edited"); **Keep saved** (focused), **Apply my move**, **Open draft**; "Apply sends one new save against version 5. It never overwrites silently." | Popover on the block: "Planner now · rev 14" beside "Your move · on rev 13"; **Keep Planner's**, **Apply my move to rev 14** (the only filled button), Open item. A red notice bar appears above the grid. |
| Gaps | The side panel replaces the tray, and has no home when the tray is collapsed or the window is narrow. | The notice bar pushes the grid down about 50px, which is baseline issue 11 again. Revision numbers are system language. The risky action is the default-looking one. |

**Better: Opus's content and wording in Fable's anchored popover, with no bar above the grid.** Focus starts on Keep saved.

### 9. Uncertain save, then Undo

| | Fine Grain (Opus) | Daybook (Fable) |
| --- | --- | --- |
| Block | Amber dashed with `?`. | Hatched with a dashed warning outline and an "Unconfirmed" tag. |
| Toast | "Couldn't confirm the move… Nothing was resent · the card is locked until you check" with Check. | "Save not confirmed… It may or may not have moved to 1:30 p.m. · Nothing was resent" with Check. |
| Undo | Social: one Undo button whose tooltip names the change. Work: split button over the store's 40-entry history with per-row Undo; the unconfirmed row is disabled with its reason. | Named Undo button and a session ledger in both domains; a locked row with Check; rows 2 and 3 offer "Undo to here". |
| Gaps | The name of the change is hidden in a tooltip. | The Social ledger needs a new client store and reverses an accepted rule (Social keeps the latest inverse only). "Undo to here" makes several saves from one click, with no rule for a refusal or an unknown result part-way. The rationale itself counts four Undo surfaces. |

**Better: Opus's model, Fable's visible label and Fable's toast sentence.** "It may or may not have moved" is the most honest line in either direction. The hatch is a stronger non-colour signal than a dashed edge; use hatch plus the tag.

### 10. Recurrence, supported and unsupported

| | Fine Grain (Opus) | Daybook (Fable) |
| --- | --- | --- |
| Supported | Scope popover beside the moved block, no scrim, the series stays visible; "Only this one" is the default every time; footer says nothing is saved until you choose. | Modal with a scrim; real counts ("the 14 later weekdays move"); labelled "Needs capability" in the mock-up itself. |
| Unsupported | Repeat row disabled with the reason; no repeat marks; no local series. Drawn as a side-panel note on the same screen. | Its own screen. Repeat disabled with the reason, plus **Copy to dates**: separate unlinked drafts, one save each. |
| Gaps | The state that will ship first is a footnote. 15-minute repeats are cramped pills. | Repeat glyphs and a "Weekly" tag appear on ordinary screens (`social-month`, `social-agenda`) with no label. The scrim dims the series being asked about. Copy to dates makes N saves from one action and claims "each undoable", which Social's single inverse cannot deliver. |

**Better: Opus's popover and rule (no marks without the capability); Fable's separate degraded screen and real counts.** Copy to dates is an owner decision and is excluded from the build.

### 11. Daily planning

| | Fine Grain (Opus) | Daybook (Fable) |
| --- | --- | --- |
| Surface | "Plan · Day" beside Plan week, Work only. "To plan" list grouped by reason; one-day grid; Today, Free time with Fill, Due soon, Done today. | "Day Desk": Work and Social on one day, four-step ritual in the header, capacity against a budget split by domain, "+30 m if dropped", slot says "fits · 15 m before the next block". |
| Gaps | The summary column competes with Glance. "13h shown" is a window, not capacity. One block is labelled "linked from Social", a link the model does not have. | Needs a shell-level reader over two modules and two new device preferences. Three of the four steps are not drawn. "Close plan" is a primary button that changes nothing. |

**Better: Opus for this build; Fable's slot hint.** "fits · 15 m before the next block" is derived on the client and costs nothing. Whether HQ wants a cross-domain daily ritual is the owner's call, not a design detail.

### 12. Work board drag and collapse

| | Fine Grain (Opus) | Daybook (Fable) |
| --- | --- | --- |
| Drag | Tilted card, dashed gap plus an accent insertion line, header shows "→ 5", HUD at the bottom centre: "Next, 2 of 5". | The whole card lifts; the gap is labelled in place: "Active · position 2 of 3"; origin stays as a dashed placeholder. |
| Collapse | 44px rail that still accepts drops (lands at the top). | Same rail, and it springs open after a 600ms hover. All seven statuses fit at 1440px (four open, three rails). |
| Density | Comfortable, Compact. | Comfortable, Compact, Titles. Soft limits ("4 / 3"). |
| Gaps | The HUD is far from the pointer and repeats three other signals. Only six statuses are drawn. | Soft limits have no store field. Amber "4 / 3" reads as an error. |

**Better: Fable.** The named gap answers "where will this go?" where the eye already is. Take the gap label and the spring-loaded rail; keep two densities; leave soft limits out.

### 13. Timeline

Opus labels every marker ("Deadline · Fri 4 Dec"), draws coarse dates as soft bars, and shows a lane drag with a "Soon → Now" chip and an insertion line. Fable adds a Months zoom and docks the detail beside the view, but its markers have no labels and the lane drag is only described.

**Better: Opus**, with Fable's docked detail. One caution: Opus remaps the marker shapes (event becomes a filled circle, target a ring). Today's are diamond, square, dot and bar. Keep today's shapes unless the owner wants the change.

### 14. Detail edit

| | Fine Grain (Opus) | Daybook (Fable) |
| --- | --- | --- |
| Editing a date | The date row expands in place: Day, Time start to end, length chips, All day ("Clears the time; keeps the day"), Zone, Repeat (disabled with reason). Saves on leaving the row. | Date rows with a menu, plus a five-day schedule strip to drag on. |
| Panel | Overlays the board and clips the Next column in the render. | A sheet over the trailing edge; the board scrolls to keep the open card visible and is never squeezed. |
| Gaps | Reproduces baseline issue 14. | The strip's day columns are about 60px wide: too small to drag with care, and no keyboard path is drawn. |

**Better: Fable's sheet with Opus's inline editor inside it.**

### Cross-cutting

| Topic | Fine Grain (Opus) | Daybook (Fable) | Take |
| --- | --- | --- | --- |
| Week readability | Titles own the row; the start time is dropped in week columns ("Advent tea cale…", "Holiday stolle…"). | Glyph and start share the title row, so 30-minute blocks read "Stee… 9:30", "Cup…", "Wee… 12:00". | Opus. This is baseline issue 2. |
| Dark blocks | Tint is muddy; hue survives only in the bar (the rationale says so). | A 1px hue edge keeps blocks distinct. | Fable's edge on Opus's block. |
| View control | One checked menu (a click to open, state hidden). | Four segments with key hints, always visible. | Segments when there is room, the same options in a menu when not. Decision 1. |
| Chrome | Mock-up assumes a cleaner shell than exists (no domain status row; different Work navigation). | Drawn on today's shell and navigation. | Fable is the truer picture; heights in Opus are optimistic. |
| Motion | Lift 160ms spring, snap 70ms, settle 280ms: two new tokens. | Lift 60ms, snap 70ms, settle 420ms with about 9% overshoot: four new tokens and two new curves. | Existing tokens only. Decision 4. |
| Accessibility | Contrast measured for ten hues; forced-colours block written; target sizes stated. | Contrast computed for more pairings; live-region wording specified; forced colours written, not rendered. | Comparable. Neither rendered forced colours or 760×560. |
| Honesty | Never draws unsupported behaviour as present. Says what each store does. | Strong wording ("may or may not have moved"), but shows repeat marks, working hours and a Social ledger as if they exist. | Opus's discipline, Fable's sentences. |

## Recommendation

**Base: Fine Grain (Opus).** Reasons, in order:

1. It refines what the builder is already implementing instead of replacing it, and everything outside recurrence stays inside `modules/social/**`, `modules/work/**` and `packages/hq-ui/src/calendar/**`.
2. It is right about the stores. I checked: Social keeps one inverse and returns only a message on a conflict; Work has `undo[]`, `undoEntry(id)`, `conflicts[]` with `current` and `attempted`, and `dismissConflict`.
3. Its week view fixes title truncation; Daybook's makes it worse.
4. It never shows unsupported behaviour as present.

**Merge these from Daybook (Fable), exactly:**

1. **Overlap cue while dragging:** amber target and "Overlaps 30 m · allowed" (flow 6).
2. **Month landing slot** at the sorted position with "keeps 11:00 a.m." (flow 3).
3. **Compact Schedule popover** with numbered free slots, "Date only", and a hatched on-grid preview (flow 1).
4. **One-field quick-create composer** in Work, Target preselected (flow 2).
5. **Named board gap** ("Active · position 2 of 3") instead of the bottom HUD, and **spring-loaded rails** (flow 12).
6. **Detail as a sheet** that never squeezes the board, holding Opus's inline date editor (flow 14).
7. **Visible Undo label** ("Undo · Moved “Quilt binding”") where the toolbar has room; tooltip otherwise (flow 9).
8. **Hatch plus a word for unconfirmed**, and the sentence "It may or may not have moved… Nothing was resent" (flow 9).
9. **Pick-up mode detail:** Shift changes the length in the same single save; footer says "not saved yet"; the 1px hue edge on blocks; the midnight marker; "fits · 15 m before the next block" in Plan · Day (flows 5, 7, 11).

**Drop from Fine Grain:** full-height quarter-hour lines on the target column; the bottom HUD on the board; the new 70ms and 280ms tokens; "Event" as the quick-create default; the marker-shape remap; the "linked from Social" label; `[`, `]` and `\` keys.

**Do not take from Daybook:** the Social Undo ledger and "Undo to here"; the Day Desk as a cross-domain surface; the 420ms settle; the cascade layout; the glyph on the title row of week blocks; the notice bar above the grid; repeat marks without the capability; soft column limits; working-hours shading; the modal scrim on the recurrence choice; the 56px hour; revision numbers in copy.

## Open owner decisions

Each has a recommended default that the build spec follows until the owner says otherwise.

| # | Decision | Options | Recommended default | Why |
| --- | --- | --- | --- | --- |
| 1 | Social's view control, and Agenda in Social | (a) One four-way control: Month, Week, Day, Agenda. (b) Month, Week, Day in the control and Agenda kept as a separate toggle, as the earlier spec text says. | **(a)**, drawn as segments when the toolbar has room and as the same options in a checked menu when it does not. | Social already has Agenda as a toggle, so (a) moves a feature rather than adding one, and it removes baseline issue 6 (a cycling button plus a toggle that contradict each other). It does reverse a written choice, so it needs a yes. |
| 2 | Day Desk: a shell-level reader over Work and Social | (a) Build Work-only Plan · Day now. (b) Commission a cross-module reader port and device preferences for working hours and budget. | **(a).** Revisit (b) as its own design once the owner decides a daily ritual belongs in HQ. | (b) crosses the module boundary that AGENTS.md keeps firm, and the research flagged the ritual itself as needing a decision. |
| 3 | In-grid drag model | (a) The block itself moves and snaps (Opus). (b) A free ghost with a separate snapped landing slot (Fable; closest to synthesis 3.3). | **(a) inside the time grid; (b) only where an object crosses surfaces** (tray to grid, Month chips, board cards). | One object and one label in the grid. Round 2 should render both so the owner can compare. |
| 4 | Drop settle | 240ms with the existing 3% spring, or 420ms with about 9% overshoot. | **240ms**, `--hq-duration-slow` with `--hq-ease-spring`. | It matches the synthesis, needs no new token, and a planning session repeats this dozens of times. The write never waits for it either way. |
| 5 | The `M` key | (a) `M` is Month in calendars and the move menu on the board and timeline, as today. (b) No single-letter view keys. (c) `1` to `4` for views. | **(a)**, with each surface's shortcut sheet stating it. | The two never share a view. (c) is not available: Work already uses plain digits to switch its views (`modules/work/nav/keys.ts`). |
| 6 | Other key conflicts between the two directions | `T`: Today (Opus) or Set time (Fable). Period step: `[` `]`, `J` `K`, or PageUp/PageDown. `N`: new block or Capture. | **`T` = Today. `S` = Schedule or set time for any focused block or tray item. PageUp/PageDown step the period (already in Work). `N` stays Capture, and captures with the time when a slot is focused.** No `Backspace` to clear a date. | Keeps existing keys and the commonest calendar convention. |
| 7 | Recurrence capability names | `hq-editorial-series-v1` and `hq-planning-series-v1` (Opus), or `hq-editorial-recurrence-v1` (Fable; no Planner name given). | **`hq-editorial-recurrence-v1` and `hq-planning-recurrence-v1`.** Final names belong to the service lanes. | Matches the `hq-editorial-timebox-v1` pattern and the word the specs already use. Nothing ships until a service advertises it. |
| 8 | Ctrl/⌘+Z in Social | Add it, bound to the single latest inverse; or keep toolbar and toast only. | **Add it**, on the Calendar page only and never while typing. | Both directions add it; it is a second trigger for an action that already exists. It changes a line in the earlier spec. |
| 9 | A Social Undo history | Keep the latest inverse only, or add a session stack in the content module. | **Latest inverse only.** | A stack is a new client store with its own stale-entry rules. Design it separately if wanted. |
| 10 | Create by drag in Social | Open the draft editor prefilled (nothing saved yet), or save a title-only draft at once. | **Open the editor prefilled.** | A title-only draft is valid for the service, but there is no delete to undo it with. |
| 11 | Copy to dates as the recurrence fallback | Offer it now, or only explain. | **Only explain for now.** | N creates from one action, no inverse for a create, and the copy path from the calendar is unverified. |
| 12 | Week start | Each domain keeps its own source (today: Social Monday, Work from Planner settings), or one shared device preference. | **One shared preference owned by the shell, later.** Until then both keep their source, and the builder states in the pull request which first day each shows in example mode. | Neither direction solved baseline issue 7. A shared preference is shell work. |
| 13 | Hour height | 48px (today) or 56px. | **48px.** | 56px buys two pixels on a 15-minute block and costs about two visible hours at 900px. |
| 14 | Timeline marker shapes | Keep today's (diamond deadline, square event, dot target, bar span, dashed coarse) or adopt Opus's. | **Keep today's**; add the text labels and the soft coarse bar. | A silent remap would confuse current users for little gain. |
| 15 | Soft column limits on the board | Device-only preference, or none. | **None.** | No store field; values would differ between machines. |

## Defects

Severity: **high** blocks adoption of that part; **medium** must be fixed in round 2; **low** is polish.

### Fine Grain (Opus)

| ID | Severity | Defect | Where |
| --- | --- | --- | --- |
| O1 | medium | Quarter-hour lines fill the whole target column, and the whole pane in Day and Plan. In dark they read as corduroy. | `social-week-dark`, `planner-dark`, `planner-light` |
| O2 | medium | Dark tints are muddy; channel hue survives only in the 3px bar. Acknowledged. | `social-week-dark` |
| O3 | medium | The detail panel overlays the board and clips the Next column. This is baseline issue 14, not a fix for it. | `detail-light`, `detail-dark` |
| O4 | medium | The mock-up shell is not today's shell: no domain status row, different Work navigation. Vertical space is optimistic. | every screen |
| O5 | medium | No cue for an overlap while dragging on the grid. | `social-week`, `conflicts` |
| O6 | medium | Key choices collide with what exists: `N` is Capture, `M` is the board's move menu, PageUp/PageDown already step the period. | `sheet-controls` |
| O7 | medium | 15-minute blocks at 12px are cramped; the repeat pills look struck through. Acknowledged. | `recurrence-light` |
| O8 | low | Board HUD sits at the bottom centre, far from the pointer, and repeats the gap, the line and the header count. | `kanban` |
| O9 | low | Only six statuses are drawn; Dropped is missing with no explanation. | `kanban` |
| O10 | low | Timeline marker shapes are remapped without saying so. | `timeline` |
| O11 | low | "linked from Social" on a Work block implies a cross-domain link that does not exist. | `planner` |
| O12 | low | The unsupported recurrence state, which ships first, is a side-panel note rather than its own screen. | `recurrence` |
| O13 | low | Quick create preselects Event; the store's timebox default is Target. The card has two pill rows for a one-field job. | `work-week-create` |
| O14 | low | New motion tokens (70ms, 280ms) and a 160ms spring lift where the synthesis gives 60ms. | rationale section 6 |
| O15 | low | "13h shown" and Fill present a window as if it were capacity. | `planner` |
| O16 | low | The stale-version panel takes over the tray column, so it has no home when the tray is collapsed or the window is narrow. | `conflicts` |
| O17 | low | Week start differs between domains and is not discussed. No 760×560 or forced-colours render. | `social-week`, `work-week-create` |

### Daybook (Fable)

| ID | Severity | Defect | Where |
| --- | --- | --- | --- |
| F1 | high | Week blocks lose their titles: the glyph and the start time share the title row ("Stee… 9:30", "Cup…", "Wee… 12:00"). Worse than baseline issue 2. | `social-week-light`, `social-week-dark`, `work-week-light` |
| F2 | high | Scope is a restart: seven new kit components and a drag-layer extraction, much of it outside the scheduling builder's cone. | rationale section 10 |
| F3 | high | The Social Undo ledger needs a new store and reverses an accepted rule. "Undo to here" makes several saves from one click with no stop rule for a refusal or an unknown result. | `undo-light`, `undo-dark` |
| F4 | medium | Repeat glyphs and a "Weekly" tag appear on ordinary screens with no capability label. | `social-month-light`, `social-agenda-light` |
| F5 | medium | The conflict notice bar above the grid shifts the grid down. Baseline issue 11. | `conflicts-light`, `conflicts-dark` |
| F6 | medium | 420ms settle with about 9% overshoot after every drop; needs new tokens and curves. Acknowledged as a risk. | rationale section 8 |
| F7 | medium | Copy to dates: N saves from one action; "each undoable" is false with one inverse; no stop rule; the create path is unverified (the rationale says so). | `recurrence-degraded-light` |
| F8 | medium | Day Desk needs a shell-level reader and two new preferences; sits under Work while reading Social; three of four steps undrawn; "Close plan" is a primary button that changes nothing. | `day-desk-light`, `day-desk-dark-sage` |
| F9 | medium | The fallback view keys `1` to `4` are not free in Work. `T` as "set time" and `Backspace` as "clear date" are risky. | `keyboard-light` |
| F10 | medium | The recurrence dialog's scrim dims the series it asks about. Acknowledged. | `recurrence-light` |
| F11 | medium | No 760×560 render, forced colours not rendered, inline `style` attributes in the mock-up. All acknowledged. | rationale section 12 |
| F12 | low | Three time read-outs and a week-wide line during one drag; the ghost overlaps its slot. | `social-week-light` |
| F13 | low | The detail schedule strip is too small to drag on (about 60px columns) and has no keyboard path. | `work-detail-light` |
| F14 | low | Revision numbers in user copy ("rev 14", "Apply my move to rev 14"). The riskier resolver action is the only filled button. | `conflicts-light`, `work-detail-light` |
| F15 | low | Month load strip is cryptic; the planned-time meter has no stated denominator; working-hours shading needs a preference that does not exist. | `social-month-light`, `social-week-light` |
| F16 | low | Cascade overlap hides block length and its fallback is not drawn. Acknowledged. | `conflicts-light`, `event-states-light` |
| F17 | low | Soft limits have no store field, and amber "4 / 3" reads as an error. | `kanban-light` |
| F18 | low | Timeline markers have no labels; the lane drag is not drawn. | `timeline-light` |
| F19 | low | The quick-create composer overlaps the shelf; the named Undo label truncates ("Resized “Why we weigh…”"). | `work-week-light` |

## Claims checked against source

Checked at this documentation branch's base (`87acfb0`); the builder's branch may already differ.

| Claim | Result |
| --- | --- |
| `TimeGrid` resizes from the lower edge only and saves each Alt+arrow step | True. `onChange(event, day, minute, resize: boolean)`; `resize` means the end. |
| The grid is capped at `min(64vh, 680px)` with an 88px gutter and a 48px hour | True (`calendar.css`, `geometry.ts`). |
| Social keeps one inverse (`undoRef`) | True (`modules/social/content/Calendar.tsx`). |
| Social's conflict carries only a message | True (`{ kind: 'conflict'; message }` in `modules/social/core/port.ts`). Showing "saved now" needs one read. |
| Work has a 40-entry undo stack with `undoEntry(id)` | True (`UNDO_LIMIT = 40`, `undo()`, `undoEntry()` in `modules/work/core/store.ts`). |
| Work's `conflicts` hold `current` and `attempted` | True; `dismissConflict(itemId)` exists. |
| Social today has a view cycle button plus an Agenda toggle | True at this base (`view` plus an `agenda` boolean). |
| A title-only Social draft with a date and slot is valid | Likely true (`checkDraft` allows an empty body and defaults the channel), but there is no delete to use as its inverse. |
| Work's default date kind for a timebox | `target` (`timeboxPatch` in `modules/work/views/moves.ts`). Opus's "Event" default differs. |
| The board already tilts, opens a gap, keeps a placeholder and accepts drops on rails | True (`useBoardDrag.ts`, `BoardColumn.tsx`). Tilt is clamped to ±4° today; the synthesis says 3°. |
| `M` opens the move menu on the board and timeline | True (`KeyboardHint.tsx`, `Timeline.tsx`). |
| Work switches views with plain digit keys | True (`modules/work/nav/keys.ts`), so `1` to `4` are taken. |
