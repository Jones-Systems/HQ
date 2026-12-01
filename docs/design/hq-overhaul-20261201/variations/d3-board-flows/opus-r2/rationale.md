# Drafting Table, round 2 (opus-r2)

Area D3: Design board, flows, compare, components and references. Producer `opus-r2`. This round builds on round 1's Drafting Table and moves it to the merged direction in `critique/r1-d3-build-spec.md`. It follows the Opus paragraph of `critique/r1-d3-round2-brief.md`.

Open `index.html` for the gallery (`?theme=light|dark|both`, `?palette=graphite|slate|harbor|sage`). Open `?screen=<id>` for one screen at its real size. Renders are in `renders/`. `build.sh` assembles `index.html`, `app.css` and `app.js` from `src/`. `render.sh` makes the serial headless renders, and `forced.mjs` makes the forced-colours renders.

## 1. Concept

The board stays a quiet drafting table inside Design chrome. Nothing on it is decoration, and nothing on it is invented.

- **Every line on the board is a link that already exists in a saved flow.** Threads are derived from `deriveEdges`, matched by exact version, and nothing new is stored on the board. Round 1's board-only Connector is gone.
- **Dragging from one screen to another writes into a flow.** It runs `addScreen` when the target is missing, then `addHotspot`. A popover, a toast and one Undo cover both stores.
- **Captures are never tinted, faded, scaled or blended.** All chrome over a capture is line-only: outlines, plus letter or number chips at a corner. Captions sit in screen space below each capture.
- **Unavailable actions stay visible.** Each one is disabled and says why.

The same flow appears as threads on the board, as Outline, Storyboard and Board in Flows, and in a Player. The Player's live-preview button stays disabled, with its reason, until a matching preview is open.

## 2. What changes from today, and why

| Today (baseline / source) | Round 2 | Why |
| --- | --- | --- |
| Items stack at the viewport centre (`canvas/src/view/Toolbar.tsx`, baseline `034`, `035`) | Next-free-slot placement, one batch Undo (build spec 5; round 1 design kept) | Fixes baseline issue 10 |
| A second, docked canvas inspector beside the Design inspector (baseline `032`) | One inspector that the section fills; the sidebar starts collapsed on Canvas (D5 default) | About 1,056 × 772px of board at 1440 wide, with no shell dependency |
| Flows render only a breadcrumb per view (baseline `053`) | Board threads, Player, Outline and Storyboard all read one flow | The routes exist; their bodies do not |
| `addHotspot` and `retargetHotspot` exist with no UI (`flows/src/editor.ts`) | Connect by drag and Retarget call them through `repository.save` | The user job is "connect two screens into a flow" |
| Snap guides use `--hq-danger` (`canvas/src/view/canvas.css:150`) | A measure hue, `--hqd-canvas-guide` | Danger means danger |
| Compare dead-ends with "Nothing changed" and "Nothing to compare yet" (baseline `038`–`040`) | Roles, version rail, hold-Space peek, numbered regions, step-along | Closes baseline issue 4 |
| References graph is an indented tree (baseline `140`) | Layered graph, plus the project node with dashed pin edges and the five availability labels | Matches `references/src/graph-contract.ts:100` |
| The player fades the capture wrapper (`flows/src/views.ts:313`) | Translate-only steps; fade is shown as a cut plus a chip (D4 default) | The capture invariant |

## 3. Flows, step by step

### 3.1 First open, with the sample workspace (`board`)

1. Design › Review › Canvas opens fitted to all content, with nothing selected. The toolbar starts with **Sample · session only**, and its info popover says edits are discarded when HQ closes.
2. The board has two artboards:
   - **Checkout** holds Cart, Payment, Confirmation, Payment declined and Order status. Its links include one Back, one Exit and one broken link.
   - **Home explorations** holds two versions of Home.
   - Outside the artboards are a reference, a component, and two unflowed screens (Rate your order, Promo applied).
