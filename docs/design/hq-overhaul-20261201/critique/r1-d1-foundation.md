# Round 1 critique — D1 Foundation (tokens and core components)

Artifact Type: design-critique
Artifact ID: critique.hq-overhaul-r1-d1-foundation
Purpose: Compare the two round-1 D1 directions on evidence, recommend one base plus a precise merge, list the owner decisions, and record defects.
Governing artifact: brief.hq-overhaul-synthesis-20261201
Owner: critic OV-F1 (round 1, area D1)
Consumers: HQ design overhaul coordinator; kit builder (layer B1/B2); round-2 producers
Authority effect: none (recommendation only; owner decisions are marked)

Companion files: [`r1-d1-build-spec.md`](r1-d1-build-spec.md) (what to build), [`r1-d1-round2-brief.md`](r1-d1-round2-brief.md)
(what round 2 explores), [`r1-d1-critique.json`](r1-d1-critique.json) (gallery notes).

## What was compared, and how

| | Tempered (`variations/d1-foundation/opus-r1/`) | Strata (`variations/d1-foundation/fable-r1/`) |
| --- | --- | --- |
| Stance | A, refined evolution: "same material, finer grain" | B, bolder evolution: four physical levels (well, deck, key, float) |
| Read | `rationale.md`, `tempered-tokens.css`, `tempered-components.css` | `rationale.md`, `tokens-proposed.css`, `generated.css`, `kit.css`, `gen/contrast-report.md` |
| Renders opened | 18 of 27: design, social and work in light and Warm Graphite; work in Harbor; surfaces (light, all five palettes in one sheet); buttons and fields, selection, overlays and feedback in light and dark; motion (light); motion spec (dark) | 20 of 35: design, social and work in light and Warm Graphite; work in Sage; layers (all five palettes in one sheet) and surfaces in light; buttons and selection in light and dark; inputs in light; overlays and feedback in light and dark; motion (light); motion spec (dark) |

Context read: `variations/BRIEF.md`, `synthesis/design-synthesis.md` §1–3 and §6–7, `baseline/summary.md`,
`research/top-patterns.md`, and today's kit: `packages/hq-ui/src/tokens/hq-tokens.json`, `palettes.ts`,
`motion/motion.css`, `motion/motion.ts`, the component exports, and the tests `tokens.test.ts`, `contrast.test.ts`,
`palettes.test.ts`, `styles.test.ts` and `motion.test.ts`.

Where the two directions disagree on a number, I recomputed it with the WCAG 2.x formula against today's preset
values in `packages/hq-ui/src/palettes.ts`. The results are in "Measurements" below. Both galleries render with a
metric-compatible fallback sans (both rationales say so), so weight and label width in the PNGs are approximate.

## (a) Side-by-side comparison

Verdict column: which direction the build should follow on that dimension, and why.

