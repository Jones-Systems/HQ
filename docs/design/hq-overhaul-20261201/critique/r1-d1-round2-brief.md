# Round 2 brief — D1 Foundation

Status: Proposed, for the coordinator to dispatch.

Purpose: Make round 2 converge on the round-1 recommendation (Tempered base plus Strata's measured rules) and put both answers to each open owner decision side by side, so the owner can rule from pictures.

Owner: critic OV-F1 (round 1, area D1)

Inputs:
- `critique/r1-d1-foundation.md`, decisions D1–D8.
- `critique/r1-d1-build-spec.md`, which holds every value and rule.

Last reviewed: 2026-12-01

## Shared rules for both producers

### Base

- Both producers start from `r1-d1-build-spec.md` and use its values exactly, not from their round-1 direction.
- A value that has to change becomes a numbered "deviation" note: the old value, the new value, the measured reason.
- Neither producer copies the other's round-2 output.

### Decision boards

- One PNG per decision, split down the middle.
- The recommended default goes on the left, labelled `Dn (default)`. The alternative goes on the right, labelled `Dn (alt)`.
- The same content, size and theme on both halves.

### Sizes and themes

- 1440×900 and 760×560.
- Light, plus dark in Warm Graphite. Add the other three palettes where the board says so.

### Constraints

- Kit CSS uses tokens only: no raw colours, no `opacity`, `filter` or `backdrop-filter` in rules, no `box-shadow` transitions, and every transition timed by `var(--hq-duration-…)`.
- No inline `style=` attributes: CSP `style-src 'self'` would block them.
- Every contrast claim is a number.
- No host paths or personal data in any file. The repo is public.

### Output

- `variations/d1-foundation/opus-r2/` and `variations/d1-foundation/fable-r2/`.
- Each folder holds `rationale.md` (deviations, measurements and the render list with what each render shows), the CSS, and `renders/`.

### Out of scope

D8 (typeface) is decided separately. Neither producer renders it.

## Opus producer (Tempered author)

Build the merged kit gallery from the build spec. It contains:
- every token group;
- all 18 components (Button with `danger-ghost`, busy and done states; TextField; Select; Checkbox; RadioGroup; Switch; SegmentedControl; Tooltip; Popover; Menu; Dialog; Sheet; Toast; Chip; StatusChip with `running` and `queued`; StateView; Skeleton; SaveIndicator), each in its full state matrix, in light and in all four dark palettes;
- the elevation ladder e0–e4 on canvas, surface and raised.

Busy buttons must keep their width (grid stack), and the Work screen may show only one SaveIndicator per editing scope (round-1 defects 6 and 9).

Then render these decision boards:
- **D1:** the key secondary button versus today's 3:1 outlined secondary. Show it on the Button matrix, on a dense Work toolbar and on a Settings form, in light and Warm Graphite. Add a third panel with the default under `data-hq-contrast="more"`.
- **D2:** reduced motion at 0ms versus the 90ms fade floor. Show frame strips (one frame per 16ms) of a menu opening, a dialog closing, a toast arriving and the "Saving…" to "Saved" swap. Render each under both the OS query and `data-hq-motion="reduce"`. Add one strip proving that Social's breathing and live loops stay still under both triggers.
- **D3:** `title-lg` 20/28 versus 22/28, on the four landing pages and Settings, at both sizes, with the longest real Work title.
- **D5:** the filled segmented thumb versus a raised key thumb, on the shell appearance control and the Work view switcher.

Report every place where the spec did not survive implementation, and stop to note it rather than reverting to round-1 Tempered values. Three are expected to be tested hard:
- the overlay fill lift (do not reintroduce it);
- the global 90ms reduced-motion cap (do not reintroduce it);
- line tabs (removed).

## Fable producer (Strata author)

Build stress boards for the areas where Strata's evidence won, using the build spec's values. Do not use Strata's round-1 tokens.

Decision boards:
- **D4:** light canvas `#ECEFF4` with `border-control` `#7A889E` versus today's `#F3F5F9` with `#8290A5`. Show it on Design, Work, Social and Settings at 1440×900, with a measured canvas-to-surface table and title-bar search contrast for each half.
- **D6:** the hue graphic (8px dot or icon at 3:1, label in `--hq-text`) versus coloured label text. Show it on Work label chips, Social platform chips and calendar source blocks, in base dark, Slate, Warm Graphite, Harbor and Sage. Include a table of minimum OKLab ΔE between hues and of label contrast for each half. Generate the palette hues with the build spec's OKLCH algorithm and publish the generated hex values.
- **D7:** floats on `raised` with the 18% ring versus a lifted "Menus and popovers" fill. Show a menu over a card, a popover over a sheet, a tooltip over a toolbar and a select listbox over a form, in Sage and Harbor (where the round-1 risk is highest). Include the full foreground contrast table for the lifted fill, so the cost of the alternative is visible.

Accessibility and narrow boards:
- **Forced colours.** Every one of the 18 components under emulated `forced-colors: active`, in both a dark-on-light and a light-on-dark system scheme. Mark any control whose boundary, state or focus disappears.
- **More contrast.** The `prefers-contrast: more` board.
- **760×560 board** (round-1 defect 25):
  - the Sheet in its modal form below 960px, covering the content minus 48px;
  - the Toast column and the Dialog at `size-dialog`;
  - a full Menu near the bottom-right edge, flipping;
  - the compact-density variant, confirming no hit target falls below 24px.

Drop-spring test: a Work card dropped into a column over 160ms, under three curves:
1. `ease-spring-gentle` (ζ 0.8, 1.5%), the default;
2. `ease-spring-snappy` (ζ 1.0);
3. Strata's round-1 8% bouncy curve, for comparison only.

Render each as a 10-frame strip with the overshoot measured in pixels at 1× and 2×, and state which one reads as settled rather than bouncing. The build spec keeps the gentle curve unless this test shows it overshoots visibly.
