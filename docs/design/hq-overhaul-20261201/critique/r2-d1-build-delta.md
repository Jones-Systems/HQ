# Round 2 build delta — D1 Foundation (`packages/hq-ui`)

Status: Proposed, for the kit builder (PR #262) and the coordinator.

Owner: critic OV-F1b

Base: `r1-d1-build-spec.md`. This file lists only the changes that round 2 (`variations/d1-foundation/opus-r2/`) justifies. Findings (R…) are in `r2-d1-foundation.md`. Everything is inside `packages/hq-ui`. Builder names are as of `556f410b`.

Tags:
- **NOW**: cheap enough to land before the 13:30 UTC stop.
- **LATER**: next kit pass.

Last reviewed: 2026-12-01

## NOW

### N1. Pressed toggles get a 3:1 edge (R1)

Spec §1.5, §6 Button, §6 Chip.
- **New component token.** `button-toggle-edge-on: {border-control}`.
- **Rule.** A button with `aria-pressed="true"` keeps its selected fill and weight 600, and draws its 1px edge in `--hq-button-toggle-edge-on` instead of the key edge. Draw it the way the button already draws its edge. No `box-shadow` transition.
- **Measured edge on its surroundings.** Light: 3.59 on raised and 3.47 on surface. Palettes: 3.03–3.13 on raised. Base dark: 4.14 on raised.
- **Filter chips.** A chip with `aria-pressed="true"` must show its leading ✓. It may not rely on fill and weight alone.
- **Policy note** (§1.6), beside the exempt pairs: "The key-edge exemption covers identifying a labelled text button. It does not cover state (toggles, pressed chips), Select triggers, IconButtons or a chip's remove ×. Those keep 3:1."

### N2. Key edge: exempt in light only (R2, D1 a′)

Spec §1.2 and §7.2. Builder `hq-tokens.css:34-35` and `palettes.ts:282`.

| Role | Light | Dark (JSON) | Palette value |
| --- | --- | --- | --- |
| `key-edge` | `#C3CBD8` (unchanged) | `rgba(125, 138, 161, 0.65)` → **`#7D8AA1`** | `alpha(controlBorder, 0.65)` → **`= controlBorder`** |
| `key-edge-hover` | `#A9B3C3` (unchanged) | `#7D8AA1` → **`#97A3B8`** | `= controlBorder` → **`= controlBorderHover`** |

- **§1.6.** Add `key-edge` on `surface-raised` and `surface`, minimum 3, for base dark and to `PALETTE_DERIVED_CONTRAST_PAIRS`. Measured: base dark 4.14 / 4.63; palettes 3.03–3.13 / 3.59–3.76. `controlBorderHover` is already checked (`palettes.ts:329`).
- **The exemption note** now names light `key-edge` only.
- **More contrast (§7.2).** Unchanged. It already maps the key edge to `border-control`.

### N3. Segment hover loses its fill (R5)

Spec §6 SegmentedControl. Builder `hq-tokens.css:352`.
- `segmented-bg-hover: {control-hover}` → **`transparent`**.
- Hover is shown by `segmented-fg-hover: {text}` alone: text-muted on the track goes to text, 5.72 → ≥ 12 in light.
- Reason: today the hover fill sits 1.06 from the selected thumb in light, and is brighter than the thumb in Harbor.

### N4. Segmented control: DEV-1, DEV-3, glide and focus (R8)

Spec §1.5, §4.1, §6 SegmentedControl. Builder `controls.css:114-141` and `hq-tokens.css:346`.

- **DEV-1.** `segmented-track: {control}` → **`{surface-sunken}`**.
- **DEV-3.** Segments fill the track height. The thumb is inset 2px:

  ```css
  .hq-segmented { padding: 0; }
  .hq-segmented-item { height: var(--hq-size-control-md); }
  .hq-segmented--sm .hq-segmented-item { height: var(--hq-size-control-sm); }
  .hq-segmented-thumb {
    inset-block: var(--hq-space-3xs);
    inset-inline-start: var(--hq-space-3xs);
    width: calc(100% / var(--hq-seg-count, 1) - 2 * var(--hq-space-3xs));
    transform: translateX(calc(var(--hq-seg-index, 0) * (100% + 2 * var(--hq-space-3xs))));
  }
  .hq-segmented:dir(rtl) > .hq-segmented-thumb {
    transform: translateX(calc(var(--hq-seg-index, 0) * -1 * (100% + 2 * var(--hq-space-3xs))));
  }
  ```

  Segment heights become 30px, 26px in compact density (≥ `hit-min` 24) and 24px for small. The outer size is unchanged.
- **Glide.** `transition: transform var(--hq-duration-spring-snappy) var(--hq-ease-spring-snappy), background var(--hq-duration-fast) var(--hq-ease-standard)`.
- **Focus.** `.hq-segmented-item:focus-visible { outline-offset: var(--hq-size-focus-offset-inset); }`, which is −2px. In spec §4.1, move "segments" from the 2px row to the −2px row. The ring then hugs the 2px-inset thumb instead of overrunning the track by 4px.
- **Naming.** The spec adopts the code's `segmented-*` names: `segmented-track` and `segmented-thumb` replace `segment-track` and `segment-thumb` in §1.5 and §6. The builder changes nothing.

### N5. One reduced-motion token (R7, D2)

Spec §5.1, §5.3, §8. Builder `hq-tokens.css:106` and `motion.css:73-87`.
- **Delete** `--hq-duration-reduced-fade`, and both scrim blocks that read it.
- **Dialog and sheet scrims**, in the base rule with no media query: `animation-duration: max(var(--hq-duration-base), var(--hq-duration-fade-floor))`.
- **Toast enter** opts in, following the builder's combined-keyframe pattern: `animation-duration: max(var(--hq-duration-spring-gentle), var(--hq-duration-fade-floor))`. Under reduced motion `distance-sm` is 0, so only the opacity fade is left.
- **Result.** D2 (a) is once again the single change `duration-fade-floor: 0ms` in both reduced blocks, and the §8 check holds: the floor appears only as the second argument of `max()`.

### N6. Stacked labels swap without a double exposure (R6)

Spec §6 SaveIndicator "Motion" and §6 Button busy and done. NOW only if SaveIndicator or the busy stack is already in the branch; otherwise LATER.
- The outgoing word goes to `visibility: hidden` at once, with no transition.
- The incoming word animates opacity 0 → 1 at `max(var(--hq-duration-fast), var(--hq-duration-fade-floor))` with `--hq-ease-standard`.
- Never cross-fade two words in the same grid cell.

### N7. StatusChip shapes in forced colours (DEV-2)

Spec §7.1. Builder StatusChip (`7467e452`). In `@media (forced-colors: active)`:
- The status glyph element (only the glyph, never the chip text) gets `forced-color-adjust: none`.
- Filled shapes (dot, square, half ring, centre dot) get `background-color: CanvasText`.
- Ring outlines get `border-color: CanvasText`.
- The running arc keeps its transparent quarter.

### N8. Hue floor test (R9)

`packages/hq-ui` palette tests. For every preset, for light and for base dark, and for all ten hues, assert contrast ≥ 3.00 for:
- `hue-*` on `surface-raised`;
- `hue-*` on `surface`;
- `hue-*` on `hue-*-soft` composited over `surface-raised`.

The generator stops at 3.00–3.01, with no margin, so the test is what protects these pairs.

## LATER

| # | Change | Values | From |
| --- | --- | --- | --- |
| L1 | Hue derivation margin | §1.4 step 3: raise L until each pair reaches **3.05**, not 3:1. Republish the hex table | R9 |
| L2 | Hue assignment order | Export `HUE_ORDER = ['blue', 'amber', 'teal', 'pink', 'lime', 'coral', 'violet', 'green', 'cyan', 'grey']`, and have modules assign categories in this order. Minimum OKLab ΔE within the first five, across all six themes: 0.100. Over all nine chromatic hues it is 0.048 (lime/green) | R9 |
| L3 | Fade floor for skeleton-to-content and the save-word swap | `max(var(--hq-duration-fast), var(--hq-duration-fade-floor))`, opacity only (spec §5.3, not yet opted in on the branch) | R7 |
| L4 | Busy small toolbar buttons | Size-sm buttons keep their idle label while busy, and the spinner replaces the leading icon, so no width is reserved. The busy wording goes to the live region. Default-size buttons keep the grid stack | R12 |
| L5 | Disabled states in dark | A disabled field keeps the `field` fill with a `border-subtle` edge, instead of the lighter `control-disabled`. The check mark and switch thumb of a disabled control stay at ≥ 3:1 against their track in `text-disabled`, so a locked setting's value remains readable | R13 |
| L6 | Toast tone glyph | The toast's leading glyph reuses the StatusChip shapes (filled dot, half ring, square, ring with centre dot), and gets the N7 forced-colours rule | R14 |
| L7 | Float portals | Popover, Menu, Tooltip, Dialog and Sheet portal outside every `overflow: hidden` ancestor, so e3 and e4 shadows are not clipped to a rectangle | R11 |
| L8 | Sheet panel motion | The builder slides the panel by 100% (`motion.css` comment). The spec says `distance-lg` on spring-gentle with an opacity fade at `max(fast, fade-floor)`. Align the code, or amend §6 Sheet to the 100% slide with no fade floor | R7 |
| L9 | D7 contingency | If round 3 shows floats still read as cards in Harbor and Sage, the change is the r1 D7 (b) path (an editable "Menus and popovers" role). It is not made now | R10 |