| Dimension | Tempered | Strata | Verdict |
| --- | --- | --- | --- |
| **Identity fit** | Reads as today's HQ, finished. One filled-selection language across rail, nav, pill tabs, segmented thumb and menu rows. Keeps the light canvas, the 8px control and every palette value | Clearly HQ, with more weight. The deck (a 14px-radius sheet on an 8px well) makes the light theme feel like an object. The primary key has a gradient sheen and lip, which its own critique calls "close to the line where tactile becomes ornamental" | **Tempered** base. Take Strata's evidence that light needs more depth (see "Light canvas"), not its ornament |
| **Depth and elevation** | e0–e4 tied to five surfaces. Light uses a cool ink; dark uses a palette-tinted `--hq-shadow-ink`, a 1px top rim and a hairline ring. **But** it lifts the dark overlay fill to raised + 6% text, which fails contrast (Measurements, table 1). The rationale says that lift was "checked by eye" | elev-0…5 from one recipe: ring + key shadow + ambient, tinted by `--hq-shadow-rgb` and scaled by `--hq-shadow-k` (2.6 in dark). It measured that no palette has headroom above `raised`, so floats keep the raised fill and separate by a stronger 18% ring, a lip and shadow. That finding is correct | **Merge.** Tempered's e0–e4 names, mapping and light values, plus Strata's rule: dark floats keep `surface-overlay = raised` and get a stronger float ring |
| **Type** | 13·14·16·20·24 ladder, weights 400/500/600. Adds `title-lg` 20/28, `body-strong` 13/600, `--hq-numeric`. Moves `title` 17→16 (snapshot churn, little gain) | 1.2-step ladder 11·12·13·15·18·22·28. `title-lg` 22, `heading` 14→15, `title` 17→18, `display` 24→28. Rail and eyebrow 10.5→11, which removes the half-pixel sizes | **Tempered** ladder and `title-lg` 20, keeping `title` at 17 (owner decision D3). Take Strata's 11px rail and eyebrow. Neither direction made the typeface decision the synthesis asked B to show |
| **Colour roles and contrast** | Adds `*-on-soft` text roles. This fixes a real failure in today's palettes: status text on its own soft tint measures 3.6–4.4:1 in all four dark presets (table 2). Adds `*-edge` roles, tooltip and keycap roles. Leaves domain hues module-owned, so synthesis D1 question 6 is only half answered | Generates 209 pairs, none failing. But its palette sections cover derived roles only, so they miss the status-on-soft failure. Adds a kit hue set `--hq-hue-*` (ten hues with soft tints), which does answer question 6. In dark, though, the hues are pushed toward the text colour until they are almost the same pastel: blue against violet text is 1.003:1 in Warm Graphite (see `renders/work-dark-sage.png`). Light `text-subtle` was darkened to `#566378`, which leaves muted and subtle 1.045:1 apart, so the hierarchy collapses | **Merge.** Tempered's on-soft and edge roles. Strata's kit hue set, but the hue goes on a dot or icon at 3:1, not on the label text (build spec §1.4; Measurements, table 3). Keep today's light `text-subtle` |
| **Radius and spacing** | Ladder 2·4·6·8·10·12·14·pill: xs 3→4, sm 5→6, md 7→8; `lg` and `sheet` unchanged. Concentric rule `inner = max(4, R − inset)`. Adds component paddings (`pad-control-x`, `pad-card`, `pad-panel`, `gap-section`, `gutter-page`) | Even grid 2·4·6·8·12·16 with semantic aliases (`item`, `popover`, `card`, `panel`, `dialog`, `deck`). Moves `lg` 10→12 and `sheet` 12→16. Spacing scale unchanged; usage rules only | **Tempered** values (fewer existing tokens move). **Strata's** semantic alias names, mapped onto Tempered's values |
| **Selection model** | Fill + weight 600 everywhere, with one sliding indicator per group. Two exceptions: a selected card is a 2px accent ring with no fill, and the new "line tabs" use a 2px underline indicator (`tempered-components.css:213-215`). The underline contradicts the owner's "no underline stripe" rule, which `styles.test.ts` encodes | A gliding fill for rail, nav and tabs. Segmented controls use a **raised white key** thumb, which is the outlier treatment the synthesis said to retire (§2.2). Adds a faint accent ring on selected rows and cards | **Tempered** universal fill, without line tabs. Selected cards get a tint plus the 2px ring. Use the `useGlide` mechanics both describe. Segmented thumb is owner decision D5 |
| **Buttons and inputs** | Light secondary is a white push button with a soft `#C3CBD8` edge (1.63:1) and e1. Press scales to 0.97. Busy: spinner after 300ms, held ≥600ms, width locked (shown in one demo). Fields keep the 3:1 edge; focus is the ring at offset 1 | Secondary is a "key": `--hq-key` fill, 17% ink ring (1.41:1 on white), lip and drop. Press moves the key 1px and swaps to an inner shadow. `prefers-contrast: more` and `data-hq-contrast="more"` bring the 3:1 edge back. Fields: 1.5px inner edge plus a 3px halo on focus | Both drop the 3:1 outline on secondary buttons for the same WCAG 1.4.11 reason. **Merge:** Tempered's push button, press and busy timing; Strata's more-contrast restore. Owner decision D1 |
| **Overlays** | Menu and popover: e2, radius 10, inset 4, 28px rows, filled active row. Dialog: e3, radius 14. Focus goes to the destructive action when the action can be undone (its own example). Toast in a fixed column with a drain hairline | Same shell values. Dialog: e5, radius 16. Sheet is non-modal by default and modal below 960px. Rule: **if the action can be undone, skip the dialog and offer Undo in a toast**; dialogs focus the least destructive action. Inverse (light) tooltip in dark | **Tempered** geometry. **Strata's** dialog and Undo rule, and its non-modal sheet |
| **Feedback and states** | SaveIndicator: six states in a fixed slot, with the 300 / 600 / 2400ms timings. Toasts fold repeats into "×2" and collapse older ones into "+N earlier"; failures never expire. StateView: six states, and no skeleton under a terminal state | Same six save states (spinner after 400ms). Toasts: at most three visible, older ones tucked behind. StateView offline **keeps the last content and its save time**; loading adds "Still loading" and Cancel after 10s. Adds `running` and `queued` StatusChip tones, queued with a distinct dotted ring | **Merge.** Tempered's timings and toast rules. Strata's offline and long-load behaviour, its at-most-three-visible rule and its queued shape. Strata says "under one second nothing is shown", which contradicts its own 400ms save delay and the research's ~300ms |
| **Motion** | Durations unchanged. Adds `ease-emphasized` and three springs with their durations: snappy (damping ratio ζ 1.0, 220ms), gentle (ζ 0.74, 3%, 320ms) and lift (ζ 0.63, 7%, 420ms). Names fit `--hq-duration-*`. The proposed semantic pairs (`--hq-motion-hover` and so on) would fail the duration regex in `styles.test.ts` and `motion.test.ts` | Durations unchanged, plus `slowest` 520 and `fade` 120. Springs: snappy (2%, 280ms), smooth (none, 380ms), bouncy (8%, 460ms). Duration tokens are named `--hq-spring-*-duration`, which fails the same regex. Focus ring animates from 5px to 2px with a halo | **Tempered** names and its snappy spring. Its gentle spring is retuned from ζ 0.74 (3%) to ζ 0.8 (1.5%), because the research caps bounce at 0.2 (ζ ≥ 0.8). Drops settle on that gentle curve over 160ms, as the research specifies; both drop springs (7% and 8%) exceed the cap. No semantic pairs, no animated focus |
| **Accessibility** | Single 2px focus outline at three offsets. Forced-colours block present. Reduced motion **caps every duration at 90ms** instead of 0. That brings back module loops and pops that are timed by tokens today: Social's `sx-breathe` and `sd-live`, `rh-pulse` and `wk-done-pop` (see defects) | Outline + 4px halo, which reads as a double ring like the splitter the baseline called "loud" (#20). Forced-colours and more-contrast blocks present. Reduced motion keeps the five durations at 0 and adds a 120ms opt-in fade, but only under `data-hq-motion="reduce"`, not under the OS media query (`kit.css:517-525`) | **Merge.** Tempered's focus. **Strata's** opt-in mechanism with the synthesis's 90ms value, applied under **both** triggers. Owner decision D2 |
| **Implementability in today's kit** | Fits the token pipeline: aliases keep old names, `--hq-duration-spring-*` names pass the timing tests, and roles map onto `paletteTokens`. Problems: `color-mix()` role definitions must become computed hex or rgba in `palettes.ts` (the palette test accepts only those), raw `rgb()` and `#FFFFFF` in component CSS (`styles.test.ts` bans them), semantic pairs, and 159 inline `style=` attributes in `index.html` that it does not disclose | Strata has more to undo. It uses `[data-palette]` attribute scopes (HQ applies palettes through CSSOM), `--hq-shadow-rgb` triplets, raw `rgb(0 0 0 / …)` and `color-mix(…, #000)` in `kit.css`, a `backdrop-filter` material class, 1.5px borders, and a new script dependency (`useGlide`) for nav rows. It also changes more existing values: radius `lg` and `sheet`, `title`, `heading` and `display`, stagger, press scale, light `canvas`, `nav`, `sunken`, `text-subtle` and `border-control`. Its inline styles are disclosed | **Tempered** is cheaper and safer to build |
| **Risk** | Low visual risk, and also low payoff in light: its own critique says it is "hard to sell from one screenshot". The real risks are the contrast failure on the dark overlay and the regression from the reduced-motion cap. Both are fixable by adopting Strata's measured rules | Higher churn, with 76 + 93 custom properties declared. Category colour is lost in dark. There are two selection treatments. The deck costs 16px at 760×560, which is not drawn | Base on Tempered; import Strata's measured rules |

