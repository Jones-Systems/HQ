# Round 2 brief: D3 Design board, flows, compare, components and references

Artifact Type: work-note
Artifact ID: note.hq-overhaul-r1-d3-round2-brief
Purpose: One paragraph each for the Opus and Fable producers of round 2, D3.
Governing artifact: note.hq-design-overhaul-20261201
Owner: lane OV-F3 (flow review)
Authority effect: none

Both producers read [the round 1 critique](r1-d3-board-flows.md) and [the build spec](r1-d3-build-spec.md) first. The shared rules in `variations/BRIEF.md` still apply, including the invariant for preserved captures: no filter, opacity, blend, tint or motion on `data-hq-content`. Both producers converge on the same direction. Round 2 is judged on how well each resolves the open decisions and the three gaps round 1 left (the 760×560 window, forced colours, label collision on dense boards), not on new concepts.

## Opus producer (refined)

Keep Drafting Table as the base and bring it to the merged direction in the build spec.

**Replace the Connector tool and board-only links (O1)** with derived flow threads and step beads. Draw connect-by-drag as a write to the flow, showing the full gesture:
- anchor, rubber band and target halo;
- the "Add this link to which flow?" question;
- the popover, with the "Whole screen" area and Draw area;
- the Undo toast;
- retarget from a broken stub, including Pick on board;
- keyboard connect.

**Adopt the other Threadline merges:**
- flow chips, and focus with out-of-flow cards shown as outlines;
- the drag readout that names its alignment target;
- the unfilled marquee, with a union box and count;
- hotspot letters on the capture, with destinations in a list (O10);
- live preview disabled with its reason, and the "shown at N%" chip (O2);
- the version rail, with hold-Space and `B` in place of auto-blink (O6);
- step-along with its pairing rule stated on screen;
- the specimen matrix, with hatched missing states.

**Fix the remaining defects:**
- O3: use the build spec's key map in place of Space-to-pan, F6, `Ctrl Alt T` and the new `Ctrl Shift` bindings.
- O4 and O5: no notes, durable outbox or flow edit history in the copy.
- O7: show the union's height, not "Mixed".
- O8: no focus rings on fields during a drag.
- O9: a grouped context menu of ten entries.
- O14: screen-space captions, with the 72 × 56 no-text rule.
- O13: every unavailable action in the sample workspace is disabled with its reason.
- O11: build the gallery with geometry written through CSSOM and no `style` attributes.

**Render both answers, side by side,** for three decisions:
- D3: dragging writes a hotspot, against dragging only opening Flows with the pair preselected.
- D1: no onion skin, against a fenced derived overlay labelled "Derived overlay — not a capture" that never touches the capture element.
- D7: re-pin as one undoable replace, against "Place v3 beside v2" only.

**Then cover what round 1 skipped (O12):**
- The 760×560 window, in light and dark, following the build spec's toolbar priority: the board, the player, Compare before/after and the component specimen.
- One forced-colours sheet, rendered with Chromium's forced-colours emulation (say how in the rationale). Show every node state, threads and stubs, beads, the selection, guides and difference regions.
- A dense-board stress test: at least 40 items, three flows and about 30 thread labels, at 25%, 42% and 100% zoom. Show which labels the collision pass places, moves and hides.

Use only existing `--hq-duration-*` and `--hq-ease-*` tokens.

## Fable producer (bolder)

Converge on the merged direction in the build spec rather than extending Threadline. The base is Drafting Table's structure inside Design chrome, its stores and its honesty rules, plus the eleven Threadline ideas the critique kept.

**Remove what the critique set aside,** unless you are using it to answer a decision:
- F7: no Group, Note or Comment tools, and no keys for them.
- F8: `Ctrl \` does not toggle Layers.
- F5: no change classes and no "moved 110 px".
- F6: no "used in screens and flows".
- F4: no wording about shared screens that implies a version changes.
- F16: no threads in the minimap.
- F13: existing motion tokens only, with no 520ms or 420ms durations.

**Fix the defects in what stays:**
- F2: a connect from a card edge writes a "Whole screen" area, flagged in the popover with Draw area.
- F3: step-along shows its pairing rule and the "No earlier version of Cart" empty state.
- F11: Layers rows show flow membership as an icon, not step numbers. Only the flow's own Outline reorders steps.
- F12: the Player is a separate view with its own keys, so `H`, `Backspace` and `Space` keep their board meanings.
- F14: threads route around floating chrome.
- F17: Space pans only during a pointer drag, and Tab keeps reading order.

**Spend the bolder budget on the open decisions,** rendering both answers for each:
- D5: board focus inside Design chrome (sidebar collapsed, one inspector), against your full-bleed frame. Draw the full-bleed frame honestly, as waiting on layer B2's navigation (F1).
- D6: one neutral thread colour with the accent for the focused flow, against your per-flow hues. Show the hues in the light theme and all four dark palettes, next to danger red and the guide colour, with contrast numbers (F9).
- D4: the Player's translate-only slide, with fade shown as a cut plus a chip, against camera travel along the board. Show each as a live loop in the motion lab, on the existing duration scale.

**Design the narrow window properly,** since round 1 skipped it (F15). Show the board, the player, Compare and the component specimen at 760×560 in light and dark, with the build spec's toolbar priority and a stated rule for which floating panels survive.

**Render one forced-colours sheet,** with Chromium's emulation, described in the rationale. Do not only write it. Cover every node state, threads and stubs, beads, the selection, guides and difference regions.

**Draw the dense-board stress test:** at least 40 items, three flows and about 30 thread labels, at 25%, 42% and 100% zoom. Show where the 72 × 56 no-text rule hides beads and labels, and which labels the collision pass places, moves or hides (F10).

Keep the mock-ups free of inline `style` attributes, as in round 1.
