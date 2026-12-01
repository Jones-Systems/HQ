# Fine Grain: D4 scheduling and planning (opus-r1, refined evolution)

Open `index.html` for the gallery. Each screen also opens on its own with `index.html?screen=<id>&theme=light|dark`. Dark screens default to Warm Graphite; add `&palette=slate|harbor|sage` to switch. `&motion=1` replays the entrance motion and `&reduce=1` forces reduced motion. The 26 PNGs in `renders/` are 1440x900 captures of the 13 screens in light and dark.

## 1. Concept

**Fine Grain** keeps HQ's look: quiet surfaces, one restrained accent, filled selection, compact type and the existing `--hq-*` roles. It retunes Social's calendar and Work's planning views around one idea. **Every plan is a precise object on a 15-minute grain, and every gesture tells you exactly what will be saved before you let go.**

The two domains already share `packages/hq-ui/src/calendar` (`TimeGrid`, `layoutCalendarEvents`, 48px per hour, a 15-minute snap). Fine Grain turns that shared kit into one visual grammar:

- **One block anatomy.** Each block has a 3px hue bar, a hue-tinted fill, a title and then the time. The hue is the channel in Social (`--sx-*`) and the date kind in Work (`--work-dk-*`). State is carried by the edge style plus words, never by hue: dashed means origin or new, amber dashed means unconfirmed, red dashed means refused, and a ring means selected or focused.
- **The live truth line.** During any gesture, three things show the result that will be saved: an inverted time label above the block, start and end pins in the time gutter, and the pane footer turning into an instruction line.
- **One save per gesture, then a receipt.** Each gesture ends in a toast, a toolbar Undo that outlasts the toast, and the standing line "Planning only · nothing posts / nothing starts".
- **Show both truths.** When a save is stale, unconfirmed or refused, both positions stay on the grid and the user decides. Nothing is retried, resent or kept locally behind their back.

## 2. What changes versus today, and why

Today's references: `baseline/shots/002-social-landing-first-launch-light-1440x900.png`, `003-work-landing-…-light`, `008-work-landing-…-dark`; `docs/ui-map/social-calendar.md`; `docs/ui-map/work.md`; and the source files named below.

| Today | Fine Grain | Why |
|---|---|---|
| The time grid lives in a fixed `max-height: min(64vh, 680px)` scroll box with an 88px gutter (`packages/hq-ui/src/calendar/calendar.css`). | The grid fills the pane down to a slim instruction footer. A 56px gutter puts each label on its hour line, with half-hour hairlines. | More of the day is visible at 1440x900, and the grid reads as the main surface instead of a widget. |
| Week blocks are uniform cards. Density is tiny (≤15m), compact (<45m) or full, and long titles break mid-word. | Same thresholds, plus a line clamp that follows duration (1–4 lines). Narrow overlapping blocks drop the time first and then the meta. 15-minute blocks show the title only. | The title is what you scan. Time comes from the grid position. |
| Drag shows the block moving. A revision check on drop announces "This event changed while dragging" (`TimeGrid.tsx`). | The lifted block gets a shadow and a 1.02 scale. The origin stays as a dashed outline. The target day washes and shows 15-minute lines. An inverted label shows day, start–end and length. The gutter pins start and end. | You see exactly what will be saved before letting go, which is the core craft of a premium calendar. |
| Resize works from the bottom edge only. | Resize works from both edges, and the handles appear on hover or focus. | A top-edge resize is expected. The data supports it (`start`/`end`), so the change is in the UI and the geometry helper. |
| Keyboard: Alt+arrows moves by 15 minutes or a day and **saves on every step**. Alt+Shift+↑/↓ resizes the end. | Those keys stay. New: arrows move focus between plans and slots, **Space picks up**, arrows move the ghost, Enter drops with **one** save and Esc cancels. Enter or N on an empty slot creates a 30-minute block. S schedules the focused item. | Stepping a block across a day by keyboard should not create a dozen versions and a dozen undo entries. |
| Social has an Agenda toggle plus a Month→Week→Day cycle. Work has a view menu. | Both get one checked view menu (Month, Week, Day, Agenda) with M/W/D/A keys. Adding Agenda to Social's menu is marked as an owner call. | One grammar across domains. The spec lists Social as Month/Week/Day only, so this is flagged rather than assumed. |
| Social's tray is "No date yet". Work's tray groups are "This week's focus / Next / Inbox". | Both trays get a filter field (`/`), a hover Schedule button, and a tray-wide drop zone ("Drop a draft here to clear its date"). A chip turns into a 30-minute block when it crosses into the grid. | Assigning a time should be possible by drag, by keyboard and by typing. |
| Social Undo keeps the latest inverse only (`modules/social/content/Calendar.tsx`: `undoRef`, toast action plus toolbar). Work keeps a 40-entry `undo[]` with `undoEntry(id)` (`modules/work/core/store.ts`). | Undo always sits in one place, right of the save state. Social keeps a single Undo button whose tooltip names the change. Work gets a split button that opens the store's history, with a disabled row and its reason when an entry is unconfirmed. | The stores stay as they are. The UI simply shows what each one already does. |
| Kanban columns are flexible and the drop target is implicit. | 248px columns with the lifted card tilted −1.25°, an open gap at the drop index plus an accent insertion line, a "Next, 2 of 5" HUD, and collapsible columns that stay drop targets. Comfortable and compact density. | Gives the board the drag feel of a dedicated board app while keeping HQ's card. |
| The timeline has horizon lanes × 8 quarters with plain marks (`modules/work/views/Timeline.tsx`). | Points are shaped by kind (deadline ◆, target ○, event ●, start ▮). Coarse dates (month or quarter) are drawn as **fuzzy bars**. Dragging a row between lanes shows "Soon → Now" and an insertion line. | A deadline and a target were indistinguishable. A quarter-precision date should not look like a precise day. |