### Measurements

**Table 1: dark overlay fill lift (Tempered: `surface-overlay = raised + 6% text`).** Contrast on the lifted fill,
computed from today's presets. Minimums are 4.5 for text and 3.0 for `controlBorder`. Values below the minimum are
in bold.

| Palette | subtle | danger | info | warning | success | controlBorder |
| --- | --- | --- | --- | --- | --- | --- |
| Slate | **4.05** | **3.95** | **3.99** | 4.67 | 4.61 | **2.66** |
| Warm Graphite | **4.15** | **3.96** | **4.12** | 5.12 | 4.82 | **2.68** |
| Harbor | **4.00** | **3.94** | **3.98** | 4.78 | 5.02 | **2.59** |
| Sage | **3.94** | **3.94** | **3.94** | **4.19** | **4.44** | **2.66** |

A 4% lift still fails danger, info and subtle (4.12–4.35) and controlBorder (2.72–2.81). On `raised` itself, the
same roles pass with little margin: danger 4.60–4.63, controlBorder 3.03–3.13. Strata's finding stands.

**Table 2: status text on its own soft tint over `raised`, in today's dark presets (tint at 14%).** The first number
is today's plain status colour; the second is Tempered's `*-on-soft` (status mixed 42% toward white).

| Palette | success | warning | danger | info | accentText |
| --- | --- | --- | --- | --- | --- |
| Slate | **4.14** / 5.18 | **4.17** / 5.18 | **3.66** / 4.92 | **3.66** / 4.94 | **4.12** / 5.20 |
| Warm Graphite | **4.28** / 5.34 | **4.44** / 5.40 | **3.65** / 4.94 | **3.75** / 5.06 | **4.05** / 5.21 |
| Harbor | **4.40** / 5.30 | **4.28** / 5.29 | **3.67** / 4.93 | **3.64** / 4.91 | **4.26** / 5.18 |
| Sage | **3.95** / 4.75 | **3.78** / 4.65 | **3.62** / 4.59 | **3.60** / 4.59 | **4.20** / 4.87 |

