# Drafting Table: D3 Design board and flows (opus-r1)

Stance: **refined evolution.** Keep HQ's identity (cool neutral surfaces, restrained accent, compact sans, filled selection, 8px control radius, four dark palettes, invariant `data-hq-content`). Raise the interaction craft of the board, flows, compare, components and references to the level people expect from mature canvas tools.

- Open `index.html` for the gallery. `?theme=light|dark|both` and `?palette=graphite|slate|harbor|sage` switch the look.
- `?screen=<id>` shows one screen at 1440 × 900.
- `?view=lab` shows only the motion lab and the token list.
- Rebuild with `./build.sh`. Render with `./render.sh` (serial). Add `PALETTE=harbor THEMES=dark` for the cool-palette proof.

## 1. Concept

A drafting table is calm, flat and exact. Things sit where you put them, rulers appear only while you measure, and every sheet carries its own label. Drafting Table applies that to HQ in three ways.

1. **One selection grammar on every surface.** Selection is a ring plus 8 handles, with a floating contextual toolbar above (or below) and a selection-aware inspector on the right. Screen cards, references, components, notes, artboards, board links, flow nodes, graph nodes and compare panels all follow it. Learn it once on the canvas and it works everywhere.
2. **One flow document, five projections.** A saved flow appears as:
   - a connected path on the board;
   - a layered map;
   - a storyboard;
   - a keyboard-first outline;
   - a step player.

   All five read the same `FlowDocument`. On the board, flow links are read-only projections of that document. Free board links are a separate, clearly labelled kind of annotation.
3. **Honest pixels.** A capture is never faded, filtered or blended.
   - Onion skin and difference are *computed* images, outlined and labelled "Derived overlay · not a capture".
   - Difference regions are chrome outlines drawn above unaltered captures.
   - Hidden items are drawn as outlines, never at reduced opacity.
   - Every state says what did and did not change.

## 2. What changes versus today, and why

| Today (evidence) | Drafting Table | Why |
|---|---|---|
| Added items stack at one world position with no feedback; two inspectors compete (baseline finding 10, shots 033–036) | Items land at the next free slot inside the target artboard, with a toast and an Undo action. There is one inspector; the static key list moves into the `?` sheet (`shortcuts`) | The first canvas action must look like it worked |
| Snap guides use the danger colour (`modules/design/canvas/src/view/canvas.css:150`, `.hq-canvas-guide { background: var(--hq-danger) }`) | A dedicated measure hue `--hq-canvas-guide`, plus equal-spacing badges (`canvas-drag`) | Guides should not read as errors, and they must stay distinct from the accent selection in all four palettes |
| No board connectors, notes, duplicate, copy/paste, resize handles, minimap or context menu (`canvas/src/controller.ts`, `input.ts`) | All are added (section 3.6 separates what exists from what is new) | These are the behaviours people expect from any canvas |
| Flows, Storyboards, Outline, Strip and Matrix modes are reachable only through the palette (finding 20) | Visible view switchers in the work header for Flows (Player · Storyboard · Outline · Board) and Compare (Strip · Before/after · Swipe · Matrix) | Capable features are currently hidden |
| Compare shows contradictory "Nothing changed" and "Nothing to compare yet" (finding 4, shot 038) | Compare has explicit Baseline and Candidate roles, a version picker, numbered difference regions, and empty, loading and error states that name the next step (`states-b`) | Removes the dead end |
| The reference graph renders as an indented tree in the harness (shots 138–140) | A real node-and-edge graph. Sites and apps are hubs; pages and screens are thumbnails; flow steps are numbered sequence links; project pins are accent badges (`reference-graph`) | Relationships are spatial. A tree hides flows and pins |
| Components are listed with a props panel (shots 050–052, `components/ui/PropsPanel.tsx`) | A catalog grid of live sandbox renders on a fixed checker, with variant and usage counts and a per-render error card. Detail has forced states, a preview scheme independent of HQ appearance, tokens used, and revision-aware usage (`components`, `component-detail`) | Lets a designer judge a component at a glance and see where it is used |

