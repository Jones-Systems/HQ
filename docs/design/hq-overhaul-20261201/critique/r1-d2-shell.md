# Round 1 critique — D2 Shell (rail, navigation, palette, Settings, onboarding, status)

Reviewer: OV-F2 (Opus 5.5, xhigh). This is a neutral review: an Opus model judging one Opus and one Fable direction.
Inputs: both variation folders, `variations/BRIEF.md`, `synthesis/design-synthesis.md` (D2, motion §3, EB-SH and
EB-ST tables), `baseline/summary.md`, `baseline/flow-walk.md` and `baseline/shots/`, `research/top-patterns.md`,
`critique/r1-d1-build-spec.md` (tokens), and the shell builder's Phase 1 branch
`design/hq-overhaul-b2-shell-20261201` (PR #263), read with `git show` only, including its
`docs/ui-map/surfaces-shell.md`.

| | **Quiet Frame** (`variations/d2-shell/opus-r1/`) | **Meridian** (`variations/d2-shell/fable-r1/`) |
| --- | --- | --- |
| Stance | Refined. One flat frame, the same anatomy in every domain | Bolder. The window is a desk; work lives on rounded sheets 8 px above it; the rail is a map and the sheet moves the way you moved |
| Evidence | 39 renders, gallery, 494-line `rationale.md` | 50 renders, gallery with concept text, motion lab and spec table, token list. **No `rationale.md`** (the run hit its usage limit). Flows, accessibility notes and self-critique are therefore unspecified, not wrong |
| Prototype hygiene | 113 inline `style="…"` attributes. The rationale admits it does not follow CSP `style-src 'self'` | No inline `style` attributes; 9 CSSOM writes, which CSP allows. Navigation runs through `document.startViewTransition`, the same mechanism as the kit's `navigateWithTransition` |

Render names below are the files in each folder's `renders/`. Baseline numbers are prefixes in `baseline/shots/`.

## 1. What each direction is, in one look

**Quiet Frame** (`design-light`, `work-light`, `settings-light`). There is a 40 px title bar with the crumb, a return
pill and one centred search field. Below it are a 64 px rail and a shell-owned sidebar fed by each module's
`DomainNavSource`. Each page has a 44 px head that holds view tabs, tools and the domain's status as shape + word +
fix. The rail footer holds a setup ring, a three-pip "Sources" capsule, an appearance popover and the Settings gear.
There are seven status shapes, each always paired with a word. Places get a filled pill; chosen values get a raised
thumb. Motion is small: 4–12 px, mostly 160–240 ms.

**Meridian** (`shell-design-light`, `shell-work-dark`, `settings-overview-light`). The rail and the navigator sit
on the window background. The page is a rounded sheet with a lit top edge, and the inspector is a second
"companion" sheet. The title strip holds a sidebar toggle, ← → arrows and a centred bar. At rest the bar shows the
location as a path ("Design / Review / Canvas ⌘K"); opened, it grows in place into the only palette. The navigator
owns every section. Design's tab row holds the title, the current section's views, scope words and tools, and never
navigation (`states-tabrow`). Status sits in plain words in the navigator foot. Getting started docks inside the
navigator. Moving down the rail brings the next sheet up from below (24 px); moving up brings it from above; Back
only fades. Resting on a rail item for 400 ms peeks that domain's sections (`peek`).

## 2. Flow-by-flow walk-through

Each flow was walked as a user, through the renders and the prototype code, in light and dark. "Today" cites the
baseline. "Phase 1" is what PR #263 already ships.

### F1. First launch and Getting started

- **Today:** a 340 × 620 card covers the sidebar and page (021). Its pill then floats over footers (022, 063, 097).
  Its progress ring reads as a spinner. "Add a Wiki repository" is ticked while it still says "Indexing…" (J1).
- **Phase 1:** Getting started is a row of the workspace column below the module. It shows "N of 5" with five
  still segments and no ring, folds to a slim bar and hides with Undo.
- **Quiet Frame** (`onboarding`): a ring in the rail footer, and a 356 px sheet anchored to it that names each
  domain's state and lists five steps with Set up / Try.
  - Good: tiles that say what each domain uses now ("Sample data", "Indexing").
  - Problem: open, the sheet covers the sidebar and the left of the page, as today's card does. It still opens on
    first launch ("never opens by itself *after* the first launch").
  - Problem: the 20 px ring is the same visual the baseline flagged as a spinner.
  - Problem: "Add a Wiki repository — App Development is indexing… · Done" repeats the X3 contradiction.
- **Meridian** (`first-run`, `getting-started`): the card docks at the bottom of the navigator and never covers the
  sheet. Its active step expands with a primary action ("Connect Work…"). It folds toward a counted ring in the rail
  foot. Settings › Overview has a "Getting started · Show" row, which gives it a durable home.
  - Problem: docking in a 232 px navigator squeezes navigation. At 900 px tall the Review group already drops below
    the fold (`first-run`), and at 560 px tall there is almost no navigator left.
  - Problem: the rail foot shows a dashed spinner-like ring *while* the card is docked, so the same progress shows
    twice.
  - Problem: it repeats the ticked-while-indexing contradiction (`states-command`, "Add a Wiki repository ✓
    Indexing…").
- **Verdict:** neither beats Phase 1's docked workspace row. Keep that row. Take Meridian's expanded active step
  with its one primary action and its Settings › Overview row. Take Quiet Frame's domain tiles, as a one-line state
  per step rather than a second grid. Reject both rail rings. Fix the step-done rule: a step is done only when its
  source reports Ready. Indexing is "in progress", with a still marker.

### F2. Switch domains with the mouse and the keyboard

- **Quiet Frame:** a click or Ctrl/⌘ 1–4 slides the rail pill on the spring. The sidebar swaps in place (4 px,
  160 ms) and the page rises 8 px over 240 ms, 40 ms later. Only the changed crumb segments roll. The rail uses a
  roving tabindex.
  - It is calm, and it matches the synthesis choreography and today's page transition (fast out, slow in).
  - Status pips appear only when a source needs attention (◌ ▲ ■). "Sample data" stays quiet in the rail.
- **Meridian:** the old sheet fades in 90 ms and the next rises 24 px from below or above, depending on direction.
  The trip to or from Settings at the foot runs on `slower`. The pill is one shared element. The live prototype
  really does this, through View Transitions.
  - The direction rule is learnable. Over a working day, though, a 24 px deck shift on every Ctrl+1–4 is three
    times the synthesis distance. It is motion the user did not ask for and gains little information from: the
    rail pill already says where you went.
  - Every domain carries a pip at rest (Design green, Social and Work blue, Wiki dashed: `shell-design-light`). A
    pip that is always there stops meaning "look here".
  - View Transitions make the page inert while they run: up to 360 ms for collapse, rail expand and Settings. The
    synthesis says large motion "never blocks input" (§3.1).
- **Verdict:** Quiet Frame's choreography. Meridian's attention-only pips are not drawn (its pips are always on),
  so take Quiet Frame's pip rule. Directional deck motion is owner decision 2.

### F3. Find a command and a Design section from the palette

- **Today:** Ctrl+K inside Design opens a Design-only palette that answers "work" with "No matching commands" (057,
  058).
- **Phase 1:** one palette fed by the kit command registry, with groups, shortcut keys, disabled reasons and
  recents.
- **Quiet Frame** (`palette`, `palette-search`, `palette-none`): a 680 px panel at 13 vh. A filter row (All,
  Actions, Places, Wiki, Work, Social, Design) shows live counts and cycles on Tab. The typed groups are Best match,
  then Actions (≤ 3), then Places (≤ 3 with "N more · Tab"), then records per domain with snippets. The match is
  underlined, and the verb shows on the selected row ("Go ↵").
  - "comp" puts Design › Review › Compare first, with a bonus for the current domain. Strip, Matrix and Swipe stage
    appear as places, so Design's hidden modes (baseline #20) become findable.
  - No results says what was searched and admits the indexing gap ("App Development is still indexing (2 of 3
    steps)"). It keeps three fallbacks that carry the typed words.
  - This is the strongest palette in either set.
- **Meridian** (`palette-open`, `palette`, `states-command`): the bar grows into a 640 px palette anchored at the
  top. Its empty groups are Continue, On this page · <section>, Go to. Its typed groups are Go to, In Design,
  In Social, In Work, In Wiki, then full-text fallback.
  - Nested pages: "Dark palette…" previews each palette live as you arrow through them, and Enter keeps it. `?`
    opens the shortcut sheet.
  - It also has "Search is unavailable · commands still work", a loading group, Tab scope and a `>` actions-only
    prefix.
  - Defects:
    - Continue's first row is the page you are on ("Autumn launch · Canvas · 2 min ago").
    - The no-results state does not mention indexing gaps.
    - The "zzz" no-results frame shows "Wiki 1" on its scope tab while the list says nothing matched.
- **Verdict:** Quiet Frame's layout, ranking and honest empty state. Add Meridian's nested pages (the palette
  preview and the shortcut sheet), its search-unavailable and loading states and its "On this page" group name.
  Phase 1 already supplies the single registry, recents and disabled reasons. No module registers commands yet,
  though, so Design's own palette still answers Ctrl/⌘K inside Design. Retiring it is a Design-lane change.

### F4. Go back after a cross-domain jump

- **Today:** the Back pill floats over Work's header, and the page leaks a route slug (062).
- **Phase 1:** Back sits in the top bar after the project switcher, with Alt+← / ⌘[.
- **Quiet Frame** (`states`): a return pill at the start of the title bar names the trail ("Back to Wiki · Pricing a
  market stall"). The palette's Continue group offers the same return. Back plays "shallower" motion: in from the
  left, no rise. Settings uses the same pill ("Back to Design").
- **Meridian** (`states`, `settings-*`): the title strip always shows ← and → arrows, plus a return pill beside them
  after a reference ("← Social · Overview"). Inside Settings there is a *third* back, "Back to Wiki · Home · Esc",
  in the navigator.
  - The → arrow implies a browser-style history that HQ does not have. That would be a new navigation model.
  - Three back affordances on one screen dilute the one that matters.
- **Verdict:** Quiet Frame's single pill plus Phase 1's placement. No permanent ← / → arrows.

### F5. Read source status when a service is down or stale

- **Today:** status disagrees between surfaces. Work says "Reachable" while it is down; Wiki says "Indexing" in
  Settings and "Ready" in the domain (127, 137).
- **Phase 1:** one derivation, "Last reachable · HH:MM", is shown the same way everywhere.
- **Quiet Frame** (`states`):
  - The Work rail pip turns to ▲.
  - The page head says "▲ Unreachable · Showing the copy from 9:12 AM · changes queue until it's back · Retry".
  - The Sources capsule opens a menu of the three sources, with Recheck all and Manage in Settings.
  - The seven-shape vocabulary is the clearest status language in either set.
  - Defect: "changes queue until it's back" and the recovery toast "2 queued changes applied" promise an offline
    write queue. Today Work says "changes paused" (J25). Promising a queue needs a Work capability, or else it is
    untrue.
  - Defect: the capsule's three 6 px shapes mean nothing until opened (its own critique says so).
- **Meridian** (`states`):
  - A square pip on the rail.
  - A banner in the sheet: "Can't reach the Work service. Showing what loaded at 10:42 AM. New cards and edits are
    paused".
  - "Offline · loaded 10:42 AM · Retry" in the navigator foot.
  - The Sources menu has a fix per row.
  - This copy is honest about pausing.
  - Defect: the same outage appears as "Offline", "Can't reach" and a red square in three places.
  - Defect: the Settings meter says "0 of 5 connected" while two of its five segments are filled
    (`settings-overview`).
  - Defect: nav counts disagree with page counts (Status board "2" beside "14 cards").
- **Verdict:** Quiet Frame's vocabulary and placement (page head + rail pip + Sources menu), with Phase 1's derived
  wording ("Last reachable · HH:MM") and Meridian's honest "edits are paused" copy. Keep Phase 1's labelled chip
  rather than the pip capsule.

### F6. Change appearance and the dark palette

- **Quiet Frame:**
  - The rail footer opens a quick menu: Light, Dark, System and the four swatches.
  - Settings › Appearance (`appearance`) has theme tiles, with System as a diagonal tile that says "Following your
    device: Dark". It has four palette cards, a Motion row (Follow system / Full / Reduced), and role rows with hex
    fields and live AAA/AA labels.
  - A theme change cross-fades the window over 160 ms.
- **Meridian** (`settings-appearance`):
  - It has the same tiles plus a Motion card. Palette cards show their real five-colour strips. Role rows carry
    "Edited · Reset" and a low-contrast warning ("3.6:1 · needs 4.5:1").
  - A live preview card stays in view while you edit.
  - The palette nested page in the bar previews palettes without opening Settings.
- **Verdict:** Meridian's Appearance page is the better one: strip cards, a preview that stays in view, and the
  warning next to the row it concerns. Quiet Frame's quick menu is useful, but Phase 1 already keeps the segmented
  control in the top bar. Both add a Motion preference. That needs a new stored key, so it is an owner/root item
  (§4).

### F7. Use Settings with a locked control

- **Today:** many controls are disabled with no path to enabling them (Updates, Planner settings, exports). There
  is a checked-and-disabled checkbox (J19, baseline #18).
- **Phase 1:** locked Settings controls explain why.
- **Neither direction draws a locked control.**
  - Quiet Frame's only "not available" state is a sidebar row tag ("Later").
  - Both draw a working update download (`updates`, `settings-updates`). Meridian's is a good five-step model:
    Found → Downloading → Verify → Ready → Next launch.
  - The real app says "Updates unavailable". A working updater is a capability neither the shell builder nor these
    renders can provide.
- **Verdict:** a gap in both. The spec takes Phase 1's locked pattern and adds an anatomy: reason, what unlocks it,
  and where to go. Use Meridian's five steps only as the layout for an updater that exists. Until then the page
  states plainly that updates are unavailable in this build.

### F8. Collapse the rail and the sidebar

- **Today:** the rail has no visible collapse button (tooltip only), and collapsed splitters show as bright stubs
  (115, 117, 118).
- **Phase 1:** a visible fold control under Settings, persisted in `hq.rail.v1`. The rail is forced compact below
  1000 px.
- **Quiet Frame** (`collapsed`, `sheets`):
  - The sidebar collapses on Ctrl/⌘ \\, by dragging below 152 px, or from its header button.
  - The splitter shows a 2 px accent after 300 ms of intent. Collapsed, it leaves a 14 × 40 focusable grip.
  - Hovering the edge for 300 ms peeks the sidebar as an overlay with a pin.
  - It animates one grid track over 240 ms and is honest about the relayout risk.
  - The expanded rail (208 px) it calls "the least necessary piece".
- **Meridian** (`panels`, `shell-work`, `peek`):
  - The navigator collapses through the title-strip toggle. The sheet's edge travels to the rail (360 ms, no
    overshoot).
  - Splitters snap at 208 / 232 / 264.
  - The expanded rail gives each place one live line ("Sample data · 14 cards · …"), but every line truncates at
    208 px.
  - Peek shows another domain's sections from the rail without leaving the current page.
- **Verdict:**
  - Quiet Frame's splitter states, grip and edge peek, built on the kit `Splitter` that Phase 1 already gave
    `panelRef` gliding.
  - Meridian's rail peek is the most original idea in the set. It is hover-first, so it belongs in round 2 with a
    keyboard path (→ on a rail item), not in the Phase 2 build.
  - Skip the live-line expanded rail; it truncates.

### F9. A 760 × 560 window

- **Quiet Frame** (`narrow`, `narrow-flyout`):
  - Under 900 px the sidebar folds into a section trigger in the page head ("▤ Status board ▾") that opens a
    flyout over a soft scrim.
  - The crumb keeps only the domain, and search drops its key hints.
  - The board scrolls inside the page.
  - Small defect: the trigger and the page title both say "Status board" a few pixels apart.
- **Meridian** (`narrow-*`, `shell-narrow`):
  - Under 1000 px the sheet docks to the window edges (the desk gutter goes, correctly).
  - The navigator becomes a drawer opened from the title-strip toggle. Settings categories become a strip, and
    Design's views fold into a menu.
  - Defect: the "Saved · 5 items" toast sits over canvas artwork at bottom-left.
- **Verdict:** both work. Quiet Frame's section trigger keeps location and navigation in one control in the page,
  which suits a window this small. Take Meridian's "views fold into one menu" for Design's tab row and its Settings
  category strip.

### F10. Keyboard only

- **Quiet Frame** specifies the full map:
  - F6 regions.
  - Roving tabindex in the rail and sidebar.
  - Splitter keys.
  - Ctrl/⌘ \\ for the sidebar and Ctrl/⌘ Shift \\ for the inspector.
  - Holding Ctrl/⌘ for 450 ms reveals badges (`chords`).
  - Defect: the chord badge "Ctrl \\" overlaps the "All planning" chip.
  - Risk: holding Ctrl/⌘ collides with OS behaviour, which its own critique admits.
- **Meridian** draws a full shortcut sheet (`palette`, nested page) and focus states on every rail, row, tab and
  strip element (`states-nav`). The prototype supports arrow-key splitters. Without a rationale there is no written
  keyboard model for the peek or the bar.
- **Verdict:** Quiet Frame's map, minus chord reveal (keep it in round 2 only), plus Meridian's `?` shortcut sheet
  as a palette page.

### F11. Forced colours

- **Both** hide the sliding pills and outline current places in `Highlight`.
  - Meridian also borders every float (sheet, palette, peek, popover, drawer, setup card, toast, banner, return
    pill, bar) in `CanvasText`.
  - Quiet Frame borders only the sheet.
- **Neither rendered a real forced-colours capture.** Both are CSS-only claims.
- Meridian sets `forced-color-adjust: none` on pips. That keeps their brand colours in a high-contrast theme, which
  is the opposite of the D1 rule (shapes keep `auto`).
- **Verdict:** Meridian's border coverage, with the D1 pip rule. Round 2 must render a real forced-colours capture.

### F12. Reduced motion

- **Quiet Frame:**
  - Everything becomes instant.
  - Intent delays stay (300 ms peek, 450 ms chords, 500 ms tooltip).
  - The spinner stops and its word remains.
  - Direction is still told by the crumb and the pill.
- **Meridian:**
  - Every loop rests on its settled frame, and view transitions are skipped when reduced.
  - Its toast drain hairline is static under reduced motion. D1 says the drain bar keeps running, because it shows
    the time left (WCAG 2.2.1).
- **Verdict:** both are adequate. The spec uses D1's fade floor (90 ms opacity only) for the palette, popovers,
  toasts and the getting-started fold.

## 3. Recommendation

**Build on Quiet Frame, with an exact list of Meridian merges, on top of Phase 1.** Quiet Frame is the closer fit
to the frame PR #263 already shipped. Its status vocabulary, palette and keyboard model are the most complete, and
its motion stays within the synthesis budget. Meridian has the stronger single ideas, and they port cleanly. The
desk-and-sheets frame, directional deck motion and the location-inside-the-search-bar are not adopted for Phase 2.
They are rendered head-to-head in round 2 (decisions 1, 2 and 6).

| Take from Quiet Frame | Take from Meridian | Keep from Phase 1 (PR #263) |
| --- | --- | --- |
| Flat frame, 40 px title bar, 44 px page head; content starts at y = 84 | Design tab row = title + current section's views + scope words + tools, never navigation; the "who owns what" contract (`states-tabrow`) | One registry-fed palette, recents, disabled reasons |
| Seven status shapes, always with a word; pips only when attention is needed | Palette nested pages: live dark-palette preview, `?` shortcut sheet; "Search is unavailable · commands still work"; loading group; "On this page" group | Derived status "Last reachable · HH:MM", same everywhere; labelled Sources chip |
| Palette layout: filter row with counts, Best match, ≤ 3 per group with "N more · Tab", snippets with the match underlined, verb on the selected row, honest no-results with indexing gaps and typed-word fallbacks | Appearance page: palette strip cards, preview that stays in view, per-row "Edited · Reset" and low-contrast warning | Getting started docked as a workspace row, five steps, no ring |
| Return pill naming the trail; Back motion fades without a rise | Active getting-started step expands with one primary action; Settings › Overview "Getting started · Show" row | Back in the title bar; module-section crumbs |
| Splitter states, collapsed grip, edge peek; Ctrl/⌘ \\ | Float borders in forced colours on every overlay | Toasts cleared on domain switch |
| Settings in the shell frame: crumb "Settings › Overview", "Opening this page runs no checks" | Honest outage copy ("edits are paused") | Locked Settings controls that explain why |
| Narrow: section trigger in the page head opening a flyout | Narrow: Design views fold into one menu; Settings categories as a strip | Rail fold control; forced compact below 1000 px |

## 4. Open owner decisions (with recommended defaults)

| # | Decision | Options | Recommended default | Why |
| --- | --- | --- | --- | --- |
| 1 | Frame: floating sheets or today's flat frame | (a) Flat frame. The workspace keeps today's single rounded leading corner (`--hq-radius-sheet`) and the inspector stays a column. (b) Meridian's desk: 8 px gutters, a sheet shadow, the inspector as a companion sheet | **(a)** | (b) costs 24–32 px of width at 1440 and a shadow on the largest surface; at 760 it has to switch off anyway. It is a strong identity, so round 2 renders both on the same three screens |
| 2 | Directional rail transitions | (a) Synthesis page transition for every domain switch: old fades at `fast`, new rises `distance-md` (8 px) at `slow`; Back fades only. (b) Meridian's deck: 24 px from below or above by rail direction, `slower` to or from Settings | **(a)** | It is used dozens of times a day. Direction is already told by the pill. (b) also relies on View Transitions, which make the page inert while they run |
| 3 | Does the shell own every domain's section navigation? | (a) Yes, as the target: one sidebar anatomy hosting each module's `DomainNavSource` through `ModuleNavHostProvider`; Design's area buttons and duplicate sidebar go. (b) Modules keep their own sidebars; the shell only styles them | **(a), staged** | Both directions converge on it, and it removes baseline duplication (001). It needs module changes (Design hosted mode, Social and Work sources), so the Phase 2 shell build only prepares the host (spec §3.3) |
| 4 | Full-bleed Design board | (a) The shell guarantees a fill workspace with no padding, rests Getting started folded on the board, and leaves the rail and title bar in place. (b) A shell "focus" mode that also hides the rail and the getting-started row on request from a module | **(a)** now; (b) waits for D3 | (b) needs a module-to-shell request (a new window event or port), which is a cross-layer contract. The brief requires the rail footer to stay in view |
| 5 | Cross-module Day Desk reader | (a) No shell slot. Work keeps a Work-only Plan · Day (D4 decision 2a). (b) A shell-owned reader route over module read ports | **(a)** | Matches D4's recommendation. (b) crosses the module boundary that AGENTS.md keeps firm |
| 6 | Location in the search bar (Meridian's omnibar) vs separate crumb + search | (a) Separate clickable crumbs (Phase 1) and a search field. (b) One bar that shows the path at rest and becomes the palette | **(a)** | (b) loses click-to-go-up segments and truncates the domain to "W." on deep paths (`states-command`). It is novel and worth rendering in round 2 |
| 7 | Getting started home | (a) Phase 1 workspace row. (b) Navigator dock (Meridian). (c) Rail ring + anchored sheet (Quiet Frame) | **(a)** | Only (a) never covers content and never squeezes navigation. (b) and (c) both bring back a ring that reads as a spinner |
| 8 | Motion preference (Follow system / Full / Reduced) | (a) Add it, with a new stored key (`hq.motion.v1`). (b) Follow the OS only | **(a)**, as a root/owner item | Both directions want it (EB-ST-03). A new stored key is outside "storage keys unchanged", so it needs the owner |
| 9 | Hold-Mod chord reveal and rail peek | (a) Round 2 only. (b) Build now | **(a)** | Both are hover- or hold-first, with OS collisions and no settled keyboard parity |

## 5. Defects found

Severity: **high** blocks adoption of that piece as drawn; **medium** must be fixed before build; **low** is
polish.

### Quiet Frame (opus-r1)

| # | Sev | Defect | Evidence |
| --- | --- | --- | --- |
| Q1 | high | The prototype breaks CSP: 113 inline `style` attributes. The markup is not portable; only class rules and tokens are | `index.html`, `quiet-frame-sheets.js`; rationale §11 |
| Q2 | high | "Changes queue until it's back" and the "2 queued changes applied" toast promise an offline write queue that Work does not have ("changes paused" today) | `states`; baseline J25 |
| Q3 | medium | The Getting-started sheet still opens over the sidebar and page, including on first launch, and its 20 px ring repeats the spinner look the baseline flagged | `onboarding`; baseline #8 |
| Q4 | medium | "Add a Wiki repository · Done" while the text says "indexing…" | `onboarding`; baseline J1 |
| Q5 | medium | The Sources capsule's three tiny shapes mean nothing until opened | `design`, `states`; rationale §11 |
| Q6 | medium | The Updates page draws a working download, which the app cannot do ("Updates unavailable") | `updates`; baseline J19 |
| Q7 | low | Design's page head has no page title; location lives only in the crumb | `design` |
| Q8 | low | The chord badge "Ctrl \\" overlaps the "All planning" chip | `chords` |
| Q9 | low | Narrow: the section trigger and the page title repeat "Status board" | `narrow` |
| Q10 | low | The forced-colours block borders only the sheet, not the palette, popovers, toasts or the flyout | `quiet-frame.css` |

### Meridian (fable-r1)

| # | Sev | Defect | Evidence |
| --- | --- | --- | --- |
| M1 | high | Navigation and layout moves run through View Transitions. The page is inert for up to 360 ms, and the whole sheet, captures and any live preview included, is rasterised and animated. Synthesis §3.1 and §3.7 require that large motion never blocks input and that the preview's box never animates | `meridian.css:641-673`, `meridian-app.js:307` |
| M2 | high | No rationale: flows, keyboard model for peek and the bar, accessibility, risks and implementation notes are unspecified | folder listing |
| M3 | medium | Three back affordances (← arrow, return pill, navigator "Back to … Esc"), and a → arrow with no history model behind it | `states`, `settings-*` |
| M4 | medium | Settings meter "0 of 5 connected" beside two filled segments; nav count "Status board 2" beside "14 cards" | `settings-overview`, `shell-work`, `states` |
| M5 | medium | Pips on every rail domain at rest, so a pip no longer signals attention | `shell-design-*` |
| M6 | medium | Getting started docked in the navigator squeezes navigation (Review below the fold at 900 px), and a second ring shows in the rail foot at the same time | `first-run` |
| M7 | medium | "Add a Wiki repository ✓" while it says "Indexing…" | `states-command`, `getting-started` |
| M8 | medium | The deep-path bar truncates the domain to "W." | `states-command` |
| M9 | medium | The Updates page draws a working download | `settings-updates` |
| M10 | medium | `forced-color-adjust: none` on pips keeps brand colours in high-contrast themes | `meridian.css` forced-colours block |
| M11 | low | The appearance button is a sun that reads as a gear in light, while Settings is a sliders icon | `shell-design-light` rail foot |
| M12 | low | Continue's first row is the current page | `palette-open` |
| M13 | low | Mono type for "not checked", times, counts and dimensions renders as Liberation Mono and reads as debug output | `settings-overview`, `shell-design-*` |
| M14 | low | Uppercase eyebrows ("PROJECTS", "REVIEW") remain where Quiet Frame and the synthesis move to sentence case | `shell-design-*` |
| M15 | low | Expanded-rail live lines truncate at 208 px ("On this device · Autumn l…") | `shell-work-dark` |
| M16 | low | The "Saved · 5 items" toast sits over canvas artwork at 760 px | `narrow-light-760` |
| M17 | low | The toast drain hairline is static under reduced motion (D1 keeps it running) | motion spec table |

## 6. What both sets miss

- A drawn locked Settings control (reason, what unlocks it, where to go).
- A real forced-colours render.
- The loading-group and `?` sheet screens are drawn only by Meridian.
- A palette row for a command that cannot run in the current domain, drawn as a row (Phase 1 has the behaviour).
- An outage *recovery* moment that does not over-promise.
- The cross-domain Back in Settings at 760 × 560.
- What happens to the return trail when the user switches domain by the rail instead of Back. Phase 1 clears the
  single return frame on any `go()` or project switch. Keep that rule, and state it in the pill's tooltip so the
  disappearance is not a surprise.
