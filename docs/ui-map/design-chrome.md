# Design sub-routes, section payload and hosted chrome

The desktop [composition](../../modules/design/app/index.ts) binds a navigation
source, session and project scope to [Design chrome](../../modules/design/ui/src/view/DesignChrome.tsx).
The [shell](../../apps/desktop/src/PresentationShell.tsx) observes that binding
and provides the shared navigation, header and command registry. This describes
the source. Desktop navigation and restoration have no new execution evidence here.

## Routes

`parseDestination(destination, subRoutes?)` and `formatDestination(location)`
in [navigation.ts](../../modules/design/ui/src/navigation.ts). A location is
`{ nav, section, sub? }`. Two-segment routes parse as before and carry no `sub`.

| Area / section | Destination | Fixed views |
| --- | --- | --- |
| Review / Compare | `review/compare/<view>` | `strip`, `before-after`, `swipe`, `matrix` |
| Resources / Flows | `resources/flows/<view>` | `player`, `storyboards`, `outline`, `board` |
| Resources / Flows | `resources/flows/item/<encodeURIComponent(id)>` | saved flow from Canvas, captured flow review or the library |
| Resources / Components | `resources/components/<view>` | `tokens`, `motion` |
| Resources / Components | `resources/components/item/<encodeURIComponent(id)>` | one library entry |

A section declares its views in its own `design-module.ts` (`subRoutes`: `fixed`,
`navChildren`, optional `itemPrefix: 'item'`), so the registry, not a central
list, decides what is valid. The `item/` prefix keeps a component named
`tokens` (`item/tokens`) distinct from the fixed Tokens view. Only the canonical
encoding is accepted, so every parsed destination formats back to the same
string. An invalid third segment, malformed encoding or a destination over 512
characters leaves the same section with `sub: null`; an invalid section with
extra segments still falls back to Projects. `parseDestination` without a lookup
never keeps a third segment, so older callers see no new route.

[Route resolution](../../modules/design/ui/src/nav-source.ts) uses an explicit
valid view, then a valid remembered view for the project and section, then a
default. Flows defaults to Player, Compare to Strip and Components to its
library. `subExplicit` lets a section distinguish a requested item from a
remembered one. An explicit missing flow warns and leaves the selection empty.

Resolution alone does not rewrite a destination. An explicit rail, palette or
section choice can record a section and view through
[host navigation](../../modules/design/ui/src/host-navigation.ts) or
`navigateSub`. Flow screen memory also records project, flow and screen.
A sample has a separate in-memory navigation source until Leave sample.

