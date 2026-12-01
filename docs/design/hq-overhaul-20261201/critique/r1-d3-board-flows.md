# Round 1 critique: D3 Design board, flows, compare, components and references

Artifact Type: work-note
Artifact ID: note.hq-overhaul-r1-d3-critique
Purpose: Flow-by-flow comparison of the two round 1 directions for D3, with a recommendation, open owner decisions and defects.
Governing artifact: note.hq-design-overhaul-20261201
Owner: lane OV-F3 (flow review, Opus 5.5 xhigh)
Authority effect: none

Compared: `variations/d3-board-flows/opus-r1/` ("Drafting Table", refined) and `variations/d3-board-flows/fable-r1/` ("Threadline", bolder).
Companion files: [build spec](r1-d3-build-spec.md), [round 2 brief](r1-d3-round2-brief.md), `r1-d3-critique.json`.

## Verdict

**Build on Drafting Table (Opus) and merge eleven named ideas from Threadline (Fable).**

Drafting Table matches the structure the Design builder is already following. Most of it can be built inside `modules/design/**` with today's stores. Its Outline view, its compare roles and its honest missing-cell and error states are the best work in either direction. It has one structural miss: its Connector tool draws board-only links that need a new arrangement schema, and it never lets a user connect two screens *into a flow*.

Threadline has the right model for flows on the board. Its threads are derived, nothing is stored on the board, and dragging between screens writes hotspots into the flow through the existing `addHotspot` and `retargetHotspot`. It also has the better compare timeline, component specimen and live-preview honesty. As a whole it is not adoptable now. Its full-bleed page frame depends on navigation that is still changing. Its flow hues need palette fields outside the Design cone. Three of its claims are not true of the data: "same pair, next screen", "changing either version updates both flows", and change kinds such as "Moved up 110 px".