## 3. Flows improved, step by step

### 3.1 Move a draft or card by pointer (Social Week, `social-week`)
1. Press on a block. Nothing moves until the pointer passes the existing 5px threshold, which avoids accidental drags.
2. The block lifts (160ms spring, scale 1.02, lift shadow), the origin stays as a dashed outline, and the footer reads "Moving “…” · Release to plan it · Esc cancels · drop on No date yet to clear its date".
3. While dragging, the target day washes and shows 15-minute lines, the block snaps in 12px steps (70ms), the inverted label shows `Wed 2 · 2:15 – 3:00 p.m. · 45m`, and the gutter pins 2:15 and 3:00.
4. Crossing days moves the ghost between columns. At the week edge, holding for 600ms advances the week (auto-advance; uses the existing `planned_date`).
5. On drop, one versioned save runs (`saveDraft` with `version` for Social; `revision` patch for Work). It settles in 280ms with an accent wash. The toast reads "Moved … · Planning change only · nothing posted" with Undo, and the toolbar Undo lights up.
6. Esc, or a drop on a refused slot, glides the block back.

### 3.2 Create by drag or keyboard (Work Week, `work-week-create`)
1. Dragging on empty time draws a dashed block that snaps to 15 minutes. A plain click makes a 30-minute block, and so does Enter or N on a focused slot.
2. On release, a quick-create card opens beside the block, with the title focused, the parsed time with an Edit link, date-kind pills, kind pills and "Lands in Inbox · new cards always start there".
3. Enter creates the card. It goes through the existing `NewItemFields.dates` and is created in Inbox, and nothing starts. **In Social, creation only opens the composer prefilled with that date and slot**; it never creates a post or publishes anything.

### 3.3 Assign a time from the tray (`tray-assign`)
1. Hover a tray item or press S on it to open "Schedule …".
2. Type `fri 9:15am 45m`. A parsed line shows the result ("Fri 4 Dec · 9:15 – 10:00 a.m. · 45m · Event") before anything is saved.
3. You can also pick with the mini month (dots mark busy days) and the start list (busy rows name what is there), or with the length chips (15m to 2h).
4. A heads-up appears if the time overlaps another plan ("Overlaps are allowed; both stay planned"). Free-slot chips offer the next three gaps of the chosen length.
5. Schedule makes one save, and the tray item leaves its group with a morph.