Today's `PALETTE_CONTRAST_PAIRS` do not test this pair, which is why the failure went unnoticed. Tempered found and
fixed it.

**Light canvas options.** Tested against today's `#FAFBFD` surface.

| Canvas | Canvas : surface | muted | subtle | border-control `#8290A5` | focus |
| --- | --- | --- | --- | --- | --- |
| `#F3F5F9` (today) | 1.054 | 5.82 | 4.80 | 2.97 | 5.91 |
| `#ECEFF4` | 1.113 | 5.52 | 4.55 | 2.81 | 5.60 |
| `#E9EDF3` (Strata) | 1.135 | 5.41 | **4.46** | 2.76 | 5.49 |

`text-subtle` and `border-control` are not required on canvas by today's contrast pairs. A field placed directly on
the canvas, such as the title-bar search, still needs a 3:1 edge there. `#7A889E` gives 3.12:1 on `#ECEFF4` and
3.47:1 on the surface.

**Table 3: where the domain hue should live in dark.** In the four presets, `raised` is mid-dark, so a hue used as
**label text** at 4.5:1 on its own tint has to reach OKLCH lightness 0.87–0.95. At that lightness the sRGB gamut
leaves little chroma, so the hues turn into pastels. I tested a lightness-only lift that keeps chroma, and it does
not avoid this. Carrying the hue in a **graphic** (a dot, icon or hairline at 3:1 against `raised`, `surface` and an
18% tint) with the label in `--hq-text` keeps the hues apart. ΔE is the OKLab distance between two hues; larger means
easier to tell apart.

