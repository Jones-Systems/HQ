# Strata — D1 Foundation, producer `fable-r1`, round 1

Stance: bolder evolution. Open `index.html` (add `?theme=dark`, `?palette=slate|graphite|harbor|sage`,
`?screen=<board>`, `?motion=reduce`). Renders are in `renders/`. All data is fictional.

## 1. Concept

**Strata** gives HQ four physical levels and makes every component belong to exactly one of them.

| Level | What lives there | How it is drawn |
| --- | --- | --- |
| Well | The window: title bar, domain rail, the gap around the work. Also recessed tracks and board columns | `--hq-canvas` or `--hq-surface-sunken`, a faint inner shadow (`--hq-well-inset`) |
| Deck | The one sheet the user works on | `--hq-surface`, radius 14, an 8px gap of well on every side |
| Key | Anything that can be pressed or picked up: cards, secondary buttons, segmented thumbs, fields in light | `--hq-key` or `--hq-surface-raised`, a hairline ring, a lit top edge (`--hq-lip-inset`), a 1px drop |
| Float | Menus, popovers, toasts, sheets, dialogs, a card in the hand | The same fill as a key, a stronger ring, a long shadow tinted by the palette |

Three behaviours follow from that model and carry the personality:

1. **Keys travel.** A press moves the key 1px down and swaps its drop shadow for an inner shadow. Nothing
   scales except icon buttons and chips, which are too small to travel.
2. **Selection is one plane that glides.** HQ's filled selection stays, but it is a single element per group
   that moves to the chosen sibling on a spring. The rail pill already does this today; Strata makes it the one
   primitive for rail, navigation rows, tabs and segmented controls.
3. **Depth is derived, never hand-picked.** Shadow colour, ring, lip and every categorical hue are computed
   from the palette's own roles, so Slate, Warm Graphite, Harbor and Sage each get depth in their own colour
   and no module needs a literal shadow or hex value.

It is still HQ: the same accent values, the same 29 palette roles, the same 8px control radius, the same control
heights (24, 30, 36), the same spacing scale, the same durations and easings, filled selection with no stripes,
and no motion, filter or opacity on `data-hq-content`.

## 2. What changes versus today, and why

Evidence is either a baseline shot (number prefix of a file in `baseline/shots/`) or a source file. Counts were
taken with grep over the 64 CSS files under `modules/` and the kit CSS on this branch.