### 3.4 Repeats (`recurrence`): proposed, not supported today
1. Repeats show a two-arrow mark. Hovering one outlines the whole series, and a moved repeat shows a dot.
2. Dropping a repeat opens **Only this one** (the default every time; the choice is never remembered), **This and following** or **All in series**, each with its effect spelled out. Then one save runs.
3. **Capability gating:** none of this appears unless the service advertises it. Social would need a new advertised capability, proposed as `hq-editorial-series-v1`. Work's Planner would need `hq-planning-series-v1`.
4. **Degraded state:** without the capability, the Repeat row is disabled with its reason ("Repeating plans need a newer Social service. Plan each date on its own for now; HQ never keeps a series on this device."). There are no repeat marks and no scope step, and a drag moves one dated plan exactly as today. **There is no local-only overlay.**

### 3.5 Conflicts, overlaps and refusals (`conflicts`)
- **Overlap:** blocks share the column width with a 1px cutout ring. An amber rail in the gutter marks the overlapping span. Two drafts on the same channel overlapping get a ⚠ and a side card. Overlaps are allowed and never block a save.
- **Refused while dragging:** the block turns red and dashed before release, with a label ("Can't end after midnight · this would end 12:30 a.m."). A drop there glides back and saves nothing. The rules are the existing domain ones: no midnight crossing in the stored zone, no skipped or repeated daylight-saving time, and a planning date is required.
- **Stale version:** when another window saved version 5 during your move, **both positions stay on the grid**. "Saved now" is solid, "Your move" is dashed, and a connector joins them. The panel offers **Keep saved**, **Apply my move** (one new save against version 5, never a silent overwrite) and **Open draft**. Social's existing conflict error and Work's `store.conflicts` already provide the data.

### 3.6 Undo (`undo`)
1. Success toasts last 8 seconds and pause on hover, on focus, or while the window is hidden. A hairline shows the time left.
2. After the toast goes, Ctrl+Z and the toolbar Undo still undo the newest change. Each Undo is checked against the saved version, and Work's existing "Not undone: X was changed again since" check is surfaced.
3. **After an uncertain save** ("Couldn't confirm the move of “Choir rehearsal” · Nothing was resent · the card is locked until you check"), the block is amber, dashed and marked `?`. Its history row is disabled with "Check the unconfirmed move first", and the toast offers **Check**: one read, nothing resent. This matches the existing `uncertain`/`unconfirmed` handling in both stores.
4. Work's split button opens the history (newest first, 40 kept) with per-row Undo.

### 3.7 Plan a day (`planner`)
- This adds a **Plan · Day** view next to the existing `board/week` Plan week view. A "To plan" list on the left (Overdue / Next, no time today / This week, no day / Inbox) sits beside a single-day grid. On the right are Today (planned versus the hours shown), Free time with Fill, Due soon and Done today.
- Dragging from the list, or pressing Enter, places a 30-minute block in the next free slot. Fill drops the focused item into that gap. Each is one date patch through the existing store.

### 3.8 Kanban, timeline and detail (`kanban`, `timeline`, `detail`)
- **Kanban:** the card lifts with a tilt and an `--hq-shadow-drag` shadow, the gap opens at the drop index (neighbours glide in 160ms), an accent insertion line appears and the HUD says where the card will land. The column header shows the incoming "→ 5". Columns collapse to a 44px strip that keeps its count and status dot and still accepts drops (the card is added at the top). Compact density hides the footer row. **Moving cards never starts work**, and the board bar says so.
- **Timeline:** the today band, kind-shaped points, fuzzy coarse bars, and dragging a row between horizon lanes.
- **Detail:** the date row expands inline into Day, Time start–end, length chips, an All-day toggle ("Clears the time; keeps the day"), Zone, and Repeat (disabled, "Needs planner support"). It saves when you leave the row and uses 15-minute steps. "Show in Calendar" links to the calendar.

## 4. Expected but missing behaviours added, with store support

