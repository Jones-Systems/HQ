# Settings › shell and data-source categories

Purpose: the Settings page itself (header, grouped category navigation, content region) and its four **Data sources** categories: Overview, Social & Work, Local Wiki and Projects & Jones. [Appearance](settings-appearance.md) and [Updates](settings-updates.md) are the **App** group and have their own entries. Design: [HQ Settings design](../design/settings/hq-settings-design-20261103.md); captures: the after-20261103 evidence index (`docs/design/settings/evidence/after-20261103/README.md`, not present in this repository: capture trees were excluded).

## Entry points and ownership

- Rail or Navigation sheet → Settings, Ctrl/⌘+, the command palette, top-bar Sources, Getting started, Wiki setup and the Social or Work status banners can open the page. The `hq-open-settings` event accepts `social`, `work`, `wiki` or `appearance` in `detail.source`. The page and its categories live in [`ServiceSettings.tsx`](../../apps/desktop/src/ServiceSettings.tsx); each category is a file under [`settings/`](../../apps/desktop/src/settings).
- Target mapping: `social` and `work` open **Social & Work** with that row outlined and scrolled into view; `wiki` opens **Local Wiki**; `appearance` opens **Appearance**; no target opens **Overview**. Element ids `settings-social`, `settings-work` and `settings-wiki` are kept for those targets.
- Search for [Settings places](../../apps/desktop/src/settings/places.ts) including Projects & Jones and Updates. A named row such as Local projects folder, Jones connection, Wiki repositories or Update preferences scrolls into view, takes focus and flashes when present. Selecting the same destination again repeats the request.
- Back in the title bar returns to the mounted domain. Focus returns to the opener where possible, including the rail Settings button for a dismissed sheet or a restored Wiki settings row. Escape closes Settings outside editable fields and selects.
- Status comes from the shell's observed data-source store (`useDataSources()` in [`settings/DataSources.tsx`](../../apps/desktop/src/settings/DataSources.tsx), including observed status changes). Project-source and Jones status are read locally by [`settings/project-status.ts`](../../apps/desktop/src/settings/project-status.ts).

## Shell

- The page focuses its Settings heading on entry. The top bar shows the active category and Back.
- The desktop [shell stylesheet](../../apps/desktop/src/shell/shell.css) places the six category buttons in a scrolling row beside the heading. The Data sources and App groups retain accessible names. At a Settings width of 840 px or less the icons hide. Arrow keys wrap, Home and End move focus, and activation marks the current page. A shape and a “Needs attention” description flag problems.
- The content region takes its name from the category heading. Category changes replay the entrance, reset scroll and move focus to that heading.
- Motion uses only F1 tokens and honours `prefers-reduced-motion` and `<html data-hq-motion="reduce">`.

## Common behaviour across categories

- **Rows** show icon, name, a plain-word status, one line of detail and the row's actions. Statuses are words ("Ready", "Stale", "Unreachable", "Set up · not checked"), never raw enums; shapes accompany colour.
- **Unavailable actions stay visible.** They are `aria-disabled`, take focus, ignore activation and name their reason (for example "Add an address first.", "Another action is in progress.", "Native Wiki management isn't available in this window.") in a tooltip shown on hover and on keyboard focus, linked with `aria-describedby`.
- **Forms are disclosures inside the row** (`Presence` collapse): a button with `aria-expanded` opens it, focus moves to the first field, Escape closes it and returns focus to the button. Fields are stacked: label above the control, help text below, an inline error tied to the control with `aria-describedby`.
- **Every mutation** runs through one guard (`useSettingsActions` over `useAsyncAction`): a second activation is ignored, the button shows a busy label and `aria-busy`, other mutating buttons say why they wait. Success: a 4-second toast and a one-time `hq-flash` on the changed row. Failure: one inline notice on the row that says what was kept (with Retry only when repeating is safe, otherwise Check for an unconfirmed result) and stays until dismissed; no toast repeats it. Only a failure that arrives after the panel has closed is a toast, because no row is left to show it.
- First load shows skeleton rows. A full-panel error appears only when the first load failed and nothing has loaded.

## Categories

