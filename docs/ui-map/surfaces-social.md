# HQ UI map › Social

Social is a workspace-scoped domain (brands, drafts, calendar, analysis workbenches). Sections come from `NAV_ITEMS` in `modules/social/nav/routes.ts`: Overview, Sources, Workbenches, Library, Calendar, Run history and (under "Later") Channels & accounts. Nothing in Social posts or collects anything automatically; Library and Calendar make content-class calls only, and only an explicit Run submits a workbench run.

Each card is a surface. Fields: **Entry points** (how a user or another surface reaches it), **Destinations** (module-local route strings it accepts), **Source** (owning files), **Selectors** (stable handles: `name` = accessible name, `attr` = attribute, `class` = CSS class, `text` = visible text or title, `route`, `key` = storage key), **States**, **Keyboard**, **Shared components**, **Evidence** and, where they apply, **Missing / limits**. The same data, in machine-readable form, is in [`registry.json`](registry.json); the drift check in `apps/desktop/src/ui-map/ui-map.test.ts` keeps both honest. Evidence states are `unverified`, `verified`, `blocked` and `inconclusive`; a `verified` entry marked *(historical)* was observed on an earlier candidate and does not qualify the current source. Nothing in these cards was upgraded by running a check.

Existing detailed note: [social-calendar.md](social-calendar.md) and the [Social lane handoff](../handoffs/hq-life-20261103/f3-social.md).

## Frame and navigation

### Social domain frame

`social.frame` · status **built** · evidence unverified, verified

- **Entry points:** Rail → Social (Ctrl/⌘+2); palette Go to → Social and its sections; reference navigation to a draft, source or run; Settings set-up links return here
- **Destinations:** `overview (alias home)`, `sources[/<sourceId>]`, `workbenches[/<toolId>]`, `runs[/<runId>]`, `library[/<draftId>|new]`, `calendar[/<YYYY-MM>]`, `channels`
- **Source:** [`index.tsx`](../../modules/social/index.tsx), [`SocialDomain.tsx`](../../modules/social/nav/SocialDomain.tsx), [`routes.ts`](../../modules/social/nav/routes.ts), [`workspace.ts`](../../modules/social/nav/workspace.ts), [`brand.ts`](../../modules/social/nav/brand.ts), [`freshness.tsx`](../../modules/social/nav/freshness.tsx), [`frame.tsx`](../../modules/social/ui/frame.tsx), [`social-ui.css`](../../modules/social/ui/social-ui.css), [`nav.css`](../../modules/social/nav/nav.css)
- **Selectors:** name `Social workspace` (complementary); name `Social` (navigation); class `sd-domain`; class `sd-side`; class `sd-main`; class `sd-nav-item`; class `sd-view`; class `sd-side-foot`; text `Later`; text `Reference opened from`; text `This Social page doesn't exist`; text `Open overview`; text `Loading the Social workspace…`; text `Nothing has loaded yet.`; text `Social workspace synced again`; text `The Social service is unreachable`; text `The Social workspace could not be refreshed`; key `hq.social.sidebar.v1`
- **States:** first load: skeleton page with the section title and "Loading the Social workspace…"; failed first load: h1, "Nothing has loaded yet.", the failure notice with one Try again ("Trying again…" while it reads) and no placeholder panels beneath it; unknown destination: StateView "This Social page doesn't exist" with Open overview (nothing changed); service unreachable: toast and paused saving, calendar moves and runs; text kept ("Changes are paused; your text is kept."); failed refresh: keeps working on the data shown with a stale notice; a toast "Social workspace synced again" when it recovers; example workspace: footer line "Example workspace. Analysis runs on data you supply; nothing is collected or posted."; reference opened from another place shows a "Reference opened from <place>." note; proposed link to a different HQ project shows the mismatch banner and never switches projects
- **Keyboard:** N starts a new draft (library/new) from anywhere in Social unless typing or a dialog is open; sidebar splitter: ArrowRight reopens it when collapsed
- **Shared components:** Button, Dialog, InlineNotice, Skeleton, Splitter, StateView, toast
- **Evidence:** Social calendar and Library empty-state captures, synthetic fixture harness (port 4184): `verified` (historical) — 2026-10-21; all frame journeys at this head (layout, light/dark, narrow, keyboard, native): `unverified`
- **Note:** The example (fictional) workspace seed is wired by the shell, not by module source alone; real posting is unavailable.
- **Note:** Section pages Overview, Sources, Workbenches, Run history and Channels render in `.sx-page`; Library and Calendar are wrapped in `.sx-page--wide` with a PageHeader and a "New draft" button.
- **See also:** [Social calendar and recovery notes](social-calendar.md), [Social lane handoff](../handoffs/hq-life-20261103/f3-social.md)

