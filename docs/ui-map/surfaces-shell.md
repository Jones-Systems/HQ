# HQ UI map › shell and shared components

[PresentationShell](../../apps/desktop/src/PresentationShell.tsx) owns the top bar, domain tree, command palette, reference return, toasts and Getting started. Desktop Design provides a header and section commands. Social, Work and Wiki keep their own content and state. The restricted browser preview has unavailable screens for Design and Wiki.

Each card is a surface. Fields: **Entry points** (how a user or another surface reaches it), **Destinations** (module-local route strings it accepts), **Source** (owning files), **Selectors** (stable handles: `name` = accessible name, `attr` = attribute, `class` = CSS class, `text` = visible text or title, `route`, `key` = storage key), **States**, **Keyboard**, **Shared components**, **Evidence** and, where they apply, **Missing / limits**. The same data, in machine-readable form, is in [`registry.json`](registry.json); the drift check in `apps/desktop/src/ui-map/ui-map.test.ts` keeps both honest. Evidence states are `unverified`, `verified`, `blocked` and `inconclusive`; a `verified` entry marked *(historical)* was observed on an earlier candidate and does not qualify the current source. Nothing in these cards was upgraded by running a check.

Settings pages are in [surfaces-settings.md](surfaces-settings.md); dialogs and overlays in [surfaces-overlays.md](surfaces-overlays.md). Deeper recorded notes: [getting-started.md](getting-started.md), [design-chrome-interactive.md](design-chrome-interactive.md), [navigation.md](navigation.md), [panels.md](panels.md).

## Shell

### Shell frame and workspace region

`shell.frame` · status **built** · evidence unverified

- **Entry points:** Launch → `App` → `PresentationShell` with data sources and a command registry · Each domain mounts in `main` inside `#hq-content`
- **Source:** [`PresentationShell.tsx`](../../apps/desktop/src/PresentationShell.tsx), [`App.tsx`](../../apps/desktop/src/App.tsx), [`main.tsx`](../../apps/desktop/src/main.tsx), [`modules.tsx`](../../apps/desktop/src/modules.tsx), [`state.ts`](../../apps/desktop/src/state.ts), [`domain-metadata.ts`](../../apps/desktop/src/domain-metadata.ts), [`shell.css`](../../apps/desktop/src/shell/shell.css), [`composition.tsx`](../../apps/desktop/src/preview/composition.tsx), [`section-navigation.tsx`](../../apps/desktop/src/shell/section-navigation.tsx), [`review-plan.ts`](../../modules/design/app/compose/review-plan.ts), [`review.ts`](../../modules/work/references/review.ts), [`page-transition.ts`](../../packages/hq-ui/src/motion/page-transition.ts), [`motion.css`](../../packages/hq-ui/src/motion/motion.css)
- **Selectors:** attr `data-hq-chrome`; class `shell`; class `workspace`; class `is-fill`; attr `data-hq-overlay`; text `Skip to content`; text `hq-content`; class `shell-reference-notice`; text `Read-only reference`; text `Dismiss reference`; key `hq.navigation.v1`; key `hq.appearance.v1`; key `hq.rail.v2`; class `is-rail-compact`, class `hq-page`
- **States:** Desktop loads module entries. The restricted browser preview substitutes unavailable screens for Design and Wiki and fixture data for Social and Work. Domain or project mount key changes remount the module. A Design source change with `preserve-design` keeps the current mount. Settings hides the mounted module. The narrow navigation sheet makes the workspace inert. A domain error reaches the boundary. A read-only reference notice can be dismissed. Failed preference writes show “Preferences not saved”. Modules own scrolling in fill mode. Section or domain changes immediately expose the live controls. Only the page background animates, and reduced motion suppresses that cue. Toasts stay scoped to their domain. Only the current Work, Social or full Wiki module publishes live section navigation. A source switch clears pending reference opens and the return trail
- **Keyboard:** skip link ("Skip to content") moves focus to `#hq-content`
- **Shared components:** DataSourcesProvider, CommandRegistryProvider, ModuleNavHostProvider, DesignHeaderContext, ErrorBoundary, InlineNotice, ToastViewport, navigateWithTransition, ReviewPlanContext, WorkReviewContext
- **Evidence:** entry points, states and selectors derived from source (no check run): `unverified`
- **Note:** Sources, search and appearance live in the top bar, Settings at the rail foot and the collapsed checklist above Settings. There is no shell footer.
- **Note:** Navigation, remount and domain switches never launch work (README agreement).
- **Missing / limits:** The per-domain module registry (`modules.tsx`) is not itself a surface; Design registers sections by directory glob, the other domains by import.
- **See also:** [Shell recovery notes](../../apps/desktop/src/shell/RECOVERY.md), [Design chrome and Interactive controls](design-chrome-interactive.md)

### Restricted browser preview

`shell.browser-preview` · status **built** · evidence unverified

- **Entry points:** Synthetic preview bundle → Example data or Empty Work
- **Source:** [`main.ts`](../../apps/desktop/src/preview/main.ts), [`environment.ts`](../../apps/desktop/src/preview/environment.ts), [`mount.tsx`](../../apps/desktop/src/preview/mount.tsx), [`composition.tsx`](../../apps/desktop/src/preview/composition.tsx), [`PreviewChrome.tsx`](../../apps/desktop/src/preview/PreviewChrome.tsx), [`capabilities.ts`](../../apps/desktop/src/preview/capabilities.ts)
- **Selectors:** name `Preview controls` (complementary); attr `data-preview-badge`; attr `data-preview-reset`; attr `data-preview-capabilities`; text `Preview capabilities`; text `Reset preview`; text `Preview could not start`; text `is unavailable in this browser preview.`; route `index.html`; route `empty.html`
- **States:** Both entries start in Work. The empty variant supplies an empty Planner. Social uses an example workspace. Design and Wiki each show an unavailable page. The preview checks entry and build revision and refuses a desktop bridge. A startup failure can show an alert. Preview controls show the revision and declared limits. Storage is in memory. Reset preview reloads the page. The fixture grants no live service, reference reads, native dialogs or project access
- **Shared components:** PresentationShell, PreviewChrome
- **Evidence:** entry points, states and selectors derived from source (no check run): `unverified`

