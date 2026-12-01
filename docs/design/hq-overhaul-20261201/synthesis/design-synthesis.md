# HQ design overhaul — design synthesis

Artifact Type: design-brief
Artifact ID: brief.hq-overhaul-synthesis-20261201
Purpose: Diagnose HQ's interface as it is in source today, set the principles and motion system for the overhaul, define the four variation areas, list the behaviour users expect but HQ lacks, and slice the build into stacked pull requests.
Governing artifact: spec.hq-ui-modernization
Specification owner: lane OV-S1 (initial design synthesis)
Consumers: HQ design overhaul coordinator; variation producers (OV-D*); flow reviewer (OV-F1); builders (OV-K*)
Authority effect: none

Base read: `work/hq-foundation` at `87acfb0`. Evidence is source reading, a scripted stylesheet inventory, and the
first 22 real-app screenshots in `../baseline/shots/`. `../research/` was empty when this was written, so the
pattern references below come from general product knowledge and are marked as such. Nothing here was run, built or
tested. Companion file: [`variation-briefs.md`](variation-briefs.md).

## Summary

- **HQ's identity is sound and should stay.** The tokens, the filled selection, the 8px control radius, the
  shape-plus-word status language and the preserved-content rule are coherent and already enforced by tests in
  `packages/hq-ui`.
- **The problem is coverage, not direction.** `@hq/ui` covers buttons, dialog, menu, tabs, toast, splitter, status
  and feedback. It has no text field, select, checkbox, switch, segmented control, tooltip, popover, chip, sheet or
  date picker. Every module built its own, so the app carries 9 segmented controls, 16 chip families and 15 field
  families.
- **Timing is disciplined; type, spacing and radius are not.** 373 of 392 durations use tokens. But 225 font sizes,
  1,106 spacing values and 134 radii are raw pixels, most of them in Design.
- **Motion primitives exist and are used unevenly.** Work's board has real drag physics. Dialogs, menus, tabs, panel
  collapse, calendar drags and Design's section switches have little or none.
- **Several flows stop short of what users expect.** Compare, Flows and Components each advertise views that are
  routed but not built. Calendars cannot create by dragging, show no moving event during a drag and have no
  recurrence. The reference "graph" is a tree.
- **Recommended build:** three stacked layers. B is the kit and shell, C is Design, D is Social and Work. C and D
  both sit on B and do not touch each other.

---

## 1. Current-state diagnosis

### 1.1 What the identity is in code

| Trait | Value today | Where it lives |
| --- | --- | --- |
| Surfaces, light | canvas `#F3F5F9`, nav `#F6F8FB`, surface `#FAFBFD`, raised `#FFFFFF`, sunken `#F0F3F8` | `packages/hq-ui/src/tokens/hq-tokens.json` (`color`) |
| Surfaces, dark base | canvas `#11151D`, surface `#1B212C`, raised `#222A37`, overlay `#283242` | same |
| Accent | light `#285BB5`; dark base `#A6C7FF`. One accent, used for the primary action, focus and links | same |
| Dark palettes | Slate (cornflower accent), Warm Graphite (apricot, the initial palette), Harbor (teal), Sage (pale lime) | `packages/hq-ui/src/palettes.ts` |
| Selection | Fill `surface-selected` with `text-selected` and weight 600. No stripe, no outline | `packages/hq-ui/src/components/hq-ui.css` |
| Radius | xs 3, sm 5, md 7, **control 8**, lg 10, sheet 12, pill | tokens `radius` |
| Control heights | 24 / 30 / 36; hit target at least 24 | tokens `size` |
| Type | body 13/20, label 12/16 medium, heading 14/20 semibold, title 17/24, display 24/30, meta 11/16, eyebrow 10.5 uppercase | tokens `type` |
| Typeface | IBM Plex Sans is named first but no font file is bundled, so every host renders its system sans | tokens `font`; no `.woff2` under `apps/` or `packages/` |
| Elevation | Three shadows: raised (1px, 6%), overlay, drag. Dark `raised` is `none`; borders carry the hierarchy | tokens `shadow` |
| Status | A shape plus a word for every tone; colour is never the only cue | `StatusChip`, `StatusIndicator` |
| Motion tokens | 60 / 90 / 160 / 240 / 360 ms; standard, enter, exit and spring curves; 4/8/16px travel; press 0.97 | tokens `motion` |
| Preserved content | `[data-hq-content]` wells keep a fixed matte and their own colour scheme; no filter, blend or lasting opacity | `PreservedContent.tsx`, token CSS |

Two things in this table matter for every variation:

1. **"Restrained blue accent" is true for light mode and Slate only.** The default dark palette is Warm Graphite,
   whose accent is apricot. Harbor is teal and Sage is lime. A design that assumes blue will break three of the
   five themes. Mock-ups must be accent-agnostic and shown in at least light, Warm Graphite and one cool palette.
2. **The light surface ladder is very flat.** Canvas, nav, surface and raised sit within about 3% lightness of each
   other and the raised shadow is nearly invisible. The baseline screenshots show panels that read as one sheet
   divided by hairlines (`../baseline/shots/001-…`, `005-…`). This is the strongest candidate for evolution.

### 1.2 Style-drift inventory

Method: a script scanned the 69 production stylesheets under `apps/`, `modules/` and `packages/hq-ui/src`
(9,421 lines; harness, test, evidence and preview folders excluded) and classified each declaration as token-based
or raw. Counts are declarations, not rules.

| Property | Uses a `--hq-*` token | Raw value | Where the raw values are |
| --- | --- | --- | --- |
| Transition and animation duration | 373 | 19 | Spread thin; 7 are in the kit, mostly deliberate loops (spinner, sheen, flash) |
| Easing | 359 | 12 | Design 4, desktop 4, kit 2, Wiki 2 |
| Box shadow | 45 | 6 | Design 5, Work 1. Work also defines its own four-step ladder (below) |
| Border radius | 344 | 134 | **Design 94**, Work 13, Wiki 9, kit 7, desktop 6, Social 5 |
| Font size (`font-size:`) | n/a | 225 | **Design 177**, Wiki 18, Social 15, Work 8 |
| Font shorthand | 502 use `--hq-type-*` | 108 | Work 62 (its own `--wk-type-*` scale), Design 23, Wiki 20 |
| Spacing (padding, margin, gap) | 1,247 | 1,106 | **Design 692**, desktop 120, Wiki 116, Work 114, kit 44, Social 20 |
| `z-index` | n/a | 54 | Design 20, Work 14, Wiki 7, Social 5 |
| Hex colour literals outside the token file | n/a | 105 | See the note below |

Colour is in better shape than the raw count suggests. Of the 105 hex literals outside the token file, most are
legitimate: Work's domain hues (35, `modules/work/theme/work-theme.css`), Social's channel hues (16,
`modules/social/ui/social-ui.css`), mask gradients, device frames and captured-content mattes. The real colour drift
is small and specific:

- `modules/design/flows/src/flows.css` hard-codes hotspot colours (`#2156b5`, `#bb2e1d`, `#526078`) and a tooltip
  fill (`#172234`). These duplicate `info`, `danger`, `text-muted` and `text-selected` and ignore dark palettes.
