# Fine Grain r3 · D4 scheduling and planning

Producer: `opus-r3` (round 3, refined). Base: `variations/d4-scheduling/opus-r2/` (Fine Grain r2), copied here and changed; the r2 directory is untouched. Inputs: `critique/r2-d4-scheduling.md` (R1–R16, decisions 1–10), `critique/r2-d4-build-delta.md` (D1–D13, L1–L7), `critique/r2-d4-round3-brief.md`.

Open `index.html` for the gallery (`?theme=light|dark`, `&palette=slate|sage`, `&reduce=1`), or one screen with `?screen=<id>` (`&narrow=1` for 760×560). Two new switches: `&sheets=a|b` picks the narrow-sheet answer (default `a`), and `&state=pending` shows an unconfirmed save and a conflict at once. `render.mjs` produces every PNG in `renders/` (one Chromium, serial; forced colours through `Emulation.setEmulatedMedia`).

## 1. Concept

**Fine Grain**: the thing you hold is the thing that lands, and the grid tells the truth about what each store can do. Round 3 adds no concept. It draws the delta's NOW items as settled, closes R1–R16 on the screens where they showed, draws Plan · Day for Work, and puts two answers to the narrow-window save-state problem side by side. Existing `--hq-*` tokens only; inline `style` is positional only (`--t`, `--h`, `--l`, `--w`, `left`, `top`, `width`).

## 2. What round 3 changes

