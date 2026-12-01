# HQ UI map › dialogs and overlays

Dialogs, popovers, lightboxes and fences that appear over a surface. Every overlay a user can open should be here with its trigger. New overlays must use one of the four native-preview fence markers (`[role="dialog"]`, `[aria-modal="true"]`, `dialog[open]`, `[data-hq-overlay="open"]`) or the native Design preview will paint over them.

Each card is a surface. Fields: **Entry points** (how a user or another surface reaches it), **Destinations** (module-local route strings it accepts), **Source** (owning files), **Selectors** (stable handles: `name` = accessible name, `attr` = attribute, `class` = CSS class, `text` = visible text or title, `route`, `key` = storage key), **States**, **Keyboard**, **Shared components**, **Evidence** and, where they apply, **Missing / limits**. The same data, in machine-readable form, is in [`registry.json`](registry.json); the drift check in `apps/desktop/src/ui-map/ui-map.test.ts` keeps both honest. Evidence states are `unverified`, `verified`, `blocked` and `inconclusive`; a `verified` entry marked *(historical)* was observed on an earlier candidate and does not qualify the current source. Nothing in these cards was upgraded by running a check.

## Overlays

### Design command palette

`overlay.design-palette` · status **built** · evidence unverified

- **Entry points:** Mod+K inside Design chrome, or the "Commands" button in the Design bar
- **Source:** [`CommandPalette.tsx`](../../modules/design/ui/src/view/CommandPalette.tsx), [`palette.ts`](../../modules/design/ui/src/palette.ts), [`focus.ts`](../../modules/design/ui/src/focus.ts), [`DesignChrome.tsx`](../../modules/design/ui/src/view/DesignChrome.tsx), [`design-ui.css`](../../modules/design/ui/src/view/design-ui.css)
- **Selectors:** name `Command palette` (dialog); name `Commands` (listbox); text `Go to, open, show…`; class `hqd-palette`; attr `data-group-start`; class `hqd-palette-button`
- **States:** groups: Go to, Sections, View, Commands, Projects (switch project via the prompt); section commands run after navigation and focus the workspace
- **Keyboard:** Mod+K open; Escape closes; arrows, Enter
- **Shared components:** —
- **Evidence:** entry points, states and selectors derived from source (no check run): `unverified`
- **Note:** Hosted mode (shell owns navigation): Mod+K opens Design’s palette only when the key starts inside `[data-hqd-chrome]`.

### Design project switch prompt

`overlay.design-project-switch` · status **built** · evidence unverified

- **Entry points:** Palette "Switch project to …", ProjectScope Change flow, reference navigation to another project
- **Source:** [`ProjectSwitchPrompt.tsx`](../../modules/design/ui/src/view/ProjectSwitchPrompt.tsx), [`project-guard.ts`](../../modules/design/ui/src/project-guard.ts), [`DesignChrome.tsx`](../../modules/design/ui/src/view/DesignChrome.tsx)
- **Selectors:** text `hqd-prompt-title`; class `hqd-prompt`; text `hqd-prompt-body`
- **States:** `alertdialog` asking for explicit confirmation; unavailable when the shell cannot switch projects (`requestProjectContext` null) — the prompt says so; confirming only requests a shell context change; it never dispatches work
- **Keyboard:** Escape cancels; focus returns to the workspace
- **Evidence:** entry points, states and selectors derived from source (no check run): `unverified`

### Canvas toolbar popovers

`overlay.canvas-popovers` · status **built** · evidence unverified

- **Entry points:** Canvas toolbar Insert and View buttons
- **Source:** [`Toolbar.tsx`](../../modules/design/canvas/src/view/Toolbar.tsx), [`ToolButton.tsx`](../../modules/design/canvas/src/view/ToolButton.tsx), [`canvas.css`](../../modules/design/canvas/src/view/canvas.css)
- **Selectors:** name `Canvas tools` (toolbar); text `Insert`; text `View`; text `Zoom in`; text `Zoom out`; class `hq-canvas-popover`
- **States:** popover `role="dialog"` named by its trigger label, drop-in motion
- **Keyboard:** toolbar buttons; Escape closes the popover
- **Evidence:** entry points, states and selectors derived from source (no check run): `unverified`