The [project resume preference](../../modules/design/app/compose/project-resume.ts)
uses `hq.design.continue.v1:` with a scope id. Projects checks the local
registry, view and version before offering **Continue**. Canvas keeps camera
and selection under `hq.design.board-position.v1:` per project. Neither opens
a preview. [Resume preview](design-chrome-interactive.md#project-to-preview-navigation)
uses a separate source bookmark.

## Section payload

[section-payload.ts](../../modules/design/ui/src/section-payload.ts) is the one
owner of a section's slot in the chrome session. A section with sub-routes keeps
`{ v: 1, view, data }` there; the session schema, key and bounds are unchanged.
Legacy section state is read as `data` and wrapped, never discarded, the first
time a view is remembered. Writes are read-modify-write. A payload with `v` above
1 is read-only: the section still reads its data, writes are refused, and a chosen
view is kept in memory for the session (at most 256 views). A section without
sub-routes keeps its raw slot untouched. The handle a section receives reaches
`data` only; a stored `null` data value reads back as `undefined`. Held and
unavailable storage behave as before, with the choice kept in memory.

## Navigation source

`createDesignNavSource` supplies a `DomainNavSource`. The desktop
[module binding](../../apps/desktop/src/modules.tsx) requests the project-first
composition. The shell reads `designNavigation` on the component and
[projects the registry tree](../../apps/desktop/src/navigation/primary.ts)
into five primary destinations plus Inspiration and Project tools.

- `getSnapshot(projectId)`: one immutable tree. Areas (`area:<nav>`, destination
  the bare area), their sections (`section:<id>`) and, where `navChildren` is true,
  the fixed views (`view:<section>:<view>`). No Library level is invented, Flows
  has no children, Components has Tokens and Motion only.
- `currentId(projectId, destination)`: applies the precedence above. A fixed-view
  destination selects its leaf; an item view selects its section; a bare area
  follows the remembered section and view.
- `subscribe(projectId, listener)`: notifies only when that project's remembered
  section or view changed, holds one session subscription only while something
  listens, and returns an idempotent cleanup. At most 32 projects and 16 listeners
  per project, project ids of 1-128 characters; a refused subscription throws before
  attaching anything. A throwing listener cannot starve the others.
- The tree has no lazy `activate`. Reading navigation can consult session
  state. Section code loads through its separate outlet when displayed.

## Hosted mode

With a Design navigation source the desktop shell enables the module host.
`data-hqd-hosted` marks the frame. The area bar, local sidebar, splitter and
sidebar toggle drop out of tab order because those controls are absent.

- The shell header receives a breadcrumb with the section name and optional
  fixed mode, plus Inspector. Opaque item ids stay out of that title. A hosted
  frame with no header slot uses a local page head.
- [SectionFrame](../../modules/design/app/compose/views/SectionFrame.tsx) puts
  **About data** in a popover when the header slot is available. Inline
  details serve the standalone section. Sample and other provenance badges
  remain visible in the section.
- F6 and Shift+F6 cycle workspace and visible inspector. Alt+1…5 selects a
  registry area and focuses the workspace. Mod+backslash reaches the shell.
  Mod+Shift+backslash toggles Inspector. New desktop layouts start closed.
- With a command registry, Design contributes actions and view commands to
  the shell palette. The local Commands button, palette and Mod+K handler
  stand down. `data-hqd-host-palette` marks this independent condition.
- A standalone composition without a navigation host renders the area bar and
  section sidebar. Hosting keeps the stored sidebar preference intact.

## Control and test map

| Control or behaviour | Where | Test |
| --- | --- | --- |
| Route grammar, canonical item encoding, limits | `navigation.ts` | `ui/test/node/route-payload.test.ts`, `theme-panels.test.ts` |
| Descriptor `subRoutes` validation and copy | `registry.ts` | `ui/test/node/registry.test.ts` |
| Precedence, crumb, palette view commands | `nav-source.ts`, `palette.ts` | `route-payload.test.ts`, `keyboard.test.ts` |
| Payload envelope, legacy wrap, future payload, held storage | `section-payload.ts`, `session.ts` | `route-payload.test.ts`, `session.test.ts` |
| Navigation nodes, `currentId`, `subscribe`, limits | `nav-source.ts` | `ui/test/node/nav-source.test.ts` |
| Hosted tab stops, F6, Mod+\, Mod+K ownership, hints | `focus.ts` | `keyboard.test.ts` |
| Hosted render, no remount on view change, no rewrite, sidebar preference | `DesignChrome.tsx`, `SectionOutlet.tsx` | `ui/test/vite/render.test.ts`, `section-outlet.test.ts` |

These are source pointers to checks. Fixture sections can exercise the
routing boundary without exercising a real component library, saved flow,
desktop mount or native preview.

## Not implemented here

- The rail does not populate dynamic children for every component or flow.
  Flows exposes its layouts in the section and command palette.
- The project-switch confirmation component requires a caller with candidates
  and a proposal. The project scope control returns to Projects directly.

## Known limits

- `currentId` reads the project's session (a synchronous storage read for that
  project on first use) and builds no other state.
- A view kept only in memory because its stored payload is newer than this build
  changes without a session notification, so a shell highlighting a bare
  destination may lag until the next route change.
- Legacy section data matching `{ v: 1, view, data }` exactly can be read as an
  envelope. Components, Flows and Compare consume sub-routes. A resolved mode
  can still lead to a section-specific fallback, such as a missing Compare pair.