- `modules/design/components/ui/components.css` hard-codes a full light and dark blueprint palette
  (`--hqc-bp-*`) copied from the token values.
- `modules/design/ui/src/theme.ts` keeps a second fallback palette (`FALLBACK_TOKENS`) whose accent (`#516aa2`)
  and surfaces differ from the kit.
- `modules/design/projects/src/projects.css` falls back to `#fff`, `#202020`, `#626262`.

**Parallel token namespaces.** 449 `var()` references point at module-owned custom properties instead of `--hq-*`:

| Namespace | Uses | Owner | What it duplicates |
| --- | --- | --- | --- |
| `--wk-*` | 126 | Work | A second type scale (page 20/28, card 13.5/19, meta 11.5/16), radii (6, 8, 10, 14) and a four-step shadow ladder (card, lift, drag, pop) |
| `--hqd-*` | 95 | Design chrome | Seven colour roles re-mapped from the kit (`background`, `surface`, `text`, `muted`, `line`, `selected`, `accent`) |
| `--work-*` | 79 | Work | Domain hues for status, why and date kind. Legitimate, but the naming and soft-fill recipe are not shared |
| `--wiki-*` | 35 | Wiki | Reading measure and layout sizes |
| `--hqp-*`, `--hqc-*` | 40 | Design Projects, Components | Local aliases with literal fallbacks |

**Raw controls.** In production source (tests excluded; Design also builds some views without JSX, so its raw count
is understated):

| Area | Raw `<button>` | Kit `Button` + `IconButton` | Raw `<select>` | Raw `<input>` + `<textarea>` | `title=` used as tooltip |
| --- | --- | --- | --- | --- | --- |
| Desktop shell and Settings | 18 | 19 | 3 | 12 | 55 |
| Design | 40 | 79 | 17 | 52 | 77 |
| Social | 20 | 76 | 7 | 16 | 73 |
| Work | 42 | 51 | 5 | 21 | 89 |

There is no shared field, so all 101 inputs and 32 selects are styled by a module rule or by
`modules/design/app/compose/chrome-reset.css`, which restyles native controls with a 7px radius and a 32px height.
The kit's control is 8px and 30px. These four areas hold 294 native `title=` tooltips and one styled tooltip
(`.hq-canvas-tip` in `modules/design/canvas/src/view/canvas.css`).

**Accessibility coverage is uneven.** `forced-colors` rules appear 20 times: 12 in Work, 5 in the desktop shell, 3
in the kit, and none in Design, Social or Wiki. Reduced motion is handled centrally through tokens, which is the
right design, but any raw duration bypasses it.

### 1.3 Duplicated component patterns

Counted as distinct class-name families (one per module prefix) across production CSS.

| Pattern | Families | Examples | In `@hq/ui` today |
| --- | --- | --- | --- |
| Segmented control | 9 | `.wk-seg`, `.shell-segmented`, `.hqd-*`, `.hqc-*` (`SegmentedControl.tsx`), `.taste-*`, `.cmp-*`, `.sx-*`, `.wv-*`, `.wiki-*` | No. Two selected treatments exist: the filled selection (kit, Design) and a raised white thumb (Work, shell appearance control) |
| Chip, pill, badge, tag | 16 / 8 / 12 / 11 | `.wk-chip`, `.cal-chip`, `.hqd-*`, `.sw-*`, `.work-badge` | Only `StatusChip` |
| Card | 12 | `.work-card`, `.wiki-*card`, `.sw-*card`, `.hq-refs-card`, `.discovery-*` | `Panel` (no page has adopted it) |
| Field, input, select | 15 | `.soc-*`, `.work-*`, `.wiki-*`, `.sw-*`, `.wd-*`, `.settings-*` | No |
| Button | 9 | `.hqd-icon-button`, `.wiki-*btn`, `.discovery-*`, `.shell-icon-button`, `.gs-*` | `Button`, `IconButton` |
| Banner, notice, alert | 15 | `.wiki-*`, `.wv-*`, `.cmp-*`, `.hqd-*` | `InlineNotice` |
| Empty state | 13 | `.hqd-*empty`, `.sx-empty`, `.cmp-*`, `.discovery-*` | `StateView` (Design uses it twice) |
| Loading, skeleton | 11 | `.wiki-*`, `.work-*`, `.hqp-*` | `Skeleton` |
| Popover, menu | 6 | `.shell-popover`, `.hq-canvas-popover`, `.wiki-*`, `.wk-*` | `Menu` only; it is absolutely positioned with no portal and no edge flip |
| Splitter | 2 | `.hq-splitter`, `.hqd-splitter` (7px, hairline always visible) | `Splitter` |
| Command palette | 2 | `apps/desktop/src/navigation/CommandPalette.tsx`, `modules/design/ui/src/view/CommandPalette.tsx` | No |
| Drag systems | 4 | Work board (pointer, ghost, tilt, auto-scroll, settle), `TimeGrid` (pointer, outline only), HTML5 drag-and-drop in 15 files, Design canvas reducer | No |

Page titles are a visible symptom. The baseline shows four sizes for the same role: Design "Projects" at about
24px, Social "Overview" at about 24px, Work "Status board" at 20px and Settings "Overview" at 17px.

### 1.4 Motion today

What exists (`packages/hq-ui/src/motion/`): `Presence` and `usePresence` with eight motions, `useListMotion`
(FLIP), `navigateWithTransition` (View Transitions), `Skeleton`, `animateElement` (Web Animations, CSP-safe),
`useReducedMotion`, and utility classes for enter, stagger, press, lift, flash and shimmer. Tests keep the CSS and
script tokens equal and check that nothing fades preserved content.

| Surface | Motion today | Verdict |
| --- | --- | --- |
| Work status board | Ghost lifts and tilts with pointer velocity, columns auto-scroll at the edge, the ghost flies to its slot or back to its origin, the landed card flashes (`modules/work/board/useBoardDrag.ts`) | The best interaction in HQ. It is Work-private |
| Design canvas | Eased camera, scale-in for new items, exit ghosts, a settle pulse on the selection after a drop (`modules/design/canvas/src/view/`) | Good. Private to the canvas |
| Shell | Rail selection pill slides on a spring; domain and Settings switches use the page transition; theme switch cross-fades | Good |
| Toasts | Enter, exit, stacking | Good |
| Menus | Drop-in on open; no exit | Half done |
| Dialogs | None. `Dialog.tsx` mounts and unmounts with no `Presence`; the scrim snaps | Missing |
| Tabs and segmented controls | Colour change only; no moving indicator outside the rail | Missing |
| Panel collapse (Design sidebar and inspector, References collections, Social tray) | Width snaps to 0 and back | Missing |
| Shared `TimeGrid` | The event stays put while a dashed outline shows the target; the drop is instant; no auto-scroll | Missing |
| Social month view and trays; Work calendar, timeline and by-date | HTML5 drag-and-drop. Social lifts a styled copy as a static drag image; the others use the browser default | Missing; a native drag image cannot tilt, settle or fly back |
| Design section and sub-view switches | Hard swap inside the chrome | Missing |
| Hover and press | Kit buttons scale on press. The 40 raw buttons in Design and 42 in Work do so only where a module added `hq-press` | Inconsistent |

### 1.5 Top UX gaps by area

