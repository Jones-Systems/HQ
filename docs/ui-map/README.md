# HQ UI map

Start here before changing any HQ UI. This is the project-owned map of every surface the app renders: where it is entered from, which files own it, the stable handles (accessible names, `data-*` attributes, CSS class scopes, text, routes, storage keys) that tests and agents can find it by, its states, keyboard paths, shared components and the evidence recorded for it. It is derived from source, and a fast check (below) fails when it drifts from the code. HQ owns the entry points, fixtures and observations; reusable practice lives in the maintained
[Frontend-Development UI view-map guide](https://github.com/Jones-Systems/Frontend-Development/blob/main/docs/guides/ui-view-maps.md)
and [layout guide](https://github.com/Jones-Systems/Frontend-Development/blob/main/docs/guides/website-layout-and-verification.md).
Those links require access to that private repository; its content is not copied here.

**Complete means mapped, not verified.** Every surface in source has a card and a registry entry, including partial and not-built ones. No card was upgraded by running a check: evidence states are only what earlier work recorded, and an observation from an earlier candidate is marked historical. See [Evidence](#evidence).

## Index

### Surface cards (one per surface, by domain)

| File | Covers |
| --- | --- |
| [surfaces-shell.md](surfaces-shell.md) | The HQ shell (frame, top bar, project switcher, sources status, appearance control, rail and splitter, command palette, return pill, toasts, getting started, shortcuts) and shared `@hq/ui` components (splitter, panels, disclosure navigation, time grid, feedback primitives, dialog/menu/tabs, form controls, tooltip/popover/sheet, command registry) |
| [surfaces-settings.md](surfaces-settings.md) | The Settings page and its six categories: Overview, Social & Work, Local Wiki, Projects & Jones, Appearance (with the dark palette editor) and Updates |
| [surfaces-overlays.md](surfaces-overlays.md) | Dialogs, popovers, lightboxes and the native preview overlay fence, with their triggers |
| [surfaces-design.md](surfaces-design.md) | Design chrome, section registry and routes, and every section and sub-view: Projects, Discovery, References (library, collections, graph, screenshot import), Components, Flows, Canvas, Compare, Annotations, Taste, Requests (draft, returned, packets), Imports, Runs and the live preview workbench; partial and not-built layouts are listed with what is missing |
| [surfaces-social.md](surfaces-social.md) | Social frame, sidebar, brand switcher, sync pill and every section (Overview, Sources, Workbenches, Library and composer, Calendar Month/Week/Day/Agenda and the undated tray, Run history, Channels) |
| [surfaces-work.md](surfaces-work.md) | Work frame, navigation, filter bar and capture, every view and board (Glance, List, Calendar, Timeline, Review, Archive, Status board, By date, Plan week, the reserved Weekly plan), card detail, capture, Planner settings and export |
| [surfaces-wiki.md](surfaces-wiki.md) | Wiki frame, setup gate, top bar and history, Home, topics, search, reader and failure states |

### Machine-readable registry

[`registry.json`](registry.json) holds the same surfaces as data (see [Using the registry](#using-the-registry)).

### Detailed notes and recorded evidence (kept as they were recorded)

| Note | Known entry points | Coverage |
| --- | --- | --- |
| [References library and composed section](references.md) | Design → Resources → References; restored `resources/references` destination; command palette; reference navigation; combined synthetic harness; integration preview library | Source discovery plus explicitly recorded synthetic checks |
| [Reference graph](reference-graph.md) | Nonempty graph inside References; graph-only harness; combined synthetic harness | Source discovery plus explicitly recorded synthetic checks |
| [Design core screens](design-core.md) | Projects, Canvas, Compare, Annotations, Requests/Returned and Runs; restored destinations and palette | Recovery source inventory; all current-head journeys unverified |
| [Design sub-routes, section payload and hosted chrome](design-chrome.md) | Section sub-views (`resources/components/…`, `resources/flows/…`, `review/compare/…`), section payload, module-navigation host | Source and test map; Components, Flows and Compare read their sub-views, other sections ignore them |
| [Design chrome and Interactive controls](design-chrome-interactive.md) | Desktop Design → Projects; existing synthetic fallback | Bounded rail, sidebar and control geometry checks; native acceptance of one candidate for the live preview workbench |
| [Shared disclosure navigation](navigation.md) | `@hq/ui` package exports (no production consumer yet) | Source-only |
| [Shared panels](panels.md) | `@hq/ui` package exports (no production consumer yet) | Source-only |
| [Work presentation](work.md) | Work domain, status board and planning calendar; existing evidence harness | Synthetic gutters, empty state, scroll and calendar checks |
| [Social calendar and empty state](social-calendar.md) | Social Calendar/Library; shared evidence harness | Synthetic calendar parity and representative StateView checks |
| [Settings › Appearance and dark palettes](settings-appearance.md) | Rail → Settings → Appearance; `hq-open-settings` with `appearance` | Source discovery; unit and App journey tests added, results recorded at integration |
| [Settings data sources](settings-data-sources.md) | Rail → Settings; Sources summary targets; category navigation | Source discovery; recovered candidate tests and UI evidence unverified |
| [Settings → Updates](settings-updates.md) | Rail → Settings → Updates; category selection from existing Settings entry points | Source discovery and synthetic checks authored; runtime and native evidence recorded separately |
| [Wiki reading and discovery](wiki.md) | Wiki rail, palette sections/search, Wiki reference targets, restored logical destinations | Recovery source inventory; all current-head journeys unverified |
| [Getting started panel](getting-started.md) | First launch in any domain; `hq-show-welcome`; the shell's bottom-left workspace corner | Source discovery, unit and component tests, and real-app captures; native and assistive-technology journeys unverified |

The surface cards summarise these notes and link to them; where a note and the source disagree, the card states the source truth and says so.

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

The check is `apps/desktop/src/ui-map/ui-map.test.ts` with its pure helper `check.ts`. It runs in the repository's root Vitest `node` project (`apps/desktop/**/*.test.ts`), so the existing `vitest run` in the Foundation workflow and the `hq-root-build` check group already run it; no configuration is involved. It finishes in a fraction of a second (the only import cost is the Design section registry). To run it alone:

```sh
npx vitest run --project node apps/desktop/src/ui-map
```

It fails when:

1. a registry source file is missing;
2. a listed selector string no longer appears in the source files it names;
3. a code id above (domain, Design area, section or sub-view, Settings category, Social section, Work page, Wiki namespace) is not claimed by any surface, is claimed twice, or a claimed id no longer exists in code;
4. a surface's card or heading anchor is missing from its doc, or the registry is malformed;
5. a markdown file in this directory is not linked from this README;
6. a relative link or heading anchor in this directory's markdown is broken.

Negative tests in the same file prove each failure is caught. The check does not run the app, so it cannot tell whether a state or key path described in prose is still true; review those when you touch the source.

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

[SecondaryPanel](../../modules/design/ui/src/secondary-panels.tsx) supplies
References collections, reference details and graph subject details. Known
other consumers are [CanvasWorkspace](../../modules/design/canvas/src/view/CanvasWorkspace.tsx)
(`canvas-inspector`) and [ComponentsWorkspace](../../modules/design/components/ui/ComponentsWorkspace.tsx)
(`component-catalog`, `component-props`). Buttons, IconButton and StatusChip
come from [the shared UI kit](../../packages/hq-ui/src/index.ts); a shared component's presence is not evidence that all its consumers were checked. Each card lists the shared components it consumes.

## Explicit non-claims

- No card, selector or registry entry was exercised against the running app for this map; evidence states are unchanged from what was recorded. A selector check proves a string exists in source, not that the element renders or is reachable.
- Native Electron journeys, real stores, the preload bridge, assistive-technology behaviour and layout at any width are not claimed by the map unless an evidence entry says so.
- The map does not describe visual design; layout designs live in `docs/design/` and module design notes.
- Prose in `states`, `entry` and `keyboard` was read from source and is reviewed, not enforced; only the items in [Keeping the map current](#keeping-the-map-current) are checked.
