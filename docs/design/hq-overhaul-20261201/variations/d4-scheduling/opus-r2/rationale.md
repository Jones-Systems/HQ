# Fine Grain r2 · D4 scheduling and planning

Producer: `opus-r2` (round 2, refined). Base: `variations/d4-scheduling/opus-r1/` (Fine Grain). Donor: `variations/d4-scheduling/fable-r1/` (Daybook). Direction: the merged one in `critique/r1-d4-build-spec.md`.

Open `index.html` for the gallery (`?theme=light|dark`, `&palette=slate|sage`, `&reduce=1`), or one screen with `?screen=<id>` (`&narrow=1` for 760×560). `render.mjs` produces every PNG in `renders/`.

## 1. Concept

**Fine Grain**: the thing you hold is the thing that lands, and the grid tells the truth about what each store can do. Round 2 adds no new concept. It brings Fine Grain to the merged direction, answers the three riskiest decisions by drawing both answers side by side, fixes the named round 1 defects, and covers the two gaps the critique named (760×560 and a forced-colours render that is rendered, not only written).

The nine Daybook items are in, each where the build spec puts it:

| # | Daybook item | Where it is drawn |
| --- | --- | --- |
| 1 | Amber “Overlaps 30 m · allowed” while dragging | `social-week`, `decision-drag`, `states` (Overlap target) |
| 2 | Month landing slot that says what is kept | `month-landing` (“keeps 11:00 a.m.”, full sentence in the footer) |
| 3 | Compact Schedule popover, numbered free slots, on-grid preview | `schedule`, `schedule-narrow` |
| 4 | One-field Work composer, Target preselected | `work-week`, `work-week-narrow` |
| 5 | Named board gap and spring-loaded rails, no bottom HUD | `board` (gap), `board-narrow` (spring-loading rail), `states` |
| 6 | Detail as a sheet that never squeezes the board, holding the inline date editor | `detail`, `detail-narrow` |
| 7 | Visible Undo label | toolbar of every calendar screen; split button in Work (`unconfirmed`) |
| 8 | Hatch plus the word for unconfirmed; “It may or may not have moved… Nothing was resent” | `unconfirmed`, `states`, forced-colours sheet |
| 9 | Pick-up mode where Shift changes the length in one save; “not saved yet” | `keyboard` |

Also from item 9 of the merge list: the 1px hue edge (every block), the midnight marker (styled, `.midnight`, with the refused label in `states`), and “fits · 15 m before the next block” (the Landing state in `states`; it belongs to Plan · Day, which stays NOW·2).

## 2. Decisions rendered both ways

Each is one screen with the two answers side by side, same data, same moment.

### (a) In-grid drag: snapped block against free ghost with landing slot (`decision-drag`)

