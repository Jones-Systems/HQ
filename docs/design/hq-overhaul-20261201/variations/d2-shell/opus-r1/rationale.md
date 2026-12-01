# Quiet Frame — D2 shell chrome, round 1, producer opus-r1

Stance: **refined evolution**. Keep HQ's identity and fix how consistent, calm and well made it is. The parallel
producer is doing the bolder evolution.

Open `index.html` for the gallery. `?screen=<name>&theme=light|dark[&palette=slate|graphite|harbor|sage][&platform=mac|win|other]`
shows one screen at its native size, and `&still=1` settles every entrance animation for captures. All data is
fictional (Larkspur Tea Co., BusinessLessons, App Development, a planner of garden and market chores).

## 1. Concept

**One frame, the same everywhere.** Today each domain draws its own chrome. Design stacks a top bar, a tab row
and a "Cached · About data" provenance row before any content, and repeats its tab row in its own sidebar. Social
and Work add a domain status row. The welcome card floats over the sidebar and the page. Two palettes answer
Ctrl K. Quiet Frame keeps everything that makes HQ recognisable and gives every domain the same anatomy:

1. **Title bar, 40 px.** The location as a crumb, a return pill when you followed a link, and the one search
   field that opens the one palette. It is also the drag region, with room for macOS traffic lights or Windows
   caption buttons.
2. **Domain rail, 64 px (or 208 px expanded).** Design, Social, Work and Wiki, each with a status pip when its
   source needs attention. The footer is always in view and holds setup progress (a ring), source health (a
   pips capsule), appearance and Settings.
3. **Secondary sidebar, shell-owned.** The same header (a real scope switcher), the same sentence-case groups,
   counts at rest and a sliding filled selection in Design, Social, Work, Wiki and Settings. It is fed by each
   module's existing `DomainNavSource`.
4. **Page head, 44 px.** View tabs, filters, tools and the domain's status as shape + word with its fix beside
   it. In Design this is the compact, fixed tab row the owner asked to keep. It now holds view switches and
   tools, not navigation.

Three rules make it feel like one system:

- **Places are filled, values are raised.** Where you are (rail item, sidebar row, Settings category) gets the
  filled `--hq-surface-selected` pill that slides. What you chose (view tab, version, palette, motion setting)
  gets a raised thumb with `--hq-shadow-thumb` that slides.
- **Status is always a shape plus a word**: ● Ready, ○ Sample data, ◌ Indexing, ◐ Stale, ▲ Unreachable,
  ■ Failed, ⊘ Not available. The same seven appear in the rail, sidebar, page head, palette and Settings.
- **Motion explains direction.** Going deeper (Settings, a child view) comes in from the right. Coming back
  comes in from the left. Siblings cross-fade without a rise. Under reduced motion every change is instant.

## 2. What changes from today, and why