## 3. Flows improved, step by step

### 3.1 Arrange a review board (`canvas`, `canvas-multi`, `canvas-drag`)

1. **Add** (`A` or the Add button). Picked screens land in the next free slot of the focused artboard, staggered with `hq-stagger`. A toast reads "Added 3 screens · Undo".
2. **Select** (click, Shift-click, or marquee drag on empty board).
   - A single selection shows ring + handles.
   - A multi-selection shows a group box with handles and thin rings on each member.
   - The toolbar appears above the selection. If the 44px above is occupied, it flips below (`canvas-multi`).
3. **Move** (drag or arrows).
   - The card lifts: shadow step 3 and −2px.
   - A dashed origin ghost stays behind.
   - Edge and centre guides appear in the measure hue. Equal gaps show as `24 / 24` badges.
   - The inspector updates live. Nothing is written until drop.
   - Modifier hints appear only during the drag: Shift to constrain, Alt to duplicate, Ctrl to skip snapping, Esc to cancel.
4. **Arrange.** The toolbar, the context menu and the inspector all offer:
   - Align (6 edges) and Distribute (horizontal or vertical), with an exact-gap field;
   - Tidy up;
   - Frame selection;
   - Bring to front / Send to back, Lock, Hide.
5. **Cross-surface actions.**
   - With two screens selected: "Compare Hero v1 with Hero v2" and "Make a flow from 2 screens".
   - With one screen selected: "Play from here", and "v3 is newer · Re-pin to v3 · Compare v2 and v3".

### 3.2 Connect two items on the board (`canvas-connect`, `sheet-connectors`)

1. Hovering a card reveals four side anchors. The Connector tool (`C`) shows them on every card.
2. Drag from an anchor. A dashed ghost line follows the pointer.
3. Over a target, the target rings and the nearest side anchor snaps hot.
4. On release, the link draws on (240ms) and a label field opens in place. Esc, or an empty label, leaves the link unlabelled.
5. Dropping on empty board opens a small menu: Add note here / Add screen here.
6. Selecting a link shows its endpoints (drag to re-attach), its midpoint (drag to bend the elbow) and a toolbar: route, line, ends, label, swap, delete.

The inspector says plainly: *"Board links live on this canvas only. Links between flow screens come from the saved flow and are edited there."*

### 3.3 See, play and fix a saved flow (`flow-board`, `flow-player`, `flow-storyboard`, `flow-outline`)

1. **Board map.** The flow is drawn as a layered map from `flows/src/map.ts`, with:
   - a Start marker and link labels;
   - a dashed backward link (Try again) and a dashed Back stub;
   - a dotted exit stub;
   - a broken stub in danger red with an unlink icon and the words "no screen";
   - the last played path in the accent, with step numbers;
   - a tray of unreachable screens with a plain fix hint.
2. **Player.**
   - Controls: Start, Previous, Next, and Back along links (Backspace).
   - Hotspots are drawn with their destination ("Pay now → Confirmation"). `H` toggles them.
   - A filmstrip shows joins: → for a link, ↺ for back.
   - A progress bar runs under the stage, and playback history sits in the inspector.
   - "Show this page in the live preview" carries the caveat "The live page is current and may differ from this capture."
   - The evidence label stays verbatim: *Web approximation — prototype playback, not native evidence.*
3. **Storyboard.** Screens appear in reading order, with each link and transition between pairs. Branches indent under the screen they leave from. Unreachable screens are listed last, and pinned versions are listed in the inspector.
4. **Outline.** The accessible twin of the map:
   - every screen and link is a focusable row, with issues inline ("Choose target");
   - arrow keys move, → expands, Enter plays from here;
   - selecting a link shows its transition, duration, hotspot rectangle, Play this link and Retarget.

### 3.4 Compare two versions (`compare-swipe`, `compare-overlay`, `compare-strip`, `compare-matrix`)

