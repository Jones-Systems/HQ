# HQ design overhaul: best-in-class reference patterns

Artifact Type: research-note
Artifact ID: note.hq-overhaul-reference-patterns
Purpose: Pattern write-up from design tools, productivity apps and schedulers, organized by HQ surface, so variation designers can start from evidence instead of memory.
Governing artifact: note.hq-design-overhaul-20261201
Owner: lane OV-R1 (research)
Authority effect: none

Companion: [top-patterns.md](top-patterns.md) ranks the ~30 highest-value patterns. No third-party images are stored here; everything is described in our own words.

## How to read this

Evidence tags on claims:

| Tag | Meaning |
| --- | --- |
| **[D]** | Read on the product's own docs, help center or changelog during this research (fetched through a summarizing fetcher; numbers it flagged as summarized are marked "(summ.)"). |
| **[S]** | Seen only in web-search result summaries or third-party write-ups. Treat as plausible, verify before copying. |
| **[M]** | Observed in Mobbin screens (read-only search; screens viewed, nothing saved or copied). |
| **[I]** | Our inference or recommendation for HQ. Not a claim about the source product. |
| **[R]** | Recalled background knowledge not re-verified in this session. |

Every topic follows: **Pattern**, **Seen in**, **Why it works**, **HQ surface**, **Motion**, **Keyboard / a11y**, **Avoid**.

### HQ constraints that shape every recommendation

- Identity stays: cool neutral surfaces, restrained blue accent, compact sans text, filled selection (no stripes), 8px control radius, light/dark plus four dark palettes. Evolve only with evidence.
- Existing motion tokens: 60/90/160/240/360 ms; `ease-standard (0.2,0,0,1)`, `ease-enter (0.05,0.7,0.1,1)`, `ease-exit (0.4,0,1,1)`, a 3% overshoot spring, 28 ms stagger, press scale 0.97, `Presence`, FLIP `useListMotion`, View Transitions page switch, `hq-flash`. Reduced motion zeroes durations and distances.
- Preserved content (captures, exports, producer previews) must never get filter, blend or lasting opacity. This directly affects Compare (onion skin, difference), see topic 6.
- Truthful states: failure vs unknown result; calendar and card moves are planning changes only ("no run started") with Undo; commit on drop; no auto-resend.
- CSP blocks inline style attributes: drag ghosts and dynamic geometry must use CSSOM or the Web Animations API, not `style=""` strings.
- Scrollbars are visually hidden; scrolling by every method must still work.

### Sources and coverage

| Source | Coverage | Notes |
| --- | --- | --- |
| Claude Design (Anthropic) | Launch post, "stays on brand" article, product page, admin guide, three support articles [D] | Good on layout, editing, shortcuts, export. No compare UI or version history exists. |
| Figma / FigJam | Help center: flows, prototype connections, connectors, keyboard, hide/minimize UI, component properties [D]; UI3 blog via search [S] | Figma MCP requires authorization and was not used. No minimap documented. |
| tldraw | Camera, bindings, selection, snapping, edge scrolling, v4.4.0 notes, ArrowShapeOptions [D] | Best source of numeric defaults. |
| Miro | Help center blocked automated fetch (403). Shortcuts, minimap, connectors via search [S] | Lowest-confidence of the design tools. |
| Linear | Redesign blogs, 2026 refresh changelog, docs: search, board layout, display options, notifications, preferences [D] | Toasts/undo and Cmd+K not documented there. |
| Notion / Notion Calendar | Boards help, Calendar shortcuts and scheduling pages [D]; slash menu via search [S] | Column collapse and toasts not documented. |
| Arc | Help center blocked (403). Release notes and reviews via search [S] | Low confidence. |
| Raycast, Superhuman | Action panel, navigation, toast/HUD, best practices, palette post [D] | Strong. |
| Things 3, Fantastical, Cron/Notion Calendar, Sunsama, Akiflow | Help centers [D]; some marketing pages | Akiflow resize/snap numbers not documented. |
| Design-system and library docs | Carbon, NN/g, Storybook, Obsidian, Atlassian PDND, react-beautiful-dnd, dnd-kit, FullCalendar, GitHub image diff, Material, Motion, MDN, WCAG [D]/[S] | Material 3 token pages are script-rendered; values below come from conflicting secondary sources. |
| Mobbin (web, read-only) | Six `search_screens` calls: calendars, Figma/FigJam, Linear, Notion, kanban, settings [M] | No save/collection/comment calls; no usage-limit notice appeared. Results are mixed; only clear observations are used. |
| Local reference library | 144 app folders, 170 flows, all mobile health/fitness | See topic 20. |

---

## 1. Canvas navigation (zoom, pan, fit, minimap, zoom-to-selection)

**Pattern.** A small, learnable set of camera commands: zoom in/out, fit everything, fit selection, reset to 100%, temporary hand tool, plus a zoom-percentage control that doubles as a menu. Camera moves animate but yield instantly to user input.

**Seen in.**
- Figma: Zoom to fit `Shift+1`, zoom to selection `Shift+2`, `Shift +/-` zoom; hold Space for a temporary Hand tool; arrow keys pan when nothing is selected (Shift = larger step); a file opens at zoom-to-fit; a link to a layer zooms to that layer; the zoom percentage is editable and opens view options [D]. A preference can make the plain `2` key zoom instead of setting opacity, which shows the cost of single-key zoom shortcuts [S]. No minimap [D, not found].
- Miro: minimap is "pinned" from the zoom menu and toggled with `M`; zoom-to-fit `Alt/Option+1`, zoom-to-selection `Alt/Option+2`; `H`/`V` hand/select; Space toggles pan; mouse-mode vs trackpad-mode navigation settings [S]. A third-party guide says blue regions on the pin map mark off-screen content [S].
- tldraw: zoom steps `[0.1, 0.25, 0.5, 1, 2, 4, 8]`; `wheelBehavior` pan/zoom with a user input-mode preference (trackpad pans, mouse zooms); `zoomToFit`, `zoomToSelection`, `zoomToBounds` (screen-space inset plus a max target zoom); `zoomToFit` ignores hidden shapes; camera animations are cancelled by user pan/zoom; examples use 500 ms `easeInOutCubic` for fit and 200 ms for zoom steps; optional inertia (`slideCamera`) [D]. "Quick zoom" (press `z`, then hold Shift) shows an eagle-eye view of the whole page with a draggable viewport brush; release to land there, Escape restores the original view [D].
- Claude Design: `Cmd/Ctrl +/-/0` zoom and fit; `F6`/`Shift+F6` cycle UI areas [D]. Mobbin shows FigJam with zoom −/+ and help at the bottom-right and a first-run coach mark explaining pinch, Cmd+scroll and +/- [M].

**Why it works.** Designers navigate constantly; three or four consistent verbs (fit all, fit selection, 100%, peek) beat a menu. Cancellable animation keeps the camera from fighting the user.

**HQ surface.** Design board/canvas, flow player, reference graph, compare viewport.
- [I] Bottom-right zoom chip: percent, `-`/`+`, menu with Fit all, Fit selection, 100%, Minimap on/off. Same chip on graph and compare.
- [I] Shortcuts: `Shift+1`, `Shift+2`, `Shift+0`; avoid bare digits (collide with property keys). Space = temporary hand; trackpad pans, mouse wheel zooms with `Cmd/Ctrl+wheel` always zooming.
- [I] Zoom toward the pointer; clamp 10%–800% on a steps ladder; remember the viewport per board.
- [I] Pinned minimap (off by default, `M`), showing artboards as tinted rectangles and the viewport as a filled frame; click/drag to move.
- [I] Optional eagle-eye peek (hold a key to zoom out, release to return) as a "could".

**Motion.** Fit/selection moves 240–400 ms, `ease-standard`, interruptible; flow-step glides 400–500 ms (see topic 5). Reduced motion: cut. Do not animate wheel/pinch zoom itself (it is direct manipulation).

**Keyboard / a11y.** Zoom percent field is a real input; all camera commands in the palette; announce "Zoom 50 percent" politely, throttled.

**Avoid.** Animated camera that can't be interrupted; single-key shortcuts that clash with inspector keys; minimap that takes focus or covers artboard controls; losing the viewport on every project switch.

---

## 2. Selection, multi-select, marquee

**Pattern.** Click selects; Shift-click toggles; drag on empty space draws a marquee; selection is hierarchical (frame → children) and navigable by keyboard; locked/hidden items are excluded.