| Area | Round 2 | Round 3 |
| --- | --- | --- |
| Carry over another block | The overlapped block vanished under the carried one | It keeps a 2px amber outline, 5px wider than the carried block on each side, above the carried block's fill and behind its words; the footer names it (R1) |
| Side-by-side titles | “Atla s…”, “Ven d…”; ⚠ ate a third of the width | Word boundaries only: “Atlas / Weekend / Market…” and “Vendor / list” at the real 113px column; ⚠ leaves the title row under 72px (R4) |
| State word | “Unconfirmed · lo…”; missing at 60 m | Replaces the time from 45 m, wraps, never truncates; in `--hq-text` for contrast (R5) |
| 15-minute peek | Grew to 34px, title only | Opens over neighbours with the title, then the start–end line (R6) |
| Schedule popover | “Ends while …” (wrong for most overlaps); preview under the block | “Overlaps “Saturday market hours” (11:00 – 11:15 a.m.) by 15 m. Overlaps are allowed; both stay planned.”; preview beside it (R3) |
| Recurrence | Popover with a capability ID and a design note | Disabled, focusable Repeat row in the detail date row only; no Repeat row in Schedule (R8) |
| Forced colours | Refused drawn solid; carried block see-through; borders across text | Refused dashed; carried block opaque; handles only on focus and on the edge; tiny blocks without top/bottom borders; every block an opaque Canvas (R7) |
| Narrow Social | New draft gone; Brand an unlabelled icon | New draft as a 32px icon button after the save slot; Brand is the first nav icon with “Brand: All brands” (R9) |
| Narrow sheets | Sheets covered the save state, Undo and the view menu | Two answers drawn; A (below the toolbar's two rows) recommended; D7's 320px resolver drawn (R2) |
| Not drawn in r2 | Tray chip onto the week; midnight hairline; Plan · Day | All three rendered (R14) |
| Polish | Toast over the grid; “2:00” chips; cut “Comfort.”; 14 vs 19 cards; faint dark pins | Toast on the tray side; “2 p.m.” chips; density menu; 19 cards; pins measured and enlarged (R10, R11, R15, R16) |

## 3. Defects R1–R16, how each is closed

**R1 · the overlapped block stays visible (D1, decision 6a).** While “Cold brew myth-busting” is carried to Wed 2:45 – 3:45 p.m., “Behind the counter” (3:00 – 3:30) shows as a 2px `--hq-warning` outline at its own time span. The outline is 5px wider than the carried block on each side, so its corners and side edges stand clear in the column gutter. It is drawn above the carried block's fill. The carried block's words sit on plates of their own fill, so the amber edges pass behind the words, never through them. It has no fill, no text and `pointer-events: none`, and it fades in on `--hq-duration-fast`. The footer and the polite live region say: “overlaps “Behind the counter” by 30 m, allowed”. **Deviation from D1's wording:** D1 says the outline is drawn on a layer above the carried block. I drew it that way first, and its two horizontal edges went straight through the title and the time, like a strikethrough. I kept “visible” and “no text crossed” and moved the edges behind the letters. Drawn in `social-week-*`, `social-week-narrow-*`, `decision-drag-*` A, the Overlap target cell in `states-*`, and the forced-colours mini grid (dotted `CanvasText` there).

**R2 · narrow sheets cover the save state and Undo (D7, round 3).** See section 5. The resolver is drawn as D7 says in `stale-narrow-*`: a 320px trailing sheet whose top edge is the bottom of the toolbar. The rows region uses fixed 104px columns, so “Your move” on Thu ends 44px left of the sheet (the rule is 8px or more). Keep saved has initial focus.

**R3 · the overlap sentence (D2).** “Overlaps “Saturday market hours” (11:00 – 11:15 a.m.) by 15 m. Overlaps are allowed; both stay planned.” The minutes are the length of the intersection. The landing preview takes the side-by-side layout, beside the 15-minute block (`schedule-*`). With two or more overlaps it reads “Overlaps 2 planned items. Overlaps are allowed; all stay planned.” (spec text, not drawn).

**R4 · side-by-side titles (D3).** For every block title, `overflow-wrap: normal; word-break: normal` replaces `break-word` (and the builder's `anywhere`). A side-by-side block under 72px has a 1px gap, 6px leading and 2px trailing padding, and the title at 500 11/13. Measured in this Chromium, “Weekend” is 46.3px at 500 11px and the text box is 46.9px. At 600 weight it is 48.1px and would not fit. The time line is already hidden under 72px, so the title takes the lines the block height allows: three at 60 minutes. **Deviation from D3's two-line clamp:** with two lines, Friday reads “Atlas / Weeke…”. With three, it reads “Atlas / Weekend / Market…”, which is the “readable” the brief asks for. The ⚠ for two same-channel drafts leaves the title row under 72px; it stays in the name and tooltip. `?` and `!` stay at any width.

**R5 · the state word (D4, decision 10a).** From 45 minutes up, “Unconfirmed” or “Changed elsewhere” replaces the start–end line in 11/13 semibold. It wraps at word boundaries and never truncates. The title gives up lines to make room. If one title line and the word cannot both fit, the word moves to the tooltip and the name. “· locked” is gone; the tooltip reads “Unconfirmed · locked until checked”. **Deviation from D4's colour:** D4 says the word is `--hq-warning` or `--hq-danger`, with each pair added to the contrast test. I ran that test (section 8): the hue tokens on their tints are 3.06–4.26:1, which fails. So the word is `--hq-text`, at 4.56–9.91:1, and the state colour is carried by the glyph, the outline and the hatch. Drawn in `unconfirmed-*` (two-hour block), `stale-*` (90 minutes, “Changed elsewhere” on two lines) and `states-*` (60 minutes).

**R6 · the 15-minute peek (D5).** On hover or focus the tiny block opens over its neighbours with no reflow: the title (up to two lines) at 11/14, then “9:15 – 9:30 a.m.” (`states-*`, the “15 m · hover peek” cell). It is not shown while a drag is armed. L1's 300ms hover intent is recorded and not drawn.

**R7 · forced colours (D6).** These are real renders (`forced-colours-light`, `-dark`, `-narrow-dark`). (a) Refused wins over moving: `.blk.moving.refused` keeps the 2px dashed border. (b) The carried block opts out (`forced-color-adjust: none`) to an opaque `Canvas` fill with `CanvasText` text, and nothing under it shows through. The mini grid now covers “Steeping times thread” fully. (c) Handles are hidden unless the block has keyboard focus; then a 2px `CanvasText` bar sits at the edge of the padding box, never over text. (d) Tiny blocks have no top or bottom border, only the 3px leading bar and a 1px trailing border. I also found that translucent fills (landing, origin, refused) let the column's hour lines run through titles. Every block is now an opaque `Canvas`, and “Changed elsewhere” drops its vertical padding so the double border stays off the word.

**R8 · no capability IDs (D11, decision 7).** The Schedule popover has no Repeat row. `recurrence-unsupported-*` now shows the Work item detail over a week, with the date row open and the disabled Repeat row focused. It reads “Off · not available. Repeating needs a newer Planner. Plan each date on its own for now.” In Social the same row says “a newer Social service”. No design note appears in the product.

**R9 · Social at 760 (D8).** New draft is a 32px primary icon button at the end of toolbar row 1, after the save slot. Its name and tooltip are “New draft (N)”. Brand is the first item of the icon nav, outlined so it reads as a control; its tooltip “Brand: All brands” is drawn open in `social-week-narrow-*`.

**R10 · the persistent toast (L4).** In `unconfirmed-*` the toast sits over the tray side, bottom right, at 236px. It no longer covers “Sing at the winter fair” or any grid time. Its 8-second reduction to the save-state button and footer line (tray collapsed) is spec text, not drawn.

**R11 · Month chip times (L2).** “9 a.m.”, “10:30 a.m.”, “2 p.m.”, “Noon” (`month-landing-*`). The landing slot keeps “keeps 11:00 a.m.” and the footer keeps the full sentence (D12).

**R12 · the shortcut sheet (D10).** It adds a “Focus and find” group: arrows (focus between blocks, then days; a 30-minute slot cursor when no block is focused), `/` (tray filter) and `?` (this sheet). Each row is marked new or kept (`keyboard-*`).

**R13 · label order.** `decision-drag` A now reads “Wed 2 · 2:45 – 3:45 p.m. · 1 h / Overlaps 30 m · allowed”, day first as everywhere else. A's cost list now states the hidden-neighbour cost and that D1 closes it.

**R14 · not drawn in r2.** `tray-drag-*`: “Notes on a slower posting rhythm” lifts as a copy that follows the pointer. The tray keeps a dashed origin, and Thu 3 draws a 30-minute landing block “1:30 – 2:00 p.m.” with gutter pins and quarter lines. `refused-midnight-*`: “Sing at the winter fair” is carried to Fri 11:00 p.m. A red label arrives before release: “Can't end after midnight · this would end 12:30 a.m.”. The midnight hairline runs across the week, labelled “A block has to end by here” beside the target day. The half hour past midnight hangs into a hatched strip, and the footer gives the way out: “the latest start for 1 h 30 m is 10:30 p.m.”. Plan · Day: section 4.

**R15 · board polish (L5).** The header says 19 cards (the sum of the columns). At 760 the density control is a menu button (“Comfortable ▾”, named “Density: Comfortable”), with no cut label.

**R16 · dark pins (D13).** Measured: pin text on `--hq-text` is 14.45:1 (light), 12.85:1 (dark), 8.43 (Slate), 8.51 (Warm Graphite), 8.29 (Harbor) and 7.31 (Sage). The amber pin and label are 4.90–7.86:1. All pass, so no palette change. The faint look was size, so pins go from 600 10.5px to 600 11px.

## 4. Plan · Day (Work only; build spec 12)

A sibling of Plan week in `modules/work/views/`, listed under Boards as “Plan · Day” beside Plan week. No new digit key: the existing 1–7 stay as they are.

**Layout at 1440 (`plan-day-*`).**
- **Toolbar:** day navigation, “Tuesday 1 December 2026”, the promise “Planning only · nothing starts”, the save slot and split Undo (the same components as Calendar), and a “Plan week” link. There is no view control; this is its own view.
- **Left, “To plan” (296px):** groups in the spec's order:
  - Overdue (eyebrow in `--hq-danger`).
  - Next · no time today.
  - This week · no day.
  - Inbox.

  Each row has a grip, a title and chips for status and date. The foot reads “`Enter` places 30 m in the next free gap · `S` schedules · drag to place”.
- **Centre:** a one-day `TimeGrid` with every behaviour above. Carry, resize, create, overlap outline, refusal, stale and unconfirmed states, peek and keys are unchanged. At this width (more than 160px) compact blocks show their start time on the title row.
- **Right (264px):**
  - **Today:** “5 h 30 m” as a figure, with “planned across 6 blocks” under it.
  - **Free time:** “Gaps between planned blocks, 30 m or more”, each gap a button that focuses that slot.
  - **Due soon:** deadlines and events with today's shapes.
  - **Done today:** items with a check and the time they were done.
- **No capacity language.** No “of 8 h”, no budget, no working hours, no bar filling up. The figure is a sum of planned blocks and nothing else, and Free time only lists gaps between planned blocks. The window from 7:30 p.m. to midnight is not offered as free time.

**Enter places a block.** With “Tune up the old bicycle” focused, `Enter` finds the next gap of 30 minutes or more after now (10:41). That gap is 11:00 – 11:45, so Enter places 11:00 – 11:30 and sends one dates patch. The landing block reads “11:00 – 11:30 a.m. · fits · 15 m before the next block”. The list row stays in place with a dashed outline and “Placed 11:00 – 11:30 a.m. · `Ctrl` `Z` undoes”, the save slot reads “Saving…”, and the footer and the polite live region say the same. When the save confirms, the block takes its rest state with `.hq-flash` and the row leaves the list. If no gap fits today, nothing is placed, and the footer says “No 30-minute gap left today · S schedules on another day”.

**At 760 (`plan-day-narrow-*`).**
- The right column collapses into one toolbar button: “5 h 30 m · Free 3 · Due 3 · Done 2 ▾”. It opens the four sections as a sheet that starts below the toolbar (answer A).
- “To plan” narrows to 232px; This week shows one item and Inbox scrolls below the fold.
- The day grid keeps the rest of the width (about 370px). The landing line shortens to “fits · 15 m before the next block”, and the range moves to the footer and the accessible name.
- The nav is icons only, as in Social.

## 5. The narrow sheet problem: two answers (`narrow-sheets-board-*`)

Each answer is drawn at real 760×560 size and scaled, with “Conflict · 1 · 1 unconfirmed” in the save slot. Undo is disabled with the reason “Check the unconfirmed move first”. The Schedule sheet is drawn large in each answer, and the resolver, card detail and composer are drawn small.

| | A · Sheets start below the toolbar's two rows (**recommended**) | B · Full-height sheets with a status strip |
| --- | --- | --- |
| Geometry | Top edge at the bottom of toolbar row 2 + 4px: 86px (Social), 124px (Work, below the capture bar); 84px under the board bar for the card detail | Top 0; a one-line strip at the sheet's head (“Conflict · 1 · 1 unconfirmed · Undo ▾”) bound to the same state |
| Schedule content | About 340px including padding: Date, Start and a **Length menu** on one row, the overlap note, **two** free slots, actions. The promise is already in toolbar row 2, so it is not repeated. | Same content plus the promise line |
| What stays visible | Save slot, Undo, the view menu, the tray toggle and New draft, all in their usual places | The save state and Undo (in the strip); the view menu and tray toggle are hidden |
| Cost | About 90px (Social) or 125px (Work) less sheet height. The detail scrolls, with a fade at its foot. | Two copies of the save state and Undo while a sheet is open. Both must read one store and make one announcement, or they will disagree. |
| Composer | A bottom sheet; never reaches the toolbar | Same |

Why A: the save state keeps one home, so a user never has to work out which Undo is the real one, and focus order does not change between a sheet being open and closed. Answer B's duplicate is honest only while both copies stay bound to one store, and that is a new invariant to test. Answer A's cost is a scroll in the long card detail, which already scrolls at 900px. Individual renders: `schedule-narrow-*`, `stale-narrow-*` and `detail-narrow-*` (A); `schedule-b-narrow-*`, `stale-b-narrow-*` and `detail-b-narrow-*` (B, pending); `schedule-pending-narrow-light` and `stale-pending-narrow-light` (A, pending).

## 6. Component and state specs (changes only; the rest stands as in `../opus-r2/rationale.md` section 8)

- **Title wrapping.** Word boundaries everywhere. Side-by-side under 72px: 500 11/13, 6px/2px padding, a 1px gap, and as many lines as the height allows (at least two). A word wider than the block ends with an ellipsis at the line end; it never splits across lines.
- **State word.** It replaces the time from 45 m, in `--hq-text` 11/13 semibold, and wraps. The title gives up lines first. If it still does not fit, it moves to the tooltip and the name.
- **Overlapped outline (carry).** A 2px `--hq-warning` outline with a 5px radius, extending −5px past each side of the carried block, at the overlapped block's own time span. It sits above the carried block's fill and below its text plates. In forced colours it is 2px dotted `CanvasText`.
- **Carried block.** Always opaque. The refused carry uses `--hq-danger` at 10% in `--hq-surface-raised`, not the translucent `--hq-danger-soft`.
- **Midnight.** The hairline is `--hq-border-strong` dashed across the week and 1.5px `--hq-danger` dashed in the target day, below the carried block. Its label sits beside the target day. The overhang strip below midnight is `--hq-surface-sunken` with a `--hq-border` hatch.
- **Tray drag.** The lifted copy is a tray item with `--hq-shadow-drag`, a −1.5° tilt and scale 1.02. The landing block is 30 minutes in the dashed-accent style, labelled with its range.
- **Narrow toolbar (Social).** Row 1: period · title · save slot · New draft (32px). Row 2: promise · Undo · view menu · tray toggle.

## 7. Motion (additions; every other row as in r2 and the gallery table)

| Trigger | Property | Duration | Easing | Distance | Reduced motion |
| --- | --- | --- | --- | --- | --- |
| Overlapped-block outline appears or leaves during a carry | `opacity` | `--hq-duration-fast` (90) | `--hq-ease-standard` | — | Instant |
| 15 m peek (title, then time) | `height` on the one block | none | — | 12 → about 42px | Same |
| Plan · Day: Enter places a block | landing `opacity`; then `.hq-flash` on confirm | `--hq-duration-fast` | `--hq-ease-enter` | — | Instant; flash plays |
| Narrow sheet, answer A | `transform` + `opacity` | `--hq-duration-slow` in / `--hq-duration-base` out | `--hq-ease-enter` / `--hq-ease-exit` | `--hq-motion-distance-lg` | Instant |
| Tray copy lift | `transform` scale/rotate; shadow | `--hq-duration-instant` | `--hq-ease-standard` | 1 → 1.02, −1.5° | No tilt or scale |

No new tokens. The 600ms spring-load wait stays a timer constant.

## 8. Accessibility

- **Contrast, measured (WCAG relative luminance, token values from `hq-tokens.css` and `palettes.ts`).** The tint is a Work target hue at 13% (light) or 18% (dark) in `--hq-surface-raised`; the hatched tint adds `--hq-warning` at 14%.

| Pair | Light | Dark | Slate | Warm Graphite | Harbor | Sage |
| --- | --- | --- | --- | --- | --- | --- |
| Gutter pin (`--hq-surface-raised` on `--hq-text`) | 14.45 | 12.85 | 8.43 | 8.51 | 8.29 | 7.31 |
| Amber pin and label (`--hq-surface-raised` on `--hq-warning`) | 6.21 | 7.86 | 5.48 | 5.99 | 5.60 | 4.90 |
| `--hq-warning` word on hatched tint (rejected) | 4.26 | 4.20 | 3.28 | 3.48 | 3.34 | 3.06 |
| `--hq-danger` word on tint (rejected) | 4.95 | 3.99 | 3.45 | 3.44 | 3.42 | 3.53 |
| `--hq-text` word on hatched tint (used) | 9.91 | 6.87 | 5.04 | 4.95 | 4.95 | 4.56 |

- **Names and live regions.** Each overlapped block is named in the live region (“overlaps “Behind the counter” by 30 m, allowed”). The Plan · Day landing block is named “Tune up the old bicycle, 11:00 to 11:30 a.m., fits, 15 minutes before the next block, saving”. The disabled Repeat row is focusable and named with its reason. The Plan · Day summary button carries the four figures in full words.
- **Keyboard.** The sheet now lists every calendar binding (R12). In Plan · Day, `Enter` on a list row places the block and `S` opens Schedule. Arrows move through the list, and `Tab` moves to the grid (one tab stop each).
- **Forced colours.** Rendered, not only written (R7).
- **Reduced motion.** Every new movement collapses to instant, the flash still confirms, and the tray copy loses its tilt.

## 9. Implementation notes

- **Kit (`packages/hq-ui/src/calendar/`).**
  - `calendar.css`: the title wrapping rules (replace `overflow-wrap: anywhere` on `[data-columns]` titles), the side-by-side type ramp, the state word, the forced-colours block, the opaque refused carry, and the midnight and overhang styles.
  - `TimeGrid`: an `overlaps` list during a carry, which draws the outline element and fills the footer and live text.
- **Social (`modules/social/content/Calendar.tsx`).**
  - The toolbar wraps to two rows under a 900px container. New draft moves to the end of row 1 as an icon button, and the narrow nav gets the Brand tooltip.
  - Schedule: the corrected overlap sentence, the side-by-side preview, the narrow compact layout (Length as a select), no Repeat row.
- **Work.**
  - `modules/work/views/PlanDay.tsx`, new: list, grid, side column; Enter places a block through the existing dates patch and next-gap search over the day's entries.
  - `nav/`: the Plan · Day entry.
  - `views/Calendar.tsx`: the resolver as a sheet below the toolbar under 900px; the toast on the tray side.
  - Detail: the disabled Repeat row in the date row.
  - Board: the 19-card count from data and the narrow density menu.
- **Tokens.** None added. Calendar-local properties as in r2.
- **Files here.**
  - `index.html`.
  - `fine-grain-r3.js` (screens; r3 changes are marked “r3 ·” with the defect ID).
  - `fine-grain-r3.css` (the r3 block is at the end of the file, each rule labelled with its defect).
  - `hq-tokens.css` and `motion.css` (unchanged copies).
  - `render.mjs` (adds the r3 jobs; `ZOOM=x,y,w,h,scale ZOOM_OUT=<file>` takes a close-up for checking).

## 10. Risks

- **R1 outline in a crowded column.** With three or more blocks under the carry, several amber rectangles stack. The footer then says “overlaps 2 planned items”, but the outlines themselves may read as noise. This needs a check in `tools/dev-preview` with real data.
- **Side-by-side type.** The 500 11px title fits “Weekend” by 0.6px in this font stack. A wider system font (Segoe UI at 11px is close, SF slightly wider) may push it to “Weeke…” with an ellipsis. That is still not a mid-word line break.
- **Answer A's sheet top is computed from the toolbar.** If the toolbar ever wraps to three rows (long translated promise), the sheet top must follow the measured toolbar, not a constant.
- **Plan · Day's Enter needs a gap search across Work's day.** It sees only Work's own entries: free gaps are Work-only truths, labelled as gaps between planned blocks.
- **The state word in `--hq-text`.** Someone scanning a dense week by colour finds unconfirmed and conflict by the glyph, hatch and outline, not the word. The word is for reading, not scanning.

## 11. Honest critique of this round

- The R1 outline is the right information, but in the 113px column it is small. It is clearest at the edges and corners, and inside the block it is mostly hidden behind the text plates. Decision 6(b), re-laying the day side by side on each snap step, would show the overlap more plainly. I still think 6(a) plus this outline is the right first build.
- D3 and D4 were each bent once: three title lines instead of two, and `--hq-text` instead of the hue for the state word. Both are measured, and both are explained above. The reviewer should decide whether the delta changes or the drawing does.
- The decision board's three small frames are scaled to 0.24. They show the structure (where each sheet starts, what stays visible) but are not readable. The full-size B renders are listed in section 5.
- Plan · Day's right column is the least tested part: Due soon and Done today are drawn but have no interaction spec beyond “focus opens the item”.
- `tray-drag` is drawn at 1440 only. At 760 the tray starts collapsed and opens as an overlay, so the cross-surface drag at that width is not drawn.

## 12. Renders

Re-rendered or new in round 3 (63 PNGs in `renders/`). The four r2 renders that did not change are copied byte for byte: `decision-view-light`, `decision-view-dark`, `decision-settle-light` and `decision-settle-dark`.

- **New:**
  - `tray-drag-{light,dark}`, `refused-midnight-{light,dark}`, `plan-day-{light,dark}` and `plan-day-narrow-{light,dark}`.
  - `narrow-sheets-board-{light,dark}`.
  - `schedule-b-narrow-{light,dark}`, `stale-b-narrow-{light,dark}`, `detail-b-narrow-{light,dark}`, `schedule-pending-narrow-light` and `stale-pending-narrow-light`.
- **Re-rendered at 1440, light and dark:** `social-week`, `work-week`, `schedule`, `month-landing`, `stale`, `unconfirmed`, `board`, `detail`, `recurrence-unsupported`, `decision-drag`, `keyboard` and `states`, plus `social-week-dark-slate` and `board-dark-sage`.
  - Work screens changed through the nav's Plan · Day entry as well as their own fixes.
- **Re-rendered at 760, light and dark:** `social-week`, `work-week`, `schedule`, `stale`, `board` and `detail`.
- **Forced colours:** `forced-colours-light`, `forced-colours-dark` and `forced-colours-narrow-dark`.

## 13. R defects against the renders that close them

| ID | Defect (short) | Closed in | Render(s) |
| --- | --- | --- | --- |
| R1 | Overlapped block hidden while carrying | D1: amber outline at its span, wider than the carried block, behind the words; footer names it | `social-week-light`, `social-week-dark`, `social-week-dark-slate`, `social-week-narrow-light`, `social-week-narrow-dark`, `decision-drag-light` (A), `states-light` (Overlap target) |
| R2 | Narrow sheets cover save state and Undo | D7 resolver below the toolbar; two answers, A recommended | `stale-narrow-light`, `stale-narrow-dark`, `schedule-narrow-light`, `narrow-sheets-board-light`, `narrow-sheets-board-dark`, `schedule-b-narrow-light`, `stale-b-narrow-light`, `detail-b-narrow-light`, `detail-narrow-light` |
| R3 | Wrong overlap sentence; preview under the block | D2 sentence; preview beside the block | `schedule-light`, `schedule-dark`, `schedule-narrow-light` |
| R4 | Side-by-side titles break mid-word | D3 word-boundary wrap; ⚠ out under 72px | `social-week-light` (Fri “Atlas / Weekend / Market…”, “Vendor / list”), `tray-drag-light`, `schedule-light` |
| R5 | State word truncated or missing | D4: word replaces time from 45 m, never truncates | `unconfirmed-light`, `unconfirmed-dark`, `stale-light`, `states-light`, `states-dark` |
| R6 | 15 m peek shows no time | D5: title, then start–end | `states-light` (15 m · hover peek), `forced-colours-light` |
| R7 | Forced colours: refused solid, carry see-through, borders over text | D6 (a)–(d) plus opaque blocks | `forced-colours-light`, `forced-colours-dark`, `forced-colours-narrow-dark` |
| R8 | Capability ID and design note in product | D11: Repeat only in the detail date row | `recurrence-unsupported-light`, `recurrence-unsupported-dark`, `detail-light`, `schedule-light` (no Repeat row) |
| R9 | Social at 760 loses New draft and Brand's label | D8: 32px New draft; Brand first nav icon with tooltip | `social-week-narrow-light`, `social-week-narrow-dark`, `schedule-narrow-light` |
| R10 | Unconfirmed toast covers the grid | L4: toast on the tray side | `unconfirmed-light`, `unconfirmed-dark` |
| R11 | Month chips without a.m./p.m. | L2: “2 p.m.”, “10:30 a.m.” | `month-landing-light`, `month-landing-dark` |
| R12 | Shortcut sheet missing arrows, `/`, `?` | D10: “Focus and find” group | `keyboard-light`, `keyboard-dark` |
| R13 | Label order differs in decision A | Day first | `decision-drag-light`, `decision-drag-dark` |
| R14 | Tray-to-week, midnight hairline, Plan · Day not drawn | Drawn | `tray-drag-light`, `tray-drag-dark`, `refused-midnight-light`, `refused-midnight-dark`, `plan-day-light`, `plan-day-dark`, `plan-day-narrow-light`, `plan-day-narrow-dark` |
| R15 | Cut “Comfort.” and 14 vs 19 cards | L5 density menu; 19 cards | `board-narrow-light`, `board-narrow-dark`, `board-light`, `board-dark-sage` |
| R16 | Dark pins look faint; unmeasured | D13 measured (7.31–14.45:1); pins to 11px | `social-week-dark`, `social-week-dark-slate`, `keyboard-dark` |