1. On the canvas, the Payment card says "v3 is newer". Click **Compare v2 and v3**. Compare opens in Swipe with Baseline = v2 and Candidate = v3.
2. **Swipe.** The divider is a slider. Arrow keys move it 1%; Shift+arrow moves it 10%. With **Show differences** on:
   - changed regions are drawn as numbered outlines above the untouched captures;
   - the inspector lists them with crops and pixel shares;
   - Annotate regions turns them into annotations.
3. **Before/after.**
   - *Onion skin* is a derived composite with a candidate-strength slider. It is outlined and tagged.
   - *Blink* alternates both captures at full strength. Space peeks. Under reduced motion it switches only on a key press.
   - *Difference* is a derived image with the same labelling.
4. **Version picker.** Lists this view's versions with thumbnails, dates and role badges, other views, and "Live preview of v3".
5. **Close the loop.** "Re-pin canvas card to v3" updates the card the comparison started from.
6. **Strip and Matrix.**
   - Strip shows panels at a matched viewport, with roles, linked scroll and zoom, and an Add panel slot.
   - Matrix shows versions × viewports. A missing cell says exactly what is missing and offers "Capture in live preview". It never fills a gap with a resized image.

### 3.5 Components and references (`components`, `component-detail`, `references`, `reference-graph`)

- **Components.**
  - Catalog: filter All / In use / Not used. Each card shows a live render on the fixed checker, variant count, revision, and usage.
  - A failed render is a local error card ("Could not render · line 12") with View source; the other renders are unaffected.
  - Detail:
    - a 160% stage with a preview scheme that is independent of HQ appearance;
    - a variant strip (click to load its props) with "Save as variant";
    - forced states (rest, hover, pressed, focus, disabled) in the sandbox;
    - a props inspector generated from PropSpec (text, choice, number, boolean);
    - tokens used, and usage by revision ("r3 is newer" on boards pinned to r2).
- **References.**
  - Library: collections in the sidebar; a masonry grid with a kind badge; rights shown as shape + word (✓ Permitted, △ Unknown rights, ⊗ Restricted) together with the tag chips.
  - The inspector shows provenance (source, captured, imported, size), rights basis, tags, collections and usage.
  - Graph: as described in section 2. Selecting a screen shows its capture timeline (observed / agent-reported / imported, superseded), anchors, owner rating, availability, and its pin with purpose.

### 3.6 Expected-but-missing behaviours: what exists, what is new

The "Exists" column refers to `modules/design/canvas/src/controller.ts`, `input.ts`, `snap.ts` and `history.ts` unless another file is named.