3. Two flow chips read "Checkout 5 of 5 ⚠1" and "Gift a tin 4 of 4". Both flows use Cart → Payment and Payment → Confirmation, so those links run in two lanes 4px apart. Only one lane label places; the other appears on hover.
4. Each screen shows neutral beads (step numbers) in its label row. A screen in two flows shows two beads, in flow-chip order. Their tooltips name the flows.

### 3.2 Select, inspect, re-pin (`board`)

Selecting a screen shows these:
- a 2px ring with eight handles;
- a contextual toolbar 8px above the selection: Play from here · Compare · Lock · Request review · More;
- the inspector, in this order:
  - Position and size;
  - Version: "v2 is newer. This card stays on v1 until you re-pin it." with **Re-pin to v2** (D7) and **Compare v1 and v2**;
  - In flows: per flow, "step n of m" and the links out, as lettered rows;
  - Review: Request review… and Annotate…, with "Nothing is sent until you press Create";
  - Source.

### 3.3 Multi-select and marquee (`board-marquee`, `board-multi`)

1. A marquee drag draws a 1px accent rectangle with **no fill**. Items are selected on touch, and artboards only when fully inside.
2. On release, these appear:
   - thin member rings;
   - one union box at the exact bounds, with four inert corner handles ("Resize one item at a time");
   - a toolbar that starts with the count chip "3".
3. The inspector shows **Bounds** for the union. X and Y are editable. W 1032 and H 319 are read-only, with no "Mixed" (O7).
4. **Do more with these** offers "Compare Hero v1 with Hero v2" and "Make a flow from 2 screens", and says why both appear.
5. Right-click opens the grouped ten-entry context menu (O9): Duplicate · Copy · Paste here / Align ▸ · Distribute ▸ / Bring to front · Send to back · Lock · Hide / Zoom to selection / Remove from board.

### 3.4 Drag with a readout that names its target (`board-drag`)

1. The card wrapper lifts by −2px and a stronger shadow layer. A dashed origin ghost stays behind.
2. Guides use the measure hue. The two equal gaps show "70 / 70" badges.
3. The readout says `x 800 y 856 · top = Hero second pass · gap 70`.
4. The inspector's X and Y **tint** while they change, with **no focus ring** (O8). The note says nothing is saved until drop.
5. A modifier bar at the bottom-left appears only during the drag: Shift constrain · Alt duplicate · Ctrl place freely · Esc cancel.
6. The live region says, on drop: "Moved Fernwood to 800, 856. Top aligned with Hero second pass, 70 pixel gap." On Esc it says: "Move cancelled. Nothing changed."

### 3.5 Focus a flow (`board-focus`)

Clicking the Checkout chip does this:
- Checkout's threads and beads switch to the accent.
- Gift a tin's threads drop to 28% stroke opacity. That is chrome only.
- Every card outside Checkout becomes a dashed outline with its caption, and its capture is **unmounted, not dimmed**.
- The camera does not move. Esc or the chip leaves focus.
- The inspector lists the steps read-only and says "Reorder steps in Flows › Outline", which keeps critique F11 closed.

### 3.6 Connect two screens into a flow (D3 default)

1. **Arm** (`connect-drag`). With Connect (`C`), or Alt held in Select, hovering Confirmation shows:
   - four 12px anchors;
   - its existing hotspot as a lettered outline (A, Track order), with a port dot.
2. **Drag.** A dashed rubber band follows the pointer.
   - Rate your order is a valid target. It shows a halo, and its nearest anchor fills.
   - Over the Fernwood reference, the cursor is not-allowed and the tooltip says "References can't be part of a flow".
3. **Which flow?** (`connect-ask`). Confirmation is in two flows, so a popover asks "Add this link to which flow?" with one row per flow. Nothing is written until a row is chosen.
4. **Write** (`connect-saved`). One validated save does two things:
   - Rate your order joins Checkout as step 6, through `addScreen` at the target placement's exact `ref.revision`;
   - `addHotspot` adds the link, with push at 240ms and the label "To Rate your order".