| Today (baseline) | Quiet Frame | Why |
| --- | --- | --- |
| Up to four chrome rows before content in Design. Top bar, then the tab row (Projects, Resources, Review, Requests, Runs), then "Cached · About data", then the page title near y≈160 (`001`, `006`). Social and Work add a status row (`002`, `003`). | Two rows: title bar (40) + page head (44). Content starts at y=84 in every domain (`design-light`, `work-light`, `social-light`). | Synthesis 1.5: content starts 140 to 200 px down. One anatomy is easier to learn. |
| Design's tab row and its sidebar repeat each other ("Projects" twice, `001`). | The shell sidebar owns the Design areas as groups (Projects, Resources, Review, Requests, Runs) with sections as rows and children (Compare › Strip, Before / after…). The tab row keeps its place and height but holds the view tabs and tools. | The owner's decision keeps the row, so it gets a single job. |
| Scope is a sentence in the top bar ("PROJECT Local projects ▾", plus "X is scoped by Y" copy). | The sidebar header is a scope switcher with a kind label and a name (Project · Larkspur Tea Co., Brand · All brands, Repositories · All repositories). Work says plainly that "Planner items aren't project-scoped" and shows "All planning". | It answers the honesty question (brief D2 Q4) where the scope applies. |
| Two palettes on Ctrl K: the shell's "Search HQ" and Design's "Commands" (`001`, `057`). The shell palette is a flat list of "Go to X / Open X" rows with type words on the right, no groups and no key hints (`057`). | One palette (`palette`, `palette-search`, `palette-none`): Continue, Recent, Suggested in <domain>, Go to. When typing it shows Best match, Actions, Places, then records per domain, with filters on Tab, a verb on the selected row and key hints. | EB-SH-01. Design's `CommandPalette.tsx` is retired, and its commands register as actions. |
| Getting started is a 340 × ~620 px card over the sidebar and the left third of the page (`001`, `021`). Collapsed, it is a floating "Getting started · 2/5" pill over the sidebar (`022`, `057`). | A progress ring in the rail footer. Its sheet opens anchored to the ring, can be dismissed, and never covers content when closed. When setup is complete the ring turns into a check, then leaves the rail (`onboarding`). | EB-SH-02. |
| Inspector shows a keyboard list by default (`001`). | The inspector shows the selection (Selected · After panel: version, source, size, changes). Shortcuts are revealed in place by holding Ctrl/⌘ (`chords`) and listed by `?` in the palette. | EB-SH-06, EB-SH-07. |
| Appearance is a three-icon toggle in the top bar (`001`). Source status is a "Sources" pill in the top bar. | Both move to the rail footer: an Appearance button with a menu (Light, Dark, System and the four palette swatches), and a Sources capsule of three status pips with a menu (`states`). | The top bar is left for location and search. The footer is always in view, as the brief requires. |
| Panels snap open and closed. A collapsed sidebar leaves no affordance (`117`, `118`). | The sidebar column animates (240 ms, content clips and never reflows). When collapsed, a focusable grip marks the edge, and hovering the edge for 300 ms peeks the sidebar as an overlay (`collapsed`). Dragging below 152 px and releasing collapses it. | EB-SH-03. |
| Uppercase "PROJECTS"-style eyebrows in sidebars and the inspector. Four page-title sizes. | Sentence-case group labels (`--hq-type-group`). One page-title style per page type. | It is quieter and closer to how HQ writes elsewhere. |
| Settings looks like a different app: its own header and its own left list (`005`, `102`). | Settings uses the same frame: categories in the shell sidebar, a return pill ("Back to Wiki"), the crumb "Settings › Overview", and the gear filled in the rail (`settings`, `appearance`, `updates`). | One frame. Entering and leaving explain themselves with direction. |
| 760 × 560: the sidebar and inspector compete for 700 px (`011`–`019`). | At under 900 px wide the sidebar folds into a section trigger in the page head that opens a flyout over a soft scrim. The crumb keeps only the domain, and search drops its key hints (`narrow`, `narrow-flyout`). | It honours the 760 × 560 minimum. |

## 3. Answers to the coordinator's eight questions

### 3.1 Domain rail
- **Compact, 64 px (default).** Icon above a 10.5 px label. The item for the current place is filled with the
  sliding pill (`--hq-pill-bg`) and shows its label in bold. Hover tints the item (`--hq-rail-item-bg-hover`).
  Press scales the icon to 0.97. Focus draws a 2 px `--hq-focus` ring inset. Tooltips show the name and the
  shortcut after 500 ms (`--hq-delay-tooltip`).
- **Expanded, 208 px.** Double-click or drag the rail edge, or use the palette action. Rows show label + status
  word ("Sample", "◌ Indexing"). Key caps appear only on hover or focus, so the trailing column never shows a
  row of invisible keys (`wiki-light`).
- **Status / connection summary.**
  - A pip on the domain icon appears only when that source needs attention: ◌ Indexing, ▲ Unreachable,
    ■ Failed. "Sample data" stays quiet in the rail and says so in the page head.
  - The footer **Sources** capsule shows one pip per source. It opens a menu with every source's state and
    "Recheck all" / "Manage in Settings" (`states`).
- **Footer (always in view, top to bottom).**
  - Getting started: a ring with a count. Hidden for good once dismissed or complete.
  - Sources capsule.
  - Appearance: Light, Dark, System + palette swatches + "Appearance settings".
  - Settings: the gear, which becomes filled when Settings is open.
- **Motion.** The pill translates with the existing spring (`--hq-ease-spring`, 240 ms). The icon of the new
  current item settles from 0.88 to 1. The label weight changes at once.

### 3.2 Secondary sidebar
- **Header, 44 px.** A scope switcher: a tile, kind and name, with a chevron menu. Next to it, the collapse
  button (Ctrl/⌘ \\). Settings shows a plain title instead of a switcher.
- **Groups.** Sentence-case labels. A chevron appears on hover, and groups collapse with `interpolate-size`
  height and a −90° chevron. Rows are 30 px, and children are 28 px, indented 24 px. Rows have an icon, a label
  and a trailing count.