| Recipe | Min ΔE between hues (grey excluded), Warm Graphite / Sage | Blue vs violet ΔE, Warm Graphite / Sage | Label contrast |
| --- | --- | --- | --- |
| Strata: hue as text, mixed toward text | 0.031 / 0.013 | 0.033 / 0.014 | ≥ 4.55 |
| Hue as text, OKLCH lightness lift | 0.029 / 0.013 | 0.029 / 0.014 | ≥ 4.60 |
| **Hue as a 3:1 graphic + 18% tint, label in text colour** | **0.047 / 0.048** | **0.073 / 0.059** | **≥ 5.45** (text on tint) |

**Secondary-button edges.** Tempered `#C3CBD8` is 1.63:1 on white. Strata's 17% ink ring is 1.41:1. Both are below
3:1 by design.

## (b) Recommendation

**Build on Tempered (variant `opus`), with these precise imports from Strata and corrections to both.**

Take from **Tempered**:

1. The token pipeline and names: `--hq-elev-0…4` with the old shadow names as aliases (raised→e1, overlay→e2,
   drag→e4); `--hq-duration-spring-*`, the snappy spring and a gentle spring retuned to ζ 0.8; `--hq-ease-emphasized`; the
   perceived-performance delays (as a separate `delay` group, not motion; see the build spec).
2. The `*-on-soft`, `*-edge`, `border-subtle`, `selected-hover`, `shadow-ink`, `rim`, tooltip and keycap roles.
3. The radius ladder (2·4·6·8·10·12·14) and the concentric rule. The type ladder with `title-lg` 20/28,
   `body-strong` and `--hq-numeric`. The component paddings and the compact density values.
4. The universal filled selection with one gliding indicator. The single 2px focus outline at offsets 2, 1 and −2.
5. The SaveIndicator, busy and tooltip timings (300 / 600 / 2400ms; 500ms tooltip with a 300ms skip window),
   toast repeat folding and "+N earlier", and the six StateView states.

Take from **Strata**:

6. Dark floats keep the raised fill. Separation comes from a stronger float ring (18% text), the rim and the shadow.
7. The kit hue set `--hq-hue-{coral, amber, lime, green, teal, cyan, blue, violet, pink, grey}` with soft tints.
   Change one thing: the hue colours a 3:1 dot, icon or hairline, and the label uses `--hq-text` (table 3). That
   keeps categories distinct in every palette, and the hue still never carries meaning alone.
8. `prefers-contrast: more` and `data-hq-contrast="more"` restore the 3:1 edge on keys and rings.
9. The dialog rule: undoable actions skip the dialog and show an Undo toast; dialogs focus the least destructive
   action. The sheet is non-modal from 960px wide and modal below that.
10. StateView offline keeps the last content and its save time. Loading adds "Still loading" and Cancel after 10s.
    The `queued` tone has its own dotted-ring shape. At most three toasts are visible.
11. The semantic radius alias names, mapped onto Tempered's values. 11px rail and eyebrow text.
12. The reduced-motion mechanism: the five durations stay at 0ms, and an opt-in fade token survives.

Reject:

