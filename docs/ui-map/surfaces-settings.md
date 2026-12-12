# HQ UI map › Settings

Settings is a page the shell shows in place of the domain (the previous domain stays mounted and hidden). It has six categories in two groups: **Data sources** (Overview, Social & Work, Local Wiki, Projects & Jones) and **App** (Appearance, Updates). The category list comes from `apps/desktop/src/settings/categories.ts`; every category id is claimed by exactly one card below.

Each card is a surface. Fields: **Entry points** (how a user or another surface reaches it), **Destinations** (module-local route strings it accepts), **Source** (owning files), **Selectors** (stable handles: `name` = accessible name, `attr` = attribute, `class` = CSS class, `text` = visible text or title, `route`, `key` = storage key), **States**, **Keyboard**, **Shared components**, **Evidence** and, where they apply, **Missing / limits**. The same data, in machine-readable form, is in [`registry.json`](registry.json); the drift check in `apps/desktop/src/ui-map/ui-map.test.ts` keeps both honest. Evidence states are `unverified`, `verified`, `blocked` and `inconclusive`; a `verified` entry marked *(historical)* was observed on an earlier candidate and does not qualify the current source. Nothing in these cards was upgraded by running a check.

Existing detailed notes (kept as the evidence record): [settings-data-sources.md](settings-data-sources.md), [settings-appearance.md](settings-appearance.md), [settings-updates.md](settings-updates.md). Their recorded evidence is historical; the SET-V recovery checkpoint states every journey unverified at the recovery head.

## Settings

### Settings page host

`settings.page` · status **built** · evidence unverified

- **Entry points:** Rail or Navigation sheet → Settings · Ctrl/⌘+, or command palette → Open Settings, Data sources, a category or a named row · Top-bar Sources, onboarding, service setup links and Wiki setup · `hq-open-settings` accepts `social`, `work`, `wiki` or `appearance` as `detail.source`
- **Destinations:** `categories: overview, services, wiki, projects, appearance, updates`
- **Source:** [`ServiceSettings.tsx`](../../apps/desktop/src/ServiceSettings.tsx), [`categories.ts`](../../apps/desktop/src/settings/categories.ts), [`parts.tsx`](../../apps/desktop/src/settings/parts.tsx), [`settings.css`](../../apps/desktop/src/settings/settings.css), [`DataSources.tsx`](../../apps/desktop/src/settings/DataSources.tsx), [`actions.ts`](../../apps/desktop/src/settings/actions.ts), [`PresentationShell.tsx`](../../apps/desktop/src/PresentationShell.tsx), [`shell.css`](../../apps/desktop/src/shell/shell.css), [`TopBar.tsx`](../../apps/desktop/src/shell/TopBar.tsx), [`places.ts`](../../apps/desktop/src/settings/places.ts), [`commands.ts`](../../apps/desktop/src/navigation/commands.ts)
- **Selectors:** name `Settings page` (region); name `Settings categories` (navigation); text `Settings`; class `settings-page`; class `settings-header`; class `settings-layout`; class `settings-categories`; class `settings-scroll`; class `settings-content`; text `Needs attention`; text `hq-open-settings`; class `settings-nav-group`; text `Update preferences`
- **States:** Desktop shows one scrollable category row beside the title. Group labels remain accessible. Icons hide at a settings width of 840 px or less. Overview is the default. Social and Work target their service rows. Wiki and Appearance open their categories. Palette places can scroll, focus and flash a particular row. Category changes reset scroll and focus the heading. Attention markers include text. Back in the top bar returns to the mounted module and restores the opener when available
- **Keyboard:** category nav: Arrow keys (wrapping), Home/End; Escape closes unless the key came from a text field or select
- **Shared components:** Button, InlineNotice, Skeleton, toast
- **Evidence:** Settings page: unit and App journeys named in settings-data-sources.md; no pass is recorded there for this page, and the 760–1440 px captures in the notes belong to Appearance: `unverified` — the SET-V recovery (2026-11-12) states every journey unverified at the recovery head; layout, keyboard, accessibility, native at this head: `unverified`
- **Note:** Settings keeps the previously open domain mounted and hidden; Back returns to it.
- **See also:** [Settings shell and data-source categories](settings-data-sources.md)

### Settings Overview

`settings.overview` · status **built** · evidence unverified

