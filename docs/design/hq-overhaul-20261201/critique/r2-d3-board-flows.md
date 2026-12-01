# Round 2 critique: D3 Design board, flows, compare, components and references

Artifact Type: work-note
Artifact ID: note.hq-overhaul-r2-d3-board-flows
Purpose: Judge round 2 (Drafting Table r2, Opus) against the round 1 critique, build spec and round 2 brief.
Governing artifact: note.hq-design-overhaul-20261201
Owner: lane OV-F3b (flow review)
Authority effect: none

Inputs: `variations/d3-board-flows/opus-r2/` (rationale, `src/`, the wide light renders, plus `board-dark`, `reference-graph-dark` and `board-narrow-light`), `r1-d3-board-flows.md`, `r1-d3-build-spec.md`, `r1-d3-round2-brief.md`, `modules/design/flows/src/editor.ts`, `modules/design/ui/src/focus.ts`, and the Design builder's branch `design/hq-overhaul-c-design-20261201` (read through `git log` and `git grep` only). The bolder producer did not run, so D4, D5 and D6 have no two-sided boards this round.

## Verdict

**Ready for build, with the delta.** Round 2 does what round 1 asked. The board's links are now derived from saved flows. Connect by drag writes a hotspot, and the "which flow?" question, the Whole screen flag, Draw area, Undo, Pick on board and keyboard connect are all drawn. Every capture stays untinted. The builder's branch already ships the core of this (derived threads and beads, board linking that writes a hotspot with digest-guarded Undo, flow chips and focus, hold-Space compare, a player with no fade), so the design and the build agree.

Four things are still wrong, and none of them blocks the build:

- **Letters and region numbers still sit on captured text** (R2). O10 is only half fixed.
- **The forced-colours sheet loses the drag readout's target name** (R4).
- **The D1 board draws option (b) without its fence or label** (R1), so the owner cannot judge it fairly.
- **The D7 default silently drops three threads** when a card is re-pinned (R6).

r2's claim about build spec §18 is **correct** (R5): `Mark` cannot carry a line in a light forced palette.

## Walking the flows as a user

| Flow | Render | Works? | Notes |
| --- | --- | --- | --- |
| Connect into a screen that is in two flows | `connect-drag`, `connect-ask`, `connect-saved` | Yes | The question appears before anything is written. The popover flags Whole screen and offers Draw area. The toast and the live region agree. The Checkout chip still reads "5 of 5" after step 6 was added (R3). |
| Whole-screen area | `connect-saved` | Partly | The flag is clear on the board. The player does not say what happens when two whole-screen links share a screen (R11). |
| Retarget a broken link | `retarget`, `retarget-pick` | Yes | Good list, Back, Leave the flow, Pick on board. The source screen (Cart) is offered as a target, and the result toast shows while the pick banner is still up (R7). |
| Keyboard connect | `connect-keys` | Mostly | The banner, the ring and the live region are there. "Target 3 of 7" fits neither nearest-first nor the 9 valid screens (R8). |
| Focus a flow | `board-focus` | Yes | Captures are unmounted, not dimmed. The camera stays still. Steps are read-only, with the route to Outline. The artboard header "Checkout · 6 screens" contradicts the flow's 5 (R3). |
| Dense board labels | `dense-25`, `dense-42`, `dense-100` | Mostly | No captions below 120px. At 42%, 18 of 31 labels hide, and each hidden one leaves a red circle that reads as a broken link (R10). |
| Play with live preview disabled | `player` | Mostly | The evidence label is verbatim. The scale chip, the step chip outside the capture, the disabled button with its reason and the list of destinations are all right. The letters B and C cover "Card number" and "Back to basket" (R2). "Open that preview" is enabled in the sample workspace (R9). |
| Compare, stepping along a flow | `compare` | Yes | The roles carry the pairing rule. The rail has the hollow v0 tick. Hold Space and B, with no blink. Re-pin is disabled with its reason. Region chip 1 covers "Card" (R2). |
| Component specimen | `specimen` | Yes | Variants × states, with Ghost × busy hatched "No busy state". The inspector says "differs from Primary by :hover". The GATED note and the 24-frame cap are on screen. Usage is scoped to boards ("pins r2 · r3 is newer"). |
| Reference graph | `reference-graph-dark` | Yes | The "Autumn launch · This project · 2 pins" node with dashed pin edges, the five availability labels with icons, and Import screenshots disabled. The minimap sits over the Northpaw group's frame, which is acceptable. |
| Narrow window, 760 × 560 | `board-narrow` | Yes | Follows the §19 toolbar priority. `Ctrl Shift \` on the inspector chip is the existing binding (`modules/design/ui/src/focus.ts:147`), not a new one. The chip covers a card caption (R12). |
| Forced colours | `forced-light`, `forced-dark` | Mostly | Rendered by emulation, as asked. The drag readout loses text, Broken and Exit stubs look alike, and the legend still says `Mark` (R4). |

## Round 1 defects

| # | Status | Evidence |
| --- | --- | --- |
| O1 | **Fixed** | No Connector tool. Threads are derived, and connect calls `addScreen` and `addHotspot` (both exist in `flows/src/editor.ts:14`, `:16`). The builder has shipped the same thing (commits "board linking writes a real hotspot…", "link two screens from the board, with one Undo…"). |
| O2 | **Fixed**, one gap | Disabled with the reason, plus the scale chip. "Open that preview" should be disabled in the sample workspace (R9). |
| O3 | **Fixed** | Key map as in the build spec. No `Ctrl Alt T`, and no new `Ctrl Shift` bindings. |
| O4 | **Fixed**, one wording slip | No notes tool. But the Hero second pass card says "2 notes" for annotations (R13). |
| O5 | **Fixed** | "Your last 3 edits are kept in this window…", "Cart is no longer in this flow." |
| O6 | **Fixed** | Hold Space, B toggles, no auto-blink. Matches the builder commit "B swaps the side, holding Space shows the other". |
| O7 | **Fixed** | `board-multi`: Bounds W 1032 and H 319 are read-only, with no "Mixed", and a note says why. |
| O8 | **Fixed** | `board-drag`: X and Y tint with no ring. The readout names its target ("top = Hero second pass · gap 70"). |
| O9 | **Fixed in grouping, off by one in count** | `board-multi` shows 11 entries in five groups. That is the build spec's own list, and §2.7 contradicts itself ("10 entries") (R14). |
| O10 | **Partly fixed** | There is no destination text on the capture now. But the letter chips and region numbers still cover captured text (R2). Storyboard was not re-rendered (r2 risk list). |
| O11 | **Fixed** | A CSP meta, CSSOM geometry, and a `build.sh` check that fails on `style="`. |
| O12 | **Fixed**, with defects | Narrow renders exist, and forced colours come from emulation. Sheet defects are in R4. |
| O13 | **Mostly fixed** | `states` disables Import, Capture in live preview and Import references, each with its reason ("No live preview is available in the sample workspace"). Place missing screens and Re-pin from Flows are disabled too. The player's "Open that preview" contradicts the `states` line (R9). |
| O14 | **Fixed** | Captions are in screen space and follow the 120 / 72 × 56 thresholds. The label pass is drawn at three zooms. Hidden-label marking still needs work (R10). |