- **A, default.** The block itself is carried and snaps; one inverted label (time first, day when it changed, overlap line in amber), two gutter pins, quarter-hour lines only one hour either side.
- **B.** The ghost follows the pointer exactly; a dashed landing slot snaps beneath it and carries the **one** time read-out (reduced from Daybook's three read-outs and week-wide line, as the brief asks). No pins.
- What the render shows: with columns at the real 113 px, B puts two objects in one column and the ghost covers part of its own slot and the neighbour it overlaps. A shows the result where the hand is.
- Recommendation unchanged: **A inside the time grid; B across surfaces** (tray → grid, Month chips, board cards), where the source surface cannot host the block. `month-landing` and `board` show B in that role.

### (b) Social's view control (`decision-view`)

- **A, default.** One radio group, Month · Week · Day · Agenda, as segments with one sliding thumb when the toolbar container is at least 1100 px; the same four options in a checked menu (with M W D A hints) below that.
- **B, as written.** Month · Week · Day segments plus a separate Agenda toggle. In menu form: three radio items, a separator and a “Show as agenda list” checkbox.
- B's best honest reading (drawn): the toggle turns the chosen period into a list, so “Week” stays checked while the screen is a list. That is six states for one question, and Social would differ from Work, whose Agenda is a view.
- Recommendation: **A** (needs the owner's yes; it reverses “Social offers Month, Week and Day”).

### (c) Drop settle (`decision-settle`, and the live motion lab in the gallery)

- **A, default.** 240 ms, `--hq-duration-slow` + `--hq-ease-spring` (peak 3%). No new token.
- **B.** 420 ms with about 9% overshoot (Daybook's curve). Shown as a **demo-only** keyframe in the lab; it would need a new duration and curve in `hq-tokens.*`.
- Both loops run live in `index.html`. The static render carries a curve plot (both curves, the other faint) and a nine-frame filmstrip at 0–420 ms, so the difference survives a PNG: B is still moving at 280 ms.
- Recommendation: **A**, on one calendar-local property (`--hq-calendar-settle`) so it can change in one place.

## 3. Round 1 defects fixed

| ID | Defect | Fix | Where to check |
| --- | --- | --- | --- |
| O1 | Quarter-hour lines filled the whole column/pane | Lines only from one hour above to one hour below the carried block, faded at both ends; none at rest | `social-week-dark`, `keyboard-light`, `decision-drag` |
| O2 | Dark tints muddy; hue only in the bar | 1px edge in the hue at 30% on every block, 18% fill in dark, meta at 75% text + 25% muted | `social-week-dark`, `social-week-dark-slate`, `unconfirmed-dark` |
| O3 | Detail panel overlaid the board and clipped Next | Sheet over the trailing edge below the board bar; columns keep their width; the open card stays visible beside it | `detail-light`, `detail-dark` |
| O4 | Mock-up shell was not today's shell | Every app screen is drawn on today's chrome: 40 px title bar with project, scope and breadcrumb, Sources, Search HQ, appearance control; 64 px rail; the domain status row (“Work · Sample data · not set up · Set up”); Social's 216 px nav with the brand selector; Work's 184 px nav with today's items, counts and digit keys; Work's capture and filter row | all app screens |
| O5 | No overlap cue while dragging | Amber label line “Overlaps 30 m · allowed” and amber block edge; footer repeats it | `social-week`, `decision-drag` |
| O6 | Keys collided with existing ones | Rebuilt against the real bindings (section 7). `N` stays Capture/New draft, `M` stays the board's move menu, PageUp/PageDown stay period | `keyboard`, section 7 |
| O7 | 15-minute blocks cramped | 11/12 px semibold title that owns the whole 12 px row, no time, no glyph; a hover/focus **peek** grows the one block to 34 px over its neighbours with no reflow; the accessible name carries everything | `states` (15 m tiny, 15 m peek), `social-week` (“Opening hours reminder”, “Market stall map”) |
| O8 | Board HUD far from the pointer | Removed. The gap names itself: “Active · position 2 of 3” | `board` |
| O9 | Only six statuses | All seven at 1440: Inbox, Considering, Next, Active open; On hold, Done, Dropped as 44 px rails (collapsed from the right) | `board-light`, `board-dark-sage` |
| O10 | Timeline marker shapes remapped | Today's shapes kept (diamond deadline, square event, dot target, bar span, dashed coarse) with text labels and the soft coarse bar | `states` (Timeline markers) |
| O11 | “linked from Social” on a Work block | Gone; no cross-domain labels anywhere | — |
| O12 | Unsupported recurrence was a footnote | Its own screen: Repeat row disabled and focusable, with the spec's sentence, and a note of what changes when a service advertises the capability. No repeat marks on any ordinary screen | `recurrence-unsupported`; same row in the Work detail editor |
| O13 | Quick create preselected Event; two pill rows | One field, four date-kind chips with Target preselected, “Lands in Inbox · nothing starts” | `work-week` |
| O14 | New motion tokens | Only existing `--hq-duration-*` and `--hq-ease-*`; the 600 ms spring-load wait is a timer constant, not an animation token; the 420 ms curve exists only as the labelled comparison loop | motion spec, CSS header |
| O15 | “13h shown” and Fill presented a window as capacity | Not drawn; Plan · Day stays NOW·2 and only its “fits · 15 m before the next block” hint appears | `states` |
| O16 | Stale panel took over the tray column | Popover anchored to the saved block at 1440; at 760 a trailing sheet with the grid scrolled so both positions stay visible | `stale`, `stale-narrow` |
| O17 | Week start not discussed; no 760×560 or forced colours | Section 6 states each domain's first day; six screens at 760×560 light and dark; forced colours rendered | `*-narrow-*`, `forced-colours-*` |

## 4. What changes against today, and why

Baseline evidence is in `baseline/shots/` (numbers below) and `baseline/summary.md`.

- **Week readability (issue 2; shots 067, 085).** Today Work's week shows one-line stubs and Social truncates titles. The title now owns the row at every height (15, 30, 45, 60, 90 min drawn at 113 px), the start time is dropped first under 72 px, and no glyph sits on the title row. The day is added to the accessible name (issue 9).
- **Overlap (issue 9; shot 070).** Side-by-side columns stay (no cascade). At rest the accessible name and tooltip add “Overlaps 30 m”; when two drafts share a channel, a small warning triangle sits in the glyph slot (`social-week`, Fri). During a carry the label turns amber.
- **View control (issue 6; shots 064, 067, 071, 072).** Social gets the same four-way control as Work (decision b).
- **Layout stability (issue 11; shots 064, 065, 084).** The save state has a fixed 132 px slot in the toolbar; the “Nothing planned this week” banner and Work's wrapping “Saved” chip are gone; the conflict and unconfirmed sentences live in the footer line, not a bar above the grid.
- **Grid height.** `max-height: min(64vh, 680px)` goes; the rows region fills to the footer. At 1440×900 on today's shell Social shows 8 a.m.–9 p.m. and Work 8 a.m.–8:20 p.m. with the tray open (true heights, with the status row and Work's filter row included).
- **Help paragraph → footer line.** The paragraph above the grid is replaced by a 28 px footer: three hints and “All shortcuts ?” at rest; what release will do during a gesture; “Times in <zone>” on the right.
- **Board (issue 14; shot 081).** All seven statuses reachable without a sideways scroll at 1440; the detail never squeezes or clips the board.
- **Work at 760×560 (issue 19; shot 122).** Work's nav collapses to icons like Social's already does (shot 012), giving the calendar 610 px instead of about 220 px.

## 5. Flows, step by step

1. **Move inside the grid (pointer).** Press a block; past 5 px it lifts (scale 1.02, shadow layer fades in); the origin stays as a dashed outline. The block is drawn in the column under the pointer at the snapped 15-minute time; the inverted label reads “Wed 2 · 2:45 – 3:45 p.m. · 1 h”; pins mark start and end in the gutter (hour labels within 20 minutes hide); quarter lines appear one hour either side. Overlap: label turns amber with “Overlaps 30 m · allowed”. Refusal: block turns the refused state, label states the rule (“Can't end after midnight · this would end 12:30 a.m.”). Release: one version-guarded save, settle, `.hq-flash`, Undo label updates. Esc/blur: back to origin, “Move cancelled. Nothing was saved.”
2. **Create by dragging empty time (Work).** Press: a 30-minute landing block. Drag: grows in 15-minute steps. Release: the one-field composer opens beside it on the side with more room (a bottom sheet at 760 px). Type, `Enter`: one `store.create` with the timed date and Target. `Esc` removes the landing block and writes nothing. **Social:** release opens the draft editor prefilled (decision 10); nothing exists until the draft is saved.
3. **Schedule from the tray.** Hover or `S` on a tray item → popover anchored to the item, placed so it does not cover the preview column. Date, Start (15-minute steps), Length chips (30 m default). The grid shows the landing preview at once. Overlap note in words; “Next free · this calendar only” with keys 1–3 and “free for 30 m”, never “available”. “Date only” saves the day without a time. One save on `Enter`; focus returns to the item or its new block. At 760 px the popover is a trailing sheet and the grid scrolls so the preview column sits left of it.
4. **Month drag.** The chip lifts as a copy that follows the pointer (B across surfaces); the target cell highlights; a dashed slot opens at the chip's sorted position and says “keeps 11:00 a.m.”; the footer says the whole sentence (“Moving “Behind the counter” to Tue 8 Dec · keeps its time, 11:00 a.m.”). A date-only chip's slot would say “Tue 8 Dec”.
5. **Keyboard pick-up (Work and Social).** Focus a block, `Space`: picked up. ↑↓ move 15 minutes, ←→ a day, **Shift+↑↓ changes the end in the same pick-up**. Footer: “2:00 → 2:30 p.m. · 1 h 30 m → 1 h 45 m · not saved yet · Enter drops · Esc cancels”. `Enter` = one save (needs the optional `onCommitInterval`). Alt+arrows stay as the immediate nudge.
6. **Stale version.** Save refused because the item changed: nothing is resent. The saved block shows where the service has it (solid danger edge, `!`, “Changed elsewhere”); “Your move” stays as a dashed outline joined by a dashed connector. Save slot: “Conflict · 1”. Footer: ““Quilt binding” changed while you were moving it · Review”. Resolver anchored to the saved block (popover at 1440; trailing sheet at 760): Saved now / Your move, **Keep saved focused**, Apply my move (one new save against the current version), Open. No revision numbers. No bar above the grid.
7. **Unconfirmed, then Undo.** Block: hatch + dashed warning edge + `?` + “Unconfirmed · locked”; not draggable. One toast: “Save not confirmed: “Repaint the garden shed”. It may or may not have moved to 1:30 p.m. Nothing was resent.” with Check. Save slot “1 unconfirmed”. Work's split Undo: the main button is disabled while its change is unconfirmed; the history (newest first, up to 40) shows that row disabled with “Check the unconfirmed move first”, other rows still undoable. Social keeps one Undo button for its single inverse.
8. **Board drag.** The whole card lifts (3° tilt, none under reduced motion); the origin stays as a dashed placeholder; the target column gets a 1.5 px accent ring; the gap opens at the drop index and names itself “Active · position 2 of 3”. Holding over a rail fills a bar along its foot for 600 ms, then opens the column; a drop before that lands at the top.
9. **Detail edit.** Enter on a card opens the sheet over the trailing edge below the board bar; the board does not reflow. A date row expands in place: Day, Time start–end, Length chips, All day (“Clears the time; keeps the day”), Zone (read-only), Repeat (disabled with the reason), “Show in Calendar”. Saves once when focus leaves the row; `Esc` restores.
10. **Recurrence, unsupported.** The Repeat row is disabled but focusable, so its reason is read. The note says what changes when a service advertises the capability (proposed `hq-editorial-recurrence-v1` / `hq-planning-recurrence-v1`) and that nothing is drawn as repeating until then.

Expected-but-missing behaviours this adds: overlap cue during the carry; both-edge resize with “Starts …/Ends …” read-outs; drag-to-create; pick-up mode with a single save for move + length; landing preview for scheduling; numbered free slots; Month “keeps the time” answer; named board gap; spring-loaded rails; visible Undo label; edge auto-scroll (56 px zone, speed rising with proximity); a peek for 15-minute blocks.

## 6. Week start in each domain

| Domain | First day shown | Source | Why |
| --- | --- | --- | --- |
| Social | **Monday** | Fixed in `modules/social/content/Calendar.tsx` (the month grid's `dayKeyTarget` uses the week's first and last day; today's Week is Mon 30 Nov – Sun 6 Dec, shot 067) | Kept as is: Social has no setting, and changing it is shell work (decision 12). |
| Work | **Sunday in example mode** | Planner settings `week_start` (`modules/work/core/types.ts`, `DEFAULT_SETTINGS.week_start = 'sun'`), used by `calendarDays` in `modules/work/views/time-grid.ts` | Kept as is: it already follows the user's Planner setting; Monday is one setting away. |

The two differ in example mode (baseline issue 7). The fix is the shared shell-owned preference in decision 12, which this direction does not build. Both toolbars always show the range (“30 Nov – 6 Dec 2026”, “29 Nov – 5 Dec 2026”), so the difference is visible rather than silent.

## 7. Key bindings against the existing ones

Existing bindings, read from source at this base:

- `modules/work/board/KeyboardHint.tsx` (board): Alt+←/→ change status; Alt+↑/↓ reorder; `M` move menu; `Enter` open; arrows move focus between cards; `Esc` cancels a drag. Same `M` in `modules/work/board/moves.ts`, `views/ByDate.tsx`, `views/Timeline.tsx` (Alt+↑/↓ changes lane there).
- `modules/work/nav/keys.ts`: plain `1`–`7` open Work views (Glance 1, Board 2, List 3, Calendar 4, Timeline 5, Review 6, Archive 7) when not typing, unmodified, not repeated and not in a modal.
- Work Calendar (`modules/work/views/Calendar.tsx`): `Esc` cancels a drag; PageUp/PageDown step the period (no Alt, not typing); `Enter`/`Space` on a month day header opens the day; `Enter` confirms the picker.
- Kit `packages/hq-ui/src/calendar/TimeGrid.tsx`: `Esc` cancels a gesture; Alt+↑/↓ move 15 minutes; Alt+←/→ move a day; Alt+Shift+↑/↓ resize the end (each press saves).
- Social Calendar: arrows, Home, End move focus between days in Month; `Enter`/`Space` opens a day.
- Capture and create: `N` = Capture in Work (`capture/DraftsPanel.tsx`) and New draft in Social (`nav/SocialDomain.tsx`). Ctrl/⌘+Z = Undo in Work (`views/PlanningViews.tsx`, `nav/undo.ts`). Ctrl/⌘+S saves in Social's draft editor. `P` acts in Plan week (`views/PlanWeek.tsx`).

Proposed calendar bindings (shown in the `keyboard` screen's sheet):

| Keys | Action | Saves | Against existing |
| --- | --- | --- | --- |
| Arrows | Move focus between blocks by time, then by day; with no block focused, move a slot cursor in 30-minute steps | — | New in the time grid; same meaning as the board's arrows and Social Month's arrows |
| `Space` on a block | Pick up | — | New. `Space` on a Month header still opens the day (different target) |
| ↑ ↓ / ← → while picked up | 15 minutes / a day | — | New; only inside pick-up |
| Shift+↑ ↓ while picked up | Change the end, same pick-up | — | New; mirrors Alt+Shift resize |
| `Enter` or `Space` while picked up | Drop | **One** | New |
| `Esc` | Put back / cancel | None | Kept (kit, Work Calendar, board) |
| Alt+arrows | Immediate nudge | One per press | Kept (kit) |
| Alt+Shift+↑ ↓ | Immediate end resize | One per press | Kept (kit) |
| `Enter` on a block / on a focused slot | Open / create at that slot (30 m) | On confirm | Matches the board's `Enter` = open |
| `S` | Schedule popover for the focused block or tray item | On confirm | New; no existing `S` binding outside Ctrl/⌘+S in the draft editor (modifier, never collides) |
| `N` | Capture (Work) or New draft (Social); with a slot focused, carries that time | On confirm | **Kept**, extended. Not reused for “new block” |
| `T` | Today | — | New; no existing `T` |
| PageUp / PageDown | Previous / next period | — | Kept in Work; added to Social |
| `M` `W` `D` `A` | Month, Week, Day, Agenda | — | New, calendar only. `M` stays the move menu on the board, By date and Timeline; the two never share a view (decision 5) |
| `1`–`7` | Work views | — | Kept (`keys.ts`); calendar adds no digit keys |
| Ctrl/⌘+Z | Undo the latest change | One | Kept in Work; **new in Social** on the Calendar page only, never while typing (decision 8) |
| `/` | Focus the tray filter | — | New; no existing `/` |
| `?` | Open the shortcut sheet | — | Matches the board's “Keyboard ?” control |

Not added: `[`, `]`, `\`, `J`, `K`, `Backspace`, single-letter keys while a modifier is held or a text field has focus.

## 8. Component and state specs

All in `states-*` at the real 113 px week column and 48 px hour.

- **Block.** 3 px leading bar in the hue; fill = hue in `--hq-surface-raised` at 13% (light) / 18% (dark); 1 px edge at 30%; 5 px radius; title 12/15 semibold; meta 11/14. State glyph slot 14 px top-right with the title padded clear of it.
- **Density.** Tiny (15 m): title only at 11/12. Compact (30 m): title only under 160 px, title + start time on one row from 160 px (Day view). 45 m: title + start–end. 60 m: two lines + time. 90 m+: three lines (four from 120) + time + subtitle. Under 72 px wide the time drops first (container query).
- **States.** Rest, Hover (edge 60%, both handles), Focus (2 px focus ring), Selected (20% fill, 1.5 px accent), Moving (scale 1.02, shadow layer, label), Origin (dashed, 45%), Landing (1.5 px dashed accent, accent-soft fill, range as label), Overlap target (amber), Saving (spinner, no drag), Unconfirmed (hatch + dashed warning + `?` + word), Changed elsewhere (1.5 px solid danger + `!` + word), Your move (dashed neutral, no fill), Refused (dashed danger + reason), Estimated (dotted lower edge), Past (6%/10% tint, muted title), Paused (65%).
- **Hatch is reserved for “unconfirmed”.** Daybook used hatch for both the scheduling preview and the unconfirmed state; here the preview is the dashed-accent landing style, so the two never look alike.
- **Tray item.** Hue bar, two-line title, one chip row; Schedule button on hover/focus; origin while dragging; the whole tray is a drop zone with the dashed strip “Drop here to clear its date”.
- **Board.** Columns 244 px open, 44 px rails (status dot, count, vertical name). The build spec says 248 px; at 1440 on today's shell the content box is 1147 px, and 4 × 248 + 3 rails + gaps needs 1160, so 244 is what fits without a sideways scroll. Gap card-height, accent-soft with dashed accent edge, label centred.
- **Narrow window rule (760×560).** Secondary nav as icons (Social's existing narrow nav; Work adopts it). Toolbar wraps to exactly two rows: period · title · save state; promise · Undo · view menu · tray toggle with count. The tray starts collapsed. **Week keeps seven columns at a minimum of 104 px** with the gutter fixed and the rows region scrolling sideways (a fade marks the edge), so titles still own their row; Work keeps Agenda as its narrow default but Week is drawn because it is reachable. Popovers become sheets: the composer a bottom sheet, the Schedule popover and the resolver trailing sheets, with the grid scrolled so the preview or both conflict positions stay left of the sheet. The detail is full-height. The board shows one open column and rails; spring-loading opens the rail you hold over.

## 9. Motion

Existing tokens only (`hq-tokens.css` lines 131–139). Reduced motion (`prefers-reduced-motion` or `data-hq-motion="reduce"`) collapses every token to 0 ms; the right column says what must still be visible.

| Trigger | Property | Duration | Easing | Distance | Reduced motion |
| --- | --- | --- | --- | --- | --- |
| Lift (block, chip, card) | `transform` scale; shadow layer `opacity` | `--hq-duration-instant` (60) | `--hq-ease-standard` | 1 → 1.02 | No scale; shadow at once |
| Carry snap step (pointer) | `transform` | `--hq-duration-instant` | `--hq-ease-standard` | 12 px / one column | Instant |
| Carry step from key repeat | — | none | — | 12 px | Same |
| Resize / create rubber band | `height` on the one block | none | — | 12 px | Same |
| 15 m hover peek | `height` on the one block | none | — | 12 → 34 px | Same |
| Handles reveal | `opacity` | `--hq-duration-fast` (90) | `--hq-ease-standard` | — | Instant |
| Landing block or slot appears | `opacity` | `--hq-duration-fast` | `--hq-ease-enter` | — | Instant |
| Drop settle (decision c default) | `transform` to 1; shadow layer `opacity` to 0 | `--hq-calendar-settle` = `--hq-duration-slow` (240) | `--hq-ease-spring` | under 24 px | No travel; flash |
| Landed | `.hq-flash` | 1200 ms (existing class) | existing | colour only | Plays |
| Cancel / refused return | `transform` to origin | `--hq-duration-base` (160) | `--hq-ease-standard` | to origin | Instant; announced |
| Composer, Schedule, resolver open | scale + `opacity` (`.hq-enter-scale`) | `--hq-duration-slow` | `--hq-ease-spring` | 0.96 → 1 | Instant |
| Popover close | `opacity` | `--hq-duration-fast` | `--hq-ease-exit` | — | Instant |
| Sheet in / out (detail, narrow popovers) | `transform` + `opacity` | `--hq-duration-slow` / `--hq-duration-base` | `--hq-ease-enter` / `--hq-ease-exit` | `--hq-motion-distance-lg` | Instant |
| Board gap opens / closes | neighbours' `transform` | `--hq-duration-base` | `--hq-ease-standard` | card height | Instant |
| Board card settle | existing `settleGhost` | `--hq-duration-slow` | `--hq-ease-spring` | to the gap | No travel; flash |
| Rail spring-load wait | bar `transform` scaleX | 600 ms timer (code constant, not a token) | linear | rail width | Bar steps 0 → 100% |
| Column collapse / expand | grid track | `--hq-duration-slow` | `--hq-ease-standard` | 244 ↔ 44 px | Instant |
| View switch | body `opacity`; thumb `transform` | `--hq-duration-base` | `--hq-ease-standard` | thumb width | Instant; focus the title |
| Previous / next period | body `transform` + `opacity` | `--hq-duration-fast` out, `--hq-duration-slow` in | `--hq-ease-exit` / `--hq-ease-enter` | `--hq-motion-distance-lg` | Instant |

Rules: the save is sent on release and nothing waits for an animation; unknown, refusal and conflict states appear with no entrance; no stagger and no shake; `will-change` only on the dragged element; shadows fade on a separate layer, never animated `box-shadow`. The 420 ms loop in the lab is a labelled `DEMO ONLY` keyframe.

## 10. Accessibility

- **Contrast (computed from the token and hue values; WCAG relative luminance).** Block title on its tint: at least 11.2:1 in light and 7.9:1 in default dark across all eight Social channel hues and four Work date-kind hues. Meta: at least 4.9:1 in light (`--hq-text-muted`); in dark, plain muted would give 5.1:1, the 75/25 mix gives at least 7.2:1. Moving label 14.4:1 (light); amber label 6.2:1 (light, white on `--hq-warning`) and 7.9:1 (dark, raised surface on `--hq-warning`); refused label 6.0:1 / 5.2:1. Landing text on accent-soft 5.7:1 (light) / 6.7:1 (dark); amber text on warning-soft 5.4:1 / 6.0:1. Not yet checked: the Slate, Harbor and Sage palettes numerically (Slate and Sage are rendered); the contrast test should add every pair.
- **Non-text.** The 1 px hue edge is about 1.5–2.3:1 against the surface: it separates blocks visually, it is not what identifies them. The 3 px bar, the title and the state glyph do that. Every state also has a distinct outline style and a word.
- **Focus.** One tab stop per composite (grid, tray, board column) with roving focus. Focus ring separate from selection. Popovers return focus to their trigger; the resolver opens on Keep saved; focus stays on the moved block after drop, Undo or cancel. The disabled Repeat row is focusable so its reason is read.
- **Keyboard.** Every drag has a key path (section 7) and a non-drag path (Schedule popover, board move menu, detail date row).
- **Screen readers.** Block name: title, weekday and date, start–end, subtitle, state (“Unconfirmed”, “Changed elsewhere”, “Overlaps 30 m”). Footer text mirrored to the live region: polite for steps (latest only), drops, cancels, Undo; assertive for refusal, unconfirmed and conflict. Gap: “Active, position 2 of 3”.
- **Reduced motion.** Tokens collapse; the settle has no travel; the flash still confirms; tilt is removed; the spring bar steps.
- **Forced colours, rendered.** `forced-colours-light.png`, `forced-colours-dark.png` and `forced-colours-narrow-dark.png` were produced by `render.mjs`, which drives one headless Chromium over the DevTools protocol and calls `Emulation.setEmulatedMedia` with `forced-colors: active` (and `prefers-color-scheme` light or dark) before capture. This applies Blink's forced palette to the page, not only the media query: fills become `Canvas`, text `CanvasText`, gradients and shadows drop out (checked first on a test page whose coloured box and hatch disappeared). The CSS lets the system palette work and opts out only where a fill carries meaning: the 3 px bar, the state glyph, the moving label and pins (`Canvas` on `CanvasText`), the now line and drop targets (`Highlight`), hour lines (`GrayText`). States become borders: dashed for origin, landing, unconfirmed, refused and your move (hatch dropped); double for changed elsewhere; 2 px solid for moving; `Highlight` outline for focus and selection; the board gap and active drop zone in dashed `Highlight`. The sheet covers every block state, the moving label, gutter pins, a drop-target column, the landing slot, the board gap, a spring-loading rail and the tray.
- **Text at 200%.** The footer line may wrap; nothing else in the grid frame clips (not rendered here).

## 11. Implementation notes

- **Kit (`packages/hq-ui/src/calendar/`).** Optional `TimeGrid` props from the build spec section 7 (`onCommitInterval`, `onCreate`/`creating`, `checkTarget`, `dropPreview`, `attempts`, `footer`, `initialScrollMinute`, `onGesture`); optional `tone`, `state`, `selected` on `CalendarGridEvent`. `calendar.css` gets the `--hq-calendar-*` properties listed below, the block anatomy, the quarter-line band, the pins and label, the 15-minute peek, and the `forced-colors` block (none exists today). Geometry stays in CSSOM (`useCssVars`); the mock-ups use `style` attributes only for positions.
- **Social (`modules/social/content/Calendar.tsx`, `actions.ts`).** View control → one radio group; footer prop; `checkTarget` wrapping `checkSlot` and `SLOT_MESSAGES`; one-read resolver; Ctrl/⌘+Z for the single inverse; create opens the editor prefilled.
- **Work (`modules/work/views/Calendar.tsx`, `TimeGrid.tsx`, `moves.ts`; `board/`; `nav/`).** Composer on `onCreate`; Schedule popover on the tray; resolver from `state.conflicts` (`dismissConflict` / new patch on `current.revision`); split Undo over `undo[]` / `undoEntry(id)`; board gap label and rail spring-load in `useBoardDrag.ts` / `BoardColumn.tsx`; tilt clamp to ±3°; detail as a trailing sheet; narrow icon nav in `nav/`.
- **Tokens.** None added to `hq-tokens.*`. Calendar-local: `--hq-calendar-hour`, `--hq-calendar-gutter`, `--hq-calendar-half-line`, `--hq-calendar-quarter-line`, `--hq-calendar-target-wash`, `--hq-calendar-fill`, `--hq-calendar-meta`, `--hq-calendar-hatch`, `--hq-calendar-settle`.
- **Stays.** 48 px hour, 15-minute snap, 30-minute default, version guard, one save per gesture, Social's single inverse, Work's 40-entry stack, the HTML5 drag mechanism for tray/Month/Timeline (shared drag layer is excluded), timeline marker shapes.
- **Files here.** `index.html` (gallery), `fine-grain-r2.js` (screens), `fine-grain-r2.css`, `hq-tokens.css` and `motion.css` (copied unchanged from `packages/hq-ui`), `render.mjs` (renders), `renders/*.png`.

## 12. Risks

- The 15-minute peek grows a block over its neighbours; if it opens on hover with no delay, sweeping the pointer across a dense column will flicker. It needs a short hover intent (or focus only), which this mock-up does not show.
- Week at 104 px minimum and seven columns at 760 px means horizontal scrolling in the rows region; a user may not discover Sat/Sun without the fade. A three-day window would avoid it but is a new rule the spec does not have.
- Work's icon-only nav at 760 px is a change to `modules/work/nav/` that loses the visible digit hints at that width.
- At 1440 the Work toolbar has about 40 px of slack with the Undo label showing; a longer translated promise chip would force the Undo label to its tooltip form sooner than the 1100 px rule says.
- The Social resolver depends on one workspace read; if that read is slow, the resolver opens with only Keep saved and Open (as specified), which may feel like a dead end.

## 13. Honest critique of this direction

- **The decision boards are static.** Only (c) has motion; (a) is two frozen moments, and the real argument for B is hand feel, which a PNG cannot show. The owner should try (a) in `tools/dev-preview` before deciding.
- **The Month slot label is short.** At a 120 px Month cell the full “Tue 8 Dec · keeps 11:00 a.m.” does not fit, so the slot says “keeps 11:00 a.m.” and the footer carries the sentence. That splits one answer across two places.
- **Narrow stale and Schedule sheets cover the save slot and Undo** in the toolbar while they are open. The build spec says the detail sheet should start below the toolbar; I did that at 1440 but not for the narrow sheets.
- **Board columns are 244 px, not 248 px**, to keep seven statuses visible at 1440 on today's shell; the build spec should either accept 244 or accept a sideways scroll.
- **Plan · Day is not drawn** (it is NOW·2); only its “fits” hint appears in the state sheet.
- **Contrast for Slate, Harbor and Sage was not computed**, only rendered (Slate on `social-week`, Sage on `board`).
- **Forced colours used Chromium's emulated palette on Linux**, not a Windows contrast theme; colour choices for `GrayText` and `Highlight` will differ per theme.
