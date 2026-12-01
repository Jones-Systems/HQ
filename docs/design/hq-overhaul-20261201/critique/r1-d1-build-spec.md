# Round 1 build spec — D1 Foundation (`packages/hq-ui`)

Status: Proposed. The kit builder implements this spec. Each owner decision applies its recommended default until the owner rules.

Purpose: The tokens, kit rules and test changes that turn the round-1 D1 recommendation (Tempered base plus Strata's measured rules) into a buildable change to `packages/hq-ui` and its token generator.

Owner: critic OV-F1 (round 1, area D1)

Inputs:
- `critique/r1-d1-foundation.md`: the recommendation (b), the decisions (c) and the defects (d).
- `variations/d1-foundation/opus-r1/` (Tempered).
- `variations/d1-foundation/fable-r1/` (Strata).
- Today's `packages/hq-ui/src/tokens/hq-tokens.json`, `src/palettes.ts` and `test/`.
- The generator `docs/design/hq-visual-system/tools/hq_tokens.py`.

Last reviewed: 2026-12-01

## How to read this spec

- **New** means an additive token or role. **Value change** means an existing token keeps its name and gets a new value. No existing token is renamed or removed.
- **[OWNER Dn]** marks a value that waits on owner decision Dn in the critique. The value shown is the recommended default; build it now. The alternative is written next to it, so a reversal is a value swap, not a redesign.
- "Palette" means the four dark presets that `paletteTokens()` writes inline on `<html>`. Every value it emits must be hex or `rgba()`, because `palettes.test.ts` rejects `color-mix()`.
- The token CSS (`hq-tokens.css`) may use `color-mix()` and `light-dark()`. Kit CSS (`hq-ui.css`, `feedback.css`, `nav.css`, `motion.css`) may not use raw colours, `opacity`, `filter`, or a transition that is not timed by `var(--hq-duration-…)` (`styles.test.ts`, `motion.test.ts`).

## Owner decisions applied

| # | Decision | Default built now | Where it lands | The other answer |
| --- | --- | --- | --- | --- |
| D1 | Secondary buttons in light | Soft key: white fill, sub-3:1 edge, e1, with the more-contrast restore | §1.2 key roles, §1.5, §6 Button | Keep today's refs (`control`, `border-control`); drop the key roles from the button tokens |
| D2 | Reduced motion | 0ms everywhere, plus an opt-in 90ms fade floor | §5.1, §5.4, §8 | `duration-fade-floor` stays 0ms in both blocks; `motion.test.ts` is unchanged |
| D3 | Title sizes | `title-lg` 20/28; `title` stays 17/24 | §3.2 | `title-lg` 22/28 |
| D4 | Light canvas | `#ECEFF4`, light `border-control` `#7A889E` | §1.1 | Keep `#F3F5F9` and `#8290A5` |
| D5 | Segmented thumb | Filled selection | §1.5, §6 SegmentedControl | `segment-thumb: {key}` plus e1 |
| D6 | Domain hues | Kit hues; the hue goes on a 3:1 graphic, the label stays in text colour | §1.4 | Omit §1.4; modules keep their own hues and use the on-soft rule |
| D7 | Dark float fill | Floats keep `raised` in palettes | §2 | An editable "Menus and popovers" palette role (palette-editor change) |
| D8 | Typeface | Stack unchanged | §3.2 | Separate packaging decision |

## 0. Ground rules for the builder

1. Every new colour role needs all four of these:
   - a JSON `color` entry with a literal hex or rgba value in both modes;
   - a place in `HQ_COLOR_ROLES`, in JSON order;
   - a computed value in `paletteTokens()` for every preset;
   - a contrast pair if it carries text or a required boundary (§1.6).
2. Component tokens remain `{role}` references only. The generator therefore re-declares them in `[data-hq-token-scope]` without extra work.
3. New token groups need generator support. These are `elevation`, `delay`, `layout`, `density-compact` and `component-more-contrast` (§9). Validate each group in `load()`, as the existing groups are validated.
4. The canonical copies under `docs/design/hq-visual-system/tokens/` are regenerated in the same change. `tokens.test.ts` checks them.
5. Do not port markup from the mock-ups. Both directions use inline `style=` attributes, which CSP `style-src 'self'` blocks. Port the class rules and tokens only.
6. Leave preserved content alone. Nothing in this spec styles `[data-hq-content]` or its children.

## 1. Colour

### 1.1 Value changes to existing roles

| Role | Today light / dark | New | Why |
| --- | --- | --- | --- |
| `canvas` | `#F3F5F9` / `#11151D` | light `#ECEFF4` **[OWNER D4]**; dark unchanged | Canvas-to-surface separation goes from 1.054 to 1.113. `text-subtle` still measures 4.55 on the canvas |
| `border-control` | `#8290A5` / `#7D8AA1` | light `#7A889E` **[OWNER D4]**; dark unchanged | 3.12:1 on the new canvas and 3.47:1 on the surface. Fields sitting on the canvas, such as title-bar search, keep a 3:1 edge |
| `scrim` | `rgba(24, 35, 54, 0.34)` / `rgba(0, 0, 0, 0.58)` | dark `rgba(4, 5, 8, 0.62)`; light unchanged | Palette-tinted scrim: shadow ink at 62% |

Value changes inside `paletteTokens()`:

| Output role | Today | New |
| --- | --- | --- |
| `surface-overlay` | `= raised` | unchanged **[OWNER D7]**. Lifting it fails 4.5:1 and 3:1 in every preset (critique, table 1) |
| `border-strong` | `= border` | `mix(border, text, 14%)` |
| `scrim` | `rgba(0, 0, 0, 0.5)` | `alpha(shadowInk, 0.62)` |

`mix(a, b, p)` means sRGB interpolation from a toward b by p, rounded to hex. `alpha(c, x)` means `rgba(c, x)`.

### 1.2 New neutral and structural roles

| Role | Light | Dark (JSON) | Palette value (computed) | Use |
| --- | --- | --- | --- | --- |
| `border-subtle` | `#E9EDF3` | `#2C3544` | `mix(border, raised, 45%)` | Dividers inside cards, menus and panels. Never a control boundary |
| `selected-hover` | `#CCD9F0` | `#394761` | `mix(selected, text, 7%)` | Hover on a selected row, tab or segment |
| `shadow-ink` | `#182336` | `#040508` | `mix(canvas, #000000, 74%)` | Colour of every dark shadow (§2) |
| `rim` | `rgba(255, 255, 255, 0)` | `rgba(237, 242, 250, 0.07)` | `alpha(text, 0.07)` | 1px top inner highlight on raised surfaces in dark |
| `ring-float` | `rgba(24, 35, 54, 0.07)` | `rgba(237, 242, 250, 0.18)` | `alpha(text, 0.18)` | The 1px ring on floats (e2–e4). The 18% figure is Strata's measured separation |
| `field` | `#FFFFFF` | `#151A23` | `= sunken` | Text field, select trigger and checkbox fill |
| `key` | `#FFFFFF` | `#2A3444` | `= control` | Secondary button and chip at rest **[OWNER D1]** |
| `key-hover` | `#F6F8FB` | `#333E50` | `= controlHover` | |
| `key-pressed` | `#ECF0F5` | `#3C495D` | `= controlPressed` | |
| `key-edge` | `#C3CBD8` | `rgba(125, 138, 161, 0.65)` | `alpha(controlBorder, 0.65)` | Below 3:1 on purpose: a labelled text button needs no boundary under WCAG 1.4.11. Restored under more contrast (§7.2) |
| `key-edge-hover` | `#A9B3C3` | `#7D8AA1` | `= controlBorder` | |
| `tooltip-bg` | `#1D2532` | `#3C4554` | `mix(raised, text, 10%)` | Tooltip fill. Inverse in light, lifted in dark |
| `tooltip-fg` | `#F3F6FA` | `#EDF2FA` | `= text` | |
| `tooltip-muted` | `#AEB8C8` | `#D4DCE8` | `mix(muted, text, 50%)` | Shortcut hint inside a tooltip. Fixes defect 5 (4.28:1 in Sage) |

Measured `tooltip-muted` on `tooltip-bg`: light 7.70. Base dark 7.00, Slate 5.42, Warm Graphite 5.49, Harbor 5.42, Sage 4.96.

### 1.3 Status and accent roles

| Role | Light | Dark (JSON) | Palette value | Use |
| --- | --- | --- | --- | --- |
| `success-on-soft` | `#16754B` | `#A1E5C7` | `mix(success, #FFFFFF, 42%)` | Text on `success-soft` |
| `warning-on-soft` | `#8A5500` | `#F6D499` | `mix(warning, #FFFFFF, 42%)` | Text on `warning-soft` |
| `danger-on-soft` | `#BB2E1D` | `#FFB4AB` | `mix(danger, #FFFFFF, 42%)` | Text on `danger-soft` |
| `info-on-soft` | `#2156B5` | `#BDD8FF` | `mix(info, #FFFFFF, 42%)` | Text on `info-soft` |
| `accent-on-soft` | `#285BB5` | `#CBDFFF` | `mix(accentText, #FFFFFF, 42%)` | Text on `accent-soft` and `accent-soft-hover` |
| `success-edge` | `rgba(22, 117, 75, 0.34)` | `rgba(93, 211, 158, 0.34)` | `alpha(success, 0.34)` | 1px edge on a success chip or notice |
| `warning-edge` | `rgba(138, 85, 0, 0.38)` | `rgba(240, 181, 79, 0.38)` | `alpha(warning, 0.38)` | |
| `danger-edge` | `rgba(187, 46, 29, 0.36)` | `rgba(255, 125, 110, 0.36)` | `alpha(danger, 0.36)` | |
| `info-edge` | `rgba(33, 86, 181, 0.34)` | `rgba(141, 187, 255, 0.34)` | `alpha(info, 0.34)` | |
| `accent-soft-hover` | `rgba(40, 91, 181, 0.14)` | `rgba(166, 199, 255, 0.18)` | `alpha(accent, 0.18)` | Hover on an `accent-soft` fill |

Today's palettes fail status text on its own soft tint, at 3.6–4.4:1 (critique, table 2). With `*-on-soft` it measures 4.59–5.40. The edge roles replace the `color-mix()` calls that modules write today.

### 1.4 Domain hues **[OWNER D6]**

This adds 20 roles: `hue-{coral, amber, lime, green, teal, cyan, blue, violet, pink, grey}` and `hue-{name}-soft`.

| Hue | Light | Base dark | Warm Graphite (example palette output) |
| --- | --- | --- | --- |
| coral | `#A4421D` | `#C96340` | `#F48A66` |
| amber | `#8D520F` | `#B8732D` | `#E09855` |
| lime | `#456D13` | `#648E39` | `#87B45F` |
| green | `#187040` | `#39945E` | `#61BA81` |
| teal | `#0B6B62` | `#089387` | `#1DB8A9` |
| cyan | `#0F6984` | `#088EB2` | `#34B1D9` |
| blue | `#2B5CC4` | `#4A7EE9` | `#7AA7FF` |
| violet | `#6A3FC4` | `#8F69F1` | `#B09AFE` |
| pink | `#B02A68` | `#D54E87` | `#FE79AD` |
| grey | `#5B6470` | `#7B8491` | `#9FA9B6` |

- **Soft tints.** `hue-{name}-soft` is `alpha(hue, 0.12)` in light and `alpha(hue, 0.18)` in dark and in palettes.
- **Palette derivation**, in `paletteTokens()`:
  1. Start from the base-dark hue in OKLCH.
  2. Set chroma C = max(C₀, 0.12). Grey is the exception and keeps C₀.
  3. Raise L in steps of 0.005 until the hue reaches 3:1 against `raised`, against `surface`, and against its own 18% tint composited over `raised`.
  4. Clamp chroma into sRGB at each step.
  5. Emit hex.
- **Usage rule.** A hue colours a graphic only: an 8px dot (`--hq-size-dot`), an icon, a 2px hairline, a calendar block's edge or a chart mark. The label next to it uses `--hq-text` (or `--hq-text-muted`), and a hue soft tint may sit behind that label. A hue never carries meaning on its own: a word or icon always goes with it.
- **Why not coloured text?** In dark, label text on its own tint at 4.5:1 pushes every hue to OKLCH L 0.87–0.95. At that lightness the hues become near-identical pastels: blue against violet is 1.003:1 in Warm Graphite under Strata's recipe. The graphic recipe keeps the minimum ΔE between hues at 0.047–0.048 (critique, table 3).
- **Who maps categories.** Modules map their categories onto the ten hues: Work labels, Social platforms, calendar sources. The mapping tables belong to layer D, not this spec.

If D6 is answered (b), omit this section and add nothing else.

### 1.5 Component tokens

Changed references. Names are kept; only the value behind them changes.

| Token | Today | New |
| --- | --- | --- |
| `input-bg` | `{surface-sunken}` | `{field}` |
| `button-secondary-bg` | `{control}` | `{key}` **[OWNER D1]** |
| `button-secondary-bg-hover` | `{control-hover}` | `{key-hover}` **[OWNER D1]** |
| `button-secondary-bg-pressed` | `{control-pressed}` | `{key-pressed}` **[OWNER D1]** |
| `button-secondary-edge` | `{border-control}` | `{key-edge}` **[OWNER D1]** |
| `button-secondary-edge-hover` | `{border-control-hover}` | `{key-edge-hover}` **[OWNER D1]** |

`card-edge` stays `{border-strong}`, and `card-edge-selected` stays `{accent-strong}`.

New component tokens:

| Token | Ref | Token | Ref |
| --- | --- | --- | --- |
| `divider` | `{border-subtle}` | `chip-bg` | `{key}` |
| `float-bg` | `{surface-overlay}` | `chip-bg-hover` | `{key-hover}` |
| `float-ring` | `{ring-float}` | `chip-edge` | `{key-edge}` |
| `card-bg-selected` | `{accent-soft}` | `kbd-bg` | `{key}` |
| `check-bg` | `{field}` | `kbd-edge` | `{border-strong}` |
| `check-edge` | `{border-control}` | `segment-track` | `{control}` |
| `check-bg-checked` | `{accent}` | `segment-thumb` | `{surface-selected}` **[OWNER D5]** (b: `{key}`) |
| `check-fg` | `{on-accent}` | `switch-track-off` | `{border-control}` |
| `danger-ghost-fg` | `{danger}` | `switch-track-on` | `{accent}` |
| `danger-ghost-bg-hover` | `{danger-soft}` | `switch-thumb` | `{on-accent}` |

### 1.6 Contrast pairs to add

These go in the JSON `contrast` list and, where they involve palette-derived roles, in a new `PALETTE_DERIVED_CONTRAST_PAIRS`. Its pairs are measured on `paletteTokens()` output, so the palette editor's weakest-contrast warning also covers derived roles. Strata's report missed the status-on-soft failure precisely because it checked derived roles only for the palettes.

| Foreground | On | Min |
| --- | --- | --- |
| `success-on-soft`, `warning-on-soft`, `danger-on-soft`, `info-on-soft` | its own `*-soft@surface-raised` | 4.5 |
| `accent-on-soft` | `accent-soft@surface-raised`, `accent-soft-hover@surface-raised` | 4.5 |
| `tooltip-fg`, `tooltip-muted` | `tooltip-bg` | 4.5 |
| `text`, `text-subtle` | `field` | 4.5 |
| `text` | `key`, `key-hover`, `key-pressed` | 4.5 |
| `text-selected` | `selected-hover` | 4.5 |
| `danger` | `surface`, `surface-raised` (danger-ghost button) | 4.5 |
| `text` | each `hue-*-soft@surface-raised` | 4.5 |
| `border-control` | `field`, `canvas`, `surface` | 3 |
| each `hue-*` | `surface-raised`, `surface`, its own `hue-*-soft@surface-raised` | 3 |
| `on-accent` | `border-control` (switch thumb on the off track) | 3 |

Exempt by policy, recorded as a `"policy"` note beside the pairs so nobody "fixes" them back: `key-edge`, `border-subtle`, `ring-float` and `rim`. These are decorative, or edges of labelled controls. Fields, checkboxes, radios, switch tracks and icon-only buttons keep 3:1.

## 2. Elevation

New JSON group `elevation`, with entries `{ "value": "…", "use": "…" }`. The generator emits `--hq-elev-N: <value>;` once in `:root` and once more in `[data-hq-token-scope]`. The values use `light-dark()` inside the shadow colours, as `modules/work/theme/work-theme.css:57-58` already does. That way one declaration serves both schemes, and a palette-preview subtree picks up its own `shadow-ink` and `float-ring`.

```css
--hq-elev-0: none;
--hq-elev-1:
  0 1px 1px light-dark(rgb(24 35 54 / 0.05), color-mix(in srgb, var(--hq-shadow-ink) 45%, transparent)),
  0 1px 3px light-dark(rgb(24 35 54 / 0.06), color-mix(in srgb, var(--hq-shadow-ink) 30%, transparent)),
  inset 0 1px 0 var(--hq-rim);
--hq-elev-2:
  0 0 0 1px var(--hq-float-ring),
  0 2px 4px light-dark(rgb(24 35 54 / 0.05), color-mix(in srgb, var(--hq-shadow-ink) 35%, transparent)),
  0 10px 24px light-dark(rgb(24 35 54 / 0.10), color-mix(in srgb, var(--hq-shadow-ink) 50%, transparent)),
  inset 0 1px 0 var(--hq-rim);
--hq-elev-3:
  0 0 0 1px var(--hq-float-ring),
  0 4px 10px light-dark(rgb(24 35 54 / 0.06), color-mix(in srgb, var(--hq-shadow-ink) 40%, transparent)),
  0 24px 56px light-dark(rgb(24 35 54 / 0.18), color-mix(in srgb, var(--hq-shadow-ink) 62%, transparent)),
  inset 0 1px 0 var(--hq-rim);
--hq-elev-4:
  0 0 0 1px var(--hq-float-ring),
  0 6px 12px light-dark(rgb(24 35 54 / 0.08), color-mix(in srgb, var(--hq-shadow-ink) 45%, transparent)),
  0 28px 60px light-dark(rgb(24 35 54 / 0.22), color-mix(in srgb, var(--hq-shadow-ink) 70%, transparent)),
  inset 0 1px 0 var(--hq-rim);
```

These are Tempered's light values. The one change is that all float rings use `float-ring`, which is 0.07 in light where Tempered had 0.05–0.07. Dark uses palette-tinted ink, the rim, and Strata's 18% float ring.

- **Aliases (value change).** In the JSON, `shadow-raised` becomes `var(--hq-elev-1)` in both modes, `shadow-overlay` becomes `var(--hq-elev-2)` and `shadow-drag` becomes `var(--hq-elev-4)`. They are still emitted in the three scheme blocks, so the "three appearances" check in `tokens.test.ts` still holds. Kit CSS uses `--hq-elev-*` directly. Dark cards gain a soft shadow and the rim, where today they have `none`.
- **Mapping:**

  | Level | Used for |
  | --- | --- |
  | e0 | Canvas, nav, surface, sunken, rows, chips |
  | e1 | Cards and secondary buttons **[OWNER D1]**. The segmented thumb only under D5 (b) |
  | e2 | Menus, popovers, the select listbox and tooltips |
  | e3 | Dialogs, sheets and toasts |
  | e4 | The item being dragged |

- **Dark float fill [OWNER D7].** In palettes, `surface-overlay = raised`. Floats separate from cards by ring, rim and shadow, never by a lighter fill. Base dark keeps its existing `#283242`.
- **No animated shadow.** `box-shadow` never appears in a `transition-property` list. Elevation changes are discrete. A card on hover transitions `border-color` to `--hq-border-strong` at `--hq-duration-fast`. The kit's style test bans `opacity` in rules, so the pseudo-element cross-fade is not available.

## 3. Shape, type, spacing and density

### 3.1 Radius

| Token | Today | New |
| --- | --- | --- |
| `radius-hairline` | none | **New** 2px. Bars, indicators, now-line, splitter grip |
| `radius-xs` | 3px | **4px**. Keycaps, skeleton text, checkbox |
| `radius-sm` | 5px | **6px**. Chips, menu items, tooltips, segmented thumb |
| `radius-md` | 7px | **8px**. Equal to `control` |
| `radius-control` | 8px | Unchanged (identity; asserted in `styles.test.ts`) |
| `radius-lg` | 10px | Unchanged. Cards, menus, popovers, toasts |
| `radius-sheet` | 12px | Unchanged. Workspace sheet, side sheet |
| `radius-dialog` | none | **New** 14px |
| `radius-pill` | 999px | Unchanged |

**Semantic aliases (new).** Each is a JSON value that is a `var()` reference:

| Alias | Points to |
| --- | --- |
| `radius-item` | `sm` |
| `radius-chip` | `sm` |
| `radius-thumb` | `sm` |
| `radius-popover` | `lg` |
| `radius-card` | `lg` |
| `radius-panel` | `lg` |

**Concentric rule.** Inner radius = max(`radius-xs`, outer − inset). A menu is 10 − 4 = 6, so its items use `item`. A segmented control is 8 − 2 = 6, so its thumb uses `thumb`.

### 3.2 Type

| Token | Value | Status |
| --- | --- | --- |
| `type-title-lg` | 600 20px/28px sans, tracking −0.012em | **New [OWNER D3]** (alternative: 22/28). Page titles, one per page |
| `type-title` | 600 17px/24px, −0.01em | Unchanged **[OWNER D3]**. Panel and dialog titles |
| `type-body-strong` | 600 13px/20px, 0 | **New**. Card titles in dense lists; emphasis inside body text |
| `type-mono` | 400 11px/16px mono, 0 | **New**. IDs, hex values, paths, keycaps. Never for prose |
| `type-rail` | 500 **11px**/12px, 0.01em | Value change: 10.5px → 11px, which removes the half-pixel size |
| `type-eyebrow` | **600 11px**/14px, **0.07em** | Value change: 10.5px/500/0.08em → 11px/600/0.07em, because uppercase needs the weight |
| `font-numeric` | `tabular-nums lining-nums` | **New**, in the `font` group, so it emits as `--hq-font-numeric`. Use it as `font-variant-numeric` on counts, times, dates, sizes and coordinates |

`display`, `heading`, `body`, `small`, `label` and `meta` are unchanged. The typeface stack is unchanged **[OWNER D8]**.

### 3.3 Spacing, sizes and borders

New group `layout`, emitted as `--hq-{name}`:

| Token | Value |
| --- | --- |
| `pad-control-x` | 12px |
| `pad-card` | 12px |
| `pad-panel` | 16px |
| `gap-section` | 24px |
| `gutter-page` | 32px |
| `border-width` | 1px |
| `border-width-strong` | 2px (focus and drop targets only; never a selection stripe) |

New entries in the existing `size` group:

| Token | Value |
| --- | --- |
| `row` | 32px |
| `row-menu` | 28px |
| `calendar-hour` | 48px (must equal `CALENDAR_HOUR_HEIGHT`; add a test) |
| `check` | 16px |
| `switch-width` | 30px |
| `switch-height` | 18px |
| `switch-thumb` | 12px |
| `dot` | 8px |
| `chip` | 24px |
| `tooltip-max` | 240px |
| `sheet` | 380px |
| `dialog` | 440px |
| `dialog-wide` | 560px |
| `toast` | 360px |
| `focus-offset-field` | 1px |
| `focus-offset-inset` | −2px |

### 3.4 Compact density

New group `density-compact`, emitted under `[data-hq-density="compact"]`. Type does not change.

| Token | Default | Compact |
| --- | --- | --- |
| `size-control-sm` | 24px | 24px. Tempered's 22px is below `--hq-size-hit-min` (24px, WCAG 2.5.8) |
| `size-control-md` | 30px | 26px |
| `size-control-lg` | 36px | 32px |
| `size-row` | 32px | 28px |
| `size-row-menu` | 28px | 24px |
| `pad-card` | 12px | 10px |
| `pad-panel` | 16px | 12px |
| `gap-section` | 24px | 16px |

`size-calendar-hour` stays out of compact until `TimeGrid` reads the token instead of its JS constant. The shell owns the attribute and its setting; the kit only honours it.

## 4. Focus and selection

### 4.1 Focus

- **One ring everywhere:** `outline: var(--hq-size-focus-width) solid var(--hq-focus)` on `:focus-visible`.
- **Offsets:**

  | Offset token | Value | Used on |
  | --- | --- | --- |
  | `--hq-size-focus-offset` | 2px | Buttons, chips, switches, checkboxes, radios, tabs and segments |
  | `--hq-size-focus-offset-field` | 1px | Text fields and select triggers. The 3:1 edge stays and the ring sits just outside it |
  | `--hq-size-focus-offset-inset` | −2px | Rows and items inside menus, listboxes, lists and scroll containers, where an outer ring would clip |

- **No extras.** No halo, no glow, and no transition on `outline` or `outline-offset`. This rejects Strata's animated ring (defect 21).
- **Focus and selection together.** A focused selected item shows both its fill and the ring.
- **Forced colours.** `outline-color: Highlight`, as today.

### 4.2 Selection

- **One treatment.** Selected means the filled plane `--hq-selected-bg`, with `--hq-selected-fg` and weight 600 on labels. This applies to the rail, nav, tabs, segmented controls, toggle buttons and the menu row under the keyboard.
- **Hover on selected** uses `--hq-selected-hover`.
- **Never** a stripe, underline, side bar or check-only selection (`styles.test.ts:59-66`). Tempered's line tabs are not built; an in-panel tab row is the quiet pill-tab variant with no track fill.
- **Glide.** The rail, tabs and segmented controls each have one measured indicator, which moves on `var(--hq-duration-spring-snappy) var(--hq-ease-spring-snappy)` (transform and width). Nav rows jump, because they scroll and nest, and a glide across disclosure groups reads as noise. Under reduced motion every indicator jumps.
- **Cards.** A selected card has `--hq-card-bg-selected` plus `box-shadow: 0 0 0 var(--hq-border-width-strong) var(--hq-card-edge-selected), var(--hq-elev-1)`. When the card also has focus, the focus ring sits outside at offset 2.
- **Menu items.** In a checked menu item, the check glyph is in `--hq-accent-text` and the label stays at weight 400. The check marks a value, not a location.

## 5. Motion

### 5.1 Tokens

Unchanged: the five durations (60 / 90 / 160 / 240 / 360ms), `ease-standard`, `ease-exit`, `ease-enter`, `ease-spring` (today's curve, for existing callers), the distances `sm`, `md` and `lg`, `scale-press` 0.97, `scale-enter` 0.96 and `stagger` 28ms.

New entries in the `motion` group:

| Token | Value | Reduced |
| --- | --- | --- |
| `duration-spring-snappy` | 220ms | 0ms |
| `duration-spring-gentle` | 320ms | 0ms |
| `duration-fade-floor` | 0ms | **90ms** **[OWNER D2]** (a: 0ms) |
| `ease-emphasized` | `cubic-bezier(0.3, 0, 0, 1)` | none |
| `ease-spring-snappy` | `linear(0, 0.072, 0.218, 0.375, 0.519, 0.638, 0.733, 0.806, 0.86, 0.9, 0.93, 0.95, 0.965, 0.976, 0.983, 0.989, 0.992, 0.995, 0.996, 0.997, 0.998, 0.999, 1)` | none |
| `ease-spring-gentle` | `linear(0, 0.052, 0.17, 0.316, 0.463, 0.598, 0.712, 0.804, 0.875, 0.927, 0.963, 0.988, 1.002, 1.011, 1.014, 1.015, 1.014, 1.012, 1.01, 1.008, 1.006, 1.004, 1)` | none |
| `motion-distance-xs` | 2px | 0px |
| `motion-scale-popover` | 0.98 | 1 |
| `motion-scale-lift` | 1.02 | 1 |

- **Snappy** is Tempered's critically damped spring (ζ 1.0, no overshoot).
- **Gentle is retuned.** It is sampled from a damped spring with ζ 0.8: 1.5% peak, settled to within 0.4% at the last sample. Tempered's gentle curve (ζ 0.74, 3%) is just over the research cap of bounce ≤ 0.2 (ζ ≥ 0.8).
- **Not built:** the 7% and 8% lift and bounce springs, the semantic `--hq-motion-*` pairs (they fail the `var(--hq-duration-` check), and a `stagger-max` CSS token (the cap of 8 stays in JS).
- **JS mirrors.** `MOTION_DURATIONS` and `MOTION_EASINGS` gain `spring-snappy`, `spring-gentle`, `fade-floor` and `emphasized`, keyed so that `duration-${name}` and `ease-${name}` match the JSON (`motion.test.ts:30-33`).

### 5.2 Waiting thresholds

New group `delay`, emitted as `--hq-delay-*`. It is never reduced, because waiting is not motion. Mirror it as `HQ_DELAYS` in TS, with a test that the two match.

| Token | Value | Rule |
| --- | --- | --- |
| `delay-tooltip` | 500ms | First tooltip |
| `delay-tooltip-skip` | 300ms | Another tooltip opened within this window shows at once |
| `delay-skeleton` | 200ms | Loads faster than this show nothing |
| `delay-busy` | 300ms | A busy spinner or "Saving…" appears only after this |
| `delay-busy-hold` | 600ms | Once shown, busy stays at least this long |
| `delay-saved-settle` | 2400ms | "Saved" shows in text colour, then settles to subtle |
| `delay-long-load` | 10000ms | Loading adds "Still loading" and Cancel |

### 5.3 Which curve goes where

| Interaction | Transform or size | Opacity or colour | Reduced |
| --- | --- | --- | --- |
| Hover and press colour | none | `fast` + `standard` | 0ms |
| Press scale | `scale-press`: down `instant`, up `fast` | none | none |
| Switch thumb, checkbox mark | `spring-snappy` + `ease-spring-snappy` | fill at `fast` | Jump |
| Indicator glide (rail, tabs, segmented) | `spring-snappy` + `ease-spring-snappy` | none | Jump |
| Menu, popover or listbox open | `scale-popover` → 1 plus `distance-xs`, at `spring-gentle` + `ease-spring-gentle` | `max(fast, fade-floor)` + `standard` | Fade only, 90ms |
| Menu, popover or listbox close | none | `max(fast, fade-floor)` + `exit` | Fade only, 90ms |
| Tooltip | none | in `max(fast, fade-floor)`, out `max(instant, fade-floor)` | Fade only, 90ms |
| Dialog open | `scale-enter` → 1 plus `distance-md`, at `slow` + `enter` | `max(slow, fade-floor)` | Fade only, 90ms |
| Dialog close | `scale-popover`, at `base` + `exit` | `max(base, fade-floor)` | Fade only, 90ms |
| Sheet open | `distance-lg` on the inline axis, at `spring-gentle` | `max(fast, fade-floor)` | Fade only, 90ms |
| Sheet close | `base` + `exit` | `max(base, fade-floor)` | Fade only, 90ms |
| Toast in | `distance-sm`, at `spring-gentle` | `max(fast, fade-floor)` | Fade only, 90ms |
| Toast out | slot height at `base` + `exit` | `max(base, fade-floor)` | Fade only; height 0ms |
| Skeleton to content; save-word swap | none | `max(fast, fade-floor)` + `standard` | Fade only, 90ms |
| Drag pickup | `scale-lift`, at `spring-snappy`; e4 applied discretely | none | Scale 1 |
| Drop settle | `base` + `ease-spring-gentle` (160ms, matching the research's drop settle) | none | Jump |
| Layout moves (column resize, reorder FLIP) | `slow` + `emphasized` | none | Jump |

Exits run at about half the enter time or less. Nothing animates `box-shadow`, `filter` or `backdrop-filter`. Keyboard-repeat actions never animate.

### 5.4 Reduced motion **[OWNER D2]**

- **Triggers.** The OS query and `<html data-hq-motion="reduce">` set identical values. The generator already emits `motion-reduced` in both blocks; the new keys join that list.
- **What collapses.** Every duration, distance and scale collapses to 0ms, 0px or 1. The one exception is `duration-fade-floor`, which becomes 90ms.
- **Using the fade floor.** A fade that should survive reduced motion is timed `max(var(--hq-duration-X), var(--hq-duration-fade-floor))`, and only on opacity. Transform and size keep the plain duration and the distance and scale tokens, so under reduced motion they reach their end state at once.
- **Opt-in list:** Menu, Popover, Select listbox, Tooltip, Dialog, Sheet, Toast, the skeleton-to-content swap and the SaveIndicator word swap.
- **Not opted in:** nav, list glides, collapse, page transitions and every loop.
- **JS.** `motion.ts` gains `fadeDuration(name) = Math.max(motionDuration(name), prefersReducedMotion() ? MOTION_FADE_FLOOR_REDUCED_MS : 0)`, where `MOTION_FADE_FLOOR_REDUCED_MS = 90` mirrors the JSON.
- **Presence.** It gains a `reducedFade` prop, default false. With the prop set and reduced motion on, Presence keeps its exit phase, drops transform keyframes, times opacity by the fade floor, and unmounts on `animationend` (or the existing fallback timer). Without the prop it unmounts at once, which is today's behaviour and today's test.
- **Loops.** Module loops timed by tokens (`sx-breathe`, `sd-live`, `rh-pulse`, `wk-done-pop`) stay frozen, because their durations stay 0ms. This is why Tempered's global 90ms cap is not built (defect 2). The spinner (2.4s) and skeleton sheen (none) keep today's rules.
- **Under D2 (a)**, `duration-fade-floor` is 0ms in both blocks and everything else in this section still holds.

## 6. Components

The format for each component: what it is today, then its anatomy, tokens, states, motion and accessibility. "New" means the kit has no component of that name today.

### Button (exists: `Button`, `IconButton`)

- **Variants.** `primary`, `secondary`, `ghost`, `danger`, plus a new `danger-ghost`.
- **Sizes.**

  | Size | Height | Horizontal padding |
  | --- | --- | --- |
  | `md` | `--hq-size-control-md` (30px) | `--hq-pad-control-x` |
  | `sm` | `--hq-size-control-sm` (24px) | `--hq-space-sm` |

  Every size uses `--hq-radius-control`, and `.hq-btn--sm` sets no radius (asserted in the tests). Label type is `label`, 12/16 at weight 500.
- **Primary.** Accent fill, `on-accent` label and the inset 1px `accent-edge`, as today. Hover uses `accent-hover`, pressed `accent-pressed`. No sheen and no gradient (rejected in both directions).
- **Secondary [OWNER D1].** Fill `button-secondary-bg` (key), a 1px inset `button-secondary-edge`, and `--hq-elev-1`. Hover changes both fill and edge. Press uses `key-pressed`; the shadow stays the same.
- **Ghost.** As today.
- **Danger.** As today.
- **Danger-ghost.** Transparent, with `danger-ghost-fg` text. Hover fills `danger-ghost-bg-hover` and the text becomes `danger-on-soft`. Use it for destructive actions inside menus and sheets that already ask for confirmation, or that can be undone.
- **Disabled.** As today; no shadow.
- **Toggle (`aria-pressed`).** Selected fill, as today.
- **Press.** `transform: scale(var(--hq-motion-scale-press))`, down at `instant` and up at `fast`, as today.
- **Busy** (owned by `useAsyncAction` and `Button`):
  1. When an action starts, nothing changes for `delay-busy` (300ms).
  2. After that, `aria-busy="true"` is set and a spinner replaces the leading icon, or is added before the label.
  3. Busy then holds for at least `delay-busy-hold` (600ms).
  4. The label stays. The idle and busy labels sit in one grid cell (`grid-area: 1/1`) and the hidden one gets `visibility: hidden`, so the width never changes (defect 9).
  5. A busy button ignores activation but stays focusable (`aria-disabled`, not `disabled`).
- **Done.** Optional `doneLabel`: on success, show a check icon and that word for `delay-saved-settle`, then return to idle. Never for destructive actions.
- **IconButton.** Square, 30px or 24px, ghost by default. If it is given a visible boundary, the edge is `border-control` (3:1), not `key-edge`, because an icon-only control has no label to identify it. It always has `aria-label` and a Tooltip.
- **Forced colours.** `border: 1px solid ButtonText` (today's block). Pressed and toggled buttons use the `Highlight` outline.

### TextField (new)

- **Anatomy.** A label above the field (`label` type, `text`), the field, then a help or error line below (`small`).
- **Field.** Height `control-md` or `control-sm`. Fill `input-bg` (field), a 1px `input-edge` (`border-control`, 3:1) and `--hq-radius-control`. Inline padding `--hq-pad-control-x`. Text in `body`. Placeholder in `text-subtle`.
- **States.**

  | State | Treatment |
  | --- | --- |
  | Hover | Edge `border-control-hover` |
  | Focus | Ring at `focus-offset-field`; the edge stays |
  | Invalid | Edge `input-edge-invalid`, `aria-invalid`, `FieldError` below with a danger glyph and a word |
  | Disabled | Fill `control-disabled`, edge `border`, text `text-disabled` |
  | Read-only | Fill `surface-sunken`, no edge, text `text`. Not dashed (defect 8) |

- **Adornments.** A leading icon (`icon-sm`, `text-muted`) and a trailing clear button (an `sm` IconButton). Units in `font-numeric`.
- **Motion.** Edge colour changes at `fast`. Nothing else moves.

### Select (new)

- **Trigger.** Built like TextField, with a trailing chevron (`icon-sm`, `text-muted`). The value text is `text`; with no value, the placeholder is `text-subtle`.
- **Listbox.** A Popover with `role="listbox"`: `float-bg`, `--hq-elev-2`, `--hq-radius-popover`, 4px inset. It is at least as wide as the trigger and at most 320px.
- **Options.** `size-row-menu` rows with `radius-item`. The active option uses the selected fill. The chosen option shows a check in `accent-text`.
- **Keyboard.** Type-ahead, Home and End. Esc closes and returns focus to the trigger.
- **Motion.** Popover motion (§5.3).
- **Forced colours.** Listbox `border: 1px solid CanvasText`. Active option `Highlight` / `HighlightText`.

### Checkbox (new)

- **Box.** `size-check` (16px), `radius-xs`, fill `check-bg` and a 1px `check-edge` (3:1).
- **Checked and indeterminate.** Fill and edge `check-bg-checked`. A check (2px stroke) or a bar in `check-fg`.
- **States.** Hover edge `border-control-hover`. Focus ring at offset 2 around the box. Disabled: `control-disabled` fill, `border` edge.
- **Hit area.** The label (`body`, 8px gap) is part of the hit area, and the row is at least 24px tall.
- **Motion.** Fill at `fast`. The check mark draws with `spring-snappy`. No scale pop.
- **Forced colours.** Box `border: 1px solid ButtonText`; checked fill `Highlight` with the mark in `HighlightText`.

### RadioGroup (new)

- **Group.** A `role="radiogroup"` with a visible group label (`label` or `eyebrow`). Arrow keys move the selection (roving tabindex).
- **Radio.** A 16px circle with the same fill and edge as Checkbox. When checked: fill `check-bg-checked` and a 6px `check-fg` dot.
- **States, motion and forced colours** match Checkbox.

### Switch (new)

- **Track.** `size-switch-width` × `size-switch-height` (30 × 18), `radius-pill`. Off: `switch-track-off` (`border-control`, 3:1 against the surface). On: `switch-track-on`.
- **Thumb.** `size-switch-thumb` (12px) in `switch-thumb`, inset 3px. On is `translateX(12px)`. While pressed, the thumb stretches to 15px wide toward the travel direction, at `instant`.
- **Measured thumb contrast:** light 3.6 off and 6.5 on. Base dark 4.4 off and 8.9 on. The palette presets are checked by the new `on-accent` on `border-control` pair; if a preset fails it, the off-state thumb uses `text` in that preset.
- **Label.** To the left, `body`. The switch acts at once. When the action is async, the label carries the pending state ("Turning on…") and `aria-busy` is set. Never a spinner in the thumb.
- **Motion.** Thumb on `spring-snappy`; track colour at `fast`. Reduced motion: jump.
- **Forced colours.** Track `border: 1px solid ButtonText`; thumb `ButtonText`; on-track `Highlight`.

### SegmentedControl (new; replaces the module-local raised-key thumbs)

- **Track.** `segment-track`, `--hq-radius-control`, 2px inset, height `control-md`. Segments are 26px tall.
- **Thumb [OWNER D5].** Fill `segment-thumb` (selected), `radius-thumb`. The label weight changes from 500 to 600 and the colour to `selected-fg`. Under D5 (b), the thumb is `key` with `--hq-elev-1`.
- **States.** Hover on an unselected segment uses `control-hover`. Focus ring at offset 2 on the segment.
- **Motion.** The thumb glides on `spring-snappy` (measured indicator). Reduced motion: jump.
- **Semantics.** A radio group: arrows move the selection; Tab enters and leaves.
- **Forced colours.** Selected segment `Highlight` / `HighlightText`.

### Tooltip (new)

- **Fill and text.** `tooltip-bg` and `tooltip-fg`. A shortcut hint uses `tooltip-muted` in `mono` type, with no keycap box.
- **Shape.** `radius-sm`, padding 4px 8px, `small` type, max width `size-tooltip-max`, `--hq-elev-2`. No arrow.
- **Timing.**
  - It opens after `delay-tooltip`.
  - Within `delay-tooltip-skip` of another tooltip closing, it opens at once.
  - It closes on pointer leave, blur, Esc, scroll or activation.
  - A tooltip on keyboard focus uses the same delay.
- **Rules.** A tooltip never contains interactive content. It is never the only label (`aria-label` or visible text first). It is never on a disabled control; explain disabled state next to the control instead.
- **Motion.** A fade only (§5.3).
- **Forced colours.** `border: 1px solid CanvasText`.

### Popover (new; Menu and Select build on it)

- **Shape.** `float-bg`, `--hq-elev-2`, `--hq-radius-popover`, padding `--hq-pad-card`. Portalled into `--hq-z-popover`, anchored with flip and shift, with 4px between it and the anchor.
- **Behaviour.** Non-modal. Focus moves into it if it holds controls. Esc and outside click close it, and focus returns to the trigger.
- **Motion.** It grows from the anchor side: `scale-popover` plus `distance-xs`, on gentle; opacity at `max(fast, fade-floor)`. Close is a fade at `max(fast, fade-floor)`. Presence uses `reducedFade`.
- **Forced colours.** `border: 1px solid CanvasText`.

### Menu (exists)

- **Change.** Move the list into a portal: today it is positioned inside its trigger and can clip.
- **List.** `float-bg`, `--hq-elev-2`, `--hq-radius-popover`, 4px inset. Rows are `size-row-menu` with `radius-item` and inline padding 8px.
- **Rows.** The active row uses the selected fill (`.hq-menu-item:focus`, as today). Danger items use `danger`. Separators are a 1px `divider` with 4px vertical margin. Group labels use `eyebrow` in `text-subtle`. Shortcut hints are `meta` in `text-subtle`, end-aligned, with `font-numeric`.
- **Focus ring.** At `focus-offset-inset`.
- **Motion.** Popover motion. Open is about 320ms on gentle, with most of the travel in the first 100ms. Close is a 90ms fade.
- **Keyboard.** Unchanged.

### Dialog (exists)

- **Shape.** `float-bg`, `--hq-elev-3`, `--hq-radius-dialog`. Width `size-dialog`, or `size-dialog-wide` for forms. Padding 20px. The title is `title`; the description is `body` in `text-muted`.
- **Actions.** End-aligned with an 8px gap, primary last. A destructive confirmation uses `role="alertdialog"` with a `danger` button.
- **Scrim.** `--hq-scrim`.
- **Focus.** The default initial focus is the least destructive action (usually Cancel), not the first focusable element. `initialFocusRef` still overrides it.
- **Rule.** If an action can be undone, it does not open a dialog. It acts at once and shows a Toast with Undo. Dialogs are for irreversible or multi-field work.
- **Motion.** Open: `scale-enter` plus `distance-md` at `slow` + `enter`. Close: `base` + `exit`. The scrim fades at `max(base, fade-floor)`. Add Presence with `reducedFade` (today the Dialog has none).
- **Forced colours.** `border: 1px solid CanvasText`, as today.

### Sheet (new)

- **Shape.** An end-edge side sheet, `size-sheet` wide (380px), full content height below the title bar. Fill `float-bg`, `--hq-elev-3`, `--hq-radius-sheet` on the leading corners only. Header: `title` plus a close IconButton. Body padding `--hq-pad-panel`.
- **Modality.**

  | Window width | Behaviour |
  | --- | --- |
  | 960px and wider (`breakpoint-compact-max` + 1) | Non-modal: no scrim, the page stays interactive, and focus moves into the sheet only when it was opened from the keyboard. It closes with Esc while focus is inside |
  | Below 960px | Modal: scrim, focus trap and inert background |

  At 760px it covers the content area minus 48px, so the context edge stays visible.
- **Motion.** Slides on the inline axis by `distance-lg` with spring-gentle; opacity at `max(fast, fade-floor)`. Close at `base` + `exit`. Presence uses `reducedFade`.
- **Forced colours.** Leading `border-inline-start: 1px solid CanvasText`.

### Toast (exists: `Toast`, `ToastRegion`, `ToastViewport`)

- **Shape.** `toast-bg`, `--hq-elev-3`, `--hq-radius-lg`, width `size-toast`, gap 8px.
- **Position.** Bottom-end of the content area, not bottom-centre (defect 7).
- **Visible limit.** At most 3, with "+N earlier" (today's `visible = 3` stays). Repeats fold into "×2".
- **Dismissal.**
  - Every toast that does not expire on its own (danger, unknown, loading) has a × button (defect 20).
  - Action toasts last at least 8000ms (unchanged). The durations in `TOAST_DURATIONS` are unchanged.
- **Drain bar.** A 2px `radius-hairline` bar in `text-subtle` along the bottom edge. It keeps running under reduced motion: it shows the time left (WCAG 2.2.1), it is not decoration.
- **Undo.** The Undo action is a ghost button. When the toast is the result of a skipped dialog, the button text is the verb ("Undo delete").
- **Motion.** §5.3. Presence uses `reducedFade`.

### Chip (new)

- **Shape.** Height `size-chip` (24px), `radius-chip`, padding 0 8px, `label` type. Rest: `chip-bg` with a 1px `chip-edge`. Hover: `chip-bg-hover`.
- **Filter chip.** When selected, it uses the selected fill and `selected-fg` at weight 600, with a leading check.
- **Input chip.** A trailing × in a 16px glyph inside a 24px hit area.
- **Hue chip [OWNER D6].** An 8px `hue-*` dot, then the label in `text`. An optional `hue-*-soft` fill replaces `chip-bg`.
- **Rules.** No dashed chips (defect 18). A coarse date is a target icon plus a word.
- **Forced colours.** `border: 1px solid ButtonText`; selected `Highlight`.

### StatusChip (exists)

- **Tones.** Today's seven, plus `running` and `queued`, added to `STATUS_TONES`.
- **Anatomy.** The shape glyph (`.hq-status-shape`), then the word.
- **Fills, text and edges.**

  | Tone | Fill | Text | Edge |
  | --- | --- | --- | --- |
  | Success, warning, danger, info | `*-soft` | `*-on-soft` | `*-edge` |
  | Neutral, unknown, unavailable | `control` | `text-muted` | `border` |

  Height 20px, `radius-chip`, `meta` type at weight 500. An optional detail uses `text-subtle`.
- **New shapes.**
  - `running`: a 270° arc. It rotates at the spinner's 2.4s period and is static under reduced motion.
  - `queued`: a dotted ring (1.5px dotted). It is a glyph, so it does not break the dashed rule.
  - `unknown` keeps its dashed ring, which is allowed.
- **Rule.** Every tone keeps a distinct shape, so colour never carries the state alone.

### StateView (exists)

- **States.** Today's six.
- **Layout.** Centred in its container, maximum width 48ch. The glyph is `icon-lg` in a 40px `surface-sunken` circle. Title in `heading`. Description in `body`, `text-muted`. One action, as a secondary button; primary only for an empty state's create action.
- **Loading.**
  - Nothing shows for `delay-skeleton`, then the Skeleton appears.
  - After `delay-long-load`, add "Still loading" and a Cancel action.
  - Under a terminal state there is no skeleton (unchanged).
- **Offline.** If content was loaded before, keep showing it with an `InlineNotice` above ("Offline. Showing what was saved at 14:02", with Retry). Use the full-panel offline view only when nothing was ever loaded.
- **Error.** A danger glyph plus Retry.
- **Unknown.** A dashed glyph plus Check, which is allowed.
- **Empty ghosts.** Solid `skeleton`-fill tiles, never dashed (defect 18).

### Skeleton (exists: `motion/Skeleton.tsx`)

- **Shape.** Fill `skeleton`, sheen `skeleton-sheen`. Text lines use `radius-xs` at the text's line height minus 6px. Blocks use the radius of the thing they stand in for (`radius-card`, `radius-control`).
- **Timing.** It appears only after `delay-skeleton`, and the swap to content fades at `max(fast, fade-floor)`.
- **Reduced motion.** The sheen stays off (unchanged; asserted in `styles.test.ts`).
- **Forced colours.** `background: GrayText`.

### SaveIndicator (exists)

- **States.** Today's six, in a fixed-width slot: every state word sits in one grid cell, so the layout never moves.
- **Saving.**
  1. On save start, show nothing for `delay-busy`.
  2. Then show "Saving…" with the spinner glyph.
  3. Keep it for at least `delay-busy-hold`.
- **Saved.**
  1. On success, show "Saved" in `text` with a check.
  2. After `delay-saved-settle`, settle to "Saved 14:02" in `text-subtle`, with `font-numeric` on the time.
- **Failed.** `danger` glyph, the word "Not saved", and a Retry action (`.hq-save-action`).
- **Offline.** `warning` glyph and "Offline: kept on this device".
- **Unknown.** Dashed glyph, "Save state unknown" and a Check action.
- **One indicator per editing scope.** A page-level indicator summarises its children: worst state wins, and the latest time is shown (defect 6).
- **Motion.** Word swap at `max(fast, fade-floor)`.
- **Live region.** `role="status"`. Only transitions to `saved`, `failed` and `offline` are announced.

## 7. Global accessibility blocks

### 7.1 Forced colours

Extend the existing `@media (forced-colors: active)` blocks in `hq-ui.css`, `feedback.css` and `nav.css` with each new component's rule from §6.

- System colours only: `CanvasText`, `ButtonText`, `ButtonFace`, `Highlight`, `HighlightText`, `GrayText`.
- Shadows disappear on their own, so every float carries a 1px `CanvasText` border.
- Hue dots and status shapes keep `forced-color-adjust: auto`. The word or shape still carries the meaning.
- `[data-hq-content]` keeps `forced-color-adjust: none` (unchanged).

### 7.2 More contrast

New group `component-more-contrast`. It re-points component tokens, because palettes write roles inline on `<html>`, and an inline value outranks any stylesheet override of a role. It is emitted under:

- `@media (prefers-contrast: more) { :root, [data-hq-token-scope] { … } }`
- `:root[data-hq-contrast="more"], :root[data-hq-contrast="more"] [data-hq-token-scope] { … }`

| Token | Normal | More contrast |
| --- | --- | --- |
| `button-secondary-edge` | `{key-edge}` | `{border-control}` |
| `button-secondary-edge-hover` | `{key-edge-hover}` | `{border-control-hover}` |
| `chip-edge` | `{key-edge}` | `{border-control}` |
| `float-ring` | `{ring-float}` | `{border-control}` |
| `divider` | `{border-subtle}` | `{border}` |
| `card-edge` | `{border-strong}` | `{border-control}` |

The shell owns the `data-hq-contrast` setting; the kit only honours it.

### 7.3 Targets and meaning

- Every interactive element is at least `--hq-size-hit-min` (24px) in both densities.
- State is never shown by colour alone: status has a shape and a word; hue has a word.
- The focus ring is never removed, clipped or animated.

## 8. Tests that change, and why

| Test | Today | Change | Why |
| --- | --- | --- | --- |
| `test/tokens.test.ts:32-33` | 45 colour roles | 89 roles (24 neutral, key, tooltip and status roles, plus 20 hue roles), in JSON order. Under D6 (b), 69 | New roles (§1.2–1.4) |
| `test/tokens.test.ts:50-51` | Each shadow appears 3 times | Unchanged: the aliases are still emitted in three scheme blocks. **Add:** each `--hq-elev-N` appears twice (`:root` and `[data-hq-token-scope]`); `HQ_DELAYS` equals the JSON; `--hq-size-calendar-hour` equals `CALENDAR_HOUR_HEIGHT` | §2, §3.3, §5.2 |
| `test/motion.test.ts:35-44` | Every non-ease motion token collapses to 0ms, 0px or 1 in both reduced blocks | **The one relaxed assertion.** Allow-list `duration-fade-floor`: it is 0ms in `motion` and 90ms in both blocks. Every other key is unchanged. Add a check that `duration-fade-floor` appears in kit CSS only as the second argument of `max(var(--hq-duration-…), var(--hq-duration-fade-floor))`. Under D2 (a), no change | §5.4 |
| `test/motion.test.ts:30-33` | Constants equal the JSON | No edit. It now covers the new `MOTION_DURATIONS` and `MOTION_EASINGS` keys | §5.1 |
| `test/styles.test.ts:80-81` | Token scope holds `--hq-button-secondary-bg: var(--hq-control);` | Expect `var(--hq-key)`. Under D1 (b), no change | §1.5 |
| `test/styles.test.ts:37-43` | Focus selector list | Extend the `arrayContaining` list with `.hq-field`, `.hq-select-trigger`, `.hq-check`, `.hq-radio`, `.hq-switch`, `.hq-segment` and `.hq-chip`. Additive | §4.1 |
| `test/styles.test.ts:59-77` | No stripes; fill selection; one control radius | No edit. The spec keeps all of them | §4.2 |
| `test/contrast.test.ts` | 112 rows (56 pairs × 2 modes) plus the fixture report | Update the count to the generated total and regenerate the fixture report | §1.6 |
| `test/palettes.test.ts` | Keys equal `HQ_COLOR_ROLES`; hex or rgba only | The key check follows `HQ_COLOR_ROLES` with no edit. **Add** `PALETTE_DERIVED_CONTRAST_PAIRS`, all passing in four presets. Status-on-soft fails today (critique, table 2), so this lands together with the roles | §1.3, §1.6 |
| `test/feedback.test.tsx:281` | Presence unmounts at once under the reduced-motion override | No edit (the default). **Add** a test that `reducedFade` fades, then unmounts | §5.4 |
| `test/components.test.tsx:273` | StatusChip loops over `STATUS_TONES` | Covers `running` and `queued` with no edit. **Add:** distinct shape per tone | §6 StatusChip |
| `test/components.test.tsx` (new cases) | none | Button: busy waits 300ms, holds 600ms and keeps its width; `danger-ghost` renders. Dialog: `alertdialog` focuses the least destructive action. Toast: every non-expiring toast has a dismiss button. Menu: the list renders in a portal | §6 |
| Module suites | none | The radius `xs`, `sm` and `md` values, the light canvas and the light `border-control` change computed styles. Run the whole repo suite, and treat snapshot diffs as expected only where they show those values | §1.1, §3.1 |

## 9. Generator changes (`docs/design/hq-visual-system/tools/hq_tokens.py`)

| Group | Emitted as | Validation in `load()` |
| --- | --- | --- |
| `elevation` | `--hq-elev-N`, in `:root` and `[data-hq-token-scope]` | Each entry has a non-empty `value` |
| `delay` | `--hq-delay-*`, in `:root` | Values end in `ms` |
| `layout` | `--hq-{name}`, in `:root` | Values end in `px` |
| `density-compact` | Under `[data-hq-density="compact"]` | Every key exists in `size` (with the `size-` prefix) or `layout` |
| `component-more-contrast` | In the two blocks of §7.2 | Every key exists in `component`; every value is a known `{role}` |

- `motion-reduced` gains the new motion keys. `duration-fade-floor` is its one non-zero value.
- The contrast report gains the new pairs.
- The canonical copies are regenerated.

## 10. Suggested build order

1. Generator, tokens, palettes and the test changes in §8. This is token-only and visually reviewable in the palette preview.
2. Button changes, TextField, Select trigger, Checkbox, RadioGroup, Switch, SegmentedControl and Chip.
3. Popover (portal), Menu on Popover, Tooltip, Dialog with Presence, and Sheet.
4. Toast, StatusChip tones, StateView, Skeleton and SaveIndicator timings.

Each step should leave `npm test` in `packages/hq-ui` green and the token report passing.
