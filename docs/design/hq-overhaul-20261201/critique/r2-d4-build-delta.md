# D4 build delta after round 2

Artifact Type: work-note
Artifact ID: note.hq-overhaul-r2-d4-build-delta
Purpose: The changes to `r1-d4-build-spec.md` that round 2 (Fine Grain r2) justifies, small enough for the scheduling builder to apply before it stops.
Governing artifact: spec.hq-ui-modernization
Owner: lane OV-F4b (flow review); consumer: scheduling builder (layer D, `design/hq-overhaul-d-schedule-20261201`)
Authority effect: none

Apply these on top of [the build spec](r1-d4-build-spec.md). Everything else in that spec stands. Reasons are in [the round 2 critique](r2-d4-scheduling.md) (defects R1–R15, decisions 1–10). Every item stays inside `packages/hq-ui/src/calendar/**`, `modules/social/**` and `modules/work/**`. None needs a new store, capability, token or layer.

**NOW** means apply before the builder stops. **LATER** means record it for the next pass; do not start it now.

## NOW

| # | Spec section | Change |
| --- | --- | --- |
| D1 | 5.1 step 5, 9 Overlap | **Keep the overlapped block visible while carrying.** Each block that the carried interval overlaps gets a 1.5px solid `--hq-warning` outline. The outline is drawn on a layer above the carried block, with no fill, no text and `pointer-events: none`. Both blocks are full column width, so only one horizontal edge crosses the carried block. The label stays "Overlaps 30 m · allowed". The footer and the polite live region name the block: "overlaps “Behind the counter” by 30 m, allowed". Remove the outline on drop or cancel. |
| D2 | 8 Schedule popover item 4 | Replace the overlap sentence with: "Overlaps “<title>” (11:00 – 11:15 a.m.) by 15 m. Overlaps are allowed; both stay planned." The minute count is the length of the intersection, as in the drag label. If there are two or more overlaps: "Overlaps 2 planned items. Overlaps are allowed; all stay planned." The landing preview takes the side-by-side layout, not a position under the existing block. |
| D3 | 3 Density | **Side-by-side blocks:** titles wrap at word boundaries only (`overflow-wrap: normal; word-break: normal`), clamped to two lines with an ellipsis. Replace the `overflow-wrap: anywhere` in the builder's `calendar.css` for `[data-columns]` titles. Under 72px block width, an overlap-warning glyph leaves the title row and stays in the accessible name and tooltip. Unconfirmed `?` and conflict `!` glyphs stay at any width, with the title padded clear of them. |
| D4 | 3 States (Unconfirmed, Changed elsewhere) | The state word shows on the block from 45 minutes up, in place of the start–end line: "Unconfirmed" or "Changed elsewhere", in 11px semibold `--hq-warning` or `--hq-danger` (existing tokens; add each pair on its tint to the contrast test). Never append "· locked"; the tooltip says "Unconfirmed · locked until checked". Under 45 minutes, the glyph and outline only; the word stays in the name and tooltip. The word never truncates: if it does not fit, it moves to the tooltip. |
| D5 | 3 Density (Tiny) | When a tiny (15-minute) block opens on hover or focus (already in the builder), it shows the title (up to two lines) and then the start–end line, at 11/14px. It grows over its neighbours with no reflow and is not shown while any drag is armed. |
| D6 | 14 Forced colours | Add four rules. (a) **Refused wins over moving:** a carried block in the refused state keeps the 2px dashed border; order the rule after the moving rule or use `.moving.refused`. (b) **The carried block is opaque:** `forced-color-adjust: none; background: Canvas; color: CanvasText`, above its neighbours, so nothing under it shows through. (c) **Handles:** hidden in forced colours unless the block has keyboard focus. When shown, a 2px `CanvasText` bar sits on the block's top or bottom border, never over text. (d) **Tiny blocks:** no top or bottom border; the 3px leading bar and a 1px trailing border only, so the 12px title row is never crossed. |
| D7 | 9 Stale version item 4 | Under 900px of window width, the resolver is a **trailing sheet**, not full width: 320px wide. Its top edge is the bottom of the toolbar, so the save state and Undo stay visible, and it runs to the bottom of the grid frame. On open, scroll the rows region sideways so the later of the two positions ends at least 8px left of the sheet. Keep saved keeps initial focus. |
| D8 | 14 Narrow window | At a toolbar container under 900px, Social keeps **New draft** as an icon button (plus icon, 32px) at the end of toolbar row 1, after the save slot. Its accessible name and tooltip are "New draft (N)". The Brand control stays reachable as the first item of Social's icon nav, with a tooltip naming the current brand ("Brand: All brands"). |
| D9 | 11 Work board (Columns); 13 Motion | Open columns are **244px** (was 248px). The collapse rule is unchanged: collapse from the right only as far as needed, and never override the user's choice. Motion row: 244px ↔ 44px. |
| D10 | 6 Keyboard (shortcut sheet) | The sheet lists every calendar binding. Add: Arrows (move focus between blocks, then days; a 30-minute slot cursor when no block is focused); `/` (focus the tray filter); `?` (this sheet). Each row keeps its "new" or "kept" note. |
| D11 | 8 item 7, 15 Excluded | No capability IDs and no "when it becomes available" text in the product. Show a disabled Repeat row **only in the detail date row** (decision 7). It reads "Off · not available. Repeating needs a newer Planner. Plan each date on its own for now." In Social, say "a newer Social service". Omit the Repeat row from the Schedule popover. |
| D12 | 5.4 Month | The Month landing slot label is "keeps 11:00 a.m." for a timed item and "Date only" for a date-only item; the cell already shows the day. The footer carries the full sentence: "Moving “<title>” to Tue 8 Dec · keeps its time, 11:00 a.m." |
| D13 | 14 Contrast | Add to the contrast test, in light and all four dark palettes: the gutter pin (`--hq-surface-raised` text on `--hq-text`), the amber pin and label (on `--hq-warning`), and the state words from D4 on their tints. Each must be at least 4.5:1. If a dark palette fails, set the pin text to `--hq-surface` (or the darkest surface token) in that palette's stylesheet. |

