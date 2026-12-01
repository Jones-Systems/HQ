# HQ UI map › shell and shared components

The HQ shell (`apps/desktop/src/PresentationShell.tsx`) frames every domain: top bar, primary rail, project switcher, command palette, return pill, toasts, getting-started panel, plus the shared `@hq/ui` pieces every domain consumes. Source truth at this head: the shell renders **no footer**; data-source status, search and appearance live in the top bar, Settings at the rail foot and the Getting started card at the workspace corner.

Each card is a surface. Fields: **Entry points** (how a user or another surface reaches it), **Destinations** (module-local route strings it accepts), **Source** (owning files), **Selectors** (stable handles: `name` = accessible name, `attr` = attribute, `class` = CSS class, `text` = visible text or title, `route`, `key` = storage key), **States**, **Keyboard**, **Shared components**, **Evidence** and, where they apply, **Missing / limits**. The same data, in machine-readable form, is in [`registry.json`](registry.json); the drift check in `apps/desktop/src/ui-map/ui-map.test.ts` keeps both honest. Evidence states are `unverified`, `verified`, `blocked` and `inconclusive`; a `verified` entry marked *(historical)* was observed on an earlier candidate and does not qualify the current source. Nothing in these cards was upgraded by running a check.

Settings pages are in [surfaces-settings.md](surfaces-settings.md); dialogs and overlays in [surfaces-overlays.md](surfaces-overlays.md). Deeper recorded notes: [getting-started.md](getting-started.md), [design-chrome-interactive.md](design-chrome-interactive.md), [navigation.md](navigation.md), [panels.md](panels.md).

## Shell

### Shell frame and workspace region

`shell.frame` · status **built** · evidence unverified

- **Entry points:** App launch: `main.tsx` → `App.tsx` → `PresentationShell` (wrapped in `DataSourcesProvider`); Every domain mounts inside `<main>` in the `.workspace` column (`#hq-content`)
- **Source:** [`PresentationShell.tsx`](../../apps/desktop/src/PresentationShell.tsx), [`App.tsx`](../../apps/desktop/src/App.tsx), [`main.tsx`](../../apps/desktop/src/main.tsx), [`modules.tsx`](../../apps/desktop/src/modules.tsx), [`state.ts`](../../apps/desktop/src/state.ts), [`domain-metadata.ts`](../../apps/desktop/src/domain-metadata.ts), [`shell.css`](../../apps/desktop/src/shell/shell.css)
- **Selectors:** attr `data-hq-chrome`; class `shell`; class `workspace`; class `is-fill`; attr `data-hq-overlay`; text `Skip to content`; text `hq-content`; class `shell-reference-notice`; text `Read-only reference`; text `Dismiss reference`; key `hq.navigation.v1`; key `hq.appearance.v1`; key `hq.rail.v1`
- **States:** domain remount keyed by project and domain; a domain error shows the ErrorBoundary title "<Domain> stopped working"; Settings open: `<main hidden>` and the module stays mounted behind the Settings page; reference navigation notice (info bar, dismissible) above the module; storage unavailable: session-only preferences, "Preferences not saved" indicator in the top bar; Design and Wiki use the `fill` presentation (module owns scrolling); Social and Work are padded by their own frames; moving to another main section of the current domain plays the page transition, like a domain switch (opening a card or paging within a section does not); toasts stay with the domain that raised them (see Toast viewport)
- **Keyboard:** skip link ("Skip to content") moves focus to `#hq-content`
- **Shared components:** ErrorBoundary, InlineNotice, ToastViewport, Splitter, navigateWithTransition, PAGE_TRANSITION_CLASS
- **Evidence:** entry points, states and selectors derived from source (no check run): `unverified`
- **Note:** The shell renders no footer at this head: data-source status, search and appearance live in the top bar, Settings at the rail foot and the Getting started card at the workspace corner. Earlier specs and docs that mention a footer describe a layout this source does not render.
- **Note:** Navigation, remount and domain switches never launch work (README agreement).
- **Missing / limits:** The per-domain module registry (`modules.tsx`) is not itself a surface; Design registers sections by directory glob, the other domains by import.
- **See also:** [Shell recovery notes](../../apps/desktop/src/shell/RECOVERY.md), [Design chrome and Interactive controls](design-chrome-interactive.md)

### Top bar

`shell.topbar` · status **built** · evidence unverified

