# HQ UI map

Start here before changing HQ UI. Use the surface cards to trace an entry point to its source, states, keyboard paths, selectors and shared components. HQ owns this inventory and its fixture and evidence notes. Reusable guidance lives in the
[Frontend-Development UI view-map guide](https://github.com/Jones-Systems/Frontend-Development/blob/main/docs/guides/ui-view-maps.md)
and [layout guide](https://github.com/Jones-Systems/Frontend-Development/blob/main/docs/guides/website-layout-and-verification.md).
Those links require access to that private repository; its content is not copied here.

**Source inventory.** This inventory follows the desktop source through `6cbd8dce`. See [isolated desktop trials](../work-notes/hq-studio.md#native-checkpoints) for the exact versions tested. It extends the `d8dc80c6` inventory of `e89a0897`. Current journeys are unverified. Earlier observations apply only to their named candidates. See [Evidence](#evidence).

First identify the host. [Desktop navigation](navigation.md) owns the shared rail. The [restricted browser preview](surfaces-shell.md#restricted-browser-preview) starts in Work and substitutes unavailable pages for Design and Wiki. The opt-in [Design sample](surfaces-design.md#design-sample-workspace) is an in-memory project experience. The [live workbench](design-chrome-interactive.md#live-preview-workbench) needs a supported desktop host and a usable source. A saved website address alone establishes neither hosting nor availability.

## Follow a project through HQ

| Start | Continue | Check before proceeding |
| --- | --- | --- |
| [Projects & Jones](settings-data-sources.md#one-local-catalog-separate-sources) | Inspect the [enrolled catalog](surfaces-design.md#design-enrolled-project-catalog), then choose a [capture destination](surfaces-design.md#design-capture-destination) | A saved snapshot can outlive access to its source. Confirm the destination before opening a preview. |
| [Quick Open](navigation.md#find-saved-work) | Pick a version, [place it or play it](design-core.md#work-from-a-saved-screen), then inspect the [flow map](surfaces-design.md#design-flows-board-view) | Check the version and image before adding marks or changing a saved flow. |
| [Live capture](design-chrome-interactive.md#live-preview-workbench) | Try a [visual edit](surfaces-design.md#design-visual-edit), compare versions and prepare a draft | A mockup is a comment on saved pixels. The website stays unchanged. |
| [Requests](design-core.md#review-a-request) | [Plan review in Work](work.md#plan-a-design-review), [review a handoff](surfaces-design.md#design-review-handoff) or [record a return](surfaces-design.md#design-returned-work) | Each has its own confirmation and recovery path. Navigation, copying and recording a return never establish delivery. |
| [Inspiration](references.md#bring-in-a-packet) | Check a local packet, inspect a reference and [rate a design](references.md#rate-a-design) | Check permission, project and rating scope separately. |
| [Work](work.md#plan-a-week) or [Social](social-calendar.md#calendar-to-library) | Schedule a card or draft, open its details and return | The same time grid serves different stores and capabilities. |

## Index

### Surface cards (one per surface, by domain)

| File | Covers |
| --- | --- |
| [surfaces-shell.md](surfaces-shell.md) | Desktop and restricted preview, title bar, rail, navigation sheet, splitters, palette, return, status, shortcuts, Getting started and shared kit consumers |
| [surfaces-settings.md](surfaces-settings.md) | Overview, Social & Work, Local Wiki, Projects & Jones, Appearance including light and dark editors, and Updates |
| [surfaces-overlays.md](surfaces-overlays.md) | Dialogs, popovers, viewers, drawers, calendar choices and the native preview fence |
| [surfaces-design.md](surfaces-design.md) | Projects and sources, sample, live capture and review, Canvas, Flows, Compare, Feedback, References, Taste, Components, Discovery, Imports, Requests and Runs |
| [surfaces-social.md](surfaces-social.md) | Brand, Overview, Sources, Workbenches, Library, composer, Calendar layouts, undated drafts, Run history and Channels |
| [surfaces-work.md](surfaces-work.md) | Navigation, boards, Weekly plan and list aliases, Calendar, other planning views, capture, recovery, item detail, Planner settings and export |
| [surfaces-wiki.md](surfaces-wiki.md) | Setup, repositories, history, Home, topics, search, reading, Page graph, Work lookup and return |

### Machine-readable registry

[`registry.json`](registry.json) holds the same surfaces as data (see [Using the registry](#using-the-registry)).

### Detailed notes and recorded evidence

| Note | Known entry points | Coverage |
| --- | --- | --- |
| [References library and composed section](references.md) | Inspiration → References, local packet import, saved links, screenshots, collections, lightbox and Taste | Composed and harness paths, earlier synthetic observations |
| [Reference graph](reference-graph.md) | Populated graph, subject details, ordered flow viewer, standalone and combined fixtures | Empty and partial states, earlier fixture checks |
| [Design core screens](design-core.md) | Projects, folders, saved screens, Canvas, Flows, Compare, Feedback, Requests, returns and Runs | Source paths, selection and action boundaries |
| [Design routes and hosted chrome](design-chrome.md) | Rail, Quick Open, saved selection, layout and item destinations | Route precedence, session state and standalone controls |
| [Interactive controls](design-chrome-interactive.md) | Projects or Flows → pair, preview, mark, mock up and prepare an unsent request | Desktop prerequisites and historical observations |
| [Shared disclosure navigation](navigation.md) | Desktop rail, narrow Navigation and kit exports | Mounted consumers and independent kit variants |
| [Shared panels](panels.md) | Settings, Design, shell splitters and separate kit fixtures | Ownership and unverified layouts |
| [Work presentation](work.md) | Board, Weekly plan, Calendar, Design review, capture and recovery | Planning effects and earlier fixture observations |
| [Social calendar and empty state](social-calendar.md) | Calendar to Library, planning and recovery dialogs | Capability checks and earlier fixture observations |
| [Settings appearance](settings-appearance.md) | Appearance, preset picker, dark and light overrides | Selection, contrast and reset |
| [Settings data sources](settings-data-sources.md) | Settings, source status, category and named row commands | Setup, recovery and local source controls |
| [Settings updates](settings-updates.md) | Updates category and named settings commands | Source behavior and limits of native evidence |
| [Wiki reading and discovery](wiki.md) | Rail, Go to, search, reader, graph, Work references | Status checks, scoped history and return paths |
| [Getting started panel](getting-started.md) | First launch, rail, Settings Overview, palette or `hq-show-welcome` | Current source and historical captures |

The cards describe the current source paths. Use the detailed notes for fixture prerequisites, recovery points and the scope of earlier observations.

## Using the registry

`registry.json` (schema `hq.ui-map.registry/v1`) is one object: `schema`, `about`, `evidenceStates`, `statuses`, `domains` and `surfaces`. Each surface has:

| Field | Meaning |
| --- | --- |
| `id` | Stable id, `<area>.<name>` (for example `work.status-board`) |
| `title`, `domain`, `status` | Display name; `shell`, `shared`, `settings`, `overlay`, `design`, `social`, `work` or `wiki`; `built`, `partial` or `not-built` |
| `doc` | `<file>.md#<heading anchor>` of its card |
| `entry`, `destinations`, `keyboard`, `shared` | How it is reached, the module-local route strings it accepts, key paths, shared components consumed |
| `sources` | Repo-relative files that own it (these must exist) |
| `selectors` | `{kind, value, role?, in?}`: `kind` is `name` (accessible name; `role` where confirmed), `attr`, `class`, `text`, `route` or `storage`; `value` appears verbatim in `in` (default: the surface's `sources`) |
| `states` | Empty, loading, error, offline, unavailable, unknown, busy and other states found in source |
| `covers` | Code-side ids this surface claims (below) |
| `evidence` | `{journey, state, historical?, note?, ref?}` entries |

To find what to change for a UI request: look the surface up by title or `entry`, open its `sources`, and use `selectors` to locate the markup or write a test. A selector is a stable handle, not a guarantee of behaviour. Example, listing every `not-built` or `partial` surface:

```sh
node -e "const r=require('./docs/ui-map/registry.json');for(const s of r.surfaces)if(s.status!=='built')console.log(s.status,s.id,s.doc)"
```

**Code ids.** The check reads these lists from the code itself and requires each id to be claimed in exactly one surface's `covers`:

| Id | Source of truth |
| --- | --- |
| `domain:<id>` | `DOMAIN_IDS` in `packages/contracts/src/index.ts` |
| `design-nav:<id>` | `DESIGN_NAV_IDS` in `modules/design/ui/contract.ts` |
| `design-section:<id>` | The Design registry built from `modules/design/*/design-module.ts` (`import.meta.glob`) |
| `design-view:<section>:<view>` | Each section's declared `subRoutes` (fixed ids, plus `item` when `itemPrefix` is declared) |
| `settings-category:<id>` | `CATEGORIES` in `apps/desktop/src/settings/categories.ts` |
| `social-section:<id>` | `SOCIAL_SECTIONS` in `modules/social/nav/routes.ts` (read as text, because importing it evaluates the whole Social UI) |
| `work-page:<id>` | The keys of `PAGE_LABELS` in `modules/work/nav/routes.ts` |
| `wiki-namespace:<id>` | `NAMESPACES` in `modules/wiki/contract/src/namespace.ts` |

## Keeping the map current

**Rule: any UI change updates its map entries and the registry in the same pull request. The drift check enforces the parts it can.** In practice:

- Adding, removing or renaming a surface, entry point, selector, state or key path: edit its card in `surfaces-*.md` and its entry in `registry.json` together.
- Adding a Design section directory, Design area or sub-view, a Settings category, a Social section, a Work page, a Wiki namespace or a domain: add a surface (or extend one) whose `covers` claims the new id. Removing one: remove its claim.
- Renaming a class, accessible name, `data-*` attribute, title, route or storage key that a card lists: update the selector in both places.
- Adding a markdown file to `docs/ui-map/`: link it from this README.
- Changed source makes recorded evidence for that surface historical (`"historical": true`); never raise an evidence state without running the check it names, and record failures separately.

The [drift guard](../../apps/desktop/src/ui-map/check.ts) runs through [the UI map test](../../apps/desktop/src/ui-map/ui-map.test.ts) in the root Vitest node project. Its focused invocation is

```sh
npx vitest run --project node apps/desktop/src/ui-map
```

The guard reports any of the following conditions.

1. A registry source file is missing.
2. A selector literal no longer occurs in its named source files.
3. A code id is missing, stale or claimed more than once.
4. A registry entry is malformed, or its card or heading anchor is missing.
5. The README omits a Markdown file or the registry.
6. A relative link or heading anchor in this directory is broken.

The guard checks source strings and declarations. It cannot establish a rendered accessible name, reachable state, correct entry path or working keyboard behavior. Review those with the owning code and qualify the relevant journey separately.

## Common setup and boundaries

Run from the HQ repository root on an isolated task branch. Use the committed
npm workspace install (`npm ci` when absent), a supported Node version (CI uses
Node 24.19), and fresh local capacity admission before checks. Do not run two
harnesses that own the same port together; every harness uses `strictPort`:

| Port | Harnesses and previews that own it |
| --- | --- |
| 4173 | `npm run preview` (built renderer, synthetic fallback) |
| 5173 | `npm run dev:web` (Vite renderer) |
| 4184 | Work evidence page (`modules/work/views/evidence`), Social content preview |
| 4189 | `@hq/ui` references preview, Social navigation preview |
| 5187 | Canvas harness, Taste preview |
| 5191 | References harness (combined and graph pages), Design UI harness |
| 5199 | Projects harness, Wiki UI harness |
| 4183, 4185, 4187, 4197, 4198, 5179, 5183, 5194, 5197 | `@hq/ui` kit; Work board; Social workbench; Work references; Work export; Requests; Compare demo; Components; Design integration preview |

The [References recipe](references.md#combined-synthetic-recipe) starts from
owned in-memory fixtures, with no account, preload bridge or real store. Read
its readiness and reset instructions before capturing. The real built app can be driven with
`tools/dev-preview` ([dev-preview.md](../dev-preview.md)); the surface cards' selectors are what to look for. Keep browser captures,
logs and candidate manifests in task-owned evidence storage outside this public
repository. Capture owners retain needed evidence and stop only their own
server/session; never clear a shared browser profile or delete shared storage.

## Evidence

Evidence states are per journey: `unverified` (source discovery only), `verified`
(the named check ran and met its expectation), `blocked` (a named prerequisite
prevented it), or `inconclusive` (an attempt could not establish a result).
Record failures separately. Bind results to source/candidate, URL and state,
viewport/container widths, text settings, browser/harness, date and private
artifact location. A changed candidate makes earlier observations historical.
Native Electron and real-store/preload journeys remain unverified here.

## Shared consumers

- The [desktop rail](navigation.md) uses shared disclosure navigation. Settings owns its own panels. The [panel map](panels.md) distinguishes those controls from kit exports and the Design inspector.
- [SecondaryPanel](../../modules/design/ui/src/secondary-panels.tsx) serves [graph subject details](../../modules/design/references/ui/ReferenceGraphView.tsx) and the [Canvas fallback](../../modules/design/canvas/src/view/CanvasWorkspace.tsx) when the inspector slot is absent. The library and flow lightboxes use [ScreenViewer](../../modules/design/references/ui/ScreenViewer.tsx).
- The [shared time grid](surfaces-shell.md#shared-time-grid) has separate Work and Social save paths. [Reference return](surfaces-shell.md#return-pill-and-reference-navigation) belongs to the shell. A check of one consumer leaves the others unverified.

## Explicit non-claims

- No card, selector or registry entry was exercised against the running app for this map; new journeys are unverified and earlier results remain historical. A selector check proves a string exists in source, not that the element renders or is reachable.
- Native Electron journeys, real stores, the preload bridge, assistive-technology behaviour and layout at any width are not claimed by the map unless an evidence entry says so.
- The map does not describe visual design; layout designs live in `docs/design/` and module design notes.
- Prose in `states`, `entry` and `keyboard` was read from source and is reviewed, not enforced; only the items in [Keeping the map current](#keeping-the-map-current) are checked.