The merge list is in [Recommendation](#recommendation). The riskiest choices stay open for the owner, each with a default.

## What this review covers and what it does not

- I read both `rationale.md` files, `variations/BRIEF.md`, the D3 brief in `synthesis/variation-briefs.md`, the Design sections of `synthesis/design-synthesis.md` (1.5, 3, 4 D3, 5, 6, 7), `baseline/summary.md` and the Design journeys J2–J7, J21 and J22 of `baseline/flow-walk.md`, and `research/top-patterns.md`.
- I opened 19 of the 48 Opus renders (18 light, plus `canvas-dark`) and 19 of the 50 Fable renders (17 light, plus `board-dark` and `board-dark-harbor`). Those are the screens each flow below depends on. I did not open Opus `compare-strip`, `references`, `sheet-canvas`, `sheet-connectors` or any other dark or Harbor render. I did not open Fable `components`, `compare-side`, `sheet-*` or any other dark, Slate or Sage render. Findings about those come from the rationale text only. Dark-mode findings rest on three renders.
- I checked the model and kit claims against `modules/design/**` at this branch's base. Results are in [Claims checked against source](#claims-checked-against-source).
- Both directions are static mock-ups. Nothing was dragged, timed or read by a screen reader. Neither producer rendered a 760×560 window or a forced-colours view, so I judge those from the written rules only.
- I am an Opus model judging an Opus and a Fable direction. Each judgement names its evidence so it can be checked.

## The two directions in one paragraph each

**Drafting Table** keeps today's page: Review section list and Layers in the left sidebar, a toolbar row, the board in the middle and one 320px inspector on the right. One selection grammar runs everywhere: a ring with 8 handles, a contextual toolbar that flips below when crowded, and a selection-aware inspector. A saved flow has five projections: board path, map, storyboard, outline (the keyboard twin of the map) and player. Compare gains Baseline and Candidate roles, a version picker, numbered difference outlines, a derived onion skin, strip and matrix. Free board links and notes are new arrangement data.

**Threadline** makes the board full-bleed under floating chrome: a header with one chip per flow, a bottom tool dock, a zoom cluster with altitudes and minimap, a floating inspector and Layers. A flow is a coloured thread with numbered beads. The same thread appears on the board, on a transit-style Map of every flow and in Play, where the camera walks the thread. Dragging between screens writes a hotspot to the flow. Compare gets a version rail with A and B pins, Difference with a change list and hard blink, "same pair, next screen", and a fenced overlay. Components get a variants × states specimen sheet.

## Flow walk-through

Each flow is walked as a user would walk it. "Better" names the stronger answer; the merge takes it unless stated.

### 1. First open, with a sample workspace

| | Drafting Table (Opus) | Threadline (Fable) |
| --- | --- | --- |
| What you see | No sample is designed. The empty board says "Start this board" with Add screens, Place a flow and Import, plus `N` note, `F` artboard and `?` hints (`states-a`). | No sample is designed. The empty board shows three numbered outlines joined by a thread, then "Nothing on this board yet" with Add item, Import screenshots and Paste (`states-1`). |
| Gaps | Today, Design in example mode has no captures, compare dead-ends, and import needs a native dialog (baseline J2, J4–J6). "Import" and "Drop screenshots anywhere" are offered without saying they are unavailable in this build. Notes are not backed. | Same capability gap for Import. Paste needs a copy source the board does not have. |

**Better: Threadline's empty board, because it teaches the thread idea.** Neither direction answers the real first-open problem: a sample workspace with captures, a flow, two versions to compare and a component. The build spec defines it, labelled "session only".

### 2. Add and place captures (today they stack)

| | Opus | Fable |
| --- | --- | --- |
| Steps | `A` or Add. Picked screens land in the next free slot of the focused artboard with a 28ms stagger. A toast says "Added 3 screens · Undo". | `A` or the accent `+` in the dock adds a version, reference, component or note. |
| Feedback | Toast with Undo; live-region text is specified. | Not specified. The rationale never says where a new item lands. |

**Better: Opus.** It is the only direction that fixes baseline issue 10. The cause is confirmed in source: `canvas/src/view/Toolbar.tsx:89` places every item at the viewport centre. Two details are still missing: what happens when the artboard is full, and adding three items as **one** undo step (the controller commits one history entry per edit today).

### 3. Select, multi-select and marquee

| | Opus | Fable |
| --- | --- | --- |
| Single | 1.5px hover ring; selected ring and 8 handles; contextual toolbar above, or below when the 44px above is taken. | 2px accent ring 4px outside, eight 8px handles with 24px hit areas, toolbar 27px above. |
| Multi | A group box with handles and thin rings on members. The inspector shows Bounds, Align, Distribute with an exact-gap field, Tidy up, and "Compare Hero v1 with Hero v2" or "Make a flow from 2 screens". | One union box at exact bounds with corner handles. The toolbar starts with the count ("3"). Toast "Aligned 3 items to top · Undo". |
| Marquee | Accent-soft fill. | 1px accent rectangle, no fill, select on touch. That matches the controller, which selects items on intersection and artboards only when fully contained. |
| Problems | `canvas-multi` shows a context menu, an Align flyout, the flipped toolbar and the inspector at once (self-noted). The Bounds field says "H Mixed", but a union box has one height. | Layers mixes stacking order with flow step numbers in one list (see F11). |

**Better: take Fable's union box, count chip and unfilled marquee, and Opus's flip rule, cross-surface actions and gap field.** An unfilled marquee also keeps the "never tint a capture" rule, since a translucent fill over a capture changes how it looks.

### 4. Move, align, distribute, group

| | Opus | Fable |
| --- | --- | --- |
| Drag | The card lifts by a shadow step and −2px. A dashed origin ghost stays behind. Guides use a new measure hue, and equal gaps show "24 / 24" badges. The inspector updates live with "nothing is saved until you drop". Modifier hints appear only during the drag. | The shadow lifts and the capture does not scale. A ghost stays at the origin. Guides use an orange guide hue with gap pills. A readout says `x 840 y 1010 · top = Note · gaps 80`, naming what the item aligned to. |
| Align and distribute | Toolbar, context menu and inspector, plus Tidy up and Frame selection. | Toolbar and inspector, with an Undo toast. |
| Group | Not offered. Frame selection is a composite over `add-artboard`. | Offered as `Ctrl G` with no store behind it. |

**Better: tie.** Take Fable's readout, which names the alignment target, and Opus's live-region sentence ("Moved Fernwood to 800, 1056. Snapped to Atlas, 24px gap"). Grouping has no arrangement field, so it is excluded. Opus draws the X and Y fields with focus rings during a pointer drag, which reads as two focused inputs (O8).

### 5. Connect two screens into a flow by dragging

| | Opus | Fable |
| --- | --- | --- |
| Gesture | Connector tool `C`; anchors on hover; a dashed ghost line; the target rings; on release the link draws on and a label field opens. | Connect tool `C`; anchors and existing hotspots (lettered outlines) on hover; a rubber band; on release the thread draws and a popover sets target version, transition and duration. Undo is on the popover. |
| What is written | A **board-only** link (`arrangement` v2 `links[]`). Flow links are separate and read-only on the board. "Make a flow from 2 screens" is a button, not the gesture. | A **hotspot in the flow** through `addHotspot` and `retargetHotspot` (`flows/src/editor.ts`). Nothing is stored on the board. |
| Gaps | Needs a schema version and codec migration (self-noted). Does not answer the task. | When the drag starts from a card edge rather than a hotspot, no hotspot area exists, yet `Hotspot.rect` is required (F2). The rationale does not say what happens when the source screen is in two flows or in none, or when the target is not yet in the flow. |

**Better: Fable, decisively.** Its semantics answer the user's job without a schema change. The build spec closes F2: an edge start writes a "whole screen" area that the popover flags, with a Draw area action. It also defines the multi-flow question, the add-target-as-screen write and one Undo across the canvas and flow stores.

### 6. Fix a broken hotspot target

| | Opus | Fable |
| --- | --- | --- |
| Finding it | Flow board: red stub with an unlink icon and "no screen". Outline: inline "Choose target" on the row. Inspector: Flow issues with Choose target. | Board and map: red dashed "Missing screen" stub. The header chip carries "⚠ 1". The flow side panel says "Gift card has no target" with Retarget. |
| Fixing it | Outline inspector: Retarget. The hotspot rectangle is shown in source CSS pixels. | Retarget beside the problem, or drag the thread end. |
| Gaps | The Retarget picker itself is not drawn in either direction. | Same. |

**Better: Opus's Outline for the keyboard path, plus Fable's header problem count and draggable thread end.** The build spec draws the picker: flow screens, Back, Leave the flow, and Pick on board.

### 7. Play a flow

| | Opus | Fable |
| --- | --- | --- |
| Where | Flows › Player, a separate view. | The Play lens on the same board. The camera travels along the thread (520ms) and neighbours peek in. |
| Controls | Start, Previous, Next, Back along links (Backspace), Hotspots (`H`), progress bar, filmstrip with → and ↺ joins, playback history. | Start, previous, play, next, a bead-line transport, a step list on the left, a run log. |
| Hotspots | Labelled on the capture ("Pay now → Confirmation"). Labels cover captured text, for example over the logo. | Outlined with letters on the capture, and listed with destinations on the right. |
| Live preview | "Show this page in the live preview" is enabled in the transport and the inspector, and `L` is bound. | Disabled with the reason ("needs a preview of `storefront @ 4f2a91c`. None is open.") and an "Open that preview" action. |
| Honesty | The evidence label is verbatim. | The evidence label is verbatim, plus "Static captures · 1440 × 900 · shown at 47%". |

**Better: Opus's player structure with Fable's honesty.** Take the letters-plus-list hotspots, the disabled live-preview state and the scale chip. The code offers live preview only when a preview of the exact source is open (`flows/src/views.ts:279`), so Opus's enabled button breaks a guard (O2). Camera travel moves captures across the board on every step. It is an owner decision (D4); the default is no.

### 8. Compare two versions, then step along the flow

| | Opus | Fable |
| --- | --- | --- |
| Opening | From the card's "v3 is newer · Compare v2 and v3". Swipe opens with Baseline v2 and Candidate v3. | From the selection or the player ("Compare v3 ↔ v4"). The version rail shows A and B pins. |
| Choosing versions | A per-panel picker lists this view's versions with role badges, other views and "Live preview of v3". | Drag a pin along the rail, or use the version menu. The rail shows "v2 · image not stored". |
| Finding change | Numbered outlines over unaltered captures. The inspector lists regions by size and pixel share and says "The captures are shown unaltered". | Numbered outlines, a list with Added, Moved and Restyled, hold `Space` to blink, and J/K to step. |
| Along the flow | Not offered. | "Same pair, next screen ‹ 3 ›". |
| Overlay | Onion skin as a derived composite, dashed and tagged. Blink auto-alternates. | Fenced, hatched, labelled, with annotation and export turned off. |
| Close the loop | "Re-pin canvas card to v3". | "Annotate change 1", "Copy summary". |

**Better: Opus's roles, picker, honest regions and re-pin, with Fable's rail, hold-to-blink and step-along.** Step-along needs a rule. Versions belong to one view, and no release links Product v4 to any version of Cart (F3). The default rule is in the build spec. Fable's change kinds need a detection and matching service that does not exist (F5), so the build lists regions by number, size and share only. Auto-blink flashes captures with no user action. Hold or press is safer and equally fast (O6).

### 9. Inspect a component's variants, states and where it is used

| | Opus | Fable |
| --- | --- | --- |
| Layout | A 160% stage on a fixed checker, a variant strip, a forced-state row for the selected variant, a typed props inspector, tokens used, and a preview scheme independent of HQ appearance. | A specimen matrix: variants down, states across, every cell a sandbox render. A hatched "no busy state" cell. Props of the selected cell, forced state, tokens, revisions, motion. |
| Usage | "Used on: 3 cards on 2 boards", with "r3 is newer" where a card pins r2. That is knowable from canvas placements. | "Used in 9 screens, 2 flows". No record links a capture to the components it shows (F6). |

**Better: Fable's matrix with Opus's usage scope.** The matrix shows gaps that one preview hides. Forced hover, focus and pressed states need a hook inside the `sandbox="allow-scripts"` frame. Each cell is its own frame, so the build spec mounts cells lazily and caps how many run at once.

### 10. Follow a reference

| | Opus | Fable |
| --- | --- | --- |
| Graph | Site and app hubs, page and screen thumbnails, flows as numbered sequence links, accent pin badges. The subject panel has a capture timeline (observed, agent-reported, imported, superseded), anchors, rating and pin purpose. | The same shape, plus an explicit "Autumn launch · This project" node with dashed pin edges, and a legend of the five availability labels with what each means. |
| Out of the graph | Show in library, Place on canvas, Unpin. | Place on board, Open source, Compare captures, Locate file. |

**Better: merge.** Take Opus's subject panel and Fable's project node and availability legend. The five labels match `references/src/graph-contract.ts:100` exactly. "Open source" opens the browser, which is an effect outside HQ. It must say so, and it is only offered when the shell exposes that action.

### 11. Request or annotate a review, then get back to the board

Neither direction designs this. Opus has a Comment button and annotation letters (A, B) drawn on the capture. Fable has a Comment tool and "Annotate change 1" in Compare. Neither shows the route to Requests or Annotations, the wording that nothing was sent, or the return to the same board, camera and selection. Baseline issue 4 is exactly this dead end. The build spec defines the return path through the existing section payloads and canvas session.

### 12. Undo

Both put Undo on every toast. Opus also shows Undo and Redo buttons with a disabled state; Fable puts them in the dock. Only Fable writes to a second store from the board (connect writes to the flow), and it covers that with Undo on the popover, not with `Ctrl Z`. A user who connects and then presses `Ctrl Z` would undo the last arrangement edit instead. The build spec defines one board action log across both stores. Each flow undo is guarded by the flow's digest.

### 13. Keyboard only

| | Opus | Fable |
| --- | --- | --- |
| Strengths | The Outline view is a full keyboard twin of the map. Shift+F10 opens the context menu. The toolbar is a `role="toolbar"` with roving focus. The swipe divider is a `role="slider"` with value text. A live region is specified. | Connect by keyboard: `C`, then arrows or Tab to choose a target, Enter to confirm. J and K step changes. The shortcut sheet is not modal. |
| Conflicts | Hold Space to pan, but Space already selects the focused item (`canvas/src/input.ts`). F6 to the toolbar, but F6 already cycles shell regions. `Ctrl Alt T` (Tidy up) opens a terminal on common Linux desktops. | Hold Space to pan has the same conflict. `Ctrl \` is repurposed for Layers, but Design chrome (or the shell, when hosted) owns it for the sidebar. `M` is Comment with no store behind it. Tab walks "flow order first", which changes today's reading order. |

**Better: Opus's Outline and announcements with Fable's keyboard connect.** The merged key map in the build spec resolves each conflict.

### 14. Small window, 760×560

Neither direction draws it. Fable says so plainly ("Small windows are not designed"). Opus does not mention it. At 760×560 the Design content area is about 696 × 476px. Opus's three columns cannot all fit. Fable's header, dock, zoom cluster, minimap and floating inspector would cover most of the board. The build spec sets a priority order. Round 2 must render it.

### 15. Forced colours

Both write rules and render none. Opus: `CanvasText` borders, `Highlight` for selection and the played path, `Mark` for guides (`src/10-app.css`). Fable: threads in `CanvasText`, broken links in `Mark`, beads as solid `CanvasText` chips, so flows lose their hue and rely on names and numbers (`threadline.css:576`). Neither keeps captures out of colour forcing: their wells need `forced-color-adjust: none`. Design has no `forced-colors` rules today. The build spec merges both sets.

### Cross-cutting

- **Label collision on dense boards.** Fable admits it has no collision handling ("hide when it does not fit"). Opus's storyboard pills already overlap card corners, and its player labels cover captured text. The brief's rule that items under 72 × 56 screen pixels show no text is restated by neither. Fable keeps labels and beads down to 30px wide, and puts beads on tiles at Overview. The build spec has a single priority-ordered placement pass.
- **Motion.** Both stay close to the token scale. Opus's two proposed roles are aliases of `slower` (360ms) and `slow` (240ms). Fable proposes 520ms and 420ms, which are off the scale. The existing player fades the capture wrapper (`flows/src/views.ts:313`). Both producers' "never fade a capture" rule would remove that fade, so it is part of D4.
- **Content security policy.** Fable's gallery has no `style` attributes. Opus's built gallery has about 315, generated by its scripts, so its CSS does not port directly (O11).

## Claims checked against source

| Claim | Result |
| --- | --- |
| Hotspots can be written without a schema change (Fable) | **True.** `addHotspot` and `retargetHotspot` are pure operations in `flows/src/editor.ts`. No UI calls them today. `FlowRepository.save` validates before writing. The example workspace already has an in-memory flow repository (`app/compose/fake-workspace.ts`). A `Hotspot` requires `label`, `rect` (source CSS pixels) and `transition`. |
| Threads can be derived by exact version (Fable) | **True.** A placement's `ref.revision` is the VersionId for project views (`canvas/src/contract.ts`). `Screen.versionId` is exact and never "latest". |
| Board links and notes need arrangement v2 (Opus) | **True.** `CanvasArrangement` v1 has artboards and items only. Groups need the same change. |
| Re-pin a card to a newer version (Opus) | **Needs a controller change, not a schema change.** "No operation ever changes a placement's `ref`" (`canvas/src/arrangement.ts`). Re-pin is a user-initiated replace: remove plus add at the same frame, in one undo step. |
| Space and Backspace are free on the board | **False.** Space and Enter activate the focused item, and Delete and Backspace remove (`canvas/src/input.ts`). |
| Live preview can be offered from the player at any time (Opus) | **False.** It is offered only with an open preview bound to the flow's exact source (`flows/src/views.ts:279`). |
| Player steps follow a saved order | **True.** Arrow keys step the saved screen order (`stepTarget`), and the filmstrip marks forward, back and order-only joins (`stripJoins` in `presentation.ts`). Fable's "drag to reorder" steps therefore reorders `screens`. That needs a new pure operation but no schema change. |
| The full-bleed board is a shell change (Fable) | **Mostly false.** The Design sidebar and the right-hand "Inspector" (location, appearance, key list) are rendered by `modules/design/ui/src/view/DesignChrome.tsx`, not by the shell. Collapsing them on the board and showing the canvas inspector there is inside the Design cone. Only hosted navigation (`useModuleNavHost`) and moving the section list into the tab row depend on the shell. |
| Snap guides use the danger colour | **True.** `canvas/src/view/canvas.css:150`. |
| Five availability labels (Fable) | **True.** `present`, `no-image`, `blob-missing`, `source-unavailable`, `missing-at-source` (`references/src/graph-contract.ts:100`). |
| Component states can be forced | **Unproven.** The sandbox runs `sandbox="allow-scripts"` srcdoc (`components/ui/SandboxFrame.tsx`). Forcing `:hover`, `:focus` and `:active` needs a hook inside that document. |
| The new `@hq/ui` kit is available | **Not at this base.** `packages/hq-ui/src/components/` has Button, Dialog, Menu, Tabs, Toast, Splitter and StateView. SegmentedControl, Chip, Tooltip, Popover, Sheet, fields and `useRegisterCommands` arrive with layer B1. |

## Recommendation

**Base: Drafting Table (Opus).** Reasons, in order:

1. It refines what the builder already has (the interim Drafting Table structure) instead of replacing the page frame.
2. Apart from board links and notes, which are both excluded, it fits inside `modules/design/**` and today's stores.
3. Its Outline, Storyboard, compare roles, matrix and state copy are complete and honest. Each error says what was and was not changed.
4. It keeps today's keys, rail, sidebars and inspector width, so nothing a current user knows moves.

**Merge these from Threadline (Fable), exactly:**

1. **Derived flow threads on the board, with step beads.** Exact version match, nothing stored. Back, exit and broken stubs. They replace Opus's flow-link projection and its free board links.
2. **Connect by drag writes hotspots to the flow**, with the popover (target, transition, duration), Undo, and keyboard connect. This replaces Opus's Connector tool. The build spec closes the edge-start, multi-flow and missing-target gaps.
3. **Flow chips in the board toolbar** with a problem count, and **focus a flow**: out-of-scope items become dashed outlines with labels, and their pixels are removed, not dimmed.
4. **A drag readout that names the alignment target** (`top = Note · gaps 80`).
5. **Unfilled marquee and a union box with a count chip.**
6. **Hotspot letters on the capture, with destinations listed beside the stage**, instead of labels drawn over captured text.
7. **Live preview disabled with the reason and "Open that preview"**, plus the "shown at N%" scale chip in the player.
8. **The compare version rail** with A and B pins and "image not stored" ticks, **hold `Space` to blink** (no auto-blink), **J/K through regions**, and **step along the flow** under the pairing rule in the build spec.
9. **The component specimen matrix** (variants × states, hatched "no … state" cells, props of the selected cell). Usage stays scoped to boards.
10. **The reference graph's project node with pin edges, and the five-label availability legend.**
11. **Mock discipline:** no `style` attributes, and labels and beads drawn in screen space.

**Keep from Opus, over Fable:** next-free-slot placement with a batch Undo toast; the flip rule for the contextual toolbar; the context menu (shortened, see O9); cross-surface actions ("Compare v1 with v2", "Make a flow from 2 screens", "Play from here", re-pin); Outline, Storyboard and the per-flow Board view in Flows; the Player as its own view; Baseline and Candidate words on the A and B roles; numbered regions with size and share; Matrix with honest missing cells; per-surface empty, loading and error states that name the next step; the live-region sentences.

**Drop or defer:** free board links and notes (arrangement v2); groups and board comments; the multi-flow transit Map lens (round 2 may show it as a derived view); Play camera travel; per-flow hues, until palette fields exist (D6); onion skin, pending D1; change classification words; component usage in screens and flows; the 520ms and 420ms tokens; moving the Review section list into the tab row.

## Open owner decisions

Each has a recommended default. The build spec follows the default until the owner says otherwise.

| # | Decision | Options | Recommended default | Why |
| --- | --- | --- | --- | --- |
| D1 | Onion skin in Compare | (a) Not at all. (b) A derived, fenced composite: a separate `<canvas>` marked `data-hq-derived`, never `data-hq-content`, labelled "Derived overlay — not a capture", with annotation and export off. | **(a) for this build.** Revisit (b) after Swipe, hold-to-blink and Difference have been used. | Both producers flag it as outside the capture invariant. The other three modes do the job without blending captures. A derived image is easy to mistake for evidence when screenshotted. |
| D2 | Links on the board | (a) Derived flow threads only, with no schema change. (b) Also free board links as arrangement v2 `links[]` (Opus). | **(a).** Propose (b) separately on the coordination issue with a codec migration plan. | The user job ("what leads where") is answered by flows. Free links add a second link kind people will try to edit as flow links (Opus risk 4). |
| D3 | Does dragging between screens on the board edit the flow? | (a) Yes: it writes a hotspot, adding the target screen when needed, with a popover and Undo. (b) No: the board only opens Flows with the pair preselected. | **(a)**, with "Saved to Checkout" in the popover and toast, and one `Ctrl Z` across both stores. | It is what users expect from a design board. The write is a validated flow save with an exact version, so nothing is guessed. |
| D4 | Play motion | (a) The Player stays a separate view. Steps use a wrapper translate only (push, pop, modal, dismiss), with no opacity on the capture wrapper. The flow's `fade` shows as a cut plus a "Fade · 240 ms" chip. Reduced motion cuts. (b) Camera travel along the thread on the board (Fable, 520ms). (c) Today's slide with opacity. | **(a).** "Show on board" re-centres the camera with the existing ease. | It removes the only fade of captures still in the player. Camera travel moves every capture on screen at each step. A strict reading of the invariant rules it out, and it needs an off-scale duration. |
| D5 | Full-bleed board | (a) Board focus inside the Design cone: on the Canvas section the Design sidebar starts collapsed, the canvas inspector *is* the Design inspector, and zoom and minimap float. (b) Fable's frame: section list in the tab row, project scope folded, every panel floating. | **(a).** Revisit (b) after layer B2's hosted navigation lands. | (a) gets about 1,060px of board at 1440 wide with no shell dependency. (b) moves navigation that B2 is changing now. |
| D6 | Flow identity colour | (a) One thread colour for every flow, with flow name chips and step numbers; the focused or selected flow uses the accent. (b) Per-flow hues (Fable's five), with per-palette overrides. | **(a) for this build. (b) once layer B1 adds per-palette categorical fields.** | Per-flow hues need fields in `packages/hq-ui/src/palettes.ts`, which is outside the Design cone. The four dark accents already collide with two of the five hues (Harbor teal, Warm Graphite apricot). The rose hue sits next to danger red in both themes. |
| D7 | Re-pin a card to a newer version | (a) Yes: one undoable replace (remove plus add at the same frame). (b) No: only "Place v3 beside v2". | **(a).** | It closes the compare loop that both directions want. The canvas still never rebinds on its own; the user asks for it. |
| D8 | Notes, groups and comments on the board | (a) Not in this build. (b) Commission storage: a notes provider, a group field, board comment threads. | **(a).** Annotations remain the place for comments, linked from the card. | Each needs a store. None is required to fix the baseline problems. |

## Defects

Severity: **high** blocks adoption of that part; **medium** must be fixed in round 2; **low** is polish.

### Drafting Table (Opus)

| # | Severity | Defect | Evidence | Fix |
| --- | --- | --- | --- | --- |
| O1 | high | The Connector tool writes board-only links that need arrangement v2. Dragging between screens never creates a flow link, so the user cannot "connect two screens into a flow". | `canvas-connect`; rationale 3.2 and 3.6 | Replace with merge item 2. |
| O2 | high | "Show this page in the live preview" is enabled in the player transport and inspector, and `L` is bound, with no exact-source check. | `flow-player`; `flows/src/views.ts:279` | Disabled with the reason and "Open that preview" (merge item 7). |
| O3 | medium | Key conflicts. Hold Space to pan clashes with Space selecting the focused item. F6 to the toolbar clashes with the shell's region cycling. `Ctrl Alt T` opens a terminal on common Linux desktops. `Ctrl Shift L` and `Ctrl Shift H` are new bindings for actions the context menu already holds. | `shortcuts`; `canvas/src/input.ts` | Use the build spec key map. |
| O4 | medium | Notes appear in the hero board, the Layers list, the empty state (`N` note) and the tool group, but have no store. | `canvas`, `states-a` | Remove from the build (D8). |
| O5 | medium | Two error states imply records that do not exist. "Kept on this device and retried every 30 s… Nothing is lost if you close the tab" implies a durable outbox. "Removed from the flow on 28 Nov" implies a flow edit history. | `states-a` | "Your last N edits are kept in this window", with Retry. "Cart is no longer in this flow." |
| O6 | medium | Blink alternates automatically. The interval is 500ms in the motion table and 600ms in the inspector. | `compare-overlay`, rationale 5 | Hold `Space` to show A, press `B` to toggle. No auto mode. |
| O7 | medium | The multi-select Bounds shows "H Mixed". A union box has one height. "Mixed" belongs to per-item fields. | `canvas-multi` | Show the union's height. Mark per-item fields "Mixed". |
| O8 | low | During a pointer drag the X and Y inspector fields draw focus rings. | `canvas-drag` | Highlight changing values without a focus ring. |
| O9 | medium | The context menu has 15 entries, and the self-critique says it is busy. | `canvas-multi`, rationale 9 | Drop Cut and Copy (keyboard only). Move Compare into the toolbar. Group the rest. |
| O10 | medium | Labels collide. Player hotspot labels cover captured text. Storyboard transition pills overlap card corners. | `flow-player`, `flow-storyboard` | Letters on the capture, destinations in a list. Use the build spec collision pass. |
| O11 | low | The gallery has about 315 `style` attributes generated by its scripts, so its CSS does not port under `style-src 'self'`. | `index.html` | Write geometry through CSSOM in the mock, as Fable does. |
| O12 | medium | No 760×560 and no forced-colours render. | renders list | Round 2. |
| O13 | low | Empty states offer Import, "Drop screenshots anywhere", "Import source" and "Capture in live preview" without saying when they are unavailable. In example mode they all are. | `states-a`, `states-b`, `compare-matrix`; baseline J5, J6 | Keep them visible but disabled with the reason (brief: "Unavailable tools stay visible and say why"). |
| O14 | medium | Captions scale with zoom (10.5px at 42%), and 25–40% is the weakest band (self-noted). The 72 × 56 no-text rule is not restated. | rationale 8.6 | Screen-space captions with thresholds (build spec). |

### Threadline (Fable)

| # | Severity | Defect | Evidence | Fix |
| --- | --- | --- | --- | --- |
| F1 | high | The full-bleed frame moves the Review section list into the tab row and folds the project scope into it, which is navigation B2 is changing. At 760×560 the floating header, dock, zoom cluster, minimap and inspector have no priority order (self-noted). | `board`, rationale 2 and 9 | D5 default; narrow priority in the build spec. |
| F2 | high | A drag that starts from a card edge creates a link with no hotspot area, but the model requires `rect`. | `board-connect`, rationale 3.2; `flows/src/contract.ts` | A "whole screen" area flagged in the popover, plus Draw area (build spec). |
| F3 | high | "Same pair, next screen" has no rule. Versions are per view, and nothing links Product v3/v4 to any version of Cart. | `compare-*` | B = the version the flow pins for the next screen; A = the newest earlier version of that view. Both are labelled (build spec). |
| F4 | high | The Map says "Shared screens: Payment, Confirmation — Changing either version updates both flows". Versions are immutable, and each flow holds its own screen records. | `flow-map` | "Both flows use Payment v5. Re-pinning one flow does not change the other." |
| F5 | medium | The Difference list claims Added, Restyled and Moved, and details such as "Moved up 110 px". A pixel diff cannot know these. | `compare-diff` | Regions by number, size and share only, with classification excluded. |
| F6 | medium | "Used in 9 screens, 2 flows". No record links a capture to the components in it. | `component-detail` | "On boards" only, from placements. |
| F7 | medium | Group, Note and Comment tools are in the dock, `Ctrl G` and `M` are bound, and none has a store. | `board`, `board-shortcuts` | Remove (D8). |
| F8 | medium | `Ctrl \` is repurposed to toggle Layers on board views. Design chrome, or the shell when hosted, owns it for the sidebar. | `board-shortcuts` | Layers is a canvas toggle with its own button and `Shift L`. |
| F9 | medium | Flow hues need per-palette fields outside the Design cone. Rose sits beside danger red in both themes (Gift a tin next to "Missing screen"). Ochre and the guide are still neighbours in dark (self-noted). | `board`, `board-dark`; rationale 6 and 9 | D6 default (a). |
| F10 | medium | Labels and beads never scale and persist down to 30px wide. Beads sit on tiles at Overview. Both contradict "items under 72 × 56 screen pixels show no text". There is no collision handling (self-noted). | rationale 4 and 9 | Build spec thresholds and collision pass. |
| F11 | medium | Two drag-to-reorder lists mean different things. Layers order is stacking order but shows flow step numbers ("Order here is stacking order; the numbers are flow steps"). The flow panel's "Steps · drag to reorder" edits the flow's saved order. | `board-multi`, `flow-board` | Layers shows flow membership as chips, not numbers. Step reorder lives only in Flows. |
| F12 | medium | Keyboard semantics of the Play lens on the board are unspecified. `H` is Hand on the board, the hotspot toggle has no key, and Backspace removes on the board. Is the board read-only in Play? | `flow-player`, `board-shortcuts` | The Player stays its own view (D4). |
| F13 | medium | Camera travel (520ms) and neighbour peeks move captures on every step. The 520ms and 420ms tokens are off the scale. | rationale 5 and 8.1 | D4 default; existing tokens only. |
| F14 | low | Threads are routed under floating chrome, for example "Continue to payment" behind the header in `board-drag`. | `board-drag` | Chrome yields, or threads re-route outside the reserved chrome rectangles. |
| F15 | medium | No 760×560 render. Forced colours are written only. | renders list | Round 2. |
| F16 | low | The minimap draws threads as straight lines that disagree with the board routing (self-noted). | rationale 9 | Draw no threads in the minimap; show flow membership by colour of the dots only when D6 (b) lands. |
| F17 | medium | Hold Space to pan clashes with Space selecting the focused item. Tab "flow order first" changes today's reading order. | rationale 6; `canvas/src/input.ts` | Build spec key map: Space pans only while a pointer drag happens; Tab keeps reading order, and flow order lives in Outline. |

### Both

- No sample workspace, no review-loop return path, no 760×560 window, no forced-colours render, and no rule for dense boards.
- Neither states what happens when a placement pins a different version than the flow. No thread is drawn, which is correct but reads as broken (Fable risk 4). The build spec adds an "In Checkout as v2" hint.
