# Threadline — D3 Design board & flows

Producer `fable-r1`, round 1, stance: bolder evolution.
Open `index.html` in this directory for the gallery (`?theme=light|dark`, `?palette=graphite|slate|harbor|sage`,
`?screen=<id>`, `?motion=reduce`). Renders are in `renders/`. All data is synthetic (Larkspur Tea Co., Fennel & Fig,
Harbourline Ferries, Atlas Weekend Market).

## 1. Concept

**A flow is a thread you can see and walk.** Today the Design canvas is a framed widget under five rows of chrome and
between three side columns, and a flow lives on a different tab. Threadline makes the board the whole stage and gives a
flow one physical identity: a coloured **thread** with numbered **beads**. The same thread is

- the connector drawn on the **Board** wherever a placed version belongs to a saved flow,
- the line on a transit-style **Map** of every flow in the project,
- the track the camera walks in **Play**,
- and a small recurring mark in the minimap, the Layers list, the inspector, Compare and Components usage.

Board, Map and Play are three lenses on one model, switched with `1` `2` `3`, not three separate screens.

Two rules hold the direction together:

1. **Chrome floats and yields.** The board is full-bleed. Header, tool dock, zoom cluster, inspector and Layers are
   floating raised surfaces that can each be folded away.
2. **A capture is never tinted.** Captured pixels are evidence. HQ never fades, blends, scales for effect or
   colour-washes them. Focus is shown by replacing out-of-scope items with outlines, comparison by swipe, hard blink
   and outlined change regions, and every mark HQ draws over a capture is line-only.

It is still HQ: cool neutral surfaces, one accent, compact 13 px text, filled selection, 8 px controls, light and dark,
all four dark palettes.

## 2. What changes versus today, and why