| Behaviour | Supported by existing stores? |
|---|---|
| Top-edge resize | **Yes.** Data has start and end; needs a UI and `packages/hq-ui/src/calendar/geometry.ts` helper change. |
| Space pick-up keyboard drag with a single save | **Yes.** UI only; uses the same move call once. |
| Arrow focus across slots; Enter/N creates a 30-minute block | **Work: yes** (`NewItemFields.dates`). **Social: navigation only.** It opens the composer prefilled; no post is created. |
| Natural-language Schedule field (`fri 9:15am 45m`) | **Client only.** It parses to the existing fields and saves nothing until Schedule is pressed. |
| Free-slot suggestions and the Fill action | **Client only.** Computed from the visible entries. |
| Edge auto-advance to the next or previous week while dragging | **Yes.** It is a navigation plus the same move. |
| Tray filter, tray drop zone, chip-to-block morph | **Yes.** UI; clearing a date is an existing patch. |
| Agenda folding empty days into one line | **Yes.** UI. |
| Agenda in Social's view menu | **Owner call.** Social has an Agenda toggle today, but the spec lists Month/Week/Day only. |
| Repeating plans with this / this and following / all | **No.** Needs new advertised capabilities `hq-editorial-series-v1` (Social) and `hq-planning-series-v1` (Planner). Until then the UI degrades as in 3.4. |
| Same-channel overlap warning | **Client only.** Derived from visible drafts. |
| Stale-version side-by-side with Keep saved / Apply my move | **Yes.** Social's `saveDraft` conflict error and Work's `store.conflicts`. Apply is a new save against the newer version. |
| Work Undo history menu | **Yes.** `undo[]` (UNDO_LIMIT 40) and `undoEntry(id)`. |
| Social Undo history | **No.** Latest inverse only. Fine Grain keeps the single button rather than inventing a stack. |
| Undo disabled with a reason while unconfirmed or saving | **Yes.** Existing guards (`unconfirmed`, `uncertain`, busy). |
| Plan · Day view with Free time and Fill | **Yes.** New view over existing date patches. |
| Kanban column collapse and density | **Yes.** UI preferences (`useRemembered`). |
| Collapsed column as a drop target | **Yes.** Existing status move path. |
| Kind-shaped timeline points and fuzzy coarse bars | **Yes.** UI over `PlanningDate.kind` and `precision`. |
| Inline time editor with duration chips in Detail | **Yes.** Existing `dates` patch. |

## 5. Component and state specs

**Event block `.ev`** (Social draft or Work dated item)
- Geometry: top = start × 48px/h. Height = duration (minimum 15 minutes = 12px). Overlaps use `layoutCalendarEvents` columns with a 1px cutout ring (`--hq-event-cutout`). Radius 6px (`--hq-event-radius`), bar 3px.
- Fill: `color-mix(hue --hq-event-tint, surface-raised)`, which is 13% in light and 18% in dark. Past blocks use 6% / 10%. Meta text uses `--hq-event-meta` and past titles use `--hq-event-past-text`. Both are muted text in light and a text/muted mix in dark (see section 7).
- Density: tiny ≤15m shows the title only on one line. Compact <45m shows title then start (in week columns the start is hidden). Full shows a stacked title clamped to 1–4 lines by duration, then time and meta.
- States:
  - default
  - hover (edge handles)
  - selected (filled with an accent ring)
  - keyboard focus (2px `--hq-focus` ring with offset)
  - lifted (shadow, scale 1.02, live label)
  - origin (dashed outline)
  - create (dashed accent)
  - saving (locked, spinner glyph)
  - unconfirmed (amber dashed, `?`)
  - refused (red dashed with a reason label)
  - same-channel overlap (⚠)
  - series repeat (two-arrow mark, proposed)
  - moved repeat (dot)
  - landed (accent wash 1200ms)
- Glyph slot: top right, with 18px reserved padding so titles never run under it.

**Live time label `.tlabel`:** inverted (`--hq-time-label-bg` = text colour, `--hq-time-label-fg` = raised surface) so it is legible in every palette. It contains the day (when crossing days), start–end and a length chip. A red variant explains a refusal.

**Gutter pins `.gmark`:** a filled accent pill for the start, an outlined pill for the end and a red pill when refused. Hour labels within 20 minutes of a pin or the now tag are hidden.

**Now line:** `--hq-cal-now` (danger) shows a dot and a 2px line on today and a faint 1px line across other days. The tag shows `10:42`.

**Chips (Month, all-day lane, Agenda):** timed chips show a dot and the time. Date-only chips are a filled bar. Past chips are muted. Overdue chips use the word plus colour. Unconfirmed chips are amber dashed. A chip lifted from the tray has the lift shadow.

**Month cell:** day number, today disc, week number in the first column, focus ring and drop wash. "+N more" opens a day peek that you can drag from.

**Tray item `.titem`:** hue bar, title, channel or why chip, brand or horizon, and "New from a workbench". States are rest, hover (Schedule button appears), selected and origin.