- **Entry points:** Settings opens here by default; Manage on a source row opens the category that fixes it
- **Source:** [`Overview.tsx`](../../apps/desktop/src/settings/Overview.tsx), [`status.ts`](../../apps/desktop/src/settings/status.ts), [`project-status.ts`](../../apps/desktop/src/settings/project-status.ts), [`DataSources.tsx`](../../apps/desktop/src/settings/DataSources.tsx), [`use-source-check.ts`](../../apps/desktop/src/settings/use-source-check.ts), [`parts.tsx`](../../apps/desktop/src/settings/parts.tsx)
- **Selectors:** name `Data source status` (group); text `Recheck all`; text `Manage `
- **States:** one row per source: Social, Work, Local Wiki, Project sources, Jones requests; skeleton chips while project status loads; toast "Rechecked all data sources" (and "N of 3 need attention"); unavailable actions stay visible with a reason
- **Evidence:** categories and routing: unit and App journeys are named in settings-data-sources.md, but no pass is recorded there: `unverified` — the SET-V recovery (2026-11-12) states every journey unverified at the recovery head; current head: `unverified`
- **See also:** [Settings data sources](settings-data-sources.md#categories)

### Settings Social and Work

`settings.services` · status **built** · evidence unverified

- **Entry points:** Settings → Social & Work · Manage in the top-bar Sources popover or Settings Overview · Palette → Social or Work data source · Setup links or `hq-open-settings` targeting `social` or `work`
- **Source:** [`ServicesPanel.tsx`](../../apps/desktop/src/settings/ServicesPanel.tsx), [`use-source-check.ts`](../../apps/desktop/src/settings/use-source-check.ts), [`parts.tsx`](../../apps/desktop/src/settings/parts.tsx), [`settings.css`](../../apps/desktop/src/settings/settings.css), [`data-source-status.ts`](../../apps/desktop/src/services/data-source-status.ts)
- **Selectors:** text `Social & Work`; text `Check connection`; text `Check connection for `; text `Address rejected`; class `settings-row`; class `settings-field`
- **States:** no address: "Sample data · not set up"; rejected saved address: warning bar; a rejected save keeps the typed value and says HQ cleared the previous address; without the native bridge: panel notice and every action unavailable with the reason; Check connection = one read-only request; Change address is a disclosure in the row; ids `settings-social` and `settings-work` kept for targets
- **Keyboard:** disclosure: Escape closes and returns focus to its button
- **Evidence:** entry points, states and selectors derived from source (no check run): `unverified`
- **See also:** [Settings data sources](settings-data-sources.md#categories)

### Settings Local Wiki

`settings.wiki` · status **built** · evidence unverified

- **Entry points:** Settings → Local Wiki · Manage from Sources or Overview · Palette → Local Wiki source or Wiki repositories · Wiki setup or `hq-open-settings` targeting `wiki`
- **Source:** [`WikiPanel.tsx`](../../apps/desktop/src/settings/WikiPanel.tsx), [`parts.tsx`](../../apps/desktop/src/settings/parts.tsx), [`use-source-check.ts`](../../apps/desktop/src/settings/use-source-check.ts), [`settings.css`](../../apps/desktop/src/settings/settings.css)
- **Selectors:** name `Local Wiki repositories`; name `Set up Local Wiki` (group); name `Recheck Local Wiki sources` (button); text `Local Wiki settings are unavailable`; text `Still indexing`; text `Reindex`; text `Recheck`; attr `` aria-label={`Reindex  ``
- **States:** setup guide while nothing is configured (import a profile, choose the repository, save); per-repository rows: BusinessLessons and App Development with Reindex, Change repository…, Remove… (inline confirmation); indexing: status polled every 2 s until done, Settings closes or 2 min pass, then "Still indexing · not updating" with Check; failed first load: full-panel unavailable state with Try again; native management unavailable in this window: actions unavailable with reason
- **Evidence:** entry points, states and selectors derived from source (no check run): `unverified`
- **See also:** [Settings data sources](settings-data-sources.md#categories)

### Settings Projects and Jones

`settings.projects` · status **built** · evidence unverified

- **Entry points:** Settings → Projects & Jones · Overview → Manage project sources or Jones requests · Palette → Projects & Jones, Local projects folder or Jones connection
- **Source:** [`ProjectSources.tsx`](../../apps/desktop/src/settings/ProjectSources.tsx), [`project-status.ts`](../../apps/desktop/src/settings/project-status.ts), [`parts.tsx`](../../apps/desktop/src/settings/parts.tsx), [`settings.css`](../../apps/desktop/src/settings/settings.css), [`interactive-runtime.ts`](../../apps/desktop/src/interactive-runtime.ts), [`places.ts`](../../apps/desktop/src/settings/places.ts), [`catalog-host.ts`](../../apps/desktop/electron/catalog-host.ts), [`host.ts`](../../apps/desktop/electron/sources/host.ts), [`host.ts`](../../apps/desktop/electron/jones-code/host.ts), [`source-auto-refresh.ts`](../../apps/desktop/src/source-auto-refresh.ts)
- **Selectors:** text `Local projects folder`; text `Gallery`; text `Gallery base URL`; text `Gallery label`; text `Saved environment`; text `Jones server URL`; text `Save a Jones connection`; text `Projects and threads`; text `Request destination project`; text `Couldn't read project settings`; attr `settings-anchor-projects-folder`; attr `settings-anchor-jones`; name `Choose local projects folder…` (button); name `Read Jones projects` (button); name `Enroll Jones projects` (button); name `Save new-thread destination` (button); name `Read existing threads` (button); name `Save existing-thread destination` (button); text `Not qualified`
- **States:** Choose local projects folder… shares the native catalog root with Design. Settings can enroll or refresh a returned root, including the existing one after cancellation. Removing that local enrollment also forgets the root. Enroll a gallery by label and directory URL. Active sources offer Refresh and Remove. A failed read can leave an earlier snapshot visible. Save a Jones connection, authorize in a browser when required and choose a saved environment. Read Jones projects lists destinations. Enroll Jones projects adds a source. Save a new-thread destination for a project or read threads and choose an existing one. A saved destination can be unqualified or unchecked. The host’s separate review-target calls have no renderer entry here. Saving a destination sends no request
- **Evidence:** entry points, states and selectors derived from source (no check run): `unverified`
- **See also:** [Settings data sources](settings-data-sources.md#categories)

### Settings Appearance

`settings.appearance` · status **built** · evidence unverified, verified

- **Entry points:** Settings → Appearance · `hq-open-settings` source `appearance` · palette "Appearance settings" · Palette → Color theme
- **Source:** [`AppearancePanel.tsx`](../../apps/desktop/src/appearance/AppearancePanel.tsx), [`ThemeTiles.tsx`](../../apps/desktop/src/appearance/ThemeTiles.tsx), [`theme-switch.ts`](../../apps/desktop/src/appearance/theme-switch.ts), [`appearance.css`](../../apps/desktop/src/appearance/appearance.css), [`usePalette.ts`](../../apps/desktop/src/appearance/usePalette.ts), [`places.ts`](../../apps/desktop/src/settings/places.ts), [`light-palette.ts`](../../apps/desktop/src/appearance/light-palette.ts)
- **Selectors:** name `Color theme` (radiogroup); text `Appearance`; text `Following your device`; class `theme-tile`
- **States:** Light, Dark and System are radios with a single selected tab stop. Tile artwork reflects independent light overrides and the chosen dark preset. System shows the device setting. Settings can animate a theme change with a view transition when supported and motion is allowed
- **Keyboard:** Arrow keys move and select (wrapping); Space/Enter or click select
- **Evidence:** unit and App journeys; headless captures of tiles and Customize colors (1280×820, 560×820): `verified` (historical) — earlier candidate; layout, keyboard, a11y, reduced motion, native at this head: `unverified`
- **See also:** [Settings › Appearance](settings-appearance.md)

### Settings dark palette editor

`settings.appearance-palette` · status **built** · evidence unverified, verified

- **Entry points:** Settings → Appearance below Color theme · Search for Dark palette settings or Customize colors · The command palette also offers temporary dark preset previews
- **Source:** [`PaletteSettings.tsx`](../../apps/desktop/src/appearance/PaletteSettings.tsx), [`palette-state.ts`](../../apps/desktop/src/appearance/palette-state.ts), [`usePalette.ts`](../../apps/desktop/src/appearance/usePalette.ts), [`generated-roles.ts`](../../apps/desktop/src/appearance/generated-roles.ts), [`palettes.ts`](../../packages/hq-ui/src/palettes.ts), [`appearance.css`](../../apps/desktop/src/appearance/appearance.css), [`pages.ts`](../../apps/desktop/src/navigation/pages.ts), [`PresentationShell.tsx`](../../apps/desktop/src/PresentationShell.tsx)
- **Selectors:** name `Dark palette` (radiogroup); text `Customize colors`; text `Hide colors`; attr `aria-controls="palette-editor"`; attr `data-hq-token-scope`; class `palette-editor`; class `palette-edited`; text `Reset `; key `hq.palette.v1`; text `More colors`; text `Low contrast`; text `Restore original colors`
- **States:** Slate is the desktop default. Warm Graphite, Harbor and Sage are alternatives. Stored choices and role overrides are per preset. The note reports the resolved theme. The preview uses scoped tokens. Customize colors reveals the editor and opens for an edited preset. Each field offers a picker, hex input, contrast feedback and per-role reset when edited. Invalid hex retains the prior value. Resetting the preset requires confirmation and preserves other palettes. Storage failure shows an alert and leaves changes in the session
- **Keyboard:** Arrows choose a preset. Enter or Space toggles the disclosure. Enter or blur commits the hex field
- **Evidence:** palette state unit tests and App journeys: `verified` (historical) — earlier candidate; current head: `unverified`
- **See also:** [Settings › Appearance](settings-appearance.md#states-and-subviews)

### Settings light colors

`settings.light-colors` · status **built** · evidence unverified

- **Entry points:** Settings → Appearance → Edit light colors
- **Source:** [`PaletteSettings.tsx`](../../apps/desktop/src/appearance/PaletteSettings.tsx), [`light-palette.ts`](../../apps/desktop/src/appearance/light-palette.ts), [`usePalette.ts`](../../apps/desktop/src/appearance/usePalette.ts), [`ThemeTiles.tsx`](../../apps/desktop/src/appearance/ThemeTiles.tsx)
- **Selectors:** text `Edit light colors`; attr `aria-controls="light-editor"`; name `Light colors` (region); text `Restore light colors`; key `hq.palette.light.v1`
- **States:** The disclosure starts closed. Light-prefixed fields share contrast and validation feedback with the dark editor. Valid role overrides affect light chrome and tile previews. Reset one role or confirm Restore light colors to clear all light edits while retaining dark presets. An unavailable store leaves changes in memory and shows the palette warning
- **Keyboard:** Activate the disclosure, then Tab to a picker or hex field. Enter or blur commits
- **Shared components:** Disclosure, ActionButton, ColorFields
- **Evidence:** entry points, states and selectors derived from source (no check run): `unverified`

### Settings Updates

`settings.updates` · status **built** · evidence unverified, verified

- **Entry points:** Settings → Updates · Palette → Updates or Update preferences. The latter targets the preferences row
- **Source:** [`Updates.tsx`](../../apps/desktop/src/settings/Updates.tsx), [`updates.css`](../../apps/desktop/src/settings/updates.css), [`parts.tsx`](../../apps/desktop/src/settings/parts.tsx), [`updates.ts`](../../packages/contracts/src/updates.ts), [`places.ts`](../../apps/desktop/src/settings/places.ts)
- **Selectors:** name `Update status` (group); name `Update preferences` (group); text `Installed HQ`; text `Updates unavailable`; text `Download update`; text `Cancel download`; attr `settings-anchor-update-preferences`
- **States:** loading; never checked; checking; available; downloading; verifying; ready (Install on next launch); scheduled (Cancel scheduled installation); stale consent; error / recovery hold; unconfirmed result; unsupported installation; missing bridge; unavailable actions and the two preference checkboxes are `aria-disabled` with a reason; a success ends in a toast; a failure is one inline notice, and only a failed check offers Retry
- **Keyboard:** unavailable buttons stay focusable and ignore activation
- **Evidence:** 17 focused tests and synthetic-bridge captures of the redesigned view: `verified` (historical) — earlier candidate, synthetic port, not the native bridge; keyboard, text-enlargement, installed Electron, macOS package, next-launch activation, Keychain: `unverified`
- **See also:** [Settings → Updates](settings-updates.md)
