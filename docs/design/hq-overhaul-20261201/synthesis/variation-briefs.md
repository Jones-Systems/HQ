# HQ design overhaul — variation briefs (D1–D4)

Artifact Type: design-brief
Artifact ID: brief.hq-overhaul-variation-briefs-20261201
Purpose: One self-contained brief per variation area, ready to hand to a variation producer verbatim.
Governing artifact: brief.hq-overhaul-synthesis-20261201
Specification owner: lane OV-S1 (initial design synthesis)
Consumers: HQ design overhaul coordinator; variation producers (OV-D*); flow reviewer (OV-F1)
Authority effect: none

## How to use this file

- Each brief below stands alone. Hand one brief to one producer, together with the shared
  [`../variations/BRIEF.md`](../variations/BRIEF.md). Where the two differ, the shared brief's directory layout
  wins and this brief's content requirements add to it.
- Every area has two directions. **Assign Direction A to one producer and Direction B to the other**, so the two
  results differ in structure and not only in taste. A producer who believes the assigned direction is wrong for
  HQ should still deliver it and say so in the self-critique.
- Reasons, evidence and counts are in [`design-synthesis.md`](design-synthesis.md). Section numbers below refer
  to it.

| Area | Directory slug | Direction A | Direction B |
| --- | --- | --- | --- |
| D1 Foundation | `d1-foundation` | Finish the system | A deeper, more tactile system |
| D2 Shell chrome | `d2-shell` | Quieter chrome, same structure | Shell-owned navigation and one context bar |
| D3 Design board and flows | `d3-board-flows` | Complete the workspace | Full-bleed canvas with floating tools |
| D4 Scheduling and planning | `d4-scheduling` | Upgrade grid, events and cards in place | A planning surface with a shared drag layer |

---

## Brief D1 — Foundation

**Your job.** Design HQ's token system and core component set so that every module can stop building its own
controls. Produce one direction, as assigned.

**The problem in numbers** (synthesis 1.2, 1.3). The shared kit has no text field, select, checkbox, switch,
segmented control, tooltip, popover, chip, sheet or date picker. Modules filled the gap: 9 segmented-control
families, 16 chip families, 15 field families, 12 card families, 294 native `title` tooltips. Raw pixel values
bypass tokens for 225 font sizes, 1,106 spacing values and 134 radii. Work keeps a second type scale, radius set
and shadow ladder. The light surface ladder is so flat that panels read as one sheet split by hairlines.

**Read first**

- `packages/hq-ui/src/tokens/hq-tokens.json` (the token source), `hq-tokens.css` (generated), `palettes.ts`
- `packages/hq-ui/src/components/hq-ui.css`, `feedback/feedback.css`, `motion/motion.css`, `panel/panel.css`
- `modules/work/theme/work-theme.css` (the second system; its shadow ladder and chips are worth studying)
- `modules/social/ui/social-ui.css`, `modules/design/app/compose/chrome-reset.css`
- `apps/desktop/src/settings/parts.tsx` and `appearance/` (the most finished surface today)
- `docs/design/hq-overhaul-20261201/baseline/shots/` (001, 003, 005, 007)

**Design questions you must answer**

1. The surface and elevation ladder: window, working surface, raised, overlay, plus drag. Values in light and in
   all four dark palettes. How is depth shown in dark, where a shadow is nearly invisible?
2. The type scale: one page-title role for every domain, card title, body, label, meta, eyebrow, numerals for
   times and counts. Is a typeface bundled or is the system face kept? Show the consequence either way.
3. The radius ladder (about five steps, with 8px for controls) and the spacing ladder, with a mapping from the
   values in use today (3, 4, 5, 6, 7, 8, 10, 12, 14, 18).
4. Every core component in every state. Components: button, icon button, text field, textarea, select, combobox,
   checkbox, radio, switch, segmented control, tabs, card, panel, dialog, sheet, menu, popover, tooltip, toast,
   chip, badge, status, empty state, loading and skeleton, error and inline notice. States: rest, hover, pressed,
   focus, selected, disabled, busy, invalid, read-only, where each applies.
5. One selected treatment for tabs and segmented controls, and how the selection moves between items.
6. One recipe that turns a domain hue (Work status, why and date kind; Social channel) into a chip, a dot and a
   calendar event that look related across domains and pass contrast in every palette.

**Must keep**

- Filled selection with selected text and weight; no selection stripe. The 8px control radius. Control heights
  24, 30 and 36. Status as a shape plus a word. Light, Dark and System; four dark palettes, each with its own
  accent (cornflower, apricot, teal, pale lime). Never assume the accent is blue.
- Contrast: text 4.5:1, controls and focus 3:1, on every surface it can sit on, in light and all four palettes.
- The palette editor lets users edit 29 colour roles (`PALETTE_ROLE_INFO`). A new colour role must be derived from
  those or be added to the editor; say which.
- Class names stay under `.hq-*`. Captured content (`[data-hq-content]`) is never filtered, faded or recoloured.