5. **Popover:**
   - From: Confirmation · **Whole screen**, flagged "Started from the card edge, so this link covers the whole screen. **Draw area** to choose the button it belongs to." (critique F2);
   - To: read-only;
   - the line "Rate your order was not in Checkout, so it was added as step 6";
   - Label, Transition (all six animations), Duration;
   - footer: "Saved to the flow." with Undo and Done.
6. **Confirmation.** The toast says "Linked Confirmation → Rate your order in Checkout · Undo". The live region says "Linked Confirmation to Rate your order in Checkout. Push, 240 milliseconds."
7. **Undo.** One `Ctrl Z` removes the link and the added screen. It is guarded by the flow digest, and the refused case is drawn in `states`: "Checkout changed since this link was made. Nothing was undone."

### 3.7 Fix a broken link (`retarget`, `retarget-pick`)

1. The broken stub on Cart is red, dashed (6 3), with a warning icon and "No screen · Apply promo". Clicking its pill opens "Where should 'Apply promo' go?". The options are:
   - the flow's screens, with thumbnails and routes;
   - Back;
   - Leave the flow… (a URL, recorded and never opened);
   - **Pick on board**.
2. Pick mode puts a halo on every valid screen and shows a target cursor. A banner says "Pick a screen for 'Apply promo' · Esc to cancel".
3. Promo applied is not in Checkout yet, so picking it runs `addScreen` first and then `retargetHotspot`, keeping push at 240ms. The toast says "Apply promo now goes to Promo applied · Undo".

### 3.8 Keyboard connect (`connect-keys`)

1. With Payment selected, press `C`. A banner says "Connecting from Payment. Tab or arrows: next target · Enter link · Esc cancel".
2. A target ring moves through valid screens, nearest first. The live region announces "Target 3 of 7: Rate your order, version 1. Not in Checkout or Gift a tin."
3. Enter leads into the same question and popover as the pointer flow.

### 3.9 Play a flow (`player`)

- The evidence label reads verbatim: "Web approximation — prototype playback, not native evidence". Beside it is a right-aligned chip: "Static captures · 1280 × 800 · shown at 56%".
- The step chip, "2 / 5 · Payment · Default", sits outside the capture.
- **Hotspots are letters on the capture** (A, B, C, as 1px outlines with corner chips). Destinations are listed in the inspector ("A · Pay now → Confirmation · push 240"), so no text covers captured content (O10).
- **Show in live preview is disabled** in both the transport and the inspector. The reason reads "Needs an open live preview of `storefront @ 4f2a91c`. None is open.", and **Open that preview** sits beside it (O2). This keeps the `views.ts:279` guard.
- The filmstrip keeps the existing joins (→ link, back, · order only).

### 3.10 Compare, then step along the flow (`compare`)

- One stage shows B at full strength. **Hold Space** to see A, and press **B** to toggle. There is **no auto-blink** (O6). **J** and **K** walk the numbered regions.
- The panel head reads "A · previous version" and "B · in Checkout": the roles carry the pairing rule.
- The header says "Checkout · step 2 of 5 ‹ ›" (PageUp, PageDown). Its tooltip, and the inspector, state the rule:
  - **B** is the version Checkout pins for this screen;
  - **A** is the newest version of the same view captured before B;
  - if there is none, A says "No earlier version of Payment".
- The **version rail** has one tick per version and a hollow tick for "v0 · image not stored". The A and B pins snap to ticks, and Swap is beside the rail.
- Regions are listed by number, size and share only ("Region 1 · 522 × 64 at 56, 300 · 3.3%"). The footer says the captures are shown unaltered. There are no Added, Moved or Restyled words.
- Re-pin is disabled here, with the reason "Offered when Compare is opened from a board card. This one came from Flows."

