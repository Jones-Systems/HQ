# HQ UI map › Design

The desktop [shell](navigation.md) hosts Design navigation. Projects, Canvas, Flows, Compare and Feedback are primary. Inspiration groups References, Taste and Components. Project tools contains Discovery, Imports, Requests and Runs. Feedback uses section id `annotations` and Runs uses `connector`.

The cards below follow the registry areas Projects, Resources, Review, Requests and Runs. [Route resolution](design-chrome.md#routes) covers fixed views in Compare, Flows and Components plus saved flow and component item destinations. Opening a section, resolving a link and selecting a particular item are separate steps.

Each card is a surface. Fields: **Entry points** (how a user or another surface reaches it), **Destinations** (module-local route strings it accepts), **Source** (owning files), **Selectors** (stable handles: `name` = accessible name, `attr` = attribute, `class` = CSS class, `text` = visible text or title, `route`, `key` = storage key), **States**, **Keyboard**, **Shared components**, **Evidence** and, where they apply, **Missing / limits**. The same data, in machine-readable form, is in [`registry.json`](registry.json); the drift check in `apps/desktop/src/ui-map/ui-map.test.ts` keeps both honest. Evidence states are `unverified`, `verified`, `blocked` and `inconclusive`; a `verified` entry marked *(historical)* was observed on an earlier candidate and does not qualify the current source. Nothing in these cards was upgraded by running a check.

Jump to [Projects and folders](#projects-area), [live preview and capture](#interactive-preview), [References](#design-references-library), [Components](#design-components), [Flows](#design-flows), [Canvas](#design-canvas), [Compare](#design-compare), [Feedback](#design-annotations) or [Requests](#requests-area).

Detailed notes include [chrome](design-chrome.md), [interactive controls](design-chrome-interactive.md), [core journeys](design-core.md), [the library](references.md) and [reference graph](reference-graph.md).

## Design chrome and registry

### Design domain frame

`design.frame` · status **built** · evidence unverified, verified

- **Entry points:** Shell → Design (Ctrl/⌘+1) · Go to → Design or section · Restored destination, Back or item reference
- **Destinations:** `projects`, `resources/references`, `review/canvas`, `requests`, `runs/connector`, `<nav>/<section>[/<view>]`
- **Source:** [`domain.tsx`](../../modules/design/ui/src/domain.tsx), [`domain-core.ts`](../../modules/design/ui/src/domain-core.ts), [`DesignChrome.tsx`](../../modules/design/ui/src/view/DesignChrome.tsx), [`session.ts`](../../modules/design/ui/src/session.ts), [`theme.ts`](../../modules/design/ui/src/theme.ts), [`registry-glob.ts`](../../modules/design/ui/src/registry-glob.ts), [`nav-source.ts`](../../modules/design/ui/src/nav-source.ts), [`design-ui.css`](../../modules/design/ui/src/view/design-ui.css), [`index.ts`](../../modules/design/ui/index.ts), [`modules.tsx`](../../apps/desktop/src/modules.tsx), [`index.ts`](../../modules/design/app/index.ts), [`host-navigation.ts`](../../modules/design/ui/src/host-navigation.ts), [`PresentationShell.tsx`](../../apps/desktop/src/PresentationShell.tsx), [`primary.ts`](../../apps/desktop/src/navigation/primary.ts), [`TopBar.tsx`](../../apps/desktop/src/shell/TopBar.tsx)
- **Selectors:** attr `data-hqd-chrome`; attr `data-hqd-hosted`; attr `data-appearance`; class `hqd-chrome`; class `hqd-body`; class `hqd-workspace`; class `hqd-placeholder`; name `Design` (navigation); key `hq.design.ui-session/`; attr `data-hqd-host-palette`; text `Open Feedback`
- **States:** Desktop supplies the project-first navigation source, shared rail, header slot and command registry. Design renders its workspace and optional inspector inside the shell. Explicit area, section and view choices update per-project memory. Back and reference navigation can display another destination without changing those choices. Chrome preferences use hq.design.ui-session/v1. Unusable state is held with a Start fresh action. An empty area shows the missing-sections message. Standalone chrome and its own command palette remain available to hosts without these integrations. Shell appearance follows through to chrome while images retain their colors
- **Keyboard:** Alt+1…5 selects an area. F6 / Shift+F6 cycles available regions · Ctrl/⌘+K opens the shared palette. Mod+\ controls shell navigation and Mod+Shift+\ the Design inspector
- **Shared components:** Button, Dialog, InlineNotice, StateView
- **Evidence:** narrow chrome keyboard widths and rail/shell widths (synthetic built fallback): `verified` (historical) — 2026-10-21 repair; predates the live preview workbench layout; all journeys at this head (layout, keyboard, narrow, light/dark/system, native): `unverified` — existing map records the Design core journeys as unverified at the recovery head
- **See also:** [Design sub-routes, section payload and hosted chrome](design-chrome.md), [Design chrome and Interactive controls](design-chrome-interactive.md), [Design core recovery](design-core.md)

### Design area bar

`design.subnav` · status **built** · evidence unverified

- **Entry points:** Desktop → Design rail and header · Alt+1…5 · Area bar only in standalone chrome
- **Destinations:** `projects`, `resources`, `review`, `requests`, `runs`
- **Source:** [`DesignChrome.tsx`](../../modules/design/ui/src/view/DesignChrome.tsx), [`navigation.ts`](../../modules/design/ui/src/navigation.ts), [`contract.ts`](../../modules/design/ui/contract.ts), [`focus.ts`](../../modules/design/ui/src/focus.ts), [`design-ui.css`](../../modules/design/ui/src/view/design-ui.css), [`primary.ts`](../../apps/desktop/src/navigation/primary.ts), [`TopBar.tsx`](../../apps/desktop/src/shell/TopBar.tsx), [`host-navigation.ts`](../../modules/design/ui/src/host-navigation.ts)
- **Selectors:** name `Design` (navigation); class `hqd-bar`; class `hqd-subnav`; class `hqd-nav-item`; attr `aria-keyshortcuts`; attr `data-hqd-stop`; class `hqd-palette-button`; text `Commands`; name `Breadcrumb` (navigation); class `hqd-crumb`
- **States:** Desktop promotes Projects, Canvas, Flows, Compare and Feedback (annotations). Inspiration and Project tools group the remaining sections. The header slot receives the section and optional view breadcrumb plus Inspector. A hosted frame without that slot uses its own page head. Only standalone mode draws the five area buttons, current page and Sidebar toggle. Commands appears when the host does not supply a palette
- **Keyboard:** Alt+1…5 uses Projects, Resources, Review, Requests, Runs order · Standalone area buttons use roving Left/Right
- **Shared components:** —
- **Evidence:** entry points, states and selectors derived from source (no check run): `unverified`
- **Note:** Area ids are module-local: `projects`, `resources`, `review`, `requests`, `runs`; labels live in `NAV_LABELS` (`navigation.ts`).

### Design section sidebar

`design.sidebar` · status **built** · evidence unverified

- **Entry points:** Standalone Design chrome → left column without a module navigation host
- **Source:** [`DesignChrome.tsx`](../../modules/design/ui/src/view/DesignChrome.tsx), [`navigation.ts`](../../modules/design/ui/src/navigation.ts), [`registry.ts`](../../modules/design/ui/src/registry.ts), [`panels.ts`](../../modules/design/ui/src/panels.ts), [`design-ui.css`](../../modules/design/ui/src/view/design-ui.css)
- **Selectors:** class `hqd-sidebar`; class `hqd-section-list`; class `hqd-section-item`; class `hqd-heading`; class `hqd-empty`; attr `` aria-label={`${NAV_LABELS[location.nav]} sections`} ``; text `No ${NAV_LABELS[location.nav]} sections are installed yet.`
- **States:** Desktop uses the shell rail. The local sidebar and its separator are absent there. Standalone sections follow registry order with the current page marked. The width fits available space and the toggle explains a narrow window
- **Keyboard:** Standalone only · Up/Down roves sections and Mod+\ toggles the sidebar
- **Shared components:** —
- **Evidence:** entry points, states and selectors derived from source (no check run): `unverified`

### Design inspector

`design.inspector` · status **built** · evidence unverified

- **Entry points:** Desktop Design header → Inspector · Standalone bar → Inspector · Mod+Shift+\
- **Source:** [`DesignChrome.tsx`](../../modules/design/ui/src/view/DesignChrome.tsx), [`focus.ts`](../../modules/design/ui/src/focus.ts), [`session.ts`](../../modules/design/ui/src/session.ts), [`design-ui.css`](../../modules/design/ui/src/view/design-ui.css), [`inspector-slot.tsx`](../../modules/design/ui/src/inspector-slot.tsx), [`index.ts`](../../modules/design/app/index.ts), [`panels.ts`](../../modules/design/ui/src/panels.ts)
- **Selectors:** name `Inspector` (complementary); class `hqd-inspector`; class `hqd-facts`; class `hqd-shortcuts`; class `hqd-diagnostics`; text `Sections not loaded`; text `Start fresh`; text `Keyboard`; text `Chrome state`; text `Saved locally`; class `hqd-inspector-facts`; text `About this workspace`; class `hqd-inspector-slot`
- **States:** New desktop sessions start with the inspector closed. Stored layout and available width determine visibility. A section can claim the slot for its selection. About this workspace folds while claimed and otherwise shows location, appearance and chrome storage state. Sections not loaded lists registry errors. Keyboard lists shortcuts. Start fresh recovers held chrome state
- **Keyboard:** Mod+Shift+\ toggles the column. F6 reaches it while visible
- **Shared components:** —
- **Evidence:** entry points, states and selectors derived from source (no check run): `unverified`

### Design resizable panels

`design.panels` · status **built** · evidence unverified

- **Entry points:** Design workspace edge → Inspector · Standalone sidebar edge · Section-owned secondary panels
- **Source:** [`DesignChrome.tsx`](../../modules/design/ui/src/view/DesignChrome.tsx), [`secondary-panels.tsx`](../../modules/design/ui/src/secondary-panels.tsx), [`panels.ts`](../../modules/design/ui/src/panels.ts), [`Splitter.tsx`](../../packages/hq-ui/src/components/Splitter.tsx), [`design-ui.css`](../../modules/design/ui/src/view/design-ui.css), [`detail.ts`](../../modules/design/projects/src/views/detail.ts)
- **Selectors:** class `hqd-splitter`; name `Resize ${panel}` (separator); attr `data-secondary-panel`; attr `data-secondary-bar`; attr `data-collapsed`; text `Drag to resize ${panel}; click a closed edge or press Enter to restore`; key `hq.design.secondary.`; attr `aria-label={action}`
- **States:** Chrome separators clamp to available width. A squeezed panel explains why it cannot open. A closed edge can restore its panel. SecondaryPanel remembers width and collapse state under hq.design.secondary.<id>.v1. Project information has its own separator and key handling in project detail
- **Keyboard:** Chrome splitter · arrows ±16 px, Shift+arrows ±64 px, Home/End, Enter restores a closed edge
- **Shared components:** Splitter
- **Evidence:** entry points, states and selectors derived from source (no check run): `unverified`
- **See also:** [Shared panels](panels.md), [Shared splitter](surfaces-shell.md#shared-splitter)

### Design section host and error boundary

`design.section-host` · status **built** · evidence unverified

- **Entry points:** Registered Design section → `SectionOutlet` → section view · Composition → `SectionFrame` and, for views that opt in, `withSectionErrorBoundary`
- **Source:** [`SectionOutlet.tsx`](../../modules/design/ui/src/view/SectionOutlet.tsx), [`SectionFrame.tsx`](../../modules/design/app/compose/views/SectionFrame.tsx), [`SectionErrorBoundary.tsx`](../../modules/design/app/compose/views/SectionErrorBoundary.tsx), [`ProjectScope.tsx`](../../modules/design/app/compose/views/ProjectScope.tsx), [`workspace-context.tsx`](../../modules/design/app/compose/workspace-context.tsx), [`section-payload.ts`](../../modules/design/ui/src/section-payload.ts), [`DiscoveryView.tsx`](../../modules/design/app/compose/views/DiscoveryView.tsx), [`ImportsView.tsx`](../../modules/design/app/compose/views/ImportsView.tsx), [`closure-views.tsx`](../../modules/design/app/compose/closure-views.tsx), [`Opening.tsx`](../../modules/design/ui/src/view/Opening.tsx)
- **Selectors:** attr `data-compose-lane`, class `hqd-compose-frame`, class `hqd-compose-provenance`, class `hqd-about-data`, text `This section could not be shown`, attr `` aria-label={`Change project (${project.name} ``, attr `data-hqd-sample`, text `Leave sample`, class `hqd-section-loading`, class `hqd-section-failed`, text `Try again`, text `About data`, class `hqd-data-details`, class `hqd-data-trigger`
- **States:** The outlet shows loading feedback. Try again clears the failed lazy view and reloads the section. A subview change alone preserves the mount. The additional workspace boundary retries the active project and resets after a render failure. Discovery and Imports rely on the outlet boundary. Hosted About data opens a header popover with provenance and limits. Standalone sections use inline details. Scope, Example, Cached, Sample workspace or Synthetic badges stay in the section. The sample adds a session-only notice and Leave sample. A new project or section immediately replaces the old one with a neutral loading view. Only that destination can take focus when its reads finish. A repeat visit can skip the first loading frame once that same view has appeared in this project. An outstanding read may still show its loading state. No previous markup or data is reused by the loading boundary
- **Shared components:** ErrorBoundary, Skeleton, InlineNotice, StatusChip, Button, Popover
- **Evidence:** entry points, states and selectors derived from source (no check run): `unverified`
- **Note:** Section payloads can carry a fixed view or item. Components, Flows and Compare interpret their own sub-routes.
- **See also:** [Design sub-routes, section payload and hosted chrome](design-chrome.md#section-payload)

### Design section registry and routes

`design.registry` · status **built** · evidence unverified

- **Entry points:** Every directory under `modules/design/` with a `design-module.ts` registers itself (no other registration step)
- **Destinations:** `<nav>`, `<nav>/<section>`, `<nav>/<section>/<fixed view>`, `<nav>/<section>/item/<encoded id>`
- **Source:** [`registry.ts`](../../modules/design/ui/src/registry.ts), [`registry-glob.ts`](../../modules/design/ui/src/registry-glob.ts), [`navigation.ts`](../../modules/design/ui/src/navigation.ts), [`contract.ts`](../../modules/design/ui/contract.ts), [`palette.ts`](../../modules/design/ui/src/palette.ts), [`section-payload.ts`](../../modules/design/ui/src/section-payload.ts), [`host-navigation.ts`](../../modules/design/ui/src/host-navigation.ts), [`primary.ts`](../../apps/desktop/src/navigation/primary.ts)
- **Selectors:** text `hq.design.section/v1`; text `design-module.ts`; text `designModule`; route `item/`; text `subRoutes must declare at least one view`
- **States:** Descriptors reject unknown keys, duplicate or reserved ids, long titles and more than eight views. Rejections appear in Sections not loaded. Area, order and id define the registry order. Desktop groups and promotes sections independently of that order. Unknown or legacy destinations fall back to Projects. Validated section and sub-route choices are remembered per project
- **Shared components:** —
- **Evidence:** entry points, states and selectors derived from source (no check run): `unverified`
- **Note:** The code-side section list used by the drift check is read from this registry (`import.meta.glob`).
- **Note:** Components, Flows and Compare read `sub` (see their view cards); a section that does not read it receives it and ignores it.

## Projects area

### Design enrolled project catalog

`design.enrolled-catalog` · status **built** · evidence unverified

- **Entry points:** Settings → Projects & Jones → enroll or refresh a gallery or Jones catalog · Projects → source tile, Discovery → source details or Interactive project → Source
- **Source:** [`enrolled-catalog.ts`](../../modules/design/app/compose/enrolled-catalog.ts), [`enrolled-catalog-service.ts`](../../modules/design/app/compose/enrolled-catalog-service.ts), [`catalog-read-port.ts`](../../modules/design/app/compose/catalog-read-port.ts), [`DiscoveryView.tsx`](../../modules/design/app/compose/views/DiscoveryView.tsx), [`ProjectsView.tsx`](../../modules/design/app/compose/views/ProjectsView.tsx), [`source-binding.ts`](../../modules/design/app/compose/source-binding.ts), [`host.ts`](../../apps/desktop/electron/sources/host.ts), [`registry.ts`](../../apps/desktop/electron/sources/registry.ts), [`projects.ts`](../../apps/desktop/electron/jones-code/projects.ts), [`EnrolledSourceDetails.tsx`](../../modules/design/app/compose/views/EnrolledSourceDetails.tsx), [`EnrolledSources.tsx`](../../modules/design/app/compose/views/EnrolledSources.tsx), [`EnrolledPreview.tsx`](../../modules/design/app/compose/views/EnrolledPreview.tsx), [`EnrolledSources.css`](../../modules/design/app/compose/views/EnrolledSources.css)
- **Selectors:** text `Source information`, text `Saved sources unavailable.`, text `Duplicate source identity.`, text `Refresh this source to verify its destination.`, text `Preview not confirmed by the latest refresh.`, class `hqe-sources`, attr `data-cache`
- **States:** Project tiles and Discovery consume bounded display metadata. Identity, generation and duplicate checks can exclude a row. A fresh listing becomes stale if the snapshot date is missing or older than 15 minutes. A failed read can leave saved metadata visible. Interactive choices require a separate eligible target. Duplicate, stale, missing, offline or unverified sources can block launch. A remote Jones entry cannot direct the preview to a device-local listener. Open source details to inspect folder, revision and catalog status. A source entry alone creates no saved project. Reload reads saved source snapshots. Refresh an individual remote catalog in Settings. Retrying the local folder is independent
- **Keyboard:** Close source details restores the tile when available
- **Shared components:** SectionFrame, DiscoveryCatalog, ProjectsSection
- **Evidence:** Enroll, refresh, go offline, inspect retained rows and reconnect without opening an unconfirmed target: `unverified`

### Design Projects gallery

`design.projects` · status **built** · evidence unverified

- **Entry points:** Design → Projects · Browse Design projects… or the palette · Detail → All projects · Command palette → saved project or screen version
- **Destinations:** `projects`, `projects/projects`
- **Source:** [`ProjectsView.tsx`](../../modules/design/app/compose/views/ProjectsView.tsx), [`section.ts`](../../modules/design/projects/src/views/section.ts), [`gallery.ts`](../../modules/design/projects/src/views/gallery.ts), [`controller.ts`](../../modules/design/projects/src/controller.ts), [`grid.ts`](../../modules/design/projects/src/grid.ts), [`projects.css`](../../modules/design/projects/src/projects.css), [`design-module.ts`](../../modules/design/projects/design-module.ts), [`project-resume.ts`](../../modules/design/app/compose/project-resume.ts), [`catalog-read-port.ts`](../../modules/design/app/compose/catalog-read-port.ts), [`frame.ts`](../../modules/design/projects/src/views/frame.ts), [`loader.ts`](../../modules/design/projects/src/loader.ts), [`EnrolledSourceDetails.tsx`](../../modules/design/app/compose/views/EnrolledSourceDetails.tsx), [`EnrolledSources.tsx`](../../modules/design/app/compose/views/EnrolledSources.tsx), [`EnrolledPreview.tsx`](../../modules/design/app/compose/views/EnrolledPreview.tsx), [`EnrolledSources.css`](../../modules/design/app/compose/views/EnrolledSources.css)
- **Selectors:** text `Projects`, name `Project gallery` (region), name `Search projects` (searchbox), name `Filter projects` (search), name `New project` (button), text `Search projects`, text `No projects yet`, text `No projects match`, text `Clear filters`, text `Try again`, attr `data-total-tiles`, attr `data-rendered-tiles`, attr `data-registry`, attr `data-reflow`, text `Explore the sample workspace`, name `Sort projects` (combobox), class `hqp-filter-panel`, class `hqp-tile-source`, attr `data-key`, class `hqp-source-details`, name `Close source details` (button), text `Continue`, attr `data-featured`, attr `data-visible`, attr `data-digest`, key `hq.design.continue.v1:`, text `Pair with project`, text `Manage pairing`, class `hqp-thumb`, text `Screens ready to add`
- **States:** Loading, no saved projects, no matches, cached refresh warning with retry and ready. The sample offer requires a ready empty saved registry. Cached requires catalog entries. Search, sort and optional Show, Host, Freshness and Group filters narrow a virtual grid. Groups collapse and Clear filters restores results. A saved tile opens detail. A source tile opens read-only folder, revision, repository and catalog details. An eligible matched identity can open a preview. Close source details restores the trigger. An open preview hides the project content. The exported Switch project selector is outside this composition. Featured and grid layouts load visible covers first. Continue checks up to 16 recent projects against the registry before restoring a choice. Restore checks that the view belongs to the project and the version belongs to the view. It opens no website. Opening a source checks its last verified identity. Apply or cancel a pending capture destination before opening another preview. The featured cover and grid adapt to available width and text size. Featured artwork uses the thumbnail reader and keeps the original aspect ratio. An available screen collection leads the empty gallery with Add & sync. New project keeps the same place when source results arrive. The sample workspace offers a fictional walkthrough with a thumbnail at both wide and narrow widths
- **Keyboard:** Arrow keys, Home/End and Page Up/Down move among tiles. Enter opens · Escape closes expanded filters. All projects attempts to restore the previous tile or heading
- **Shared components:** Button, InlineNotice, StateView, Menu
- **Evidence:** all journeys at this head (layout, keyboard, narrow, light/dark/system, native): `unverified` — existing map records the Design core journeys as unverified at the recovery head · Restart with a saved choice, then with a removed view, and compare Continue with direct Quick Open: `unverified`
- **See also:** [Design core recovery](design-core.md#views-and-states)

### Design project detail

`design.project-detail` · status **built** · evidence unverified

- **Entry points:** Projects → saved project tile · Subscribed screen collection → Open project
- **Source:** [`detail.ts`](../../modules/design/projects/src/views/detail.ts), [`forms.ts`](../../modules/design/projects/src/views/forms.ts), [`controls.ts`](../../modules/design/projects/src/views/controls.ts), [`frame.ts`](../../modules/design/projects/src/views/frame.ts), [`view-model.ts`](../../modules/design/projects/src/view-model.ts), [`content.ts`](../../modules/design/projects/src/content.ts), [`projects.css`](../../modules/design/projects/src/projects.css), [`ProjectsView.tsx`](../../modules/design/app/compose/views/ProjectsView.tsx), [`screen-actions.ts`](../../modules/design/app/compose/screen-actions.ts), [`ScreenActions.tsx`](../../modules/design/app/compose/views/ScreenActions.tsx), [`ScreenPlayback.tsx`](../../modules/design/app/compose/views/ScreenPlayback.tsx)
- **Selectors:** name `Selected version`, name `Linked sources` (region), name `Captures`, name `Filter views`, name `Show views of kind`, name `Resize Project information` (separator), attr `data-version`, attr `data-view`, attr `data-project`, text `Open canvas`, text `Compare`, text `Unlink`, key `hq.design.secondary.project-information.v1`, name `All projects` (button), text `Capture details`, name `Source entry to link` (combobox), class `hqp-version-actions`, text `Play`, text `Place on canvas`, text `Annotate`, text `This version has no saved image`, class `hqp-latest`
- **States:** All projects returns to the gallery. Views expand, filter by text or kind and mark the selected version. Empty views, empty versions, no matches, read-only and retry states are distinct. Selected version exposes capture route, viewport, density, revision, digest and origin when present. Link or unlink catalog identities under Linked sources. Open canvas and Compare navigate in project scope. In a bridged workspace the selected version exposes Play, Place on canvas and Annotate. Play and Annotate need saved pixels. Placement carries the exact version. Project information has its own stored width, collapse and restore controls. Filter views by version label or ordinal. Left, Right, Home and End browse versions in one view. Latest distinguishes the most recent entry
- **Keyboard:** Tab to a version and Enter to select · Information separator · Left/Right by 8 px, Shift by 32 px, Home/End to 0/560, Enter or double-click toggles
- **Shared components:** Button, Menu, Splitter
- **Evidence:** all journeys at this head (layout, keyboard, narrow, light/dark/system, native): `unverified` — existing map records the Design core journeys as unverified at the recovery head

### Design project create and add forms

`design.project-forms` · status **built** · evidence unverified

- **Entry points:** Gallery → New project · Detail → Add view · Detail or a view group → Add version
- **Source:** [`forms.ts`](../../modules/design/projects/src/views/forms.ts), [`controls.ts`](../../modules/design/projects/src/views/controls.ts), [`section.ts`](../../modules/design/projects/src/views/section.ts), [`controller.ts`](../../modules/design/projects/src/controller.ts), [`projects.css`](../../modules/design/projects/src/projects.css), [`gallery.ts`](../../modules/design/projects/src/views/gallery.ts), [`detail.ts`](../../modules/design/projects/src/views/detail.ts)
- **Selectors:** name `New project` (form); name `Add view` (form); name `Add version` (form); class `hqp-form`; text `Project name`; text `View title`; text `New project`; text `Add view`; text `Add version`; text `For example, Spring launch`; text `For example, Home`; text `For example, Hero first pass`; text `Cancel`; name `Create project` (button); text `Kind`; text `Version label`; text `Captured route`; text `Viewport`
- **States:** Inline New project takes Project name. Add view takes View title and Kind. Add version associates a View with a Version label, Captured route and Viewport. This records metadata and preserves earlier versions. Image capture is separate. Field errors, pending submission and save failures keep the form visible. Successful additions reveal the result and clear obstructing filters
- **Keyboard:** Tab through labeled controls. Submit or Cancel. Escape dismisses an idle form and returns to its trigger
- **Shared components:** Button
- **Evidence:** entry points, states and selectors derived from source (no check run): `unverified`

### Design project folders

`design.project-folders` · status **built** · evidence unverified

- **Entry points:** Projects gallery → Repository folders → Project folders · Direct Project folders when only the discovery chooser is available
- **Source:** [`ProjectsView.tsx`](../../modules/design/app/compose/views/ProjectsView.tsx), [`bridged-workspace.ts`](../../modules/design/app/compose/bridged-workspace.ts), [`bridge-documents.ts`](../../modules/design/app/compose/bridge-documents.ts), [`controls.ts`](../../modules/design/projects/src/views/controls.ts), [`bridged-discovery.ts`](../../modules/design/app/compose/bridged-discovery.ts), [`discovery-auto-refresh.ts`](../../modules/design/app/compose/discovery-auto-refresh.ts), [`main.ts`](../../apps/desktop/electron/main.ts), [`catalog-host.ts`](../../apps/desktop/electron/catalog-host.ts), [`EnrolledSourceDetails.tsx`](../../modules/design/app/compose/views/EnrolledSourceDetails.tsx), [`EnrolledSources.tsx`](../../modules/design/app/compose/views/EnrolledSources.tsx)
- **Selectors:** name `Project folders` (region); text `Choose projects folder`; text `Refresh`; text `Forget folder`; text `Project folders are unavailable.`; text `Choose a projects folder first.`; text `Wait for the folder update to finish.`; text `Local repository`; text `Repository folders`; text `Choose catalog directory`; text `Replace selected catalog directory`; text `Selected local directory`
- **States:** Choose projects folder requests a directory or replacement for the read-only catalog. Design and Settings share one native root, identified by a generic label. Cancel keeps the selection. A changed root replaces the Discovery cache and requests a refresh. Refresh can fail after selection. The folder label and catalog freshness are separate signals. Refresh and Forget folder require a root and an idle operation. Forget clears the catalog and leaves files in place. Screen subscriptions have separate roots. Source information shows the root, revision and last successful read when available. Scan newer complete builds first within the read budget. After Stop syncing, choosing New project reserves a fresh destination and leaves earlier captures alone. With no enrolled projects or local root, Reload saved sources moves into Repository folders. Failed reads keep retry controls visible
- **Shared components:** Button, InlineNotice
- **Evidence:** native folder selection and refresh: `unverified`
- **Note:** Native selection requires the desktop bridge. Sample mode has no native picker. No selection or successful scan is inferred.

### Design screen folders

`design.screen-folders` · status **built** · evidence unverified

- **Entry points:** Projects gallery → Screen folders → Add screen folder · Existing folder → Refresh screens or Add & sync
- **Source:** [`ProjectsView.tsx`](../../modules/design/app/compose/views/ProjectsView.tsx), [`ScreenFolders.tsx`](../../modules/design/app/compose/views/ScreenFolders.tsx), [`screen-library.ts`](../../modules/design/app/compose/screen-library.ts), [`screen-versions.ts`](../../modules/design/app/compose/screen-versions.ts), [`workspace.ts`](../../modules/design/app/compose/workspace.ts), [`main.ts`](../../apps/desktop/electron/main.ts), [`preload.cts`](../../apps/desktop/electron/preload.cts), [`screen-folders.ts`](../../apps/desktop/electron/screen-folders.ts), [`catalog.ts`](../../packages/contracts/src/catalog.ts), [`screen-order.ts`](../../modules/design/app/compose/screen-order.ts)
- **Selectors:** name `Screen folders` (region); name `Add screen folder` (button); name `Refresh screens` (button); name `Find a project or screen` (searchbox); name `Show more` (button); name `Add & sync` (button); name `Open project` (button); name `Stop syncing` (button); name `Forget folder` (button); key `design/projects/screen-subscriptions`; text `Bring in your screens`; text `Add a screen folder`; text `Checking screen folders…`; text `Forget a folder before adding another.`
- **States:** Requires documents and the desktop Studio port. Bring in your screens offers a native chooser for one folder of PNGs or projects with `.hq/screens` or `.hq/builds`. Cancellation adds nothing. The host keeps paths and returns numbered labels for up to eight roots. Expand Screen folders for counts and thumbnails. Search the collections or show six more results at a time. Add & sync binds a collection to a chosen or newly created project. Equal names do not auto-link. The subscription is saved before import. Refresh verifies images and version identity, skips duplicates and can report empty, partial or unavailable results. Refresh to reconcile failures. Mount, focus, visibility changes and a five-minute interval with folders can discover later versions. Stop syncing removes the subscription. Forget folder removes access and its subscriptions. Both retain saved work. Newer complete builds take priority within the scan budget. Sync skips older releases discovered late and reports when it cannot establish the order. Identical release titles keep separate cover images.. After a build rotates out, the next release advances only with a verified order for the same project and filename. Connected collections take turns at the front of a bounded scan. A screen that disappears during a read can prompt one rescan of the same source. If a child folder is replaced, sync pauses for its original project. Restore the original and refresh, or stop syncing and explicitly connect the replacement. Older connections without a child identity also require reconnection. Across all selected folders, connected projects get first use of the 1,200-screen limit. The list keeps its original display order. Retrying an expired image read leaves the next project's turn intact
- **Keyboard:** Tab through folder controls, search, destination and actions. Activate Add & sync explicitly
- **Shared components:** ActionButton
- **Evidence:** entry points, states and selectors derived from source (no check run): `unverified`

### Design project website

`design.project-website` · status **built** · evidence unverified

- **Entry points:** Saved project detail → Link a website or Edit link · Saved website → Open preview
- **Source:** [`ProjectsView.tsx`](../../modules/design/app/compose/views/ProjectsView.tsx), [`ProjectWebsite.tsx`](../../modules/design/app/compose/views/ProjectWebsite.tsx), [`project-previews.ts`](../../modules/design/app/compose/project-previews.ts), [`runtime-ports.ts`](../../modules/design/app/compose/runtime-ports.ts), [`workspace.ts`](../../modules/design/app/compose/workspace.ts), [`preview-navigation.ts`](../../modules/design/app/compose/preview-navigation.ts), [`source-binding.ts`](../../modules/design/app/compose/source-binding.ts)
- **Selectors:** name `Project website` (region); name `Link a website` (button); name `Edit link` (button); text `Website address`; text `Revision (optional)`; name `Save link` (button); name `Unlink` (button); name `Open preview` (button); text `Saved websites`; key `design/projects/preview-links`
- **States:** Requires an active registered project and saved-link support outside the sample. Enter HTTPS or loopback HTTP without credentials or query. Fragments are restricted. Revision is optional. Save link records one revision-checked binding per project. An address change gives it a new identity. Unlink removes the binding. Saving neither fetches nor hosts the site. Saved websites and enrolled sources have separate identities. An eligible enrolled source can also target a saved project. A surviving source list can remain available if the other fails. Open preview rechecks identity, address and revision and needs project selection and preview support. Invalid, changed, unavailable, busy and held states can block opening. Loading failures offer Retry. A pending capture destination edit holds alternate website launches
- **Keyboard:** Address receives focus on edit. Enter submits. Escape or Cancel leaves an idle form and restores its trigger
- **Shared components:** Button
- **Evidence:** entry points, states and selectors derived from source (no check run): `unverified`

### Design project scope strip

`design.project-scope` · status **built** · evidence unverified

- **Entry points:** Project-scoped Canvas, Compare, Feedback, Flows, Components, Requests or Runs · Shell active project control when shown
- **Source:** [`ProjectScope.tsx`](../../modules/design/app/compose/views/ProjectScope.tsx), [`active-project.ts`](../../modules/design/app/compose/active-project.ts), [`project-guard.ts`](../../modules/design/ui/src/project-guard.ts), [`shell.css`](../../apps/desktop/src/shell/shell.css), [`TopBar.tsx`](../../apps/desktop/src/shell/TopBar.tsx), [`ProjectsView.tsx`](../../modules/design/app/compose/views/ProjectsView.tsx)
- **Selectors:** attr `` aria-label={`Change project (${project.name} ``; class `hqd-project-scope`; class `hqd-project-scope-label`; class `hqd-project-scope-name`; class `hqd-project-scope-change`
- **States:** The composition retains the last active project when returning to the gallery. Change navigates to Projects for a new choice. The shell hides the duplicate strip while its active project control is present. The standalone project-switch prompt requires a separate proposal and candidate list
- **Shared components:** Button
- **Evidence:** entry points, states and selectors derived from source (no check run): `unverified`
- **See also:** [Design project switch prompt](surfaces-overlays.md#design-project-switch-prompt)

### Design sample workspace

`design.sample-workspace` · status **built** · evidence unverified

- **Entry points:** Projects → Explore the sample workspace when the saved registry is ready and empty · Sample section note → Leave sample
- **Destinations:** —
- **Source:** [`index.ts`](../../modules/design/app/compose/sample/index.ts), [`larkspur.ts`](../../modules/design/app/compose/sample/larkspur.ts), [`design-session.tsx`](../../modules/design/app/compose/design-session.tsx), [`labels.ts`](../../modules/design/app/compose/labels.ts), [`ProjectsView.tsx`](../../modules/design/app/compose/views/ProjectsView.tsx), [`index.ts`](../../modules/design/app/index.ts), [`SectionFrame.tsx`](../../modules/design/app/compose/views/SectionFrame.tsx), [`workspace.ts`](../../modules/design/app/compose/workspace.ts), [`seed.ts`](../../modules/design/app/compose/sample/seed.ts), [`tea-art.ts`](../../modules/design/app/compose/sample/tea-art.ts), [`Opening.tsx`](../../modules/design/ui/src/view/Opening.tsx)
- **Selectors:** text `Larkspur Tea Co.`, text `Sample workspace — fictional, kept in memory for this session only`, text `Explore the sample workspace`, text `Opening the sample workspace`, attr `data-hqd-sample-note`, name `Leave sample` (button), text `Buy a tin (mobile)`, text `Find a tea (desktop)`, text `Shop Earl Grey`
- **States:** Design starts on the durable workspace. Catalog entries can coexist with the offer. Only an explicit choice loads the fictional Larkspur Tea Co. workspace. The labeled sample has its own in-memory workspace and navigation state across domain switches. It includes screens, flows, board, comparisons, components and references. Native folder selection, saved site links and live preview are outside this sample. Leave sample discards the session and restores the real workspace. Reentry builds a fresh sample. Buy a tin (mobile) links five saved scenes from Home to Order placed. Find a tea (desktop) connects Home and Shop. These controls navigate fictional storefront captures. On a wide empty gallery a single fictional cover previews the sample without creating it or opening a site
- **Keyboard:** —
- **Shared components:** Button
- **Evidence:** entry points, states and selectors derived from source (no check run): `unverified`

### Design Discovery

`design.discovery` · status **built** · evidence unverified

- **Entry points:** Design → Project tools → Discovery · Palette → Discovery · Standalone Projects → Discovery
- **Destinations:** `projects/discovery`
- **Source:** [`DiscoveryView.tsx`](../../modules/design/app/compose/views/DiscoveryView.tsx), [`CatalogView.ts`](../../modules/design/discovery/src/CatalogView.ts), [`discovery.ts`](../../modules/design/discovery/src/discovery.ts), [`cache.ts`](../../modules/design/discovery/src/cache.ts), [`view-model.ts`](../../modules/design/discovery/src/view-model.ts), [`enrollment.ts`](../../modules/design/discovery/src/enrollment.ts), [`discovery.css`](../../modules/design/discovery/src/discovery.css), [`design-module.ts`](../../modules/design/discovery/design-module.ts), [`primary.ts`](../../apps/desktop/src/navigation/primary.ts), [`discovery-auto-refresh.ts`](../../modules/design/app/compose/discovery-auto-refresh.ts), [`taste-handoff.ts`](../../modules/design/app/compose/sources/taste-handoff.ts), [`enrolled-catalog-service.ts`](../../modules/design/app/compose/enrolled-catalog-service.ts), [`enrolled-catalog.ts`](../../modules/design/app/compose/enrolled-catalog.ts), [`catalog-read-port.ts`](../../modules/design/app/compose/catalog-read-port.ts), [`EnrolledSources.tsx`](../../modules/design/app/compose/views/EnrolledSources.tsx), [`EnrolledPreview.tsx`](../../modules/design/app/compose/views/EnrolledPreview.tsx)
- **Selectors:** text `Source projects`, name `View` (group), name `Source project list` (region), name `Filter source projects` (searchbox), text `Filter by name or path`, text `Grid`, text `Explore`, text `Refresh`, text `Refreshing…`, text `Show all`, text `Link to project…`, class `discovery-catalog`, class `discovery-head`, class `discovery-mode`, class `discovery-cache`, class `discovery-count`, class `discovery-search`, class `discovery-empty`, class `discovery-loading`, class `discovery-notices`, class `discovery-window`, attr `data-mode`, attr `data-source-project`, attr `data-status`, name `Save for Taste` (button), text `Open Taste`, text `The Taste queue is full`, text `Reading saved sources…`, text `Saved sources unavailable.`, text `Some sources couldn’t be verified.`, text `Retry local folder`, text `Reload saved sources`
- **States:** Opening reads the saved snapshot. Enrolled folders can refresh separately in the background. Refresh, host notices, Retry and Dismiss report results and last known freshness. View switches between a windowed Grid with lazy previews and the Explore deck. Filter by name or path, narrow to a host or Show all. The count reflects the active filter. Loading shows skeletons before results or an empty state. Open a card for details. Save for Taste requests a place in the queue. The toast distinguishes added, already waiting and full, and offers Open Taste. No rating or source write follows from browsing. Link to project… requires an injected callback. Desktop omits it. Local discovery and verified Gallery and Jones snapshots share the catalog. A partial or unavailable read is explicit. Refresh rereads saved inventory. Refresh remote enrollments in Settings
- **Keyboard:** Grid arrows, Home/End and Page Up/Down move between cards. Ctrl/⌘+Home/End reaches the first or last card · Enter or Space opens details. Escape closes
- **Shared components:** Button, StatusIndicator, Skeleton, Presence
- **Evidence:** all journeys at this head (layout, keyboard, narrow, light/dark/system, native): `unverified` — existing map records the Design core journeys as unverified at the recovery head
- **See also:** [Discovery project details panel](surfaces-overlays.md#discovery-project-details-panel), [Design Discovery Explore deck](#design-discovery-explore-deck)

### Design Discovery Explore deck

`design.discovery-explore` · status **built** · evidence unverified

- **Entry points:** Discovery → Explore (View group)
- **Source:** [`CatalogView.ts`](../../modules/design/discovery/src/CatalogView.ts), [`view-model.ts`](../../modules/design/discovery/src/view-model.ts), [`discovery.css`](../../modules/design/discovery/src/discovery.css), [`DiscoveryView.tsx`](../../modules/design/app/compose/views/DiscoveryView.tsx), [`taste-handoff.ts`](../../modules/design/app/compose/sources/taste-handoff.ts)
- **Selectors:** name `Cards reviewed` (progressbar); name `Source facts` (complementary); text `Explore deck, `; text `Explore deck, all reviewed`; text `Start over`; text `Back to grid`; text `Details`; text `Skip`; text `Save for Taste`; text `Keep`; class `discovery-deck`; class `discovery-deck-actions`; class `discovery-deck-summary`; class `discovery-deck-progress`; attr `data-dragging`
- **States:** Review one card at a time. Cards reviewed tracks progress. Source facts appear at container widths of 900 px and up. Drag right for Save for Taste or left for Skip. Details opens the same read-only dialog as the grid. Keep is the fallback for a host without Taste. A live region announces decisions. The summary offers Start over or Back to grid. Review counts describe decisions. Check the toast for the queue result
- **Keyboard:** The deck takes focus. Right saves, Left skips, Enter or Space on the deck opens details
- **Shared components:** Button
- **Evidence:** entry points, states and selectors derived from source (no check run): `unverified`

## Resources area

### Design References library

`design.references` · status **built** · evidence unverified, verified

- **Entry points:** Design → Inspiration → References, palette or restored route · A resolved project reference returns to the library section · Import packet opens a separate local review for the reference graph
- **Destinations:** `resources/references`
- **Source:** [`View.tsx`](../../modules/design/app/sections/references/View.tsx), [`ReferenceLibraryView.tsx`](../../modules/design/references/ui/ReferenceLibraryView.tsx), [`ReferenceLibraryPanel.tsx`](../../modules/design/references/ui/ReferenceLibraryPanel.tsx), [`ReferenceGrid.tsx`](../../modules/design/references/ui/ReferenceGrid.tsx), [`view-model.ts`](../../modules/design/references/ui/view-model.ts), [`references.css`](../../modules/design/references/ui/references.css), [`closure-views.tsx`](../../modules/design/app/compose/closure-views.tsx), [`design-module.ts`](../../modules/design/references/design-module.ts), [`ReferenceCollections.tsx`](../../modules/design/references/ui/ReferenceCollections.tsx), [`closure-workspace.ts`](../../modules/design/app/compose/closure-workspace.ts), [`reference-reads.ts`](../../modules/design/app/compose/reference-reads.ts), [`env.ts`](../../modules/design/app/sections/references/env.ts), [`PacketImport.tsx`](../../modules/design/app/sections/references/PacketImport.tsx)
- **Selectors:** name `References` (region), name `Reference results` (list), name `Tags` (list), text `Search references`, text `Bring in designs to compare`, text `Queued for Taste`, attr `data-queued`, attr `data-presentation`, attr `` aria-label={`Show details for ${card.title} ``, name `Reference type` (group), name `Source` (combobox), name `Pattern` (combobox), text `Starred`, text `Clear filters`, text `Back to reference`, text `View screenshot`, text `Rate taste`, attr `data-portrait`, name `Filter by source and pattern`, text `Import packet`; text `Drop a link to review`
- **States:** A workspace library combines search, collections, screenshot import, link saving and an optional graph. Empty welcomes imports. Source, pattern, All, Apps, Sites, Links, Starred and project filters change results. A card shows origin, evidence, rights and queued status. Star, use in the active project or queue for Taste. A project link returns to this section without selecting a lightbox item. Details can browse a source or pattern and return to the earlier selection. Filtering can hide a newly saved screenshot. View screenshot reveals it. Desktop previews read stored image bytes. Pending and missing images keep their cards. Browse filters survive remount for the same library. Switching libraries resets drafts, queue and preview work. Portrait cards preserve the full image. Filters discloses source and pattern with an active count. Clear filters closes the group and focuses search. Closing the viewer targets the most recently viewed card. Dropping one HTTP(S) address over the active library opens Save link for review. Files keep the screenshot queue. Editors, dialogs and the sample decline link drops
- **Keyboard:** Arrow keys follow grid columns. Home/End move to the first or last card. Enter opens details · Escape within the source and pattern group closes it and returns to Filters
- **Shared components:** StatusChip, Button, Dialog, InlineNotice
- **Evidence:** details selection, card alignment at container widths 1099/1100/1440 (synthetic combined harness): `verified` (historical) — 2026-10-21; native navigation, real-store availability: `unverified`
- **See also:** [References library and composed section](references.md), [Reference details lightbox](surfaces-overlays.md#reference-details-lightbox)

### Design reference collections

`design.reference-collections` · status **built** · evidence unverified

- **Entry points:** References → collection strip · Reference details → Collections
- **Source:** [`ReferenceCollections.tsx`](../../modules/design/references/ui/ReferenceCollections.tsx), [`ReferenceLibraryPanel.tsx`](../../modules/design/references/ui/ReferenceLibraryPanel.tsx), [`references.css`](../../modules/design/references/ui/references.css), [`ReferenceLightbox.tsx`](../../modules/design/references/ui/ReferenceLightbox.tsx), [`library-documents.ts`](../../modules/design/references/src/library-documents.ts)
- **Selectors:** name `Reference collections`; text `Delete collection — references and files are kept`; text `New collection name`; name `All references` (button); name `Create and add` (button); name `Collection membership` (list); name `Delete collection` (group)
- **States:** Create a named collection or create and add the open item. Membership checkboxes add and remove references. Selecting a collection narrows results. All references leaves the collection and resets Starred and project filters. Other filters have a separate Clear filters action. Delete a selected collection through the inline confirmation. References and files stay in the library. Read-only access limits editing. Saved link memberships use a separate document from capture memberships
- **Keyboard:** The new collection field takes focus. Enter submits. Escape cancels when idle
- **Shared components:** Button
- **Evidence:** entry points, states and selectors derived from source (no check run): `unverified`
- **See also:** [References library and composed section](references.md)

### Design reference graph

`design.reference-graph` · status **built** · evidence unverified, verified

- **Entry points:** References → populated Reference graph or graph warning · Select a site, page, app, flow or screen · References → Import packet → Add to graph
- **Source:** [`ReferenceGraphView.tsx`](../../modules/design/references/ui/ReferenceGraphView.tsx), [`ReferenceGraphPanel.tsx`](../../modules/design/references/ui/ReferenceGraphPanel.tsx), [`graph-view-model.ts`](../../modules/design/references/ui/graph-view-model.ts), [`references.css`](../../modules/design/references/ui/references.css), [`View.tsx`](../../modules/design/app/sections/references/View.tsx), [`ReferenceFlowViewer.tsx`](../../modules/design/references/ui/ReferenceFlowViewer.tsx), [`packet-intake.ts`](../../modules/design/app/sections/references/packet-intake.ts), [`reference-canvas.ts`](../../modules/design/app/compose/reference-canvas.ts)
- **Selectors:** text `Reference graph`, name `Sites, apps and their screens` (list), name `Subject details`, name `Anchors of the selected capture` (list), text `Close subject details`, class `hq-graph`, class `hq-refs-heading`, text `Captures, newest first`, text `View flow`, text `Pin this capture in`, text `No captures yet`, text `Reload`, class `hq-graph-row`, attr `aria-current`
- **States:** The graph shares a library page with the grid. The empty graph hides unless a banner needs attention. A failed or held graph can offer Reload. Subject details lists available captures newest first. The current capture determines anchors, availability, evidence and rights. Pinning requires a project and writable state. A flow with ordered screens offers View flow and library browsing. A subject with no capture can still be inspected. Closing restores the instruction. Packet review can add graph captures and permitted media. Missing media, existing identities and previously removed captures have separate counts. Explicit project uses and eligible whole-capture pins feed the Canvas picker. An anchor pin alone does not. Restricted images withhold the preview
- **Keyboard:** Activate a subject or capture button. Close subject details targets the current subject button before clearing selection
- **Shared components:** SecondaryPanel, Button, IconButton
- **Evidence:** unselected and selected graph at 1920/1280/800/320 px and container breakpoints, long content, 200% text, keyboard (synthetic combined harness): `verified` (historical) — recorded in the existing map; shared consumers and gallery publication unverified; current head, native: `unverified` · Import captures without media, pin a whole capture, inspect its Canvas placement and return to References: `unverified`
- **See also:** [Reference graph](reference-graph.md)

### Design screenshot import

`design.screenshot-import` · status **built** · evidence unverified

- **Entry points:** References → Import screenshots or drag files onto the library · Link details → Import screenshot with source prefilled
- **Source:** [`ScreenshotImport.tsx`](../../modules/design/app/sections/references/ScreenshotImport.tsx), [`use-screenshot-importer.ts`](../../modules/design/app/sections/references/use-screenshot-importer.ts), [`queue.ts`](../../modules/design/app/sections/references/queue.ts), [`env.ts`](../../modules/design/app/sections/references/env.ts), [`images.ts`](../../modules/design/app/sections/references/images.ts), [`ReferenceLibraryView.tsx`](../../modules/design/references/ui/ReferenceLibraryView.tsx), [`ReferenceLightbox.tsx`](../../modules/design/references/ui/ReferenceLightbox.tsx), [`View.tsx`](../../modules/design/app/sections/references/View.tsx)
- **Selectors:** name `Import screenshots` (button); attr `aria-label="Choose a screenshot to import"`; name `Import queue` (region); name `Import screenshot` (form); text `Captured at (local time)`; text `Design source`; text `Website URL`; text `Bundle or package ID`; text `Use these source details for the rest`; text `Import image`; text `Importing is paused`; text `Use Imports`; attr `data-status`
- **States:** Chooser and drop enqueue PNG, JPEG or WebP images. Review title and local capture time. Enter a website URL or app name, platform and bundle or package id. Screen and patterns are optional. Import the current image, skip it or explicitly apply source and patterns to the remaining files with file-derived titles. Clear empties an idle queue. Bundles, recordings and HTML route to Imports. Check file and image data before saving. The source URL is metadata. Screenshot identity drops fragments. Static images begin with unknown publication rights. Duplicates and previously removed images stay distinct from new saves. Rows distinguish waiting, importing, saved, kept existing, failed and unknown. Retry a definite failure. An unconfirmed save pauses further imports until reload and inspection. Library success can outlive a graph update failure
- **Keyboard:** Tab through source-specific fields. Invalid submission focuses the first problem. Import requires an explicit submit
- **Shared components:** Button, StatusIndicator, Presence
- **Evidence:** entry points, states and selectors derived from source (no check run): `unverified`
- **See also:** [References library and composed section](references.md)

### Design reference packet import

`design.reference-packet` · status **built** · evidence unverified

- **Entry points:** Inspiration → References → Import packet, including when the graph is empty
- **Source:** [`View.tsx`](../../modules/design/app/sections/references/View.tsx), [`PacketImport.tsx`](../../modules/design/app/sections/references/PacketImport.tsx), [`packet-files.ts`](../../modules/design/app/sections/references/packet-files.ts), [`packet-intake.ts`](../../modules/design/app/sections/references/packet-intake.ts), [`packet-import.css`](../../modules/design/app/sections/references/packet-import.css), [`packet.ts`](../../modules/design/references/src/packet.ts), [`graph-import.ts`](../../modules/design/references/src/graph-import.ts)
- **Selectors:** text `Import packet`, text `Import reference packet`, name `Reference packet folder`, name `Reference packet files`, text `Review internal`, text `Review publishable`, text `Packet identity`, class `hq-packet-permission`, text `Add to graph`, text `Refresh graph`, text `Choose again`
- **States:** The sample and a non-writable library or graph block intake. Choose one folder or packet JSON and optional digest-named media within 256 files and 64 MiB. Choose Review internal or Review publishable when both manifests are present. Check packet identity, producers, sources, counts, thumbnails and reported rights offline. Missing media remains unavailable. Existing captures are deduplicated and removed captures stay removed. Add to graph requires at least one capture, an unchanged graph and explicit permission to store the material. Reported rights remain in effect. Choose again resets the review. A conflict or unconfirmed save directs the user to Refresh graph before another attempt. Recovery status belongs to the workspace. Leaving the open review releases the file selection
- **Keyboard:** Tab through the dialog. Step changes move focus to the current instruction or result. Activate the permission checkbox before Add to graph
- **Shared components:** Dialog, Portal, Tooltip, ReferenceGraphPanel
- **Evidence:** Review both manifests with missing and repeated media, cancel, then check conflict and uncertain-save recovery: `unverified`

### Design saved reference link

`design.reference-link` · status **built** · evidence unverified

- **Entry points:** References → Save link · Link details → Copy address or Import screenshot
- **Source:** [`SaveLink.tsx`](../../modules/design/references/ui/SaveLink.tsx), [`ReferenceLibraryView.tsx`](../../modules/design/references/ui/ReferenceLibraryView.tsx), [`ReferenceLibraryPanel.tsx`](../../modules/design/references/ui/ReferenceLibraryPanel.tsx), [`ReferenceLightbox.tsx`](../../modules/design/references/ui/ReferenceLightbox.tsx), [`provenance.ts`](../../modules/design/references/src/provenance.ts), [`library.ts`](../../modules/design/references/src/library.ts), [`library-documents.ts`](../../modules/design/references/src/library-documents.ts), [`links.ts`](../../modules/design/references/src/links.ts), [`closure-views.tsx`](../../modules/design/app/compose/closure-views.tsx)
- **Selectors:** name `Save link` (dialog), class `hq-refs-save-dialog`, text `Source URL`, text `No collection`, text `Already saved`, name `View saved link` (button), text `Copy address`, text `Choose a screenshot for this source`, text `Show address`; text `Check the address before saving`
- **States:** Enter a public HTTP or HTTPS address, optional title, comma-separated patterns, collection and notes. Validation rejects credentials and recognized secret parameters. The bookmark preserves the fragment. Saving a link does not visit the page or download an image. A duplicate with changed details preserves the original and offers View saved link. Previously removed links stay removed. Links and their memberships use a separate workspace document. Copy address requires a clipboard callback. Otherwise Show address offers manual selection. Import screenshot queues a separate review. A drop prefills one address from a bounded URI list. No navigation or write occurs on drop. Cancel discards the suggestion. Save link uses the same validation and duplicate check as manual entry. The repeat notice stays with the original link in the viewer. A later Save link dialog keeps its actions clear
- **Keyboard:** Source URL receives focus. Invalid address or patterns focus their field. Submit or cancel the dialog. Outside clicks do not dismiss it
- **Shared components:** Dialog, Button
- **Evidence:** entry points, states and selectors derived from source (no check run): `unverified`

### Design Components

`design.components` · status **built** · evidence unverified

- **Entry points:** Design → Inspiration → Components or palette · Restored Components, Tokens, Motion or item route
- **Destinations:** `resources/components`, `resources/components/tokens`, `resources/components/motion`, `resources/components/item/<id>`
- **Source:** [`ComponentsView.tsx`](../../modules/design/app/compose/views/ComponentsView.tsx), [`ComponentsWorkspace.tsx`](../../modules/design/components/ui/ComponentsWorkspace.tsx), [`ComponentSurface.tsx`](../../modules/design/components/ui/ComponentSurface.tsx), [`VariantStrip.tsx`](../../modules/design/components/ui/VariantStrip.tsx), [`PropsPanel.tsx`](../../modules/design/components/ui/PropsPanel.tsx), [`SandboxFrame.tsx`](../../modules/design/components/ui/SandboxFrame.tsx), [`SegmentedControl.tsx`](../../modules/design/components/ui/SegmentedControl.tsx), [`components.css`](../../modules/design/components/ui/components.css), [`design-module.ts`](../../modules/design/components/design-module.ts), [`components-route.ts`](../../modules/design/app/compose/components-route.ts), [`HeldBlueprint.tsx`](../../modules/design/components/ui/HeldBlueprint.tsx), [`taste-handoff.ts`](../../modules/design/app/compose/sources/taste-handoff.ts), [`LarkspurIllustration.tsx`](../../modules/design/components/ui/LarkspurIllustration.tsx)
- **Selectors:** name `Components and motion` (tablist); name `Components`; name `Props` (region); name `Overridden`; text `Could not load components`; text `Study component unavailable`; text `Queue this component and variant for a Taste rating`; text `Preview held`; text `The runner reported a problem`; text `Starting runner`; attr `data-variant`; attr `data-held-notice`; attr `data-evidence`; attr `data-run`; text `This project has no components yet`; text `That component isn’t in this library`; name `Filter components` (searchbox); name `Workspace panels` (group); name `Component preview` (region); name `Clear filter` (button); text `Reset all`; text `Rate taste`; attr `data-held-blueprint`, attr `data-sample-illustration`, class `hqc-bp-dims`
- **States:** Loading, failed load, empty project and missing item have distinct messages. An empty library links to Tokens and Motion. The route selects a tab or library entry. An isolated view can manage its own tab. Library and Inspector toggle independently. Filter components searches name or id, shows counts and offers Clear filter for no matches. Choose a base or variant, adjust Width and Backdrop and inspect Props. Overrides and individual or full resets leave the source revision unchanged. The desktop stage draws a labeled blueprint of declared values. Rate taste queues the exact component revision and variant for Taste. Starting runner and runner error require an injected runner. The desktop composition supplies no runner. Neither blueprint nor study proxy demonstrates component execution. Only the fictional sample renders inert button and card illustrations from local controls. Saved projects show blueprint dimensions and keep execution disabled. The fictional sample updates an illustration from the selected controls without running code. The filter and count wrap independently
- **Keyboard:** Tabs use wrapping Left/Right and Home/End. Variant choices are radio buttons · In the filter, Down focuses the first result, Enter opens a sole match and Escape clears
- **Shared components:** SegmentedControl, InlineNotice, StateView
- **Evidence:** all journeys at this head (layout, keyboard, narrow, light/dark/system, native): `unverified` — existing map records the Design core journeys as unverified at the recovery head
- **Missing / limits:** Static and scripted component rendering remain held in this composition. The sandbox implementation is a conditional consumer.

### Design Components Tokens view

`design.components-tokens` · status **built** · evidence unverified

- **Entry points:** Components → Tokens tab or tokens route
- **Destinations:** `resources/components/tokens`
- **Source:** [`ComponentsView.tsx`](../../modules/design/app/compose/views/ComponentsView.tsx), [`TokenBoard.tsx`](../../modules/design/components/ui/TokenBoard.tsx), [`HeldBlueprint.tsx`](../../modules/design/components/ui/HeldBlueprint.tsx), [`design-module.ts`](../../modules/design/components/design-module.ts), [`components.css`](../../modules/design/components/ui/components.css), [`ComponentsWorkspace.tsx`](../../modules/design/components/ui/ComponentsWorkspace.tsx)
- **Selectors:** text `Tokens`; name `Token problems` (list); text `Copy the token id`; name `Tokens used`; name `Resolved props`; attr `data-held-blueprint`; attr `` aria-label={`Copy ${token.id} ``; text `This project has no design system yet`; text `Copying is not available here`
- **States:** Token groups show values, samples, usage and resolution problems. No design system offers Back to components. Desktop supplies a copy-id callback. If copying fails or is unavailable the toast shows the value. The separate held component blueprint lists used swatches and counts other token types
- **Keyboard:** Move between tabs with arrows. Activate a token button to request an id copy
- **Shared components:** SegmentedControl
- **Evidence:** entry points, states and selectors derived from source (no check run): `unverified`

### Design Components Motion view

`design.components-motion` · status **built** · evidence unverified

- **Entry points:** Components → Motion tab or motion route
- **Destinations:** `resources/components/motion`
- **Source:** [`ComponentsView.tsx`](../../modules/design/app/compose/views/ComponentsView.tsx), [`MotionPlayer.tsx`](../../modules/design/components/ui/MotionPlayer.tsx), [`MotionProxy.tsx`](../../modules/design/components/ui/MotionProxy.tsx), [`design-module.ts`](../../modules/design/components/design-module.ts), [`components.css`](../../modules/design/components/ui/components.css), [`ComponentsWorkspace.tsx`](../../modules/design/components/ui/ComponentsWorkspace.tsx), [`ComponentSurface.tsx`](../../modules/design/components/ui/ComponentSurface.tsx)
- **Selectors:** text `Motion`; name `Playback` (group); name `Timeline`; name `Presets` (group); name `Segment easing`; text `stiffness`; text `damping`; attr `data-selected`; attr `data-backdrop`; text `This project has no motion studies yet`; text `Scrub time`; text `Unsaved draft`; text `Could not save the motion study`
- **States:** Choose a study, play, replay or scrub and inspect its keyframes. No studies offers Back to components. A missing bound revision or failed target can still leave a motion proxy. Choose a segment to inspect easing, presets or spring settings. With reduced motion the proxy samples fewer frames while time readouts continue. The composed save callback writes a new revision and preserves earlier revisions. A failure keeps the unsaved study draft. Playback does not enable the held component runner
- **Keyboard:** Use tab arrows, playback buttons, scrubber, keyframe buttons and labeled segment inputs
- **Shared components:** SegmentedControl
- **Evidence:** entry points, states and selectors derived from source (no check run): `unverified`

### Design Components item view

`design.components-item` · status **built** · evidence unverified

- **Entry points:** Components → choose a library entry · Restore an encoded component item destination
- **Destinations:** `resources/components/item/<id>`
- **Source:** [`design-module.ts`](../../modules/design/components/design-module.ts), [`navigation.ts`](../../modules/design/ui/src/navigation.ts), [`ComponentsView.tsx`](../../modules/design/app/compose/views/ComponentsView.tsx), [`ComponentsWorkspace.tsx`](../../modules/design/components/ui/ComponentsWorkspace.tsx), [`components-route.ts`](../../modules/design/app/compose/components-route.ts)
- **Selectors:** text `itemPrefix`; route `item/`; text `ITEM_PREFIX`; text `That component isn’t in this library`; class `hqc-lib-item`
- **States:** The selected library entry opens on the same stage with variants, controls and its revision. Desktop navigation can restore the item route. An unavailable id in a populated library explains the mismatch and shows the first component. A filter with no matches has a separate recovery path
- **Evidence:** entry points, states and selectors derived from source (no check run): `unverified`
- **Missing / limits:** There is no separate item page: the item view is the Components view with that entry selected.

### Design Flows

`design.flows` · status **built** · evidence unverified, verified

- **Entry points:** Design → Flows or palette · Canvas → Open in Flows · Preview review → Captured flow → Open flow
- **Destinations:** `resources/flows`, `resources/flows/<view>`, `resources/flows/item/<id>`
- **Source:** [`FlowsView.tsx`](../../modules/design/app/compose/views/FlowsView.tsx), [`views.ts`](../../modules/design/flows/src/views.ts), [`player.ts`](../../modules/design/flows/src/player.ts), [`model.ts`](../../modules/design/flows/src/model.ts), [`presentation.ts`](../../modules/design/flows/src/presentation.ts), [`flows.css`](../../modules/design/flows/src/flows.css), [`flow-captures.ts`](../../modules/design/app/compose/flow-captures.ts), [`design-module.ts`](../../modules/design/flows/design-module.ts), [`modes.ts`](../../modules/design/flows/src/modes.ts), [`FlowModeSwitch.tsx`](../../modules/design/app/compose/views/FlowModeSwitch.tsx), [`flow-selection.ts`](../../modules/design/app/compose/flow-selection.ts), [`FlowAuthoring.tsx`](../../modules/design/app/compose/views/FlowAuthoring.tsx), [`flow-lookup.ts`](../../modules/design/app/compose/flow-lookup.ts), [`repository.ts`](../../modules/design/flows/src/repository.ts)
- **Selectors:** attr `data-flows-workspace`; class `hqd-flows`; name `Flow issues` (region); text `Rate this flow`; text `Waiting in Taste`; attr `data-player`; attr `data-edge-id`; attr `data-current`; attr `data-rate-flow`; name `Flow view` (group); attr `data-flow-modes`; attr `data-flow-mode`; name `Saved flows` (combobox); text `No saved flows for this project yet`; text `This flow isn’t available in this project`; attr `data-layout`; name `New flow` (button), class `hqd-flow-library__bar`, class `hqd-flow-library__authoring`
- **States:** The saved library shows a title or Saved flows picker. Eligible flows from other sources appear under Switch project. Choosing one changes project before navigation and opens no site. A missing explicit item warns instead of substituting another flow. An empty library offers New flow, Open Projects and a preview shortcut when available. Selection remembers a screen per project and flow. Flow view switches Player, Storyboards, Outline and Board without editing the document. The host supplies a segmented control. A reusable button group and the example pin summary are separate paths. Captures load by digest and can be missing or unreadable. Flow issues opens for errors. Rate this flow queues a Taste handoff. Waiting in Taste indicates a queued item. Saved flows indexes the available keys once and cancels outdated reads on catalog changes. Choosing a different project verifies its flow before switching. The shared header wraps view choices and editing controls when text grows
- **Keyboard:** Use the saved-flow selector or view switch. Opening a screen from another layout focuses its Player stage
- **Shared components:** SegmentedControl, Select, InlineNotice, FlowAction
- **Evidence:** saved flow previews: synthetic harness checks of web, phone, linked and missing-image flows: `verified` (historical) — recorded with the interactive controls; real stored captures and native preview navigation from a flow: `unverified`
- **Note:** Canvas can store separate board links and edit saved hotspots. Only saved flow links participate in playback.
- **See also:** [Saved flows](design-chrome-interactive.md#saved-flows-in-flows), [Design sub-routes](design-chrome.md#routes), [flow editor](surfaces-overlays.md#flow-editor-and-hotspot-controls), [focus dialog](surfaces-overlays.md#flow-player-focus-dialog) and [screen review](surfaces-overlays.md#design-saved-screen-review-dialog)

### Design Flows Player view

`design.flows-player` · status **built** · evidence unverified

- **Entry points:** Flows → Player · Open a Storyboards card, Outline step or Board node · Saved flow item destination
- **Destinations:** `resources/flows/player`
- **Source:** [`FlowsView.tsx`](../../modules/design/app/compose/views/FlowsView.tsx), [`design-module.ts`](../../modules/design/flows/design-module.ts), [`navigation.ts`](../../modules/design/ui/src/navigation.ts), [`views.ts`](../../modules/design/flows/src/views.ts), [`player.ts`](../../modules/design/flows/src/player.ts), [`presentation.ts`](../../modules/design/flows/src/presentation.ts), [`flow-selection.ts`](../../modules/design/app/compose/flow-selection.ts), [`ScreenPlayback.tsx`](../../modules/design/app/compose/views/ScreenPlayback.tsx), [`screen-playback.css`](../../modules/design/app/compose/views/screen-playback.css), [`flows.css`](../../modules/design/flows/src/flows.css)
- **Selectors:** text `id: 'player'`, attr `data-player`, attr `data-player-restart`, attr `data-player-next`, attr `data-player-previous`, attr `data-player-back`, attr `data-playback`, attr `data-player-position`, attr `data-stage`, attr `data-hotspot-toggle`, attr `data-player-focus`, attr `data-player-comment`, attr `data-player-miss`, attr `data-player-unlinked`, attr `data-open-live`, text `Show this page in the live preview`, text `Playback details`, attr `data-player-layout`, attr `data-player-history`, attr `data-player-alert`, class `hqd-playback-bar`, class `hqd-playback-resume`; class `hqd-flows__thumb-tag`; attr `data-player-source`
- **States:** Player is the default. Recorded playback shows a stage, position, filmstrip, links and playback details. Select a screen, step in saved order or follow a hotspot. Back prefers link history then the previous screen. Restart returns to the start. A miss reveals targets. Unlinked, broken and exit states explain the result. Exit URLs are not opened. Focus opens a larger player. Comment requires a saved, available capture and the review callback. Show this page in the live preview requires an idle matching session and a usable captured location. Portrait playback and standard playback share Back or Previous, Next, Restart, playback details and a history disclosure. The compact saved-screen player shares a single project and return bar with annotation review. Portrait playback fits the available height below the header. Its controls scroll independently. Play from here starts on the selected version. Resume is a separate choice when a saved position is available.. In narrow portrait lists the Start marker moves below the first title, keeping short names on a single line even when only the labels grow. In the portrait library, capture details follow the controls and links directly so a save confirmation can use the lower corner
- **Keyboard:** Left goes back and Right advances. R restarts, H toggles links, C comments, F toggles focus. The filmstrip has one tab stop
- **Evidence:** entry points, states and selectors derived from source (no check run): `unverified`

### Design Flows Storyboards view

`design.flows-storyboards` · status **built** · evidence unverified

- **Entry points:** Flows → Storyboards · Open a screen card → Player
- **Destinations:** `resources/flows/storyboards`
- **Source:** [`FlowsView.tsx`](../../modules/design/app/compose/views/FlowsView.tsx), [`design-module.ts`](../../modules/design/flows/design-module.ts), [`navigation.ts`](../../modules/design/ui/src/navigation.ts), [`modes.ts`](../../modules/design/flows/src/modes.ts), [`views.ts`](../../modules/design/flows/src/views.ts)
- **Selectors:** text `id: 'storyboards'`; text `title: 'Storyboards'`; text `nav: 'resources'`; name `Storyboards`; name `Links from this screen`; attr `data-storyboard`; attr `data-link-kind`; text `No image`
- **States:** Each card includes the numbered screen, available image or fallback, start or current state and outgoing links. Forward, back, exit and broken destinations have distinct labels. Opening the screen switches to Player at that screen
- **Keyboard:** Tab to a screen button and activate to play from it
- **Evidence:** entry points, states and selectors derived from source (no check run): `unverified`

### Design Flows Outline view

`design.flows-outline` · status **built** · evidence unverified

- **Entry points:** Flows → Outline · Open a step → Player
- **Destinations:** `resources/flows/outline`
- **Source:** [`FlowsView.tsx`](../../modules/design/app/compose/views/FlowsView.tsx), [`design-module.ts`](../../modules/design/flows/design-module.ts), [`navigation.ts`](../../modules/design/ui/src/navigation.ts), [`modes.ts`](../../modules/design/flows/src/modes.ts), [`views.ts`](../../modules/design/flows/src/views.ts)
- **Selectors:** text `id: 'outline'`; text `title: 'Outline'`; text `nav: 'resources'`; name `Outline`; name `Links from this screen`; attr `data-outline`; attr `data-link-kind`
- **States:** Read the same saved screens as ordered steps with current and start cues and labeled outgoing links. A step can be opened in Player without editing the flow
- **Keyboard:** Tab to a step and activate to play from it
- **Evidence:** entry points, states and selectors derived from source (no check run): `unverified`

### Design Flows Board view

`design.flows-board` · status **built** · evidence unverified

- **Entry points:** Flows → Board · Open a node or unreachable screen → Player
- **Destinations:** `resources/flows/board`
- **Source:** [`FlowsView.tsx`](../../modules/design/app/compose/views/FlowsView.tsx), [`design-module.ts`](../../modules/design/flows/design-module.ts), [`navigation.ts`](../../modules/design/ui/src/navigation.ts), [`modes.ts`](../../modules/design/flows/src/modes.ts), [`views.ts`](../../modules/design/flows/src/views.ts), [`map.ts`](../../modules/design/flows/src/map.ts), [`board.ts`](../../modules/design/flows/src/board.ts), [`board-layout.ts`](../../modules/design/flows/src/board-layout.ts)
- **Selectors:** text `id: 'board'`, text `title: 'Board'`, text `nav: 'resources'`, attr `data-flow-board`, name `Not reachable from start`, attr `data-flow-map`, attr `data-unreachable`, attr `data-node`, attr `data-edge-id`, attr `data-map-inspect`, attr `data-map-link`, attr `data-map-hotspot`, attr `data-map-details`, attr `data-map-density`, attr `data-path`, text `Fit map`, name `Map zoom`, name `Links from this screen`
- **States:** Directional paths and lettered hotspots connect screen previews. Fit map, Auto and fixed zoom change scale. Compact layout applies below 880 px of map width. Missing images, detached screens and the unreachable list remain inspectable. Inspect a card or follow a resolved outgoing link on the map without moving Player. Focus or hover a link to locate its hotspot. Start and In Player recenter inspection. Open in Player changes the shared selection
- **Keyboard:** Arrow keys inspect neighboring nodes. Home and End move within the map. Tab reaches links. Escape returns inspection to Player or the start. Enter or Space on a screen opens Player
- **Evidence:** entry points, states and selectors derived from source (no check run): `unverified` · Inspect branches and loops, change zoom and density, then open an unreachable screen in Player: `unverified`
- **Note:** The Flows Board and the project Canvas are different surfaces. Board-only Canvas connections do not change this map.

### Design flow authoring

`design.flow-authoring` · status **built** · evidence unverified

- **Entry points:** Saved flow library → New flow or Edit flow · After saving an edit → Undo edit
- **Source:** [`FlowsView.tsx`](../../modules/design/app/compose/views/FlowsView.tsx), [`FlowAuthoring.tsx`](../../modules/design/app/compose/views/FlowAuthoring.tsx), [`FlowEditor.tsx`](../../modules/design/app/compose/views/FlowEditor.tsx), [`FlowLinkEditor.tsx`](../../modules/design/app/compose/views/FlowLinkEditor.tsx), [`flow-authoring.ts`](../../modules/design/app/compose/flow-authoring.ts), [`authoring.ts`](../../modules/design/flows/src/authoring.ts), [`repository.ts`](../../modules/design/flows/src/repository.ts), [`BoardFlow.tsx`](../../modules/design/app/compose/views/BoardFlow.tsx), [`flow-authoring.css`](../../modules/design/flows/src/flow-authoring.css), [`editor.mjs`](../../tests/acceptance/studio-author/editor.mjs)
- **Selectors:** name `New flow` (button); name `Edit flow` (button); text `Flow name`; text `Platform`; text `Saved version`; name `Screen order` (region); name `Add screen` (button); name `Set as start` (button); name `Create flow` (button); name `Save changes` (button); name `Undo edit` (button), name `Replace version` (button); class `hqd-flow-steps__replace`; class `hqd-flow-editor__message`; text `Version ID`; class `hqd-flow-drawing__link`
- **States:** The saved library loads the project versions and, for edits, the original flow revision. No versions offers a path back to Projects. Ineligible or duplicate versions explain their hold. Name the flow, choose platform, add saved versions and change order with Earlier or Later. Set the start, edit links and review the number of affected links before removing a screen. Create flow or Save changes requires a valid changed draft. Storage rechecks project, added versions and original revision. Changed or uncertain saves require reopening and checking the saved flow. Successful edits return to the chosen screen or a changed start. Undo edit can restore that prior document only while its saved revision matches. New flows have no prior document to restore. Replace version keeps the step identity, start, order and compatible links. Existing comments remain on the original capture. Earlier and Later reorder the selection. Set as start and Remove screen each have a full row to keep the two actions separate. The editor keeps actions clear of notifications and scrolls the steps separately where space permits. Save keeps its position as brief confirmations expire. The selected step announces the version and label. Version ID reveals the complete identifier and follows both replacement and Undo. A narrow screen order pane scrolls to reveal the identifier as soon as Version ID opens. The editor positions each link letter above or below the rectangle using the available space in the fitted image. The letter is decorative and does not enlarge the target
- **Keyboard:** Mod+Enter saves. Mod+Z outside an input undoes a draft edit. Cancel on a dirty draft offers Keep editing or Discard changes
- **Shared components:** Dialog, TextField, Select, FlowAction
- **Evidence:** entry points, states and selectors derived from source (no check run): `unverified`

### Design Imports

`design.imports` · status **built** · evidence unverified

- **Entry points:** Design → Project tools → Imports or palette · References → Use Imports for bundles, recordings or HTML
- **Destinations:** `resources/imports`
- **Source:** [`ImportsView.tsx`](../../modules/design/app/compose/views/ImportsView.tsx), [`ImportsPanel.ts`](../../modules/design/imports/src/ImportsPanel.ts), [`controller.ts`](../../modules/design/imports/src/controller.ts), [`importer.ts`](../../modules/design/imports/src/importer.ts), [`imports.css`](../../modules/design/imports/src/imports.css), [`imports-pick.ts`](../../modules/design/app/compose/imports-pick.ts), [`design-module.ts`](../../modules/design/imports/design-module.ts), [`primary.ts`](../../apps/desktop/src/navigation/primary.ts), [`closure-views.tsx`](../../modules/design/app/compose/closure-views.tsx), [`ScreenReview.ts`](../../modules/design/imports/src/ScreenReview.ts), [`import-rights.ts`](../../modules/design/app/compose/sources/import-rights.ts), [`ImageDrop.tsx`](../../modules/design/app/sections/imports/ImageDrop.tsx), [`image-drop.css`](../../modules/design/app/sections/imports/image-drop.css)
- **Selectors:** class `hqd-imports`, name `Import steps` (list), text `Choose different files`, text `Import more`, text `Needs your decision`, text `Undo import`, text `Importing`, name `Resolve ${conflict.itemKey}`, class `hq-spinner`, attr `data-project-images`, name `Choose images`, text `Choose JPEG or WebP…`, name `Import preview`, attr `data-included`, text `View in Projects`, text `Editing rights clears the selected files.`, class `hqd-imports__image-drop`, text `Drop PNG, JPEG or still WebP files here for review.`
- **States:** Choose rights before selecting project images. Optional on-device conversion accepts JPEG and still WebP as PNG. Changing rights during review clears selected files. Review previews and inclusion checkboxes, resolve conflicts and follow progress. Busy or unconfirmed writes lock rights. Failure and unknown results need separate handling. View in Projects targets the first imported screen in a durable workspace. Import more resets selection. Undo import changes import records and leaves saved screen versions in Projects. Drop individual authorized image files on Imports, inspect the review and confirm the included versions. Unsupported batches leave saved work unchanged
- **Keyboard:** Tab to rights fields, picker and inclusion checkboxes. Step headings receive focus as the workflow advances
- **Shared components:** Button, InlineNotice
- **Evidence:** all journeys at this head (layout, keyboard, narrow, light/dark/system, native): `unverified` — existing map records the Design core journeys as unverified at the recovery head

## Review area

### Design Canvas

`design.canvas` · status **built** · evidence unverified

- **Entry points:** Design → Canvas or palette · Projects → project detail → Open canvas · Projects → Place on canvas targets a particular version
- **Destinations:** `review/canvas`
- **Source:** [`CanvasView.tsx`](../../modules/design/app/compose/views/CanvasView.tsx), [`CanvasView.tsx`](../../modules/design/canvas/src/view/CanvasView.tsx), [`CanvasWorkspace.tsx`](../../modules/design/canvas/src/view/CanvasWorkspace.tsx), [`useCanvasDocument.ts`](../../modules/design/canvas/src/view/useCanvasDocument.ts), [`camera-motion.ts`](../../modules/design/canvas/src/view/camera-motion.ts), [`controller.ts`](../../modules/design/canvas/src/controller.ts), [`input.ts`](../../modules/design/canvas/src/input.ts), [`canvas.css`](../../modules/design/canvas/src/view/canvas.css), [`canvas-adapter.ts`](../../modules/design/app/compose/canvas-adapter.ts), [`design-module.ts`](../../modules/design/canvas/design-module.ts), [`links.ts`](../../modules/design/canvas/src/links.ts), [`board-links.ts`](../../modules/design/app/compose/board-links.ts), [`Toolbar.tsx`](../../modules/design/canvas/src/view/Toolbar.tsx), [`canvas-renderers.tsx`](../../modules/design/app/compose/canvas-renderers.tsx), [`canvas-load-cache.ts`](../../modules/design/app/compose/canvas-load-cache.ts), [`project-resume.ts`](../../modules/design/app/compose/project-resume.ts), [`screen-actions.ts`](../../modules/design/app/compose/screen-actions.ts), [`reference-canvas.ts`](../../modules/design/app/compose/reference-canvas.ts), [`label-layout.ts`](../../modules/design/canvas/src/view/label-layout.ts), [`BoardFlow.tsx`](../../modules/design/app/compose/views/BoardFlow.tsx), [`caption-editor.css`](../../modules/design/canvas/src/view/caption-editor.css), [`ScreenActions.tsx`](../../modules/design/app/compose/views/ScreenActions.tsx), [`SavedVisualEdit.tsx`](../../modules/design/app/compose/views/SavedVisualEdit.tsx), [`shell.css`](../../apps/desktop/src/shell/shell.css)
- **Selectors:** attr `aria-roledescription="canvas"`, attr `role="application"`, attr `data-node-id`, attr `data-selected`, attr `data-locked`, attr `data-snap`, attr `data-gesture`, attr `data-compact`, class `hq-canvas-workspace`, class `hq-canvas-world`, class `hq-canvas-card`, text `This project can't be opened on the canvas`, text `Some sources didn't load`, text `Opening`, text `Read-only`, text `Couldn't save`, attr `data-link-id`, class `hq-canvas-link-label`, name `Start a board` (region), text `Add latest versions`, text `Choose versions`, attr `data-resize-handle`, attr `data-status`, class `hq-canvas-selection-actions`, text `Link from here`, text `Play from here`, text `Open References`, key `hq.design.board-position.v1:`, text `That screen version is unavailable`, class `hq-canvas-component-mark`, class `hq-canvas-placement`, attr `data-rename-at`, attr `data-renaming`, class `hq-canvas-rename`, name `Group` (button), name `Ungroup` (button), name `Selection actions` (group), name `Visual edit` (button), class `hq-canvas-screen-actions`; class `hq-canvas-status`
- **States:** An empty board offers latest view versions, a version chooser or a route to Projects. Providers supply project views, flows, components and eligible references. Missing sources keep placements and offer retry. Pan and zoom among artboards and cards. Marquee or extend a selection, move and resize with guides, rename, duplicate, group, hide or lock. Distant cards simplify as zoom falls. A per-project preference can restore camera and selection. Opening, saving, saved, read-only, load or save failure and changed-elsewhere conflict are distinct. A conflict leaves local changes unsaved. The arrangement stores board links. Saved flows separately supply steps, named links and missing-target indicators. Flow read failure leaves the board usable. Place on canvas selects a visible match or adds a writable, available version with Undo. A single selected screen offers Comment and Play from here. An eligible source also offers Link from here. Reference placements offer Open References. Labels avoid collisions. Reference placements pin an image digest or bookmark identity. The placement can remain when the preview is missing, restricted or changed. Fitted component and motion frames use scalable symbols with accessible names and title inspection. Plain click on one selected screen narrows the selection on release. A drag moves the selection together. The board flushes its position on departure. Select saved screens and use Create flow or Shift+F to edit their exact versions in selection order. Saving leaves board links intact. A plain click selects a single screen on release. Dragging a selected screen keeps the selection together. A focused flow controls Play from here.. Placement feedback appears in the board status bar. Undo applies to that placement only. Escape dismisses the focused notice and a newer edit retires it. Double-click a frame or caption, press F2 on a selection, or double-tap to edit the name in place. Enter or leaving the field commits once. Escape cancels and returns focus to the board. The selection strip wraps to show Group for two or more editable cards and Ungroup for a populated unlocked artboard. Cmd+G and Cmd+Shift+G use the same actions outside text fields (Ctrl on other platforms). Visual edit on a single saved screen opens a new local mockup against that exact capture. Comment opens the ordinary review instead. After placing a reference, the earlier Rate taste action stays above the board status. Undo in the status row removes the placement and leaves the reference in the library
- **Keyboard:** Space+drag pans. Shift extends. Arrows move 1 px or 10 with Shift. Mod+arrows resize. F2 renames · Mod+A selects all, Mod+D duplicates, Mod+G groups, Mod+Shift+G ungroups, Delete removes. Mod+Z / Mod+Shift+Z undo or redo
- **Shared components:** Button, StatusIndicator, StateView, SecondaryBar
- **Evidence:** all journeys at this head (layout, keyboard, narrow, light/dark/system, native): `unverified` — existing map records the Design core journeys as unverified at the recovery head
- **Missing / limits:** Board links join placements. Freehand arrows and free notes are outside this editor.
- **See also:** [Design core](design-core.md#views-and-states), [Canvas toolbar popovers](surfaces-overlays.md#canvas-toolbar-popovers) and [link choosers](surfaces-overlays.md#canvas-flow-and-link-target-choosers)

### Design Canvas toolbar

`design.canvas-toolbar` · status **built** · evidence unverified

- **Entry points:** Canvas → collapsible Canvas tools bar
- **Source:** [`Toolbar.tsx`](../../modules/design/canvas/src/view/Toolbar.tsx), [`ToolButton.tsx`](../../modules/design/canvas/src/view/ToolButton.tsx), [`icons.tsx`](../../modules/design/canvas/src/view/icons.tsx), [`canvas.css`](../../modules/design/canvas/src/view/canvas.css), [`CanvasWorkspace.tsx`](../../modules/design/canvas/src/view/CanvasWorkspace.tsx), [`ArrangeControls.tsx`](../../modules/design/canvas/src/view/ArrangeControls.tsx), [`secondary-panels.tsx`](../../modules/design/ui/src/secondary-panels.tsx)
- **Selectors:** name `Canvas tools` (toolbar); text `Undo`; text `Redo`; text `Insert`; text `View`; text `History`; text `Add item`; text `Add artboard`; text `Fit all`; text `Fit selection`; text `Zoom in`; text `Zoom out`; class `hq-canvas-tool-button`; name `Link screens` (button); name `Duplicate` (button); text `Delete board link`; text `Align and distribute`; name `Find a version or item` (searchbox); text `Focus this flow`
- **States:** History, Insert, optional Flows and Link, Selection and View groups use labeled controls. Undo and Redo span arrangement and supported flow edits. Add item searches by provider, title or revision. Place one item, selected versions, latest or all unplaced versions. Add artboard offers size presets. Flow chips show placed counts and broken links. A chip focuses that flow and dims unrelated paths. Duplicate and Delete follow the selection. Align and distribute appears here when the inspector is hidden. View buttons zoom, reset to 100% or fit content. Limits, missing content, locks and read-only state can disable operations with reasons
- **Keyboard:** Tab to tools. Escape dismisses a chooser or leaves flow focus · +/− zoom, Shift+0 resets, Shift+1 fits all, Shift+2 fits selection
- **Shared components:** SecondaryBar, ToolButton, Presence
- **Evidence:** entry points, states and selectors derived from source (no check run): `unverified`

### Design Canvas inspector

`design.canvas-inspector` · status **built** · evidence unverified

- **Entry points:** Canvas → Design Inspector → Selection · Independent Canvas workspace → Canvas inspector
- **Source:** [`Inspector.tsx`](../../modules/design/canvas/src/view/Inspector.tsx), [`inspector.ts`](../../modules/design/canvas/src/inspector.ts), [`CanvasWorkspace.tsx`](../../modules/design/canvas/src/view/CanvasWorkspace.tsx), [`canvas.css`](../../modules/design/canvas/src/view/canvas.css), [`inspector-slot.tsx`](../../modules/design/ui/src/inspector-slot.tsx), [`ArrangeControls.tsx`](../../modules/design/canvas/src/view/ArrangeControls.tsx), [`LabelInput.tsx`](../../modules/design/canvas/src/view/LabelInput.tsx)
- **Selectors:** name `Canvas inspector`, name `Inspector` (region), name `Layer order` (group), text `Artboard`, text `Pinned revision`, text `Provenance`, text `Intrinsic size`, text `Grid size`, text `Contains`, text `Links out`, text `Open in Flows`, name `Selection` (region), text `Board shortcuts`, text `Frame label`, text `Source details`, attr `data-inspecting`, text `Link label`, name `Link on board` (button), name `Group in artboard` (button), name `Gap` (spinbutton), text `Edit hotspot`
- **States:** Desktop uses the chrome inspector slot when open. A standalone workspace without a slot uses its own secondary panel. No selection shows counts, grid, snapping, hidden items and shortcuts. Inspect an artboard or frame to edit name, bounds or layer order and see contents, provenance and pinned source details. Multiple selections can align, distribute, set row or column gaps, group in an artboard or ungroup as eligibility allows. Locks and read-only state restrict edits. Follow incoming and outgoing links or inspect both ends. Board links allow label edits and removal. A saved link can open its source flow. An editable saved link exposes Edit hotspot alongside its endpoints
- **Keyboard:** Tab to individual fields. Enter commits or Escape cancels a field edit. Shift+C links two eligible selected placements on the board
- **Shared components:** SecondaryPanel, ArrangeControls
- **Evidence:** entry points, states and selectors derived from source (no check run): `unverified`

### Design Canvas connections

`design.canvas-connections` · status **built** · evidence unverified

- **Entry points:** Canvas → select two placements → Link on board · Canvas tools → Link screens · Broken flow indicator → Choose where it goes
- **Source:** [`CanvasWorkspace.tsx`](../../modules/design/canvas/src/view/CanvasWorkspace.tsx), [`CanvasView.tsx`](../../modules/design/canvas/src/view/CanvasView.tsx), [`Toolbar.tsx`](../../modules/design/canvas/src/view/Toolbar.tsx), [`ArrangeControls.tsx`](../../modules/design/canvas/src/view/ArrangeControls.tsx), [`useConnect.ts`](../../modules/design/canvas/src/view/useConnect.ts), [`links.ts`](../../modules/design/canvas/src/links.ts), [`CanvasView.tsx`](../../modules/design/app/compose/views/CanvasView.tsx), [`board-links.ts`](../../modules/design/app/compose/board-links.ts), [`board-connect.ts`](../../modules/design/app/compose/board-connect.ts), [`board-connect-port.ts`](../../modules/design/app/compose/board-connect-port.ts), [`ConnectHotspot.tsx`](../../modules/design/canvas/src/view/ConnectHotspot.tsx), [`Inspector.tsx`](../../modules/design/canvas/src/view/Inspector.tsx)
- **Selectors:** name `Link on board` (button), name `Link screens` (button), attr `data-connect`, attr `data-link-id`, attr `data-stub-id`, class `hq-canvas-bead`, text `Choose where it goes`, class `hq-canvas-focus-banner`, text `Edit hotspot`, text `Set hotspot`, attr `data-hotspot-surface`, text `Save link`
- **States:** Link on board records a connection in selection order in the arrangement. Deleting that connection leaves saved flows unchanged. Saved flows supply step markers, forward and loop paths, back and exit indicators and broken or unplaced destinations. Select a path for its details. Labels depend on zoom. Link screens joins eligible project versions. Drag or choose a target, choose a flow when needed and set the hotspot. Save link can add the target screen. Saved steps are numbered from the start. Self-links, duplicates and missing versions can be refused. Changed or uncertain saves call for checking the flow. Flow undo and redo require the expected state. Hotspot visits show which screens a link reaches. Saved sequence determines the step number and Next.
- **Keyboard:** Shift+C creates a board link. C starts a saved link from one eligible screen or arms the tool · Tab, Shift+Tab or arrows cycle targets. Enter or Space confirms. Escape cancels · Enter on an editable flow link opens Edit hotspot
- **Evidence:** entry points, states and selectors derived from source (no check run): `unverified`

### Design Compare

`design.compare` · status **built** · evidence unverified

- **Entry points:** Design → Compare or palette · Project detail → Compare for a project with versions
- **Destinations:** `review/compare`, `review/compare/<view>`
- **Source:** [`CompareView.tsx`](../../modules/design/app/compose/views/CompareView.tsx), [`CompareWorkspace.tsx`](../../modules/design/compare/src/view/CompareWorkspace.tsx), [`ComparePanel.tsx`](../../modules/design/compare/src/view/ComparePanel.tsx), [`SwipeStage.tsx`](../../modules/design/compare/src/view/SwipeStage.tsx), [`parts.tsx`](../../modules/design/compare/src/view/parts.tsx), [`controller.ts`](../../modules/design/compare/src/controller.ts), [`compare.css`](../../modules/design/compare/src/view/compare.css), [`design-module.ts`](../../modules/design/compare/design-module.ts), [`modes.tsx`](../../modules/design/compare/src/view/modes.tsx), [`Crossfade.tsx`](../../modules/design/compare/src/view/Crossfade.tsx), [`swipe.ts`](../../modules/design/compare/src/view/swipe.ts), [`compare-workspace.ts`](../../modules/design/app/compose/compare-workspace.ts), [`compare-catalog.ts`](../../modules/design/app/compose/compare-catalog.ts)
- **Selectors:** name `Comparison` (group), name `Comparison mode` (group), text `Side by side`, text `Swipe`, text `Add panel`, text `Match viewports`, name `Swipe divider between baseline and candidate` (slider), attr `data-panel-id`, attr `data-role`, attr `data-preview-status`, attr `data-source-kind`, attr `data-evidence`, text `Nothing to compare yet`, text `Labelled fake previews`, text `Couldn’t save`, text `Before / after`, text `Matrix`, attr `data-mode-fallback`, text `Capture size`, text `Crossfade`, text `Synced scroll`, text `Couldn’t load all versions`, attr `data-capture-origin`, text `Custom`, name `Panel navigation`
- **States:** Choose Side by side, Before / after, Swipe or Matrix. An unavailable pair layout explains the fallback to Side by side. No versions offers Open Projects. Loading and partial catalog failures are distinct. Up to 12 version panels. Saved static captures include eligible imports with a route and viewport. Version selectors and origin tags distinguish these from browser and sample captures. Fit and 100% apply outside Matrix, with Custom in the strip. Unsaved, saving, saved and failed states distinguish pending edits from storage. Retry can save changes kept locally. Annotation tools explain when a layout or source cannot take marks
- **Keyboard:** Tab through mode, size, matching, panel, annotation and save controls. Pair layouts have additional keyboard controls · At 100%, tab to a labeled pan region to scroll independently of resize and divider controls
- **Shared components:** Button, StatusIndicator, InlineNotice, StatusChip
- **Evidence:** all journeys at this head (layout, keyboard, narrow, light/dark/system, native): `unverified` — existing map records the Design core journeys as unverified at the recovery head · Compare imported and captured versions, match sizes and inspect a 100% image before changing layout: `unverified`
- **Note:** Crossfade blends two compatible captures for viewing. A pixel-difference view is not provided.

### Design Compare Strip view

`design.compare-strip` · status **built** · evidence unverified

- **Entry points:** Compare → Side by side or the default strip · Fallback from an unavailable pair layout
- **Destinations:** `review/compare/strip`
- **Source:** [`CompareView.tsx`](../../modules/design/app/compose/views/CompareView.tsx), [`CompareWorkspace.tsx`](../../modules/design/compare/src/view/CompareWorkspace.tsx), [`design-module.ts`](../../modules/design/compare/design-module.ts), [`ComparePanel.tsx`](../../modules/design/compare/src/view/ComparePanel.tsx), [`parts.tsx`](../../modules/design/compare/src/view/parts.tsx), [`strip.ts`](../../modules/design/compare/src/view/strip.ts)
- **Selectors:** text `id: 'strip'`, text `Side by side`, attr `data-panel-id`, text `Synced scroll`, text `Details`, text `Resize panel`, name `Previous panel`, name `Next panel`, text `Pan ${ROLE_LABELS[panel.role]} at 100%`, text `Custom`
- **States:** Add or select versions. Expand Details to inspect evidence and version id, choose Source, Viewport and Role, duplicate or remove a panel. The last panel stays. Panel widths are independent. Two or more panels allow scrolling together by ratio. Match viewports uses the baseline or first panel and respects available capture sizes. Fit shares available width. Resizing opts that panel into its own width. Custom uses stored widths. Previous and Next panel navigate an overflowing strip with a visible range
- **Keyboard:** A focused separator uses Left/Right by 16 px or Shift by 64 px
- **Evidence:** entry points, states and selectors derived from source (no check run): `unverified`

### Design Compare Before / after view

`design.compare-before-after` · status **built** · evidence unverified

- **Entry points:** Compare → Before / after
- **Destinations:** `review/compare/before-after`
- **Source:** [`CompareView.tsx`](../../modules/design/app/compose/views/CompareView.tsx), [`CompareWorkspace.tsx`](../../modules/design/compare/src/view/CompareWorkspace.tsx), [`design-module.ts`](../../modules/design/compare/design-module.ts), [`modes.tsx`](../../modules/design/compare/src/view/modes.tsx)
- **Selectors:** text `id: 'before-after'`, text `title: 'Before / after'`, attr `data-before-after`, name `Which side to show` (group), attr `data-peek`, text `Crossfade`, name `Before baseline`, name `After candidate`, name `Comparison preview` (group)
- **States:** One baseline and one candidate are required. A missing or ambiguous pair falls back to the strip with a reason. Before and After swap one panel at a time. Peek is temporary. Eligible pairs also offer a separate Crossfade control. Only a single saved panel supports marks here. The visible side occupies the full frame. Non-blended controls select Before baseline or After candidate. Keyboard swaps and both edges of a temporary peek transfer focus between corresponding capture surfaces. The side buttons retain focus when used. The 100% view keeps its pan between compatible versions on B or a Space peek. This position is separate from document scroll.
- **Keyboard:** B swaps sides. Hold Space to peek and release to return
- **Evidence:** entry points, states and selectors derived from source (no check run): `unverified`

### Design Compare Swipe stage view

`design.compare-swipe` · status **built** · evidence unverified

- **Entry points:** Compare → Swipe
- **Destinations:** `review/compare/swipe`
- **Source:** [`CompareView.tsx`](../../modules/design/app/compose/views/CompareView.tsx), [`CompareWorkspace.tsx`](../../modules/design/compare/src/view/CompareWorkspace.tsx), [`design-module.ts`](../../modules/design/compare/design-module.ts), [`SwipeStage.tsx`](../../modules/design/compare/src/view/SwipeStage.tsx), [`swipe.ts`](../../modules/design/compare/src/view/swipe.ts), [`parts.tsx`](../../modules/design/compare/src/view/parts.tsx)
- **Selectors:** text `id: 'swipe'`, text `Swipe`, name `Swipe divider between baseline and candidate` (slider), attr `data-layer`, text `These two use different viewports`, text `Baseline version`, text `Candidate version`, text `Match viewports`, name `Pan comparison at 100%`, attr `data-version-id`, class `cmp-swipe-divider`, class `cmp-tips`
- **States:** Choose one baseline and one candidate. Missing, ambiguous or unlayerable hosted pairs fall back to Side by side. The divider reveals the two layers. Mismatched viewports show a warning and offer Match viewports only when a compatible size is available. Loading and missing images can block the stage. Baseline and Candidate version selectors change the pair. Fit measures the stage after controls wrap. At 100% the pair has its own focusable pan region. Keyboard instructions accompany the slider. The toolbar and previews fit the remaining height as text size changes. Keyboard changes bring the divider handle into view. Switching to Crossfade and back retains compatible pan offsets without changing the saved layout.
- **Keyboard:** Drag the divider or use arrows, Shift+arrows, Page Up/Down and Home/End
- **Evidence:** entry points, states and selectors derived from source (no check run): `unverified`

### Design Compare crossfade

`design.compare-crossfade` · status **built** · evidence unverified

- **Entry points:** Compare → Before / after or Swipe → Crossfade
- **Source:** [`CompareWorkspace.tsx`](../../modules/design/compare/src/view/CompareWorkspace.tsx), [`SwipeStage.tsx`](../../modules/design/compare/src/view/SwipeStage.tsx), [`Crossfade.tsx`](../../modules/design/compare/src/view/Crossfade.tsx), [`swipe.ts`](../../modules/design/compare/src/view/swipe.ts), [`CompareView.tsx`](../../modules/design/app/compose/views/CompareView.tsx)
- **Selectors:** name `Crossfade` (button); name `Blended preview` (group); name `Crossfade amount` (slider); text `Crossfade speed`; name `Play crossfade` (button); name `Pause crossfade` (button)
- **States:** A local option within a pair layout. Requires distinct ready static versions at the same viewport and pixel ratio. Missing requirements appear as reasons. The slider adjusts the candidate contribution from 0% to 100%. Play or pause at 0.5×, 1× or 2×. Manual changes pause playback. Reduced motion keeps the manual slider. The blend is a derived preview with no single mark target. Turning it off returns to the chosen layout without creating a new capture. Changing the source pair, mode or capture size ends the current blend
- **Keyboard:** Arrows adjust 1%, Shift adjusts 10%, Home/End show the originals, Escape pauses
- **Evidence:** entry points, states and selectors derived from source (no check run): `unverified`

### Design Compare Matrix view

`design.compare-matrix` · status **built** · evidence unverified

- **Entry points:** Compare → Matrix
- **Destinations:** `review/compare/matrix`
- **Source:** [`CompareView.tsx`](../../modules/design/app/compose/views/CompareView.tsx), [`CompareWorkspace.tsx`](../../modules/design/compare/src/view/CompareWorkspace.tsx), [`design-module.ts`](../../modules/design/compare/design-module.ts), [`modes.tsx`](../../modules/design/compare/src/view/modes.tsx)
- **Selectors:** text `id: 'matrix'`; text `title: 'Matrix'`; attr `data-matrix`; class `cmp-matrix-cell`; text `In the comparison`; name `Views and versions` (table); attr `data-version`; text `No versions to lay out yet`
- **States:** A table groups version buttons by view. Current membership and capture availability are labeled. Matrix draws no captured panels. Toggle a version to add or remove it. Last panel, panel limit and no available source leave a reason. An entirely empty comparison falls back to the start state. Version cells can identify the capture origin alongside membership
- **Keyboard:** Tab to a version button and activate to change membership
- **Evidence:** entry points, states and selectors derived from source (no check run): `unverified`

### Design Annotations

`design.annotations` · status **built** · evidence unverified

- **Entry points:** Design → Feedback (review/annotations) · Palette → Open Feedback · Standalone Review → Annotations · Projects → Annotate, Canvas → Comment and walkthrough or Player → Comment open a pinned review
- **Destinations:** `review/annotations`
- **Source:** [`AnnotationsView.tsx`](../../modules/design/app/compose/views/AnnotationsView.tsx), [`AnnotationsPanel.tsx`](../../modules/design/annotations/src/ui/AnnotationsPanel.tsx), [`AnnotationToolbar.tsx`](../../modules/design/annotations/src/ui/AnnotationToolbar.tsx), [`AnnotationOverlay.tsx`](../../modules/design/annotations/src/ui/AnnotationOverlay.tsx), [`controller.ts`](../../modules/design/annotations/src/controller.ts), [`export.ts`](../../modules/design/annotations/src/export.ts), [`annotation-session.ts`](../../modules/design/app/compose/annotation-session.ts), [`design-module.ts`](../../modules/design/annotations/design-module.ts), [`AnnotationList.tsx`](../../modules/design/annotations/src/ui/AnnotationList.tsx), [`CaptureStage.tsx`](../../modules/design/annotations/src/ui/CaptureStage.tsx), [`MarkInspector.tsx`](../../modules/design/annotations/src/ui/MarkInspector.tsx), [`primary.ts`](../../apps/desktop/src/navigation/primary.ts), [`resolution.ts`](../../modules/design/annotations/src/resolution.ts), [`SavedVisualEdit.tsx`](../../modules/design/app/compose/views/SavedVisualEdit.tsx), [`InteractiveEdit.tsx`](../../modules/design/app/compose/views/InteractiveEdit.tsx), [`visual-edits.ts`](../../modules/design/app/compose/visual-edits.ts), [`screen-places.ts`](../../modules/design/app/compose/screen-places.ts), [`ScreenActions.tsx`](../../modules/design/app/compose/views/ScreenActions.tsx), [`review-close.ts`](../../modules/design/app/compose/review-close.ts), [`ReviewCloseBoundary.tsx`](../../modules/design/app/compose/ReviewCloseBoundary.tsx)
- **Selectors:** name `Annotation version` (combobox), name `Annotations` (region), name `Annotation tools` (toolbar), name `Annotations overlay` (img), attr `data-tool`, attr `data-letter`, attr `` aria-label={`Select annotation ${annotation.letter} ``, attr `` aria-label={`Note for ${letter} ``, text `Pick element`, text `Cite text`, text `Eraser`, text `No saved project version is available to annotate`, name `Capture zoom` (combobox), name `Mark capture` (group), name `Review marks` (complementary), text `Retry capture`, text `Check save`, name `Annotation export` (textbox), name `Review tools`, name `Drawing tools`, name `Live preview tools`, name `History and copy`, text `More annotation tools`, class `hqa-inspector`, text `Edit annotation ${mark.letter}`, name `Visual edit` (button), name `Edit mockup` (button), attr `data-mockup-summary`
- **States:** Choose a captured version in the active project. The default probes recent captures for a readable image. Explicit selection stays pinned. Duplicate labels include the ordinal. No captured version offers Open Projects. Loading, missing image and display failure can lead to Retry capture. Synthetic thumbnails are labeled separately. Fit or zoom from 50% to 200%. Comment is initial. Move, Label, Box, Arrow, Ink and Eraser edit saved marks. Pick element and Cite text explain their live preview requirement. Select by letter to edit a note or geometry, flag Revisit, filter, delete, undo or redo. Copy exports text with a manual fallback. Session-only, dirty, saving, saved, read-only, failed, conflict and unknown saves have separate guidance. Check save handles an unconfirmed result. Review, Drawing and Live preview tools share a toolbar. Narrow layouts put secondary tools under More tools. A saved mark opens a focused note and coordinate inspector. Live preview notes use inline editing. Saved live marks retain capture geometry and version scope. A changed image cannot silently inherit another version’s notes. Select a saved mockup to inspect its change details or reopen it. Edit the proposed box in the mockup editor. The original region stays fixed. A deliberate version choice or review gesture remembers the exact project and verified capture. An idle first visit can follow newly saved screens. Choosing a mark while the capture loads takes priority over opening a blank mockup from Canvas. Quitting during a pending note edit starts its save and keeps the window open until you try again. A failed save opens Review unsaved edits on close
- **Keyboard:** M comment, V move, L label, B box, A arrow, I ink, E erase. Mod+Z undoes and Mod+Shift+Z redoes · On the screen, arrows move 1 px or 10 with Shift. Enter places or edits, Shift+Enter starts a region, Delete removes, Escape cancels · Arrows and Home/End move through toolbar controls. Escape or Ctrl/⌘Enter in the inspector note returns to the screen
- **Shared components:** Button, InlineNotice
- **Evidence:** all journeys at this head (layout, keyboard, narrow, light/dark/system, native): `unverified` — existing map records the Design core journeys as unverified at the recovery head · Open More tools at narrow width, edit a saved note and return focus to the selected version: `unverified`
- **See also:** [Design core recovery](design-core.md#views-and-states)

### Design request from a saved mark

`design.annotation-request` · status **built** · evidence unverified

- **Entry points:** Feedback → select a mark → Create request · Flow screen review → selected mark
- **Source:** [`AnnotationsView.tsx`](../../modules/design/app/compose/views/AnnotationsView.tsx), [`AnnotationsPanel.tsx`](../../modules/design/annotations/src/ui/AnnotationsPanel.tsx), [`MarkInspector.tsx`](../../modules/design/annotations/src/ui/MarkInspector.tsx), [`annotation-request.ts`](../../modules/design/app/compose/annotation-request.ts), [`closure-views.tsx`](../../modules/design/app/compose/closure-views.tsx), [`Workbench.tsx`](../../modules/design/app/sections/requests/Workbench.tsx)
- **Selectors:** class `hqa-request`; name `Create request` (button); text `Creating a private draft`; text `Private draft saved`; text `Session draft created`; name `Open in Requests` (button); text `This draft isn’t available in this project`
- **States:** Requires stored capture bytes, source revision, a current mark with a note, and a resolved save. The action rechecks the exact version, capture and persisted mark. Only this note, mark and capture reference go into the private draft. The receipt distinguishes device and session saves. A blocked attempt can be corrected. Check Requests before repeating an unconfirmed write. Open in Requests is separate. It passes an available draft id for the owning project. A missing target offers retry or manual selection. No draft is sent
- **Keyboard:** Tab from the selected mark to Create request and then to the separate receipt action
- **Shared components:** Button, ReviewButton
- **Evidence:** entry points, states and selectors derived from source (no check run): `unverified`

### Design Compare annotation slot

`design.annotation-slot` · status **built** · evidence unverified

- **Entry points:** Compare → annotation tools on saved capture panels
- **Source:** [`AnnotationSlot.tsx`](../../modules/design/app/compose/views/AnnotationSlot.tsx), [`CompareView.tsx`](../../modules/design/app/compose/views/CompareView.tsx), [`AnnotationToolbar.tsx`](../../modules/design/annotations/src/ui/AnnotationToolbar.tsx), [`parts.tsx`](../../modules/design/compare/src/view/parts.tsx), [`annotation-session.ts`](../../modules/design/app/compose/annotation-session.ts), [`review-close.ts`](../../modules/design/app/compose/review-close.ts), [`ReviewCloseBoundary.tsx`](../../modules/design/app/compose/ReviewCloseBoundary.tsx)
- **Selectors:** name `Annotation tool for compare panels` (group); attr `role="alert"`; attr `role="note"`; text `Turn off Crossfade`; text `Annotations unavailable`
- **States:** Select, Box, Arrow, Ink and Eraser share a toolbar. Each panel binds its overlay to the exact captured version. No panels, live-only panels, Swipe, Matrix and Crossfade disable drawing with reasons. A live panel has no frozen image to mark. Loading a controller can fail. Frames use the pinned digest, content size, capture scroll and fit scale for mark placement. An unavailable panel can explain the hold after a tool is chosen. Compare and Feedback share close protection for a saved screen, including writes still in progress after navigating away
- **Keyboard:** Tab to an icon button. Activate to choose the tool or read the disabled reason
- **Shared components:** IconButton
- **Evidence:** entry points, states and selectors derived from source (no check run): `unverified`

### Design Taste

`design.taste` · status **built** · evidence unverified

- **Entry points:** Design → Inspiration → Taste or palette · Open Taste from the reference, component or flow queue toast
- **Destinations:** `review/taste`
- **Source:** [`TasteSourcesView.tsx`](../../modules/design/app/compose/views/TasteSourcesView.tsx), [`TasteView.tsx`](../../modules/design/app/compose/views/TasteView.tsx), [`TastePanel.tsx`](../../modules/design/taste/src/ui/TastePanel.tsx), [`view-model.ts`](../../modules/design/taste/src/ui/view-model.ts), [`taste.css`](../../modules/design/taste/src/ui/taste.css), [`taste-handoff.ts`](../../modules/design/app/compose/sources/taste-handoff.ts), [`handoff.ts`](../../modules/design/app/compose/sources/handoff.ts), [`design-module.ts`](../../modules/design/taste/design-module.ts), [`primary.ts`](../../apps/desktop/src/navigation/primary.ts), [`RatingRow.tsx`](../../modules/design/taste/src/ui/RatingRow.tsx), [`studio.css`](../../modules/design/taste/src/ui/studio.css), [`QuickRateDeck.tsx`](../../modules/design/taste/src/ui/QuickRateDeck.tsx)
- **Selectors:** name `Taste profile`, name `General taste` (radiogroup), text `Liking`, text `Description`, text `Notes`, text `Couldn't refresh taste`, attr `data-state`, attr `data-outcome`, attr `data-limited`, attr `data-checked`, attr `data-taste-mode`, name `Version to rate`, name `Saved versions`, name `Previous version`, name `Next version`, name `Rating scope`, text `Try image again`, text `Actual size`, text `Fit image`, text `Browse versions`
- **States:** Saved versions appear newest first, four per gallery page. Pick a tile or Version to rate. Empty projects offer Open Projects. The sample and example paths retain separate context. Review one saved design with view, ordinal and dimensions. A missing image may offer Try image again. Actual size focuses the image and Fit image restores its fit. Project and General taste are distinct scopes. Liking, Description, Notes and the Taste profile reflect the active subject and scope. Busy, read-only, limited, failed refresh and save feedback are separate. A handoff opens the queue. Browse versions or return to the sending section when available. The queue can remain visible after the last card for feedback. The rating surface fits the capture against its original matte. Cancelling a gesture preserves the current choice
- **Keyboard:** On the fitted preview use Left/Right or Home/End to change versions. Enter focuses the overall score. Escape from the rating scale returns to the preview. Escape in Actual size restores fit
- **Shared components:** Button, InlineNotice
- **Evidence:** all journeys at this head (layout, keyboard, narrow, light/dark/system, native): `unverified` — existing map records the Design core journeys as unverified at the recovery head · Rate one exact saved version, change scope, reopen and compare with a queued reference: `unverified`

### Design Taste quick-rate deck

`design.taste-deck` · status **built** · evidence unverified

- **Entry points:** Taste → "Waiting to rate" deck
- **Source:** [`QuickRateDeck.tsx`](../../modules/design/taste/src/ui/QuickRateDeck.tsx), [`DeckCard.tsx`](../../modules/design/taste/src/ui/DeckCard.tsx), [`RatingRow.tsx`](../../modules/design/taste/src/ui/RatingRow.tsx), [`deck-model.ts`](../../modules/design/taste/src/ui/deck-model.ts), [`deck.css`](../../modules/design/taste/src/ui/deck.css), [`TasteSourcesView.tsx`](../../modules/design/app/compose/views/TasteSourcesView.tsx), [`TasteView.tsx`](../../modules/design/app/compose/views/TasteView.tsx), [`queue-context.ts`](../../modules/design/taste/src/ui/queue-context.ts)
- **Selectors:** text `Waiting to rate`, name `Skip` (button), name `Exact rating, 1 to 5` (group), name `Keyboard shortcuts`, name `Just rated`, attr `data-armed`, attr `data-position`, attr `data-value`, text `Rating not confirmed`, text `Not saved`, name `Quick rating`, attr `data-actual`, text `Actual size`, text `Fit image`, text `Back to ${back.label}`
- **States:** Source handoffs queue the active subject. A reference can read its image after enqueue. Drag or choose a quick or exact rating. Skip removes the card without a rating. Busy or read-only state can pause choices. Just rated shows recent results. A failed or unconfirmed rating has distinct feedback. At Actual size, image navigation takes precedence over rating. Back to the sending section is available while its source is known
- **Keyboard:** Focus the deck image. Left rates 2, Right 4 and Up 5. Down or S skips. Number keys 1–5 choose an exact rating
- **Shared components:** Button
- **Evidence:** entry points, states and selectors derived from source (no check run): `unverified`

## Requests area

### Design Requests

`design.requests` · status **built** · evidence unverified

- **Entry points:** Design → Project tools → Requests or palette · Open in Requests from a saved mark · Live review → Open Requests · Runs → Back to request · Open the Design request linked to a Work card or return from Plan review
- **Destinations:** `requests`, `requests/requests`
- **Source:** [`View.tsx`](../../modules/design/app/sections/requests/View.tsx), [`Workbench.tsx`](../../modules/design/app/sections/requests/Workbench.tsx), [`RequestsView.tsx`](../../modules/design/requests/ui/RequestsView.tsx), [`RequestList.tsx`](../../modules/design/requests/ui/RequestList.tsx), [`RequestStepper.tsx`](../../modules/design/requests/ui/RequestStepper.tsx), [`requests.css`](../../modules/design/requests/ui/requests.css), [`request-page.css`](../../modules/design/app/sections/requests/request-page.css), [`design-module.ts`](../../modules/design/requests/design-module.ts), [`closure-views.tsx`](../../modules/design/app/compose/closure-views.tsx), [`annotation-request.ts`](../../modules/design/app/compose/annotation-request.ts), [`InteractiveReview.tsx`](../../modules/design/app/compose/views/InteractiveReview.tsx), [`ThreadHandoff.tsx`](../../modules/design/app/sections/requests/ThreadHandoff.tsx), [`review-plan.ts`](../../modules/design/app/compose/review-plan.ts), [`request-navigation.ts`](../../modules/design/app/compose/request-navigation.ts), [`review-destination.ts`](../../modules/design/app/compose/review-destination.ts), [`handoff.ts`](../../modules/design/app/sections/requests/handoff.ts), [`draft-lifecycle.ts`](../../modules/design/app/sections/requests/draft-lifecycle.ts), [`draft-save.ts`](../../modules/design/requests/src/draft-save.ts), [`quit-guard.ts`](../../apps/desktop/electron/quit-guard.ts), [`requests.ts`](../../modules/design/app/storage/requests.ts), [`request-source.tsx`](../../modules/design/app/compose/request-source.tsx), [`request-source.css`](../../modules/design/app/compose/request-source.css), [`DraftEditor.css`](../../modules/design/requests/ui/DraftEditor.css), [`DraftEditor.tsx`](../../modules/design/requests/ui/DraftEditor.tsx), [`thread-handoff.css`](../../modules/design/app/sections/requests/thread-handoff.css), [`DraftConflict.tsx`](../../modules/design/requests/ui/DraftConflict.tsx)
- **Selectors:** name `Requests` (region), name `Requests and returned work`, name `Request progress` (list), text `Requests unavailable`, text `No requests yet`, text `No frozen requests yet`, text `On this device`, text `Recovered after a restart`, text `Outcome unknown`, text `Opened read-only`, text `Draft not saved`, attr `data-status`, attr `data-position`, text `This draft isn’t available in this project`, text `Plan review`, text `Review handoff`, class `hqd-plan-review`, text `Prepare in Runs`, name `Inspect source` (button), name `Source preview` (dialog), name `Hide marks` (button), name `Back to draft` (button), name `Draft actions` (group), class `hqd-draft-actions`; name `Review saved version` (button); name `Use the saved version?` (dialog); name `Keep my edits` (button); name `Copy local draft` (button); name `Select local draft` (button); name `Discard my edits and use saved version` (button); class `hqr-recovery-versions`
- **States:** Requests and Returned tabs share a project-scoped list. Loaded requests must have sources belonging to that project. New sessions precede earlier requests sorted by recency. On entry an incoming review id for this project takes precedence over the remembered selection. An exact match is acknowledged and remembered. A missing incoming id shows a warning and Try again without opening another draft. Ordinary selection falls back to the first available row. The detail stepper covers draft, clarification, freeze and review. Runs uses the list filtered to frozen packets. Loading, no requests, unavailable, restart recovery, unknown outcome, read-only and unsaved draft states are distinct. Sample data remains session-only and simulation is labeled. An incoming Work link targets the owning project and request. Detail takes focus. A missing target never silently selects another request. Plan review opens linked capture in Work for an eligible saved draft. Review handoff prepares private text when the desktop supplies the capability. The dialog keeps external origin and destructive intent separate. A ready Dispatcher can be proposed. The qualified saved destination path freezes an exact reviewed packet before a separate confirmation in Runs. Manual copy and open remain distinct. Leaving the editor starts a pending save. Window close waits for the draft guard and keeps storage available on cancellation. Each window saves against its last observed draft revision. Competing changes preserve the stored draft. An uncertain acknowledgement requires matching readback before the editor can confirm it.. Inspect source shows the saved capture and the draft’s own marks after verifying the exact project and version. Switching sources or hiding marks does not attach an image or change the draft. Draft actions pair Review handoff and Plan review with the saved source. Review checks the recipient and text before sharing. Freeze request saves a fixed local copy and lists blockers separately. Samples omit connected actions. When Reconcile finds a competing saved version, compare both drafts. Copy the private local text or select it manually. Keep my edits and Escape retain the local changes. Explicit discard checks the saved revision again before replacing them
- **Keyboard:** Use tab controls and native row buttons. A missing draft allows explicit selection or Try again
- **Shared components:** Tabs, Button, InlineNotice, StateView
- **Evidence:** all journeys at this head (layout, keyboard, narrow, light/dark/system, native): `unverified` — existing map records the Design core journeys as unverified at the recovery head
- **See also:** [Design core recovery](design-core.md#views-and-states)

### Design to Work review

`design.plan-review` · status **built** · evidence unverified

- **Entry points:** Requests → saved named draft → Plan review → Work capture
- **Source:** [`View.tsx`](../../modules/design/app/sections/requests/View.tsx), [`Workbench.tsx`](../../modules/design/app/sections/requests/Workbench.tsx), [`review-plan.ts`](../../modules/design/app/compose/review-plan.ts), [`PresentationShell.tsx`](../../apps/desktop/src/PresentationShell.tsx), [`QuickCapture.tsx`](../../modules/work/capture/QuickCapture.tsx), [`review.ts`](../../modules/work/capture/review.ts), [`review.ts`](../../modules/work/references/review.ts)
- **Selectors:** text `Plan review`, text `Save this request before planning a review.`, text `Couldn’t verify the saved request.`, text `Create in Work`, text `Open card`, text `This draft isn’t available in this project`
- **States:** Requires an active durable Design project, matching sources and a saved request with no pending, recovered, unknown or read-only state. Verify the project, destination, freshness and exact saved revision. The shell passes a neutral Design request link with IDs and opaque revision. Draft text and attachments stay in Design. Work checks the current Planner for existing links before offering Create in Work. Back restores the request selection. A Work card link opens the request with an item return. Project changes invalidate pending destinations. An unavailable request stays explicit
- **Keyboard:** Tab to Plan review. Creating a linked card takes explicit activation in Work
- **Shared components:** ReviewPlanContext, WorkReviewContext, QuickCapture
- **Evidence:** Plan from one of several requests, cancel or create a linked card, follow its link and return in both directions: `unverified`

### Design request draft and freeze

`design.request-draft` · status **built** · evidence unverified

- **Entry points:** Requests → New request
- **Source:** [`NewRequest.tsx`](../../modules/design/app/sections/requests/NewRequest.tsx), [`SourceVersionPicker.tsx`](../../modules/design/requests/ui/SourceVersionPicker.tsx), [`DraftEditor.tsx`](../../modules/design/requests/ui/DraftEditor.tsx), [`GuardedButton.tsx`](../../modules/design/requests/ui/GuardedButton.tsx), [`model.ts`](../../modules/design/requests/ui/model.ts), [`requests.css`](../../modules/design/requests/ui/requests.css), [`closure-views.tsx`](../../modules/design/app/compose/closure-views.tsx), [`Workbench.tsx`](../../modules/design/app/sections/requests/Workbench.tsx), [`handoff.ts`](../../modules/design/app/sections/requests/handoff.ts), [`DraftConflict.tsx`](../../modules/design/requests/ui/DraftConflict.tsx), [`session.ts`](../../modules/design/requests/src/session.ts), [`draft-save.ts`](../../modules/design/requests/src/draft-save.ts)
- **Selectors:** text `New request`; text `Sources`; text `Destination`; text `Clarify`; text `Attachments`; text `Annotations`; text `Ask a clarifying question`; name `Why freezing is unavailable`; name `New clarifying question` (textbox); text `No version can start a request yet`; text `This project has no versions yet`; name `Source version` (radiogroup); text `Loading versions…`; text `No source revision yet`; text `Couldn't read this project's versions`; attr `data-privacy`; attr `data-resolved`; name `Full local draft` (textbox); name `Full saved draft` (textbox)
- **States:** New request loads current project versions grouped by view. A version without source revision stays focusable with its reason and cannot start a request. No versions offers Open Projects. No usable version explains the hold. A failed read offers Try again. An uncertain creation keeps the selection and calls for reconciliation. The draft references an exact saved version. Edit sources, destination, private attachments, annotations and clarifications before freezing. Freeze explains missing requirements and does not dispatch. A manual handoff requires an unassigned request without selected attachments or prior delivery. Bound destinations and existing receipts belong in Runs. The list and editor identify the saved view and version. Displayed save times include the Eastern zone abbreviation. A conflict preserves both texts for review. Choosing the newer draft never retries a write whose outcome is unknown. If another editor has revised and frozen this request, review both drafts before discarding local changes. A later change to the saved draft invalidates that choice
- **Shared components:** Button
- **Evidence:** entry points, states and selectors derived from source (no check run): `unverified`

### Design review handoff

`design.thread-handoff` · status **built** · evidence unverified

- **Entry points:** Requests → eligible draft → Review handoff when the workspace supplies a review host
- **Source:** [`View.tsx`](../../modules/design/app/sections/requests/View.tsx), [`ThreadHandoff.tsx`](../../modules/design/app/sections/requests/ThreadHandoff.tsx), [`handoff.ts`](../../modules/design/app/sections/requests/handoff.ts), [`closure-views.tsx`](../../modules/design/app/compose/closure-views.tsx), [`review.ts`](../../apps/desktop/electron/jones-code/review.ts)
- **Selectors:** text `Review handoff`, text `Dispatcher is ready`, text `Slot revision`, text `Choose another thread`, name `Jones Code project`, name `Thread to check`, text `Includes someone else’s feedback`, text `Could remove data or access`, text `Text to copy`, text `Freeze, copy and open thread`, text `Copy text only`, text `Back to destinations`, text `Freeze and copy text`, text `Copy and open thread`, text `Copy review text only`
- **States:** Read the proposed text, environment and destination. A ready Dispatcher with a matching slot revision can be suggested. Unbound, routing, needs reset or unverifiable status leaves no such suggestion. The downstream thread is unknown. Choose a verified saved thread or Choose another thread → Jones Code project → Thread to check. Dispatcher is available only through its ready slot. External feedback restricts the choice to Dispatcher or text only. Potential removal of data or access is flagged independently. An unassigned request needs resolved storage, no prior delivery and no selected attachments. Recheck sources and any target, freeze locally if needed, verify before copying and check the thread again at open. Changed choices, copy uncertainty, copied-only and unknown open outcomes have distinct notices. Copy text only leaves navigation to the user. Copy and open thread requests navigation with no private text in the link. Paste, review and send in Jones Code are separate actions. The Dispatcher text asks for a thread suggestion and approval before routing
- **Keyboard:** Tab through Destination, flags, read-only text and confirmation. Cancel or Escape closes an idle review
- **Shared components:** Portal, Dialog, Select
- **Evidence:** Review with a changed slot, ambiguous thread, unavailable clipboard and unknown open using isolated substitutes: `unverified`

### Design returned candidate review

`design.request-review` · status **built** · evidence unverified

- **Entry points:** Requests → Returned → open a return
- **Source:** [`ReviewScreen.tsx`](../../modules/design/requests/ui/ReviewScreen.tsx), [`GuardedButton.tsx`](../../modules/design/requests/ui/GuardedButton.tsx), [`model.ts`](../../modules/design/requests/ui/model.ts), [`requests.css`](../../modules/design/requests/ui/requests.css), [`closure-workspace.ts`](../../modules/design/app/compose/closure-workspace.ts), [`ReturnPacket.tsx`](../../modules/design/requests/ui/ReturnPacket.tsx)
- **Selectors:** text `Review returned candidate`, text `Returned candidate`, text `This return can't be reviewed here`, name `Provenance`, name `Returned artifacts` (list), text `Decision note`, text `Decision history`, text `Confirm`, text `Dispute`, text `Accept`, text `Revise`, text `Defer`, text `Reject`, class `hqr-claims`, attr `data-level`, attr `data-versionless`, text `Packet #`, text `No comparable version was returned.`
- **States:** The review lists provenance, returned artifacts and claims. The desktop composition supplies an unavailable notice for the before/after slot even when a comparable pair exists. A claim can be confirmed or disputed. Simulated and owner-reported returns carry notices. Unsupported returns explain why review is unavailable. A decision note and Accept, Revise, Defer or Reject append history. Reject starts no new draft or work. The review identifies the answered packet by sequence, frozen time and baseline. A versionless candidate can carry claims and artifacts without a comparison. Revise saves pending local edits before recording the decision. Its replacement uses the decision time when recovering an interrupted save
- **Shared components:** InlineNotice, Button
- **Evidence:** entry points, states and selectors derived from source (no check run): `unverified`
- **Note:** The reusable review accepts a Compare slot. A full comparison would need a different binding in the composition.

### Design Returned work

`design.returned` · status **built** · evidence unverified

- **Entry points:** Requests → Returned tab
- **Source:** [`ReturnedTab.tsx`](../../modules/design/app/sections/requests/ReturnedTab.tsx), [`ReturnChips.tsx`](../../modules/design/app/sections/requests/ReturnChips.tsx), [`ReturnsInbox.tsx`](../../modules/design/requests/ui/ReturnsInbox.tsx), [`ReturnedRow.tsx`](../../modules/design/requests/ui/ReturnedRow.tsx), [`ManualReturn.tsx`](../../modules/design/requests/ui/ManualReturn.tsx), [`requests.css`](../../modules/design/requests/ui/requests.css), [`ReturnPacket.tsx`](../../modules/design/requests/ui/ReturnPacket.tsx), [`ReturnedComparison.tsx`](../../modules/design/app/sections/requests/ReturnedComparison.tsx), [`returned-comparison.css`](../../modules/design/app/sections/requests/returned-comparison.css), [`returned-comparison.tsx`](../../modules/design/app/compose/returned-comparison.tsx), [`CompareView.tsx`](../../modules/design/app/compose/views/CompareView.tsx), [`session.ts`](../../modules/design/requests/src/session.ts), [`store.ts`](../../modules/design/requests/src/store.ts)
- **Selectors:** text `Returned work`, name `Return provenance` (list), text `Simulated`, text `Owner-reported`, text `Natively verified`, text `Agent-reported`, text `Record a manual return`, name `Manual return`, text `Frozen packet`, text `Unsaved text`, text `Save for packet #`, text `Manual return result unknown`, text `Reconcile`, attr `data-provenance`, attr `data-decision`, class `hqr-version-label`, name `Compare saved versions` (region), text `Compare with original`, name `Saved version to compare` (combobox)
- **States:** Project-wide inbox rows identify request, provenance, packet and decision. Manual entries remain owner-reported. Simulated, agent-reported and natively verified returns keep separate labels. Record a manual return lists frozen versions with intent, baseline, other source and mark counts, and freeze time. A preferred request sorts first. Multiple choices require explicit selection. A new alternative invalidates an automatic choice. Statements and optional artifact note stay separate by session, request, packet and digest. Missing packets, duplicates, invalid input and uncertain saves have holds. Reconcile unknown results before another attempt. Save for packet blocks future sends of that packet and leaves its delivery status unchanged. The original comes from the frozen packet. An explicitly bound capture must match. For an unbound return choose a saved version from the same project. Closing Compare preserves the review draft. An interrupted Revise can recover only from the checked input. A competing edit stays saved with a notice that the review was recorded. Recheck the draft before making a new decision
- **Keyboard:** Use the frozen packet radios, Tab to the statements and artifact note, then the numbered save action. Close returns to the trigger
- **Shared components:** StatusChip, Button
- **Evidence:** entry points, states and selectors derived from source (no check run): `unverified` · Choose between two frozen packets, switch with unsaved text, record the older return and reconcile a lost reply: `unverified`

### Design frozen packets and send

`design.request-packets` · status **built** · evidence unverified

- **Entry points:** Requests → Frozen packets (after freezing)
- **Source:** [`PacketHistory.tsx`](../../modules/design/requests/ui/PacketHistory.tsx), [`GuardedButton.tsx`](../../modules/design/requests/ui/GuardedButton.tsx), [`handoff.ts`](../../modules/design/requests/src/handoff.ts), [`confirmation.ts`](../../modules/design/connector/src/confirmation.ts), [`requests.css`](../../modules/design/requests/ui/requests.css), [`interactive-runtime.ts`](../../apps/desktop/src/interactive-runtime.ts), [`closure-workspace.ts`](../../modules/design/app/compose/closure-workspace.ts)
- **Selectors:** text `Frozen packets`; name `Confirm send` (button); name `Why sending is unavailable`; text `Handed to the connector`; text `Delivery is unknown`; attr `data-head`; attr `data-handoff`
- **States:** Frozen packet cards show content digest and handoff state. Opening a packet is a read. Send requires a connected, qualified destination and explicit confirmation. A disconnected connector or ineligible destination leaves a reason. Unknown delivery requires readback. The UI cannot infer successful delivery or safely repeat a send from that state. Manual clipboard handoff has separate controls in Requests. Recording a manual return prevents sending that packet
- **Shared components:** Button, InlineNotice
- **Evidence:** entry points, states and selectors derived from source (no check run): `unverified`

## Runs area

### Design Runs

`design.runs` · status **built** · evidence unverified

- **Entry points:** Design → Project tools → Runs or palette · Requests → frozen packet handoff
- **Destinations:** `runs`, `runs/connector`
- **Source:** [`View.tsx`](../../modules/design/app/sections/runs/View.tsx), [`RunsView.tsx`](../../modules/design/requests/ui/RunsView.tsx), [`pipeline.ts`](../../modules/design/app/sections/runs/pipeline.ts), [`verify-packet.ts`](../../modules/design/app/sections/runs/verify-packet.ts), [`ConnectorPanel.ts`](../../modules/design/connector/src/ConnectorPanel.ts), [`view-model.ts`](../../modules/design/connector/src/view-model.ts), [`connector.css`](../../modules/design/connector/src/connector.css), [`design-module.ts`](../../modules/design/connector/design-module.ts), [`closure-views.tsx`](../../modules/design/app/compose/closure-views.tsx), [`closure-workspace.ts`](../../modules/design/app/compose/closure-workspace.ts), [`interactive-runtime.ts`](../../apps/desktop/src/interactive-runtime.ts), [`pipeline-evidence.ts`](../../modules/design/app/sections/runs/pipeline-evidence.ts), [`request-navigation.ts`](../../modules/design/app/compose/request-navigation.ts), [`request-navigation-connector.ts`](../../modules/design/app/compose/request-navigation-connector.ts), [`review-destination.ts`](../../modules/design/app/compose/review-destination.ts), [`review-summary.css`](../../modules/design/app/sections/runs/review-summary.css)
- **Selectors:** name `Runs` (region); class `hq-connector`; name `Resolve unknown` (region); text `No frozen requests`; name `Frozen packets` (list); text `No frozen packets yet.`; text `Refresh status`; text `Back to request`; text `Host, model and digest`; text `Different host or model`; text `Delivery is unknown`; attr `role="note"`, name `Frozen feedback` (region)
- **States:** Only project requests with frozen packets appear. The empty state offers a route back to Requests. Packet cards show destination, reported time, timeline, stale status and host, model and digest details. Different host or model flags variance. Refresh status and Resolve unknown depend on connector readback. An unknown delivery stays ineligible for repeat send. Back to request returns to Requests. The desktop adapter starts disconnected and filters to delivery-qualified destinations. Neither a connector panel nor example simulation proves connectivity or dispatch. Connector returns require an exact request, packet, digest and destination, an accepted attempt and matching receipt, and a single decisive completed result with verified digest. Inconsistent source, model or qualification can leave an unknown status without a return. Packet navigation preserves project, request, revision and digest. Leaving the request clears confirmation. Queue admission, unknown delivery, Dispatcher review and downstream coding results remain distinct
- **Shared components:** Button, InlineNotice, StateView
- **Evidence:** all journeys at this head (layout, keyboard, narrow, light/dark/system, native): `unverified` — existing map records the Design core journeys as unverified at the recovery head · Inspect mismatched receipt, packet and evidence cases without retrying an uncertain delivery: `unverified` · Inspect a held receipt and a result for a different frozen version, then reconcile without resending: `unverified`
- **Note:** The section id is `connector` but its title is "Runs" (nav area `runs`).

## Interactive preview

### Design capture destination

`design.capture-destination` · status **built** · evidence unverified

- **Entry points:** Interactive project → eligible enrolled source → Save captures to
- **Source:** [`InteractivePanel.tsx`](../../modules/design/app/compose/views/InteractivePanel.tsx), [`SourceBinding.tsx`](../../modules/design/app/compose/views/SourceBinding.tsx), [`source-binding.ts`](../../modules/design/app/compose/source-binding.ts), [`interactive-workspace.ts`](../../modules/design/app/compose/interactive-workspace.ts), [`project-previews.ts`](../../modules/design/app/compose/project-previews.ts)
- **Selectors:** text `Save captures to`, text `Keep separate`, text `Link project`, text `Replace link`, text `Unlink project`, text `Missing project`, key `design/projects/source-bindings`
- **States:** Keep separate leaves captures with the source. Choose a saved project and use Link project, Replace link or Unlink project. Duplicate names include IDs. Earlier captures stay in place. A missing linked project requires replacement or unlinking. An unsaved choice blocks switching sources and other launches. Saving checks source identity and binding revision, then refreshes and reselects the source. Changed, unavailable or ambiguous reads require checking the destination before capture. Saved website links and project metadata links use other controls
- **Keyboard:** Escape in the changed selector restores the saved destination
- **Shared components:** InteractiveAction, SourceBinding
- **Evidence:** Pair to an existing project, reject a stale write, replace and unlink, then reopen earlier versions: `unverified`

### Design live preview workbench

`design.interactive-workbench` · status **built** · evidence unverified, verified

- **Entry points:** Projects → Interactive project, eligible source details or a saved website · Flows → Go to the live preview or Show this page in the live preview for a bound screen
- **Source:** [`InteractivePanel.tsx`](../../modules/design/app/compose/views/InteractivePanel.tsx), [`interactive-workbench.css`](../../modules/design/app/compose/views/interactive-workbench.css), [`interactive-workspace.ts`](../../modules/design/app/compose/interactive-workspace.ts), [`preview-frame.ts`](../../modules/design/app/compose/preview-frame.ts), [`preview-navigation.ts`](../../modules/design/app/compose/preview-navigation.ts), [`runtime-ports.ts`](../../modules/design/app/compose/runtime-ports.ts), [`interactive-runtime.ts`](../../apps/desktop/src/interactive-runtime.ts), [`ProjectsView.tsx`](../../modules/design/app/compose/views/ProjectsView.tsx), [`FlowsView.tsx`](../../modules/design/app/compose/views/FlowsView.tsx), [`host.ts`](../../apps/desktop/electron/preview/host.ts), [`status.ts`](../../apps/desktop/electron/preview/status.ts), [`source-binding.ts`](../../modules/design/app/compose/source-binding.ts), [`SourceBinding.tsx`](../../modules/design/app/compose/views/SourceBinding.tsx), [`interactive-drafts.ts`](../../modules/design/app/compose/interactive-drafts.ts), [`InteractiveDrafts.tsx`](../../modules/design/app/compose/views/InteractiveDrafts.tsx), [`review-close.ts`](../../modules/design/app/compose/review-close.ts), [`ReviewCloseBoundary.tsx`](../../modules/design/app/compose/ReviewCloseBoundary.tsx)
- **Selectors:** name `Live preview workbench` (region), name `Preview navigation and tools` (form), name `Preview route` (textbox), name `Preview viewport`, name `Annotation mode` (group), name `Review` (complementary), name `Host live preview surface`, attr `aria-label="Resume preview"`, name `Interactive source project` (combobox), name `Comment for next mark` (textbox), text `Not interactive`, text `Crashed`, attr `data-hq-overlay`, key `hq.design.last-explicit-preview.v1`, name `Interactive project` (region), name `Open live preview` (button), name `Refresh sources` (button), name `Resize preview` (combobox), name `Close preview` (button), name `Show preview` (button), text `Save captures to`, text `Saved preview unavailable.`, text `Saving captures to`
- **States:** Non-sample Projects shows the panel for an open session, external choices, catalog choices without an active project or a connection error. Flows can show it for a session, an eligible source or an error. Choose a grouped website or prototype and check the capture destination. Open live preview and Resume recheck the target and need desktop support. An unavailable bookmark retains its source identity. Missing, offline, conflicting and unavailable entries explain why. Back, Forward and Go navigate within the site. Resize preview reopens the current route at Phone, Tablet, Desktop or Wide. In-session page history is separate from the bookmark. The stage fits at up to 100%. Review sits beside it at 1180 px or when a narrower stage retains enough scale. Out-of-view, hidden, editing and overlay states hide the native surface. Browse is the default. Pick and Cite require both a qualified session and agent support. The desktop host gates normal enablement on macOS. Crashes require close and reopen. Unknown outcomes hold further operations. Unsent review and comment text belongs to its exact capture. The sample and missing revisions keep drafts in memory. Conflicts and uncertain writes preserve text for recovery. The visual editor reserves space for visible notifications so that Save and Undo remain separate targets. Closing flushes pending local review text for a saved workspace and source revision. The window stays open through confirmation. Review unsaved edits lets you copy unresolved text without sending it or replaying the write
- **Keyboard:** Tab through source, viewport and open controls. Enter submits the route and Escape restores it · Review capture and Show preview move focus between review and the workbench
- **Shared components:** Button, InlineNotice
- **Evidence:** native acceptance of candidate e9d98e6 on the staged packaged app (Electron 44.9.0, 1x display), against a real loopback gallery site and phone prototype: native bounds within 1 DIP of the DOM frame at five panel widths and two window heights, in-site link navigation, phone centring, HQ zoom 125%, scroll-to-pause and Show preview, Settings hiding and restoring one session, 200% text, keyboard order and aria-pressed: `verified` (historical) — Pick at a scaled (92%) frame failed twice in that run, and it found defects that were corrected in source afterwards and are unverified natively until rerun; it did not verify Capture, Pick or Cite at scaled frames; later UNPACKAGED builder qualification run on the repaired source, on the real site and a synthetic image-heavy page: Capture, Pick and Cite at 92%, 68% and 100% frames with repeated captures byte-identical, stable Pick context row, Show preview returning focus, review beside the frame at panel width 1006 and stacked at 760, a closed phone preview resuming at its frame: `verified` (historical) — unpackaged build and not the native acceptance run; the packaged app and a high-density display were not part of it; project-to-preview navigation, card-to-preview, domain return and restart: `unverified`
- **See also:** [Live preview workbench (existing map)](design-chrome-interactive.md#live-preview-workbench), [Native preview overlay fence](surfaces-overlays.md#native-preview-overlay-fence)

### Design live capture and comments

`design.interactive-capture` · status **built** · evidence unverified

- **Entry points:** Live preview workbench → Capture or Comment · Review → Mark capture
- **Source:** [`InteractivePanel.tsx`](../../modules/design/app/compose/views/InteractivePanel.tsx), [`InteractiveCapture.tsx`](../../modules/design/app/compose/views/InteractiveCapture.tsx), [`InteractiveReview.tsx`](../../modules/design/app/compose/views/InteractiveReview.tsx), [`interactive-workspace.ts`](../../modules/design/app/compose/interactive-workspace.ts), [`preview-frame.ts`](../../modules/design/app/compose/preview-frame.ts), [`capture-thumbnail.ts`](../../modules/design/app/compose/capture-thumbnail.ts), [`capture-persistence.ts`](../../modules/design/app/compose/capture-persistence.ts)
- **Selectors:** name `Capture` (button), name `Comment` (button), name `Mark capture` (button), name `Comment on capture` (region), name `Comment type` (group), name `Mark captured image` (button), name `Clear selection` (button), name `Save comment` (button), text `The project is saved, but this capture was not added.`, text `Mock up area`, text `Comment save outcome is unresolved`
- **States:** Capture checks the current session and digest. Source identity, revision, route, state, viewport, scroll and image digest identify the saved version. Identical versions are reused. A verified capture registers the source project or uses the chosen destination. Registration and version storage can fail separately. Check Projects before repeating an uncertain save. A bounded thumbnail depends on the stored image. Comment captures first. Mark capture uses the current saved image. The paused editor offers a Point or a Region by drag or two corners. Save comment requires a valid selection and text. Missing or mismatched image, changed frame, read-only comments and unresolved writes can block editing. Clear selection starts over. Save or Cancel returns to review. A complete Region offers Mock up area. The visual editor starts with the selected rectangle and note. A lost comment save reply can be resolved by one read of the expected next revision with the same content and current draft. If unresolved, reopen the capture to check comments. When a live page changes during Mock up area, the original region note remains separate. Copy the visual text and explicitly discard the unfinished mockup before starting again
- **Keyboard:** Arrows move one unit or 20 with Shift. Enter or Space chooses a point or corner. Escape clears selection
- **Shared components:** Button, InteractiveAction
- **Evidence:** entry points, states and selectors derived from source (no check run): `unverified`

### Design visual edit

`design.visual-edit` · status **built** · evidence unverified

- **Entry points:** Live preview → capture → Review → Visual edit · Comment on capture → Region → Mock up area · Saved screen review → Visual edit or Edit mockup
- **Source:** [`InteractiveReview.tsx`](../../modules/design/app/compose/views/InteractiveReview.tsx), [`InteractiveEdit.tsx`](../../modules/design/app/compose/views/InteractiveEdit.tsx), [`InteractiveEditFields.tsx`](../../modules/design/app/compose/views/InteractiveEditFields.tsx), [`InteractiveEditStage.tsx`](../../modules/design/app/compose/views/InteractiveEditStage.tsx), [`visual-edits.ts`](../../modules/design/app/compose/visual-edits.ts), [`InteractiveEdit.css`](../../modules/design/app/compose/views/InteractiveEdit.css), [`InteractiveCapture.tsx`](../../modules/design/app/compose/views/InteractiveCapture.tsx), [`SavedVisualEdit.tsx`](../../modules/design/app/compose/views/SavedVisualEdit.tsx), [`AnnotationsView.tsx`](../../modules/design/app/compose/views/AnnotationsView.tsx), [`ScreenActions.tsx`](../../modules/design/app/compose/views/ScreenActions.tsx), [`CanvasView.tsx`](../../modules/design/app/compose/views/CanvasView.tsx), [`InteractivePanel.tsx`](../../modules/design/app/compose/views/InteractivePanel.tsx)
- **Selectors:** name `Edit captured image`, name `Visual edit properties`, name `Replacement text`, name `Mockup zoom`, name `Compare capture`, text `Save visual edit`, text `Update visual edit`, text `Discard draft`, text `Match source area`, text `Mock up area`, text `Visual edit`, text `Edit mockup`; name `Keep editing` (button); class `hqw-edit-fields`
- **States:** Draw or select an area on the captured image. Set replacement text, alignment, weight, fill, text color, radius and position in document pixels. Sample from the original and compare Original and Mockup at fit, 100% or 200%. Save visual edit records a version-bound region comment. Reopening updates its note while retaining the original anchor and inclusion choice. The site and capture stay unchanged. Missing pixels, incomplete input, a changed capture or a held save can block edits. A dirty close offers Keep editing or Discard draft. Open from a saved capture without a live connection. A plain region can seed a new mockup without overwriting the comment. Reopening an existing mockup keeps its original region and targets one note. An explicit Canvas action opens a blank mockup once after the saved image and version are verified. A retry cannot launch a stale editor. Quit holds a changed mockup open, including a partial field or a save still in progress. Save the edit or choose Cancel and confirm Discard draft before quitting again. A failed write keeps its recovery controls. If the source changes, Save is unavailable. The replacement and comment stay selectable and read-only. Quit remains paused until an explicit discard
- **Keyboard:** Arrows move, Option+arrows resize and Shift steps by 10 px. Enter or Space acts on the board. Escape cancels a pending corner or drag. Undo and Redo have buttons
- **Shared components:** Dialog, SegmentedControl, TextArea
- **Evidence:** Create, compare, save and reopen a visual comment, then change the capture and check the stale draft: `unverified`

### Design live capture review

`design.interactive-review` · status **built** · evidence unverified

- **Entry points:** Live preview → Review capture · Comment editor → Save comment or Cancel · Review → Visual edit or Edit mockup on a saved visual comment
- **Source:** [`InteractiveReview.tsx`](../../modules/design/app/compose/views/InteractiveReview.tsx), [`InteractivePanel.tsx`](../../modules/design/app/compose/views/InteractivePanel.tsx), [`interactive-workspace.ts`](../../modules/design/app/compose/interactive-workspace.ts), [`interactive-authoring.ts`](../../modules/design/app/compose/interactive-authoring.ts), [`preview-navigation.ts`](../../modules/design/app/compose/preview-navigation.ts), [`InteractiveDrafts.tsx`](../../modules/design/app/compose/views/InteractiveDrafts.tsx)
- **Selectors:** name `Review` (complementary), name `Back to preview` (button), name `Add screen to flow` (button), name `Captured flow` (region), name `Open flow` (button), name `Check anchors` (button), name `Change proposal` (textbox), name `Use for this capture` (button), name `Save unsent request` (button), name `Open Requests` (button), text `Visual edit`, text `Edit mockup`; name `I checked, resume editing` (button); name `Clear draft` (button)
- **States:** Before capture, review explains prerequisites. A saved version can be added to the project flow once. Open flow selects that item. Available screen locations can navigate the session. Edit, revisit, remove, undo or redo a comment. Filter by revisit and choose which matching comments to include. Check anchors appears for Pick or Cite marks. Review the capture reference and included comments. An earlier description needs confirmation for a changed capture. Saving requires the current version, source revision, completed edits and nonempty description. Save unsent request writes a local draft with references. Open Requests sets project context and selects the receipt only for its matching version. Neither action sends work. Visual edit needs a loaded image, writable comments and no unfinished note edit. Edit mockup reopens a saved visual comment. Check Requests before resuming a pending proposal. Its reserved ID belongs to the capture, selected comments and description. Restoring that proposal can recover the original request. Copy any divergent text before clearing. An older pending proposal without an ID requires manual inspection. A new mockup from a region protects its own changes during Quit. Saving clears only the region draft that opened it. A newer region comment stays available. The open mockup belongs to its saved image and original project writer. A page change or a closed preview leaves the mockup open and prevents saving to a different screen
- **Keyboard:** Tab through review actions. Space toggles inclusion. Back to preview restores the workbench
- **Shared components:** Button, InteractiveAction
- **Evidence:** entry points, states and selectors derived from source (no check run): `unverified` · Save a mockup, check inclusion after editing and inspect its unsent proposal: `unverified`