- Tempered's dark overlay lift.
- Tempered's global 90ms reduced-motion cap.
- Tempered's line tabs.
- Tempered's semantic `--hq-motion-*` pairs.
- The primary-button sheen in both directions.
- Strata's raised-key segmented thumb (pending owner decision D5).
- Strata's dashed coarse-date chips and dashed empty-state ghosts. The synthesis reserves dashed for drop targets
  and unknown state; this also removes Tempered's dashed "pending save" card and read-only field.
- Strata's animated focus offset and halo.
- Strata's 1.5px edges.
- Strata's 7% and 8% drop springs, and Tempered's 7% lift spring. Drops settle on the retuned gentle spring (ζ 0.8,
  1.5%) over 160ms until round 2 shows otherwise.
- Strata's value changes to `radius-lg`, `radius-sheet`, `title`, `heading`, `display`, `motion-stagger`,
  `motion-scale-press` and light `text-subtle`.

**Why.** Tempered matches the owner-decided identity: one fill selection, the 8px control, cool neutral and
accent-agnostic. It fits today's token pipeline and tests with the fewest value changes. It also found the one
contrast failure that exists in production palettes today. Strata wins three evidence points that the base must
take: the dark float measurement, the hue recipe, and the more-contrast restore. It also makes the strongest case
that light needs visibly more depth, which is decision D4.

## (c) Open decisions for the owner

The build spec applies each recommended default until the owner rules.

