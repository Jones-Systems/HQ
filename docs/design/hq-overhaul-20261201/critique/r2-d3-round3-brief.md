# Round 3 brief: D3 Design board, flows, compare, components and references

Artifact Type: work-note
Artifact ID: note.hq-overhaul-r2-d3-round3-brief
Purpose: One paragraph for the Opus producer of round 3, D3.
Governing artifact: note.hq-design-overhaul-20261201
Owner: lane OV-F3b (flow review)
Authority effect: none

## Opus producer

Keep Drafting Table r2 as it is. Read [the round 2 critique](r2-d3-board-flows.md) and [the build delta](r2-d3-build-delta.md) first, and finish by 13:35 UTC. Close only the R-findings, then re-render the affected screens. Draw nothing new.

1. **R1:** give `.derived2` a real fence (an inset 2px dashed `--hq-warning` border, with the "Derived overlay — not a capture" chip outside the stage's top-left), and re-render `d1-board-light` so option (b) is shown as specified.
2. **R2:** move the hotspot letters and region numbers into a 24px gutter outside the capture well, leaving only the 1px outline on the capture (delta 2). Re-render `player`, `compare` and `forced`.
3. **R3:** recompute the Checkout chip to "6 of 6" in `connect-saved`, and rename the sample artboard to "Purchase screens".
4. **R4:** in forced colours, keep the readout text in `CanvasText`, give the broken stub a 6px ✕ end cap, correct the legend copy, and remove `Mark` from every border (delta 1). Re-render `forced-light` and `forced-dark`.
5. **R6:** add the re-pin consequence line and its toast copy (delta 6) to `board` and `d7-board`, and re-crop the (b) half so no card is sliced.
6. **R7:** in `retarget-pick`, remove the source screen's halo and the early toast.
7. **R8:** make the `connect-keys` announcement match nearest-first order and the true target count.
8. **R9:** hide **Open that preview** in the sample `player`.
9. **R10:** remove the red hidden-label circles from `dense-*` (keep the counts in the legend), and draw slot 4 with a leader.
10. **R11:** show one whole-screen link in `player` as a listed "needs an area" row with no outline.
11. **R13:** change "2 notes" to "2 annotations".
12. **R14:** drop Copy from the context menu in `board-multi`.

Keep CSP enforced and the captures untouched. Say in the rationale which renders changed.