| Behaviour | Exists today | New in this proposal |
|---|---|---|
| Undo / redo | Yes: 200-step history; Ctrl Z, Ctrl Shift Z, Ctrl Y | Visible undo/redo buttons with a disabled state; Undo inside toasts |
| Shortcut sheet | Keys exist | `?` sheet that marks each key Exists or New (`shortcuts`) |
| Align (6 edges), distribute (horizontal/vertical) | Yes (controller edits) | Exposed in the toolbar, context menu and inspector; exact-gap field; Tidy up (distribute + grid) |
| Reorder, lock, hide | Yes; Ctrl ] / [ (Shift for front/back) | Context-menu entries; outline rendering for hidden items |
| Nudge, pan, zoom, fit | Yes: arrows 1px (Shift 10px), Alt+arrows pan, + / −, Shift 0/1/2, zoom 0.02–32 | Zoom menu; animated fit (camera 360ms); minimap |
| Marquee, multi-select, snap guides | Yes (edges and centres, then grid) | Group box with handles; equal-spacing badges; measure hue |
| Resize | `set-frame` edit exists | Resize gesture on 8 handles, with a size badge |
| Duplicate, copy, paste | No | Ctrl D, Ctrl C, Ctrl V; Alt-drag duplicates |
| Context menu | No | Item menu and empty-board menu |
| Tools V / H / F / N / C | No | Select, Hand, Artboard, Note, Connector |
| Notes | No | A new placement provider (`notes`) with four soft tints |
| Board connectors | No | New `arrangement` v2 field `links[]` (from, to, anchors, route, ends, label, colour) |
| Frame selection | `add-artboard` exists | A composite: an artboard fitted around the selection |
| Comments on the board | Annotations exist in the Annotations surface | Comment button in the toolbar; annotation letters (A, B) shown as pins on cards |
| Re-pin a card to a newer version | No | Card and Compare action that sets the placement's pinned version |
| Flow player start / back / history | Yes (`flows/src/player.ts`) | Filmstrip with joins, hotspot labels, Show in live preview, `H` toggle |
| Onion skin, blink, difference, version picker | Swipe and presets exist (`compare/src/controller.ts`, `presets.ts`) | Derived composites, blink, numbered regions, picker |

## 4. Component and state specs

| Component | Anatomy | States | Tokens |
|---|---|---|---|
| Screen card | Capture well (`data-hq-content="captured"`), caption (title, version · provenance), optional annotation pins and lock badge | Rest, hover (1.5px ring at 55%), selected (ring + 8 handles), in selection (thin ring), locked (grey ring, no handles), missing capture (dashed, Relink), dragging (lift), drag origin (dashed ghost), hidden (outline only), below 25% zoom (title plate) | `--hq-shadow-card`, `--hq-canvas-select`, `--hq-canvas-hover`, `--hq-canvas-locked` |
| Artboard | Frame plus label above (icon, name, chips); drag the label to move | Rest, selected (accent edge and label), resizing (size badge) | `--hq-artboard-*` |
| Note | Soft tint, text, author and time | Sand (default), sage, sky, plain; editing (focus ring) | `--hq-note-*` |
| Floating toolbar | 28px buttons, separators, tail | One variant each for screen, multi, board link, note, artboard and flow link (read-only, with "Edit in Flows"); above or below | `--hq-shadow-float`, `--hq-radius-float` |
| Board link | Path, ends, pill label, endpoint and midpoint handles | Rest, hover, selected, editing label; routes straight / elbow (default, 10px corner) / curved; ends none / triangle / open / dot / both | `--hq-connector*` |
| Flow link | Same grammar, read-only | Link (solid), Back (dashed), Exit (dotted to stub), Broken (danger, unlink icon, "no screen"), Played path (accent, numbered) | `--hq-flow-path`, `--hq-connector-broken` |
| Minimap / zoom | 208 × 132 map with viewport frame; zoom − value + · fit · minimap toggle | On, off, panning | `--hq-size-minimap-*` |
| Compare panel head | Role chip, view, version menu, meta, more | Baseline, candidate, reference, focused | Existing roles |
| Derived layer | Dashed warning outline and tag | Onion, difference | `--hq-derived-edge`, `--hq-diff-region` |
| Graph node | Hub (site/app, round), flow (pill), page/screen (thumbnail) | Selected, flow-selected, pinned badge, source unavailable (dashed) | Existing roles |

Every surface has empty, loading and error states (`states-a`, `states-b`). The rules are:

- Loading keeps the final layout's shape.
- Errors stay local to the item that failed and state their scope ("Baseline unchanged", "Nothing else was changed", "The other 8 components rendered normally").
- Every state offers its next step as a button.

## 5. Motion spec

Direct manipulation follows the pointer and is not animated. Only moves the system makes animate. Every value is an `@hq/ui` token, and all of them collapse to 0 under `prefers-reduced-motion` or `html[data-hq-motion="reduce"]`. Two roles are proposed: `--hq-duration-camera` (= slower, 360ms) and `--hq-duration-connector-draw` (= slow, 240ms).

| Trigger | Property | Duration | Easing | Distance | Reduced motion |
|---|---|---|---|---|---|
| Pan (drag, scroll, Space+drag) | Camera transform | Follows input | — | Pointer delta | Same (direct manipulation) |
| Zoom (pinch, Ctrl+wheel) | Camera scale about pointer | Follows input | — | 0.02×–32× | Same |
| Zoom to fit / selection / 100% | Camera transform | camera 360ms | spring-soft | Up to whole board | Cut to the end view |
| Select item | Ring + handles: scale 1.02→1 | fast 90ms | spring | — | Appear at once |
| Contextual toolbar in | opacity, y 4px, scale .96→1 | slow 240ms | spring | distance-sm | Appear at once |
| Toolbar flip (above ↔ below) | translateY to new side | base 160ms | standard | ≤ 40px | Cut |
| Drag lift / drop | shadow 1→3, y −2px | fast 90ms | standard | 2px | Shadow only |
| Snap guide | opacity | instant 60ms | linear | — | Same (60ms → 0) |
| Anchor hover | scale 1→1.35, fill | fast 90ms | spring | — | Fill only |
| Connector created | stroke-dashoffset (draw-on) | connector-draw 240ms | standard | Path length | Drawn whole |
| Flow step: push / pop | translateX of incoming frame | slow 240ms | enter / exit | 100% of frame | Cut (no slide) |
| Flow step: fade / modal / dismiss | opacity; modal adds y 16px | slow 240ms | enter | distance-lg | Cut |
| Played-path trace | Dot along path (offset-distance) | 600ms per link | standard | Path length | Path highlights, no dot |
| Filmstrip current | scroll-into-view + ring | base 160ms | standard | — | Instant scroll |
| Compare scrub (drag) | clip-path inset | Follows input | — | Pointer | Same |
| Compare scrub (arrow keys) | clip-path inset | fast 90ms | standard | 1% · Shift 10% | Instant |
| Blink | Swap which capture shows | 500ms interval | step | — | Manual only: press B |
| Panel open (layers, inspector) | Panel translateX; board reflows | slow 240ms | spring-soft | Panel width | Cut |
| Menu / popover | opacity, scale .96→1 from origin | base 160ms | spring | distance-sm | Appear at once |
| Toast | rise 8px + opacity; exit 4px | slow in, base out | spring / exit | distance-md | Appear at once |
| Catalog / library load | hq-stagger rise, 28ms apart | slow 240ms | enter | distance-md | All at once |

How each part is shown:

- **Gallery motion lab** (`?view=lab`). Live loops for select + toolbar, drag with guides, connect, flow trace, push, compare scrub, zoom to selection, panel + toast, plus a "try it" tile with real hover, press and select transitions.
- **`motion` sheet.** Keyframe strips.
- **Captures.** Captures move and are clipped, but never faded. The swipe clip is applied to a wrapper, not to the `data-hq-content` element.

## 6. Accessibility

- **Contrast.**
  - `--hq-canvas-guide` reaches about 4.2:1 on the light board and 6.5:1 on dark boards (non-text graphics need 3:1).
  - Labels on the guide hue use `--hq-canvas-guide-fg`: white in light (4.8:1) and `#2A0716` in dark (7.2:1). The first draft used white text on the dark pink (2.6:1) and was fixed.
  - Connectors use 46% text over the board, which keeps lines legible without competing with captures.
  - All other text uses existing role pairs.
- **Not colour alone.**
  - Flow-link kinds differ by stroke pattern (solid, dashed, dotted), icon and word.
  - Rights use shape + word.
  - Difference regions are numbered.
  - Roles are chips with words (Baseline, Candidate).
- **Keyboard.**
  - Tab and Shift+Tab move focus through items in reading order (existing). Enter selects; arrows nudge (existing).
  - The context menu opens with Shift+F10 or the Menu key.
  - The toolbar is reachable with F6 from a selection and is a `role="toolbar"` with roving tabindex.
  - The Outline view is the accessible twin of the map. The player is fully keyboard-driven: ← →, Backspace, H, L.
  - The swipe divider is a `role="slider"` with value text "56% candidate".
- **Focus.** `--hq-focus` rings appear on cards, rows and labels (`flow-outline` shows the focused row). The connector label editor uses the same ring.
- **Screen readers.**
  - A live region announces moves ("Moved Fernwood to 800, 1056. Snapped to Atlas, 24px gap"), connections and undo.
  - Board links are listed under each item in the inspector ("Board links: from Hero second pass · Inspired by"), so they are not only visual.
- **Reduced motion.** Section 5. Blink stops auto-alternating.
- **Forced colours.** Cards, nodes, floats and menus get `1px solid CanvasText` borders. Selection, handles, active links and the played path use `Highlight`; guides and spacing badges use `Mark` / `MarkText`; selected tabs, rows and thumbnails get a 2px `Highlight` outline (rules in `src/10-app.css`, `@media (forced-colors: active)`).

## 7. Implementation notes

- **Tokens.** Add the 41 proposed tokens in `src/03-proposed-tokens.css` to `packages/hq-ui/src/tokens/hq-tokens.css` and `hq-tokens.json`.
  - All except `--hq-canvas-guide` and `--hq-canvas-guide-fg` derive from existing roles, so `palettes.ts` needs no new values.
  - The two shadow tokens need light and dark pairs.
  - The motion roles go in `packages/hq-ui/src/motion/motion.css`.
- **Canvas** (`modules/design/canvas/src/`).
  - `view/canvas.css`: guides switch from `--hq-danger` to `--hq-canvas-guide`; add the dot-grid board, card states and the hidden-item outline.
  - `controller.ts`: add `duplicate`, `paste` and a `frame-selection` composite. `set-frame` already exists, so only the resize gesture is new. A new `edit-link` family is added behind arrangement v2.
  - `input.ts`: tool keys V / H / F / N / C / A, Ctrl D / C / V, `?`, M, Shift+F10.
  - `snap.ts`: equal-spacing detection that returns the gap values for badges.
  - `arrangement.ts` and `codec.ts`: a v2 schema with `links[]` and note placements. v1 boards decode with `links: []`.
  - `providers.ts`: a `notes` provider.
  - `view/CanvasView.tsx`: floating toolbar with flip logic, context menu, minimap, zoom menu, live-region announcements.
- **Flows** (`modules/design/flows/src/`). `canvas.ts` projects flow links onto the board read-only. `views.ts` gains Storyboard and Outline. `player.ts` needs no model change; filmstrip and hotspot labels are view work. `map.ts` keeps its layered layout, with the node sized 168 × 128 for captions.
- **Compare** (`modules/design/compare/src/`).
  - A `derived.ts` module renders onion and difference into a `<canvas>` from both capture bitmaps. The composite element carries `data-hq-derived`, never `data-hq-content`.
  - Regions come from a tiled pixel diff with a sensitivity setting.
  - `view/ComparePanel.tsx` gains role chips and the version picker. `controller.ts` gains `repinSource`.
- **References** (`modules/design/references/src/`). The `graph-service.ts` data is unchanged. A graph view lays out hubs and leaves (layered by subject, flows as sequences). Rights and provenance views reuse `rights.ts` and `provenance.ts`.
- **Components** (`modules/design/components/ui/`). `ComponentsWorkspace.tsx` gains a catalog grid. `PropsPanel.tsx` maps PropSpec types to controls. The runner (`components/src/runner.ts`) needs a forced-state hook (`:hover`, `:active` and `:focus-visible` emulated by a class in the sandbox).
- **What stays.** The shell, rail, tabs, sidebars, inspector width (320px), control radius, typography, palettes, the evidence label text, every existing shortcut, and the flow and compare data models.

## 8. Risks

1. **Guide hue against Warm Graphite.** The apricot accent and the dark-mode pink sit relatively close in warmth. Guides are 1px lines with labelled badges and are visible only during a drag, but this should be tested with real users in Graphite. The fallback is a cyan guide hue for warm palettes only.
2. **Derived overlay cost.** Onion and difference need both bitmaps decoded at the same scale. Large captures (2560 × 1600 and up) should be computed off the main thread (`OffscreenCanvas` in a worker) and cached per pair.
3. **Arrangement v2 migration.** Board links add a schema version. Codec round-trip tests and a no-op decode of v1 are required before shipping.
4. **Two kinds of links.** Users may try to edit a flow link on the board. The read-only toolbar ("From the flow · Edit in Flows") and the inspector notice reduce this but may not remove it.
5. **Toolbar flip.** Flipping below can cover the next row of cards. It needs a collision test against the selection's neighbours, not only the space above.
6. **Density.** At 42% zoom, card captions are 10.5px. The title-plate level of detail below 25% helps, but 25–40% is the weakest band.

## 9. Self-critique

- **Weakest screen: `canvas-multi`.** The context menu, the Align flyout and the flipped toolbar together are busy. In use only one would be open at a time; showing all three in one frame overstates the clutter, but the menu is long. It should lose Cut and Copy (keyboard-only) and move "Compare 2 screens" into the toolbar.
- **The flow board map** depends on `map.ts`'s layering. A larger flow (15+ screens, several branches) is not shown, and the unreachable tray may crowd.
- **Graph layout** is hand-placed. A real layout algorithm (layered by subject, then flows left to right) must produce the same calm result, and that is not proven here.
- **Onion skin is designed but not computed.** The mock composites two drawn shapes. A real implementation must handle captures of different sizes, which has only an Alignment nudge in the inspector.
- **Motion lab loops** are good for judging timing but can be distracting on a page. The keyframe sheet is the static fallback.
- **Accessibility claims are specs, not tests.** Contrast ratios are computed from token values, not measured on rendered pixels in every palette.
- **I did not design** touch or pen input, board-level comments threads, or multi-user presence. All three come up in tools of this class and are out of scope for this round.

## 10. Proposed tokens

There are 41 tokens, all in `src/03-proposed-tokens.css`.

- **Board:** `--hq-board-bg`, `--hq-board-dot`, `--hq-board-dot-major`, `--hq-artboard-bg`, `--hq-artboard-edge`, `--hq-artboard-label`.
- **Selection and manipulation:** `--hq-canvas-select`, `--hq-canvas-hover`, `--hq-canvas-handle-bg`, `--hq-canvas-marquee-bg`, `--hq-canvas-guide`, `--hq-canvas-guide-fg`, `--hq-canvas-locked`, `--hq-size-handle`, `--hq-size-anchor`, `--hq-size-minimap-width`, `--hq-size-minimap-height`.
- **Connectors:** `--hq-connector`, `--hq-connector-hover`, `--hq-connector-active`, `--hq-connector-broken`, `--hq-connector-label-bg`, `--hq-connector-width`, `--hq-connector-width-active`, `--hq-connector-corner`.
- **Flow:** `--hq-flow-path`, `--hq-flow-start-bg`, `--hq-flow-start-fg`.
- **Notes:** `--hq-note-plain`, `--hq-note-sand`, `--hq-note-sage`, `--hq-note-sky`.
- **Compare:** `--hq-derived-edge`, `--hq-diff-region`.
- **Elevation:** `--hq-radius-float`, `--hq-shadow-float`, `--hq-shadow-card`.
- **Motion:** `--hq-ease-spring-soft`, `--hq-ease-spring-snappy`, `--hq-duration-camera`, `--hq-duration-connector-draw`.

## 11. Renders

All renders are 1440 × 900, in `renders/`.

| Group | Light and dark (Warm Graphite) | Extra dark render (Harbor, cool palette) |
|---|---|---|
| Board | `canvas`, `canvas-multi`, `canvas-drag`, `canvas-connect`, `shortcuts` | `canvas-dark-harbor` |
| Flows | `flow-board`, `flow-player`, `flow-storyboard`, `flow-outline` | `flow-player-dark-harbor` |
| Compare | `compare-swipe`, `compare-overlay`, `compare-strip`, `compare-matrix` | `compare-swipe-dark-harbor` |
| Components, references | `components`, `component-detail`, `references`, `reference-graph` | `reference-graph-dark-harbor` |
| States | `states-a`, `states-b` | |
| Sheets | `sheet-canvas`, `sheet-connectors`, `motion` | |

Each name in the middle column has a `-light.png` and a `-dark.png` render. All data is fictional: Larkspur Tea Co., Fernwood Coffee, Atlas Weekend Market and the Northpaw iOS app.
