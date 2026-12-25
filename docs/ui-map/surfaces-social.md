# HQ UI map › Social

Social is workspace-scoped. The desktop shell projects [Social sections](../../modules/social/nav/routes.ts) into the rail. Calendar hosts the brand picker in its status row. Other sections keep brand controls above the page. [Library](#social-library) and [Calendar](#social-calendar) edit drafts and editorial dates. Time slots depend on the workspace features. Opening a section starts no analysis or publication.

Each card is a surface. Fields: **Entry points** (how a user or another surface reaches it), **Destinations** (module-local route strings it accepts), **Source** (owning files), **Selectors** (stable handles: `name` = accessible name, `attr` = attribute, `class` = CSS class, `text` = visible text or title, `route`, `key` = storage key), **States**, **Keyboard**, **Shared components**, **Evidence** and, where they apply, **Missing / limits**. The same data, in machine-readable form, is in [`registry.json`](registry.json); the drift check in `apps/desktop/src/ui-map/ui-map.test.ts` keeps both honest. Evidence states are `unverified`, `verified`, `blocked` and `inconclusive`; a `verified` entry marked *(historical)* was observed on an earlier candidate and does not qualify the current source. Nothing in these cards was upgraded by running a check.

Existing detailed note: [social-calendar.md](social-calendar.md) and the [Social lane handoff](../handoffs/hq-life-20261103/f3-social.md).

## Frame and navigation

### Social domain frame

`social.frame` · status **built** · evidence unverified, verified

- **Entry points:** Rail → Social (Ctrl/⌘+2); palette Go to → Social and its sections; reference navigation to a draft, source or run; Settings set-up links return here
- **Destinations:** `overview (alias home)`, `sources[/<sourceId>]`, `workbenches[/<toolId>]`, `runs[/<runId>]`, `library[/<draftId>|new]`, `calendar[/<YYYY-MM>]`, `channels`
- **Source:** [`index.tsx`](../../modules/social/index.tsx), [`SocialDomain.tsx`](../../modules/social/nav/SocialDomain.tsx), [`routes.ts`](../../modules/social/nav/routes.ts), [`workspace.ts`](../../modules/social/nav/workspace.ts), [`brand.ts`](../../modules/social/nav/brand.ts), [`freshness.tsx`](../../modules/social/nav/freshness.tsx), [`leave-guard.tsx`](../../modules/social/nav/leave-guard.tsx), [`frame.tsx`](../../modules/social/ui/frame.tsx), [`social-ui.css`](../../modules/social/ui/social-ui.css), [`nav.css`](../../modules/social/nav/nav.css), [`domains.tsx`](../../apps/desktop/src/services/domains.tsx), [`shell.css`](../../apps/desktop/src/shell/shell.css), [`PresentationShell.tsx`](../../apps/desktop/src/PresentationShell.tsx)
- **Selectors:** name `Social workspace` (complementary), name `Social` (navigation), class `sd-domain`, class `sd-side`, class `sd-main`, class `sd-nav-item`, class `sd-view`, class `sd-side-foot`, text `Later`, text `Reference opened from`, text `This Social page doesn't exist`, text `Open overview`, text `Loading the Social workspace…`, text `Nothing has loaded yet.`, text `Social workspace synced again`, text `The Social service is unreachable`, text `The Social workspace could not be refreshed`, text `A Social draft is not saved`, key `hq.social.sidebar.v1`, attr `data-hosted-nav`, attr `data-calendar`, class `sd-calendar-brand`
- **States:** Desktop delegates section navigation to the shell. Calendar moves the shared brand picker, sync indicator and notices into its controls. Other sections keep the brand row. First load shows a skeleton or a failure with one Try again. A bad destination offers Open overview. When unreachable, edits stay visible and saves, moves and runs pause. A failed refresh can retain stale data and a later refresh can announce recovery. Reference entry shows the origin. Brand project mismatch warns without switching projects. Example mode identifies itself. Unsaved draft text holds the first quit, close or reload with a notice, also from another domain. Closing again while the notice shows leaves without saving
- **Keyboard:** N outside typing and dialogs opens `library/new` · Standalone sidebar splitter accepts keyboard resizing
- **Shared components:** Button, Dialog, InlineNotice, Skeleton, Splitter, StateView, toast
- **Evidence:** Social calendar and Library empty-state captures, synthetic fixture harness (port 4184): `verified` (historical) — 2026-10-21; all frame journeys at this head (layout, light/dark, narrow, keyboard, native): `unverified`
- **Note:** Example, live and unavailable states depend on source selection and the supplied port. Planning and saving a draft never post it.
- **Note:** Section pages Overview, Sources, Workbenches, Run history and Channels render in `.sx-page`; Library and Calendar are wrapped in `.sx-page--wide` with a PageHeader and a "New draft" button.
- **See also:** [Social calendar and recovery notes](social-calendar.md), [Social lane handoff](../handoffs/hq-life-20261103/f3-social.md)

### Social sidebar navigation

`social.sidebar-nav` · status **built** · evidence unverified

- **Entry points:** Desktop → Social in the shared rail or Navigation sheet · Standalone Social sidebar
- **Source:** [`SocialDomain.tsx`](../../modules/social/nav/SocialDomain.tsx), [`routes.ts`](../../modules/social/nav/routes.ts), [`brand.ts`](../../modules/social/nav/brand.ts), [`icons.tsx`](../../modules/social/ui/icons.tsx), [`nav.css`](../../modules/social/nav/nav.css), [`primary.ts`](../../apps/desktop/src/navigation/primary.ts), [`shell.css`](../../apps/desktop/src/shell/shell.css), [`PresentationShell.tsx`](../../apps/desktop/src/PresentationShell.tsx), [`section-navigation.tsx`](../../apps/desktop/src/shell/section-navigation.tsx), [`Rail.tsx`](../../apps/desktop/src/shell/Rail.tsx)
- **Selectors:** name `Social` (navigation), name `Social sidebar` (separator), class `sd-nav-item`, class `sd-nav-label`, class `sd-tag`, class `sd-nav-dirty`, class `sd-nav-live`, class `sd-nav-count`, class `sd-group`, text `Unsaved changes`, text `A run is in progress`, route `channels`, key `hq.social.sidebar.v1`, attr `data-count`, class `shell-section-status`
- **States:** The mounted domain publishes section counts, unsaved edits and run activity to the shell and omits its own page list and splitter. Switching sections can restore a remembered destination. Standalone navigation groups Overview, Sources, Workbenches, Library, Calendar and Run history with Channels & accounts under Later. Standalone counts, dirty and active-run badges accompany the current row. The 0–320 px sidebar remembers width in `hq.social.sidebar.v1`
- **Keyboard:** splitter keys per shared Splitter; ArrowRight on a collapsed splitter reopens the sidebar
- **Shared components:** Splitter
- **Evidence:** entry points, states and selectors derived from source (no check run): `unverified`

### Social brand switcher

`social.brand-switcher` · status **built** · evidence unverified

- **Entry points:** Social brand row on desktop · Standalone Social sidebar · Desktop Calendar → Brand in the status row. Manage brands moves to Calendar options
- **Source:** [`BrandSwitcher.tsx`](../../modules/social/nav/BrandSwitcher.tsx), [`brand.ts`](../../modules/social/nav/brand.ts), [`SocialDomain.tsx`](../../modules/social/nav/SocialDomain.tsx), [`BrandManager.tsx`](../../modules/social/content/BrandManager.tsx), [`shell.css`](../../apps/desktop/src/shell/shell.css), [`Calendar.tsx`](../../modules/social/content/Calendar.tsx)
- **Selectors:** class `sd-brand`, class `sd-brand-picker`, class `sd-brand-manage`, class `sd-brand-label`, text `All brands`, text `Brands unavailable`, text `Loading brands…`, text `Manage brands`, text `Proposed link to a different HQ project. HQ did not switch.`, class `sd-calendar-brand`, text `Calendar options`
- **States:** native select: All brands plus one option per brand; disabled until the workspace loads. "Brands unavailable" when the workspace could not load. brand choice scopes Overview, Library and Calendar and is remembered per session. linked-project line and mismatch banner when the brand names a different HQ project (RC-7). The Calendar inside Social uses the shared selection. Calendar rendered without domain tools supplies a local filter
- **Keyboard:** native select keys
- **Evidence:** entry points, states and selectors derived from source (no check run): `unverified`
- **See also:** [Social Manage brands dialog](surfaces-overlays.md#social-manage-brands-dialog)

### Social sync status pill

`social.sync-pill` · status **built** · evidence unverified

- **Entry points:** Social section header or Calendar status row
- **Source:** [`frame.tsx`](../../modules/social/ui/frame.tsx), [`social-ui.css`](../../modules/social/ui/social-ui.css), [`freshness.tsx`](../../modules/social/nav/freshness.tsx), [`session.ts`](../../modules/social/core/session.ts), [`Calendar.tsx`](../../modules/social/content/Calendar.tsx)
- **Selectors:** class `sx-sync`, class `sx-sync-pill`, class `sx-sync-panel`, name `Social workspace status` (group), attr `data-tone`, text `Offline · last synced `, text `Not refreshed · showing data from `, text `Synced with the Social service`, text `Example workspace`, text `Reading the Social workspace…`, text `Checking again never resends a run.`, class `cal-status`
- **States:** tones: connecting, refreshing, synced, example, stale, offline; popover explains what is paused while unreachable and that checking again only reads, never resends a run; "Data as of <time>" from the last snapshot; a time that is not today's names its day
- **Keyboard:** Escape closes the popover and returns focus to the pill; outside pointer-down closes it
- **Shared components:** InlineNotice
- **Evidence:** entry points, states and selectors derived from source (no check run): `unverified`

## Sections

### Social Overview

`social.overview` · status **built** · evidence unverified

- **Entry points:** Social → Overview (default section); destinations `overview`, `home`
- **Destinations:** `overview`, `home`
- **Source:** [`Overview.tsx`](../../modules/social/nav/Overview.tsx), [`overview-model.ts`](../../modules/social/nav/overview-model.ts), [`LinkedAcrossHq.tsx`](../../modules/social/nav/LinkedAcrossHq.tsx), [`pages.css`](../../modules/social/nav/pages.css), [`nav.css`](../../modules/social/nav/nav.css)
- **Selectors:** name `What Social can do here` (region); text `Needs attention`; text `Next up`; text `Recent research`; text `Nothing needs attention`; text `Nothing has a planned date`; text `No runs yet`; attr `data-tone`; attr `data-past`; attr `data-all`; class `sx-page`
- **States:** panels: Needs attention, Next up (planned drafts; "Today" moves on at midnight while the page stays open), Recent research (runs) with their empty titles; brand scope "all" or one brand; references panel "Linked across HQ" when a reference port exists
- **Shared components:** StateView, InlineNotice
- **Evidence:** entry points, states and selectors derived from source (no check run): `unverified`

### Social Sources import desk

`social.sources` · status **built** · evidence unverified

- **Entry points:** Social → Sources; `sources/<sourceId>` opens one imported source; Workbench "Open in a workbench" fit list
- **Destinations:** `sources`, `sources/<sourceId>`
- **Source:** [`Sources.tsx`](../../modules/social/nav/Sources.tsx), [`DropZone.tsx`](../../modules/social/nav/sources/DropZone.tsx), [`ImportDetail.tsx`](../../modules/social/nav/sources/ImportDetail.tsx), [`FitList.tsx`](../../modules/social/nav/sources/FitList.tsx), [`check.ts`](../../modules/social/nav/sources/check.ts), [`store.ts`](../../modules/social/nav/sources/store.ts), [`examples.ts`](../../modules/social/nav/sources/examples.ts), [`pages.css`](../../modules/social/nav/pages.css)
- **Selectors:** text `Saved sources`; text `How it works`; text `This session`; text `Collection`; text `Drop a file to check it`; name `Choose JSON or JSON Lines files to check` (button); text `Open in a workbench`; attr `data-dragging`; attr `data-hq-motion-key`
- **States:** drop zone / file picker for JSON and JSON Lines; checking is local and session-only; per-file status chips Valid / Not available, with inline validation messages; fit list names the workbenches the imported file can feed (an alert when none fit); nothing is uploaded, collected or posted
- **Keyboard:** file picker button; drop zone dragging state
- **Shared components:** StatusChip, InlineNotice
- **Evidence:** entry points, states and selectors derived from source (no check run): `unverified`
- **Note:** Imports are session-only; there is no persistence of imported sources across restarts.

### Social Workbench catalog

`social.workbench-catalog` · status **built** · evidence unverified

- **Entry points:** Social → Workbenches; rail inside the workbench section
- **Destinations:** `workbenches`
- **Source:** [`WorkbenchSection.tsx`](../../modules/social/workbench/WorkbenchSection.tsx), [`WorkbenchCatalog.tsx`](../../modules/social/workbench/WorkbenchCatalog.tsx), [`ToolRail.tsx`](../../modules/social/workbench/ToolRail.tsx), [`catalog.ts`](../../modules/social/workbench/catalog.ts), [`workbench.css`](../../modules/social/workbench/workbench.css)
- **Selectors:** text `Workbenches`; text `The tool catalog isn't available`; text `No workbenches`; text `Loading workbenches`; name `Workbenches` (navigation); attr `` aria-label={`Open ${tool.name} ``; class `sw-`
- **States:** eight tools: TikTok intelligence, X intelligence, X Studio, SEO Studio, Search visibility, Social Publisher, Reddit opportunities, Creator relationships; catalog loading / unavailable / empty titles; delivered limits are listed per tool (TOOL_GUIDES, DELIVERED_LIMITS); rendering, navigating, loading examples and editing make zero execution calls
- **Shared components:** StateView
- **Evidence:** entry points, states and selectors derived from source (no check run): `unverified`

### Social tool workbench

`social.workbench-tool` · status **built** · evidence unverified

- **Entry points:** Social → Workbenches → a tool; Sources "Open in a workbench"; Run history "Open the workbench"
- **Destinations:** `workbenches/<toolId>`
- **Source:** [`ToolWorkbench.tsx`](../../modules/social/workbench/ToolWorkbench.tsx), [`ToolForms.tsx`](../../modules/social/workbench/ToolForms.tsx), [`fields.tsx`](../../modules/social/workbench/fields.tsx), [`inputs.ts`](../../modules/social/workbench/inputs.ts), [`state.ts`](../../modules/social/workbench/state.ts), [`ResultView.tsx`](../../modules/social/workbench/ResultView.tsx), [`RunStepper.tsx`](../../modules/social/workbench/RunStepper.tsx), [`StartDraft.tsx`](../../modules/social/workbench/StartDraft.tsx), [`UnknownOutcome.tsx`](../../modules/social/workbench/UnknownOutcome.tsx), [`workbench.css`](../../modules/social/workbench/workbench.css)
- **Selectors:** text `Your inputs`; text `Results`; text `No run yet`; text `Example data`; text `Edited example`; text `Input mode`; text `Runs this tool once, the same as the Run button`; text `The last run's outcome is unknown`; name `Open saved draft` (button); attr `role="alertdialog"`; class `sw-`
- **States:** input mode: fields or import per tool; Example data / Edited example labels; inline validation; Run is the only action that submits; a run steps through a stepper; unknown outcome: alertdialog before another run; matches read without resubmitting; Start draft from a result opens the Library composer; blocked with "The Library's new draft has unsaved text"; polling of active runs pauses while the document is hidden
- **Keyboard:** Ctrl/⌘+Enter runs the tool (same as the Run button; ignored when repeated or already handled); dialog Escape = Cancel
- **Shared components:** Button, Dialog, InlineNotice
- **Evidence:** entry points, states and selectors derived from source (no check run): `unverified`
- **See also:** [Social unknown-outcome confirmation](surfaces-overlays.md#social-unknown-outcome-confirmation)

### Social Run history and receipts

`social.runs` · status **built** · evidence unverified

- **Entry points:** Social → Run history; a receipt link or `runs/<runId>`
- **Destinations:** `runs`, `runs/<runId>`
- **Source:** [`RunHistory.tsx`](../../modules/social/workbench/RunHistory.tsx), [`RunReceipt.tsx`](../../modules/social/workbench/RunReceipt.tsx), [`run-history.ts`](../../modules/social/workbench/run-history.ts), [`run-history.css`](../../modules/social/workbench/run-history.css), [`RunId.tsx`](../../modules/social/workbench/RunId.tsx), [`ReceiptId.tsx`](../../modules/social/workbench/ReceiptId.tsx), [`run-id.css`](../../modules/social/workbench/run-id.css)
- **Selectors:** text `Run history`; text `Run history isn't available`; text `Loading run history`; attr `data-run-row`; attr `data-status`; name `Selected receipt`; name `Close receipt` (button); text `Close receipt (Esc)`; text `Loading the receipt`; text `Fictional sample input, not evidence about your brand`
- **States:** list of runs with status; selecting opens a receipt panel beside (peek when narrow); run history unavailable / loading titles; receipt loading; one Copy run ID control on the receipt; unknown run matches read without resubmitting
- **Keyboard:** Escape closes the receipt
- **Shared components:** StateView
- **Evidence:** entry points, states and selectors derived from source (no check run): `unverified`

### Social Channels and accounts

`social.channels` · status **partial** · evidence unverified

- **Entry points:** Social → Channels & accounts (listed under "Later")
- **Destinations:** `channels`
- **Source:** [`Channels.tsx`](../../modules/social/nav/Channels.tsx), [`pages.css`](../../modules/social/nav/pages.css), [`routes.ts`](../../modules/social/nav/routes.ts)
- **Selectors:** text `Channels & accounts`; text `Why accounts can't be linked yet`; text `What publishing would need`; name `Channel capability matrix` (region); attr `` aria-label={`Check ${channel} ``
- **States:** read-only explanation page: why accounts cannot be linked, what publishing would need, and a channel capability matrix with "Later" labels
- **Evidence:** entry points, states and selectors derived from source (no check run): `unverified`
- **Missing / limits:** Exists today: an explanatory page and capability matrix. Missing: linking accounts, authorization, publishing or any channel connection — nothing is posted.

## Library and drafts

### Social Library

`social.library` · status **built** · evidence unverified, verified

- **Entry points:** Social → Library, New draft or N · Workbench result → Start draft · Calendar → Open draft, Start new draft or Open unsaved draft
- **Destinations:** `library`, `library/<draftId>`, `library/new`
- **Source:** [`Library.tsx`](../../modules/social/content/Library.tsx), [`SocialContent.tsx`](../../modules/social/content/SocialContent.tsx), [`model.ts`](../../modules/social/content/model.ts), [`actions.ts`](../../modules/social/content/actions.ts), [`library.css`](../../modules/social/content/library.css), [`content.css`](../../modules/social/content/content.css), [`PlanDraftDialog.tsx`](../../modules/social/content/PlanDraftDialog.tsx)
- **Selectors:** name `Filter drafts` (group), name `Drafts` (list), name `Search`, class `soc-lib-toggle`, text `Search drafts`, text `No drafts yet`, text `No drafts match these filters`, text `Select a draft`, text `This draft is not in the workspace`, text `Show draft list`, text `Hide draft list`, text `Resize draft list`, attr `data-selected`, attr `data-collapsed`, attr `data-detail`, key `hq.social.library-panel.v1`, name `Show` (group), text `No date yet`, text `Open unsaved draft`, text `Planning status`
- **States:** Brand, Channel, Planning status, Active/Archived/All and search filter the list. Clear filters resets it. Empty, no-match and unknown draft states differ. A resizable list sits beside the composer. Below 780 px the panes alternate. A selected draft row has `aria-current`. Calendar can seed a new unsaved draft or reopen an existing editor. A service outage pauses saving and keeps draft text. Archive or Restore from the list checks a lost reply once and reports an unknown result as unknown
- **Keyboard:** splitter keys per shared Splitter; each draft row is a button (`aria-current` on the open draft)
- **Shared components:** StateView, Splitter, Button, Menu
- **Evidence:** empty Library StateView at 760 px (synthetic fixture): `verified` (historical) — 2026-10-21; list/composer layout, filters, native: `unverified`
- **See also:** [Social calendar and recovery notes](social-calendar.md)

### Social draft composer

`social.draft-editor` · status **built** · evidence unverified

- **Entry points:** Library → select a draft or New draft · Workbench "Start draft" from a result · Calendar → open a saved draft or continue a new one from a proposed day or time
- **Destinations:** `library/<draftId>`, `library/new`
- **Source:** [`DraftEditor.tsx`](../../modules/social/content/DraftEditor.tsx), [`SaveBar.tsx`](../../modules/social/content/composer/SaveBar.tsx), [`Checks.tsx`](../../modules/social/content/composer/Checks.tsx), [`ChannelPreview.tsx`](../../modules/social/content/composer/ChannelPreview.tsx), [`LimitRing.tsx`](../../modules/social/content/composer/LimitRing.tsx), [`channel.ts`](../../modules/social/content/composer/channel.ts), [`composer.css`](../../modules/social/content/composer/composer.css), [`DraftLinks.tsx`](../../modules/social/content/DraftLinks.tsx), [`PlanDraftDialog.tsx`](../../modules/social/content/PlanDraftDialog.tsx), [`calendar-time.ts`](../../modules/social/content/calendar-time.ts), [`actions.ts`](../../modules/social/content/actions.ts)
- **Selectors:** class `soc-cmp`; text `Write the post…`; text `A short title for finding this draft`; text `Channel preview`; text `Linked across HQ`; name `Back to all drafts` (button); name `Where this draft came from` (group); text `Save the draft to the library. It is never posted.`; text `Changed elsewhere.`; text `Close this draft`; text `Discard unsaved changes?`; text `Load their version?`; class `soc-savebar-row`; text `Clear date`; text `Clear time`; text `Save mine as a copy`; text `Save draft`
- **States:** Title, text, channel, brand and planned date accompany the channel preview, limit ring, checks and available HQ links. A slot shows start, duration and zone. Clear time keeps the day. Clear date also clears time. Calendar supplies the time editor. Save draft writes to Library only. Conflict offers a confirmed reload or saving a copy. An unknown save can be checked against what was sent, without resubmission; text typed since stays. A new draft or copy that is not found may still arrive, and Open it moves the text onto one that did. When the service recognises a repeated save, saving it again never makes a second one. Closing with unsaved changes asks for confirmation. Opening an existing new draft from Calendar retains its text and original date
- **Keyboard:** Ctrl/⌘+S saves
- **Shared components:** SaveIndicator, Dialog, InlineNotice, StatusChip
- **Evidence:** entry points, states and selectors derived from source (no check run): `unverified`
- **See also:** [Social draft editor confirmations](surfaces-overlays.md#social-draft-editor-confirmations)

### Social draft links

`social.draft-links` · status **built** · evidence unverified

- **Entry points:** Draft composer, "Linked across HQ" section
- **Source:** [`DraftLinks.tsx`](../../modules/social/content/DraftLinks.tsx), [`links.ts`](../../modules/social/content/links.ts), [`index.ts`](../../modules/social/references/index.ts), [`LinkPicker.tsx`](../../packages/hq-ui/src/references/LinkPicker.tsx)
- **Selectors:** name `Draft links` (region); text `Linked across HQ`; name `Raw link records`; attr `data-status`; attr `data-open`; attr `` aria-label={`Unlink ${envelope.title} ``; attr `` aria-label={`Open ${envelope.title} ``
- **States:** linked references open through the shell (read-only reference notice for unavailable targets); Link to… opens the shared link picker; Unlink removes the link only; unavailable when no reference port is supplied
- **Shared components:** LinkPicker, InlineNotice
- **Evidence:** entry points, states and selectors derived from source (no check run): `unverified`
- **See also:** [Link picker dialog](surfaces-overlays.md#link-picker-dialog)

## Calendar

### Social Calendar

`social.calendar` · status **built** · evidence unverified, verified

- **Entry points:** Social → Calendar · Destination `calendar` or `calendar/<YYYY-MM>`
- **Destinations:** `calendar`, `calendar/<YYYY-MM>`
- **Source:** [`Calendar.tsx`](../../modules/social/content/Calendar.tsx), [`CalendarChip.tsx`](../../modules/social/content/CalendarChip.tsx), [`calendar-time.ts`](../../modules/social/content/calendar-time.ts), [`calendar-motion.ts`](../../modules/social/content/calendar-motion.ts), [`calendar.css`](../../modules/social/content/calendar.css), [`model.ts`](../../modules/social/content/model.ts), [`SocialContent.tsx`](../../modules/social/content/SocialContent.tsx), [`actions.ts`](../../modules/social/content/actions.ts), [`PlanDraftDialog.tsx`](../../modules/social/content/PlanDraftDialog.tsx), [`port.ts`](../../modules/social/core/port.ts), [`SocialDomain.tsx`](../../modules/social/nav/SocialDomain.tsx), [`domains.tsx`](../../apps/desktop/src/services/domains.tsx), [`calendar-moves.ts`](../../modules/social/content/calendar-moves.ts)
- **Selectors:** text `Agenda`, text `Go to today`, name `Undo last calendar change` (button), name `Planned drafts, ` (table), attr `data-chip-id`, attr `data-drop-date`, attr `data-drop-active`, attr `data-outside`, attr `data-dragging`, class `cal-note`, class `cal-month`, class `cal-cell`, class `cal-status`, class `cal-undo-slot`, text `Your computer's time zone`, name `Calendar view` (group), text `Time grid is read-only`, text `Some moves are paused`, text `Review dates`, attr `aria-pressed`, text `Nothing was resent`, text `Next planned`, text `Last planned`, attr `data-view`, text `New draft`, text `Calendar options`, text `Open Library`, text `Calendar shortcuts`, text `No posting`, class `cal-summary`, name `Dismiss failed calendar change` (button)
- **States:** Agenda and a cycling Month/Week/Day button share the range controls. Session state keeps the grid, day, Agenda flag, tray width and brand. Empty ranges can link to a nearby planned date. The desktop host supplies no weekStart override here, so Social starts Sunday. A host may pass Monday. Grid times use the computer zone. Time editing needs `hq-editorial-timebox-v1`. Without it the time grid is read-only and date-only planning remains available. Nothing posts from Calendar. Moves check availability, draft version and Library edits. A successful change offers one Undo. Unknown saves read once and may require Review dates before further moves. New draft navigates to Library. Calendar options offers Open Library, Manage brands when supplied and the Calendar shortcuts dialog. Brand shares a row with the range count, No posting, saving or Undo, and the supplied sync status. Move failed and Undo failed stay available after navigation. One revision-checked Undo persists for the session in the original workspace, project and brand.
- **Keyboard:** Page Up/Down changes range and T goes to today. A shows Agenda. V returns to the previous grid or cycles it. M/W/D selects a grid · Ctrl/⌘+Z undoes the last eligible calendar change outside text, menu and dialog controls. Enter activates a draft chip
- **Shared components:** Button, TimeGrid, Dialog, Splitter, InlineNotice, StatusIndicator, toast, BrandSwitcher, SyncPill, Menu, Dialog
- **Evidence:** separate Agenda toggle plus Month→Week→Day cycle button, pressed state, keyboard cycling, Agenda return to Day (synthetic fixture); superseded by the Month/Week/Day/Agenda group in this layer: `verified` (historical) — 2026-10-21; Month/Week/Day/Agenda group, Sunday-first week, zone label, tray drop, carried drag and Escape cancel (synthetic fixture, dev-preview example data, Electron/Xvfb): `verified` (historical) — 2026-12-01, layer D branch head; native pointer feel, light/dark, narrow at this head: `unverified` · Select a brand, move between Calendar and Library, open shortcuts and inspect a paused or empty range: `unverified`
- **See also:** [Social calendar and recovery notes](social-calendar.md), [Social calendar draft dialog](surfaces-overlays.md#social-calendar-draft-dialog), [Plan a draft](surfaces-overlays.md#social-plan-a-draft), [Review stored dates](surfaces-overlays.md#social-review-stored-dates)

### Social Calendar Month view

`social.calendar-month` · status **built** · evidence unverified

- **Entry points:** Social Calendar → Month via the grid button or M · A calendar month destination sets the period. Session state can restore another view
- **Destinations:** `calendar/<YYYY-MM>`
- **Source:** [`Calendar.tsx`](../../modules/social/content/Calendar.tsx), [`CalendarChip.tsx`](../../modules/social/content/CalendarChip.tsx), [`calendar-time.ts`](../../modules/social/content/calendar-time.ts), [`calendar.css`](../../modules/social/content/calendar.css), [`model.ts`](../../modules/social/content/model.ts), [`PlanDraftDialog.tsx`](../../modules/social/content/PlanDraftDialog.tsx)
- **Selectors:** name `Planned drafts, ` (table), class `cal-month`, class `cal-cell`, class `cal-day-head`, class `cal-chips`, attr `data-drop-date`, attr `data-outside`, text `Double-click to open this week`, name `Previous ${monthly ? 'month' : view}` (button), name `Next ${monthly ? 'month' : view}` (button), attr `data-day`, text `Plan a draft (Shift+Enter)`, class `cal-day-add`, class `cal-chip-time`, attr `data-unknown`, attr `data-weeks`, class `cal-day-time`, class `cal-boundary`
- **States:** Month shows whole weeks with muted adjacent dates and today marked. Month boundaries and a lone timed draft can add heading hints as space allows. Double-click a day heading to open Week. The + offers a date-only proposal. Dropping an eligible chip on a day moves its draft, keeping the displayed start for a timed draft. Month and Agenda page by month. Opening a draft chip leads to the date dialog
- **Keyboard:** One tab stop for day numbers. Arrows move by day or week. Home/End jump within the row · Enter or Space opens Week. Shift+Enter proposes a date for a draft
- **Shared components:** Button, Dialog
- **Evidence:** entry points, states and selectors derived from source (no check run): `unverified`

### Social Calendar Week view

`social.calendar-week` · status **built** · evidence unverified

- **Entry points:** Social Calendar → W or cycle to Week · Month → open a day number
- **Source:** [`Calendar.tsx`](../../modules/social/content/Calendar.tsx), [`CalendarChip.tsx`](../../modules/social/content/CalendarChip.tsx), [`calendar-time.ts`](../../modules/social/content/calendar-time.ts), [`calendar.css`](../../modules/social/content/calendar.css), [`model.ts`](../../modules/social/content/model.ts), [`TimeGrid.tsx`](../../packages/hq-ui/src/calendar/TimeGrid.tsx), [`PlanDraftDialog.tsx`](../../modules/social/content/PlanDraftDialog.tsx), [`timebox.ts`](../../modules/social/core/timebox.ts), [`port.ts`](../../modules/social/core/port.ts)
- **Selectors:** name `Timed calendar` (region); attr `data-time-day`; attr `data-grid-all-day`; attr `data-event-id`; text `Time grid is read-only`; name `Previous ${monthly ? 'month' : view}` (button); name `Resize start of` (button); text `overlaps another event`; attr `data-conflict`; class `hq-calendar-time-ghost`; text `Drag empty time or use ↑/↓ then Enter to create`; text `Double-click or press Enter to open Day`; class `hq-calendar-time-keyboard`; text `Plan draft`
- **States:** Seven days show an all-day row and timed drafts in the computer zone. Activating a day header opens Day. Supported, unpaused, idle grids offer a date and time proposal from empty time. Drag, double-click or keyboard selection opens Plan for… without a save. Move or resize a timed block at either edge in 15-minute steps. The landing preview and overlap cue precede a versioned change in the slot’s zone. All-day drops clear the time. Drafts with unresolved saves stay paused. Without time support timed events are disabled and date-only planning remains available
- **Keyboard:** On a time column, ↑/↓ adjusts the proposed start. Enter or Space opens the proposal. Escape cancels · TimeGrid: Alt+arrows move, Alt+Shift+↑/↓ resize the end, ↑/↓ on a focused resize handle nudge that edge by 15 minutes, Escape cancels
- **Shared components:** TimeGrid, Dialog
- **Evidence:** entry points, states and selectors derived from source (no check run): `unverified`

### Social Calendar Day view

`social.calendar-day` · status **built** · evidence unverified

- **Entry points:** Social Calendar → D or cycle to Day · Week header or Agenda date → double-click or use the keyboard
- **Source:** [`Calendar.tsx`](../../modules/social/content/Calendar.tsx), [`CalendarChip.tsx`](../../modules/social/content/CalendarChip.tsx), [`calendar-time.ts`](../../modules/social/content/calendar-time.ts), [`calendar.css`](../../modules/social/content/calendar.css), [`model.ts`](../../modules/social/content/model.ts), [`TimeGrid.tsx`](../../packages/hq-ui/src/calendar/TimeGrid.tsx), [`PlanDraftDialog.tsx`](../../modules/social/content/PlanDraftDialog.tsx)
- **Selectors:** name `Timed calendar` (region); attr `data-time-day`; attr `data-grid-all-day`; attr `data-event-id`; name `Next ${monthly ? 'month' : view}` (button); text `Drag empty time or use ↑/↓ then Enter to create`; text `Time grid is read-only`; text `Set time`
- **States:** Day shows one column and all-day drafts. Timed edits and empty-slot proposals use Week’s capability and pause checks. Agenda keeps the selected grid. V returns to Day from Agenda and cycles from Day to Month
- **Keyboard:** Shared time grid keys for movement, resize and empty-slot proposals
- **Shared components:** TimeGrid, Dialog
- **Evidence:** entry points, states and selectors derived from source (no check run): `unverified`

### Social Calendar Agenda

`social.calendar-agenda` · status **built** · evidence unverified

- **Entry points:** Social Calendar → Agenda button or A
- **Source:** [`Calendar.tsx`](../../modules/social/content/Calendar.tsx), [`CalendarChip.tsx`](../../modules/social/content/CalendarChip.tsx), [`calendar-time.ts`](../../modules/social/content/calendar-time.ts), [`calendar.css`](../../modules/social/content/calendar.css), [`model.ts`](../../modules/social/content/model.ts)
- **Selectors:** text `Agenda`, class `cal-chips`, class `cal-today-tag`, attr `data-chip-id`, text `Nothing planned in`, name `Planned drafts agenda` (region), text `Double-click or press Enter to open Day`, attr `data-drop-date`, text `Choose a date`
- **States:** The visible month groups drafts by displayed date. Headings open Day. Dated groups accept eligible drops. The grid button returns to the remembered layout. An empty month points to the undated tray, a nearby planned date or the lack of matching active drafts. Choose a date on empty Agenda returns to Month and targets the keyboard date. Offline copy explains paused moves
- **Keyboard:** Page Up/Down pages by month. V returns to the grid. Enter on a date opens Day
- **Shared components:** Button
- **Evidence:** entry points, states and selectors derived from source (no check run): `unverified`

### Social undated drafts tray

`social.calendar-tray` · status **built** · evidence unverified

- **Entry points:** Social Calendar → No date yet alongside Month, Week, Day or Agenda
- **Source:** [`Calendar.tsx`](../../modules/social/content/Calendar.tsx), [`CalendarChip.tsx`](../../modules/social/content/CalendarChip.tsx), [`calendar-time.ts`](../../modules/social/content/calendar-time.ts), [`calendar.css`](../../modules/social/content/calendar.css), [`model.ts`](../../modules/social/content/model.ts)
- **Selectors:** text `No date yet`, text `Undated drafts tray width`, attr `data-tray-collapsed`, attr `data-calendar-remove`, attr `data-drop-active`, text `Collapse undated drafts`, text `Show undated drafts`, text `Everything is planned`, text `No active drafts`, class `cal-tray-toggle`, class `cal-tray-hint`
- **States:** Active undated drafts follow the brand filter. The empty states distinguish all planned from no active drafts. Select a chip to plan it, drag to a date or supported time, or drop a planned draft here to clear its date and time. The tray remembers width in session up to 420 px. Below 72 px it collapses. Show undated drafts restores it. A collapsed tray keeps its heading and toggle. The expanded tray gives planning or offline guidance
- **Keyboard:** splitter keys per shared Splitter
- **Shared components:** Splitter, Button, StateView
- **Evidence:** entry points, states and selectors derived from source (no check run): `unverified`

## Cross-cutting

### Social references provider and links

`social.references` · status **built** · evidence unverified

- **Entry points:** Palette cross-HQ search; reference navigation; Overview "Linked across HQ"
- **Source:** [`index.ts`](../../modules/social/references/index.ts), [`LinkedAcrossHq.tsx`](../../modules/social/nav/LinkedAcrossHq.tsx), [`reference-providers.ts`](../../apps/desktop/src/reference-providers.ts), [`references.ts`](../../apps/desktop/src/references.ts)
- **Selectors:** text `Linked across HQ`; attr `` aria-label={`Open ${item.link.title} ``; text `Not available`
- **States:** envelopes for drafts, sources and runs resolve to Social destinations; unavailable targets keep the envelope and show a read-only notice
- **Shared components:** ReferencePort
- **Evidence:** entry points, states and selectors derived from source (no check run): `unverified`
