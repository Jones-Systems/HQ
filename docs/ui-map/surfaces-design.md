# HQ UI map › Design

Design is a production chrome (area bar, section sidebar, workspace, inspector) over sections that register themselves by directory (`modules/design/<id>/design-module.ts`, discovered by `import.meta.glob`). Areas: Projects, Resources, Review, Requests, Runs. Section ids and titles at this head: `projects` Projects, `discovery` Discovery, `references` References, `components` Components, `flows` Flows, `imports` Imports (Resources); `canvas` Canvas, `compare` Compare, `annotations` Annotations, `taste` Taste (Review); `requests` Requests (Requests); `connector` Runs (Runs). Every section id, area id and fixed sub-view id is claimed by exactly one card; the drift check reads them from the real registry.

**Sub-views.** Sections may declare fixed sub-views (`resources/components/<tokens|motion|item/<id>>`, `resources/flows/<player|storyboards|outline|board>`, `review/compare/<strip|before-after|swipe|matrix>`). Components, Flows and Compare read `sub` and show the view it names; the destination parses, formats, appears in the palette and opens that layout, and a view that cannot be shown says why and falls back to the default. A section that does not read `sub` still receives it and ignores it. Partial and not-built layouts are marked on their cards with what is missing. Section placement (`nav`, `order`) is provisional pending owner review.

Each card is a surface. Fields: **Entry points** (how a user or another surface reaches it), **Destinations** (module-local route strings it accepts), **Source** (owning files), **Selectors** (stable handles: `name` = accessible name, `attr` = attribute, `class` = CSS class, `text` = visible text or title, `route`, `key` = storage key), **States**, **Keyboard**, **Shared components**, **Evidence** and, where they apply, **Missing / limits**. The same data, in machine-readable form, is in [`registry.json`](registry.json); the drift check in `apps/desktop/src/ui-map/ui-map.test.ts` keeps both honest. Evidence states are `unverified`, `verified`, `blocked` and `inconclusive`; a `verified` entry marked *(historical)* was observed on an earlier candidate and does not qualify the current source. Nothing in these cards was upgraded by running a check.

Existing detailed notes: [design-chrome.md](design-chrome.md), [design-chrome-interactive.md](design-chrome-interactive.md), [design-core.md](design-core.md), [references.md](references.md), [reference-graph.md](reference-graph.md).

## Design chrome and registry

### Design domain frame

`design.frame` · status **built** · evidence unverified, verified

- **Entry points:** Rail → Design (Ctrl/⌘+1); palette Go to → Design and its sections; reference navigation to a Design item; restored destination
- **Destinations:** `projects`, `resources/references`, `review/canvas`, `requests`, `runs/connector`, `<nav>/<section>[/<view>]`
- **Source:** [`domain.tsx`](../../modules/design/ui/src/domain.tsx), [`domain-core.ts`](../../modules/design/ui/src/domain-core.ts), [`DesignChrome.tsx`](../../modules/design/ui/src/view/DesignChrome.tsx), [`session.ts`](../../modules/design/ui/src/session.ts), [`theme.ts`](../../modules/design/ui/src/theme.ts), [`registry-glob.ts`](../../modules/design/ui/src/registry-glob.ts), [`nav-source.ts`](../../modules/design/ui/src/nav-source.ts), [`design-ui.css`](../../modules/design/ui/src/view/design-ui.css), [`index.ts`](../../modules/design/ui/index.ts), [`modules.tsx`](../../apps/desktop/src/modules.tsx)
- **Selectors:** attr `data-hqd-chrome`; attr `data-hqd-hosted`; attr `data-appearance`; class `hqd-chrome`; class `hqd-body`; class `hqd-workspace`; class `hqd-placeholder`; name `Design` (navigation); key `hq.design.ui-session/`
- **States:** production renders the standalone chrome (area bar, sidebar, workspace, inspector); the module-navigation host is off in production, so `data-hqd-hosted` is absent; chrome state (nav, section, panel sizes) persists per project via `hq.design.ui-session/v1`; when stored state cannot be used the inspector says "Stored state is held (<reason>)" with a Start fresh button; Design's commands register with the shell's one command palette (group Design); once the shell lists them Design's own palette, its Commands button and its Mod+K handler step aside, and without a shell registry Design keeps its own palette; an area with no sections shows "No <Area> sections are installed yet."; chrome colours follow the shell appearance tokens; captures and previews keep their own colours
- **Keyboard:** Alt+1…5 switch area; F6 / Shift+F6 next/previous region; Mod+\ toggles the sidebar; Mod+Shift+\ toggles the inspector; Mod+K opens Design’s palette; Escape closes the palette or prompt
- **Shared components:** Button, Dialog, InlineNotice, StateView
- **Evidence:** narrow chrome keyboard widths and rail/shell widths (synthetic built fallback): `verified` (historical) — 2026-10-21 repair; predates the live preview workbench layout; all journeys at this head (layout, keyboard, narrow, light/dark/system, native): `unverified` — existing map records the Design core journeys as unverified at the recovery head
- **See also:** [Design sub-routes, section payload and hosted chrome](design-chrome.md), [Design chrome and Interactive controls](design-chrome-interactive.md), [Design core recovery](design-core.md)

### Design area bar

`design.subnav` · status **built** · evidence unverified

- **Entry points:** Top bar of Design: Projects, Resources, Review, Requests, Runs; Alt+1…5; palette Go to
- **Destinations:** `projects`, `resources`, `review`, `requests`, `runs`
- **Source:** [`DesignChrome.tsx`](../../modules/design/ui/src/view/DesignChrome.tsx), [`navigation.ts`](../../modules/design/ui/src/navigation.ts), [`contract.ts`](../../modules/design/ui/contract.ts), [`focus.ts`](../../modules/design/ui/src/focus.ts), [`design-ui.css`](../../modules/design/ui/src/view/design-ui.css)
- **Selectors:** name `Design` (navigation); class `hqd-bar`; class `hqd-subnav`; class `hqd-nav-item`; attr `aria-keyshortcuts`; attr `data-hqd-stop`; class `hqd-palette-button`; text `Commands`; name `Breadcrumb` (navigation); class `hqd-crumb`
- **States:** one button per `DESIGN_NAV_IDS` entry in order; the current area has `aria-current="page"`; a Commands button (Ctrl/⌘ K) and Sidebar / Inspector toggle buttons (`aria-pressed`) share the bar; a toggle explains when the window is too narrow; hosted mode (not on in production) replaces the bar with a page head: breadcrumb, Commands and the inspector toggle
- **Keyboard:** roving Left/Right between area buttons (one tab stop); Alt+1…5
- **Shared components:** —
- **Evidence:** entry points, states and selectors derived from source (no check run): `unverified`
- **Note:** Area ids are module-local: `projects`, `resources`, `review`, `requests`, `runs`; labels live in `NAV_LABELS` (`navigation.ts`).

### Design section sidebar

`design.sidebar` · status **built** · evidence unverified

- **Entry points:** Left column of the Design chrome (resizable)
- **Source:** [`DesignChrome.tsx`](../../modules/design/ui/src/view/DesignChrome.tsx), [`navigation.ts`](../../modules/design/ui/src/navigation.ts), [`registry.ts`](../../modules/design/ui/src/registry.ts), [`panels.ts`](../../modules/design/ui/src/panels.ts), [`design-ui.css`](../../modules/design/ui/src/view/design-ui.css)
- **Selectors:** class `hqd-sidebar`; class `hqd-section-list`; class `hqd-section-item`; class `hqd-heading`; class `hqd-empty`; attr `` aria-label={`${NAV_LABELS[location.nav]} sections`} ``; text `No ${NAV_LABELS[location.nav]} sections are installed yet.`
- **States:** one button per section of the current area in registry order (name = section title); the open section has `aria-current="page"`; collapsible with Mod+backslash; width clamps with the window (the toggle explains "The window is too narrow for the sidebar")
- **Keyboard:** roving Up/Down between sections; Mod+\ toggles
- **Shared components:** —
- **Evidence:** entry points, states and selectors derived from source (no check run): `unverified`

### Design inspector

`design.inspector` · status **built** · evidence unverified

- **Entry points:** Right column of the Design chrome (toggle in the bar, Mod+Shift+\)
- **Source:** [`DesignChrome.tsx`](../../modules/design/ui/src/view/DesignChrome.tsx), [`focus.ts`](../../modules/design/ui/src/focus.ts), [`session.ts`](../../modules/design/ui/src/session.ts), [`design-ui.css`](../../modules/design/ui/src/view/design-ui.css), [`inspector-slot.tsx`](../../modules/design/ui/src/inspector-slot.tsx)
- **Selectors:** name `Inspector` (complementary); class `hqd-inspector`; class `hqd-facts`; class `hqd-shortcuts`; class `hqd-diagnostics`; text `Sections not loaded`; text `Start fresh`; text `Keyboard`; text `Chrome state`; text `Saved locally`; class `hqd-inspector-facts`; text `About this workspace`
- **States:** facts under "About this workspace": Location, Appearance, Chrome state (Saved locally / held in memory / unavailable); they fold away while a section is using the column for its own selection; Sections not loaded: registry rejections are listed in a status region; Keyboard: shortcut hints (Mod+K, F6, Alt+1…5, Mod+\, Mod+Shift+\, Escape)
- **Keyboard:** focusable region (F6 cycles)
- **Shared components:** —
- **Evidence:** entry points, states and selectors derived from source (no check run): `unverified`

### Design resizable panels

`design.panels` · status **built** · evidence unverified