### 3.11 Inspect a component (`specimen`)

- The specimen matrix has variants down (Primary, Secondary, Ghost) and states across: Default, `disabled` and `busy` (props), then Hover, Focus and Pressed (forced, **GATED**).
- Ghost × busy is hatched: "No busy state".
- The selected cell, Primary · Hover, has the inspector header "differs from Primary by :hover".
- The GATED fallback text is on screen, and so is the 24-frame cap.
- Usage reads "Used on boards" only, with "pins r2 · r3 is newer".

### 3.12 Follow a reference (`reference-graph`)

The round 1 layered graph now has:
- the **Autumn launch · This project** node, with dashed pin edges;
- an availability legend with the five labels as shape plus word: Present, No image, File missing, Source unavailable, Gone at source.

Import is disabled, with the reason "File selection is unavailable in this build" (O13).

### 3.13 States (`states`)

Empty, loading and error states for Board, Flows and Compare, plus the unavailable actions in the sample workspace. Error copy promises only what exists (O5):
- "Your last 3 edits are kept in this window. Closing HQ discards them."
- "Cart is no longer in this flow."

There is no durable outbox and no flow edit history.

## 4. Owner decisions, drawn both ways (`d3-board`, `d1-board`, `d7-board`)

Each board puts the default on the left.

| Decision | Left, default (a) | Right, (b) | What the render shows that the text did not |
| --- | --- | --- | --- |
| **D3** Does dragging edit the flow? | The drag writes a hotspot. The popover says "Saved to Checkout", and Rate your order joins as step 6. | The drag only asks "Link these screens in Flows?" and opens Flows with the pair preselected. The rubber band never becomes a thread. | (b) feels broken on the board: you drag, and nothing stays. |
| **D1** Onion skin | No overlay. Before/after shows one capture, with hold Space, B and regions. | A separate element marked `data-hq-derived` (never `data-hq-content`) inside a dashed warning fence labelled "Derived overlay — not a capture". Annotate and Export are off. | Even fenced, the blend reads like a real screenshot once the fence is cropped out. That is the risk (a) avoids. |
| **D7** Re-pin to a newer version | One undoable `replace-ref` at the same frame and layer. | Only "Place v3 beside v2". Checkout is full, so v3 lands in the column right of the artboard. | **Re-pinning detaches the flow's threads.** Threads match by exact version, so Payment v3 shows "Checkout uses v2", and Cart's link ends at a "Not on board" stub. Both answers are honest about it. A follow-up decision is whether the re-pin popover should also offer "Re-pin Payment in Checkout too" (a flow write). I did not build that. |

## 5. Component and state specs

These follow build spec sections 3, 6 and 7, with the values used in the mock:

- **Card.** The well carries `data-hq-content`, a 1px `--hq-border` edge and a 6px radius. The caption block below holds a 12/16 semibold title and an 11/14 muted "v2 · Static capture", with `--hq-elev-1`. The label row sits 4px above the well and holds beads, a lock mark, and "Checkout uses v2".
- **Thresholds:**
  - 120px wide or more: caption and beads;
  - 72–119px: beads only;
  - under 72 × 56: no text and one 6px dot per flow (`dense-*`).
- **States** (all in `forced`): rest, hover, selected, multi, focus, locked, hidden (dashed, capture unmounted), missing (hatched, with the reason), loading (skeleton in chrome colours), dragging, link target (halo), out of focus (dashed outline), version differs.
- **Threads:**
  - a 2px stroke in `--hqd-thread`, with a 6px casing in the board colour;
  - selected: 3px accent;
  - focused flow: `--hq-accent-strong`;
  - other flows during focus: 28% stroke opacity;
  - Back dotted (1 3), Exit dashed (4 3), Broken dashed (6 3) in danger with a "No screen" pill;
  - an 8px arrowhead, with parallel lanes 4–5px apart.
