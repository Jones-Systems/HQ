# Round 2 critique — D1 Foundation (tokens and core components)

Status: Proposed, for the coordinator.

Critic: OV-F1b (Opus 5.5, xhigh). Read-only review.

Reviewed: `variations/d1-foundation/opus-r2/` ("Tempered Kit · round 2", producer `opus-r2`). Judged against `r1-d1-foundation.md`, `r1-d1-build-spec.md` and `r1-d1-round2-brief.md`. Builder context: `origin/design/hq-overhaul-b1-kit-20261201` at `556f410b`, read-only.

Last reviewed: 2026-12-01

## Verdict

**Converged on the build spec. Needs a short round 3 for the boards nobody drew.**

Round 2 does what the brief asked of the Opus producer:
- All 18 components and every token group, in light and all four dark palettes.
- The elevation ladder e0–e4.
- Four decision boards.
- Narrow sheets and two forced-colours sheets. These were Fable's job; Opus covered them.
- An honest list of the places where the build spec did not survive.

Every contrast number I recomputed matches (§1). All three deviations are justified. The three hard tests also held: no overlay fill lift, no global 90 ms cap, no line tabs. The builder's branch confirms them at `556f410b`.

What is still wrong:
- The D1 exemption is applied to stateful controls it does not cover (R1).
- In palettes the D1 default buys nothing visible (R2).
- The D5 board's numbers favour the default unfairly (R4).
- Segment hover competes with the selection (R5).
- The save-word cross-fade double-exposes (R6).
- The builder carries a second reduced-motion token (R7).
- The D4, D6 and D7 boards and the drop-spring test were not drawn. D7 shows a visible risk in Harbor (R10).

The NOW items in `r2-d1-build-delta.md` are safe to build before 13:30. D4, D6 and D7 cannot be ruled on from pictures until round 3.

## 1. Contrast claims: spot-recomputed

Method: WCAG 2.x relative luminance. Translucent roles are composited over the named surface first, with 8-bit rounding. Token values were read from `hq-tokens.css`, `r2-tokens.css` and `palettes.css` in the r2 folder.

I recomputed 33 pairs. **All 33 match `gen/measurements.md` and `rationale.md` to two decimals.** A selection:

| Pair | Recomputed | Claimed |
| --- | --- | --- |
| Light key-edge `#C3CBD8` on raised `#FFFFFF` | 1.63 | 1.63 |
| Light key-edge on surface `#FAFBFD` | 1.58 | 1.58 |
| Light border-control `#7A889E` on canvas `#ECEFF4` / surface / raised | 3.12 / 3.47 / 3.59 | 3.12 / 3.47 / 3.59 |
| Light text-subtle `#606D82` on canvas `#ECEFF4` | 4.55 | 4.55 |
| Light text on key-pressed `#ECF0F5` | 12.62 | 12.62 |
| Light text on control (D1 alt label) | 12.76 | 12.76 |
| Light danger-on-soft on danger-soft (10%) over raised | 5.09 | 5.09 |
| Light tooltip-muted on tooltip-bg | 7.70 | 7.70 |
| Light focus on selected | 4.94 | 4.94 |
| Light segment thumb `#D7E2F5` vs control / vs sunken (DEV-1) | 1.15 / 1.17 | 1.15 / 1.17 |
| Light key thumb (D5 alt) vs control / vs sunken | 1.13 / 1.11 | 1.13 / 1.11 |
| Warm Graphite key-edge (65% of `#9C9389`) on raised `#4A4540` | 2.17 | 2.17 |
| Warm Graphite border-control on raised | 3.13 | 3.13 |
| Warm Graphite text on key / key-pressed | 8.09 / 5.71 | 8.09 / 5.71 |
| Warm Graphite danger on raised | 4.63 | 4.63 |
| Warm Graphite focus on raised / on selected | 5.34 / 4.63 | 5.34 / 4.63 |
| Warm Graphite teal `#1EB8AA` on its 18% tint over raised | 3.01 | 3.00–3.01 |
| Warm Graphite thumb vs control (spec) / vs sunken (DEV-1) | 1.10 / 1.71 | 1.10 / 1.71 |
| Warm Graphite on-accent on border-control (switch off) | 5.70 | 5.70 |

Numbers r2 did not publish, which the findings below use:

