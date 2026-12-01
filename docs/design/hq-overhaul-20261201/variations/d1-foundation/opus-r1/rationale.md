# Tempered: D1 Foundation, refined evolution (opus-r1)

> Same material, finer grain.

Open `index.html` in any Chromium-class browser. URL parameters: `?theme=light|dark`, `?palette=graphite|slate|harbor|sage` (dark only), `?density=compact`, `?motion=reduce`, and `?screen=<id>` for a single 1440×900 stage. `?still=1` lands entrance animations on their final frame and is what the renders use. The header controls switch all of these live, and **Play motion** replays every entrance.

Files in this directory:

| File | What it is |
| --- | --- |
| `tempered-tokens.css` | The token proposal. It copies today's `--hq-*` roles and marks every proposal `[T+]` (new) or `[T~]` (changed value or definition). |
| `tempered-components.css` | `.hq-*` component styles built only on those tokens, including forced-state classes for the sheets. |
| `gallery.css`, `gallery.js` | Mockup scaffolding: shell chrome, generated state sheets, live contrast and hex readouts, filmstrips. None of it is part of the proposal. |
| `index.html` | The gallery: concept, three composed screens, nine sheets. |
| `renders/*.png` | 27 headless-Chromium captures at 1440×900 (list at the end). |

## 1. Concept

HQ already has the right bones: honest copy, a cool-neutral light theme, four warm-to-cool dark palettes that apply live, real keyboard paths, and Undo on every move. What it lacks is *finish*. Depth in dark mode is flat, so menus look like cards. Radii, weights and font sizes drift module by module. Selection is sometimes a stripe and sometimes a fill. Motion is one spring with no grammar for what moves when. Progress, saving and offline states are ambiguous.

**Tempered** keeps every identity decision (palettes, accent hues, type family, the StatusChip shapes, the copy voice) and re-cuts the foundation underneath so each surface, edge and transition is deliberate:

- **One light, one ladder.** Five surfaces (canvas → nav → sheet → raised → overlay) plus a sunken well, each paired with an elevation step e0–e4. In dark, shadows are tinted by the palette's own canvas, and a 1px rim light on the top edge separates layers the way a lit edge does.
- **Concentric geometry.** One radius ladder (2·4·6·8·10·12·14·pill) with a single rule, `inner = max(4, R − padding)`, absorbs the fourteen literal radii in module CSS.
- **Fewer, firmer type decisions.** A 13·14·16·20·24 ladder, three weights (400/500/600), tabular numerals wherever numbers change, and mono only for identifiers.
- **One focus language, one selection language.** A 2px ring at three fixed offsets. Selection is always a fill plus weight 600, never a stripe.
- **Motion with a grammar.** Enter decelerates, exit accelerates in about two thirds of the time, and things grow from where they came from. Three named springs carry their own durations. Perceived-performance timings keep feedback from flickering. Reduced motion means *dissolve, don't move*.

## 2. What changes versus today, and why