- **Beads:** 18px, neutral (D6 default); the focused flow uses the accent; "+N" after three.
- **Popovers:** 300–316px wide on `--hq-elev-2`, with a header, a body of label–value rows, and a footer with the save state.
- **The label placement pass** (`src/61-r2-dense.js`, run live in the mock):
  - candidates in priority order: selected item, then others;
  - captions and beads take fixed slots;
  - thread labels try slot 1 (midpoint of the longest segment), slot 2 (the next segment), slot 3 (78% along the longest), and **slot 4, proposed: the midpoint offset 24px off the line**;
  - collisions are tested against capture wells, placed labels and floating chrome through a 64px bucket grid;
  - culled and suppressed labels are counted separately.
  - **Proposed amendment:** slot 4 is what lets the second label of a two-lane link place instead of hiding (`dense-100`, `dense-42`). Below 72 × 56, thread labels are also held back, except the selected one (`dense-25`).

## 6. Motion

The full table is the `motion` screen; the gallery's motion lab loops six of the rows. Only the existing `--hq-duration-*` and `--hq-ease-*` tokens are used. Reduced motion (the OS setting, or `data-hq-motion="reduce"`) collapses all of it. Key rows:

| Trigger | Property | Duration | Easing | Distance | Reduced |
| --- | --- | --- | --- | --- | --- |
| Select | ring scale 1.02 → 1 | `--hq-duration-fast` | `--hq-ease-spring` | — | appears |
| Contextual toolbar | opacity + translateY + scale 0.96 | base in, fast out | spring / exit | 4px | appears |
| Drag lift | wrapper translateY(−2px), shadow layer | fast | standard | 2px | no lift |
| New item lands | wrapper translateY 8px → 0, **no opacity**, 28ms stagger | slow | enter | 8px | cut |
| Thread draw-on | stroke-dashoffset | slow | standard | path | drawn whole |
| Player push / pop | stage wrapper translateX ±16px, **no opacity** | slow | enter | 16px | cut |
| Blink | swap which capture shows | 0 | steps | — | same |

Never: animated `box-shadow`, `filter` or `backdrop-filter`; cross-fades of captures; loops at rest. In the motion lab, the hold-Space loop toggles `visibility` on a **wrapper**, never on the capture element.

## 7. Accessibility

- **Contrast.** Threads use `color-mix(text 62%)`, raised from the build spec's 55% to keep 3:1 on the sunken board in the dark palettes (judged visually on the renders, not measured). Gap badges keep the measure hue with `--hqd-canvas-guide-fg`. Status text uses the D1 `*-on-soft` roles. Every new pair still needs a measured entry in the Design-local contrast test.
- **Not by colour alone:**
  - link kinds differ by dash, icon and word;
  - roles are words (Baseline, Candidate, previous version, in Checkout);
  - regions are numbered;
  - problems use a shape plus a number;
  - availability uses the five labels.
- **Keyboard.** The build spec key map is used unchanged:
  - Space pans only while the pointer moves with Space held;
  - F6 stays with the shell, and `Alt F10` moves focus into the contextual toolbar;
  - there is no `Ctrl Alt T` and there are no new `Ctrl Shift` bindings (O3).
- **Keyboard connect** is drawn in `connect-keys`.
- **Screen readers.** The live-region sentences are drawn in the screens: drag, connect, keyboard connect and retarget.
- **Forced colours, and how the sheet was produced.** `renders/forced-light.png` and `renders/forced-dark.png` come from `forced.mjs`, which does this:
  1. launches headless Chromium with `--remote-debugging-port`;
  2. calls `Emulation.setEmulatedMedia` with `forced-colors: active` and `prefers-color-scheme: light` or `dark`;
  3. loads `index.html?screen=forced`;
  4. captures with `Page.captureScreenshot`.

  Chromium applies its forced palette. No colours were picked by hand. The CSS is in the `@media (forced-colors: active)` blocks of `src/12-r2.css`. Captures and producer renders keep their pixels through `forced-color-adjust: none`.
  - **Finding:** in the light forced palette, `Mark` is yellow on a white `Canvas`, so a `Mark` line is invisible. The first render showed broken stubs and guides vanishing. Broken stubs and guides now draw in `CanvasText` with their own dash patterns. `Mark` is kept for filled chips (gap badges, the "No screen" pill) where `MarkText` sits on it. This corrects build spec section 18, which says "Broken stubs: `Mark`" and "Guides: `Mark`".
