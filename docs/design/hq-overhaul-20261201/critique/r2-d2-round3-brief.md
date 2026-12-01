# Round 3 brief: D2 shell

Artifact Type: work-note
Artifact ID: note.hq-overhaul-r2-d2-round3-brief
Purpose: One paragraph for the Opus producer of round 3, D2.
Governing artifact: note.hq-design-overhaul-20261201
Owner: lane OV-F2b (flow review)
Authority effect: none

## Opus producer (refined, finish by 13:35 UTC)

Start from `variations/d2-shell/opus-r2/`, and first read [the round 2 critique](r2-d2-shell.md) and
[the build delta](r2-d2-build-delta.md). Draw the delta's NOW items as settled, not as options, and add no new
concepts. Keep zero inline `style` attributes under the CSP meta. Use only `--hq-*` tokens. Render at 1440 × 900
and 760 × 560, light and dark.

1. **Status (R1, R15).** Rebuild the status sheet on PR #263's nine levels, read with
   `git show origin/design/hq-overhaul-b2-shell-20261201:apps/desktop/src/services/data-source-status.ts`. Add
   Getting started as a sixth column. Add the rows Refused fresh, Refused aged, Refused doubted, Limited aged and
   Ready aged, using OWNER-1's exact wording. On `settings-locked`, the Planner row must read the same words as
   the header.
2. **Palette (R3).** Redraw `palette` and `palette-none` so they tell one truth about Work, per N1, and show the
   narrow footer words (R12).
3. **Single verb (R4).** Change Retry to Check on `work`, `status` and `sources`.
4. **Title bar (R5).** Rebuild it as Phase 1's flex row with a 288px return pill. Prove that `work-light` at 1440
   shows the full "Back to Wiki · Pricing a market stall" and an uncollapsed three-segment crumb.
5. **Getting started (R8).** Draw it with grid columns and the overflow fade at 1440 (`gs-progress`) and at 760
   (open).
6. **Smaller fixes.** R10 (tile in `fc-palette-*`), R11 (no footnote; drop or replace the invented locked-on row),
   R13 (toast line "Edits are back on."), R14 (no Updates mark) and R9 (add pip-on-pill and focus-ring rows to the
   contrast sheet).
7. **Fair redraws (R6, R7).**
   - **D1:** redraw the alternative at Meridian's measured cost, 8 px gutters on every exposed side with the
     inspector as a companion sheet. Show the 1440 frames at 1:1 crops of the Design board's top-start and
     bottom-end corners, plus one full-width frame per option.
   - **D2:** redraw the storyboard on the Design board with captures in frame, in three columns:
     - (a) the synthesis swap, sequenced per L1, with captures inside the moving snapshot;
     - (b) the same swap with OWNER-2's instant swap when `[data-hq-content]` is present (pill and crumb motion
       only);
     - (c) the ±24 px deck on CSS or WAAPI.

     Label each column with its mechanism and whether input stays live.

End the rationale with a table mapping each R finding to the render that closes it, and state that forced colours is
Chromium emulation, not native Windows High Contrast.