| Category | What it shows | Notable states |
| --- | --- | --- |
| Overview | One row per source (Social, Work, Local Wiki, Project sources, Jones requests) with a status chip, one line of detail and **Manage**, which opens the category (and row) that fixes it. **Recheck all** checks Social, Work and Local Wiki in turn and refreshes project status. | The attention count depends on available results. Interrupted and failed reads have separate notices. The App group also shows [Getting started](getting-started.md) progress and Show or Hide. |
| Social & Work | A row per service: Check connection (one read-only request) and Change address (disclosure with the new base URL). | No address: "Sample data · not set up". Rejected saved address: warning bar. Invalid input is flagged before saving and leaves configuration unchanged. A refused or failed save changes nothing. HQ keeps the address it started with until it is closed: after saving a different one, a bar on the row says so, checks still go to the previous address, and unsent edits stay with it. Without the native bridge: panel notice and every action unavailable with the reason. |
| Local Wiki | Setup guide while nothing is set up (import a profile, choose the repository, save); then a row per repository (BusinessLessons, App Development) with Reindex, Change repository… and Remove… (inline confirmation). Heading actions: Import source profile…, Recheck. | While indexing, the status is read every 2 seconds until nothing is indexing, Settings closes, or 2 minutes pass; then "Still indexing · not updating" with Check. A finished run toasts "<name> reindexed". A failed first load offers Try again. A later failure can retain last known repositories with an out-of-date warning. |
| Projects & Jones | **Project sources:** local projects folder, gallery enrollment (stacked Gallery label / Gallery base URL fields), enrolled rows with Refresh and Remove…. Gallery rows show the publish date apart from the last check. **Jones change requests:** connection (Authorize in browser…, Save a connection…), saved environment, projects and threads, destinations. | Jones actions name what is missing first ("Save a Jones connection first.", "Authorize in your browser first."). The catalog and Jones connection each keep their last result and offer separate retries. Check status can re-read an authorizing or unavailable connection. |

### One local catalog, separate sources

[Choose local projects folder…](surfaces-settings.md#settings-projects-and-jones) and
[Design’s repository chooser](surfaces-design.md#design-project-folders) share the
[catalog root](../../apps/desktop/electron/catalog-host.ts). Cancel returns any
existing root. Design skips an unchanged selection. The
[Settings enrollment path](../../apps/desktop/electron/sources/host.ts) can still enroll or refresh it.
Removing the local enrollment also forgets the root if it still matches. Check the source state
afterward. A completed Design scan also updates the Settings source, so the folder is
not scanned twice. A folder label alone does not establish a new selection or a fresh scan.

Gallery and Jones enrollment make [catalog snapshots](surfaces-design.md#design-enrolled-project-catalog)
available to Projects and Discovery. HQ [checks galleries for changes](../engineering-specs/gallery-sources.md)
while it is on screen. Refresh an enrollment here to read it now.
Discovery can reread what is already stored. A retained row
does not establish that the site can be opened. Pairing a [capture destination](surfaces-design.md#design-capture-destination)
is a separate choice in Interactive project.

[Screen subscriptions](surfaces-design.md#design-screen-folders) use their own
picker. [Website links](surfaces-design.md#design-project-website) belong to
saved Design projects. Reading Jones projects, enrolling them as sources and
saving a request destination are different actions. [Runs](surfaces-design.md#design-runs)
uses delivery-qualified destinations. [Review handoff](surfaces-design.md#design-review-handoff)
checks the current Dispatcher slot or an existing thread separately. Configuration
alone sends nothing.

## Checks

Unit and App journeys: `apps/desktop/src/ServiceSettings.test.tsx` (navigation, targets, Overview routing, feedback, reasons), `settings/WikiPanel.test.tsx` (fake-timer indexing poll, busy, failure, setup guide), `settings/ProjectSources.test.tsx` (stacked fields, disclosure focus, reasons, toasts), `settings/Updates.test.tsx`, `settings/settings-css.test.ts` (token-only styling, CSP-safe source), `App.settings.test.tsx` and `preview/composition.test.tsx`. Native Wiki management, source enrollment, the Jones connection and the installed app remain outside this renderer evidence; the headless captures use a synthetic harness.

## Recovery checkpoint, 2026-11-12

The SET-V recovery composes the retained accepted redesign onto shell source `367cfb2159b85927bd04720c57d809e0970640ed`. All results and capture descriptions above are historical. No builds, tests, app launches or captures ran for this candidate. Layout, gutters, narrow states, text stress, keyboard, accessibility, reduced motion, light/dark/system, native behavior and gallery completion remain **unverified** at this head. Historical capture trees were deliberately excluded; no presentation was exported.

At that checkpoint Settings kept the shell observed-status store unchanged. Reachable/Unreachable chips consume its structured label, indicator and timestamp detail; check feedback uses the label rather than timestamp-bearing text. Planner-health wording in `DataSources.tsx` and `services/data-source-status.ts` stays with SHL. The UI-map index and composition test also remain shell-owned; see the recovery receipt for exact integration hunks.