**Seen in.**
- tldraw: a group and its descendants cannot both be selected (ancestor wins); selecting inside a group focuses that group; select-all skips locked shapes and is scoped to the current common parent; locked shapes are not click- or brush-selectable by default; `Tab`/`Shift+Tab` traverse, `Cmd/Ctrl+Arrow` moves directionally among siblings, `Cmd/Ctrl+Shift+Up/Down` selects parent/first child; hover hit-testing pauses while the camera moves; a spatial index keeps brush selection fast [D]. Brush and scribble selection exist [S].
- Claude Design: `Tab` to an artboard title, `Space` selects, `Return` goes inside, `Shift+Return` goes up a level, `Escape` leaves; `Tab`/arrows move between layers; arrow keys move an artboard 1 px (10 px with Shift); `Alt+Arrow` moves a layer [D].
- Linear: `X` selects a card/row, `Shift+X` or Shift-click multi-selects [D]. Notion Calendar: Shift-click selects several events for bulk edit or drag [D]. FigJam: Shift-click multiple connectors for bulk style edits [D].
- tldraw snapping: off by default; hold `Ctrl/Cmd` while moving/resizing to enable; threshold 8 screen px divided by zoom; bounds and gap snapping; frames are snap targets [D].

**Why it works.** One model across canvas, lists and calendars lets selection mean "this is what actions apply to", which is also what a contextual toolbar and palette need.

**HQ surface.** Design board (artboards, notes, connectors), Components catalog, References, Work cards, calendar events.
- [I] Filled selection (HQ identity) plus 8 handles only on resizable shapes; marquee = 1 px accent edge + low-alpha fill; Shift adds, `Cmd/Ctrl` toggles; marquee intersects by default, contains with a modifier.
- [I] Adopt Claude Design's enter/exit-level keys for artboards → layers, and tldraw's Tab traversal.
- [I] Locked items skip marquee and select-all; an unlock affordance in the inspector.
- [I] Snap off by default with `Cmd/Ctrl` to enable, or on by default with `Cmd/Ctrl` to bypass; pick one and show guide lines only while dragging.

**Motion.** Selection state change is instant (≤60 ms color). Marquee has no easing. Handles do not animate in.

**Keyboard / a11y.** Selection announced ("3 artboards selected"); focus ring distinct from selection fill; Esc clears selection then exits level.

**Avoid.** Selecting locked/hidden items by marquee; selection that requires switching tools; selection color as the only difference from hover.

---

## 3. Frames, artboards, cards and nodes

**Pattern.** Content containers carry a title/label outside their bounds, a stable identity (name, order, status), and header-level actions.

**Seen in.**
- Claude Design: a design is a canvas of artboards; titles carry position such as "1 of 7"; artboards hold nestable layers [D].
- Figma: only top-level frames can hold a flow starting point; the start is shown as a blue play icon plus flow name above the frame [D]. Mobbin shows Figma Sites frames with name, play and "+" controls in the header strip [M].
- Miro: frames define presentation order; "Organize frames" sorts the frame sidebar from board layout [S].
- tldraw 4.4: frame labels were reworked to stay legible on small viewports and when zoomed out; frames are snap targets [D].

**HQ surface.** Design board artboards, flow nodes, reference nodes, kanban cards.
- [I] Artboard header strip: name, size or kind, state chip (word + shape), hover actions (Play flow from here, Add connector, More).
- [I] Labels keep constant screen size and truncate smartly; below a zoom threshold collapse to name only.
- [I] "n of N" badge appears only when the artboard belongs to a flow; flow-start badge appears as a play glyph + flow name chip.
- [I] Cards in Work and nodes in graph share one anatomy: eyebrow (domain), title, meta, status.

**Motion.** New artboard placed with a 160 ms scale-in from 0.96; moves are 1:1 with pointer then settle 120 ms (spring, ≤3% overshoot) on release.

**Keyboard / a11y.** Titles are tab stops (Claude Design model); rename with `F2`/Enter.

**Avoid.** Labels that scale with zoom into illegibility or vanish; making a frame draggable only by its title when the interior is also a click target.

---

## 4. Connectors (routing, arrowheads, labels, magnetic anchors, hover affordances)

**Pattern.** A connector is a first-class object bound to shape anchors; ends snap magnetically; path style (straight/elbow/curved), arrowheads and labels are editable on the object; handles appear only on hover/selection.

**Seen in.**
- FigJam: types bent (elbow), curved, straight; `X` or `Shift+L` makes a bent connector and `L` a straight one; the tool stays active until `V`/`Esc`; ends snap to shape sides; holding `Cmd/Ctrl` while dragging an end lets it sit anywhere on the object; blue dots at ends re-attach; path handles reshape and dragging an end portion adds a segment; to move a whole connector detach both ends first; labels from the connector toolbar, draggable along the path, text background off by default; solid/dashed, thin/thick; per-end styles None, Solid arrow, Line arrow, Triangle, Diamond; last-used style is remembered; "quick create" drops a connected shape [D]. Straight connectors attach to a CENTER magnet [S].
- Figma prototype connections: blue "noodles"; `Shift+E` toggles connection visibility; selecting one shows trigger, action, destination, animation, easing and duration (ms) in Properties; viewers have connections hidden by default with per-flow toggles [D].
- tldraw: binding has `terminal`, `normalizedAnchor`, `isPrecise`, `isExact`; dragging onto a shape binds imprecisely (aims at center, stops at the edge) and **pausing** over it makes the binding precise; moving a target updates bound arrows; deleting a target bakes the arrow end to a fixed point; elbow midpoint handles appear only when a segment is long enough, and two handles hide when too close; snap distances (arc, elbow axis/center/edge/point, label center) are in screen pixels and 0 disables each [D]. Elbow arrows landed in v3.13 [S].
- Miro: straight, orthogonal (elbow), curved; arrowheads, thickness, color from the context menu; arrowhead size follows thickness; caption via double-click or a "+T" action and can be fixed horizontal or follow the curve; users complain there is no default connector style and about zigzag routing [S].

**Why it works.** Binding makes diagrams survive edits; pause-to-precise gives two precision levels without a mode; labels with a canvas-colored plate stay legible over lines.