- **Entry points:** Always visible above the rail and workspace
- **Source:** [`TopBar.tsx`](../../apps/desktop/src/shell/TopBar.tsx), [`icons.tsx`](../../apps/desktop/src/shell/icons.tsx), [`PresentationShell.tsx`](../../apps/desktop/src/PresentationShell.tsx), [`shell.css`](../../apps/desktop/src/shell/shell.css)
- **Selectors:** name `HQ workspace` (banner); class `shell-topbar`; class `shell-brand`; class `shell-mark`; class `shell-crumbs`; class `shell-crumb-section`; class `shell-crumb-leaf`; class `shell-search`; name `Search HQ and commands` (button); class `shell-storage`; text `Preferences not saved`
- **States:** crumb: domain label, or "Settings" while Settings is open, plus a leaf label the owning module gives the section (home has none; a destination Social or Work does not recognise has none, Wiki reads it as home, and Design names its default section; never route text); storage unavailable: "Preferences not saved" warning indicator; Back: the Return pill sits in the bar after the project switcher while a reference trail exists and Settings is closed, and never floats over a module header
- **Keyboard:** Search button opens the command palette (Ctrl/⌘K)
- **Shared components:** StatusIndicator, Menu
- **Evidence:** entry points, states and selectors derived from source (no check run): `unverified`
- **See also:** [Command palette](#command-palette), [Return pill](#return-pill-and-reference-navigation)

### Project switcher

`shell.project-switcher` · status **built** · evidence unverified

- **Entry points:** Top bar, after the brand mark
- **Source:** [`ProjectSwitcher.tsx`](../../apps/desktop/src/shell/ProjectSwitcher.tsx), [`recent-projects.ts`](../../apps/desktop/src/shell/recent-projects.ts), [`PresentationShell.tsx`](../../apps/desktop/src/PresentationShell.tsx), [`interactive-runtime.ts`](../../apps/desktop/src/interactive-runtime.ts)
- **Selectors:** text `Project: `; text `Browse Design projects…`; class `shell-project`; class `shell-scope-note`; text `Social is scoped by brand`; text `Wiki is scoped by namespace`; text `Work isn’t project-scoped`; key `hq.recent-projects.v1`
- **States:** menu lists the current project, recent projects (newest first) and the fallback "Local projects" context; the current one is checked; a scope note explains what the project means in the current domain (Design has none); "Browse Design projects…" navigates to Design → Projects; selecting another project calls the native project selection and remounts the domain
- **Keyboard:** Menu trigger: Enter/Space/Arrow keys per the shared Menu
- **Shared components:** Menu
- **Evidence:** entry points, states and selectors derived from source (no check run): `unverified`
- **Note:** Social and Work are workspace-scoped: they keep the workspace context across Design project switches.

### Sources status popover

`shell.sources-status` · status **built** · evidence unverified

- **Entry points:** Top bar "Sources" chip (worst status shape + label); Popover rows open Settings at that source or recheck it
- **Source:** [`SourcesStatus.tsx`](../../apps/desktop/src/shell/SourcesStatus.tsx), [`Connections.tsx`](../../apps/desktop/src/Connections.tsx), [`connections.css`](../../apps/desktop/src/connections/connections.css), [`data-source-status.ts`](../../apps/desktop/src/services/data-source-status.ts), [`observed-status.ts`](../../apps/desktop/src/services/observed-status.ts), [`DataSources.tsx`](../../apps/desktop/src/settings/DataSources.tsx)
- **Selectors:** text `Data sources: `; class `shell-chip`; class `shell-popover`; text `Manage in Settings`; name `Data sources`; attr `data-source-status`; class `shell-popover-foot`
- **States:** one chip summarising Social, Work and Local Wiki status in words (never colour alone); opening the popover runs no check; only an explicit recheck does; rows: ready / unreachable / set up · not checked, and "Last reachable · HH:MM · not rechecked since" once an answer is older than five minutes, or "Last reachable · HH:MM · a later request got no clear answer" when a later request was unclear (never an old "Reachable" or "Synced" as if current); the same wording, from one derivation (`describe()`), shows in the top-bar chip, popover rows, the domain status line and Settings chips; Getting started summarises that derivation in its own words and does not repeat them (an aged answer reads "Set up · not checked yet" there); "Checking…" shows only during an explicit check or the first configuration load, and an aged answer offers Check
- **Keyboard:** Escape closes the popover and returns focus to the chip; opening focuses the first button inside the popover
- **Shared components:** usePresence, StatusIndicator
- **Evidence:** entry points, states and selectors derived from source (no check run): `unverified`
- **See also:** [Settings Overview](surfaces-settings.md#settings-overview)

### Appearance control

`shell.appearance-control` · status **built** · evidence unverified, verified

- **Entry points:** Top bar, right end; Command palette → Appearance (Light / Dark / Follow system); `hq-open-settings` with `appearance` opens the fuller Settings → Appearance
- **Source:** [`AppearanceControl.tsx`](../../apps/desktop/src/shell/AppearanceControl.tsx), [`icons.tsx`](../../apps/desktop/src/shell/icons.tsx), [`state.ts`](../../apps/desktop/src/state.ts), [`PresentationShell.tsx`](../../apps/desktop/src/PresentationShell.tsx), [`shell.css`](../../apps/desktop/src/shell/shell.css)
- **Selectors:** name `Appearance` (radiogroup); attr `data-appearance`; class `shell-segmented`; class `shell-appearance-cycle`; text `Appearance: `; text `Switch to `; key `hq.appearance.v1`
- **States:** wide windows: three-way radio group (Light, Dark, System); compact windows: one cycle button (Light → Dark → System); a cycle step that leaves the screen unchanged raises a neutral toast (`hq-appearance`) saying what System currently follows; System follows live OS colour changes via `prefers-color-scheme`
- **Keyboard:** radio group: Arrow keys move and select (wrapping), selected radio is the only tab stop
- **Shared components:** toast
- **Evidence:** rail and shell narrow-width checks on the built synthetic fallback, both appearances: `verified` (historical) — 2026-10-21 repair, rail widths 96–280; current-head layout, keyboard, native: `unverified`

### Primary rail

`shell.rail` · status **built** · evidence unverified, verified

- **Entry points:** Left column; one button per domain plus Settings at the foot
- **Destinations:** `design`, `social`, `work`, `wiki (domain switch; module-local destination is remembered per domain and project)`
- **Source:** [`Rail.tsx`](../../apps/desktop/src/shell/Rail.tsx), [`icons.tsx`](../../apps/desktop/src/shell/icons.tsx), [`domain-metadata.ts`](../../apps/desktop/src/domain-metadata.ts), [`PresentationShell.tsx`](../../apps/desktop/src/PresentationShell.tsx), [`shell.css`](../../apps/desktop/src/shell/shell.css)
- **Selectors:** name `HQ navigation` (complementary); name `Domains` (navigation); attr `data-rail-item`; class `shell-rail-item`; class `shell-rail-pill`; class `shell-rail-settings`; class `shell-rail-toggle`; text `Collapse navigation`; text `Expand navigation`; class `is-compact`; attr `data-pill-ready`
- **States:** compact (rail width ≤ 95 px): icon over label, accessible names and titles kept; expanded: icon beside label; selected item has `aria-current="page"`; Settings is selected while the Settings page is open; the selection pill slides to the selected item; selected labels are also bolder (not colour alone); below 1000 px of window width the rail is forced compact; a visible fold control under Settings reads "Collapse navigation" when the rail is wide and "Expand navigation" when compact, follows the same saved width as the splitter, and is absent below 1000 px where the rail cannot change
- **Keyboard:** Up/Down/Home/End move between the domain buttons (one tab stop); Enter/Space opens; Tab reaches the fold control after Settings (it is not part of the domain group); Ctrl/⌘+1–4 switch domain; Ctrl/⌘+, opens Settings
- **Evidence:** no rail or source label truncates at rail widths 96–280; keyboard widths 64–280 (synthetic built fallback): `verified` (historical) — 2026-10-21 correction; later source changes make this historical; native Electron rail, current head: `unverified`
- **See also:** [Narrow chrome evidence](design-chrome-interactive.md#design-chrome-and-interactive-controls)

### Rail splitter and compact mode

`shell.rail-splitter` · status **built** · evidence unverified

- **Entry points:** Vertical grip between the rail and the workspace (not rendered below 1000 px window width)
- **Source:** [`PresentationShell.tsx`](../../apps/desktop/src/PresentationShell.tsx), [`state.ts`](../../apps/desktop/src/state.ts), [`media.ts`](../../apps/desktop/src/shell/media.ts), [`Splitter.tsx`](../../packages/hq-ui/src/components/Splitter.tsx)
- **Selectors:** name `Primary navigation width` (separator); text `(max-width: 999px)`; key `hq.rail.v1`
- **States:** width 64–280 px, default 64 (compact); compact threshold ≤ 95 px; saved width and restore width persist in `hq.rail.v1`; narrow window: no splitter, rail pinned to 64 px regardless of the saved width; storage failure: width applies for the session only; keyboard focus shows one calm bar (`--hq-focus`, at least 3:1 against canvas and sheet in both themes) instead of a ring around the whole grip, and forced colours keep a Highlight ring
- **Keyboard:** Splitter: Arrow keys resize, Home/End, Enter toggles, double-click restores (see shared splitter)
- **Shared components:** Splitter
- **Evidence:** entry points, states and selectors derived from source (no check run): `unverified`
- **See also:** [Shared splitter](#shared-splitter)

### Command palette

`shell.command-palette` · status **built** · evidence unverified

- **Entry points:** Ctrl/⌘K anywhere in the shell (not inside Design: Design owns its own palette); window event `hq-open-command-palette`; top bar Search button; Getting started step
- **Source:** [`CommandPalette.tsx`](../../apps/desktop/src/navigation/CommandPalette.tsx), [`commands.ts`](../../apps/desktop/src/navigation/commands.ts), [`destinations.ts`](../../apps/desktop/src/navigation/destinations.ts), [`search.ts`](../../apps/desktop/src/navigation/search.ts), [`match.ts`](../../apps/desktop/src/navigation/match.ts), [`shortcuts.ts`](../../apps/desktop/src/navigation/shortcuts.ts), [`host-commands.ts`](../../apps/desktop/src/navigation/host-commands.ts), [`recents.ts`](../../apps/desktop/src/navigation/recents.ts), [`navigation.css`](../../apps/desktop/src/navigation/navigation.css), [`PresentationShell.tsx`](../../apps/desktop/src/PresentationShell.tsx) (mounts the command registry)
- **Selectors:** name `Command palette` (dialog); name `Search HQ or run a command` (combobox); name `Commands and results` (listbox); text `Search HQ or run a command…`; class `hq-palette`; class `hq-palette-option`; class `hq-palette-group-label`; text `Search is unavailable`; text `hq-open-command-palette`; text `hq-show-welcome`; key `hq.palette.recents.v1`
- **States:** browse list: Go to (domains), the current domain’s sections, Settings, Appearance, Help; typing reveals every domain’s sections and cross-HQ reference search; searching ("Searching…"), no results ("No results for …"), search failed (warning bar "Search is unavailable"; commands still work); a result count is announced in a polite status region; Back to <place> appears when a reference trail is open; empty query: a "Recent" group first (the last four commands run, by id only, kept in `hq.palette.recents.v1`), then the other groups; commands a module hands to the shell are listed under their own heading with their shortcut, and one that cannot run is listed `aria-disabled` with its reason (Enter or click states the reason instead of closing); closing mirrors opening: the scrim fades while the card drops back and shrinks a little, transform only
- **Keyboard:** Up/Down, PageUp/PageDown, Home/End move; Enter runs; Escape closes; Tab is trapped on the input; Ctrl/⌘K closes
- **Shared components:** Presence, InlineNotice
- **Evidence:** entry points, states and selectors derived from source (no check run): `unverified`; commands a module registers through the kit listed in the one palette, grouped, with shortcut keys, reasons and recents (apps/desktop/src/App.palette.test.tsx): `verified` — 2026-12-01, branch design/hq-overhaul-b2-shell-20261201; happy-dom with a stand-in module, not the real Design module
- **Note:** Commands come from `commands.ts` and destinations from `destinations.ts`, which reuse each module’s own route code; `destinations.test.ts` parses every one.
- **Note:** Updates is not a palette command (README of navigation lists it as a known limit).

### Return pill and reference navigation

`shell.return-pill` · status **built** · evidence unverified

- **Entry points:** Opening a reference (palette result, link chip, module reference navigation) shows "Back to <place>" in the top bar
- **Source:** [`ReturnPill.tsx`](../../apps/desktop/src/navigation/ReturnPill.tsx), [`references.ts`](../../apps/desktop/src/references.ts), [`reference-providers.ts`](../../apps/desktop/src/reference-providers.ts), [`PresentationShell.tsx`](../../apps/desktop/src/PresentationShell.tsx), [`TopBar.tsx`](../../apps/desktop/src/shell/TopBar.tsx), [`navigation.css`](../../apps/desktop/src/navigation/navigation.css)
- **Selectors:** class `hq-return-pill`; text `Back to `; text `Meta+[`; text `Alt+ArrowLeft`
- **States:** shown only while a reference trail exists and Settings is closed; an in-flow control in the top bar after the project switcher, shrinking before the crumbs do; unavailable target: the read-only reference notice explains and keeps the envelope; leaving plays an exit motion; unmounting skips it
- **Keyboard:** Alt+← (⌘[ on macOS) while shown; ignored inside text fields, open modal dialogs and when a module already handled the key
- **Shared components:** usePresence
- **Evidence:** entry points, states and selectors derived from source (no check run): `unverified`
- **Missing / limits:** Alt+← on the leftmost Work board column falls through to Back when the move is impossible.

### Toast viewport

`shell.toasts` · status **built** · evidence unverified

- **Entry points:** Any module or the shell calling `toast.show` / `useToast`
- **Source:** [`ToastViewport.tsx`](../../packages/hq-ui/src/feedback/ToastViewport.tsx), [`toast-store.ts`](../../packages/hq-ui/src/feedback/toast-store.ts), [`Toast.tsx`](../../packages/hq-ui/src/components/Toast.tsx), [`PresentationShell.tsx`](../../apps/desktop/src/PresentationShell.tsx), [`toast-scope.ts`](../../apps/desktop/src/shell/toast-scope.ts)
- **Selectors:** name `Notifications`; attr `data-toast-id`; attr `data-tone`; text `Dismiss notification`; text `F8`
- **States:** tones: neutral, success, info, warning, danger; success auto-dismisses (about 4 s), failures persist until dismissed; at most three visible; repeats show a count; exiting toasts hide from assistive technology and reject stale actions; switching domain clears the previous domain's transient toasts (kept: unknown and loading results, toasts with an action such as Undo, Retry or Check, toasts raised in Settings and the shell's own); a service-status change is not toasted for the domain whose own status line is on screen
- **Keyboard:** F8 moves focus into the newest active toast and back out
- **Shared components:** ToastViewport, toast store, Presence
- **Evidence:** entry points, states and selectors derived from source (no check run): `unverified`
- **See also:** [Work presentation](work.md#work-presentation)

### Getting started panel

`shell.getting-started` · status **built** · evidence unverified, verified

- **Entry points:** First launch in any domain; window event `hq-show-welcome` / palette "Show getting started"; bottom of the workspace column, docked in the layout below the module (never over it)
- **Source:** [`GettingStarted.tsx`](../../apps/desktop/src/onboarding/GettingStarted.tsx), [`onboarding-state.ts`](../../apps/desktop/src/onboarding/onboarding-state.ts), [`onboarding.css`](../../apps/desktop/src/onboarding/onboarding.css), [`index.ts`](../../apps/desktop/src/onboarding/index.ts)
- **Selectors:** text `Welcome to HQ`; text `Show getting started`; text `Collapse getting started`; class `gs-anchor`; class `gs-card`; class `gs-pill`; class `gs-steps`; attr `data-done`; key `hq.onboarding.v1`; text `hq-show-welcome`
- **States:** open: a header with step progress ("N of 5", five still segments, no ring or spinner) and a one-row checklist of the five steps, each with its data-source status; folded: one slim bar, "Getting started · N/5" with the same steps; hidden with Undo; reopen from the palette; a row of the workspace column, so the module above shrinks by its height and a hidden tray takes no room beyond the 1 px line at the top of its row; below 900 px of workspace width it rests folded (opening is session-only); all done: "You're all set"; unreachable source shown in words
- **Keyboard:** Escape folds the card; Ctrl/⌘K marks the palette step used
- **Shared components:** Presence, toast
- **Evidence:** unit and component tests; real-app captures (first launch, both themes, pill, Hide, restart, reopen, reduced motion, 760×560, unreachable service): `verified` (historical) — captures under docs/design/hq-cross-app-flow-assessment-20261103/b2; native macOS, screen reader, forced colors, real Wiki repository: `unverified`
- **See also:** [Getting started panel (existing map)](getting-started.md)

### Global shortcuts and document title

`shell.shortcuts` · status **built** · evidence unverified

- **Entry points:** Window-level key handlers installed by the shell
- **Source:** [`shortcuts.ts`](../../apps/desktop/src/navigation/shortcuts.ts), [`platform.ts`](../../apps/desktop/src/navigation/platform.ts), [`useDocumentTitle.ts`](../../apps/desktop/src/navigation/useDocumentTitle.ts), [`PresentationShell.tsx`](../../apps/desktop/src/PresentationShell.tsx)
- **Selectors:** text `hq-open-settings`; text `Settings — HQ`; text `aria-modal`
- **States:** a handled event, open `[aria-modal="true"]` dialog or IME composition always disables shell shortcuts; document title is "<Domain> — HQ" or "Settings — HQ"
- **Keyboard:** Ctrl/⌘+1–4 domains; Ctrl/⌘+, Settings; Ctrl/⌘K palette; Alt+← / ⌘[ back; never bound: Alt+digits (Design), F6, Ctrl+\, Ctrl+Shift+\
- **Evidence:** entry points, states and selectors derived from source (no check run): `unverified`
- **Missing / limits:** The preload reports `platform: "desktop"`; macOS is detected from the user agent, so a non-Mac browser on a Mac-like UA string would show ⌘ hints.

## Shared components

Components from `packages/hq-ui` that several domains consume. Listing one here is not evidence that all its consumers were checked.

### Shared splitter

`shared.splitter` · status **built** · evidence unverified

- **Entry points:** Every resizable column or panel in the app uses `Splitter` (role separator)
- **Source:** [`Splitter.tsx`](../../packages/hq-ui/src/components/Splitter.tsx), [`PresentationShell.tsx`](../../apps/desktop/src/PresentationShell.tsx), [`SocialDomain.tsx`](../../modules/social/nav/SocialDomain.tsx), [`Library.tsx`](../../modules/social/content/Library.tsx), [`Calendar.tsx`](../../modules/social/content/Calendar.tsx), [`WorkDomain.tsx`](../../modules/work/nav/WorkDomain.tsx), [`Calendar.tsx`](../../modules/work/views/Calendar.tsx), [`secondary-panels.tsx`](../../modules/design/ui/src/secondary-panels.tsx), [`DesignChrome.tsx`](../../modules/design/ui/src/view/DesignChrome.tsx)
- **Selectors:** attr `role="separator"`; name `Primary navigation width` (separator); name `Social sidebar` (separator); name `Resize draft list` (separator); name `Undated drafts tray width` (separator); name `Work navigation width` (separator); name `Work detail width` (separator); name `Calendar sidebar width` (separator); text `Resize `; text `Resize `; attr `data-collapsed`
- **States:** value, min, max, `side: start|end`; collapsed grips stay focusable; pointer cancellation emits no resize; consumers persist their own width and remembered restore width; optional `panelRef`: a collapse or restore of 64 px or more glides the panel width (slower duration, soft spring; never during a drag or an arrow step, and not at all under reduced motion); `data-collapsed` is set while the value is at its minimum
- **Keyboard:** Arrow keys resize, Home/End, Enter toggles, double-click restores
- **Shared components:** Splitter
- **Evidence:** entry points, states and selectors derived from source (no check run): `unverified`
- **Note:** Design’s sidebar and inspector use their own `role="separator"` controls in `DesignChrome.tsx` (labels "Resize sidebar" and "Resize inspector"); Design secondary panels use the shared Splitter labelled "Resize <panel>".
- **Note:** Wiki has no splitter; its sidebar is a drawer toggled by the Browse button.

### Shared panel primitives

`shared.panels` · status **partial** · evidence unverified

- **Entry points:** Package exports only: `Panel`, `PanelHeader`, `PanelRows`, `PanelGrid`, `TileGrid`
- **Source:** [`Panel.tsx`](../../packages/hq-ui/src/panel/Panel.tsx), [`panel.css`](../../packages/hq-ui/src/panel/panel.css), [`index.ts`](../../packages/hq-ui/src/panel/index.ts)
- **Selectors:** class `hq-panel`; class `hq-panel-grid`; class `hq-tile-grid`
- **States:** comfortable 16 px or compact 12 px padding; grid auto-fills `minmax(min(100%, 400px), 1fr)`
- **Shared components:** Panel, PanelHeader, PanelRows, PanelGrid, TileGrid
- **Evidence:** entry points, states and selectors derived from source (no check run): `unverified`
- **Missing / limits:** No production page adopts these primitives; only synthetic DOM fixtures consume them.
- **See also:** [Shared panels (existing map)](panels.md)

### Shared disclosure navigation

`shared.disclosure-nav` · status **partial** · evidence unverified

- **Entry points:** Package exports only: `DisclosureNav`, `CompactNav`, `useDomainNavSource`, `ModuleNavHostProvider`
- **Source:** [`DisclosureNav.tsx`](../../packages/hq-ui/src/nav/DisclosureNav.tsx), [`CompactNav.tsx`](../../packages/hq-ui/src/nav/CompactNav.tsx), [`host-context.tsx`](../../packages/hq-ui/src/nav/host-context.tsx), [`source.ts`](../../packages/hq-ui/src/nav/source.ts), [`state.ts`](../../packages/hq-ui/src/nav/state.ts), [`nav.css`](../../packages/hq-ui/src/nav/nav.css)
- **Selectors:** class `hq-nav`; attr `aria-current`; text `Contains current page`
- **States:** idle, loading, ready, error from the source hook; stale / limited ("Some navigation entries are unavailable") messaging; compact: controlled 232 px flyout with scrim, contained focus and trigger restoration
- **Keyboard:** Tab visits destination and disclosure buttons separately; Up/Down/Home/End move rows; Right/Left expand, collapse or move to child/parent
- **Shared components:** DisclosureNav, CompactNav
- **Evidence:** entry points, states and selectors derived from source (no check run): `unverified`
- **Missing / limits:** Nothing registers a production source or turns the module-nav host on: Design’s `designNavSource` is not mounted, so Design renders its own area buttons and sidebar.
- **See also:** [Shared disclosure navigation (existing map)](navigation.md)

### Shared time grid

`shared.time-grid` · status **built** · evidence unverified

- **Entry points:** Social Calendar Week and Day; Work Calendar Week and Day
- **Source:** [`TimeGrid.tsx`](../../packages/hq-ui/src/calendar/TimeGrid.tsx), [`geometry.ts`](../../packages/hq-ui/src/calendar/geometry.ts), [`calendar.css`](../../packages/hq-ui/src/calendar/calendar.css), [`TimeGrid.tsx`](../../modules/work/views/TimeGrid.tsx), [`Calendar.tsx`](../../modules/social/content/Calendar.tsx)
- **Selectors:** name `Timed calendar` (region); name `Calendar hours` (region); attr `data-time-day`; attr `data-grid-all-day`; attr `data-event-id`; class `hq-calendar-time-grid`; class `hq-calendar-time-resize`
- **States:** events snap to 15 minutes and commit only on drop; resize via edge/corner handle; moving-time preview; tiny segments show the title only, compact segments title before time, tall segments stacked title/time; disabled events show a reason ("Time grid is read-only" in Social)
- **Keyboard:** events are focusable; move and resize use Alt+arrow keys per the host calendar
- **Shared components:** TimeGrid
- **Evidence:** entry points, states and selectors derived from source (no check run): `unverified`
- **See also:** [Work presentation](work.md#work-presentation)

### Shared feedback and state primitives

`shared.feedback-primitives` · status **built** · evidence unverified, verified

- **Entry points:** Used by every domain: InlineNotice, StateView, Skeleton, StatusIndicator, StatusChip, ErrorBoundary, SaveIndicator, FieldError
- **Source:** [`InlineNotice.tsx`](../../packages/hq-ui/src/feedback/InlineNotice.tsx), [`StateView.tsx`](../../packages/hq-ui/src/components/StateView.tsx), [`Skeleton.tsx`](../../packages/hq-ui/src/motion/Skeleton.tsx), [`StatusIndicator.tsx`](../../packages/hq-ui/src/feedback/StatusIndicator.tsx), [`StatusChip.tsx`](../../packages/hq-ui/src/components/StatusChip.tsx), [`ErrorBoundary.tsx`](../../packages/hq-ui/src/feedback/ErrorBoundary.tsx), [`SaveIndicator.tsx`](../../packages/hq-ui/src/components/SaveIndicator.tsx), [`FieldError.tsx`](../../packages/hq-ui/src/feedback/FieldError.tsx)
- **Selectors:** class `hq-notice`; class `hq-status`; class `hq-skeleton`; class `hq-state`
- **States:** StateView: empty / error / unavailable / loading glyph + text + action grouped; InlineNotice: bar and block variants, tones, optional actions with busy labels; Skeleton placeholders for first load; ErrorBoundary resets on route/project change; StatusChip: success, warning, danger and info are soft chips (soft fill, on-soft text, hairline edge), neutral, unknown, unavailable, running and queued sit on the control fill, and every tone has its own shape; motion follows the shared tokens: under reduced motion every duration collapses to 0 ms and nothing slides or scales; the Skeleton sheen turns off, the spinner slows, and where an element would otherwise pop over content (dialog and sheet scrim, toast) an opacity-only fade of `--hq-duration-reduced-fade` (90 ms) remains
- **Shared components:** InlineNotice, StateView, Skeleton, StatusIndicator, StatusChip, ErrorBoundary
- **Evidence:** Social Library empty StateView at 760 px (representative consumer only): `verified` (historical) — 2026-10-21; Design and Wiki had no direct StateView consumers at that base; all other consumers: `unverified`
- **Missing / limits:** A shared component’s presence is not evidence that all its consumers were checked.

### Shared dialog, menu and tabs

`shared.dialog-menu-tabs` · status **built** · evidence unverified

- **Entry points:** Used by every domain: Button, IconButton, Dialog, Menu, Tabs, Portal, PreservedContent
- **Source:** [`Dialog.tsx`](../../packages/hq-ui/src/components/Dialog.tsx), [`Menu.tsx`](../../packages/hq-ui/src/components/Menu.tsx), [`Tabs.tsx`](../../packages/hq-ui/src/components/Tabs.tsx), [`Button.tsx`](../../packages/hq-ui/src/components/Button.tsx), [`Portal.tsx`](../../packages/hq-ui/src/components/Portal.tsx), [`PreservedContent.tsx`](../../packages/hq-ui/src/components/PreservedContent.tsx), [`modal.ts`](../../packages/hq-ui/src/components/modal.ts), [`Presence.tsx`](../../packages/hq-ui/src/motion/Presence.tsx)
- **Selectors:** attr `aria-modal="true"`; class `hq-btn`; class `hq-menu`; class `hq-tabs`; class `hq-tab-indicator`; attr `data-hq-overlay`
- **States:** Dialog: open/closed, `role` dialog or alertdialog, initial focus ref, actions slot; Menu: checked and disabled items, radio semantics; Tabs: controlled selected id; Button: variants primary, secondary, ghost, danger and danger-ghost (transparent with danger text, for a destructive action that already asks for confirmation or can be undone); Portal-mounted content (drag ghosts, toasts) lives outside module scroll containers; Dialog and Menu stay mounted, inert and hidden from assistive technology until their exit animation ends (focus returns when they close, and a menu keeps `data-hq-overlay="open"` until it leaves the DOM); Tabs draw the selected fill as one indicator (`hq-tab-indicator`) that glides between tabs where the browser can measure them, and fall back to the selected tab's own fill otherwise
- **Keyboard:** Dialog traps focus and closes on Escape; Menu: Arrow keys, Enter, Escape; Tabs: Arrow keys, Home/End
- **Shared components:** Dialog, Menu, Tabs, Button, Portal
- **Evidence:** entry points, states and selectors derived from source (no check run): `unverified`

### Shared form controls

`shared.form-controls` · status **partial** · evidence unverified, verified

- **Entry points:** Package exports only: `TextField` (and `multiline`), `TextArea`, `Select`, `Checkbox`, `RadioGroup`, `Switch`, `SegmentedControl`, `Chip`, `Kbd`
- **Source:** [`fields.tsx`](../../packages/hq-ui/src/components/fields.tsx), [`choice.tsx`](../../packages/hq-ui/src/components/choice.tsx), [`SegmentedControl.tsx`](../../packages/hq-ui/src/components/SegmentedControl.tsx), [`Chip.tsx`](../../packages/hq-ui/src/components/Chip.tsx), [`Kbd.tsx`](../../packages/hq-ui/src/components/Kbd.tsx), [`controls.css`](../../packages/hq-ui/src/components/controls.css), [`internal.ts`](../../packages/hq-ui/src/components/internal.ts)
- **Selectors:** class `hq-field`; class `hq-field-input`; class `hq-select-input`; class `hq-check`; class `hq-radiogroup`; class `hq-switch`; class `hq-segmented`; class `hq-chip`; class `hq-kbd`; attr `role="switch"`; attr `role="radiogroup"`; attr `aria-checked`; attr `aria-pressed`; attr `aria-busy`; attr `data-disabled`; attr `data-readonly`
- **States:** TextField, TextArea, Select: label always present (`hideLabel` keeps it for assistive technology), description and error tied with `aria-describedby`, `error` or `invalid` set `aria-invalid`, `busy` sets `aria-busy` with a spinner and stays editable, disabled and read-only through the native attributes, sizes sm 24 px / md 30 px / lg 36 px, start and end adornments; Checkbox: checked, indeterminate, read-only (focusable, cannot change), disabled, invalid; Switch: on/off, busy (ignores input, spinner in the thumb), read-only, disabled; RadioGroup: controlled or uncontrolled, horizontal or vertical, read-only, disabled, required, error; SegmentedControl: radio semantics, one tab stop, one sliding selected fill (transform only, still under reduced motion), empty state when nothing is chosen, icon-only segments take an `ariaLabel`; Chip: static, filter (`aria-pressed`) and removable (named remove button), each with an optional category `hue` (a decorative dot; the label stays the only name) and a `tinted` fill; Kbd: one cap or a `keys` list read as "plus"; native inputs back every control, so form participation, `disabled` and `required` work natively; every control has a forced-colours rule and no state relies on colour alone
- **Keyboard:** Checkbox and Switch: Space toggles; RadioGroup and SegmentedControl: one tab stop, Arrow keys move choice and focus together (wrapping, skipping disabled), Home/End jump; Chip filter: Enter or Space toggles; removable Chip: Delete or Backspace on the remove button
- **Shared components:** TextField, TextArea, Select, Checkbox, RadioGroup, Switch, SegmentedControl, Chip, Kbd
- **Evidence:** roles, names, keyboard paths and states in happy-dom unit tests (packages/hq-ui/test/controls.test.tsx): `verified` — 2026-12-01, branch design/hq-overhaul-b1-kit-20261201; happy-dom has no layout, pixels, animation engine or assistive technology; rendering, motion and forced-colours in a browser, and every consumer: `unverified`
- **Missing / limits:** No production surface mounts these yet; existing modules keep their own inputs. Pixels, motion, forced-colours rendering and assistive-technology behaviour are not verified.

### Shared tooltip, popover and sheet

`shared.floating-overlays` · status **partial** · evidence unverified, verified

- **Entry points:** Package exports only: `Tooltip`, `Popover`, `Sheet` (plus `computeFloatingPosition`)
- **Source:** [`Tooltip.tsx`](../../packages/hq-ui/src/components/Tooltip.tsx), [`Popover.tsx`](../../packages/hq-ui/src/components/Popover.tsx), [`Sheet.tsx`](../../packages/hq-ui/src/components/Sheet.tsx), [`floating.ts`](../../packages/hq-ui/src/components/floating.ts), [`overlays.css`](../../packages/hq-ui/src/components/overlays.css), [`modal.ts`](../../packages/hq-ui/src/components/modal.ts), [`Presence.tsx`](../../packages/hq-ui/src/motion/Presence.tsx)
- **Selectors:** class `hq-tooltip`; class `hq-popover`; class `hq-sheet`; class `hq-floating`; attr `role="tooltip"`; attr `aria-modal="true"`; attr `data-hq-overlay`; attr `data-hq-layer`; attr `data-placement`
- **States:** Tooltip: opens after 400 ms of hover intent (at once on keyboard focus, and at once when another tooltip closed within 500 ms), stays open while the pointer is over the trigger or the tooltip, a press dismisses it, and Escape dismisses it only while the trigger has keyboard focus, one open at a time, `aria-describedby` on the trigger only while open, ignores touch hover, `disabled` never opens; Popover: controlled or uncontrolled, render-prop `close`, `role="dialog"` named by `label`, flips and slides to stay on screen (`data-placement` sets its transform origin), outside press closes without taking focus from what was pressed; Sheet: modal side overlay (`side` start or end, mirrored in right-to-left), title, description, body, actions and a built-in Close button unless `hideClose`, `dismissOnScrim`; Tooltip and Popover render through Portal while Sheet renders in place (a fixed layer where it is declared); all three scale or slide in with the shared tokens, stay mounted (inert, `aria-hidden`) until their exit animation ends, and skip the exit under reduced motion; Popover and Sheet carry `data-hq-overlay="open"` until they unmount, Tooltip carries `data-hq-overlay="tooltip"`
- **Keyboard:** Popover: focus moves in on open; Escape closes and returns focus to the trigger; Tab off either end closes and returns focus to the trigger; Sheet: Tab is trapped, Escape closes, focus returns to the opener; Tooltip: Escape dismisses it only while its trigger has focus, and does not close a dialog around it
- **Shared components:** Tooltip, Popover, Sheet, Portal
- **Evidence:** roles, names, keyboard paths and states in happy-dom unit tests (packages/hq-ui/test/overlays.test.tsx): `verified` — 2026-12-01, branch design/hq-overhaul-b1-kit-20261201; happy-dom has no layout, pixels, animation engine or assistive technology; rendering, motion and forced-colours in a browser, and every consumer: `unverified`
- **Missing / limits:** No production surface mounts these yet. `Menu` has no flip or portal. A consumer that unmounts `Dialog` directly (instead of passing `open={false}`) gets no exit animation. Tooltips do not hide the native Design preview. Real-browser placement, motion and the native-preview fence are not verified.
- **See also:** [Native preview overlay fence](surfaces-overlays.md#native-preview-overlay-fence)

### Shared command registry

`shared.command-registry` · status **partial** · evidence unverified, verified

- **Entry points:** Package exports only: `CommandRegistryProvider`, `useRegisterCommands(scope, commands)`, `useRegisteredCommands()` and the `HostCommand` type
- **Source:** [`command-registry.tsx`](../../packages/hq-ui/src/nav/command-registry.tsx), [`index.ts`](../../packages/hq-ui/src/nav/index.ts)
- **Selectors:** text `CommandRegistryProvider`; text `useRegisterCommands`; text `useRegisteredCommands`; text `disabledReason`
- **States:** a view registers commands while it is mounted; changing them updates the registry in place, unmounting or changing the scope removes them; scopes keep the order in which they were first registered, and updating a scope does not move it; when two scopes register the same id, the scope that was first registered later wins (not the one updated most recently) and the id keeps the place it first held; `run` always calls the registering view's latest closure, does nothing once its registration is gone, and does nothing while `disabledReason` is set (the command is still listed so a palette can show why); the registry republishes only when what a palette shows changes; a nested provider is a separate registry; outside a provider the hooks do nothing
- **Shared components:** CommandRegistryProvider, useRegisterCommands, useRegisteredCommands
- **Evidence:** roles, names, keyboard paths and states in happy-dom unit tests (packages/hq-ui/test/command-registry.test.tsx): `verified` — 2026-12-01, branch design/hq-overhaul-b1-kit-20261201; happy-dom has no layout, pixels, animation engine or assistive technology; the shell palette consuming it, through the real provider (apps/desktop/src/App.palette.test.tsx): `verified` — 2026-12-01, branch design/hq-overhaul-b2-shell-20261201; happy-dom with a stand-in module
- **Missing / limits:** The shell mounts the provider once (`PresentationShell.tsx`) and the one palette lists whatever is registered. Design does not register its commands yet, so it still owns its own palette. `shortcut` is a display hint only: the registry binds no keys.