| # | Decision | Options | Recommended default and why |
| --- | --- | --- | --- |
| D1 | Secondary buttons in light | (a) soft "key": white fill, sub-3:1 hairline edge, e1, label identifies the control (both directions); (b) today's 3:1 outline | **(a) with the more-contrast restore.** Outlines on every secondary button make screens read as wireframes (baseline shot 031). WCAG 1.4.11 does not require a boundary on a labelled text button. Fields, checkboxes, radios, switch tracks and icon-only buttons keep 3:1. Record the policy next to the contrast pairs so it is not "fixed" back |
| D2 | Reduced motion | (a) everything 0ms, as today (`motion.test.ts` unchanged); (b) opt-in 90ms fade for overlays, toasts, skeleton-to-content and save-word swaps, with movement still 0; (c) Tempered's global 90ms cap | **(b).** The synthesis (§3.5) proposes exactly this 90ms fade. (c) revives token-timed module loops (`sx-breathe` at 6×, `sd-live` and `rh-pulse` at 8× slow) as 540–720ms pulses. (b) changes one assertion in `motion.test.ts` (build spec §8) |
| D3 | Title sizes | Page title (`title-lg`) 20/28 or 22/28; panel and dialog `title` 16, 17 or 18 | **`title-lg` 20/28; `title` stays 17/24.** 20 replaces the four page-title sizes seen in the baseline (24, 24, 20, 17) with the smallest re-wrap risk while Work titles still truncate (baseline #2). Keeping 17 avoids churn in every dialog snapshot for a 1px change |
| D4 | Light canvas | `#F3F5F9` (today), `#ECEFF4`, `#E9EDF3` (Strata) | **`#ECEFF4`, with light `border-control` `#7A889E`.** That doubles today's canvas-to-surface separation (1.054→1.113) and keeps `text-subtle` at 4.55 even on canvas, so no text value has to move. `#E9EDF3` needs `subtle` darkened, which collapses the muted/subtle hierarchy. If the owner prefers no change, keep `#F3F5F9` and `#8290A5`; the rest of the spec does not depend on it |
| D5 | Segmented-control thumb | (a) filled selection, like rail and tabs; (b) raised white key, like Work and the shell's appearance control today | **(a).** The owner's rule is filled selection everywhere, and the synthesis names the raised thumb as the outlier to retire. One treatment means a user learns "selected" once |
| D6 | Domain hues | (a) kit-owned `--hq-hue-*` with one derivation, which modules map onto, the hue on a 3:1 dot or icon and the label in text colour; (b) module-owned hues with the on-soft rule only; (c) keep coloured label text, accepting pastel hues in dark | **(a).** It answers synthesis D1 question 6 and makes Work's and Social's chips look related. Table 3 shows coloured label text cannot stay distinct in dark. It adds 20 colour roles, a real cost against a small kit, so keep the set at ten. Work chips change from coloured words to a coloured dot beside a neutral word, which the owner should see before layer D |
| D7 | Dark float fill | (a) floats keep `raised` and separate by ring, rim and shadow; (b) add an editable "Menus and popovers" palette role so floats can be lighter, with matching foreground checks | **(a).** It needs no palette-editor change and every pair passes today. Revisit (b) only if round 2 shows menus still read as cards in Sage and Harbor |
| D8 | Typeface | (a) keep the stack as is, with Plex named but not bundled; (b) bundle an OFL face (a root-owner packaging change and `font-src`); (c) drop "IBM Plex Sans" from the stack so what is named is what renders | **(a) for B1**, decided separately. Neither direction tested a face. B1 should not block on packaging |

## (d) Defects

| # | Direction | Defect | Evidence | Fix in the merge |
| --- | --- | --- | --- | --- |
| 1 | Tempered | Lifting the dark overlay fails 4.5:1 for subtle, danger and info, and 3:1 for controlBorder, in all four palettes. The lift was not measured | `tempered-tokens.css:98`; rationale §6 ("checked by eye"); table 1 | Keep `surface-overlay = raised` in palettes |
| 2 | Tempered | The reduced-motion cap (all durations 90ms, `tempered-tokens.css:386-410`) revives token-timed module animations: `modules/social/ui/social-ui.css` `sx-breathe` (infinite), `modules/social/nav/nav.css` `sd-live` (infinite), `modules/social/workbench/run-history.css` `rh-pulse` (infinite scale), `modules/work/theme/work-theme.css` `wk-done-pop`, and real height in `hq-collapse-*` | Code grep | Keep 0ms; add the opt-in fade floor |
| 3 | Tempered | Semantic pairs (`--hq-motion-hover` and others, `tempered-tokens.css:348-363`) are used as `transition: … var(--hq-motion-hover)`, which fails the "transition uses `var(--hq-duration-`" assertions in `styles.test.ts` and `motion.test.ts` | `tempered-components.css:44` and others | Write the duration and ease tokens explicitly |
| 4 | Tempered | Line tabs draw a 2px underline indicator, contradicting the owner's "no underline stripe" rule | `tempered-components.css:213-215`; `renders/selection-light.png` | Pill tabs only; a quiet variant without a fill track for in-panel tabs |
| 5 | Tempered | Dark tooltip muted text is 4.28:1 in Sage (`tooltip-muted = text-muted` on `overlay + 10% text`) | `tempered-tokens.css:135-137` | Dark `tooltip-muted` = muted mixed 50% toward text; add the pair |
| 6 | Tempered | The Work screen shows "Saving…" in the board header and "Saved 14:02" in the detail sheet at the same time: two indicators that disagree, the same class of problem as baseline #1 | `renders/work-light.png`, `renders/work-dark.png` | One SaveIndicator per editing scope; the page indicator summarises its children |
| 7 | Tempered | The toast sits bottom-centre over the board in the Work render, but the rationale says "fixed-width bottom-right column" | `renders/work-light.png`; rationale §4 | Bottom-end of the content area |
| 8 | Tempered | Dashed edges for "pending save" cards and read-only fields go against the synthesis's dashed rule | `renders/overlays-light.png`; `renders/buttons-inputs-light.png` | Pending save = normal edge plus inline "Saving…"; read-only = sunken fill, no edge |
| 9 | Both | The button state matrix does not keep busy width ("Duplicate" 72px → "Duplicating…" 99px in Tempered; "Open canvas" ~99px → "Opening" ~90px in Strata). Only Tempered's separate demo locks it | `opus-r1/renders/buttons-inputs-light.png`; `fable-r1/renders/buttons-light.png` | A grid stack of the idle and busy labels (build spec, Button) |
| 10 | Both | Component CSS uses raw colours (`rgb(24 35 54 / …)`, `#FFFFFF`, `rgb(0 0 0 / …)`, `color-mix(…, #000)`), which `styles.test.ts` bans | `tempered-components.css:65,251,271,438`; `kit.css:60-75` | Tokenise them (build spec §1) |
| 11 | Both | `box-shadow` transitions on hover and lift go against synthesis §3.6.5 ("No animated box-shadow") | `tempered-components.css:44,289`; `kit.css:26,122,229` | Change elevation discretely and transition only colours (`styles.test.ts` also bans `opacity` in kit rules, so a pseudo-element cross-fade is not available) |
| 12 | Both | Mock-ups use inline `style=` attributes, so their markup cannot port under CSP `style-src 'self'`. Strata disclosed this; Tempered did not (159 in `index.html`) | grep | Builders port the CSS classes only |
| 13 | Strata | Dark hue text values converge on near-white pastels: blue vs violet is 1.003:1 in Warm Graphite. Colour no longer tells categories apart in Sage (render opened); the Harbor values are equally pale | `generated.css:179-194`; `renders/work-dark-sage.png` | Hue on a 3:1 graphic plus tint; label in text colour (table 3) |
| 14 | Strata | Light `text-subtle` darkened to `#566378`, which is 1.045:1 from muted `#526078`, so the two text levels merge | `generated.css:35-36` | Keep today's `#606D82` |
| 15 | Strata | The reduced-motion fade applies only under `:root[data-hq-motion="reduce"]`. Users who set the OS preference get no fade | `kit.css:517-525` | Drive the fade from a token flipped in both blocks |
| 16 | Strata | Duration tokens are named `--hq-spring-*-duration`, which fails the `var(--hq-duration-` timing assertions | `generated.css:6,9,12` | `--hq-duration-spring-*` |
| 17 | Strata | Two selection treatments: a raised-key segmented thumb next to a filled tab and nav plane | `renders/selection-light.png` | Filled thumb (D5) |
| 18 | Strata | Dashed chips mark coarse dates ("Q2 2027", "Wk of Dec 14"), and dashed ghosts fill empty states | `kit.css:303,460,470`; `renders/work-light.png` | Target icon plus word; solid ghost tiles |
| 19 | Strata | The appearance control shows "light" selected in all four dark composed renders I opened | `renders/design-dark.png`, `social-dark.png`, `work-dark.png`, `work-dark-sage.png` (top right) | Gallery fix |
| 20 | Strata | The persistent danger toast "Could not save the draft" has no dismiss button, but the spec says failures "stay until dismissed" | `renders/feedback-light.png` | Every non-expiring toast has × |
| 21 | Strata | The focus ring animates from 5px to 2px and adds a 4px halo: a double ring, which the baseline flagged as "loud" (#20) | `kit.css:23-33`; `renders/buttons-dark.png` | A single static 2px outline |
| 22 | Strata | Waiting thresholds contradict each other: "under one second nothing is shown" vs "Saving… shown only after 400ms" vs the research's ~300ms | rationale §4 "Across HQ"; `renders/feedback-light.png` | Tempered's 200 / 300 / 600ms |
| 23 | Strata | `.hq-material` uses `backdrop-filter`, which the kit's style test bans and the synthesis forbids animating | `kit.css:526` | Drop it |
| 24 | Strata | Its contrast report checks derived roles only for the palettes, so status-on-soft (3.6–4.4:1, table 2) is missed | `gen/contrast-report.md` §Slate onward | Add the pair to `PALETTE_CONTRAST_PAIRS` |
| 25 | Both | Nothing is drawn at 760×560 or in forced colours. Strata's 16px deck gap at the narrow size is unaddressed | Render lists | Round 2 (see the round-2 brief) |