Baseline evidence: `baseline/shots/NNN-*.png` (numbers below) and `baseline/summary.md` issue numbers (#).

| Area | Today | Tempered | Why / evidence |
| --- | --- | --- | --- |
| Dark overlay surface | `--hq-surface-overlay` = `raised` in every dark palette (`packages/hq-ui/src/palettes.ts:175`) | `raised` + 6% text colour, plus an e2 ring and rim | Menus, popovers and toasts sit on cards of the same tone and read as more cards (source; the flat dark stack is visible in shots 007 and 008). |
| Dark elevation | `--hq-shadow-raised: none`; overlay shadow pure black at 55% (`packages/hq-ui/src/tokens/hq-tokens.css:247-254`) | e0–e4 scale: palette-tinted `--hq-shadow-ink` (canvas mixed with black), a hairline ring from text colour and `--hq-rim` inset top light | Pure-black shadows on the warm palette go muddy grey, and raised cards have no depth cue at all (source). |
| Light elevation | Two shadows (raised, overlay) | Same five steps. Light keeps cool ink `#182336` at low alpha: an ambient 1px plus a key-light blur | One scale for both themes, and drag (e4) is distinct from dialog (e3). |
| Borders | Dark `border-strong` = `border`; cards use `border-strong` in light | `border-strong` derived as border + 14% text; new `border-subtle` for dividers inside cards; card edge drops to `border` because depth now comes from e1 | Cards stop looking outlined, and dividers stop competing with edges. |
| Selection | Six module stripes (`inset 3px 0 0 accent`: run history, workbench rail, calendar agenda…) next to filled selection elsewhere | Filled `--hq-selected-bg` + weight 600 everywhere; new `--hq-selected-hover` | Two selection languages. A stripe is colour-only at 3px. |
| Focus | Mixed: some 2px outlines, some `box-shadow 0 0 0 3px accent-soft`, and a loud orange double stripe on the rail splitter | `outline: 2px var(--hq-focus)`, offset 2 (controls), 1 (fields), −2 (rows, cells, menu items) | #20, shot 115. One recognisable focus ring is learnable. |
| Type ladder | Title 17/24 (`hq-tokens.css:71`); modules add 11.5, 12.5, 13.5, 20, 22 and 24px literals, with weights 550/650/700 | 13·14·16·20·24 (+12 label, 11 meta), with weights 400/500/600 only. `title` 17→16, new `title-lg` 20 and `body-strong` 13/600 | The off-ladder sizes come from module CSS grep (table on the Geometry sheet). Fewer sizes, clearer hierarchy. |
| Numerals | Proportional everywhere | `--hq-numeric: tabular-nums lining-nums` on counts, times, dates, sizes and coordinates | Saved times, counters and inspector X/Y no longer jitter as they change (Numerals panel on the Type sheet). |
| Radius | Literals 1–18px across modules; tokens xs 3, sm 5, md 7 | Ladder 2·4·6·8·10·12·14·pill with the concentric rule; xs 3→4, sm 5→6, md 7→8; new `hairline` and `dialog` | Nested shapes now share a centre (menu item inside menu, thumb inside segmented control). |
| Status colours | Soft fills via per-module `color-mix(status 30–38%)` | `--hq-*-soft`, `--hq-*-edge`, and new `--hq-*-on-soft` text that clears 4.5:1 on its fill in every palette | Measured: dark danger text on its soft fill was 3.7:1 in Warm Graphite before the on-soft lift. It is now 5.0:1. |
| Secondary button (light) | Control fill with the 3:1 `controlBorder` edge | White push button with a soft edge `#C3CBD8` and e1 | Less heavy, more crafted. The label identifies the button (WCAG 1.4.11 does not require a visible boundary on a text button). Fields keep the 3:1 edge because the edge is what identifies a field. |
| Reduced motion | Every duration → 0ms (`hq-tokens.css:261-275`, asserted by `packages/hq-ui/test/motion.test.ts:38`) | Distances 0, scales 1, springs → standard ease, loops stop, and fades are capped at 90ms | A state change that snaps in 0ms is easy to miss. A 90ms dissolve is perceptible without movement. |
| Springs | One `--hq-ease-spring` (3% overshoot), with no duration attached | `snappy` (ζ1.0, 220ms), `gentle` (ζ0.74, 3%, 320ms, today's spring re-derived from physics: same 3% overshoot, peak about 40ms later at 320ms) and `lift` (ζ0.63, 7%, 420ms) | A spring needs its duration. Toggles should not overshoot, and drops should. |
| Feedback timing | Spinners appear at once; "Saved" wraps the filter bar | `delay-busy` 300ms, `min-busy` 600ms, `delay-skeleton` 200ms, `delay-saved-settle` 2.4s; busy buttons lock their width; SaveIndicator owns a fixed slot | #11 (Saved pushes content 42px, shots 084, 106, 108). Avoids flicker for fast saves. |
| Progress vs spinner | The getting-started ring reads as a spinner | Determinate progress is a ring or bar *with a track*. Indeterminate is a 270° arc. They are never swapped | #8 (shots 021, 022). |
| Offline / error states | Skeleton cards stay under a terminal "unreachable" banner; "Try again" has no checking state; errors repeat in card, bar and toast | StateView has six honest states. Skeletons appear only while loading, never under a terminal state. Retry goes busy and then reports. Each error has one home | #12 (shots 133, 134), #13 (shots 056, 058). |
| Toast stack | One pending change could show three stacked bars; a Design error toast followed the user across domains for 15+s | Repeats fold into "×2". A drain hairline shows remaining life and pauses on hover, focus and hidden windows. Failures and unknown results never drain. Domain-scoped toasts close on leaving, unless they carry Undo | #5 (shots 127–129), #13. |
| Glyphs | Empty boxes for some glyphs (#16) | Every icon is an inline SVG on one 1.6 stroke weight (`--hq-size-icon-stroke`); no glyph checkmarks | #16, shots 049, 060. This also bit the gallery: a ✓ rendered as tofu in the Liberation fallback and was replaced. |

What does **not** change: every editable palette role and value in `palettes.ts`, the light accent `#285BB5`, all five durations, the standard/enter/exit eases, today's spring character (3% overshoot, now `gentle`), the StatusChip shapes, toast lifetimes per tone (`packages/hq-ui/src/feedback/toast-store.ts:12`), z-layers, the preserved-content contract, and the font stack.

## 3. Flows it improves, step by step

### 3.1 Saving a draft (Social composer, screen 2)
1. The first keystroke shows **Unsaved changes** (hollow dot) in the header's fixed SaveIndicator slot. Nothing shifts (fixes #11).
2. On **Save draft** the button locks its width (a grid stacks the label and busy face). For 300ms nothing changes. Fast saves never flash a spinner.
3. Past 300ms the label crossfades to a spinner and **Saving…**, which holds at least 600ms so it never blinks.
4. On success a tick draws in 240ms and the indicator reads **Saved 14:02** in text colour. After 2.4s it settles to subtle.
5. Failure gives **Not saved · Retry** (danger square) that never settles. Offline gives **Offline · kept on this device**. An indeterminate result gives **Save result unknown · Check**. Each state is a word plus a shape, announced through a polite live region.
6. If the draft changed in another window, an inline notice offers **Load their version** / **Keep editing**, with no modal (screen 2).

### 3.2 Moving a card (Work board, screen 3)
1. Pointer-down lifts the card to scale 1.02 with e4 in 160ms. The origin collapses and neighbours make room with `--hq-motion-layout` (240ms, emphasized).
2. The drop slot is an accent-tinted dashed well the size of the card (122px on screen 3), so the landing spot is unambiguous in every palette.
3. Release settles into the slot on `spring-lift` (420ms, 7% overshoot). Under reduced motion it is a 90ms dissolve in place.
4. A toast reports **Archived "Pick up the bulb order" · Planning change only · no run started** with **Undo** (Ctrl Z) first. Its drain hairline pauses while hovered or focused.
5. The landed card flashes accent-soft for 1.2s (`hq-flash`), which survives reduced motion as colour only.

### 3.3 Destructive confirm (Overlays sheet)
1. The dialog enters at e3 and radius 14 over a palette-tinted scrim (enter 240ms: 8px rise, scale 0.96 → 1).
2. Focus lands on the **safe** action for irreversible deletes and on the destructive action for undoable ones. This one is undoable ("Undo for 8 s after"), so **Remove** takes focus.
3. Escape and the scrim cancel, and focus returns to the trigger. Exit is 160ms with the exit ease.

### 3.4 Picking from a combobox (Buttons and fields sheet)
1. Typing opens the listbox from the field (popover-in: gentle spring, scale 0.98 → 1, 4px).
2. The matched prefix is underlined in the accent with weight 600; counts sit right in tabular figures.
3. **Create brand "lark"** is always the last row, so a new value never needs a separate form.
4. Arrow keys move the shared filled highlight (`aria-activedescendant`). Enter selects, Escape closes and keeps the typed text, and the clear button is a 16px ghost target.

### 3.5 Loading, failing and offline panels (Feedback sheet)
1. Under 200ms: nothing is drawn, so no skeleton flash.
2. Past 200ms: a skeleton shaped like the final layout (avatar, two lines, trailing pill), with the sheen staggered 40–80ms.
3. **Error**: names the service, says *Nothing was changed*, offers **Retry** (goes busy, then reports) and **Copy details**.
4. **Offline**: a distinct glyph and copy (*Changes are kept on this device…*) with **Try again**. It is never drawn over skeletons (#12).
5. **Unavailable** (*HQ collects nothing…*) and **Unknown** (*may or may not have landed*) are separate states with their own shapes, so "can't" is not confused with "don't know".

### 3.6 Expected-but-missing behaviours added
- Tooltips: 500ms delay, then a 300ms skip window in which neighbouring tooltips open instantly. Keyboard focus shows them too. Escape hides.
- Busy buttons ignore repeat activation and keep focus. `aria-busy` is set, and the verb changes ("Saving…").
- Segmented controls and tabs: one sliding filled indicator, arrow keys roving, Home/End jump. Tabs measure their own indicator.
- Switches stretch the thumb while pressed (12 → 15px), the way a physical toggle loads.
- Sliders show their value in a tooltip while dragging, with ticks labelled in tabular figures.
- Checkbox has a mixed state ("Mixed · 2 of 5") and an inline required-error pattern.
- Toast stack: "+2 earlier" collapses older toasts. F6 reaches the region, and Escape dismisses the focused toast.
- Density: `[data-hq-density="compact"]` rescales controls (30→26), rows (32→28) and calendar hours (48→40) without touching type size.

## 4. Component and state specs

All sizes are comfortable / compact. Every component is drawn in rest, hover, pressed, focus, disabled and (where relevant) busy, selected, invalid and open on the sheets.

**Buttons** (sheet 9). Heights 24·30·36 (compact 22·26·32), radius `control` 8 (sm 6), padding `--hq-pad-control-x` 12, label 500 12/16, icon 16 with gap 6.
- *Primary*: accent fill, `on-accent` text, 1px `accent-edge`, a light-only top sheen, and e1.
- *Secondary*: light is a white push button with edge `#C3CBD8` and e1; dark is the `control` fill with a 65% control-border edge.
- *Ghost* and *accent ghost*: transparent, with hover/pressed overlays from text colour.
- *Danger*: `danger-fill` with white text. *Danger ghost*: danger text.
- *Icon*: square at control height.
- *Toggle*: `aria-pressed`, filled when on.
- States: hover is overlay 5.5% (light) or 7% (dark); pressed is 10–12% plus scale 0.97; focus is the ring at offset 2; disabled uses `control-disabled` with subtle text and no shadow.
- *Busy*: a spinner after 300ms, held ≥600ms, with the width locked.

**Fields** (sheet 9). Height 30, radius 8. Background: light is white; dark is `sunken`. Edge `border-control` (3:1), hover `border-control-hover`.
- Focus is the ring at offset 1, and the edge turns accent.
- Invalid has a danger edge plus an icon and message below ("Enter a full address, starting with https://").
- Disabled is a fill. Read-only is a dashed edge in mono for identifiers.
- Affixes: leading icon, trailing keycap or unit.
- Textarea: a guide counter (a small determinate ring plus a tabular count), labelled "illustrative" where the limit is not enforced.
- Select: the chevron sits in a fixed 16px slot, with the quiet variant borderless until hover.
- Listbox: overlay surface, e2, radius 10, rows 28 at radius 6, inset 4 (concentric).

**Segmented control and tabs** (sheet 10).
- Segmented: sunken track, 2px inset, a thumb at radius `control − 2` that slides on `spring-snappy` with no overshoot. The selected label is 600 in `selected-fg`. Icon and small variants exist.
- Tabs: pill tabs for page-level navigation and line tabs inside panels. Both have one measured indicator, and counts appear as badges.

**Checkbox, radio, switch, slider** (sheet 10).
- 16px boxes with a 1.5px `border-control` edge, filled accent when on.
- The tick stroke draws in 160ms after a 40ms delay; the radio dot scales on snappy.
- Switch: 30×18 track, 12px thumb; the press stretches the thumb.
- Slider: 4px track, 16px thumb, a value tooltip while dragging, and tabular ticks.

**Cards** (sheet 11). Raised, e1, edge `border`, radius 10, padding 12.
- Hover: e2, −1px, edge `border-strong`.
- Selected: a 2px accent ring with no fill, so tags stay readable.
- Focus: ring at offset 2.
- Dragging: e4 at scale 1.02.
- Drop slot: accent wash with a dashed accent edge.
- Pending save: dashed edge with an inline "Saving…".
- Archived: `control-disabled`, all text subtle.

**Chips, tags, badges, StatusChip** (sheet 10).
- *Chips* filter and choose: pill, 24, `border-strong` edge, pressed = selected fill. A key:value chip shows the value at 600, and removable chips have a 16px ×.
- *Tags* describe: radius 4, 11/16 at 600, soft fill plus `on-soft` text. Module hues (why, date kind) follow the same on-soft rule.
- *Badges* count: pill, tabular. Variants are neutral, soft accent, solid accent "New", danger count and dot.
- *StatusChip* reports: shape + word (+ detail), always. The shapes are unchanged: filled dot, half-disc, square, ringed dot, spinning arc, dashed ring, slashed ring, hollow ring. A new **boxed** variant (22px pill, soft fill, edge, on-soft label) is for list rows.

**Panels, sheets, dialogs** (sheet 11, screens 1–3).
- Panel: raised, e1, radius 10. Rows are 32 (compact 28) with hover overlay, selected fill and focus inset −2.
- Side sheet: raised at e3 and radius 12, entering 24px from its edge in 240ms.
- Dialog: overlay surface at e3, radius 14, padding 20, footer actions right-aligned with the safe action first, and an optional left meta ("Undo for 8 s after").

**Menus, popovers, tooltips** (sheet 11, screen 1).
- Menu and popover: overlay surface, e2, radius 10, inset 4, items 28 at radius 6.
- Menu rows carry a section eyebrow, keycaps right, a disabled reason ("not set up"), and the danger item last behind a separator.
- They open from the trigger's corner at 320ms on `gentle` (90% complete by ~110ms) and close in 90ms with the exit ease.
- Tooltip: `tooltip-bg` (near-black in light, overlay + 10% text in dark), radius 6, a small arrow, with keycap support.

**Toasts** (sheet 12, screen 3).
- Overlay surface at e2, radius 10, in a fixed-width bottom-right column. Icon, title, an optional detail line, then actions with Undo first, then the dismiss button.
- Enter: 16px rise + scale 0.96 on gentle. Exit: 16px slide + fade, then the stack closes on the emphasized ease.
- The drain hairline is a 2px accent bar using linear scaleX.
- The progress variant carries a determinate bar and Cancel. Error and unknown toasts never drain.

**SaveIndicator** (sheet 12). Six states, each a shape and a word: Saved {time}, Saving…, Unsaved changes, Not saved · Retry, Offline · kept on this device, and Save result unknown · Check. The slot has a fixed position and a stable width.

**StateView** (sheet 12). Empty, loading skeleton, error, offline, unavailable and unknown. Each has a 40px glyph tile with a tinted fill, a heading at 600 14/20, body text in muted, and at most one primary plus one secondary action.

## 5. Motion spec

Rules:
- Enter decelerates; exit accelerates and takes about two thirds of the enter time.
- Things grow from where they came from: menus from their trigger, sheets from their edge, toasts from below.
- Springs carry their own durations.
- Preserved content (`data-hq-content`) never scales, fades or springs. Artboards follow the pointer 1:1, and only their chrome animates.

| Trigger | Property | Duration | Easing / spring | Distance · scale | Reduced motion |
| --- | --- | --- | --- | --- | --- |
| Hover (button, chip, row) | background, border, colour | 90ms | `--hq-motion-hover` | — | unchanged (colour only) |
| Press | scale | 60ms in · 90ms out | standard | 0.97 | no scale; colour still changes |
| Busy (button) | label ↔ spinner + verb crossfade | 160ms after 300ms; holds ≥ 600ms | standard | 4px slide | 90ms crossfade, no slide |
| Segmented thumb · tab indicator | translate, width | 220ms | `--hq-spring-snappy` | to target | 90ms dissolve to new position |
| Switch | thumb translate · track colour · press stretch | 220ms | spring-snappy | 12px · thumb 12→15px held | position snaps, 90ms colour |
| Checkbox · radio | tick stroke draw · dot scale | 160ms (40ms delay) | standard · snappy | — | 90ms fade |
| Card hover | translate, shadow e1→e2, edge | 90ms | standard | −1px | shadow and edge only |
| Drag lift | scale, shadow e4 | 160ms | standard | 1.02 | shadow only |
| Drop · reorder settle | transform to slot | 420ms | `--hq-spring-lift` | distance to slot · 7% | 90ms dissolve in place |
| Neighbours make room (FLIP) | transform | 240ms | `--hq-ease-emphasized` | measured | jump |
| Menu · popover · listbox open | opacity, scale, y (origin = trigger) | 320ms (90% by ~110ms) | `--hq-spring-gentle` | −4px · 0.98 | 90ms fade |
| Menu · popover close | opacity, scale | 90ms | exit | 0.98 | 90ms fade |
| Tooltip | opacity, y | 160ms after 500ms (0 in skip window) | enter | 2px | 90ms fade, same delays |
| Dialog open · close | opacity, y, scale · scrim opacity | 240ms · 160ms | enter · exit | 8px, 0.96 · 0.98 | 90ms fade |
| Side sheet · inspector | x, opacity | 240ms · 160ms | enter · exit | 24px · 16px | 90ms fade |
| Toast enter | y, scale, opacity | 320ms | spring-gentle | 16px · 0.96 | 90ms fade |
| Toast exit | x, opacity; then stack height | 160ms + 240ms | exit · emphasized | 16px | 90ms fade; stack jumps |
| Toast drain | scaleX 1→0 (pauses on hover, focus, hidden) | toast lifetime | linear | — | kept: it is progress, not motion |
| Save indicator | spinner (after 300ms, `--hq-delay-busy`) → tick draw → settle | 240ms draw · 2.4s settle | standard | — | words swap, no draw |
| Skeleton | sheen sweep (after 200ms) | 1.6s loop, staggered 40–80ms | standard | — | static fill |
| Page · domain switch | old fade · new rise | 90ms · 240ms | exit · enter | 8px | 90ms crossfade |
| Landed highlight (hq-flash) | background accent-soft → none | 1200ms | standard | — | kept (colour only) |
| Preserved content | never animated | — | — | artboards follow the pointer 1:1 | n/a |

Springs are `linear()` samples of a damped spring, x″ = −k(x−1) − c·x′, at 22–23 evenly spaced points:
- `snappy`: k900, c60, ζ1.0, no overshoot.
- `gentle`: k380, c29, ζ0.74, 3% overshoot. It matches today's `--hq-ease-spring` in overshoot and settle; today's hand-placed samples peak at 47% of the duration and the physical curve at about 59%. `--hq-ease-spring` becomes an alias, which is a small, deliberate softening.
- `lift`: k420, c26, ζ0.63, 7% overshoot.

The Motion sheet draws every curve and shows each component's keyframes as a filmstrip paused at 0, ¼, ½, ¾ and 1.

## 6. Accessibility

**Contrast**, measured live in the gallery (Type and colour sheet) on the raised surface, as status text / status text on its soft fill:

| Palette | Success | Warning | Danger | Info | Neutral |
| --- | --- | --- | --- | --- | --- |
| Light | 5.7 / 4.9 | 6.2 / 5.4 | 6.0 / 5.1 | 6.9 / 5.9 | 6.4 / 5.6 |
| Warm Graphite | 5.6 / 5.3 | 6.0 / 5.4 | 4.6 / 5.0 | 4.8 / 5.1 | 6.0 / 5.7 |
| Slate | 5.4 / 5.2 | 5.5 / 5.2 | 4.6 / 4.9 | 4.7 / 4.9 | 5.9 / 5.5 |
| Harbor | 5.9 / 5.3 | 5.6 / 5.3 | 4.6 / 4.9 | 4.7 / 4.9 | 6.0 / 5.5 |
| Sage | 5.2 / 4.7 | 4.9 / 4.7 | 4.6 / 4.6 | 4.6 / 4.6 | 5.5 / 5.1 |

Every pair clears 4.5:1. Before the `-on-soft` tokens, dark danger and info text on their soft fills measured 3.7–4.4:1. The fix lifts the status hue 42% toward white for text on a soft fill, in dark only.

Text, muted and accent roles keep today's palette values, which `packages/hq-ui/test/contrast.test.ts` already holds at 4.5:1 (112 pairs). Focus and `border-control` stay at 3:1 non-text. New overlays derive from text colour, so they cannot reduce text contrast. The dark overlay surface (+6% text) was checked by eye in all four palettes. It still needs to be added to the contrast pairs.

**Focus**:
- A 2px `--hq-focus` outline: offset 2 for controls, 1 for fields, −2 inside rows, cells and menu items.
- Never colour-only and never a stripe.
- Cards add the ring outside their selection ring, so focus and selection can coexist. See "Keyboard focus" next to "Selected" on the Overlays sheet.

**Keyboard**:
- Segmented controls and radios: arrow keys roving with a single tab stop.
- Tabs: arrows plus Home/End, activation on focus.
- Menus: arrow keys and typeahead; Escape returns to the trigger.
- Combobox: `aria-activedescendant`.
- Dialog: focus trap, initial focus by undoability, Escape cancels.
- Toasts: F6 reaches the region, Escape dismisses the focused toast, and the drain pauses on focus.
- Sliders: arrow keys step 1, Page keys step 4, Home/End jump.
- Busy buttons keep focus and ignore activation.

**Reduced motion** (`prefers-reduced-motion` or `data-hq-motion="reduce"`):
- Distances 0, scales 1, springs → standard ease, stagger 0.
- Durations capped at 90ms; instant stays 0.
- Skeleton sheen and indeterminate loops stop; spinners slow to 2.4s per turn.
- Toast drain stays, because it is information, not decoration.
- The gallery's `?motion=reduce` shows all of it.

**Forced colours**:
- Overlays, buttons, chips, cards and segmented tracks gain a 1px `CanvasText` border.
- Selected and active items get a 2px `Highlight` outline; indicators and thumbs fill with `Highlight`.
- StatusChip shapes become `CanvasText` outlines. Shape still distinguishes state, because shape was never colour-only.
- Focus uses `Highlight`.

**Non-colour cues**: status = shape + word; selection = fill + weight; invalid = edge + icon + message; required = message.

## 7. Implementation notes

| File | Change |
| --- | --- |
| `packages/hq-ui/src/tokens/hq-tokens.json` → `hq-tokens.css` | Add the `[T+]` tokens and the `[T~]` light values: type, radius ladder, space paddings, sizes, the motion springs, durations, pairs and delays, elevation e0–e4 with aliases, and the reduced-motion block. Keep the old names as aliases (`--hq-shadow-raised` → `--hq-elev-1`, etc.) for one release. |
| `packages/hq-ui/src/palettes.ts` (`paletteTokens`) | Derive the dark roles from the editable palette: `surface-overlay` (raised + 6% text, replacing `= raised` at line 175), `border-strong`, `border-subtle`, `selected-hover`, `shadow-ink`, `rim`, `scrim`, `tooltip-*`, `kbd-*`, and the `*-soft`, `*-edge` and `*-on-soft` families. No editable role changes, so saved custom palettes keep working. |
| `apps/desktop/src/appearance/generated-roles.ts`, `appearance.css` | Regenerate. The Appearance preview tiles should show e2 over a card so overlay separation is visible when editing a palette. |
| `packages/hq-ui/src/contrast.ts` + `test/contrast.test.ts` | Add pairs: `*-on-soft` on `*-soft@raised` at 4.5, `text` on `surface-overlay` at 4.5, `tooltip-fg` on `tooltip-bg` at 4.5. |
| `packages/hq-ui/src/motion/motion.ts`, `Presence.tsx`, `useListMotion.ts`, `motion.css` | Make `durationMs()` return the capped reduced value (90ms fades, 0 movement) instead of 0. Add `spring(name)` returning `[duration, easing]`. Cap stagger after the 8th item. |
| `packages/hq-ui/src/components/hq-ui.css`, `Button.tsx` | Variants per the sheet, plus the busy stack with `--hq-delay-busy`/`--hq-min-busy` (via `feedback/useAsyncAction.ts`) and the light secondary push button. |
| `Tabs.tsx` | A measured indicator (`--x`/`--w`) on `--hq-motion-toggle`; the line variant. |
| `Menu.tsx`, `Dialog.tsx` | Overlay surface and e2/e3, transform-origin from the trigger, popover in/out pairs, and initial focus by undoability. |
| `StatusChip.tsx` | `boxed` prop. Shapes unchanged. |
| `SaveIndicator.tsx` | Six states, fixed slot, tick draw, settle after 2.4s. |
| `StateView.tsx`, `motion/Skeleton.tsx` | `offline`, `unavailable` and `unknown` variants; layout-shaped skeleton rows; `--hq-delay-skeleton`. |
| `feedback/feedback.css`, `ToastViewport.tsx`, `toast-store.ts` | Drain hairline (pause on hover/focus/hidden; already in the store's timer model), repeat folding "×2", the "+N earlier" collapse, and domain scoping. Lifetimes unchanged. |
| `panel/panel.css`, `Splitter.tsx` | e1 and edge rules; the splitter focus becomes the standard ring (fixes the double stripe). |
| `calendar/calendar.css` | 48px literal → `--hq-size-calendar-hour` (density-aware). |
| New primitives in `components/` | `Segmented`, `Checkbox`, `Radio`, `Switch`, `Slider`, `Combobox`, `Tooltip`, `Popover`. Today modules hand-roll these. |
| `modules/**/*.css` | Migrate the literals in the Geometry sheet's table: radii → ladder; `--wk-shadow-*` → `--hq-elev-*`; 650/550/700 → 600; 11.5/12.5/13.5px → meta/label/body-strong; stripes → filled selection; `color-mix(status …)` → `*-edge`. This is mechanical and can be done module by module because the aliases keep old names alive. |

Stays as is: `PreservedContent.tsx` and `[data-hq-content]` (never animated, filtered or themed), z-layers, nav state, the toast lifetimes, and all palette data.

## 8. Risks

- **Test expectations move.** `motion.test.ts:38` asserts every reduced duration is `0ms`. The 90ms dissolve deliberately breaks that and needs the test rewritten to assert "no distance, no scale, durations ≤ 90ms".
- **Secondary-button edge policy.** The light secondary edge drops below 3:1 (`#C3CBD8` on white is about 1.6:1). That is defensible under WCAG 1.4.11 because the label identifies the control. On icon-only buttons the icon plays that role, drawn in text colour well above 3:1. It is still a policy change, and it should be written into the contrast notes so a future reviewer does not "fix" it back.
- **Title 17 → 16.** Every dialog and panel title moves 1px. Small, but it touches many snapshots.
- **Derived roles and custom palettes.** Overlay (+6% text), `border-strong` (+14%), shadow ink and the on-soft lift are all computed from editable roles. An extreme custom palette could produce weak overlay/card separation or an on-soft pair under 4.5:1. `paletteTokens()` should clamp, and the Appearance editor should warn, the way it already does for the editable pairs.
- **Renders use fallback fonts.** The render host has only Liberation fonts: 500 renders as 400, and 600 as 700. Weights look heavier and labels lighter than they will in IBM Plex Sans or SF. Spacing was tuned against the fallback.
- **Migration surface.** Module CSS has about 190 literal occurrences (Geometry sheet table). Aliases make the change incremental, but until it finishes two vocabularies coexist.
- **Engine features.** `light-dark()`, `color-mix()` and `linear()` easing are already used by today's tokens (`hq-tokens.css:14` and `:139`), so nothing here raises the engine floor.

## 9. Honest self-critique

- **It is conservative by design, and that cuts both ways.** A user will notice "it feels nicer" before they can name a change. That makes the direction hard to sell from one screenshot. The composed screens look like today's HQ, done carefully, and the value is in the sheets.
- **The secondary push button is the most opinionated change and the least proven.** It looks right on white sheets, but on the light `surface` (#FAFBFD) its edge is faint. A 1px darker edge may be needed after real-font testing.
- **Elevation in dark leans on hairline rings.** At e2–e4 the ring does most of the separating work, and the tinted shadow mostly adds warmth. Users on low-contrast displays may not see the rim light at all. It is subtle by intent, but it might be invisible.
- **Motion is specified more than it is shown.** The filmstrips and the replay button prove the keyframes, not the feel. Spring-lift's 7% overshoot on drop could read as bouncy on a 60Hz panel. It needs a prototype in the real board.
- **The on-soft lift is uniform.** Lifting every hue 42% toward white can wash out warm hues (amber and orange tags lose some saturation in dark). Per-hue values would look better, at the cost of more tokens.
- **Density is only half designed.** Compact rescales controls, rows and the calendar, but the sheet does not show a whole compact screen, and the toast and dialog paddings do not respond to density yet.
- **Three gallery-only crutches exist:** forced-state classes, a `still` mode for deterministic renders, and an early theme script, because colour transitions otherwise start from the wrong scheme. The last one is a real lesson for HQ too: set `data-theme` before first paint, or every component with a colour transition animates from light to dark on launch.

## 10. New and changed tokens

`[T+]` = new, `[T~]` = changed. Everything else in `tempered-tokens.css` is copied unchanged from `hq-tokens.css`/`palettes.ts`.

**New (51 declarations + groups)**

- `--hq-selected-hover`
- `--hq-border-subtle`: dividers inside cards
- `--hq-accent-soft-hover`
- `--hq-success-edge`: replaces per-module color-mix()
- `--hq-warning-edge`
- `--hq-danger-edge`
- `--hq-info-edge`
- `--hq-success-on-soft`: text on a soft fill: 4.5:1 in every palette (dark lifts the hue 42% toward white)
- `--hq-warning-on-soft`
- `--hq-danger-on-soft`
- `--hq-info-on-soft`
- `--hq-accent-on-soft`
- `--hq-neutral-soft`
- `--hq-shadow-ink`: palette-tinted: warm shadows on Warm Graphite
- `--hq-rim`: dark top-edge light
- `--hq-tooltip-bg`
- `--hq-tooltip-fg`
- `--hq-tooltip-muted`
- `--hq-kbd-bg`
- `--hq-kbd-edge`
- `--hq-button-primary-sheen`: top-down sheen colour, light only
- `--hq-input-bg-hover`
- `--hq-input-edge-hover`
- `--hq-card-edge-hover`
- `--hq-type-title-lg`: page titles (absorbs Work 20px, 22px, Social 24px headers)
- `--hq-type-title-lg-tracking`
- `--hq-type-body-strong`: card titles (absorbs Work 13.5px)
- `--hq-type-mono`: IDs, hex, paths, keycaps only
- `--hq-numeric`: counts, times, dates, sizes, coordinates
- `--hq-font-features-ui`
- `--hq-pad-control-x`
- `--hq-pad-card`: density-aware
- `--hq-pad-panel`
- `--hq-gap-section`
- `--hq-gutter-page`
- `--hq-radius-hairline`: bars, indicators, now-line, splitter grip (absorbs 1px, 2px)
- `--hq-radius-dialog`: dialogs, command palette (absorbs 14px, 18px)
- `--hq-border-width`: every divider and edge
- `--hq-border-width-strong`: focus and drop targets only; never a selection stripe
- `--hq-size-row`: list and nav rows
- `--hq-size-calendar-hour`: TimeGrid hour (calendar.css hard-codes 48px)
- `--hq-size-icon-stroke`: one stroke weight for every 16px icon
- `--hq-ease-emphasized`: layout moves: columns, panels resizing, reorder
- `--hq-ease-linear`: progress and toast drain only
- `--hq-duration-spring-snappy`
- `--hq-duration-spring-gentle`
- `--hq-duration-spring-lift`
- `--hq-motion-distance-xs`
- `--hq-motion-scale-popover`: menus and popovers grow from their trigger
- `--hq-motion-scale-lift`: dragged card
- `--hq-motion-stagger-max`: items after the 8th share the last delay
- Elevation `--hq-elev-0` … `--hq-elev-4`
- Springs `--hq-spring-snappy`, `--hq-spring-gentle`, `--hq-spring-lift`
- Perceived-performance timings `--hq-delay-tooltip`, `--hq-delay-tooltip-skip`, `--hq-delay-skeleton`, `--hq-delay-busy`, `--hq-min-busy`, `--hq-delay-saved-settle`
- Semantic motion pairs `--hq-motion-hover`, `-press`, `-toggle`, `-popover-in/out`, `-dialog-in/out`, `-sheet-in/out`, `-toast-in/out`, `-layout`, `-lift`, `-drop`
- Density block `[data-hq-density="compact"]` (control sizes, row, calendar hour, paddings, section gap)

**Changed (25 declarations + groups)**

- `--hq-surface-overlay`: dark: floats above cards (was = raised)
- `--hq-border-strong`: dark: was = border
- `--hq-scrim`: palette-tinted
- `--hq-shadow-raised`: alias
- `--hq-shadow-overlay`: alias
- `--hq-shadow-drag`: alias
- `--hq-rail-item-bg-hover`: overlay, palette-agnostic
- `--hq-button-secondary-bg`: light: raised push button
- `--hq-button-secondary-bg-hover`
- `--hq-button-secondary-bg-pressed`
- `--hq-button-secondary-edge`: text buttons: label identifies (WCAG 1.4.11)
- `--hq-button-secondary-edge-hover`
- `--hq-button-ghost-bg-hover`: overlay
- `--hq-button-ghost-bg-pressed`: overlay
- `--hq-input-bg`: light: white field, 3:1 edge kept
- `--hq-card-edge`: was border-strong: depth comes from elev-1
- `--hq-type-title`: was 17/24: lands on the 13·14·16·20·24 ladder
- `--hq-type-title-tracking`
- `--hq-type-eyebrow`: 500→600: uppercase needs weight
- `--hq-type-eyebrow-tracking`
- `--hq-type-meta-tracking`
- `--hq-radius-xs`: 3→4: keycaps, skeleton text, checkbox (absorbs 3px, 4px)
- `--hq-radius-sm`: 5→6: chips, badges, menu items, tooltips (absorbs 5px, 6px)
- `--hq-radius-md`: 7→8: = control (absorbs 7px, 8px)
- `--hq-ease-spring`: alias: same 3% overshoot as today's curve, peak ~40ms later
- Reduced-motion block: 90ms dissolves instead of 0ms

## 11. Renders

| Screen | Light | Dark (Warm Graphite) |
| --- | --- | --- |
| Design: Review canvas, Add menu, inspector, tooltip | `renders/design-light.png` | `renders/design-dark.png` |
| Social: draft composer, conflict notice, date popover | `renders/social-light.png` | `renders/social-dark.png` |
| Work: status board mid-drag, detail sheet, Undo toast | `renders/work-light.png` | `renders/work-dark.png` |
| Surfaces and elevation (all five palettes side by side) | `renders/surfaces-light.png` | `renders/surfaces-dark.png` |
| Type, numerals and colour roles (live contrast) | `renders/type-color-light.png` | `renders/type-color-dark.png` |
| Radius, spacing, borders, density | `renders/geometry-light.png` | `renders/geometry-dark.png` |
| Motion tokens, curves and filmstrips | `renders/motion-light.png` | `renders/motion-dark.png` |
| Motion spec table | `renders/motion-spec-light.png` | `renders/motion-spec-dark.png` |
| Buttons and fields | `renders/buttons-inputs-light.png` | `renders/buttons-inputs-dark.png` |
| Segmented, tabs, toggles, chips, StatusChip | `renders/selection-light.png` | `renders/selection-dark.png` |
| Cards, panels, dialog, menu, popover, tooltip | `renders/overlays-light.png` | `renders/overlays-dark.png` |
| Toasts, SaveIndicator, StateView | `renders/feedback-light.png` | `renders/feedback-dark.png` |

Palette extras: `renders/design-dark-sage.png`, `renders/social-dark-slate.png`, `renders/work-dark-harbor.png`.

Total: 27 PNGs.

The three composed screens use only the components on the sheets, with synthetic data (Larkspur Tea Co., Autumn launch, the garden-shed board). Each is rendered in light and in Warm Graphite dark. Three palette extras check that tinted shadows, rim light and accents follow the palette: Design in Sage, Social in Slate, Work in Harbor.