## Findings

Severity: **medium** means fix it before the related part ships; **low** is polish.

**R1 · medium · The D1 board draws (b) unfairly.** `src/51-r2-decisions.js:44` emits `.derived2` with the label "Derived overlay — not a capture". But `.derived2` has no style rule outside the forced-colours block (`src/12-r2.css:320`), so the render shows a bare 50% blend with no fence and no label. That is exactly what option (b) rules out. The board cannot support the rationale's claim ("even fenced, the blend reads like a real screenshot once the fence is cropped out"), because no fence was drawn. **Fix:** draw the fence (an inset 2px dashed `--hq-warning` border, with the label chip outside the stage's top-left edge), then re-render `d1-board-light`.

**R2 · medium · Chips still cover captured text.** In `player`, chip B covers "Card number" and chip C covers "‹ Back to basket". In `compare`, region chip 1 covers "Card". O10 asked for no text over captured content. A letter is still text, and it hides real pixels. **Fix (delta 2):** letters and region numbers go in a gutter outside the capture well. Only the 1px outline touches the capture.

**R3 · medium · Counts disagree after a write.**
- `connect-saved` adds Rate your order as Checkout step 6, but the chip still reads "Checkout 5 of 5".
- The sample artboard is titled "Checkout · 6 screens". It includes Gift a tin, which is not in the Checkout flow, while focus says "5 screens".

A user will read the artboard as the flow. **Fix (delta 3):** the chip recomputes on every flow save, and an artboard title never repeats a flow's name in the sample.

**R4 · medium · Forced-colours sheet defects.**
- (a) `.readout b { color: Canvas }` (`src/12-r2.css`) has no background, so the readout's target name and gap disappear. The sheet shows "x 840 y 1010 · ·".
- (b) Broken (6 3) and Exit (4 3) are both `CanvasText` and look the same in the sheet. Only the pill word tells them apart.
- (c) The legend still says "No screen · dashed, Mark" and "Guides and gap badges: Mark / MarkText", which contradicts the corrected CSS.
- (d) `.derived2` and `.hidmark` still use `Mark` for borders.

**Fix (delta 1).**