### Social sidebar navigation

`social.sidebar-nav` · status **built** · evidence unverified

- **Entry points:** Left sidebar of the Social domain (collapsible, 0–320 px)
- **Source:** [`SocialDomain.tsx`](../../modules/social/nav/SocialDomain.tsx), [`routes.ts`](../../modules/social/nav/routes.ts), [`brand.ts`](../../modules/social/nav/brand.ts), [`icons.tsx`](../../modules/social/ui/icons.tsx), [`nav.css`](../../modules/social/nav/nav.css)
- **Selectors:** name `Social` (navigation); name `Social sidebar` (separator); class `sd-nav-item`; class `sd-nav-label`; class `sd-tag`; class `sd-nav-dirty`; class `sd-nav-live`; class `sd-nav-count`; class `sd-group`; text `Unsaved changes`; text `A run is in progress`; route `channels`; key `hq.social.sidebar.v1`
- **States:** main group: Overview, Sources, Workbenches, Library, Calendar, Run history; "Later" group: Channels & accounts; selected item has `aria-current="page"`; an item re-selected goes to its default destination, otherwise to its remembered one; badges: unsaved draft dot ("Unsaved changes"), run-in-progress dot ("A run is in progress"), counts; sidebar width persists in `hq.social.sidebar.v1`; collapsed width 0 hides the aside
- **Keyboard:** splitter keys per shared Splitter; ArrowRight on a collapsed splitter reopens the sidebar
- **Shared components:** Splitter
- **Evidence:** entry points, states and selectors derived from source (no check run): `unverified`

### Social brand switcher

`social.brand-switcher` · status **built** · evidence unverified