- **Row states.**
  - Counts are quiet numbers, never key caps.
  - Row states are default, hover (tint), current (filled pill, bold), contains-current (bold parent), focus
    (2 px ring) and not available ("Later" tag, `aria-disabled`).
  - A status lead (a repository's ◌ while it indexes) or an attention marker carries hidden words for screen
    readers.
- **Selection.** One pill per sidebar slides between rows, including into children. On a domain switch the pill
  does not slide across domains: the sidebar content swaps in place.
- **Collapse / restore grip.**
  - The splitter is an 8 px hit area on a 1 px hairline. After 300 ms of hover intent it shows a 2 px accent
    line.
  - Dragging shows the live width.
  - Below 152 px a "Hide" label appears, and releasing collapses the sidebar.
  - Double-click restores the stored width, from 184 to 360 px.
  - Collapsed: a 14 × 40 px grip sits on the sheet edge, focusable, Enter restores. Hovering the edge for 300 ms
    peeks the sidebar as an overlay with a pin button.
  - Keyboard: with focus on the splitter, ← → resize by 16 px, Home/End go to min/max, Enter toggles.
- **Resize motion.** `grid-template-columns` of the sheet animates over 240 ms with the standard curve. The
  sidebar's inner column has a fixed width, so its content clips instead of re-wrapping during the motion.

### 3.3 Top chrome
- **Title bar, 40 px, three columns.**
  - Start: the HQ mark over the rail (or traffic lights on macOS), the return pill when present, then the crumb.
  - Centre: search, `clamp(220px, 26vw, 360px)`.
  - End: Windows caption-button reserve (138 px, `titleBarOverlay`).
  - The whole bar is `-webkit-app-region: drag`, and controls are `no-drag`.
- **Crumbs.** Domain icon + area + section (+ view): "Design › Review › Compare › Before / after". Only the
  segments that changed roll in (6 px, 160 ms), so the crumb reads as a location, not a banner. On macOS the
  crumb starts at the sheet edge after the 78 px traffic-light inset.
- **Design's tab row.** It stays compact (44 px) and fixed as the page head, now holding:
  - the view tabs (Strip, Before / after, Swipe stage, Matrix);
  - the version pickers (v3 Nov 24 ⇄ v4 Nov 28);
  - the inspector toggle.

  Area navigation moved to the sidebar. Alt+1…5 still jumps between Design areas (now sidebar groups), and F6
  still cycles regions.

### 3.4 One command palette
- **Layout.** 680 px wide, anchored 13 vh from the top, over a soft scrim (`--hq-scrim-soft`). Under the input
  sits a filter row (All, Actions, Places, Wiki, Work, Social, Design) with live counts; Tab and Shift+Tab cycle
  it. The footer has ↑↓ Move, ↵ Open, Tab Filter, Esc Close and a status on the right.
- **Empty.**
  - **Continue**: the return target when there is one ("Back to Social · Overview", Alt+← / ⌘[).
  - **Recent**: the last four places or records with relative times.
  - **Suggested in <current domain>**: that module's top actions, for example Capture to Inbox (N).
  - **Go to**: the four domains with Ctrl/⌘ 1…4.
- **Typed.**
  - **Best match**: a strong place match, with a bonus for the current domain and area.
  - **Actions**: up to 3. **Places**: up to 3, "N more · Tab".
  - Then **records per domain** (Wiki pages show a snippet with the match underlined, plus Work cards, Social
    drafts and Design references).
  - The selected row shows its verb (Go, Open, Run) with ↵.
- **No results** (`palette-none`). It says what was searched and admits partial coverage ("App Development is
  still indexing (2 of 3 steps), so its pages may be missing"). It keeps three fallbacks on the keyboard: search
  Wiki full text, capture to Inbox, new Social draft.
- **Loading.** Records from a source that is still answering show a single "Searching Work…" row with ◌ in
  their group's place. Places and actions never wait.
- **Module commands.** Each module registers actions with title, detail, icon, keys and scope (any or a
  domain). Design's existing commands become actions and places; its own palette and its "Commands" button go.
  `?` opens the palette filtered to Shortcuts.
- **Motion.** The scrim fades in over 160 ms. The panel drops 6 px and scales 0.98→1 with the spring (240 ms),
  and closes in 90 ms on the exit curve. Selection changes are instant.

### 3.5 Settings full page
- **Category nav** in the shell sidebar: "Data sources" (Overview, Social & Work, Local Wiki, Projects & Jones),
  each with a status lead; "App" (Appearance, Updates, the latter with an attention dot when an update is ready).
- **Overview** (`settings`).
  - Data sources: a summary line ("○ 2 using sample data · ◌ 1 indexing · ○ 2 not set up · Checked 2 minutes
    ago"), then one row per source with an icon, name, shape + word, an explanation and the one action that fixes
    it (Set up, Manage). "Recheck all" sits top right.
  - "Opening this page runs no checks" is stated, because navigation never starts work.
  - An **App** group summarises Appearance and Updates.
- **Appearance** (`appearance`).
  - Theme tiles: Light, Dark, and a diagonal System tile that says "Following your device: Dark".
  - Four palette preview cards (Warm Graphite marked Default).
  - **Motion**: Follow system / Full / Reduced (EB-ST-03).
  - **Customize <palette>**: role rows with swatch, hex field and live contrast against text, labelled AAA, AA
    or Low; Reset per edited role.
- **Updates** (`updates`). Installed version, source revision, channel and last checked; the available update
  with a determinate download bar and plain words ("52.1 MB of 84.0 MB · About 20 seconds left · your session
  stays open"); preferences.
- **Enter / return.**
  - Entering (gear, Ctrl/⌘ ,, or the palette) is "deeper": the sidebar content comes 12 px in from the right and
    the page rises 8 px.
  - The return pill ("Back to Wiki"), Esc on the page, or Alt+← / ⌘[ go "shallower": the sidebar content comes
    in from the left and the page fades without a rise.
  - Category changes are siblings: the pill slides and the page cross-fades (EB-SH-08).
  - Theme changes cross-fade the whole window over 160 ms with a root view transition (EB-ST-04).

### 3.6 Getting started
- It lives in the rail footer as a 20 px ring with the count of finished steps. Its sheet (356 px) opens beside
  the rail, anchored to the ring's bottom edge, with:
  - title and short promise, segmented progress, and a time estimate;
  - four domain tiles with their state;
  - five steps with Set up / Try buttons;
  - a footer with "Lives in the rail · reopen from Ctrl K" and "Hide for good".
- It closes on Esc, outside click or the ring, and returns focus to the ring. It never opens by itself after the
  first launch.
- Ticks draw in 240 ms. When all five are done, the ring becomes a check for one visit, then leaves the rail. It
  can still be reopened from the palette ("Show getting started").

### 3.7 Domain-switch and section-switch transitions
- **Domain switch** (rail click, Ctrl/⌘ 1…4, palette Go to).
  - The rail pill slides with the spring and the icon settles.
  - The sidebar content swaps in place: opacity plus a 4 px rise, 160 ms.
  - The page rises 8 px over 240 ms, 40 ms later.
  - Only the changed crumb segments roll.
- **Section switch** (sidebar row, Alt+1…5). The sidebar pill slides. The page cross-fades over 160 ms without a
  rise, because it is a sibling, not a new place. The crumb rolls its last segment.
- **View switch** (page-head tabs). The raised thumb slides (translate + width, spring) and the body cross-fades.
- **Deeper / shallower.** In from the right or from the left, 12 px, 240 ms. This is used only for Settings and
  for opening a record from a list.
- **Reduced motion.** All of these become instant. The direction is still told by the crumb and the return pill.

### 3.8 Narrow window (760 × 560)
- The rail stays at 64 px. Under 900 px of width the sidebar column folds away.
- The page head starts with a **section trigger** (sidebar icon + current section + chevron). It opens the full
  sidebar as a flyout over `--hq-scrim-soft`, with a close button. Choosing a row closes the flyout.
- The crumb shows only the domain, because the page head names the section. Search keeps its field (176 px) but
  drops its key hints. Work's capture field becomes an icon button. Filters collapse behind one button.
- Boards scroll horizontally inside the page. The inspector hides and is reachable as an overlay from the page
  head.

### Mapping to brief D2's six questions (`synthesis/variation-briefs.md`)
1. **Rows above a page: two.** Domain status goes in the page head as shape + word + fix. Freshness ("Cached")
   goes in the page head as a quiet note ("Showing the copy from 9:12 AM"). "About data" goes to the domain's
   row in Settings › Data sources, reachable from the Sources menu.
2. **Design.** The tab row owns view switches and tools. The shell sidebar owns navigation, hosting each
   module's `DomainNavSource`.
3. **Palette.** See 3.4.
4. **Project switcher.** It is a scope switcher in the sidebar header that names the kind per domain (Project,
   Brand, Repositories). Work states that it is not project-scoped.
5. **Getting started.** See 3.6.
6. **Settings.** See 3.5.

## 4. Flows improved, step by step

**F1. First launch to first useful action** (EB-SH-02)
1. HQ opens on Design with the ring at 1 of 5. Nothing covers the sidebar or the page.
2. The ring shows a tooltip for its first visit only ("Getting started · 1 of 5").
3. Click the ring. The sheet slides 10 px out of the rail, focus lands on its title, and the domain tiles say
   what each domain is using now.
4. "Connect Work (Planner) › Set up" opens Settings › Social & Work (deeper transition) with the address field
   focused. The return pill reads "Back to Design".
5. Connect. The tick draws, the ring advances to 3 of 5, and the Work rail pip clears.

**F2. Find anything** (EB-SH-01)
1. Ctrl/⌘ K anywhere, including inside Design.
2. Empty: "Continue · Back to Social · Overview" is first, so following a link and coming back is one keystroke.
3. Type "comp". Best match is Compare (you are in Design › Review). Actions, Places, then Wiki pages with
   snippets.
4. Tab to "Wiki 3" to narrow. ↵ opens. The crumb rolls to the new place.
5. No match: say so honestly, admit indexing gaps, and offer fallbacks that keep the typed words.

**F3. Follow a link and come back**
1. In Wiki, a page links to a Work card. Open it: Work loads with the return pill "Back to Wiki · Pricing a market
   stall".
2. Alt+← / ⌘[, the pill, or Palette › Continue brings you back to the same Wiki page and scroll position (the
   shallower transition).

**F4. A source goes offline** (`states`)
1. The Work rail pip turns to ▲. The rail tooltip and `aria-description` say "Unreachable".
2. The page head says "▲ Unreachable · Showing the copy from 9:12 AM · changes queue until it's back · Retry".
3. The Sources capsule opens a menu of all three sources. "Manage in Settings" goes to the right row.
4. When Work is back, a toast confirms ("Work is back · 2 queued changes applied") and the pip clears.

**F5. Make room, then get it back** (EB-SH-03)
1. Ctrl/⌘ \\, drag past 152 px, or the header button: the sidebar folds over 240 ms.
2. The grip appears on the edge after 300 ms. Hovering the edge peeks the sidebar, and leaving closes it.
3. Enter on the grip, the shortcut again, or double-click the splitter restores the previous width.

**F6. Change the look** (EB-ST-03, EB-ST-04)
1. Use the rail's Appearance button for a quick switch (Light, Dark, System, swatches), or open
   Settings › Appearance.
2. The window cross-fades over 160 ms. Captured artwork never changes.
3. The Motion setting reaches every animation through `html[data-hq-motion]`, which the tokens already honour.

**F7. Discover shortcuts** (EB-SH-07, EB-CV-09)
1. Hold Ctrl/⌘ for 450 ms. Badges appear on every rail item, footer button, sidebar row and page-head tool that
   has a shortcut. Releasing hides them in 90 ms.
2. `?` opens the palette filtered to Shortcuts.
3. Tooltips use one delay (500 ms) and one style everywhere.

## 5. Component and state specs (see `?screen=sheets`)

| Component | Size | States | Notes |
| --- | --- | --- | --- |
| Rail item | 52 × 48 (compact), 192 × 34 (expanded) | default, hover, press, current (pill), focus, with pip (◌ / ▲ / ■) | `aria-current="page"`, `aria-keyshortcuts`, roving tabindex inside the rail |
| Rail footer button | 52 × 36 | ring n/5, open, complete→leaves, sources capsule (all quiet / one offline), appearance, settings (current) | Each opens a popover anchored to the rail edge; Esc returns focus |
| Scope switcher | 100 % × 36 | default, hover, open | Kind label + name; Settings shows a title instead |
| Sidebar group | label 16 px + rows | expanded, collapsed, hover (chevron shows) | `aria-expanded`, Left/Right arrows collapse/expand |
| Sidebar row | 30 px (child 28) | default, hover, current, contains-current, focus, disabled ("Later") | Count as quiet text; status lead or attention shape with hidden words |
| Splitter | 8 px hit, 1 px line | idle, intent (300 ms, 2 px accent), dragging (live width), snap (< 152 px, "Hide"), collapsed (grip + peek) | `role="separator"`, `aria-valuenow/min/max`, keys ← → Home End Enter |
| Title bar | 40 px | mac / win / other, with or without return pill, narrow | Drag region; crumb `aria-current="location"` on last segment |
| Page head | 44 px | with tabs, with filters, with section trigger (narrow), with status + fix | Segmented thumb is a "value" (raised) |
| Palette | 680 × ≤ 660 | empty, typed, filtered, no results, loading group | `role="combobox"` input, `listbox` + `group`, `aria-activedescendant` |
| Getting-started sheet | 356 × ≤ (100 % − 58) | open, step done, all done | `role="dialog"`, labelled by its title |
| Toast | 320 min | success (auto-dismiss 4 s), failure (stays, with action) | `role="status"` / `alert` |

## 6. Motion spec

The live table is also in the gallery under Motion, and the 12-tile motion lab is `?screen=motion`. Every
duration and curve is an existing token: fast 90, base 160, slow 240, slower 360 ms; standard, enter, exit and
the `linear()` spring. Only transform, opacity and colour animate, plus the sidebar grid column for collapse
(see Risks).

| Trigger | Element · property | Duration | Curve | Distance / scale | Reduced motion |
| --- | --- | --- | --- | --- | --- |
| Domain switch | rail pill · translate | slow 240 | spring | between items | jumps |
| Domain switch | new current icon · scale | slow 240 | spring | 0.88→1 | none |
| Domain switch | sidebar content · opacity, translateY | base 160 | enter | 4 px | instant |
| Domain switch | page · opacity, translateY (+40 ms) | slow 240 | enter | 8 px | instant |
| Section switch | sidebar pill · translate, height | slow 240 | spring | between rows | jumps |
| Section switch | page · opacity | base 160 | standard | — | instant |
| View switch | tab thumb · translate, width | slow 240 | spring | between tabs | jumps |
| Crumb change | changed segments · opacity, translateY | base 160 | enter | 6 px | instant |
| Enter Settings | sidebar content · opacity, translateX; page rise | slow 240 | enter | 12 px from right; 8 px | instant |
| Return | sidebar content · opacity, translateX; page opacity | slow 240 / base 160 | enter / standard | 12 px from left | instant |
| Palette open | scrim · opacity; panel · opacity, translateY, scale | base 160 / slow 240 | standard / spring | 6 px, 0.98→1 | instant |
| Palette close | panel, scrim · opacity, scale | fast 90 | exit | 1→0.98 | instant |
| Sidebar collapse / restore | sheet · grid column; splitter · left | slow 240 | standard | sidebar width | instant |
| Edge peek | overlay · translateX | slow 240 in / base 160 out | enter / exit | sidebar width | instant (300 ms intent kept) |
| Splitter intent | line · width, colour | base 160 | standard | 1→2 px | instant |
| Group collapse | items · height; chevron · rotate | slow 240 | standard | content / −90° | instant |
| Hold Mod 450 ms | badges · opacity, scale (12 ms stagger) | base 160; out fast 90 | spring / exit | 0.85→1 | instant, no stagger |
| Footer popover | opacity, translateX, scale | base 160; out fast 90 | enter / exit | 4 px, 0.98→1 | instant |
| Getting-started sheet | opacity, translateX, scale | slow 240; out fast 90 | enter / exit | 10 px, 0.98→1 | instant |
| Tick / ring | stroke-dashoffset | slow 240 / slower 360 | enter / standard | stroke | drawn at once |
| Theme change | root view transition · opacity | base 160 | standard | — | instant |
| Toast | opacity, translateY, scale | slow 240; out fast 90 | spring / exit | 12 px, 0.98→1 | instant (4 s auto-dismiss kept) |
| Tooltip | opacity | fast 90 | standard | — | instant (500 ms delay kept) |
| Indexing pip | rotate | 1.1 s loop | linear | 360° | static arc; the word carries it |

Captured artwork (`data-hq-content`) is never in any of these. Compare panels, version thumbnails and canvas
artboards stay still and unfiltered while their chrome moves.

## 7. Accessibility

**Contrast of new pairs** (WCAG 2.x ratios, computed from the token values):

| Pair | Light | Warm Graphite |
| --- | --- | --- |
| Selected row text on pill (`text-selected` / `surface-selected`) | 12.2 | 7.7 |
| Group label (`text-subtle` on `nav`) | 4.9 | 6.3 (Slate 6.4, Harbor 6.2, Sage 6.0) |
| Count (`text-muted` on `nav`) | 6.0 | 7.8 |
| Key cap text (`text-muted` on `surface-raised`) | 6.4 | 6.0 |
| Accent text on surface (status words, links) | 6.6 (info) | 6.4 |
| Warning word on surface (▲ Unreachable) | 6.0 | 7.1 |
| Chord badge (`canvas` on `text`) | 13.2 | 11.8 |
| Focus ring / splitter accent vs `nav` (non-text, ≥ 3) | 6.1 | 6.9 |

The collapsed grip's border is only 1.5:1. The grip is identified by its chevron (`text-muted`, 6.4:1) and its
raised shadow, not by the border.

**Focus.**
- One ring everywhere: 2 px `--hq-focus`, inset on rail items and rows, 2 px offset elsewhere.
- Popovers, the palette and the getting-started sheet trap focus and return it to their trigger.
- The flyout at narrow widths returns focus to the section trigger.

**Keyboard.**
- Regions:
  - F6 / Shift+F6 cycle rail → sidebar → page head → content → inspector.
  - Ctrl/⌘ 1…4 picks a domain, Ctrl/⌘ , opens Settings, Ctrl/⌘ K the palette, Ctrl/⌘ \\ the sidebar,
    Ctrl/⌘ Shift \\ the inspector.
  - Alt+← / ⌘[ goes back, and Alt+1…5 picks a Design area.
- Inside regions:
  - The rail and sidebar use roving tabindex with ↑↓, and Home/End. In the sidebar ←→ collapse and expand
    groups.
  - The splitter takes ← → Home End Enter.
- Holding Ctrl/⌘ reveals every shortcut. Nothing is hover-only: the peek has keyboard parity in the grip and
  the shortcut.

**Screen readers.**
- Status pips are decorative. Every pip has words in `aria-description` or visually hidden text ("Work,
  Unreachable").
- The palette announces the result count in a polite live region. The no-results text is `role="status"`.

**Reduced motion.**
- `prefers-reduced-motion` and the new Motion setting both set the existing `html[data-hq-motion=reduce]` path.
  All duration tokens become 0 and the spinner stops; its word remains.
- Intent delays (300 ms peek, 450 ms chords, 500 ms tooltip) stay, because they prevent accidental opens.

**Forced colours.**
- The pills and thumbs are hidden.
- Current places (rail, sidebar, Settings), selected values (tabs, filters) and the selected palette row get a
  2 px `Highlight` outline instead.
- The sheet edge and the splitter line use `CanvasText`.
- Status shapes keep `currentColor`, so the shape still carries meaning without colour.
- The prototype's forced-colours block is in `quiet-frame.css`.

## 8. Implementation notes

**Changes (renderer only):**
- `apps/desktop/src/PresentationShell.tsx`: new grid with a title bar row, rail column and sheet. It hosts the
  sidebar for every domain through `ModuleNavHostProvider` (`packages/hq-ui/src/nav/host-context.tsx`), turned
  on by default.
- `apps/desktop/src/shell/TopBar.tsx` becomes the title bar. Crumb, return pill (from
  `navigation/ReturnPill.tsx`) and search trigger stay. `ProjectSwitcher.tsx` moves to the sidebar header as the
  scope switcher. `SourcesStatus.tsx` and `AppearanceControl.tsx` move to the rail footer as popovers.
- `apps/desktop/src/shell/Rail.tsx`: compact/expanded modes, footer slots (getting started, sources,
  appearance, settings), the sliding pill, and status pips from `services/domains.tsx`.
- `packages/hq-ui/src/nav/DisclosureNav.tsx` / `CompactNav.tsx` become the one sidebar: header slot, sentence-case
  groups, counts and the sliding pill. `CompactNav` is the narrow flyout. Modules keep their nav sources:
  `modules/social/nav/`, `modules/work/nav/`, and Design's `createDesignNavSource`.
- `packages/hq-ui/src/components/Splitter.tsx`: intent highlight, snap-to-collapse threshold, collapsed grip and
  edge peek.
- `modules/design/ui/src/view/DesignChrome.tsx`: hosted mode by default. The tab row keeps its slot and holds
  view tabs and tools. Area buttons, the sidebar duplicate, the "Cached · About data" row and the inspector's
  keyboard list are removed. `CommandPalette.tsx` in Design is removed, and its commands register with
  `apps/desktop/src/navigation/commands.ts`.
- `apps/desktop/src/navigation/CommandPalette.tsx`, `search.ts`, `match.ts`, `destinations.ts`: groups, filters,
  Continue/Recent, no-results fallbacks and module action registration.
- `apps/desktop/src/onboarding/GettingStarted.tsx`: from floating card to rail ring + anchored sheet.
- `apps/desktop/src/settings/*`: render inside the shell frame (categories as a nav source), the Overview App
  group, and contrast labels in the role editor (`appearance/PaletteSettings.tsx`).
- `appearance/AppearancePanel.tsx`: the Motion row. `appearance/theme-switch.ts`: a root view transition on
  change.

**Stays:**
- Rail order and the Settings position.
- Every existing shortcut.
- Tokens other than the proposals below, the four palettes and their role mapping.
- `data-hq-content` rules.
- Return-pill semantics.
- Each module's nav source contract.
- Stored shapes `hq.appearance.v1`, `hq.palette.v1`, `hq.onboarding.v1`.

**Proposed tokens** (all in `tokens/proposed.css`):

| Token | Value | Reason |
| --- | --- | --- |
| `--hq-size-rail-width-expanded` | 208px | Expanded rail with labels, status words and keys |
| `--hq-size-pagehead-height` | 44px | One page-head height in every domain (Design's tab row height today) |
| `--hq-size-nav-row` / `-child` | 30px / 28px | Sidebar row rhythm |
| `--hq-size-sidebar-min` / `-max` | 184px / 360px | Splitter bounds |
| `--hq-size-sidebar-snap` | 152px | Drag below and release to collapse |
| `--hq-size-palette-width` | 680px | One palette width |
| `--hq-size-titlebar-caption-win` | 138px | Windows caption-button reserve |
| `--hq-size-search-width` | clamp(220px, 26vw, 360px) | Title-bar search field |
| `--hq-type-group` | 500 11.5px/16px | Sentence-case group labels replacing uppercase eyebrows in nav |
| `--hq-type-kbd` | 500 10.5px/1 | Key caps and chord badges |
| `--hq-delay-intent` | 300ms | Splitter highlight and edge peek |
| `--hq-delay-tooltip` | 500ms | One tooltip delay (EB-CV-09) |
| `--hq-delay-chord-reveal` | 450ms | Hold Mod to reveal shortcuts |
| `--hq-scrim-soft` | light-dark(rgba(24,35,54,.16), rgba(0,0,0,.42)) | Palette and flyout scrim, lighter than the modal scrim |
| `--hq-kbd-bg` / `-edge` / `-fg` | surface-raised / border-strong / text-muted | Key caps |
| `--hq-nav-row-bg-hover` | surface-hover | Sidebar row hover |
| `--hq-pill-bg` | surface-selected | The filled "place" pill |
| `--hq-shadow-palette` | light: 0 24 64 / 0 4 12 + 1 px ring; dark: 0 28 72 + white 7 % ring | Palette elevation |
| `--hq-shadow-peek` | directional right shadow (light / dark) | Edge peek and narrow flyout |
| `--hq-shadow-thumb` | 1 px lift + 1 px ring (light / dark) | The raised "value" thumb, grip and key caps |

**Separate: data-model, service or root-config changes.**
- A motion preference needs a new stored key (proposed `hq.motion.v1`: `system | full | reduced`). Existing
  stored shapes do not change.
- Windows `titleBarOverlay` and macOS `trafficLightPosition` / `titleBarStyle: hiddenInset` are main-process
  `BrowserWindow` options.
- Expanded-rail state and sidebar widths need persistence. Use the existing layout store if it has room;
  otherwise add a new `hq.shell-layout.v1`.
- Palette records from Work, Social and Design need a search entry point per module (Wiki already has one).
  These calls only read; navigation still never starts work.

## 9. Screens and renders

`renders/<screen>-<theme>.png` at 1440 × 900 (760 × 560 for `narrow*`), captured serially with `&still=1`:
`design`, `social`, `work`, `wiki`, `palette`, `palette-search`, `palette-none`, `settings`, `appearance`,
`updates`, `onboarding`, `collapsed`, `chords`, `states`, `sheets`, `motion`, `narrow`, `narrow-flyout`, each in
`-light` and `-dark` (Warm Graphite). Other palettes: `work-dark-harbor`, `appearance-dark-sage`,
`palette-search-dark-slate`.

Brief D2's screen names work as aliases: `shell-design`→design, `shell-social`→social, `shell-work`→work,
`shell-narrow`→narrow, `settings-overview`→settings, `settings-appearance`→appearance, `getting-started`→onboarding,
`panels`→collapsed. Panel mid-drag and splitter states are on `sheets`, and the motion storyboard is `motion`.

## 10. Risks

- **Grid-column animation.** Animating `grid-template-columns` is not transform/opacity-only. It relayouts the
  page per frame, though only the sheet's grid is affected because the sidebar's inner column has a fixed width.
  If it profiles badly on large Work boards, the fallback is a transform slide of the sidebar plus one reflow
  at the end.
- **Hosted Design by default** touches Design's keyboard model (Alt+1…5, F6). The existing hosted mode already
  routes these, but regressions in the Design tests are likely and must be budgeted.
- **One palette** concentrates load. Typing cannot wait on slow sources, so record groups must stream in under
  places and actions that answer at once. Ranking needs tuning against real data.
- **Title-bar drag regions** differ per OS, and an Electron config change is needed. A crumb that is all
  clickable segments leaves less area to drag the window by.
- **Status pips** are small (8 px). They rely on shape as well as colour and always have words nearby, but
  people may still miss them; the page-head status is the primary signal.
- **Hold-Mod chord reveal** can collide with OS behaviour (macOS ⌘-hold, Windows Ctrl-drag). It must cancel on
  any other key, pointer movement with a button down, or window blur.

## 11. Honest critique

- **The prototype does not follow the renderer's CSP.** It uses many inline `style` attributes and some
  injected markup for speed. The shippable design is class-based, and tokens, components and rules are defined
  in `quiet-frame.css` and `tokens/proposed.css`. Still, a reviewer cannot treat the HTML as drop-in code. The
  gallery prototype also uses Liberation Sans in headless captures, so ⌘ ⇧ ↵ are drawn as small SVG glyphs.
- **The expanded rail is the least necessary piece.** With page-head status and the Sources capsule it adds
  little, and it is a second layout to maintain. I would cut it if round 2 needs budget.
- **The Design inspector is still a list of facts.** "Selected · After panel" is better than a keyboard list,
  but real property editing belongs to D3.
- **The palette's no-results fallbacks are guesses** about the most likely next step: Wiki full text, capture,
  new draft. They need observation.
- **Settings search (EB-ST-01) is delegated to the palette.** Every Settings row is a place there, and there is
  no field on the page itself. This is defensible with one palette, but some people will look for a field first.
- **The `?` shortcuts view and the loading group** are specified but not drawn as screens.
- **The sources capsule is clever but cryptic** at a glance. Three tiny shapes need the tooltip or the menu
  before they mean anything. First-run users need the getting-started tiles to learn them.
- **Refined evolution is conservative by definition.** If the coordinator wants the frame to feel new, this
  direction will look like tidying. Its value is coherence and fewer surprises, not novelty.