| Topic | Today | Strata | Why |
| --- | --- | --- | --- |
| Light planes | Canvas `#F3F5F9`, surface `#FAFBFD`, raised `#FFFFFF`: 96.5, 98.6 and 100 L*. Canvas to surface contrast is 1.05:1. In shot 031 the rail, sidebar, page and inspector read as one sheet split by hairlines | Canvas `#E9EDF3` (93.6 L*), nav `#F2F4F8`, surface `#FBFCFE`, sunken `#EEF1F6`. Canvas to surface is 1.15:1. Raised is unchanged | The deck has to read as an object before any shadow is added. All text and control pairs were re-tested on the darker canvas (section 7) |
| Elevation | Three shadows. `--hq-shadow-raised` is `none` in dark; the light shadow is a warm grey (`25, 26, 22`) on a cool surface and dark uses pure black (`packages/hq-ui/src/tokens/hq-tokens.css`). Work keeps its own ladder: `--wk-shadow-card/-lift/-drag/-pop`, 21 uses. 11 more `box-shadow` values use literal `rgba()` | `--hq-elev-0` to `--hq-elev-5`: ring, key shadow and ambient shadow, tinted by `--hq-shadow-rgb` (mixed from each palette's canvas) and scaled by `--hq-shadow-k` (1 in light, 2.6 in dark). The three old names become aliases of steps 1, 3 and 4 | One recipe that works in five schemes, and a home for the Work ladder |
| Dark depth | `paletteTokens()` in `packages/hq-ui/src/palettes.ts` sets overlay equal to raised and border-strong equal to border. Shot 008: cards, columns and the page differ by fill only | Floats keep the raised fill and separate by ring, lip and shadow. Border-strong becomes border mixed 14% toward text | Measured finding: none of the four palettes has contrast headroom above `raised` without failing muted text, so dark depth has to come from edges and shadow, not from a lighter fill |
| Secondary buttons | A 3:1 outline on every one. Shot 031 shows "Compare", "Add view" and "Add version" as dark outlined boxes that weigh as much as the primary | A raised key: `--hq-key` fill, hairline ring, lip, 1px drop. The 3:1 edge stays on fields, checkboxes, radios and switch tracks, where the edge is the only thing that identifies the control | Outlines everywhere read as a wireframe and flatten hierarchy. WCAG 1.4.11 does not require a boundary when the label identifies the control. `prefers-contrast: more` or `data-hq-contrast="more"` brings the 3:1 edge back on every key and plane |
| Selection | Filled plane in the kit. Module CSS still draws 20 side stripes (`border-left: 2px/3px` 12 times, `inset 2px/3px 0 0` 8 times). Shot 008 shows them on Work cards; shot 031 marks the current version with a blue top edge | The filled plane plus a faint accent ring and weight 600. Stripes map to the plane, a tint or a hue chip. The plane glides | One selected treatment, as the identity already says, and a reason for the eye to follow a change |
| Type | Tokens give seven steps (10.5, 11, 12, 13, 14, 17, 24). Module and kit CSS use 16 distinct `font-size` literals. The synthesis counts four different page-title sizes for one role | 11, 12, 13, 15, 18, 22, 28 on a 1.2 step. New roles: `title-lg` (page titles, 22), `body-strong`, `chip`, `stat`, `mono`, `kbd`. Rail and eyebrow move from 10.5 to 11. `--hq-numeric` turns on tabular figures for counts, times and sizes | One page-title role, no half-pixel sizes, a real top step for figures |
| Radius | 3, 5, 7, 10, 12 and an 8px control. Module CSS sets 16 distinct literal radii | 2, 4, 6, 8, 12, 16 plus semantic aliases (`chip`, `item`, `popover`, `card`, `panel`, `dialog`, `deck`). Rule: inner radius = outer radius minus inset, floor 4. A popover is 10 because an item is 6 and the inset is 4 | An even grid that nests, and names so nobody picks a number |
| Categorical hues | Work and Social define their own hues (29 hex values in `modules/work/theme/work-theme.css` and `modules/social/ui/social-ui.css`). On the real dark palettes several fail 4.5:1 as text: Work's blue on Sage `raised` is 2.96:1 | `--hq-hue-{coral, amber, lime, green, teal, cyan, blue, violet, pink, grey}` and `-soft`, generated per scheme and palette: each seed is mixed toward that palette's text colour until it passes 4.5:1 on surface, raised and its own tint | Domain colour becomes a kit recipe that is correct on every palette |
| Status | `StatusChip` has no running or queued tone, while Social shows Queued, Running and Interrupted with its own markup (shot 002). Notice edges are `color-mix()` per file in `feedback.css` | Nine tones, each a shape plus a word: fresh, stale, failed, info, running (a turning arc), queued (a dotted ring), unknown, unavailable, draft. `--hq-{success,warning,danger,info}-border` replace the per-file mixes | Social's real states get a shared component; shape-plus-word is kept |
| Focus | `--hq-focus` outline. The baseline calls the splitter's ring "a loud orange double stripe" (shot 115) | A real 2px `outline` at 2px offset that lands from 5px in 90ms, with a 4px halo of `--hq-accent-glow`. Fields thicken their own edge inward to 1.5px and add a 3px halo, so dense forms do not jump | One ring everywhere that survives forced colours |
| Motion | Good tokens, uneven use. In module CSS `--hq-ease-exit` is used 0 times. Per the synthesis: `Dialog.tsx` has no enter or exit, menus have no exit, tabs and segmented controls only change colour, panels snap. Reduced motion sets every duration to 0ms | Durations and the four easings are unchanged. Added: three springs as CSS `linear()` with matching stiffness and damping for script use, `slowest` 520ms, `fade` 120ms that survives reduced motion, and named distances (press depth, lift, drag scale and tilt). Every overlay gets an exit | Departures get the exit curve they were given; reduced motion keeps a short fade so state changes are still visible |
| Feedback | Toasts exist and work. The "Saved" indicator wraps Work's filter bar and pushes content 42px (shot 084). Offline views keep skeletons under a terminal banner (133, 134) | Toast with Undo, shortcut hint and a time-remaining edge; `SaveIndicator` with six worded states in a fixed-width slot; `StateView` with six kinds that each say why and what to do | The baseline's top issues are about not knowing what was saved or whether to wait |
| Missing parts | No shared field: 101 inputs and 32 selects are styled per module; 9 segmented families; 294 `title=` tooltips against one styled tooltip (synthesis 1.2, 1.3) | Field, textarea, select, combobox, segmented, checkbox, radio, switch, slider, chip, badge, card, sheet, popover, tooltip, progress, all in every state | The duplicated families need something to converge on |

## 3. The seven D1 questions, and where each is answered

| Question | Board (`?screen=`) | Short answer |
| --- | --- | --- |
| Surface layering and elevation in light and four dark palettes | `layers`, `work` in each palette | Well, deck, key, float. Six elevation steps from one recipe. Dark floats share the raised fill by necessity |
| Type scale, weights, density, numerals | `type` | Seven sizes; weights 400, 500, 600; tabular figures; `data-hq-density` (compact 28, default 32, roomy 36 rows; 40, 48, 56 hour height) |
| Colour roles | `colour` | Accent only for the one primary action, focus, checked controls, links, progress and "today". Nine statuses. Ten hues. One state-layer recipe on every plane |
| Radius, spacing, borders | `geometry` | Even radius grid with aliases; spacing scale unchanged plus `5xl`; four kinds of edge and a rule that a plane never gets a heavy border and a heavy shadow together |
| Motion tokens and per-component motion | `motion`, `motion-spec` | Section 6 |
| State sheets | `buttons`, `inputs`, `selection`, `surfaces`, `overlays`, `feedback` | Section 5 |
| One composed screen per domain | `design`, `social`, `work` | Section 4 |

## 4. Flows it improves, step by step

Each composed screen uses only kit classes from `kit.css`.

### Design: capture and review a version (`renders/design-*.png`; today: shots 027, 028, 031)

1. The project page sits on the deck; the sidebar and inspector are regions of the same sheet, not separate
   boxes. "Open canvas" is the only accent-filled control, "Compare" and "Add view" are keys.
2. The view filter is a segmented track with counts. Choosing "Pages" glides the thumb; the cards reflow with
   FLIP (380ms, smooth spring) instead of a hard swap.
3. "Add version" on a view. *Missing today:* the button gives no sign of work. It now turns busy (spinner, label
   "Capturing", `aria-busy`) and a skeleton card appears in the grid at once with a "Capturing" status, so the
   result has a place before it exists.
4. The capture lands. The skeleton is replaced by the card, which rises 8px. A toast says "Version added to
   Home" with **Undo**, the `Ctrl Z` hint and an edge that shows how long Undo is offered.
5. Selecting a version fills the card with the selection plane (no top stripe) and opens it in the inspector.
   Editing the label shows the field focus (inner edge plus halo); the title bar's `SaveIndicator` goes from
   "Saving…" (only if it takes over 400ms) to "Saved 10:46" without moving anything.
6. *Missing today:* freshness on the card. Each card carries a status (Fresh, Stale, Unknown) as shape plus
   word, and an empty slot ("Add a version, or drop a capture here") replaces a blank grid cell.

### Social: plan a draft (`renders/social-*.png`; today: shots 002, 064, 067, 074)

1. Week, Month and List are one segmented control in the page header, the same component Work uses. This
   replaces the cycling button the baseline reports (issue 6).
2. Channel filters are toggle chips in the channel's hue, each with a check when on, so colour is never the only
   sign.
3. Clicking a draft opens a **sheet** from the end edge: it slides 24px on the smooth spring, the calendar stays
   visible and readable behind it, and focus moves to the title. Closing returns focus to the card.
4. *Missing today:* field feedback with timing rules. "Time" shows an error only on blur ("Already past
   today"), with an icon and a sentence, linked by `aria-describedby`; it clears on the first valid keystroke.
5. The sheet header carries the `SaveIndicator`. A failed save says "Not saved" with Retry and stays until
   fixed. "Mark ready" is the sheet's one primary action; "Discard" is a ghost at the far side.
6. Runs use the new statuses: "Running" with a bar and a turning arc, "Queued" with a dotted ring, "Failed" and
   "Interrupted" unchanged in meaning.

### Work: capture, sort, move (`renders/work-*.png` and the three palette renders; today: shots 081, 088, 089, 008)

1. The view switcher is tabs with the gliding plane; saved views are navigation rows using the same plane.
2. Capture to Inbox: the field is a well in dark and paper in light. On Enter, the new card rises into Inbox and
   a toast offers Undo.
3. Picking up a card: it lifts (scale 1.03, 1.6° tilt, elevation 4), the origin dims to a pending outline, and
   the target column opens a dashed slot the height of the card. Today's board drag is already the best
   interaction in HQ (synthesis 1.4); Strata turns its numbers into tokens so other surfaces can match it.
4. Drop: the card flies to the slot on the bouncy spring and flashes the accent tint once. *Missing today
   elsewhere:* the same lift, slot and settle on calendars and lists.
5. *Missing today:* columns past Active sit behind a sideways scroll at 1440px (baseline issue 14). A column
   can collapse to a 48px strip with its status shape, count and name, so the whole board fits.
6. Density is a segmented control beside the save state. It sets `data-hq-density` on the region; rows, cells
   and hour heights change together and cards reflow with FLIP.
7. Card meaning uses hue chips ("Need", "Want", "Exploring") and date chips with an icon, not a left stripe.

### Across HQ

- **Undo is one pattern.** Every reversible change answers with the same toast; `Ctrl Z` works while it is up;
  the timer pauses on hover, on focus and when the window is in the background; failures never auto-dismiss.
- **Waiting has three sizes.** Under one second nothing is shown; one to ten seconds a spinner or skeleton;
  longer, a bar with a count and a Cancel.
- **An empty view always says which of six reasons applies:** empty, loading, error, offline, unavailable,
  unknown. Offline keeps the last content and says when it was saved, instead of skeletons under a banner.

## 5. Component and state specs

Full sheets are in the gallery; this is the contract.

| Component | Variants and sizes | States shown | Key rules |
| --- | --- | --- | --- |
| Button | Primary, secondary (key), ghost, danger, quiet danger, icon ghost, icon key, toggle. xs 20 (inline only), sm 24, md 30, lg 36. Split, group, block | Rest, hover, pressed, focus, disabled, busy, done | One primary per view. Busy keeps the width, swaps the icon for a spinner, changes the label to a verb ("Capturing") and sets `aria-busy`; done shows a drawn check for about a second. Disabled keeps its place and says why in a tooltip |
| Field, textarea | sm 24, md 30; leading icon, unit, counter, clear | Rest, hover, focus, filled, invalid, disabled, read-only | Paper in light, well in dark. 8px label to control, 6px to hint. The error replaces the hint and takes its space |
| Select, combobox | Listbox with groups, active row, selected check, disabled row, "create" row; tokens in the combobox | Closed and open, plus the field states | The listbox is a float at popover radius; the active row uses the hover layer, the selected row a check, never both by colour alone |
| Segmented | Text, icon, small | Rest, hover, focus, disabled item | Radiogroup. A sunken track with one raised key. Arrows move and select; one tab stop. Two to five options |
| Tabs | With badges | Rest, hover, pressed, focus, disabled | Tablist. Filled plane, no underline. Arrows, Home and End. Tabs change what the deck shows; segmented controls change how |
| Checkbox, radio, switch | 16px marks, 30×18 switch | Rest, hover, focus, disabled for off, on, mixed and switch pending | Off marks keep a 3:1 edge; on marks are filled and carry a shape. A switch takes effect at once; if the effect is slow it shows pending and reverts with a toast on failure |
| Slider | 4px track, 16px thumb, steps | Rest, hover, dragging (value bubble), focus, stepped, disabled | Always beside a number field or a printed value. Arrows step by one, Shift with an arrow by ten |
| Card | Static, interactive, stat tile | Rest, hover, pressed, focus, selected, dragging, origin pending, drop slot, loading | Hover lifts 2px to elevation 2; press drops to elevation 0; selected is the filled plane |
| Chip, badge, kbd | Static, toggle, removable, hue; count badge; key cap | Rest, hover, on, focus | Hue chips always carry a word. Toggle chips show a check when on |
| StatusChip | Inline and pill | Nine tones | Shape plus word. Running and queued are new |
| Panel, notice | Panel with header and rows; notice in four tones with action and dismiss | — | A panel is a key-level plane; a notice is a tinted plane with a `-border` edge, not a stripe |
| Dialog | 440 wide, radius 16, elevation 5 | Enter and exit filmstrips, live demo | Scrim 240ms; panel fades, scales from 0.96 and rises 8px on the smooth spring; exit 160ms on the exit curve. Focus goes to the least destructive action; Esc closes |
| Sheet | 380 wide, inset by the deck gap, radius 16 | Enter and exit filmstrips, live demo | Slides 24px from the end edge. Not modal by default, so the deck stays readable; below 960px it becomes modal with a scrim. Esc closes only when nothing is unsaved; otherwise closing asks once |
| Menu, popover, tooltip | Menu with labels, icons, shortcuts, checked, submenu, danger, disabled | Open, active row, live demo | Opens from the trigger corner on the snappy spring, closes in 90ms. Tooltip after 500ms, or at once if another closed under 300ms ago |
| Toast | Success with Undo, plain, progress with Cancel, warning with action, persistent danger; stack | Enter, timer, stack | Bottom end of the deck, 360 wide. At most three visible; older ones tuck behind. F6 reaches the newest |
| SaveIndicator | Inline and pill | Saved (time), saving, unsaved, not saved with Retry, saved on this device, unknown | Words first, tabular time, one live region. A fixed slot so nothing reflows |
| StateView | Six kinds | Empty with ghost shapes, loading skeleton, error with copyable detail, offline, unavailable, unknown | Title says what is true, body says why, one primary action says what to do. After ten seconds loading adds "Still loading" and Cancel |

## 6. Motion spec

Tokens: durations `instant 60`, `fast 90`, `base 160`, `slow 240`, `slower 360` (unchanged), `slowest 520` and
`fade 120` (new). Easings `standard`, `enter`, `exit` (unchanged), `inout` (new, loops only). Springs, mass 1:

| Spring | Stiffness | Damping | Settles in | Overshoot | Use |
| --- | --- | --- | --- | --- | --- |
| `--hq-spring-snappy` | 810 | 44.4 | 280ms | 2% | What the pointer drives: glide, menus, toasts, press release |
| `--hq-spring-smooth` | 267 | 32.7 | 380ms | none | Large planes: dialogs, sheets, layout |
| `--hq-spring-bouncy` | 475 | 27.0 | 460ms | 8% | Only under 20px of travel: switch thumb, radio dot, drop settle |

| Trigger | Property | Duration (ms) | Easing | Distance | Reduced motion |
| --- | --- | --- | --- | --- | --- |
| Hover, any control | background-color, color, box-shadow | fast 90 | standard | none | unchanged (colour only) |
| Press: filled or raised key | translateY, drop shadow to inner shadow | instant 60 down, 90 up | standard | 1px | colour and shadow only |
| Press: icon button, chip | scale | instant 60 down, 90 up | standard | 0.96 | colour only |
| Focus arrives (keyboard) | outline-offset, halo | fast 90 | standard | 5px to 2px | ring appears in place |
| Selection changes in rail, nav, tabs, segmented | transform and width of one shared plane | 280 | spring-snappy | to the sibling | plane jumps; no travel |
| Checkbox checked / radio selected | stroke-dashoffset / scale | base 160 / 460 | enter / spring-bouncy | none | instant |
| Switch toggled; thumb while held | translateX, track colour; thumb width | 460; fast 90 | spring-bouncy; standard | 12px; 14 to 18px | colour only |
| Slider hover and drag | thumb scale, halo | 280 | spring-snappy | 1.12 | halo only |
| Card hover | translateY, elevation 1 to 2 | base 160 | standard | −2px | shadow only |
| Drag starts | scale, rotate, elevation 4; origin dims to pending | base 160 | spring-snappy | 1.03, 1.6° | elevation only |
| Drop | transform to slot (FLIP), then accent flash | 460, flash 1200 | spring-bouncy; standard | measured | flash only |
| List reorder, filter, density, panel resize | transform (FLIP) | 380 | spring-smooth | measured | cut |
| Menu, popover, listbox opens | opacity, scale, translateY from the trigger corner | 280 | spring-snappy | 0.96, −4px | fade 120 |
| Menu, popover, listbox closes | opacity, scale | fast 90 | exit | 0.98 | fade 90 |
| Tooltip | opacity, translateY | fast 90, after 500 (0 if one closed under 300 ago) | enter | 4px | fade 90 |
| Dialog opens | scrim opacity; panel opacity, scale, translateY | scrim 240; panel 380 | standard; spring-smooth | 0.96, 8px | fade 120 |
| Dialog closes | opacity, scale | base 160 | exit | 0.98 | fade 120 |
| Sheet opens / closes; content reflows | translateX, opacity; FLIP on content | 380 / 160 | spring-smooth / exit | 24px / 16px | fade 120; cut |
| Toast arrives / leaves; stack closes up | translateY, scale, opacity / translateX; transform | 280 / 160; 380 | spring-snappy / exit; smooth | 16px, 0.96 / 16px | fade 120; cut |
| Toast time remaining | scaleX of the bottom bar; pauses on hover and focus | `autoDismissMs` | linear | full width | static bar; timer still runs |
| Save state changes | words roll; check draws; unsaved dot pulses once | 160; 240; 900 | enter; enter; standard | 4px | words swap in place |
| Loading | one sheen across all skeletons; content rises in sequence | 1500 loop; 240, stagger 24 | inout; enter | 8px | static tint; no stagger |
| Busy button; running status | spinner; sheen across filled keys; turning arc | 800 loop; 1600 loop; 900 loop | linear; inout | none | spinner slows to 2400; sheen off |
| Splitter hover and drag | grip scaleY; line colour | 280; fast 90 | spring-snappy; standard | 0 to 28px | colour only |

Rules: only `transform`, `opacity` and colour animate; nothing on or inside `data-hq-content` moves; exits are
always shorter than enters; nothing loops except work that is really in progress.

## 7. Accessibility

- **Contrast.** `gen/derive.py` computes every proposed and derived pair and writes `gen/contrast-report.md`:
  209 pairs, none failing. Translucent roles are composited first, as `packages/hq-ui/src/contrast.ts` does.
  Light: text on the darker canvas 12.29, muted 5.41, subtle 5.18; the control border is 3.23 on canvas and 3.69
  on surface (it was 3.13 on surface before; `#8290A5` became `#76849A`). Lowest text pair anywhere: 4.55 (cyan
  hue on its own tint). Lowest control pair: 3.03 (control border on the dark float fill).
- **Not carried by colour.** Status is shape plus word; checked controls carry a mark; toggle chips a check;
  errors an icon and a sentence; the drop target a dashed slot.
- **Focus.** A real `outline`, so it needs no gap colour and survives forced colours. Never removed, never
  clipped: floats and cards leave room for the 2px offset. Fields keep the ring inside their box.
- **Keyboard.** Segmented controls and tabs are one tab stop with arrow keys; Home and End in tabs and sliders;
  Esc closes the top layer and returns focus to its trigger; `Ctrl Z` undoes while the toast is up; F6 reaches
  the newest toast. Small targets are at least 24px or keep 4px of spacing.
- **Reduced motion.** The OS setting or `data-hq-motion="reduce"` sets spring durations to 0 and every distance
  token to rest. What remains is a 120ms opacity fade on arrivals, colour changes, a slower spinner and a static
  toast bar whose timer still runs. `?motion=reduce` shows it.
- **Forced colours.** One block in `kit.css`: every plane and control gets a `CanvasText` border, selection
  becomes a 2px `Highlight` outline and the glide plane is hidden, on marks fill with `Highlight`.
- **More contrast.** `prefers-contrast: more` or `data-hq-contrast="more"` maps the key edge and both rings to
  the 3:1 control border. Nothing else changes.
- **Timing.** Toast time is visible, pauses on hover, focus and in a background window, and failures never
  time out.

## 8. Implementation notes

| File | Change |
| --- | --- |
| `packages/hq-ui/src/tokens/hq-tokens.json` (the token source; the CSS is generated) | Add the scales in `tokens-proposed.css`: type roles, radius steps and aliases, elevation, density, spring and distance tokens. Change the listed light values, radius `xs/sm/md/lg/sheet`, `rail`, `eyebrow`, `scale-press`, `stagger` |
| `packages/hq-ui/src/palettes.ts` | `paletteTokens()` also emits the derived roles: `--hq-key*`, `--hq-shadow-rgb`, `--hq-edge-ring*`, `--hq-lip`, `--hq-accent-tint/-border/-glow`, the status borders, the hue set and the tooltip pair. They are functions of the existing 29 roles, so the palette editor does not grow. `gen/derive.py` is a reference for the arithmetic |
| `packages/hq-ui/src/contrast.ts` and its tests | Add the new pairs (`gen/contrast-report.md` lists them) |
| `packages/hq-ui/src/components/hq-ui.css`, `feedback/feedback.css`, `panel/panel.css`, `nav/nav.css` | Restyle to `kit.css`. Class names stay under `.hq-*` |
| `packages/hq-ui/src/motion/motion.css`, `motion.ts` | Add the springs to both (the existing test keeps CSS and script tokens equal), the fade duration and the exit classes |
| `Button.tsx` | `busy` and `done`; the key treatment is CSS only |
| `Dialog.tsx`, `Menu.tsx` | Mount through `Presence` for enter and exit; the menu needs a portal and edge flip (already noted in the synthesis) |
| `Tabs.tsx`, `nav/`, the shell rail | A shared `useGlide(host)` hook: measure the selected child with `offsetLeft/Top/Width/Height`, write four custom properties, re-measure on `ResizeObserver`. The rail's sliding pill is the model |
| `Toast.tsx`, `ToastViewport.tsx`, `toast-store.ts` | Timer edge bound to `autoDismissMs`, pause rules, tucked stack, shortcut hint |
| `SaveIndicator.tsx`, `StateView.tsx`, `StatusChip.tsx` | Six save states; six state kinds; `running` and `queued` tones |
| New in `components/` | `Field`, `TextField`, `TextArea`, `Select`, `Combobox`, `SegmentedControl`, `Checkbox`, `Radio`, `Switch`, `Slider`, `Chip`, `Badge`, `Card`, `Sheet`, `Popover`, `Tooltip`, `Progress` |
| `modules/work/theme/work-theme.css`, `modules/social/ui/social-ui.css` | Point `--work-*` and channel hues at `--hq-hue-*`; replace `--wk-shadow-*` with `--hq-elev-*`; replace the 20 side stripes |

New and changed tokens are listed in the gallery (`?screen=tokens`, `renders/tokens-*.png`) and defined in
`tokens-proposed.css` (scales) and `generated.css` (colour roles per scheme and palette, and the springs).
`hq-tokens.css` in this folder is an unmodified copy of the kit's file.

What stays: accent values; all 29 roles of the four dark palettes; `--hq-radius-control` 8px; control heights;
the spacing scale; the five durations and three easings; filled selection; the `data-hq-content` rules; the
shape-plus-word status rule; `Presence`, `useListMotion`, `animateElement` and the page transition.

Notes for whoever builds it:

- The mockups use inline `style` attributes for layout. The app's CSP forbids inline styles, so production sets
  the glide and slider custom properties through the CSSOM and everything else through classes.
- `linear()` easings need a current Chromium; Electron 44 has it. They have a fixed duration, so a drop that
  should keep the pointer's velocity still needs the script spring with the same stiffness and damping.
- The gallery pauses its loop demos at a fixed frame when `?screen=` is set, because headless capture does not
  advance compositor animations. Add `&live=1` to see them move. This is a gallery device, not a product one.
- `[data-hq-token-scope]` re-declares the derived roles so a subtree can show another theme (the five scenes on
  the `layers` board use it). The product only needs it for palette previews in Settings.

## 9. Risks

1. **The darker light canvas** will expose module CSS that hard-codes light values (`#fff` fallbacks in
   `modules/design/projects/src/projects.css`, the blueprint palette in
   `modules/design/components/ui/components.css`). Expect seams until those move to tokens.
2. **Dropping the 3:1 outline on secondary buttons** is a judgement call against the token file's own "3:1
   controls" rule. In light a key is white on a near-white deck, so it is identified by its label, hairline ring
   and drop, and the ring is below 3:1. The opt-in exists, but a reviewer may reasonably want the default the
   other way round.
3. **Radius and type changes ripple.** Four radius steps and three type steps move at once across every
   token-using declaration. Headings one or two pixels larger can re-wrap or truncate in tight headers; Work's
   truncation problem (baseline issue 2) must be fixed first or it gets worse.
4. **Shadows cost paint.** An elevation is two or three shadows plus an inset. On a board with a few hundred
   cards this needs measuring; the plan is that only elevation 1 is ever at rest and steps 2 to 4 appear on
   hover and drag.
5. **The glide needs layout measurement.** It can be wrong for a frame after a font swap, a resize or a
   direction change, and it adds a script dependency to components that were pure CSS.
6. **Lifting hues toward the text colour desaturates them.** In dark palettes seeds are lifted by 38 to 86%, so
   the ten hues sit closer together than Work's originals. They are never used without a word, but colour-only
   scanning of a dense board gets harder.
7. **The deck gap costs 16px of width and height.** At the narrow window size it should collapse; that layout
   is not drawn here.
8. **A visible countdown raises the stakes** on the pause rules. If hover, focus and background pausing are not
   all built, the bar becomes pressure, not information.

## 10. Honest critique: the weakest parts

- **Dark depth is thinner than light depth.** Because floats cannot be lighter than `raised`, a dark menu, card
  and panel share one fill and differ only by ring, lip and shadow. In `renders/work-dark-sage.png` and
  `work-dark-harbor.png` the cards on their column read mostly through the lip. Real dark depth needs one more
  preset role per palette, which changes the palette editor; I chose not to.
- **No typeface decision.** D1 asks whether a face is bundled. I kept the system stack because I could not test
  a licensed face here, and the render host only has a metric-compatible fallback sans in which weight 500
  draws as 400. Labels and rail text in the PNGs are therefore lighter than they will be, and the direction's
  personality comes from material and motion, not from type. That is a gap for a "bolder" stance.
- **The primary button is the most opinionated element.** A gradient sheen, a lip and an inner hairline on one
  30px control is close to the line where tactile becomes ornamental. It may want the sheen removed.
- **Motion is demonstrated, not proven.** Loops and hand-posed filmstrips show intent; they are not captures of
  a real implementation, and pointer-velocity behaviour (tilt, fling, interrupted glides) is not shown at all.
  Long glides in a tall navigation list are unspecified: beyond some distance the plane should probably fade
  and reappear, not travel.
- **Density is partial.** Rows, cells and hour height respond; buttons, fields and chips do not.
- **Spacing is rules, not a fix.** I kept the scale and wrote usage rules. The 1,106 raw spacing declarations
  the synthesis counts are untouched by this proposal.
- **Open listboxes are drawn in place.** Positioning, flipping and scrolling of select, combobox, menu and
  popover are stated as rules but not demonstrated at a window edge.
- **The pending switch is rough.** A spinner inside a 14px thumb is hard to read; it may need the label to
  carry the state.
- **Coverage.** Wiki and Settings are not composed and nothing is drawn at 760×560.
- **The token surface grows a lot.** `tokens-proposed.css` declares 76 custom properties and `generated.css`
  93 (new and changed together), against a kit whose appeal is that it is small. The hue set alone is 20.

## 11. Files in this folder

| File | Purpose |
| --- | --- |
| `index.html` | Gallery: concept, three composed screens, twelve foundation and component boards, token list |
| `hq-tokens.css` | Unmodified copy of `packages/hq-ui/src/tokens/hq-tokens.css` |
| `tokens-proposed.css`, `generated.css` | Proposed scales; generated colour roles and springs |
| `kit.css` | The component styles. `gallery.css` is scaffolding for the gallery only |
| `g-core.js`, `g-screens.js`, `g-sheets.js`, `g-components.js`, `g-boot.js` | Markup helpers, the boards, theme switching and the live demos |
| `gen/derive.py`, `gen/contrast-report.md`, `gen/render.sh` | Role derivation, the contrast report, the render command |
| `renders/` | 35 PNGs at 1440×900: every board in light and dark, Work in the three other dark palettes, the token list |