| Today (evidence) | Threadline | Why |
| --- | --- | --- |
| The canvas is a bordered viewport inside the Review page. In `baseline/shots/035-design-canvas-four-items-light-1440x900.png` the dotted area is roughly 570 × 670 px of a 1440 × 900 window. Above it are the top bar, the domain tabs, a project scope row, a collapse row and the toolbar; beside it are the Review section list, the canvas inspector and the shell inspector. | Full-bleed board (`renders/board-light.png`): about 1376 × 816 px, with floating header, dock and zoom cluster. | The object of work should own the window. Today one 480 × 300 item at 100% fills most of the viewport. |
| Review has a left section list (Canvas, Compare, Annotations, Taste) and a shell inspector on the right whose content is location, appearance and six shell shortcuts (`035`). Both can be collapsed (`baseline/shots/118-shell-design-both-panels-collapsed-dark-1440x900.png`). | The section list becomes a second group in the tab row and the project scope folds into the same row. The shell's two panel toggles stay, with their existing shortcuts: the left one opens Layers (or a page's filter column), the right one the contextual inspector (or a page's detail panel). | Three side columns are why the canvas is 570 px wide, and the shell inspector's content does not change with the selection. "Canvas" is labelled "Board" in the mock; that is a naming proposal and easy to drop. |
| The toolbar is one icon row above the canvas: undo, redo, add, grid, zoom and the two fit commands (`modules/design/canvas/src/view/Toolbar.tsx`, visible in `035`). Order, align and distribute are text buttons in the canvas inspector and lock and hide are checkboxes (`Inspector.tsx`). There are no tools: every pointer action is select-and-move. | The same commands move to a 44 px dock that floats at the bottom and gains tools (select, hand, artboard, connect, note, comment). A contextual toolbar sits 27 px above the selection with duplicate, lock, hide, order, link and comment, or align and distribute for several items. | Actions appear next to the thing they act on, the pointer travels less, and a toolbar row stops consuming height. |
| A saved flow can be placed on the canvas only as one opaque item, a "flow map" or "prototype" tile (`modules/design/flows/src/canvas.ts`, item kinds `flow-map` and `flow-player`). Screens on the canvas have no visible relation to each other. | Threads are derived and drawn between the placed screens themselves, with beads for step order (`renders/board-light.png`, `renders/flow-board-light.png`). | The relationship people look for on a board is "what leads where". It exists in the data (`deriveEdges` in `modules/design/flows/src/edges.ts`) and is simply not shown where the screens are. |
| Flows live under Resources → Flows, away from the Review canvas (`baseline/shots/053-design-flows-landing-light-1440x900.png` shows its first-run state). A flow's map and its player are separate views (`FlowMapView`, `PrototypePlayerView` in `modules/design/flows/src/views.ts`). | Board, Map and Play are lenses of one flow header; the same thread colour and bead numbers carry across (`renders/flow-board-light.png`, `renders/flow-map-light.png`, `renders/flow-player-light.png`). | One mental model. "Show on board" and "Arrange board like this" join the lenses in both directions. |
| No minimap and no layers list. The canvas has a full key map (`modules/design/canvas/src/input.ts`: nudge, pan, select all, order, zoom, fit, focus stepping) but the only shortcuts shown on screen are the six shell ones in the shell inspector (`035`). | Minimap with threads and view rectangle, Layers panel, Undo on every toast, a non-modal shortcuts sheet that lists every existing binding (`renders/board-shortcuts-light.png`). | These are capabilities the code already has; discoverability is the missing part. |
| Snap guides exist (`modules/design/canvas/src/snap.ts`, 6 px threshold, Ctrl disables) with no measurement. | Guides in a dedicated `--hq-guide` hue, equal-gap pills and a position readout under the dragged item (`renders/board-drag-light.png`). | Guides must be distinguishable from selection and from threads at a glance. |
| Compare has side by side and swipe with exact version labels (`baseline/shots/040-design-compare-two-panels-light-1440x900.png`, `modules/design/compare/src/view/SwipeStage.tsx`). | Adds a version rail with draggable A and B pins, Difference (numbered outlined regions plus hard blink), "same pair, next screen" along the flow, and a fenced Overlay mode (`renders/compare-*-light.png`). | Choosing a version per panel from a menu (`baseline/shots/039-design-compare-add-panel-menu-light-1440x900.png`) hides the timeline; finding what changed is the actual job of Compare. |
| The Components landing is three sub-tabs and a one-line empty state (`baseline/shots/050-design-components-landing-light-1440x900.png`). The model already has variant sets and typed prop specs (`VariantSet`, `PropSpec` in `modules/design/components/src/contract.ts`). | Catalog grid with variant dots, and a specimen sheet: variants down, states across, every cell a sandbox render, plus props, tokens used and usage in flows (`renders/component-detail-light.png`). | A component is its states. The matrix shows holes ("no busy state") that a single preview hides. |
| The reference graph is an indented outline (`baseline/shots/140-design-references-harness-graph-selected-light-1440x900.png`). | A node-and-edge graph on the same board surface: site and app pills, page and screen tiles with capture stacks, a flow thread through its screens, dashed pins to the project (`renders/reference-graph-light.png`). | The record is a graph (`modules/design/references/src/graph-contract.ts`); drawing it as one shows shared parents and pins. It reuses the board renderer and thread vocabulary. |
| Dark canvas today keeps the framed viewport (`baseline/shots/112-design-canvas-dark-slate-dark-1440x900.png`). | Same layout in all four dark palettes (`renders/board-dark.png`, `board-dark-slate.png`, `board-dark-harbor.png`, `board-dark-sage.png`). | Thread and guide hues are checked against each palette's accent; see section 6. |

What deliberately does not change: the top bar, the rail, the domain tabs and the command entry, every existing
`--hq-*` role, the exact-version discipline in Compare, the five availability labels in References, the player's
evidence label ("Web approximation — prototype playback, not native evidence"), and the rule that "Show in live
preview" is only offered when a preview of the flow's exact source is open.

## 3. User flows it improves

### 3.1 Arrange a board
1. Open Review → Board. The board fills the window; the header lists the board name and the flows present on it.
2. Press `A` or the accent `+` in the dock to add a version, reference, component or note (**note is new**).
3. Drag an item. Its shadow lifts (the capture itself does not scale), a ghost stays at the origin, guides appear on
   aligned edges, gap pills show equal spacing (**new**), and a readout under the item gives `x y` and what it aligned to.
   Hold `Ctrl` to place freely (exists), `Alt`-drag duplicates (**new**), `Esc` cancels.
4. Select several items by marquee (touch to select) or `Shift`-click. One union box appears at their exact bounds; the
   contextual toolbar offers align, distribute, tidy, group, lock.
5. A toast confirms ("Aligned 3 items to top") with **Undo** on it. Undo and redo are also in the dock.
6. `Shift 1` fits everything, `Shift 2` fits the selection, the zoom cluster offers three altitudes (Overview, Board,
   Screen) and a minimap that can be folded.

### 3.2 See and edit a flow where the screens are
1. Place the versions a flow uses. Threads appear on their own: nothing is drawn by hand and nothing is stored in the
   board for them.
2. Click a flow chip in the header to **focus** it. Its thread stays at full strength, other threads drop to 28%, and
   items outside the flow become dashed outlines with their labels (`renders/flow-board-light.png`). Captures are
   removed from view, not dimmed.
3. Choose the Connect tool (`C`). Hover a screen to see four anchors; drag from a hotspot or an edge to another screen.
   The thread draws itself and a small popover sets target version, transition and duration
   (`renders/board-connect-light.png`). The write goes to the flow, not the board; Undo is on the popover.
4. A broken link is a red dashed stub with "Missing screen"; the header chip carries the count; the flow side panel
   offers Retarget next to the problem.
5. Select a thread to rename it, change its transition, retarget either end, or "Play from here".

### 3.3 Read a whole project's flows
1. Switch to Map (`2`). Every flow is a line; shared screens are interchanges with one bead per flow
   (`renders/flow-map-light.png`).
2. Unreachable screens sit apart with "not reachable"; needs-attention items list the fix beside each problem.
3. "Arrange board like this" applies the map layout to the board; "Play Checkout" starts the player.

### 3.4 Walk a flow
1. Switch to Play (`3`) or press `P` with a screen selected. The current screen is centred, its neighbours peek in on
   the thread, the bead line in the transport shows progress (`renders/flow-player-light.png`).
2. Start, previous, play, next; arrow keys step; "Hotspots" toggles outlined hotspots with letters that match the list
   on the right.
3. "Show in live preview" is disabled with the reason and an "Open that preview" action when no preview of the exact
   source is open.
4. The run log records each step; "Show on board" and "Compare v3 ↔ v4" leave from the current step.

### 3.5 Compare versions
1. Compare opens on the selected screen with A and B on a version rail; drag a pin to another version, or use the
   version menu (which also offers the live preview and explains a version with no stored image).
2. Side by side, Swipe (hard edge, arrow keys move the divider, `Shift` for 10%), Difference (numbered outlined
   regions, a list with Added / Moved / Restyled, hold `Space` to blink A), Overlay (fenced as derived).
3. "Same pair, next screen" steps the same A/B pair along the flow, so a release can be reviewed in flow order.

### 3.6 Components and references
1. Components: pick a card, read the specimen matrix, select a cell to see which props differ, force a state, save as a
   variant, see the screens and flows that use it, place it on the board.
2. References: drop or paste screenshots, file them by collection, tag and rate, see where each is used, open the graph
   to see parents, captures and pins, place a reference on the board (matted, never part of a flow).

### 3.7 Expected-but-missing behaviours added

| Behaviour | Status in today's code | What Threadline needs |
| --- | --- | --- |
| Undo and redo affordance | **Backed and already visible** as toolbar icons; history and `Ctrl Z`, `Ctrl Shift Z`, `Ctrl Y` exist (`modules/design/canvas/src/history.ts`, `input.ts`) | They move into the dock; Undo is added to toasts |
| Keyboard shortcuts sheet | **Backed** for every existing binding (arrows, `Shift` arrows, `Alt` arrows, `Ctrl A`, `+` `−`, `Ctrl ]` `[`, `Shift 0/1/2`, `Tab`, `Enter`, `Esc`, `Delete`, and the shell's `Ctrl \` and `Ctrl Shift \` panel toggles) | New non-modal sheet; proposed bindings carry a NEW chip |
| Align and distribute | **Backed** (`align`, `distribute` edits) | Icon buttons on the contextual toolbar and inspector |
| Lock, hide, reorder, rename artboard | **Backed** (`lock`, `hide`, `reorder`, `rename-artboard`) | Layers panel and toolbar buttons |
| Fit, zoom to 100%, zoom steps | **Backed** (camera commands, `cameraEase`) | Zoom cluster; altitude presets over the existing commands |
| Snap guides | **Backed** (edges, centres, grid) | Equal-gap detection and gap pills are **new** |
| Resize handles | **Partly.** `set-frame` exists, there is no drag gesture | Handle gesture in the controller |
| Duplicate, copy, paste | **Partly.** `add-placement` exists | Commands, keys, `Alt`-drag |
| Minimap, contextual toolbar, dock, Layers panel | **New chrome** over existing arrangement, camera and commands | No model change |
| Threads on the board | **New read-only overlay**: `deriveEdges` plus matching a flow screen's `versionId` to a placement's revision | No arrangement change |
| Drag to connect | **New gesture**, writes through existing `addHotspot` / `retargetHotspot` (`modules/design/flows/src/editor.ts`) | A flows-owned port the board can call |
| Map and Play lenses | **Backed** (`layoutFlowMap`, `createPlayer`) | Multi-flow map drawing; camera travel |
| Group, notes, comments | **New**; need arrangement or annotation model additions | Owner decision; shown as proposals only (tool buttons, one note) |
| Blink and difference regions | **New** compare modes; no capture is altered | A region-detection service |
| Overlay (onion skin) | **New and outside the capture invariant** | Owner decision; fenced as "Derived overlay — not a capture" |
| Variant × state specimen, usage | **Partly.** Variant sets and prop specs exist | Forced pseudo-states in the sandbox; a usage query |
| Node-and-edge reference graph | **Backed** by the graph record | Layout and drawing only |

## 4. Component and state specifications

Sheets: `renders/sheet-nodes-*.png`, `sheet-connectors-*.png`, `sheet-controls-*.png`, `sheet-inspector-*.png`,
`states-1-*.png`, `states-2-*.png`.

**Board surface.** `--hq-board` with a dot grid that scales with zoom (minimum 14 px pitch). Artboards are 12 px radius
frames in `--hq-board-frame` with a label above (flow dot, name, device and count; the meta drops below 230 px, the
name below 100 px).

**Items.** Label row above the item: beads, title, version. Labels and beads never scale with zoom. Below 64 px wide
an item drops its title, below 30 px its label row; at Overview altitude the beads sit on the tile.

| Item | Body | Notes |
| --- | --- | --- |
| Screen (desktop, phone) | Capture, 6 px (phone 9 px) radius, card shadow, 1 px edge | Beads for every flow that uses it |
| Reference | Capture on a 4 px raised matte | Never part of a flow |
| Note (new) | HQ chrome in `--hq-note`, themed | Not a capture, so it follows the theme |
| Component | Sandbox render on its stage | Revision in the label |
| Artboard | Frame | Selected: accent edge |

| State | Treatment |
| --- | --- |
| Hover | Edge darkens to `--hq-border-control-hover` |
| Selected | 2 px accent ring 4 px outside the item, eight 8 px handles with 24 px hit areas, size pill while resizing |
| Multi-select | 1 px ring per item and one union box at the exact bounds with four corner handles |
| Marquee | 1 px accent rectangle, no fill; touching selects |
| Dragging | Drag shadow, ghost outline at the origin; the capture is not scaled |
| Link target | Accent halo around the item, four 12 px anchors, the nearest filled |
| Locked | Lock mark in the label, flat edge, no handles |
| Missing version | Hatched placeholder with the reason; frame, layer and step are kept |
| Loading | Skeleton frame; the capture appears when present, with no fade |
| Out of focus | Dashed outline and label; pixels removed |
| Keyboard focus | Standard HQ focus outline around the selection ring |

**Threads.** 3 px in the flow hue with a board-coloured casing so crossings stay legible; 5 px when selected, with end
handles. Orthogonal with 10 px corners by default, curved as a per-board preference, straight when anchors line up.
A thread leaves from a port on the screen's edge; when it starts from a hotspot the port slides along the edge to the
hotspot's row, so a thread never runs across a capture. Parallel lanes for two flows on one path. Stubs for back
(dotted), exit (dashed) and missing target (red dashed, with a warning pill). The label pill sits on the longest
segment, hides when it does not fit and always shows for the selected thread. Dragging shows a dashed rubber band; a
locked or invalid target keeps the line neutral.

**Floating chrome.** One raised surface and one shadow role (`--hq-shadow-float`) for everything that floats. Icon
buttons are 30 px with 8 px radius; the selected tool is filled. The header holds the board name and one chip per flow
(default, hover, in focus, with a problem, hidden). The zoom cluster holds zoom out, value, zoom in, fit all, fit
selection, minimap toggle and the three altitudes. Toasts carry Undo; error toasts stay until dismissed.

**Inspector.** One 300 px panel (folded with the shell's existing inspector toggle, `Ctrl Shift \`) with the sections the canvas inspector model already has (nothing
selected, item, artboard, several) plus one new kind for a thread. An item shows frame, arrange, the flows it is in
with its hotspots, and version with "Compare with v3" and "Live preview".

**Layers.** Grouped by artboard in stacking order, with flow step numbers, lock and hide toggles, inline rename, and a
"not in an artboard" group.

**Compare.** Tools bar (screen, mode, sync scroll, viewport, "same pair, next screen"), panels with role letter,
version picker, capture kind and source digest, a version rail with A and B pins. Difference adds a change list and
detection settings. Overlay adds the hatched fence, the "Derived overlay — not a capture" label and turns annotation
and export off.

**Components.** Catalog cards with a stage, variant dots and usage line; filters for group, status and tokens.
Specimen matrix with a hatched "no … state" cell where a state does not exist; props inspector with typed controls,
forced state, tokens used; usage by screen and flow; revisions.

**References.** Library cards with rights and "On board" / "Pinned" chips, a drop strip, a detail panel with source,
capture date, rights, collection, tags, rating and where it is used. Graph with a subject panel listing captures, each
with one of the five availability labels and a legend of what they mean.

**Empty, loading, error** (eighteen tiles). Empty states teach the first step with the object's own vocabulary (three
numbered outlines joined by a thread for the board). Loading draws the arrangement first and fills captures after.
Errors name the object, keep what can be kept ("Product keeps its place") and put the fix beside the problem.

## 5. Motion

Demonstrated live in the gallery's Motion section, with a reduced-motion toggle. Motion is applied to HQ chrome and to
the camera. Direct manipulation (drag, wheel, divider) has no easing.

| Trigger | What changes | Duration | Easing | Distance | Reduced motion |
| --- | --- | --- | --- | --- | --- |
| Hover item or control | Edge colour, control fill | 90 ms | standard | none | instant |
| Press a control | Scale 0.97 (chrome only) | 60 ms | standard | 3% | none |
| Select | Ring and handles appear; contextual toolbar fades and rises | 160 ms | spring | 6 px | appears in place |
| Drag lift / drop | Shadow card → drag; on drop settles to the snapped position | 90 ms each | standard | ≤ 6 px snap | no settle |
| Snap guide, gap pill | Appear on alignment, leave on release | 0 in, 90 ms out | linear | none | same |
| Pan, wheel zoom | Camera follows input directly | 0 ms | none | input | same |
| Fit, zoom-to, altitude, bring into view | Camera eases to the target, zoom anchored | 240–360 ms | ease-out (existing `cameraEase`) | to target | jump |
| Connect | Thread draws from its origin; label pill pops at the end | 420 ms + 160 ms | standard, spring-snappy | path length | appears complete |
| Focus a flow | Other threads fade to 28%; other items swap to outlines | 160 ms; the swap is a cut | standard | none | instant |
| Lens change | Outlines and labels travel to their new positions; captures cut in at rest | 360 ms | spring-soft | varies | cut |
| Play next / previous | Camera travels along the thread; the bead line fills | 520 ms | standard | one screen pitch | cut; bead line jumps |
| Swipe / blink / difference | Divider follows input; blink is a cut; change boxes fade in 30 ms apart | 0 / 0 / 160 ms | none / steps / standard | none | same; boxes instant |
| Panel open (inspector, Layers) | Panel slides and fades; the camera shifts if the selection would be covered | 240 ms | spring-soft | 16 px | instant, no shift |
| Toast | Rises and fades in; fades out | 240 in, 160 out | spring, exit | 16 px | fade only |

Proposed motion tokens: `--hq-ease-spring-soft` (no overshoot), `--hq-ease-spring-snappy` (about 7% overshoot),
`--hq-duration-travel` 520 ms, `--hq-duration-thread` 420 ms; both durations are 0 ms under
`prefers-reduced-motion: reduce` and `data-hq-motion="reduce"`.

## 6. Accessibility

**Contrast.** Computed with the WCAG formula against the board surface.

| Token | Light: on `--hq-board` / white text on it | Dark: lowest of the four palettes / dark text on it |
| --- | --- | --- |
| `--hq-flow-1` violet | 5.1 / 6.2 | 5.9 / 8.5 |
| `--hq-flow-2` teal | 4.3 / 5.2 | 6.7 / 9.6 |
| `--hq-flow-3` rose | 4.7 / 5.6 | 5.8 / 8.4 |
| `--hq-flow-4` ochre | 4.9 / 5.9 | 7.1 / 10.1 |
| `--hq-flow-5` leaf | 4.3 / 5.2 | 7.4 / 10.5 |
| `--hq-guide` | 4.3 / 5.2 | 6.6 / 9.4 |
| `--hq-note` text | 10.2 | 7.5 |

Every thread and guide is at least 3:1 against the board (graphics), and every bead number and gap value is at least
4.5:1 on its fill.

**Not by hue alone.** A flow is identified by its name and bead numbers as well as its hue; thread kinds differ by
dash pattern and icon; selection is a ring with handles; change kinds are words (Added, Moved, Restyled); availability
labels pair a shape with text.

**Hue collisions.** The accent is the selection colour and each dark palette has a different accent, so a fixed hue can
land on it (Harbor's teal accent on the teal flow, Warm Graphite's peach accent on the orange guide). The mock adds
per-palette overrides (`[data-palette=…]` at the end of `threadline.css`); in the product these would be fields of
each palette.

**Focus and keyboard.** Every control is a real button with the HQ focus outline. `Tab` walks items in flow order
first, then reading order. Existing bindings are unchanged; the shell's `Ctrl \` and `Ctrl Shift \` now fold Layers and
the inspector. New: tool keys (`V H F C N M A`), lenses (`1 2 3`),
`P` play from the selection, `Shift M` the minimap, `?` the sheet. Connect by keyboard: with a screen selected, `C` starts a link, arrows or
`Tab` choose the target, `Enter` confirms, `Esc` cancels. Swipe divider: arrows, `Shift` for 10%. Difference: `J` / `K`
step through changes, hold `Space` to blink. The shortcuts sheet is not modal and has no scrim, so a key can be tried
while it is open.

**Reduced motion.** See the last column of the motion table. Travel and thread-draw durations become 0; skeleton
shimmer stops; nothing depends on motion to be understood.

**Forced colours.** Threads use `CanvasText`, the broken stub `Mark`, selection `Highlight`; beads and role letters keep
a solid `CanvasText` chip; floating surfaces gain a 1 px border; pressed and selected states gain an outline. Flows lose
their hue in this mode and rely on names and bead numbers.

**Targets.** Icon buttons are 30 px in a dock with 2 px gaps; handles are 8 px drawn with 24 px hit areas; anchors
are 12 px drawn with the same hit area.

## 7. Implementation notes

**Tokens** (additive; nothing existing is renamed) in `packages/hq-ui/src/tokens/hq-tokens.css`:
`--hq-board`, `--hq-board-dot`, `--hq-board-frame`, `--hq-flow-1` … `--hq-flow-5`, `--hq-on-flow`, `--hq-guide`,
`--hq-on-guide`, `--hq-note`, `--hq-note-text`, `--hq-note-edge`, `--hq-size-dock`, `--hq-size-handle`,
`--hq-size-anchor`, `--hq-size-bead`, `--hq-size-thread`, `--hq-size-float-gap`, `--hq-ease-spring-soft`,
`--hq-ease-spring-snappy`, `--hq-duration-travel`, `--hq-duration-thread`, `--hq-shadow-card`, `--hq-shadow-float`.
Values are in `threadline.css`. `packages/hq-ui/src/palettes.ts` gains optional per-palette fields for the guide and
flow hues.

**Board** (`modules/design/canvas/src/view/`): `CanvasWorkspace.tsx` loses the framed viewport and hosts floating
regions; `Toolbar.tsx` and `ToolButton.tsx` become the dock; `Inspector.tsx` becomes the floating panel and gains the
thread section; `canvas.css` takes the new roles; `camera-motion.ts` is reused for altitudes and Play travel. In
`modules/design/canvas/src/`: `snap.ts` gains equal-gap detection, `controller.ts` gains the resize gesture and
duplicate, `input.ts` gains the new keys. The arrangement reducer and its codec are untouched for everything except
group and notes, which are proposals.

**Threads** are a read-only overlay. A new function owned by flows, beside the existing canvas provider in
`modules/design/flows/src/canvas.ts`, takes the flows and the current placements and returns edges
(`deriveEdges`) whose screens match a placement by exact version. The board draws them; it never stores them.
Drag-to-connect calls a flows port that wraps `addHotspot` and `retargetHotspot` in `editor.ts`. Map uses
`layoutFlowMap` (`map.ts`), Play uses `createPlayer` (`player.ts`) and keeps its evidence label.

**Compare** (`modules/design/compare/src/view/`): `CompareWorkspace.tsx` gains the rail and the Difference and Overlay
modes; `SwipeStage.tsx` is kept. Region detection is a new service; Overlay needs an owner decision before any code.

**Components** (`modules/design/components/src/workspace/`, `modules/design/app/compose/views/ComponentsView.tsx`): the
specimen matrix is a grid of existing sandbox renders with forced states. **References**
(`modules/design/references/src/graph-flat.ts`, `library.ts`): a layout over the existing graph record.

**Composition** (`modules/design/app/compose/views/CanvasView.tsx`, `FlowsView.tsx`, `CompareView.tsx`): hosts the
lens switch and passes the flows port to the board. Folding the project scope into the tab row touches
`ProjectScope.tsx` and `SectionFrame.tsx` in the same directory; moving the Review section list into the tab row is a
shell-level change that this area depends on rather than owns. The bridged composition files and `modules/design/app/storage/`
are not touched.

**Mock constraints that match the product.** `index.html` uses no style attributes; geometry is written through CSSOM
by `threadline.js`, the same rule the shell's `style-src 'self'` imposes. Palettes are applied the way
`paletteTokens()` does.

## 8. Risks

1. **Camera travel in Play moves captures.** It is a pan, the same as the user scrolling, and it cuts under reduced
   motion, but it is motion applied while a capture is on screen. If the owner reads the invariant strictly, Play
   becomes a cut with only the bead line animating.
2. **Overlay blends two captures.** It is fenced, labelled and cannot be annotated or exported, but it should not ship
   without an explicit decision. Swipe, blink and Difference cover the need without it.
3. **Thread clutter.** Three flows are legible. Ten flows through the same six screens will not be without focus mode
   as the default at that size; lanes need a cap and a "+N" bundle.
4. **Version matching.** Threads appear only when the exact version in the flow is placed. A newer version of the same
   screen on the board will show no thread, which is correct and may read as broken. It needs a quiet "flow uses v3"
   hint on the item.
5. **Routing.** A real orthogonal router with obstacle avoidance and stable lanes is engineering work; a poor one will
   look worse than none.
6. **Performance.** Threads are SVG over a transformed world; the overlay must be culled to the viewport and rebuilt
   only on arrangement or flow change.
7. **Floating chrome covers content.** Auto-yield ("camera shifts if the selection would be covered") must be reliable
   or the panels become an obstacle.

## 9. Honest critique of the weakest parts

- **The page frame change reaches outside this area.** Moving the Review section list into the tab row and replacing
  the shell inspector on board views are what make the board full-bleed, and both belong to whoever owns the shell.
  If they are refused, Threadline still works with both shell panels collapsed (as in baseline `118`), but opens
  narrower by default.
- **One thread in the mock is hand-routed.** "Continue to payment" from Recipient to Payment uses fixed waypoints in
  `threadline.js`. The other threads use a naive midpoint router. The hero board therefore looks cleaner than a first
  implementation will.
- **Label placement has no collision avoidance.** The only rule is "hide when it does not fit". On a dense board many
  labels will hide.
- **Small windows are not designed.** Everything is drawn at 1440 × 900. At the 760 × 560 minimum the inspector,
  minimap and header cannot all float; they need a priority order that I have not drawn.
- **Synthetic captures flatter the board.** Real captures at 42% are busier and darker; beads and labels were sized for
  that, but thread legibility over real screenshots is untested.
- **Group, comments and notes are thin.** There is a note object and tool buttons, but no comment thread, no group
  visual and no decision on where notes are stored.
- **The specimen matrix assumes forced pseudo-states work in the sandbox.** Hover and focus can be forced; states a
  component drives from script cannot, and the sheet does not yet show that case beyond "no busy state".
- **The minimap draws threads as straight polylines** between screen centres, so it disagrees slightly with the board's
  routing.
- **Per-palette hue overrides are ad hoc.** I adjusted the collisions I saw (Slate, Warm Graphite, Harbor, Sage). The
  ochre flow and the guide are still neighbours in dark themes.
- **Overview altitude is crowded** when two flows share a small tile; two beads are wider than the tile at 9%.
- **Keyboard connect and touch or trackpad gestures are specified in words only.**
- **The inspector is dense** for a 300 px panel; "In flows" plus "Version" pushes Arrange above the fold on smaller
  windows.

## Renders

All at 1440 × 900, light and dark (Warm Graphite), produced serially by `render.sh`:

`board`, `board-multi`, `board-drag`, `board-connect`, `board-shortcuts`, `flow-board`, `flow-map`, `flow-player`,
`compare-side`, `compare-swipe`, `compare-diff`, `compare-overlay`, `components`, `component-detail`, `references`,
`reference-graph`, `states-1`, `states-2`, `sheet-nodes`, `sheet-connectors`, `sheet-controls`, `sheet-inspector`,
`motion` — each as `renders/<name>-light.png` and `renders/<name>-dark.png`.

Other dark palettes: `renders/board-dark-slate.png`, `renders/board-dark-harbor.png`, `renders/board-dark-sage.png`,
`renders/flow-map-dark-harbor.png`.

## Files in this directory

- `index.html` — gallery, screens, sheets, motion demos, token and behaviour tables
- `hq-tokens.css` — copy of `packages/hq-ui/src/tokens/hq-tokens.css`
- `threadline.css` — proposed tokens and all mock styles
- `threadline.js` — board renderer, palettes, theme and motion switches
- `render.sh` — serial headless renders
- `renders/` — 50 PNGs
- `rationale.md` — this file