| Pair | Light | Warm Graphite |
| --- | --- | --- |
| D5 alt: key-edge vs the sunken track (the alt thumb's boundary) | **1.47** | **2.84** |
| Toggle "on" (selected fill) vs raised | 1.31 | 1.15 |
| Key fill vs raised (what the key adds in dark) | 1.00 | 1.05 |
| Segment hover fill (`control-hover`) vs track / vs the selected thumb | 1.11 / **1.06** | — |
| text-selected vs text-muted (the selection's colour cue) | 2.51 | — |
| Minimum OKLab ΔE between hues: lime vs green, coral vs amber | 0.048, 0.058 | 0.048, 0.054 |

`measurements.md` prints "–" for the light minimum ΔE. The value is 0.048 (lime vs green), the same as in every palette.

## 2. Is the D1 exemption sound under WCAG 1.4.11?

**Yes, for identifying a labelled text button. No, as a blanket rule for every control that uses `key-edge`.**

SC 1.4.11 needs 3:1 for the visual information that identifies a component, and for the visual information that shows its state. The W3C Understanding document says that when a button's text identifies it, the button needs no visible boundary. Its text is covered by 1.4.3 instead, and here it measures at least 12.62:1 in light and at least 4.69:1 in palettes. So a 1.63:1 key edge on "Duplicate", "Cancel" or "Choose folder…" is conformant.

The exemption does not cover four things:
1. **State.** A toggle button (`aria-pressed`) or a filter chip has to show its on-state. In r2, a pressed toggle is the selected fill at 1.31:1 against raised (1.15 in Warm Graphite), plus weight 600, plus a text colour change of 2.51:1. The filter chip also adds a check glyph, which is enough. The toggle button has nothing else. The border round its on-state fill sits at 1.63, so the fill is the only boundary. → **R1.**
2. **Icon-only buttons.** Handled: the spec keeps `border-control` on IconButton, and r2 renders it that way.
3. **The Select trigger.** Its text is a value, not a label naming the control. It keeps 3:1, which is correct. The policy note must say so, so the trigger is not "simplified" onto the key look later.
4. **A chip's remove ×.** This is an icon-only target, so the glyph needs 3:1 against the chip fill. The policy note should list it.

Is it fair? The board shows both halves at the same size, in the same theme and with the same content. The default's label (14.45) and the alt's label (12.76) are both printed. It is fair. The rationale's one unsupported claim is in R3.

## 3. Findings

| # | Severity | Finding | Evidence | Fix (exact values are in the delta) |
| --- | --- | --- | --- | --- |
| R1 | High | **Toggle buttons have no 3:1 or non-colour state cue.** The pressed state is a fill at 1.31 (light) / 1.15 (Warm Graphite) against raised, plus weight. The key-edge exemption covers identifying the button, not its state (§2). Filter chips are fine because they add the ✓ | `kit.css:47`, `d1-board-*` toolbar, buttons sheets | A pressed toggle gets a 1px `border-control` edge, measured 3.59 light and 3.03–3.13 in palettes. That matches the selected card (tint plus ring) and is not a stripe. NOW |
| R2 | Medium | **In palettes, the D1 default buys nothing visible.** The key fill equals `control`, at 1.05 against raised. So the default and the alt differ only in the edge, 2.17 against 3.13. In `d1-board-dark.png` the two halves are almost identical. r1 framed D1 as "secondary buttons **in light**" | `d1-board-dark.png`, `d1-more-dark.png`, `palettes.ts:282` on the builder branch | Keep the exemption only in light. In base dark and palettes, `key-edge = border-control` (raised 3.03–4.14) and `key-edge-hover = border-control-hover`. This removes the policy dependence (rationale §12.5) in four of five themes at no visible cost. NOW |
| R3 | Low | **The D1 grouping claim is not shown.** Both toolbar halves have seven boxed items. The separator makes the groups, not the key. In the default, chips and action buttons share one key look. The real case for the default is lighter visual weight in light (baseline shot 031) | `d1-board-light.png` | Rationale fix only. The owner should rule on weight, not on grouping |
| R4 | Medium | **The D5 numbers are unfair to the alt.** The board compares fill against track only: 1.17 against 1.11. But the alt thumb carries key-edge and e1, and its edge-to-track contrast is 1.47 in light and 2.84 in Warm Graphite, more distinct than the default's 1.17 and 1.71. In `d5-board-light.png` the alt reads more clearly as a separate thumb | `d5-board-*.png`, §1 table | Keep the default. The reason is the single selection rule (r1 D5), not contrast. Correct the board's caption in round 3 |
| R5 | Medium | **Segment hover competes with the selection.** In light, the hover fill sits 1.11 from the track and 1.06 from the selected thumb, so a hovered segment looks like a second selection (`segmented-narrow-light`, "Default density" row). In Harbor the hover is brighter than the dark teal thumb (`choices-dark-harbor`). DEV-1 does nothing in light (1.15 → 1.17), so the light thumb stays a typographic selection | renders cited, §1 | Hover on an unselected segment changes text colour only: `segmented-bg-hover: transparent`, muted 5.62 → text. NOW. The light thumb treatment goes to round 3 |
| R6 | Medium | **The save-word cross-fade double-exposes.** In the D2 strips, "Saving…" and "Saved" overlap in one grid cell for 3–4 frames (16–48 ms) and are unreadable. The same happens at normal speed, because the fixed slot is a stack | `d2-board-*.png`, "Saving… → Saved" row | The outgoing word hides at once (`visibility`, no transition). Only the incoming word fades in, at `max(fast, fade-floor)`. Applies to the busy and done stack too. NOW if SaveIndicator is in scope by 13:30, otherwise LATER |
| R7 | Medium | **The builder carries a second reduced-motion token.** `--hq-duration-reduced-fade: 90ms` is declared at root, not in the reduced blocks, and times the dialog and sheet scrims (`motion.css:73-78`). Under D2 (a) the scrims would still fade at 90 ms, so the D2 switch is no longer one token. It also breaks the spec §8 check that the fade floor is used only inside `max()`. The builder has opted in only popover, tooltip and dialog. Spec §5.3 also opts in toast, skeleton-to-content and the save-word swap | builder `hq-tokens.css:106`, `motion.css:73-87` | Delete the token. Scrims use `max(var(--hq-duration-base), var(--hq-duration-fade-floor))`. Opt the toast in. NOW. Skeleton and save swap: LATER |
| R8 | Medium | **The builder's segmented control diverges from the spec in four places, confirmed at `556f410b`:** the track is `control` (DEV-1); items are `control-md − 2×3xs`, 22 px in compact density (DEV-3); the thumb glides on `base` + `standard`, not spring-snappy; tokens are named `segmented-*`, not `segment-*`. Note on DEV-3: 22 px passes WCAG 2.5.8 through its spacing exception, because the 24 px circle does not reach a neighbour. DEV-3 is justified by HQ's own `hit-min` rule, not by a WCAG failure | builder `controls.css:114-131`, `hq-tokens.css:346,498` | Apply DEV-1 and DEV-3, and switch the glide to spring-snappy. Rename the spec to `segmented-*`, since the code already ships it. Under DEV-3, segments use `focus-offset-inset` (−2px) so the ring hugs the 2px-inset thumb instead of overrunning the track by 4px. Rationale §4 already claims −2px; spec §4.1 says 2px. NOW |
| R9 | Medium | **Hue margins are zero, and light ΔE was not reported.** Hue-on-own-tint stops at exactly 3.00–3.01, so a different gamut clamp in `palettes.ts` can land at 2.99. The light minimum ΔE is 0.048 (lime/green), with coral/amber at 0.058. At 8 px these pairs blur: coral and amber read as one brown, and teal, green and cyan blur together in `chips-light` and `work-light` | §1, renders cited | NOW: a palette test asserting every hue at ≥ 3.00 on raised, on surface and on its own tint over raised, for each preset. LATER: an algorithm stop at 3.05, and an exported assignment order: blue, amber, teal, pink, lime, then coral, violet, green, cyan, grey. Within its first five hues, the minimum ΔE across all six themes is 0.100, against 0.048 for the whole set |
| R10 | High (open decision) | **D7 is still at risk, and the boards owed for D4, D6 and D7 were not drawn.** In Harbor, e1–e4 on raised share one fill and the 18% ring barely reads (`elevation-dark-harbor`). The popover and menu in `overlays-dark-harbor` read as nested cards; only the dialog separates, thanks to the scrim. No lifted-fill alternative or foreground table exists to show the cost of D7 (b). D4 and D6 have their numbers (`measurements.md`) but no pictures. The drop-spring test was not run: `motion-*` samples every 32 ms, crops the menu, shows the gentle and snappy springs as identical from 64 ms, and measures no overshoot | renders cited | Round 3 (brief) |
| R11 | Low | **Gallery captions disagree with what they show** — the class of fault the kit exists to remove. `feedback-*` says "six states" and shows seven. The toast column claims "at most 3 + earlier" and stacks five. In `work-light` the column counts disagree with the cards (Inbox 4 with 3 cards; header 14 items with 10 cards). `menu-narrow` says "8 px from window edge", but the menu sits about 26 px in. In `overlays-light` the Sheet measures about 340 px against the 380 claimed. The e3/e4 shadows are clipped to hard rectangles in `elevation-light` and `dialog-narrow-dark` | renders cited | Round 3 fixes the gallery. Kit rule (LATER): floats and dialogs portal outside every `overflow: hidden` ancestor |
| R12 | Low | **The busy stack inflates toolbars.** A stacked button keeps the busy label's width at rest: Duplicate is 113 px against 94 px unstacked. The Rest columns in `d1-board-*` and `button-narrow-*` show unstacked widths, so they understate real toolbar width | buttons sheets, `button-narrow-*` | LATER: small toolbar buttons keep their idle label while busy, and the spinner replaces the leading icon. That keeps the width with nothing reserved, and the live region announces "Duplicating…" |
| R13 | Low | **Disabled states in dark read wrongly.** A disabled field's fill is lighter than an enabled one, so it reads as raised. A disabled checkbox or switch that is on is barely distinguishable from one that is off (`fields-dark*`, `choices-dark*`). Disabled controls are exempt from 1.4.11, but a locked setting's value still has to be readable | renders cited | LATER: a disabled field keeps the `field` fill with a `border-subtle` edge, and the check or thumb of a disabled control keeps `text-disabled` at ≥ 3:1 against its track |
| R14 | Low | **The toast tone glyph collapses in forced colours.** Success and danger toasts both render as the same filled dot (`forced-*.png`). DEV-2 covered StatusChip only | `forced-light.png`, `forced-dark.png` | LATER: the toast's tone glyph reuses the StatusChip shapes and the DEV-2 rule |

What works and should not be "fixed" back:
- One SaveIndicator per scope.
- Busy widths proven equal (106/113/105/98/117 px).
- The Work sheet leaves all four columns visible.
- The toast sits clear of the sheet.
- Error toasts carry Retry and a close button, with no drain.
- Focus on Cancel in the alert dialog.
- Nine distinct StatusChip shapes, including in forced colours after DEV-2.
- Filled selection everywhere, with no stripes.
- Social loops frozen under both reduced-motion triggers.
- The modal sheet below 960 px.
- The menu flips at the viewport edge.

## 4. Deviations

| Dev | Verdict | Why |
| --- | --- | --- |
| DEV-1 `segment-track: {surface-sunken}` | **Accept** | Measured: palettes go from 1.02–1.10 to 1.61–1.80 (Warm Graphite 1.10 → 1.71, recomputed). Light gains nothing (1.15 → 1.17), so it is a palette fix, and the light thumb goes to round 3 (R5). Cost: in light, view switchers read as inset wells beside white fields (1.11:1) |
| DEV-2 StatusChip shapes, `forced-color-adjust: none`, redrawn in `CanvasText` | **Accept and extend** | Chromium drops background fills in forced colours, so four tones became one ring. The fix is scoped to the glyph, and the text stays system-coloured. Extend it to the toast tone glyph (R14) |
| DEV-3 segments fill the track height, with a 2px visual inset | **Accept** | Keeps HQ's own 24 px `hit-min` in compact density (22 → 26 px) at the same outer size. Pair it with the inset focus offset (R8). Not a WCAG 2.5.8 failure before the fix (R8) |

## 5. Owner decisions

| # | Decision | Recommended default | One-line rationale |
| --- | --- | --- | --- |
| D1 | Secondary buttons | **(a′) Key in light, with the more-contrast restore. In base dark and palettes, `key-edge` = `border-control`** | 1.4.11 permits a 1.63 edge on a labelled text button (§2). In dark the exemption buys nothing visible (R2), so use it only where it carries the visual win. Toggles need R1 |
| D2 | Reduced motion | **(b) 0 ms movement plus a 90 ms opt-in fade floor** | The boards show opacity only, with no translate or scale, under both triggers. A fade is not motion under SC 2.3.3. One token flips to (a), once R7 removes the builder's second token |
| D3 | `title-lg` | **20/28** | Neither size truncates at 1440. At 760, 22 px loses two more characters of the longest Work title. Weight 600 already gives the hierarchy |
| D4 | Light canvas | **`#ECEFF4` with `border-control` `#7A889E`** | Recomputed: canvas : surface 1.113, text-subtle 4.55, title-bar search edge 3.12 (today 2.97). Still no board; round 3 draws it |
| D5 | Segmented thumb | **(a) Filled thumb, on the DEV-1 track** | One selection rule across rail, nav, tabs and segments. Contrast does not favour (a): the alt's edge is 1.47 / 2.84 (R4). Hover must lose its fill (R5) |
| D6 | Domain hues | **(a) Kit hues on a 3:1 graphic, with the label in text colour** | Generated tables are complete for all six themes. Every palette hue is ≥ 3.81 on raised. Needs a hue order and a test margin (R9), and the board in round 3 |
| D7 | Dark float fill | **(a) Floats keep `raised` — provisional** | Every foreground pair passes. But Harbor floats read as nested cards (R10). Rule only after round 3 draws (b) with its foreground table |
| D8 | Typeface | **(a) Stack unchanged** | Out of scope for D1; decided separately |
| DEV-1 | Segment track | **Accept** | Palette thumbs go from invisible to 1.61–1.80. No cost to text: muted on the sunken track measures 5.72 in light and 8.63–9.06 in palettes |
| DEV-2 | Forced-colours status shapes | **Accept and extend to toasts** | Restores nine distinct shapes where fills are dropped |
| DEV-3 | Segment hit area | **Accept** | 26 px compact segments at the same look and outer size. Use the inset focus offset |