**Schedule popover:** typed field with a parsed line, mini month, start list, length chips, date kind, Repeat (gated), an overlap note, free-slot chips and "Planning change only". Enter schedules and Esc cancels.

**Toasts:** success (8s, hairline, Undo with its shortcut), unknown (persistent, Check), refusal (persistent, ×) and conflict (persistent, Review). They stack bottom-right.

**Save state (left of Undo):** Saved · 10:41, Saving…, 1 unconfirmed, Offline · 2 queued (Work), Conflict · 1.

**Kanban card:** comfortable or compact. Lifted (tilt −1.25°, scale 1.03, drag shadow), origin (gap), selected (6% accent fill with a 1.5px accent ring). The column can be a target (accent ring and wash) or collapsed (44px strip).

**Timeline:** points — deadline ◆, target ○, event ●, start ▮ — plus fuzzy bars for coarse precision, the today band, a lane-target line and the lifted row with a "Soon → Now" chip.

## 6. Motion spec

The motion tokens come from `tokens/motion.css`. They collapse under `prefers-reduced-motion` or `data-hq-motion="reduce"`, and Fine Grain's new tokens follow the same rule.

| Trigger | Property | Duration | Easing | Distance | Reduced-motion fallback |
|---|---|---|---|---|---|
| Drag lift (block, chip, card) | transform, box-shadow | 160ms (base) | spring | scale 1.02; cards also tilt −1.25° | Shadow only; no scale or tilt |
| Drag follow | transform | 0ms (1:1) | — | pointer delta | Same |
| Snap to 15 min | top | 70ms (`--hq-duration-snap`) | `--hq-ease-snap` cubic-bezier(.3,0,0,1) | 12px per step | Instant |
| Live time label update | text | 0ms | — | — | Same |
| Drop settle | transform, shadow, then `hq-flash` wash | 280ms (`--hq-duration-settle`), then 1200ms wash | spring | scale 1.02 → 1 | Wash only (colour, no movement) |
| Cancel or refused return | transform | 160ms | standard | back to origin | Instant plus a 600ms danger outline |
| Refused drop shake | translateX | 240ms | linear keyframes | −5 / +4 / −2px | None; outline flash |
| Tray chip → block morph | width, height, radius | 160ms | spring | chip → 30-minute block | Instant shape change |
| Create rubber band | height | 70ms per snap | snap | 12px steps | Instant |
| Resize edge | height / top | 70ms per snap | snap | 12px steps, stops at limits | Instant |
| Resize handle reveal | opacity | 90ms (fast) | standard | — | Instant |
| Board gap open or close | height (neighbours glide) | 160ms | standard | card height | Instant |
| Column collapse or expand | width, label opacity | 240ms | standard | 248px ↔ 44px | Instant |
| View switch (Month → Week → Day) | scale + opacity from the chosen day | 240ms in / 90ms out | standard / exit | 0.94 → 1 from the cell | Instant swap |
| Date navigation (prev/next) | translateX + opacity | 240ms in / 90ms out | enter / exit | 16px in the travel direction | Instant |
| Popover / quick create | scale + opacity | 240ms | spring | 0.96 → 1 from the anchor | Instant |
| Toast enter / exit | translateY + opacity | 240ms / 160ms | enter / exit | 8px | Fade only (0ms under tokens) |
| Toast time-left hairline | width | 8000ms, pauses | linear | 100% → 0 | Static bar that still pauses |
| Undo revert | position glide + `hq-flash` | 240ms | standard | back to the previous slot | Wash only |
| Series hover highlight | box-shadow | 90ms | standard | — | Same (no movement) |
| Detail panel open | translateX + opacity | 240ms | enter | 16px from the end | Instant |

The motion lab in `index.html` replays each one. "Reduced motion" in the gallery header shows the fallbacks.

## 7. Accessibility

- **Contrast (measured).** I checked the worst case over all ten channel and date-kind hues, mixed into the raised surface.
  - **Light (13% tint):** title and meta are at least 4.91:1.
  - **Dark (18% tint):** titles are at least 4.95:1 in Warm Graphite, Slate, Harbor and Sage.
  - **Dark meta:** plain `--hq-text-muted` measured only 3.3–3.5:1, so the dark meta colour is 75% text + 25% muted (at least 4.63:1). Past titles are 50% text on a 10% tint (at least 5.13:1).
  - **Light past blocks:** muted text on a 6% tint is at least 5.68:1.
  - **Live time label:** inverted text and surface colours, so it has the same contrast as body text in every palette.
  - State is never carried by colour alone: dashed versus solid edges, `?`, ⚠, ✕ and words do that.