**R5 · confirmed, spec change · `Mark` cannot draw lines.** r2 is right that build spec §18 is wrong. Chromium resolves `Mark` / `MarkText` to yellow / black in every forced palette, emulated or on Windows, because Windows high-contrast themes do not set them. On a white `Canvas`, a yellow line is about 1.1:1 and disappears. The first r2 render showed this, and the corrected render shows guides and stubs in `CanvasText`. `Mark` is safe only as a fill under `MarkText`, and even then it needs a `CanvasText` border, because yellow on white has no visible edge. The builder's branch has no Design forced-colours rules yet (`git grep forced-colors` finds none under `modules/design`), so correcting the spec now costs nothing.

**R6 · medium · The D7 default silently drops threads.** In `d7-board` (a), re-pinning Payment to v3 turns Cart → Payment into a "Not on board" stub. The Pay now and Card declined threads disappear with no mark, because edges draw from source placements and Payment v2 is gone. The board is honest, but the user is not told before it happens. **Fix (delta 6):**
- the Re-pin control states the consequence before it acts;
- the toast repeats it, with Undo.

Re-pinning inside the flow is a separate, later decision (D7b). In the (b) half, the crop also slices Cart and Gift a tin at the left edge, which makes (b) look rougher than it is. Re-crop it.

**R7 · low · Pick on board.** The source screen (Cart) gets a valid-target halo, which offers a self-link. `retarget-pick` also shows the result toast while the pick banner is still up, mixing two states in one frame. **Fix (delta 5):** exclude the source screen, and show the toast only after the pick.

**R8 · low · The keyboard connect count is undefined.** From Payment, Rate your order is about the 6th-nearest valid screen, not the 3rd. Also, 9 placed project-view screens are valid, not 7. **Fix (delta 4):** define the order and the count exactly, and announce an existing link.

**R9 · low · "Open that preview" in the sample.** It is drawn enabled. Build spec §9.4 allows it only "when the interactive panel can open one", and the session-only sample has no live source. **Fix (delta 9).**

**R10 · low · Hidden labels draw a danger mark.** At 42% the mock puts a red-outlined circle on 18 threads. That reads as 18 broken links. Danger means danger, and r2 applies that rule itself to the guides. Slot 4 (24px off the line) helps the second lane place. But an off-line label with no tie to its line is ambiguous where threads run close together. **Fix (delta 7):** no mark at all in the product, and slot 4 only with a leader and a clearance rule.

**R11 · low · Whole-screen links in the player.** Each edge-started link saves `{0, 0, w, h}`. Two of them on one screen draw identical full-capture outlines, with their letters at the same corner. **Fix (delta 8):** whole-screen links get no outline on the capture. They are listed, marked "needs an area".

**R12 · low · Floating chrome covers captions.** The toast covers the Fernwood caption in `connect-saved`, and the narrow inspector chip covers the Gift a tin caption. Add toasts and the inspector chip to the label pass's floating-chrome obstacles (§15), so captions under them hide to a dot rather than being cut.

**R13 · low · "2 notes".** The annotation count on a card says "notes", which brings back the word D8 removed. Say "2 annotations".

**R14 · low · The context menu has 11 entries.** Build spec §2.7 says "Keep it to 10 entries" but lists 11: Duplicate, Copy, Paste here, Align, Distribute, Bring to front, Send to back, Lock, Hide, Zoom to selection and Remove from board. r2 draws the list and calls it ten. O9 had already asked to make Copy keyboard-only. **Fix (delta 12):** drop Copy from the menu.

## Owner decisions

| # | Decision | Recommended default | Why, in one line |
| --- | --- | --- | --- |
| D1 | Onion skin in Compare | **(a) None in this build.** Re-judge (b) only after R1's fenced render exists. | Hold Space, B and the numbered regions find the change without any blended image, and (b) has not yet been drawn as specified. |
| D3 | Does dragging between screens edit the flow? | **(a) Yes, it writes a hotspot.** | The board drawn both ways shows (b) leaves nothing on the board after a drag, and the builder has already shipped (a) with digest-guarded Undo. |
| D7 | Re-pin a card to a newer version | **(a) One undoable replace, with the consequence stated first** (delta 6). | It closes the compare loop in one step, and saying "Checkout still uses v2" before the user acts turns detached threads from a surprise into a choice. |
| D7b (new) | Should re-pin also offer "Use v3 in Checkout too" (a flow write)? | **Not in this build. Later, with a `replaceScreenVersion` editor function and the §8 digest guard.** | It edits a second store from a canvas action and needs the capture record's route and digest. It is useful, but not cheap. |
| D9 (new) | Label slot 4 (midpoint, 24px off the line) | **Accept, with a 1px leader and a 32px clearance rule** (delta 7). | It lets the second lane of a shared link place a label without giving up the rule that labels never touch captures. |
| D4, D5, D6 | Play motion, full-bleed board, flow colour | **Unchanged: (a) each.** | Only one producer ran, so no new evidence was drawn for (b). r1's reasons stand. |
| D2, D8 | Free board links; notes, groups, comments | **Unchanged: (a) each.** | r2 removed both, and nothing in r2 argues for them. |