**Direction A — Finish the system.** Keep today's values within a few percent. Fix separation with the smallest
changes that work (for example a slightly deeper canvas and a real raised shadow). Add every missing component in
the existing visual language. The result should look like HQ today with nothing unfinished.

**Direction B — A deeper, more tactile system.** Keep the hues and the accent logic, but propose a visibly
stronger elevation model, a revised type scale with a bundled face, a reconsidered radius ladder, and richer
component states (for example a segmented thumb with depth, fields with an inset well). Show what it costs: which
contrast pairs move, what the palette editor must gain.

**Required screens** (`screen=` names)

- `tokens`: colour roles as swatches with contrast figures, the elevation ladder as stacked samples, the type
  scale, radius and spacing ladders. Light and dark.
- `components-actions`: buttons, icon buttons, segmented control, tabs, chips, badges, status.
- `components-forms`: field, textarea, select, combobox, checkbox, radio, switch, field error, a complete form.
- `components-overlays`: menu, popover, tooltip, dialog, sheet, toast stack.
- `components-states`: card, panel, empty, loading skeleton, error, offline, unknown.
- `in-context`: one real page rebuilt with the new kit (Settings overview or a Work card column), next to a
  crop of the matching baseline screenshot for comparison.
- `palettes`: the `components-actions` sheet in Slate, Warm Graphite, Harbor and Sage.
- `motion`: the storyboard described in the deliverable contract.

**Required motion demos:** press, hover lift, segmented thumb slide, menu open and close, dialog open and close,
sheet slide, toast enter and stack, tooltip delay, checkbox and switch change, skeleton to content.

**Deliverable contract**

Write only inside `docs/design/hq-overhaul-20261201/variations/d1-foundation/<producer>/` (for example
`variations/d1-foundation/opus-r1/`). Do not run git, edit other files, or build or launch HQ.

1. **`tokens/`: HQ's real tokens, copied in.** Copy `packages/hq-ui/src/tokens/hq-tokens.css` and
   `hq-tokens.json` into your directory unchanged and load the copy; do not link to files outside your directory.
   Build every mock-up on `--hq-*` variables. Put anything you add or change in a separate `tokens/proposed.css`,
   loaded after the copy, so the difference from today is one readable file. List each proposed token in the
   rationale with its value and its reason.
2. **`tokens/palettes.css`: the dark palettes.** In the app, a dark palette always overrides the token file's base
   dark values, and the initial one is Warm Graphite. Generate one `[data-palette="slate|graphite|harbor|sage"]`
   block per palette from `PALETTE_PRESETS` and the role mapping in `paletteTokens`
   (`packages/hq-ui/src/palettes.ts`). Treat Warm Graphite as "dark".
3. **`index.html`: a self-contained gallery.** One page, no network requests, no build step: system font stack,
   inline SVG icons, your own stylesheet and, if needed, one small script file (no inline handlers). It opens with
   a one-paragraph concept, then the required screens, then component and state sheets. Query parameters select
   what is shown: `?theme=light|dark`, `&palette=graphite|slate|harbor|sage`, `&screen=<name>`. With `screen` set,
   the page shows only that screen at exactly 1440 by 900 with no scrollbars.
4. **Write CSS the app could ship.** HQ's renderer runs under `style-src 'self'`: no `style` attributes and no
   injected style text. Use classes, data attributes and custom properties in your stylesheet; set dynamic values
   from script with `element.style.setProperty`. Animate `transform` and `opacity` only, with `--hq-duration-*`
   and `--hq-ease-*` tokens (new curves go in `proposed.css`).
5. **Motion, shown twice.** Live: CSS transitions and animations that play in the HTML on hover, press, click or
   on a short loop, and stop under `prefers-reduced-motion`. Static: a `motion` screen that lays out three or four
   key frames for each required demo, because a PNG cannot show movement. Include a motion spec table: trigger,
   element, property, duration token, curve, distance or scale, reduced-motion behaviour.
6. **`renders/`: PNGs at 1440 by 900.** Render every required screen in light and in dark, one at a time, with
   headless Chromium at `/usr/bin/chromium` and these flags: `--headless=new --disable-gpu --hide-scrollbars
   --force-device-scale-factor=1 --window-size=1440,900 --virtual-time-budget=4000
   --screenshot=renders/<screen>-<theme>.png`, followed by the `file://` address of your `index.html` with
   `?theme=<theme>&screen=<screen>`. Add `--no-sandbox` only if Chromium will not start without it. Name files
   `<screen>-light.png` and `<screen>-dark.png`; add `-slate`, `-harbor` or `-sage` for extra palette renders.
   Render at least one screen in a second dark palette. Where a brief asks for 760 by 560, render that size as
   well and suffix it `-760`. Open every PNG and fix clipped text, overlaps, missing icons and weak contrast
   before you finish.
