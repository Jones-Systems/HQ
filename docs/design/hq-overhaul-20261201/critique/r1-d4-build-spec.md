# D4 scheduling build spec (after round 1)

Artifact Type: work-note
Artifact ID: note.hq-overhaul-r1-d4-build-spec
Purpose: Implementation-ready refinement spec for the scheduling builder, from the round 1 recommendation (Fine Grain base with nine Daybook merges).
Governing artifact: spec.hq-ui-modernization
Owner: lane OV-F4 (flow review); consumer: scheduling builder (layer D)
Authority effect: none

Reasons for each choice are in [the round 1 critique](r1-d4-scheduling.md). Where this file and `docs/engineering-specs/hq-ui-modernization.md` disagree, the engineering spec wins and the difference is listed under [Owner decisions this spec assumes](#owner-decisions-this-spec-assumes).

## 1. Scope and ground rules

**You work in** `modules/social/**`, `modules/work/**` and `packages/hq-ui/src/calendar/**`.

**You are already building:** drag to create, a visible moving event, top-edge resize, cross-day move, Escape cancel, one write per drop, Undo per gesture, a conflict cue, a consistent view control, week start, start hour and zone label, and Work readability and stability fixes. This spec **refines those**. Where what you have built already meets the behaviour described, keep it; names of props and classes here are suggestions, behaviours are the requirement.

**Hard rules** (unchanged from the engineering spec):

- New timed blocks start at 30 minutes. Start, end and length snap to 15 minutes.
- Nothing is written during a gesture. One gesture ends in **one** version-guarded save, or in none.
- Escape, pointer cancel and window blur write nothing and say so.
- Every saved gesture offers Undo. Undo is one new guarded save, never a rollback.
- An unknown result gets one read-only check. Nothing is resent automatically.
- Calendar and board actions never post, send or start work, and the surface says so.
- No service, protocol or contract changes. No local-only series, timebox or overlay.

**Kit rules for `packages/hq-ui/src/calendar/**`:**

- Optional props only. `onChange(event, day, minute, resize)` keeps working exactly as now for a consumer that passes nothing new.
- No new entries in `hq-tokens.*` (layer B1 owns tokens). Use the existing `--hq-duration-*`, `--hq-ease-*`, colour and shadow tokens. Calendar-local custom properties (`--hq-calendar-*`) declared in `calendar.css` are fine.
- No raw durations in CSS. A raw value bypasses the reduced-motion collapse.
- No `style` attributes. Geometry goes through CSSOM (`useCssVars`) as now.
- Animate `transform` and `opacity` only. Height on the one block being resized may change per step with no transition.

**Status tags used below**

| Tag | Meaning |
| --- | --- |
| **NOW** | Inside your cone and the existing stores. Build it. |
| **NOW·2** | Same, but after every NOW item is done and green. |
| **OWNER** | Build the stated default; an owner decision may change it. |
| **EXCLUDED** | Needs a new store, capability, preference, token or another layer. Do not build. Listed in section 15. |

## 2. Grid geometry and furniture — NOW

| Item | Spec |
| --- | --- |
| Hour height | 48px (`CALENDAR_HOUR_HEIGHT`). 15 minutes = 12px. No change. |
| Gutter | 56px (from 88px). Label right-aligned, centred on its hour line, `--hq-type-small`, tabular numerals, `--hq-text-muted`. |
| Lines | Hour line `--hq-border`. Half-hour hairline at half that strength (`color-mix(in srgb, var(--hq-border) 50%, transparent)`). No quarter-hour lines at rest. |
| Height | Remove `max-height: min(64vh, 680px)`. The rows region fills the pane down to the footer line, `min-height: 240px`, and is the only vertical scroller. |
| Help text | The paragraph above the grid goes. A one-line footer replaces it (section 4). Add an optional `footer` prop; when it is passed, the built-in paragraph is not rendered. |
| All-day lane | 28px when empty (from 42px); grows with content. |
| Day header | Short weekday and day number; today's number in a filled accent disc. The header button still drills to Day. |
| Now line | 2px `--hq-danger` with a 6px dot, on today only. It steps once a minute with no animation. |
| Zone | Gutter corner shows the short zone name with the full IANA name as its title. The footer's right side reads "Times in <IANA zone>". Same wording in Social and Work. A block whose own zone differs keeps the zone in its subtitle, as now. |
| First scroll | When today is in range: top = the earlier of (now − 2 h 30) and (first event − 30 min). Otherwise 7:00 a.m. Use the same rule in both domains (it is Social's rule today). |
| Week start | Whatever source you have chosen, state in the pull request which first day Social and Work show in example mode. A shared preference is EXCLUDED (decision 12). |
| Stability | Nothing above the grid may appear or disappear with state. The save state has a reserved slot in the toolbar (section 4). Banners such as "Nothing planned this month" keep their row height or move into the grid as an empty state. |

## 3. Block anatomy and states — NOW

### Anatomy

- **Bar:** 3px leading bar in the block's hue.
- **Fill:** the hue mixed into `--hq-surface-raised` at 13% in light and 18% in dark.
- **Edge:** 1px in the hue at 30%. This keeps blocks distinct in dark, where the tint alone turns grey.
- **Radius:** keep the current 5px.
- **Hue source:** add an optional `tone?: string` on `CalendarGridEvent`, rendered as `data-tone`. Social maps it to its channel hues (`--sx-*`), Work to date-kind hues (`--work-dk-*`), each in its own stylesheet by setting `--hq-calendar-event-hue`. The default is `--hq-accent`. This replaces Work's after-render attribute tagging.
- **Text:** title in `--hq-type-small` at semibold. Meta in `--hq-text-muted`; in dark use 75% `--hq-text` with 25% `--hq-text-muted` so meta holds 4.5:1 on the tint. Past blocks use a 6% (light) or 10% (dark) tint with a muted title.
- **State glyph slot:** 16px at the top right, with the title padded so it never runs under it.
- **No glyph on the title row.** A channel or kind mark may sit in the meta row, and only when the block is at least 160px wide (Day view). In week columns the title owns the row.

### Density

Thresholds stay as they are (`tiny` ≤ 15 min, `compact` < 45 min, `full` otherwise).

| Height | Shows |
| --- | --- |
| Tiny (12px) | Title only, one line. |
| Compact (16–32px) | Title only when the block is under 160px wide; title then start time on one row when wider. |
| Full, 45–59 min | Title (1 line), then start–end. |
| Full, 60–89 min | Title (2 lines), start–end, subtitle if it fits. |
| Full, 90 min and up | Title (3 lines; 4 from 120 min), start–end, subtitle. |
| Any, under 72px wide | Drop the time first, then the subtitle. The title always stays. |

Use a container query on the block for the width rules. The accessible name always carries everything: **title, weekday and date, start–end, subtitle, state**. The day is missing from the name today (baseline issue 9).

### States

| State | Visual | Behaviour |
| --- | --- | --- |
| Rest | As above. | Click opens; drag moves. |
| Hover | Edge at 60%; both resize handles fade in. | — |
| Keyboard focus | 2px `--hq-focus` ring at `--hq-size-focus-offset`. | Separate from selection. |
| Selected | Fill at 20%; 1.5px `--hq-accent` ring. | — |
| Moving | Scale 1.02; `--hq-shadow-drag` on a separate layer that fades in; above its neighbours; grabbing cursor. | Section 5. |
| Origin | 1px dashed outline in the hue; content at 45% opacity; hidden from assistive technology. | Not interactive. |
| Landing (create, tray or Month drop) | 1.5px dashed `--hq-accent` outline, `--hq-accent-soft` fill, the time range as its label. | Not interactive. |
| Saving | Disabled; small spinner in the glyph slot; `aria-busy`. | No drag until the save returns. |
| Unconfirmed | Diagonal hatch in `--hq-warning-soft`; 1px dashed `--hq-warning` outline; `?` in the glyph slot; the word "Unconfirmed" in the name and tooltip. | Not draggable. Opens the Check prompt. |
| Changed elsewhere | 1.5px solid `--hq-danger` outline; `!` in the glyph slot. | Opens the resolver (section 9). |
| Your move, not saved | Dashed neutral outline, no fill, label "Your move · 3:30 – 4:30 p.m.". | Reached through the resolver only. |
| Refused target | Dashed `--hq-danger` outline, `--hq-danger-soft` fill, reason label. | Release saves nothing. |
| Overlap target | `--hq-warning` outline; label gains "Overlaps 30 m · allowed". | Release saves. |
| Estimated | Dotted lower edge; "30 m est." in the meta. | As now (`estimated`). |
| Landed | `.hq-flash` once. | — |
| Paused or disabled | 65% opacity; not-allowed cursor; reason in the tooltip. | No drag. |

Optional additions to `CalendarGridEvent`: `tone?: string`, `state?: 'saving' | 'unconfirmed' | 'conflict'`, `selected?: boolean`. State is never colour alone: each has an outline style, a glyph and a word.

## 4. Toolbar and footer — NOW

One toolbar row, same order in Social and Work:

1. **Period:** Previous, Today, Next, as one group.
2. **Title:** the period ("30 Nov – 6 Dec 2026"). It takes focus after a drill-down, as now.
3. **Promise chip:** "Planning only · nothing posts" (Social) or "Planning only · nothing starts" (Work). Keep each domain's existing wording.
4. **Save state:** a slot with a fixed minimum width (about 132px) that is always in the layout, so the first save never reflows the row. Values: "Saved · 10:41", "Saving…", "1 unconfirmed", "Conflict · 1", and in Work also "Offline · 2 queued". Use the store's own label (`saveLabel` in Work). Unconfirmed and conflict values are buttons that open the Check prompt or the resolver.
5. **Undo:** section 10.
6. **Domain filters:** Brand in Social; kind chips stay on their own row in Work.
7. **View control:** section 4.1.
8. **Tray toggle.**

**Footer line** (one row, about 28px, inside the grid's frame):

- At rest: three short hints and a link to all shortcuts. Example: "Drag to move · drag an edge to resize · drag empty time to create".
- During a gesture: what release will do. "Moving “Winter oolong first look” · release to plan it · Esc cancels". In pick-up mode: "11:00 → 11:30 a.m. · not saved yet · Enter drops · Esc cancels".
- While a state lasts: the unconfirmed or conflict sentence with its action, in place of a bar above the grid.
- Right side: "Times in <zone>".

The footer text is mirrored to the live region through `onAnnounce` (section 13).

### 4.1 View control — OWNER (decision 1)

- One radio group with the options **Month, Week, Day, Agenda** in both domains.
- When the toolbar's container is at least 1100px wide: four segments with one sliding thumb.
- Narrower: the same options in the existing checked menu, labelled with the current view.
- Keys `M`, `W`, `D`, `A` switch view when focus is in the calendar and not in a text field (decision 5).
- The chosen view and date persist as they do in Work today; give Social the same.
- If the owner keeps Social at Month, Week, Day: the same control with three options, and the existing Agenda toggle beside it.

## 5. Pointer gestures — NOW

All gestures share one arm rule: nothing moves until **5px** of travel (the current threshold). A 200ms hold may also arm.

### 5.1 Move inside the time grid

1. **Lift.** The block scales to 1.02 and its shadow layer fades in. The origin placeholder appears in the old slot.
2. **Carry.** The block is drawn in the target day column at the snapped time. It is the object you are moving; there is no separate ghost and no outline preview (decision 3). Position it with a transform through CSSOM.
3. **Read-outs.** One inverted label above the block: day (only when it differs from the origin day), start–end, length. Start and end pins in the gutter; hide any hour label within 20 minutes of a pin. Nothing else.
4. **Target day.** A light accent wash on the day column (`--hq-accent-soft` at about 40%). Quarter-hour lines only within one hour above and below the block, never the whole column.
5. **Checks while carrying.** Call the optional `checkTarget` (section 7) on each snap step. Overlap makes the label amber with "Overlaps 30 m · allowed". A refusal makes the block the refused state and the label states the rule.
6. **Auto-scroll.** Within 56px of the top or bottom of the rows region, scroll at a speed that rises with proximity.
7. **Drop.** One commit. The block settles and flashes. A refused drop returns and saves nothing.
8. **Other lanes.** Over the all-day lane the lane cell highlights and release clears the time (existing `onAllDay`). Over the tray's drop zone the zone highlights and release clears the date (existing `onRemove`).
9. **Cancel.** Escape, pointer cancel or blur: the block returns to the origin. Announce "Move cancelled. Nothing was saved."

Keep the existing revision check on drop. If the event changed during the drag, do not save; treat it as the stale case in section 9.

### 5.2 Resize, both edges

- Handles: an 8px strip along the top and the bottom edge with a 16 × 2px grip, shown on hover and focus. Blocks of 15 minutes show no top handle; they resize by keyboard or in the popover.
- The top edge changes the start and keeps the end. The bottom edge changes the end and keeps the start. Minimum 15 minutes. Neither edge may cross midnight or leave its day.
- Read-out: "Starts 9:15 a.m. · 1 h 45 m" or "Ends 3:15 p.m. · 2 h 15 m", plus the gutter pin for the moving edge.
- Height changes per step with no transition.

### 5.3 Create by dragging empty time

1. Press on empty time: a landing block appears at 30 minutes from the snapped start.
2. Drag: it grows or shrinks in 15-minute steps, either direction from the press point, minimum 15.
3. A plain click (under 5px) makes a 30-minute landing block.
4. Release calls `onCreate(day, start, end, anchorRect)`. The landing block stays until the module resolves or cancels.

**Work:** a one-field composer opens beside the landing block, on the side with more room. Heading: the date and range. Field: title. Four date-kind chips with **Target** preselected (the store default). Line: "Lands in Inbox · nothing starts". `Enter` saves with one `store.create` carrying the timed date; `Esc` removes the landing block and writes nothing.

**Social — OWNER (decision 10):** release opens the draft editor with the date and slot prefilled. Nothing is saved until the user saves the draft. Do not create a record from the calendar.

### 5.4 Tray to grid, and Month

These keep their current drag mechanism (HTML5 drag-and-drop in Work, the lifted copy in Social). Replacing it needs the shared drag layer (EXCLUDED). Refine what the **target** shows:

- **Over the time grid:** a landing block at the snapped time, 30 minutes long, labelled with the range. Pass the grid an optional `dropPreview` (title and duration) while a tray drag is active so it can draw this on `dragover`. Run the same overlap and refusal checks.
- **Over a Month cell:** a landing slot at the chip's sorted position in that cell, with a label that says what is kept: "Tue 8 Dec · keeps 11:00 a.m." for a timed item, "Tue 8 Dec" for a date-only one.
- **Tray drop zone:** the whole tray accepts a block; the dashed strip at its foot says "Drop here to clear its date".

## 6. Keyboard — NOW

The grid is one tab stop with roving focus.

| Keys | Action | Saves |
| --- | --- | --- |
| Arrows | Move focus between blocks by time, then by day. With no block focused, move a slot cursor in 30-minute steps. | — |
| `Space` on a block | Pick up. | — |
| Arrows while picked up | ↑ ↓ move by 15 minutes; ← → move by a day. | — |
| `Shift`+↑ ↓ while picked up | Change the end by 15 minutes. | — |
| `Enter` or `Space` while picked up | Drop. | One |
| `Esc` while picked up | Put it back. | None |
| `Alt`+arrows | Immediate nudge, as now. | One per press |
| `Alt`+`Shift`+↑ ↓ | Immediate end resize, as now. | One per press |
| `Enter` on a block | Open it. | — |
| `Enter` on a focused slot | Create at that slot (30 minutes), as section 5.3. | On confirm |
| `S` on a block or tray item | Open the Schedule popover (section 8). | On confirm |
| `N` | Capture, as now in Work. With a slot focused, capture with that time. | On confirm |
| `T` | Today. | — |
| PageUp, PageDown | Previous, next period (already in Work; add to Social). | — |
| `M` `W` `D` `A` | Switch view (decision 5). | — |
| `Ctrl`/`⌘`+`Z` | Undo (section 10). | One |

Rules:

- Pick-up mode shows the same moving block, label and pins as a pointer drag, plus the footer text.
- A move and a length change made in one pick-up are **one save**. This needs the optional `onCommitInterval` (section 7).
- No transition on a step that comes from key repeat (`event.repeat`).
- Announce each step politely, latest only: "Wednesday 2 December, 11:30 a.m. to 12:30 p.m., not saved yet." Announce the drop, the cancel and any refusal.
- Focus stays on the block after a drop, an Undo or a cancel.
- Single-letter keys never fire while a text field has focus or a modifier is held.
- Do not add `[`, `]`, `J`, `K`, `\` or `Backspace` bindings.

## 7. Suggested optional `TimeGrid` props — NOW

Align these with what you have already built. All are optional; omitting them gives today's behaviour.

```ts
interface CalendarGridEvent {
  // existing fields unchanged
  tone?: string;                                   // rendered as data-tone
  state?: 'saving' | 'unconfirmed' | 'conflict';
  selected?: boolean;
}

type CalendarInterval = { day: string; start: number; end: number };   // minutes in the display zone
type CalendarGesture = 'move' | 'resize-start' | 'resize-end' | 'keyboard' | 'create' | 'drop';
type CalendarTargetCheck =
  | { ok: true; overlapMinutes?: number }
  | { ok: false; reason: string };

interface TimeGridProps {
  // existing props unchanged

  /** One call with the final interval for a pointer move, either-edge resize or pick-up drop.
   *  When present it replaces onChange for those gestures. Alt+arrow nudges still call onChange. */
  onCommitInterval?: (event: CalendarGridEvent, next: CalendarInterval, gesture: CalendarGesture) => void;

  /** Empty-time drag or click. The grid keeps the landing block until `creating` is cleared. */
  onCreate?: (next: CalendarInterval, anchor: DOMRect) => void;
  creating?: CalendarInterval | null;

  /** Client-side validity for the interval under the pointer. Runs on each snap step; must be cheap and pure. */
  checkTarget?: (event: CalendarGridEvent | null, next: CalendarInterval, gesture: CalendarGesture) => CalendarTargetCheck;

  /** Set while a tray or chip drag from outside the grid is active. */
  dropPreview?: { title: string; durationMinutes: number; tone?: string } | null;

  /** A second, non-interactive outline: the unsaved "your move" in a stale conflict. */
  attempts?: readonly { eventId: string; interval: CalendarInterval; label: string }[];

  /** Replaces the built-in help paragraph with a footer row under the grid. */
  footer?: ReactNode;
  /** Minute to put at the top on first render. Default: 7:00 a.m. */
  initialScrollMinute?: number;
  /** Lets the module mirror the live gesture into its footer line. */
  onGesture?: (state: { event: CalendarGridEvent | null; next: CalendarInterval; gesture: CalendarGesture; check: CalendarTargetCheck } | null) => void;
}
```

`checkTarget` wraps rules that already exist; it adds none:

- **Social:** `checkSlot` (length at least 15 minutes, ends by midnight, no skipped or repeated daylight-saving time, zone data present) plus "a planning date is required". Use the existing `SLOT_MESSAGES` wording.
- **Work:** the cases where `gridDatePatch` and `timeboxPatch` return `null` (out of range, a daylight-saving gap, an end past midnight in the stored zone, a resize across days).
- **Overlap** is computed from the events already passed to the grid. It never blocks.

If a rule cannot be decided on the client, do not guess: allow the drop and let the service refuse it. A service refusal returns the block and shows a persistent reason.

## 8. Tray and the Schedule popover

### Tray — NOW

- Header: name ("No date yet" in Social, "Unscheduled" in Work), count, collapse.
- A filter field at the top, focused by `/`.
- Groups as each domain has them now. Do not regroup across domains.
- Item: hue bar, title (two lines), one row of existing chips. On hover or focus a "Schedule" button appears; `S` does the same.
- States: rest, hover, selected, origin while dragging (dashed, 45% content).
- The whole tray is a drop target for clearing a date; the dashed strip at its foot says so.
- Do not add a length chip to tray items. A tray drag is always 30 minutes.

### Schedule popover — NOW

Opened by `S`, by the hover button, or by "Set time" on a date-only row. Anchored to the item; it must not cover the landing preview.

1. Heading: "Schedule “<title>”".
2. **Date, Start, Length** fields. Start steps by 15 minutes. Length offers 15 m, 30 m (default), 45 m, 1 h, 1 h 30, 2 h.
3. **Next free:** up to three gaps of the chosen length within the visible range, each a button with a number key (`1`, `2`, `3`). Label them "free for 30 m", never "available"; they only know this domain's visible entries.
4. **Overlap note** when the chosen time overlaps: "Ends while <title> (9:00 – 9:45 a.m.) is planned. Overlaps are allowed; both stay planned."
5. A refusal shows the rule under the field and disables Save.
6. Work only: date-kind chips, Target preselected for a new date.
7. A disabled **Repeat** row with its reason (section 15) — only if you already show a Repeat control anywhere; otherwise omit the row.
8. Footer: the promise line, **Date only** (saves the day without a time), Cancel, **Save time** (`Enter`).

While the popover is open, the grid shows a landing block at the chosen time (`dropPreview` or `creating`). One save on confirm. Focus returns to the item, or to its new block.

The typed quick entry ("fri 9:15am 45m") is **NOW·2**. If you build it: show the parsed result ("Reads as Fri 4 Dec · 9:15 – 10:00 a.m.") before anything can be saved, and refuse an ambiguous entry instead of guessing.

## 9. Conflicts — NOW

### Overlap

- Keep `layoutCalendarEvents` and its column layout. No cascade.
- Overlapping blocks keep a 1px gap.
- During a carry: the amber label from section 5.1.
- At rest: the blocks side by side are the signal. Add "Overlaps 30 m" to the accessible name and tooltip of each, and a chip on Agenda rows.
- Social only: when two overlapping drafts share a channel, show ⚠ in the glyph slot with the tooltip "Two <channel> drafts overlap 10:30 – 11:00 a.m.".
- An overlap never blocks a save.

### Refusal

Shown before release (section 5.1), in words, with the consequence: "Can't end after midnight · this would end 12:30 a.m.". When the drag is within two hours of the end of the day, show a hairline at midnight labelled "A block has to end by here". No shake. A released refusal returns the block and announces the reason.

### Stale version

When a save is refused because the item changed elsewhere:

1. Nothing is resent. The block shows where the service has it, in the "changed elsewhere" state.
2. The user's unsaved position stays as a "Your move" outline (`attempts`), joined to the saved block by a 1px dashed connector when both are in view.
3. The save state reads "Conflict · 1" and the footer line says "“<title>” changed while you were moving it. Review".
4. The **resolver** is a popover anchored to the saved block (a full-width sheet under 900px of window width):
   - Title: "“<title>” changed while you were moving it".
   - Two rows: **Saved now** (date, time, and which fields changed when known) and **Your move** (date and time). No revision numbers.
   - **Keep saved** has initial focus and dismisses. **Apply my move** sends one new save against the current version. **Open** goes to the item.
   - Line: "Apply sends one new save. It never overwrites silently."
5. If Apply is itself refused, the resolver updates in place. It never loops or retries.

**Work:** `state.conflicts` already holds `current` and `attempted`. Keep saved is `dismissConflict(itemId)`. Apply is a new patch against `current.revision`.

**Social:** the conflict carries only a message, so run one workspace read to learn the current draft. If that read fails, the resolver offers only "Keep saved" and "Open", and says the current version could not be read.

### Unconfirmed

- The block takes the unconfirmed state and cannot be dragged. Its draft or card stays locked, as now.
- Toast (persistent): "Save not confirmed: “<title>”. It may or may not have moved to 1:30 p.m. Nothing was resent." with **Check**.
- Check is one read. Then: confirmed (normal block, flash), not applied (block returns; "The read confirmed no change; you can try again"), or still unknown (stays locked).
- Show **one** surface per pending change besides the block: the toast while it is up, then the save-state button and the footer line. Not three stacked bars (baseline issue 5).

## 10. Undo — NOW

| Surface | Social | Work |
| --- | --- | --- |
| Toast | 8 s, pauses on hover, focus and a hidden window, with a time-left hairline. Action: Undo. Meta: "Planning change only · nothing posted". | Same, with "Planning change only · no run started". |
| Toolbar | One Undo button for the latest inverse. | A split button: Undo for the newest entry, and a caret that opens the store's history. |
| Label | "Undo · Moved “Autumn blend…”" when the toolbar container is at least 1100px wide; otherwise "Undo" with the full sentence as its tooltip and accessible name. | Same, from `UndoEntry.label`. |
| Shortcut | `Ctrl`/`⌘`+`Z` on the Calendar page when not typing (OWNER, decision 8). | Existing Work-level shortcut. |
| History | None. Do not build a stack (EXCLUDED). | Newest first, up to 40. Each row: label, when, **Undo** (`undoEntry(id)`). |

Rules for both:

- Undo is disabled, with the reason as text, while the change it would reverse is saving or unconfirmed: "Check the unconfirmed move first".
- A refused Undo says why, using the store's sentence ("Not undone: Dates was changed again since; the newer value was kept.").
- After Undo, the block appears at its earlier slot and flashes. Focus goes to it.
- In Work's history, a row whose item has an unconfirmed or queued write is disabled with that reason. Rows for other items stay available.
- No "Undo to here". One click is one save.

## 11. Work board — NOW

The board already lifts a ghost, tilts it, keeps a placeholder, opens a gap and accepts drops on rails. Refine:

| Item | Spec |
| --- | --- |
| Tilt | Clamp to ±3° (it is ±4° today). None under reduced motion. |
| Lifted card | The whole card, not only its title. |
| Gap | Card-height gap at the drop index. Inside it, centred, in `--hq-accent-text` on `--hq-accent-soft`: "**Active · position 2 of 3**". Remove any separate tooltip or HUD that says the same. |
| Target column | 1.5px accent ring and a light wash. No header counter. |
| Origin | Dashed placeholder with the card at 45% opacity (existing). |
| Collapsed rail | 44px wide: status dot, count, vertical name. A drop on it lands at the top of that column (existing). |
| Spring-load | Holding a dragged card over a rail for 600ms opens the column so you can choose a position. A 2px bar along the rail's foot fills during the wait. A drop before it opens still lands at the top. |
| Collapse and expand | Width by one grid-track transition, not per-card. |
| Density | Two: Comfortable and Compact, as one segmented control, remembered per device. Compact hides the card's footer row and tightens padding. |
| Columns | A fixed 248px when open. All seven statuses must be reachable at 1440px without a horizontal scroll on first run: collapse from the right (Dropped, then Done, then On hold) only as far as needed, and never override a choice the user has made. |
| Keys | Unchanged: Alt+←/→ status, Alt+↑/↓ reorder, `M` move menu, Enter opens. |
| Promise | "Moving a card is a planning change only. It never starts work." stays visible in the board bar. |
| Announce | "Walk the coastal path, Active, position 2 of 3. Release to move." on each change of target. |

Soft column limits are EXCLUDED.

## 12. Timeline, detail and Plan · Day

### Timeline — NOW

- Keep today's marker shapes (diamond deadline, square event, dot target, bar span, dashed coarse). OWNER, decision 14.
- Add a text label beside each row's first marker: "Deadline · Fri 4 Dec", "Target · Q2 2027". Truncate the label before the title.
- Draw month- and quarter-precision dates as a soft-edged bar across the period, not as a point.
- Lane drag keeps its current mechanism. Add: a chip on the dragged row reading "Soon → Now", and an accent insertion line in the target lane's header.
- Keys unchanged (Alt+↑/↓ changes lane, `M` move menu, Enter opens).

### Card detail — NOW

- The panel is a **sheet over the trailing edge**. It never changes the width of the board or of any column.
- It starts below the toolbar, so Undo and the save state stay reachable.
- On open, the board scrolls sideways just enough to keep the opened card visible beside the sheet.
- In views that re-flow without loss (Timeline, List, Agenda) the same panel may dock beside the view.
- Under 900px of window width it is a full-height sheet.
- **Date rows expand in place.** Fields: Day; Time start – end (15-minute steps); Length chips (30 m, 45 m, 1 h, 1 h 30, 2 h); All day ("Clears the time; keeps the day"); Zone (read-only text); "Show in Calendar".
- The row saves once when focus leaves it with a changed value, through the existing dates patch. `Esc` restores the row and saves nothing.
- No drag strip inside the detail. No revision numbers in the footer; "Saved · 10:41" is enough.

### Plan · Day — NOW·2

A Work-only sibling of Plan week in `modules/work/views/`.

- Left: "To plan", grouped Overdue; Next, no time today; This week, no day; Inbox.
- Centre: a one-day `TimeGrid` with every behaviour above.
- Right: Today (planned time as a figure), Free time (gaps of 30 minutes or more), Due soon, Done today.
- Drag from the list, or press `Enter` on a list item, to place a 30-minute block in the next free gap. One dates patch each.
- The landing block says whether it fits: "fits · 15 m before the next block".
- Do not present the visible window as capacity. No budget and no working hours (EXCLUDED).
- No Social items here.

## 13. Motion — NOW

Existing tokens only. Under `prefers-reduced-motion` or `data-hq-motion="reduce"` the tokens collapse on their own; the last column says what must still be visible.

| Trigger | Property | Duration | Easing | Distance | Reduced motion |
| --- | --- | --- | --- | --- | --- |
| Lift (block, chip, card) | `transform` scale; shadow layer `opacity` | `--hq-duration-instant` | `--hq-ease-standard` | 1 → 1.02 | No scale; shadow appears at once |
| Carry snap step, pointer | `transform` | `--hq-duration-instant` | `--hq-ease-standard` | 12px per step; one column | Instant |
| Carry snap step, key repeat | — | none | — | — | Same |
| Resize step | `height` on the one block | none | — | 12px | Same |
| Create rubber band | `height` on the landing block | none | — | 12px | Same |
| Handles reveal | `opacity` | `--hq-duration-fast` | `--hq-ease-standard` | — | Instant |
| Landing block or slot appears | `opacity` | `--hq-duration-fast` | `--hq-ease-enter` | — | Instant |
| Drop settle | `transform` scale to 1; shadow layer `opacity` to 0 | `--hq-duration-slow` | `--hq-ease-spring` | under 24px | No travel |
| Landed | `.hq-flash` | 1200ms (existing class) | existing | colour only | Plays; it is the confirmation |
| Cancel or refused return | `transform` to the origin | `--hq-duration-base` | `--hq-ease-standard` | to the origin | Instant; announce |
| Composer, Schedule popover, resolver open | scale and `opacity` (`.hq-enter-scale`) | `--hq-duration-slow` | `--hq-ease-spring` | 0.96 → 1 | Instant |
| Popover close | `opacity` | `--hq-duration-fast` | `--hq-ease-exit` | — | Instant |
| Board gap opens or closes | neighbours' `transform` | `--hq-duration-base` | `--hq-ease-standard` | card height | Instant |
| Board card settle | existing `settleGhost` | `--hq-duration-slow` | `--hq-ease-spring` | to the gap | No travel; flash |
| Rail spring-load wait | bar `transform` scaleX | 600ms timer, constant in code | linear | rail width | Bar steps at 0 and 100% |
| Column collapse or expand | grid track | `--hq-duration-slow` | `--hq-ease-standard` | 248px ↔ 44px | Instant |
| View switch | body `opacity` cross-fade; segmented thumb `transform` | `--hq-duration-base` | `--hq-ease-standard` | — | Instant; focus the title |
| Previous or next period | body `transform` and `opacity` | `--hq-duration-fast` out, `--hq-duration-slow` in | `--hq-ease-exit`, `--hq-ease-enter` | `--hq-motion-distance-lg` in the direction of travel | Instant |
| Undo | block appears at the earlier slot; `.hq-flash` | 1200ms | existing | colour only | Same |
| Detail sheet | `transform` and `opacity` | `--hq-duration-slow` in, `--hq-duration-base` out | `--hq-ease-enter`, `--hq-ease-exit` | `--hq-motion-distance-lg` | Instant |
| Now line | position | none | — | once a minute | Same |

Rules:

- The save is sent on release. No animation delays a write, a focus move or an announcement.
- Unknown, refusal and conflict states appear with no delay and no entrance animation.
- `will-change` only on the element being dragged, only while it is dragged.
- No animated `box-shadow`: fade a shadow layer.
- No stagger on calendar blocks. No shake.
- The 240ms settle is the default for decision 4. Keep it on one calendar-local custom property so it can be changed in one place.

## 14. Accessibility — NOW

- **Names.** Block: title, weekday and date, start–end, subtitle, state. Handles: "Change start of <title>" and "Change end of <title>". Gap: "Active, position 2 of 3".
- **Announcements** through `onAnnounce`: polite for steps, drops, cancels and Undo; assertive for refusal, unconfirmed and conflict.
- **Focus.** One tab stop per composite (grid, tray, board column). Focus stays on the moved item. Every popover returns focus to its trigger; the resolver starts on Keep saved.
- **Pointer alternatives.** Every drag has a key path (section 6) and a non-drag path (the Schedule popover, the board's move menu, the detail date row).
- **Targets.** Resize strips 8px tall across the full block width. Tray and Agenda rows at least 32px.
- **Contrast.** Title and meta at least 4.5:1 on the tint, in light and in all four dark palettes, for every channel and date-kind hue. The moving label is inverted (`--hq-text` background, `--hq-surface-raised` text). Add the pairs to the contrast test.
- **Forced colours.** The kit and Social calendar stylesheets have no `forced-colors` rules today. Add them:
  - Blocks, chips, tray items and cards: `Canvas` fill, 1px `CanvasText` border, 3px `CanvasText` leading bar.
  - Origin, landing, unconfirmed, refused and "your move": 2px dashed `CanvasText` border. Drop the hatch.
  - Selected and focused: 2px `Highlight` outline.
  - Moving label, gutter pins: `Canvas` on `CanvasText`. Now line and drop targets: `Highlight`.
  - Drop the washes and quarter-hour lines.
- **Narrow window (760×560).** Not designed in round 1; round 2 will bring a layout. Until then, do not regress:
  - The tray starts collapsed and the view control is the menu form.
  - The toolbar wraps to at most two rows; the save-state slot never causes a wrap.
  - Week keeps seven columns with horizontal scroll inside the rows region and a sticky gutter; Work keeps Agenda as its narrow default.
  - Popovers become sheets under 900px.
- **Text at 200%.** The footer line may wrap to two lines; nothing else in the grid frame may clip.

## 15. Excluded from this build

| Item | Why it is out | What to show instead |
| --- | --- | --- |
| Recurrence: repeat control, series marks, scope choice | Needs a service capability in Social and in the Planner (proposed `hq-editorial-recurrence-v1` and `hq-planning-recurrence-v1`; decision 7). | No repeat marks anywhere. Where a Repeat row exists, it is disabled with: "Repeating needs a newer <Social service / Planner>. Plan each date on its own for now. HQ never keeps a series on this device." |
| Copy to dates | N creates from one action; no inverse for a create; owner decision 11. | Nothing. |
| Social Undo history and "Undo to here" | New client store; reverses the accepted latest-inverse rule; decision 9. | The single Undo button. |
| Title-only Social draft created from the calendar | No delete to undo it with; decision 10. | Open the editor prefilled. |
| Day Desk (Work and Social on one day), capacity budget, ritual steps | Shell-level reader across modules and new device preferences; decision 2. | Work-only Plan · Day. |
| Working-hours shading; month load strip; planned-time meter in day headers | New device preference, or no stated denominator. | Nothing. |
| Soft column limits | No store field; decision 15. | The count. |
| Cascade overlap layout | Fallback not designed. | Columns. |
| Shared pointer drag layer replacing HTML5 drag-and-drop in Work Month, tray, Timeline and By date | Belongs to the kit outside `calendar/` (layer B). | Current mechanism with the refined targets in 5.4. |
| New tokens in `hq-tokens.*` (snap and settle durations, lift scale, hatch, plan sizes) | Layer B1 owns tokens. | Existing tokens and calendar-local properties. |
| One shared week-start preference | Shell work; decision 12. | Each domain's current source. |
| 56px hour | Decision 13. | 48px. |
| Shared-element morph from Month to Week | View Transitions across views; later. | Cross-fade. |
| Edge auto-advance to the next week while dragging | Low value against its risk of an accidental week change. Round 2 to show. | Drop, then navigate; or use the Schedule popover. |
| Other-domain blocks as read-only context | Needs the cross-module reader. | Nothing. |
| Blocks that cross midnight | A service rule. | Refuse before release, with the reason. |
| Multi-select move; timeline bar edge resize; column reorder | Not designed in round 1. | Nothing. |

## 16. Tests to add or keep

Add to the suites the synthesis names for layer D. None of these replace existing tests.

- One write per gesture: pointer move, cross-day move, each resize edge, pick-up with a move and a length change, tray drop, Month drop, create, board drop, rail drop.
- No write on: Escape at each phase, pointer cancel, window blur, a refused target, a click that never armed, closing the composer or popover.
- `onChange` still fires as before when `onCommitInterval` is not passed.
- Refusal reasons come from the existing validators; an overlap never blocks.
- Stale version: nothing is resent; Keep saved writes nothing; Apply sends exactly one save against the current version; a second refusal does not loop.
- Unknown result: block locked; Undo for that change disabled with its reason; Check performs one read; nothing is resent.
- Undo after each gesture, after the toast has gone, and by shortcut; a refused Undo reports the store's sentence.
- Accessible name includes the day; each announcement fires once per step; focus returns after drop, Undo, cancel and popover close.
- No transition on key repeat; reduced motion removes travel and keeps the flash.
- Layout stability: the first save does not change the toolbar's height or the grid's top edge.
- Forced colours: each state keeps a distinguishable border.

Pixels, timing and hand feel need the real app (`tools/dev-preview`) with synthetic data. Capture light and all four dark palettes at 1440×900 and at 760×560 for the pull request.

## Owner decisions this spec assumes

Numbers refer to the table in [the critique](r1-d4-scheduling.md#open-owner-decisions).

| # | Assumed default | Section |
| --- | --- | --- |
| 1 | Agenda is the fourth option of one view control in Social too | 4.1 |
| 3 | The block itself moves in the grid; ghost and slot only across surfaces | 5.1, 5.4 |
| 4 | 240ms settle on existing tokens | 13 |
| 5, 6 | `M` is Month in calendars only; `T` Today; `S` Schedule; PageUp/PageDown; `N` Capture | 6 |
| 8 | Ctrl/⌘+Z in Social for the latest inverse | 10 |
| 10 | Social create opens the editor prefilled | 5.3 |
| 14 | Timeline keeps today's marker shapes | 12 |

Decisions 1 and 8 change lines in `docs/engineering-specs/hq-ui-modernization.md` ("Social offers Month, Week and Day"; Social has no keyboard Undo). If the owner has not confirmed them when you reach those parts, build the earlier behaviour and say so in the pull request.