**HQ surface.** Board connectors between artboards, flow arrows, reference-graph edges, requests-to-runs links.
- [I] On hover/selection show four edge anchor dots; dragging from a dot to empty canvas offers "Create artboard here" (quick create).
- [I] Magnetic snap radius 8 px / zoom, snap target highlighted with a filled ring; `Cmd/Ctrl` free-places; hovering still ≥500 ms makes the end precise (tldraw's pause idea), shown by an anchor dot on the shape.
- [I] Default elbow with draggable midpoint handle; type, color, dash, arrowheads in a floating mini-toolbar; remember last style per board.
- [I] Label chip sits on the mid-path with canvas-colored background, draggable along the path, double-click or `Enter` to edit.
- [I] Hit area 10-12 px even for 1.5 px lines; hover thickens and reveals handles.
- [I] Keyboard creation: select source, `C` starts a connector, `Tab` cycles targets, `Enter` commits; a "Connections" list in the inspector gives non-pointer access.
- [I] Edge semantics in graph: kind (reference, flow, derived) shown by dash style plus legend, not color alone.

**Motion.** Live rerouting while dragging shapes (no easing); snap ring pulses 90-120 ms; new flow connectors in player mode draw in over 240 ms (dash-offset). Reduced motion: appear immediately.

**Avoid.** Zigzag default routing; unbound connectors that detach silently (tldraw bakes endpoints deliberately; surface that); labels without a plate; connector handles permanently visible on every edge.

---

## 5. Prototype flows: starting points, step lists, overview maps, playback

**Pattern.** A flow is a named, ordered or reachable set of frames with an explicit starting point; flows are listed in a panel, previewable in place, shareable by link, and playable in a presentation view that also lists other flows.

**Seen in.**
- Figma [D]: adding the first connection creates a start on the source top-level frame (or right-click "Add starting point", or the Prototype tab plus). One start per frame; a frame can belong to several flows; a flow is every frame reachable by interactions. Names default to Flow 1, Flow 2, editable on canvas or in the sidebar; drag the name to another frame to move the start; drag it off to delete. With nothing selected the Prototype tab lists all flows; hover shows Select frame and Preview; viewers also get Copy link. Presentation view's left sidebar lists flows with name and rich-text description and lets viewers switch flow; a link can target one flow. Guidance (via search): one flow per task [S].
- Miro: present by frames; frame order drives slides; "Organize frames" syncs the sidebar order [S].
- Claude Design: prototypes are "clickable"; slides present directly or export; artboard "n of N" positions [D].

**Why it works.** The starting-point badge makes flows discoverable on the map; the list turns a spatial graph into a reviewable sequence; description text lets authors state intent.

**HQ surface.** Saved Flows and the step player, Design board.
- [I] Flows panel rows: name, description (1-2 lines), step count, last edited, hover actions Select on canvas, Play, Copy link; reorder by drag.
- [I] "Flow overview" map mode: dims unrelated artboards, draws the numbered path with arrowheads, branch points shown as forks with labeled choices.
- [I] Step player: bottom filmstrip of step thumbnails, prev/next, "Step 3 of 7", Space = play/pause, `←/→`, Esc exits. Each step may carry an annotation line.
- [I] Presenter mode hides chrome but keeps a minimal stepper; an "Edit this step" jump for authors.
- [I] Per-flow visibility toggles for connection overlays (Figma parity).

**Motion.** Step change = camera glide 400-500 ms `easeInOutCubic`-like (tldraw's documented example) with a 160 ms crossfade of any step overlay; auto-play holds each step 1.5-3 s (author-configurable). Reduced motion: cut with a brief highlight.

**Keyboard / a11y.** Step list is a listbox with `aria-current="step"`; announce "Step 3 of 7: name"; no auto-advance without a visible pause control.

**Avoid.** Flows that can only be previewed in edit mode; hiding the overview while playing; start badges that can't be moved or removed; auto-play that traps focus.

---

## 6. Compare (side by side, swipe, onion skin, difference)

**Pattern.** One compare surface with a small set of modes over two aligned versions, synchronized pan/zoom, and a way to jump between changes.

**Seen in.**
- GitHub image diff: 2-up (default), Swipe (drag a divider), Onion Skin (opacity slider), and later a Difference mode [S]. Open-source viewers add left-only/right-only views, a difference heatmap, 0..1 sliders and a fixed mode-cycle order [S]. GitLab offers the same three modes and has an open request for a pixel-precise diff [S].
- Figma branch review: side-by-side or overlay, change details by layer/property, tags Added/Edited/Updated/Removed, an "Affected items" tab for components [S]. Community requests: remember the preferred compare mode and highlight changed layers in overlay [S].
- Claude Design: no compare UI and no version history yet; variants are requested in chat (2-3 alternatives); workaround is "save this and try another approach" [D].

**Why it works.** Each mode answers a different question: 2-up = overview, swipe = local pixel check, onion = small drifts, difference = what changed at all.

**HQ surface.** Compare tab in Design.
- [I] Segmented control: Side by side, Swipe, Onion, Difference; keys `1-4`; mode persists per user.
- [I] Pan/zoom locked between panes by default; unlink toggle.
- [I] A/B headers with revision, date and source; swap A/B (`X`).
- [I] "Changes" rail: layer/prop list (Figma style) and, for rasters, "N regions changed" with `N/P` to jump to next/previous region, each drawn with an outline plus a count (not color alone).
- [I] **Preserved-content rule:** HQ forbids filter/blend/opacity on captured content. Onion (opacity) and Difference (blend) are derived renderings; put them in a clearly labeled "Derived overlay" surface (badge in the toolbar, source panes untouched, no persistence of derived pixels) and keep Side by side and Swipe (pure clipping) as the default modes. Needs an explicit design decision before building.

**Motion.** Swipe divider and onion slider track the pointer 1:1; mode switch crossfades 160 ms; changed-region jump uses the camera glide (topic 1).

**Keyboard / a11y.** Slider is a real `role="slider"` with arrows (1%) and Shift+arrows (10%); modes are a radio group; changed regions listed as a list.

**Avoid.** Desynchronized zoom between panes; color-only difference encoding; modes that reset on every open; silently altering the source pixels.

---

## 7. Component library: browsing, variants and the props inspector

**Pattern.** A catalog (search, hierarchy), a live preview, typed property controls that mirror the component's API, and tools to test it under conditions (viewport, background, measure).

**Seen in.**
- Figma [D]: property types variant, boolean, text, instance swap, slot; variant properties sit above others; variants show as dropdowns, booleans as toggles; instance swap lists preferred instances first; an applied property shows a purple pill on the layer and hovering a property highlights its object; "expose nested instances" lifts nested props to the parent; slashes in names create hierarchy in Assets and the instance menu; a set shows as one entry represented by its default (top-left) variant; duplicate variant combinations raise a "conflicted value" error; Dev Mode has a playground for trying props without editing the design. `Alt/Option+2` opens Assets.
- Storybook [D]: Controls edit args live; control type is inferred from the value (boolean toggle, number input/range, enum radio/select, color, JSON); docs recommend a radio group instead of free text for small enums; include/exclude/sort (none, alpha, required-first); expanded mode adds descriptions and defaults; conditional controls via `if`; values can be saved as a new story; args live in the URL (shareable). Toolbar: zoom, background, grid, measure (`m`), outline, viewport (default presets 320×568, 414×896, 834×1112, 1280×1024; rotate; `alt+v` cycles). Backgrounds default to light/dark plus a grid (20 px cell, 0.5 opacity). Globals persist across stories; a story can force a global and disable that tool with a tooltip explaining why. `F6` cycles sidebar, toolbar, preview, addons panel.

**Why it works.** Typed controls make the API legible; defaults and reset make experimentation safe; the preview toolbar turns "how does it look" into a toggle.

**HQ surface.** Components workspace (catalog + props), interactive workbench.
- [I] Catalog: grid/list toggle, search, slash hierarchy, set card shows the default variant with "+N variants".
- [I] Detail: Preview | Props | Docs. Props: enum ≤4 values = segmented control, more = select; boolean = switch; text = field; number = field with stepper or slider; each row shows default, a "modified" dot and per-row reset, plus "Reset all".
- [I] Hover a prop row to outline the affected part in the preview (Figma parity); a Variants matrix view lays out every combination.
- [I] Preview toolbar: viewport presets (+rotate), background (light, dark, checker, custom) that changes the **matte only**, grid, measure, outline.
- [I] Preview state in a shareable permalink; forced settings show a "why disabled" tooltip.
- [I] Captured/producer previews keep `data-hq-content` rules; toolbar background never recolors content.

**Motion.** Prop change updates preview with no transition (the user is testing); toolbar toggles 90 ms; panel resize 1:1.

**Keyboard / a11y.** `F6` area cycling; controls have labels tied to prop names; matrix cells focusable.

**Avoid.** Free-text for enums; inferred controls with no override; hiding defaults; resetting the whole preview when switching tabs.

---

## 8. Moodboards, reference boards and graph views

**Pattern.** Two complementary views of a reference set: a spatial/visual board and a relationship graph with filters, groups and a local mode.

**Seen in.**
- Obsidian graph [D]: nodes grow with incoming links; hover highlights connections; click opens, right-click menu; wheel/`+`/`-` zoom, drag/arrow pan (Shift speeds keys); settings behind a cog with "Restore default settings"; filters (search with normal syntax, tags, attachments, existing files only, orphans); groups = query + color; display (arrows, text-fade threshold, node size, link thickness, "animate" time-lapse by creation date); forces (center, repel, link force, link distance); local graph with a depth slider. Not documented: default values, and whether non-neighbors dim on hover.
- Miro: sticky clustering by tag, color, author or selection [D, marketing page].
- Mobbin boards and libraries (folk, Productboard, incident.io) show group-by headers with counts and card density controls [M].
- Moodboard tools (Milanote, Are.na, Pinterest): not researched in this pass [R only: masonry layouts that preserve aspect ratio, drag-to-collect]. Gap, see end.

**HQ surface.** References library (cards + collections) and reference graph.
- [I] Library cards already consistent; add a Board view: free canvas where reference cards sit on the Design canvas primitives (selection, snap, connectors), with collections as frames.
- [I] Graph: filter chips (kind, project, rights), group colors with a legend **and** a shape or letter per group, node size by degree, labels fading by zoom, Local mode with depth 1-3, hover = highlight neighbors and dim the rest, "Restore defaults".
- [I] Persist node positions so the layout does not reshuffle on open; settle the simulation then freeze.
- [I] Keyboard: Tab through nodes, Enter opens, arrow keys move to the nearest neighbor in that direction.
- [I] A "List" toggle gives the same data as a table for screen readers and dense review.

**Motion.** Force settle ≤1 s then frozen; hover highlight 90 ms; optional time-lapse "animate" as a could. Reduced motion: render the settled layout, no simulation.

**Avoid.** Hairball with no filters; relayout on every open; color-only groups; permanent label clutter at low zoom.

---

## 9. Design chrome: toolbars, layers, inspector, contextual floating toolbars

**Pattern.** Left layers/pages, right properties, a bottom (or floating) tool palette, and a contextual toolbar attached to the selection; every region collapses, and a focus mode hides it all.

**Seen in.**
- Claude Design [D]: three areas (top bar, canvas, properties panel); a floating toolbar appears over the selection only while the properties panel is closed; the panel has color and font controls and a layer list; the color picker reports contrast quality; `Cmd/Ctrl+\` toggles the panel; `F6` cycles areas; Share and Export sit top-right; comments are placed on specific canvas elements; guidance: comments for component-level fixes, chat for structural change, direct edit for quick tweaks. Known issue: comments can vanish before the model reads them.
- Figma UI3 [S]: toolbar floats at the bottom in all products; panels were meant to float but the team reversed that after feedback, so panels are fixed but resizable and collapsible; floating returns with Minimize UI and by default in FigJam. Minimize UI (`Cmd/Ctrl+Shift+\`) collapses both sidebars, but selecting an object re-expands the right one; Hide UI (`Cmd/Ctrl+\`) hides everything including the toolbar; tools are grouped into menus; Dev Mode toggle `Shift+D` [D].
- Mobbin: FigJam shows bottom tool palette with grouped tools, top-left file menu, top-right collaborators and Share, version history in a right panel with named versions and collapsed autosave groups [M].

**Why it works.** Selection-attached actions keep the pointer near the work; collapsible regions give the canvas priority.

**HQ surface.** Design chrome around the board, Components, Compare.
- [I] Bottom floating tool palette (select, hand, artboard, note, connector, comment/annotate) with grouped flyouts.
- [I] Contextual mini-toolbar above the selection (fill/stroke, text, connector style, align) when the inspector is collapsed; hides while dragging.
- [I] Inspector follows selection, preserves scroll per object type, shows contrast readout for color pickers (already an HQ value).
- [I] Annotations: pinned comments with visible state (draft, sent, read) so they never "vanish"; one-click "Send to request".
- [I] Focus mode `Cmd/Ctrl+\`; `F6` area cycle already matches Splitter conventions.
- [I] Variants/"2-3 alternatives" and Compare together can beat Claude Design's missing version history.

**Motion.** Panel collapse 240 ms `ease-standard` (animate transform/clip, not layout width where possible); floating toolbar fades + rises 4 px over 120 ms, follows selection without lag; exit 90 ms.

**Avoid.** Floating panels that cover the work (Figma's reversal); toolbars that jump when selection changes size; reflowing the whole inspector on every selection.

---

## 10. Command palette

**Pattern.** One shortcut opens a centered palette that searches everything (navigation, actions on the current selection, creation), ranks by context and recency, shows each command's shortcut, and can host nested views.

**Seen in.**
- Raycast [D]: `Cmd+K` opens an Action Panel for the selected item; `Return` runs the primary action; shortcuts sit on the right of each row; sections include Favorites and Configure; destructive actions are red; `Esc` goes back, `Cmd+Esc` to root; sub-menus can host inline views; while searching, results are one flat list; favorites pin to the top and an alias ranks a command first; frecency can be reset; a loading bar sits under the search field; an empty view takes icon, title, description and actions and never shows while loading with an empty query; best practice: on a failed fetch show cached data plus a failure toast.
- Superhuman [D]: commands carry a default score before typing and a score of 0 hides them until typed; typo-tolerant; synonyms shown as "title (matching alias)"; every command has an icon; one shortcut works everywhere, restores prior focus and renders as a top layer; context boosts or hides commands; visual notes: centered, about five rows visible with the last cut off to hint at more.
- Linear [D]: `/` workspace search (ID or title, recents when empty, typo-free ID matching); letter + space scopes the menu (issues, projects, users, teams, labels, favorites, documents); `Cmd/Ctrl+F` is "find in view" as a temporary filter; two-key sequences like `O` then `I`. Menus in Mobbin show right-aligned keycaps including chorded "G then S" [M].
- Akiflow [D]: `Cmd/Ctrl+K` in-app; typing a title plus `Enter` captures to Inbox; token characters (`>` slot, `=` duration, `#` project, `<` deadline, `!` priority, `|` calendar, `@` guests) and natural-language dates; `Esc` cancels parsing. Sunsama [D]: `Cmd/Ctrl+K`, shows shortcuts, unavailable commands greyed **with a reason**, top-5 task matches, pasted link offers import. Arc: command bar lives in the address field [S].

**HQ surface.** Global `Cmd/Ctrl+K` (Search already exists in chrome).
- [I] Groups: Context actions (selection-aware), Go to (domains, projects, flows, components, references, wiki, settings), Create, Appearance (cycle, palette).
- [I] Scoped prefixes (`f` flows, `c` components, `r` references, `w` work, `s` social) after a space; recents on empty query.
- [I] Disabled commands stay visible with a reason ("Needs a selected card"), matching HQ's truthful-state ethos.
- [I] Palette never contains a command that starts a run or posts without an explicit confirm step; label such items "Opens request, no run started".
- [I] Capture tokens in Work/Social capture (`=30m`, `@tomorrow`) share a parser with calendar quick-entry (topic 17).

**Motion.** Open: fade + scale 0.96→1, 140 ms `ease-enter`; close 90 ms `ease-exit`. No animation on repeated up/down navigation or on result list updates (frequency rule, topic 14).

**Keyboard / a11y.** Combobox + listbox roles with `aria-activedescendant`, result count announced politely, focus returns to the invoker, `Esc` steps back one level.

**Avoid.** A palette and a separate "+" menu with overlapping unlabeled actions (flagged in an AI-UX pattern review [S]); hiding unavailable commands entirely; scores that reorder rows under the cursor while typing.

---

## 11. Rail, sidebar and tab chrome

**Pattern.** Navigation recedes: the secondary sidebar is a notch dimmer than content, borders are "felt not seen", tab/header chrome is consistent across views, and workspaces/contexts switch without losing place.

**Seen in.**
- Linear 2026 refresh [D]: sidebar "a few notches dimmer" so the content area wins; desktop tabs compact, rounded, smaller icons, some icon-only; icons redrawn and fewer (team color backgrounds removed); separators fewer with rounded ends and softer contrast; headers, navigation and view controls made consistent across projects, issues, reviews, documents; warmer, less saturated neutrals (too warm reads muddy). 2024 redesign [D]: theme generated from three variables (base color, accent color, contrast) in LCH; Inter Display for headings; focus on the "inverted L" of sidebar plus header.
- Arc [S]: sidebar holds tabs and bookmarks; Spaces are separate workspaces switched from the sidebar; split view for up to four tabs by dragging into the window; Peek (Shift-click) opens a popover over the current tab to keep place; Little Arc for links from other apps.
- Mobbin: narrow icon rails plus a secondary list panel recur in Productboard, Plane and Expensify, with workspace switch menus and rail icons for domains [M]; this validates HQ's rail + secondary pattern.

**HQ surface.** Domain rail, secondary sidebars, Design tab row.
- [I] Dim secondary panels one notch via `--hq-nav`; keep selected = filled; remove any remaining borders between panels in favor of surface steps.
- [I] Standardize header geometry: title, view switcher, filters, actions in the same positions in Design, Social, Work, Wiki.
- [I] Peek: `Space` on a card/reference opens a non-modal preview popover (Linear's Space-peek [D], Arc's Peek [S]) without leaving the board.
- [I] Split view for Compare and for reference-beside-board.
- [I] LCH-based derived roles (already: derived hover/pressed/skeleton roles) validate the "few inputs, derived roles" approach for the four palettes.

**Motion.** Domain switch uses the existing View Transition (90 ms out, 240 ms rise in); sidebar collapse 240 ms; peek 140 ms fade + 4 px rise.

**Keyboard / a11y.** Rail items have accessible names and tooltips; `Cmd/Ctrl+1..n` to domains (optional); collapsed grips remain focusable (already in spec).

**Avoid.** Stripes and heavy dividers (already removed); sidebars that out-contrast content; inconsistent action placement drifting per view (Linear's stated problem).

---

## 12. Settings pages

**Pattern.** A full page with a grouped left nav, a narrow content column, rows of label+helper on the left and a control on the right, deep-linkable categories, and a clear way back.

**Seen in.**
- Linear [D]: breadcrumb Settings › Account › Notifications; per-page URLs; Preferences sections General, Interface and theme, Desktop application, Automations; theme presets plus custom themes; a "Back to app" control.
- Raycast [D]: navigation bindings (Emacs/Vim) are a setting.
- Mobbin: folk uses grouped left nav (Account, Features, Organization) with Back at the top and rows with title and description left, action right, plus "Resources" cards; Base44 uses cards of label+description rows with select, toggle and button controls and an inline info callout; Expensify and Productboard pair a left nav with tables and detail drawers [M].
- Obsidian: "Restore default settings" on the graph panel [D].

**HQ surface.** Settings workspace (Data sources, Appearance, palette editor).
- [I] Row anatomy as above; destructive/irreversible rows separated and red-labeled.
- [I] In-page settings search (`Cmd/Ctrl+F`), palette deep links ("Settings: Palette"), and a one-shot highlight (`hq-flash`) on the landed row.
- [I] Per-row reset to default and a category-level "Restore defaults" (Obsidian).
- [I] Appearance has a live preview and keeps the "reported beside the editor" failed-write notice; contrast ratio shown next to custom colors (already specified).
- [I] Keep "configured" vs "checked" vs "reachable" as three separate status chips with words.

**Motion.** Category switch is a 90-160 ms crossfade, no slide; saved indicator fades 160 ms.

**Avoid.** Modal settings; "Apply" buttons for switches; one long scroll with no anchors; status communicated only by a colored dot.

---

## 13. Toasts and undo

**Pattern.** Undo is the primary safety net (not confirmation dialogs); toasts report outcomes, offer Undo, update in place for async work, and never hide errors.

**Seen in.**
- Raskin's "Never use a warning when you mean undo": warnings are clicked through; reversible actions should be undoable [S].
- Sonner / Emil Kowalski [D]: default 4 s, paused on hover and when the tab is hidden; implemented with CSS transitions (retargetable) rather than keyframes because rapid new toasts made keyframed ones jump; stack offset = gap × index with scale reduced by 0.05 per step (examples: -14 px at 0.95, -28 px at 0.9); hovering expands the stack; swipe-to-dismiss uses distance or a velocity threshold (0.11, found empirically) and applies friction against the dismiss direction; enter and leave share a direction so the swipe feels spatial; toast transform 400 ms `ease`.
- Raycast [D]: Toast styles Animated → Success/Failure on the **same** toast; primary/secondary actions with shortcuts appear on hover; HUD for actions that close the window; failure toast for expected errors.
- Sunsama [D]: `Cmd/Ctrl+Z` undo; per-action and undo-all on the plan review. Google Calendar [D]: `z` undo; deleted events live in trash for 30 days, except "this and following" deletions, which skip trash and cannot be restored. Mobbin: FigJam version history lists named versions with collapsed autosave groups [M].

**HQ surface.** Global toasts (exist), Work core Undo, Social inverse after expiry, Kanban/Calendar moves.
- [I] Toast anatomy: icon + one sentence + action (Undo) + optional detail; success auto-dismisses at 8 s (HQ rule), pausing for hover, focus, hidden tab; errors and unknown never expire (HQ rule).
- [I] Keep `Cmd/Ctrl+Z` working after the toast is gone; add a compact toolbar Undo (already planned for Social).
- [I] Update in place for async ("Saving…" → "Saved" / "Couldn't save" with Retry vs "Unknown, Check").
- [I] Coalesce repeats ("Moved 3 cards") instead of stacking.
- [I] Always include the truthful clause for planning moves: "Planning change only, no run started".

**Motion.** Enter 240 ms spring (existing `toast`), exit 160 ms accelerate; reduced motion: opacity only.

**Keyboard / a11y.** Live regions (failures assertive); F8 jumps to newest toast (existing); `Esc` dismisses focused toast; toast actions are real buttons.

**Avoid.** Confirmation dialogs for reversible moves; toasts that cover the object just changed; auto-dismissing errors; duplicate undo entries.

---

## 14. Empty, loading and error states

**Pattern.** Distinguish first-use, user-action (no results) and error empties; show progress while loading and "nothing here" only after loading ends; skeletons mimic real layout; failures keep the screen.

**Seen in.**
- Carbon empty states [D]: order = optional image, short positive title, body that explains the next step and why, one primary action, optional secondary link; three types (no data, user action incl. no results and completion, error management); left-aligned; empty state replaces the element it stands in for (an empty table loses headers); decorative image gets empty alt; no jokes in errors; starter content needs a fallback empty state.
- NN/g empty states [D]: three jobs (status, learning cue, direct path); a blank panel leaves users unsure if it is loading, broken or filtered; "No records" while still loading is especially harmful; show progress first, then the brief message.
- Carbon loading [D]: skeletons for initial loads and only a few seconds, for containers and data components, not for buttons, inputs, toasts, menus, dropdown items or modals; progress indicators beyond "a moment or two"; notifications for processes over a few minutes; progressive loading (structure first); announce busy states to screen readers.
- NN/g skeletons [D, via fetcher]: under about 1 s show neither; spinners for ~2-10 s on a single module; skeletons for full-page loads under ~10 s and should mimic layout; progress bars above 10 s with an estimate; shimmer acceptable but can distract.
- Raycast [D]: render immediately, show a loading bar, EmptyView with icon/title/description/actions; Mobbin: Linear's empty "Customers" screen shows an outlined illustration, one sentence, a primary and a secondary button, and an empty list can host an inline create row [M]; folk shows a compact inline "No webhooks" block [M].

**HQ surface.** `StateView` (empty, loading, error, offline, unavailable, unknown), `Skeleton`, Requests/Runs, References, Wiki, calendars.
- [I] Thresholds: nothing for first ~300 ms (HQ's local data usually resolves instantly), shaped skeleton after, a status line "Loading cards…" with `aria-busy`, progress + cancel after ~10 s.
- [I] Empty-state variants per domain with exactly one primary action; "no results" shows the active filters and a Clear.
- [I] `unknown` stays a distinct state ("Check", not "Retry"), as HQ already specifies.
- [I] Calendar skeleton = grid lines with ghost blocks; board skeleton = column headers with 2-3 ghost cards; shimmer stops under reduced motion.

**Motion.** Skeleton → content crossfade 160 ms; no layout shift (reserve heights); inline errors rise 4 px, 160 ms.

**Avoid.** Full-screen error replacing loaded content; spinners for sub-second waits; skeletons that never resolve; empty states with several competing buttons.

---

## 15. Micro-interactions and motion system

**Pattern.** Motion explains change, scales with frequency of use, and degrades to opacity changes.

**Evidence.**
- Emil Kowalski [D]: keep UI animation under ~300 ms (180 ms dropdown feels snappier than 400 ms); ease-out for enter/exit; built-in CSS curves are usually too weak; button press scale ~0.97; never animate from `scale(0)` (start ≥0.9); origin-aware popovers; ~2 px blur can mask a rough crossfade; **never animate keyboard-initiated actions** and drop animation for things seen tens to hundreds of times a day (example: Raycast's absence of an open animation); first tooltip delayed, later ones instant; prefer transitions over keyframes for interruptibility.
- Motion library [D]: spring `bounce` default 0.25 (range -1..1); `visualDuration` springs inherit velocity when interrupted, `duration` springs do not; layout animation uses transforms (not width/height), needs counter-scaled children, `layout="position"` for aspect-ratio-changing content, `scrollbar-gutter: stable` to stop scrollbar-triggered animation; layout animation is blocked during horizontal window resize; examples use 0.3 s transitions and `visualDuration 0.4, bounce 0.2`.
- Atlassian PDND [D]: deliberately avoids animation ("snappy") yet animates the eligible drop target background over 350 ms and flashes the moved item for 700 ms after a drop (summ.). react-beautiful-dnd [D] takes the opposite, physical stance: siblings animate out of the way, nothing snaps.
- WCAG 2.3.3 (AAA) [D]: interaction-triggered motion animation must be disableable unless essential; opacity/color changes that do not alter perceived size, shape or position are outside the definition; techniques: CSS `prefers-reduced-motion`, the same query in script, or a user setting. View Transitions [D]: `startViewTransition()`, `::view-transition-*` tree, transition types; a vendor critique notes they are not interruptible, block pointer events and run one at a time.
- Material 3 [S/R]: emphasized-decelerate `cubic-bezier(0.05, 0.7, 0.1, 1)` and emphasized-accelerate `cubic-bezier(0.3, 0, 0.8, 0.15)` agree across secondary sources; the "emphasized" and standard curves differ between sources; duration tokens run 50 ms to 1000 ms. HQ's `ease-enter` already equals the decelerate curve above.
- Figma [D] lets each prototype interaction set animation, easing and duration (ms); product-level durations for Figma/Linear/Arc are not published.

**Recommended HQ choreography (inference, builds on existing tokens).**

| Surface | Enter | Exit | Notes |
| --- | --- | --- | --- |
| Hover, press, color | 60-90 ms | same | Press scale 0.97 |
| Menus, popovers, tooltips | 140-160 ms `ease-enter`, scale 0.96 from trigger origin | 90-120 ms `ease-exit` | First tooltip delayed, rest instant |
| Command palette | 140 ms | 90 ms | No per-row animation |
| Panels (sidebar, inspector) | 240 ms `ease-standard` | 160 ms | Prefer transform/clip |
| Toasts | 240 ms spring | 160 ms | Existing |
| Card/list reorder (FLIP) | 160-240 ms | n/a | Existing `useListMotion` |
| Drag lift / drop settle | 90 ms / 160 ms spring (bounce ≤0.2) | n/a | Flash 600-700 ms `hq-flash` |
| Camera moves | 240-400 ms `ease-standard`, interruptible | n/a | Flow steps 400-500 ms |
| Page/domain switch | 240 ms rise | 90 ms | Existing View Transition |

**Rules.**
- Springs only for gesture-driven, interruptible or "pop" motion; ease curves for one-shot enter/exit. Bounce ≤0.2 in a productivity app.
- Exits ≈ 40-60% of enter duration.
- Stagger lists only up to ~8 items and ≤~200 ms total (existing 28 ms step).
- Do not animate keyboard-repeat actions (list nav, palette results, calendar day stepping beyond a short crossfade), data loading, or preserved content.
- Reduced motion: replace transforms with opacity crossfade or instant swap; keep color flashes (they are outside WCAG's definition) but avoid scale/translate.
- Never animate width/height on large surfaces; animate transform or use FLIP.

**Avoid.** Keyframes that restart on retrigger; layout animation of scrollers without `layoutScroll`-equivalent handling; View Transitions for drag interactions; decorative idle animation.

---

## 16. Kanban boards (drag physics, drop indicators, collapse, WIP)

**Pattern.** Cards drag by their body (handle only if they contain interactive controls), the original dims, a line shows the drop position, destinations tint, auto-scroll works at edges, Esc cancels, and every drag has a non-drag alternative.

**Seen in.**
- Atlassian PDND guidelines [D]: always-visible handles for primary-action items; handle on hover/focus for secondary-action items with the grab cursor delayed 800 ms; cards and columns need no handle; if an item has buttons or dropdowns only the handle drags; handle targets ≥24×24 px. Summarized: original stays and dims to 0.4, previews capped at 280×280 px and offset 16×8 px (cards: no offset), a 2 px selected-border line with an 8 px terminal in the gap, eligible containers tint over 350 ms, blocked/destructive states look different, optimistic update plus a 700 ms flash on the moved item; keyboard guidance **advises against arrow-key drag** and recommends a "More" menu with move outcomes, announced via a live region with focus returned to the trigger.
- react-beautiful-dnd [D]: physical feel; impact is based on the dragged item's center of gravity, not the grab point; rejects shadows and lines because they force snapping; full keyboard support and customizable screen-reader messages.
- dnd-kit [D]: pointer activation constraints (examples: 5 px distance, 200 ms delay); keyboard sensor on by default: `Space`/`Enter` starts, `Esc` cancels, `Space`/`Enter` ends; arrow keys move 10 px (50 with Shift) unless a sortable strategy is supplied.
- Linear [D]: manual order is the board default; dropping into another group applies that group's property; mouse drops stay put, `S`/menu moves go to the top of the column; `Shift+wheel` or dragging empty space scrolls horizontally; column menu **Hide**, hidden columns gather in a last column that still accepts drops; "Show empty groups"; "+" in a column header creates in that column; the count toggles between issue count and estimate total; sub-grouping makes swimlane rows with sticky headers, collapse with `T`; `X`/`Shift+X` select, `Alt+Shift+Up/Down` to top/bottom, `Space` peeks; cards omit descriptions.
- Notion [D]: hide a group from its menu (listed in group settings, droppable), grey count beside the heading (changeable calculation), sub-groups, card size S/M/L, card preview and property visibility/reorder.
- Jira [S]: column constraints; header turns red when over the maximum and yellow when under the minimum; constraints do not alter which issues display. Trello's List Limits Power-Up turns the list yellow when exceeded; enforcement is described inconsistently [S].
- Mobbin [M]: folk column headers carry a count dropdown plus add and more menus; Productboard shows collapsible swimlane rows and board controls; incident.io pairs a Display popover (List/Board toggle, property checkboxes) with severity chips; Plane lists group headers with counts and a per-group "+ New work item" row.

**HQ surface.** Work status board (and Social planner lists).
- [I] Whole card drags with a 5 px activation distance; interactive children never start a drag. Keyboard: `Space` opens a "Move to…" menu (status, top/bottom, other board), `Alt+Shift+↑/↓`, plus optional dnd-kit-style pickup for power users with live-region narration.
- [I] Lift: original dims to ~0.5; preview carries a raised shadow; cursor `grabbing`. Indicator: 2 px accent line with a round terminal in the gap; target column tint 240-350 ms.
- [I] Siblings gap-open with a short FLIP (≤160 ms) or none; choose one school and apply everywhere, since PDND (no sibling motion) and rbd (physical) conflict.
- [I] Auto-scroll both axes at edges (reuse the 200 ms delay / 8 px zone idea from tldraw).
- [I] Column header: title, count (click toggles count/estimate), "+", menu (Hide, Collapse). Collapsed column becomes a slim rail with rotated title and count that still accepts drops; hidden columns gather in a trailing "Hidden" column.
- [I] WIP: soft limit with `n/limit`, amber header tint plus the words "Over limit" and a shape; never block a move, and never color alone.
- [I] After drop: `hq-flash` on the card, toast "Moved to In progress · Planning change only, no run started" with Undo.

**Motion.** Lift 90 ms; sibling gap 160 ms; settle 160 ms; flash 600-700 ms. Reduced motion: no sibling or lift motion, keep the line indicator and flash (color).

**Avoid.** Mouse-only drag; accidental drags with no activation distance; indicators that vanish between targets (use sticky hitboxes); drag previews larger than ~280 px; color-only WIP.

---

## 17. Calendar scheduling

### 17.1 Create, move, resize

**Seen in.**
- Fantastical [D]: double-click a day or time slot, or drag across the grid to set start and end; dragging snaps to 15 minutes and holding `Shift` disables the snap; `Option`-drag duplicates; in week view `Option`-drag makes a timed event across several days; `Cmd+Option`-drag creates over an existing event; holding `Option` while changing a start time leaves the end alone; keyboard: `Ctrl+Cmd+↑/↓` moves the selected item 15 min, `Ctrl+Cmd+←/→` one day, `Ctrl+Shift+↑/↓` moves the end 15 min.
- Notion Calendar [D]: pick a time slot, then fill details; drag across days for a multi-day timed event; a title containing "birthday" becomes an all-day yearly event; `Delete` removes; Shift-click multi-select for bulk drag; `?` lists shortcuts (the key list is in-app). `C` quick event and `F` find-time come from marketing copy [S].
- Sunsama [D]: drag a task onto the calendar or press `X`/"Pin to calendar" on a dotted projected block; the session length equals remaining planned time, defaulting to 30 minutes; drag or edge-drag moves/resizes with 5-minute snap; completing early trims the session; `Cmd/Ctrl+Z` undo, `Cmd/Ctrl+X` removes from calendar.
- Akiflow [D]: `Option/Alt`-drag creates a slot; "Edit duration" `Cmd/Ctrl+=`; Shift-click edits all instances; overlapping tasks bundle into one slot; "Replan undone tasks".
- FullCalendar [D]: `slotDuration` 30 min, `snapDuration` equals slot duration, `eventMinHeight` 15 and `eventShortHeight` 30 (units not stated, likely px), `slotEventOverlap` true ("at most half of each event is obscured"), `eventDragMinDistance` 5 px; options for a placeholder while selecting (`selectMirror`), auto-scroll during drag, resizing from start, drag-revert duration, long-press for touch.
- Google Calendar [D]: `c` create, `e` details, `Backspace/Delete` delete, `z` undo, `j`/`n` next, `t` today, `g` go to date, `1-5`/`d w m x a` views, `?` help; shortcuts must be enabled in settings.
- Mobbin [M]: Mindtrip's week shows an "all-day" lane on top, colored event blocks with leading icons, a red now-line with a marker in the gutter; Klaviyo shows today as a filled circle, a blue outline on the selected event and small status icons; HoneyBook draws tentative items in the all-day lane with a hatch pattern and a left legend of calendars; Toggl shows daily totals in day headers, a now-line with a dot across the day, a collapsible right panel and a Calendar/List/Timesheet switch; Basecamp's create dialog pairs start → end date-time fields with an All day toggle and chips for Link, Repeat, Notes.

**HQ surface.** Social editorial calendar and Work planning calendar (Month/Week/Day/Agenda); HQ spec: 30-minute default, 15-minute snap, commit on drop, resize in Week and Day, one atomic save, Undo, no execution.
- [I] Drag-create shows a ghost block with a live label ("10:00–10:30 · 30 min"); release opens inline title edit; `Esc` cancels.
- [I] Drag-move keeps the original dimmed and the ghost at the snapped slot; edges reveal 8 px+ resize hit zones on hover/selection; `Shift` bypasses snap; auto-scroll near grid edges.
- [I] All-day lane is a drop target with a clear highlight; moving between lane and grid converts type and says so in the toast.
- [I] Draft/tentative = hatch or dashed outline plus the word "Planned" (never color alone); published/real = solid, matching HQ's status shape+word rule.
- [I] Minimum visible heights from FullCalendar (15 / 30) with HQ's title-first density rules; tiny events show the title only.
- [I] Now-line with a leading dot; clicking Today scrolls to it.
- [I] Keyboard: focus an event, `Alt+↑/↓` or `Ctrl+Cmd`-style ±15 min, `Alt+←/→` ±1 day, `Shift+↑/↓` resize end, `Enter` edit, `Delete` remove, `Cmd/Ctrl+Z` undo; the same actions in a context menu and a "Set time…" popover with inputs (non-drag alternative).

### 17.2 Overlap layout

- [S] Common open-source approach: sort by start, group overlapping events into clusters, assign each event to the first column whose last event has ended, width = 1/columns, then expand the rightmost events into free space. A third-party report says Google Calendar staggers overlaps rather than always slicing into equal columns [S].
- [I] HQ: clustered column packing with expansion; hover or focus brings an event to the front; Month view uses "+N more" with a popover list; never hide overlaps silently, and flag conflicts with the word "Overlaps" in the event tooltip.

### 17.3 Recurrence editing ("this / following / all")

- Google [D]: after editing a repeating event, Save asks which events to update: "This event" changes only that occurrence; "This and following events" changes it and later ones, and past events are not updated; "All events" changes the whole series. "This and following" is **absent** (not greyed) on the first occurrence. Deleting follows the same three choices; "this and following" deletions skip trash and cannot be restored; repeats are capped at 730 occurrences; the repeat dropdown defaults to "Does not repeat".
- Notion Calendar [D]: individual occurrences or all future events can be edited (documented for Outlook recurrences). Akiflow: Shift-click edits all instances [D]. Mobbin/local library: Finch's repeat sheet offers "Does not repeat", Ends (Never / On a date), then presets computed from the selected date (every day, every weekday, "every week on Sat", "every month on the 23rd") and Custom… [local library].
- [I] HQ (if recurring Social/Work items appear): the same three choices with consequence copy ("Past posts aren't changed"), preset names derived from the selected date, "following" omitted on the first instance, destructive "following/all" requires Undo-able soft delete, and an unknown result never auto-retries.

### 17.4 Time zones

- Google [D]: a primary time zone plus optional secondary and tertiary columns on the left of the grid; per-calendar and per-event zones; "separate start and end time zones" for flights; stored in UTC, shown in the viewer's zone; DST warnings for far dates; separate world-clock list.
- HQ spec: stored `{HH:mm, duration, IANA tz}`, 12-hour display, DST validation of start and final minute.
- [I] Show a zone chip only when an item's zone differs from the viewer's; offer a secondary-zone gutter in Week/Day; for skipped/repeated hours show an explicit message ("This time doesn't exist on that date because clocks move forward") and snap suggestion rather than silently shifting.

### 17.5 Natural-language entry

- Fantastical [D]: type the event as you'd say it ("Soccer practice every Tuesday with John at 6pm"); a live preview appears while typing and can be dragged to change day/time, with parsed details updating; `/` + prefix targets a calendar; "with" adds invitees; "at" adds location; quotes protect title text; an event/task toggle; templates from existing events. Akiflow tokens and Sunsama `~` estimates and `@` dates follow the same idea [D].
- [I] HQ quick-add chip in calendar toolbar and capture dialogs: parse date/time/duration/channel into highlighted tokens with a preview block on the grid; always editable; labeled "Planning only, nothing will be posted".

**Motion.** Created block scales in from 0.96 over 120 ms; drop settle 160 ms spring; day/week change crossfades 90 ms (no slide); now-line steps each minute without animation.

**Keyboard / a11y.** Grid with row/column semantics; each event a button with a full spoken label ("Spring launch post, Tuesday 10:00 to 10:30, planned"); every drag outcome announced ("Moved to Wednesday 11:00–11:30. Undo available"); focus returns to the moved event.

**Avoid.** Confirm-on-drop modals; clipped zero-height titles on short events; snapping that fights the pointer (use a hysteresis); series-wide edits by default; silent overlaps; color-only status.

---

## 18. Planner, time-blocking and daily planning rituals

**Seen in.**
- Sunsama [D]: `P` starts planning; the current flow is an assisted "Autoplan" (beta): braindump → plan my day (2-4 min, can leave and come back; nav shows Ready) → Review Plan (actions grouped by day, tasks that did not fit land in a "judgement calls" queue: keep, move to today and make room or work overtime, discard; undo per action, undo all, re-plan) → daily plan screen with optional share → Get started; planning within 2 hours of shutdown prompts "out of time". Shutdown (`O`): Today in review (totals), edit drafted highlights plus a reflection, "Shutdown completed!"; unfinished tasks roll over untouched; a reminder at shutdown time (default 5 PM, snooze 30 min). A per-day workload counter turns yellow near a threshold and red when planned time exceeds it; parallel tasks count once at the longest duration. Planned time via `~`, `W` or the clock; actual via `E` or the Space timer. Today view (`T`) shows tasks, events and a weekly-objectives column with a calendar side panel; the Backlog has buckets (next week or two, month, quarter, year, Someday, Never); a palette (`Cmd/Ctrl+K`) with shortcuts and disabled-with-reason commands.
- Akiflow [D]: four rituals (Daily Planning, Daily Shutdown, Weekly Planning, Weekly Shutdown). Daily Planning = recap yesterday → check Inbox/This Week/Month → pick today's focus and defer non-urgent → add a shutdown reminder; an unfinished shutdown becomes step 1 of the next planning; weekly planning ends by creating slots and time-blocking everything. Slots are containers with date, time, duration, project color; the calendar shows a task countdown and completion bar; locking a slot exports one calendar event. Today lists tasks planned today with overdue on top (a task becomes overdue one hour after its end time); live activity cards show current item with a progress bar; a "Week" button shows a count.
- Things 3 [D]: no formal ritual; Today is a curated filter, "This Evening" a separate bottom section, Upcoming lists the next seven days separately to avoid overloading a day, future items "hibernate" until their start date, Anytime and Someday are visually de-emphasized, calendar events appear at the top of Today, Quick Entry `Ctrl+Space`, the When picker `Cmd+S` with `Cmd+T/E/R/O` for Today/Evening/Anytime/Someday; deliberately no time boxes. Dragging the Magic Plus button to a spot in a list creates an item at that exact position [S, MacStories]; the reviewer called it delightful.
- Local library: Finch's "Adjusting day boundary" flow shows a "Waking hours" sheet with live helper text ("New day will start at 4:00am, 2 hours before your wake-up time"), a useful model for defining when "today" rolls over [local library].

**Why it works.** Rituals are short, ordered, skippable and end with a clear completion; capacity feedback appears where decisions are made (the day column), not in a report.

**HQ surface.** Work Glance, Work planning calendar, Social Planner/workbench.
- [I] Optional "Plan the day" flow: Review overdue → pick from backlog/this week → timebox → capacity check → done; each step skippable, ≤5 minutes, ends with a summary; a matching "Wrap up" that rolls unfinished items without edits.
- [I] Day capacity counter in Day/Week headers with word + shape at thresholds (amber "Nearly full", red "Over by 45 min").
- [I] "Doesn't fit" queue instead of silent overflow; each item offers Keep, Move, Discard with Undo.
- [I] Glance structure borrowed from Things: Today (curated), Evening/Later today, Next 7 days, Someday de-emphasized.
- [I] Planning day boundary setting (e.g., rollover at 04:00) with live helper text.
- [I] All planner actions carry "planning only; nothing is posted or run".

**Motion.** Ritual steps cross-fade 160 ms; capacity bar eases 240 ms; moved items `hq-flash`; no confetti or decorative celebration.

**Avoid.** Mandatory multi-screen rituals; guilt copy; auto-rescheduling without a review step; time boxes for items with no estimate (default 30 min as HQ specifies, visibly marked as default).

---

## 19. Claude Design specifics worth borrowing (summary)

Facts [D]: launched Apr 17, 2026 as an Anthropic Labs research preview; since September 2026 Design works inside any Claude conversation and the Artifacts tab, and the standalone site closes Dec 14, 2026. It "pairs a conversation with a canvas"; the editor has a top bar, canvas and properties panel; designs are artboards with nestable layers; refinement is conversation, inline comments on specific elements, direct edits (layout controls to drag/resize/align, color and font pickers with contrast feedback) and Claude-made sliders; outputs include prototypes (interactive and "clickable"), wireframes, mockups, decks, one-pagers, landing pages, social assets and code-powered prototypes; export is .zip, PDF, PPTX, Google Slides or standalone HTML, with send-to connectors and a Claude Code handoff bundle; sharing is private by default with view/comment/edit; design systems are built from a codebase or files, can be locked by admins and are checked against the output; keyboard model as in topics 1-2 and 9; undo `Cmd/Ctrl+Z`; no version history or compare yet.

Borrow [I]: contrast readout in color pickers; element-pinned comments with visible delivery state; a keyboard enter/exit-level model; properties panel that yields to a floating toolbar; asking for 2-3 variants as a first-class action; a handoff bundle (HQ Requests) that carries intent; sliders generated from component props in the interactive workbench.

---

## 20. Local reference library and Mobbin: what was found

- **Local library:** 144 app folders and 170 flow records, all iOS and almost all health/fitness (AllTrails, Balance, Calm, Clue, Fabulous, Finch, Fitbit, Peloton, Runna, Strava and similar). Flow names include scheduling and routine topics ("Setting a repeat schedule", "Switching to day view", "Adjusting day boundary", "Adding routines & habits", "Completing a routine"). I viewed two Finch screens only; the rest was a name-level scan. Transferable: date-derived recurrence presets, explaining the day boundary with live helper text, bottom-sheet pickers with checkmark rows. Not transferable: touch-first layouts, gamified streak UI. No desktop canvas, kanban, compare or motion evidence (flows are static screenshots).
- **Mobbin:** available and used read-only (web platform, six calls, small limits). Useful for calendars (all-day lane, now-line, tentative hatch, event dialogs), kanban/board chrome, settings row anatomy, Linear's keycap menus and empty states, and FigJam/Figma chrome. Weak for command palettes and motion (static screens).

---

## 21. Cross-cutting anti-patterns for HQ

1. Color as the only signal (selection, WIP, diff, status, graph groups). Pair with word and shape.
2. Drag as the only path. Provide menus, shortcuts and a "Set time…"/"Move to…" alternative.
3. Modal confirmations for reversible moves instead of Undo.
4. Animating high-frequency keyboard paths; animating preserved content.
5. Silent failure or silent success on unknown outcomes; auto-retry after an uncertain result.
6. Camera/layout animations that cannot be interrupted.
7. Inconsistent action placement per view (Linear's stated problem), and stripes/heavy borders creeping back.
8. Keyframes where transitions or WAAPI retargeting is needed (toasts, drag settle).
9. Sub-second spinners/skeletons; skeletons that mismatch the final layout.
10. Hidden affordances with no discoverability (shortcut-only features not in palette and tooltips).

## 22. Gaps and confidence

- Miro (help center 403) and Arc (help center 403): details are search-snippet level [S].
- Figma MCP (needs authorization) was not used; Figma facts come from help pages. UI3 specifics from search [S].
- Material 3 token pages are script-rendered; easing/duration values are from conflicting secondary sources.
- Not documented by the vendors: Linear toasts/undo and drop-indicator visuals; Notion column collapse and toasts; Akiflow default duration, snap and resize numbers; Figma/Linear/Arc product-level animation durations (would require observing the running apps).
- Jira and Trello WIP behavior is from search summaries; PDND numbers marked "(summ.)" came from the fetcher's summary of the page tail and need a direct read before they become spec values.
- Moodboard products (Milanote, Are.na, Pinterest) and Whimsical/Overflow-style flow maps were not researched in depth.
- Claude Design: the pages do not describe how sliders are generated, and plan availability is inconsistent across Anthropic pages.
- Tag **[I]** items are recommendations, not facts about the source products, and none has been user-tested in HQ.

## Source list

- Claude Design: https://www.anthropic.com/news/claude-design-anthropic-labs, https://claude.com/resources/articles/claude-design-stays-on-brand-for-daily-work, https://claude.com/product/design, https://support.claude.com/en/articles/14604416-get-started-with-claude-design, https://support.claude.com/en/articles/14604397-set-up-your-design-system-in-claude-design, https://support.claude.com/en/articles/17440474-move-from-standalone-claude-design-to-claude, https://support.claude.com/en/articles/14604406-claude-design-admin-guide-for-team-and-enterprise-plans
- Figma: https://help.figma.com/hc/en-us/articles/360039823894, https://help.figma.com/hc/en-us/articles/4411431245335-View-prototype-connections, https://help.figma.com/hc/en-us/articles/1500004414542, https://help.figma.com/hc/en-us/articles/360040314193, https://help.figma.com/hc/en-us/articles/41414918021271-Hide-or-minimize-the-UI, https://help.figma.com/hc/en-us/articles/360040328653-Use-Figma-products-with-a-keyboard, https://help.figma.com/hc/en-us/articles/5579474826519, https://www.figma.com/blog/our-approach-to-designing-ui3/, https://help.figma.com/hc/en-us/articles/5693123873687 (review branch changes)
- tldraw: https://tldraw.dev/sdk-features/camera, /sdk-features/bindings, /sdk-features/selection, /sdk-features/snapping, /sdk-features/edge-scrolling, /examples/arrow-binding-options, /examples/camera-options, /releases/v4.4.0, /reference/tldraw/ArrowShapeOptions
- Miro: https://help.miro.com/hc/en-us/articles/360017731033-Shortcuts-and-hotkeys, https://help.miro.com/hc/en-us/articles/360017730733-Connection-lines, https://developers.miro.com/docs/connector_intro
- Linear: https://linear.app/now/how-we-redesigned-the-linear-ui, https://linear.app/changelog/2026-03-12-ui-refresh, https://linear.app/now/behind-the-latest-design-refresh, https://linear.app/docs/search, /docs/board-layout, /docs/display-options, /docs/account-preferences
- Raycast and palette: https://manual.raycast.com/action-panel, https://manual.raycast.com/navigation, https://developers.raycast.com/api-reference/feedback/toast, https://developers.raycast.com/api-reference/feedback/hud, https://blog.superhuman.com/how-to-build-a-remarkable-command-palette/
- Calendars and planners: https://support.google.com/calendar/answer/37115, https://support.google.com/calendar/answer/37064, https://support.google.com/calendar/answer/37034, https://www.notion.com/help/notion-calendar-keyboard-shortcuts, https://flexibits.com/fantastical/help/adding-events-and-tasks, https://flexibits.com/fantastical/help/keyboard-shortcuts, https://fullcalendar.io/docs/snapDuration (and sibling option pages), https://help.sunsama.com/docs/usage-guides/daily-planning, https://help.sunsama.com/docs/usage-guides/timeboxing, https://product.akiflow.com/help/articles/3089241-time-slots, https://product.akiflow.com/help/articles/0805246-rituals, https://culturedcode.com/things/support/
- DnD and boards: https://atlassian.design/components/pragmatic-drag-and-drop/design-guidelines, https://github.com/atlassian/react-beautiful-dnd/blob/master/docs/about/design-principles.md, https://dndkit.com/extend/sensors/keyboard-sensor, https://www.notion.com/help/boards
- Components, graph, states: https://storybook.js.org/docs/essentials/controls, https://obsidian.md/help/plugins/graph, https://carbondesignsystem.com/patterns/empty-states-pattern/, https://carbondesignsystem.com/patterns/loading-pattern/, https://www.nngroup.com/articles/empty-state-interface-design/, https://www.nngroup.com/articles/skeleton-screens/
- Motion and feedback: https://emilkowal.ski/ui/building-a-toast-component, https://emilkowal.ski/ui/you-dont-need-animations, https://emilkowal.ski/ui/7-practical-animation-tips, https://motion.dev/docs/spring, https://motion.dev/docs/react-layout-animations, https://www.w3.org/WAI/WCAG22/Understanding/animation-from-interactions.html, https://developer.mozilla.org/en-US/docs/Web/API/View_Transition_API, https://alistapart.com/article/neveruseawarning, https://github.blog/news-insights/the-library/behold-image-view-modes/