### Reference details lightbox

`overlay.reference-lightbox` · status **built** · evidence unverified

- **Entry points:** Design → Resources → References: select a card (title and source), Previous/Next reference
- **Source:** [`ReferenceLightbox.tsx`](../../modules/design/references/ui/ReferenceLightbox.tsx), [`ReferenceGrid.tsx`](../../modules/design/references/ui/ReferenceGrid.tsx), [`references.css`](../../modules/design/references/ui/references.css)
- **Selectors:** class `hq-refs-lightbox`; text `Close reference details`; name `Previous reference` (button); name `Next reference` (button); name `Reference details`; attr `data-presentation`
- **States:** modal `Dialog` with the full title, source, provenance and rights; image keeps its own colours; details body scrolls at 40vh when narrow
- **Keyboard:** Escape closes; Previous/Next buttons
- **Evidence:** lightbox open, Previous/Next, Escape and body scroll (no check recorded for this component): `unverified` — the 2026-10-21 checks in references.md predate this lightbox, which was added on 2026-11-03; native, current head: `unverified`
- **See also:** [References library](references.md)

### Link picker dialog

`overlay.link-picker` · status **built** · evidence unverified

- **Entry points:** Social draft links ("Link to…"); Work card detail HQ links
- **Source:** [`LinkPicker.tsx`](../../packages/hq-ui/src/references/LinkPicker.tsx), [`DraftLinks.tsx`](../../modules/social/content/DraftLinks.tsx), [`HqLinks.tsx`](../../modules/work/detail/HqLinks.tsx)
- **Selectors:** text `Link to…`; text `Selection never starts work`
- **States:** search references in the current project; selection never starts work; unavailable when no reference port is supplied
- **Keyboard:** Dialog focus trap; Escape closes
- **Evidence:** entry points, states and selectors derived from source (no check run): `unverified`

### Discovery project details panel

`overlay.discovery-details` · status **built** · evidence unverified

- **Entry points:** Design → Projects → Discovery: open a project card
- **Source:** [`CatalogView.ts`](../../modules/design/discovery/src/CatalogView.ts), [`discovery.css`](../../modules/design/discovery/src/discovery.css)
- **Selectors:** text `discovery-details`; text `discovery-details-title`; attr `data-autofocus`; class `discovery-details`
- **States:** non-modal `role="dialog"` (`aria-modal` false) with read-only source project details
- **Keyboard:** focus lands on the `data-autofocus` control; Escape closes
- **Evidence:** entry points, states and selectors derived from source (no check run): `unverified`

### Social Manage brands dialog

`overlay.social-manage-brands` · status **built** · evidence unverified

- **Entry points:** Social sidebar brand switcher → Manage
- **Source:** [`SocialDomain.tsx`](../../modules/social/nav/SocialDomain.tsx), [`BrandSwitcher.tsx`](../../modules/social/nav/BrandSwitcher.tsx), [`BrandManager.tsx`](../../modules/social/content/BrandManager.tsx)
- **Selectors:** text `Manage brands`; name `Brands` (list); text `Built in`
- **States:** open only when a workspace snapshot exists; paused message when the Social service is unreachable ("Changes are paused; your text is kept.")
- **Keyboard:** Dialog focus trap; Close button; Escape
- **Evidence:** entry points, states and selectors derived from source (no check run): `unverified`

### Social calendar draft dialog

`overlay.social-calendar-event` · status **built** · evidence unverified

- **Entry points:** Social → Calendar: select a chip (Enter) or tile
- **Source:** [`Calendar.tsx`](../../modules/social/content/Calendar.tsx), [`CalendarChip.tsx`](../../modules/social/content/CalendarChip.tsx), [`calendar-time.ts`](../../modules/social/content/calendar-time.ts)
- **Selectors:** text `Open draft`; text `Clear date`; attr `data-chip-id`
- **States:** move by keyboard: pick a date (and optional time) then confirm; actions disabled while saving or paused, with reasons; Undo offered after a move ("Undo the last calendar change")
- **Keyboard:** Dialog focus trap; Escape cancels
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

