# D3 Design board and flows build spec (after round 1)

Artifact Type: work-note
Artifact ID: note.hq-overhaul-r1-d3-build-spec
Purpose: Implementation-ready refinement spec for the Design builder (layer C), from the round 1 recommendation: Drafting Table as the base, with eleven Threadline merges.
Governing artifact: spec.hq-ui-modernization
Owner: lane OV-F3 (flow review); consumer: Design builder (layer C)
Authority effect: none

Reasons for each choice are in [the round 1 critique](r1-d3-board-flows.md). Where an owner decision is still open, this spec builds the recommended default and says so (tag **OWNER**, listed at the end).

## 1. Scope and ground rules

**You work in** `modules/design/**` only. **Do not edit** `modules/design/app/compose/bridged-*.ts` or `modules/design/app/storage/**`. Do not edit `packages/hq-ui/**`, `apps/**` or another module.

**You are already building:** a labelled, session-only Design sample workspace; the board structure on today's tokens; the Flows, Compare and Components sub-views; and the review loop, all following the interim Drafting Table structure. This spec **refines that work**; it does not restart it. Where your build already meets a behaviour here, keep it. Class and function names below are suggestions. The behaviours are the requirement.

**Hard rules**

- No service, protocol or storage-schema change. The flow schema stays `hq.design.flow/v1`. The arrangement stays `hq.design.canvas-arrangement/v1`, and its codec is untouched.
- You **may** add pure operations beside the existing ones: in `flows/src/editor.ts` (for example `removeHotspot`, `relabelHotspot`, `setHotspotRect`, `reorderScreens`) and as new `ArrangementEdit` kinds in `canvas/src/controller.ts` (`batch`, `replace-ref`, `move-to-index`). Each needs focused tests. None may change what is persisted beyond the existing fields.
- Captured content is invariant. Every capture renders through `PreservedContent` / `[data-hq-content]`. Nothing may apply `filter`, `opacity`, `mix-blend-mode`, a transition, an animation, a scale for effect, or a translucent tint overlay to it. Chrome over a capture is **line-only**: outlines, plus number or letter chips at a corner. The world layer may pan and zoom. A card *wrapper* may translate (enter, drag lift) but never changes opacity.
- `style-src 'self'`: no `style` attributes in markup and no injected `<style>`. Geometry goes through CSSOM (React's `style` prop, `element.style.setProperty`) as today.
- Navigation, selection, focus mode and opening a request form never send, post or start work. Requests and Runs keep their confirmation and "nothing was sent" wording.
- Items smaller than 72 × 56 **screen** pixels show no text (D3 brief).
- Unavailable tools stay visible and say why. Unbuilt tools are not shown at all.

**Kit.** Use these from layer B1 once B1 is merged into your base: SegmentedControl (view and tool switches), Chip (flow chips, roles, rights), Tooltip (every icon button, with its key), Popover (connect, retarget, version menu, zoom menu), Sheet (inspector and props at narrow widths), fields (inspector numbers and text), choice (transition, scheme), presence Dialog and Menu (context menu, lightbox), and `useRegisterCommands` (register every board, flow and compare command with the shell palette). If B1 is not in your base yet, keep the controls you have and mark each call site `TODO(B1)`. Do not write new module-local copies of these components.

**Tokens.** Add nothing to `hq-tokens.*`. Module-local custom properties (`--hqd-*`) declared in Design CSS are fine, derived from existing roles with `color-mix()`. The one fixed hue is the measure guide (section 4.4). Durations and easings use the existing `--hq-duration-*` and `--hq-ease-*` only. Where B1 adds `--hq-ease-spring-soft`, write `var(--hq-ease-spring-soft, var(--hq-ease-standard))`. No raw durations in CSS, because a raw value bypasses the reduced-motion collapse.

**Status tags**

| Tag | Meaning |
| --- | --- |
| **NOW** | Inside your cone and today's stores. Build it. |
| **NOW·2** | Same, but after every NOW item is done and green. |
| **GATED** | Build only if the stated technical check passes, otherwise build the stated fallback. |
| **OWNER** | Build the stated default; an owner decision may change it. |
| **EXCLUDED** | Needs a new store, capability, token, schema or another layer. Do not build. Listed in section 20. |

## 2. Page frame and board chrome

### 2.1 Board focus layout — NOW · OWNER (D5)

The Design sidebar and the right-hand inspector belong to `modules/design/ui/src/view/DesignChrome.tsx`, so this is in your cone.

- **One inspector.** Add a section inspector slot to Design chrome, for example a portal target that a section fills through a hook. When the Canvas, Flows, Compare, Components or References section fills it, the Design inspector shows that content. When nothing fills it, keep today's facts, but move the static keyboard list into the `?` sheet (section 16). Delete the second, docked canvas inspector (baseline J3).
- **Sidebar on the board.** On entering Review › Canvas, collapse the Design sidebar unless the user has expanded it on Canvas during this session. This is an in-memory override only: do not change the shape of the stored panel layout. `Ctrl \` and `Ctrl Shift \` keep their current meaning.
- **Layers** lives in the Design sidebar under the Review section list (Opus), so the existing sidebar toggle shows and hides it. When Design runs hosted (`useModuleNavHost()` is on) and the shell owns the sidebar, Layers becomes a floating panel inside the board instead (section 2.5).
- Do not move the Review section list into the tab row or fold the project scope there. That is EXCLUDED until layer B2's hosted navigation lands.

Result at 1440 × 900 with the sidebar collapsed: the board is about 1,060 × 770 px.

### 2.2 Board toolbar row — NOW

This replaces the current `canvas/src/view/Toolbar.tsx` row. It is 40px tall, inside the section, with 28px icon buttons and an 8px control radius. Every icon button has a Tooltip with its label and key. Order, left to right:

1. **Sample chip** (sample workspace only): "Sample · session only". It is a Chip with an info Popover: "Edits stay in this window and are discarded when HQ closes. Nothing is saved to your projects."
2. **Tools**, a SegmentedControl of icon buttons: Select `V`, Hand `H`, Artboard `F`, Connect `C`. The selected tool is filled.
3. **Add ▾** (`A`): a Popover with search, tabs for Screens (project versions), References and Components, multi-select, and an Add button with the count ("Add 3"). See section 5.
4. **Flow chips:** one Chip per flow with at least one placed screen on this board (section 6.4). At most 3 visible, then "+N ▾".
5. Spacer.
6. **Save indicator**: the kit SaveIndicator, the same as today.
7. **Undo** and **Redo**, disabled when not available (`undoAvailable`, `redoAvailable` and the board log in section 8).
8. **Play ▾** (`P`): plays the selected screen's flow from that screen. With nothing selected it plays the first flow chip's flow from its start. When neither applies it is disabled, with the reason "Select a screen that is in a flow".
9. **Shortcuts** (`?`).

Read-only canvases keep today's "This canvas is read-only" reason on every disabled control.

### 2.3 Zoom cluster and minimap — NOW

The zoom cluster floats bottom-right, 12px inset, on `--hq-surface-raised` with the raised shadow and an 8px radius. It holds: − · `42% ▾` · + · Fit all · Fit selection · Minimap toggle.

- **The zoom menu** (Popover) offers 25%, 50%, 100%, 200%, Fit all (`Shift 1`), Fit selection (`Shift 2`) and 100% (`Shift 0`), each showing its key.
- **The minimap** is 208 × 132, above the cluster. It draws artboards as outlines, items as neutral rectangles and the selection in the accent. It draws no threads (they would disagree with the routing).
  - Drag the viewport frame to pan. Click elsewhere to centre there with the camera ease.
  - It is hidden by default when the board is narrower than 1,100px. `Shift M` toggles it for this session.

### 2.4 Inspector content — NOW

| Selection | Sections, in order |
| --- | --- |
| Nothing | **Board**: item, artboard and flow counts. Flows on this board, each with its problem count and Focus. **Next steps** (sample only): "Play Checkout", "Compare Payment v1 and v2", "Fix 1 broken link". **Grid**: size and snap, as today. |
| One screen | **Header**: title, a provenance chip ("Static capture") and a version chip. **Position and size**: X Y W H and "Reset to 1280 × 800". **Version**: the pinned version (picker read-only) and, when newer exists, "v3 is newer. This card stays on v2 until you re-pin it." with **Re-pin to v3** (D7) and **Compare v2 and v3**. **In flows**: per flow, "step n of m", links out with destinations, Play from here, Focus. When the flow uses a different version: "In Checkout as v2 · Compare". **Review**: Request review…, Annotate…, "2 notes" (opens Annotations), Rate in Taste (existing hand-off). **Source**: route, provider, capture digest. |
| One reference or component | Header, position and size, then Reference (source, captured, rights as shape and word, collection) or Component (revision, variant, "r3 is newer"). A reference cannot join a flow, and its inspector says so in one line. |
| Several | **Bounds** (the union box): X and Y editable, which moves the group; W and H read-only, with no "Mixed". **Align**, **Distribute** (NOW·2: an exact-gap field). **Do more with these**: "Compare Hero v1 with Hero v2" when exactly two versions of one view are selected; "Make a flow from 2 screens" when 2 or more screens are in no flow. **Selection**: a list with a remove-from-selection button per row. |
| Artboard | Name (rename), a size preset, and the count of items inside. |
| Thread | Flow; From (screen and hotspot); To; Label (NOW·2); Transition and duration; Area (rect in source pixels, Draw area); Play this link; Open in Flows; Delete link (NOW·2). |

### 2.5 Layers — NOW

- Groups by artboard, front-most at the top, then "Not in an artboard".
- Each row: kind icon, title and version ("Payment · v2").
  - A small thread icon marks flow membership; its tooltip lists "Checkout · step 2, Gift a tin · step 4". Rows carry **no step numbers**, because this list's order is stacking order (critique F11).
  - Lock and hide toggles appear on hover and focus. Hidden rows show a hidden icon and their title in `--hq-text-subtle`, not reduced opacity.
- Selection syncs both ways. Artboard rows rename inline (`rename-artboard`).
- Drag to reorder is NOW·2. It needs a `move-to-index` edit, because today only front, back, forward and backward exist.
- When hosted: a 280px floating panel at the board's top-left, toggled by a Layers button in the toolbar (`Shift L`).

### 2.6 Contextual toolbar — NOW

- **Placement:** it floats 8px above the selection bounds, centred. It flips below when there are fewer than 44 screen pixels above or it would overlap the toolbar row. When neither side fits, it pins to the board's top edge. It never covers the selection. It is hidden during drag, marquee, pan and zoom, and reappears on settle.
- **Variants:**
  - Screen: Play from here · Compare ▾ · Lock · Request review · More.
  - Several: count chip · Align ▾ · Distribute ▾ · Tidy (NOW·2) · Compare (exactly 2 versions of one view) · Lock · More.
  - Artboard: Rename · Fit · Lock.
  - Thread: Transition ▾ · Retarget · Play this link · Delete (NOW·2).
- **Keyboard:** a `role="toolbar"` with roving focus. `Alt F10` moves focus into it, and `Esc` returns focus to the selection. F6 stays with the shell.

### 2.7 Context menu — NOW

Opens on right-click, `Shift F10` or the Menu key, using the presence Menu. Keep it to 10 entries in groups, each showing its key:

1. Duplicate · Copy · Paste here
2. Align ▸ · Distribute ▸
3. Bring to front · Send to back · Lock · Hide
4. Zoom to selection
5. Remove from board

The empty-board menu offers Paste here · Add… · Fit all.

## 3. Node anatomy and states — NOW

**Anatomy of a screen card**

- The capture well: `data-hq-content`, the provider's own pixels and matte, a 6px radius (9px for phone frames), a 1px `--hq-border` edge and `--hq-shadow-raised`.
- The caption, **below** the well in screen space: title in 12px/16px semibold, then "v2 · Static capture" in 11px `--hq-text-muted`. It has the card's width minus 8px, ellipsis, and the full text in a tooltip and the accessible name.
- The label row, **above** the well in screen space: flow beads (section 6.3) and a lock mark when locked.

Captions and beads do not scale with zoom. They are positioned in screen space over the world layer and recomputed on camera settle.

**Thresholds.** These follow the D3 brief and replace both directions' rules.

| Card size on screen | Shows |
| --- | --- |
| ≥ 120 px wide and ≥ 56 px tall | Caption and label row |
| 72–119 px wide (and ≥ 56 px tall) | Label row only, as beads without text chips |
| Under 72 × 56 | No text. One 6px dot per flow above the top-left corner. The title is in the tooltip and accessible name only. |

**States** (all tokens are existing roles, or `--hqd-*` derived from them):

| State | Treatment |
| --- | --- |
| Rest | As anatomy. |
| Hover | Edge becomes `--hq-border-control-hover`. Four connect anchors appear when the Connect tool is active or Alt is held (section 7). |
| Selected | 2px `--hq-accent` ring 3px outside the well. Eight 8px handles (`--hq-surface` fill, 1.5px accent edge) with 24px hit areas. |
| In a multi-selection | 1px accent ring per member, plus one union box (section 4.1). |
| Keyboard focus | The kit focus outline 2px outside the ring. Focus and selection can differ, as today. |
| Locked | Lock mark in the label row, a `--hq-border-strong` edge, no handles. Drag shows a not-allowed cursor and the live region says "Payment is locked". |
| Hidden | A dashed 1px `--hq-border-strong` outline with the caption. The capture is unmounted, not faded. |
| Missing (provider says unknown) | A hatched placeholder in chrome colours with the reason ("Version v4 is not in Project views"), plus **Pick a version** and **Remove**. Frame, layer and flow step are kept. |
| Loading | A skeleton frame in chrome colours. The capture appears when decoded, with no fade. |
| Dragging | Wrapper `translateY(-2px)` and `--hq-shadow-raised` swapped for a stronger shadow layer (cross-fade two shadow layers by opacity on a pseudo-element, never animating `box-shadow`). A dashed origin ghost stays behind. |
| Link target (Connect) | A 2px accent halo, and four 12px anchors with the nearest filled. |
| Invalid link target | No halo, a not-allowed cursor, and a tooltip ("References can't be part of a flow"). |
| Out of focus (flow focus) | A dashed outline with the caption; the capture is unmounted. |
| Version differs from flow | A quiet chip in the label row: "Checkout uses v2". No thread is drawn to or from this card. |

**Artboards:** a 1px `--hq-border-strong` frame, a 12px radius and a `--hq-surface` fill at the board's step. The label sits above it (icon, name, "6 screens") and is the drag handle. Selected: accent edge and label. The label's meta text hides below 230 screen pixels and the name below 100.

**Board:** `--hq-surface-sunken` with a dot grid in `color-mix(in srgb, var(--hq-text) 13%, transparent)` at the grid pitch. Major dots every 8 at 24%. The minimum on-screen pitch is 14px: skip levels below that.

## 4. Selection, marquee, drag, resize — NOW

### 4.1 Selection and marquee

- Click selects. `Shift`-click toggles (exists). `Esc` clears (exists).
- **Marquee:** drag on empty board with the Select tool (exists). It draws a 1px `--hq-accent` rectangle with **no fill**. Items are selected on touch and artboards only when fully contained. That is the current controller rule; keep it.
- **Union box:** for 2 or more nodes, a 1px accent rectangle at the exact union bounds, with four corner handles. The handles are drawn but inert in this build, because group resize is EXCLUDED. Their tooltip says "Resize one item at a time".

### 4.2 Move

- Drag arms at the existing `DRAG_THRESHOLD_PX` (3px). Nothing is written until drop. That already holds: `preview` is separate from history.
- **Readout:** a 22px pill 8px under the dragged bounds, in `--hq-surface-inverse`-style chrome, mono 11px. It shows `x 840  y 1010 · top = Note · gap 80` and names the alignment target and the equal gap when snapped.
- **Modifier hint bar:** a pill bottom-left of the board, visible only during a drag: "Shift constrain · Alt duplicate · Ctrl place freely · Esc cancel". Alt-drag duplicate is NOW·2 (it needs Duplicate). Shift constrain is new and axis-locks the proposed delta.
- **Esc** cancels the drag. The card flies back over `--hq-duration-base` with `--hq-ease-standard` and the live region says "Move cancelled. Nothing changed."
- **Auto-pan** within 56px of the board edge, at a speed that ramps with proximity.

### 4.3 Align, distribute, tidy

Align and distribute use the existing edits, from the toolbar, context menu and inspector. Each confirms with a toast, "Aligned 3 items to top", with Undo. Tidy (distribute plus row alignment on the grid) is NOW·2.

### 4.4 Snap guides and gap badges

- Guides are 1px lines in `--hqd-canvas-guide: light-dark(#D3267F, #FF6FB5)`, the measure hue. They must never be the selection colour or danger. This replaces `--hq-danger` at `canvas/src/view/canvas.css:150`.
- Gap badges are 16px tall with mono 10px text in `--hqd-canvas-guide-fg: light-dark(#FFFFFF, #2A0716)`.
- Equal-gap detection is new in `snap.ts`. It returns the gap values for badges.
- Verify ≥ 3:1 for the line and ≥ 4.5:1 for badge text against the board in light and all four dark palettes. If Warm Graphite fails visually against its apricot accent, use the cyan fallback the Opus rationale names, for that palette only, read from the active palette in the kit.

### 4.5 Resize — NOW

- Single selection only. Drag one of 8 handles. Corners keep the aspect ratio by default and `Shift` frees it. Edges change one dimension.
- A size pill ("480 × 300") shows near the dragged handle. Snap edges to guides and the grid; `Ctrl` disables snapping.
- One `set-frame` edit on drop. The minimum on-screen size while resizing is 24 × 24, and the world minimum is the existing `MIN_NODE_SIZE`.
- **Keyboard:** with the focused item selected, `Ctrl` + arrows resize by 1px and `Ctrl Shift` + arrows by 10px (`Cmd` on macOS). `keyCommand` leaves Mod+arrows unbound today; Alt+arrows and Alt+Shift+arrows stay as pan.

### 4.6 Duplicate, copy, paste — NOW·2

- `Ctrl D` duplicates in place, offset to the next free slot (section 5).
- `Ctrl C` and `Ctrl V` use a Design-internal clipboard of placement refs, not the system clipboard. Paste goes to the next free slot near the pointer, or the viewport centre.
- All of these use `batch` (one undo step).
- Copy never copies capture bytes.

## 5. Add and placement, with no stacking — NOW

This replaces centre placement in `Toolbar.tsx` (`placementFrame(..., centre)`). The frame **size** logic stays as today. Only the position changes.

1. **The target artboard** is the first that applies:
   1. the selected artboard;
   2. the artboard containing the current selection;
   3. the artboard with the largest visible area, if at least 30% of it is visible;
   4. none.
2. **The next free slot.** Inside the target, inset 40 world px, scan rows top to bottom and positions left to right in grid steps (8). Take the first position where the new frame, grown by a 40px gap on every side, intersects no existing item. Hidden items count, so unhiding never collides. Several items fill slots in order.
3. **When the artboard is full**, place items in a column 80px right of the artboard's right edge, top-aligned, and say so: "Added 2 screens beside Checkout (no room inside)".
4. **With no target artboard**, scan the visible viewport the same way. If nothing fits, place right of the bounds of all content.
5. **Commit** all placements as **one** `batch` edit (one history entry, one Undo).
6. **Then:**
   - select the new items;
   - if any is outside the viewport, bring the selection into view with the existing camera ease;
   - show a toast, "Added 3 screens to Checkout", with Undo;
   - announce in the live region, "Added Cart, Payment and Confirmation to Checkout. 3 items selected."
7. **Enter motion:** see section 17. There is no fade.

Opening Add with no project versions available shows the reason in the Popover ("This project has no saved versions yet" plus Open Projects). In the sample workspace there are always versions.

## 6. Flows on the board: threads, beads, chips, focus — NOW

### 6.1 Derivation (read-only overlay)

- Add a flows-owned function beside `createFlowCanvasProvider` in `flows/src/canvas.ts`. It takes the project's flows (`repository.listForProject`) and the current placements, and returns threads.
- For each flow, call `deriveEdges`. Match a screen to placements whose `ref.providerId` is the project-views provider and whose `ref.revision === screen.versionId`. Nothing is stored on the board.
- **Duplicates:** if one screen matches several placements, draw from each source placement to the nearest target placement (centre distance). The inspector lists "Also on this board: 1 more".
- `ok` edges between two matched placements draw as threads.
- `back`, `exit` and `broken` edges draw as stubs on the source card (6.2).
- An `ok` edge whose target is not placed draws a short stub with "Confirmation · not on board" and a **Place** action. Place adds that version to the next free slot.
- Recompute on arrangement change, flow change and provider refresh, never per frame. Cull to the viewport plus a 200px margin.

### 6.2 Drawing

- **Layer:** threads sit above artboards and **below cards**, so a thread never crosses a capture. A segment that passes under a card is hidden by it.
- **Stroke:** 2px in `--hqd-thread`, which is `color-mix(in srgb, var(--hq-text) 55%, transparent)`. Raise the mix until it reaches ≥ 3:1 on the board in every palette. A 6px casing in the board colour underneath keeps crossings legible. A selected thread is 3px in `--hq-accent`. In flow focus, the focused flow's threads use `--hq-accent-strong` (D6 default (a)).
- **Routing:** orthogonal with 10px corners. A thread leaves from the side of the source card facing the target and runs a 16px perpendicular stub before the first turn. When the hotspot rect is known, the port slides along the edge to the hotspot's centre row or column. Straight when the ports line up.
  - Obstacle avoidance in this build covers the source and target cards only. Do not attempt a global router.
  - Reserve the rectangles of floating chrome (zoom cluster, minimap, hint bar) and route around them when an alternative exists.
- **Arrowhead:** an 8px filled triangle at the target port.
- **Parallel lanes:** two flows on one from→to pair are offset 4px. After 3 lanes, draw one lane with a "+2" pill.
- **Stubs** are 40px long from the source edge, each with a pill label:

| Kind | Stroke | Pill |
| --- | --- | --- |
| Back | dotted (1 3) | "↶ Back" |
| Exit | dashed (4 3) | "Leaves the flow · host" |
| Broken | 2px dashed (6 3) in `--hq-danger` | `--hq-danger-soft` fill with a warning icon and "No screen". It opens Retarget (7.4). |

  Kinds differ by pattern, icon and word, never by hue alone.
- **Label pills** carry the hotspot label: 11px, a `--hq-surface-raised` fill and a 1px `--hq-border` edge. Placement follows section 15.

### 6.3 Beads

- A bead is 18px with an 11px semibold step number. Step = the screen's index in `flow.screens` plus 1. That is the saved order the player steps through and Outline numbers.
- **Neutral beads** (D6 default): `--hq-surface-raised` fill, a 1px `--hq-border-strong` edge and `--hq-text`. The focused flow's beads use `--hq-accent` with `--hq-on-accent`.
- When a card is in several flows and the label row is at least 200 screen pixels wide, show text chips ("Checkout 6 · Gift a tin 5") instead of bare numbers. Otherwise show numbers in flow-chip order, and the tooltip names each.
- Show at most 3 beads, then "+N".
- Each bead's accessible name is "Checkout, step 6 of 6".

### 6.4 Flow chips and focus

A chip (in the toolbar row) shows the flow name, "4 of 6 placed" in muted text and, when issues exist, "⚠ 1" (shape plus number). Click toggles **focus**. The chip's menu holds:

- Play from start
- Open in Flows
- Place missing screens: adds the unplaced versions to the next free slots, in one batch
- Arrange like the map (NOW·2): moves the flow's placements to `layoutFlowMap` positions, scaled to the card size, as one `batch` move with Undo
- Focus

**Focus** (session-only, never stored):

- The focused flow's threads and beads use the accent. Other flows' threads drop to 28% stroke opacity. That opacity is chrome, never a capture.
- Every card that is not in the focused flow is replaced by a dashed outline with its caption; its capture is unmounted.
- A banner in the toolbar row reads "Focused on Checkout · 6 screens · Esc to leave".
- `Esc` or clicking the chip again leaves focus.
- Entering focus does not move the camera. Fit selection still works.

## 7. Connect by drag (writes hotspots) and retarget — NOW · OWNER (D3)

### 7.1 Who can connect

Only screen cards from the project-views provider whose version has a capture can connect. References, components and flow-map tiles show no anchors. Read-only canvases show none.

### 7.2 The gesture

1. **Arm.** With the Connect tool (`C`), or with `Alt` held in Select, hovering a screen shows four 12px side anchors with 24px hit areas. In the Connect tool, screens that are in a flow also show their hotspots: 1px accent outlines with a letter chip at the top-left corner. Each hotspot has a port dot on its nearest card edge.
2. **Drag** from an anchor (a new hotspot) or from a hotspot port (a second link from the same area).
   - Past 3px, a dashed rubber band in `--hqd-thread` follows the pointer.
   - Valid targets show a halo, with the nearest anchor filled.
   - Invalid targets show a not-allowed cursor and leave the line neutral.
   - Auto-pan applies at 56px.
   - `Esc` cancels with "Nothing was linked".
3. **Drop on a valid target.** Resolve the flow:

   | The source screen is in… | What happens |
   | --- | --- |
   | Exactly one flow | Write to that flow. |
   | Several flows | A Popover asks "Add this link to which flow?" with one row per flow. Nothing is written until a row is chosen. |
   | No flow | A Popover offers "Start a new flow from Cart" (NOW·2: creates a `FlowDocument` with `start` = source, a title field defaulting to "Untitled flow", and platform from the project) or Cancel. |

4. **Write** one validated `repository.save`:
   - If the target screen's version is not in the flow, `addScreen` first. The id is new. `title` is the view name, and `versionId` is the target placement's `ref.revision`. `route`, `state`, `viewport` and `captureDigest` come from the version's capture record.
   - Then `addHotspot` with `transition = { target: { kind: 'screen', screenId }, animation: 'push', durationMs: 240 }` and `label` = "To " + the target title. `rect` is the dragged-from hotspot's rect when started from a port. Otherwise it is the whole viewport `{0, 0, w, h}`, marked as needing an area (7.3).
   - If validation refuses the document, write nothing. Show the refusal reason in the Popover, and the thread does not draw.
5. **Popover** (Popover component, anchored at the target port):
   - Title: "New link in Checkout".
   - Fields:
     - **From**: Cart · "Whole screen" or the hotspot label.
     - **To**: Payment · v5, read-only.
     - **Label**: text, required, max 160.
     - **Transition**: a choice of Instant, Push, Pop, Fade, Modal and Dismiss (the six `ANIMATIONS`).
     - **Duration**: 0–2,000ms, step 10.
     - **Area**: "Whole screen" with a **Draw area** button (NOW·2).
   - Footer: "Saved to the flow." plus **Undo** and **Done**.
   - Field edits commit on blur or Done as one `retargetHotspot` or `relabelHotspot` save each. Undo removes the link and any screen added for it, using `removeHotspot` (NOW·2) or restoring the prior document under the digest guard in section 8.
6. **Thread draw-on** (section 17). Toast: "Linked Cart → Payment in Checkout", with Undo. Live region: "Linked Cart to Payment in Checkout. Push, 240 milliseconds."

### 7.3 Draw area — NOW·2

- The source card comes into view at ≥ 100% zoom with the camera ease.
- The pointer becomes a crosshair over the capture. Drag a rectangle in source CSS pixels, snapped to whole source pixels, at least 8 × 8. It is drawn as a 1px accent outline with no fill.
- `Enter` or Done saves through a new `setHotspotRect`. `Esc` keeps the old area.
- The Issues list keeps reporting overlap through `validateFlow`, if it does today; otherwise add an "areas overlap" issue in the view model only.

### 7.4 Retarget and fix a broken link — NOW

Retarget opens from a broken stub's pill, a thread's toolbar, an Issues row, or Outline's "Choose target". It is a Popover titled "Where should 'Apply promo' go?" with these choices:

- a list of the flow's screens (thumbnail, title, route and state; the current target is checked);
- **Back** (previous screen);
- **Leave the flow…** (a URL field; recorded and never opened);
- **Pick on board**, which enters pick mode: the cursor becomes a target, valid screens show a halo, click to choose, `Esc` to cancel. Picking a placed screen that is not yet in the flow runs `addScreen` first, as in 7.2.

The write is `retargetHotspot(id, { ...transition, target })`, keeping animation and duration. Toast: "Apply promo now goes to Promo applied", with Undo.

**Drag to retarget:** in the Connect tool, a selected thread shows an end handle. Drag it to another screen to run the same write.

### 7.5 Keyboard connect — NOW

1. With one screen selected, press `C` (or Connect from the context menu). Connect mode starts from that screen, and the live region says "Connecting from Cart. Choose a target with Tab or the arrow keys."
2. Tab, Shift+Tab or the arrows move a target ring through valid screens, nearest first.
3. `Enter` confirms: steps 3 to 6 above, with focus moved into the Popover. `Esc` cancels.

## 8. Undo across the board — NOW

The board keeps one **action log** over two stores, with the existing 200-entry limit.

- **Arrangement entries** use the canvas history as today.
- **Flow entries** record `{ flowId, before: FlowDocument, afterDigest }`.
  - Undo saves `before` only if the flow's current `jcsDigest` equals `afterDigest`. Otherwise it refuses, with the toast "Checkout changed since this link was made. Nothing was undone." and an **Open in Flows** action.
  - Redo is symmetric.
- `Ctrl Z`, `Ctrl Shift Z` and `Ctrl Y` on the board, and the toolbar buttons, pop the newest entry across both stores.
- Toasts carry Undo for their own entry. Pressing it after a newer entry undoes only that entry, if its guard passes.
- The live region announces every undo and redo ("Undid: linked Cart to Payment").

## 9. Flows section views — NOW

The routes `player`, `storyboards`, `outline` and `board` already exist. Today they change only the breadcrumb (EB-FL-01). Build each.

**Header** (one row):

- the flow picker;
- a platform chip;
- an issues chip ("⚠ 2"), which opens Board with the Issues panel;
- a SegmentedControl: Player · Storyboard · Outline · Board;
- **Show on board**, which navigates to Review › Canvas with payload `{ focusFlow: flowId }` and focuses that flow;
- More: Place map tile on canvas (the existing `flow-map` item), Rate in Taste (existing).

A view switch is a **cut** with the segmented thumb sliding (base, standard). Bodies contain captures, so no cross-fade.

### 9.1 Board view (the flow map)

- Restyle `FlowMapView`. Nodes are 168 × 128 (change `NODE_HEIGHT` in `map.ts`; existing tile placements keep their stored frames). Each node holds a capture thumbnail, the title and a mono route.
- A Start marker on the start node, link labels, and Back, Exit and Broken stubs in the 6.2 patterns.
- The last-played path in the accent with step numbers (the existing traversed animation).
- A tray, "Not reachable from start · 1", with "No link points here. Link to it from a screen, or remove it from the flow."
- A legend pill at the bottom-left.
- **Inspector:** the selected screen's pinned version, Links out (with Add link, which opens 7.4's picker in "new" mode), Links in, and Issues, each with Choose target.

### 9.2 Outline view (the accessible twin)

- One `role="tree"`. Each screen is a row: number, thumbnail, title, mono route, and a Start chip. Its links are child rows: icon by kind, label → destination, and "push · 240 ms" or "exit" or "pop".
- Inline issues ("Choose target", "No link points here").
- **Keys:** ↑↓ move, → expand, ← collapse, `Enter` plays from here, and `F2` relabels a link (NOW·2).
- Selecting a link fills the inspector with its destination capture, the transition choice, duration, the hotspot area in source pixels with "Source CSS pixels of the 1280 × 800 capture", Play this link and Retarget.
- Unreachable screens are listed last under "Not reachable from start".

### 9.3 Storyboard view

- **Main path:** from start, follow the first `ok` edge, in hotspot declaration order, to an unvisited screen, repeating until none is left.
- Branches are listed under "Branch from 2 · Payment", indented. Unreachable screens come last.
- Transition pills sit **between** cards, not over them.
- The inspector holds pinned versions, a transitions summary and issues.

### 9.4 Player

Keep `PrototypePlayerView` and its model. The changes:

- **Evidence label** verbatim in a bar above the stage ("Web approximation — prototype playback, not native evidence"), plus a right-aligned chip, "Static captures · 1280 × 800 · shown at 62%".
- **Step chip** ("2 / 5 · Payment · Default") at the stage's top-left, outside the capture.
- **Hotspots** (`H` toggles): a 1px accent outline on the capture and a letter chip (A, B…) at the rect's top-left corner, outside the rect when there is room. **No destination text on the capture.** The inspector lists "A · Pay now → Confirmation · push 240". Hovering or focusing a list row highlights its outline (2px) and the reverse.
- **Transport:** Start · Previous · Next · Back along links (`Backspace`) · Hotspots `H` · **Show in live preview** (`L`).
  - Live preview is enabled only when the caller passes `onOpenLive`, which keeps the existing rule (`views.ts:279`).
  - Otherwise it is disabled, with the reason "Needs an open live preview of storefront @ 4f2a91c" and an **Open that preview** action when the interactive panel can open one. Otherwise there is no action.
- **Filmstrip:** the existing joins (→ link, ↺ back, · order only), the current item ringed and scrolled into view, and a progress bar under the stage.
- **Inspector:** This screen (route, state, viewport, version · pinned), Links on this screen, Playback history (existing steps, each labelled web approximation), Show on board, Compare with the previous version.
- **Step motion** (OWNER, D4): section 17.

## 10. Compare — NOW

The routes `strip`, `before-after`, `swipe` and `matrix` exist. Build each.

**Header:**

- a SegmentedControl: Strip · Before/after · Swipe · Matrix;
- **Linked** (scroll and zoom; zoom linking NOW·2);
- the annotation tools, as today;
- the save indicator;
- Save layout.

**Panel heads** carry a role chip with the word, "A · Baseline" or "B · Candidate" (Strip adds "Reference"). Then the view and version with a ▾ picker, and meta ("1280 × 800 · static capture · 1 Dec 10:46").

### 10.1 Version picker and version rail

- **Picker** (Popover): search; "This view" versions with thumbnails, dates and role badges; "Other views"; then "Live preview of v3", only when the interactive capability is present, otherwise disabled with the reason. A version with no stored image is listed with "image not stored" and cannot be chosen as a role. Its tooltip explains why.
- **Rail** (Before/after and Swipe), a 64px bar under the stage:
  - one tick per version of the view, by capture time, labelled "v3 · 4 Nov";
  - hollow ticks for "image not stored";
  - A and B pins, draggable, that snap to ticks;
  - `←`/`→` move the focused pin by one version;
  - **Swap A and B**.
  - At 760 wide the rail collapses into two pickers (section 19).

### 10.2 Before/after

- **One stage** shows A or B at full strength.
  - `B` toggles which one is shown.
  - **Hold `Space`** shows the other one while held. There is **no auto-blink** (critique O6).
- **Show differences** (GATED, 10.5) draws numbered outlines over the shown capture. `J` and `K` step through regions.
- **Onion skin is EXCLUDED** (OWNER, D1).

### 10.3 Swipe

- Keep `SwipeStage`. The divider is a `role="slider"` with value text "56% candidate".
  - Arrows move it 1%, and `Shift` moves it 10%.
  - The clip is applied to a wrapper, never to the `data-hq-content` element.
- Show differences behaves as in 10.2.

### 10.4 Strip and Matrix

- **Strip:** panels at a matched viewport, with roles, linked scroll, and an Add panel slot.
- **Matrix:** versions × viewports.
  - A missing cell is a dashed placeholder that says exactly what is missing ("No capture at 1180 × 820").
  - It offers "Capture in live preview" only when that capability is present. Otherwise it is disabled with the reason.
  - It never fills a gap with a resized image.

### 10.5 Difference regions — GATED

- **Check:** both capture images can be decoded into readable pixels in the renderer (same-origin or blob URLs, canvas not tainted), and the two are the same pixel size.
- **Build:**
  - In a module worker bundled by Vite, or on the main thread for captures up to 1600 × 1000, compute a tiled diff with 16px tiles and a sensitivity threshold (default normal).
  - Merge adjacent changed tiles into rectangles and number them in reading order.
  - Draw 1.5px `--hqd-canvas-guide` outlines, with number chips at the top-left outside the rect.
  - The inspector lists "Region 2 · 330 × 34 at 52, 478 · 0.6%" with a crop thumbnail. The crop is a scaled copy of the capture, without effects.
  - Footer: "Computed from the two captures' pixels and drawn on top. The captures are shown unaltered."
  - Cache per version pair for the session.
- **Fallback:** the toggle is disabled with the reason ("Differences need two captures of the same size: 1280 × 800 and 1440 × 900").
- No classification words (Added, Moved, Restyled). That is EXCLUDED.

### 10.6 Step along the flow — NOW

- When Compare is opened from a flow context (the player, Flows or a board card in a flow), the header shows "Checkout · step 3 of 6 ‹ ›" (`PageUp` and `PageDown`).
- **Pairing rule**, stated in a tooltip on the step control:
  - B = the version the flow pins for that screen;
  - A = the newest version of the same view captured before B;
  - if there is none, A shows the empty state "No earlier version of Cart" with Pick another.
- Role chips show the rule: "A · previous version" and "B · in Checkout".

### 10.7 Close the loop

- **Re-pin canvas card to v3** (OWNER, D7) is offered when Compare was opened from a card. It runs a `replace-ref` edit, remove plus add at the same frame in one history entry, then a toast with Undo, and returns to the board with the card selected.
- **Annotate region n** (NOW·2) opens Annotations for B with that rect prefilled, using the section payload.

## 11. Components — NOW

### 11.1 Catalog

- A grid of cards, each with a live sandbox render on the fixed checker (the existing `SandboxFrame`), the name, "4 variants · r3", and a usage chip, "On 3 boards" or "Not used".
- Filter: All · In use · Not used. "In use" means placed on a board in this workspace, read from canvas arrangements through existing read paths.
- A failed render is a local error card ("Could not render · line 12" with View source). The footer says "The other 8 components rendered normally".
- Cards appear with the `hq-stagger` rise on **first** load only. The rise moves the card frame. The sandbox content is not faded.

### 11.2 Detail

- **Header:**
  - the component name and revision chip;
  - a SegmentedControl, **Specimen** · Single · Tokens · Motion. Tokens and Motion are the existing `TokenBoard` and `MotionPlayer` routes;
  - a preview scheme choice, Light · Dark, labelled "Independent of HQ appearance";
  - Place on board.
- **Specimen** (default):
  - A matrix with one row per variant (`VariantSet`). Columns are Default, then one column per state.
  - **States** come from boolean props declared in the `PropSpec` (for example `disabled` and `busy`), then forced pseudo-states (Hover, Focus, Pressed), which are GATED (11.3).
  - A cell for a state the variant cannot show is hatched in chrome colours with text ("No busy state").
  - Arrow keys move between cells. `Enter` selects a cell, and the inspector shows "Primary · Hover — differs from Primary by :hover".
  - **Performance:** mount at most 24 live sandbox frames, only for cells in view. Others show a "Not rendered while off screen" placeholder in chrome colours and mount on scroll.
- **Single:** a 160% stage, a variant strip (click loads its props), and "Save as variant" (existing).
- **Inspector:** props generated from `PropSpec` (string → text field with max length, number → slider plus field with min, max and step, boolean → switch, enum → choice, color → swatch plus value), tokens used, revisions, and **Used on boards** (the boards and card counts, with "r3 is newer" when a card pins an older revision).

### 11.3 Forced pseudo-states — GATED

- **Check:** the sandbox document (`components/src/review/sandbox-document.ts`) can run a forcing script under its own nonce. The script clones each `:hover`, `:focus-visible` and `:active` rule as a `.hqd-force-*` class rule in its own stylesheets and applies the class to the root element of the render. It is driven by a new message on the existing sandbox channel.
- **Fallback:** show only the prop-driven states, and add a column note, "Hover, focus and pressed can't be forced in this sandbox".
- Never mark a forced state as native evidence. The existing "Web sandbox preview · not native evidence" stays on every frame.

## 12. References and the graph — NOW

**Library.** Keep the existing grid and collections.

- Each card shows a kind badge, rights as a shape and a word (✓ Permitted, △ Unknown rights, ⊗ Restricted), and "On board" and "Pinned" chips.
- The detail panel shows provenance (source, captured, imported, size), rights basis, tags, collections and "Used in this project" (board placements, saved comparisons).
- **Fix EB-RF-02:** closing the lightbox returns focus to the card that opened it. **EB-RF-04:** ←/→ move between references in the lightbox.
- Import stays disabled with the reason where file selection is unavailable ("File selection is unavailable in this build").

**Graph** (replaces the indented tree in `ReferenceGraphView.tsx`):

- **Layout:** layered SVG.
  - Column 1: hubs (site and app pills).
  - Column 2: pages and flows (a flow is a pill with "4 steps").
  - Column 3: screens and captures as thumbnails.
  - Flows draw as sequence links through their screens, with numbered step chips.
  - An explicit project node ("Autumn launch · This project") sits at the right, with dashed pin edges to each pinned subject.
- **Availability:** each capture node carries one of the five labels as shape plus word: Present, No image, File missing, Source unavailable, Gone at source. A legend explains them. A node whose image is not stored is a hatched placeholder with its label.
- **Interaction:** wheel pans and `Ctrl`+wheel zooms. Use the same `normalizeWheel` intent rules as the canvas, plus + / − / Fit buttons.
  - Tab walks nodes column by column. Arrows move along edges, and `Enter` selects.
  - Selection draws a 2px accent ring and brings the node into view with the camera ease.
- **Subject panel:** rating, rights, a capture timeline (date, kind, observed, agent-reported or imported, superseded, with the availability label), anchors, the pin with its purpose, then Place on board, Show in library and Compare captures.
- "Open source" opens the browser, outside HQ. Offer it only if the shell exposes an open-external action, and label it "Opens in your browser". It is never automatic.

## 13. Review loop and return path — NOW

The goal is to request or annotate a review from the board and get back to the same board, camera and selection, with nothing sent by navigating.

- **From the board.** With one screen selected, the toolbar, context menu or inspector offers **Request review…** and **Annotate…**.
  - Each navigates with a section payload (`ui/src/section-payload.ts`): `{ from: { section: 'canvas', placementId, versionId } }`.
  - The canvas session already keeps camera and selection, so do not duplicate them.
- **Requests.** The New request form opens with that version preselected.
  - If the version cannot start a request (no capture or source revision), say exactly why. Do not pre-open a form that its own banner contradicts (baseline J5).
  - The page shows a return link at the top: "← Back to board · Payment v2".
  - After Create request, the confirmation keeps today's wording that nothing was sent, and adds **Return to board**.
- **Annotations.** Opens for that version, with the same return link. A region from Compare (10.7) arrives prefilled.
  - The card's caption gains a notes chip ("2 notes") from the annotation store's existing read path. Clicking it opens Annotations.
- **Return.**
  - The board restores camera and selection from the session.
  - The returned card's selection ring plays the existing `hq-flash`. It is colour-only, on the ring, never on the capture.
  - The live region says "Back on the board. Payment v2 selected."
  - If the placement no longer exists: "Payment v2 is no longer on this board", with Add it back.
- **Sample workspace.** Requests and Annotations work on session copies, and every confirmation adds "Sample only. Nothing was saved or sent."

## 14. Sample workspace, empty, loading, error — NOW

**The sample workspace** (refines yours):

- **Labelled everywhere:** the "Sample · session only" chip on the board toolbar, and in each Design section header while active.
- **Board:** two artboards. "Checkout" holds 5 screens that form one flow, with one Back link, one Exit and one broken link. "Home explorations" holds two versions of Home, with one reference and one component placed outside the artboards.
- **Compare:** two versions of Payment (v1 and v2) with three visible changes, one version with "image not stored", and one viewport missing in the Matrix.
- **Components:** one component with 3 variants and a missing busy state.
- **References:** a graph with one site, one app with a 4-step flow, and a pinned subject.
- **Captures** are synthetic, generated, identical in light and dark, and carry `data-hq-content`. Every write goes to session memory.
- **Actions:** "Discard sample changes" and "Start with an empty board" in the board's More menu.
- **First open:** the board is fitted to all content (a cut, not an animation), nothing is selected, and the inspector shows Board with Next steps. There is no modal tour.

**States** (merged from both directions; every state names the next step and what did or did not change):

| Surface | Empty | Loading | Error |
| --- | --- | --- | --- |
| Board | Three numbered outlines joined by a thread. "Nothing on this board yet. Add versions, references or components. Screens that belong to a flow connect themselves." Add… (Import disabled with the reason when unavailable). | The arrangement draws first as skeleton frames. A pill reads "Arrangement ready · fetching 9 of 14 captures". Pan and select work. | "The board could not be saved. Your last 3 edits are kept in this window." plus Retry. A missing version keeps its frame, layer and flow step. |
| Flows | "No flows in Autumn launch." The three-step explainer (keep it, baseline J6), plus New flow and Start from the board selection (NOW·2). | The map skeleton keeps its shape, with "Laying out 6 screens". | "This flow can't start. Its start screen is missing." plus Choose start; "Play needs a start screen. Nothing else was changed." Validation issues list with fixes; Play skips broken links and lists them at the end. |
| Compare | Two dashed slots, A and B. "Pick two versions to compare." Choose versions · Last two versions of Payment. Replaces the contradictory "Nothing changed" plus "Nothing to compare yet" (baseline issue 4). | One side shows a skeleton with "Fetching capture". | "A has no stored image." Pick another; no resizing; Baseline unchanged. |
| Components | "No components in this project." The import path is disabled with the reason when unavailable. | Skeleton cards. | A local error card. "The last good render (r2) and every saved variant are untouched." |
| References | "Drop screenshots here", only where import is available; otherwise the reason. | Per-file progress. | Per-file reasons. "The other 9 were imported." |
| Graph | "No subjects yet." Library. | Shape first, with "Reading 11 subjects". | "2 captures unreadable · rest current" plus Retry. Partial, never blank. |

Skeleton shimmer runs on chrome placeholders only and stops under reduced motion.

## 15. Label placement on dense boards — NOW

Run one placement pass in screen space **after camera settle**: 120ms with no camera change, and on arrangement or flow change. It is not run during pan or zoom. During pan and zoom, keep captions and beads attached to their cards and hide thread label pills.

1. **Candidates**, in priority order:
   1. the selected item's caption and beads;
   2. the focused item's;
   3. the hovered item's;
   4. the selected thread's label;
   5. other beads;
   6. other captions;
   7. stub pills (Broken first);
   8. other thread labels.
2. **Placement:**
   - Captions and beads have one fixed slot each (below and above the card).
   - A thread label tries the midpoint of its longest segment, then the next longest, then the second half of the longest.
   - A label may never overlap a capture well, another placed label, or floating chrome.
3. **Collision:** test against a uniform grid of 64px buckets. If a candidate collides, try its next slot. If none fits, hide it.
   - A hidden caption leaves a 6px dot that shows the caption on hover or focus.
   - A hidden thread label shows on thread hover or selection.
   - The selected item's caption and the selected thread's label always place. When they would collide with each other, the thread label moves to its next slot.
4. **Truncation:** captions truncate to the card width. They are never wider than the card.
5. **Budget:** 300 cards and 400 thread labels in under 4ms on the main thread. Otherwise skip lower-priority classes for that pass.

Test the pass as a pure function: candidates and obstacles in, placements out.

## 16. Keyboard map — NOW

"Exists" means it is in `canvas/src/input.ts` or the flows views today. Keep every existing binding.

**Board**

| Action | Key | Status |
| --- | --- | --- |
| Select, Hand, Artboard, Connect tools | `V` `H` `F` `C` | new |
| Add… | `A` | new |
| Pan while dragging with the pointer | hold `Space` + drag | new. Space pans **only while the pointer moves with Space held**. A Space press and release with no pointer movement still activates the focused item (exists). |
| Nudge 1 / 10 | arrows / `Shift` arrows | exists |
| Pan | `Alt` arrows, or arrows with nothing selected | exists |
| Resize 1 / 10 | `Ctrl` arrows / `Ctrl Shift` arrows | new (Mod+arrows is unbound today) |
| Next or previous item (reading order) | `Tab` / `Shift Tab` | exists. Keep reading order; flow order lives in Outline. |
| Select focused / toggle | `Enter` or `Space` / `Shift Enter` | exists |
| Select all; clear or cancel | `Ctrl A`; `Esc` | exists |
| Remove | `Delete` / `Backspace` | exists |
| Undo / redo | `Ctrl Z` / `Ctrl Shift Z`, `Ctrl Y` | exists (now across the board log) |
| Zoom in / out; 100%; fit all; fit selection | `+` `−`; `Shift 0`; `Shift 1`; `Shift 2` | exists |
| Forward / backward; front / back | `Ctrl ]` `Ctrl [`; `Ctrl Shift ]` `Ctrl Shift [` | exists |
| Duplicate; copy; paste | `Ctrl D`; `Ctrl C`; `Ctrl V` | new (NOW·2) |
| Context menu | `Shift F10`, Menu key | new |
| Focus the contextual toolbar | `Alt F10` | new (F6 stays with the shell) |
| Connect from the selected screen | `C` with a screen selected | new (7.5) |
| Play from the selected screen | `P` | new |
| Minimap | `Shift M` | new |
| Layers (hosted only) | `Shift L` | new |
| Shortcut sheet | `?` | new |

No bindings for lock, hide, tidy, group or frame selection: these are in the context menu. Plain digits are not bound.

**Player:** `←` `→` step the saved order and `Home`/`End` jump (exists). `Backspace` goes back along links, `H` toggles hotspots, and `L` shows the live preview when available (new). `Enter` activates the focused hotspot. `Alt ←` stays the shell's Back.

**Compare:**

- With the divider focused, arrows move it 1% and `Shift` arrows 10%.
- With the stage focused: hold `Space` peeks at the other side, `B` toggles A and B, and `J` / `K` step through regions.
- `PageUp` / `PageDown` step along the flow.
- With a rail pin focused, `←`/`→` move it.

**Outline:** ↑↓ move, → expand, ← collapse, `Enter` plays from here, `F2` relabels.

**Shortcut sheet** (`?`): non-modal, with no scrim, so keys can be tried while it is open. It has a filter field and groups (Select and move, View and order, Tools and flows, Player, Compare). Each row marks **new** where the binding did not exist before this build. `Esc` closes it. Register every command with `useRegisterCommands` so the shell palette finds it.

## 17. Motion — NOW

Every value comes from existing tokens. Under reduced motion (OS setting or `data-hq-motion="reduce"`) the durations collapse to 0. Script animation goes through `animateElement` or checks `useReducedMotion()`. Direct manipulation (drag, wheel, pinch, divider, rail pins) follows input with no easing.

| Trigger | Element and property | Duration | Easing | Distance | Reduced motion |
| --- | --- | --- | --- | --- | --- |
| Hover item or control | Edge colour, control fill | `--hq-duration-fast` | standard | — | instant |
| Press a control | `.hq-press` scale 0.97 (chrome only) | `--hq-duration-instant` | standard | — | none |
| Select | Ring and handles: scale 1.02 → 1 on the ring element | `--hq-duration-fast` | `--hq-ease-spring` | — | appear |
| Contextual toolbar in / out | opacity plus `translateY(var(--hq-motion-distance-sm))` plus scale `--hq-motion-scale-enter` → 1 / fade out | `--hq-duration-base` in, `--hq-duration-fast` out | spring / exit | 4px | appear / disappear |
| Toolbar flip | Out at the old side, in at the new side, as above | base / fast | spring / exit | 4px | cut |
| Drag lift | Wrapper `translateY(-2px)`; shadow layer cross-fade | `--hq-duration-fast` | standard | 2px | shadow cut, no lift |
| Drop settle | Wrapper transform from the pointer position to the snapped position | `--hq-duration-base` | `--hq-ease-spring` | ≤ 6px typical | no settle |
| Drag cancel | Fly back to the origin | `--hq-duration-base` | standard | to origin | jump |
| Snap guide and gap badge | opacity; in instant, out fade | 0 in, `--hq-duration-fast` out | linear | — | same |
| New item lands | Wrapper `translateY(var(--hq-motion-distance-md))` → 0, **no opacity**; 28ms stagger, capped at 8 items; then `hq-flash` on the ring | `--hq-duration-slow` | `--hq-ease-enter` | 8px | cut; flash stays (colour only) |
| Remove | Cut, then toast | — | — | — | — |
| Fit, zoom-to, bring into view, minimap jump | Camera transform (existing `camera-motion.ts`) | `--hq-duration-slower` | existing camera ease | to target | jump |
| Thread draw-on (connect) | `stroke-dashoffset` from the source | `--hq-duration-slow` | standard | path length | drawn whole |
| Thread label pop | Scale `--hq-motion-scale-enter` → 1 plus opacity, after the draw | `--hq-duration-base` | spring | — | appear |
| Focus a flow | Other threads' stroke-opacity → 0.28; cards swap to outlines as a **cut** | `--hq-duration-base` | standard | — | instant |
| Flows or Compare view switch | Segmented thumb slides; body cuts | `--hq-duration-base` | standard | thumb travel | thumb jumps |
| Player step: push / pop | Stage wrapper `translateX(±16px)` → 0, **no opacity** (OWNER D4) | `--hq-duration-slow` | enter | 16px (existing `SLIDE_DISTANCE`) | cut |
| Player step: modal / dismiss | Stage wrapper `translateY(16px)` → 0 / 0 → 16px, no opacity | `--hq-duration-slow` / `--hq-duration-base` | enter / exit | 16px | cut |
| Player step: fade / instant | Cut. A "Fade · 240 ms" chip shows the declared transition for 1.2s | — | — | — | cut, no chip motion |
| Played path on Flows › Board | Existing `stroke-dashoffset` animation | `--hq-duration-slow` | enter | path | path highlighted, no draw |
| Filmstrip current | `scrollIntoView` smooth, plus ring | `--hq-duration-base` | standard | — | instant scroll |
| Compare divider by key | clip on the wrapper | `--hq-duration-fast` | standard | 1% / 10% | instant |
| Blink (hold Space, or `B`) | Swap which capture is shown | 0 | steps | — | same |
| Difference outlines appear | opacity of the outline layer, 28ms stagger, cap 8 | `--hq-duration-base` | standard | — | instant |
| Rail pin snap | transform to the tick | `--hq-duration-base` | spring | ≤ tick pitch | cut |
| Menu, popover, tooltip | Kit presence (`scale`), tooltip after a 400ms hover | kit | kit | kit | kit |
| Panel collapse (sidebar, inspector) | Existing Design chrome behaviour | `--hq-duration-slower` | `var(--hq-ease-spring-soft, var(--hq-ease-standard))` | panel width | cut |
| Toast | Kit | kit | kit | kit | kit |
| Catalog or library first load | `.hq-stagger` rise of card frames | `--hq-duration-slow` | enter | 8px | all at once |
| Lightbox open | Dialog frame presence; the capture inside cuts in | kit | kit | kit | kit |

Never: animated `box-shadow`, `filter` or `backdrop-filter`; View Transitions that cross-fade captures; any loop at rest.

## 18. Accessibility — NOW

**Contrast**

- Text is ≥ 4.5:1 and graphics, focus and threads ≥ 3:1 against the board, in light and each of the four dark palettes, including the guide hue, beads, stubs, outlines and the hatched placeholders' text.
- Add each new pair to a Design-local contrast test that uses the kit's `contrast` helpers.

**Not by colour alone.** Link kinds differ by pattern, icon and word. Roles are words (Baseline, Candidate). Regions are numbered. Rights pair a shape with a word. Availability uses the five labels. Problems use a shape plus a number.

**Focus.** Every control is a real button with the kit focus outline, and every composite (tools, toolbar, segmented controls, tree, matrix) has one tab stop. Focus returns to the trigger when a Popover, Sheet, menu or the lightbox closes.

**Screen readers** use one polite live region per section, with the sentences given in sections 4, 5, 7, 8 and 13. Each card's accessible name is "Payment, version 2, static capture, Checkout step 2 of 5, selected". A thread's is "Link Pay now from Payment to Confirmation, push, 240 milliseconds". Board links are also listed in the inspector, so nothing is only visual.

**Forced colours** (`@media (forced-colors: active)`). Design has no such rules today, so add them per component file.

- Cards, artboards, floats, menus and Popovers: `1px solid CanvasText` borders.
- Capture wells: `forced-color-adjust: none`, so preserved content keeps its pixels and matte. Check that `PreservedContent` already does this; add it in Design CSS if not.
- Selection ring, handles, union box, marquee, selected thread, focused flow and the selected cell: `Highlight`. Focus: a 2px `Highlight` outline with an offset.
- Threads and arrowheads: `CanvasText`. Broken stubs: `Mark`, dashed. Back and exit keep their dash patterns.
- Beads, role chips, hotspot letters and region numbers: `forced-color-adjust: none` with `Canvas` on `CanvasText`.
- Guides and gap badges: `Mark` / `MarkText`.
- Hatched placeholders: replace the hatch with a 1px dashed `CanvasText` border and keep the text.
- Out-of-focus outlines: dashed `CanvasText`.
- Selected segments, rows and tabs: a 2px `Highlight` outline.
- Verify with Chromium's forced-colours emulation and attach a capture to the pull request.

**Targets.** Icon buttons are 28px with 24px minimum hit areas. Handles and anchors are drawn at 8 and 12px with 24px hit areas.

## 19. Narrow window, 760 × 560 — NOW

The Design content area is about 696 × 476 px. Rules, applied below a board width of 900px:

- **Sidebar** collapsed (Design chrome already squeezes it). **Inspector** collapsed by default. Opening it shows a 320px Sheet over the board's right edge with a close button. When it would cover the selection, the camera brings the selection into view once (no continuous shifting).
- **Toolbar row priority**, highest first; lower items move into More:
  1. Undo and Redo;
  2. Tools, as one menu button showing the current tool icon;
  3. Add;
  4. Play, icon only;
  5. the sample chip, icon only with its Popover;
  6. flow chips, as one "Flows 3 ▾" menu;
  7. Save indicator, icon only;
  8. Shortcuts, in More.
- **Zoom cluster:** − · value ▾ · +. Fit and minimap move into the zoom menu, and the minimap is hidden by default.
- **Contextual toolbar:** icons only, at most 5, then More.
- **Player:** the filmstrip folds behind a "Screens" toggle. The step chip and transport stay. The inspector is a Sheet.
- **Compare:** the rail becomes A ▾ and B ▾ pickers. Strip shows 2 panels side by side, with more panels scrolling. Matrix scrolls horizontally with a sticky row header.
- **Components:** the specimen scrolls horizontally with a sticky variant column. Props are a Sheet.
- **References:** Library and Graph are a SegmentedControl, and the subject panel is a Sheet.
- **Text:** never smaller than 11px. At 200% text, the same priority order applies at 1440.

## 20. Excluded from this build

| Item | Why | Where it goes |
| --- | --- | --- |
| Free board links (`arrangement` v2 `links[]`) | Schema change (D2) | Proposal on the coordination issue, with codec migration and round-trip tests |
| Notes, groups, board comment threads | Need stores (D8) | Separate design and storage proposal |
| Onion skin or any blended overlay | Capture invariant (D1) | Owner decision; if approved, a derived `<canvas>` with `data-hq-derived` |
| Per-flow hues | Need per-palette fields in `packages/hq-ui/src/palettes.ts` (D6) | Layer B1 follow-up; then switch beads and threads to the flow roles |
| Multi-flow transit Map lens | Not needed to fix the baseline; adds a third flow surface | Round 2 to render; decide after |
| Play camera travel along the board | Moves captures every step; needs an off-scale duration (D4) | Owner decision |
| Difference classification (Added, Moved, Restyled, "moved 110 px") | Needs region matching that does not exist | Future compare service |
| Component usage in screens and flows | No record links captures to components | Future usage store |
| Durable local outbox ("kept on this device, retried every 30 s") | New storage | Not planned |
| Flow edit history ("removed on 28 Nov") | Flows keep no history | Not planned |
| Section list in the tab row, project scope folded in | Shell or hosted-navigation dependent (D5) | After layer B2 |
| New tokens in `@hq/ui` (guide, board, connector, motion roles) | Layer B1 owns tokens | Propose the module-local `--hqd-*` values for promotion |
| Group resize, touch and pen gestures, presence | Out of scope this round | — |

## 21. Tests to add or keep

Keep every existing Design test green, and the Design section jobs (inventory, each `Design section (<id>)`, `Design sections`). Do not edit `modules/design/flows/test/model.test.ts`, which belongs to the test-suite owner. Add:

1. **Placement:** the next-free-slot function (pure) for an empty artboard, a crowded one, a full one (falls outside, with the message), no artboard, and hidden items counted. The `batch` edit adds N items as one history entry and one Undo.
2. **Threads derivation:** exact version match only; duplicates go to the nearest placement; back, exit and broken stubs; an unplaced target becomes the "not on board" stub; a version mismatch draws no thread and shows the hint.
3. **Connect:** writes through `repository.save` with `addHotspot`; adds the target screen when it is missing; the multi-flow ask writes nothing until a choice is made; validation refusal writes nothing; keyboard connect reaches the same write.
4. **Undo log:** cross-store order; a flow undo is refused when the digest changed; redo.
5. **Retarget:** keeps animation and duration; pick-on-board adds the screen first.
6. **New pure operations** (`removeHotspot`, `relabelHotspot`, `setHotspotRect`, `reorderScreens`, `replace-ref`, `move-to-index`, `batch`): each returns a validated document or the same object when nothing changed.
7. **Label placement pass** (pure): priority, slot fallback, hiding, and that the selected label always places.
8. **Keyboard:** a Space press without pointer movement still activates; Space plus drag pans and does not activate; `Alt F10`, `Shift F10`, `?` and `Shift M`; no binding duplicates an existing one.
9. **Player:** live preview is disabled with the reason when `onOpenLive` is absent; hotspot letters plus the list; `Backspace` goes back along links; step motion uses translate only (assert the keyframes have no `opacity`).
10. **Compare:** step-along pairing (B = the flow's version, A = the newest earlier one, or the empty state); the swipe slider's role and value text; the difference function on synthetic ImageData; the disabled reason for size mismatch.
11. **Components:** specimen state availability from `PropSpec`; the hatched cell for a missing state; the frame cap.
12. **References:** focus returns to the card after the lightbox; the graph's five availability labels.
13. **Review loop:** the payload round trip restores selection; the missing-placement message; nothing is sent by navigating.
14. **Static CSS checks across `modules/design/**`:** no `filter`, `opacity`, `mix-blend-mode`, `transition` or `animation` on selectors that match `[data-hq-content]`; no raw `ms` durations; a `forced-colors` block in each new component stylesheet; no `style=` in markup strings.
15. **Visual evidence** in the real app via `tools/dev-preview` with the sample workspace: board, multi-select, drag, connect, Flows (four views), Compare (four modes), component specimen, graph, each at 1440 × 900 light and dark and at 760 × 560, plus one forced-colours capture. Happy-dom tests cannot prove pixels or timing. Say so in the pull request.

## Owner decisions this spec assumes

| # | Default built here | Change if the owner decides otherwise |
| --- | --- | --- |
| D1 | No onion skin | Add a derived, fenced overlay mode to Before/after |
| D2 | Derived threads only | Board links wait for a schema proposal |
| D3 | Dragging between screens writes a hotspot to the flow | Board drag opens Flows with the pair preselected instead |
| D4 | Player stays a separate view, with translate-only step motion and fade shown as a cut plus chip | Camera travel, or keep today's opacity slide |
| D5 | Board focus inside Design chrome | Full-bleed frame after layer B2 |
| D6 | One neutral thread colour, with the accent for the focused or selected flow | Per-flow hues after B1 palette fields |
| D7 | Re-pin as one undoable replace | "Place v3 beside v2" only |
| D8 | No notes, groups or board comments | Commission storage |
