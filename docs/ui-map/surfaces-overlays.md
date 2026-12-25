# HQ UI map › dialogs and overlays

These cards pair dialogs, popovers, lightboxes and drawers with their triggers. For overlays that can cover a live Design preview, see the [native preview overlay fence](#native-preview-overlay-fence).

Each card is a surface. Fields: **Entry points** (how a user or another surface reaches it), **Destinations** (module-local route strings it accepts), **Source** (owning files), **Selectors** (stable handles: `name` = accessible name, `attr` = attribute, `class` = CSS class, `text` = visible text or title, `route`, `key` = storage key), **States**, **Keyboard**, **Shared components**, **Evidence** and, where they apply, **Missing / limits**. The same data, in machine-readable form, is in [`registry.json`](registry.json); the drift check in `apps/desktop/src/ui-map/ui-map.test.ts` keeps both honest. Evidence states are `unverified`, `verified`, `blocked` and `inconclusive`; a `verified` entry marked *(historical)* was observed on an earlier candidate and does not qualify the current source. Nothing in these cards was upgraded by running a check.

## Overlays

### Design command palette

`overlay.design-palette` · status **built** · evidence unverified

- **Entry points:** Fallback for Design without commands registered in a shell palette. Mod+K or the standalone Commands button
- **Source:** [`CommandPalette.tsx`](../../modules/design/ui/src/view/CommandPalette.tsx), [`palette.ts`](../../modules/design/ui/src/palette.ts), [`focus.ts`](../../modules/design/ui/src/focus.ts), [`DesignChrome.tsx`](../../modules/design/ui/src/view/DesignChrome.tsx), [`design-ui.css`](../../modules/design/ui/src/view/design-ui.css)
- **Selectors:** name `Command palette` (dialog); name `Commands` (listbox); text `Go to, open, show…`; class `hqd-palette`; attr `data-group-start`; class `hqd-palette-button`
- **States:** Desktop uses the shell palette. Standalone commands include areas, sections, views and actions. Project proposals require supplied candidates. Section commands run after navigation and focus the workspace
- **Keyboard:** Mod+K open; Escape closes; arrows, Enter
- **Shared components:** —
- **Evidence:** entry points, states and selectors derived from source (no check run): `unverified`
- **Note:** A host with navigation but no command registry can still leave Mod+K inside Design to this local palette.

### Design project switch prompt

`overlay.design-project-switch` · status **built** · evidence unverified

- **Entry points:** A Design project proposal from an injected palette candidate or section
- **Source:** [`ProjectSwitchPrompt.tsx`](../../modules/design/ui/src/view/ProjectSwitchPrompt.tsx), [`project-guard.ts`](../../modules/design/ui/src/project-guard.ts), [`DesignChrome.tsx`](../../modules/design/ui/src/view/DesignChrome.tsx), [`domain.tsx`](../../modules/design/ui/src/domain.tsx), [`ProjectScope.tsx`](../../modules/design/app/compose/views/ProjectScope.tsx)
- **Selectors:** text `hqd-prompt-title`; class `hqd-prompt`; text `hqd-prompt-body`
- **States:** The guard presents an alert dialog for a different context. Confirmation requires a host switch callback. The desktop adapter supplies none. Change project in the scope strip returns to Projects. The top-bar menu uses shell context selection directly
- **Keyboard:** Escape cancels; focus returns to the workspace
- **Evidence:** entry points, states and selectors derived from source (no check run): `unverified`

### Narrow navigation sheet

`overlay.navigation` · status **built** · evidence unverified

- **Entry points:** Below 1000 px, Open navigation, Ctrl/⌘+\ or activate the current compact domain · Right on a compact domain reveals its branch
- **Source:** [`Rail.tsx`](../../apps/desktop/src/shell/Rail.tsx), [`PresentationShell.tsx`](../../apps/desktop/src/PresentationShell.tsx), [`Sheet.tsx`](../../packages/hq-ui/src/components/Sheet.tsx), [`shell.css`](../../apps/desktop/src/shell/shell.css)
- **Selectors:** name `Navigation` (dialog); text `Open navigation`; class `shell-tree-sheet`; class `hq-sheet-scrim`; attr `data-hq-overlay`
- **States:** The start-side sheet shows full domain lists and Settings while the permanent rail, top bar and workspace are inert. Choosing a page closes the sheet and moves focus to the workspace. Settings has its own return target. A wider window dismisses the sheet without replacing the saved width. The active Work or Social branch carries live counts and context. The active Wiki can supply its own repository status and recent pages
- **Keyboard:** Focus starts on the requested or current domain. Tab stays inside. Escape closes and restores focus
- **Shared components:** Sheet, DisclosureNav
- **Evidence:** entry points, states and selectors derived from source (no check run): `unverified`

### Canvas toolbar popovers

`overlay.canvas-popovers` · status **built** · evidence unverified

- **Entry points:** Canvas tools → Add item or Add artboard · Canvas tools → Align and distribute when inspector controls are hidden
- **Source:** [`Toolbar.tsx`](../../modules/design/canvas/src/view/Toolbar.tsx), [`ToolButton.tsx`](../../modules/design/canvas/src/view/ToolButton.tsx), [`canvas.css`](../../modules/design/canvas/src/view/canvas.css)
- **Selectors:** name `Canvas tools` (toolbar); name `Add item` (dialog); name `Add artboard` (dialog); name `Align and distribute` (dialog); name `Find a version or item` (searchbox); class `hq-canvas-popover`
- **States:** Each trigger names a small dialog. The item chooser can be empty, filtered or holding a batch of versions. Artboards use presets. Arrangement actions depend on selection. An outside press, unavailable trigger or completed action closes the popover. View controls act directly
- **Keyboard:** Opening focuses the first input or button. Escape closes and restores the trigger
- **Shared components:** Presence
- **Evidence:** entry points, states and selectors derived from source (no check run): `unverified`

### Flow editor and hotspot controls

`overlay.flow-editor` · status **built** · evidence unverified

- **Entry points:** Flows → New flow or Edit flow → Screen links
- **Source:** [`FlowAuthoring.tsx`](../../modules/design/app/compose/views/FlowAuthoring.tsx), [`FlowEditor.tsx`](../../modules/design/app/compose/views/FlowEditor.tsx), [`FlowLinkEditor.tsx`](../../modules/design/app/compose/views/FlowLinkEditor.tsx), [`authoring.ts`](../../modules/design/flows/src/authoring.ts), [`flow-authoring.css`](../../modules/design/flows/src/flow-authoring.css), [`editor.mjs`](../../tests/acceptance/studio-author/editor.mjs)
- **Selectors:** class `hqd-flow-editor`; name `Screen links` (region); name `Add link` (button); text `Selected link`; text `Link name`; text `Destination`; text `Link area in pixels`; name `Remove link` (button); text `Discard your changes?`; name `Save changes` (button); name `Cancel` (button); name `Keep editing` (button); name `Discard changes` (button); name `Undo` (button); name `Close` (button); text `Version ID`; class `hqd-flow-drawing__link`
- **States:** Select a step and draw over the image or use Add link. Both paths edit one rectangle in source CSS pixels. A missing capture still leaves the number fields. Choose a link, name it, pick a screen or Back in link history, or remove it. Existing route, external or missing targets can be displayed. The picker does not author new external addresses. New or changed rectangles need positive size within the viewport. Scrim dismissal is off. Saving and discard confirmation suspend body edits. F8 reaches the notification actions. Keep editing returns focus to the preceding field or Cancel. Confirmation blocks Save while the editor is waiting for the discard choice. Tab from the replacement picker to Version ID. Enter reveals or hides the exact saved ID without saving the flow. Opening Version ID brings the wrapped identifier into view and keeps focus on the disclosure. The letter sits outside the link outline when space allows so the button underneath stays legible. The outline and pointer targets keep their source coordinates
- **Keyboard:** Tab through link and destination controls. X, Y, Width and Height provide a keyboard alternative to dragging. Cancel or Escape can prompt before discarding
- **Shared components:** Dialog, TextField, Select
- **Evidence:** entry points, states and selectors derived from source (no check run): `unverified`

### Flow player focus dialog

`overlay.flow-focus` · status **built** · evidence unverified

- **Entry points:** Player → Focus or F
- **Source:** [`FlowsView.tsx`](../../modules/design/app/compose/views/FlowsView.tsx), [`views.ts`](../../modules/design/flows/src/views.ts), [`flows.css`](../../modules/design/flows/src/flows.css)
- **Selectors:** class `hqd-flows__focus`; attr `data-player-focus`; attr `data-stage`; text `Exit focus`
- **States:** The desktop portal presents the current player in a titled dialog. The filmstrip and playback details stay out of focus mode. Closing restores the stage and current screen
- **Keyboard:** F toggles focus. Escape or Exit focus closes the dialog
- **Shared components:** Portal, Dialog
- **Evidence:** entry points, states and selectors derived from source (no check run): `unverified`

### Canvas hotspot editor

`overlay.canvas-hotspot` · status **built** · evidence unverified

- **Entry points:** Canvas → Link screens → select target and source flow → Set hotspot · Select a saved flow link → Enter, double-click or Inspector → Edit hotspot
- **Source:** [`ConnectHotspot.tsx`](../../modules/design/canvas/src/view/ConnectHotspot.tsx), [`CanvasWorkspace.tsx`](../../modules/design/canvas/src/view/CanvasWorkspace.tsx), [`useConnect.ts`](../../modules/design/canvas/src/view/useConnect.ts), [`board-connect-port.ts`](../../modules/design/app/compose/board-connect-port.ts)
- **Selectors:** text `Set hotspot`, text `Edit hotspot`, attr `data-hotspot-surface`, text `Link area in pixels`, text `Save link`, text `Save hotspot`, class `hq-canvas-hotspot-controls`, class `hq-canvas-hotspot-layer`
- **States:** Drag or click to position an area. Other links appear as dashed areas. A missing preview still allows pixel fields. Save link or Save hotspot checks the draft and source. A changed or uncertain result blocks another save until reconciled. Cancel leaves the draft unapplied. Numeric fields shrink to the panel width. The footer keeps Save and Cancel clear of notifications. F8 moves focus to available notifications
- **Keyboard:** Arrows move, Shift+arrows resize, Ctrl/⌘Z and Ctrl/⌘Shift+Z undo and redo area edits on the surface
- **Shared components:** Portal, Dialog, TextField
- **Evidence:** Draw and type an area, undo, save, reopen and check a competing change: `unverified`

### Canvas flow and link target choosers

`overlay.canvas-link-choosers` · status **built** · evidence unverified

- **Entry points:** Link screens with more than one eligible flow · Broken saved link → Choose where it goes
- **Source:** [`CanvasWorkspace.tsx`](../../modules/design/canvas/src/view/CanvasWorkspace.tsx), [`useConnect.ts`](../../modules/design/canvas/src/view/useConnect.ts), [`board-connect-port.ts`](../../modules/design/app/compose/board-connect-port.ts)
- **Selectors:** name `Add this link to which flow?` (dialog); class `hq-canvas-chooser`; class `hq-canvas-retarget`; attr `data-current`; text `Address to leave to`; name `Use this address` (button)
- **States:** Choose the source flow by title when more than one contains the screen. A separate repair dialog lists screens and the current target when available. Retarget to a screen, Back, or Leave the flow. Confirm an HTTP or HTTPS address to record it without opening it. A selection can still fail on a changed flow
- **Keyboard:** The first choice takes focus. Tab to another choice or address. Escape or Cancel exits without applying a choice
- **Evidence:** entry points, states and selectors derived from source (no check run): `unverified`

### Saved screen walkthrough

`overlay.walkthrough` · status **built** · evidence unverified

- **Entry points:** Projects → selected version → Play · Canvas → select a saved screen → Play from here
- **Source:** [`ScreenActions.tsx`](../../modules/design/app/compose/views/ScreenActions.tsx), [`ScreenPlayback.tsx`](../../modules/design/app/compose/views/ScreenPlayback.tsx), [`screen-actions.ts`](../../modules/design/app/compose/screen-actions.ts), [`views.ts`](../../modules/design/flows/src/views.ts), [`screen-places.ts`](../../modules/design/app/compose/screen-places.ts), [`project-resume.ts`](../../modules/design/app/compose/project-resume.ts), [`Opening.tsx`](../../modules/design/ui/src/view/Opening.tsx)
- **Selectors:** class `hqd-walkthrough`, name `Play in flow`, text `Quick play`, text `Save as flow`, name `Flow name`, text `Back to playback`, text `Opening walkthrough…`
- **States:** Requires a saved capture. Play in flow selects between matching saved flows at the exact step. Otherwise Quick play pins the chosen version and uses the latest eligible screens from other views. Save as flow → Flow name → Save flow persists a quick walkthrough. Stale or uncertain results lock resubmission. Failed loading offers Try again. Comment opens a pinned review. Back to playback resumes it. Closing the walkthrough returns to the original selection. Play from here always opens the requested version. When an earlier session of the same walkthrough reached a different step, Resume offers that step only after checking its identity, version and capture. Without a focused flow, a screen shared by multiple flows prompts for a choice. A changed or missing focused flow holds playback until the selection is checked.
- **Keyboard:** Tab through dialog controls. Left and Right step through the player. C opens review when available
- **Shared components:** Dialog, Portal, SavedScreenReview
- **Evidence:** Play an older version through both entry points, comment, return, then save a quick walkthrough: `unverified`

### Design saved screen review dialog

`overlay.screen-review` · status **built** · evidence unverified

- **Entry points:** Flows → Player → Comment or C on a captured screen · Projects → selected version → Annotate or Canvas → selected saved screen → Comment · Walkthrough → Comment opens embedded review
- **Source:** [`FlowsView.tsx`](../../modules/design/app/compose/views/FlowsView.tsx), [`ScreenReviewDialog.tsx`](../../modules/design/app/compose/views/ScreenReviewDialog.tsx), [`AnnotationsView.tsx`](../../modules/design/app/compose/views/AnnotationsView.tsx), [`screen-review-dialog.css`](../../modules/design/app/compose/views/screen-review-dialog.css), [`ScreenActions.tsx`](../../modules/design/app/compose/views/ScreenActions.tsx), [`CanvasView.tsx`](../../modules/design/app/compose/views/CanvasView.tsx), [`ProjectsView.tsx`](../../modules/design/app/compose/views/ProjectsView.tsx), [`ScreenPlayback.tsx`](../../modules/design/app/compose/views/ScreenPlayback.tsx), [`SavedVisualEdit.tsx`](../../modules/design/app/compose/views/SavedVisualEdit.tsx), [`InteractiveEdit.tsx`](../../modules/design/app/compose/views/InteractiveEdit.tsx), [`visual-edits.ts`](../../modules/design/app/compose/visual-edits.ts), [`Opening.tsx`](../../modules/design/ui/src/view/Opening.tsx)
- **Selectors:** class `hqd-screen-review`, class `hqd-review-return`, name `Back to flow` (button), text `Opening review`, text `The saved version does not match this screen`, text `Back to playback`, text `Play from here`, name `Visual edit` (button), name `Mock up area` (button)
- **States:** The caller remains mounted while feedback loads. Review pins project, version and capture digest. An absent or mismatched capture blocks markup. Read failures offer retry. A matching screen provides saved annotations and the explicit draft action. Return to the calling project, board or flow with its selection. Back to playback resumes a walkthrough. Open in Requests leaves the section separately. A verified saved screen supports a local visual edit and exact-version draft with no open website. An unavailable or incorrectly sized image cannot save a mockup. Nested visual editing keeps the action row clear of confirmation notices as they appear and expire. Keyboard and pointer entry from Canvas can start a visual edit directly. Closing the mockup returns to the saved review, then to the original selection. A changed visual comment pauses Quit. Saving it adds a single entry to comment history. If the write cannot be confirmed, review the existing entry before making another change
- **Keyboard:** Tab within the dialog. Escape or the caller’s return control closes it
- **Shared components:** Portal, Dialog, Button
- **Evidence:** entry points, states and selectors derived from source (no check run): `unverified`

### Design unsaved review edits

`overlay.review-close` · status **built** · evidence unverified

- **Entry points:** Close the desktop window or Quit while an edit to a saved screen or live review cannot be confirmed · A pending save can finish after leaving Design
- **Source:** [`App.tsx`](../../apps/desktop/src/App.tsx), [`review-close.ts`](../../modules/design/app/compose/review-close.ts), [`ReviewCloseBoundary.tsx`](../../modules/design/app/compose/ReviewCloseBoundary.tsx)
- **Selectors:** name `Review unsaved edits` (dialog), name `Local review text` (textbox), name `Keep editing` (button), name `Allow close without saving` (button)
- **States:** Pending writes keep the window open. A successful save asks you to close again. If saving fails, copy the local text or return to the editor. HQ never retries a write with an uncertain outcome on close. The loss acknowledgement enables Allow close without saving for the next attempt only. Later edits invalidate this choice
- **Keyboard:** Focus starts on Keep editing. Escape returns without discarding. Tab reaches the read-only text, checkbox and actions
- **Shared components:** Portal, Dialog, Button
- **Evidence:** Close during an unconfirmed save and review local text: `unverified`

### Reference details lightbox

`overlay.reference-lightbox` · status **built** · evidence unverified

- **Entry points:** References → open a result card · Saved link → View saved link · Previous or Next reference
- **Source:** [`ReferenceLightbox.tsx`](../../modules/design/references/ui/ReferenceLightbox.tsx), [`ReferenceGrid.tsx`](../../modules/design/references/ui/ReferenceGrid.tsx), [`references.css`](../../modules/design/references/ui/references.css), [`ScreenViewer.tsx`](../../modules/design/references/ui/ScreenViewer.tsx), [`ReferenceLibraryPanel.tsx`](../../modules/design/references/ui/ReferenceLibraryPanel.tsx), [`ReferenceLibraryView.tsx`](../../modules/design/references/ui/ReferenceLibraryView.tsx)
- **Selectors:** class `hq-refs-lightbox`, text `Close reference details`, name `Previous reference` (button), name `Next reference` (button), name `Reference details`, attr `data-presentation`, text `Hide details`, text `Actual size`, attr `data-zoomed`, attr `data-focused`, name `Edit reference` (form), name `Save details` (button), text `Copy address`, text `Show address`, text `Edit details`, text `Full size image. Scroll or use arrow keys to pan.`
- **States:** The modal opens on a heading with preserved image or loading, unavailable and link-only states. Hide details enlarges the stage. Actual size adds a focusable pan region. Fit image returns to the fitted view. Inspect provenance, rights and usage, star, use in project, queue for Taste, manage collections or edit title, notes and patterns. Failed writes keep the draft. Link-only entries offer copy and separate screenshot import. Moving within results resets the detail scroll and focuses the heading or count. Closing attempts to restore the source card. Filter changes can remove it. The inspector stays mounted while hidden. Unsaved detail edits can survive stepping and closing within the same mounted library. A missing clipboard callback offers Show address. A repeated bookmark opens the original with an inline Already saved message. Closing or stepping away clears the message
- **Keyboard:** Left/Right navigate outside text, selection and zoomed controls. Arrows pan a focused full-size image. Escape closes the dialog
- **Shared components:** Dialog, PreservedContent, Button
- **Evidence:** lightbox open, Previous/Next, Escape and body scroll (no check recorded for this component): `unverified` — the 2026-10-21 checks in references.md predate this lightbox, which was added on 2026-11-03; native, current head: `unverified`
- **See also:** [References library](references.md)

### Reference flow screen viewer

`overlay.reference-flow` · status **built** · evidence unverified

- **Entry points:** References → a single Flow button or Browse flows picker · Reference graph → flow subject → View flow
- **Source:** [`ReferenceFlowViewer.tsx`](../../modules/design/references/ui/ReferenceFlowViewer.tsx), [`ReferenceGraphPanel.tsx`](../../modules/design/references/ui/ReferenceGraphPanel.tsx), [`ReferenceGraphView.tsx`](../../modules/design/references/ui/ReferenceGraphView.tsx), [`graph-view-model.ts`](../../modules/design/references/ui/graph-view-model.ts), [`ScreenViewer.tsx`](../../modules/design/references/ui/ScreenViewer.tsx)
- **Selectors:** class `hq-refs-flow-picker`; name `Browse flows` (combobox); name `Flow screens` (list); name `Flow details` (complementary); name `Previous screen` (button); name `Next screen` (button); name `Close flow` (button); text `This step has no saved capture`; text `Reload graph`
- **States:** Available for app flows with declared screens. The viewer follows their order and shows each screen’s latest available record. Missing capture, loading and unavailable preview are distinct. Jump to a numbered step, hide details or view a full-size image. Details show provenance, availability, evidence, rights and project pin status. Graph errors offer reload. The viewer browses reference captures only. It has no editable hotspot graph or live playback. Hiding details preserves the mounted inspector. Changing steps resets its content position and moves focus to the heading or counter
- **Keyboard:** Left/Right or Previous and Next move within bounds. Zoomed image focus uses arrows for panning. Escape closes
- **Shared components:** Dialog, PreservedContent, StatusChip
- **Evidence:** entry points, states and selectors derived from source (no check run): `unverified`

### Link picker dialog

`overlay.link-picker` · status **built** · evidence unverified

- **Entry points:** Social draft → Link to… · Work card detail → HQ links → Link to…
- **Source:** [`LinkPicker.tsx`](../../packages/hq-ui/src/references/LinkPicker.tsx), [`DraftLinks.tsx`](../../modules/social/content/DraftLinks.tsx), [`HqLinks.tsx`](../../modules/work/detail/HqLinks.tsx), [`references.css`](../../packages/hq-ui/src/references/references.css)
- **Selectors:** text `Link to…`, text `Selection never starts work`, class `hq-reference-tray`, text `Retry search`, name `Search references`, name `Reference results`, class `hq-reference-search-line`, text `Already linked`
- **States:** A reference port enables search in the current project. Selecting a result starts no work. A results tray reserves space below search as matches or a retry notice arrive. Retry search refocuses the field. Up to 30 results with project and provenance. An existing link or the 30-link limit disables selection. In Work, a link kept in the offline queue counts as added and can be undone until it is sent or changed again
- **Keyboard:** Up and Down wrap through results. Enter chooses the active eligible row. Tab stays inside the dialog. Escape closes
- **Evidence:** entry points, states and selectors derived from source (no check run): `unverified`

### Discovery project details panel

`overlay.discovery-details` · status **built** · evidence unverified

- **Entry points:** Design → Project tools → Discovery → source card · Explore → Details
- **Source:** [`CatalogView.ts`](../../modules/design/discovery/src/CatalogView.ts), [`discovery.css`](../../modules/design/discovery/src/discovery.css), [`DiscoveryView.tsx`](../../modules/design/app/compose/views/DiscoveryView.tsx)
- **Selectors:** class `discovery-details`; attr `discovery-details-title`; attr `data-autofocus`; class `discovery-scrim`; name `Close details` (button); text `Save for Taste`
- **States:** A non-modal dialog shows a read-only preview and source facts beside the grid or over it with a scrim. Desktop offers Save for Taste. A link action requires a separate callback the desktop omits. A filter change can remove the selected row
- **Keyboard:** Focus starts on Close details. Escape closes. Focus returns to the trigger if it is still mounted
- **Evidence:** entry points, states and selectors derived from source (no check run): `unverified`

### Social Manage brands dialog

`overlay.social-manage-brands` · status **built** · evidence unverified

- **Entry points:** Social brand controls → Manage in the desktop header row or standalone sidebar · Social Calendar → Calendar options → Manage brands when the domain supplies tools
- **Source:** [`SocialDomain.tsx`](../../modules/social/nav/SocialDomain.tsx), [`BrandSwitcher.tsx`](../../modules/social/nav/BrandSwitcher.tsx), [`BrandManager.tsx`](../../modules/social/content/BrandManager.tsx), [`shell.css`](../../apps/desktop/src/shell/shell.css), [`Calendar.tsx`](../../modules/social/content/Calendar.tsx)
- **Selectors:** text `Manage brands`; name `Brands` (list); text `Built in`
- **States:** open only when a workspace snapshot exists; paused message when the Social service is unreachable ("Changes are paused; your text is kept.")
- **Keyboard:** Dialog focus trap; Close button; Escape
- **Evidence:** entry points, states and selectors derived from source (no check run): `unverified`

### Social calendar draft dialog

`overlay.social-calendar-event` · status **built** · evidence unverified

- **Entry points:** Social Calendar → activate a draft chip in Month, Agenda, all-day row or tray, or a Week/Day timed event
- **Source:** [`Calendar.tsx`](../../modules/social/content/Calendar.tsx), [`CalendarChip.tsx`](../../modules/social/content/CalendarChip.tsx), [`calendar-time.ts`](../../modules/social/content/calendar-time.ts), [`actions.ts`](../../modules/social/content/actions.ts), [`timebox.ts`](../../modules/social/core/timebox.ts), [`port.ts`](../../modules/social/core/port.ts), [`TimeGrid.tsx`](../../packages/hq-ui/src/calendar/TimeGrid.tsx)
- **Selectors:** text `Open draft`; text `Clear date`; attr `data-chip-id`; text `Move to date`; text `Save planning time`; text `Set time`; text `Start time`; text `Duration (minutes)`; text `Overlaps another planned draft.`; class `cal-overlap`
- **States:** The dialog names the draft, brand, channel and current date. Open draft goes to Library. Clear date removes the date and slot. Set time needs editorial time support. The editor uses the existing slot zone or the computer zone. Save planning time checks 15-minute intervals ending by midnight and rejects invalid local times. Overlaps warn. A paused, busy, unresolved or unchanged move cannot be saved. Move to date can also remove the time while keeping a date. The calendar owns version checks and Undo. Cancel closes without moving the draft
- **Keyboard:** Dialog focus trap; Escape cancels
- **Shared components:** Dialog, Button, FieldError
- **Evidence:** entry points, states and selectors derived from source (no check run): `unverified`

### Social plan a draft

`overlay.social-plan-draft` · status **built** · evidence unverified

- **Entry points:** Social Calendar → Month day + or Shift+Enter · Week or Day → propose an empty time when supported and moves are available
- **Destinations:** `library/new`
- **Source:** [`Calendar.tsx`](../../modules/social/content/Calendar.tsx), [`PlanDraftDialog.tsx`](../../modules/social/content/PlanDraftDialog.tsx), [`model.ts`](../../modules/social/content/model.ts), [`Library.tsx`](../../modules/social/content/Library.tsx), [`TimeGrid.tsx`](../../packages/hq-ui/src/calendar/TimeGrid.tsx)
- **Selectors:** text `Plan for ${dateLabel(day)}`; text `Date only`; text `Undated draft`; text `Plan draft`; text `Start new draft`; text `Open unsaved draft`; text `This draft changed. Choose its current version.`; text `Overlaps another planned draft.`
- **States:** A proposed day or time range opens the dialog without a write. It can warn about overlap. Plan draft moves a selected undated draft. A changed version requires a new choice. Disabled, paused or unavailable moves cannot submit. Start new draft opens an unsaved Library editor with the proposal and a valid brand or default. Open unsaved draft preserves the existing editor and its original date. Neither action posts
- **Keyboard:** Enter or Space on a selected grid slot opens the dialog · Escape or Cancel dismisses the proposal
- **Shared components:** TimeGrid, Dialog, Button
- **Evidence:** entry points, states and selectors derived from source (no check run): `unverified`

### Social review stored dates

`overlay.social-review-dates` · status **built** · evidence unverified

- **Entry points:** Social Calendar → Some moves are paused → Review dates when the workspace is ready
- **Source:** [`Calendar.tsx`](../../modules/social/content/Calendar.tsx), [`CalendarChip.tsx`](../../modules/social/content/CalendarChip.tsx), [`actions.ts`](../../modules/social/content/actions.ts)
- **Selectors:** text `Some moves are paused`; text `Review dates`; name `Review stored dates` (dialog); text `Draft no longer in this workspace`; text `Keep paused`; text `Resume moves`; attr `data-unknown`
- **States:** An unknown move triggers one workspace read. A matching next version counts as saved. An unchanged version allows a fresh attempt. Unresolved drafts stay paused in session. The dialog lists the stored date, slot and version of each affected draft or reports it missing. Refresh is needed if the workspace is unavailable. Resume moves clears the pause for future edits when ready. It sends nothing and cannot determine the outcome of a prior move
- **Keyboard:** Escape or Keep paused closes the review without resuming
- **Shared components:** InlineNotice, Dialog, Button
- **Evidence:** entry points, states and selectors derived from source (no check run): `unverified`

### Social draft editor confirmations

`overlay.social-draft-confirms` · status **built** · evidence unverified

- **Entry points:** Social → Library composer: Close with unsaved changes; "Load their version" after a conflict
- **Source:** [`DraftEditor.tsx`](../../modules/social/content/DraftEditor.tsx)
- **Selectors:** text `Discard unsaved changes?`; text `Load their version?`; text `Keep editing`; attr `role="alertdialog"`
- **States:** two `alertdialog`s: discard and load-theirs; the conflict path never overwrites silently
- **Keyboard:** Dialog focus trap; Escape = Keep editing / Cancel
- **Evidence:** entry points, states and selectors derived from source (no check run): `unverified`

### Social unknown-outcome confirmation

`overlay.social-run-confirm` · status **built** · evidence unverified

- **Entry points:** Social → Workbenches: Run after a previous run ended with an unknown outcome
- **Source:** [`ToolWorkbench.tsx`](../../modules/social/workbench/ToolWorkbench.tsx), [`UnknownOutcome.tsx`](../../modules/social/workbench/UnknownOutcome.tsx)
- **Selectors:** text `The last run's outcome is unknown`; attr `role="alertdialog"`
- **States:** asks the user to check possible matches first; creating another run may duplicate the original; unknown matches read without resubmitting
- **Keyboard:** Dialog focus trap; Escape = Cancel
- **Evidence:** entry points, states and selectors derived from source (no check run): `unverified`

### Work Capture dialog

`overlay.work-capture` · status **built** · evidence unverified

- **Entry points:** Work → Status or date… or N outside typing · Board column add · Design Requests → Plan review
- **Source:** [`QuickCapture.tsx`](../../modules/work/capture/QuickCapture.tsx), [`capture.css`](../../modules/work/capture/capture.css), [`ToolbarCapture.tsx`](../../modules/work/nav/ToolbarCapture.tsx), [`keys.ts`](../../modules/work/nav/keys.ts), [`WorkDomain.tsx`](../../modules/work/nav/WorkDomain.tsx), [`review.ts`](../../modules/work/capture/review.ts)
- **Selectors:** text `Capture`, name `Quick capture` (group), text `Capture to Inbox…`, attr `data-wk-capture-target`, class `work-capture`, text `Status or date…`, text `Keep as HQ draft`, text `Remove date`, text `Plan review`, class `work-review-link`, class `work-review-match`, text `Create in Work`, text `Open card`, text `Link details`
- **States:** Expanding an idle toolbar preserves its title, day or week and any time range. Board add starts with the column status. Title is required. Choose status, accept a suggested date or add a day and kind. Saving to HQ drafts when offline is a separate choice. An unconfirmed submission goes to Work recovery for Check. A title typed while the last one is saving stays as the next one, without its date. Linked mode offers existing cards, an unavailable reason or a neutral title and explicit Create in Work. The dialog names the project and keeps the exact request ID and saved revision under Link details. Design text and attachments stay private
- **Keyboard:** In ordinary Capture, Enter saves and Shift+Enter saves and adds another. Linked mode requires the confirmation button. Escape closes an idle dialog
- **Shared components:** Dialog, Button
- **Evidence:** entry points, states and selectors derived from source (no check run): `unverified`

### Work detail sheet

`overlay.work-detail-sheet` · status **built** · evidence unverified

- **Entry points:** Work card detail when the work area is narrower than the sheet breakpoint (720 px)
- **Source:** [`DetailSheet.tsx`](../../modules/work/nav/DetailSheet.tsx), [`WorkDomain.tsx`](../../modules/work/nav/WorkDomain.tsx), [`CardDetail.tsx`](../../modules/work/detail/CardDetail.tsx), [`notification-clearance.ts`](../../modules/work/detail/notification-clearance.ts), [`nav.css`](../../modules/work/nav/nav.css)
- **Selectors:** class `wd-sheet`; text `Card details`
- **States:** shared `Dialog` containing CardDetail below 720 px; side pane above. When a notification covers the bottom of the sheet, the dialog body shortens so the last actions can scroll into view
- **Keyboard:** Dialog focus trap; Escape closes and restores focus to the card
- **Evidence:** entry points, states and selectors derived from source (no check run): `unverified`

### Work calendar drop and schedule dialogs

`overlay.work-calendar-dialogs` · status **built** · evidence unverified

- **Entry points:** Calendar → drop an Unscheduled item onto a day or time · Calendar → Schedule → Pick another day… or Set day & time…, or a day chip → Edit date & time… · Weekly plan → Set time, Edit time or Plan for… → Choose date, time & kind…
- **Source:** [`Calendar.tsx`](../../modules/work/views/Calendar.tsx), [`calendar.css`](../../modules/work/views/calendar.css), [`ScheduleDialog.tsx`](../../modules/work/views/ScheduleDialog.tsx), [`PlanWeek.tsx`](../../modules/work/views/PlanWeek.tsx), [`schedule.css`](../../modules/work/views/schedule.css), [`moves.ts`](../../modules/work/views/moves.ts)
- **Selectors:** text `Add to ${dayText(dropChoice.day)} as…`, class `wv-kind-choice`, class `wv-picker`, name `Kind of date` (group), text `Set time`, text `Start time`, text `Minutes`, text `No end time`, text `Overlaps another planned time.`, text `Save date`, name `Duration`, text `Change the date, kind or time to save.`
- **States:** Add to [day] as… shows the proposed day and any time range. Choosing a kind commits the drop. Target is highlighted. A blocked drop explains why. Schedule or Edit date for… offers Day, kind and optional Set time. The zone comes from the entry or Planner. Blank Minutes leaves the end unset. The editor preserves the note and other dates. A week-only date becomes a day on save. Unchanged or blocked edits and invalid durations cannot submit. The end must precede midnight. An overlap warns and still allows saving. Cancel discards the proposal. Duration presets include No end time. An unchanged proposal asks for a date, kind or time change
- **Keyboard:** Enter in a date, time or duration field submits an eligible edit · Escape or Cancel closes the dialog
- **Shared components:** Dialog, Button
- **Evidence:** entry points, states and selectors derived from source (no check run): `unverified`

### Wiki Browse drawer

`overlay.wiki-browse` · status **built** · evidence unverified

- **Entry points:** Standalone Wiki → Browse at a container width of 839 px or less. Desktop uses the shell Navigation sheet instead
- **Source:** [`view.ts`](../../modules/wiki/ui/src/view.ts), [`view-topbar.ts`](../../modules/wiki/ui/src/view-topbar.ts), [`view-sidebar.ts`](../../modules/wiki/ui/src/view-sidebar.ts), [`wiki-chrome.css`](../../modules/wiki/ui/src/wiki-chrome.css)
- **Selectors:** name `Browse` (button); name `Close navigation` (button); class `wiki-sidebar`; class `wiki-scrim`; attr `data-sidebar`; attr `data-within`; attr `data-side`
- **States:** Standalone navigation sits inline above the breakpoint. In the drawer focus goes to a current or containing row or the first button. Home, repositories with status, up to eight recent pages and an optional Wiki settings link share the drawer. Duplicate recent titles include scope. Choose a destination, press Close navigation or activate the scrim to dismiss it
- **Keyboard:** Tab and Shift+Tab wrap among drawer buttons. Escape closes it. / moves to search outside typing
- **Evidence:** entry points, states and selectors derived from source (no check run): `unverified`

### Wiki history popover

`overlay.wiki-history` · status **built** · evidence unverified

- **Entry points:** Wiki header → History
- **Source:** [`view-history.ts`](../../modules/wiki/ui/src/view-history.ts), [`view-topbar.ts`](../../modules/wiki/ui/src/view-topbar.ts), [`view.ts`](../../modules/wiki/ui/src/view.ts), [`history.ts`](../../modules/wiki/ui/src/history.ts)
- **Selectors:** name `Session history` (navigation); name `History` (button); class `wiki-history-item`; attr `data-entry`; text `Current`
- **States:** The reverse-ordered list focuses the current step. Choosing a different entry jumps within the existing history. Selecting the current step returns focus to History. Outside press or focus leaving the wrapper closes the list
- **Keyboard:** ↑/↓, Home and End move between entries. Enter activates. Escape restores focus to History
- **Evidence:** entry points, states and selectors derived from source (no check run): `unverified`

### Wiki link previews

`overlay.wiki-preview` · status **built** · evidence unverified

- **Entry points:** Hover or focus an eligible reader link or backlink
- **Source:** [`view-preview.ts`](../../modules/wiki/ui/src/view-preview.ts), [`render-ast.ts`](../../modules/wiki/ui/src/render-ast.ts), [`view-links.ts`](../../modules/wiki/ui/src/view-links.ts), [`reader-model.ts`](../../modules/wiki/ui/src/reader-model.ts), [`wiki-reader.css`](../../modules/wiki/ui/src/wiki-reader.css)
- **Selectors:** attr `data-preview`; class `wiki-preview-body`; class `wiki-anchor-on`; class `wiki-preview`
- **States:** One supplementary card can appear after 350 ms hover or 500 ms focus. Its content is hidden from assistive technology and never takes focus. Resolved page previews can warm the reader cache. Backlinks use context when available. Ambiguous, missing and external targets explain their state without changing activation. Scroll or blur can dismiss the card. Pointer leave has a short grace interval
- **Keyboard:** Escape dismisses the preview first. The link retains its activation behavior
- **Evidence:** entry points, states and selectors derived from source (no check run): `unverified`

### Native preview overlay fence

`overlay.native-preview-fence` · status **built** · evidence unverified, verified

- **Entry points:** An HQ dialog, sheet, menu or marked overlay over the live Design workbench · Settings, capture review, offscreen frame or hidden document
- **Source:** [`InteractivePanel.tsx`](../../modules/design/app/compose/views/InteractivePanel.tsx), [`preview-frame.ts`](../../modules/design/app/compose/preview-frame.ts), [`PresentationShell.tsx`](../../apps/desktop/src/PresentationShell.tsx), [`interactive-runtime.ts`](../../apps/desktop/src/interactive-runtime.ts), [`InteractiveReview.tsx`](../../modules/design/app/compose/views/InteractiveReview.tsx), [`Rail.tsx`](../../apps/desktop/src/shell/Rail.tsx)
- **Selectors:** text `[role="dialog"], [aria-modal="true"], dialog[open], [data-hq-overlay="open"]`; attr `data-hq-overlay`
- **States:** The renderer observes overlay markers, visibility, scrolling and frame size before placing native content. Settings also sends an explicit overlay signal. Exit animations keep marked layers fenced while mounted. A tooltip marker alone does not match. Restoring the view still depends on a visible frame and a live session
- **Evidence:** Settings hiding and restoring one preview session (packaged app, candidate e9d98e6): `verified` (historical); other overlays over a live preview: `unverified`
- **Missing / limits:** Overlays over live Design content need a matching marker or an explicit host signal. Browser fixtures cannot establish whether a native view hides and restores correctly.
