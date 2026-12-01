# Round 1 build spec — D2 Shell, Phase 2 (`apps/desktop/src`)

For the shell builder who shipped Phase 1 as PR #263 (`design/hq-overhaul-b2-shell-20261201`). This spec refines
that work. It does not restart it. The direction is the merge recommended in `r1-d2-shell.md` §3: Quiet Frame's
frame, status language, palette and keyboard model; a short list of Meridian ideas; and everything Phase 1 already
built.

## How to read this spec

- **Phase 1** names something PR #263 already ships. Leave its behaviour in place unless a row says "change".
- **New** is shell-side work inside the write cone.
- **[EXCLUDED: reason]** marks work that needs a new capability, a module change, a stored-key change or another
  layer. Do not build it. §14 collects these items with their owners.
- **[OWNER Dn]** points at decision n in `r1-d2-shell.md` §4. Build the recommended default shown.
- Tokens are written as `--hq-*` custom properties. The kit (PR #262) owns every `--hq-*` name. The shell defines
  only `--shell-*` locals, as `shell.css` already does (`--shell-rail-w`).

## 0. Ground rules

1. **Write cone.** `apps/desktop/src/**` and `docs/ui-map/**` only.
   - Nothing under `modules/**`, `packages/**`, `apps/desktop/electron/**` or `services/**`.
   - No contract, protocol or root-config changes.
   - Use the `@hq/ui` kit as exported. If a kit gap blocks a row, record it in §14 and build the fallback that row
     names.
2. **CSP `style-src 'self'`.**
   - No `style=` attributes and no injected `<style>`.
   - CSSOM writes (`el.style.setProperty`) and class or attribute toggles are allowed.
   - Port class rules and tokens from the mock-ups, never their markup. Quiet Frame's prototype has 113 inline
     styles.
3. **Preserved content.**
   - Nothing styles, filters, fades or names `[data-hq-content]` or its children for a view transition.
   - A wrapper may fade or move during a page transition.
   - A live preview frame's box never animates (synthesis §3.7, `docs/ui-map/design-chrome-interactive.md`).
4. **Navigation never starts work.** This covers opening Settings, the Sources popover or the palette, and switching
   domain or section. Only an explicit Check, Recheck all or Retry reads a source.
5. **Storage shapes are unchanged:** `hq.navigation.v1`, `hq.appearance.v1`, `hq.palette.v1`, `hq.rail.v1`,
   `hq.onboarding.v1`, `hq.palette.recents.v1`, `hq.recent-projects.v1`. A new key needs the owner (§14).
6. **One selection treatment.** Follow D1 §4.2.
   - "Selected" is the filled plane `--hq-surface-selected` (D1 name `--hq-selected-bg`) with weight 600, and this
     includes segmented thumbs (D1 decision D5).
   - Quiet Frame's "raised value thumb" is not built.

### 0.1 Token map

Use the left column, the kit names that exist on the PR #263 branch. If D1 (`critique/r1-d1-build-spec.md`) has
landed in the kit by build time, switch to its name in the right column. Never hard-code a value that has a token.

| Use | Kit today (PR #262 / #263) | D1 name when it lands |
| --- | --- | --- |
| Hover, colour, small exits | `--hq-duration-fast` 90ms | same |
| Popovers, crumbs, most exits | `--hq-duration-base` 160ms | same |
| Pages, palette, toasts, panels | `--hq-duration-slow` 240ms | same |
| Rail width glide, large layout | `--hq-duration-slower` 360ms | same |
| Press | `--hq-duration-instant` 60ms | same |
| Indicator glide (rail pill) | `--hq-duration-slow` + `--hq-ease-spring-snappy` | `--hq-duration-spring-snappy` (220ms) + `--hq-ease-spring-snappy` |
| Layout move, no overshoot | `--hq-ease-spring-soft` | `--hq-ease-spring-gentle` for floats; `--hq-ease-emphasized` for layout |
| Arrive / leave / stay | `--hq-ease-enter` / `--hq-ease-exit` / `--hq-ease-standard` | same |
| Small pop | `--hq-ease-spring` | same |
| Reduced-motion opacity floor | `--hq-duration-reduced-fade` 90ms (does not collapse) | `--hq-duration-fade-floor` |
| Distances | `--hq-motion-distance-sm` 4 / `-md` 8 / `-lg` 16 (0 when reduced) | adds `-xs` 2 |
| Scales | `--hq-motion-scale-enter` 0.96, `-press` 0.97, `-lift` 1.02 | adds `-popover` 0.98 for popovers and palette |
| Tooltip wait | `--hq-delay-tooltip` | `--hq-delay-tooltip` plus `--hq-delay-tooltip-skip` |
| Busy wait | JS constant `BUSY_DELAY_MS = 300` in `navigation/` | `HQ_DELAYS.busy` |
| Float shadow | `--hq-shadow-overlay` | `--hq-elev-2` (popovers), `--hq-elev-3` (palette, toasts) |
| Sizes | `--hq-size-titlebar-height` 40, `--hq-size-rail-width` 64, `--hq-size-rail-item-*`, `--hq-size-secnav-width` 232, `--hq-size-titlebar-inset-mac` 78, `--hq-size-control-*` | adds `--hq-size-row` 32, `--hq-size-toast` 360 |

**Opacity floor under reduced motion.** Any opacity animation that must survive reduced motion is timed
`max(var(--hq-duration-X), var(--hq-duration-reduced-fade))` and animates opacity only. Transforms keep the plain
duration, and the distance and scale tokens collapse to 0 and 1 on their own.

## 1. Frame and surfaces

Phase 1 grid (`shell.css`): `grid-template-columns: var(--shell-rail-w) minmax(0, 1fr)`,
`grid-template-rows: var(--hq-size-titlebar-height) minmax(0, 1fr)`. Keep it.

| Surface | Spec | Notes |
| --- | --- | --- |
| Window background (title bar + rail) | `--hq-canvas` | One plane, so the title bar and rail read as the frame |
| Workspace (`.workspace`) | `--hq-surface`. Leading top corner `--hq-radius-sheet` (12px); other corners 0. A 1px `--hq-border` hairline on the leading and top edges | **[OWNER D1]** flat frame. No 8px desk gutter, no sheet shadow, no companion inspector sheet |
| Workspace inner order (top to bottom) | domain status line (§3.6, only when needed) → `<main id="hq-content">` → Getting started row (§6) | Phase 1 order is kept; the status line is the change |
| Fill presentation (`.workspace.is-fill`, Design and Wiki) | Zero padding. Getting started rests folded (§6) unless opened this session | **[OWNER D4]** default (a). There is no shell focus mode |
| Read-only reference notice (`.shell-reference-notice`) | Unchanged: an info bar above the module | |

**What content start means here.** The shell owns two rows: the title bar (40) and the status line (28, often
absent). Module headers sit below them. The 44px page head that unifies every domain is
**[EXCLUDED: module change]** (§14).

## 2. Rail

Phase 1: `Rail.tsx`, `hq.rail.v1 {width, expanded}`, `RAIL_MIN 64`, `RAIL_COMPACT_MAX 95`,
`RAIL_EXPANDED_DEFAULT 200`, `RAIL_MAX 280`, a fold control under Settings, forced compact below 1000px.

### 2.1 Anatomy (top to bottom)

1. **Domain group.** Design, Social, Work and Wiki. One `role="navigation"` labelled "Domains", with a roving
   tabindex (Phase 1).
2. **Spacer.**
3. **Foot.** Settings (gear), then the fold control (Phase 1). Nothing else moves into the rail.
   - Sources and Appearance stay in the title bar (Phase 1).
   - Getting started stays in the workspace (§6).
   - No ring, capsule or second appearance button.

### 2.2 Item states

| Mode | Size | Content |
| --- | --- | --- |
| Compact (width ≤ 95) | `--hq-size-rail-item-width` × `--hq-size-rail-item-height` (52 × 48) | Icon 20 over a 10.5px label (`--hq-font-size-2xs`); the selected label is weight 600 |
| Expanded (96–280, default 200) | full width − 12 × 34 | Icon 16, label `--hq-font-size-md`; a trailing status word **only when the source needs attention**; keycap (`Kbd`, Ctrl/⌘ n) only on hover or focus-visible |
| Narrow window (< 1000px) | as compact | Splitter and fold control are absent (Phase 1) |

| State | Treatment |
| --- | --- |
| Rest | Icon `--hq-text-muted`, label `--hq-text-muted` |
| Hover | Background `--hq-surface-hover` at `--hq-duration-fast` `--hq-ease-standard` |
| Press | Icon `scale(var(--hq-motion-scale-press))`, down at `instant`, up at `fast` |
| Selected | The sliding pill (`.shell-rail-pill`, Phase 1) in `--hq-surface-selected`; label weight 600 and `--hq-text`; `aria-current="page"` |
| Focus-visible | 2px `--hq-focus` outline, offset −2px (inset) |
| Attention pip | **New** (§2.3) |

### 2.3 Attention pips (new)

Source: the same derived status that feeds the Sources chip (`useDataSources()` and `describe()` in
`services/observed-status.ts`). Social maps to the Social item, Work to Work and Local Wiki to Wiki. Design has no
remote source, so it never shows a pip.

| Derived state | Pip | Shown? |
| --- | --- | --- |
| Ready (fresh) | none | no |
| Sample data · not set up | none | **no**. The status line and Settings say it. A permanent pip stops meaning "look here" (defect M5) |
| Checking or indexing | ◌ info | yes |
| Last reachable · HH:MM (stale) | ◐ unknown | yes |
| Unreachable | ▲ warning | yes |
| Failed | ■ danger | yes |

- **Drawing.**
  - 8px, at the icon's top-end corner, with a 2px `--hq-canvas` ring so it separates from the pill.
  - Draw it with the kit `StatusIndicator` tone shape, decorative (`aria-hidden`).
  - The word joins the item's accessible description: `aria-describedby` → a visually hidden "Work: Unreachable".
- **Expanded rail.** The word shows as trailing text in the tone's text colour.
- **Motion.** None. A state change swaps at once. The kit indicator owns the checking spinner, and reduced motion
  stills it.
- **Kit gap.** If `StatusIndicator` has no distinct shape for a tone, use the closest shape and record the gap for
  D1 (StatusChip).

### 2.4 Rail motion

| Trigger | Element · property | Duration · curve | Reduced |
| --- | --- | --- | --- |
| Domain switch | `.shell-rail-pill` · transform (translateY, height) | `--hq-duration-slow` · `--hq-ease-spring-snappy` | jump |
| Domain switch | Newly selected icon · scale from `--hq-motion-scale-enter` to 1 | `--hq-duration-slow` · `--hq-ease-spring-snappy` | none |
| Fold or unfold (control, double-click, Enter on the splitter) | Rail width through the kit `Splitter` `panelRef` glide (Phase 1) | `--hq-duration-slower` · `--hq-ease-spring-soft` | instant |
| Fold or unfold | Labels · opacity (out first, in after the width settles) | out `--hq-duration-fast` `--hq-ease-exit`; in `--hq-duration-base` `--hq-ease-standard`, delayed by `--hq-duration-slow` | instant |
| Splitter drag | width | 1:1, no animation | same |

The rail never animates through a view transition. A view transition would make the page inert (defect M1).

## 3. Title bar

Phase 1 `TopBar.tsx`: brand, project switcher, return pill, crumbs, search, Sources chip, appearance, storage
warning.

### 3.1 Layout

Three zones on one 40px row. The start zone is `min-content` and shrinks; the centre is fixed; the end zone is
`min-content`.

| Zone | Order | Widths |
| --- | --- | --- |
| Start | macOS inset (`--hq-size-titlebar-inset-mac`), otherwise `--hq-size-titlebar-inset-other` · brand mark over the rail column · project switcher · return pill · crumbs | Project switcher ≤ 200px (name ellipsis) · return pill ≤ 240px · crumbs take the rest |
| Centre | Search trigger | `--shell-search-w: clamp(220px, 26vw, 360px)`; 176px below 1000px |
| End | Storage warning (when present) · Sources chip · Appearance control | Chip ≤ 220px |

**Shrink order** as the window narrows, applied in this sequence and never reversed:

1. Crumb middle segments collapse to "…".
2. The return pill shows only "← Back". The full label stays in `aria-label` and the tooltip.
3. The project switcher shows only its tile and short name, ≤ 120px.
4. The search key hint hides (Phase 1, < 1000px).
5. The Sources chip shows shape + count ("▲ 1").
6. Appearance becomes the cycle button (Phase 1).

The domain segment and the leaf never collapse before the middle segments.

Window chrome (frameless, `titleBarOverlay`, `trafficLightPosition`) is unchanged: **[EXCLUDED: electron]**. Add
`app-region` rules only if the window is already frameless at build time. Check `contents-factory.ts`; do not
change it.

### 3.2 Crumbs (Phase 1 + refinements)

- **Segments.**
  - Domain icon + domain label, then section (from `describeSection`), then view, when a module reports one.
  - Settings shows "Settings › <Category>".
  - Never route text (Phase 1).
- **Markup.** `nav aria-label="Location"` with an ordered list. Every segment except the leaf is a button that
  navigates to that level: domain home, then section. The leaf is text with `aria-current="location"`. Separators
  are `›` in `--hq-text-subtle`, `aria-hidden`.
- **Type.** `--hq-font-size-md`. The leaf is weight 600 in `--hq-text`; the others are `--hq-text-muted`.
- **Motion.** Only the segments whose text changed roll in. Opacity and translateY from `--hq-motion-distance-sm`,
  at `--hq-duration-base` `--hq-ease-enter`. Unchanged segments do not move. Reduced: instant.
- **[OWNER D6]** Crumbs stay separate from search. Meridian's location-inside-the-bar is round 2 only.

### 3.3 Return pill (Phase 1 + refinements)

- **Model.** Phase 1's single `returnFrame`. `go()` and a project switch clear it. Keep that rule.
- **Label.** "Back to <Domain> · <Section>", for example "Back to Wiki · Pricing a market stall".
  - Sized `--hq-size-control-sm` (24px) tall, with `--hq-radius-pill`.
  - Fill `--hq-surface-selected`, text `--hq-text-selected`, and a leading ← icon.
- **Keys.** Alt+← / ⌘[ (Phase 1). The tooltip shows the shortcut after `--hq-delay-tooltip`.
- **Appear.** It appears after the destination has landed: opacity + scale from `--hq-motion-scale-enter`, at
  `--hq-duration-base` `--hq-ease-spring`, with `transition-delay: var(--hq-duration-base)`.
- **Leave.** Opacity at `--hq-duration-fast` `--hq-ease-exit`. Reduced: opacity at `--hq-duration-reduced-fade`
  for both.
- **Settings** uses the same slot and style for its own back control. See §7.1.
- **Never** add permanent ← / → history arrows (defect M3). A forward history is **[EXCLUDED: new navigation
  model]**.

### 3.4 Search trigger (Phase 1)

- A button styled as a field. `--hq-surface-sunken` fill, 1px `--hq-border-control`, `--hq-radius-control`.
- Content: a 14px search icon, "Search or jump to…" in `--hq-text-subtle`, then `Kbd` Ctrl K (⌘K on macOS),
  hidden below 1000px.
- Name: "Search HQ and commands" (Phase 1 selector).
- Hover: border `--hq-border-strong` at `fast`.

### 3.5 Sources chip and popover (Phase 1 + refinements)

**Chip.**

- **Label.** The worst state's shape plus a short sentence:
  - "● Sources ready"
  - "○ 2 on sample data"
  - "◌ Wiki indexing"
  - "◐ Work last reachable 9:12"
  - "▲ Work unreachable"
  - "■ Social failed"
- **Ranking**, worst first: Failed, then Unreachable, then Last reachable, then Checking, then Sample, then Ready.
  With more than one at the worst level, use the count ("▲ 2 unreachable").
- **Name.** `aria-label` = "Data sources: <full sentence>" (Phase 1 prefix "Data sources: ").

**Popover.**

- **Shape.** 320px wide, anchored below the chip and end-aligned, `--hq-radius-popover`, `--hq-shadow-overlay`,
  padding `--hq-space-md`.
- **Title row.** "Data sources", then the muted line "Opening this runs no checks."
- **Rows.** One per source: Social, Work, Local Wiki, Project sources, Jones requests.
  - Each row has the source icon, the name, and shape + word in the tone's text colour.
  - The detail line is the derived wording, for example "Last reachable · 9:12 · not rechecked since" or "Showing
    sample data kept in this window".
  - Each row has **one** action:
    - Not set up: Set up, which opens Settings at that source.
    - Stale or unreachable: Check, which runs that source's existing check.
    - Ready: none. The row itself opens Settings.
  - A Check in progress shows "Checking…" after `BUSY_DELAY_MS`, and holds it for at least 600ms once shown.
- **Footer.** Recheck all (ghost) and Manage in Settings (link).
- **Keys.** Opening focuses the first action. Esc closes and returns focus to the chip (Phase 1).
- **Motion.** Open: opacity + scale from `--hq-motion-scale-enter` (D1: `-popover`), with the transform origin at
  the chip, at `--hq-duration-base` `--hq-ease-spring`. Opacity is timed `max(base, reduced-fade)`. Close: opacity
  at `max(fast, reduced-fade)` `--hq-ease-exit`.

### 3.6 Domain status line (change to Phase 1 `StatusStrip`)

Phase 1's `StatusStrip` in `services/domains.tsx` (shell-owned) becomes a single 28px line at the top of the
workspace.

- **When it shows.** Only when the current domain's source is not Ready-and-fresh. A Ready, fresh domain renders
  **no row** (zero height), so live domains gain a row.
- **Content.** Shape + word, then the detail, then one action, then nothing else.
  - "○ Sample data · not set up · Set up"
  - "◐ Last reachable · 9:12 · not rechecked since · Check"
  - "▲ Unreachable · showing what loaded at 10:42 · new cards and edits are paused · Retry"
- **Copy rule.** Use the wording `describe()` already derives.
  - Never promise queued or offline writes. "Changes queue until it's back" is **[EXCLUDED: Work capability]**
    (defect Q2).
  - Pause wording comes from the module's existing state ("changes paused", J25).
- **Style.** Background `--hq-surface`, a 1px `--hq-border` bottom edge, `--hq-font-size-sm`. The shape and word
  take the tone's text colour; the detail is `--hq-text-muted`; the action is a link button.
- **Toasts.** Phase 1 `registerStatusInView` stays: no toast for the domain whose line is on screen.
- **Motion.** When the line appears or disappears, the height changes at once with no animation (no module relayout
  per frame). Its content fades in at `max(base, reduced-fade)`.
- **Duplicates.** Remove the module "Example data" duplicate chip where the shell controls it. Where a module draws
  its own status chip, leave it: **[EXCLUDED: module change]**.

## 4. Command palette (Phase 1 + refinements)

Phase 1: `navigation/CommandPalette.tsx`, `commands.ts`, `host-commands.ts`, `recents.ts`, `search.ts`,
`match.ts`; the kit `command-registry.tsx`; recents (4, ids only); disabled rows with reasons; a polite count
region; "Search is unavailable" notice; close animation `hq-palette-out`.

### 4.1 Layout

| Part | Spec |
| --- | --- |
| Layer | Fixed; the scrim is `--hq-scrim` at the kit value (D1 adds a softer scrim; use it when it lands) |
| Panel | Width `min(680px, 100vw - 32px)`; top `12vh` (8vh below 700px of height); `--hq-radius-lg`; `--hq-shadow-overlay` (D1 e3); fill `--hq-surface-overlay` |
| Input row | 48px. Search icon · scope chip when a nested page or scope is active · input (`--hq-font-size-lg`) · `Kbd` Esc |
| Scope row | 36px. Chips: All, Actions, Places, Wiki, Work, Social, Design, Settings, each with a live count. Selected chip is filled. Below 760px it scrolls horizontally without a scrollbar and keeps the selected chip in view |
| List | `max-height: min(560px, 100vh - 12vh - 140px)`. Group label 24px (sentence case, `--hq-font-size-xs`, weight 600, `--hq-text-subtle`). Rows 36px (two-line rows 52px) |
| Row | 16px icon tile · title (match underlined: `text-decoration: underline 1px`, `text-underline-offset: 3px`) · detail in `--hq-text-muted` (path, type, time) · trailing: shortcut `Kbd`, or "Current" tag, or a verb on the active row ("Go ↵", "Open ↵", "Run ↵") |
| Active row | `--hq-surface-selected` fill, instant (no transition); `aria-activedescendant` |
| Footer | 32px. ↑↓ Move · ↵ Open · Tab Scope · ? Shortcuts · Esc Close; result count at the end ("16 results") |

### 4.2 Groups

**Empty query**, in this order:

1. **Continue.** "Back to <place>" when a `returnFrame` exists. Never the page you are on (defect M12).
2. **Recent.** Phase 1. Up to 4, ids only. A recent that equals the current place is skipped.
3. **On this page · <Section>.** Commands registered through `useRegisterCommands` for the current scope (Phase 1
   host groups).
4. **Go to.** Four domains with Ctrl/⌘ 1–4; the current domain has a "Current" tag and no shortcut.
5. **Settings and appearance.** Settings categories, "Dark palette…", Light / Dark / System.
6. **Help.** "Show getting started", "Keyboard shortcuts".

**Typed query:**

1. **Best match.** One row: the highest-scoring place or action, with a bonus for the current domain and section.
2. **Actions.** ≤ 3, then "N more · Tab".
3. **Places.** ≤ 3, then "N more · Tab". Domains, sections, Design modes from `destinations.ts`, Settings
   categories and Settings rows (§7.4).
4. **Records, per domain.** In Wiki, In Work, and so on: only what `search.ts` already answers (Wiki pages, Work
   cards). Wiki rows show a one-line snippet with the match underlined. Social drafts and Design references are
   **[EXCLUDED: module search entry points]**.
5. **Search.** "Search Wiki full text for '<query>'" (Phase 1 fallback).

**Scope (Tab / Shift+Tab).** Filters to one group or domain. The input keeps the query. The count region announces
"<n> results in <scope>".

### 4.3 States

| State | Content |
| --- | --- |
| Loading a record group | After `BUSY_DELAY_MS`, the group shows one placeholder row: "Searching Work…" with a still ◌. Places and actions never wait. Records replace the placeholder in place (no row animation) |
| No results | Title "Nothing in HQ matches "<query>"". Line 1: what was searched, listing only real sources ("Searched places, commands, Settings, Work cards and Wiki pages."). Line 2, only when a searched source is not Ready: the coverage gap from derived status ("Local Wiki is still indexing, so some pages may be missing." / "Work is unreachable, so its cards were not searched."). Then the "Instead" group, with fallbacks that exist only: Search Wiki full text. Module fallbacks (capture to Inbox, new draft) appear only if those modules register them as commands. The text is `role="status"` |
| Search unavailable | Phase 1 warning notice "Search is unavailable. Commands and navigation still work." above the list |
| Disabled command | Phase 1 `aria-disabled` row. Shape ⊘ before the reason in the detail column, `--hq-text-muted`. Enter announces "<title> is unavailable. <reason>" and keeps the palette open. The row stays in its group; it is never hidden |
| Scope with zero results | "No <scope> results. Tab to see all <n>." |

### 4.4 Nested pages (new)

A row whose title ends with "…" opens a page inside the palette. The input row shows a scope chip with the page
name; the input filters that page. Backspace on an empty input or ← at input start goes back. Esc closes the whole
palette.

| Page | Rows | Behaviour |
| --- | --- | --- |
| Dark palette… | Slate, Warm Graphite (Default tag), Harbor, Sage, each with a five-swatch strip | Arrow keys **preview** the palette live through the existing palette setter in `appearance/`. Enter keeps it. Esc or back restores the palette that was active on entry. When appearance is Light, the page notes "Applies when HQ is dark" and previews by switching to dark for the session; Esc restores both |
| Keyboard shortcuts | Groups "Everywhere in HQ" (from `navigation/shortcuts.ts`) and "On this page" (shortcut hints from registered commands) | Read-only list. Also opened by `?` in an empty palette input, and from the Help group |

### 4.5 Palette motion

| Trigger | Element · property | Duration · curve | Reduced |
| --- | --- | --- | --- |
| Open | Scrim · opacity | `max(base, reduced-fade)` · `--hq-ease-standard` | fade 90ms |
| Open | Panel · opacity + translateY(−`--hq-motion-distance-sm` → 0) + scale(`--hq-motion-scale-enter` → 1), top-centre origin | `--hq-duration-slow` · `--hq-ease-enter`; opacity `max(fast, reduced-fade)` | fade 90ms |
| Close | Phase 1 `hq-palette-out` | `--hq-duration-base` · `--hq-ease-exit` | fade 90ms |
| Result change, active row, scope change | none (instant). Rows never slide under the pointer | — | — |
| Nested page in or out | List · opacity + translateX(`--hq-motion-distance-md`, from the end side going in, start side coming back) | `--hq-duration-base` · `--hq-ease-enter` | instant |

The palette never uses a view transition.

## 5. Status popover

Covered in §3.5. Two rules apply across surfaces.

- **One wording.** The rail pip, Sources chip, popover, status line, Settings Overview and Getting started all read
  from `describe()`, with the same `useStatusNow()` clock. A test asserts that the five surfaces print the same word
  for each fixture state (§15).
- **One recovery message.** When an unreachable source answers again, the status line clears. One success toast,
  "Work is reachable again · checked 10:51", shows only if that domain's line is not on screen. Never "queued
  changes applied".

## 6. Getting started (Phase 1 + refinements)

Phase 1: an in-flow `.gs-anchor` row below `<main>`. `Steps` progress (5 segments + "N of 5"), no ring. States
`open | collapsed | hidden` in `hq.onboarding.v1`. Esc folds. Hide with an Undo toast. Reopen from palette
`help:welcome`. Folded below 900px of workspace width. Hidden while Settings is open.

| Change | Spec |
| --- | --- |
| **Done rule** (defects Q4, M7) | A step is done only when its outcome holds. `add-wiki` is done when at least one repository is Ready. While indexing, the step shows "In progress · Indexing 2 of 3" with a still ◌ and **no tick**. `connect-work` and `connect-social` are done when the source is configured *and* its last answer is reachable. An unreachable source shows "Set up · unreachable" in words. `look-around` and `command-palette` keep Phase 1 rules. A unit test covers each in `onboarding-state.ts` |
| **Active step** (from Meridian) | The first step that is not done expands. Two-line description plus **one** primary `Button` ("Connect Work…", "Connect Social…", "Add a repository…", "Try Ctrl K"). Other unfinished steps show a quiet "Set up" link button. Done steps collapse to one line with a tick |
| **Per-step state** (from Quiet Frame's tiles, as one line) | Each step's second line is the derived wording ("Work shows sample data until you add the Planner address"). There is no separate tile grid |
| **Open layout** | Max height 220px. The header row (32px) has "Getting started", the `Steps` segments, "N of 5", and Fold and Hide buttons. The step list is a single column at < 1200px of workspace width and two columns above. Long lists scroll inside the row |
| **Folded bar** | 32px: "Getting started · 2 of 5" · segments · "Show steps". Clicking anywhere on the bar opens it |
| **Fill presentation** (Design board, Wiki) | **[OWNER D4]** Rests folded unless opened in this session. Uses the same session-only flag as the narrow rule |
| **Settings home** (from Meridian) | Settings › Overview "App" group gains a "Getting started" row: "2 of 5 steps done" or "Hidden", with Show or Hide. It writes the existing `hq.onboarding.v1` states only |
| **All done** | "You're all set" with a tick for the current session, then `hidden`. The palette's "Show getting started" still works |
| **Motion** | Open and fold change the row height **at once** (the module above relayouts once, not per frame). The new content fades at `max(base, reduced-fade)` `--hq-ease-standard`. A newly ticked step's mark scales from `--hq-motion-scale-enter` at `--hq-duration-slow` `--hq-ease-spring-snappy`, and its row gets the kit `hq-flash` colour wash. Reduced: the mark appears and the flash stays (colour only) |
| **Not built** | A rail ring or a capsule, by either direction (**[OWNER D7]**) |

## 7. Settings

### 7.1 Frame and navigation

- **Frame.** Settings stays a full page in the workspace column (Phase 1: `<main hidden>` keeps the module mounted).
- **Rail.** The gear is selected (Phase 1).
- **Title bar.**
  - The crumb reads "Settings › <Category>".
  - The return-pill slot shows "Back to <Domain>" with Settings' own back control in Phase 1's pill style.
  - Settings' in-page back button is removed, so there is one back.
- **Esc** on the page returns to the domain, unless focus is in a text field or an open menu or popover handles it.
  The palette shortcut list names it.
- **Category list.** Keep it inside the Settings page, given the sidebar anatomy.
  - Width `--hq-size-secnav-width`.
  - Groups "Data sources" and "App" in sentence case.
  - 32px rows with an icon, a label and a trailing status lead (the source's shape when not Ready; an update dot
    only if an update is actually available).
  - The selected row is filled.
  - Keys: ↑↓ Home End move, Enter selects.
- **Below 960px** the list becomes a horizontal strip of 28px chips above the page (from Meridian), scrolling with
  the selected chip kept in view.

### 7.2 Overview

1. **Header row.** "Data sources", then Recheck all (secondary button) at the end.
2. **Summary line.** Counts by shape ("○ 2 on sample data · ◌ 1 indexing · ○ 2 not set up"), then "Checked HH:MM"
   at the end. The counts must equal the rows (defect M4). Use no meter.
3. **Rows.** One per source: icon tile, name, shape + word, the derived detail, and one fix action (as in §3.5).
4. **Note.** "Opening this page runs no checks. Recheck all reads each source once."
5. **App group.**
   - Appearance: "System · light right now · Warm Graphite when dark", with Change.
   - Updates: the real state (§7.5).
   - Getting started (§6).

### 7.3 Locked controls (refines Phase 1 `ReasonCheckbox`)

| Rule | Spec |
| --- | --- |
| Focusable | `aria-disabled="true"`, never native `disabled` (Phase 1) |
| Reason carrier | A permanent `.settings-row-reason` line under the control. **Remove the tooltip** (`.settings-reason`): D1 bans tooltips on disabled controls, and a tooltip must never be the only carrier |
| Reason anatomy | Up to three short parts on one line: **why** ("Updates are not available in this build."), **what unlocks it** ("Release builds can check for updates."), **where to go** (a link button when a real destination exists, such as "Set up Work" → Settings › Social & Work; otherwise nothing) |
| Locked-on value | Never a checked-and-disabled box (baseline #18). Render the value as text ("On · set by this build") with the reason line |
| Whole category locked | One info `InlineNotice` at the top of the category carries the reason once. Its rows show only "Not available" in `--hq-text-subtle`, without repeating the reason |
| Visual | Label `--hq-text-muted`, control at the kit's disabled tokens, shape ⊘ before "Not available". Not opacity (kit style test) |
| Focus | Focus lands on the control. `aria-describedby` points at the reason line |
| Forced colours | Control in `GrayText`. The reason line stays `CanvasText` (it must be readable) |

### 7.4 Settings rows as palette places (new; EB-ST-01)

- **Scope.** Every Settings category, plus these anchors:
  - Dark palette, Theme, Customize colours (Appearance);
  - Work address, Social address (Social & Work);
  - Repositories (Local Wiki);
  - Projects folder, Jones connection (Projects & Jones);
  - Update preferences (Updates).
- **Registration.** Register them as destinations in `navigation/destinations.ts`, with path detail "Settings ›
  Appearance".
- **On arrival.** Opening a row opens the category, scrolls the anchor into view, moves focus to its heading, and
  applies the kit `hq-flash` to the row (colour only; it stays under reduced motion).
- **Not built.** There is no separate search field on the Settings page.

### 7.5 Appearance and Updates

- **Theme tiles.**
  - Light, Dark and System. System is a diagonal split tile that says "Following your device: Dark".
  - A radio group with one tab stop and arrow keys.
  - Selection is the filled border-plus-fill treatment from D1.
- **Dark palette cards** (from Meridian).
  - Four cards, each with a five-swatch strip (canvas, surface, raised, accent, text) read from the kit palette
    presets.
  - Name and one-line description; "Default" tag on Warm Graphite; "Selected · 2 colours edited" when roles have
    been changed.
- **Customise colours** (Phase 1 `PaletteSettings.tsx`). Each role row has:
  - a swatch and a hex field;
  - the live contrast ratio against its text pair, with a word: AAA, AA, or "Low · needs 4.5:1" in warning shape +
    word;
  - "Edited · Reset" when changed.
- **Live preview.** A preview card stays in view while you edit. It is `position: sticky` at the top of the page
  column at ≥ 1200px, and stacks below the editor under that width.
- **Theme or palette change** from Settings, the title bar or the palette: a root view transition cross-fade at
  `--hq-duration-base` `--hq-ease-standard`. Reduced: instant. Captures are identical in both frames, so nothing
  in them visibly changes.
- **Motion preference** (Follow system / Full / Reduced) is **[EXCLUDED: new stored key `hq.motion.v1`, OWNER D8]**.
  The OS preference keeps working through the existing tokens.
- **Updates.**
  - Draw the real state.
  - Today that is "Updates aren't available in this build", using the whole-category locked pattern (§7.3), with
    installed version, source revision and channel shown as plain facts.
  - A working download with Meridian's five named steps (Found → Downloading → Verify → Ready → Next launch) is
    **[EXCLUDED: updater capability]**. Keep the step layout in the ui-map card as the agreed design for when the
    capability exists.

### 7.6 Category switch motion

| Trigger | Element · property | Duration · curve | Reduced |
| --- | --- | --- | --- |
| Category change | List selection | jump (D1: nav rows jump) | jump |
| Category change | Page body: old opacity → 0, then new opacity + translateY(`--hq-motion-distance-md`) | out `--hq-duration-fast` `--hq-ease-exit`; in `--hq-duration-slow` `--hq-ease-enter` | instant; focus still moves to the heading |
| Enter Settings | Same as a domain switch (§9) | | |
| Leave Settings (pill, Esc, Alt+←) | Back: fade only | | |

## 8. Toasts (Phase 1 + refinements)

Phase 1: `shell/toast-scope.ts` clears the previous domain's transient toasts on a domain switch, with listed
exceptions. Status toasts are suppressed when the domain's line is visible. F8 moves focus.

- **Placement.** The viewport stays mounted inside the workspace column, so it never covers the rail or the title
  bar. When the Getting started row is open, the viewport's bottom offset is the row's height + 12px. The shell sets
  a `--shell-toast-bottom` local, applied by a shell class on the container.
- **Kit-owned.** Bottom-end position, width (`size-toast` 360), drain bar and × on persistent toasts belong to the
  kit and follow D1 §6 Toast **[EXCLUDED: kit, D1 builder]**.
- **Copy.**
  - Shell toasts say the outcome and the next step, in one line each.
  - Recovery: "Work is reachable again · checked 10:51".
  - Getting started hidden: "Getting started hidden · reopen from Ctrl K", with Undo (Phase 1).
  - No toast for opening or closing anything.
- **Domain tags.** Work and Social toasts carry no domain tag today **[EXCLUDED: module change]**. The shell keeps
  Phase 1's fallback.
- **Motion.** In: translateY(`--hq-motion-distance-lg` → 0) + opacity at `--hq-duration-slow` `--hq-ease-spring`,
  with opacity `max(fast, reduced-fade)`. Out: opacity at `max(fast, reduced-fade)` `--hq-ease-exit`, and the slot
  height at `--hq-duration-base` `--hq-ease-exit`. Reduced: fade 90ms, height 0ms.

## 9. Page and section transitions (complete table)

Mechanism: the kit `navigateWithTransition` (View Transitions) for page-level changes only, as Phase 1 already does.

- **Never** for the palette, popovers, rail fold, splitter, Getting started, toasts or crumbs. A view transition
  makes the page inert while it runs (defect M1).
- **Skip and apply instantly** when the outgoing or incoming page contains a live preview frame, or when a drag is
  in progress.
- **`view-transition-name`** goes only on the workspace wrapper (`.workspace`), never inside `[data-hq-content]`.

| Trigger | What moves | Out | In | Reduced motion |
| --- | --- | --- | --- | --- |
| Domain switch (rail, Ctrl/⌘ 1–4, palette Go to) | Workspace wrapper | opacity → 0 · `--hq-duration-fast` · `--hq-ease-exit` | opacity + translateY(`--hq-motion-distance-md` → 0) · `--hq-duration-slow` · `--hq-ease-enter` | instant swap (VT skipped) |
| Section switch (module navigate, `isSectionSwitch`) | Workspace wrapper (Phase 1) | as domain switch | as domain switch | instant |
| Back (pill, Alt+←, Continue, leave Settings) | Workspace wrapper | opacity → 0 · `fast` · `exit` | opacity only · `--hq-duration-base` · `--hq-ease-standard`; **no rise** | instant |
| Enter Settings | Workspace wrapper | as domain switch | as domain switch | instant |
| Settings category | Page body only (§7.6) | `fast` · `exit` | `slow` · `enter`, 8px | instant |
| Open a card or page within a section | none from the shell (Phase 1: no page transition) | — | — | — |
| Theme or palette change | Root cross-fade | — | `--hq-duration-base` · `--hq-ease-standard` | instant |
| Rail pill, icon settle | §2.4 | | | |
| Crumb segments | §3.2 | | | |
| Return pill | §3.3 | | | |
| Palette | §4.5 | | | |
| Popovers | §3.5 | | | |
| Getting started | §6 | | | |
| Toasts | §8 | | | |
| Tooltip | opacity | — | `--hq-duration-fast` after `--hq-delay-tooltip` | fade 90ms |
| Hover, press | colour; press scale | `fast` | `instant` down, `fast` up | colour only |

**[OWNER D2]** There is no directional deck motion: no ±24px by rail direction and no `slower` trip to Settings.
Round 2 renders it beside this table.

## 10. Keyboard map

Shell shortcuts are disabled when an event was already handled, an `[aria-modal="true"]` dialog is open or an IME
is composing (Phase 1 rule).

| Key | Action | Status |
| --- | --- | --- |
| Ctrl/⌘ K | Open or close the palette. Inside Design, Design's own palette still answers until Design registers its commands | Phase 1; Design part **[EXCLUDED: module change]** |
| Ctrl/⌘ 1–4 | Design, Social, Work, Wiki | Phase 1 |
| Ctrl/⌘ , | Settings | Phase 1 |
| Alt+← / ⌘[ | Back, while the pill shows (not in text fields) | Phase 1 |
| Esc | Closes the innermost: nested palette page, palette, popover, menu. Then folds Getting started when focus is in it. On the Settings page (focus not in a field), returns to the domain | Phase 1, plus the **New** Settings rule |
| F6 / Shift+F6 | Cycle regions: rail → title bar → workspace (`#hq-content`) → Getting started row → toasts. Only when a module has not handled it (Design handles F6 inside Design) | **New** |
| F8 | Into the newest active toast and back | Phase 1 |
| `?` (palette open, input empty) | Keyboard shortcuts page | **New** |
| Tab / Shift+Tab (palette) | Next or previous scope chip; focus stays in the input | **New** (Phase 1 traps Tab; keep the trap) |
| Backspace on empty input, or ← at input start (nested page) | Back to the palette root | **New** |
| ↑ ↓ PageUp PageDown Home End, Enter (palette) | Move, run | Phase 1 |
| ↑ ↓ Home End, Enter or Space (rail) | Move, open | Phase 1 |
| ↑ ↓ Home End, Enter (Settings categories) | Move, select | **New** |
| ← → (8px, 32px with Shift), Home, End, Enter, double-click (rail splitter) | Resize, toggle | Phase 1 |
| Ctrl/⌘ \\, Ctrl/⌘ Shift \\, Alt+1–5 | Design's own; the shell never binds them | Phase 1 |
| Hold Ctrl/⌘ to reveal shortcuts | — | **[EXCLUDED: round 2, OWNER D9]** |

The palette commands "Collapse navigation" / "Expand navigation", "Show getting started" and "Keyboard shortcuts"
are host commands registered by the shell, so every shell control has a keyboard path.

## 11. 760 × 560

| Area | Rule |
| --- | --- |
| Rail | 64px, forced compact, no splitter or fold control (Phase 1) |
| Title bar | The shrink order in §3.1. At 760px expect: brand · project tile + ≤ 120px name · "← Back" · "Work › Status board" · 176px search, no hint · "▲ 1" chip · cycle button |
| Status line | 28px when present; the detail truncates first, then the action keeps its label |
| Getting started | Folded bar (32px) unless opened this session (Phase 1) |
| Vertical budget | 560 − 40 (title) − 28 (status line, if any) − 32 (folded Getting started) = 460px for the module. The existing `max-height: 460px` media block keeps working |
| Palette | `min(680px, 100vw − 32px)` wide, so 728px; top 8vh below 700px height; list `max-height: calc(100vh − 8vh − 140px)`; the scope row scrolls; the footer drops "Tab Scope" and "? Shortcuts" text but keeps the keys |
| Sources popover | `min(320px, 100vw − 24px)`; flips to start-aligned if it would overflow |
| Settings | Category strip above the page (§7.1); page column full width with a 16px gutter; Appearance preview stacks below the editor; Overview rows stack the action under the detail below 640px of column width |
| Toasts | Kit width `min(360px, 100% − 24px)` |

## 12. Forced colours

Add the rules to the existing `@media (forced-colors: active)` blocks in `shell/shell.css`, `navigation/navigation.css`,
`onboarding/onboarding.css` and the Settings CSS.

| Element | Rule |
| --- | --- |
| Rail pill, palette active fill, selected chips, selected Settings row, selected theme tile or palette card | Fill hidden by the system. Add `outline: 2px solid Highlight; outline-offset: -2px` on `[aria-current]`, `[aria-selected="true"]` and `[aria-checked="true"]` |
| Palette active row | `background: Highlight; color: HighlightText` (`forced-color-adjust: none` on the row only) |
| Floats: palette panel, Sources popover, project switcher menu, return pill, Getting started row, status line, toasts (shell container) | `border: 1px solid CanvasText` (from Meridian's coverage; fixes Q10) |
| Search trigger, chips, link buttons | `border: 1px solid ButtonText` |
| Workspace edge, title-bar bottom edge | 1px `CanvasText` |
| Status shapes and pips | `forced-color-adjust: auto`; the shape plus the word carry meaning (D1 §7.1; fixes M10) |
| Disabled palette rows, locked controls | `GrayText` for the control and title. The reason line stays `CanvasText` |
| Focus | `outline-color: Highlight` (unchanged) |
| Splitter focus bar | `Highlight` (Phase 1) |
| `[data-hq-content]` | `forced-color-adjust: none` (unchanged) |

**Acceptance.** A real forced-colours capture of the title bar, rail, palette (typed state), Sources popover,
Settings Overview with a locked row, and Getting started, in both appearances. Use the existing dev-preview capture
tool with Chromium's emulated `forced-colors: active` and a dark high-contrast and a light high-contrast system
palette. Record that emulation is not native Windows High Contrast.

## 13. Accessibility checks the builder runs

- Contrast:
  - Status words in each tone on `--hq-surface` and `--hq-canvas` are at least 4.5:1 in light and all four
    palettes.
  - Pips against `--hq-canvas` and the pill are at least 3:1.
  - Reason lines (`--hq-text-muted`) are at least 4.5:1.
- Every pip and shape has words reachable by a screen reader. The palette count is polite; no-results is
  `role="status"`.
- Every popover and the palette return focus to their trigger. A nested-page back keeps the query.
- Nothing is hover-only: tooltips are supplementary, and no rail peek is built.
- With reduced motion forced on, every transition in §9 is instant or a ≤ 90ms fade. The drain bar is kit-owned.

## 14. Excluded from this build (other layers, capabilities, decisions)

| Item | Why excluded | Owner |
| --- | --- | --- |
| Shell-hosted module navigation: mount `ModuleNavHostProvider`, Design hosted mode, Social and Work through `DomainNavSource`, the scope switcher moving into the sidebar header **[OWNER D3]** | Module changes in `modules/design`, `modules/social` and `modules/work`, plus a kit nav adoption. The shell may add the provider behind a flag that defaults off, with no visual change | Module lanes + kit |
| Design registers its commands; Design's own palette retired; Ctrl/⌘K inside Design | Module change (`modules/design/ui/src/view/CommandPalette.tsx`) | Design lane |
| One 44px page head per domain, with views, tools and status; Design tab row = title + views + scope words + tools (Meridian's "who owns what") | Module changes | Module lanes, D3 |
| Palette records for Social drafts and Design references; module fallbacks (capture, new draft) | Module search and command entry points | Module lanes |
| Toast bottom-end position, `size-toast`, drain bar, × on persistent toasts; domain tags on Work and Social toasts | Kit (D1 §6), modules | D1 builder, module lanes |
| `--hq-*` token additions (fade floor rename, `spring-gentle`, `emphasized`, delays, elevation, `size-row`) | Kit tokens | D1 builder |
| Motion preference control and `hq.motion.v1` **[OWNER D8]** | New stored key | Owner, root |
| Frameless window, `titleBarOverlay`, macOS `hiddenInset` and traffic-light position | `apps/desktop/electron/**` | Root / packaging owner |
| Working updater (download, verify, install at next launch) | Capability that does not exist | Release owner |
| Offline write queue ("changes queue until it's back") | Work capability | Work lane, Planner |
| Floating-sheet frame and companion inspector **[OWNER D1]**; directional deck motion **[OWNER D2]**; location-in-bar omnibar **[OWNER D6]**; rail peek and hold-Mod chord reveal **[OWNER D9]**; expanded-rail live lines | Owner decisions; round 2 renders them | Owner, round 2 |
| Shell focus mode that hides the rail on a module's request **[OWNER D4b]** | Module-to-shell contract | Coordinator, D3 |
| Cross-module Day Desk reader **[OWNER D5]** | Crosses the module boundary | Owner, D4 |
| Forward navigation history | New navigation model | Owner |

## 15. Tests and UI map

**Tests** (in `apps/desktop/src`, next to the Phase 1 tests):

1. **Status consistency.** For each fixture state (ready, sample, checking, stale, unreachable, failed), the rail pip
   presence, the chip label, the popover row, the status line and the Settings row print the same shape word, from
   `describe()`. Sample data shows no pip.
2. **Getting started done rule.** `add-wiki` is not done while indexing; it is done once a repository is Ready. An
   unreachable source is not done.
3. **Locked control.** No native `disabled` on Settings reason rows. No checked-and-disabled checkbox anywhere in
   Settings. Every `aria-disabled` control has an `aria-describedby` reason line. No tooltip-only reason.
4. **Palette.**
   - Continue never lists the current place.
   - Tab cycles scope and keeps the query.
   - The no-results text includes the coverage-gap line when Wiki is indexing.
   - The Dark palette page previews on arrow and restores on Esc.
   - `?` opens Keyboard shortcuts.
   - Disabled rows announce their reason.
5. **Keyboard.** F6 cycles the shell regions outside Design and yields when the event is already handled. Esc on
   the Settings page returns to the previous domain.
6. **Transitions.** Under `data-hq-motion="reduce"`, `navigateWithTransition` applies directly (Phase 1). No view
   transition starts for the palette, the rail fold or Getting started (spy on `document.startViewTransition`).

**UI map.** Update `docs/ui-map/surfaces-shell.md`, `surfaces-settings.md`, `getting-started.md`,
`navigation.md` and `registry.json` in the same change, so that `apps/desktop/src/ui-map/ui-map.test.ts` passes:

- new selectors (status line, pips, nested pages, Settings anchors);
- changed states (Getting started done rule, locked anatomy);
- the removed Settings in-page back button and `.settings-reason` tooltip.

Mark everything `unverified` until a check runs. Then run the required fast checks listed in `AGENTS.md`.

## 16. Build order

1. Status: pips, chip sentence, status-line change, the consistency test (§2.3, §3.5, §3.6, §5).
2. Getting started: done rule, active step, Settings row, fill rule (§6).
3. Settings: in-frame back, Esc, category anatomy and strip, locked anatomy, Updates honest state (§7.1–7.3,
   §7.5 Updates).
4. Palette: layout, groups, states, scope cycling, nested pages, Settings places (§4, §7.4).
5. Title bar: shrink order, crumb buttons and roll, return-pill motion (§3).
6. Appearance: palette strip cards, contrast words, sticky preview, theme cross-fade from every entry point (§7.5).
7. Motion pass against §9; forced-colours pass and captures (§12); 760 × 560 pass (§11).
8. UI map and tests (§15).