- **Entry points:** Sidebar and inspector splitters; section secondary panels (Project information, test panel, test tools)
- **Source:** [`DesignChrome.tsx`](../../modules/design/ui/src/view/DesignChrome.tsx), [`secondary-panels.tsx`](../../modules/design/ui/src/secondary-panels.tsx), [`panels.ts`](../../modules/design/ui/src/panels.ts), [`Splitter.tsx`](../../packages/hq-ui/src/components/Splitter.tsx), [`design-ui.css`](../../modules/design/ui/src/view/design-ui.css)
- **Selectors:** class `hqd-splitter`; name `Resize ${panel}` (separator); attr `data-secondary-panel`; attr `data-secondary-bar`; attr `data-collapsed`; text `Drag to resize ${panel}; click a closed edge or press Enter to restore`; key `hq.design.secondary.`; attr `aria-label={action}`
- **States:** sidebar and inspector widths are clamped to the window; squeezed panels hide with a reason; secondary panels (`hq.design.secondary.<id>.v1`: project-information, test-panel, test-tools) remember size and collapse state; collapsed grips stay focusable
- **Keyboard:** splitter: Arrow keys ±16 px, Shift+Arrow ±64 px, Home/End, Enter restores a closed edge
- **Shared components:** Splitter
- **Evidence:** entry points, states and selectors derived from source (no check run): `unverified`
- **See also:** [Shared panels](panels.md), [Shared splitter](surfaces-shell.md#shared-splitter)

### Design section host and error boundary

`design.section-host` · status **built** · evidence unverified

- **Entry points:** Every Design section mounts through `SectionOutlet`, `SectionFrame` and `SectionErrorBoundary`
- **Source:** [`SectionOutlet.tsx`](../../modules/design/ui/src/view/SectionOutlet.tsx), [`SectionFrame.tsx`](../../modules/design/app/compose/views/SectionFrame.tsx), [`SectionErrorBoundary.tsx`](../../modules/design/app/compose/views/SectionErrorBoundary.tsx), [`ProjectScope.tsx`](../../modules/design/app/compose/views/ProjectScope.tsx), [`workspace-context.tsx`](../../modules/design/app/compose/workspace-context.tsx), [`section-payload.ts`](../../modules/design/ui/src/section-payload.ts)
- **Selectors:** attr `data-compose-lane`; class `hqd-compose-frame`; class `hqd-compose-provenance`; class `hqd-about-data`; text `This section could not be shown`; attr `` aria-label={`Change project (${project.name} ``
- **States:** sections load lazily on first display; a status region announces loading; a section that throws shows "This section could not be shown" with Try again (calls the workspace retry port for the active project, then resets); SectionFrame shows the lane label, a provenance note and tags that label fake, synthetic or storage-backed data, with an "about this data" disclosure; ProjectScope shows the active project with a Change control back to Projects
- **Shared components:** StateView, InlineNotice
- **Evidence:** entry points, states and selectors derived from source (no check run): `unverified`
- **Note:** A section’s `view` is a lazy loader; sub-routes are passed as `sub` in the section payload but today no section view consumes it.
- **See also:** [Design sub-routes, section payload and hosted chrome](design-chrome.md#section-payload)

### Design section registry and routes

`design.registry` · status **built** · evidence unverified

- **Entry points:** Every directory under `modules/design/` with a `design-module.ts` registers itself (no other registration step)
- **Destinations:** `<nav>`, `<nav>/<section>`, `<nav>/<section>/<fixed view>`, `<nav>/<section>/item/<encoded id>`
- **Source:** [`registry.ts`](../../modules/design/ui/src/registry.ts), [`registry-glob.ts`](../../modules/design/ui/src/registry-glob.ts), [`navigation.ts`](../../modules/design/ui/src/navigation.ts), [`contract.ts`](../../modules/design/ui/contract.ts), [`palette.ts`](../../modules/design/ui/src/palette.ts), [`section-payload.ts`](../../modules/design/ui/src/section-payload.ts)
- **Selectors:** text `hq.design.section/v1`; text `design-module.ts`; text `designModule`; route `item/`; text `subRoutes must declare at least one view`
- **States:** descriptors are validated: unknown keys, duplicate or reserved ids, long titles and more than eight views reject the section (listed under "Sections not loaded"); ordering: nav area order, then `order`, then id; unknown or legacy destinations fall back to Projects
- **Shared components:** —
- **Evidence:** entry points, states and selectors derived from source (no check run): `unverified`
- **Note:** The code-side section list used by the drift check is read from this registry (`import.meta.glob`).
- **Note:** Components, Flows and Compare read `sub` (see their view cards); a section that does not read it receives it and ignores it.

## Projects area

### Design Projects gallery

`design.projects` · status **built** · evidence unverified

- **Entry points:** Design → Projects (default area and section); palette Projects
- **Destinations:** `projects`, `projects/projects`
- **Source:** [`ProjectsView.tsx`](../../modules/design/app/compose/views/ProjectsView.tsx), [`section.ts`](../../modules/design/projects/src/views/section.ts), [`gallery.ts`](../../modules/design/projects/src/views/gallery.ts), [`controller.ts`](../../modules/design/projects/src/controller.ts), [`grid.ts`](../../modules/design/projects/src/grid.ts), [`projects.css`](../../modules/design/projects/src/projects.css), [`design-module.ts`](../../modules/design/projects/design-module.ts)
- **Selectors:** text `Projects`; name `Project gallery` (region); name `Search projects` (searchbox); name `Filter projects` (search); name `New project` (button); name `Switch project` (combobox); text `Search projects`; text `No projects yet`; text `No projects match`; text `Clear filters`; text `Try again`; attr `data-total-tiles`; attr `data-rendered-tiles`; attr `data-registry`; attr `data-reflow`; text `Explore the sample workspace`
- **States:** loading, empty ("No projects yet" with "Explore the sample workspace"), filtered-empty ("No projects match" with Clear filters), cached refresh failure and ready; the "Cached" label shows only when a source catalog exists; virtualised tile grid (`data-total-tiles` / `data-rendered-tiles`); selecting a tile opens the detail pane; Open canvas and Compare navigate explicitly; Interactive preview stays after the project content
- **Keyboard:** tiles are focusable; Enter opens; search is a native field
- **Shared components:** Button, InlineNotice, StateView, Menu
- **Evidence:** all journeys at this head (layout, keyboard, narrow, light/dark/system, native): `unverified` — existing map records the Design core journeys as unverified at the recovery head
- **See also:** [Design core recovery](design-core.md#views-and-states)

### Design project detail

`design.project-detail` · status **built** · evidence unverified

- **Entry points:** Projects → select a project tile
- **Source:** [`detail.ts`](../../modules/design/projects/src/views/detail.ts), [`forms.ts`](../../modules/design/projects/src/views/forms.ts), [`controls.ts`](../../modules/design/projects/src/views/controls.ts), [`frame.ts`](../../modules/design/projects/src/views/frame.ts), [`view-model.ts`](../../modules/design/projects/src/view-model.ts), [`content.ts`](../../modules/design/projects/src/content.ts), [`projects.css`](../../modules/design/projects/src/projects.css), [`ProjectsView.tsx`](../../modules/design/app/compose/views/ProjectsView.tsx)
- **Selectors:** name `Selected version`; name `Linked sources` (region); name `Captures`; name `Filter views`; name `Show views of kind`; name `Resize Project information` (separator); attr `data-version`; attr `data-view`; attr `data-project`; text `Open canvas`; text `Compare`; text `Unlink`; key `hq.design.secondary.project-information.v1`
- **States:** overview, version gallery with exact version labels, selection and read-only source entries ("<title> on <host>, read-only source entry"); linked sources with Link to project… and Unlink; captures list by digest; empty views/versions prompts; failures keep earlier data with a Retry; the Project information panel is a resizable secondary panel
- **Keyboard:** Tab order through version cards; Enter selects
- **Shared components:** Button, Menu, Splitter
- **Evidence:** all journeys at this head (layout, keyboard, narrow, light/dark/system, native): `unverified` — existing map records the Design core journeys as unverified at the recovery head

### Design project create and add forms

`design.project-forms` · status **built** · evidence unverified

- **Entry points:** Projects → New project; project detail → Add view / Add version
- **Source:** [`forms.ts`](../../modules/design/projects/src/views/forms.ts), [`controls.ts`](../../modules/design/projects/src/views/controls.ts), [`section.ts`](../../modules/design/projects/src/views/section.ts), [`controller.ts`](../../modules/design/projects/src/controller.ts), [`projects.css`](../../modules/design/projects/src/projects.css)
- **Selectors:** name `New project` (form); name `Add view` (form); name `Add version` (form); class `hqp-form`; text `Project name`; text `View title`; text `New project`; text `Add view`; text `Add version`; text `For example, Spring launch`; text `For example, Home`; text `For example, Hero first pass`; text `Cancel`
- **States:** inline forms (not modal dialogs) opened from the gallery and detail: labelled fields (Project name, View title, View) with examples, inline validation and Cancel; busy and failure states keep typed values; unavailable actions give a reason (for example "Wait for the preview operation to finish.")
- **Keyboard:** Escape closes an open form
- **Shared components:** Button
- **Evidence:** entry points, states and selectors derived from source (no check run): `unverified`

### Design project folders

`design.project-folders` · status **built** · evidence unverified

- **Entry points:** Projects → Project folders (desktop native folder selection)
- **Source:** [`ProjectsView.tsx`](../../modules/design/app/compose/views/ProjectsView.tsx), [`bridged-workspace.ts`](../../modules/design/app/compose/bridged-workspace.ts), [`bridge-documents.ts`](../../modules/design/app/compose/bridge-documents.ts), [`controls.ts`](../../modules/design/projects/src/views/controls.ts)
- **Selectors:** name `Project folders` (region); text `Choose projects folder`; text `Refresh`; text `Forget folder`; text `Project folders are unavailable.`; text `Choose a projects folder first.`; text `Wait for the folder update to finish.`; text `Local repository`
- **States:** no folder chosen: Choose projects folder; chosen: Refresh and Forget folder; unavailable without the native bridge ("Project folders are unavailable."); busy folder updates disable the other actions with a reason
- **Shared components:** Button, InlineNotice
- **Evidence:** native folder selection and refresh: `unverified`
- **Note:** Native folder operations keep their existing ports; the browser fallback is explicitly synthetic.

### Design project scope strip

`design.project-scope` · status **built** · evidence unverified

- **Entry points:** Top of Canvas, Compare, Annotations, Requests and Runs
- **Source:** [`ProjectScope.tsx`](../../modules/design/app/compose/views/ProjectScope.tsx), [`active-project.ts`](../../modules/design/app/compose/active-project.ts), [`project-guard.ts`](../../modules/design/ui/src/project-guard.ts)
- **Selectors:** attr `` aria-label={`Change project (${project.name} ``; class `hqd-project-scope`; class `hqd-project-scope-label`; class `hqd-project-scope-name`; class `hqd-project-scope-change`
- **States:** names the composition-scoped active project; Change returns to Projects; the shell project context stays independently owned; switching asks for explicit confirmation
- **Shared components:** Button
- **Evidence:** entry points, states and selectors derived from source (no check run): `unverified`
- **See also:** [Design project switch prompt](surfaces-overlays.md#design-project-switch-prompt)

### Design sample workspace

`design.sample-workspace` · status **built** · evidence unverified

- **Entry points:** Projects → Explore the sample workspace (offered when there are no projects); opens by itself when the project registry is readable and empty
- **Destinations:** —
- **Source:** [`index.ts`](../../modules/design/app/compose/sample/index.ts), [`larkspur.ts`](../../modules/design/app/compose/sample/larkspur.ts), [`design-session.tsx`](../../modules/design/app/compose/design-session.tsx), [`labels.ts`](../../modules/design/app/compose/labels.ts), [`ProjectsView.tsx`](../../modules/design/app/compose/views/ProjectsView.tsx)
- **Selectors:** text `Larkspur Tea Co.`; text `Sample workspace — fictional, kept in memory for this session only`; text `Explore the sample workspace`
- **States:** a fictional small-batch tea shop with pages, two saved flows, a populated board, two comparable versions, components and references; it runs the production code over an in-memory store, so nothing is read from or written to a real workspace; labelled as a sample wherever the workspace is tagged; it lives in this session only and leaving it returns to the real (empty) registry
- **Keyboard:** —
- **Shared components:** Button
- **Evidence:** entry points, states and selectors derived from source (no check run): `unverified`

### Design Discovery

`design.discovery` · status **built** · evidence unverified

- **Entry points:** Design → Projects → Discovery; palette Discovery
- **Destinations:** `projects/discovery`
- **Source:** [`DiscoveryView.tsx`](../../modules/design/app/compose/views/DiscoveryView.tsx), [`CatalogView.ts`](../../modules/design/discovery/src/CatalogView.ts), [`discovery.ts`](../../modules/design/discovery/src/discovery.ts), [`cache.ts`](../../modules/design/discovery/src/cache.ts), [`view-model.ts`](../../modules/design/discovery/src/view-model.ts), [`enrollment.ts`](../../modules/design/discovery/src/enrollment.ts), [`discovery.css`](../../modules/design/discovery/src/discovery.css), [`design-module.ts`](../../modules/design/discovery/design-module.ts)
- **Selectors:** text `Source projects`; name `View` (group); name `Source project list` (region); name `Filter source projects` (searchbox); text `Filter by name or path`; text `Grid`; text `Explore`; text `Refresh`; text `Refreshing…`; text `Show all`; text `Link to project…`; class `discovery-catalog`; class `discovery-head`; class `discovery-mode`; class `discovery-cache`; class `discovery-count`; class `discovery-search`; class `discovery-empty`; class `discovery-loading`; class `discovery-notices`; class `discovery-window`; attr `data-mode`; attr `data-source-project`; attr `data-status`
- **States:** read-only catalog of source projects found in enrolled hosts; modes Grid (windowed, lazily previewed card grid) and Explore (one-card deck), switched by the View group (`aria-pressed`); header cache label (`discovery-cache`) and a per-card freshness indicator; Refresh (busy label "Refreshing…"); name/path filter, a count line with the active host, and "Show all" to clear a narrowed view; per-host strip and notices with Retry and Dismiss; empty label; four skeleton cards before the first read; a details aside opens beside (or over, when narrow, with a scrim) the list; nothing is imported or written by browsing — the only actions are Link to project…, Save for Taste and open details
- **Keyboard:** Escape closes the details aside; grid: arrow keys, Home/End (Ctrl/⌘ for first/last) and PageUp/PageDown move between cards; Enter or Space on a card opens details
- **Shared components:** Button, StatusIndicator, Skeleton, Presence
- **Evidence:** all journeys at this head (layout, keyboard, narrow, light/dark/system, native): `unverified` — existing map records the Design core journeys as unverified at the recovery head
- **See also:** [Discovery project details panel](surfaces-overlays.md#discovery-project-details-panel), [Design Discovery Explore deck](#design-discovery-explore-deck)

### Design Discovery Explore deck

`design.discovery-explore` · status **built** · evidence unverified

- **Entry points:** Discovery → Explore (View group)
- **Source:** [`CatalogView.ts`](../../modules/design/discovery/src/CatalogView.ts), [`view-model.ts`](../../modules/design/discovery/src/view-model.ts), [`discovery.css`](../../modules/design/discovery/src/discovery.css)
- **Selectors:** name `Cards reviewed` (progressbar); name `Source facts` (complementary); text `Explore deck, `; text `Explore deck, all reviewed`; text `Start over`; text `Back to grid`; text `Details`; text `Skip`; text `Save for Taste`; text `Keep`; class `discovery-deck`; class `discovery-deck-actions`; class `discovery-deck-summary`; class `discovery-deck-progress`; attr `data-dragging`
- **States:** one large card at a time with the next card behind it, a progress bar ("Cards reviewed") and a facts aside; decisions: Skip, Details and "Save for Taste" (labelled "Keep" when no Taste hand-off is wired); drag a card with the pointer or use the keys; finished deck: "That's all <n> source projects" with saved (or kept) and skipped counts, Start over and Back to grid; the facts aside appears only at wide container widths (900 px and up); decisions are announced in a polite status region; motion durations collapse under reduced motion (per the discovery.css header)
- **Keyboard:** ArrowRight saves, ArrowLeft skips, Enter or Space opens details (the deck takes focus on entry)
- **Shared components:** Button
- **Evidence:** entry points, states and selectors derived from source (no check run): `unverified`

## Resources area

### Design References library

`design.references` · status **built** · evidence unverified, verified

- **Entry points:** Design → Resources → References (default Resources section); palette References; reference navigation to a library reference
- **Destinations:** `resources/references`
- **Source:** [`View.tsx`](../../modules/design/app/sections/references/View.tsx), [`ReferenceLibraryView.tsx`](../../modules/design/references/ui/ReferenceLibraryView.tsx), [`ReferenceLibraryPanel.tsx`](../../modules/design/references/ui/ReferenceLibraryPanel.tsx), [`ReferenceGrid.tsx`](../../modules/design/references/ui/ReferenceGrid.tsx), [`view-model.ts`](../../modules/design/references/ui/view-model.ts), [`references.css`](../../modules/design/references/ui/references.css), [`closure-views.tsx`](../../modules/design/app/compose/closure-views.tsx), [`design-module.ts`](../../modules/design/references/design-module.ts)
- **Selectors:** name `References` (region); name `Reference results` (list); name `Tags` (list); text `Search references`; text `Bring in designs to compare`; text `Queued for Taste`; attr `data-queued`; attr `data-presentation`; attr `` aria-label={`Show details for ${card.title} ``
- **States:** library with provenance and rights per card; welcome/import state when empty; queued-for-Taste marker; card selection opens the details lightbox; composes the library, screenshot import and a non-empty reference graph (an empty graph is hidden)
- **Keyboard:** cards are buttons ("Show details for <title>")
- **Shared components:** Panel, SecondaryPanel, StateView, Dialog
- **Evidence:** details selection, card alignment at container widths 1099/1100/1440 (synthetic combined harness): `verified` (historical) — 2026-10-21; native navigation, real-store availability: `unverified`
- **See also:** [References library and composed section](references.md), [Reference details lightbox](surfaces-overlays.md#reference-details-lightbox)

### Design reference collections

`design.reference-collections` · status **built** · evidence unverified

- **Entry points:** References → collections strip
- **Source:** [`ReferenceCollections.tsx`](../../modules/design/references/ui/ReferenceCollections.tsx), [`ReferenceLibraryPanel.tsx`](../../modules/design/references/ui/ReferenceLibraryPanel.tsx), [`references.css`](../../modules/design/references/ui/references.css)
- **Selectors:** name `Reference collections`; text `Collection name`; text `Delete collection — references and files are kept`
- **States:** create, select and delete collections; deleting keeps references and files; collection filter narrows the grid
- **Shared components:** Button
- **Evidence:** entry points, states and selectors derived from source (no check run): `unverified`
- **See also:** [References library and composed section](references.md)

### Design reference graph

`design.reference-graph` · status **built** · evidence unverified, verified

- **Entry points:** References → graph panel (shown only when the graph is non-empty)
- **Source:** [`ReferenceGraphView.tsx`](../../modules/design/references/ui/ReferenceGraphView.tsx), [`ReferenceGraphPanel.tsx`](../../modules/design/references/ui/ReferenceGraphPanel.tsx), [`graph-view-model.ts`](../../modules/design/references/ui/graph-view-model.ts), [`references.css`](../../modules/design/references/ui/references.css), [`View.tsx`](../../modules/design/app/sections/references/View.tsx)
- **Selectors:** text `Reference graph`; name `Sites, apps and their screens` (list); name `Subject details`; name `Anchors of the selected capture` (list); text `Close subject details`; class `hq-graph`; class `hq-refs-heading`
- **States:** site/page and app/flow/screen hierarchies with immutable captures and anchors; selected subject shows details (beside the tree at container width ≥ 1100, above it below); empty graph is hidden; an instruction line shows until a subject is chosen
- **Keyboard:** subject controls are focusable; Enter on Close restores the instruction (focus falls to body — known limitation)
- **Shared components:** SecondaryPanel
- **Evidence:** unselected and selected graph at 1920/1280/800/320 px and container breakpoints, long content, 200% text, keyboard (synthetic combined harness): `verified` (historical) — recorded in the existing map; shared consumers and gallery publication unverified; current head, native: `unverified`
- **See also:** [Reference graph](reference-graph.md)

### Design screenshot import

`design.screenshot-import` · status **built** · evidence unverified

- **Entry points:** References → Import screenshots
- **Source:** [`ScreenshotImport.tsx`](../../modules/design/app/sections/references/ScreenshotImport.tsx), [`use-screenshot-importer.ts`](../../modules/design/app/sections/references/use-screenshot-importer.ts), [`queue.ts`](../../modules/design/app/sections/references/queue.ts), [`env.ts`](../../modules/design/app/sections/references/env.ts), [`images.ts`](../../modules/design/app/sections/references/images.ts)
- **Selectors:** name `Import screenshot`; name `Import queue` (region); name `Choose a screenshot to import` (button); text `Import screenshot`; text `Import queue`; text `https://example.com`; text `com.example.app`; text `Importing is paused`; attr `data-status`
- **States:** choose a screenshot, give a site URL or app id, import into the library (explicit action only); queue rows with status; paused ("Importing is paused") when the importer is unavailable; imports are validated and stored with provenance; nothing is fetched from the entered URL
- **Shared components:** Button, InlineNotice
- **Evidence:** entry points, states and selectors derived from source (no check run): `unverified`
- **See also:** [References library and composed section](references.md)

### Design Components

`design.components` · status **built** · evidence unverified

- **Entry points:** Design → Resources → Components; palette Components
- **Destinations:** `resources/components`, `resources/components/tokens`, `resources/components/motion`, `resources/components/item/<id>`
- **Source:** [`ComponentsView.tsx`](../../modules/design/app/compose/views/ComponentsView.tsx), [`ComponentsWorkspace.tsx`](../../modules/design/components/ui/ComponentsWorkspace.tsx), [`ComponentSurface.tsx`](../../modules/design/components/ui/ComponentSurface.tsx), [`VariantStrip.tsx`](../../modules/design/components/ui/VariantStrip.tsx), [`PropsPanel.tsx`](../../modules/design/components/ui/PropsPanel.tsx), [`SandboxFrame.tsx`](../../modules/design/components/ui/SandboxFrame.tsx), [`SegmentedControl.tsx`](../../modules/design/components/ui/SegmentedControl.tsx), [`components.css`](../../modules/design/components/ui/components.css), [`design-module.ts`](../../modules/design/components/design-module.ts), [`components-route.ts`](../../modules/design/app/compose/components-route.ts)
- **Selectors:** name `Components and motion` (tablist); name `Components`; name `Props` (region); name `Overridden`; text `Could not load components`; text `Study component unavailable`; text `Queue this component and variant for a Taste rating`; text `Preview held`; text `The runner reported a problem`; text `Starting runner`; attr `data-variant`; attr `data-held-notice`; attr `data-evidence`; attr `data-run`; text `This project has no components yet`; text `That component isn’t in this library`
- **States:** three views: Components, Tokens, Motion (roving tabindex); the route decides which is open (`resources/components`, `…/tokens`, `…/motion`, `…/item/<id>`) and choosing a tab or a library entry navigates; with no route (the isolated preview) the tabs keep their own state; Components view: component list, variant strip, props panel (Controls, Reset, Overridden), sandboxed runner with Width and Backdrop controls; held preview and runner-problem notices; loading and "Could not load components" failure; study unavailable; empty: "This project has no components yet" with See tokens and See motion studies; a route naming a component this library lacks says so ("That component isn’t in this library") and shows the first; queues a component and variant for a Taste rating
- **Keyboard:** tabs: Left/Right (wrapping) and Home/End; variant strip is a radiogroup
- **Shared components:** SegmentedControl, InlineNotice, StateView
- **Evidence:** all journeys at this head (layout, keyboard, narrow, light/dark/system, native): `unverified` — existing map records the Design core journeys as unverified at the recovery head
- **Missing / limits:** Component scripts stay held by the shell CSP, so the stage shows the held blueprint; the sandbox direction is pending.

### Design Components Tokens view

`design.components-tokens` · status **built** · evidence unverified

- **Entry points:** Components → Tokens tab; destination `resources/components/tokens` opens it
- **Destinations:** `resources/components/tokens`
- **Source:** [`ComponentsView.tsx`](../../modules/design/app/compose/views/ComponentsView.tsx), [`TokenBoard.tsx`](../../modules/design/components/ui/TokenBoard.tsx), [`HeldBlueprint.tsx`](../../modules/design/components/ui/HeldBlueprint.tsx), [`design-module.ts`](../../modules/design/components/design-module.ts), [`components.css`](../../modules/design/components/ui/components.css), [`ComponentsWorkspace.tsx`](../../modules/design/components/ui/ComponentsWorkspace.tsx)
- **Selectors:** text `Tokens`; name `Token problems` (list); text `Copy the token id`; name `Tokens used`; name `Resolved props`; attr `data-held-blueprint`; attr `` aria-label={`Copy ${token.id} ``; text `This project has no design system yet`
- **States:** token board with colour swatches and a copy-id control (copy only when the host supplied a copy callback; the isolated preview omits it); held blueprint lists tokens that are not colours ("Tokens that are not colours"); token problems are listed; empty: "This project has no design system yet, so there are no tokens to show" with Back to components
- **Keyboard:** tab arrows
- **Shared components:** SegmentedControl
- **Evidence:** entry points, states and selectors derived from source (no check run): `unverified`

### Design Components Motion view

`design.components-motion` · status **built** · evidence unverified

- **Entry points:** Components → Motion tab; destination `resources/components/motion` opens it
- **Destinations:** `resources/components/motion`
- **Source:** [`ComponentsView.tsx`](../../modules/design/app/compose/views/ComponentsView.tsx), [`MotionPlayer.tsx`](../../modules/design/components/ui/MotionPlayer.tsx), [`MotionProxy.tsx`](../../modules/design/components/ui/MotionProxy.tsx), [`design-module.ts`](../../modules/design/components/design-module.ts), [`components.css`](../../modules/design/components/ui/components.css), [`ComponentsWorkspace.tsx`](../../modules/design/components/ui/ComponentsWorkspace.tsx)
- **Selectors:** text `Motion`; name `Playback` (group); name `Timeline`; name `Presets` (group); name `Segment easing`; text `stiffness`; text `damping`; attr `data-selected`; attr `data-backdrop`; text `This project has no motion studies yet`
- **States:** motion study player: playback, timeline, presets, per-segment easing and spring controls (stiffness, mass, damping); easing curve preview as an image role with its CSS easing; empty: "This project has no motion studies yet" with Back to components
- **Keyboard:** tab arrows; player controls are buttons and inputs
- **Shared components:** SegmentedControl
- **Evidence:** entry points, states and selectors derived from source (no check run): `unverified`

### Design Components item view

`design.components-item` · status **built** · evidence unverified

- **Entry points:** Components → a library entry; destination `resources/components/item/<encoded id>` (valid: the descriptor declares `itemPrefix: "item"`)
- **Destinations:** `resources/components/item/<id>`
- **Source:** [`design-module.ts`](../../modules/design/components/design-module.ts), [`navigation.ts`](../../modules/design/ui/src/navigation.ts), [`ComponentsView.tsx`](../../modules/design/app/compose/views/ComponentsView.tsx), [`ComponentsWorkspace.tsx`](../../modules/design/components/ui/ComponentsWorkspace.tsx), [`components-route.ts`](../../modules/design/app/compose/components-route.ts)
- **Selectors:** text `itemPrefix`; route `item/`; text `ITEM_PREFIX`; text `That component isn’t in this library`
- **States:** a library entry opens on the stage with its variants and props; the entry is in the address, so it can be restored and linked; an id this library does not have says so ("That component isn’t in this library") and the first component is shown
- **Evidence:** entry points, states and selectors derived from source (no check run): `unverified`
- **Missing / limits:** There is no separate item page: the item view is the Components view with that entry selected.

### Design Flows

`design.flows` · status **built** · evidence unverified, verified

- **Entry points:** Design → Resources → Flows; palette Flows; Projects interactive panel: saved flows; Canvas → Open in Flows for a saved flow
- **Destinations:** `resources/flows`, `resources/flows/<view>`, `resources/flows/item/<id>`
- **Source:** [`FlowsView.tsx`](../../modules/design/app/compose/views/FlowsView.tsx), [`views.ts`](../../modules/design/flows/src/views.ts), [`player.ts`](../../modules/design/flows/src/player.ts), [`model.ts`](../../modules/design/flows/src/model.ts), [`presentation.ts`](../../modules/design/flows/src/presentation.ts), [`flows.css`](../../modules/design/flows/src/flows.css), [`flow-captures.ts`](../../modules/design/app/compose/flow-captures.ts), [`design-module.ts`](../../modules/design/flows/design-module.ts), [`modes.ts`](../../modules/design/flows/src/modes.ts), [`FlowModeSwitch.tsx`](../../modules/design/app/compose/views/FlowModeSwitch.tsx)
- **Selectors:** attr `data-flows-workspace`; class `hqd-flows`; name `Flow issues` (region); text `Rate this flow`; text `Waiting in Taste`; text `Map`; attr `data-player`; attr `data-edge-id`; attr `data-current`; attr `data-rate-flow`; text `Return along the links you followed`; text `Previous screen in the list`; text `Next screen in the list`; name `Flow view` (group); attr `data-flow-modes`; attr `data-flow-mode`
- **States:** one page per flow: header (title, platform chip, counts, Rate this flow), a visible Flow view switcher (Player, Storyboards, Outline, Board; the route decides it and no view reloads or rewrites the flow), version pins row, issues disclosure (problems open); Player view: screen filmstrip, flow map beside the prototype player; states: started, traversed edge, back history, hotspot miss, unlinked screen, restart; "Open live" hands a screen to the interactive preview; Storyboards and Outline views list every screen with the links leaving it; the Board view is the connected map with a "Not reachable from start" band; opening a screen from any of them plays the flow from it; example workspace is labelled fake/synthetic; bridged workspace reads saved flows and verified captures
- **Keyboard:** player buttons: Restart, Previous, Next, Back; filmstrip screens are buttons
- **Shared components:** Button, InlineNotice, toast, Menu
- **Evidence:** saved flow previews: synthetic harness checks of web, phone, linked and missing-image flows: `verified` (historical) — recorded with the interactive controls; real stored captures and native preview navigation from a flow: `unverified`
- **Missing / limits:** Free-form arrows drawn on the Canvas board need an arrangement change and are not built; links shown there are derived from the saved flow.
- **See also:** [Saved flows in Flows](design-chrome-interactive.md#saved-flows-in-flows), [Design sub-routes](design-chrome.md#routes)

### Design Flows Player view

`design.flows-player` · status **built** · evidence unverified

- **Entry points:** Flows → Player (the default view); destination `resources/flows/player`
- **Destinations:** `resources/flows/player`
- **Source:** [`FlowsView.tsx`](../../modules/design/app/compose/views/FlowsView.tsx), [`design-module.ts`](../../modules/design/flows/design-module.ts), [`navigation.ts`](../../modules/design/ui/src/navigation.ts), [`views.ts`](../../modules/design/flows/src/views.ts)
- **Selectors:** text `id: 'player'`; attr `data-player`; attr `data-player-restart`; attr `data-player-next`; attr `data-player-previous`; attr `data-player-back`; attr `data-playback`; attr `data-player-position`
- **States:** the prototype player beside the flow map; no view, or one the Flows view does not know, opens here
- **Evidence:** entry points, states and selectors derived from source (no check run): `unverified`

### Design Flows Storyboards view

`design.flows-storyboards` · status **built** · evidence unverified

- **Entry points:** Flows → Storyboards; destination `resources/flows/storyboards`
- **Destinations:** `resources/flows/storyboards`
- **Source:** [`FlowsView.tsx`](../../modules/design/app/compose/views/FlowsView.tsx), [`design-module.ts`](../../modules/design/flows/design-module.ts), [`navigation.ts`](../../modules/design/ui/src/navigation.ts), [`modes.ts`](../../modules/design/flows/src/modes.ts)
- **Selectors:** text `id: 'storyboards'`; text `title: 'Storyboards'`; text `nav: 'resources'`; name `Storyboards`; name `Links from this screen`
- **States:** every screen as a card with its capture and the links leaving it (forward, back, exit or broken, each with a drawn mark); a broken link keeps its reason; opening a card plays the flow from that screen
- **Evidence:** entry points, states and selectors derived from source (no check run): `unverified`

### Design Flows Outline view

`design.flows-outline` · status **built** · evidence unverified

- **Entry points:** Flows → Outline; destination `resources/flows/outline`
- **Destinations:** `resources/flows/outline`
- **Source:** [`FlowsView.tsx`](../../modules/design/app/compose/views/FlowsView.tsx), [`design-module.ts`](../../modules/design/flows/design-module.ts), [`navigation.ts`](../../modules/design/ui/src/navigation.ts), [`modes.ts`](../../modules/design/flows/src/modes.ts)
- **Selectors:** text `id: 'outline'`; text `title: 'Outline'`; text `nav: 'resources'`; name `Outline`; name `Links from this screen`
- **States:** the same flow as a list of steps and the links leaving each; opening a step plays the flow from that screen
- **Evidence:** entry points, states and selectors derived from source (no check run): `unverified`

### Design Flows Board view

`design.flows-board` · status **built** · evidence unverified

- **Entry points:** Flows → Board; destination `resources/flows/board`
- **Destinations:** `resources/flows/board`
- **Source:** [`FlowsView.tsx`](../../modules/design/app/compose/views/FlowsView.tsx), [`design-module.ts`](../../modules/design/flows/design-module.ts), [`navigation.ts`](../../modules/design/ui/src/navigation.ts), [`modes.ts`](../../modules/design/flows/src/modes.ts)
- **Selectors:** text `id: 'board'`; text `title: 'Board'`; text `nav: 'resources'`; attr `data-flow-board`; name `Not reachable from start`
- **States:** screens and links as one connected map; screens no link reaches from the start are listed in a "Not reachable from start" band, never dropped; opening a screen plays the flow from it
- **Evidence:** entry points, states and selectors derived from source (no check run): `unverified`
- **Missing / limits:** Free-form arrows drawn on the Canvas board need an arrangement change and are not built.

### Design Imports

`design.imports` · status **built** · evidence unverified

- **Entry points:** Design → Resources → Imports; palette Imports
- **Destinations:** `resources/imports`
- **Source:** [`ImportsView.tsx`](../../modules/design/app/compose/views/ImportsView.tsx), [`ImportsPanel.ts`](../../modules/design/imports/src/ImportsPanel.ts), [`controller.ts`](../../modules/design/imports/src/controller.ts), [`importer.ts`](../../modules/design/imports/src/importer.ts), [`imports.css`](../../modules/design/imports/src/imports.css), [`imports-pick.ts`](../../modules/design/app/compose/imports-pick.ts), [`design-module.ts`](../../modules/design/imports/design-module.ts)
- **Selectors:** class `hqd-imports`; name `Import steps` (list); text `Choose different files`; text `Import more`; text `Needs your decision`; text `Undo import`; text `Importing`; name `Resolve ${conflict.itemKey}`; class `hq-spinner`
- **States:** the rights statement is one titled card under the page title and above the steps; choose files → check → import with progress; conflicts need a decision per item before importing; importing, imported (Import more), undone and failed states; Undo import reverts the last import; status region announces progress
- **Shared components:** Button, InlineNotice
- **Evidence:** all journeys at this head (layout, keyboard, narrow, light/dark/system, native): `unverified` — existing map records the Design core journeys as unverified at the recovery head

## Review area

### Design Canvas

`design.canvas` · status **built** · evidence unverified

- **Entry points:** Design → Review → Canvas (default Review section); Projects detail → Open canvas; palette Canvas
- **Destinations:** `review/canvas`
- **Source:** [`CanvasView.tsx`](../../modules/design/app/compose/views/CanvasView.tsx), [`CanvasView.tsx`](../../modules/design/canvas/src/view/CanvasView.tsx), [`CanvasWorkspace.tsx`](../../modules/design/canvas/src/view/CanvasWorkspace.tsx), [`useCanvasDocument.ts`](../../modules/design/canvas/src/view/useCanvasDocument.ts), [`camera-motion.ts`](../../modules/design/canvas/src/view/camera-motion.ts), [`controller.ts`](../../modules/design/canvas/src/controller.ts), [`input.ts`](../../modules/design/canvas/src/input.ts), [`canvas.css`](../../modules/design/canvas/src/view/canvas.css), [`canvas-adapter.ts`](../../modules/design/app/compose/canvas-adapter.ts), [`design-module.ts`](../../modules/design/canvas/design-module.ts), [`links.ts`](../../modules/design/canvas/src/links.ts), [`board-links.ts`](../../modules/design/app/compose/board-links.ts)
- **Selectors:** attr `aria-roledescription="canvas"`; attr `role="application"`; attr `data-node-id`; attr `data-selected`; attr `data-locked`; attr `data-snap`; attr `data-gesture`; attr `data-compact`; class `hq-canvas-workspace`; class `hq-canvas-world`; class `hq-canvas-card`; text `This project can't be opened on the canvas`; text `Some sources didn't load`; text `Opening`; text `Read-only`; text `Couldn't save`; attr `data-link-id`; class `hq-canvas-link-label`
- **States:** project version thumbnails and flow frames on a pannable, zoomable world with eased camera and zoom controls; links between screens are derived from the project's saved flow and drawn between the placed frames (forward links solid and numbered, loops dashed); they are selectable, follow their frames, are never stored with the layout, and one whose end is not on the board is left out; labels hide when zoomed far out and links between the same two frames run in separate lanes; save indicator: Opening / Saving / Saved / Read-only / Couldn't save; source failure with Retry; the root announces "(read-only)" when the document cannot be edited; camera persistence is limited to the shell project's existing session slot
- **Keyboard:** Tab/Shift+Tab step focus; arrows move; Enter/Space activates (Shift toggles); Escape; Delete/Backspace removes; +/- zoom; Mod+Z undo, Mod+Shift+Z redo (Ctrl+Y off macOS), Mod+A select all
- **Shared components:** Button, Menu, SaveIndicator, StateView
- **Evidence:** all journeys at this head (layout, keyboard, narrow, light/dark/system, native): `unverified` — existing map records the Design core journeys as unverified at the recovery head
- **Missing / limits:** Free notes and free arrows on the board need an arrangement change (contract and storage) and are not built.
- **See also:** [Design core recovery](design-core.md#views-and-states), [Canvas toolbar popovers](surfaces-overlays.md#canvas-toolbar-popovers)

### Design Canvas toolbar

`design.canvas-toolbar` · status **built** · evidence unverified

- **Entry points:** Canvas → toolbar above the world
- **Source:** [`Toolbar.tsx`](../../modules/design/canvas/src/view/Toolbar.tsx), [`ToolButton.tsx`](../../modules/design/canvas/src/view/ToolButton.tsx), [`icons.tsx`](../../modules/design/canvas/src/view/icons.tsx), [`canvas.css`](../../modules/design/canvas/src/view/canvas.css)
- **Selectors:** name `Canvas tools` (toolbar); text `Undo`; text `Redo`; text `Insert`; text `View`; text `History`; text `Add item`; text `Add artboard`; text `Fit all`; text `Fit selection`; text `Zoom in`; text `Zoom out`; class `hq-canvas-tool-button`
- **States:** icon buttons with accessible names; Insert, View and History groups; popovers for Insert and View; provider-specific insert buttons are named by the provider label; disabled (read-only or nothing to undo) states keep the button visible
- **Keyboard:** toolbar buttons are tabbable; popovers close on Escape
- **Shared components:** Menu
- **Evidence:** entry points, states and selectors derived from source (no check run): `unverified`

### Design Canvas inspector

`design.canvas-inspector` · status **built** · evidence unverified

- **Entry points:** Canvas → inspector panel (document, artboard or item)
- **Source:** [`Inspector.tsx`](../../modules/design/canvas/src/view/Inspector.tsx), [`inspector.ts`](../../modules/design/canvas/src/inspector.ts), [`CanvasWorkspace.tsx`](../../modules/design/canvas/src/view/CanvasWorkspace.tsx), [`canvas.css`](../../modules/design/canvas/src/view/canvas.css), [`inspector-slot.tsx`](../../modules/design/ui/src/inspector-slot.tsx)
- **Selectors:** name `Canvas inspector`; name `Inspector` (region); name `Layer order` (group); text `Artboard`; text `Pinned revision`; text `Provenance`; text `Intrinsic size`; text `Grid size`; text `Contains`; text `Links out`; text `Open in Flows`
- **States:** three modes: Canvas (items, artboards), Artboard (viewport, scale, bounds, contains) and item (kind, provider, entity, pinned revision, provenance); one inspector: inside the Design chrome it is the chrome's inspector column (Selection) and the chrome's own facts fold away while something is selected; on its own it is a panel beside the board; a selected link shows its kind, step, flow, both ends and Open in Flows; a selected item lists its Links out and Links in; layer order controls for the selection
- **Shared components:** —
- **Evidence:** entry points, states and selectors derived from source (no check run): `unverified`

### Design Compare

`design.compare` · status **built** · evidence unverified

- **Entry points:** Design → Review → Compare; Projects detail → Compare; palette Compare
- **Destinations:** `review/compare`, `review/compare/<view>`
- **Source:** [`CompareView.tsx`](../../modules/design/app/compose/views/CompareView.tsx), [`CompareWorkspace.tsx`](../../modules/design/compare/src/view/CompareWorkspace.tsx), [`ComparePanel.tsx`](../../modules/design/compare/src/view/ComparePanel.tsx), [`SwipeStage.tsx`](../../modules/design/compare/src/view/SwipeStage.tsx), [`parts.tsx`](../../modules/design/compare/src/view/parts.tsx), [`controller.ts`](../../modules/design/compare/src/controller.ts), [`compare.css`](../../modules/design/compare/src/view/compare.css), [`design-module.ts`](../../modules/design/compare/design-module.ts), [`modes.tsx`](../../modules/design/compare/src/view/modes.tsx)
- **Selectors:** name `Comparison` (group); name `Comparison mode` (group); text `Side by side`; text `Swipe`; text `Add panel`; text `Match viewports`; name `Swipe divider between baseline and candidate` (slider); attr `data-panel-id`; attr `data-role`; attr `data-preview-status`; attr `data-source-kind`; attr `data-evidence`; text `Nothing to compare yet`; text `Labelled fake previews`; text `Couldn’t save`; text `Before / after`; text `Matrix`; attr `data-mode-fallback`
- **States:** up to MAX_PANELS exact-version panels with independent widths (keyboard-operable separators), synced scroll by ratio, device/viewport presets and Match viewports; four layouts behind a visible switcher: Side by side, Before / after, Swipe and Matrix; the route (`review/compare/<strip|before-after|swipe|matrix>`) decides the layout, and one that cannot be shown says why and shows the strip instead; no layout fades, blends or filters a capture; empty ("Nothing to compare yet" / "Add versions in Projects to compare them.") with Open Projects; save feedback Unsaved changes / Saving… / Saved / Couldn’t save; synthetic previews are labelled; annotation tools can attach to compare panels
- **Keyboard:** panel separators: Arrow ±16 px, Shift ±64 px; Swipe divider is a slider (arrow keys)
- **Shared components:** Button, Menu, SaveIndicator, Splitter
- **Evidence:** all journeys at this head (layout, keyboard, narrow, light/dark/system, native): `unverified` — existing map records the Design core journeys as unverified at the recovery head
- **Missing / limits:** Onion-skin and difference overlays are not built; if added they must be labelled as derived images, not captures.

### Design Compare Strip view

`design.compare-strip` · status **built** · evidence unverified

- **Entry points:** Compare → Side by side; destination `review/compare/strip` (also what any unknown view opens)
- **Destinations:** `review/compare/strip`
- **Source:** [`CompareView.tsx`](../../modules/design/app/compose/views/CompareView.tsx), [`CompareWorkspace.tsx`](../../modules/design/compare/src/view/CompareWorkspace.tsx), [`design-module.ts`](../../modules/design/compare/design-module.ts)
- **Selectors:** text `id: 'strip'`; text `Side by side`; attr `data-panel-id`
- **States:** the side-by-side panel strip, the default layout
- **Evidence:** entry points, states and selectors derived from source (no check run): `unverified`

### Design Compare Before / after view

`design.compare-before-after` · status **built** · evidence unverified

- **Entry points:** Compare → Before / after; destination `review/compare/before-after`
- **Destinations:** `review/compare/before-after`
- **Source:** [`CompareView.tsx`](../../modules/design/app/compose/views/CompareView.tsx), [`CompareWorkspace.tsx`](../../modules/design/compare/src/view/CompareWorkspace.tsx), [`design-module.ts`](../../modules/design/compare/design-module.ts), [`modes.tsx`](../../modules/design/compare/src/view/modes.tsx)
- **Selectors:** text `id: 'before-after'`; text `title: 'Before / after'`; attr `data-before-after`; name `Which side to show` (group)
- **States:** the baseline or the candidate, one at a time, swapped with a Before / After control and never blended; needs exactly one baseline and one candidate, otherwise the strip is shown with the reason
- **Evidence:** entry points, states and selectors derived from source (no check run): `unverified`

### Design Compare Swipe stage view

`design.compare-swipe` · status **built** · evidence unverified

- **Entry points:** Compare → Swipe; destination `review/compare/swipe`
- **Destinations:** `review/compare/swipe`
- **Source:** [`CompareView.tsx`](../../modules/design/app/compose/views/CompareView.tsx), [`CompareWorkspace.tsx`](../../modules/design/compare/src/view/CompareWorkspace.tsx), [`design-module.ts`](../../modules/design/compare/design-module.ts), [`SwipeStage.tsx`](../../modules/design/compare/src/view/SwipeStage.tsx), [`swipe.ts`](../../modules/design/compare/src/view/swipe.ts)
- **Selectors:** text `id: 'swipe'`; text `Swipe`; name `Swipe divider between baseline and candidate` (slider); attr `data-layer`; text `These two use different viewports`
- **States:** Swipe stage between a baseline and a candidate with a keyboard-operable divider; warns when viewports differ and offers Match viewports; unavailable with a reason unless exactly a baseline and a candidate are present
- **Keyboard:** divider slider: arrow keys change the split
- **Evidence:** entry points, states and selectors derived from source (no check run): `unverified`

### Design Compare Matrix view

`design.compare-matrix` · status **built** · evidence unverified

- **Entry points:** Compare → Matrix; destination `review/compare/matrix`
- **Destinations:** `review/compare/matrix`
- **Source:** [`CompareView.tsx`](../../modules/design/app/compose/views/CompareView.tsx), [`CompareWorkspace.tsx`](../../modules/design/compare/src/view/CompareWorkspace.tsx), [`design-module.ts`](../../modules/design/compare/design-module.ts), [`modes.tsx`](../../modules/design/compare/src/view/modes.tsx)
- **Selectors:** text `id: 'matrix'`; text `title: 'Matrix'`; attr `data-matrix`; class `cmp-matrix-cell`; text `In the comparison`
- **States:** each view with its versions as a grid; versions in the comparison are marked "In the comparison", one without a capture says so; choosing a cell adds or removes it, and the last panel stays with its reason; draws no captures
- **Evidence:** entry points, states and selectors derived from source (no check run): `unverified`

### Design Annotations

`design.annotations` · status **built** · evidence unverified

- **Entry points:** Design → Review → Annotations; palette Annotations
- **Destinations:** `review/annotations`
- **Source:** [`AnnotationsView.tsx`](../../modules/design/app/compose/views/AnnotationsView.tsx), [`AnnotationsPanel.tsx`](../../modules/design/annotations/src/ui/AnnotationsPanel.tsx), [`AnnotationToolbar.tsx`](../../modules/design/annotations/src/ui/AnnotationToolbar.tsx), [`AnnotationOverlay.tsx`](../../modules/design/annotations/src/ui/AnnotationOverlay.tsx), [`controller.ts`](../../modules/design/annotations/src/controller.ts), [`export.ts`](../../modules/design/annotations/src/export.ts), [`annotation-session.ts`](../../modules/design/app/compose/annotation-session.ts), [`design-module.ts`](../../modules/design/annotations/design-module.ts)
- **Selectors:** name `Annotation version` (combobox); name `Annotations` (region); name `Annotation tools` (toolbar); name `Annotations overlay` (img); attr `data-tool`; attr `data-letter`; attr `` aria-label={`Select annotation ${annotation.letter} ``; attr `` aria-label={`Note for ${letter} ``; text `Pick element`; text `Cite text`; text `Eraser`; text `No saved project version is available to annotate`
- **States:** version choices come from the existing annotation session; each controller and capture stays pinned to the exact version; tools: Pick element, Cite text, Ink, Box, Arrow, Label, Eraser (Pick/Cite need a live preview agent and say so when unavailable); stable reference letters, per-annotation Revisit toggle and filter, undo/redo, Copy export (plain text); no saved version: "No saved project version is available to annotate"; static capture mode does not acquire Pick/Cite capabilities; no saved version with a capture: says what Annotations needs and offers Open Projects; an empty list says how to add the first annotation
- **Keyboard:** tool shortcuts P, C, I, B, A, L, E; Mod+Z / Mod+Shift+Z
- **Shared components:** Button, InlineNotice
- **Evidence:** all journeys at this head (layout, keyboard, narrow, light/dark/system, native): `unverified` — existing map records the Design core journeys as unverified at the recovery head
- **See also:** [Design core recovery](design-core.md#views-and-states)

### Design Compare annotation slot

`design.annotation-slot` · status **built** · evidence unverified

- **Entry points:** Compare → annotation tool slot beside the panels
- **Source:** [`AnnotationSlot.tsx`](../../modules/design/app/compose/views/AnnotationSlot.tsx), [`CompareView.tsx`](../../modules/design/app/compose/views/CompareView.tsx), [`AnnotationToolbar.tsx`](../../modules/design/annotations/src/ui/AnnotationToolbar.tsx)
- **Selectors:** name `Annotation tool for compare panels` (group); attr `role="alert"`; attr `role="note"`
- **States:** annotation tools for compare panels; tools step aside with a reason in Swipe mode; unavailable without a live preview agent
- **Shared components:** Button
- **Evidence:** entry points, states and selectors derived from source (no check run): `unverified`

### Design Taste

`design.taste` · status **built** · evidence unverified

- **Entry points:** Design → Review → Taste; palette Taste; toast "Open Taste" after queuing a reference, component or flow
- **Destinations:** `review/taste`
- **Source:** [`TasteSourcesView.tsx`](../../modules/design/app/compose/views/TasteSourcesView.tsx), [`TasteView.tsx`](../../modules/design/app/compose/views/TasteView.tsx), [`TastePanel.tsx`](../../modules/design/taste/src/ui/TastePanel.tsx), [`view-model.ts`](../../modules/design/taste/src/ui/view-model.ts), [`taste.css`](../../modules/design/taste/src/ui/taste.css), [`taste-handoff.ts`](../../modules/design/app/compose/sources/taste-handoff.ts), [`handoff.ts`](../../modules/design/app/compose/sources/handoff.ts), [`design-module.ts`](../../modules/design/taste/design-module.ts)
- **Selectors:** name `Taste profile`; name `General taste` (radiogroup); text `Liking`; text `Description`; text `Notes`; text `Couldn't refresh taste`; attr `data-state`; attr `data-outcome`; attr `data-limited`; attr `data-checked`
- **States:** taste profile with Liking, Description and Notes; rating rows saved per item; refresh failure ("Couldn't refresh taste") keeps earlier data; queue handoff from References, Components and Flows feeds the quick-rate deck; ratings are stored locally; nothing is sent; no saved version: says a rating is about one saved version and offers Open Projects; with versions, asks for one to be chosen
- **Shared components:** Button, InlineNotice
- **Evidence:** all journeys at this head (layout, keyboard, narrow, light/dark/system, native): `unverified` — existing map records the Design core journeys as unverified at the recovery head

### Design Taste quick-rate deck

`design.taste-deck` · status **built** · evidence unverified

- **Entry points:** Taste → "Waiting to rate" deck
- **Source:** [`QuickRateDeck.tsx`](../../modules/design/taste/src/ui/QuickRateDeck.tsx), [`DeckCard.tsx`](../../modules/design/taste/src/ui/DeckCard.tsx), [`RatingRow.tsx`](../../modules/design/taste/src/ui/RatingRow.tsx), [`deck-model.ts`](../../modules/design/taste/src/ui/deck-model.ts), [`deck.css`](../../modules/design/taste/src/ui/deck.css)
- **Selectors:** text `Waiting to rate`; name `Skip` (button); name `Exact rating, 1 to 5` (group); name `Keyboard shortcuts`; name `Just rated`; attr `data-armed`; attr `data-position`; attr `data-value`; text `Rating not confirmed`; text `Not saved`
- **States:** a deck of queued items with quick ratings, exact 1–5 rating and Skip; the last rated card can be undone; save states: saving, saved, rating not confirmed (unknown) and failed with a message; keyboard focus stays in the deck after the focused card is removed
- **Keyboard:** rating keys per `choiceForKey`; shortcuts listed in the "Keyboard shortcuts" group
- **Shared components:** Button
- **Evidence:** entry points, states and selectors derived from source (no check run): `unverified`

## Requests area

### Design Requests

`design.requests` · status **built** · evidence unverified

- **Entry points:** Design → Requests (default Requests section); palette Requests
- **Destinations:** `requests`, `requests/requests`
- **Source:** [`View.tsx`](../../modules/design/app/sections/requests/View.tsx), [`Workbench.tsx`](../../modules/design/app/sections/requests/Workbench.tsx), [`RequestsView.tsx`](../../modules/design/requests/ui/RequestsView.tsx), [`RequestList.tsx`](../../modules/design/requests/ui/RequestList.tsx), [`RequestStepper.tsx`](../../modules/design/requests/ui/RequestStepper.tsx), [`requests.css`](../../modules/design/requests/ui/requests.css), [`request-page.css`](../../modules/design/app/sections/requests/request-page.css), [`design-module.ts`](../../modules/design/requests/design-module.ts)
- **Selectors:** name `Requests` (region); name `Requests and returned work`; name `Request progress` (list); text `Requests unavailable`; text `No requests yet`; text `No frozen requests yet`; text `On this device`; text `Recovered after a restart`; text `Outcome unknown`; text `Opened read-only`; text `Draft not saved`; attr `data-status`; attr `data-position`
- **States:** request rail, source-version picker with unavailable reasons, and a draft → clarify → freeze → review stepper; tabs: requests and returned work; example-only simulation is labelled; unavailable without a workspace; recovered-after-restart, outcome-unknown, opened-read-only and draft-not-saved notices
- **Keyboard:** tabs and list rows per shared Tabs and native buttons
- **Shared components:** Tabs, Button, InlineNotice, StateView
- **Evidence:** all journeys at this head (layout, keyboard, narrow, light/dark/system, native): `unverified` — existing map records the Design core journeys as unverified at the recovery head
- **See also:** [Design core recovery](design-core.md#views-and-states)

### Design request draft and freeze

`design.request-draft` · status **built** · evidence unverified

- **Entry points:** Requests → New request
- **Source:** [`NewRequest.tsx`](../../modules/design/app/sections/requests/NewRequest.tsx), [`SourceVersionPicker.tsx`](../../modules/design/requests/ui/SourceVersionPicker.tsx), [`DraftEditor.tsx`](../../modules/design/requests/ui/DraftEditor.tsx), [`GuardedButton.tsx`](../../modules/design/requests/ui/GuardedButton.tsx), [`model.ts`](../../modules/design/requests/ui/model.ts), [`requests.css`](../../modules/design/requests/ui/requests.css)
- **Selectors:** text `New request`; text `Sources`; text `Destination`; text `Clarify`; text `Attachments`; text `Annotations`; text `Ask a clarifying question`; name `Why freezing is unavailable`; name `New clarifying question` (textbox); text `No version can start a request yet`; text `This project has no versions yet`; name `Source version` (radiogroup); text `Loading versions…`; text `No source revision yet`; text `Couldn't read this project's versions`; attr `data-privacy`; attr `data-resolved`
- **States:** pick a saved exact version, add references and annotations as sources, choose a destination, ask clarifying questions, then freeze; Freeze is unavailable with a reason until the draft is complete; privacy markers on attachments; source-version picker: a radio group of saved versions grouped by view; a version without a source revision stays listed with its reason and cannot be chosen (`aria-disabled`, still focusable); no versions: "This project has no versions yet" with Open Projects; none usable: "No version can start a request yet"; versions unreadable: error with Try again
- **Shared components:** Button
- **Evidence:** entry points, states and selectors derived from source (no check run): `unverified`

### Design returned candidate review

`design.request-review` · status **built** · evidence unverified

- **Entry points:** Requests → Returned → open a return
- **Source:** [`ReviewScreen.tsx`](../../modules/design/requests/ui/ReviewScreen.tsx), [`GuardedButton.tsx`](../../modules/design/requests/ui/GuardedButton.tsx), [`model.ts`](../../modules/design/requests/ui/model.ts), [`requests.css`](../../modules/design/requests/ui/requests.css)
- **Selectors:** text `Review returned candidate`; text `Returned candidate`; text `This return can't be reviewed here`; name `Provenance`; name `Returned artifacts` (list); text `Decision note`; text `Decision history`; text `Confirm`; text `Dispute`; text `Accept`; text `Revise`; text `Defer`; text `Reject`; class `hqr-claims`; attr `data-level`
- **States:** provenance facts, then (when a before/after pair exists) a Compare slot labelled "Before (...) and after (...)"; with no comparable version, the artifacts are listed as returned; claims grouped by reported level, each judged with Confirm or Dispute checkboxes; owner-reported and simulated returns carry a notice; a decision note and Accept, Revise, Defer and Reject; decisions are appended to the request history and Reject starts no draft and no work; a return that cannot be reviewed shows an error notice instead
- **Shared components:** InlineNotice, Button
- **Evidence:** entry points, states and selectors derived from source (no check run): `unverified`
- **Note:** A before/after comparison is rendered only through a Compare slot supplied by the host; this card does not claim the slot is wired in the packaged app.

### Design Returned work

`design.returned` · status **built** · evidence unverified

- **Entry points:** Requests → Returned tab
- **Source:** [`ReturnedTab.tsx`](../../modules/design/app/sections/requests/ReturnedTab.tsx), [`ReturnChips.tsx`](../../modules/design/app/sections/requests/ReturnChips.tsx), [`ReturnsInbox.tsx`](../../modules/design/requests/ui/ReturnsInbox.tsx), [`ReturnedRow.tsx`](../../modules/design/requests/ui/ReturnedRow.tsx), [`ManualReturn.tsx`](../../modules/design/requests/ui/ManualReturn.tsx), [`requests.css`](../../modules/design/requests/ui/requests.css)
- **Selectors:** text `Returned work`; name `Return provenance` (list); text `Simulated`; text `Owner-reported`; text `Natively verified`; text `Agent-reported`
- **States:** returned work grouped by request with a provenance chip per return (Simulated, Owner-reported, Natively verified, Agent-reported); manual return entry for owner-reported results; nothing is verified by being returned
- **Shared components:** StatusChip, Button
- **Evidence:** entry points, states and selectors derived from source (no check run): `unverified`

### Design frozen packets and send

`design.request-packets` · status **built** · evidence unverified

- **Entry points:** Requests → Frozen packets (after freezing)
- **Source:** [`PacketHistory.tsx`](../../modules/design/requests/ui/PacketHistory.tsx), [`GuardedButton.tsx`](../../modules/design/requests/ui/GuardedButton.tsx), [`handoff.ts`](../../modules/design/requests/src/handoff.ts), [`confirmation.ts`](../../modules/design/connector/src/confirmation.ts), [`requests.css`](../../modules/design/requests/ui/requests.css)
- **Selectors:** text `Frozen packets`; name `Confirm send` (button); name `Why sending is unavailable`; text `Handed to the connector`; text `Delivery is unknown`; attr `data-head`; attr `data-handoff`
- **States:** packet cards with the frozen content digest and handoff state; sending requires an explicit confirmation; unavailable with a reason when the connector is not connected; unknown delivery is shown as unknown and resolved by reading, never by resending
- **Shared components:** Button, InlineNotice
- **Evidence:** entry points, states and selectors derived from source (no check run): `unverified`

## Runs area

### Design Runs

`design.runs` · status **built** · evidence unverified

- **Entry points:** Design → Runs (default Runs section); palette Runs
- **Destinations:** `runs`, `runs/connector`
- **Source:** [`View.tsx`](../../modules/design/app/sections/runs/View.tsx), [`RunsView.tsx`](../../modules/design/requests/ui/RunsView.tsx), [`pipeline.ts`](../../modules/design/app/sections/runs/pipeline.ts), [`verify-packet.ts`](../../modules/design/app/sections/runs/verify-packet.ts), [`ConnectorPanel.ts`](../../modules/design/connector/src/ConnectorPanel.ts), [`view-model.ts`](../../modules/design/connector/src/view-model.ts), [`connector.css`](../../modules/design/connector/src/connector.css), [`design-module.ts`](../../modules/design/connector/design-module.ts)
- **Selectors:** name `Runs` (region); class `hq-connector`; name `Resolve unknown` (region); text `No frozen requests`; name `Frozen packets` (list); text `No frozen packets yet.`; text `Refresh status`; text `Back to request`; text `Host, model and digest`; text `Different host or model`; text `Delivery is unknown`; attr `role="note"`
- **States:** runs of frozen requests with evidence feed, lifecycle and outbox state; connected sends keep their confirmation; packet list (`RunsView`): one card per frozen packet with destination, last-reported time, a progress timeline, a freshness badge (Stale), and a collapsed host/model/digest block that flags pinned-versus-reported variance ("Different host or model"); Refresh status reads the connector (a note says when readback is not connected); Back to request returns to Requests; unknown delivery is resolved by reading (Resolve unknown), never by resending; a packet whose delivery is unknown says it cannot be sent again; no frozen requests yet: "No frozen requests"; example-only simulation is labelled
- **Shared components:** Button, InlineNotice, StateView
- **Evidence:** all journeys at this head (layout, keyboard, narrow, light/dark/system, native): `unverified` — existing map records the Design core journeys as unverified at the recovery head
- **Note:** The section id is `connector` but its title is "Runs" (nav area `runs`).

## Interactive preview

### Design live preview workbench

`design.interactive-workbench` · status **built** · evidence unverified, verified

- **Entry points:** Projects → Interactive project (after the project content); Flows → "Open live" on a screen; palette: preview navigation from a flow
- **Source:** [`InteractivePanel.tsx`](../../modules/design/app/compose/views/InteractivePanel.tsx), [`interactive-workbench.css`](../../modules/design/app/compose/views/interactive-workbench.css), [`interactive-workspace.ts`](../../modules/design/app/compose/interactive-workspace.ts), [`preview-frame.ts`](../../modules/design/app/compose/preview-frame.ts), [`preview-navigation.ts`](../../modules/design/app/compose/preview-navigation.ts), [`runtime-ports.ts`](../../modules/design/app/compose/runtime-ports.ts), [`interactive-runtime.ts`](../../apps/desktop/src/interactive-runtime.ts)
- **Selectors:** name `Live preview workbench` (region); name `Preview navigation and tools` (form); name `Preview route` (textbox); name `Preview viewport`; name `Annotation mode` (group); name `Review` (complementary); name `Host live preview surface`; attr `aria-label="Resume preview"`; name `Interactive project` (region); name `Interactive source project` (combobox); name `Captured flow` (region); name `Change proposal` (textbox); name `Comment for next mark` (textbox); text `Interactive project`; text `Describe the change you want`; text `Not interactive`; text `Crashed`; attr `data-hq-overlay`; key `hq.design.last-explicit-preview.v1`
- **States:** closed: title, source/viewport/Open row, Resume and holds; open: browser bar (Back, route form, Go, viewport/scale chip, Browse/Pick/Cite mode, Capture), one-line context, stage frame, review column; Review: Capture (Add screen to flow), Annotations (Save annotations, Check anchors), Proposal (Save unsent proposal, Open Requests), captured flow, Source identity; Review sits beside at ≥ 1180 px or when the stage limits the page, else below; states: not interactive, crashed, source not fresh, holds; the native preview view is hidden while any DOM overlay is open
- **Keyboard:** form controls and mode buttons are native; Escape closes overlays
- **Shared components:** Button, InlineNotice
- **Evidence:** native acceptance of candidate e9d98e6 on the staged packaged app (Electron 44.9.0, 1x display), against a real loopback gallery site and phone prototype: native bounds within 1 DIP of the DOM frame at five panel widths and two window heights, in-site link navigation, phone centring, HQ zoom 125%, scroll-to-pause and Show preview, Settings hiding and restoring one session, 200% text, keyboard order and aria-pressed: `verified` (historical) — Pick at a scaled (92%) frame failed twice in that run, and it found defects that were corrected in source afterwards and are unverified natively until rerun; it did not verify Capture, Pick or Cite at scaled frames; later UNPACKAGED builder qualification run on the repaired source, on the real site and a synthetic image-heavy page: Capture, Pick and Cite at 92%, 68% and 100% frames with repeated captures byte-identical, stable Pick context row, Show preview returning focus, review beside the frame at panel width 1006 and stacked at 760, a closed phone preview resuming at its frame: `verified` (historical) — unpackaged build and not the native acceptance run; the packaged app and a high-density display were not part of it; project-to-preview navigation, card-to-preview, domain return and restart: `unverified`
- **See also:** [Live preview workbench (existing map)](design-chrome-interactive.md#live-preview-workbench), [Native preview overlay fence](surfaces-overlays.md#native-preview-overlay-fence)