- **Focus.** Every block, chip, slot, tray item, card and column header can take focus. The focus ring is `--hq-focus` at 2px with an offset, separate from selection (a filled accent ring). Focus stays on the moved item after a drop or Undo. Popovers trap focus and return it to their anchor.
- **Keyboard.** All of section 3 is reachable by keyboard: arrows move focus, Space picks up, arrows move the ghost (Shift for an hour, ←/→ for a day), Enter drops and Esc cancels. The existing Alt+arrows nudge and Alt+Shift resize stay. S schedules, Enter/N creates, T, [ and ] go to today, previous and next, M/W/D/A switch views, Ctrl+Z undoes and `\` toggles the tray. Kanban uses the same pick-up model, with ←/→ for columns and ↑/↓ for the index.
- **Announcements.** The live label and HUD text are mirrored to the existing `onAnnounce` live region (for example "Wednesday 2 December, 2:15 to 3:00 p.m., 45 minutes. Enter to drop, Escape to cancel."). Refusals, unknowns and conflicts are announced assertively.
- **Reduced motion.** See the table. No information is carried by motion alone; the wash, outline and text carry it.
- **Forced colours.** The `forced-colors: active` block in `fine-grain.css` does the following:
  - Blocks, chips, tray items and cards get a `Canvas` fill, a `CanvasText` outline and, for blocks, a 3px `CanvasText` start bar.
  - Origin, unconfirmed, refused and attempt states keep a dashed outline, so state survives without hue.
  - Selection and focus use a 2px `Highlight` outline.
  - The live label, gutter pins and now tag invert to `Canvas` on `CanvasText`. The now line uses `Highlight`.
  - The quarter-hour overlay and the past wash are dropped.
- **Targets.** The mock shows an 18×3px grip at each edge. In production the hit area should be an 8px strip along the top and bottom of the block (blocks shorter than 30 minutes resize by keyboard or in Detail instead). Tray and agenda rows are at least 32px tall.

## 8. Implementation notes

**Shared kit (`packages/hq-ui/src/calendar/`)**
- `TimeGrid.tsx`:
  - live label and gutter pins
  - a top resize handle (`edge: 'start' | 'end'`)
  - the Space pick-up mode with one `onChange` on Enter
  - slot focus with Enter-to-create
  - target-day quarter lines
  - edge auto-advance callback
- Keep `useCssVars`; the CSP requires CSSOM custom properties.
- `geometry.ts`: start-edge resize clamps and a density helper that returns the line clamp.
- `calendar.css`: the full-height grid, the 56px gutter, block anatomy, states and the forced-colours block.

**Social (`modules/social/content/`)**
- `Calendar.tsx`:
  - a view menu with Agenda (owner call)
  - the tray filter and drop zone
  - the Schedule popover
  - the stale-version panel, built on the existing `saveDraft` conflict
  - an Undo tooltip that names the change
  - gating `hq-editorial-series-v1` through the advertised feature list, like `hq-editorial-timebox-v1`
- `calendar.css`: chips and the month peek.

**Work (`modules/work/`)**
- `views/Calendar.tsx`, `views/time-grid.ts`: quick create, the Schedule popover and free slots.
- `views/Timeline.tsx`: point shapes, fuzzy bars and lane drag.
- `views/PlanWeek.tsx`: add the Plan · Day sibling.
- `board/BoardCard.tsx`, `board/board.css`: tilt, gap, HUD, collapse and density.
- `detail/CardDetail.tsx`: the inline date editor.
- The toolbar Undo becomes a split button over `store.undo`/`undoEntry`.

**Tokens.** The proposed tokens below go into the token source (`hq-tokens.json`) and are generated into `hq-tokens.css`. Dark values follow the palette mapping in `packages/hq-ui/src/tokens/palettes.ts`. Note that palette-derived tokens such as `--hq-button-primary-*` must be mapped wherever a palette is applied to a subtree, not only at `:root`. The gallery's palette swatches needed this.

**Proposed tokens.** All are new, prefixed `--hq-*` and defined at the top of `fine-grain.css`.
- Grid:
  - `--hq-cal-hour-height` (48px; exposes `CALENDAR_HOUR_HEIGHT`)
  - `--hq-cal-gutter-width` (56px)
  - `--hq-cal-half-line`, `--hq-cal-quarter-line`
  - washes: `--hq-cal-today-wash`, `--hq-cal-weekend-wash`, `--hq-cal-past-wash`, `--hq-cal-drop-wash`
  - `--hq-cal-now`
- Blocks: `--hq-event-radius` (6px), `--hq-event-bar` (3px), `--hq-event-tint` (13% / 18% in dark), `--hq-event-tint-past` (6% / 10%), `--hq-event-meta`, `--hq-event-past-text`, `--hq-event-cutout`.
- Labels: `--hq-time-label-bg`, `--hq-time-label-fg`.
- States: `--hq-refuse-edge`, `--hq-refuse-fill`, `--hq-unconfirmed-edge`.
- Motion: `--hq-shadow-lift`, `--hq-duration-snap` (70ms), `--hq-ease-snap`, `--hq-duration-settle` (280ms), `--hq-motion-scale-lift` (1.02), `--hq-motion-tilt` (−1.25deg).
- `--hq-toast-progress`.

The Social channel (`--sx-*`) and Work date-kind, why and status (`--work-*`) hues already exist and are only restated so the gallery stands alone.

**What stays:**
- the 48px hour and the 15-minute snap
- the 30-minute default block
- the 5px drag threshold
- commit on drop
- the version and revision guards
- the no-midnight-crossing and daylight-saving rules
- Social's latest-inverse Undo and Work's 40-entry stack
- `uncertain` handling (one read, nothing resent)
- the 8s success toast
- the shell and rail (D2 owns them)
- "calendar actions never post content or launch work"

## 9. Risks

- **Recurrence is the largest scope item.** It needs service work in two domains, and its UI is entirely capability-gated. If the capabilities never ship, the repeat mark, scope dialog and series panel are dead design. The degraded path must stay first-class and is the state users will see first.
- **Natural-language parsing** can mislead, for example "9" read as a.m. or p.m., or ambiguous day names. The parsed line must always show before saving, and the parser must refuse rather than guess.
- **Stale-version "Apply my move"** must send against the *new* version with an explicit user action. A careless implementation could turn it into a silent overwrite.
- **Agenda in Social's menu** changes a documented spec choice and needs the owner's decision.
- **Free-slot suggestions** only know the visible entries in one domain. They are hints and must say "free for 45m" rather than "available".
- **Quarter-hour lines and washes** add paint during drag on long weeks. They are limited to the target column and should be checked on low-end hardware.
- **Kanban tilt** can feel playful next to HQ's restraint. It is small (−1.25°) and disappears under reduced motion.

## 10. Honest critique

- **Dark tints look grey.** To keep 4.5:1 for meta text, the dark tint had to drop to 18%. On Warm Graphite that makes blocks look muddy and alike (see `renders/social-week-dark.png`), and channel hue mainly survives in the 3px bar. Per-palette tints or slightly more saturated dark hues would help, but they add tokens and need re-measuring.
- **The tiny 15-minute blocks are cramped.** At week width a series of 15-minute repeats reduces to "Feed the sourd…" plus a mark. A real calendar would probably need a minimum visual height (for example 18px) that departs from strict 48px/h geometry. I did not take that step.
- **Too many states are shown at once.** The conflicts and undo screens show several states together for review. Real use would rarely see a refused drag, a conflict panel and an overlap side card at the same time, but the visual language has not been tested for a calmer default with only one exception visible.
- **The Plan · Day summary column** (Today / Free time / Due soon / Done today) is the most invented part. It is useful, but it competes with Glance and should be validated against what Work's Glance already does.
- **Popovers cover content.** Quick create and Schedule sit over the grid, which is fine for a mock but at narrow widths will need a sheet or anchored-below fallback. Narrow layouts are not mocked here.
- **Month view is the least changed** and still truncates titles hard in busy weeks. A row-height or "week expands on hover" idea was considered and left out to stay a refined evolution.
- The gallery's motion lab shows each motion in isolation. It does not prove the full drag → snap → drop → toast sequence feels right together; that needs a coded prototype.