- **Entry points:** Work: N from anywhere outside typing, toolbar capture "Capture to Inbox…" (N for full capture), board column add
- **Source:** [`QuickCapture.tsx`](../../modules/work/capture/QuickCapture.tsx), [`capture.css`](../../modules/work/capture/capture.css), [`ToolbarCapture.tsx`](../../modules/work/nav/ToolbarCapture.tsx), [`keys.ts`](../../modules/work/nav/keys.ts)
- **Selectors:** text `Capture`; name `Quick capture` (group); text `Capture to Inbox…`; attr `data-wk-capture-target`; class `work-capture`
- **States:** title required; status and date kind pickers; Planner unreachable shows an alert; unknown saves offer Check and never replay
- **Keyboard:** N opens; Escape closes; submit with Enter in the title field
- **Evidence:** entry points, states and selectors derived from source (no check run): `unverified`

### Work detail sheet

`overlay.work-detail-sheet` · status **built** · evidence unverified

- **Entry points:** Work card detail when the work area is narrower than the sheet breakpoint (720 px)
- **Source:** [`DetailSheet.tsx`](../../modules/work/nav/DetailSheet.tsx), [`WorkDomain.tsx`](../../modules/work/nav/WorkDomain.tsx), [`CardDetail.tsx`](../../modules/work/detail/CardDetail.tsx)
- **Selectors:** class `wd-sheet`; text `Card details`
- **States:** shared `Dialog` containing CardDetail below 720 px; side pane above
- **Keyboard:** Dialog focus trap; Escape closes and restores focus to the card
- **Evidence:** entry points, states and selectors derived from source (no check run): `unverified`

### Work calendar drop and schedule dialogs

`overlay.work-calendar-dialogs` · status **built** · evidence unverified

- **Entry points:** Work → Calendar: drop an item on a day; "Schedule …" menu action
- **Source:** [`Calendar.tsx`](../../modules/work/views/Calendar.tsx), [`calendar.css`](../../modules/work/views/calendar.css)
- **Selectors:** text `Choose the kind of date to create.`; text `Pick the day and the kind of date to create.`; class `wv-kind-choice`; class `wv-picker`
- **States:** drop choice: Deadline / Target / … date-kind buttons (Target is default); schedule picker: day field and Schedule button; nothing is added until a kind is chosen or Schedule is pressed
- **Keyboard:** Dialog focus trap; Cancel; Escape
- **Evidence:** entry points, states and selectors derived from source (no check run): `unverified`

### Native preview overlay fence

`overlay.native-preview-fence` · status **built** · evidence unverified, verified

- **Entry points:** Any DOM overlay appearing over the Design interactive preview
- **Source:** [`InteractivePanel.tsx`](../../modules/design/app/compose/views/InteractivePanel.tsx), [`preview-frame.ts`](../../modules/design/app/compose/preview-frame.ts), [`PresentationShell.tsx`](../../apps/desktop/src/PresentationShell.tsx), [`interactive-runtime.ts`](../../apps/desktop/src/interactive-runtime.ts)
- **Selectors:** text `[role="dialog"], [aria-modal="true"], dialog[open], [data-hq-overlay="open"]`; attr `data-hq-overlay`
- **States:** the native preview view hides while one of these markers is present and returns when it is gone; Settings open also hides it (`overlayDesktopPreview`); kit overlays hold the fence until they leave the DOM, exits included: `Menu`, `Popover` and `Sheet` carry `data-hq-overlay="open"` while mounted (a leaving dialog, popover or sheet also still has `role="dialog"`); `Tooltip` uses `data-hq-overlay="tooltip"`, which does not hide the native view
- **Evidence:** Settings hiding and restoring one preview session (packaged app, candidate e9d98e6): `verified` (historical); other overlays over a live preview: `unverified`
- **Missing / limits:** New overlays must use one of the four markers or the native preview will paint over them; browser fixtures cannot verify the native view.