- **Targets.** Icon buttons are 28px. Anchors and handles are drawn at 12 and 8px with 24px hit areas.

## 8. CSP and the mock's own discipline (O11)

`index.html` carries this Content-Security-Policy meta:

`default-src 'none'; style-src 'self'; script-src 'self'; img-src 'self' data:`

Every render is produced with that policy enforced.
- The markup strings carry `data-css`, and `hydrate()` in `src/90-main.js` applies them through CSSOM (`element.style.cssText`), which CSP allows.
- `build.sh` fails the build if a `style="` attribute appears in `app.js`.
- There is no inline `<style>` and no inline `<script>`.
- Captures carry `data-hq-content` and have no filter, opacity, transition or animation. The motion lab animates wrappers only.

## 9. Implementation notes

The work stays in `modules/design/**` only, per build spec section 1.

- **Board:** `canvas/src/view/Toolbar.tsx` (toolbar row and next-free-slot placement), `canvas/src/view/canvas.css` (guide hue, forced-colour block), and new screen-space overlays for captions, beads and labels.
- **Pure functions, with tests:** the placement pass, the thread derivation beside `createFlowCanvasProvider` in `flows/src/canvas.ts`, and the `batch` and `replace-ref` edits in `canvas/src/controller.ts`.
- **Connect, Retarget and Undo:** `flows/src/editor.ts` gains `removeHotspot`, `relabelHotspot` and `setHotspotRect`. The board keeps one action log over the canvas history and flow documents, with a digest guard.
- **Player:** `flows/src/views.ts` drops the opacity in the step animation, adds the scale chip, and adds hotspot letters with a list. The disabled live-preview state keeps `onOpenLive` as the guard.
- **Compare:** the rail, roles and step-along pairing, plus the GATED difference regions (build spec 10.5).
- **Components:** the specimen matrix with lazy frames, capped at 24.
- **References:** the project node and the availability legend in `ReferenceGraphView.tsx`.
- **Tokens:** no new `--hq-*` tokens. D1 names are consumed once B1 lands; until then they are declared in `src/04-r2-tokens.css` only so the mock can use them. The `--hqd-*` values are listed in the gallery.

## 10. Round 1 defects fixed

| # | Fix in round 2 | Where |
| --- | --- | --- |
| O1 | The Connector and board-only links are removed. Threads are derived, and connect writes hotspots with the which-flow question, the Whole screen area plus Draw area, Undo, retarget with Pick on board, and keyboard connect. | `board`, `connect-*`, `retarget*` |
| O2 | Live preview is disabled with the reason and Open that preview, plus the "shown at 56%" chip. | `player`, `player-narrow` |
| O3 | Build spec key map: no Space-to-pan conflict, F6 stays with the shell, `Alt F10`, no `Ctrl Alt T`, no new `Ctrl Shift` bindings. | Keyboard notes, motion and sheets |
| O4 | No notes anywhere: no tool, no Layers row, no empty-state `N`. Annotation counts come from the existing annotation store ("2 notes"). | `board`, `states` |
| O5 | No outbox and no flow-history copy. | `states` |
| O6 | No auto-blink: hold Space, and press B. | `compare`, `d1-board` |
| O7 | The union's W and H are read-only, with no "Mixed". | `board-multi` |
| O8 | Inspector values tint during a drag, with no focus ring. | `board-drag` |
| O9 | A ten-entry context menu in five groups. | `board-multi` |
| O10 | Letters on the capture, destinations in a list. Labels never cover captures (the pass). | `player`, `dense-*` |
| O11 | No `style` attributes. Geometry goes through CSSOM, and CSP is enforced in every render. | `index.html`, `build.sh` |
| O12 | 760 × 560 renders and a forced-colours sheet rendered by emulation. | `*-narrow-*`, `forced-*` |
| O13 | Unavailable actions are disabled with their reasons: Import, Capture in live preview, Import references, Place missing screens, Re-pin from Flows. | `states`, `reference-graph`, `board-focus`, `compare` |
| O14 | Screen-space captions with the 72 × 56 rule, and the label pass at 25%, 42% and 100%. | `dense-25`, `dense-42`, `dense-100` |