## LATER

| # | Spec section | Change |
| --- | --- | --- |
| L1 | 3 Density (Tiny) | Hover intent for the open-on-hover block: open after 300ms of hover (a timer constant, not a token). Open at once on focus. Avoids flicker when the pointer sweeps a dense column. |
| L2 | 5.4 Month | In 12-hour locales, Month chips show a short time with a.m./p.m.: "2 p.m.", "11:30 a.m." (drop ":00"). |
| L3 | 14 Narrow window | Work's nav becomes icons only under 900px, like Social's, with the digit key in each tooltip ("Calendar · 4"). |
| L4 | 9 Unconfirmed | The persistent toast must not cover the grid. Place it over the tray side of the frame, or bottom-left above the footer. When the tray is collapsed, 8 seconds after it appears it reduces to the save-state button and the footer line, which already carry the state. |
| L5 | 11 Work board | Under 900px, the density control becomes a menu button (density icon, "Density: Comfortable"), not a cut label. |
| L6 | 5.1 Carry | Try decision 6(b), re-laying the target day side by side on each snap step, in `tools/dev-preview` before adopting it. |
| L7 | 8 Schedule popover; 14 Narrow window | Schedule as a narrow sheet that starts below the toolbar. It waits for round 3's layout, because its content (about 470px) does not fit under the toolbar at 560px. Until then, keep the spec's sheet behaviour. |

## Not changed by round 2

These were checked and stay as written. Day first in the carry label (5.1 step 3). 240ms settle (13). Social's view control as one four-way radio group (4.1, owner decision pending). Seven Week columns at 760 (14). The board's spring-load wait of 600ms with a 2px foot bar (11). Every key binding in section 6.