### Top bar

`shell.topbar` · status **built** · evidence unverified

- **Entry points:** Above the workspace and rail. Inert while the navigation sheet is open
- **Source:** [`TopBar.tsx`](../../apps/desktop/src/shell/TopBar.tsx), [`icons.tsx`](../../apps/desktop/src/shell/icons.tsx), [`PresentationShell.tsx`](../../apps/desktop/src/PresentationShell.tsx), [`shell.css`](../../apps/desktop/src/shell/shell.css), [`SectionFrame.tsx`](../../modules/design/app/compose/views/SectionFrame.tsx)
- **Selectors:** name `HQ workspace` (banner), class `shell-topbar`, class `shell-crumbs`, class `shell-crumb-section`, class `shell-crumb-leaf`, class `shell-search`, name `Search HQ and commands` (button), class `shell-storage`, text `Preferences not saved`, class `shell-design-header`, class `shell-active-project`, class `shell-sample`, name `About data`, text `Change project (`, class `shell-chip-label`
- **States:** Hosted Design supplies its section, mode, About data and inspector through the header slot. A different active Design project has its own Change project button. A sample can replace the switcher with a session label. Wiki uses the domain crumb alone. Social and Work can add a section label. Settings shows its category and Back to the underlying domain. Otherwise Back follows the current reference trail. The storage indicator warns when preferences could not be saved. The active project is distinct from the source chooser. The compact Search icon opens the same palette as the full control. Sample mode keeps the project title and hides real source status. Compact Design headings reserve space for the current section
- **Keyboard:** Search button opens the command palette (Ctrl/⌘K)
- **Shared components:** ProjectSwitcher, ReturnPill, SourcesStatus, AppearanceControl, StatusIndicator, DesignHeaderContext
- **Evidence:** entry points, states and selectors derived from source (no check run): `unverified`
- **See also:** [Command palette](#command-palette), [Return pill](#return-pill-and-reference-navigation)

### Project switcher

`shell.project-switcher` · status **built** · evidence unverified

- **Entry points:** Top bar Project menu. In Design the label becomes Source when an open project differs from the shell context · Browse Design projects… or the separate Change project button opens Projects
- **Source:** [`ProjectSwitcher.tsx`](../../apps/desktop/src/shell/ProjectSwitcher.tsx), [`recent-projects.ts`](../../apps/desktop/src/shell/recent-projects.ts), [`PresentationShell.tsx`](../../apps/desktop/src/PresentationShell.tsx), [`interactive-runtime.ts`](../../apps/desktop/src/interactive-runtime.ts), [`TopBar.tsx`](../../apps/desktop/src/shell/TopBar.tsx), [`index.ts`](../../modules/design/app/index.ts)
- **Selectors:** text `Browse Design projects…`; class `shell-project`; class `shell-scope-note`; text `Social is scoped by brand`; text `Wiki is scoped by namespace`; text `Work isn’t project-scoped`; key `hq.recent-projects.v1`; class `shell-project-menu`; text `Change project (`; text `Source`; text `Session only`
- **States:** Opening the menu only lists the checked context, recent contexts and Local projects. Choosing another context restores its navigation. An active Design project can differ from the connected source. In the sample, the normal menu yields to the project button or Sample label while Settings is closed. Social follows its brand, Work covers all planning and Wiki uses namespaces
- **Keyboard:** Menu trigger: Enter/Space/Arrow keys per the shared Menu
- **Shared components:** Menu
- **Evidence:** entry points, states and selectors derived from source (no check run): `unverified`
- **Note:** Social and Work are workspace-scoped: they keep the workspace context across Design project switches.

### Sources status popover

`shell.sources-status` · status **built** · evidence unverified

- **Entry points:** Top bar "Sources" chip (worst status shape + label); Popover rows open Settings at that source or recheck it
- **Source:** [`SourcesStatus.tsx`](../../apps/desktop/src/shell/SourcesStatus.tsx), [`Connections.tsx`](../../apps/desktop/src/Connections.tsx), [`connections.css`](../../apps/desktop/src/connections/connections.css), [`data-source-status.ts`](../../apps/desktop/src/services/data-source-status.ts), [`observed-status.ts`](../../apps/desktop/src/services/observed-status.ts), [`DataSources.tsx`](../../apps/desktop/src/settings/DataSources.tsx)
- **Selectors:** text `Data sources: `; class `shell-chip`; class `shell-popover`; text `Manage in Settings`; name `Data sources`; attr `data-hq-overlay`; class `shell-popover-foot`
- **States:** one chip summarising Social, Work and Local Wiki status in words (never colour alone); opening the popover runs no check; only an explicit recheck does; rows: ready / unreachable / set up · not checked, and "Last reachable · HH:MM · not rechecked since" once an answer is older than five minutes, or "Last reachable · HH:MM · a later request got no clear answer" when a later request was unclear, with the day in front of a time that is not today's (never an old "Reachable" or "Synced" as if current); the same wording, from one derivation (`describe()`), shows in the top-bar chip, popover rows, the domain status line and Settings chips; Getting started summarises that derivation in its own words and does not repeat them (an aged answer reads "Set up · not checked yet" there); "Checking…" shows only during an explicit check or the first configuration load, and an aged answer offers Check
- **Keyboard:** Escape closes the popover and returns focus to the chip; opening focuses the first button inside the popover
- **Shared components:** usePresence, StatusIndicator
- **Evidence:** entry points, states and selectors derived from source (no check run): `unverified`
- **See also:** [Settings Overview](surfaces-settings.md#settings-overview)

### Appearance control

`shell.appearance-control` · status **built** · evidence unverified, verified

- **Entry points:** Top bar, right end; Command palette → Appearance (Light / Dark / Follow system); `hq-open-settings` with `appearance` opens the fuller Settings → Appearance
- **Source:** [`AppearanceControl.tsx`](../../apps/desktop/src/shell/AppearanceControl.tsx), [`icons.tsx`](../../apps/desktop/src/shell/icons.tsx), [`state.ts`](../../apps/desktop/src/state.ts), [`PresentationShell.tsx`](../../apps/desktop/src/PresentationShell.tsx), [`shell.css`](../../apps/desktop/src/shell/shell.css)
- **Selectors:** name `Appearance` (radiogroup); attr `data-appearance`; class `shell-segmented`; class `shell-appearance-cycle`; text `Appearance: `; text `Switch to `; key `hq.appearance.v1`
- **States:** Through 959 px the top bar cycles Light → Dark → System. Wider windows show three radios. System follows the device. A cycle that keeps the same resolved theme explains it in a toast
- **Keyboard:** radio group: Arrow keys move and select (wrapping), selected radio is the only tab stop
- **Shared components:** toast
- **Evidence:** rail and shell narrow-width checks on the built synthetic fallback, both appearances: `verified` (historical) — 2026-10-21 repair, rail widths 96–280; current-head layout, keyboard, native: `unverified`

### Primary rail

`shell.rail` · status **built** · evidence unverified, verified

- **Entry points:** Left rail. The four domain buttons and their disclosures are separate controls. Settings sits at the foot · In compact mode, activating the current domain reveals its pages. The head button folds or expands a wide window and opens Navigation in a narrow one
- **Destinations:** `design`, `social`, `work`, `wiki`
- **Source:** [`Rail.tsx`](../../apps/desktop/src/shell/Rail.tsx), [`icons.tsx`](../../apps/desktop/src/shell/icons.tsx), [`domain-metadata.ts`](../../apps/desktop/src/domain-metadata.ts), [`PresentationShell.tsx`](../../apps/desktop/src/PresentationShell.tsx), [`shell.css`](../../apps/desktop/src/shell/shell.css), [`primary.ts`](../../apps/desktop/src/navigation/primary.ts), [`state.ts`](../../apps/desktop/src/state.ts), [`DisclosureNav.tsx`](../../packages/hq-ui/src/nav/DisclosureNav.tsx), [`section-navigation.tsx`](../../apps/desktop/src/shell/section-navigation.tsx)
- **Selectors:** name `HQ navigation` (complementary), name `Domains` (navigation), attr `data-rail-item`, class `shell-rail-item`, class `shell-rail-pill`, class `shell-rail-settings`, class `is-compact`, class `shell-rail-toggle`, text `Collapse navigation`, text `Expand navigation`, class `shell-branch`, class `shell-disclosure`, class `shell-pages`, attr `data-rail-status`, text `Open navigation`, text `Inspiration`, text `Project tools`, class `shell-setup-slot`, class `shell-section-status`, attr `data-count`, attr `data-wk-capture-target`
- **States:** The current domain opens by default. A manual fold lasts until its location changes. The current page and domain carry `aria-current` and attention can appear beside a domain. Design lists Projects, Canvas, Flows, Compare and Feedback, then Inspiration and Project tools. Social and Work use module destinations. Wiki offers home and namespace topics when available. Social can restore a section’s saved subview. Work keeps the previous page behind an item. The restricted browser composition lacks Design and Wiki branches. The mounted Work section supplies counts and shortcuts. Social adds counts and Unsaved or Live. Wiki can replace the static branch with its own sidebar. Other branches stay static. Getting started docks above Settings when collapsed. Settings hides the launcher
- **Keyboard:** Up/Down/Home/End move between domain buttons. Right reveals pages or enters an open branch. Left folds a branch or returns from a top row · Enter/Space activates the focused button. Ctrl/⌘+1–4 switches domain. Ctrl/⌘+, opens Settings. Ctrl/⌘+\ controls navigation · On the active branch, Work number keys and undo, Work or Social N, and Wiki history use the module handlers
- **Shared components:** DisclosureNav, Sheet, NavigationDivider
- **Evidence:** no rail or source label truncates at rail widths 96–280; keyboard widths 64–280 (synthetic built fallback): `verified` (historical) — 2026-10-21 correction; later source changes make this historical; native Electron rail, current head: `unverified`
- **See also:** [Narrow chrome evidence](design-chrome-interactive.md#design-chrome-and-interactive-controls)

### Rail splitter and compact mode

`shell.rail-splitter` · status **built** · evidence unverified

- **Entry points:** Vertical grip beside the rail at window widths of at least 1000 px
- **Source:** [`PresentationShell.tsx`](../../apps/desktop/src/PresentationShell.tsx), [`state.ts`](../../apps/desktop/src/state.ts), [`media.ts`](../../apps/desktop/src/shell/media.ts), [`Splitter.tsx`](../../packages/hq-ui/src/components/Splitter.tsx), [`NavigationDivider.tsx`](../../apps/desktop/src/shell/NavigationDivider.tsx), [`Rail.tsx`](../../apps/desktop/src/shell/Rail.tsx)
- **Selectors:** name `Primary navigation width` (separator); class `shell-rail-grip`; text `(max-width: 999px)`; key `hq.rail.v2`; key `hq.rail.v1`
- **States:** Starts at 232 px. Drag values through 95 px fold to 64 px. Expanded widths clamp to 176–280 px. Cancelling a drag restores its starting state. Version 2 stores width and restore width. Legacy defaults are treated as unset. Below 1000 px the fixed 64 px rail and temporary sheet leave the saved widths alone
- **Keyboard:** Left/Right resize. Right at 64 restores, Left at 176 folds. Home/End reach bounds. Enter or double-click toggles
- **Shared components:** Splitter
- **Evidence:** entry points, states and selectors derived from source (no check run): `unverified`
- **See also:** [Shared splitter](#shared-splitter)

### Command palette

`shell.command-palette` · status **built** · evidence unverified, verified

- **Entry points:** Ctrl/⌘K including hosted Design · Search HQ and commands in the top bar · Getting started or `hq-open-command-palette`
- **Source:** [`CommandPalette.tsx`](../../apps/desktop/src/navigation/CommandPalette.tsx), [`commands.ts`](../../apps/desktop/src/navigation/commands.ts), [`destinations.ts`](../../apps/desktop/src/navigation/destinations.ts), [`search.ts`](../../apps/desktop/src/navigation/search.ts), [`match.ts`](../../apps/desktop/src/navigation/match.ts), [`shortcuts.ts`](../../apps/desktop/src/navigation/shortcuts.ts), [`navigation.css`](../../apps/desktop/src/navigation/navigation.css), [`host-commands.ts`](../../apps/desktop/src/navigation/host-commands.ts), [`recents.ts`](../../apps/desktop/src/navigation/recents.ts), [`PresentationShell.tsx`](../../apps/desktop/src/PresentationShell.tsx), [`primary.ts`](../../apps/desktop/src/navigation/primary.ts), [`pages.ts`](../../apps/desktop/src/navigation/pages.ts), [`places.ts`](../../apps/desktop/src/settings/places.ts), [`DesignChrome.tsx`](../../modules/design/ui/src/view/DesignChrome.tsx), [`design-search.ts`](../../apps/desktop/src/design-search.ts), [`quick-open.ts`](../../modules/design/app/compose/quick-open.ts), [`quick-open-links.ts`](../../modules/design/app/compose/quick-open-links.ts)
- **Selectors:** name `Command palette` (dialog), name `Search HQ or run a command` (combobox), name `Commands and results` (listbox), text `Search HQ or run a command…`, class `hq-palette`, class `hq-palette-option`, class `hq-palette-group-label`, text `Search is unavailable`, text `hq-open-command-palette`, text `hq-show-welcome`, key `hq.palette.recents.v1`, text `Open Feedback`, text `Update preferences`, text `Toggle navigation`, text `Opening in Projects…`, text `Could not open this selection.`, class `hq-palette-note`, text `Some sources took too long to respond.`
- **States:** Browse current sections, domains, Settings, Appearance, Help and recent command IDs. Type to search across domains, Settings rows and references. Mounted Design registers callbacks including fixed modes. The palette drops duplicate Design destinations while these are registered. Elsewhere it uses available tree destinations. Settings suppresses module callbacks. Searching, no results and search unavailable leave commands usable. Disabled commands explain why. Back appears for a reference trail. The dark palette picker previews a preset even in light mode. Keeping a choice saves it. Escape cancels the trial. From two characters, search saved projects and exact screen versions alongside scoped Design requests, references and other domains. Project and version results open Projects after validation. An open failure leaves the palette available. Sample mode excludes saved Design. Partial reads, a query over 500 characters or a 1.5 s timeout can show coverage gaps alongside results
- **Keyboard:** Up/Down, PageUp/PageDown, Home/End move; Enter runs; Escape closes; Tab is trapped on the input; Ctrl/⌘K closes
- **Shared components:** Presence, InlineNotice
- **Evidence:** entry points, states and selectors derived from source (no check run): `unverified`; commands a module registers through the kit listed in the one palette (apps/desktop/src/App.palette.test.tsx): `verified` (historical) — 2026-12-01, branch design/hq-overhaul-b2-shell-20261201; happy-dom stand-in module, not the real Design module · Find an older screen from Work, open it in Projects and repeat with stale metadata or a slow provider: `unverified`
- **See also:** [Navigation ownership](navigation.md) and [Settings destinations](settings-data-sources.md).

### Return pill and reference navigation

`shell.return-pill` · status **built** · evidence unverified

- **Entry points:** Reference result or link → Back to the originating place · Settings borrows the same top-bar slot to return to the domain underneath
- **Source:** [`ReturnPill.tsx`](../../apps/desktop/src/navigation/ReturnPill.tsx), [`references.ts`](../../apps/desktop/src/references.ts), [`reference-providers.ts`](../../apps/desktop/src/reference-providers.ts), [`PresentationShell.tsx`](../../apps/desktop/src/PresentationShell.tsx), [`navigation.css`](../../apps/desktop/src/navigation/navigation.css), [`TopBar.tsx`](../../apps/desktop/src/shell/TopBar.tsx), [`StatusBoard.tsx`](../../modules/work/board/StatusBoard.tsx), [`review.ts`](../../modules/work/references/review.ts), [`review-plan.ts`](../../modules/design/app/compose/review-plan.ts)
- **Selectors:** class `hq-return-pill`, text `Back to `, text `Meta+[`, text `Alt+ArrowLeft`, text `Open the project that owns this request.`
- **States:** Reference Back restores the saved shell frame. A missing target can leave a read-only notice. Explicit domain navigation clears the trail. Settings Back closes Settings first and reveals any existing reference return. Leaving plays an exit motion unless unmounted. Plan review saves a return to the exact project request while Work captures the card. Back supplies the request for revalidation. Opening a linked request from Work records the originating item instead. A mismatched project leaves a read-only snapshot. In compact windows the source switcher and status shorten to leave room for the return label
- **Keyboard:** Alt+← (⌘[ on macOS) while shown; ignored inside text fields, open modal dialogs and when a module already handled the key
- **Shared components:** usePresence
- **Evidence:** entry points, states and selectors derived from source (no check run): `unverified`
- **Note:** A focused Work board card reserves Alt+← even at the first column. The edge chord makes no move and leaves the reference trail intact.

### Toast viewport

`shell.toasts` · status **built** · evidence unverified

- **Entry points:** Any module or the shell calling `toast.show` / `useToast`
- **Source:** [`ToastViewport.tsx`](../../packages/hq-ui/src/feedback/ToastViewport.tsx), [`toast-store.ts`](../../packages/hq-ui/src/feedback/toast-store.ts), [`Toast.tsx`](../../packages/hq-ui/src/components/Toast.tsx), [`PresentationShell.tsx`](../../apps/desktop/src/PresentationShell.tsx), [`toast-scope.ts`](../../apps/desktop/src/shell/toast-scope.ts), [`feedback.css`](../../packages/hq-ui/src/feedback/feedback.css), [`weekly-confirmation.css`](../../apps/desktop/src/shell/weekly-confirmation.css), [`shell.css`](../../apps/desktop/src/shell/shell.css)
- **Selectors:** name `Notifications`; attr `data-toast-id`; attr `data-tone`; text `Dismiss notification`; text `F8`; class `wv-topline`; class `hq-canvas-status`
- **States:** tones: neutral, success, info, warning, danger; success auto-dismisses (about 4 s), failures persist until dismissed; the compact stack keeps the latest actionable success and exposes prior confirmations on demand; repeats show a count; exiting toasts hide from assistive technology and reject stale actions; switching domain clears the previous domain's transient toasts (kept: unknown and loading results, toasts with an action such as Undo, Retry or Check, toasts raised in Settings and the shell's own); a service-status change is not toasted for the domain whose own status line is on screen. Passive confirmations pass pointer input through. Earlier Undo actions remain accessible through the notification disclosure. Desktop Weekly plan uses its scope row for Work confirmations and expanded history while the week is active and unobstructed. Notification identity, timers, F8, dismissal and earlier actions stay with this viewport. In the desktop Canvas the floating notices sit above the action row as its buttons wrap. A modal or Settings restores the ordinary notification position
- **Keyboard:** F8 moves focus into the newest active toast and back out
- **Shared components:** ToastViewport, toast store, Presence
- **Evidence:** entry points, states and selectors derived from source (no check run): `unverified`
- **See also:** [Work presentation](work.md#work-presentation)

### Getting started panel

`shell.getting-started` · status **built** · evidence unverified, verified

- **Entry points:** First launch, rail launcher above Settings or palette → Show getting started · Settings → Overview → Getting started → Show, then leave Settings · `hq-show-welcome`
- **Source:** [`GettingStarted.tsx`](../../apps/desktop/src/onboarding/GettingStarted.tsx), [`onboarding-state.ts`](../../apps/desktop/src/onboarding/onboarding-state.ts), [`onboarding.css`](../../apps/desktop/src/onboarding/onboarding.css), [`index.ts`](../../apps/desktop/src/onboarding/index.ts), [`Rail.tsx`](../../apps/desktop/src/shell/Rail.tsx), [`Overview.tsx`](../../apps/desktop/src/settings/Overview.tsx), [`PresentationShell.tsx`](../../apps/desktop/src/PresentationShell.tsx)
- **Selectors:** text `Welcome to HQ`, text `Collapse getting started`, class `gs-anchor`, class `gs-card`, class `gs-pill`, class `gs-steps`, attr `data-done`, key `hq.onboarding.v1`, text `hq-show-welcome`, attr `data-docked`, class `shell-setup-slot`, class `gs-pill-label`, text `Getting started · `, text `Open Projects`, class `gs-project`
- **States:** The launcher rests in the rail in each hosted domain. Opening it shows the project action first, followed by the five-step checklist. The compact label retains the progress count in its accessible name. Changing pages folds the hosted tray. A standalone folded launcher stays inline. Settings hides both placements. Hide offers Undo. Completed and unreachable steps have distinct text
- **Keyboard:** Escape folds the card and returns focus to the launcher · Ctrl/⌘K marks the palette step used
- **Shared components:** Presence, toast
- **Evidence:** unit and component tests; real-app captures (first launch, both themes, pill, Hide, restart, reopen, reduced motion, 760×560, unreachable service): `verified` (historical) — captures under docs/design/hq-cross-app-flow-assessment-20261103/b2; native macOS, screen reader, forced colors, real Wiki repository: `unverified` · Collapse to the rail, compact it, reopen, hide and restore from Overview: `unverified`
- **See also:** [Getting started panel (existing map)](getting-started.md)

### Global shortcuts and document title

`shell.shortcuts` · status **built** · evidence unverified

- **Entry points:** Window-level key handlers installed by the shell
- **Source:** [`shortcuts.ts`](../../apps/desktop/src/navigation/shortcuts.ts), [`platform.ts`](../../apps/desktop/src/navigation/platform.ts), [`useDocumentTitle.ts`](../../apps/desktop/src/navigation/useDocumentTitle.ts), [`PresentationShell.tsx`](../../apps/desktop/src/PresentationShell.tsx), [`pages.ts`](../../apps/desktop/src/navigation/pages.ts)
- **Selectors:** text `hq-open-settings`; text `Settings — HQ`; text `aria-modal`; text `Toggle navigation`
- **States:** a handled event, open `[aria-modal="true"]` dialog or IME composition always disables shell shortcuts; document title is "<Domain> — HQ" or "Settings — HQ"
- **Keyboard:** Ctrl/⌘+1–4 domains, Ctrl/⌘+, Settings, Ctrl/⌘K palette, Ctrl/⌘+\ navigation outside text fields, Alt+← or ⌘[ Back · Design handles Alt+1–5, F6 and Ctrl/⌘+Shift+\ in its own chrome
- **Evidence:** entry points, states and selectors derived from source (no check run): `unverified`
- **Missing / limits:** The preload reports `platform: "desktop"`; macOS is detected from the user agent, so a non-Mac browser on a Mac-like UA string would show ⌘ hints.

## Shared components

Components from `packages/hq-ui` that several domains consume. Listing one here is not evidence that all its consumers were checked.

### Shared splitter

`shared.splitter` · status **built** · evidence unverified

- **Entry points:** NavigationDivider, Design secondary panels, Work details and calendar, Social Library and undated tray · Standalone Work and Social sidebar grips. Desktop shell CSS hides those two grips
- **Source:** [`Splitter.tsx`](../../packages/hq-ui/src/components/Splitter.tsx), [`PresentationShell.tsx`](../../apps/desktop/src/PresentationShell.tsx), [`SocialDomain.tsx`](../../modules/social/nav/SocialDomain.tsx), [`Library.tsx`](../../modules/social/content/Library.tsx), [`Calendar.tsx`](../../modules/social/content/Calendar.tsx), [`WorkDomain.tsx`](../../modules/work/nav/WorkDomain.tsx), [`Calendar.tsx`](../../modules/work/views/Calendar.tsx), [`secondary-panels.tsx`](../../modules/design/ui/src/secondary-panels.tsx), [`DesignChrome.tsx`](../../modules/design/ui/src/view/DesignChrome.tsx), [`NavigationDivider.tsx`](../../apps/desktop/src/shell/NavigationDivider.tsx), [`shell.css`](../../apps/desktop/src/shell/shell.css)
- **Selectors:** attr `role="separator"`; name `Primary navigation width` (separator); name `Social sidebar` (separator); name `Resize draft list` (separator); name `Undated drafts tray width` (separator); name `Work navigation width` (separator); name `Work detail width` (separator); name `Calendar sidebar width` (separator); text `Resize `; text `Resize `; attr `data-collapsed`
- **States:** Pointer moves resize until release or cancellation. Consumers own persistence and cancellation recovery. A collapsed grip remains focusable. optional `panelRef`: a collapse or restore of 64 px or more glides the panel width (slower duration, soft spring; never during a drag or an arrow step, and not at all under reduced motion); `data-collapsed` is set while the value is at its minimum
- **Keyboard:** Arrows resize, Home/End reach bounds. Enter and double-click toggle where supplied
- **Shared components:** Splitter
- **Evidence:** entry points, states and selectors derived from source (no check run): `unverified`
- **Note:** Design’s sidebar and inspector use their own `role="separator"` controls in `DesignChrome.tsx` (labels "Resize sidebar" and "Resize inspector"); Design secondary panels use the shared Splitter labelled "Resize <panel>".
- **Note:** Hosted Wiki publishes sections into the rail. Standalone Wiki owns its Browse drawer.

### Shared panel primitives

`shared.panels` · status **partial** · evidence unverified

- **Entry points:** Kit exports and panel fixtures. Settings uses a separate local Panel, and Design uses SecondaryPanel
- **Source:** [`Panel.tsx`](../../packages/hq-ui/src/panel/Panel.tsx), [`panel.css`](../../packages/hq-ui/src/panel/panel.css), [`index.ts`](../../packages/hq-ui/src/panel/index.ts), [`parts.tsx`](../../apps/desktop/src/settings/parts.tsx), [`secondary-panels.tsx`](../../modules/design/ui/src/secondary-panels.tsx)
- **Selectors:** class `hq-panel`; class `hq-panel-grid`; class `hq-tile-grid`
- **States:** comfortable 16 px or compact 12 px padding; grid auto-fills `minmax(min(100%, 400px), 1fr)`
- **Shared components:** Panel, PanelHeader, PanelRows, PanelGrid, TileGrid
- **Evidence:** entry points, states and selectors derived from source (no check run): `unverified`
- **Missing / limits:** These kit layout primitives have no identified desktop page consumer. The similarly named panel components have their own behavior.
- **See also:** [Shared panels (existing map)](panels.md)

### Shared disclosure navigation

`shared.disclosure-nav` · status **built** · evidence unverified

- **Entry points:** Desktop rail and its narrow Navigation sheet mount DisclosureNav · Design supplies a project tree. Work and Social decorate shell rows through the section host. The mounted Wiki supplies its own controls
- **Source:** [`DisclosureNav.tsx`](../../packages/hq-ui/src/nav/DisclosureNav.tsx), [`CompactNav.tsx`](../../packages/hq-ui/src/nav/CompactNav.tsx), [`host-context.tsx`](../../packages/hq-ui/src/nav/host-context.tsx), [`source.ts`](../../packages/hq-ui/src/nav/source.ts), [`state.ts`](../../packages/hq-ui/src/nav/state.ts), [`nav.css`](../../packages/hq-ui/src/nav/nav.css), [`PresentationShell.tsx`](../../apps/desktop/src/PresentationShell.tsx), [`primary.ts`](../../apps/desktop/src/navigation/primary.ts), [`Rail.tsx`](../../apps/desktop/src/shell/Rail.tsx), [`nav-source.ts`](../../modules/design/ui/src/nav-source.ts), [`section-navigation.tsx`](../../apps/desktop/src/shell/section-navigation.tsx)
- **Selectors:** class `hq-nav`, attr `aria-current`, text `Contains current page`, class `shell-pages`, class `shell-tree-sheet`, attr `data-hq-nav-id`
- **States:** Idle, loading, ready, limited, stale and error states. Project or location changes reconcile expansion and current rows. The shell controls Design expansion, initially including Inspiration. Groups expand independently of navigation. CompactNav remains an optional kit flyout. Presentation adds descriptions, counts and shortcuts without renaming the destination
- **Keyboard:** Tab visits destination and disclosure buttons separately; Up/Down/Home/End move rows; Right/Left expand, collapse or move to child/parent
- **Shared components:** DisclosureNav, useDomainNavSource, ModuleNavHostProvider, Sheet
- **Evidence:** entry points, states and selectors derived from source (no check run): `unverified`
- **Missing / limits:** Desktop uses Sheet for the narrow tree. The separate CompactNav fixture does not establish sheet behavior.
- **See also:** [Shared disclosure navigation (existing map)](navigation.md)

### Shared time grid

`shared.time-grid` · status **built** · evidence unverified

- **Entry points:** Work and Social → Calendar → Week or Day
- **Source:** [`TimeGrid.tsx`](../../packages/hq-ui/src/calendar/TimeGrid.tsx), [`geometry.ts`](../../packages/hq-ui/src/calendar/geometry.ts), [`calendar.css`](../../packages/hq-ui/src/calendar/calendar.css), [`TimeGrid.tsx`](../../modules/work/views/TimeGrid.tsx), [`Calendar.tsx`](../../modules/social/content/Calendar.tsx), [`Calendar.tsx`](../../modules/work/views/Calendar.tsx), [`PlanDraftDialog.tsx`](../../modules/social/content/PlanDraftDialog.tsx)
- **Selectors:** name `Timed calendar` (region); name `Calendar hours` (region); attr `data-time-day`; attr `data-grid-all-day`; attr `data-event-id`; class `hq-calendar-time-grid`; class `hq-calendar-time-resize`; text `Drag empty time or use ↑/↓ then Enter to create`; name `Resize start of` (button); text `Current time`; attr `data-conflict`; attr `data-columns`; class `hq-calendar-time-keyboard`; class `hq-calendar-time-ghost`; text `This event changed while dragging.`
- **States:** All-day row, time columns and a current-time line show the host zone. Overlapping entries share columns and expose a warning. Short segments omit metadata when it cannot fit. Move or resize an enabled event in 15-minute steps. A ghost and preview track a drag. Release checks the current event revision and enabled state before calling the host. The host handles date removal, all-day conversion and saving. Work opens item detail. Social opens the draft date dialog. Creation adds one focus stop per day. Drag empty time with a non-touch pointer or double-click for a 30-minute proposal. Work seeds capture. Social requires supported timed planning and idle, unpaused moves
- **Keyboard:** ↑/↓ on an empty time column adjusts the proposed start by 15 minutes. Enter or Space offers the block. Escape clears the cursor or cancels a gesture · Alt+←/→ moves an event by day. Alt+↑/↓ moves by 15 minutes. Alt+Shift+↑/↓ adjusts the end. Plain ↑/↓ on a resize handle nudges that edge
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
- **States:** Dialog: open/closed, `role` dialog or alertdialog, initial focus ref, actions slot; Menu: checked and disabled items, radio semantics; Tabs: controlled selected id; Button: variants primary, secondary, ghost, danger and danger-ghost (transparent with danger text, for a destructive action that already asks for confirmation or can be undone). Portal-mounted content (drag ghosts, toasts) lives outside module scroll containers. Dialog and Menu stay mounted, inert and hidden from assistive technology until their exit animation ends (focus returns when they close, and a menu keeps `data-hq-overlay="open"` until it leaves the DOM); Tabs draw the selected fill as one indicator (`hq-tab-indicator`) that glides between tabs where the browser can measure them, and fall back to the selected tab's own fill otherwise. Dialog and Sheet move focus inside before paint. Closing attempts to restore a connected opener after the DOM update, unless another destination took focus. The topmost dialog owns Tab, Escape and focus while the calling dialog stays mounted. Closing restores the invoking control
- **Keyboard:** Dialog traps focus and closes on Escape; Menu: Arrow keys, Enter, Escape; Tabs: Arrow keys, Home/End
- **Shared components:** Dialog, Menu, Tabs, Button, Portal
- **Evidence:** entry points, states and selectors derived from source (no check run): `unverified` · Open a dialog with autofocus, close while moving to a new destination and check which control holds focus: `unverified`

### Shared form controls

`shared.form-controls` · status **built** · evidence unverified, verified

- **Entry points:** Flow forms use Select and TextField. Components uses TextField and the shared SegmentedControl adapter. Compare uses Kbd · Other control variants are available to kit consumers
- **Source:** [`fields.tsx`](../../packages/hq-ui/src/components/fields.tsx), [`choice.tsx`](../../packages/hq-ui/src/components/choice.tsx), [`SegmentedControl.tsx`](../../packages/hq-ui/src/components/SegmentedControl.tsx), [`Chip.tsx`](../../packages/hq-ui/src/components/Chip.tsx), [`Kbd.tsx`](../../packages/hq-ui/src/components/Kbd.tsx), [`controls.css`](../../packages/hq-ui/src/components/controls.css), [`internal.ts`](../../packages/hq-ui/src/components/internal.ts), [`FlowEditor.tsx`](../../modules/design/app/compose/views/FlowEditor.tsx), [`ComponentsWorkspace.tsx`](../../modules/design/components/ui/ComponentsWorkspace.tsx), [`SegmentedControl.tsx`](../../modules/design/components/ui/SegmentedControl.tsx), [`modes.tsx`](../../modules/design/compare/src/view/modes.tsx)
- **Selectors:** class `hq-field`; class `hq-field-input`; class `hq-select-input`; class `hq-check`; class `hq-radiogroup`; class `hq-switch`; class `hq-segmented`; class `hq-chip`; class `hq-kbd`; attr `role="switch"`; attr `role="radiogroup"`; attr `aria-checked`; attr `aria-pressed`; attr `aria-busy`; attr `data-disabled`; attr `data-readonly`
- **States:** TextField, TextArea, Select: label always present (`hideLabel` keeps it for assistive technology), description and error tied with `aria-describedby`, `error` or `invalid` set `aria-invalid`, `busy` sets `aria-busy` with a spinner and stays editable, disabled and read-only through the native attributes, sizes sm 24 px / md 30 px / lg 36 px, start and end adornments; Checkbox: checked, indeterminate, read-only (focusable, cannot change), disabled, invalid; Switch: on/off, busy (ignores input, spinner in the thumb), read-only, disabled; RadioGroup: controlled or uncontrolled, horizontal or vertical, read-only, disabled, required, error; SegmentedControl: radio semantics, one tab stop, one sliding selected fill (transform only, still under reduced motion), empty state when nothing is chosen, icon-only segments take an `ariaLabel`; Chip: static, filter (`aria-pressed`) and removable (named remove button), each with an optional category `hue` (a decorative dot; the label stays the only name) and a `tinted` fill; Kbd: one cap or a `keys` list read as "plus"; native inputs back every control, so form participation, `disabled` and `required` work natively; every control has a forced-colours rule and no state relies on colour alone
- **Keyboard:** Checkbox and Switch: Space toggles; RadioGroup and SegmentedControl: one tab stop, Arrow keys move choice and focus together (wrapping, skipping disabled), Home/End jump; Chip filter: Enter or Space toggles; removable Chip: Delete or Backspace on the remove button
- **Shared components:** TextField, TextArea, Select, Checkbox, RadioGroup, Switch, SegmentedControl, Chip, Kbd
- **Evidence:** roles, names, keyboard paths and states in happy-dom unit tests (packages/hq-ui/test/controls.test.tsx): `verified` (historical) — 2026-12-01, branch design/hq-overhaul-b1-kit-20261201; happy-dom has no layout, pixels, animation engine or assistive technology; rendering, motion and forced-colours in a browser, and every consumer: `unverified`
- **Missing / limits:** Coverage of individual controls does not establish coverage of every consumer or variant.

### Shared tooltip, popover and sheet

`shared.floating-overlays` · status **built** · evidence unverified, verified

- **Entry points:** The narrow rail uses Sheet. Reference stars, Flow actions and annotation tools use Tooltip · Popover is also exported by the kit
- **Source:** [`Tooltip.tsx`](../../packages/hq-ui/src/components/Tooltip.tsx), [`Popover.tsx`](../../packages/hq-ui/src/components/Popover.tsx), [`Sheet.tsx`](../../packages/hq-ui/src/components/Sheet.tsx), [`floating.ts`](../../packages/hq-ui/src/components/floating.ts), [`overlays.css`](../../packages/hq-ui/src/components/overlays.css), [`modal.ts`](../../packages/hq-ui/src/components/modal.ts), [`Presence.tsx`](../../packages/hq-ui/src/motion/Presence.tsx), [`Rail.tsx`](../../apps/desktop/src/shell/Rail.tsx), [`ReferenceGrid.tsx`](../../modules/design/references/ui/ReferenceGrid.tsx), [`FlowAction.tsx`](../../modules/design/app/compose/views/FlowAction.tsx), [`AnnotationToolbar.tsx`](../../modules/design/annotations/src/ui/AnnotationToolbar.tsx)
- **Selectors:** class `hq-tooltip`; class `hq-popover`; class `hq-sheet`; class `hq-floating`; attr `role="tooltip"`; attr `aria-modal="true"`; attr `data-hq-overlay`; attr `data-hq-layer`; attr `data-placement`
- **States:** Tooltip: opens after 400 ms of hover intent (at once on keyboard focus, and at once when another tooltip closed within 500 ms), stays open while the pointer is over the trigger or the tooltip, a press dismisses it, and Escape dismisses it only while the trigger has keyboard focus, one open at a time, `aria-describedby` on the trigger only while open, ignores touch hover, `disabled` never opens; Popover: controlled or uncontrolled, render-prop `close`, `role="dialog"` named by `label`, flips and slides to stay on screen (`data-placement` sets its transform origin), outside press closes without taking focus from what was pressed; Sheet: modal side overlay (`side` start or end, mirrored in right-to-left), title, description, body, actions and a built-in Close button unless `hideClose`, `dismissOnScrim`; Tooltip and Popover render through Portal while Sheet renders in place (a fixed layer where it is declared); all three scale or slide in with the shared tokens, stay mounted (inert, `aria-hidden`) until their exit animation ends, and skip the exit under reduced motion; Popover and Sheet carry `data-hq-overlay="open"` until they unmount, Tooltip carries `data-hq-overlay="tooltip"`
- **Keyboard:** Popover: focus moves in on open; Escape closes and returns focus to the trigger; Tab off either end closes and returns focus to the trigger; Sheet: Tab is trapped, Escape closes, focus returns to the opener; Tooltip: Escape dismisses it only while its trigger has focus, and does not close a dialog around it
- **Shared components:** Tooltip, Popover, Sheet, Portal
- **Evidence:** roles, names, keyboard paths and states in happy-dom unit tests (packages/hq-ui/test/overlays.test.tsx): `verified` (historical) — 2026-12-01, branch design/hq-overhaul-b1-kit-20261201; happy-dom has no layout, pixels, animation engine or assistive technology; rendering, motion and forced-colours in a browser, and every consumer: `unverified`
- **Missing / limits:** Tooltip alone does not hide the native Design preview. Placement, motion and native overlay handling remain unverified.
- **See also:** [Native preview overlay fence](surfaces-overlays.md#native-preview-overlay-fence)

### Shared command registry

`shared.command-registry` · status **built** · evidence unverified, verified

- **Entry points:** PresentationShell mounts the provider and reads registrations. DesignChrome registers Design callbacks. The shell palette lists them outside Settings
- **Source:** [`command-registry.tsx`](../../packages/hq-ui/src/nav/command-registry.tsx), [`index.ts`](../../packages/hq-ui/src/nav/index.ts), [`PresentationShell.tsx`](../../apps/desktop/src/PresentationShell.tsx), [`DesignChrome.tsx`](../../modules/design/ui/src/view/DesignChrome.tsx), [`commands.ts`](../../apps/desktop/src/navigation/commands.ts)
- **Selectors:** text `CommandRegistryProvider`; text `useRegisterCommands`; text `useRegisteredCommands`; text `disabledReason`; attr `data-hqd-host-palette`; text `Open Feedback`
- **States:** a view registers commands while it is mounted; changing them updates the registry in place, unmounting or changing the scope removes them; scopes keep the order in which they were first registered, and updating a scope does not move it; when two scopes register the same id, the scope that was first registered later wins (not the one updated most recently) and the id keeps the place it first held; `run` always calls the registering view's latest closure, does nothing once its registration is gone, and does nothing while `disabledReason` is set (the command is still listed so a palette can show why); the registry republishes only when what a palette shows changes; a nested provider is a separate registry; outside a provider the hooks do nothing
- **Shared components:** CommandRegistryProvider, useRegisterCommands, useRegisteredCommands
- **Evidence:** roles, names, keyboard paths and states in happy-dom unit tests (packages/hq-ui/test/command-registry.test.tsx): `verified` (historical) — 2026-12-01, branch design/hq-overhaul-b1-kit-20261201; happy-dom has no layout, pixels, animation engine or assistive technology; the shell palette consuming it, through the real provider (apps/desktop/src/App.palette.test.tsx): `verified` (historical) — 2026-12-01, branch design/hq-overhaul-b2-shell-20261201; happy-dom with a stand-in module that registers commands: grouping, shortcut keys, disabled reason, recents and removal on unmount; no pixels, animation or assistive technology; Design registrations, Settings suppression and return to the mounted module: `unverified`
- **Missing / limits:** A registered shortcut is a display hint. Key handling stays with the shell or module.