**Shell** (`apps/desktop/src/PresentationShell.tsx`, `shell/`, `navigation/`, `onboarding/`)

- Chrome stacks up. A domain page carries the top bar, a domain status row ("Work · Sample data · not set up ·
  Set up") and then the module's own toolbar. Design adds a tab row and a provenance row. On a 900px-tall window
  the first content starts roughly 140 to 200px down (`../baseline/shots/001-…`, `003-…`).
- The top bar explains scope with loose sentences ("Work isn't project-scoped", "Wiki is scoped by namespace")
  beside a project switcher that changes nothing in those domains.
- The getting-started card is 340px wide and about 620px tall. At 1440×900 it covers the secondary navigation and
  the left third of the page, including the primary action on Design's empty state.
- There are two command palettes with different commands (shell and Design), sharing Ctrl/⌘K by focus position.
- Settings is clean but plain: a list of rows with no summary of health, and categories that switch with no
  transition.

**Design** (`modules/design/`)

- The top tab row and the sidebar repeat each other (tab "Projects", sidebar "Projects / Discovery").
- The inspector's default content is a location readout and a keyboard list, not an inspector of anything.
- Three sections advertise views that do nothing. Compare declares `strip`, `before-after`, `swipe` and `matrix`;
  Flows declares `player`, `storyboards`, `outline` and `board`; Components declares `tokens` and `motion`.
  Choosing one changes the route and the breadcrumb only (`docs/ui-map/design-chrome.md`, "Not implemented here").
- The canvas has no minimap, no on-canvas resize handles, no context menu, no copy and paste, and no connectors
  between items, although flows already compute edges (`modules/design/flows/src/map.ts`).
- The reference graph is an indented tree (`ReferenceGraphView.tsx`), not a node-and-edge graph.
- Design carries 79% of the raw font sizes and 63% of the raw spacing in the app, so it looks least like the kit
  it inspired.

**Social calendar and planning** (`modules/social/content/`, `packages/hq-ui/src/calendar/`)

- Dragging in Week and Day leaves the event where it was and shows an outline elsewhere. Dragging a chip in Month
  or from the tray carries a static lifted copy. Two drag feels in one calendar.
- You cannot drag on empty time to create, resize from the top edge, or see a conflict while dragging.
- The time grid is capped at `min(64vh, 680px)`, so it does not fill the window. It opens at 07:00 unless today
  is in view.
- A permanent help paragraph sits above the grid explaining the drag keys.
- There is no recurrence in the model at all: a draft has `planned_date` and an optional `planning_slot`.

**Work** (`modules/work/`)

- The board is strong. The other views do not share its quality: the calendar, timeline and by-date views use
  HTML5 drag-and-drop.
- Cards carry many chip styles at once: soft-filled, dashed-outline, icon-led and a coloured left edge.
- Work has its own type scale, radii and shadows, so a Work card and a Social card look like different products.
- Card detail squeezes the board in narrow windows; below 720px it becomes a dialog.

**Settings** (`apps/desktop/src/settings/`, `appearance/`)

- Rows and forms are hand-built per category. Appearance is the most finished surface in HQ and a good model.

**Wiki** (`modules/wiki/ui/`) is out of the four areas but consumes the kit. It is a non-React renderer with 2,738
lines of its own CSS and its own buttons, banners and skeletons. It should adopt tokens and any class-only
components from layer B; a redesign is not in scope.

---

## 2. Principles, and what to keep or evolve

### 2.1 Principles

1. **One kit, fully stocked.** If two modules need a control, it belongs in `@hq/ui`. Modules keep domain meaning
   (Work's status hues, Social's channel hues) and nothing else.
2. **Depth you can see.** Four clearly separated layers: window, working surface, raised object, floating overlay.
   A user should tell a card from the page without reading a border.
3. **Content first, chrome second.** At most one chrome row above a page's own header. Status and provenance fold
   into that row or into the page header.
4. **Every state is designed.** Rest, hover, pressed, focus, selected, disabled, busy, invalid, empty, loading,
   error, offline and unknown, for every component, in light and at least two dark palettes.
5. **Motion explains.** Things arrive from where they came from, leave toward where they went, and dragged objects
   move under the pointer. Nothing animates only to decorate.
6. **Direct manipulation is the default for spatial things.** Canvas items, calendar events and board cards are
   grabbed, moved, resized and dropped, with a keyboard equivalent and an Undo for each.
7. **Truth stays visible.** Sample data, unknown results, offline state and "nothing was sent" are product
   features. A cleaner look must not hide them.
8. **Captured content is never restyled.** HQ's chrome animates around captures; the captures keep their pixels.

### 2.2 Keep and evolve

| Element | Decision | Reason |
| --- | --- | --- |
| Cool neutral surfaces in light | **Keep hue, evolve separation** | The ladder is too flat to show hierarchy (1.1). Explore a slightly deeper canvas and a real raised shadow |
| Accent per theme | **Keep** | Owner-selected palettes; contrast pairs already pass. Design must not assume blue |
| Filled selection, no stripe | **Keep, and make it universal** | Owner decision. Work's raised-thumb segmented control and the shell appearance control are the outliers; pick one treatment in D1 |
| 8px control radius | **Keep; rationalise the rest** | Today 3, 4, 5, 6, 7, 8, 10, 12, 14 and 18 all appear. Propose a ladder of about five steps |
| Compact sans, 13px body | **Keep body; evolve the scale** | Add one page-title role used by every domain and tabular numerals for times and counts. Work's 13.5px card title is evidence that 13 semibold reads small on cards; test it |
| Typeface | **Evolve (owner decision)** | Plex is named but not shipped. Either bundle a face or remove the name. Variations should show both |
| Control heights 24 / 30 / 36 | **Keep** | Consistent with the compact identity |
| Shape-plus-word status | **Keep** | Accessible and distinctive |
| Elevation | **Evolve** | Adopt a four-step ladder. Work's `--wk-shadow-*` is the working prototype. Dark needs depth from lighter surfaces plus a hairline, not `none` |
| Motion tokens | **Keep values; add roles** | Durations and curves are good. Add named springs, layout and drag roles (section 3) |
| Rail and top bar | **Keep structure; evolve density** | The rail is right. The stacked status rows are the problem |
| Design top tab row | **Keep (owner decision) and resolve the duplication** | Decide what the tabs own and what the sidebar owns |
| Work domain hues, Social channel hues | **Keep, move to a shared recipe** | One soft-fill and text formula so hues from any domain look related |
| Dashed outlines on chips and placeholders | **Evolve** | Dashed means "placeholder" on the board and "date kind" on chips. Reserve it for drop targets and unknown state |
| Coloured left edge on Work cards and calendar events | **Evolve** | It encodes meaning (why, channel), so it is not the banned selection stripe, but it reads as one. Explore a dot, a tinted icon or a top hairline |

---

## 3. Motion system outline

### 3.1 Scale

Keep the five durations. Give each a job so builders stop choosing by feel.

| Token | Value | Use |
| --- | --- | --- |
| `duration-instant` | 60ms | Press-down, drag pickup start |
| `duration-fast` | 90ms | Hover, colour, focus ring, tooltip, small exits |
| `duration-base` | 160ms | Menus, popovers, chips, most exits, indicator moves under 80px |
| `duration-slow` | 240ms | Dialogs, sheets, panels, toasts, page enters, list reflow, drop settle |
| `duration-slower` | 360ms | Panel collapse over 200px, camera fit, large layout change. Never blocks input |

| Curve | Use |
| --- | --- |
| `ease-standard` | Things that move and stay: reflow, resize, indicator slides |
| `ease-enter` | Things arriving |
| `ease-exit` | Things leaving |
| `ease-spring` (3% overshoot) | Small pops: toast, popover, selection, drop settle |
| **New:** `ease-spring-soft` (no overshoot) | Layout moves that must not bounce: panel width, sidebar, sheet |
| **New:** `ease-spring-snappy` (6 to 8% overshoot, shorter) | Pickup and tiny confirmations: checkbox tick, card lift |

Springs stay as CSS `linear()` curves at fixed durations. They need no library, they follow the reduced-motion
tokens automatically and they run on the compositor. Use eases for anything over about 300px of travel or anything
that fades; use springs for objects under 300px that the user just touched.

### 3.2 Choreography

| Event | Motion | Timing |
| --- | --- | --- |
| Menu, popover, tooltip open | Scale from 0.96 and fade, origin at the trigger | base, spring. Tooltip: fast, after a 400ms hover delay; instant when moving between adjacent triggers |
| Menu, popover close | Fade and 4px toward the trigger | fast, exit |
| Dialog open | Scrim fades; dialog scales from 0.96 and rises 8px | slow, enter (dialog); base (scrim) |
| Dialog close | Dialog fades and drops 4px; scrim fades | base, exit |
| Sheet or drawer | Slides from its edge the full width; content behind does not move | slow, spring-soft in; base, exit out |
| Toast | Rises 16px with spring; older toasts slide up by FLIP | slow |
| Page or section switch | Old fades out, new rises 8px. Back fades without rising | fast out, slow in (existing page transition) |
| Sub-view switch inside a page (Compare modes, calendar Month/Week/Day) | Cross-fade the body only; toolbar stays still. Shared elements may morph (below) | base |
| Tab and segmented change | A selection thumb slides and resizes to the new item | base, standard. One thumb per group, moved by `transform` |
| Panel collapse and restore | Width animates; the splitter grip fades in at the end | slower, spring-soft |
| Disclosure, inline notice | Height by `interpolate-size` (existing `collapse`) | slow in, base out |
| List insert, remove, reorder | FLIP for survivors; new item fades and rises; removed item fades and collapses | slow |
| Selection appears | Outline scales from 1.02 to 1 | fast, spring |
| "It landed here" | One accent wash on the changed row or card (existing `hq-flash`) | 1200ms, colour only |
| Loading to content | Skeleton cross-fades to content; no layout shift | base |

**Shared-element morphs** (View Transitions with a per-item name) are allowed for three cases only: a thumbnail
opening into a detail or lightbox, a calendar event keeping its place when the view changes, and a card opening
into its detail panel. Each needs a unique name per visible item and falls back to the cross-fade.

### 3.3 Drag

One model for the board, the calendar, the canvas and lists. Work's board is the reference implementation.

| Phase | Behaviour |
| --- | --- |
| Arm | Pointer down. Nothing moves until 5px of travel (4px on the canvas) or a 200ms hold |
| Pickup | The object lifts: scale 1.02, drag shadow, 60ms. Its origin slot stays as a quiet placeholder so nothing reflows under the pointer |
| Carry | The object follows the pointer on every frame by `transform` written through CSSOM. Cards may tilt up to 3° with horizontal velocity. Calendar events and canvas items do not tilt |
| Target | Valid targets highlight; the insertion point opens a gap by FLIP. Invalid targets show a not-allowed cursor and no gap |
| Snap | Calendar snaps to 15 minutes with a live time label on the object. Canvas shows guides. A modifier disables snapping |
| Auto-scroll | Within 56px of a scroll edge, scroll at a speed that ramps with proximity, in every scrollable drag surface |
| Drop | The object flies to its slot with the spring, then the slot flashes | 
| Cancel | Escape, pointer cancel or window blur: the object flies back to its origin; a status message says nothing moved |
| Refused | The service rejects the move: fly back, then a toast says why |
| Keyboard | Every drag has a key path that reuses the same commit and the same landing flash |

Commit only on drop. Never write during a carry.

### 3.4 Stagger

- Stagger only on first appearance of a list or grid, never on re-sort, filter or refresh.
- 28ms between items (the existing token), capped at 8 items; later items share the last delay. Total under 250ms.
- Never stagger rows in a table the user is scanning, calendar events, or canvas items already on the document.

### 3.5 Reduced motion

Triggered by the OS preference or `<html data-hq-motion="reduce">`. The tokens already collapse durations to 0,
distances to 0 and scales to 1.

- Enter and exit become instant. Opacity changes may stay as a short fade only where the element would otherwise
  pop over content (dialog scrim, toast); propose this as a 90ms "reduced" fade token.
- Drags still follow the pointer, because that is the user's own movement. Tilt, the settle flight and the
  fly-back are removed.
- Loops stop: skeleton sheen, shimmer text. Spinners slow down.
- The colour-only flash stays; it is the only confirmation left.
- Script animation must go through `animateElement` or check `useReducedMotion()`.

### 3.6 Performance rules

1. Animate `transform` and `opacity` only. The two exceptions already in the kit are `collapse` (real height) and
   the colour flash. Panel width changes animate a `transform` on the panel and settle the layout once at the end,
   or use a single grid-track transition on one element; they never animate `width` on many nodes.
2. Read layout once, then write. FLIP measures first and last positions in one pass per frame.
3. One `requestAnimationFrame` loop per gesture. Pointer events update a ref; the loop paints.
4. `will-change` only on the element being dragged, and only while it is dragged.
5. No animated `box-shadow`, `filter` or `backdrop-filter`. Cross-fade two shadow layers by opacity instead.
6. Keep any transition under 1,000 animated nodes. The canvas moves one world layer, never each item.
7. Budget: 60 frames per second at 1440×900 with a 200-card board, a 7-day grid of 60 events and a canvas of 150
   items. The acceptance tool is a Chromium performance trace, not a visual impression.

### 3.7 Where motion must not apply

- **Inside `[data-hq-content]` and `[data-hqd-surface]`.** No filter, blend mode, opacity, colour transition or
  scale on captured pixels themselves. A wrapper may move or fade for enter and exit, and the canvas camera may
  pan and zoom, but the capture's own pixels and matte never change and never animate at rest.
- **Compare stages** (`.cmp-source`, `.cmp-layer-*`) and component frames (`.hqc-stage`). The divider and
  overlays may move; the two sides must stay pixel-identical to their captures at rest.
- **The live preview frame.** A size change fences the preview (`docs/ui-map/design-chrome-interactive.md`).
  Nothing may animate its box or its container's height.
- **Text the user is editing**, the caret, and scroll position after a restore.
- **Status that must be read at once**: danger and unknown notices appear without delay.
- **Navigation initiated by Back** rises nothing; it only fades.

---

## 4. Variation areas

Four areas, as proposed; the evidence supports them. Each area gets **two genuinely different directions**. The
shared producer brief (`../variations/BRIEF.md`) has each producer deliver one direction, so assign A to one
producer and B to the other:

- **A — Conservative evolution.** Same structure and proportions as today. Fix hierarchy, consistency, states and
  motion. A user should say "HQ, but finished".
- **B — Bolder evolution.** Same identity tokens, but free to restructure layout, density and interaction model.
  A user should say "this is clearly HQ, and it works differently in a way I prefer".

A and B must differ in structure or interaction, not only in padding or shade. Each area brief lists the split.
Constraints common to every area: section 7.

### D1 — Foundation

**Surfaces:** tokens (colour, type, elevation, radius, spacing, motion) and the core component set.

**Source:** `packages/hq-ui/src/tokens/hq-tokens.json` (the only token source; the CSS is generated),
`packages/hq-ui/src/palettes.ts`, `components/`, `feedback/`, `motion/`, `panel/`, `nav/`. Consumers that prove
the need: `modules/work/theme/work-theme.css`, `modules/social/ui/social-ui.css`,
`modules/design/app/compose/chrome-reset.css`, `apps/desktop/src/settings/parts.tsx`.

**Design questions**

1. What is the surface and elevation ladder in light and in dark, and does it survive all four dark palettes?
2. What is the type scale, including one page-title role and numerals, and is a typeface bundled?
3. What are the radius and spacing ladders, and which existing values map to which step?
4. What does each core component look like in every state: button, icon button, text field, textarea, select,
   combobox, checkbox, radio, switch, segmented control, tabs, card and panel, dialog, sheet, menu, popover,
   tooltip, toast, chip, badge, status, empty, loading, skeleton and error?
5. What is the one selected treatment for segmented controls and tabs, and how does the thumb move?
6. How do domain hues (Work status, why and date kind; Social channels) plug into chips and events through one
   recipe?

**Constraints:** every colour pair must meet the contrast rules in the token file (4.5:1 text, 3:1 controls and
focus). The palette editor exposes 29 roles to users; new colour roles must be derivable from those or added to
the editor. Component class names stay under `.hq-*`.

**A versus B:** A keeps the current ladder values within a few percent and adds the missing components in the
existing style. B proposes a visibly deeper elevation model, a revised type scale with a bundled face, and a
softer or sharper radius ladder, and shows the cost to existing contrast pairs.

### D2 — Shell chrome

**Surfaces:** rail; top bar (project switcher, scope note, breadcrumb, back pill, sources chip, search, appearance);
domain status row; secondary sidebars in Design, Social, Work and Wiki; Design's top tab row and page head; both
command palettes; Settings page and its categories; getting-started card and pill; workspace footer; splitters.

**Source:** `apps/desktop/src/PresentationShell.tsx`, `shell/` (`Rail.tsx`, `TopBar.tsx`, `ProjectSwitcher.tsx`,
`SourcesStatus.tsx`, `AppearanceControl.tsx`, `shell.css`), `navigation/`, `onboarding/`, `settings/`,
`appearance/`, `services/domains.tsx`; `modules/design/ui/src/view/DesignChrome.tsx` and `design-ui.css`;
`modules/social/nav/`, `modules/work/nav/`; `packages/hq-ui/src/nav/` (the unadopted `DisclosureNav`),
`components/Splitter.tsx`.

**Design questions**

1. How many chrome rows sit above content, and where do domain status, sample-data labels and provenance go?
2. What do Design's top tabs own and what does its sidebar own, and does the shell host module navigation
   (`ModuleNavHostProvider` exists and is off)?
3. One command palette: its layout, result groups, empty and loading states, and how Design's commands appear.
4. How does the project switcher state scope honestly for domains that are not project-scoped?
5. Where does getting-started live so it never covers content, and how does it collapse and finish?
6. What does Settings look like as a page: overview health, category navigation, forms, and transitions?

**Constraints:** rail compacts to 64px icons with names and tooltips; rail footer always in view; appearance
cycles Light, Dark, System; secondary panels drag fully closed and restore; Design's tab row stays compact and
fixed; storage keys and layout state shapes unchanged; minimum window 760×560.

**A versus B:** A keeps rail plus top bar plus per-domain sidebar and merges the status rows into the top bar.
B lets the shell own all secondary navigation in one unified sidebar (using the existing nav source contract),
turns the top bar into a single command-and-context bar, and treats getting-started as a Settings-style page or
a rail item rather than a floating card.

### D3 — Design board and flows

**Surfaces:** canvas (surface, grid, items, artboards, selection, guides, marquee, toolbar, popovers, inspector,
status row); flows (saved-flow list, flow map with edges, prototype player, hotspots, storyboard, outline, board);
compare (strip, before/after, swipe, matrix, panel headers, annotation tools); components workspace (catalog,
variant strip, props panel, token board, motion player); references (library grid, collections, detail, lightbox,
import) and the reference graph; Design's secondary panels.

**Source:** `modules/design/canvas/src/view/` and `controller.ts`, `input.ts`, `snap.ts`;
`modules/design/flows/src/views.ts`, `map.ts`, `player.ts`, `flows.css`; `modules/design/compare/src/view/`;
`modules/design/components/ui/`; `modules/design/references/ui/`; `modules/design/ui/src/secondary-panels.tsx`;
compose views in `modules/design/app/compose/views/` and sections in `modules/design/app/sections/`.

**Design questions**

1. What does a canvas item look like at rest, hovered, selected, multi-selected, locked, missing and dragging,
   and where do resize handles, the caption and quick actions sit?
2. Where do the canvas tools live: a top toolbar as today, or a floating toolbar with a zoom control and minimap?
3. How are flows shown on the board: connectors between screens, a start marker, and the path just taken?
4. What is each Compare view (strip, before/after, swipe, matrix) and how does a user switch without losing place?
5. What is each Flows view (player, storyboard, outline, board), and how do the screen list and player relate?
6. How is the reference graph drawn, and how do the library, a selected reference and the graph share one screen?

**Constraints:** captured content is invariant (3.7); the canvas is a pure reducer and its document codec is a
contract; navigation never launches work; Requests, Runs and the live preview keep their guards and wording;
the live preview frame must not resize; items below 72×56 screen pixels show no text.

**A versus B:** A keeps the top toolbar, side inspector and stacked References page, and adds handles, connectors,
a minimap and the missing views in the current layout. B makes the canvas full-bleed with floating tools, a
contextual selection toolbar and a collapsible inspector, draws flows as first-class connected nodes on the same
board, and gives References a split view with a real node-and-edge graph.

### D4 — Scheduling and planning

**Surfaces:** Social calendar (Month, Week, Day, Agenda, undated tray, toolbar, event chips, timed events, now
line); the shared time grid; Social planner and workbench surfaces that feed the calendar; Work status board
(columns, cards, drag, add-card, column collapse); Work plan-week board; Work calendar (Month, Week, Day, Agenda,
unscheduled tray); Work timeline; Work list, glance and review rows; card detail panel and sheet; quick capture.

**Source:** `packages/hq-ui/src/calendar/` (`TimeGrid.tsx`, `geometry.ts`, `calendar.css`);
`modules/social/content/Calendar.tsx`, `CalendarChip.tsx`, `calendar.css`, `calendar-time.ts`;
`modules/work/board/` (`StatusBoard.tsx`, `useBoardDrag.ts`, `BoardColumn.tsx`, `board.css`);
`modules/work/views/` (`Calendar.tsx`, `Timeline.tsx`, `PlanWeek.tsx`, `ByDate.tsx`, `ListView.tsx`, `Glance.tsx`);
`modules/work/detail/`; `modules/work/theme/work-theme.css`; `modules/work/motion/`.

**Design questions**

1. What does a timed event look like at 15, 30, 60 and 120 minutes, at rest, hovered, selected, dragging,
   resizing, saving, unknown and in conflict?
2. How are overlapping events laid out and how is a conflict shown while dragging and after dropping?
3. How does create-by-drag work, and what appears on release: an inline title, a popover or the full editor?
4. If recurrence is offered, what do the repeat control and the "this event / this and following / all events"
   choice look like, for edit, move and delete? (The data model does not support it yet; see 5 and 6.)
5. One card and one chip language for Work board cards, Social calendar chips and agenda rows.
6. Where does Undo live after a move, and how long does it last?

**Constraints:** commit only on drop; 15-minute snap; new timed blocks start at 30 minutes; calendar actions never
post, send or launch; unknown results offer Check, never a blind retry; Work and Social keep separate data and
separate Undo models; Social timed slots require the service capability `hq-editorial-timebox-v1`.

**A versus B:** A keeps the current page structure and upgrades the grid, events, drag feel and cards. B rethinks
the planning surface: a full-height calendar with a mini-month and tray sidebar, an event popover for quick edits,
a board whose card detail opens as a side sheet over the board rather than squeezing it, and a shared drag layer
that lets a Work card or Social draft be dragged from a tray onto time.

---

## 5. Expected-but-missing behaviour hypotheses

For the flow reviewer to confirm against the running app. "Source" is where the gap shows in code. Items marked
**contract** need a data or service change and cannot be delivered by presentation work alone.

### Design canvas

| ID | User expectation | Today | Source |
| --- | --- | --- | --- |
| EB-CV-01 | Drag a corner or edge handle to resize a selected item | Frame changes only through the inspector (`set-frame`) | `modules/design/canvas/src/controller.ts`, `view/CanvasView.tsx` |
| EB-CV-02 | A minimap or overview to see where I am on a large board | None | no match for "minimap" in `modules/design/canvas/` |
| EB-CV-03 | Right-click an item for its actions | No context menu anywhere in Design | no `onContextMenu` in `modules/design/` |
| EB-CV-04 | Copy, paste and duplicate (Ctrl/⌘C, V, D; Alt-drag) | Not present | `modules/design/canvas/src/input.ts` |
| EB-CV-05 | Double-click an item to open or zoom to it | Not present | `view/CanvasView.tsx` (no double-click handler) |
| EB-CV-06 | Lines connecting the screens of a flow on the board | Flow items are separate cards; edges are drawn only inside the flow map | `modules/design/flows/src/canvas.ts`, `map.ts` |
| EB-CV-07 | The board scrolls when I drag an item to its edge | No auto-scroll in the canvas | `view/CanvasView.tsx` |
| EB-CV-08 | A zoom menu with presets (50, 100, 200, Fit) | Only step buttons and a reset | `view/Toolbar.tsx` |
| EB-CV-09 | Tooltips appear after a short delay and look the same everywhere | Canvas has its own tooltip; the rest of HQ uses native `title` | `view/ToolButton.tsx`, 294 `title=` uses |

### Design flows, compare, components, references

| ID | User expectation | Today | Source |
| --- | --- | --- | --- |
| EB-FL-01 | Choosing Storyboards, Outline or Board changes the Flows layout | Route and breadcrumb change; layout does not | `modules/design/flows/design-module.ts`; `docs/ui-map/design-chrome.md` |
| EB-FL-02 | Clicking a hotspot in the player animates to the next screen in the direction of travel | To confirm; direction is computed (`moveDirection`) | `modules/design/flows/src/presentation.ts`, `views.ts` |
| EB-FL-03 | Left and right arrow keys step the player; a progress indicator shows position | To confirm | `modules/design/flows/src/views.ts` (`stepTarget`) |
| EB-FL-04 | I can reorder screens and draw links between them by hand | Screens are added from a live-preview capture; manual reorder and linking to confirm | `modules/design/flows/src/editor.ts`, `modules/design/app/compose/views/InteractivePanel.tsx` |
| EB-CP-01 | Choosing Strip, Before/after, Swipe or Matrix changes the Compare layout | Route only | `modules/design/compare/design-module.ts` |
| EB-CP-02 | An overlay or difference mode with an opacity slider | Not present; side-by-side and swipe only | `modules/design/compare/src/view/` |
| EB-CP-03 | Zoom and pan stay linked across panels, not only scroll | Scroll sync only | `modules/design/compare/src/model.ts` (`syncScroll`) |
| EB-CM-01 | Tokens and Motion are distinct Components views | Route only | `modules/design/components/design-module.ts` |
| EB-RF-01 | The reference graph looks like a graph: nodes, edges, pan and zoom | An indented tree with a detail panel | `modules/design/references/ui/ReferenceGraphView.tsx` |
| EB-RF-02 | Closing reference details returns focus to the card I opened | Focus falls to the page body | `docs/ui-map/reference-graph.md` (keyboard row) |
| EB-RF-03 | Drop image files onto the library to import them | To confirm; import opens a file chooser | `modules/design/app/sections/references/ScreenshotImport.tsx` |
| EB-RF-04 | Arrow keys move between references in the lightbox | To confirm | `modules/design/references/ui/ReferenceLightbox.tsx` |

### Design chrome and shell

| ID | User expectation | Today | Source |
| --- | --- | --- | --- |
| EB-SH-01 | One command palette with the same results everywhere | Two palettes; which opens depends on focus | `apps/desktop/src/navigation/CommandPalette.tsx`, `modules/design/ui/src/view/CommandPalette.tsx` |
| EB-SH-02 | The welcome card does not cover what I am trying to click | Covers the sidebar and the left of the page at 1440×900 | `apps/desktop/src/onboarding/onboarding.css`; `../baseline/shots/001-…` |
| EB-SH-03 | Collapsing a panel animates and the content reflows smoothly | Width snaps | `packages/hq-ui/src/components/Splitter.tsx`, `modules/design/ui/src/view/design-ui.css` |
| EB-SH-04 | Dialogs fade and scale in; Escape and the scrim close them with an exit | No enter or exit motion | `packages/hq-ui/src/components/Dialog.tsx` |
| EB-SH-05 | Menus stay on screen near window edges and support type-ahead | Fixed below-start or below-end placement; no flip, no portal | `packages/hq-ui/src/components/Menu.tsx` |
| EB-SH-06 | The Design inspector shows properties of what I selected | Default content is location and a key list | `modules/design/ui/src/view/DesignChrome.tsx`; `../baseline/shots/001-…` |
| EB-SH-07 | A keyboard shortcut sheet (`?`) lists every shortcut | Shortcuts are listed per surface only | `apps/desktop/src/navigation/shortcuts.ts`, Work "Keyboard" control |
| EB-SH-08 | Switching Settings categories animates | Scrolls to top and moves focus to the heading; transition to confirm | `apps/desktop/src/settings/`; `docs/ui-map/settings-appearance.md` |

### Social calendar and planning

| ID | User expectation | Today | Source |
| --- | --- | --- | --- |
| EB-SC-01 | The event itself moves under my pointer while I drag | The event stays; an outline shows the target | `packages/hq-ui/src/calendar/TimeGrid.tsx` (`Preview`) |
| EB-SC-02 | Drag on empty time to create a new block | Not present | `TimeGrid.tsx` (no create gesture) |
| EB-SC-03 | Drag the top edge to change the start time | Lower edge only | `TimeGrid.tsx` (`resize: boolean`), `calendar.css` `.hq-calendar-time-resize` |
| EB-SC-04 | The grid scrolls when I drag near its top or bottom | No auto-scroll | `TimeGrid.tsx` |
| EB-SC-05 | Dragging in Month feels the same as in Week | Month and tray chips carry a static lifted copy; Week and Day show an outline | `modules/social/content/Calendar.tsx` (`liftImage`), `CalendarChip.tsx` |
| EB-SC-06 | Overlapping events sit side by side, and a conflict is flagged while dragging | Side-by-side layout exists; no conflict cue | `packages/hq-ui/src/calendar/geometry.ts` (`layoutCalendarEvents`) |
| EB-SC-07 | Repeat an item, then edit "this", "this and following" or "all" | No recurrence in the model | **contract**: `modules/social/content/model.ts`, Social service |
| EB-SC-08 | Click an event for a quick popover (title, time, channel, open) | Click opens the full editor destination | `Calendar.tsx` (`onOpen`) |
| EB-SC-09 | Ctrl/⌘Z undoes the last calendar change | Undo is a toast action and a toolbar button only | `Calendar.tsx` (`undoLastChange`); spec says Social has no keyboard Undo |
| EB-SC-10 | The calendar fills the window | Capped at `min(64vh, 680px)` | `packages/hq-ui/src/calendar/calendar.css` `.hq-calendar-time-rows` |
| EB-SC-11 | A Today button, and the view remembers Month/Week/Day | No Today control found in source; view state is session-only | `modules/social/content/Calendar.tsx`; `docs/ui-map/social-calendar.md` |
| EB-SC-12 | Alt-drag or a menu item duplicates an event | To confirm | `Calendar.tsx` |
| EB-SC-13 | Events that span midnight or several days draw as one bar | Clipped per day | `geometry.ts` comment on midnight crossing |

### Work

| ID | User expectation | Today | Source |
| --- | --- | --- | --- |
| EB-WK-01 | Dragging in Calendar, Timeline and By date feels like the board | HTML5 drag-and-drop in all three | `modules/work/views/Calendar.tsx`, `Timeline.tsx`, `ByDate.tsx` |
| EB-WK-02 | Select several cards and move them together | Single-card drag | `modules/work/board/useBoardDrag.ts` |
| EB-WK-03 | Opening a card does not crush the board | Detail squeezes the board until 720px, then becomes a dialog | `modules/work/detail/`, `docs/ui-map/work.md` |
| EB-WK-04 | Columns can be reordered or collapsed by drag; WIP counts are visible | Collapse exists; reorder to confirm | `modules/work/board/BoardColumn.tsx` |
| EB-WK-05 | Drag a timeline bar's edges to change start and end | To confirm; drop sets a horizon | `modules/work/views/Timeline.tsx` |
| EB-WK-06 | Drag an unscheduled card onto a time to schedule it, with a live time label | Drop works; no carried preview | `modules/work/views/Calendar.tsx` |
| EB-WK-07 | Ctrl/⌘Z undoes the last move from any Work view | Present on the board; confirm in Calendar and Timeline | `modules/work/core/store.ts` |
| EB-WK-08 | Recurring tasks | Not in the Planner model | **contract**: `modules/work/core/`, `services/planner` |

### Settings

| ID | User expectation | Today | Source |
| --- | --- | --- | --- |
| EB-ST-01 | Settings has a search field | None | `apps/desktop/src/settings/categories.ts` |
| EB-ST-02 | Toggles are switches and save at once with a visible confirmation | Hand-built rows; to confirm per category | `apps/desktop/src/settings/parts.tsx` |
| EB-ST-03 | A motion preference (Full, Reduced, Follow system) | The `data-hq-motion` hook exists; no control found | `packages/hq-ui/src/motion/`, `apps/desktop/src/appearance/` |
| EB-ST-04 | Theme change previews on hover and applies with a transition from the rail too | Transition only from Settings | `apps/desktop/src/appearance/theme-switch.ts`; `docs/ui-map/settings-appearance.md` |

---

## 6. Build slicing

Three implementation layers stacked on the UI-map layer A. C and D both depend on B and are independent of each
other, so they can be built in parallel after B's contract is frozen.

```
A  UI map + drift check          docs/ui-map/**, check tooling
└─ B  Kit and shell              packages/hq-ui/**, apps/desktop/src/** (renderer)
   ├─ C  Design                  modules/design/**
   └─ D  Social and Work         modules/social/**, modules/work/**
```

### Write cones

| Layer | May write | Must not write |
| --- | --- | --- |
| B | `packages/hq-ui/src/**`, `packages/hq-ui/test/**`; `apps/desktop/src/**` renderer source and its tests; the generated token copies under `docs/design/hq-visual-system/tokens/` (regenerated, never hand-edited) | `modules/**`; `apps/desktop/electron/**` and packaging; `packages/contracts/**`; root config |
| C | `modules/design/**` | `packages/hq-ui/**`, `apps/**`, other modules |
| D | `modules/social/**`, `modules/work/**` | `packages/hq-ui/**`, `apps/**`, `modules/design/**`, `services/**` |
| Wiki follow-up (optional, after B) | `modules/wiki/ui/**` token and class adoption only | everything else |

B is large. Split it into reviewable pull requests in this order, each green on its own:

1. **B1 tokens and motion.** New and revised tokens, generated CSS, palette derivations, contrast report, motion
   roles. Additive: no existing token is removed or renamed in this layer.
2. **B2 components.** New kit components and motion on existing ones (dialog, menu, tabs, splitter). The shared
   calendar grid and the shared drag layer live here, because both C and D consume them.
3. **B3 shell.** Rail, top bar, palette, Settings, getting-started, hosted navigation.

### Shared-contract risks

| Risk | Why it matters | Mitigation |
| --- | --- | --- |
| Token rename or removal | Every module reads `--hq-*`; `--hqd-*` maps onto seven of them; the palette editor maps 29 roles | B1 only adds. Old names stay as aliases until C and D land. Removal is a later, separate change |
| `TimeGrid` props | Social and Work calendars both consume it | Extend with optional props; keep `onChange(event, day, minute, resize)` working. Freeze the new shape before D starts |
| `Dialog`, `Menu`, `Tabs`, `Splitter` DOM and class names | Module CSS and tests select `.hq-*` internals (for example `.shell-project-menu > .hq-btn`) | Keep class names; add, do not restructure. Grep consumers before changing markup |
| Shared drag layer | Work's board must not regress when its private engine is replaced | Extract from `modules/work/board/useBoardDrag.ts` behaviour-for-behaviour in B2; D switches the board over with its existing tests |
| Hosted Design navigation | Turning `ModuleNavHostProvider` on changes Design's tab stops, F6 order and Ctrl/⌘\ ownership | B3 adds the host; C adopts it. Ship behind the existing default-off context until both are in |
| One command palette | Design's palette commands must register with the shell's | B3 defines the registration port; C registers. Until C lands, the shell keeps yielding to Design |
| `--hq-z-*` and portals | Design's native live preview hides while a `data-hq-overlay` menu is open | Every new overlay component sets the same attribute; test it |
| Persisted keys | `hq.appearance.v1`, `hq.palette.v1`, `hq.onboarding.v1`, rail and panel layout | No shape changes. A new preference (motion) gets a new versioned key |
| Recurrence | Needs Social service and Planner model changes | Out of B, C and D. Design it in D4, list it as a follow-up owned by the service lanes |

### Root-owner items

These are outside every layer's cone and go to the root or integration owner through the coordination issue:
`package.json`, the lockfile, `tsconfig*`, Vite and Vitest config, `.github/workflows/**`,
`packages/contracts/**`, `apps/desktop/electron/**` and packaging. Likely requests: bundling a font file (affects
packaging and `font-src`), any new dependency (the overhaul should need none), new test globs or Design section
inventory entries, and a drift check wired into CI (layer A).

### Test implications

| Layer | Tests that will move | New tests to add |
| --- | --- | --- |
| B1 | `packages/hq-ui/test/tokens.test.ts`, `contrast.test.ts`, `palettes.test.ts`, `styles.test.ts`, `motion.test.ts`; `python3 -I docs/design/hq-visual-system/tools/hq_tokens.py check` | Contrast pairs for every new role in light and all four dark palettes; reduced-motion values for new motion tokens |
| B2 | `components.test.tsx`, `feedback.test.tsx`, `calendar.test.tsx`, `panel.test.tsx`, `nav.test.tsx` | Per component: roles, keyboard, focus return, disabled and busy, exit keeps the element until the animation ends, reduced motion skips it. Drag layer: arm threshold, cancel, auto-scroll bounds, keyboard path |
| B3 | `App.shell.test.tsx`, `App.settings.test.tsx`, `apps/desktop/src/settings/settings-css.test.ts`, onboarding, navigation and appearance tests, the cross-domain integration tests | Chrome row count, palette registration, getting-started placement at 760 and 1440, focus order |
| C | Design section jobs (`Design section inventory`, each `Design section (<id>)`, `Design sections`); canvas, compare, flows, references and UI tests | Sub-view rendering for each declared route; canvas resize handles and context menu through the reducer; preserved-content invariance for every new surface |
| D | Social and Work Vitest suites; `social-work.integration.test.tsx`; calendar regressions named in `spec.hq-ui-modernization` | Create-by-drag, top-edge resize, conflict cue, one write per drop, cancel writes nothing, Undo after each gesture |

All layers: the required fast checks in `AGENTS.md` must be green on the current head. Visual and timing claims
need the real app (`tools/dev-preview`) with synthetic data; happy-dom tests cannot prove pixels or animation.
Do not weaken or delete a test to pass; update a test only when the behaviour it pins has been deliberately
changed, and say so in the pull request.

---

## 7. Constraints and risks

| Constraint | What it means for design and build |
| --- | --- |
| **CSP `style-src 'self'`** (`apps/desktop/index.html`) | No `style` attributes in markup and no injected `<style>` text. Dynamic geometry goes through CSSOM (`element.style.setProperty`, React's `style` prop, `animateElement`) or class and data attributes. Mock-ups should follow the same rule so their CSS ports directly. An `about:srcdoc` frame inherits this policy |
| **Preserved content** | `[data-hq-content]` and `[data-hqd-surface]` keep their pixels, matte and colour scheme in every theme. See 3.7. Any new surface that shows a capture uses `PreservedContent` |
| **Public repository, synthetic data** | No personal data, host names, local paths, session identifiers or secrets in source, mock-ups, screenshots or documents. Use the existing fictional fixtures. No third-party screenshots; describe reference patterns in words |
| **Contrast** | Text 4.5:1 and controls and focus 3:1, in light and in each of the four dark palettes, including on the selected fill and on soft status tints. User-edited palettes may fail; the editor reports it |
| **Focus and keyboard** | A visible 2px focus ring on every control; every pointer gesture has a key path; focus returns to the trigger when an overlay closes; one tab stop per composite (rail, toolbar, radio group, grid) |
| **Reduced motion** | Section 3.5. Raw durations bypass the token collapse, so new CSS must use duration tokens only |
| **Forced colours** | Design, Social and Wiki have no `forced-colors` rules today. Selection, focus, status shapes and drag targets must survive without background colour; each new component ships its rule |
| **Text enlargement and narrow windows** | 200% text and the 760×560 minimum window stay usable; verify at the breakpoint neighbours recorded in `docs/ui-map/` |
| **Performance** | Section 3.6. The canvas and the calendars are the hot paths |
| **Electron sandbox** | The renderer has no Node access and `connect-src 'none'`. No web fonts, no remote assets, no new IPC for visual work. Native views (the live preview) composite above the page, so overlays must signal `data-hq-overlay` |
| **Truthful state** | Sample-data labels, unknown results, offline bars and "nothing was sent" wording are requirements, not clutter |
| **No work launched by navigation** | Card moves, calendar edits, reference navigation and domain switches never send, post or start a run |

### Risks

| Risk | Likelihood | Response |
| --- | --- | --- |
| Layer B becomes a bottleneck for C and D | High | Freeze B1 and the B2 component and calendar contracts early; C and D start against that frozen surface |
| A bolder elevation or type scale breaks the 104 checked contrast pairs or the palette editor | Medium | D1 variations must ship a contrast table; B1 regenerates the report before any component work |
| Replacing HTML5 drag-and-drop with pointer drags regresses cross-surface drops (tray to grid, file drops) | Medium | Keep HTML5 for file drops from outside the window; move in-app drags to the shared layer one surface at a time |
| Motion hides state changes or delays input | Medium | Motion never gates a write, focus move or announcement; trace-based budget in 3.6 |
| Recurrence is designed, expected and then not buildable | High | Label it contract-gated in the D4 variations and in the review; ship the rest of D without it |
| Hosted navigation changes Design keyboard behaviour mid-stack | Medium | Keep it behind the default-off context until B3 and C are both merged |
| Visual review is done on mock-ups that the real app cannot match | Medium | Mock-ups use the real token file and the CSP rule; the flow reviewer checks them against `../baseline/` |
| Scope creep into Wiki, Requests and Runs | Medium | Those surfaces adopt tokens and kit components only; no flow changes |

## Assumptions

- The four dark palettes and their accents are fixed by owner decision; variations may propose new derived roles
  but not new palette identities.
- "Design board" in the owner's request means the Design canvas plus how flows appear on it, not Work's status
  board. Work's board is covered in D4.
- Recurrence was requested for Social planning. It is treated as designed-now, built-later because neither the
  Social service nor the Planner model stores it.
- Wiki, Requests, Runs, Imports, Discovery, Taste and Annotations are consumers of the new kit, not redesign
  targets, unless the owner extends scope.
