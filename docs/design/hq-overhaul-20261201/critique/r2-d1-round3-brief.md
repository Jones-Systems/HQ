# Round 3 brief — D1 Foundation (Opus producer)

Status: Proposed, for the coordinator to dispatch.

Owner: critic OV-F1b

Inputs: `critique/r2-d1-foundation.md` (R1–R14), `critique/r2-d1-build-delta.md` (N1–N8, L1–L9), `critique/r1-d1-build-spec.md` and the r2 folder `variations/d1-foundation/opus-r2/`.

Output: `variations/d1-foundation/opus-r3/`, holding `rationale.md`, the CSS, `gen/measurements.md` and `renders/`.

Deadline: 13:35 UTC.

Last reviewed: 2026-12-01

Start from the r2 kit with the delta's N1–N8 applied. Do not reopen D1, D2, D3 or D5 except where a finding asks.

**Close the R-findings:**
- R1: draw a pressed toggle with its `border-control` edge, and a pressed chip with its ✓.
- R2: render key-edge = `border-control` in base dark and every palette.
- R4: correct the D5 caption. Print the alt's edge-to-track contrast (1.47 light, 2.84 Warm Graphite) beside the fill numbers.
- R5: render segments with no hover fill, and draw two light-thumb candidates on the sunken track, each with measured thumb-to-track and hover-to-thumb ratios. One is the selected fill plus a 1px inset accent ring; the other is a fill of your choice.
- R6: show the save-word swap as hide-then-fade, as frame strips.
- R9: render the L2 hue order on Work cards at 8px and at 10px dots, in light.
- R11: make every caption, count and width in the gallery agree with what is drawn.
- R13: show the disabled states.
- R14: show the toast glyphs in forced colours.

**Then draw the boards the bolder producer owed**, split default-left and alt-right as in the r2 brief:
- **D4:** `#ECEFF4` with `#7A889E` against `#F3F5F9` with `#8290A5`, on Design, Work, Social and Settings at 1440×900. Include a measured table per half: canvas to surface, text-subtle on canvas, title-bar search edge.
- **D6:** the hue graphic against coloured label text, on Work label chips, Social platform chips and calendar source blocks, in base dark, Slate, Warm Graphite, Harbor and Sage. Include a per-palette table for each half: the generated hex for all ten hues, minimum OKLab ΔE and the nearest pair, and label contrast. For the coloured-text half, use the lightness that reaches 4.5:1 on the tint.
- **D7:** floats on `raised` with the 18% ring against a lifted "Menus and popovers" fill. Show a menu over a card, a popover over a sheet, a tooltip over a toolbar and a listbox over a form, in Sage and Harbor. Include the lifted fill's full foreground contrast table.
- **The drop-spring test:** a 10-frame strip of a Work card settling over 160 ms under `ease-spring-gentle`, `ease-spring-snappy` and an 8% comparison curve. Measure the overshoot in px at 1× and 2×, and say which one reads as settled.

Every claim is a number. Use tokens only, with no `style=` attributes, no host paths and no personal data. Note any new deviation as DEV-4 onward.