Also merged from Threadline: flow chips with a problem count, focus with outlines, the drag readout naming its target, the unfilled marquee with a union box and count, the version rail, step-along with its rule on screen, the specimen matrix with hatched cells, and the graph's project node and availability legend.

## 11. Narrow window, 760 × 560

| Screen | What the narrow window does |
| --- | --- |
| `board-narrow` | Toolbar priority: Undo/Redo, the tool menu, Add, Play (icon), the sample chip (icon), "Flows 2 ▾", Saved (icon), then More. The inspector is collapsed behind a chip showing its key. The contextual toolbar is icons only (five). The zoom cluster is −, value ▾ and +. The camera has brought the selection into view once. |
| `player-narrow` | The filmstrip folds behind "Screens". The step chip and the transport stay, with icons only for Back and Hotspots. The link list and the disabled live preview open in a Sheet. |
| `compare-narrow` | The rail becomes A ▾ and B ▾ pickers. Step-along stays in the header, and Differences · 3 and Details move to a footer row. |
| `specimen-narrow` | The matrix scrolls sideways with a sticky variant column, shown scrolled. Props open as a Sheet. |

## 12. Risks and honest critique

- **Re-pin detaches threads (D7).** This is correct for the data model, but users will read it as breakage. The re-pin popover should probably say so before it acts.
- **The label pass is simple.** It does not try alternative routes, so at 42% most horizontal labels hide: the 59px gaps cannot hold an 80px label. Slot 4 is my addition to the spec, and it should be reviewed. Budget timing in the mock (about 1–9ms) runs in a headless browser and is not evidence of production speed.
- **The thread contrast figure is visual.** The 62% mix was not measured against all four dark palettes.
- **The narrow board** shows the toolbar and selection, not the inspector Sheet open over a selection. That interaction is only described.
- **Reused round 1 screens.** Outline, Swipe and Matrix are carried over from round 1 with their round 1 copy and were checked only lightly. Storyboard is not re-rendered.
- **Four separate decisions** (re-pin, Place, Compare, Annotate) compete in the screen inspector. A real build may need to fold them.
- **Synthetic captures** come from a small set of drawn screens, so the "Promo applied" and "Rate your order" captures are approximations.

## 13. Renders

All are in `renders/`. Wide screens are 1440 × 900 and narrow screens 760 × 560, in light and dark (Warm Graphite). Decision boards are light only.

- **Board:** `board`, `board-marquee`, `board-multi`, `board-drag`, `board-focus`
- **Connect:** `connect-drag`, `connect-ask`, `connect-saved`, `retarget`, `retarget-pick`, `connect-keys`
- **Flows:** `player`, `outline`
- **Compare:** `compare`, `compare-swipe`, `compare-matrix`
- **Components and references:** `specimen`, `reference-graph`
- **States and sheets:** `states`, `motion`
- **Dense board:** `dense-25`, `dense-42`, `dense-100`
- **Forced colours:** `forced-light`, `forced-dark`
- **Decisions:** `d3-board-light`, `d1-board-light`, `d7-board-light`
- **Narrow:** `board-narrow-*`, `player-narrow-*`, `compare-narrow-*`, `specimen-narrow-*`