- **Entry points:** Top of the Social sidebar
- **Source:** [`BrandSwitcher.tsx`](../../modules/social/nav/BrandSwitcher.tsx), [`brand.ts`](../../modules/social/nav/brand.ts), [`SocialDomain.tsx`](../../modules/social/nav/SocialDomain.tsx), [`BrandManager.tsx`](../../modules/social/content/BrandManager.tsx)
- **Selectors:** class `sd-brand`; class `sd-brand-picker`; class `sd-brand-manage`; class `sd-brand-label`; text `All brands`; text `Brands unavailable`; text `Loading brands…`; text `Manage brands`; text `Proposed link to a different HQ project. HQ did not switch.`
- **States:** native select: All brands plus one option per brand; disabled until the workspace loads; "Brands unavailable" when the workspace could not load; brand choice scopes Overview, Library and Calendar and is remembered per session; linked-project line and mismatch banner when the brand names a different HQ project (RC-7)
- **Keyboard:** native select keys
- **Evidence:** entry points, states and selectors derived from source (no check run): `unverified`
- **See also:** [Social Manage brands dialog](surfaces-overlays.md#social-manage-brands-dialog)

### Social sync status pill

`social.sync-pill` · status **built** · evidence unverified

- **Entry points:** Page header of every Social section (right end)
- **Source:** [`frame.tsx`](../../modules/social/ui/frame.tsx), [`social-ui.css`](../../modules/social/ui/social-ui.css), [`freshness.tsx`](../../modules/social/nav/freshness.tsx), [`session.ts`](../../modules/social/core/session.ts)
- **Selectors:** class `sx-sync`; class `sx-sync-pill`; class `sx-sync-panel`; name `Social workspace status` (group); attr `data-tone`; text `Offline · last synced `; text `Not refreshed · showing data from `; text `Synced with the Social service`; text `Example workspace`; text `Reading the Social workspace…`; text `Checking again never resends a run.`
- **States:** tones: connecting, refreshing, synced, example, stale, offline; popover explains what is paused while unreachable and that checking again only reads, never resends a run; "Data as of <time>" from the last snapshot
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
- **States:** panels: Needs attention, Next up (planned drafts), Recent research (runs) with their empty titles; brand scope "all" or one brand; references panel "Linked across HQ" when a reference port exists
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

- **Entry points:** Social → Library; destination `library`, `library/<draftId>`, `library/new` (N); "New draft" in the page header
- **Destinations:** `library`, `library/<draftId>`, `library/new`
- **Source:** [`Library.tsx`](../../modules/social/content/Library.tsx), [`SocialContent.tsx`](../../modules/social/content/SocialContent.tsx), [`model.ts`](../../modules/social/content/model.ts), [`actions.ts`](../../modules/social/content/actions.ts), [`library.css`](../../modules/social/content/library.css), [`content.css`](../../modules/social/content/content.css)
- **Selectors:** name `Filter drafts` (group); name `Drafts` (list); name `Search`; class `soc-lib-toggle`; text `Search drafts`; text `No drafts yet`; text `No drafts match these filters`; text `Select a draft`; text `This draft is not in the workspace`; text `Show draft list`; text `Hide draft list`; text `Resize draft list`; attr `data-selected`; attr `data-collapsed`; attr `data-detail`; key `hq.social.library-panel.v1`
- **States:** filters: Brand, Channel, Planned date, a Active/Archived/All segmented control and search with a Clear action; counts; empty library (representative shared StateView) / no matches / unknown draft titles; list and composer share the width with a splitter; below 780 px they take turns (list toggle "Show/Hide draft list"); unreachable service pauses saving with the paused message; text kept
- **Keyboard:** splitter keys per shared Splitter; each draft row is a button (`aria-current` on the open draft)
- **Shared components:** StateView, Splitter, Button
- **Evidence:** empty Library StateView at 760 px (synthetic fixture): `verified` (historical) — 2026-10-21; list/composer layout, filters, native: `unverified`
- **See also:** [Social calendar and recovery notes](social-calendar.md)

### Social draft composer

`social.draft-editor` · status **built** · evidence unverified

- **Entry points:** Library → select a draft or New draft; Workbench "Start draft" from a result
- **Destinations:** `library/<draftId>`, `library/new`
- **Source:** [`DraftEditor.tsx`](../../modules/social/content/DraftEditor.tsx), [`SaveBar.tsx`](../../modules/social/content/composer/SaveBar.tsx), [`Checks.tsx`](../../modules/social/content/composer/Checks.tsx), [`ChannelPreview.tsx`](../../modules/social/content/composer/ChannelPreview.tsx), [`LimitRing.tsx`](../../modules/social/content/composer/LimitRing.tsx), [`channel.ts`](../../modules/social/content/composer/channel.ts), [`composer.css`](../../modules/social/content/composer/composer.css), [`DraftLinks.tsx`](../../modules/social/content/DraftLinks.tsx)
- **Selectors:** class `soc-cmp`; text `Write the post…`; text `A short title for finding this draft`; text `Channel preview`; text `Linked across HQ`; name `Back to all drafts` (button); name `Where this draft came from` (group); text `Save the draft to the library. It is never posted.`; text `Changed elsewhere.`; text `Close this draft`; text `Discard unsaved changes?`; text `Load their version?`; class `soc-savebar-row`
- **States:** fields: title, text, channel, brand, planned date; live channel preview and limit ring; checks list; save states: Not saved, Saving, saved, conflict ("Changed elsewhere." with Load their version), unknown outcome (check, never replay); closing with unsaved changes asks for confirmation; never posts: Save writes to the library only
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

- **Entry points:** Social → Calendar; destination `calendar` or `calendar/<YYYY-MM>`
- **Destinations:** `calendar`, `calendar/<YYYY-MM>`
- **Source:** [`Calendar.tsx`](../../modules/social/content/Calendar.tsx), [`CalendarChip.tsx`](../../modules/social/content/CalendarChip.tsx), [`calendar-time.ts`](../../modules/social/content/calendar-time.ts), [`calendar-motion.ts`](../../modules/social/content/calendar-motion.ts), [`calendar.css`](../../modules/social/content/calendar.css), [`model.ts`](../../modules/social/content/model.ts), [`SocialContent.tsx`](../../modules/social/content/SocialContent.tsx)
- **Selectors:** name `Calendar view` (radiogroup); text `Agenda`; text `Go to today`; name `Undo last calendar change` (button); name `Planned drafts, ` (table); attr `data-chip-id`; attr `data-drop-date`; attr `data-drop-active`; attr `data-outside`; attr `data-dragging`; class `cal-note`; class `cal-month`; class `cal-cell`; class `cal-status`; class `cal-undo-slot`; text `Your computer's time zone`
- **States:** view control: the kit's SegmentedControl, one Month / Week / Day / Agenda radio group (same four choices, order and control as Work); Agenda keeps the grid and date and lists the month it shows, so leaving Agenda returns to them; week starts on Sunday by default and on Monday when the `weekStart` prop says so (the shell passes the Planner's week start; Work uses the same setting); changing the view or the date slides the content in from the direction of travel (transform and opacity, `--hq-motion-distance-lg`, none under reduced motion); the first paint plays nothing; status row keeps a fixed height whether or not the "Moves are paused" note or the planned-draft nudge is shown, so the grid does not jump after the first edit; the Undo button's slot is reserved; nothing planned in the month ("Nothing planned in <Month>."); everything planned; moves pause while saving or unreachable ("Moves are paused", "Some moves are paused"); Undo offered after a move; brand filter select; drag a chip to a day; keyboard move through a dialog
- **Keyboard:** month cell arrows move a day (±1, ±7), Home/End week bounds; Enter/Space on a day number opens the week; chips: Enter opens the draft dialog
- **Shared components:** TimeGrid, SegmentedControl, Button, Dialog, SaveIndicator
- **Evidence:** separate Agenda toggle plus Month→Week→Day cycle button, pressed state, keyboard cycling, Agenda return to Day (synthetic fixture); superseded by the Month/Week/Day/Agenda group in this layer: `verified` (historical) — 2026-10-21; Month/Week/Day/Agenda group, Sunday-first week, zone label, tray drop, carried drag and Escape cancel (synthetic fixture, dev-preview example data, Electron/Xvfb): `verified` — 2026-12-01, layer D branch head; native pointer feel, light/dark, narrow at this head: `unverified`
- **See also:** [Social calendar and recovery notes](social-calendar.md), [Social calendar draft dialog](surfaces-overlays.md#social-calendar-draft-dialog)

### Social Calendar Month view

`social.calendar-month` · status **built** · evidence unverified

- **Entry points:** Calendar default view; the Month choice in the view group returns to it; destination `calendar/<YYYY-MM>`
- **Destinations:** `calendar/<YYYY-MM>`
- **Source:** [`Calendar.tsx`](../../modules/social/content/Calendar.tsx), [`CalendarChip.tsx`](../../modules/social/content/CalendarChip.tsx), [`calendar-time.ts`](../../modules/social/content/calendar-time.ts), [`calendar.css`](../../modules/social/content/calendar.css), [`model.ts`](../../modules/social/content/model.ts)
- **Selectors:** name `Planned drafts, ` (table); class `cal-month`; class `cal-cell`; class `cal-day-head`; class `cal-chips`; attr `data-drop-date`; attr `data-outside`; text `Double-click to open this week`; name `Previous ${monthly ? 'month' : view}` (button); name `Next ${monthly ? 'month' : view}` (button)
- **States:** month table of whole weeks (`monthGrid`); outside-month days dimmed; today marked with `aria-current="date"`; compact chips per day; double-click or Enter on a day number opens that week; previous/next change the month destination (accessible names "Previous month" / "Next month"); the same two buttons page the Agenda by month
- **Keyboard:** arrow keys move the focused day; Enter/Space opens the week
- **Shared components:** Button
- **Evidence:** entry points, states and selectors derived from source (no check run): `unverified`

### Social Calendar Week view

`social.calendar-week` · status **built** · evidence unverified

- **Entry points:** Month → the Week choice in the view group, or a day opened from Month
- **Source:** [`Calendar.tsx`](../../modules/social/content/Calendar.tsx), [`CalendarChip.tsx`](../../modules/social/content/CalendarChip.tsx), [`calendar-time.ts`](../../modules/social/content/calendar-time.ts), [`calendar.css`](../../modules/social/content/calendar.css), [`model.ts`](../../modules/social/content/model.ts), [`TimeGrid.tsx`](../../packages/hq-ui/src/calendar/TimeGrid.tsx)
- **Selectors:** name `Timed calendar` (region); attr `data-time-day`; attr `data-grid-all-day`; attr `data-event-id`; text `Time grid is read-only`; text `Double-click to open this week`; name `Previous ${monthly ? 'month' : view}` (button); name `Resize start of` (button); text `drag empty time to create`; text `overlaps another event`; attr `data-conflict`; class `hq-calendar-time-ghost`
- **States:** seven-day shared TimeGrid with an all-day row, starting on the configured week start; times are labelled with the zone they are shown in ("Your computer's time zone: <zone>"); carried drag: the event follows the pointer with a live time label, a dashed landing preview shows the snapped slot, the page edge auto-scrolls; Escape or losing the pointer cancels and writes nothing; one drop is one save; drag the top or bottom edge to resize (15-minute snap, cannot cross the opposite edge); overlapping events carry a warning edge and an "overlaps another event" name; drag empty time or double-click is NOT wired in Social (the composer cannot take a slot); only Work creates from the grid; snapped events commit on drop; disabled with the reason "Time grid is read-only" when moves are paused
- **Keyboard:** TimeGrid: Alt+arrows move, Alt+Shift+↑/↓ resize the end, ↑/↓ on a focused resize handle nudge that edge by 15 minutes, Escape cancels
- **Shared components:** TimeGrid
- **Evidence:** entry points, states and selectors derived from source (no check run): `unverified`

### Social Calendar Day view

`social.calendar-day` · status **built** · evidence unverified

- **Entry points:** Week → open a day, or the Day choice in the view group
- **Source:** [`Calendar.tsx`](../../modules/social/content/Calendar.tsx), [`CalendarChip.tsx`](../../modules/social/content/CalendarChip.tsx), [`calendar-time.ts`](../../modules/social/content/calendar-time.ts), [`calendar.css`](../../modules/social/content/calendar.css), [`model.ts`](../../modules/social/content/model.ts), [`TimeGrid.tsx`](../../packages/hq-ui/src/calendar/TimeGrid.tsx)
- **Selectors:** name `Timed calendar` (region); attr `data-time-day`; attr `data-grid-all-day`; attr `data-event-id`; name `Next ${monthly ? 'month' : view}` (button)
- **States:** single-day shared TimeGrid with the same gestures, labels and conflict cues as Week; the Month choice returns to Month
- **Keyboard:** TimeGrid keys per shared grid
- **Shared components:** TimeGrid
- **Evidence:** entry points, states and selectors derived from source (no check run): `unverified`

### Social Calendar Agenda

`social.calendar-agenda` · status **built** · evidence unverified

- **Entry points:** Calendar → the Agenda choice in the view group
- **Source:** [`Calendar.tsx`](../../modules/social/content/Calendar.tsx), [`CalendarChip.tsx`](../../modules/social/content/CalendarChip.tsx), [`calendar-time.ts`](../../modules/social/content/calendar-time.ts), [`calendar.css`](../../modules/social/content/calendar.css), [`model.ts`](../../modules/social/content/model.ts)
- **Selectors:** text `Agenda`; class `cal-chips`; class `cal-today-tag`; attr `data-chip-id`; text `Nothing planned in`
- **States:** dated list by day for the month shown; the Previous/Next buttons and the heading are month-based; leaving Agenda restores the grid and date; empty month: "Nothing planned in <Month>." with a hint that names the undated tray or the Library when relevant
- **Shared components:** Button
- **Evidence:** entry points, states and selectors derived from source (no check run): `unverified`

### Social undated drafts tray

`social.calendar-tray` · status **built** · evidence unverified

- **Entry points:** Month and week views, side tray
- **Source:** [`Calendar.tsx`](../../modules/social/content/Calendar.tsx), [`CalendarChip.tsx`](../../modules/social/content/CalendarChip.tsx), [`calendar-time.ts`](../../modules/social/content/calendar-time.ts), [`calendar.css`](../../modules/social/content/calendar.css), [`model.ts`](../../modules/social/content/model.ts)
- **Selectors:** text `No date yet`; text `Undated drafts tray width`; attr `data-tray-collapsed`; attr `data-calendar-remove`; attr `data-drop-active`
- **States:** lists drafts with no planned date; collapsible; drag a chip out to clear its date, or a tray draft onto a day; "Everything is planned" when empty
- **Keyboard:** splitter keys per shared Splitter
- **Shared components:** Splitter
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