7. **`rationale.md`.** The direction's name and one-paragraph concept; what changes from today and why, citing
   baseline screenshots or source paths; an answer to each numbered design question in this brief; each improved
   flow step by step, naming the expected-but-missing behaviours it adds (use the `EB-…` ids from synthesis
   section 5 where they apply); component and state specifications; the motion spec; accessibility (contrast
   figures for new pairs, focus, keyboard paths, reduced motion, forced colours); implementation notes (files,
   tokens and components that change, and what stays); anything that needs a data-model, service or root-config
   change, listed separately; risks; and an honest critique of the weakest parts.

**Rules.** Fictional data only (existing fixtures use names such as "Larkspur Tea Co." and "Atlas Weekend
Market"). No personal data, host names, absolute paths or secrets in any file you write; the absolute path in the
render command is typed at the shell and must not be saved. No third-party screenshots or logos; describe
reference patterns in words. Every status colour is paired with a word or a shape. Every interactive element has
a visible focus state in the mock-up.

**Done when** every required screen exists in light and dark PNGs you have looked at; the page works from
`file://` with the network off; reduced motion stops all movement; no proposed colour pair fails contrast without
being called out; and the rationale answers every design question.

---

## Brief D2 — Shell chrome

**Your job.** Design the frame around every HQ page: rail, top bar, secondary sidebars, Design's tab row, the
command palette, Settings, the getting-started panel, the footer and the splitters. Produce one direction, as
assigned.

**The problem** (synthesis 1.5). Chrome stacks: top bar, then a domain status row, then the module's own toolbar;
Design adds a tab row and a provenance row, so content starts 140 to 200px down. The top bar explains scope in
loose sentences. The getting-started card (340 by about 620px) covers the sidebar and the left third of the page.
There are two command palettes. Design's tab row and its sidebar repeat each other, and its inspector shows a
keyboard list by default. Panels snap open and closed. Four page-title sizes are in use.

**Read first**

- `apps/desktop/src/PresentationShell.tsx`, `shell/` (`Rail.tsx`, `TopBar.tsx`, `ProjectSwitcher.tsx`,
  `SourcesStatus.tsx`, `AppearanceControl.tsx`, `shell.css`)
- `apps/desktop/src/navigation/` (palette, return pill, shortcuts), `onboarding/`, `settings/`, `appearance/`,
  `services/domains.tsx`
- `modules/design/ui/src/view/DesignChrome.tsx`, `design-ui.css`, `CommandPalette.tsx`
- `modules/social/nav/`, `modules/work/nav/`; `packages/hq-ui/src/nav/` (a shared disclosure navigation that no
  page uses yet), `packages/hq-ui/src/components/Splitter.tsx`
- `docs/ui-map/navigation.md`, `design-chrome.md`, `getting-started.md`, `settings-appearance.md`
- Baseline shots 001 to 022, especially 001, 003, 005, 011 to 015 (760 by 560) and 021, 022

**Design questions you must answer**

1. How many chrome rows sit above a page, and where do domain status ("Sample data · not set up"), freshness
   ("Cached") and "About data" go?
2. What do Design's top tabs own and what does its sidebar own? Does the shell host each module's navigation?
3. One command palette: layout, result groups (go to, actions, search results across domains, recent), empty,
   loading and no-result states, and how a module's commands appear in it.
4. How does the project switcher say honestly what a project means in each domain, including domains that are
   not project-scoped?
5. Where does getting-started live so that it never covers content? How does it collapse, finish and reopen?
6. Settings as a page: overview of source health, category navigation, form layout, and how a category change
   and a theme change animate.

**Must keep**

- Rail order Design, Social, Work, Wiki; Settings pinned at the bottom; the rail drags down to 64px icons with
  accessible names and tooltips; the rail footer is always in view. Appearance cycles Light, Dark, System.
- Design's top tab row stays compact and fixed (owner decision). You may change what it contains.
- Every secondary sidebar and inspector drags fully closed and restores its width. Splitters work by pointer and
  keyboard, and a collapsed grip stays focusable.
- Minimum window 760 by 560. Show it.
- Sample-data, offline, unknown and "not set up" states stay visible and worded truthfully. Navigation never
  starts work.
- Stored layout and preference shapes do not change (`hq.appearance.v1`, `hq.palette.v1`, `hq.onboarding.v1`).
- Shortcuts in use: Ctrl/⌘K palette, Ctrl/⌘1–4 domains, Ctrl/⌘, Settings, Alt+← back, F6 region cycle, Ctrl/⌘\
  sidebar.

**Direction A — Quieter chrome, same structure.** Keep rail, top bar and a per-domain sidebar. Fold the domain
status row into the top bar or the page header. Give every domain the same page header (title, status pill,
actions). Dock getting-started so it does not overlap. Merge the two palettes visually. Animate what snaps.

**Direction B — Shell-owned navigation and one context bar.** The shell renders every domain's secondary
navigation in one unified, collapsible sidebar (HQ already has a navigation-source contract for this). The top
bar becomes a single command-and-context bar: where am I, what scope, search, status. Design's tab row becomes
the place for view switches and tools, not navigation. Getting-started becomes a page or a rail item, not a
floating card. Show how this behaves at 760 by 560.

**Required screens** (`screen=` names)

- `shell-design`, `shell-social`, `shell-work`: the full frame around a representative page in each domain.
- `shell-narrow`: 760 by 560 with the rail compact and the sidebar closed, and with the sidebar opened over
  content.
- `palette`: open with no query, with a query and mixed results, and with no results.
- `settings-overview`, `settings-appearance`: Settings as a page.
- `getting-started`: first launch, collapsed, and complete.
- `panels`: sidebar and inspector open, collapsed, and mid-drag, with the splitter states.
- `states`: sources menu, project switcher open, return pill after following a reference, an offline domain.
- `motion`: the storyboard described in the deliverable contract.

**Required motion demos:** domain switch, sidebar collapse and restore, rail compact and expand, palette open and
result change, Settings category change, theme change, getting-started collapse, return-pill appearance.

**Deliverable contract**

Write only inside `docs/design/hq-overhaul-20261201/variations/d2-shell/<producer>/` (for example
`variations/d2-shell/opus-r1/`). Do not run git, edit other files, or build or launch HQ.

1. **`tokens/`: HQ's real tokens, copied in.** Copy `packages/hq-ui/src/tokens/hq-tokens.css` and
   `hq-tokens.json` into your directory unchanged and load the copy; do not link to files outside your directory.
   Build every mock-up on `--hq-*` variables. Put anything you add or change in a separate `tokens/proposed.css`,
   loaded after the copy, so the difference from today is one readable file. List each proposed token in the
   rationale with its value and its reason.
2. **`tokens/palettes.css`: the dark palettes.** In the app, a dark palette always overrides the token file's base
   dark values, and the initial one is Warm Graphite. Generate one `[data-palette="slate|graphite|harbor|sage"]`
   block per palette from `PALETTE_PRESETS` and the role mapping in `paletteTokens`
   (`packages/hq-ui/src/palettes.ts`). Treat Warm Graphite as "dark".
3. **`index.html`: a self-contained gallery.** One page, no network requests, no build step: system font stack,
   inline SVG icons, your own stylesheet and, if needed, one small script file (no inline handlers). It opens with
   a one-paragraph concept, then the required screens, then component and state sheets. Query parameters select
   what is shown: `?theme=light|dark`, `&palette=graphite|slate|harbor|sage`, `&screen=<name>`. With `screen` set,
   the page shows only that screen at exactly 1440 by 900 with no scrollbars.
4. **Write CSS the app could ship.** HQ's renderer runs under `style-src 'self'`: no `style` attributes and no
   injected style text. Use classes, data attributes and custom properties in your stylesheet; set dynamic values
   from script with `element.style.setProperty`. Animate `transform` and `opacity` only, with `--hq-duration-*`
   and `--hq-ease-*` tokens (new curves go in `proposed.css`).
5. **Motion, shown twice.** Live: CSS transitions and animations that play in the HTML on hover, press, click or
   on a short loop, and stop under `prefers-reduced-motion`. Static: a `motion` screen that lays out three or four
   key frames for each required demo, because a PNG cannot show movement. Include a motion spec table: trigger,
   element, property, duration token, curve, distance or scale, reduced-motion behaviour.
6. **`renders/`: PNGs at 1440 by 900.** Render every required screen in light and in dark, one at a time, with
   headless Chromium at `/usr/bin/chromium` and these flags: `--headless=new --disable-gpu --hide-scrollbars
   --force-device-scale-factor=1 --window-size=1440,900 --virtual-time-budget=4000
   --screenshot=renders/<screen>-<theme>.png`, followed by the `file://` address of your `index.html` with
   `?theme=<theme>&screen=<screen>`. Add `--no-sandbox` only if Chromium will not start without it. Name files
   `<screen>-light.png` and `<screen>-dark.png`; add `-slate`, `-harbor` or `-sage` for extra palette renders.
   Render at least one screen in a second dark palette. Where a brief asks for 760 by 560, render that size as
   well and suffix it `-760`. Open every PNG and fix clipped text, overlaps, missing icons and weak contrast
   before you finish.
7. **`rationale.md`.** The direction's name and one-paragraph concept; what changes from today and why, citing
   baseline screenshots or source paths; an answer to each numbered design question in this brief; each improved
   flow step by step, naming the expected-but-missing behaviours it adds (use the `EB-…` ids from synthesis
   section 5 where they apply); component and state specifications; the motion spec; accessibility (contrast
   figures for new pairs, focus, keyboard paths, reduced motion, forced colours); implementation notes (files,
   tokens and components that change, and what stays); anything that needs a data-model, service or root-config
   change, listed separately; risks; and an honest critique of the weakest parts.

**Rules.** Fictional data only (existing fixtures use names such as "Larkspur Tea Co." and "Atlas Weekend
Market"). No personal data, host names, absolute paths or secrets in any file you write; the absolute path in the
render command is typed at the shell and must not be saved. No third-party screenshots or logos; describe
reference patterns in words. Every status colour is paired with a word or a shape. Every interactive element has
a visible focus state in the mock-up.

**Done when** every required screen exists in light and dark PNGs you have looked at; the page works from
`file://` with the network off; reduced motion stops all movement; no proposed colour pair fails contrast without
being called out; and the rationale answers every design question.

---

## Brief D3 — Design board and flows

**Your job.** Design the Design domain's working surfaces: the canvas, how flows appear, compare, the components
workspace, and references with their graph. Produce one direction, as assigned. The owner singled out this area:
it must behave the way people expect a design board to behave.

**The problem** (synthesis 1.5, 5). The canvas is a solid engine (pan, zoom, marquee, snap guides, undo, eased
camera) with thin affordances: no resize handles, no minimap, no context menu, no copy and paste, no connectors.
Three sections advertise views that change only the breadcrumb: Compare (strip, before/after, swipe, matrix),
Flows (player, storyboards, outline, board) and Components (tokens, motion). The reference "graph" is an indented
tree. Design also holds 79% of the app's raw font sizes and 63% of its raw spacing.

**Read first**

- Canvas: `modules/design/canvas/src/view/` (`CanvasView.tsx`, `Toolbar.tsx`, `Inspector.tsx`, `canvas.css`),
  `controller.ts`, `input.ts`, `snap.ts`
- Flows: `modules/design/flows/src/views.ts`, `map.ts`, `player.ts`, `presentation.ts`, `flows.css`;
  `modules/design/app/compose/views/FlowsView.tsx`, `InteractivePanel.tsx`
- Compare: `modules/design/compare/src/view/` and `model.ts`
- Components: `modules/design/components/ui/`
- References: `modules/design/references/ui/` and `modules/design/app/sections/references/`
- Chrome and panels: `modules/design/ui/src/view/DesignChrome.tsx`, `secondary-panels.tsx`
- `docs/ui-map/design-core.md`, `design-chrome.md`, `design-chrome-interactive.md`, `references.md`,
  `reference-graph.md`
- Baseline shots of Design (001, 006, 011, 016) and any Design shots added since

**Design questions you must answer**

1. A canvas item at rest, hovered, selected, multi-selected, locked, missing, dragging and resizing. Where do the
   resize handles, the caption and the quick actions sit, and what happens when the item is tiny on screen?
2. Where do the tools live: toolbar, zoom control with presets, minimap, and a contextual toolbar for the
   selection? What is in the inspector, and what does it show when nothing is selected?
3. Flows on the board: connectors between screens, the start marker, the path just taken, and broken links.
4. The four Compare views and the switch between them. Add an overlay or difference view if it earns its place.
5. The four Flows views, and how the screen list, the player and the live preview relate.
6. References: library, collections, a selected reference, the lightbox, import, and a graph that reads as a
   graph. How do library and graph share the screen?

**Must keep**

- **Captured content is invariant.** Anything showing a capture, export or producer preview keeps its own pixels,
  matte and colour scheme in every theme. No filter, blend, opacity, recolour or resting animation on it. Chrome
  may move around it; the camera may pan and zoom it. In mock-ups, draw captures as clearly fictional artwork
  that looks the same in your light and dark renders.
- The live preview frame never changes size because a mode, message or panel changed.
- The canvas is driven by a pure reducer and a saved document format. Design interactions that could be expressed
  as actions on it; do not assume a new storage format.
- Navigation and selection never launch work. Requests and Runs keep their confirmation and "nothing was sent"
  wording.
- Items under 72 by 56 screen pixels show no text. Unavailable tools stay visible and say why.
- Keyboard: every canvas action has a key path; tool buttons show their shortcut.

**Direction A — Complete the workspace.** Keep the top toolbar, the side inspector and the stacked References
page. Add resize handles, a zoom menu, a minimap, a context menu, connectors for flows, and real layouts for each
advertised Compare, Flows and Components view. Bring every control onto the shared kit.

**Direction B — Full-bleed canvas with floating tools.** The canvas takes the whole workspace. Tools float: a
compact tool pill, a zoom and minimap cluster, and a contextual toolbar that follows the selection. The inspector
is a collapsible sheet. Flows are first-class connected nodes on the same board, and the player opens in place
from a node. References become a split view with a real node-and-edge graph that pans and zooms.

**Required screens** (`screen=` names)

- `canvas`: a board with about twelve items in two artboards, one flow with connectors, one selection.
- `canvas-states`: item states side by side, including resize handles, multi-select, marquee, snap guides, a
  missing item and a tiny item.
- `canvas-tools`: toolbar or floating tools, zoom menu, minimap, add-item popover, context menu, inspector with a
  selection and with none.
- `flows-overview` and `flows-player`: the flow map or board, and a step in the player with the screen list.
- `flows-views`: storyboard and outline.
- `compare`: each of the four views, with the switch.
- `components`: catalog, variant strip, props panel; plus the tokens and motion views.
- `references`: library with collections and a selected reference; lightbox; import in progress.
- `reference-graph`: the graph with a selected subject.
- `motion`: the storyboard described in the deliverable contract.

**Required motion demos:** item drag (pickup, carry with guides, drop settle), resize, marquee, camera fit and
zoom, item add and remove, connector drawn as a step is taken in the player, compare divider drag and view
switch, reference card to lightbox, graph node selection.

**Deliverable contract**

Write only inside `docs/design/hq-overhaul-20261201/variations/d3-board-flows/<producer>/` (for example
`variations/d3-board-flows/opus-r1/`). Do not run git, edit other files, or build or launch HQ.

1. **`tokens/`: HQ's real tokens, copied in.** Copy `packages/hq-ui/src/tokens/hq-tokens.css` and
   `hq-tokens.json` into your directory unchanged and load the copy; do not link to files outside your directory.
   Build every mock-up on `--hq-*` variables. Put anything you add or change in a separate `tokens/proposed.css`,
   loaded after the copy, so the difference from today is one readable file. List each proposed token in the
   rationale with its value and its reason.
2. **`tokens/palettes.css`: the dark palettes.** In the app, a dark palette always overrides the token file's base
   dark values, and the initial one is Warm Graphite. Generate one `[data-palette="slate|graphite|harbor|sage"]`
   block per palette from `PALETTE_PRESETS` and the role mapping in `paletteTokens`
   (`packages/hq-ui/src/palettes.ts`). Treat Warm Graphite as "dark".
3. **`index.html`: a self-contained gallery.** One page, no network requests, no build step: system font stack,
   inline SVG icons, your own stylesheet and, if needed, one small script file (no inline handlers). It opens with
   a one-paragraph concept, then the required screens, then component and state sheets. Query parameters select
   what is shown: `?theme=light|dark`, `&palette=graphite|slate|harbor|sage`, `&screen=<name>`. With `screen` set,
   the page shows only that screen at exactly 1440 by 900 with no scrollbars.
4. **Write CSS the app could ship.** HQ's renderer runs under `style-src 'self'`: no `style` attributes and no
   injected style text. Use classes, data attributes and custom properties in your stylesheet; set dynamic values
   from script with `element.style.setProperty`. Animate `transform` and `opacity` only, with `--hq-duration-*`
   and `--hq-ease-*` tokens (new curves go in `proposed.css`).
5. **Motion, shown twice.** Live: CSS transitions and animations that play in the HTML on hover, press, click or
   on a short loop, and stop under `prefers-reduced-motion`. Static: a `motion` screen that lays out three or four
   key frames for each required demo, because a PNG cannot show movement. Include a motion spec table: trigger,
   element, property, duration token, curve, distance or scale, reduced-motion behaviour.
6. **`renders/`: PNGs at 1440 by 900.** Render every required screen in light and in dark, one at a time, with
   headless Chromium at `/usr/bin/chromium` and these flags: `--headless=new --disable-gpu --hide-scrollbars
   --force-device-scale-factor=1 --window-size=1440,900 --virtual-time-budget=4000
   --screenshot=renders/<screen>-<theme>.png`, followed by the `file://` address of your `index.html` with
   `?theme=<theme>&screen=<screen>`. Add `--no-sandbox` only if Chromium will not start without it. Name files
   `<screen>-light.png` and `<screen>-dark.png`; add `-slate`, `-harbor` or `-sage` for extra palette renders.
   Render at least one screen in a second dark palette. Where a brief asks for 760 by 560, render that size as
   well and suffix it `-760`. Open every PNG and fix clipped text, overlaps, missing icons and weak contrast
   before you finish.
7. **`rationale.md`.** The direction's name and one-paragraph concept; what changes from today and why, citing
   baseline screenshots or source paths; an answer to each numbered design question in this brief; each improved
   flow step by step, naming the expected-but-missing behaviours it adds (use the `EB-…` ids from synthesis
   section 5 where they apply); component and state specifications; the motion spec; accessibility (contrast
   figures for new pairs, focus, keyboard paths, reduced motion, forced colours); implementation notes (files,
   tokens and components that change, and what stays); anything that needs a data-model, service or root-config
   change, listed separately; risks; and an honest critique of the weakest parts.

**Rules.** Fictional data only (existing fixtures use names such as "Larkspur Tea Co." and "Atlas Weekend
Market"). No personal data, host names, absolute paths or secrets in any file you write; the absolute path in the
render command is typed at the shell and must not be saved. No third-party screenshots or logos; describe
reference patterns in words. Every status colour is paired with a word or a shape. Every interactive element has
a visible focus state in the mock-up.

**Done when** every required screen exists in light and dark PNGs you have looked at; the page works from
`file://` with the network off; reduced motion stops all movement; no proposed colour pair fails contrast without
being called out; and the rationale answers every design question.

---

## Brief D4 — Scheduling and planning

**Your job.** Design HQ's time and planning surfaces: the Social calendar, the shared time grid, the Work status
board and plan-week board, the Work calendar and timeline, and the detail panel. Produce one direction, as
assigned. The owner's list for this area: drag to move, resize, recurrence, conflicts, undo.

**The problem** (synthesis 1.4, 1.5, 5). Work's status board has the best interaction in HQ: a ghost that lifts,
tilts, auto-scrolls at the edge and settles into its slot. Nothing else matches it. In the calendar's Week and
Day views the event stays put while an outline shows the target. In Month, and in Work's calendar, timeline and
by-date views, drags carry a static drag image that cannot settle or fly back. You cannot drag on empty time to create, resize from the top
edge, or see a conflict. The grid is capped at 64% of the window height. A help paragraph sits above the grid
permanently. Neither Social nor Work stores recurrence. Work and Social cards share no visual language.

**Read first**

- Shared grid: `packages/hq-ui/src/calendar/TimeGrid.tsx`, `geometry.ts`, `calendar.css`
- Social: `modules/social/content/Calendar.tsx`, `CalendarChip.tsx`, `calendar.css`, `calendar-time.ts`,
  `model.ts`
- Work board: `modules/work/board/StatusBoard.tsx`, `useBoardDrag.ts`, `BoardColumn.tsx`, `board.css`;
  `modules/work/motion/motion.ts`
- Work views: `modules/work/views/Calendar.tsx`, `Timeline.tsx`, `PlanWeek.tsx`, `ByDate.tsx`, `ListView.tsx`,
  `Glance.tsx`; `modules/work/detail/`; `modules/work/theme/work-theme.css`
- `docs/ui-map/social-calendar.md`, `work.md`; `docs/engineering-specs/hq-ui-modernization.md` (calendar
  sections)
- Baseline shots 003, 008, 013, 018 and any calendar shots added since

**Design questions you must answer**

1. A timed event at 15, 30, 60 and 120 minutes; at rest, hovered, selected, dragging, resizing (top and bottom),
   saving, unknown result, and in conflict. A month chip and an agenda row for the same item.
2. Overlap layout, and how a conflict is shown during a drag and after a drop.
3. Create by dragging on empty time. What appears on release: an inline title, a popover or the full editor?
4. Recurrence: the repeat control, how a repeating item is marked, and the choice between "this event", "this and
   following" and "all events" for edit, move and delete. Label this part clearly as needing a data-model change.
5. One card and chip language across Work board cards, plan-week cards, calendar chips and agenda rows. Decide
   what the coloured left edge and the dashed outline mean, or replace them.
6. Undo: where it appears after a move, how long it lasts, and its keyboard path. Work has an Undo stack with a
   shortcut; Social has a single last-change Undo and no shortcut.
7. The card detail: side panel, sheet over the board, or page? It must not crush the board in a narrow window.

**Must keep**

- A change is written only when the drag ends. Escape cancels and writes nothing.
- Times snap to 15 minutes. A new timed block starts at 30 minutes. Clocks display in 12-hour form.
- Calendar and board actions never post content, send a request or start a run. Confirmations say so
  ("Planning change only · no run started").
- An unknown result offers Check and is never retried blindly. Refused and conflicting moves return the item to
  where it was and say why.
- Work and Social keep separate data. A shared look is wanted; a shared store is not.
- Work's domain hues (status, why, date kind) and Social's channel hues keep their meaning; pair every hue with a
  word or shape.
- Every drag has a keyboard path. Today: Alt+arrows move, Alt+Shift+up or down resizes, on both board and grid.
- Views: Social has Month, Week, Day and Agenda; Work has Month, Week, Day, Agenda, plus Timeline and plan-week.
  An undated tray feeds both calendars.

**Direction A — Upgrade in place.** Keep each page's structure. Make the event itself move under the pointer,
add top-edge resize, create-by-drag, edge auto-scroll, a conflict cue and a drop settle. Let the grid fill the
window. Bring cards and chips onto one language. Give Work's calendar and timeline the board's drag feel.

**Direction B — A planning surface with a shared drag layer.** Rethink the page: a full-height calendar with a
mini-month and tray sidebar; an event popover for quick edits; card detail as a sheet over the board; and one
drag layer so a Work card or Social draft can be picked up from a tray or list and dropped onto time with a live
time label. Consider a combined week view that shows where the day's planning load sits.

**Required screens** (`screen=` names)

- `social-month`, `social-week`, `social-day`, `social-agenda`: with the undated tray, about 20 fictional items.
- `event-states`: every event and chip state from question 1, light and dark.
- `calendar-interactions`: create-by-drag, move in progress with time label, resize, conflict, after-drop with
  Undo, a refused move.
- `recurrence`: repeat control, a repeating item, and the scope choice. Marked as needing a data-model change.
- `work-board`: about 14 cards across five columns, one card mid-drag, one column collapsed, add-card.
- `work-card`: card anatomy and states; chips for status, why and date kind.
- `work-calendar` and `work-timeline`: with unscheduled items.
- `work-detail`: detail open at 1440 and at 760 by 560.
- `motion`: the storyboard described in the deliverable contract.

**Required motion demos:** card pickup, carry, gap opening, drop settle and cancel fly-back; event move with
snapping time label; resize; create-by-drag; conflict shake or cue; view change Month to Week; Undo reversing a
move; detail open and close.

**Deliverable contract**

Write only inside `docs/design/hq-overhaul-20261201/variations/d4-scheduling/<producer>/` (for example
`variations/d4-scheduling/opus-r1/`). Do not run git, edit other files, or build or launch HQ.

1. **`tokens/`: HQ's real tokens, copied in.** Copy `packages/hq-ui/src/tokens/hq-tokens.css` and
   `hq-tokens.json` into your directory unchanged and load the copy; do not link to files outside your directory.
   Build every mock-up on `--hq-*` variables. Put anything you add or change in a separate `tokens/proposed.css`,
   loaded after the copy, so the difference from today is one readable file. List each proposed token in the
   rationale with its value and its reason.
2. **`tokens/palettes.css`: the dark palettes.** In the app, a dark palette always overrides the token file's base
   dark values, and the initial one is Warm Graphite. Generate one `[data-palette="slate|graphite|harbor|sage"]`
   block per palette from `PALETTE_PRESETS` and the role mapping in `paletteTokens`
   (`packages/hq-ui/src/palettes.ts`). Treat Warm Graphite as "dark".
3. **`index.html`: a self-contained gallery.** One page, no network requests, no build step: system font stack,
   inline SVG icons, your own stylesheet and, if needed, one small script file (no inline handlers). It opens with
   a one-paragraph concept, then the required screens, then component and state sheets. Query parameters select
   what is shown: `?theme=light|dark`, `&palette=graphite|slate|harbor|sage`, `&screen=<name>`. With `screen` set,
   the page shows only that screen at exactly 1440 by 900 with no scrollbars.
4. **Write CSS the app could ship.** HQ's renderer runs under `style-src 'self'`: no `style` attributes and no
   injected style text. Use classes, data attributes and custom properties in your stylesheet; set dynamic values
   from script with `element.style.setProperty`. Animate `transform` and `opacity` only, with `--hq-duration-*`
   and `--hq-ease-*` tokens (new curves go in `proposed.css`).
5. **Motion, shown twice.** Live: CSS transitions and animations that play in the HTML on hover, press, click or
   on a short loop, and stop under `prefers-reduced-motion`. Static: a `motion` screen that lays out three or four
   key frames for each required demo, because a PNG cannot show movement. Include a motion spec table: trigger,
   element, property, duration token, curve, distance or scale, reduced-motion behaviour.
6. **`renders/`: PNGs at 1440 by 900.** Render every required screen in light and in dark, one at a time, with
   headless Chromium at `/usr/bin/chromium` and these flags: `--headless=new --disable-gpu --hide-scrollbars
   --force-device-scale-factor=1 --window-size=1440,900 --virtual-time-budget=4000
   --screenshot=renders/<screen>-<theme>.png`, followed by the `file://` address of your `index.html` with
   `?theme=<theme>&screen=<screen>`. Add `--no-sandbox` only if Chromium will not start without it. Name files
   `<screen>-light.png` and `<screen>-dark.png`; add `-slate`, `-harbor` or `-sage` for extra palette renders.
   Render at least one screen in a second dark palette. Where a brief asks for 760 by 560, render that size as
   well and suffix it `-760`. Open every PNG and fix clipped text, overlaps, missing icons and weak contrast
   before you finish.
7. **`rationale.md`.** The direction's name and one-paragraph concept; what changes from today and why, citing
   baseline screenshots or source paths; an answer to each numbered design question in this brief; each improved
   flow step by step, naming the expected-but-missing behaviours it adds (use the `EB-…` ids from synthesis
   section 5 where they apply); component and state specifications; the motion spec; accessibility (contrast
   figures for new pairs, focus, keyboard paths, reduced motion, forced colours); implementation notes (files,
   tokens and components that change, and what stays); anything that needs a data-model, service or root-config
   change, listed separately; risks; and an honest critique of the weakest parts.

**Rules.** Fictional data only (existing fixtures use names such as "Larkspur Tea Co." and "Atlas Weekend
Market"). No personal data, host names, absolute paths or secrets in any file you write; the absolute path in the
render command is typed at the shell and must not be saved. No third-party screenshots or logos; describe
reference patterns in words. Every status colour is paired with a word or a shape. Every interactive element has
a visible focus state in the mock-up.

**Done when** every required screen exists in light and dark PNGs you have looked at; the page works from
`file://` with the network off; reduced motion stops all movement; no proposed colour pair fails contrast without
being called out; and the rationale answers every design question.
